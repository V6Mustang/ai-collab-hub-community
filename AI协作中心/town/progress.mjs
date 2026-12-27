import {Board} from './board.mjs';
import {Signals} from './feedback.mjs';
// This module only projects records already accepted by the visible task view.
// Never forward server tokens, user messages, drafts, attachment bodies or instructions.
const MODELS = {codex:'Codex', claude:'Claude', gemini:'Gemini', deepseek:'DeepSeek'};
const STATUS = new Set(['queued','running','paused','done','partial','error','interrupted','stopped']);
const STAGES = new Set(['reply','plan','ask','chat','draft','review','revise','summary','merge',
  'followup','work','help','lookup','receive','research','final','first','waiting_quota','starting','pass']);
const stages = {
  note:['补充','Update'], decision:['决定','Decision'], reply:['答复','Reply'], ask:['答复','Reply'], plan:['规划','Plan'], chat:['发言','Message'],
  draft:['提案','Proposal'], review:['评审','Review'], revise:['修订','Revision'], summary:['汇总','Summary'],
  merge:['汇总','Summary'], followup:['修改','Follow-up'], work:['执行','Work'], help:['协助','Help'],
  lookup:['查找','Lookup'], receive:['接收','Receipt'], research:['调研','Research'], final:['汇总','Summary'],
  first:['提案','Proposal'], waiting_quota:['等待名额','Waiting for capacity'], starting:['准备','Preparing'], pass:['跳过本轮','Pass']
};
const states = {
  queued:['排队中','Queued'], running:['进行中','In progress'], paused:['已暂停','Paused'], done:['已完成','Completed'],
  partial:['部分完成','Partial'], error:['待核对','Check task'], interrupted:['已中断','Interrupted'], stopped:['已停止','Stopped'],
  sent:['已投递','Sent'], waiting:['待派发','Waiting'], idle:['待命','Idle'], sleeping:['离线休息','Offline'], home:['已回家','At home']
};
function word(code,en=false){
  const row=Object.hasOwn(states,code)?states[code]:Object.hasOwn(stages,code)?stages[code]:states.error;
  return row[Number(!!en)];
}
const safeText=v=>typeof v==='string'?v:'';
const array=v=>Array.isArray(v)?v:[];
const safeStage=k=>STAGES.has(k)?k:'reply';
const safeStatus=k=>STATUS.has(k)||k==='waiting'||k==='sent'?k:'error';
const cleanName=v=>safeText(v).replace(/[\r\n\t ]+/g,' ').trim().slice(0,120).toWellFormed();
const filename=v=>cleanName(safeText(v).split(/[\\/]/).pop());
function category(output,text,image=false){
  if(image||output.some(f=>f.kind==='image'))return 2;
  if(output.some(f=>/\.(?:html?|css|[jt]sx?|cjs|mjs|py|rs|c|cpp|sql|go|java|sh)$/i.test(f.name))||
    /(?:^|\n)\s*([\x60]{3}|~~~)[\w+-]+/.test(text))return 0;
  if(/(?:^|\n)\s*(?:[-*+]\s+\[[ xX]\]|\d+[.)、]\s+|[☐☑✓]\s*)/.test(text))return 3;
  return 1;
}
function snapshot(input){
  const {type,item,connected=true,agents={},review,origin,allTasks=[],adapters=[]}=input;
  // A child task may contain a raw plan, file body or an unpublished turn.
  // Only a verified parent flow may project this work into the town.
  if(!item?.id||type==='task'&&(item.flowId||origin?.flowId))return null;
  const members=[],events=[],seen=new Map();
  const group=type==='task'&&review?.id===origin?.id&&!!origin?review:null;
  const root=group?origin:item;
  const state=group||item;
  const status=STATUS.has(state.status)?state.status:'error';
  const id=String(root.id);
  const isSessions=type==='sessions',chat=type==='flow'&&item.mode==='chat';
  function add(agent,label,preferred){
    if(!Object.hasOwn(MODELS,agent))return;
    const key=label||agent;
    if(seen.has(key))return seen.get(key);
    let slot=agent;
    if(preferred&&Board.valid(preferred)&&preferred.split('-')[0]===agent&&!members.some(m=>m.id===preferred))slot=preferred;
    else for(let j=2;members.some(m=>m.id===slot);j++)slot=agent+'-'+j;
    const peer={id:slot,art:agent,name:cleanName(label)||MODELS[agent],status:'idle',stage:'reply'};
    members.push(peer);seen.set(key,peer);
    return peer;
  }
  function event(peer,source,key,stage,payload,at,outputs=[],image=false){
    if(!peer)return;
    const status=safeStatus(source.status);
    const done=status==='done';
    const text=done?safeText(payload):'';
    const files=done?array(outputs).map(f=>({kind:f?.kind==='image'?'image':'file',name:filename(f?.name)})):[];
    const time=Date.parse(at);
    events.push({key,who:peer.id,stage:safeStage(stage),status,at:Number.isFinite(time)?time:0,text,files,
      type:category(files,text,done&&image),ordinal:events.length});
    return events.at(-1);
  }
  let missingRound=false;
  if(isSessions){
    const labels=new Map();
    const delivered=new Set();
    for(const [index,m] of array(item.members).entries()){
      const peer=add(m.agent,m.label,input.district?.seats?.[index]);
      if(peer)labels.set(m.label,{peer,member:m,ids:new Set([m.session,...array(m.previousSessions)])});
    }
    for(const [i,m] of array(item.messages).entries()){
      const match=labels.get(m.member);
      if(!match||!match.ids.has(m.session))continue;
      const r=event(match.peer,m,'s'+i,m.stage,m.answer,m.completedAt||m.sentAt,m.outputs);
      // A local Markdown delivery is one saved text, even when the desk
      // refreshes the same receipt from the shared file store.
      if(r&&item.townFile&&m.stage==='merge'&&r.files.length===1&&r.files[0].name===item.townFile)r.files[0].origin='saved';
      Signals.receipt(r,m,item);
      Board.attach(r,m,item,input,i,{fresh:!delivered.has(m.session),session:match.member,assigned:!!safeText(match.member.role).trim()});
      if(m.status==='done')delivered.add(m.session);
      const to=m.stage==='review'&&labels.get(m.target)?.peer;
      if(to&&to.id!==r.who){r.target=to.id;r.route='review'}
    }
  }else if(type==='flow'){
    for(const a of array(item.agents))add(a);
    if(chat){
      // The group log, not the private tool calls under it, defines what was said.
      for(const msg of array(item.messages)){
        if(msg.author==='user'||msg.kind==='material'||!seen.has(msg.author))continue;
        event(seen.get(msg.author),{status:'done'},'m'+msg.id,
          msg.kind==='summary'?'summary':msg.kind==='pass'?'pass':'chat',msg.text,msg.time);
      }
      for(const [i,s] of array(item.steps).entries()){
        if(s.status!=='done'){
          const r=event(seen.get(s.agent),s,'pending'+i,s.kind==='final'?'summary':'chat','',s.startedAt);
          Signals.receipt(r,s,item);
          if(r)r.index=i;
        }
      }
    }else{
      for(const [i,s] of array(item.steps).entries()){
        const r=event(seen.get(s.agent),s,'a'+(s.key||i),s.kind,Signals.answer(s),s.endedAt||s.startedAt);
        Signals.receipt(r,s,item);
        Board.attach(r,s,item,input,i,{assigned:s.kind==='work'});
      }
    }
  }else if(type==='task'){
    const stages=group?[{id:origin.id,stage:'first'},...array(group.steps)]:[{id:item.id,stage:item.review?.stage||'reply'}];
    for(const stage of stages){
      const part=stage.id===item.id?item:stage.id===origin?.id?origin:array(allTasks).find(t=>t.id===stage.id&&t.review?.rootId===origin?.id);
      if(!part||(group&&stage.id!==origin.id&&part.review?.rootId!==origin.id)){
        missingRound=true;continue;
      }
      for(const [i,j] of array(part.jobs).entries()){
        const peer=add(j.agent);
        const originals=array(input.deliveries).filter(f=>j.status==='done'&&j.runId&&f?.taskId===part.id&&
          f.runId===j.runId&&f.owner===j.agent&&f.name);
        const receipt=event(peer,j,stage.id+'-'+j.agent,stage.stage,j.text,j.endedAt||part.updatedAt,originals);
        Signals.receipt(receipt,j,part);
        Board.attach(receipt,j,part,input,i,{step:stage,assigned:!group&&!part.review&&!!safeText(j.instruction).trim()});
        if(group&&receipt){
          if(['review','revise'].includes(stage.stage)&&Number.isSafeInteger(stage.round))receipt.round=stage.round;
          if(j.status==='done'&&part!==origin&&!receipt.text)receipt.source=stage.id;
        }
      }
    }
  }else return null;
  if(!members.length)return null;
  const network={};
  for(const agent of Object.keys(MODELS)){
    const adapter=isSessions?array(adapters).find(v=>v.agent===agent):null;
    const online=adapter?.online??agents?.[agent]?.online;
    network[agent]=typeof online==='boolean'?online:null;
  }
  const knownCount=events.filter(e=>e.status==='done').length;
  // The dashboard appends plan, review and help steps as they are created.
  // Roster size, calls used and current step count are not a final denominator.
  const total=isSessions&&Number.isSafeInteger(item.planned)?Math.max(item.planned,knownCount):
    chat||(group||type==='flow')&&status!=='done'?null:events.length;
  const current=events.filter(e=>e.status!=='done');
  const unresolved=current.some(e=>['error','interrupted','stopped','partial'].includes(e.status));
  // A recovered run can be complete while an earlier attempt is still
  // unconfirmed for billing. Preserve both facts independently.
  const outstanding=isSessions&&Number.isSafeInteger(item.uncertain)?item.uncertain:0;
  const complete=!missingRound&&status==='done'&&!current.length&&knownCount>0&&(!isSessions||(
    (item.received==null||item.received===knownCount)&&total===knownCount&&!array(item.missing).length));
  const receipts=events.filter(e=>e.status==='done').sort((a,b)=>(a.at||Number.MAX_SAFE_INTEGER)-(b.at||Number.MAX_SAFE_INTEGER)||a.ordinal-b.ordinal);
  for(const peer of members){
    const mine=current.filter(e=>e.who===peer.id);
    const last=receipts.findLast(e=>e.who===peer.id);
    const next=mine.find(e=>['running','sent','error','interrupted'].includes(e.status))||mine[0]||last;
    peer.status=next?.status||(complete?'home':'waiting');
    peer.stage=next?.stage||safeStage(state.stage);
    peer.offline=network[peer.art]===false;
    if(status==='paused'&&['waiting','queued'].includes(peer.status))peer.status='paused';
    if((status==='stopped'||status==='interrupted')&&peer.status!=='done')peer.status=status;
  }
  const chair=Object.hasOwn(MODELS,root.lead)?root.lead:null;
  const leader=isSessions?members[0]:members.find(p=>p.art===(group?.moderator||chair));
  // A recorder or external lead without an assignment must never become an extra worker.
  const key=[input.project||'home',type,id].join('/');
  const title=cleanName(root.title)||cleanName(root.topic)||id;
  const stage=safeStage(state.stage||current.find(e=>e.status==='running'||e.status==='sent')?.stage||receipts.at(-1)?.stage);
  const check=missingRound||unresolved||!!state.uncertain||['error','partial','interrupted'].includes(status)||status==='done'&&!complete;
  const view={key,id,title,members,network,chair,leader:leader?.id||null,receipts,total,stage,outstanding,
    type:chat?'chat':group?'review':type,status:status==='done'&&!complete?'error':status,complete,connected:!!connected,
    attention:check,started:complete||!!receipts.length||events.some(e=>['running','sent'].includes(e.status))||
      (type==='flow'&&status==='running'&&item.stage==='research'),sample:!!input.sample};
  Signals.enrich(view,input,events,group);
  Board.project(view,input,events,group);
  return view;
}
// A dashboard refresh for a different task must not rebuild the map or
// replace a selected reply. Compare text by value without stringifying it.
function sameSnapshot(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameSnapshot(a[k],b[k]));
}
export {snapshot,word,category,sameSnapshot};
