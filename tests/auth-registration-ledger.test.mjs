import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const exec = promisify(execFile);
let postgresAvailable = true;
try { execFileSync('initdb',['--version'],{stdio:'ignore'}); } catch { postgresAvailable = false; }

// Isolated PostgreSQL cluster: private Unix socket, no TCP, no project credentials.
// This validates SQL/RLS/atomic claims, not the hosted Supabase configuration.
test('registration ledger: real SQL, service-only access and exactly one concurrent claimant', {skip: !postgresAvailable}, async () => {
 const dir = await mkdtemp(join(tmpdir(),'rg-auth-pg-'));
 const data=join(dir,'data'), socket=join(dir,'socket');
 await mkdir(socket,{mode:0o700});
 let started=false;
 const args=['-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-p','54687','-d','postgres'];
 const sql=async statement=>(await exec('psql',[...args,'-c',statement])).stdout.trim();
 try {
  await exec('initdb',['-D',data,'--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8']);
  await exec('pg_ctl',['-D',data,'-l',join(dir,'server.log'),'-o',`-c listen_addresses='' -k ${socket} -p 54687`,'-w','start']);started=true;
  await sql(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create table auth.users(id uuid primary key);
   insert into auth.users values ('00000000-0000-4000-8000-000000000001');`);
  await exec('psql',[...args,'-f',resolve('docs/supabase/auth-registration-notifications.sql')]);
  for (const role of ['anon','authenticated']) {
   assert.equal(await sql(`select has_table_privilege('${role}','public.auth_registration_notifications','SELECT,INSERT,UPDATE,DELETE')`),'f');
   await assert.rejects(sql(`set role ${role}; select * from public.auth_registration_notifications`), /permission denied/);
  }
  assert.equal(await sql(`select relrowsecurity from pg_class where oid='public.auth_registration_notifications'::regclass`),'t');
  await sql(`set role service_role; insert into public.auth_registration_notifications(user_id) values ('00000000-0000-4000-8000-000000000001')`);
  const claim=`set role service_role; update public.auth_registration_notifications set state='sending',claimed_at=now() where user_id='00000000-0000-4000-8000-000000000001' and state='pending' returning user_id`;
  const results=await Promise.all(Array.from({length:8},()=>sql(claim)));
  assert.equal(results.filter(x=>x.includes('00000000-0000-4000-8000-000000000001')).length,1);
  await sql(`set role service_role; update public.auth_registration_notifications set state='sent',completed_at=now() where state='sending'`);
  await sql(`set role service_role; insert into public.auth_registration_notifications(user_id) values ('00000000-0000-4000-8000-000000000001') on conflict(user_id) do nothing`);
  assert.equal(await sql(`select state from public.auth_registration_notifications`),'sent');
  assert.equal(await sql(`select count(*) from public.auth_registration_notifications`),'1');
 } finally {
  if(started)await exec('pg_ctl',['-D',data,'-m','fast','-w','stop']);
  await rm(dir,{recursive:true,force:true});
 }
});
