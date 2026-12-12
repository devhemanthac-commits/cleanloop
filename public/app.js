import {createProfileFlow} from './profile-flow.js';
import {mountReportCamera,encodeCameraFrame} from './camera.js';
'use strict';
import {applyLanguage,installLanguage,translate,setErrorText,setAppText} from './language.js';
import {mountAssetsManagement} from './assets-management.js';
import {mountIntelligence} from './intelligence.js';
import {storeDraft,loadDraft,clearSavedDraft} from './offline-drafts.js';
import {mountPrevention} from './prevention.js';
const $=id=>document.getElementById(id);
const profileFlow=createProfileFlow();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const userCopy=v=>'<span data-user-content>'+esc(v)+'</span>';
const roles={public:'Community member',student:'NSS student',faculty:'NSS coordinator',admin:'Administrator'};
const labels={queued:'Queued',verified:'Verified',assigned:'Assigned',evidence_submitted:'Cleanup evidence submitted',completed:'Completed',closed:'Closed',rejected:'Rejected',merged:'Merged'};
const status=r=>labels[r.status]||String(r.status||'Unknown').replaceAll('_',' ');
const date=v=>{const d=new Date(v||'');return Number.isFinite(+d)?d.toLocaleString('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}):'Not recorded';};
let member=null, dev=false, view='explore', resume='', csrf='', photo=null,key='',previewUrl='',version=0,uploading=false,map,pinMap,pinMarker,mapLayer;
const city=[12.32,76.63];
let mapTag='', preflightResult=null, preflightController=null, draftMode='report';
const reportView=()=>view==='report'||view==='publish';
const staff=()=>member?.role==='faculty'||member?.role==='admin';
const feedback=(msg='',error=false)=>{const x=$('feedback');(error?setErrorText:setAppText)(x,msg);x.hidden=!msg;x.classList.toggle('error',error);};
const inviteKey='cleanloop.pendingInvite';
const hrefToken=()=>{
 const fragment=new URLSearchParams(location.hash.slice(1)).get('invite');
 if(fragment&&/^[a-zA-Z0-9_-]{24,200}$/.test(fragment))return fragment;
 try{return sessionStorage.getItem(inviteKey)||'';}catch{return '';}
};
function rememberInvite(){
 const token=hrefToken();if(!token)return;
 try{sessionStorage.setItem(inviteKey,token);}catch{}
}
function forgetInvite(){
 try{sessionStorage.removeItem(inviteKey);}catch{}
 const hash=new URLSearchParams(location.hash.slice(1));hash.delete('invite');
 history.replaceState(history.state,'',location.pathname+location.search+(hash.size?'#'+hash:''));
}
function unwrap(response, body){
 if(!response.ok||!body||body.error)throw Error(body?.error||'Could not reach CleanLoop. Please retry.');
 return body;
}
async function api(path,data){
 const r=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(data!==undefined?{'Content-Type':'application/json',...(csrf?{'X-CSRF-Token':csrf}:{})}:{})},...(data!==undefined?{method:'POST',body:JSON.stringify(data)}:{})});
 return unwrap(r,await r.json().catch(()=>null));
}
let invalidNotice=false;
document.addEventListener('invalid',e=>{
 const field=e.target;
 if(!field.closest?.('main form'))return;
 e.preventDefault();
 if(invalidNotice)return;
 invalidNotice=true;queueMicrotask(()=>{invalidNotice=false;});
 const v=field.validity;
 const text=v.valueMissing?'A required field is missing.':v.typeMismatch&&field.type==='email'?'Enter a valid email address.':v.rangeOverflow||v.rangeUnderflow?'Enter a value in the allowed range.':'Check the highlighted field.';
 feedback(text,true);field.focus();
},true);
function busy(button,run){
 if(button?.disabled)return;
 if(button)button.disabled=true;
 Promise.resolve().then(run).catch(e=>feedback(e.message,true)).finally(()=>{if(button)button.disabled=false;});
}
const prevention=mountPrevention({api,esc,feedback,busy,date,current:()=>view,who:()=>member});
const intelligence=mountIntelligence({api,esc,busy,feedback,date,current:()=>view,who:()=>member});
const languageReady=installLanguage();
const assets=mountAssetsManagement({api,feedback,member:()=>member,onReportBin:async bin=>{
 await go('report');setPin(bin.lat,bin.lon,'Confirmed bin location');$('report-note').value=translate('Bin issue:')+' '+bin.name.slice(0,140);
}},{workspace:$('assets-workspace'),scan:$('bin-scan')});
async function session(){
 const result=await api('session');
 if(member?.id!==result.user?.id){
 profileFlow.reset();stopPrivate();
 prevention.clear();intelligence.clear();assets.clear();
 draftReset();
 for(const id of ['mine','work','review','colleges','invite'])$(id).replaceChildren();
 }
 member=result.user;dev=result.dev===true;csrf=result.csrf||'';
 $('identity').textContent=member?roles[member.role]||'Signed in':'Guest';
 $('signout').hidden=!member;
 document.querySelector('nav [data-view="work"]').hidden=member?.role!=='student';
 document.querySelector('nav [data-view="review"]').hidden=!staff();
 document.querySelector('nav [data-view="assets"]').hidden=!staff()&&member?.role!=='student';
 document.querySelector('nav [data-view="publish"]').hidden=member?.role!=='admin';
}
function stopPrivate(){
 for(const im of document.querySelectorAll('.private-media')){if(im.dataset.url)URL.revokeObjectURL(im.dataset.url);im.remove();}
}
async function go(next,{focus=true}={}){
 if(!['explore','report','publish','mine','work','review','assets','profile'].includes(next))return;
 if((next==='publish'&&member?.role!=='admin')||(next==='review'&&!staff())||(next==='assets'&&!staff()&&member?.role!=='student')||(next==='work'&&member?.role!=='student'))next='profile';
 if(['report','publish'].includes(next)&&draftMode!==next){if(uploading)return;draftReset();draftMode=next;}
 if(next!==view){if(view==='profile')profileFlow.reset();reportCamera.stop();stopPrivate();feedback();}
 view=next;
 for(const section of document.querySelectorAll('.view'))section.hidden=section.id!=='view-'+(next==='publish'?'report':next);
 for(const btn of document.querySelectorAll('nav [data-view]')){if(btn.dataset.view===next)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');}
 if(reportView()){drawReport();if(pinMap&&!$('pin-map').hidden)pinMap.invalidateSize();}
 if(focus){const h=document.querySelector('#view-'+(next==='publish'?'report':next)+' h1');window.scrollTo({top:0,behavior:'instant'});h.tabIndex=-1;h.focus({preventScroll:true});}
 if(next==='explore'){await drawMap();await assets.showBin();}
 if(next==='mine')await renderMine();
 if(next==='work'){await renderWork();await prevention.student();}
 if(next==='review'){intelligence.render();await renderReview();await prevention.staff();}
 if(next==='profile')await renderAccount();
 if(next==='assets')await assets.refresh();
 applyLanguage(view);
}
function signInPrompt(words){return '<p>'+esc(words)+'</p><button type="button" class="primary" data-view="profile" data-resume>Sign in</button>';}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-view]');
 if(!b)return;e.preventDefault();
 if(b.hasAttribute('data-resume'))resume=view;
 go(b.dataset.view).catch(e=>feedback(e.message,true));
});
function leaflet(target,zoom){
 if(!globalThis.L)throw Error('Basemap unavailable. You can still enter coordinates manually.');
 const instance=L.map(target,{scrollWheelZoom:false}).setView(city,zoom);
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(instance);
 return instance;
}
function tip(text,isUser=false){const n=document.createElement('span');n.textContent=text;if(isUser)n.setAttribute('data-user-content','');return n;}
const hasPin=v=>typeof v?.lat==='number'&&typeof v?.lon==='number'&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180;
async function drawMap(){
 const slot=$('map-summary');
 if(globalThis.L&&!map){map=leaflet('map',13);mapLayer=L.layerGroup().addTo(map);}
 map?.invalidateSize();
 try{
 const response=await fetch('/api/map',{credentials:'same-origin',headers:{Accept:'application/json',...(mapTag?{'If-None-Match':mapTag}:{})}});
 if(view!=='explore'||response.status===304)return;
 const result=unwrap(response,await response.json().catch(()=>null));
 mapTag=response.headers.get('ETag')||'';
 const cells=(result.cells||[]).filter(hasPin),bins=(result.bins||[]).filter(hasPin);
 const mapList=$('map-text-list'),formatPin=p=>Number(p.lat).toFixed(4)+', '+Number(p.lon).toFixed(4);
 const listItems=[...cells.map(p=>({label:'Approximate hotspot near '+formatPin(p)+' · '+Number(p.count)+' observed days'})),...bins.map(p=>({label:p.name||'Public bin', user:!!p.name, suffix:' · '+formatPin(p)}))];
 mapList.replaceChildren();
 if(listItems.length){const ul=document.createElement('ul');for(const line of listItems){const li=document.createElement('li');li.append(tip(line.label,line.user),line.suffix||'');ul.append(li);}mapList.append(ul);}
 else mapList.textContent='No verified areas or bins yet.';
 if(mapLayer){
 mapLayer.clearLayers();
 for(const p of cells)L.circleMarker([p.lat,p.lon],{radius:Math.min(27,10+Math.sqrt(Math.max(0,Number(p.count)||0))*4),color:'#a95527',fillOpacity:.42,weight:2}).bindTooltip(tip('Approximate hotspot · '+p.count+' observations')).addTo(mapLayer);
 for(const p of bins)L.circleMarker([p.lat,p.lon],{radius:7,color:'#126548',fillOpacity:.8,weight:2}).bindTooltip(tip(p.name||'Bin',!!p.name)).addTo(mapLayer);
 }
 setAppText(slot,(map?'':'Basemap unavailable. ')+cells.length+' verified areas · '+bins.length+' bins · updates only after an eligible change at a half-hour checkpoint.');
 }catch(e){setErrorText(slot,e.message);}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&view==='explore')drawMap().catch(()=>{});});
