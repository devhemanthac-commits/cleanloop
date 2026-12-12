const SLOT=30*60*1000;
const query=(e,s,...p)=>e.DB.prepare(s).bind(...p);
const all=(e,s,...p)=>query(e,s,...p).all();
// Floor, not truncation, so negative coordinates use the same grid as the scheduled snapshot.
const coord=s=>`(CAST(${s}*200 AS INTEGER)-CASE WHEN ${s}*200<CAST(${s}*200 AS INTEGER) THEN 1 ELSE 0 END+0.5)/200.0`;

// Execute in the same database transaction as the confirmed report and audit. Touch only
// the new coarse cell, never the ordinary source tables, window or scanned watermark.
// If the snapshot already contains that cell, leave its count alone until date dedup at refresh.
export function publishAdminCell(e,id,at){
 return query(e,`WITH pin AS (
   SELECT ${coord('r.lat')} AS lat,${coord('r.lon')} AS lon
   FROM reports r INNER JOIN activity_log a ON a.report_id=r.id
   WHERE r.id=? AND r.status='verified' AND a.action='admin-publish' AND a.actor=r.owner
 )
 UPDATE heatmap_snapshot SET
  body=json_insert(body,'$.cells[#]',json((SELECT json_object('lat',lat,'lon',lon,'count',1) FROM pin))),
  version=version+1,published_at=?
 WHERE id=1 AND EXISTS (
  SELECT 1 FROM pin WHERE NOT EXISTS (
    SELECT 1 FROM json_each(heatmap_snapshot.body,'$.cells') AS c
    WHERE json_extract(c.value,'$.lat')=pin.lat AND json_extract(c.value,'$.lon')=pin.lon
  )
 ) RETURNING version`,id,at);
}
export async function refreshHeatmap(e,at=Date.now()){
 const slot=Math.floor(at/SLOT);
 const current=await query(e,'SELECT * FROM heatmap_snapshot WHERE id=1').first();
 if(!current)throw Error('Heatmap schema not installed.');
 if(slot<=current.last_slot)return 'same-window';
 if(current.change_number===current.scanned_number)return 'unchanged';
 const [cells,bins]=await Promise.all([
  all(e,`SELECT ${coord('lat')} AS lat,${coord('lon')} AS lon,COUNT(DISTINCT substr(created,1,10)) AS count
     FROM reports WHERE status IN ('verified','assigned','evidence_submitted')
     GROUP BY 1,2 ORDER BY count DESC,lat,lon LIMIT 250`),
  all(e,'SELECT id,name,lat,lon FROM bins ORDER BY created DESC,id LIMIT 250')
 ]);
 const body=JSON.stringify({cells:cells.results,bins:bins.results});
 const changed=body!==current.body;
 const row=await query(e,`UPDATE heatmap_snapshot SET scanned_number=?,last_slot=?,version=version+?,
   published_at=CASE WHEN ?=1 THEN ? ELSE published_at END,body=?
   WHERE id=1 AND change_number=? AND last_slot<? RETURNING version`,
   current.change_number,slot,Number(changed),Number(changed),new Date(at).toISOString(),body,current.change_number,slot).first();
 return row?(changed?'published':'no-visible-delta'):'concurrent-change';
}
export async function readHeatmap(e,r){
 const snapshot=await query(e,'SELECT version,published_at,body FROM heatmap_snapshot WHERE id=1').first();
 if(!snapshot)throw Error('Heatmap schema not installed.');
 const etag='"cleanloop-map-'+snapshot.version+'"';
 const h={'Cache-Control':'public, max-age=0, must-revalidate','ETag':etag,'X-Content-Type-Options':'nosniff'};
 if(r.headers.get('If-None-Match')===etag)return new Response(null,{status:304,headers:h});
 return Response.json({...JSON.parse(snapshot.body),version:snapshot.version,publishedAt:snapshot.published_at},{headers:h});
}
