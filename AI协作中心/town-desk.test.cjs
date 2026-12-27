'use strict';
const test=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {createWorkspace}=require('./workspace.cjs'),{createLog,hash}=require('./town-log.cjs');
const {Notebook}=require('./town/notebook.mjs');
const hex=n=>randomBytes(n).toString('hex');
const wait=async fn=>{for(let i=0;i<220;i++){const r=fn();if(r)return r;await delay(6)}throw Error('Timeout')};
const fresh=(action,data={})=>({action,...data,nonce:randomUUID()});
function directory(t,close){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'town-mail-test-')));
 t.after(()=>{close();A.match(path.basename(root),/^town-mail-test-\w{6}$/);fs.rmSync(root,{recursive:true,maxRetries:4,retryDelay:80})});
 return root
}
function testHub(t){
 const root=directory(t,()=>workspace.close()),requests=[],hooks={};
 const adapter={name:'Codex',max:3,status:()=>({epoch:'a'.repeat(32),online:!hooks.offline,model:'test'}),
   async run(options){
     const {question,previous,onSent}=options,key=previous?.key||hex(16),route=hash(key).slice(0,8);
     requests.push(options);
     onSent({route});
     if(question.includes('独立私信')&&hooks.reject)throw Error('fail');
     if(hooks.hold&&options.question.includes('本轮任务'))await hooks.hold;
     const answer=question.includes('独立私信')?'Private-answer-紫叶':question.includes('公开信')?'本周改在花房':'周六夜邮 · '+options.lane;
     return {answer,handle:{key},route,model:'test'}
   }};
 const drivers={agents:()=>({codex:{online:true}}),sessionAdapters:{codex:adapter}};
 const open=()=>createWorkspace({root,drivers,onChange(){},online:()=>true});
 const workspace=open();
 const rt=workspace.get('home'),desk=rt.town(),service=rt.sessions();
 const run=(args={})=>service.submit(fresh('start',{mode:'auto',topic:'夜邮局',members:[{agent:'codex',role:'主理'},{agent:'codex',role:'写作'}],budget:4,policy:'fresh',...args})).id;
 const get=(scope,name='desk',params={})=>desk.read(scope,name,new URLSearchParams(params));
 return {rt,desk,requests,hooks,workspace,service,open,run,get}
}
test('private turn never enters the other seat, public conversation, generated memory, recording or original workflow',async t=>{
 const {desk,run,service,requests,hooks,get}=testHub(t);
 let complete;hooks.hold=new Promise(r=>complete=r);
 const id=run();await wait(()=>requests.length===1);
 const roster=get(id).contacts;
 A.equal(roster.length,2);A.notEqual(roster[0].contact,roster[1].contact);
 const direct=fresh('send',{ask:true,contact:roster[1].contact,text:'密语-牡丹',mode:'private'});
 A.deepEqual(desk.operate(id,direct),desk.operate(id,direct));
 await wait(()=>!desk.busy());
 A.equal(requests.length,2);A.equal(requests.at(-1).lane,'B');A.equal(requests[1].previous,undefined);
 A.throws(()=>desk.operate(id,{...direct,mode:'public'}),/编号/);
 A.equal(get(id,'private',{contact:roster[1].contact}).rows[0].answer,'Private-answer-紫叶');
 A.equal(get(id,'private',{contact:roster[0].contact}).rows.length,0);
 A.deepEqual(get(id,'receipt',{mode:'private',nonce:direct.nonce}),{state:'replied'});
 A.throws(()=>get(id,'receipt',{mode:'public',nonce:direct.nonce}));
 A.throws(()=>get(id,'receipt',{mode:'private',nonce:'bad'}));
 A.throws(()=>get('other','receipt',{mode:'private',nonce:direct.nonce}));
 A.equal(get(id,'public').rows.length,0);
 A.throws(()=>get(id,'private'));A.throws(()=>get(id,'private',{contact:'bad'}));
 const shared=fresh('send',{ask:true,contact:roster[0].contact,text:'公开-白兰',mode:'public'});
 desk.operate(id,shared);await wait(()=>!desk.busy());
 A.equal(get(id,'public').rows[0].state,'replied');
 complete();await wait(()=>!service.busy());
 A.equal(service.get(id).calls,4);
 A.equal(requests.length,6);
 for(const r of requests.filter((_,i)=>i!==1))A.doesNotMatch(r.question,/牡丹|紫叶/);
 for(const r of requests.slice(3))A.match(r.question,/白兰/);
 const book=get(id,'export'),raw=JSON.stringify(book);
 A.equal(book.chapters[0].events.length,6);A.match(raw,/白兰/);A.match(raw,/花房/);
 A.doesNotMatch(JSON.stringify([book,service.get(id),get(id),get(id,'public'),Notebook.memory(book.chapters[0])]),/牡丹|紫叶/);
 for(const member of service.get(id).members)A.ok(!raw.includes(member.session));
 for(const a of roster)A.ok(!raw.includes(a.contact));
 A.throws(()=>desk.operate(run(),fresh('send',{ask:true,contact:roster[0].contact,text:'过期',mode:'private'})),/收件人/);
 await wait(()=>!service.busy());
});
test('one lost private reply remains uncertain. No silent replay after a restart',async t=>{
 const {service,workspace,run,get,hooks,desk,requests,open}=testHub(t);
 const id=run();await wait(()=>!service.busy());
 hooks.reject=true;
 const contact=get(id).contacts[0].contact;
 const msg=fresh('send',{ask:true,contact,text:'待核对',mode:'private'});
 desk.operate(id,msg);await wait(()=>!desk.busy());
 A.equal(get(id,'private',{contact}).rows[0].state,'uncertain');
 const before=requests.length;
 workspace.close();
 const b=open();
 try{
   const reopened=b.get('home').town();
   reopened.operate(id,msg);A.equal(requests.length,before);
   A.equal(reopened.read(id,'private',new URLSearchParams({contact})).rows.length,1);
   A.equal(reopened.read(id,'public',new URLSearchParams()).rows.length,0)
 }finally{b.close()}
});
test('desk pause, intervention, resume use original budget and reject stale transitions',async t=>{
 const {run,service,hooks,get,desk,requests}=testHub(t);
 let resume;hooks.hold=new Promise(r=>resume=r);
 const id=run();await wait(()=>requests.length===1);
 const v=get(id).revision;
 const req=fresh('pause',{revision:v});
 desk.operate(id,req);desk.operate(id,req);A.equal(service.get(id).status,'paused');
 A.throws(()=>desk.operate(id,fresh('resume',{confirm:true,revision:v})),/进度/);
 desk.operate(id,fresh('intervene',{revision:get(id).revision,text:'加上雨天安排'}));
 resume();await delay(18);A.equal(requests.length,1);
 desk.operate(id,fresh('resume',{confirm:true,revision:get(id).revision}));
 await wait(()=>!service.busy());A.equal(requests.length,4);A.ok(requests.at(-1).question.includes('雨天安排'));
 A.equal(get(id,'export').chapters[0].events.filter(m=>m.kind==='note').length,1)
});
test('only accepted work can be saved. Preview, duplicate import and confirmed memory reuse are separate',async t=>{
 const {rt,run,get,service,desk,requests}=testHub(t);
 const id=run();await wait(()=>!service.busy());
 const d=get(id),req=fresh('save',{key:d.take.at(-1).key,revision:d.revision,name:'周六夜邮'});
 const saved=desk.operate(id,req);A.equal(saved.file.name,'周六夜邮.md');
 A.equal(rt.files.read(saved.file.id).toString(),service.get(id).messages.at(-1).answer);
 A.deepEqual(saved,desk.operate(id,req));
 A.throws(()=>desk.operate(id,{...req,nonce:randomUUID()}));
 const book=get(id,'export'),raw=JSON.stringify(book);
 A.equal(book.chapters[0].events.at(-1).files[0].name,saved.file.name);
 const a=desk.operate(id,fresh('import',{raw}));A.ok(!a.duplicate);
 A.ok(desk.operate(id,fresh('import',{raw})).duplicate);
 A.throws(()=>desk.operate(id,fresh('import',{raw:raw.slice(1)})));
 A.deepEqual(get(id,'book',{book:a.seq}),book);A.equal(get(id,'books').length,1);
 for(const obj of [{...book,secret:'extra'},{...book,version:2}]){
   A.throws(()=>Notebook.parse(JSON.stringify(obj)))
 }
 const wrong=structuredClone(book);wrong.chapters[0].events[0].who=-1;
 A.throws(()=>Notebook.validate(wrong));
 A.equal(requests.length,4);
 const before=get(id,'memory');A.equal(before.current,'');
 const text=Notebook.memory(book.chapters[0]);A.match(text,/周六夜邮/);
 desk.operate(id,fresh('memory',{text,stamp:before.stamp}));
 A.throws(()=>desk.operate(id,fresh('memory',{text:'stale',stamp:before.stamp})),/改变/);
 run({withMemory:true,members:[{agent:'codex'}],mode:'ask',topic:'新人读一读'});await wait(()=>!service.busy());
 A.match(requests.at(-1).question,/周六夜邮.md/);
 run({withMemory:false,members:[{agent:'codex'}],mode:'ask',topic:'独立工作'});await wait(()=>!service.busy());
 A.doesNotMatch(requests.at(-1).question,/周六夜邮.md/)
});
test('indexed history does not skip or repeat when new mail arrives above the cursor',t=>{
 const log=createLog(directory(t,()=>log.close()));
 const row={agent:'codex',name:'Codex A',scope:'root',contact:'resident',nonce:randomUUID(),text:'1'};
 for(let i=0;i<140;i++)log.append('public',{...row,nonce:randomUUID(),text:'第'+i+'封'});
 const first=log.page('root','public');A.equal(first.rows.length,50);
 log.append('public',row);
 let second=log.page('root','public','',first.before);
 A.equal(second.rows.at(-1).seq+1,first.rows[0].seq);
 A.equal(log.page('root','public','',0,'第130封').rows.length,1);
 A.equal(log.page('other','public').rows.length,0);
 A.throws(()=>log.page('root','private',''));A.throws(()=>log.page('root','test',''));
});