setInterval(()=>{if(!document.hidden&&view==='explore')drawMap().catch(()=>{});},30*60*1000);
function gps(success){
 if(!navigator.geolocation){feedback('Device location unavailable. Enter coordinates or use a map pin.',true);return;}
 navigator.geolocation.getCurrentPosition(p=>success(p.coords),()=>feedback('Location not available or not allowed. You can still use a map pin.',true),{timeout:9000,maximumAge:0});
}
$('nearby').addEventListener('click',()=>gps(c=>{if(view==='explore'&&map){map.setView([c.latitude,c.longitude],15);feedback('Map centered on your current location.');}}));
function setPin(lat,lon,text){
 $('latitude').value=lat.toFixed(6);$('longitude').value=lon.toFixed(6);$('pin-note').textContent=text;
 if(pinMap){if(!pinMarker)pinMarker=L.circleMarker([lat,lon],{color:'#126548',radius:8}).addTo(pinMap);else pinMarker.setLatLng([lat,lon]);}
}
$('report-gps').addEventListener('click',()=>gps(c=>{if(reportView()&&!uploading){setPin(c.latitude,c.longitude,'GPS pin · about '+Math.round(c.accuracy)+' m accuracy');if(pinMap)pinMap.setView([c.latitude,c.longitude],15);}}));
$('map-pin').addEventListener('click',()=>busy(null,()=>{
 if(uploading)return;
 const target=$('pin-map');target.hidden=false;
 try{if(!pinMap){pinMap=leaflet('pin-map',14);pinMap.on('click',p=>{if(!uploading)setPin(p.latlng.lat,p.latlng.lng,'Pin chosen on map.');});}}
 catch(err){target.hidden=true;throw err;}
 pinMap.invalidateSize();
 if($('latitude').value&&$('longitude').value)pinMap.setView([Number($('latitude').value),Number($('longitude').value)],15);
 $('use-map-center').hidden=false;
 $('pin-note').textContent='Tap the map, or move it and use its centre as your pin.';
}));
$('use-map-center').addEventListener('click',()=>{
 if(!pinMap||uploading||!reportView())return;
 const center=pinMap.getCenter();setPin(center.lat,center.lng,'Map centre used as pin.');
});
async function jpeg(file){
 if(!file||!file.type.startsWith('image/')||file.size>18*1024*1024)throw Error('Choose an image under 18 MB. JPEG or PNG works best.');
 const url=URL.createObjectURL(file);
 try {
 const img=new Image();img.src=url;await img.decode();
 if(!img.width||!img.height||img.width*img.height>45e6)throw Error('Choose a smaller photo.');
 const canvas=document.createElement('canvas');
 for(const max of [1440,1080,720]){
 const ratio=Math.min(1,max/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const b=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.76));
 if(b&&b.size<=1500000)return b;
 }
 throw Error('This photo could not be made small enough. Choose a different image.');
 } finally{URL.revokeObjectURL(url);}
}
function syncPreflight(){
 const isCommunity=view==='report'&&!!photo;
 const result=preflightResult?.version===version?preflightResult:null;
 $('preflight').hidden=!isCommunity;
 const flagged=result?.status==='unrelated'&&isCommunity;
 $('preflight-override-row').hidden=!flagged;
 const label={
  checking:'Checking the photo… You can still send it for human review.',
  relevant:'The photo appears related to waste. Staff still review it before publication.',
  unrelated:'This photo appears unrelated to waste. Choose another photo, or deliberately request human review below.',
  uncertain:'The check was uncertain. You can send it for staff review.',
  unavailable:'The check is unavailable. You can still send the report for staff review.'
 };
 $('preflight-status').textContent=(label[result?.status]||'')+(result?.status==='relevant'&&result.category!=='unknown'&&result.category?' Suggested category: '+result.category+'.':'');
 $('preflight-status').classList.toggle('unrelated',!!flagged);
 if(!uploading)$('report-submit').disabled=isCommunity&&(flagged&&!$('preflight-override').checked);
}
function clearPreflight(){
 preflightController?.abort();preflightController=null;preflightResult=null;
 $('preflight-consent').checked=false;$('preflight-override').checked=false;syncPreflight();
}
async function runPreflight(){
 if(view!=='report'||!member||!photo||!$('preflight-consent').checked)return;
 const blob=photo, turn=version, owner=member.id;
 preflightController?.abort();
 const control=new AbortController();preflightController=control;
 preflightResult={status:'checking',version:turn};$('preflight-override').checked=false;syncPreflight();
 const timer=setTimeout(()=>control.abort(),12_000);
 try{
 const r=await fetch('/api/preflight',{method:'POST',body:blob,signal:control.signal,credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'image/jpeg','X-Preflight-Consent':'1',...(csrf?{'X-CSRF-Token':csrf}:{})}});
 const data=await r.json().catch(()=>null);
 if(!r.ok||!data||!['relevant','unrelated','uncertain','unavailable'].includes(data.status))throw Error('Screening unavailable');
 if(turn===version&&owner===member?.id&&preflightController===control&&$('preflight-consent').checked){
 preflightResult={status:data.status,version:turn,category:typeof data.category==='string'?data.category.slice(0,80):'',token:typeof data.token==='string'&&/^[!-~]{1,2048}$/.test(data.token)?data.token:''};
 }
 }catch{
 if(turn===version&&owner===member?.id&&preflightController===control&&$('preflight-consent').checked)
 preflightResult={status:'unavailable',version:turn};
 }finally{
 clearTimeout(timer);
 if(preflightController===control){preflightController=null;syncPreflight();}
 }
}
$('preflight-consent').addEventListener('change',()=>{
 if(preflightResult?.status==='unrelated'){
 syncPreflight();
 return;
 }
 if($('preflight-consent').checked){void runPreflight();return;}
 clearPreflight();
});
$('preflight-override').addEventListener('change',syncPreflight);
function drawReport(){
 const publish=view==='publish'&&member?.role==='admin';
 $('report-form').hidden=!member;
 $('sample-photo').hidden=!dev;
 const sampleAfter=document.querySelector('a[href="/sample-after.jpg"]');if(sampleAfter)sampleAfter.hidden=!dev;
 $('draft-controls').hidden=publish;
 $('report-auth').innerHTML=member?'':signInPrompt('Sign in to submit and track a report.');
 $('report-eyebrow').textContent=publish?'ADMINISTRATOR ONLY':'NEW REPORT';
 $('report-title').textContent=publish?'Publish verified report':'Report waste';
 $('report-intro').textContent=publish?'Use this form only after independently checking the photo and the location. This bypasses the ordinary review queue.':'Use one photo, a location and an optional landmark. Staff check reports before they appear on the shared map.';
 $('report-consent-text').textContent=publish?'Save this test photo privately and publish only an approximate hotspot area.':'Save this test photo and pin privately for staff review.';
 $('report-submit').textContent=publish?'Publish verified report':'Send for review';
 $('publish-fields').hidden=!publish;
 for(const id of ['publish-reason','publish-confirm']){$(id).disabled=!publish;$(id).required=publish;}
 syncPreflight();applyLanguage(view);
}
function draftReset(){
 reportCamera.stop();version++;photo=null;key='';clearPreflight();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';
 $('report-form').reset();$('preview').hidden=true;$('preview').removeAttribute('src');$('pin-map').hidden=true;$('use-map-center').hidden=true;
 if(pinMarker){pinMarker.remove();pinMarker=null;}
 setAppText($('photo-note'),'No photo selected.');$('pin-note').textContent='Choose GPS, tap the map, or enter coordinates.';$('upload').hidden=true;
}
$('discard').addEventListener('click',()=>{if(!uploading){draftReset();clearSavedDraft(member?.id).catch(()=>{});}});
$('save-device-draft').addEventListener('click',e=>busy(e.currentTarget,async()=>{
 if(view!=='report'||!member||uploading)return;
 await storeDraft(member.id,{photo,key,lat:$('latitude').value,lon:$('longitude').value,note:$('report-note').value});
 feedback('Draft saved on this device for 24 hours. It will not be sent automatically.');
}));
$('restore-device-draft').addEventListener('click',e=>busy(e.currentTarget,async()=>{
 if(view!=='report'||!member||uploading)return;
 const owner=member.id,turn=version,draft=await loadDraft(owner);
 if(owner!==member?.id||view!=='report'||turn!==version)return;
 if(!draft){feedback('No saved draft was found for this account.');return;}
 draftReset();photo=draft.photo;key=draft.key;previewUrl=URL.createObjectURL(photo);
 $('preview').src=previewUrl;$('preview').hidden=false;setAppText($('photo-note'),'Restored device draft.');
 if(draft.lat&&draft.lon&&hasPin({lat:Number(draft.lat),lon:Number(draft.lon)}))setPin(Number(draft.lat),Number(draft.lon),'Restored draft pin');
 $('report-note').value=draft.note;
 syncPreflight();feedback('Draft restored. Confirm the evidence permission before sending.');
}));
async function acceptReportPhoto(file,onError=()=>{}){
 if(!file||uploading||!reportView())return;
 const turn=++version;
 photo=null;key='';clearPreflight();$('preview').hidden=true;setAppText($('photo-note'),'Preparing photo…');
 try{
 const data=await jpeg(file);if(turn!==version)return;
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 photo=data;key=crypto.randomUUID();previewUrl=URL.createObjectURL(photo);$('preview').src=previewUrl;$('preview').hidden=false;
 setAppText($('photo-note'),'Photo ready · '+Math.ceil(data.size/1024)+' KB. Embedded metadata removed.');syncPreflight();
 }catch(err){if(turn===version){setErrorText($('photo-note'),err.message);onError();}}
}
const reportCamera=mountReportCamera({
 open:$('camera-photo'),panel:$('camera-panel'),video:$('camera-video'),capture:$('camera-capture'),close:$('camera-close'),status:$('camera-status'),
 getMedia:navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices),
 save:acceptReportPhoto,encode:encodeCameraFrame,canOpen:()=>!!member&&reportView()&&!uploading,canCapture:()=>!!member&&reportView()&&!uploading
});
$('pick-photo').addEventListener('change',e=>{
 reportCamera.stop();
 void acceptReportPhoto(e.target.files[0],()=>{e.target.value='';});
});
document.querySelector('label[for="pick-photo"]').addEventListener('click',()=>reportCamera.stop());
window.addEventListener('pagehide',()=>reportCamera.stop());


