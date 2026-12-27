'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {Flows,plan}=require('./autonomy.cjs');
const {argv}=require('./schema.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setImmediate:flush}=require('node:timers/promises');
const {createWorkspace}=require('./workspace.cjs');
const agents=['codex','claude','gemini'];
function fixture(t){
 const temp=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'hub-workspace-'));
 const calls=[],offline=new Set();
 const drivers={run:args=>new Promise(resolve=>{
  const c={...args};
  c.finish=(text,extra={})=>{c.finished=true;resolve({text,...extra,source:'stub',model:'synthetic'})};
  if(c.files.some(f=>f.kind==='image'))c.imageBytes=fs.readFileSync(c.files.find(f=>f.kind==='image').imagePath);
  calls.push(c);
 })};
 const init=()=>createWorkspace({root,drivers,onChange(){},online:a=>!offline.has(a)});
 let workspace=init();
 const settle=async(fn=()=> '完成')=>{
  for(const c of calls)if(!c.finished)c.finish(fn(c));
  await flush();workspace.pump();
 };
 t.after(async()=>{
  workspace.close();
  for(const c of calls)if(!c.finished)c.finish('已退出');
  await flush();
  assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^hub-workspace-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true});
 });
 return {calls,offline,settle,get w(){return workspace},get home(){return workspace.get('home')},
  restart(){workspace.close();workspace=init();workspace.pump()}};
}
const params=()=>({action:'start',agents:['codex','claude','gemini'],topic:'Workshop',budget:5,lead:'codex',nonce:randomUUID()});
const steps=[{agent:'claude',brief:'Compute cost'},{agent:'gemini',brief:'Check timing',needs:['claude']}];
const good=JSON.stringify({steps});
const ctrl=(id,action,extra)=>({id,action,nonce:randomUUID(),...extra});
const bad=fn=>assert.throws(fn,e=>e.public===true);
const reply=(f,i,text)=>f.calls[i].finish(text);
const pump=async f=>{await flush();f.w.pump();await flush()};
test('autonomous handoff: bounded delegation, role isolation, help, source attribution and final result',async t=>{
 const f=fixture(t),a=f.home.flows,req=params();
 req.urls=['https://example.org/test'];req.web=true;
 a.read=async urls=>[{url:urls[0],title:'Example',text:'source data'}];
 const {id}=a.act(req);
 await pump(f);assert.equal(f.calls.length,1);assert.match(f.calls[0].context,/source data/);
 reply(f,0,'Plan: '+good);await pump(f);assert.equal(f.calls.length,2);
 assert.equal(f.calls[1].agent,'claude');reply(f,1,'Budget is 50');await pump(f);
 assert.equal(f.calls[2].agent,'gemini');assert.match(f.calls[2].context,/Budget is 50/);
 reply(f,2,'20 min\n[ASK:claude] Is that affordable?');await pump(f);
 assert.match(f.calls[3].instruction,/affordable/);reply(f,3,'Yes\n[ASK:gemini] more');await pump(f);
 assert.equal(f.calls[4].agent,'codex');assert.match(f.calls[4].context,/Yes/);
 reply(f,4,'Final answer');await pump(f);
 const out=a.view(a.get(id));assert.equal(out.status,'done');assert.equal(out.used,5);
 assert.equal(out.steps.at(-1).text,'Final answer');assert.ok(out.steps.every(s=>s.outputId));
 assert.equal(a.act(req).id,id);assert.equal(f.calls.length,5);bad(()=>a.act({...req,budget:9}));
 f.restart();assert.equal(f.home.flows.act(req).status,'done');assert.equal(f.calls.length,5);
});
test('untrusted plan cannot add a member, a URL, a cycle, or private files; manual correction does not re-plan',async t=>{
 const req=params(),f=fixture(t),a=f.home.flows;
 for(const list of [[steps[0],steps[0]],[steps[0],{agent:'unknown',brief:'x'}],[{...steps[0],needs:['gemini']},steps[1]]]){
  bad(()=>plan(JSON.stringify({steps:list}),req));
 }
 bad(()=>a.act({...req,urls:['https://example.org']}));
 bad(()=>a.act({...req,urls:['https://127.0.0.1/'],web:true}));
 const {id}=a.act(req);await pump(f);reply(f,0,'invalid plan');await pump(f);
 assert.equal(a.get(id).status,'error');assert.equal(f.calls.length,1);
 a.act(ctrl(id,'resume',{plan:steps,note:'Allow a 5 minute break.'}));await pump(f);
 assert.match(f.calls[1].instruction,/5 minute/);assert.equal(f.calls.length,2);
 const cid=a.get(id).steps[1].taskId;bad(()=>f.home.control({action:'stop',id:cid}));
 a.act(ctrl(id,'stop'));await pump(f);assert.equal(a.get(id).status,'stopped');assert.equal(f.calls.length,2);
});
test('hard cap reserves synthesis; invalid and surplus help requests cannot extend it',async t=>{
 const f=fixture(t),a=f.home.flows,req={...params(),budget:4};
 const {id}=a.act(req);await pump(f);
 reply(f,0,JSON.stringify({steps:steps.map(s=>({...s,needs:[]}))}));await pump(f);
 assert.equal(f.calls.length,3);
 reply(f,1,'Check\n[ASK:gemini] more');reply(f,2,'OK\n[ASK:external] do it');await pump(f);
 const out=a.view(a.get(id));assert.equal(out.skipped.length,2);assert.equal(out.used,4);
 assert.equal(f.calls[3].agent,'codex');reply(f,3,'done');await pump(f);assert.equal(a.get(id).status,'done');
});
test('interrupted plans never auto-resend; one authorised retry is idempotent and uses one slot',async t=>{
 const f=fixture(t),req=params(),{id}=f.home.flows.act(req);
 await pump(f);f.restart();await pump(f);
 const a=f.home.flows,row=a.view(a.get(id));
 assert.equal(row.status,'error');assert.equal(f.calls.length,1);bad(()=>a.act(ctrl(id,'resume')));
 const {runId,taskId}=row.steps[0],retry=ctrl(id,'retry',{runId,taskId});
 const prior=a.queue.act;a.queue.act=()=>{throw Error('test refusal')};
 assert.throws(()=>a.act(retry));assert.equal(a.view(a.get(id)).used,1);a.queue.act=prior;
 a.act(retry);a.act(retry);await pump(f);assert.equal(f.calls.length,2);
 assert.equal(a.view(a.get(id)).used,2);
 reply(f,1,good);await pump(f);assert.equal(f.calls.length,3);
});
test('pause blocks undispatched steps, survives restart and allows supplementary notes',async t=>{
 const f=fixture(t),a=f.home.flows,{id}=a.act(params());await pump(f);
 a.act(ctrl(id,'pause'));reply(f,0,good);await pump(f);assert.equal(f.calls.length,1);
 f.restart();await pump(f);assert.equal(f.calls.length,1);
 f.home.flows.act(ctrl(id,'resume',{note:'No extra cost'}));await pump(f);
 assert.match(f.calls[1].instruction,/No extra cost/);
});
test('a public page failure calls no model and does not retry on its own',async t=>{
 const f=fixture(t),a=f.home.flows;let attempts=0;
 a.read=async()=>{attempts++;throw Error('PRIVATE DATA')};
 const {id}=a.act({...params(),web:true,urls:['https://example.org/']});
 await pump(f);await pump(f);assert.equal(f.calls.length,0);assert.equal(attempts,1);
 assert.equal(a.get(id).status,'error');assert.doesNotMatch(a.get(id).error,/PRIVATE/);
});
test('MCP: flow is read-only, auto requires specific consent and never takes URLs or extra paths',()=>{
 const input={agents:['codex','gemini'],lead:'codex',budget:4,topic:'topic',confirmed:true,requestId:'example25'};
 assert.equal(argv('hub_auto',input),null);assert.equal(argv('hub_auto',{...input,urls:[]},true),null);
 assert.equal(argv('hub_auto',{...input,lead:'claude'},true),null);assert.equal(argv('hub_auto',{...input,confirmed:false},true),null);
 assert.equal(argv('hub_auto',input,true)[0],'auto');assert.deepEqual(argv('hub_flow',{requestId:input.requestId}),['flow','--request-id','example25']);
});
test('the selected dependency and synthesis retain long reports and whole source excerpts',async t=>{
 const f=fixture(t),a=f.home.flows,req=params();
 req.urls=['https://example.org/test','https://example.org/two'];req.web=true;
 const sources=req.urls.map((url,i)=>({url,title:'期刊'.repeat(75)+'第'+i+'篇',text:'素材'.repeat(577)+'原文'+i}));
 const body=i=>'甲'.repeat(5000)+'关键例外'+i+'\n乙'.repeat(2750)+'结论'+i;
 a.read=async()=>sources;
 const {id}=a.act(req);await pump(f);
 reply(f,0,good);await pump(f);reply(f,1,body(1));await pump(f);
 assert.ok(f.calls[2].context.includes(body(1)));assert.doesNotMatch(f.calls[2].context,/Workshop/);
 reply(f,2,body(2));await pump(f);
 assert.equal(f.calls[3].agent,'codex');assert.ok(f.calls[3].context.includes(body(1)));assert.ok(f.calls[3].context.includes(body(2)));
 for(const c of f.calls){
  for(const x of sources){assert.ok(c.context.includes(x.title));assert.ok(c.context.includes(x.text));assert.ok(!c.context.includes(x.url))}
  assert.doesNotMatch(c.context,/…/)
 }
 reply(f,3,'Done');await pump(f);assert.equal(a.get(id).status,'done');
});

