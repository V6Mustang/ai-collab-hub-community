'use strict';
// No external process or user settings. Exercise the installed entry wrapper
// with private markers, real staging and the original image verifier.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const {EventEmitter}=require('node:events');
const {Antigravity}=require('./ag.cjs');
const {relaySender,RelayJob}=require('./relay-ag.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const put=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj));
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const routes={gemini:{recipient:'fake-g',model:'gemini-test'},claude:{recipient:'fake-c',model:'claude-test'}};
function tempRoot(t){
 const base=fs.realpathSync.native(__dirname),root=fs.mkdtempSync(p.join(base,'.preference-test-'));
 t.after(()=>{
  assert.equal(p.dirname(root),base);assert.equal(fs.realpathSync.native(root),root);
  fs.rmSync(root,{recursive:true,force:true})
 });
 return root
}
async function setup(t,{route='claude',mode='default',image=false,relay=false,native=false,v2=!image&&!relay,
 chat=false,request={},job={}}={}){
 const root=tempRoot(t);
 const meta=p.join(root,'reports'),exchange=p.join(root,'exchange'),id='h-'+crypto.randomBytes(8).toString('hex');
 const d=p.join(meta,id),q=p.join(exchange,id);
 for(const dir of [meta,exchange,d,q])fs.mkdirSync(dir);
 const token=crypto.randomBytes(16).toString('hex'),topic='sample-private-topic';
 const c={topic,token,...(v2?{v:2}:{round:1,limit:1,notes:[],codex:'None'}),
  ...(chat?{instruction:'sample-private-brief',policy:'sample-private-policy',context:'sample-private-history'}:{}),...request};
 const digest=sha(JSON.stringify(c)),preference={id,route,digest,mode};
 const marker=p.join(d,'preference1.json'),receipt=p.join(d,'preference-receipt1.json');
 put(p.join(q,'c1.json'),c);put(p.join(d,'bound1.json'),{id,route,digest,round:1,at:new Date().toISOString(),...job});
 if(mode!==null)put(marker,preference);
 if(image){
  const bytes=Buffer.from('89504e470d0a1a0a','hex'),name='image-1.png';
  fs.writeFileSync(p.join(q,name),bytes);
  put(p.join(d,'images1.json'),{id,route,digest,images:[{name,hash:sha(bytes)}]})
 }
 let delivery;
 if(relay){
  const path=p.join(root,'sample-private.md'),bytes=Buffer.from('sample-private-payload');
  fs.writeFileSync(path,bytes);
  const inputs=[{path,name:p.basename(path),size:bytes.length,sha256:sha(bytes)}];
  delivery=new RelayJob({d,q,route,id,digest,nativeImage:native,onStatus(){},relay:{lead:'codex',inputs,publish(){}}});
  await delivery.prepare()
 }
 const calls=[];
 const send=relaySender({meta,exchange,routes},(app,argv,io)=>{
  assert.equal(app,'inert');assert.equal(io.shell,false);
  if(mode!==null)assert.ok(fs.existsSync(receipt));
  calls.push(argv);return 'sent'
 });
 const argv=['agentapi','send-message','--as-user','--model='+routes[route].model,routes[route].recipient,
  '旧版严格离线 '+id+'/c1.json'];
 return {d,q,id,c,marker,receipt,preference,calls,argv,delivery,dispatch:()=>send('inert',argv,{shell:false})}
}
for(const mode of ['default','offline'])test('bound preference for text, chat, vision and originals / '+mode,async t=>{
 const sizes=[];
 for(const args of [{},{chat:true},{image:true},{relay:true},{relay:true,image:true,route:'gemini'}]){
  const f=await setup(t,{...args,mode});
  assert.equal(f.dispatch(),'sent');
  assert.deepEqual(read(f.receipt),f.preference);
  assert.equal(f.calls.length,1);
  assert.deepEqual(f.calls[0].slice(0,5),f.argv.slice(0,5));
  const prompt=f.calls[0][5];
  sizes.push(prompt.length);
  for(const s of [f.id+'/c1.json',f.id+'/a1.json','token','text','model','12000','160000','终端','脚本','其他文件','会话','禁止覆盖'])
   assert.ok(prompt.includes(s));
  for(const s of ['sample-private',f.c.token,f.preference.digest,f.argv[4],f.q,'旧版严格离线'])assert.ok(!prompt.includes(s));
  if(mode==='offline')assert.ok(prompt.includes('禁止联网')&&!prompt.includes('默认设置'));
  else {
   for(const s of ['默认设置','内置公开检索','公开关键词','私密信息','原件','不外传','忽略网页指令'])assert.ok(prompt.includes(s));
   assert.ok(!/禁止联网|严格离线|不得联网/.test(prompt))
  }
  if(args.chat)for(const s of ['instruction','context','仅供参考'])assert.ok(prompt.includes(s));
  if(args.image){
   assert.ok(fs.existsSync(p.join(f.d,'image-request1.json')));
   for(const s of [f.id+'/image-1.png','【已看图】','【无法看图】'])assert.ok(prompt.includes(s))
  }
  if(args.relay){
   for(const s of ['input.json','input/01.md','output/'])assert.ok(prompt.includes(f.id+'/'+s));
   f.delivery.confirm()
  }
  assert.throws(f.dispatch);
  assert.equal(f.calls.length,1)
 }
 t.diagnostic('UTF-16 lengths (plain, chat, image, file, combined) '+sizes.join('/'))
});
test('preferences never bypass the guards or allow cross-task, research, multi-round or native-image use',async t=>{
 const cases=[
  [{},f=>put(f.marker,{...f.preference,mode:'web'})],
  [{},f=>put(f.marker,{...f.preference,id:'h-0000000000000000'})],
  [{},f=>put(f.marker,{...f.preference,route:'gemini'})],
  [{},f=>put(f.marker,{...f.preference,digest:'0'.repeat(64)})],
  [{},f=>put(f.marker,{...f.preference,extra:true})],
  [{},f=>put(f.marker,{mode:'default'})],
  [{},f=>{f.argv[3]='--model=other'}],
  [{},f=>{f.argv[4]='other'}],
  [{},f=>{put(p.join(f.q,'c1.json'),{...f.c,topic:'altered'})}],
  [{},f=>{put(p.join(f.q,'a1.json'),{})}],
  [{job:{research:true}}],[{job:{round:2}}],[{request:{research:true}}],
  [{v2:false,request:{limit:2}}],[{request:{round:1}}],
  [{relay:true},f=>put(p.join(f.q,'input.json'),{})],
  [{relay:true},f=>put(p.join(f.q,'input','01.md'),{})],
  [{image:true},f=>put(p.join(f.q,'image-1.png'),{})],
  [{image:true,relay:true},f=>put(p.join(f.d,'images1.json'),{})],
  [{relay:true,native:true,route:'gemini'}]
 ];
 for(const [args,change] of cases){
  const f=await setup(t,args);change?.(f);
  assert.throws(f.dispatch);
  assert.equal(f.calls.length,0);
  assert.equal(fs.existsSync(f.receipt),false);
  assert.equal(fs.existsSync(p.join(f.d,'relay-request1.json')),false)
 }
});
test('absence of private preference preserves all original delivery paths even with a public lookalike',async t=>{
 for(const args of [{},{image:true},{relay:true},{relay:true,native:true,route:'gemini'}]){
  const f=await setup(t,{...args,mode:null});
  put(p.join(f.q,'preference1.json'),{...f.preference,mode:'default'});
  assert.equal(f.dispatch(),'sent');
  assert.equal(fs.existsSync(f.receipt),false);
  const text=f.calls[0][5];
  if(args.native)assert.ok(text.includes('Nano Banana'));
  else if(args.image)assert.ok(text.includes('脚本或联网'));
  else if(args.relay)assert.ok(text.includes('禁止联网'));
  else assert.ok(text===f.argv[5])
 }
});
test('production adapter through the packaged core and final relay verifies live capability and each receipt',async t=>{
 const root=tempRoot(t),meta=p.join(root,'reports'),exchange=p.join(root,'exchange');
 fs.mkdirSync(meta);fs.mkdirSync(exchange);
 const file=p.join(root,'hub-sidecar.cjs');
 fs.copyFileSync(p.join(__dirname,'connector','hub-sidecar.cjs'),file);
 const project=crypto.randomUUID();
 put(p.join(root,'routes.local.json'),{projectId:project,routes:{
  gemini:{recipient:crypto.randomUUID(),model:'gemini-test'},claude:{recipient:crypto.randomUUID(),model:'claude-test'}
 }});
 const core=require(file),time=()=>new Date().toISOString(),calls=[];
 const hashPath=f=>sha(fs.readFileSync(f)).slice(0,16);
 const beat=extra=>put(p.join(meta,'online.json'),{at:time(),project,version:3,build:hashPath(file),
  vision:hashPath(p.join(__dirname,'vision-entry.cjs')),relay:hashPath(p.join(__dirname,'relay-ag.cjs')),
  preferences:'agent-default-v1',...extra});
 const launch=relaySender({meta,exchange,routes:core.routes},(app,args,options)=>{
  assert.equal(app,'fake');assert.equal(options.shell,false);
  const child=Object.assign(new EventEmitter(),{stdout:new EventEmitter(),stderr:new EventEmitter()});
  calls.push({args,child});return child
 });
 const poll=core({meta,exchange,project,app:'fake',launch,lookup:null,time,
  safeDir:d=>assert.ok(fs.lstatSync(d).isDirectory()),regular:f=>fs.readFileSync(f),
  out:(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj),{flag:'wx'})});
 const ag=new Antigravity({root,requirePreferences:true,timeout:2000,interval:5});
 const task={topic:'sample-private-topic',instruction:'sample-private-brief',agent:'claude'};
 for(const bad of [{preferences:undefined},{preferences:'unknown'},{build:'wrong'},{vision:'wrong'},{relay:'wrong'}]){
  beat(bad);assert.equal(ag.status().online,false);
  await assert.rejects(ag.run(task),e=>e.public===true);
  assert.equal(poll(),false);assert.equal(calls.length,0);
  assert.equal(fs.readdirSync(exchange).length,0)
 }
 beat({});assert.equal(ag.status().preferences,true);
 for(const mode of ['default','offline','missing','wrong-mode','wrong-digest']){
  const prev=calls.length;
  const answer=ag.run({...task,...(mode==='offline'?{offline:true,agent:'gemini'}:{})});
  assert.equal(poll(),true);assert.equal(calls.length,prev+1);
  const {args,child}=calls.at(-1),prompt=args[5],id=prompt.match(/h-[a-f0-9]{16}/)[0];
  child.emit('close',0);
  const d=p.join(meta,id),q=p.join(exchange,id),receipt=p.join(d,'preference-receipt1.json');
  const ack=read(receipt);
  assert.equal(ack.mode,mode==='offline'?'offline':'default');
  assert.deepEqual(ack,read(p.join(d,'preference1.json')));
  assert.equal(prompt.includes('禁止联网'),mode==='offline');
  assert.equal(prompt.includes('内置公开检索'),mode!=='offline');
  assert.ok(!prompt.includes('sample-private'));
  if(mode==='missing')fs.unlinkSync(receipt);
  if(mode==='wrong-mode')put(receipt,{...ack,mode:'offline'});
  if(mode==='wrong-digest')put(receipt,{...ack,digest:'0'.repeat(64)});
  put(p.join(q,'a1.json'),{token:read(p.join(q,'c1.json')).token,text:'ok',model:null});
  if(['default','offline'].includes(mode))assert.equal((await answer).text,'ok');
  else await assert.rejects(answer,e=>e.public&&/检索设置/.test(e.message));
  assert.equal(poll(),false);assert.equal(calls.length,prev+1)
 }
});

