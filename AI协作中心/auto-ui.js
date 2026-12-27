'use strict';
// Autonomous runs live in the current project. A draft never leaves this tab
// until the user approves the team, call limit and capabilities for this run.
window.AutoUI=(()=>{
 const en=!!globalThis.HubLocale?.en;
 const t=(zh,english)=>en?english:zh;
 // Native maxlength drops pasted suffixes before an input event is fired.
 // Keep the entire value and enforce the server's UTF-16 limit at submission.
 function setHint(el,value){if(el&&el.textContent!==value)el.textContent=value}
 function dialogIssue(msg,field,fallback){
  if(typeof showDialogIssue==='function')return showDialogIssue(msg,field);
  if(fallback){fallback.hidden=false;setHint(fallback,msg)}
  else if(typeof toast==='function')toast(msg);
  field?.focus?.()
 }
 function textIssue(field,label,value,limit){
  const size=(value??'').length;
  const issue=size>limit?t(`${label}超长（上限 ${limit}）。已保留全文，请缩短后再发送。`,
   `${label} is too long (limit ${limit}). All text is intact. Shorten it before sending.`):'';
  field?.setAttribute?.('aria-invalid',String(!!issue));
  field?.setCustomValidity?.(issue);
  const hint=field?.id&&$(field.id+'Issue');
  if(hint){hint.hidden=!issue;setHint(hint,issue)}
  return issue
 }
 const label=t('自主协作','Autonomous runs');
 const stages={
  research:t('读取资料','Read sources'),plan:t('拆解目标','Plan'),
  work:t('分工执行','Work'),lookup:t('检索续答','Use results'),receive:t('收件回访','File follow-up'),
  help:t('成员协助','Help'),final:t('汇总交付','Deliver')
 };
 const isId=id=>/^a-[a-f0-9]{16}$/.test(id);
 const agents=['codex','claude','gemini'];
 const member=a=>agents.includes(a)?names[a]:'';
 const status=s=>s==='waiting'?`<span class="badge">${t('待开始','Waiting')}</span>`:badge(Object.hasOwn(phase,s)?s:'error');
 const backLink=id=>isId(id)?`<a class="button" href="#${id}">${state.flows?.some(f=>f.id===id&&f.mode==='chat')?icon('chat')+t('返回群聊','Back to chat'):icon('branch')+t('查看协作流程','View run')}</a>`:'';
 const incomplete=job=>job?.error?.includes('成员报告【材料不全】');

 // Shared by ordinary tasks, autonomous runs and chat. Only a verified receipt
 // supports a delivery claim. A page count by itself says nothing about EOF.
 const report=(j,key='text')=>j.blockedBeforeDispatch?systemText(j[key]):j[key];
 const pickerHint=t('普通模式下，图片按原图发送，文本合计最多 96,000 字符，PDF、GLB 和 ZIP 仅发送文件信息。选择纯文本后可开启全文核验。','Standard mode sends original images, up to 96,000 text characters in total and only metadata for PDF, GLB and ZIP. Select text files to enable full text verification.');
 const previewHint=t('这里是普通材料预览，长文可能仅显示节选。全文投递情况请在成员回执中核对。','This attachment preview may show excerpts. Check each member’s receipt for full text verification.');
 function fullFailure(error){
  showDialog(t('请核对附件与派发状态','Check attachments and delivery'),
   '<p class="autoWarning">'+esc(error.message)+'</p><p class="expl">'+t('草稿已保留。未自动重发，请先检查任务记录。','Your draft is intact. Nothing was resent. Check the task list first.')+'</p><div class="row end">'+btn('close',t('关闭','Close'))+'</div>')
 }
 const fullLabel=t('核验附件全文','Verify full text');
 const fullHint=t('仅支持 UTF-8 文本。逐件核验全文已投递或逐页取完，无法证明模型理解了内容。','UTF-8 text only. Checks that each file was delivered in full or fetched through the last page. This cannot verify comprehension.');
 const fullConsent=t('交接文件需核验全文，仅支持 UTF-8 文本。','File handoffs require full text verification and support UTF-8 text only. ');
 const fullOption=(id,on,locked=false)=>'<label class="autoCheck fullTextOption" id="'+id+'Row"><input type="checkbox" id="'+id+'" '+(on?'checked ':'')+(locked?'disabled':'')+'><span><b>'+fullLabel+'</b><small>'+fullHint+'</small></span></label>';
 const textExt=new Set('txt md markdown json jsonl csv tsv xml yaml yml toml ini log html htm css js mjs cjs ts tsx jsx py rs go java kt cpp c h hpp cs lua sql sh ps1 svg gltf obj mtl srt vtt'.split(' '));
 const workspaceText=item=>item?.name?.includes('.')&&textExt.has(item.name.split('.').pop().toLowerCase());
 const fileInfo=(id,raw)=> (raw?state.relay?.items:state.files)?.find(item=>item.id===id);
 const verifyIssue=t('请仅选择可核验的 UTF-8 文本附件。','Choose only supported UTF-8 text files for verification.');
 function syncFull(d){
  const row=$('draftFullRow'),check=$('draftFull');
  if(!row||!check)return '';
  const present=d.fileIds.length+d.relayIds.length>0;
  if(!present||d.toolMode==='image')d.requireFull=false;
  row.hidden=!present||d.toolMode==='image';
  check.checked=!!d.requireFull;check.disabled=working;
  if(!d.requireFull)return '';
  const issue=d.fileIds.some(id=>fileInfo(id,false)?.kind!=='text')||d.relayIds.some(id=>!workspaceText(fileInfo(id,true)))?verifyIssue:'';
  $('sendDetail').textContent=issue||t('核验每份附件全文。普通文本合计最多 260,000 字符，实际可用长度受上下文限制。','Verify each attachment. Shared text supports up to 260,000 characters in total, subject to available context.');
  return issue
 }
 const shortBytes=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString():'—';
 const listNames=(files=[],raw=[])=>[...files,...raw].map(id=>esc(fileInfo(id,raw.includes(id))?.name||id)).join(' · ');
 function readDetails(j,taskInfo={}){
  const rows=j.readEvidence||[],history=j.supplements||[],strict=j.requireFull||taskInfo.requireFull;
  const files=j.effectiveFileIds||taskInfo.fileIds||[],raw=j.effectiveRelayIds||taskInfo.relayIds||[];
  const modes={inline:t('全文直送','Inline text'),pages:t('逐页取完','All pages retrieved'),'full-v1':t('全文包已核验','Verified text bundle')};
  const u=j.usage,e=j.textEstimate;
  if(!strict&&!rows.length&&!history.length&&!u&&!e)return '';
  const bySource={file:0,workspace:0};
  const verified=j.status==='done'&&rows.length>0&&rows.every(r=>Object.hasOwn(bySource,r.source)&&
   r.index===++bySource[r.source]&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&Object.hasOwn(modes,r.mode)&&
   (j.agent==='codex'?r.mode!=='full-v1':r.mode==='full-v1')&&
   (r.mode!=='pages'||r.source==='workspace'&&j.pageReads?.some(p=>p.index===r.index&&p.size===r.bytes&&p.through===r.bytes)))&&
   bySource.file===files.length&&bySource.workspace===raw.length;
  const pending=['waiting','queued','running'].includes(j.status);
  const label=verified?t('已核验附件全文','Full text verified'):strict||rows.length?(pending?t('待核验附件全文','Full text pending'):t('全文核验未完成','Full text unverified')):'';
  let html='';
  if(strict||rows.length)html+='<small>'+fullHint+'</small>'+rows.map(r=>{
   const ws=r.source==='workspace',id=(ws?raw:files)[r.index-1],f=fileInfo(id,ws);
   return '<p>'+(ws?t('工作区','Workspace'):t('附件','File'))+' #'+Number(r.index)+(id?' · '+esc(f?.name||id):'')+' · '+shortBytes(r.bytes)+' B · '+(verified?modes[r.mode]:t('未核验','Unverified'))+'</p>'
  }).join('');
  for(const h of history){
   const former=listNames(h.removeFileIds,h.removeRelayIds),added=listNames(h.fileIds,h.relayIds);
   html+='<details data-auto-expand="sup-'+esc(h.runId)+'"><summary>'+t('补料记录','Supplement')+' · '+esc(clock(h.time))+'</summary><p>'+esc(report(h,'report'))+'</p>'+
    (former?'<p>'+t('本轮移出','Excluded')+' · '+former+'</p>':'')+
    (added?'<p>'+t('已补充','Added')+' · '+added+'</p>':'')+
    (h.note?'<p>'+esc(h.note)+'</p>':'')+'</details>'
  }
  if(u)html+='<p><b>'+t('服务回执 · Token','Reported tokens')+'</b><br>'+t('输入 ','Input ')+shortBytes(u.input)+t(' · 输出 ',' · Output ')+shortBytes(u.output)+t(' · 缓存 ',' · Cached ')+shortBytes(u.cached)+'</p>';
  if(e)html+='<p><b>'+t('可见文本粗估 · Token','Estimated text tokens')+'</b><br>'+t('输入 ','Input ')+shortBytes(e.input)+t(' · 输出 ',' · Output ')+shortBytes(e.output)+t(' · 上下文 ',' · Context ')+shortBytes(e.context)+t(' · 同一成员重复上下文 ',' · Repeated context for this member ')+shortBytes(e.repeat)+'</p><small>'+t('估算不含文件、工具、系统提示和私有聊天记录。重复内容不代表缓存命中。','Estimates exclude files, tools, system instructions and private chat history. Repetition does not imply a cache hit.')+'</small>';
  return '<details class="readReceipt" data-auto-expand="receipt-'+esc(j.runId||j.agent)+'"><summary>'+[label,history.length?t('补料 × ','Supplements × ')+history.length:'',u||e?t('用量','Tokens'):''].filter(Boolean).join(' · ')+'</summary>'+html+'</details>'
 }

 const recoverable=j=>!incomplete(j)&&!j.requireFull&&!j.effectiveRelayIds?.length&&!j.supplements?.some(h=>h.imageMode);
 const canRestore=(task,job)=>recoverable(job)&&['claude','gemini'].includes(job.agent)&&!!job.runId&&
  !!job.startedAt&&['error','interrupted','stopped'].includes(job.status)&&
  ['error','partial','interrupted','stopped'].includes(task.status)&&
  !task.archived&&!task.review&&!task.toolMode&&!task.imageMode&&task.relayIds===undefined;

 const supplementLabel=t('补料续跑','Add material and retry');
 const staleSupply=t('单据或轮次已变更，请返回原记录核对。','The task or attempt changed. Check the original record.');
 const ordinaryText='.txt,.md,.json,.csv,.html,.htm,.css,.js,.svg,.gltf';
 let supplement;
 // Never persist private text or local File objects. Keep a bounded set of failed
 // drafts inside this tab only, scoped to the original project, task and run.
 const failedSupplies=new Map();
 function rememberFocus(root){
  const target=document.activeElement;
  if(!target||!root?.contains?.(target))return;
  const key=el=>el.id?'id:'+el.id:el.tagName==='SUMMARY'?el.parentElement?.dataset?.autoExpand:
   el.dataset?.do?JSON.stringify([el.dataset.do,el.dataset.id]):el.getAttribute?.('href');
  const value=key(target);if(!value)return;
  return ()=>{
   if(target.isConnected||document.activeElement&&document.activeElement!==document.body)return;
   const matches=Array.from(root.querySelectorAll('button,a,summary,textarea,input,select,[tabindex]')).filter(el=>key(el)===value&&!el.disabled);
   if(matches.length===1)matches[0].focus({preventScroll:true})
  }
 }
 function canSupplement(record,j){
  if(!record||!j||state.project.archived||record.archived||j.status!=='error'||!j.runId||!incomplete(j)||
     !agents.includes(j.agent)||!state.project.members.includes(j.agent))return false;
  if(isId(record.id))return record.status==='error'&&isTask(j.taskId);
  return isTask(record.id)&&!record.flowId&&!record.review&&!record.reviewPlan&&!record.toolMode&&!session
 }
 function supplementButton(record,j,index){
  if(isId(record.flowId)&&!state.project.archived&&j.status==='error'&&incomplete(j)&&state.flows?.some(f=>f.id===record.flowId&&f.status==='error'))
   return '<a class="button" href="#'+record.flowId+'">'+t('回到流程补料','Add material in run')+'</a>';
  return canSupplement(record,j)?btn('auto-supplement',supplementLabel,'clip',index??j.agent,'primary'):''
 }
 function currentSupply(s){
  if(!s||state.project.id!==s.project||page()!==s.id)return false;
  const record=s.flow?state.autoDetail:task;
  const j=s.flow?record?.steps?.[s.index]:record?.jobs?.find(j=>j.agent===s.agent);
  return record?.id===s.id&&canSupplement(record,j)&&s.agent===j.agent&&s.runId===j.runId&&
   s.taskId===(j.taskId||record.id)&&(!s.flow||s.updatedAt===record.updatedAt)
 }
 function beginSupply(key){
  const flow=isId(page()),record=flow?state.autoDetail:task;
  const j=flow?record?.steps?.[Number(key)]:record?.jobs?.find(j=>j.agent===key);
  if(!canSupplement(record,j)||record.id!==page())throw Error(staleSupply);
  const files=j.effectiveFileIds||record.fileIds||[],raw=j.effectiveRelayIds||record.relayIds||[];
  const used=new Set([...files,...raw,...(record.fileIds||[]),...(record.relayIds||[])]);
  for(const h of j.supplements||[])for(const k of ['fileIds','relayIds','removeFileIds','removeRelayIds'])for(const id of h[k]||[])used.add(id);
  const choices=[];
  const item=(id,ws,original=false)=>{
   const f=fileInfo(id,ws),idx=choices.length;
   const name=f?.name||id;
   choices.push({id,name,ws,original,kind:f?.kind});
   return '<label class="autoCheck"><input type="checkbox" id="supRow'+idx+'" '+(original?'checked':'')+'><span>'+esc(name)+
    '<small>'+(ws?t('工作区','Workspace'):t('共享文件','Shared file'))+' · '+esc(id)+(f?' · '+esc(size(f.size)):t(' · 原件不可用',' · Unavailable'))+'</small></span></label>'
  };
  const existing=files.map(id=>item(id,false,true)).join('')+raw.map(id=>item(id,true,true)).join('');
  const available=(state.files||[]).filter(f=>f.owner==='user'&&['text','image'].includes(f.kind)&&!used.has(f.id)).map(f=>item(f.id,false)).join('')+
   (state.relay?.items||[]).filter(f=>!used.has(f.id)).map(f=>item(f.id,true)).join('');
  const locked=!!(j.requireFull||record.requireFull),filesOnly=flow&&record.requireFull&&!j.requireFull;
  const s=supplement={id:record.id,project:state.project.id,flow,index:Number(key),taskId:j.taskId||record.id,
   agent:j.agent,runId:j.runId,updatedAt:record.updatedAt,choices,locked,filesOnly};
  s.key=JSON.stringify([s.project,s.id,s.taskId,s.agent,s.runId]);
  const previous=failedSupplies.get(s.key);
  const who=member(s.agent);
  const cost=(j.blockedBeforeDispatch?t('上次在派发前中止。补料后调用 '+who+' 一次，使用原有名额，可能消耗额度。保留其他成员已完成的结果。','The last attempt stopped before dispatch. Call '+who+' once in the original slot. This may use credits. Other completed replies stay in place. '):t('仅重跑 '+who+' 一次，可能消耗额度。保留其他成员已完成的结果。','Retry only '+who+' for one additional call. This may use credits. Other completed replies stay in place. '))+
   (flow?t('失败步骤全部解决后原计划继续执行，剩余步骤计入原调用上限。成员的答复可能在组内共享。','The run continues within its original call limit once all failed steps are resolved. Replies may be shared with the group.'):'');
  showDialog(supplementLabel+' · '+who,'<section class="supply"><p class="expl">'+cost+'</p>'+
   '<div id="supForm"><div class="supReport">'+esc(report(j)||systemText(j.error))+'</div>'+
   (existing?'<b>'+t('已附材料','Current attachments')+'</b><small>'+t('取消勾选即可从该成员本轮输入移出，原件不会删除。','Uncheck a file to exclude it from this member’s next attempt. The original stays intact.')+'</small><div class="supPick">'+existing+'</div>':'')+
   '<label for="supNote">'+t('补充文字（可选，最多 12,000 字符）','Additional text (optional, up to 12,000 characters)')+'</label><textarea id="supNote" rows="3" aria-describedby="supNoteIssue"></textarea><small id="supNoteIssue" class="autoWarning" role="status" hidden></small>'+
   (available?'<b>'+t('从本项目选择','Choose from this project')+'</b><div class="supPick">'+available+'</div>':'')+
   '<label for="supLocal">'+t('添加本机文本文件','Add local text files')+'</label><input type="file" multiple id="supLocal" accept="'+ordinaryText+'">'+
   '<small>'+t('确认后上传至本项目共享文件。保留和新增的附件合计最多 6 份。','After confirmation, uploads are saved to this project’s shared files. Keep or add up to six files in total.')+'</small>'+
   fullOption('supFull',locked,locked)+
   '<div class="row wrap end">'+btn('close',t('取消','Cancel'))+btn('auto-supply-review',t('核对材料','Review materials'),'','','primary')+'</div></div>'+
   '<div id="supPreview" hidden></div><p id="supError" role="alert"></p></section>');
  if(previous){
   $('supNote').value=previous.note;
   $('supFull').checked=locked||previous.strict;
   s.choices.forEach((c,i)=>{$('supRow'+i).checked=previous.selected.includes(c.id)});
   const unavailable=previous.selected.some(id=>!s.choices.some(c=>c.id===id));
   $('supError').textContent=t('已恢复上次补料草稿，请核对原单和所选材料。','Draft restored. Check the original run and selected files.')+
    (unavailable?t(' 部分附件已不可用，请重新选择。',' Some files are unavailable. Select them again.'):'')+
    (previous.unconfirmed?t(' 未确认上传的本机文件需重新选择。',' Reselect local files whose upload was not confirmed.'):'')
  }
 }
 function reviewSupply(){
  const s=supplement;
  if(!currentSupply(s))throw Error(staleSupply);
  const local=Array.from($('supLocal').files||[]),note=$('supNote').value;
  const keep=[],added=[],removed=[];
  s.choices.forEach((c,i)=>{
   if($('supRow'+i).checked)(c.original?keep:added).push(c);
   else if(c.original)removed.push(c)
  });
  const all=keep.concat(added),strict=!(s.filesOnly&&!all.length&&!local.length)&&(s.locked||$('supFull').checked);
  if(!added.length&&!local.length&&!note.trim())throw Error(t('请添加文件或补充文字。','Add a file or a note.'));
  if(note.length>12000)throw Error(t('补充文字超过 12,000 字符，请缩短或改用附件。','The note exceeds 12,000 characters. Shorten it or use an attachment.'));
  if(all.length+local.length>6)throw Error(t('保留和新增的附件合计最多 6 份。','Keep or add up to six files in total.'));
  if(local.some(f=>!f.size||f.size>20*1024*1024||!ordinaryText.split(',').includes('.'+f.name.split('.').at(-1).toLowerCase())))
   throw Error(t('请选择非空的支持格式文本文件，每份不超过 20 MiB。','Choose supported, nonempty text files up to 20 MiB each.'));
  if(all.some(c=>!fileInfo(c.id,c.ws)))throw Error(t('有原件不可用，请取消勾选并补充新材料。','An original file is unavailable. Uncheck it and add new material.'));
  if(strict&&(!all.length&&!local.length||all.some(c=>c.ws?!workspaceText(fileInfo(c.id,true)):c.kind!=='text')))throw Error(verifyIssue);
  const payload={id:s.id,taskId:s.taskId,agent:s.agent,runId:s.runId,nonce:crypto.randomUUID(),lang:en?'en':'zh'};
  if(note.trim())payload.note=note;
  if(strict)payload.requireFull=true;
  if(added.some(c=>c.kind==='image'))payload.imageMode='original';
  for(const [items,fileKey,wsKey] of [[added,'fileIds','relayIds'],[removed,'removeFileIds','removeRelayIds']]){
   for(const c of items)(payload[c.ws?wsKey:fileKey]??=[]).push(c.id)
  }
  const preview=(title,items)=>!items.length?'':'<p><b>'+title+'</b><br>'+items.map(c=>esc(c.name)+(c.id?' · '+esc(c.id):'')).join('<br>')+'</p>';
  s.review={payload,local,note,strict,selected:all.map(c=>c.id)};
  $('supPreview').innerHTML='<b>'+t('收件人','Recipient')+' · '+member(s.agent)+'</b><small>'+esc(s.taskId)+'</small>'+
   preview(t('保留','Keep'),keep)+preview(t('新增','Add'),added)+preview(t('上传并发送','Upload and send'),local)+preview(t('本轮移出','Exclude this time'),removed)+
   (note.trim()?'<div class="supReport">'+esc(note)+'</div>':'')+
   (strict?'<p>'+fullLabel+' · '+fullHint+'</p>':'')+
   (all.some(c=>c.kind==='image'||c.ws)?'<p class="autoWarning">'+t('所选原件可能含元数据，请核对敏感信息。','Original files may include metadata. Check for sensitive information.')+'</p>':'')+
   '<div class="row wrap end">'+btn('auto-supply-back',t('返回修改','Back'))+btn('auto-supply-send',t('确认并续跑','Confirm and retry'),'retry','','primary')+'</div>';
  $('supForm').hidden=true;$('supPreview').hidden=false;$('modal').scrollTop=0
 }
 async function sendSupply(){
  const s=supplement;
  if(!currentSupply(s)||!s.review)throw Error(staleSupply);
  const {payload,local,note,strict,selected}=s.review;
  let uploaded=0;
  s.review=null;posting=working=true;
  let submitted=false;
  try{
   $('supPreview').textContent=t('正在提交，请稍候…','Submitting…');
   for(const file of local){
    if(!currentSupply(s))throw Error(staleSupply);
    const saved=await api('files',null,file);
    (payload.fileIds??=[]).push(saved.id);
    selected.push(saved.id);uploaded++
   }
   if(!currentSupply(s))throw Error(staleSupply);
   const previous=failedSupplies.get(s.key);
   const signature=JSON.stringify({...payload,nonce:undefined});
   if(previous?.signature===signature)payload.nonce=previous.nonce;
   submitted=true;
   await api('supplement',payload);
   failedSupplies.delete(s.key);
   $('modal').close();
   toast(t('已提交补料，请在原记录查看进度。','Materials submitted. Follow progress on the original task.'))
  }catch(e){
   failedSupplies.set(s.key,{note,strict,selected,unconfirmed:local.length-uploaded,
    signature:submitted?JSON.stringify({...payload,nonce:undefined}):null,nonce:payload.nonce});
   if(failedSupplies.size>16)failedSupplies.delete(failedSupplies.keys().next().value);
   showDialog(t('请核对原记录','Check the original record'),'<p class="autoWarning">'+esc(e.message)+'</p><p class="expl">'+
    (submitted?t('未能确认续跑状态。请核对原单，避免重复调用。','Retry status is unconfirmed. Check the original task before retrying.'):t('尚未请求续跑。','No retry was requested. '))+
    t(' 可在原失败步骤重新打开补料草稿。',' Reopen the draft on the original failed step.')+
    (local.length>uploaded?t(' 未确认上传的文件需重新选择。',' Reselect files whose upload was not confirmed.'):'')+
    '</p><div class="row end">'+btn('close',t('关闭','Close'))+'</div>')
  }finally{supplement=null;posting=working=false;await sync()}
 }
 function supplyAct(cmd,id){
  if(cmd==='auto-supplement')return beginSupply(id);
  if(!$('supError'))return;
  $('supError').textContent='';
  try{
   if(!currentSupply(supplement))throw Error(staleSupply);
   if(cmd==='auto-supply-review')return reviewSupply();
   if(cmd==='auto-supply-send'&&supplement.review)return sendSupply();
   if(cmd==='auto-supply-back'){
    supplement.review=null;$('supForm').hidden=false;$('supPreview').hidden=true
   }
  }catch(e){dialogIssue(e.message,cmd==='auto-supply-review'&&$('supNote')?.value?.length>12000?$('supNote'):null,$('supError'))}
 }

 const restoreLabel=t('找回原回复','Recover reply');
 const copyLabel=t('补存共享副本','Save shared copy');
 function canCopy(task,job){
  return isTask(task?.id)&&!state.project.archived&&!task.archived&&!task.flowId&&!task.review&&!task.reviewPlan&&!session&&
   !task.toolMode&&!task.imageMode&&task.relayIds===undefined&&['done','partial','error','stopped','interrupted'].includes(task.status)&&
   agents.includes(job?.agent)&&state.project.members.includes(job.agent)&&job.runId&&job.status==='done'&&
   job.outputId===null&&!job.error&&job.text?.trim()&&/^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(job.note)
 }
 const restoreButton=(task,job)=>canCopy(task,job)?btn('auto-restore-copy',copyLabel,'doc',job.agent,'flat autoRecover'):
  !state.project.archived&&state.project.members.includes(job.agent)&&
  (!task.flowId||state.flows?.some(f=>f.id===task.flowId&&f.status==='error'))&&
  !task.reviewPlan&&!session&&canRestore(task,job)?
  btn('auto-recover',restoreLabel,'doc',job.agent,'flat autoRecover'):'';
 const publicUrls=raw=>{
  const urls=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(urls.length<1||urls.length>3)throw Error(t('请填写 1 至 3 个公开网页地址。','Enter one to three public URLs.'));
  for(const value of urls){
   let url;try{url=new URL(value)}catch{}
   if(!url||url.protocol!=='https:'||url.username||url.password||url.port||url.hash||/\s/.test(value))
    throw Error(t('请仅填写完整 HTTPS 网址，去掉账号、密码、端口和 # 片段。','Use complete HTTPS URLs without credentials, custom ports or fragments.'));
  }
  return urls
 };
 function urlIssue(){
  if(!form.web)return '';
  try{
   const rows=publicUrls(form.urls),seen=new Set();
   for(const value of rows){
    const u=new URL(value);
    if(!/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(value)||u.href.length>2048||
     !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)||
     /\.(localhost|local|localdomain|internal|lan|intranet|home|corp|arpa|onion|test|invalid|example)$/.test(u.hostname))
     return t('请使用公开域名的完整 HTTPS 地址。','Use an HTTPS URL with a public domain name.');
    if(seen.has(u.href))return t('请移除重复网址。','Remove duplicate URLs.');
    seen.add(u.href);
    for(const [k,v] of u.searchParams)if(!/^(id|p|page|lang|locale|year|pid)$/i.test(k)||!/^[a-z0-9,_.-]{1,48}$/i.test(v))
     return t('请删除不受支持的网址参数。','Remove unsupported URL parameters.')
   }
  }catch(e){return e.message}
  return ''
 }
 let consentChanged=false;
 let form,posting=false,requestSignature='',nonce,signature='',lastRun='';
 function newForm(){
  const members=state.project.members.filter(a=>agents.includes(a));
  return {members,lead:members.includes('codex')?'codex':members[0],agents:members.slice(),budget:6,topic:'',search:false,handoff:false,web:false,urls:'',consent:false}
 }
 function syncLead(){
  const lead=state.autoDetail?.lead||form?.lead;
  if(lead&&agents.includes(lead))window.LeadCrown?.sync(lead);
 }
 function history(){
  const runs=(state.flows||[]).filter(f=>f.mode!=='chat'&&isId(f.id));
  return `<section class="autoSide surface"><div class="row"><h2>${t('本项目的协作','Project runs')}</h2><span class="count">${runs.length}</span></div>${runs.length?runs.map(f=>
   `<a href="#${f.id}" class="autoItem"><div class="row"><b class="grow">${esc(f.topic)}</b>${status(f.status)}</div><small>${member(f.lead)} · ${clock(f.createdAt)} · ${f.used} / ${f.budget} ${t('次','calls')}</small></a>`).join(''):
   `<p class="autoBlank">${t('还没有协作记录。启动后可在这里查看分工、成员回复与最终成果。','Your first run will appear here with the plan, replies and final result.')}</p>`}</section>`
 }
 function team(){
  return `<div class="autoTeam">${form.members.map(a=>
   `<label class="autoMember"><input type="checkbox" data-auto-agent="${a}" ${form.agents.includes(a)?'checked':''} ${form.lead===a?'disabled':''}>
   ${person(a)}<span><b>${member(a)}</b><small id="autoWho-${a}"></small></span></label>`).join('')}</div>`
 }
 function composer(){
  const notes=t('负责人先拆解目标，成员按计划接力，最后由负责人汇总。','Your lead plans the work, coordinates handoffs and delivers a final answer.');
  const head=title(label,notes,`<a class="button" href="#new">${t('普通任务','Standard task')}${icon('tiny')}</a>`);
  const right=`<div id="autoHistory">${history()}</div>`;
  if(state.project.archived)return head+right;
  if(form.members.length<2)return head+`<section class="autoPanel surface"><p>${t('至少需要两位成员。请先在当前项目中添加成员。','Add at least two members to this project to get started.')}</p>${btn('models',t('成员与模型','Members and models'),'team','','quiet')}</section>`+right;
  return head+`<div class="autoGrid"><div class="autoPanel surface">
   <div class="row wrap"><label for="autoTopic" class="strong grow">${t('协作目标','Goal')}</label>
   ${btn('auto-example',t('填入示例','Try an example'),'star','','quiet')}<span id="autoCount" class="count"></span></div>
   <textarea id="autoTopic" rows="4" aria-describedby="autoTopicIssue" placeholder="${t('希望团队解决什么问题？写下限制条件和最终要拿到的成果。','What should the team achieve? Include any constraints and the result you want.')}">${esc(form.topic)}</textarea>
   <small id="autoTopicIssue" class="autoWarning" role="status" hidden></small>
   <div class="autoSection">
    <div class="autoSettings">
     <label>${t('负责人','Lead')}<select id="autoLead">${form.members.map(a=>`<option value="${a}" ${a===form.lead?'selected':''}>${member(a)}</option>`).join('')}</select></label>
     <label>${t('调用上限','Call limit')}<select id="autoBudget">${[4,5,6,7,8,9].map(n=>`<option value="${n}" ${n===form.budget?'selected':''}>${n} ${t('次','calls')}</option>`).join('')}</select></label>
    </div>
    <div class="row wrap"><b>${t('允许参与的成员','Allowed members')}</b><small>${t('至少两位，含负责人','At least two, including the lead')}</small></div>
    <div id="autoTeam">${team()}</div>
   </div>
   <section class="autoSection">
    <div class="row wrap"><b>${t('本次协作权限','Permissions for this run')}</b><small>${t('按需开启，结束后失效','Optional, for this run only')}</small></div>
    <div class="autoPermissions">
     <label class="autoCheck"><input id="autoSearch" type="checkbox" ${form.search?'checked':''}><span><b>${t('协作中心代搜','Hub-assisted search')}</b>
      <small>${t('默认由各 Agent 按客户端设置决定是否检索。勾选后还可让中心用公开关键词查询，团队共享摘要。勿传隐私。','Each agent follows its client settings. Also let the hub search public keywords and share snippets with the team. Keep private details out.')}</small></span></label>
     <label class="autoCheck"><input id="autoHandoff" type="checkbox" ${form.handoff?'checked':''}><span><b>${t('自主文件互传','File handoffs')}</b>
      <small>${t('成员自行决定把本轮生成的哪些文件发给哪位同伴。不会开放其他文件或目录。','Members choose which files they create in this run to send to which teammates. Other files and folders stay private.')}</small></span></label>
    </div>
    <small id="autoAllowance" role="status"></small>
    ${fullOption('autoFull',form.requireFull)}
    <label class="autoCheck autoPreset"><input id="autoWeb" type="checkbox" ${form.web?'checked':''}><span><b>${t('指定公开网页','Include specific public pages')}</b> <span class="muted">${t('可单独开启，也可与自主搜索一起用','Optional, independent of web search')}</span></span></label>
    <div id="autoSources" ${form.web?'':'hidden'}><label for="autoUrls">${t('每行一个 HTTPS 网址，最多 3 个。请勿提供含有密钥或私人信息的链接。','Enter up to three HTTPS URLs, one per line. Leave out tokens and personal information.')}</label>
    <textarea id="autoUrls" aria-describedby="autoUrlIssue" rows="3" placeholder="https://…" spellcheck="false">${esc(form.urls)}</textarea>
    <small class="autoWarning" id="autoUrlIssue" hidden></small>
    <label class="autoCheck"><input id="autoConsent" type="checkbox" ${form.consent?'checked':''}>${t('同意本机访问以上网址，并向所选成员分享网址和摘录。','I agree to fetch these pages and share their URLs and excerpts with the selected members.')}</label></div>
   </section>
   <div class="autoBottom"><div class="grow"><b id="autoHint" role="status"></b>
    <small>${t('成员可以相互转交任务和相关答复全文。真实调用会使用模型额度。','Members may pass work and complete relevant replies to each other. Calls use your model quota.')}</small></div>
    ${btn('auto-start',t('开始协作','Start run'),'play','','primary')}</div>
   </div><div class="autoRail">${right}
    <section class="autoGuide"><h3>${t('协作如何进行','How it works')}</h3>
    ${[[t('分工','Plan'),t('负责人制定计划，安排任务顺序。','The lead breaks your goal into steps.')],
       [t('接力','Handoff'),t('按依赖关系传递结果，需要时请求同伴协助。','Members use earlier results and can ask for help.')],
       [t('交付','Delivery'),t('查看最终答复，也能逐步核对原文。','Review the final answer and trace each step.')]]
       .map(([h,d],i)=>`<div><i>${i+1}</i><p><b>${h}</b><small>${d}</small></p></div>`).join('')}
    </section></div></div>`
 }
 function workspaceIssue(){
  const missing=form.handoff&&form.agents.filter(a=>state.agents[a]?.relay!==true);
  if(!missing?.length)return '';
  const who=missing.map(member).join(', ');
  return t(`${who} 的工作区连接尚未就绪。请先检查连接或关闭文件互传。`,`${who} cannot receive files yet. Check the connection or turn off handoffs.`)
 }
 const goalIssue=()=>textIssue($('autoTopic'),t('协作目标','Goal'),form.topic,1000);
 function refresh(){
  if(!form||!$('autoTopic'))return;
  $('autoCount').textContent=form.topic.length+' / 1000';
  $('autoSources').hidden=!form.web;
  $('autoFullRow').hidden=!form.handoff;
  $('autoFull').checked=!!form.requireFull;
  const recommended=form.search&&form.handoff?8:7;
  $('autoAllowance').textContent=(form.search||form.handoff)?
   t('检索后的续答和收件回访都计入调用上限。','Replies after searches and file follow-ups count toward the limit.')+
   (form.budget<recommended?t(`建议留出 ${recommended} 次调用，当前上限不变。`,` Consider allowing ${recommended} calls. Your limit is unchanged.`):''):'';
  for(const a of form.members){
   const el=$('autoWho-'+a);
   if(el)el.textContent=state.agents[a]?.online?(a===form.lead?t('负责人','Lead'):t('就绪','Ready')):state.agents[a]?.manualRelay?t('人工接力','Manual relay'):t('离线','Offline')
  }
  const offline=form.agents.some(a=>!state.agents[a]?.online);
  const address=urlIssue(),share=address||(form.web&&!form.consent?(consentChanged?t('成员或网址已变更，请重新同意分享。','Recipients or URLs changed. Confirm sharing again.'):t('请确认分享网址及摘录。','Confirm sharing of URLs and excerpts.')):'');
  $('autoUrls')?.setAttribute?.('aria-invalid',String(!!address));
  const urlNote=$('autoUrlIssue');if(urlNote){urlNote.hidden=!share;setHint(urlNote,share)}
  const problem=goalIssue()||(form.agents.length<2?t('至少选两位成员','Select at least two members'):
   form.agents.some(a=>state.agents[a]?.manualRelay)?t('点上方「多会话分工」发起文字接力。','Choose Use multiple sessions above for a text relay.'):
   offline?t('请连接所选成员或更改选择','Connect selected members or change the team'):
   share||workspaceIssue());
  const reason=problem||(!connected?t('正在重新连接，请稍候。','Reconnecting. Please wait.'):posting?t('正在提交…','Submitting…'):!form.topic.trim()?t('请填写协作目标。','Enter a goal to start.'):'');
  setHint($('autoHint'),reason||t(`最多调用 ${form.budget} 次`,`Up to ${form.budget} calls`));
  const start=document.querySelector('[data-do="auto-start"]');
  if(start){start.disabled=!!reason;start.setAttribute?.('aria-describedby','autoHint')}
 }
 function edit(el){
  if(el.id==='supNote'){
   const error=textIssue(el,t('补充文字','Additional text'),el.value,12000);
   const button=document.querySelector('[data-do="auto-supply-review"]');if(button)button.disabled=!!error;
   return
  }
  if((el.id==='autoNote'||/^auto(?:Brief|Peer)-\d+$/.test(el.id))&&state.autoDetail)return resumeIssue(state.autoDetail);
  if(!form||!$('autoTopic'))return;
  if(el.id==='autoTopic')form.topic=el.value;
  else if(el.id==='autoBudget')form.budget=Number(el.value);
  else if(el.id==='autoLead'){
   form.lead=el.value;
   form.agents=form.members.filter(a=>a===form.lead||form.agents.includes(a));
   $('autoTeam').innerHTML=team();
   syncLead()
  }else if(el.dataset.autoAgent)form.agents=form.members.filter(a=>a===form.lead||(a===el.dataset.autoAgent?el.checked:form.agents.includes(a)));
  else if(el.id==='autoWeb')form.web=el.checked;
  else if(el.id==='autoSearch')form.search=el.checked;
  else if(el.id==='autoHandoff'){form.handoff=el.checked;if(!form.handoff)form.requireFull=false}
  else if(el.id==='autoFull')form.requireFull=form.handoff&&el.checked;
  else if(el.id==='autoUrls')form.urls=el.value;
  else if(el.id==='autoConsent')form.consent=el.checked;
  else return;
  if(['autoUrls','autoWeb','autoLead'].includes(el.id)||el.dataset.autoAgent){
   consentChanged=form.web&&(form.consent||consentChanged);
   $('autoConsent').checked=form.consent=false
  }
  if(el.id==='autoConsent'&&form.consent)consentChanged=false;
  refresh()
 }

 function source(s,id){
  let safe=false;
  try{safe=typeof s.url==='string'&&!/\s/.test(s.url)&&publicUrls(s.url).length===1}catch{}
  const tag=/^S[1-9]\d*$/.test(id)?'['+id+'] ':'';
  return `<div class="autoSource"><b>${tag}${esc(s.title)}</b><p>${safe?`<a href="${esc(s.url)}" target="_blank" rel="noreferrer noopener">${esc(s.url)} ↗</a>`:esc(s.url)}</p><p>${esc(s.text)}</p></div>`
 }
 function sources(flow){
  const rows=(flow.sources||[]).map((s,i)=>source(s,'S'+(i+1)));
  if(!rows.length&&!flow.urls?.length)return '';
  return `<details class="autoBlock surface" data-auto-expand="web"><summary>${icon('search')}${t('指定网页','Specified pages')} · ${rows.length} / ${flow.urls?.length??0}</summary>
   ${rows.join('')||flow.urls.map(url=>`<p>${esc(url)}</p>`).join('')}</details>`
 }
 function activityStatus(s){
  if(s==='pending')return `<span class="badge queued">${t('等待结果','Pending')}</span>`;
  if(s==='skipped')return `<span class="badge">${t('已跳过','Skipped')}</span>`;
  return status(s)
 }
 function activity(f,type,items,title,empty,render){
  if(!f[type]&&!items.length)return '';
  const count=items.filter(item=>item.status==='done').length;
  const heading=type==='search'?icon('search'):icon('clip');
  return `<details class="autoBlock surface" data-auto-expand="${type}" open>
   <summary>${heading}${title} · ${count} / ${items.length}</summary>
   ${items.length?items.map((item,i)=>`<div class="autoEvent">${render(item,i)}
    ${item.error?`<p class="autoWarning">${esc(systemText(item.error))}</p>`:''}</div>`).join(''):
    `<small class="autoBlank">${empty}</small>`}</details>`
 }
 function searches(f){
  return activity(f,'search',f.searches||[],t('中心代搜记录','Hub search history'),t('本轮尚未通过中心代搜。','No hub-assisted searches yet.'), (item,i)=>{
   const results=item.results||[];
   const query=item.invalid?t('关键词未通过校验，未发送','Query blocked before sending'):esc(item.query);
   return `<div class="row wrap"><b class="grow">${member(item.agent)} · ${query}</b>${activityStatus(item.status)}</div>
    ${item.replaced?`<small>${item.blockedOriginal?t('已更换关键词，原词在本机拦截','Search terms changed. Original query blocked locally.'):t('已更换关键词','Search terms changed')}</small>`:''}
    ${item.provider?`<small>${esc(item.provider)}${item.cached?t(' · 复用本轮检索结果',' · Reused from this run'):''}</small>`:''}
    ${results.length?`<details class="autoEvidence" data-auto-expand="search-${i}"><summary>${t('查看搜索摘要和原文链接','View search snippets and source links')} · ${results.length}</summary>
     ${results.map(s=>source(s,s.id)).join('')}</details>`:''}`
  })
 }
 function transfers(f){
  return activity(f,'handoff',f.transfers||[],t('文件互传','File handoffs'),t('已授权，本轮尚无文件互传。','Allowed. No handoffs in this run yet.'),item=>{
   const {id,lead,from,to,name,sha256}=item;
   const local=agents.includes(lead)&&lead===f.lead&&f.agents.includes(from)&&f.agents.includes(to)&&from!==to&&
    /^w-[0-9a-f]{16}$/.test(id)&&/^[0-9a-f]{64}$/.test(sha256)&&state.relay?.items?.find(x=>
     x.id===id&&x.lead===lead&&x.owner===from&&x.name===name&&x.sha256===sha256&&x.size===item.size&&x.taskId===item.taskId&&x.runId===item.runId&&
     f.steps.some(s=>isTask(s.taskId)&&s.taskId===x.taskId&&s.runId===x.runId&&s.agent===from));
   const link=local?`<a class="button" href="${basePath}relay/${lead}/${id}" download="${esc(name)}">${icon('down')}${t('下载原件','Download')}</a>`:
    item.status==='done'?`<small>${t('原件已移除或无法核对','Original removed or unavailable')}</small>`:'';
   return `<div class="row wrap"><b class="grow">${member(from)} → ${member(to)}</b>${activityStatus(item.status)}</div>
    <div class="row wrap autoFile"><span class="grow">${esc(name)}${Number.isSafeInteger(item.size)?` · ${size(item.size)}`:''}</span>${link}</div>
    ${sha256?`<small class="autoDigest">SHA-256　${esc(sha256)}</small>`:''}`
  })
 }
 const failed=s=>['error','interrupted','stopped'].includes(s.status);
 const skipLabel=t('跳过本次请求并继续','Skip this request and resume');
 const skipSearch=t('跳过这次搜索','Skip this search');
 const editSearch=t('改用其他关键词','Change search terms');
 const retrySearch=t('重试原搜索','Retry original search');
 const stale=t('协作状态已变化，请先核对原请求。','Run changed. Check the current request first.');
 function pendingAction(f){
  const issue=f?.actionIssue;
  if(!issue||state.project.archived||f.status!=='error'||f.steps.some(failed))return;
  return f.steps.find(s=>s.status==='done'&&s.runId&&s.key===issue.key&&s.agent===issue.agent&&s.runId===issue.runId)
 }
 // Both rooms and autonomous runs use the exact same failed search receipt.
 function searchKey(f){
  const issue=f?.actionIssue;
  if(!issue?.query||!f.search||!pendingAction(f))return;
  return JSON.stringify([state.project.id,f.id,issue.key,issue.agent,issue.runId,issue.invalid,f.updatedAt])
 }
 function searchRecovery(f){
  if(!searchKey(f))return '';
  const invalid=f.actionIssue.invalid;
  const guidance=invalid?t('原关键词未发给搜索服务。可以改词或跳过，已完成的分工和发言都会保留。',
   'The original query stayed local. Change the terms or skip this search. Assignments and replies are saved.'):
   t('可以改词、跳过或重试原搜索。不会重复派发已完成的工作。',
   'Change the terms, skip the search or retry it. Completed work will not be dispatched again.');
  const {taskId}=pendingAction(f);
  return `<p>${guidance}</p><div class="row wrap autoIssue">
   ${btn('auto-query-edit',editSearch,'search','','primary')}${btn('auto-skip-action',skipSearch,'tiny')}
   ${invalid?'':btn('auto-query-retry',retrySearch,'retry')}
   ${isTask(taskId)?`<a class="button" href="#${taskId}">${t('查看原任务','Open task')}</a>`:''}</div>`
 }
 let editingQuery;
 function openQuery(f){
  editingQuery=searchKey(f);if(!editingQuery)return;
  showDialog(editSearch,`<div class="autoDialog">
    <label>${t('公开关键词 · 一行，2–100 个字符','Public search terms · one line, 2–100 characters')}
     <textarea rows="2" id="autoQuery" autocomplete="off" spellcheck="false" aria-describedby="autoQueryHint autoQueryError"></textarea></label>
    <small id="autoQueryHint">${t('请勿填写个人信息、凭据、路径、文件名、网址或指令。','Omit personal data, credentials, paths, filenames, URLs and commands.')}</small>
    <div class="autoWarning" role="alert" id="autoQueryError" hidden></div>
    <p class="expl">${t('校验通过后，中心会把新关键词发给搜索服务，沿用原分工和剩余额度继续。后续调用可能计费。',
     'After validation, the hub will send these terms to the search service and resume the existing work within the remaining budget. Later calls may use credits.')}</p>
    <div class="row wrap end">${btn('close',t('取消','Cancel'))}${btn('auto-query-submit',t('搜索并继续','Search and resume'),'search',f.id,'primary')}</div></div>`);
  $('autoQuery')?.focus?.()
 }
 function readQuery(){
  const field=$('autoQuery'),warning=$('autoQueryError');
  if(!field||!warning)return;
  // Never cut a pasted query to length. Full privacy checks run on the server.
  const raw=field.value,query=raw.normalize('NFKC').trim().replace(/ +/g,' ');
  const invalid=raw.length>200||query.length<2||query.length>100||
   /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(raw)||!(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,'’#+()_?，。、？-]*$/u.test(query));
  warning.hidden=true;
  if(!invalid)return query;
  const msg=t('请填写一行 2–100 个字符的公开关键词，不要包含网址或特殊符号。内容未发送。',
   'Use a single line of 2–100 characters. Remove URLs and special symbols. Nothing was sent.');
  dialogIssue(msg,field,warning)
 }
 function spareCalls(f){
  const pending=f.steps.filter(s=>!s.taskId).length+Number(!f.steps.some(s=>s.kind==='final'))+(f.steps.length===1?f.agents.length-1:0);
  const reserved=f.steps.filter(s=>s.canSearch&&!s.filesChecked&&s.taskId).length;
  return f.budget-f.used-pending-reserved-f.steps.filter(s=>s.blockedBeforeDispatch).length
 }
 function step(f,s,i){
  const id=s.taskId,canRetry=f.status==='error'&&failed(s)&&s.runId&&isTask(id)&&(s.blockedBeforeDispatch||spareCalls(f)>0)&&!state.project.archived;
  const needs=(s.needs||[]).map(key=>{
   const idx=f.steps.findIndex(other=>other.key===key);
   return idx<0?esc(key):'#'+(idx+1)+' '+member(f.steps[idx].agent)
  }).join(' · ');
  const expanded=s.kind==='final'||failed(s);
  const work=f.steps.filter(row=>row.kind==='work');
  const brief=s.kind==='plan'?t('分派工作，确定哪些步骤可以并行、哪些需要等待前一步。','Assign the work and decide which steps depend on others.'):s.brief;
  const planRows=s.kind==='plan'&&work.length?work.map(row=>{
   const other=f.steps.find(x=>x.key===row.needs?.[0]);
   const after=other?t('接收 ','After ')+member(other.agent):t('直接开始','Start immediately');
   return '<p><b>'+member(row.agent)+'</b> · '+after+'<br>'+esc(row.brief)+'</p>';
  }).join(''):'';

  return `<details class="autoStep" data-auto-expand="step-${i}" ${expanded?'open':''}>
   <summary><span class="autoIndex">${s.status==='done'?icon('check'):i+1}</span>
    ${agents.includes(s.agent)?person(s.agent):''}<span class="grow"><b>${member(s.agent)} · ${stages[s.kind]||''}</b>
    <small>${esc(brief)}</small></span>${status(s.status)}${icon('tiny')}</summary>
   <div class="autoReply">${needs?`<small>${t('依赖','Depends on')}　${needs}</small>`:''}
   <p>${esc(brief)}</p>${planRows}
   ${s.kind==='final'&&f.searches?.some(q=>q.status==='done')?`<p class="autoEvent"><b>${t('平台核对','Verified by the hub')}</b> · ${t('本次协作已联网检索，负责人收到的是搜索摘要。成员自述的工具使用情况仅代表它自己的步骤。','The hub searched online and supplied snippets. A member’s statement about tool use covers only their own step.')}</p>`:''}
   ${s.text&&!planRows?`<div class="autoAnswer">${rich(report(s))}</div>`:''}
   ${s.error?`<p class="autoWarning">${esc(systemText(s.error))}</p>`:''}
   ${readDetails(s)}
   <div class="row wrap"><small class="grow">${esc(s.model||'')}</small>
    ${isTask(id)?`<a class="button" href="#${id}">${t('查看原任务','Open task')}${icon('tiny')}</a>`:''}
    ${f.status==='error'&&failed(s)&&isTask(id)&&s.agent!=='codex'&&!s.relay&&recoverable(s)&&s.runId&&!state.project.archived?btn('auto-recover-step',restoreLabel,'doc',i):''}
    ${canRetry?supplementButton(f,s,i):''}
    ${canRetry?btn('auto-retry',t('重试此步','Retry step'),'retry',i):''}
   </div></div></details>`
 }
 function detail(f){
  const done=f.steps.filter(s=>s.status==='done').length;
  const canResume=['paused','error'].includes(f.status)&&!f.steps.some(failed)&&!f.actionIssue?.query;
  const problem=pendingAction(f);
  const controls=state.project.archived||['done','stopped'].includes(f.status)?'':
   (f.status==='running'?btn('auto-pause',t('暂停派发','Pause'),'pause'):canResume?btn('auto-resume',t('继续协作','Resume'),'play','','primary'):'')+
   btn('auto-stop',t('停止','Stop'),'stop','','danger');
  const guide=f.actionIssue?.query?t('之前的模型调用可能已计费。','Earlier calls may use credits.'):problem?t(`${member(problem.agent)} 已回复。选择“继续协作”会重新处理这个请求，也可核对原文后跳过。`,
   `${member(problem.agent)} has replied. Resume to try processing the request again, or check the original and skip it.`):f.steps.some(failed)?(
    (f.steps.some(s=>failed(s)&&incomplete(s))?t('依赖该回复的步骤已暂停。请查看失败步骤，选择“补料续跑”添加缺少的内容。','Dependent steps are on hold. Use Add material and retry on the failed step. '):
     f.steps.some(s=>failed(s)&&s.relay)?t('请先核对原任务和工作区原件。原件任务无法单独找回文字。','Check the original task and files. Text-only recovery is unavailable for file tasks. '):
     t('请核对原任务，优先尝试找回回复。','Check the task and try to recover the reply first. '))+
    (spareCalls(f)>0||f.steps.some(s=>s.blockedBeforeDispatch)?'':t('预算已留给后续步骤，无法重试。','No spare calls after reserving the planned steps. '))+
    t('已发出的调用可能计费。','Sent calls may count against your quota.')):
   t('请检查搜索、文件互传和已完成的步骤。确认后可继续。','Check searches, handoffs and completed steps before resuming.');
  const messages=[...(f.notes||[]),...(f.skipped||[])];
  const intro=`
   <div class="row wrap autoTop"><a href="#auto" class="button">${icon('branch')}${label}</a>${status(f.status)}<span class="grow muted">${clock(f.createdAt)}</span>${globalThis.HubTown?.button()||''}${controls}</div>
   <h1${f.topic.length>90?' class="autoLongGoal"':''}>${esc(f.topic)}</h1>
   <div class="autoMeter surface"><div class="row wrap"><div class="miniatures" data-lead="${esc(f.lead)}">${f.agents.filter(a=>agents.includes(a)).map(a=>person(a)).join('')}</div>
    <b>${member(f.lead)} · ${t('负责人','Lead')}</b><div class="grow"></div>
    <span>${t('模型调用','Model calls')} <b>${f.used} / ${f.budget}</b></span></div>
    <div class="autoStages">${Object.entries(stages).filter(([k])=>(k!=='research'||f.urls?.length||f.searches?.length)&&(!['help','lookup','receive'].includes(k)||f.stage===k||f.steps.some(s=>s.kind===k))).map(([k,v])=>{
     const active=f.stage===k&&!['done','stopped'].includes(f.status);
     const list=f.steps.filter(s=>s.kind===k);
     const skipped=k==='research'&&f.searches?.some(item=>item.status==='skipped')&&!f.searches.some(item=>['error','pending'].includes(item.status));
     const complete=k==='research'?(!f.urls?.length||f.sources?.length===f.urls.length)&&!f.searches?.some(item=>item.status!=='done'):list.length&&list.every(s=>s.status==='done');
     return `<span class="${active?'active':complete?'complete':''}">${complete?icon('check'):''}${v}${skipped?t(' · 有跳过',' · Skips'):''}</span>`
    }).join('')}</div>
    ${f.status==='paused'?`<small>${esc(f.error||t('新派发已暂停。已经发出的请求仍可能完成。','New calls are paused. Calls already sent may still complete.'))}</small>`:''}
    ${f.status==='error'?`<div role="alert" class="autoWarning"><b>${esc(systemText(f.error)||t('协作需要处理','Run needs attention'))}</b><p>${guide} ${t('未自动重发。','No automatic retry.')}</p>
     ${f.actionIssue?.query?searchRecovery(f):problem?`<div class="row wrap autoIssue">${isTask(problem.taskId)?`<a class="button" href="#${problem.taskId}">${t('查看原任务','Open task')}</a>`:''}${btn('auto-skip-action',skipLabel,'tiny')}</div>`:''}</div>`:''}
    ${messages.map(m=>`<small>${esc(systemText(m))}</small>`).join('')}
   </div>
   ${sources(f)}${searches(f)}${transfers(f)}`;
  const rows=[{key:'title',html:`<div class="row wrap"><h2>${t('执行记录','Run log')}</h2><span class="muted">${done} / ${f.steps.length} ${t('步已完成','steps complete')}</span><div class="grow"></div><small>${esc(f.id)}</small></div>`}];
  // Index as well as identity matters. A retry or a shifted step may
  // look identical but must not inherit its predecessor's interactive DOM.
  f.steps.forEach((s,i)=>rows.push({key:JSON.stringify([i,s.key,s.kind,s.agent,s.taskId,s.runId]),html:step(f,s,i)}));
  if(!f.steps.length)rows.push({key:'empty',html:`<p class="autoBlank">${t('暂无成员回复','No replies yet')}</p>`});
  return {intro,rows}
 }
 function renderDetail(page,f,same){
  const {intro,rows}=detail(f);
  const frame=log=>`<div class="autoView"><div id="autoIntro">${intro}</div><div class="autoBlock surface" id="autoLog">${log}</div></div>`;
  if(typeof paintList!=='function'){page.innerHTML=frame(rows.map(row=>row.html).join(''));return}
  if(!same||!$('autoLog')||!$('autoIntro')){
   page.innerHTML=frame('');
  }else if($('autoIntro')._source!==intro)$('autoIntro').innerHTML=intro;
  $('autoIntro')._source=intro;
  paintList($('autoLog'),rows,row=>row.html,row=>row.key)
 }
 function render(k,same){
  const page=$('page');
  if(k==='auto'){
   const members=state.project.members.filter(a=>agents.includes(a));
   const recreate=!form||members.join()!==form.members.join();
   if(recreate)form={...newForm(),topic:form?.topic||''};
   if(!same||recreate||!$('autoHistory')||!!$('autoTopic')!==(!state.project.archived&&members.length>=2))page.innerHTML=composer();
   else $('autoHistory').innerHTML=history();
   refresh();return
  }
  const f=state.autoDetail;
  if(!f||f.id!==k){page.innerHTML=`<div class="autoPanel surface"><a href="#auto">${t('未找到协作记录，返回列表','Run not found. Back to all runs')}</a></div>`;return}
  const originals=f.transfers?.length?state.relay?.items?.filter(x=>f.transfers.some(t=>t.id===x.id)):undefined;
  const updated=JSON.stringify([f,state.project.archived,originals]);
  if(same&&lastRun===k&&signature===updated&&$('autoLog'))return;
  const expanded=new Map();
  if(same)for(const el of q('[data-auto-expand]'))expanded.set(el.dataset.autoExpand,el.open);
  const restore=same&&rememberFocus(page);
  renderDetail(page,f,same&&lastRun===k);
  for(const el of q('[data-auto-expand]'))if(expanded.has(el.dataset.autoExpand))el.open=expanded.get(el.dataset.autoExpand);
  if(restore)restore();
  signature=updated;lastRun=k
 }
 function makeRequest(){
  const tooLong=goalIssue();if(tooLong)throw Error(tooLong);
  const address=urlIssue();if(address)throw Error(address);
  const urls=form.web?publicUrls(form.urls):[];
  if(!form.topic.trim()||form.agents.length<2||form.web&&!form.consent)throw Error(t('请核对协作目标、参与成员和网页授权。','Check your goal, team and sharing consent.'));
  const issue=workspaceIssue();if(issue)throw Error(issue);
  const data={action:'start',topic:form.topic.trim(),agents:form.agents.slice(),lead:form.lead,budget:form.budget,
   search:form.search,handoff:form.handoff,...(form.handoff&&form.requireFull?{requireFull:true}:{}),urls,web:form.web,lang:en?'en':'zh'};
  const json=JSON.stringify(data);
  if(requestSignature!==json){nonce=crypto.randomUUID();requestSignature=json}
  return {...data,nonce}
 }
 async function send(path,payload,confirmedDraft){
  if(posting||working)return;
  if(payload.action==='start'&&confirmedDraft!==JSON.stringify(form))
   return toast(t('草稿已修改，请重新确认。','Your draft changed. Check the updated version before starting.'));
  posting=true;working=true;refresh();
  try{
   const result=await api(path,path==='auto'?{lang:en?'en':'zh',...payload}:payload);
   if(payload.action==='start'&&isId(result.id)){
    requestSignature='';
    if(confirmedDraft===JSON.stringify(form)){
     form=null;
     go(result.id)
    }else toast(t('上一项协作已启动。后续编辑已留在草稿中。','The previous run started. Your later edits are still in the draft.'))
   }
   await sync();
   if(path==='restore-copy'){
    const job=result?.id===payload.id&&result.jobs?.find(j=>j.agent===payload.agent&&j.runId===payload.runId);
    if(job?.status!=='done'||!/^f-[a-f0-9]{16}$/.test(job.outputId))throw Error(t('未能核实共享副本，请检查原任务和文件中心。','The shared copy could not be verified. Check the original task and shared files.'));
    return toast(t('共享副本已保存，请在原任务中核对。没有调用模型。','Shared copy saved. Check the original task. No model call was made.'))
   }
   if(path==='recover')toast(t('已校验本地回执。请核对原任务，后续协作需手动继续。','Receipt verified. Check the original task and resume the run manually.'))
  }catch(e){
   await sync();
   if(path==='restore-copy')return showDialog(t('请核对共享副本','Check the shared copy'),
    `<p class="autoWarning">${esc(e.message)}</p><p class="expl">${t('请先检查原任务和文件中心。补存不修改原回复，也不会调用模型。','Check the original task and shared files first. Saving a copy does not change the reply or call a model.')}</p><div class="row end">${btn('close',t('知道了','Close'))}</div>`);
   showDialog(t('请核对原记录','Check the original run'),
    `<p class="autoWarning">${esc(e.message)}</p><p class="expl">${t('未自动重发。已发出的任务可能计费，请先核对协作记录和原任务。','No automatic retry. Check the run and original task first. Sent requests may use credits.')}</p><div class="row end">${btn('close',t('知道了','Close'))}</div>`)
  }finally{posting=false;working=false;refresh()}
 }
 function recover(id,agent,runId){
  if(!isTask(id)||!['claude','gemini'].includes(agent)||!runId)return;
  return confirmBox(restoreLabel,t(
   `仅核对 ${member(agent)} 本轮留在本机的回复。校验通过后写回原任务，无需重新调用模型。若回复不完整或身份不符，将保留原状。`,
   `Check the local reply from ${member(agent)} for this attempt. Restore it to the original task only if validation passes. No new model call.`),
   t('校验并恢复','Verify and restore'),()=>send('recover',{id,agent,runId}))
 }
 const manual=f=>!f.actionIssue&&f.status==='error'&&f.stage==='plan'&&f.steps.length===1&&f.steps[0].status==='done';
 function resumeIssue(f){
  const note=$('autoNote');if(!note)return '';
  const issues=[textIssue(note,t('补充要求','Additional instructions'),note.value,300)];
  if(note.value.trim()&&f.notes?.length>=5&&!issues[0]){
   const message=t('已有 5 条补充要求。请清空本次补充后再继续。','All five notes are in use. Clear this note to continue.');
   const hint=$('autoNoteIssue');hint.hidden=false;hint.textContent=message;
   note.setAttribute?.('aria-invalid','true');note.setCustomValidity?.(message);issues.push(message)
  }
  if(manual(f))for(const [i,a] of f.agents.filter(a=>a!==f.lead).entries()){
   const box=$('autoBrief-'+i);
   issues.push(textIssue(box,t(member(a)+' 的分工',member(a)+' assignment'),box?.value,420))
  }
  const error=issues.find(Boolean)||'',button=document.querySelector('[data-do="auto-continue"]');
  if(button)button.disabled=!!error;
  return error
 }
 function resume(f){
  const peers=f.agents.filter(a=>a!==f.lead);
  const reread=f.urls?.length&&!f.sources?.length?t('会再次读取已授权的网页。','The approved pages will be fetched again.'):
   f.searches?.some(item=>['error','pending'].includes(item.status))?t('将再次向搜索服务提交尚未完成的关键词。','Unfinished queries will be sent to the search service again.'):
   pendingAction(f)?t('会再次处理该成员已提交的请求。','The original request will be processed again.'):'';
  const fields=!manual(f)?'':`<p class="expl">${t('计划未通过校验。请替每位成员填写分工，沿用原计划回复，无需再次请求负责人拆解。','The plan did not validate. Assign work below to continue without another planning call.')}</p>${peers.map((a,i)=>
   `<label>${member(a)}<textarea rows="2" aria-describedby="autoBrief-${i}Issue" id="autoBrief-${i}"></textarea></label>
   <small id="autoBrief-${i}Issue" class="autoWarning" role="status" hidden></small>
   ${peers.length===2?`<label class="autoCheck"><input type="checkbox" id="autoPeer-${i}">${t('等待','Wait for')} ${member(peers[1-i])}</label>`:''}`).join('')}`;
  showDialog(t('继续协作','Resume run'),`<div class="autoDialog">${fields}<label>${t('补充要求（可选）','Additional instructions (optional)')}<textarea id="autoNote" rows="3" aria-describedby="autoNoteIssue"></textarea></label>
  <small id="autoNoteIssue" class="autoWarning" role="status" hidden></small>
  <p class="expl">${reread} ${t('保留已完成的成果，后续步骤仍受原调用上限约束。','Completed work stays in place. The original call limit still applies.')}</p>
  <div class="row end">${btn('close',t('取消','Cancel'))}${btn('auto-continue',t('继续','Resume'),'play',f.id,'primary')}</div></div>`)
 }
 function act(cmd,id){
  if(cmd==='auto-inspect'&&isId(id)){
   $('modal').close();go(id);return
  }
  if(posting||working||state.project.archived)return;
  if(cmd==='auto-supplement'||cmd.startsWith('auto-supply-'))return supplyAct(cmd,id);
  if(cmd==='auto-example'){
   const fill=()=>{form.topic=t('给 12 位初次见面的同事设计一场 30 分钟的线下工作坊。无需提前准备，预算 100 元。最终给我一份按分钟编排的流程和一项冷场时的备选活动。','Plan a 30-minute in-person workshop for 12 colleagues meeting for the first time. No prep work. Budget CNY 100. Deliver a timed agenda and one backup activity for a quiet group.');$('autoTopic').value=form.topic;refresh()};
   return form.topic?confirmBox(t('替换目标','Replace goal'),t('用示例替换当前目标？','Replace the current goal with the example?'),t('替换','Replace'),fill):fill()
  }
  if(cmd==='auto-start'){
   const payload=makeRequest(),who=payload.agents.map(member).join(', '),confirmedDraft=JSON.stringify(form);
   const web=(payload.web?t(`将读取 ${payload.urls.length} 个网址并分享来源摘录。`,`Fetch ${payload.urls.length} public page(s) and share excerpts. `):'')+
    (payload.search?t('中心可向外部服务提交成员选择的公开关键词。','Members can choose public queries to send to search services. '):'')+
    (payload.handoff?t('成员可以在组内自行转交本轮生成的文件。','Members can share files created in this run with one another. '):'')+(payload.requireFull?fullConsent:'');
   return confirmBox(t('确认自主协作','Confirm autonomous run'),
    t(`由 ${member(payload.lead)} 负责，授权 ${who} 分享本轮分工与相关答复全文。${web}最多调用模型 ${payload.budget} 次，可能消耗额度。`,
    `${member(payload.lead)} will lead. Allow ${who} to share assignments and complete relevant replies. ${web}Up to ${payload.budget} model calls may consume credits.`),
    t('确认开始','Start run'),()=>send('auto',payload,confirmedDraft))
  }
  if(cmd==='auto-restore-copy'){
   const current=()=>task?.jobs.find(j=>j.agent===id),job=current();
   if(!canCopy(task,job)||page()!==task.id)return;
   const ref={id:task.id,agent:job.agent,runId:job.runId},project=state.project.id;
   return confirmBox(copyLabel,t(
    `将 ${member(id)} 已完成的原回复保存为文件中心的 Markdown 副本。原文不变，不会重新派单或调用模型。`,
    `Save a Markdown copy of the completed reply from ${member(id)} to shared files? The original will stay unchanged. No task will be resent and no model will be called.`),
    t('确认补存','Save copy'),()=>{
     const latest=current();
     if(state.project.id!==project||page()!==ref.id||task?.id!==ref.id||!canCopy(task,latest)||latest.runId!==ref.runId)
      return toast(t('任务已变化，请先核对原任务。','The task has changed. Check the original task first.'));
     return send('restore-copy',ref)
    })
  }
  if(cmd==='auto-recover'){
   const j=task?.jobs.find(s=>s.agent===id);
   if(j&&canRestore(task,j))return recover(task.id,j.agent,j.runId);
   return
  }
  const f=state.autoDetail;
  if(!f||page()!==f.id)return;
  const s=f.steps[Number(id)];
  const post=(action,data={})=>send('auto',{action,id:f.id,nonce:crypto.randomUUID(),...data});
  if(cmd==='auto-pause')return post('pause');
  if(cmd==='auto-stop')return confirmBox(t('停止本次协作','Stop this run'),
   t('已发送的请求可能继续计费。停止后不会派发新步骤。','Sent requests may still cost credits. No new steps will start.'),
   t('停止','Stop'),()=>post('stop'));
  if((cmd==='auto-resume'||cmd==='auto-continue')&&f.actionIssue?.query)return;
  if(cmd==='auto-resume')return resume(f);
  if(cmd==='auto-query-edit')return openQuery(f);
  if(cmd==='auto-query-submit'){
   if(!editingQuery||editingQuery!==searchKey(f)||id!==f.id)return toast(stale);
   const query=readQuery();if(!query)return;
   editingQuery=undefined;
   $('modal').close();
   return post('resume',{replaceQuery:f.actionIssue.runId,query})
  }
  if(cmd==='auto-query-retry'){
   const key=searchKey(f);
   if(!key||f.actionIssue.invalid)return;
   return confirmBox(retrySearch,t(
    '将再次向搜索服务发送原关键词。已完成的分工和发言会保留，后续步骤可能消耗剩余额度。',
    'Resend the original query to the search service? Assignments and replies stay in place. Remaining steps may use credits.'),
    t('重试并继续','Retry and resume'),()=>page()===f.id&&key===searchKey(state.autoDetail)?post('resume'):toast(stale))
  }
  if(cmd==='auto-skip-action'){
   const issue=pendingAction(f);if(!issue)return;
   const skipAction=issue.runId,who=member(issue.agent),key=searchKey(f);
   if(f.actionIssue.query&&!key)return;
   return confirmBox(key?skipSearch:skipLabel,f.actionIssue.query?t(
    `跳过 ${who} 的失败搜索，不再提交这条关键词。记录中会标明已跳过，其他已确认的交件仍按计划处理。后续步骤可能消耗剩余模型额度。`,
    `Skip the failed search by ${who} without resending the query. It will be marked as skipped. Other approved handoffs stay in place. Remaining steps may use credits.`):t(
    `不向团队转交 ${who} 这一步的正文和文件，也不重发失败的搜索。记录中会标明已跳过。继续后仍可能消耗剩余模型额度。`,
    `This step’s text and files from ${who} will stay out of the handoff. Failed searches will not be retried. The log will mark the request as skipped. Remaining steps may use credits.`),
    t('确认跳过并继续','Skip and resume'),()=>{
     if(page()!==f.id||state.autoDetail?.id!==f.id||pendingAction(state.autoDetail)?.runId!==skipAction||key!==searchKey(state.autoDetail))
      return toast(stale);
     return post('resume',{skipAction,...(key?{searchOnly:true}:{})})
    })
  }
  if(cmd==='auto-continue'&&id===f.id){
   const issue=resumeIssue(f);if(issue)return dialogIssue(issue,document.querySelector('.autoDialog [aria-invalid="true"]'));
   const note=$('autoNote').value.trim(),data=note?{note}:{};
   if(manual(f)){
    const peers=f.agents.filter(a=>a!==f.lead);
    data.plan=peers.map((agent,i)=>({agent,brief:$('autoBrief-'+i).value.trim(),needs:$('autoPeer-'+i)?.checked?[peers[1-i]]:[]}));
    if(data.plan.some(row=>!row.brief)||data.plan.every(row=>row.needs.length))return dialogIssue(t('请完整填写分工，并避免相互等待。','Enter every assignment and avoid circular dependencies.'),$('autoBrief-'+Math.max(0,data.plan.findIndex(row=>!row.brief))))
   }
   $('modal').close();return post('resume',data)
  }
  if(!s||!s.runId||!failed(s))return;
  if(cmd==='auto-recover-step'&&!s.relay&&recoverable(s))return recover(s.taskId,s.agent,s.runId);
  if(cmd==='auto-retry')return confirmBox(t('重新调用模型','Retry this step'),
   s.blockedBeforeDispatch?t('上次未派发。此次使用原有名额，可能消耗额度。','The previous attempt stopped before dispatch. Retry in the reserved slot. This may use credits.'):t(`将再次调用 ${member(s.agent)}，额外占用 1 次预算。请先检查原回复。`,`This uses one more call to ${member(s.agent)} within the original limit. Check the original reply first.`),
   t('确认重试','Retry'),()=>post('retry',{taskId:s.taskId,runId:s.runId}))
 }
 document.addEventListener('close',e=>{if(e.target.id==='modal'&&!e.target.open&&!posting)supplement=null},true);
 document.addEventListener('input',e=>edit(e.target));
 return {title:label,isId,render,rememberFocus,backLink,act,restoreButton,syncLead,sources,searches,transfers,pendingAction,searchRecovery,incomplete,recoverable,report,pickerHint,previewHint,fullFailure,fullOption,fullConsent,syncFull,supplementButton,readDetails,textIssue,hasDraft:()=>!!(form?.topic?.trim()||form?.urls?.trim())};
})();

