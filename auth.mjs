const GOOGLE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const SESSION="cleanloop_auth", STATE="cleanloop_oauth";
const ALG={name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
const encoder=new TextEncoder();
const short=/^[A-Za-z0-9_-]{1,128}$/, ticket=/^[A-Za-z0-9_-]{43}$/;
const campusDomain=/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,60}[a-z0-9])?$/;
const mailLocal=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;
const now=()=>Math.floor(Date.now()/1000);
const sql=(db,q,...a)=>db.prepare(q).bind(...a);
const first=(db,q,...a)=>sql(db,q,...a).first();
const run=(db,q,...a)=>sql(db,q,...a).run();
const all=async(db,q,...a)=>(await sql(db,q,...a).all()).results;

class Fail extends Error{constructor(status,message){super(message);this.status=status;}}
const refuse=(status,message)=>{throw new Fail(status,message);};
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const common={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const json=(v,s=200,h={})=>new Response(JSON.stringify(v),{status:s,headers:{...common,"Content-Type":"application/json; charset=utf-8",...h}});
const redirect=(target,cookie)=>new Response(null,{status:302,headers:{...common,Location:target,...(cookie?{"Set-Cookie":cookie}:{})}});
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=s=>{
 if(typeof s!=="string"||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1) throw Error();
 const raw=Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
 if(b64(raw)!==s) throw Error();
 return raw;
};
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const digest=async v=>b64(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(v))));
const eq=(a,b)=>{
 if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length) return false;
 let n=0;
 for(let i=0;i<a.length;i++) n|=a.charCodeAt(i)^b.charCodeAt(i);
 return n===0;
};
function cookieValue(req,key){
 const found=(req.headers.get("Cookie")||"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(key+"="));
 const value=found.length===1?found[0].slice(key.length+1):null;
 return ticket.test(value||"")?value:null;
}
const cookie=(key,val,days,https,sameSite="Lax")=>`${key}=${val}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${days}${https?"; Secure":""}`;
const loopback=url=>["127.0.0.1","localhost","[::1]"].includes(url.hostname);
function allowedOrigin(url,env){
 if(env.DEV_AUTH==="1" && loopback(url)) return url.origin;
 if(url.protocol!=="https:" || url.origin!==env.AUTH_ORIGIN) return null;
 return env.AUTH_ORIGIN;
}
function safeText(v,len){
 if(typeof v!=="string"||v.length>len||/[\u0000-\u001f\u007f-\u009f]/u.test(v)) refuse(400,"Invalid text.");
 return v.trim();
}
function emailParts(s){
 if(typeof s!=="string"||s.length>254) return null;
 const email=s.trim().toLowerCase(), parts=email.split("@");
 return parts.length===2&&mailLocal.test(parts[0])&&campusDomain.test(parts[1]) ? {email,domain:parts[1]} : null;
}
async function readBody(input,max){
 const length=input.headers.get("Content-Length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max)) throw Error();
 if(!input.body) throw Error();
 const reader=input.body.getReader();const bytes=new Uint8Array(max);let used=0;
 for(;;){
   const {done,value}=await reader.read();
   if(done) break;
   if(used+value.length>max){await reader.cancel();throw Error();}
   bytes.set(value,used);used+=value.length;
 }
 const obj=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,used)));
 if(!object(obj)) throw Error();
 return obj;
}
async function form(req){
 if(req.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase()!=="application/json") refuse(415,"JSON is required.");
 try{return await readBody(req,4096);}catch{refuse(400,"Invalid request body.");}
}

