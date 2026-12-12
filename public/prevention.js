import {setErrorText,setAppText} from './language.js';
export function mountPrevention({api,esc,feedback,busy,date,current,who}){
 const work=document.getElementById('nss-work'),review=document.getElementById('nss-prevention');
 const safe=(view,owner)=>current()===view&&who()?.id===owner.id;
 const waiting=(node,text)=>{setAppText(node,text);};
 const option=(value,label)=>`<option value="${esc(value)}">${esc(label)}</option>`;
 const card=x=>`<article class="item"><p><strong>${x.kind==='bin'?'Bin proposal':'Cleanup proposal'}</strong> · ${esc(x.state)}</p>
 <p data-user-content>${esc(x.plan)}</p>${x.responsible?'<p class="small">Maintenance: '+esc(x.responsible)+'</p>':''}
 ${x.decision?'<p class="small">Decision: '+esc(x.decision)+'</p>':''}</article>`;
 async function student(){
  const u=who();if(u?.role!=='student')return;
  waiting(work,'Loading student proposals…');
  const [{opportunities},{interventions}]=await Promise.all([api('interventions/opportunities'),api('interventions')]);
  if(!safe('work',u))return;
  work.innerHTML=`<h2>Propose an intervention</h2><p class="small">Choose an eligible hotspot in your own unit. Faculty decide before anything is assigned or published.</p>
  ${opportunities.length?`<form data-propose>
   <label>Hotspot <select name="reportId" required>${option('','Choose a hotspot')}${opportunities.map(x=>option(x.id,`${x.lat.toFixed(4)}, ${x.lon.toFixed(4)} · ${x.status} · ${date(x.verifiedAt)}`)).join('')}</select></label>
   <label>Action<select name="kind"><option value="cleanup">Lead a cleanup</option><option value="bin">Propose a bin</option></select></label>
   <label>Short plan<textarea name="plan" maxlength="280" required></textarea></label>
   <label data-maintenance hidden>Who will empty and maintain the bin?<input name="responsible" maxlength="120"></label>
   <button class="primary">Send proposal</button>
  </form>`:'<p>No eligible verified hotspots yet.</p>'}
  <h3>My proposals</h3>${interventions.map(card).join('')||'<p>No proposals yet.</p>'}`;
 }
 work.addEventListener('change',e=>{
  if(e.target.name!=='kind')return;
  const needs=e.target.value==='bin';
  e.target.form.querySelector('[data-maintenance]').hidden=!needs;
  e.target.form.elements.responsible.required=needs;
 });
 work.addEventListener('submit',e=>{
  const form=e.target.closest('form[data-propose]');if(!form)return;
  e.preventDefault();busy(e.submitter,async()=>{
   const v=Object.fromEntries(new FormData(form));
   await api('interventions',{action:'propose',...v});await student();feedback('Proposal sent to your coordinator.');
  });
 });
 function decisions(x){
  if(x.state==='pending')return `<form data-decision="${esc(x.id)}">
   <label>Decision <select name="action"><option value="approve">Approve</option><option value="decline">Decline</option></select></label>
   <label>Reason<input name="reason" maxlength="240" required></label>
   <button class="primary">Save faculty decision</button></form>`;
  if(x.state==='approved'&&x.kind==='bin')return `<form data-install="${esc(x.id)}">
   <p class="small">Only confirm once the bin is installed; these coordinates become public on the next map checkpoint.</p>
   <label>Installed latitude<input name="lat" type="number" step="any" min="-90" max="90" required></label>
   <label>Installed longitude<input name="lon" type="number" step="any" min="-180" max="180" required></label>
   <label><input name="confirmed" type="checkbox" required> Confirm public access, installation and maintenance</label>
   <button class="primary">Confirm installation</button></form>`;
  return '';
 }
 async function staff(){
  const u=who();if(!['faculty','admin'].includes(u?.role))return;
  waiting(review,'Loading NSS planning…');
  const [{interventions}, colleges, units]=await Promise.all([
   api('interventions'),
   u.role==='admin'?api('colleges'):Promise.resolve({colleges:[]}),
   u.role==='admin'?api('nss/units'):Promise.resolve({units:[]})
  ]);
  if(!safe('review',u))return;
  const campusOptions=colleges.colleges.map(x=>option(x.id,x.name)).join('');
  const unitsUi=u.role==='admin'?`<details><summary>NSS service areas</summary>
  <p class="small">New reports route to the nearest active unit whose service radius includes the pin. This does not move previous reports.</p>
  ${units.units.map(x=>`<p class="small">${esc(x.name)} · ${esc(x.radiusKm)} km · ${x.active?'Active':'Inactive'}</p>`).join('')}
  ${campusOptions?`<form data-unit>
  <label>College<select name="campus" required>${campusOptions}</select></label>
  <label>Area centre latitude<input name="lat" type="number" step="any" min="-90" max="90" required></label>
  <label>Area centre longitude<input name="lon" type="number" step="any" min="-180" max="180" required></label>
  <label>Service radius in km<input name="radiusKm" type="number" min="0.1" max="25" step="0.1" required></label>
  <label><input name="active" type="checkbox" checked> Accept new reports in this area</label><button class="primary">Save service area</button></form>`:'<p>Register a college under Account first.</p>'}</details>`:'';
  review.innerHTML=unitsUi+`<details><summary>Student intervention proposals (${interventions.filter(x=>x.state==='pending').length} pending)</summary>
  ${interventions.map(x=>'<section class="item">'+card(x)+decisions(x)+'</section>').join('')||'<p>No proposals yet.</p>'}</details>
  <details><summary>Dustbin planning and impact</summary>
  <p>Compare coverage scenarios with assumed costs. Recommendations are not approved installation sites.</p>
  <form data-sim>
  ${u.role==='admin'&&campusOptions?`<label>College<select name="campus">${option('','Default pilot area')}${campusOptions}</select></label>`:''}
  <label>Budget (₹)<input name="budget" type="number" value="6000" min="0" max="1000000" required></label>
  <label>Assumed cost per bin (₹)<input name="unitCost" type="number" value="2000" min="100" max="100000" required></label>
  <label>Assumed radius (metres)<input name="radiusM" type="number" value="300" min="50" max="1500" required></label>
  <button class="primary">Compare placements</button></form>
  <div data-plan-output role="status"></div></details>`;
 }
 function sketch(samples,candidates){
  const points=[...samples,...candidates].filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon));
  if(!points.length)return '';
  const loLat=Math.min(...points.map(p=>p.lat)),hiLat=Math.max(...points.map(p=>p.lat));
  const loLon=Math.min(...points.map(p=>p.lon)),hiLon=Math.max(...points.map(p=>p.lon));
  const pos=p=>[25+270*((p.lon-loLon)/Math.max(hiLon-loLon,.005)),155-130*((p.lat-loLat)/Math.max(hiLat-loLat,.005))];
  const colors={existing:'#166c54',proposed:'#175da7',uncovered:'#a74a21'};
  return `<figure><svg viewBox="0 0 320 180" width="100%" height="180" role="img" aria-label="Schematic of approximate demand cells and proposed bin positions"><rect x="0" y="0" width="320" height="180" rx="10" fill="#f0f5f0"/>
  ${samples.map(p=>{const [x,y]=pos(p);return `<circle cx="${x}" cy="${y}" r="6" fill="${colors[p.status]||'#333'}"/>`;}).join('')}
  ${candidates.map(p=>{const [x,y]=pos(p);return `<rect x="${x-9}" y="${y-9}" width="18" height="18" fill="none" stroke="#172e21" stroke-width="2"/>`;}).join('')}
  </svg><figcaption class="small">Schematic, not a street map. Green: existing coverage. Blue: proposed coverage. Orange: uncovered. Squares: proposed bins.</figcaption></figure>`;
 }
 function planning(result){
  const s=result.simulation, has=s.coveragePercent!==null;
  return `<p><strong>${esc(s.recommendedBins)} proposed · ₹${esc(s.estimatedCost.toLocaleString('en-IN'))} estimated · ${has?esc(s.coveragePercent)+'% modeled coverage':'not enough verified demand'}</strong></p>
  <p class="small">${esc(s.newlyCoveredSiteDays)} additional verified site-days covered in the scenario. Locations are coarse cells, not exact sites; short radii are only a rough comparison.</p>
  ${sketch(s.demand,result.candidates)}
  ${result.candidates.length?'<h3>Candidate areas</h3><ol>'+result.candidates.map(x=>`<li>${esc(x.lat)}, ${esc(x.lon)} · +${esc(x.newlyCoveredSiteDays)} site-days</li>`).join('')+'</ol>':''}
  <h3>Registered-bin comparisons</h3>
  ${result.comparisons.map(x=>`<p><strong>${esc(x.binName)}</strong> · ${x.state==='descriptive'?`${esc(x.beforeSiteDays)} before → ${esc(x.afterSiteDays)} after`:x.state==='awaiting_after_window'?'Waiting for a full after window':'No verified observations in the comparison windows'}</p>`).join('')||'<p>No registered bins in this service area.</p>'}
  <p class="small">The analysis compares equal 14-day windows around bin registration (600 m comparison radius). A change in reports is not proof that a bin caused a change in waste.</p>`;
 }
 review.addEventListener('submit',e=>{
  const f=e.target.closest('form');if(!f)return;
  e.preventDefault();busy(e.submitter,async()=>{
   const v=Object.fromEntries(new FormData(f));
   if(f.hasAttribute('data-sim')){
    if(!v.campus)delete v.campus;
    const output=review.querySelector('[data-plan-output]');
    waiting(output,'Calculating coverage…');
    try{const u=who();const result=await api('planning?'+new URLSearchParams(v));if(safe('review',u)&&output.isConnected)output.innerHTML=planning(result);}
    catch(err){setErrorText(output,err.message);throw err;}
    return;
   }
   if(f.hasAttribute('data-unit'))await api('nss/units',{campus:v.campus,lat:Number(v.lat),lon:Number(v.lon),radiusKm:Number(v.radiusKm),active:v.active==='on'});
   if(f.hasAttribute('data-decision'))await api('interventions',{id:f.dataset.decision,action:v.action,reason:v.reason});
   if(f.hasAttribute('data-install'))await api('interventions',{id:f.dataset.install,action:'install',lat:Number(v.lat),lon:Number(v.lon),confirmed:v.confirmed==='on'});
   const section=f.closest('details')?.querySelector('summary')?.textContent?.split(' (')[0];
   await staff();
   if(section){for(const details of review.querySelectorAll('details'))if(details.querySelector('summary').textContent.startsWith(section))details.open=true;}
   feedback('Saved.');
  });
 });
 return {student,staff,clear(){work.replaceChildren();review.replaceChildren();}};
}
