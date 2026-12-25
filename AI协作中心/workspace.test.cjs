'use strict';
// Exercise the real workspace, files, image staging, queue, reviews and marks.
// The only driver records calls in memory; no listener, network or model.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setImmediate:flush}=require('node:timers/promises');
const {createWorkspace}=require('./workspace.cjs');
const agents=['codex','claude','gemini'];
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
function fixture(t){
 const temp=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'hub-workspace-'));
 const calls=[],offline=new Set();
 const drivers={agents:()=>Object.fromEntries(agents.map(a=>[a,{vision:true,relay:true}])),run:args=>new Promise(resolve=>{
  const c={...args};
  c.finish=(text,extra={})=>{c.finished=true;resolve({text,...extra,source:'stub',model:'synthetic'})};
  if(c.files.some(f=>f.kind==='image'))c.imageBytes=fs.readFileSync(c.files.find(f=>f.kind==='image').imagePath);
  calls.push(c);
 })};
 const init=()=>createWorkspace({root,drivers,onChange(){},online:a=>!offline.has(a)});
 let workspace=init();
 const settle=async(fn=()=> '完成')=>{
  for(const c of calls)if(!c.finished)c.finish(fn(c));
  await flush();workspace.pump();
 };
 t.after(async()=>{
  workspace.close();
  for(const c of calls)if(!c.finished)c.finish('已退出');
  await flush();
  assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^hub-workspace-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true});
 });
 return {calls,offline,settle,get w(){return workspace},get home(){return workspace.get('home')},
  restart(){workspace.close();workspace=init();workspace.pump()}};
}
const rejected=fn=>assert.throws(fn,e=>e.public===true);
test('a verified extended answer survives saving the real task as a version, restart, comparison and restore',async t=>{
 const f=fixture(t),rt=f.home,doc=rt.files.add('sample.md',Buffer.from('原文'));
 const task=rt.create({topic:'sample',agents:['gemini'],fileIds:[doc.id],requireFull:true});
 const text='🐳'.repeat(20000)+'x'.repeat(27998)+'\n尾';
 assert.equal(f.calls[0].allowLongText,true);
 f.calls[0].finish(text,{readEvidence:[{index:1,source:'file',bytes:6,mode:'full-v1'}]});
 await flush();
 const saved=rt.changed({action:'saveVersion',agent:'gemini',taskId:task.id,text:'ignored'});
 assert.equal(saved.text,text);assert.equal(saved.runId,task.jobs[0].runId);
 f.restart();
 assert.deepEqual(f.w.spaces.get('home').versions,[saved]);
 assert.equal(f.home.queue.get(task.id).jobs[0].text,text);
 const restored=f.home.changed({action:'restoreVersion',versionId:saved.id}).versions[0];
 f.restart();
 assert.deepEqual(f.w.spaces.get('home').versions,[restored,saved]);
 assert.equal(restored.text,text);assert.equal(restored.restoredFrom,saved.id);
 assert.equal(restored.sha256,saved.sha256);assert.equal(restored.agent,'gemini');
 const diff=f.home.changed({action:'compare',leftId:saved.id,rightId:restored.id});
 assert.equal(diff.lines.map(l=>l.text).join('\n'),text);assert.equal(f.calls.length,1)
});
test('one full round carries approved memory, user image marks and per-agent excerpts through the actual driver boundary',async t=>{
 const f=fixture(t),rt=f.home;
 assert.deepEqual(rt.summary().members,agents);
 rt.changed({action:'memory',text:'会议厅朝东'});
 rt.changed({action:'decision',text:'保留主入口'});
 rt.changed({action:'model',model:'local-stub-model',effort:'high'});
 const photo=rt.files.add('入口.png',pixel),doc=rt.files.add('要求.md',Buffer.from('周末开放'));
 const mark=(action,extra={})=>rt.marks.request({fileId:photo.id,action,...extra});
 mark('add',{box:[100,250,30,55],text:'复核斜坡'});
 const original=rt.create({topic:'评估入口',agents,fileIds:[doc.id,photo.id],imageMode:'original'});
 const id=original.id;
 assert.equal(f.calls.length,3);assert(f.w.busy());
 for(const c of f.calls){
  assert.match(c.context,/会议厅朝东/);assert.match(c.context,/保留主入口/);
  assert.match(c.context,/复核斜坡/);assert.match(c.context,/100,250,30,55/);
  assert.equal(c.modelChoice.model,'local-stub-model');assert.equal(c.modelChoice.effort,'high');
  assert.equal(c.files[0].text,'周末开放');assert(c.imageBytes.equals(pixel));
  assert(!c.context.includes(c.files[1].imagePath));
 }
 await f.settle(c=>'初稿'+c.agent+(c.agent==='codex'?'\n[[MARK 1 110 260 0 0]] 增加座位':''));
 assert(!f.w.busy());
 assert.deepEqual(mark('list').marks.map(m=>m.author),['user','codex']);
 rejected(()=>rt.reviews.start({id,moderator:'claude',rounds:1,auto:true}));
 rt.reviews.start({id,moderator:'claude',rounds:1,auto:true,imageMode:'original'});
 assert.equal(f.calls.length,6);assert(!rt.canRemove(doc.id));
 rejected(()=>rt.control({id,action:'archive'}));
 rejected(()=>rt.control({id:rt.reviews.get(id).currentId,action:'stop'}));
 rejected(()=>rt.changed({action:'members',members:['codex']}));
 for(const c of f.calls.slice(3)){
  assert.equal(c.review.stage,'review');
  for(const a of agents)assert.equal(c.context.includes('初稿'+a),c.agent!==a);
 }
 rt.reviews.act({id,action:'note',note:'加入无障碍入口'});
 await f.settle(c=>'评议'+c.agent);
 assert.equal(f.calls.length,9);
 for(const c of f.calls.slice(6)){
  assert.equal(c.review.stage,'revise');assert.match(c.instruction,/加入无障碍入口/);
  for(const a of agents){
   assert.equal(c.context.includes('初稿'+a),a===c.agent);
   assert.equal(c.context.includes('评议'+a),a!==c.agent);
  }
 }
 await f.settle(c=>'修订'+c.agent);
 const summary=f.calls.at(-1);
 assert.equal(f.calls.length,10);assert.equal(summary.agent,'claude');assert.equal(summary.review.stage,'summary');
 for(const a of agents)assert(summary.context.includes('修订'+a));
 await f.settle(()=> '达成共识\n待决：入口颜色');
 assert.deepEqual(rt.reviews.get(id).decisions,['入口颜色']);
 assert.doesNotMatch(f.w.spaces.context('home'),/入口颜色/);
 const answer={action:'decision',text:'入口选蓝色',stepId:summary.taskId,questionIndex:0};
 rejected(()=>rt.changed({...answer,questionIndex:2}));
 rejected(()=>rt.changed({...answer,stepId:id}));
 const savedAnswer=rt.changed(answer).decisions[0];
 rejected(()=>rt.changed(answer));
 assert.deepEqual(f.w.spaces.answered('home')[summary.taskId],[0]);
 assert.match(f.w.spaces.context('home'),/入口选蓝色/);
 rt.changed({action:'removeDecision',decisionId:savedAnswer.id});
 assert.deepEqual(f.w.spaces.answered('home'),{});
 assert.doesNotMatch(f.w.spaces.context('home'),/入口选蓝色/);
 assert(rt.canRemove(doc.id));assert(!f.w.busy());
 for(const c of f.calls){
  assert(c.imageBytes.equals(pixel));assert.equal(c.imageMode,'original');
  assert(!fs.existsSync(c.files[1].imagePath));
  for(const word of ['保留主入口','会议厅朝东','复核斜坡'])assert(c.context.includes(word));
 }
 const saved=rt.changed({action:'saveVersion',agent:'claude',taskId:summary.taskId});
 assert.equal(saved.runId,summary.runId);assert.match(saved.text,/入口颜色/);
 f.restart();
 assert.equal(f.home.reviews.get(id).status,'done');assert.equal(f.calls.length,10);
 assert.equal(f.home.models.get().effort,'high');assert.equal(f.home.queue.list().length,4);
});
test('project boundaries separate prompts, source files, task IDs, image comments, decisions and models while serializing each agent',async t=>{
 const f=fixture(t),a=f.home;
 const b=f.w.get(a.changed({action:'create',name:'第二项目',members:['codex']}).id);
 assert.deepEqual(b.summary().members,['codex']);
 a.changed({action:'memory',text:'仅甲可见'});
 b.changed({action:'memory',text:'仅乙可见'});b.changed({action:'decision',text:'乙选择木质'});
 b.changed({action:'model',model:'project-two',effort:'medium'});
 const pa=a.files.add('甲图.png',pixel),pb=b.files.add('乙图.png',pixel);
 a.marks.request({action:'add',fileId:pa.id,box:[10,25,0,0],text:'仅甲标注'});
 assert.deepEqual(b.marks.request({action:'list',fileId:pb.id}).marks,[]);
 rejected(()=>b.marks.request({action:'list',fileId:pa.id}));
 rejected(()=>b.create({topic:'不可用的成员',agents:['gemini']}));
 rejected(()=>b.create({topic:'越界',agents:['codex'],fileIds:[pa.id],imageMode:'original'}));
 const first=a.create({topic:'甲',agents:['codex','claude'],fileIds:[pa.id],imageMode:'original'});
 const second=b.create({topic:'乙',agents:['codex'],fileIds:[pb.id],imageMode:'original'});
 assert.equal(second.status,'queued');assert.equal(f.calls.length,2);
 rejected(()=>b.queue.get(first.id));rejected(()=>a.queue.get(second.id));
 assert.match(f.calls[0].context,/仅甲标注/);assert.match(f.calls[0].context,/仅甲可见/);
 assert.doesNotMatch(f.calls[0].context,/乙/);
 await f.settle(c=>'甲稿'+c.agent);
 assert.equal(f.calls.length,3);
 const other=f.calls[2];
 assert.equal(other.topic,'乙');assert.equal(other.modelChoice.model,'project-two');
 assert.match(other.context,/仅乙可见/);assert.match(other.context,/乙选择木质/);
 assert.doesNotMatch(other.context,/甲/);assert.equal(other.files[0].id,pb.id);
 await f.settle();a.reviews.start({id:first.id,moderator:'codex',imageMode:'original'});
 assert.equal(b.reviews.get(first.id),null);rejected(()=>b.reviews.act({id:first.id,action:'stop'}));
 assert.equal(a.reviews.get(first.id).status,'running');
 a.reviews.act({id:first.id,action:'stop'});await f.settle();
 f.restart();assert.equal(f.w.get(b.id).queue.list().length,1);
 assert.deepEqual(f.w.get(b.id).reviews.list(),[]);assert.equal(f.home.reviews.get(first.id).status,'stopped');
});
test('stop cancels active reviews and suppresses discarded answers, late image marks and later stages',async t=>{
 const f=fixture(t),r=f.home;
 const p=r.files.add('原图.png',pixel);
 const {id}=r.create({topic:'选择标记',agents:['codex','gemini'],imageMode:'original',fileIds:[p.id]});
 await f.settle(c=>'甲稿'+c.agent);
 r.reviews.start({id,rounds:2,auto:true,moderator:'codex',imageMode:'original'});
 r.reviews.act({id,action:'pause'});assert(f.w.busy());assert(!r.canRemove(p.id));
 r.reviews.act({id,action:'stop'});
 assert(f.calls.slice(2).every(c=>c.signal.aborted));
 await f.settle(()=>'[[MARK 1 500 500 0 0]] 迟到的标注');
 assert.deepEqual(r.marks.request({action:'list',fileId:p.id}).marks,[]);
 assert.equal(r.files.list().length,3);assert.equal(r.reviews.get(id).status,'stopped');
 assert(!f.w.busy());assert(r.canRemove(p.id));
 f.restart();assert.equal(f.calls.length,4);assert.equal(f.home.queue.list().length,2);
});
test('retrying an old task cannot send its attachment to a removed member',async t=>{
 const f=fixture(t),r=f.home;
 const brief=r.files.add('内部.md',Buffer.from('项目内资料'));
 const {id,jobs}=r.create({topic:'核对材料',agents:['claude'],fileIds:[brief.id]});
 r.control({id,action:'stop'});await f.settle();
 const retry={id,action:'retry',agent:'claude',runId:jobs[0].runId};
 r.changed({action:'members',members:['codex']});
 assert.throws(()=>r.control(retry),e=>e.public&&/成员/.test(e.message));
 assert.equal(r.queue.get(id).status,'stopped');assert.equal(f.calls.length,1);
 r.changed({action:'members',members:['codex','claude']});
 r.control(retry);assert.equal(f.calls.length,2);
 assert.equal(f.calls[1].files[0].text,'项目内资料');await f.settle();
});
test('membership checks precede review intent writes, including post-summary directed edits',async t=>{
 const f=fixture(t),r=f.home;
 const {id}=r.create({topic:'审阅',agents:['codex','claude']});await f.settle();
 const members=team=>r.changed({action:'members',members:team});
 const start=()=>r.reviews.start({id,moderator:'codex',auto:true});
 const invalid=e=>e.public&&/成员/.test(e.message);
 members(['codex']);assert.throws(start,invalid);assert.equal(r.reviews.get(id),null);
 members(agents);start();await f.settle();await f.settle();await f.settle();
 const done=r.reviews.get(id);assert.equal(done.status,'done');
 members(['codex']);
 const edit={id,action:'followup',expectedId:done.currentId,agent:'claude',note:'再核对一次'};
 assert.throws(()=>r.reviews.act(edit),invalid);
 assert.deepEqual(r.reviews.get(id),done);assert.equal(f.calls.length,7);assert(!f.w.busy());
 members(agents);r.reviews.act(edit);await f.settle();
 assert.equal(f.calls.length,8);assert.equal(r.reviews.get(id).status,'done');
});

