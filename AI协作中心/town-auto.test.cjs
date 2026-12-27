'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto');
const {PassThrough}=require('node:stream'),{EventEmitter}=require('node:events');
const {launch}=require('./town-local.cjs'),{execute,proposal,nonce}=require('./town-go.cjs');
const {turn,models,createTeam}=require('./town-agy.cjs');
const {connect,origin,digest}=require('./town-link.cjs');
const handles=()=>crypto.randomBytes(16).toString('hex');
const all=['codex','claude','gemini'];
const key='fictional-request-01',input={goal:'Compose a starlit invitation',file:'星灯夜市.md'};
function mockDrivers(counter,offline){
 const sessionAdapters=Object.fromEntries(all.map((agent,i)=>{
  const name=['Codex','Claude','Gemini'][i],model='Fixture '+name,epoch=handles();
  return [agent,{name,max:1,textOnly:agent!=='codex',status:()=>({online:offline!==agent,model,epoch}),
   available:()=>true,release(){},close(){},async run({question,onSent,previous}){
    const key=previous?.key||handles(),route=digest(key).slice(0,8);
    onSent({route});
    counter.push({agent,question});
    return {model,route,answer:'# '+name+' '+counter.length,handle:{key}}
   }}]
 }));
 return {classic:'conflict',townDelivery:true,sessionAdapters,check:async()=>{},
  agents:()=>Object.fromEntries(all.map(a=>[a,{online:a!==offline}])),run:()=>assert.fail('Unexpected ordinary task')}
}
async function room(t,modify=x=>x){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'town-agent-check-')),counter=[];
 let app;
 const open=async()=>{
  app=await launch({dir,drivers:modify(mockDrivers(counter)),publish:true});
  const client=await connect(dir);
  assert.equal(client.address,app.server.origin);
  return client
 };
 const close=()=>{app?.server.close();app=null};
 t.after(()=>{close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:2})});
 return {dir,client:await open(),open,close,counter}
}
test('a single request produces one five-turn project and one verified file, including after reopening',async t=>{
 const a=await room(t),{client,counter}=a,request={client,action:'run',key,input,interval:15};
 const r=await execute(request);
 assert.equal(r.status,'done',r.error);assert.equal(r.received,5);assert.equal(r.confirmed,5);
 assert.equal(r.file.name,input.file);assert.equal(r.answer,'# Codex 5');
 assert.equal(r.file.sha256,digest(r.answer));assert.equal(r.models.claude,'Fixture Claude');
 assert.equal(counter.length,5);assert.match(counter[4].question,/Markdown/);
 assert.equal((await execute(request)).id,r.id);
 await assert.rejects(execute({...request,input:{goal:'Different'}}),/同一个请求编号/);
 assert.equal(counter.length,5);
 a.close();assert.equal(await connect(a.dir),null);
 const again=await a.open();
 const result=await execute({client:again,action:'result',key});
 assert.equal(result.file.sha256,r.file.sha256);
 assert.equal((await execute({...request,client:again})).id,r.id);assert.equal(counter.length,5)
});

test('save failure or interruption before file binding recovers at the desk without another dispatch',async t=>{
 const delivery=require('./town-delivery.cjs'),save=delivery.deliver;
 try{
  for(const interrupted of [false,true]){
   const a=await room(t),read=(action,client=a.client)=>execute({client,action,key,interval:5});
   delivery.deliver=(...args)=>{if(interrupted)save(...args);throw Error('simulated write error')};
   const run=await execute({client:a.client,action:'run',key,input,interval:5});
   assert.equal(run.status,'text_only');assert.equal(run.answer,'# Codex 5');
   assert.equal((await read('status')).status,'text_only');
   const {address}=a.client,base=address+'/api/p/home',headers={Origin:address,'X-AI-Hub-Panel':'2'};
   headers['X-AI-Hub-Token']=(await (await fetch(base+'/agent',{headers})).json()).key;
   const desk=async()=>await (await fetch(base+'/town/'+run.id+'/desk',{headers})).json();
   const post=data=>fetch(base+'/town/'+run.id+'/command',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(data)});
   const d=await desk();
   assert.equal(d.restore.name,input.file);assert(!d.take.some(x=>x.key===d.restore.key));
   const req={action:'restore-final',key:d.restore.key,nonce:crypto.randomUUID(),revision:d.revision};
   assert.equal((await post({...req,key:'s0',nonce:crypto.randomUUID()})).ok,false);
   assert.equal((await post({...req,nonce:crypto.randomUUID()})).ok,false);
   delivery.deliver=save;
   const out=await post(req),rec=await out.json();
   assert.equal(out.ok,true,JSON.stringify(rec));
   assert.equal(rec.file.name,input.file);assert.equal((await (await post(req)).json()).file.id,rec.file.id);
   const after=await desk();assert.equal(after.restore,undefined);assert.equal(after.files.length,1);
   assert.equal((await post({...req,nonce:crypto.randomUUID()})).ok,false);
   a.close();const c=await a.open(),result=await read('result',c);
   assert.equal(result.status,'done');assert.equal(result.file.name,input.file);assert.equal(result.file.sha256,digest(run.answer));
   assert.equal(a.counter.length,5);a.close()
  }
 }finally{delivery.deliver=save}
});

