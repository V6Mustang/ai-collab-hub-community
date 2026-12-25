'use strict';
const {createHash}=require('node:crypto');
const {validName}=require('./relay-store.cjs');
const {leads}=require('./relay.cjs');

function check(ok,message,en){
 if(!ok)throw Object.assign(Error(message),{public:true,en,statusCode:400})
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const normalized=name=>name.normalize('NFKC').toLowerCase();
const same=(a,b,fields)=>fields.every(k=>a[k]===b[k]);
const sourceFields=['key','agent','taskId','runId'];
const fileFields=['id','name','lead','sha256','size','taskId','runId'];
const transferFields=[...fileFields,'key','from','to'];
const member=(flow,a)=>leads.includes(a)&&flow.agents.includes(a);
function enabled(flow){
 check(flow.handoff===true&&Array.isArray(flow.agents)&&member(flow,flow.lead),
  '本轮未授权自主交件。','This workflow does not allow autonomous file handoffs.')
}
function source(flow,row){
 const step=flow.steps.find(s=>s.key===row.key);
 check(step&&same(step,row,sourceFields)&&step.status==='done'&&member(flow,step.agent)&&
  (['work','lookup','receive'].includes(step.kind)||step.kind==='plan'&&step.agent===flow.lead)&&
  /^t-[a-f0-9]{16}$/.test(step.taskId)&&/^r-[a-f0-9]{16}$/.test(step.runId),
  '交件来源与本轮已完成的步骤不符。','The file sender must match a completed step in this workflow.');
 return step
}
function format(ok){
 check(ok,'交件格式无效。请在回复末尾独立写 [SEND:成员] 文件名，或用 [FILE:成员] 文件名、正文及 [/FILE] 分行交件。',
  'Invalid handoff. End the reply with [SEND:member] filename or [FILE:member] filename, body and [/FILE] on separate lines.')
}
function inline(name,text){
 check(/\.(txt|md|json)$/i.test(name)&&typeof text==='string'&&text.trim()&&text.isWellFormed()&&
  !/[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(text)&&Buffer.byteLength(text)<=12288,
  '内嵌交件仅支持非空 TXT、MD、JSON，每份最多 12 KiB。','Inline files must be non-empty TXT, MD or JSON, up to 12 KiB each.');
 if(/\.json$/i.test(name)){
  try{JSON.parse(text)}catch{check(false,'交件的 JSON 格式无效。','Invalid JSON file.')}
 }
 return Buffer.from(text)
}
// Only the lead's explicit top-level array can create files, never a brief or
// a copied command in the goal. The ordinary recipient and provenance checks
// still run in collectFiles before any bytes become visible.
function planDelivery(text){
 const valid=ok=>check(ok,'计划交件格式无效。files 最多 3 项，每项只填 to、name、content，不可嵌入控制指令。',
  'Invalid plan files. Use up to three entries with to, name and content only, without nested commands.');
 valid(typeof text==='string'&&text.isWellFormed()&&text.length<=16000);
 let plan;
 try{plan=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1))}catch{valid(false)}
 valid(plan&&typeof plan==='object'&&!Array.isArray(plan));
 if(!Object.hasOwn(plan,'files'))return '';
 valid(Array.isArray(plan.files)&&plan.files.length<=3);
 const commands=/\[\s*\/?\s*(?:FILE|SEND|ASK|SEARCH)\b/i;
 return plan.files.map(item=>{
  valid(item&&typeof item==='object'&&Object.keys(item).length===3&&leads.includes(item.to)&&
   validName(item.name)&&typeof item.content==='string'&&!commands.test(item.content.normalize('NFKC'))&&!commands.test(item.name.normalize('NFKC')));
  const body=item.content.replace(/\r\n/g,'\n');
  inline(item.name,body);
  return '[FILE:'+item.to+'] '+item.name+'\n'+body+'\n[/FILE]'
 }).join('\n')
}
// Only a terminal block of commands in the sender's receipt is actionable.
// Peer material and URLs are never scanned for file instructions.
const marker=/^[ \t]*\[\/?(?:FILE|SEND)\b(?!\]\()/i;
function parse(flow,step){
 const lines=step.text.split(/\r?\n/);
 const start=lines.findIndex(line=>marker.test(line));
 if(start<0)return {text:step.text,commands:[]};
 const commands=[],targets=new Set();
 let fence='';
 for(const line of lines.slice(0,start)){
  const m=/^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
  if(!m)continue;
  if(!fence)fence=m[1];
  else if(m[1].startsWith(fence)&&!m[2].trim())fence=''
 }
 format(!fence);
 for(let i=start;i<lines.length;){
  if(!lines[i].trim()){i++;continue}
  const m=/^\[(SEND|FILE):([a-z]+)\][ \t]+(.+?)\s*$/.exec(lines[i++]);
  format(m);
  const [,type,to,name]=m;
  check(member(flow,to)&&to!==step.agent,'只能向本轮选中的其他成员交件。','Choose another member of this workflow as the recipient.');
  check(validName(name),'交件仅接受受支持的普通文件名，不能指定路径。','Use a supported base filename without a path.');
  const key=normalized(name),target=to+'/'+key;
  check(commands.length<3&&!targets.has(target),'每次回复最多 3 条交件，不能重复交给同一人。','Use at most three handoffs per reply. Do not send the same file twice to one recipient.');
  targets.add(target);
  let bytes;
  if(type==='FILE'){
   const body=i;
   while(i<lines.length&&!marker.test(lines[i]))i++;
   format(lines[i]?.trim()==='[/FILE]');
   bytes=inline(name,lines.slice(body,i++).join('\n'))
  }
  commands.push({key,name,to,bytes})
 }
 return {text:lines.slice(0,start).join('\n').trimEnd(),commands}
}
function storageError(e){
 if(e.public&&e.en||e.name==='AbortError')throw e;
 check(false,'工作区原件读取或写入失败，请核对交件和本机空间。','Could not read or write handoff files. Check the originals and local storage.')
}
// Reuse already committed bytes if the process stopped before recording a
// transfer. Provenance comes only from the current completed queue job.
const active=new WeakMap();
async function collectFiles({relay,flow,step,signal}){
 enabled(flow);
 const receipt=source(flow,step);
 check(step.status==='done'&&step.kind===receipt.kind&&step.text===receipt.text&&typeof step.text==='string'&&step.text.length<=65536,
  '交件内容与已完成回执不符。','Handoff content does not match the completed receipt.');
 signal?.throwIfAborted();
 const {text,commands}=parse(flow,step.kind==='plan'?{...step,text:planDelivery(step.text)}:step);
 if(!commands.length)return {text,transfers:[]};
 if(!active.has(relay))active.set(relay,new Set());
 const lock=active.get(relay),token=step.taskId+'/'+step.runId;
 check(!lock.has(token),'本轮交件正在处理。','This receipt is already being processed.');
 lock.add(token);
 try{
  const {lead}=flow,{key,taskId,runId,agent:from}=step;
  const own=relay.state().items.filter(f=>f.owner===from&&f.lead===lead&&f.taskId===taskId&&f.runId===runId);
  const files=new Map();
  // Validate every recipient, reference, name and body before writing any.
  for(const cmd of commands){
   const {name,bytes}=cmd;
   const available=own.filter(f=>normalized(f.name)===cmd.key);
   check(available.length<=1&&(bytes||available.length===1),
    '找不到本轮同名交件或有重名。只能转交本人当前步骤生成的原件。',
    'Missing or ambiguous file. Only unique originals created by this step may be sent.');
   const entry=files.get(cmd.key)??{name,file:available[0],bytes};
   check(entry.name===name&&(!entry.file||entry.file.name===name)&&(!bytes||
    ((!entry.file||entry.file.sha256===digest(bytes))&&(!entry.bytes||entry.bytes.equals(bytes)))),
    '同名交件的文件名或内容有冲突。','Conflicting handoff name or content.');
   files.set(cmd.key,entry)
  }
  check(own.length+[...files.values()].filter(e=>!e.file).length<=6,'同一步骤的原件总数不能超过 6 份。','A step can create at most six originals.');
  for(const entry of files.values()){
   signal?.throwIfAborted();
   entry.file??=await relay.publishText({lead,agent:from,taskId,runId,name:entry.name,bytes:entry.bytes,signal})
  }
  signal?.throwIfAborted();
  const transfers=commands.map(cmd=>{
   const {id,name,size,sha256}=files.get(cmd.key).file;
   return {id,from,to:cmd.to,name,size,sha256,taskId,runId,lead,key}
  });
  return {text,transfers}
 }catch(e){storageError(e)}finally{lock.delete(token)}
}
// Called immediately before queue.create. Metadata and authorization are
// checked here. relay.prepare then hashes every byte before driver dispatch.
function inputIds({relay,flow,agent,transfers}){
 enabled(flow);
 check(member(flow,agent)&&Array.isArray(transfers)&&transfers.length<=6&&new Set(transfers.map(t=>t?.id)).size===transfers.length,
  '每次交接最多接收 6 份不同的原件。','A step can receive at most six distinct originals.');
 for(const t of transfers){
  check(t&&t.lead===flow.lead&&t.to===agent&&t.from!==agent&&flow.transfers?.some(a=>same(a,t,transferFields)),
   '收件人与本轮交件记录不符。','The recipient or transfer record does not match this workflow.');
  source(flow,{...t,agent:t.from})
 }
 const ids=transfers.map(t=>t.id);
 try{
  const rows=relay.resolve(ids);
  check(rows.length===ids.length&&rows.every((f,i)=>f.owner===transfers[i].from&&same(f,transfers[i],fileFields)),
   '交件已变更，未派发。','A handoff file changed. Nothing was sent.');
  return ids
 }catch(e){storageError(e)}
}
module.exports={collectFiles,inputIds,planDelivery};