test('agent defaults are inherited unless explicitly overridden, without treating a reference as the brief',async t=>{
 const f=fixture(t),rt=f.home;
 assert.deepEqual(rt.models.get(),{model:'',effort:''});
 rt.create({topic:'分析为什么会出现离线调研，比较 online vs offline',agents,contexts:{gemini:'[offline] only attached data'}});
 f.w.pump();await flush();
 assert.equal(f.calls.length,3);
 for(const c of f.calls){assert.equal(c.offline,false);assert.equal(c.modelChoice.effort,'');assert.equal(c.policy,'')}
 await f.settle();
 rt.changed({action:'model',model:'',effort:'low'});
 f.restart();
 assert.equal(f.home.models.get().effort,'low');
 f.home.changed({action:'model',model:'',effort:''});
 f.restart();assert.equal(f.home.models.get().effort,'');
 for(const topic of [' [OFFLINE] Read the brief','【禁止联网】只看附件']){
  f.home.create({topic,agents});f.w.pump();await flush();
  assert.ok(f.calls.slice(-3).every(x=>x.offline===true&&x.topic===topic.trim()));await f.settle()
 }
 for(const mode of ['chat','auto']){
  assert.throws(()=>f.home.flows.start({nonce:'checkoffline',mode,topic:'[offline] demo',agents,lead:'codex',budget:7,search:true}),/禁止联网/)
 }
 assert.equal(f.calls.length,9)
})

