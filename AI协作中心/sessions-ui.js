'use strict';
// One page is bound to one project by studio.js. Drafts and receipts stay in this tab.
globalThis.SessionsUI=(()=>{
 const t=(zh,en)=>globalThis.HubLocale?.en?en:zh;
 const title=t('成员与会话','Members & sessions');
 const link=document.getElementById?.('sessionsLink');
 if(link)link.textContent=title;
 const modes={ask:t('独立答复','Independent'),chat:t('群聊','Group chat'),auto:t('自主协作','Autonomous'),review:t('交叉评审','Cross-review')};
 const hints={
  ask:t('每人按共同任务和自己的分工分别作答，本轮回复互不可见。','Each member works on the brief and their own assignment. Replies stay separate.'),
  chat:t('按成员顺序各说一次，后发言的人也会看到前面的回复。','Each member speaks once in order and sees earlier replies.'),
  auto:t('第一位成员先规划，再由全组分工执行，最后由第一位汇总。','The first member plans, everyone contributes, then the first member summarizes.'),
  review:t('每人先给出提案，再互评、修订，最后由第一位汇总。','Each member proposes, reviews and revises. The first member summarizes.')
 };
 const stageNames={starting:t('准备中','Starting'),ask:t('独立作答','Answer'),chat:t('发言','Discuss'),plan:t('规划','Plan'),draft:t('提案','Draft'),review:t('互评','Review'),revise:t('修订','Revise'),merge:t('汇总','Summary'),waiting_quota:t('等待调用名额','Waiting for capacity')};
 const sessionStatus={ready:t('可续聊','Ready'),expired:t('已失效','Expired'),busy:t('使用中','In use'),archived:t('已归档','Archived'),blocked:t('需核对','Check receipt')};
 const messageStatus={waiting:t('待发送','Waiting'),sent:t('已投递','Sent'),done:t('已回复','Answered'),error:t('未完成','Failed'),stopped:t('已停止','Stopped')};
 const caution=t('请先核对原单和客户端。已投递的调用可能计费，中心不会自动重发。','Check the original run and client. Sent calls may cost credits. Nothing is resent automatically.');
 const separate=t('只带入任务文字和适用的分工。附件、参考材料、已有回复和权限请在这里重新核对和选择。','Only the brief and applicable roles carry over. Select attachments and permissions here. Earlier replies and reference materials stay on the original page.');
 const fileHint=t('请选择本项目共享文件，最多 6 份。原图和文字会发给本轮全部会话。请先核对敏感信息。','Choose up to six project files. Original images and text go to all sessions in this run. Check for sensitive information.');
 const fullHint=t('仅限 UTF-8 文本，原文合计最多 260,000 个 UTF-16 码元。核验全文投递，不能证明模型理解了内容。','UTF-8 text only, up to 260,000 UTF-16 units in total. Verification covers delivery of the full text. Comprehension cannot be verified.');
 const nativeHint=t('仅限 Gemini 独立答复。每位成员须交回 1 张本轮生成的原图，可能消耗生图额度。','Independent Gemini sessions only. Each member must return one newly generated image. Image charges may apply.');
 const receiptHint=t('核对已保存的回执，不发起模型调用。','Check saved receipts without calling a model.');
 const expiredHint=t('允许为失效会话新开连接，并交接原题、必要历史和本单授权的材料。','Allow replacement sessions for expired connections and share the original brief, required history and authorized materials.');
 const fileId=k=>typeof k==='string'&&/^f-[a-f0-9]{16}$/.test(k);
 const validFile=f=>fileId(f?.id)&&typeof f.name==='string'&&['text','image'].includes(f.kind)&&
  Number.isSafeInteger(f.size)&&f.size>0&&typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256);
 const filesValid=items=>items===undefined||Array.isArray(items)&&items.length<=6&&new Set(items.map(x=>x?.id)).size===items.length&&items.every(validFile);
 const number=n=>Number.isSafeInteger(n)&&n>=0;
 const isId=k=>/^r-[a-f0-9]{16}$/.test(k);
 const sessionId=k=>/^s-[a-f0-9]{16}$/.test(k);
 const active=r=>r.status==='running'||r.status==='paused';
 const stage=k=>Object.hasOwn(stageNames,k)?stageNames[k]:'';
 const validRun=r=>isId(r?.id)&&Object.hasOwn(modes,r.mode)&&['running','paused','done','stopped','error'].includes(r.status)&&
  typeof r.topic==='string'&&Array.isArray(r.members)&&r.members.length>0&&r.members.length<=6&&
  r.members.every(m=>sessionId(m.session)&&typeof m.agent==='string'&&typeof m.label==='string'&&
   (m.previousSessions===undefined||Array.isArray(m.previousSessions)&&m.previousSessions.every(sessionId)))&&new Set(r.members.map(m=>m.session)).size===r.members.length&&
  (r.version===undefined||number(r.version))&&filesValid(r.inputs)&&
  (r.missing===undefined||Array.isArray(r.missing)&&r.missing.every(m=>m&&r.members.some(v=>v.label===m.member)&&stage(m.stage)))&&
  [r.calls,r.planned,r.budget,r.confirmed,r.received,r.uncertain,r.minimumBudget].every(v=>v===undefined||number(v))&&
  (r.version===undefined||r.calls<=r.budget&&r.confirmed<=r.calls&&r.received<=r.confirmed&&r.uncertain<=r.calls-r.received);
 const validDetail=(r,id)=>validRun(r)&&r.id===id&&Array.isArray(r.messages)&&r.messages.every(m=>Object.hasOwn(messageStatus,m?.status)&&
  r.members.some(v=>(v.session===m.session||v.previousSessions?.includes(m.session))&&v.label===m.member)&&filesValid(m.outputs)&&
  (m.status!=='done'||typeof m.answer==='string'&&m.answer.trim()))&&Array.isArray(r.notes);
 const validList=x=>typeof x?.busy==='boolean'&&Array.isArray(x.adapters)&&x.adapters.every(a=>typeof a.agent==='string'&&typeof a.name==='string'&&typeof a.online==='boolean'&&Number.isInteger(a.max)&&a.max>0&&a.max<=6)&&
  Array.isArray(x.sessions)&&x.sessions.every(v=>sessionId(v?.id)&&Object.hasOwn(sessionStatus,v.status))&&Array.isArray(x.runs)&&x.runs.every(validRun);
 const badReceipt=t('回执格式异常或内容不符。','Invalid or mismatched receipt.');
 // Keep the server's exact reason visible when the shared catalogue lacks
 // a translation. Only classify status messages, never replies or filenames.
 function problemText(value){
  const detail=systemText(value);
  if(!globalThis.HubLocale?.en||!/[\u4e00-\u9fff]/.test(detail))return detail;
  const hint=/页签|全文|通读/.test(detail)?'Check the text files and full reading receipts.':
   /生图|看图|原图/.test(detail)?'Check image permissions, the image and its tool receipt.':
   /交件|材料|附件/.test(detail)?'Check the original materials and required deliverables.':
   /预算|上限|额度/.test(detail)?'Check the call budget and limits.':
   /连接|会话已失效|超时/.test(detail)?'Check the client connection and original session before resuming.':
   'Check the original run and its receipts.';
  return hint+'\n'+detail
 }
 const notes=new Map(),alerts=new Set();
 let data={adapters:[],sessions:[],runs:[]},ready=false,issue='',readIssue='',view=null,form=null,pending=false,uncertain=null;
 let reading=false,again=false,revision=0,timer=0,focusForm=false,forceRead=false,checked=null,alertReading=false;
 const dirty=()=>!!form&&(!!form.topic.trim()||form.inputs.length||form.withMemory||form.deliver||form.requireFull||form.nativeImage||form.handoff||form.members.some(m=>m.role?.trim()||m.session));
 const hasDraft=()=>!!(pending||uncertain||dirty()||[...notes.values()].some(v=>v.trim()));
 const adapter=a=>data.adapters.find(v=>v.agent===a);
 const lookup=id=>data.sessions.find(v=>v.id===id);
 const readyFor=m=>!!m.session&&lookup(m.session)?.status==='ready'&&lookup(m.session).agent===m.agent;
 const reusable=r=>r.status==='done'&&r.members.every(m=>readyFor(m)&&(!lookup(m.session).lastRun||lookup(m.session).lastRun===r.id));
 const display=a=>adapter(a)?.name||(Object.hasOwn(names,a)?names[a]:a);
 const personFor=a=>ids.includes(a)?person(a):icon('team');
 const label=(m,i)=>display(m.agent)+' '+'ABCDEF'[i];
 const count=a=>data.runs.reduce((n,r)=>n+(r.status==='running'?r.members.filter(m=>m.agent===a).length:0),0);
 const calls=(mode,n,review)=>mode==='review'?3*n+1:mode==='auto'?(review?3*n+2:n+2):n;
 const callText=n=>t(n+' 次调用',n+(n===1?' call':' calls'));
 const progress=r=>[stage(r.stage),t('预计 ','Planned ')+r.planned,t('已尝试 ','Attempts ')+r.calls+' / '+r.budget,
  number(r.received)&&t('成功 ','Received ')+r.received,r.uncertain>0&&t('可能计费、待核对 ','Unconfirmed, may cost credits ')+r.uncertain].filter(Boolean).join(' · ');
 const modeName=r=>modes[r.mode]+(r.mode==='auto'&&r.review?' + '+modes.review:'');
 const rows=()=>data.runs.map(r=>({...r,multi:true,title:modeName(r)+' · '+r.topic}));
 const merge=tasks=>data.runs.length?[...tasks,...rows()].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||''))):tasks;
 function boardRow(r){
  return `<a href="#${r.id}" class="trow sxBoard">${icon('team')}<div class="grow"><b>${esc(r.title)}</b><small>${esc(clock(r.updatedAt||r.createdAt))} · ${esc(progress(r))}</small></div>
   <div class="miniatures" data-lead="${esc(r.lead||'codex')}">${r.members.map(m=>personFor(m.agent)).join('')}</div>${badge(r.status)}${icon('tiny')}</a>`
 }
 function petState(s){
  if(!s||!data.runs.length)return s;
  // The pet state machine receives a projection. Never add tasks to the project's real queue.
  const projections=data.runs.map(r=>({id:r.id,status:r.status,jobs:r.members.map(m=>({agent:m.agent,status:r.status}))}));
  return {...s,allTasks:[...(s.allTasks||s.tasks||[]),...projections]}
 }
 function entry(mode){
  const text=mode==='review'?t('多会话评审','Review in sessions'):t('多会话分工','Use multiple sessions');
  return `<button type="button" class="sxEntry" data-sx="enter" data-key="${mode}" title="${separate}">${icon('team')}${text}${icon('tiny')}</button>`
 }
 function decorate(k){
  for(const el of document.querySelectorAll('#pet-dock .buddy[data-id]')){
   const n=count(el.dataset.id);
   if(n){el.dataset.sxCount='×'+n;el.setAttribute('aria-description',t(n+' 个会话参与进行中的任务',n+' sessions in active runs'))}
   else if(el.dataset.sxCount){delete el.dataset.sxCount;el.removeAttribute('aria-description')}
  }
  if(state.project.archived||!['new','chat','auto'].includes(k))return;
  const intro=document.querySelector('#page .intro');
  const bar=intro?.querySelector('.row');
  if(bar&&!bar.querySelector('[data-sx="enter"]'))bar.insertAdjacentHTML('afterbegin',entry(k==='new'?'ask':k));
  if(k==='new'&&intro){
   const relay=bar?.querySelector('[data-sx="brief-trio"]');
   if(bar&&ready&&hasTrio()&&(directTrio()||trio.some(a=>state.agents?.[a]?.manualRelay))){
    const label=directTrio()?t('让 Codex 带队','Let Codex lead'):t('三人接力','Trio relay');
    if(!relay)bar.insertAdjacentHTML('afterbegin',control('brief-trio',icon('team')+label,'','sxTrio'));
    else if(relay.textContent.trim()!==label)relay.innerHTML=icon('team')+label
   }else relay?.remove();
   if(!$('sxNow'))intro.insertAdjacentHTML('afterend','<div id="sxNow" role="status"></div>');
   const current=data.runs.filter(active);
   fill('sxNow',current.map(r=>`<a href="#${r.id}">${icon('team')}${badge(r.status)}<b>${esc(modeName(r))}</b><span>${esc(r.topic)}</span><small>${esc(progress(r))}</small>${icon('tiny')}</a>`).join(''))
  }
 }
 const fill=(id,html)=>{
  const el=$(id);
  if(el&&el._sx!==html){el.innerHTML=html;el._sx=html}
 };
 const control=(cmd,text,key='',cls='',disabled=false)=>`<button type="button" data-sx="${cmd}" data-key="${esc(key)}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
 const refreshButton=()=>control('refresh',icon('retry')+t('刷新','Refresh'));
 const rowHint=v=>[v.label||display(v.agent),v.id,t(v.turns+' 轮',v.turns+' turns'),clock(v.updatedAt)].filter(Boolean).join(' · ');
 const tryRead=()=>`<div id="sxProblem" class="sxIssue" role="alert"></div><div id="sxRecovery" class="row wrap" hidden>${control('lookup',t('只读核对原单','Check original receipt'))}${control('unlock',t('已人工核对，解除保护','I checked the client. Unlock'))}</div>`;
 function problems(){
  if(!$('sxProblem'))return;
  $('sxProblem').textContent=[readIssue,issue,uncertain&&t('原请求编号 ','Request ID ')+(uncertain.nonce||uncertain.id)].filter(Boolean).join('\n');
  $('sxRecovery').hidden=!uncertain;
  for(const btn of $('sxRecovery').querySelectorAll('button'))btn.disabled=pending
 }
 function fresh(mode='ask',topic='',members=[]){
  const pick=data.adapters.find(a=>a.online&&a.agent==='gemini'&&!a.manual)||data.adapters.find(a=>a.online&&!a.manual)||data.adapters.find(a=>a.online)||data.adapters[0];
  if(!members.length&&pick)members=Array.from({length:Math.min(2,pick.max||6)},()=>({agent:pick.agent,role:''}));
  return {mode,topic,members,lead:state.project.members.includes('codex')?'codex':state.project.members[0],review:false,budget:'',source:'',
    inputs:[],deliver:false,handoff:false,requireFull:false,nativeImage:false}
 }
 function replace(next){
  if(pending||uncertain)return toast(caution);
  if(dirty()&&!confirm(t('用新的安排替换本页多会话草稿吗？','Replace the current sessions draft?')))return;
  form=next;issue='';focusForm=true;
  if(page()==='sessions'){mount();paint()}else go('sessions')
 }
 function enter(mode){
  if(!ready)return toast(readIssue||t('正在读取会话，请稍候。','Loading sessions. Please wait.'));
  // No transfer of files, prior answers, permissions, or invisible text fields.
  const topic=mode==='ask'?draft.topic:mode==='review'?groupJob()?.topic:$(mode+'Topic')?.value;
  const who=mode==='ask'?draft.agents:mode==='review'?groupJob()?.jobs.map(j=>j.agent):Array.from(document.querySelectorAll('[data-'+mode+'-agent]:checked'),e=>e.getAttribute('data-'+mode+'-agent'));
  const members=(who||[]).filter(a=>adapter(a)).map(agent=>({agent,role:mode==='ask'&&draft.split?draft.instructions[agent]||'':''}));
  const excluded=(who||[]).filter(a=>!adapter(a)).map(display);
  if(members.length===1&&(adapter(members[0].agent).max||6)>1)members.push({agent:members[0].agent,role:''});
  const next=fresh(mode,topic||'',members);
  next.source=(excluded.length?t(excluded.join('、')+' 未接入多会话。',excluded.join(', ')+' unavailable for multiple sessions. '):'')+
   (mode==='review'?t('仅带入原任务目标，评审会重新生成提案。','Only the original brief is copied. Review starts with new proposals. '):'')+
   separate+' '+t('请核对支持多会话的成员和调用次数。原草稿保留在原页。','Check the supported members and call count. The original page keeps its draft.');
  replace(next)
 }
 function mount(){
  $('page').innerHTML=`<div id="sxPanel">
   <div class="intro"><div><h1>${title}</h1><p>${t('给同一模型开多个独立会话，或选已有会话继续工作。','Start separate conversations with one model or pick up existing sessions.')}</p></div>
    <div class="row wrap"><a class="button" href="#twins">${icon('copy')}${t('旧版双 Gemini','Legacy Gemini pairs')}</a>${refreshButton()}</div></div>
   ${tryRead()}<div id="sxAdapters"></div>
   <div class="sxGrid"><div id="sxMain"></div><div class="sxRail">
    <section class="surface sxBox"><h2>${t('最近任务','Recent runs')}</h2><div id="sxRuns"></div></section>
    <section class="surface sxBox" id="sxHistory"><div class="row wrap"><h2 class="grow">${t('会话记录','Session history')}</h2><span id="sxTotal" class="count"></span></div>
     <input id="sxFilter" type="search" placeholder="${t('搜索名称、型号、编号','Find by name, model or ID')}" aria-label="${t('搜索会话','Search sessions')}">
     <label class="sxCheck"><input type="checkbox" id="sxArchived">${t('包含已归档','Include archived')}</label>
     <div id="sxList"></div>
    </section></div></div></div>`;
  $('sxFilter').oninput=history;
  $('sxArchived').onchange=history
 }
 function history(){
  const term=$('sxFilter').value.trim().toLowerCase(),arch=$('sxArchived').checked;
  const list=data.sessions.filter(v=>(arch||v.status!=='archived')&&[v.id,v.label,v.model,v.agent].join(' ').toLowerCase().includes(term));
  $('sxTotal').textContent=list.length+' / '+data.sessions.length;
  fill('sxList',list.map(v=>{
   const locked=pending||!!readIssue||state.project.archived;
   const last=data.runs.find(r=>r.members.some(m=>m.session===v.id));
   const follow=v.status==='ready'?control('follow',t('续聊','Continue'),v.id,'quiet',locked||!!uncertain):'';
   const archive=['ready','expired','blocked'].includes(v.status)?control('archive',t('归档','Archive'),v.id,'flat',locked||!!uncertain):'';
   return `<article class="sxHist"><div class="row">${personFor(v.agent)}<b class="grow">${esc(v.label||display(v.agent))}</b><span class="sxBadge" data-code="${v.status}">${sessionStatus[v.status]}</span></div>
    <small>${esc(v.id)} · ${esc(v.model||display(v.agent))}</small><small>${esc(clock(v.updatedAt))} · ${esc(t(v.turns+' 轮',v.turns+' turns'))}</small>
    <div class="row wrap">${follow}${last?`<a href="#${last.id}">${t('最近一单','Last run')}</a>`:''}${archive}</div></article>`
  }).join('')||`<p class="sxBlank">${t('暂无匹配的会话。','No matching sessions.')}</p>`)
 }
 function runList(){
  fill('sxRuns',data.runs.map(r=>`<a class="sxRun" href="#${r.id}"><div class="row"><b class="grow">${esc(modeName(r))}</b>${badge(r.status)}</div><span>${esc(r.topic)}</span><small>${esc(clock(r.updatedAt||r.createdAt))} · ${esc(progress(r))}</small></a>`).join('')||
   `<p class="sxBlank">${t('发送后在这里查看每一步的进度和原回复。','After sending, track each step and its original reply here.')}</p>`)
 }
 const shared=id=>state.files?.find(f=>f.id===id);
 const sameFile=(a,b)=>validFile(a)&&validFile(b)&&['id','name','kind','sha256','size'].every(k=>a[k]===b[k]);
 const fileTitle=f=>(f.kind==='image'?t('原图','Image'):t('文本','Text'))+' · '+f.name;
 function materialCards(items,editable=false,featured=false){
  return items?.map(f=>{
   const current=shared(f.id),ok=sameFile(f,current);
   const url=ok?esc(basePath+'files/'+f.id):'';
   const info=[featured?f.name:fileTitle(f),number(f.size)&&size(f.size),!featured&&f.id].filter(Boolean).join(' · ');
   const preview=ok?`<button type="button" class="flat" data-do="preview" data-id="${f.id}" aria-label="${t('预览 ','Preview ')+esc(f.name)}">${icon('expand')}${t('预览','Preview')}</button>
    <a class="button" href="${url}" download="${esc(f.name)}" aria-label="${t('下载 ','Download ')+esc(f.name)}">${icon('down')}${t('下载','Download')}</a>`:
    `<small class="sxUnavailable">${t('文件已移除、变更或尚未同步，请核对共享文件。','Removed, changed or still syncing. Check shared files.')}</small>`;
   return `<div class="sxFile row wrap">${ok&&f.kind==='image'?`<img loading="lazy" alt="" src="${url}/view">`:icon('doc')}
    <span class="grow" dir="auto">${esc(info)}</span>${preview}
    ${editable?control('unpick',icon('x')+t('移出','Remove'),f.id,'flat'):''}</div>`
  }).join('')||''
 }
 function filePicker(){
  const term=$('sxFindFile').value.trim().toLowerCase();
  const list=(state.files||[]).filter(f=>validFile(f)&&[f.name,f.id,f.owner].join(' ').toLowerCase().includes(term));
  fill('sxFileList',list.map(f=>{
   const chosen=form.inputs.some(x=>x.id===f.id);
   const info=[fileTitle(f),number(f.size)&&size(f.size),f.owner&&display(f.owner),clock(f.createdAt),f.id].filter(Boolean).join(' · ');
   return `<div class="row wrap sxFile"><span class="grow" dir="auto">${esc(info)}</span>
    <button type="button" class="flat" data-do="preview" data-id="${f.id}" aria-label="${t('预览 ','Preview ')+esc(f.name)}">${t('预览','Preview')}</button>
    ${control(chosen?'unpick':'pick',chosen?icon('check')+t('已选 · 移出','Selected · remove'):icon('plus')+t('选用','Select'),f.id,chosen?'quiet':'')}</div>`
  }).join('')||`<small>${t('没有匹配的文字或原图。可先去共享文件上传，再返回本页。','No matching text or images. Upload in Shared files and return here.')}</small>`);
  fill('sxSelected',materialCards(form.inputs,true));
  $('sxFilesCount').textContent=form.inputs.length+' / 6'
 }
 function transferHint(f){
  const labels=f.members.map((m,i)=>m.label||label(m,i));
  const first=labels[0]||t('第一位成员','the first member');
  if(f.mode==='ask')return t('独立答复只收交件，不在会话间转交。','Independent answers collect files privately. Peer handoff is unavailable.');
  if(f.mode==='chat')return t('每位成员的交件会传给之后发言的成员。','Files go to all later speakers.');
  if(f.mode==='auto'&&!f.review)return t('分工交件传给汇总人 ','Drafts go to the coordinator ')+first;
  return t('初稿传给对应评审人，评审交件回原作者，修订交件传给汇总人 ','Drafts go to assigned reviewers. Review files return to their authors. Revisions go to ')+first+
   (labels.length>1?'\n'+t('初稿流向 · ','Drafts · ')+labels.map((name,i)=>name+' → '+labels[(i+labels.length-1)%labels.length]).join(' / '):'')
 }
 const deliverHint=f=>f.mode==='ask'||f.mode==='chat'?t('每位成员须交回文件。','Each member must return a file.'):
    f.mode==='review'||f.review?t('初稿、修订及汇总须交文件。互评可附文件。','Drafts, revisions and summary require files. Reviewers may include files.'):
     t('分工和汇总须交文件。','Contributions and summary require files.');
 const manualSeat=m=>!!adapter(m.agent)?.manual;
 const trio=['codex','claude','gemini'];
 const hasTrio=()=>trio.every(k=>adapter(k)?.online&&state.project.members.includes(k));
 const directTrio=()=>data.canSaveFinal===true&&hasTrio()&&trio.every(k=>!adapter(k)?.manual);
 const relayHint=t('人工接力席位只收文字。进小镇点工作桌，逐席复制任务到独立新对话，确认已发出，再贴回带编号的答复。','Manual relay is text only. In town, use the desk to copy each turn to a new chat, mark it sent and paste the coded reply.');
 function materialIssue(f){
  if((f.inputs.length||f.deliver||f.requireFull||f.nativeImage||f.handoff)&&f.members.some(manualSeat))return relayHint;
  if((f.inputs.length||f.deliver||f.requireFull||f.nativeImage||f.handoff)&&f.members.some(m=>adapter(m.agent)?.textOnly))
   return t('此连接只收文字。请移除材料与工具。','This connection accepts only text. Remove attachments and tools.');
  if(f.inputs.length>6||f.inputs.some(x=>!sameFile(x,shared(x.id))))return t('附件不可用或已变更，请移出后重新选择。','A selected attachment changed or is unavailable. Remove and reselect it.');
  if((f.inputs.length||f.deliver||f.nativeImage||f.handoff)&&f.members.some(m=>m.agent!=='gemini'))
   return t('多会话选材、交件和生图目前仅支持 Gemini。请核对成员或关闭这些选项。','Session files, deliverables and image generation currently require Gemini. Check the roster or disable these options.');
  if(f.requireFull&&(!f.inputs.length||f.inputs.some(x=>x.kind!=='text')))return t('全文核验需至少一份 UTF-8 文字附件，不能混入原图。','For full text verification, select at least one UTF-8 text file and remove images.');
  if(f.nativeImage&&f.mode!=='ask')return nativeHint;
  if(f.nativeImage&&state.rulesEnabled!==true)return t('原生生图需先开启全局工具规则。','Enable global tool rules before requesting native image generation.');
  if(f.handoff&&f.mode==='ask')return transferHint(f);
  if(f.handoff&&f.members.length<2)return t('互传需要至少两个会话。','File handoff requires at least two sessions.');
  if((f.nativeImage||f.handoff)&&!f.deliver)return t('请先授权收取交件。','Allow file collection first.');
  return ''
 }
 function editor(){
  const f=form;
  $('sxMain').innerHTML=`<section id="sxEditor" class="surface sxBox">
    <div class="row wrap"><h2 class="grow">${t('安排任务','Set up a run')}</h2>${control('trio',icon('team')+t('Codex 领队 · 三人分工','Codex-led trio'),'','quiet',!hasTrio())}${control('fresh',icon('plus')+t('新开一组','New group'),'','quiet')}</div>
    <label class="row wrap sxChair">${t('主理成员','Chair')}<select id="sxChair">${state.project.members.map(a=>'<option value="'+esc(a)+'">'+esc(names[a]||a)+'</option>').join('')}</select><small>${t('仅标记发起人，不额外调用。','Identifies the initiator. No extra call.')}</small></label>
    <div class="sxModes" role="group" aria-label="${t('任务模式','Run mode')}">${Object.keys(modes).map(k=>control('mode',modes[k],k)).join('')}</div>
    <p id="sxHint" class="sxDesc"></p><p id="sxManual" class="sxCallout" hidden></p><label id="sxReviewRow" class="sxCheck"><input id="sxReview" type="checkbox" ${f.review?'checked':''}>${t('汇总前加入互评与修订','Include review and revision before summary')}</label>
    ${f.source?`<p class="sxCallout">${esc(f.source)}</p>`:''}
    <div class="row"><label class="strong grow" for="sxTopic">${t('共同任务','Shared brief')}</label><span class="count" id="sxCounter"></span></div>
    <textarea rows="4" autocomplete="off" id="sxTopic" aria-describedby="sxCounter sxHelp sxReason" placeholder="${t('写下目标、共同限制和交付要求…','Describe the goal, constraints and expected result…')}"></textarea>
    <small id="sxHelp">${t('续聊保留原会话上下文。本页仅另附下方选中的材料和权限。','Continued sessions keep prior context. Only the files and permissions selected below will be added.')}</small>
    <section class="sxMaterials">
     <div class="row wrap"><b class="strong">${t('本轮材料','Run materials')}</b><span class="count grow" id="sxFilesCount"></span>
      <a href="#files">${t('去共享文件上传','Upload in Shared files')}${icon('tiny')}</a></div>
     <small>${fileHint} ${t('多会话文件与生图目前仅支持 Gemini。','Files and native images are currently available for Gemini sessions only.')}</small>
     <div id="sxSelected"></div>
     <details><summary>${icon('folder')}${t('从共享文件选取原图或文字','Choose original images or text from Shared files')}</summary>
      <input id="sxFindFile" type="search" aria-label="${t('搜索共享文件','Search shared files')}" placeholder="${t('按文件名、编号或来源筛选','Filter by filename, ID or owner')}">
      <div id="sxFileList"></div></details>
     <label class="sxCheck"><input type="checkbox" id="sxFull" ${f.requireFull?'checked':''}><span>${t('核验附件全文','Verify full text')}<small>${fullHint}</small></span></label>
     <label class="sxCheck"><input type="checkbox" id="sxDeliver" ${f.deliver?'checked':''}><span>${t('收取交件到共享文件','Collect deliverables in Shared files')}<small id="sxDeliverHint"></small></span></label>
     <label class="sxCheck"><input type="checkbox" id="sxHandoff" ${f.handoff?'checked':''}><span>${t('授权会话间转交本轮交件','Allow peer handoff of this run’s files')}<small id="sxHandoffHint"></small></span></label>
     <label class="sxCheck"><input type="checkbox" id="sxNative" ${f.nativeImage?'checked':''}><span>${t('原生生图','Native image generation')}<small>${nativeHint}</small></span></label>
     <div id="sxRules" hidden>${btn('rules',t('查看全局规则','View global rules'),'tune','','quiet')}</div>
    </section>
    <div class="row wrap"><label class="sxCheck"><input id="sxMemory" type="checkbox" ${f.withMemory?'checked':''}>${t('向所有成员发送已确认的项目记忆与决策','Share confirmed project memory and decisions with everyone')}</label>
    ${control('memory',icon('expand')+t('预览记忆','Preview memory'),'','quiet')}</div>
    <div class="sxSub row wrap"><b class="strong">${t('成员与分工','Members and roles')}</b><span id="sxTeamCount" class="count"></span><div class="grow"></div>
     <div id="sxAdd" class="row wrap"></div></div>
    <div id="sxMembers"></div>
    <div class="sxCost row wrap"><div class="grow"><b id="sxEstimate"></b><small>${t('默认按计划设置上限。已投递的请求可能计费。','The default limit matches the plan. Sent calls may cost credits.')}</small></div>
     <label>${t('调用上限','Call limit')}<input id="sxBudget" type="number" min="1" max="24" step="1" inputmode="numeric" aria-describedby="sxReason"></label></div>
    <div class="row wrap sxSend"><div id="sxReason" class="grow" role="status"></div>
     <button type="button" id="sxStart" data-sx="start" class="primary" disabled>${icon('send')}${t('核对并发送','Review & send')}</button></div></section>`;
  $('sxChair').value=f.lead;
  $('sxChair').onchange=e=>{f.lead=e.target.value;syncLead();controls()};
  $('sxMemory').onchange=e=>{f.withMemory=e.target.checked;controls()};
  $('sxTopic').value=f.topic;
  $('sxTopic').oninput=e=>{f.topic=e.target.value;controls()};
  $('sxBudget').value=f.budget;
  $('sxBudget').oninput=e=>{f.budget=e.target.value;controls()};
  $('sxReview').onchange=e=>{f.review=e.target.checked;controls()};
  $('sxFindFile').oninput=filePicker;
  for(const [id,key] of [['sxFull','requireFull'],['sxDeliver','deliver'],['sxHandoff','handoff'],['sxNative','nativeImage']]){
   $(id).onchange=e=>{
    f[key]=e.target.checked;
    if(f.handoff||f.nativeImage)f.deliver=true;
    controls()
   }
  }
  if(focusForm){focusForm=false;$('sxTopic').focus()}
 }
 function choices(m){
  const options=data.sessions.filter(v=>v.agent===m.agent&&(v.status==='ready'||v.id===m.session));
  return `<option value="">${t('选择原会话…','Choose a session…')}</option>`+
   options.map(v=>`<option value="${v.id}" ${m.session===v.id?'selected':''}>${esc(rowHint(v))} · ${sessionStatus[v.status]}</option>`).join('')+
   (m.session&&!lookup(m.session)?`<option value="${esc(m.session)}" selected>${esc(m.session)} · ${t('不可用','Unavailable')}</option>`:'')
 }
 function memberFields(m,i){
  const head=label(m,i),follow=!!(m.follow||m.session);
  const first=i===0&&['review','auto'].includes(form.mode);
  return `<article class="sxMember"><div class="row wrap">${personFor(m.agent)}<b>${esc(head)}</b>
    ${first?`<span class="sxLead">${form.mode==='auto'?t('规划与汇总','Plan & summarize'):t('汇总','Summarize')}</span>`:''}
    <div class="grow"></div>${i?control('up',icon('up')+t('上移','Move up'),i,'flat'):''}${control('remove',icon('x')+t('移除','Remove'),i,'flat')}</div>
   ${manualSeat(m)?'<small>'+t('人工接力 · 每步使用空白对话','Manual relay · Use a fresh chat for each turn')+'</small>':`<label class="sxCheck"><input type="checkbox" data-sx-follow="${i}" ${follow?'checked':''}>${t('继续原会话','Use existing session')}</label>`}
   ${follow?`<select aria-label="${esc(head)} · ${t('选择原会话','Select session')}" data-sx-origin="${i}">${choices(m)}</select>`:''}
   <textarea rows="2" id="sxRole${i}" aria-label="${esc(head)} · ${t('分工','Assignment')}" aria-describedby="sxRoleCount${i}" placeholder="${t('分工（可选），例如独立核查风险','Optional assignment, e.g. check for risks')}" autocomplete="off"></textarea>
   <small class="count" id="sxRoleCount${i}"></small></article>`
 }
 function team(){
  const f=form,locked=pending||!!uncertain;
  $('sxTeamCount').textContent=f.members.length+' / 6';
  fill('sxAdd',data.adapters.map(a=>control('add',icon('plus')+esc(a.name),a.agent,'',locked||f.members.length>=6||f.members.filter(m=>m.agent===a.agent).length>=a.max)).join(''));
  const box=$('sxMembers'),html=f.members.map(memberFields).join('');
  // Refreshes never reset a typed field. Recover focus and caret if session availability changes.
  if(box._sx!==html){
   const el=document.activeElement,sel=box.contains(el)&&el.id?[el.id,el.selectionStart,el.selectionEnd]:null;
   fill('sxMembers',html);
   f.members.forEach((m,i)=>{
    const field=$('sxRole'+i);
    field.value=m.role||'';
    field.oninput=e=>{m.role=e.target.value;controls()}
   });
   if(sel&&$(sel[0])){$(sel[0]).focus({preventScroll:true});$(sel[0]).setSelectionRange(sel[1],sel[2])}
  }
  filePicker();controls()
 }

 function invalid(){
  const f=form,n=f.members.length,need=calls(f.mode,n,f.review);
  if(!connected||readIssue||!ready)return t('等待会话状态恢复。','Waiting for session status.');
  if(state.project.archived)return t('此项目为只读。','This project is read-only.');
  if(!state.project.members.includes(f.lead))return t('请重新选择主理成员。原选择为 ','Choose a new chair. Previous choice was ')+(names[f.lead]||f.lead);
  if(data.busy)return t('多会话任务尚未结束。可先准备草稿。','A session run is active. You can prepare a draft.');
  if(!n||n>6)return t('请添加 1–6 个会话。','Add 1–6 sessions.');
  if((f.mode==='review'||f.mode==='auto'&&f.review)&&n<2)return t('互评至少需要两个会话。','Review requires at least two sessions.');
  const material=materialIssue(f);if(material)return material;
  if(f.topic.length>24000||f.members.some(m=>m.role?.length>320))return t('全文已保留。请将任务缩短到 24,000 字符以内，每份分工不超过 320 字符。','Draft kept in full. Use up to 24,000 characters for the task and 320 per role.');
  const chosen=new Set();
  for(const [i,m] of f.members.entries()){
   const a=adapter(m.agent);
   if(!a?.online)return label(m,i)+t(' 暂不可用，请检查连接或移除该成员。',' is unavailable. Check the connection or remove this member.');
   if(f.members.filter(v=>v.agent===m.agent).length>a.max)return a.name+t(' 最多 '+a.max+' 个会话。',' allows at most '+a.max+' sessions.');
   if(!m.follow&&!m.session)continue;
   if(!readyFor(m))return label(m,i)+t(' 需要选择可续聊的会话，或取消勾选以新开。',' needs a ready session. Uncheck to start fresh.');
   if(m.lastRun&&lookup(m.session).lastRun!==m.lastRun)return t('所选会话已有新消息，请重新选择。','The selected session has newer messages. Select it again.');
   if(chosen.has(m.session))return t('同一会话不能重复加入。','A session can be used only once.');
   chosen.add(m.session)
  }
  if(f.budget!==''&&(!/^[1-9]\d?$/.test(f.budget)||+f.budget<need||+f.budget>24))return t('调用上限需为 '+need+' 至 24 的整数。','Set an integer call limit of '+need+' to 24.');
  return f.topic.trim()?'':t('请填写共同任务。','Enter a shared brief.')
 }
 function controls(){
  if(!$('sxEditor'))return;
  const f=form,locked=pending||!!uncertain,n=f.members.length;
  const need=calls(f.mode,n,f.review),reason=invalid();
  for(const el of $('sxEditor').querySelectorAll('input,textarea,select,button:not([data-sx="add"])'))el.disabled=locked;
  for(const el of $('sxEditor').querySelectorAll('[data-sx="mode"]'))el.setAttribute('aria-pressed',String(f.mode===el.dataset.key));
  $('sxReviewRow').hidden=f.mode!=='auto';
  $('sxDeliver').checked=f.deliver;
  $('sxDeliver').disabled=locked||f.handoff||f.nativeImage;
  $('sxHandoff').disabled=locked||!f.handoff&&f.mode==='ask';
  $('sxNative').disabled=locked||!f.nativeImage&&f.mode!=='ask';
  $('sxDeliverHint').textContent=deliverHint(f)+' '+t('每步最多 3 份文字或图片，每份最多 20 MiB。互传和生图均需收取交件。','Up to three text or image files per step, 20 MiB each. Handoff and image generation enable collection.');
  $('sxHandoffHint').textContent=transferHint(f);
  $('sxRules').hidden=!f.nativeImage||state.rulesEnabled===true;
  const trioBtn=$('sxEditor').querySelector('[data-sx="trio"]');
  if(trioBtn){trioBtn.hidden=!hasTrio();trioBtn.disabled=locked||!hasTrio()}
  $('sxManual').hidden=!f.members.some(manualSeat);
  $('sxManual').textContent=relayHint;
  $('sxHint').textContent=hints[f.mode]+(n&&['review','auto'].includes(f.mode)?' '+t('第一席负责汇总 · ','First seat summarizes · ')+label(f.members[0],0):'');
  $('sxTopic').setAttribute('aria-invalid',String(f.topic.length>24000));
  $('sxCounter').textContent=f.topic.length+' / 24000';
  f.members.forEach((m,i)=>{
   const size=m.role?.length||0;
   $('sxRoleCount'+i).textContent=size+' / 320';
   $('sxRole'+i).setAttribute('aria-invalid',String(size>320))
  });
  $('sxEstimate').textContent=t('预计 ','Planned · ')+callText(need);
  $('sxBudget').placeholder=String(need);
  $('sxReason').textContent=pending?t('正在核对回执…','Checking receipt…'):uncertain?caution:reason||t('确认后才会派发。','Dispatch requires confirmation.');
  $('sxStart').disabled=locked||!!reason||$('sxBudget').validity?.badInput===true
 }
 function build(){
  const f=form,n=f.members.length,used=f.members.filter(m=>m.session).length;
  return {action:'start',mode:f.mode,topic:f.topic.trim(),lead:f.lead,review:f.mode==='review'||f.mode==='auto'&&f.review,
   budget:+f.budget||calls(f.mode,n,f.review),policy:!used?'fresh':used===n?'continue':'auto',...(f.from?{from:f.from}:{}),...(f.withMemory?{withMemory:true}:{}),
   ...(f.inputs.length?{fileIds:f.inputs.map(x=>x.id)}:{}),...(f.inputs.some(x=>x.kind==='image')?{imageMode:'original'}:{}),
   ...(f.requireFull?{requireFull:true}:{}),...(f.deliver?{deliver:true}:{}),...(f.handoff?{handoff:true}:{}),...(f.nativeImage?{nativeImage:true}:{}),
   members:f.members.map(m=>({agent:m.agent,...(m.session?{session:m.session}:{}),...(m.role?.trim()?{role:m.role.trim()}:{})}))}
 }
 function quickBrief(){
  if(data.busy||!connected||pending||readIssue||uncertain||state.project.archived||!directTrio())
   return toast(t('请先等当前任务完成，并核对三位成员的连接。','Wait for the current task and check all three connections.'));
  const topic=draft.topic?.trim();
  if(!topic){$('topic')?.focus();return toast(t('写下一句话，告诉 Codex 你想做什么。','Tell Codex what you would like to make.'))}
  if(topic.length>24000||draft.fileIds?.length||draft.relayIds?.length||draft.requireFull||draft.toolMode||draft.imageMode)
   return toast(t('三人协作只收文字。请移除材料和工具，或使用原来的任务入口。','This trio accepts text only. Remove attachments and tools or use the regular task form.'));
  if(draft.split&&draft.agents.some(a=>draft.instructions?.[a]?.trim()))
   return toast(t('简报里已有分工，请切换为相同任务让 Codex 分配，或保留原分工派发。','You have assignments. Choose Shared brief for automatic roles, or send the current assignments.'));
  const pc=state.project.id,title=draft.title?.trim()||'',before=JSON.stringify(draft);
  const safe=title.normalize('NFKC').replace(/\.md$/i,'').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>:"/\\|?*]+/gu,' ').replace(/^[.\s]+|[.\s]+$/g,'');
  const name=safe&&!/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9]|lpt[0-9])\s*(?:\.|$)/i.test(safe)?Array.from(safe).slice(0,48).join('').trim():t('协作成稿','Final');
  const townFile=name+'.md';
  const preview=[topic,t('Codex 分工，Claude 和 Gemini 参与，最后由 Codex 合成一份文件。','Codex assigns the work, brings in Claude and Gemini, and puts the final file together.'),
   t('成稿将保存为 ','The file will be saved as ')+townFile,
   t('三个新会话共享简报和相关回复，不附带记忆或附件。共 5 次调用，使用你的模型额度。','Three fresh chats share the brief and relevant replies. No extra memory or attachments. Five calls use your model allowance.')].join('\n\n');
  confirmBox(t('让 Codex 带队','Let Codex lead'),preview,t('开始协作','Start together'),()=>{
   if(page()!=='new'||state.project.id!==pc||JSON.stringify(draft)!==before||!directTrio()||pending||uncertain||!connected||data.busy||state.project.archived)
    return toast(t('任务或成员有变，请重新核对。','The brief or team changed. Review again.'));
   return write({action:'start',nonce:crypto.randomUUID(),mode:'auto',review:false,topic,lead:'codex',budget:5,policy:'fresh',townFile,members:trio.map(agent=>({agent}))})
  });
  $('modal')?.querySelector('.expl')?.classList.add('sxBriefPreview')
 }
 function start(){
  if(!$('sxEditor')||$('sxStart').disabled||invalid()||pending||uncertain)return;
  const sent=build(),memory=JSON.stringify([state.memory,state.project.decisionCount,state.project.id]);
  const people=sent.members.map((m,i)=>label(m,i)+' · '+(m.session?t('续聊 ','Continue ')+m.session:t('新开','Fresh'))).join('\n');
  const notes=[t('主理成员 · ','Chair · ')+names[sent.lead],hints[sent.mode],
   ['review','auto'].includes(sent.mode)&&t('第一席负责汇总 · ','First seat summarizes · ')+label(sent.members[0],0),sent.members.some(manualSeat)&&relayHint,sent.mode!=='ask'&&t('按流程在成员间共享分工和相关回复。','Relevant assignments and replies are shared across these sessions.'),
   sent.policy!=='fresh'&&t('续聊会保留原聊天上下文，请确认可用于本轮。','Continued sessions retain earlier context. Check that it can be used here.'),
   sent.policy!=='fresh'&&sent.mode==='chat'&&t('同组续聊会补入上轮后续发言。','A continued group chat can include later messages from the previous round.'),
   sent.withMemory?t('向全组发送已确认项目记忆与决策。','Share confirmed project memory and decisions with everyone.'):t('不额外发送项目记忆和决策。','No additional project memory or decisions.'),
   form.inputs.length&&t('发给全组 · ','Send to all · ')+form.inputs.map(x=>fileTitle(x)+' ('+x.id+')').join(' / '),
   sent.requireFull&&fullHint,sent.deliver&&deliverHint(sent),
   sent.handoff?transferHint(sent):sent.deliver&&t('交件不转交同伴。','No peer file handoff.'),sent.nativeImage&&nativeHint,
   t('调用上限 '+sent.budget+' 次，可能消耗模型额度。','Limit of '+sent.budget+' calls. Model charges may apply.')].filter(Boolean);
  confirmBox(modeName(sent)+' · '+callText(calls(sent.mode,sent.members.length,sent.review)),[people,...notes].join('\n'),t('确认派发','Confirm dispatch'),()=>{
   if(page()!=='sessions'||!$('sxEditor')||invalid()||pending||uncertain||JSON.stringify(sent)!==JSON.stringify(build())||
      sent.withMemory&&memory!==JSON.stringify([state.memory,state.project.decisionCount,state.project.id])){
    toast(t('草稿或会话状态已变，请重新核对。','Draft or sessions changed. Review again.'));return
   }
   return write({...sent,nonce:crypto.randomUUID()})
  })
 }
 const stepList=items=>items?.map(m=>m.member+' · '+stage(m.stage)).join(' / ');
 const failedSteps=r=>(r.missing||r.messages||[]).filter(m=>['error','stopped'].includes(m.status));
 const missingSteps=r=>active(r)?failedSteps(r):r.missing?.length?r.missing:failedSteps(r);
 function metrics(r){
  const received=r.received??r.messages?.filter(m=>m.status==='done').length;
  const confirmed=r.confirmed??r.messages?.filter(m=>m.sentAt||['sent','done'].includes(m.status)).length;
  const val=n=>number(n)?n:'—';
  return [[t('预计调用','Planned'),val(r.planned)],[t('已尝试 / 上限','Attempts / limit'),val(r.calls)+' / '+val(r.budget)],
   [t('已确认投递','Confirmed sent'),val(confirmed)],[t('成功回执','Successful receipts'),val(received)],
   [t('待核对，可能计费','Unconfirmed, may cost credits'),val(r.uncertain)]]
 }
 function issueLines(r){
  const got=stepList(r.messages?.filter(m=>m.status==='done')),missing=stepList(missingSteps(r));
  const error=r.error||r.messages?.filter(m=>m.status==='error').map(m=>m.error).filter(Boolean).join(' / ');
  return [error&&problemText(error),t('已收到 ','Received ')+(got||r.received||t('暂无已核实的回执','No verified receipts')),
   t('待核对 ' ,'Check ')+(missing||t('请查看原单和客户端记录。','See the run and client records.')),
   active(r)&&t('本批其他成员可能仍在工作，请等待收齐回执后再处理缺失步骤。','Others may still be working. Wait for this batch to finish before handling missing steps.'),
   r.needsHandoff&&t('原会话已失效。续跑前须授权新会话交接。','A session expired. Approve the transfer before continuing.'),
   r.recoverable&&t('可先核对已保存的回执，再决定是否补跑。','Check saved receipts before deciding whether to continue.'),caution].filter(Boolean)
 }
 const issueStatus=r=>r.status==='error'||r.status==='stopped'&&(r.recoverable||r.uncertain>0)||active(r)&&failedSteps(r).length>0;
 const checkKey=r=>JSON.stringify([r.id,r.version,r.status,r.needsHandoff,r.minimumBudget,r.missing]);
 const canCheck=r=>['error','stopped'].includes(r.status)&&number(r.version);
 function recoveryIssue(r){
  const min=Math.max(r.budget,r.minimumBudget??r.calls+r.planned-r.received);
  const value=$('sxNewBudget').value;
  if(!number(min)||min>24)return t('剩余步骤超过 24 次上限，请核对原单。','The remaining work exceeds the 24-call limit. Check the original run.');
  if(!/^[1-9]\d?$/.test(value)||+value<min||+value>24)return t('请将总上限明确设为 '+min+' 至 24 的整数。','Set the total limit explicitly to an integer from '+min+' to 24.');
  if(r.needsHandoff&&!$('sxTransferHistory')?.checked)return t('请先确认失效会话的交接范围。','Confirm the transfer for expired sessions.');
  if(data.busy)return t('请等当前多会话任务结束。','Wait for the active session run to finish.');
  return ''
 }
 function recoveryPanel(r,lock){
  const panel=$('sxRestart');
  panel.hidden=!canCheck(r);
  if(panel.hidden){checked=null;return}
  if(checked!==checkKey(r))checked=null;
  const allowed=checked&&r.recoverable===true;
  const min=r.minimumBudget??r.calls+r.planned-r.received;
  fill('sxRestart',`<div class="row wrap"><b class="grow">${t('核对与续跑','Check and resume')}</b>
    ${control('recheck',icon('retry')+t('核对已有回执','Check saved receipts'),r.id,'quiet')}
    ${control('connections',t('排查连接','Check connections'))}</div>
    <small>${receiptHint} ${checked?t('已核对版本 ','Checked version ')+r.version:''}</small>
    ${allowed?`<p class="sxCallout">${esc(t('本批缺失 · ','Missing in this batch · ')+(stepList(missingSteps(r))||t('未完成步骤','Incomplete steps')))}\n${t('保留已完成的回复和交件，补齐缺失步骤后继续后续流程。','Completed replies and files stay in place. Fill missing steps, then continue the run.')}</p>
     <div class="row wrap"><label for="sxNewBudget">${t('总调用上限','Total call limit')}</label><input id="sxNewBudget" type="number" min="${r.budget}" max="24" inputmode="numeric" step="1" value="${r.budget}">
     <small class="grow">${t('原上限 ','Original limit ')+r.budget+t('，完成全单至少需要 ',', minimum to finish ')+(number(min)?min:'—')}</small></div>
     ${r.needsHandoff?`<label class="sxCheck"><input id="sxTransferHistory" type="checkbox"><span>${expiredHint}</span></label>`:''}
     <div class="row wrap"><div id="sxRestartReason" class="grow" role="status"></div>${control('recover',t('核对并续跑原单','Review & resume run'),r.id,'primary')}</div>`:
     checked?`<small>${min>24?t('剩余步骤超过 24 次上限，无法续跑。','The remaining steps exceed the 24-call limit.'):t('当前无法续跑，请检查原记录与连接。','This run cannot resume yet. Check the original record and connections.')}</small>`:''}`);
  const recheck=panel.querySelector('[data-sx="recheck"]');
  if(recheck)recheck.disabled=lock;
  if(!allowed)return;
  const budget=$('sxNewBudget'),handoff=$('sxTransferHistory');
  const verify=()=>{
   const reason=recoveryIssue(r);
   $('sxRestartReason').textContent=reason||t('补跑可能再次计费，确认后才会执行。','Resuming may incur another charge. Confirmation is required.');
   const submit=panel.querySelector('[data-sx="recover"]');
   if(submit)submit.disabled=lock||!!reason
  };
  budget.disabled=lock;budget.oninput=verify;
  if(handoff){handoff.disabled=lock;handoff.onchange=verify}
  verify()
 }
 function resumeMissing(r){
  const valid=()=>page()===r.id&&checked===checkKey(r)&&checked===checkKey(view)&&r.recoverable===true&&!pending&&!uncertain&&
   !readIssue&&connected&&!state.project.archived&&$('sxNewBudget')&&!recoveryIssue(r);
  if(!valid())return;
  const budget=+$('sxNewBudget').value;
  const lines=[r.id,t('补跑缺失步骤后继续后续流程 · ','Fill in missing steps, then continue · ')+stepList(missingSteps(r)),
   t('总调用上限 · ','Total call limit · ')+r.budget+' → '+budget,
   r.needsHandoff&&expiredHint,r.inputs?.length&&t('沿用原单材料 · ','Reuse original run materials · ')+r.inputs.map(x=>fileTitle(x)+' ('+x.id+')').join(' / '),
   r.withMemory&&t('沿用原单的项目记忆与决策。','Use the original project memory and decisions.'),r.handoff&&transferHint(r),r.nativeImage&&nativeHint,
   t('请确认已核对原会话。原调用可能已计费，补跑可能重复计费。','Check the original sessions. Earlier calls may have incurred charges. Retrying may cost credits again.')];
  confirmBox(t('续跑原单','Resume original run'),lines.filter(Boolean).join('\n'),t('确认续跑','Confirm resume'),()=>{
   if(!valid()||+$('sxNewBudget').value!==budget)return toast(t('原单或授权已变化，请重新核对。','The original run or permissions changed. Check again.'));
   return write({action:'recover',id:r.id,nonce:crypto.randomUUID(),confirmed:true,version:r.version,
    ...(r.needsHandoff?{handoff:true}:{}),...(budget!==r.budget?{budget}:{})})
  })
 }
 function destinations(r,m){
  if(!r.handoff||!m.outputs?.length)return '';
  const team=r.members.map(v=>v.label),i=team.indexOf(m.member);
  let peers=[];
  if(m.stage==='chat')peers=team.slice(i+1);
  if(m.stage==='draft')peers=[r.mode==='review'||r.review?team[(i+team.length-1)%team.length]:team[0]];
  if(m.stage==='review')peers=[m.target];
  if(m.stage==='revise')peers=[team[0]];
  const recipients=peers.filter(v=>v&&v!==m.member);
  return recipients.length?`<small>${t('授权转交 · ','Authorized recipients · ')}${esc(recipients.join(' / '))}</small>`:''
 }
 // Keep the original messages in place, including their step numbers, receipts
 // and keyboard focus. These controls only change which rows are visible.
 const filters=new Map();
 const hasFiles=m=>!!m.outputs?.length;
 const failed=m=>m.status==='stopped'||m.status==='error';
 function progressMeter(r){
  const done=r.received??r.messages.filter(m=>m.status==='done').length;
  if(!r.planned)return '';
  const label=t('已完成步骤','Completed steps');
  return `<div class="sxMeter"><progress aria-label="${label}" max="${r.planned}" value="${done}"></progress>
    <span role="status">${done} / ${r.planned} ${t('步','steps')}</span></div>`
 }
 function highlightResult(r){
  if(r.status!=='done')return '';
  const combine=r.mode==='review'||r.mode==='auto';
  const completed=r.messages.filter(m=>m.status==='done'&&(!combine||m.stage==='merge'));
  const items=completed.flatMap(m=>m.outputs||[]);
  const summary=combine?completed[0]?.answer:'';
  if(!items.length&&!summary)return '';
  const headline=combine?t('最终成果','Final result'):t('本轮交件','Deliverables');
  const first=summary?.split(/【(?:交件|原图)】/)[0].trim();
  const intro=r.townFile&&first?first.split(/\r?\n/).map(x=>x.trim().replace(/^#{1,6}\s+/,'').replace(/^\*\*(.+?)\*\*$/,'$1')).filter(Boolean).slice(0,4).join('\n'):first;
  const more=items.length-2;
  return `<section class="sxFeatured${r.townFile?' sxFinalDocument':''}"><div class="row"><h2>${headline}</h2>
   ${combine?control('jump',t('查看汇总','Read summary')+icon('arrow'),'merge','flat'):''}</div>
   ${intro?`<p dir="auto">${esc(intro)}</p>`:''}
   ${materialCards(items.slice(0,2),false,true)}
   ${more>0?`<details data-fold="more"><summary>${t('另外 '+more+' 份交件',more===1?'1 more file':more+' more files')}</summary>${materialCards(items.slice(2),false,true)}</details>`:''}</section>`
 }
 function timeline(r){
  const stages=[...new Set(r.messages.map(m=>m.stage).filter(k=>stage(k)))];
  const options=[
   ['all',t('全部','All'),r.messages.length],
   ['files',t('有交件','With files'),r.messages.filter(hasFiles).length],
   ['errors',t('异常','Issues'),r.messages.filter(failed).length]
  ].filter(([, ,count])=>count>0);
  const current=filters.get(r.id);
  if(!options.some(([key])=>key===current))filters.delete(r.id);
  const selected=filters.get(r.id)||'all';
  const rail=stages.length<2?'':`<div class="sxStages" role="group" aria-label="${t('跳转到阶段','Jump to stage')}">${stages.map(k=>{
   const group=r.messages.filter(m=>m.stage===k);
   const state=group.some(failed)?'error':group.every(m=>m.status==='done')?'done':'active';
   const hint=state==='active'?stage(k):stage(k)+' · '+messageStatus[state];
   return `<button type="button" data-sx="jump" data-key="${k}" aria-label="${esc(hint)}" data-state="${state}">${stage(k)}</button>`
  }).join('')}</div>`;
  const tabs=options.length<2?'':`<div class="sxFilters" role="group" aria-label="${t('筛选步骤','Filter steps')}">${options.map(([key,name,n])=>
   `<button type="button" data-sx="filter" data-key="${key}" aria-pressed="${key===selected}" aria-controls="sxMessages">${name}<span>${n}</span></button>`).join('')}</div>`;
  const toolbar=$('sxBrowse'),focus=toolbar.contains(document.activeElement)?document.activeElement:null;
  fill('sxBrowse',rail+tabs);
  if(focus&&!focus.isConnected)toolbar.querySelector(`[data-sx="${focus.dataset.sx}"][data-key="${focus.dataset.key}"]`)?.focus({preventScroll:true});
  r.messages.forEach((m,i)=>{
   $('sxMessages').children[i].hidden=selected==='files'?!hasFiles(m):selected==='errors'?!failed(m):false
  })
 }
 function browse(r,cmd,key){
  if(cmd==='filter'){
   if(!['files','all','errors'].includes(key))return;
   filters.set(r.id,key);timeline(r);return
  }
  const index=r.messages.findIndex(m=>m.stage===key);
  if(index<0)return;
  filters.delete(r.id);timeline(r);
  const row=$('sxMessages').children[index];
  row.focus({preventScroll:true});
  row.scrollIntoView?.({block:'start',behavior:globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)').matches?'smooth':'instant'})
 }
 function card(r,m,i){
  const member=r.members.find(a=>a.label===m.member);
  const manual=m.model?.endsWith(' · Manual relay')||!m.model&&manualSeat(member);
  const badge=manual&&m.status==='waiting'?t('待人工转交','Forward manually'):manual&&m.status==='sent'?t('待登记回信','Awaiting entry'):messageStatus[m.status];
  const receipt=[m.sentAt&&(manual?t('人工确认送出 ','Marked sent '):t('确认投递 ','Sent '))+clock(m.sentAt),m.completedAt&&t('收到回执 ','Received ')+clock(m.completedAt),
   m.tool&&t('工具 · ','Tool · ')+m.tool,m.evidence&&(m.evidence.verified===true?t('全文投递已核验','Full text delivery verified'):t('全文投递未核验','Full text delivery unverified')),
   number(m.evidence?.pages)&&t(m.evidence.pages+' 页',m.evidence.pages+' pages')].filter(Boolean).join(' · ');
  return `<article class="sxMessage surface sxBox" data-code="${m.status}">
   <div class="sxAuthor">${personFor(member.agent)}<div class="grow">
    <b>${esc(m.member)}${m.target?'<span class="sxArrow"> → </span>'+esc(m.target):''}</b>
    <small>${t('第 '+(i+1)+' 步','Step '+(i+1))} · ${esc(stage(m.stage))}</small></div>
    <span class="sxBadge" data-code="${m.status}">${badge}</span></div>
   ${m.question?`<details><summary>${t('查看本次提问','View step prompt')}</summary><pre dir="auto" tabindex="0">${esc(m.question)}</pre></details>`:''}
   ${m.answer?`<pre class="sxAnswer" dir="auto" tabindex="0">${esc(m.answer)}</pre>`:''}
   ${m.outputs?.length?`<div class="sxOutputs"><b>${t('本步交件','Step deliverables')} · ${m.outputs.length}</b>${destinations(r,m)}${materialCards(m.outputs)}</div>`:''}
   ${m.error?`<p class="sxIssue">${esc(problemText(m.error))}</p>`:''}
   <small class="sxReceipt">${esc(m.session)} · ${esc(m.model||t('型号待确认','Model unconfirmed'))}${receipt?' · '+esc(receipt):''}</small></article>`
 }
 function details(r){
  syncLead();
  const live=active(r),lock=pending||!!uncertain||!!readIssue||!connected||state.project.archived;
  const quota=r.stage==='waiting_quota'?`<p class="sxCallout">${t('本步尚未投递，正在等本机 10 分钟窗口释放调用名额。','This step has not been sent. Waiting for capacity in the local ten-minute window.')} ${r.retryAt?t('预计 ','Expected ')+esc(clock(r.retryAt)):''}</p>`:'';
  const info=issueLines(r).join('\n');
  const canReuse=reusable(r);
  const controls=live?control(r.status==='running'?'pause':'resume',r.status==='running'?t('暂停派发','Pause'):t('继续派发','Resume'),r.id,'',lock)+
   control('stop',t('停止','Stop'),r.id,'danger',lock):
   control('clone',t('沿用分工并新开','New sessions, same roles'),r.id,'',lock)+control('reuse',t('整组续聊','Continue group'),r.id,'primary',lock||!canReuse);
  const panel=$('sxSummary');
  const expanded=new Set(Array.from(panel.querySelectorAll('details[data-fold][open]'),e=>e.dataset.fold));
  const issue=issueStatus(r)||r.status==='stopped';
  const phaseTitle=r.status==='done'?'':`<b>${esc(stage(r.stage))}</b>`;
  const cost=r.uncertain>0?t(r.uncertain+' 次待核对，可能计费',r.uncertain+' unconfirmed, may cost credits'):'';
  fill('sxSummary',`<div class="sxTop"><div class="sxStatus">${badge(r.status)}${phaseTitle}${progressMeter(r)}</div>
    <div class="sxActions">${globalThis.HubTown?.button()||''}${controls}</div></div>
    ${live&&r.members.some(manualSeat)?`<p class="sxCallout">${relayHint}</p>`:''}
    ${r.saveError?'<p class="sxIssue">'+t('成稿已保留，文件还未保存。打开小镇工作桌，点「补存成稿」即可，无需重新派发。','Your text is safe. Save the final copy from the town desk without running the task again.')+'</p>':''}
    ${quota}${issue?`<p class="sxIssue">${esc(info)}</p>`:''}
    ${highlightResult(r)}
    <div class="sxFolds">
    <details data-fold="brief"><summary>${t('原任务与成员','Brief & team')}<span>${esc(clock(r.createdAt))}</span></summary>
     <small>${r.id} · ${r.withMemory?t('附项目记忆与决策','Includes memory and decisions'):t('未附项目记忆','No added memory')}</small>
     <pre tabindex="0" dir="auto">${esc(r.topic)}</pre>
     ${r.inputs?.length?`<div class="sxOutputs"><b>${t('原单材料','Original materials')}</b>${materialCards(r.inputs)}</div>`:''}
     <small class="sxFlags">${esc([r.requireFull&&t('要求核验全文','Full text verification requested'),r.deliver&&deliverHint(r),r.handoff&&transferHint(r),r.nativeImage&&nativeHint].filter(Boolean).join('\n'))}</small>
     <div class="sxRoster">${r.members.map(m=>`<div class="row wrap">${personFor(m.agent)}<div class="grow"><b>${esc(m.label)}</b> · ${esc(m.session)}
       ${m.role?`<small dir="auto">${esc(m.role)}</small>`:''}</div>${!live&&readyFor(m)?control('follow',t('单独续聊','Continue alone'),m.session,'quiet',lock):''}</div>`).join('')}</div>
     ${!live&&!canReuse?`<small>${t('仅可整组续聊已完成且未被后续使用的会话。可沿用分工新开，不会自动替换会话。','A group must have completed its run without newer activity to continue together. You can start fresh with the same roles.')}</small>`:''}
    </details>
    <details data-fold="calls"${cost?' class="sxUncertain"':''}><summary>${t('投递明细','Call details')}<span>${cost||t('已尝试 ','Attempts ')+metrics(r)[1][1]}</span></summary>
     <dl class="sxMetrics">${metrics(r).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
     <small>${t('可能计费的调用还包括已成功的请求，实际费用以客户端为准。','Successful calls may also incur charges. Check the client for actual costs.')}</small>
    </details></div>
    ${r.notes.map(s=>`<p class="sxCallout" dir="auto">${esc(s)}</p>`).join('')}`);
  for(const group of panel.querySelectorAll('details[data-fold]'))if(expanded.has(group.dataset.fold))group.open=true;
  recoveryPanel(r,lock);
  $('sxRunTitle').textContent=modeName(r);
  const input=$('sxNote');
  $('sxNoteBox').hidden=!live&&!notes.get(r.id);
  input.readOnly=lock||!live||lastBatch(r);
  if(input.value!==(notes.get(r.id)||''))input.value=notes.get(r.id)||'';
  input.oninput=()=>{notes.set(r.id,input.value);noteControls(r)};
  noteControls(r);
  const messages=$('sxMessages');
  while(messages.children.length>r.messages.length)messages.lastElementChild.remove();
  r.messages.forEach((m,i)=>{
   const html=card(r,m,i);
   let node=messages.children[i];
   if(!node){node=document.createElement('div');node.tabIndex=-1;messages.append(node)}
   if(node._sx!==html){const open=node.querySelector('details')?.open;node.innerHTML=html;node._sx=html;if(open&&node.querySelector('details'))node.querySelector('details').open=true}
  })
  timeline(r)
  globalThis.HubTown?.changed()
 }
 const lastBatch=r=>(number(r.version)?r.messages.length:r.calls)>=r.planned;
 function noteControls(r){
  const value=notes.get(r.id)||'';
  $('sxNoteCount').textContent=lastBatch(r)?t('最后一批已发出','Final batch already sent'):value.length+' / 1200 · '+r.notes.length+' / 12';
  $('sxNote').setAttribute('aria-invalid',String(value.length>1200));
  $('sxClearNote').hidden=!value||pending;
  $('sxAddNote').disabled=$('sxNote').readOnly||r.notes.length>=12||!value.trim()||value.length>1200
 }
 function syncLead(){
  const k=page();
  if(k==='sessions'||isId(k))window.LeadCrown?.sync(k==='sessions'?form?.lead:(view?.id===k?view:data.runs.find(r=>r.id===k))?.lead)
 }
 function paint(){
  const k=page();problems();
  if(k==='sessions'&&$('sxPanel')){
   fill('sxAdapters',data.adapters.map(a=>`<div class="row">${personFor(a.agent)}<div class="grow"><b>${esc(a.name)}</b><small>${esc(a.model||t('型号待确认','Model unconfirmed'))} · ${t('最多 ','Up to ')}${esc(a.max)}</small></div>
    <span><i class="dot ${a.online&&!a.manual?'green':''}"></i> ${a.manual?t('人工接力','Manual relay'):a.online?t('在线','Online'):t('离线','Offline')}</span></div>`).join(''));
   runList();history();
   if(!ready||state.project.archived||!data.adapters.length){
    fill('sxMain',`<p class="surface sxBox">${!ready?t('正在读取会话状态…','Checking sessions…'):state.project.archived?t('已归档项目仅可查看记录。','Archived projects are read-only.'):t('此项目暂无支持多会话的成员。','No members in this project support multiple sessions.')}</p>`);return
   }
   form??=fresh();syncLead();
   if(!$('sxEditor')){$('sxMain')._sx=null;editor()}
   team()
  }else if(isId(k)&&$('sxRun')?.dataset.run===k&&view?.id===k)details(view)
 }
 function render(k,same){
  if(k==='sessions'){
   if(!same||!$('sxPanel'))mount()
  }else if(!same||$('sxRun')?.dataset.run!==k){
   $('page').innerHTML=`<div id="sxRun" data-run="${k}"><a class="sxBack" href="#sessions">${icon('team')}${title}</a>
    <div class="intro"><h1 id="sxRunTitle">${t('任务进度','Run progress')}</h1>${refreshButton()}</div>${tryRead()}
    <section class="surface sxBox" id="sxSummary">${t('正在核对原单…','Checking receipt…')}</section>
    <section class="surface sxBox" id="sxRestart" hidden></section>
    <section class="surface sxBox" id="sxNoteBox" hidden><div class="row wrap"><label class="strong grow" for="sxNote">${t('补充给后续步骤','Add to upcoming steps')}</label><span class="count" id="sxNoteCount"></span></div>
     <textarea id="sxNote" rows="2" aria-describedby="sxNoteCount" autocomplete="off" placeholder="${t('不会中断已发出的调用','Sent requests are unaffected')}"></textarea>
     <div class="row wrap"><button type="button" id="sxClearNote" data-sx="clear-note" class="flat" hidden>${t('清除草稿','Clear draft')}</button>
     <button type="button" id="sxAddNote" data-sx="intervene" class="quiet">${t('加入后续步骤','Add note')}</button></div></section>
    <div id="sxBrowse"></div><div id="sxMessages"></div></div>`
  }
  paint()
 }

 // A list revision is enough for repeated checks. Connection expiry can
 // change the recovery options without changing the saved run.
 const currentDetail=r=>r&&view?.id===r.id&&number(r.version)&&
  ['version','status','stage','needsHandoff','recoverable','confirmed','received','uncertain'].every(k=>view[k]===r[k]);
 // Only a change since the last successful snapshot produces a notification.
 function track(next){
  if(ready){
   const old=new Map(data.runs.map(r=>[r.id,r]));
   for(const r of next.runs){
    const previous=old.get(r.id);
    if(issueStatus(r)){
     // A failing sibling may be known well before the batch settles.
     if(!previous||!issueStatus(previous)||stepList(failedSteps(previous))!==stepList(failedSteps(r))||
        !active(previous)&&previous.calls!==r.calls)alerts.add(r.id)
    }else if(previous?.status!==r.status&&['done','paused'].includes(r.status)&&!document.hidden)toast(modeName(r)+' · '+phase[r.status]+' · '+r.id.slice(-6))
   }
  }
  for(const id of alerts)if(!next.runs.some(r=>r.id===id&&issueStatus(r)))alerts.delete(id)
 }
 async function alertRun(){
  const blocked=()=>pending||working||!connected||document.hidden||state.project.archived||!!document.querySelector('dialog[open]')||window.CanvasBoard?.isOpen()||typeof studioLock!=='undefined'&&studioLock;
  if(!alerts.size||blocked()||alertReading)return;
  const id=alerts.values().next().value;
  let r=data.runs.find(r=>r.id===id);
  if(!r)return;
  alertReading=true;
  try{
   const detail=currentDetail(r)?view:await api('sessions/'+id);
   if(validDetail(detail,id))r=detail
  }catch{}finally{alertReading=false}
  if(blocked()||!alerts.has(id)||!issueStatus(r))return;
  const lines=[id,metrics(r).map(([k,v])=>k+' '+v).join(' · '),...issueLines(r)];
  showDialog(t('多会话任务需要核对','Session run needs attention'),lines.filter(Boolean).map(s=>'<p class="expl">'+esc(s)+'</p>').join('')+
   '<div class="row wrap end">'+btn('close',t('稍后处理','Later'))+control('connections',t('排查连接','Check connections'))+control('inspect',t('查看原单','Open run'),id,'primary')+'</div>');
  alerts.delete(id)
 }
 async function sync(k=page()){
  if(!state||pending||k!==page())return;
  if(reading){again=true;return}
  clearTimeout(timer);
  const start=revision;
  reading=true;
  try{
   const next=await api('sessions');
   if(!validList(next))throw Error(badReceipt);
   if(start!==revision)return;
   const changed=!ready||JSON.stringify(next)!==JSON.stringify(data);
   track(next);data=next;ready=true;readIssue='';
   if(changed){
    window.DeskPets?.sync(petState(state),connected);nav();decorate(page());
    if(page()==='board'&&$('results'))results();
     if(!isId(page()))globalThis.HubTown?.changed()
   }
   if(isId(k)&&page()===k&&(forceRead||!currentDetail(data.runs.find(r=>r.id===k)))){
    forceRead=false;
    const detail=await api('sessions/'+k);
    if(start!==revision||k!==page())return;
    if(!validDetail(detail,k)||view?.id===k&&number(view.version)&&detail.version<view.version)throw Error(badReceipt);
    view=detail
   }
   void alertRun()
  }catch(err){
   if(start===revision)readIssue=t('无法更新会话，草稿已保留。','Unable to refresh sessions. Drafts kept. ')+problemText(err.message)
  }finally{
   reading=false;paint();
   if(again){again=false;void sync()}
   else timer=setTimeout(()=>void sync(),data.runs.some(active)?3000:15000)
  }
 }
 function accept(body,r){
  if(body.action==='archive'){
   if(r?.ok!==true)throw Error(badReceipt);
   toast(t('会话已归档。','Session archived.'));return
  }
  if(!validDetail(r,body.id||r?.id))throw Error(badReceipt);
  if(body.action==='start'){
   if(r.townFile!==body.townFile||r.topic!==body.topic||r.mode!==body.mode||r.budget!==body.budget||r.lead!==body.lead||!!r.withMemory!==!!body.withMemory||
    ['requireFull','deliver','handoff','nativeImage'].some(k=>!!r[k]!==!!body[k])||
    JSON.stringify((r.inputs||[]).map(f=>f.id))!==JSON.stringify(body.fileIds||[])||
    (r.inputs||[]).some((f,i)=>!sameFile(f,form?.inputs[i]))||
    (r.inputs||[]).some(f=>f.kind==='image')!==(body.imageMode==='original')||
    r.mode==='auto'&&!!r.review!==body.review||r.members.length!==body.members.length||
    body.members.some((m,i)=>m.agent!==r.members[i].agent||(m.role||'')!==(r.members[i].role||'')||m.session&&m.session!==r.members[i].session))throw Error(badReceipt);
   if(!body.townFile)form=null;
   if(page()==='sessions'||body.townFile&&page()==='new')go(r.id);else toast(t('已收到回执 ','Receipt received ')+r.id)
  }
  if(body.action==='recheck'){
   if(!number(r.version)||view?.id===body.id&&r.version<view.version)throw Error(badReceipt);
   checked=checkKey(r);
   toast(t('已核对本单回执，未发起模型调用。','Saved receipts checked. No model was called.'))
  }
  if(body.action==='recover'){
   if(!number(r.version)||r.version<=body.version||body.budget&&r.budget!==body.budget&&r.status!=='done')throw Error(badReceipt);
   checked=null
  }
  if(body.action==='intervene'&&body.note===notes.get(body.id)?.trim())notes.delete(body.id);
  if(page()===r.id||body.action==='start')view=r
 }
 async function recover(body){
  if(!['start','recover'].includes(body.action))return;
  const r=await api('sessions/request/'+body.nonce);
  if(r?.found===false)throw Error(t('未找到原回执。','Original receipt not found.'));
  accept(body,r);
  uncertain=null;issue='';
  toast(t('已只读找回原单，未重发。','Original receipt recovered. Nothing resent.'))
 }
 async function write(body,readOnly=false){
  if(pending||!readOnly&&(uncertain||!connected||!!readIssue||state.project.archived))return;
  if(['recheck','recover'].includes(body.action))checked=null;
  pending=true;revision++;issue='';paint();
  try{
   if(readOnly)await recover(body);
   else accept(body,await api('sessions',body))
  }catch(err){
   issue=problemText(err.message)+' '+caution;
   if(['start','recover'].includes(body.action)){
    uncertain=body;
    if(!readOnly)try{await recover(body)}catch(check){issue=problemText(err.message)+' '+problemText(check.message)+' '+caution}
   }
   if(issue){
    const actions=uncertain?control('lookup',t('只读核对原单','Check original receipt'),'','primary'):'';
    if(!document.hidden&&!document.querySelector('dialog[open]')&&!window.CanvasBoard?.isOpen())
     showDialog(t('请核对多会话操作','Check the session action'),'<p class="expl">'+esc(issue)+'</p><div class="row wrap end">'+btn('close',t('关闭','Close'))+control('connections',t('排查连接','Check connections'))+actions+'</div>');
    else toast(issue)
   }
  }finally{
   pending=false;
   // After a successful start the editor is replaced on navigation, even if the hash has not painted yet.
   if(!form&&$('sxEditor'))$('sxMain').replaceChildren();
   paint();void sync()
  }
 }
 function click(el){
  const cmd=el.dataset.sx,key=el.dataset.key;
  if((cmd==='jump'||cmd==='filter')&&isId(page())&&view?.id===page())return browse(view,cmd,key);
  if(cmd==='inspect'&&isId(key)){
   $('modal').close();
   if(page()!==key)return go(key);
   $('sxRestart')?.scrollIntoView?.({block:'center'});forceRead=true;return sync()
  }
  if(cmd==='connections'){
   if($('modal').open)$('modal').close();
   return window.ConnectionAlerts?.check()
  }
  if(cmd==='refresh'){forceRead=true;return sync()}
  if(pending)return;
  if(cmd==='memory')return showDialog(t('项目记忆与已确认决策','Project memory and confirmed decisions'),
   '<pre dir="auto">'+esc(state.memory||t('当前暂无内容。','No saved context.'))+'</pre><p class="expl">'+t('仅勾选后才会在派发时附上这份项目上下文。','This context is included only when you opt in before dispatch.')+'</p>');
  if(cmd==='clear-note'&&page()===view?.id&&confirm(t('清除这条未发出的补充草稿吗？','Clear the unsent note?'))){
   notes.delete(view.id);details(view);return
  }
  if(cmd==='lookup'&&uncertain){if($('modal').open)$('modal').close();return write(uncertain,true)}
  if(cmd==='unlock'&&uncertain){
   if(confirm(t('已核对原单和客户端吗？解除保护不会发送任务。再次提交可能重复计费。','Checked the receipt and client? Unlocking sends nothing. Submitting again may cost credits twice.'))){
    uncertain=null;issue='';paint()
   }
   return
  }
  if(cmd==='enter'&&Object.hasOwn(modes,key))return enter(key);
  if(uncertain||state.project.archived||readIssue)return;
  if(cmd==='brief-trio'&&page()==='new'&&ready&&hasTrio()){
   if(directTrio())return quickBrief();
   // A new, editable, text-only proposal. No implicit send. Do not take
   // hidden assignments, selected files, conversations or authorizations.
   const next=fresh('auto',draft.topic||'',trio.map(agent=>({
    agent,role:draft.split&&draft.agents.includes(agent)?draft.instructions[agent]||'':''
   })));
   next.lead='codex';
   next.source=t('Codex 规划和定稿，Claude 与 Gemini 由你转交。请检查三位成员和用量。原草稿保留，未附带附件、权限或记忆。',
    'Codex plans and edits. You relay Claude and Gemini turns. Review all three seats and the cost. Your original draft stays in place. No files, permissions or memory copied.');
   return replace(next)
  }
  if(cmd==='follow'){
   const v=lookup(key);if(v?.status!=='ready')return;
   return replace(fresh('ask','',[{agent:v.agent,session:v.id,lastRun:v.lastRun,role:''}]))
  }
  if(cmd==='archive'){
   const v=lookup(key);if(!v||!['ready','expired','blocked'].includes(v.status))return;
   if(confirm(rowHint(v)+'\n'+t('归档后不可再选择此会话续聊。保留历史任务和回复。','Archive this session? You cannot continue it afterwards. Past runs and replies remain available.')))return write({action:'archive',id:key});
   return
  }
  if(isId(page())&&view?.id===page()){
   const r=view,id=r.id;
   if(cmd==='recheck'&&key===id&&canCheck(r))return write({action:'recheck',id});
   if(cmd==='recover'&&key===id&&canCheck(r))return resumeMissing(r);
   if((cmd==='clone'||cmd==='reuse')&&key===id&&!active(r)){
    const use=cmd==='reuse';
    if(use&&!reusable(r))return;
    const next=fresh(r.mode,'',r.members.map(m=>({agent:m.agent,role:m.role||'',...(use?{session:m.session,lastRun:lookup(m.session).lastRun}:{})})));
    if(use)next.from=id;
    if(state.project.members.includes(r.lead))next.lead=r.lead;
    next.source=(use?t('将沿用原会话上下文。','Original session context will remain. '):'')+
     t('仅沿用成员和分工。原单附件、交件、额外权限与记忆不会自动附加。','Only the roster and assignments carry over. Earlier attachments, deliverables, extra permissions and memory will not be added automatically.');
    next.review=!!r.review;return replace(next)
   }
   if(!active(r))return;
   if(cmd==='intervene'&&!$('sxAddNote').disabled){
    const note=notes.get(id)?.trim();
    if(note&&note.length<=1200&&r.notes.length<12&&confirm(t('将这段补充分享给后续步骤的成员吗？','Share this note with members in subsequent steps?')))return write({action:cmd,id,note})
   }
   if(key!==id)return;
   if(cmd==='stop'&&confirm(t('停止后续步骤吗？已发请求无法撤回，可能继续计费。','Stop upcoming steps? Sent requests cannot be recalled and may still cost credits.')))return write({action:cmd,id});
   if(cmd==='pause'&&r.status==='running')return write({action:cmd,id});
   if(cmd==='resume'&&r.status==='paused'&&confirm(t('继续派发剩余步骤吗？可能消耗模型额度。','Resume remaining steps? Calls may cost credits.')))return write({action:cmd,id});
   return
  }
  if(page()!=='sessions'||!form)return;
  const f=form,i=Number(key);
  if(cmd==='start')return start();
  if(cmd==='fresh')return replace(fresh());
  if(cmd==='trio'&&hasTrio()){
    const next=fresh('auto',form.topic,trio.map(agent=>({agent,role:form.members.find(m=>m.agent===agent)?.role||''})));
    next.lead='codex';
    return replace(next)
  }
  if(cmd==='pick'||cmd==='unpick'){
   if(!fileId(key))return;
   if(cmd==='unpick')f.inputs=f.inputs.filter(item=>item.id!==key);
   else{
    if(f.inputs.length>=6)return toast(t('每单最多选取 6 份材料。','Choose up to six files per run.'));
    const item=shared(key);
    if(!validFile(item)||f.inputs.some(x=>x.id===key))return;
    f.inputs.push({...item})
   }
   filePicker();controls();return
  }
  const original=f.members.slice();
  if(cmd==='mode'&&Object.hasOwn(modes,key))f.mode=key;
  if(cmd==='add'&&adapter(key)&&f.members.length<6&&f.members.filter(m=>m.agent===key).length<adapter(key).max)f.members.push({agent:key,role:''});
  if(cmd==='remove'&&f.members[i]&&(!f.members[i].role||confirm(t('移除此会话和它的分工草稿吗？','Remove this session and its role draft?'))))f.members.splice(i,1);
  if(cmd==='up'&&i>0&&f.members[i])[f.members[i-1],f.members[i]]=[f.members[i],f.members[i-1]];
  if(f.members.length!==original.length||original.some((v,i)=>v!==f.members[i]))delete f.from;
  $('sxMembers')._sx=null;team()
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('[data-sx]');
  if(el&&!el.disabled){e.preventDefault();void click(el)}
 });
 document.addEventListener('change',e=>{
  if(!form||pending||uncertain||page()!=='sessions')return;
  const el=e.target,{sxFollow,sxOrigin}=el.dataset;
  const m=form.members[sxFollow??sxOrigin];
  if(!m)return;
  delete form.from;
  if(sxFollow!=null){m.follow=el.checked;delete m.session;delete m.lastRun}
  else if(sxOrigin!=null){m.session=el.value;m.lastRun=lookup(m.session)?.lastRun;m.follow=true}
  team()
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync()});
 document.addEventListener('close',()=>{if(alerts.size)setTimeout(()=>void alertRun(),120)},true);
 // The project session list is already newest first. Replay the roster in
 // creation order so an added seat never displaces a house on an older street.
 // Keep the private identifiers here, even for a replacement or reordered team.
 let streetCache;
 function district(current){
  if(!ready)return {street:[],busy:[],seats:[],ready:false};
  if(streetCache?.runs!==data.runs){
   const street=[],assignments=new Map(),known=new Map(),roles=new Set();
   for(const r of data.runs.slice().reverse()){
    const occupied=new Set(),seat=[],aliases=m=>[m.session,...(m.previousSessions||[])];
    for(const [i,m] of r.members.entries()){
     const id=aliases(m).map(a=>known.get(a)).find(q=>q&&!occupied.has(q));
     if(id){seat[i]=id;occupied.add(id)}
    }
    for(const [i,m] of r.members.entries()){
     if(!seat[i]){
      let n=1,id=m.agent;
      while(occupied.has(id))id=m.agent+'-'+(++n);
      seat[i]=id;occupied.add(id);
     }
     if(seat[i]!==m.agent&&!street.includes(seat[i]))street.push(seat[i]);
     for(const key of aliases(m))known.set(key,seat[i]);
    }
    const roleKey=r.members.some(m=>m.role?.trim())&&JSON.stringify(r.members.map(m=>[m.agent,m.role||'']));
    assignments.set(r.id,{seat,active:r.status==='running',sameRoles:!!roleKey&&roles.has(roleKey)});
    if(roleKey)roles.add(roleKey);
   }
   streetCache={runs:data.runs,street,assignments};
  }
  const {street,assignments}=streetCache,selected=assignments.get(current),busy=[];
  for(const [id,row] of assignments)if(row.active&&id!==current)busy.push(...row.seat);
  return {street,busy,seats:selected?.seat||[],sameRoles:!!selected?.sameRoles,ready:!readIssue};
 }
 function townStep(k,i){
  if(view?.id!==k||page()!==k||!Number.isSafeInteger(i)||!view.messages[i]||!$('sxMessages'))return;
  if(filters.has(k)){filters.delete(k);timeline(view)}
  return $('sxMessages').children[i]
 }
 const town=k=>isId(k)&&view?.id===k?{item:view,adapters:data.adapters,stale:!!readIssue}:null;
 return {town,district,townStep,syncLead,title,isId,rows,merge,count,petState,boardRow,entry,render,decorate,sync,hasDraft}
})();
