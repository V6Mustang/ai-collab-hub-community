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
 const drivers={run:args=>new Promise(resolve=>{
  const c={...args};
  c.finish=text=>{c.finished=true;resolve({text,source:'stub',model:'synthetic'})};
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
