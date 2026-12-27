import {el,put,attr,mark,button} from './controls.mjs';
import {Notebook} from './notebook.mjs';
import {Seal} from './seal.mjs';
import {word} from './progress.mjs';

function makeDesk(ui,host,en,signal){
 const t=(zh,eng)=>en?eng:zh;
 const drafts=new Map();
 let body,view,tab='work',peer='',channel='private',panel,heading,status;
 let stamp=0,request=0,api,model,who,refreshTimer,composer,scope,selected,selectedBook,selectedIndex=0;
 let tip=null,lastFocus,activeFile='',lastPose='',scrollKey='',locked=false,mailTimer,thread,saveTimer;
 const active=id=>stamp===id&&!signal.aborted&&ui.panel==='desk';
 const action=(where,id,icon,text,fn,cls='')=>{
   const b=button(where,cls,icon,text,fn);b.dataset.do=id;return b
 };
 const iconLink=(where,key,icon,text,fn)=>action(where,key,icon,text,fn,'paperLink');
 const line=(place,s,c='deskHint')=>el('p',c,place,s);
 const head=(place,s)=>el('h3','deskHeading',place,s);
 const flow=place=>el('div','deskFlow',place);
 const notify=(s='',error=false)=>{
   if(!status)return;
   status.hidden=!s;put(status,s);status.dataset.bad=String(error);
   attr(status,'role',error?'alert':'status')
 };
 const explain=e=>e?.name==='TimeoutError'||e?.name==='TypeError'?t('暂时无法确认结果。请先刷新记录，避免重复提交。','Could not confirm. Refresh the record before submitting again.'):
   String(e?.message||t('请先核对原任务。','Check the original task.')).slice(0,280);
 const field=(place,tag,name,max,cls='')=>{
   const x=el(tag,cls,place);attr(x,'aria-label',name);x.placeholder=name;
   if(max)x.maxLength=max;
   return x
 };
 const draft=(box,key,initial='')=>{
   box.value=drafts.get(key)??initial;
   box.addEventListener('input',()=>drafts.set(key,box.value));
   return box
 };
 const canWrite=()=>!!api&&host.connected()&&!host.current().archive&&!model?.readOnly;
 function pop(){
   if(!tip)return false;
   tip.remove();tip=null;
   if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;return true
 }
 function open(next='work',member='',options={}){
   pop();tab=next;peer=member;
   if(next==='mail')channel=options.mode||'private';
   if(next==='work')scrollKey=options.key||'';
   if(host.current().archive)tab='journal';
   host.openPanel()
 }
 function menu(id,x,y,owner){
   const d=host.current(),a=d.members.find(m=>m.id===id);
   if(!a||d.archive)return false;
   pop();
   lastFocus=owner||ui.canvas;
   tip=el('div','townMenu',ui.el);attr(tip,'role','menu');attr(tip,'aria-label',a.name);
   const label=el('strong','',tip,a.name);label.style.color='#26534b';
   const item=(key,icon,text,fn)=>{
     const b=action(tip,key,icon,text,()=>{pop();fn()});
     attr(b,'role','menuitem');return b
   };
   const send=item('compose','mail',t('发送消息','Send a message'),()=>open('mail',id));
   item('answers','chat',t('查看回复','Read replies'),()=>host.answers(id));
   item('visit','home',t('去家里看看','Visit home'),()=>host.visit(id));
   tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,x||14))+'px';
   tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,y||14))+'px';
   tip.onkeydown=e=>{
     if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
       e.preventDefault();const buttons=Array.from(tip.querySelectorAll('button'));
       const at=buttons.indexOf(e.target),n=buttons.length;
       buttons[e.key==='Home'?0:e.key==='End'?n-1:(at+(e.key==='ArrowUp'?-1:1)+n)%n].focus()
     }else if(e.key==='Tab')pop()
   };
   send.focus({preventScroll:true});return true
 }
 ui.el.addEventListener('pointerdown',e=>{
   if(tip&&!tip.contains(e.target)){pop();e.stopPropagation();e.preventDefault()}
 },{capture:true,signal});
 window.addEventListener('resize',pop,{signal});
 function dismiss(){
   stamp++;request++;clearTimeout(refreshTimer);clearTimeout(mailTimer);clearTimeout(saveTimer);
   pop();thread=null;composer=null;model=null;status=view=panel=body=heading=null
 }
 function paint({body:area,side,heading:title,run,refreshing}){
   if(refreshing&&body===area){
     if(!host.connected()&&api){notify(t('连接已断开。草稿留在这里，恢复后再提交。','Offline. Your draft is kept here.'),true);lock()}
     else if(api&&tab==='work')queueRefresh();
     else if(api&&tab==='handoff')lock();
     else if(api&&tab==='mail'){lock();scheduleMail(60)}
     return
   }
   dismiss();
   body=area;panel=side;heading=title;
   const now=run.snapshot,historical=!!now.archive;
   api=historical?null:host.port();
   scope=now.key;
   if(historical)tab='journal';
   else if(tab==='handoff')tab='work';
   put(heading,historical?t('回放手记','Replay journal'):t('广场工作桌','Square desk'));
   attr(panel,'aria-label',heading.textContent);
   if(!historical){
     const nav=el('nav','deskTabs',area);attr(nav,'aria-label',t('工作桌','Desk'));
     for(const [id,name,icon] of [['work',t('办理','Tasks'),'task'],['mail',t('信箱','Mail'),'mail'],['journal',t('手记','Journal'),'book']]){
       const b=action(nav,id,icon,name,()=>{if(tab!==id)open(id,peer,{mode:channel})});
       attr(b,'aria-pressed',tab===id||tab==='vault'&&id==='mail')
     }
   }
   status=el('div','deskStatus',area);status.hidden=true;
   view=el('section','deskPage',area);view.dataset.view=tab;
   if(tab==='journal'){journal();return}
   if(!api){
     if(tab==='mail'){
       const a=now.members.find(m=>m.id===peer)||now.members[0];
       head(view,a.name);
       line(view,t('这是离线场景，不能寄出消息。连接融合副本后可选择私聊或项目公开。','Offline scene. Use the connected hub to send a private or public message.'));
       iconLink(view,'offline-replies','chat',t('查看已收回复','Read replies'),()=>host.answers(a.id))
     }else{
       head(view,t('这份示例只供观看','Read-only example'));
       line(view,t('在融合副本中可以在这里处理待办、收取文件或给住户写信。','Open this desk in the hub for actions, files and mail.'));
       iconLink(view,'open-journal','book',t('打开本地手记并回放','Replay a local journal'),()=>open('journal'));
       iconLink(view,'review','board',t('看议事板','Read noticeboard'),host.board)
     }
     return
   }
   notify(t('正在核对任务…','Checking the task…'));
   void refresh()
 }
 function queueRefresh(){
   clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>refresh(true),220)
 }
 async function refresh(quiet=false){
   const id=stamp,seq=++request;
   if(!api||!active(id))return;
   try{
     const next=await api.read('desk');
     if(!active(id)||seq!==request)return;
     const same=model&&JSON.stringify(next)===JSON.stringify(model);
     const focus=body.getRootNode().activeElement;
     const editing=quiet&&tab==='work'&&(body.contains(focus)&&focus.matches('textarea,input,select')||!!view.querySelector('.deskConfirm'));
     if(!editing)model=next;
     host.files(next.files);
     if(!quiet)notify();
     if(!same&&!editing){
       const pos=body.scrollTop;
       if(tab==='work')work();
       if(tab==='mail')mail();
       if(tab==='vault'){
         const index=host.current().members.findIndex(p=>p.id===peer),c=next.contacts[index];
         if(c&&c.name===host.current().members[index]?.name)privateArchive(c);
         else line(view,t('请重新选择成员。','Select a recipient again.'))
       }
       if(quiet)body.scrollTop=pos
     }else if(!same&&quiet&&tab==='work'){
       notify(t('进度有更新。当前草稿已保留。','Progress changed. Draft kept.'));
       iconLink(status,'reload','replay',t('刷新','Refresh'),()=>{model=null;void refresh()})
     }
     lock()
   }catch(e){
     if(!active(id)||seq!==request)return;
     notify(explain(e),true);
     if(!view.querySelector('[data-do=refresh]'))iconLink(view,'refresh','replay',t('重新核对','Check again'),()=>refresh())
   }
 }
 function lock(){
   if(!body)return;
   for(const b of body.querySelectorAll('[data-write]'))b.disabled=locked||!canWrite()||b.dataset.blocked==='true';
 }
 function writeBtn(p,key,icon,title,cb,cls='solid'){
   const b=action(p,key,icon,title,cb,cls);
   b.dataset.write='yes';b.disabled=locked||!canWrite();return b
 }
 // Only follow receipts created in this view. Poll their tiny state field
 // even if the user closes the drawer. Reading an old page never animates it.
 const waiting=new Map(),unread=new Map();
 let receiptTimer,checking=false;
 function badge(){
   const live=!host.current().archive;
   ui.work.dataset.mail=live&&unread.size?'new':live&&waiting.size?'waiting':'none';
   const slot=body?.querySelector('.mailAlerts');
   if(!slot)return;
   slot.replaceChildren();
   for(const info of unread.values()){
     const m=host.current().members.find(p=>p.id===info.person);
     if(!m)continue;
     iconLink(slot,'read-letter','mail',m.name+' · '+(info.ok?t('有新回信','New reply'):t('投递待核对','Check delivery')),()=>{
       open('mail',info.person,{mode:info.mode})
     });
   }
 }
 function advance(nonce,state){
   const info=waiting.get(nonce);
   if(!info)return;
   const ok=state==='replied';
   if((ok||state==='accepted')&&!info.sent){
     info.sent=true;
     if(!host.current().archive)host.mail(info.person,false)
   }
   if(!ok&&state!=='uncertain'&&state!=='failed')return;
   waiting.delete(nonce);
   if(ok&&!host.current().archive)host.mail(info.person,true);
   if(!thread||thread.key!==info.key||thread.query||document.hidden)unread.set(info.key,{...info,ok});
   if(thread&&!thread.query&&!thread.reading)scheduleMail(60);
   badge()
 }
 function watchReceipts(ms=900){
   if(!waiting.size||checking||signal.aborted)return;
   clearTimeout(receiptTimer);
   receiptTimer=setTimeout(async()=>{
     if(signal.aborted||document.hidden||host.current().archive)return;
     if(!host.connected()){watchReceipts(3000);return}
     checking=true;
     try{
       for(const [nonce,info] of [...waiting]){
         if(signal.aborted||host.current().archive)break;
         try{
           const r=await host.port().read('receipt',{mode:info.mode,nonce});
           if(!signal.aborted)advance(nonce,r.state);
         }catch{if(++info.misses>6)advance(nonce,'uncertain')}
       }
     }finally{checking=false;watchReceipts(2600)}
   },ms)
 }
 function track(nonce,info){
   waiting.set(nonce,{...info,sent:false,misses:0});badge();watchReceipts(95)
 }
 signal.addEventListener('abort',()=>{clearTimeout(receiptTimer);waiting.clear();unread.clear()},{once:true});
 async function send(data,done,posted){
   if(!canWrite()||locked)return;
   const id=stamp,port=api;
   locked=true;lock();notify(t('正在提交…','Saving…'));
   try{
     const r=await port.write({...data,nonce:crypto.randomUUID()});
     if(!signal.aborted&&posted)posted(r);
     if(!active(id))return;
     if(done)await done(r);
     else{
       await refresh();
       if(active(id))notify(t('已提交。请以最新回执为准。','Submitted. Check the latest receipt.'))
     }
   }catch(e){
     if(active(id)){
       notify(explain(e),true);
       if(tab==='work')iconLink(status,'reload','replay',t('重新核对','Check again'),()=>{model=null;void refresh()})
     }
   }
   finally{locked=false;lock()}
 }
 function guard(place,trigger,text,yes,doIt){
   const old=place.querySelector('.deskConfirm');
   old?.remove();
   const box=el('div','deskConfirm',place);
   line(box,text,'confirmText');
   const row=flow(box);
   const cancel=action(row,'cancel','',t('取消','Cancel'),()=>{box.remove();trigger.focus()});
   writeBtn(row,'confirm','check',yes,()=>{box.remove();doIt()});
   cancel.focus();box.scrollIntoView({block:'nearest'})
 }
 function handoffList(box,items,mode='work',contact=''){
   const key=JSON.stringify(items||[]);
   if(box.dataset.pending===key)return;
   box.replaceChildren();box.dataset.pending=key;box.hidden=!items?.length;
   if(box.hidden)return;
   const band=el('div','relayBand',box);
   el('strong','',band,t('接力单','Manual relay'));
   el('small','',band,t('需手动转交','Operator required'));
   for(const a of items){
     const state=a.sent?t('登记回信','Record reply'):t('待转交','Forward');
     const b=action(box,'handoff-open',a.sent?'chat':'paper',state+' · '+a.member,()=>slip(a,mode,contact),'subtle');
     b.dataset.agent=a.agent
   }
 }
 async function slip(a,mode,contact){
   clearTimeout(refreshTimer);clearTimeout(mailTimer);clearTimeout(saveTimer);
   thread=null;composer=null;
   const id=++stamp,work=mode==='work',person=peer,key='slip/'+scope+'/'+mode+'/'+contact+'/'+a.id;
   const fields={mode,ticket:a.id,...(work?{}:{contact})};
   request++;tab='handoff';view.dataset.view=tab;view.dataset.mode=mode;
   view.replaceChildren();body.scrollTop=0;notify();
   const back=()=>open(work?'work':'mail',person,{mode});
   iconLink(view,'handoff-back','back',work?t('返回办理','Back to tasks'):t('返回信箱','Back to mail'),back);
   const label=work?t('分工','Task'):mode==='private'?t('私聊','Private'):t('项目公开','Project');
   head(view,label+' · '+a.member);
   const card=el('div','workForm',view);
   let data;
   try{data=await api.read('handoff',fields)}
   catch(e){if(active(id))notify(explain(e),true);return}
   if(!active(id))return;
   if(a.code!==data.code){notify(t('接力单已变化，请返回核对。','The handoff changed. Go back and check.'),true);return}
   const sendStep=(step,text)=>send({action:'handoff',...fields,code:data.code,step,confirm:true,...(text?{text}:{})},
     r=>{
       if(step==='sent')return slip(a,mode,contact);
       if(r.state!=='incomplete')return back();
       card.replaceChildren();notify();
       line(card,t('成员报告材料不全。已结束这张接力单，未将报告当作成果，也没有重发。请核对原文和材料。','The member reported missing material. This handoff has closed. No answer was recorded or resent. Review the source and materials.'),'deskProblem');
       iconLink(card,'incomplete-back','back',work?t('查看工作进度','Check progress'):t('核对信箱','Check mail'),back)
     },()=>{if(step!=='sent')drafts.delete(key)});
   const agent=a.agent==='claude'?'Claude':'Gemini';
   const band=el('div','relayBand',card);
   el('b','',band,data.sent?t('2 / 2  收回信','2 / 2  Receive'):t('1 / 2  转交','1 / 2  Forward'));
   el('code','',band,data.code);
   if(!data.sent){
     line(card,t('请先核对内容，再粘贴到 '+agent+' 的全新空白对话。每单用一个新对话，关闭项目上下文，不要混用私聊。','Review the text and paste it into a fresh '+agent+' chat with no project context. Use a different chat for every request, including private mail.'),'privacyNote');
     const fieldBox=field(card,'textarea',t('本次接力原文','Handoff text'),0,'relayText');
     fieldBox.value=data.prompt;fieldBox.readOnly=true;fieldBox.spellcheck=false;
     const copy=action(card,'handoff-copy','paper',t('复制本单','Copy handoff'),async()=>{
       try{
         await navigator.clipboard.writeText(data.prompt);
         if(active(id))notify(t('已复制。请在目标对话里发出后再确认。','Copied. Confirm only after sending it in the target chat.'))
       }catch{
         if(!active(id))return;
         fieldBox.focus();fieldBox.select();notify(t('原文已选中，请手动复制。','Text selected. Copy it manually.'))
       }
     },'subtle');
     copy.setAttribute('aria-label',t('复制本单给 ','Copy handoff for ')+agent);
     line(card,t('转交可能使用模型额度。这里只记录你的确认，无法核验外部身份。','Forwarding may use credits. Confirmation is yours. The service cannot verify the external identity.'));
     const sent=writeBtn(card,'handoff-sent','check',t('我已在 '+agent+' 发出','I sent it in '+agent),()=>{
       guard(card,sent,t('确认已在正确的新对话发出？本操作只登记，不会代发。','Confirm you sent this in the correct new chat. This only records your confirmation.'),t('确认送出','Mark sent'),()=>sendStep('sent'))
     })
   }else{
     line(card,t('你已确认送出，无需重发。将 '+agent+' 含首行校验码的完整回复粘贴到这里。','Marked sent. Do not resend. Paste the entire '+agent+' response including its first-line receipt code.'),'privacyNote');
     const answer=draft(field(card,'textarea',t('粘贴含校验码的回信','Reply with receipt code'),24100,'relayText'),key);
     answer.spellcheck=false;
     const record=writeBtn(card,'handoff-answer','check',t('核对并登记回信','Check and record reply'),()=>{
       if(!answer.value.trim()){answer.focus();return}
       guard(card,record,work?t('登记后可继续后续分工并使用预算。','Recording may resume the run and use the remaining budget.'):
         mode==='public'?t('这份回信会写入项目公开记录。','This reply will be public in the project.'):t('只登记在这个收件人的私聊中。','Save only in this recipient’s private mail.'),t('登记回信','Record reply'),()=>sendStep('answer',answer.value))
     })
   }
   const stop=iconLink(card,'handoff-stop','',t('结束这张接力单','Close this handoff'),()=>{
     guard(card,stop,t('结束后不能再登记本单。已发送的内容无法撤回，不会自动重发。','You cannot register a reply later. Sent messages cannot be recalled. No automatic retry.'),t('结束接力','Close handoff'),()=>sendStep('cancel'))
   });
   lock()
 }
 function work(){
   view.replaceChildren();
   const d=host.current(),v=model;
   const who=(name,i)=>v.contacts[i]?.name||name;
   const meta=el('div','deskSummary',view);
   el('strong','',meta,word(d.status,en));
   el('span','',meta,t('已收 '+d.receipts.length+' 份回复',d.receipts.length+' replies'));
   iconLink(meta,'refresh','replay',t('刷新','Refresh'),()=>{model=null;void refresh()});
   el('div','mailAlerts',view);badge();
   if(v.readOnly)line(view,t('当前任务只读。','This task is read-only.'));
   if(v.handoffs?.length)handoffList(el('div','relayQueue',view),v.handoffs);
   for(const err of v.errors)line(view,err,'deskProblem');
   if(v.controls.length){
     const row=flow(view);
     const names={pause:t('暂停','Pause'),resume:t('继续','Resume'),recheck:t('复查回执','Check receipts')};
     for(const id of v.controls.filter(k=>Object.hasOwn(names,k))){
       const go=()=>send({action:id,revision:v.revision,...(id==='resume'?{confirm:true}:{})});
       const b=writeBtn(row,id,id==='resume'?'play':id==='pause'?'pause':'check',names[id],()=>{
         if(id==='resume')guard(view,b,t('按照原有分工和预算继续，将可能产生后续调用。','Continue within the original budget? Further calls may use credits.'),names[id],go);
         else go()
       },'subtle')
     }
     const id=v.controls.find(k=>['note','intervene','say'].includes(k));
     if(id){
       const key='control/'+scope+'/'+id,say=id==='say';
       head(view,say?t('在群聊里插话','Add to group chat'):t('给后续步骤补充要求','Update upcoming steps'));
       const form=el('div','workForm',view);
       const input=draft(field(form,'textarea',say?t('所有参加者可见','Visible to the group'):t('已经发出的工作保持原样','Only applies to future work'),id==='note'?300:1200),key);
       writeBtn(form,id,'paper',say?t('发送到群聊','Send to group'):t('提交补充','Add update'),()=>{
         if(!input.value.trim()){input.focus();return}
         void send({action:id,text:input.value,revision:v.revision},async()=>{
           drafts.delete(key);input.value='';model=null;await refresh();
           notify(t('已记录，正在执行的步骤不会重发。','Saved. No calls repeated.'))
         })
       })
     }
   }
   for(const q of v.pending){
     head(view,t('待你决定','Your decision'));line(view,q.question,'decisionText');
     const form=el('div','workForm',view),key='decision/'+scope+'/'+q.index;
     const input=draft(field(form,'textarea',t('决定将写入项目记忆','This decision goes into project memory'),500),key);
     const b=writeBtn(form,'decide','check',t('记录决定','Save decision'),()=>{
       if(!input.value.trim()){input.focus();return}
       guard(form,b,t('这条决定会随项目记忆共享。确认保存吗？','Share this decision with project memory?'),t('确认记录','Save'),()=>send({
         action:'decision',revision:v.revision,index:q.index,text:input.value}))
     })
   }
   for(const j of v.missing){
     head(view,j.agent+' · '+t('补齐材料','Missing material'));
     line(view,j.report,'decisionText');
     const form=el('div','workForm',view);
     const input=draft(field(form,'textarea',t('填写补充说明','Add missing details'),1200),'material/'+j.run);
     const file=field(form,'select',t('本项目已有的文字资料','Project text file'));
     file.append(new Option(t('仅补充文字','Text only'),''));
     for(const f of v.materials)file.append(new Option(f.name,f.id));
     const b=writeBtn(form,'supplement','paper',t('补交并重跑','Submit and retry'),()=>{
       if(!input.value.trim()){input.focus();return}
       guard(form,b,t('向 '+j.agent+' 补交，并重新执行该步骤。可能计费。','Send to '+j.agent+' and retry this step? This can use credits.'),t('确认重跑','Retry'),()=>send({
         action:'supplement',confirm:true,revision:v.revision,task:j.task,agent:j.agent,run:j.run,text:input.value,file:file.value}))
     })
   }
   for(const j of v.copies){
     head(view,t('正文已收，副本缺失','Copy missing'));
     writeBtn(view,'copy','task',t('补存 '+j.agent+' 的副本','Restore '+j.agent+' copy'),()=>send({action:'copy',revision:v.revision,...j}));
     line(view,t('只补存现有回复，不重新调用成员。','Saves the existing reply without a new call.'))
   }
   if(v.restore&&!v.readOnly){
     head(view,t('成稿已收到','Final reply received'));
     writeBtn(view,'restore-final','task',t('补存成稿','Save final file'),()=>send({
       action:'restore-final',revision:v.revision,key:v.restore.key
     },async r=>{
       scrollKey=v.restore.key;await refresh();
       notify(t('已保存 ','Saved ')+r.file.name)
     }));
     line(view,v.restore.name+' · '+t('按原文补存，不再调用成员。','Save the exact text without another call.'))
   }
   if(v.files.length){
     head(view,t('已收文件','Delivered files'));
     for(const f of v.files){
       const row=el('div','fileRow',view);
       el('b','fileFormat',row,Notebook.extension(f.name)||'FILE');
       const text=el('div','fileInfo',row);
       el('strong','',text,f.name);
       line(text,(f.origin==='copy'?t('共享副本','Shared copy'):f.origin==='original'?t('交付原件','Original'):t('正文存档','Saved text'))+' · '+bytes(f.size));
       const b=button(row,'paperLink','download',t('下载 ','Download ')+f.name,()=>api.download(f.id),false);b.dataset.do='download';
       if(f.key===scrollKey)row.dataset.match='yes'
     }
   }
   if(v.take.length&&!v.readOnly){
     head(view,t('把回复存成文件','Save a reply as a file'));
     const form=el('div','workForm',view);
     const pick=field(form,'select',t('已核对的回复','Verified reply'));
     for(const r of v.take.slice().reverse())pick.append(new Option(who('',r.who)+' · '+word(r.stage,en)+' · '+r.excerpt.slice(0,24),r.key));
     if(v.take.some(e=>e.key===scrollKey))pick.value=scrollKey;
     const quote=line(form,'','deskQuote');
     const name=field(form,'input',t('文件名','File name'),110);
     const select=()=>{
       const r=v.take.find(a=>a.key===pick.value);put(quote,r.excerpt);
       const base=d.title.split(/[|｜·。！？\n]/)[0].trim().replace(/[<>:"/\\|?*]/g,'').slice(0,42).trim();
       const suffix=v.files.length===0&&v.take.at(-1)===r?'':'-'+who('Reply',r.who)+'-'+word(r.stage,en);
       const title=(base||who('Reply',r.who))+suffix;
       let out=title+'.md',n=1;
       while(v.files.some(f=>f.name.toLowerCase()===out.toLowerCase()))out=title+'-'+(++n)+'.md';
       name.value=out
     };
     pick.onchange=select;select();
     writeBtn(form,'save','task',t('存入项目文件','Save to project'),()=>send({action:'save',revision:v.revision,name:name.value,key:pick.value},async r=>{
       const key=pick.value;scrollKey=key;
       await refresh();
       notify(t('已保存 ','Saved ')+r.file.name);
       if(d.complete)iconLink(status,'show-saved','play',t('回看交稿','Replay delivery'),()=>host.locate(key))
     }));
     line(form,t('按原文保存为 Markdown，不发起新请求。','Saves unmodified Markdown without another call.'))
   }
   if(!v.restore&&!v.files.length&&!v.take.length&&!v.missing.length&&!v.pending.length)
     line(view,t('收到回复后，可在这里保存并下载。','Save and download replies here when they arrive.'));
   if(v.contacts.length){
     head(view,t('给成员写信','Message a member'));
     const row=flow(view);
     for(const [i,c] of v.contacts.entries())iconLink(row,'recipient','mail',c.name,()=>open('mail',d.members[i].id));
     line(view,t('也可以右键小人或长按名字。','Or right-click a character or hold a name.'))
   }
   if(scrollKey)view.querySelector('[data-match]')?.scrollIntoView({block:'nearest'});
   scrollKey=''
 }
 const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';

 function mail(){
   view.replaceChildren();
   const d=host.current(),index=Math.max(0,d.members.findIndex(x=>x.id===peer));
   const c=model.contacts[index];who=c;
   if(!c||!d.members[index]||c.name!==d.members[index].name){
     line(view,t('成员已改变，请重新点选。','The roster changed. Select the recipient again.'));return
   }
   peer=d.members[index].id;
   const route=el('div','letterTo',view);
   const to=el('label','',route,t('收件人','To'));to.htmlFor='letterContact';
   const picker=field(route,'select',t('收件人','Recipient'));picker.id=to.htmlFor;
   for(const [i,v] of model.contacts.entries())picker.append(new Option(v.name,d.members[i].id));
   picker.value=peer;
   picker.onchange=()=>open('mail',picker.value);
   const modes=el('div','letterModes',view);
   for(const [key,label,icon] of [['private',t('私聊','Private'),'lock'],['public',t('项目公开','Project'),'home']]){
     const b=action(modes,key,icon,label,()=>{if(channel!==key)open('mail',peer,{mode:key})});
     attr(b,'aria-pressed',channel===key)
   }
   const direct=channel==='private',key=scope+'/'+c.contact+'/'+channel;
   const person=peer,mode=channel;
   if(direct)iconLink(route,'vault','lock',t('备份','Archive'),()=>open('vault',person));
   view.dataset.mode=channel;
   line(view,direct?t('只有你和 '+c.name+' 的独立收信会话可见。私信不会进入工作记录或交接记忆。','Only you and '+c.name+' in an isolated conversation. Omitted from shared records and memory.'):
     t('点名 '+c.name+'，本任务成员都能看。后续工作会带上近期公开留言，已经发出的请求不变。','Addressed to '+c.name+'. The team can read it. Future steps get recent public messages.'),'privacyNote');
   const tickets=el('div','relayQueue',view);tickets.hidden=true;
   const search=field(view,'input',t('搜索往来','Search mail'),80,'deskSearch');search.type='search';
   const list=el('div','letters',view);list.tabIndex=0;attr(list,'aria-label',t('本机消息记录','Local messages'));
   const more=action(list,'older','clock',t('更早的消息','Older messages'),()=>older(),'paperLink');more.hidden=true;
   const hint=line(list,t('正在取信…','Loading…'),'mailEmpty');
   const newMail=action(view,'new-mail','mail',t('有新消息','New messages'),()=>{list.scrollTop=list.scrollHeight;newMail.hidden=true},'newLetters');newMail.hidden=true;
   thread={tickets,manual:c.manual,list,more,hint,older:0,rows:new Map(),key,direct,contact:c.contact,newMail,query:'',search,version:0};
   search.oninput=()=>{
     clearTimeout(saveTimer);const local=thread;
     saveTimer=setTimeout(()=>{
       if(thread!==local)return;
       local.query=search.value.trim();local.rows.clear();local.older=0;
       more.hidden=true;list.replaceChildren(more,hint);hint.hidden=false;void readMail()
     },200)
   };
   list.onscroll=()=>{if(list.scrollHeight-list.scrollTop-list.clientHeight<22)newMail.hidden=true};
   if(!canWrite()||!c.available||direct&&!c.isolated){
     line(view,model.readOnly?t('任务只读。','Read-only task.'):
       t('当前没有可验证的独立收信会话。不会改投其他住户。','No isolated conversation available. This will not be redirected.'),'deskProblem')
   }else{
     composer=el('div','letterCompose',view);
     const input=draft(field(composer,'textarea',direct?t('给 '+c.name+' 写私信','Private message to '+c.name):t('向大家公开，点名 '+c.name,'Address '+c.name+' publicly'),1200),key);
     const ask=el('label','letterAsk',composer);
     const box=el('input','',ask);box.type='checkbox';box.checked=!!c.isolated;box.disabled=direct||!c.isolated;
     ask.append(document.createTextNode(c.manual?(direct?t('私聊 · 需手动转交','Private · Forward manually'):t('请对方回信 · 需手动转交','Request reply · Forward manually')):direct?t('独立回信 · 1 次额外调用','Separate reply · 1 extra call'):
       c.isolated?t('请收件人回信 · 1 次额外调用','Request a reply · 1 extra call'):t('只留言 · 没有额外调用','Post only · No extra call')));
     if(c.manual)ask.title=t('要收回信，请打开接力单，转到新的空白对话。','Open the handoff and use a new chat for a reply.');
     const row=flow(composer),left=el('small','remaining',row);
     const title=()=>c.manual&&box.checked?(direct?t('准备私信','Prepare private mail'):t('公开并准备接力','Post and prepare relay')):direct?t('发送私信','Send privately'):t('公开发送','Post publicly');
     const post=writeBtn(row,'post','paper',title(),async()=>{
       if(!input.value.trim()||input.disabled||locked)return;
       const text=input.value,ask=box.checked;
       input.readOnly=true;
       await send({action:'send',ask,contact:c.contact,mode,text},async r=>{
         input.value='';update();
         if(thread?.key!==key)return;
         if(thread.query){search.value='';search.dispatchEvent(new Event('input'))}
         else await readMail(false,true);
         if(thread?.key===key&&(!ask||waiting.has(r.nonce)))notify(r.manual&&!tickets.hidden?'':r.manual?t('正在准备接力单…','Preparing handoff…'):r.state==='saved'?t('已写入公开记录。','Published to the project.'):t('信已存到本机，正在等回执。','Saved locally. Waiting for delivery.'))
       },r=>{
         if(drafts.get(key)===text)drafts.delete(key);
         if(ask)track(r.nonce,{person,mode,key})
       });
       input.readOnly=false
     });
     function update(){
       const label=title();put(post.querySelector('span'),label);attr(post,'aria-label',label);post.title=label;
       const awaiting=c.manual&&box.checked&&!tickets.hidden;
       const ok=!!input.value.trim()&&!awaiting;post.dataset.blocked=String(!ok);lock();
       put(left,awaiting?t('请先处理上封信','Finish the last handoff'):input.value.length+' / 1200')
     }
     thread.update=update;box.onchange=update;input.oninput=update;update();
     input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();post.click()}};
     if(innerWidth>700)requestAnimationFrame(()=>{if(input.isConnected)input.focus({preventScroll:true})})
   }
   void readMail(false,true)
 }
 function scheduleMail(ms=1400){
   clearTimeout(mailTimer);
   if(thread&&api)mailTimer=setTimeout(()=>{if(!document.hidden&&host.connected())void readMail();else if(thread)scheduleMail(2000)},ms)
 }
 function older(){if(thread?.older&&!thread.reading)void readMail(true)}
 function drawMail(row,prior){
   const card=prior?.node||el('div','letterPair');
   card.dataset.seq=String(row.seq);
   const date=ms=>new Date(ms).toLocaleString(en?'en-US':'zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
   if(!prior){
     const by=el('div','letterBy',card);
     el('b','',by,row.kind==='decision'?t('决定','Decision'):row.kind==='note'?t('补充','Update'):t('我 → ','You → ')+row.name);
     el('time','',by,date(row.time));
     el('p','letterOut',card,row.text).dir='auto'
   }
   let footer=card.querySelector('small');
   if(!footer)footer=el('small','letterState',card);
   const label={sending:t('已存本机 · 正在投递','Saved · Sending'),saved:t('已公开 · 不另行调用','Published · No extra call'),
     accepted:t('已投递 · 等待回信','Delivered · Awaiting reply'),replied:t('已回信','Replied'),
     uncertain:t('回执待核对 · 可能计费，未重发','Unconfirmed · May incur charges. Not resent.'),failed:t('未投递','Not sent')};
   if(row.manual)Object.assign(label,{sending:t('已存本机 · 待转交','Saved · Forward manually'),accepted:t('人工确认送出 · 等回信','Marked sent · Awaiting reply'),replied:t('已登记人工回信','Manually recorded reply')});
   put(footer,label[row.state]||'');footer.dataset.state=row.state;
   if(row.answer&&!prior?.answer){
     const by=el('div','letterBy incoming',card);el('b','',by,row.name);el('time','',by,date(row.replied));
     el('p','letterIn',card,row.answer).dir='auto'
   }
   return {node:card,answer:!!row.answer,state:row.state}
 }
 async function readMail(previous=false,stick=false){
   const x=thread;if(!x||!api)return;
   const {list,more,rows}=x,version=++x.version;
   x.reading=true;
   try{
     const data=await api.read(x.direct?'private':'public',{...(x.direct||x.manual?{contact:x.contact}:{}),...(previous?{before:x.older}:{}),...(x.query?{q:x.query}:{})});
     if(thread!==x||version!==x.version)return;
     if(x.manual&&!previous){
       const previous=x.tickets.hidden;
       handoffList(x.tickets,data.handoffs,x.direct?'private':'public',x.contact);
       if(previous!==x.tickets.hidden)x.update?.()
     }
     const bottom=list.scrollHeight-list.scrollTop-list.clientHeight<22;
     const oldTop=list.scrollTop,oldHeight=list.scrollHeight,first=list.querySelector('.letterPair'),frag=document.createDocumentFragment();
     let changed=false,pending=false;
     for(const row of data.rows){
       advance(row.nonce,row.state);
       const old=rows.get(row.seq);
       pending||=['sending','accepted'].includes(row.state);
       if(old&&old.state===row.state)continue;
       const next=drawMail(row,old);rows.set(row.seq,next);
       if(!old)frag.append(next.node);
       changed=true
     }
     if(!x.query&&!previous&&!document.hidden&&unread.delete(x.key))badge();
     if(!first||previous)x.older=data.before;
     more.hidden=!x.older;
     x.hint.hidden=rows.size>0;
     if(!rows.size)put(x.hint,x.query?t('没有匹配的消息','No matches'):x.direct?t('还没有私信','No private messages yet'):t('还没有公开留言','No public messages yet'));
     list.insertBefore(frag,previous?first:null);
     if(previous)list.scrollTop=oldTop+list.scrollHeight-oldHeight;
     else if(stick||bottom)list.scrollTop=list.scrollHeight;
     else if(changed)x.newMail.hidden=false;
     if(rows.size>200&&!previous&&bottom){
       // Bound live DOM while allowing deliberate scrollback.
       for(const node of Array.from(list.querySelectorAll('.letterPair')).slice(0,rows.size-120)){rows.delete(+node.dataset.seq);node.remove()}
       x.older=+list.querySelector('.letterPair').dataset.seq;more.hidden=false
     }
     if(!pending&&data.rows.at(-1)?.state==='replied'&&status&&!status.hidden&&!status.dataset.bad.includes('true'))notify();
     if(!previous)scheduleMail(pending?850:6500)
   }catch(e){if(thread===x&&x.version===version){notify(explain(e),true);scheduleMail(4500)}}
   finally{if(x.version===version)x.reading=false}
 }

 // Unlock only inside this drawer. No password or decoded import is sent to
 // the hub. Encrypted archives have no route into a live thread or handoff.
 function privateArchive(c){
   const id=stamp,recipient=peer,port=api;
   view.replaceChildren();
   const back=iconLink(view,'leave-vault','back',t('返回私聊','Back to private mail'),()=>open('mail',recipient));
   head(view,t('私聊备份','Private archives'));
   line(view,t('只在这台设备上解锁。导入后单独存放，不会追加到工作、公开手记或成员记忆。','Unlock on this device. Imported archives stay separate from work, public journals and member memory.'),'privacyNote');
   if(!globalThis.crypto?.subtle){line(view,t('此浏览器不支持本机加密，请使用本机副本窗口。','Local encryption unavailable. Open the local hub window.'),'deskProblem');return}
   const home=el('div','vaultHome',view),pane=el('div','vaultPane',view);
   const saveFile=raw=>{
     const u=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}));
     const a=el('a','',view);a.href=u;a.download='私聊备份-'+new Date().toISOString().slice(0,10)+'.townmail';
     a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),15000)
   };
   const backHome=()=>{
     pane.replaceChildren();home.hidden=false;notify();back.focus({preventScroll:true})
   };
   function reader(raw,v,stored){
     pane.replaceChildren();home.hidden=true;notify();
     head(pane,v.name+' · '+v.letters.length+t(' 封',' letters'));
     line(pane,v.topic,'decisionText');
     line(pane,t('私聊存档 · 只读','Private archive · Read only'),'chapterOrigin');
     const row=flow(pane);
     action(row,'seal-close','lock',t('锁上','Lock'),backHome,'subtle');
     iconLink(row,'seal-download','download',t('另存密文','Copy encrypted file'),()=>saveFile(raw));
     if(!stored&&canWrite()){
       const keep=writeBtn(pane,'seal-keep','book',t('保存加密副本到本机','Store encrypted copy'),()=>send({action:'seal',raw},async r=>{
         keep.remove();notify(r.duplicate?t('本机已有这份存档。','Already on this device.'):t('已保存密文。下次仍需口令。','Encrypted copy saved. The passphrase is required again.'));
         await shelf()
       }))
     }
     const search=field(pane,'input',t('搜索此存档','Search archive'),80,'deskSearch');
     search.type='search';search.autocomplete='off';
     const listing=el('div','vaultRows',pane);
     let rows=v.letters;
     const show=(end=rows.length)=>{
       listing.replaceChildren();
       if(!end){line(listing,t('没有匹配的私信','No matches'));return}
       const first=Math.max(0,end-50),top=flow(listing);
       if(first)iconLink(top,'seal-older','prev',t('更早','Earlier'),()=>show(first));
       line(top,(first+1)+' – '+end+' / '+rows.length);
       if(end<rows.length)iconLink(top,'seal-newer','next',t('更新','Later'),()=>show(Math.min(rows.length,end+50)));
       for(let i=end-1;i>=first;i--){
         const r=rows[i],card=drawMail({...r,seq:i+1,name:v.name,kind:'post'}).node;
         listing.append(card)
       }
     };
     search.oninput=()=>{
       if(!active(id))return;
       clearTimeout(saveTimer);
       saveTimer=setTimeout(()=>{
         if(!active(id)||!search.isConnected)return;
         const q=search.value.trim();
         rows=q?v.letters.filter(m=>m.text.includes(q)||m.answer?.includes(q)):v.letters;show()
       },200)
     };
     show();lock();pane.querySelector('button')?.focus({preventScroll:true})
   }
   function form(raw=null,stored=false){
     if(!active(id))return;
     home.hidden=true;pane.replaceChildren();notify();
     const out=raw===null;
     if(out){
       head(pane,t('导出你与 '+c.name+' 的私聊','Export mail with '+c.name));
       line(pane,t('只导出当前任务中这位成员的信件。请另处保管口令，遗忘后无法找回。','This member and task only. Keep a separate copy of the passphrase. It cannot be recovered.'))
     }else head(pane,t('打开私聊存档','Unlock archive'));
     const pass=()=>{
       const fieldName=pane.querySelector('.passphrase')?t('再次输入口令','Repeat passphrase'):t('口令，至少 10 个字符','At least 10 characters');
       const b=field(pane,'input',fieldName,256,'passphrase');b.type='password';b.autocomplete='new-password';b.spellcheck=false;return b
     };
     const one=pass(),two=out?pass():null;
     const row=flow(pane);
     const cancel=action(row,'seal-cancel','',t('取消','Cancel'),backHome,'subtle');
     const confirm=action(row,out?'seal-pack':'seal-open',out?'download':'lock',out?t('加密并下载','Encrypt & save'):t('解锁预览','Unlock'),async()=>{
       if(!Seal.validPass(one.value)){notify(t('口令至少需要 10 个字符。','Enter at least 10 characters.'),true);one.focus();return}
       if(out&&one.value!==two.value){notify(t('两次输入的口令不一致。','Passphrases do not match.'),true);two.focus();return}
       const secret=one.value;one.value='';if(two)two.value='';
       confirm.disabled=cancel.disabled=one.disabled=true;if(two)two.disabled=true;
       notify(out?t('正在加密…','Encrypting…'):t('正在解锁…','Unlocking…'));
       try{
         if(out){
           const data=await port.read('private-export',{contact:c.contact});
           if(!active(id)||!confirm.isConnected)return;
           const payload=await Seal.pack(data,secret);
           if(!active(id)||!confirm.isConnected)return;
           saveFile(payload);backHome();
           notify(t('已生成加密文件，共 '+data.letters.length+' 封。','Encrypted '+data.letters.length+' letters.'))
         }else{
           const data=await Seal.unpack(raw,secret);
           if(active(id)&&confirm.isConnected)reader(raw,data,stored)
         }
       }catch(e){
         if(!active(id)||!confirm.isConnected)return;
         notify(out?explain(e):t('口令不正确或文件不完整。未导入。','Wrong passphrase or damaged file. Nothing imported.'),true);
         confirm.disabled=cancel.disabled=one.disabled=false;if(two)two.disabled=false;one.focus()
       }
     },'solid');
     one.focus()
   }
   const options=flow(home);
   action(options,'seal-export','download',t('导出此私聊','Export conversation'),()=>form(),'subtle');
   const file=el('input','',home);file.type='file';file.accept='.townmail';file.hidden=true;
   attr(file,'aria-label',t('导入加密私聊','Import encrypted mail'));
   action(options,'seal-import','upload',t('导入存档','Open archive'),()=>file.click(),'subtle');
   file.onchange=async()=>{
     const source=file.files?.[0];file.value='';if(!source)return;
     try{
       if(source.size>Seal.max||!source.size)throw Error();
       const raw=await source.text();Seal.inspect(raw);
       if(active(id)&&!home.hidden)form(raw)
     }catch{if(active(id))notify(t('请选择有效的 .townmail 文件，最大 16 MiB。','Choose a .townmail archive up to 16 MiB.'),true)}
   };
   line(home,t('口令保护导出文件和导入存档。日常私聊保存在本机数据库，没有单独加密。','Only backups are passphrase-protected. Live mail is stored in the local database without separate encryption.'));
   const library=el('div','recordShelf',home);
   async function shelf(before=0){
     try{
       const rows=await port.read('vaults',before?{before}:{});if(!active(id))return;
       if(!before)library.replaceChildren();
       library.querySelector('[data-do=more-vaults]')?.remove();
       if(!before&&rows.length)head(library,t('本项目的加密存档','Encrypted archives in this project'));
       for(const f of rows){
         const title='#'+f.seq+' · '+new Date(f.saved).toLocaleString(en?'en-US':'zh-CN',{hour12:false})+' · '+bytes(f.size);
         iconLink(library,'vault-load','lock',title,async()=>{
           try{const data=await port.read('vault',{book:f.seq});if(active(id)&&!home.hidden)form(data.raw,true)}
           catch(e){if(active(id))notify(explain(e),true)}
         })
       }
       if(rows.length===30)iconLink(library,'more-vaults','clock',t('更多存档','More'),()=>shelf(rows.at(-1).seq))
     }catch(e){if(active(id))notify(explain(e),true)}
   }
   void shelf()
 }
 function disk(book){
   const payload=JSON.stringify(Notebook.validate(book));
   const u=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
   const a=el('a','',view);a.href=u;a.download=(book.name||'小镇').replace(/[\\/:*?"<>|]/g,'-').slice(0,48)+'-公开手记.town.json';
   a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),15000)
 }
 function journal(){
   view.replaceChildren();
   const id=stamp,now=host.current(),live=!!api&&!now.archive;
   if(now.archive&&host.canReturn())iconLink(view,'return','back',t('回到当前任务的小镇','Return to live town'),host.restore);
   head(view,t('公开手记','Public journal'));
   line(view,t('记录成员回复、公开留言、交接顺序和文件名。私信、附件内容和登录信息不写入手记。','Includes public replies, mail, handoffs and file names. Omits private mail, attachments and credentials.'));
   const row=flow(view);
   const input=el('input','',view);input.type='file';input.accept='.json,application/json';input.hidden=true;attr(input,'aria-label',t('选择手记','Choose a journal'));
   action(row,'import','upload',t('导入手记','Import'),()=>input.click(),'subtle');
   let intent=0;
   const read=async(route,options,save=false)=>{
     const current=++intent;
     try{
       notify(t('整理手记中…','Opening journal…'));
       const book=Notebook.validate(await api.read(route,options));
       if(!active(id)||intent!==current)return;
       notify();showBook(book,0,route==='book'?'library':'local');
       if(save)disk(book)
     }catch(e){if(active(id)&&intent===current)notify(explain(e),true)}
   };
   input.onchange=async()=>{
     const file=input.files?.[0];input.value='';
     if(!file||!active(id))return;
     const current=++intent;
     try{
       if(file.size>Notebook.limit)throw Error(t('请选择 16 MiB 以内的手记。','Choose a file of at most 16 MiB.'));
       const book=Notebook.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
       if(!active(id)||intent!==current)return;
       notify();showBook(book,0,'import')
     }catch(e){if(active(id)&&intent===current)notify(explain(e),true)}
   };
   if(live){
     action(row,'export','download',t('导出本任务','Export task'),()=>read('export',{},true),'subtle');
     iconLink(view,'project','book',t('预览全项目公开记录','Preview project history'),()=>read('project'));
   }
   const focus=el('div','recordPreview',view);
   const library=el('div','recordShelf',view);
   async function books(before=0){
     if(!live)return;
     try{
       const rows=await api.read('books',before?{before}:{});
       if(!active(id))return;
       if(!before)library.replaceChildren();
       library.querySelector('[data-do=more-books]')?.remove();
       if(rows.length&&!before)head(library,t('保存在本机的手记','On this computer'));
       for(const f of rows){
         const b=iconLink(library,'load','book',f.name+' · '+f.n+t(' 章',' chapters')+' · '+bytes(f.size),()=>read('book',{book:f.seq}));
         b.dataset.book=f.seq
       }
       if(rows.length===30)iconLink(library,'more-books','clock',t('更多手记','More'),()=>books(rows.at(-1).seq))
     }catch(e){if(active(id))notify(explain(e),true)}
   }
   function showBook(book,i,source){
     selectedBook=book;selectedIndex=i;selected=source;
     focus.replaceChildren();
     const chapter=book.chapters[i];
     const by=el('div','chapterOrigin',focus,source==='import'?t('导入预览 · 尚未保存','Preview · Not saved'):source==='library'?t('本机收藏','On device'):t('公开记录','Public record'));
     if(book.chapters.length>1){
       const pick=field(focus,'select',t('选择任务章节','Choose a chapter'));
       for(const [index,c] of book.chapters.entries())pick.append(new Option((index+1)+' · '+c.title.slice(0,52),String(index)));
       pick.value=String(i);pick.onchange=()=>{intent++;notify();showBook(book,+pick.value,source)}
     }
     head(focus,chapter.title);
     const docs=chapter.events.flatMap(m=>m.files);
     line(focus,chapter.cast.map(a=>a.name).join(' / ')+' · '+chapter.events.length+t(' 条记录',' events')+' · '+word(chapter.status,en));
     const navigation=flow(focus);
     if(chapter.events.length){
       action(navigation,'play-book','play',t('在小镇回放','Play in town'),()=>host.play(book,i),'solid');
     }
     if(source!=='import')iconLink(navigation,'download-book','download',t('导出','Export'),()=>disk(book));
     if(live&&source==='import'){
       writeBtn(navigation,'keep','book',t('存到本机','Keep on device'),()=>send({action:'import',raw:JSON.stringify(book)},async r=>{
         if(!by.isConnected)return;
         selected=source='library';put(by,r.duplicate?t('本机已有这份手记','Already on device'):t('已保存到本机','Saved locally'));
         navigation.querySelector('[data-do=keep]')?.remove();
         notify(t('手记已就绪，没有创建任务或派单。','Ready. No task or call created.'));await books()
       }),'subtle')
     }
     if(docs.length){
       const names=el('details','deskDetails',focus);
       el('summary','',names,t('文件清单','File manifest')+' · '+docs.length);
       for(const f of docs.slice(0,100))line(names,f.name);
       if(docs.length>100)line(names,t('仅展示前 100 项。逐步查看完整清单。','First 100. Review each event for details.'))
     }
     if(live){
       const b=iconLink(focus,'memory','leaf',t('整理给新成员的记忆','Prepare a handoff'),async()=>{
         b.disabled=true;
         const memo=await api.read('memory').catch(e=>{if(b.isConnected&&active(id)){b.disabled=false;notify(explain(e),true)}});
         if(!active(id)||!memo||!b.isConnected)return;
         b.hidden=true;
         const editor=el('div','memo',focus);
         head(editor,t('核对后再分享','Review before sharing'));
         line(editor,t('只把下列文字追加到项目记忆。请检查导入内容。多会话派单时，勾选「发送已确认的项目记忆与决策」。','Append only this text to project memory. Review imported text. Enable project memory for new multi-session tasks.'));
         if(memo.current){
           const cur=el('details','deskDetails',editor);el('summary','',cur,t('已有记忆','Current memory'));line(cur,memo.current)
         }
         let range;
         if(book.chapters.length>1){
           range=field(editor,'select',t('交接范围','Handoff scope'));
           range.append(new Option(t('只整理本章','This chapter'),'one'),
             new Option(t('按项目整理最近 '+Math.min(8,book.chapters.length)+' 章','Latest '+Math.min(8,book.chapters.length)+' chapters'),'project'))
         }
         const box=field(editor,'textarea',t('交接内容','Handoff'),4000);
         box.value=Notebook.memory(chapter,en);
         if(range){
           const notes={one:box.value};let current='one';
           range.onchange=()=>{
             notes[current]=box.value;current=range.value;
             box.value=notes[current]??Notebook.projectMemory(book,en);
             box.oninput()
           }
         }
         const space=line(editor,'');
         const commit=writeBtn(editor,'remember','check',t('确认追加到项目记忆','Append to project memory'),()=>{
           const text=box.value.trim();
           void send({action:'memory',stamp:memo.stamp,text},()=>{
             editor.replaceChildren();line(editor,t('已保存新版本。成员将在获准读取记忆时收到这些内容。','Saved. Members receive this when memory sharing is enabled.'),'privacyNote')
           })
         });
         box.oninput=()=>{
           const size=memo.current.length+(memo.current?2:0)+box.value.trim().length;
           put(space,t('合并后 ','Total ')+size+' / 4000');
           const duplicate=!!box.value.trim()&&memo.current.endsWith(box.value.trim());
           if(duplicate)put(space,t('已有相同的交接内容。','Already included.'));
           else if(size>4000)put(space,t('超出 '+(size-4000)+' 字，请精简交接内容。','Over the limit by '+(size-4000)+' characters.'));
           commit.dataset.blocked=String(!box.value.trim()||size>4000||duplicate);lock()
         };box.oninput();editor.scrollIntoView({block:'nearest'})
       })
     }
     const detail=el('details','deskDetails',focus);
     el('summary','',detail,t('逐条查看','Read timeline'));
     let start=0;
     function expand(){
       detail.querySelector('[data-do=more-entries]')?.remove();
       const end=Math.min(chapter.events.length,start+30);
       for(;start<end;start++){
         const m=chapter.events[start],card=el('div','recordEvent',detail);
         el('b','',card,Notebook.label(chapter,m,en)+' · '+word(m.stage,en));
         if(m.text)line(card,m.text,'decisionText');
         if(m.files.length)line(card,m.files.map(f=>f.name).join(' · '))
       }
       if(start<chapter.events.length)iconLink(detail,'more-entries','next',t('再看 30 条','Next 30'),expand)
     }
     detail.ontoggle=()=>{if(detail.open&&!start)expand()};
     lock()
   }
   if(now.archive){
     const a=host.record();
     if(a)showBook(a.book,a.index,selected||'local')
   }else if(live){void read('export');void books()}
   else if(selectedBook)showBook(selectedBook,selectedIndex,selected)
   else line(view,t('选择 .town.json 文件，直接在本机排演。不会联网。','Choose a .town.json recording for offline playback.'))
 }
 // One DOM label follows the same 3D position as the pooled paper model.
 const plate=el('button','parcelLabel',ui.stage);plate.type='button';plate.hidden=true;
 const fileType=el('b','',plate),fileTitle=el('span','',plate),extra=el('em','',plate);
 let shown=null,plateWidth=0,measuredAt=0;
 plate.onclick=()=>{
   if(!shown)return;
   if(host.current().archive||!host.port())host.reveal(shown.source||shown.key);
   else open('work','',{key:shown.source||shown.key})
 };
 function label(cam,typed,finished){
   const move=typed?.files;
   if(!move||!typed.anchor||ui.el.dataset.scene!=='ready'||!ui.visit.hidden){
     plate.hidden=true;shown=null;return
   }
   const f=move.files[0];
   if(move!==shown||activeFile!==f.name){
     shown=move;activeFile=f.name;plateWidth=0;
     const suffix=Notebook.extension(f.name);
     put(fileType,suffix||t('文件','File'));put(fileTitle,f.name);
     extra.hidden=move.files.length<2;put(extra,'+'+(move.files.length-1));
     plate.title=move.files.map(f=>f.name).join('\n');attr(plate,'aria-label',plate.title);
   }
   const [x,y]=cam.project(typed.anchor),w=cam.width;
   // Leave the entire square desk and the smaller bulletin board clickable.
   const py=Math.round(y+(finished?cam.scale*2.06+8:Math.min(48,cam.scale*.49)+8));
   plate.hidden=py<0||py>cam.height-50||x<0||x>w;
   if(plate.hidden)return;
   if(!plateWidth||measuredAt!==w){plateWidth=plate.offsetWidth;measuredAt=w}
   const mid=Math.round(Math.max(plateWidth/2+6,Math.min(w-plateWidth/2-6,x)));
   const pos='translate3d('+mid+'px,'+py+'px,0) translateX(-50%)';
   if(pos!==lastPose){lastPose=pos;plate.style.transform=pos}
   return {x:mid-plateWidth/2,y:py,w:plateWidth,h:34}
 }
 function sync(){
   if(!host.current().archive)watchReceipts(40);
   if(active(stamp)&&tab==='mail'&&thread&&!thread.reading)scheduleMail(85)
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()},{signal});
 return {open,menu,pop,dismiss,paint,label,sync,badge};
}
export {makeDesk};
