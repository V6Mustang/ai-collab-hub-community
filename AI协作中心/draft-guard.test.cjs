'use strict';
// Synthetic inputs and delayed receipts only. No hub, file uploads or models.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const panel=read('panel.js'),task='t-0123456789abcdef',flow='a-0123456789abcdef';
const members=['codex','claude','gemini'];
function fixture(en=false,desk=false){
 const fields=new Map(),events={},calls=[],confirmations=[],dialogs=[],toasts=[],routes=[];
 const get=id=>{
  if(!fields.has(id))fields.set(id,{id,dataset:{},value:'',classList:{toggle(){}},setAttribute(k,v){this[k]=v},
   focus(){this.focused=true},setSelectionRange(a,b){this.cursor=[a,b]},setCustomValidity(s){this.error=s},close(){this.closed=true},querySelector(s){return get(id+s)}});
  return fields.get(id)
 };
 const input=(id,value)=>{const target=get(id);target.value=value;events.input({target})};
 const empty=()=>({title:'',topic:'',agents:members.slice(),lead:'codex',split:true,fileIds:[],relayIds:[],
  instructions:{},requireFull:false,useRelay:false,nonce:crypto.randomUUID()});
 const state={project:{members,archived:false},flows:[],relay:{persona:false,items:[]},
  agents:Object.fromEntries(members.map(k=>[k,{online:true,relay:true,vision:true,reason:''}]))};
 const noop=()=>'',esc=s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const locale={en},ctx=vm.createContext({
  state,draft:empty(),makeDraft:empty,HubLocale:locale,langUI:locale,connected:true,working:false,tab:'new',
  document:{addEventListener:(k,v)=>events[k]=v,querySelector:selector=>get(selector)},
  $:get,q:()=>[],ids:members,names:{codex:'Codex',claude:'Claude',gemini:'Gemini'},crypto,URL,
  hint:{},title:noop,btn:(cmd,text)=>'<button data-do="'+cmd+'">'+text+'</button>',icon:noop,esc,rich:esc,
  memoryRibbon:noop,person:noop,HarnessUI:{option:noop,issue:noop,check:noop},RelayUI:{options:noop,checkDraft:noop},
  file:noop,fileTitle:noop,tiny:noop,phase:{},clock:noop,badge:noop,systemText:s=>s,
  tPanel:(s,...args)=>typeof s==='string'?s:String.raw(s,...args),
  toast:s=>toasts.push(s),page:()=>ctx.tab,go:id=>routes.push(id),sync:async()=>{},
  confirmBox:(title,body,label,fn)=>confirmations.push(fn),showDialog:(title,body)=>dialogs.push(body),
  api:(route,data)=>new Promise((resolve,reject)=>calls.push({route,data,resolve,reject}))
 });
 ctx.window=ctx;
 vm.runInContext(read('auto-ui.js'),ctx);
 vm.runInContext(panel.slice(panel.indexOf('const deskText='),panel.indexOf('function compose(){')),ctx);
 for(const name of ['compose','draftIssue','syncDraft','launch']){
  const fn=panel.match(new RegExp('(?:async )?function '+name+'\\(\\)\\{[\\s\\S]*?\\n\\}'));
  assert.ok(fn,'Missing '+name);vm.runInContext(fn[0],ctx)
 }
 if(desk){const start=panel.indexOf("document.addEventListener('input',({target:el})");assert.ok(start>0);vm.runInContext(panel.slice(start,panel.indexOf("document.addEventListener('change'",start)),ctx)}
 const ui=ctx.AutoUI;
 function showAuto(){ctx.tab='auto';ui.render('auto',false);return get('page').innerHTML}
 function showManual(){
  ctx.tab=flow;state.autoDetail={id:flow,lead:'codex',agents:members,status:'error',stage:'plan',notes:[],steps:[{status:'done'}]};
  ui.act('auto-resume');return dialogs.at(-1)
 }
 return {ctx,get,input,ui,calls,confirmations,dialogs,toasts,routes,showAuto,showManual}
}
for(const en of [false,true]){
 const label=en?'EN':'ZH',over=en?/too long.*intact/:/超长.*保留/;
 test(label+' standard draft keeps pasted suffixes and enforces all three limits at dispatch',async()=>{
  const {ctx,get,calls}=fixture(en),draft=ctx.draft;
  const send=get('[data-do=launch]');draft.topic='test';
  for(const [id,max,field,key] of [['title',100,draft,'title'],['topic',1200,draft,'topic'],['brief-gemini',1200,draft.instructions,'gemini']]){
   const valid='x'.repeat(max-2)+'🐳',long=valid+'尾';
   field[key]=long;ctx.syncDraft();
   const html=ctx.compose();
   assert.ok(html.includes(long));assert.doesNotMatch(html,/maxlength=/i);
   assert.ok(send.disabled);assert.match(get(id+'Issue').textContent,over);assert.equal(get(id)['aria-invalid'],'true');
   await ctx.launch();assert.equal(calls.length,0);assert.equal(field[key],long);
   field[key]=valid;ctx.syncDraft();assert.equal(send.disabled,false);assert.equal(get(id+'Issue').hidden,true)
  }
  draft.instructions.gemini='x'.repeat(1201);draft.agents=['codex'];ctx.syncDraft();
  assert.equal(send.disabled,false);draft.agents=members.slice();draft.split=false;ctx.syncDraft();assert.equal(send.disabled,false)
 });
 test(label+' auto goal and resume validate without clipping, honoring the 420-unit backend assignment limit',async()=>{
  const {ui,get,input,showAuto,showManual,calls,ctx}=fixture(en);
  const launch=get('[data-do="auto-start"]'),resume=get('[data-do="auto-continue"]');
  const long='x'.repeat(999)+'🐳';
  assert.doesNotMatch(showAuto(),/maxlength=/i);
  assert.equal(ui.hasDraft(),false);input('autoTopic',long);assert.equal(ui.hasDraft(),true);
  assert.ok(showAuto().includes(long));assert.match(get('autoTopicIssue').textContent,over);
  assert.equal(launch.disabled,true);assert.throws(()=>ui.act('auto-start'),over);
  input('autoTopic','x'.repeat(1000));assert.equal(launch.disabled,false);
  assert.doesNotMatch(showManual(),/maxlength=/i);
  input('autoBrief-1','second');
  for(const [id,max] of [['autoBrief-0',420],['autoNote',300]]){
   input(id,'a'.repeat(max)+'尾');assert.ok(get(id).value.endsWith('尾'));
   assert.equal(resume.disabled,true);assert.match(get(id+'Issue').textContent,over);
   await ui.act('auto-continue',flow);assert.equal(calls.length,0);assert.equal(get('modal').closed,undefined);
   input(id,'a'.repeat(max));assert.equal(resume.disabled,false);assert.equal(get(id+'Issue').hidden,true)
  }
  ctx.state.autoDetail.notes=Array(5).fill('note');input('autoNote','extra');assert.ok(resume.disabled);
  input('autoNote','');assert.equal(resume.disabled,false);
  const done=ui.act('auto-continue',flow);
  assert.equal(calls.length,1);assert.equal(calls[0].data.plan[0].brief.length,420);
  calls[0].resolve({id:flow});await done
 });
}
test('standard dispatch isolates the sent arrays and keeps later edits under a fresh request ID',async()=>{
 const {ctx,calls,routes,toasts}=fixture(true),draft=ctx.draft;
 draft.topic='first';const nonce=draft.nonce,pending=ctx.launch();
 draft.topic='new work';draft.instructions.gemini='changed';draft.fileIds.push('example');
 assert.equal(calls[0].data.fileIds.length,0);assert.equal(calls[0].data.instructions.gemini,'');
 calls[0].resolve({id:task});await pending;
 assert.deepEqual(routes,[]);assert.match(toasts.at(-1),/edits/);
 assert.equal(ctx.draft.topic,'new work');assert.notEqual(ctx.draft.nonce,nonce);
 ctx.draft.fileIds=[];const next=ctx.launch();
 assert.equal(calls[1].data.topic,'new work');assert.notEqual(calls[1].data.nonce,nonce);
 calls[1].resolve({id:task});await next;
 assert.deepEqual(routes,[task]);assert.equal(ctx.draft.topic,'')
});
test('lost receipt leaves draft and nonce intact for recovery, with no automatic retry',async()=>{
 const {ctx,calls,dialogs}=fixture();ctx.draft.topic='draft';
 const nonce=ctx.draft.nonce,pending=ctx.launch();calls[0].reject(Error('missing receipt'));await pending;
 assert.equal(calls.length,1);assert.equal(ctx.draft.nonce,nonce);assert.equal(ctx.draft.topic,'draft');assert.match(dialogs[0],/missing receipt/)
});
test('auto confirmation cannot send a stale payload or erase subsequent edits',async()=>{
 const {ui,showAuto,input,calls,confirmations,routes}=fixture();
 showAuto();input('autoTopic','initial');ui.act('auto-start');input('autoTopic','changed before consent');
 await confirmations.shift()();assert.equal(calls.length,0);
 ui.act('auto-start');const pending=confirmations.shift()();assert.equal(calls[0].data.topic,'changed before consent');
 input('autoTopic','edit after sending');calls[0].resolve({id:flow});await pending;
 assert.equal(ui.hasDraft(),true);assert.ok(showAuto().includes('edit after sending'));assert.deepEqual(routes,[]);
 input('autoTopic','');input('autoUrls','https://example.org');assert.equal(ui.hasDraft(),true)
});

