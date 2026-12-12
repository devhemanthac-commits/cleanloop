import assert from 'node:assert/strict';
import {test} from 'node:test';
import {authRoute,createFirebaseSession,getUser} from './auth.mjs';
import {localEnv} from './support/local-adapter.mjs';
const origin='https://cleanloop.example.test';
const scope='demo-college';
const owner='operator@example.test';
function request(path,data,cookie){
 return new Request(origin+path,{headers:{...(cookie?{Cookie:cookie}:{}),...(data!==undefined?{Origin:origin,'Content-Type':'application/json'}:{})},...(data!==undefined?{method:'POST',body:JSON.stringify(data)}:{})});
}
async function fixture(){
 const {env,sqlite}=await localEnv({allMigrations:true});
 Object.assign(env,{DEV_AUTH:'0',AUTH_ORIGIN:origin,CLEANLOOP_OWNER_EMAIL:owner});
 sqlite.prepare('INSERT INTO auth_colleges VALUES (?,?,?)').run(scope,'Example University','college.test');
 async function actor(uid,email){
  const login=await createFirebaseSession(request('/api/firebase/session',{}),env,{uid,email,provider:'google.com',emailVerified:true});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const current=()=>getUser(request('/api/session',undefined,cookie),env);
  const call=async(path,data)=>authRoute(request(path,data,cookie),env,path,await current());
  return {current,call};
 }
 async function faculty(){
  const a=await actor('faculty','faculty@college.test');
  sqlite.prepare("UPDATE auth_users SET role='faculty',campus=? WHERE id='firebase:faculty'").run(scope);
  return a;
 }
 return {env,sqlite,actor,faculty};
}
test('only the admin creates invites, and valid links still grant the intended verified role',async()=>{
 const f=await fixture(),publicUser=await f.actor('first','member@college.test'),teacher=await f.faculty(),admin=await f.actor('owner',owner);
 const invite={campus:scope,email:'member@college.test',role:'student'};
 assert.equal((await publicUser.call('/api/invites',invite)).status,403);
 assert.equal((await teacher.call('/api/invites',invite)).status,403);
 const res=await admin.call('/api/invites',invite);
 assert.equal(res.status,201);
 const inviteUrl=(await res.json()).inviteUrl,token=new URLSearchParams(new URL(inviteUrl).hash.slice(1)).get('invite');
 assert.equal((await publicUser.call('/api/invites/accept',{token})).status,200);
 assert.equal((await publicUser.current()).role,'student');
});
test('college declarations group names without granting any trusted campus or staff access',async()=>{
 const f=await fixture(),a=await f.actor('first','member@college.test'),b=await f.actor('second','other@example.test'),admin=await f.actor('owner',owner);
 assert.equal((await a.call('/api/profile/college',{collegeName:' Example   University '})).status,200);
 assert.equal((await b.call('/api/profile/college',{collegeName:'example university'})).status,200);
 assert.equal((await a.current()).collegeName,'Example University');
 const user=await a.current();
 assert.equal(user.role,'public');assert.equal(user.campus,null);
 assert.equal((await a.call('/api/college-groups')).status,403);
 assert.equal((await (await f.faculty()).call('/api/college-groups')).status,403);
 assert.deepEqual(await (await admin.call('/api/college-groups')).json(),{groups:[{name:'Example University',members:2}]});
 assert.equal((await b.call('/api/profile/college',{collegeName:''})).status,200);
 assert.equal((await b.current()).collegeName,'');
 assert.deepEqual(await (await admin.call('/api/college-groups')).json(),{groups:[{name:'Example University',members:1}]});
});
test('an old unused faculty invitation cannot be redeemed under the new rule',async()=>{
 const f=await fixture(),a=await f.actor('first','member@college.test');
 await f.faculty();
 const token=Buffer.alloc(32,10).toString('base64url');
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 const code=await readFileIfNeeded(f,token,hash);
 assert.equal(code,400);
 assert.equal((await a.current()).role,'public');
 async function readFileIfNeeded(f,token,hash){
  // The route rejects non-admin issuers before any state change.
  const dbDigest=Buffer.from(hash,'hex').toString('base64url');
  f.sqlite.prepare("INSERT INTO auth_invites(digest,campus,email,role,created_by,expiry) VALUES(?,?,?,?,?,?)")
   .run(dbDigest,scope,'member@college.test','student','firebase:faculty',Math.floor(Date.now()/1000)+3600);
  const result=await a.call('/api/invites/accept',{token});
  assert.equal(f.sqlite.prepare('SELECT accepted_by FROM auth_invites WHERE digest=?').get(dbDigest).accepted_by,null);
  return result.status;
 }
});