test('a restart keeps the time and diagnosis of an unchanged error without a new dispatch',async t=>{
 const f=fixture(t),{id}=f.home.flows.act(params());
 await pump(f);reply(f,0,'invalid plan');await pump(f);
 const before=structuredClone(f.home.flows.get(id));assert.equal(before.status,'error');
 await new Promise(resolve=>setTimeout(resolve,15));
 f.restart();await pump(f);
 assert.deepEqual(f.home.flows.get(id),before);
 assert.equal(f.calls.length,1);
});

test('incomplete materials halt autonomous dependencies and preserve the original report',async t=>{
 const f=fixture(t),a=f.home.flows;
 const {id}=a.act(params());await pump(f);
 reply(f,0,good);await pump(f);
 assert.equal(f.calls[1].agent,'claude');
 const report='> [材料不全] 缺少预估费用表。';
 reply(f,1,report);await pump(f);
 const row=a.view(a.get(id));assert.equal(row.status,'error');assert.match(row.error,/材料不全/);
 assert.equal(row.steps[1].text,report);assert.equal(row.steps[1].outputId,null);
 assert.equal(f.calls.length,2);bad(()=>a.act(ctrl(id,'resume')));
 f.restart();assert.equal(f.calls.length,2);assert.equal(f.home.flows.get(id).status,'error')
});


