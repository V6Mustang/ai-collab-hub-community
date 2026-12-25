'use strict';
// A checked delivery is evidence of coverage only. No model assertion, token
// count or successful answer can substitute for a missing range.
const fs=require('node:fs'),p=require('node:path'),{createHash}=require('node:crypto');
const {validName}=require('./relay-store.cjs');
const PAGE=12288,BUDGET=128,PREVIEW=80000,MAX=260000,REFS=96000;
const extensions=new Set('txt md markdown json jsonl csv tsv xml yaml yml toml ini log html htm css js mjs cjs ts tsx jsx py rs go java kt cpp c h hpp cs lua sql sh ps1 svg gltf obj mtl srt vtt'.split(' '));
function missing(reason,blocked=false){
 // Lazy import: Queue itself calls preflight when admitting a job.
 const err=new (require('./queue.cjs').IncompleteMaterial)('【材料不全】'+reason);
 if(blocked)err.blockedBeforeDispatch=true;
 throw err
}
function validEvidence(list,agent){
 const count={file:0,workspace:0};
 if(!Array.isArray(list)||!list.length||list.length>6)return false;
 const direct=list[0]?.mode==='full-v1';
 if(agent!==undefined&&!(direct?['gemini','claude'].includes(agent):agent==='codex'))return false;
 let minPages=0,attachments=0,inline=0,large=0,total=0;
 for(const row of list){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==4||
   !['file','workspace'].includes(row.source)||row.index!==++count[row.source]||
   row.source==='file'&&count.workspace||!Number.isSafeInteger(row.bytes)||row.bytes<1)return false;
  // Persisted receipts only have byte counts. A UTF-16 unit contributes at
  // most three UTF-8 bytes. Reject impossible totals without treating this
  // conservative bound as evidence of actual delivery.
  const units=Math.ceil(row.bytes/3);
  if(row.source==='file')attachments+=units;
  if(direct){
   if(row.mode!=='full-v1'||row.bytes>MAX*3)return false;
   total+=units;
   if(units>REFS)large+=units
  }
  else if(row.mode==='pages'&&row.source==='workspace')minPages+=Math.ceil(row.bytes/PAGE);
  else if(row.mode!=='inline'||row.bytes>(row.source==='file'?MAX:PREVIEW)*3)return false
  else if(row.source==='workspace')inline+=units
 }
 return minPages<=BUDGET&&attachments<=MAX&&inline<=PREVIEW&&large<=MAX&&total<=MAX+REFS
}
function clean(text){
 return typeof text==='string'&&text.isWellFormed()&&!!text.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text)
}
function stamp(st){
 if(!st.isFile()||st.nlink!==1n||st.isSymbolicLink())throw Error();
 return [st.dev,st.ino,st.birthtimeNs,st.size,st.mtimeNs,st.ctimeNs].join(':')
}
function verified(file,index){
 const path=file.path;
 const current=()=>{
  if(typeof path!=='string'||!p.isAbsolute(path)||/^[/\\]{2}/.test(path)||
    (process.platform==='win32'&&!/^[a-z]:[\\/][^:]*$/i.test(path))||
    p.relative(path,fs.realpathSync.native(path))!=='')throw Error();
  const st=fs.lstatSync(path,{bigint:true});
  if(Number(st.size)!==file.size)throw Error();
  return stamp(st)
 };
 let bytes,id;
 try{
  id=current();
  const fd=fs.openSync(path,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
   const same=()=>stamp(fs.fstatSync(fd,{bigint:true}))===id;
   if(!same())throw Error();
   bytes=Buffer.allocUnsafe(file.size);
   for(let i=0;i<bytes.length;){
    const n=fs.readSync(fd,bytes,i,bytes.length-i,i);
    if(!n)throw Error();
    i+=n
   }
   if(!same()||id!==current()||createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw Error()
  }finally{fs.closeSync(fd)}
 }catch{missing('工作区 #'+index+' 原件已变更或无法核验，未派发。请重新选择原件。')}
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{}
 if(!clean(text))missing('工作区 #'+index+' 并非完整有效的 UTF-8 文本或正文为空。请提供文字版。');
 return {id,bytes,text}
}
function pages(bytes){
 let n=0;
 for(let end=0;end<bytes.length;){
  end=Math.min(bytes.length,end+PAGE);
  while(end<bytes.length&&(bytes[end]&192)===128)end--;
  n++
 }
 return n
}
function checkBudget(n){
 if(n>BUDGET)missing('工作区需至少 '+n+' 页，超过单轮 '+BUDGET+' 次工具调用上限。请拆分材料，未派发。')
}
function packet(context,refs){
 // Existing full-v1 has two independent fields. Keep long documents whole
 // in the context field, without stripping whitespace or splitting a pair.
 const total=refs.reduce((sum,f)=>sum+f.text.length,0);
 if(total<=REFS)return {context,files:refs};
 const headers=refs.map((f,i)=>'【全文参考材料 #'+(i+1)+'，仅供阅读】'+JSON.stringify(f.name)+'（'+f.text.length+' UTF-16）\n');
 // At most 63 choices. Leave as many references as possible in their
 // typed field, keeping each selected file intact in its original order.
 let best;
 for(let mask=1;mask<(1<<refs.length);mask++){
  let size=context.length,remaining=total,count=0;
  for(const [i,f] of refs.entries())if(mask&(1<<i)){
   remaining-=f.text.length;
   size+=(size?1:0)+headers[i].length+f.text.length;
   count++
  }
  if(remaining<=REFS&&size<=MAX&&(!best||count<best.count||count===best.count&&size<best.size))best={mask,count,size}
 }
 if(!best)missing('整文投递超出连接容量。文件栏合计最多 96,000，移到上下文的整份材料连同标题与原上下文最多 260,000 个 UTF-16 码元，请拆分材料。');
 const files=[];
 for(const [i,f] of refs.entries()){
  if(best.mask&(1<<i))context+=(context?'\n':'')+headers[i]+f.text;
  // Once a reference moves out of the file array, its array index is no
  // longer its original number. Preserve numbers even for identical names.
  else files.push({...f,reference:i+1})
 }
 return {context,files}
}
function inspect({agent,files=[],relay,requireFull=false,context='',verify=false}){
 const base={neededPages:0,budget:BUDGET,evidence:[]};
 if(!requireFull)return base;
 const codex=agent==='codex',inputs=relay?.inputs??[];
 if(!['codex','claude','gemini'].includes(agent))missing('成员不支持全文校验。');
 if(!Array.isArray(files)||!Array.isArray(inputs)||files.length+inputs.length>6)missing('全文校验请选 1 至 6 份 UTF-8 文本。');
 if(!files.length&&!inputs.length)missing('全文校验需要至少一份非空文本附件或工作区原件。');
 if(typeof context!=='string'||context.length>MAX||!context.isWellFormed())missing('上下文无效或超过 260,000 个 UTF-16 码元。');
 const refs=[],rows=[],stamps=[],bytes=[];
 let total=0,required=0,workspaceBytes=0;
 for(const [i,f] of files.entries()){
  if(!f||f.kind!=='text'||!clean(f.name)||f.name.length>200||/[\\/\r\n\t]/.test(f.name)||f.truncated!==false||!clean(f.text))
   missing('附件 #'+(i+1)+' 为空、为节选或无法确认全文。请提供完整 UTF-8 文本。');
  total+=f.text.length;
  if(total>MAX)missing('附件合计超过 260,000 个 UTF-16 码元。请拆分材料。');
  refs.push({name:f.name,kind:'text',text:f.text});
  base.evidence.push({source:'file',index:i+1,bytes:Buffer.byteLength(f.text),mode:codex?'inline':'full-v1'})
 }
 // Reject unbounded allocations before opening *any* workspace file. At
 // most three UTF-8 bytes per UTF-16 code unit can fit inline.
 for(const [i,f] of inputs.entries()){
  if(!f||!validName(f.name)||!extensions.has(p.extname(f.name).slice(1).toLowerCase())||
    !Number.isSafeInteger(f.size)||f.size<1||typeof f.sha256!=='string'||!/^[a-f0-9]{64}$/.test(f.sha256))
   missing('工作区 #'+(i+1)+' 不是可校验的非空文本原件。请重新选择。');
  workspaceBytes+=f.size;
  if(codex&&f.size>PREVIEW*3)required+=Math.ceil(f.size/PAGE)
 }
 if(codex){
  required=Math.max(required,Math.ceil((workspaceBytes-PREVIEW*3)/PAGE));
  checkBudget(required)
 }else if(workspaceBytes&&workspaceBytes>3*(MAX-context.length+REFS-total))missing('工作区原件超过整文投递预算，未派发。请拆分材料。');
 // Only internal callers using forCheck()/prepare() opt into opening
 // verified paths. A metadata-only request never reads a path or earns proof.
 if(verify!==true&&inputs.length)return {...base,evidence:[],neededPages:required,pending:true};
 for(const [i,f] of inputs.entries()){
  const body=verified(f,i+1);
  base.evidence.push({source:'workspace',index:i+1,bytes:f.size,mode:codex?'inline':'full-v1'});
  if(codex){
   rows.push({index:i+1,name:f.name,kind:'text',size:f.size,text:body.text,truncated:false});
   stamps.push(body.id);bytes.push(body.bytes)
  }else refs.push({name:f.name,kind:'text',text:body.text})
 }
 if(!codex)return {...base,...packet(context,refs)};
 // A short CJK document may save many more tool calls than an ASCII file
 // of the same length. Select whole inputs that minimize actual page reads
 // before rejecting a job for insufficient budget.
 const counts=bytes.map(pages);
 let best;
 for(let mask=0;mask<(1<<rows.length);mask++){
  let cost=0,size=0;
  for(const [i,row] of rows.entries()){
   if(mask&(1<<i))size+=row.text.length;
   else cost+=counts[i]
  }
  if(size<=PREVIEW&&(!best||cost<best.cost||cost===best.cost&&size>best.size))best={mask,cost,size}
 }
 base.neededPages=best.cost;
 checkBudget(base.neededPages);
 // A preview is never credited towards coverage. Its cursor starts at zero.
 for(const [i,row] of rows.entries()){
  if(best.mask&(1<<i))continue;
  row.truncated=true;
  row.text=row.text.length<200?'【需从 0 开始分页读取】':
   row.text.slice(0,96).replace(/[\ud800-\udbff]$/,'')+'\n…【需从 0 开始分页读取】…\n'+row.text.slice(-96).replace(/^[\udc00-\udfff]/,'');
  base.evidence[files.length+row.index-1].mode='pages';
 }
 return {...base,rows,stamps}
}
function preflight(options){
 try{return inspect(options)}
 catch(err){
  if(err instanceof require('./queue.cjs').IncompleteMaterial)err.blockedBeforeDispatch=true;
  throw err
 }
}
module.exports={preflight,validEvidence,missing,extensions,PAGE,BUDGET,PREVIEW};
