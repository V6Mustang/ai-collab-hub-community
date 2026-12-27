'use strict';
// Each project owns its rooms. Keep unsent messages in this tab only.
window.ChatUI=(()=>{
 const en=!!globalThis.HubLocale?.en;
 const t=(zh,english)=>en?english:zh;
 const label=t('群聊','Group chat');
 // Native maxlength truncates pastes before input fires, hiding the lost text.
 // Validate the complete UTF-16 draft instead, including newlines and emoji.
 const openingLimit=1000,postLimit=12000;
 const openingOverflow=t('开场最多 1,000 字符。全文已保留，请将长材料移到下方「随话题附上长文」。','The opening accepts 1,000 characters. Your full draft is here. Move longer material to “Attach text” below.');
 const postOverflow=t('单条消息最多 12,000 字符。未发送，全文已保留，请缩短或分条发送。','A message can contain up to 12,000 characters. Nothing was sent. Shorten or split your full draft.');
 const longNotice=t('长文会与全体成员共享，并计入后续调用的输入用量，可能增加费用。','The whole group will see this text. It counts toward later input usage and may increase costs.');
 const member=a=>ids.includes(a)?names[a]:t('你','You');
 const safeStatus=s=>badge(Object.hasOwn(phase,s)?s:'error');
 const number=n=>Number.isSafeInteger(n)&&n>0;
 const short=(s,n)=>s.length<=n?s:s.slice(0,n-1).replace(/[\ud800-\udbff]$/,'')+'…';
 const checked=flag=>flag?' checked':'';
 const draftKey=()=>state.project.id+'|'+(state.autoDetail?.id||'');
 const drafts=new Map();
 let form,posting=false,pendingStart,roomId='',sidebar='',lastState='',topicProject='';
 const eligible=()=>state.project.members.filter(a=>ids.includes(a));
 function reset(){
  const members=eligible(),lead=members.includes('codex')?'codex':members[0];
  return {lead,members,agents:members.slice(),topic:'',material:'',budget:7,search:false,handoff:false}
 }
 function syncLead(){
  const lead=state.autoDetail?.lead||form?.lead;
  if(ids.includes(lead))window.LeadCrown?.sync(lead)
 }
 // The first (newest) turn represents a room in task lists. Keep all original
 // tasks intact for details, call history, recovery and member activity.
 function taskRows(tasks,flows){
  const rooms=new Map((flows||[]).filter(f=>f.mode==='chat'&&AutoUI.isId(f.id)).map(f=>[f.id,f]));
  if(!rooms.size)return tasks;
  const shown=new Set(),rows=[];
  for(const task of tasks){
   const f=!task.archived&&rooms.get(task.flowId);
   if(!f){rows.push(task);continue}
   if(shown.has(f.id))continue;
   shown.add(f.id);
   rows.push({id:f.id,title:label+' · '+f.topic,status:Object.hasOwn(phase,f.status)?f.status:'error',createdAt:f.createdAt||task.createdAt,updatedAt:f.updatedAt||task.updatedAt,chat:f});
  }
  return rows
 }
 function boardRow(row){
  const f=row.chat,team=f.agents.filter(a=>ids.includes(a));
  return `<a href="#${f.id}" class="trow">${icon('chat')}<div class="grow"><b>${esc(short(row.title,100))}</b><small>${clock(row.updatedAt||f.updatedAt||f.createdAt)} · ${Number(f.messageCount)||0} ${t('条消息','messages')} · ${Number(f.used)||0} / ${Number(f.budget)||0} ${t('次调用','calls')}</small></div><div class="miniatures" data-lead="${esc(f.lead)}">${team.map(a=>person(a)).join('')}</div>${safeStatus(row.status)}${icon('tiny')}</a>`
 }
 function history(){
  const rooms=(state.flows||[]).filter(f=>f.mode==='chat'&&AutoUI.isId(f.id));
  return `<section class="autoSide surface"><div class="row"><h2>${t('本项目群聊','Project chats')}</h2><span class="count">${rooms.length}</span></div>
   ${rooms.map(f=>`<a class="autoItem chatHistoryRow" href="#${f.id}">
    <div class="row"><b class="grow">${esc(f.topic)}</b>${safeStatus(f.status)}</div>
    <div class="row"><span class="miniatures" data-lead="${esc(f.lead)}">${f.agents.filter(a=>ids.includes(a)).map(a=>person(a)).join('')}</span>
     <small class="grow">${clock(f.updatedAt||f.createdAt)}</small>
     <small>${number(f.messageCount)?f.messageCount:0} ${t('条消息','messages')}</small></div></a>`).join('')||
    `<p class="autoBlank">${t('发起第一场讨论后，可以在这里继续查看。','Start a discussion and come back here to follow it.')}</p>`}
   </section>`
 }
 function team(){
  return form.members.map(a=>`<label class="autoMember"><input type="checkbox" data-chat-agent="${a}"${checked(form.agents.includes(a))} ${form.lead===a?'disabled':''}>
   ${person(a)}<span><b>${member(a)}</b><small id="chatReady-${a}"></small></span></label>`).join('')
 }
 function setup(){
  const head=title(label,t('把话题交给大家。成员轮流读群消息、补充或反驳，最后由负责人整理共识和分歧。','Start a conversation. Members take turns responding to one another, then the lead sums up agreements and open questions.'));
  const list=`<div id="chatHistory">${history()}</div>`;
  if(state.project.archived)return head+list;
  if(form.members.length<2)return head+`<section class="autoPanel surface"><p>${t('至少需要两位成员才能开始讨论。','Add at least two members to start a discussion.')}</p>${btn('models',t('成员与模型','Members and models'),'team','','quiet')}</section>`+list;
  return head+`<div class="autoGrid chatSetup">
    <div class="autoPanel surface">
     <div class="row wrap"><label for="chatTopic" class="strong grow">${t('第一条消息','Opening message')}</label>
      ${btn('chat-example',t('填入示例','Try an example'),'star','','quiet')}<span class="count" id="chatCount"></span></div>
     <textarea id="chatTopic" aria-describedby="chatCount chatTopicWarning" rows="4" placeholder="${t('大家一起聊聊……有什么不同的看法？','What would you like the group to discuss?')}"></textarea>
     <small class="chatDraftHint" id="chatTopicWarning" role="status"></small>
     <details class="chatAttach" ${form.material?'open':''}>
      <summary>${t('随话题附上长文','Attach text')} <span class="count" id="chatMaterialCount"></span></summary>
      <small id="chatMaterialInfo">${t('选填。原文将与全体成员共享，计入每轮输入用量。材料中的 @ 不会点名。','Optional. Everyone in the room receives the full text. It counts toward input usage each turn. Mentions in the text do not call on anyone.')}</small>
      <textarea id="chatMaterial" rows="6" aria-label="${t('共享参考材料','Shared reference text')}" aria-describedby="chatMaterialInfo chatMaterialCount chatMaterialWarning" placeholder="${t('在这里粘贴参考原文，保留换行和空格。','Paste a reference here. Spacing and line breaks are preserved.')}"></textarea>
      <small class="chatDraftHint" id="chatMaterialWarning" role="status"></small>
     </details>
     <section class="autoSection">
      <div class="row wrap"><b>${t('邀请成员','Invite members')}</b><small>${t('至少两位，含负责人','Choose at least two, including the lead')}</small></div>
      <div class="autoTeam" id="chatTeam">${team()}</div>
      <div class="autoSettings"><label>${t('负责人','Lead')}<select id="chatLead">${form.members.map(a=>`<option value="${a}" ${a===form.lead?'selected':''}>${member(a)}</option>`).join('')}</select></label>
       <label>${t('调用上限','Call limit')}<select id="chatBudget">${Array.from({length:9},(_,i)=>i+4).map(n=>`<option value="${n}" ${n===form.budget?'selected':''}>${n} ${t('次','calls')}</option>`).join('')}</select></label></div>
      <small>${t('为汇总保留一次调用。成员可以不补充，查询续答、收件回访和不补充的回复都会计次。','One call is reserved for the summary. Follow-ups and passes count toward the limit.')}</small>
     </section>
     <section class="autoSection">
      <div class="row wrap"><b>${t('本次权限','Chat permissions')}</b><small>${t('仅用于这场讨论','Only for this chat')}</small></div>
      <div class="autoPermissions">
       <label class="autoCheck"><input type="checkbox" id="chatSearch"${checked(form.search)}><span><b>${t('协作中心代搜','Hub-assisted search')}</b>
        <small>${t('默认由各 Agent 按客户端设置决定是否检索。勾选后还可让中心用公开关键词查询，团队共享摘要。勿传隐私。','Each agent follows its client settings. Also let the hub search public keywords and share snippets with the team. Keep private details out.')}</small></span></label>
       <label class="autoCheck"><input type="checkbox" id="chatHandoff"${checked(form.handoff)}><span><b>${t('自主文件互传','File handoffs')}</b>
        <small>${t('由成员选择本轮产物和接收人。原件仅发给指定同伴，发言内容在群内共享。','Members choose which new files to share and with whom. Files go only to recipients. Messages are shared with the group.')}</small></span></label>
      </div>
      ${AutoUI.fullOption('chatFull',form.requireFull)}
     </section>
     <div class="autoBottom"><div class="grow"><b id="chatHint" role="status"></b><small>${t('每轮共享本群全部发言，不附项目记忆。长讨论会消耗更多额度，固定聊天可能留存记录。','Each turn includes the full discussion, without project memory. Long chats can cost more. Connected chats may retain copies.')}</small></div>
      <button type="button" class="primary" id="chatStart" data-do="chat-start">${icon('chat')}${t('发起群聊','Start chat')}</button>
     </div>
    </div>
    <div class="autoRail"><section class="autoGuide"><h3>${t('随时加入讨论','Join the conversation')}</h3>
     ${[[t('点名与引用','Mention and reply'),t('用 @ 请某位成员优先发言。点消息下方的「引用」，针对一句话追问。','Use @ to invite a reply. Choose Reply under a message to quote it.')],
      [t('控制节奏','Set the pace'),t('讨论中可以插话或暂停。新消息从下一次发言起生效。','Send a message or pause. Your input takes effect on the next turn.')],
      [t('适时收尾','Wrap up'),t('达成共识可提前结束，也可以随时请负责人汇总。','The group can finish by consensus. You can ask the lead to summarize early.')]]
      .map(([h,d],i)=>`<div><i>${i+1}</i><p><b>${h}</b><small>${d}</small></p></div>`).join('')}
     </section>${list}</div></div>`
 }
 function materialIssue(){
  if(form.material.length>postLimit)return t('参考材料最多 12,000 字符。全文已保留，请缩短后再发送。','References accept up to 12,000 characters. Your draft is intact. Shorten it before sending.');
  if(form.material&&!form.material.trim())return t('参考材料只有空白，请填写正文或清空此栏。','The reference contains only whitespace. Add text or clear this field.');
  return ''
 }
 function issue(){
  if(form.topic.length>openingLimit)return openingOverflow;
  const warning=materialIssue();if(warning)return warning;
  if(form.agents.length<2)return t('至少选择两位成员','Choose at least two members');
  if(form.agents.some(a=>state.agents[a]?.manualRelay))return t('点上方「多会话分工」发起文字接力。','Choose Use multiple sessions above for a text relay.');
  if(form.agents.some(a=>!state.agents[a]?.online))return t('请连接离线成员或更改选择','Connect offline members or change the team');
  if(form.handoff&&form.agents.some(a=>!state.agents[a]?.relay))return t('工作区连接尚未就绪，请先连接或关闭互传','Connect all file workspaces or turn off handoffs');
  return ''
 }
 function editSetup(){
  if(!form||!$('chatTopic'))return;
  if($('chatFullRow'))$('chatFullRow').hidden=!form.handoff;
  if($('chatFull'))$('chatFull').checked=!!form.requireFull;
  const over=form.topic.length>openingLimit;
  $('chatCount').textContent=form.topic.length+' / '+openingLimit;
  $('chatTopic').readOnly=posting;
  $('chatTopic').setAttribute('aria-invalid',String(over));
  $('chatTopicWarning').textContent=over?openingOverflow:'';
  const materialWarning=materialIssue();
  $('chatMaterialCount').textContent=form.material.length+' / '+postLimit;
  $('chatMaterial').readOnly=posting;
  $('chatMaterial').setAttribute('aria-invalid',String(!!materialWarning));
  $('chatMaterialWarning').textContent=materialWarning;
  for(const a of form.members){
   const el=$('chatReady-'+a);
   if(el)el.textContent=state.agents[a]?.online?(a===form.lead?t('负责人','Lead'):t('就绪','Ready')):state.agents[a]?.manualRelay?t('人工接力','Manual relay'):t('离线','Offline')
  }
  const why=issue()||(!connected?t('正在重新连接，请稍候。','Reconnecting. Please wait.'):posting?t('正在提交…','Submitting…'):!form.topic.trim()?t('请填写群聊话题。','Enter a topic to start.'):'');
  $('chatStart').setAttribute('aria-describedby','chatHint');
  $('chatHint').textContent=why||t(`最多调用 ${form.budget} 次`,`Up to ${form.budget} calls`);
  $('chatStart').disabled=!!why||!form.topic.trim()||!connected||posting
 }
 function start(){
  const why=issue();
  if(why||!connected||!form.topic.trim())return toast(why||t('请检查连接和话题。','Check your connection and opening message.'));
  const {lead,budget,search,handoff,material}=form;
  const data={action:'start',mode:'chat',agents:form.agents.slice(),lead,budget,search,handoff,...(handoff&&form.requireFull?{requireFull:true}:{}),topic:form.topic.trim(),...(material?{material}:{})};
  const signature=JSON.stringify(data),snapshot=JSON.stringify(form);
  const payload={...data,nonce:requestNonce(pendingStart??=new Map(),signature)},who=data.agents.map(member).join(', ');
  const extra=(material?t(`同时向所有成员分享 ${material.length} 字符的参考原文。每轮输入用量都会增加，可能产生额外费用。`,`All members will receive the full ${material.length}-character reference. It adds input to each turn and can increase costs. `):'')+
   (search?t('允许向外部服务提交公开检索词。','Allow public searches through external services. '):'')+
   (handoff?t('成员可以向选中的同伴交接本轮创作的文件。','Members can send new work to selected teammates. '):'')+(data.requireFull?AutoUI.fullConsent:'');
  return confirmBox(t('确认发起群聊','Start a group chat?'),t(
   `本次由 ${member(lead)} 负责，${who} 共享讨论内容。下一位会收到本群此前的完整发言，不附项目记忆。${extra}最多调用模型 ${budget} 次，可能消耗额度。`,
   `${who} will share messages, with ${member(lead)} as lead. Speakers receive all previous messages in this room, without project memory. ${extra}Up to ${budget} calls may use credits.`),
   t('确认开始','Start chat'),()=>{
    if(snapshot!==JSON.stringify(form))return toast(t('草稿已修改，请重新确认。','Your draft changed. Review it again.'));
    return send(payload,()=>{
     pendingStart?.delete(signature);
     if(snapshot!==JSON.stringify(form)){toast(t('群聊已发起，后续编辑已保留。','The chat started. Your later edits are still in the draft.'));return false}
     form=null;pendingStart=null
    })
   })
 }
 function messages(f){return (f.messages||[]).filter(m=>number(m.id)&&(m.author==='user'||f.agents.includes(m.author)&&ids.includes(m.author)))}
 const done=f=>['done','stopped'].includes(f.status);
 const closing=f=>f.finishRequested||f.stage==='final';
 const userCount=f=>messages(f).filter(m=>m.id>1&&m.author==='user'&&m.kind!=='material').length;
 const canSay=f=>!state.project.archived&&['running','paused'].includes(f.status)&&!closing(f)&&userCount(f)<30;
 const reason=f=>({
  quiet:t('全员暂无补充','No further comments'),requested:t('按要求汇总','Summary requested'),budget:t('已到调用上限','Call limit reached'),consensus:t('达成共识','Consensus reached')
 })[f.endReason]||'';
 function status(f){
  if(f.status==='paused')return t('已暂停，正在处理的回复仍可能到达。','Paused. In-flight replies may still arrive.');
  if(f.status==='error')return t('等待处理','Needs attention');
  if(f.status==='stopped')return t('已停止','Stopped');
  if(f.status==='done')return reason(f)||t('已汇总','Summarized');
  if(f.stage==='research')return t('正在检索公开资料','Looking up public sources');
  const agent=f.activeAgent||(f.stage==='final'?f.lead:null);
  if(ids.includes(agent)){
   const who=member(agent);
   if(!state.agents[agent]?.online)return t(`等待 ${who} 连接`,`Waiting for ${who} to connect`);
   if(f.steps.some(s=>s.agent===agent&&s.status==='queued'))return t(`等待 ${who} 发言`,`Waiting for ${who}`);
  }
  if(f.stage==='final')return t(`${member(f.lead)} 正在汇总`,`${member(f.lead)} is summarizing`);
  if(f.finishRequested)return t('当前发言后汇总','Wrapping up after this turn');
  if(!ids.includes(agent))return t('正在安排下一位发言','Choosing the next speaker');
  return t(`${member(agent)} 正在回复`,`${member(agent)} is replying`)
 }
 function top(f){
  const editable=!state.project.archived&&!done(f);
  const canFinish=f.status==='running'&&!closing(f);
  const paused=['paused','error'].includes(f.status);
  const allowResume=paused&&!f.actionIssue?.query&&!f.steps.some(s=>['error','interrupted','stopped'].includes(s.status));
  const controls=editable?
   (f.status==='running'?btn('auto-pause',t('暂停','Pause'),'pause','','flat'):allowResume?btn('chat-resume',t('继续','Resume'),'play','','primary'):'')+
   (canFinish?btn('chat-finish',t('请负责人汇总','Summarize'),'doc','','quiet'):'')+
   btn('auto-stop',t('停止','Stop'),'stop','','flat danger'):
   (!state.project.archived&&f.status==='done'&&messages(f).some(m=>m.kind==='summary')?btn('chat-fork',t('沿用结论开新群聊','Start from summary'),'plus','','quiet'):'');
  return `<a href="#chat" class="button flat">${icon('chat')}${t('全部群聊','All chats')}</a>
   ${safeStatus(f.status)}<span class="chatBudget">${t('调用','Calls')} ${f.used} / ${f.budget}</span>
   <div class="grow"></div><div class="row wrap chatActions">${globalThis.HubTown?.button()||''}${controls}${btn('chat-info',t('详情','Details'),'tune','','chatMobile')}</div>`
 }
 function renderMention(text){
  return rich(text).replace(/@(claude|gemini|codex)\b/ig,m=>`<span class="chatMention">${m}</span>`)
 }
 const fmtTime=d=>d&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleTimeString(en?'en-US':'zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'';
 function quote(m){
  return `<button title="${t('定位原消息','Show original message')}" class="chatQuote" data-do="chat-locate" data-id="${m.id}">
   <b>#${m.id} · ${member(m.author)}</b><span>${esc(short(m.text||'',120))}</span></button>`
 }
 const replyButton=m=>btn('chat-reply',t('引用','Reply'),'',''+m.id,'flat chatReply');
 function message(f,m,list,canReply){
  const own=m.author==='user',summary=m.kind==='summary',pass=m.kind==='pass',name=member(m.author);
  if(own&&m.kind==='material'){
   return `<article id="chatMsg-${m.id}" tabindex="-1" class="chatMsg user chatReference">
    <div class="chatText"><div class="chatByline"><b>${name}</b><time>${fmtTime(m.time)}</time><span>#${m.id}</span></div>
     <details id="chatReference-${m.id}" class="chatSource">
      <summary>${t('共享参考材料','Shared reference text')} · ${m.text.length} ${t('字符','characters')}</summary>
      <div class="chatRaw">${esc(m.text)}</div>
     </details>
     ${canReply?replyButton(m):''}
    </div></article>`
  }
  const link=number(m.replyTo)?list.find(p=>p.id===m.replyTo):null;
  const mentioned=m.mention&&f.agents.includes(m.mention)&&ids.includes(m.mention)&&!m.text?.toLowerCase().includes('@'+m.mention);
  const text=pass?t('暂无补充','Nothing to add'):m.text||'';
  const extras=summary?`<strong>${t('讨论总结','Summary')}</strong>`:pass?`<span>${t('略过本轮','Passed')}</span>`:m.agreement?`<strong>${t('同意收尾','Ready to wrap up')}</strong>`:'';
  return `<article id="chatMsg-${m.id}" tabindex="-1" class="chatMsg ${m.author} ${summary?'chatSummary':''} ${pass?'chatPass':''}">
   ${own?'':person(m.author)}
   <div class="chatText"><div class="chatByline"><b>${name}</b>${extras}<time>${fmtTime(m.time)}</time><span>#${m.id}</span></div>
    <div class="chatBubble">${link?quote(link):''}${mentioned?`<b class="chatMention">@${member(m.mention)} </b>`:''}${renderMention(text)}</div>
    ${canReply&&!pass?replyButton(m):''}</div>
  </article>`
 }
 // Capture the position before the composer or the status strip changes
 // height. In particular, a final summary removes the reply buttons.
 function readingPlace(log){
  const top=log.scrollTop,selection=document.getSelection?.();
  const selected=selection&&!selection.isCollapsed&&log.contains(selection.anchorNode);
  if(!selected&&log.scrollHeight-log.clientHeight-top<52)return null;
  const edge=log.getBoundingClientRect?.().top;
  let anchor,y;
  for(const item of log.children||[]){
   const rect=item.getBoundingClientRect();
   if(rect.bottom>edge){anchor=item;y=rect.top;break}
  }
  return ()=>{
   if(anchor?.isConnected)log.scrollTop+=anchor.getBoundingClientRect().top-y;
   else log.scrollTop=top
  }
 }
 function unread(log,count){
  const tag=$('chatUnread');
  log._new=count;tag.hidden=!count;
  if(count)tag.textContent=t('↓ '+count+' 条新消息','↓ '+count+' new '+(count===1?'message':'messages'))
 }
 function latestMessage(log,focus=false){
  unread(log,0);
  const last=log.lastElementChild;
  if(last&&last.offsetHeight>log.clientHeight)log.scrollTop=Math.max(0,last.offsetTop-10);
  else log.scrollTop=log.scrollHeight;
  if(focus)last?.focus({preventScroll:true})
 }
 function displayMessages(log,f,now,restore){
  const list=messages(f),prior=log._messages||[],before=prior.length;
  const next=list.map(m=>JSON.stringify(m));
  const append=before<=next.length&&prior.every((value,i)=>value===next[i]);
  if(append&&before===next.length&&now===log._canReply)return;
  // Only append to an unchanged prefix. If the server corrected a previous
  // message, redraw its references from the accepted history too.
  if(append&&log.childElementCount===before&&log.insertAdjacentHTML){
   if(log._canReply!==now){
    for(let i=0;i<before;i++){
     const line=log.children[i],m=list[i];
     if(!now)line.querySelector('.chatReply')?.remove();
     else if(m.kind!=='pass')line.querySelector('.chatText').insertAdjacentHTML('beforeend',replyButton(m))
    }
   }
   if(next.length>before)log.insertAdjacentHTML('beforeend',list.slice(before).map(m=>message(f,m,list,now)).join(''))
  }else{
   const opened=$('chatReference-2')?.open;
   log.innerHTML=list.map(m=>message(f,m,list,now)).join('');
   if(opened&&$('chatReference-2'))$('chatReference-2').open=true
  }
  log._messages=next;log._canReply=now;
  const own=next.length>before&&list.at(-1)?.author==='user';
  if(!restore||own)latestMessage(log);
  else{
   unread(log,append?(log._new||0)+next.length-before:0);
   restore()
  }
 }
 function problem(f){
  const failed=f.steps.filter(s=>['error','interrupted','stopped'].includes(s.status));
  const last=f.steps.at(-1);
  const unstarted=f.agents.filter(a=>!f.steps.some(s=>s.agent===a&&s.kind==='work')).length;
  const reserved=unstarted+f.steps.filter(s=>!s.taskId).length+Number(last?.kind!=='final')+Number(!!(last?.canSearch||last?.canRead));
  const issue=AutoUI.pendingAction(f);
  const link=s=>isTask(s.taskId)?`<a href="#${s.taskId}" class="button">${t('查看原任务','Open original task')}</a>`:'';
  const err=f.status==='error'?`<div class="autoWarning" role="alert"><b>${esc(systemText(f.error)||t('群聊等待处理','Chat needs attention'))}</b>
    <p>${t('请先核对发言和原件。未自动重试，已发出的请求可能计费。','Check messages and original files first. No automatic retry. Sent requests may use credits.')}</p>
    ${failed.map(s=>`<div class="row wrap autoIssue">${link(s)}${state.project.archived||!s.runId?'':(
      !s.relay&&AutoUI.recoverable(s)&&['claude','gemini'].includes(s.agent)?btn('auto-recover-step',t('找回原回复','Recover reply'),'doc',f.steps.indexOf(s)):'')+
      (s.blockedBeforeDispatch||f.budget-f.used>reserved+f.steps.filter(s=>s.blockedBeforeDispatch).length?AutoUI.supplementButton(f,s,f.steps.indexOf(s))+btn('auto-retry',t('重试此步','Retry turn'),'retry',f.steps.indexOf(s)):`<span>${t('没有可用的重试额度。','No spare call for a retry.')}</span>`)}</div>`).join('')}
    ${f.actionIssue?.query?AutoUI.searchRecovery(f):issue?`<div class="row wrap autoIssue">${link(issue)}${btn('auto-skip-action',t('跳过本次请求并继续','Skip this request and resume'),'tiny')}</div>`:''}</div>`:'';
  const notes=(f.skipped||[]).map(n=>`<small>${esc(systemText(n))}</small>`).join('');
  return err+(notes?`<div class="chatSkipped">${notes}</div>`:'')
 }
 function activity(f){
  const stats=f.contextStats;
  const measured=number(stats?.full)&&Number.isSafeInteger(stats.sent)&&stats.sent>=0&&stats.sent<=stats.full;
  let detail='';
  if(measured){
   if(stats.sent<stats.full){
    const pct=Math.round(100*(1-stats.sent/stats.full));
    const loss=pct?t(`早期版本省略约 ${pct}% 字符`,`About ${pct}% omitted in an earlier version`):t('早期版本省略了部分字符','Some characters were omitted in an earlier version');
    detail=`<small>${loss} · ${stats.sent.toLocaleString()} / ${stats.full.toLocaleString()}</small>`
   }else detail=`<small><b>${t('历史原文已完整组装','Complete history prepared')}</b> · ${stats.full.toLocaleString()} ${t('字符','characters')}</small>`
  }
  const rows=f.agents.filter(a=>ids.includes(a)).map(a=>{
   const online=state.agents[a]?.online;
   const active=online&&f.activeAgent===a&&f.status==='running'&&f.steps.some(s=>s.agent===a&&s.status==='running');
   const stateLabel=!online?t('离线','Offline'):active?t('当前发言','Current speaker'):t('在线','Online');
   return `<div class="row chatGuest ${active?'speaking':''}">${person(a)}<b class="grow">${member(a)} ${f.lead===a?`<small>${t('负责人','Lead')}</small>`:''}</b>
    <span class="tiny"><i class="dot ${online?active?'running':'green':''}"></i> ${stateLabel}</span></div>`
  }).join('');
  const summary=f.searches?.some(s=>s.status==='done')?`<small>${t('本场已检索公开资料。各位收到的是搜索摘要。','The group used web search. Members received snippets.')}</small>`:'';
  const steps=f.steps.filter(s=>isTask(s.taskId)&&ids.includes(s.agent));
  return `<div class="chatMembers surface" data-lead="${esc(f.lead)}"><h2>${t('群成员','Participants')} <span class="count">${f.agents.length}</span></h2>${rows}
    <div class="chatMeter"><label>${t('模型调用','Model calls')} <b>${f.used} / ${f.budget}</b></label>
     <progress class="chatProgress" aria-label="${t('模型调用','Model calls')}" max="${Number(f.budget)}" value="${Number(f.used)}"></progress>
     <small>${t('字符数按每轮准备的内容累计，含排队或失败的任务。展开调用记录核对回执，无法确认模型是否读完。','Totals include prepared inputs for queued and failed calls. Check receipts under Call history. They cannot verify what the model read.')}</small>${detail}${summary}
    </div>
   </div>
   ${AutoUI.sources(f)}${AutoUI.searches(f)}${AutoUI.transfers(f)}
   ${steps.length?`<details data-auto-expand="calls" class="autoBlock surface"><summary>${icon('clock')}${t('调用记录','Call history')} · ${f.used}</summary>
    ${steps.map(s=>`<a class="chatCall" href="#${s.taskId}"><div class="grow"><b>${member(s.agent)}</b> · ${s.kind==='final'?t('汇总','Summary'):s.kind==='lookup'?s.readId?t('回读 #','Recall #')+Number(s.readId):t('检索续答','Search follow-up'):s.kind==='receive'?t('收件','File review'):t('发言','Turn')}
     ${s.model?`<small>${esc(s.model)}</small>`:''}${s.stats?.full>0&&Number.isSafeInteger(s.stats.sent)&&Number.isSafeInteger(s.stats.full)?`<small>${t('历史','History')} ${s.stats.sent.toLocaleString()} / ${s.stats.full.toLocaleString()}</small>`:''}${s.agent==='codex'&&s.toolCounts?`<small>${esc(Object.entries(s.toolCounts).map(([k,n])=>k+' × '+n).join(' · '))}</small>`:''}</div>${safeStatus(s.status)}${icon('tiny')}</a>${AutoUI.readDetails(s)}`).join('')}
    </details>`:''}
   <small class="chatAbout">${clock(f.createdAt)} · ${esc(f.id)}</small>`
 }
 function roomDraft(){
  const key=draftKey();
  if(!drafts.has(key))drafts.set(key,{text:'',replyTo:null});
  return drafts.get(key)
 }
 function composer(f){
  const d=roomDraft();
  if(!canSay(f))return d.text?`<details class="chatUnsent" id="chatDraftLeft"><summary>${t('保留了未发送的草稿','Your unsent draft')}</summary><p>${esc(d.text)}</p></details>`:'';
  return `<div class="chatComposer" id="chatComposer">
   <div id="chatReplying"></div>
   <textarea rows="2" aria-label="${t('发送群消息','Group message')}" aria-describedby="chatLimit chatPostHint" id="chatText" placeholder="${t('加入讨论… 新消息从下一次发言起生效。','Join in… Your message takes effect on the next turn.')}"></textarea>
   <small class="chatDraftHint" id="chatPostHint" role="status"></small>
   <div class="row wrap chatWrite">
    ${f.agents.filter(a=>ids.includes(a)).map(a=>btn('chat-mention','@'+member(a),'',a,'flat')).join('')}
    <div class="grow"></div>
    <span id="chatLimit" class="tiny"></span><button type="button" data-do="chat-send" id="chatSend" class="primary" title="Ctrl / ⌘ + Enter">${icon('send')}${t('发送','Send')}</button>
   </div>
  </div>`
 }

 function editRoom(f){
  const area=$('chatText');if(!area)return;
  const d=roomDraft(),reply=messages(f).find(m=>m.id===d.replyTo);
  const box=$('chatReplying');
  if(box.dataset.target!==String(reply?.id)){
   box.dataset.target=String(reply?.id);
   box.innerHTML=reply?quote(reply)+tiny('chat-clear',t('取消引用','Cancel reply'),'x'):''
  }
  const over=d.text.length>postLimit;
  area.setAttribute('aria-invalid',String(over));
  $('chatLimit').textContent=d.text.length+' / '+postLimit;
  $('chatPostHint').textContent=over?postOverflow:!connected?t('正在重新连接，请稍候。','Reconnecting. Please wait.'):posting?t('正在提交…','Submitting…'):!d.text.trim()?t('请输入消息。','Enter a message.'):d.text.length>openingLimit?longNotice:'';
  $('chatSend').setAttribute('aria-describedby','chatPostHint');
  $('chatSend').disabled=!canSay(f)||!d.text.trim()||over||!connected||posting;
  area.readOnly=posting
 }
 function detail(f,same){
  const changed=!same||roomId!==f.id||!$('chatRoom');
  const view=$('page'),d=roomDraft(),now=canSay(f);
  const restore=!changed&&AutoUI.rememberFocus(view);
  if(changed){
   roomId=f.id;sidebar=lastState='';
   view.innerHTML=`<div class="chatRoom" id="chatRoom" data-lead="${esc(f.lead)}">
    <div class="chatColumn surface">
     <div class="row wrap chatTop" id="chatTop"></div>
     <div id="chatAttention"></div>
     <div id="chatLog" class="chatLog" role="log" aria-live="polite" aria-label="${t('群聊消息','Group messages')}" tabindex="0"></div>
     <div class="chatStatus"><span id="chatStatus" role="status"></span><button type="button" id="chatUnread" hidden></button></div>
     <div id="chatCompose"></div>
    </div><div class="chatRail" id="chatRail"></div>
    </div>`
  }
  const log=$('chatLog'),place=!changed&&readingPlace(log);
  if(changed){
   $('chatUnread').onclick=()=>latestMessage(log,true);
   log.onscroll=()=>{if(log._new&&log.scrollHeight-log.clientHeight-log.scrollTop<8)unread(log,0)}
  }
  // Never replace the live textarea on a status update. This also protects
  // ongoing Chinese IME composition and the cursor position during replies.
  const compose=$('chatCompose');
  if(changed||!!$('chatText')!==now||(!now&&!!$('chatDraftLeft')!==!!d.text)){
   compose.innerHTML=composer(f);
   if(now)$('chatText').value=d.text
  }
  if(now)editRoom(f);
  const stateKey=JSON.stringify([f.status,f.used,f.stage,f.activeAgent,f.finishRequested,f.error,f.actionIssue,f.skipped,f.endReason,now,f.steps.map(s=>[s.status,s.taskId,s.runId]),state.project.archived,state.agents[f.activeAgent||f.lead]?.online]);
  if(lastState!==stateKey){
   lastState=stateKey;
   $('chatTop').innerHTML=top(f);
   $('chatAttention').innerHTML=problem(f);
   const atLimit=!now&&userCount(f)>=30&&!done(f)&&!closing(f);
   $('chatStatus').innerHTML=`<i class="dot ${Object.hasOwn(phase,f.status)?f.status:'error'}"></i>${esc(status(f))}${atLimit?' · '+t('已达到 30 条补充消息上限','You’ve sent all 30 follow-up messages'):''}`
  }
  displayMessages(log,f,now,place);
  const rail=$('chatRail'),htmlRail=activity(f);
  if(sidebar!==htmlRail){
   const expanded=new Map(),offset=rail.scrollTop;
   for(const panel of q('#chatRail [data-auto-expand]'))expanded.set(panel.dataset.autoExpand,panel.open);
   rail.innerHTML=htmlRail;
   for(const panel of q('#chatRail [data-auto-expand]'))if(expanded.has(panel.dataset.autoExpand))panel.open=expanded.get(panel.dataset.autoExpand);
   rail.scrollTop=offset;sidebar=htmlRail
  }
  if(restore)restore();
 }
 function render(k,same){
  const view=$('page');
  if(k==='chat'){
   const changed=!form||form.members.join()!==eligible().join()||topicProject!==state.project.id;
   if(changed){
    const keep=topicProject===state.project.id&&form;
    form={...reset(),topic:keep?form.topic:'',material:keep?form.material:''};
    topicProject=state.project.id;
    pendingStart=null
   }
   if(changed||!same||!$('chatHistory')||!!$('chatTopic')!==(!state.project.archived&&form.members.length>1)){
    view.innerHTML=setup();
    if($('chatTopic')){
     $('chatTopic').value=form.topic;
     $('chatMaterial').value=form.material
    }
   }else $('chatHistory').innerHTML=history();
   editSetup();return
  }
  const f=state.autoDetail;
  if(!f||!AutoUI.isId(f.id)||f.id!==k||f.mode!=='chat'){
   view.innerHTML=`<div class="autoPanel surface"><a href="#chat">${t('无法读取群聊，返回列表','Unable to load this chat. Return to all chats')}</a></div>`;return
  }
  detail(f,same)
 }
 function edit(el){
  if(el.id==='chatText'&&state.autoDetail?.mode==='chat'){
   roomDraft().text=el.value;editRoom(state.autoDetail);return
  }
  if(!form||!$('chatTopic'))return;
  if(el.id==='chatTopic')form.topic=el.value;
  else if(el.id==='chatMaterial')form.material=el.value;
  else if(el.id==='chatBudget')form.budget=Number(el.value);
  else if(el.id==='chatLead'){
   form.lead=el.value;
   form.agents=form.members.filter(a=>a===form.lead||form.agents.includes(a));
   $('chatTeam').innerHTML=team();syncLead()
  }else if(el.id==='chatSearch')form.search=el.checked;
  else if(el.id==='chatHandoff'){form.handoff=el.checked;if(!form.handoff)form.requireFull=false}
  else if(el.id==='chatFull')form.requireFull=form.handoff&&el.checked;
  else if(el.dataset.chatAgent)form.agents=form.members.filter(a=>a===form.lead||(a===el.dataset.chatAgent?el.checked:form.agents.includes(a)));
  else return;
  editSetup()
 }
 function refresh(){
  if(page()==='chat')editSetup();
  else if(state.autoDetail?.mode==='chat'&&$('chatText'))editRoom(state.autoDetail)
 }
 async function send(data,ok){
  if(posting||working||!connected||state.project.archived)return;
  if(data.id&&(data.id!==page()||data.id!==state.autoDetail?.id))return;
  posting=working=true;refresh();
  try{
   const result=await api('auto',{...data,lang:en?'en':'zh'});
   if(!AutoUI.isId(result?.id)||data.id&&data.id!==result.id)throw Error(t('无法核对群聊编号。','Chat ID could not be verified.'));
   const follow=ok?.(result)!==false;
   if(follow&&data.action==='start'&&page()==='chat')go(result.id);
   await sync()
  }catch(e){
   await sync();
   showDialog(t('请核对群聊记录','Check this chat'),
    `<p class="autoWarning">${esc(e.message)}</p><p class="expl">${t('没有自动重发。请先核对记录，已发出的请求可能计费。','No automatic retry. Check the chat before trying again. Sent requests may use credits.')}</p><div class="row end">${btn('close',t('知道了','Close'))}</div>`)
  }finally{posting=working=false;refresh()}
 }
 function post(f,action){
  return send({id:f.id,action,nonce:crypto.randomUUID()})
 }
 // Reverting to an earlier draft after an ambiguous send reuses that exact
 // operation. Different text and reply targets always have different keys.
 function requestNonce(cache,key){
  if(!cache.has(key))cache.set(key,crypto.randomUUID());
  if(cache.size>12)cache.delete(cache.keys().next().value);
  return cache.get(key)
 }
 function say(f){
  const d=roomDraft(),text=d.text;
  if(d.text.length>postLimit)return toast(postOverflow);
  if(!canSay(f)||!text.trim())return;
  const data={id:f.id,action:'say',text,...(number(d.replyTo)?{replyTo:d.replyTo}:{})};
  const signature=JSON.stringify(data);
  const replyTo=d.replyTo;
  return send({...data,nonce:requestNonce(d.pending??=new Map(),signature)},()=>{
   d.pending.delete(signature);
   if(d.text!==text||d.replyTo!==replyTo)return;
   d.text='';d.replyTo=null;
   if(page()===f.id&&$('chatText'))$('chatText').value=''
  })
 }
 function fillExample(){
  const fill=()=>{
   form.topic=t('图书馆想把一间小阅览室改成共享工作区。怎么保留安静阅读的体验？请讨论两种不同的做法，指出各自的代价，最后选一个可以先试一周的方案。',
    'A library wants to turn a reading room into a coworking space. How could it protect quiet reading? Debate two approaches and their trade-offs, then choose one for a one-week trial.');
   $('chatTopic').value=form.topic;editSetup()
  };
  return form.topic?confirmBox(t('替换话题','Replace topic'),t('要用示例替换当前草稿吗？','Replace your draft with this example?'),t('替换','Replace'),fill):fill()
 }
 function fork(f){
  const summary=messages(f).findLast(m=>m.kind==='summary'&&m.author===f.lead);
  if(!summary||f.status!=='done')return;
  const intro=t('接着讨论上一场的结论。请先核对仍未解决的问题。\n\n','Continue from this summary and check what is still unresolved.\n\n');
  const topic=(intro+summary.text).length<=openingLimit?intro+summary.text:summary.text;
  if(topic.length>openingLimit)return showDialog(t('结论超过新话题上限','This summary is too long'),
   '<p>'+t('新话题最多 1,000 字符，未截取或替换草稿。可从下方原文复制要讨论的部分。','New topics accept 1,000 characters. Your draft is unchanged. Copy the passage you want to discuss from the full text below.')+'</p><pre>'+esc(summary.text)+'</pre>');
  const prefill=()=>{
   const next=reset(),agents=next.members.filter(a=>f.agents.includes(a));
   form={...next,agents:agents.length>=2?agents:next.members};
   form.lead=agents.includes(f.lead)?f.lead:form.agents[0];
   form.topic=topic;
   topicProject=state.project.id;pendingStart=null;
   go('chat');toast(t('已预填完整结论。请核对话题、成员和本次权限。','Full summary added. Check the topic, members and permissions.'))
  };
  return topicProject===state.project.id&&(form?.topic||form?.material)?confirmBox(t('替换话题','Replace topic'),t('要用上一场的结论替换当前话题和材料草稿吗？新群聊不会带入原材料。','Replace the current topic and reference draft with the previous summary? No reference will carry over.'),t('替换','Replace'),prefill):prefill()
 }
 function act(cmd,id){
  if(posting||working)return;
  if(cmd==='chat-example'&&form&&!state.project.archived)return fillExample();
  if(cmd==='chat-start'&&form&&!state.project.archived)return start();
  const f=state.autoDetail;
  if(!f||f.mode!=='chat'||page()!==f.id)return;
  if(cmd==='chat-info')return showDialog(t('群聊详情','Chat details'),`<div class="chatInfo">${activity(f)}</div>`);
  if(cmd==='chat-locate'&&number(Number(id))){
   const target=$('chatMsg-'+Number(id));
   target?.focus({preventScroll:true});target?.scrollIntoView({block:'center'});return
  }
  if(state.project.archived)return;
  if(cmd==='chat-fork')return fork(f);
  if(cmd==='chat-resume'&&!f.actionIssue?.query&&['paused','error'].includes(f.status))return confirmBox(t('继续群聊','Resume chat'),
   t('继续后，待处理的搜索或传件会再次尝试，后续调用遵循原上限。已完成的发言不会重发。',
    'Pending searches or handoffs may be tried again. The original call limit applies. Completed replies stay in place.'),
   t('继续','Resume'),()=>post(f,'resume'));
  if(cmd==='chat-finish'&&f.status==='running'&&!closing(f))return confirmBox(t('请负责人汇总','Wrap up the chat'),
   t('本次发言完成后，由负责人整理共识、分歧和建议。将使用已预留的一次调用，之后不能再插话。',
    'After this turn, the lead will summarize points of agreement, differences and recommendations. This uses the reserved call and closes the chat to new messages.'),
   t('开始汇总','Summarize'),()=>post(f,'finish'));
  if(!canSay(f)||!$('chatText'))return;
  const d=roomDraft(),area=$('chatText');
  if(cmd==='chat-send')return say(f);
  if(cmd==='chat-clear')d.replyTo=null;
  else if(cmd==='chat-reply'&&messages(f).some(m=>m.id===Number(id)))d.replyTo=Number(id);
  else if(cmd==='chat-mention'&&f.agents.includes(id)&&ids.includes(id)){
   const part='@'+member(id)+' ';
   const pos=area.selectionStart??area.value.length;
   const space=pos&&!/\s/.test(d.text[pos-1])?' ':'';
   if(d.text.length+space.length+part.length>postLimit)return toast(t('请先缩短消息。','Shorten the message first.'));
   area.setRangeText(space+part,pos,pos,'end');d.text=area.value
  }else return;
  editRoom(f);area.focus()
 }
 document.addEventListener('input',e=>edit(e.target));
 document.addEventListener('keydown',e=>{
  if(e.target.id!=='chatText'||e.key!=='Enter'||e.isComposing||!(e.ctrlKey||e.metaKey)||e.repeat)return;
  e.preventDefault();Promise.resolve(act('chat-send')).catch(alertError)
 });
 return {title:label,render,act,syncLead,taskRows,boardRow,hasDraft:()=>!!(form?.topic?.trim()||form?.material?.trim()||[...drafts.values()].some(d=>d.text.trim()))}
})();

