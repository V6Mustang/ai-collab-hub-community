'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {start}=require('./hub.cjs');
const {Antigravity}=require('./ag.cjs');
const {relaySender}=require('./relay-ag.cjs');
const {createRules}=require('./harness.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const rootFor=t=>{
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(base,'harness-job-'));
 t.after(()=>{assert.equal(p.dirname(root),base);assert.equal(fs.realpathSync.native(root),root);
  assert.match(p.basename(root),/^harness-job-\w{6}$/);fs.rmSync(root,{recursive:true,maxRetries:5})});
 return root
};
const agents={gemini:{nativeImage:true,online:true,vision:true,relay:true},claude:{online:true,relay:true,vision:true}};
test('one persisted rule set, scoped API, explicit image mode only, real queue round trip',async t=>{
 const root=rootFor(t),calls=[];
 const drivers={classic:'idle',check:async()=>{},agents:()=>agents,run:async job=>{
  calls.push(job);
  return {text:'simulation',...(job.topic==='ok'?{toolReceipt:{name:'测试工具',status:'verified',detail:'本轮新图'}}:{})}
 }};
 let app,key;
 async function api(path,data,status=200){
  const response=await fetch(app.origin+'/api/'+path,{method:data?'POST':'GET',headers:{
   'Origin':app.origin,'X-AI-Hub-Panel':'2',...(data?{'Content-Type':'application/json','X-AI-Hub-Token':key}:{})},
   ...(data?{body:JSON.stringify(data)}:{})});
  const json=await response.json();assert.equal(response.status,status,json.error);return json
 }
 const open=async()=>{app=await start({port:0,root,drivers});key=(await api('state')).key};
 t.after(()=>app.close());
 await open();
 const job=(more={})=>({nonce:randomUUID(),topic:'ok',agents:['gemini'],toolMode:'image',...more});
 const other=await api('project',{action:'create',name:'测试工程'});
 const prefix='p/'+other.id+'/';
 assert.equal((await api('rules')).agents.gemini.nativeImage,true);
 await api('rules',{enabled:true,custom:'x'.repeat(501)},400);
 await api('rules',{enabled:true,custom:'',tools:['exec']},400);
 await api('rules',{enabled:false,custom:'格式偏好'});
 assert.equal((await api(prefix+'state')).rulesEnabled,false);
 await api(prefix+'tasks',job(),400);
 await api(prefix+'rules',{enabled:true,custom:'格式偏好'});
 await api('tasks',job({agents:['claude']}),400);
 await api('tasks',job({agents:['gemini','claude']}),400);
 await api('tasks',job({toolMode:'exec'}),400);
 assert.equal(calls.length,0);
 const ok=await api('tasks',job(),201);
 const missing=await api(prefix+'tasks',job({topic:'missing'}),201);
 async function done(prefix,id){
  for(let i=0;i<100;i++){
   const row=await api(prefix+'tasks/'+id);
   if(!['running','queued'].includes(row.status))return row;
   await delay(25)
  }
  assert.fail('mock did not finish')
 }
 assert.equal((await done('',ok.id)).status,'done');
 assert.equal((await done(prefix,missing.id)).status,'error');
 assert.equal(calls.length,2);
 assert(calls.every(c=>c.policy.includes('格式偏好')&&c.policy.includes('Nano Banana')&&c.relay.inputs.length===0));
 app.close();await open();
 assert.equal((await api('rules')).custom,'格式偏好');
 assert.equal((await api('tasks/'+ok.id)).jobs[0].toolReceipt.status,'verified');
 assert.equal((await api(prefix+'tasks/'+missing.id)).jobs[0].toolReceipt.status,'missing')
});
test('native dispatch refuses offline, legacy connection, mixed recipients or current opt-out',t=>{
 const rules=createRules(rootFor(t));
 for(const flag of ['online','relay','vision','nativeImage']){
  assert.throws(()=>rules.validate('image',['gemini'],{gemini:{...agents.gemini,[flag]:false}}))
 }
 assert.throws(()=>rules.validate('image',['claude','gemini'],agents));
 rules.save({enabled:false,custom:'停用'});
 assert.equal(rules.prompt('standard'),'');
 assert.throws(()=>rules.validate('image',['gemini'],agents));
 assert.doesNotThrow(()=>rules.validate(undefined,['claude'],agents))
});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
for(const mode of ['native','no-tool','repeat','ordinary'])test('real adapter with simulated transport and image reply / '+mode,async t=>{
 const root=rootFor(t),meta=p.join(root,'reports'),exchange=p.join(root,'exchange');
 fs.mkdirSync(meta);fs.mkdirSync(exchange);
 const recipient=randomUUID(),projectId=randomUUID();
 const routes={gemini:{recipient,model:'gemini-sim'},claude:{recipient:randomUUID(),model:'claude-sim'}};
 const core='module.exports={routes:'+JSON.stringify(routes)+',projectId:"'+projectId+'",identifyModel(){return {source:"unavailable",model:null}}}';
 fs.writeFileSync(p.join(root,'hub-sidecar.cjs'),core);
 const read=file=>JSON.parse(fs.readFileSync(file)),write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data),{flag:'wx'});
 const digest=file=>sha(fs.readFileSync(p.join(__dirname,file))).slice(0,16);
 write(p.join(meta,'online.json'),{at:new Date().toISOString(),version:3,project:projectId,build:sha(core).slice(0,16),
  vision:digest('vision-entry.cjs'),relay:digest('relay-ag.cjs'),nativeImage:'gemini-v1'});
 const ag=new Antigravity({root,interval:5,timeout:4000});
 const reference=p.join(root,'reference.png');
 fs.writeFileSync(reference,png);
 let count=0;
 const promise=ag.run({agent:'gemini',topic:'仅模拟',policy:'全局文字',toolMode:mode==='ordinary'?undefined:'image',
  files:[{name:'reference.png',imagePath:reference,kind:'image',text:'图片',sha256:sha(png)}],
  relay:{lead:'codex',inputs:[],publish:async (path,name)=>{
   count++;const buf=fs.readFileSync(path);return {size:buf.length,sha256:sha(buf),name}
  }}});
 await delay(25);
 const id=fs.readdirSync(exchange)[0],q=p.join(exchange,id),d=p.join(meta,id);
 const c=read(p.join(q,'c1.json')),job=read(p.join(d,'bound1.json'));
 assert(c.notes.includes('全局文字'));
 assert(!c.codex.includes('全局文字'));
 let prompt;
 const send=relaySender({meta,exchange,routes},(_app,args)=>{prompt=args[5]});
 send('simulated',['agentapi','send-message','--as-user','--model=gemini-sim',recipient,id+'/c1.json'],{shell:false});
 assert.equal(prompt.includes('Nano Banana'),mode!=='ordinary');
 assert(prompt.includes(id+'/image-1.png'));
 write(p.join(d,'attempt1.json'),{id,round:1,sha256:job.digest,method:'send-message'});
 write(p.join(d,'sent1.json'),{id,round:1,method:'send-message',route:'gemini',requestedModel:'gemini-sim',recipient,ok:true,exit:0});
 if(mode==='native')fs.copyFileSync(p.join(__dirname,'avatars/gemini.png'),p.join(q,'output','result.png'));
 if(mode==='native')fs.utimesSync(p.join(q,'output','result.png'),new Date(),new Date());
 if(mode==='repeat')fs.writeFileSync(p.join(q,'output','result.png'),png);
 const text='【已看图】'+(mode==='no-tool'?'【生图不可用】额度不足':mode==='ordinary'?'普通任务':'【工具】generate_image Nano Banana\n【原图】result.png');
 write(p.join(q,'a1.json'),{token:c.token,text});
 if(mode==='no-tool'||mode==='repeat'){
  await assert.rejects(promise,mode==='repeat'?/参考图原样/:/生图不可用/);
  assert.equal(count,0)
 }else{
  const res=await promise;
  assert.equal(count,mode==='native'?1:0);
  assert.equal(res.toolReceipt?.status,mode==='native'?'verified':undefined)
 }
});
