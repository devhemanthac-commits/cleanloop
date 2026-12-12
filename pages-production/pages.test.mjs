import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {createFirebaseSession,getUser} from '../auth.mjs';
import {privateEvidence} from './storage.mjs';
import {localEnv} from '../support/local-adapter.mjs';
const origin='https://cleanloop.example.test';
const owner='owner@example.test';
const configured=async()=>{
 const {env,sqlite}=await localEnv({allMigrations:true});
 sqlite.exec(await readFile(new URL('schema.sql',import.meta.url),'utf8'));
 Object.assign(env,{DEV_AUTH:'0',AUTH_ORIGIN:origin,CLEANLOOP_OWNER_EMAIL:owner});
 return {env,sqlite};
};
test('only a matching verified Google identity becomes production admin',async()=>{
 const {env}=await configured();
 const request=email=>new Request(origin+'/api/firebase/session',{method:'POST',headers:{Origin:origin}});
 for(const [uid,email,provider,role] of [['first',owner,'password','public'],['second','other@example.test','google.com','public'],['third',owner,'google.com','admin']]){
  const out=await createFirebaseSession(request(email),env,{uid,email,provider,emailVerified:true});
  const cookie=out.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly.*Secure/);
  const user=await getUser(new Request(origin+'/api/session',{headers:{Cookie:cookie.split(';')[0]}}),env);
  assert.equal(user.role,role);
 }
 await assert.rejects(()=>createFirebaseSession(request(owner),env,{uid:'no',email:owner,provider:'google.com',emailVerified:false}));
});
test('private media persists in D1 and clears from reads after expiry',async()=>{
 const {env,sqlite}=await configured();
 const a=privateEvidence(env.DB),key=crypto.randomUUID()+'/initial.jpg',body=new Uint8Array([255,216,255,217]);
 await a.put(key,body);
 assert.deepEqual(new Uint8Array(await (await privateEvidence(env.DB).get(key)).arrayBuffer()),body);
 await assert.rejects(()=>a.put('public/test.jpg',body));
 sqlite.prepare('UPDATE cleanloop_evidence SET expires=0').run();
 assert.equal(await a.get(key),null);
 await a.expire();
 assert.equal(sqlite.prepare('SELECT used FROM cleanloop_evidence_budget').get().used,0);
});