$('sample-photo').addEventListener('click',e=>busy(e.currentTarget,async()=>{
 if(!dev||!member||uploading)return;
 const turn=++version;
 photo=null;key='';clearPreflight();$('preview').hidden=true;
 const resp=await fetch('/sample-before.jpg');if(!resp.ok)throw Error('Sample photo unavailable.');
 const blob=await resp.blob();if(blob.type!=='image/jpeg')throw Error('Sample photo unavailable.');
 if(turn!==version)return;
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 photo=blob;key=crypto.randomUUID();previewUrl=URL.createObjectURL(photo);
 $('preview').src=previewUrl;$('preview').hidden=false;setAppText($('photo-note'),'Synthetic test photo ready.');syncPreflight();
 setPin(12.33,76.64,'Sample Mysuru pin');$('report-note').value='Phone test — synthetic report';
}));
function upload(url,blob,headers,update){
 return new Promise((resolve,reject)=>{
 const xhr=new XMLHttpRequest();xhr.open('POST',url);xhr.timeout=45000;
 xhr.setRequestHeader('Content-Type','image/jpeg');xhr.setRequestHeader('Accept','application/json');
 if(csrf)xhr.setRequestHeader('X-CSRF-Token',csrf);
 for(const [k,v] of Object.entries(headers))xhr.setRequestHeader(k,String(v));
 xhr.upload.addEventListener('progress',e=>{if(e.lengthComputable)update(Math.round(100*e.loaded/e.total));});
 xhr.onload=()=>{try{resolve(unwrap({ok:xhr.status>=200&&xhr.status<300},JSON.parse(xhr.responseText)));}catch(e){reject(Error(xhr.status>=400&&e instanceof SyntaxError?'Upload did not complete. Retry the same draft.':e.message));}};
 xhr.onerror=xhr.ontimeout=()=>reject(Error('Upload interrupted. Retry the same draft.'));
 xhr.send(blob);
 });
}
$('report-form').addEventListener('submit',e=>{
 e.preventDefault();
 busy(e.submitter,async()=>{
 const lat=$('latitude').valueAsNumber,lon=$('longitude').valueAsNumber;
 if(!member||!photo||!hasPin({lat,lon})||!$('consent').checked)throw Error('Choose a photo and location, then confirm consent.');
 const publish=view==='publish'&&member.role==='admin', result=preflightResult?.version===version?preflightResult:null;
 const verifiedReason=$('publish-reason').value.trim();
 if(view==='publish'&&(!publish||!$('publish-confirm').checked||!verifiedReason))throw Error('Independently verify the evidence and enter a reason before publishing.');
 if(!publish&&result?.status==='unrelated'&&!$('preflight-override').checked)throw Error('Choose a different photo or request human review explicitly.');
 reportCamera.stop();
 const owner=member.id;
 const checkedPhotoHeaders=!publish&&result?{...(result.token?{'X-Preflight-Token':result.token}:{}),...(result.status==='unrelated'?{'X-Preflight-Override':'1'}:{})}:{};
 uploading=true;
 const fields=Array.from($('report-form').elements).filter(x=>x!==e.submitter&&!x.disabled);
 fields.forEach(x=>x.disabled=true);
 $('upload').hidden=false;$('progress').value=0;setAppText($('upload-status'),'Uploading…');
 try{
 const response=await upload(publish?'/api/admin/publish-report':'/api/reports',photo,{...checkedPhotoHeaders,...(publish?{'X-Admin-Confirmed':'1','X-Admin-Reason':encodeURIComponent(verifiedReason)}:{}),'X-Evidence-Consent':'1','X-Report-Key':key,'X-Latitude':lat,'X-Longitude':lon,'X-Report-Note':encodeURIComponent($('report-note').value.trim())},pct=>{$('progress').value=pct;setAppText($('upload-status'),pct===100?'Uploaded. Waiting for the server…':'Uploading '+pct+'%…');});
 if(member?.id!==owner)return;
 if(publish&&response.report?.status!=='verified')throw Error('The server did not confirm verification. Check My reports before retrying.');
 clearSavedDraft(owner).catch(()=>{});draftReset();await go('mine');feedback(publish?'Verified report published to the shared map.':'Report queued. It stays off the map until verified.');
 }catch(err){setErrorText($('upload-status'),err.message);throw err;}
 finally{uploading=false;fields.forEach(x=>x.disabled=false);if(reportView())drawReport();}
 });
});
const entry=r=>`<span class="tag ${esc(r.status)}">${esc(status(r))}</span><h3>${r.note?userCopy(r.note):'Waste report'}</h3><p class="small muted">Submitted ${esc(date(r.created))}${r.completed?' · Completed '+esc(date(r.completed)):''}</p>`;
async function renderMine(){
 const slot=$('mine'),who=member?.id;
 if(!who){slot.innerHTML=signInPrompt('Sign in to see only the reports you submitted.');return;}
 slot.textContent='Loading your reports…';
 const {reports}=await api('reports/mine');if(view!=='mine'||who!==member?.id)return;
 slot.innerHTML=reports.map(r=>`<article class="item">${entry(r)}<ol class="track" aria-label="Report progress">${['queued','verified','assigned','completed'].map(s=>`<li ${s===(r.status==='closed'?'completed':r.status==='evidence_submitted'?'assigned':r.status)?'aria-current="step"':''}>${labels[s]}</li>`).join('')}</ol></article>`).join('')||'<p>No reports yet.</p><button data-view="report">Report your first hotspot</button>';
}
async function renderWork(){
 const slot=$('work'),who=member?.id;
 slot.textContent='Loading assigned work…';
 const result=await api('work');if(view!=='work'||who!==member?.id)return;
 const rows=result.reports||result.work||[];
 slot.innerHTML=rows.map(r=>`<article class="item">${entry(r)}${r.status==='assigned'?`<form data-cleanup="${esc(r.id)}"><label>Test after-photo<input name="after" type="file" accept="image/*" capture="environment" required></label><button class="primary">Send cleanup evidence</button><p class="small muted upload-work" role="status"></p></form>`:''}</article>`).join('')||'<p>Nothing is assigned to you yet. Your coordinator can assign a verified hotspot.</p>';
}
$('work').addEventListener('submit',e=>{
 const f=e.target.closest('form[data-cleanup]');if(!f)return;
 e.preventDefault();busy(e.submitter,async()=>{
 const output=f.querySelector('.upload-work');setAppText(output,'Preparing after-photo…');
 try{
 const blob=await jpeg(f.elements.after.files[0]);output.textContent='Uploading…';
 await upload('/api/cleanup/'+encodeURIComponent(f.dataset.cleanup),blob,{},pct=>{output.textContent=pct===100?'Checking upload…':'Uploading '+pct+'%…';});
 await renderWork();feedback('Cleanup evidence submitted for coordinator review.');
 }catch(err){setErrorText(output,err.message);throw err;}
 });
});
const actionNames={verify:'Verify for map',reject:'Reject',assign:'Assign cleanup',merge:'Merge duplicate',complete:'Mark cleanup complete',reopen:'Reopen hotspot',close:'Close after recheck'};
function actionsFor(r){
 if(r.status==='queued')return ['verify','reject','merge'];
 if(['verified','assigned'].includes(r.status))return ['assign'];
 if(r.status==='evidence_submitted')return ['complete'];
 if(r.status==='completed')return ['reopen','close'];
 if(r.status==='closed')return ['reopen'];
 return [];
}
function screening(r){
 const s=r.screening;
 if(!s)return '<p class="small muted">No screening result available; review this manually.</p>';
 if(typeof s==='string')return '<p class="small muted"><span>Screening:</span> <span>'+esc(s)+'</span></p>';
 return `<div class="screening"><b>Screening · ${esc(s.relevance||s.status||s.state||'Manual review')}</b><p>${esc(s.reason||s.summary||'No automated decision.')}</p></div>`;
}
async function renderReview(){
 const holder=$('review'),who=member?.id;
 holder.textContent='Loading staff queue…';
 const [{reports},directory,impact]=await Promise.all([api('review'),api('students').catch(()=>({students:[]})),api('impact').catch(()=>null)]);
 if(view!=='review'||!staff()||member?.id!==who)return;
 const studentList='<datalist id="student-options">'+(directory.students||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')+'</datalist>';
 stopPrivate();
 const scoreboard=impact?`<p class="small"><strong>Pilot outcomes:</strong> ${esc(impact.completed)} completed · ${esc(impact.rechecksDue)} rechecks due · ${esc(impact.reopened)} reopened${impact.reviewMinutes==null?'':' · '+esc(impact.reviewMinutes)+' min average to verify'}</p>`:'';
 const binForm=member.role==='admin'?`<details><summary>Confirm a bin location</summary><form class="review-form" data-bin>
 <label>Public bin name<input name="name" maxlength="80" required></label>
 <label>Responsible for emptying it<input name="responsible" maxlength="120" required></label>
 <label>Latitude<input type="number" name="lat" step="any" required></label>
 <label>Longitude<input type="number" name="lon" step="any" required></label>
 <label><input type="checkbox" name="confirmed" required> Confirmed site and maintenance responsibility</label>
 <button class="primary">Add verified bin</button></form></details>`:'';
 holder.innerHTML=scoreboard+binForm+studentList+(reports.map(r=>{
 const options=actionsFor(r), due=!!r.followupAt&&+new Date(r.followupAt)<=Date.now();
 const display=r.followupAt?'<p class="small"><strong>Recheck:</strong> '+esc(date(r.followupAt))+(due?' · due':' · not due yet')+'</p>':'';
 const details=hasPin(r)?`<p class="small muted">Private pin · ${esc(r.lat.toFixed(5))}, ${esc(r.lon.toFixed(5))}</p>`:'';
 const proof=`<div class="actions evidence-actions"><button type="button" data-photo="${esc(r.id)}" data-kind="before">Show before-photo</button>${r.hasAfter===true?`<button type="button" data-photo="${esc(r.id)}" data-kind="after">Show after-photo</button>`:''}</div><div class="private-evidence"></div>`;
 const actionForm=!options.length?'':`<form class="review-form" data-case="${esc(r.id)}"><label>Decision<select name="decision">${options.map(a=>`<option value="${a}" ${a==='close'&&!due?'disabled':''}>${actionNames[a]}${a==='close'&&!due?' (not due)':''}</option>`).join('')}</select></label><label data-extra="assign" hidden>Student email or account ID<input name="assignee" list="student-options" maxlength="254" placeholder="Enter the NSS student’s email or ID"></label>
 <label data-extra="merge" hidden>Matching report<select name="targetId"><option value="">Choose a report</option>${reports.filter(x=>x.id!==r.id&&['verified','assigned','evidence_submitted'].includes(x.status)).map(x=>`<option value="${esc(x.id)}">${esc(x.note||'Waste report')} · ${esc(status(x))} · ${esc(date(x.created))}</option>`).join('')}</select></label>
 <label>Reason or recheck notes<input name="reason" maxlength="240" required></label><button class="primary">Record decision</button></form>`;
 return `<article class="item">${entry(r)}${details}${r.assignee?'<p class="small muted">Assigned: '+esc(r.assignee)+'</p>':''}${display}${screening(r)}<p class="small">Report ID: ${esc(r.id)}</p>${proof}${actionForm}</article>`;
 }).join('')||'<p>No reports are assigned to this review scope.</p>');
 for(const f of holder.querySelectorAll('form[data-case]'))updateExtras(f);
}
function updateExtras(f){
 for(const holder of f.querySelectorAll('[data-extra]')){holder.hidden=holder.dataset.extra!==f.elements.decision.value;holder.querySelector('input,select').required=!holder.hidden;}
}
$('review').addEventListener('change',e=>{if(e.target.name==='decision')updateExtras(e.target.form);});
$('review').addEventListener('submit',e=>{
 const bin=e.target.closest('form[data-bin]');
 if(bin){e.preventDefault();busy(e.submitter,async()=>{
  const values=new FormData(bin);
  await api('bins',{name:values.get('name'),responsible:values.get('responsible'),lat:values.get('lat'),lon:values.get('lon'),confirmed:values.get('confirmed')==='on'});
  bin.reset();feedback('Verified bin added.');await renderReview();
 });return;}
 const f=e.target.closest('form[data-case]');if(!f)return;
 e.preventDefault();busy(e.submitter,async()=>{
 const values=new FormData(f),action=values.get('decision'),reason=values.get('reason').trim();
 if(!reason)throw Error('Add a reason for your decision.');
 const data={id:f.dataset.case,action,reason};
 if(action==='assign')data.assignee=String(values.get('assignee')||'').trim();
 if(action==='merge')data.targetId=values.get('targetId');
 await api('review',data);await renderReview();feedback('Review decision recorded.');
 });
});
$('review').addEventListener('click',e=>{
 const b=e.target.closest('[data-photo]');if(!b||!staff())return;
 busy(b,async()=>{
 const who=member.id,kind=b.dataset.kind;
 const response=await fetch('/api/evidence/'+encodeURIComponent(b.dataset.photo)+(kind==='after'?'?kind=after':''),{credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Evidence is unavailable to this session.');
 const file=await response.blob();if(!['image/jpeg','image/png'].includes(file.type))throw Error('Unexpected evidence format.');
 if(view!=='review'||member?.id!==who||!b.isConnected)return;
 const host=b.closest('.item').querySelector('.private-evidence'),old=host.querySelector(`img[data-kind="${kind}"]`);
 if(old)return;
 const blob=URL.createObjectURL(file),image=new Image();
 image.src=blob;image.dataset.url=blob;image.dataset.kind=kind;image.alt=kind==='after'?'After cleanup evidence':'Before cleanup evidence';image.className='private-media';host.append(image);
 });
});
async function drawCollegeGroups(){
 const u=member,root=$('declared-college-groups');
 if(!root||u?.role!=='admin'||view!=='profile')return;
 try{
  const {groups}=await api('college-groups');
  if(root!==$('declared-college-groups')||member?.id!==u.id||member.role!=='admin')return;
  root.innerHTML=groups.length?'<dl class="college-groups">'+groups.map(g=>
   '<div><dt data-user-content>'+esc(g.name)+'</dt><dd><span>'+esc(g.members)+'</span> <span>profiles</span></dd></div>'
  ).join('')+'</dl>':'<p>No college names added yet.</p>';
 }catch(e){if(root.isConnected)setErrorText(root,e.message);}
}
async function renderAccount(){
 const a=$('account'), c=$('colleges'), i=$('invite');c.hidden=true;i.hidden=true;
 if(!member){
 a.innerHTML=`<h2>Sign in</h2><p>Public and NSS accounts share the same app. Staff and student roles require an authorized invitation.</p>${dev?'<div class="callout"><h3>Test accounts</h3><div class="actions">'+Object.entries(roles).map(([role,name])=>'<button type="button" data-dev="'+role+'">'+name+'</button>').join('')+'</div></div>':'<a class="button primary" href="/auth/google" data-google>Continue with Google</a>'}`;
 return;
 }
 const u=member;
 const profile=profileFlow.read(u);
 const title=`<p><span class="tag">${esc(roles[u.role]||u.role)}</span> <span class="muted" data-user-content>${esc(u.email||'')}</span></p>`;
 if(profile.mode==='summary'){
  a.innerHTML=title+`<div class="form-step"><h2>Saved profile</h2><dl class="profile-summary">
   <div><dt>Name or nickname</dt><dd data-user-content>${esc(profile.name)}</dd></div>
   <div><dt>City</dt><dd>${profile.city?userCopy(profile.city):'Not recorded'}</dd></div>
  </dl><button id="edit-profile" type="button">Edit profile</button></div>`;
 }else{
  const name=profile.step===0;
  a.innerHTML=title+`<div class="wizard"><p class="eyebrow">PROFILE · STEP ${profile.step+1} OF 2</p>
   <h2>${name?'What should we call you?':'What city are you in?'}</h2>
   <form id="profile-form"><label for="profile-value">${name?'Name or nickname':'City only'}</label>
   <input maxlength="80" id="profile-value" autocomplete="${name?'name':'address-level2'}" ${name?'required':''} value="${esc(name?profile.name:profile.city)}">
   <div class="actions"><button class="primary">${name?'Next':'Save profile'}</button>
   ${name?'':'<button id="profile-back" type="button">Back</button>'}
   ${profile.canCancel?'<button id="cancel-profile" type="button">Cancel editing</button>':''}
   </div></form><p class="muted small">No age, gender, or street address is needed.</p></div>`;
 }

 a.insertAdjacentHTML('beforeend',`<div class="form-step"><h2>My college</h2>
 <p class="small muted">Optional. Administrators use this name to group profiles. It does not grant NSS or staff access.</p>
 <form id="declared-college-form"><label for="declared-college">College name (optional)</label>
 <input id="declared-college" maxlength="120" value="${esc(u.collegeName||'')}" placeholder="Enter your college name">
 <button type="submit">Save college</button></form></div>`);
 $('declared-college-form').addEventListener('submit',e=>{
  e.preventDefault();busy(e.submitter,async()=>{
   const name=$('declared-college').value.trim();
   const saved=await api('profile/college',{collegeName:name});
   if(view!=='profile'||member?.id!==u.id)return;
   member={...member,collegeName:saved.collegeName};$('declared-college').value=saved.collegeName;
   feedback(saved.collegeName?'College saved.':'College removed.');
   if(member.role==='admin')await drawCollegeGroups();
  });
 });
 const focusAfter=id=>{const ready=renderAccount();$(id)?.focus();return ready;};
 $('edit-profile')?.addEventListener('click',()=>{profileFlow.edit(u);focusAfter('profile-value').catch(e=>feedback(e.message,true));});
 $('cancel-profile')?.addEventListener('click',()=>{profileFlow.reset();focusAfter('edit-profile').catch(e=>feedback(e.message,true));});
 $('profile-back')?.addEventListener('click',()=>{profileFlow.back($('profile-value').value);focusAfter('profile-value').catch(e=>feedback(e.message,true));});
 $('profile-form')?.addEventListener('submit',e=>{
  e.preventDefault();busy(e.submitter,async()=>{
   const text=$('profile-value').value;
   if(profile.step===0){
    if(!profileFlow.next(text)){feedback('Enter a display name.',true);return;}
    feedback();await focusAfter('profile-value');return;
   }
   const payload=profileFlow.payload(text);
   if(!payload)return;
   const saved=await api('profile',payload);
   if(view!=='profile'||member?.id!==u.id)return;
   member={...member,...saved.user};profileFlow.reset();
   await focusAfter('edit-profile');feedback('Profile saved.');
  });
 });
 const token=hrefToken();
 if(token&&u.role==='public'){
 i.hidden=false;i.innerHTML='<section class="callout"><h2>College invitation</h2><p>Accept only if you expect this invitation and signed in with the invited address.</p><button id="accept">Accept invitation</button></section>';
 $('accept').addEventListener('click',e=>busy(e.currentTarget,async()=>{
 await api('invites/accept',{token});
 forgetInvite();
 await session();await renderAccount();feedback('Invitation accepted.');
 }));
 }
 if(u.role!=='admin')return;
 const {colleges}=await api('colleges');
 if(view!=='profile'||member?.id!==u.id)return;
 c.hidden=false;
 c.innerHTML=`<section class="callout"><details><summary>Profiles grouped by college</summary>
 <p class="small muted">These names are chosen by users. Counts do not confirm enrollment.</p>
 <div id="declared-college-groups"></div></details></section><section class="callout"><h2>College setup</h2><ul>${colleges.map(x=>`<li>${esc(x.name)} · ${esc(x.domain)}</li>`).join('')}</ul>
 ${u.role==='admin'?'<form id="college-form"><label>College name<input name="name" maxlength="100" required></label><label>College email domain<input name="domain" maxlength="120" placeholder="example.edu" required></label><button>Add college</button></form>':''}
 ${colleges.length?`<form id="invite-form"><h3>Create an invitation link</h3><p class="small muted">No email is sent. Treat the private, single-use link like a password.</p>
 <label>College<select name="campus" required>${colleges.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>
 <label>Invitee email<input name="email" type="email" maxlength="254" required></label><label>Role<select name="role"><option value="student">NSS student</option>${u.role==='admin'?'<option value="faculty">Faculty coordinator</option>':''}</select></label><button>Create unsent link</button>
 <div id="invite-output" hidden><label>Private invite link<input class="invite-code" id="invite-link" readonly></label><button id="copy-link" type="button">Copy link</button></div></form>`:''}
 </section>`;
 void drawCollegeGroups();
 $('college-form')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{
 const f=new FormData(e.target);await api('colleges',{name:f.get('name').trim(),domain:f.get('domain').trim()});await renderAccount();feedback('College added.');
 });});
 $('invite-form')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{
 const f=new FormData(e.target);
 const result=await api('invites',{campus:f.get('campus'),email:f.get('email').trim(),role:f.get('role')});
 if(view!=='profile'||member?.id!==u.id)return;
 const url=new URL(result.inviteUrl,location.origin);
 if(url.origin!==location.origin)throw Error('Unexpected invite destination.');
 const params=new URLSearchParams(url.hash.slice(1));
 if(!params.has('invite')&&(url.searchParams.has('invite')||url.searchParams.has('token'))){
 const value=url.searchParams.get('invite')||url.searchParams.get('token');
 url.searchParams.delete('invite');url.searchParams.delete('token');params.set('invite',value);url.hash=params.toString();
 }
 if(params.has('token')&&!params.has('invite')){params.set('invite',params.get('token'));params.delete('token');url.hash=params.toString();}
 if(!params.has('invite'))throw Error('The server did not return a usable invite link.');
 $('invite-link').value=url.href;$('invite-output').hidden=false;$('invite-link').focus();feedback('Link generated. No message was sent.');
 });});
 $('copy-link')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
 const link=$('invite-link');link.select();
 if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link.value);feedback('Link copied. No message was sent.');}
 else feedback('Link selected; use your device’s Copy command.');
 }));
}
$('account').addEventListener('click',e=>{
 if(e.target.closest('[data-google]'))rememberInvite();
 const b=e.target.closest('[data-dev]');if(!b||!dev)return;
 busy(b,async()=>{await api('dev/login',{role:b.dataset.dev});await session();await go(hrefToken()?'profile':resume||(staff()?'review':'explore'));resume='';});
});
$('signout').addEventListener('click',e=>busy(e.currentTarget,async()=>{
 await clearSavedDraft(member?.id).catch(()=>{});
 await api('logout',{});draftReset();draftMode='report';stopPrivate();profileFlow.reset();resume='';await session();await go('explore');feedback('Signed out.');
}));
(async()=>{try{await languageReady;await session();await go(hrefToken()?'profile':'explore',{focus:false});}catch(e){$('identity').textContent='Offline';feedback(e.message,true);}})();
