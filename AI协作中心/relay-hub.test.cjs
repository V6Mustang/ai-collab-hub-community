'use strict';
// Real loopback HTTP server, generated files, isolated temporary workspaces,
// fake job runners. Even the CLI's fetch goes only to this ephemeral listener.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {createHash,randomUUID,randomBytes}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {start}=require('./hub.cjs'),cli=require('./relay-cli.cjs');
const {CHUNK,MAX}=require('./relay-store.cjs');
const hash=b=>createHash('sha256').update(b).digest('hex');
const roles=['codex','claude','gemini'];
const task=(changes={})=>({nonce:randomUUID(),title:'原件接力',topic:'仅校验模拟材料',
 agents:['gemini'],lead:'claude',persona:true,relayIds:[],...changes});

async function fixture(t,{offline,worker}={}){
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(base,'mock-relay-hub-'));
 const calls=[],errors=[];
 let app,token;
 const drivers={
  classic:'unconfigured',check:async()=>{},
  agents:()=>Object.fromEntries(roles.map(a=>[a,{online:true,vision:true,relay:a!==offline,reason:'测试'}])),
  run:async arg=>{
   calls.push(arg);
   try{if(worker)await worker(arg,root)}
   catch(e){errors.push(e);throw e}
   return {text:'合成结果 '+arg.agent}
  }
 };
 t.after(()=>{
  app?.close();
  assert.equal(p.dirname(root),base);
  assert.match(p.basename(root),/^mock-relay-hub-[\w]{6}$/);
  assert.equal(fs.realpathSync.native(root),root);
  fs.rmSync(root,{recursive:true,force:false,maxRetries:5,retryDelay:50});
  if(errors.length)throw errors[0]
 });
 async function request(path,data=null,extra={}){
  const binary=Buffer.isBuffer(data),method=data===null?'GET':'POST';
  const headers={Origin:app.origin,'X-AI-Hub-Panel':'2',...(method==='POST'?{
   'Content-Type':binary?'application/octet-stream':'application/json','X-AI-Hub-Token':token
  }:{}),...extra};
  const response=await fetch(app.origin+'/api/'+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(10000),
   ...(method==='POST'?{body:binary?data:JSON.stringify(data)}:{})});
  const json=response.headers.get('content-type')?.startsWith('application/json');
  return {status:response.status,headers:response.headers,body:json?await response.json():Buffer.from(await response.arrayBuffer())}
 }
 async function ok(...args){
  const r=await request(...args);
  assert.ok(r.status>=200&&r.status<300,args[0]+' HTTP '+r.status+' '+(r.body?.error||''));
  return r.body
 }
 async function rejected(...args){
  const r=await request(...args);
  assert.ok(r.status>=400&&r.status<500,args[0]+' expected 4xx, got '+r.status);return r
 }
 async function open(){
  app?.close();app=await start({port:0,root,drivers});
  assert.equal(new URL(app.origin).hostname,'127.0.0.1');
  const state=await ok('state');token=state.key;
  for(const a of roles){
   const local=p.relative(root,state.relay.roots[a]);
   assert(local&&!p.isAbsolute(local)&&!local.startsWith('..'))
  }
  return state
 }
 async function done(id){
  for(let i=0;i<200;i++){
   const t=await ok('tasks/'+id);
   if(t.status==='done')return t;
   if(errors.length)throw errors[0];
   assert(['running','queued'].includes(t.status),JSON.stringify(t.jobs.map(j=>[j.status,j.error])));
   await wait(15)
  }
  assert.fail('mock relay job timeout')
 }
 async function runCli(args,project='home'){
  return cli.run(args,{log:()=>{},env:{AI_HUB_PROJECT:project},request:async(url,opts)=>{
   const target=new URL(url);
   assert.equal(target.origin,'http://127.0.0.1:48733');
   const r=await fetch(app.origin+target.pathname,{...opts,headers:{...opts.headers,Origin:app.origin}});
   return new Response(r.body,{headers:r.headers,status:r.status})
  }})
 }
 const initial=await open();
 assert.equal(initial.relay.max,MAX);assert.equal(initial.relay.chunk,CHUNK);
 assert.deepEqual(initial.relay.items,[]);assert.equal(initial.relay.persona,false);
 return {root,request,ok,rejected,calls,open,done,runCli}
}

