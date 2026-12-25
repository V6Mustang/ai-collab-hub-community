'use strict';
// Session tasks share the CLI's project routing, installation check, CSRF token
// and transport. File arguments refer only to records in this project.
const {createHash,randomUUID}=require('node:crypto');
const {ui,note}=require('./cli-en.cjs');
const {safeNote}=require('./v2.cjs');
const modes=['ask','chat','auto','review'];
const controls=['pause','resume','stop','intervene','archive','recheck','recover'];
const agentPattern='^[a-z][a-z0-9_-]{0,40}$';
const member=new RegExp(agentPattern);
const runId=/^r-[a-f0-9]{16}$/,sessionId=/^s-[a-f0-9]{16}$/;
const fileId=/^f-[a-f0-9]{16}$/;
const clientId=/^[a-zA-Z0-9][a-zA-Z0-9_-]{7,47}$/;
const endpoint='/api/sessions';
const validText=(s,max)=>typeof s==='string'&&s.trim()!==''&&s.length<=max&&s.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
const publicNote=s=>note(safeNote(s));

function help(){
 return [
  'sessions status | sessions [list] [--agent NAME] [--limit 1..20 --offset N]',
  'sessions result r-ID | sessions result --request-id ID [--wait] [--message N|--after N|--full] [--files] [--receipts]',
  'sessions pause|resume|stop r-ID | sessions intervene r-ID --note TEXT | sessions archive s-ID',
  'sessions recheck r-ID | sessions recover r-ID --version N --confirmed --request-id ID [--budget N] [--handoff]',
  'ask "gemini*2" "topic" --fresh --role "A" --role "B" --request-id example01',
  'chat gemini "topic" --session s-ID,s-ID | review "gemini*2" "topic" --fresh',
  'auto --pool gemini --workers 3 "topic" --review --budget 12 [--lead codex]',
  'ask "gemini*2" "topic" --file-id f-ID --require-full | ask "gemini*2" "topic" --deliver --native-image',
  'chat "gemini*2" "topic" --file-id f-ID --original --deliver --handoff',
  ui('支持 1–6 个会话，其中 Codex 至多 3 个。可混用不同成员。按成员顺序重复 --role 或 --session。默认新建。--session s-ID,fresh 续聊第一路、新开第二路。--policy auto --from r-ID 复用来源中匹配且仍有效的会话。仅获授权时用 --with-memory 携带项目记忆和决策。',
     'Use 1–6 sessions with at most three Codex members. Repeat --role or --session in member order. Fresh by default. --session s-ID,fresh continues the first and opens the second. Use --policy auto --from r-ID to reuse matching, current sessions. Use --with-memory for authorized project memory and decisions.'),
  ui('ask 独立回答，chat 依次共享，均预计 N 次调用。review 为 3N+1，auto 为 N+2，auto --review 为 3N+2。互评至少两人。请确认共享范围和调用预算，上限 24 次。',
     'Independent ask and sequential chat each plan N calls, review 3N+1, auto N+2, auto with review 3N+2. Reviews need at least two members. Confirm sharing and budget, up to 24 calls.'),
  ui('仅全员 Gemini 可用文件。重复 --file-id 选择最多 6 个本项目文本或图片。原图另需 --original，纯文本可加 --require-full。--deliver 要求交件。获准转交产物后加 --handoff，ask 不互传。--native-image 仅限 ask 并需 --deliver。',
     'Files require all Gemini. Repeat --file-id for up to 6 shared texts or images. Authorize originals with --original or verify text-only inputs with --require-full. Require files with --deliver. Authorize forwarding separately with --handoff, except in ask. --native-image needs ask and --deliver.'),
  ui('互传至少两人。chat 交给所有后续发言者。无互评的 auto 交给汇总者。互评时初稿给评审人，评审文件回作者，修订稿给汇总者。',
     'Sharing requires at least two members. Chat files go to all later speakers. Auto sends drafts to the coordinator. With reviews, drafts go to the reviewer, feedback files to the author and revisions to the coordinator.'),
  ui('默认立即返回。--wait [--progress] 等待。--message 从 1 起读单条，--after 0 起读后续最多 5 条，--full 读全部。--files 查文件信息，--receipts 查投递和阅读凭证。',
     'Returns immediately unless --wait [--progress]. Use --message from 1, --after from 0 for up to five later replies or --full for all. --files adds file metadata and --receipts adds delivery and reading evidence.'),
  ui('回执不明用 recheck 核对原单，不重发。可能已计费。经授权后 recover 仅补缺失步骤并继续，需最新版本及新请求编号。用 --budget 明确提高总上限。失效会话仅在另行授权 --handoff 后新开并交接原题和必要历史。停止无法撤回已发送内容。',
     'Use recheck to check an uncertain receipt without resending. Charges may apply. Once authorized, recover missing steps and continue using the latest version and a new request ID. --budget raises the total cap. Sharing the topic and required history with a replacement requires separate --handoff permission. Stop cannot recall sent content.'),
  'schema sessions-all | node mcp.cjs --sessions [--allow-dispatch]'
 ].join('\n');
}
function handles([cmd,...args]){
 return cmd==='sessions'||modes.includes(cmd)&&(
  /^[a-z][a-z0-9_,*-]*\*/.test(args[0])||
  args.some(k=>['--fresh','--pool','--workers','--session','--role','--review','--policy','--from','--with-memory','--original','--deliver','--native-image'].includes(k))
 );
}
// A stable UUID-shaped nonce lets a different process recover a lost response.
function requestKey(id){
 const b=createHash('sha256').update('hub-sessions-v1/'+id).digest().subarray(0,16);
 b[6]=b[6]&15|64;b[8]=b[8]&63|128;
 return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/,'$1-$2-$3-$4-$5');
}
function planCalls(mode,n,review){
 return mode==='review'?3*n+1:mode==='auto'?(review?3:1)*n+2:n;
}
function parse([cmd,...args],need){
 const opt=Object.create(null),pos=[],ids=[],roles=[],fileIds=[];
 const check=(ok,zh='请核对多会话命令、参数和编号。',en='Check session commands, arguments and IDs.')=>need(ok,ui(zh,en),'help sessions');
 const flags=['fresh','review','full','wait','no-wait','progress','with-memory','files','receipts','original','require-full','deliver','handoff','native-image','confirmed'];
 const common=['wait','progress','full','request-id','files','receipts'];
 const allowed=cmd==='sessions'?[...common,'message','after','limit','offset','agent','note','version','budget','confirmed','handoff']:
   [...common,'no-wait','fresh','pool','workers','role','session','policy','from','lead','budget','review','with-memory','file-id','original','require-full','deliver','handoff','native-image'];
 for(let i=0;i<args.length;i++){
  const token=args[i];
  if(!token.startsWith('--')){pos.push(token);continue}
  const k=token.slice(2);
  check(allowed.includes(k)&&!Object.hasOwn(opt,k));
  const v=flags.includes(k)?true:args[++i];
  check(v===true||typeof v==='string'&&!v.trimStart().startsWith('--')&&(v||k==='role'));
  if(k==='session')ids.push(...v.split(','));
  else if(k==='role')roles.push(v);
  else if(k==='file-id')fileIds.push(v);
  else opt[k]=v;
 }
 const requestId=opt['request-id']??(cmd==='sessions'?undefined:randomUUID());
 check(!requestId||clientId.test(requestId));
 check(!(opt.wait&&opt['no-wait'])&&(!opt.progress||opt.wait));
 let id,body,nonce=requestId?requestKey(requestId):undefined;
 if(cmd==='sessions'){
  let action=pos.shift()??(nonce?'result':'list');
  if(runId.test(action)){pos.unshift(action);action='result'}
  id=pos.shift();
  check(!pos.length);
  const only=keys=>check(Object.keys(opt).every(k=>keys.includes(k)));
  if(action==='status'||action==='list'){
   only(action==='list'?['agent','limit','offset']:[]);
   check(id===undefined&&(!opt.agent||member.test(opt.agent))&&(!opt.limit||/^([1-9]|1\d|20)$/.test(opt.limit))&&
    (!opt.offset||/^(0|[1-9]\d{0,4}|100000)$/.test(opt.offset)));
   opt.status=action==='status';
  }else if(action==='result'){
   only([...common,'message','after']);
   check(nonce?id===undefined:runId.test(id));
   check(!opt.message||!opt.full&&/^([1-9]|1\d|2[0-4])$/.test(opt.message));
   check(!opt.after||!opt.message&&!opt.full&&/^(0|[1-9]|1\d|2[0-4])$/.test(opt.after));
  }else if(action==='recover'){
   only(['request-id','version','confirmed','budget','handoff']);
   check(runId.test(id)&&nonce&&opt.confirmed&&/^(0|[1-9]\d{0,15})$/.test(opt.version)&&Number.isSafeInteger(Number(opt.version)),
    '请核对原单，确认授权后提供 --version、--confirmed 和新 --request-id。','Check the run first. Supply --version, --confirmed and a fresh --request-id after approval.');
   check(!opt.budget||/^([1-9]|1\d|2[0-4])$/.test(opt.budget));
   body={action,id,nonce,confirmed:true,version:Number(opt.version),...(opt.budget?{budget:Number(opt.budget)}:{}),...(opt.handoff?{handoff:true}:{})};
  }else{
   check(controls.includes(action)&&(action==='archive'?sessionId:runId).test(id));
   only(action==='intervene'?['note']:[]);
   if(action==='intervene')check(validText(opt.note,1200));
   body={action,id,...(opt.note?{note:opt.note}:{})};
  }
 }else{
  check(modes.includes(cmd)&&pos.length===(opt.pool?1:2));
  const topic=pos.pop(),pool=opt.pool||pos[0];
  check(validText(topic,24000),'多会话话题限 1–24,000 字符。','Session topics must have 1–24,000 UTF-16 units.');
  const agents=[];
  for(const part of pool.split(',')){
   const [agent,count='1',...extra]=part.split('*');
   check(member.test(agent)&&!extra.length&&/^[1-6]$/.test(count)&&agents.length+Number(count)<=6);
   for(let n=0;n<Number(count);n++)agents.push(agent);
  }
  if(opt.workers){
   check(/^[1-6]$/.test(opt.workers)&&(agents.length===1||agents.length===Number(opt.workers)));
   while(agents.length<Number(opt.workers))agents.push(agents[0]);
  }else if(agents.length===1&&ids.length>1&&ids.length<=6){
   while(agents.length<ids.length)agents.push(agents[0]);
  }
  const n=agents.length,continued=ids.filter(s=>s!=='fresh');
  const policy=opt.policy??(opt.from||continued.length&&continued.length!==n?'auto':continued.length?'continue':'fresh');
  check(agents.filter(a=>a==='codex').length<=3,'单次任务最多选择 3 个 Codex 会话。','A task supports up to three Codex sessions.');
  check(!opt.fresh||!ids.length&&!opt.policy);
  check(['fresh','continue','auto'].includes(policy)&&(policy!=='continue'||continued.length===n||opt.from)&&
    (policy!=='fresh'||!continued.length)&&(!opt.from||!opt.fresh&&policy!=='fresh'&&runId.test(opt.from)&&!ids.length));
  check(!ids.length||ids.length===n&&continued.every(id=>sessionId.test(id))&&new Set(continued).size===continued.length,
   '请按成员顺序填写不重复的会话编号。','Provide one distinct session ID per member, in member order.');
  check(roles.length<=n&&roles.every(role=>role===''||validText(role,320)));
  check((!opt.review||cmd==='auto')&&(!opt.lead||['codex','gemini','claude'].includes(opt.lead)));
  const review=cmd==='review'||!!opt.review;
  check(!review||n>=2,'交叉评审至少需要两名成员。','Cross-review requires at least two members.');
  check(fileIds.length<=6&&new Set(fileIds).size===fileIds.length&&fileIds.every(id=>fileId.test(id)),
   '请选择最多 6 个不同的共享文件编号。','Choose up to six distinct shared file IDs.');
  check(!opt.original||fileIds.length);
  check(!opt['require-full']||fileIds.length&&!opt.original,'全文校验仅支持文本文件。','Full reading requires text files only.');
  check(!opt.handoff||opt.deliver&&cmd!=='ask'&&n>=2,
   '互传需至少两名成员并启用 --deliver，ask 不互传。','File sharing needs at least two members and --deliver, and is unavailable in ask.');
  check(!opt['native-image']||opt.deliver&&cmd==='ask','原生生图仅支持 ask 并需 --deliver。','Native images need ask and --deliver.');
  check(!fileIds.length&&!opt.deliver||agents.every(a=>a==='gemini'),
   '文件和生图目前仅支持全员 Gemini。','Files and native images currently require all Gemini members.');
  const required=planCalls(cmd,n,review),budget=Number(opt.budget??required);
  check((!opt.budget||/^([1-9]|1\d|2[0-4])$/.test(opt.budget))&&budget>=required,
   '本次任务需要 '+required+' 次调用，预算上限 24 次。','This task requires '+required+' calls. Maximum budget is 24.');
  const members=agents.map((agent,i)=>({agent,...(sessionId.test(ids[i])?{session:ids[i]}:{}),...(roles[i]?{role:roles[i]}:{})}));
  body={action:'start',nonce,mode:cmd,topic,members,policy,budget,review,lead:opt.lead||'codex',
   ...(opt.from?{from:opt.from}:{}),...(opt['with-memory']?{withMemory:true}:{}),
   ...(fileIds.length?{fileIds}:{}),...(opt.original?{imageMode:'original'}:{}),...(opt['require-full']?{requireFull:true}:{}),
   ...(opt.deliver?{deliver:true}:{}),...(opt.handoff?{handoff:true}:{}),...(opt['native-image']?{nativeImage:true}:{})};
 }
 const lookup=nonce?'sessions result --request-id '+requestId:runId.test(id)?'sessions result '+id:'sessions';
 return {cmd:'sessions',opt,requestId,dispatch:!!body,sessionPlan:{id,body,nonce,lookup,opt,requestId}};
}

