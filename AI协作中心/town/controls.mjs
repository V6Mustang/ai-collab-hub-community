import {Board} from './board.mjs';
import {Bulletin} from './bulletin.mjs';
import {Signals} from './feedback.mjs';
import {TownStory} from './story.mjs';
import {word} from './progress.mjs';

const symbols={
 desk:'M3 6h18v5H3zM5 11v9m14-9v9M5 16h14M10 8.5h4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 download:'M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5',
 upload:'M12 16V4L7 9m5-5 5 5M4 15v5h16v-5',
 board:'M6 20V4h13v16ZM9 8h7M9 12h4M9 16h6M4 7h3M4 12h3M4 17h3M16 3v3',
 seal:'m12 3 4 1 3 3v5l-3 4-4 1-4-1-3-4V7l3-3ZM8 16l-1 6 5-3 5 3-1-6M9 10l2 2 4-4',
 fork:'M5 4v5c0 4 7 2 7 7v5M19 4v5c0 4-7 2-7 7M2 7l3-3 3 3m8 0 3-3 3 3',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9h4M5 12h3m7-3h4',
 picture:'M3 4h18v16H3ZM3 16l6-6 5 5 2-2 5 5M16 8h1v1h-1Z',
 back:'M20 12H4m7-7-7 7 7 7',
 home:'M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6M16 6V3h3v5',
 chat:'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H10l-6 4v-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM7 9h10M7 13h6',
 play:'M7 4v16l13-8Z',pause:'M8 5v14M16 5v14',
 replay:'M3 9a9 9 0 1 1 1 9M3 3v6h6',
 close:'M5 5l14 14M19 5 5 19',
 moon:'M20.8 14.6A9.1 9.1 0 0 1 9.4 3.2a9.2 9.2 0 1 0 11.4 11.4ZM16 3v5M13.5 5.5h5',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 aim:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 check:'M4 12l5 5 11-11',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7M3 18l6-6M21 18l-6-6',
 crown:'M4 17 2 6l6 4 4-7 4 7 6-4-2 11Zm1 3h14',
 list:'M8 6h12M8 12h12M8 18h12M4 6h.2M4 12h.2M4 18h.2',
 prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 quilt:'M3 5h14a4 4 0 0 1 4 4v10H7a4 4 0 0 1-4-4ZM3 10h18M9 10v9M15 10v9M3 14h18',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
 task:'M7 5H4v16h16V5h-3M9 3h6v4H9zM8 14l3 3 5-6',
 alert:'M10 5a2.2 2.2 0 0 1 4 0l8 13H2ZM12 9v4M12 16v.2',
 leaf:'M3 21 15 9M6 17C2 8 12 4 21 3c0 9-4 18-14 15',
 paper:'M3 10 21 3l-6 18-4-8zM11 13 21 3'
};
function mark(key){
 const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
 p.setAttribute('d',symbols[key]||'');s.append(p);return s;
}
function el(tag,cls,parent,text){
 const node=document.createElement(tag);
 if(cls)node.className=cls;if(parent)parent.append(node);
 if(text!=null)node.textContent=text;
 return node;
}
function put(node,text){if(node.textContent!==text)node.textContent=text}
function attr(node,key,value){if(node.getAttribute(key)!==String(value))node.setAttribute(key,String(value))}
function caption(node,key,title,show=true){
 if(node._caption===key+title+show)return;
 node._caption=key+title+show;
 node.replaceChildren();
 if(key)node.append(mark(key));
 node.title=title;attr(node,'aria-label',title);
 if(show)el('span','',node,title);
}
function button(parent,cls,key,title,fn,show=true){
 const b=el('button',cls,parent);
 b.type='button';caption(b,key,title,show);b.onclick=fn;return b;
}
function makeView(root,actions,en){
 const t=(zh,eng)=>en?eng:zh;
 const $=el('div','layout');
 const head=el('header','top',$);
 const back=button(head,'back','back',t('返回任务','Back to task'),actions.close);
 const target=el('div','target',head);
 const title=el('strong','',target);title.dir='auto';
 const info=el('div','info',target);
 const sample=el('span','sample',info,t('示例','Sample'));
 const status=el('span','status',info);
 const count=el('span','count',info);
 const work=button(head,'workDesk','desk',t('工作桌','Desk'),()=>actions.desk());
 const home=button(head,'homes','home',t('住户','Homes'),actions.homes);
 const board=button(head,'board','board',t('议事板','Noticeboard'),actions.board);
 const inbox=button(head,'inbox','chat',t('查看回复','Replies'),()=>actions.replies(''));
 const content=el('div','content',$),stage=el('div','stage',content);
 const canvas=el('canvas','',stage);canvas.tabIndex=0;attr(canvas,'aria-label',t('协作小镇。点击小人查看回复，点房子串门。','Town. Select a member for replies or a house for a visit.'));
 const busy=el('div','busy',stage,t('正在铺好小路…','Preparing the town…'));attr(busy,'role','status');
 const labels=el('div','labels',stage);
 const nav=el('nav','chapterNav',stage);nav.hidden=true;attr(nav,'aria-label',t('回放章节','Chapter navigation'));
 const prev=button(nav,'chapterPrev','prev',t('上一章','Previous chapter'),()=>actions.chapterBy(-1),false);
 const ordinal=el('span','',nav);attr(ordinal,'aria-live','polite');
 const next=button(nav,'chapterNext','next',t('下一章','Next chapter'),()=>actions.chapterBy(1),false);
 const warn=el('div','warning',stage);warn.hidden=true;attr(warn,'role','status');
 const controls=el('div','lens',stage);
 button(controls,'','plus',t('放大','Zoom in'),()=>actions.zoom(.803),false);
 button(controls,'','minus',t('缩小','Zoom out'),()=>actions.zoom(1.249),false);
 button(controls,'','aim',t('恢复镜头','Reset camera'),actions.center,false);
 const light=button(controls,'','moon',t('切换夜晚','Switch to night'),actions.light,false);
 const bar=el('div','transport',stage);
 const play=button(bar,'play','pause',t('暂停回放','Pause replay'),actions.play,false);
 const phase=el('div','phase',bar);
 const phaseText=el('b','',phase),hint=el('span','',phase);
 const slider=el('input','seek',bar);slider.type='range';slider.min='0';slider.step='.01';
 attr(slider,'aria-label',t('回放进度','Replay time'));slider.oninput=()=>actions.seek(Number(slider.value));
 const speed=button(bar,'speed','',t('回放速度','Speed'),actions.speed);
 const restart=button(bar,'','replay',t('从头回放','Replay from start'),actions.restart,false);
 const follow=button(bar,'follow','home',t('小镇全景','Overview'),actions.overview);
 const visit=el('div','visit',stage);visit.hidden=true;
 const leave=button(visit,'leave','back',t('回到小镇','Leave home'),actions.leave);
 const banner=el('div','roomInfo',visit);
 button(banner,'','prev',t('上一户','Previous house'),()=>actions.step(-1),false);
 const roomTitle=el('div','roomTitle',banner);
 const who=el('b','',roomTitle),habit=el('span','',roomTitle);
 const interact=button(banner,'interact','paper',t('互动','Interact'),actions.interact);
 button(banner,'','next',t('下一户','Next house'),()=>actions.step(1),false);
 const side=el('aside','drawer',content);side.hidden=true;
 const row=el('div','drawerTitle',side);
 const heading=el('h2','',row);
 const closeSide=button(row,'','close',t('关闭面板','Close panel'),actions.hide,false);
 const body=el('div','drawerBody',side);
 const words=el('span','announce',$);attr(words,'role','status');attr(words,'aria-live','polite');
 root.replaceChildren($);root.className='viewer';back.focus({preventScroll:true});
 let panel='',member='',opener,returnToBoard,archivePage=0,revealKey='',stepPage=0;
 const windowSize=50;
 function pager(parent,page,count,go){
   const nav=el('div','recordPager',parent);
   const prev=button(nav,'previousPage','prev',t('上一页','Previous page'),()=>go(page-1),false);
   prev.disabled=!page;
   const box=el('input','pageField',nav);box.type='number';box.min=1;box.max=count;box.value=String(page+1);
   attr(box,'aria-label',t('跳至第几页','Go to page'));
   el('span','',nav,' / '+count+t(' 页',''));
   const next=button(nav,'nextPage','next',t('下一页','Next page'),()=>go(page+1),false);
   next.disabled=page+1>=count;
   const jump=()=>{
     const target=Math.min(count,Math.max(1,Math.floor(Number(box.value)||1)))-1;
     box.value=String(target+1);
     if(target!==page)go(target);
   };
   box.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jump()}};
   button(nav,'jumpPage','aim',t('跳转','Go'),jump)
 }
 // Keep the confirmed record usable without WebGL. Remove actions that
 // can only work inside a live 3D scene, including links in an open drawer.
 function scene(mode,message){
   $.dataset.scene=mode;
   busy.hidden=mode==='ready';
   if(busy.hidden)return;
   if(panel==='homes')hide();
   busy.textContent=message;
   if(mode==='reader'){
     const buttons=el('div','readerChoices',busy);
     button(buttons,'readerBoard','board',t('打开议事板','Open noticeboard'),actions.board);
     button(buttons,'readerInbox','chat',t('查看回复','Read replies'),()=>actions.replies(''));
   }
 }
 function boardPlace(){
   const focus=root.getRootNode().activeElement;
   const trigger=body.contains(focus)?focus:null;
   const y=body.getBoundingClientRect().top;
   return {scroll:body.scrollTop,key:trigger?.dataset.key,dy:trigger?.getBoundingClientRect().top-y}
 }
 function resumeBoard(place){
   const found=place.key&&Array.from(body.querySelectorAll('[data-key]')).find(e=>e.dataset.key===place.key);
   body.scrollTop=place.scroll;
   if(!found)return;
   // A live update can insert a warning or a result above the original step.
   body.scrollTop+=found.getBoundingClientRect().top-body.getBoundingClientRect().top-place.dy;
   found.focus({preventScroll:true})
 }
 // A snapshot may change while a reply is selected. Keep the same text
 // nodes attached and pin the visible paragraph, not yesterday's scrollTop.
 const contentOf=new WeakMap(),unread=new Set();
 let newer;
 function clearNew(){
   unread.clear();
   if(!newer)return;
   if(root.getRootNode().activeElement===newer)closeSide.focus({preventScroll:true});
   newer.remove();newer=null;
 }
 function showNew(){
   if(!unread.size||body.scrollTop<2){clearNew();return}
   if(!newer){
     newer=button(row,'newReplies','','',()=>{
       body.scrollTop=0;clearNew();
       body.querySelector('.filters [aria-pressed=true]')?.focus({preventScroll:true});
     });
     attr(newer,'aria-live','polite');
   }
   const n=unread.size;
   caption(newer,'',t('↑ '+n+' 条新回复','↑ '+n+' new'));
   attr(newer,'aria-label',t('查看 '+n+' 条新回复','Show '+n+' new '+(n===1?'reply':'replies')));
 }
 body.addEventListener('scroll',()=>{if(newer&&body.scrollTop<2)clearNew()},{passive:true});
 function anchor(){
   const tree=root.getRootNode(),sel=tree.getSelection?.()||document.getSelection();
   const picked=sel&&!sel.isCollapsed&&body.contains(sel.anchorNode);
   if(body.scrollTop<2&&!picked)return null;
   const box=body.getBoundingClientRect();
   for(const text of body.querySelectorAll('.replyText')){
     const rect=text.getBoundingClientRect();
     if(rect.bottom>box.top&&rect.top<box.bottom)return {text,y:rect.top-box.top};
   }
   return null;
 }
 function restore(pin,offset){
   if(pin&&pin.text.isConnected){
     body.scrollTop+=pin.text.getBoundingClientRect().top-body.getBoundingClientRect().top-pin.y;
   }else body.scrollTop=offset;
 }
 function refresh(run){
   const d=run.snapshot,n=d.receipts.length;
   caption(back,'back',d.archive&&actions.canReturn()?t('回到现场','Back to live'):t('返回任务','Back to task'));
   const relay=(d.facts.forward||0)+(d.facts.register||0);
   caption(work,d.archive?'book':'desk',d.archive?t('手记','Journal'):relay?t('工作桌 · '+relay,'Desk · '+relay):t('工作桌','Desk'));
   work.title=d.archive?t('打开手记','Open journal'):t('处理任务、写信和回放','Task actions, letters and replay');
   const rec=d.archive&&actions.chapter();
   nav.hidden=!rec||rec.book.chapters.length<2;
   if(!nav.hidden){
     prev.disabled=rec.index===0;next.disabled=rec.index+1===rec.book.chapters.length;
     put(ordinal,t('第 '+(rec.index+1)+' / '+rec.book.chapters.length+' 章',(rec.index+1)+' / '+rec.book.chapters.length));
     prev.title=rec.book.chapters[rec.index-1]?.title||t('上一章','Previous chapter');
     next.title=rec.book.chapters[rec.index+1]?.title||t('下一章','Next chapter')
   }
   work.dataset.active=d.attention||d.facts.openQuestions||relay?'yes':'no';
   put(title,d.title);title.title=d.title;
   sample.hidden=!d.sample&&!d.archive;put(sample,d.archive?t('历史回放','Past run'):t('示例','Sample'));
   status.dataset.code=d.status;
   put(status,word(d.status,en));
   put(count,d.archive?t(n+' 条记录',n+' events'):t('已收 '+n+(d.total==null?'':' / '+d.total)+' 份回复',n+(d.total==null?'':' / '+d.total)+' received'));
   put(words,[d.title,status.textContent,count.textContent].join(' · '));
   const flags=d.board.issues.length+(d.facts.openQuestions||0);
   board.dataset.alert=flags?'yes':'no';
   board.title=t('议事板','Noticeboard')+(flags?t(' · '+flags+' 项待查看',' · '+flags+' to check'):'');
   attr(board,'aria-label',board.title);
   const note=Signals.warning(d,en);
   warn.hidden=!note;put(warn,note);
   if(panel)draw(run,true);
 }
 function show(type,run,id='',focusKey=''){
   if(panel==='desk'&&type!=='desk')actions.dismissDesk();
   if(!panel)opener=root.getRootNode().activeElement;
   const resume=type==='board'&&returnToBoard;
   returnToBoard=type==='replies'&&panel==='board'?boardPlace():null;
   if(type==='replies'){archivePage=0;revealKey=focusKey}
   if(type==='board'&&!resume)stepPage=0;
   panel=type;member=id;body.scrollTop=0;
   side.hidden=false;draw(run);closeSide.focus({preventScroll:true});
   if(resume)resumeBoard(resume);
 }
 function hide(){
   if(!panel)return false;
   if(panel==='desk')actions.dismissDesk();
   panel=member='';returnToBoard=null;side.hidden=true;clearNew();body.replaceChildren();
   for(const icon of [board,home,inbox,work])attr(icon,'aria-expanded','false');
   (opener?.isConnected&&!opener.hidden?opener:back).focus({preventScroll:true});
   return true;
 }
 function draw(run,refreshing=false){
   const d=run.snapshot,homes=panel==='homes',journal=panel==='board';
   for(const [key,icon] of [['homes',home],['board',board],['replies',inbox],['desk',work]])attr(icon,'aria-expanded',panel===key);
   if(panel==='desk'){
     if(!refreshing){clearNew();body.replaceChildren();side.dataset.panel='desk'}
     actions.paintDesk({body,side,heading,run,refreshing,member});
     return
   }
   const active=root.getRootNode().activeElement;
   const key=active?.dataset?.key;
   const old=body.scrollTop;
   put(heading,journal?t('广场议事板','Town noticeboard'):homes?t('小镇住户','Residents'):d.archive?t('本章记录','Chapter events'):t('已收到的回复','Received replies'));
   attr(side,'aria-label',heading.textContent);
   const boardFocus=refreshing&&journal&&key&&body.contains(active)?boardPlace():null;
   const continuing=refreshing&&panel==='replies';
   const pin=continuing?anchor():null;
   if(!continuing){clearNew();body.replaceChildren()}
   side.dataset.panel=panel;
   if(journal){
     const deskLink=button(body,'deskLink',d.archive?'book':'desk',d.archive?t('切换回放章节','Replay chapters'):t('打开工作桌','Open work desk'),()=>actions.desk());
     deskLink.dataset.key='open-desk';
     Bulletin.draw(body,run,actions,en,{el,button,put,attr,mark,stepPage,windowSize,pager:(node,n)=>pager(node,stepPage,n,page=>{
       stepPage=page;draw(run);
       const section=body.querySelector('[data-section=steps]');
       section?.scrollIntoView({block:'start'});section?.querySelector('input')?.focus({preventScroll:true})
     })});
   }else if(homes){
     for(const a of run.residents){
       const b=button(body,'house',a.offline?'moon':'home',a.name,()=>actions.visit(a.id));
       b.dataset.key=a.id;
       const facts=Board.homeText(d,a,en);
       const state=a.offline?word('sleeping',en):a.enrolled?
         (a.id===d.chair?t('主理 · ','Chair · '):'')+(a.standby?t('待命','Standby'):Signals.label(d,a,en)||word(a.status,en)):facts;
       const address=String(a.address+1).padStart(2,'0');
       const extra=(a.enrolled||a.offline)&&['outside','busy'].includes(d.street[a.address].state)?' · '+facts:'';
       const house=el('b','houseNumber',b,address);
       b.prepend(house);b.dataset.address=address;
       el('small','',b,state+extra);b.append(mark('next'));attr(b,'aria-label',address+' · '+a.name+' · '+state+extra);
     }
     el('p','help',body,t('点选一栋房子串门。房间里的小动作只影响画面。','Visit a home. Room interactions are purely visual.'));
   }else{
     const prefix=document.createDocumentFragment();
     const choices=el('div','filters',prefix);
     for(const p of [{name:t('全部','All'),id:''},...d.members]){
       const f=button(choices,'','',p.name,()=>{member=p.id;archivePage=0;draw(run);body.scrollTop=0});
       f.dataset.key=p.id||'all';attr(f,'aria-pressed',p.id===member);
     }
     const peer=d.members.find(a=>a.id===member);
     if(peer){
       const line=el('div','peer',prefix);
       el('strong','',line,peer.name);el('span','',line,Signals.label(d,peer,en)||word(peer.status,en));
       if(!d.archive)button(line,'sendTo','mail',t('发消息','Message'),()=>actions.desk('mail',peer.id));
       button(line,'peek',peer.offline?'moon':'home',peer.offline?t('离线休息','Offline'):t('串门','Visit'),()=>actions.visit(peer.id));
     }
     const notes=Signals.summary(d,en);
     if(!peer&&notes.length){
       const facts=el('div','facts',prefix);
       for(const line of notes)el('div','',facts,line);
     }
     const all=member?d.receipts.filter(r=>r.who===member):d.receipts;
     let records=all;
     if(d.archive&&all.length>windowSize){
       const pages=Math.ceil(all.length/windowSize);
       if(revealKey){
         const match=all.findIndex(r=>r.key===revealKey);
         if(match>=0)archivePage=Math.floor((all.length-1-match)/windowSize)
       }
       archivePage=Math.min(pages-1,archivePage);
       const end=all.length-archivePage*windowSize;
       records=all.slice(Math.max(0,end-windowSize),end);
       pager(prefix,archivePage,pages,page=>{
         archivePage=page;draw(run);body.scrollTop=0;body.querySelector('.pageField')?.focus({preventScroll:true})
       })
     }
     revealKey='';
     if(!records.length){
       const waiting=el('div','empty',prefix);waiting.append(mark('mail'));
       el('p','',waiting,t('还没有收到回复','No replies yet'));
       el('span','',waiting,peer?.offline?t('成员现在离线，回到任务可查看连接状态。','This member is offline. Check their connection in the task.'):
           t('这里仅显示协作中心已确认的回复。','Only confirmed replies appear here.'));
     }
     const prior=new Map(),valid=new Set(records.map(r=>r.key));
     for(const child of Array.from(body.children)){
       const id=child.dataset.receipt;
       if(id&&valid.has(id))prior.set(id,child);
       else child.remove();
     }
     for(const id of unread)if(!valid.has(id))unread.delete(id);
     body.prepend(prefix);
     let before=body.querySelector('article'),abovePin=!!pin;
     for(const receipt of records.slice().reverse()){
       const peer=d.members.find(a=>a.id===receipt.who);
       const oldCard=prior.get(receipt.key),previous=contentOf.get(oldCard);
       const keep=previous&&previous.who===receipt.who&&previous.source===receipt.source&&previous.text===receipt.text;
       const card=keep?oldCard:el('article');
       if(!oldCard&&abovePin)unread.add(receipt.key);
       if(oldCard?.contains(pin?.text||null))abovePin=false;
       if(oldCard&&!keep){
         if(oldCard===before)before=before.nextElementSibling;
         oldCard.remove();
       }
       if(card===before)before=card.nextElementSibling;
       else body.insertBefore(card,before);
       if(!keep){
         card.dataset.receipt=receipt.key;
         contentOf.set(card,{who:receipt.who,source:receipt.source,text:receipt.text});
       }else{
         for(const part of Array.from(card.children))
           if(!part.matches('.replyText,.roundVersions'))part.remove();
       }
       const summary=document.createDocumentFragment();
       const meta=el('div','byline',summary);
       el('strong','',meta,receipt.author||peer.name);
       const round=receipt.round?t('第 '+receipt.round+' 轮','Round '+receipt.round)+' · ':'';
       el('span','',meta,round+word(receipt.stage,en));
       if(receipt.at)el('time','',meta,new Date(receipt.at).toLocaleTimeString(en?'en-US':'zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}));
       const details=Signals.details(d,receipt,en);
       if(details.length){
         const proof=el('div','evidence',summary);
         proof.dataset.kind=receipt.route||'';
         if(receipt.copyMissing||receipt.coverage==='unverified'||receipt.image&&receipt.image!=='verified')proof.dataset.kind='check';
         for(const note of details)el('span','',proof,note);
       }
       card.prepend(summary);
       const text=keep?card.querySelector('.replyText'):el('div','replyText',card);
       text.dir='auto';
       if(!text.dataset.round){
         if(!keep||!receipt.text)put(text,receipt.text||Signals.brief(d,receipt,en));
         if(receipt.source&&!receipt.text)void actions.showRound(receipt,text);
       }
       for(const file of receipt.files){const note=el('div','file',card);note.append(mark('task'),document.createTextNode(file.name))}
       if(d.complete||d.archive){
         const options=el('div','replayLinks',card);
         const jump=button(options,'locate','play',t('回看这一步','Replay this step'),()=>actions.locate(receipt.key));
         jump.dataset.key='to-'+receipt.key;
         attr(jump,'aria-label',t('回看这一步','Replay this step')+' · '+peer.name+' · '+round+word(receipt.stage,en));
         if(receipt.recipients)for(const move of run.timeline.filter(v=>v.source===receipt.key)){
           const to=d.members.find(p=>p.id===move.target);
           const view=button(options,'trace','mail',t('交给 ','To ')+to.name,()=>actions.locate(move.key));
           view.dataset.key='to-'+move.key;
           attr(view,'aria-label',t('回看原件交接','Replay file handoff')+' · '+peer.name+' → '+to.name);
         }
       }
     }
   }
   restore(pin,old);
   if(continuing)showNew();
   if(boardFocus)resumeBoard(boardFocus);
   else if(key)Array.from(body.querySelectorAll('[data-key]')).find(b=>b.dataset.key===key)?.focus({preventScroll:true});
 }
 function reveal(run,key,line){
   const receipt=run.snapshot.receipts.find(r=>r.key===key);
   if(!receipt)return;
   show('replies',run,receipt.who,key);
   const card=Array.from(body.querySelectorAll('article')).find(c=>c.dataset.receipt===key);
   if(!card)return;
   const node=card.querySelector('.replyText');
   let target=card;
   if(Number.isSafeInteger(line)&&receipt.text){
     const parts=receipt.text.split(/\r?\n/);
     if(line>=0&&line<parts.length){
       node.textContent=line?parts.slice(0,line).join('\n')+'\n':'';
       target=el('mark','finding',node,parts[line]);
       if(line+1<parts.length)node.append(document.createTextNode('\n'+parts.slice(line+1).join('\n')));
     }
   }
   card.classList.add('selectedReply');
   target.tabIndex=-1;target.focus({preventScroll:true});
   body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top-14;
 }
 function room(a,sleep,covered,record){
   const active=!!a;visit.hidden=!active;
   labels.hidden=controls.hidden=bar.hidden=!!a;
   if(!active)return;
   caption(interact,sleep?'quilt':'paper',sleep?(covered?t('收起毯子','Fold blanket'):t('盖上小毯子','Tuck in')):
     t(record.verb,({workshop:'Fly plane',books:'Turn page',stars:'Light up',whale:'Feed fish'})[a.kind]||'Play'));
   put(who,a.name+' · '+(sleep?word('sleeping',en):t(a.house,'Home')));
   put(habit,sleep?t('靠在软椅上，正睡得香。','Fast asleep in a cozy chair.'):
     t(record.habit,'A little break at home.'));
   visit.dataset.resident=a.id;visit.dataset.sleep=String(sleep);
 }
 function tick(run,at,paused,rate,night,overview){
   const d=run.snapshot,end=(run.complete||d.archive)&&at>=run.end;
   const playback=run.complete||d.archive;
   const slot=TownStory.slot(run,at);
   const active=slot&&at>=slot.start-.19&&at<slot.land+.558?slot:null;
   let mode=run.replay?t('任务回放','Replay'):!d.connected?t('暂时离线','Offline'):playback?t('已完成','Complete'):
     d.status==='running'?t('跟随任务','Live'):word(d.status,en);
   const alone=run.order.length===1&&run.lead===run.sender;
   let event=!d.started?word(d.status,en):end?(run.complete?t('大家都到家了','Everyone is home'):t('记录到此为止','End of record')):at>=run.back?t('各自回家','Going home'):
     at>=run.finish?t('任务完成','Task complete'):at>=run.review?t('整理成果','Collecting results'):
     at<(alone?.35:1.44)?t(alone?'准备出发':'发出邀请',alone?'Getting ready':'Inviting the team'):
     at<run.meet-.19?t('前往广场','Meeting at the square'):
     at<run.work?t('广场集合','Gathering'):active?
     run.order.find(p=>p.id===active.id).name+' · '+word(active.stage,en):
     run.replay?t('分工协作','Collaborating'):playback?t('回复已收齐','All replies received'):d.attention?t('请核对原单','Check the receipt'):
     t('等待新回复','Waiting for replies');
   if(active?.route==='personal')event=run.order.find(p=>p.id===active.id).name+t(' · 独立交回',' · Returns folder');
   if(!active&&at>=run.work&&at<run.hold&&d.board.individual)event=d.board.kind==='split'?t('分别分工','Individual roles'):t('独立答复','Independent replies');
   if(active?.target){
     const p=run.order.find(p=>p.id===active.id),q=run.order.find(p=>p.id===active.target);
     const short=v=>p.art===q.art?v.name.replace(/^(Gemini|Codex|Claude)\s+/i,''):v.name;
     const task=active.route==='review'?t('互评','Review'):active.route==='file'?t('原件','File'):
       active.route==='merge'?t('汇总','Summary'):t('协助','Help');
     event=short(p)+' → '+short(q)+' · '+task+(active.quantity>1?' × '+active.quantity:'');
   }
   if(!run.replay&&d.connected&&!playback&&at>=run.hold-.01){
     const dep=d.facts.dependencies[0];
     if(d.board.workingTogether)event=t(d.board.parallel.length+' 人同时进行',d.board.parallel.length+' working in parallel');
     if(dep&&!d.attention)event=d.members.find(p=>p.id===dep.who).name+t(' 等 ',' waits for ')+d.members.find(p=>p.id===dep.needs).name;
     if(d.speaker)event=d.members.find(p=>p.id===d.speaker).name+t(' · 发言中',' · Speaking');
     if(d.stage==='waiting_quota'||d.note==='search'||d.note==='closing')event=d.note==='closing'?t('等待汇总','Wrapping up'):
       d.note==='search'?t('查找资料','Researching'):word('waiting_quota',en);
   }
   if(!run.replay&&(!d.connected||(!playback&&d.status!=='running')))event=t('已收 '+d.receipts.length+' 份回复',d.receipts.length+' replies received');
   if(run.replay&&slot&&!end&&at<run.review)mode=t('回放','Replay')+' · '+
     (slot.route==='file'?t('原件签收','File receipt'):(slot.ordinal+1)+'/'+run.throws.length);
   if(active?.archiveKind==='post')event=t('公开信给 ','Note to ')+run.order.find(p=>p.id===active.id).name;
   if(active?.archiveKind==='answer')event=run.order.find(p=>p.id===active.id).name+t(' · 回信',' · Reply');
   put(phaseText,event);attr(phaseText,'title',event);put(hint,mode);bar.dataset.mode=playback?'replay':'live';
   play.hidden=speed.hidden=restart.hidden=slider.hidden=!playback;
   follow.hidden=false;
   caption(follow,'aim',overview?t('跟随镜头','Follow'):t('小镇全景','Overview'));
   if(playback){
     caption(play,end?'replay':paused?'play':'pause',end?t('重新播放','Replay'):paused?t('继续回放','Resume replay'):t('暂停回放','Pause replay'),false);
     put(speed,rate+'×');attr(speed,'aria-label',t('播放速度 ','Speed ')+rate+'×');
     slider.max=String(Math.ceil(run.end*100)/100);slider.value=String(end?slider.max:at);
     attr(slider,'aria-valuetext',event+' · '+Math.floor(at)+' / '+Math.ceil(run.end)+'s');
   }
   caption(light,night?'sun':'moon',night?t('切换白天','Switch to day'):t('切换夜晚','Switch to night'),false);
 }
 return {el:$,work,nav,canvas,labels,stage,scene,reveal,side,bar,controls,visit,warn,leave,busy,interact,refresh,show,hide,room,tick,
   get panel(){return panel},get member(){return member}};
}
export {makeView,el,mark,attr,put,button,caption};
