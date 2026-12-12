import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {assetsManagementRoute} from './assets-management.mjs';

const student={id:'student-a',role:'student',campus:'a'};
const other={id:'student-b',role:'student',campus:'b'};
const coordinator={id:'faculty-a',role:'faculty',campus:'a'};
const outside={id:'faculty-b',role:'faculty',campus:'b'};
const admin={id:'admin-test',role:'admin',campus:null};
const p='/api/zones', b='/api/bins/registry', origin='https://cleanloop.test';
function setup(){
 const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON');
 for(const f of ['0000_auth.sql','0001_reports.sql','0003_nss-matching.sql','0007_assets_management.sql'])
  d.exec(readFileSync(new URL('./drizzle/'+f,import.meta.url),'utf8'));
 d.exec("INSERT INTO auth_colleges VALUES('a','Unit A','a.test'),('b','Unit B','b.test')");
 const user=d.prepare('INSERT INTO auth_users(id,email,role,campus) VALUES (?,?,?,?)');
 for(const u of [student,other,coordinator,outside,admin])user.run(u.id,u.id+'@example.test',u.role,u.campus);
 d.exec("INSERT INTO nss_service_areas VALUES('a',12.32,76.63,3,1,'now'),('b',12.32,76.66,3,1,'now')");
 d.exec("INSERT INTO bins VALUES('stable-bin-id','Park bin',12.32,76.63,'Private operator contact','2026-12-01')");
 const env={DB:{prepare:s=>({bind:(...params)=>({first:async()=>d.prepare(s).get(...params)||null,all:async()=>({results:d.prepare(s).all(...params)}),run:async()=>d.prepare(s).run(...params)})})}};
 return async (path,u,data,host=origin)=>{
  const req=new Request(origin+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json',Origin:host},body:JSON.stringify(data)});
  const res=await assetsManagementRoute(req,env,path,u);
  return {status:res.status,data:await res.json()};
 };
}
const proposed={name:'Market edge',lat:12.32,lon:76.63,radiusM:120,plan:'Walk through weekly and check the bins'};
test('zone proposals require mapped ownership; outside/staff scope protected',async()=>{
 const call=setup();
 assert.equal((await call(p,null)).status,401);
 assert.equal((await call(p,coordinator,proposed)).status,403);
 assert.equal((await call(p,student,{...proposed,lat:12.4})).status,400);
 const {data:{zone}}=await call(p,student,proposed);assert.equal(zone.status,'proposed');
 assert.equal((await call(p,other)).data.zones.length,0);
 assert.equal((await call(p,outside)).data.zones.length,0);
 assert.equal((await call(p+'/decision',outside,{id:zone.id,action:'approve',reason:'Attempt'})).status,404);
 assert.equal((await call(p+'/decision',student,{id:zone.id,action:'approve',reason:'Attempt'})).status,403);
 assert.equal((await call(p+'/decision',coordinator,{id:zone.id,action:'approve',reason:'Safe authorized location'})).data.zone.status,'adopted');
 assert.equal((await call(p+'/check',student,{id:zone.id,note:'No overflow seen'})).status,201);
 const visible=(await call(p,student)).data.zones[0];
 assert.equal(visible.checks[0].note,'No overflow seen');assert.equal(visible.student,undefined);
});
test('overlap guard is atomic and allows different area or ended assignment',async()=>{
 const call=setup();const a=(await call(p,student,proposed)).data.zone;
 const b=(await call(p,student,{...proposed,name:'Nearby'})).data.zone;
 const approve=id=>call(p+'/decision',coordinator,{id,action:'approve',reason:'Checked'});
 const results=await Promise.all([approve(a.id),approve(b.id)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 const winner=results.find(x=>x.status===200).data.zone;
 assert.equal((await call(p+'/decision',coordinator,{id:winner.id,action:'end',reason:'Assignment ended'})).status,200);
 assert.equal((await approve(winner.id===a.id?b.id:a.id)).status,200);
});
test('public bin returns stable ID with no operator information; management and private inspections scoped',async()=>{
 const call=setup();const path=b+'/stable-bin-id';
 const {data}=await call(path,null);
 assert.deepEqual(Object.keys(data.bin).sort(),['id','lat','lon','name','status']);
 assert.equal(data.bin.id,'stable-bin-id');
 assert.equal((await call(b,outside)).data.bins.length,0);
 assert.equal((await call(path,outside,{status:'active',maintenancePlan:'Refill',capacityLitres:100})).status,404);
 const update=await call(path,coordinator,{status:'needs_service',maintenancePlan:'Internal collection notes',capacityLitres:100});
 assert.equal(update.data.bin.scanPath,'/#bin=stable-bin-id');
 assert.equal((await call(path+'/inspect',coordinator,{condition:'overflowing',note:'Internal inspection history'})).status,201);
 assert.equal((await call(path+'/inspect',null)).status,401);
 assert.equal((await call(path+'/inspect',admin)).data.inspections.length,1);
 const publicView=(await call(path,null)).data;
 assert.equal(publicView.bin.status,'needs_service');
 assert.doesNotMatch(JSON.stringify(publicView),/Internal|Private operator|capacity/);
 assert.equal((await call(path,coordinator,{status:'active',maintenancePlan:'foo',capacityLitres:100},'https://unrelated.test')).status,403);
});
