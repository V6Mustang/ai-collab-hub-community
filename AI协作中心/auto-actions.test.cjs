'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setTimeout:wait}=require('node:timers/promises');
const {createWorkspace}=require('./workspace.cjs');
const team=['codex','claude','gemini'];
const setup=(t,overrides={})=>{
 const temp=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'hub-auto251-')),calls=[],queries=[];
 const drivers={run:args=>new Promise(resolve=>{
  const c={...args,answer:text=>resolve({text,model:'local',source:'stub'})};
  c.bytes=args.relay?.inputs.map(x=>fs.readFileSync(x.path,'utf8'))??[];
  calls.push(c)
 }),agents:()=>Object.fromEntries(team.map(a=>[a,{relay:true}]))};
 const req={action:'start',nonce:randomUUID(),lead:'codex',agents:team,topic:'Test',budget:7,search:true,handoff:true,...overrides};
 let w,flows,id;
 const init=()=>{
  w=createWorkspace({root,drivers,onChange(){},online:()=>true});flows=w.get('home').flows;
  flows.search=async query=>{queries.push(query);return [{title:'Docs',url:'https://example.org/docs',text:query+' mock evidence',provider:'test'}]}
 };
 init();
 const row=()=>flows.view(flows.get(id));
 const until=async fn=>{
  for(let i=0;i<320;i++){await wait(3);w.pump();if(fn())return}
  assert.fail(JSON.stringify([calls.length,row().stage,row().error,row().steps.map(s=>s.status)]))
 };
 const act=(action,options={})=>flows.act({action,id,nonce:randomUUID(),...options});
 t.after(async()=>{
  w.close();for(const c of calls)c.answer('Bye');await wait(5);
  assert.equal(path.dirname(root),temp);assert.equal(fs.realpathSync.native(root),root);
  assert.match(path.basename(root),/^hub-auto251-\w{6}$/);
  fs.rmSync(root,{recursive:true,force:true})
 });
 return {req,drivers,calls,queries,get api(){return flows},start(){id=flows.act(req).id},act,row,until,
  async call(n){await until(()=>!!calls[n]);return calls[n]},
  async done(){await until(()=>row().status==='done');return row()},
  restart(){w.close();init()}}
};
const plan=(serial,options)=>JSON.stringify({steps:[
 {agent:'claude',brief:'Research'},{agent:'gemini',brief:'Check',needs:serial?['claude']:[]}],...options});
