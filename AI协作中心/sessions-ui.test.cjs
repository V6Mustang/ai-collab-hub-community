'use strict';
// Local synthetic snapshots only. No server, browser, account, or provider.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const source=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const id='r-123456789abcdef0',one='s-1111111111111111',two='s-2222222222222222';
const fixtureRun=(extra={})=>({id,mode:'ask',topic:'topic',lead:'codex',status:'done',budget:2,calls:2,planned:2,stage:'ask',
 createdAt:'2026-10-02',members:[{label:'Gemini A',agent:'gemini',session:one,role:''},{label:'Gemini B',agent:'gemini',session:two,role:''}],
 messages:[],notes:[],...extra});
function setup(en=false){
 let route='sessions',detail=fixtureRun();
 const fields=new Map(),events={},sent=[],reads=[],confirmations=[],dialogs=[],toasts=[];
 const snapshot={adapters:[{agent:'codex',name:'Codex',online:true,max:3},{agent:'gemini',name:'Gemini',online:true,max:6}],busy:false,runs:[detail],
  sessions:detail.members.map(m=>({id:m.session,agent:m.agent,label:m.label,status:'ready',updatedAt:'2026-10-02',lastRun:id,turns:1}))};
 const requests={post:async body=>fixtureRun({...body,id,notes:[],messages:[],inputs:body.fileIds?.map(k=>state.files.find(x=>x.id===k)),members:body.members.map((m,i)=>({...m,label:'Gemini '+'ABCDEF'[i],session:m.session||[one,two][i]}))}),lookup:()=>({found:false})};
 const api=async (name,body)=>{
  if(body){assert.equal(name,'sessions');sent.push(body);return requests.post(body)}
  reads.push(name);
  if(name==='sessions')return structuredClone(snapshot);
  if(name==='sessions/'+id)return structuredClone(detail);
  if(name.startsWith('sessions/request/'))return requests.lookup();
  throw Error('Unexpected request '+name)
 };
 function node(id=''){
  return {id,children:[],dataset:{},value:'',textContent:'',raw:'',set innerHTML(html){
   this.raw=html;
   if(this.id==='page')fields.clear();
   for(const [full,tag,k] of html.matchAll(/<([a-zA-Z0-9]+)\b[^>]*?\sid="([^"]+)"[^>]*>/g)){
    const el=node(k);el.tagName=tag;fields.set(k,el);
    el.value=full.match(/\bvalue="([^"]*)"/)?.[1]||'';
    if(k==='sxRun')el.dataset.run=route
   }
  },get innerHTML(){return this.raw},querySelectorAll(){return []},querySelector(){return null},
  append(el){this.children.push(el)},replaceChildren(){this.children=[];fields.delete('sxEditor')},
  setAttribute(k,v){this[k]=v},focus(){},contains(){return false},close(){}}
 }
 const pageNode=node('page'),modal=node('modal');
 const $=k=>k==='page'?pageNode:k==='modal'?modal:fields.get(k);
 const doc={querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,createElement:()=>node()};
 const state={project:{id:'home',members:['codex','gemini','claude']},agents:{},allTasks:[{id:'existing',jobs:[]}],memory:false,files:[],rulesEnabled:true};
 const ctx={document:doc,window:{},connected:true,working:false,state,api,$,crypto,HubLocale:{en},ids:['codex','gemini','claude'],basePath:'/api/p/home/',size:n=>n+' B',
  names:{gemini:'Gemini',codex:'Codex',claude:'Claude'},draft:{topic:'shared',agents:['claude','gemini'],split:true,instructions:{claude:'private',gemini:'selected'},fileIds:['secret.png'],relayIds:['raw'],requireFull:true},
  phase:{done:'done',paused:'paused'},esc:s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
  go:k=>route=k,page:()=>route,clock:s=>s,systemText:s=>s,person:a=>'['+a+']',icon:k=>'['+k+']',btn:()=>'',badge:k=>k,nav(){},setTimeout(){},clearTimeout(){},
  confirm:()=>true,toast:m=>toasts.push(m),confirmBox:(title,msg,label,fn)=>confirmations.push({title,msg,fn}),showDialog:(title,body)=>dialogs.push({title,body})};
 vm.runInNewContext(source('sessions-ui.js'),ctx);
 const ui=ctx.SessionsUI;
 const render=async k=>{route=k;ui.render(k,false);await ui.sync(k)};
 const click=(sx,key)=>events.click({target:{closest:()=>({dataset:{sx,key}})},preventDefault(){}});
 const input=(id,value)=>{const target=$(id);target.value=value;target.oninput({target})};
 const set=(name,n,value)=>events.change({target:{dataset:{[name]:n},value,checked:value}});
 const check=(id,checked=true)=>{const target=$(id);target.checked=checked;target.onchange({target})};
 return {ui,ctx,state,requests,render,click,set,input,check,$,reads,sent,snapshot,confirmations,toasts,dialogs,route:()=>route,view:r=>detail=r}
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
for(const en of [false,true]){
 test((en?'EN':'ZH')+' composer protects pasted drafts and checks reviewed budgets before confirmation',async()=>{
  const f=setup(en);await f.render('sessions');const {ui,$,click,input}=f;
  assert.match($('page').innerHTML,en?/Members &amp; sessions|Members & sessions/:/成员与会话/);
  assert.match($('sxMembers').innerHTML,/Gemini A/);
  assert.equal(ui.hasDraft(),false);
  const over='x'.repeat(24000)+'尾';input('sxTopic',over);
  assert.equal($('sxStart').disabled,true);assert.equal($('sxTopic').value,over);assert.equal(ui.hasDraft(),true);
  click('start');assert.equal(f.confirmations.length,0);
  input('sxTopic','topic');input('sxRole0','a'.repeat(321));assert.equal($('sxStart').disabled,true);
  input('sxRole0','review');click('mode','auto');$('sxReview').onchange({target:{checked:true}});
  assert.match($('sxEstimate').textContent,/8/);
  input('sxBudget','7');assert.equal($('sxStart').disabled,true);
  input('sxBudget','8');assert.equal($('sxStart').disabled,false);
  click('start');assert.equal(f.sent.length,0);
  input('sxTopic','edited');await f.confirmations.shift().fn();assert.equal(f.sent.length,0);
  $('sxMemory').onchange({target:{checked:true}});
  click('start');await f.confirmations.shift().fn();await wait();
  assert.equal(f.sent.length,1);assert.equal(f.sent[0].budget,8);assert.equal(f.sent[0].withMemory,true);
  assert.equal(f.sent[0].review,true);assert.equal(f.sent[0].policy,'fresh');
  assert.equal(f.sent[0].members[0].role,'review');assert.equal(f.route(),id)
 });
}
test('supported members and visible text only, no attachments, history, or permissions',async()=>{
 const f=setup();await f.render('sessions');
 f.click('enter','ask');assert.equal(f.$('sxTopic').value,'shared');
 assert.match(f.$('sxMain').innerHTML,/Claude/);
 f.click('start');await f.confirmations.shift().fn();
 const body=f.sent[0];assert.equal(body.members.length,2);assert.equal(body.members[0].role,'selected');
 assert.doesNotMatch(JSON.stringify(body),/fileIds|private|secret|withMemory|requireFull|relayIds|session|claude/);
 assert.equal(f.ctx.draft.instructions.claude,'private')
});
test('review minimum, duplicate and expired sessions, and adapter limits prevent dispatch',async()=>{
 const f=setup();await f.render('sessions');const {click,set,input,$}=f;
 input('sxTopic','verify');click('mode','review');click('remove','1');assert.equal($('sxStart').disabled,true);
 click('add','gemini');assert.equal($('sxStart').disabled,false);
 set('sxFollow',0,true);assert.equal($('sxStart').disabled,true);
 set('sxOrigin',0,one);set('sxOrigin',1,one);assert.equal($('sxStart').disabled,true);
 set('sxOrigin',1,two);assert.equal($('sxStart').disabled,false);
 f.snapshot.sessions[1].status='expired';await f.ui.sync();assert.equal($('sxStart').disabled,true);
 set('sxFollow',1,false);click('add','codex');click('add','codex');click('add','codex');click('add','codex');
 assert.equal($('sxTeamCount').textContent,'5 / 6');
 click('add','gemini');click('add','gemini');assert.equal($('sxTeamCount').textContent,'6 / 6');
 assert.equal($('sxBudget').placeholder,'19');
 click('start');assert.equal(f.sent.length,0)
});
test('lost receipt looks up its UUID and never repeats the POST, even after manual lookup',async()=>{
 const f=setup();await f.render('sessions');f.input('sxTopic','topic');
 f.requests.post=async()=>{throw Error('Network interrupted')};
 f.click('start');await f.confirmations.shift().fn();await wait();
 const key='sessions/request/'+f.sent[0].nonce;
 assert.ok(f.reads.includes(key));assert.equal(f.sent.length,1);
 assert.equal(f.$('sxStart').disabled,true);assert.equal(f.$('sxTopic').value,'topic');
 f.click('start');assert.equal(f.confirmations.length,0);
 f.requests.lookup=()=>fixtureRun({topic:'wrong'});
 f.click('lookup');await wait();assert.equal(f.$('sxStart').disabled,true);
 f.requests.lookup=()=>fixtureRun();
 f.click('lookup');await wait();
 assert.equal(f.route(),id);assert.equal(f.sent.length,1);assert.equal(f.reads.filter(k=>k===key).length,3)
});
test('board, pets, alerts, timeout and detail stay project-local and escape user text',async()=>{
 const f=setup(true);
 const bad='<svg onload="bad()">',r=fixtureRun({status:'running',topic:bad,stage:'waiting_quota',retryAt:'12:30',
  messages:[{status:'done',stage:'ask',member:'Gemini A',session:one,question:bad,answer:bad}]});
 f.snapshot.runs=[r];f.view(r);await f.render(id);
 const row=f.ui.rows()[0];assert.equal(f.ui.count('gemini'),2);assert.doesNotMatch(f.ui.boardRow(row),/<svg/);
 assert.equal(f.ui.merge([{createdAt:'2026-10-01'}])[0].id,id);
 assert.equal(f.ui.petState(f.state).allTasks.at(-1).jobs.length,2);assert.equal(f.state.allTasks.length,1);
 assert.match(f.$('sxSummary').innerHTML,/ten-minute window/);assert.match(f.$('sxSummary').innerHTML,/12:30/);
 assert.doesNotMatch(f.$('sxMessages').children[0].innerHTML,/<svg/);
 r.status='error';r.error=bad;await f.ui.sync();await wait();
 assert.equal(f.dialogs.length,1);assert.doesNotMatch(f.dialogs[0].body,/<svg/);assert.match(f.dialogs[0].body,/Received/);
 await f.ui.sync();assert.equal(f.dialogs.length,1);assert.equal(f.sent.length,0)
});
test('group continuation checks the source run and sends only when confirmed',async()=>{
 const f=setup();await f.render(id);f.click('reuse',id);assert.equal(f.route(),'sessions');await f.render('sessions');
 assert.equal(f.$('sxTopic').value,'');f.input('sxTopic','follow');
 f.click('start');assert.equal(f.sent.length,0);await f.confirmations.shift().fn();
 assert.equal(f.sent[0].from,id);assert.equal(f.sent[0].policy,'continue');assert.equal(f.sent[0].members[1].session,two);
 const g=setup();g.snapshot.sessions[0].lastRun='r-2222222222222222';await g.render(id);g.click('reuse',id);assert.equal(g.route(),id)
});
test('pause, resume, intervene, stop, archive and notes limits only act on the viewed record',async()=>{
 const f=setup(),r=fixtureRun({status:'running',mode:'chat',calls:1});
 f.view(r);f.snapshot.runs=[r];f.requests.post=async body=>{
  if(body.action==='archive')return {ok:true};
  if(body.action==='intervene')r.notes.push(body.note);
  if(body.action==='pause')r.status='paused';
  if(body.action==='resume')r.status='running';
  if(body.action==='stop')r.status='stopped';
  return structuredClone(r)
 };
 await f.render(id);
 f.click('pause','r-2222222222222222');assert.equal(f.sent.length,0);
 f.click('pause',id);await wait();
 f.input('sxNote','x'.repeat(1201));assert.equal(f.$('sxAddNote').disabled,true);
 f.input('sxNote','focus');f.click('intervene');await wait();
 assert.equal(f.sent.at(-1).note,'focus');assert.equal(f.$('sxNote').value,'');
 f.click('resume',id);await wait();f.click('stop',id);await wait();
 await f.render('sessions');f.click('archive',one);await wait();
 assert.deepEqual(f.sent.map(b=>b.action),['pause','intervene','resume','stop','archive'])
});
test('entry points and legacy navigation are wired into the same workbench',()=>{
 const index=source('index.html'),panel=source('panel.js');
 assert.ok(index.indexOf('/sessions-ui.js')<index.indexOf('/panel.js'));assert.match(index,/href="#sessions"/);
 assert.match(source('twins-ui.js'),/href="#sessions"/);assert.doesNotMatch(source('twins-ui.js'),/insertAdjacentHTML/);
 assert.match(source('sessions-ui.js'),/href="#twins"/);assert.match(panel,/entry\('review'\)/);
 assert.match(source('workbench.js'),/SessionsUI\?\.hasDraft/);
 assert.match(source('sessions-ui.css'),/@media \(max-width:680px\)/)
});
test('opted-in memory preview stays inert and changing context invalidates an old confirmation',async()=>{
 const f=setup();f.state.memory='<img src=x>';
 await f.render('sessions');f.click('memory');
 assert.match(f.dialogs[0].body,/&lt;img/);assert.doesNotMatch(f.dialogs[0].body,/<img/);
 f.input('sxTopic','task');f.$('sxMemory').onchange({target:{checked:true}});f.click('start');
 f.state.memory='updated';await f.confirmations.shift().fn();
 assert.equal(f.sent.length,0);assert.equal(f.$('sxTopic').value,'task')
});
test('a stale session or missing lead blocks the draft without switching recipients',async()=>{
 const f=setup();await f.render('sessions');f.click('follow',one);f.input('sxTopic','private');
 f.click('start');f.snapshot.sessions[0].lastRun='r-0000000000000001';await f.ui.sync();
 await f.confirmations.shift().fn();assert.equal(f.sent.length,0);assert.equal(f.$('sxStart').disabled,true);
 f.set('sxFollow',0,false);assert.equal(f.$('sxStart').disabled,false);
 f.state.project.members=['gemini'];await f.ui.sync();
 assert.equal(f.$('sxStart').disabled,true);assert.match(f.$('sxReason').textContent,/Codex/);
 assert.equal(f.$('sxTopic').value,'private')
});
test('a note that can no longer reach the final batch stays available until cleared',async()=>{
 const f=setup(),r=fixtureRun({status:'running',mode:'chat',calls:1});
 f.view(r);f.snapshot.runs=[r];await f.render(id);f.input('sxNote','later');
 r.calls=2;await f.ui.sync();
 assert.equal(f.$('sxNote').value,'later');assert.equal(f.$('sxAddNote').disabled,true);
 f.click('clear-note');assert.equal(f.$('sxNote').value,'');assert.equal(f.ui.hasDraft(),false);assert.equal(f.sent.length,0)
});