let keyCache=null;
async function googleFetch(url,init={}){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const r=await fetch(url,{...init,redirect:"manual",signal:controller.signal});
  if(!r.ok||r.redirected) throw Error();
  return {body:await readBody(r,32768),headers:r.headers};
 }finally{clearTimeout(timeout);}
}
async function googleKey(kid){
 if(keyCache?.expires>Date.now()) {
   const key=keyCache.keys.get(kid);
   if(key) return key;
   if(Date.now()<keyCache.retry) throw Error();
   keyCache.retry=Date.now()+30_000;
 }
 const {body,headers}=await googleFetch(KEYS);
 if(!Array.isArray(body.keys)||body.keys.length<1||body.keys.length>12) throw Error();
 const keys=new Map();
 for(const key of body.keys){
   if(!object(key)||typeof key.kid!=="string"||!short.test(key.kid)||keys.has(key.kid)
      ||key.kty!=="RSA"||key.alg!=="RS256"||key.use!=="sig"||key.e!=="AQAB"
      ||Object.hasOwn(key,"d")||unb64(key.n).length!==256) throw Error();
   keys.set(key.kid,await crypto.subtle.importKey("jwk",{kty:"RSA",n:key.n,e:key.e,use:"sig",alg:"RS256"},ALG,false,["verify"]));
 }
 const controls=headers.get("Cache-Control")||"";
 const max=Number(controls.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1]??0);
 const age=Number(headers.get("Age")??0);
 const ttl=!Number.isFinite(age)||age<0||/\bno-(?:cache|store)\b/i.test(controls)?0:Math.max(0,Math.min(3600,max-age));
 keyCache={keys,expires:Date.now()+ttl*1000,retry:Date.now()+30_000};
 const key=keys.get(kid); if(!key) throw Error();
 return key;
}
function jwtObject(value){const o=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(unb64(value)));if(!object(o))throw Error();return o;}
async function verifiedGoogle(token,nonce,id){
 if(typeof token!=="string"||token.length>16384) throw Error();
 const parts=token.split(".");
 if(parts.length!==3) throw Error();
 const [h,p,s]=parts, head=jwtObject(h), val=jwtObject(p);
 if(head.alg!=="RS256"||typeof head.kid!=="string"||!short.test(head.kid)||
   ["crit","jku","jwk","x5u","x5c","b64"].some(k=>Object.hasOwn(head,k))) throw Error();
 if(!["https://accounts.google.com","accounts.google.com"].includes(val.iss)||val.aud!==id||
    (val.azp!==undefined&&val.azp!==id)||!eq(val.nonce,nonce)||!Number.isSafeInteger(val.exp)||!Number.isSafeInteger(val.iat)||
    val.exp<=now()||val.iat>now()+30||val.exp<=val.iat||val.exp-val.iat>3600||
    (val.nbf!==undefined&&(!Number.isSafeInteger(val.nbf)||val.nbf>now()))||
    typeof val.sub!=="string"||!short.test(val.sub)||val.email_verified!==true) throw Error();
 const email=emailParts(val.email);
 if(!email) throw Error();
 const signature=unb64(s);
 if(signature.length!==256||!await crypto.subtle.verify(ALG,await googleKey(head.kid),signature,encoder.encode(h+"."+p))||val.exp<=now()) throw Error();
 const claimedHD=typeof val.hd==="string"?val.hd.toLowerCase():null;
 return {id:"google:"+val.sub,sub:val.sub,email:email.email,hd:claimedHD===email.domain?claimedHD:null};
}

const safeView=(u,isAdmin=false)=>u?({id:u.id,email:u.email,name:u.name,city:u.city,collegeName:u.college_name??"",
 role:isAdmin?"admin":u.role==="admin"?"public":u.role,campus:isAdmin?null:u.role==="admin"?null:u.campus}):null;
