'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),crypto=require('node:crypto'),{EventEmitter}=require('node:events'),{setTimeout:sleep}=require('node:timers/promises');
const {createBridge,nativeImageName}=require('./twins-bridge.cjs'),{createDriver}=require('./twins-driver.cjs');
function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'hub-twins-'))),meta=p.join(root,'reports'),exchange=p.join(root,'exchange');fs.mkdirSync(meta);fs.mkdirSync(exchange);
 const core={routes:{gemini:{model:'gemini-local-test',recipient:crypto.randomUUID()},claude:{recipient:crypto.randomUUID()}},projectId:crypto.randomUUID()};
 const save=(f,x)=>fs.writeFileSync(f,JSON.stringify(x),{flag:'wx'});
 fs.writeFileSync(p.join(root,'hub-sidecar.cjs'),'module.exports='+JSON.stringify(core));
 const calls=[],seen={},routes={};
 const errors={},native={};let alter=false;
 function launch(exe,args,opt){
  assert.equal(opt.shell,false);assert.equal(opt.windowsHide,true);
  const cp=new EventEmitter();cp.stdout=new EventEmitter();cp.stderr=new EventEmitter();
  if(args[1]==='get-conversation-metadata'){
   setImmediate(()=>{cp.stdout.emit('data','{"model":"gemini-local-test"}');cp.emit('close',0)});return cp
  }
  calls.push(args);
  const prompt=args.at(-1),id=prompt.match(/h-[a-f0-9]{16}/)[0],file=p.join(exchange,id,'c1.json'),c=JSON.parse(fs.readFileSync(file)),lane=prompt.match(/Gemini ([A-F])/)[1];
  assert(!prompt.includes(c.topic));assert(!prompt.includes(c.token));assert(args.includes('--model=gemini-local-test'));
  const fresh=args[1]==='new-conversation';
  if(fresh){routes[lane]=crypto.randomUUID();seen[lane]=c.topic}
  else {assert.equal(args[4],routes[lane]);assert(args.includes('--as-user'))}
  setImmediate(()=>{
   const err=errors[lane];
   if(fresh)cp.stdout.emit('data',err==='duplicate'?core.routes.gemini.recipient:routes[lane]);
   if(err==='permission')cp.stderr.emit('data','permission denied');
   cp.emit('close',err==='permission'?1:0);
   if(c.job&&err!=='permission'&&err!=='duplicate'){
    const codes=c.job.inputs.filter(v=>v.kind==='page').map(v=>fs.readFileSync(p.join(exchange,id,'input',v.alias),'utf8').trim().slice(-8));
    let text=(err!=='blind'&&c.job.inputs.some(v=>v.kind==='image')?'【已看图】':'')+'test answer';
    const write=(name,b)=>fs.writeFileSync(p.join(exchange,id,'output',name),b,{flag:'wx'});
    if(c.job.native&&native[lane]){
     const {name,image,marker,scratch,wrong,stale,extra,late,tamper}=native[lane];
     assert.equal(os.homedir(),root);
     const dir=p.join(root,'.gemini','antigravity','brain',wrong?crypto.randomUUID():routes[lane],scratch?'scratch':'');
     fs.mkdirSync(dir,{recursive:true});
     const src=p.join(dir,name);
     if(late){
      // Wait for the first complete receipt to be pinned. Do not rely on a
      // sleep or on the relative speed of the connector and driver polls.
      const ready=setInterval(()=>{
       if(!fs.existsSync(p.join(meta,id,'reply-verified.json')))return;
       clearInterval(ready);
       if(tamper)fs.appendFileSync(p.join(exchange,id,'a1.json'),' ');
       fs.writeFileSync(src,image,{flag:'wx'})
      },5);
      t.after(()=>clearInterval(ready))
     }else fs.writeFileSync(src,image,{flag:'wx'});
     if(stale)fs.utimesSync(src,10,10);
     if(extra)write('extra.png',image);
     text+='\n'+marker;
     if(codes.length)text+='\n【页签】'+codes.join(' ');
     save(p.join(exchange,id,'a1.json'),{token:c.token,text,model:null});return
    }
    if(c.job.deliver){
     if(err!=='missing')write('draft.md',err==='sensitive'?c.token:'from '+lane);
     if(err==='extra')write('other.md','unlisted');
     if(err==='inject')fs.appendFileSync(p.join(exchange,id,'input','i1.txt'),'!');
     text+=err==='newline'?'\n【交件】\ndraft.md':'\n【交件】draft.md'
    }
    if(codes.length)text+='\n【页签】'+(err==='page'?codes.slice(1):codes).join(' ');
    save(p.join(exchange,id,'a1.json'),{token:c.token,text,model:null});return
   }
   if(!err||err==='token')setTimeout(()=>save(p.join(exchange,id,'a1.json'),{token:err?crypto.randomBytes(16).toString('hex'):c.token,text:seen[lane].slice(-11000)+' ok',model:null}),lane==='A'?35:6)
  });
  return cp
 }
 const bridge=createBridge({meta,exchange,app:'mock',core,regular:f=>fs.readFileSync(f),safeDir:d=>assert(fs.lstatSync(d).isDirectory()),out:save,launch});
 save(p.join(meta,'online.json'),{project:core.projectId,twins:{epoch:bridge.epoch,build:crypto.createHash('sha256').update(fs.readFileSync(p.join(__dirname,'twins-bridge.cjs'))).digest('hex').slice(0,16)},at:new Date().toISOString()});
 const driver=createDriver({root,ready:()=>({online:true,preferences:true}),interval:12,timeout:3500});
 const tick=setInterval(()=>bridge.poll(),8);
 const run=(lane,question,previous,opts={})=>driver.run({project:'home',lane,question,previous,signal:new AbortController().signal,onSent(){},...opts});
 t.after(()=>{clearInterval(tick);fs.rmSync(root,{recursive:true,force:true})});
 return {run,calls,errors,routes,meta,bridge,driver,native}
}
test('parallel Gemini creation, distinct recipients, out of order replies, exact follow-up routes',async t=>{
 const f=fixture(t),[a,b]=await Promise.all([f.run('A','red.243'),f.run('B','green.355')]);assert.equal(f.calls.length,2);assert.equal(a.answer,'red.243 ok');assert.equal(b.answer,'green.355 ok');assert.notEqual(a.route,b.route);
 const [a1,b1]=await Promise.all([f.run('A','next-aaa',a.handle),f.run('B','next-bbb',b.handle)]);assert.deepEqual([a1,b1],[a,b]);assert.equal(f.calls.length,4);
 await assert.rejects(f.run('B','wrong-lane',a.handle),/已失效/);await assert.rejects(f.run('A','wrong-project',a.handle,{project:'p-0123456789abcdef'}),/已失效/);assert.equal(f.calls.length,4);
});
for(const [e,re] of [['permission',/未允许/],['duplicate',/冲突/],['token',/轮次/]]){
 test('reject '+e+' without resend',async t=>{
  const f=fixture(t);f.errors.A=e;await assert.rejects(f.run('A','unique-demand'),re);f.bridge.poll();assert.equal(f.calls.length,1)
 })
}
test('share sidecar 12 calls per ten minutes cap',async t=>{
 const f=fixture(t);for(let i=0;i<12;i++){const d=p.join(f.meta,'h-'+crypto.randomBytes(8).toString('hex'));fs.mkdirSync(d);fs.writeFileSync(p.join(d,'attempt1.json'),'{}')}
 await assert.rejects(f.run('A','another-demand'),/上限/);assert.equal(f.calls.length,0)
});

