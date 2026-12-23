'use strict';
// Real loopback HTTP, isolated workspace, no external adapters.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {setTimeout:wait}=require('node:timers/promises');
const {start}=require('./hub.cjs');
const names=['codex','claude','gemini'];
const ask=(agent='codex')=>({agents:[agent],topic:'合成测试',nonce:randomUUID()});
async function fixture(t,answer=()=>({text:'仅测试回复',model:'mock',source:'local'})){
 const parent=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(parent,'hub-agent-api-'));
 const calls=[];
 let app,key;
 const drivers={classic:'idle',check:async()=>{},
  agents:()=>Object.fromEntries(names.map(a=>[a,{online:true,vision:true,relay:true,privateStatus:'mock-driver-private'}])),
  run:arg=>{calls.push(arg);return answer(arg,calls.length)}
 };
 t.after(()=>{
  app?.close();
  assert.equal(path.dirname(root),parent);
  assert.match(path.basename(root),/^hub-agent-api-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);
  fs.rmSync(root,{recursive:true,force:true});
 });
 async function req(route,payload,extra={}){
  const post=payload!==undefined;
  const headers={origin:app.origin,'x-ai-hub-panel':'2',connection:'close',
   ...(post?{'x-ai-hub-token':key,'content-type':'application/json'}:{}),...extra};
  const res=await fetch(app.origin+'/api/'+route,{method:post?'POST':'GET',headers,redirect:'error',
   body:Buffer.isBuffer(payload)?payload:JSON.stringify(payload),signal:AbortSignal.timeout(5000)});
  return {code:res.status,body:await res.json()}
 }
 async function restart(){
  app?.close();app=await start({port:0,drivers,root});
  const page=(await req('agent')).body;
  assert.deepEqual(Object.keys(page).sort(),['agents','classic','key','rev','rulesEnabled']);
  assert.match(page.key,/^[0-9a-f]{64}$/);
  key=page.key;
 }
 async function upload(name,content){
  const result=await req('files',Buffer.from(content),{'x-ai-hub-name':encodeURIComponent(name),'content-type':'application/octet-stream'});
  assert.equal(result.code,201);
  return result.body.id;
 }
 await restart();
 return {calls,req,upload,restart,root};
}

test('concurrent create and restart reuse a durable receipt, including an interrupted task',async t=>{
 const {req,calls,restart}=await fixture(t,({signal})=>new Promise(resolve=>{
  signal.addEventListener('abort',()=>resolve({text:'忽略'}),{once:true});
 }));
 const input={...ask(),instructions:{codex:'简短'},lead:'codex'};
 const lookup='request/'+input.nonce;
 assert.equal((await req(lookup)).code,404);
 const replies=await Promise.all([req('tasks',input),req('tasks',Object.fromEntries(Object.entries(input).reverse()))]);
 assert.deepEqual(replies.map(r=>r.code).sort(),[200,201]);
 assert.equal(calls.length,1);
 const {id}=replies[0].body;
 assert.equal(replies[1].body.id,id);
 assert.equal((await req(lookup)).body.status,'running');
 assert.ok(!JSON.stringify(calls).includes(input.nonce));
 await restart();
 const saved=(await req(lookup)).body;
 assert.equal(saved.status,'interrupted');
 assert.equal(saved.id,id);
 assert(!('requests' in saved));
 assert.deepEqual(await req('tasks',input),{code:200,body:saved});
 for(const delta of [{topic:'改题'},{instructions:{codex:'详述'}},{agents:['gemini']},{persona:true}]){
  assert.equal((await req('tasks',{...input,...delta})).code,409);
 }
 assert.equal(calls.length,1);
});

test('retry deduplication survives restart and cannot replay as another member or creation',async t=>{
 const {req,calls,restart}=await fixture(t,(_,i)=>{if(i===1)throw Error('test only');return {text:'补齐'}});
 const input=ask();
 const {id,jobs}= (await req('tasks',input)).body;
 const retry={action:'retry',id,agent:'codex',runId:jobs[0].runId,nonce:randomUUID()};
 assert.equal((await req('action',{...retry,nonce:input.nonce})).code,409);
 assert.equal((await req('action',{...retry,runId:undefined})).code,400);
 const first=await req('action',retry);
 assert.equal(first.code,200);assert.equal(calls.length,2);
 assert.notEqual(first.body.jobs[0].runId,retry.runId);
 await restart();
 const saved=(await req('request/'+retry.nonce)).body;
 assert.deepEqual(saved.retryOf,{agent:'codex',runId:retry.runId});
 assert.equal(saved.jobs[0].text,'补齐');
 assert.equal((await req('action',retry)).body.jobs[0].runId,first.body.jobs[0].runId);
 assert.equal((await req('action',{...retry,agent:'claude'})).code,409);
 assert.equal((await req('tasks',{...input,nonce:retry.nonce})).code,409);
 assert.equal(calls.length,2);
});