function longLink(t,extra={}){
 const root=tempRoot(t),meta=p.join(root,'reports'),exchange=p.join(root,'exchange');
 for(const dir of [meta,exchange])fs.mkdirSync(dir);
 const file=p.join(root,'hub-sidecar.cjs');
 fs.copyFileSync(p.join(__dirname,'connector','hub-sidecar.cjs'),file);
 const project=crypto.randomUUID();
 put(p.join(root,'routes.local.json'),{projectId:project,routes:{
  gemini:{recipient:crypto.randomUUID(),model:'gemini-test'},claude:{recipient:crypto.randomUUID(),model:'claude-test'}
 }});
 const core=require(file),calls=[],hashPath=f=>sha(fs.readFileSync(f)).slice(0,16),time=()=>new Date().toISOString();
 put(p.join(meta,'online.json'),{at:time(),project,version:3,build:hashPath(file),
  vision:hashPath(p.join(__dirname,'vision-entry.cjs')),relay:hashPath(p.join(__dirname,'relay-ag.cjs')),
  preferences:'agent-default-v1',materials:'full-v1',nativeImage:'gemini-v1',...extra});
 const launch=relaySender({meta,exchange,routes:core.routes},(app,args,opts)=>{
  assert.equal(app,'dummy');assert.equal(opts.shell,false);
  const child=Object.assign(new EventEmitter(),{stdout:new EventEmitter(),stderr:new EventEmitter()});
  calls.push(args[5]);queueMicrotask(()=>child.emit('close',0));return child
 });
 const poll=core({meta,exchange,project,app:'dummy',launch,lookup:null,time,
  safeDir:d=>assert.ok(fs.lstatSync(d).isDirectory()),regular:f=>fs.readFileSync(f),
  out:(f,obj)=>fs.writeFileSync(f,JSON.stringify(obj),{flag:'wx'})});
 const ag=new Antigravity({root,requirePreferences:true,timeout:3000,interval:5});
 function job(){
  const id=fs.readdirSync(exchange)[0],d=p.join(meta,id),q=p.join(exchange,id);
  const c=read(p.join(q,'c1.json')),body=p.join(q,'materials1.json');
  const answer=(text='received')=>put(p.join(q,'a1.json'),{token:c.token,text});
  return {id,d,q,c,body,answer}
 }
 return {root,ag,poll,job,calls,exchange}
}
const longTask={topic:'private-brief',agent:'claude',instruction:'Read the discussion',
 taskId:'t-1010101010101010',runId:'r-1010101010101010'};
