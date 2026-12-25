'use strict';
// UTF-8 CLI for this installation only. API keys stay in process memory.
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const {setTimeout:sleep} = require('node:timers/promises');
const {MAX_FILE,preparePngUpload} = require('./files.cjs');
const origin = 'http://127.0.0.1:48733';
const rootHash = createHash('sha256').update(__dirname.toLowerCase()).digest('hex');
const names = ['codex','claude','gemini'];
const taskId = /^t-[0-9a-f]{16}$/, fileId = /^f-[0-9a-f]{16}$/, runId = /^r-[0-9a-f]{16}$/;
const relayId = /^w-[0-9a-f]{16}$/;
const states = ['queued','running','done','stopped','error','interrupted'];
const usage = 'node v2.cjs status | connection | list | files | check-png <本机 PNG 绝对路径> | upload <本机文件绝对路径> [--normalize-png] | create | show/watch/pause/resume/stop/archive/restore <任务ID> | retry <任务ID> <codex|claude|gemini>。create 从 UTF-8 标准输入读取 JSON。';
const uncertain = '没有收到有效回执，操作可能已生效。请先核对面板、list 或 files，未自动重发。';
const invalid = 'V2 返回的数据不符合预期，请检查本机服务。';
class ClientError extends Error {}
const check = (ok,msg=invalid) => { if(!ok) throw new ClientError(msg) };
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const pick = (obj,keys) => Object.fromEntries(keys.map(k=>[k,obj[k]]));
const unique = (arr,max,valid) => Array.isArray(arr) && arr.length<=max &&
  new Set(arr).size===arr.length && arr.every(k=>typeof k==='string' && valid(k));
const field = (s,max) => typeof s==='string' && s.length<=max && s.isWellFormed() &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
const safeNote = s => typeof s==='string' && s.length<=320 &&
  !/[\x00-\x1f\x7f-\x9f]|[A-Za-z]:[\\/]|\\\\|https?:|bearer |token|password|secret|credential|api[_ -]?key|[A-Za-z0-9_-]{32,}/i.test(s)
  ? s : '请在本机面板核对。';
const missing = '未找到指定任务，请用 list 核对编号。';

