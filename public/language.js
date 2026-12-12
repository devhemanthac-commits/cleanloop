import {translateCopy,translateError,normalizeLanguage,supportedLanguages,registerLocale} from './locale-core.js';
const options=supportedLanguages();
let language='en',saved='en',selection=0;
try{saved=normalizeLanguage(localStorage.getItem('cleanloop-language'));}catch{}
const loads={
 kn:()=>import('./kannada.js').then(m=>[m.kannadaDictionary(),m.kannadaPatterns()]),
 hi:()=>import('./hindi.js').then(m=>[m.hindiDictionary(),m.hindiPatterns()]),
 mr:()=>import('./marathi.js').then(m=>[m.marathiDictionary(),m.marathiPatterns()]),
 gu:()=>import('./gujarati.js').then(m=>[m.gujaratiDictionary(),m.gujaratiPatterns()]),
 bn:()=>import('./bengali.js').then(m=>[m.bengaliDictionary(),m.bengaliPatterns()])
};
const loaded=new Map();
function loadLocale(lang){
 if(lang==='en')return Promise.resolve();
 if(!loaded.has(lang))loaded.set(lang,loads[lang]().then(([dictionary,patterns])=>registerLocale(lang,dictionary,patterns)).catch(e=>{loaded.delete(lang);throw e;}));
 return loaded.get(lang);
}
const originals=new WeakMap(), attrs=new WeakMap(), errors=new WeakSet();
const translatedAttrs=['alt','title','aria-label','placeholder'];
export const currentLanguage=()=>language;
export const locale=()=>language+'-IN';
export const translate=(s,lang=language)=>translateCopy(s,lang);
export const localizedError=(s,lang=language)=>translateError(s,lang);
export function setErrorText(node,message){errors.add(node);node.textContent=message;scan(node);}
export function setAppText(node,message){errors.delete(node);node.textContent=message;scan(node);}
const ignored='script,style,code,textarea,[data-user-content],.leaflet-tile-pane';
function renderText(n){
 if(n.parentElement?.closest(ignored))return;
 const value=n.data, previous=originals.get(n);
 const source=previous&&value===previous.rendered?previous.source:value;
 if(!source.trim())return;
 const rendered=errors.has(n.parentElement)?localizedError(source):translate(source);
 originals.set(n,{source,rendered});
 if(value!==rendered)n.data=rendered;
}
function renderAttrs(el){
 if(el.closest(ignored))return;
 let old=attrs.get(el);
 for(const attr of translatedAttrs){
  if(!el.hasAttribute(attr))continue;
  const value=el.getAttribute(attr),previous=old?.[attr];
  const source=previous&&value===previous.rendered?previous.source:value,rendered=translate(source);
  if(!old){old={};attrs.set(el,old);}
  old[attr]={source,rendered};
  if(value!==rendered)el.setAttribute(attr,rendered);
 }
}
function scan(root){
 if(root.nodeType===3){renderText(root);return;}
 if(root.nodeType!==1||root.matches(ignored))return;
 renderAttrs(root);
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 for(let n=walk.nextNode();n;n=walk.nextNode())n.nodeType===3?renderText(n):renderAttrs(n);
}
const pageTitle='CleanLoop · Waste to cleanup',pageDescription='Report waste and follow a cleanup with CleanLoop.';
let observer;
export function applyLanguage(){
 document.documentElement.lang=language;
 document.title=translate(pageTitle);
 document.querySelector('meta[name="description"]')?.setAttribute('content',translate(pageDescription));
 scan(document.body);
}
export async function installLanguage(){
 const choice=document.getElementById('language');
 if(!choice)return;
 choice.value=saved;
 async function activate(next,persist){
  if(!options.includes(next))return;
  const id=++selection;
  try{
   await loadLocale(next);
   if(id!==selection)return;
   language=next;choice.value=next;choice.removeAttribute('aria-invalid');
   if(persist)try{localStorage.setItem('cleanloop-language',language);}catch{}
   // Change copy in place: never discard a photo, draft, or opened review.
   applyLanguage();document.dispatchEvent(new Event('cleanloop:language'));
  }catch{
   if(id!==selection)return;
   choice.value=language;choice.setAttribute('aria-invalid','true');
   const notice=document.getElementById('feedback');
   if(notice){setErrorText(notice,'Could not reach CleanLoop. Please retry.');notice.hidden=false;notice.classList.add('error');}
  }
 }
 choice.addEventListener('change',()=>{void activate(choice.value,true);});
 observer=new MutationObserver(changes=>{
  for(const change of changes){
   if(change.type==='characterData')renderText(change.target);
   else if(change.type==='attributes')renderAttrs(change.target);
   else for(const node of change.addedNodes)scan(node);
  }
 });
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:translatedAttrs});
 await activate(saved,false);
}
