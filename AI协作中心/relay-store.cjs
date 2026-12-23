'use strict';
// Opaque local files. Only validated final names appear inside generated folders.
// A single local hub owns a project store. Uploads become visible in one rename.
const fs=require('node:fs'),p=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const PngUpload=require('./png-upload.js');
const MAX=8*1024**3, CHUNK=4*1024**2;
const extensions=Object.freeze((
 'txt md markdown json jsonl csv tsv xml yaml yml toml ini log html htm css js mjs cjs ts tsx jsx py rs go java kt cpp c h hpp cs lua sql sh ps1 '+
 'pdf doc docx ppt pptx xls xlsx odt ods odp rtf zip 7z tar gz tgz rar bz2 xz '+
 'fbx glb gltf obj mtl blend stl dae abc usd usda usdc usdz ply 3ds step stp dxf dwg ifc skp uasset umap '+
 'png jpg jpeg webp bmp gif tif tiff avif heic tga exr hdr svg psd psb ai eps '+
 'mp4 mov webm avi mkv mpg m4v mp3 ogg wav flac m4a aac opus srt vtt bin dat npy npz parquet'
).split(' '));
const idPattern=/^w-[a-f0-9]{16}$/;
const digestOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const newHash=()=>createHash('sha256');
const random=()=>randomBytes(8).toString('hex');
const unsafe='工作区文件路径异常，请使用普通本机目录和文件。';
const changed='工作区文件已变更，校验失败，请重新选择原件。';
const missing='工作区文件不存在或已移除。';
const busy='正在处理这个文件，请稍后再试。';
const noFollow=fs.constants.O_NOFOLLOW||0;
const statOptions={bigint:true,throwIfNoEntry:false};
const stat=file=>fs.lstatSync(file,statOptions);
class RelayError extends Error{
 constructor(message,statusCode=400){
  super(message);this.public=true;this.statusCode=this.status=statusCode;
 }
}
function check(ok,message,statusCode){if(!ok)throw new RelayError(message,statusCode)}
function report(e){
 if(e instanceof RelayError)throw e;
 if(['ENOSPC','EDQUOT'].includes(e.code))throw new RelayError('工作区磁盘空间不足。',507);
 throw new RelayError('工作区读写失败，请检查本机目录、磁盘空间与文件权限。',500);
}
function guard(fn){
 try{const value=fn();return value instanceof Promise?value.catch(report):value}
 catch(e){report(e)}
}
function validName(name){
 if(typeof name!=='string'||!name.isWellFormed()||name.length>180||Buffer.byteLength(name)>255)return false;
 const simple=name.normalize('NFKC');
 return simple===simple.trim()&&!/^[.]|[.]$|[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>:"/\\|?*]/u.test(simple)&&
  !/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9]|lpt[0-9])\s*(?:\.|$)/i.test(simple)&&
  extensions.includes(p.extname(name).slice(1).toLowerCase());
}
function details(input){
 check(input&&typeof input==='object'&&!Array.isArray(input),'工作区文件信息无效。');
 const {name,size,owner='user',taskId,runId,sha256}=input;
 check(validName(name),'文件名或扩展名无效。请使用受支持的普通文件名。');
 check(Number.isSafeInteger(size)&&size>0&&size<=MAX,'单个文件必须大于 0 字节且不超过 8 GiB。',413);
 check(['user','codex','claude','gemini'].includes(owner)&&
  (taskId==null||typeof taskId==='string'&&/^t-[a-f0-9]{16}$/.test(taskId))&&
  (runId==null||typeof runId==='string'&&/^r-[a-f0-9]{16}$/.test(runId)),'文件来源或任务编号无效。');
 check(sha256==null||digestOK(sha256),'SHA-256 校验值无效。');
 return {name,size,owner,...(taskId?{taskId}:{}),...(runId?{runId}:{}),...(sha256?{sha256}:{})}
}
function local(path){
 check(typeof path==='string'&&p.isAbsolute(path)&&!path.includes('\0')&&
  (process.platform!=='win32'||/^[a-z]:[\\/][^:]*$/i.test(path)),unsafe);
 return p.resolve(path);
}
function dir(path){
 const st=stat(path);
 check(st?.isDirectory()&&!st.isSymbolicLink()&&p.relative(path,fs.realpathSync.native(path))==='',unsafe);
 return st;
}
function regular(path,max=MAX){
 const st=stat(path);
 check(st?.isFile()&&!st.isSymbolicLink()&&st.nlink===1n&&p.relative(path,fs.realpathSync.native(path))==='',unsafe);
 check(st.size<=BigInt(max),'文件超过允许大小。',413);
 return st;
}
const identity=s=>[s.dev,s.ino,s.birthtimeNs].join('/');
const seal=s=>[identity(s),s.size,s.mtimeNs].join('/');
function match(fd,expected){
 const s=fs.fstatSync(fd,{bigint:true});
 check(s.isFile()&&s.nlink===1n&&seal(s)===seal(expected),changed,409);
}
function readJSON(file){
 const initial=regular(file,4096);
 const fd=fs.openSync(file,fs.constants.O_RDONLY|noFollow);
 try{
  match(fd,initial);
  const buf=Buffer.alloc(Number(initial.size));
  check(fs.readSync(fd,buf)===buf.length,changed);
  match(fd,initial);
  return JSON.parse(buf.toString('utf8'));
 }finally{fs.closeSync(fd)}
}
function save(folder,record){
 const tmp=p.join(folder,'.write-'+random());
 fs.writeFileSync(tmp,JSON.stringify(record)+'\n',{flag:'wx',mode:0o600,flush:true});
 fs.renameSync(tmp,p.join(folder,'.relay'));
}
// Read at most one chunk at a time, pinning identity across all awaits.
async function consume(file,before,onBytes,size=Number(before.size)){
 const fd=await fs.promises.open(file,fs.constants.O_RDONLY|noFollow);
 try{
  match(fd.fd,before);
  const buf=Buffer.allocUnsafe(Math.min(CHUNK,size));
  for(let pos=0;pos<size;){
   const {bytesRead:n}=await fd.read(buf,0,Math.min(buf.length,size-pos),pos);
   check(n>0,changed);
   await onBytes(buf.subarray(0,n),pos);
   pos+=n;
  }
  match(fd.fd,before);
  check(seal(regular(file))===seal(before),changed,409);
 }finally{await fd.close()}
}
async function checksum(file,st,size){
 const ctx=newHash();
 await consume(file,st,b=>ctx.update(b),size);
 return ctx;
}