test('Claude lead, no handoff: Codex resumes only the failed task with paged workspace text; successful peer is not billed twice',async t=>{
 const f=fixture(t),rt=f.home,a=rt.flows;
 const req={...params(),lead:'claude',budget:5};const {id}=a.act(req);
 reply(f,0,JSON.stringify({steps:[{agent:'codex',brief:'verify'},{agent:'gemini',brief:'parallel'}]}));await pump(f);
 reply(f,1,'【材料不全】please attach');reply(f,2,'peer complete');await pump(f);
 const before=a.view(a.get(id));assert.equal(before.status,'error');assert.equal(before.used,3);assert.equal(before.handoff,false);
 const lead='claude',bytes=Buffer.from('文'.repeat(81000)+'END');
 const upload=await rt.relay.action({action:'begin',lead,name:'data.txt',size:bytes.length},rt);
 await rt.relay.chunk(lead,upload.id,0,bytes);await rt.relay.action({action:'finish',id:upload.id,lead},rt);
 const {taskId,runId,agent}=before.steps[1];
 const patch={id,taskId,runId,agent,nonce:randomUUID(),relayIds:[upload.id],note:'only target',requireFull:true};
 bad(()=>rt.supplement({...patch,id:taskId}));bad(()=>rt.supplement({...patch,agent:'claude'}));
 bad(()=>rt.supplement({...patch,relayIds:['w-0000000000000000']}));assert.equal(a.view(a.get(id)).used,3);
 const resumed=rt.supplement(patch);assert.equal(resumed.used,4);assert.equal(resumed.steps[1].taskId,taskId);
 assert.deepEqual(resumed.steps[2],{...before.steps[2],reviewed:true});assert.equal(rt.supplement(patch).used,4);
 for(let i=0;i<70&&f.calls.length<4;i++){await new Promise(r=>setTimeout(r,4));await pump(f)}
 const c=f.calls[3];assert.equal(c.agent,'codex');assert.equal(c.requireFull,true);assert.match(c.context,/only target/);
 assert.equal(c.lead,'claude');assert.equal(c.relay.inputs[0].id,upload.id);
 const {evidence}=require('./full-read.cjs').preflight({...c,verify:true});
 assert.equal(evidence[0].mode,'pages');c.onPages([{index:1,size:bytes.length,through:bytes.length}]);
 c.onUsage({input:59,output:12,cached:17});c.finish('verified',{readEvidence:evidence});
 await pump(f);assert.equal(f.calls.length,5);const summary=f.calls[4];
 assert.equal(summary.agent,'claude');assert.equal(summary.requireFull,false);assert.equal(summary.relay,undefined);
 assert.match(summary.context,/verified/);assert.match(summary.context,/peer complete/);assert.doesNotMatch(summary.context,/文文文|only target|please attach/);
 summary.finish('summary');await pump(f);
 const done=a.view(a.get(id));assert.equal(done.status,'done');assert.equal(done.used,5);assert.equal(done.steps[1].usage.input,59);
 assert.deepEqual(done.steps[1].readEvidence,evidence);assert.equal(done.steps[1].pageReads[0].through,bytes.length);
 f.restart();assert.equal(f.home.flows.fault,false);assert.equal(f.home.supplement(patch).status,'done');assert.equal(f.calls.length,5);
});
test('simultaneous material failures are isolated and the graph continues after both targeted runs succeed',async t=>{
 const f=fixture(t),a=f.home.flows,{id}=a.act({...params(),budget:6});
 reply(f,0,JSON.stringify({steps:steps.map(s=>({...s,needs:[]}))}));await pump(f);
 reply(f,1,'【材料不全】A');reply(f,2,'【材料不全】B');await pump(f);
 const make=(c,note)=>({id,taskId:c.taskId,runId:c.runId,agent:c.agent,note,nonce:randomUUID()});
 const p1=make(f.calls[1],'privateA'),p2=make(f.calls[2],'privateB');
 const v1=f.home.supplement(p1);assert.equal(v1.used,4);assert.equal(v1.status,'error');
 assert.match(f.calls[3].context,/privateA/);reply(f,3,'A solved');await pump(f);
 const v2=f.home.supplement(p2);assert.equal(v2.used,5);assert.equal(v2.status,'running');
 assert.match(f.calls[4].context,/privateB/);assert.doesNotMatch(f.calls[4].context,/privateA/);
 reply(f,4,'B solved');await pump(f);
 assert.equal(f.calls.length,6);assert.doesNotMatch(f.calls[5].context,/privateA|privateB/);
 reply(f,5,'ok');await pump(f);assert.equal(a.get(id).status,'done');assert.equal(f.home.supplement(p1).used,6)
});