test('the lead and both peers independently search, pass verified files, and continue with the same original',async t=>{
 const f=setup(t);f.start();
 (await f.call(0)).answer(plan(true,{query:'AbortController',files:[{to:'claude',name:'start.md',content:'lead 381'}]}));
 const first=await f.call(1);assert.match(first.context,/mock evidence/);assert.deepEqual(first.bytes,['lead 381']);
 first.answer('[SEARCH] AbortSignal');
 const next=await f.call(2);assert.deepEqual(next.bytes,['lead 381']);assert.match(next.context,/AbortSignal mock evidence/);
 next.answer('Text only\n[FILE:gemini] draft.md\nFILE-ONLY-872\n[/FILE]');
 const second=await f.call(3);assert.equal(second.agent,'gemini');assert.doesNotMatch(second.context,/FILE-ONLY/);
 assert.deepEqual(second.bytes,['FILE-ONLY-872']);second.answer('[SEARCH] Fetch API');
 const follow=await f.call(4);assert.deepEqual(follow.bytes,['FILE-ONLY-872']);
 follow.answer('Done\n[FILE:codex] result.txt\nCHECK-612\n[/FILE]');
 const last=await f.call(5);assert.equal(last.agent,'codex');assert.match(last.instruction,/联网检索 3 次/);assert.deepEqual(last.bytes,['CHECK-612']);
 assert.doesNotMatch(last.context,/FILE-ONLY|CHECK-612|\[SEARCH\]/);
 last.answer('Checked');
 const r=await f.done();assert.equal(r.used,6);assert.deepEqual(f.queries,['AbortController','AbortSignal','Fetch API']);
 assert.deepEqual(r.searches.map(q=>q.results[0].id),['S1','S2','S3']);
 assert.deepEqual(r.transfers.map(x=>x.status),['done','done','done']);
 f.restart();assert.equal(f.api.act(f.req).status,'done');assert.equal(f.calls.length,6);
 assert.throws(()=>f.api.act({...f.req,handoff:false}),{statusCode:409})
});
test('parallel work can request a late review, preserving the final slot',async t=>{
 for(const budget of [4,5]){
  const f=setup(t,{budget});f.start();(await f.call(0)).answer(plan(false));
  (await f.call(1)).answer('Hi\n[FILE:gemini] check.txt\nTwo\n[/FILE]');
  (await f.call(2)).answer('Done');
  const c=await f.call(3);
  if(budget===5){
   assert.equal(c.agent,'gemini');assert.deepEqual(c.bytes,['Two']);c.answer('reviewed');
   assert.match((await f.call(4)).context,/reviewed/);f.calls[4].answer('Delivered')
  }else{assert.equal(c.agent,'codex');c.answer('Done')}
  const row=await f.done();assert.equal(row.used,budget);assert.equal(row.transfers[0].status,budget===5?'done':'skipped')
 }
});
test('search and artifacts stay opt-in, including ambiguous booleans, missing capabilities and plan-supplied permissions',async t=>{
 const f=setup(t,{search:false,handoff:false});
 assert.throws(()=>f.api.act({...f.req,search:'true'}),{public:true});
 f.drivers.agents=()=>({});assert.throws(()=>f.api.act({...f.req,handoff:true}),{public:true});
 f.start();(await f.call(0)).answer(plan(true,{search:true,handoff:true,query:'Fetch API'}));
 (await f.call(1)).answer('[SEARCH] data');(await f.call(2)).answer('[FILE:codex] fake.txt\nDo not send\n[/FILE]');
 (await f.call(3)).answer('No');
 const r=await f.done();assert.equal(f.queries.length,0);assert.equal(r.transfers.length,0);
 assert.ok(f.calls.every(x=>!x.relay))
});
test('cancellation discards late search and cannot spin up a continuation after stop',async t=>{
 const f=setup(t,{handoff:false});let release,signal;
 f.api.search=(_,options)=>new Promise(resolve=>{release=resolve;signal=options.signal});f.start();
 (await f.call(0)).answer(plan(true,{query:'AbortController'}));await f.until(()=>!!release);
 f.act('stop');assert.equal(signal.aborted,true);release([]);await wait(20);
 assert.equal(f.row().status,'stopped');assert.equal(f.calls.length,1)
});
test('network failures are visible, no silent model retries, URL injection rejected before search',async t=>{
 for(const query of ['AbortSignal','https://127.0.0.1/']){
  const f=setup(t,{handoff:false});let count=0;
  f.api.search=async()=>{count++;throw Error('secret trace')};
  f.start();(await f.call(0)).answer(plan(true,{query}));await f.until(()=>f.row().status==='error');
  assert.equal(count,Number(query==='AbortSignal'));assert.equal(f.calls.length,1);
  assert.doesNotMatch(f.row().error,/secret trace/)
 }
});
test('duplicate public keywords reuse one citation, paused dispatch is resumable without reissuing a paid step',async t=>{
 const f=setup(t,{handoff:false});f.start();
 (await f.call(0)).answer(plan(true,{query:'Fetch API'}));
 (await f.call(1)).answer('[SEARCH] Fetch API');await f.until(()=>f.row().searches.length===2);
 f.act('pause');f.restart();assert.equal(f.row().status,'paused');f.act('resume');
 const reply=await f.call(2);assert.equal(reply.agent,'claude');
 reply.answer('Ok');(await f.call(3)).answer('Good');(await f.call(4)).answer('Done');
 const r=await f.done();assert.equal(r.used,5);assert.equal(f.queries.length,1);
 assert.equal(r.searches[1].cached,true);assert.equal(r.searches[1].results[0].id,'S1')
});