test('Gemini-only projects can select their own chair without triggering a Codex call',async()=>{
 const f=setup();f.state.project.members=['gemini'];await f.render('sessions');
 f.input('sxTopic','one topic');f.click('start');await f.confirmations[0].fn();
 assert.equal(f.sent[0].lead,'gemini');assert(f.sent[0].members.every(m=>m.agent==='gemini'))
});

const attachment=(i,kind='text')=>({id:'f-'+i.toString(16).padStart(16,'0'),kind,size:2048,
 name:'item-'+i+(kind==='image'?'.png':'.md'),sha256:'b'.repeat(64),owner:'user'});
const doc=attachment(1),pic=attachment(2,'image');
const interrupted=(extra={})=>fixtureRun({version:8,status:'error',confirmed:2,received:1,uncertain:1,recoverable:true,needsHandoff:true,
 minimumBudget:3,missing:[{stage:'ask',member:'Gemini B',status:'error'}],
 messages:[{stage:'ask',member:'Gemini A',session:one,status:'done',answer:'ok'},
  {stage:'ask',member:'Gemini B',session:two,status:'error',error:'timeout'}],...extra});
const mountRun=async(f,r)=>{
 f.snapshot.runs=[r];f.view(r);f.requests.post=async body=>{assert.equal(body.action,'recheck');return structuredClone(r)};
 await f.render(id)
};
for(const en of [false,true]){
 test((en?'EN':'ZH')+' all modes confirm originals, file collection and the exact handoff scope',async()=>{
  for(const mode of ['ask','chat','auto','review']){
   const f=setup(en);f.state.files=[doc,pic,attachment(9,'document')];await f.render('sessions');
   const {click,check,$}=f;
   click('mode',mode);click('pick',pic.id);click('pick',doc.id);click('pick',pic.id);click('pick',attachment(9,'document').id);
   assert.equal($('sxFilesCount').textContent,'2 / 6');assert.equal(f.ui.hasDraft(),true);
   f.input('sxTopic','test');check('sxDeliver');
   if(mode==='ask')assert.equal($('sxHandoff').disabled,true);else check('sxHandoff');
   click('start');assert.equal(f.sent.length,0);
   const approval=f.confirmations.shift();
   assert.ok(approval.msg.includes(pic.name)&&approval.msg.includes(doc.name));
   if(mode==='ask')assert.match(approval.msg,en?/No peer file/:/不转交同伴/);
   if(mode==='chat')assert.match(approval.msg,en?/all later speakers/:/之后发言/);
   if(mode==='auto')assert.match(approval.msg,en?/coordinator Gemini A/:/汇总人 Gemini A/);
   if(mode==='review')assert.match(approval.msg,/Gemini A → Gemini B/);
   await approval.fn();await wait();
   assert.equal(f.sent.length,1);assert.equal(f.route(),id);
   const b=f.sent[0];
   assert.deepEqual([...b.fileIds],[pic.id,doc.id]);assert.equal(b.imageMode,'original');
   assert.equal(b.deliver,true);assert.equal(!!b.handoff,mode!=='ask');
   assert.doesNotMatch(JSON.stringify(b),/sha256|item-1|item-2|relayIds|nativeImage|requireFull/)
  }
 });
 test((en?'EN':'ZH')+' text verification and native generation enforce mode, rules and provider boundaries',async()=>{
  const f=setup(en);f.state.files=[doc,pic];await f.render('sessions');
  const {click,check,$}=f;f.input('sxTopic','brief');check('sxFull');
  assert.equal($('sxStart').disabled,true);click('pick',doc.id);assert.equal($('sxStart').disabled,false);
  click('pick',pic.id);assert.equal($('sxStart').disabled,true);
  click('unpick',pic.id);click('add','codex');assert.equal($('sxStart').disabled,true);
  click('remove','2');click('mode','chat');check('sxHandoff');click('remove','1');assert.equal($('sxStart').disabled,true);
  click('add','gemini');click('mode','ask');assert.equal($('sxStart').disabled,true);
  check('sxHandoff',false);check('sxNative');assert.equal($('sxDeliver').disabled,true);
  f.state.rulesEnabled=false;await f.ui.sync();assert.equal($('sxStart').disabled,true);assert.equal($('sxRules').hidden,false);
  f.state.rulesEnabled=true;await f.ui.sync();click('start');
  assert.match(f.confirmations[0].msg,en?/Image charges/:/生图额度/);
  await f.confirmations.shift().fn();assert.equal(f.sent.length,1);
  assert.equal(f.sent[0].requireFull,true);assert.equal(f.sent[0].nativeImage,true);
  assert.equal(f.sent[0].deliver,true);assert.ok(!f.sent[0].imageMode&&!f.sent[0].handoff)
 });
}
test('changed or removed files invalidate approvals, escape names, limit selection and never change another draft',async()=>{
 const f=setup();f.state.files=Array.from({length:7},(_,i)=>attachment(i));
 f.state.files[0].name='<img src=x>.md';
 await f.render('sessions');f.input('sxTopic','test');f.input('sxFindFile','item-5');
 assert.match(f.$('sxFileList').innerHTML,/item-5/);assert.doesNotMatch(f.$('sxFileList').innerHTML,/item-6/);
 f.input('sxFindFile','');
 for(const item of f.state.files)f.click('pick',item.id);
 assert.equal(f.$('sxFilesCount').textContent,'6 / 6');
 assert.doesNotMatch(f.$('sxSelected').innerHTML,/<img/);
 f.click('start');f.state.files[0].sha256='a'.repeat(64);await f.confirmations.shift().fn();assert.equal(f.sent.length,0);
 await f.ui.sync();assert.equal(f.$('sxStart').disabled,true);
 f.click('unpick',f.state.files[0].id);f.click('start');f.state.files.splice(1,1);
 await f.confirmations.shift().fn();assert.equal(f.sent.length,0);
 assert.deepEqual(f.ctx.draft.fileIds,['secret.png'])
});
test('an attachment receipt for a different source keeps the draft locked, without repeating the dispatch',async()=>{
 const f=setup();f.state.files=[doc,pic];await f.render('sessions');f.input('sxTopic','topic');f.click('pick',doc.id);
 f.requests.post=async()=>fixtureRun({inputs:[attachment(4)]});
 f.click('start');await f.confirmations.shift().fn();await wait();
 assert.equal(f.sent.length,1);assert.equal(f.$('sxStart').disabled,true);
 assert.match(f.$('sxSelected').innerHTML,/item-1/);
 assert.ok(f.reads.includes('sessions/request/'+f.sent[0].nonce));assert.equal(f.dialogs.length,1)
});
test('receipts show counts, verified pages, original step identity and scoped file links, with unchanged detail reads skipped',async()=>{
 const f=setup(true),previous='s-3333333333333333',r=interrupted({inputs:[doc],requireFull:true,deliver:true});
 r.members[0].previousSessions=[previous];Object.assign(r.messages[0],{session:previous,tool:'<b>unsafe</b>',outputs:[pic],evidence:{verified:true,pages:7}});
 f.state.files=[doc,pic];await mountRun(f,r);
 const card=()=>f.$('sxMessages').children[0].innerHTML;
 assert.match(card(),/7 pages/);assert.match(card(),/Full text delivery verified/);assert.doesNotMatch(card(),/<b>unsafe/);
 assert.ok(card().includes(previous)&&card().includes('data-do="preview"')&&card().includes('/api/p/home/files/'+pic.id+'/view'));
 assert.match(card(),/download="item-2.png"/);
 for(const field of ['Planned','Attempts / limit','Confirmed sent','Successful receipts','Unconfirmed, may cost credits','item-1.md'])
  assert.ok(f.$('sxSummary').innerHTML.includes(field));
 const count=()=>f.reads.filter(k=>k==='sessions/'+id).length;
 await f.ui.sync();await f.ui.sync();assert.equal(count(),1);
 f.state.files=[doc];await f.ui.sync();assert.equal(count(),1);assert.doesNotMatch(card(),/download=/);
 r.version++;await f.ui.sync();assert.equal(count(),2);
 r.needsHandoff=false;await f.ui.sync();assert.equal(count(),3);
 f.click('refresh');await wait();assert.equal(count(),4);assert.equal(f.sent.length,0)
});
test('recovery requires a fresh receipt, explicit budget and approval for replacing expired sessions',async()=>{
 const f=setup(),r=interrupted({status:'stopped'});await mountRun(f,r);
 f.click('recover',id);assert.equal(f.sent.length,0);assert.equal(f.confirmations.length,0);
 f.click('recheck',id);await wait();
 assert.deepEqual({...f.sent[0]},{action:'recheck',id});assert.equal(f.$('sxNewBudget').value,'2');
 f.click('recover',id);assert.equal(f.confirmations.length,0);
 f.input('sxNewBudget','3');f.click('recover',id);assert.equal(f.confirmations.length,0);
 f.check('sxTransferHistory');f.click('recover',id);assert.equal(f.sent.length,1);
 assert.match(f.confirmations[0].msg,/2 → 3/);assert.match(f.confirmations[0].msg,/Gemini B/);
 f.input('sxNewBudget','4');await f.confirmations.shift().fn();assert.equal(f.sent.length,1);
 f.click('recover',id);r.version++;await f.ui.sync();await f.confirmations.shift().fn();assert.equal(f.sent.length,1);
 f.click('recheck',id);await wait();f.input('sxNewBudget','3');f.check('sxTransferHistory');f.click('recover',id);
 f.requests.post=async()=>{r.version++;r.budget=3;r.status='running';r.recoverable=false;return structuredClone(r)};
 await f.confirmations.shift().fn();await wait();
 assert.equal(f.sent.length,3);
 const {nonce,...posted}=f.sent[2];assert.match(nonce,/^[0-9a-f-]{36}$/);
 assert.deepEqual(posted,{action:'recover',id,version:9,budget:3,confirmed:true,handoff:true});
 assert.equal(f.$('sxRestart').hidden,true)
});
test('lost recovery responses use only the operation nonce and never grant handoff or add credits implicitly',async()=>{
 const f=setup(true),r=interrupted({budget:4,needsHandoff:false});await mountRun(f,r);
 f.click('recheck',id);await wait();f.click('recover',id);
 f.requests.post=async()=>{throw Error('timeout')};
 await f.confirmations.shift().fn();await wait();
 assert.equal(f.sent.length,2);
 const b=f.sent[1];assert.equal(b.action,'recover');assert.ok(!b.handoff&&!b.budget);
 const key='sessions/request/'+b.nonce;
 assert.ok(f.reads.includes(key));assert.equal(f.dialogs.length,1);
 f.click('recover',id);assert.equal(f.confirmations.length,0);
 f.requests.lookup=()=>structuredClone(r);f.click('lookup');await wait();assert.equal(f.ui.hasDraft(),true);
 r.version++;r.status='running';f.click('lookup');await wait();
 assert.equal(f.reads.filter(k=>k===key).length,3);assert.equal(f.sent.length,2);
 assert.equal(f.ui.hasDraft(),false)
});
test('a late receipt can finish the original run during recheck without retrying or opening a new group',async()=>{
 const f=setup(),r=interrupted();await mountRun(f,r);
 f.requests.post=async()=>{Object.assign(r,{status:'done',version:9,recoverable:false,uncertain:0,received:2,missing:[]});
  Object.assign(r.messages[1],{status:'done',answer:'late reply'});return structuredClone(r)};
 f.click('recheck',id);await wait();
 assert.equal(f.$('sxRestart').hidden,true);assert.match(f.$('sxMessages').children[1].innerHTML,/late reply/);
 f.click('recover',id);assert.equal(f.sent.length,1);assert.equal(f.confirmations.length,0)
});
test('a failing sibling notifies while peers work and does not alert twice when the batch settles',async()=>{
 const f=setup(true),r=interrupted({status:'running',recoverable:false,needsHandoff:false,received:0,uncertain:0,missing:[]});
 r.messages.forEach(m=>{m.status='sent';delete m.answer;delete m.error});
 await mountRun(f,r);
 Object.assign(r.messages[1],{status:'error',error:'timeout'});
 r.missing=[{member:'Gemini A',stage:'ask',status:'sent'},{member:'Gemini B',stage:'ask',status:'error'}];
 r.version++;r.uncertain=1;await f.ui.sync();await wait();
 assert.equal(f.dialogs.length,1);assert.match(f.dialogs[0].body,/Others may still be working/);
 assert.match(f.dialogs[0].body,/Gemini B/);assert.doesNotMatch(f.dialogs[0].body,/Gemini A/);
 let checks=0;f.ctx.window.ConnectionAlerts={check:()=>checks++};f.click('connections');assert.equal(checks,1);
 Object.assign(r.messages[0],{status:'done',answer:'arrived'});
 r.missing.shift();r.received=1;r.status='error';r.recoverable=true;r.version++;await f.ui.sync();await wait();
 assert.equal(f.dialogs.length,1);assert.match(f.$('sxSummary').innerHTML,/Gemini A/);assert.equal(f.sent.length,0)
});
test('step receipts distinguish authorized peer destinations from actual delivery',async()=>{
 const r=interrupted({mode:'review',review:true,handoff:true,deliver:true,planned:7,budget:7,minimumBudget:8});
 r.messages[0].stage='draft';r.messages[0].outputs=[doc];r.messages[1].stage='review';r.messages[1].target='Gemini A';
 r.messages[1].outputs=[pic];
 const f=setup(true);f.state.files=[doc,pic];await mountRun(f,r);
 const cards=f.$('sxMessages').children;
 assert.match(cards[0].innerHTML,/Authorized recipients · Gemini B/);
 assert.match(cards[1].innerHTML,/Authorized recipients · Gemini A/);
 assert.equal(f.sent.length,0)
});
test('a late final receipt during confirmed recovery keeps the old budget and reports success',async()=>{
 const f=setup(),r=interrupted({needsHandoff:false});await mountRun(f,r);
 f.click('recheck',id);await wait();f.input('sxNewBudget','3');f.click('recover',id);
 f.requests.post=async()=>{Object.assign(r,{status:'done',version:10,recoverable:false,uncertain:0,received:2,missing:[]});
  Object.assign(r.messages[1],{status:'done',answer:'late reply'});return structuredClone(r)};
 await f.confirmations.shift().fn();await wait();
 assert.equal(f.sent.length,2);assert.equal(f.sent[1].budget,3);assert.equal(f.dialogs.length,0);
 assert.equal(f.ui.hasDraft(),false);assert.equal(f.$('sxRestart').hidden,true);
 assert.match(f.$('sxSummary').innerHTML,/2 \/ 2/)
});
test('unknown backend diagnostics retain the exact reason, add English guidance and leave the answer untouched',async()=>{
 const f=setup(true),r=interrupted({error:'正文页签缺失 <img onload=x>'});
 r.messages[0].answer='正文页签缺失';await mountRun(f,r);
 assert.match(f.$('sxSummary').innerHTML,/Check the text files/);assert.match(f.$('sxSummary').innerHTML,/正文页签缺失 &lt;img/);
 const card=f.$('sxMessages').children[0].innerHTML;
 assert.match(card,/正文页签缺失/);assert.doesNotMatch(card,/Check the text files/);assert.equal(f.sent.length,0)
});