test('CLI uploads >20 MiB, Gemini hands an original to Claude’s workspace and Codex receives that original in the next session',async t=>{
 const data=randomBytes(20*1024**2+71),sourceHash=hash(data);
 const svg=Buffer.from('<svg><title>'+'样品'.repeat(5300)+'</title></svg>');
 const f=await fixture(t,{worker:async(r,root)=>{
  assert.equal(r.relay.inputs.length,1);
  const [file]=r.relay.inputs;
  assert.equal(p.basename(file.path),file.name);
  assert.equal(p.basename(p.dirname(p.dirname(file.path))),file.lead);
  assert.equal(r.relay.lead,r.lead);
  if(r.agent==='gemini'){
   assert.equal(r.lead,'claude');assert.equal(file.lead,'codex');assert.equal(file.owner,'user');
   assert.equal(file.sha256,sourceHash);assert.equal(hash(fs.readFileSync(file.path)),sourceHash);
   assert.equal(r.persona,true);assert.ok(r.voice?.trim());
   const out=p.join(root,'生成图.svg');fs.writeFileSync(out,svg);
   const result=await r.relay.publish(out,'生成图.svg');
   assert.equal(result.owner,'gemini');assert.equal(result.taskId,r.taskId);assert.equal(result.runId,r.runId)
  }else{
   assert.equal(r.agent,'codex');assert.equal(r.lead,'gemini');assert.equal(file.lead,'claude');
   assert.equal(file.owner,'gemini');assert.deepEqual(fs.readFileSync(file.path),svg);
   assert.equal(r.persona,false);assert(!r.voice)
  }
 }});
 const src=p.join(f.root,'测试.glb');fs.writeFileSync(src,data);
 const input=await f.runCli(['put',src,'codex']);assert.equal(input.sha256,sourceHash);
 const spec=task({relayIds:[input.id]});
 const first=await f.ok('tasks',spec);
 assert.equal((await f.ok('tasks',spec)).id,first.id);
 const finished=await f.done(first.id);assert.equal(finished.lead,'claude');assert(finished.persona);
 const state=await f.ok('state'),output=state.relay.items.find(x=>x.owner==='gemini');
 assert.equal(state.relay.items.length,2);assert.equal(output.lead,'claude');
 assert.equal(output.taskId,first.id);assert.equal(output.sha256,hash(svg));assert.equal(output.name,'生成图.svg');
 assert.equal(state.tasks.find(x=>x.id===first.id).lead,'claude');
 assert.equal(state.tasks.find(x=>x.id===first.id).persona,true);
 const saved=p.join(f.root,'下载.svg');
 await f.runCli(['get',output.id,saved]);assert.deepEqual(fs.readFileSync(saved),svg);
 await assert.rejects(f.runCli(['get',output.id,saved]),/已存在/);
 const second=await f.ok('tasks',task({lead:'gemini',agents:['codex'],persona:false,relayIds:[output.id]}));
 await f.done(second.id);
 assert.deepEqual(f.calls.map(x=>x.agent),['gemini','codex']);
 await f.ok('relay',{action:'persona',enabled:true});
 const fresh=await f.open();assert(fresh.relay.persona);
 assert.equal(fresh.relay.items.length,2);
 for(const [id,lead,persona,ref] of [[first.id,'claude',true,input.id],[second.id,'gemini',false,output.id]]){
  const restored=await f.ok('tasks/'+id);assert.equal(restored.lead,lead);assert.equal(restored.persona,persona);
  assert.deepEqual(restored.relayIds,[ref]);assert.equal(restored.status,'done')
 }
 assert.equal(f.calls.length,2)
});

test('upload is resumable after restart, requires valid checksums and serves immutable downloads and byte ranges',async t=>{
 const f=await fixture(t),lead='claude',content=Buffer.from('<html>传输校验</html>'),cut=5;
 const {id}=await f.ok('relay',{action:'begin',name:'活动.html',lead,size:content.length});
 const file='relay/'+lead+'/'+id,part=content.subarray(0,cut),rest=content.subarray(cut);
 const action=action=>({action,id,lead});
 const failed=await f.rejected(file+'/0',part,{'X-AI-Hub-Digest':hash(rest)});
 assert.equal(failed.status,409);
 await f.rejected(file+'/0',part,{'X-AI-Hub-Token':'invalid'});
 await f.rejected(file+'/0',part,{Origin:'http://example.invalid'});
 assert.equal((await f.ok('relay',action('status'))).offset,0);
 await f.ok(file+'/0',part,{'X-AI-Hub-Digest':hash(part)});
 await f.rejected(file+'/0',part);
 await f.rejected('relay',action('finish'));
 assert.deepEqual((await f.open()).relay.items,[]);
 assert.equal((await f.ok('relay',action('status'))).offset,cut);
 await f.ok(file+'/'+cut,rest);
 await f.rejected('relay',{...action('finish'),sha256:hash(part)});
 assert.deepEqual((await f.ok('state')).relay.items,[]);
 const ack=await f.ok('relay',{...action('finish'),sha256:hash(content)});
 assert.equal(ack.sha256,hash(content));assert.equal(ack.owner,'user');
 const whole=await f.request(file);
 assert.equal(whole.status,200);assert.deepEqual(whole.body,content);
 assert.equal(whole.headers.get('content-type'),'application/octet-stream');
 assert.match(whole.headers.get('content-disposition'),/^attachment;/);
 assert.equal(whole.headers.get('x-content-type-options'),'nosniff');
 assert.equal(whole.headers.get('etag'),'"'+ack.sha256+'"');
 const range=await f.request(file,null,{Range:'bytes=1-4'});
 assert.equal(range.status,206);assert.deepEqual(range.body,content.subarray(1,5));
 assert.equal(range.headers.get('content-range'),'bytes 1-4/'+content.length);
 assert.equal((await f.rejected(file,null,{Range:'bytes=1000-'})).status,416);
 assert.equal((await f.rejected(file,null,{'Sec-Fetch-Site':'cross-site'})).status,403);
 await f.ok('relay',action('remove'));
 await f.rejected(file);
 await f.rejected('tasks',task({relayIds:[id]}));assert.equal(f.calls.length,0)
});

