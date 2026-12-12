import {setErrorText,setAppText} from './language.js';
import {qrSvg} from './local-qr.js';
/** Mount with {api,feedback,member,onReportBin}; call refresh on workspace entry. */
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const control=(name,label,type='text',attributes='')=>`<label>${label}<input name="${name}" type="${type}" ${attributes}></label>`;
const showDate=v=>v?escape(new Date(v).toLocaleString('sv-SE',{timeZone:'Asia/Kolkata'})):'Not recorded';
const human=v=>escape(String(v??'').replaceAll('_',' '));
const applicable=u=>['student','faculty','admin'].includes(u?.role);
const isStaff=u=>['faculty','admin'].includes(u?.role);
const binHash=()=>new URLSearchParams(location.hash.slice(1)).get('bin');
export function mountAssetsManagement({api,feedback,member,onReportBin},nodes={}){
 let sequence=0,overviewMap=null;
 const {workspace,scan}=nodes;
 async function showBin(){
  if(!scan)return;
  const id=binHash();
  scan.hidden=!id;
  if(!id){scan.replaceChildren();return;}
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)){scan.textContent='This bin link is invalid.';return;}
  setAppText(scan,'Looking up this bin…');
  try{
   const {bin}=await api('bins/registry/'+encodeURIComponent(id));
   if(id!==binHash())return;
   scan.innerHTML=`<p class="eyebrow">BIN LOOKUP</p><h2 data-user-content>${escape(bin.name)}</h2><p>Status: ${human(bin.status)}</p>${onReportBin?'<button type="button">Report overflow here</button>':''}`;
   if(onReportBin)scan.querySelector('button').addEventListener('click',()=>onReportBin(bin));
  }catch(e){if(id===binHash())setErrorText(scan,e.message);}
 }
 function mapPicker(host,fields){
  overviewMap?.remove();overviewMap=null;
  if(!globalThis.L||!host)return;
  host.style.height='205px';
  overviewMap=L.map(host,{scrollWheelZoom:false}).setView([12.32,76.63],14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(overviewMap);
  let point=null;
  overviewMap.on('click',p=>{
   fields.lat.value=p.latlng.lat.toFixed(5);fields.lon.value=p.latlng.lng.toFixed(5);
   if(point)point.setLatLng(p.latlng);else point=L.circleMarker(p.latlng,{radius:8}).addTo(overviewMap);
  });
 }
 async function refresh(){
  if(!workspace)return;
  const u=member(),turn=++sequence;
  overviewMap?.remove();overviewMap=null;
  workspace.hidden=!applicable(u);
  workspace.textContent='';
  if(!applicable(u))return;
  setAppText(workspace,'Loading zones and bin operations…');
  try{
  const [{zones},{bins}]=await Promise.all([api('zones'),isStaff(u)?api('bins/registry'):Promise.resolve({bins:[]})]);
  if(turn!==sequence||member()?.id!==u.id)return;
  const proposed=u.role==='student'?`<form data-job="propose">
   ${control('name','Zone name','text','required maxlength="80"')}
   <p class="small muted">Tap the map or enter latitude and longitude. Your entire proposed zone must fit inside your NSS unit.</p>
   <div data-zone-map aria-label="Pick a proposed zone center"></div>
   <div class="pair">${control('lat','Latitude','number','required step="any" min="-89" max="89"')}${control('lon','Longitude','number','required step="any" min="-180" max="180"')}</div>
   ${control('radiusM','Approximate radius (metres)','number','required min="50" max="750" value="100"')}
   ${control('plan','Maintenance and inspection plan','text','required maxlength="400"')}
   <button type="submit">Propose a zone</button></form>`:'';
  const cards=zones.map(z=>`<article class="item">
   <h3 data-user-content>${escape(z.name)}</h3><p>${human(z.status)} · ${escape(z.radiusM)} m · ${escape(z.lat)}, ${escape(z.lon)}</p>
   <p data-user-content>${escape(z.plan)}</p>${z.decisionReason?`<p>Decision: ${escape(z.decisionReason)}</p>`:''}
   ${z.checks?.length?`<ul>${z.checks.map(c=>`<li>${showDate(c.createdAt)} · ${escape(c.note)}</li>`).join('')}</ul>`:''}
   ${isStaff(u)&&['proposed','adopted'].includes(z.status)?`<form data-job="decision" data-record="${escape(z.id)}">
    <label>Decision<select name="action">${z.status==='proposed'?'<option value="approve">Approve zone</option><option value="decline">Decline proposal</option>':'<option value="end">End adoption</option>'}</select></label>
    ${control('reason','Decision reason','text','required maxlength="300"')}<button type="submit">Save decision</button></form>`:''}
   ${z.status==='adopted'?`<form data-job="check" data-record="${escape(z.id)}">
    ${control('note','Maintenance or inspection note','text','required maxlength="400"')}<button type="submit">Log zone check</button></form>`:''}
   </article>`).join('');
  const registry=isStaff(u)?`<section class="panel"><h2>Confirmed bin registry</h2>
  <p>Bin links use stable IDs. Generate a printable QR here without sending the link to another service.</p>
  ${bins.map(b=>`<details class="item" data-bin-card="${escape(b.id)}"><summary>${escape(b.name)} · ${human(b.status)}</summary>
   <p><a href="${escape(b.scanPath)}">Bin lookup link</a></p><button type="button" data-bin-qr="${escape(b.scanPath)}">Show printable QR</button><div class="bin-qr"></div>
   <form data-job="bin" data-record="${escape(b.id)}">
   ${control('capacityLitres','Capacity in litres (optional)','number',`min="1" max="5000" value="${escape(b.capacityLitres)}"`)}
   <label>Operational status<select name="status">${['active','needs_service','inactive'].map(s=>`<option value="${s}" ${s===b.status?'selected':''}>${human(s)}</option>`).join('')}</select></label>
   ${control('maintenancePlan','Internal maintenance plan','text',`required maxlength="400" value="${escape(b.maintenancePlan)}"`)}
   <button type="submit">Save registry details</button></form>
   <form data-job="inspect" data-record="${escape(b.id)}">
   <label>Condition<select name="condition"><option value="clear">Clear</option><option value="overflowing">Overflowing</option><option value="damaged">Damaged</option><option value="missing">Missing</option></select></label>
   ${control('note','Private inspection note','text','required maxlength="400"')}<button type="submit">Log inspection</button></form>
   <button type="button" data-inspections="${escape(b.id)}">View inspections</button><div class="inspection-log"></div>
   </details>`).join('')||'<p>No confirmed bins in this scope.</p>'}
  </section>`:'';
  workspace.innerHTML=`<section class="panel"><h2>Adopt a zone</h2><p>A student proposes an area and maintenance plan. The coordinator checks the site and authorizes responsibility.</p>
   ${proposed}${cards||'<p>No zone proposals in this scope.</p>'}</section>${registry}`;
  const map=workspace.querySelector('[data-zone-map]');
  if(map)mapPicker(map,map.closest('form').elements);
  }catch(e){if(turn===sequence)setErrorText(workspace,e.message);}
 }
 workspace?.addEventListener('click',e=>{
  const button=e.target.closest('[data-bin-qr]');if(!button)return;
  try{
   const path=button.dataset.binQr;if(!/^\/#bin=[a-zA-Z0-9-]{1,90}$/.test(path))throw Error('Invalid bin link.');
   const svg=qrSvg(new URL(path,location.origin).href),slot=button.parentElement.querySelector('.bin-qr');
   slot.innerHTML=svg;
   const a=document.createElement('a');
   const blob=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
   a.href=blob;a.download='cleanloop-bin-qr.svg';a.textContent='Download SVG label';
   slot.append(a);setTimeout(()=>URL.revokeObjectURL(blob),120000);
  }catch(err){feedback(err.message,true);}
 });
 workspace?.addEventListener('submit',async e=>{
  const form=e.target.closest('form[data-job]');if(!form)return;
  e.preventDefault();const submit=e.submitter;if(submit?.disabled)return;
  if(submit)submit.disabled=true;
  try{
  const f=Object.fromEntries(new FormData(form));
  const id=form.dataset.record,action=form.dataset.job;
  if(action==='propose')await api('zones',{...f,lat:Number(f.lat),lon:Number(f.lon),radiusM:Number(f.radiusM)});
  if(action==='decision')await api('zones/decision',{id,...f});
  if(action==='check')await api('zones/check',{id,...f});
  if(action==='bin')await api('bins/registry/'+encodeURIComponent(id),{...f,capacityLitres:f.capacityLitres?Number(f.capacityLitres):null});
  if(action==='inspect')await api('bins/registry/'+encodeURIComponent(id)+'/inspect',f);
  await refresh();
  if(action==='inspect'||action==='bin'){
   for(const card of workspace.querySelectorAll('[data-bin-card]'))if(card.dataset.binCard===id)card.open=true;
  }
  feedback('Saved.');
  }catch(e){feedback(e.message,true);}
  finally{if(submit)submit.disabled=false;}
 });
 workspace?.addEventListener('click',async e=>{
  const button=e.target.closest('[data-inspections]');if(!button)return;
  const log=button.parentElement.querySelector('.inspection-log');
  try{
   const {inspections}=await api('bins/registry/'+encodeURIComponent(button.dataset.inspections)+'/inspect');
   if(button.isConnected)log.innerHTML=inspections.length?`<ul>${inspections.map(x=>`<li>${showDate(x.createdAt)} · ${human(x.condition)} · ${escape(x.note)}</li>`).join('')}</ul>`:'<p>No inspection notes yet.</p>';
  }catch(e){feedback(e.message,true);}
 });
 window.addEventListener('hashchange',showBin);
 return {refresh,showBin,clear(){sequence++;overviewMap?.remove();overviewMap=null;if(workspace){workspace.replaceChildren();workspace.hidden=true;}}};
}
