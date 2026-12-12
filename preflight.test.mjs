import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {generateKeyPairSync,verify} from 'node:crypto';
import {localEnv} from './support/local-adapter.mjs';
import worker from './worker.mjs';

const origin='http://127.0.0.1:8789';
const sample=await readFile('public/sample-before.jpg');
const other=await readFile('public/sample-after.jpg');
test('opt-in cloud check binds exact JPEG, conserves quota, blocks unrelated by default, and preserves human fallback',async t=>{
 const {env,sqlite}=await localEnv();
 sqlite.exec((await readFile('drizzle/0005_preflight.sql','utf8')).replaceAll('--> statement-breakpoint',''));
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 env.PREFLIGHT_GATEWAY_URL='https://screen.example.test/v1/preflight';env.PREFLIGHT_SIGNING_KEY=privateKey.export({type:'pkcs8',format:'der'}).toString('base64');
 let aiCalls=0;
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  aiCalls++;
  assert.equal(url,'https://screen.example.test/v1/preflight');
  assert.deepEqual(Object.keys(init.headers).sort(),['Content-Type','X-Screen-Signature','X-Screen-Time']);
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',init.body)).toString('base64');
  const signed='cleanloop-preflight-v1.'+init.headers['X-Screen-Time']+'.'+hash;
  assert.ok(verify(null,Buffer.from(signed),publicKey,Buffer.from(init.headers['X-Screen-Signature'],'base64')));
  if(Buffer.from(init.body).equals(other))throw Error('Simulated gateway downtime');
  return Response.json({status:'unrelated',category:'unknown'});
 });
 const context={waitUntil(p){p.catch(()=>{});}};
 function req(path,cookie,body,headers){
  return worker.fetch(new Request(origin+path,{method:'POST',body,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...headers}}),env,context);
 }
 async function login(role){
  return (await req('/api/dev/login','',JSON.stringify({role}),{'Content-Type':'application/json'})).headers.get('set-cookie').split(';')[0];
 }
 const user=await login('public'),admin=await login('admin');
 const check=(data,extra={},session=user)=>req('/api/preflight',session,data,{'Content-Type':'image/jpeg',...extra});
 assert.equal((await check(sample)).status,400);
 assert.equal((await check(sample,{'X-Preflight-Consent':'1'},admin)).status,403);
 assert.equal(aiCalls,0);
 const one=await check(sample,{'X-Preflight-Consent':'1'});
 assert.equal(one.status,200);
 const label=await one.json();
 assert.equal(label.status,'unrelated');assert.ok(label.token);
 assert.ok(!('digest' in label));
 assert.equal((await (await check(sample,{'X-Preflight-Consent':'1'})).json()).token,label.token);
 assert.equal(aiCalls,1);
 const report=(data,extra={})=>req('/api/reports',user,data,{'Content-Type':'image/jpeg','X-Evidence-Consent':'1','X-Report-Key':crypto.randomUUID(),'X-Latitude':'12.33','X-Longitude':'76.64',...extra});
 assert.equal((await report(sample)).status,422);
 const asked=await report(sample,{'X-Preflight-Override':'1'});
 assert.equal(asked.status,201);
 assert.match((await asked.json()).report.screening,/Llama pre-check: unrelated/);
 assert.equal(aiCalls,1); // Submission never calls inference.
 const fail=await check(other,{'X-Preflight-Consent':'1'});
 assert.equal((await fail.json()).status,'unavailable');
 assert.equal((await report(other)).status,201);
 assert.equal(aiCalls,2);
});
