'use strict';
// Exercise the real notification and dialog code with local synthetic snapshots.
// No server, browser, agent, credential, persisted state or network is needed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const src=fs.readFileSync(path.join(__dirname,'panel.js'),'utf8');
const root='t-0123456789abcdef',stage='t-0123456789abcdea';
const job=(status='error',agent='gemini',error='未收到有效回复。')=>({agent,status,error});
const row=(jobs=[job()],id=root)=>({id,jobs,archived:false,review:id===stage?{rootId:root}:null});
const snapshot=(allTasks=[],reviews=[])=>({allTasks,reviews,project:{archived:false}});
function fixture(){
 const events=[],reads=[],details=new Map();
 const modal={open:false,showModal(){
  assert.equal(this.open,false);
  this.open=true;events.push({title:elements.dtitle.textContent,html:elements.dcontent.innerHTML})
 },close(){this.open=false}};
 const elements={dtitle:{},dcontent:{},modal};
 const document={querySelectorAll:()=>[],getElementById:key=>elements[key],
  querySelector:selector=>selector==='dialog[open]'&&modal.open?modal:null};
 const scope={document,window:{},studioLock:false,basePath:'/mock/',AbortSignal,
  fetch:async(url,opts)=>{
   assert.ok(!opts.method||opts.method==='GET');
   assert.ok(!opts.body);
   const id=url.slice('/mock/tasks/'.length);
   assert.equal(url,'/mock/tasks/'+id);
   reads.push(id);
   const answer=details.get(id);
   if(!answer)throw Error('No detail');
   return {ok:true,json:async()=>answer};
  }
 };
 const actions=src.slice(src.indexOf("case 'inspectFailure':"),src.indexOf("case 'confirm':"));
 assert.match(actions,/chosen=''/);
 assert.doesNotMatch(actions,/api\(|retry|dispatch/);
 const inbox=vm.runInNewContext(src.slice(0,src.indexOf('let firstOpen=true;'))+
   '\nconnected=true;failureInbox;',scope);
 return {events,reads,details,modal,scope,...inbox}
}
test('no alert for initial history, ordinary notifications, manual stops or archived tasks',async()=>{
 const f=fixture();
 await f.observe(snapshot([row()]));
 await f.observe(snapshot([row()]));
 await f.observe(snapshot([row([job('queued')])]));
 await f.observe(snapshot([row([job('running')])]));
 await f.observe(snapshot([row([job('done')])]));
 await f.observe(snapshot([row([job('stopped')])]));
 await f.observe(snapshot([{...row(),archived:true}]));
 await f.observe(snapshot([row()]));
 assert.deepEqual(f.events,[]);
 assert.deepEqual(f.reads,[]);
});
test('new failures are grouped, only fixed messages appear, no retries, no repeated alerts',async()=>{
 const f=fixture();
 await f.observe(snapshot());
 const data=row([job('error','gemini','回复超长 <img src=x> private'),job('error','claude','格式不符 private')]);
 data.jobs[0].text='<script>private</script>';
 f.details.set(root,data);
 await f.observe(snapshot([data]));
 assert.equal(f.events.length,1);
 const {html}=f.events[0];
 for(const value of ['Gemini','Claude','超过长度','没有通过校验','完整性尚未确认','稍后处理','查看详情','不会自动重发','再次消耗额度',root])assert.ok(html.includes(value),value);
 assert.doesNotMatch(html,/private|<img|<script|data-do="retry"/);
 f.modal.close();
 await f.flush();
 await f.observe(snapshot([data]));
 assert.equal(f.events.length,1);
 assert.deepEqual(f.reads,[root]);
 // A new attempt transitions out of failure and may produce another alert.
 await f.observe(snapshot([row([job('running')])]));
 await f.observe(snapshot([data]));
 assert.equal(f.events.length,2);
});
test('a missing material report alerts once, links the original task and never displays untrusted report text',async()=>{
 const f=fixture();
 const flow={id:'a-'+'1'.repeat(16),mode:'chat',status:'error',error:'codex · 成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。'};
 const data={...row([job('error','codex',flow.error)]),flowId:flow.id};
 data.jobs[0].text='【材料不全】<script>private</script>';
 f.details.set(root,data);await f.observe(snapshot());
 await f.observe({...snapshot([data]),flows:[flow]});
 assert.equal(f.events.length,1);
 const html=f.events[0].html;
 for(const s of ['材料不全','依赖这份回复的步骤已暂停','缺料说明已保存在原任务中','不会自动重发',root])assert.ok(html.includes(s),s);
 assert.doesNotMatch(html,/private|<script>|不知道|无法核实具体原因|auto-retry/);
 f.modal.close();await f.flush();assert.equal(f.events.length,1)
});
test('missing shared copy prompts once after completion with no task-failure or redispatch message',async()=>{
 const f=fixture();
 const summary={...row([{agent:'codex',status:'done',copyMissing:true}]),status:'done'};
 await f.observe(snapshot());
 for(const opt of [{status:'running'},{flowId:'a-'+'a'.repeat(16)},{relayIds:[]},{review:{}},{toolMode:'image'}])
  await f.observe(snapshot([{...summary,...opt}]));
 assert.equal(f.events.length,0);
 f.details.set(root,row([{agent:'codex',status:'done',text:'private',outputId:null}]));
 await f.observe(snapshot([summary]));
 assert.equal(f.events.length,1);const {html,title}=f.events[0];
 assert.match(title,/共享副本未保存/);assert.match(html,/补存共享副本/);assert.match(html,/不会重新调用模型/);
 assert.doesNotMatch(html,/private|重试|重新派单|data-do="retry"/);
 f.modal.close();await f.observe(snapshot([summary]));assert.equal(f.events.length,1);
 await f.observe(snapshot());f.details.set(root,row([{agent:'codex',status:'done',outputId:'f-'+'b'.repeat(16)}]));
 await f.observe(snapshot([summary]));assert.equal(f.events.length,1)
});
test('review stage failure links to its child and the review status does not duplicate it',async()=>{
 const f=fixture(),parent=row([job('done')]),child=row([job()],stage);
 const review={id:root,currentId:stage,status:'error',error:'本阶段未全部完成'};
 await f.observe(snapshot([parent]));
 f.details.set(stage,child);
 await f.observe(snapshot([parent,child]));
 f.modal.close();
 await f.observe(snapshot([parent,child],[review]));
 assert.equal(f.events.length,1);
 assert.match(f.events[0].title,/交叉评审/);
 assert.match(f.events[0].html,/未收到有效回复/);
 assert.ok(f.events[0].html.includes(stage));
 assert.deepEqual(f.reads,[stage]);
});
test('standalone review transition errors show even when all child jobs finished',async()=>{
 const f=fixture(),parent=row([job('done')]);
 await f.observe(snapshot([parent]));
 await f.observe(snapshot([parent],[{id:root,status:'error',error:'阶段派发未确认 private'}]));
 assert.match(f.events[0].title,/交叉评审/);
 assert.match(f.events[0].html,/派发结果未获确认/);
 assert.doesNotMatch(f.events[0].html,/private/);
 assert.deepEqual(f.reads,[]);
});
test('an existing dialog, hidden tab or canvas postpones the prompt; no detail still permits follow-up',async()=>{
 const f=fixture();
 await f.observe(snapshot());
 f.modal.open=true;
 await f.observe(snapshot([row()]));
 f.modal.close();
 f.scope.document.hidden=true;
 await f.flush();
 f.scope.document.hidden=false;
 f.scope.window.CanvasBoard={isOpen:()=>true};
 await f.flush();
 assert.deepEqual(f.reads,[]);
 f.scope.window.CanvasBoard=null;
 await f.flush();
 assert.match(f.events[0].html,/未确认|尚未确认/);
 assert.deepEqual(f.reads,[root]);
});
test('a late detail response cannot overwrite a newly opened dialog or report an already resolved issue',async()=>{
 const f=fixture();
 await f.observe(snapshot());
 let finish;
 f.details.set(root,new Promise(resolve=>finish=resolve));
 const inflight=f.observe(snapshot([row()]));
 f.modal.open=true;
 finish(row());
 await inflight;
 assert.deepEqual(f.events,[]);
 f.modal.close();
 await f.observe(snapshot([row([job('done')])]));
 await f.flush();
 assert.deepEqual(f.events,[]);
});

test('long replies show a numeric recovery hint without rendering arbitrary text',async()=>{
 const f=fixture();
 await f.observe(snapshot());
 const data=row([job('error','gemini','回复有 12001 个字符，超过 12000 个字符上限。<img src=x>'),job('error','claude','回复文件有 160002 字节，超过 160000 字节上限。secret')]);
 f.details.set(root,data);await f.observe(snapshot([data]));
 assert.equal(f.events.length,1);const {html}=f.events[0];
 assert.match(html,/12001.*12000/);assert.match(html,/160002.*160000/);
 assert.match(html,/原件已保留/);assert.doesNotMatch(html,/secret|<img|data-do="retry"/);
});

test('failure alerts follow attempts even if a retry fails before the next refresh',async()=>{
 const f=fixture();await f.observe(snapshot());
 for(const runId of ['r-1111111111111111','r-2222222222222222']){
  const data=row([{...job(),runId}]);
  f.details.set(root,data);await f.observe(snapshot([data]));f.modal.close();
  await f.observe(snapshot([data]));
 }
 assert.equal(f.events.length,2);
 assert.equal(f.reads.length,2)
});

test('lost task and flow acknowledgments: only one POST and a scoped GET, never retry on mismatch',async()=>{
 for(const mode of ['tasks','auto','chat']){
  const flow=mode!=='tasks',path=flow?'auto':'tasks',nonce='a'.repeat(32);
  const payload={topic:'hello',agents:['gemini'],fileIds:[],lead:'gemini',nonce,...(flow?{action:'start'}:{}),...(mode==='chat'?{mode}:{})};
  for(const match of [true,false]){
   const events=[],{scope}=fixture();scope.toast=()=>{};
   scope.fetch=async(url,o)=>{
    events.push([o.method||'GET',url]);
    if(o.method==='POST')throw Error('lost ACK');
    return {ok:true,json:async()=>({...payload,id:flow?'a-'+'1'.repeat(16):root,jobs:[{agent:'gemini'}],topic:match?'hello':'different'})}
   };
   scope.payload=payload;
   const post=vm.runInContext("state={key:'mock'};api('"+path+"',payload)",scope);
   if(match)assert.equal((await post).topic,'hello');else await assert.rejects(post,/回执未确认/);
   assert.deepEqual(events,[['POST','/mock/'+path],['GET','/mock/'+(flow?'auto-request/':'request/')+nonce]])
  }
 }
});