test('real hub HTTP + CLI + dual connector with mock Antigravity retains routing and billing barriers',async t=>{
 const f=fixture(t),temp=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(p.join(temp,'mock-dual-hub-'));
 const {start}=require('./hub.cjs'),{run}=require('./twins-cli.cjs');
 const agents=Object.fromEntries(['codex','gemini','claude'].map(k=>[k,{online:true}]));
 const drivers={check:async()=>{},agents:()=>agents,classic:'idle',twins:f.driver,run:()=>assert.fail('No fixed agent should be asked')};
 const app=await start({port:0,root:dir,drivers});
 t.after(()=>{app.close();assert.equal(p.dirname(dir),temp);assert.match(p.basename(dir),/^mock-dual-hub-[\w]{6}$/);fs.rmSync(dir,{recursive:true,force:true})});
 const request=async(path,opt)=>{const url=app.origin+new URL(path).pathname,r=await fetch(url,{...opt,headers:{...opt.headers,Origin:app.origin}});assert.equal(r.url,url);return {status:r.status,ok:r.ok,redirected:r.redirected,url:path,json:()=>r.json()}};
 const cmd=(...args)=>run(args,{request,project:'home'});
 const done=async id=>{
  for(let i=0;i<90;i++){
   const row=await cmd('result',id);
   if(row.lanes.every(l=>l.status==='done'))return row;
   await sleep(30)
  }
  assert.fail('no dual receipt')
 };
 const first=['open','--a','red.243','--b','green.355','--request-id','twoRoles001'];
 const denied=await fetch(app.origin+'/api/p/home/twins',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 assert.equal(denied.status,403);assert.equal(f.calls.length,0);
 const one=await cmd(...first);
 assert.equal((await cmd(...first)).id,one.id);
 const receipt=await done(one.id);assert.equal(receipt.canContinue,true);
 assert.equal((await cmd('result','--request-id','twoRoles001')).id,one.id);
 assert.equal(f.calls.length,2);
 const second=await cmd('continue',one.id,'--a','next-aaa','--b','next-bbb','--request-id','twoRoles002');
 const again=await done(second.id);assert.deepEqual(again.lanes.map(l=>l.answer),['red.243 ok','green.355 ok']);
 assert.equal(f.calls.length,4);assert.equal(again.lanes[1].route,receipt.lanes[1].route);
 const rows=JSON.stringify(await cmd('list'));for(const uuid of Object.values(f.routes))assert(!rows.includes(uuid))
});

test('three independent lanes, long material, continuation and tampering',async t=>{
 const f=fixture(t),long='长'.repeat(85000)+' FINAL';
 const set=await Promise.all(['A','B','C'].map(l=>f.run(l,l==='C'?long:'first-'+l)));
 assert.equal(new Set(set.map(x=>x.route)).size,3);
 assert.equal(set[2].answer,long.slice(-11000)+' ok');
 assert.equal((await f.run('C','continue-001',set[2].handle)).route,set[2].route);
 await assert.rejects(f.run('D','cross-lane',set[2].handle),/已失效/);
 await assert.rejects(f.run('C','x'.repeat(180001)));
 await assert.rejects(f.run('G','invalid'));
 assert.equal(f.calls.length,4)
});

function materials(t){
 const f=fixture(t),dir=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'file-grants-'))),
 files=new (require('./files.cjs'))(dir),broker=require('./session-files.cjs').createTransfers({files,rules:{enabled:true}});
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
 const input=files.add('brief.md',Buffer.from('中文交流'.repeat(3350)+'END'));
 const b={members:[{agent:'gemini'},{agent:'gemini'}],mode:'auto',deliver:true,handoff:true,fileIds:[input.id],requireFull:true};
 const r={...b,id:'r-0123456789abcdef',inputs:broker.validate(b),topic:'read',messages:[]};
 const m={member:'Gemini A',stage:'draft',session:'s-1111111111111111',status:'waiting'};
 const opts=(x=m)=>({transfer:broker.prepare(r,x),attemptId:'h-'+crypto.randomBytes(8).toString('hex')});
 return {...f,files,broker,b,r,m,opts}
}
test('real connector wire with simulated model verifies every page, files, recipient scope and replay',async t=>{
 const {files,broker,b,r,m,opts,run,driver,calls,meta}=materials(t);
 for(const bad of [{members:[{agent:'codex'}]},{mode:'ask'},{fileIds:[]},{fileIds:[...b.fileIds,...b.fileIds]}])assert.throws(()=>broker.validate({...b,...bad}));
 const one=opts(),out=await run('A','first-question',undefined,one);
 assert.deepEqual(out.evidence,{verified:true,pages:2});assert.equal(out.outputs.length,1);
 assert.equal(files.read(out.outputs[0].id).toString(),'from A');
 const repeat=()=>driver.recheck({...one,project:'home',epoch:driver.status().epoch,lane:'A',question:'first-question'});
 assert.equal(repeat().outputs[0].id,out.outputs[0].id);assert.equal(calls.length,1);
 assert.throws(()=>driver.recheck({...one,project:'p-0123456789abcdef',epoch:driver.status().epoch,lane:'A',question:'first-question'}));
 r.messages.push({...m,...out,status:'done'});
 const review={member:'Gemini C',target:'Gemini A',session:'s-ccc',stage:'review'};
 const two=opts(review);await run('C','review-question',undefined,two);
 assert.equal(fs.readFileSync(p.join(meta,'..','exchange',two.attemptId,'input','i3.md'),'utf8'),'from A');
 assert.equal(files.list().length,2);
 fs.appendFileSync(p.join(meta,'..','exchange',one.attemptId,'output','draft.md'),'changed!');
 assert.throws(repeat);assert.equal(calls.length,2)
});
for(const fault of ['missing','page','inject','sensitive','extra']){
 test('session stops on '+fault+' without forwarding partial work',async t=>{
  const {opts,run,errors,files,calls}=materials(t);errors.A=fault;
  await assert.rejects(run('A','require-file',undefined,opts()));
  assert.equal(calls.length,1);assert.equal(files.list().length,1)
 })
}
test('image permission and image-read receipt, native artifacts must match the actual route',async t=>{
 const {opts,run,errors,files,broker,r,b}=materials(t);
 const png=fs.readFileSync(p.join(__dirname,'avatars/gemini.png')),img=files.add('test.png',png);
 const job={...b,requireFull:false,fileIds:[img.id],mode:'ask',handoff:false};
 assert.throws(()=>broker.validate(job));job.imageMode='original';job.inputs=broker.validate(job);
 Object.assign(r,job);errors.A='blind';await assert.rejects(run('A','image-question',undefined,opts()),/看图/);
 const good=await run('B','inspect-reference',undefined,opts());
 assert.equal(good.outputs.length,1);
 r.nativeImage=true;const opt=opts();
 await assert.rejects(run('C','fake-art',undefined,opt));assert.equal(files.list().length,3)
});