test('equivalent uploads replay only with matching bytes, name, origin, access and send flags',async t=>{
 const {req,calls,restart,upload}=await fixture(t);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const photo=await upload('image.png',png);
 const input={...ask(),fileIds:[photo],imageMode:'original'};
 const first=await req('tasks',input);
 assert.equal(first.code,201);
 await restart();
 const next=await upload('image.png',png);
 const again=await req('tasks',{...input,fileIds:[next]});
 assert.equal(again.code,200);
 assert.deepEqual(again.body.fileIds,[photo]);
 assert.equal((await req('tasks',{...input,fileIds:[next],imageMode:undefined})).code,409);
 assert.equal((await req('tasks',{...input,fileIds:[await upload('other.png',png)]})).code,409);
 assert.equal((await req('remove',{id:next})).code,200);
 assert.deepEqual((await req('files?id='+next)).body,{items:[],total:0,next:null});
 assert.equal((await req('tasks',{...input,fileIds:[next]})).code,409);
 const text={...ask(),fileIds:[await upload('a.md','a')]};
 assert.equal((await req('tasks',text)).code,201);
 assert.equal((await req('tasks',{...text,fileIds:[await upload('a.md','b')]})).code,409);
 const out=(await req('files?task='+first.body.id)).body.items[0];
 const reuse={...ask(),fileIds:[out.id]};
 assert.equal((await req('tasks',reuse)).code,201);
 assert.equal((await req('tasks',{...reuse,fileIds:[await upload(out.name,'仅测试回复')]})).code,409);
 assert.equal(calls.length,3);
});

test('lightweight routes enforce same-origin headers, project scope, pagination and filters',async t=>{
 const {req,calls,upload}=await fixture(t);
 const input=ask('gemini');
 const {id}=(await req('tasks',input)).body;
 assert.equal((await req('action',{id,action:'archive'})).code,200);
 const first=await upload('a.md','a');
 for(const agent of ['codex','claude','claude','claude','codex'])await req('tasks',ask(agent));
 for(const route of ['agent','list','files','request/'+input.nonce,'session/'+id]){
  assert.equal((await req(route,undefined,{'x-ai-hub-panel':'1'})).code,403);
  assert.equal((await req(route,undefined,{origin:'http://invalid.test'})).code,403);
  assert.equal((await req(route,undefined,{'sec-fetch-site':'cross-site'})).code,403);
 }
 for(const q of ['limit=0','limit=101','limit=-1','offset=1.1','agent=other','archived=maybe','id=bad','task=bad','limit=1&limit=2','extra=3']){
  assert.equal((await req('list?'+q)).code,400,q);
 }
 const page=(await req('list')).body;
 assert.equal(page.items.length,5);assert.equal(page.total,6);assert.equal(page.next,5);
 assert(!JSON.stringify(page).includes('仅测试回复'));
 const last=(await req('list?offset=5')).body;
 assert.equal(last.items[0].id,id);assert.equal(last.next,null);
 assert.deepEqual((await req('list?archived=true&agent=gemini&id='+id)).body.items,last.items);
 assert.equal((await req('list?archived=false&agent=claude&limit=1')).body.total,3);
 assert.equal((await req('files?agent=gemini&task='+id+'&archived=true')).body.total,1);
 assert.equal((await req('files?agent=user&id='+first)).body.total,1);
 assert.equal((await req('files?agent=gemini&archived=false')).body.total,0);
 assert.equal((await req('session/'+id)).body,null);
 const project=(await req('project',{action:'create',name:'第二项目',members:names})).body.id;
 const local='p/'+project+'/';
 assert.equal((await req(local+'request/'+input.nonce)).code,404);
 assert.equal((await req(local+'list')).body.total,0);
 const other=await req(local+'tasks',input);
 assert.equal(other.code,201);assert.notEqual(other.body.id,id);
 assert.equal((await req(local+'request/'+input.nonce)).body.id,other.body.id);
 assert.equal((await req('request/'+input.nonce)).body.id,id);
 assert.equal(calls.length,7);
});

test('planned reviews validate before dispatch, start once, and expose session only by root',async t=>{
 const {req,calls}=await fixture(t);
 const reviewPlan={rounds:1,moderator:'claude'};
 const spec={...ask(),agents:['claude','gemini'],reviewPlan};
 for(const change of [{agents:['claude']},{reviewPlan:{rounds:3,moderator:'claude'}},
   {reviewPlan:{rounds:1,moderator:'codex'}},{relayIds:[]},{imageMode:'original'},{toolMode:'image'}]){
  assert.equal((await req('tasks',{...spec,...change})).code,400);
 }
 assert.equal(calls.length,0);
 const root=await req('tasks',spec);
 assert.equal(root.code,201);assert.deepEqual(root.body.reviewPlan,reviewPlan);
 assert.equal((await req('tasks',{...spec,reviewPlan:{...reviewPlan,rounds:2}})).code,409);
 assert.equal((await req('tasks',spec)).code,200);
 for(let i=0;i<50;i++){
  const session=(await req('session/'+root.body.id)).body;
  if(session?.stage==='proposal')assert.deepEqual(session,{id:root.body.id,status:'running',stage:'proposal',round:0,currentId:null});
  else if(session){
   assert.equal(session.id,root.body.id);assert.equal(session.moderator,'claude');
   assert.equal(session.rounds,1);assert.equal(session.auto,true);
   assert.equal(calls.filter(c=>!c.review).length,2);
   return;
  }
  await wait(80);
 }
 assert.fail('automatic review did not start');
});

