'use strict';
// Compact client. The legacy CLI retains its full JSON contract.
const path=require('node:path'),{createHash,randomBytes}=require('node:crypto');
const {Readable}=require('node:stream'),{setTimeout:delay}=require('node:timers/promises');
const legacy=require('./v2.cjs');
const locale=require('./cli-en.cjs');
const names=['codex','claude','gemini'];
const origin='http://127.0.0.1:48733';
const digest=x=>createHash('sha256').update(x).digest('hex');
const tid=x=>/^t-[a-f0-9]{16}$/.test(x);
const requestKey=s=>digest('hub-2.4/'+s);
const rid=()=>randomBytes(10).toString('hex');
const help={
 main:'status | ask 成员 "任务" | send 成员 "任务" --file 路径 | review 成员 "任务" --rounds 1 | result 任务ID | list | files | retry 任务ID 成员 | schema [工具名]。成员用 codex,claude,gemini，按需选择。help 后接命令看选项。',
 ask:'ask 成员 "任务" [--request-id 唯一编号] [--no-wait] [--image 路径] [--file 路径] [--file-id f-ID] [--receive] [--relay-id w-ID] [--persona]。仅 --image 明确发送原图，路径相对调用者。请求编号限 8–48 位字母数字、下划线、短横线，首位字母或数字。回执不明用 result --request-id 编号。仅发送已获授权的内容。',
 send:'send 与 ask 相同，必须有附件。--file 可重复，指普通材料预览。--image 发送原图。PNG 尾部异常时先检查并征得许可后加 --normalize-png。工作区原件先 relay put，再 --relay-id w-ID。--receive 允许本轮交件。',
 review:'review claude,gemini "任务" [--rounds 1|2] [--moderator 成员] [--request-id 编号] [--no-wait]。默认首位汇总。授权包含提案、互评、修改、汇总及转发。总调用数为 人数×(1+2×轮数)+1。快捷评审只接收文字材料，其他材料见 AGENTS.md。',
 result:'result 任务ID 或 result --request-id 编号，默认查一次。--wait 等待完成，--progress 另报状态变化，--full 看详细回执。暂停或异常先核对，勿重发。评审默认返回最后阶段，可按阶段ID查看。',
 list:'list 或 files [--limit 1..100] [--offset 0..] [--agent 成员] [--id ID] [--task 任务ID] [--full]。每页默认 5 条，next 为下一页 offset。list 另支持 --archived true|false|all。files 只列普通材料，原件用 relay list。',
 retry:'retry 任务ID 成员 [--request-id 新编号] [--no-wait]。须明确授权重试单个失败、中断或停止的成员。评审阶段用完整接口。回执丢失先 result --request-id 编号。',
 status:'status 只检查本机后台和连接能力，不派发。--full 查看各成员连接信息。离线按授权用 node launcher.cjs Start。',
 schema:'schema [工具名] 返回离线 MCP JSON Schema。默认列出工具名，schema all 展开全部。'
};
function error(code,message,next='help',fields={}){
 return Object.assign(new Error(locale.note(message)),{public:true,code,next,...fields});
}
function need(ok,message='命令或参数无效。',next='help'){if(!ok)throw error('INVALID_ARGUMENT',message,next)}
function valid(ok){if(!ok)throw error('INVALID_RECEIPT','回执不完整，请核对原任务，勿重发。','list')}
function parse(argv){
 const [cmd,...args]=argv;
 const pos=[],opt={},files=[];
 const bool=['full','no-wait','wait','progress','normalize-png','receive','persona'];
 const multi=['file','file-id','image','relay-id'];
 const dispatch=['ask','send','review','retry'].includes(cmd);
 const common=['full','progress','request-id','no-wait'];
 const allowed={
  status:['full'],result:['full','wait','progress','request-id'],retry:common,
  review:[...common,'file','file-id','rounds','moderator'],
  ask:[...common,...multi,'normalize-png','receive','persona'],
  list:['full','limit','offset','agent','task','id','archived']
 };
 allowed.files=allowed.list.slice(0,-1);allowed.send=allowed.ask;
 need(Object.hasOwn(allowed,cmd),'未知命令。');
 for(let i=0;i<args.length;i++){
  const token=args[i];
  if(!token.startsWith('--')){pos.push(token);continue}
  const k=token.slice(2);
  need(allowed[cmd].includes(k)&&!Object.hasOwn(opt,k),'选项无效或重复。','help '+cmd);
  const v=bool.includes(k)?true:args[++i];
  need(v===true||typeof v==='string'&&v&&!v.startsWith('--'),'缺少选项值。','help '+cmd);
  if(multi.includes(k))files.push([k,v]);else opt[k]=v;
 }
 let requestId=opt['request-id']??(dispatch?rid():undefined);
 if(requestId)need(/^[a-z0-9][a-z0-9_-]{7,47}$/i.test(requestId),'请求编号格式无效。','help ask');
 if(cmd==='result')need(requestId?!pos.length:pos.length===1&&tid(pos[0]),'请选择任务或请求编号。','help result');
 else if(!dispatch)need(!pos.length);
 else if(cmd==='retry')need(pos.length===2&&tid(pos[0])&&names.includes(pos[1]));
 else{
  need(pos.length===2&&pos[1].trim()&&pos[1].length<=1200,'请填写成员和 1–1200 字任务。','help '+cmd);
  const members=pos[0].split(',');
  need(members.every(a=>names.includes(a))&&new Set(members).size===members.length,'成员无效或重复。');
  need(files.length<=6&&(cmd!=='send'||files.length>0),'请检查附件数量。','help send');
  if(cmd==='review')need(members.length>1&&['1','2'].includes(opt.rounds??'1')&&members.includes(opt.moderator??members[0]),'请核对评审成员、轮数和汇总人。','help review');
  if(opt['normalize-png'])need(files.some(([k,v])=>k==='image'&&/\.png$/i.test(v)));
 }
 return {cmd,opt,pos,files,requestId,dispatch};
}
function compact(row){
 const {id,status,url}=row;
 const jobs=row.jobs.map(j=>{
  const {agent,runId,outputId,model,source,text,toolReceipt}=j;
  if(j.status==='done')valid(typeof text==='string'&&text.trim()&&runId&&outputId);
  return {agent,...(j.status!=='done'||status!=='done'?{status:j.status}:{}),runId:runId||undefined,
    outputId:outputId||undefined,model:model||undefined,source:source||undefined,text:text||undefined,toolReceipt,
    ...(j.error?{error:j.error}:{}),...(j.status!=='done'&&j.note?{note:j.note}:{})};
 });
 return {id,status,url,jobs,...(row.relayIds?{relayIds:row.relayIds}:{})};
}
function query(cmd,opt){
 if(opt.limit)need(/^(?:[1-9]\d?|100)$/.test(opt.limit));
 if(opt.offset)need(/^(?:0|[1-9]\d{0,8})$/.test(opt.offset));
 if(opt.agent)need(names.includes(opt.agent)||cmd==='files'&&opt.agent==='user');
 if(opt.task)need(tid(opt.task));
 if(opt.id)need(cmd==='list'?tid(opt.id):/^f-[0-9a-f]{16}$/.test(opt.id));
 if(opt.archived)need(['all','true','false'].includes(opt.archived));
 const {full,...other}=opt;
 const qs=new URLSearchParams(other).toString();
 return '/api/'+cmd+(qs?'?'+qs:'');
}
async function run(argv,{request=fetch,wait=delay,signal,progress,timeout=900000}={}){
 if(!argv.length||argv[0]==='help'){
  const key=argv[1]==='files'?'list':argv[1]||'main';
  need(argv.length<=2&&Object.hasOwn(help,key));
  return {help:locale.ui(help[key],locale.help[key])};
 }
 if(argv[0]==='schema'){
  const {tools}=require('./schema.cjs');need(argv.length<=2);
  if(!argv[1])return tools.map(t=>t.name);
  if(argv[1]==='all')return tools.map(locale.describe);
  const t=tools.find(t=>t.name===argv[1]||t.name==='hub_'+argv[1]);need(t);return locale.describe(t);
 }
 const {cmd,opt,pos,files,requestId,dispatch}=parse(argv);
 const project=process.env.AI_HUB_PROJECT||'home';
 need(/^(home|p-[a-f0-9]{16})$/.test(project),'项目编号无效。');
 const lookup=requestId?'result --request-id '+requestId:'result '+pos[0];
 const nonce=requestId&&requestKey(requestId);
 let key,attempted=false,accepted=false;
 async function api(endpoint,body,filename){
  const url=origin+(project==='home'?endpoint:endpoint.replace(/^\/api\//,'/api/p/'+project+'/'));
  const headers={Origin:origin,'X-AI-Hub-Panel':'2'};
  const opts={headers,redirect:'error',signal:AbortSignal.timeout(filename?30000:6000)};
  if(body){
   valid(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key));
   headers['X-AI-Hub-Token']=key;headers['Content-Type']=filename?'application/octet-stream':'application/json';
   if(filename)headers['X-AI-Hub-Name']=encodeURIComponent(filename);
   opts.method='POST';opts.body=filename?body:JSON.stringify(body);
   need(filename||Buffer.byteLength(opts.body)<=48000,'请求过大。');
  }
  signal?.throwIfAborted();
  if(body&&!filename)attempted=true;
  try{
   const res=await request(url,opts);
   valid(!res.redirected&&(!res.url||res.url===url));
   if(!res.ok){
    if(res.status===404)throw error('NOT_FOUND','没有对应记录，先核对项目和编号。','list');
    if(res.status===409)throw error('REQUEST_CONFLICT','请求编号已用于不同操作或内容。',lookup);
    if(res.status===403)throw error('FORBIDDEN','本机身份校验未通过。','status');
    if(res.status>=400&&res.status<500){
     const msg=await res.json().catch(()=>null);
     throw error('REJECTED',legacy.safeNote(msg?.error),'help '+cmd);
    }
    throw Error('service');
   }
   return await res.json();
  }catch(e){
   if(e.public)throw e;
   throw error(filename?'UPLOAD_UNCONFIRMED':attempted?'RECEIPT_UNKNOWN':'UNAVAILABLE',
    filename?'附件回执未确认，先检查文件列表。':attempted?'回执未确认，勿重发。':'无法读取后台，请检查连接。',
    filename?'files':attempted?lookup:'status');
  }
 }
 try{
  const health=await api('/health');
  if(health?.app!=='ai-studio-v21'||health.rootHash!==digest(__dirname.toLowerCase()))
   throw error('WRONG_INSTALL','端口与安装目录不符，请检查当前版本。','status');
  if(cmd==='files'||cmd==='list'){
   const data=await api(query(cmd,opt));
   valid(Array.isArray(data?.items)&&Number.isSafeInteger(data.total)&&data.items.length<=100);
   const items=data.items.map(r=>{
    if(cmd==='files'){
     const {id,name,size,owner,taskId}=legacy.metadata(r);
     return opt.full?legacy.metadata(r):{id,name,size,owner,taskId:taskId||undefined};
    }
    const row=legacy.summary(r);
    return opt.full?row:{id:row.id,title:row.title,status:row.status,agents:row.jobs.map(j=>j.agent),...(row.archived?{archived:true}:{})};
   });
   return {items,total:data.total,next:data.next};
  }
  const state=cmd==='result'?null:await api('/api/agent');
  if(cmd==='status'){
   const agents={};
   for(const name of names){
    const a=state?.agents?.[name];valid(typeof a?.online==='boolean');
    agents[name]=opt.full?{online:a.online,vision:!!a.vision,relay:!!a.relay,nativeImage:!!a.nativeImage,
     reason:locale.note(legacy.safeNote(a.reason)),model:a.model?legacy.safeNote(a.model):null}:
     a.online?['text',a.vision&&'vision',a.relay&&'relay',a.nativeImage&&'image'].filter(Boolean):[];
   }
   return {version:'2.4.0',online:true,active:health.active,agents,...(opt.full?{rulesEnabled:state.rulesEnabled,classic:state.classic}:{})};
  }
  key=state?.key;
  const byId=async id=>{const task=await api('/api/tasks/'+id);valid(task?.id===id);return task};
  const previous=async()=>{
   try{return await api('/api/request/'+nonce)}catch(e){if(e.code!=='NOT_FOUND')throw e;return null}
  };
  let task,normalized=[];
  if(cmd==='result')task=nonce?await api('/api/request/'+nonce):await byId(pos[0]);
  else if(cmd==='retry'){
   const [id,agent]=pos;
   task=await previous();
   if(task){
    if(task.id!==id||task.retryOf?.agent!==agent)throw error('REQUEST_CONFLICT','该请求编号对应其他操作。',lookup);
   }else{
    const root=await byId(id),job=root.jobs.find(j=>j.agent===agent);
    need(!root.review&&!root.archived&&job&&['error','interrupted','stopped'].includes(job.status)&&/^r-[a-f0-9]{16}$/.test(job.runId),
      '仅可重试原任务中失败、中断或已停止的成员。','result '+id);
    task=await api('/api/action',{action:'retry',id,agent,runId:job.runId,nonce});
    valid(task?.id===id);
   }
   accepted=true;
  }else{
   const [who,topic]=pos,agents=who.split(','),lead=process.env.AI_HUB_LEAD||'codex';
   const relayIds=files.filter(([k])=>k==='relay-id').map(([,v])=>v);
   const fileIds=files.filter(([k])=>k==='file-id').map(([,v])=>v);
   const originals=files.some(([k])=>k==='image');
   const payload={topic,agents,lead,fileIds,...(originals?{imageMode:'original'}:{}),
    ...(relayIds.length||opt.receive?{relayIds}:{}),...(opt.persona?{persona:true}:{})};
   const input=await legacy.createInput(Readable.from([JSON.stringify(payload)]),lead);
   input.nonce=nonce;
   if(cmd==='review')input.reviewPlan={rounds:Number(opt.rounds||1),moderator:opt.moderator||agents[0]};
   const local=files.filter(([k])=>k==='image'||k==='file');
   const old=local.length?await previous():null;
   if(!old&&originals&&!agents.every(a=>state.agents[a]?.vision))throw error('VISION_UNAVAILABLE','成员原图连接尚未就绪，未派发。','status');
   const pending=local.map(([k,v])=>{
    need(!/^[/\\]{2}|[\x00-\x1f]/.test(v)&&!v.split(/[/\\]/).includes('..'),'请指定明确的本机文件。');
    const img=/\.(png|jpe?g|webp)$/i.test(v);
    need(img===(k==='image'),'原图须单独用 --image 授权，普通材料用 --file。','help send');
    const f=path.resolve(v);
    const upload=/\.png$/i.test(f)?legacy.checkedPng(f):legacy.upload(f);
    if(upload.info?.trailingBytes){
     if(!opt['normalize-png'])throw error('PNG_TRAILING_BYTES','PNG 有尾部数据，未上传。请先确认只发送规范化副本。','help send');
     normalized.push({name:upload.name,removed:upload.info.trailingBytes});
    }
    return upload;
   });
   for(const {name,bytes} of pending){
    const oldId=old?.fileIds?.[input.fileIds.length];
    let saved;
    if(oldId){
     const meta=(await api('/api/files?id='+oldId)).items?.[0];
     if(meta?.name===name&&meta.size===bytes.length&&meta.sha256===digest(bytes))saved=meta;
    }
    if(old&&!saved)throw error('REQUEST_CONFLICT','该编号的原附件不同或已不可用。',lookup);
    saved??=await api('/api/files',bytes,name);
    valid(saved?.name===name&&saved.size===bytes.length&&/^f-[a-f0-9]{16}$/.test(saved.id)&&saved.sha256===digest(bytes));
    input.fileIds.push(saved.id);
   }
   task=await api('/api/tasks',input);
   if(local.length&&task?.id&&JSON.stringify(task.fileIds)!==JSON.stringify(input.fileIds)){
    // Concurrent uploads may have different IDs. Only the server can certify
    // equivalent user-owned files. Resolve its durable, same-nonce receipt.
    const stored=await previous();
    valid(stored?.id===task.id&&!stored.retryOf&&JSON.stringify(stored?.fileIds)===JSON.stringify(task.fileIds));
    input.fileIds=stored.fileIds;
   }
   valid(task?.jobs?.length===agents.length&&task.jobs.every(j=>agents.includes(j.agent))&&
    task.lead===lead&&JSON.stringify(task.fileIds)===JSON.stringify(input.fileIds)&&
    JSON.stringify(task.relayIds)===JSON.stringify(input.relayIds)&&!!task.reviewPlan===(cmd==='review'));
   accepted=true;
  }
  valid(tid(task?.id));
  const id=task.id,until=Date.now()+timeout,watch=dispatch?!opt['no-wait']:!!opt.wait;
  let last='';
  while(true){
   signal?.throwIfAborted();
   let row=legacy.summary(task,true),stage,session,final=row;
   if(task.reviewPlan&&row.status==='done'){
    session=await api('/api/session/'+id);
    if(!session)throw error('REVIEW_UNCONFIRMED','提案完成，未找到评审进度，请核对面板。','result '+id);
    valid(session.id===id);
    stage={stage:session.stage,round:session.round,currentId:session.currentId,error:session.error||undefined};
    if(session.currentId){
     valid(tid(session.currentId));
     const child=await byId(session.currentId);
     valid(child.review?.rootId===id);
     final=legacy.summary(child,true);
    }
   }
   const status=session?.status||row.status;
   const active=['running','queued'].includes(status);
   const stamp=JSON.stringify({id,status,...stage,members:final.jobs.map(j=>[j.agent,j.status])});
   if(active&&opt.progress&&stamp!==last)progress?.(JSON.parse(stamp));
   last=stamp;
   if(!watch||!active||Date.now()>=until){
    const result=opt.full?final:compact(final);
    if(active&&!opt.full)result.jobs=result.jobs.map(({agent,status,runId})=>({agent,status,runId}));
    return {...result,id,status,url:row.url,...stage,...(requestId?{requestId}:{}),
      ...(opt.full&&session?{session}:{}),...(normalized.length?{normalized}:{}),
      ...(status!=='done'?{next:'result '+id,...(active&&watch?{code:'WAIT_TIMEOUT'}:active?{}:{code:'ATTENTION_REQUIRED'})}:{})};
   }
   // The caller sees the full result once. In-flight responses contain no
   // answers, assignment, references, tokens or project history.
   while(Date.now()<until){
    await wait(Math.min(1100,Math.max(0,until-Date.now())),undefined,{signal});
    const pulse=await api('/api/progress/'+id);
    valid(pulse?.id===id&&Array.isArray(pulse.members));
    if(!['queued','running'].includes(pulse.status))break;
    const changed=JSON.stringify(pulse);
    if(opt.progress&&changed!==last)progress?.(pulse);
    last=changed;
   }
   task=await byId(id);
  }
 }catch(e){
  if(signal?.aborted)throw e;
  const out=e instanceof legacy.ClientError?error('INVALID_ARGUMENT',e.message,'help '+cmd):e.public?e:
    error('INTERNAL_ERROR','操作未完成，请先核对任务。',attempted?lookup:'status');
  if(requestId)out.requestId=requestId;
  if(dispatch)out.dispatchKnown=accepted||!attempted||['REQUEST_CONFLICT','REJECTED','FORBIDDEN'].includes(out.code);
  if(attempted&&out.code!=='REJECTED')out.next=lookup;
  throw out;
 }
}
module.exports={run,compact,parse,requestKey};
if(require.main===module)run(process.argv.slice(2),{progress:x=>console.log(JSON.stringify(x))})
 .then(result=>{console.log(JSON.stringify(result));if(result.code)process.exitCode=2})
 .catch(e=>{console.log(JSON.stringify({code:e.code||'FAILED',message:e.public?e.message:locale.ui('操作失败。','Operation failed.'),next:e.next,
  requestId:e.requestId,dispatchKnown:e.dispatchKnown}));process.exitCode=1});
