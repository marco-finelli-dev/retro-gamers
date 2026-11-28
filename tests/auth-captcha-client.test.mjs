import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir=await mkdtemp(join(tmpdir(),'rg-captcha-client-'));
await build({entryPoints:['src/lib/auth-captcha-client.ts'],outfile:join(dir,'client.mjs'),bundle:true,platform:'node',format:'esm',logLevel:'silent'});
const h=await import(pathToFileURL(join(dir,'client.mjs')));
const original={window:globalThis.window,document:globalThis.document,IntersectionObserver:globalThis.IntersectionObserver,MutationObserver:globalThis.MutationObserver};
const account=await readFile('src/components/account/AccountPage.astro','utf8');
const bridgeSource=account.split('<script define:vars={{ clientCopy }}>')[1].split("    const form = document.querySelector")[0];
const bridge=new Function('clientCopy',`${bridgeSource}; return {getAuthCaptchaToken,resetAuthCaptcha}`)({lang:'en'});
function fixture() {
 let token='', callbacks, reset=0;
 const root=new EventTarget();root.dataset={language:'en',sitekey:'fixture'};root.isConnected=true;root.scrollIntoView=()=>{};
 const status={}, retry=new EventTarget(), host={};
 root.querySelector=selector=>selector==='[data-captcha-status]'?status:selector==='[data-captcha-retry]'?retry:host;
 const form={querySelector:()=>root};root.closest=()=>form;
 globalThis.document=Object.assign(new EventTarget(),{querySelectorAll:()=>[root],documentElement:{dataset:{theme:'dark'}}});
 globalThis.window={turnstile:{render(_host,options){callbacks=options;return 'widget'},getResponse(){return token},reset(){reset++;token=''},remove(){}}};
 globalThis.IntersectionObserver=class {constructor(cb){this.cb=cb}observe(){this.cb([{isIntersecting:true}])}disconnect(){}};
 globalThis.MutationObserver=class {observe(){}disconnect(){}};
 return {root,form,status,retry,get callbacks(){return callbacks},get resets(){return reset},success(){token='fixture-token';callbacks.callback(token)}};
}
test('client and account inline bridge fail closed until initialized and after expiry; reset consumes token',async()=>{
 const f=fixture();
 assert.throws(()=>bridge.getAuthCaptchaToken(f.form),/security check/);
 h.mountAuthCaptchas();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.callbacks.theme,'dark');assert.equal(f.callbacks.language,'en');
 assert.throws(()=>h.getAuthCaptchaToken(f.form),/security check/);
 f.success();assert.equal(h.getAuthCaptchaToken(f.form),'fixture-token');assert.equal(bridge.getAuthCaptchaToken(f.form),'fixture-token');
 f.callbacks['expired-callback']();assert.throws(()=>bridge.getAuthCaptchaToken(f.form),/security check/);
 f.success();bridge.resetAuthCaptcha(f.form);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.resets,1);assert.throws(()=>h.getAuthCaptchaToken(f.form),/security check/);
});
test('provider error exposes localized recovery, clears validity and never submits a form',async()=>{
 const f=fixture();h.mountAuthCaptchas();await new Promise(resolve=>setImmediate(resolve));f.success();
 f.callbacks['error-callback']();assert.equal(f.retry.hidden,false);assert.match(f.status.textContent,/unavailable/);
 assert.throws(()=>bridge.getAuthCaptchaToken(f.form),/security check/);
 assert.equal(h.getAuthCaptchaToken({querySelector:()=>null}),undefined);
});
test.after(async()=>{for(const [name,value]of Object.entries(original)){if(value===undefined)delete globalThis[name];else globalThis[name]=value}await rm(dir,{recursive:true,force:true})});
