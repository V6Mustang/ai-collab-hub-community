'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {run,parse}=require('./agent-cli.cjs');
const {requestKey}=require('./sessions-cli.cjs');
const {session}=require('./mcp.cjs');
const {argv}=require('./mcp-sessions.cjs');
const key='7'.repeat(64),id='r-'+'9'.repeat(16),project='p-'+'6'.repeat(16),requestId='check-281';
const sid=n=>'s-'+n.toString(16).padStart(16,'0');
const members=[1,2].map(i=>({agent:'gemini',label:'Gemini '+(i===1?'A':'B'),session:sid(i),role:'role'+i,handle:'private'}));
const health={app:'ai-studio-v21',rootHash:createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
const agents=Object.fromEntries(['codex','gemini','claude'].map(a=>[a,{online:true}]));
const started={id,members,status:'running',mode:'ask',topic:'task',stage:'ask',calls:2,budget:2,review:false,lead:'codex',
 messages:members.map(m=>({member:m.label,session:m.session,stage:'ask',status:'sent',question:'internal prompt',handle:'private'})),
 notes:['note text'],token:key,createdAt:'2026-12-25T00:00:00Z'};
const done={...started,stage:'done',status:'done',messages:started.messages.map((m,i)=>({...m,status:'done',answer:'answer '+i}))};
const alert={id:'manual',agent:'gemini',harness:'Antigravity',code:'restart_required',reason:'连接需升级。',action:'请重启。',
 reasonEn:'Upgrade required.',actionEn:'Please restart.',secret:'private'};
const inventory={adapters:[{agent:'gemini',online:true,max:6,name:'Gemini',model:'G',private:'hidden'}],busy:false,
 sessions:Array.from({length:7},(_,i)=>({id:sid(i),label:'G '+i,agent:'gemini',model:'G',status:'ready',turns:3,handle:'private'})),
 runs:[done]};
function transport(reply,alerts=[]){
 const events=[];
 const request=async(url,opts)=>{
  const u=new URL(url),path=u.pathname.replace(/^\/api\/p\/p-[0-9a-f]{16}\//,'/api/');
  const event={path,route:u.pathname,body:opts.body?JSON.parse(opts.body):null,headers:opts.headers};
  events.push(event);
  if(u.origin!=='http://127.0.0.1:48733'||opts.redirect!=='error')throw Error('identity');
  if(path==='/health')return Response.json(health);
  if(path==='/api/agent')return Response.json({key,agents,attention:alerts});
  if(path==='/api/attention')return Response.json({alerts});
  const value=await reply(event);
  return value instanceof Response?value:Response.json(value);
 };
 return {events,posts:()=>events.filter(e=>e.body),go:(args,o)=>run(args,{request,wait:async()=>{},timeout:250,...o})};
}
const body=args=>parse(args).sessionPlan.body;
const dispatch=['ask','gemini*2','task','--fresh','--request-id',requestId];
function env(t,name,value){
 const old=process.env[name];process.env[name]=value;
 t.after(()=>{if(old===undefined)delete process.env[name];else process.env[name]=old});
}
test('offline session help and schemas remain separate from legacy routing',async t=>{
 env(t,'AI_HUB_LANG','en');
 const offline=args=>run(args,{request:()=>assert.fail('network')});
 assert.match((await offline(['help','sessions'])).help,/--with-memory/);
 const schemas=await offline(['schema','sessions-all']);
 assert.equal(schemas.length,3);
 assert.equal(schemas[0].annotations.readOnlyHint,true);
 assert.deepEqual(await offline(['schema','session_start']),schemas[1]);
 assert.equal((await offline(['schema','all'])).length,14);
 for(const cmd of ['ask','chat','auto','review']){
  assert.equal(parse([cmd,'codex,gemini','x*y']).cmd,cmd);
  assert.equal(body([cmd,'gemini*2','q']).mode,cmd);
 }
});
test('plans mixed agents, roles, continued and fresh peers, opt-in memory and budgets',()=>{
 const auto=body(['auto','--pool','gemini','--workers','3','topic','--review','--budget','12','--role','A','--role','B']);
 assert.equal(auto.review,true);assert.equal(auto.budget,12);assert.equal(auto.lead,'codex');
 assert.deepEqual(auto.members,[{agent:'gemini',role:'A'},{agent:'gemini',role:'B'},{agent:'gemini'}]);
 assert.equal(auto.policy,'fresh');assert.equal(auto.withMemory,undefined);
 const resume=body(['chat','gemini','q','--session',sid(1),'--session',sid(2)]);
 assert.deepEqual(resume.members,body(['chat','gemini','q','--session',sid(1)+','+sid(2)]).members);
 assert.equal(resume.policy,'continue');assert.equal(resume.budget,2);
 const mixed=body(['review','codex,gemini*2','q','--session',sid(3)+',fresh,fresh','--with-memory']);
 assert.equal(mixed.budget,10);assert.equal(mixed.withMemory,true);assert.equal(mixed.policy,'auto');
 assert.deepEqual(mixed.members,[{agent:'codex',session:sid(3)},{agent:'gemini'},{agent:'gemini'}]);
 assert.equal(body(['auto','codex*3','q','--policy','auto','--from',id]).from,id);
 assert.equal(body(['auto','gemini*6','q']).budget,8);
 assert.equal(body(['auto','gemini*6','q','--review']).budget,20);
 assert.equal(body(['ask','other-agent*2','q']).members[0].agent,'other-agent');
});
test('malformed selectors, unsupported sharing, wrong recipients and insufficient budgets fail before I/O',async()=>{
 const events=[];
 const bad=[
  ['ask','gemini*7','x'],['ask','codex*4','x'],['chat','gemini*,codex','q','--fresh'],['ask','gemini*0','x'],
  ['ask','gemini*2','x','--session',sid(1)],['ask','gemini*2','x','--session',sid(1)+','+sid(1)],
  ['ask','gemini','x','--fresh','--session',sid(1)],['ask','gemini','x','--policy','continue'],
  ['ask','gemini','x','--fresh','--from',id],['ask','gemini','x','--from',id,'--session',sid(1)],
  ['ask','gemini*2','x','--search'],['ask','gemini*2','x','--image','x.png'],['ask','gemini*2','x','--handoff'],
  ['chat','gemini*2','x','--role','x'.repeat(321)],['review','gemini*1','x'],['review','gemini*2','x','--budget','6'],
  ['auto','--pool','gemini','--workers','3','t','--review','--budget','10'],['auto','gemini*2','t','--budget','25'],
  ['ask','gemini*2','x\u0000'],['ask','gemini*2','x\ud800'],['ask','gemini*2','题'.repeat(24001)],
  ['sessions','archive',id],['sessions','stop',sid(1)],['sessions','intervene',id],['sessions','pause',id,'--note','q'],
  ['sessions','intervene',id,'--note','t'.repeat(1201)],['sessions','result',id,'--request-id',requestId],
  ['sessions','result',id,'--message','0'],['sessions','result',id,'--message','2','--full'],['sessions','--limit','21'],
  ['sessions','status','--note','xx'],['sessions','result','../../id'],['sessions','stop',id,'--wait']
 ];
 for(const args of bad)await assert.rejects(run(args,{request:()=>events.push(args)}),{code:'INVALID_ARGUMENT'},args.join(' ').slice(0,100));
 assert.equal(events.length,0);
});
test('project-scoped requests use tokens only on writes, return immediately and read lost receipts without a new POST',async t=>{
 env(t,'AI_HUB_PROJECT',project);
 const mock=transport(({body})=>{if(body)throw Error('lost:private');return started});
 await assert.rejects(mock.go(dispatch),{code:'RECEIPT_UNKNOWN',dispatchKnown:false,requestId,next:'sessions result --request-id '+requestId});
 const out=await mock.go(['sessions','result','--request-id',requestId]);
 assert.equal(out.id,id);assert.equal(out.status,'running');
 assert.equal(mock.posts().length,1);
 const event=mock.posts()[0];
 assert.match(event.body.nonce,/^[a-f0-9-]{36}$/);
 assert.equal(event.body.nonce,requestKey(requestId));
 assert.equal(event.headers['X-AI-Hub-Token'],key);
 assert.equal(mock.events.at(-1).route,'/api/p/'+project+'/sessions/request/'+event.body.nonce);
 assert.equal(mock.events.at(-1).headers['X-AI-Hub-Token'],undefined);
 assert.equal(mock.events.filter(e=>e.path==='/api/agent').length,1);
 assert.doesNotMatch(JSON.stringify(out),/private|internal prompt|note text|task|7777777/);
 await assert.rejects(transport(()=>({found:false})).go(['sessions','result','--request-id',requestId]),{code:'NOT_FOUND'});
});
test('read progress and single replies; explicit full returns text without handles or credentials',async()=>{
 const mock=transport(({body})=>body?started:done);
 const progress=[];
 const out=await mock.go([...dispatch,'--wait','--progress'],{progress:r=>progress.push(r)});
 assert.equal(mock.posts().length,1);assert.equal(progress.length,1);
 assert.equal(out.status,'done');assert.equal(out.messages[0].length,8);
 assert.doesNotMatch(JSON.stringify([out,progress]),/answer|prompt|private|note text|role1/);
 const single=await mock.go(['sessions','result',id,'--message','2']);
 assert.equal(single.message.answer,'answer 1');assert.doesNotMatch(JSON.stringify(single),/answer 0|internal prompt/);
 const full=await mock.go(['sessions',id,'--full']);
 assert.deepEqual(full.notes,['note text']);assert.equal(full.members[0].role,'role1');
 assert.equal(full.topic,'task');assert.equal(full.messages[0].answer,'answer 0');
 assert.doesNotMatch(JSON.stringify(full),/private|777777|internal prompt/);
 await assert.rejects(mock.go(['sessions',id,'--message','3']),{code:'INVALID_ARGUMENT'});
 const pending=transport(()=>({...started,stage:'waiting_quota',calls:0,retryAt:started.createdAt,messages:[]}));
 const future=await pending.go(['sessions',id,'--message','2','--receipts']);
 assert.equal(future.message,null);assert.equal(future.next,'sessions result '+id+' --message 2 --receipts');
 const timeout=await pending.go([...dispatch,'--wait'],{timeout:0});
 assert.equal(timeout.code,'WAIT_TIMEOUT');assert.equal(timeout.retryAt,started.createdAt);
 assert.equal(pending.posts().length,1);
});
test('failed or malformed acknowledgements never count as success or trigger retries',async()=>{
 for(const broken of [{...started,members:[members[0]]},{...started,mode:'chat'},{...done,messages:[{...done.messages[0],answer:''}]}]){
  const mock=transport(()=>broken);
  await assert.rejects(mock.go(dispatch),{dispatchKnown:false,code:'INVALID_RECEIPT',next:'sessions result --request-id '+requestId});
  assert.equal(mock.posts().length,1);
 }
 const failed=transport(()=>({...started,status:'error',error:'actual secret and private'}));
 const out=await failed.go(dispatch);
 assert.equal(out.code,'ATTENTION_REQUIRED');assert.doesNotMatch(JSON.stringify(out),/private|secret/);
 const busy=transport(()=>Response.json({},{status:409}));
 await assert.rejects(busy.go(dispatch),{code:'REQUEST_CONFLICT',dispatchKnown:true});
 const long='题'.repeat(24000);
 const large=transport(()=>({...started,topic:long}));
 await large.go(['ask','gemini*2',long]);assert.equal(large.posts()[0].body.topic,long);
});
test('status and paged session inventory expose user action alerts and omit all private fields',async t=>{
 env(t,'AI_HUB_LANG','en');
 const mock=transport(()=>inventory,[alert,{...alert,agent:'codex',code:'connection_check'}]);
 for(const cmd of [['status'],['status','--full'],['sessions','status'],['sessions']]){
  const out=await mock.go(cmd);
  assert.equal(out.attention.length,2);assert.equal(out.attention[0].action,alert.actionEn);
  assert.match(out.attentionAction,/Notify the user/);
  assert.doesNotMatch(JSON.stringify(out),/hidden|private|internal prompt|answer 0/);
 }
 const page=await mock.go(['sessions','list','--offset','5','--limit','1','--agent','gemini']);
 assert.equal(page.next,6);assert.equal(page.sessionCount,7);assert.equal(page.sessions[0].id,sid(5));
 assert.equal(mock.posts().length,0);
 const clear=await transport(()=>inventory).go(['sessions','status']);
 assert.equal(clear.attention,undefined);assert.equal(clear.sessions,undefined);
});
test('explicit controls apply to one exact session or run, with no start or polling',async()=>{
 const mock=transport(({body})=>body.action==='archive'?{ok:true}:{...started,
  status:body.action==='stop'?'stopped':body.action==='pause'?'paused':'running',notes:[body.note||'text']});
 for(const action of ['pause','resume','stop','intervene']){
  const note=action==='intervene'?['--note','use this']:[];assert.equal((await mock.go(['sessions',action,id,...note])).code,undefined);
  assert.deepEqual(mock.posts().at(-1).body,{action,id,...(note.length?{note:note[1]}:{})});
 }
 assert.deepEqual(await mock.go(['sessions','archive',sid(2)]),{ok:true,id:sid(2),status:'archived'});
 assert.deepEqual(mock.posts().at(-1).body,{action:'archive',id:sid(2)});
 assert.equal(mock.posts().length,5);
});
const rpc=(method,params={})=>({id:1,jsonrpc:'2.0',method,params});
async function client(options){
 const h=session(options);
 await h(rpc('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}));
 await h({jsonrpc:'2.0',method:'notifications/initialized'});
 const names=(await h(rpc('tools/list'))).result.tools.map(t=>t.name);
 const call=(name,args)=>h(rpc('tools/call',{name:'hub_'+name,arguments:args}));
 return {names,call};
}
const value=r=>JSON.parse(r.result.content[0].text);
const input={mode:'ask',members:[{agent:'gemini'},{agent:'gemini',role:'writer'}],budget:2,topic:'task',confirmed:true,requestId};
const fid=i=>'f-'+String(i).repeat(16);
const material={id:fid(1),name:'source.md',size:120,sha256:'b'.repeat(64),kind:'text',path:'private'};
const artifact={...material,id:fid(2),name:'result.md'};
const delivered={...done,version:6,confirmed:2,received:2,uncertain:0,requireFull:true,deliver:true,inputs:[material],
 messages:done.messages.map((m,i)=>({...m,outputs:[{...artifact,id:fid(i+2)}],tool:'reader',sentAt:started.createdAt,
  evidence:{verified:true,pages:3,content:'private'}}))};
test('session file permissions use explicit shared IDs and reject mismatched modes before I/O',async()=>{
 const events=[];
 const files=['--file-id',fid(1)],deliver=['--deliver'];
 for(const extra of [['--file-id','C:\\sample.png'],['--file-id','w-'+'0'.repeat(16)],[...files,...files],
  Array.from({length:7},(_,i)=>['--file-id',fid(i)]).flat(),['--original'],['--require-full'],
  [...files,'--original','--require-full'],['--native-image'],[...deliver,'--handoff'],['--files','yes']])
  await assert.rejects(run([...dispatch,...extra],{request:()=>events.push(extra)}),{code:'INVALID_ARGUMENT'});
 for(const args of [['chat','gemini*2','task',...deliver,'--native-image'],['chat','gemini*2','task','--handoff'],
  ['chat','gemini*1','task',...deliver,'--handoff'],
  ['ask','gemini,codex','task','--fresh',...files],['ask','codex','task',...deliver],['ask','codex*1','task','--native-image',...deliver],
  ['sessions',id,'--after','-1'],['sessions',id,'--after','25'],['sessions',id,'--after','0','--message','1'],
  ['sessions',id,'--after','0','--full'],['sessions','status','--receipts']])
  await assert.rejects(run(args,{request:()=>events.push(args)}),{code:'INVALID_ARGUMENT'});
 assert.deepEqual(events,[]);
 const chat=body(['chat','gemini*2','task',...files,'--file-id',fid(2),'--original',...deliver,'--handoff']);
 assert.deepEqual(chat.fileIds,[fid(1),fid(2)]);assert.equal(chat.imageMode,'original');assert.equal(chat.handoff,true);
 const gen=body(['ask','gemini','task',...deliver,'--native-image']);
 assert.equal(gen.nativeImage,true);assert.equal(gen.deliver,true);assert.equal(gen.handoff,undefined);
 assert.equal(body([...dispatch,...files,'--require-full']).requireFull,true);
 assert.equal(parse(['ask','gemini','task',...files,'--require-full']).cmd,'ask');
});
test('MCP and CLI keep the same closed input and file handoff permissions',async()=>{
 const calls=[],h=await client({sessions:true,dispatch:true,run:async args=>{calls.push(args);return {ok:true}}});
 for(const patch of [{fileIds:['C:\\sample.png']},{fileIds:[fid(1),fid(1)]},{fileIds:[fid(1)],imageMode:'auto'},
  {imageMode:'original'},{fileIds:[fid(1)],imageMode:'original',requireFull:true},{nativeImage:true},{deliver:true,handoff:true},
  {mode:'chat',handoff:true},{mode:'chat',deliver:true,nativeImage:true},{fileIds:[fid(1)],members:[{agent:'codex'}]}])
  assert.equal(value(await h.call('session_start',{...input,...patch})).code,'INVALID_INPUT');
 for(const patch of [{after:0},{id,after:0,full:true},{id,after:0,message:1},{files:true},{id,receipts:'yes'}])
  assert.equal(value(await h.call('sessions',patch)).code,'INVALID_INPUT');
 assert.equal(calls.length,0);
 const chat={...input,mode:'chat',fileIds:[fid(1)],imageMode:'original',deliver:true,handoff:true};
 assert.equal(value(await h.call('session_start',chat)).ok,true);
 const sent=body(calls.pop());
 assert.equal(sent.imageMode,'original');assert.deepEqual(sent.fileIds,chat.fileIds);assert.equal(sent.handoff,true);
 assert.equal(value(await h.call('session_start',{...input,nativeImage:true,deliver:true})).ok,true);
 assert.equal(body(calls.pop()).nativeImage,true);
});
test('metadata and delivery evidence are opt-in even in full results, with answer and input identity checks',async()=>{
 const mock=transport(()=>delivered);
 const h=await client({sessions:true,dispatch:true,run:mock.go});
 const first=value(await h.call('session_start',{...input,fileIds:[fid(1)],deliver:true,requireFull:true}));
 assert.equal(first.inputCount,1);assert.equal(first.messages[1].outputCount,1);
 assert.deepEqual([first.planned,first.calls,first.confirmed,first.received,first.uncertain],[2,2,2,2,0]);
 assert.doesNotMatch(JSON.stringify(first),/private|reader|source\.md|result\.md|answer|sha256|evidence|sentAt/);
 assert.doesNotMatch(JSON.stringify(await mock.go(['sessions',id,'--full'])),/private|source\.md|result\.md|evidence|sentAt/);
 const single=value(await h.call('sessions',{id,message:2,files:true,receipts:true}));
 assert.deepEqual(single.message.evidence,{verified:true,pages:3});assert.equal(single.message.sentAt,started.createdAt);
 assert.equal(single.message.tool,'reader');assert.equal(single.message.answer,'answer 1');
 assert.equal(single.message.outputs[0].id,fid(3));assert.equal(single.inputs[0].sha256,material.sha256);
 assert.doesNotMatch(JSON.stringify(single),/private|answer 0|internal prompt|note text/);
 assert.equal(mock.posts().length,1);
 for(const patch of [{requireFull:false},{inputs:[]},{inputs:[{...material,id:fid(4)}]},
  {messages:delivered.messages.map(m=>({...m,outputs:[]}))},{messages:delivered.messages.map(m=>({...m,evidence:null}))},
  {inputs:[{...material,name:'C:\\secret'}]},{received:1},{confirmed:1},{uncertain:2},{deliver:false}]){
  const broken=transport(()=>({...delivered,...patch}));
  await assert.rejects(broken.go([...dispatch,'--file-id',fid(1),'--require-full','--deliver']),
   {code:'INVALID_RECEIPT',dispatchKnown:false});
  assert.equal(broken.posts().length,1);
 }
});
test('incremental answers never skip an unfinished earlier sibling and stop waiting at the first complete prefix',async()=>{
 const pending={...started,version:2,confirmed:2,received:1,uncertain:1,messages:[started.messages[0],done.messages[1]]};
 let count=0;
 const mock=transport(()=>++count<3?pending:delivered);
 const zero=await mock.go(['sessions',id,'--after','0']);
 assert.equal(zero.cursor,0);assert.deepEqual(zero.messages,[]);assert.equal(zero.next,'sessions result '+id+' --after 0');
 const page=await mock.go(['sessions',id,'--after','0','--wait','--files','--receipts']);
 assert.equal(page.cursor,2);assert.equal(page.next,undefined);assert.equal(page.messages[0].answer,'answer 0');
 assert.equal(page.messages[1].outputs[0].name,artifact.name);assert.equal(page.messages[0].evidence.verified,true);
 assert.equal(mock.posts().length,0);
 const many=Array.from({length:6},(_,i)=>({...members[0],label:'Gemini '+i,session:sid(i)}));
 const all={...done,calls:6,budget:6,members:many,messages:many.map((m,i)=>({...done.messages[0],member:m.label,session:m.session,answer:'reply '+i}))};
 const h=await client({sessions:true,run:transport(()=>all).go});
 const first=value(await h.call('sessions',{id,after:0}));
 assert.equal(first.messages.length,5);assert.equal(first.cursor,5);assert.equal(first.next,'sessions result '+id+' --after 5');
 const last=value(await h.call('sessions',{id,after:first.cursor}));
 assert.equal(last.messages.length,1);assert.equal(last.messages[0].answer,'reply 5');assert.equal(last.cursor,6);
 assert.equal(last.next,undefined);assert.doesNotMatch(JSON.stringify(last),/private|reply 4/);
});
test('rechecking and recovering use only the original run and never introduce an implicit budget or replacement',async()=>{
 const missing={member:members[1].label,stage:'ask',status:'error'};
 const failed={...done,version:9,status:'error',confirmed:2,received:1,uncertain:1,recoverable:true,needsHandoff:true,missing:[{...missing,question:'private'}],
  messages:[done.messages[0],{...started.messages[1],status:'error'}]};
 const recovered={...done,version:12,confirmed:3,received:2,uncertain:1,calls:3,budget:3,
  members:[members[0],{...members[1],session:sid(3),previousSessions:[sid(2)]}]};
 const mock=transport(({body})=>body?.action==='recheck'?failed:recovered);
 const read=await client({sessions:true,run:mock.go}),h=await client({sessions:true,dispatch:true,run:mock.go});
 const action={id,action:'recover',version:9,requestId,confirmed:true};
 assert.equal((await read.call('session_control',action)).error.code,-32602);
 for(const patch of [{requestId:undefined},{version:-1},{version:1.5},{version:undefined},{budget:25},{confirmed:false},
  {note:'x'},{id:sid(1)},{action:'recheck'},{action:'pause'},{action:'resume'},{action:'stop'}]){
  const args={...action,...patch};for(const [k,v] of Object.entries(args))if(v===undefined)delete args[k];
  assert.equal(value(await h.call('session_control',args)).code,'INVALID_INPUT');
 }
 const plain=['sessions','recover',id,'--version','9','--request-id',requestId];
 await assert.rejects(mock.go(plain),{code:'INVALID_ARGUMENT'});
 const request={action:'recover',id,nonce:requestKey(requestId),version:9,confirmed:true};
 assert.deepEqual(body([...plain,'--confirmed']),request);
 assert.equal(mock.events.length,0);
 const checked=value(await h.call('session_control',{id,action:'recheck',confirmed:true}));
 assert.deepEqual(mock.posts()[0].body,{id,action:'recheck'});
 assert.deepEqual(checked.missing,[missing]);assert.equal(checked.recoverable,true);assert.equal(checked.needsHandoff,true);
 assert.equal(checked.minimumBudget,3);assert.equal(checked.version,9);assert.equal(checked.uncertain,1);assert.ok(checked.billing);
 assert.doesNotMatch(JSON.stringify(checked),/private|answer 0|internal prompt/);
 const out=value(await h.call('session_control',{...action,handoff:true,budget:3}));
 assert.deepEqual(mock.posts()[1].body,{...request,handoff:true,budget:3});
 assert.deepEqual([out.planned,out.calls,out.confirmed,out.received,out.uncertain],[2,3,3,2,1]);
 assert.equal(out.members[1].previousSessions,undefined);
 const result=value(await h.call('sessions',{requestId,message:2,receipts:true}));
 assert.deepEqual(result.members[1].previousSessions,[sid(2)]);assert.equal(result.message.answer,'answer 1');
 assert.equal(mock.posts().length,2);
 const lost=transport(({body})=>{if(body)throw Error('private');return recovered});
 await assert.rejects(lost.go([...plain,'--confirmed','--handoff','--budget','3']),
  {code:'RECEIPT_UNKNOWN',dispatchKnown:false,requestId,next:'sessions result --request-id '+requestId});
 assert.equal((await lost.go(['sessions','result','--request-id',requestId])).id,id);assert.equal(lost.posts().length,1);
});
test('a preflight failure can leave a failed message with zero attempted calls',async()=>{
 const aborted={...started,calls:0,confirmed:0,received:0,uncertain:0,status:'stopped',version:3,
  messages:started.messages.map(m=>({...m,status:'stopped'})),needsHandoff:false,recoverable:true};
 const out=await transport(()=>aborted).go(['sessions',id]);
 assert.equal(out.calls,0);assert.equal(out.messages.length,2);assert.equal(out.uncertain,0);assert.equal(out.minimumBudget,2);
});
test('stdio --sessions stays read only until --allow-dispatch, rejects duplicate switches',()=>{
 const {spawnSync}=require('node:child_process');
 const input=[rpc('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}),
  {jsonrpc:'2.0',method:'notifications/initialized'},{...rpc('tools/list'),id:2}].map(m=>JSON.stringify(m)+'\n').join('');
 const invoke=args=>spawnSync(process.execPath,['mcp.cjs',...args],{cwd:__dirname,input,encoding:'utf8',timeout:8000,windowsHide:true});
 for(const dispatch of [false,true]){
  const res=invoke(dispatch?['--sessions','--allow-dispatch']:['--sessions']);
  assert.equal(res.status,0,res.stderr);
  const list=res.stdout.trim().split('\n').map(s=>JSON.parse(s)).find(m=>m.id===2).result.tools;
  assert.equal(list.some(t=>t.name==='hub_sessions'),true);
  assert.equal(list.some(t=>t.name==='hub_session_start'),dispatch);
  assert.equal(list.some(t=>t.name==='hub_session_control'),dispatch);
 }
 assert.equal(invoke(['--sessions','--sessions']).status,2);
});
test('optional MCP tools keep discovery, read-only mode, consent and closed inputs aligned',async()=>{
 const calls=[],run=async args=>{calls.push(args);return {ok:true}};
 const legacy=await client({dispatch:true,run}),read=await client({sessions:true,run}),write=await client({sessions:true,dispatch:true,run});
 assert.equal(legacy.names.includes('hub_sessions'),false);
 assert.equal(read.names.includes('hub_sessions'),true);
 assert.equal((await read.call('session_start',input)).error.code,-32602);
 assert.equal((await read.call('session_control',{id,action:'pause',confirmed:true})).error.code,-32602);
 for(const patch of [{topic:'--help'},{confirmed:false},{requestId:'short'},{budget:1},{mode:'flow'},{withMemory:1},
  {project},{file:'x'},{members:[{agent:'gemini',role:'--session'}]},{members:[{agent:'gemini',path:'local'}]},
  {members:[{agent:'gemini',session:sid(1)},{agent:'gemini',session:sid(1)}]}]){
  assert.equal(value(await write.call('session_start',{...input,...patch})).code,'INVALID_INPUT');
 }
 for(const args of [{id,requestId},{id,full:true,message:1},{limit:2,id},{action:'stop',id},{id:'../x'}])
  assert.equal(value(await read.call('sessions',args)).code,'INVALID_INPUT');
 assert.equal(value(await write.call('session_control',{id,action:'intervene',confirmed:true})).code,'INVALID_INPUT');
 assert.equal(calls.length,0);
 assert.equal(value(await write.call('session_start',input)).ok,true);
 assert.deepEqual(body(calls.pop()).members,input.members);
 assert.equal(value(await write.call('session_control',{id,action:'intervene',note:'text',confirmed:true})).ok,true);
 assert.deepEqual(calls.pop(),['sessions','intervene',id,'--note','text']);
 assert.equal(argv('hub_session_start',input,false),null);
});
test('MCP through agent CLI preserves one session receipt and full-text limits using only the injected transport',async()=>{
 const mock=transport(({path,body})=>path==='/api/sessions'&&!body?inventory:body?started:done,[alert]);
 const h=await client({sessions:true,dispatch:true,run:mock.go});
 assert.equal(value(await h.call('status',{})).attention[0].code,'restart_required');
 assert.equal(value(await h.call('sessions',{})).attention[0].harness,'Antigravity');
 assert.equal(value(await h.call('session_start',input)).id,id);
 assert.equal(value(await h.call('sessions',{requestId,message:2})).message.answer,'answer 1');
 assert.equal(mock.posts().length,1);
 const huge=await client({sessions:true,run:async()=>({id,text:'x'.repeat(270000)})});
 const result=value(await huge.call('sessions',{id,full:true}));
 assert.equal(result.code,'TOO_LARGE');assert.equal(result.next,'sessions result '+id+' --message 1');
 const after=await client({sessions:true,run:async()=>({id,messages:[{number:6,answer:'x'.repeat(270000)}]})});
 assert.equal(value(await after.call('sessions',{id,after:5})).next,'sessions result '+id+' --message 6');
});
test('MCP session frames preserve fully escaped 24k Chinese topics and reject oversized frames without dispatch',async()=>{
 const {serve}=require('./mcp.cjs'),{Readable,PassThrough}=require('node:stream');
 const topic='中'.repeat(23998)+'🌿',calls=[];
 const msg=rpc('tools/call',{name:'hub_session_start',arguments:{...input,topic}});msg.id=2;
 const frame=Buffer.from(JSON.stringify(msg).replaceAll('中','\\u4e2d')+'\n');
 const output=new PassThrough();let wire='';
 output.on('data',chunk=>{wire+=chunk.toString()});
 await serve({sessions:true,dispatch:true,run:async args=>{calls.push(args);return {ok:true}},output,
  input:Readable.from([
   JSON.stringify(rpc('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}))+'\n',
   JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n',
   Buffer.alloc(180001,32),frame,frame.subarray(0,120000),frame.subarray(120000)
  ])});
 assert.equal(calls.length,1);assert.equal(body(calls[0]).topic,topic);
 assert.equal(wire.trim().split('\n').map(s=>JSON.parse(s)).filter(r=>r.error?.code===-32700).length,1);
});
test('real local router with isolated mock adapters covers parallel asks, follow-up, review, archival and alerts',async t=>{
 env(t,'AI_HUB_PROJECT','home');
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const temp=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(path.join(temp,'hub-session-cli-'));
 const calls=[];let counter=0;
 const fake=(name,max)=>({name,max,status:()=>({online:true,model:'test',epoch:'1'.repeat(32)}),
  async run({onSent,previous,question,lane}){
   const handle=previous||{key:(++counter).toString(16).padStart(32,'0')},route=handle.key.slice(-8);
   onSent({route});calls.push({name,lane,question,route});
   return {answer:name+' '+lane+' answer',handle,route,model:'fake'};
  }});
 const drivers={classic:'idle',check:async()=>{},agents:()=>agents,attention:()=>[alert],
  sessionAdapters:{gemini:fake('Gemini',6),codex:fake('Codex',3)},run:()=>assert.fail('legacy driver')};
 let app;
 t.after(()=>{
  app?.close();
  assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^hub-session-cli-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true});
 });
 app=await require('./hub.cjs').start({port:0,root,drivers});
 const request=async(url,opts)=>{
  const u=new URL(url);
  const res=await fetch(app.origin+u.pathname,{...opts,headers:{...opts.headers,Origin:app.origin}});
  return {ok:res.ok,status:res.status,url,json:()=>res.json()};
 };
 const go=(args,o)=>run(args,{request,wait:async()=>{},timeout:8000,...o});
 const mcp=await client({sessions:true,dispatch:true,run:go});
 assert.equal(value(await mcp.call('status',{})).attention[0].code,'restart_required');
 const start=value(await mcp.call('session_start',input));
 assert.equal(start.status,'running');
 const complete=await go(['sessions','result','--request-id',requestId,'--wait']);
 assert.equal(complete.status,'done');assert.equal(calls.length,2);
 assert.equal(complete.id,start.id);assert.notEqual(calls[0].route,calls[1].route);
 assert.equal(value(await mcp.call('session_start',input)).id,start.id);
 assert.equal(calls.length,2);
 const next=await go(['chat','gemini*2','continue','--from',start.id,'--wait','--full']);
 assert.deepEqual(next.members.map(m=>m.session),complete.members.map(m=>m.session));
 assert.equal(calls.length,4);assert.equal(calls[0].route,calls[2].route);assert.match(calls[3].question,/Gemini A answer/);
 const mixed=await go(['auto','gemini*2,codex','plan','--review','--with-memory','--budget','12','--wait']);
 assert.equal(mixed.status,'done');assert.equal(mixed.calls,11);assert.equal(mixed.withMemory,true);
 assert.equal(mixed.messages.filter(m=>m.target).length,3);
 const merged=value(await mcp.call('sessions',{id:mixed.id,message:11}));
 assert.match(merged.message.answer,/Gemini A answer/);
 const first=next.members[0].session;
 assert.equal((await go(['sessions','archive',first])).ok,true);
 const list=await go(['sessions']);
 assert.equal(list.attention[0].code,'restart_required');
 assert.equal(list.sessions.find(s=>s.id===first).status,'archived');
 await assert.rejects(go(['ask','gemini','again','--session',first]),{code:'REJECTED'});
 assert.equal(calls.length,15);
});
test('isolated loopback sessions bind the real shared file store, tool receipts and versioned recovery to a fake driver',async t=>{
 env(t,'AI_HUB_PROJECT','home');
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const temp=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(path.join(temp,'hub-session-cli-'));
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const calls=[];let app,late,failed=false;
 const fake={name:'Gemini',max:6,status:()=>({online:true,model:'test',epoch:'1'.repeat(32)}),
  recheck:()=>late,
  async run({onSent,previous,lane,topic,transfer,attemptId}){
   const handle=previous||{key:(calls.length+1).toString(16).padStart(32,'0')},route=handle.key.slice(-8);
   const call={lane,route};calls.push(call);onSent({route});
   const base={answer:'reply '+lane,handle,route,model:'fake'};
   if(topic==='recover'&&lane==='B'&&!failed){failed=true;throw Error('lost response')}
   if(topic==='late'){late=base;throw Error('late response')}
   if(!transfer)return base;
   const q=fs.mkdtempSync(path.join(root,'mock-')),token='unit-token',job=transfer.stage(q,token);
   call.files=job.inputs.map(f=>f.name);
   const read=f=>fs.readFileSync(path.join(q,'input',f.alias),'utf8');
   const marks=job.inputs.filter(f=>f.kind==='page').map(f=>read(f).match(/【本页校验码】([0-9a-f]{8})/)[1]);
   let text=(job.inputs.some(f=>f.kind==='image')?'【已看图】':'')+base.answer;
   if(marks.length)text+='\n【页签】'+marks.join(' ');
   if(job.deliver){
    const name=lane+(job.native?'.png':'.md');
    fs.writeFileSync(path.join(q,'output',name),job.native?png:Buffer.from('delivered '+lane));
    if(job.native)fs.writeFileSync(path.join(q,'native1.json'),JSON.stringify({key:handle.key,route,name,sha256:createHash('sha256').update(png).digest('hex')}));
    text+='\n'+(job.native?'【原图】':'【交件】')+name;
   }
   return {...base,...transfer.accept({q,d:q,packet:{job,token},text,sent:{key:handle.key,route},hide:[token],attemptId})};
  }};
 t.after(()=>{
  app?.close();
  assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^hub-session-cli-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true});
 });
 const drivers={classic:'idle',check:async()=>{},agents:()=>agents,sessionAdapters:{gemini:fake},run:()=>assert.fail('legacy driver')};
 app=await require('./hub.cjs').start({port:0,root,drivers});
 const request=async(url,opts)=>{
  const u=new URL(url),res=await fetch(app.origin+u.pathname+u.search,{...opts,headers:{...opts.headers,Origin:app.origin}});
  return {ok:res.ok,status:res.status,url,json:()=>res.json()};
 };
 const go=(args,o)=>run(args,{request,wait:async()=>{},timeout:8000,...o});
 const mcp=await client({sessions:true,dispatch:true,run:go});
 const headers={Origin:app.origin,'X-AI-Hub-Panel':'2'};
 const {key}=await (await fetch(app.origin+'/api/agent',{headers})).json();
 const upload=async(name,body)=>{
  const res=await fetch(app.origin+'/api/files',{method:'POST',headers:{...headers,'X-AI-Hub-Token':key,
   'Content-Type':'application/octet-stream','X-AI-Hub-Name':encodeURIComponent(name)},body});
  assert.equal(res.status,201);return res.json();
 };
 const file=await upload('brief.md',Buffer.from('测'.repeat(13000))),photo=await upload('sample.png',png);
 for(const extra of [[],['--require-full']])
  await assert.rejects(go(['ask','gemini*2','unauthorized','--file-id',photo.id,...extra]),{code:'REJECTED'});
 assert.equal(calls.length,0);
 const task=value(await mcp.call('session_start',{...input,mode:'chat',fileIds:[file.id],requireFull:true,deliver:true,handoff:true}));
 const result=value(await mcp.call('sessions',{id:task.id,after:0,wait:true,receipts:true,files:true}));
 assert.equal(result.messages[0].evidence.pages,2);assert.equal(result.messages[0].outputs[0].name,'A.md');
 assert.doesNotMatch(JSON.stringify(result),/unit-token|本页校验码|【页签】|测测/);
 const all=await go(['sessions',task.id,'--wait','--receipts','--files']);
 assert.equal(all.status,'done');assert.equal(all.messages[1].evidence.verified,true);
 assert.deepEqual(calls[1].files,['brief.md','brief.md','A.md']);
 const separate=await go(['chat','gemini*2','separate','--deliver','--wait']);
 assert.equal(separate.status,'done');assert.deepEqual(calls.at(-1).files,[]);
 const image=await go(['ask','gemini*1','image','--file-id',photo.id,'--original','--wait','--files','--full']);
 assert.equal(image.inputs[0].id,photo.id);assert.match(image.messages[0].answer,/【已看图】/);
 const native=await go(['ask','gemini*1','generate','--deliver','--native-image','--wait','--receipts','--files']);
 assert.equal(native.status,'done');assert.equal(native.messages[0].outputs[0].kind,'image');assert.ok(native.messages[0].tool);
 const lateStart=await go(['ask','gemini*1','late','--wait']);
 assert.equal(lateStart.uncertain,1);const before=calls.length;
 const checked=await go(['sessions','recheck',lateStart.id]);
 assert.equal(checked.status,'done');assert.equal(checked.uncertain,0);assert.equal(calls.length,before);
 const arriving=await go(['ask','gemini*1','late','--wait']);
 const autoChecked=await go(['sessions','recover',arriving.id,'--confirmed','--version',String(arriving.version),
  '--request-id','late-recheck','--budget','2','--handoff']);
 assert.equal(autoChecked.status,'done');assert.equal(autoChecked.budget,1);assert.equal(calls.length,before+1);
 late=undefined;
 const afterLate=calls.length;
 const original=await go(['ask','gemini*2','recover','--wait']);
 assert.equal(original.status,'error');assert.deepEqual(original.missing.map(m=>m.member),['Gemini B']);
 assert.equal(original.needsHandoff,true);assert.equal(original.minimumBudget,3);
 const retry={id:original.id,action:'recover',confirmed:true,version:original.version,requestId:'retry-001'};
 for(const patch of [{},{budget:3},{budget:3,handoff:true,version:original.version-1}]){
  const refused=value(await mcp.call('session_control',{...retry,...patch}));
  assert.equal(refused.code,'REJECTED');assert.equal(refused.next,'sessions result '+original.id);
 }
 assert.equal(calls.length,afterLate+2);
 const confirmed={...retry,budget:3,handoff:true};
 const resumed=value(await mcp.call('session_control',confirmed));assert.equal(resumed.id,original.id);
 const final=value(await mcp.call('sessions',{requestId:retry.requestId,wait:true,receipts:true}));
 assert.equal(final.status,'done');assert.equal(final.members[0].session,original.members[0].session);
 assert.deepEqual(final.members[1].previousSessions,[original.members[1].session]);
 assert.deepEqual([final.planned,final.calls,final.confirmed,final.received,final.uncertain],[2,3,3,2,1]);
 assert.equal(value(await mcp.call('session_control',confirmed)).id,original.id);
 assert.deepEqual(calls.slice(afterLate).map(c=>c.lane),['A','B','B']);
});
