'use strict';
// Test the real docking controller with a small in-memory DOM. No storage,
// model, browser or network access. CSS geometry is verified separately.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const source=fs.readFileSync(path.join(__dirname,'pets.js'),'utf8');
const noop=()=>{};
class Element {
 constructor(dataset={}){
  this.dataset=dataset;this.children=[];this.nodes=new Map();this.events={};
  this.classList=new Set();
  this.classList.toggle=(k,value)=>value?this.classList.add(k):this.classList.delete(k);
  this.classList.remove=k=>this.classList.delete(k);
  this.style={setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}};
  this.offsetWidth=300;this.offsetHeight=140;
 }
 addEventListener(key,fn){this.events[key]=fn}
 querySelector(key){
  if(!this.nodes.has(key))this.nodes.set(key,new Element());
  return this.nodes.get(key);
 }
 querySelectorAll(key){return key==='.buddy'?this.members:[]}
 closest(){return this}
 setAttribute(key,v){this[key]=v}
 getBoundingClientRect(){return {top:564,left:1470,right:1770,bottom:704}}
 insertBefore(node,anchor){
  node.remove();
  const i=anchor==null?this.children.length:this.children.indexOf(anchor);
  assert.ok(i>=0);
  this.children.splice(i,0,node);node.parentNode=this;
 }
 append(node){this.insertBefore(node,null)}
 remove(){
  if(this.parentNode)this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);
  this.parentNode=null;
 }
}
function setup(width,height,prefs={x:0.25,y:0.5}){
 const root=new Element(),body=new Element(),bar=new Element(),anchor=new Element(),foot=new Element();
 const group=root.querySelector('.pet-group'),panel=root.querySelector('.pet-config');
 group.append(root.querySelector('.pet-shelf'));
 root.members=['codex','claude','gemini'].map(id=>new Element({id}));
 body.append(root);bar.append(anchor);panel.hidden=true;
 const listeners={},portal=new Element();let covered=false;
 const doc={body,addEventListener:(k,fn)=>{listeners[k]=fn},createElement:()=>new Element(),
  getElementById:id=>({'pet-dock':root,connection:anchor,townPortal:covered?portal:null})[id],
  querySelector:s=>({'.main > header':bar,'main .foot':foot})[s]||null};
 const events={},frames=[],queries=[],writes=[];
 function matchMedia(query){
  const m=new Element();
  m.update=()=>{m.matches=query.split(',').some(term=>{
   const match=/max-(width|height):\s*(\d+)px/.exec(term);
   return match&&(match[1]==='width'?width:height)<=Number(match[2]);
  })};
  m.update();queries.push(m);return m;
 }
 const ctx=vm.createContext({document:doc,innerWidth:width,innerHeight:height,
  PetState:{create:()=>()=>({})},PetArt:{draw:()=>'',cancel:noop},Whale:{draw:()=>''},
  localStorage:{getItem:()=>JSON.stringify(prefs),setItem:(key,v)=>writes.push(JSON.parse(v))},
  addEventListener:(k,fn)=>{events[k]=fn},matchMedia,
  requestAnimationFrame:fn=>frames.push(fn),clearTimeout:noop,setTimeout:noop,setInterval:noop});
 ctx.window=ctx;
 vm.runInContext(source,ctx,{filename:'pets.js'});
 const flush=()=>{while(frames.length)frames.shift()()};
 flush();
 function resize(w,h){
  width=ctx.innerWidth=w;height=ctx.innerHeight=h;
  for(const q of queries){const prev=q.matches;q.update();if(prev!==q.matches)q.events.change?.()}
  events.resize();flush();
 }
 function click(pet){root.events.click({target:new Element({pet}),detail:1});flush()}
 function docked(){
  assert.equal(root.parentNode,bar);assert.deepEqual(bar.children.map(n=>n===root?'dock':'other'),['dock','other']);
  assert.equal(bar.children[1],anchor);
  assert.ok(root.classList.has('pet-toolbar-mode'));
  assert.ok(root.querySelector('[data-pet=home]').hidden);
  assert.equal(root.style.right,'auto');assert.equal(root.style.bottom,'auto');
  assert.equal(foot.style['--dock-space'],undefined);
  assert.doesNotMatch(root.members[0]['aria-label'],/拖动/);
 }
 const move=(x,y,pointerType='mouse')=>listeners.pointermove({clientX:x,clientY:y,pointerType});
 return {root,body,bar,resize,click,docked,writes,cover:value=>{covered=value},move,flush,frames};
}
test('saved free position survives narrow, short and phone layouts and returns on desktop',()=>{
 const {root,body,resize,docked,writes}=setup(1920,1080);
 const position=()=>[root.style.right,root.style.bottom];
 const desktop=position();
 assert.deepEqual(desktop,['409px','470px']);
 for(const [w,h] of [[1265,712],[390,844],[1440,1080],[1920,940]]){
  resize(w,h);docked();
  resize(1920,1080);
  assert.equal(root.parentNode,body);
  assert.equal(root.classList.has('pet-toolbar-mode'),false);
  assert.deepEqual(position(),desktop);
  assert.match(root.members[0]['aria-label'],/拖动/);
 }
 assert.deepEqual(writes,[]);
});
test('first render at 1265×712, drag guard, fold and restore with four companions',()=>{
 const {root,body,resize,docked,click,writes}=setup(1265,712,{x:0.25,y:0.5,whale:true,size:'big'});
 docked();assert.ok(root.classList.has('has-whale'));
 const event={target:root.members[1],pointerId:7,isPrimary:true,button:0,buttons:1,clientX:100,clientY:80};
 root.events.pointerdown(event);
 root.events.pointermove({...event,clientX:200});
 root.events.pointerup(event);
 assert.equal(writes.length,0);
 click('fold');docked();
 assert.ok(root.classList.has('pet-folded'));assert.ok(!body.classList.has('pets-open'));
 resize(375,740);click('restore');docked();
 assert.ok(!root.classList.has('pet-folded'));assert.ok(body.classList.has('pets-open'));
 assert.deepEqual(writes.map(p=>p.fold),[true,false]);
 assert.ok(writes.every(p=>p.x===0.25&&p.y===0.5&&p.whale&&p.size==='big'));
 resize(1920,1080);
 assert.equal(root.parentNode,body);assert.equal(root.style.right,'409px');assert.equal(root.style.bottom,'470px');
});
test('town cover prevents queued or new gaze updates, then restores mouse tracking without writing preferences',()=>{
 const {root,writes,cover,move,flush,frames}=setup(1920,1080);
 const group=root.querySelector('.pet-group');
 let reads=0;
 group.getBoundingClientRect=()=>{reads++;return {x:200,y:100,width:120,height:90}};
 move(10,10);assert.equal(frames.length,1);
 cover(true);flush();
 assert.equal(reads,0);assert.equal(root.style['--look-x'],undefined);
 for(let i=0;i<20;i++)move(20+i,40);
 assert.equal(frames.length,0);assert.equal(reads,0);
 cover(false);move(150,50,'touch');assert.equal(frames.length,0);
 move(1100,60);flush();
 assert.equal(reads,1);assert.ok(parseFloat(root.style['--look-x'])>0);
 assert.deepEqual(writes,[]);
});
test('returning from town respects a folded toolbar on a narrow display',()=>{
 const {root,docked,cover,move,frames,writes}=setup(390,844,{fold:true,whale:true});
 docked();
 cover(true);move(55,60);cover(false);move(315,215);
 assert.equal(frames.length,0);
 assert.ok(root.classList.has('has-whale')&&root.classList.has('pet-folded'));
 assert.deepEqual(writes,[]);
});
