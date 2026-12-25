'use strict';
// Isolated panel event tests. No browser, running service, credentials or model required.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const ids=['codex','claude','gemini'],id='a-0123456789abcdef',taskId='t-1123456789abcdef';
function room(extra={}){
 return {id,mode:'chat',agents:ids,lead:'codex',stage:'chat',status:'running',topic:'Discuss',used:2,budget:7,
  activeAgent:'claude',steps:[{agent:'codex',key:'c1',kind:'work',taskId,posted:true,status:'done'}],
  messages:[{id:1,author:'user',kind:'user',text:'Discuss'},
   {id:2,author:'codex',kind:'message',text:'@Claude please check <b onload=bad>',replyTo:1}],
  contextStats:{sent:50,full:80},...extra}
}
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function fixture(en=false){
 const nodes={},events={},requests=[],confirms=[],dialogs=[],notices=[];
 const state={flows:[],project:{id:'home',members:ids,archived:false},agents:Object.fromEntries(ids.map(a=>[a,{online:true,relay:true}]))};
 function make(id){
  let raw='';
  return nodes[id]={id,value:'',dataset:{},scrollHeight:400,clientHeight:100,scrollTop:0,focus(){this.focused=true},scrollIntoView(){},
   setAttribute(key,value){this[key]=value},
   setRangeText(part,i){this.value=this.value.slice(0,i)+part+this.value.slice(i)},
   set innerHTML(html){
    raw=html;
    if(id==='page')for(const key of Object.keys(nodes))if(key.startsWith('chat'))delete nodes[key];
    if(id==='chatCompose')for(const key of ['chatComposer','chatText','chatReplying','chatSend','chatLimit','chatPostHint','chatDraftLeft'])delete nodes[key];
    for(const tag of html.matchAll(/ id="(chat[^"]+)"/g))make(tag[1]);
   },get innerHTML(){return raw}
  }
 }
 make('page');make('modal').close=()=>{};
 const el=id=>nodes[id],ctx=vm.createContext({
  state,crypto,URL,session:null,working:false,connected:true,HubLocale:{en},ids,
  document:{addEventListener:(key,fn)=>(events[key]??=[]).push(fn),querySelector:()=>null},
  phase:{running:'',error:'',paused:'',stopped:'',done:'',interrupted:'',queued:''},
  names:{codex:'Codex',claude:'Claude',gemini:'Gemini'},$:el,q:()=>[],icon:()=>'',person:a=>'['+a+']',
  badge:s=>'['+s+']',esc:escape,rich:escape,clock:()=>'',systemText:s=>s,
  size:n=>n+' B',basePath:'/api/p/home/',
  confirmBox:(heading,body,label,fn)=>confirms.push({heading,body,label,fn}),showDialog:(heading,body)=>dialogs.push({heading,body}),
  toast:s=>notices.push(s),title:(...a)=>a.join(' '),tiny:()=>'',alertError:e=>{throw e},
  btn:(cmd,label,img,id)=>'<button data-do="'+cmd+'" data-id="'+id+'">'+label+'</button>',
  api:async(path,payload)=>{requests.push({path,payload:structuredClone(payload)});return {id}},
  page:()=>ctx.current,go:key=>ctx.current=key,sync:async()=>{},isTask:s=>/^t-[a-f0-9]{16}$/.test(s)
 });
 ctx.window=ctx;
 for(const file of ['auto-ui.js','chat-ui.js'])vm.runInContext(read(file),ctx);
 function display(f,same=false){
  state.autoDetail=f;ctx.current=f?.id||'chat';ctx.ChatUI.render(ctx.current,same);
  return Object.values(nodes).map(x=>x.innerHTML).join('\n')
 }
 function input(key,value,a){
  const target=el(key)||make(key);
  if(a)target.dataset.chatAgent=a;
  if(typeof value==='boolean')target.checked=value;else target.value=value;
  for(const fn of events.input)fn({target})
 }
 return {ctx,state,el,requests,confirms,events,dialogs,notices,display,input,act:ctx.ChatUI.act}
}
test('chat route loads after shared controls and only chat rooms enter chat history',()=>{
 const page=read('index.html');assert.match(page,/href="#chat"/);
 assert.ok(page.indexOf('/auto-ui.js')<page.indexOf('/chat-ui.js')&&page.indexOf('/chat-ui.js')<page.indexOf('/panel.js'));
 assert.match(read('panel.js'),/ChatUI\.render/);
 const {display,ctx,state,el}=fixture();
 state.flows=[room({topic:'My chat'}),room({mode:undefined,topic:'My run'})];
 const html=display();assert.match(html,/My chat/);assert.doesNotMatch(html,/My run/);
 ctx.AutoUI.render('auto',false);assert.match(el('page').innerHTML,/My run/);assert.doesNotMatch(el('page').innerHTML,/My chat/)
});
test('chat settings cannot opt in automatically and only send after confirmation',async()=>{
 for(const en of [false,true]){
  const {display,input,act,requests,confirms,el}=fixture(en);
  const html=display();
  if(en)assert.doesNotMatch(html,/[\u3400-\u9fff]/);
  assert.doesNotMatch(html,/id="chat(?:Search|Handoff)"[^>]*checked/);
  assert.match(html,/value="7" selected/);assert.ok(el('chatStart').disabled);
  input('chatTopic','Opening');input('chatBudget','12');input('chatSearch',true);input('chatHandoff',true);
  input('chatLead','claude');input('member-gemini',false,'gemini');
  act('chat-start');assert.equal(requests.length,0);assert.match(confirms[0].body,/12/);assert.doesNotMatch(confirms[0].body,/Gemini/);
  await confirms[0].fn();assert.equal(requests.length,1);
  const {nonce,...payload}=requests[0].payload;assert.ok(nonce);
  assert.deepEqual(payload,{action:'start',mode:'chat',agents:['codex','claude'],lead:'claude',budget:12,topic:'Opening',search:true,handoff:true,lang:en?'en':'zh'})
 }
});
test('chat search failures stay in the same room and cannot replay rejected keywords',async()=>{
 for(const en of [false,true]){
  const {display,act,ctx,el,input,requests,confirms}=fixture(en);
  const runId='r-'+'6'.repeat(16),f=room({status:'error',stage:'research',search:true,
   actionIssue:{key:'c1',agent:'codex',runId,query:true,invalid:true}});
  f.steps[0].runId=runId;display(f);
  const alert=el('chatAttention').innerHTML;
  assert.match(alert,/auto-query-edit/);assert.match(alert,/auto-skip-action/);
  assert.doesNotMatch(alert,/auto-query-retry/);assert.doesNotMatch(el('chatTop').innerHTML,/chat-resume/);
  if(en)assert.doesNotMatch(alert,/[\u3400-\u9fff]/);
  act('chat-resume');assert.equal(confirms.length,0);
  ctx.AutoUI.act('auto-query-edit');
  input('autoQuery','MDN canvas');input('autoQueryError','');
  await ctx.AutoUI.act('auto-query-submit',id);assert.equal(requests.length,1);
  assert.equal(requests[0].payload.replaceQuery,runId);assert.equal(requests[0].payload.id,id);
  assert.equal(requests[0].payload.query,'MDN canvas');
  display({...f,actionIssue:{...f.actionIssue,invalid:false}},true);
  assert.match(el('chatAttention').innerHTML,/auto-query-retry/);
  delete f.actionIssue;Object.assign(f.steps[0],{agent:'gemini',error:'成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。',status:'error'});
  display(f,true);assert.doesNotMatch(el('chatAttention').innerHTML,/auto-recover-step/);
  assert.match(el('chatAttention').innerHTML,/href="#t-/)
 }
});
test('offline members and missing relay block only affected handoff starts',()=>{
 const {display,input,el,act,confirms,state}=fixture();
 state.agents.claude.relay=false;display();input('chatTopic','Hello');assert.ok(!el('chatStart').disabled);
 input('chatHandoff',true);assert.ok(el('chatStart').disabled);act('chat-start');assert.equal(confirms.length,0);
 input('chatHandoff',false);state.agents.gemini.online=false;display(undefined,true);assert.ok(el('chatStart').disabled)
});
test('quoted reply and mention keep textarea, user draft and scroll position on new messages',async()=>{
 const {display,input,el,act,requests}=fixture();
 const f=room(),html=display(f);assert.match(html,/chatMention/);assert.match(html,/38%/);assert.doesNotMatch(html,/<b onload|<script>/);
 const area=el('chatText');input('chatText','Check this');act('chat-reply','2');act('chat-mention','claude');
 el('chatLog').scrollTop=16;
 f.messages.push({id:3,author:'gemini',kind:'message',text:'I agree',agreement:true});
 display(f,true);assert.equal(el('chatLog').scrollTop,16);assert.equal(area,el('chatText'));assert.match(el('chatReplying').innerHTML,/#2/);
 assert.equal(area.value,'Check this @Claude ');assert.match(el('chatLog').innerHTML,/同意收尾/);
 await act('chat-send');assert.equal(requests.length,1);
 const {nonce,...payload}=requests[0].payload;assert.ok(nonce);
 assert.deepEqual(payload,{id,action:'say',text:'Check this @Claude ',replyTo:2,lang:'zh'});assert.equal(area.value,'')
});
test('paused rooms accept input; user limit and final stage close the composer',async()=>{
 const {display,input,el,act,requests,confirms}=fixture(true);
 const f=room({status:'paused'});display(f);input('chatText','One more');await act('chat-send');
 assert.equal(requests[0].payload.action,'say');
 act('chat-resume');await confirms.pop().fn();assert.equal(requests.at(-1).payload.action,'resume');
 f.status='running';display(f,true);act('chat-finish');assert.equal(requests.length,2);
 await confirms.pop().fn();assert.equal(requests.at(-1).payload.action,'finish');
 f.finishRequested=true;display(f,true);assert.equal(el('chatText'),undefined);
 f.finishRequested=false;f.stage='final';display(f,true);assert.equal(el('chatText'),undefined);
 f.stage='chat';for(let i=3;i<=32;i++)f.messages.push({author:'user',kind:'user',text:'Test',id:i});
 assert.match(display(f,true),/30 follow-up messages/);assert.equal(el('chatText'),undefined)
});
test('unconfirmed delivery retains text and reuses the request ID only for identical user input',async()=>{
 const {ctx,display,el,act,input,requests,dialogs}=fixture();
 display(room());input('chatText','Draft');
 ctx.api=async(path,payload)=>{requests.push(payload);throw Error('<b>offline</b>')};
 await act('chat-send');await act('chat-send');assert.equal(el('chatText').value,'Draft');
 assert.equal(requests[0].nonce,requests[1].nonce);assert.doesNotMatch(dialogs[0].body,/<b>offline/);
 input('chatText','Different');await act('chat-send');assert.notEqual(requests[2].nonce,requests[0].nonce)
});
test('only the lead summary can prefill another room; credentials and opt-ins never carry over',()=>{
 const {display,act,el,ctx,requests}=fixture();
 const f=room({status:'done',endReason:'quiet',search:true,handoff:true});
 f.messages.push({kind:'pass',id:3,text:'pass',author:'gemini'},{kind:'summary',id:4,text:'Fresh summary',author:'codex'});
 const html=display(f);assert.match(html,/全员暂无补充/);assert.match(html,/chat-fork/);assert.doesNotMatch(html,/chat-finish/);
 act('chat-fork');assert.equal(ctx.current,'chat');display();assert.match(el('chatTopic').value,/Fresh summary$/);
 assert.doesNotMatch(el('page').innerHTML,/id="chat(?:Search|Handoff)"[^>]*checked/);assert.equal(requests.length,0)
});
test('reserved follow-up and summary slots protect failed rows against overspending; archive is read-only',()=>{
 const {display,el,state}=fixture();
 const f=room({status:'error',error:'<textarea>',budget:5,used:1,steps:[{agent:'codex',kind:'work',taskId,status:'error',runId:'r-1',canRead:true}]});
 display(f);assert.doesNotMatch(el('chatAttention').innerHTML,/<textarea>|auto-retry/);
 f.budget=6;display(f);assert.match(el('chatAttention').innerHTML,/auto-retry/);
 state.project.archived=true;display(f);assert.doesNotMatch(el('chatAttention').innerHTML,/auto-retry|auto-recover/);
 assert.doesNotMatch(el('chatTop').innerHTML,/auto-stop|chat-resume/)
});
test('task lists show one room in newest-turn order without losing original tasks or mixing conversations',()=>{
 for(const en of [false,true]){
  const {ctx,display}=fixture(en),ui=ctx.ChatUI;
  const other='a-ffff0000aaaa1111',topic='<b>Discuss</b>';
  const flows=[room({topic,messageCount:9,used:7,status:'done'}),room({id:other,topic}),room({id:'a-aaaaaaaaaaaaaaaa',mode:'auto'})];
  const normal={id:'t-normal'},run={id:'t-auto',flowId:flows[2].id},arch={id:'t-arch',flowId:id,archived:true};
  const tasks=[{id:'t-last',flowId:id,status:'done'},normal,{id:'t-different',flowId:other,status:'done'},run,arch,{id:taskId,flowId:id}];
  const before=JSON.stringify({tasks,flows}),rows=ui.taskRows(tasks,flows);
  assert.deepEqual(Array.from(rows,r=>r.id),[id,normal.id,other,run.id,arch.id]);
  assert.equal(rows[0].status,'done');assert.equal(rows[2].status,'running');
  const html=ui.boardRow(rows[0]);
  assert.ok(html.includes('href="#'+id+'"'));assert.doesNotMatch(html,/<b>Discuss<\/b>/);
  assert.ok(html.includes(en?'Group chat':'群聊'));assert.ok(html.includes(en?'9 messages':'9 条消息'));
  assert.ok(html.includes('7 / 7'));assert.equal(JSON.stringify({tasks,flows}),before);
  assert.ok(display(flows[0]).includes('#'+taskId));
  assert.equal(ui.taskRows(tasks,[]),tasks);
 }
 const panel=read('panel.js');
 assert.match(panel,/ChatUI\.taskRows\(state\.tasks,state\.flows\)/);
 assert.match(panel,/ChatUI\.boardRow\(t\)/);
});

test('complete-history counter and checked tool counts are visible in both languages',()=>{
 for(const en of [true,false]){
  const {display}=fixture(en);
  const view=display(room({contextStats:{sent:3031,full:3031},steps:[{agent:'codex',kind:'work',taskId,status:'done',stats:{sent:3031,full:3031},toolCounts:{hub_calculate:1}}]}));
  assert.match(view,en?/Complete history prepared/:/历史原文已完整组装/);assert.match(view,/hub_calculate × 1/);assert.doesNotMatch(view,/节省|fewer history/)
 }
});

test('a long lead summary stays whole and the current draft survives',()=>{
 const {display,act,dialogs,requests}=fixture();
 const f=room({status:'done',endReason:'quiet'});
 f.messages.push({kind:'summary',id:3,text:'甲'.repeat(1001)+'<b>最后条款',author:'codex'});
 display(f);act('chat-fork');
 assert.match(dialogs.at(-1).body,/未截取.*&lt;b&gt;最后条款/);assert.equal(requests.length,0)
});

test('long opening and reference pastes stay intact, block overflow, and require consent before dispatch',async()=>{
 for(const en of [false,true]){
  const {display,input,el,act,requests,confirms}=fixture(en);
  const html=display();
  assert.doesNotMatch(html,/<textarea[^>]*maxlength=/i);
  assert.match(html,/<details class="chatAttach" [^>]*>/);
  const opening='甲'.repeat(1000)+'尾';
  const material='\n  **原文** @Claude #2\n'+'🐋'.repeat(3500)+'\n中间\n'+'尾'.repeat(5000)+'\n末尾  ';
  input('chatTopic',opening);input('chatMaterial',material);
  assert.equal(el('chatStart').disabled,true);
  assert.match(el('chatTopicWarning').textContent,/1,000/);assert.match(el('chatMaterialWarning').textContent,/12,000/);
  act('chat-start');assert.equal(confirms.length,0);assert.equal(requests.length,0);
  display(room());display();
  assert.equal(el('chatTopic').value,opening);assert.equal(el('chatMaterial').value,material);
  input('chatTopic','甲'.repeat(1000));input('chatMaterial','  \n');
  assert.equal(el('chatStart').disabled,true);
  const valid='\n'+'甲'.repeat(5998)+'🐋'+'乙'.repeat(5997)+'尾 ';
  assert.equal(valid.length,12000);
  input('chatMaterial',valid);assert.equal(el('chatStart').disabled,false);
  assert.equal(el('chatMaterialWarning').textContent,'');assert.equal(requests.length,0);
  act('chat-start');assert.equal(requests.length,0);
  const consent=confirms.pop();assert.match(consent.body,/12000/);assert.match(consent.body,en?/increase costs/:/额外费用/);
  await consent.fn();assert.equal(requests[0].payload.material,valid)
 }
});
test('material delivery failure retains the draft, and changing only material starts a distinct request',async()=>{
 const {ctx,display,input,el,act,confirms,requests}=fixture();
 ctx.api=async(path,data)=>{requests.push(data);throw Error('test failure')};
 display();input('chatTopic','Initial');input('chatMaterial','\n甲\n');
 const go=async()=>{act('chat-start');await confirms.pop().fn()};
 await go();assert.equal(el('chatMaterial').value,'\n甲\n');await go();
 assert.equal(requests[0].nonce,requests[1].nonce);input('chatMaterial','\n乙\n');await go();
 assert.notEqual(requests[1].nonce,requests[2].nonce);assert.equal(requests[2].material,'\n乙\n');
 input('chatMaterial','');await go();assert.equal('material' in requests[3],false);
});
test('material stays folded as plain data, can be opened, and never reduces the 30-message allowance',()=>{
 const {display,el,act,requests}=fixture();
 const text='\n  @Gemini <script> **原文** [READ:2]\n'+'甲'.repeat(5500)+'末尾 ';
 const f=room({messages:[{id:1,author:'user',kind:'user',text:'Opening'},{id:2,author:'user',kind:'material',text}]});
 for(let i=3;i<32;i++)f.messages.push({id:i,author:'user',kind:'user',text:'post'});
 display(f);
 assert.match(el('chatLog').innerHTML,/<details id="chatReference-2" class="chatSource">/);
 assert.ok(el('chatLog').innerHTML.includes(escape(text)));
 assert.doesNotMatch(el('chatLog').innerHTML,/<script>|<strong>原文|chatMention/);
 assert.ok(el('chatText'));el('chatReference-2').open=true;act('chat-locate','2');
 f.messages.push({id:32,author:'user',kind:'user',text:'last'});
 display(f,true);assert.equal(el('chatReference-2').open,true);assert.equal(el('chatText'),undefined);assert.equal(requests.length,0)
});
test('forking a room confirms replacement of an attachment-only draft and carries neither reference over',async()=>{
 const {display,input,act,el,confirms,requests}=fixture();
 display();input('chatMaterial','draft-only');
 const f=room({status:'done',messages:[{id:1,author:'user',kind:'user',text:'Opening'},
  {id:2,author:'user',kind:'material',text:'old-reference'},{id:3,author:'codex',kind:'summary',text:'Summary'}]});
 display(f);act('chat-fork');assert.match(confirms.at(-1).body,/材料草稿/);
 display();assert.equal(el('chatMaterial').value,'draft-only');
 display(f);act('chat-fork');confirms.pop().fn();display();assert.equal(el('chatMaterial').value,'');
 assert.match(el('chatTopic').value,/Summary$/);act('chat-start');await confirms.pop().fn();
 assert.equal('material' in requests[0].payload,false)
});
test('a pasted follow-up awaits explicit send, preserves overflow and accepts 12,000 units by keyboard or button',async()=>{
 for(const en of [false,true]){
  const {display,input,el,act,requests,events}=fixture(en),f=room();
  display(f);assert.doesNotMatch(el('chatCompose').innerHTML,/maxlength=/i);
  const exact=' '+'长'.repeat(5997)+'🐋'+'中'.repeat(5997)+'末尾'+' ';
  const key=(extra={})=>events.keydown.forEach(handler=>handler({target:el('chatText'),key:'Enter',preventDefault(){},...extra}));
  input('chatText',exact+'尾');key({ctrlKey:true});await act('chat-send');
  assert.equal(requests.length,0);assert.equal(el('chatSend').disabled,true);assert.match(el('chatPostHint').textContent,/12,000/);
  display(room({id:'a-9999999999999999'}));display(f);
  assert.equal(el('chatText').value,exact+'尾');
  input('chatText',exact);assert.equal(el('chatSend').disabled,false);
  assert.match(el('chatPostHint').textContent,en?/increase costs/:/增加费用/);
  key();key({isComposing:true,ctrlKey:true});key({ctrlKey:true,repeat:true});assert.equal(requests.length,0);
  key(en?{metaKey:true}:{ctrlKey:true});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests[0].payload.text,exact);
  input('chatText',exact);await act('chat-send');assert.equal(requests[1].payload.text,exact);
  input('chatText','中'.repeat(1000));assert.equal(el('chatPostHint').textContent,'')
 }
});
test('summary states distinguish the queue, connection, stop, and preparation from reading',()=>{
 for(const en of [false,true]){
  const {state,el,display}=fixture(en);
  const f=room({stage:'final',endReason:'budget',activeAgent:'codex',steps:[{agent:'codex',kind:'final',taskId,status:'queued'}],contextStats:{sent:8600,full:8600}});
  state.agents.codex.online=false;display(f);assert.match(el('chatStatus').innerHTML,en?/to connect/:/等待 Codex 连接/);
  state.agents.codex.online=true;display(f,true);assert.match(el('chatStatus').innerHTML,en?/Waiting for Codex/:/等待 Codex 发言/);
  assert.doesNotMatch(el('chatRail').innerHTML,/当前发言|Current speaker/);
  assert.match(el('chatRail').innerHTML,en?/Complete history prepared/:/历史原文已完整组装/);
  f.steps[0].status='running';display(f,true);assert.match(el('chatStatus').innerHTML,en?/is summarizing/:/正在汇总/);
  f.status='stopped';display(f,true);assert.match(el('chatStatus').innerHTML,en?/Stopped/:/已停止/);
  assert.doesNotMatch(el('chatStatus').innerHTML,/已到调用上限|Call limit reached/);
  f.contextStats.sent=8599;display(f,true);assert.match(el('chatRail').innerHTML,en?/omitted/:/早期版本省略/);
 }
});

test('chat handoff verification is opt-in and the original failed turn links to a targeted supplement',async()=>{
 for(const en of [true,false]){
  const {display,act,requests,confirms,input,el}=fixture(en);
  display();input('chatTopic','Opening');assert.equal(el('chatFullRow').hidden,true);
  input('chatHandoff',true);input('chatFull',true);
  input('chatHandoff',false);assert.equal(el('chatFull').checked,false);
  input('chatHandoff',true);input('chatFull',true);
  act('chat-start');assert.match(confirms.at(-1).body,en?/full text verification/:/核验全文/);
  await confirms.pop().fn();assert.equal(requests[0].payload.requireFull,true);
  const f=room({status:'error'}),s=f.steps[0];
  Object.assign(s,{agent:'claude',status:'error',runId:'r-one',error:'成员报告【材料不全】，已拒收。'});
  assert.match(display(f),/auto-supplement/);
  f.budget=4;assert.doesNotMatch(display(f),/auto-supplement/);
  s.blockedBeforeDispatch=true;assert.match(display(f),/auto-supplement/);
  Object.assign(s,{status:'done',error:'',requireFull:true,effectiveFileIds:['a'],readEvidence:[{index:1,mode:'full-v1',source:'file',bytes:45}]});
  f.status='done';const html=display(f);assert.doesNotMatch(html,/auto-supplement/);assert.match(html,en?/Full text verified/:/已核验附件全文/)
 }
});

test('editing a pending group reply cannot erase new input, restoring an earlier failed reply reuses its nonce',async()=>{
 const {ctx,el,display,act,input}=fixture(true),attempts=[];
 display(room());
 ctx.api=async(path,payload)=>{attempts.push(payload);throw Error('unconfirmed')};
 for(const text of ['A','B','A']){input('chatText',text);await act('chat-send')}
 assert.equal(attempts.length,3);assert.notEqual(attempts[0].nonce,attempts[1].nonce);assert.equal(attempts[0].nonce,attempts[2].nonce);
 let resolve;ctx.api=()=>new Promise(done=>{resolve=done});
 const pending=act('chat-send');input('chatText','Later edit');resolve({id});await pending;
 assert.equal(el('chatText').value,'Later edit')
});
test('a changed setup is retained after accepting a previous group chat request',async()=>{
 const {ctx,display,input,confirms,act,notices}=fixture(true);display();
 input('chatTopic','Original');act('chat-start');
 let resolve;ctx.api=()=>new Promise(done=>{resolve=done});
 const pending=confirms.pop().fn();input('chatBudget','11');resolve({id});await pending;
 assert.equal(ctx.current,'chat');assert(ctx.ChatUI.hasDraft());assert.match(notices.at(-1),/edits/)
});
test('empty and disconnected messages have an accessible reason',()=>{
 const {ctx,el,display,input}=fixture(true);display();assert.match(el('chatHint').textContent,/Enter a topic/);
 display(room());assert.equal(el('chatSend')['aria-describedby'],'chatPostHint');
 assert.match(el('chatPostHint').textContent,/Enter a message/);
 ctx.connected=false;input('chatText','Ready');assert.match(el('chatPostHint').textContent,/Reconnecting/)
});
