import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {localEnv} from "./support/local-adapter.mjs";
import worker from "./worker.mjs";

const origin="http://127.0.0.1:8787";
const image=await readFile(new URL("public/sample-before.jpg",import.meta.url));
const fast="/api/admin/publish-report";
const regular="/api/reports";
const headers={"X-Admin-Confirmed":"1","X-Admin-Reason":encodeURIComponent("I personally observed this litter.")};

test("confirmed admin publishing is scoped, audited, and reconciled without ordinary reports leaking",async t=>{
 const {env,sqlite}=await localEnv();
 t.after(()=>sqlite.close());
 const queue=[],tasks=[];
 env.REPORT_QUEUE={async send(body){queue.push(body.id);}};
 const map=await worker.scheduled({scheduledTime:Date.now()},env);
 assert.ok(map);
 const snapshot=()=>sqlite.prepare("SELECT * FROM heatmap_snapshot WHERE id=1").get();
 const start=snapshot(), slot=start.last_slot;
 const request=(path,{cookie,body,headers={},method=body===undefined?"GET":"POST"}={})=>worker.fetch(
  new Request(origin+path,{method,body,headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(method==="POST"?{Origin:origin}:{})}}),
  env,{waitUntil(p){tasks.push(p);}});
 async function post(path,d,cookie){
  return request(path,{cookie,body:JSON.stringify(d),headers:{"Content-Type":"application/json"}});
 }
 async function login(role){
  const res=await post("/api/dev/login",{role});
  assert.equal(res.status,200);
  return res.headers.get("Set-Cookie").split(";")[0];
 }
 const [admin,faculty,citizen]=await Promise.all([login("admin"),login("faculty"),login("public")]);
 async function submit(path,cookie,lat,{nonce=crypto.randomUUID(),opts={},pic=image}={}){
  return request(path,{cookie,body:pic,headers:{
    "Content-Type":"image/jpeg","X-Report-Key":nonce,"X-Latitude":String(lat),"X-Longitude":"76.6431",
    "X-Evidence-Consent":"1",...opts}});
 }
 assert.equal((await submit(fast,undefined,12.312,{opts:headers})).status,401);
 assert.equal((await submit(fast,faculty,12.312,{opts:headers})).status,403);
 assert.equal((await submit(fast,admin,12.312)).status,400);
 assert.equal((await submit(fast,admin,12.312,{opts:{...headers,"X-Evidence-Consent":"0"}})).status,400);
 assert.equal((await submit(fast,admin,12.312,{opts:headers,pic:new Uint8Array([1,2,3])})).status,422);
 const ordinaryNonce=crypto.randomUUID();
 const ordinary=(await (await submit(regular,admin,12.322,{nonce:ordinaryNonce,opts:headers})).json()).report;
 assert.equal(ordinary.status,"queued");
 const ordinaryVerify=await post("/api/review",{id:ordinary.id,action:"verify",reason:"Ordinary approval"},admin);
 assert.equal(ordinaryVerify.status,200);
 assert.equal((await submit(fast,admin,12.322,{nonce:ordinaryNonce,opts:headers})).status,409);
 const queued=(await (await submit(regular,citizen,12.332)).json()).report;
 assert.equal(queued.status,"queued");
 const pendingBin=await post("/api/bins",{name:"Synthetic bin",responsible:"NSS demo",lat:12.354,lon:76.64,confirmed:true},admin);
 assert.equal(pendingBin.status,201);
 const oldEtag=(await request("/api/map")).headers.get("ETag");
 assert.deepEqual((await (await request("/api/map")).json()).cells,[]);
 const nonce=crypto.randomUUID();
 const immediate=await submit(fast,admin,12.312,{nonce,opts:headers});
 assert.equal(immediate.status,201,await immediate.clone().text());
 const {report}=await immediate.json();
 assert.equal(report.status,"verified");
 assert.equal(report.screening,"admin confirmed");
 const mapResponse=await request("/api/map",{headers:{"If-None-Match":oldEtag}});
 assert.equal(mapResponse.status,200);
 const etag=mapResponse.headers.get("ETag");
 assert.notEqual(etag,oldEtag);
 assert.equal((await request("/api/map",{headers:{"If-None-Match":etag}})).status,304);
 const visible=await mapResponse.json();
 assert.deepEqual(visible.cells,[{lat:12.3125,lon:76.6425,count:1}]);
 assert.deepEqual(visible.bins,[]);
 assert.equal(snapshot().last_slot,slot);
 assert.equal(snapshot().scanned_number,start.scanned_number);
 const audit=sqlite.prepare("SELECT actor,action,note FROM activity_log WHERE report_id=?").all(report.id);
 assert.deepEqual(audit.map(a=>({...a})),[{actor:"dev:admin",action:"admin-publish",note:"I personally observed this litter."}]);
 const repeat=await submit(fast,admin,12.312,{nonce,opts:headers});
 assert.equal(repeat.status,200);
 assert.equal((await repeat.json()).report.id,report.id);
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM activity_log WHERE report_id=?").get(report.id).n,1);
 const sameCell=await submit(fast,admin,12.3122,{opts:headers});
 assert.equal(sameCell.status,201);
 assert.equal((await request("/api/map")).headers.get("ETag"),etag);
 await Promise.all(tasks);
 assert.deepEqual(queue,[ordinary.id,queued.id]);
 assert.equal(await worker.scheduled({scheduledTime:slot*1_800_000+20},env),"same-window");
 assert.equal(await worker.scheduled({scheduledTime:(slot+1)*1_800_000+20},env),"published");
 const next=await (await request("/api/map")).json();
 assert.deepEqual(next.cells,[{lat:12.3125,lon:76.6425,count:1},{lat:12.3225,lon:76.6425,count:1}]);
 assert.equal(next.bins.length,1);
});