for(const en of [false,true]){
 test('desk quick additions support undo and preserve subsequent typing '+en,()=>{
  const {ctx,get,input,calls}=fixture(en,true);
  input('topic','Original');ctx.addIdea(1);
  assert.match(ctx.draft.topic,en?/^Original\nIdentify/:/^Original\n找出/);
  assert.equal(get('topic').value,ctx.draft.topic);
  ctx.revertIdea();assert.equal(ctx.draft.topic,'Original');ctx.addIdea(2);
  input('topic','A different draft');ctx.revertIdea();assert.equal(ctx.draft.topic,'A different draft');
  const large='a'.repeat(1199);input('topic',large);ctx.addIdea(1);assert.equal(ctx.draft.topic,large);
  assert.equal(calls.length,0)
 });
 test('desk preview reflects active members only, escapes markup and never sends '+en,()=>{
  const {ctx,input,get,calls,dialogs}=fixture(en,true);
  input('topic','A <script>bad()<\/script>');ctx.draft.agents=['gemini'];
  ctx.draft.instructions={gemini:'Visible <i>one</i>',codex:'Private'};ctx.state.relay.persona=true;
  ctx.syncDraft();ctx.previewDesk();const preview=dialogs.at(-1);
  assert.match(preview,/Gemini/);assert.match(preview,/Visible &lt;i&gt;/);assert.doesNotMatch(preview,/Private|<script>|data-do="launch"/);
  assert.equal(calls.length,0);assert.match(get('deskSettingsText').textContent,en?/Persona on/:/人设已开/)
 });
}

test('quick team picks respect project scope, preserve the draft and never widen native image recipients',()=>{
 const {ctx,input,calls}=fixture(true,true);
 input('topic','brief');ctx.state.project.members=['codex','gemini'];
 ctx.draft.instructions.gemini='private';ctx.deskPick('lead');
 assert.deepEqual([...ctx.draft.agents],['codex']);ctx.deskPick('all');
 assert.deepEqual([...ctx.draft.agents],['codex','gemini']);assert.equal(ctx.draft.instructions.gemini,'private');
 ctx.draft.agents=['gemini'];ctx.draft.toolMode='image';
 ctx.deskPick('all');ctx.deskPick('lead');
 assert.deepEqual([...ctx.draft.agents],['gemini']);assert.equal(ctx.draft.useRelay,false);assert.equal(calls.length,0)
});
