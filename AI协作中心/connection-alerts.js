'use strict';
// The service decides which connections require intervention. This UI only
// reads its current verdict, independently of the active route or task list.
(()=>{
 const anchor=document.getElementById('connection');
 if(!anchor||typeof api!=='function'||document.getElementById('connectionNotice'))return;
 const t=(zh,en)=>globalThis.HubLocale?.en?en:zh;
 function node(tag,text,id){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(id)el.id=id;
  if(tag==='button')el.type='button';
  return el
 }
 const button=node('button','','connectionNotice'),count=node('b');
 button.hidden=true;
 button.setAttribute('aria-haspopup','dialog');
 button.setAttribute('aria-controls','connectionAlerts');
 button.title=t('连接提醒','Connection alerts');
 button.append(node('span',button.title),count);
 anchor.after(button);

 const dialog=node('dialog','','connectionAlerts');
 dialog.setAttribute('role','alertdialog');
 dialog.setAttribute('aria-labelledby','connectionQuestion');
 dialog.setAttribute('aria-describedby','connectionAdvice');
 const title=node('h2',t('连接需要处理，现在检查吗？','Check the affected connections now?'),'connectionQuestion');
 title.tabIndex=-1;title.autofocus=true;
 const advice=node('p',t('协作中心未自动重启客户端，也未重发请求。已投递的调用可能计费，请先核对原单。重启前请保存工作并核对正在运行的任务。',
  'The hub has not restarted any app or resent any request. Sent calls may incur charges. Check the original run, save your work and check active tasks before restarting.'),'connectionAdvice');
 const list=node('div','','connectionIssues'),status=node('div','','connectionOutcome');
 status.setAttribute('role','status');
 const later=node('button',t('稍后提醒','Remind me later'),'connectionLater');
 const recheck=node('button',t('我已处理，重新检查','I’ve addressed it. Check again'),'connectionRecheck');
 recheck.className='primary';
 const actions=node('div','','connectionActions');
 const guide=node('a',t('接入指南 ↗','Connection guide ↗'),'connectionGuide');
 guide.href='/welcome.html?lang='+t('zh','en')+'#connect';
 guide.target='_blank';guide.rel='noreferrer';
 actions.append(guide,later,recheck);
 dialog.append(title,list,advice,status,node('small',t('稍后提醒将暂停弹窗 15 分钟。也可随时点顶部的「连接提醒」。',
  'Reminders pause for 15 minutes. You can reopen Connection alerts in the toolbar at any time.')),actions);
 document.body.append(dialog);

 // Persist only opaque issue IDs and expiry times, never names or messages.
 const key='ai-hub:connection-alerts:1',delay=15*60*1000;
 let muted=new Map(),memoryOnly=false,alerts=[],signature='',reading=false,queued=false,unconfirmed=false,timer,requested=false;
 function load(){
  if(memoryOnly)return;
  try{muted=new Map(JSON.parse(localStorage.getItem(key)||'[]'))}catch{/* Private browsing can disable storage. */}
 }
 function save(){
  if(memoryOnly)return;
  try{if(muted.size)localStorage.setItem(key,JSON.stringify([...muted]));else localStorage.removeItem(key)}
  catch{memoryOnly=true}
 }
 function defer(){
  if(!dialog.open)return;
  load();
  const until=Date.now()+delay;
  for(const item of alerts)muted.set(item.id,until);
  save();dialog.close()
 }
 function due(){
  return alerts.some(item=>!(muted.get(item.id)>Date.now()))
 }
 function show(force=false){
  if(!alerts.length||dialog.open||document.hidden||document.querySelector('dialog[open]')||
     document.body.classList.contains('showNav')||window.CanvasBoard?.isOpen())return;
  const active=document.activeElement;
  if(!force&&(unconfirmed||!due()||!document.hasFocus()||active?.isContentEditable||
     active?.matches('input,textarea,select,[role="textbox"],[role="combobox"]')||
     document.body.classList.contains('dragging')||typeof working!=='undefined'&&working||
     typeof studioLock!=='undefined'&&studioLock))return;
  dialog.showModal()
 }
 function row(item){
  const section=node('section');
  const kind=item.code==='restart_required'?t('需要手动重启','Manual restart needed'):t('请检查连接','Check connection');
  section.append(node('strong',item.harness+' · '+item.agent),node('b',kind),
   node('p',t(item.reason,item.reasonEn)),node('p',t(item.action,item.actionEn)));
  return section
 }
 function update(data,manual){
  if(!Array.isArray(data?.alerts)||!data.alerts.every(item=>['restart_required','connection_check'].includes(item?.code)&&
   ['id','agent','harness','reason','action','reasonEn','actionEn'].every(k=>typeof item[k]==='string'&&item[k].trim())))throw Error();
  const unique=new Map(data.alerts.map(item=>[item.id,item]));
  alerts=[...unique.values()];
  unconfirmed=false;
  load();
  const size=muted.size;
  for(const [id,until] of muted)if(!unique.has(id)||!Number.isFinite(until)||until<=Date.now()||until>Date.now()+delay)muted.delete(id);
  if(size!==muted.size)save();
  button.hidden=!alerts.length;
  const current=JSON.stringify(alerts);
  if(current!==signature){
   signature=current;
   count.textContent=String(alerts.length);
   button.setAttribute('aria-label',button.title+' ('+alerts.length+')');
   list.replaceChildren(...alerts.map(row))
  }
  status.textContent=manual&&alerts.length?t('重新检查后仍有连接需要处理。','Some connections still need attention.'):'';
  if(!alerts.length){
   if(dialog.open)dialog.close();
   if(requested&&typeof toast==='function')toast(t('当前没有接入端报告连接异常。请回原单核对回执和材料。','No connector reports an issue. Check the original receipts and materials.'));
   requested=false;return
  }
  show(requested);requested=false
 }
 async function poll(manual=false){
  if(manual){
   if(recheck.disabled)return;
   recheck.disabled=true;
   status.textContent=t('正在重新检查连接…','Checking connections…')
  }
  // A manual check made mid-poll needs a fresh read after that request.
  if(reading){if(manual)queued=true;return}
  reading=true;
  try{
   const data=await api('attention');
   if(!queued)update(data,manual)
  }catch{
   if(!queued){
    unconfirmed=true;
    status.textContent=t('暂时无法确认连接状态，以上是上次检查结果。请稍后重新检查。',
     'Unable to verify the connection. These are the last known results. Check again later.')
    if(requested){
     if(alerts.length)show(true);
     else if(typeof toast==='function')toast(t('无法核对连接。请检查协作中心和客户端是否在线。','Unable to check connections. Check the hub and client.'));
     requested=false
    }
   }
  }finally{
   reading=false;
   if(queued){queued=false;recheck.disabled=false;void poll(true)}
   else recheck.disabled=false
  }
 }
 button.addEventListener('click',()=>show(true));
 recheck.addEventListener('click',()=>void poll(true));
 later.addEventListener('click',defer);
 dialog.addEventListener('cancel',e=>{e.preventDefault();defer()});
 // Wait for the next focus target before deciding whether to interrupt.
 function settled(){
  if(!alerts.length||dialog.open||!due())return;
  clearTimeout(timer);
  timer=setTimeout(()=>show(),650)
 }
 document.addEventListener('focusout',settled);
 document.addEventListener('close',settled,true);
 window.addEventListener('storage',e=>{
  if(e.key!==key)return;
  load();
  if(dialog.open&&!due())dialog.close()
 });
 const refresh=()=>{if(!document.hidden)void poll()};
 // The project event stream can signal an incident before the next poll.
 // Run details also provide a manual check, including for snoozed alerts.
 window.ConnectionAlerts=Object.freeze({refresh,check(){requested=true;return poll(true)}});
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener('focus',refresh);
 setInterval(refresh,5000);
 refresh()
})();
