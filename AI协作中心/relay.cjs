'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {RelayStore,CHUNK,MAX,extensions}=require('./relay-store.cjs');
const leads=['codex','claude','gemini'];
function ensure(ok,message,statusCode=400){if(!ok)throw Object.assign(Error(message),{public:true,statusCode})}
const validId=x=>typeof x==='string'&&/^w-[0-9a-f]{16}$/.test(x);
function folder(parent,name){
 const path=p.join(parent,name);
 if(!fs.existsSync(path))fs.mkdirSync(path,{mode:0o700});
 const st=fs.lstatSync(path);
 ensure(st.isDirectory()&&!st.isSymbolicLink()&&!p.relative(fs.realpathSync.native(path),path),'主 Agent 工作区不可用。');
 return path;
}
function readStyle(dir){
 const file=p.join(dir,'persona.json');
 const stat=fs.lstatSync(file,{throwIfNoEntry:false});
 if(!stat)return false;
 ensure(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size<128,'人设预设记录异常。');
 return JSON.parse(fs.readFileSync(file,'utf8')).enabled===true;
}
function createRelay({dir,id,bases,onChange}){
 // Only a local installation can select a parent. Never accept a host path from the browser or an AI.
 const stores={},roots={};
 for(const a of leads){
  const base=bases?.[a]||dir;
  ensure(p.isAbsolute(base)&&!/^[/\\]{2}/.test(base)&&fs.lstatSync(base).isDirectory()&&!p.relative(fs.realpathSync.native(base),base),'请核实本机工作区目录。');
  const root=folder(folder(base,'主Agent工作区'),id);
  stores[a]=new RelayStore(p.join(root,a));roots[a]=stores[a].root;
 }
 let persona=readStyle(dir);
 function store(lead){ensure(leads.includes(lead),'主 Agent 无效。');return stores[lead]}
 function items(){return leads.flatMap(lead=>store(lead).list().map(x=>({...x,lead}))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))}
 function resolve(refs){
  ensure(Array.isArray(refs)&&refs.length<=6&&new Set(refs).size===refs.length&&refs.every(validId),'最多选 6 份不同的工作区原件。');
  if(!refs.length)return [];
  const all=items();
  return refs.map(id=>{const row=all.find(f=>f.id===id);ensure(row,'工作区原件已移除或被修改，未发送。');return row})
 }
 // Internal only: strict preflight reopens and verifies the original bytes.
 function forCheck(ids){return resolve(ids).map(f=>({...f,path:store(f.lead).path(f.id)}))}
 async function prepare({relayIds,lead,taskId,runId,agent,onStatus,signal}){
  if(relayIds===undefined)return;
  const target=store(lead),inputs=[];
  for(const f of resolve(relayIds)){
   signal.throwIfAborted();onStatus('核对工作区原件 · '+f.name);
   const origin=store(f.lead);
   await origin.verify(f.id,{forDispatch:true});
   inputs.push({...f,path:origin.path(f.id)});
  }
  signal.throwIfAborted();
  let count=0;
  async function publish(source,name){
   ensure(++count<=6,'每位成员最多回传 6 份原件。');
   signal.throwIfAborted();
   const result=await target.addFile(source,{name,owner:agent,runId,taskId});
   if(signal.aborted){target.remove(result.id);signal.throwIfAborted()}
   onChange();return result
  }
  return {lead,inputs,publish}
 }
 // Internal only. The autonomous runner derives provenance from a completed
 // child job. Never accept that provenance from the browser or model.
 async function publishText({lead,taskId,runId,agent,name,bytes,signal}){
  ensure(leads.includes(agent)&&taskId&&runId&&Buffer.isBuffer(bytes)&&bytes.length<=12288&&
   /\.(md|txt|json)$/i.test(name),'自主交件格式无效。');
  signal?.throwIfAborted();
  const target=store(lead),sha256=crypto.createHash('sha256').update(bytes).digest('hex');
  const {id}=target.begin({name,size:bytes.length,owner:agent,taskId,runId,sha256});
  try{
   await target.append(id,0,bytes);
   signal?.throwIfAborted();
   const file=await target.finish(id,sha256);
   // Keep a completed local original across pause/restart. The runner must
   // separately authorize and verify the actual handoff before delivery.
   onChange();return {...file,lead}
  }catch(e){try{target.cancel(id)}catch{}throw e}
 }
 async function action(data,rt){
  const {action,lead,id,name,size,sha256}=data;
  if(action==='persona'){
   ensure(typeof data.enabled==='boolean','请选择是否按人设说话。');
   const file=p.join(dir,'persona.json'),tmp=file+'.'+crypto.randomUUID();
   fs.writeFileSync(tmp,JSON.stringify({enabled:data.enabled}),{mode:0o600,flag:'wx'});
   fs.renameSync(tmp,file);persona=data.enabled;onChange();return {enabled:persona}
  }
  const target=store(lead);
  if(action==='begin')return target.begin({name,size});
  ensure(validId(id),'无效的原件编号。');
  if(action==='status')return target.status(id);
  if(action==='cancel'){target.cancel(id);return {ok:true}}
  if(action==='finish'){
   if(sha256!==undefined)ensure(typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256),'文件校验值无效。');
   const f=await target.finish(id,sha256);
   onChange();return {...f,lead}
  }
  if(action==='remove'){
   ensure(!rt.flows?.usingFile?.(id),'自主协作仍需交接该文件，请先完成或停止流程。');
   ensure(!rt.queue.list().some(t=>(t.relayIds?.includes(id)||t.jobs?.some(j=>j.effectiveRelayIds?.includes(id)))&&(['queued','running','paused'].includes(t.status)||['running','paused','error'].includes(rt.reviews.get(t.id)?.status))),'仍有任务使用该原件，暂时不能移除。');
   target.remove(id);onChange();return {ok:true}
  }
  ensure(false,'工作区操作无效。')
 }
 async function chunk(lead,id,offset,bytes,checksum){
  if(checksum!==undefined)ensure(crypto.createHash('sha256').update(bytes).digest('hex')===checksum,'分块校验未通过。',409);
  return store(lead).append(id,offset,bytes)
 }
 async function download(lead,id,req,res,rules){
  const target=store(lead),m=target.get(id);
  let start=0,end=m.size-1;
  if(req.headers.range){
   const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
   ensure(match,'无效的下载范围。',416);
   start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));
   ensure(start<=end,'下载范围超出文件大小。',416)
  }
  const filename=target.path(id);
  const fd=await fs.promises.open(filename,'r');
  try{
   const f=await fd.stat(),again=fs.lstatSync(target.path(id));
   ensure(f.isFile()&&f.nlink===1&&f.size===m.size&&f.ino===again.ino&&f.dev===again.dev,'文件已变化，已取消下载。',409);
   res.writeHead(req.headers.range?206:200,{...rules,'Content-Type':'application/octet-stream','Content-Length':end-start+1,
    'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(m.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),
    'Accept-Ranges':'bytes','ETag':'"'+m.sha256+'"',...(req.headers.range?{'Content-Range':'bytes '+start+'-'+end+'/'+m.size}:{})});
   await pipeline(fd.createReadStream({start,end,autoClose:false}),res)
  }finally{await fd.close()}
 }
 return {prepare,publishText,resolve,forCheck,action,chunk,download,get persona(){return persona},
  state:()=>({roots,items:items(),max:MAX,chunk:CHUNK,extensions,persona})}
}
module.exports={createRelay,leads,CHUNK};
