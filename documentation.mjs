import {serverLanguage,serverCopy,serverError} from './public/translations.js';
const q=(e,sql,...p)=>e.DB.prepare(sql).bind(...p);
const csvCell=x=>'"'+String(x??'').replace(/^[\s]*[=+@\-]/,"'$&").replaceAll('"','""')+'"';
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const j=(x,status=200)=>Response.json(x,{status,headers});
const kinds={activity:"NSS activity summary",monthly:"Monthly NSS summary",evidence:"Private before-and-after evidence",funding:"Infrastructure funding proposal (draft)",impact:"Intervention and recurrence summary",municipal:"Municipal recommendation (draft)",sponsor:"Installed infrastructure summary (draft)"};
function day(s){if(!/^\d{4}-\d\d-\d\d$/.test(s??''))return null;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:null;}
const shortId=/^[a-z0-9_-]{1,128}$/i;
export async function documentationRoute(request,e,path,u){
 if(path!=='/api/documentation')return null;
 const query=new URL(request.url).searchParams,kind=query.get('kind')||'monthly',format=query.get('format')||'print';
 const lang=serverLanguage(query.get('lang'));
 const issue=(message,status)=>j({error:serverError(message,lang)},status);
 if(request.method!=='GET')return issue('Method not allowed.',405);
 if(!u||!['admin','faculty'].includes(u.role))return issue('NSS coordinator access required.',u?403:401);
 if(!Object.hasOwn(kinds,kind)||!['print','csv','geojson'].includes(format))return issue('Choose a supported report and format.',400);
 const t=s=>serverCopy(s,lang);
 const a=s=>esc(t(s));
 const until=Date.now(),first=day(query.get('from'))??(query.has('from')?null:until-30*86400000),end=day(query.get('to'))??(query.has('to')?null:until);
 if(first===null||end===null||end<=first||end-first>93*86400000)return issue('Choose a date window of up to 93 days (end date excluded).',400);
 const requested=query.get('campus');
 if(requested&&(!shortId.test(requested)||(u.role==='faculty'&&u.campus!==requested)))return issue('This campus is outside your access.',403);
 const scope=u.role==='faculty'?u.campus:requested;
 if(u.role==='faculty'&&!scope)return issue('No college is assigned.',403);
 const p=[scope,scope,new Date(first).toISOString(),new Date(end).toISOString()];
 const rows=(await q(e,`SELECT status,COUNT(*) AS count FROM reports WHERE (? IS NULL OR campus=?)
  AND created>=? AND created<? GROUP BY status ORDER BY status`,...p).all()).results;
 const cases=(await q(e,`SELECT COUNT(DISTINCT a.report_id) AS count FROM activity_log a JOIN reports r ON r.id=a.report_id
  WHERE (? IS NULL OR r.campus=?) AND a.at>=? AND a.at<? AND a.action='reopen'`,...p).first()).count;
 const base=[['Verified or assigned cases',rows.filter(x=>['verified','assigned','evidence_submitted'].includes(x.status)).reduce((a,b)=>a+b.count,0)],
 ['Completed or closed cases',rows.filter(x=>['completed','closed'].includes(x.status)).reduce((a,b)=>a+b.count,0)],['Distinct cases reopened',cases]];
 const geo=(await q(e,`SELECT CAST(lat*200 AS INTEGER) AS ilat,CAST(lon*200 AS INTEGER) AS ilon,COUNT(DISTINCT substr(created,1,10)) AS days
 FROM reports WHERE (? IS NULL OR campus=?) AND created>=? AND created<? AND verified_at IS NOT NULL
 AND status IN ('verified','assigned','evidence_submitted','completed','closed')
 GROUP BY 1,2 ORDER BY days DESC,ilat,ilon LIMIT 125`,...p).all()).results;
 const publicCells=geo.map(x=>({lat:(x.ilat+(x.ilat<0?-.5:.5))/200,lon:(x.ilon+(x.ilon<0?-.5:.5))/200,count:x.days}));
 if(kind==='evidence'&&format!=='print')return issue('Private evidence is print-only inside the approved workspace.',400);
 if(format==='geojson'){
  const features=publicCells.map(x=>({type:'Feature',geometry:{type:'Point',coordinates:[x.lon,x.lat]},properties:{verified_site_days:x.count}}));
  return new Response(JSON.stringify({type:'FeatureCollection',features}),{headers:{...headers,'Content-Type':'application/geo+json','Content-Disposition':'attachment; filename="cleanloop-verified-areas.geojson"'}});
 }
 if(format==='csv'){
  const lines=[['Metric','Count'],...base,[],['Approximate latitude','Approximate longitude','Verified site-days'],...publicCells.map(x=>[x.lat,x.lon,x.count])];
  return new Response(lines.map(x=>x.map(v=>csvCell(typeof v==='string'?t(v):v)).join(',')).join('\r\n'),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="cleanloop-nss-summary.csv"'}});
 }
 let media='';
 if(kind==='evidence'){
  const reportId=query.get('report')||'';
  if(!/^[a-f0-9-]{36}$/i.test(reportId))return issue('Choose an evidence-backed report from your review queue.',400);
  const report=await q(e,`SELECT id,status,after_key,completed FROM reports WHERE id=? AND (? IS NULL OR campus=?) AND verified_at IS NOT NULL`,reportId,scope,scope).first();
  if(!report)return issue('Evidence report not found in your scope.',404);
  const url='/api/evidence/'+encodeURIComponent(report.id);
  media='<h2>'+a('Evidence')+': '+a(report.status.replaceAll('_',' '))+'</h2><p>'+a('Completed')+': '+a(report.completed??'Not recorded')+'</p><figure><img alt="'+a('Before evidence')+'" src="'+url+'"><figcaption>'+a('Before')+'</figcaption></figure>'+(report.after_key?'<figure><img alt="'+a('After evidence')+'" src="'+url+'?kind=after"><figcaption>'+a('After')+'</figcaption></figure>':'<p>'+a('No after-photo recorded.')+'</p>');
 }
 const guidance={funding:'Use the staff placement simulator to attach assumptions and estimated cost. This draft does not authorize spending.',sponsor:'Confirm bin ownership, inspection dates, and sponsor attribution manually. This draft is not a financial statement.',impact:'Counts are descriptive. They do not prove that an intervention caused the change.',municipal:'Approximate cells are not installation sites. Verify conditions, access, and ongoing collection in the field.',monthly:'Service hours are not recorded by this build; do not infer hours from report counts.'}[kind]||'Confirm activity details and participants with the faculty coordinator before filing.';
 const h='<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+a(kinds[kind])+'</title><style>body{max-width:760px;margin:2rem auto;padding:1rem;font:16px/1.45 system-ui}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;text-align:left;padding:.5rem}img{width:min(100%,420px);max-height:320px;object-fit:contain}figure{break-inside:avoid}@media print{body{margin:0}}</style><body><p>'+a('CleanLoop · NSS documentation')+'</p><h1>'+a(kinds[kind])+'</h1><p>'+a('Generated draft, not a signed certificate. Use the browser’s Print → Save as PDF.')+'</p><p>'+a('Window (UTC)')+': '+new Date(first).toISOString().slice(0,10)+' → '+new Date(end).toISOString().slice(0,10)+' · '+a('End date, excluded (UTC)')+'.'+'</p><p>'+a(guidance)+'</p>'+(kind==='evidence'?media:'<table><thead><tr><th>'+a('Measure')+'</th><th>'+a('Count')+'</th></tr></thead><tbody>'+base.map(([key,b])=>'<tr><td>'+a(key)+'</td><td>'+esc(b)+'</td></tr>').join('')+'</tbody></table><p>'+a('Verified areas are available as aggregate CSV or GeoJSON.')+'</p>')+'<p>'+a('Faculty review and any certification are separate manual steps.')+'</p></body></html>';
 return new Response(h,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
