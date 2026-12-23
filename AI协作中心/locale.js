'use strict';
// Only static, author-supplied interface fragments use this catalogue. Values
// interpolated into templates (task bodies, filenames, model output) pass through.
(() => {
 const key='ai-hub:locale',param=new URLSearchParams(location.search).get('lang');
 let saved;
 try{
  if(param==='zh'||param==='en')localStorage.setItem(key,param);
  saved=localStorage.getItem(key)
 }catch{}
 const en=(param==='zh'||param==='en'?param:saved||(/^en\b/i.test(navigator.language)?'en':'zh'))==='en';
 document.documentElement.lang=en?'en':'zh-CN';
 function url(href,language=en?'en':'zh'){
  const dest=new URL(href,location.href);
  dest.searchParams.set('lang',language);
  return dest.href
 }
 function switchTo(language,keepDraft=false){
  if(!['en','zh'].includes(language))return;
  const next=url(location.href,language);
  if(keepDraft)window.open(next,'_blank','noopener,noreferrer');
  else location.assign(next)
 }
 function fragment(s){
  if(!en||!s||!window.HubStrings)return s;
  const dict=window.HubStrings;
  return s.replace(/[^<>"\n]+/g,part=>{
   const k=part.trim();
   if(!k||!Object.hasOwn(dict,k))return part;
   return part.slice(0,part.length-part.trimStart().length)+dict[k]+part.slice(part.trimEnd().length)
  })
 }
 function text(strings,...values){
  if(typeof strings==='string')return fragment(strings);
  return strings.reduce((out,s,i)=>out+(i?String(values[i-1]):'')+fragment(s),'')
 }
 function status(s){
  return en&&typeof s==='string'&&window.HubEnglishMessage?window.HubEnglishMessage(s):s
 }
 function localizeState(data){
  if(!en)return;
  for(const [id,v] of Object.entries(data.presets||{})){
   for(const k of ['title','nickname','traits','voice','avoid','chat','sample'])v[k]=fragment(v[k]);
   for(const clip of v.clips||[])clip[1]=fragment(clip[1]);
   v.lore=window.HubLore?.[id]
  }
  for(const a of Object.values(data.agents||{}))a.reason=status(a.reason);
  for(const p of [data.project,...(data.projects||[])])if(p?.id==='home'&&p.name==='默认项目')p.name='Default project';
 }
 function prepare(root){
  if(!en)return;
  // Called once on the initial static HTML, before live data is requested.
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){
   if(!n.parentElement.closest('script,style'))n.nodeValue=fragment(n.nodeValue);
  }
  for(const el of root.querySelectorAll('[aria-label],[title],[placeholder]')){
   for(const attr of ['aria-label','title','placeholder'])if(el.hasAttribute(attr))el.setAttribute(attr,fragment(el.getAttribute(attr)));
  }
  document.title=fragment(document.title);
 }
 window.HubLocale=Object.freeze({en,url,switchTo,text,status,localizeState,prepare});
})();
