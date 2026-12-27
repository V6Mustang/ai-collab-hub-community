import {Board} from './board.mjs';
import {Square} from './square.mjs';
import {Signals} from './feedback.mjs';
import {word} from './progress.mjs';
import {attr,el,mark,put} from './controls.mjs';

function namesFor(ui,actions,en){
 const t=(a,b)=>en?b:a;
 const labels=new Map();
 let hit=[],measure=true,occupied=[];
 function build(story){
   ui.labels.replaceChildren();labels.clear();
   for(const a of story.residents){
     const tag=el('button','tag',ui.labels);tag.type='button';tag.dataset.who=a.id;
     tag.style.setProperty('--resident',a.tone);
     if(a.id===story.snapshot.chair)tag.append(mark('crown'));
     const name=el('strong','',tag,a.name);
     const sub=el('span','',tag);
     const voice=el('div','voice',ui.labels);voice.setAttribute('aria-hidden','true');
     let press,suppress=0;
     tag.onclick=e=>{
       if(e.detail&&performance.now()<suppress){e.preventDefault();return}
       if(tag.dataset.action==='visit')actions.visit(a.id);
       else actions.replies(a.id)
     };
     if(a.enrolled&&!story.snapshot.archive){
       tag.setAttribute('aria-haspopup','menu');
       const cancelTouch=()=>{clearTimeout(press?.timer);press=null};
       const context=(x,y)=>{
         cancelTouch();
         if(tag.isConnected&&performance.now()>=suppress&&actions.menu(a.id,x,y,tag))suppress=performance.now()+700
       };
       tag.oncontextmenu=e=>{
         e.preventDefault();
         if(e.pointerType==='mouse'){cancelTouch();actions.menu(a.id,e.clientX,e.clientY,tag)}
         else context(e.clientX,e.clientY)
       };
       tag.onpointerdown=e=>{
         cancelTouch();suppress=0;
         if(e.pointerType!=='touch'||!e.isPrimary)return;
         const x=e.clientX,y=e.clientY;
         press={x,y,timer:setTimeout(()=>context(x,y),520)}
       };
       tag.onpointermove=e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>7)cancelTouch()};
       tag.onpointerup=tag.onpointercancel=tag.onlostpointercapture=cancelTouch;
       tag.onkeydown=e=>{
         if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){
           e.preventDefault();const b=tag.getBoundingClientRect();actions.menu(a.id,b.left,b.bottom,tag)
         }
       };
     }
     labels.set(a.id,{tag,sub,name,voice,size:'',vw:0,vh:0});
   }
   measure=true;
 }
 const collide=(a,b,pad=3)=>a.x<b.x+b.w+pad&&b.x<a.x+a.w+pad&&a.y<b.y+b.h+pad&&b.y<a.y+a.h+pad;
 const place=(obj,b)=>{
   const left=Math.round(b.x),top=Math.round(b.y);
   const tr='translate3d('+left+'px,'+top+'px,0)';
   if(obj.style.transform!==tr)obj.style.transform=tr;
   obj.style.visibility='visible';
 };
 function draw(cam,s,states,at,overview,plate){
   const W=cam.width,H=cam.height,k=cam.scale,tiny=W<570||H<433;
   const inside=b=>b.x>3&&b.x+b.w<W-3&&b.y>=4&&b.y+b.h<H-4;
   const fixed=measure;
   if(fixed){
     const base=ui.stage.getBoundingClientRect();
     occupied=[ui.controls,ui.bar,ui.warn,ui.nav].filter(a=>a&&!a.hidden).map(a=>{
       const r=a.getBoundingClientRect();return {x:r.left-base.left,y:r.top-base.top,w:r.width,h:r.height};
     });
   }
   hit=[];
   const [bx,by,bz]=cam.project(Square.kiosk);
   hit.push({who:'square',action:'board',x:bx,y:by,w:Math.max(.778*k,18),h:Math.max(.449*k,16),z:bz});
   const [tx,ty,tz]=cam.project([0,.96,2]);
   hit.push({who:'square',action:'desk',x:tx,y:ty,w:Math.max(1.11*k,19),h:Math.max(.66*k,16),z:tz});
   const queue=[],blocks=occupied.slice();
   if(plate)blocks.push(plate);
   const peek=at>s.meet-.51&&at<s.back&&!!s.snapshot.started;
   if(k>32&&W>430)blocks.push({x:bx-.66*k,y:by-.36*k,w:1.32*k,h:.68*k});
   const typed=[t('代码','code'),t('文字','text'),t('图片','image'),t('清单','checklist')];
   for(const state of states){
     const {a,mode,pos,hidden,notice,enrolled}=state;
     const row=labels.get(a.id),{voice,tag,sub}=row;
     const [cx,cy,cz]=cam.project([a.lot.pos[0],1.981,a.lot.pos[2]]);
     const [px,py]=cam.project([a.lot.pos[0],.19,a.lot.pos[2]+2.317]);
     const [x,y,depth]=cam.project(pos);
     const h=state.size*k,asleep=a.offline&&hidden;
     hit.push({who:a.id,action:'visit',x:cx,y:cy,w:2.193*k,h:2.268*k,z:cz});
     if(!hidden){
       hit.push({who:a.id,action:'replies',x,y:y-.86*h,z:depth,w:Math.max(.748*h,17),h:Math.max(1.017*h,18)});
       blocks.push({x:x-.582*h,y:y-1.865*h,w:1.164*h,h:1.838*h});
     }
     const action=hidden&&(!enrolled||asleep)?'visit':'replies';
     const code=asleep?'sleeping':mode==='home'?'home':
       !enrolled?'idle':s.replay?mode:a.status;
     const waiting=!s.snapshot.started;
     const incoming=state.incoming;
     const progress=!s.replay&&enrolled&&(waiting||at>=s.work&&at<s.review)&&Signals.label(s.snapshot,a,en);
     const status=!s.replay&&state.enrolled&&at>=s.work&&at<s.review;
     const reading=status&&a.reading;
     const extra=reading&&a.status!=='done'&&['sent','running'].includes(a.status)?
       reading.percent!=null?t('分页读取 ','Reading ')+reading.percent+'%':
       reading.images?t('原图待核对','Checking image'):reading.full?t('核验全文','Checking text'):'':'';
     const part=notice?.archiveKind==='post'?t('收到公开信','Public note'):notice?.archiveKind==='answer'?t('正在回信','Replying'):
       notice?.archiveKind==='decision'?t('确定方案','Decision'):notice?.archiveKind==='note'?t('收到补充','Update'):
       notice?.route==='personal'?t('单独交稿','Returning folder'):notice?.route==='review'?t('递出意见','Sharing review'):
       notice?.route==='merge'?t('交给汇总人','To summarizer'):
       notice?.route==='file'?t('交接原件','Sharing file'):notice?.route==='help'?t('递交建议','Offering help'):
       incoming?(incoming.route==='review'?t('接收意见','Receiving feedback'):incoming.route==='file'?t('接收原件','Receiving file'):t('接收成果','Receiving')):
       notice?notice.stage==='chat'?t('发言中','Speaking'):t('提交','Sending ')+typed[notice.type]:
       extra&&!a.check?extra:
       progress?progress:status&&a.standby?t('待命','On standby'):
       status&&(a.patches||a.retries)&&mode==='sent'?t('补交已收','Recovered'):
       status&&a.replaced&&mode==='work'?t('已接替','Taking over'):
       status&&a.parallel&&mode==='work'&&!a.personal?t('并行处理','In parallel'):
       mode==='work'&&a.personal?(a.assigned?t('按分工作业','Own assignment'):t('独立答复','Independent')):
       mode==='walk'?t('去广场','To the square'):
       mode==='return'?t('回家啦','Heading home'):
       mode==='invited'?(waiting?word(code,en):a.id===s.sender?t(s.order.length>1?'发出邀请':'准备出发',s.order.length>1?'Inviting':'Getting ready'):at>=s.trips.get(a.id).invited?t('收到邀请','Invited'):''):
       mode==='done'?t('完成啦','Finished'):mode==='review'?t('整理成果','Collecting results'):
       mode==='sent'?t('已回复','Answered'):
       !s.replay&&enrolled&&['queued','waiting','paused','error','stopped','interrupted'].includes(code)?word(code,en):
       mode==='work'?s.replay?t('协作中','Working'):a.stage==='reply'?t('正在答复','Writing a reply'):word(a.stage,en)+' · '+word(a.status,en):
       mode==='meet'?t('已到广场','At the square'):'';
     const badge=asleep?t('离线休息','Offline'):mode==='home'?word('home',en):
       !enrolled?Board.homeText(s.snapshot,a,en,true):'';
     const say=!hidden&&(!tiny||peek||notice||incoming||progress)?part:'';
     if(row.size!==[badge,say,action,code,a.cue,!!incoming].join('/')){
       row.size=[badge,say,action,code,a.cue,!!incoming].join('/');
       tag.dataset.action=action;
       tag.dataset.address=String(a.address+1).padStart(2,'0');
       tag.dataset.rest=asleep?'yes':'no';
       tag.dataset.inactive=enrolled?'no':'yes';
       put(sub,badge);sub.hidden=!badge;
       put(voice,say||'');voice.classList.toggle('throw',!!notice);
       voice.dataset.tone=notice?.route==='review'?'review':incoming?'catch':
         progress&&['materials','handoff','searchError','recheck'].includes(a.cue)?'check':
         progress&&['depends','quota','confirm','receiving'].includes(a.cue)?'wait':'';
       const label=a.name+' · '+(say||badge||word(a.status,en))+' · '+(action==='visit'?t('串门','Visit'):t('查看回复','Read replies'));
       attr(tag,'aria-label',label);tag.title=label+(enrolled&&!s.snapshot.archive?t(' · 右键发消息',' · Right-click to message'):'');row.dirty=true;
     }
     const priority=(notice?30:incoming?25:progress?7:0)+(enrolled?8:0)+(asleep?4:0)+(state.lead?2:0);
     queue.push({row,priority,x:hidden?px:x,y:hidden?py:y,h:hidden?0:h,say,hidden,show:!hidden||!peek||overview,who:a.id});
   }
   for(const {row} of queue){
     if(measure||row.dirty){
       row.w=row.tag.offsetWidth;row.h=row.tag.offsetHeight;
       row.vw=row.voice.offsetWidth;row.vh=row.voice.offsetHeight;row.dirty=false;
     }
   }
   const available=b=>inside(b)&&!blocks.some(c=>collide(b,c));
   queue.sort((a,b)=>b.priority-a.priority);
   for(const {row,x,y,h,show} of queue){
     const {tag,w,h:th}=row;
     const center=Math.max(4,Math.min(W-w-5,x-w/2));
     const base=y+(tiny?3:4),side=y-h*.806-th*.5;
     const opts=[[center,base],[x-w-h*.75-3,side],[x+h*.75+3,side],[center,y-2*h-th-6]];
     const b=show&&x>=0&&x<W&&y>=0&&y<H+5&&opts.map(([x,y])=>({x,y,w,h:th})).find(available);
     if(b){place(tag,b);blocks.push(b)}
     else tag.style.visibility='hidden';
   }
   for(const {row,x,y,h,say} of queue){
     const {voice,vw:w,vh:v}=row;
     const pos=Math.max(5,Math.min(W-w-5,x-w*.5)),top=y-h*2.015-v-6;
     const side=y-h*1.215-v;
     const opts=[[pos,top],[x-h*.75-w-5,side],[x+h*.75+5,side]];
     const b=say&&x>0&&x<W&&y>0&&y<H&&h>12&&opts.map(([x,y])=>({x,y,w,h:v})).find(available);
     if(b){place(voice,b);blocks.push(b)}
     else voice.style.visibility='hidden';
   }
   measure=false;
 }
 function pick(x,y){
   return hit.filter(q=>Math.abs(q.x-x)<q.w&&Math.abs(q.y-y)<q.h)
    .sort((a,b)=>Number(b.action==='replies')-Number(a.action==='replies')||Number(b.action==='board')-Number(a.action==='board')||Number(b.action==='desk')-Number(a.action==='desk')||b.z-a.z)[0];
 }
 return {build,draw,pick,dirty(){measure=true}};
}
export {namesFor};
