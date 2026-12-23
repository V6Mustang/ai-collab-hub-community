'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');

function preview(disk=true){
 const events={},timers=new Map(),nodes=new Map(),writes=[],requests=[],copies=[];
 let uid=0;
 const element=id=>({
  id,style:{},attrs:{},dataset:{},parentElement:{dataset:{}},children:[],handlers:{},
  append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},
  setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},
  addEventListener(k,v){this.handlers[k]=v},focus(){document.activeElement=this},select(){this.selected=true},
  click(){assert.ok(!this.hidden,this.id+' is hidden');return this.handlers.click()},
  scrollHeight:32,checked:false
 });
 for(const [,id] of read('第一次使用.html').matchAll(/\sid="([^"]+)"/g)){
  assert.ok(!nodes.has(id),'duplicate id '+id);nodes.set(id,element(id));
 }
 function $(id){assert.ok(nodes.has(id),'missing #'+id);return nodes.get(id)}
 const document={createElement:()=>element(''),createTextNode:t=>t,getElementById:$};
 const location={hash:'#demo',protocol:disk?'file:':'http:',origin:'http://localhost'};
 const browser={
  document,location,window:{addEventListener(k,v){events[k]=v}},
  navigator:{clipboard:{writeText:async t=>{copies.push(t)}}},
  localStorage:{setItem:(k,v)=>writes.push([k,v])},
  fetch:async(url,opts)=>{requests.push([url,opts.method||'GET']);return {ok:true,json:async()=>({})}},
  AbortSignal,setTimeout(fn){timers.set(++uid,fn);return uid},clearTimeout(id){timers.delete(id)}
 };
 vm.createContext(browser);
 for(const name of ['pet-parts.js','pet-art.js','welcome.js'])vm.runInContext(read(name),browser,{filename:name});
 function tick(){assert.equal(timers.size,1);const [n,fn]=timers.entries().next().value;timers.delete(n);fn()}
 return {$,timers,requests,writes,copies,tick,go(hash){location.hash=hash;events.hashchange()},browser};
}

test('Offline welcome: three complete sprites, paced proposals, pause, resume and no IO',()=>{
 const {$,tick,timers,writes,requests,go}=preview();
 assert.equal($('demoPane').hidden,false);
 assert.equal($('setupPane').hidden,true);
 for(let i=0;i<3;i++){
  const files=Array.from($('figure'+i).innerHTML.matchAll(/href="([^"]+\.png)"/g),m=>m[1]);
  assert.ok(files.length>0);
  for(const file of files){assert.match(file,/^avatars\/[a-z-]+\.png$/);assert.ok(fs.existsSync(path.join(__dirname,file)),file)}
 }
 $('tryDemo').click();tick();$('pauseDemo').click();
 assert.equal(timers.size,0);assert.match($('sampleHint').textContent,/已暂停.*1 \/ 3/);
 $('pauseDemo').click();tick();tick();
 assert.equal(timers.size,0);assert.equal($('phase1').attrs['aria-current'],'step');
 for(let i=0;i<3;i++)assert.equal($('sample'+i).attrs['data-ready'],'true');
 go('#connect');assert.equal($('setupPane').hidden,false);assert.match($('prompt').value,/connect\.cjs --check/);
 go('#demo');$('shortPlan').click();assert.equal($('demoTeam').hidden,true);
 assert.deepEqual([requests,writes],[[],[]]);
});

test('All branches have consistent times, budgets, clipboard output and replay',async()=>{
 const {$,timers,copies,requests,writes}=preview(false);
 for(const [kind,time,title] of [['original',45,'45 分钟读书会'],['quiet',45,'匿名书摘'],['short',20,'快闪读书会']]){
  $('tryDemo').click();$('skipDemo').click();assert.equal(timers.size,0);
  $(kind+'Plan').click();
  assert.equal($('sampleResult').hidden,false);
  assert.equal($('planSteps').children.reduce((t,li)=>t+parseInt(li.children[0].textContent,10),0),time);
  await $('copyPlan').click();const text=copies.at(-1);
  assert.ok(text.startsWith(title));assert.match(text,/80 元.*余 20 元/);
  assert.equal(text.split('\n').length,6);
  $('redoDemo').click();assert.equal($('sampleResult').hidden,true);assert.equal($('tryDemo').hidden,false);
 }
 assert.deepEqual(requests,[]);assert.deepEqual(writes,[['ai-hub:intro:1','read']]);
});

test('Setup pauses simulation, only reads onboarding once, failed clipboard leaves selectable text',async()=>{
 const {$,go,timers,requests,browser}=preview(false);
 $('tryDemo').click();go('#connect');assert.equal(timers.size,0);
 go('#demo');assert.equal($('pauseDemo').textContent,'继续');
 $('skipDemo').click();$('quietPlan').click();
 browser.navigator.clipboard=undefined;await $('copyPlan').click();
 assert.equal($('fallbackPlan').selected,true);assert.match($('fallbackPlan').value,/匿名书摘/);
 go('#connect');go('#demo');assert.deepEqual(requests,[['/api/onboarding','GET']]);
 $('redoDemo').click();assert.equal($('fallbackPlan').hidden,true);
});
