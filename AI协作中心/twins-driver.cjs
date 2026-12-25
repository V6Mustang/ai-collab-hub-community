'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {checkedAnswer}=require('./ag.cjs');
const {nativeImageName}=require('./twins-bridge.cjs');
const {IncompleteMaterial}=require('./queue.cjs');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const random=n=>crypto.randomBytes(n).toString('hex');
const check=(x,message='多会话投递或回执校验异常，请核对原会话。未自动重发。')=>{if(!x)throw Object.assign(Error(message),{public:true})};
function safe(d){
 const s=fs.lstatSync(d);check(s.isDirectory()&&!s.isSymbolicLink()&&p.resolve(d).toLowerCase()===fs.realpathSync.native(d).toLowerCase())
}
function bytes(f,max=4096){
 safe(p.dirname(f));const st=fs.lstatSync(f);check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=max);
 const b=fs.readFileSync(f);check(st.size===b.length);return b
}
const read=f=>JSON.parse(bytes(f));
function put(d,name,x){
 safe(d);const b=JSON.stringify(x)+'\n';
 fs.writeFileSync(p.join(d,name),b,{flag:'wx',mode:0o600});return digest(b)
}
const reason={
 limit:'10 分钟内已达 12 次投递上限，本路未派发。',
 expired:'原会话已失效或正在使用，未派发。请另开新会话。',
 permission:'Antigravity 未允许连接创建或继续会话。请检查客户端权限。',
 unsupported:'客户端不支持指定的新建会话参数。',
 timeout:'请求建聊或续答超时，请核对客户端。可能已计费，未重发。',
 quota:'Gemini 报告额度或频率限制，请核对客户端。',
 identity:'客户端没有返回唯一的新会话编号，或与已有会话冲突。可能已计费，未重发。',
 failed:'Antigravity 未确认会话请求，请核对客户端。可能已计费，未重发。'
};
function createDriver({root,ready,interval=400,timeout=600000}){
 const meta=p.join(root,'reports'),exchange=p.join(root,'exchange'),inbox=p.join(meta,'gemini-pairs');
 const build=digest(bytes(p.join(__dirname,'twins-bridge.cjs'),131072)).slice(0,16);
 function status(){
  const fallback={online:false,model:'Gemini'};
  try{
   const status=ready();if(!status.online||!status.preferences)return fallback;
   safe(root);safe(exchange);safe(meta);
   const beat=read(p.join(meta,'online.json')),cfg=require(p.join(root,'hub-sidecar.cjs'));
   if(beat.project!==cfg.projectId||beat.twins?.build!==build||!/^[a-f0-9]{32}$/.test(beat.twins.epoch)||!(Math.abs(Date.parse(beat.at)-Date.now())<18000)||!/^gemini-[a-z0-9._-]{1,70}$/.test(cfg.routes.gemini.model))return fallback;
   return {online:true,model:cfg.routes.gemini.model,epoch:beat.twins.epoch}
  }catch{return fallback}
 }
 function sealReply(d,id,key,answerDigest){
  const seal=p.join(d,'reply-verified.json');
  if(fs.existsSync(seal)){
   const old=read(seal);check(old.id===id&&old.key===key&&old.answer===answerDigest,'回执已改变，未收取。')
  }else put(d,'reply-verified.json',{id,key,answer:answerDigest})
 }
 const missingProof='已收到生图回复，但未收到本轮原图凭证。请核对生成目录、原图文件名和生成时间，可能已计费，未重发。';
 // Read the same protected receipts on normal completion and on recovery.
 // This routine cannot submit, enqueue or open a conversation.
 function checkedResult({a,sent,token,key,epoch,packet,q,d,id,transfer}){
  const f=n=>p.join(d,n);
  sealReply(d,id,key,digest(bytes(p.join(q,'a1.json'),160000)));
  const tpl=require(p.join(root,'hub-sidecar.cjs'));
  const hide=[token,id,key,epoch,sent.handle,tpl.projectId,...Object.values(tpl.routes).map(x=>x.recipient)];
  let text=a.text.trim().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g,'');
  for(const item of hide)text=text.replace(new RegExp(item,'ig'),'[已隐去]');
  check(text.trim());IncompleteMaterial.check(text);
  if(packet.job?.native){
   const problem=!nativeImageName(text)?'请在正文末尾单独声明【原图】和唯一的本轮图片文件名，不带路径。':
    !fs.existsSync(f('native1.json'))?missingProof:null;
   if(problem)throw Object.assign(Error(problem),{public:true,missingDeliverable:true})
  }
  let name='Gemini · 未核实型号';
  if(typeof a.model==='string'&&/^gemini[ ._-][a-z0-9. _()-]{1,60}$/i.test(a.model)&&!/[a-f0-9]{12}/i.test(a.model))name=a.model+' · 自报';
  if(fs.existsSync(f('twin-model.json'))){
   const actual=read(f('twin-model.json'));check(actual.key===key&&actual.route===sent.route&&/^(?:MODEL_)?gemini[ ._-][a-z0-9. _()-]{1,70}$/i.test(actual.model)&&!/[a-f0-9]{12}/i.test(actual.model));
   name=actual.model+' · 客户端'
  }
  check(!!packet.job===!!transfer);
  const out=transfer?.accept({q,d,packet,text,sent,hide,attemptId:id});
  return {answer:text,...out,model:name,route:sent.route,handle:{key:sent.handle}}
 }
 function recheck({project,lane,attemptId:id,question,previous,epoch,transfer}){
  check(/^h-[0-9a-f]{16}$/.test(id)&&/^(home|p-[0-9a-f]{16})$/.test(project)&&/^[A-F]$/.test(lane)&&/^[a-f0-9]{32}$/.test(epoch));
  const d=p.join(meta,id),q=p.join(exchange,id),f=n=>p.join(d,n),answer=p.join(q,'a1.json');
  if(!fs.existsSync(f('sent1.json'))||!fs.existsSync(answer))return null;
  safe(meta);safe(exchange);safe(d);safe(q);
  const info=read(f('twin1.json')),sent=read(f('sent1.json')),attempt=read(f('attempt1.json'));
  const b=bytes(p.join(q,'c1.json'),1200000),packet=JSON.parse(b),sha=digest(b);
  const scope=digest(JSON.stringify([project,epoch])).slice(0,32),method=previous?'send-message':'new-conversation';
  const key=info.key,token=packet.token;
  check(info.id===id&&info.scope===scope&&info.epoch===epoch&&info.lane===lane&&info.digest===sha&&info.previous===(previous?.key||null)&&
   /^[a-f0-9]{32}$/.test(key)&&/^[a-f0-9]{32}$/.test(token)&&packet.topic===question&&
   sent.id===id&&sent.key===key&&sent.lane===lane&&sent.scope===scope&&sent.epoch===epoch&&sent.digest===sha&&sent.method===method&&
   sent.model===require(p.join(root,'hub-sidecar.cjs')).routes.gemini.model&&attempt.id===id&&attempt.round===1&&attempt.method===method&&attempt.sha256===sha&&sent.ok===true&&
   !attempt.rateLimited&&/^[a-f0-9]{8}$/.test(sent.route)&&/^[a-f0-9]{32}$/.test(sent.handle)&&(!previous||previous.key===sent.handle));
  const a=checkedAnswer(answer,token,sha,undefined,undefined,false,true);
  try{return a?checkedResult({a,sent,token,key,epoch,packet,q,d,id,transfer}):null}
  catch(e){if(e instanceof IncompleteMaterial||e.missingDeliverable)return null;throw e}
 }
 async function run({project,lane,question,previous,signal,onSent,attemptId,transfer,epoch:expectedEpoch}){
  const first=status();check(first.online&&(!expectedEpoch||first.epoch===expectedEpoch)&&!signal.aborted,'多会话连接未就绪，未派发。');
  check(typeof question==='string'&&question.length<=180000&&question.trim()&&typeof lane==='string'&&/^[A-F]$/.test(lane)&&/^(?:home|p-[a-f0-9]{16})$/.test(project));
  check(attemptId===undefined||typeof attemptId==='string'&&/^h-[a-f0-9]{16}$/.test(attemptId));
  const {model,epoch}=first,id=attemptId||'h-'+random(8),token=random(16),key=random(16);
  const scope=digest(JSON.stringify([project,epoch])).slice(0,32);
  const d=p.join(meta,id),q=p.join(exchange,id),f=n=>p.join(d,n),answer=p.join(q,'a1.json'),pointer=p.join(inbox,id);
  const start=Date.now(),method=previous?'send-message':'new-conversation';
  const interrupted=()=>{try{put(d,'STOP',{at:new Date().toISOString()})}catch{}};
  fs.mkdirSync(d);fs.mkdirSync(q);signal.addEventListener('abort',interrupted,{once:true});
  try{
   const packet={token,topic:question,...(transfer?{job:transfer.stage(q,token)}:{})};
   const sha=put(q,'c1.json',packet);
   if(!fs.existsSync(inbox))fs.mkdirSync(inbox);safe(inbox);
   const info={id,epoch,scope,lane,key,previous:previous?.key||null,digest:sha,at:new Date(start).toISOString()};
   const proof=put(d,'twin1.json',info);
   check(status().epoch===epoch&&!signal.aborted,'连接已改变，未派发。');
   fs.writeFileSync(pointer,epoch+'\n',{flag:'wx',mode:0o600});
   let sent,seen=0,tries=0,pending={},imageWait;
   function validate(){
    const ack=read(f('sent1.json')),attempt=read(f('attempt1.json'));
    check(ack.id===id&&ack.key===key&&ack.lane===lane&&ack.scope===scope&&ack.epoch===epoch&&ack.digest===sha&&ack.method===method&&ack.model===model&&attempt.id===id&&attempt.round===1&&attempt.method===method&&attempt.sha256===sha&&digest(bytes(f('twin1.json')))==proof);
    if(ack.ok===false&&ack.reason==='expired')throw Object.assign(Error(reason.expired),{public:true,expiredSession:true});
    check(ack.ok===true,Object.hasOwn(reason,ack.reason)?reason[ack.reason]:reason.failed);
    check(!attempt.rateLimited&&/^[a-f0-9]{8}$/.test(ack.route)&&/^[a-f0-9]{32}$/.test(ack.handle)&&(!previous||previous.key===ack.handle));
    if(sent)check(sent.route===ack.route&&sent.handle===ack.handle);
    return ack
   }
   while(Date.now()-start<timeout){
    check(!signal.aborted,'已停止本地等待，已发出的请求仍可能计费。');
    safe(d);safe(q);check(!fs.existsSync(f('STOP'))&&!fs.existsSync(p.join(meta,'PAUSE'))&&status().epoch===epoch,'专用连接中断或已重启。请先核对原会话，可能已计费，未重发。');
    if(!sent&&fs.existsSync(f('sent1.json'))){
     try{sent=validate()}catch(e){if(e.public||++seen>4)throw e}
     if(sent)onSent({route:sent.route})
    }
    if(!sent&&Date.now()-start>90000)check(false,'连接没有确认多会话请求。请检查 Antigravity，可能已计费，未重发。');
    if(imageWait)check(fs.existsSync(answer),'生图回复已丢失，未收取原图，未重发。');
    if(sent&&fs.existsSync(answer)){
     let a;try{a=checkedAnswer(answer,token,sha,undefined,pending,false,true)}catch(e){if(imageWait||e.public||++tries>4)throw e}
     // checkedAnswer returns nothing when the bytes and file identity are
     // unchanged. That is expected after a complete native reply, while
     // its image is still being collected. Never accept an appended reply.
     if(imageWait){
      check(!a&&pending.bytes===imageWait.bytes,'生图回复已改变，未收取原图，未重发。');
      a=imageWait.reply
     }
     if(a){
      validate();
      if(packet.job?.native&&!fs.existsSync(f('native1.json'))&&nativeImageName(a.text)){
       if(!imageWait){
        sealReply(d,id,key,digest(pending.bytes));
        imageWait={reply:a,bytes:pending.bytes,polls:0}
       }
       if(imageWait.polls++<30){await delay(interval,undefined,{signal});continue}
      }
      return checkedResult({a,sent,token,key,epoch,packet,q,d,id,transfer})
     }
     check(!pending.at||Date.now()-pending.at<2200,'回复文件未完整写入。原件已保留，未重发。')
    }
    await delay(interval,undefined,{signal})
   }
   check(false,imageWait?missingProof:'已投递但未收到完整回复，请核对原会话，可能已计费。未重发。')
  }finally{
   signal.removeEventListener('abort',interrupted);interrupted();
   try{if(bytes(pointer,96).toString()===epoch+'\n')fs.unlinkSync(pointer)}catch{}
  }
 }
 // Mirror the sidecar's rolling window before starting a whole batch.
 function nextAvailable(count){
  safe(meta);
  const times=[],now=Date.now();
  for(const id of fs.readdirSync(meta).filter(x=>/^h-[0-9a-f]{16}$/.test(x))){
   const d=p.join(meta,id),stat=fs.lstatSync(d);
   if(!stat.isDirectory()||stat.isSymbolicLink())continue;
   for(let i=1;i<=4;i++){
    const f=p.join(d,'attempt'+i+'.json'),st=fs.lstatSync(f,{throwIfNoEntry:false});
    if(!st||now-st.mtimeMs>=600000)continue;
    try{if(read(f).rateLimited===true)continue}catch{}
    times.push(st.mtimeMs)
   }
  }
  return times.length+count>12?times.sort((a,b)=>a-b)[times.length+count-13]+601000:0
 }

 function attention(){
  try{
   const remote=ready();
   const heartbeat=read(p.join(meta,'online.json'));
   const fresh=Math.abs(Date.parse(heartbeat.at)-Date.now())<18000;
   const mismatch=heartbeat.twins?.build!==build;
   if(!fresh||(!mismatch&&!/重启|版本不一致/.test(remote.reason||'')))return null;
   const restart=!!heartbeat.twins?.build&&mismatch||/重启/.test(remote.reason||'');
   return {agent:'gemini',harness:'Antigravity',revision:build,code:restart?'restart_required':'connection_check'}
  }catch{return null}
 }
 return {status,run,recheck,nextAvailable,attention}
}
module.exports={createDriver};
