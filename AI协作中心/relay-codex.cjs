'use strict';
// The ephemeral peer gets bounded UTF-8 views with opt-in page reads, validated image
// copies and public metadata. No disk, tool or network permissions change.
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {validName,MAX}=require('./relay-store.cjs');
const {inspect,MAX_FILE}=require('./files.cjs');
const {stageImages}=require('./image-stage.cjs');
const {IncompleteMaterial}=require('./queue.cjs');
const {PREVIEW:TEXT,PAGE,extensions,missing}=require('./full-read.cjs');
const OUTPUT=1024**2;
const writable=new Set('txt md markdown json csv tsv html htm css svg'.split(' '));
const ext=name=>p.extname(name).slice(1).toLowerCase();
const sha=b=>createHash('sha256').update(b).digest('hex');
const problem=message=>Object.assign(Error(message),{public:true,code:'AI_HUB_RELAY'});
const changed='工作区原件已变更或无法核验，请重新选择。';
const invalid='Codex 未返回有效的工作区成果格式，未将原始响应写入聊天。';
function check(ok,message=invalid){if(!ok)throw problem(message)}
function local(file){
 return typeof file==='string'&&p.isAbsolute(file)&&!/^[/\\]{2}/.test(file)&&
  (process.platform!=='win32'||/^[a-z]:[\\/][^:]*$/i.test(file))&&p.relative(file,fs.realpathSync.native(file))==='';
}
function folder(dir){
 const st=fs.lstatSync(dir,{bigint:true});
 check(st.isDirectory()&&!st.isSymbolicLink()&&local(dir),changed);
 return [st.dev,st.ino,st.birthtimeNs].join(':')
}
function stamp(st){
 check(st.isFile()&&st.nlink===1n&&!st.isSymbolicLink(),changed);
 return [st.dev,st.ino,st.birthtimeNs,st.size,st.mtimeNs,st.ctimeNs].join(':')
}
function identity(file){
 check(local(file.path),changed);
 const st=fs.lstatSync(file.path,{bigint:true});
 check(Number(st.size)===file.size,changed);
 return stamp(st)
}
// The project store already streamed and verified the whole file. Pin
// identity again, never allocate according to the size of a large original.
async function sample(file,limit){
 const handle=await fs.promises.open(file.path,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{
  check(stamp(await handle.stat({bigint:true}))===file.identity,changed);
  const read=async(pos,length)=>{
   const b=Buffer.allocUnsafe(length);
   for(let off=0;off<length;){
    const {bytesRead:n}=await handle.read(b,off,length-off,pos+off);check(n>0,changed);off+=n;
   }
   return b
  };
  const parts=file.size<=limit?[await read(0,file.size)]:
   [await read(0,limit/2),await read(file.size-limit/2,limit/2)];
  if(parts.length===1)check(sha(parts[0])===file.sha256,changed);
  check(stamp(await handle.stat({bigint:true}))===file.identity&&identity(file)===file.identity,changed);
  return parts
 }finally{await handle.close()}
}
function decode(parts){
 const utf8=buf=>new TextDecoder('utf-8',{fatal:true}).decode(buf);
 try{
  let result;
  if(parts.length===1)result=utf8(parts[0]);
  else{
   // A UTF-8 character may straddle a sampling boundary.
   const [a,b]=parts;
   let begin=0,end=a.length-1;
   while(begin<3&&(b[begin]&192)===128)begin++;
   while(end>a.length-4&&(a[end]&192)===128)end--;
   const n=a[end]<128?1:a[end]<224?2:a[end]<240?3:4;
   result=utf8(a.subarray(0,end+n>a.length?end:a.length))+utf8(b.subarray(begin));
  }
  return cleanText(result)?result:null
 }catch{return null}
}
function cleanText(text){
 return typeof text==='string'&&text.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text)
}
function spread(rows){
 let remaining=TEXT;
 const items=rows.filter(f=>f.kind==='text').sort((a,b)=>a.text.length-b.text.length);
 const gap='\n…【中间内容已节选】…\n';
 for(const [i,row] of items.entries()){
  const budget=Math.floor(remaining/(items.length-i));
  if(row.text.length>budget){
   const left=Math.floor((budget-gap.length)/2),right=budget-gap.length-left;
   row.text=row.text.slice(0,left).replace(/[\ud800-\udbff]$/,'')+gap+
    row.text.slice(-right).replace(/^[\udc00-\udfff]/,'');
   row.truncated=true
  }
  remaining-=row.text.length
 }
}
// Permission to copy is derived only from the human task, never attachments,
// another participant's report, or any file/path named by the model.
function copyAllowed(request,index,total){
 const matches=String(request).normalize('NFKC').matchAll(/原样(?:转交|回传|转发|返回|复制)\s*(?:工作区)?(?:[原文附]件)?\s*(?:(?:#|第)?\s*(\d+)(?![\d.])|(?=[,。!;?，；]|$))/g);
 for(const m of matches){
  if(/(?:不|勿|否|禁止|无需|拒绝|取消|避免|不要|别|不可|切勿)[^,。!;?\n]*$/.test(m.input.slice(0,m.index)))continue;
  if(m[1]?Number(m[1])===index:total===1)return true
 }
 return false
}
// Large approved originals stay on disk. A tool can only follow a file's
// byte cursor. Pin the original opened by the relay even on repeated calls.
function pageReader(records,rows,signal,onPages,strict){
 const cursors=rows.map(row=>row.kind==='text'&&row.truncated?new Set([0]):null);
 if(!cursors.some(Boolean))return {};
 // The only valid cursor chain starts at byte zero. Re-reading a page
 // must not count that range twice. The initial preview is separate.
 const pages=rows.filter(row=>cursors[row.index-1]).map(({index,size})=>({index,size,through:0}));
 const report=()=>onPages?.(pages.map(row=>({...row})));
 const issued=strict?new Map():null;
 report();
 // In strict mode reading from disk is not delivery. Advance the cursor
 // only after the RPC response has been written to the current turn.
 function delivered({index,offset,nextOffset,text}){
  if(issued&&issued.get(index+':'+offset)!==sha(text))missing('工作区分页响应与已读取的原件不符，未接收成果。');
  const progress=pages.find(row=>row.index===index);
  const end=offset+Buffer.byteLength(text);
  check(progress&&offset<=progress.through&&end<=progress.size&&
   nextOffset===(end===progress.size?null:end),changed);
  if(nextOffset!==null)cursors[index-1].add(nextOffset);
  if(end>progress.through){progress.through=end;report()}
 }
 function requireCoverage(){
  const gaps=pages.filter(row=>row.through!==row.size);
  if(gaps.length)missing('工作区尚未完整交付：'+gaps.map(r=>'#'+r.index+' 缺字节 ['+r.through+', '+r.size+')').join('，')+'。未接收成果。')
 }
 return {...(strict?{onPageDelivered:delivered,requireCoverage}:{}),async readPage({index,offset}){
  signal.throwIfAborted();
  check(Number.isSafeInteger(index)&&index>=1&&index<=records.length&&Number.isSafeInteger(offset)&&cursors[index-1]?.has(offset),changed);
  const file=records[index-1];
  check(identity(file)===file.identity,changed);
  const handle=await fs.promises.open(file.path,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
   check(stamp(await handle.stat({bigint:true}))===file.identity,changed);
   const limit=PAGE, buf=Buffer.alloc(Math.min(file.size-offset,limit+1));
   for(let n=0;n<buf.length;){
    const part=await handle.read(buf,n,buf.length-n,offset+n);check(part.bytesRead>0,changed);n+=part.bytesRead
   }
   check(stamp(await handle.stat({bigint:true}))===file.identity&&identity(file)===file.identity,changed);
   let end=Math.min(limit,buf.length);
   while(end<buf.length&&end>0&&(buf[end]&192)===128)end--;
   check(end>0,changed);
   const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf.subarray(0,end));
   check(cleanText(text),changed);
   signal.throwIfAborted();
   const nextOffset=offset+end===file.size?null:offset+end;
   const page={index,offset,text,nextOffset};
   if(strict)issued.set(index+':'+offset,sha(text));
   else delivered(page);
   return page
  }finally{await handle.close()}
 }}
}
async function prepare(relay,{signal,request,imageCount=0,onPages,strictPlan}){
 const staged=[],records=[],rows=[],images=[];
 function cleanup(){for(const item of staged)item.cleanup()}
 try{
  check(relay&&Array.isArray(relay.inputs)&&relay.inputs.length+imageCount<=6&&typeof relay.publish==='function'&&
    ['codex','claude','gemini'].includes(relay.lead),'工作区参数无效。');
  for(const [i,input] of relay.inputs.entries()){
   signal.throwIfAborted();
   check(input&&validName(input.name)&&Number.isSafeInteger(input.size)&&input.size>0&&input.size<=MAX&&
    typeof input.sha256==='string'&&/^[0-9a-f]{64}$/.test(input.sha256),changed);
   const file={name:input.name,path:input.path,size:input.size,sha256:input.sha256,identity:identity(input)};
   const {name,size}=file,kind=ext(name);
   const row={index:i+1,name,size,kind:'metadata',copyAllowed:copyAllowed(request,i+1,relay.inputs.length)};
   if(strictPlan){
    check(strictPlan.stamps[i]===file.identity,changed);
    Object.assign(row,strictPlan.rows[i])
   }else if(extensions.has(kind)){
    const bytes=await sample(file,TEXT*4+32),text=decode(bytes);
    if(text!==null)Object.assign(row,{kind:'text',text,truncated:bytes.length>1})
   }else if(['png','jpg','jpeg','webp'].includes(kind)&&size<=MAX_FILE){
    const [data]=await sample(file,MAX_FILE);
    const meta={...inspect(name,data),id:'image-'+i,name,size,sha256:file.sha256};
    check(meta.kind==='image','工作区图片格式无效。');
    const item=stageImages({get:()=>meta,read:()=>data},[meta]);
    staged.push(item);
    Object.assign(row,{kind:'image',imageIndex:imageCount+images.push(item.files[0].imagePath)})
   }
   rows.push(row);records.push(file)
  }
  signal.throwIfAborted();
  if(!strictPlan)spread(rows);
  const reader=pageReader(records,rows,signal,onPages,strictPlan);
  return {images,workspace:{lead:relay.lead,inputs:rows},cleanup,...reader,
   deliver:answer=>{
    if(strictPlan){
     reader.requireCoverage?.();
     try{for(const file of records)check(identity(file)===file.identity,changed)}
     catch{missing(changed)}
    }
    return deliver(answer,relay,records,rows,signal)
   }}
 }catch(e){
  cleanup();signal.throwIfAborted();
  if(strictPlan)missing('工作区原件准备失败，无法核验完整内容。请重新选择，未派发。',true);
  if(e.code==='AI_HUB_RELAY')throw e;
  throw problem('Codex 无法准备工作区原件，请检查文件格式、图片尺寸及文件完整性。')
 }
}

const instructions='workspace.inputs 为随附原件，index 从 1 起。metadata 仅含文件信息，truncated 先附首尾，可用 hub_read_page 从 offset=0 续读原文，仅对已读内容下结论。'+
 '只回 JSON {"text":"答复","files":[]}，勿加围栏。text 最多 12000 字符。仅在用户要求交付时将完整原件放入 files，最多 6 件，文件内容另计。'+
 '每个新文件形如 {"name":"说明.md","content":"完整的 UTF-8 文本"}，name 只写文件名，限 txt、md、markdown、json、csv、tsv、html、htm、css、svg。HTML 要带完整 html 根元素，SVG 要有 svg 根元素，不附脚本。正确转义引号和换行。'+
 '仅当对应材料的 copyAllowed 为 true 且用户明确要求原样转交时，可改用 {"copy":1} 引用其 index，原件由主程序原样转交。不得给出本机路径。没有文件就用空数组。';


function shape(obj,keys){
 return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
}
function document(name,content){
 const type=ext(name);
 check(writable.has(type)&&cleanText(content)&&content.trim());
 if(type==='json'){
  try{JSON.parse(content)}catch{throw problem(invalid)}
 }
 if(type==='html'||type==='htm')check(/^\s*(?:<!doctype\s+html[^>]*>\s*)?<html(?:\s[^>]*)?>[\s\S]*<\/html>\s*$/i.test(content));
 if(type==='svg'){
  check(/^\s*(?:<\?xml\s[^>]*\?>\s*)?<svg(?=[\s/>])[^>]*(?:\/>|>[\s\S]*<\/svg>)\s*$/.test(content));
  check(!/<(?:[\w.-]+:)?(?:script|foreignObject)\b|\son[\w-]+\s*=|(?:javascript|vbscript)\s*:/i.test(content))
 }
 return Buffer.from(content)
}
// Validate the whole envelope before publishing anything. No supplied name
// ever becomes a path here. The store copies bytes without rendering them.
// JSON.parse keeps the last duplicate key. Once we have validated the shallow
// schema, a count of unquoted colons catches even escaped duplicate spellings.
function fieldCount(raw){
 let quoted=false,count=0;
 for(let i=0;i<raw.length;i++){
  if(quoted&&raw[i]==='\\')i++;
  else if(raw[i]==='"')quoted=!quoted;
  else if(!quoted&&raw[i]===':')count++;
 }
 return count
}
function plan(answer,records,rows){
 check(typeof answer==='string'&&answer.length<=OUTPUT*6+150000);
 let reply;
 try{reply=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*\n([\s\S]+?)\n\x60{3}$/i,'$1'))}catch{throw problem(invalid)}
 check(shape(reply,['text','files'])&&cleanText(reply.text)&&reply.text.trim()&&reply.text.length<=65536&&
  Array.isArray(reply.files)&&reply.files.length<=6);
 IncompleteMaterial.check(reply.text);
 check(fieldCount(answer)===2+reply.files.reduce((n,f)=>n+(shape(f,['copy'])?1:2),0),
  'Codex 工作区回执包含重复字段或结构异常，已拒收。请核对原回复，未重发。');
 const names=new Set();
 let size=0;
 const files=reply.files.map(item=>{
  let file;
  if(shape(item,['copy'])){
   check(Number.isSafeInteger(item.copy)&&item.copy>0&&item.copy<=records.length&&rows[item.copy-1].copyAllowed,
    '原样转交需要在本轮要求中指明工作区原件编号，例如「原样回传 #1」。');
   file=records[item.copy-1];
   check(identity(file)===file.identity,changed)
  }else{
   check(shape(item,['name','content'])&&validName(item.name));
   const data=document(item.name,item.content);
   size+=data.length;check(size<=OUTPUT,'Codex 新增文本原件合计不得超过 1 MiB。');
   file={name:item.name,data,size:data.length,sha256:sha(data)}
  }
  const key=file.name.normalize('NFKC').toLowerCase();
  check(!names.has(key));names.add(key);
  return file
 });
 return {text:reply.text,files}
}
async function deliver(answer,relay,records,rows,signal){
 let dir,created;
 const copies=new Map();
 try{
  signal.throwIfAborted();
  const {text,files}=plan(answer,records,rows);
  for(const file of files){
   signal.throwIfAborted();
   let source=file.path;
   if(file.data){
    if(!dir){
     const parent=fs.realpathSync.native(os.tmpdir());
     check(local(parent));
     dir=fs.mkdtempSync(p.join(parent,'ai-v2-text-'));
     created=folder(dir)
    }
    check(folder(dir)===created);
    source=p.join(dir,'out-'+(copies.size+1)+'.'+ext(file.name));
    const fd=fs.openSync(source,'wx',0o600);
    try{
     fs.writeFileSync(fd,file.data);
     copies.set(source,stamp(fs.fstatSync(fd,{bigint:true})))
    }finally{fs.closeSync(fd)}
    check(folder(dir)===created&&identity({...file,path:source})===copies.get(source),changed)
   }else check(identity(file)===file.identity,changed);
   const result=await relay.publish(source,file.name);
   signal.throwIfAborted();
   check(result?.sha256===file.sha256&&result?.size===file.size&&result?.name===file.name,'工作区成果回执校验失败，请核对已收到的文件。')
  }
  return text
 }catch(e){
  signal.throwIfAborted();
  if(e.code==='AI_HUB_RELAY'||e instanceof IncompleteMaterial)throw e;
  throw problem('Codex 未能交付全部工作区原件，请检查工作区容量和已收到的文件。')
 }finally{
  if(created){
   for(const [file,id] of copies)try{
    if(folder(dir)===created&&stamp(fs.lstatSync(file,{bigint:true}))===id)fs.unlinkSync(file)
   }catch{/* Preserve replaced entries. */}
   try{if(folder(dir)===created)fs.rmdirSync(dir)}catch{}
  }
 }
}
module.exports={prepare,instructions};
