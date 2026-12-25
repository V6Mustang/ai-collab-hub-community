'use strict';
// Compact client. The legacy CLI retains its full JSON contract.
const path=require('node:path'),{createHash,randomBytes}=require('node:crypto');
const {Readable}=require('node:stream'),{setTimeout:delay}=require('node:timers/promises');
const legacy=require('./v2.cjs');
const locale=require('./cli-en.cjs');
const sessions=require('./sessions-cli.cjs');
const names=['codex','claude','gemini'];
const origin='http://127.0.0.1:48733';
const digest=x=>createHash('sha256').update(x).digest('hex');
const tid=x=>/^t-[a-f0-9]{16}$/.test(x);
const requestKey=s=>digest('hub-2.4/'+s);
const rid=()=>randomBytes(10).toString('hex');
const help={
 chat:'chat codex,claude,gemini "话题" [--material "共享原文"] --lead codex --budget 7 --request-id 新编号 [--search] [--handoff] [--require-full] [--no-wait] [--full]。授权 2–3 位成员共享群聊消息并由负责人汇总，调用上限 4–12 次，默认 7。内置检索随客户端。--search 仅授权中心代搜，--handoff 另行授权。默认等待汇总，查新消息用 flow a-ID --after 0。',
 auto:'auto codex,claude,gemini "目标" --lead codex --budget 8 --request-id 任务编号 [--search] [--handoff] [--require-full] [--url 已授权的HTTPS网页] [--no-wait]。先确认 2–3 名成员、转交及 4–9 次调用上限（默认 6）。内置检索随客户端。按本次授权添加 --search 由中心代搜公开关键词并共享摘要，--handoff 由成员自选收件人互传本轮产物。两项默认关闭，无需预填网址或文件。--url 独立指定最多 3 页。续答和回访计次，建议上限 7–8 次。用 flow 查单。',
 flow:'flow a-ID 或 flow --request-id 创建编号 [--wait] [--full]。群聊用 --after N 查后续 5 条，--after 0 从头查，--message N 查单条。命令 flow a-ID --say "@claude 问题" [--reply-to N] --request-id 操作编号 发送获准群消息。使用 --finish --request-id 操作编号 请求汇总。用流程 ID 可 --pause、--resume [--note 补充]、--stop。搜索出错核对 actionIssue.runId 后，可获准用 flow a-ID --replace-query r-ID --query "公开关键词" --request-id 新编号 或 --skip-search r-ID --request-id 新编号。恢复会继续派发，须获授权。异常查原单，勿重发。',
 'restore-copy':'restore-copy t-ID 成员 r-ID。仅为已完成但写入文件中心失败的普通文字回复补存共享副本。不调用模型。',
 recover:'recover t-ID claude|gemini r-ID。核对原单并获授权后，仅从原始回执恢复同一运行。不重发。流程仍需单独继续。',
 supplement:'supplement t-ID 成员 r-ID [--flow a-ID] [--note "补充说明"] [--file 路径 | --file-id f-ID | --relay-id w-ID] [--remove-file-id f-ID | --remove-relay-id w-ID] [--require-full] --request-id 新编号。获准后仅重跑原单缺料成员。返回后查原 flow 或 result。',
 main:'chat | auto | flow | supplement | recover | restore-copy | status | ask 成员 "任务" | send 成员 "任务" --file 路径 | review 成员 "任务" --rounds 1 | result 任务ID | list | files | retry 任务ID 成员 | schema [工具名]。成员用 codex,claude,gemini，按需选择。help 后接命令看选项。',
 ask:'ask 成员 "任务" [--request-id 唯一编号] [--no-wait] [--image 路径] [--file 路径] [--file-id f-ID] [--receive] [--relay-id w-ID] [--require-full] [--persona]。仅 --image 明确发送原图，路径相对调用者。请求编号限 8–48 位字母数字、下划线、短横线，首位字母或数字。回执不明用 result --request-id 编号。仅发送已获授权的内容。',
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
function attention(alerts){
 if(alerts===undefined||Array.isArray(alerts)&&!alerts.length)return {};
 valid(Array.isArray(alerts));
 const attention=alerts.map(a=>{
  valid(['restart_required','connection_check'].includes(a?.code));
  const out={code:a.code};
  for(const key of ['id','agent','harness','reason','action']){
   const text=locale.english()&&['reason','action'].includes(key)?a[key+'En']||a[key]:a[key];
   valid(typeof text==='string');
   out[key]=legacy.safeNote(text);
  }
  return out;
 });
 return {attention,attentionAction:locale.ui('请立即告知用户，询问是否方便按提示处理，再核对连接。不要自动重启或重发。','Notify the user now. Ask when they can take the indicated action, then check the connection. Do not restart or resend automatically.')};
}
function parse(argv){
 if(sessions.handles(argv))return sessions.parse(argv,need);
 const [cmd,...args]=argv;
 const pos=[],opt={},files=[];
 const bool=['full','no-wait','wait','progress','normalize-png','receive','persona','pause','resume','stop','search','handoff','finish','require-full'];
 const multi=['url','file','file-id','image','relay-id','remove-file-id','remove-relay-id'];
 const dispatch=['chat','auto','ask','send','review','retry','supplement'].includes(cmd);
 const common=['full','progress','request-id','no-wait'];
 const allowed={
  supplement:['request-id','flow','note','file','file-id','relay-id','remove-file-id','remove-relay-id','require-full'],
  auto:[...common,'require-full','lead','budget','url','search','handoff'],chat:[...common,'require-full','lead','budget','search','handoff','material'],
  flow:['full','wait','progress','request-id','pause','resume','stop','note','say','reply-to','finish','message','after','replace-query','skip-search','query'],recover:[],'restore-copy':[],
  status:['full'],result:['full','wait','progress','request-id'],retry:common,
  review:[...common,'file','file-id','rounds','moderator'],
  ask:[...common,'require-full','file','file-id','image','relay-id','normalize-png','receive','persona'],
  list:['full','limit','offset','agent','task','id','archived']
 };
 allowed.files=allowed.list.slice(0,-1);allowed.send=allowed.ask;
 need(Object.hasOwn(allowed,cmd),'未知命令。');
 for(let i=0;i<args.length;i++){
  const token=args[i];
  if(!token.startsWith('--')){pos.push(token);continue}
  const k=token.slice(2);
  if((cmd==='ask'||cmd==='send')&&['url','search','handoff'].includes(k))
   throw error('INVALID_ARGUMENT',locale.ui('自主搜索和文件互传请用 auto 或 chat，指定网页仅限 auto。未派发。','Use auto or chat for web searches and handoffs. Only auto accepts page URLs. Nothing sent.'),'help auto');
  need(allowed[cmd].includes(k)&&!Object.hasOwn(opt,k),'选项无效或重复。','help '+cmd);
  const v=bool.includes(k)?true:args[++i];
  need(v===true||typeof v==='string'&&v&&!v.startsWith('--'),'缺少选项值。','help '+cmd);
  if(multi.includes(k))files.push([k,v]);else opt[k]=v;
 }
 const resolution=cmd==='flow'&&(opt['replace-query']||opt['skip-search']);
 const chatAction=cmd==='flow'&&!!(opt.say||opt.finish||resolution);
 if(resolution||opt.query){
  need(resolution&&opt['request-id']&&/^r-[0-9a-f]{16}$/.test(resolution)&&!!opt['replace-query']===!!opt.query&&!opt.note,
   locale.ui('核对搜索操作、运行编号及新请求编号。','Check search action, run ID and new request ID.'),'help flow');
  if(opt.query)try{require('./web-search.cjs').validateQuery(opt.query,{lang:locale.english()?'en':'zh'})}
  catch(e){throw error('INVALID_ARGUMENT',e.message,'help flow')}
 }
 const requestId=opt['request-id']??(dispatch||chatAction?rid():undefined);
 if(requestId)need(/^[a-z0-9][a-z0-9_-]{7,47}$/i.test(requestId),'请求编号格式无效。','help ask');
 if(cmd==='supplement'){
  const [task,agent,rid]=pos;
  const add=files.filter(([k])=>!k.startsWith('remove-'));
  need(pos.length===3&&tid(task)&&names.includes(agent)&&/^r-[a-f0-9]{16}$/.test(rid)&&opt['request-id']&&
       (!opt.flow||/^a-[a-f0-9]{16}$/.test(opt.flow))&&add.length<=6&&files.length-add.length<=6&&
       (add.length||opt.note?.trim())&&(!opt.note||opt.note.trim()&&opt.note.length<=12000&&opt.note.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(opt.note))&&
       files.every(([k,v])=>k==='file'||(k.includes('relay')?/^w-[a-f0-9]{16}$/:/^f-[a-f0-9]{16}$/).test(v)),
       locale.ui('核对原任务、成员、失败运行、补充材料及新请求编号。','Check the original task, agent, failed run, new materials and request ID.'),'help supplement');
 }
 else if(cmd==='flow'){
  need(requestId&&!chatAction?!pos.length:pos.length===1&&/^a-[a-f0-9]{16}$/.test(pos[0]),'请核对流程编号。','help flow');
  const ops=['pause','resume','stop','say','finish','replace-query','skip-search'].filter(k=>Object.hasOwn(opt,k));
  const read=['full','message','after'].filter(k=>Object.hasOwn(opt,k));
  const index=/^[1-9]\d{0,8}$/;
  need(ops.length<=1&&(!ops.length||chatAction||!requestId)&&(!opt.note||opt.resume)&&
       read.length<=1&&(!ops.length||!opt.message&&!opt.after)&&
       (!opt['reply-to']||opt.say&&index.test(opt['reply-to']))&&
       (!opt.message||index.test(opt.message))&&(!opt.after||opt.after==='0'||index.test(opt.after)),
       '请核对群聊操作、消息序号或查询选项。','help flow');
  if(opt.say)need(opt.say.trim()&&opt.say.length<=12000&&opt.say.isWellFormed()&&!/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(opt.say),'群聊消息限 1–12,000 字符。','help flow')
 }
 else if(cmd==='restore-copy')need(pos.length===3&&tid(pos[0])&&names.includes(pos[1])&&/^r-[a-f0-9]{16}$/.test(pos[2]));
 else if(cmd==='recover')need(pos.length===3&&tid(pos[0])&&names.slice(1).includes(pos[1])&&/^r-[a-f0-9]{16}$/.test(pos[2]));
 else if(cmd==='result')need(requestId?!pos.length:pos.length===1&&tid(pos[0]),'请选择任务或请求编号。','help result');
 else if(!dispatch)need(!pos.length);
 else if(cmd==='retry')need(pos.length===2&&tid(pos[0])&&names.includes(pos[1]));
 else{
  need(pos.length===2&&pos[1].trim()&&pos[1].length<=1200,'请填写成员和 1–1200 字任务。','help '+cmd);
  const members=pos[0].split(',');
  need(members.every(a=>names.includes(a))&&new Set(members).size===members.length,'成员无效或重复。');
  need(files.length<=6&&(cmd!=='send'||files.length>0),'请检查附件数量。','help send');
  if(opt['require-full'])need(['auto','chat'].includes(cmd)?opt.handoff:files.length&&!files.some(([k])=>k==='image'),locale.ui('全文校验需文本附件。流程需启用交件。','Full-text verification needs text attachments. Enable handoff for a flow.'),'help '+cmd);
  if(cmd==='chat'&&opt.material!==undefined)need(opt.material.trim()&&opt.material.length<=12000&&opt.material.isWellFormed()&&!/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(opt.material),'群聊材料限 1–12,000 字符。','help chat');
  if(cmd==='chat')need(members.length>=2&&members.includes(opt.lead||process.env.AI_HUB_LEAD||members[0])&&pos[1].length<=1000&&/^(?:[4-9]|1[0-2])$/.test(opt.budget??'7'),'请核对群聊成员、负责人、话题和调用上限。','help chat');
  if(cmd==='review')need(members.length>1&&['1','2'].includes(opt.rounds??'1')&&members.includes(opt.moderator??members[0]),'请核对评审成员、轮数和汇总人。','help review');
  if(opt['normalize-png'])need(files.some(([k,v])=>k==='image'&&/\.png$/i.test(v)));
 }
 return {cmd,opt,pos,files,requestId,dispatch:dispatch||chatAction};
}
function compact(row){
 const {id,status,url}=row;
 const jobs=row.jobs.map(j=>{
  const {agent,runId,outputId,model,source,text,toolReceipt}=j;
  // Queue.#finish commits the answer even if creating its shared copy fails.
  // Accept only that explicit note, including the prefix added by recovery.
  const missing=j.status==='done'&&outputId===null&&typeof runId==='string'&&/^r-[a-f0-9]{16}$/.test(runId)&&
    /^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(legacy.safeNote(j.note));
  if(j.status==='done')valid(typeof text==='string'&&text.trim()&&runId&&(outputId||missing));
  return {agent,...(j.status!=='done'||status!=='done'?{status:j.status}:{}),runId:runId||undefined,
    ...(j.requireFull?{requireFull:true}:{}),...(j.blockedBeforeDispatch?{blockedBeforeDispatch:true}:{}),
    ...(j.readEvidence?{readEvidence:j.readEvidence}:{}),...(j.usage?{usage:j.usage}:{}),...(j.supplements?.length?{supplementCount:j.supplements.length}:{}),
    outputId:missing?null:outputId||undefined,model:model||undefined,source:source||undefined,text:text||undefined,toolReceipt,...(j.pageReads?{pageReads:j.pageReads}:{}),...(j.toolCounts?{toolCounts:j.toolCounts}:{}),
    ...(j.error?{error:j.error}:{}),...((j.status!=='done'||missing)&&j.note?{note:j.note}:{})};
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
  if(key==='sessions'&&argv.length===2)return {help:sessions.help()};
  need(argv.length<=2&&Object.hasOwn(help,key));
  const more=['main','ask','chat','review','auto','schema'].includes(key)?
   locale.ui(' 多会话用 help sessions，扩展工具用 schema sessions-all。',' See help sessions for multiple sessions and schema sessions-all for the extra tools.'):'';
  return {help:locale.ui(help[key],locale.help[key])+more};
 }
 if(argv[0]==='schema'){
  const {tools}=require('./schema.cjs');need(argv.length<=2);
  if(!argv[1])return tools.map(t=>t.name);
  if(argv[1]==='all')return tools.map(locale.describe);
  const extra=require('./mcp-sessions.cjs').available(true);
  if(argv[1]==='sessions-all')return extra;
  const t=[...tools,...extra].find(t=>t.name===argv[1]||t.name==='hub_'+argv[1]);need(t);return locale.describe(t);
 }
 const {cmd,opt,pos,files,requestId,dispatch,sessionPlan}=parse(argv);
 const project=process.env.AI_HUB_PROJECT||'home';
 need(/^(home|p-[a-f0-9]{16})$/.test(project),'项目编号无效。');
 let lookup=sessionPlan?.lookup||(cmd==='supplement'?(opt.flow?'flow '+opt.flow:'result '+pos[0]):cmd==='flow'&&pos[0]?'flow '+pos[0]:['auto','chat','flow'].includes(cmd)?(requestId?'flow --request-id '+requestId:'flow '+pos[0]):requestId?'result --request-id '+requestId:'result '+pos[0]);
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
   need(filename||Buffer.byteLength(opts.body)<=(endpoint==='/api/sessions'?180000:['/api/auto','/api/supplement'].includes(endpoint)?98304:48000),'请求过大。');
  }
  signal?.throwIfAborted();
  if(body&&!filename)attempted=true;
  try{
   const res=await request(url,opts);
   valid(!res.redirected&&(!res.url||res.url===url));
   if(!res.ok){
    if(sessionPlan){
     if(res.status===404)throw error('NOT_FOUND',locale.ui('未查到多会话记录，请核对项目、编号及后台版本，勿重发。','Session record not found. Check the project, ID and hub version. Do not resend.'),'sessions');
     if(res.status===409)throw error('REQUEST_CONFLICT',locale.ui('请求编号或会话状态冲突，请核对原记录。','Request ID or session conflict. Check the original record.'),lookup);
     if(res.status===408)throw Error('timeout');
    }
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
  const state=cmd==='result'||sessionPlan&&!dispatch?null:await api('/api/agent');
  if(sessionPlan){
   key=state?.key;
   const output=await sessions.run(sessionPlan,{api,valid,need,error,wait,timeout,progress,signal,accept:id=>{
    accepted=true;
    if(id)lookup='sessions result '+id;
   }});
   if(output.adapters){
    const info=await api('/api/attention');
    valid(Array.isArray(info?.alerts));
    Object.assign(output,attention(info.alerts));
   }
   return output;
  }
  if(cmd==='status'){
   const agents={};
   for(const name of names){
    const a=state?.agents?.[name];valid(typeof a?.online==='boolean');
    agents[name]=opt.full?{online:a.online,vision:!!a.vision,relay:!!a.relay,nativeImage:!!a.nativeImage,
     fullContext:!!a.fullContext,...(a.optionalTools?{optionalTools:a.optionalTools}:{}),
     reason:locale.note(legacy.safeNote(a.reason)),model:a.model?legacy.safeNote(a.model):null}:
     a.online?['text',a.vision&&'vision',a.relay&&'relay',a.nativeImage&&'image'].filter(Boolean):[];
   }
   return {version:'2.8.4',online:true,active:health.active,agents,...attention(state.attention),...(opt.full?{rulesEnabled:state.rulesEnabled,classic:state.classic}:{})};
  }
  key=state?.key;
  if(['auto','chat','flow','recover','restore-copy'].includes(cmd))return await require('./auto-cli.cjs').run({cmd,pos,opt,files,requestId,nonce,project,api,valid,need,wait,timeout,progress,signal});
  const byId=async id=>{const task=await api('/api/tasks/'+id);valid(task?.id===id);return task};
  const previous=async()=>{
   try{return await api('/api/request/'+nonce)}catch(e){if(e.code!=='NOT_FOUND')throw e;return null}
  };
  let task,normalized=[];
  if(cmd==='supplement'){
   const [taskId,agent,runId]=pos,id=opt.flow||taskId;
   const list=k=>files.filter(pair=>pair[0]===k).map(pair=>pair[1]);
   const fileIds=list('file-id'),relayIds=list('relay-id'),removeFileIds=list('remove-file-id'),removeRelayIds=list('remove-relay-id');
   const local=list('file');
   if(local.length){
    const old=await byId(taskId);
    const target=old.jobs?.find(j=>j.agent===agent);
    const prior=target?.supplements?.find(a=>a.runId===runId);
    need(old.flowId===opt.flow&&target&&(prior||target.runId===runId&&target.status==='error'),locale.ui('请核对原单和运行编号。','Check the original task and run ID.'),lookup);
    const pending=local.map(v=>{
     need(!/^[/\\]{2}|[\x00-\x1f]/.test(v)&&!v.split(/[/\\]/).includes('..')&&/\.(txt|md|json|csv|html?|css|js|svg|gltf)$/i.test(v),locale.ui('补料本机路径仅支持普通文本。','Only local text files are accepted here.'),'help supplement');
     return legacy.upload(path.resolve(v))
    });
    for(const {name,bytes} of pending){
     let saved;
     const oldId=prior?.fileIds?.[fileIds.length];
     if(oldId)saved=(await api('/api/files?id='+oldId)).items?.[0];
     if(!prior)saved=await api('/api/files',bytes,name);
     if(!saved||saved.name!==name||saved.size!==bytes.length||saved.sha256!==digest(bytes)||!/^f-[a-f0-9]{16}$/.test(saved.id))
      throw error('REQUEST_CONFLICT',locale.ui('补料与原操作不一致。','Supplement differs from the original.'),lookup);
     fileIds.push(saved.id)
    }
   }
   const result=await api('/api/supplement',{id,taskId,agent,runId,nonce,lang:locale.english()?'en':'zh',
    ...(opt.note?{note:opt.note}:{}),...(fileIds.length?{fileIds}:{}),...(relayIds.length?{relayIds}:{}),
    ...(removeFileIds.length?{removeFileIds}:{}),...(removeRelayIds.length?{removeRelayIds}:{}),...(opt['require-full']?{requireFull:true}:{})});
   valid(result.id===id);
   const updated=opt.flow?result.steps?.find(s=>s.taskId===taskId&&s.agent===agent):result.jobs?.find(j=>j.agent===agent);
   valid(updated&&/^r-[a-f0-9]{16}$/.test(updated.runId)&&updated.runId!==runId);
   accepted=true;
   return {id,taskId,agent,requestId,runId:updated.runId,status:result.status,next:lookup,...(result.status==='error'||result.status==='partial'?{code:'ATTENTION_REQUIRED',error:result.error||updated.error}:{})}
  }
  if(cmd==='result')task=nonce?await api('/api/request/'+nonce):await byId(pos[0]);
  else if(cmd==='retry'){
   const [id,agent]=pos;
   task=await previous();
   if(task){
    if(task.id!==id||task.retryOf?.agent!==agent||task.jobs.some(j=>j.supplements?.some(s=>s.runId===task.retryOf.runId)))throw error('REQUEST_CONFLICT','该请求编号对应其他操作。',lookup);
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
   const payload={topic,agents,lead,fileIds,...(opt['require-full']?{requireFull:true}:{}),...(originals?{imageMode:'original'}:{}),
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
    if(active&&!opt.full)result.jobs=result.jobs.map(({agent,status,runId,pageReads})=>({agent,status,runId,...(pageReads?{pageReads}:{})}));
    const missingOutputAgents=final.jobs.filter(j=>j.status==='done'&&j.outputId===null&&
     /^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(j.note||'')).map(j=>j.agent);
    const alert=missingOutputAgents.length?{code:'ATTENTION_REQUIRED',missingOutputAgents,next:'result '+id+' --full',
     warning:locale.ui('正文已保存，但未生成共享文件。请核对原任务，勿重发。','Reply saved, but a shared file is missing. Check the original task. Do not resend.')}:{};
    return {...alert,...result,id,status,url:row.url,...stage,...(requestId?{requestId}:{}),
      ...(opt.full&&session?{session}:{}),...(normalized.length?{normalized}:{}),
      ...(status!=='done'&&!missingOutputAgents.length?{next:'result '+id,...(active&&watch?{code:'WAIT_TIMEOUT'}:active?{}:{code:'ATTENTION_REQUIRED'})}:{})};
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
  if(dispatch)out.dispatchKnown=accepted||!attempted||sessionPlan?.body?.action==='recheck'||['REQUEST_CONFLICT','REJECTED','FORBIDDEN'].includes(out.code);
  if(out.code==='REJECTED'&&['recover','recheck'].includes(sessionPlan?.body?.action))out.next='sessions result '+sessionPlan.id;
  if(sessionPlan&&out.code==='INVALID_RECEIPT')out.next=lookup;
  if(attempted&&out.code!=='REJECTED')out.next=lookup;
  throw out;
 }
}
module.exports={run,compact,parse,requestKey};
if(require.main===module)run(process.argv.slice(2),{progress:x=>console.log(JSON.stringify(x))})
 .then(result=>{console.log(JSON.stringify(result));if(result.code)process.exitCode=2})
 .catch(e=>{console.log(JSON.stringify({code:e.code||'FAILED',message:e.public?e.message:locale.ui('操作失败。','Operation failed.'),next:e.next,
  requestId:e.requestId,dispatchKnown:e.dispatchKnown}));process.exitCode=1});
