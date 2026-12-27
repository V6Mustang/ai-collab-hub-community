/*
 * The portable format has no prompts, paths, executable actions, addresses or
 * live session handles. A chapter only uses positions in its own cast list.
 * Both import paths run the same validator, including the offline HTML.
 */
const Notebook=(()=>{
 const format='town.public',version=1,limit=16*1024*1024;
 const check=(b,msg='手记文件无效或版本不兼容。原记录未改动。')=>{if(!b)throw Object.assign(Error(msg),{public:true})};
 const text=(s,n,empty=false)=>typeof s==='string'&&s.length<=n&&(empty||s.trim().length>0)&&!s.includes('\0')&&s.isWellFormed();
 const plain=(s,n)=>text(s,n)&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s);
 const shape=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
   Object.keys(obj).length===fields.length&&fields.every(k=>Object.hasOwn(obj,k));
 const clock=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000;
 const people=['codex','gemini','claude','deepseek'];
 const activity=['reply','plan','ask','chat','draft','review','revise','summary','merge','followup','work','help','lookup','receive','research','final','first','pass','note','decision'];
 const routes=['','review','help','merge','personal','file','multiple'];
 const kinds=['work','post','answer','decision','note'];
 const scopes=['task','chat','flow','review','sessions'];
 const stamp=v=>Math.max(0,Date.parse(v)||0);
 const trim=(str,n)=>str.length<=n?str:(str.slice(0,n-1)+'…').toWellFormed();
 const inline=(s,n=200)=>trim(String(s||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim(),n);
 const fileName=s=>inline(String(s||'').split(/[\\/]/).pop(),225);
 const extension=name=>name?.match(/\.([a-z\d]{1,12})$/i)?.[1].toUpperCase()||'';
 const asset=f=>({name:fileName(f.name),kind:f.kind==='image'?'image':'file',origin:['copy','saved'].includes(f.origin)?f.origin:'original'});
 function checkFiles(a){
   check(Array.isArray(a)&&a.length<=128);
   for(const f of a)check(shape(f,['name','kind','origin'])&&plain(f.name,225)&&!/[\\/:]/.test(f.name)&&!['.','..'].includes(f.name)&&
     ['image','file'].includes(f.kind)&&['copy','saved','original'].includes(f.origin))
 }
 function validate(book){
   check(shape(book,['format','version','name','chapters'])&&book.format===format&&book.version===version&&plain(book.name,160)&&
     Array.isArray(book.chapters)&&book.chapters.length>0&&book.chapters.length<=256);
   let total=0;
   for(const c of book.chapters){
     check(shape(c,['title','created','mode','status','lead','cast','events'])&&plain(c.title,220)&&clock(c.created)&&scopes.includes(c.mode)&&
       ['running','queued','paused','done','partial','error','interrupted','stopped'].includes(c.status)&&
       Array.isArray(c.cast)&&c.cast.length>0&&c.cast.length<=24&&Array.isArray(c.events)&&(total+=c.events.length)<=50000);
     const person=n=>Number.isInteger(n)&&n>=0&&n<c.cast.length;
     check(person(c.lead));
     const names=new Set(),counts=new Map();
     for(const p of c.cast){
       check(shape(p,['agent','name'])&&people.includes(p.agent)&&plain(p.name,100)&&!names.has(p.name));names.add(p.name);
       counts.set(p.agent,(counts.get(p.agent)||0)+1);check(counts.get(p.agent)<=6)
     }
     let before=0;
     for(const [i,m] of c.events.entries()){
       check(shape(m,['time','who','kind','stage','to','route','text','files','handoffs'])&&clock(m.time)&&m.time>=before&&
         person(m.who)&&kinds.includes(m.kind)&&activity.includes(m.stage)&&(m.to===-1||person(m.to)&&m.to!==m.who)&&
         routes.includes(m.route)&&text(m.text,260000,true)&&Array.isArray(m.handoffs)&&m.handoffs.length<=48);
       before=m.time;
       checkFiles(m.files);
       for(const x of m.handoffs){
         check(shape(x,['from','count','files'])&&Number.isInteger(x.from)&&x.from>=0&&x.from<i&&c.events[x.from].who!==m.who&&
           Number.isInteger(x.count)&&x.count>=1&&x.count<=128);
         checkFiles(x.files);check(x.files.length<=x.count)
       }
     }
     if(c.status==='done')check(c.events.some(m=>m.kind==='work'),'没有可核对的已完成回复。未导入。')
   }
   return book
 }
 function parse(raw){
   check(typeof raw==='string'&&raw.length>0&&raw.length<=limit&&new TextEncoder().encode(raw).length<=limit,'手记须为不超过 16 MiB 的 JSON 文件。');
   let book;
   try{book=JSON.parse(raw.replace(/^\ufeff/,''))}catch{check(false,'无法读取手记。请检查 JSON 文件是否完整。')}
   return validate(book)
 }
 function make(name,chapters){
   return validate({format,version,name:inline(name,160)||'协作小镇',chapters})
 }
 // Build from the public projection only. Additional rows come from the
 // explicitly public mailbox. Private tables and raw jobs never reach here.
 function chapter(d,created,publicRows=[]){
   const cast=d.members.map(a=>({agent:a.art,name:inline(a.name,100)}));
   const slot=id=>d.members.findIndex(a=>a.id===id);
   const lead=Math.max(0,slot(d.leader));
   const events=d.receipts.map(r=>({time:r.at||stamp(created),who:slot(r.who),kind:'work',stage:r.stage,to:slot(r.target),
     route:routes.includes(r.route)?r.route:'',text:r.text||'',files:r.files.map(asset).filter(f=>f.name),handoffs:[]}));
   const links=new Map(d.receipts.map((r,i)=>[r.key,events[i]]));
   for(const row of publicRows){
     const i=cast.findIndex(p=>p.agent===row.agent&&p.name===row.name);
     if(i<0)continue;
     const add=(kind,text,time)=>events.push({time,who:i,kind,stage:kind==='decision'?'decision':kind==='note'?'note':'chat',
       to:-1,route:'',text,files:[],handoffs:[]});
     add(row.kind||'post',row.text,row.time);
     if(row.answer)add('answer',row.answer,row.replied)
   }
   events.sort((a,b)=>a.time-b.time);
   const index=new Map(events.map((m,i)=>[m,i]));
   for(const r of d.receipts){
     const dest=links.get(r.key);
     for(const f of r.inbound||[]){
       const src=links.get(f.source);
       if(!src||index.get(src)>=index.get(dest))continue;
       dest.handoffs.push({from:index.get(src),count:f.quantity,files:(f.files||[]).map(asset).filter(f=>f.name).slice(0,f.quantity)})
     }
   }
   return {title:inline(d.title,220)||'协作记录',created:stamp(created),mode:d.type,status:d.status,lead,cast,events}
 }
 function label(c,x,en=false){
   const who=c.cast[x.who].name;
   if(x.kind==='post')return (en?'You → ':'我 → ')+who;
   if(x.kind==='decision')return en?'Decision':'已决定';
   if(x.kind==='note')return en?'Update':'补充要求';
   return who
 }
 // A chapter title may be the beginning of a long, superseded brief.
 // Keep the full event stream in the book. A handoff prioritizes actual
 // results and user amendments over plans and other participants' retellings.
 const authored=e=>['decision','post','note'].includes(e.kind)&&e.text.trim();
 function heading(c,outcome){
   const short=c.title.split(/\s+[|｜]\s+|[｜]/u)[0].trim();
   const headline=outcome?.text.match(/^#{1,3}\s+([^\n\r]{1,95})(?:\r?\n|$)/u)?.[1];
   return short.length<=68?short:headline?inline(headline,84):inline(short,56)
 }
 function excerpt(text,max){
   if(text.length<=max)return text;
   // The end often contains a correction, a caveat or the final decision.
   const rest=Math.max(0,Math.floor((max-3)*.34)),head=max-3-rest;
   return (text.slice(0,head)+' … '+text.slice(-rest)).toWellFormed()
 }
 function memory(c,en=false){
   const events=c.events,final=events.findLast(e=>e.kind==='work'&&e.text.trim());
   const lines=[(en?'Project notes · ':'项目手记 · ')+heading(c,final),
     (en?'Contributors · ':'协作成员 · ')+inline(c.cast.map(p=>p.name).join(en?', ':'、'),200)];
   if(c.status!=='done')lines.push(en?'Unfinished. Verify the last receipt before continuing.':'尚未完成，请先核对最后的回执。');
   if(final)lines.push((c.status==='done'?(en?'Last delivery · ':'末次交付 · '):(en?'Progress · ':'目前进度 · '))+inline(label(c,final,en),80)+'\n'+excerpt(final.text,1420));
   const docs=[...new Set(events.slice().reverse().flatMap(x=>x.files.map(f=>f.name)))];
   if(docs.length)lines.push((en?'Files · ':'成果文件 · ')+trim(docs.join(en?', ':'、'),300));
   const changes=events.filter(authored),recent=changes.slice(-5);
   if(recent.length){
     lines.push(en?'Your public updates · Most recent last':'你的公开更新 · 最新一条在最后');
     const size=Math.floor(1000/recent.length);
     for(const x of recent)lines.push(trim(label(c,x,en),42)+' · '+excerpt(inline(x.text,4000),size))
   }
   // A conversation with no submitted work still deserves context. Never
   // convert a peer's reply into a decision by the user.
   if(!final||c.mode==='chat'){
     const chat=events.filter(x=>x!==final&&(x.kind==='answer'||x.kind==='work'&&x.stage==='chat')).slice(-2);
     if(chat.length)lines.push(en?'Discussion only':'讨论摘录 · 仅供参考');
     for(const x of chat)lines.push(label(c,x,en)+' · '+inline(x.text,170))
   }
   return trim(lines.join('\n\n'),3600)
 }
 function projectMemory(book,en=false){
   const sorted=book.chapters.slice().sort((a,b)=>a.created-b.created);
   const last=sorted.slice(-8),n=last.length;
   const title=(en?'Project · ':'项目 · ')+trim(book.name,80)+'  '+
     (en?'Latest '+n+' of '+sorted.length+' chapters':'最近 '+n+' / '+sorted.length+' 章');
   const budget=Math.floor(3350/n);
   const items=last.map((c,i)=>{
     const state=c.status==='done'?(en?'Done':'完成'):(en?'No final delivery':'尚未交付');
     const outcome=c.events.findLast(x=>x.kind==='work'&&x.text.trim());
     const prefix=(sorted.length-n+i+1)+'. '+state+' · '+inline(heading(c,outcome),Math.min(84,budget*.14|0));
     const updates=c.events.filter(authored).slice(-2);
     const files=[...new Set(c.events.slice().reverse().flatMap(x=>x.files.map(f=>f.name)))];
     const parts=[prefix];
     if(updates.length){
       const each=Math.floor(Math.min(budget*.28,600)/updates.length);
       parts.push((en?'Updates · ':'公开补充 · ')+updates.map(u=>excerpt(inline(u.text,4000),each)).join(' / '))
     }
     if(files.length)parts.push((en?'Files · ':'文件 · ')+trim(files.join(en?', ':'、'),Math.min(budget*.16|0,220)));
     if(outcome){
       const owner=inline(label(c,outcome,en),40)+' · ';
       parts.push(owner+excerpt(inline(outcome.text,24000),Math.max(24,budget-parts.join('\n').length-owner.length-1)))
     }
     return trim(parts.join('\n'),budget)
   });
   return trim([title,...items].join('\n\n'),3600)
 }
 return {limit,parse,make,chapter,validate,memory,projectMemory,label,extension,asset,inline};
})();
export {Notebook};
