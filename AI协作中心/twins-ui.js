'use strict';
// Drafts stay in this tab. The server alone chooses the two conversations.
globalThis.TwinsUI=(()=>{
 const t=(zh,en)=>globalThis.HubLocale?.en?en:zh;
 const title=t('双 Gemini','Dual Gemini'),letters=['A','B'];
 const status={waiting:t('等待投递','Waiting'),sent:t('已发送','Sent'),done:t('已回复','Answered'),error:t('未完成','Failed'),stopped:t('已停止等待','Stopped')};
 const running=e=>e?.lanes.some(l=>l.status==='waiting'||l.status==='sent');
 const valid=e=>/^g-[a-f0-9]{16}$/.test(e?.id)&&Array.isArray(e.lanes)&&e.lanes.length>0&&e.lanes.length<=2&&
   new Set(e.lanes.map(l=>l.lane)).size===e.lanes.length&&e.lanes.every(l=>letters.includes(l.lane)&&Object.hasOwn(status,l.status));
 const done=e=>!!e?.canContinue&&e.lanes.every(l=>l.status==='done')&&(!!e.parent||e.lanes.length===2);
 const stores=new Map();
 let current,timer;
 const visible=s=>current===s&&location.hash==='#twins'&&state.project.id===s.project&&!!$('twinsPanel');
 const hasDraft=()=>[...stores.values()].some(s=>s.pending||s.uncertain||[...s.drafts.values()].some(d=>d.A||d.B));
 const form=s=>{
  if(!s.drafts.has(s.parent))s.drafts.set(s.parent,{A:'',B:''});
  return s.drafts.get(s.parent)
 };
 const find=(s,id)=>s.entries.find(e=>e.id===id);
 const selected=s=>find(s,s.selection)||s.entries[0];
 const caption=e=>clock(e.createdAt)+' · '+e.id;
 const problem=t('请先核对原会话。已投递的请求可能消耗额度，系统不会自动重发。','Check the original chats. Sent requests may use credits. Nothing will be resent automatically.');
 function field(k){
  const other=k==='A'?'B':'A';
  return `<div class="twField" data-lane="${k}">
   <div class="twRow"><label for="twQuestion${k}"><span class="twLetter">${k}</span>Gemini ${k}</label>
    <button type="button" class="quiet" data-copy="${k}">${icon('copy')}${t('复制到 ','Copy to ')+other}</button></div>
   <textarea rows="4" id="twQuestion${k}" aria-describedby="twCount${k} twHint" autocomplete="off" placeholder="${t('输入给 '+k+' 的任务','Enter the task for '+k)}"></textarea>
   <small class="twCount" id="twCount${k}"></small>
  </div>`
 }
 function mount(s){
  $('page').innerHTML=`<div id="twinsPanel">
   <a class="sxBack" href="#sessions">${icon('team')}${t('成员与会话','Members & sessions')}</a>
   <div class="intro"><div><h1>${title}</h1><p>${t('旧版双会话。已开过的聊天仍可在此核对和续答。','Legacy pairs. Check earlier replies or follow up here.')}</p></div>
    <span id="twConnection" role="status"></span></div>
   <section class="surface twCard" aria-labelledby="twHeading">
    <div class="twRow"><h2 id="twHeading" tabindex="-1"></h2><button id="twNew" type="button">${icon('plus')}${t('切换到新对话','New pair')}</button></div>
    <p id="twHint"></p><div class="twGrid">${letters.map(field).join('')}</div>
    <div class="twFoot"><p>${t('两条聊天共享同一交换目录。客户端可能切换模型。每栏消耗一次调用额度，失败不会自动重发。','Both chats share an exchange folder. The client may switch models. Each submitted field uses one call. Failed requests are never resent automatically.')}</p>
     <button class="primary" type="button" id="twSubmit" disabled></button></div>
    <div id="twProblem" role="alert"></div>
    <button type="button" id="twLookup" hidden>${t('只读核对原单','Check original receipt')}</button>
    <button type="button" id="twUnlock" hidden>${t('已人工核对，解除保护','I checked the chats. Unlock')}</button>
   </section>
   <section class="twHistory" aria-labelledby="twReplies">
    <div class="twRow"><h2 id="twReplies">${t('原回复','Original replies')}</h2>
     <select id="twSelect" aria-label="${t('选择轮次','Select a round')}"></select>
     <button type="button" id="twRefresh">${icon('retry')}${t('刷新','Refresh')}</button>
     <button type="button" id="twStop" hidden>${icon('stop')}${t('停止本地等待','Stop waiting locally')}</button>
     <button type="button" id="twFollow" hidden>${t('继续原对话','Continue chats')}${icon('arrow')}</button>
    </div>
    <div id="twHistoryNote" role="status"></div><div id="twResults" class="twGrid"></div>
   </section></div>`;
  const panel=$('twinsPanel');
  for(const k of letters){
   const el=$('twQuestion'+k);
   el.oninput=()=>{form(s)[k]=el.value;controls(s)};
   panel.querySelector('[data-copy="'+k+'"]').onclick=()=>{
    const to=k==='A'?'B':'A',d=form(s);
    if(d[to]&&d[to]!==d[k]&&!confirm(t('覆盖 '+to+' 栏草稿吗？','Replace draft '+to+'?')))return;
    d[to]=d[k];$('twQuestion'+to).value=d[to];controls(s)
   }
  }
  $('twSelect').onchange=ev=>{s.selection=ev.target.value;paint(s)};
  $('twRefresh').onclick=()=>void refresh(s);
  $('twSubmit').onclick=()=>void submit(s);
  $('twLookup').onclick=()=>void lookup(s);
  $('twUnlock').onclick=()=>{
   if(!s.pending&&s.uncertain&&confirm(t('已核对原单和两条聊天吗？解除保护不会发送任务，之后再次提交可能重复计费。','Did you check the receipt and both chats? Unlocking sends nothing. Another submission may cost credits again.'))){
    s.uncertain=null;s.issue='';paint(s)
   }
  };
  $('twStop').onclick=()=>{
   const entry=selected(s);
   if(running(entry)&&confirm(t('停止本轮本地等待吗？已发出的调用可能继续运行并计费。','Stop waiting locally for this round? Sent calls may still run and use credits.')))void write(s,{action:'stop',id:entry.id})
  };
  $('twFollow').onclick=()=>{const e=selected(s);if(done(e))switchForm(s,e.id)};
  $('twNew').onclick=()=>switchForm(s,'');
  fill(s)
 }
 function switchForm(s,parent){
  if(s.pending||s.uncertain)return;
  s.parent=parent;s.issue='';fill(s);paint(s);$('twQuestionA').focus()
 }
 function fill(s){
  for(const k of letters)$('twQuestion'+k).value=form(s)[k]
 }
 function announce(s){
  if(!visible(s)||document.hidden||document.querySelector('dialog[open]')||typeof showDialog!=='function')return;
  const e=selected(s);if(!e)return;
  const failures=e.lanes.filter(l=>l.error||l.status==='error');
  if(!failures.length)return;
  const marker='twins-alert:'+s.project+':'+e.id+':'+failures.map(l=>l.lane).join('');
  if(s.alerted===marker)return;
  try{if(sessionStorage.getItem(marker))return;sessionStorage.setItem(marker,'1')}catch{}
  s.alerted=marker;
  const details=failures.map(l=>'<p><b>Gemini '+l.lane+'</b> · '+esc(l.error||status[l.status])+'</p>').join('');
  const saved=e.lanes.filter(l=>!!l.answer).map(l=>l.lane).join(' / ');
  showDialog(t('双 Gemini 需要核对','Check your Gemini conversations'),details+'<p>'+esc(saved?t('已收到 ','Received ')+saved:t('暂未收到可用回复。','No usable replies yet.'))+'</p><p>'+esc(problem)+'</p>')
 }
 document.addEventListener('visibilitychange',()=>{if(current)announce(current)});
 function controls(s){
  const d=form(s),follow=!!s.parent,frozen=!!(s.pending||s.uncertain),target=find(s,s.parent);
  const viewed=selected(s)?.id===s.parent;
  const count=letters.filter(k=>d[k].trim()).length;
  let over=false;
  for(const k of letters){
   const el=$('twQuestion'+k),counter=$('twCount'+k),n=d[k].length;
   el.readOnly=frozen;el.required=!follow;el.setAttribute('aria-invalid',String(n>1200));
   counter.textContent=(n>1200?t('已保留全文，请缩短 · ','Full draft kept. Shorten it · '):'')+n+' / 1200';
   $('twinsPanel').querySelector('[data-copy="'+k+'"]').disabled=frozen||!d[k];
   over||=n>1200
  }
  $('twHeading').textContent=follow?t('续答','Follow up')+' · '+s.parent:t('新开两条聊天','Start two chats');
  $('twHint').textContent=follow?(!viewed?t('当前查看的是其他轮次。请切回原轮次，或点击下方「继续原对话」切换跟进对象。','Viewing another round. Return to the original round or choose Continue chats below to switch.'):
   done(target)?t('填写要跟进的栏位。留空的一栏不会收到消息。','Fill in one or both fields. Empty fields send nothing.'):t('原轮次目前无法继续。草稿已保留。','This round cannot be continued now. Drafts are kept.')):
   t('两栏都要填写。想对照回答，可将同一问题复制到另一栏。','Fill in both fields. Copy one question across to compare answers.');
  $('twNew').hidden=!follow;$('twNew').disabled=frozen;
  $('twSubmit').disabled=frozen||s.entries.some(running)||over||!s.online||!!s.readError||state.project.archived||!state.project.members.includes('gemini')||
   (follow?(!count||!viewed||!done(target)):count!==2);
  $('twSubmit').textContent=s.pending?t('正在核对…','Checking…'):follow?
   (count===1?t('仅跟进 ','Follow up with ')+(d.A.trim()?'A':'B'):t('跟进两条 · 2 次','Follow up · 2 calls')):t('新开并发送 · 2 次','Start pair · 2 calls');
  $('twLookup').hidden=$('twUnlock').hidden=!s.uncertain;
  $('twLookup').disabled=$('twUnlock').disabled=!!s.pending;
  const active=s.entries.some(running);
  const reason=!s.online&&s.online!=null&&!s.readError?t('双会话连接尚未就绪。请重启 Antigravity 中的专用连接后刷新。','Restart the dedicated Antigravity connector and refresh to enable dual chats.'):'';
  if(active&&!s.pending)$('twSubmit').textContent=t('等待本轮回复…','Waiting for replies…');
  const issue=[s.issue,s.readError,reason].filter(Boolean).join('\n');
  if($('twProblem').textContent!==issue)$('twProblem').textContent=issue
 }
 function card(e,k){
  const l=e.lanes.find(x=>x.lane===k);
  const route=/^[a-f0-9]{8}$/i.test(l?.route)?' · '+l.route:'';
  const badge=l?status[l.status]:t('本轮未提问','Skipped this round');
  const heading=`<div class="twRow"><h3><span class="twLetter">${k}</span>Gemini ${k}</h3><span class="twBadge">${badge}</span></div>`;
  return `<article class="surface twCard" data-lane="${k}" data-state="${l?.status||'idle'}">${heading}
   ${l?`<small>${esc(l.model||t('模型未确认','Model unconfirmed'))}${route}</small><div class="twQuestion" dir="auto">${esc(l.question)}</div>
    ${l.error||l.status==='error'?`<div class="twFailed" role="alert">${esc(l.error||t('未收到有效回复。','No valid reply.'))} ${problem}</div>`:''}
    ${l.answer?`<pre tabindex="0" dir="auto">${esc(l.answer)}</pre>`:''}`:''}</article>`
 }
 function paint(s){
  if(!visible(s))return;
  controls(s);
  const e=selected(s),available=!state.project.archived&&state.project.members.includes('gemini');
  const connection=$('twConnection');
  connection.dataset.ready=String(available&&!!s.online&&!s.readError);
  connection.textContent=!available?t('本项目无法派发给 Gemini','Gemini unavailable in this project'):s.readError?t('无法获取状态','Status unavailable'):s.online==null?t('正在连接','Connecting'):s.online?[t('在线','Online'),s.model].filter(Boolean).join(' · '):t('双会话未就绪','Dual chats unavailable');
  const options=s.entries.map(x=>`<option value="${x.id}">${esc(caption(x))} · ${x.lanes.map(l=>l.lane+' '+status[l.status]).join(' / ')}</option>`).join('');
  if(s.options!==options){$('twSelect').innerHTML=options;s.options=options}
  $('twSelect').hidden=!e;if(e)$('twSelect').value=e.id;
  $('twSelect').disabled=!!s.pending;
  $('twStop').hidden=!running(e);$('twStop').disabled=!!s.pending;
  $('twFollow').hidden=!done(e);$('twFollow').disabled=!!(s.pending||s.uncertain);
  $('twHistoryNote').textContent=!e?t('发送后可在这里查看两栏进度。','After sending, track both chats here.'):
   [e.parent?t('接续 ','Following ')+e.parent:'',running(e)?t('停止等待不会撤回已投递的请求。','Stopping does not recall sent requests.'):
    e.lanes.some(l=>l.status==='stopped')?t('本地已停止等待，客户端仍可能在运行。','Local waiting stopped. The client may still be running.'):''].filter(Boolean).join(' · ');
  const signature=JSON.stringify(e);
  announce(s);
  if(s.result!==signature){$('twResults').innerHTML=e?letters.map(k=>card(e,k)).join(''):'';s.result=signature}
 }
 function schedule(s){
  if(!visible(s))return;
  clearTimeout(timer);timer=setTimeout(()=>void refresh(s),s.entries.some(running)?2500:12000)
 }
 async function refresh(s){
  if(!visible(s)||s.pending||s.reading)return;
  const revision=s.revision;s.reading=true;
  try{
   const data=await api('twins');
   if(!Array.isArray(data.entries)||!data.entries.every(valid))throw Error(t('回执格式异常','Invalid receipt format'));
   if(revision!==s.revision)return;
   s.entries=data.entries;s.online=data.online===true;s.model=data.model;s.readError=''
  }catch(err){
   if(revision===s.revision)s.readError=t('读取失败，草稿已保留。','Read failed. Drafts kept. ')+err.message
  }finally{s.reading=false;paint(s);schedule(s)}
 }
 function accept(s,body,e){
  if(!valid(e)||(body.action==='stop'?e.id!==body.id:(e.parent||'')!==(body.parent||'')||
   letters.some(k=>body[k.toLowerCase()]!==e.lanes.find(l=>l.lane===k)?.question)))throw Error(t('回执不匹配。','Receipt mismatch.'));
  s.entries=[e,...s.entries.filter(x=>x.id!==e.id)];s.selection=e.id;
  if(body.action!=='stop'){
   s.uncertain=null;s.issue='';
   s.drafts.delete(s.parent);
   if(body.action==='continue')s.parent=e.id;
   if(visible(s))fill(s)
  }
 }
 async function recover(s,body){
  const original=await api('twins/'+body.nonce);
  if(original?.found===false)throw Error(t('未找到原单。','Original receipt not found.'));
  accept(s,body,original)
 }
 async function lookup(s){
  if(!visible(s)||s.pending||!s.uncertain)return;
  s.revision++;s.pending=true;paint(s);
  try{await recover(s,s.uncertain)}
  catch(err){s.issue=err.message+' '+problem}
  finally{s.pending=false;paint(s);void refresh(s)}
 }
 async function write(s,body){
  if(!visible(s)||s.pending||s.uncertain&&body.action!=='stop')return;
  s.pending=true;s.revision++;if(!s.uncertain)s.issue='';paint(s);
  try{accept(s,body,await api('twins',body))}
  catch(err){
   if(body.action==='stop')s.issue=err.message+' '+problem;
   else{
    s.uncertain=body;
    try{await recover(s,body)}
    catch(check){s.issue=[err.message,check.message,problem].join(' ')}
   }
  }finally{s.pending=false;paint(s);void refresh(s)}
 }
 function submit(s){
  if(!visible(s)||$('twSubmit').disabled)return;
  const d=form(s),body=s.parent?{action:'continue',parent:s.parent}:{action:'open'};
  for(const k of letters)if(d[k].trim())body[k.toLowerCase()]=d[k].trim();
  return write(s,{...body,nonce:crypto.randomUUID()})
 }
 function render(same){
  const project=state.project.id;
  if(!stores.has(project))stores.set(project,{project,entries:[],drafts:new Map(),parent:'',revision:0});
  const s=stores.get(project),build=!same||s!==current||!$('twinsPanel');
  current=s;
  if(build){s.result=s.options=null;mount(s)}
  paint(s);if(build)void refresh(s)
 }
 window.addEventListener('hashchange',()=>{if(location.hash!=='#twins')clearTimeout(timer)});
 window.addEventListener('beforeunload',event=>{if(hasDraft()){event.preventDefault();event.returnValue=true}});
 return {title,render,hasDraft}
})();
