'use strict';
const tPanel=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

const $=id=>document.getElementById(id),q=s=>document.querySelectorAll(s),esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const langUI=globalThis.HubLocale;
const systemText=s=>langUI?.status(s)??s;
const shapes={
 chat:"M3 3h14v11H9l-5 4v-4H3z M17 7h4v11h-2v3l-4-3h-5M7 8h.2m2.8 0h.2m2.8 0h.2",
 branch:'M4 3h6v6H4zM14 15h6v6h-6zM4 15h6v6H4zM7 9v6m0-3h10v3',
 tune:'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 plus:'M12 5v14M5 12h14',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',folder:'M3 6V4h7l2 3h9v13H3zM3 10h18',box:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',menu:'M3 6h18M3 12h18M3 18h18',
 help:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17v.1',out:'M10 5H4v15h15v-6M13 4h7v7M20 4 9 15',x:'M6 6l12 12M18 6 6 18',check:'M4 12l5 5L20 6',
 up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',down:'M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4',
 send:'M3 4l18 8-18 8 3-8-3-8ZM6 12h15',doc:'M5 3h9l5 5v13H5ZM14 3v5h5M8 12h8M8 16h6',
 copy:'M8 8h12v13H8zM16 5V3H4v13h1',pause:'M8 5v14M16 5v14',stop:'M5 5h14v14H5z',play:'M6 4v16l14-8Z',arrow:'M5 12h14m-6-6 6 6-6 6',tiny:'M9 6l6 6-6 6',
 retry:'M4 11a8 8 0 1 1 1 6M4 5v6h6',clip:'M19 10 9 20a5 5 0 1 1-7-7L13 2a4 4 0 0 1 6 6L9 18a2 2 0 1 1-3-3l9-9',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
 star:'M10 4c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9M19 2v6M16 5h6',
 team:'M9 8a3 3 0 1 0 0 .01M5 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2M18 5a3 3 0 0 1 0 6M20 14q3 1 2 6',
 remove:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',clock:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 6v6l4 2'
};
const icon=n=>`<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="${shapes[n]}"/></svg>`;
q('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
const ids=['codex','claude','gemini'],names={codex:'Codex',claude:'Claude',gemini:'Gemini',user:tPanel('我上传的')};
const phase={queued:tPanel('排队中'),running:tPanel('进行中'),paused:tPanel('已暂停'),done:tPanel('已完成'),partial:tPanel('部分完成'),error:tPanel('未完成'),stopped:tPanel('已停止'),interrupted:tPanel('已中断')};
const live=s=>['running','queued','paused'].includes(s);
const person=(id,cls='')=>`<span class="portrait ${id} ${cls}">${id==='deepseek'?Whale.avatar('profile'):`<img alt="" src="/${id==='gemini'?'gemini-portrait':id}.png">`}</span>`;
const badge=s=>`<span class="badge ${s}">${phase[s]||tPanel('未知')}</span>`;
// The project language is fixed for this document. Reuse ICU across all rows.
const timeFormatter=new Intl.DateTimeFormat(langUI?.en?'en-US':'zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const clock=d=>{if(!d)return '';const date=new Date(d);return Number.isFinite(date.getTime())?timeFormatter.format(date):''};
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':n>1024?(n/1024).toFixed(1)+' KB':n+' B';
const btn=(cmd,text,path='',id='',cls='')=>`<button class="${cls}" data-do="${cmd}" data-id="${id}">${path?icon(path):''}${text}</button>`;
const tiny=(cmd,text,path,id='')=>`<button class="icon" aria-label="${text}" title="${text}" data-id="${id}" data-do="${cmd}">${icon(path)}</button>`;
const available=()=>state?state.project.members.filter(a=>state.agents[a].online):ids;
const makeDraft=()=>({lead:state.project.members.includes('codex')?'codex':state.project.members[0],relayIds:[],useRelay:false,requireFull:false,agents:available().length?available():state.project.members.slice(0,1),topic:'',title:'',instructions:{},fileIds:[],split:true,nonce:crypto.randomUUID()});
let state,task,draft,connected=false,working=false,selection=[],timer=null,syncing=false,again=false,tab='',filter='',sub='all',pendingConfirm;
const page=()=>location.hash.slice(1).replace(/^(t-[a-f0-9]{16})\/compare\/f-[a-f0-9]{16}$/,'$1')||'new',isTask=k=>/^t-[a-f0-9]{16}$/.test(k);
const file=id=>state.files.find(f=>f.id===id);
function fileTitle(f){
 if(!f)return tPanel('文件不可用');
 const t=f.taskId&&state.allTasks.find(x=>x.id===f.taskId);
 return t?names[f.owner]+' · '+t.title+'.md':f.name
}
let dialogOpener=null,dialogIssueField=null,dialogStatusTimer;
function clearDialogIssue(){
 const error=$('dError');
 if(error)error.textContent='';
 if(dialogIssueField){
  dialogIssueField.removeAttribute('aria-errormessage');
  dialogIssueField.removeAttribute('aria-invalid');
  dialogIssueField=null
 }
}
function showDialogIssue(msg,field){
 clearDialogIssue();
 $('dError').textContent=msg;
 $('dError').scrollTop=0;
 if(field){
  dialogIssueField=field;
  field.setAttribute('aria-invalid','true');
  field.setAttribute('aria-errormessage','dError');
  field.focus()
 }else $('dError').focus({preventScroll:true})
}
function resetDialogStatus(){
 if(dialogStatusTimer)clearTimeout(dialogStatusTimer);
 dialogStatusTimer=null;
 if($('dStatus'))$('dStatus').textContent=''
}
function toast(msg){
 // A dialog lives in the top layer. Keep feedback in its own header so
 // viewport toasts never cover the form or disappear behind its backdrop.
 if($('modal').open){
  resetDialogStatus();$('dStatus').textContent=msg;
  dialogStatusTimer=setTimeout(resetDialogStatus,4200);return
 }
 $('toast').textContent=msg;$('toast').hidden=false;
 clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,4200)
}
function showDialog(title,html){
 const modal=$('modal'),body=$('dcontent');
 if(!modal.open)dialogOpener=document.activeElement;
 clearDialogIssue();resetDialogStatus();
 $('dtitle').textContent=title;body.innerHTML=html;modal.scrollTop=0;
 // Keep the entire pasted value. Native maxlength cuts it off before input.
 for(const field of body.querySelectorAll?.('input[maxlength],textarea[maxlength]')||[]){
  field.dataset.dialogLimit=String(field.maxLength);field.removeAttribute('maxlength')
 }
 if(!modal.open)modal.showModal();
 const edit=body.querySelector?.('.formStack input[type=text]:enabled,.formStack textarea:enabled');
 (edit||$('dtitle')).focus?.({preventScroll:true})
}
function dialogInput(field){
 if(!field||!$('modal').open||!$('dcontent').contains(field))return;
 if(dialogIssueField===field||!dialogIssueField)clearDialogIssue();
 const limit=Number(field.dataset.dialogLimit);
 if(limit>0&&field.value.length>limit){
  const n=field.value.length-limit;
  showDialogIssue(langUI?.en?'Your draft is intact. Shorten this field by '+n+' characters (limit '+limit+').':
   '已保留完整草稿。此栏最多 '+limit+' 字符，请缩短 '+n+' 个字符。',field);
  return true
 }
 return false
}
function dialogBlocked(button){
 if(!$('modal').open||!$('dcontent').contains(button)||button.dataset.do==='close')return false;
 if(!button.classList.contains('primary'))return false;
 const name=$('spaceName');
 if(name&&['createSpace','renameSpace'].includes(button.dataset.do)&&!name.value.trim()){
  showDialogIssue(langUI?.en?'Enter a project name.':'请填写项目名称。',name);return true
 }
 for(const field of $('dcontent').querySelectorAll('[data-dialog-limit]:enabled')){
  if(field.value.length>Number(field.dataset.dialogLimit)&&dialogInput(field))return true
 }
 return false
}
function dialogClosed(){
 // A rapid close/reopen can deliver the previous close event late.
 if($('modal').open)return;
 clearDialogIssue();resetDialogStatus();pendingConfirm=null;
 const opener=dialogOpener;dialogOpener=null;
 if(document.activeElement===document.body||!document.activeElement?.isConnected){
  const target=opener&&opener!==document.body&&opener.isConnected&&!opener.disabled?opener:$('page');
  target?.focus?.({preventScroll:true})
 }
}
function confirmBox(title,msg,label,fn){
 pendingConfirm=fn;showDialog(title,`<p class="expl">${esc(msg)}</p><div class="row end">${btn('close',tPanel('取消'))}${btn('confirm',label,'','','primary')}</div>`)
}
async function api(path,payload,upload,readSignal){
 const headers={'X-AI-Hub-Panel':'2'};const opts={headers,redirect:'error',signal:AbortSignal.timeout(path==='relay'&&['status','finish'].includes(payload?.action)?1200000:30000)};
 if(!payload&&!upload&&readSignal)opts.signal=AbortSignal.any([opts.signal,readSignal]);
 if(payload||upload){
  headers['X-AI-Hub-Token']=state.key;opts.method='POST';
  if(upload){headers['X-AI-Hub-Name']=encodeURIComponent(upload.name);headers['Content-Type']='application/octet-stream';opts.body=upload}
  else{headers['Content-Type']='application/json';opts.body=JSON.stringify(payload)}
 }
 if(path.startsWith('town/'))headers['X-AI-Hub-Token']=state.key;
 const address=path==='rules'?'/api/rules':basePath+path;
 const start=path==='tasks'||(path==='auto'&&payload?.action==='start');
 let r,data;
 try{
  r=await fetch(address,opts);data=await r.json();
  if(start&&r.status>=500)throw Error('No receipt')
 }catch(e){
  // A dropped POST response never authorizes another write. Look up only
  // the exact recorded request in this project. Do not use a list or title.
  if(!start||!payload?.nonce||!/^[a-f0-9-]{24,64}$/i.test(payload.nonce))throw e;
  const flow=path==='auto',key=(flow?'auto-request/':'request/')+payload.nonce;
  let saved;
  try{saved=await api(key)}catch{}
  if(saved&&saved.topic===payload.topic&&(flow?
   /^a-[a-f0-9]{16}$/.test(saved.id)&&saved.lead===payload.lead&&saved.mode===payload.mode:
   isTask(saved.id)&&!saved.retryOf&&saved.lead===payload.lead&&
   JSON.stringify(saved.jobs?.map(j=>j.agent))===JSON.stringify(payload.agents)&&
   JSON.stringify(saved.fileIds)===JSON.stringify(payload.fileIds)&&
   JSON.stringify(saved.relayIds)===JSON.stringify(payload.relayIds))){
   toast(langUI?.en?'Receipt recovered. Nothing resent.':'已找回原请求的回执，未重发。');
   return saved
  }
  throw Error(langUI?.en?'Receipt unconfirmed. Check the original task before retrying. Sent calls may use credits.':'回执未确认，请先查原单，勿重复提交。已发送的调用可能计费。')
 }
 if(!r.ok)throw Error((globalThis.HubLocale?.status(data.error)??data.error)||tPanel('操作失败。'));return data
}
function setLive(value){
 window.DeskPets?.sync(globalThis.SessionsUI?.petState(state)||state,value);
 connected=value;HarnessUI.header();$('connection').innerHTML=`<i class="dot ${value?'green':''}"></i>${value?tPanel('已连接'):tPanel('正在重连')}`;
 if(!value)globalThis.HubTown?.changed();
 $('warn').hidden=value;$('warn').textContent=value?'':tPanel('无法连接 V2 后台，正在重连。请勿重复提交。')
}
// The first snapshot is a baseline. Never replay old failures on reload or
// turn provider output into modal markup. Review stages are separate tasks.
function failureReason(message,status,sessionOnly=false){
 const text=typeof message==='string'?message:'';
 if(status==='interrupted')return tPanel('后台中断，投递可能已经生效。');
 if(text.includes('派发前检查未通过，按成员报告【材料不全】处理。'))return globalThis.HubLocale?.en?'The attachment check failed before dispatch. No model call was made. Check the original task.':'派发前材料检查未通过，本次没有调用模型。请在原任务核对材料。';
 if(text.includes('成员报告【材料不全】'))return tPanel('成员报告材料不全，未计为成功。依赖这份回复的步骤已暂停，请核对原件。');
 const chars=/^回复有 (\d{1,6}) 个字符，超过 (12000|48000) 个字符上限。/.exec(text);
 if(chars)return tPanel('回复有 ')+chars[1]+tPanel(chars[2]==='48000'?' 个字符，上限为 48000。原件已保留，未自动重发。':' 个字符，上限为 12000。原件已保留，未自动重发。');
 const bytes=/^回复文件有 (\d{1,18}) 字节，超过 160000 字节上限。/.exec(text);
 if(bytes)return tPanel('回复文件有 ')+bytes[1]+tPanel(' 字节，上限为 160000。原件已保留，未自动重发。');
 if(/回复为空或过长/.test(text))return tPanel('没有收到可用正文。回复可能为空或超过长度限制。');
 if(/回复格式、轮次或材料校验/.test(text))return tPanel('回复未通过校验。请核对长度、格式、轮次和材料。');
 if(/超长|过长|太长|超出.{0,12}(?:长度|字数|字符)|超过.{0,12}(?:字|字符|长度)|长度.{0,8}(?:超过|上限)/.test(text))return tPanel('回复超过长度限制。建议先查找原文，再考虑分段或改用文件交付。');
 if(/超时/.test(text))return tPanel('等待回执超时。对方可能仍在处理。');
 if(/未收到|无回复|回复为空|没有回复|没有收到|无有效回复|回复丢失/.test(text))return tPanel('未收到有效回复。请先在原会话中检查是否有结果。');
 if(/格式|校验|轮次|不符|异常回执/.test(text))return tPanel('回执或材料没有通过校验。请核对格式和任务轮次。');
 if(/生图|原图|图片/.test(text))return tPanel('图片投递或原图交付未获确认。请核对原件和工具回执。');
 if(/投递上限|限流|额度/.test(text))return tPanel('当前投递受到限制。请先核对频率和可用额度。');
 if(/专用连接|离线|未就绪|未连接/.test(text))return tPanel('连接异常，尚未确认投递结果。');
 if(/投递|派发/.test(text))return tPanel('派发结果未获确认。请先核对原会话和投递记录。');
 return sessionOnly?tPanel('评审未能继续。请检查当前阶段和可用材料。'):tPanel('任务未完成，暂时无法核实具体原因。')
}
function createFailureInbox(blocked,read,present){
 let previous=null,reading=false;
 const pending=new Map();
 function observe(s){
  const current=new Map(),tasks=s.allTasks||s.tasks,byId=new Map(tasks.map(t=>[t.id,t]));
  const failed=new Set();
  function track(key,item,archived){
   current.set(key,item);
   if(archived||s.project?.archived)pending.delete(key);
   else if(previous&&!previous.has(key))pending.set(key,item)
  }
  for(const t of tasks){
   if(!isTask(t.id))continue;
   for(const j of t.jobs){
    if(!ids.includes(j.agent))continue;
    if(j.copyMissing===true&&j.status==='done'&&!t.flowId&&!t.review&&!t.toolMode&&t.relayIds===undefined&&
      ['done','partial','error','stopped','interrupted'].includes(t.status)&&!s.reviews.some(r=>r.id===t.id)){
     track(t.id+':copy:'+j.agent,{id:t.id,agent:j.agent,copy:true},t.archived);
     continue
    }
    if(!['error','interrupted'].includes(j.status))continue;
    failed.add(t.id);
    // A failed retry can complete between two dashboard refreshes.
    track(t.id+':'+j.agent+':'+(j.runId||''),{id:t.id,agent:j.agent,runId:j.runId,status:j.status,review:!!t.review},
     t.archived||byId.get(t.review?.rootId)?.archived)
   }
  }
  for(const r of s.reviews){
   if(r.status!=='error'||!isTask(r.id)||!byId.has(r.id))continue;
   const id=byId.has(r.currentId)&&isTask(r.currentId)?r.currentId:r.id;
   if(failed.has(id))continue;
   track(id+':review',{id,review:true,status:'error',reason:failureReason(r.error,r.status,true)},byId.get(r.id).archived)
  }
  // A research or plan error can happen without a failed model task. Present
  // that run once and leave ordinary receipt failures on the existing path.
  for(const f of s.flows||[]){
   if(f.status!=='error'||!/^a-[a-f0-9]{16}$/.test(f.id))continue;
   const key=f.id+':flow';
   const item={id:f.id,flow:true,chat:f.mode==="chat",reason:String(f.error||'').slice(0,420)};
   const reported=tasks.some(t=>t.flowId===f.id&&failed.has(t.id));
   if(reported){current.set(key,item);pending.delete(key)}
   else track(key,item,s.project?.archived)
  }
  for(const key of pending.keys())if(!current.has(key))pending.delete(key);
  previous=current;
  return flush()
 }
 async function flush(){
  if(reading||!pending.size||blocked())return;
  reading=true;
  try{
   const {id,review,flow,chat,reason}=pending.values().next().value;
   if(flow){
    showDialog(chat?(langUI?.en?'Group chat needs attention':'群聊需要处理'):langUI?.en?'Autonomous run paused for review':'自主协作需要处理',
     (reason?'<p class="autoWarning">'+esc(systemText(reason))+'</p>':'')+
     '<p class="expl">'+(chat?(langUI?.en?'Check the chat log and the failed request. No automatic retry. Earlier calls may use credits.':'请核对群聊记录和失败的请求。没有自动重发，已发出的调用可能计费。'):langUI?.en?'Check the sources, plan and completed steps. No automatic retry. Earlier calls may use credits.':'请检查调研来源、分工计划及已经完成的步骤。没有自动重发，之前的调用可能已计费。')+
     '</p><div class="row end">'+btn('close',tPanel('稍后处理'))+btn('auto-inspect',tPanel('查看详情'),'',id,'primary')+'</div>');
    pending.delete(id+':flow');return
   }
   const batch=[...pending].filter(([,item])=>item.id===id);
   let detail;
   if(batch.some(([,item])=>item.agent)){
    try{detail=await read(id)}catch{/* A missing detail must not hide a failure. */}
   }
   if(blocked())return;
   const rows=[];let copies=0;
   for(const [key,item] of batch){
    // A retry, archive or recovery may have arrived while reading details.
    if(pending.get(key)!==item)continue;
    if(!item.agent){rows.push(item.reason+tPanel(' 评审进度和回复是否完整保留尚未确认。'));continue}
    const job=detail?.id===id?detail.jobs?.find(j=>j.agent===item.agent):null;
    if(item.copy){
     if(job&&(job.status!=='done'||job.outputId))continue;
     rows.push(names[item.agent]+' · '+tPanel('原回复已完成，文件中心缺少共享副本。请在原任务中核对后选择「补存共享副本」。'));
     copies++;continue
    }
    if(job&&(!['error','interrupted'].includes(job.status)||item.runId&&job.runId&&item.runId!==job.runId))continue;
    const kept=job?.text?.trim()?(job.error?.includes('成员报告【材料不全】')?
     tPanel('缺料说明已保存在原任务中。'):tPanel('任务详情中仍有正文，完整性尚未确认。')):tPanel('完整回复是否已保留尚未确认。');
    rows.push(names[item.agent]+' · '+failureReason(job?.error,item.status)+' '+kept)
   }
   if(rows.length)present(id,review,rows,copies===rows.length);
   for(const [key,item] of batch)if(pending.get(key)===item)pending.delete(key)
  }finally{reading=false}
 }
 return {observe,flush}
}
function showFailure(id,review,rows,copyOnly){
 if(!isTask(id))return;
 showDialog(copyOnly?tPanel('共享副本未保存'):review?tPanel('交叉评审需要处理'):tPanel('有成员未能完成任务'),
  rows.map(line=>'<p class="expl">'+esc(line)+'</p>').join('')+
  (copyOnly?tPanel('<p>补存只会创建本地 Markdown 文件，不会重新调用模型。</p>'):
   tPanel('<p>要现在查看详情吗？请先核对原会话和任务记录。系统不会自动重发，手动重试可能再次消耗额度。</p>'))+
  '<div class="row end">'+btn('close',tPanel('稍后处理'))+btn('inspectFailure',tPanel('查看详情'),'',id,'primary')+'</div>')
}
const failureInbox=createFailureInbox(
 ()=>!connected||working||studioLock||document.hidden||!!document.querySelector('dialog[open]')||window.CanvasBoard?.isOpen(),
 id=>task?.id===id?task:api('tasks/'+id),showFailure
);
let firstOpen=true;
function showFirstRun(s){
 if(!firstOpen)return false;
 firstOpen=false;
 if(location.hash||(location.search&&!/^\?lang=(en|zh)$/.test(location.search))||s.projects.length!==1||s.tasks.length||s.files.length||s.hasClassic)return false;
 try{if(localStorage.getItem('ai-hub:intro:1'))return false}catch{return false}
 location.replace(langUI?.url('/welcome.html')||'/welcome.html');
 return true
}
async function sync(){
 if(syncing){again=true;return}
 syncing=true;
 try{
  const k=page(),s=await api('state');
  if(showFirstRun(s))return;
  langUI?.localizeState(s);
  const detail=await loadStudio(s,k);
  if(AutoUI.isId(k)&&s.flows?.some(flow=>flow.id===k))s.autoDetail=await api('auto/'+k);
  if(k!==page()){again=true;return}
  state=s;draft??=makeDraft();task=detail;setLive(true);render();if(window.CanvasBoard?.isOpen())void CanvasBoard.refresh()
  void failureInbox.observe(s)
  void globalThis.SessionsUI?.sync(k)
 }catch(e){console.error(tPanel('刷新工作台失败'),e.message);setLive(false)}
 finally{syncing=false;if(again){again=false;void sync()}}
}
// Compare the HTML we produced, not an innerHTML round trip. DOM decoration
// (crowns, open details and timers) is intentionally allowed to survive a poll.
const paintedLists=new WeakMap();
function paintList(host,rows,make,key,emptyHTML=''){
 const old=paintedLists.get(host)||new Map(),next=new Map(),active=document.activeElement;
 const entry=(id,html)=>{
  const saved=old.get(id);
  if(saved?.html===html&&saved.node.parentNode===host){next.set(id,saved);return}
  const el=document.createElement('template');el.innerHTML=html.trim();
  const node=el.content.firstElementChild;
  if(node)next.set(id,{node,html})
 };
 if(!rows.length&&emptyHTML)entry('',emptyHTML);
 for(const r of rows)entry(key(r),make(r));
 const retained=new Set(Array.from(next.values(),e=>e.node));
 let focus;
 for(const node of Array.from(host.children)){
  if(retained.has(node))continue;
  if(node.contains(active)){
   for(const [id,record] of old)if(node===record.node){
    const replacement=next.get(id)?.node;
    focus=active===node?replacement:Array.from(replacement?.querySelectorAll('button,[href]')||[])
     .find(el=>el.dataset.do===active.dataset.do&&el.dataset.id===active.dataset.id&&el.getAttribute('href')===active.getAttribute('href'));
   }
  }
  node.remove()
 }
 let before=host.firstElementChild;
 for(const {node} of next.values()){
  if(node===before)before=before.nextElementSibling;
  else host.insertBefore(node,before);
 }
 paintedLists.set(host,next);
 if(focus?.isConnected)focus.focus({preventScroll:true});
 else if(active?.isConnected&&host.contains(active)&&document.activeElement!==active)active.focus({preventScroll:true});
}
let boardProjection;
function projectBoardRows(force=false,runs){
 if(!force&&boardProjection?.source===state)return boardProjection.rows;
 const multi=globalThis.SessionsUI,wb=globalThis.Workbench;
 if(wb){
  const rows=wb.projectRows(state,runs||multi?.rows()||[],state.tasks);
  boardProjection={source:state,rows};return rows
 }
 const base=ChatUI.taskRows(state.tasks,state.flows);
 return multi?.merge(base)||base
}
function navLabel(id,value){
 const el=$(id),label=String(value);
 if(el.textContent!==label)el.textContent=label
}
function nav(){
 studioNav();
 document.querySelector('[data-do=classic]').hidden=!state.hasClassic;
 const multi=globalThis.SessionsUI,runs=multi?.rows()||[];
 const cur=page()==='twins'||multi?.isId(page())?'sessions':page()==='deepseek'?'personas':AutoUI.isId(page())?(state.autoDetail?.mode==='chat'?'chat':'auto'):page(),arch=cur==='archive'||task?.archived;
 if(multi){
  navLabel('sessionsLink',multi.title);
  navLabel('nSessions',runs.filter(r=>live(r.status)||r.status==='error').length||'')
 }
 navLabel('autoLink',AutoUI.title);
 navLabel('chatLink',ChatUI.title);
 navLabel('nChat',state.flows?.filter(f=>f.mode==='chat'&&['running','paused','error'].includes(f.status)).length||'');
 navLabel('nAuto',state.flows?.filter(f=>f.mode!=='chat'&&['running','paused','error'].includes(f.status)).length||'');
 const rows=projectBoardRows(true,runs),activeId=task?.flowId||session?.id||page();
 navLabel('nBoard',rows.filter(t=>!t.archived&&live(t.status)).length||'');
 navLabel('nRelay',state.relay.items.length||'');
 navLabel('nFiles',state.files.length||'');
 q('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+(arch?'archive':task?.flowId?(state.flows?.some(f=>f.id===task.flowId&&f.mode==='chat')?'chat':'auto'):task?'board':cur)));
 const recents=globalThis.Workbench?.recent?.(rows,state.flows,15)||rows.filter(t=>!t.archived);
 paintList($('recent'),recents.slice(0,15),t=>`<a class="${(t.id===activeId||t.id===task?.id)?'on':''}" href="#${t.id}" title="${esc((phase[t.status]||t.status)+' · '+t.title)}"><i class="dot ${t.status}"></i><span>${esc(t.title)}</span>${t.attention?'<small>'+(langUI?.en?'Check':'需处理')+'</small>':''}</a>`,t=>t.id,tPanel('<p>还没有任务</p>'));
 paintList($('people'),state.project.members,a=>{const who=state.agents[a],count=multi?.count(a)||0,active=count||state.allTasks.some(t=>t.jobs.some(j=>j.agent===a&&j.status==='running'));
 return `<div class="member" title="${esc(who.reason)}">${person(a)}<b>${names[a]}${count?'<span class="sxCount">×'+count+'</span>':''}</b><span class="grow"></span><span class="tiny"><i class="dot ${active?'running':who.online?'green':''}"></i>${active?tPanel('执行中'):who.online?tPanel('就绪'):who.manualRelay?deskText('人工接力','Manual relay'):tPanel('等待连接')}</span></div>`},a=>a);
 globalThis.Workbench?.refreshSearch?.()
}
const go=k=>{if(page()===k){tab='';render()}else location.hash=k};
const title=(name,subtitle,ops='')=>`<div class="intro"><div><h1>${name}</h1><p>${subtitle}</p></div><div class="row">${ops}</div></div>`;
const hint={codex:tPanel('例如，设计整体方案并给出实施步骤'),claude:tPanel('例如，检查可行性，列出潜在风险'),gemini:tPanel('例如，从使用者角度提出另一种思路')};
const deskText=(zh,en)=>langUI?.en?en:zh;
const townWelcome=(hash,zh,en)=>`<a class="button demo-link" href="/welcome.html?lang=${langUI?.en?'en':'zh'}#${hash}" target="_blank" rel="noopener noreferrer">${icon('out')}${deskText(zh,en)}</a>`;
const briefIdeas=[
 ['branch','比较方案','Compare','比较两种可行方案，列出各自的优势、代价和适用条件，说明你会选哪个。','Compare two workable options. Explain the advantages, trade-offs and when to choose each. Recommend one.'],
 ['search','查漏补缺','Find gaps','找出容易忽略的风险和缺失的信息，按影响大小排序，给出具体修正建议。','Identify risks and missing information, rank them by impact and suggest specific fixes.'],
 ['doc','拆成步骤','Plan steps','把目标拆成可执行的步骤，说明每一步需要什么、由谁完成、怎样验收。','Break the goal into steps. Specify the inputs, owner and acceptance check for each step.']
];
let deskUndo=null;
function ideaBar(){
 return '<div class="ideaBar" role="group" aria-label="'+deskText('补充任务要求','Add to the brief')+'">'+briefIdeas.map(([glyph,zh,en],i)=>btn('desk-idea',deskText(zh,en),glyph,''+i,'idea')).join('')+'<button type="button" class="idea revert" data-do="desk-revert" hidden>'+icon('retry')+deskText('撤销填入','Undo')+'</button></div>'
}
function addIdea(i){
 const box=$('topic'),item=briefIdeas[i];if(!box||!item||working)return;
 const before=box.value,after=before+(before.trim()?'\n':'')+item[langUI?.en?4:3];
 if(after.length>1200)return toast(deskText('加上这段会超过 1200 字，草稿保持不变。','This would exceed 1,200 characters. Your draft is unchanged.'));
 deskUndo={draft,before,after};box.value=after;draft.topic=after;syncDraft();box.focus();box.setSelectionRange(after.length,after.length)
}
function revertIdea(){
 const box=$('topic');
 if(!box||working||!deskUndo||deskUndo.draft!==draft||deskUndo.after!==box.value)return;
 draft.topic=box.value=deskUndo.before;deskUndo=null;syncDraft();box.focus()
}
function deskSummary(){
 const el=$('deskSettingsText');if(!el)return;
 const parts=[deskText('主理','Lead')+' '+names[draft.lead]];
 if(state.memory)parts.push(deskText('附项目记忆','Memory included'));
 if(state.relay.persona)parts.push(deskText('人设已开','Persona on'));
 if(draft.useRelay)parts.push(deskText('收取原件','Collect files'));
 return parts.join(' · ')
}
function deskPick(group){
 if(working||draft.toolMode==='image'||page()!=='new')return;
 const members=state.project.members;
 if(group==='lead'&&members.includes(draft.lead))draft.agents=[draft.lead];
 else if(group==='all')draft.agents=ids.filter(a=>members.includes(a));
 else return;
 syncDraft()
}
function updateDesk(){
 const el=$('deskSettingsText');if(!el)return;
 const text=deskSummary();if(el.textContent!==text)el.textContent=text;
 const undo=document.querySelector('.ideaBar .revert');
 if(deskUndo&&(deskUndo.draft!==draft||deskUndo.after!==draft.topic))deskUndo=null;
 if(undo)undo.hidden=!deskUndo;
 const picks=$('deskPicks');
 if(picks){
  picks.hidden=draft.toolMode==='image'||state.project.members.length<2;
  picks.querySelector('[data-id="lead"]').disabled=working||!state.project.members.includes(draft.lead);
  picks.querySelector('[data-id="all"]').disabled=!!working
 }
 const preview=$('deskPreview');if(preview)preview.disabled=!!working;
 const submit=document.querySelector('[data-do="launch"]');
 if(submit){
  submit.setAttribute('aria-busy',String(!!working));
  if(working)submit.innerHTML=icon('send')+deskText('正在派发…','Sending…')
 }
 const board=$('deskGrid');if(board)board.dataset.count=String(state.project.members.length);
 const num=$('readyCount');if(num){
  const n=state.project.members.filter(a=>state.agents[a]?.online).length;
  num.classList.toggle('quietLight',!n);num.textContent=deskText(n+' 位成员就绪',n+(n===1?' member ready':' members ready'))
 }
}
function previewDesk(){
 if(page()!=='new'||!$('topic'))return;
 const t=deskText;
 const files=[...draft.fileIds.map(id=>file(id)),...(draft.useRelay?draft.relayIds.map(id=>state.relay.items.find(f=>f.id===id)):[])];
 const badges=[deskSummary(),draft.toolMode==='image'?t('原生生图','Native image'):null,draft.requireFull?t('核验全文','Verify full text'):null,files.some(f=>f?.kind==='image')?t('包含原图','Includes original images'):null].filter(Boolean);
 const summary='<div class="deskPreview"><p class="deskOnly">'+t('仅预览，不会向成员发送消息。','Preview only. No messages will be sent.')+'</p>'+
 '<h3>'+esc(draft.title.trim()||t('共同任务','Shared brief'))+'</h3><pre dir="auto">'+esc(draft.topic.trim()||t('还没写下任务。','The brief is empty.'))+'</pre>'+
 '<p class="deskMeta">'+esc(badges.join(' · '))+'</p>'+
 (files.length?'<ul>'+files.map(f=>'<li>'+esc(f?.name||t('材料已移除','Missing file'))+'</li>').join('')+'</ul>':'')+
 '<h3>'+t('谁会收到','Recipients')+' · '+draft.agents.length+'</h3>'+
 (draft.agents.length?draft.agents.map(a=>'<article>'+person(a)+'<div><b>'+esc(names[a])+'</b> <small>'+(state.agents[a]?.manualRelay?t('仅支持多会话接力','Manual relay in sessions only'):!state.agents[a]?.online?t('等待连接','Waiting for connection'):'')+'</small><pre dir="auto">'+esc((draft.split&&draft.instructions[a]?.trim())||t('按共同简报独立作答','Respond independently to the shared brief'))+'</pre></div></article>').join(''):'<p>'+t('尚未选择成员。','No members selected.')+'</p>')+
 '<div class="row">'+btn('close',t('返回编辑','Back to draft'),'','','primary')+'</div></div>';
 showDialog(t('派发预览','Dispatch preview'),summary)
}
function compose(){
 return title(deskText("这次一起做什么？","What shall we work on?"),deskText("写下目标，选好搭档。每位成员会独立交一份答复。","Write a brief and pick your team. Each member replies independently."),(state.townCopy?townWelcome('install','分享协作中心','Share hub'):tPanel`<a class="button demo-link" href="/welcome.html${langUI?.en?'?lang=en':'?lang=zh'}#demo" target="_blank" rel="noopener noreferrer" title="在新标签页体验，不派发任务">${icon('play')}体验示范</a>`)+btn('example',tPanel('填入示例'),'star','','quiet')).replace('class="intro"','class="intro harborIntro"').replace('<h1>', '<div id="readyCount" class="deskLight"></div><h1>')+
 tPanel`<div class="deskGrid" id="deskGrid"><div class="brief surface"><div class="row"><label class="strong" for="topic">${icon("doc")}${deskText("任务简报","Task brief")}</label>${HarnessUI.option()}<span class="grow"></span><span class="muted" id="counter"></span></div><p id="imageHint" role="status" hidden></p>
 <input id="title" aria-describedby="titleIssue" placeholder="任务名称（可选）" aria-label="任务名称" value="${esc(draft.title)}">
 <p id="titleIssue" class="autoWarning" role="status" hidden></p>
 <textarea id="topic" aria-describedby="topicIssue" placeholder="描述要解决的问题、共同限制和交付要求…" rows="3">${esc(draft.topic)}</textarea>
 <p id="topicIssue" class="autoWarning" role="status" hidden></p>
 ${ideaBar()}<div id="materials"></div><div id="rawItems"></div>${AutoUI.fullOption('draftFull',draft.requireFull)}<div class="row wrap tools">${btn('upload',tPanel('上传材料'),'clip','compose','flat')}${btn('picker',tPanel('共享文件'),'folder','','flat')}${btn('ws-choose',tPanel('工作区原件'),'up','','flat')}<div class="grow"></div><span class="muted">可拖入文件或粘贴截图 · 最多 6 份</span></div></div>
 <section class="deskTeam surface"><div class="row composeTitle"><h2>${icon("team")}${deskText("参与成员","Team")}</h2><span id="teamCount" class="count"></span><div class="grow"></div><div class="segment" aria-label="任务模式">
 ${btn('mode',tPanel('相同任务'),'','same',draft.split?'':'selected')}${btn('mode',tPanel('分别分工'),'','split',draft.split?'selected':'')}</div></div>
 <div class="cards">${ids.map((a,i)=>`<article class="card ${a} surface" id="card-${a}">
 <button type="button" class="agentPick" data-do="select" data-id="${a}">${person(a,'large')}<div><h3>${names[a]}</h3><span class="availability" id="status-${a}"></span></div><span class="mark">${icon('check')}</span></button>
 <div class="assign">${draft.split?tPanel`<textarea aria-label="${names[a]} 的分工" id="brief-${a}" aria-describedby="brief-${a}Issue" data-owner="${a}" placeholder="${hint[a]}">${esc(draft.instructions[a])}</textarea><p id="brief-${a}Issue" class="autoWarning" role="status" hidden></p>`:tPanel('<p>按共同简报独立作答</p>')}</div></article>`).join('')}</div>
 <div id="deskPicks" hidden>${btn("desk-group",deskText("只选主理","Lead only"),"","lead","flat")}${btn("desk-group",deskText("全选","Select all"),"","all","flat")}</div>
 </section></div><details id="deskSettings" class="deskSettings"><summary>${icon("tune")}<b>${deskText("协作设置","Settings")}</b><span id="deskSettingsText"></span><span class="grow"></span>${icon("tiny")}</summary>${memoryRibbon()}${RelayUI.options()}</details><div class="foot row wrap"><div class="grow"><b id="sendHint"></b><p class="muted" id="sendDetail"></p></div><button type="button" id="deskPreview" data-do="desk-preview" class="deskPeek">${icon('expand')}${deskText('派发预览','Preview')}</button>${btn('launch',tPanel('派发任务'),'send','','primary')}</div>`
}
const imageThumb=(f,remove=false)=>tPanel`<span class="visual"><button type="button" data-do="preview" data-id="${f.id}" title="打开共享画布"><img src="${basePath}files/${f.id}/view" alt=""><span><b>${esc(f.name)}</b><small>${f.width} × ${f.height} · 画布</small></span></button>${remove?tiny('deselect',tPanel('移出任务'),'x',f.id):''}</span>`;
function draftIssue(){
 const issues=[
  AutoUI.textIssue($('title'),langUI?.en?'Task name':'任务名称',draft.title,100),
  AutoUI.textIssue($('topic'),langUI?.en?'Task brief':'任务简报',draft.topic,1200)
 ];
 for(const a of ids){
  const value=draft.split&&draft.agents.includes(a)?draft.instructions[a]:'';
  issues.push(AutoUI.textIssue($('brief-'+a),names[a]+(langUI?.en?' assignment':' 的分工'),value,1200))
 }
 return issues.find(Boolean)||(draft.agents.some(a=>state.agents[a]?.manualRelay)?deskText('人工接力请点上方「多会话分工」，普通任务请取消勾选接力成员。','Choose Use multiple sessions for manual relay, or deselect those members here.'):'')
}
function syncDraft(){
 if(!$('counter'))return;
 const n=draft.agents.length,off=draft.agents.filter(a=>!state.agents[a]?.online);
 $('counter').textContent=draft.topic.length+' / 1200';$('teamCount').textContent=n+' / '+state.project.members.length;
 for(const a of ids){
  const card=$('card-'+a);card.hidden=!state.project.members.includes(a); const on=draft.agents.includes(a),who=state.agents[a];
  card.classList.toggle('unselected',!on);card.querySelector('button').setAttribute('aria-pressed',String(on));
  const box=card.querySelector('textarea');if(box)box.disabled=!on;
  const status=$('status-'+a);status.title=who.reason+(who.model?' · '+who.model:'');status.innerHTML=`<i class="dot ${who.online?'green':''}"></i>${who.online?(who.vision?tPanel('已连接 · 支持图片'):tPanel('已连接 · 仅文字')):who.manualRelay?deskText('多会话 · 人工接力','Sessions · Manual relay'):tPanel('等待连接')}`
 }
 const files=draft.fileIds.map(file);
 const photos=files.filter(f=>f?.kind==='image'),blocked=photos.length?draft.agents.filter(a=>!state.agents[a].vision):[];
 $('materials').innerHTML=files.length?`<div class="row wrap chips">${files.map((f,i)=>f?.kind==='image'?imageThumb(f,true):`<span class="chip"><button data-do="preview" data-id="${draft.fileIds[i]}">${esc(fileTitle(f))}</button>${tiny('deselect',tPanel('移出任务'),'x',draft.fileIds[i])}</span>`).join('')}${btn('summary',tPanel('查看将发送的内容'),'','','quiet')}</div>`:'';
 $('sendHint').textContent=!n?tPanel('请选择参与成员'):off.length?off.map(a=>names[a]).join(tPanel('、'))+tPanel(' 尚未就绪，将排队等待连接'):n===1?tPanel('将派给 1 位成员'):tPanel`将并行派给 ${n} 位成员`;
 const hasCopy=photos.some(f=>/\.clean\.png$/i.test(f.name));
 $('sendDetail').textContent=blocked.length?blocked.map(a=>names[a]).join(tPanel('、'))+tPanel(' 的看图连接尚未就绪。请取消勾选或重新连接。'):photos.length?tPanel('将向选中的成员发送 ')+photos.length+(hasCopy?tPanel(' 张图片，含 .clean.png 文件。'):tPanel(' 张原图。'))+tPanel('可能包含图片元数据，请先检查敏感信息。'):files.length?tPanel('文本总计最多 96,000 字符。GLB、PDF、ZIP 仅提供文件信息。'):tPanel('每人独立作答一轮，建议简洁，长回复最多 12000 字符。固定聊天保留上下文。');
 const send=document.querySelector('[data-do=launch]');
 send.innerHTML=icon('send')+(hasCopy?tPanel('发送所选图片并派发'):photos.length?tPanel('发送原图并派发'):tPanel('派发任务'));
 const fullError=AutoUI.syncFull(draft),relayError=RelayUI.checkDraft(),tooLong=draftIssue(),problem=HarnessUI.check()||relayError||fullError||tooLong;
 const reason=tooLong||(!connected?(langUI?.en?'Reconnecting…':'等待连接恢复'):!draft.topic.trim()&&n?(langUI?.en?'Enter the shared brief.':'请填写共同任务。'):files.some(f=>!f)?(langUI?.en?'Review missing files.':'请检查已移除的附件。'):'');
 if(reason)$('sendHint').textContent=reason;
 send.setAttribute('aria-describedby','sendHint sendDetail');
 send.disabled=!!problem||blocked.length>0||working||!connected||!n||!draft.topic.trim()||files.some(f=>!f)
 updateDesk()
}
function fileBadge(f){
 if(f.kind==='image')return `<img class="thumbnail" src="${basePath}files/${f.id}/view" alt="">`;
 return `<span class="type ${f.kind}">${esc(f.name.split('.').pop().slice(0,5).toUpperCase())}</span>`
}
const download=(f,word='')=>tPanel`<a class="${word?'button':'icon'}" href="${basePath}files/${f.id}" download="${esc(f.name)}" title="下载原件" aria-label="下载 ${esc(f.name)}">${icon('down')}${word}</a>`;
function frow(f,pick=false){
 return `<div class="frow">${pick?tPanel`<input type="checkbox" aria-label="选择 ${esc(fileTitle(f))}" data-file="${f.id}" ${selection.includes(f.id)?'checked':''}>`:''}
 ${fileBadge(f)}<button class="fname" data-do="preview" data-id="${f.id}" title="${esc(f.name)}"><b>${esc(fileTitle(f))}</b><small>${size(f.size)}　·　${esc(names[f.owner]||f.owner)}　·　${clock(f.createdAt)}</small></button>
 ${pick?'':`${tiny('reuse',tPanel('加入新任务'),'plus',f.id)}${download(f)}${tiny('remove',tPanel('移除文件'),'remove',f.id)}`}</div>`
}
const empty=(heading,detail,path='folder')=>`<div class="empty">${icon(path)}<b>${heading}</b><p>${detail}</p></div>`;
const search=()=>tPanel`<label class="search">${icon('search')}<input id="filter" aria-label="搜索" type="search" placeholder="搜索${page()==='files'?tPanel('文件名'):tPanel('任务名')}" value="${esc(filter)}"></label>`;
function library(){
 return title(tPanel('共享文件'),tPanel('上传任务材料，或将某个成员的答复用于下一次协作。'),btn('upload',tPanel('上传文件'),'up','lib','primary'))+
 tPanel`<div class="drop" data-do="upload" data-id="lib">${icon('clip')}<div><b>拖入文件或点击上传</b><p>支持文档、网页源码、图片、GLB 和 ZIP 等 · 普通材料 ≤ 20 MB，较大文件转至工作区互传</p></div></div>`+
 `<div class="between"><div class="segment">${[['all',tPanel('全部')],['mine',tPanel('我上传的')],['out',tPanel('成员成果')]].map(([key,t])=>btn('sub',t,'',key,key===sub?'selected':'')).join('')}</div>${search()}</div><div class="surface" id="results"></div>`
}
const boardFilters=()=>[['all',tPanel('全部')],['live',tPanel('进行中')],['attention',deskText('待处理','Needs attention')],['end',tPanel('已结束')]];
function board(arch){
 const tools=arch?tPanel('<h2>归档记录</h2>'):`<div class="segment boardFilters" role="group" aria-label="${deskText('按状态筛选','Filter by status')}">${boardFilters().map(([key,t])=>btn('sub',t+'<span data-count="'+key+'"></span>','',key,key===sub?'selected':'')).join('')}</div>`;
 const hint=deskText('按最近更新排序，打开任务可进入小镇。','Latest updates first. Open an item for its full history or town view.');
 const name=deskText('搜索任务、成员或编号','Find by task, member or ID');
 return title(arch?tPanel('已归档'):tPanel('任务看板'),arch?tPanel('从归档中恢复后，可再次使用任务简报。'):hint,arch?'':btn('new',tPanel('新建任务'),'plus','','primary'))+
  `<div class="between boardTools">${tools}<label class="search">${icon('search')}<input id="filter" type="search" aria-label="${name}" placeholder="${name}" value="${esc(filter)}"></label></div><p class="boardStatus" id="boardStatus" role="status"></p><div class="surface boardList" id="results"></div>`
}
function flowBoardRow(row){
 const f=row.auto,team=(f.agents||[]).filter(a=>ids.includes(a));
 const progress=deskText('次调用','calls');
 return `<a href="#${f.id}" class="trow">${icon('branch')}<div class="grow"><b>${esc(row.title)}</b><small>${clock(row.updatedAt)} · ${Number(f.used)||0} / ${Number(f.budget)||0} ${progress}</small></div><div class="miniatures" data-lead="${esc(f.lead)}">${team.map(a=>person(a)).join('')}</div>${badge(row.status)}${icon('tiny')}</a>`
}
function boardRow(t){
 const job=()=>tPanel`<a href="#${t.id}" class="trow">${icon('doc')}<div class="grow"><b>${esc(t.title)}</b><small>${clock(t.updatedAt||t.createdAt)}${t.toolMode==='image'?tPanel('　·　原生生图'):''}　·　${t.jobs.filter(j=>j.status==='done').length} / ${t.jobs.length} 份答复</small></div><div class="miniatures" data-lead="${esc(t.lead||'codex')}">${t.jobs.map(j=>person(j.agent)).join('')}</div>${badge(t.status)}${icon('tiny')}</a>`;
 let html=t.multi?SessionsUI.boardRow(t):t.chat?ChatUI.boardRow(t):t.auto?flowBoardRow(t):job();
 if(t.reviewSession&&!t.archived){
  const s=t.reviewSession,stage=stepName(s.stage,s.round);
  const info=deskText('交叉评审','Review')+' · '+(s.status==='done'?deskText('已完成','Completed'):stage);
  html=html.replace(/<small>[^<]*<\/small>/,()=>'<small>'+esc(clock(t.updatedAt)+' · '+info)+'</small>')
 }
 if(t.attention)html=html.replace('</small>',()=>'</small><span class="boardReason">'+esc(t.attention)+'</span>');
 return html
}
function results(){
 const match=t=>t.toLowerCase().includes(filter.toLowerCase());
 if(page()==='files'){
  const files=state.files.filter(f=>(match(f.name)||match(fileTitle(f)))&&(sub==='all'||(f.owner==='user')===(sub==='mine')));
  paintList($('results'),files,f=>frow(f),f=>f.id,empty(tPanel('没有符合条件的文件'),tPanel('上传文件或完成任务后，材料和成果会出现在这里。')));return
 }
 const archived=page()==='archive',wb=globalThis.Workbench;
 const words=wb?.wordsOf(filter);
 const rows=projectBoardRows().filter(r=>!!r.archived===archived&&(wb?wb.matches(r,words):match(r.title)));
 const inTab=(r,key)=>wb?wb.selected(r,key):key==='all'||live(r.status)===(key==='live');
 const all=archived?rows:rows.filter(r=>inTab(r,sub));
 if(!archived)for(const tag of q('.boardFilters [data-count]')){
  const key=tag.dataset.count,n=String(rows.filter(r=>inTab(r,key)).length);
  if(tag.textContent!==n)tag.textContent=n;
  tag.parentElement.setAttribute('aria-pressed',String(sub===key))
 }
 const status=$('boardStatus');
 const clear=sub==='attention'&&!filter.trim()&&!rows.some(r=>r.attention);
 const note=clear?deskText('当前没有待处理事项','Nothing needs attention'):deskText(all.length+' 项记录',all.length===1?'1 item':all.length+' items');
 if(status&&status.textContent!==note)status.textContent=note;
 const blank=clear?empty(note,deskText('未完成的回复、暂停和待决定事项会出现在这里。','Incomplete answers, pauses and decisions will appear here.'),'check'):
  empty(tPanel('没有符合条件的任务'),archived?tPanel('已完成的任务可在详情页归档。'):tPanel('可以从「新建任务」开始，或调整筛选条件。'),'grid');
 const clearBtn=btn('clearBoard',deskText('清除筛选','Clear filters'),'x','','quiet');
 paintList($('results'),all,boardRow,r=>r.id,filter||sub!=='all'?blank.replace('</div>',clearBtn+'</div>'):blank)
}
const sourceNames={codex:tPanel('Codex 接口'),agentapi:tPanel('会话接口'),'local-match':tPanel('本机对照'),'self-report':tPanel('模型自报'),'fixed-request':tPanel('预期型号'),unavailable:tPanel('未核实型号')};
const rich=text=>esc(text).split(/\n/).map(s=>s.replace(/^#{1,4} (.+)$/,'<strong>$1</strong>').replace(/\*\*([^*\n]{1,150})\*\*/g,'<strong>$1</strong>')).join('<br>');
const duration=j=>j.startedAt?Math.max(0,Math.round(((j.endedAt?Date.parse(j.endedAt):Date.now())-Date.parse(j.startedAt))/1000))+tPanel(' 秒'):'';
function displayReply(text){
 const pictures=task.fileIds.map(file).filter(f=>f?.kind==='image');
 if(!pictures.length||!text.includes('[[MARK')||/【(?:无法看图|未确认看图|未看图)】/.test(text))return rich(text);
 let fence='';
 const linked=new Set();
 return text.split(/\r?\n/).map(line=>{
  const s=line.trim(),code=/^(`{3,}|~{3,})/.exec(s);
  if(code){if(!fence)fence=code[1];else if(s.startsWith(fence))fence='';return rich(line)}
  const m=!fence&&/^\[\[MARK[ \t]+([1-6])[ \t]+(\d{1,4})[ \t]+(\d{1,4})[ \t]+(\d{1,4})[ \t]+(\d{1,4})\]\](?:[ \t]+(.+))?$/.exec(s);
  if(!m||!pictures[m[1]-1])return rich(line);
  const [x,y,w,h]=m.slice(2,6).map(Number);
  if(x+w>1000||y+h>1000||(!w!==!h))return rich(line);
  linked.add(m[1]);
  return m[6]?'↳ '+rich(m[6]):null
 }).filter(line=>line!==null).join('<br>')+(linked.size?'<div class="row wrap replyLinks">'+[...linked].map(n=>btn('preview',tPanel('查看标注 · 图 ')+n,'',pictures[n-1].id,'pill')).join('')+'</div>':'')
}
function jobCard(j){
 const a=j.agent,f=file(j.outputId),retry=['error','interrupted','stopped'].includes(j.status)&&!task.flowId&&!task.archived&&!task.review&&state.project.members.includes(a);
 const note=j.status==='queued'&&task.status==='paused'?tPanel('等待继续'):systemText(j.note);
 const reason=j.status==='queued'&&!state.agents[a].online?state.agents[a].reason:'';
 return `<article class="card result ${a} surface"><div class="resultTop">${person(a,'large')}<div class="grow"><h3>${names[a]}</h3><p class="tagline">${j.model?esc(j.model):j.status==='running'?tPanel('正在处理'):a==='codex'?tPanel('独立只读会话'):'Antigravity'}</p></div>${badge(j.status)}</div>
 ${task.review?'':`<div class="role">${esc(j.instruction||tPanel('按共同简报独立作答'))}${HarnessUI.receipt(j,task)}${AutoUI.readDetails(j,task)}</div>`}
 <div class="answer" data-scroll="${a}">${j.text?displayReply(AutoUI.report(j)):`<div class="waiting ${j.status}">${icon(j.status==='running'?'retry':'clock')}<b>${esc(note)}</b><p>${esc(reason)}</p></div>`}
 ${j.error?`<div class="error">${esc(systemText(j.error))}</div>`:''}</div>
 <div class="source">${j.status==='done'?esc(sourceNames[j.source]||tPanel('未核实型号')):j.text?esc(note):''} <span class="grow"></span><time data-time="${a}">${j.status==='running'?'':duration(j)}</time></div>
 <div class="resultFoot row">${AutoUI.supplementButton(task,j)}${AutoUI.restoreButton(task,j)}${f?`${btn('preview',tPanel('成果 .md'),'doc',f.id,'flat')}${download(f)}`:j.status==='done'?tPanel('<small>未存入文件中心</small>'):''}
 ${retry?btn('retry',tPanel('单独重试'),'retry',a,'flat'):''}<div class="grow"></div>${j.status==='done'&&!state.project.archived?tiny('version',tPanel('保存版本'),'box',a):''}${j.text?tiny('copy',tPanel('复制回复'),'copy',a)+tiny('expand',tPanel('展开回复'),'expand',a):''}</div></article>`
}
function detail(){
 if(!task)return empty(tPanel('找不到任务'),tPanel('请在左侧选择任务。'),'grid');
 const t=task,busy=live(t.status),waiting=t.jobs.filter(j=>j.status==='queued').length;
 let tools=t.archived?btn('restore',tPanel('恢复任务'),'box'):busy?`${t.status==='paused'?btn('resume',tPanel('继续'),'play'):waiting?btn('pause',tPanel('暂停派发'),'pause'):''}${btn('stop',tPanel('停止'),'stop','','danger')}`:btn('archive',tPanel('归档'),'box');
 if(t.review||session&&['running','error','paused'].includes(session.status))tools='';
 if(t.flowId)tools=AutoUI.backLink(t.flowId);
 if(session&&['done','stopped'].includes(session.status))tools=originTask.archived?btn('restore',tPanel('恢复任务'),'box'):btn('archive',tPanel('归档'),'box');
 const files=t.fileIds.map(file).filter(Boolean),out=t.jobs.map(j=>file(j.outputId)).filter(Boolean);
 return tPanel`<div class="row wrap meta">${badge(session?.status||t.status)}<span>${clock(t.createdAt)}</span>${t.toolMode==='image'?tPanel('<span class="badge done">原生生图</span>'):''}<span>·</span><span>${t.jobs.filter(j=>j.status==='done').length} / ${t.jobs.length} 份答复</span><div class="grow"></div>${globalThis.HubTown?.button(!!t.flowId)||''}${tools}${btn('export',session?tPanel('导出全过程'):tPanel('导出汇总'),'down')}${btn('clone',tPanel('复用分工'),'copy','','')}</div>
 <div class="taskHeading"><h1 class="taskName">${esc(originTask?.title||t.title)}</h1>${t.flowId?'':reviewCta()}${!t.flowId&&!t.archived&&!state.project.archived&&t.status==='done'?globalThis.SessionsUI?.entry('review')||'':''}</div>
 ${reviewPanel()}${HarnessUI.art(t)}${RelayUI.receipt(t)}
 <div class="brief overview surface ${session?"compact":""}">${session?btn('readBrief',tPanel('简报与分工'),'doc','','quiet'):tPanel`<div class="strong">共同目标</div><p>${esc(t.topic)}</p>`}
 ${files.length?`<div class="row wrap">${files.map(f=>f.kind==='image'&&t.imageMode==='original'?imageThumb(f):btn('preview',esc(fileTitle(f)),'clip',f.id,'pill')).join('')}${btn('showSent',tPanel('查看任务材料'),'','','quiet')}</div>`:''}</div>
 <div class="row composeTitle"><h2>${stageTitle(task)}</h2>${task.inputs&&Object.values(task.inputs).some(Boolean)?btn('inputs',tPanel('本轮上下文'),'doc','','quiet'):''}<div class="grow"></div>${out.length?btn('follow',tPanel('用成果新建任务'),'arrow','','quiet'):''}</div>
 <div class="cards results"></div>
 <p class="muted below">${t.status==='paused'?tPanel('暂停期间已发出的任务仍可完成。继续时只派发尚未开始的部分。'):busy?tPanel('同一位成员一次处理一项任务。已发出的消息无法撤回，停止会放弃接收后续回复。'):tPanel('本轮按成员分别派发。固定聊天保留上下文，模型自报的型号未另行核实。')}</p>`
}
let detailView;
function updateJobTimes(){
 if(!task)return;
 q('[data-time]').forEach(el=>{
  const j=task.jobs.find(j=>j.agent===el.dataset.time);
  if(j?.status==='running'){const text=duration(j);if(el.textContent!==text)el.textContent=text}
 })
}
function paintDetail(same){
 const pageEl=$('page'),html=detail(),key=task?.id;
 // Never transfer scroll, expanded evidence or selection across review rounds.
 const reuse=same&&key&&detailView?.key===key&&detailView.box?.parentElement===pageEl;
 let box=reuse&&detailView.box;
 if(!reuse){
  pageEl.innerHTML=html;box=pageEl.querySelector('.cards.results')
 }else if(html!==detailView.html){
  // Refresh summary and controls around the existing cards. A colleague
  // finishing must not destroy a selection in an unchanged reply.
  const draft=document.createElement('template');draft.innerHTML=html;
  const slot=draft.content.querySelector('.cards.results');
  const active=document.activeElement;
  const wasControl=pageEl.contains(active)&&!box.contains(active)&&active.matches('button,[href]');
  const track=pageEl.querySelector('.phaseRail')?.scrollLeft;
  for(const n of Array.from(pageEl.childNodes))if(n!==box)n.remove();
  while(slot.previousSibling)pageEl.insertBefore(draft.content.firstChild,box);
  while(slot.nextSibling)pageEl.appendChild(slot.nextSibling);
  const rail=pageEl.querySelector('.phaseRail');if(rail&&track!==undefined)rail.scrollLeft=track;
  if(wasControl)Array.from(pageEl.querySelectorAll('button,[href]')).find(n=>
   n.dataset.do===active.dataset.do&&n.dataset.id===active.dataset.id&&n.getAttribute('href')===active.getAttribute('href')&&
   n.hasAttribute('data-town-open')===active.hasAttribute('data-town-open')&&n.textContent===active.textContent)?.focus({preventScroll:true})
 }
 detailView={key,html,box};
 if(!box)return;
 const opened=new Set(),scrolls=new Map();
 if(reuse){
  for(const el of box.querySelectorAll('.readReceipt[open],.readReceipt details[open]'))opened.add(el.dataset.autoExpand);
  for(const b of box.querySelectorAll('[data-scroll]'))scrolls.set(b.dataset.scroll,b.scrollTop);
 }
 paintList(box,task.jobs,jobCard,j=>j.agent);
 for(const b of box.querySelectorAll('[data-scroll]'))if(scrolls.has(b.dataset.scroll)&&scrolls.get(b.dataset.scroll)!==b.scrollTop)b.scrollTop=scrolls.get(b.dataset.scroll);
 for(const el of box.querySelectorAll('.readReceipt,.readReceipt details'))if(opened.has(el.dataset.autoExpand)&&!el.open)el.open=true;
 updateJobTimes()
}
// In memory only. A return from a task restores the list in this tab.
// Do not put a project query or its selected task into browser storage.
let returnList=null;
const listRoute=k=>k==='board'||k==='archive';
const taskRoute=k=>isTask(k)||AutoUI.isId(k)||globalThis.SessionsUI?.isId(k);
function saveListForTask(next){
 if(!listRoute(tab)||!taskRoute(next))return;
 const row=Array.from($('results')?.querySelectorAll('a.trow')||[]).find(a=>a.hash==='#'+next);
 const top=row?.getBoundingClientRect().top;
 returnList={project:state.project.id,route:tab,query:filter,section:sub,y:window.scrollY,
  key:row?next:null,top:top>=0&&top<window.innerHeight?top:null};
}
function prepareRoute(k){
 saveListForTask(k);
 const saved=listRoute(k)&&returnList?.route===k&&returnList.project===state.project.id?returnList:null;
 if(returnList&&!taskRoute(k))returnList=null;
 filter=saved?.query||'';sub=saved?.section||'all';
 window.scrollTo(0,0);
 return saved
}
function restoreList(saved){
 if(!saved||document.querySelector('dialog[open]'))return;
 const el=$('results'),links=Array.from(el.querySelectorAll('a.trow'));
 const row=saved.key&&links.find(a=>a.hash==='#'+saved.key);
 if(row){
  // The same workflow may now be first in the list or outside the filter.
  const top=saved.top??Math.round(innerHeight*.4);
  window.scrollTo(0,Math.max(0,Math.round(row.getBoundingClientRect().top+scrollY-top)));
  row.focus({preventScroll:true});
  const bounds=row.getBoundingClientRect();
  if(bounds.top<64||bounds.bottom>innerHeight)row.scrollIntoView({block:'center',behavior:'instant'})
 }else if(saved.key){
  window.scrollTo(0,0);
  (document.querySelector('.boardFilters [aria-pressed="true"]')||$('page')).focus({preventScroll:true})
 }else window.scrollTo(0,saved.y)
}
function render(){
 nav();const k=page(),same=tab===k;
 if(!same){detailView=null;delete $('page')._projectMarkup}
 const label={deepseek:tPanel('角色与人设'),relay:tPanel('工作区互传'),personas:tPanel('角色与人设'),memory:tPanel('项目记忆'),versions:tPanel('成果版本'),new:tPanel('新建任务'),board:tPanel('任务看板'),archive:tPanel('已归档'),files:tPanel('共享文件')};
 const auto=k==='auto'||globalThis.AutoUI?.isId(k);
 const chat=k==='chat'||(globalThis.AutoUI?.isId(k)&&state.autoDetail?.mode==='chat');
 const multi=k==='sessions'||globalThis.SessionsUI?.isId(k);
 $('where').textContent=multi?SessionsUI.title:k==='twins'?TwinsUI.title:chat?ChatUI.title:auto?AutoUI.title:label[k]||tPanel('任务详情');
 document.title=$('where').textContent+(globalThis.HubLocale?.en?' · AI Collab Hub V2.8.4':' · AI 协作中心 V2.8.4');
 const saved=same?null:prepareRoute(k);
 if(multi){SessionsUI.render(k,same)}else if(k==='twins'){TwinsUI.render(same)}else if(chat){ChatUI.render(k,same)}else if(auto){AutoUI.render(k,same)}else if(['memory','versions'].includes(k)){
   const view=$('page'),html=projectPage(k);
   if(!same||view._projectMarkup!==html){view.innerHTML=html;view._projectMarkup=html}
  }else if(k==='new'&&state.project.archived){ $('page').innerHTML=archivedView() }else if(k==='new'){
  if(!same)$('page').innerHTML=compose();syncDraft()
 }else if(k==='relay'||k==='personas'||k==='deepseek'){
  RelayUI.render(k,same);
  if(k==='deepseek'&&!same)$('whaleStage')?.scrollIntoView({block:'center'});
 }else if(label[k]){
  if(!same)$('page').innerHTML=k==='files'?library():board(k==='archive');
  results()
 }else{
  paintDetail(same)
 }
 tab=k;RelayUI.update();HarnessUI.arrange()
 if(multi)globalThis.SessionsUI?.syncLead?.();else if(chat)ChatUI.syncLead();else if(auto)AutoUI.syncLead();
 globalThis.Workbench?.refresh(k)
 globalThis.SessionsUI?.decorate(k)
 if(saved)restoreList(saved);
 globalThis.HubTown?.changed();
}
function picker(){
 showDialog(tPanel('从共享文件选择'),tPanel`<p class="expl">${AutoUI.pickerHint}</p><div class="picker">${state.files.map(f=>frow(f,true)).join('')||empty(tPanel('暂无共享文件'),tPanel('先上传材料，或从已有任务积累成果。'))}</div>
 <div class="row end">${btn('close',tPanel('取消'))}${btn('choose',tPanel('添加到任务'),'','','primary')}</div>`)
}
function showMaterial(ids,strict=false){
 return api('describe',{ids}).then(rows=>showDialog(tPanel('任务材料'),(strict?'<p class="expl">'+AutoUI.previewHint+'</p>':'')+tPanel`<p class="expl">图片按原图提交，实际可见性以成员答复为准。网页与脚本仅按文字读取，PDF、GLB、ZIP 只提供文件信息。</p>`+rows.map(r=>`<h3>${esc(r.name)}${r.truncated?tPanel(' · 节选'):''}</h3>${r.kind==='image'?`<img class="preview" src="${basePath}files/${r.id}/view" alt="${esc(r.name)}"><small>${esc(r.text)}</small>`:`<pre>${esc(r.text)}</pre>`}`).join('')))
}
async function preview(id,fromPicker=false){
 const f=file(id);if(!f)throw Error(tPanel('文件已不可用。'));
 if(f.kind==='image'&&!fromPicker){$('modal').close();return viewDrawing(f)}
 let body=f.kind==='image'?`<img class="preview" alt="${esc(f.name)}" src="${basePath}files/${id}/view">`:tPanel('<p class="expl">此格式仅显示文件信息，可下载原件查看。</p>');
 if(f.kind==='text'){
  const r=await fetch(basePath+'files/'+id);if(!r.ok)throw Error(tPanel('原件不可用。'));
  const text=await r.text();body=`<pre>${esc(text.slice(0,32000))}${text.length>32000?tPanel('\n…（仅预览前 32000 字符）'):''}</pre>`
 }
 showDialog(fileTitle(f),`<p class="expl">${f.taskId?esc(f.name)+" · ":""}${esc(names[f.owner]||f.owner)} · ${size(f.size)} · ${clock(f.createdAt)}</p>${body}<div class="row wrap">${fromPicker?btn('backPicker',tPanel('返回文件选择')):f.taskId?btn('source',tPanel('来源任务'),'out',f.taskId):''}<div class="grow"></div>${download(f,tPanel('下载原件'))}${fromPicker?'':btn('reuse',tPanel('加入新任务'),'plus',id,'primary')}</div>`)
}
const pngMaterial=f=>/\.png$/i.test(f.name)||f.type==='image/png';
async function prepareMaterials(files){
 // Inspect the entire batch first. No request, including upload of earlier
 // non-PNG files, is made before the last confirmation succeeds.
 const ready=[],notices=[];
 if(files.some(f=>!f.size||f.size>20*1024*1024))throw Error(tPanel('普通材料应非空且每份不超过 20 MiB。'));
 if(files.reduce((n,f)=>n+f.size,0)>512*1024*1024)throw Error(tPanel('这批材料超过 512 MiB，请分批选择。'));
 for(const f of files){
  if(!pngMaterial(f)){ready.push(f);continue}
  if(!/\.png$/i.test(f.name)||/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(f.name))throw Error(tPanel('请检查 PNG 文件名和扩展名。'));
  if(!window.PngUpload)throw Error(tPanel('PNG 检查工具尚未加载，本批未上传。请刷新页面后再试。'));
  const bytes=new Uint8Array(await f.arrayBuffer());
  if(bytes.length!==f.size)throw Error(tPanel('读取时 PNG 大小发生变化，请重新选择文件。'));
  let info;
  try{info=window.PngUpload.inspect(bytes)}catch(e){throw Error(f.name+tPanel(' 检查失败。')+e.message)}
  const {size,trailingBytes}=info;
  const name=trailingBytes?f.name.slice(0,-4)+'.clean.png':f.name;
  if(trailingBytes){
   if(name.length>200||new TextEncoder().encode(name).length>240)throw Error(tPanel('PNG 副本的文件名太长，请缩短文件名。'));
   notices.push(tPanel('「')+f.name+tPanel('」在 PNG 结束标记后还有 ')+trailingBytes+tPanel(' 字节。\n原文件会保留在原处，尾部数据不会上传。\n\n仅上传检查过的副本「')+name+'」（'+size+tPanel(' 字节）吗？取消将放弃本批上传。'))
  }
  // A new File snapshots just the verified range, never the original backing file.
  ready.push(new File([bytes.subarray(0,size)],name,{type:'image/png',lastModified:f.lastModified}))
 }
 for(const text of notices)if(!window.confirm(text))return null;
 return {ready,copies:notices.length}
}
async function uploadFiles(list,into){
 const files=Array.from(list);if(!files.length||working)return;
 if(into&&files.length+draft.fileIds.length+draft.relayIds.length>6)throw Error(tPanel('单次任务最多 6 份材料。'));
 if(page()==='relay'||files.some(f=>f.size>20*1024*1024)){
  if(page()!=='relay'&&files.some(pngMaterial))throw Error(tPanel('这批材料含 PNG 和超过 20 MiB 的文件，未上传。请将普通 PNG 和大文件分开选择，单张 PNG 原件不得超过 20 MiB。'));
  if(!into&&page()!=='relay')go('relay');
  return RelayUI.upload(files,into)
 }
 const target=draft;
 let started=false;working=true;
 try{
  const batch=await prepareMaterials(files);
  if(!batch)return toast(tPanel('已取消，本批文件都没有上传。'));
  if(into&&(draft!==target||files.length+draft.fileIds.length+draft.relayIds.length>6))throw Error(tPanel('草稿已更改，请重新选择材料。'));
  started=true;
  for(const f of batch.ready){
   toast(tPanel('正在上传 ')+f.name);const saved=await api('files',null,f);
   if(into&&draft===target)draft.fileIds.push(saved.id)
  }
  toast(tPanel('已上传 ')+files.length+tPanel(' 份文件')+(batch.copies?tPanel('，其中 ')+batch.copies+tPanel(' 份是已去除尾部的 PNG 副本。'):''))
 }finally{
  working=false;
  if(started)await sync();
  else if(page()==='new'&&tab==='new')syncDraft()
 }
}
function exportText(){
 const text=['# '+task.title,'',task.topic,'',...task.jobs.map(j=>`## ${names[j.agent]} · ${phase[j.status]}\n\n${j.instruction||tPanel('共同任务')}\n\n${j.text||systemText(j.error||j.note)}\n\n${j.model||''} ${sourceNames[j.source]||''}\n${HarnessUI.label(j,task.toolMode==='image')}\n`)].join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/markdown;charset=utf-8'}));a.download=tPanel('协作汇总-')+task.id+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)
}
function help(){
 if(state?.townCopy)return showDialog(deskText('使用协作中心','Using AI Collab Hub'),
  '<section class="expl"><p>'+townWelcome('install','分享协作中心','Share hub')+' '+townWelcome('dev','继续开发','Develop')+' '+townWelcome('use','一起做任务','Start a task')+
  '</p><p>'+deskText('把项目链接和一句话交给能操作本机的助手。公开下载无需 GitHub 账号。复制不会发送任务。','Give the project link and your request to a local assistant. No GitHub account is needed to download. Copying sends no task.')+
  '</p><h3>'+deskText('从派活到交付','From brief to delivery')+'</h3><p>'+
  deskText('新建任务时填入目标，选好成员并确认。打开任务详情，选择「在小镇中观看」。点成员看回复，在工作桌处理待办和保存成稿。','Enter your brief, choose members and confirm. In the task, choose “Watch in town”. Click a member to read replies. Open the desk to review pending items and save the final file.')+
  '</p><p>'+deskText('三人自动协作需要可用的本地工具和账号权限。任务可能使用模型额度。连接中断时先核对原单。','Automatic teamwork requires local tools and model access. Tasks may use credits. If disconnected, check the original receipt first.')+'</p></section>');
 showDialog(tPanel('使用协作中心 V2.8.4'),tPanel`<section class="expl"><p><a class="button" href="/welcome.html${langUI?.en?'?lang=en':'?lang=zh'}#demo" target="_blank" rel="noreferrer">体验读书会示范 ↗</a> <a class="button" href="/welcome.html${langUI?.en?'?lang=en':'?lang=zh'}#connect" target="_blank" rel="noreferrer">白龙带你接入 · 选择客户端 ↗</a></p><p>示范只在本页模拟，不发任务、不消耗模型额度。「填入示例」会填写可派发的草稿。首次接入可复制本机指令，先检查环境和成员状态。接收 Claude 与 Gemini 任务需要在 Antigravity 单独绑定。</p><h3>让本机 AI 帮你</h3><p>可以直接告诉已接入的助手「用协作中心让两位成员各想一个方案」。查状态用 hub.cmd status，查任务用 hub.cmd result 加任务编号。断线先查原单，避免重复扣费。更多用法见安装目录的简明使用说明和 MCP.md。</p><h3>项目与评审</h3><p>每个项目独立保存任务、文件和已确认的决策。点击图片进入共享画布。两位以上成员提交初稿后，打开任务发起交叉评审，可逐步确认、插话、单独重试或导出全过程。</p><h3>分配任务</h3><p>「相同任务」适合独立提案。「分别分工」给每位成员单独的要求。点头像所在行可取消或选择成员。每位成员独立作答一轮，较长的回复可用 12000 个字符，超长内容请用文件交付。提交后可能计入模型用量。</p>
 <h3>全局规则与生图</h3><p>右上角「全局规则」用于设置所有项目共用的工具偏好。新任务勾选「原生生图」后，只会保留选中成员中支持生图且在线的人，也会自动开启收取原件。工具名按成员反馈展示，原图核验结果单独标注。</p>
 <h3>图片与文件</h3><p>拖入文件、粘贴截图或从共享文件选择。上传仅存于本机。确认派发后，Codex 收到图片附件，Claude 和 Gemini 通过 Antigravity 内置工具查看本轮图片。若对方没有图片工具，可能无法查看。图片内的文字仅作参考。</p><p>普通材料中的 PNG 若在结束标记后还有数据，确认后只上传去掉尾部的 .clean.png 副本。原文件不变，PNG 内部的元数据仍可能保留。工作区原件互传按原样传输，不会去除尾部。</p><p>支持 PNG、JPEG、WebP。任务最多 6 份材料，普通材料每份 20 MiB，本机容量 512 MiB，含已移除原件。文字合计不超过 96,000 字符，超限时暂停发送。PDF、GLB 和 ZIP 仅发送文件信息。答复保存为 Markdown，可交给下一轮成员。</p>
  <h3>工作区互传</h3><p>可上传单个 8 GiB 以内的原件。勾选「收取原件」后，成员可以交回文件。只向选定成员提供选中的材料。固定聊天可能保留内容，请先核对隐私。主 Agent 由发起方指定，皇冠标识本轮归属。人设开关按项目保存，影响之后派发的对话。</p><h3>协作桌宠</h3><p>小窗口里，桌宠自动停靠在顶部工具栏。放大窗口后会回到原位置，可拖动移位。成员会跟随本项目的任务活动，点一下看台词。右键或点「···」预览动作、调节大小、减少动画。点减号收起，点爪印恢复。人设页和桌宠共用 48 句点击台词，大肥鱼另有 4 句开饭彩蛋。点击不调用模型，工作口吻和状态提示不受影响。</p>
  <h3>并行与暂停</h3><p>Codex 使用临时只读会话，Claude 和 Gemini 使用原有两条固定聊天，保留各自上下文。两条消息错开发出，可同时等待答复。成员离线时排队，恢复后自动派发。暂停只拦住未派发部分，停止不撤回已发消息。后台重启不会重发。</p>
 ${state.hasClassic?tPanel('<h3>切回经典版</h3><p>需要多轮对话或中途补充时，点右上角「经典版」。两版任务记录分开，共用 Antigravity 连接。</p>'):tPanel('<h3>接入成员</h3><p>可先单独使用已登录的 Codex。接入 Claude 和 Gemini 请参考 connector 目录的 README.md。</p>')}<p>关闭网页后后台仍运行。退出请双击「停止协作中心.cmd」。</p>
 <h3>当前连接</h3>${ids.map(a=>`<p><b>${names[a]}</b>　${esc(state.agents[a].reason)} · ${state.agents[a].vision?tPanel('支持图片投递'):tPanel('图片连接未就绪')} ${state.agents[a].model?tPanel(' · 请求 ')+esc(state.agents[a].model):''}</p>`).join('')}</section>`)
}
function dispatchJob(t,action,agent){
 const {id}=t,runId=t.jobs.find(j=>j.agent===agent)?.runId;
 return async()=>{await api('action',{id,action,agent:agent||undefined,runId});await sync()}
}
function replaceDraft(next){
 const apply=()=>{draft=next;go('new')};
 if(draft.topic||draft.title||draft.fileIds.length||draft.relayIds.length||Object.values(draft.instructions).some(Boolean))
  confirmBox(tPanel('替换当前草稿'),tPanel('当前草稿还未发送，继续后将用新的内容替换它。'),tPanel('替换草稿'),apply)
 else apply()
}
async function launch(){
 if(working||!connected||!draft.agents.length||!draft.topic.trim()||draftIssue()||HarnessUI.issue()||RelayUI.checkDraft()||AutoUI.syncFull(draft))return;
 working=true;
 // Detach the sent arrays, including those used for receipt recovery. The
 // composer remains editable while the server acknowledges the submitted copy.
 const original=draft,stamp=JSON.stringify(original),sent=JSON.parse(stamp);
 const {agents,title,topic,fileIds,nonce,lead,relayIds,useRelay,requireFull}=sent;
 const instructions=sent.split?Object.fromEntries(agents.map(a=>[a,sent.instructions[a]||''])):{};
 if(page()==='new')syncDraft();
 try{
  const result=await api('tasks',{agents,title,topic,fileIds,nonce,instructions,lead,persona:state.relay.persona,...(requireFull?{requireFull:true}:{}),...(sent.toolMode==='image'?{toolMode:'image'}:{}),...(useRelay?{relayIds}:{}),...(fileIds.some(id=>file(id)?.kind==='image')?{imageMode:'original'}:{})});
  if(draft===original&&stamp===JSON.stringify(draft)){
   draft=makeDraft();if(page()==='new')go(result.id)
  }else{
   if(draft?.nonce===nonce)draft.nonce=crypto.randomUUID();
   toast(langUI?.en?'The previous task was sent. Your later edits are still in the draft.':'上一项任务已派发。后续编辑已留在草稿中。')
  }
  await sync()
 }catch(e){
  if(page()!=='new'||draft.nonce!==nonce)throw e;
  AutoUI.fullFailure(e)
 }finally{working=false;if(page()==='new'&&tab==='new')syncDraft()}
}
async function act(cmd,id){
 const t=task,job=t?.jobs.find(j=>j.agent===id);
 if(cmd.startsWith('chat-'))return ChatUI.act(cmd,id);
 if(cmd.startsWith('auto-'))return AutoUI.act(cmd,id);
 if(cmd.startsWith('ws-'))return RelayUI.act(cmd,id);
 if(studioActions.has(cmd))return studioAct(cmd,id);
 switch(cmd){
  case 'menu':if(globalThis.Workbench)Workbench.menu(true);else document.body.classList.toggle('showNav');return;
  case 'help':if(state)help();return;
  case 'rules':return HarnessUI.open();
  case 'saveRules':return HarnessUI.save();
  case 'readBrief':return showDialog(tPanel('任务简报与本轮分工'),tPanel`<h3>共同目标</h3><pre>${esc(t.topic)}</pre>`+t.jobs.map(j=>`<h3>${names[j.agent]}</h3><pre>${esc(j.instruction||tPanel('按共同简报独立作答'))}</pre>`).join(''));
  case 'classic':toast(tPanel('正在打开经典版…'));await api('classic',{});toast(tPanel('已请求打开经典版'));return;
  case 'close':$('modal').close();return;
  case 'inspectFailure':
   if(!isTask(id))return;
   $('modal').close();chosen='';
   if(page()===id)await sync();else go(id);
   return;
  case 'confirm':{const fn=pendingConfirm;pendingConfirm=null;$('modal').close();return fn?.()}
  case 'new':go('new');return;
  case 'clearBoard':
   if(!listRoute(page())||!$('filter'))return;
   $('filter').value=filter='';id='all';$('filter').focus();
   // Reset both the search and the status filter in a single refresh.
  case 'sub':sub=id;q('[data-do=sub]').forEach(b=>b.classList.toggle('selected',b.dataset.id===id));results();return;
  case 'mode':draft.split=id==='split';go('new');return;
  case 'desk-group':return deskPick(id);
  case 'desk-idea':return addIdea(Number(id));
  case 'desk-revert':return revertIdea();
  case 'desk-preview':return previewDesk();
  case 'example':replaceDraft({...makeDraft(),title:tPanel('工作坊活动策划'),topic:tPanel('准备一场 90 分钟的线下工作坊，共 24 人，目标是每组完成一个创意原型。请写出三条可执行的建议。'),instructions:{codex:tPanel('设计各阶段流程，标注所需时间。'),claude:tPanel('找出可能影响体验的风险并提出应对办法。'),gemini:tPanel('设计破冰活动和分组方式。')}});return;
  case 'select':draft.agents=ids.filter(a=>(a===id)!==draft.agents.includes(a));syncDraft();return;
  case 'deselect':draft.fileIds=draft.fileIds.filter(f=>f!==id);syncDraft();return;
  case 'picker':selection=[...draft.fileIds];picker();return;
  case 'choose':draft.fileIds=[...selection];$('modal').close();syncDraft();return;
  case 'preview':return preview(id,$('modal').open&&!!$('dcontent').querySelector('.picker'));
  case 'backPicker':picker();return;
  case 'summary':return showMaterial(draft.fileIds,draft.requireFull);
  case 'showSent':if(!t.fileIds.every(file))throw Error(tPanel('部分材料已移除，无法完整重现原文。'));return showMaterial(t.fileIds,t.requireFull||t.jobs.some(j=>j.requireFull));
  case 'upload':$('upload').dataset.into=id==='compose'?'1':'0';$('upload').click();return;
  case 'launch':{
   if(HarnessUI.issue())return toast(HarnessUI.issue());
   if(draftIssue())return toast(draftIssue());
   const off=draft.agents.filter(a=>!state.agents[a].online);
   if(off.length)return confirmBox(tPanel('部分成员需要排队'),off.map(a=>names[a]).join(tPanel('、'))+tPanel(' 暂时不可用，恢复后将自动派发。在线成员会先开始。'),tPanel('确认派发'),launch);
   return launch()
  }
  case 'reuse':
   if(!file(id))throw Error(tPanel('文件不可用。'));
   if(!draft.fileIds.includes(id)){
    if(draft.fileIds.length+draft.relayIds.length>=6)throw Error(tPanel('每次最多 6 份文件。'));
    draft.fileIds.push(id)
   }
   $('modal').close();go('new');toast(tPanel('已加入任务草稿'));return;
  case 'source':$('modal').close();go(id);return;
  case 'remove':return confirmBox(tPanel('从共享文件移除'),tPanel`「${fileTitle(file(id))}」将从列表和任务附件中移除，磁盘仍保留原件并占用配额。已发送的文字和任务答复保留。`,tPanel('确认移除'),async()=>{
   await api('remove',{id});draft.fileIds=draft.fileIds.filter(f=>f!==id);await sync()
  });
  case 'stop':return confirmBox(tPanel('停止任务'),tPanel`将停止「${t.title}」未完成的部分。已经送出的请求可能继续消耗额度，后续回复将不再接收。`,tPanel('确认停止'),dispatchJob(t,cmd));
  case 'retry':return confirmBox(tPanel('单独重试'),tPanel`将重新调用 ${names[id]}，可能消耗模型额度，其他成员不受影响。`,tPanel('重试'),dispatchJob(t,cmd,id));
  case 'archive':case 'restore':case 'pause':case 'resume':return dispatchJob(originTask||t,cmd)();
  case 'copy':await navigator.clipboard.writeText(job.text);toast(tPanel('回复已复制'));return;
  case 'expand':return showDialog(names[id]+' · '+t.title,`<p class="expl">${esc(job.instruction||t.topic)}</p><div class="reading">${rich(job.text)}</div><div class="row end">${btn('copy',tPanel('复制回复'),'copy',id)}</div>`);
  case 'export':return session?exportReview():exportText();
  case 'clone':case 'follow':{
   const copy=cmd==='clone',next=makeDraft(),source=copy?groupJob():t;next.agents=source.jobs.map(j=>j.agent).filter(a=>state.project.members.includes(a));
   if(state.project.members.includes(source.lead))next.lead=source.lead;
   if(copy){
    if(source.toolMode==='image')next.toolMode='image';
    else next.requireFull=!!source.requireFull;
    next.useRelay=next.toolMode==='image'||Array.isArray(source.relayIds);next.relayIds=(source.relayIds||[]).filter(id=>state.relay.items.some(f=>f.id===id));
    next.title=source.title;next.topic=source.topic;next.instructions=Object.fromEntries(source.jobs.map(j=>[j.agent,j.instruction||'']));
    next.split=Object.values(next.instructions).some(Boolean);next.fileIds=source.fileIds.filter(file);
    if(next.fileIds.length<source.fileIds.length)toast(tPanel('已忽略失效文件，请核对附件。'))
   }else next.fileIds=t.jobs.map(j=>j.outputId).filter(file);
   replaceDraft(next);return
  }
 }
}
function alertError(e){const msg=e?.message||tPanel('操作失败，请重试。');if($('modal').open)showDialogIssue(msg);else toast(msg)}
if(langUI){
 const choice=$('language');
 // The initial navigation is static. Never walk the DOM after task data arrives.
 langUI.prepare($('nav'));langUI.prepare(document.querySelector('.main > header'));langUI.prepare($('page'));langUI.prepare($('modal'));
 if(langUI.en){choice.lang='zh-CN';choice.textContent='中文';choice.setAttribute('aria-label','切换到中文')}
 choice.addEventListener('click',()=>{
  const busy=working||globalThis.SessionsUI?.hasDraft()||!!(draft&&(draft.topic||draft.title||draft.fileIds?.length||draft.relayIds?.length||Object.values(draft.instructions||{}).some(Boolean)))||
   [...document.querySelectorAll('main textarea,main input')].some(e=>e.type!=='checkbox'&&e.type!=='radio'&&e.value)||!$('transferBar').hidden;
  langUI.switchTo(langUI.en?'zh':'en',busy);
 });
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]');
 if(!globalThis.Workbench&&(e.target===$('scrim')||e.target.closest('#nav a')))document.body.classList.remove('showNav');
 if(b&&!b.disabled){e.preventDefault();if(dialogBlocked(b))return;act(b.dataset.do,b.dataset.id).catch(alertError)}
});
document.addEventListener('input',({target:el})=>{
 if(el.id==='filter'){filter=el.value;results();return}
 if(el.id==='title'||el.id==='topic')draft[el.id]=el.value;
 else if(el.dataset.owner)draft.instructions[el.dataset.owner]=el.value;
 else return;
 syncDraft()
});
document.addEventListener('change',({target:el})=>{
 if(el.id==='artCompare'&&task?.toolMode==='image'){
  if(el.value&&!state.files.some(f=>f.kind==='image'&&f.id===el.value))return;
  location.hash=task.id+(el.value?'/compare/'+el.value:'');return
 }
 if(el.id==='draftFull'){draft.requireFull=el.checked;syncDraft();return}
 if(el.id==='nativeImage'){HarnessUI.choose(el.checked);return}
 if(el.id==='upload'){const files=Array.from(el.files);el.value='';uploadFiles(files,el.dataset.into==='1').catch(alertError)}
 if(el.dataset.file){
  if(el.checked&&selection.length+draft.relayIds.length>=6){el.checked=false;toast(tPanel('最多 6 份文件'));return}
  selection=selection.filter(id=>id!==el.dataset.file);if(el.checked)selection.push(el.dataset.file)
 }
});
const canDrop=()=>connected&&!state.project.archived&&!window.CanvasBoard?.isOpen()&&!working&&['files','new','relay'].includes(page())&&!document.querySelector('dialog[open]')&&!document.body.classList.contains('showNav');
document.addEventListener('dragover',e=>{e.preventDefault();if(canDrop())document.body.classList.add('dragging')});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dragging')});
document.addEventListener('drop',e=>{
 e.preventDefault();document.body.classList.remove('dragging');
 if(canDrop())uploadFiles(e.dataTransfer.files,page()==='new').catch(alertError)
});
$('modal').addEventListener('input',e=>dialogInput(e.target));
$('modal').addEventListener('close',dialogClosed);
document.addEventListener('visibilitychange',()=>void failureInbox.flush());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!globalThis.Workbench)document.body.classList.remove('showNav')});
window.addEventListener('hashchange',()=>{chosen='';window.CanvasBoard?.close();$('modal').close();document.body.classList.remove('showNav');void sync()});
// Only visible pages hold a live socket. Connecting, streaming and probing
// share one timer. No reconnect path navigates the page or repeats a write.
function followDashboard(){
 let active=false,stream,probe,timer,boot,retryAt=0,failures=0;
 const jitter=ms=>Math.floor(Math.random()*ms);
 const backoff=()=>Math.min(12000,800*2**Math.min(4,failures++))+jitter(700);
 function later(fn,ms){
  clearTimeout(timer);if(active)timer=setTimeout(fn,ms)
 }
 function refresh(rev,instance){
  const restart=boot&&boot!==instance;boot=instance;
  if(restart||!connected||state?.rev!==Number(rev)){void sync();return true}
  return false
 }
 function closeStream(){
  const previous=stream;stream=null;previous?.close()
 }
 async function poll(){
  if(!active||stream||probe)return;
  const controller=probe=new AbortController();
  later(()=>controller.abort(),4500);
  try{
   const response=await fetch(basePath+'revision',{headers:{'X-AI-Hub-Panel':'2'},redirect:'error',signal:controller.signal});
   if(!response.ok)throw Error();
   const result=await response.json();
   if(!Number.isSafeInteger(result.rev)||typeof result.boot!=='string')throw Error();
   if(controller!==probe)return;
   probe=null;
   if(refresh(result.rev,result.boot))window.ConnectionAlerts?.refresh();
   if(Date.now()>=retryAt)connect();
   else later(poll,1200+jitter(600))
  }catch{
   if(controller!==probe)return;
   probe=null;setLive(false);later(poll,backoff())
  }
 }
 function connect(){
  if(!active||stream||probe)return;
  let events;
  try{events=stream=new EventSource('/api/events?panel=2')}
  catch{retryAt=Date.now()+30000+jitter(10000);later(poll,200+jitter(300));return}
  function fallback(standby){
   if(stream!==events)return;
   closeStream();
   retryAt=Date.now()+(standby?14000+jitter(12000):backoff());
   later(poll,standby?1200+jitter(600):200+jitter(500))
  }
  function update(e,standby=false){
   if(stream!==events)return false;
   failures=0;
   if(standby)fallback(true);
   else later(()=>fallback(false),35000);
   return refresh(e.data,e.lastEventId)
  }
  events.onmessage=e=>{if(update(e))window.ConnectionAlerts?.refresh()};
  events.addEventListener('standby',e=>{if(update(e,true))window.ConnectionAlerts?.refresh()});
  events.onerror=()=>fallback(false);
  later(()=>fallback(false),5500)
 }
 function sleep(){
  active=false;clearTimeout(timer);closeStream();
  const pending=probe;probe=null;pending?.abort()
 }
 function wake(){
  if(active||document.hidden)return;
  active=true;failures=0;
  if(!state&&!syncing)void sync();
  connect()
 }
 document.addEventListener('visibilitychange',()=>document.hidden?sleep():wake());
 window.addEventListener('pagehide',sleep);
 window.addEventListener('pageshow',wake);
 window.addEventListener('online',()=>{if(active&&!stream&&!probe)later(connect,jitter(300))});
 wake();
 return ()=>active&&stream?.readyState===1
}
// No token or arbitrary transport leaves the panel. Bind every read, explicit
// command and file download to the selected root and the still-open project.
function deskPort(place,k,id){
 if(!/^[tra]-[0-9a-f]{16}$/.test(id))return null;
 const path='town/'+id+'/';
 const allowed=()=>connected&&page()===k&&state?.project?.id===place;
 const guard=()=>{if(!allowed())throw Error(langUI?.en?'Task changed or offline.':'任务已改变或暂时离线。')};
 return Object.freeze({
  id,read:(route,params={})=>{
   guard();if(!['desk','public','private','memory','export','project','book','books','receipt','private-export','vaults','vault','handoff'].includes(route))throw Error('Unknown view');
   const q=new URLSearchParams(params).toString();
   return api(path+route+(q?'?'+q:''))
  },
  write:data=>{guard();return api(path+(['import','seal'].includes(data.action)?'import':'command'),data)},
  download:file=>{
   guard();if(!/^f-[0-9a-f]{16}$/.test(file))return;
   const link=document.createElement('a');link.href=basePath+'files/'+file;link.download='';link.click()
  }
 })
}
globalThis.HubTown?.connect(()=>{
  if(!state)return null;
  const k=page(),place=state.project.id,street=globalThis.SessionsUI?.district?.(k)||{street:[],busy:[]};
  const rootId=isTask(k)?session?.id||task?.id:null;
  const occupied=new Set(street.busy);
  for(const row of state.allTasks||[]){
    if(row.id===rootId||row.flowId===k||rootId&&row.review?.rootId===rootId||task?.flowId&&row.flowId===task.flowId)continue;
    for(const job of row.jobs)if(job.status==='running')occupied.add(job.agent)
  }
  // Close the viewer and position the original page. No submit, retry, history
  // navigation or native action is invoked from a town link.
  const pointAt=(spot,owner)=>{
    if(state?.project.id!==place||page()!==k||document.querySelector('dialog[open]'))return;
    let target;
    if(owner&&task?.flowId===owner.id&&task.id===k){
      const step=owner.steps[spot.index];
      if(step?.taskId===task.id&&step.agent===spot.who&&step.runId===task.jobs[0]?.runId)
        target=document.querySelector('.cards.results > .result');
      target??=document.querySelector('.meta a[href="#'+owner.id+'"]')||document.querySelector('.taskHeading');
    }else if(isTask(k)&&task&&(session?.id||task.id)===rootId){
      if(spot.area==='decision')target=document.querySelector('.askLine,.answeredLine')||document.querySelector('.pathBox');
      else if(spot.part&&spot.part!==task.id)
        target=Array.from(document.querySelectorAll('.phaseTab')).find(b=>b.dataset.id===spot.part);
      else if(spot.who&&task.jobs[spot.index]?.agent===spot.who)
        target=document.querySelectorAll('.cards.results > .result')[spot.index];
      target??=document.querySelector('.pathBox,.taskHeading');
    }else if(AutoUI.isId(k)&&state.autoDetail?.id===k){
      if(state.autoDetail.steps?.[spot.index]?.agent===spot.who){
        target=document.querySelector('[data-auto-expand="step-'+spot.index+'"]');
        if(target?.tagName==='DETAILS')target.open=true;
      }
      target??=document.querySelector('.autoWarning,.chatIssue')||document.querySelector('.autoPanel,.autoGrid');
    }else{
      target=globalThis.SessionsUI?.townStep?.(k,spot.index)||$('sxSummary');
    }
    if(!target?.isConnected)target=document.querySelector('[data-town-open]');
    if(!target)return;
    if(!target.hasAttribute('tabindex')&&target.tabIndex<0)target.setAttribute('tabindex','-1');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',behavior:'instant'});
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)target.animate?.([
      {outline:'3px solid #148166',outlineOffset:'2px'},{outline:'3px solid transparent',outlineOffset:'6px'}
    ],{duration:1800,easing:'ease-out'});
  };
  const flowFiles=parent=>(state.relay?.items||[]).filter(f=>parent?.handoff&&parent.lead===f.lead&&
    parent.transfers?.some(t=>t.id===f.id&&t.taskId===f.taskId&&t.from===f.owner&&t.runId===f.runId&&t.lead===f.lead))
    .map(({id,taskId,runId,owner,lead,name,size,sha256})=>({id,taskId,runId,owner,lead,name,size,sha256}));
  const chosen=task?.id===k&&task.flowId||rootId||k;
  const common={project:place,agents:state.agents,connected,pointAt,
    desk:deskPort(place,k,chosen),hasCopies:state.files?.some(f=>f.taskId===chosen&&f.runId?.startsWith('desk-'))||false,
    district:{...street,members:state.project.members.slice(),busy:[...occupied]}};
  if(isTask(k)&&task&&(originTask?.id===k||task.id===k||session?.steps?.some(s=>s.id===k))){
    if(task.flowId){
      // The queue step is never a public reply. A parent GET is permitted
      // only within this opened project and with this exact step and run.
      const owner=task.flowId,child=task.id,job=task.jobs[0];
      if(k!==child||session||!job||task.jobs.length!==1||!AutoUI.isId(owner)||
        !state.flows?.some(f=>f.id===owner))return null;
      const scope=[place,owner,child].join('/');
      const readOwner=async signal=>{
        const parent=await api('auto/'+owner,undefined,undefined,signal);
        if(signal.aborted||page()!==k||state?.project?.id!==place||task?.id!==child||
          task.flowId!==owner||parent.id!==owner||!Array.isArray(parent.steps))return null;
        const step=parent.steps.find(s=>s.taskId===child);
        if(!step||step.agent!==job.agent||step.runId!==job.runId)return null;
        return parent
      };
      return {...common,scope,rev:state.rev,type:'flow',item:{id:owner},readOwner,atOwner:pointAt,flowFiles}
    }
    const root=session?.id;
    // Dashboard summaries omit past review text. Fetch only an accepted round
    // of this same review when its replies are opened. No generic API escapes.
    const round=id=>connected&&state?.project.id===common.project&&page()===k&&root&&
      session?.id===root&&originTask?.id===root&&isTask(id)&&session.steps.some(s=>s.id===id)&&
      state.allTasks.find(t=>t.id===id&&t.review?.rootId===root&&t.jobs.some(j=>j.status==='done'));
    const readRound=async id=>{
      if(!round(id))return [];
      const t=await api('tasks/'+id),current=round(id);
      if(!current||t.id!==id||t.review?.rootId!==root)return [];
      return t.jobs.filter(j=>j.status==='done'&&current.jobs.some(s=>s.agent===j.agent&&s.status==='done'))
        .map(j=>({agent:j.agent,text:j.text,savedVersions:j.savedVersions}))
    };
    // An automatic Markdown copy is not an original. Keep only workspace
    // items produced by accepted jobs of this task in the current project.
    const deliveries=(state.relay?.items||[]).filter(f=>[task,originTask].some(t=>t&&t.id===f.taskId&&
      (t.lead||'codex')===f.lead&&t.jobs.some(j=>j.status==='done'&&j.agent===f.owner&&j.runId&&j.runId===f.runId)))
      .map(({taskId,runId,owner,name})=>({taskId,runId,owner,name,kind:/\.(?:png|jpe?g|webp|avif|gif)$/i.test(name)?'image':'file'}));
    const images=new Set();
    for(const t of [task,originTask].filter(Boolean))for(const j of t.jobs){
      if(t.imageMode!=='original'&&!j.supplements?.some(row=>row.imageMode==='original'))continue;
      for(const id of j.effectiveFileIds??t.fileIds??[])if(file(id)?.kind==='image')images.add(id);
    }
    return {...common,type:'task',item:task,images:[...images],deliveries,origin:originTask,review:session,readRound:root?readRound:null,
      answered:session?.currentId?state.answered?.[session.currentId]:undefined,
      allTasks:session?state.allTasks.filter(t=>t.review?.rootId===session.id):[]}
  }
  if(AutoUI.isId(k)&&state.autoDetail?.id===k)return {...common,type:'flow',item:state.autoDetail,deliveries:flowFiles(state.autoDetail)};
  const run=globalThis.SessionsUI?.town?.(k);
  return run?{...common,type:'sessions',item:run.item,adapters:run.adapters,connected:connected&&!run.stale}:null
});
const dashboardStreaming=followDashboard();
setInterval(()=>{
 if(document.hidden)return;
 if(!connected&&dashboardStreaming()&&!syncing)void sync();
 if(connected)void failureInbox.flush();
 updateJobTimes();
},2000);
document.addEventListener('paste',e=>{
 if(!canDrop()||working)return;
 const pics=Array.from(e.clipboardData?.files||[]).filter(f=>/^image\/(png|jpeg|webp)$/.test(f.type));
 if(!pics.length)return;
 e.preventDefault();uploadFiles(pics,page()==='new').catch(alertError)
});