test('fusion shortcuts and hosted help lead only to the quick start, without a paid action',async t=>{
 const a=await room(t),vm=require('node:vm');
 const src=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
 const html=src('快速开始.html').replace(/\r\n?/g,'\n');
 for(const entry of ['Start Here.html','第一次使用.html','index.html']){
  const current=src(entry);
  assert.match(current,/<meta name="town-entry" content="10">/);assert.ok(current.includes('src="entry.js"'));
  for(const search of ['','?lang=zh','?lang=en']){
   const shortcut=entry==='Start Here.html';let redirected;
   vm.runInNewContext(src('entry.js'),{
    window:{},location:{protocol:'file:',hash:'#demo',search,replace:url=>redirected=url},
    document:{documentElement:{hasAttribute:()=>shortcut},querySelector:s=>s==='meta[name="town-entry"]'?{content:'10'}:null}
   });
   assert.equal(redirected,'./快速开始.html#'+(shortcut||search==='?lang=en'?'en':'zh'))
  }
 }
 for(const suffix of ['','?lang=zh','?lang=en']){
  const res=await fetch(a.client.address+'/welcome.html'+suffix);
  assert.equal(res.status,200);assert.ok(await res.text()===html);
  const policy=res.headers.get('content-security-policy');
  assert.ok(policy.includes("connect-src 'none'")&&!policy.includes('unsafe-inline'));
  for(const part of ['script','style']){
   const body=html.split('<'+part+'>')[1].split('</'+part+'>')[0];
   assert.ok(policy.includes(Buffer.from(digest(body),'hex').toString('base64')))
  }
 }
 for(const doc of ['SKILL.md','SKILL.en.md']){
  const skill=src('skills/ai-collab-hub/'+doc);
  assert.ok(skill.indexOf('TOWN_START.md')>0&&skill.indexOf('TOWN_START.md')<skill.indexOf('node connect.cjs --check'))
 }
 assert.equal(a.counter.length,0)
});

