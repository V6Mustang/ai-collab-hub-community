'use strict';
const tStudio=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

const requestedSpace=new URLSearchParams(location.search).get('project')||'home';
const project=/^(home|p-[0-9a-f]{16})$/.test(requestedSpace)?requestedSpace:'home';
const basePath='/api/p/'+project+'/';
let chosen='',session=null,originTask=null,records=null,studioLock=false;
const routeTo=p=>'/?project='+encodeURIComponent(p)+(globalThis.HubLocale?.en?'&lang=en':'&lang=zh');
const inReview=r=>r&&['running','paused','error'].includes(r.status);
const stages={review:tStudio('交叉评审'),revise:tStudio('各自修订'),summary:tStudio('综合结论'),followup:tStudio('指定修改')};
const stepName=(stage,n)=>['review','revise'].includes(stage)?tStudio`第 ${n} 轮${stages[stage]}`:stages[stage]||tStudio('独立提案');
async function loadStudio(s,k){
 s.allTasks=s.tasks;
 const reviews=new Map(s.reviews.map(r=>[r.id,r]));
 s.tasks=s.tasks.filter(t=>!t.review).map(t=>{
  const r=reviews.get(t.id);
  return r?{...t,status:t.archived?t.status:r.status,reviewSession:r}:t
 });
 let r=null,o=null,result=null,rec=null;
 if(isTask(k)&&s.allTasks.some(t=>t.id===k)){
  const item=s.allTasks.find(t=>t.id===k);
  const group=item.review?.rootId||k;
  r=reviews.get(group);
  const viewing=chosen||(item.review?k:r?.currentId||k);
  o=await api('tasks/'+group);
  result=viewing===group?o:await api('tasks/'+viewing)
 }
 if(k==='memory'||k==='versions')rec=await api('project');
 if(page()===k){session=r;originTask=o;records=rec}
 return result
}
function studioNav(){
 const meta=state.project;
 draft.agents=draft.agents.filter(a=>meta.members.includes(a));
 navLabel('headProject',meta.name);
 const current=$('projectSwitch');
 if(current.querySelector('b')?.textContent!==meta.name)current.innerHTML=icon('folder')+`<b>${esc(meta.name)}</b>`+icon('tiny');
 navLabel('nDec',meta.decisionCount||'');navLabel('nVer',meta.versionCount||'');
 document.body.classList.toggle('readOnly',meta.archived);
 if(!document.body.querySelector('#projectNote'))$('page').insertAdjacentHTML('beforebegin','<div id="projectNote" hidden></div>');
 $('projectNote').hidden=!meta.archived;
 if(meta.archived)$('projectNote').innerHTML=tStudio('归档项目 · 只读')+btn('restoreSpace',tStudio('恢复项目'),'retry','','quiet');
}
function memoryRibbon(){
 const meta=state.project;
 return `<div class="memoryBar row wrap">${icon('doc')}<b>${esc(meta.name)}</b><span class="muted">${state.memory?tStudio('已附带项目记忆 · ')+meta.decisionCount+tStudio(' 项决策'):tStudio('本项目还没有记忆')}</span><div class="grow"></div>${state.memory?btn('seeMemory',tStudio('预览上下文'),'expand','','quiet'):tStudio('<a class="memoryLink" href="#memory">添加项目记忆</a>')}${btn('models',tStudio('成员与模型'),'team','','quiet')}</div>`
}
function archivedView(){return title(tStudio('项目已归档'),tStudio('恢复后可以继续派发，已有任务仍可查看。'),btn('restoreSpace',tStudio('恢复项目'),'retry','','primary'))}
function viewDrawing(f){
 return CanvasBoard.open({file:f,api,src:basePath+'files/'+f.id+'/view',readOnly:state.project.archived,onUse:()=>{CanvasBoard.close();act('reuse',f.id).catch(alertError)}})
}
const groupJob=()=>originTask||task;
const stageTitle=t=>t.review?stepName(t.review.stage,t.review.round):session?tStudio('独立提案'):tStudio('成员答复');
function reviewCta(){
 if(session||task.archived||state.project.archived||task.jobs.length<2||task.status!=='done')return '';
 return btn('openReview',tStudio('交叉评审'),'team','','primary')
}
function reviewPanel(){
 const r=session;if(!r)return '';
 const all=[{id:r.id,stage:'first'},...r.steps],now=r.currentId||r.id;
 const total=2*r.rounds+2;
 const rail=all.map((step,i)=>{
  const t=state.allTasks.find(x=>x.id===step.id),status=t?.status;
  return `<button data-do="pickStep" data-id="${step.id}" class="phaseTab ${step.id===task.id?'active':''}"><span class="index ${status}">${status==='done'?icon('check'):i+1}</span>${esc(stepName(step.stage,step.round))}</button>`
 });
 const plan=[tStudio('独立提案'),...Array.from({length:r.rounds},(_,i)=>[stepName('review',i+1),stepName('revise',i+1)]).flat(),tStudio('综合结论')];
 for(let i=rail.length;i<total;i++)rail.push(`<span class="phaseTab future"><span class="index">${i+1}</span>${plan[i]}</span>`);
 const active=state.allTasks.find(t=>t.id===now);
 const canNote=!['summary','followup'].includes(r.stage);
 const status=r.status==='paused'?tStudio('等待确认'):r.status==='error'?tStudio('需要处理'):r.status==='running'?tStudio('正在')+stepName(r.stage,r.round):r.status==='done'?tStudio('评审完成'):tStudio('已停止');
 let controls='';
 if(inReview(r)){
  if(canNote)controls+=btn('intervene',tStudio('插话'),'plus');
  if(r.status==='running')controls+=btn('pauseReview',tStudio('暂停'),'pause');
  if(r.status==='paused'||r.status==='error'&&!active?.jobs.some(j=>['stopped','interrupted','error'].includes(j.status)))controls+=btn('resumeReview',tStudio('继续'),'play','','primary');
  if(r.status==='error')controls+=active?.jobs.filter(j=>['error','interrupted','stopped'].includes(j.status)).map(j=>btn('retryReview',tStudio('重试 ')+names[j.agent],'retry',j.agent)).join('')||'';
  controls+=btn('stopReview',tStudio('停止'),'stop','','danger')
 }else if(r.status==='done'&&!state.project.archived&&!originTask.archived)controls+=btn('amend',tStudio('指定成员修改'),'team');
 if(chosen&&chosen!==now)controls+=btn('pickStep',tStudio('回到最新'),'arrow','latest','quiet');
 const pending=pendingQuestions(r),question=r.status==='done'&&r.decisions?.length;
 return tStudio`<section class="surface pathBox"><div class="row wrap phaseTop"><b>${icon('team')} 交叉评审</b><span class="muted">${r.auto?tStudio('自动推进'):tStudio('逐步确认')} · ${esc(status)}</span><div class="grow"></div>${controls}</div>
 <div class="phaseRail">${rail.join('<span class="sep">›</span>')}</div>
 ${r.error?`<p class="alertline">${esc(systemText(r.error))}</p>`:''}${r.pendingNote?tStudio`<p class="alertline">下一阶段补充　${esc(r.pendingNote)}</p>`:''}
 ${question?pending.length?tStudio`<div class="askLine"><span><b>待决定 · ${pending.length} 项</b>　${esc(pending.map(([,text])=>text).join('　'))}</span>${state.project.archived?'':btn('answerReview',tStudio('记录决策'),'check','','primary')}</div>`:tStudio('<div class="answeredLine">本轮问题均已记录决策　<a href="#memory">查看项目记忆</a></div>'):''}</section>`
}
const fields=(body,command,label)=>`<div class="formStack">${body}</div><div class="row end">${btn('close',tStudio('取消'))}${btn(command,label,'','','primary')}</div>`;
const inputField=(label,id,value='',max=60,placeholder='')=>`<label>${esc(label)}<input class="editField" type="text" id="${id}" value="${esc(value)}" maxlength="${max}" placeholder="${esc(placeholder)}"></label>`;
const area=(label,id,value='',max=500,rows=4)=>`<label>${esc(label)}<textarea id="${id}" rows="${rows}" class="editField" maxlength="${max}">${esc(value)}</textarea></label>`;
const selectField=(label,id,items,cur)=>`<label>${esc(label)}<select class="editField" id="${id}">${items.map(([v,t])=>`<option value="${esc(v)}" ${v===cur?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const whoField=(group,label=tStudio('汇总成员'))=>selectField(label,'who',group.map(a=>[a,names[a]]),group[0]);
function startDialog(){
 const root=groupJob(),team=root.jobs.map(j=>j.agent);
 const cost=n=>tStudio`${n} 轮 · 另调用 ${2*team.length*n+1} 次`;
 showDialog(tStudio('开始交叉评审'),fields(tStudio`<p class="expl">每位成员先评审其他方案，再结合意见修订自己的提案。最后由一位成员整理共识、分歧和待决问题。</p>
 ${selectField(tStudio('评审轮数'),'rounds',[['1',cost(1)],['2',cost(2)]],'1')}
 ${selectField(tStudio('推进方式'),'auto',[['no',tStudio('每阶段完成后等我确认')],['yes',tStudio('自动完成所有阶段')]],'no')}
 ${whoField(team)}${area(tStudio('本轮重点（可选）'),'note','',600,3)}
 <p class="expl">将共享本任务各方答复、项目上下文与所选材料。${root.imageMode?tStudio('各阶段会再次发送原图。'):''}每次调用可能消耗模型额度。暂停只阻止后续派发。</p>`,'beginReview',root.imageMode?tStudio('同意重发原图并开始'):tStudio('开始评审')))
}
function openProjects(){
 showDialog(tStudio('切换项目'),`<div class="projectList">${state.projects.map(p=>tStudio`<a href="${routeTo(p.id)}#board" class="${project===p.id?'active':''}">${icon('folder')}<div class="grow"><b>${esc(p.name)}</b><small>${p.archived?tStudio('已归档 · '):''}${p.members.map(a=>names[a]).join(' · ')}　${p.versionCount} 份版本</small></div>${p.id===project?icon('check'):icon('tiny')}</a>`).join('')}</div>
 <div class="row wrap">${btn('manageSpace',tStudio('管理当前项目'),'folder')}<div class="grow"></div>${btn('newSpace',tStudio('新建项目'),'plus','','primary')}</div>`)
}
function modelDialog(){
 const meta=state.project;
 showDialog(tStudio('项目成员与模型'),fields(tStudio`<p class="expl">勾选本项目可用的成员。每次新建任务会优先选择已连接的成员。</p>
 <div class="memberRows">${ids.map(a=>{
  const access=state.agents[a],last=state.allTasks.find(t=>t.jobs.some(j=>j.agent===a&&j.status==='done'));
  return `<label>${person(a)}<div class="grow"><b>${names[a]}</b><small>${access.manualRelay?(globalThis.HubLocale?.en?'Manual relay · Members & sessions':'人工接力 · 成员与会话'):esc(a==='codex'?(state.models.model||tStudio('客户端默认模型')):(access.model||tStudio(access.online?'客户端默认模型':'等待专用连接')))+' · '+(access.online?tStudio('已连接'):esc(access.reason))}</small>${access.online&&access.fullContext?'<small>'+tStudio('支持完整原文')+(a==='codex'?' · '+tStudio('按需计算、查找、分页'):'')+'</small>':''}${last?tStudio`<a href="#${last.id}" data-do="source" data-id="${last.id}">查看最近回执</a>`:''}</div><input type="checkbox" data-member="${a}" ${meta.members.includes(a)?'checked':''}></label>`
 }).join('')}</div>
 ${inputField(tStudio('Codex 请求模型 ID'),'modelId',state.models.model,85,tStudio('留空使用已登录客户端的默认模型'))}
 ${selectField(tStudio('Codex 推理强度'),'effort',[['',globalThis.HubLocale?.en?'Client default':'跟随客户端'],['low',tStudio('低')],['medium',tStudio('中')],['high',tStudio('高')],['xhigh',tStudio('最高')]],state.models.effort)}
 <p class="expl">填写当前账号支持的模型 ID。Claude 和 Gemini 使用专用连接已绑定的型号。任务卡标明实际回执或模型自报，固定聊天保留各自上下文。</p>`,'saveModels',tStudio('保存设置')))
}
const linkNote=(cmd,id,text)=>btn(cmd,text,'',id,'quiet');
function projectPage(k){
 const r=records;if(!r)return '';
 if(k==='memory'){
  const past=r.memoryVersions.slice(1);
  return title(tStudio('项目记忆'),tStudio('已保存的背景和已确认的决策将用于本项目的新任务。'),btn('manageSpace',tStudio('项目设置'),'folder'))+
   tStudio`<section class="surface padBox"><div class="row wrap"><h2>背景与约束</h2><div class="grow"></div>${btn('history',tStudio('历史版本'),'clock')}${btn('editMemory',tStudio('编辑记忆'),'doc','','primary')}</div>
   <div class="longCopy">${esc(r.memory||tStudio('暂无项目背景。可记录目标、已知限制和不希望改变的内容。'))}</div>
   <div class="callout row wrap"><span>普通任务和评审附带完整记忆与决策</span><div class="grow"></div>${btn('seeMemory',tStudio('查看发送内容'),'expand','','quiet')}</div></section>
   <div class="composeTitle row"><h2>已确认的决策</h2><span class="count">${r.decisions.length}</span><div class="grow"></div>${btn('newDecision',tStudio('添加决策'),'plus')}</div>
   <section class="surface">${r.decisions.map(d=>`<div class="frow decision">${icon('check')}<div class="grow"><div>${esc(d.text)}</div><small>${clock(d.createdAt)}</small></div>${tiny('forget',tStudio('移除决策'),'remove',d.id)}</div>`).join('')||empty(tStudio('还没有决策'),tStudio('评审结束后，把你选定的处理方式记在这里。'),'check')}</section>`
 }
 const grouped=new Map();
 for(const v of r.versions){if(!grouped.has(v.title))grouped.set(v.title,[]);grouped.get(v.title).push(v)}
 return title(tStudio('成果版本'),tStudio('同名成果会依次存为新版本。回退时会保留之后的历史。'),btn('manualVersion',tStudio('新增版本'),'plus','','primary'))+
  ([...grouped.entries()].map(([name,list])=>`<section class="surface vGroup"><div class="row wrap"><h2>${esc(name)}</h2><div class="grow"></div>${list.length>1?btn('pickDiff',tStudio('比较版本'),'grid',list[0].id):''}${btn('manualVersion',tStudio('另存新稿'),'plus',list[0].id)}</div>
  ${list.map((v,i)=>tStudio`<div class="frow wrap"><span class="vnum">V${v.number}</span><div class="grow"><b>${v.restoredFrom?tStudio('回退生成'):esc(names[v.agent]||tStudio('手动保存'))}${i?'':tStudio(' · 最新')}</b><small>${clock(v.createdAt)}　·　${v.text.length} 字符</small></div>${v.taskId?linkNote('source',v.taskId,tStudio('来源任务')):''}${btn('readVersion',tStudio('查看'),'',v.id)}${i?btn('restoreVersion',tStudio('回退'),'retry',v.id):''}</div>`).join('')}</section>`).join('')||`<section class="surface">${empty(tStudio('还没有保存成果'),tStudio('在任务答复下点击「保存版本」，或在这里直接新增。'),'copy')}</section>`)
}
const pendingQuestions=r=>r.decisions.map((text,i)=>[String(i),text]).filter(([i])=>!state.answered?.[r.currentId]?.includes(Number(i)));
function decisionsDialog(review){
 const questions=review?pendingQuestions(review):[];
 if(review&&!questions.length)throw Error(tStudio('这轮没有待确认的问题。'));
 const pick=review?tStudio`<input id="questionStep" type="hidden" value="${esc(review.currentId)}">${selectField(tStudio('这次确认哪一项'),'questionIndex',questions,questions[0][0])}<p class="expl">只保存你写下的决定。请把事项和处理方式写完整，其余问题可稍后决定。</p>`:'';
 showDialog(tStudio('记录项目决策'),fields(pick+area(tStudio('你的决定（保存后会用于后续任务）'),'decision'),'saveDecision',tStudio('确认并记入项目')))
}
const getVersion=id=>records.versions.find(v=>v.id===id);
function versionDialog(id,agent){
 const saved=id&&getVersion(id),j=agent&&task.jobs.find(j=>j.agent===agent);
 const title=j?groupJob().title.slice(0,74)+' · '+j.agent:saved?.title||'';
 showDialog(tStudio('保存成果版本'),fields(`${inputField(tStudio('成果名称'),'vTitle',title,100,tStudio('同名会保留旧版本并追加一份新稿'))}
 ${j?`<input type="hidden" id="fromAgent" value="${agent}"><input type="hidden" id="fromTask" value="${task.id}"><pre>${esc(j.text)}</pre>`:area(tStudio('正文'),'vText','',96000,9)}`,'storeVersion',tStudio('保存版本')))
 if(!j&&saved)$('vText').value=saved.text;
}
async function exportReview(){
 const texts=[`# ${originTask.title}`,originTask.topic];
 for(const id of [session.id,...session.steps.map(s=>s.id)]){
  const t=await api('tasks/'+id);texts.push('## '+stageTitle(t));
  const step=session.steps.find(s=>s.id===id);if(step?.note)texts.push(tStudio('用户补充　')+step.note);
  for(const j of t.jobs)texts.push(`### ${names[j.agent]} · ${phase[j.status]}`,j.instruction||'',j.text||systemText(j.error||j.note),`${j.model||''} ${sourceNames[j.source]||''}`)
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+texts.join('\n\n')],{type:'text/markdown;charset=utf-8'}));a.download=tStudio('评审全过程-')+session.rootId+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)
}
const studioActions=new Set('projects newSpace createSpace manageSpace renameSpace restoreSpace archiveSpace models saveModels history restoreMemory editMemory saveMemory seeMemory newDecision saveDecision forget manualVersion version storeVersion readVersion restoreVersion pickDiff compare openReview beginReview pickStep pauseReview resumeReview intervene stopReview retryReview amend followupReview noteReview answerReview inputs'.split(' '));
const val=id=>$(id)?.value?.trim()||'';
async function postSpace(action,extras={}){
 const result=await api('project',{action,...extras});$('modal').close();await sync();return result
}
async function reviewCmd(action,extras={}){
 const id=groupJob().id;
 const r=await api('review',{action,id,nonce:crypto.randomUUID(),...extras});
 $('modal').close();chosen='';if(page()!==id)go(id);await sync();
 if(r.status==='error')toast(systemText(r.error)||tStudio('请核对评审状态'));
}
async function studioAct(cmd,id){
 if(studioLock)return;
 studioLock=true;
 try{return await doStudio(cmd,id)}finally{studioLock=false}
}
async function doStudio(cmd,id){
 const p=state.project;
 switch(cmd){
 case 'projects':return openProjects();
 case 'manageSpace':return showDialog(tStudio('管理项目'),p.archived?btn('restoreSpace',tStudio('恢复项目'),'box'):fields(`${inputField(tStudio('项目名称'),'spaceName',p.name)}
 <div class="row">${btn('models',tStudio('成员与模型'),'team')}${project!=='home'?btn('archiveSpace',tStudio('归档项目'),'box'):''}</div>`,'renameSpace',tStudio('保存名称')));
 case 'newSpace':return showDialog(tStudio('新建项目'),fields(tStudio`${inputField(tStudio('项目名称'),'spaceName','',60,tStudio('例如，秋季活动企划'))}<p class="expl">新项目拥有独立的任务、资料、记忆和版本。Antigravity 两条固定聊天共用，仍保留此前上下文。</p>`,'createSpace',tStudio('创建并进入')));
 case 'createSpace':{const x=await api('project',{action:'create',name:val('spaceName')});location.href=routeTo(x.id)+'#new';return}
 case 'renameSpace':await postSpace('rename',{name:val('spaceName')});return;
 case 'archiveSpace':return confirmBox(tStudio('归档项目'),tStudio('保留所有任务和成果，项目变为只读。'),tStudio('确认归档'),async()=>{await postSpace('archive');go('board')});
 case 'restoreSpace':await postSpace('restore');tab='';render();return;
 case 'models':return modelDialog();
 case 'saveModels':{
  const members=Array.from(q('[data-member]:checked')).map(x=>x.dataset.member);
  if(!members.length)throw Error(tStudio('至少保留一位成员。'));
  const model=val('modelId'),effort=val('effort');
  if(model!==state.models.model||effort!==state.models.effort)await api('project',{action:'model',model,effort});
  await postSpace('members',{members});
  draft.agents=members.filter(a=>state.agents[a].online);if(!draft.agents.length)draft.agents=members.slice(0,1);
  tab='';render();toast(tStudio('已更新项目成员与模型偏好'));return
 }
 case 'seeMemory':return showDialog(tStudio('将附带的项目上下文'),tStudio`<pre>${esc(state.memory||tStudio('当前没有项目记忆或已确认决策。'))}</pre><p class="expl">后续阶段会读取届时已保存的版本。选中的图片还会带上用户画布标注。</p>`);
 case 'editMemory':return showDialog(tStudio('编辑项目记忆'),fields(area(tStudio('目标、限制和背景 · 最多 4000 字'),'memoryText',records.memory,4000,9),'saveMemory',tStudio('保存记忆')));
 case 'saveMemory':await postSpace('memory',{text:val('memoryText')});return;
 case 'history':return showDialog(tStudio('记忆历史'),records.memoryVersions.map((v,i)=>`<section class="revBlock"><b>${clock(v.createdAt)} ${i?'':tStudio('· 当前')}</b><pre>${esc(v.text||tStudio('（空白）'))}</pre>${i?linkNote('restoreMemory',v.id,tStudio('恢复这版')):''}</section>`).join('')||tStudio('未保存过项目记忆。'));
 case 'restoreMemory':case 'restoreVersion':return confirmBox(tStudio('回退到所选版本'),tStudio('将追加一份内容相同的新版本并保留历史。'),tStudio('回退'),async()=>{await postSpace(cmd,{versionId:id});toast(tStudio('已追加恢复版本'))});
 case 'newDecision':return decisionsDialog();
 case 'answerReview':return decisionsDialog(session);
 case 'saveDecision':{
  const stepId=val('questionStep');
  await postSpace('decision',{text:val('decision'),...(stepId?{stepId,questionIndex:Number(val('questionIndex'))}:{})});
  toast(tStudio('已写入项目记忆'));return
 }
 case 'forget':return confirmBox(tStudio('移除决策'),tStudio('后续任务将不再附带这条决策。'),tStudio('确认移除'),()=>postSpace('removeDecision',{decisionId:id}));
}
return extraStudio(cmd,id)
}
async function extraStudio(cmd,id){
 switch(cmd){
 case 'manualVersion':return versionDialog(id);
 case 'version':return versionDialog('',id);
 case 'storeVersion':{
  const from=val('fromAgent');
  const field=$('vText'),text=field?.value||'';
  if(!from&&text.length>65536&&(text.length>96000||[...text].length>48000||new TextEncoder().encode(text).length>160000)){
   showDialogIssue(systemText('成果正文超过 65,536 个 UTF-16 码元时，最多可存 48,000 个码点和 160,000 个 UTF-8 字节。请缩短正文。'),field);return
  }
  await postSpace('saveVersion',{title:val('vTitle'),...(from?{taskId:val('fromTask'),agent:from}:{text})});
  toast(tStudio('已保存，可在「成果版本」查看与比较'));return
 }
 case 'readVersion':{
  const v=getVersion(id);
  return showDialog(`${v.title} · V${v.number}`,`<div class="reading">${rich(v.text)}</div><div class="row end">${btn('manualVersion',tStudio('另存新稿'),'plus',v.id)}${btn('restoreVersion',tStudio('回退'),'retry',v.id)}</div>`)
 }
 case 'pickDiff':{
  const v=getVersion(id),ops=records.versions.filter(x=>x.title===v.title).map(x=>[x.id,`V${x.number}　${clock(x.createdAt)}　${names[x.agent]||tStudio('手动')}`]);
  return showDialog(tStudio('选择比较版本'),fields(selectField(tStudio('原版本'),'left',ops,ops[1][0])+selectField(tStudio('对比版本'),'right',ops,id),'compare',tStudio('显示差异')))
 }
 case 'compare':{
  const leftId=val('left'),rightId=val('right');if(leftId===rightId)throw Error(tStudio('请选择两个不同版本。'));
  const diff=await api('project',{action:'compare',leftId,rightId});
  return showDialog(tStudio`版本对比 · V${diff.left.number} → V${diff.right.number}`,tStudio`<div class="row diffKey"><span class="add">＋ 新增</span><span class="remove">− 移除</span></div><div class="diff">${diff.lines.map(l=>`<div class="${l.type}">${l.type==='add'?'+ ':l.type==='remove'?'− ':'  '}${esc(l.text)}</div>`).join('')}</div><div class="row end">${btn('pickDiff',tStudio('重选版本'),'grid',diff.right.id)}</div>`)
 }
 case 'openReview':return startDialog();
 case 'beginReview':return reviewCmd('start',{rounds:Number(val('rounds')),auto:val('auto')==='yes',moderator:val('who'),note:val('note'),...(groupJob().imageMode?{imageMode:'original'}:{})});
 case 'pickStep':chosen=id==='latest'?'':id;await sync();return;
 case 'pauseReview':return reviewCmd('pause');
 case 'resumeReview':return reviewCmd('resume',{expectedId:session.currentId});
 case 'stopReview':return confirmBox(tStudio('停止整个评审'),tStudio('保留已完成的成果。已发请求仍可能使用额度，停止后不再继续后续阶段。'),tStudio('停止评审'),()=>reviewCmd('stop'));
 case 'retryReview':{
  const current=session.currentId,rootId=session.id;
  const t=await api('tasks/'+current),runId=t.jobs.find(j=>j.agent===id)?.runId;
  return confirmBox(tStudio('单独重试'),tStudio`仅重新调用 ${names[id]}，会再次发送原有任务材料，可能使用模型额度。`,tStudio('重试'),()=>{
   if(current!==session?.currentId||rootId!==session?.id)throw Error(tStudio('阶段已经变化，请重新核对。'));
   return reviewCmd('retry',{agent:id,runId})
  })
 }
 case 'intervene':return showDialog(tStudio('补充给下一阶段'),fields(tStudio`<p class="expl">不会中断已经发出的请求。${session.pendingNote?tStudio('已补充 ')+session.pendingNote.length+tStudio(' 字。'):''}</p>`+area(tStudio('补充要求'),'note','',600),'noteReview',tStudio('添加到下一阶段')));
 case 'noteReview':return reviewCmd('note',{note:val('note')});
 case 'amend':{
  const team=session.agents.filter(a=>state.project.members.includes(a));
  if(!team.length)throw Error(tStudio('请先在项目设置中恢复至少一位原成员。'));
  return showDialog(tStudio('指定一位成员继续修改'),fields(`<input type="hidden" id="atStep" value="${esc(session.currentId)}">`+whoField(team,tStudio('本次只调用一位成员'))+area(tStudio('需要修改的地方'),'note','',600)+tStudio`<p class="expl">将额外调用一次模型，重新附带本任务的材料${session.imageMode?tStudio('与原图'):''}。已有版本保留。</p>`,'followupReview',tStudio('确认派发一次')));
 }
 case 'followupReview':return reviewCmd('followup',{expectedId:val('atStep'),agent:val('who'),note:val('note')});
 case 'inputs':return showDialog(tStudio('本轮上下文'),tStudio`<p class="expl">以下为各成员收到的补充背景、互评内容及画布定位要求。此处省略共同简报和原始文件。</p>`+task.jobs.map(j=>`<h3>${names[j.agent]}</h3><pre>${esc(task.inputs[j.agent]||tStudio('无额外上下文'))}</pre>`).join(''));
 }
}
