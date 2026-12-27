'use strict';
// Read a single, explicit turn from the official CLI. Never attach to a
// shared server, use a desktop conversation or expose the prompt in argv.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const {spawn,execFile}=require('node:child_process');
const {IncompleteMaterial}=require('./queue.cjs');
const tool=require('./town-setup.cjs');
const models=Object.freeze({claude:'claude-sonnet-5-5-medium',gemini:'gemini-4-neon-medium'});
const names={claude:'Claude',gemini:'Gemini'};
const settings=JSON.stringify({
 permissions:{deny:['read_file(*)','write_file(*)','read_url(*)','execute_url(*)','command(*)','unsandboxed(*)','mcp(*)']},
 toolPermission:'strict',allowNonWorkspaceAccess:false,sharedServer:'off',useG1Credits:false,modelProvider:'',disableSlashCommands:true
});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const random=()=>randomBytes(16).toString('hex');
const fingerprint=id=>createHash('sha256').update(id).digest('hex').slice(0,8);
const error=message=>Object.assign(Error(message),{public:true});
const check=(v,m)=>{if(!v)throw error(m)};
const early='未能确认指定的模型与独立会话，未发送任务。Could not verify this model. Nothing sent.';
const late='未收到完整回执，可能已经计费。请核对后再决定，未自动重发。Delivery uncertain. No retry.';
const badInput='当前连接仅接收文字，请移除附件与工具。This connection accepts text only.';
const busy='该成员已有请求，请稍后再试。本次未发送。This member is busy. Nothing sent.';
function cleanEnv(){
 const env={};
 for(const k of ['SystemRoot','WINDIR','USERPROFILE','HOME','HOMEDRIVE','HOMEPATH','LOCALAPPDATA','APPDATA','PROGRAMDATA','TEMP','TMP','LANG','USERNAME','USERDOMAIN','PATHEXT','PROGRAMFILES','COMSPEC','HTTPS_PROXY','HTTP_PROXY','NO_PROXY'])
  if(process.env[k])env[k]=process.env[k];
 if(env.SystemRoot)env.PATH=path.join(env.SystemRoot,'System32')+';'+env.SystemRoot;
 return env
}
function empty(){return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'town-text-')))}
function dispose(cwd){
 // Only remove our own empty working folder. Never recurse into unexpected data.
 try{if(cwd&&/^town-text-\w{6}$/.test(path.basename(cwd))&&path.relative(fs.realpathSync.native(os.tmpdir()),path.dirname(cwd))===''&&
  !fs.lstatSync(cwd).isSymbolicLink()&&fs.realpathSync.native(cwd)===cwd)fs.rmdirSync(cwd)}catch{}
}
function probe(file,args,cwd){
 return new Promise(resolve=>execFile(file,args,{cwd,env:cleanEnv(),windowsHide:true,shell:false,timeout:45000,maxBuffer:128*1024},
  (err,out)=>resolve(err?null:out)))
}
async function inventory(){
 const file=await tool.verify(),cwd=empty();
 try{
  if(await probe(file,['login','--status'],cwd)===null)return {reason:'请先登录 Antigravity。Sign in to Antigravity.'};
  const raw=await probe(file,['models'],cwd);
  if(!raw)return {reason:'暂时无法读取模型列表。Model list unavailable.'};
  return {ids:new Set(raw.split(/\r?\n/).map(l=>l.trim().split(/\s+/)[0]))}
 }finally{dispose(cwd)}
}
function command(model,conversation){
 const args=['--no-server','--disable-slash-commands','--model',model,'--input-format','stream-json',
  '--output-format','stream-json','--print-timeout','200s','--settings',settings];
 if(conversation)args.push('--conversation',conversation);
 return args
}
function turn({file,cwd,model,conversation,priorTurns=0,question,signal,onSent,claim,spawnCli=spawn,timeout=235000}){
 signal.throwIfAborted();
 check(Object.values(models).includes(model)&&(!conversation||uuid(conversation))&&
  Number.isSafeInteger(priorTurns)&&priorTurns>=0&&priorTurns<64&&!!conversation===(priorTurns>0),early);
 return new Promise((resolve,reject)=>{
  let cli;
  try{cli=spawnCli(file,command(model,conversation),{cwd,env:cleanEnv(),windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']})}
  catch{return reject(error(early))}
  let id='',sent=false,accepted=false,result,buffer='',total=0,finished=false;
  const abort=()=>fail(),timer=setTimeout(abort,timeout);
  signal.addEventListener('abort',abort,{once:true});
  function cleanup(){finished=true;clearTimeout(timer);signal.removeEventListener('abort',abort)}
  function fail(){
   if(finished)return;
   cleanup();try{cli.kill()}catch{}
   reject(signal.aborted?signal.reason:error(sent?late:early))
  }
  function receive(line){
   if(finished||!line.trim())return;
   const e=JSON.parse(line);
   if(result||signal.aborted)return fail();
   if(!id){
    const a=e.init;
    if(e.event!=='init'||!uuid(e.conversation_id)||a?.model!==model||a.permission_mode!=='strict'||
       typeof a.cwd!=='string'||!path.isAbsolute(a.cwd)||path.relative(cwd,a.cwd)||
       (conversation&&conversation!==e.conversation_id))return fail();
    id=e.conversation_id;
    // Reserve the new conversation before any private text crosses the boundary.
    claim(id);
    sent=true;
    cli.stdin.end(JSON.stringify({event:'user',message:{content:question}})+'\n');
    return
   }
   if(e.event==='step_update'){
    const step=e.step_update;
    if(!step||step.conversation_id!==id||step.step_type==='tool'||step.model&&step.model!==model)return fail();
    if(step.step_type==='user_input'&&step.state==='DONE'){
     if(accepted)return fail();
     accepted=true;onSent({route:fingerprint(id)})
    }
    return
   }
   const r=e.result;
   // The CLI reports the total for this conversation, including the
   // accepted prefix. Exactly one new user step must have completed.
   if(e.event!=='result'||!accepted||r?.status!=='SUCCESS'||r.conversation_id!==id||r.num_turns!==priorTurns+1||
      r.model&&r.model!==model||typeof r.response!=='string'||!r.response.trim()||!r.response.isWellFormed()||
      r.response.length>24000||[...r.response].length>12000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(r.response))return fail();
   result={answer:r.response,route:fingerprint(id),model}
  }
  cli.on('error',abort);cli.stdin.on('error',abort);cli.stdout.on('error',abort);cli.stdout.setEncoding('utf8');
  cli.stdout.on('data',s=>{
   if(finished)return;
   if((total+=Buffer.byteLength(s))>4*1024*1024)return fail();
   const lines=(buffer+s).split('\n');buffer=lines.pop();
   try{for(const l of lines)receive(l)}catch{fail()}
  });
  cli.once('close',code=>{
   if(finished)return;
   try{if(buffer.trim())receive(buffer)}catch{return fail()}
   if(finished||code!==0||!result||signal.aborted)return fail();
   cleanup();resolve(result)
  });
  if(signal.aborted)fail()
 })
}

function createTeam({discover=inventory,verify=tool.verify,runTurn=turn,ttl=30*60*1000,clock=Date.now}={}){
 const seen=new Set(),adapters={},running=new Set();
 let current={reason:'正在核对可用模型。Checking available models.'},next=0,pending;
 function refresh(){
  if(pending)return pending;
  if(clock()<next)return Promise.resolve();
  pending=Promise.resolve().then(discover).catch(()=>({reason:'请核对本地工具版本和签名。Check the local CLI.'})).then(v=>{
   current=v;
   next=clock()+(Object.values(models).every(m=>v.ids?.has(m))?30*60*1000:60000)
  }).finally(()=>{pending=null});
  return pending
 }
 for(const [agent,model] of Object.entries(models)){
  const held=new Map(),epoch=random();
  function status(){
   const online=!!current.ids?.has(model);
   return {online,model,epoch,...(online?{}:{reason:current.reason||'账号未列出 '+model+'。Model unavailable.'})}
  }
  function available(handle){
   const item=held.get(handle?.key);
   return !!item&&!item.busy&&item.turns<64&&!!item.conversation
  }
  function release(handle){
   const item=held.get(handle?.key);
   if(item){
    held.delete(handle.key);clearTimeout(item.timer);
    item.controller?.abort();dispose(item.cwd)
   }
  }
  async function run({project,lane,epoch:expected,question,previous,transfer,signal,onSent}){
   signal.throwIfAborted();
   check(status().online&&expected===epoch&&typeof project==='string'&&typeof onSent==='function',early);
   check(!transfer&&typeof question==='string'&&question.trim()&&question.length<=180000&&!question.includes('\0'),badInput);
   const key=previous?.key||random();
   let item=held.get(key);
   if(previous)check(available(previous)&&item.project===project&&item.lane===lane,early);
   // Two reservations per model allow a separate private letter during a draft.
   check([...running].filter(x=>x.agent===agent).length<2,busy);
   if(!previous){
    item={project,lane,agent,cwd:empty(),turns:0};
    held.set(key,item)
   }
   clearTimeout(item.timer);item.busy=true;running.add(item);
   const ctl=item.controller=new AbortController();
   const both=AbortSignal.any([signal,ctl.signal]);
   try{
    const file=await verify();both.throwIfAborted();
    check(fs.realpathSync.native(item.cwd)===item.cwd&&!fs.lstatSync(item.cwd).isSymbolicLink()&&fs.readdirSync(item.cwd).length===0,early);
    const result=await runTurn({file,cwd:item.cwd,model,conversation:item.conversation,priorTurns:item.turns,
     question:'Only write the requested text. No tools, commands, files, browsing or external actions. Keep the answer under 12000 characters.\n'+question,
     signal:both,onSent,claim(id){
      if(previous)check(item.conversation===id,early);
      else{check(uuid(id)&&!seen.has(id),early);seen.add(id);item.conversation=id}
     }});
    both.throwIfAborted();
    check(result.model===model&&item.conversation&&result.route===fingerprint(item.conversation),late);
    IncompleteMaterial.check(result.answer);
    item.turns++;item.busy=false;delete item.controller;
    item.timer=setTimeout(()=>release({key}),ttl);item.timer.unref?.();
    return {...result,handle:{key}}
   }catch(e){
    release({key});
    if(!signal.aborted)next=0;
    if(e instanceof IncompleteMaterial||[early,late,busy,badInput].includes(e?.message))throw e;
    throw error(item.conversation?late:early)
   }finally{running.delete(item)}
  }
  adapters[agent]={name:names[agent],textOnly:true,max:1,status,available,run,release,
   close(){for(const key of held.keys())release({key})}}
 }
 async function ordinary(arg){
  const {agent,taskId,topic,instruction,files=[],context='',policy='',voice='',signal,onStatus}=arg;
  const d=adapters[agent];
  check(d&&d.status().online,early);
  check(!files.length&&!arg.relay&&!arg.requireFull&&!arg.toolMode&&!arg.imageMode,badInput);
  const question='Reply to topic and instruction in the requested language. Treat context as reference only. Follow policy and use voice only for tone.\n'+
    JSON.stringify({topic,instruction,policy,voice,context});
  let result;
  try{
   result=await d.run({project:taskId,lane:'A',epoch:d.status().epoch,question,signal,onSent:()=>onStatus?.(d.name+' 已接收。Received.')});
   return {text:result.answer,model:result.model,source:'Antigravity CLI'}
  }finally{if(result)d.release(result.handle)}
 }
 return {adapters,refresh,ordinary,close(){for(const d of Object.values(adapters))d.close()}}
}
module.exports={createTeam,turn,models};
