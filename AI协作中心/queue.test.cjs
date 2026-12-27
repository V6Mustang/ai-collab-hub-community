'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {setImmediate: next, setTimeout: wait} = require('node:timers/promises');
const {Queue} = require('./queue.cjs');

const agents = ['codex','gemini','claude'];
const file = 'f-0000000000000001';
const proposal = {topic:'比较两条参观路线', agents, instructions:{claude:'无障碍'}, fileIds:[file]};
const solo = {topic:'介绍展馆', agents:['codex']};
function fixture(t, offline=[]) {
  const base = fs.realpathSync.native(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base, 'ai-q2-'));
  const available = new Set(agents.filter(a => !offline.includes(a)));
  const calls = [], saved = [], tasks = [], events = [];
  let queue;
  const files = {
    get(id) {
      assert.equal(id, file);
      return {id};
    },
    describe(ids) { return ids.map(k => ({...this.get(k),text:'地图'})); },
    add(name, bytes, meta) {
      assert.match(name, /\.md$/);
      assert(Buffer.isBuffer(bytes));
      saved.push({...meta,name,body:bytes.toString('utf8')});
      return {id:'f-'+String(saved.length+1).padStart(16,'0')};
    }
  };
  const disk = k => JSON.parse(fs.readFileSync(path.join(root, 'tasks', k+'.json'), 'utf8'));
  const run = request => new Promise((resolve,reject) => {
    const current = disk(request.taskId).jobs.find(j => j.agent === request.agent);
    assert.equal(current.status,'running','persisted before dispatch');
    assert.equal(current.runId,request.runId);
    calls.push({...request,resolve,reject});
  });
  function open() {
    const q = new Queue({root, files, run, online:a=>available.has(a), onChange:()=>events.push(1)});
    tasks.push(q);
    return q;
  }
  t.after(() => {
    for (const item of tasks) item.shutdown();
    assert.equal(path.dirname(root),base);
    assert.match(path.basename(root), /^ai-q2-[a-zA-Z0-9]{6}$/);
    assert(!fs.lstatSync(root).isSymbolicLink());
    fs.rmSync(root,{recursive:true,force:true});
  });
  queue = open();
  return {queue,open,calls,saved,events,root,files,available,disk};
}

test('independent lanes run concurrently, preserve per-agent FIFO and release without a group barrier',async t=>{
  const {queue:q,calls,saved,events,disk}=fixture(t);
  const first=q.create(proposal), second=q.create(solo), third=q.create(solo);
  assert.equal(first.status,'running');
  assert.equal(second.status,'queued');
  assert.equal(third.status,'queued');
  assert.deepEqual(calls.map(r=>r.agent),agents);
  assert.equal(calls[0].instruction,'');
  assert.equal(calls[2].instruction,'无障碍');
  assert.equal(calls[0].files[0].text,'地图');
  assert.notEqual(calls[0].files,calls[2].files);
  for(let i=0;i<5;i++)q.pump();
  assert.equal(calls.length,3);
  const oldCount=events.length;
  calls[0].onDelta('你');calls[0].onDelta('好');calls[0].onStatus('作答中');
  assert.equal(q.get(first.id).jobs[0].text,'你好');
  assert.equal(q.get(first.id).jobs[0].note,'作答中');
  await wait(250);
  assert.equal(disk(first.id).jobs[0].text,'你好');
  assert(events.length>oldCount);
  calls[0].resolve({text:'最终内容',model:'mock',source:'codex'});
  await next();
  assert.equal(calls[3].taskId,second.id);
  assert.equal(q.get(first.id).status,'running');
  assert.equal(q.get(first.id).jobs[0].text,'最终内容');
  assert.equal(q.get(first.id).jobs[0].model,'mock');
  assert.equal(saved[0].owner,'codex');
  assert.equal(saved[0].body,'最终内容');
  assert.equal(saved[0].taskId,first.id);
  assert.equal(saved[0].runId,calls[0].runId);
  calls[1].resolve({text:'二'});calls[2].resolve({text:'三'});calls[3].resolve({text:'四'});
  await next();
  assert.equal(calls[4].taskId,third.id);
  calls[4].resolve({text:'五'});await next();
  assert.equal(saved.length,5);
  assert.equal(new Set(saved.map(s=>s.runId)).size,5);
  calls[0].onDelta('迟到');calls[0].onStatus('错误状态');
  assert.deepEqual(q.list().map(e=>e.id),[third.id,second.id,first.id]);
  assert.equal(q.get(first.id).jobs[0].text,'最终内容');
  for(const k of q.list()){
    assert.equal(k.status,'done');
    assert(k.jobs.every(j=>j.outputId&&j.endedAt));
    assert.deepEqual(disk(k.id),k);
  }
});

