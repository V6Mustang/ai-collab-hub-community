'use strict';
// All routes, heartbeat files and answer receipts are synthetic. The sidecar
// itself is never launched, and no installed connector is read.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {setTimeout:wait}=require('node:timers/promises');
const {Antigravity}=require('./ag.cjs');
const {Queue}=require('./queue.cjs');
const {Files}=require('./files.cjs');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const write=(file,body)=>fs.writeFileSync(file,JSON.stringify(body));
const sha=data=>createHash('sha256').update(data).digest('hex');
const now=()=>new Date().toISOString();
function fixture(t){
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(base,'hub-recover-'));
 const meta=p.join(root,'reports'),exchange=p.join(root,'exchange'),dir=p.join(root,'project');
 const code=p.join(root,'hub-sidecar.cjs'),routesFile=p.join(root,'routes.local.json');
 const ids=()=>fs.readdirSync(meta).filter(s=>/^h-/.test(s));
 const routes={claude:{recipient:randomUUID(),model:'claude-fixture'},gemini:{recipient:randomUUID(),model:'gemini-fixture'}};
 const project=randomUUID(),queues=[],runs=[];
 for(const folder of [meta,exchange,dir])fs.mkdirSync(folder);
 fs.copyFileSync(p.join(__dirname,'connector','hub-sidecar.cjs'),code);
 write(routesFile,{projectId:project,routes});
 const heartbeat=at=>write(p.join(meta,'online.json'),{at,version:3,build:sha(fs.readFileSync(code)).slice(0,16),project});
 heartbeat(now());
 const files=new Files(dir);
 const open=(timeout=1500)=>{
  const ag=new Antigravity({root,timeout,interval:3});
  const queue=new Queue({root:dir,files,online:()=>true,run:x=>{runs.push(x.runId);return ag.run(x)},recover:x=>ag.recover(x)});
  queues.push(queue);
  return queue
 };
 const taskFile=id=>p.join(dir,'tasks',id+'.json');
 function submit(q,agent='gemini'){
  const task=q.create({agents:[agent],topic:'Check the draft',instructions:{[agent]:'tone only'}});
  const run=task.jobs[0].runId;
  const {id}=read(taskFile(task.id)).recovery[agent].proof;
  const d=n=>p.join(meta,id,n+'1.json'),x=n=>p.join(exchange,id,n+'1.json');
  const {digest}=read(d('bound')),c=read(x('c'));
  const r=routes[agent];
  assert.equal(sha(fs.readFileSync(x('c'))),digest);
  const attempt={id,round:1,at:now(),method:'send-message',sha256:digest};
  const sent={id,round:1,at:now(),method:'send-message',route:agent,ok:true,exit:0,recipient:r.recipient,requestedModel:r.model};
  write(d('attempt'),attempt);write(d('sent'),sent);
  const answer=(text='Late reply',more={})=>write(x('a'),{text,token:c.token,...more});
  return {run,task,id,d,x,c,attempt,sent,answer,recover:queue=>queue.recover(task.id,agent,run)}
 }
 t.after(()=>{
  for(const q of queues)q.shutdown();
  assert.equal(p.dirname(root),base);assert.equal(fs.realpathSync.native(root),root);
  assert.match(p.basename(root),/^hub-recover-\w{6}$/);
  fs.rmSync(root,{recursive:true,force:false});
 });
 return {open,submit,taskFile,ids,files,routes,project,heartbeat,runs,routesFile,root,meta,exchange}
}
async function settle(q,id){
 for(let i=0;i<200;i++){
  if(q.get(id).status!=='running')return q.get(id);
  await wait(8)
 }
 assert.fail('mock adapter did not settle')
}
function denied(fn,pattern){
 assert.throws(fn,e=>e.public===true&&pattern.test(e.message)&&!/[a-f0-9]{16}|\.json|[\\/]/i.test(e.message));
}
test('late text on a timed-out run is restored without dispatch, redacted and idempotent after reload',async t=>{
 const f=fixture(t),q=f.open(45),r=f.submit(q);
 const task=await settle(q,r.task.id);
 assert.equal(task.status,'error');assert.match(task.jobs[0].error,/超时/);
 denied(()=>r.recover(q),/尚未收到/);
 const content='🐳'.repeat(5094);
 const secrets=[r.id,r.c.token,f.project,f.routes.claude.recipient,f.routes.gemini.recipient];
 r.answer(content+' '+secrets.join(' '),{model:'Gemini Alpha'});
 const original=fs.readFileSync(r.x('a'));
 q.shutdown();f.heartbeat(new Date(0).toISOString());
 const next=f.open(),restored=r.recover(next);
 assert.equal(restored.status,'done');assert.equal(restored.jobs[0].runId,r.run);
 assert.equal(restored.jobs[0].source,'self-report');assert.equal(restored.jobs[0].model,'Gemini Alpha');
 assert.equal(restored.jobs[0].text,content+' '+secrets.map(()=>'[已隐去]').join(' '));
 assert.equal(restored.jobs[0].error,'');assert.match(restored.jobs[0].note,/恢复.*未重发/);
 const publicData=JSON.stringify([restored,next.list(),next.summaries(),f.files.list()]);
 for(const x of [...secrets,'recovery','proof',r.attempt.sha256])assert(!publicData.includes(x));
 assert.deepEqual(r.recover(next),restored);
 next.shutdown();
 const again=f.open();
 assert.equal(again.unreadable,0);assert.deepEqual(r.recover(again),restored);
 assert.deepEqual(f.runs,[r.run]);assert.deepEqual(f.ids(),[r.id]);
 assert.equal(f.files.list().length,1);
 assert.equal(f.files.list()[0].id,restored.jobs[0].outputId);
 assert.deepEqual(fs.readFileSync(r.x('a')),original);
});
test('recovery requires a terminal task, explicit original member and run, and never accepts generic actions',async t=>{
 const f=fixture(t),q=f.open(),r=f.submit(q,'claude'),id=r.task.id;
 denied(()=>r.recover(q),/结束/);
 q.act({id,action:'stop'});await wait(5);
 r.answer('submitted before cancellation');
 denied(()=>q.act({action:'recover',id,agent:'claude',runId:r.run}),/无效/);
 denied(()=>q.recover(id,'claude'),/编号/);
 denied(()=>q.recover(id,'gemini',r.run),/编号/);
 denied(()=>q.recover(id,'codex',r.run),/普通文字/);
 q.act({id,action:'archive'});denied(()=>r.recover(q),/归档/);
 q.act({id,action:'restore'});assert.equal(r.recover(q).jobs[0].status,'done');
 assert.equal(f.runs.length,1);
});
test('persisted interrupted run checks each receipt and refuses cross-task, changed binding, token, file and payload mismatches',async t=>{
 const f=fixture(t),q=f.open(),r=f.submit(q);
 q.shutdown();await wait(5);r.answer();
 const next=f.open();
 assert.equal(next.get(r.task.id).status,'interrupted');
 const unchanged=read(f.taskFile(r.task.id));
 const edit=(file,patch,re)=>{
  const before=fs.readFileSync(file);
  if(patch===null)fs.unlinkSync(file);
  else if(Buffer.isBuffer(patch))fs.writeFileSync(file,patch);
  else write(file,{...read(file),...patch});
  denied(()=>r.recover(next),re);
  assert.deepEqual(read(f.taskFile(r.task.id)),unchanged);
  assert.equal(f.files.list().length,0);
  fs.writeFileSync(file,before)
 };
 edit(r.d('sent'),null,/凭证/);
 edit(r.d('attempt'),{round:2},/不匹配/);
 edit(r.d('attempt'),{sha256:'a'.repeat(64)},/不匹配/);
 edit(r.d('bound'),{route:'claude'},/绑定/);
 edit(r.d('sent'),{requestedModel:'claude-fixture'},/不匹配/);
 edit(r.d('sent'),{id:'h-1111111111111111'},/不匹配/);
 edit(r.d('sent'),{recipient:f.routes.claude.recipient},/不匹配/);
 edit(r.d('sent'),{research:true},/不匹配/);
 edit(r.d('sent'),{ok:false},/确认/);
 edit(f.routesFile,{projectId:randomUUID()},/绑定/);
 edit(r.x('c'),{topic:'different'},/材料/);
 edit(r.x('a'),{token:'another'},/轮次/);
 edit(r.x('a'),{extra:'spoofed field'},/格式/);
 edit(r.x('a'),{text:'超'.repeat(12001)},/12000/);
 edit(r.x('a'),Buffer.alloc(160001),/160000/);
 edit(r.x('a'),Buffer.from([0xff,0xfe,0xff]),/格式/);
 write(r.d('relay'),{});denied(()=>r.recover(next),/原件/);fs.unlinkSync(r.d('relay'));
 const alias=r.x('a')+'.alias';
 fs.linkSync(r.x('a'),alias);denied(()=>r.recover(next),/安全/);fs.unlinkSync(alias);
 assert.equal(r.recover(next).status,'done');
 assert.equal(f.runs.length,1);
});
test('an invalid original remains invalid and cannot be silently swapped for a different answer',async t=>{
 const f=fixture(t),q=f.open(),r=f.submit(q);
 r.answer('This is a rejected receipt',{token:'wrong'});
 assert.equal((await settle(q,r.task.id)).status,'error');
 denied(()=>r.recover(q),/轮次/);
 r.answer('replacement');
 denied(()=>r.recover(q),/替换/);
 assert.equal(f.runs.length,1);assert.equal(f.files.list().length,0);
});
test('legacy tasks remain readable without guessing by topic or agent; changed run or content cannot consume an old answer',async t=>{
 const f=fixture(t),q=f.open(),r=f.submit(q);
 q.shutdown();await wait(5);r.answer();
 const file=f.taskFile(r.task.id);
 const source=read(file);
 for(const mutation of ['legacy','topic','run']){
  const copy=structuredClone(source);
  if(mutation==='legacy')delete copy.recovery;
  if(mutation==='topic')copy.topic='unrelated request';
  if(mutation==='run')copy.jobs[0].runId='r-0123456789abcdef';
  write(file,copy);
  const next=f.open();assert.equal(next.unreadable,0);
  denied(()=>next.recover(copy.id,'gemini',copy.jobs[0].runId),/凭证/);
  next.shutdown();
 }
 assert.equal(f.runs.length,1);assert.equal(f.files.list().length,0);
});
test('retry replaces the failed run and invalidates its proof even with an identical prompt',async t=>{
 const f=fixture(t),q=f.open(32),r=f.submit(q);
 await settle(q,r.task.id);r.answer();
 const again=q.act({id:r.task.id,action:'retry',agent:'gemini',runId:r.run});
 await settle(q,r.task.id);
 denied(()=>r.recover(q),/编号/);
 denied(()=>q.recover(r.task.id,'gemini',again.jobs[0].runId),/凭证/);
 assert.deepEqual(f.runs,[r.run,again.jobs[0].runId]);
 assert.equal(f.files.list().length,0);
});
test('crash after file creation reuses only the intact matching original markdown',async t=>{
 const f=fixture(t),q=f.open(),r=f.submit(q);
 q.shutdown();await wait(5);r.answer();
 const filename='gemini-'+r.task.id.slice(2,10)+'-'+r.run.slice(2,10)+'.md';
 const {id}=f.files.add(filename,Buffer.from('Late reply'),{owner:'gemini',taskId:r.task.id,runId:r.run});
 const next=f.open();
 assert.equal(r.recover(next).jobs[0].outputId,id);
 assert.equal(f.files.list().length,1);
});
test('authenticated recovery endpoint never trusts a caller-supplied receipt or dispatches a request',async t=>{
 const {start}=require('./hub.cjs');
 const f=fixture(t),ag=new Antigravity({root:f.root,timeout:35,interval:2});
 const drivers={
  classic:'conflict',check:async()=>{},agents:()=>({gemini:{online:true}}),
  run(arg){f.runs.push(arg.runId);return ag.run(arg)},recover(arg){return ag.recover(arg)}
 };
 const app=await start({port:0,root:p.join(f.root,'isolated-panel'),drivers});
 try{
  const headers={'x-ai-hub-panel':'2',origin:app.origin};
  const request=async (url,data,extra={})=>{
   const res=await fetch(app.origin+url,{headers:{...headers,...extra},method:data?'POST':'GET',
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(5000)});
   return {status:res.status,body:await res.json()}
  };
  const {body:state}=await request('/api/state');
  headers['x-ai-hub-token']=state.key;headers['content-type']='application/json';
  const created=await request('/api/tasks',{agents:['gemini'],topic:'original',nonce:randomUUID()});
  assert.equal(created.status,201);
  const id=created.body.id,runId=created.body.jobs[0].runId;
  const body={id,runId,agent:'gemini',proof:{id:'h-0000000000000000'},text:'fake answer'};
  const [key]=f.ids(),d=p.join(f.meta,key),x=p.join(f.exchange,key);
  const marker=read(p.join(d,'bound1.json')),c=read(p.join(x,'c1.json'));
  const direct={id:key,round:1,at:now(),method:'send-message'};
  write(p.join(d,'attempt1.json'),{...direct,sha256:marker.digest});
  write(p.join(d,'sent1.json'),{...direct,route:'gemini',ok:true,exit:0,
   requestedModel:f.routes.gemini.model,recipient:f.routes.gemini.recipient});
  await wait(90);
  assert.equal((await request('/api/tasks/'+id)).body.status,'error');
  assert.equal((await request('/api/recover',body,{'x-ai-hub-token':'invalid'})).status,403);
  assert.equal((await request('/api/action',{...body,action:'recover'})).status,400);
  assert.equal((await request('/api/recover',body)).status,400);
  write(p.join(x,'a1.json'),{token:c.token,text:'verified reply'});
  const clean={id,runId,agent:'gemini'};
  const [first,second]=await Promise.all([request('/api/recover',clean),request('/api/recover',clean)]);
  assert.equal(first.status,200);assert.deepEqual(second,first);
  assert.equal(first.body.jobs[0].text,'verified reply');
  const panel=(await request('/api/state')).body;
  assert.equal(panel.files.length,1);
  for(const value of [c.token,key,marker.digest,f.routes.gemini.recipient])assert(!JSON.stringify(panel).includes(value));
  assert.deepEqual(f.runs,[runId]);assert.deepEqual(f.ids(),[key]);
 }finally{app.close()}
});

test('incomplete materials from an authenticated reply or a late recovery remain rejected and redacted',async t=>{
 for(const late of [false,true]){
  const f=fixture(t),q=f.open(late?45:1500),r=f.submit(q,late?'claude':'gemini');
  if(late)await settle(q,r.task.id);
  const report='[REPLY:#1] **[MISSING_MATERIALS]** missing sheet 3, token=';
  r.answer(report+r.c.token);
  if(!late)await settle(q,r.task.id);
  denied(()=>r.recover(q),/材料不全/);
  const check=queue=>{
   const j=queue.get(r.task.id).jobs[0];
   assert.equal(j.status,'error');assert.match(j.error,/材料不全/);
   assert.equal(j.text,report+'[已隐去]');assert.equal(j.outputId,null);
   assert.equal(f.files.list().length,0);assert.equal(f.runs.length,1);
  };
  check(q);q.shutdown();
  const reopened=f.open();r.answer('a replacement answer');
  denied(()=>r.recover(reopened),/材料不全/);check(reopened)
 }
});