function parse(args){
  const [command,arg,agent]=args;
  if(args.length===1 && ['status','connection','list','files','create','projects'].includes(command))return {command};
  if(args.length===2 && ['upload','check-png'].includes(command))return {command,file:arg};
  if(args.length===3 && command==='upload' && agent==='--normalize-png')return {command,file:arg,normalizePng:true};
  if(typeof arg==='string' && taskId.test(arg)){
    if(args.length===2 && ['show','watch','pause','resume','stop','archive','restore','review','session'].includes(command))
      return {command,id:arg};
    if(args.length===3 && command==='retry' && names.includes(agent))return {command,id:arg,agent};
  }
  throw new ClientError(usage);
}
async function createInput(input,leadHint){
  check(!input.isTTY,usage);
  const chunks=[];
  let length=0;
  for await (const chunk of input){
    const data=Buffer.from(chunk);
    length+=data.length;
    check(length<=48000,'任务 JSON 过大。');
    chunks.push(data);
  }
  let x;
  try { x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))) }
  catch { throw new ClientError('请从标准输入传入一个 UTF-8 JSON 对象。') }
  check(object(x) && Object.keys(x).every(k=>['title','topic','agents','fileIds','instructions','imageMode','toolMode','lead','persona','relayIds','requireFull'].includes(k)),
    '仅接受 title、topic、agents、fileIds、imageMode、toolMode、instructions、lead、persona、relayIds 和 requireFull。请求编号由工具生成。');
  check(x.toolMode===undefined||['standard','image'].includes(x.toolMode),'toolMode 只支持 standard 或 image。');
  if(x.toolMode==='image'&&x.relayIds===undefined)x.relayIds=[];
  const lead=x.lead===undefined?(leadHint||'codex'):x.lead;
  check(names.includes(lead),'主 Agent 仅支持 codex、claude 或 gemini。');
  check(x.requireFull===undefined||typeof x.requireFull==='boolean','requireFull 只能为 true 或 false。');
  check(x.persona===undefined||typeof x.persona==='boolean','persona 只能为 true 或 false。');
  check(x.imageMode===undefined||x.imageMode==='original','确认发送原图时，将 imageMode 设为 original。');
  check(field(x.title??'',100) && field(x.topic,1200) && x.topic.trim(),
    'topic 必填，最多 1200 字。title 最多 100 字。');
  check(unique(x.agents,3,a=>names.includes(a)) && x.agents.length,'请选择 1 至 3 位不重复的成员。');
  check(x.instructions===undefined || object(x.instructions) &&
    Object.entries(x.instructions).every(([k,v])=>x.agents.includes(k) && field(v,1200)),
    'instructions 只能为已选成员填写分工，每份最多 1200 字。');
  check(x.fileIds===undefined || unique(x.fileIds,6,f=>fileId.test(f)),'最多选择 6 个不同的文件编号。');
  check(x.relayIds===undefined || unique(x.relayIds,6,f=>relayId.test(f)),'relayIds 必须是最多 6 个不重复的工作区原件编号。');
  check((x.fileIds?.length||0)+(x.relayIds?.length||0)<=6,'普通材料和工作区原件合计最多 6 份。');
  // Omission preserves legacy calls (server default Codex). An empty array
  // explicitly opts into receiving original files without sending any.
  const sendLead=x.lead!==undefined||leadHint||x.relayIds!==undefined||x.persona!==undefined;
  return {...x,...(sendLead?{lead}:{}),nonce:randomUUID()};
}
function upload(file){
  const failed='请选择受支持的本机普通文件，提供绝对路径。链接、网络路径及设备路径不受支持。';
  check(typeof file==='string' && path.isAbsolute(file) && !/^[/\\]{2}|[\x00-\x1f]/.test(file) &&
    !file.slice(2).includes(':') && !file.split(/[\\/]/).some(s=>s==='.'||s==='..'),failed);
  if(process.platform==='win32')check(/^[a-z]:[\\/]/i.test(file) &&
    !file.slice(3).split(/[\\/]/).some(s=>/[. ]$/.test(s) ||
      /^(?:con|nul|prn|aux|conin\$|conout\$|com\d|lpt\d)\s*(?:\.|$)/i.test(s.normalize('NFKC'))),failed);
  const name=path.basename(file).normalize('NFC');
  check(!name.startsWith('.') && name.length<=200 && !/[\p{Cc}\p{Cf}<>:"|?*]/u.test(name) &&
    /\.(txt|md|json|csv|html?|css|js|svg|gltf|png|jpe?g|webp|glb|pdf|zip)$/i.test(name),failed);
  try {
    const before=fs.lstatSync(file);
    check(before.isFile() && !before.isSymbolicLink() && before.nlink===1 &&
      path.relative(fs.realpathSync.native(file),file)==='',failed);
    check(before.size>0 && before.size<=MAX_FILE,'文件应非空且不超过 20 MiB。');
    const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
    try {
      const st=fs.fstatSync(fd);
      check(st.isFile() && st.dev===before.dev && st.ino===before.ino && st.nlink===1 && st.size===before.size,failed);
      const bytes=Buffer.alloc(st.size);
      for(let pos=0;pos<bytes.length;){
        const n=fs.readSync(fd,bytes,pos,bytes.length-pos,pos);
        check(n>0,failed);pos+=n;
      }
      check(fs.fstatSync(fd).mtimeMs===before.mtimeMs,failed);
      return {bytes,name};
    } finally { fs.closeSync(fd) }
  } catch(e) { throw e instanceof ClientError?e:new ClientError(failed) }
}
function checkedPng(file){
  check(typeof file==='string' && /\.png$/i.test(file),'此操作仅支持 .png 文件，未上传。');
  const {name,bytes}=upload(file);
  try {
    const prepared=preparePngUpload(bytes);
    return {name,bytes:prepared.bytes,info:prepared.info};
  } catch(e) {
    throw new ClientError('PNG 校验失败，未上传。'+(e.public===true?safeNote(e.message):'请检查文件是否完整。'));
  }
}
function summary(task,details=false){
  check(object(task) && typeof task.id==='string' && taskId.test(task.id) && [...states,'paused','partial'].includes(task.status) &&
    Array.isArray(task.jobs) && task.jobs.length && unique(task.jobs.map(j=>j?.agent),3,a=>names.includes(a)));
  const tasks=pick(task,['id','title','status','archived','createdAt','updatedAt']);
  check((task.lead===undefined||names.includes(task.lead))&&(task.persona===undefined||typeof task.persona==='boolean'));
  tasks.lead=task.lead||'codex';
  if(task.requireFull===true)tasks.requireFull=true;
  tasks.persona=task.persona===true;
  if(task.relayIds!==undefined){
    check(unique(task.relayIds,6,f=>relayId.test(f))&&(task.fileIds?.length||0)+task.relayIds.length<=6);
    tasks.relayIds=task.relayIds;
  }
  tasks.url=origin+'/'+(process.env.AI_HUB_PROJECT?'?project='+process.env.AI_HUB_PROJECT:'')+'#'+task.id;
  if(details)tasks.fileIds=task.fileIds;
  if(task.toolMode==='image')tasks.toolMode='image';
  tasks.jobs=task.jobs.map(j=>{
    check(states.includes(j.status));
    const item=pick(j,['agent','status','runId','outputId']);
    if(details){
      Object.assign(item,pick(j,['model','source','startedAt','endedAt','text']));
      if(j.requireFull===true)item.requireFull=true;
      if(j.blockedBeforeDispatch===true)item.blockedBeforeDispatch=true;
      if(Array.isArray(j.readEvidence)&&j.readEvidence.length<=6&&j.readEvidence.every(e=>e&&['file','workspace'].includes(e.source)&&['inline','pages','full-v1'].includes(e.mode)&&Number.isSafeInteger(e.index)&&e.index>0&&e.index<=6&&Number.isSafeInteger(e.bytes)&&e.bytes>0))
        item.readEvidence=j.readEvidence.map(({source,index,bytes,mode})=>({source,index,bytes,mode}));
      for(const [k,keys] of [['usage',['input','output','cached']],['textEstimate',['input','output','context','repeat']]]){
        if(object(j[k])&&keys.every(key=>Number.isSafeInteger(j[k][key])&&j[k][key]>=0))item[k]=pick(j[k],keys)
      }
      if(Array.isArray(j.supplements)&&j.supplements.length){
       item.supplements=j.supplements.map(s=>pick(s,['runId','report','time','note','fileIds','relayIds','removeFileIds','removeRelayIds','requireFull','usage']));
       item.effectiveFileIds=j.effectiveFileIds;item.effectiveRelayIds=j.effectiveRelayIds;
      }
      if(j.agent==='codex'&&object(j.toolCounts)){
        const counts=Object.entries(j.toolCounts).filter(([k,n])=>['hub_calculate','hub_find','hub_read_page'].includes(k)&&Number.isSafeInteger(n)&&n>0);
        if(counts.length)item.toolCounts=Object.fromEntries(counts)
      }
      if(j.agent==='codex'&&Array.isArray(j.pageReads)&&j.pageReads.length<=6&&j.pageReads.every(r=>r&&Number.isSafeInteger(r.index)&&r.index>=1&&r.index<=6&&
        Number.isSafeInteger(r.size)&&r.size>0&&Number.isSafeInteger(r.through)&&r.through>=0&&r.through<=r.size))
        item.pageReads=j.pageReads.map(({index,size,through})=>({index,size,through}));
      if(j.toolReceipt)item.toolReceipt={name:safeNote(j.toolReceipt.name),status:safeNote(j.toolReceipt.status),detail:safeNote(j.toolReceipt.detail)};
      item.note=safeNote(j.note);item.error=j.error?safeNote(j.error):'';
    }
    return item;
  });
  return tasks;
}
function metadata(file){
  check(object(file) && typeof file.id==='string' && fileId.test(file.id));
  return pick(file,['id','name','kind','size','owner','taskId','runId','createdAt','sha256','width','height']);
}

async function run(args,{request=fetch,input=process.stdin,log=console.log,wait=sleep,leadHint=process.env.AI_HUB_LEAD}={}){
  const {command,id,agent,file,normalizePng}=parse(args);
  const output=value=>{log(JSON.stringify(value));return value};
  if(command==='check-png')return output(checkedPng(file).info);
  const project=process.env.AI_HUB_PROJECT||'home';
  check(/^(home|p-[0-9a-f]{16})$/.test(project),'项目编号格式无效。');
  const task=command==='create'?await createInput(input,leadHint):null;
  // Inspect the selected PNG once. Do not reopen it after checking or post the original tail.
  let png;
  if(command==='upload' && (normalizePng || /\.png$/i.test(file))){
    png=checkedPng(file);
    check(!png.info.trailingBytes || normalizePng,
      'PNG 结束标记 IEND 后有 '+png.info.trailingBytes+' 字节，未上传，原文件未改动。确认只上传去掉尾部的副本后，请使用 upload <本机文件绝对路径> --normalize-png。');
  }
  let key;
  async function api(endpoint,post,name){
    const headers={Origin:origin,'X-AI-Hub-Panel':'2'};
    const opts={method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(name?30000:6000)};
    if(post){
      check(typeof key==='string' && /^[a-f0-9]{64}$/.test(key),'V2 授权无效，未投递。');
      headers['X-AI-Hub-Token']=key;
      headers['Content-Type']=name?'application/octet-stream':'application/json';
      if(name)headers['X-AI-Hub-Name']=encodeURIComponent(name);
      opts.method='POST';opts.body=name?post:JSON.stringify(post);
      check(name || Buffer.byteLength(opts.body)<=48000,'任务 JSON 过大。');
    }
    try {
      const url=origin+(project==='home'?endpoint:endpoint.replace(/^\/api\//,'/api/p/'+project+'/'));
      const res=await request(url,opts);
      check(!res.redirected && (!res.url||res.url===url),post?uncertain:invalid);
      if(!res.ok){
        if(res.status===403)throw new ClientError('V2 身份校验失败，请核对后台状态。');
        if(!post && res.status===404)throw new ClientError(missing);
        if(post && res.status>=400 && res.status<500)
          throw new ClientError('V2 拒绝了本次请求，请核对任务状态、文件和参数。未自动重发。');
        throw new ClientError(post?uncertain:invalid);
      }
      return await res.json();
    } catch(e) {
      if(e instanceof ClientError)throw e;
      throw new ClientError(post?uncertain:'无法读取本机 V2 服务，请检查后台、目录和连接。');
    }
  }
  const health=await api('/health');
  check(health?.app==='ai-studio-v21' && health.rootHash===rootHash,
    '本机端口对应的服务或目录不是这份 V2，已停止。');
  async function get(){
    const result=await api('/api/tasks/'+id);
    check(result?.id===id);
    return summary(result,true);
  }
  if(command==='show')return output(await get());
  if(command==='watch'){
    let last='';
    const deadline=Date.now()+15*60*1000;
    while(true){
      const row=await get();
      if(!['running','queued'].includes(row.status))return output({event:'snapshot',...row});
      const progress={event:'progress',id,status:row.status,jobs:row.jobs.map(j=>pick(j,['agent','status','runId','note']))};
      const current=JSON.stringify(progress);
      if(current!==last){log(current);last=current}
      if(Date.now()>=deadline)return output({event:'watch-timeout',id,status:row.status});
      await wait(1200);
    }
  }
  if(command==='connection'){
    const flags=await api('/api/onboarding'),agents={};
    check(typeof health.active==='boolean');
    for(const name of names){
      const a=flags?.[name];check(typeof a?.online==='boolean');
      agents[name]={online:a.online,vision:a.vision===true,relay:a.relay===true,nativeImage:a.nativeImage===true};
    }
    return output({online:true,active:health.active,agents,...(flags.attention?.length?{attention:flags.attention}:{})});
  }
  const state=await api('/api/state');
  check(object(state));
  if(command==='projects')return output(state.projects);
  if(command==='session')return output(state.reviews.find(r=>r.id===id)||null);
  if(command==='review'){
    check(!input.isTTY,'请从标准输入传入动作 JSON。');let raw='';
    input.setEncoding('utf8');
    for await(const piece of input){raw+=piece;check(raw.length<=6000,'参数过长。')}
    let data;try{data=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw new ClientError('请输入有效 JSON。')}
    check(object(data)&&['start','resume','pause','stop','note','followup','retry'].includes(data.action),'评审操作无效。');
    if(['resume','followup'].includes(data.action))check(Object.hasOwn(data,'expectedId'),'请先用 session 核对评审，再传入 expectedId，值为该阶段的 currentId。');
    key=state.key;return output(await api('/api/review',{nonce:randomUUID(),...data,id}))
  }
  if(command==='status'){
    const agents={};
    for(const name of names){
      const a=state.agents?.[name];check(typeof a?.online==='boolean');
      agents[name]={online:a.online,vision:a.vision===true,relay:a.relay===true,...(typeof a.nativeImage==='boolean'?{nativeImage:a.nativeImage}:{}),reason:safeNote(a.reason),model:a.model?safeNote(a.model):null};
    }
    return output({online:true,...(state.attention?.length?{attention:state.attention}:{}),...(typeof state.rulesEnabled==='boolean'?{rulesEnabled:state.rulesEnabled}:{}),active:!!health.active,classic:state.classic,agents});
  }
  if(command==='list'){check(Array.isArray(state.tasks));return output(state.tasks.map(t=>summary(t)))}
  if(command==='files'){check(Array.isArray(state.files));return output(state.files.map(metadata))}
  key=state.key;
  if(command==='upload'){
    const {bytes,name}=png||upload(file);
    const result=await api('/api/files',bytes,name);
    check(result?.name===name && result.size===bytes.length && fileId.test(result.id) &&
      result.sha256===createHash('sha256').update(bytes).digest('hex'),uncertain);
    const receipt=metadata(result);
    if(png?.info.trailingBytes)receipt.png=png.info;
    return output(receipt);
  }
  let result;
  if(command==='create'){
    result=await api('/api/tasks',task);
    check(Array.isArray(result?.jobs) && result.jobs.length===task.agents.length &&
      result.jobs.every(j=>task.agents.includes(j?.agent)) &&
      (task.lead===undefined||task.lead===result.lead) &&
      (task.persona===undefined||task.persona===result.persona) && (task.toolMode!=='image'||result.toolMode==='image') &&
      JSON.stringify(task.relayIds)===JSON.stringify(result.relayIds),uncertain);
  }else{
    const control={action:command,id};
    if(command==='retry'){
      const last=await get(),job=last.jobs.find(j=>j.agent===agent);
      check(!last.archived && job && ['error','interrupted','stopped'].includes(job.status) &&
        runId.test(job.runId),'只能重试指定任务中失败、已中断或停止的成员。');
      Object.assign(control,{agent,runId:job.runId});
    }
    result=await api('/api/action',control);
    check(result?.id===id,uncertain);
  }
  let receipt;
  try { receipt=summary(result) } catch { throw new ClientError(uncertain) }
  return output(receipt);
}
module.exports={parse,run,createInput,upload,checkedPng,metadata,summary,safeNote,ClientError};
if(require.main===module)run(process.argv.slice(2)).catch(e=>{
  console.error(e instanceof ClientError?e.message:'V2 命令未完成，请核对面板状态。');
  process.exitCode=1;
});
