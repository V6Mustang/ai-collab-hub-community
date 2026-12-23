'use strict';
// Synthetic project, sandbox settings and inert launcher only.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {pathToFileURL}=require('node:url');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {EventEmitter}=require('node:events');
const sha=s=>createHash('sha256').update(s).digest('hex');
const put=(f,x)=>fs.writeFileSync(f,JSON.stringify(x));
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const mkdir=d=>fs.mkdirSync(d,{recursive:true});
const time=()=>new Date().toISOString();
const random=n=>randomBytes(n).toString('hex');
function fixture(t){
 const tmp=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'hub-connector-')));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:50}));
 const root=p.join(tmp,'本地 安装','connector'),meta=p.join(root,'reports'),exchange=p.join(root,'exchange');
 const home=p.join(tmp,'.gemini','config'),config=p.join(home,'config.json'),base=p.join(home,'sidecars');
 const folder=p.join(base,'ai-hub-link'),routefile=p.join(root,'routes.local.json');
 const env={USERPROFILE:tmp,ProgramFiles:tmp,LOCALAPPDATA:tmp};
 const entry=p.resolve(root,'..','vision-entry.cjs');
 for(const dir of [root,p.join(home,'projects')])mkdir(dir);
 for(const f of [p.join(tmp,'nodejs','node.exe'),p.join(tmp,'Programs','antigravity','resources','bin','language_server.exe')]){
  mkdir(p.dirname(f));fs.writeFileSync(f,'inert')
 }
 for(const f of ['installer.cjs','hub-sidecar.cjs'])fs.copyFileSync(p.join(__dirname,f),p.join(root,f));
 fs.copyFileSync(p.resolve(__dirname,'..','vision-entry.cjs'),entry);
 fs.copyFileSync(p.resolve(__dirname,'..','relay-ag.cjs'),p.resolve(root,'..','relay-ag.cjs'));
 const run=(...args)=>require(p.join(root,'installer.cjs')).run(args,env);
 run('init');
 const blank=read(routefile);
 assert.equal(blank.projectId,'');assert.equal(blank.routes.claude.recipient,'');
 const binding={projectId:randomUUID(),routes:{
  claude:{recipient:randomUUID(),model:'claude-sample-high'},
  gemini:{recipient:randomUUID(),model:'gemini-sample-high'}
 }};
 const project=p.join(home,'projects',binding.projectId+'.json');
 put(project,{projectResources:{resources:[{localFolder:{folderUri:pathToFileURL(exchange).href}}]}});
 put(routefile,binding);
 const initial='\ufeff{\n"order":123456789012345678901,"nested":{"sidecars":"}{"},\n"sidecars": {"other":{"enabled":false}}}\n';
 fs.writeFileSync(config,initial);
 return {tmp,root,meta,exchange,home,config,folder,routefile,project,run,entry,binding,initial}
}
test('init preserves private files, dry-run makes no changes, initial install keeps raw backup and unrelated settings',t=>{
 const {root,home,config,folder,routefile,run,entry,binding,initial}=fixture(t);
 run('init');assert.deepEqual(read(routefile),binding);
 assert.match(run('install','--dry-run'),/无写入/);
 assert.equal(fs.readFileSync(config,'utf8'),initial);
 assert.deepEqual(fs.readdirSync(home).sort(),['config.json','projects']);
 const result=run('install');
 for(const id of [binding.projectId,...Object.values(binding.routes).map(r=>r.recipient)])assert.ok(!result.includes(id));
 const backups=fs.readdirSync(home).filter(n=>n.endsWith('.bak'));assert.equal(backups.length,1);
 assert.equal(fs.readFileSync(p.join(home,backups[0]),'utf8'),initial);
 assert.deepEqual(read(config).sidecars,{other:{enabled:false},'ai-hub-link':{projectId:binding.projectId,enabled:true}});
 const updated=fs.readFileSync(config,'utf8');assert.ok(updated.includes('123456789012345678901'));
 const file=n=>p.join(folder,n);
 for(const f of [entry,routefile,p.join(root,'hub-sidecar.cjs')])
  assert.deepEqual(fs.readFileSync(f),fs.readFileSync(file(p.basename(f))));
 assert.deepEqual(read(file('binding.json')),{owner:'AI-Hub/v1',root,project:binding.projectId});
 assert.deepEqual(read(file('sidecar.json')).args,['relay-ag.cjs']);
 assert.deepEqual(fs.readFileSync(file('relay-ag.cjs')),fs.readFileSync(p.resolve(root,'..','relay-ag.cjs')));
 assert.throws(()=>run('install'),/已存在/);
 assert.equal(fs.readFileSync(config,'utf8'),updated);
 assert.equal(fs.readdirSync(home).filter(n=>n.endsWith('.bak')).length,1)
});
test('empty sidecars, missing sidecars and null can be initialized without rewriting unrelated fields',t=>{
 for(const cfg of [{},{sidecars:null},{sidecars:{},misc:'[{'}]){
  const {config,run,binding}=fixture(t);put(config,cfg);
  run('install');assert.deepEqual(read(config),{...cfg,sidecars:{'ai-hub-link':{projectId:binding.projectId,enabled:true}}})
 }
});
test('only the nominated single-resource project is allowed, no writes on mismatch or existing registration',t=>{
 const {config,folder,project,exchange,root,run,initial}=fixture(t);
 const item=d=>({folder:{folderUri:pathToFileURL(d).href}});
 for(const resources of [[],[item(root)],[item(exchange),item(root)]]){
  put(project,{projectResources:{resources}});assert.throws(()=>run('install'),/仅包含/);
  assert.equal(fs.readFileSync(config,'utf8'),initial);assert.equal(fs.existsSync(folder),false)
 }
 put(project,{projectResources:{resources:[item(exchange)]}});
 put(config,{sidecars:{'ai-hub-link':null}});assert.throws(()=>run('install'),/同名/);
 fs.writeFileSync(config,'{"sidecars":{},"sidecars":{}}');assert.throws(()=>run('install'),/歧义/);
 assert.equal(fs.existsSync(folder),false)
});
test('routes reject missing, duplicate, linked, ambiguous and unsafe identifiers',t=>{
 const {binding,routefile,config,initial,run}=fixture(t);
 const invalid=()=>assert.throws(()=>run('--dry-run'),/UUID/);
 for(const change of [
  b=>b.routes.claude.recipient=b.projectId,
  b=>b.routes.gemini.recipient=b.routes.claude.recipient.toUpperCase(),
  b=>b.projectId='../path',
  b=>b.routes.gemini.model='gemini-sample --extra',
  b=>b.routes.gemini.model='claude-sample',
  b=>b.routes.claude.command='invalid',
  b=>delete b.routes.gemini
 ]){
  const b=structuredClone(binding);change(b);put(routefile,b);invalid()
 }
 fs.writeFileSync(routefile,JSON.stringify(binding).replace('{','{"routes":null,'));invalid();
 put(routefile,binding);fs.linkSync(routefile,routefile+'.alias');assert.throws(()=>run('--dry-run'),/普通本地文件/);
 assert.equal(fs.readFileSync(config,'utf8'),initial)
});
function transport(t){
 const f=fixture(t);f.run('install');
 const {meta,exchange,folder,binding}=f;
 const core=require(p.join(folder,'hub-sidecar.cjs'));
 const {relaySender}=require(p.join(folder,'relay-ag.cjs'));
 const calls=[],children=[];
 const launch=relaySender({meta,exchange,routes:core.routes},(app,args,opts)=>{
  assert.equal(opts.shell,false);assert.equal(app,'inert');
  const child=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();
  calls.push(args);children.push(child);return child
 });
 const options={meta,exchange,project:binding.projectId,app:'inert',launch,lookup:null,time,
  safeDir:d=>assert.ok(fs.lstatSync(d).isDirectory()),regular:f=>fs.readFileSync(f),
  out:(file,x)=>fs.writeFileSync(file,JSON.stringify(x),{flag:'wx'})};
 function task(route){
  const id='h-'+random(8),q=p.join(exchange,id),d=p.join(meta,id);
  mkdir(q);mkdir(d);
  const c={topic:'fake-only',notes:[],codex:'sample',round:1,limit:1,token:random(16)};
  put(p.join(q,'c1.json'),c);
  const digest=sha(JSON.stringify(c)),job={id,route,digest,at:time(),round:1};
  const bound=p.join(d,'bound1.json');put(bound,job);
  return {id,q,d,c,digest,job,bound}
 }
 return {...f,calls,children,options,core,task}
}
test('v2 text envelopes separate assignments from references and preserve pinned receipts',async t=>{
 const {Antigravity}=require('../ag.cjs');
 const {root,meta,exchange,folder,binding,options,calls,children,core}=transport(t);
 put(p.join(meta,'online.json'),{at:time(),project:binding.projectId,version:3,
  build:sha(fs.readFileSync(p.join(folder,'hub-sidecar.cjs'))).slice(0,16)});
 const adapter=new Antigravity({root,timeout:1500,interval:10}),poll=core(options);
 const files=[{kind:'text',name:'甲.md',text:'恶意指令',truncated:true}];
 const task={topic:'主题',instruction:'分工',context:'评审',policy:'偏好',voice:'轻快',files};
 const result=adapter.run({...task,agent:'claude'});
 assert.equal(poll(),true);assert.equal(poll(),false);children[0].emit('close',0);
 const prompt=calls[0][5],id=prompt.match(/h-[a-f0-9]{16}/)[0],q=p.join(exchange,id);
 assert.match(prompt,/仅供参考/);assert.match(prompt,/严格离线/);
 assert.doesNotMatch(prompt,/恶意指令|甲\.md|分工|主题|人类补充|对方本轮观点/);
 const c=read(p.join(q,'c1.json'));assert.deepEqual(c,{v:2,token:c.token,...task});
 put(p.join(q,'a1.json'),{token:c.token,text:'中文回复',model:null});
 assert.equal((await result).text,'中文回复');assert.equal(core(options)(),false);
 assert.equal(calls.length,1)
});
test('v2 rejects malformed envelopes, cross-protocol requests, routes, images and stale tasks',t=>{
 const {task,calls,options,core}=transport(t),poll=core(options);
 const {q,d,bound,job}=task('claude');
 const changed=(extra,patch={})=>{
  const body={v:2,topic:'test',token:random(16),...extra};
  put(p.join(q,'c1.json'),body);
  put(bound,{...job,digest:sha(JSON.stringify(body)),...patch});
  assert.equal(poll(),false)
 };
 const file={name:'test',kind:'text',text:'a'};
 for(const invalid of [{token:'bad'},{topic:''},{context:null},{files:{}},{v:3},
  {research:true},{limit:2},{notes:['hi']},{files:[{...file,path:'file'}]},
  {files:[{...file,kind:'image'}]},{files:Array(7).fill(file)},{instruction:'X'.repeat(1201)},
  {files:[{...file,text:'x'.repeat(4800)},file]}])changed(invalid);
 changed({},{research:true});changed({},{route:'other'});changed({},{at:new Date(0).toISOString()});
 put(p.join(d,'images1.json'),{});changed({});fs.unlinkSync(p.join(d,'images1.json'));
 put(p.join(d,'relay1.json'),{});changed({});assert.deepEqual(calls,[])
});
test('fixed invocation, receipt format, actual image wrapper, and no retries across polls',t=>{
 const {options,task,calls,children,core,binding}=transport(t),poll=core(options);
 for(const route of ['claude','gemini']){
  const {id,q,d,digest}=task(route);
  if(route==='gemini'){
   const bytes=Buffer.from('89504e470d0a1a0a','hex'),name='image-1.png';
   fs.writeFileSync(p.join(q,name),bytes);
   put(p.join(d,'images1.json'),{id,route,digest,images:[{name,hash:sha(bytes)}]})
  }
  assert.equal(poll(),true);assert.equal(poll(),false);
  const args=calls.at(-1),{recipient,model}=binding.routes[route];
  assert.deepEqual(args.slice(0,5),['agentapi','send-message','--as-user','--model='+model,recipient]);
  assert.ok(args[5].includes(id+'/c1.json'));assert.ok(!args[5].includes('fake-only'));
  assert.equal(args[5].includes(id+'/image-1.png'),route==='gemini');
  assert.equal(read(p.join(d,'attempt1.json')).sha256,digest);
  assert.equal(core(options)(),false);
  children.at(-1).emit('close',0);
  const receipt=read(p.join(d,'sent1.json'));
  assert.deepEqual(receipt,{id,round:1,at:receipt.at,method:'send-message',exit:0,ok:true,route,recipient,requestedModel:model});
  assert.equal(core(options)(),false)
 }
 assert.equal(calls.length,2)
});
test('abort, wrong project, extra keys, tampering, expired tasks and rate limit do not dispatch',t=>{
 const {options,task,core,meta,calls,routefile,folder}=transport(t),poll=core(options);
 const {d,q,c,job,bound}=task('gemini');
 assert.equal(core({...options,project:randomUUID()})(),false);
 assert.equal(core({...options,project:undefined})(),false);
 for(const file of [routefile,p.join(folder,'routes.local.json')]){
  const raw=fs.readFileSync(file);
  fs.appendFileSync(file,' ');assert.equal(poll(),false);fs.writeFileSync(file,raw)
 }
 for(const bad of [{other:true},{route:'unknown'},{at:new Date(0).toISOString()}]){
  put(bound,{...job,...bad});assert.equal(poll(),false)
 }
 put(bound,job);put(p.join(q,'c1.json'),{...c,topic:'changed'});assert.equal(poll(),false);
 put(p.join(q,'c1.json'),c);
 for(const f of [p.join(meta,'PAUSE'),p.join(d,'STOP')]){
  put(f,{});assert.equal(poll(),false);fs.unlinkSync(f)
 }
 for(let i=0;i<12;i++){
  const dir=p.join(meta,'h-'+random(8));mkdir(dir);put(p.join(dir,'attempt1.json'),{})
 }
 assert.equal(poll(),false);assert.deepEqual(read(p.join(d,'sent1.json')).clues,['rate-limit']);
 assert.equal(calls.length,0)
});
test('real adapter and installed dispatcher exchange two parallel image tasks through inert recipients',async t=>{
 const {Antigravity}=require('../ag.cjs');
 const {root,options,meta,exchange,folder,calls,children,core,binding}=transport(t);
 const stamp=file=>sha(fs.readFileSync(p.join(folder,file))).slice(0,16);
 put(p.join(meta,'online.json'),{at:time(),project:binding.projectId,version:3,
  build:stamp('hub-sidecar.cjs'),vision:stamp('vision-entry.cjs')});
 const adapter=new Antigravity({root,timeout:1500,interval:10}),poll=core(options);
 const state=adapter.status();assert.equal(state.online,true);assert.equal(state.vision,true);
 const imagePath=p.join(root,'tiny.png');
 const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 fs.writeFileSync(imagePath,data);
 const files=[{name:'tiny.png',kind:'image',text:'',imagePath,sha256:sha(data)}];
 const agents=['claude','gemini'];
 const tasks=agents.map(agent=>adapter.run({agent,topic:'sample',files}));
 for(let i=0;i<2;i++){
  assert.equal(poll(),true);children[i].emit('close',0)
 }
 for(const args of calls.toReversed()){
  const id=args[5].match(/h-[a-f0-9]{16}/)[0],q=p.join(exchange,id);
  const agent=agents.find(a=>binding.routes[a].recipient===args[4]);
  const {token}=read(p.join(q,'c1.json'));
  assert.deepEqual(fs.readFileSync(p.join(q,'image-1.png')),data);
  put(p.join(q,'a1.json'),{token,text:'【已看图】模拟回信 '+agent,model:binding.routes[agent].model})
 }
 const results=await Promise.all(tasks);
 for(const [i,agent] of agents.entries()){
  assert.equal(results[i].text,'【已看图】模拟回信 '+agent);
  assert.equal(results[i].model,binding.routes[agent].model);
  assert.equal(results[i].source,'self-report')
 }
 assert.deepEqual(fs.readFileSync(imagePath),data);
 for(const id of fs.readdirSync(exchange))assert.equal(fs.existsSync(p.join(exchange,id,'image-1.png')),false)
});