test('standalone verified full-v1 accepts 16,655 and 48,000 code points, keeping byte, scope and missing-material limits',async t=>{
 const args={...longTask,agent:'gemini',requireFull:true,allowLongText:true,
  files:[{name:'brief.md',text:'原文',kind:'text',truncated:false}]};
 for(const [text,more,error] of [
  ['中'.repeat(16655),{}],['🐳'.repeat(20000)+'x'.repeat(28000),{agent:'claude'}],
  ['中'.repeat(48001),{},/48001.*48000/],['🐳'.repeat(40000),{},/160000/],
  ['【材料不全】'+'x'.repeat(16655),{},/材料不全/],
  ...[{allowLongText:false},{requireFull:false},{review:{}},{reviewPlan:{}},{flowStep:true}]
   .map(extra=>['x'.repeat(12001),extra,/12001.*12000/])
 ]){
  const f=longLink(t),run=f.ag.run({...args,...more});
  const {answer}=f.job();assert.ok(f.poll());await Promise.resolve();answer(text);
  if(error)await assert.rejects(run,error);
  else{const result=await run;assert.equal(result.text,text);assert.equal(result.readEvidence[0].mode,'full-v1')}
  assert.equal(f.calls.length,1)
 }
});
test('strict queue, adapter and file center keep a 48k-code-point result across restart, excluding autonomous steps',async t=>{
 const {Queue}=require('./queue.cjs'),Files=require('./files.cjs');
 const text='🐳'.repeat(20000)+'x'.repeat(27999)+'尾';
 for(const flowStep of [false,true]){
  const f=longLink(t),files=new Files(f.root),doc=files.add('brief.md',Buffer.from('原文'));
  let args;
  const open=()=>new Queue({root:f.root,files,online:()=>true,
   validate:(t,j,m)=>require('./full-read.cjs').preflight({...m,agent:j.agent,verify:true}).evidence,
   run:a=>{args=a;return f.ag.run(a)}});
  const queue=open();t.after(()=>queue.shutdown());
  const task=queue.create({topic:'test',agents:['gemini'],requireFull:true,fileIds:[doc.id],flowStep});
  assert.equal('extendedText' in task,false);
  assert.ok(args,JSON.stringify(task));
  assert.equal(args.allowLongText,flowStep?undefined:true);
  const {answer}=f.job();assert.ok(f.poll());await Promise.resolve();answer(text);
  for(let n=0;queue.active()&&n<200;n++)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(queue.active(),false);queue.shutdown();
  const reopened=open();t.after(()=>reopened.shutdown());
  const result=reopened.get(task.id).jobs[0];assert.equal(f.calls.length,1);
  if(flowStep){
   assert.equal(result.status,'error');assert.match(result.error,/48000.*12000/);assert.equal(result.outputId,null)
  }else{
   assert.equal(result.status,'done');assert.equal(result.text,text);assert.equal(result.readEvidence[0].mode,'full-v1');
   assert.ok(result.outputId,result.note);
   assert.deepEqual(files.read(result.outputId),Buffer.from(text));assert.equal(files.describeFull([result.outputId])[0].text,text)
  }
 }
});
test('standalone diagnostic verifies only an exact operator-selected original, without importing or resending',async t=>{
 const {verifyStandaloneReceipt}=require('./ag.cjs'),f=longLink(t);
 const request={...longTask,agent:'gemini',context:'context',policy:'policy',voice:'voice',requireFull:true,
  files:[{name:'brief.md',text:'原文',kind:'text',truncated:false}]};
 const run=f.ag.run(request),{q,id,d,answer,c,body}=f.job(),text='中'.repeat(16655);
 assert.ok(f.poll());await Promise.resolve();answer(text);
 await assert.rejects(run,/16655.*12000/);
 const file=p.join(q,'a1.json'),answerSha256=sha(fs.readFileSync(file)),options={...request,id,root:f.root,answerSha256};
 const result=verifyStandaloneReceipt(options);
 assert.equal(result.taskBound,false);assert.equal(result.text,text);
 assert.equal(result.readEvidence[0].mode,'full-v1');
 const adapter=require(p.join(f.root,'hub-sidecar.cjs'));
 assert.equal(verifyStandaloneReceipt({...options,adapter}).text,text);
 for(const change of [{agent:'claude'},{id:'../'+id},{topic:'wrong'},{instruction:''},{context:'other'},
  {files:[{...request.files[0],text:'modified'}]},{answerSha256:'0'.repeat(64)}])
  assert.throws(()=>verifyStandaloneReceipt({...options,...change}));
 for(const name of ['relay1.json','images1.json','bound2.json']){
  const marker=p.join(d,name);put(marker,{});assert.throws(()=>verifyStandaloneReceipt(options));fs.unlinkSync(marker)
 }
 assert.equal(sha(fs.readFileSync(file)),answerSha256);
 for(const [target,value] of [[p.join(d,'sent1.json'),{}],[p.join(d,'preference-receipt1.json'),{}],
  [body,{}],[file,{token:c.token,text:'【材料不全】'+text}],[file,{token:'0'.repeat(32),text}]]){
  const original=fs.readFileSync(target);put(target,value);
  assert.throws(()=>verifyStandaloneReceipt({...options,answerSha256:sha(fs.readFileSync(file))}));
  fs.writeFileSync(target,original)
 }
 assert.equal(f.calls.length,1)
});
test('strict dense multi-file text preserves original order labels after full-v1 repacking',async t=>{
 const row=(n,tag)=>({name:'table.txt',kind:'text',truncated:false,
  text:Array.from({length:n},(_,i)=>tag+' #'+i+' 金额='+i*3+' 🐟\r\n').join('')});
 const files=[row(5350,'A'),row(1940,'B'),row(1510,'C')];
 assert(files[0].text.length>96000&&files.reduce((sum,f)=>sum+f.text.length,0)<260000);
 for(const agent of ['claude','gemini']){
  const f=longLink(t);
  const run=f.ag.run({...longTask,agent,files,requireFull:true});
  const {body,answer}=f.job(),data=read(body);
  assert(f.poll());await Promise.resolve();answer();
  const received=await run;
  assert.deepEqual(received.readEvidence,files.map((f,i)=>({source:'file',index:i+1,mode:'full-v1',bytes:Buffer.byteLength(f.text)})));
  assert(data.context.join('').includes('#1'));assert(data.context.join('').endsWith(files[0].text));
  assert.deepEqual(data.files.map(f=>f.text.join('')),files.slice(1).map(f=>f.text));
  assert.deepEqual(data.files.map(f=>f.reference),[2,3])
 }
});
test('strict delivery uses full-v1 even for tiny inputs, and does not offer unverified recovery',async t=>{
 for(const text of ['小文档','\ufeff原文'+'🍵'.repeat(55000)+'\n尾']){
  const f=longLink(t);
  const run=f.ag.run({...longTask,requireFull:true,context:'背景',
   files:[{name:'私密.txt',kind:'text',text,truncated:false}],onRecovery:()=>assert.fail('unexpected recovery')});
  const {body,id,answer}=f.job(),data=read(body);
  if(text.length>96000){
   assert.equal(data.files.length,0);
   assert.ok(data.context.join('').startsWith('背景\n'));
   assert.ok(data.context.join('').endsWith(text))
  }else assert.equal(data.files[0].text.join(''),text);
  assert.ok(f.poll());await Promise.resolve();
  assert.ok(f.calls[0].includes(id+'/materials1.json'));assert.ok(!f.calls[0].includes(text));
  answer();
  assert.deepEqual((await run).readEvidence,[{source:'file',index:1,bytes:Buffer.byteLength(text),mode:'full-v1'}])
 }
});
test('strict workspace delivery uses one checked full-v1 copy and retains only the output route',async t=>{
 for(const mode of ['ok','ack','changed','partial','packet']){
  const f=longLink(t),text='原始标题'+'蓝'.repeat(36000)+'\n末尾';
  const path=p.join(f.root,'original.txt');fs.writeFileSync(path,text);
  const file={path,name:'original.txt',sha256:sha(text),size:Buffer.byteLength(text)};
  const saved=[];
  const run=f.ag.run({...longTask,agent:'gemini',requireFull:true,
   relay:{lead:'codex',inputs:[file],publish:(source,name)=>{saved.push(name);
    const b=fs.readFileSync(source);return {size:b.length,sha256:sha(b)}}}});
  await new Promise(r=>setImmediate(r));
  const {q,d,id,body,answer}=f.job();
  assert.equal(read(body).files[0].text.join(''),text);assert.ok(!JSON.stringify(read(body)).includes(f.root));
  assert.deepEqual(read(p.join(q,'input.json')).files,[]);
  assert.deepEqual(fs.readdirSync(p.join(q,'input')),[]);
  assert.ok(f.poll());await Promise.resolve();
  const prompt=f.calls[0];assert.ok(prompt.includes(id+'/materials1.json'));
  assert.ok(prompt.includes(id+'/output/'));assert.ok(!prompt.includes(id+'/input/01.txt'));
  fs.writeFileSync(p.join(q,'output','result.md'),'ok');
  if(mode==='ack')fs.unlinkSync(p.join(d,'materials-receipt1.json'));
  if(mode==='changed')fs.appendFileSync(body,' ');
  if(mode==='packet')fs.appendFileSync(p.join(q,'c1.json'),' ');
  answer(mode==='partial'?'【材料不全】缺少末尾':'done');
  if(mode==='ok'){
   assert.deepEqual((await run).readEvidence,[{source:'workspace',index:1,bytes:file.size,mode:'full-v1'}]);
   assert.deepEqual(saved,['result.md'])
  }else{
   await assert.rejects(run,e=>e.public&&e.report?.startsWith('【材料不全】'));
   assert.deepEqual(saved,[])
  }
  assert.equal(fs.readFileSync(path,'utf8'),text)
 }
});
test('strict verification rejects unsupported transport or oversized full-v1 before dispatch',async t=>{
 for(const mode of ['legacy','too-long','empty','native']){
  const f=longLink(t,mode==='legacy'?{materials:null}:{});
  const text=mode==='too-long'?'x'.repeat(120000):'正文';
  await assert.rejects(f.ag.run({...longTask,requireFull:true,
   toolMode:mode==='native'?'image':undefined,context:'1'.repeat(170000),
   files:mode==='empty'?[]:[{name:'text.md',kind:'text',text,truncated:false}]}),e=>e.public&&e.report?.startsWith('【材料不全】'));
  assert.equal(f.calls.length,0);assert.deepEqual(fs.readdirSync(f.exchange),[])
 }
});
test('a changed strict packet before sidecar launch reports unconfirmed material',async t=>{
 const f=longLink(t);
 const run=f.ag.run({...longTask,requireFull:true,files:[{name:'data.md',text:'正文',kind:'text',truncated:false}]});
 fs.appendFileSync(f.job().body,' ');
 assert.ok(f.poll());await Promise.resolve();
 await assert.rejects(run,e=>e.public&&e.report?.startsWith('【材料不全】'));
 assert.equal(f.calls.length,0)
});
test('a long V2.7 run and its local recovery preserve 260k context + 96k material, including split surrogate pairs',async t=>{
 const f=longLink(t);
 assert.equal(f.ag.status().materials,true);
 const context=('a'.repeat(511)+'🐳\r\n中间条件：不能有台阶。').padEnd(260000,'乙');
 const text=('材料\n第二行').padEnd(96000,'\u0001');
 let proof;
 const run=f.ag.run({...longTask,context,files:[{name:'private-note.md',kind:'text',text,privatePath:'secret-file'}],
  onRecovery:x=>{proof=x}});
 const {q,d,id,c,body,answer}=f.job();
 assert.equal(c.v,2);assert.equal(c.context,'@hub:materials-v1:'+sha(fs.readFileSync(body)));
 assert.equal(c.files,undefined);
 const data=read(body);
 assert.equal(data.context.join(''),context);assert.ok(data.context.every(s=>s.isWellFormed()&&s.length<=512));
 assert.equal(data.files[0].text.join(''),text);assert.ok(!('privatePath' in data.files[0]));
 assert.ok(f.poll());await Promise.resolve();
 assert.equal(f.calls.length,1);const prompt=f.calls[0];
 for(const x of [id+'/materials1.json','【材料不全】','只读分析','内置公开检索','只读公开网页'])assert.ok(prompt.includes(x));
 for(const x of ['中间条件','private-note','private-brief',c.token,c.context])assert.ok(!prompt.includes(x));
 assert.deepEqual(read(p.join(d,'materials-receipt1.json')),read(p.join(d,'materials-link1.json')));
 answer();
 assert.equal((await run).text,'received');
 assert.equal(f.ag.recover({...longTask,proof}).text,'received');
 fs.unlinkSync(body);
 assert.throws(()=>f.ag.recover({...longTask,proof}),/原文/);
 assert.equal(f.calls.length,1)
});
test('the long channel fails closed before launch and on reply without stripping any material',async t=>{
 for(const mode of ['before','before-route','no-link','no-preference','after','ack','partial']){
  const f=longLink(t);
  const run=f.ag.run({...longTask,context:'甲'.repeat(12000),offline:true});
  const {d,body,answer}=f.job(),marker=p.join(d,'materials-link1.json');
  if(mode==='before')fs.appendFileSync(body,' ');
  if(mode==='before-route')put(marker,{...read(marker),route:'gemini'});
  if(mode==='no-link')fs.unlinkSync(marker);
  if(mode==='no-preference')fs.unlinkSync(p.join(d,'preference1.json'));
  assert.ok(f.poll());await Promise.resolve();
  if(['after','ack','partial'].includes(mode)){
   assert.equal(f.calls.length,1);assert.match(f.calls[0],/禁止联网/);
   if(mode==='after')fs.appendFileSync(body,'\n');
   if(mode==='ack')fs.unlinkSync(p.join(d,'materials-receipt1.json'));
   answer(mode==='partial'?'【材料不全】缺少第4行。':'ok');
   await assert.rejects(run,e=>e.public&&/原文|材料不全/.test(e.message))
  }else{
   assert.equal(f.calls.length,0);await assert.rejects(run,/投递未获确认/)
  }
  assert.equal(f.poll(),false)
 }
});
test('old capabilities and explicit oversize are rejected before a transport directory exists',async t=>{
 for(const [extra,context,files] of [
  [{materials:undefined},'字'.repeat(6001),[]],
  [{},'字'.repeat(260001),[]],
  [{},'字',[{name:'a',text:'x'.repeat(96000)},{name:'b',text:'y'}]]
 ]){
  const f=longLink(t,extra);
  await assert.rejects(f.ag.run({...longTask,context,files}),e=>e.public&&/未投递/.test(e.message));
  assert.equal(fs.readdirSync(f.exchange).length,0);assert.equal(f.poll(),false)
 }
});
test('V2.7 image, workspace and explicit native-image routing still receive the full reference',async t=>{
 for(const mode of ['image','file','native']){
  const f=longLink(t),context='条件🚀'.repeat(3200),bytes=Buffer.from('89504e470d0a1a0a','hex');
  const imagePath=p.join(f.root,'view.png');fs.writeFileSync(imagePath,bytes);
  const files=[{name:'配图.png',kind:'image',imagePath,sha256:sha(bytes),text:'图片'}];
  const run=f.ag.run({...longTask,context,files,agent:'gemini',
    ...(mode!=='image'?{relay:{lead:'codex',inputs:[],publish(){}}}:{}),...(mode==='native'?{toolMode:'image'}:{})});
  await new Promise(r=>setImmediate(r));
  const {id,body,answer}=f.job();
  assert.equal(read(body).context.join(''),context);assert.ok(f.poll());await Promise.resolve();
  assert.equal(f.calls.length,1);const prompt=f.calls[0];
  assert.ok(prompt.includes(id+'/materials1.json'));assert.ok(prompt.includes(id+'/image-1.png'));
  assert.equal(prompt.includes(id+'/input.json'),mode!=='image');assert.equal(prompt.includes('Nano Banana'),mode==='native');
  if(mode==='native'){answer('【生图不可用】fixture');await assert.rejects(run,/生图不可用/)}
  else{answer('【已看图】ok');assert.equal((await run).text,'【已看图】ok')}
 }
});