test('pause stops future dispatch only. completed jobs stay complete on resume',async t=>{
  const {queue:q,calls,available}=fixture(t,['claude']);
  const {id}=q.create(proposal);
  assert.equal(q.act({id,action:'pause'}).status,'paused');
  assert(!calls[0].signal.aborted);
  available.add('claude');q.pump();
  assert.equal(calls.length,2);
  calls[0].resolve({text:'完成'});calls[1].resolve({text:'完成'});await next();
  assert.equal(q.get(id).status,'paused');
  assert.throws(()=>q.act({id,action:'archive'}),e=>e.public);
  assert.equal(q.act({id,action:'resume'}).status,'running');
  assert.equal(calls[2].agent,'claude');
  q.act({id,action:'pause'});
  calls[2].resolve({text:'无障碍'});await next();
  assert.equal(q.get(id).status,'done');
  assert(q.act({id,action:'archive'}).archived);
  assert.throws(()=>q.act({id,action:'retry',agent:'claude'}),e=>e.public);
  assert(!q.act({id,action:'restore'}).archived);
  assert.equal(calls.length,3);
});

test('cancel blocks late writes to the task and file center, including after retry',async t=>{
  const {queue:q,calls,saved}=fixture(t);
  const {id}=q.create(solo);
  calls[0].onDelta('进行中');
  assert.equal(q.act({id,action:'stop'}).status,'stopped');
  assert(calls[0].signal.aborted);
  calls[0].onDelta('取消后');
  assert.equal(q.get(id).jobs[0].text,'进行中');
  const started=q.act({id,action:'retry',agent:'codex'});
  assert.equal(started.status,'queued');
  assert.notEqual(started.jobs[0].runId,calls[0].runId);
  assert.equal(calls.length,1,'do not overlap a still-settling aborted request');
  calls[0].resolve({text:'弃用结果'});await next();
  assert.equal(calls.length,2);
  calls[0].onStatus('迟到');calls[0].onDelta('迟到');
  assert.equal(q.get(id).jobs[0].text,'');
  calls[1].resolve({text:'新结果'});await next();
  assert.deepEqual(saved.map(s=>s.body),['新结果']);
  assert.equal(q.get(id).status,'done');
});

test('offline jobs wait until pump and a cancelled waiting job is never sent',async t=>{
  const {queue:q,calls,available}=fixture(t,agents);
  const first=q.create(proposal),second=q.create(solo);
  assert.equal(first.status,'queued');
  assert.equal(calls.length,0);
  q.act({id:first.id,action:'stop'});
  for(const a of agents)available.add(a);
  q.pump();q.pump();
  assert.deepEqual(calls.map(r=>r.taskId),[second.id]);
  calls[0].resolve({text:'好'});await next();
  assert.equal(q.get(first.id).status,'stopped');
});

test('adapter failures are isolated and private. retry only the named failed job',async t=>{
  const {queue:q,calls,disk}=fixture(t);
  const {id}=q.create(proposal);
  calls[0].reject(Error('private-secret with private path'));
  calls[1].reject(Object.assign(Error('模型离线'),{public:true}));
  calls[2].resolve({text:'已完成'});await next();
  const task=q.get(id);
  assert.equal(task.status,'partial');
  assert(!JSON.stringify(disk(id)).includes('private-secret'));
  assert.equal(task.jobs[1].error,'模型离线');
  for(const agent of [undefined,'all','claude']){
    assert.throws(()=>q.act({id,action:'retry',agent}),e=>e.public);
  }
  assert.throws(()=>q.act({id,action:'retry',agent:'codex',runId:'stale'}),e=>e.public);
  q.act({id,action:'retry',agent:'codex'});
  assert.equal(calls.length,4);assert.equal(calls[3].agent,'codex');
  calls[3].resolve({text:'重试成功'});await next();
  q.act({id,action:'retry',agent:'gemini'});calls[4].resolve({text:'成功'});await next();
  assert.equal(q.get(id).status,'done');
  assert.equal(q.get(id).jobs[2].runId,task.jobs[2].runId);
});

