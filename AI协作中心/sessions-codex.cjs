'use strict';
const crypto=require('node:crypto'),Peer=require('./codex-peer.cjs');
const {IncompleteMaterial,offlineRequest}=require('./queue.cjs');
const random=()=>crypto.randomBytes(16).toString('hex');
// Keep only live, hub-created, ephemeral native peers. No caller-selected thread.
function adapter(probe,choice,PeerType=Peer,ttl=30*60*1000){
 const epoch=random(),held=new Map();
 function status(){return {online:probe().online,model:choice().model||'Codex',epoch}}
 function release(handle){
  const item=held.get(handle?.key);
  if(item){held.delete(handle.key);clearTimeout(item.timer);void item.peer.close().catch(()=>{})}
 }
 function available(handle){const i=held.get(handle?.key);return !!i&&!i.peer.stopped&&i.peer.turns<64}
 const fail=message=>{throw Object.assign(Error(message),{public:true})};
 async function run({project,lane,question,previous,signal,onSent,topic}){
  const key=previous?.key||random();
  let item=held.get(key);
  signal.throwIfAborted();
  if(previous){
   if(!available(previous)||item.busy||item.project!==project||item.lane!==lane)fail('原 Codex 会话不可用，本次未派发。');
   if(item.offline!==offlineRequest(topic)||item.config!==JSON.stringify(choice()))fail('联网模式或 Codex 设置已改变。请新开会话。')
  }else{
   item={project,lane,model:'Codex',offline:offlineRequest(topic),config:JSON.stringify(choice())};
   item.peer=new PeerType((name,info)=>{
    if(['codex.created','codex.model'].includes(name)&&/^[A-Za-z0-9._ /+-]{1,90}$/.test(info?.model||''))item.model=info.model
   },{mode:'hub',multiSession:true,modelChoice:choice(),offline:item.offline,clientTools:{calculateEnabled:true}});
   held.set(key,item)
  }
  const {peer}=item,stop=()=>release({key});item.busy=true;clearTimeout(item.timer);
  signal.addEventListener('abort',stop,{once:true});
  try{
   if(!previous)await peer.open();
   signal.throwIfAborted();
   const route=crypto.createHash('sha256').update(peer.thread).digest('hex').slice(0,8);
   onSent({route});
   const answer=await peer.turn(peer.turns+1,question+'\n只交正文，最多 12000 个字符。');
   signal.throwIfAborted();IncompleteMaterial.check(answer);
   item.busy=false;item.timer=setTimeout(stop,ttl);item.timer.unref?.();
   return {answer,model:item.model,route,handle:{key}}
  }catch(e){
   stop();if(e instanceof IncompleteMaterial)throw e;
   fail('Codex 临时会话中断，可能已计费，未重发。请检查登录和本机客户端。')
  }finally{signal.removeEventListener('abort',stop)}
 }
 return {name:'Codex',max:3,status,run,available,release,close(){for(const key of held.keys())release({key})}}
}
module.exports={adapter};
