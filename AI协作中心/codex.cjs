'use strict';
const fs=require('node:fs'),path=require('node:path');
const Peer=require('./codex-peer.cjs');
const transfer=require('./relay-codex.cjs');
function status(){
 const file=process.env.AI_HUB_CODEX_BIN;
 try{if(file&&path.isAbsolute(file)&&/^codex\.exe$/i.test(path.basename(file))&&fs.statSync(file).isFile())return {online:true,reason:'本机客户端可用，登录状态在发起时核验'}}catch{}
 return {online:false,reason:'暂未找到 codex.exe，后台会自动重新查找。若持续离线，请检查 Codex 安装。'}
}
const problem=message=>Object.assign(Error(message),{public:true});
async function run({topic,instruction,files=[],onDelta,onStatus,signal,context='',modelChoice,relay,voice='',policy=''},PeerClass=Peer){
 signal.throwIfAborted();
 const images=[];
 // Pass trusted local paths only in typed app-server blocks, never in the prompt.
 // Keep local IDs, digests and paths out of the model context.
 const references=files.map(({imagePath,kind,name,text,truncated})=>{
  const item={kind,name,text,...(truncated?{truncated:true}:{})};
  if(item.kind==='image'){
   item.imageIndex=images.push(Peer.checkImage(imagePath));
   if(typeof item.text==='string')item.text=item.text.replace(/^仅文件信息，/,'');
  }
  return item;
 });
 const job=relay?await transfer.prepare(relay,{signal,request:[topic,instruction].join('\n'),imageCount:images.length}):null;
 const withImages=images.length>0||!!job?.images.length;
 let model=null,peer;
 const stop=()=>{void peer.interrupt().catch(()=>{})};
 try{
  signal.throwIfAborted();
  if(job)for(const image of job.images)images.push(Peer.checkImage(image));
  peer=new PeerClass((name,info)=>{if((name==='codex.model'||name==='codex.created')&&typeof info.model==='string'&&/^[A-Za-z0-9._ +/-]{1,90}$/.test(info.model))model=info.model},{mode:'hub',onDelta:job?undefined:onDelta,withImages,modelChoice});
  signal.addEventListener('abort',stop,{once:true});
  onStatus('连接临时只读会话');await peer.open();signal.throwIfAborted();
  onStatus(withImages?'正在结合 '+images.length+' 张图片作答':'正在独立作答');
  const task={topic,...(instruction?{instruction}:{}),...(context?{context}:{}),
   ...(references.length?{files:references}:{}),...(voice?{voice:String(voice).slice(0,1000)}:{}),
   ...(policy?{policy}:{}),...(job?{workspace:job.workspace}:{})};
  const prompt=[
   '按 topic'+(instruction?' 和 instruction':'')+' 作答，勿虚构他人观点。',
   context&&'context 仅供参考（项目记录、标注格式或互评）。',
   references.length&&'files 仅供参考，truncated 为节选，勿声称读过未提供的内容。',
   withImages&&('附图 '+images.length+' 张，按 imageIndex 从 1 排列，缺失或不清请指出，勿猜测。'),
   voice&&'voice 只影响口吻，勿改格式、事实、代码或文件。',
   job?transfer.instructions:'只交付正文，按任务语言简明作答，最多 12000 个字符。'
  ].filter(Boolean).join('')+'\n'+JSON.stringify(task);
  const answer=withImages?await peer.turn(1,prompt,images):await peer.turn(1,prompt);
  signal.throwIfAborted();
  return {text:job?await job.deliver(answer):answer,model,source:model?'codex':'unavailable'}
 }catch(err){
  if(signal.aborted)throw err;
  if(['AI_HUB_IMAGE_UNAVAILABLE','AI_HUB_RELAY'].includes(err.code)&&err.public===true)throw err;
  if(withImages&&/localImage|image (?:input|file|format|data)|(?:invalid|unsupported) image/i.test(err.message))throw problem('Codex 无法接收本轮图片，请检查图片格式和本地 CLI 版本。');
  if(/timeout|time.?out/i.test(err.message))throw problem('Codex 等待超时。核对网络与账号后可单独重试。');
  if(/quota|usage limit|rate limit/i.test(err.message))throw problem('Codex 暂时达到用量限制，请稍后重试。');
  if(/tool call|read.only|isolated|permission/i.test(err.message))throw problem('无法确保只读隔离，本次 Codex 执行已停止。');
  throw problem('Codex 会话未完成，请检查桌面端登录、网络和本地 CLI 版本。')
 }finally{
  signal.removeEventListener('abort',stop);
  try{if(peer)await peer.close().catch(()=>{})}finally{job?.cleanup()}
 }
}
module.exports={run,status};