function nativeJob(t,options={}){
 const f=materials(t),{r,b,broker,meta,native,opts,run,driver}=f;
 const root=p.dirname(meta),image=fs.readFileSync(p.join(__dirname,'avatars/gemini.png'));
 t.mock.method(os,'homedir',()=>root);
 const name='测试_01.png',question='make a test image';
 const job={...b,mode:'ask',members:[{agent:'gemini'}],nativeImage:true,handoff:false,
  requireFull:!!options.full,fileIds:options.full?b.fileIds:[]};
 if(options.reference){
  job.fileIds=[f.files.add('reference.png',image).id];job.imageMode='original'
 }
 Object.assign(r,job,{inputs:broker.validate(job)});
 const arg=opts({...f.m,stage:'ask'}),dir=p.join(meta,arg.attemptId);
 native.A={name,image,marker:'【原图】'+name,...options};
 return {...f,name,image,seal:p.join(dir,'native1.json'),out:p.join(root,'exchange',arg.attemptId,'output',name),
  send:()=>run('A',question,undefined,arg),
  repeat:()=>driver.recheck({...arg,project:'home',epoch:driver.status().epoch,lane:'A',question})}
}
test('native declaration admits one literal image basename only',()=>{
 for(const row of ['one.png','\n one.png','：\r\n  • one.png','- ' + '\x60one.png\x60','\n * one.png','\x60one.png\x60\n【页签】db2481ef'])
  assert.equal(nativeImageName('正文\n【原图】'+row),'one.png');
 for(const row of ['','a.png b.jpg','a.png\nb.jpg','\n- a.png\n- a.png','\n【原图】a.png','a.png\n【交件】b.jpg',
  'a.png\n【原图】a.png','path/a.png','..\\a.png','a..b.jpg','fake.svg','\x60a.png','[a.png](b.jpg)','a.png\n【页签】b.jpg',
  'x'.repeat(150)+'.png','图'.repeat(80)+'.png']){
  assert.equal(nativeImageName('正文\n【原图】'+row),null,row)
 }
 assert.equal(nativeImageName('正文【原图】one.png'),null)
});
for(const cfg of [{marker:'【原图】测试_01.png'},{marker:'【原图】 \x60测试_01.png\x60'},{marker:'【原图】\n测试_01.png',late:true},
 {marker:'【原图】\r\n\r\n - \x60测试_01.png\x60',scratch:true,full:true}]){
 test('native receipt and replay use the same original image '+JSON.stringify(cfg.marker),async t=>{
  const f=nativeJob(t,cfg),result=await f.send();
  assert.equal(result.outputs.length,1);assert.equal(result.outputs[0].name,f.name);assert.equal(result.outputs[0].kind,'image');
  assert.equal(result.tool,'Nano Banana · artifact');
  if(cfg.full)assert.deepEqual(result.evidence,{verified:true,pages:2});
  assert.deepEqual(f.files.read(result.outputs[0].id),f.image);
  assert.deepEqual(f.repeat().outputs,result.outputs);assert.equal(f.files.list().length,2);
  const seal=JSON.parse(fs.readFileSync(f.seal,'utf8'));
  assert.equal(seal.route,result.route);assert.equal(seal.sha256,crypto.createHash('sha256').update(f.image).digest('hex'));
  for(const patch of [{key:'wrong'},{name:'other.png'},{route:seal.route==='badacafe'?'00000000':'badacafe'},{sha256:'0'.repeat(64)}]){
   fs.writeFileSync(f.seal,JSON.stringify({...seal,...patch}));
   assert.throws(f.repeat,/原生图片未通过/)
  }
  fs.writeFileSync(f.seal,JSON.stringify(seal));
  fs.copyFileSync(p.join(__dirname,'avatars/white-dragon.png'),f.out);
  assert.throws(f.repeat,/原生图片未通过/);
  assert.equal(f.files.list().length,2);assert.equal(f.calls.length,1)
 })
}
test('changing even valid JSON after the reply is pinned blocks both image receipt and recovery',async t=>{
 const f=nativeJob(t,{late:true,tamper:true});
 await assert.rejects(f.send(),/已改变/);
 assert.throws(f.repeat,/回执已改变/);
 assert.equal(f.files.list().length,1);assert.equal(f.calls.length,1)
});
for(const [fault,cfg] of Object.entries({stale:{stale:true},wrongRoute:{wrong:true},extra:{extra:true},
 duplicate:{marker:'【原图】测试_01.png\n【原图】测试_01.png'},multiple:{marker:'【原图】测试_01.png\nother.png'},
 path:{marker:'【原图】../测试_01.png'},reference:{reference:true}})){
 test('native collector never imports '+fault,async t=>{
  const f=nativeJob(t,cfg),before=f.files.list().length;
  await assert.rejects(f.send(),cfg.reference?/原生图片未通过/:cfg.marker?/唯一的本轮图片文件名/:/未收到本轮原图凭证/);
  if(!cfg.reference)assert.equal(f.repeat(),null);
  assert.equal(fs.existsSync(f.seal),!!cfg.reference);
  if(!cfg.reference)assert.equal(fs.existsSync(f.out),false);
  assert.equal(f.files.list().length,before);assert.equal(f.calls.length,1)
 })
}

