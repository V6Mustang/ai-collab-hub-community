(() => {
 'use strict';
const tRelayUi=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

 const get=id=>state.relay.items.find(f=>f.id===id);
 const total=()=>draft.fileIds.length+draft.relayIds.length;
 const allowed=()=>!state.project.archived;
 const bytes=n=>n>=2**30?(n/2**30).toFixed(2)+' GiB':size(n).replace(' MB',' MiB').replace(' KB',' KiB');
 const root=()=>state.relay.roots[draft.lead];
 const putPath=f=>[state.relay.roots[f.lead],f.id,f.name].join('\\');
 const owner=f=>f.owner==='user'?tRelayUi('我上传的'):names[f.owner]+tRelayUi(' 交件');
 const canUse=f=>!draft.relayIds.includes(f.id);
 const leadPick=()=>tRelayUi`<label class="lead-pick"><span>主 Agent</span><select id="leadPick" aria-label="主 Agent" ${allowed()?'':'disabled'}>${state.project.members.map(a=>`<option value="${a}" ${draft.lead===a?'selected':''}>${names[a]}</option>`).join('')}</select></label>`;
 const toggle=()=>tRelayUi`<button class="ws-toggle" data-do="ws-voice" type="button" role="switch" aria-checked="${state.relay.persona}" ${allowed()?'':'disabled'}><i></i>按人设说话</button>`;
 const options=()=>tRelayUi`<section class="ws-options surface">${leadPick()}<label class="collect-raw"><input id="collectRaw" type="checkbox" ${draft.useRelay?'checked':''}>收取原件</label><div class="grow"></div>${toggle()}<a href="#personas">查看人设</a></section>`;
 let currentMood='idle',lastStyle='',attachTo=null,searchText='';
 function update(){
  LeadCrown.sync(task?(task.lead||originTask?.lead||'codex'):draft.lead);
  q('[data-do="ws-voice"]').forEach(b=>b.setAttribute('aria-checked',String(state.relay.persona)));
  if($('styleInfo'))$('styleInfo').textContent=state.relay.persona?tRelayUi('已开启 · 从下一次派发起生效'):tRelayUi('已关闭 · 当前按常规口吻答复');
  const select=$('leadPick');
  if(select){select.value=draft.lead;select.disabled=!allowed()||!!RelayUpload.status()||working}
 }
 function checkDraft(){
  const at=$('rawItems');if(!at)return false;
  const keys=draft.relayIds,wait=!!RelayUpload.status()&&attachTo===draft;
  const missing=draft.agents.filter(a=>!state.agents[a]?.relay);
  let error=total()>6?tRelayUi('两类材料合计最多 6 份。'):keys.some(id=>!get(id))?tRelayUi('有原件已移除，请先从草稿中取消。'):wait?tRelayUi('请等待上传完成，或取消上传。'):draft.useRelay&&missing.length?missing.map(a=>names[a]).join(tRelayUi('、'))+tRelayUi(' 的原件连接尚未就绪。'):'';
  $('collectRaw').checked=draft.useRelay;
  const explanation=keys.length?tRelayUi('将向所选成员提供 ')+keys.length+tRelayUi(' 份原件，请先核对敏感内容。'):tRelayUi('可在任务要求中指定回传的文件名和格式。');
  at.innerHTML=`<div class="row wrap">${keys.map(id=>`<span class="chip ws-chip"><button data-do="ws-info" data-id="${id}">${esc(get(id)?.name||tRelayUi('原件已移除'))}</button>${tiny('ws-unpick',tRelayUi('移出本轮'),'x',id)}</span>`).join('')}</div>`+(draft.useRelay?tRelayUi`<small>${explanation}回传至 ${names[draft.lead]} 工作区。</small>`:'');
  if(error)$('sendDetail').textContent=error;
  if(keys.length)document.querySelector('[data-do=launch]').innerHTML=icon('send')+tRelayUi('发送原件并派发');
  return error
 }
 const row=(f,mode='')=>tRelayUi`<div class="ws-item"><div class="ws-kind">${esc(f.name.split('.').pop().substring(0,5).toUpperCase())}</div><div class="grow"><button class="ws-file" title="${esc(f.name)}" data-do="ws-info" data-id="${f.id}">${esc(f.name)}</button><small>${owner(f)} · ${bytes(f.size)} · ${names[f.lead]} 工作区 · ${clock(f.createdAt)}</small></div><div class="row">
 ${allowed()?(mode==='pick'?btn('ws-pick',canUse(f)?tRelayUi('选择'):tRelayUi('已选择'),canUse(f)?'plus':'check',f.id,canUse(f)?'flat':'selected'):btn('ws-reuse',tRelayUi('加入草稿'),'plus',f.id,'quiet')):''}
 <a class="icon" title="下载原件" aria-label="下载 ${esc(f.name)}" href="${basePath}relay/${f.lead}/${f.id}" download="${esc(f.name)}">${icon('down')}</a>
 ${mode==='all'?tiny('ws-info',tRelayUi('原件详情与路径'),'doc',f.id):''}</div></div>`;
 function receipt(t){
  const input=(t.relayIds||[]).map(get);
  const files=state.relay.items.filter(f=>f.taskId===t.id&&t.jobs.some(j=>j.runId===f.runId));
  const lead=t.lead||'codex';
  return tRelayUi`<div class="ws-brief">主 Agent · ${names[lead]}<span>${t.persona?tRelayUi('按人设说话'):tRelayUi('常规口吻')}</span>${Array.isArray(t.relayIds)?tRelayUi('<a href="#relay">工作区互传</a>'):''}</div>`+
   (Array.isArray(t.relayIds)?tRelayUi`<section class="surface ws-receipt">${input.length?tRelayUi('<b>本轮提供的原件</b>'):''}${input.map(f=>f?row(f):tRelayUi('<p>原件已移除</p>')).join('')}<b>成员交件 · ${files.length}</b>${files.map(f=>row(f)).join('')||`<small>${live(t.status)?tRelayUi('等待成员交回原件'):tRelayUi('本轮未收到原件，文字答复见下方。')}</small>`}</section>`:'')
 }
 function fileList(){
  const list=state.relay.items.filter(f=>[f.name,names[f.lead],names[f.owner]].join(' ').toLowerCase().includes(searchText.toLowerCase()));
  $('relayRows').innerHTML=list.map(f=>row(f,'all')).join('')||empty(searchText?tRelayUi('没有匹配的原件'):tRelayUi('还没有原件'),tRelayUi('上传文件或在新任务中勾选「收取原件」。'))
 }
 function workspace(same){
  if(!same||!$('relayRows')){
   searchText='';
   $('page').innerHTML=title(tRelayUi('工作区互传'),tRelayUi('上传原件，收取成果，再把选中的文件交给下一位成员。'),allowed()?btn('ws-upload',tRelayUi('上传原件'),'up','library','primary'):'')+
    tRelayUi`<div class="surface ws-root"><div class="row wrap">${leadPick()}<span class="grow"></span>${btn('ws-root',tRelayUi('复制目录'),'copy','','quiet')}</div><code id="wsPath"></code>
    <p>可直接拖入文件。单件上限 8 GiB，支持暂停。刷新后重选同一原件可续传。</p><details><summary>查看支持的格式和成员权限</summary><p>文件保存在本机当前项目下。派发后，仅向所选成员提供本轮指定原件。模型可能只读到文本片段或文件信息。可传输的大小与模型能读懂的内容是两回事。需要看图时，优先使用普通图片附件。</p><p>${esc(state.relay.extensions.join(' · '))}</p></details></div><div class="between"><h2>项目原件</h2><label class="search">${icon('search')}<input id="wsSearch" type="search" aria-label="检索工作区" placeholder="搜索文件或成员"></label></div><section class="surface" id="relayRows"></section>`
  }
  $('wsPath').textContent=root();fileList()
 }
 const moods={idle:tRelayUi('待机'),working:tRelayUi('工作'),done:tRelayUi('庆祝'),offline:tRelayUi('休息')};
 const fishLinks=tRelayUi`<p>角色原型「溟月」来自上善无形。白米饭版参考 ZipZipPipe 的女仆三视图，按协作中心的桌宠比例和配色重绘。</p>
 <a target="_blank" rel="noreferrer" href="https://space.bilibili.com/4456176">上善无形 · 角色原型 ↗</a>　<a href="https://www.bilibili.com/opus/1238267551429951496" target="_blank" rel="noreferrer">ZipZipPipe · 三视图 ↗</a>　<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0 ↗</a>`;
 function fishControls(){
  const pinned=DeskPets.whaleEnabled;
  return tRelayUi`<div class="whale-tools">
   <div class="whale-gallery">${btn('ws-portrait',tRelayUi('查看原画'),'','','quiet')}${btn('ws-study',tRelayUi('放大看拆件'),'','','quiet')}</div>
   <div class="whale-actions">
    <button type="button" class="whale-eat" data-do="ws-eat" title="回到待机，举碗吃饭">开饭</button>
    <button id="whalePin" type="button" class="primary" data-do="ws-pin" aria-pressed="${pinned}">${pinned?tRelayUi('移出桌宠'):tRelayUi('加入桌宠')}</button>
   </div>
   <small>桌宠仅在本机显示，不接收任务。</small>
  </div>`
 }
 function fishPortrait(){
  const src=Whale.portraitSrc;
  showDialog(tRelayUi('大肥鱼 · 白米饭版'),tRelayUi`<div class="whale-sheet"><img alt="大肥鱼捧着白米饭" src="${src}"><a class="button" href="${src}" download="大肥鱼_白米饭.png">保存透明 PNG</a></div><div class="expl">${fishLinks}</div>`)
 }
 function inspirations(v){
  const clips=v.clips||[[v.source,tRelayUi('B 站同人参考'),0]];
  return clips.map(([bv,name,t])=>{
   const time=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
   return `<a href="https://www.bilibili.com/video/${esc(bv)}/${t?'?t='+Number(t):''}" target="_blank" rel="noreferrer">${esc(name)}${t?' · '+time:''} ↗</a>`
  }).join('　')
 }
 function personas(same){
  const key=JSON.stringify([state.presets,state.project.archived]);
  if(same&&key===lastStyle&&$('styleInfo'))return;
  lastStyle=key;
  $('page').innerHTML=title(tRelayUi('角色与人设'),tRelayUi('本项目的口吻偏好只影响之后派发的对话。代码、文件内容和指定格式照常交付。'),toggle())+
   tRelayUi`<div class="ws-brief"><b id="styleInfo"></b><span>点小人换台词 · Codex 与 Gemini 共同调研 B 站二创</span></div><div class="ws-roles">${Object.entries(state.presets).map(([a,v])=>{
    const fish=a==='deepseek';
    return tRelayUi`<article class="surface ws-role ${a}">
     <div class="ws-profile"><div class="row">${person(a)}<h2>${v.name}</h2><small>${fish?tRelayUi('仅预览'):v.nickname}</small></div>
     <h3>${esc(v.title)}</h3><p>${esc(v.traits)}</p><small>${esc(v.voice)}</small></div>
     ${fish?'<div id="whaleStage">':''}<button type="button" class="buddy" data-do="ws-pet" data-id="${a}" data-mood="${currentMood}" aria-label="与 ${v.name} 互动"><span class="pet-art">${fish?Whale.draw('persona'):PetArt.draw(a,'persona'+a)}</span></button>${fish?'</div>'+fishControls():''}
     <div class="ws-quote" id="wsLine-${a}" aria-live="polite">${esc(v.chat)}</div>${v.lore?`<p class="character-lore"><strong>Behind the joke</strong> ${esc(v.lore)}</p>`:''}<details><summary>示例与灵感来源</summary><p>${esc(v.sample)}</p><p>${esc(v.avoid)}</p><p>台词为原创，灵感来自以下 B 站二创片段。</p>${inspirations(v)}${fish?fishLinks:''}</details></article>`
    }).join('')}</div><div class="ws-moods surface"><b>动作预览</b>${Object.entries(moods).map(([k,t])=>btn('ws-mood',t,'',k,k===currentMood?'selected':'quiet')).join('')}<small>点小人换表情，不会调用模型。</small></div>`
 }
 function render(k,same){if(k==='relay')workspace(same);else personas(same)}
 function pick(){
  showDialog(tRelayUi('工作区原件'),tRelayUi`<div class="row wrap"><span class="grow">${total()} / 6 份材料 · ${names[draft.lead]} 工作区</span>${btn('ws-upload',tRelayUi('上传并选中'),'up','compose','primary')}</div><p class="expl">仅选中的原件会随任务发出。可以从其他成员的交件继续。</p>${state.relay.items.map(f=>row(f,'pick')).join('')||tRelayUi('<p>这里还没有文件。</p>')}<div class="row end">${btn('close',tRelayUi('完成'),'check','','flat')}</div>`)
 }
 const toDraft=f=>{
  if(canUse(f)){
   if(total()>=6)throw Error(tRelayUi('单次任务最多 6 份材料。'));
   draft.relayIds.push(f.id)
  }
  draft.useRelay=true;syncDraft()
 };
 function progress(){
  const bar=$('transferBar'),j=RelayUpload.status();bar.hidden=!j;
  if(j){
   bar.innerHTML=`<div class="grow"><b>${esc(j.name)}</b><small>${esc(j.phase)} · ${bytes(j.loaded)} / ${bytes(j.total)}</small><progress max="${j.total}" value="${j.loaded}"></progress></div>${btn(j.paused?'ws-resume':'ws-pause',j.paused?tRelayUi('继续'):tRelayUi('暂停'))}${tiny('ws-cancel',tRelayUi('取消上传'),'x')}`
  }else{attachTo=null;void sync()}
  if(state){update();if($('counter'))syncDraft()}
 }
 async function upload(files,into){
  if(!allowed()||!connected)throw Error(tRelayUi('工作区不可写。'));
  if(RelayUpload.status())throw Error(tRelayUi('请先完成或取消当前上传。'));
  if(into&&total()+files.length>6)throw Error(tRelayUi('单次任务最多 6 份材料。'));
  attachTo=into?draft:null;
  const saved=draft;
  await RelayUpload.start(files,draft.lead,async f=>{
   if(!get(f.id))state.relay.items.unshift(f);
   if(into&&saved===draft&&total()<6)toDraft(f);
   await sync()
  })
 }
 async function act(cmd,id){
  const f=get(id);
  switch(cmd){
   case 'ws-voice':{
    const {enabled}=await api('relay',{action:'persona',enabled:!state.relay.persona});
    state.relay.persona=enabled;update();await sync();toast(enabled?tRelayUi('本项目已开启人设口吻'):tRelayUi('本项目已切回常规口吻'));return
   }
   case 'ws-portrait':return fishPortrait();
   case 'ws-eat':{
    if(currentMood!=='idle')await act('ws-mood','idle');
    $('wsLine-deepseek').textContent=DeskPets.reply('deepseek','meal');
    return Whale.eat($('whaleStage').querySelector('.buddy'))
   }
   case 'ws-study':return DeskPets.inspectWhale();
   case 'ws-pin':{
    DeskPets.setWhale(!DeskPets.whaleEnabled);
    const pin=$('whalePin');
    pin.textContent=DeskPets.whaleEnabled?tRelayUi('移出桌宠'):tRelayUi('加入桌宠');
    pin.setAttribute('aria-pressed',String(DeskPets.whaleEnabled));
    if(DeskPets.whaleEnabled)pin.scrollIntoView({block:'nearest'});
    return
   }
   case 'ws-pet':{
    const pet=document.querySelector('.ws-role .buddy[data-id="'+id+'"]');
    $('wsLine-'+id).textContent=DeskPets.reply(id,PetArt.respond(pet));
    return
   }
   case 'ws-mood':currentMood=id;q('.ws-role .buddy').forEach(el=>{if(el.dataset.id==='deepseek')Whale.stopMeal(el);PetArt.cancel(el);el.dataset.mood=id});
    q('[data-do=ws-mood]').forEach(el=>el.classList.toggle('selected',el.dataset.id===id));return;
   case 'ws-choose':return pick();
   case 'ws-upload':$('rawUpload').dataset.into=id==='compose'?'1':'0';$('rawUpload').accept=state.relay.extensions.map(e=>'.'+e).join(',');$('rawUpload').click();return;
   case 'ws-pause':return RelayUpload.pause();
   case 'ws-resume':return RelayUpload.resume();
   case 'ws-cancel':return RelayUpload.cancel();
   case 'ws-unpick':draft.relayIds=draft.relayIds.filter(k=>k!==id);syncDraft();return;
   case 'ws-root':await navigator.clipboard.writeText(root());return toast(tRelayUi('已复制主 Agent 的工作区路径'));
  }
  if(!f)throw Error(tRelayUi('请重新选择原件。'));
  switch(cmd){
   case 'ws-info':showDialog(tRelayUi('原件详情'),tRelayUi`<h3>${esc(f.name)}</h3><p>${owner(f)} · ${bytes(f.size)} · ${names[f.lead]} 工作区</p><div class="ws-detail"><b>本机路径</b><code>${esc(putPath(f))}</code><b>SHA-256</b><code>${f.sha256}</code></div><div class="row wrap">${f.taskId?btn('source',tRelayUi('来源任务'),'doc',f.taskId):''}${btn('ws-copy',tRelayUi('复制路径'),'copy',id)}${allowed()?btn('ws-remove',tRelayUi('移除'),'',''+id,'danger'):''}</div>`);return;
   case 'ws-pick':if(canUse(f))toDraft(f);else draft.relayIds=draft.relayIds.filter(k=>k!==id);syncDraft();pick();return;
   case 'ws-copy':await navigator.clipboard.writeText(putPath(f));return toast(tRelayUi('已复制原件路径'));
   case 'ws-reuse':toDraft(f);$('modal').close();go('new');toast(tRelayUi('原件已加入草稿，请选择收件成员'));return;
   case 'ws-remove':return confirmBox(tRelayUi('从工作区移除'),tRelayUi('将隐藏「')+f.name+tRelayUi('」。旧任务的文字回复保留，此原件将不能再从面板选取。'),tRelayUi('移除'),async()=>{
     await api('relay',{action:'remove',lead:f.lead,id});draft.relayIds=draft.relayIds.filter(k=>k!==id);await sync()
    })
  }
 }
 document.addEventListener('relay-progress',progress);
 document.addEventListener('input',({target:el})=>{if(el.id==='wsSearch'){searchText=el.value;fileList()}});
 document.addEventListener('change',({target:el})=>{
  if(el.id==='leadPick'&&state.project.members.includes(el.value)){
   draft.lead=el.value;update();if($('wsPath'))$('wsPath').textContent=root();syncDraft()
  }
  if(el.id==='collectRaw'){
   if(!el.checked&&draft.relayIds.length){el.checked=true;toast(tRelayUi('先移除本轮的原件即可关闭收取。'));return}
   draft.useRelay=el.checked;syncDraft()
  }
  if(el.id==='rawUpload'){
   const list=Array.from(el.files);el.value='';
   if(list.length){$('modal').close();upload(list,el.dataset.into==='1').catch(alertError)}
  }
 });
 window.RelayUI={act,checkDraft,receipt,render,update,options,upload}
})();
