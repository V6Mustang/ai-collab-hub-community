'use strict';
const fs=require('node:fs'),p=require('node:path'),{randomUUID,createHash}=require('node:crypto');
const {Files}=require('./files.cjs'),{Queue,offlineRequest,IncompleteMaterial}=require('./queue.cjs'),{Reviews}=require('./review.cjs');
const {Marks}=require('./marks.cjs'),{Spaces}=require('./spaces.cjs'),{stageImages}=require('./image-stage.cjs');
const {createRelay,leads}=require('./relay.cjs');
const {Flows}=require('./autonomy.cjs');
const {voiceCue}=require('./personas.cjs');
const fail=(ok,s)=>{if(!ok)throw Object.assign(new Error(s),{public:true})};
const agents=['codex','claude','gemini'];
const active=s=>['queued','running','paused'].includes(s);
const pending=r=>r&&['running','paused','error'].includes(r.status);
const chop=(s,n)=>s.length<=n?s:s.slice(0,Math.max(0,n-5)).replace(/[\ud800-\udbff]$/,'')+'…[节选]';
function modelSettings(root){
 const file=p.join(root,'models.json');
 const validate=({model='',effort=''})=>{
  fail(typeof model==='string'&&(!model||/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,84}$/.test(model))&&['','low','medium','high','xhigh'].includes(effort),'请填写有效的模型 ID 与推理强度。');
  return {model,effort}
 };
 let value={model:'',effort:''};
 if(fs.existsSync(file)){
  const st=fs.lstatSync(file);fail(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<1024,'模型配置异常。');
  value=validate(JSON.parse(fs.readFileSync(file,'utf8')))
 }
 return {get:()=>value,set:data=>{
  const next=validate(data),tmp=file+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600});fs.renameSync(tmp,file);value=next;return next
 }}
}
function createWorkspace({root,onChange,drivers,online,bases}){
 const rules=require('./harness.cjs').createRules(root);
 const spaces=new Spaces({root,onChange}),runtimes=new Map(),locks=new Set();
 // Rotate a connected agent between runnable projects. Each queue keeps its
 // own FIFO, and an archived, paused or empty queue cannot hold a slot.
 const previous=new Map();
 function slot(id,agent){
  if(locks.has(agent))return false;
  if(runtimes.size<2||!previous.has(agent))return true;
  const ids=[...runtimes.keys()],last=ids.indexOf(previous.get(agent));
  for(let i=1;i<=ids.length;i++){
   const candidate=ids[(last+i)%ids.length];
   if(candidate===id)return true;
   if(runtimes.get(candidate).queue.waitingFor(agent))return false
  }
  return true
 }
 function get(id){
  const meta=spaces.get(id,{summary:true});
  if(runtimes.has(id))return runtimes.get(id);
  const dir=spaces.directory(id),files=new Files(dir),models=modelSettings(dir);
  const relay=createRelay({dir,id,bases,onChange});
  const marks=new Marks({root:dir,files,onChange});
  const handoff=drivers.manualHandoff?require('./town-handoff.cjs').createHandoff(id,onChange):null;
  let desk;
  const town=()=>desk??=require('./town-desk.cjs').createDesk({rt:api,spaces,dir,notify:onChange,online,drivers,handoff});
  const publication=(scope,english=false)=>(desk||fs.existsSync(p.join(dir,'town-mail.sqlite')))?town().feed(scope,english):'';
  const run=async arg=>{
   let staged;
   locks.add(arg.agent);previous.set(arg.agent,id);
   try{
    if(arg.toolMode==='image')rules.validate(arg.toolMode,[arg.agent],drivers.agents());
    const policy=rules.prompt(arg.toolMode);
    const hasImages=arg.files.some(f=>f.kind==='image');
    if(hasImages){
     fail(arg.imageMode==='original','请明确授权发送原图。');
     staged=stageImages(files,arg.files)
    }
    const sent=staged?.files||arg.files;
    let transfer;
    if(arg.relayIds!==undefined){
     try{transfer=await relay.prepare(arg)}
     catch(e){throw Object.assign(e,{blockedBeforeDispatch:true})}
    }
    arg.signal.throwIfAborted();
    const cue=arg.persona?voiceCue(arg.agent):'';
    if(arg.taskId){
      const ref=flows.owner(arg.taskId)||queue.summaries(arg.taskId)[0]?.review?.rootId||arg.taskId;
      const mail=publication(ref);
      if(mail)arg={...arg,context:[arg.context,mail].filter(Boolean).join('\n')};
    }
    const result=await drivers.run({...arg,offline:offlineRequest(arg.topic),policy,files:sent,modelChoice:models.get(),relay:transfer,voice:cue});
    if(hasImages&&!arg.signal.aborted&&result?.text){
     try{marks.ingest({agent:arg.agent,taskId:arg.taskId,runId:arg.runId,files:arg.files,text:result.text})}
     catch{console.warn('Could not index drawing notes')}
    }
    return result
   }finally{try{staged?.cleanup()}finally{locks.delete(arg.agent)}}
  };
  // Check only the recipient's merged inputs. IDs resolve in this project's
  // stores; no caller-supplied path, instruction, permission or driver option.
  const validate=(t,j,{files:rows,relayIds,requireFull,imageMode,context},patch)=>{
   const caps=drivers.agents?.()[j.agent];
   if(caps?.textOnly)fail(!rows.length&&relayIds===undefined&&!requireFull&&!imageMode&&!t.toolMode,
    '此自动连接仅收发文字。请选择纯文字任务。Text only. Remove attachments and tools.');
   const photos=rows.filter(f=>f.kind==='image');
   if(photos.length){
    fail(imageMode==='original'&&caps?.vision===true,'看图连接未就绪或未明确授权原图。');
    fail(!photos.some(f=>patch?.fileIds?.includes(f.id))||patch.imageMode==='original','新增图片请明确授权发送原图。')
   }
   if(patch){
    fail(!patch.imageMode||photos.some(f=>patch.fileIds?.includes(f.id)),'仅新增图片时可授权原图。');
    fail(rows.every(f=>!patch.fileIds?.includes(f.id)||(files.get(f.id).owner==='user'&&['text','image'].includes(f.kind))),
     '普通补料仅支持本项目用户上传的文本和图片，其他格式或已有交件请用工作区原件。')
   }
   if(relayIds?.length){
    fail(drivers.agents?caps?.relay===true:online(j.agent),'成员工作区连接尚未就绪，未派发。');
    relay.resolve(relayIds)
   }
   if(requireFull){
    fail(caps?.fullContext!==false,'该成员的全文校验连接未就绪，未派发。');
    try{
     const inputs=relay.forCheck(relayIds||[]);
     return require('./full-read.cjs').preflight({agent:j.agent,files:rows,context,relay:{inputs},requireFull,verify:true}).evidence
    }catch(e){
     if(e instanceof IncompleteMaterial)fail(false,e.report);
     throw e
    }
   }
  };
  const queue=new Queue({root:dir,files,run,validate,recover:drivers.recover?.bind(drivers),online,slot:a=>slot(id,a),onChange});
  const checkMembers=team=>{
   const project=spaces.get(id,{summary:true});
   fail(!project.archived,'项目已归档，请先恢复。');
   fail(Array.isArray(team)&&team.every(a=>project.members.includes(a)),'请选择本项目的成员。');
  };
  const create=input=>{
   checkMembers(input.agents);
   fail(input.toolMode!=='image'||!offlineRequest(input.topic),'已指定禁止联网，无法请求原生生图。');
   const lead=input.lead??'codex',persona=input.persona??relay.persona;
   fail(leads.includes(lead)&&typeof persona==='boolean','请选择有效的主 Agent 和人设模式。');
   const fileIds=input.fileIds||[];
   if(input.relayIds!==undefined){
    const items=relay.resolve(input.relayIds);
    fail(items.length+fileIds.length<=6,'原件和普通材料合计最多 6 份。');
   }
   fail(Array.isArray(fileIds)&&fileIds.length<=6,'最多 6 份材料。');
   fail(!input.requireFull||(!input.review&&!input.reviewPlan&&!input.imageMode&&!input.toolMode&&(fileIds.length||input.relayIds?.length)),'全文校验需要文本附件，不能用于评审或生图。');
   if(fileIds.length&&!input.requireFull)fail(!files.describe(fileIds).some(row=>row.truncated),'普通材料超过 96,000 个 UTF-16 单位，未投递。请拆分材料或用工作区原件。');
   const memory=input.omitMemory?'':spaces.context(id);
   const pictures=fileIds.map(k=>files.get(k)).filter(f=>f.kind==='image');
   const guidance=pictures.length?marks.prompt(pictures,260000):'';
   const inputs=Object.fromEntries(input.agents.map(a=>{
    const prior=input.contexts?.[a]||'';
    fail(typeof prior==='string'&&prior.length<=240000,'本轮协作记录超过 240,000 个 UTF-16 单位，未投递。请拆分任务。');
    const context=[memory,prior,guidance].filter(Boolean).join('\n');
    fail(context.length<=260000,'本轮上下文超过 260,000 个 UTF-16 单位，未投递。请检查项目记忆、决策和标注，或拆分任务。');
    return [a,context]
   }));
   return queue.create({...input,inputs,lead,persona})
  };
  const act=data=>{
   // A finished task may outlive its recipients' project membership.
   if(['retry','supplement'].includes(data.action))checkMembers([data.agent]);
   return queue.act(data)
  };
  const facade={create,checkMembers,list:()=>queue.list(),get:id=>queue.get(id),act,get unreadable(){return queue.unreadable}};
  const reviews=new Reviews({root:dir,queue:facade,files,onChange});
  const flows=new Flows({root:dir,relay,relayReady:a=>drivers.agents?drivers.agents()[a]?.relay===true:online(a),queue:{...facade,request:(...args)=>queue.request(...args)},onChange});
  let twins,pool;
  function sessionService(){
   if(!pool){
    const adapters={
     ...handoff?.adapters,
     ...(drivers.twins?{gemini:{...drivers.twins,name:'Gemini',max:6}}:{}),
     ...(drivers.sessionCodex&&!drivers.sessionAdapters?.codex?{codex:require('./sessions-codex.cjs').adapter(drivers.sessionCodex,models.get)}:{}),
     ...drivers.sessionAdapters
    };
    pool=require('./sessions.cjs').createSessions({dir,project:id,adapters,changed:onChange,publication,
     saveFinal:drivers.townDelivery?r=>require('./town-delivery.cjs').deliver(files,r):undefined,
     transfers:require('./session-files.cjs').createTransfers({files,rules}),beforeDispatch:drivers.beforeDispatch,
     summary:()=>spaces.get(id,{summary:true}),memory:()=>spaces.context(id),preference:()=>rules.prompt('standard')})
   }
   return pool
  }
  const pairService=()=>twins??=require('./twins.cjs').createTwins({dir,project:id,changed:onChange,driver:drivers.twins||{status:()=>({online:false}),run:async()=>{throw Error('No twin adapter')}}});
  const busy=()=>!!desk?.busy()||!!pool?.busy()||!!twins?.busy()||flows.busy()||queue.active()||reviews.pendingPlan||reviews.list().some(r=>['running','paused'].includes(r.status));
  const api={id,town,sessions:sessionService,twins:pairService,closeTwins(){desk?.close();pool?.close();twins?.close();handoff?.close()},flows,files,relay,queue,marks,reviews,models,create,busy,
   summary:()=>spaces.get(id,{summary:true}),
   changed(data){
    const {action}=data;
    if(['archive','members','model'].includes(action))fail(!busy()&&!reviews.list().some(pending),'请先完成或停止当前项目的活动任务与评审。');
    if(action==='model'){const r=models.set(data);onChange();return r}
    if(action==='compare')return spaces.compare(id,data.leftId,data.rightId);
    if(action==='decision'&&data.stepId!=null){
     const step=queue.get(data.stepId),r=reviews.get(step.review?.rootId);
     fail(r?.status==='done'&&r.currentId===data.stepId&&Number.isSafeInteger(data.questionIndex)&&!!r.decisions[data.questionIndex],'评审已改变，请重新选择待决问题。')
    }
    if(action==='saveVersion'&&data.taskId){
     const t=queue.get(data.taskId),j=t.jobs.find(j=>j.agent===data.agent);
     fail(j?.status==='done'&&j.text,'只能保存已完成的成员成果。');
     const parent=t.review?.rootId||t.id;
     const fallback=chop(queue.get(parent).title,74)+' · '+j.agent;
     return spaces.saveVersion(id,{title:data.title?.trim()||fallback,text:j.text,taskId:t.id,agent:j.agent,runId:j.runId})
    }
    if(action==='create')return spaces.act(data);
    return spaces.act({...data,id})
   },
   supplement(data){
    const allowed=['action','id','taskId','agent','runId','nonce','note','fileIds','relayIds','removeFileIds','removeRelayIds','imageMode','requireFull','lang'];
    fail(data&&typeof data==='object'&&Object.keys(data).every(k=>allowed.includes(k))&&
     (data.action===undefined||data.action==='supplement')&&[undefined,'en','zh'].includes(data.lang)&&
     typeof data.nonce==='string'&&/^[a-f0-9-]{24,64}$/i.test(data.nonce)&&agents.includes(data.agent)&&
     typeof data.runId==='string'&&/^r-[a-f0-9]{16}$/.test(data.runId),'请核对原任务、补料参数和本次请求编号。');
    checkMembers([data.agent]);
    const t=queue.get(data.taskId),owner=flows.owner(t.id);
    fail(!flows.fault&&data.id===(owner||t.id)&&!t.review&&!t.reviewPlan&&!t.toolMode&&!reviews.get(t.id)&&!reviews.isPending(t.id),
     '请确认原单和所属流程。交叉评审、生图和异常流程暂不支持原单补料。');
    // Field order and omitted "action" must not turn a retransmission into a new operation.
    const patch={action:'supplement'};
    for(const k of allowed.slice(1))if(data[k]!==undefined)patch[k]=data[k];
    if(owner)return flows.act(patch);
    const {nonce,runId,agent}=patch;
    const digest=createHash('sha256').update(JSON.stringify(patch)).digest('hex');
    return act({id:t.id,action:'supplement',agent,runId,patch,receipt:{nonce,digest,equivalent:null,retryOf:{agent,runId}}})
   },
   control(data){
    fail(data.action!=='supplement','请从补料入口指定任务。');
    const t=queue.get(data.id);
    const flowId=flows.owner(data.id);
    if(flowId)fail(['done','stopped'].includes(flows.get(flowId).status)&&['archive','restore'].includes(data.action),'请在自主协作中管理步骤。');
    fail(!t.review,'请从评审主任务控制所有阶段。');
    fail(!pending(reviews.get(t.id)),'请先完成或停止交叉评审。');
    return act(data)
   },
   canRemove(fid){return !pool?.usingFile(fid)&&!flows.usingFile(fid)&&!queue.list().some(t=>(t.fileIds.includes(fid)||t.jobs.some(j=>j.effectiveFileIds?.includes(fid)))&&(active(t.status)||pending(reviews.get(t.id))))}
  };
  runtimes.set(id,api);return api
 }
 for(const project of spaces.list())get(project.id);
 return {spaces,rules,get,busy:()=>[...runtimes.values()].some(rt=>rt.busy()),
  close(){for(const rt of runtimes.values()){rt.closeTwins();rt.flows.close();rt.queue.shutdown()}},
  pump(){for(const rt of runtimes.values()){rt.queue.pump();rt.reviews.tick();rt.flows.tick()}}}
}
module.exports={createWorkspace};
