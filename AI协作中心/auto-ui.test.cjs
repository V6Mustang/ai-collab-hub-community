'use strict';
// Synthetic project snapshots exercise the page without booting a service or a model.
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const flowId='a-0123456789abcdef',taskId='t-aabbccddeeff0011';
const ids=['codex','claude','gemini'];
function fixture(en=false){
 const data={},events={},requests=[],confirms=[],dialogs=[];
 const state={flows:[],project:{members:ids,archived:false},agents:Object.fromEntries(ids.map(a=>[a,{online:true,relay:true}]))};
 const start={};
 const el=id=>data[id]??=(id==='modal'?{close(){}}:{id,dataset:{},value:''});
 const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ctx=vm.createContext({
  state,crypto,URL,session:null,working:false,connected:true,HubLocale:{en},document:{addEventListener:(event,fn)=>events[event]=fn,querySelector:()=>start},
  phase:{running:'',error:'',paused:'',stopped:'',done:'',interrupted:'',queued:''},names:{codex:'Codex',claude:'Claude',gemini:'Gemini'},
  $:el,q:()=>[],icon:()=>'',person:a=>'@'+a,badge:s=>'['+s+']',esc,rich:esc,clock:()=>'',systemText:s=>s,
  basePath:'/api/p/home/',size:n=>n+' B',
  confirmBox:(title,body,label,fn)=>confirms.push({title,body,label,fn}),showDialog:(title,body)=>dialogs.push({title,body}),toast(){},
  title:(...a)=>a.join(' '),btn:(cmd,label,img,id)=>`<button data-do="${cmd}" data-id="${id}">${label}</button>`,
  api:async(path,payload)=>{requests.push({path,payload:structuredClone(payload)});return {id:flowId}},
  page:()=>flowId,go:id=>ctx.current=id,sync:async()=>{},isTask:id=>/^t-[a-f0-9]{16}$/.test(id)
 });
 ctx.window=ctx;
 vm.runInContext(read('auto-ui.js'),ctx);
 const ui=ctx.AutoUI;
 function display(flow){
  state.autoDetail=flow;
  ui.render(flow?.id||'auto',false);
  return data.page.innerHTML
 }
 function input(id,value,agent){
  const target=el(id);
  if(agent)target.dataset.autoAgent=agent;
  if(typeof value==='boolean')target.checked=value;
  else target.value=value;
  events.input({target})
 }
 return {ui,state,ctx,requests,confirms,dialogs,display,input,start,el}
}
function run(extra={}){
 return {id:flowId,topic:'<script>oops</script>',agents:ids,lead:'codex',status:'running',stage:'work',used:2,budget:6,
  steps:[{key:'plan',kind:'plan',taskId,status:'done',agent:'codex',text:'<img src=x onerror=etc>',brief:'Plan'}],
  urls:[],sources:[],...extra}
}
test('bilingual run route validates its ID and renders the correct controls',()=>{
 for(const en of [true,false]){
  const {ui,display}=fixture(en),html=display();
  assert.equal(ui.isId(flowId),true);
  assert.equal(ui.isId(flowId+'?trial'),false);
  assert.match(html,en?/Hub-assisted search/:/协作中心代搜/);
  assert.match(html,/autoConsent/);
  assert.match(html,/autoBudget/);
  if(en)assert.doesNotMatch(html,/[\u3400-\u9fff]/);
  assert.match(display(run()),/auto-pause/);
  assert.match(display(run({status:'paused'})),/auto-resume/);
  assert.doesNotMatch(display(run({status:'done'})),/auto-stop/)
 }
});
test('web approval is required, expires on URL or membership change and never sends on a mere click',async()=>{
 const {display,input,ui,start,requests,confirms,ctx}=fixture(true);
 display();input('autoTopic','Draft a plan');input('autoWeb',true);input('autoUrls','https://example.org/');
 assert.equal(start.disabled,true);
 assert.throws(()=>ui.act('auto-start'),/sharing consent/);
 input('autoConsent',true);
 assert.equal(start.disabled,false);
 input('autoLead','claude');assert.equal(start.disabled,true);
 input('autoConsent',true);input('gem',false,'gemini');assert.equal(start.disabled,true);
 input('autoUrls','http://example.org/');input('autoConsent',true);
 assert.throws(()=>ui.act('auto-start'),/HTTPS/);
 input('autoUrls','https://example.com/');assert.equal(start.disabled,true);
 input('autoConsent',true);input('autoBudget','5');
 ui.act('auto-start');assert.equal(requests.length,0);
 assert.match(confirms[0].body,/Claude/);assert.doesNotMatch(confirms[0].body,/Gemini/);
 await confirms[0].fn();
 assert.equal(ctx.current,flowId);
 const request=requests[0];
 assert.equal(request.path,'auto');assert.equal(request.payload.lang,'en');
 assert.equal(request.payload.budget,5);assert.equal(request.payload.lead,'claude');
 assert.deepEqual(request.payload.agents,['codex','claude']);
 assert.deepEqual(request.payload.urls,['https://example.com/']);assert.equal(request.payload.web,true);
 assert.equal(request.payload.search,false);assert.equal(request.payload.handoff,false)
});
test('source links, notes, task text and model output cannot insert markup',()=>{
 const {display}=fixture(true),f=run({urls:['https://example.com/','javascript:alert(1)'],
  sources:[{url:'https://example.com/',title:'<bad>',text:'<svg>'},{url:'javascript:alert(1)',title:'<a>',text:'<button>'}],notes:['<script>']});
 const html=display(f);
 assert.match(html,/href="https:\/\/example\.com\/"/);
 assert.doesNotMatch(html,/href="javascript:|<script>|<img src=x|<svg>|<bad>|<button>/)
});
test('web searches and handoffs need one confirmation and no preset pages or file picks',async()=>{
 for(const en of [true,false])for(const [search,handoff] of [[true,false],[false,true],[true,true]]){
  const {display,input,ui,start,requests,confirms,el}=fixture(en);
  const html=display();
  assert.match(html,/id="autoSearch"/);
  assert.match(html,/id="autoHandoff"/);
  assert.doesNotMatch(html,/id="auto(?:Search|Handoff)"[^>]*checked/);
  input('autoTopic','Team exercise');input('autoBudget','5');
  input('autoSearch',search);input('autoHandoff',handoff);
  assert.match(el('autoAllowance').textContent,search&&handoff?/8/:/7/);
  assert.equal(start.disabled,false);
  ui.act('auto-start');assert.equal(requests.length,0);
  const confirm=confirms.pop();
  assert.equal((en?/search services/:/外部服务/).test(confirm.body),search);
  assert.equal((en?/share files/:/转交本轮生成/).test(confirm.body),handoff);
  await confirm.fn();
  assert.equal(requests.length,1);
  const {payload}=requests[0];
  assert.equal(payload.search,search);assert.equal(payload.handoff,handoff);
  assert.equal(payload.budget,5);assert.equal(payload.web,false);assert.deepEqual(payload.urls,[]);
  assert.doesNotMatch(display(),/id="auto(?:Search|Handoff)"[^>]*checked/)
 }
});
test('workspace readiness is enforced only when a selected member needs relay',()=>{
 const {display,input,ui,start,state,el}=fixture(true);
 state.agents.gemini.relay=false;display();input('autoTopic','Question');
 input('autoSearch',true);assert.equal(start.disabled,false);
 input('autoHandoff',true);assert.equal(start.disabled,true);
 assert.match(el('autoHint').textContent,/Gemini/);
 assert.throws(()=>ui.act('auto-start'),/receive files/);
 input('gem',false,'gemini');assert.equal(start.disabled,false)
});
test('public search sources, provider labels, statuses and file receipts stay inert',()=>{
 const {display,state}=fixture(true),id='w-'+'a'.repeat(16),runId='r-'+'b'.repeat(16);
 const artifact={id,taskId,runId,lead:'codex',name:'<foo>".md',sha256:'a'.repeat(64),size:41};
 state.relay={items:[{...artifact,owner:'gemini',taskId,runId}]};
 const f=run({stage:'lookup',search:true,handoff:true,
  searches:[{agent:'gemini',query:'<details>',provider:'<img>',status:'done',results:[
   {id:'S4',url:'https://example.org/q',title:'<x>',text:'<button>'},
   {id:'<img>',url:'javascript:alert(1)',title:'<a>',text:'<b onload>'}]},
   {agent:'claude',status:'error',error:'<script>'},{agent:'codex',status:'pending'}],
  transfers:[{...artifact,from:'gemini',to:'claude',status:'done'},
   {...artifact,from:'codex',to:'gemini',id:'../escape',status:'skipped',error:'<script>'}]});
 Object.assign(f.steps[0],{agent:'gemini',kind:'lookup',runId});
 const html=display(f);
 assert.match(html,/Use results/);assert.match(html,/Gemini → Claude/);
 assert.match(html,/href="https:\/\/example\.org\/q"/);assert.match(html,/\[S4\]/);
 assert.match(html,/Pending/);assert.match(html,/Skipped/);
 assert.match(html,/href="\/api\/p\/home\/relay\/codex\/w-a{16}" download="&lt;foo&gt;&quot;\.md"/);
 assert.doesNotMatch(html,/href="javascript:|<script>|<img>|<x>|<b onload>|<foo>|<button>|\.\.\/escape/);
 state.relay.items[0].runId='r-'+'c'.repeat(16);
 assert.doesNotMatch(display(f),/ download=/);
 state.relay.items=[];assert.match(display(f),/Original removed/);
 f.steps[0].kind='receive';f.steps[0].relay=true;f.steps[0].status=f.status='error';
 assert.doesNotMatch(display(f),/auto-recover-step/);assert.match(display(f),/Text-only recovery is unavailable/);
});
test('failed step recovery sends only the confirmed attempt, retry reserves remaining calls',async()=>{
 const {display,ui,requests,confirms}=fixture();
 const f=run({status:'error',stage:'plan',used:1,budget:4,lead:'gemini'});
 Object.assign(f.steps[0],{agent:'gemini',status:'error',runId:'run1'});
 const html=display(f);
 assert.match(html,/auto-recover-step/);assert.doesNotMatch(html,/auto-retry/);
 ui.act('auto-recover-step','0');
 assert.equal(requests.length,0);await confirms.pop().fn();
 assert.deepEqual(requests[0],{path:'recover',payload:{id:taskId,agent:'gemini',runId:'run1'}});
 f.budget=5;assert.match(display(f),/auto-retry/);
 ui.act('auto-retry','0');assert.equal(requests.length,1);await confirms.pop().fn();
 assert.equal(requests[1].payload.action,'retry');assert.equal(requests[1].payload.runId,'run1')
});
test('failed web query stays paused until explicit resume and discloses the new search request',()=>{
 const {display,dialogs,requests,ui}=fixture(true);
 const f=run({status:'error',stage:'research',search:true,searches:[{agent:'gemini',query:'public',status:'error',error:'No results'}]});
 assert.match(display(f),/No results/);
 ui.act('auto-resume');
 assert.match(dialogs[0].body,/search service again/);
 assert.doesNotMatch(dialogs[0].body,/pages will be fetched/);
 assert.equal(requests.length,0)
});
test('manual correction refuses circular dependencies, then resumes the original run',async()=>{
 const {display,ui,requests,el,dialogs}=fixture();
 display(run({stage:'plan',status:'error'}));ui.act('auto-resume');
 assert.match(dialogs[0].body,/autoBrief-1/);
 for(const i of [0,1]){el('autoBrief-'+i).value='Task '+i;el('autoPeer-'+i).checked=true}
 await ui.act('auto-continue',flowId);assert.equal(requests.length,0);
 el('autoPeer-0').checked=false;el('autoNote').value='Tight deadline';
 await ui.act('auto-continue',flowId);
 const data=requests[0].payload;
 assert.equal(data.action,'resume');assert.equal(data.id,flowId);assert.equal(data.note,'Tight deadline');
 assert.deepEqual(data.plan[1].needs,['claude'])
});
test('action recovery is separate from normal resume and bound to the exact receipt',async()=>{
 for(const en of [false,true]){
  const {display,requests,confirms,dialogs,ui,state}=fixture(en);
  const runId='r-'+'b'.repeat(16),actionIssue={key:'plan',agent:'codex',runId};
  const f=run({status:'error',stage:'research',actionIssue,search:true,
   searches:[{query:'test',agent:'codex',status:'error',error:'Offline'}]});
  f.steps[0].runId=runId;
  assert.match(display(f),en?/Skip this request and resume/:/跳过本次请求并继续/);
  ui.act('auto-skip-action');assert.equal(requests.length,0);
  const confirm=confirms.pop();assert.match(confirm.body,en?/text and files.*searches.*skipped/:/正文和文件.*搜索.*已跳过/);
  await confirm.fn();
  assert.equal(requests.length,1);assert.equal(requests[0].payload.action,'resume');
  assert.equal(requests[0].payload.skipAction,runId);assert.equal(requests[0].payload.id,flowId);
  ui.act('auto-resume');assert.doesNotMatch(dialogs.pop().body,/autoBrief-/);
  await ui.act('auto-continue',flowId);assert.equal(requests.length,2);assert.equal(requests[1].payload.skipAction,undefined);
  ui.act('auto-skip-action');display({...f,actionIssue:{...actionIssue,runId:'r-'+'d'.repeat(16)}});
  await confirms.pop().fn();assert.equal(requests.length,2);
  assert.doesNotMatch(display({...f,actionIssue:undefined}),/auto-skip-action/);
  display({...f,actionIssue:{...actionIssue,query:true}});
  ui.act('auto-skip-action');assert.match(confirms.pop().body,en?/approved handoffs stay/:/其他已确认的交件/);
  const done=display({...f,actionIssue:undefined,status:'done',stage:'final',searches:[{agent:'codex',status:'skipped',query:'test'}]});
  assert.match(done,en?/Skipped/:/已跳过/);
  state.project.archived=true;
  assert.doesNotMatch(display(f),/auto-skip-action/)
 }
});
test('blocked planning query accepts a replacement only for the same run, without resending the assignments',async()=>{
 for(const en of [false,true]){
  const {display,ui,dialogs,input,requests,confirms,el,state}=fixture(en);
  const runId='r-'+'d'.repeat(16);
  const f=run({stage:'research',status:'error',search:true,used:1,
   actionIssue:{agent:'codex',runId,key:'plan',query:true,invalid:true},
   searches:[{agent:'codex',key:'plan',query:'blocked-sensitive',status:'error',invalid:true}]});
  f.steps[0].runId=runId;
  f.steps.push({key:'gemini',kind:'work',brief:'Check facts',agent:'gemini',status:'waiting'});
  const html=display(f);
  assert.match(html,/auto-query-edit/);assert.match(html,/auto-skip-action/);
  assert.doesNotMatch(html,/auto-query-retry|auto-resume|blocked-sensitive/);
  ui.act('auto-query-retry');ui.act('auto-resume');ui.act('auto-continue',flowId);
  assert.equal(confirms.length+dialogs.length+requests.length,0);
  ui.act('auto-query-edit');assert.equal(dialogs.length,1);
  assert.match(dialogs[0].body,/2–100/);
  assert.doesNotMatch(dialogs[0].body,/blocked-sensitive|autoBrief|autoNote|maxlength/);
  if(en)assert.doesNotMatch(dialogs[0].body,/[\u3400-\u9fff]/);
  for(const bad of ['','x','x'.repeat(267),'two\nlines','https://example.org','user@example.org','path\\file']){
   input('autoQuery',bad);
   await ui.act('auto-query-submit',flowId);
   assert.equal(el('autoQuery').value,bad);assert.equal(el('autoQueryError').hidden,false);
   assert.equal(requests.length,0)
  }
  input('autoQuery','Public terms');
  display({...f,updatedAt:'later'});await ui.act('auto-query-submit',flowId);
  assert.equal(requests.length,0);
  ui.act('auto-query-edit');input('autoQuery','Public terms');
  await ui.act('auto-query-submit',flowId);await ui.act('auto-query-submit',flowId);
  assert.equal(requests.length,1);
  const {nonce,...payload}=requests[0].payload;assert.ok(nonce);
  assert.deepEqual(payload,{action:'resume',id:flowId,lang:en?'en':'zh',replaceQuery:runId,query:'Public terms'});
  ui.act('auto-skip-action');assert.equal(requests.length,1);await confirms.pop().fn();
  const skipped=requests[1].payload;
  assert.equal(skipped.skipAction,runId);assert.equal(skipped.searchOnly,true);
  assert.equal(skipped.query,undefined);assert.equal(skipped.plan,undefined);
  state.project.archived=true;assert.doesNotMatch(display(f),/auto-query-|auto-skip-action/)
 }
});
test('network failure allows an explicit confirmed retry on the same search only',async()=>{
 const {display,ui,confirms,requests}=fixture(true);
 const runId='r-'+'b'.repeat(16);
 const f=run({stage:'research',status:'error',search:true,actionIssue:{agent:'codex',runId,key:'plan',query:true,invalid:false},
  searches:[{agent:'codex',key:'plan',status:'error',query:'new term',replaced:true}]});
 f.steps[0].runId=runId;
 const html=display(f);
 assert.match(html,/Search terms changed/);assert.match(html,/auto-query-retry/);
 ui.act('auto-query-retry');assert.equal(requests.length,0);
 display({...f,actionIssue:{...f.actionIssue,invalid:true}});
 await confirms.pop().fn();assert.equal(requests.length,0);
 display(f);ui.act('auto-query-retry');await confirms.pop().fn();
 assert.equal(requests.length,1);assert.equal(requests[0].payload.action,'resume');
 assert.equal(requests[0].payload.query,undefined);
 assert.doesNotMatch(display({...f,search:false}),/auto-query-/)
});
test('a missing material report cannot be restored as the successful answer',()=>{
 const {ui,display,confirms}=fixture(true);
 const job={agent:'gemini',status:'error',error:'成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。',runId:'run1',startedAt:'now'};
 const f=run({status:'error'});Object.assign(f.steps[0],job);
 const html=display(f);
 assert.match(html,/Dependent steps are on hold/);assert.doesNotMatch(html,/auto-recover-step|auto-resume/);
 assert.equal(ui.restoreButton({status:'error'},job),'');
 ui.act('auto-recover-step','0');assert.equal(confirms.length,0)
});
test('retry never spends the call reserved for a search continuation',()=>{
 const {display}=fixture(true),f=run({status:'error',stage:'work',search:true,budget:5,used:3});
 f.steps.push({agent:'gemini',key:'gemini',kind:'work',status:'paused',taskId,canSearch:true},
  {agent:'claude',key:'claude',kind:'work',status:'error',taskId,runId:'r-'+'3'.repeat(16)});
 assert.doesNotMatch(display(f),/auto-retry/);
 f.steps[1].filesChecked=true;assert.match(display(f),/auto-retry/)
});
test('ordinary text recovery excludes relay, image, review and archived jobs',()=>{
 const {ui}=fixture();
 const job={runId:'r',agent:'claude',startedAt:'at',status:'error'},task={status:'partial'};
 assert.match(ui.restoreButton(task,job),/auto-recover/);
 for(const opt of [{archived:true},{imageMode:'original'},{relayIds:[]},{review:{}},{reviewPlan:{}}])assert.equal(ui.restoreButton({...task,...opt},job),'');
 assert.equal(ui.restoreButton(task,{...job,agent:'codex'}),'')
});

test('save shared copy requires exact finished text, explicit approval and an unchanged run',async()=>{
 for(const en of [false,true])for(const agent of ids){
  const {ui,ctx,state,confirms,dialogs}=fixture(en),notices=[],posts=[];
  const runId='r-'+'b'.repeat(16),job={agent,runId,status:'done',outputId:null,text:'local original',
   note:(en?'已从原回执恢复，未重发。':'')+'正文已保存，未生成共享文件。请检查文件中心。'};
  const task={id:taskId,jobs:[job],status:'done'};
  ctx.page=()=>taskId;ctx.task=task;ctx.toast=message=>notices.push(message);
  const html=ui.restoreButton(task,job);
  assert.match(html,en?/Save shared copy/:/补存共享副本/);
  assert.doesNotMatch(html,/auto-recover/);
  for(const status of ['partial','error','interrupted','stopped'])assert.match(ui.restoreButton({...task,status},job),/auto-restore-copy/);
  for(const opt of [{status:'running'},{status:'paused'},{status:'queued'},{archived:true},{review:{}},{reviewPlan:{}},
   {toolMode:'image'},{imageMode:'original'},{flowId},{relayIds:[]}]){
   assert.equal(ui.restoreButton({...task,...opt},job),'')
  }
  for(const opt of [{note:''},{outputId:'f-'+'c'.repeat(16)},{text:''},{error:'bad'},{runId:'',status:'error'}]){
   assert.equal(ui.restoreButton(task,{...job,...opt}),'')
  }
  ctx.api=async(path,payload)=>{posts.push([path,structuredClone(payload)]);return {id:taskId,jobs:[{...job,outputId:'f-'+'c'.repeat(16)}]}};
  ui.act('auto-restore-copy',agent);
  assert.equal(posts.length,0);const confirm=confirms.pop();
  assert.match(confirm.body,en?/no model will be called/:/不会重新派单或调用模型/);
  assert.doesNotMatch(confirm.body,/local original/);
  job.runId='changed';await confirm.fn();assert.equal(posts.length,0);
  job.runId=runId;ui.act('auto-restore-copy',agent);
  await confirms.pop().fn();
  assert.deepEqual(posts,[['restore-copy',{id:taskId,agent,runId}]]);
  assert.match(notices.pop(),en?/Shared copy saved.*No model call/:/共享副本已保存.*没有调用模型/);
  ctx.api=async()=>{throw Error('<b>rejected</b>')};
  ui.act('auto-restore-copy',agent);await confirms.pop().fn();
  const warning=dialogs.pop().body;
  assert.match(warning,/&lt;b&gt;/);assert.doesNotMatch(warning,/credits|计费|聊天恢复|<b>/);
  state.project.archived=true;assert.equal(ui.restoreButton(task,job),'')
 }
});
test('planning and research failures without failed tasks appear once and never re-send',async()=>{
 const data={modal:{open:false,showModal(){this.open=true}},dtitle:{},dcontent:{}};
 const document={querySelectorAll:()=>[],getElementById:id=>data[id],querySelector:()=>null};
 const src=read('panel.js');
 const inbox=vm.runInNewContext(src.slice(0,src.indexOf('let firstOpen=true;'))+
  '\nconnected=true;failureInbox;', {document,window:{},studioLock:false,fetch(){assert.fail('No network requests expected')}});
 const state={project:{archived:false},allTasks:[],reviews:[],flows:[run()]};
 await inbox.observe(state);assert.equal(data.modal.open,false);
 Object.assign(state.flows[0],{status:'error',stage:'research',error:'<script>bad page</script>'});
 await inbox.observe(state);assert.equal(data.modal.open,true);
 assert.match(data.dcontent.innerHTML,/auto-inspect/);
 assert.match(data.dcontent.innerHTML,/&lt;script&gt;bad page/);
 assert.doesNotMatch(data.dcontent.innerHTML,/<script>|auto-retry/);
 data.modal.open=false;
 await inbox.observe(state);assert.equal(data.modal.open,false)
});


test('final step distinguishes a hub search from a member reading snippets offline',()=>{
 for(const en of [false,true]){
  const {display}=fixture(en),f=run({status:'done',stage:'final',search:true});
  f.steps.push({key:'final',kind:'final',taskId,status:'done',agent:'codex',text:'Offline',brief:'Answer'});
  const label=en?/The hub searched online/:/本次协作已联网检索/;
  assert.doesNotMatch(display(f),label);
  f.searches=[{agent:'gemini',query:'abc',provider:'test',status:'done',results:[]}];
  assert.match(display(f),label);Object.assign(f.searches[0],{replaced:true,blockedOriginal:true});assert.match(display(f),en?/blocked locally/:/原词在本机拦截/)
 }
});

const missing=extra=>({taskId,agent:'claude',status:'error',error:'成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。',
 runId:'r-'+'e'.repeat(16),text:'<script>missing</script>',kind:'work',...extra});
test('ordinary task supplement is scoped, reviewed and sent once with explicit local uploads and replacements',async()=>{
 for(const en of [true,false]){
  const {ctx,ui,state,el,dialogs,requests}=fixture(en);
  const removed='f-'+'1'.repeat(16),old='w-'+'2'.repeat(16),shared='f-'+'3'.repeat(16),ws='w-'+'4'.repeat(16),upload='f-'+'5'.repeat(16);
  const j=missing({requireFull:true}),record={id:taskId,status:'partial',jobs:[j,{agent:'gemini',status:'done',text:'intact'}],fileIds:[removed],relayIds:[old]};
  ctx.task=record;ctx.page=()=>taskId;
  state.files=[{name:'<tag>.md',kind:'text',id:shared,owner:'user',size:25},{name:'excluded.txt',kind:'text',owner:'gemini',id:'f-other'}];
  state.relay={items:[{id:old,name:'old.md',size:17},{id:ws,name:'report.md',owner:'gemini',size:19}]};
  ctx.api=async(path,payload,file)=>{requests.push({path,payload:structuredClone(payload),file});return {id:path==='files'?upload:taskId}};
  assert.match(ui.supplementButton(record,j),/auto-supplement/);
  for(const extra of [{review:true},{reviewPlan:{}},{archived:true},{flowId},{toolMode:'image'}])assert.equal(ui.supplementButton({...record,...extra},j),'');
  assert.equal(ui.supplementButton(record,{...j,error:'network error'}),'');
  ui.act('auto-supplement','claude');
  assert.doesNotMatch(dialogs.at(-1).body,/<script>|<tag>|excluded\.txt/);
  assert.match(dialogs.at(-1).body,/checked disabled/);
  assert.match(dialogs.at(-1).body,en?/Retry only Claude/:/仅重跑 Claude/);
  el('supRow0').checked=false;el('supRow1').checked=false;el('supRow2').checked=true;el('supRow3').checked=true;
  el('supLocal').files=[{name:'mine.md',size:126}];el('supNote').value='<script>alert(1)</script>';
  ui.act('auto-supply-review');
  assert.match(el('supPreview').innerHTML,/mine\.md/);assert.doesNotMatch(el('supPreview').innerHTML,/<script>|<tag>/);
  ui.act('auto-supply-back');await ui.act('auto-supply-send');assert.equal(requests.length,0);
  el('supNote').value='please review';ui.act('auto-supply-review');assert.equal(requests.length,0);
  const pending=ui.act('auto-supply-send');await ui.act('auto-supply-send');await pending;
  assert.deepEqual(requests.map(x=>x.path),['files','supplement']);assert.equal(requests[0].file.name,'mine.md');
  const {nonce,...patch}=requests[1].payload;
  assert.ok(nonce);
  assert.deepEqual(patch,{id:taskId,taskId,agent:'claude',runId:j.runId,lang:en?'en':'zh',note:'please review',requireFull:true,
   fileIds:[shared,upload],relayIds:[ws],removeFileIds:[removed],removeRelayIds:[old]});
  assert.equal(record.jobs[1].text,'intact');assert.deepEqual(record.fileIds,[removed])
 }
});
test('flow supplements never silently trim, authorize an image or submit a stale preview',async()=>{
 const {ui,display,el,requests,state}=fixture(true),j=missing();
 const f=run({status:'error',steps:[j],budget:7});
 state.files=[{id:'f-a',name:'pic.png',size:3,kind:'image',owner:'user'}];
 assert.match(display(f),/auto-supplement/);
 ui.act('auto-supplement','0');ui.act('auto-supply-review');assert.match(el('supError').textContent,/note/);
 el('supNote').value='X'.repeat(12001);ui.act('auto-supply-review');assert.match(el('supError').textContent,/12,000/);
 el('supNote').value='';el('supFull').checked=true;el('supRow0').checked=true;
 ui.act('auto-supply-review');assert.match(el('supError').textContent,/UTF-8/);
 el('supFull').checked=false;el('supLocal').files=Array.from({length:6},()=>({name:'m.txt',size:9}));
 ui.act('auto-supply-review');assert.match(el('supError').textContent,/six/);
 el('supLocal').files=[];ui.act('auto-supply-review');assert.match(el('supPreview').innerHTML,/metadata/);
 j.runId='r-changed';await ui.act('auto-supply-send');assert.match(el('supError').textContent,/changed/);
 assert.equal(requests.length,0);
 ui.act('auto-supplement','0');ui.act('auto-supply-review');await ui.act('auto-supply-send');
 assert.equal(requests.length,1);
 const {nonce,...patch}=requests[0].payload;assert.ok(nonce);
 assert.deepEqual(patch,{id:flowId,taskId,runId:'r-changed',agent:'claude',fileIds:['f-a'],lang:'en',imageMode:'original'});
 f.budget=4;assert.doesNotMatch(display(f),/auto-supplement/);
 j.blockedBeforeDispatch=true;assert.match(display(f),/auto-supplement/);
 state.project.archived=true;assert.doesNotMatch(display(f),/auto-supplement/)
});
test('upload failure and ambiguous supplement response prompt verification without resending',async()=>{
 for(const fail of ['files','supplement']){
  const {ui,ctx,display,el,requests,dialogs}=fixture(true);
  display(run({status:'error',steps:[missing()],budget:7}));
  ctx.api=async(path)=>{requests.push(path);if(path===fail)throw Error('<script>error</script>');return {id:'f-local'}};
  ui.act('auto-supplement','0');el('supLocal').files=[{name:'one.txt',size:4}];ui.act('auto-supply-review');
  await ui.act('auto-supply-send');assert.deepEqual(requests,fail==='files'?['files']:['files','supplement']);
  const msg=dialogs.at(-1).body;assert.doesNotMatch(msg,/<script>/);assert.match(msg,fail==='files'?/No retry was requested/:/unconfirmed/);
  assert.equal(ctx.working,false)
 }
});
test('full text is explicit and cannot be retained on switching off handoffs or removing attachments',async()=>{
 const {ui,state,display,input,el,requests,confirms}=fixture(true);
 display();input('autoTopic','Draft');input('autoHandoff',true);input('autoFull',true);
 input('autoHandoff',false);assert.equal(el('autoFullRow').hidden,true);
 input('autoHandoff',true);assert.equal(el('autoFull').checked,false);
 input('autoFull',true);ui.act('auto-start');assert.match(confirms.at(-1).body,/full text verification/);
 await confirms.pop().fn();assert.equal(requests.at(-1).payload.requireFull,true);
 const d={fileIds:['f-a'],relayIds:[],requireFull:true};
 state.files=[{id:'f-a',kind:'image'}];assert.match(ui.syncFull(d),/UTF-8/);
 state.files[0].kind='text';assert.equal(ui.syncFull(d),'');assert.match(el('sendDetail').textContent,/260,000/);
 d.fileIds=[];ui.syncFull(d);assert.equal(d.requireFull,false);assert.equal(el('draftFullRow').hidden,true)
});
test('full text receipts need matching evidence, distinguish measured vs estimated usage and preserve report text',()=>{
 const {ui,display,state}=fixture(true);
 const j={status:'done',requireFull:true,taskId,agent:'codex',kind:'work',effectiveFileIds:['a'],effectiveRelayIds:['w'],
  pageReads:[{index:1,size:1234,through:1234}],usage:{input:50,output:11,cached:17},textEstimate:{input:42,output:12,context:31,repeat:7},
  supplements:[{report:'<script>',fileIds:['a'],note:'<note>',runId:'<script>'}]};
 state.files=[{id:'a',name:'<script>.md'}];state.relay={items:[{id:'w',name:'paper.md'}]};
 assert.match(ui.readDetails(j),/Full text unverified/);
 j.readEvidence=[{source:'file',index:1,mode:'inline',bytes:120},{source:'file',index:1,mode:'inline',bytes:120}];
 assert.match(ui.readDetails(j),/Full text unverified/);
 j.readEvidence[1]={source:'workspace',index:1,mode:'pages',bytes:1234};
 const html=display(run({steps:[j]}));
 for(const check of [/Full text verified/,/Inline text/,/All pages retrieved/,/paper\.md/,/Reported tokens.*50.*11.*17/,/Estimated text tokens.*42.*12.*31.*7/,/cannot verify comprehension/])assert.match(html,check);
 assert.doesNotMatch(html,/<script>|<note>/);
 j.pageReads[0].through=1233;assert.doesNotMatch(ui.readDetails(j),/Full text verified|All pages retrieved/);
 j.agent='gemini';j.readEvidence.forEach(r=>r.mode='full-v1');assert.match(ui.readDetails(j),/Verified text bundle/);
 j.status='error';assert.doesNotMatch(ui.readDetails(j),/Full text verified/)
});

test('failed supplement restores the original note and checked upload with the same request ID after review',async()=>{
 const {ctx,ui,el,state,display}=fixture(true),posted=[],file={id:'f-aaaaaaaaaaaaaaaa',name:'a.txt',size:4,owner:'user',kind:'text'};
 const issue=run({status:'error',steps:[missing()]});
 display(issue);state.files=[];
 ctx.api=async(path,payload)=>{
  if(path==='files'){state.files.push(file);return file}
  posted.push(payload);throw Error('unknown')
 };
 ui.act('auto-supplement','0');el('supLocal').files=[file];el('supNote').value='test';el('supFull').checked=true;
 ui.act('auto-supply-review');await ui.act('auto-supply-send');
 el('supNote').value='';el('supLocal').files=[];el('supFull').checked=false;
 ui.act('auto-supplement','0');assert.equal(el('supNote').value,'test');assert(el('supRow0').checked&&el('supFull').checked);
 ui.act('auto-supply-review');await ui.act('auto-supply-send');
 assert.equal(posted.length,2);assert.equal(posted[1].nonce,posted[0].nonce);assert.deepEqual(posted[1].fileIds,posted[0].fileIds);
 issue.steps[0].runId='r-'+'c'.repeat(16);el('supNote').value='';ui.act('auto-supplement','0');assert.equal(el('supNote').value,'')
});
test('refresh targets a unique keyboard control only when focus was lost during replacement',()=>{
 const {ctx,ui}=fixture(),d=ctx.document;
 const item=()=>({dataset:{do:'auto-retry',id:'2'},isConnected:false,focus(){this.focused=true}});
 const old=d.activeElement=item(),row=item(),other=item();
 const root={contains:el=>el===old,querySelectorAll:()=>[row]};
 const restore=ui.rememberFocus(root);
 d.activeElement=other;restore();assert(!row.focused);
 d.activeElement=d.body={};restore();assert(row.focused)
});
test('empty run and offline states explain why submission is disabled',()=>{
 const {ctx,display,input,start,el}=fixture(true);display();
 assert(start.disabled);assert.match(el('autoHint').textContent,/Enter a goal/);
 ctx.connected=false;input('autoTopic','Example');assert(start.disabled);assert.match(el('autoHint').textContent,/Reconnecting/)
});

test('URL changes provide inline feedback and recipients must be approved again',()=>{
 const {display,start,el,input}=fixture(true);
 display();input('autoTopic','Example');input('autoWeb',true);
 for(const bad of ['http://example.org/','https://localhost/','https://example.org/?key=test','https://example.org\nhttps://example.org/']){
  input('autoUrls',bad);input('autoConsent',true);
  assert(start.disabled);assert.equal(el('autoUrlIssue').hidden,false)
 }
 input('autoUrls','https://example.org/?lang=en');input('autoConsent',true);assert(!start.disabled);
 input('gem',false,'gemini');assert(start.disabled);assert.match(el('autoUrlIssue').textContent,/Recipients.*again/);
 input('autoConsent',true);assert(!start.disabled);assert(el('autoUrlIssue').hidden)
});
test('long supplement is preserved with inline limits and a persistent modal message on submit',()=>{
 const {ctx,ui,display,input,el,start,requests}=fixture(true),errors=[];
 ctx.showDialogIssue=(msg,field)=>errors.push({msg,field});
 display(run({status:'error',steps:[missing()]}));ui.act('auto-supplement','0');
 const long='Z'.repeat(12000)+'尾';input('supNote',long);
 assert.equal(start.disabled,true);assert.equal(el('supNote').value,long);assert.match(el('supNoteIssue').textContent,/intact/);
 ui.act('auto-supply-review');assert.equal(errors[0].field,el('supNote'));assert.equal(requests.length,0);
 input('supNote','valid');assert.equal(start.disabled,false);assert(el('supNoteIssue').hidden)
});
