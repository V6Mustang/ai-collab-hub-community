// Compact projection for the town noticeboard. This code does not have a
// transport. It sees the selected record and the project's anonymous seat map.
const Board=(()=>{
 const list=v=>Array.isArray(v)?v:[];
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const present=s=>typeof s==='string'&&!!s.trim();
 const live=s=>s==='sent'||s==='running';
 const models=['codex','claude','gemini','deepseek'];
 const valid=id=>typeof id==='string'&&/^(?:codex|claude|gemini|deepseek)(?:-[2-6])?$/.test(id);
 function neighborhood(d,input){
   const district=input.district||{},map=new Set(models),busy=new Set(list(district.busy).filter(valid));
   for(const key of list(district.street))if(valid(key))map.add(key);
   for(const peer of d.members)map.add(peer.id);
   d.street=Array.from(map,(id,address)=>{
     const art=id.split('-')[0],member=d.members.some(p=>p.id===id);
     const outside=Array.isArray(district.members)&&!district.members.includes(art);
     const state=art==='deepseek'&&!member?'preview':outside?'outside':busy.has(id)?'busy':
       !member&&district.ready===false?'unknown':member?'here':d.network[art]===true?'available':'away';
     return {id,address,state};
   });
 }
 // Trusted indices, sizes and cumulative byte offsets, never estimated pages.
 function material(event,job,task,input,fresh=true){
   const raw=list(job.pageReads),pages=[];
   const refs=job.effectiveRelayIds??task.relayIds;
   let last=0;
   for(const p of raw){
     if(!positive(p?.index)||p.index<=last||p.index>6||!positive(p.size)||!Number.isSafeInteger(p.through)||
         p.through>p.size||p.through<0||Array.isArray(refs)&&p.index>refs.length){
       pages.length=0;break;
     }
     last=p.index;pages.push({index:p.index,size:p.size,through:p.through});
   }
   const original=task.imageMode==='original'||list(job.supplements).some(s=>s?.imageMode==='original');
   const images=!original||!fresh?0:input.type==='sessions'?list(task.inputs).filter(f=>f?.kind==='image').length:
     list(job.effectiveFileIds??task.fileIds).filter(id=>list(input.images).includes(id)).length;
   const full=!!job.requireFull||!!task.requireFull&&fresh&&job.requireFull!==false;
   if(images||raw.length||full||event.coverage||job.evidence){
     const partial=pages.some(p=>p.through<p.size);
     if(raw.length!==pages.length||event.coverage==='full'&&(partial||job.evidence?.verified===false)){
       event.coverage='unverified';delete event.pages;
     }
     const verified=event.coverage==='full';
     const flagged=event.coverage==='unverified'||job.evidence?.verified===false||
       event.status==='done'&&full&&!verified;
     const total=pages.reduce((n,p)=>n+p.size,0),read=pages.reduce((n,p)=>n+p.through,0);
     const percent=!total||!Number.isSafeInteger(total)?null:
       read===total?100:Math.min(99,Math.floor(100*read/total));
     event.material={images,pages,percent,full,verified,flagged,partial,
       verifiedPages:verified&&positive(job.evidence?.pages)?job.evidence.pages:0};
   }
   if(list(job.supplements).length)event.patches=job.supplements.length;
   if(positive(job.earlierAttempts))event.retries=job.earlierAttempts;
   if(event.versions&&list(job.savedEditions).length===event.versions){
     const editions=job.savedEditions.filter(v=>positive(v?.number)&&Number.isFinite(Date.parse(v.createdAt)))
      .map(v=>({number:v.number,at:Date.parse(v.createdAt),restored:v.restored===true}));
     if(editions.length===event.versions)event.editions=editions;
   }
 }
 function attach(event,job,task,input,index,{fresh=true,assigned=false,session,step}={}){
   if(!event)return;
   event.index=index;
   if(input.type==='task')event.part=task.id;
   if(assigned)event.assigned=true;
   if(step&&present(step.note))event.changed=true;
   if(session){
     if(positive(job.updates)&&job.updates<=list(task.notes).length)event.updates=job.updates;
     if(list(session.previousSessions).includes(job.session)&&session.session!==job.session)event.former=true;
     else if(fresh&&list(session.previousSessions).some(v=>present(v)&&v!==session.session))event.takeover=true;
   }
   material(event,job,task,input,fresh);
 }
 // Only classify headings in already visible, completed summaries. A heading
 // is a link to the source answer. Its presence is never counted as a vote.
 function topics(text){
   let fence='';
   const result=[];
   if(typeof text!=='string')return result;
   for(const [i,line] of text.split(/\r?\n/).entries()){
     const code=/^\s*([~]{3,}|[\x60]{3,})/.exec(line);
     if(code){if(!fence)fence=code[1];else if(code[1].startsWith(fence)&&code[1]===line.trim())fence='';continue}
     if(fence)continue;
     const match=line.match(/^\s*(?:#{1,6}\s*|[-*+•]\s+|\d+[.)、]\s*|[一二三四五六七八九十]+、\s*)?(?:\*\*|【)?(共识|共同意见|一致意见|分歧|争议|不同意见|待决(?:问题|事项)?|待决定|Consensus|Agreements?|Disagreements?|Open questions?|Decisions? needed|Pending decisions?)(?:\*\*|】)?\s*(?:$|[:：·—-])/i);
     if(!match)continue;
     const kind=/^(共识|共同意见|一致意见|Consensus|Agreement)/i.test(match[1])?'agreement':
       /^(分歧|争议|不同意见|Disagreement)/i.test(match[1])?'difference':'question';
     if(!result.some(row=>row.kind===kind))result.push({kind,line:i});
   }
   return result;
 }
 function project(d,input,events,group){
   const {item}=input,auto=d.type==='flow',multi=d.type==='sessions',chat=d.type==='chat';
   const personal=d.mode==='ask'&&!group&&!item.review&&!item.flowId;
   const assigned=events.some(r=>r.assigned)||multi&&list(item.members).some(m=>present(m.role));
   const people=new Map(d.members.map(p=>[p.id,p]));
   const b=d.board={individual:personal,kind:personal?(assigned?'split':'independent'):d.mode||d.type,
     rows:[],issues:[],changes:[],decisions:[],results:[],parallel:[],recovered:[],reads:[],standby:[]};
   neighborhood(d,input);
   const steps=list(item.steps);
   // The lookup only exists for this projection. No briefs, raw messages,
   // source session identifiers or inner chat tools enter a public row.
   const lookup=new Map(events.map((r,i)=>[r.key,i+1]));
   const notes=list(item.notes).length;
   let previousThrough=0;
   for(const [i,e] of events.entries()){
     const p=people.get(e.who),position=i+1;
     const step=auto?steps[e.index]:null;
     const needs=step?[...new Set(list(step.needs).map(key=>lookup.get('a'+key)).filter(n=>n&&n!==position))]:[];
     if(multi&&e.stage==='review'&&e.target){
       const n=events.findIndex(v=>v.stage==='draft'&&v.who===e.target);
       if(n>=0)needs.push(n+1);
     }
     const row={n:position,key:e.key,who:e.who,stage:e.stage,status:e.status,needs,assigned:!!e.assigned,
       index:e.index??i,part:e.part,target:e.target,round:e.round,problem:e.problem||'',queue:e.queue||''};
     if(step?.corrected===true)b.changes.push({kind:'corrected',n:position,who:e.who});
     if(chat){
       const msg=list(item.messages).find(m=>'m'+m.id===e.key&&m.author===e.who);
       const step=msg&&steps.find(s=>s.posted&&s.key===msg.step&&s.agent===msg.author&&s.messageId===msg.id);
       if(step&&positive(step.through)&&step.through<msg.id){
         const n=item.messages.filter(m=>m.kind==='user'&&m.author==='user'&&m.id>1&&m.id<=step.through).length;
         if(n>previousThrough)b.changes.push({kind:'inChat',n:position,who:e.who,count:n});
         previousThrough=Math.max(n,previousThrough);
       }
     }
     if(e.changed&&(!i||events[i-1].part!==e.part))b.changes.push({kind:'round',n:position,who:e.who});
     if(e.updates){
       row.updates=e.updates;
       if(!b.changes.some(c=>c.kind==='updates'&&c.count===e.updates))
         b.changes.push({kind:'updates',count:e.updates,n:position,who:e.who});
     }
     if(e.former)row.former=true;
     if(e.takeover){
       row.takeover=true;b.changes.push({kind:'replaced',n:position,who:e.who});
     }
     if(e.patches||e.retries){
       row.patches=e.patches;row.retries=e.retries;
       if(e.status==='done')b.recovered.push(position);
     }
     if(e.material){
       b.reads.push({n:position,who:e.who,status:e.status,...e.material});
       row.material=e.material;
     }
     if(e.versions)b.results.push({key:e.key,who:e.who,n:position,count:e.versions,editions:e.editions||[]});
     if(e.status==='done'&&['summary','merge','final','followup'].includes(e.stage)){
       const current=!group||group.currentId===e.part;
       if(current)b.summary={key:e.key,who:e.who,n:position,headings:topics(e.text),deferred:!!e.source};
     }
     if(!row.problem){
       if(e.status==='interrupted')row.problem='interrupted';
       else if(e.status==='error'||e.status==='partial')row.problem='error';
       else if(e.status==='stopped')row.problem='stopped';
       else if(e.material?.flagged||e.material?.partial&&e.status==='done')row.problem='proof';
       else if(e.copyMissing)row.problem='copy';
     }
     if(row.problem)b.issues.push({kind:row.problem,n:position,who:e.who});
     if(live(e.status)&&!b.parallel.includes(e.who))b.parallel.push(e.who);
     if(personal&&p){p.personal=true;p.assigned=!!e.assigned}
     b.rows.push(row);
   }
   if(group&&present(group.pendingNote))b.changes.push({kind:'upcoming'});
   if(d.facts.questions){
     const answered=new Set(list(input.answered));
     for(let i=0;i<d.facts.questions;i++)b.decisions.push(answered.has(i));
   }
   if(multi){
     const continued=list(item.members).filter(m=>m.continued===true).length;
     if(item.from)b.changes.unshift({kind:'continued'});
     else if(continued||item.policy==='continue')b.changes.unshift({kind:'reused',count:continued||d.members.length});
     else if(item.policy==='fresh')b.changes.unshift({kind:input.district?.sameRoles&&assigned?'sameRoles':assigned?'freshRoles':'fresh'});
     for(const [i,m] of list(item.members).entries()){
       const p=d.members[i];if(!p)continue;
       const prior=new Set(list(m.previousSessions).filter(x=>present(x)&&x!==m.session));
       if(prior.size){
         p.replaced=prior.size;
         if(!b.changes.some(c=>c.kind==='replaced'&&c.who===p.id))b.changes.push({kind:'replacementReady',who:p.id});
       }
       if(present(m.role))p.assigned=true;
     }
   }
   if(notes)b.changes.push({kind:'notes',count:notes});
   if(chat&&d.facts.interrupted&&!b.changes.some(c=>c.kind==='inChat'&&c.count===d.facts.interrupted))
     b.changes.push({kind:'chat',count:d.facts.interrupted});
   if(d.note&&['handoff','checkAction','plan','searchError','fileCheck'].includes(d.note))
     b.issues.unshift({kind:d.note});
   if(d.outstanding)b.issues.push({kind:'uncertain'});
   if(d.attention&&!b.issues.length)b.issues.push({kind:'check'});
   for(const p of d.members){
     const mine=b.rows.filter(r=>r.who===p.id);
     const row=mine.find(r=>live(r.status))||mine.find(r=>r.status!=='done')||mine.at(-1);
     if(row){
       p.current=row.n;
       if(row.material)p.reading=row.material;
       if(row.problem)p.check=row.problem;
       if(row.patches)p.patches=row.patches;
       if(row.retries)p.retries=row.retries;
       if(row.updates||row.takeover)p.updated=true;
     }
     if(!mine.length&&auto){b.standby.push(p.id);p.standby=true}
     if(!d.complete&&live(row?.status)&&b.parallel.length>1)p.parallel=true;
   }
   if(d.connected&&d.status==='running'&&!d.complete&&b.parallel.length>1)b.workingTogether=true;
 }
 function homeText(d,a,en=false,short=false){
   const t=(zh,eng)=>en?eng:zh;
   const state=d.street?.[a.address]?.state;
   if(state==='preview')return short?t('预览','Preview'):t('仅供预览','Preview only');
   if(state==='outside')return t('项目外','Outside project');
   if(state==='busy')return a.enrolled?t('另有任务','Also busy'):t('忙别单','Other work');
   if(a.id===d.chair&&!a.enrolled)return short?t('主理','Chair'):t('主理 · 未分工','Chair · Not assigned');
   if(state==='unknown')return t('待核对','Unknown');
   if(state==='available')return short?t('空闲','Free'):t('本项目空闲','Free in project');
   return t('未参与','Not assigned');
 }
 return {project,attach,topics,valid,homeText};
})();
export {Board};
