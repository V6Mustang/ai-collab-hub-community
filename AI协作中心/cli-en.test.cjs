'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {createHash}=require('node:crypto');
const {EventEmitter}=require('node:events');
const {run,parse}=require('./agent-cli.cjs');
const connect=require('./connect.cjs'),skill=require('./install-skill.cjs');
const url='http://127.0.0.1:48733/';
const cjk=/[\u3400-\u9fff]/;
function language(t,lang='en'){
 const initial=process.env.AI_HUB_LANG;
 t.after(()=>{ if(initial===undefined)delete process.env.AI_HUB_LANG;else process.env.AI_HUB_LANG=initial });
 process.env.AI_HUB_LANG=lang;
}
test('English help, schema and argument errors are offline and keep CLI contracts',async t=>{
 language(t);
 const offline={request:()=>assert.fail('Unexpected request')};
 for(const key of ['main','chat','auto','flow','recover','ask','send','review','result','list','files','retry','status','schema']){
  const {help}=await run(['help',key],offline);
  assert.ok(help.length>12);
  assert.doesNotMatch(help,cjk);
 }
 assert.throws(()=>parse(['result','bad']),e=>e.code==='INVALID_ARGUMENT'&&e.next==='help result'&&/task ID/.test(e.message));
 const schemas=await run(['schema','all'],offline);
 assert.match((await run(['help','auto'],offline)).help,/--search.*--handoff/);
 assert.match(schemas.find(x=>x.name==='hub_auto').description,/search.*handoff/);
 assert.equal(schemas.length,14);
 assert.equal(schemas.find(t=>t.name==='hub_supplement').annotations.readOnlyHint,false);
 assert.equal(schemas.find(t=>t.name==='hub_resolve_search').annotations.readOnlyHint,false);
 assert.deepEqual(await run(['schema','ask'],offline),schemas.find(x=>x.name==='hub_ask'));
 for(const tool of schemas)assert.doesNotMatch(tool.description,cjk);
 const {tools}=require('./schema.cjs');
 for(let i=0;i<tools.length;i++)assert.deepEqual({...schemas[i],description:tools[i].description},tools[i]);
 process.env.AI_HUB_LANG='zh';
 assert.match((await run(['help','auto'],offline)).help,/--search.*--handoff/);
 assert.match((await run(['help','review'],offline)).help,/汇总/);
 assert.deepEqual(await run(['schema','all'],offline),tools);
});
test('readiness preflight in English preserves the service identity and sends nothing',t=>{
 language(t);
 const fixture=(args,online)=>connect.run(args,{platform:'win32',node:'24.0.0',inspect:()=>'2.4.0',
  call:(source,action)=>{
   if(source==='launcher.cjs'){assert.equal(action,'Status');return {url,online}}
   assert.equal(action,'connection');
   return {online:true,active:false,agents:{codex:{online:true},gemini:{online:false},claude:{online:false}}};
  }});
 for(const online of [false,true]){
  const result=fixture(['--check'],online);
  assert.equal(result.online,online);
  assert.equal(result.url,url);
  assert.equal(result.sent,false);
  assert.match(result.message,/Backend/);
  assert.doesNotMatch(result.message,cjk);
 }
 assert.equal(fixture(['bad']).code,'usage');
 assert.throws(()=>skill.run(['bad']),/preflight/);
});
test('Open selects the requested browser language without changing health or JSON origin',async t=>{
 language(t);
 const rootHash=createHash('sha256').update(path.resolve(__dirname).toLowerCase()).digest('hex');
 for(const lang of ['en','zh']){
  process.env.AI_HUB_LANG=lang;
  let opened,receipt;
  const fakeHttp={get(endpoint,options,cb){
   assert.equal(endpoint,url+'health');
   const req=new EventEmitter(),res=Object.assign(new EventEmitter(),{statusCode:200,headers:{}});
   cb(res);
   res.emit('data',Buffer.from(JSON.stringify({app:'ai-studio-v21',rootHash,active:false,pid:42})));
   res.emit('end');
   return req;
  }};
  function spawn(file,args){
   assert.equal(path.basename(file),'explorer.exe');
   opened=args[0];
   const child=Object.assign(new EventEmitter(),{unref(){}});
   queueMicrotask(()=>child.emit('spawn'));
   return child;
  }
  const mocks={'node:http':fakeHttp,'node:child_process':{spawn,execFile(){}}};
  const src=fs.readFileSync(path.join(__dirname,'launcher.cjs'),'utf8');
  const invoke=vm.runInNewContext(src+"\nmain('Open')",{
   __dirname,module:{exports:{}},require:k=>mocks[k]||require(k),process:{env:{SystemRoot:'windows'}},
   AbortSignal,Buffer,console:{log:s=>{receipt=JSON.parse(s)}}
  });
  await invoke;
  assert.equal(opened,lang==='en'?url+'?lang=en':url);
  assert.deepEqual(receipt,{online:true,url,pid:42,active:false});
 }
});
