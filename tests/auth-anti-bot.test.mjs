import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadSessionHarness } from './helpers/session-harness.mjs';
import { requests, fixture } from './helpers/session-backend.mjs';

const dir = await mkdtemp(join(tmpdir(), 'rg-auth-antibot-'));
const source = `
 export * from './src/lib/supabase/captcha';
 export {POST as register} from './src/pages/api/auth/register';
 export {POST as login} from './src/pages/api/auth/login';
 export {POST as resend} from './src/pages/api/auth/resend-confirmation';
 export {POST as password} from './src/pages/api/account/change-password';
 export * from './src/lib/supabase/registration-notifications';
`;
const mocks = `
 const state=()=>globalThis.__antiBot;
 export const logApiError=()=>{};
 export const assignReaderBadgeToUser=async()=>({ok:true});
 export const createWelcomeAccountMessage=async()=>{};
 export const touchUserActivity=async()=>{};
 export const setAuthSessionCookies=()=>{state().cookies++};
 export const getUserProfileFromToken=async()=>({profile:{},status:200});
 export const getUserSessionFromCookies=async()=>({user:{id:'qa',email:'qa@example.invalid',app_metadata:{provider:'email'}},profile:{}});
 export const sendNewReaderRegistrationAdminEmail=async()=>{state().emails++;return !state().mailFail};
 async function auth(payload) {
   const s=state();s.authCalls.push(payload);
   const token=payload.options?.captchaToken;
   if(token!=='valid' || s.used.has(token))return {error:{code:'captcha_failed'},data:{}};
   s.used.add(token);
   return {error:null,data:{user:{id:'qa',email:'qa@example.invalid',identities:s.obfuscated?[]:[{}],user_metadata:s.existingAuth?{registration_request_id:'previous-request'}:payload.options?.data},session:{access_token:'offline',refresh_token:'offline'}}};
 }
 export const supabasePublic={auth:{signUp:auth,signInWithPassword:auth,resend:auth}};
 export function createClient(){return {auth:{...supabasePublic.auth,updateUser:async()=>{state().passwordUpdates++;return {}},getSession:async()=>({data:{}})}};}
 export const supabaseAdmin={auth:{admin:{
   deleteUser:async()=>{state().deletes++;return {}},
   listUsers:async()=>{state().listUsers++;return {data:{users:[]}}},
   getUserById:async id=>({data:{user:{id,email:'qa@example.invalid',email_confirmed_at:state().confirmed?'2026-01-01':null}}}),
 }},from(table){
   const s=state();s.readTables.push(table);const filters={};let value,mode;
   const query={
     select(){return query},eq(k,v){filters[k]=v;return query},
     update(v){value=v;mode='update';return query},
     async upsert(v){if(!s.ledger.has(v.user_id))s.ledger.set(v.user_id,{state:'pending'});return {}},
     async insert(v){s.profilesWritten++;return s.insertConflict?{error:{code:'23505'}}:{}},
     async maybeSingle(){
       if(table==='user_badges')return {data:{key:'qa'}};
       if(table==='profiles')return {data:s.profileMode?{username:'qa',display_name:'QA',status:'active'}:null};
       const row=s.ledger.get(filters.user_id);
       if(!row || row.state!==filters.state)return {data:null};
       Object.assign(row,value);return {data:{user_id:filters.user_id}};
     },
     then(resolve,reject){return query.maybeSingle().then(resolve,reject)},
   };return query;
 }};
`;
await build({stdin:{contents:source,resolveDir:process.cwd()},outfile:join(dir,'test.mjs'),bundle:true,platform:'node',format:'esm',logLevel:'silent',
 define:{'import.meta.env':JSON.stringify({PUBLIC_TURNSTILE_SITE_KEY:'offline-public-key',AUTH_REGISTRATION_NOTIFICATIONS_ENABLED:'true',PUBLIC_SITE_URL:'https://example.invalid'})},
 plugins:[{name:'isolated-auth',setup(b){
  b.onResolve({filter: /(?:\/supabase\/(?:server|account-emails|account-messages|auth|user-activity)|\/api-errors|\/badges|^\.\/server|^\.\/account-emails|^@supabase\/supabase-js)$/},()=>({path:'mock',namespace:'offline'}));
  b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:mocks}));
 }}]});
