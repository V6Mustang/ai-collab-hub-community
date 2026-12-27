import {Notebook} from './notebook.mjs';
import {snapshot} from './progress.mjs';
// Deliberately one-way. Stable cast slots only, no live API, URLs or addresses.
// Animation time follows the ordered receipts. Waiting gaps cost no playback.
const Chronicle=(()=>{
 function read(book,index=0){
   const c=Notebook.validate(book).chapters[index];
   if(!c)throw Error('章节不存在');
   const members=c.cast.map((m,i)=>({agent:m.agent,label:m.name,session:'record-'+i}));
   const item={id:'chapter-'+index,status:c.status,topic:c.title,lead:c.cast[c.lead].agent,
    mode:c.mode==='review'?'review':c.mode==='task'?'ask':c.mode==='chat'?'chat':'auto',
    members,planned:c.events.length,messages:c.events.map(m=>({member:members[m.who].label,session:members[m.who].session,
      stage:m.stage,status:'done',answer:m.text,outputs:m.files,completedAt:new Date(m.time).toISOString()}))};
   const d=snapshot({type:'sessions',project:'record',item});
   d.archive=true;d.title=c.title;d.leader=d.members[c.lead].id;
   d.chair=c.cast[c.lead].agent;
   d.type=c.mode;
   d.archiveCount=c.events.filter(v=>v.kind!=='work').length;
   const byKey=new Map(d.receipts.map(r=>[r.key,r]));
   d.receipts=c.events.map((m,i)=>{
     const r=byKey.get('s'+i);
     r.files=m.files;r.stage=m.stage;
     r.archiveKind=m.kind;
     r.author=Notebook.label(c,m);
     r.at=m.time;
     delete r.target;delete r.route;delete r.inbound;
     if(m.to!==-1)r.target=d.members[m.to].id;
     if(m.route)r.route=m.route;
     if(m.handoffs.length)r.inbound=m.handoffs.map(h=>({who:d.members[c.events[h.from].who].id,source:'s'+h.from,files:h.files,quantity:h.count}));
     return r
   });
   return d
 }
 return {read};
})();
export {Chronicle};
