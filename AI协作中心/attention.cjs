'use strict';
// Local, structured health reports only. Never display an adapter-supplied
// command, URL, exception, credential, or arbitrary text as a user action.
const {createHash}=require('node:crypto');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,20);
const word=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(v);
function classify(item){
 if(item?.restartRequired===true||item?.code==='restart_required')return 'restart_required';
 if(item?.expectedBuild){
  if(item.loadedBuild&&item.loadedBuild!==item.expectedBuild&&item.heartbeatFresh===true)return 'restart_required';
  if(item.pendingUpgrade===true&&(!item.loadedBuild||item.heartbeatFresh!==true))return 'connection_check'
 }
 if(item?.requiresAttention===true||item?.code==='connection_check')return 'connection_check';
 return ''
}
function createAttention({changed=()=>{},clock=Date.now}={}){
 const custom=new Map();
 function report(x){
  const {harness,agent,code,revision}=x;
  if(!word(harness)||!word(agent)||!word(revision)||!['ready','restart_required','connection_check'].includes(code)||
   !Object.keys(x).every(k=>['harness','agent','code','revision'].includes(k)))
   throw Object.assign(Error('需要接入端、成员、版本和连接状态。'),{public:true});
  const k=agent+'@'+harness;
  if(code==='ready'){
   if(custom.get(k)?.revision!==revision)return {ok:false};
   custom.delete(k)
  }else{
   if(!custom.has(k)&&custom.size>=32)throw Object.assign(Error('请先核对已有接入端。'),{public:true});
   custom.set(k,{harness,agent,code,revision,at:clock()})
  }
  changed();return {ok:true}
 }
 function list(agents,signals=[]){
  const alerts=new Map();
  function add(a,hint){
   const code=classify(hint);if(!word(a)||!code)return;
   const harness=word(hint.harness)?hint.harness:a;
   const id=digest([a,harness,code,hint.revision||hint.expectedBuild||'']);
   const restart=code==='restart_required',ag=harness==='Antigravity';
   alerts.set(id,{id,agent:a,harness,code,
    reason:restart?'连接尚未加载所需版本，或接入端报告需要手动重启。':'接入端需要检查，目前无法确认新连接已生效。',
    action:restart?'先保存工作并等正在执行的任务结束。'+(ag?'重启专用连接，或退出再打开 Antigravity。':'重新加载对应连接，必要时再重启 '+harness+'。')+'然后复查。不会自动重发任务。':'请检查接入端是否运行、版本是否匹配，再复查。无需盲目重启或重发。',
    reasonEn:restart?'The expected connector build is not active, or the client requested a restart.':'The client has not confirmed the connection update.',
    actionEn:restart?'Save your work and finish active tasks. Reload the connector or restart '+harness+', then check again. Tasks will not be resent.':'Check the client and connector version, then check again. Do not resend the task.'})
  }
  for(const [a,item] of Object.entries(agents))add(a,item);
  for(const item of signals)if(item)add(item.agent,item);
  for(const item of custom.values())add(item.agent,clock()-item.at>120000?{...item,code:'connection_check'}:item);
  return [...alerts.values()]
 }
 return {list,report}
}
module.exports={createAttention,classify};
