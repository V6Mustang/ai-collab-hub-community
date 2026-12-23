'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const han=/\p{Script=Han}/u;

test('English shortcut redirects locally and keeps only guide sections',()=>{
 const start=read('Start Here.html');
 assert.match(start,/<html lang="en" data-start-here>/);
 assert.match(start,/<script src="entry.js"><\/script>/);
 assert.doesNotMatch(start,/\b(?:src|href)="(?:https?:|\/\/)/);
 for(const [local,shortcut,en,hash,target] of [
  [true,true,false,'','./第一次使用.html?lang=en'],
  [true,false,true,'#demo','./第一次使用.html?lang=en#demo'],
  [true,false,false,'','./第一次使用.html'],
  [false,true,false,'#members','./welcome.html?lang=en#members'],
  [false,true,false,'#other','./welcome.html?lang=en'],
  [false,false,true,'#new',undefined]
 ]){
  let actual;
  vm.runInNewContext(read('entry.js'),{
   location:{protocol:local?'file:':'http:',hash,replace:url=>actual=url},
   document:{documentElement:{hasAttribute:key=>key==='data-start-here'&&shortcut}},
   window:{HubLocale:{en}}
  });
  assert.equal(actual,target);
 }
});

// Use only built-in modules. The minimal static DOM reads the translations from
// the shipped HTML and never touches the local dashboard, browser or clipboard.
function guide({local=true,en=true}={}){
 const events={},nodes=new Map(),all=[],network=[],copies=[],switches=[];
 const location={protocol:local?'file:':'http:',origin:'http://localhost',hash:'#demo'};
 function element(){
  return {dataset:{},style:{},attrs:{},handlers:{},children:[],checked:false,scrollHeight:100,
   setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},
   addEventListener(k,fn){this.handlers[k]=fn},click(){assert.ok(!this.hidden);return this.handlers.click()},
   append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},
   focus(){document.activeElement=this},select(){this.selected=true}
  };
 }
 const html=read('第一次使用.html');
 assert.match(html,/src="locale.js"[\s\S]*src="welcome.js"/);
 for(const [,tag] of html.matchAll(/<([a-z][^>]*)>/gi)){
  const el=element();all.push(el);
  el.hidden=/\shidden\b/.test(tag);
  for(const [,key,val] of tag.matchAll(/\s([a-z-]+)="([^"]*)"/g)){
   if(key==='id'){nodes.set(val,el);el.id=val}
   if(key.startsWith('data-'))el.dataset[key.slice(5).replace(/-([a-z])/g,(_,s)=>s.toUpperCase())]=val;
   el.attrs[key]=val;
  }
 }
 const $=id=>{assert.ok(nodes.has(id),'missing id '+id);return nodes.get(id)};
 const document={documentElement:{lang:'zh-CN'},getElementById:$,createElement:element,createTextNode:t=>t,
  querySelectorAll:key=>all.filter(e=>Object.hasOwn(e.attrs,key.slice(1,-1)))};
 const window={HubLocale:{en,url:href=>href.replace('/#','/?lang='+(en?'en':'zh')+'#'),switchTo:lang=>switches.push([lang,location.hash])},
  addEventListener(name,fn){events[name]=fn}};
 const ctx=vm.createContext({document,window,location,navigator:{clipboard:{writeText:async text=>{copies.push(text)}}},
  AbortSignal,fetch:async(url,options)=>{network.push([url,options.method||'GET']);return {ok:true,json:async()=>({codex:{online:true}})}},
  setTimeout(){return 1},clearTimeout(){},matchMedia:()=>({matches:true})
 });
 for(const name of ['pet-parts.js','pet-art.js','welcome.js'])vm.runInContext(read(name),ctx,{filename:name});
 return {document,$,all,network,copies,switches,go(hash){location.hash=hash;events.hashchange()}};
}

test('English demo works without a service, with all three plans and localized links',async()=>{
 const {$,document,all,network,copies,switches}=guide();
 assert.equal(document.documentElement.lang,'en');
 assert.equal($('guideLang').textContent,'中文');
 assert.equal($('work').href,'http://127.0.0.1:48733/?lang=en#new');
 assert.equal($('roles').href,'http://127.0.0.1:48733/?lang=en#personas');
 assert.match($('sampleName').textContent,/book club/i);
 for(const el of all){
  if(el.dataset.content)assert.equal(el.hidden,el.dataset.content==='zh');
  if(el.dataset.en)assert.equal(el.textContent,el.dataset.en);
  if(el.attrs['aria-label'])assert.doesNotMatch(el.attrs['aria-label'],han);
 }
 for(const [option,minutes] of [['originalPlan',45],['quietPlan',45],['shortPlan',20]]){
  $('tryDemo').click();$('pauseDemo').click();assert.equal($('pauseDemo').textContent,'Resume');
  $('skipDemo').click();
  for(let n=0;n<3;n++)assert.doesNotMatch($('proposal'+n).textContent,han);
  $(option).click();await $('copyPlan').click();
  const plan=copies.at(-1);
  assert.doesNotMatch(plan,han);assert.match(plan,/¥80.+¥20 left/);
  assert.equal($('planSteps').children.reduce((n,li)=>n+parseInt(li.children[0].textContent,10),0),minutes);
  $('redoDemo').click();
 }
 $('guideLang').click();
 assert.deepEqual(switches,[['zh','#demo']]);
 assert.deepEqual(network,[]);
});

test('All eight client prompts and guide tips work offline in English with confirmation gates',async()=>{
 const {$,go,network,copies,switches}=guide();
 go('#members');assert.equal($('members').open,true);assert.equal($('setupPane').hidden,false);
 assert.equal($('clients').children.length,8);
 for(const [i,button] of $('clients').children.entries()){
  button.click();assert.equal($('extra').hidden,i>1);
  for(const id of ['clientName','how','kind','speech','copyNote'])assert.doesNotMatch($(id).textContent,han);
  const prompt=$('prompt').value;
  assert.doesNotMatch(prompt,han);assert.match(prompt,/AGENTS\.en\.md/);
  assert.match(prompt,/node connect\.cjs --check/);assert.match(prompt,/ok is true and online is false/);
  assert.match(prompt,/Do not read chats, send tasks, stop services or change permissions/);
  assert.doesNotMatch(prompt,/installer\.cjs|install-skill\.cjs/);
  if(i<2){
   $('opt').checked=true;$('opt').handlers.change();
   assert.match($('prompt').value,i===0?/I confirm the installation/:/my confirmation before running node connector\/installer.cjs init/);
  }
  await $('copy').click();assert.equal(copies.at(-1),$('prompt').value);assert.doesNotMatch(copies.at(-1),han);
  $('dragon').click();assert.doesNotMatch($('speech').textContent,han);
 }
 $('guideLang').click();
 assert.deepEqual(switches,[['zh','#members']]);assert.deepEqual(network,[]);
});

test('The local web guide only checks member flags when opening setup',async()=>{
 const {$,go,network}=guide({local:false});
 assert.deepEqual(network,[]);go('#connect');
 await new Promise(resolve=>setImmediate(resolve));
 assert.match($('result').textContent,/Codex online.*Claude offline.*Gemini offline/);
 go('#demo');go('#connect');assert.deepEqual(network,[['/api/onboarding','GET']]);
 const zh=guide({en:false});zh.go('#connect');
 assert.equal(zh.$('guideLang').textContent,'English');
 zh.$('guideLang').click();assert.deepEqual(zh.switches,[['en','#connect']]);
 assert.match(zh.$('prompt').value,/接入 AI 协作中心/);
});