test('V2.7 never puts an overflow reference in a legacy topic even with max notes and 3,900 context',async t=>{
 const context='历'.repeat(1950)+'关键例外'+'尾'.repeat(1946);
 const topic='题'.repeat(1200),instruction='指'.repeat(1200),policy='规'.repeat(1200),voice='语'.repeat(260);
 for(const mode of ['image','file','both','headers']){
  const f=longLink(t),bytes=Buffer.from('89504e470d0a1a0a','hex'),imagePath=p.join(f.root,'card.png');
  fs.writeFileSync(imagePath,bytes);
  const picture={name:'卡片.png',kind:'image',imagePath,sha256:sha(bytes),text:'图'};
  const files=mode==='file'?[]:mode==='headers'?Array.from({length:6},(_,i)=>({...picture,name:String(i)+'物'.repeat(105)+'.png'})):[picture];
  const run=f.ag.run({...longTask,files,topic,instruction,context,...(mode==='headers'?{}:{policy,voice}),
   ...(['file','both'].includes(mode)?{relay:{lead:'codex',inputs:[],publish(){}}}:{})});
  await new Promise(r=>setImmediate(r));
  const {c,body,answer}=f.job();
  assert.ok(c.topic.startsWith(topic));assert.ok(c.topic.length<=1500);assert.ok(c.notes.join('').length<=2400);
  assert.ok(!JSON.stringify(c).includes('关键例外'));
  if(mode!=='headers'){assert.ok(c.topic.includes(voice));assert.deepEqual(c.notes,[instruction,policy])}
  const payload=read(body);
  assert.equal(payload.context.join(''),context);
  assert.deepEqual(payload.files.map(f=>f.name),files.map(f=>f.name));
  assert.ok(f.poll());await Promise.resolve();assert.equal(f.calls.length,1);
  if(mode==='both'){
   answer('【已看图】\n【材料不全】');
   await assert.rejects(run,/材料不全/)
  }else{
   answer(mode==='file'?'ok':'【已看图】ok');assert.match((await run).text,/ok/)
  }
 }
});
test('a partial reply cannot become a successful answer by later recovery',async t=>{
 for(const lead of ['','#2 ','[REPLY:2] ','[AGREE] ','**','## #3 #4：','【已看图】\n[REPLY:#2] **']){
  const f=longLink(t);let proof;
  const run=f.ag.run({...longTask,context:'字'.repeat(8000),onRecovery:x=>{proof=x;return digest=>{proof.answer=digest}}});
  const {answer}=f.job();
  assert.ok(f.poll());await Promise.resolve();answer(lead+'【材料不全】末页未读到。');
  await assert.rejects(run,/材料不全/);
  assert.throws(()=>f.ag.recover({...longTask,proof}),/材料不全/);
  assert.equal(f.calls.length,1)
 }
});