test('end-to-end durable ring: C interrupted, cold load, continue same task, seven files and three routes',async t=>{
 const f=fixture(t),dir=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'hub-checkpoints-')));
 const files=new (require('./files.cjs'))(dir),transfers=require('./session-files.cjs').createTransfers({files,rules:{enabled:true}});
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
 const open=beforeDispatch=>require('./sessions.cjs').createSessions({dir,project:'home',transfers,beforeDispatch,summary:()=>({members:['codex','gemini']}),adapters:{gemini:{...f.driver,name:'Gemini',max:6}}});
 const done=async h=>{for(let i=0;h.busy()&&i<300;i++)await sleep(20);assert(!h.busy())};
 const input=files.add('plan.png',fs.readFileSync(p.join(__dirname,'avatars/gemini.png')));
 const first=open(m=>!(m.stage==='draft'&&m.member==='Gemini C'));
 const {id}=first.submit({action:'start',topic:'check a public venue layout',nonce:crypto.randomUUID(),members:Array.from({length:3},()=>({agent:'gemini'})),mode:'auto',review:true,fileIds:[input.id],imageMode:'original',deliver:true,handoff:true,budget:11});
 await done(first);
 const stop=first.get(id);
 assert.equal(stop.status,'error');assert.equal(stop.received,3,JSON.stringify(stop).slice(0,550));assert.equal(stop.calls,3);
 assert.deepEqual(stop.missing.map(m=>m.member),['Gemini C']);assert(!stop.needsHandoff);
 const originals=stop.messages.flatMap(m=>m.outputs||[]);
 first.close();const second=open();
 const prior=second.submit({action:'recheck',id});
 const confirm={action:'recover',id,version:prior.version,nonce:crypto.randomUUID(),confirmed:true};
 second.submit(confirm);second.submit(confirm);
 await done(second);
 const final=second.get(id);assert.equal(final.status,'done',final.error);
 assert.equal(final.received,11);assert.equal(final.confirmed,11);
 assert.equal(f.calls.length,11);assert.equal(f.calls.filter(x=>x[1]==='new-conversation').length,3);
 assert.equal(files.list().length,8);
 assert.deepEqual(final.messages.flatMap(m=>m.outputs||[]).slice(0,2),originals);
 assert(!JSON.stringify(final).includes('attemptId'));second.close();
 const end=open();assert.equal(end.get(id).status,'done');end.close()
});

test('standalone delivery header followed by exact filename and page checklist is accepted once',async t=>{
 const {opts,run,errors,files,driver,calls}=materials(t);errors.A='newline';
 const arg=opts(),reply=await run('A','block-header',null,arg);
 assert.equal(reply.outputs[0].name,'draft.md');
 const recovered=driver.recheck({...arg,project:'home',lane:'A',question:'block-header',epoch:driver.status().epoch});
 assert.equal(recovered.outputs[0].id,reply.outputs[0].id);assert.equal(calls.length,1);assert.equal(files.list().length,2)
});
