(function(){
 'use strict';
const tHarnessUi=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

 const active=()=>draft.toolMode==='image';
 const ready=a=>state.project.members.includes(a)&&!!(state.agents[a]?.online&&state.agents[a].nativeImage&&state.agents[a].vision&&state.agents[a].relay);
 function header(){
  const b=$('globalRules');
  b.disabled=!connected;
  b.title=state?.rulesEnabled?tHarnessUi('全局工具规则已开启，适用于所有项目'):tHarnessUi('全局工具规则已关闭');
  b.classList.toggle('activeRules',!!state?.rulesEnabled)
 }
 const roster=(a,info)=>`<li class="${a}">${person(a)}<div class="grow"><b>${names[a]}</b> <small>${esc(info.harness)}</small>
  <p>${esc(info.tool)}${info.tool&&info.reason?' · ':''}${esc(globalThis.HubLocale?.status(info.reason)??info.reason)}</p></div>
  <span class="badge ${info.nativeImage?'done':''}">${info.nativeImage?tHarnessUi('支持生图'):tHarnessUi('生图未就绪')}</span></li>`;
 async function open(){
  const rules=await api('rules');
  if($('modal').open)return;
  showDialog(tHarnessUi('全局工具规则'),tHarnessUi`<section class="harness">
   <div class="harness-setting">
    <label for="ruleEnabled"><input id="ruleEnabled" type="checkbox" role="switch" ${rules.enabled?'checked':''}>优先使用原生工具</label>
    <p>对所有项目生效。开启后优先使用成员所在客户端提供的工具。关闭后停用补充规则和原生生图派单。</p>
   </div>
   <h3>成员与工具</h3>
   <ul>${ids.map(a=>roster(a,rules.agents[a]||{})).join('')}</ul>
   <p>勾选「原生生图」后，工具不可用时须说明原因，禁止用 SVG、代码绘图或旧图转格式代替。连接状态仅反映接入情况，实际工具以任务回执为准。</p>
   <div class="between"><label for="ruleCustom">补充规则</label><small id="ruleCount">${rules.custom.length} / 500</small></div>
   <textarea id="ruleCustom" maxlength="500" rows="3" placeholder="例如，交件时注明使用的工具和未完成的步骤。">${esc(rules.custom)}</textarea>
   <p>会发给各项目中接收任务的成员。请勿填写私人信息或密钥。补充规则无法扩大工具和文件权限。</p>
  </section><div class="row end">${btn('close',tHarnessUi('取消'))}${btn('saveRules',tHarnessUi('保存全局规则'),'check','','primary')}</div>`);
  const box=$('ruleCustom');
  box.addEventListener('input',()=>{$('ruleCount').textContent=box.value.length+' / 500'})
 }
 async function save(){
  const form=$('ruleCustom'),saveButton=document.querySelector('[data-do=saveRules]');
  if(!form||saveButton.disabled)return;
  const enabled=$('ruleEnabled').checked,custom=form.value;
  saveButton.disabled=true;
  try{
   await api('rules',{enabled,custom});
   if(form===$('ruleCustom'))$('modal').close();
   await sync();
   toast(enabled?tHarnessUi('已为所有项目开启全局规则'):tHarnessUi('已为所有项目关闭全局规则'))
  }finally{saveButton.disabled=false}
 }
 function option(){
  return tHarnessUi`<label class="image-mode"><input id="nativeImage" type="checkbox" aria-describedby="imageHint" ${active()?'checked':''}>原生生图</label>`
 }
 function choose(on){
  if(on){
   draft.toolMode='image';
   draft.relayBeforeImage=draft.useRelay;
   draft.useRelay=true;
   // Only narrow the recipient list. Never add a recipient to an existing brief.
   if(state.rulesEnabled&&state.project.members.some(ready))draft.agents=draft.agents.filter(ready)
  }else{
   delete draft.toolMode;
   draft.useRelay=!!(draft.relayBeforeImage||draft.relayIds.length);
   delete draft.relayBeforeImage
  }
  syncDraft()
 }
 function issue(){
  if(!active())return '';
  if(!state.rulesEnabled)return tHarnessUi('全局工具规则已关闭。请在「全局规则」中开启后再派发。');
  if(!state.project.members.some(ready))return tHarnessUi('项目中没有可用的生图连接。请在「全局规则」中查看成员能力。');
  if(!draft.agents.length)return tHarnessUi('请选择支持原生生图的成员。');
  const invalid=draft.agents.filter(a=>!ready(a));
  if(invalid.length)return invalid.map(a=>names[a]).join(tHarnessUi('、'))+tHarnessUi(' 生图连接尚未就绪，请取消选择或等待重新连接。');
  return ''
 }
 function check(){
  const on=active(),hint=$('imageHint'),issueText=issue();
  $('nativeImage').checked=on;
  $('nativeImage').disabled=working;
  $('collectRaw').disabled=on;
  for(const a of ids){
   const allowed=ready(a),selected=draft.agents.includes(a);
   $('card-'+a).querySelector('button').disabled=on&&!allowed&&!selected;
   if(on)$('status-'+a).textContent=allowed?tHarnessUi('原生生图可用'):state.agents[a]?.online?tHarnessUi('生图未就绪'):tHarnessUi('等待连接')
  }
  const suggest=!on&&state.rulesEnabled&&/(nano\s*banana|生图|生成.{0,7}(插画|图片|原画|头像|海报|张图)|画一[幅张版]|重画|重绘)/i.test(draft.topic||'');
  hint.hidden=!(on||suggest);
  hint.classList.toggle('warning',!!issueText);
  const target=draft.agents.map(a=>names[a]).join(tHarnessUi('、'));
  hint.textContent=on?issueText||tHarnessUi`请求 ${target} 使用${target==='Gemini'?' Nano Banana':tHarnessUi('原生工具')} 生成一张图，自动收取原件。可能消耗生图额度。`:suggest?tHarnessUi('需要新图片时请勾选「原生生图」。普通任务只提供分析或文字方案，不会调用生图工具。'):'';
  if(on){
   $('sendHint').textContent=issueText?tHarnessUi('暂不能派发生图任务'):tHarnessUi('原生生图 · ')+target;
   if(!draft.fileIds.length&&!draft.relayIds.length)$('sendDetail').textContent=tHarnessUi('原图交回主 Agent 工作区。任务详情会显示工具回执。');
   document.querySelector('[data-do=launch]').innerHTML=icon('send')+((draft.relayIds.length||draft.fileIds.length)?tHarnessUi('发送材料并生图'):tHarnessUi('派发生图'))
  }
  return issueText
 }
 function label(j,image){
  if(j.agent==='codex'&&(j.toolCounts||j.pageReads)){
   const labels=globalThis.HubLocale?.en?['Calculation','Text lookup','File pages']:['计算','原文定位','原件分页'];
   const totals=['hub_calculate','hub_find','hub_read_page'].map((k,i)=>Number.isSafeInteger(j.toolCounts?.[k])&&j.toolCounts[k]>0?labels[i]+' × '+j.toolCounts[k]:'').filter(Boolean);
   const en=globalThis.HubLocale?.en;
   const info=totals.length?[(en?'Verified calls':'已核验调用')+' · '+totals.join(' · ')]:[];
   for(const {index,size,through} of j.pageReads||[]){
    const status=through===size?(en?'all pages returned':'分页已取全'):through?(en?'partial':'分页未取全'):(en?'preview only':'仅首尾预览');
    info.push((en?'File ':'原件 ')+'#'+index+' · '+status+' · '+through+'/'+size+(en?' bytes from start':' 字节（从头计）'))
   }
   if(info.length)return info.join(' · ')
  }
  const r=j.toolReceipt;
  if(!r)return !image?'':live(j.status)?tHarnessUi('已要求原生生图 · 等待工具回执'):tHarnessUi('原生生图 · 未收到工具回执');
  const states={verified:tHarnessUi('原图已核验'),reported:tHarnessUi('成员自报'),unavailable:tHarnessUi('工具不可用'),missing:tHarnessUi('缺少回执')};
  const source=['verified','reported'].includes(r.status)?tHarnessUi('工具名（自报）'):tHarnessUi('请求工具');
  return [image?tHarnessUi('原生生图'):tHarnessUi('工具回执'),states[r.status]||tHarnessUi('未核实'),r.name&&source+' '+r.name,globalThis.HubLocale?.status(r.detail)??r.detail].filter(Boolean).join(' · ')
 }
 function receipt(j,t){
  const text=label(j,t.toolMode==='image');
  return text?`<div class="tool-receipt ${j.toolReceipt?.status==='verified'?'verified':''}">${icon('tune')}<span>${esc(text)}</span></div>`:''
 }
 function art(t){
  if(t.toolMode!=='image')return '';
  const job=t.jobs.find(j=>j.toolReceipt?.status==='verified'&&j.status==='done');
  if(!job)return '';
  const pic=state.relay.items.find(f=>f.taskId===t.id&&f.runId===job.runId&&f.owner===job.agent&&f.lead===t.lead&&/\.(png|jpe?g|webp)$/i.test(f.name));
  if(!pic)return tHarnessUi('<p class="muted">工作区原件已移除，保留此前核验记录。</p>');
  const originals=state.files.filter(f=>f.kind==='image');
  const active=location.hash.startsWith('#'+t.id+'/compare/')?originals.find(f=>location.hash==='#'+t.id+'/compare/'+f.id):null;
  const list=originals.map(f=>`<option value="${f.id}" ${f===active?'selected':''}>${esc(f.name)} · ${f.width}×${f.height}</option>`).join('');
  return tHarnessUi`<section class="surface paired-art"><div class="row wrap"><h2>${active?tHarnessUi('原图对照'):tHarnessUi('生成原图')}</h2><div class="grow"></div>
   ${list?tHarnessUi`<label>本地对照 <select id="artCompare" aria-label="选择对照图"><option value="">只看生成图</option>${list}</select></label>`:''}</div>
   <div class="paired-images">${active?tHarnessUi`<figure><img alt="对照图" src="${basePath}files/${active.id}/view"><figcaption>${esc(active.name)}</figcaption></figure>`:''}
   <figure><img alt="${names[job.agent]} 生成原图" src="${basePath}relay/${pic.lead}/${pic.id}"><figcaption>${names[job.agent]} · ${esc(pic.name.split('.').pop().toUpperCase())}　<a download="${esc(pic.name)}" href="${basePath}relay/${pic.lead}/${pic.id}">下载原图</a></figcaption></figure></div></section>`
 }
 let observer,scheduled=false;
 function checkOverlap(){
  if(scheduled)return;
  scheduled=true;
  requestAnimationFrame(()=>{
   scheduled=false;
   const dock=$('pet-dock'),art=document.querySelector('.paired-art');
   if(!dock)return;
   const b=art?.getBoundingClientRect(),d=dock.getBoundingClientRect();
   dock.classList.toggle('avoid-art',!!b&&b.top<d.bottom+6&&b.bottom>d.top-6&&b.left<d.right+20&&b.right>d.left-24)
  })
 }
 function arrange(){
  const art=document.querySelector('.paired-art'),dock=$('pet-dock');
  observer?.disconnect();
  window.removeEventListener('scroll',checkOverlap);
  window.removeEventListener('resize',checkOverlap);
  if(!art||!dock){dock?.classList.remove('avoid-art');return}
  observer??=new ResizeObserver(checkOverlap);
  observer.observe(dock);observer.observe(art);
  window.addEventListener('scroll',checkOverlap,{passive:true});
  window.addEventListener('resize',checkOverlap);
  checkOverlap()
 }
 window.HarnessUI={arrange,art,header,open,save,option,choose,issue,check,receipt,label}
})();