function cliTrial(patch={}){
 const cwd=process.cwd(),id=crypto.randomUUID(),sent=[],claimed=[],input=[];
 const init={event:'init',conversation_id:id,init:{cwd,model:models.claude,permission_mode:'strict',...patch.init}};
 const step={event:'step_update',step_update:{state:'DONE',step_type:'user_input',conversation_id:id,...patch.step}};
 const result={event:'result',result:{conversation_id:id,status:'SUCCESS',response:'一盏星灯',num_turns:1,...patch.result}};
 const ctl=new AbortController();
 const task=turn({file:'fixture',model:models.claude,cwd,question:'MY_SECRET_QUESTION',
  conversation:patch.resume?crypto.randomUUID():patch.prior?id:null,priorTurns:patch.resume?1:patch.prior||0,signal:ctl.signal,onSent:v=>sent.push(v),claim:t=>claimed.push(t),
  timeout:patch.hold?35:1000,spawnCli(file,args,opts){
   assert.equal(opts.shell,false);assert.equal(opts.windowsHide,true);
   assert(!args.join('').includes('MY_SECRET_QUESTION'));
   assert(!args.includes('--continue'));assert(args.includes('--no-server'));assert(args.includes('--disable-slash-commands'));
   assert(!args.includes('--dangerously-skip-permissions'));
   const settings=JSON.parse(args[args.indexOf('--settings')+1]);
   assert.equal(settings.useG1Credits,false);assert.equal(settings.toolPermission,'strict');
   for(const k of ['command','read_file','write_file','mcp','read_url'])assert(settings.permissions.deny.includes(k+'(*)'));
   assert(!('NODE_OPTIONS' in opts.env));assert(!('GEMINI_API_KEY' in opts.env));
   const ch=new EventEmitter();ch.kill=()=>{ch.emit('close',-1)};
   ch.stdin=new PassThrough();ch.stdout=new PassThrough();
   ch.stdin.on('data',s=>input.push(s.toString()));
   const send=e=>ch.stdout.write(JSON.stringify(e)+'\n');
   queueMicrotask(()=>{
    const a=Buffer.from(JSON.stringify(init)+'\n');
    ch.stdout.write(a.subarray(0,14));ch.stdout.write(a.subarray(14));
    if(patch.cancel)return ctl.abort();
    if(patch.hold)return;
    if(!patch.noAck)send(step);
    if(patch.twice)send(step);
    if(patch.garbage)ch.stdout.write('malformed\n');
    send(result);if(patch.extra)send(result);
    ch.emit('close',patch.code||0)
   });
   return ch
  }});
 return {task,id,sent,claimed,input}
}
test('protocol gates stdin on exact model, expected conversation, strict settings and matching directory',async()=>{
 const ok=cliTrial(),r=await ok.task;
 assert.equal(r.answer,'一盏星灯');assert.equal(r.route,digest(ok.id).slice(0,8));
 assert.equal(ok.input.length,1);assert.equal(JSON.parse(ok.input[0]).message.content,'MY_SECRET_QUESTION');
 assert.equal(ok.sent.length,1);assert.equal(ok.claimed.length,1);
 for(const patch of [{resume:true},{init:{model:models.gemini}},{init:{permission_mode:'auto'}},{init:{cwd:path.dirname(process.cwd())}}]){
  const a=cliTrial(patch);await assert.rejects(a.task,/未发送/);assert.equal(a.input.length+a.sent.length,0)
 }
});
test('resuming increments the verified cumulative turn count by precisely one',async()=>{
 for(const n of [1,2,4,21,63]){
  const ok=cliTrial({prior:n,result:{num_turns:n+1}});
  assert.equal((await ok.task).answer,'一盏星灯');assert.equal(ok.input.length,1);
  for(const count of [n-1,n,n+2]){
   const bad=cliTrial({prior:n,result:{num_turns:count}});
   await assert.rejects(bad.task,/未自动重发/);assert.equal(bad.input.length,1)
  }
 }
});
test('a damaged, late, missing, cross-thread, duplicate or non-zero reply is never delivered or repeated',async()=>{
 for(const patch of [{noAck:true},{twice:true},{step:{step_type:'tool'}},{step:{conversation_id:crypto.randomUUID()}},
  {result:{num_turns:2}},{result:{model:'unverified'}},{result:{response:' '}},{result:{response:'x'.repeat(12001)}},
  {result:{conversation_id:crypto.randomUUID()}},{result:{status:'ERROR'}},{code:3},{extra:true},{garbage:true},{hold:true},{cancel:true}]){
  const a=cliTrial(patch);await assert.rejects(a.task);assert.equal(a.input.length,1);assert(a.sent.length<=1)
 }
});
test('one verified handle belongs to its own project, seat and provider, and a new letter has a new conversation',async t=>{
 const attempts=[];
 const g=createTeam({discover:async()=>({ids:new Set(Object.values(models))}),verify:async()=>'local-test',
  runTurn:async args=>{
   const id=args.conversation||crypto.randomUUID(),route=digest(id).slice(0,8);
   args.claim(id);attempts.push({id,question:args.question});args.onSent({route});
   return {answer:'收到',model:args.model,route}
  }});
 t.after(()=>g.close());await g.refresh();
 const d=g.adapters.claude,other=g.adapters.gemini;
 const cfg={project:'home',lane:'B',epoch:d.status().epoch,question:'draft',signal:new AbortController().signal,onSent(){}};
 const a=await d.run(cfg);assert(d.available(a.handle));
 for(const patch of [{lane:'C'},{project:'guest'},{epoch:other.status().epoch},{transfer:{}}])
  await assert.rejects(d.run({...cfg,previous:a.handle,...patch}));
 await assert.rejects(other.run({...cfg,epoch:other.status().epoch,previous:a.handle}));
 const priv=await d.run({...cfg,question:'LETTER_ONLY'});
 const again=await d.run({...cfg,previous:a.handle,question:'continue'});
 assert.equal(a.route,again.route);assert.notEqual(a.route,priv.route);
 assert.equal(attempts.length,3);assert(!attempts[2].question.includes('LETTER_ONLY'));
 d.release(a.handle);assert(!d.available(a.handle));await assert.rejects(d.run({...cfg,previous:a.handle}));
 const ordinary=await g.ordinary({agent:'gemini',signal:cfg.signal,taskId:'room',topic:'test'});
 assert.equal(ordinary.model,models.gemini);
 await assert.rejects(g.ordinary({agent:'gemini',files:[{}],signal:cfg.signal}));
 assert.equal(attempts.length,4)
});
test('inventory requires the exact model, never substitutes a provider, and coalesces refreshes',async()=>{
 let checks=0;
 const team=createTeam({discover:async()=>{checks++;return {ids:new Set([models.gemini,'claude-unknown'])}}});
 await Promise.all([team.refresh(),team.refresh(),team.refresh()]);
 assert.equal(checks,1);assert.equal(team.adapters.claude.status().online,false);
 assert.equal(team.adapters.gemini.status().online,true);team.close()
});
test('a lost response to the start command is reconciled with a GET, never a second POST',async t=>{
 const a=await room(t);let posts=0;
 const client={...a.client,api:async(path,body)=>{
  const r=await a.client.api(path,body);
  if(body){posts++;throw Error('Response lost')}
  return r
 }};
 const r=await execute({client,action:'run',key,input,interval:10});
 assert.equal(r.received,5);assert.equal(posts,1);assert.equal(a.counter.length,5)
});
test('manual and material-bearing requests cannot become automatic behind the user’s back',async t=>{
 const {client,counter}=await room(t);
 for(const patch of [{deliver:true},{requireFull:true},{handoff:true},{imageMode:'original'},{nativeImage:true},{review:true},
  {members:[{agent:'gemini'}]},{policy:'auto'},{lead:'gemini'},{townFile:'../x.md'}]){
  await assert.rejects(client.api('/sessions',{...proposal(input,key),...patch}))
 }
 assert.equal(counter.length,0);
 const b=await room(t,d=>{d.sessionAdapters.gemini.manual=true;return d});
 await assert.rejects(execute({client:b.client,action:'run',key,input}),/自动连接/);
 assert.equal(b.counter.length,0)
});
test('a local receiver cannot point at a classic port or accept a changed marker',async t=>{
 for(const port of [80,48731,48732,48733,650000,NaN,'55555'])assert.throws(()=>origin(port));
 const a=await room(t);
 const file=path.join(a.dir,'town-service-v9.json'),m=JSON.parse(fs.readFileSync(file));
 assert.deepEqual(Object.keys(m).sort(),['copy','pid','port','proof','version']);
 for(const patch of [{proof:'a'.repeat(64)},{port:48733},{copy:'b'.repeat(64)},{version:8}]){
  fs.writeFileSync(file,JSON.stringify({...m,...patch}));await assert.rejects(connect(a.dir))
 }
 fs.writeFileSync(file,JSON.stringify(m));
 assert.deepEqual(await execute({client:a.client,key,action:'status'}),{found:false});
 assert.equal(a.counter.length,0)
});
test('a concurrent first connection can create the same folder without replacing its contents',t=>{
 const local=fs.mkdtempSync(path.join(os.tmpdir(),'town-race-')),old=process.env.LOCALAPPDATA;
 const target=path.join(local,'CollabTownCommunity','Town'),sentinel=path.join(target,'prior');
 const mkdir=fs.mkdirSync;let collided=false;
 process.env.LOCALAPPDATA=local;
 const race=t.mock.method(fs,'mkdirSync',(file,opts)=>{
  if(file===target&&!collided){collided=true;mkdir(target,opts);fs.writeFileSync(sentinel,'preserve',{flag:'wx'})}
  return mkdir(file,opts)
 });
 try{
  assert.equal(require('./town-local.cjs').dataDirectory(),target);
  assert.ok(collided);assert.equal(fs.readFileSync(sentinel,'utf8'),'preserve')
 }finally{
  race.mock.restore();if(old===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=old;
  fs.rmSync(local,{recursive:true,maxRetries:3})
 }
});
test('a non-directory appearing during initial connection is rejected and left unchanged',t=>{
 const local=fs.mkdtempSync(path.join(os.tmpdir(),'town-race-')),old=process.env.LOCALAPPDATA;
 const target=path.join(local,'CollabTownCommunity','Town'),mkdir=fs.mkdirSync;
 process.env.LOCALAPPDATA=local;
 const race=t.mock.method(fs,'mkdirSync',(file,opts)=>{
  if(file===target)fs.writeFileSync(target,'keep',{flag:'wx'});
  return mkdir(file,opts)
 });
 try{
  assert.throws(()=>require('./town-local.cjs').dataDirectory(),/普通文件夹/);
  assert.equal(fs.readFileSync(target,'utf8'),'keep')
 }finally{
  race.mock.restore();if(old===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=old;
  fs.rmSync(local,{recursive:true,maxRetries:3})
 }
});
test('connection checks never return project rows, secrets or relay seats as real providers',async t=>{
 const {client,counter}=await room(t),{connection}=require('./town-go.cjs');
 const read=await client.api('/town-connection');
 assert.equal(read.adapters.length,3);
 assert.deepEqual(Object.keys(read).sort(),['adapters','busy','canSaveFinal']);
 assert.ok(!JSON.stringify(read).includes('epoch'));
 const blocked=await fetch(client.address+'/api/p/home/town-connection',{headers:{Origin:client.address,'X-AI-Hub-Panel':'2'}});
 assert.equal(blocked.ok,false);
 await assert.rejects(client.api('/town-connection',{}));
 const report=await connection(client,{login:async()=>'signedIn',google:true,timeout:0});
 assert.ok(report.connected&&report.teamReady&&report.codexReady&&report.claudeReady&&report.geminiReady);
 assert.equal(report.dispatches,0);
 assert.equal(report.url,client.address+'/?lang=zh#new');assert.equal(report.englishUrl,client.address+'/?lang=en#new');
 assert.equal(counter.length,0)
});
test('connection tells a missing CLI, account, optional dependency and stale town apart',async()=>{
 const {connection}=require('./town-go.cjs');
 let mode='manual';
 const client={address:'http://127.0.0.1:60123',api:async (...args)=>{
  assert.deepEqual(args,['/town-connection']);
  return {canSaveFinal:mode!=='manual',adapters:all.map(agent=>({agent,online:mode!=='offline'||agent==='codex',manual:mode==='manual'&&agent!=='codex'}))}
 }};
 const inspect=(s,google=false)=>connection(client,{login:async()=>s,google,timeout:0});
 const single=await inspect('signedIn');assert.equal(single.mode,'codex');
 assert.equal(single.next,'OPTIONAL_GOOGLE_TOOL');assert.ok(!single.teamReady&&!single.claudeReady&&!single.geminiReady);
 assert.equal((await inspect('missing')).next,'FIND_CODEX');
 assert.equal((await inspect('signedIn',true)).next,'REOPEN_TOWN');
 mode='direct';
 for(const state of ['signInRequired','unknown']){
  const r=await inspect(state,true);assert.ok(!r.teamReady&&!r.codexReady&&r.connected);
  assert.equal(r.next,'CHECK_CODEX_LOGIN')
 }
 mode='offline';assert.equal((await inspect('signedIn',true)).next,'CHECK_GOOGLE_ACCESS');
});
test('the shared invitation always targets the public community repository and never a private local session',()=>{
 const page=fs.readFileSync(path.join(__dirname,'快速开始.html'),'utf8');
 const url='https://github.com/V6Mustang/ai-collab-hub-community';
 assert.deepEqual(page.match(/https?:\/\/[^<"' ]+/g),[url]);
 assert.ok(!/location\.href|fetch\(|localStorage|postMessage|window\.open|127\.0\.0\.1|\.innerHTML/.test(page));
 for(const id of ['only','copy','install','dev','use','prompt','status'])assert.ok(page.includes('id="'+id+'"'))
});

test('the harness accepts an exact brief and a plain local Markdown name',()=>{
 assert.equal(nonce(key),nonce(key));assert.notEqual(nonce(key),nonce(key+'1'));
 assert.throws(()=>nonce('x'));
 for(const file of ['../bad.md','C:bad.md','COM1.md',' 空格.md','\\x.md','data.exe','a.md:run','x\u202e.md','x\u0000.md','a'.repeat(130)+'.md'])
   assert.throws(()=>proposal({...input,file},key));
 for(const patch of [{role:'admin'},{goal:' '},{goal:'\0'},{model:'assistant'},{file:null},{language:'id'}])assert.throws(()=>proposal({...input,...patch},key));
 assert.equal(proposal({goal:'Hello world'},key).townFile,'Final.md')
});