test('full UTF-16 histories, project decisions, and attachments survive queue reload with verified tool counts',async t=>{
 const f=fixture(t),rt=f.home,prior='甲'.repeat(119994)+'\n关键例外🥥\n'+'乙'.repeat(119994);
 const attachment='首'+'中'.repeat(95996)+'🥥尾';
 const fileIds=[rt.files.add('原文.txt',Buffer.from(attachment)).id];
 rt.changed({action:'memory',text:'记'.repeat(3997)+'尾条款'});
 const task=rt.create({topic:'检查',agents,contexts:Object.fromEntries(agents.map(a=>[a,prior])),fileIds});
 assert.equal(f.calls.length,3);
 for(const c of f.calls){
  assert.ok(c.context.includes('尾条款'));assert.ok(c.context.endsWith(prior));
  assert.equal(c.files[0].text,attachment);assert.equal(c.files[0].truncated,false);
  c.finish('已收到',c.agent==='codex'?{toolCounts:{hub_calculate:2}}:{});
 }
 await f.settle();f.restart();
 const saved=f.home.queue.get(task.id);
 assert.ok(saved.inputs.claude.endsWith(prior));assert.equal(f.home.queue.unreadable,0);
 assert.deepEqual(saved.jobs[0].toolCounts,{hub_calculate:2});
 assert.ok(!saved.jobs[1].toolCounts)
});
test('context or material overflow refuses the entire batch before the first dispatch',async t=>{
 const f=fixture(t),rt=f.home;
 assert.throws(()=>rt.create({topic:'核对',agents,contexts:{gemini:'a'.repeat(240001)}}),/240,000/);
 const fileIds=[rt.files.add('长.txt',Buffer.from('x'.repeat(96001))).id];
 assert.throws(()=>rt.create({topic:'核对',agents,fileIds}),/96,000/);
 assert.equal(f.calls.length,0);assert.equal(rt.queue.list().length,0)
});