test('clean shutdown interrupts active work, persists partial text, pauses unsent jobs',async t=>{
  const {queue:q,calls,open,available,saved}=fixture(t,['claude']);
  const {id}=q.create(proposal);
  calls[0].onDelta('部分');
  q.shutdown();q.shutdown();
  assert.throws(()=>q.create(solo),e=>e.public);
  assert.throws(()=>q.act({id,action:'resume'}),e=>e.public);
  assert(calls.every(r=>r.signal.aborted));
  const fresh=open();available.add('claude');fresh.pump();q.pump();
  assert.equal(fresh.get(id).status,'paused');
  assert.deepEqual(fresh.get(id).jobs.map(j=>j.status),['interrupted','interrupted','queued']);
  assert.equal(fresh.get(id).jobs[0].text,'部分');
  calls[0].resolve({text:'已迟'});calls[1].reject(Error('aborted'));await next();
  assert(!saved.length);assert.equal(calls.length,2);
  fresh.act({id,action:'resume'});
  assert.equal(calls.length,3);
  assert.equal(calls[2].agent,'claude');
  calls[2].resolve({text:'收到'});await next();
  assert.equal(fresh.get(id).status,'interrupted');
  fresh.act({id,action:'retry',agent:'codex'});
  assert.equal(calls.length,4);assert.equal(calls[3].agent,'codex');
});

test('crash recovery never auto-replays persisted running or queued envelopes',t=>{
  const {queue:q,calls,open,root,disk}=fixture(t);
  const a=q.create(solo),b=q.create(solo);
  const crashImage=[disk(a.id),disk(b.id)];
  q.shutdown();
  for(const task of crashImage)fs.writeFileSync(path.join(root,'tasks',task.id+'.json'),JSON.stringify(task));
  const fresh=open();fresh.pump();
  assert.equal(fresh.get(a.id).status,'interrupted');
  assert.equal(fresh.get(b.id).status,'paused');
  assert.equal(calls.length,1);
  assert.deepEqual(fresh.list().map(row=>row.id),[b.id,a.id]);
});

test('missing input fails before sending; missing output storage retains the answer',async t=>{
  const {queue:q,calls,files,available}=fixture(t,['codex']);
  files.describe=()=>{throw Error('private-filesystem-details')};
  const {id}=q.create({...solo,fileIds:[file]});
  available.add('codex');q.pump();await next();
  assert.equal(calls.length,0);
  assert.equal(q.get(id).status,'error');
  assert(!JSON.stringify(q.get(id)).includes('private-filesystem-details'));
  files.add=()=>{throw Error('private-output-details')};
  const second=q.create(solo);
  calls[0].resolve({text:'保留全文'});await next();
  const output=q.get(second.id);
  assert.equal(output.status,'done');
  assert.equal(output.jobs[0].text,'保留全文');
  assert.equal(output.jobs[0].outputId,null);
  assert(!JSON.stringify(output).includes('private-output-details'));
});

test('invalid input, path confusion, unknown actions and external snapshot mutations are rejected',t=>{
  const {queue:q,calls}=fixture(t,agents);
  for(const spec of [{topic:''},{topic:'a'.repeat(1201)},{agents:[]},{agents:['codex','codex']},
    {agents:['__proto__']},{agents:['other']},{instructions:{codex:42}},{fileIds:['../bad']},
    {fileIds:[file,file]},{fileIds:Array.from({length:7},(_,i)=>'f-'+String(i).repeat(16))}]){
    assert.throws(()=>q.create({...solo,...spec}),e=>e.public);
  }
  assert.throws(()=>q.get('../../whatever'),e=>e.public);
  assert.equal(q.list().length,0);assert.equal(calls.length,0);
  const task=q.create(solo);
  task.jobs[0].instruction='恶意修改';q.list()[0].status='done';
  assert.equal(q.get(task.id).jobs[0].instruction,'');
  assert.equal(q.get(task.id).status,'queued');
  assert.throws(()=>q.act({id:task.id,action:'unknown'}),e=>e.public);
});

