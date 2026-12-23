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
test('stdio subprocess handshake, newline framing and default tool discovery do not call the hub',()=>{
 const input=[start,ready,request('tools/list',{},'b')].map(encode).join('');
 const r=spawnSync(process.execPath,['mcp.cjs'],{cwd:__dirname,input,encoding:'utf8',timeout:5000,windowsHide:true});
 assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');
 const [init,list,...other]=r.stdout.trim().split('\n').map(line=>JSON.parse(line));
 assert.equal(other.length,0);assert.equal(init.result.serverInfo.version,'2.4.0');
 assert.equal(list.id,'b');assert.deepEqual(list.result.tools,available());
 assert.equal(list.result.tools.length,4);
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
 const input=[encode(start),encode(ready),'bad\n',Buffer.from([0xff,10]),Buffer.alloc(32769,32),query,...Array.from(query,n=>Buffer.from([n])),query.subarray(0,-1)];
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
