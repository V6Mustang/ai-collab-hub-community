'use strict';
// Real per-project Queue, deterministic local fake completions. No server or model.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {setImmediate:flush}=require('node:timers/promises');
const {Queue}=require('./queue.cjs'),{Reviews}=require('./review.cjs');
const agents=['codex','claude','gemini'],image='f-0000000000000001';
async function fixture(t,n=2,{images=false,long=false}={}){
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(path.join(base,'hub-review-'));
 const calls=[],created=[],offline=new Set(),failures={};
 let queue,reviews,changed=0,serial=1;
 const files={
  get:id=>id===image&&!failures.image?{kind:'image',id}:null,
  describe:ids=>ids.map(id=>files.get(id)),add:()=>({id:'f-'+String(++serial).padStart(16,'0')})
 };
 const disk=id=>path.join(root,'reviews',id+'.json');
 const open=()=>{
  const q=queue=new Queue({root,files,online:a=>!offline.has(a),run:arg=>new Promise((resolve,reject)=>{
   calls.push({...arg,resolve:text=>resolve({text}),reject});
  })});
  const facade={get:id=>q.get(id),list:()=>q.list(),act:i=>q.act(i),get unreadable(){return q.unreadable},
   create(spec){
    const record=JSON.parse(fs.readFileSync(disk(spec.review.rootId),'utf8'));
    assert.equal(record.intent.stage,spec.review.stage);
    if(failures.before)throw Error('private');
    if(failures.material)throw Object.assign(Error('材料超过上限，未投递。请拆分任务。'),{public:true});
    const task=q.create({...spec,inputs:spec.contexts});created.push({...spec,id:task.id,record});
    if(failures.after)throw Error('private');
    return task;
   }};
  reviews=new Reviews({root,files,queue:facade,onChange:()=>changed++});
 };
 t.after(()=>{
  queue?.shutdown();assert.equal(path.dirname(root),base);assert.match(path.basename(root),/^hub-review-\w{6}$/);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true});
 });
 open();
 const team=agents.slice(0,n);
 const original=queue.create({topic:'入口朝向',agents:team,title:'布局',
   instructions:{codex:long?'角'.repeat(1200):'结构审查'},
   ...(images?{fileIds:[image],imageMode:'original'}:{})});
 for(const c of calls)c.resolve('原文-'+c.agent+(long?'🌱'.repeat(3500):''));
 await flush();calls.length=0;
 const id=original.id;
 const get=()=>reviews.get(id);
 const start=(data={})=>reviews.start({id,rounds:1,auto:true,moderator:team[0],...data});
 const act=(action,data={})=>reviews.act({id,action,
  ...(['resume','followup'].includes(action)?{expectedId:get().currentId}:{}),...data});
 const complete=async(text,skipTick=false)=>{
  for(const c of calls.filter(x=>x.taskId===get().currentId))c.resolve(text||get().stage+get().round+'-'+c.agent);
  await flush();if(!skipTick)reviews.tick();
 };
 return {get,start,act,id,team,calls,created,offline,failures,complete,disk:disk(id),
   tick:()=>reviews.tick(),restart:()=>{queue.shutdown();open()},
   get q(){return queue},get r(){return reviews},get changes(){return changed}};
}
test('three participants and two rounds send 13 scoped prompts, reuse images only with consent, then accept a directed edit',async t=>{
 const f=await fixture(t,3,{images:true});
 assert.throws(()=>f.start(),e=>e.public&&/原图/.test(e.message));
 assert.equal(f.get(),null);assert.equal(f.calls.length,0);
 f.start({rounds:2,imageMode:'original',moderator:'gemini',note:'先评入口'});
 const first=f.calls[0];
 assert.match(first.instruction,/先评入口/);assert.match(first.instruction,/结构审查/);
 assert.match(first.context,/原文-claude/);assert.match(first.context,/原文-gemini/);
 assert.doesNotMatch(first.context,/原文-codex/);
 f.calls[0].resolve('review1-codex');await flush();f.tick();f.tick();assert.equal(f.created.length,1);
 await f.complete();
 assert.match(f.calls[3].context,/原文-codex/);
 assert.match(f.calls[3].context,/review1-gemini/);
 assert.doesNotMatch(f.calls[3].context,/review1-codex/);
 await f.complete();
 assert.match(f.calls[6].context,/revise1-gemini/);
 assert.doesNotMatch(f.calls[6].context,/原文-/);
 await f.complete();
 assert.match(f.calls[9].context,/revise1-codex/);assert.match(f.calls[9].context,/review2-claude/);
 await f.complete();
 assert.equal(f.calls.length,13);assert.equal(f.calls[12].agent,'gemini');
 for(const a of agents)assert(f.calls[12].context.includes('revise2-'+a));
 for(const c of f.calls){
  assert.equal(c.review.rootId,f.id);assert.equal(c.topic,'入口朝向');
  assert.equal(c.imageMode,'original');assert.deepEqual(c.files,[{kind:'image',id:image}]);
 }
 await f.complete('共识：保留门厅\n待决：选择入口\n- **待决：** 扶手颜色\n待决：选择入口');
 assert.deepEqual(f.get().decisions,['选择入口','扶手颜色']);
 assert.equal(f.get().status,'done');
 assert.deepEqual(f.get().steps.map(x=>x.stage),['review','revise','review','revise','summary']);
 assert.throws(()=>f.act('followup',{agent:'other',note:'布局'}),e=>e.public);
 f.act('followup',{agent:'claude',note:'改成蓝色'});
 assert.equal(f.calls.length,14);assert.equal(f.calls[13].agent,'claude');
 assert.match(f.calls[13].context,/选择入口/);assert.match(f.calls[13].instruction,/改成蓝色/);
 await f.complete('定稿。\n待决：无');assert.deepEqual(f.get().decisions,[]);
 f.restart();f.tick();assert.equal(f.get().status,'done');assert.equal(f.calls.length,14);
});
test('step-by-step waits at both boundaries, merges user notes once, and resumes only unsent work',async t=>{
 const f=await fixture(t);f.offline.add('claude');f.start({auto:false});
 assert.equal(f.calls.length,1);f.act('pause');assert(!f.calls[0].signal.aborted);
 f.act('note',{note:'保留入口'});f.offline.clear();f.q.pump();f.tick();assert.equal(f.calls.length,1);
 f.act('resume',{note:'增加照明'});assert.equal(f.calls.length,2);
 await f.complete();
 assert.equal(f.get().status,'paused');f.tick();assert.equal(f.calls.length,2);
 f.act('resume');assert.equal(f.calls.length,4);assert.match(f.calls[2].instruction,/保留入口\n增加照明/);
 assert.equal(f.get().pendingNote,'');
 await f.complete();assert.equal(f.get().status,'paused');f.act('resume');
 assert.equal(f.calls.length,5);assert.doesNotMatch(f.calls[4].instruction,/保留入口/);
 await f.complete();assert.equal(f.get().status,'done');assert(f.changes>=6);
});
test('partial failures require a named retry, never repeat a completed member',async t=>{
 const f=await fixture(t);f.start();
 f.calls[0].reject(Error('private path'));f.calls[1].resolve('已完成');await flush();f.tick();
 assert.equal(f.get().status,'error');assert(!JSON.stringify(f.get()).includes('private'));
 assert.throws(()=>f.act('resume'),e=>e.public);
 assert.throws(()=>f.act('retry',{agent:'claude'}),e=>e.public);
 assert.throws(()=>f.act('retry',{agent:'codex',runId:'stale'}),e=>e.public);
 f.act('retry',{agent:'codex'});assert.equal(f.calls.length,3);assert.equal(f.calls[2].agent,'codex');
 assert.notEqual(f.calls[0].runId,f.calls[2].runId);
 assert.equal(f.calls[0].context,f.calls[2].context);
 f.calls[2].resolve('新回复');await flush();f.tick();
 assert.equal(f.get().stage,'revise');assert.match(f.calls[3].context,/已完成/);
});
test('stale or missing phase IDs cannot skip manual approval or repeat a completed edit',async t=>{
 const f=await fixture(t),{id}=f;
 const invalid=e=>e.public===true&&/阶段/.test(e.message);
 f.start({auto:false});await f.complete();
 assert.throws(()=>f.r.act({id,action:'resume'}),invalid);
 const approve={id,action:'resume',expectedId:f.get().currentId};
 f.r.act(approve);await f.complete();
 assert.equal(f.get().status,'paused');assert.equal(f.get().stage,'revise');
 assert.throws(()=>f.r.act(approve),invalid);assert.equal(f.calls.length,4);
 f.act('resume');await f.complete();
 const edit={id,action:'followup',agent:'claude',note:'重新校对'};
 assert.throws(()=>f.r.act(edit),invalid);
 edit.expectedId=f.get().currentId;
 f.r.act(edit);await f.complete();
 const done=f.get();assert.equal(done.status,'done');assert.equal(f.calls.length,6);
 f.restart();
 assert.throws(()=>f.r.act(edit),invalid);
 assert.deepEqual(f.get(),done);assert.equal(f.calls.length,6);
});
test('stop blocks late completions and every future automatic step, including after restart',async t=>{
 const f=await fixture(t);f.start();f.act('stop');
 assert(f.calls.every(c=>c.signal.aborted));await f.complete('迟到');f.restart();f.tick();
 assert.equal(f.get().status,'stopped');assert.equal(f.calls.length,2);
 assert.throws(()=>f.start(),e=>e.public);assert.throws(()=>f.act('resume'),e=>e.public);
});
test('restart freezes a completed stage and never replays interrupted work',async t=>{
 const f=await fixture(t);f.start();await f.complete('done',true);
 f.restart();f.tick();assert.equal(f.get().status,'paused');assert.equal(f.calls.length,2);
 f.act('resume');assert.equal(f.calls.length,4);
 f.restart();f.tick();f.tick();assert.equal(f.get().status,'error');assert.equal(f.calls.length,4);
 f.act('retry',{agent:'codex'});f.act('retry',{agent:'claude'});assert.equal(f.calls.length,6);
 await f.complete('修订回复');assert.equal(f.calls.length,7);
});
test('recover a queue commit before its child ID was saved; no automatic duplicate dispatch',async t=>{
 const f=await fixture(t);f.start();await f.complete();
 const writeAhead=f.created.at(-1).record;
 assert(writeAhead.intent);assert.equal(writeAhead.steps.length,1);
 fs.writeFileSync(f.disk,JSON.stringify(writeAhead));f.restart();f.tick();
 assert.equal(f.get().steps.length,2);assert.equal(f.get().currentId,f.created.at(-1).id);
 assert.equal(f.get().status,'error');assert.equal(f.calls.length,4);
 assert.throws(()=>f.act('resume'),e=>e.public);
});
test('when creation fails before persistence, only explicit resume may send',async t=>{
 const f=await fixture(t);f.failures.before=true;f.start();f.tick();f.restart();f.tick();
 assert.equal(f.get().status,'error');assert.equal(f.calls.length,0);
 assert.equal(f.get().currentId,null);
 assert.throws(()=>f.r.act({id:f.id,action:'resume'}),e=>e.public&&/阶段/.test(e.message));
 f.failures.before=false;f.act('resume');assert.equal(f.calls.length,2);assert.equal(f.get().steps.length,1);
});
test('a lost return after queue.create recovers the exact child and pauses unsent jobs',async t=>{
 const f=await fixture(t);f.failures.after=true;f.offline.add('claude');
 const s=f.start();
 assert.equal(s.status,'paused');assert.equal(s.currentId,f.created[0].id);
 assert.equal(f.q.get(s.currentId).status,'paused');
 f.offline.clear();f.q.pump();f.tick();assert.equal(f.calls.length,1);
 f.failures.after=false;f.act('resume');assert.equal(f.calls.length,2);
 assert.equal(f.calls[1].taskId,s.currentId);assert.equal(f.created.length,1);
 await f.complete();assert.equal(f.get().stage,'revise');
});
test('validation, bounded UTF-16 contexts, snapshot isolation, unavailable source files',async t=>{
 const f=await fixture(t,3,{images:true,long:true});
 for(const x of [{rounds:3},{auto:'true'},{moderator:'other'},{note:'x'.repeat(601)},{imageMode:'unknown'}])
  assert.throws(()=>f.start(x),e=>e.public);
 assert.equal(f.r.get('../id'),null);assert.equal(f.calls.length,0);
 const s=f.start({imageMode:'original',note:'x'.repeat(600)});
 assert.throws(()=>f.start({id:s.currentId}),e=>e.public);
 for(const c of f.calls){
  assert(c.context.length>14000&&c.context.isWellFormed());assert(c.instruction.length<=1200);
  assert(c.instruction.includes('x'.repeat(600)));assert.equal(c.context.includes('角'.repeat(1200)),c.agent==='codex');
  assert.equal(c.context.split('🌱'.repeat(3500)).length-1,2);assert.doesNotMatch(c.context,/节选/);
  for(const a of f.team)assert.equal(c.context.includes('原文-'+a),c.agent!==a);
 }
 s.steps.length=0;f.r.list()[0].agents.length=0;
 assert.equal(f.get().steps.length,1);assert.equal(f.get().agents.length,3);
 f.failures.image=true;await f.complete();
 assert.equal(f.get().status,'error');assert.equal(f.calls.length,3);
});
test('tampered session is never resumed or accepted as a new review',async t=>{
 const f=await fixture(t);f.start();fs.writeFileSync(f.disk,'{');f.restart();f.tick();
 assert.equal(f.r.unreadable,1);assert.equal(f.get(),null);assert.equal(f.calls.length,2);
 assert.throws(()=>f.start(),e=>e.public);
});

