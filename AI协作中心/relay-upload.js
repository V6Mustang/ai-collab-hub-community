'use strict';
const tRelayUpload=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

// Each tab owns one serial queue. The checkpoint contains only a random
// transfer id and chunk digests, never file bytes, names or access tokens.
(()=>{
 const CHUNK=4*1024**2,MAX=8*1024**3;
 const validId=id=>typeof id==='string'&&/^w-[a-f0-9]{16}$/.test(id);
 const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
 const changed=tRelayUpload('所选文件和断点不一致。请取消此上传后重新选择。');
 const check=(ok,message=changed)=>{if(!ok)throw Error(message)};
 const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 let current=null;
 function status(){
  if(!current)return null;
  const {file:{name,size:total},lead,loaded,phase,paused,busy}=current;
  return {name,lead,loaded,total,phase,paused,busy}
 }
 function update(j,phase,loaded){
  if(j!==current)return;
  if(phase)j.phase=phase;
  if(loaded!==undefined)j.loaded=loaded;
  document.dispatchEvent(new Event('relay-progress'))
 }
 const stopping=j=>j.paused||j.cancelled;
 const action=(j,op,extra={})=>api('relay',{action:op,lead:j.lead,id:j.record?.id,...extra});
 function validate(file){
  const {name,size}=file,s=name.normalize('NFKC');
  check(Number.isSafeInteger(size)&&size>0&&size<=MAX,tRelayUpload('原件须大于 0 字节，单份最多 8 GiB。'));
  check(name.length<=180&&new TextEncoder().encode(name).length<=255&&s===s.trim()&&
   !/^[.]|[.]$|[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>:"/\\|?*]/u.test(s)&&
   !/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9]|lpt[0-9])\s*(?:\.|$)/i.test(s),tRelayUpload('请使用有效的普通文件名。'));
  const ext=/\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  check(ext&&(!state.relay?.extensions||state.relay.extensions.includes(ext)),tRelayUpload('工作区暂不支持此文件格式。'))
 }
 function load(j){
  try{
   const r=JSON.parse(localStorage.getItem(j.key));
   if(r&&validId(r.id)&&Array.isArray(r.hashes)&&r.hashes.length<=Math.ceil(j.file.size/CHUNK)&&r.hashes.every(validHash))return r
  }catch{}
 }
 function save(j){
  try{localStorage.setItem(j.key,JSON.stringify(j.record))}
  catch{
   if(!j.warned)toast(tRelayUpload('浏览器无法保存断点。仍可在此页暂停和继续，请暂时不要刷新。'));
   j.warned=true
  }
 }
 function forget(j){
  if(j.record&&load(j)?.id===j.record.id)try{localStorage.removeItem(j.key)}catch{}
 }
 function receipt(j,f){
  check(f&&f.id===j.record.id&&f.lead===j.lead&&f.name===j.file.name&&f.size===j.file.size&&validHash(f.sha256),tRelayUpload('工作区原件回执不匹配。'));
  return f
 }
 async function read(j,offset){
  const end=Math.min(offset+CHUNK,j.file.size);
  const body=await j.file.slice(offset,end).arrayBuffer();
  check(body.byteLength===end-offset);
  return {body,hash:await digest(body),end}
 }
 async function send(j,offset,chunk){
  const {lead,record:{id}}=j;
  const r=await fetch(basePath+'relay/'+lead+'/'+id+'/'+offset,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),
   headers:{'X-AI-Hub-Panel':'2','X-AI-Hub-Token':state.key,'X-AI-Hub-Digest':chunk.hash,
    'Content-Type':'application/octet-stream'},body:chunk.body
  });
  const result=await r.json();
  check(r.ok,(globalThis.HubLocale?.status(result.error)??result.error)||tRelayUpload('发送分块失败。'));
  check(result.id===id&&result.offset===chunk.end,tRelayUpload('分块回执不匹配，请继续以重新核对断点。'))
 }
 async function transfer(j){
  const {file}=j;
  j.record??=load(j);
  let offset=0,published;
  if(j.record){
   update(j,tRelayUpload('正在核对断点'),j.checked);
   let info;
   try{info=await action(j,'status')}
   catch(e){
    if(!/找不到此上传/.test(e.message))throw e;
    // A successful final commit may have lost its HTTP response.
    const lookup=s=>s.relay.items.find(f=>f.id===j.record.id&&f.lead===j.lead);
    published=lookup(state)||lookup(await api('state'));
    if(published){receipt(j,published);offset=file.size}
    else{forget(j);j.record=null;j.checked=0}
   }
   if(info){
    check(info.id===j.record.id&&info.name===file.name&&info.size===file.size);
    offset=info.offset;
    check(Number.isSafeInteger(offset)&&offset>=0&&offset<=file.size&&(offset===file.size||offset%CHUNK===0))
   }
   // A remote prefix is reusable only if every acknowledged block matches
   // the re-selected File. No append occurs until the entire prefix passes.
   for(let pos=Math.min(j.checked,offset);pos<offset;pos+=CHUNK){
    if(stopping(j))return;
    const {hash,end}=await read(j,pos);
    check(hash===j.record.hashes[pos/CHUNK]);
    j.checked=end;update(j,null,end)
   }
   if(published)return published
  }
  if(stopping(j))return;
  if(!j.record){
   const r=await action(j,'begin',{name:file.name,size:file.size});
   check(validId(r.id)&&r.offset===0,tRelayUpload('未能建立上传。'));
   j.record={id:r.id,hashes:[]};save(j)
  }
  j.checked=offset;update(j,tRelayUpload('正在上传'),offset);
  while(offset<file.size){
   if(stopping(j))return;
   const part=await read(j,offset);
   if(stopping(j))return;
   // Save before POST so a dropped acknowledgement can be reconciled.
   const index=offset/CHUNK;
   j.record.hashes.length=index;
   j.record.hashes.push(part.hash);save(j);
   await send(j,offset,part);
   offset=j.checked=part.end;update(j,null,offset)
  }
  if(stopping(j))return;
  update(j,tRelayUpload('正在校验原件'));
  const info=await action(j,'status');
  check(info.id===j.record.id&&info.name===file.name&&info.offset===file.size&&info.size===file.size&&validHash(info.prefix));
  if(file.size<=CHUNK)check(info.prefix===j.record.hashes[0]);
  if(stopping(j))return;
  const f=receipt(j,await action(j,'finish',{sha256:info.prefix}));
  check(f.sha256===info.prefix,tRelayUpload('工作区原件校验失败。'));
  return f
 }
 async function removePending(j){
  if(!j.record)return;
  try{await action(j,'cancel')}
  catch(e){if(!/找不到此上传/.test(e.message))throw e}
  forget(j)
 }
 async function processFile(j){
  j.key??='ai-relay:'+await digest(new TextEncoder().encode(JSON.stringify([project,j.lead,j.file.name,j.file.size,j.file.lastModified])));
  const task=async()=>{
   if(j.cancelled){await removePending(j);return}
   let f;
   try{f=await transfer(j)}catch(error){
    // A failing request may coincide with Cancel. Clean up only while
    // this tab holds the lock, never cancel a different tab's transfer.
    if(!j.cancelled)throw error;
    await removePending(j);return
   }
   if(f){
    forget(j);j.record=null;
    return f
   }
   if(j.cancelled)await removePending(j)
  };
  if(window.navigator?.locks?.request)return window.navigator.locks.request(j.key,{ifAvailable:true},lock=>{
   check(lock,tRelayUpload('另一个网页正在上传此文件。请稍后继续。'));
   return task()
  });
  return task()
 }
 async function pump(j){
  try{
   while(true){
    const f=await processFile(j);
    if(f){
     try{await j.onFile?.(f)}catch{toast(tRelayUpload('原件已保存，请刷新查看。'))}
     if(!j.rest.length||j.cancelled)break;
     j.file=j.rest.shift();j.record=j.key=null;j.checked=0;update(j,tRelayUpload('准备下一份'),0)
    }
    if(j.cancelled)break;
    if(stopping(j)){j.phase=tRelayUpload('已暂停');return}
   }
   current=null
  }catch(error){
   if(j.cancelled){
    toast(tRelayUpload('已停止本页上传，暂时无法清除服务端断点。'));
    current=null
   }else{
    j.paused=true;
    j.phase=tRelayUpload('上传中断，可继续');
    toast(error.name==='TypeError'||error.name==='TimeoutError'?tRelayUpload('连接中断，恢复后可继续上传。'):error.message||tRelayUpload('上传失败，请重试。'))
   }
  }finally{
   j.busy=false;
   document.dispatchEvent(new Event('relay-progress'))
  }
 }
 function run(j){
  if(j.busy)return j.work;
  j.busy=true;
  j.work=Promise.resolve().then(()=>pump(j));
  update(j,j.cancelled?tRelayUpload('正在取消'):tRelayUpload('正在准备'));
  return j.work
 }
 function start(files,lead,onFile){
  const list=Array.from(files||[]);
  if(!list.length)return;
  if(current){toast(tRelayUpload('请先完成或取消当前上传。'));return}
  try{
   check(['codex','claude','gemini'].includes(lead),tRelayUpload('请选择主 Agent。'));
   for(const file of list)validate(file)
  }catch(e){toast(e.message);return}
  current={lead,file:list.shift(),rest:list,onFile,loaded:0,checked:0,paused:false,busy:false};
  return run(current)
 }
 function pause(){
  const j=current;if(!j||j.paused||j.cancelled)return;
  j.paused=true;update(j,j.busy?tRelayUpload('正在暂停'):tRelayUpload('已暂停'))
 }
 function resume(){
  const j=current;if(!j||!j.paused||j.cancelled)return;
  j.paused=false;
  if(j.busy)update(j,tRelayUpload('正在继续'));
  return run(j)
 }
 function cancel(){
  const j=current;if(!j||j.cancelled)return;
  j.cancelled=true;j.paused=false;update(j,tRelayUpload('正在取消'));
  return run(j)
 }
 window.RelayUpload={start,pause,resume,cancel,status}
})();