test('queued and cancelled steps reserve budget without reporting a model call',async t=>{
 const f=fixture(t);f.offline.add('codex');
 const a=f.home.flows,row=a.act(params());
 assert.equal(row.used,0);assert.equal(f.calls.length,0);assert.equal(row.steps[0].status,'queued');
 const stopped=a.act(ctrl(row.id,'stop'));assert.equal(stopped.used,0);
 f.offline.clear();await pump(f);f.restart();await pump(f);
 assert.equal(f.calls.length,0);assert.equal(f.home.flows.view(f.home.flows.get(row.id)).used,0)
});
test('a supplementary retry queued while disconnected survives restart without replay or duplicate billing',async t=>{
 const f=fixture(t),a=f.home.flows,{id}=a.act(params());
 reply(f,0,good);await pump(f);reply(f,1,'【材料不全】missing paragraph');await pump(f);
 const {taskId,runId,agent}=f.calls[1];
 const patch={id,taskId,agent,runId,nonce:randomUUID(),note:'Approved paragraph'};
 f.offline.add(agent);
 const held=f.home.supplement(patch);assert.equal(held.used,2);
 assert.equal(held.steps[1].status,'queued');assert.equal(f.calls.length,2);
 f.restart();f.offline.clear();await pump(f);
 assert.equal(f.home.supplement({...patch}).status,'paused');
 bad(()=>f.home.supplement({...patch,note:'different'}));
 assert.equal(f.calls.length,2);
 const resumed=f.home.flows.act(ctrl(id,'resume'));assert.equal(resumed.used,3);
 assert.equal(f.calls.length,3);assert.equal(f.calls[2].taskId,taskId);assert.equal(f.calls[2].runId,held.steps[1].runId);
 assert.match(f.calls[2].context,/Approved paragraph/);
 reply(f,2,'answer A');await pump(f);reply(f,3,'answer B');await pump(f);reply(f,4,'final');await pump(f);
 assert.equal(f.home.supplement(patch).used,5);assert.equal(f.calls.length,5);
 assert.equal(f.home.flows.get(id).status,'done')
});
test('saving an asynchronous failure twice cannot terminate an unrelated project',async t=>{
 const f=fixture(t),a=f.home.flows;
 const other=f.w.get(f.home.changed({action:'create',name:'Independent',members:agents}).id);
 a.read=async()=>{throw Error('synthetic connection loss')};
 const {id}=a.act({...params(),web:true,urls:['https://example.org/']});
 a.save=()=>{throw Error('synthetic storage outage')};
 await pump(f);assert.equal(a.pending.size,0);assert.equal(a.fault,true);assert.equal(a.get(id).status,'error');
 assert.match(a.get(id).error,/保存失败/);bad(()=>a.act(params()));
 const next=other.flows.act(params());assert.equal(next.used,1);assert.equal(f.calls.length,1);assert.equal(next.steps[0].taskId,f.calls[0].taskId)
});
test('cancelling an initial lookup before its callback starts avoids invoking the reader',async t=>{
 const f=fixture(t),a=f.home.flows;
 let reads=0;a.read=async()=>{reads++;return []};
 const {id}=a.act({...params(),web:true,urls:['https://example.org/']});a.act(ctrl(id,'stop'));
 await pump(f);assert.equal(reads,0);assert.equal(a.pending.size,0);assert.equal(f.calls.length,0)
});

test('a dashboard reverse index agrees with the original owner lookup and expires between snapshots',()=>{
 const a={id:'first',steps:[{taskId:'shared'},{taskId:null},{taskId:'old'}]},
       b={id:'second',steps:[{taskId:'shared'},{taskId:'latest'}]};
 const flows=Object.create(Flows.prototype);
 flows.records=new Map([[a.id,a],[b.id,b]]);
 const index=flows.owners();
 for(const id of ['old','latest','shared','unassigned'])assert.equal(index.get(id),flows.owner(id));
 assert.equal(index.get('shared'),'first');assert.equal(index.size,3);
 a.steps[1].taskId='new';a.steps[2].taskId=null;
 const fresh=flows.owners();
 assert.equal(fresh.get('old'),undefined);assert.equal(fresh.get('new'),'first');
 assert.equal(index.get('old'),'first');assert.equal(index.get('new'),undefined)
});
