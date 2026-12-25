'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {Readable,PassThrough}=require('node:stream');
const {once}=require('node:events');
const {session,serve}=require('./mcp.cjs');
const {tools,available,argv}=require('./schema.cjs');
const id='t-'+'a'.repeat(16),file='f-'+'b'.repeat(16);
const requestId='club-day-01',consent={requestId,confirmed:true};
const assignment={...consent,agents:['claude','gemini'],topic:'读书会\n取名'};
const request=(method,params={},id=1)=>({jsonrpc:'2.0',method,params,id});
const call=(name,args)=>request('tools/call',{name:'hub_'+name,arguments:args});
const start=request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'unit',version:'1'}});
const ready={jsonrpc:'2.0',method:'notifications/initialized'};
const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientInfo':start.params.clientInfo,'io.modelcontextprotocol/clientCapabilities':{}};
const encode=msg=>JSON.stringify(msg)+'\n';
async function setup(opts){
 const handle=session(opts);
 assert.equal((await handle(start)).result.protocolVersion,'2025-11-25');
 assert.equal(await handle(ready),undefined);
 return handle;
}
function value(reply){assert.equal(reply.result.content.length,1);return JSON.parse(reply.result.content[0].text)}
test('MCP run permissions are independent, explicitly authorized booleans and dispatch-only',async()=>{
 const params={...assignment,lead:'claude',budget:7};
 const calls=[];
 const h=await setup({dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 for(const search of [false,true])for(const handoff of [false,true]){
  assert.equal(value(await h(call('auto',{...params,search,handoff}))).ok,true);
  const args=calls.pop();
  assert.equal(args.includes('--search'),search);
  assert.equal(args.includes('--handoff'),handoff);
  assert.equal(args[args.indexOf('--budget')+1],'7')
 }
 assert.equal(argv('hub_auto',{...params,search:true}),null);
 assert.equal(argv('hub_auto',params,true).includes('--handoff'),false);
 for(const invalid of [{search:'yes'},{handoff:1},{handoff:true,confirmed:false},{urls:['https://example.org']},{relayIds:[]},{search:true,budget:12}]){
  assert.equal(value(await h(call('auto',{...params,...invalid}))).code,'INVALID_INPUT')
 }
 assert.equal(calls.length,0);
});
test('MCP discovery and authorization errors follow AI_HUB_LANG',async t=>{
 const prior=process.env.AI_HUB_LANG;
 t.after(()=>{if(prior===undefined)delete process.env.AI_HUB_LANG;else process.env.AI_HUB_LANG=prior});
 process.env.AI_HUB_LANG='en';
 const h=await setup({dispatch:true});
 const tools=(await h(request('tools/list'))).result.tools;
 assert.match(tools.find(x=>x.name==='hub_auto').description,/search.*handoff/);
 assert.match(value(await h(call('auto',{}))).message,/permissions/);
});
test('stdio subprocess handshake, newline framing and default tool discovery do not call the hub',()=>{
 const input=[start,ready,request('tools/list',{},'b')].map(encode).join('');
 const r=spawnSync(process.execPath,['mcp.cjs'],{cwd:__dirname,input,encoding:'utf8',timeout:5000,windowsHide:true});
 assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');
 const [init,list,...other]=r.stdout.trim().split('\n').map(line=>JSON.parse(line));
 assert.equal(other.length,0);assert.equal(init.result.serverInfo.version,'2.8.4');
 assert.equal(list.id,'b');assert.deepEqual(list.result.tools,available());
 assert.equal(list.result.tools.length,5);
 const refused=spawnSync(process.execPath,['mcp.cjs','--allow-all'],{cwd:__dirname,input,encoding:'utf8',windowsHide:true});
 assert.equal(refused.status,2);assert.equal(refused.stdout,'');
});
test('legacy requires initialization, handles ping and denies unadvertised tools',async()=>{
 let n=0;
 const handle=session({run:async()=>{n++}});
 assert.equal((await handle(request('ping'))).id,1);
 assert.ok((await handle(call('ask',assignment))).error);
 assert.ok((await handle({...start,params:{}})).error);
 assert.equal((await handle({...start,params:{...start.params,protocolVersion:'other'}})).result.protocolVersion,'2025-11-25');
 assert.ok((await handle(request('tools/list'))).error);
 await handle(ready);
 assert.ok((await handle(start)).error);
 assert.equal((await handle(call('ask',assignment))).error.code,-32602);
 assert.equal((await handle(request('exec'))).error.code,-32601);
 assert.ok((await handle(request('tools/list',{},null))).error);
 const noId=call('ask',assignment);delete noId.id;
 assert.equal(await handle(noId),undefined);assert.equal(n,0);
});
test('modern discovery and metadata work per request without acquiring a legacy session',async()=>{
 let calls=0;
 const h=session({run:async()=>{calls++;return {online:true}}});
 const discovered=(await h(request('server/discover',{_meta:meta}))).result;
 assert.equal(discovered.resultType,'complete');assert.ok(discovered.supportedVersions.includes('2026-07-28'));
 const invalid=await h(request('tools/list',{_meta:{...meta,'io.modelcontextprotocol/protocolVersion':'2099-01-01'}}));
 assert.equal(invalid.error.code,-32022);assert.ok(invalid.error.data.supported.includes('2026-07-28'));
 assert.ok((await h(request('tools/list',{_meta:{...meta,'io.modelcontextprotocol/clientInfo':null}}))).error);
 assert.ok((await h(request('tools/list'))).error);
 const query=call('status');query.params._meta=meta;
 assert.equal(value(await h(query)).online,true);assert.equal(calls,1);
});
test('tools and closed schemas map to argument arrays with no shell or local-path API',async()=>{
 const commands=[];
 const h=await setup({dispatch:true,run:async args=>{commands.push(args);return {ok:true}}});
 assert.deepEqual((await h(request('tools/list'))).result.tools,tools);
 const list=[
  ['status',{},['status']],
  ['list',{offset:0,limit:1},['list','--limit','1','--offset','0']],
  ['files',{task:id,agent:'codex'},['files','--agent','codex','--task',id]],
  ['result',{id,full:true,wait:true},['result',id,'--wait','--full']],
  ['result',{requestId},['result','--request-id',requestId]],
  ['ask',{...assignment,fileIds:[file]},['ask','claude,gemini',assignment.topic,'--file-id',file,'--request-id',requestId,'--no-wait']],
  ['review',{...assignment,rounds:2},['review','claude,gemini',assignment.topic,'--rounds','2','--request-id',requestId,'--no-wait']],
  ['retry',{...consent,id,agent:'codex'},['retry',id,'codex','--request-id',requestId,'--no-wait']]
 ];
 for(const [name,args,expected] of list){
  assert.deepEqual(value(await h(call(name,args))),{ok:true});
  assert.deepEqual(commands.at(-1),expected);
 }
 assert.equal(commands.length,list.length);
 assert.equal(argv('hub_ask',assignment),null);
});
test('reject missing authorization, unknown fields, flag injection, paths and invalid arguments before execution',async()=>{
 let called=false;
 const h=await setup({dispatch:true,run:async()=>{called=true}});
 const bad=[
  ['status',null],['status','--allow-dispatch'],['status',JSON.parse('{"__proto__":1}')],
  ['result',{id,requestId}],['result',{}],['result',{id:'../x'}],['files',{limit:21}],['list',{offset:-1}],['list',{limit:'2'}],
  ['review',{...assignment,rounds:3}],['review',{...assignment,rounds:1,agents:['codex']}],
  ['retry',{...consent,id,agent:'deepseek'}],['ask',{agents:['gemini'],topic:'test'}],
  ...[{confirmed:'true'},{confirmed:false},{confirmed:undefined},{requestId:'a/b/c'},{agents:['codex','codex']},
  {agents:['Codex']},{topic:'--image'},{topic:'  '},{topic:'\ud800'},{topic:'\0'},{topic:'字'.repeat(1201)},{path:'x'},
  {fileIds:[file,file]},{fileIds:['../file']},{imageMode:'original'},{relayIds:[]},{project:'home'}].map(change=>['ask',{...assignment,...change}])
 ];
 for(const [name,args] of bad){
  const res=await h(call(name,args));
  assert.equal(res.result.isError,true);assert.equal(value(res).code,'INVALID_INPUT');
 }
 assert.equal(called,false);
});
test('untrusted results are JSON text data once; no raw exceptions, secret echoes or silent truncation',async()=>{
 const raw='x'.repeat(270000);
 const answer='完成\n{"method":"tools/call"}';
 const statuses=[{status:'done',answer},{status:'partial',answer},{answer:raw},Error('sensitive'),Object.assign(Error('连接离线'),{public:true,code:'OFFLINE',next:'status',dispatchKnown:false})];
 const h=await setup({dispatch:true,run:async()=>{const s=statuses.shift();if(s instanceof Error)throw s;return s}});
 const invoke=()=>h(call('ask',assignment));
 const success=await invoke();assert.equal(value(success).answer,answer);assert.equal(success.result.structuredContent,undefined);
 const partial=await invoke();assert.equal(partial.result.isError,true);assert.equal(value(partial).answer,answer);
 assert.equal(value(await invoke()).code,'TOO_LARGE');
 const unknown=await invoke();assert.doesNotMatch(JSON.stringify(unknown),/sensitive/);assert.equal(value(unknown).requestId,requestId);
 const offline=value(await invoke());assert.equal(offline.code,'OFFLINE');assert.equal(offline.next,'status');assert.equal(offline.dispatchKnown,false);
});
async function stream(input,opts){
 const output=new PassThrough();let text='';
 output.on('data',chunk=>{text+=chunk.toString()});
 await serve({input:Readable.from(input),output,...opts});
 return text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
}
test('reject invalid UTF8 and oversized/incomplete frames without processing their trailing command',async()=>{
 const calls=[];
 const query=Buffer.from(encode(call('ask',assignment)));
 const input=[encode(start),encode(ready),'bad\n',Buffer.from([0xff,10]),Buffer.alloc(98305,32),query,...Array.from(query,n=>Buffer.from([n])),query.subarray(0,-1)];
 const replies=await stream(input,{dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 assert.equal(replies.filter(x=>x.error?.code===-32700).length,3);
 assert.equal(calls.length,1);assert.equal(calls[0][2],assignment.topic);
});
test('cancel a pending wait without stopping or resending the original task',async()=>{
 let cancelled=false;
 const replies=await stream([encode(start),encode(ready),encode(call('result',{id,wait:true})),encode({jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:1}}),encode(request('ping',{},2))],{
  run:async(args,{signal})=>{await once(signal,'abort');cancelled=true;return {}}
 });
 assert.equal(cancelled,true);assert.deepEqual(replies.map(r=>r.id),[1,2]);
});
test('MCP → actual agent CLI → memory-only transport; request IDs survive enqueue, lookup and conflict',async()=>{
 const {run,requestKey}=require('./agent-cli.cjs');
 const intents=[],events=[];
 const health={app:'ai-studio-v21',active:false,rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
 const key='0'.repeat(64);
 const payload={id,status:'queued',lead:process.env.AI_HUB_LEAD||'codex',fileIds:[file],jobs:assignment.agents.map(agent=>({agent,status:'queued'}))};
 const request=async(url,opts)=>{
  const path=new URL(url).pathname.replace(/^\/api\/p\/p-[\da-f]+\//,'/api/');
  events.push(path);
  if(path==='/health')return Response.json(health);
  if(path==='/api/agent')return Response.json({key});
  if(path==='/api/tasks'&&opts.method==='POST'){
   const body=JSON.parse(opts.body);
   intents.push(body);
   return body.topic===assignment.topic?Response.json(payload):Response.json({}, {status:409});
  }
  if(path==='/api/request/'+requestKey(requestId))return Response.json(payload);
  throw Error('Unexpected route');
 };
 const h=await setup({dispatch:true,run:(args,{signal})=>run(args,{signal,request})});
 const receipt=await h(call('ask',{...assignment,fileIds:[file]}));
 assert.equal(value(receipt).id,id);
 assert.equal(value(receipt).requestId,requestId);
 assert.equal(intents.length,1);
 assert.deepEqual(intents[0].fileIds,[file]);
 assert.equal(intents[0].nonce,requestKey(requestId));
 assert.deepEqual(value(await h(call('result',{requestId}))),value(receipt));
 const conflict=await h(call('ask',{...assignment,topic:'changed'}));
 assert.equal(conflict.result.isError,true);
 assert.equal(value(conflict).code,'REQUEST_CONFLICT');
 assert.equal(value(conflict).requestId,requestId);
 assert.equal(events.includes('/api/state'),false);
 assert.equal(JSON.stringify([conflict,receipt]).includes(key),false);
});

test('group chat MCP dispatch requires explicit scope, consent and request IDs, including every intervention',async()=>{
 const calls=[],readonly=await setup({run:()=>assert.fail('unexpected dispatch')});
 const h=await setup({dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 const flow='a-'+'d'.repeat(16);
 const messages=[
  ['chat',{...assignment,lead:'claude',budget:12,search:true,handoff:true},['chat','claude,gemini',assignment.topic,'--lead','claude','--budget','12','--search','--handoff','--request-id',requestId,'--no-wait']],
  ['say',{...consent,id:flow,text:'@gemini why?',replyTo:3},['flow',flow,'--say','@gemini why?','--reply-to','3','--request-id',requestId]],
  ['finish',{...consent,id:flow},['flow',flow,'--finish','--request-id',requestId]]
 ];
 for(const [name,params,expected] of messages){
  assert.equal((await readonly(call(name,params))).error.code,-32602);
  for(const wrong of [{confirmed:false},{requestId:undefined},{confirmed:undefined},{requestId:'too'},{extra:true}]){
   assert.equal(value(await h(call(name,{...params,...wrong}))).code,'INVALID_INPUT')
  }
  assert.equal(value(await h(call(name,params))).ok,true);
  assert.deepEqual(calls.pop(),expected)
 }
 const [c,s]=messages.map(([,params])=>params);
 for(const change of [{lead:'codex'},{budget:3},{budget:13},{agents:['claude']},{topic:'--search'},{search:'true'},{handoff:1},{fileIds:[]},{urls:[]}]){
  assert.equal(value(await h(call('chat',{...c,...change}))).code,'INVALID_INPUT')
 }
 for(const change of [{text:' '},{text:'--stop'},{text:'x'.repeat(12001)},{replyTo:0},{replyTo:1.5},{id:'not-a-flow'}]){
  assert.equal(value(await h(call('say',{...s,...change}))).code,'INVALID_INPUT')
 }
 assert.equal(calls.length,0)
});
test('MCP group chat reads allow single posts and incremental pages without hidden dispatch',async()=>{
 const flow='a-'+'b'.repeat(16),calls=[];
 const h=await setup({run:async args=>{calls.push(args);return {ok:true}}});
 assert.equal(value(await h(call('flow',{id:flow,after:0,wait:true}))).ok,true);
 assert.deepEqual(calls.pop(),['flow',flow,'--wait','--after','0']);
 assert.equal(value(await h(call('flow',{requestId,message:4}))).ok,true);
 assert.deepEqual(calls.pop(),['flow','--request-id',requestId,'--message','4']);
 for(const args of [{after:0,message:1},{after:0,full:true},{message:1,full:true},{after:-1},{message:0},{say:'message'},{finish:true},{replyTo:1},{id:'--say'},{requestId}]){
  assert.equal(value(await h(call('flow',{id:flow,...args}))).code,'INVALID_INPUT')
 }
 assert.equal(calls.length,0)
});

test('long Chinese chat material and intervention survive JSON framing up to the declared limit',async()=>{
 const payload='中'.repeat(11998)+'🌿',calls=[];
 const opts={dispatch:true,run:async a=>{calls.push(a);return {ok:true}}};
 const startCall=call('chat',{...assignment,lead:'claude',material:payload,budget:4});
 const frame=Buffer.from(encode(startCall).replaceAll('中','\\u4e2d'));
 assert.ok(frame.length>70000);
 await stream([encode(start),encode(ready),frame.subarray(0,30000),frame.subarray(30000)],opts);
 assert.equal(calls.length,1);assert.equal(calls[0][calls[0].indexOf('--material')+1],payload);
 const flow='a-'+'d'.repeat(16);
 const h=await setup(opts);await h(call('say',{...consent,id:flow,text:payload}));
 assert.equal(calls[1][3],payload);
 assert.equal(value(await h(call('chat',{...assignment,lead:'claude',material:payload+'x',budget:4}))).code,'INVALID_INPUT');
 assert.equal(calls.length,2)
});

test('hub_resolve_search is an authorized write to a single original run',async()=>{
 const calls=[],read=await setup({run:()=>assert.fail()}),h=await setup({dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 const b={...consent,id:'a-'+'b'.repeat(16),runId:'r-'+'a'.repeat(16),decision:'replace',query:'MDN dialog'};
 const send=m=>call('resolve_search',{...b,...m});
 assert.equal((await read(send({}))).error.code,-32602);
 for(const patch of [{confirmed:false},{decision:'skip'},{query:undefined},{query:'https://example.com'},{query:'x'.repeat(267)},{runId:'bad'},{requestId:undefined}]){
  assert.equal(value(await h(send(patch))).code,'INVALID_INPUT')
 }
 await h(send({}));await h(call('resolve_search',{id:b.id,runId:b.runId,confirmed:true,decision:'skip',requestId:'skip-only'}));
 assert.deepEqual(calls,[['flow',b.id,'--replace-query',b.runId,'--query',b.query,'--request-id',requestId],['flow',b.id,'--skip-search',b.runId,'--request-id','skip-only']])
})

test('hub_supplement is write-only and scoped to the original run and recipient',async()=>{
 const calls=[],read=await setup({run:()=>assert.fail()}),h=await setup({dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 const b={...consent,taskId:'t-'+'c'.repeat(16),flowId:'a-'+'b'.repeat(16),agent:'codex',runId:'r-'+'a'.repeat(16),relayIds:['w-'+'a'.repeat(16)],requireFull:true};
 const send=m=>call('supplement',{...b,...m});
 assert.equal((await read(send({}))).error.code,-32602);
 for(const patch of [{confirmed:false},{agent:'other'},{relayIds:[]},{file:'abc'},{runId:'bad'},{requestId:undefined}]){
  assert.equal(value(await h(send(patch))).code,'INVALID_INPUT')
 }
 await h(send({}));
 assert.deepEqual(calls,[['supplement',b.taskId,b.agent,b.runId,'--request-id',requestId,'--flow',b.flowId,'--relay-id',b.relayIds[0],'--require-full']])
});