// Whitelist public fields even in --full. No adapter handles or internal context.
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function metadata(rows,valid,input=false){
 valid(Array.isArray(rows)&&rows.length<=(input?6:3)&&new Set(rows.map(f=>f?.id)).size===rows.length);
 return rows.map(f=>{
  valid(typeof f?.id==='string'&&fileId.test(f.id)&&validText(f.name,200)&&!/[\\/:]/.test(f.name)&&
   count(f.size,20*1024*1024)&&f.size>0&&typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256)&&
   ['text','image'].includes(f.kind));
  const {id,name,size,kind,sha256}=f;
  return {id,name,size,kind,sha256};
 });
}
function summary(row,valid,full=false,receipts=false){
 valid(runId.test(row?.id)&&modes.includes(row.mode)&&['running','paused','done','error','stopped'].includes(row.status)&&
  typeof row.stage==='string'&&Number.isInteger(row.calls)&&Number.isInteger(row.budget)&&row.calls>=0&&row.calls<=row.budget&&row.budget<=24&&
  Array.isArray(row.members)&&row.members.length>=1&&row.members.length<=6);
 const members=row.members.map(m=>{
  valid(validText(m?.label,160)&&typeof m.agent==='string'&&member.test(m.agent)&&typeof m.session==='string'&&sessionId.test(m.session));
  const old=m.previousSessions;
  if(old!==undefined)valid(Array.isArray(old)&&old.every(s=>typeof s==='string'&&sessionId.test(s)));
  return {label:m.label,agent:m.agent,session:m.session,...(full&&typeof m.role==='string'?{role:m.role}:{}),
   ...(receipts&&old?.length?{previousSessions:[...old]}:{})};
 });
 const seats=row.members.flatMap(m=>[m.session,...(m.previousSessions||[])]);
 valid(new Set(seats).size===seats.length&&new Set(members.map(m=>m.label)).size===members.length);
 const {id,mode,status,stage,calls,budget}=row;
 const out={id,mode,status,stage,calls,budget,review:!!row.review,members};
 out.planned=planCalls(mode,members.length,out.review);
 valid(out.planned<=budget&&(row.planned===undefined||row.planned===out.planned));
 if(row.version!==undefined){
  const {version,confirmed,received,uncertain}=row;
  valid(count(version,Number.MAX_SAFE_INTEGER)&&count(confirmed,calls)&&count(received,confirmed)&&
   count(uncertain,calls-received)&&received<=out.planned);
  Object.assign(out,{version,confirmed,received,uncertain});
  if(uncertain)out.billing=ui('未确认的请求可能已计费。','Unconfirmed requests may have incurred charges.');
  if(status==='error'||status==='stopped'){
   out.recoverable=row.recoverable===true;
   out.needsHandoff=row.needsHandoff===true;
   out.minimumBudget=calls+out.planned-received;
   if(row.missing!==undefined){
    valid(Array.isArray(row.missing)&&row.missing.length<=members.length);
    out.missing=row.missing.map(m=>{
     valid(members.some(x=>x.label===m?.member)&&validText(m.stage,80)&&['waiting','sent','stopped','error'].includes(m.status));
     return {member:m.member,stage:m.stage,status:m.status};
    });
   }
  }
 }
 for(const k of ['withMemory','deliver','handoff','nativeImage','requireFull'])if(row[k]===true)out[k]=true;
 if(row.imageMode==='original')out.imageMode=row.imageMode;
 for(const k of ['createdAt','updatedAt','retryAt','lead','policy','from'])if(typeof row[k]==='string')out[k]=row[k];
 if(row.error)out.error=publicNote(row.error);
 if(full&&typeof row.topic==='string')out.topic=row.topic;
 return out;
}
function inventory(data,opt,valid){
 valid(Array.isArray(data?.adapters)&&Array.isArray(data.sessions)&&Array.isArray(data.runs)&&typeof data.busy==='boolean');
 const adapters=data.adapters.map(a=>{
  valid(typeof a?.agent==='string'&&member.test(a.agent)&&typeof a?.online==='boolean'&&Number.isInteger(a.max));
  return {agent:a.agent,name:publicNote(a.name),online:a.online,model:a.model?publicNote(a.model):null,max:a.max};
 });
 const all=data.sessions.filter(s=>!opt.agent||s?.agent===opt.agent);
 const runs=data.runs.filter(r=>!opt.agent||r?.members?.some(m=>m?.agent===opt.agent));
 const out={adapters,busy:data.busy,sessionCount:all.length,runCount:runs.length};
 if(opt.status)return out;
 const start=Number(opt.offset||0),end=start+Number(opt.limit||5);
 out.sessions=all.slice(start,end).map(s=>{
  valid(sessionId.test(s?.id)&&typeof s.agent==='string'&&member.test(s.agent)&&
   ['ready','expired','busy','archived','blocked'].includes(s.status)&&Number.isInteger(s.turns)&&s.turns>=0);
  return {id:s.id,agent:s.agent,label:publicNote(s.label),model:s.model?publicNote(s.model):null,status:s.status,
   turns:s.turns,...(typeof s.updatedAt==='string'?{updatedAt:s.updatedAt}:{}),...(runId.test(s.lastRun)?{lastRun:s.lastRun}:{})};
 });
 out.runs=runs.slice(start,end).map(r=>summary(r,valid));
 out.next=end<Math.max(all.length,runs.length)?end:null;
 return out;
}
function receipt(row,opt,valid){
 const out=summary(row,valid,opt.full,opt.receipts);
 valid(Array.isArray(row.messages)&&row.messages.length<=out.planned&&(out.version!==undefined||row.messages.length===out.calls));
 const inputs=metadata(row.inputs??[],valid,true);
 valid(!inputs.some(f=>f.kind==='image')||out.imageMode==='original');
 valid(!out.requireFull||inputs.length>0&&inputs.every(f=>f.kind==='text'));
 valid(!out.nativeImage||out.mode==='ask'&&out.deliver);
 if(inputs.length){
  out.inputCount=inputs.length;
  if(opt.files)out.inputs=inputs;
 }
 const seen=new Set(),readBy=new Set();
 out.messages=row.messages.map((m,index)=>{
  valid(['waiting','sent','done','error','stopped'].includes(m?.status)&&typeof m.stage==='string'&&
   row.members.some(v=>v.label===m.member&&(v.session===m.session||v.previousSessions?.includes(m.session)))&&
   (m.status!=='done'||typeof m.answer==='string'&&m.answer.trim()));
  const key=JSON.stringify([m.stage,m.member]);
  valid(!seen.has(key));seen.add(key);
  const item={number:index+1,member:m.member,session:m.session,stage:m.stage,status:m.status};
  if(typeof m.target==='string')item.target=m.target;
  if(m.model)item.model=publicNote(m.model);
  if(m.error)item.error=publicNote(m.error);
  if(m.outputs!==undefined){
   const outputs=metadata(m.outputs,valid);
   if(outputs.length){
    valid(out.deliver===true);
    item.outputCount=outputs.length;
    if(opt.files)item.outputs=outputs;
   }
  }
  if(m.status==='done'){
   if(out.deliver&&!['plan','review'].includes(m.stage))valid(item.outputCount>0);
   if(out.nativeImage)valid(item.outputCount===1&&m.outputs[0].kind==='image'&&validText(m.tool,160));
   if(out.requireFull&&!readBy.has(m.session))
    valid(m.evidence?.verified===true&&Number.isSafeInteger(m.evidence.pages)&&m.evidence.pages>0);
   readBy.add(m.session);
  }
  if(opt.receipts){
   for(const k of ['dispatchAt','sentAt','completedAt','tool'])if(typeof m[k]==='string')item[k]=publicNote(m[k]);
   if(m.evidence){
    const {verified,pages}=m.evidence;
    valid(typeof verified==='boolean'&&count(pages,Number.MAX_SAFE_INTEGER));
    item.evidence={verified,pages};
   }
  }
  if(typeof m.answer==='string'){
   item.length=m.answer.length;
   if(opt.full||Number(opt.message)===item.number||opt.after!==undefined&&m.status==='done'&&
      index>=Number(opt.after)&&index<Number(opt.after)+5)item.answer=m.answer;
  }
  // Generated questions include internal instructions, peer transcripts and
  // possibly project memory. Full output returns user input and answers once.
  return item;
 });
 const completed=out.messages.filter(m=>m.status==='done').length;
 if(out.received!==undefined)valid(completed===out.received);
 if(out.status==='done')valid(completed===out.planned&&out.calls>=out.planned);
 if(opt.full&&Array.isArray(row.notes)){
  valid(row.notes.every(s=>typeof s==='string'));
  out.notes=row.notes;
 }
 return out;
}
// A later sibling can finish first. Advance only over the completed prefix so
// polling never skips an earlier reply, even after a failed step is recovered.
function page(out,after){
 const first=out.messages.findIndex(m=>m.status!=='done');
 return out.messages.slice(after,Math.min(after+5,first<0?out.messages.length:first));
}
async function run({id,body,nonce,lookup,opt,requestId},{api,valid,need,error,wait,timeout,progress,signal,accept}){
 if(!id&&!nonce&&!body)return inventory(await api(endpoint),opt,valid);
 const read=()=>api(endpoint+'/'+id);
 let row=body?await api(endpoint,body):nonce?await api(endpoint+'/request/'+nonce):await read();
 if(body?.action==='archive'){
  valid(row?.ok===true);accept();
  return {ok:true,id,status:'archived'};
 }
 if(!body&&nonce&&row?.found===false)throw error('NOT_FOUND',ui('暂未找到回执，请核对项目和请求编号，勿重发。','No receipt found. Check the project and request ID. Do not resend.'),lookup);
 let out=receipt(row,opt,valid);
 valid(!id||out.id===id);
 if(body?.action==='start'){
  valid(out.mode===body.mode&&out.budget===body.budget&&out.members.length===body.members.length&&row.topic===body.topic&&
   out.review===body.review&&out.imageMode===body.imageMode&&
   ['withMemory','deliver','requireFull','nativeImage','handoff'].every(k=>!!out[k]===!!body[k])&&
   JSON.stringify((row.inputs||[]).map(f=>f.id))===JSON.stringify(body.fileIds||[])&&
   out.members.every((m,i)=>m.agent===body.members[i].agent&&(!body.members[i].session||
    m.session===body.members[i].session||row.members[i].previousSessions?.includes(body.members[i].session))));
 }else if(body){
  if(body.action==='intervene')valid(Array.isArray(row.notes)&&row.notes.at(-1)===body.note);
  else if(body.action==='recover')valid(out.version>body.version&&
   (!body.budget||out.budget===body.budget||out.status==='done'&&out.budget<body.budget));
  else if(body.action==='recheck')valid(out.version!==undefined);
  else valid(out.status===({pause:'paused',resume:'running',stop:'stopped'})[body.action]);
 }
 id=out.id;
 if(body)accept(id);
 const until=Date.now()+timeout;
 let last;
 const incremental=opt.after!==undefined,after=Number(opt.after);
 if(incremental)need(after<=out.planned,ui('游标超过预计消息数。','Cursor exceeds the planned message count.'),'sessions result '+id);
 if(opt.message)need(Number(opt.message)<=out.planned,ui('没有这条消息，请核对序号。','Message not found. Check its number.'),'sessions result '+id);
 const waiting=()=>out.status==='running'&&(incremental?after<out.planned&&!page(out,after).length:
  !opt.message||!['done','error','stopped'].includes(out.messages[Number(opt.message)-1]?.status));
 while(opt.wait&&waiting()&&Date.now()<until){
  signal?.throwIfAborted();
  const pulse={id,status:out.status,stage:out.stage,calls:out.calls,budget:out.budget,planned:out.planned,
   confirmed:out.confirmed,received:out.received,uncertain:out.uncertain,retryAt:out.retryAt};
  const stamp=JSON.stringify(pulse);
  if(opt.progress&&stamp!==last)progress?.(pulse);
  last=stamp;
  await wait(Math.min(1200,Math.max(0,until-Date.now())),undefined,{signal});
  row=await read();
  valid(row?.id===id&&(out.version===undefined||row.version>=out.version));
  out=receipt(row,opt,valid);
 }
 if(requestId)out.requestId=requestId;
 if(opt.wait&&waiting())out.code='WAIT_TIMEOUT';
 if(['error','stopped','paused'].includes(out.status)&&(!body||['start','recover','recheck'].includes(body.action)))out.code='ATTENTION_REQUIRED';
 const result='sessions result '+id,details=(opt.files?' --files':'')+(opt.receipts?' --receipts':'');
 if(incremental){
  out.messages=page(out,after);
  out.cursor=after+out.messages.length;
  if(out.cursor<out.planned)out.next=result+' --after '+out.cursor+details;
 }else if(out.status!=='done'||!opt.full&&!opt.message)out.next=result+(out.status==='done'?' --after 0':'')+details;
 if(opt.message){
  out.message=out.messages[Number(opt.message)-1]??null;
  if(out.status==='running')out.next=result+' --message '+opt.message+details;
  delete out.messages;
 }
 return out;
}
module.exports={handles,help,parse,run,requestKey,modes,controls,agentPattern,runId,sessionId,clientId,fileId};