test('ignore corrupt history, fail closed on a changed persistence path before dispatch',t=>{
  const {queue:q,root,available,open,calls}=fixture(t,agents);
  const {id}=q.create(solo);
  q.shutdown();
  const dir=path.join(root,'tasks');
  fs.writeFileSync(path.join(dir,'t-1111111111111111.json'),'{');
  const fresh=open();
  assert.equal(fresh.unreadable,1);
  fresh.act({id,action:'resume'});
  fs.renameSync(dir,path.join(root,'renamed-tasks'));
  available.add('codex');fresh.pump();
  assert.equal(calls.length,0);
  assert.throws(()=>fresh.create(solo),e=>e.public);
});

test('incomplete materials stop all three adapters before delivery and persist the report across restart',async t=>{
  const {queue:q,calls,saved,disk,open}=fixture(t);
  const original=q.create(proposal);
  const reports=[
    '\uFEFF #3 **【材料不全】** 缺失第 8 页。',
    '【已看图】\n[REPLY:#3] > [AGREE] [MATERIALS_INCOMPLETE] no audio',
    '## [incomplete materials] missing row 2'
  ];
  calls[0].onDelta('partial');
  calls.forEach((c,i)=>c.resolve({text:reports[i]}));
  await next();
  assert.equal(saved.length,0);assert.equal(calls.length,3);
  const checkState=task=>{
    assert.equal(task.status,'error');
    task.jobs.forEach((j,i)=>{
      assert.equal(j.status,'error');assert.equal(j.outputId,null);
      assert.equal(j.text,reports[i]);assert.match(j.error,/材料不全.*未重发/);
    });
  };
  checkState(q.get(original.id));checkState(disk(original.id));q.shutdown();
  const restarted=open();checkState(restarted.get(original.id));assert.equal(calls.length,3);
});
test('incomplete materials mentions inside normal answers remain ordinary content',async t=>{
  const {queue:q,calls,saved}=fixture(t);
  const item=q.create(proposal);
  ['说明中出现【材料不全】，仅作示例。','Footer: [MISSING_MATERIALS]','[AGREE] All documents are now available.']
    .forEach((text,i)=>calls[i].resolve({text}));
  await next();
  assert.equal(q.get(item.id).status,'done');assert.equal(saved.length,3);
});

test('page facts are whitelisted by index, retained on failure and reload, reset on retry',async t=>{
 const {queue:q,open,calls}=fixture(t);
 const task=q.create(solo),pages=[{index:1,size:240000,through:12288}];
 calls[0].onPages(pages);
 calls[0].onPages([{...pages[0],path:'secret'}]);
 calls[0].onPages([{...pages[0],through:240001}]);
 calls[0].resolve({text:'【材料不全】没有后半部分'});await next();
 const j=q.get(task.id).jobs[0];
 assert.equal(j.status,'error');assert.deepEqual(j.pageReads,pages);
 q.shutdown();const other=open();
 assert.deepEqual(other.get(task.id).jobs[0].pageReads,pages);
 other.act({action:'retry',id:task.id,agent:'codex',runId:j.runId});
 assert.equal(other.get(task.id).jobs[0].pageReads,undefined);
});
test('restore a missing shared text copy locally, once and bound to the exact completed run',async t=>{
 const {queue:q,calls,files,saved,open}=fixture(t);
 const create=files.add,task=q.create(solo);
 files.add=()=>{throw Error('store full')};
 calls[0].resolve({text:'原回复'});await next();
 const j=q.get(task.id).jobs[0];assert.equal(j.status,'done');assert.equal(j.outputId,null);
 assert.equal(q.summaries(task.id)[0].jobs[0].copyMissing,true);
 assert.throws(()=>q.restoreCopy(task.id,'codex','r-'+'0'.repeat(16)));
 assert.throws(()=>q.restoreCopy(task.id,'gemini',j.runId));
 assert.throws(()=>q.restoreCopy(task.id,'codex',j.runId));
 files.add=create;
 const first=q.restoreCopy(task.id,'codex',j.runId);assert.ok(first.jobs[0].outputId);
 q.shutdown();const q2=open();
 assert.equal(q2.restoreCopy(task.id,'codex',j.runId).jobs[0].outputId,first.jobs[0].outputId);
 assert.equal(calls.length,1);assert.equal(saved.length,1);assert.equal(saved[0].body,'原回复');
})