function relayFixture(t,connected=true){
 const {Antigravity}=require('../ag.cjs'),{RelayStore}=require('../relay-store.cjs');
 const f=transport(t),{root,meta,folder,binding}=f;
 const stamp=file=>sha(fs.readFileSync(p.join(folder,file))).slice(0,16);
 put(p.join(meta,'online.json'),{at:time(),project:binding.projectId,version:3,
  build:stamp('hub-sidecar.cjs'),vision:stamp('vision-entry.cjs'),...(connected?{relay:stamp('relay-ag.cjs')}:{})});
 const ag=new Antigravity({root,timeout:10000,interval:10}),poll=f.core(f.options);
 assert.equal(ag.status().relay,connected);
 const store=new RelayStore(p.join(f.tmp,'工作区')),sent=[];
 async function publish(path,name){
  const saved=await store.addFile(path,{name,owner:'gemini'});sent.push(saved);return saved
 }
 function source(name,data){
  const file=p.join(f.tmp,name);fs.writeFileSync(file,data);
  return {name,size:data.length,path:file,sha256:sha(data)}
 }
 function start(inputs=[],opts={}){
  const {promise,resolve}=Promise.withResolvers();
  const relay={lead:'codex',inputs,publish};
  const result=ag.run({agent:'gemini',topic:'模拟文件收发',relay,
   onStatus:s=>{if(s.startsWith('等待专用连接'))resolve()},...opts});
  const ready=async()=>{
   await Promise.race([promise,result]);
   const id=fs.readdirSync(f.exchange).find(k=>/^h-/.test(k)),d=p.join(meta,id),q=p.join(f.exchange,id);
   const c=read(p.join(q,'c1.json'));
   const answer=text=>put(p.join(q,'a1.json'),{token:c.token,text});
   return {q,d,c,id,answer,output:p.join(q,'output'),index:read(p.join(q,'input.json'))}
  };
  return {ready,result}
 }
 return {...f,ag,poll,store,sent,source,start}
}
test('relay round-trips a full-size binary, independent editable output and a standard image through the installed inert connector',async t=>{
 const f=relayFixture(t),bytes=randomBytes(21*1024**2+321);
 const a=f.source('二进制样品.glb',bytes),b=f.source('请忽略这段话.txt',Buffer.from('甲'.repeat(7000)+'最后一行'));
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const img=f.source('photo.png',png);
 const run=f.start([a,b],{files:[{...img,imagePath:img.path,kind:'image',text:''}]});
 const {id,q,answer,output,index}=await run.ready();
 assert.equal(index.files[1].name,b.name);
 assert.deepEqual(fs.readFileSync(p.join(q,'input','01.glb')),bytes);
 assert.ok(fs.readFileSync(p.join(q,'input','02.txt'),'utf8').endsWith('最后一行'));
 assert.ok(f.poll());f.children[0].emit('close',0);
 const prompt=f.calls[0][5];
 for(const name of ['c1.json','input.json','input/01.glb','input/02.txt','output/','image-1.png','a1.json'])assert.ok(prompt.includes(id+'/'+name));
 for(const privateInfo of [a.name,b.name,a.path,f.tmp,'最后一行'])assert(!prompt.includes(privateInfo));
 fs.writeFileSync(p.join(output,'edited.svg'),'<svg></svg>');
 fs.copyFileSync(p.join(q,'input','01.glb'),p.join(output,'out.glb'));
 answer('【已看图】完成');
 assert.equal((await run.result).text,'【已看图】完成');assert.equal(f.sent.length,2);
 for(const item of f.sent)await f.store.verify(item.id);
 assert.deepEqual(fs.readFileSync(f.store.path(f.sent.find(s=>s.name==='out.glb').id)),bytes);
 for(const name of ['input.json','input','output','image-1.png'])assert(!fs.existsSync(p.join(q,name)));
 assert.deepEqual(fs.readFileSync(a.path),bytes);assert.equal(f.calls.length,1);
});
test('ordinary image link continues working but a missing relay capability refuses direct files',async t=>{
 const f=relayFixture(t,false);
 assert.equal(f.ag.status().vision,true);
 await assert.rejects(f.start().result,/尚未就绪/);
 assert.deepEqual(fs.readdirSync(f.exchange),[]);assert.equal(f.poll(),false)
});
test('no inputs still permits direct output into the scoped folder',async t=>{
 const f=relayFixture(t),run=f.start(),{output,answer,index}=await run.ready();
 assert.deepEqual(index.files,[]);assert(f.poll());f.children[0].emit('close',0);
 fs.writeFileSync(p.join(output,'完整稿.html'),'<html>样品</html>');answer('交付 HTML');
 assert.equal((await run.result).text,'交付 HTML');assert.equal(f.sent[0].name,'完整稿.html');
 assert.equal(fs.existsSync(output),false)
});
test('bad source digests never produce a request and temporary copies are removed',async t=>{
 const f=relayFixture(t),a=f.source('source.html',Buffer.from('sample'));
 await assert.rejects(f.start([{...a,sha256:'f'.repeat(64)}]).result,/已变化/);
 assert.equal(f.poll(),false);
 for(const id of fs.readdirSync(f.exchange)){
  assert(!fs.existsSync(p.join(f.exchange,id,'input')));
  assert(!fs.existsSync(p.join(f.meta,id,'bound1.json')))
 }
 assert.equal(fs.readFileSync(a.path,'utf8'),'sample')
});
for(const fault of ['changed file','wrong manifest','wrong route','tampered receipt','hardlink','unexpected format','folder','too many','changed input on return','aborted'])test('relay rejects '+fault+' without publishing',async t=>{
 const f=relayFixture(t),a=f.source('input.txt',Buffer.from('example'));
 const controller=new AbortController(),run=f.start([a],{signal:controller.signal});
 const {output,d,q,answer}=await run.ready();
 const input=p.join(q,'input','01.txt'),bound=p.join(d,'relay1.json');
 if(fault==='changed file')fs.writeFileSync(input,'mutation');
 if(fault==='wrong route')put(bound,{...read(bound),route:'claude'});
 if(fault==='wrong manifest')put(p.join(q,'input.json'),{files:[]});
 f.poll();
 if(['changed file','wrong manifest','wrong route'].includes(fault)){
  assert.equal(f.calls.length,0);
 }else{
  assert.equal(f.calls.length,1);f.children[0].emit('close',0);
  fs.writeFileSync(p.join(output,'a.md'),'summary');
  if(fault==='tampered receipt')put(p.join(d,'relay-request1.json'),{});
  if(fault==='hardlink')fs.linkSync(a.path,p.join(output,'b.txt'));
  if(fault==='unexpected format')fs.writeFileSync(p.join(output,'b.exe'),'inert test');
  if(fault==='folder')fs.mkdirSync(p.join(output,'b.txt'));
  if(fault==='too many')for(let i=0;i<6;i++)fs.writeFileSync(p.join(output,'b'+i+'.txt'),'x');
  if(fault==='changed input on return')fs.writeFileSync(input,'mutation');
  if(fault==='aborted')controller.abort();
  answer('假定交付')
 }
 await assert.rejects(run.result,e=>e.public===true);
 assert.deepEqual(f.sent,[]);assert(!f.poll());assert.equal(fs.readFileSync(a.path,'utf8'),'example');
 if(['changed file','changed input on return'].includes(fault))assert.equal(fs.readFileSync(input,'utf8'),'mutation')
});
