'use strict';
const locale=require('./cli-en.cjs');
const {randomUUID}=require('node:crypto');

// --after acknowledges messages already seen. Unlike --message, it must
// never point beyond the transcript, even if the caller also wants to wait.
function checkCursor(row,opt,need,valid){
 if(opt.after===undefined)return;
 valid(Array.isArray(row.messages));
 const latest=row.messages.length;
 need(Number(opt.after)<=latest,locale.ui(
  `--after 超过当前最新消息号 ${latest}。从 ${latest} 等待后续消息，或从 0 重新读取。`,
  `--after exceeds the latest message number (${latest}). Use ${latest} for new messages or 0 to read from the start.`
 ),'flow '+row.id+' --after '+latest)
}

// Explicit transcript reads expose only the requested shared messages.
// A group can contain long posts. Keep each page bounded and resumable.
function chatReceipt(out,row,opt,need,valid){
 const messages=row.messages;
 valid(Array.isArray(messages)&&messages.every((m,i)=>m?.id===i+1&&typeof m.author==='string'&&typeof m.text==='string'));
 const latest=messages.at(-1)?.id||0;
 Object.assign(out,{mode:'chat',latest});
 if(row.activeAgent)out.activeAgent=row.activeAgent;
 if(row.finishRequested)out.finishRequested=true;
 if(row.endReason)out.endReason=row.endReason;
 const select=({id,author,text,replyTo,mention,kind,agreement})=>({id,author,text,
  ...(agreement?{agreement:true}:{}),
  ...(replyTo?{replyTo}:{}),...(mention?{mention}:{}),...(kind&&kind!=='message'?{kind}:{})});
 if(opt.message){
  const m=messages[Number(opt.message)-1];
  if(!m&&(['paused','error'].includes(row.status)||opt.wait&&row.status==='running'))return;
  need(m,locale.ui('没有这条群消息，请核对消息序号。','Message not found. Check its number.'),'flow '+row.id);
  out.message=select(m)
 }else if(opt.after){
  const after=Number(opt.after);
  const batch=[];
  let length=0;
  for(const message of messages.slice(after,after+5)){
   if(batch.length&&length+message.text.length>12000)break;
   batch.push(select(message));length+=message.text.length;
  }
  out.messages=batch;out.cursor=batch.at(-1)?.id??after;
  if(out.cursor<latest)out.hasMore=true
 }else if(row.status==='done'){
  const summary=messages.findLast(m=>m.kind==='summary');
  valid(summary?.text.trim());
  out.text=summary.text
 }
}
async function run({cmd,pos,opt,files,requestId,nonce,project,api,valid,need,wait,timeout,progress,signal}){
 const lang=locale.english()?'en':'zh';
 if(cmd==='restore-copy'){
  const [id,agent,runId]=pos;
  const task=await api('/api/restore-copy',{id,agent,runId,lang});
  const job=task?.jobs?.find(j=>j.agent===agent&&j.runId===runId);
  valid(task?.id===id&&job?.status==='done'&&/^f-[0-9a-f]{16}$/.test(job.outputId));
  return {id,agent,runId,sent:false,outputId:job.outputId}
 }
 if(cmd==='recover'){
  const [id,agent,runId]=pos;
  const task=await api('/api/recover',{id,agent,runId,lang});
  const j=task.jobs.find(j=>j.agent===agent&&j.runId===runId);
  valid(j&&j.status==='done');
  return {id,agent,runId,sent:false,outputId:j.outputId,text:j.text};
 }
 const starting=cmd==='chat'||cmd==='auto';
 const messagesOnly=!!(opt.after||opt.message);
 let row;
 if(starting){
  const agents=pos[0].split(','),lead=opt.lead||process.env.AI_HUB_LEAD||agents[0];
  const urls=files.map(([,url])=>url);
  if(cmd==='auto')need(agents.includes(lead)&&agents.length>=2&&agents.length<=3&&urls.length<=3&&/^[4-9]$/.test(opt.budget??'6'),
   locale.ui('请核对主成员、人数、网页及调用上限。','Check lead, members, URLs and call limit.'),'help auto');
  row=await api('/api/auto',{action:'start',nonce,topic:pos[1],lead,agents,
   ...(cmd==='chat'?{mode:'chat',...(opt.material?{material:opt.material}:{})}:{urls,web:urls.length>0}),
   search:opt.search===true,handoff:opt.handoff===true,...(opt['require-full']?{requireFull:true}:{}),
   budget:Number(opt.budget??(cmd==='chat'?7:6)),lang});
 }else{
  const resolution=opt['replace-query']?{replaceQuery:opt['replace-query'],query:opt.query}:
   opt['skip-search']?{skipAction:opt['skip-search'],searchOnly:true}:null;
  const action=resolution?'resume':['pause','resume','stop','say','finish'].find(k=>opt[k]);
  row=action?await api('/api/auto',{action,id:pos[0],nonce:nonce||randomUUID(),note:opt.note,lang,...resolution,
   ...(opt.say?{text:opt.say}:{}),...(opt['reply-to']?{replyTo:Number(opt['reply-to'])}:{})}):
   await api(nonce?'/api/auto-request/'+nonce:'/api/auto/'+pos[0]);
 }
 valid(/^a-[a-f0-9]{16}$/.test(row?.id)&&Array.isArray(row.steps)&&(starting||!pos[0]||row.id===pos[0]));
 const id=row.id,path='/api/auto/'+id;
 const chat=row.mode==='chat';
 if(cmd==='chat'||opt.say||opt.finish)valid(chat);
 if(messagesOnly)need(chat,locale.ui('仅群聊支持按消息序号查询。','Message numbers are only available for group chats.'),'help flow');
 checkCursor(row,opt,need,valid);
 const watch=starting?!opt['no-wait']:!!opt.wait;
 const end=Date.now()+timeout;
 const waiting=entry=>entry.status==='running'&&(!messagesOnly||
  (entry.messageCount??entry.messages?.length??0)<(opt.message?Number(opt.message):Number(opt.after)+1));
 if(watch&&waiting(row)){
  let last;
  while(Date.now()<end){
   await wait(Math.min(1200,Math.max(end-Date.now(),0)),undefined,{signal});
   const p=await api(path+'/status');
   valid(p.id===id);
   const note={id,status:p.status,stage:p.stage,used:p.used,currentIds:p.currentIds,
    ...(chat?{activeAgent:p.activeAgent,latest:p.messageCount}:{})};
   if(opt.progress&&JSON.stringify(note)!==last)progress?.(note);
   last=JSON.stringify(note);
   if(!waiting(p))break;
  }
  row=await api(path);valid(row.id===id&&(!chat||row.mode==='chat'));
  checkCursor(row,opt,need,valid);
 }
 const {status,stage,used,budget,steps,skipped}=row;
 const result={id,requestId,status,stage,used,budget,url:'http://127.0.0.1:48733/?project='+project+'#'+id};
 if(opt.full)Object.assign(result,row);
 else{
  if(chat)chatReceipt(result,row,opt,need,valid);
  else{
   result.steps=steps.map(s=>[s.agent,s.kind,s.status,s.taskId]);
   if(status==='done')result.text=steps.find(s=>s.kind==='final')?.text;
  }
  if(!messagesOnly){
   if(row.sources?.length)result.sources=row.sources.map(s=>s.url);
   if(row.search)result.search=true;
   if(row.handoff)result.handoff=true;
   if(row.searches?.length)result.searches=row.searches.map(({agent,query,status,provider,results,error,replaced,blockedOriginal,cached})=>
    ({agent,query,status,provider,...(replaced?{replaced:true}:{}),...(blockedOriginal?{blockedOriginal:true}:{}),...(cached?{cached:true}:{}),urls:results?.map(s=>s.url),error:error||undefined}));
   if(row.transfers?.length)result.transfers=row.transfers.map(({from,to,name,id,status,error})=>
    ({from,to,name,id,status,error:error||undefined}));
  }
  if(skipped?.length)result.skipped=skipped;
 }
 if(row.requireFull)result.requireFull=true;
 if(!opt.full&&!messagesOnly){
  const checked=steps.filter(s=>s.readEvidence?.length).map(s=>({agent:s.agent,taskId:s.taskId,readEvidence:s.readEvidence}));
  if(checked.length)result.verified=checked;
 }
 if(status!=='done'){
  if(status==='error'){
   const entries=steps.filter(s=>s.status==='error'&&s.runId&&s.taskId&&(s.blockedBeforeDispatch||s.error?.includes('材料不全')));
   if(entries.length)result.missing=entries.map(({taskId,agent,runId,blockedBeforeDispatch})=>({taskId,agent,runId,...(blockedBeforeDispatch?{blockedBeforeDispatch:true}:{})}));
  }
  if(row.error)result.error=row.error;
  if(status==='error'&&row.actionIssue)result.advice=locale.ui('请打开本次协作页面，核对原回复后再选择继续处理或跳过本次请求。勿重新派单。',
   'Open the run page and check the original reply. Choose whether to retry processing or skip this request. Do not redispatch.');
  if(status==='error'&&row.actionIssue?.query===true){
   const {agent,runId,invalid}=row.actionIssue;
   result.actionIssue={agent,runId,query:true,invalid:!!invalid};
   result.advice=locale.ui('搜索未完成。核对原单，获准后仅改词或跳过该搜索，保留原分工。不重新派单。见 help flow。','Search incomplete. Inspect this run. With approval, replace or skip only the search. Keep the assignments and do not redispatch. See help flow.');
  }
  result.next='flow '+id;
  if(status==='error'||status==='paused')result.code='ATTENTION_REQUIRED';
  if(watch&&waiting(row)){
   result.code='WAIT_TIMEOUT';
   if(opt.message)result.next+=' --message '+opt.message;
  }
 }
 if(result.hasMore||opt.after&&status==='running')result.next='flow '+id+' --after '+result.cursor;
 return result;
}
module.exports={run};
