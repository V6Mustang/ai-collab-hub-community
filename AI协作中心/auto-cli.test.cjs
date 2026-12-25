'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {run}=require('./agent-cli.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const agents=['codex','claude','gemini'];
test('CLI maps permissions independently and keeps replies compact unless --full is explicit',async()=>{
 const {parse}=require('./agent-cli.cjs'),id='a-'+'f'.repeat(16);
 const params=['auto','codex,gemini','Question','--lead','codex','--budget','5','--request-id','scope-test','--no-wait'];
 for(const cmd of ['ask','send'])assert.throws(()=>parse([cmd,'gemini','Check this','--url','https://example.org/']),
  e=>e.code==='INVALID_ARGUMENT'&&e.next==='help auto');
 for(const argv of [['ask','gemini','topic','--search'],['flow',id,'--handoff'],[...params,'--handoff','--handoff'],[...params,'--search','false']]){
  assert.throws(()=>parse(argv),e=>e.code==='INVALID_ARGUMENT');
 }
 const health={app:'ai-studio-v21',rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
 const seen=[];
 const request=async(url,opts)=>{
  const endpoint=new URL(url).pathname;
  if(endpoint==='/health')return Response.json(health);
  if(endpoint.endsWith('/agent'))return Response.json({key:'0'.repeat(64)});
  assert.ok(endpoint.endsWith('/auto'));
  const data=JSON.parse(opts.body);seen.push(data);
  return Response.json({id,status:'running',stage:'lookup',steps:[],used:1,budget:data.budget,
   search:data.search,handoff:data.handoff,
   searches:data.search?[{agent:'gemini',query:'web',provider:'index',replaced:true,blockedOriginal:true,status:'done',results:[{url:'https://example.org/',text:'long excerpt'}]}]:[],
   transfers:data.handoff?[{id:'w-'+'a'.repeat(16),from:'gemini',to:'codex',status:'pending',name:'test.md',sha256:'1'.repeat(64)}]:[]});
 };
 for(const search of [false,true])for(const handoff of [false,true]){
  const args=[...params,...(search?['--search']:[]),...(handoff?['--handoff']:[])];
  const out=await run(args,{request});
  const posted=seen.pop();
  assert.equal(posted.search,search);assert.equal(posted.handoff,handoff);
  assert.equal(posted.budget,5);assert.equal(posted.web,false);
  assert.deepEqual(posted.urls,[]);
  assert.equal(!!out.searches,search);assert.equal(!!out.transfers,handoff);
  if(search)assert.equal(out.searches[0].blockedOriginal,true);if(search)assert.deepEqual(out.searches[0].urls,['https://example.org/']);
  if(handoff)assert.equal(out.transfers[0].to,'codex');
  assert.doesNotMatch(JSON.stringify(out),/long excerpt|sha256/);
 }
 const rich=await run([...params,'--url','https://example.org/','--search','--handoff','--full'],{request});
 assert.equal(seen.pop().web,true);assert.match(JSON.stringify(rich),/long excerpt/);
 assert.equal(rich.transfers[0].sha256,'1'.repeat(64))
});
async function setup(t,handler=async r=>({text:'答复'+r.agent,source:'self-report',model:'test'})){
 const {start}=require('./hub.cjs');
 const temp=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'flow-api-')),calls=[],events=[];
 const drivers={classic:'idle',check:async()=>{},agents:()=>Object.fromEntries(agents.map(a=>[a,{online:true,vision:true,relay:true}])),
  run:async r=>{calls.push(r);return handler(r)}};
 let app;
 const launch=async()=>{app=await start({port:0,root,drivers})};
 await launch();
 t.after(()=>{app.close();assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^flow-api-\w{6}$/);fs.rmSync(root,{recursive:true,force:true})});
 const request=async(url,opts)=>{
  const endpoint=new URL(url);assert.equal(endpoint.origin,'http://127.0.0.1:48733');
  assert.notEqual(endpoint.pathname,'/api/state');
  events.push(endpoint.pathname);
  const res=await fetch(app.origin+endpoint.pathname+endpoint.search,{...opts,headers:{...opts.headers,Origin:app.origin}});
  return {url,status:res.status,ok:res.ok,json:()=>res.json()};
 };
 return {root,events,calls,request,download:route=>fetch(app.origin+route,{headers:{'Sec-Fetch-Site':'same-origin'}}),
  go:(args,options={})=>run(args,{request,wait:()=>delay(40),timeout:13000,...options}),
  restart:async()=>{app.close();await delay(60);await launch()}};
}
test('CLI through real HTTP: exact request replay across restarts and bounded polling',async t=>{
 const f=await setup(t,async r=>({text:r.instruction.includes('JSON')?
  '{"steps":[{"agent":"gemini","brief":"draft"}]}':r.agent==='gemini'?'draft result':'synthesis',model:'mock',source:'stub'}));
 const a=['auto','codex,gemini','Workshop','--lead','codex','--request-id','trial-flow','--budget','4'];
 const out=await f.go(a);
 assert.equal(out.used,3);assert.equal(out.text,'synthesis');assert.equal(f.calls.length,3);
 assert.match(f.calls[2].context,/draft result/);assert.ok(f.events.includes('/api/auto/'+out.id+'/status'));
 const read=await f.go(['flow',out.id,'--full']);assert.equal(read.steps.length,3);
 await f.restart();
 assert.equal((await f.go(a)).id,out.id);
 assert.equal((await f.go(['flow','--request-id','trial-flow'])).text,'synthesis');
 await assert.rejects(f.go(a.map(x=>x==='Workshop'?'different':x)),e=>e.code==='REQUEST_CONFLICT');
 assert.equal(f.calls.length,3);
});
test('unknown URLs and arbitrary member fields are rejected before any model runs',async t=>{
 const f=await setup(t);
 await assert.rejects(f.go(['auto','codex,claude','test','--url','http://localhost','--no-wait']),e=>e.code==='REJECTED');
 await assert.rejects(f.go(['auto','codex,claude','test','--url','https://127.0.0.1/private','--no-wait']),e=>e.code==='REJECTED');
 await assert.rejects(f.go(['auto','codex,gemini','test','--file','anything']),e=>e.code==='INVALID_ARGUMENT');
 await assert.rejects(f.go(['auto','codex,gemini','test','--lead','claude']),e=>e.code==='INVALID_ARGUMENT');
 assert.equal(f.calls.length,0);
});
test('CLI to loopback flow: agent-selected handoff, exact download and replay without duplicate files',async t=>{
 const f=await setup(t,async r=>({model:'stub',source:'stub',
  text:r.agent==='gemini'?'Draft ready\n[FILE:codex] note.md\nOnly inside this file\n[/FILE]':
   r.relay?'Checked receipt':'{"steps":[{"agent":"gemini","brief":"Draft"}]}'}));
 const args=['auto','codex,gemini','Exercise','--lead','codex','--request-id','files-run-01','--budget','4','--handoff'];
 const out=await f.go(args);
 assert.equal(out.status,'done',out.error);assert.equal(out.used,3);
 assert.equal(out.handoff,true);assert.equal(out.transfers.length,1);
 assert.equal(out.transfers[0].status,'done');
 assert.equal(f.calls.length,3);
 assert.equal(f.calls[2].relay.inputs[0].name,'note.md');
 assert.doesNotMatch(f.calls[2].context,/Only inside this file/);
 const view=await f.go(['flow',out.id,'--full']);
 const [file]=view.transfers;
 assert.equal(file.id,out.transfers[0].id);
 assert.equal(file.lead,'codex');assert.equal(file.from,'gemini');assert.equal(file.to,'codex');
 const download=await f.download('/api/p/home/relay/'+file.lead+'/'+file.id);
 assert.equal(download.status,200);
 assert.match(download.headers.get('content-disposition'),/attachment/);
 assert.equal(await download.text(),'Only inside this file');
 await assert.rejects(f.go([...args,'--search']),e=>e.code==='REQUEST_CONFLICT');
 assert.equal((await f.go(args)).id,out.id);assert.equal(f.calls.length,3)
});
test('loopback handoff error directs CLI to the page and only a confirmed matching skip resumes',async t=>{
 const f=await setup(t,async r=>({model:'stub',source:'stub',
  text:r.agent==='gemini'?'Quarantined text\n[SEND:codex] missing.md':
   r.instruction.includes('JSON')?'{"steps":[{"agent":"gemini","brief":"Check"}]}':'Summary'}));
 const out=await f.go(['auto','codex,gemini','Check files','--lead','codex','--request-id','files-run-02','--budget','4','--handoff']);
 assert.equal(out.status,'error');assert.equal(out.code,'ATTENTION_REQUIRED');
 assert.match(out.advice,/页面|run page/);assert.equal(f.calls.length,2);
 const failed=await f.go(['flow',out.id,'--full']);
 assert.equal(failed.actionIssue.agent,'gemini');
 const headers={'X-AI-Hub-Panel':'2'},api='http://127.0.0.1:48733/api/';
 const {key}=await (await f.request(api+'agent',{headers})).json();
 const resume=skipAction=>f.request(api+'auto',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-AI-Hub-Token':key},
  body:JSON.stringify({id:out.id,nonce:require('node:crypto').randomUUID(),action:'resume',skipAction})});
 assert.equal((await resume('r-'+'a'.repeat(16))).ok,false);
 assert.equal((await f.go(['flow',out.id])).status,'error');
 assert.equal(f.calls.length,2);
 assert.equal((await resume(failed.actionIssue.runId)).ok,true);
 const result=await f.go(['flow',out.id,'--wait','--full']);
 assert.equal(result.status,'done',result.error);assert.equal(f.calls.length,3);
 assert.ok(result.skipped.length);assert.equal(result.transfers.length,0);
 assert.doesNotMatch(f.calls[2].context||'',/Quarantined text|missing\.md/)
});