test('an explicit preflight refusal remains actionable after restart without replaying a review',async t=>{
 const f=await fixture(t);f.failures.material=true;f.start();
 assert.equal(f.get().status,'error');assert.match(f.get().error,/材料超过上限/);assert.equal(f.calls.length,0);
 f.restart();f.tick();assert.match(f.get().error,/拆分任务/);assert.equal(f.calls.length,0);
});


test('bilingual decisions require an explicit question, preserve order and ignore examples',async t=>{
 const f=await fixture(t);f.start();await f.complete();await f.complete();
 await f.complete([
  '## Open questions','Decision needed: Choose the meeting point.',
  '• **Open question:** Who brings tea?', '### Pending decision: Hold two seats?',
  '1. decision needed: Choose the meeting point.', '【待决事项】：选时间', '待决：暂无。',
  'Open questions: None.', 'Decision needed: N/A', '**Decision needed:**', 'Pending decisions: None pending.',
  '> Decision needed: quote', 'Let us discuss an open question: exit',
  '~~~~text','~~~','Decision needed: sample', '~~~~', '\x60\x60\x60md','待决：示例','\x60\x60\x60',
  'Agreement: Done','- 待决定：走哪条路'
 ].join('\r\n'));
 const expected=['Choose the meeting point.','Who brings tea?','Hold two seats?','选时间','走哪条路'];
 assert.deepEqual(f.get().decisions,expected);
 f.restart();f.tick();assert.deepEqual(f.get().decisions,expected);
 const {Board}=await import('./town/board.mjs');
 assert.deepEqual(Board.topics('~~~~md\n~~~\nPending decision: ignore\n~~~~\n• Pending decision: question'),[{kind:'question',line:4}])
});
