'use strict';
// In-memory app-server protocol fixtures. No real executable, auth, network, or temp files.
const test=require('node:test'),assert=require('node:assert/strict');
const child=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const {EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
const {setImmediate:tick}=require('node:timers/promises');
const Peer=require('./codex-peer.cjs');
const {run}=require('./codex.cjs');

function fixture(t,{mode='hub',sandbox={type:'readOnly'},thread={},onDelta,hold,hang=false}={}){
 const old=process.env.AI_HUB_CODEX_BIN;
 const exe=process.env.AI_HUB_CODEX_BIN=path.resolve('mock','codex.exe');
 t.after(()=>{if(old===undefined)delete process.env.AI_HUB_CODEX_BIN;else process.env.AI_HUB_CODEX_BIN=old});
 const stat=fs.statSync;
 t.mock.method(fs,'statSync',(file,...args)=>file===exe?{isFile:()=>true}:stat(file,...args));
 t.mock.method(fs,'mkdtempSync',prefix=>prefix+'fake');
 t.mock.method(fs,'rmdirSync',()=>{});
 const proc=new EventEmitter(),calls=[],logs=[],deltas=[];
 const id='temporary-thread';
 let n=0;
 proc.stdio=[proc.stdin=new PassThrough(),proc.stdout=new PassThrough(),proc.stderr=new PassThrough()];
 proc.exitCode=null;
 const send=msg=>proc.stdout.write(JSON.stringify(msg)+'\n');
 const event=(method,params)=>send({method,params:{threadId:id,...params}});
 function exit(code){proc.exitCode=code;proc.emit('close',code)}
 proc.kill=()=>{proc.killed=true;exit(137)};
 proc.stdin.once('end',()=>{if(!hang)exit(0)});
 proc.stdin.on('data',chunk=>{
  const req=JSON.parse(String(chunk)),reply=result=>send({id:req.id,result});
  calls.push(req);
  if(hold===req.method)return;
  if(req.method==='initialize')reply({});
  if(req.method==='thread/start')reply({thread:{id,ephemeral:true,...thread},sandbox});
  if(req.method==='thread/read')reply({thread:{id,status:{type:'idle'}}});
  if(req.method!=='turn/start')return;
  const turnId='t'+(++n),turn={id:turnId};
  event('turn/started',{turn});
  event('item/agentMessage/delta',{threadId:'other',turnId,delta:'wrong thread'});
  event('item/agentMessage/delta',{turnId:'other',delta:'wrong turn'});
  event('item/agentMessage/delta',{turnId,delta:'简'});
  reply({turn});
  if(hold==='answer')return;
  event('item/agentMessage/delta',{turnId,delta:'答'});
  event('item/completed',{turnId,item:{type:'agentMessage',text:mode==='hub'?'最后的回答':'READY'}});
  event('turn/completed',{turn:{id:turnId,status:'completed'}});
 });
 t.mock.method(child,'spawn',(file,args,opts)=>{
  assert.equal(file,exe);
  assert.equal(opts.shell,false);
  assert.equal(opts.windowsHide,true);
  assert(!opts.env.CODEX_THREAD_ID);
  assert.deepEqual(args.slice(0,2),['app-server','--stdio']);
  if(mode==='hub')assert(args.includes('mcp_servers={}'));
  return proc;
 });
 const peer=new Peer((name,v)=>logs.push({name,...v}),{mode,onDelta:onDelta||((s)=>deltas.push(s))});
 t.after(()=>peer.close());
 return {peer,calls,logs,deltas,event,send,proc};
}

test('hub opens without READY, isolates early deltas, confirms four distinct turns',async t=>{
 const {peer,calls,logs,deltas}=fixture(t,{thread:{status:{type:'idle'}}});
 await peer.open();
 assert.equal(await peer.idle(),'idle');
 assert(!calls.some(c=>c.method==='thread/read'));
 const r=calls.find(c=>c.method==='thread/start').params;
 assert.equal(r.sandbox,'read-only');assert.equal(r.approvalPolicy,'never');assert.equal(r.ephemeral,true);
 assert.deepEqual(r.config.mcp_servers,{});assert.equal(r.config.features.shell_tool,false);
 assert.equal(calls.filter(c=>c.method==='turn/start').length,0);
 for(let i=1;i<=4;i++){
  assert.equal(await peer.turn(i,'本轮内容'),'最后的回答');
  assert.equal(await peer.idle(),'idle');
 }
 assert.deepEqual(deltas,Array(4).fill(['简','答']).flat());
 assert.deepEqual(logs.filter(l=>l.name==='codex.turn.completed').map(l=>l.turn),['t1','t2','t3','t4']);
 await assert.rejects(peer.turn(5,'第五轮'),/four turns/);
 assert.equal(calls.filter(c=>c.method==='turn/start').length,4);
});
test('duplex keeps READY and log labels',async t=>{
 const {peer,logs}=fixture(t,{mode:'duplex'});
 await peer.open();assert.equal(await peer.turn(0,'ready'),'READY');
 assert.deepEqual(logs.map(l=>l.name),['codex.created','codex.turn.started','codex.turn.completed']);
});
const photo=(name,file)=>({kind:'image',name,imagePath:file,text:'仅文件信息，PNG，200 字节。'});
const request=files=>({files,topic:'比较展馆',instruction:'说说视线',signal:new AbortController().signal,onStatus:()=>{}});
test('plain prompts omit optional schemas and exclude transport metadata',async t=>{
 const {calls}=fixture(t);
 await run({...request([]),instruction:'',policy:'本轮不得生图'});
 const first=calls.find(c=>c.method==='turn/start').params.input[0].text;
 assert(!/files|workspace|voice|imageIndex|context|instruction/.test(first));
 assert.deepEqual(JSON.parse(first.split('\n').at(-1)),{topic:'比较展馆',policy:'本轮不得生图'});
 const rules=calls.find(c=>c.method==='thread/start').params.developerInstructions;
 for(const deny of ['读写文件','执行命令','联网','隐私','工具','其他会话'])assert(rules.includes(deny));
});
test('hub submits image attachments in order with no local paths in the prompt',async t=>{
 const {calls}=fixture(t);
 const a=path.join(__dirname,'avatars','gemini.png'),b=path.join(__dirname,'avatars','white-dragon.png');
 const txt={kind:'text',name:'说明.md',text:'入口朝南'};
 const files=[photo('正门.png',a),{...txt,id:'internal',sha256:'transport-only'},photo('后门.png',b)];
 const input=request(files),before=structuredClone(files);
 const deltas=[],states=[];
 const result=await run({...input,onDelta:s=>deltas.push(s),onStatus:s=>states.push(s)});
 assert.equal(result.text,'最后的回答');assert.deepEqual(deltas,['简','答']);
 assert.match(states.at(-1),/2 张图片/);
 assert.deepEqual(files,before);
 const setup=calls.find(c=>c.method==='thread/start').params;
 assert.equal(setup.sandbox,'read-only');assert.equal(setup.approvalPolicy,'never');
 assert.equal(setup.ephemeral,true);assert.equal(setup.config.features.shell_tool,false);
 assert.match(setup.developerInstructions,/图文讨论/);
 const turns=calls.filter(c=>c.method==='turn/start');
 assert.equal(turns.length,1);
 const [head,...blocks]=turns[0].params.input;
 assert.equal(head.type,'text');
 assert.deepEqual(blocks,[{type:'localImage',path:a},{type:'localImage',path:b}]);
 assert(!/imagePath|white-dragon|gemini\.png|仅文件信息/.test(head.text));
 const meta=JSON.parse(head.text.split('\n').at(-1));
 assert.deepEqual(meta.files.map(f=>f.imageIndex),[1,undefined,2]);
 assert.deepEqual(meta.files[1],txt);assert.equal(meta.topic,input.topic);
 assert.equal(meta.files[2].name,'后门.png');
});
test('text-only jobs keep the original text-only protocol and ignore unrelated local fields',async t=>{
 const {calls}=fixture(t);
 const files=[{kind:'text',name:'说明.md',text:'材料'}];
 await run(request([{...files[0],imagePath:'private-path'}]));
 assert.match(calls.find(c=>c.method==='thread/start').params.developerInstructions,/文字讨论/);
 const {input}=calls.find(c=>c.method==='turn/start').params;
 assert.equal(input.length,1);assert.equal(input[0].type,'text');
 assert(!/imageIndex|图片|private-path/.test(input[0].text));
 assert.deepEqual(JSON.parse(input[0].text.split('\n').at(-1)).files,files);
});
test('an unavailable image stops the job before launching the client or sending a partial task',async t=>{
 const {calls}=fixture(t);
 const first=photo('概念.png',path.join(__dirname,'avatars','gemini.png'));
 for(const file of [undefined,'relative.png','https://example.invalid/a.png',__filename,
                   path.join(__dirname,'mock','private-missing.png')]){
  await assert.rejects(run(request([first,photo('图.png',file)])),e=>
    e.public===true&&e.code==='AI_HUB_IMAGE_UNAVAILABLE'&&!e.message.includes('private'));
 }
 assert.equal(child.spawn.mock.callCount(),0);assert.deepEqual(calls,[]);
});
test('an image lost between validation and turn/start is not silently dropped',async t=>{
 const {calls,proc}=fixture(t);
 const file=path.join(__dirname,'avatars','gemini.png');
 const lstat=fs.lstatSync;
 let n=0;
 t.mock.method(fs,'lstatSync',(name,...args)=>{
  if(name===file&&++n>1)throw Error('secret local path');
  return lstat(name,...args);
 });
 await assert.rejects(run(request([photo('立面.png',file)])),e=>
   e.public===true&&e.code==='AI_HUB_IMAGE_UNAVAILABLE'&&!e.message.includes('secret'));
 assert(calls.some(c=>c.method==='thread/start'));assert(!calls.some(c=>c.method==='turn/start'));
 assert.notEqual(proc.exitCode,null);
});
test('reject unverifiable, writable or networked sandbox and inherited thread',async t=>{
 for(const opts of [{sandbox:null},{sandbox:{type:'workspaceWrite'}},
  {sandbox:{type:'readOnly',networkAccess:true}},{thread:{parentThreadId:'foreign'}},{thread:{ephemeral:false}}]){
  await t.test(JSON.stringify(opts),async t=>{
   const {peer,proc}=fixture(t,opts);
   await assert.rejects(peer.open(),/Expected read-only|isolated/);
   assert.equal(proc.exitCode,0);
  });
 }
});
test('interrupt during initialization, turn RPC or answer settles all waiters',async t=>{
 for(const hold of ['initialize','turn/start','answer']){
  await t.test(hold,async t=>{
   const {peer,proc,calls}=fixture(t,{hold,hang:hold==='answer'});
   if(hold!=='initialize')await peer.open();
   const task=hold==='initialize'?peer.open():peer.turn(1,'测试');
   const rejected=assert.rejects(task,/interrupted/);
   await tick();
   if(hold==='answer')await assert.rejects(peer.turn(2,'并发'),/busy/);
   await Promise.all([peer.interrupt(),peer.close(),rejected]);
   assert.equal(peer.pending.size,0);
   assert.equal(peer.active,null);
   assert.notEqual(proc.exitCode,null);
   if(hold==='answer'){
    assert.equal(proc.killed,true);
    assert.deepEqual(calls.filter(c=>c.method==='turn/interrupt').map(c=>c.params),
     [{threadId:'temporary-thread',turnId:'t1'}]);
   }
  });
 }
});
test('client requests, tool events and protocol closure stop the task',async t=>{
 for(const kind of ['client','tool','earlyTool','exit','callback']){
  await t.test(kind,async t=>{
   const {peer,proc,calls,send,event}=fixture(t,{hold:kind==='earlyTool'?'turn/start':'answer',
    onDelta:kind==='callback'?async()=>{throw Error('listener failed')}:undefined});
   await peer.open();
   const rejected=assert.rejects(peer.turn(1,'测试'),/refused|closed|callback/);
   await tick();
   if(kind==='client')send({id:987,method:'item/permissions/requestApproval',params:{}});
   if(kind==='tool'||kind==='earlyTool')event('item/started',{turnId:'t1',item:{type:'mcpToolCall'}});
   if(kind==='exit'){proc.exitCode=1;proc.emit('close',1)}
   await rejected;
   await peer.close();
   if(kind==='client')assert.equal(calls.find(c=>c.id===987).error.code,-32601);
   assert.notEqual(proc.exitCode,null);
  });
 }
});
