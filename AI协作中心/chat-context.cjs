'use strict';
// Only the public transcript up to this call, never raw jobs, private handoffs,
// project memory, future messages or URLs. Topic #1 already has its own field.
const LIMIT=240000;
const people=new Set(['codex','claude','gemini','user']);
const id=n=>Number.isSafeInteger(n)&&n>0;
function checkedContext(text){
 if(text.length>LIMIT)throw Object.assign(Error(
  '本步上下文共 '+text.length+' 个 UTF-16 单元，超过 '+LIMIT+' 上限。本步未派发，原文保留，请拆分任务。'
 ),{public:true,statusCode:400,en:'This step needs '+text.length+' UTF-16 units (limit '+LIMIT+'). Nothing sent for this step. Originals retained. Split the task.'});
 return text
}
// Keep continuation lines quoted so a pasted role or file directive cannot
// pass as a new top-level entry. Preserve the original internal whitespace.
const quote=text=>text.replace(/\r\n?|[\u2028\u2029]/g,'\n').replaceAll('\n','\n  ');
function row(m,en){
 const body=quote(m.kind==='pass'&&!m.text?(en?'(pass)':'（略过）'):m.text);
 const ref=id(m.replyTo)&&m.replyTo<m.id?'↪#'+m.replyTo:'';
 const at=people.has(m.mention)&&!body.toLowerCase().includes('@'+m.mention)?' @'+m.mention:'';
 return '#'+m.id+' '+(m.kind==='material'?'material':m.author)+ref+at+(m.agreement?' [AGREE] ':' ')+body
}
function evidence(r,s){
 const seen=new Set(),entries=[];
 for(const q of (r.searches||[]).slice(0,s.searchCount)){
  if(q.status!=='done')continue;
  for(const item of q.results||[]){
   if(!/^S[1-9]\d*$/.test(item.id)||seen.has(item.id))continue;
   // Cached searches share stable IDs. Never lose a different source with
   // similar wording, nor shorten an already bounded provider snippet.
   seen.add(item.id);
   entries.push('['+item.id+'] '+quote(item.title+' — '+item.text))
  }
 }
 return entries.length?[r.lang==='en'?'Search snippets':'搜索摘要',...entries].join('\n'):''
}
function contextPair(r,s){
 const through=s.through??Infinity;
 const full=(r.messages||[]).filter(m=>id(m.id)&&m.id<=through&&people.has(m.author)&&
  !(m.id===1&&m.author==='user')&&typeof m.text==='string').map(m=>row(m,r.lang==='en')).join('\n');
 const sources=evidence(r,s);
 const compiled=checkedContext([full,sources].filter(Boolean).join('\n'));
 return {sent:full,full,sources,compiled}
}
function buildContext(r,s){return contextPair(r,s).compiled}
function contextStats(r,s){
 const {sent,full}=contextPair(r,s);
 return {sent:sent.length,full:full.length}
}
module.exports={buildContext,contextStats,contextPair,checkedContext};