function isAdminIdentity(u,env,dev){
 if(!u)return false;
 return (dev&&u.id==="dev:admin")||(Boolean(env.GOOGLE_ADMIN_SUB)&&u.id==="google:"+env.GOOGLE_ADMIN_SUB)||
  (Boolean(env.CLEANLOOP_OWNER_EMAIL)&&u.id.startsWith("firebase:")&&u.email===env.CLEANLOOP_OWNER_EMAIL&&u.role==="admin");
}
export async function getUser(request,env){
 const origin=allowedOrigin(new URL(request.url),env);
 if(!origin) return null;
 const token=cookieValue(request,SESSION);
 if(!token) return null;
 const u=await first(env.DB,`SELECT u.*,c.domain AS enrolled_domain,p.name AS college_name FROM auth_sessions s
 JOIN auth_users u ON u.id=s.uid LEFT JOIN auth_colleges c ON c.id=u.campus LEFT JOIN auth_college_profiles p ON p.uid=u.id WHERE s.digest=? AND s.expiry>?`,await digest(token),now());
 if(!u) return null;
 const url=new URL(request.url);
 const dev=env.DEV_AUTH==="1"&&loopback(url);
 if(u.id.startsWith("dev:")&&!dev) return null;
 const admin=isAdminIdentity(u,env,dev);
 if(["student","faculty"].includes(u.role)&&(!u.enrolled_domain||u.hd!==u.enrolled_domain||emailParts(u.email)?.domain!==u.enrolled_domain)){
   return safeView({...u,role:"public",campus:null},admin);
 }
 return safeView(u,admin);
}
async function session(req,env,uid){
 const raw=random(), old=cookieValue(req,SESSION), https=new URL(req.url).protocol==="https:";
 const q=[sql(env.DB,"DELETE FROM auth_sessions WHERE expiry<=?",now()),
          sql(env.DB,"INSERT INTO auth_sessions VALUES(?,?,?)",await digest(raw),uid,now()+21600)];
 if(old) q.push(sql(env.DB,"DELETE FROM auth_sessions WHERE digest=?",await digest(old)));
 await env.DB.batch(q);
 return cookie(SESSION,raw,21600,https);
}
async function startGoogle(req,env,origin){
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET) refuse(503,"Google sign-in is not configured.");
 const state=random(), binding=random(), nonce=random(), verifier=random();
 await env.DB.batch([sql(env.DB,"DELETE FROM auth_oauth WHERE expiry<=?",now()),
    sql(env.DB,"INSERT INTO auth_oauth VALUES(?,?,?,?,?)",await digest(state),await digest(binding),nonce,verifier,now()+600)]);
 const url=new URL(GOOGLE);
 url.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:origin+"/auth/callback",
  response_type:"code",scope:"openid email",state,nonce,code_challenge_method:"S256",code_challenge:await digest(verifier)}).toString();
 return redirect(url.toString(),cookie(STATE,binding,600,new URL(req.url).protocol==="https:"));
}
async function callback(req,env,origin){
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET) refuse(503,"Google sign-in is not configured.");
 const url=new URL(req.url), binding=cookieValue(req,STATE);
 const code=url.searchParams.get("code"), state=url.searchParams.get("state");
 if(!binding||!code||code.length>2048||!ticket.test(state||"")||
    url.searchParams.getAll("state").length!==1||url.searchParams.getAll("code").length!==1||url.searchParams.has("error")) refuse(400,"Could not finish Google sign-in. Start again.");
 const cached=await first(env.DB,`DELETE FROM auth_oauth WHERE state_digest=? AND binding_digest=? AND expiry>?
 RETURNING nonce,verifier`,await digest(state),await digest(binding),now());
 if(!cached) refuse(400,"Could not finish Google sign-in. Start again.");
 let identity;
 try{
   const {body}=await googleFetch(TOKEN,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"authorization_code",code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,
     redirect_uri:origin+"/auth/callback",code_verifier:cached.verifier})});
   identity=await verifiedGoogle(body.id_token,cached.nonce,env.GOOGLE_CLIENT_ID);
 }catch{refuse(401,"Could not verify this Google sign-in. Start again.");}
 await run(env.DB,`INSERT INTO auth_users(id,email,hd,role) VALUES(?,?,?,'public')
 ON CONFLICT(id) DO UPDATE SET email=excluded.email,hd=excluded.hd`,identity.id,identity.email,identity.hd);
 const res=redirect(origin+"/",await session(req,env,identity.id));
 res.headers.append("Set-Cookie",cookie(STATE,"",0,url.protocol==="https:"));
 return res;
}
const recognized=new Map([
 ["/auth/google",["GET"]],["/auth/callback",["GET"]],
 ["/api/logout",["POST"]],["/api/profile",["POST"]],["/api/colleges",["GET","POST"]],
 ["/api/profile/college",["POST"]],["/api/college-groups",["GET"]],["/api/invites",["POST"]],["/api/invites/accept",["POST"]],["/api/dev/login",["POST"]]
]);
function requireRole(u,...roles){
 if(!u) refuse(401,"Sign in first.");
 if(roles.length&&!roles.includes(u.role)) refuse(403,"This action is not available to your role.");
}
const invitedRoles=new Set(["faculty","student"]);
const protectedDomains=new Set(["gmail.com","googlemail.com","hotmail.com","outlook.com","yahoo.com","icloud.com","proton.me","protonmail.com"]);
async function createInvite(env,u,d,origin){
 requireRole(u,"admin");
 if(typeof d.campus!=="string"||!short.test(d.campus)||!invitedRoles.has(d.role))
   refuse(403,"You cannot invite that role or campus.");
 const college=await first(env.DB,"SELECT domain FROM auth_colleges WHERE id=?",d.campus);
 const email=emailParts(d.email);
 if(!college||!email||email.domain!==college.domain) refuse(400,"Invite the exact verified college email address.");
 const raw=random(), t=now();
 await env.DB.batch([
    sql(env.DB,"DELETE FROM auth_invites WHERE expiry<=?",t),
    sql(env.DB,`INSERT INTO auth_invites (digest,campus,email,role,created_by,expiry) VALUES(?,?,?,?,?,?)`,
        await digest(raw),d.campus,email.email,d.role,u.id,t+86400)
 ]);
 return json({inviteUrl:origin+"/#invite="+raw},201);
}
async function acceptInvite(env,u,d,dev){
 requireRole(u,"public");
 if(typeof d.token!=="string"||!ticket.test(d.token)) refuse(400,"Invalid or expired invite.");
 const hash=await digest(d.token);
 const issuer=await first(env.DB,`SELECT person.id,person.email,person.role FROM auth_invites AS invitation
  JOIN auth_users person ON person.id=invitation.created_by
  WHERE invitation.digest=? AND invitation.expiry>? AND invitation.accepted_by IS NULL`,hash,now());
 if(!isAdminIdentity(issuer,env,dev))refuse(400,"Invalid or expired invite.");
 const result=await first(env.DB,`UPDATE auth_invites
 SET accepted_by=?
 WHERE digest=? AND expiry>? AND accepted_by IS NULL AND email=? AND created_by=? AND EXISTS (
  SELECT 1 FROM auth_users person JOIN auth_colleges college ON college.id=auth_invites.campus
  WHERE person.id=? AND person.role='public' AND person.campus IS NULL
  AND person.email=auth_invites.email AND person.hd=college.domain
  AND substr(person.email,instr(person.email,'@')+1)=college.domain)
 RETURNING campus,role`,u.id,hash,now(),u.email,issuer.id,u.id);
 if(!result) refuse(400,"Invite is expired, already used, or does not match your verified college account.");
 return json({accepted:true,role:result.role,campus:result.campus});
}
export async function createFirebaseSession(request,env,verified){
 const url=new URL(request.url),email=emailParts(verified?.email);
 if(url.origin!==env.AUTH_ORIGIN||request.headers.get('Origin')!==url.origin||!email||verified?.emailVerified!==true||
    typeof verified.uid!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(verified.uid))refuse(401,'Sign in first.');
 const uid='firebase:'+verified.uid;
 const admin=verified.provider==='google.com'&&email.email===env.CLEANLOOP_OWNER_EMAIL;
 // Invites still grant only the exact eligible institutional identity; domain alone grants no role.
 const domain=verified.provider==='google.com'&&!protectedDomains.has(email.domain)?email.domain:null;
 await run(env.DB,`INSERT INTO auth_users(id,email,hd,role) VALUES(?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET email=excluded.email,hd=excluded.hd,
    role=CASE WHEN excluded.role='admin' THEN 'admin' WHEN auth_users.role='admin' THEN 'public' ELSE auth_users.role END,
    campus=CASE WHEN excluded.role='admin' THEN NULL ELSE auth_users.campus END`,
    uid,email.email,domain,admin?'admin':'public');
 return json({ok:true},200,{'Set-Cookie':await session(request,env,uid)});
}
async function devLogin(req,env){
 const url=new URL(req.url);
 if(env.DEV_AUTH!=="1"||!loopback(url)) refuse(404,"Not found.");
 const {role}=await form(req);
 if(!["public","student","faculty","admin"].includes(role)) refuse(400,"Choose a valid synthetic role.");
 const campus=role==="student"||role==="faculty"?"vvce-demo":null;
 const uid="dev:"+role, email=role+"@vvce.test";
 const label={public:"Community Demo",student:"NSS Student Demo",faculty:"NSS Faculty Demo",admin:"Admin Demo"}[role];
 await env.DB.batch([
   sql(env.DB,"INSERT OR IGNORE INTO auth_colleges VALUES('vvce-demo','VVCE Demo College','vvce.test')"),
   sql(env.DB,"INSERT OR IGNORE INTO auth_users (id,email,hd,name,city,role,campus) VALUES(?,?,?,?,?,?,?)",
     uid,email,"vvce.test",label,"Mysuru",role,campus)
 ]);
 return json({ok:true},200,{"Set-Cookie":await session(req,env,uid)});
}
export async function authRoute(request,env,path,user){
 if(!recognized.has(path)) return null;
 try{
  const url=new URL(request.url), origin=allowedOrigin(url,env);
  if(!origin) refuse(404,"Not found.");
  if(!recognized.get(path).includes(request.method)) refuse(405,"Method not allowed.");
  if(request.method==="POST" &&
    (request.headers.get("Origin")!==origin || ![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site"))))
      refuse(403,"Request origin refused.");
  if(path==="/auth/google") return await startGoogle(request,env,origin);
  if(path==="/auth/callback") return await callback(request,env,origin);
  if(path==="/api/dev/login") return await devLogin(request,env);
  if(path==="/api/logout"){
    const token=cookieValue(request,SESSION);
    if(token) await run(env.DB,"DELETE FROM auth_sessions WHERE digest=?",await digest(token));
    return json({ok:true},200,{"Set-Cookie":cookie(SESSION,"",0,url.protocol==="https:")});
  }
  if(path==="/api/profile"){
    requireRole(user);
    const d=await form(request),name=safeText(d.name??"",80),city=safeText(d.city??"",80);
    if(!name) refuse(400,"Enter a display name.");
    await run(env.DB,"UPDATE auth_users SET name=?,city=? WHERE id=?",name,city,user.id);
    return json({user:{...user,name,city}});
  }
  if(path==="/api/profile/college"){
    requireRole(user);
    const data=await form(request);
    const entered=safeText(data.collegeName??"",120);
    const name=entered.normalize("NFKC").replace(/\s+/gu," ").trim();
    const key=name.toLocaleLowerCase("en-IN");
    if(name.length>120||key.length>120)refuse(400,"Invalid text.");
    if(!name)await run(env.DB,"DELETE FROM auth_college_profiles WHERE uid=?",user.id);
    else await run(env.DB,`INSERT INTO auth_college_profiles(uid,name,group_key) VALUES(?,?,?)
      ON CONFLICT(uid) DO UPDATE SET name=excluded.name,group_key=excluded.group_key`,user.id,name,key);
    return json({collegeName:name});
  }
  if(path==="/api/college-groups"){
    requireRole(user,"admin");
    const groups=await all(env.DB,`SELECT MIN(name) AS name,COUNT(*) AS members FROM auth_college_profiles
       GROUP BY group_key ORDER BY members DESC,name LIMIT 150`);
    return json({groups});
  }
  if(path==="/api/invites"){
    requireRole(user,"admin");
    return await createInvite(env,user,await form(request),origin);
  }
  if(path==="/api/invites/accept"){
    requireRole(user,"public");
    return await acceptInvite(env,user,await form(request),env.DEV_AUTH==="1"&&loopback(url));
  }
  requireRole(user,"admin","faculty");
  if(request.method==="GET"){
    const rows=await all(env.DB,"SELECT id,name,domain FROM auth_colleges WHERE (?='admin' OR id=?) ORDER BY name LIMIT 200",user.role,user.campus);
    return json({colleges:rows});
  }
  requireRole(user,"admin");
  const d=await form(request),name=safeText(d.name??"",120),domain=safeText(d.domain??"",253).toLowerCase();
  if(!name||!campusDomain.test(domain)||protectedDomains.has(domain)) refuse(400,"Enter the institution’s Workspace domain and name.");
  const id=random();
  try{await run(env.DB,"INSERT INTO auth_colleges VALUES(?,?,?)",id,name,domain);}
  catch(e){if(String(e).includes("UNIQUE")) refuse(409,"A college with this domain already exists.");throw e;}
  return json({college:{id,name,domain}},201);
 }catch(e){
  return e instanceof Fail?json({error:e.message},e.status):json({error:"Could not complete this account request."},500);
 }
}

const display=u=>u?{id:u.id,name:u.name||"NSS student"}:null;
export async function findStudent(env,campus,selector){
 if(typeof campus!=="string"||!short.test(campus)||typeof selector!=="string"||selector.length>254) return null;
 const q=selector.trim();
 const entry=await first(env.DB,`SELECT u.id,u.name FROM auth_users u JOIN auth_colleges c ON c.id=u.campus
 WHERE c.id=? AND u.role='student' AND u.hd=c.domain AND substr(u.email,instr(u.email,'@')+1)=c.domain
 AND (u.id=? OR u.email=?) AND (?='1' OR u.id NOT LIKE 'dev:%') ORDER BY (u.id=?) DESC LIMIT 1`,
 campus,q,q.toLowerCase(),env.DEV_AUTH==="1"?"1":"0",q);
 return display(entry);
}
export async function listStudents(env,campus){
 if(typeof campus!=="string"||!short.test(campus)) return [];
 const rows=await all(env.DB,`SELECT u.id,u.name FROM auth_users u JOIN auth_colleges c ON c.id=u.campus
 WHERE c.id=? AND u.role='student' AND u.hd=c.domain AND substr(u.email,instr(u.email,'@')+1)=c.domain
 AND (?='1' OR u.id NOT LIKE 'dev:%') ORDER BY u.name,u.id LIMIT 100`,campus,env.DEV_AUTH==="1"?"1":"0");
 return rows.map(display);
}
