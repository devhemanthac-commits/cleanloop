import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {hotspotRoute} from "./hotspots.mjs";
const origin="https://private.example.test", base="/api/hotspots";
const admin={id:"demo-admin",role:"admin"};
const faculty={id:"demo-faculty",role:"faculty",campus:"campus-a"};
const other={id:"other-faculty",role:"faculty",campus:"campus-b"};
const citizen={id:"citizen",role:"public"};
const migration=readFileSync(new URL("drizzle/0006_hotspots.sql",import.meta.url),"utf8");
const date=d=>d+"T10:00:00.000Z";

function fixture(t){
 const raw=new DatabaseSync(":memory:");
 t.after(()=>raw.close());
 raw.exec("PRAGMA foreign_keys=ON;");
 for(const f of ["0000_auth","0001_reports"]) raw.exec(readFileSync(new URL("drizzle/"+f+".sql",import.meta.url),"utf8"));
 const env={DB:{prepare(q){
  const ref=raw.prepare(q);return {bind(...a){return {first:async()=>ref.get(...a)??null,all:async()=>({results:ref.all(...a)})};}};
 }}};
 const report=(id,d,o={})=>{
  const c={campus:"campus-a",lat:12.31239,lon:76.64312,status:"verified",screening:"plastic",verified:date(d),done:null,duplicate:null,...o};
  raw.prepare(`INSERT INTO reports(id,owner,nonce,campus,lat,lon,note,photo_key,status,screening,created,updated,verified_at,completed,duplicate_of)
   VALUES(?,'person',?,?,?,?,'Private field text','private/photo.jpg',?,?,?,?,?,?,?)`)
  .run(id,id,c.campus,c.lat,c.lon,c.status,c.screening,date(d),date(d),c.verified,c.done,c.duplicate);
 };
 async function fetch(u,path=base,d,status=200){
  const r=new Request(origin+path,d===undefined?{}:{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(d)});
  const out=await hotspotRoute(r,env,path,u);assert.equal(out.status,status,await out.clone().text());
  assert.match(out.headers.get("Cache-Control"),/no-store/);
  return out.json();
 }
 return {raw,report,fetch};
}

test("idempotent historical backfill and campus-only coarse, de-duplicated site profiles",async t=>{
 const {raw,report,fetch}=fixture(t);
 report("old","2026-09-01",{status:"completed",done:date("2026-09-03")});
 report("same-day","2026-09-01",{screening:"Llama pre-check: relevant · plastic"});
 report("dupe","2026-09-18",{status:"duplicate",duplicate:"old"});
 report("pending","2026-09-20",{status:"queued",verified:null});
 report("other-campus","2026-09-20",{campus:"campus-b"});
 raw.exec(migration);
 raw.exec(migration);
 assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM hotspot_incidents").get().n,3);
 await fetch(null,base,undefined,401);
 await fetch(citizen,base,undefined,403);
 const {hotspots:[site]}=await fetch(faculty);
 assert.equal(site.lat,12.3125);
 assert.equal(site.lon,76.6425);
 assert.equal(site.observedDays,1);
 assert.equal(site.recurrences,0);
 assert.equal(site.status,"completed");
 const path=base+"/"+site.id;
 await fetch(other,path,undefined,404);
 await fetch(other,path,{condition:"bin_missing"},404);
 const {hotspot}=await fetch(faculty,path);
 assert.deepEqual(hotspot.categories,[{category:"plastic",observedDays:1}]);
 assert.equal(hotspot.pattern,"single verified observation day");
 assert.deepEqual(Object.keys(site).sort(),["id","lastObservedAt","lat","lon","observedDays","recurrences","responsibleUnit","status"]);
 assert.doesNotMatch(JSON.stringify(hotspot),/private\/photo|Private field text|12\.31239/);
 assert.equal((await fetch(admin)).hotspots.length,2);
});

test("new independent verified incident after completion reopens profile, not historical report",async t=>{
 const {raw,report,fetch}=fixture(t);
 raw.exec(migration);
 report("first","2026-09-01");
 let {hotspots:[site]}=await fetch(faculty);
 const {id}=site;
 assert.equal(site.status,"active");
 raw.prepare("UPDATE reports SET status='completed',completed=? WHERE id='first'").run(date("2026-09-03"));
 report("same-day-completion","2026-09-03");
 report("queued","2026-09-07",{status:"queued",verified:null});
 ({hotspots:[site]}=await fetch(faculty));
 assert.equal(site.status,"completed");
 raw.prepare("UPDATE reports SET status='verified',verified_at=? WHERE id='queued'").run(date("2026-09-08"));
 report("same-new-day","2026-09-07");
 ({hotspots:[site]}=await fetch(faculty));
 assert.equal(site.id,id);
 assert.equal(site.status,"reopened");
 assert.equal(site.recurrences,1);
 assert.equal(site.observedDays,3);
 assert.equal(raw.prepare("SELECT status FROM reports WHERE id='first'").get().status,"completed");
});

test("field observations are staff-only hints, descriptive comparison requires coverage on both sides",async t=>{
 const {raw,report,fetch}=fixture(t);
 raw.exec(migration);
 report("before","2026-05-02",{status:"completed",done:date("2026-05-09")});
 const {hotspots:[site]}=await fetch(faculty), path=base+"/"+site.id;
 await fetch(faculty,path,{condition:"unknown_external_claim"},400);
 await fetch(citizen,path,{condition:"bin_missing"},403);
 const {observation}=await fetch(faculty,path,{condition:"bin_missing",note:"No maintained bin observed during walk."},201);
 assert.equal(observation.condition,"bin_missing");
 assert.equal((await fetch(faculty,path)).hotspot.evaluation.state,"insufficient-evidence");
 const seeds=raw.prepare("INSERT INTO hotspot_observations(id,site_id,actor,condition,note,at) VALUES(?,?,?,?,'',?)");
 for(const [i,d] of ["2026-04-20","2026-04-22","2026-05-02","2026-05-05","2026-05-10","2026-05-14","2026-06-01","2026-06-03"].entries())
   seeds.run("obs-"+i,site.id,faculty.id,i<2?"inspection_waste":"inspection_clear",date(d));
 const {hotspot}=await fetch(faculty,path);
 assert.equal(hotspot.evaluation.state,"descriptive-comparison");
 assert.equal(hotspot.evaluation.before.inspectionDays,4);
 assert.equal(hotspot.evaluation.after.inspectionDays,4);
 assert.equal(hotspot.evaluation.before.inspectionDaysWithWaste,2);
 assert.equal(hotspot.evaluation.after.inspectionDaysWithWaste,0);
 assert.equal(hotspot.suspectedCauses[0].condition,"bin_missing");
 assert.match(hotspot.suspectedCauses[0].interpretation,/possible/);
 assert.doesNotMatch(JSON.stringify(hotspot),/demo-faculty/);
});
