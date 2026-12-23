// Shared UI ornament. Never modify the portrait textures or exported puppet layers.
(() => {
 'use strict';
const tCrown=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

 const positions={codex:[43,20,-17],claude:[46,21,-16],gemini:[43,22,-13]};
 const ids=Object.keys(positions);
 let current='codex';
 const selector='.portrait,.cb-card .cb-jump,.buddy .pet-head';
 const ns='http://www.w3.org/2000/svg';
 document.body.insertAdjacentHTML('afterbegin',`<svg class="lead-crown-defs" aria-hidden="true" focusable="false" width="0" height="0" xmlns="${ns}">
  <defs>
   <linearGradient id="lead-gold" x1="0" y1="0" x2=".25" y2="1">
    <stop stop-color="#fffbd5"/><stop offset=".43" stop-color="#ffde5b"/>
    <stop offset=".78" stop-color="#ffb025"/><stop offset="1" stop-color="#ec7925"/>
   </linearGradient>
   <symbol id="lead-diadem" viewBox="0 0 48 38" stroke-linejoin="round" stroke-linecap="round">
    <path d="M5 12 15 18 24 5 33 18 43 12 39 31 Q24 36 9 31Z" fill="#fff8eb" stroke="#fff8eb" stroke-width="6"/>
    <g fill="url(#lead-gold)" stroke="#814420" stroke-width="2.4">
     <path d="M5 12 15 18 24 5 33 18 43 12 39 31 Q24 36 9 31Z"/>
     <circle cx="5" cy="11" r="3.2"/><circle cx="24" cy="5" r="3.7"/><circle cx="43" cy="11" r="3.2"/>
    </g>
    <path fill="#fff3a4" d="M9 17 15 21 12 26ZM24 10 17 24 23 19ZM34 21 40 17 36 26Z"/>
    <path d="M10 26 Q24 30 38 26" fill="none" stroke="#a45225" stroke-width="2"/>
    <path d="M12 29 Q24 32 36 29" fill="none" stroke="#fff2a2" stroke-width="1.9"/>
    <path d="M24 16 29 22 24 28 19 22Z" fill="#ec4d62" stroke="#943439" stroke-width="1.6"/>
    <path d="M24 17 24 22 20 22Z" fill="#ffdfdc"/>
   </symbol>
  </defs>
 </svg>`);
 function svg(name,attrs){
  const el=document.createElementNS(ns,name);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  return el;
 }
 function decorate(node){
  const pet=node.classList.contains('pet-head'),buddy=pet&&node.closest('.buddy');
  const who=pet?buddy.dataset.id:node.classList.contains('portrait')?
   ids.find(id=>node.classList.contains(id)):node.closest('.cb-card')?.dataset.author;
  // A board can show several past sessions with different leads at once.
  const lead=node.closest('.miniatures[data-lead]')?.dataset.lead||current;
  const active=who===lead&&ids.includes(who);
  const prior=node.querySelector(':scope > .lead-crown');
  if(pet&&buddy.closest('#pet-study')){
   if(active)buddy.setAttribute('aria-description',tCrown('主 Agent'));
   else buddy.removeAttribute('aria-description');
  }
  if(active===!!prior)return;
  if(!active){prior.remove();return}
  const use=svg('use',{href:'#lead-diadem',width:48,height:38});
  if(pet){
   // The crown moves with the skull, to the side of the curl and reaction heart.
   const [x,y,angle]=positions[who];
   use.setAttribute('class','lead-crown');
   use.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+') scale(.92) translate(-24 -19)');
   node.append(use);
  }else{
   const badge=svg('svg',{class:'lead-crown',viewBox:'0 0 48 38',role:'img','aria-label':tCrown('主 Agent'),focusable:'false'});
   badge.append(use);node.append(badge);
  }
 }
 function scan(root){
  if(root.matches(selector))decorate(root);
  if(root.childElementCount)root.querySelectorAll(selector).forEach(decorate);
 }
 // The inspector, member dialog and canvas add portraits outside panel.render().
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'){scan(record.target);continue}
   for(const node of record.addedNodes){
    if(node.nodeType===1&&node.isConnected&&!node.classList.contains('lead-crown'))scan(node);
   }
  }
 }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-lead']});
 function sync(id){
  const next=ids.includes(id)?id:'codex';
  if(current===next)return;
  current=next;
  scan(document.body);
  window.DeskPets?.refreshLead?.();
 }
 scan(document.body);
 window.LeadCrown=Object.freeze({sync,get current(){return current}});
})();