const h=await import(pathToFileURL(join(dir,'test.mjs')));
const reset=()=>globalThis.__antiBot={authCalls:[],listUsers:0,deletes:0,readTables:[],used:new Set(),emails:0,profilesWritten:0,passwordUpdates:0,cookies:0,confirmed:false,ledger:new Map()};
const request=body=>({request:new Request('https://example.invalid/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),cookies:{}});
const signup={email:'qa@example.invalid',password:'offline-password',username:'qa-test',displayName:'QA Test',badgeKey:'qa'};
const pass={currentPassword:'old-password',newPassword:'new-password',confirmPassword:'new-password'};
try {
 test('missing/malformed CAPTCHA rejected before Auth or privileged signup lookups',async()=>{
  for(const captchaToken of [undefined,null,'',{},'x'.repeat(2049)]){
   const s=reset();
   for(const [fn,payload] of [[h.register,signup],[h.login,signup],[h.resend,signup],[h.password,pass]]){
    const r=await fn(request({...payload,captchaToken}));assert.equal(r.status,400);assert.equal((await r.json()).code,'captcha_failed');
   }
   assert.equal(s.authCalls.length,0);assert.equal(s.listUsers,0);assert.equal(s.profilesWritten,0);assert.equal(s.emails,0);
  }
 });
 test('all protected handlers forward token to native Auth; provider refusal causes no profile/session/password writes',async()=>{
  for(const token of ['invalid','expired'])for(const [fn,payload] of [[h.register,signup],[h.login,signup],[h.resend,signup],[h.password,pass]]){
   const s=reset();const r=await fn(request({...payload,captchaToken:token}));
   assert.equal(r.status,400);assert.equal((await r.json()).code,'captcha_failed');
   assert.equal(s.authCalls[0].options.captchaToken,token);
   assert.equal(s.listUsers,0);
   if(fn===h.register)assert.deepEqual(s.readTables,['user_badges','profiles']);
   assert.equal(s.profilesWritten,0);assert.equal(s.passwordUpdates,0);assert.equal(s.cookies,0);assert.equal(s.emails,0);
  }
 });
 test('valid signup queues only; never emails an unconfirmed registration; replay provider refusal is propagated',async()=>{
  const s=reset();const r=await h.register(request({...signup,captchaToken:'valid'}));assert.equal(r.status,200);
  assert.equal(s.profilesWritten,1);assert.equal(s.emails,0);assert.equal(s.ledger.get('qa').state,'pending');
  assert.equal((await h.register(request({...signup,captchaToken:'valid'}))).status,400);
  s.profileMode=true;await h.notifyConfirmedRegistration('qa');assert.equal(s.emails,0);
 });
 test('existing unconfirmed account without profile is never modified or deleted; obfuscated duplicates are rejected',async()=>{
  for(const mode of ['existingAuth','obfuscated']){
   const s=reset();s[mode]=true;
   assert.equal((await h.register(request({...signup,captchaToken:'valid',registration_request_id:'previous-request'}))).status,409);
   assert.equal(s.listUsers,0);assert.equal(s.profilesWritten,0);assert.equal(s.deletes,0);assert.equal(s.emails,0);
   assert.equal(s.ledger.size,0);
  }
 });
 test('username uniqueness race rolls back only the newly created Auth account',async()=>{
  const s=reset();s.insertConflict=true;
  assert.equal((await h.register(request({...signup,captchaToken:'valid'}))).status,409);
  assert.equal(s.deletes,1);assert.equal(s.emails,0);assert.equal(s.ledger.size,0);
 });
 test('confirmed login succeeds and password reauthentication still works',async()=>{
  for(const [fn,payload] of [[h.login,signup],[h.password,pass],[h.resend,signup]]){
   const s=reset();s.confirmed=true;s.profileMode=true;
   assert.equal((await fn(request({...payload,captchaToken:'valid'}))).status,200);
   assert.equal(s.authCalls.length,1);
  }
 });
 test('atomic claim: parallel logins and repeated queue/callback dispatch once, with no historical backfill',async()=>{
  const s=reset();s.confirmed=true;s.profileMode=true;
  await h.notifyConfirmedRegistration('historical');assert.equal(s.emails,0);
  await h.queueRegistrationNotification('qa');
  await Promise.all(Array.from({length:10},()=>h.notifyConfirmedRegistration('qa')));
  assert.equal(s.emails,1);assert.equal(s.ledger.get('qa').state,'sent');
  await h.queueRegistrationNotification('qa');await h.notifyConfirmedRegistration('qa');assert.equal(s.emails,1);
 });
 test('ambiguous delivery failure never automatically reclaims or duplicates email',async()=>{
  const s=reset();s.confirmed=true;s.profileMode=true;s.mailFail=true;
  await h.queueRegistrationNotification('qa');await h.notifyConfirmedRegistration('qa');await h.notifyConfirmedRegistration('qa');
  assert.equal(s.emails,1);assert.equal(s.ledger.get('qa').state,'failed');
 });
 test('optional deployment remains compatible without key; explicit required mode fails closed',()=>{
  assert.deepEqual(h.authCaptchaOptions({},false),{});assert.equal(h.authCaptchaOptions({},true),null);
  assert.deepEqual(h.authCaptchaOptions({captchaToken:'valid'},true),{captchaToken:'valid'});
 });
 test('unverified authoritative Auth user is denied before profile resolution; metadata cannot grant verification',async()=>{
  const sessions=await loadSessionHarness();
  try {
   const s=fixture({unconfirmed:true});
   await requests.run(s,async()=>{
    const result=await sessions.getUserProfileFromToken('qa');assert.equal(result.status,403);assert.equal(result.profile,null);assert.equal(s.profiles,0);
   });
  }finally{await sessions.cleanup()}
 });
 test('all UI callers mount CAPTCHA, pass token, and reset after each request; OAuth redirect uses no password CAPTCHA',async()=>{
  for(const name of ['LoginPage','RegisterPage','AccountPage']){
   const s=await readFile(`src/components/account/${name}.astro`,'utf8');
   assert.match(s,/<AuthCaptcha lang=\{lang\}/);assert.match(s,/getAuthCaptchaToken\(/);assert.match(s,/resetAuthCaptcha\(/);assert.match(s,/captchaToken,/);
  }
  const oauth=await readFile('src/pages/api/auth/oauth/start.ts','utf8');assert.match(oauth,/signInWithOAuth/);assert.doesNotMatch(oauth,/captchaToken/);
 });
 test('notification ledger is service-only, unique per user, without backfill or public dispatch endpoint',async()=>{
  const sql=await readFile('docs/supabase/auth-registration-notifications.sql','utf8');
  assert.match(sql,/user_id uuid primary key/);assert.match(sql,/enable row level security/);
  assert.match(sql,/revoke all .* from public, anon, authenticated/);assert.doesNotMatch(sql,/insert into/i);
 });
} catch (error) { await rm(dir,{recursive:true,force:true}); throw error; }
test.after(async()=>{await rm(dir,{recursive:true,force:true})});
