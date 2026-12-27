'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const ids=['codex','claude','gemini'];
const noop=()=>{};
class Element {
 constructor(dataset={}){
  this.dataset=dataset;this.children=[];this.selectors=new Map();this.events={};this.style={};
  this.classList=new Set();
  this.classList.remove=k=>this.classList.delete(k);
  this.classList.toggle=(k,v)=>v?this.classList.add(k):this.classList.delete(k);
 }
 querySelector(s){
  if(!this.selectors.has(s))this.selectors.set(s,new Element());
  return this.selectors.get(s)
 }
 querySelectorAll(s){return s==='.buddy'?this.members:[]}
 addEventListener(event,fn){this.events[event]=fn}
 setAttribute(k,v){this[k]=v}
 hasAttribute(k){return Object.hasOwn(this,k)}
 insertBefore(el){el.parentNode=this;this.children.push(el)}
 remove(){this.parentNode.children=this.parentNode.children.filter(e=>e!==this);this.parentNode=null}
 replaceChildren(...children){this.children=children}
 append(...children){this.children.push(...children)}
 scrollIntoView(opts){this.scroll=opts.block}
 showModal(){this.open=true}
 closest(){return this}
 getBoundingClientRect(){return {top:500,right:1024,left:726}}
}
function setup(prefs={}){
 const root=new Element(),body=new Element(),dialogs=[],els=new Element();
 const group=root.querySelector('.pet-group'),$=s=>els.querySelector(s);
 const stage=$('whaleStage'),pet=stage.querySelector('.buddy');
 pet.dataset.id='deepseek';
 root.members=ids.map(id=>new Element({id}));
 root.querySelector('.pet-config').hidden=true;
 const state={project:{id:'project',members:ids},agents:{codex:{online:true}},relay:{items:[]},
  presets:{deepseek:{name:'DeepSeek'}},tasks:[{id:'work',jobs:[{agent:'codex',status:'running'}]}]};
 const document={body,addEventListener:noop,createElement:()=>new Element(),createTextNode:v=>v,getElementById:id=>id==='pet-dock'?root:id==='townPortal'?body.children.find(el=>el.id===id)||null:null,
  querySelector:s=>s==='.ws-role .buddy[data-id="deepseek"]'?pet:null};
 const ctx=vm.createContext({document,addEventListener:noop,matchMedia:()=>({addEventListener:noop,matches:false}),
  innerWidth:1024,innerHeight:768,requestAnimationFrame:()=>1,clearTimeout:noop,setTimeout:noop,setInterval(fn){ctx.pulse=fn},
  localStorage:{getItem:()=>JSON.stringify(prefs),setItem(k,v){Object.assign(prefs,JSON.parse(v))}},
  nav:noop,page:()=>'deepseek',tab:'',scrollTo:noop,HarnessUI:{arrange:noop},
  Option:class{constructor(t,v){this.text=t;this.value=v}},
  state,$,esc:String,q:s=>s==='.ws-role .buddy'?[pet]:[],title:()=>'',btn:(cmd,label)=>'<button data-do="'+cmd+'">'+label+'</button>',showDialog:(...args)=>dialogs.push(args)});
 ctx.window=ctx;
 for(const file of ['rice.js','pet-state.js','pet-parts.js','pet-art.js','pets.js','relay-ui.js'])vm.runInContext(read(file),ctx,{filename:file});
 const panel=read('panel.js');
 // Exercise the same list restoration helpers as the dashboard on route changes.
 const transitions=panel.slice(panel.indexOf('let returnList=null;'),panel.indexOf('function render(){'));
 assert.match(transitions,/function prepareRoute/);
 vm.runInContext(panel.match(/^const tPanel=.*$/m)[0]+'\n'+panel.match(/^const person=.*$/m)[0]+'\n'+transitions+'\n'+panel.match(/^function render\(\)\{[\s\S]*?^\}/m)[0],ctx);
 ctx.RelayUI.update=noop;
 return {root,body,group,state,prefs,stage,pet,dialogs,$,act:ctx.RelayUI.act,dock:ctx.DeskPets,ctx}
}
test('the role card opens with A3 and keeps animation, artwork and inspector previews local',async()=>{
 const {ctx,act,$,pet,dialogs,body}=setup();
 ctx.render();
 assert.match($('page').innerHTML,/portrait deepseek[\s\S]+rice-a3\.png[\s\S]+whaleStage[\s\S]+rice-figure[\s\S]+加入桌宠/);
 assert.equal($('whaleStage').scroll,'center');
 assert.equal(dialogs.length,0);
 assert.doesNotMatch($('page').innerHTML,/旧原画|旧动画|ws-alt|data-version=|legacy|deepseek(-head)?\.png/);
 assert.doesNotMatch(read('index.html'),/\/whale\.(?:css|js)/);
 for(const label of ['查看原画','放大看拆件','开饭','加入桌宠'])assert.ok($('page').innerHTML.includes(label));
 await act('ws-mood','working');
 assert.equal(pet.dataset.mood,'working');
 await act('ws-eat');
 assert.equal(pet.dataset.mood,'idle');
 assert.ok(pet.classList.has('fidget'));
 await act('ws-mood','working');
 assert.ok(!pet.classList.has('fidget'));
 await act('ws-portrait');
 assert.match(dialogs[0][1],/src="\/rice-a3-trim\.png"/);
 assert.match(dialogs[0][1],/href="\/rice-a3-trim\.png" download=/);
 await act('ws-study');
 const study=body.children[0],layer=study.querySelector('select');
 assert.ok(study.open);
 assert.equal(study.querySelector('.buddy').dataset.id,'deepseek');
 assert.match(study.querySelector('.detached').innerHTML,/rice-a3-base\.png/);
 layer.value='right';layer.events.change();
 assert.match(study.querySelector('.detached').innerHTML,/rice-a3\.png/);
});
test('pinning is local and persisted, has no live indicator and cannot enter the agent roster',async()=>{
 const {root,group,prefs,state,dock,act,$,ctx}=setup({fold:true,x:.45,y:.1});
 const initial=JSON.stringify(state);
 assert.equal(group.children.length,0);
 await act('ws-pin');
 assert.equal($('whalePin').textContent,'移出桌宠');
 assert.deepEqual(prefs,{fold:false,x:.45,y:.1,whale:true});
 const fish=group.children[0],click=target=>root.events.click({target});
 assert.match(fish.innerHTML,/rice-figure[\s\S]+预览/);
 assert.doesNotMatch(fish.innerHTML,/<i>/);
 dock.sync(state,true);
 assert.equal(fish.dataset.mood,'idle');
 assert.equal(root.members[0].dataset.mood,'working');
 assert.doesNotMatch(root.querySelector('.pet-info').innerHTML,/deepseek|大肥鱼/i);
 for(let n=0;n<13;n++)ctx.pulse();
 assert.ok(fish.classList.has('fidget'));
 for(const pose of ['smile','wink','star']){click(fish);assert.equal(fish.dataset.reaction,pose)}
 click(new Element({pet:'offline'}));assert.equal(fish.dataset.mood,'offline');
 click(new Element({pet:'fold'}));assert.equal(fish.dataset.mood,'idle');
 click(new Element({pet:'restore'}));
 assert.equal(setup(prefs).group.children[0].dataset.mood,'idle');
 const quiet=new Element({pref:'quiet'});quiet.checked=true;
 root.events.change({target:quiet});click(fish);
 assert.equal(fish.dataset.reaction,undefined);
 await act('ws-pin');
 assert.equal(group.children.length,0);
 assert.equal(prefs.whale,false);
 assert.equal(JSON.stringify(state),initial);
});
test('a full click cycle is unique for each pet with or without motion and automated speech',()=>{
 for(const quiet of [true,false]){
  const {root,group,state,dock}=setup({whale:true,quiet,chat:false});
  dock.sync(state,true);
  const before=JSON.stringify(state),lines=new Set();
  for(const el of [...root.members,group.children[0]]){
   const click=()=>{
    root.events.click({target:el});
    const bubble=root.querySelector('.pet-line');
    assert.equal(bubble.dataset.who,el.dataset.id);
    assert.equal(bubble.hidden,false);
    return bubble.children[1]
   };
   // Four lines per pose, alternating the three gestures in the dock.
   const first=Array.from({length:12},click);
   assert.equal(click(),first[0]);
   assert.equal(el.dataset.reaction,quiet?undefined:'smile');
   for(const phrase of first){
    assert.equal(typeof phrase,'string');
    assert.ok(phrase.length>0&&phrase.length<=16,phrase);
    lines.add(phrase)
   }
  }
  assert.equal(lines.size,48);
  assert.equal(JSON.stringify(state),before)
 }
});
test('card, dock and study share lines without writing to the project',async()=>{
 const {root,group,state,dock,act,body,$,pet}=setup({whale:true});
 const before=JSON.stringify(state);
 await act('ws-pet','deepseek');
 const quote=$('wsLine-deepseek'),first=quote.textContent;
 assert.equal(pet.dataset.reaction,'smile');assert.ok(first);
 root.events.click({target:group.children[0]});
 const second=root.querySelector('.pet-line').children[1];
 assert.notEqual(second,first);
 const meals=new Set();
 for(let i=0;i<4;i++){
  await act('ws-eat');
  assert.ok(quote.textContent.length>0&&quote.textContent.length<=16,quote.textContent);
  meals.add(quote.textContent)
 }
 assert.equal(meals.size,4);
 await act('ws-study');
 const study=body.children[0];
 study.events.click({target:new Element({mime:'smile'})});
 const third=study.querySelector('.study-line').textContent;
 assert.equal(new Set([first,second,third]).size,3);
 study.events.click({target:new Element({eat:'meal'})});
 assert.ok(meals.has(study.querySelector('.study-line').textContent));
 assert.equal(JSON.stringify(state),before)
});
test('all voice cues fit the connection and cite the clips only in the UI',()=>{
 const {presets,voiceCue}=require('./personas.cjs');
 for(const id of [...ids,'deepseek']){
  const cue=voiceCue(id),v=presets[id];
  assert.ok(cue.length<=260);
  assert.ok(cue.includes(v.voice));
  assert.doesNotMatch(cue,/https?:|BV1/);
  assert.ok(v.clips.length>=2);
  for(const [bv,name,t] of v.clips){
   assert.match(bv,/^BV[0-9a-zA-Z]{10}$/);
   assert.ok(name&&Number.isInteger(t)&&t>=0)
  }
 }
});
test('town pauses the pinned whale idle clock and resumes without changing its working companion',()=>{
 const {body,group,root,dock,state,ctx}=setup({whale:true});
 dock.sync(state,true);
 const fish=group.children[0],portal=new Element();
 portal.id='townPortal';body.append(portal);
 for(let n=0;n<15;n++)ctx.pulse();
 assert.ok(!fish.classList.has('fidget'));
 assert.equal(root.members[0].dataset.mood,'working');
 body.replaceChildren();
 for(let n=0;n<12;n++)ctx.pulse();
 assert.ok(!fish.classList.has('fidget'));
 ctx.pulse();
 assert.ok(fish.classList.has('fidget'));
 assert.equal(root.members[0].dataset.mood,'working');
});