test('task and panel views keep receipt internals private, including after a restart',async t=>{
 const {calls,req,root,restart}=await fixture(t);
 const marker='mock-private-input';
 const input={...ask(),request:marker,requests:[marker],receipt:marker,retryOf:marker,inputs:{codex:marker}};
 const loaded=await req('tasks',input);
 const {id}=loaded.body;
 const record=JSON.parse(fs.readFileSync(path.join(root,'spaces','home','tasks',id+'.json'),'utf8'));
 assert.equal(record.requests.length,1);
 const [receipt]=record.requests;
 assert.equal(receipt.nonce,input.nonce);
 assert.match(receipt.digest,/^[a-f0-9]{64}$/);
 const hidden=[marker,'mock-driver-private',input.nonce,receipt.digest];
 function clean(x){
  const s=JSON.stringify(x);
  for(const needle of hidden)assert(!s.includes(needle),'private field escaped');
  assert(!/"(?:request|receipt|requests|nonce|retryOf)"\s*:/.test(s));
 }
 clean(loaded.body);
 async function inspect(){
  const state=(await req('state')).body;
  const minimal=(await req('agent')).body;
  assert.equal(state.key,minimal.key);
  assert.deepEqual(state.agents,minimal.agents);
  clean(state);clean(minimal);
  const task=(await req('tasks/'+id)).body;
  assert.deepEqual((await req('request/'+input.nonce)).body,task);
  assert.deepEqual((await req('tasks',input)).body,task);
  for(const route of ['tasks/'+id,'request/'+input.nonce,'session/'+id,'files','list','onboarding']){
   const data=(await req(route)).body;
   clean(data);
   assert(!JSON.stringify(data).includes(state.key));
  }
  const bad=await req('tasks',{...input,topic:'other'});
  assert.equal(bad.code,409);clean(bad);
  assert.equal((await req('tasks',input,{'x-ai-hub-token':'wrong'})).code,403);
  assert.equal((await req('tasks',input,{'sec-fetch-site':'cross-site'})).code,403);
  assert.equal((await req('tasks',input,{origin:'http://invalid.test'})).code,403);
  return state.key;
 }
 const previous=await inspect();
 assert.equal((await req('action',{action:'archive',id})).code,200);
 await restart();
 assert.notEqual(await inspect(),previous);
 assert.equal((await req('tasks',input,{'x-ai-hub-token':previous})).code,403);
 clean(calls);assert.equal(calls.length,1);
});

test('legacy history remains accessible, damaged or ambiguous receipts fail closed per project',async t=>{
 const {calls,req,root,restart}=await fixture(t);
 const project=(await req('project',{action:'create',name:'独立核验',members:names})).body.id;
 const input=ask(),saved=await req('tasks',input);
 const file=path.join(root,'spaces','home','tasks',saved.body.id+'.json');
 const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
 const write=record=>fs.writeFileSync(file,JSON.stringify(record));
 const legacy=read();
 delete legacy.requests;
 write(legacy);await restart();
 assert.equal((await req('tasks/'+saved.body.id)).body.jobs[0].text,'仅测试回复');
 assert.equal((await req('request/'+input.nonce)).code,404);
 const now=ask('claude'),newTask=await req('tasks',now);
 assert.equal(newTask.code,201);
 const copy=JSON.parse(fs.readFileSync(path.join(root,'spaces','home','tasks',newTask.body.id+'.json'),'utf8'));
 const [receipt]=copy.requests;
 write({...legacy,requests:[receipt]});await restart();
 assert.equal((await req('request/'+now.nonce)).code,503);
 assert.equal((await req('tasks',now)).code,503);
 write({...legacy,requests:[{...receipt,digest:'corrupt'}]});await restart();
 assert.equal((await req('request/'+now.nonce)).body.id,copy.id);
 assert.equal((await req('tasks',ask())).code,503);
 assert.equal(calls.length,2);
 assert.equal((await req('p/'+project+'/tasks',input)).code,201);
 assert.equal(calls.length,3);
});

test('an archived project permits receipt lookup without allowing new submissions or controls',async t=>{
 const {calls,req}=await fixture(t);
 const project=(await req('project',{action:'create',name:'归档核验',members:names})).body.id;
 const base='p/'+project+'/';
 const input=ask(),saved=await req(base+'tasks',input);
 assert.equal(saved.code,201);
 assert.equal((await req(base+'project',{action:'archive'})).code,200);
 assert.equal((await req(base+'request/'+input.nonce)).body.id,saved.body.id);
 assert.equal((await req(base+'tasks',input)).body.id,saved.body.id);
 assert.equal((await req(base+'tasks',ask())).code,400);
 assert.equal((await req(base+'action',{action:'archive',id:saved.body.id})).code,400);
 assert.equal((await req(base+'list')).body.items[0].archived,false);
 assert.equal(calls.length,1);
});
