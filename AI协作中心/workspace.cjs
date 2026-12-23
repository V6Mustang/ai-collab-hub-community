'use strict';
const fs=require('node:fs'),p=require('node:path'),{randomUUID}=require('node:crypto');
const {Files}=require('./files.cjs'),{Queue}=require('./queue.cjs'),{Reviews}=require('./review.cjs');
const {Marks}=require('./marks.cjs'),{Spaces}=require('./spaces.cjs'),{stageImages}=require('./image-stage.cjs');
const {createRelay,leads}=require('./relay.cjs');
const {voiceCue}=require('./personas.cjs');
const fail=(ok,s)=>{if(!ok)throw Object.assign(new Error(s),{public:true})};
const agents=['codex','claude','gemini'];
const active=s=>['queued','running','paused'].includes(s);
const pending=r=>r&&['running','paused','error'].includes(r.status);
const chop=(s,n)=>s.length<=n?s:s.slice(0,Math.max(0,n-5)).replace(/[\ud800-\udbff]$/,'')+'…[节选]';
function modelSettings(root){
 const file=p.join(root,'models.json');
 const validate=({model='',effort='low'})=>{
  fail(typeof model==='string'&&(!model||/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,84}$/.test(model))&&['low','medium','high','xhigh'].includes(effort),'请填写有效的模型 ID 与推理强度。');
  return {model,effort}
 };
 let value={model:'',effort:'low'};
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
 function get(id){
  const meta=spaces.get(id,{summary:true});
  if(runtimes.has(id))return runtimes.get(id);
  const dir=spaces.directory(id),files=new Files(dir),models=modelSettings(dir);
  const relay=createRelay({dir,id,bases,onChange});
  const marks=new Marks({root:dir,files,onChange});
  const run=async arg=>{
   let staged;
   locks.add(arg.agent);
   try{
    if(arg.toolMode==='image')rules.validate(arg.toolMode,[arg.agent],drivers.agents());
    const policy=rules.prompt(arg.toolMode);
    const hasImages=arg.files.some(f=>f.kind==='image');
    if(hasImages){
     fail(arg.imageMode==='original','请明确授权发送原图。');
     staged=stageImages(files,arg.files)
    }
    const sent=staged?.files||arg.files;
    let material=sent;
    // Keep all review and project instructions. Divide the remaining budget fairly among longer sources.
    if((arg.context||policy)&&arg.agent!=='codex'){
     let left=Math.min(4800,6930-policy.length-arg.context.length-arg.instruction.length-sent.reduce((n,f)=>n+Math.min(110,f.name.length)+30,0));
     fail(left>=sent.length*45,'本轮上下文过长，请减少附件或缩短分工。');
     material=sent.map(f=>({...f}));
     let count=material.length;
     for(const row of [...material].sort((a,b)=>a.text.length-b.text.length)){
      const n=Math.floor(left/count--);
      if(row.text.length>n){row.text=chop(row.text,n);row.truncated=true}
      left-=row.text.length
     }
    }
    const transfer=arg.relayIds===undefined?undefined:await relay.prepare(arg);
    const cue=arg.persona?voiceCue(arg.agent):'';
    const result=await drivers.run({...arg,policy,files:material,modelChoice:models.get(),relay:transfer,voice:cue});
    if(hasImages&&!arg.signal.aborted&&result?.text){
     try{marks.ingest({agent:arg.agent,taskId:arg.taskId,runId:arg.runId,files:arg.files,text:result.text})}
     catch{console.warn('Could not index drawing notes')}
    }
    return result
   }finally{staged?.cleanup();locks.delete(arg.agent)}
  };
  const queue=new Queue({root:dir,files,run,online:a=>online(a)&&!locks.has(a),onChange});
  const checkMembers=team=>{
   const project=spaces.get(id,{summary:true});
   fail(!project.archived,'项目已归档，请先恢复。');
   fail(Array.isArray(team)&&team.every(a=>project.members.includes(a)),'请选择本项目的成员。');
  };
  const create=input=>{
   checkMembers(input.agents);
   const lead=input.lead??'codex',persona=input.persona??relay.persona;
   fail(leads.includes(lead)&&typeof persona==='boolean','请选择有效的主 Agent 和人设模式。');
   const fileIds=input.fileIds||[];
   if(input.relayIds!==undefined){
    const items=relay.resolve(input.relayIds);
    fail(items.length+fileIds.length<=6,'原件和普通材料合计最多 6 份。');
   }
   fail(Array.isArray(fileIds)&&fileIds.length<=6,'最多 6 份材料。');
   const memory=spaces.context(id);
   const pictures=fileIds.map(k=>files.get(k)).filter(f=>f.kind==='image');
   const guidance=pictures.length?marks.prompt(pictures,900):'';
   const inputs=Object.fromEntries(input.agents.map(a=>{
    const prior=input.contexts?.[a]||'';
    const context=[memory&&'【本项目已确认信息】\n'+chop(memory,900),prior&&'【本轮评审材料，仅作参考】\n'+chop(prior,3200),guidance&&chop(guidance,950)].filter(Boolean).join('\n');
    return [a,context]
   }));
   return queue.create({...input,inputs,lead,persona})
  };
  const act=data=>{
   // A finished task may outlive its recipients' project membership.
   if(data.action==='retry')checkMembers([data.agent]);
   return queue.act(data)
  };
  const facade={create,checkMembers,list:()=>queue.list(),get:id=>queue.get(id),act,get unreadable(){return queue.unreadable}};
  const reviews=new Reviews({root:dir,queue:facade,files,onChange});
  const busy=()=>queue.list().some(t=>active(t.status))||reviews.list().some(r=>['running','paused'].includes(r.status));
  const api={id,files,relay,queue,marks,reviews,models,create,busy,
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
   control(data){
    const t=queue.get(data.id);
    fail(!t.review,'请从评审主任务控制所有阶段。');
    fail(!pending(reviews.get(t.id)),'请先完成或停止交叉评审。');
    return act(data)
   },
   canRemove(fid){return !queue.list().some(t=>t.fileIds.includes(fid)&&(active(t.status)||pending(reviews.get(t.id))))}
  };
  runtimes.set(id,api);return api
 }
 for(const project of spaces.list())get(project.id);
 return {spaces,rules,get,busy:()=>[...runtimes.values()].some(rt=>rt.busy()),
  close(){for(const rt of runtimes.values())rt.queue.shutdown()},
  pump(){for(const rt of runtimes.values()){rt.queue.pump();rt.reviews.tick()}}}
}
module.exports={createWorkspace};
