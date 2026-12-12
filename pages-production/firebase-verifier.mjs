// Firebase ID token claims: https://firebase.google.com/docs/auth/admin/verify-id-tokens
export const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const ALG = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const KID = /^[A-Za-z0-9_-]{1,128}$/;
const utf8 = new TextDecoder("utf-8",{fatal:true});
const encoder = new TextEncoder();
const caches = new WeakMap();
// Workers host methods must be called with their original receiver.
// Use manual redirects and reject all non-2xx replies: redirect:error requires a newer Cloudflare compatibility date.
const fetchKeys = (url, init) => globalThis.fetch(url, init);
const CLOCK_SKEW_SECONDS = 10;
const plainObject = value => value!==null && typeof value==="object" && !Array.isArray(value);
const error = () => new Error("Firebase ID token verification failed.");
function decode(s){
  if(typeof s!=="string"||!BASE64URL.test(s)||s.length%4===1) throw error();
  const b64=s.replace(/-/g,"+").replace(/_/g,"/");
  const raw=atob(b64);
  if(btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")!==s) throw error();
  return Uint8Array.from(raw, c=>c.charCodeAt(0));
}
function part(s){
  const o=JSON.parse(utf8.decode(decode(s)));
  if(!plainObject(o)) throw error();
  return o;
}

async function readLimited(response){
  const limit=32768, headers=response.headers;
  const length=headers.get("Content-Length");
  if(length!==null && (!/^\d+$/.test(length)||Number(length)>limit)) throw error();
  if(!response.body) throw error();
  const r=response.body.getReader();
  const bytes=new Uint8Array(limit);
  let size=0;
  for(;;){
    const {value,done}=await r.read();
    if(done) break;
    if(size+value.length>limit){ await r.cancel(); throw error(); }
    bytes.set(value,size);
    size+=value.length;
  }
  return JSON.parse(utf8.decode(bytes.subarray(0,size)));
}
function freshness(headers){
  const c=headers.get("Cache-Control")??"";
  if(/(?:^|,)\s*(?:no-cache|no-store)(?:\s*=|\s*,|\s*$)/i.test(c)) return 0;
  const max=Number(c.match(/(?:^|,)\s*max-age\s*=\s*"?([0-9]+)/i)?.[1]??0);
  const age=Number(headers.get("Age")??0);
  if(!Number.isFinite(max)||!Number.isFinite(age)||age<0) return 0;
  return Math.max(0,Math.min(3600,max-age))*1000;
}
async function download(get){
  const ctl=new AbortController();
  const timeout=setTimeout(()=>ctl.abort(),3500);
  try {
    const res=await get(FIREBASE_JWKS_URL,{method:"GET",redirect:"manual",signal:ctl.signal,headers:{Accept:"application/json"}});
    // The upstream is fixed and redirects disabled; URL serialization may escape @.
    if(!res.ok||res.redirected) throw error();
    const doc=await readLimited(res);
    if(!plainObject(doc)||!Array.isArray(doc.keys)||doc.keys.length<1||doc.keys.length>12) throw error();
    const keys=new Map();
    for(const k of doc.keys){
      if(!plainObject(k)||typeof k.kid!=="string"||!KID.test(k.kid)||keys.has(k.kid)||
        k.kty!=="RSA"||k.alg!=="RS256"||k.use!=="sig"||k.e!=="AQAB"||Object.hasOwn(k,"d")) throw error();
      const modulus=decode(k.n);
      if(modulus.length!==256 || modulus[0]<128 || modulus.at(-1)%2!==1) throw error();
      const key=await crypto.subtle.importKey("jwk",{kty:"RSA",n:k.n,e:k.e,alg:"RS256",use:"sig"},ALG,false,["verify"]);
      keys.set(k.kid,key);
    }
    return {keys,until:Date.now()+freshness(res.headers)};
  } finally { clearTimeout(timeout); }
}

async function getKey(kid,get){
  let state=caches.get(get);
  if(!state){ state={cache:null,inflight:0,refreshAt:0,failedAt:0}; caches.set(get,state); }
  const t=Date.now();
  const fresh=state.cache?.until>t;
  const current=fresh ? state.cache.keys.get(kid) : null;
  if(current) return current;
  // Do not share in-flight I/O promises across independent Worker requests.
  if(state.inflight>=2 || t<state.failedAt || (fresh && t<state.refreshAt)) throw error();
  state.refreshAt=t+30_000; // bound forced reload from an unknown kid
  state.inflight++;
  try {
    const cache=await download(get);
    state.cache=cache;
    const key=cache.keys.get(kid);
    if(!key) throw error();
    return key;
  } catch {
    state.failedAt=Date.now()+3000;
    throw error();
  } finally { state.inflight--; }
}

/**
 * Verify a Firebase Auth ID token for a configured project.
 * Returns only {uid,provider,emailVerified}. A generic Error signifies all failures.
 * Test hooks in options (fetch and nowSeconds) must be supplied by trusted code only.
 * This is signature/time verification, not a per-user Firebase revocation check.
 */
export async function verifyFirebaseToken(token,projectId,options={}){
  try {
    if(typeof projectId!=="string"||!(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/).test(projectId)
        ||typeof token!=="string"||token.length>16384) throw error();
    const segments=token.split(".");
    if(segments.length!==3) throw error();
    const [h,p,s]=segments;
    const header=part(h);
    if(header.alg!=="RS256"||typeof header.kid!=="string"||!KID.test(header.kid)
        ||(header.typ!==undefined&&header.typ!=="JWT")
        ||["crit","jku","jwk","x5u","x5c","b64"].some(k=>Object.hasOwn(header,k))) throw error();
    const claims=part(p);
    const {aud,iss,iat,exp,auth_time:authTime,sub,nbf,email_verified:emailVerified,firebase}=claims;
    const now=options.nowSeconds??Math.floor(Date.now()/1000);
    if(!Number.isSafeInteger(now)||aud!==projectId||iss!=="https://securetoken.google.com/"+projectId
       ||![iat,exp,authTime].every(n=>Number.isSafeInteger(n) && n>0)
       ||iat>now+CLOCK_SKEW_SECONDS||exp<=now||exp<=iat||exp-iat>3600+CLOCK_SKEW_SECONDS||authTime>iat+CLOCK_SKEW_SECONDS
       ||(nbf!==undefined&&(!Number.isSafeInteger(nbf)||nbf>now))
       ||typeof sub!=="string"||sub.length<1||sub.length>128||sub.trim()!==sub
       ||/[\u0000-\u001f\u007f-\u009f]/u.test(sub)
       ||(Object.hasOwn(claims,"user_id")&&claims.user_id!==sub)
       ||emailVerified!==true || !plainObject(firebase) || Object.hasOwn(firebase,"tenant")
       ||!["google.com","password"].includes(firebase.sign_in_provider)) throw error();
    const signature=decode(s);
    if(signature.length!==256) throw error();
    const key=await getKey(header.kid,options.fetch??fetchKeys);
    if(!await crypto.subtle.verify(ALG,key,signature,encoder.encode(h+"."+p))) throw error();
    if(options.nowSeconds===undefined && exp<=Math.floor(Date.now()/1000)) throw error();
    return {uid:sub,provider:firebase.sign_in_provider,emailVerified:true,email:claims.email};
  } catch {
    throw error();
  }
}

// Use Firebase's own authenticated lookup if the edge cannot validate a token
// locally. Only the pinned project can participate; no caller-supplied URL.
export async function verifyFirebaseAccount(token, projectId, apiKey, options={}){
  let stage="format";
  try {
    if (typeof token!=="string"||token.length>16384||typeof apiKey!=="string"||!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey)) throw error();
    const segments=token.split(".");
    if(segments.length!==3) throw error();
    const h=part(segments[0]), p=part(segments[1]);
    if(h.alg!=="RS256"||typeof h.kid!=="string"||!KID.test(h.kid)||decode(segments[2]).length!==256) throw error();
    stage="project";
    const {aud,iss,exp,iat,sub,email_verified,firebase}=p;
    const now=options.nowSeconds??Math.floor(Date.now()/1000);
    if(aud!==projectId||iss!=="https://securetoken.google.com/"+projectId)throw error();
    stage="time";
    if(!Number.isSafeInteger(exp)||exp<=now||!Number.isSafeInteger(iat)||iat>now+CLOCK_SKEW_SECONDS||exp<=iat)throw error();
    stage="account";
    if(typeof sub!=="string"||!sub||sub.length>128||sub.trim()!==sub||/[\u0000-\u001f\u007f-\u009f]/u.test(sub)
        ||email_verified!==true||!plainObject(firebase)||Object.hasOwn(firebase,"tenant")
        ||!["google.com","password"].includes(firebase.sign_in_provider)) throw error();
    const endpoint="https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(apiKey);
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),4000);
    try{
      const get=options.fetch??fetchKeys;
      stage="connection";
      const res=await get(endpoint,{method:"POST",redirect:"manual",signal:ctl.signal,
        headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({idToken:token})});
      stage=res.redirected?"redirect":("upstream-"+res.status);
      if(!res.ok||res.redirected)throw error();
      stage="response";
      const {users}=await readLimited(res);
      if(!Array.isArray(users)||users.length!==1)throw error();
      const account=users[0];
      if(!plainObject(account)||account.localId!==sub||account.emailVerified!==true||account.disabled===true)throw error();
      if(options.nowSeconds===undefined&&exp<=Math.floor(Date.now()/1000))throw error();
      return {uid:sub,provider:firebase.sign_in_provider,emailVerified:true,email:account.email};
    } finally {clearTimeout(timer);}
  } catch {throw Object.assign(error(),{stage});}
}
