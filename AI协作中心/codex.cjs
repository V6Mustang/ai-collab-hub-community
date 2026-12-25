'use strict';
const fs=require('node:fs'),path=require('node:path');
const Peer=require('./codex-peer.cjs');
const transfer=require('./relay-codex.cjs');
const full=require('./full-read.cjs');
const {IncompleteMaterial}=require('./queue.cjs');
function status(){
 const file=process.env.AI_HUB_CODEX_BIN;
 try{if(file&&path.isAbsolute(file)&&/^codex\.exe$/i.test(path.basename(file))&&fs.statSync(file).isFile())return {online:true,reason:'本机客户端可用，登录状态在发起时核验'}}catch{}
 return {online:false,reason:'暂未找到 codex.exe，后台会自动重新查找。若持续离线，请检查 Codex 安装。'}
}
const tooLong='Codex 本轮输入过长或已触发上下文压缩，请拆分材料后再试。未自动重发。';
const unavailable='Codex 客户端不支持本轮工具，请更新本地 CLI 后再试。未自动重发。';
const unreadable='Codex 本轮工作区原文读取失败，请检查文件和权限。未自动重发。';
const problem=message=>Object.assign(Error(message),{public:true});
const contextLimit=/context.compacted|context.{0,16}(window|length|limit)|context_length_exceeded|prompt.{0,24}(too (long|large)|exceed)|input.{0,36}(too (long|large)|exceed|limit|maximum)|too many tokens|request entity too large/i;
async function run({topic,instruction,files=[],onDelta,onStatus,onPages,onUsage,signal,context='',modelChoice,relay,voice='',policy='',offline=false,requireFull=false},PeerClass=Peer){
 signal.throwIfAborted();
 const strictPlan=requireFull?full.preflight({agent:'codex',files,relay,context,requireFull,verify:true}):null;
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
 // A provider's token window varies with the model and is not a character
 // limit. Reject local envelope overflows up front, never shorten the task.
 if(!requireFull&&(context.length>260000||references.reduce((sum,row)=>sum+(row.text?.length||0),0)>96000))throw problem(tooLong);
 const job=relay?await transfer.prepare(relay,{signal,onPages,request:[topic,instruction].join('\n'),imageCount:images.length,strictPlan}):null;
 const withImages=images.length>0||!!job?.images.length;
 let model=null,peer;
 const stop=()=>{void peer.interrupt().catch(()=>{})};
 try{
  signal.throwIfAborted();
  if(job)for(const image of job.images)images.push(Peer.checkImage(image));
  const inputs=job?.workspace.inputs||[];
  const sources=[{source:'context',text:context},
   ...references.map((f,i)=>({source:'files#'+(i+1),text:f.text})),
   ...inputs.map(f=>({source:'workspace#'+f.index,text:f.text}))].filter(f=>typeof f.text==='string'&&f.text);
  const clientTools={
   calculateEnabled:withImages||/\d|估算|运算|核算|计算|合计|预算|单价|比率|统计|hub_calculate|calculat|arithmetic|average|sum\b|budget/i.test(topic+' '+(instruction||''))||
    sources.some(f=>/\d/.test(f.text)),
   sources:sources.reduce((n,f)=>n+f.text.length,0)>=2048||/hub_find/.test(topic)?sources:[],
   readPage:job?.readPage,onPageDelivered:job?.onPageDelivered,pageIndices:inputs.filter(f=>f.kind==='text'&&f.truncated).map(f=>f.index)
  };
  peer=new PeerClass((name,info)=>{if(name==='codex.usage')onUsage?.(info);if((name==='codex.model'||name==='codex.created')&&typeof info.model==='string'&&/^[A-Za-z0-9._ +/-]{1,90}$/.test(info.model))model=info.model},{mode:'hub',onDelta:job?undefined:onDelta,withImages,modelChoice,offline,clientTools});
  signal.addEventListener('abort',stop,{once:true});
  // Keep the entire growing transcript before the per-turn instructions.
  // A client may reuse an exact prefix. Correctness never depends on a cache hit.
  const task={topic,...(context?{context}:{}),...(instruction?{instruction}:{}),
   ...(references.length?{files:references}:{}),...(voice?{voice:String(voice)}:{}),
   ...(policy?{policy}:{}),...(job?{workspace:job.workspace}:{})};
  const prompt=[
   '按 topic'+(instruction?' 和 instruction':'')+' 作答，未指定语言时沿用原题语言。',
   context&&'context 供参考。',
   references.some(f=>f.truncated)&&'truncated 表示节选。',
   withImages&&('附图 '+images.length+' 张，imageIndex 从 1 起。'),
   job?'必需材料缺失或读不全时，text 以【材料不全】开头说明，files 留空。':
    '必需材料缺失或读不全时，以【材料不全】开头说明并停止。',
   voice&&'voice 仅影响口吻。',
   requireFull&&'请通读全部附件和工作区文本。'+(strictPlan.neededPages?
    '每份 truncated 必须调用 hub_read_page 从 offset=0 依次读到 nextOffset=null，预览不计。共 '+strictPlan.neededPages+' 页，所有工具共用 '+strictPlan.budget+' 次。':''),
   job?transfer.instructions:'只交正文，最多 12000 字符。'
  ].filter(Boolean).join('')+'\n'+JSON.stringify(task);
  if(Buffer.byteLength(prompt)>3*1024**2){
   if(requireFull)full.missing(tooLong,true);
   throw problem(tooLong)
  }
  onStatus('连接临时只读会话');await peer.open();signal.throwIfAborted();
  onStatus(withImages?'正在结合 '+images.length+' 张图片作答':'正在独立作答');
  const answer=withImages?await peer.turn(1,prompt,images):await peer.turn(1,prompt);
  signal.throwIfAborted();
  IncompleteMaterial.check(answer);
  const toolCounts=peer.toolCounts;
  return {text:job?await job.deliver(answer):answer,model,source:model?'codex':'unavailable',
   ...(requireFull?{readEvidence:strictPlan.evidence}:{}),
   ...(toolCounts&&Object.keys(toolCounts).length?{toolCounts:{...toolCounts}}:{})}
 }catch(err){
  if(signal.aborted)throw err;
  if(err instanceof IncompleteMaterial)throw err;
  if(requireFull){
   if(err.message===tooLong||contextLimit.test(err.message))
    full.missing(tooLong);
   if(/workspace page unavailable|Client action refused|dynamic.?tool|experimental.?api|unsupported tool request/i.test(err.message)){
    job?.requireCoverage?.();
    full.missing(unreadable)
   }
  }
  if(['AI_HUB_IMAGE_UNAVAILABLE','AI_HUB_RELAY'].includes(err.code)&&err.public===true)throw err;
  if(err.public===true&&err.message===tooLong)throw err;
  if(contextLimit.test(err.message))throw problem(tooLong);
  if(/dynamic.?tool|experimental.?api|unsupported tool request/i.test(err.message))throw problem(unavailable);
  if(/workspace page unavailable/i.test(err.message))throw problem(unreadable);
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
