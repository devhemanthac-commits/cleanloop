import {installLanguage,setAppText} from './language.js';
import {startDemo,demoStep,onDemoMap} from './demo-state.mjs';
const $=id=>document.getElementById(id);
const labels={empty:'No reports yet.',queued:'Queued',verified:'Verified',completed:'Completed'};
let state=startDemo();
function select(view,focus=true){
 if(!['explore','report','mine','review'].includes(view))return;
 for(const item of document.querySelectorAll('.view'))item.hidden=item.id!=='view-'+view;
 for(const b of document.querySelectorAll('nav button')){if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 if(focus){const h=$('view-'+view).querySelector('h1');h.tabIndex=-1;h.focus();}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-view]');
 if(!b)return;
 e.preventDefault();select(b.dataset.view);
});
function feedback(text){
 setAppText($('feedback'),text);$('feedback').hidden=false;
}
function sync(){
 const visible=onDemoMap(state);
 for(const id of ['mine-status','review-status'])setAppText($(id),labels[state.phase]);
 setAppText($('map-state'),visible?'Verified sample hotspot shown.':'A queued report stays off the map.');
 $('demo-dot').style.display=visible?'':'none';
 $('sample-preview').hidden=!state.sample;
 setAppText($('sample-pin'),state.sample?'Sample Mysuru pin':'No sample location selected.');
 $('submit-demo').disabled=!state.sample||state.phase!=='empty';
 $('verify-demo').disabled=state.phase!=='queued';
 $('complete-demo').disabled=state.phase!=='verified';
 $('load-sample').disabled=state.phase!=='empty';
}
function act(action,to,message){
 const after=demoStep(state,action);
 if(after===state)return;
 state=after;sync();if(to)select(to);if(message)feedback(message);
}
$('load-sample').addEventListener('click',()=>act('sample'));
$('submit-demo').addEventListener('click',()=>act('submit','mine','Report queued. It stays off the map until verified.'));
$('verify-demo').addEventListener('click',()=>act('verify',null,'Review decision recorded.'));
$('complete-demo').addEventListener('click',()=>act('complete',null,'Completed'));
await installLanguage();
sync();select('explore',false);