test('a file name cannot enter a handoff or a book without a matching registered original',()=>{
 const {snapshot}=require('./town/progress.mjs');
 const ref={id:'w-'+hex(8),key:'1',taskId:'t-'+hex(8),runId:'r-'+hex(8),from:'codex',to:'gemini',lead:'codex',receiver:'2',status:'done',name:'公告.png',size:2056,sha256:hash('file')};
 const file={id:ref.id,taskId:ref.taskId,runId:ref.runId,owner:ref.from,lead:ref.lead,name:ref.name,size:ref.size,sha256:ref.sha256};
 const item={id:'a-'+hex(8),agents:['codex','gemini'],lead:'codex',status:'done',handoff:true,transfers:[ref],steps:[
   {agent:'codex',kind:'work',key:'1',taskId:ref.taskId,runId:ref.runId,status:'done',text:'交付'},
   {agent:'gemini',kind:'receive',key:'2',taskId:'t-'+hex(8),runId:'r-'+hex(8),status:'done',text:'收到'}]};
 const project=f=>snapshot({type:'flow',item,deliveries:[f]});
 for(const name of Object.keys(file))A.doesNotMatch(JSON.stringify(project({...file,[name]:'wrong'})),/公告/);
 const d=project(file);A.equal(d.receipts[0].files[0].name,ref.name);A.equal(d.receipts[1].inbound[0].files[0].name,ref.name);
 const chapter=Notebook.chapter(d,0);A.equal(chapter.events[1].handoffs[0].files[0].name,ref.name);
 A.ok(!JSON.stringify(chapter).includes(file.sha256));
});


