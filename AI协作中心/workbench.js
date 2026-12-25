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
 function recent(rows,flows=[]){
  const byId=new Map(flows.map(f=>[f.id,f])),seen=new Set(),out=[];
  for(const task of rows){
   if(task.archived)continue;
   const f=byId.get(task.flowId);
   const entry=f?{id:f.id,title:AutoUI.title+' · '+f.topic,status:Object.hasOwn(phase,f.status)?f.status:'error'}:task;
   if(!seen.has(entry.id)){out.push(entry);seen.add(entry.id)}
  }
  return out
 }
 const build=()=>{
  const pages=navRoutes.map(k=>{
   const el=grab(k);if(!el)return null;const title=Array.from(el.childNodes).filter(n=>n.nodeType===3||n.tagName==='SPAN').map(n=>n.textContent).join('').trim();
   return {key:k,label:title,kind:shortcuts[k]?t(...shortcuts[k]):t('页面','Page'),glyph:el.dataset.icon,terms:k}
  });
  const records=[...(state?.flows||[]),...(state?.allTasks||[]).filter(r=>!r.flowId&&!r.review&&!r.archived)]
    .filter(r=>!r.archived&&/^[ta]-[a-f0-9]{16}$/.test(r.id)).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')))
    .map(r=>({key:r.id,label:r.title||r.topic||r.id,kind:[r.mode==='chat'?ChatUI.title:r.id[0]==='a'?AutoUI.title:t('任务','Task'),phase[r.status]||r.status,r.id.slice(-5)].join(' · '),glyph:r.mode==='chat'?'chat':r.id[0]==='a'?'branch':'doc',terms:r.id}));
  const runs=(globalThis.SessionsUI?.rows()||[]).map(r=>({key:r.id,label:r.title,kind:phase[r.status]+' · '+r.id.slice(-5),glyph:'team',terms:r.id+' '+r.members.map(m=>m.label).join(' ')}));
  return [...pages.filter(Boolean),...runs,...records]
 };
 function highlight(i){
  active=i;const options=Array.from(list.querySelectorAll('[role=option]'));
  options.forEach((el,n)=>el.setAttribute('aria-selected',String(n===i)));
  if(options[i]){term.setAttribute('aria-activedescendant',options[i].id);options[i].scrollIntoView({block:'nearest'})}
  else term.removeAttribute('aria-activedescendant')
 }
 function filterList(){
  const words=term.value.trim().toLowerCase().split(/\s+/);
  hits=catalog.filter(r=>words.every(w=>(r.label+' '+r.kind+' '+r.terms).toLowerCase().includes(w)));
  $('matchCount').textContent=hits.length?t(hits.length+' 项匹配',hits.length===1?'1 match':hits.length+' matches'):t('没有匹配项，换一个关键词试试。','No results. Try a different name.');
  term.setAttribute('aria-expanded',String(hits.length>0));list.hidden=!hits.length;
  list.innerHTML=hits.map((r,i)=>'<div role="option" id="navOpt'+i+'" data-ix="'+i+'">'+icon(r.glyph||'doc')+'<span>'+esc(r.label)+'</span><small>'+esc(r.kind)+'</small></div>').join('');
  list.scrollTop=0;highlight(0)
 }
 function open(){
  if(document.querySelector('dialog[open]')||window.CanvasBoard?.isOpen())return;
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
 term.oninput=filterList;
 term.onkeydown=e=>{
  if(e.isComposing||!hits.length)return;
  if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){
   e.preventDefault();
   if(e.key==='Enter'){if(!e.repeat)visit(active);return}
   highlight((active+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length)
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
 return {menu,refresh,recent}
})();