function chatPreview(count=9){
 const id='a-'+'4'.repeat(16);
 const messages=Array.from({length:count},(_,index)=>({id:index+1,author:index===0?'user':agents[index%3],
  kind:index===0?'user':index===count-1?'summary':'message',text:'body '+(index+1),internal:'never expose',
  ...(index===2?{replyTo:1,mention:'codex'}:{})}));
 const row={id,mode:'chat',status:'done',stage:'final',steps:[{kind:'work',agent:'codex',text:'never expose'}],
  used:6,budget:7,messages,messageCount:count,endReason:'budget',skipped:[],
  searches:[{query:'abc',agent:'gemini',status:'done',provider:'trial',results:[{url:'https://example.org/',text:'never expose'}]}],
  transfers:[{id:'file',name:'notes.md',from:'claude',to:'codex',path:'never expose'}]};
 const events=[],posts=[];
 const health={app:'ai-studio-v21',rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
 const request=async(url,opts)=>{
  const endpoint=new URL(url).pathname;events.push(endpoint);
  if(endpoint==='/health')return Response.json(health);
  if(endpoint.endsWith('/agent'))return Response.json({key:'0'.repeat(64)});
  if(opts.body)posts.push(JSON.parse(opts.body));
  if(endpoint.endsWith('/status'))return Response.json({id,status:row.status,messageCount:row.messages.length,activeAgent:row.activeAgent});
  return Response.json(row)
 };
 return {row,id,posts,events,go:(args,options={})=>run(args,{request,...options})}
}
test('group chat: compact result, single-message query and cursor pagination never echo hidden tool fields or duplicate the summary',async()=>{
 const {id,go,posts}=chatPreview();
 const out=await go(['chat','codex,claude,gemini','intro','--lead','codex','--search','--handoff','--request-id','group-001']);
 const sent=posts.pop();assert.equal(sent.mode,'chat');assert.equal(sent.action,'start');assert.equal(sent.budget,7);
 assert.equal(Object.hasOwn(sent,'material'),false);
 assert.equal(sent.search,true);assert.equal(sent.handoff,true);assert.equal(sent.lead,'codex');
 assert.equal(out.latest,9);assert.equal(out.text,'body 9');assert.equal(out.endReason,'budget');
 assert.equal(out.messages,undefined);assert.equal(out.steps,undefined);
 assert.doesNotMatch(JSON.stringify(out),/never expose|body [1-8]/);
 const batch=await go(['flow',id,'--after','0']);
 assert.deepEqual(batch.messages.map(m=>m.id),[1,2,3,4,5]);assert.equal(batch.cursor,5);
 assert.equal(batch.hasMore,true);assert.equal(batch.text,undefined);assert.equal(batch.next,'flow '+id+' --after 5');
 assert.equal(batch.searches,undefined);assert.equal(batch.transfers,undefined);
 const page2=await go(['flow',id,'--after','5']);
 assert.deepEqual(page2.messages.map(m=>m.id),[6,7,8,9]);assert.equal(page2.cursor,9);assert.equal(!!page2.hasMore,false);
 assert.equal(JSON.stringify(page2).split('body 9').length-1,1);
 const single=await go(['flow','--request-id','group-001','--message','3']);
 assert.deepEqual(single.message,{id:3,author:'gemini',text:'body 3',replyTo:1,mention:'codex'});
 assert.doesNotMatch(JSON.stringify([batch,page2,single]),/never expose/);
 assert.deepEqual((await go(['flow',id,'--after','9'])).messages,[]);
 await assert.rejects(go(['flow',id,'--message','10']),{code:'INVALID_ARGUMENT'});
 assert.equal(posts.length,0);
});
test('group chat: waiting for new messages polls compact status and stops at first increment',async()=>{
 const {row,id,go,events}=chatPreview(1);
 Object.assign(row,{status:'running',stage:'chat',activeAgent:'claude',endReason:''});
 let polls=0;
 const update=()=>{assert.ok(++polls<=2);if(polls===2){
  row.messages.push({id:2,author:'codex',text:'hello',kind:'message'});row.messageCount++;
 }};
 const out=await go(['flow',id,'--after','1','--wait'],{wait:update});
 assert.equal(out.messages[0].text,'hello');assert.equal(out.cursor,2);assert.equal(out.code,undefined);assert.equal(out.activeAgent,'claude');
 assert.equal(events.filter(path=>path.endsWith('/status')).length,2);
 assert.equal(events.filter(path=>path.endsWith(id)).length,2);
 assert.equal((await go(['flow',id,'--wait','--after','2'],{timeout:0})).code,'WAIT_TIMEOUT');
 const timed=await go(['flow',id,'--wait','--message','3'],{timeout:0});
 assert.equal(timed.code,'WAIT_TIMEOUT');assert.equal(timed.next,'flow '+id+' --message 3');
 row.status='error';row.error='Action failed';
 assert.equal((await go(['flow',id,'--message','3'])).error,'Action failed')
});
test('group chat: reject future cursors before waiting and suggest a cursor that still returns the next post',async t=>{
 const {row,id,go,events,posts}=chatPreview(2),original=process.env.AI_HUB_LANG;
 t.after(()=>{if(original===undefined)delete process.env.AI_HUB_LANG;else process.env.AI_HUB_LANG=original});
 const next='flow '+id+' --after 2';
 for(const lang of ['zh','en']){
  process.env.AI_HUB_LANG=lang;
  Object.assign(row,{status:'running',stage:'chat',endReason:''});
  for(const options of [[],['--wait']]){
   await assert.rejects(go(['flow',id,'--after','3',...options],{wait:()=>assert.fail('invalid cursor was polled')}),e=>{
    assert.equal(e.code,'INVALID_ARGUMENT');assert.equal(e.next,next);
    assert.match(e.message,lang==='en'?/latest message number \(2\)/:/最新消息号 2/);
    return true
   })
  }
  row.status='done';
  await assert.rejects(go(['flow','--request-id','group-001','--after','999999999']),{code:'INVALID_ARGUMENT',next})
 }
 assert.ok(!events.some(p=>p.endsWith('/status')));assert.deepEqual(posts,[]);
 row.status='running';
 const future=await go(['flow',id,'--message','3','--wait'],{wait:()=>{
  row.messages.push({id:3,author:'gemini',kind:'message',text:'new post'});row.messageCount++
 }});
 assert.equal(future.message.id,3);
 const result=await go(next.split(' '));
 assert.deepEqual(result.messages,[future.message]);assert.equal(result.cursor,3)
});
test('group chat: long Unicode posts spanning page limits are delivered exactly once and intact',async()=>{
 const {go,id,row}=chatPreview(12);
 const sizes=[1,11999,12000,12001,12,24,15,7,8,10,23999,4001];
 for(const [i,m] of row.messages.entries()){
  m.text='鲸'.repeat(sizes[i]%2)+'🐋'.repeat(Math.floor(sizes[i]/2));
 }
 let cursor=0;const seen=[];
 do{
  const page=await go(['flow',id,'--after',String(cursor)]);
  assert.ok(page.cursor>cursor);assert.ok(page.messages.length<=5);
  assert.equal(!!page.hasMore,page.cursor<row.messages.length);
  seen.push(...page.messages.map(m=>[m.id,m.text]));cursor=page.cursor
 }while(cursor<row.messages.length);
 assert.deepEqual(seen,row.messages.map(m=>[m.id,m.text]))
});
test('incremental reads never split long posts and preserve consent signals',async()=>{
 const {id,row,go}=chatPreview(4);
 const long='A'.repeat(11000);
 row.messages[1].text=long;row.messages[2].text=long;row.messages[2].agreement=true;
 const one=await go(['flow',id,'--after','1']);
 assert.equal(one.cursor,2);assert.equal(one.messages[0].text,long);assert.equal(one.hasMore,true);
 const two=await go(['flow',id,'--after','2']);
 assert.equal(two.messages[0].agreement,true);assert.equal(two.cursor,4)
});
test('group chat: action request ids are scoped to the given room and never mistaken for creation lookups',async()=>{
 const {id,go,posts}=chatPreview();
 const say=['flow',id,'--say','@Claude check','--reply-to','2','--request-id','new-note-01'];
 await go(say);await go(say);const a=posts.pop();
 assert.deepEqual(a,posts.pop());assert.equal(a.id,id);assert.equal(a.action,'say');assert.equal(a.replyTo,2);
 assert.equal(a.text,'@Claude check');assert.match(a.nonce,/^[a-f0-9]{64}$/);
 await go(['flow',id,'--finish','--request-id','summary-01']);
 const end=posts.pop();assert.equal(end.action,'finish');assert.notEqual(end.nonce,a.nonce);
 await go(['flow',id,'--say','another thought']);assert.match(posts.pop().nonce,/^[a-f0-9]{64}$/);
 const health={app:'ai-studio-v21',rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
 await assert.rejects(go(say,{request:async(url,o)=>{
  if(o.body)throw Error('network');return Response.json(url.endsWith('/health')?health:{key:'0'.repeat(64)})
 }}),e=>e.code==='RECEIPT_UNKNOWN'&&e.next==='flow '+id&&e.requestId==='new-note-01'&&!e.dispatchKnown)
});
test('group chat: invalid reads and mixed controls fail before any request',()=>{
 const {parse}=require('./agent-cli.cjs'),id='a-'+'e'.repeat(16);
 const chat=['chat','claude,gemini','A','--lead','claude'];
 const bad=[
  ...[['--pause','--finish'],['--reply-to','1'],['--say','x','--after','0'],['--message','0'],['--message','1','--full'],['--after','-1'],
   ['--say',' '],['--say','x'.repeat(12001)],['--say','x','--reply-to','1.5'],['--after','3','--message','3'],
   ['--finish','--note','a'],['--finish','--say','x'],['--stop','--request-id','valid-id']].map(args=>['flow',id,...args]),
  ...[['--budget','3'],['--budget','13'],['--url','https://example.org/'],['--file','x.md']].map(args=>[...chat,...args]),
  ['chat','codex','test'],['chat','codex,gemini','test','--lead','claude'],['chat','codex,gemini','x'.repeat(1001)],
  ['flow','--say','x','--request-id','valid-id']
 ];
 for(const args of bad)assert.throws(()=>parse(args),{code:'INVALID_ARGUMENT'},String(args));
 assert.equal(parse([...chat,'--budget','12']).cmd,'chat')
});

test('group CLI loopback: material is separate from the topic and remains intact on both read paths across restart',async t=>{
 const f=await setup(t);
 const topic='Check the register',material='开头'+'甲'.repeat(5996)+'中段🐋'+'乙'.repeat(5996)+'末尾';
 assert.equal(material.length,12000);
 const start=['chat','codex,claude,gemini',topic,'--material',material,'--request-id','register-01','--budget','4'];
 const row=await f.go(start);
 assert.equal(row.status,'done',row.error);
 assert.equal(f.calls.length,4);
 for(const call of f.calls){
  assert.equal(call.topic,topic);assert.ok(call.context.includes(material));
 }
 const flow=['flow',row.id];
 const head=await f.go([...flow,'--after','0']);
 assert.equal(head.cursor,1);assert.equal(head.hasMore,true);
 const body=await f.go([...flow,'--after','1']);
 assert.equal(body.messages.length,1);assert.equal(body.cursor,2);assert.equal(body.hasMore,true);
 assert.equal(body.messages[0].kind,'material');assert.equal(body.messages[0].text,material);
 const next=await f.go([...flow,'--after','2']);
 assert.equal(next.messages[0].id,3);
 await f.restart();
 const single=await f.go([...flow,'--message','2']);
 assert.deepEqual(single.message,body.messages[0]);
 assert.equal((await f.go(start)).id,row.id);
 await assert.rejects(f.go(start.map(s=>s===material?'changed':s)),{code:'REQUEST_CONFLICT'});
 assert.equal(f.calls.length,4)
});

test('group CLI loopback: three speakers, shared messages, independent action receipts, replay, early summary and restart',async t=>{
 const first=Promise.withResolvers(),third=Promise.withResolvers(),ready=Promise.withResolvers();
 let turns=0;
 const f=await setup(t,async r=>{
  const turn=++turns;
  if(turn===1)await first.promise;
  if(turn===3){ready.resolve();await third.promise}
  const text=['First post','[REPLY:2] @claude please check','Checked third','Lead summary'][turn-1]||'unexpected turn';
  return {text,source:'test',model:'mock'}
 });
 t.after(()=>{first.resolve();third.resolve()});
 const start=['chat','codex,claude,gemini','Initial prompt','--lead','codex','--budget','8','--request-id','room-001','--no-wait'];
 const room=await f.go(start);
 assert.equal(room.mode,'chat');assert.equal(room.status,'running');assert.equal(room.latest,1);
 const flow=['flow',room.id],say=[...flow,'--say','@Gemini change of plan','--reply-to','1','--request-id','say-0001'];
 const finish=[...flow,'--finish','--request-id','finish-001'];
 assert.equal((await f.go(say)).latest,2);
 assert.equal((await f.go(say)).latest,2);
 await assert.rejects(f.go(say.map(s=>s.includes('plan')?'other':s)),{code:'REQUEST_CONFLICT'});
 await assert.rejects(f.go([...flow,'--say','invalid','--reply-to','42','--request-id','say-0002']),{code:'REJECTED'});
 const fromCursor=await f.go([...flow,'--after','1']);
 assert.deepEqual(fromCursor.messages.map(m=>m.id),[2]);assert.equal(fromCursor.messages[0].mention,'gemini');
 assert.equal(fromCursor.messages[0].replyTo,1);
 first.resolve();
 const live=await f.go([...flow,'--after','2','--wait']);
 assert.ok(live.latest>=3);assert.equal(live.messages[0].author,'codex');assert.equal(live.status,'running');
 await Promise.race([ready.promise,delay(6000,undefined,{ref:false}).then(()=>assert.fail('no third turn'))]);
 assert.deepEqual(f.calls.map(c=>c.agent),['codex','gemini','claude']);
 assert.match(f.calls[1].context,/change of plan/);assert.match(f.calls[2].context,/please check/);
 const reply=await f.go([...flow,'--message','4']);
 assert.equal(reply.message.author,'gemini');assert.equal(reply.message.replyTo,2);assert.equal(reply.message.mention,'claude');
 assert.equal((await f.go(finish)).finishRequested,true);assert.equal((await f.go(finish)).finishRequested,true);
 third.resolve();
 const done=await f.go([...flow,'--wait']);
 assert.equal(done.status,'done',done.error);assert.equal(done.used,4);assert.equal(done.text,'Lead summary');
 assert.equal(done.endReason,'requested');assert.equal(f.calls.at(-1).agent,'codex');
 assert.match(f.calls.at(-1).context,/Checked third/);
 await f.restart();
 assert.equal((await f.go(start)).id,room.id);assert.equal((await f.go(say)).latest,6);
 assert.equal((await f.go(finish)).used,4);assert.equal(f.calls.length,4);
 const full=await f.go(['flow','--request-id','room-001','--full']);
 assert.deepEqual(full.messages.map(m=>m.id),[1,2,3,4,5,6]);assert.equal(full.messages.at(-1).kind,'summary');
 assert.equal(f.events.some(path=>path.endsWith('/status')),true);
});

test('flow CLI: invalid 267-character plan query is fixable on the same run, without leaking it or replanning',async t=>{
 const bad='Z'.repeat(267),plan=JSON.stringify({steps:[{agent:'gemini',brief:'draft'}],query:bad});
 const f=await setup(t,async r=>({text:r.instruction.includes('JSON')?plan:r.agent==='gemini'?'draft result':'synthesis',model:'mock',source:'stub'}));
 const out=await f.go(['auto','codex,gemini','Workshop','--search','--lead','codex','--request-id','invalid-267','--budget','4']);
 assert.equal(out.status,'error');assert.equal(out.actionIssue.invalid,true);assert.equal(JSON.stringify(out).includes(bad),false);
 const base=['flow',out.id],run=out.actionIssue.runId;
 for(const args of [['--skip-search',run],['--skip-search',run,'--query','MDN dialog','--request-id','bad-action'],['--replace-query',run,'--query',bad,'--request-id','too-long'],['--query','MDN dialog'],['--skip-search',run,'--resume','--request-id','bad-merge']]){
  await assert.rejects(f.go([...base,...args]),e=>e.code==='INVALID_ARGUMENT')
 }
 const action=[...base,'--skip-search',run,'--request-id','skip-267','--wait'];
 assert.equal(f.calls.length,1);
 const done=await f.go(action);
 assert.equal(done.status,'done',done.error);assert.equal(done.skipped.length,1);
 assert.equal((await f.go(action)).id,out.id);assert.equal(f.calls.length,3)
})

test('CLI reports actual page ranges, limits tool keys, and restores a missing local copy without dispatch',async t=>{
 const id='t-'+'1'.repeat(16),runId='r-'+'1'.repeat(16),oid='f-'+'1'.repeat(16);
 const pages=[{index:1,size:123456,through:12288}];
 const j={agent:'codex',status:'done',runId,outputId:oid,text:'ok',pageReads:[{...pages[0],path:'hidden'}],toolCounts:{hub_read_page:1,hidden:1}};
 const receipt=await run(['result',id],{request:async(url,opts)=>{
   if(url.endsWith('/health'))return {ok:true,url,json:()=>({app:'ai-studio-v21',rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')})};
   assert.ok(url.endsWith('/'+id));
   return {ok:true,url,json:()=>({id,status:'done',jobs:[j]})}
 }});
 assert.deepEqual(receipt.jobs[0].pageReads,pages);assert.deepEqual(receipt.jobs[0].toolCounts,{hub_read_page:1});
 const f=await setup(t,async()=>({text:'ok'}));
 const saved=await f.go(['ask','codex','Fixture','--request-id','copy-local-001']);
 const original=saved.jobs[0];const key=['restore-copy',saved.id,'codex',original.runId];
 const again=await f.go(key);assert.equal(again.outputId,original.outputId);assert.equal(again.sent,false);
 await assert.rejects(f.go([...key.slice(0,-1),runId]));
 assert.equal(f.calls.length,1);
})

test('CLI supplement restores just the blocked step, exact same request survives restart',async t=>{
 const doc='Header\n'+'a'.repeat(100001)+'\nEnd';
 const f=await setup(t,async r=>{
  if(r.agent==='claude')return {text:r.instruction.includes('JSON')?'{"steps":[{"agent":"codex","brief":"verify"}]}':'synthesis'};
  if(!r.files?.length)return {text:'【材料不全】需要 appendix.txt'};
  assert.equal(r.files[0].text,doc);assert.equal(r.requireFull,true);
  return {text:'read to End',readEvidence:[{source:'file',mode:'inline',bytes:Buffer.byteLength(doc),index:1}]}
 });
 const a=await f.go(['auto','claude,codex','Night reading','--lead','claude','--budget','4']);
 assert.equal(a.status,'error');assert.equal(a.missing?.length,1,JSON.stringify(a));
 const b=a.missing[0],file=path.join(f.root,'appendix.txt');
 fs.writeFileSync(file,doc);
 const args=['supplement',b.taskId,b.agent,b.runId,'--flow',a.id,'--file',file,'--require-full','--request-id','appendix-001'];
 await assert.rejects(f.go(args.map(v=>v===b.agent?'claude':v)));
 const x=await f.go(args);
 assert.notEqual(x.runId,b.runId);
 const done=await f.go(['flow',a.id,'--wait']);
 assert.equal(done.status,'done',JSON.stringify(done));assert.equal(done.used,4);
 assert.equal(done.verified[0].readEvidence[0].bytes,doc.length);
 await f.restart();
 assert.equal((await f.go(args)).runId,x.runId);
 const row=await f.go(['flow',a.id,'--full']);
 assert.equal(row.steps[1].supplements[0].runId,b.runId);
 assert.ok(row.steps[1].textEstimate.input>0);
 fs.writeFileSync(file,doc+'x');
 await assert.rejects(f.go(args));
 assert.deepEqual(f.calls.map(c=>c.agent),['claude','codex','codex','claude']);
});