test('personal archive stays encrypted, local and separate even after import and restart',async t=>{
 const {Seal}=require('./town/seal.mjs');
 const {service,workspace,run,get,desk,requests,open}=testHub(t);
 const id=run();await wait(()=>!service.busy());
 const contact=get(id).contacts[1].contact;
 desk.operate(id,fresh('send',{ask:true,contact,mode:'private',text:'私聊中的颜色是暖黄'}));
 await wait(()=>!desk.busy());
 const data=get(id,'private-export',{contact});
 const count=requests.length,pass=hex(13);
 A.equal(data.name,'Codex B');A.equal(data.letters.length,1);
 A.throws(()=>get(id,'private-export',{contact:get(id).contacts[0].contact}));
 A.throws(()=>get(id,'private-export',{contact:'Missing'}));
 A.doesNotMatch(JSON.stringify(data),/route|contact|nonce|session/);
 const a=await Seal.pack(data,pass),b=await Seal.pack(data,pass);
 A.notEqual(a,b);A.doesNotMatch(a,/暖黄|紫叶|Codex/);
 await A.rejects(Seal.unpack(a,'not the same word'));
 await A.rejects(Seal.unpack(a,a));
 A.deepEqual(await Seal.unpack(a,pass),JSON.parse(JSON.stringify(data)));
 A.throws(()=>Notebook.parse(a));A.throws(()=>Seal.inspect(JSON.stringify(get(id,'export'))));
 A.throws(()=>desk.operate(id,fresh('seal',{raw:JSON.stringify(data)})));
 const saved=desk.operate(id,fresh('seal',{raw:a}));
 A.equal(saved.duplicate,false);
 A.equal(desk.operate(id,fresh('seal',{raw:a})).duplicate,true);
 A.deepEqual(get(id,'books'),[]);A.equal(get(id,'vaults').length,1);
 A.equal(get(id,'vault',{book:saved.seq}).raw,a);A.equal(get(id,'private',{contact}).rows.length,1);
 A.equal(requests.length,count);
 const publicRecord=JSON.stringify([get(id,'project'),get(id,'memory'),get(id,'public'),get(id,'vaults')]);
 A.doesNotMatch(publicRecord,/暖黄|紫叶|TOWNMAIL/);
 workspace.close();const b2=open();
 try{
   const raw=b2.get('home').town().read(id,'vault',new URLSearchParams({book:saved.seq})).raw;
   A.equal(a,raw)
 }finally{b2.close()}
});
test('portable encrypted mail round-trips a multi-block Unicode archive and rejects extra fields',async()=>{
 const {Seal}=require('./town/seal.mjs');
 const row={text:'🍃同一位收件人',state:'replied',answer:'甲乙丙'.repeat(5500),time:2,replied:3};
 const data={name:'Codex A',agent:'codex',topic:'茶室',letters:[row,row,row]};
 const pass=hex(18),raw=await Seal.pack(data,pass);
 A.deepEqual(await Seal.unpack(raw,pass),data);
 A.throws(()=>Seal.check({...data,prompt:'should not exist'}));
 A.throws(()=>Seal.check({...data,letters:[{...row,contact:'no'}]}));
 A.throws(()=>Seal.check({...data,letters:[{...row,text:''}]}));
 A.throws(()=>Seal.inspect(raw+'-'));
 await A.rejects(Seal.pack(data,'short'))
});