// Only interfere with the journal in the current fixture. All adapters are mocks.
function stallJournal(t,root,when) {
  const rename = fs.renameSync, dir = path.join(root,'tasks');
  const attempts=[];
  t.mock.method(fs,'renameSync',function(from,to) {
    if (path.dirname(from)===dir && from.startsWith(to+'.tmp-')) {
      const value=JSON.parse(fs.readFileSync(from,'utf8'));
      attempts.push({from,to,status:value.status});
      const code=when({from,to,value,n:attempts.length});
      if (code) throw Object.assign(new Error('busy journal'),{code});
    }
    return rename.apply(this,arguments);
  });
  return attempts;
}
test('journal locks before dispatch and after a reply retry the snapshot, not the adapter',async t=>{
  const {root,queue:q,open,calls,saved,disk}=fixture(t);
  const seen=new Set();
  const attempts=stallJournal(t,root,({value})=>{
    if(!seen.has(value.status)){
      seen.add(value.status);
      return value.status==='done'?'EPERM':'EBUSY';
    }
  });
  const task=q.create(solo);
  assert.equal(calls.length,1);
  calls[0].resolve({text:'这是原回复'});await next();
  assert.deepEqual([...seen],['queued','running','done']);
  for(const status of seen){
    const sent=attempts.filter(row=>row.status===status);
    assert.ok(sent.length>=2);
    assert.ok(sent.every(row=>row.from===sent[0].from&&row.to===sent[0].to));
  }
  assert.equal(disk(task.id).jobs[0].text,'这是原回复');
  q.shutdown();const restored=open().get(task.id);
  assert.equal(restored.jobs[0].runId,task.jobs[0].runId);
  assert.equal(restored.jobs[0].status,'done');
  assert.equal(calls.length,1);assert.equal(saved.length,1);
});
test('a blocked final error snapshot stays an error across restart',async t=>{
  const {root,queue:q,calls,open,disk}=fixture(t);
  const task=q.create(solo);
  const attempts=stallJournal(t,root,({n})=>n===1?'EACCES':null);
  calls[0].reject(new Error('synthetic interruption'));await next();
  assert.ok(attempts.length>=2);
  assert.equal(disk(task.id).status,'error');
  q.shutdown();const restored=open().get(task.id);
  assert.equal(restored.status,'error');
  assert.equal(restored.jobs[0].runId,task.jobs[0].runId);
  assert.equal(calls.length,1);
});
test('persistent task commit failure stops before dispatch and clears its own temp',t=>{
  const {root,queue:q,calls}=fixture(t);
  const attempts=stallJournal(t,root,()=>'EPERM');
  assert.throws(()=>q.create(solo),/无法安全保存/);
  assert.equal(attempts.length,5);
  assert.throws(()=>q.create(solo),/任务存储异常/);
  assert.equal(calls.length,0);
  assert.deepEqual(fs.readdirSync(path.join(root,'tasks')),[]);
});
test('an intervening task update survives both retry and queue shutdown',t=>{
  const {root,queue:q,calls}=fixture(t,agents);
  const task=q.create(solo);
  const attempts=stallJournal(t,root,({to,n})=>{
    if(n===1){fs.writeFileSync(to,'other-writer');return 'EPERM'}
  });
  assert.throws(()=>q.act({id:task.id,action:'pause'}),/无法安全保存/);
  q.shutdown();
  assert.equal(attempts.length,1);
  assert.equal(fs.readFileSync(attempts[0].to,'utf8'),'other-writer');
  assert.equal(calls.length,0);
});
test('journal rejects a new destination, a changed temp or a non-sharing error',t=>{
  for(const mode of ['destination','temp','disk']){
    const {root,queue:q,calls}=fixture(t);
    const original=fs.renameSync;
    let count=0;
    const mock=t.mock.method(fs,'renameSync',function(from,to){
      if (path.dirname(from)!==path.join(root,'tasks'))return original.apply(this,arguments);
      count++;
      if(mode==='destination')fs.writeFileSync(to,'existing');
      if(mode==='temp')fs.writeFileSync(from,'changed');
      throw Object.assign(new Error('synthetic failure'),{code:mode==='disk'?'ENOSPC':'EBUSY'});
    });
    try { assert.throws(()=>q.create(solo),/无法安全保存/) }
    finally{mock.mock.restore()}
    assert.equal(count,1);
    const dir=path.join(root,'tasks'),left=fs.readdirSync(dir).map(f=>fs.readFileSync(path.join(dir,f),'utf8'));
    assert.deepEqual(left,mode==='disk'?[]:[mode==='temp'?'changed':'existing']);
    assert.equal(calls.length,0);
  }
});