const {randomUUID}=require('node:crypto');
const missing='【材料不全】缺少支持文件';
const patchFor=(c,note='补充信息')=>({id:c.taskId,taskId:c.taskId,agent:c.agent,runId:c.runId,nonce:randomUUID(),note});
const proofFor=c=>require('./full-read.cjs').preflight({...c,verify:true}).evidence;
const upload=async(rt,name,body,lead='codex')=>{
 const bytes=Buffer.from(body);
 const {id}=await rt.relay.action({action:'begin',name,size:bytes.length,lead},rt);
 await rt.relay.chunk(lead,id,0,bytes);
 await rt.relay.action({action:'finish',id,lead},rt);
 return id
};
test('member supplement is bound to one failed run, its original inputs, current project and one durable nonce',async t=>{
 const f=fixture(t),a=f.home,b=f.w.get(a.changed({action:'create',name:'elsewhere',members:agents}).id);
 const old=a.files.add('initial.md',Buffer.from('primary'));
 const addition=a.files.add('extra.txt',Buffer.from('peer-private material'));
 const foreign=b.files.add('extra.txt',Buffer.from('different project'));
 const privateRelay=await upload(b,'other.txt','outside');
 const {id}=a.create({topic:'topic',agents,fileIds:[old.id],contexts:{claude:'context-v1'},instructions:{claude:'original brief'}});
 const [codex,claude,gemini]=f.calls;
 codex.finish('completed');claude.finish(missing);gemini.finish(missing);await flush();
 const before=a.queue.get(id),patch={...patchFor(claude,'补充资料甲'),fileIds:[addition.id],requireFull:true};
 for(const changes of [{fileIds:[foreign.id]},{fileIds:[before.jobs[0].outputId]},{relayIds:[privateRelay]},{agent:'gemini'},{runId:codex.runId},{instruction:'bad'},{id:'a-'+id.slice(2)},
  {lead:'claude'},{requireFull:'true'},{fileIds:[old.id]},{removeFileIds:[addition.id]},{fileIds:null},{fileIds:[],note:' ',removeFileIds:[old.id]},
  {note:'x'.repeat(12001)},{nonce:'one'},{id:'other'},patchFor(codex)]){
  rejected(()=>a.supplement({...patch,...changes}));
 }
 rejected(()=>a.control({...patch,action:'supplement'}));
 assert.deepEqual(a.queue.get(id),before);assert.equal(f.calls.length,3);
 const started=a.supplement(patch);
 assert.equal(started.id,id);assert.equal(f.calls.length,4);
 assert.deepEqual(a.supplement({...patch,action:'supplement'}),started);
 rejected(()=>a.supplement({...patch,note:'changed'}));rejected(()=>a.supplement({...patch,nonce:randomUUID()}));
 const c=f.calls[3];assert.equal(c.agent,'claude');assert.notEqual(c.runId,claude.runId);
 assert.equal(c.instruction,'original brief');assert.equal(c.topic,'topic');assert.equal(c.requireFull,true);
 assert.match(c.context,/context-v1[\s\S]*补充资料甲/);assert.doesNotMatch(c.context,/缺少支持文件/);
 assert.deepEqual(c.files.map(row=>row.text),['primary','peer-private material']);
 assert.deepEqual(started.fileIds,[old.id]);assert.deepEqual(started.jobs[0],before.jobs[0]);
 assert.deepEqual(started.jobs[2],before.jobs[2]);assert.equal(a.canRemove(addition.id),false);
 assert.equal(started.jobs[1].supplements[0].report,missing);
 c.finish('verified',{readEvidence:proofFor(c)});await flush();
 const next=a.supplement(patchFor(gemini,'仅乙'));
 assert.equal(f.calls.length,5);assert.deepEqual(f.calls[4].files.map(f=>f.id),[old.id]);
 assert.doesNotMatch(f.calls[4].context,/补充资料甲|peer-private|context-v1/);assert.equal(f.calls[4].requireFull,false);
 assert.equal(next.jobs[1].status,'done');assert.deepEqual(next.jobs[1].readEvidence,proofFor(c));
 await f.settle();f.restart();assert.equal(f.home.queue.unreadable,0);
 assert.equal(f.home.supplement(patch).status,'done');assert.equal(f.calls.length,5);
 assert.deepEqual(f.home.queue.get(id).jobs[1].supplements,started.jobs[1].supplements);
});
test('strict input and proof are verified before success; repeated supplements and ordinary retry retain strictness and original usage',async t=>{
 const f=fixture(t),rt=f.home,photo=rt.files.add('photo.png',pixel);
 const text='a'.repeat(98000)+'尾声',doc=rt.files.add('long.txt',Buffer.from(text));
 const bin=await upload(rt,'broken.txt',Buffer.from([0x80,0xff]));
 const req={agents:['codex'],topic:'review',requireFull:true};
 for(const data of [{},{fileIds:[photo.id]},{relayIds:[bin]},{requireFull:1},{fileIds:[doc.id],imageMode:'original'}])rejected(()=>rt.create({...req,...data}));
 assert.equal(f.calls.length,0);
 const {id}=rt.create({...req,fileIds:[doc.id]});const first=f.calls[0];
 assert.equal(first.files[0].text,text);assert.equal(first.onRecovery,undefined);
 const usage={input:30,output:12,cached:17};
 first.onUsage({...usage,cached:77});assert.equal(rt.queue.get(id).jobs[0].usage,undefined);
 first.onUsage(usage);first.finish('unsupported');await flush();
 assert.match(rt.queue.get(id).jobs[0].error,/材料不全/);assert.equal(rt.queue.get(id).jobs[0].outputId,null);
 rejected(()=>rt.supplement({...patchFor(first),requireFull:false}));
 rejected(()=>rt.supplement({...patchFor(first),removeFileIds:[doc.id]}));
 const second=rt.supplement(patchFor(first,'read all')).jobs[0];
 assert.deepEqual(second.supplements[0].usage,usage);assert.equal(second.requireFull,true);
 const fake=proofFor(f.calls[1]);fake[0].bytes--;f.calls[1].finish('wrong byte count',{readEvidence:fake});await flush();
 assert.equal(rt.queue.get(id).jobs[0].status,'error');
 const third=rt.supplement(patchFor(f.calls[1],'double check')).jobs[0];
 f.calls[2].finish('');await flush();
 assert.equal(rt.queue.get(id).jobs[0].status,'error');
 rejected(()=>rt.supplement(patchFor(f.calls[2])));
 rt.control({id,agent:'codex',runId:third.runId,action:'retry'});
 const fourth=f.calls[3];assert.equal(fourth.requireFull,true);assert.deepEqual(fourth.files,first.files);
 assert.equal(fourth.context,f.calls[2].context);assert.match(fourth.context,/read all[\s\S]*double check/);
 fourth.finish('repaired',{readEvidence:proofFor(fourth)});await flush();f.restart();
 const t2=f.home.queue.get(id);assert.equal(t2.status,'done');assert.equal(t2.jobs[0].supplements.length,2);
 assert.equal(t2.jobs[0].requireFull,true);assert.deepEqual(t2.jobs[0].readEvidence,proofFor(fourth))
});
test('unavailable originals can be explicitly replaced for this job; images require fresh consent, and used originals are pinned',async t=>{
 const f=fixture(t),rt=f.home,image=rt.files.add('photo.png',pixel);
 const old=rt.files.add('old.md',Buffer.from('old'));
 const oldRelay=await upload(rt,'old.md','stale'),relayId=await upload(rt,'new.md','ready');
 const {id}=rt.create({topic:'check',agents:['gemini'],fileIds:[old.id],relayIds:[oldRelay]});
 for(let i=0;i<50&&!f.calls.length;i++)await new Promise(r=>setTimeout(r,4));
 await f.settle(()=>missing);rt.files.remove(old.id);
 await rt.relay.action({action:'remove',id:oldRelay,lead:'codex'},rt);
 const patch={...patchFor(f.calls[0],''),fileIds:[image.id],relayIds:[relayId],removeFileIds:[old.id],removeRelayIds:[oldRelay],imageMode:'original'};
 for(const extra of [{removeFileIds:[]},{removeRelayIds:[]},{imageMode:undefined},{requireFull:true}]){
  rejected(()=>rt.supplement({...patch,...extra}));
 }
 rt.supplement(patch);assert.equal(rt.canRemove(image.id),false);
 await assert.rejects(rt.relay.action({action:'remove',id:relayId,lead:'codex'},rt),/仍有任务/);
 for(let i=0;i<50&&f.calls.length<2;i++)await new Promise(r=>setTimeout(r,4));
 const c=f.calls[1];assert.equal(c.taskId,id);assert.deepEqual(c.imageBytes,pixel);assert.equal(c.imageMode,'original');
 assert.deepEqual(c.relay.inputs.map(f=>f.id),[relayId]);assert.equal(c.onRecovery,undefined);
 await f.settle();assert.equal(fs.existsSync(c.files[0].imagePath),false);f.restart();
 const next=f.home.queue.get(id);assert.equal(next.status,'done');assert.deepEqual(next.fileIds,[old.id]);assert.deepEqual(next.relayIds,[oldRelay]);
 assert.deepEqual(next.jobs[0].effectiveFileIds,[image.id]);assert.deepEqual(next.jobs[0].effectiveRelayIds,[relayId]);
});

