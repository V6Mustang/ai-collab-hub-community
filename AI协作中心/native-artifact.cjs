'use strict';
// Antigravity stores tool images outside the exchange. The pinned recipient
// and dispatch time come from the hub; the reply may name just one new image.
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {validName}=require('./relay-store.cjs');
const {inspect,MAX_FILE}=require('./files.cjs');
const unavailable='未能核对本轮生图原件，请检查固定会话的文件名和生成时间。';
const badName='请在回复中单独一行写【原图】和本次生成的图片文件名。';
const stat=path=>fs.lstatSync(path,{bigint:true});
const identity=st=>[st.dev,st.ino,st.birthtimeNs].join(':');
function check(ok,message=unavailable){
 if(!ok)throw Object.assign(Error(message),{public:true,code:'AI_HUB_NATIVE'});
}
function folder(dir){
 check(typeof dir==='string'&&p.isAbsolute(dir)&&!/^[/\\]{2}/.test(dir)&&
  (process.platform!=='win32'||/^[a-z]:[\\/][^:]*$/i.test(dir)));
 const st=stat(dir);
 check(st.isDirectory()&&!st.isSymbolicLink()&&p.relative(dir,fs.realpathSync.native(dir))==='');
 return identity(st)
}
function stamp(st){
 check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1n);
 return [identity(st),st.size,st.mtimeNs,st.ctimeNs].join(':')
}
function locate(text,root,recipient,outputDir){
 // Match the connector's Unicode limit. Bound UTF-16 before counting code points.
 check(typeof text==='string'&&text.length<=24000&&text.isWellFormed()&&[...text].length<=12000,
  '生图回复格式无效或超过 12000 个 Unicode 字符，请核对原件，未自动重发。');
 const parts=text.split('【原图】');
 check(parts.length===2,badName);
 const raw=parts[1].split(/[\r\n]/,1)[0].trim();
 const name=p.basename(raw);
 check(validName(name)&&/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.(?:png|jpe?g|webp)$/iu.test(name)&&!name.includes('..'),badName);
 // Compare literal paths, before normalization. Never open a model-supplied path.
 const literal=s=>process.platform==='win32'?s.replaceAll('/','\\').toLowerCase():s;
 const match=dir=>raw===name||literal(raw)===literal(p.join(dir,name));
 if(outputDir!==undefined){
  folder(outputDir);
  const entries=fs.readdirSync(outputDir);
  if(entries.length){
   check(entries.length===1&&entries[0]===name&&match(outputDir),'本轮输出目录应仅包含回复中列明的那张原图。');
   return {root:p.dirname(outputDir),dir:outputDir,name}
  }
 }
 const dir=p.join(root,recipient);
 check(match(dir),badName);
 folder(root);folder(dir);
 // A missing basename can also refer to this conversation's scratch image.
 // Do not search the brain or follow a failed validation to another location.
 if(raw===name&&!fs.lstatSync(p.join(dir,name),{throwIfNoEntry:false})){
  return {root:dir,dir:p.join(dir,'scratch'),name}
 }
 return {root,dir,name}
}
function readImage(root,dir,name,startedAt){
 const owner=folder(root),conversation=folder(dir),file=p.join(dir,name);
 const st=stat(file),initial=stamp(st);
 check(p.relative(file,fs.realpathSync.native(file))==='');
 check(st.size>0n&&st.size<=BigInt(MAX_FILE),'原图不能为空或超过 20 MiB。');
 const now=BigInt(Date.now()+1000),start=BigInt(startedAt);
 check(st.birthtimeMs>=start&&st.birthtimeMs<=now&&st.mtimeMs>=start&&st.mtimeMs<=now);
 const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{
  const pinned=()=>stamp(fs.fstatSync(fd,{bigint:true}))===initial&&
   folder(root)===owner&&folder(dir)===conversation&&stamp(stat(file))===initial;
  check(pinned());
  const bytes=Buffer.alloc(Number(st.size));
  for(let offset=0;offset<bytes.length;){
   const n=fs.readSync(fd,bytes,offset,bytes.length-offset,offset);
   check(n>0);offset+=n
  }
  check(pinned());
  try{inspect(name,bytes)}catch{check(false,'生图原件格式或尺寸校验失败，未收取图片。')}
  return bytes
 }finally{fs.closeSync(fd)}
}
async function collectNative({recipient,startedAt,text,relay,signal,outputDir,excludedHashes,root=p.join(os.homedir(),'.gemini','antigravity','brain')}){
 let temp,created,snapshot,version;
 try{
  signal?.throwIfAborted();
  check(typeof recipient==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(recipient));
  check(Number.isSafeInteger(startedAt)&&startedAt>0&&startedAt<=Date.now()&&typeof relay?.publish==='function');
  const source=locate(text,root,recipient,outputDir);
  const {dir,name}=source;
  const bytes=readImage(source.root,dir,name,startedAt);
  // Pass an isolated snapshot of the bytes just validated to the asynchronous
  // relay. The native tool retains ownership of the original throughout.
  const sha256=createHash('sha256').update(bytes).digest('hex');
  check(!excludedHashes?.has(sha256),'不能将参考图原样作为新图交付。');
  const base=fs.realpathSync.native(os.tmpdir());
  folder(base);
  temp=fs.mkdtempSync(p.join(base,'ai-native-'));
  created=folder(temp);
  snapshot=p.join(temp,'image'+p.extname(name));
  const fd=fs.openSync(snapshot,'wx',0o600);
  try{
   try{fs.writeFileSync(fd,bytes)}finally{version=stamp(fs.fstatSync(fd,{bigint:true}))}
  }finally{fs.closeSync(fd)}
  check(folder(temp)===created&&stamp(stat(snapshot))===version);
  signal?.throwIfAborted();
  const result=await relay.publish(snapshot,name);
  signal?.throwIfAborted();
  check(result?.name===name&&result.size===bytes.length&&result.sha256===sha256,'工作区原图回执校验失败，请核对已接收的文件。');
  return {name,size:bytes.length}
 }catch(error){
  signal?.throwIfAborted();
  if(error?.code==='AI_HUB_NATIVE')throw error;
  check(false)
 }finally{
  if(created)try{
   if(folder(temp)===created){
    if(version&&stamp(stat(snapshot))===version)fs.unlinkSync(snapshot);
    fs.rmdirSync(temp)
   }
  }catch{/* Preserve any replaced or busy entries. */}
 }
}
module.exports={collectNative};
