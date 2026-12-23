'use strict';
// This client only talks to the local hub from this installation. File contents
// travel in bounded chunks. Only selected metadata is written to stdout.
const fs=require('node:fs'),p=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const {MAX,CHUNK,validName}=require('./relay-store.cjs');
const origin='http://127.0.0.1:48733';
const rootHash=createHash('sha256').update(__dirname.toLowerCase()).digest('hex');
const leads=['codex','claude','gemini'];
const idOK=v=>typeof v==='string'&&/^w-[0-9a-f]{16}$/.test(v);
const digestOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const usage='node relay-cli.cjs list | put <本机文件路径> [codex|claude|gemini] | get <w-ID> <本机输出绝对路径>';
const invalid='本机工作区回执异常。请先用 list 核对状态，未自动重发。';
const unsafe='请选择本机普通文件路径。请检查扩展名、目录、文件权限以及是否存在链接。';
const changed='原件已变化或校验失败，请重新核对。';
const exists='目标文件已存在，请指定新的文件名。';
class ClientError extends Error{}
function check(ok,reason=invalid){if(!ok)throw new ClientError(reason)}
function location(raw,output){
 check(typeof raw==='string'&&raw&&!/^[/\\]{2}|[\x00-\x1f]/.test(raw)&&
  !raw.split(/[/\\]/).includes('..')&&!/[\\/]$/.test(raw),unsafe);
 if(output)check(p.isAbsolute(raw),'下载时请指定包含文件名的本机绝对路径。');
 if(process.platform==='win32'){
  check(!p.isAbsolute(raw)||/^[a-z]:[\\/]/i.test(raw),unsafe);
  check(!raw.replace(/^[a-z]:[\\/]/i,'').includes(':'),unsafe);
 }
 const file=p.resolve(raw),name=p.basename(file);
 check(validName(name),unsafe);
 if(process.platform==='win32')check(!file.slice(3).split(/[\\/]/).some(part=>
  /[. ]$/.test(part)||/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9]|lpt[0-9])\s*(?:\.|$)/i.test(part.normalize('NFKC'))),unsafe);
 return file;
}
function parse(args,env=process.env){
 const [command,a,b]=args;
 if(command==='list'&&args.length===1)return {command};
 if(command==='put'&&(args.length===2||args.length===3)){
  const lead=b??(env.AI_HUB_LEAD||'codex');
  check(leads.includes(lead),usage);
  return {command,lead,file:location(a,false)};
 }
 if(command==='get'&&args.length===3&&idOK(a))return {command,id:a,file:location(b,true)};
 throw new ClientError(usage);
}
const stat=file=>fs.lstatSync(file,{bigint:true,throwIfNoEntry:false});
const identity=s=>[s.dev,s.ino,s.birthtimeNs].join('/');
const stamp=s=>[identity(s),s.size,s.mtimeNs,s.ctimeNs].join('/');
function folderOf(file){
 const parent=p.dirname(file),s=stat(parent);
 check(s?.isDirectory()&&!s.isSymbolicLink()&&p.relative(fs.realpathSync.native(parent),parent)==='',unsafe);
 return identity(s);
}
function regular(file){
 const s=stat(file);
 check(s?.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&p.relative(fs.realpathSync.native(file),file)==='',unsafe);
 return s;
}
function metadata(m){
 check(idOK(m?.id)&&leads.includes(m.lead)&&['user',...leads].includes(m.owner)&&validName(m.name)&&
  Number.isSafeInteger(m.size)&&m.size>0&&m.size<=MAX&&digestOK(m.sha256)&&
  typeof m.createdAt==='string'&&Number.isFinite(Date.parse(m.createdAt))&&
  (m.taskId==null||typeof m.taskId==='string'&&/^t-[a-f0-9]{16}$/.test(m.taskId))&&
  (m.runId==null||typeof m.runId==='string'&&/^r-[a-f0-9]{16}$/.test(m.runId)));
 const {id,lead,name,size,sha256,createdAt,owner,taskId,runId}=m;
 return {id,lead,name,size,sha256,createdAt,owner,...(taskId?{taskId}:{}),...(runId?{runId}:{})};
}

