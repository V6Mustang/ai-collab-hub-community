'use strict';
// All navigation stays in the current project. A search result never sends work.
globalThis.Workbench=(()=>{
 const t=(zh,en)=>langUI?.en?en:zh,nav=$('nav'),main=document.querySelector('.main'),drawer=document.querySelector('[data-do="menu"]');
 const narrow=matchMedia('(max-width:1020px)'),section=(el,text)=>el.insertAdjacentHTML('beforebegin','<div class="railGroup">'+text+'</div>');
 const jumpLabel=t('查找与跳转','Quick find'),navRoutes=['new','chat','auto','sessions','board','files','relay','personas','memory','versions','archive'];
 const shortcuts={new:['独立答复','Independent replies'],chat:['共享对话','Shared messages'],auto:['分工与汇总','Plan and synthesize'],files:['上传与回复','Uploads and replies'],relay:['大文件与原件','Workspace originals']};
 const grab=key=>nav.querySelector('a[href="#'+key+'"]:not(.brand)');
 for(const action of ['help','classic']){
  const control=document.querySelector('header [data-do="'+action+'"]');
  if(control)control.setAttribute('aria-label',control.textContent.trim())
 }
 section(grab('board'),t('项目','Project'));
 section(grab('personas'),t('管理','Manage'));
 const loupe='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 5 5"/></svg>';
 nav.setAttribute('aria-label',t('工作区导航','Workspace navigation'));
 nav.querySelector('nav').setAttribute('aria-label',t('项目页面','Project pages'));
 nav.insertAdjacentHTML('beforebegin','<button id="skipNav" class="skipNav">'+t('跳到工作区','Skip to workspace')+'</button>');
 $('skipNav').onclick=()=>{menu(false);$('page').focus()};
 $('projectSwitch').insertAdjacentHTML('afterend','<button type="button" id="jumpOpen" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog">'+loupe+'<span>'+jumpLabel+'</span><kbd>Ctrl K</kbd></button>');
 $('modal').insertAdjacentHTML('afterend','<dialog id="jumpBox" aria-label="'+jumpLabel+'"><div class="jumpHead">'+loupe+'<input id="jumpTerm" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="jumpList" aria-autocomplete="list" aria-label="'+jumpLabel+'" placeholder="'+t('查找任务、群聊和页面','Find tasks, chats or pages')+'"><kbd>Esc</kbd><button type="button" id="jumpClose" aria-label="'+t('关闭查找','Close search')+'">'+icon('x')+'</button></div><div id="matchCount" role="status"></div><div role="listbox" id="jumpList" aria-label="'+t('搜索结果','Results')+'"></div><footer>'+t('↑ ↓ 选择　 Enter 打开','↑ ↓ Select　 Enter Open')+'<span>'+t('仅在本机查找','Local search only')+'</span></footer></dialog>');
 const box=$('jumpBox'),term=$('jumpTerm'),list=$('jumpList');
 let active=0,hits=[],catalog=[],restore=null;
 function recent(rows,flows=[],limit=Infinity){
  const byId=new Map(flows.map(f=>[f.id,f])),seen=new Set(),out=[];
  for(const task of rows){
   if(task.archived)continue;
   const f=byId.get(task.flowId);
   const entry=f?{id:f.id,title:AutoUI.title+' · '+f.topic,status:Object.hasOwn(phase,f.status)?f.status:'error'}:task;
   if(!seen.has(entry.id)){out.push(entry);seen.add(entry.id);if(out.length>=limit)break}
  }
  return out
 }
 // One project record per visible workflow. The original queue is left intact
 // for activity indicators, usage, recovery and direct links to each step.
 const isActive=s=>['running','queued','paused'].includes(s);
 const stamp=r=>r.updatedAt||r.createdAt||'';
 const newer=(a,b)=>a&&a>b?a:b;
 const array=v=>Array.isArray(v)?v:[];
 function actionFor(row,source){
  if(row.archived)return '';
  if(row.needsHandoff)return t('确认接替','Confirm handoff');
  if(row.uncertain>0)return t('核对回执','Check delivery');
  if(row.status==='interrupted')return t('检查中断','Check interruption');
  if(row.status==='partial')return t('核对缺少的回复','Check missing replies');
  if(row.status==='error')return row.recoverable?t('检查后继续','Review to resume'):t('查看原因','Check issue');
  if(row.status==='paused')return t('等待继续','Paused');
  if(row.status==='stopped'&&row.recoverable)return t('可继续','Can resume');
  const s=row.reviewSession;
  if(s?.status==='done'&&s.currentId&&array(s.steps).some(v=>v.id===s.currentId)){
   const answered=new Set(array(source.answered?.[s.currentId]));
   const count=array(s.decisions).filter((_,i)=>!answered.has(i)).length;
   if(count)return t(count+' 项待决定',count===1?'1 open decision':count+' open decisions');
  }
  if(!s&&array(row.jobs).some(j=>j.copyMissing))return t('缺少共享副本','Missing copy');
  return ''
 }
 function projectRows(source,runs=[],base=source.tasks||source.allTasks||[]){
  const out=[],added=new Set(),last=new Map(),flows=array(source.flows);
  const owners=new Set(flows.map(f=>f.id));
  const reviews=new Map(array(source.reviews).map(r=>[r.id,r]));
  // A child can advance before its owner is saved again. Take the latest
  // timestamp without counting the child as another project.
  for(const r of source.allTasks||base){
   const owner=r.flowId||r.review?.rootId;
   if(owner&&!r.archived)last.set(owner,newer(stamp(r),last.get(owner)||''));
  }
  function add(row){
   if(!row.id||added.has(row.id))return;
   added.add(row.id);
   const updatedAt=newer(stamp(row),last.get(row.id)||'')||row.createdAt;
   const attention=actionFor(row,source),status=Object.hasOwn(phase,row.status)?row.status:'error';
   const people=row.multi?array(row.members).map(m=>m.label+' '+m.agent):
    row.chat||row.auto?array((row.chat||row.auto).agents):array(row.jobs).map(j=>j.agent);
   const category=row.multi?t('多会话','Sessions'):row.chat?ChatUI.title:row.auto?AutoUI.title:
    row.reviewSession?t('交叉评审','Review'):t('任务','Task');
   const terms=[category,phase[status],attention,people.join(' '),attention?t('待处理','Needs attention'):''].join(' ');
   out.push({...row,updatedAt,status,attention,category,terms,title:row.title||row.id});
  }
  for(const row of base){
   if(row.review||!row.archived&&(owners.has(row.flowId)||row.chat))continue;
   const review=row.reviewSession||reviews.get(row.id);
   add(!row.archived&&review?{...row,reviewSession:review,status:review.status,updatedAt:newer(stamp(review),stamp(row))}:row)
  }
  for(const f of flows){
   if(f.archived||!/^a-[0-9a-f]{16}$/.test(f.id))continue;
   const chat=f.mode==='chat';
   add({id:f.id,title:(chat?ChatUI.title:AutoUI.title)+' · '+f.topic,status:f.status,createdAt:f.createdAt,
    updatedAt:f.updatedAt,...(chat?{chat:f}:{auto:f})})
  }
  for(const r of runs)add(r);
  return out.sort((a,b)=>stamp(a)>stamp(b)?-1:stamp(a)<stamp(b)?1:0)
 }
 // Treat a seat name as a phrase. The "B" of "Gemini B" must not
 // accidentally match a hex digit in an unrelated task identifier.
 function wordsOf(query){
  return query.trim().toLowerCase().match(/(?:codex|gemini|claude|deepseek)\s+[a-f](?=\s|$)|\S+/g)?.map(w=>w.replace(/\s+/g,' '))||[]
 }
 function matches(r,query){
  const words=Array.isArray(query)?query:wordsOf(query);
  if(!words.length)return true;
  const haystack=[r.title??r.label,r.terms,r.id?'':r.kind].join(' ').toLowerCase();
  // Short numbers in titles are meaningful. Don't match them by accident
  // inside a hidden random ID or the five-character suffix shown in Ctrl+K.
  const id=r.id||'';
  return words.every(word=>haystack.includes(word)||
    (/^(?:[tar]-[0-9a-f]+|[0-9a-f]{4,16})$/.test(word)&&id.includes(word)))
 }
 function selected(r,key){
  if(key==='attention')return !!r.attention;
  if(key==='live')return isActive(r.status);
  if(key==='end')return !isActive(r.status);
  return key==='all'
 }
 const build=()=>{
  const pages=navRoutes.map(k=>{
   const el=grab(k);if(!el)return null;const title=Array.from(el.childNodes).filter(n=>n.nodeType===3||n.tagName==='SPAN').map(n=>n.textContent).join('').trim();
   return {key:k,label:title,kind:shortcuts[k]?t(...shortcuts[k]):t('页面','Page'),glyph:el.dataset.icon,terms:k}
  });
  const rows=typeof projectBoardRows==='function'?projectBoardRows():projectRows(state,globalThis.SessionsUI?.rows()||[]);
  const records=rows.filter(r=>!r.archived&&/^[tar]-[a-f0-9]{16}$/.test(r.id)).map(r=>({
   key:r.id,id:r.id,label:r.title,kind:[r.category,phase[r.status]||r.status,r.attention,r.id.slice(-5)].filter(Boolean).join(' · '),
   glyph:r.multi?'team':r.chat?'chat':r.auto?'branch':'doc',terms:r.terms
  }));
  return [...pages.filter(Boolean),...records]
 };
 function highlight(i){
  active=i;const options=Array.from(list.querySelectorAll('[role=option]'));
  options.forEach((el,n)=>el.setAttribute('aria-selected',String(n===i)));
  if(options[i]){term.setAttribute('aria-activedescendant',options[i].id);options[i].scrollIntoView({block:'nearest'})}
  else term.removeAttribute('aria-activedescendant')
 }
 function filterList(refresh=false){
  // Keep the same destination across live reordering. A removed or newly
  // archived result must never turn Enter into a jump to a different task.
  const keep=refresh?hits[active]?.key:null,words=wordsOf(term.value);
  const next=words.length?catalog.filter(r=>matches(r,words)):catalog;
  if(refresh&&hits.length===next.length&&next.every((r,i)=>{
   const old=hits[i];return old.key===r.key&&old.label===r.label&&old.kind===r.kind&&old.glyph===r.glyph
  }))return;
  hits=next;
  const index=refresh?hits.findIndex(h=>h.key===keep):0;
  $('matchCount').textContent=!hits.length?t('没有匹配项，换一个关键词试试。','No results. Try a different name.'):
    index<0?t('结果已更新，请重新选择。','Results changed. Select a result again.'):
    t(hits.length+' 项匹配',hits.length===1?'1 match':hits.length+' matches');
  term.setAttribute('aria-expanded',String(hits.length>0));list.hidden=!hits.length;
  const scroll=list.scrollTop;
  list.innerHTML=hits.map((r,i)=>'<div role="option" id="navOpt'+i+'" data-ix="'+i+'">'+icon(r.glyph||'doc')+'<span>'+esc(r.label)+'</span><small>'+esc(r.kind)+'</small></div>').join('');
  list.scrollTop=refresh?scroll:0;highlight(index)
 }
 function refreshSearch(){
  if(!box.open)return;
  catalog=build();filterList(true)
 }
 function open(){
  if(document.querySelector('dialog[open]')||window.CanvasBoard?.isOpen()||document.getElementById?.('townPortal'))return;
  if(!state||working)return toast(t('正在处理，请稍后再查找。','Please wait for the current action to finish.'));
  if(drawer.getAttribute('aria-expanded')==='true')menu(false);
  restore=document.activeElement;
  term.value='';catalog=build();box.showModal();filterList();term.focus()
 }
 function visit(i){
  const dest=hits[i]?.key;if(!dest)return;
  restore=null;box.close();go(dest);$('page').focus({preventScroll:true})
 }
 $('jumpOpen').onclick=open;
 $('jumpClose').onclick=()=>box.close();
 box.addEventListener('click',e=>{
  if(e.target!==box)return;
  const r=box.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()
 });
 term.oninput=()=>filterList();
 term.onkeydown=e=>{
  if(e.isComposing||!hits.length)return;
  if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){
   e.preventDefault();
   if(e.key==='Enter'){if(!e.repeat)visit(active);return}
   const down=e.key==='ArrowDown',reselect=active<0;
   highlight(reselect?(down?0:hits.length-1):(active+(down?1:-1)+hits.length)%hits.length);
   if(reselect)$('matchCount').textContent=t(hits.length+' 项匹配',hits.length===1?'1 match':hits.length+' matches')
  }
 };
 list.onclick=e=>{const el=e.target.closest('[data-ix]');if(el)visit(Number(el.dataset.ix))};
 box.addEventListener('close',()=>{if(box.open)return;term.setAttribute('aria-expanded','false');term.value='';list.replaceChildren();catalog=[];hits=[];if(restore?.isConnected)restore.focus({preventScroll:true});restore=null});
 function menu(show,restore=true){
  const on=!!show&&narrow.matches;
  document.body.classList.toggle('showNav',on);drawer.setAttribute('aria-expanded',String(on));
  main.inert=on;$('skipNav').inert=on;if(on)(nav.querySelector('[aria-current=page]')||$('jumpOpen')).focus();
  else if(restore&&narrow.matches)drawer.focus()
 }
 narrow.addEventListener('change',()=>menu(false,false));
 document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
   e.preventDefault();if(!e.repeat)open();return
  }
  if(e.key==='Escape'&&drawer.getAttribute('aria-expanded')==='true'&&!document.querySelector('dialog[open]'))menu(false)
 },true);
 document.addEventListener('click',e=>{
  if(drawer.getAttribute('aria-expanded')==='true'&&(e.target===$('scrim')||e.target.closest('#nav a, #nav [data-do]')))menu(false)
 },true);
 window.addEventListener('hashchange',()=>menu(false,false));
 window.addEventListener('beforeunload',e=>{
  const dirty=draft&&(draft.topic?.trim()||draft.title?.trim()||Object.values(draft.instructions||{}).some(x=>x.trim())||draft.fileIds?.length||draft.relayIds?.length);
  if(dirty||globalThis.AutoUI?.hasDraft?.()||globalThis.ChatUI?.hasDraft?.()||globalThis.SessionsUI?.hasDraft()){
   e.preventDefault();e.returnValue=true
  }
 });
 function permissions(){
  for(const prefix of ['auto','chat']){
   const search=$(prefix+'Search'),share=$(prefix+'Handoff');
   if(!search||!share)continue;
   const group=search.closest('section.autoSection');if(!group)continue;
   let box=group.closest('.permissionDrawer');
   if(!box){
    box=document.createElement('details');box.className='permissionDrawer';
    const label=t('本轮权限','Permissions');
    box.innerHTML='<summary>'+icon('tune')+'<strong>'+label+'</strong><span></span>'+icon('tiny')+'</summary>';
    group.before(box);box.append(group);
    const row=group.querySelector(':scope > .row');if(row)row.hidden=true;
    box.open=search.checked||share.checked||!!$('autoWeb')?.checked;
   }
   const choices=[search.checked&&t('代搜','Search'),share.checked&&t('互传','Handoffs'),$(prefix+'Full')?.checked&&t('全文','Full text'),prefix==='auto'&&$('autoWeb')?.checked&&t('网页','URLs')].filter(Boolean);
   const noFiles=share.checked&&Array.from(document.querySelectorAll('[data-'+prefix+'-agent]:checked')).some(el=>state.agents[el.getAttribute('data-'+prefix+'-agent')]?.relay!==true);
   const noConsent=prefix==='auto'&&$('autoWeb')?.checked&&(!$('autoConsent')?.checked||!$('autoUrls')?.value.trim()||$('autoUrls')?.getAttribute('aria-invalid')==='true');
   const tip=noConsent?t('待确认网址','Check URLs'):noFiles?t('互传未就绪','Check handoffs'):'';
   const summary=box.querySelector('summary span');
   summary.textContent=[choices.join(' · ')||t('沿用客户端设置 · 代搜与互传关闭','Client defaults · Hub search & handoffs off'),tip].filter(Boolean).join(' · ');
   if(tip&&box.dataset.warning!==tip)box.open=true;
   box.dataset.warning=tip;
   summary.classList.toggle('needsReview',!!tip);
  }
 }
 const mapArt='<svg aria-hidden="true" class="mapArt" viewBox="0 0 128 84" fill="none"><g stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="m18 55 43-23 46 23-45 24z" fill="#85caba"/><path d="m18 44 43-23 46 23-45 24z" fill="#c0eadb"/><path d="m18 32 43-23 46 23-45 24z" fill="#fffef8"/><path d="m34 33 24 12 28-15M50 25l23 12" stroke-dasharray="3 3"/><circle cx="34" cy="33" r="4" fill="#fdac62"/><circle cx="58" cy="45" r="4" fill="#4dac99"/><circle cx="86" cy="30" r="4" fill="#fdac62"/><path d="M86 23v-17l12 3-12 5" fill="#ffab65"/><path d="M20 10v10m-5-5h10m88 30v10m-5-5h10"/></g></svg>';
 function refresh(k){
  for(const route of navRoutes){
   const a=grab(route);if(!a)continue;
   if(a.classList.contains('on')||route===k)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
   if(shortcuts[route])a.title=t(...shortcuts[route])
  }
  document.querySelectorAll('[data-do="mode"]').forEach(el=>el.setAttribute('aria-pressed',String(el.classList.contains('selected'))));
  const guide=document.querySelector('.autoRail .autoGuide');
  if(guide&&!guide.querySelector('.mapArt'))guide.insertAdjacentHTML('afterbegin',mapArt);
  $('page').dataset.screen=navRoutes.includes(k)?k:'detail';
  permissions();
 }
 function update(){
  permissions();document.querySelectorAll('[data-do="mode"]').forEach(el=>el.setAttribute('aria-pressed',String(el.classList.contains('selected'))))
 }
 document.addEventListener('change',update);
 document.addEventListener('input',e=>{if(['autoUrls','autoConsent','autoHandoff','chatHandoff','autoWeb'].includes(e.target.id))permissions()});
 document.addEventListener('click',e=>{if(e.target.closest('[data-do="mode"]'))queueMicrotask(update)});
 if(state)refresh(page());
 return {menu,refresh,refreshSearch,recent,projectRows,matches,selected,wordsOf}
})();
