import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,existsSync,readdirSync,statSync,writeFileSync,chmodSync,mkdirSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createIdentity,persistIdentity,readIdentity,type Identity} from '../bridge/lib/gateway-agent.mjs';
const worker=fileURLToPath(new URL('./fixtures/gateway-storage-worker.mjs',import.meta.url));
const preload=fileURLToPath(new URL('./fixtures/gateway-crash-preload.mjs',import.meta.url));
function work(path:string,fault?:string){
 const args=fault?['--import',preload,worker]:[worker];
 return spawnSync(process.execPath,args,{env:{NODE_ENV:'test',TS_LAB_IDENTITY:path,TS_LAB_CRASH:fault??''},encoding:'utf8'});
}
function temp(t:TestContext){
 const root=mkdtempSync(join(tmpdir(),'ts-01i-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 return root;
}
function assertPrivate(dir:string){
 for(const file of readdirSync(dir)){const info=statSync(join(dir,file));assert.equal(info.mode&0o777,0o600);}
}
test('I01: SIGKILL during partial temp write or after temp fsync never publishes incomplete identity',t=>{
 for(const checkpoint of ['partial-write','after-file-sync']){
  const dir=join(temp(t),checkpoint);mkdirSync(dir,{mode:0o700});
  const path=join(dir,'identity.json'),r=work(path,checkpoint);
  assert.equal(r.signal,'SIGKILL');assert.equal(existsSync(path),false);
  assertPrivate(dir);
  assert.equal(work(path).status,0);assert.doesNotThrow(()=>readIdentity(path,{durable:true}));
  // A crash may leave a private orphan. No automatic promotion/reuse.
  assertPrivate(dir);
 }
});
test('I02: SIGKILL at link, directory or parent sync leaves complete identity; retry syncs without overwriting',t=>{
 for(const checkpoint of ['after-link','after-dir-sync','after-parent-sync']){
  const dir=join(temp(t),checkpoint);mkdirSync(dir,{mode:0o700});
  const path=join(dir,'identity.json'),r=work(path,checkpoint);
  assert.equal(r.signal,'SIGKILL');assert.ok(existsSync(path));
  const prior=readIdentity(path,{durable:true});
  assert.equal(work(path).status,1);
  assert.ok(readIdentity(path,{durable:true}).token===prior.token);
  assertPrivate(dir);
 }
});
test('I03: sync failure fails closed and leaves no final identity or temp file',t=>{
 const dir=temp(t),path=join(dir,'identity.json');
 const r=work(path,'sync-error');assert.equal(r.status,1);assert.equal(existsSync(path),false);assert.equal(readdirSync(dir).length,0);
 assert.equal(work(path).status,0);assert.doesNotThrow(()=>readIdentity(path,{durable:true}));
});
test('I04: concurrent no-overwrite commits; exactly one wins and preserves valid file',async t=>{
 const dir=temp(t),path=join(dir,'identity.json');
 const start=()=>new Promise<number|null>((resolve,reject)=>{
  const c=spawn(process.execPath,[worker],{env:{NODE_ENV:'test',TS_LAB_IDENTITY:path},stdio:'ignore'});
  c.once('error',()=>reject(Error('Worker spawn failed')));c.once('exit',resolve);
 });
 assert.deepEqual((await Promise.all([start(),start()])).sort(),[0,1]);
 const original=readIdentity(path,{durable:true});assert.equal(work(path).status,1);
 assert.ok(readIdentity(path).token===original.token);assert.deepEqual(readdirSync(dir),['identity.json']);assertPrivate(dir);
});
test('I05: malformed, broad-mode and linked identity fail closed; stable parent required',t=>{
 const dir=temp(t),id='00000000-0000-4000-8000-000000000001',i=createIdentity('http://127.0.0.1:9',id);
 const malformed=join(dir,'bad.json');writeFileSync(malformed,'{',{mode:0o600});
 assert.throws(()=>readIdentity(malformed,{durable:true}));assert.throws(()=>persistIdentity(malformed,i));
 const path=join(dir,'good.json');persistIdentity(path,i);
 chmodSync(path,0o644);assert.throws(()=>readIdentity(path));chmodSync(path,0o600);
 const link=join(dir,'link.json');symlinkSync(path,link);assert.throws(()=>readIdentity(link));assert.throws(()=>persistIdentity(link,i));
 assert.throws(()=>persistIdentity(join(dir,'absent','nested','identity.json'),i));
 assert.throws(()=>persistIdentity(join(dir,'other.json'),{...i,token:[i.token]} as unknown as Identity));
});