async function put({file,lead},api){
 const before=regular(file),size=Number(before.size),name=p.basename(file);
 check(size>0&&size<=MAX,'单个文件必须大于 0 字节且不超过 8 GiB。');
 const src=await fs.promises.open(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 let id,finishing=false;
 try{
  check(stamp(fs.fstatSync(src.fd,{bigint:true}))===stamp(before),changed);
  const begin=await api('relay',{action:'begin',lead,name,size});
  check(idOK(begin?.id)&&begin.offset===0);
  id=begin.id;
  const hash=createHash('sha256');
  for(let offset=0;offset<size;){
   const buf=Buffer.allocUnsafe(Math.min(CHUNK,size-offset));
   let n=0;
   while(n<buf.length){
    const result=await src.read(buf,n,buf.length-n,offset+n);
    check(result.bytesRead>0,changed);
    n+=result.bytesRead;
   }
   hash.update(buf);
   const ack=await api('relay/'+lead+'/'+id+'/'+offset,buf);
   check(ack?.id===id&&ack.offset===offset+n);
   offset=ack.offset;
  }
  check(stamp(fs.fstatSync(src.fd,{bigint:true}))===stamp(before)&&stamp(regular(file))===stamp(before),changed);
  const sha256=hash.digest('hex');
  finishing=true;
  const result=await api('relay',{action:'finish',lead,id,sha256});
  check(result?.id===id&&result.name===name&&result.size===size&&result.sha256===sha256&&result.owner==='user');
  check(result.lead==null||result.lead===lead);
  return metadata({...result,lead});
 }catch(e){
  if(id&&!finishing)try{await api('relay',{action:'cancel',lead,id})}catch{}
  throw e;
 }finally{await src.close()}
}

// Stage under an unpredictable name, then publish only a correctly sized,
// verified file. An existing destination always wins, even during a race.
async function get({file,id},api,items){
 const rows=items.filter(row=>row.id===id);
 check(rows.length===1,'请先用 list 确认当前项目中的唯一工作区编号。');
 const meta=rows[0];
 check(p.extname(file).toLowerCase()===p.extname(meta.name).toLowerCase(),'输出文件的扩展名应与原件相同。');
 const folder=folderOf(file);
 check(!stat(file),exists);
 const tmp=p.join(p.dirname(file),'.relay-'+randomBytes(12).toString('hex')+'.part');
 const handle=await fs.promises.open(tmp,'wx',0o600);
 const initial=identity(fs.fstatSync(handle.fd,{bigint:true}));
 let closed=false;
 try{
  const response=await api('relay/'+meta.lead+'/'+id,undefined,true);
  const length=response.headers?.get('content-length');
  check(response.body&&(length==null||Number(length)===meta.size),changed);
  const hash=createHash('sha256');
  let size=0;
  for await(const chunk of response.body){
   check(chunk instanceof Uint8Array&&size+chunk.length<=meta.size,changed);
   hash.update(chunk);
   for(let pos=0;pos<chunk.length;){
    const {bytesWritten:n}=await handle.write(chunk,pos,chunk.length-pos);
    check(n>0,'本机磁盘写入失败。');pos+=n;
   }
   size+=chunk.length;
  }
  check(size===meta.size&&hash.digest('hex')===meta.sha256,changed);
  await handle.sync();
  await handle.close();
  closed=true;
  const final=regular(tmp);
  check(folderOf(file)===folder&&identity(final)===initial&&Number(final.size)===meta.size,unsafe);
  try{fs.linkSync(tmp,file)}
  catch(e){
   if(!['ENOTSUP','EOPNOTSUPP','EPERM','ENOSYS'].includes(e.code))throw e;
   await fs.promises.copyFile(tmp,file,fs.constants.COPYFILE_EXCL);
  }
  return meta;
 }finally{
  if(!closed)await handle.close().catch(()=>{});
  const st=stat(tmp);
  if(st?.isFile()&&identity(st)===initial&&folderOf(file)===folder)fs.unlinkSync(tmp);
 }
}

async function run(args,{env=process.env,request=fetch,log=console.log}={}){
 const options=parse(args,env);
 const project=env.AI_HUB_PROJECT||'home';
 check(/^(?:home|p-[0-9a-f]{16})$/.test(project),'项目编号格式无效。');
 const base=origin+(project==='home'?'/api/':'/api/p/'+project+'/');
 let key;
 async function api(endpoint,post,download=false){
  const url=endpoint==='health'?origin+'/health':base+endpoint;
  const headers={Origin:origin,'X-AI-Hub-Panel':'2'};
  const long=download||post?.action==='finish';
  const options={method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(long?3600000:30000)};
  if(post){
   check(digestOK(key),'本机授权无效。');
   const binary=Buffer.isBuffer(post);
   headers['X-AI-Hub-Token']=key;
   headers['Content-Type']=binary?'application/octet-stream':'application/json';
   options.method='POST';options.body=binary?post:JSON.stringify(post);
  }
  try{
   const res=await request(url,options);
   check(!res.redirected&&(!res.url||res.url===url));
   if(!res.ok){
    if(res.status===403)throw new ClientError('本机服务授权失败，请检查后台状态。');
    if(res.status===507)throw new ClientError('工作区磁盘空间不足。');
    throw new ClientError(invalid);
   }
   return download?res:await res.json();
  }catch(e){
   if(e instanceof ClientError)throw e;
   throw new ClientError(post?invalid:'无法连接本机协作中心，请检查后台、目录和连接。');
  }
 }
 const health=await api('health');
 check(health?.app==='ai-studio-v21'&&health.rootHash===rootHash,'本机服务或目录不匹配，已停止。');
 const state=await api('state');
 check(Array.isArray(state?.relay?.items),'请检查本机版本是否支持工作区文件。');
 key=state.key;
 try{
  const items=state.relay.items.map(metadata);
  const result=options.command==='put'?await put(options,api):options.command==='get'?await get(options,api,items):items;
  log(JSON.stringify(result));return result;
 }catch(e){
  if(e instanceof ClientError)throw e;
  if(e.code==='EEXIST')throw new ClientError(exists);
  if(e.code==='ENOSPC')throw new ClientError('本机磁盘空间不足。');
  throw new ClientError(unsafe);
 }
}
module.exports={parse,run};
if(require.main===module)run(process.argv.slice(2)).catch(e=>{
 console.error(e instanceof ClientError?e.message:'工作区操作未完成，请核对本机面板。');
 process.exitCode=1;
});
