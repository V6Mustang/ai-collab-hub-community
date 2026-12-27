import { M } from './math.mjs';
import { Mesh } from './mesh.mjs';
import { HarborGL } from './render.mjs';
import { Village } from './village.mjs';
import { TownStory } from './story.mjs';
import { Interiors } from './interiors.mjs';
import {Signals} from './feedback.mjs';
import { Rig } from './camera.mjs';
import { snapshot, sameSnapshot } from './progress.mjs';
import { makeView } from './controls.mjs';
import { namesFor } from './labels.mjs';
import {makeDesk} from './desk.mjs';
import {Chronicle} from './chronicle.mjs';

async function mount(root,initial,{close,en,progress,signal,failed}){
 const {clamp,smooth,mix,add,sub}=M;
 const tr=(zh,eng)=>en?eng:zh;
 let latest=initial,record=initial.record||null,livePlace=null,savedFiles=[];
 let d=record?Chronicle.read(record.book,record.index):snapshot(initial);
 if(!d)throw Error('Missing task');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const saved=progress?.key===d.key&&d.complete===progress?.success?progress:null;
 let replay=!!(d.complete||d.archive),run=TownStory.make(d,replay),speed=saved?.speed||1,paused=!!saved?.paused;
 const resumeAt=saved?(saved.at+(d.complete?0:Math.min(7,(performance.now()-saved.when)/1000))):0;
 let at=reduced?run.cap:saved?clamp(resumeAt,0,run.cap):!replay&&d.receipts.length?Math.max(run.work,run.hold-run.spacing):0;
 if(!d.archive&&!d.complete&&d.status!=='running')at=run.cap;
 let tm=0,w=1,h=1,dirty=true,id=0,last=0,painted=0,budget=2700000,slow=0;
 let gl,village,cam,manual,transition,overview=false,twilight=null,light=0;
 let room=null,disposed=false,lost=false,building=false,context=0,layout=0,resizePending=true,obscured=false;
 // Replies for completed rounds are read once, on demand, in this dialog.
 const flights=[];
 function mail(who,back){
   if(reduced||disposed||d.archive||room||!d.members.some(p=>p.id===who))return;
   if(flights.length>=8)flights.splice(1,1);
   flights.push({who,back,u:0});
   invalidate()
 }
 const rounds=new Map();
 let roundReader=initial.readRound,pointSource=initial.pointAt;
 async function showRound(receipt,node){
   if(!roundReader||!receipt.source||!d.connected)return;
   const id=receipt.source;
   let entry=rounds.get(id);
   // A second member can finish the same round after its first read.
   if(!entry?.authors.has(receipt.who)){
     const authors=new Set(d.receipts.filter(r=>r.source===id).map(r=>r.who));
     entry={authors,read:roundReader(id).catch(()=>[])};
     rounds.set(id,entry);
   }
   node.dataset.round='loading';
   const fallback=node.textContent;
   node.textContent=tr('正在读取该轮回复…','Reading this round…');
   const result=await entry.read;
   if(disposed||signal.aborted||!node.isConnected)return;
   const job=result?.find(r=>r.agent===receipt.who);
   const answer=job?.text;
   if(answer&&Number.isSafeInteger(job.savedVersions)&&job.savedVersions>0){
     const line=document.createElement('div');line.className='evidence roundVersions';
     line.textContent=Signals.versions(job.savedVersions,en);node.before(line);
   }
   if(answer)node.dataset.round='ready';
   else{
     delete node.dataset.round;
     if(rounds.get(id)===entry)rounds.delete(id);
   }
   node.textContent=answer||fallback;
 }
 const actions={
   chapter:()=>record,chapterBy:dir=>{
     if(!record||!d.archive)return;
     const {book,index}=record,next=index+dir;
     if(book.chapters[next])playBook(book,next)
   },
   board:()=>panel('board'),reveal:(key,line)=>{ui.reveal(run,key,line);invalidate()},
   get pointAt(){return !d.archive&&pointSource?this.point:null},
   desk:(tab,who)=>desk.open(tab==='square'||!tab?'work':tab,who),paintDesk:x=>desk.paint(x),
   menu:(...args)=>desk.menu(...args),dismissDesk:()=>desk.dismiss(),canReturn:()=>!!livePlace,
   showRound,close:()=>{if(d.archive&&livePlace)restore();else close()},homes:()=>panel('homes'),replies:who=>panel('replies',who),hide,
   point:spot=>{if(!d.connected||!pointSource||disposed)return;
     const fn=pointSource;
     close();requestAnimationFrame(()=>fn(spot));
   },
   center:()=>look(null,false),overview:()=>look(null,!overview),zoom:r=>zoom(r),
   light:()=>{twilight=light>.47?0:1;invalidate()},
   visit,leave,interact,step:dir=>visit(run.residents[(room.person.address+dir+run.residents.length)%run.residents.length].id),
   play:()=>{if(at>=run.end)restart();else{paused=!paused;invalidate()}},
   speed:()=>{speed=speed===1?1.5:speed===1.5?2:1;invalidate()},
   locate,restart,seek:t=>{
     if(run.complete&&!replay)asReplay();
     // A range input rounds an exact end time to the nearest 0.01 second.
     at=t>=run.cap-.0051?run.cap:clamp(t,0,run.cap);
     paused=true;tm=at;invalidate();
   }
 };
 const ui=makeView(root,actions,en),canvas=ui.canvas,pins=namesFor(ui,actions,en);
 const desk=makeDesk(ui,{
   current:()=>d,connected:()=>d.connected,port:()=>latest.desk,record:()=>record,canReturn:()=>!!livePlace,
   openPanel:()=>{ui.show('desk',run);invalidate()},visit,mail,board:()=>panel('board'),answers:who=>panel('replies',who),
   files:files=>{if(!d.archive)applyFiles(files)},reveal:actions.reveal,locate,play:playBook,restore
 },en,signal);
 const taskKey=d.key;
 function attachFiles(next,files){
   const rows=new Map(next.receipts.map(r=>[r.key,r]));
   for(const f of files){
     const r=rows.get(f.key);
     if(r&&r.text===f.forText&&!r.files.some(v=>v.name===f.name&&v.origin===f.origin))r.files.push({name:f.name,kind:f.kind,origin:f.origin})
   }
 }
 function applyFiles(files){
   const next=snapshot(latest);
   if(disposed||d.archive||next?.key!==d.key)return;
   const text=new Map(next.receipts.map(r=>[r.key,r.text]));
   savedFiles=files.filter(f=>f.origin==='saved'||f.origin==='copy').map(f=>({...f,forText:text.get(f.key)}));
   attachFiles(next,savedFiles);
   if(sameSnapshot(d,next))return;
   d=next;run=TownStory.make(d,replay,run,at);
   if(ui.panel!=='desk')ui.refresh(run);
   pins.dirty();invalidate()
 }
 function reframe(next){
   desk.pop();hide();leave();flights.length=0;d=next;
   replay=!!(d.archive||d.complete);run=TownStory.make(d,replay);
   layout++;tm=at=reduced?run.cap:0;paused=false;manual=transition=twilight=null;overview=false;last=light=0;
   if(gl&&!lost&&!building)build();
   initView();desk.badge();desk.sync();resize();canvas.focus({preventScroll:true})
 }
 function playBook(book,index){
   const next=Chronicle.read(book,index);
   if(!livePlace&&!initial.record)livePlace={at,paused,speed,overview,manual};
   record={book,index};reframe(next)
 }
 function restore(){
   if(!livePlace)return;
   const state=livePlace,next=snapshot(latest);if(!next||next.key!==taskKey){close();return}
   attachFiles(next,savedFiles);record=null;livePlace=null;reframe(next);
   at=tm=clamp(state.at,0,run.cap);paused=state.paused;speed=state.speed;overview=state.overview;manual=state.manual;
   invalidate()
 }
 function readFiles(){
   const api=latest.desk;
   if(!api||!latest.hasCopies||!d.connected||d.archive)return;
   void api.read('desk').then(v=>{if(!disposed&&!d.archive&&latest.desk?.id===api.id)applyFiles(v.files)}).catch(()=>{})
 }
 function panel(view,person){
   if(ui.panel===view&&(!person||ui.member===person)){hide();return}
   ui.show(view,run,person);invalidate();
 }
 function hide(){
   const did=ui.hide();if(did)invalidate();return did;
 }
 function asReplay(){
   replay=true;run=TownStory.make(d,true);pins.build(run);pins.dirty();
 }
 function restart(){
   if(!run.complete&&!d.archive)return;
   asReplay();
   at=tm=0;paused=false;twilight=null;manual=transition=null;overview=false;
   invalidate();
 }
 function locate(key){
   if(!run.complete&&!d.archive)return;
   if(!replay)asReplay();
   const shot=run.timeline.find(item=>item.key===key);
   if(!shot)return;
   hide();leave();
   at=tm=shot.start+(reduced?.68:-.175);
   paused=reduced;twilight=null;manual=transition=null;overview=false;
   canvas.focus({preventScroll:true});pins.dirty();invalidate();
 }
 function visit(who,restoring=false){
   if(!gl||lost||building)return;
   const person=run.residents.find(a=>a.id===who);
   if(!person)return;
   if(!restoring){flights.length=0;hide()}
   transition=null;
   const mesh=new Mesh.Builder(65536);
   const sleeping=person.offline===true;
   const model=Interiors.make(mesh,person,sleeping);
   gl.visit(mesh);
   const resume=restoring&&room?.person.id===who&&room.sleeping===sleeping;
   room=resume?{...room,person,model}:{person,model,sleeping,clock:0,event:-14,covered:false,amount:0};
   ui.room(person,sleeping,room.covered,model);
   if(!restoring)ui.leave.focus({preventScroll:true});
   invalidate();
 }
 function leave(){
   if(!room)return false;
   if(gl&&!lost&&!building)gl.resume();
   room=null;ui.room(null);canvas.focus({preventScroll:true});
   if(!replay&&run.cap-at>6)at=Math.max(run.work,(d.complete?run.hold:run.cap)-run.spacing);
   pins.dirty();invalidate();return true;
 }
 function interact(){
   if(!room)return;
   if(room.sleeping){
     room.covered=!room.covered;ui.room(room.person,true,room.covered,room.model);
   }
   room.event=room.clock;invalidate();
 }
 function back(){return desk.pop()||hide()||leave()||(d.archive&&livePlace?(restore(),true):false)}
 function build(){
   const mesh=Village.buffer(run.residents.length);
   village=Village.create(mesh,run);gl.set(mesh);
 }
 // ResizeObserver runs after animation callbacks. Changing canvas dimensions
 // there clears the frame before presentation, leaving a black flash.
 function resize(){resizePending=true;pins.dirty();invalidate()}
 function sizeForPaint(){
   if(!resizePending)return;
   resizePending=false;
   w=Math.max(1,ui.stage.clientWidth);h=Math.max(1,ui.stage.clientHeight);
   const ratio=Math.min(2,devicePixelRatio||1,Math.sqrt(budget/(w*h)));
   gl.size(w*ratio,h*ratio,budget<1500000?.6:1);
 }
 function initView(){
   pins.build(run);ui.refresh(run);pins.dirty();
 }
 function onlineUpdate(input){
   if(initial.record)return true;
   const next=snapshot(input);
   if(next?.key!==taskKey)return false;
   const reloadFiles=input.hasCopies&&!latest.hasCopies;
   latest=input;
   if(d.archive)return true;
   attachFiles(next,savedFiles);
   if(reloadFiles)readFiles();
   desk.sync();
   roundReader=input.readRound;pointSource=input.pointAt;
   if(sameSnapshot(d,next))return true;
   const before=d;d=next;
   const changed=before.members.map(m=>m.id).join('/')!==d.members.map(m=>m.id).join('/');
   if(!d.complete){replay=false;paused=false}
   const previous=run;
   run=TownStory.make(d,replay,previous,at);
   const changedTrip=changed||previous.snapshot.leader!==d.leader||before.chair!==d.chair||
     !sameSnapshot(before.street.map(v=>v.id),d.street.map(v=>v.id));
   if(changedTrip||before.members.some((m,i)=>m.name!==d.members[i]?.name)){
     layout++;
     if(room)leave();
     if(gl&&!lost&&!building)build();
     pins.build(run);
   }
   if(room&&run.residents.find(a=>a.id===room.person.id)?.offline!==room.sleeping)visit(room.person.id);
   if(!d.connected)at=Math.min(at,run.cap);
   else if(reduced&&!replay)at=run.cap;
   else if(!replay&&!d.complete&&d.status!=='running')at=run.cap;
   else if(!replay&&before.complete&&!d.complete)at=run.cap;
   else if(!replay&&run.timeline.length>previous.timeline.length&&at>=previous.hold-.01){
      // Keep the previous landing when several events arrive in one update.
      const prefix=run.timeline.findIndex((r,i)=>previous.timeline[i]?.key!==r.key);
      at=Math.min(at,run.send+run.spacing*(prefix<0?previous.timeline.length:prefix));
   }
   at=clamp(at,0,run.cap);
   ui.refresh(run);pins.dirty();invalidate();
   return true;
 }
 function look(next,wide=overview,snap=false){
   manual=next;overview=wide;
   transition=cam&&!snap&&!reduced?{from:cam,elapsed:0}:null;
   invalidate();
 }
 function zoom(r,x=w/2,y=h/2,base=manual||cam,snap=false){
   if(!base||room)return;
   const defaultSpan=Rig.auto(w,h,run,-1,true).w;
   const b=Rig.manual(w,h,base);
   const next={center:base.center,yaw:base.yaw,w:clamp(base.w*r,Math.max(5,w/h*4.75),defaultSpan*1.38)};
   const c=Rig.manual(w,h,next);
   next.center=limits(add(next.center,sub(b.ground(x,y),c.ground(x,y))));
   look(next,true,snap);
 }
 function limits(p){
   const b=run.bounds;return [clamp(p[0],b.left,b.right),clamp(p[1],-1,3),clamp(p[2],b.back,b.front)];
 }
 function paint(dt,moving){
   sizeForPaint();
   const target=twilight??(run.complete?smooth(at,run.finish-.06,run.finish+2.33)*.852:0);
   light=Math.abs(light-target)<.006||reduced||paused?target:mix(light,target,Math.min(1,dt*6));
   if(room){
     room.clock+=dt;
     const age=room.clock-room.event;
     room.amount=room.covered?smooth(age,0,.58):1-smooth(age,0,.36);
     if(reduced)room.amount=Number(room.covered);
     const view=room.model.tick(room.clock,age,w,h,reduced,room.amount);
     desk.label();gl.render(view,room.clock,room.model.night,room.sleeping?.282:.636,dirty);
   }else{
     let goal=manual||Rig.auto(w,h,run,overview?-1:at,reduced);
     if(transition){
       transition.elapsed+=dt;
       const k=smooth(transition.elapsed,0,.47);
       goal=Rig.interpolate(transition.from,goal,k);
       if(k>=1)transition=null;
     }
     cam=Rig.manual(w,h,goal);
     const letter=flights[0];
     if(letter){
       letter.u+=dt/1.32;
       if(letter.u>=1)flights.shift()
     }
     const post=letter&&letter.u<1?(letter.back?'return':'out'):'idle';
     if(ui.stage.dataset.post!==post)ui.stage.dataset.post=post;
     const frame=village.tick(at,tm,{run,night:light,calm:reduced,angle:cam.yaw,letter});
     const lastMode=ui.bar.dataset.mode;
     ui.tick(run,at,paused,speed,light>.47,overview||!!manual);
     if(lastMode!==ui.bar.dataset.mode)pins.dirty();
     const plate=desk.label(cam,frame.typed,at>=run.finish);
     pins.draw(cam,run,frame.states,at,overview||!!manual,plate);
     gl.render(cam,tm,light,frame.party,dirty);
   }
   if(moving&&!dirty&&budget>1500000&&dt>.044){slow++;if(slow>30){budget=1350000;resize()}}
   else if(dt<.028)slow=Math.max(0,slow-1);
   dirty=resizePending;
 }
 function schedule(){if(!id&&!disposed&&!document.hidden&&!obscured&&!lost&&!building&&gl)id=requestAnimationFrame(frame)}
 function invalidate(){dirty=true;schedule()}
 function animate(){
   return !room&&!paused&&at<run.cap&&(run.replay||d.connected&&(d.status==='running'||d.complete));
 }
 function frame(ms){
   id=0;if(lost||disposed||building||document.hidden||obscured)return;
   try{
     const moving=animate();
     const ambient=room?!reduced||room.clock-room.event<5.2:
       !reduced&&!paused&&(at>=run.cap||!d.connected||d.status!=='running');
     const fade=Math.abs(light-(twilight??(run.complete?smooth(at,run.finish-.06,run.finish+2.33)*.852:0)))>.005;
     if(!dirty&&!transition&&!moving&&!ambient&&!fade&&!flights.length)return;
     const wait=moving||transition||fade||flights.length?15.3:room?32:48;
     if(!dirty&&ms-painted<wait){schedule();return}
     const dt=last?clamp((ms-last)/1000,0,.148):0;
     last=painted=ms;
     if(moving){
       const rate=replay||run.complete?speed:Math.min(2.18,1+Math.max(0,run.hold-at-9)*.087);
       const delta=dt*rate;
       at=Math.min(run.cap,at+delta);tm+=delta;
     }else if(ambient&&!room)tm+=dt;
     paint(dt,moving);
     schedule();
   }catch{failed()}
 }
 function pointer(){
   const points=new Map();let drag,spread,hold;
   const coords=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
   canvas.addEventListener('contextmenu',e=>e.preventDefault());
   canvas.addEventListener('pointerdown',e=>{
     if(room||!cam||lost)return;
     e.preventDefault();canvas.setPointerCapture(e.pointerId);
     const [x,y]=coords(e);points.set(e.pointerId,[x,y]);
     clearTimeout(hold);
     if(points.size===1){
       const pick=pins.pick(x,y);
       drag={x,y,pick,base:cam,moved:false,right:e.button===2,pan:e.button!==0||e.shiftKey};
       if(e.pointerType==='touch'&&pick?.who!=='square'&&pick)hold=setTimeout(()=>{
         if(drag&&!drag.moved&&points.size===1)drag.moved=desk.menu(pick.who,e.clientX,e.clientY,canvas)
       },520)
     }
     else if(points.size===2){
       const [a,b]=points.values();
       if(drag)drag.moved=true;
       spread={base:cam,len:Math.hypot(a[0]-b[0],a[1]-b[1])};
     }
   });
   canvas.addEventListener('pointermove',e=>{
     if(room||lost)return;
     const [x,y]=coords(e);
     if(!points.has(e.pointerId)){
       if(e.pointerType==='mouse')canvas.style.cursor=pins.pick(x,y)?'pointer':'grab';
       return;
     }
     points.set(e.pointerId,[x,y]);
     if(points.size===2&&spread){
       const [a,b]=points.values();
       zoom(spread.len/Math.max(8,Math.hypot(a[0]-b[0],a[1]-b[1])),(a[0]+b[0])/2,(a[1]+b[1])/2,spread.base,true);
     }else if(drag&&points.size===1&&!spread){
       const {base}=drag,dx=x-drag.x,dy=y-drag.y;
       if(!drag.moved&&Math.hypot(dx,dy)<5)return;
       clearTimeout(hold);drag.moved=true;
       if(drag.pan)look({center:limits(add(base.center,sub(base.ground(drag.x,drag.y),base.ground(x,y)))),w:base.w,yaw:base.yaw},true,true);
       else look({center:base.center,w:base.w,yaw:base.yaw-dx*.0068},true,true);
     }
   });
   function release(e){
     if(!points.has(e.pointerId))return;
     points.delete(e.pointerId);
     const canTap=drag&&!drag.moved&&e.type==='pointerup'&&points.size===0&&!room&&!lost;
     const click=drag;
     clearTimeout(hold);
     if(!points.size)drag=spread=null;
     if(canTap){
       const q=click.pick||pins.pick(...coords(e));
       if(click.right){if(q?.who&&q.who!=='square')desk.menu(q.who,e.clientX,e.clientY,canvas);return}
       if(q)actions[q.action](q.who);else hide();
     }
   }
   for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release);
   // Do not let a synthesized touch click hit an interaction that just appeared.
   canvas.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
   canvas.addEventListener('wheel',e=>{
     e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-165,165)*.00141),...coords(e));
   },{passive:false});
 }
 const observer=new ResizeObserver(entries=>{
   if(disposed)return;
   // A narrow drawer covers the whole town. Keep receiving confirmations,
   // but freeze the unseen animation and avoid GPU work until it is visible.
   const covered=!ui.side.hidden&&ui.side.clientWidth>=ui.el.clientWidth;
   if(covered!==obscured){
     obscured=covered;last=0;
     if(covered){cancelAnimationFrame(id);id=0}
   }
   if(entries.some(e=>e.target===ui.stage))resize();
   else {pins.dirty();invalidate()}
 });
 function dispose(){
   if(disposed)return;
   disposed=true;desk.dismiss();context++;cancelAnimationFrame(id);observer.disconnect();
   const ctx=canvas.getContext('webgl2');
   if(ctx&&!ctx.isContextLost())ctx.getExtension('WEBGL_lose_context')?.loseContext();
   gl=room=village=null;
   return {key:d.key,at:run.complete&&at>=run.end?0:at,when:performance.now(),speed,paused:paused&&at<run.cap,success:run.complete};
 }
 async function start(){
   const generation=++context;
   building=true;lost=false;
   try{
     gl=HarborGL.create(canvas);
     // Prepare geometry while the browser loads the original artwork.
     // A seat change during startup must still replace the earlier mesh.
     await new Promise(resolve=>setTimeout(resolve,0));
     if(signal.aborted||generation!==context||lost)return;
     const stamp=layout;
     build();
     await gl.papers(signal);
     if(signal.aborted||generation!==context||lost)return;
     if(stamp!==layout)build();
     resize();building=false;
     ui.scene('ready');
     if(room)visit(room.person.id,true);
     last=0;invalidate();
   }catch(err){
     if(signal.aborted||generation!==context||lost)return;
     building=false;lost=true;
     room=null;ui.room(null);
     ui.scene('reader',tr('三维画面暂不可用。请开启 WebGL 2，或直接查看回复。','WebGL 2 unavailable. Enable hardware acceleration or read replies here.'));
   }
 }
 initView();pointer();readFiles();
 if(initial.sample&&initial.playFrom)locate(initial.playFrom);
 if(initial.sample&&initial.openBoard)panel('board');
 for(const node of [ui.stage,ui.side,ui.bar,ui.controls,ui.warn])observer.observe(node);
 signal.addEventListener('abort',dispose,{once:true});
 canvas.addEventListener('webglcontextlost',e=>{
   if(disposed)return;
   e.preventDefault();context++;lost=true;
   ui.scene('restoring',tr('正在恢复画面…','Restoring the scene…'));
 });
 canvas.addEventListener('webglcontextrestored',()=>{if(!disposed)void start()});
 document.addEventListener('visibilitychange',()=>{last=0;invalidate()},{signal});
 root.addEventListener('keydown',e=>{
   if(lost||building||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select')||ui.panel)return;
   if(e.code==='Space'&&!e.target.closest('button')&&(room||run.complete||d.archive)){
     e.preventDefault();if(!e.repeat)(room?interact:actions.play)();
   }else if(e.key==='0'&&!room)actions.center();
   else if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!e.repeat){
     const dir=e.key==='ArrowLeft'?-1:1;
     if(room)actions.step(dir);else if(run.complete||d.archive)actions.seek(at+dir*2);
   }
 },{signal});
 void start();
 return {update:onlineUpdate,dispose,back};
}
export {mount};