for(const en of [false,true]){
 test((en?'EN':'ZH')+' progress counts received steps, highlights only final files and keeps closed receipts available',async()=>{
  const f=setup(en),r=fixtureRun({mode:'auto',stage:'merge',version:4,confirmed:4,calls:4,budget:5,planned:3,received:3,uncertain:0,messages:[
   {stage:'plan',member:'Gemini A',session:one,status:'done',answer:'plan'},
   {stage:'draft',member:'Gemini B',session:two,status:'done',answer:'draft',outputs:[doc]},
   {stage:'merge',member:'Gemini A',session:one,status:'done',answer:'Result <script>bad()</script>\n【交件】\nitem-2.png',outputs:[pic]}
  ]});
  f.state.files=[doc,pic];await mountRun(f,r);
  const panel=()=>f.$('sxSummary').innerHTML;
  assert.match(panel(),/<progress [^>]*max="3" value="3"/);
  assert.ok(panel().includes(en?'Final result':'最终成果'));
  assert.match(panel(),/data-fold="calls"/);
  assert.match(panel(),/4 \/ 5/);assert.doesNotMatch(panel(),/sxUncertain|item-1.md|<script>/);
  assert.match(panel(),/Result &lt;script&gt;/);assert.match(panel(),/download="item-2.png"/);
  assert.ok(panel().indexOf('sxFeatured')<panel().indexOf('data-fold="brief"'));
  const rows=f.$('sxMessages').children;
  assert.match(rows[1].innerHTML,/\[gemini\]/);assert.match(rows[1].innerHTML,/download="item-1.md"/);
  assert.match(rows[2].innerHTML,/【交件】/);
  const reads=f.reads.length;
  f.click('filter','files');assert.deepEqual(rows.map(n=>n.hidden),[true,false,false]);
  assert.match(f.$('sxBrowse').innerHTML,/data-key="files" aria-pressed="true"/);
  let focus=0;rows[0].focus=()=>focus++;
  f.click('jump','plan');assert.deepEqual(rows.map(n=>n.hidden),[false,false,false]);assert.equal(focus,1);
  assert.equal(f.reads.length,reads);assert.equal(f.sent.length,0);
  f.state.files=[doc];await f.ui.sync();
  assert.doesNotMatch(panel(),/download=|\/view"/);assert.match(panel(),/sxUnavailable/);
  assert.doesNotMatch(rows[2].innerHTML,/download=/)
 })
}
test('a local issues filter survives refresh without hiding recovery, and clears when the missing reply arrives',async()=>{
 const f=setup(true),r=interrupted();r.messages[0].outputs=[doc];
 f.state.files=[doc];await mountRun(f,r);
 const rows=f.$('sxMessages').children,original=rows[0],summary=()=>f.$('sxSummary').innerHTML;
 assert.match(summary(),/class="sxUncertain"/);assert.match(summary(),/1 unconfirmed, may cost credits/);
 assert.match(summary(),/max="2" value="1"/);assert.doesNotMatch(summary(),/sxFeatured/);
 f.click('filter','errors');assert.deepEqual(rows.map(n=>n.hidden),[true,false]);
 await f.ui.sync();assert.equal(f.$('sxRestart').hidden,false);assert.equal(rows[0],original);assert.ok(original.hidden);
 Object.assign(r,{version:9,status:'done',received:2,uncertain:0,missing:[],needsHandoff:false,recoverable:false});
 Object.assign(r.messages[1],{status:'done',answer:'arrived'});
 await f.ui.sync();
 assert.equal(rows[0],original);assert.deepEqual(rows.map(n=>n.hidden),[false,false]);
 assert.match(summary(),/Deliverables/);assert.doesNotMatch(summary(),/sxUncertain/);
 assert.doesNotMatch(f.$('sxBrowse').innerHTML,/data-key="errors"/);
 assert.equal(f.sent.length,0);assert.equal(f.confirmations.length,0)
});
test('independent image results have a local gallery with the same project and file checks',async()=>{
 const f=setup(),third=attachment(3,'image'),r=fixtureRun({messages:[
  {stage:'ask',member:'Gemini A',session:one,status:'done',answer:'answer',outputs:[doc,pic]},
  {stage:'ask',member:'Gemini B',session:two,status:'done',answer:'answer',outputs:[third]}
 ]});
 f.state.files=[doc,pic,{...third,sha256:'a'.repeat(64)}];await mountRun(f,r);
 const summary=f.$('sxSummary').innerHTML;
 assert.match(summary,/本轮交件/);assert.match(summary,/另外 1 份交件/);
 assert.match(summary,/item-3.png/);assert.doesNotMatch(summary,/download="item-3.png"|data-key="merge"/);
 assert.ok(summary.includes('/api/p/home/files/'+pic.id+'/view'));
 f.click('filter','unknown');f.click('jump','foreign');
 assert.equal(f.sent.length,0);assert.equal(f.confirmations.length,0)
})