test('project and leader boundaries, unknown references, unavailable connectors and explicit persona defaults are enforced',async t=>{
 const f=await fixture(t,{offline:'claude'});
 const project=await f.ok('project',{action:'create',name:'隔离测试'});
 const base='p/'+project.id+'/';
 const src=p.join(f.root,'本轮.txt');fs.writeFileSync(src,'模拟数据');
 const item=await f.runCli(['put',src,'gemini']);
 assert.deepEqual(await f.runCli(['list'],project.id),[]);
 await f.rejected(base+'relay/gemini/'+item.id);
 await f.rejected(base+'tasks',task({relayIds:[item.id]}));
 await f.rejected('relay/claude/'+item.id);
 await f.rejected('relay',{action:'remove',id:item.id,lead:'codex'});
 for(const spec of [
  {lead:'other'},{persona:'yes'},{relayIds:[item.id,item.id]},{relayIds:'all'},
  {relayIds:['w-0000000000000000']},{relayIds:[src]},{relayIds:[{id:item.id,path:src}]},
  {relayIds:[item.id],agents:['claude']},{relayIds:[],agents:['claude']}
 ])await f.rejected('tasks',task(spec));
 for(const name of ['../foo.txt','bin.exe','image.png:alt','CON.txt'])await f.rejected('relay',{action:'begin',lead:'gemini',size:10,name});
 await f.rejected('relay',{action:'begin',lead:'gemini',size:MAX+1,name:'large.dat'});
 await f.rejected('relay',{action:'persona',enabled:'yes'});
 assert.equal(f.calls.length,0);
 await f.ok('relay',{action:'persona',enabled:true});
 assert.equal((await f.ok(base+'state')).relay.persona,false);
 const ordinary=await f.ok('tasks',{nonce:randomUUID(),agents:['claude'],topic:'仅文字'});
 await f.done(ordinary.id);
 assert.equal(f.calls[0].lead,'codex');assert.equal(f.calls[0].persona,true);
 assert.ok(f.calls[0].voice);assert.equal(f.calls[0].relay,undefined);
 assert.equal((await f.ok('state')).relay.items.length,1)
});

test('a saved PNG original with extra bytes cannot bypass the clean upload gate on dispatch',async t=>{
 const f=await fixture(t);
 const good=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const src=p.join(f.root,'frame.PNG'),full=Buffer.concat([good,Buffer.from('private')]);
 fs.writeFileSync(src,full);
 const {id}=await f.runCli(['put',src,'claude']);
 const started=await f.ok('tasks',task({relayIds:[id]}));
 let result;
 for(let i=0;i<100;i++){
  result=await f.ok('tasks/'+started.id);
  if(result.status==='error')break;
  await wait(15);
 }
 assert.equal(result.status,'error');
 assert.match(result.jobs[0].error,/7 字节/);
 assert.doesNotMatch(result.jobs[0].error,/private/);
 assert.equal(f.calls.length,0);
 assert.deepEqual(fs.readFileSync(src),full);
 const clean=p.join(f.root,'normal.png');fs.writeFileSync(clean,good);
 const item=await f.runCli(['put',clean,'claude']);
 const ok=await f.ok('tasks',task({relayIds:[item.id]}));
 await f.done(ok.id);
 assert.equal(f.calls.length,1);
});

test('an active job pins its workspace input until the driver finishes',async t=>{
 const pause=Promise.withResolvers();
 const f=await fixture(t,{worker:()=>pause.promise});
 const src=p.join(f.root,'原件.txt');fs.writeFileSync(src,'尚在阅读');
 const {id,lead}=await f.runCli(['put',src,'claude']);
 const started=await f.ok('tasks',task({relayIds:[id]}));
 try{
  await f.rejected('relay',{action:'remove',lead,id});
  assert.equal((await f.ok('state')).relay.items.length,1)
 }finally{pause.resolve()}
 await f.done(started.id);
 await f.ok('relay',{action:'remove',lead,id});
 assert.equal((await f.ok('state')).relay.items.length,0);
 assert.equal(fs.readFileSync(src,'utf8'),'尚在阅读')
});