test('a preflight refusal preserves safe PNG diagnostics and accepts a clean replacement with no earlier driver call',async t=>{
 const f=fixture(t),rt=f.home,old=await upload(rt,'frame.PNG',Buffer.concat([pixel,Buffer.from('private')]));
 const {id}=rt.create({topic:'verify',agents:['codex'],relayIds:[old]});
 for(let i=0;i<60&&rt.queue.get(id).status!=='error';i++)await new Promise(r=>setTimeout(r,4));
 const j=rt.queue.get(id).jobs[0];assert.match(j.error,/7 字节/);assert.doesNotMatch(j.error,/private/);
 assert.equal(j.blockedBeforeDispatch,true);assert.equal(f.calls.length,0);
 f.restart();assert.equal(f.home.queue.unreadable,0);
 const ok=await upload(f.home,'fixed.png',pixel);
 f.home.supplement({...patchFor({...j,taskId:id},''),removeRelayIds:[old],relayIds:[ok]});
 for(let i=0;i<60&&!f.calls.length;i++)await new Promise(r=>setTimeout(r,4));
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].relay.inputs[0].id,ok);
 await f.settle();assert.equal(f.home.queue.get(id).status,'done')
});
test('busy projects take turns per member under sustained load, never leaking memory or losing FIFO on reconnection',async t=>{
 const f=fixture(t),count=5,turns=8,projects=[f.home];
 for(let i=1;i<count;i++)projects.push(f.w.get(f.home.changed({action:'create',name:'Round '+i,members:agents}).id));
 const ids=new Map();
 f.offline.add('gemini');
 for(const [i,rt] of projects.entries()){
  rt.changed({action:'memory',text:'Project '+i});
  for(let n=0;n<turns;n++){
   const topic=i+'.'+n;
   ids.set(topic,rt.create({topic,agents}).id)
  }
 }
 assert.deepEqual(f.calls.map(x=>x.agent),['codex','claude']);
 f.offline.clear();f.w.pump();
 for(let turn=0;turn<count*turns;turn++){
  const inflight=f.calls.filter(c=>!c.finished);
  assert.deepEqual(inflight.map(x=>x.agent).sort(),[...agents].sort());
  const expected=(turn%count)+'.'+Math.floor(turn/count);
  for(const c of inflight){
   assert.equal(c.topic,expected);assert.equal(c.taskId,ids.get(expected));
   const markers=c.context.match(/Project \d+/g);
   assert.deepEqual(markers,['Project '+turn%count])
  }
  await f.settle(c=>c.agent+' project '+c.topic)
 }
 assert.equal(f.calls.length,turns*count*agents.length);
 f.restart();
 for(const rt of projects){
  const tasks=f.w.get(rt.id).queue.list();
  assert.equal(tasks.length,turns);
  for(const task of tasks)assert.equal(task.status,'done')
 }
 assert.equal(f.calls.length,turns*count*agents.length)
});
test('pausing one waiter never stalls the next eligible project',async t=>{
 const f=fixture(t),a=f.home;
 const [b,c]=['B','C'].map(name=>f.w.get(a.changed({action:'create',name,members:agents}).id));
 const enqueue=(rt,topic)=>rt.create({topic,agents:['codex']}).id;
 enqueue(a,'A');enqueue(a,'A2');const id=enqueue(b,'B');enqueue(c,'C');
 b.control({id,action:'pause'});
 await f.settle();assert.equal(f.calls[1].topic,'C');
 b.control({id,action:'resume'});await f.settle();assert.equal(f.calls[2].topic,'A2');
 await f.settle();assert.equal(f.calls[3].topic,'B');
 await f.settle();assert(!f.w.busy())
});
test('a stop while workspace preparation settles cannot enter the driver afterwards',async t=>{
 const f=fixture(t),rt=f.home;
 const {id}=rt.create({topic:'Cancel before dispatch',agents:['codex'],relayIds:[]});
 assert.equal(f.calls.length,0);
 rt.control({id,action:'stop'});await flush();f.w.pump();
 assert.equal(f.calls.length,0);assert.equal(rt.queue.get(id).status,'stopped');
 rt.create({topic:'Next',agents:['codex']});assert.equal(f.calls[0].topic,'Next');
 await f.settle();
});
