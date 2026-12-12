import {currentLanguage,setErrorText} from './language.js';
export function mountIntelligence({api,esc,busy,feedback,date,who,current}){
 const root=document.getElementById('hotspot-tools'),docs=document.getElementById('nss-docs');
 const choices={bin_missing:'No accessible bin observed',bin_overflowing:'Bin was overflowing',collection_gap_reported:'Collection gap reported',mixed_waste_observed:'Mixed waste observed',inspection_clear:'Inspection: clear',inspection_waste:'Inspection: waste present',other_uncertain:'Other / uncertain'};
 const types={activity:'Activity summary',evidence:'Private before-and-after evidence',monthly:'Monthly NSS summary',funding:'Funding proposal draft',impact:'Impact summary',municipal:'Municipal recommendation draft',sponsor:'Sponsor summary draft'};
 const safe=u=>current()==='review'&&u&&who()?.id===u.id;
 const option=(k,v)=>'<option value="'+esc(k)+'">'+esc(v)+'</option>';
 const anchor=(title,url)=>'<a data-doc-link class="button" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(title)+'</a>';
 const tip=x=>esc(String(x??'').replaceAll('-',' '));
 function evidenceView(h){
  const ev=h.evaluation||{};
  const stat=(name,x)=>x?'<p>'+name+': '+esc(x.verifiedSiteDays)+' verified observation days, '+esc(x.inspectionDays)+' documented inspection days, '+esc(x.inspectionDaysWithWaste)+' with waste.</p>':'';
  return `<h3>Hotspot ${esc(h.id)}</h3><p><strong>${tip(h.status)}</strong> · ${esc(h.observedDays)} distinct observed days · ${esc(h.recurrences)} recurrence days · ${esc(h.lat)}, ${esc(h.lon)} approximate.</p>
  <p>${esc(h.pattern)} · ${h.responsibleUnit?'NSS unit: '+esc(h.responsibleUnit):'NSS unit not assigned'} · ${h.nearestBinMetres==null?'No registered bin in the search area':'Nearest registered bin: ~'+esc(h.nearestBinMetres)+' m (straight line)'}</p><h4>What staff observed</h4>
  ${h.categories?.length?'<p>Image-screening categories: '+h.categories.map(x=>esc(x.category)+' ('+esc(x.observedDays)+' days)').join(', ')+'</p>':''}
  <ul>${(h.suspectedCauses||[]).map(x=>'<li>'+esc(x.interpretation)+'</li>').join('')||'<li>No suspected cause has enough staff evidence yet.</li>'}</ul>
  <h4>Four-week follow-up</h4><p>${tip(ev.state)}</p>${stat('Before',ev.before)}${stat('After',ev.after)}
  <p class="small">${esc(ev.note||'This site has no completed cleanup to compare.')}</p>
  <form data-field="${esc(h.id)}"><label>Field observation<select name="condition">${Object.entries(choices).map(([k,v])=>option(k,v)).join('')}</select></label>
  <label>Short private note<input name="note" maxlength="240"></label><button class="primary">Save field observation</button></form>
  ${(h.observations||[]).slice(0,6).map(x=>'<p class="small">'+esc(date(x.at))+' · '+esc(choices[x.condition]||x.condition)+(x.note?' · <span data-user-content>'+esc(x.note)+'</span>':'')+'</p>').join('')}`;
 }
 async function detail(id){
  if(!id)return;
  const u=who(), node=root.querySelector('[data-hotspot-details]');
  if(!node)return;
  node.textContent='Loading hotspot history…';
  try{const {hotspot}=await api('hotspots/'+encodeURIComponent(id));if(safe(u)&&node.isConnected)node.innerHTML=evidenceView(hotspot);}
  catch(e){setErrorText(node,e.message);throw e;}
 }
 function render(){
  if(!['faculty','admin'].includes(who()?.role))return;
  const from=new Date(Date.now()-30*86400000).toISOString().slice(0,10),to=new Date(Date.now()+86400000).toISOString().slice(0,10);
  root.innerHTML='<details data-hotspots><summary>Hotspot history and causes</summary><div data-hotspot-picker></div><div data-hotspot-details></div></details>';
  docs.innerHTML=`<details><summary>NSS reports and data exports</summary><p class="small">Generated drafts and private evidence, not a signed certificate. Reports exclude personal details unless you explicitly open a scoped evidence report.</p>
  <form data-document><label>Report<select name="kind">${Object.entries(types).map(([k,v])=>option(k,v)).join('')}</select></label>
  <label>Start date (UTC)<input name="from" type="date" value="${from}" required></label>
  <label>End date, excluded (UTC)<input name="to" type="date" value="${to}" required></label>
  <label data-evidence-label hidden>Report ID from Review<input name="report" maxlength="36"></label>
  <button class="primary">Prepare export links</button></form><div data-doc-links class="actions"></div></details>`;
  const panel=root.querySelector('[data-hotspots]');
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||panel.dataset.loaded)return;
   const u=who(),picker=panel.querySelector('[data-hotspot-picker]');
   picker.textContent='Loading assigned hotspot profiles…';
   try{const r=await api('hotspots');if(!safe(u)||!panel.isConnected)return;
    picker.innerHTML=r.hotspots.length?'<label>Verified site<select data-pick-site>'+option('','Choose a site')+r.hotspots.map(x=>option(x.id,`${x.lat}, ${x.lon} · ${x.status} · ${x.observedDays} days`)).join('')+'</select></label>':'<p>No verified site profiles yet.</p>';panel.dataset.loaded='1';
   }catch(e){setErrorText(picker,e.message);}
  });
 }
 root.addEventListener('change',e=>{if(e.target.matches('[data-pick-site]'))detail(e.target.value).catch(x=>feedback(x.message,true));});
 root.addEventListener('submit',e=>{
  if(!e.target.matches('[data-field]'))return;e.preventDefault();
  const f=e.target;busy(e.submitter,async()=>{await api('hotspots/'+encodeURIComponent(f.dataset.field),Object.fromEntries(new FormData(f)));await detail(f.dataset.field);feedback('Field observation saved.');});
 });
 docs.addEventListener('change',e=>{if(e.target.name==='kind'){const show=e.target.value==='evidence',label=e.target.form.querySelector('[data-evidence-label]');label.hidden=!show;label.querySelector('input').required=show;}});
 docs.addEventListener('submit',e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
  if(d.kind!=='evidence')delete d.report;
  const link=f=>'/api/documentation?'+new URLSearchParams({...d,format:f,lang:currentLanguage()});
  docs.querySelector('[data-doc-links]').innerHTML=anchor('Open printable report',link('print'))+
   (d.kind==='evidence'?'':anchor('Download aggregate CSV',link('csv'))+anchor('Download approximate GeoJSON',link('geojson')));
 });
 document.addEventListener('cleanloop:language',()=>{for(const a of docs.querySelectorAll('[data-doc-link]')){const url=new URL(a.href,location.origin);url.searchParams.set('lang',currentLanguage());a.href=url.pathname+url.search;}});
 return {render,clear(){root.replaceChildren();docs.replaceChildren();}};
}