test('only an explicit, matching skip releases a failed worker search, with no invented citations',async t=>{
 const f=setup(t,{handoff:false});let calls=0;
 f.api.search=async()=>{calls++;throw Error('hidden details')};
 f.start();(await f.call(0)).answer(plan(true));(await f.call(1)).answer('[SEARCH] AbortController');
 await f.until(()=>f.row().status==='error');
 const issue=f.row().actionIssue;assert.equal(issue.agent,'claude');assert.equal(issue.query,true);
 assert.throws(()=>f.act('resume',{skipAction:'wrong'}),{public:true});
 f.act('resume',{skipAction:issue.runId});
 assert.match((await f.call(2)).instruction,/未取得检索结果/);f.calls[2].answer('No data');
 (await f.call(3)).answer('Checked');(await f.call(4)).answer('Summary');
 const row=await f.done();assert.equal(row.searches[0].status,'skipped');assert.equal(calls,1);
 assert.equal(row.actionIssue,undefined);assert.equal(row.skipped.length,1)
});
test('invalid file blocks remain isolated on an approved skip and late receipts cannot leak embedded files',async t=>{
 const f=setup(t);f.start();(await f.call(0)).answer(plan(false));
 (await f.call(1)).answer('ok\n[FILE:gemini] work.txt\nReceipt\n[/FILE]');
 (await f.call(2)).answer('Private detail\n[SEND:claude] missing.md');
 await f.until(()=>f.row().status==='error');f.act('resume',{skipAction:f.row().actionIssue.runId});
 (await f.call(3)).answer('extra\n[FILE:claude] secret.txt\nOther-173\n[/FILE]');
 const final=await f.call(4);assert.doesNotMatch(final.context,/Other-173|Private detail/);final.answer('done');
 const r=await f.done();assert.equal(r.skipped.length,2);assert.equal(r.transfers.length,1)
});
test('one spare continuation shared between parallel workers keeps the last call for the lead',async t=>{
 const f=setup(t,{budget:5,handoff:false});f.start();(await f.call(0)).answer(plan(false));
 const a=await f.call(1),b=await f.call(2);assert.match(a.instruction,/SEARCH/);assert.doesNotMatch(b.instruction,/SEARCH/);
 b.answer('ok');a.answer('[SEARCH] Fetch API');
 (await f.call(3)).answer('found');(await f.call(4)).answer('last');
 assert.equal((await f.done()).used,5)
});
test('an invalid planning query holds only that search and preserves the full plan, files and budget',async t=>{
 const f=setup(t,{budget:4});
 const raw='public '.repeat(37)+'samples!';assert.equal(raw.length,267);
 f.start();const lead=await f.call(0);
 assert.match(lead.instruction,/2–100/);
 lead.answer(plan(true,{query:raw,files:[{to:'claude',name:'input.md',content:'file stays intact'}]}));
 await f.until(()=>f.row().status==='error');
 const row=f.row(),{actionIssue:issue}=row;
 assert.equal(row.used,1);assert.equal(row.stage,'research');assert.match(row.error,/267.*未发出/);
 assert.deepEqual(row.steps.map(s=>s.kind),['plan','work','work']);
 assert.deepEqual(row.steps[2].needs,['claude']);
 assert.equal(row.steps[0].status,'done');assert.ok(row.steps[0].text.includes(raw));
 assert.deepEqual(issue,{key:'plan',agent:'codex',runId:row.steps[0].runId,query:true,invalid:true});
 assert.equal(row.searches[0].query,'');assert.equal(row.searches[0].status,'error');
 assert.equal(row.transfers.length,0);assert.equal(row.currentIds.length,0);
 f.restart();assert.deepEqual(f.row(),row);
 const edit={replaceQuery:issue.runId,query:'Fetch API',nonce:randomUUID()};
 for(const bad of [{},{...edit,replaceQuery:'stale'},{query:'alone'},{replaceQuery:issue.runId},
                  {...edit,query:raw},{...edit,query:'https://invalid.test/'},{...edit,skipAction:issue.runId},
                  {...edit,plan:[]},{skipAction:'outdated'},{searchOnly:true}]){
  assert.throws(()=>f.act('resume',bad),{public:true});
  assert.deepEqual(f.row(),row)
 }
 assert.deepEqual(f.queries,[]);assert.equal(f.calls.length,1);
 f.act('resume',edit);f.act('resume',edit);
 assert.throws(()=>f.act('resume',{...edit,query:'Other term'}),{statusCode:409});
 const first=await f.call(1);
 assert.equal(first.agent,'claude');assert.deepEqual(first.bytes,['file stays intact']);
 assert.match(first.context,/Fetch API mock evidence/);assert.ok(!first.context.includes(raw));
 first.answer('Member one');(await f.call(2)).answer('Member two');
 const last=await f.call(3);assert.doesNotMatch(last.context,/public public/);assert.match(last.instruction,/改词.*未提交/);assert.doesNotMatch(last.instruction,/public public/);last.answer('Complete');
 const final=await f.done();assert.equal(final.used,4);
 assert.equal(final.actionIssue,undefined);assert.equal(final.transfers[0].status,'done');
 assert.deepEqual(f.queries,['Fetch API']);assert.equal(final.searches[0].status,'done');
 assert.equal(final.searches[0].replaced,true);assert.equal(final.searches[0].blockedOriginal,true);
 f.restart();f.act('resume',edit);assert.equal(f.calls.length,4);assert.deepEqual(f.queries,['Fetch API'])
});
test('a V2.7 failed plan is reconstructed from the receipt on read, waiting for explicit skip or correction',async t=>{
 const f=setup(t,{budget:4,lang:'en'});f.start();
 (await f.call(0)).answer(plan(true,{query:'A'.repeat(267),files:[{to:'claude',name:'note.md',content:'legacy file'}]}));
 await f.until(()=>f.row().status==='error');
 const id=f.row().id,old=f.api.get(id);
 old.steps.splice(1);old.stage='plan';old.error='Use 2–100 characters of public keywords on one line.';
 old.searches=[];delete old.actionIssue;
 f.api.save(old);
 const file=path.join(f.api.dir,id+'.json'),before=fs.readFileSync(file);
 f.restart();
 const r=f.row();assert.equal(r.status,'error');assert.match(r.error,/267.*not sent/);
 assert.equal(r.steps.length,3);assert.equal(r.updatedAt,old.updatedAt);assert.equal(r.actionIssue.invalid,true);
 assert.deepEqual(fs.readFileSync(file),before);assert.deepEqual(f.queries,[]);assert.equal(f.calls.length,1);
 const skip={skipAction:r.actionIssue.runId,searchOnly:true,nonce:randomUUID()};
 f.act('resume',skip);f.act('resume',skip);
 const a=await f.call(1);assert.deepEqual(a.bytes,['legacy file']);assert.doesNotMatch(a.context,/AAAAA/);
 a.answer('Completed');(await f.call(2)).answer('Reviewed');(await f.call(3)).answer('Done');
 const final=await f.done();assert.equal(final.skipped.length,1);assert.equal(final.used,4);
 assert.equal(final.searches[0].status,'skipped');assert.equal(final.transfers[0].status,'done');
 assert.deepEqual(f.queries,[])
});
test('an unsafe worker query is quarantined and the same member continues with its original attachments',async t=>{
 const f=setup(t,{budget:5});f.start();
 (await f.call(0)).answer(plan(true,{files:[{to:'claude',name:'draft.md',content:'check twice'}]}));
 const a=await f.call(1);assert.match(a.instruction,/2–100/);
 a.answer('[SEARCH] https://example.org/private-part');
 await f.until(()=>f.row().status==='error');
 const {actionIssue:issue}=f.row();assert.equal(issue.agent,'claude');assert.equal(issue.invalid,true);
 assert.equal(f.calls.length,2);assert.equal(f.row().steps.at(-1).kind,'lookup');assert.deepEqual(f.queries,[]);
 f.restart();f.act('resume',{replaceQuery:issue.runId,query:'Public alternative'});
 const b=await f.call(2);assert.equal(b.agent,'claude');assert.deepEqual(b.bytes,['check twice']);
 assert.doesNotMatch(b.context,/private-part/);assert.match(b.context,/Public alternative mock evidence/);
 b.answer('verified 453');const c=await f.call(3);assert.match(c.context,/verified 453/);
 c.answer('ack');const end=await f.call(4);assert.doesNotMatch(end.context,/private-part/);end.answer('ok');
 assert.equal((await f.done()).used,5);assert.deepEqual(f.queries,['Public alternative'])
});
test('a provider failure can be corrected without planning twice or reusing the failed query',async t=>{
 const f=setup(t,{budget:4,handoff:false});let attempts=0;
 const search=f.api.search;f.api.search=async q=>{attempts++;if(attempts===1)throw Error('secret');return search(q)};
 f.start();(await f.call(0)).answer(plan(true,{query:'Unavailable query'}));
 await f.until(()=>f.row().status==='error');
 const issue=f.row().actionIssue;assert.equal(issue.invalid,false);assert.equal(attempts,1);
 assert.throws(()=>f.act('resume',{replaceQuery:issue.runId,query:'private.local'}),{public:true});
 assert.equal(attempts,1);
 f.act('resume',{replaceQuery:issue.runId,query:'Valid query'});
 (await f.call(1)).answer('1');(await f.call(2)).answer('2');(await f.call(3)).answer('3');
 assert.equal((await f.done()).used,4);assert.match(f.calls[3].instruction,/改词/);assert.doesNotMatch(f.calls[3].instruction,/未提交/);assert.equal(attempts,2);assert.deepEqual(f.queries,['Valid query'])
});
test('a search-only skip or replacement cannot suppress a file error even with the right run id',async t=>{
 const f=setup(t);f.start();
 (await f.call(0)).answer(plan(true));(await f.call(1)).answer('[SEND:gemini] missing.md');
 await f.until(()=>f.row().status==='error');
 const before=f.row(),{runId}=before.actionIssue;
 assert.throws(()=>f.act('resume',{skipAction:runId,searchOnly:true}),{public:true});
 assert.throws(()=>f.act('resume',{replaceQuery:runId,query:'Other search'}),{public:true});
 assert.deepEqual(f.row(),before);assert.deepEqual(f.queries,[]);f.act('stop')
});
