'use strict';
// Detail-only projection. Estimates exclude system prompts, files, tools and private history.
function count(s){
 let ascii=0;
 for(let i=0;i<s.length;i++)if(s.charCodeAt(i)<128)ascii++;
 return s.length-ascii+Math.ceil(ascii/4)
}
function project(t,j,seen=new Set()){
 const lines=(t.inputs?.[j.agent]||'').split('\n').filter(x=>x.trim());
 const topic=t.topic||'',base=[topic,...lines].filter(Boolean);
 let context=lines.reduce((n,x)=>n+count(x),0),repeat=0;
 // Exact line matches from earlier calls to this same recipient, never inferred cache hits.
 const prior=(j.supplements||[]).some(s=>!s.blockedBeforeDispatch);
 for(const x of base)if(prior||seen.has(x))repeat+=count(x);
 if(j.startedAt&&!j.blockedBeforeDispatch)for(const x of base)seen.add(x);
 for(const s of j.supplements||[])if(s.note)context+=count(s.note);
 return {input:context+count(topic)+count(j.instruction||''),output:count(j.text||''),context,repeat}
}
function task(t){
 for(const j of t.jobs)j.textEstimate=project(t,j);
 return t
}
function flow(view,queue){
 const seen=new Map();
 for(const s of view.steps||[]){
  if(!s.taskId)continue;
  const t=queue.get(s.taskId);
  if(!seen.has(s.agent))seen.set(s.agent,new Set());
  s.textEstimate=project(t,t.jobs[0],seen.get(s.agent))
 }
 return view
}
module.exports={task,flow};