const locks=new Set();
let seq=0;
class RelayStore{
 #rootIdentity;
 #rolling=new Map();
 constructor(root){
  guard(()=>{
   root=local(root);
   check(root!==p.parse(root).root,unsafe);
   dir(p.dirname(root));
   if(!stat(root))fs.mkdirSync(root,{mode:0o700});
   this.#rootIdentity=identity(dir(root));
   Object.defineProperty(this,'root',{value:root,enumerable:true});
  })
 }
 #checkRoot(){check(identity(dir(this.root))===this.#rootIdentity,unsafe)}
 #folder(id,pending=false){
  check(typeof id==='string'&&idPattern.test(id),'工作区文件编号无效。');
  this.#checkRoot();
  return p.join(this.root,pending?'.part-'+id:id)
 }
 #record(id,pending=false){
  const folder=this.#folder(id,pending);
  check(stat(folder),pending?'找不到此上传，请重新选择文件。':missing,404);
  dir(folder);
  check(!stat(p.join(folder,'.removed')),missing,404);
  const row=readJSON(p.join(folder,'.relay'));
  check(row?.id===id,changed);
  const info=details(row);
  const file=p.join(folder,info.name),st=regular(file);
  const length=Number(st.size);
  const offset=pending?row.offset:length;
  if(pending){
   // Only a fully checkpointed chunk counts. If the process stopped during a
   // write, verify the last acknowledged prefix before replacing a partial tail.
   check(Number.isSafeInteger(offset)&&offset>=0&&offset<=length&&length<=info.size&&
    length-offset<=CHUNK&&digestOK(row.prefix)&&typeof row.seal==='string'&&
    row.seal.startsWith(identity(st)+'/'+offset+'/'),changed,409);
  }else check(row.seal===seal(st)&&length===info.size&&digestOK(info.sha256)&&row.prefix===info.sha256&&
    Number.isSafeInteger(row.seq)&&typeof row.createdAt==='string'&&new Date(row.createdAt).toISOString()===row.createdAt,changed,409);
  return {id,folder,file,st,offset,row,info,published:{id,...info,createdAt:row.createdAt}};
 }
 async #lock(id,fn){
  const key=this.#folder(id);
  check(!locks.has(key),busy,409);
  locks.add(key);
  try{return await fn()}finally{locks.delete(key)}
 }
 list(){
  return guard(()=>{
   this.#checkRoot();
   const rows=[];
   for(const id of fs.readdirSync(this.root)){
    if(!idPattern.test(id))continue;
    // A removed or externally damaged item must not hide other files.
    try{const {published,row}=this.#record(id);rows.push({published,seq:row.seq})}catch{}
   }
   return rows.sort((a,b)=>b.seq-a.seq).map(r=>r.published)
  })
 }
 get(id){return guard(()=>this.#record(id).published)}
 path(id){return guard(()=>this.#record(id).file)}
 begin(input){
  return guard(()=>{
   const info=details(input),id='w-'+random(),folder=this.#folder(id,true);
   check(!stat(this.#folder(id)),'文件编号冲突，请重试。',409);
   fs.mkdirSync(folder,{mode:0o700});
   dir(folder);
   const file=p.join(folder,info.name);
   fs.writeFileSync(file,'',{flag:'wx',mode:0o600});
   save(folder,{...info,id,offset:0,prefix:newHash().digest('hex'),seal:seal(regular(file))});
   return {id,offset:0};
  })
 }
 status(id){
  return guard(()=>{
   check(!locks.has(this.#folder(id)),busy,409);
   const {offset,info:{name,size},row:{prefix}}=this.#record(id,true);
   return {id,offset,size,name,prefix};
  })
 }
 append(id,offset,buf){
  return guard(()=>this.#lock(id,async()=>{
   const entry=this.#record(id,true);
   const {file,folder,info,st,row}=entry;
   check(entry.offset===offset,'上传位置不一致，请核对断点。',409);
   check(Buffer.isBuffer(buf)&&buf.length>0&&buf.length<=CHUNK&&offset+buf.length<=info.size,'上传分块无效，单块最多 4 MiB。',413);
   // Rehydrate the rolling hash once on resume after a process restart.
   const cached=this.#rolling.get(id);
   const ctx=!offset?newHash():cached?.seal===seal(st)&&cached.seal===row.seal?cached.ctx:await checksum(file,st,offset);
   check(ctx.copy().digest('hex')===row.prefix,changed,409);
   const fd=await fs.promises.open(file,fs.constants.O_RDWR|noFollow);
   try{
    match(fd.fd,st);
    if(st.size>BigInt(offset))await fd.truncate(offset);
    let written=0;
    while(written<buf.length){
     const {bytesWritten:n}=await fd.write(buf,written,buf.length-written,offset+written);
     check(n>0,'写入分块失败。',500);
     written+=n;
    }
    await fd.datasync();
   }finally{await fd.close()}
   dir(folder);
   const after=regular(file);
   check(identity(after)===identity(st)&&after.size===BigInt(offset+buf.length),changed,409);
   ctx.update(buf);
   const next={...row,offset:offset+buf.length,seal:seal(after),prefix:ctx.copy().digest('hex')};
   save(folder,next);
   if(this.#rolling.size>=128)this.#rolling.delete(this.#rolling.keys().next().value);
   this.#rolling.set(id,{seal:next.seal,ctx});
   return {id,offset:offset+buf.length}
  }))
 }
 finish(id,expectedSha256){
  return guard(()=>this.#lock(id,async()=>{
   const {folder,file,info,offset,st,row}=this.#record(id,true);
   check(offset===info.size,'文件上传尚未完成。',409);
   check(expectedSha256===undefined||digestOK(expectedSha256),'SHA-256 校验值无效。');
   const sha256=(await checksum(file,st)).digest('hex');
   check(sha256===row.prefix&&(!info.sha256||info.sha256===sha256)&&
    (!expectedSha256||expectedSha256===sha256),'文件 SHA-256 校验失败，请重新上传。',409);
   check(this.#record(id,true).row.seal===row.seal,changed,409);
   const dest=this.#folder(id);
   check(!stat(dest),'文件编号冲突，请重试。',409);
   const meta={id,...info,sha256,createdAt:new Date().toISOString()};
   seq=Math.max(seq+1,Date.now()*1000);
   save(folder,{...meta,seq,offset,seal:seal(st),prefix:sha256});
   fs.renameSync(folder,dest);
   this.#rolling.delete(id);
   return meta;
  }))
 }
 cancel(id){
  return guard(()=>{
   check(!locks.has(this.#folder(id)),busy,409);
   const {folder,file}=this.#record(id,true);
   this.#rolling.delete(id);
   // Never traverse unknown children and never unlink a committed file.
   fs.unlinkSync(file);
   fs.unlinkSync(p.join(folder,'.relay'));
   fs.rmdirSync(folder);
   return {id}
  })
 }
 addFile(absolutePath,options={}){
  return guard(async()=>{
   const src=local(absolutePath);
   dir(p.dirname(src));
   const st=regular(src);
   const {id}=this.begin({...options,name:options.name??p.basename(src),size:Number(st.size)});
   try{
    await consume(src,st,(buf,pos)=>this.append(id,pos,buf));
    return await this.finish(id);
   }catch(e){try{this.cancel(id)}catch{}throw e}
  })
 }
 verify(id,{forDispatch=false}={}){
  // Parallel agents can validate the same committed material independently.
  // Re-read the current record after streaming in case it was removed meanwhile.
  return guard(async()=>{
   const {file,st,published}=this.#record(id);
   // Local originals stay byte-exact. Validate PNG boundaries during the
   // same identity-pinned read as the digest, before any agent sees a path.
   const png=forDispatch && /\.png$/i.test(published.name);
   check(!png || published.size>=57,'工作区 PNG 不完整，未发送。');
   const scan=png ? PngUpload.reader(published.size) : null;
   const ctx=newHash();
   await consume(file,st,buf=>{
    ctx.update(buf);
    if(scan)try{scan.write(buf)}catch{throw new RelayError('工作区 PNG 结构或 CRC 校验失败，未发送。')}
   });
   const actual=ctx.digest('hex');
   check(actual===published.sha256&&this.get(id).sha256===actual,changed,409);
   if(scan){
    let info;
    try{info=scan.finish()}catch{throw new RelayError('工作区 PNG 不完整，未发送。')}
    check(!info.trailingBytes,'工作区 PNG 结束块后还有 '+info.trailingBytes+' 字节，未发送。请先通过普通材料确认上传去尾副本。');
   }
   return published;
  })
 }
 remove(id){
  return guard(()=>{
   check(!locks.has(this.#folder(id)),busy,409);
   const {folder,published}=this.#record(id);
   fs.writeFileSync(p.join(folder,'.removed'),'',{flag:'wx',mode:0o600});
   return published
  })
 }
}
module.exports={RelayStore,CHUNK,MAX,extensions,validName};
