'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {snapshot,category,sameSnapshot,word}=require('./town/progress.mjs');
const {TownStory:story}=require('./town/story.mjs');
const {TownGrid:grid}=require('./town/grid.mjs');
const actors=['codex','claude','gemini'];
const when=i=>new Date(Date.UTC(2026,11,11,1,2,i)).toISOString();
const agents={codex:{online:true},claude:{online:true},gemini:{online:false}};
function raw(status='running',jobs=actors.slice(0,2).map(agent=>({agent,status}))){
  return {type:'task',agents,item:{id:'t1',title:'任务',status,lead:'codex',jobs}};
}
const done=(agent,text=agent,i=1)=>({agent,status:'done',text,endedAt:when(i)});
function multi(n){
  const members=Array.from({length:n},(_,i)=>({agent:'gemini',label:'Gemini '+String.fromCharCode(65+i),session:'s'+i}));
  const messages=members.map((m,i)=>({session:m.session,member:m.label,status:'done',stage:'chat',answer:'Reply '+i,completedAt:when(i)}));
  return {type:'sessions',agents,adapters:[{agent:'gemini',online:true}],item:{id:'r1',status:'done',planned:n,received:n,members,messages}};
}

test('ordinary task has one invitation per participant and no invented receipts or finish',()=>{
  const graph=snapshot(raw());
  const s=story.make(graph);
  assert.equal(s.residents.length,4);assert.deepEqual(s.order.map(a=>a.id),actors.slice(0,2));
  assert.equal(s.throws.length,0);assert.equal(s.cap,s.hold);assert.ok(s.cap<s.finish);
  for(const p of s.order)assert.equal(story.person(s,p,s.cap).mode,'work');
  assert.equal(graph.complete,false);assert.equal(graph.total,2);
  assert.equal(snapshot({type:'task',item:{id:'t'}}),null);
  assert.equal(snapshot({type:'project',item:{id:'t'}}),null);
});

test('unknown status, errors, paused or stopped dispatch never mark unfinished work complete',()=>{
  for(const v of ['queued','paused','partial','interrupted','error','stopped','unverified']){
    const pending={agent:'codex',text:'unfinished private output',status:v,instruction:'private'};
    const g=snapshot({...raw(v,[pending,done('claude')]),connected:false});
    const s=story.make(g);
    assert.equal(g.connected,false);assert.equal(g.complete,false);
    assert.equal(s.throws.length,1);assert.equal(s.throws[0].id,'claude');assert.ok(s.cap<s.finish);
    assert.doesNotMatch(JSON.stringify(g),/private/);
  }
  const waiting=story.make(snapshot(raw('queued')));
  assert.equal(waiting.cap,0);assert.equal(waiting.snapshot.started,false);
  assert.equal(snapshot(raw('done',[done('codex'),{agent:'gemini',status:'running'}])).status,'error');
  assert.equal(word('__proto__'),'待核对');
});

test('successful work uses receipt order, not roster order, then home',()=>{
  const g=snapshot(raw('done',[done('codex','~~~html\n<p>hi</p>',2),done('claude','- [ ] read',1)]));
  const s=story.make(g,true);
  assert.equal(s.cap,s.end);assert.ok(s.complete);assert.deepEqual(s.throws.map(x=>x.id),['claude','codex']);
  assert.deepEqual(s.throws.map(x=>x.type),[3,0]);assert.ok(s.throws[0].land<s.throws[1].start);
  for(const p of s.order){
    const st=story.person(s,p,s.end);assert.ok(st.hidden);assert.equal(st.mode,'home');
  }
  assert.ok(s.throws.at(-1).land<s.review&&s.review<s.finish&&s.finish<s.back);
});

test('offline homes are driven by explicit status independent from playback and stale connections',()=>{
  const x=raw('done',[done('gemini')]),d=snapshot(x),s=story.make(d),replay=story.make(d,true);
  const kid=s.residents.find(a=>a.id==='gemini');
  assert.ok(kid.offline);assert.ok(story.person(s,kid,s.work).asleep);assert.ok(story.person(s,kid,s.work).hidden);
  assert.equal(story.person(replay,kid,replay.work).hidden,false);
  assert.equal(s.residents.find(a=>a.id==='deepseek').offline,false);
  assert.equal(snapshot({...x,agents:{},connected:false}).members[0].offline,false);
  assert.equal(snapshot({...x,agents:{gemini:{online:true}}}).members[0].offline,false);
  assert.equal(s.order.length,1);assert.equal(d.leader,null);
});

test('group chat contains only received public member messages',()=>{
  const source={type:'flow',agents,item:{id:'a1',topic:'topic',status:'running',mode:'chat',agents:actors,
    material:'never',nonce:'never',messages:[
      {id:1,author:'user',text:'never'},{id:2,author:'gemini',text:'never',kind:'material'},
      {id:3,author:'stranger',text:'never'},{id:4,author:'claude',text:'hello',time:when(1)}],
    steps:[{agent:'codex',text:'never',status:'done'},{agent:'claude',status:'running',text:'never'}]}};
  const d=snapshot(source);
  assert.equal(d.type,'chat');assert.equal(d.total,null);assert.equal(d.receipts[0].text,'hello');
  assert.equal(d.receipts.length,1);assert.doesNotMatch(JSON.stringify(d),/never/);
  assert.equal(d.members[1].status,'running');assert.equal(d.complete,false);
});

test('automatic mode projects the completed plan, work and final steps only',()=>{
  const d=snapshot({type:'flow',agents,item:{id:'a2',status:'running',agents:actors,lead:'claude',
    steps:[{...done('claude'),kind:'plan',brief:'private',key:'plan'},
       {agent:'codex',kind:'work',status:'sent',text:'private',key:'source'},
       {agent:'gemini',kind:'final',status:'waiting',text:'private',key:'end'}]}});
  assert.equal(d.receipts.length,1);assert.equal(d.receipts[0].stage,'plan');
  assert.equal(d.leader,'claude');assert.equal(d.total,null);
  assert.doesNotMatch(JSON.stringify(d),/private/);
});

test('review stages are scoped to the current task and missing rounds cannot create a finish',()=>{
  const origin=raw('done',[done('claude')]).item;
  const mid={id:'t2',review:{rootId:'t1'},jobs:[{agent:'claude',status:'done'}]};
  const other={id:'t2',review:{rootId:'nonsense'},jobs:[done('claude','private')]};
  const item={id:'t3',review:{rootId:'t1'},jobs:[done('codex','final')]};
  const review={id:'t1',status:'done',steps:[{id:'t2',stage:'review',round:2},{id:'t3',stage:'summary'}]};
  const input={type:'task',origin,item,review,allTasks:[other,mid]};
  const d=snapshot(input);
  assert.ok(d.complete);assert.equal(d.receipts.length,3);assert.equal(d.type,'review');
  assert.equal(d.receipts.find(e=>e.source==='t2').round,2);
  assert.equal(d.key,'home/task/t1');assert.doesNotMatch(JSON.stringify(d),/private/);
  const bad=snapshot({...input,allTasks:[other]});
  assert.ok(!bad.complete&&bad.attention);assert.doesNotMatch(JSON.stringify(bad),/private/);
});

test('multi-session labels stay bound to current or confirmed former seats',()=>{
  const r=multi(3),m=r.item.messages;
  r.item.members[0].previousSessions=['old'];
  m[0].session='old';
  m[1].outputs=[{kind:'image',name:'tile.png',path:'private'}];
  m.push({member:'Gemini A',session:'s2',answer:'private',status:'done'});
  const g=snapshot(r);
  assert.equal(g.receipts.length,3);assert.equal(g.members.length,3);assert.ok(g.complete);
  assert.equal(g.members[0].offline,false);assert.equal(g.receipts[1].type,2);
  assert.equal(g.receipts[1].who,'gemini-2');assert.doesNotMatch(JSON.stringify(g),/private/);
  r.item.uncertain=1;assert.ok(snapshot(r).complete&&snapshot(r).attention);assert.equal(snapshot(r).outstanding,1);
  r.item.uncertain=0;r.item.received++;assert.equal(snapshot(r).complete,false);
  r.item.received--;r.item.planned++;assert.equal(snapshot(r).complete,false);
});

test('an external chair sends invitations without creating a reply or taking the first seat',()=>{
  const r=multi(3);r.item.lead='codex';
  const d=snapshot(r),s=story.make(d,true);
  assert.equal(s.sender,'codex');assert.equal(s.lead,'gemini');
  assert.equal(s.residents.find(a=>a.art==='codex').enrolled,false);
  assert.equal(s.order.length,3);assert.equal(s.throws.length,3);
  assert.equal(new Set(s.order.map(p=>story.person(s,p,0).invited)).size,3);
  assert.ok(s.order.every(p=>story.person(s,p,0).invited>0));
  const regular=story.make(snapshot(raw()));
  assert.equal(story.person(regular,regular.order[0],0).invited,0);
  assert.ok(story.person(regular,regular.order[1],0).invited>0);
});

test('same snapshot skips unrelated repaints without dropping changes or mixing projects',()=>{
  const r=multi(2),g=snapshot(r);assert.ok(sameSnapshot(g,snapshot(structuredClone(r))));
  assert.ok(!sameSnapshot(g,snapshot({...r,project:'p2'})));
  assert.ok(!sameSnapshot(g,snapshot({...r,connected:false})));
  r.item.messages[0].answer='New answer';assert.ok(!sameSnapshot(g,snapshot(r)));
  r.item.messages[0].answer='Reply 0';assert.ok(sameSnapshot(g,snapshot(r)));
  r.item.messages[0].outputs=[{name:'clip.webp',kind:'image'}];
  const n=snapshot(r);assert.ok(!sameSnapshot(g,n));assert.ok(sameSnapshot(n,snapshot(r)));
  r.item.messages[0].outputs[0].name='next.webp';assert.ok(!sameSnapshot(n,snapshot(r)));
  r.adapters[0].online=false;assert.equal(snapshot(r).members[1].offline,true);
});

test('classify image evidence, code, list and ordinary text without evaluating attachments',()=>{
  assert.equal(category([], 'text'),1);assert.equal(category([], '1. read'),3);
  assert.equal(category([], '```js\nalert()'),0);assert.equal(category([{name:'abc.mjs'}],''),0);
  assert.equal(category([], 'text',true),2);
  assert.equal(category([{name:'mail.png',kind:'image'}],'1. A'),2);
});

test('a single grid grows without moving previous plots or roads; each path ends at the plaza',()=>{
  const first=structuredClone(Array.from({length:4},(_,i)=>grid.locate(i)));
  const seen=new Set(),streets=new Set();
  for(let i=0;i<64;i++){
    const p=grid.locate(i);assert.equal(p.yaw,0);assert.ok(p.door[2]>p.pos[2]);
    grid.each(p,(x,z)=>{
      const key=[x,z].join();assert.ok(!seen.has(key)&&!streets.has(key));seen.add(key);
    });
    for(const [j,v] of p.path.entries()){
      const old=p.path[j-1];
      if(old)assert.equal(Math.abs(old[0]-v[0])+Math.abs(old[1]-v[1]),1);
      assert.ok(!seen.has(v.join()));streets.add(v.join());
    }
    const {x,z,w,h}=grid.plaza,[u,v]=p.gate;
    assert.ok(u>=x&&v>=z&&u<x+w&&v<z+h);
  }
  assert.deepEqual(first,Array.from({length:4},(_,i)=>grid.locate(i)));
});

test('one to six conversations share the square and have distinct doors, seats and return times',()=>{
  for(let n=1;n<=6;n++){
    const r=story.make(snapshot(multi(n)),true);
    assert.equal(r.residents.length,3+n);assert.equal(r.trips.size,n);
    assert.equal(new Set(r.residents.map(a=>a.lot.pos.join('/'))).size,n+3);
    assert.equal(new Set(r.order.map(a=>story.person(r,a,r.meet).pos.join('/'))).size,n);
    for(let t=0;t<=r.end;t+=.181){
      for(const a of r.residents){
        const p=story.person(r,a,t);
        assert.ok([...p.pos,p.size,p.yaw,p.speed].every(Number.isFinite));
      }
    }
    for(const p of r.order)assert.ok(story.person(r,p,r.end).hidden);
  }
});

const {Signals}=require('./town/feedback.mjs');
const {Craft}=require('./town/craft.mjs');
const {steps:plan}=require('./sessions-steps.cjs');
function album(n=3){
  const r=multi(n),t=r.item;
  Object.assign(t,{mode:'auto',review:true,lead:'codex'});
  t.messages=plan(t).flat().map((m,i)=>({...m,status:'done',completedAt:when(i),
    session:t.members.find(a=>a.label===m.member).session,answer:'Step '+i}));
  t.received=t.planned=t.messages.length;
  return r;
}
test('the workflow view omits embedded files, search queries and raw assignment JSON',()=>{
  const steps=[
    {...done('codex','{"files":[{"content":"private"}],"query":"private"}'),key:'p',kind:'plan'},
    {...done('claude','public part\n[FILE:gemini] original.txt\nprivate\n[/FILE]'),kind:'work',key:'a',brief:'private'},
    {...done('gemini','[SEARCH] private'),kind:'work',key:'b',needs:['a']}];
  const input={type:'flow',item:{id:'safe',lead:'codex',agents:actors,handoff:true,search:true,status:'running',steps}};
  const d=snapshot(input);assert.doesNotMatch(JSON.stringify(d),/private/);
  const plan=d.receipts[0];
  assert.equal(Signals.brief(d,plan),'Claude · 直接开始\nGemini · 接在 Claude 之后');
  assert.equal(d.receipts[1].text,'public part');assert.equal(d.receipts[2].text,'');
  steps[1].handoffText='';assert.equal(snapshot(input).receipts[1].text,'');
  steps.splice(1);input.item.status='error';input.item.stage='plan';
  assert.equal(snapshot(input).note,'plan');
});
test('resolutions and saved versions stay scoped to a confirmed review without exposing question text',()=>{
  const origin=raw('done',[done('codex')]).item;
  const job={...done('codex','ok',2),runId:'r-current',savedVersions:2};
  const item={id:'t2',review:{rootId:'t1'},jobs:[job]};
  const review={id:'t1',currentId:'t2',status:'done',steps:[{stage:'summary',id:'t2'}],decisions:['private-1','private-2']};
  const input={type:'task',item,origin,review,answered:[0,0,9,-1,'1']};
  const d=snapshot(input);
  assert.equal(d.facts.questions,2);assert.equal(d.facts.openQuestions,1);assert.equal(d.complete,true);
  assert.match(Signals.warning(d),/1 项待你决定/);
  assert.equal(d.receipts[1].versions,2);assert.doesNotMatch(JSON.stringify(d),/private|r-current/);
  input.answered.push(1);assert.equal(Signals.warning(snapshot(input)),'');
  review.currentId='other';assert.equal(snapshot(input).facts.openQuestions,undefined);
});
test('the original three-way review order drives distinct partners, hand positions and merge',()=>{
  const r=album(),d=snapshot(r),s=story.make(d,true);
  assert.equal(s.throws.length,11);
  assert.deepEqual(s.throws.slice(4,7).map(v=>[v.id,v.target]),[
    ['gemini','gemini-2'],['gemini-2','gemini-3'],['gemini-3','gemini']
  ]);
  for(const [i,q] of s.throws.entries()){
    const clock=q.start+.62;
    assert.equal(story.slot(s,clock),q);
    assert.equal(story.person(s,s.order.find(p=>p.id===q.id),clock).notice,q);
    const catches=s.order.filter(p=>story.person(s,p,clock).incoming===q);
    if(q.target){
      assert.equal(catches.length,1);assert.equal(catches[0].id,q.target);
      assert.deepEqual(q.toSeat,s.trips.get(q.target).route.seat);
      assert.deepEqual(q.counts,s.throws[i-1].counts,'direct notes do not create public tray copies');
      for(let j=0;j<51;j++)assert.ok(Craft.directArc(q,j/50,0).every(Number.isFinite));
    }else assert.equal(catches.length,0);
  }
  assert.deepEqual(s.throws.slice(7,10).map(o=>o.target),[undefined,'gemini','gemini']);
  assert.ok(s.throws.at(-1).counts.reduce((a,b)=>a+b,0)===6);
  assert.equal(story.slot(s,s.hold),undefined);
  assert.equal(s.sender,'codex');assert.equal(s.lead,'gemini');
});
test('unknown or self review targets never create fake routes, offline seats remain empty outside replay',()=>{
  const r=album();
  r.item.messages[4].target='unrelated';r.item.messages[5].target='Gemini B';
  const d=snapshot(r);assert.ok(!d.receipts[4].target&&!d.receipts[5].target);
  assert.doesNotMatch(JSON.stringify(d),/unrelated/);
  r.adapters[0].online=false;
  const now=story.make(snapshot(r),false),then=story.make(snapshot(r),true);
  assert.ok(now.throws.every(t=>t.noFlight&&!t.toSeat));
  assert.ok(then.throws[6].toSeat);
  r.item.messages.pop();r.item.received--;r.item.status='running';
  assert.ok(snapshot(r).receipts.every(t=>t.route!=='merge'));
});
test('a speaker, quote and early close project only public chat references',()=>{
  const item={id:'x',status:'running',mode:'chat',lead:'codex',agents:actors,activeAgent:'claude',steps:[],
    messages:[{id:1,kind:'user',author:'user',text:'private'},
     {id:2,kind:'material',author:'user',text:'private'},{id:3,kind:'message',author:'codex',text:'ok',replyTo:1,mention:'gemini'},
     {id:4,kind:'pass',author:'claude',text:'pass',replyTo:2},
     {id:5,kind:'user',author:'user',text:'private',mention:'claude'}]};
  const input={type:'flow',item},d=snapshot(input);
  assert.equal(d.receipts[0].quoted,'user');assert.equal(d.receipts[0].mentioned,'gemini');
  assert.ok(!d.receipts[1].quoted);assert.equal(d.speaker,'claude');
  assert.equal(d.members[1].cue,'speaker');assert.equal(d.members[0].cue,'listen');
  assert.equal(d.facts.interrupted,1);assert.equal(d.facts.mentioned,'claude');
  assert.doesNotMatch(JSON.stringify(d),/private/);
  assert.equal(story.make(d).throws[1].noFlight,true,'passing is not a deliverable');
  item.finishRequested=true;assert.equal(snapshot(input).note,'closing');
  item.endReason='quiet';item.status='done';
  const final=snapshot(input);assert.equal(final.speaker,'');
  assert.match(Signals.summary(final).join(),/未必全票同意/);
});
test('dependency, queue and search reasons are distinguishable without leaking notes or queries',()=>{
  const item={id:'x',lead:'codex',agents:actors,status:'running',steps:[
    {...done('codex'),kind:'plan',key:'p'},
    {agent:'claude',key:'w',status:'running',kind:'work'},
    {agent:'gemini',key:'f',status:'waiting',needs:['w'],kind:'help'}]};
  const input={type:'flow',item},a=snapshot(input);
  assert.equal(a.members[2].waitingFor,'claude');assert.equal(Signals.label(a,a.members[2]),'等 Claude');
  item.searches=[{status:'error',query:'private',agent:'claude'}];
  const b=snapshot(input);assert.equal(b.note,'searchError');assert.equal(b.members[1].cue,'searchError');
  assert.doesNotMatch(JSON.stringify(b),/private/);
  item.searches[0].status='skipped';assert.match(Signals.summary(snapshot(input)).join(),/跳过/);
  Object.assign(item.steps[1],done('claude'));Object.assign(item.steps[2],done('gemini'));
  const final=snapshot(input);assert.equal(final.receipts.find(r=>r.stage==='help').target,'claude');
  for(const [note,cue] of [['等待上一项任务结束','busy'],['等待成员上线','online'],['private','queued']]){
    const v=snapshot(raw('queued',[{agent:'codex',status:'queued',note}]));
    assert.equal(v.members[0].cue,cue);assert.doesNotMatch(JSON.stringify(v),/private/);
  }
});
test('attempts, pending batches, quota, handoff and manual confirmation keep different meanings',()=>{
  const r=album();r.item.messages.splice(4);
  Object.assign(r.item,{status:'running',stage:'waiting_quota',received:4,confirmed:4,calls:5,budget:12,
    retryAt:when(23),missing:[{member:'Gemini B',status:'waiting',stage:'review'}]});
  const d=snapshot(r);assert.equal(d.members[1].cue,'quota');assert.equal(d.facts.retryAt,Date.parse(when(23)));
  assert.equal(d.members[0].cue,'');assert.equal(d.facts.confirmed,4);assert.equal(d.facts.attempts,5);
  assert.equal(d.total,11);assert.equal(d.complete,false);assert.match(Signals.warning(d),/预计重试/);
  Object.assign(r.item,{status:'stopped',stage:'review',recoverable:true,needsHandoff:true,uncertain:1});
  const old=snapshot(r);assert.equal(old.note,'handoff');assert.match(Signals.summary(old).join(),/投递待核对/);
  const task=raw('done',[done('codex'),done('claude')]);task.origin=task.item;
  task.review={id:task.item.id,auto:false,status:'paused',steps:[]};
  assert.equal(snapshot(task).note,'confirm');
  task.review.auto=true;assert.notEqual(snapshot(task).note,'confirm');
});
test('saved copy, original artifact and image tool evidence are independent and scoped to one run',()=>{
  const job={...done('gemini'),runId:'fresh',outputId:'f-1234567890abcdef',toolReceipt:{status:'verified',detail:'private'}};
  const r=raw('done',[job]);Object.assign(r.item,{relayIds:[],toolMode:'image'});
  const file={owner:'gemini',taskId:'t1',runId:'fresh',name:'photo.webp',kind:'image'};
  r.deliveries=['runId','owner','taskId'].map(field=>({...file,[field]:'other',name:'private'}));
  const missing=snapshot(r);assert.equal(missing.receipts[0].saved,true);
  assert.equal(missing.receipts[0].files.length,0);assert.equal(missing.note,'image');
  r.deliveries.push({...file,name:'private/photo.webp',path:'private'});
  const d=snapshot(r);assert.equal(d.facts.files,1);assert.equal(d.receipts[0].type,2);
  assert.equal(d.receipts[0].image,'verified');assert.doesNotMatch(JSON.stringify(d),/private/);
  job.toolReceipt.status='reported';assert.equal(snapshot(r).receipts[0].image,'unverified');
  const text=snapshot(raw('done',[{...done('claude'),outputId:null,note:'正文已保存，未生成共享文件。private'}]));
  assert.equal(text.facts.copies,1);assert.equal(text.note,'copyMissing');assert.equal(text.complete,true);
  assert.doesNotMatch(JSON.stringify(text),/private/);
});
test('a multi-session native image needs a file and a nonempty string receipt, not a draft or tool object',()=>{
  const r=multi(1),m=r.item.messages[0];r.item.nativeImage=true;
  m.outputs=[{name:'photo.png',kind:'image'}];m.tool={status:'verified'};
  assert.equal(snapshot(r).receipts[0].image,'unverified');
  m.tool='private';m.evidence={verified:true,pages:3};
  const d=snapshot(r);assert.equal(d.receipts[0].image,'verified');
  assert.equal(d.receipts[0].coverage,'full');assert.equal(d.receipts[0].pages,3);
  assert.doesNotMatch(JSON.stringify(d),/private/);
  m.status='sent';assert.equal(snapshot(r).receipts.length,0);assert.equal(snapshot(r).members[0].cue,'image');
});
test('page range and attachment count prevent false full-text badges',()=>{
  const job={...done('codex'),requireFull:true,readEvidence:[{source:'workspace',index:1,bytes:128,mode:'pages'}],
    pageReads:[{index:1,size:128,through:30}],toolCounts:{hub_read_page:2,hub_find:1},
    supplements:[{note:'private'}]};
  const r=raw('done',[job]);r.item.relayIds=['private'];
  const partial=snapshot(r);assert.equal(partial.receipts[0].coverage,'unverified');
  job.pageReads[0].through=128;
  const d=snapshot(r);assert.equal(d.receipts[0].coverage,'full');assert.equal(d.receipts[0].tools,3);
  assert.ok(d.receipts[0].supplemented);assert.doesNotMatch(JSON.stringify(d),/private|hub_read_page/);
  r.item.relayIds.push('other');assert.equal(snapshot(r).receipts[0].coverage,'unverified');
  const failed=snapshot(raw('error',[{agent:'codex',status:'error',blockedBeforeDispatch:true,error:'private',text:'private'}]));
  assert.equal(failed.note,'materials');assert.match(Signals.warning(failed),/Codex/);assert.doesNotMatch(JSON.stringify(failed),/private/);
});
test('a handoff cannot become an accepted file on a different run, a pending step or a skipped transfer',()=>{
  const x={key:'w1',lead:'codex',to:'claude',from:'codex',status:'pending',taskId:'t',runId:'r',receiver:'w2',name:'private'};
  const item={id:'f',lead:'codex',agents:actors,status:'running',handoff:true,transfers:[x],steps:[
    {...done('codex'),key:'w1',taskId:'t',runId:'r',kind:'work'},
    {agent:'claude',kind:'receive',key:'w2',status:'running'}]};
  const input={type:'flow',item};
  const pending=snapshot(input);assert.equal(pending.transfers[0].status,'pending');
  assert.equal(pending.members[1].cue,'checking');assert.ok(!pending.receipts[0].target);
  x.status='done';const tooEarly=snapshot(input);assert.equal(tooEarly.note,'fileCheck');assert.ok(!tooEarly.receipts[0].target);
  Object.assign(item.steps[1],done('claude'));
  const d=snapshot(input);assert.equal(d.receipts[0].target,'claude');assert.equal(d.receipts[0].route,'file');
  assert.deepEqual(d.receipts[1].receivedFrom,['codex']);assert.doesNotMatch(JSON.stringify(d),/private/);
  x.status='skipped';const skipped=snapshot(input);assert.equal(skipped.transfers[0].status,'skipped');
  assert.ok(!skipped.receipts[0].target&&!skipped.receipts[1].receivedFrom);
  x.runId='old';assert.deepEqual(snapshot(input).transfers,[]);
  x.runId='r';item.handoff=false;assert.deepEqual(snapshot(input).transfers,[]);
});
test('late and grouped receipts append folder cues without replaying past replies or inflating the inbox',()=>{
  const source={...done('codex'),kind:'plan',key:'p',taskId:'t',runId:'r'};
  const input={type:'flow',item:{id:'x',agents:actors,lead:'codex',status:'running',handoff:true,
    steps:[source,{...done('claude','a',2),kind:'work',key:'a'},{...done('gemini','b',3),kind:'work',key:'b'}],
    transfers:[['claude','a'],['gemini','b'],['gemini','b']].map(([to,receiver],i)=>({
      key:'p',taskId:'t',runId:'r',from:'codex',lead:'codex',to,receiver,name:'private-'+i,status:'pending'}))}};
  const first=story.make(snapshot(input));
  assert.equal(first.throws.length,3);assert.equal(first.timeline.length,3);
  input.item.transfers[1].status=input.item.transfers[2].status='done';
  const next=story.make(snapshot(input));
  assert.equal(next.throws.length,3);assert.equal(next.timeline.length,4);
  assert.deepEqual(next.throws.map(r=>[r.start,r.land]),first.throws.map(r=>[r.start,r.land]));
  const extra=story.slot(next,first.hold+.6);
  assert.equal(extra.target,'gemini');assert.equal(extra.quantity,2);
  assert.equal(extra.route,'file');assert.equal(extra.source,'ap');
  assert.equal(next.hold,first.hold+next.spacing);
  input.item.transfers[0].status='done';input.item.status='done';
  const d=snapshot(input),full=story.make(d,true);
  const active=story.make(d,false,next,next.hold);
  assert.deepEqual(active.timeline.slice(0,4).map(v=>v.key),next.timeline.map(v=>v.key));
  assert.equal(story.slot(active,next.hold+.43).target,'claude');
  assert.equal(d.receipts.length,3);assert.equal(full.timeline.length,5);
  assert.deepEqual(full.timeline.filter(x=>x.source).map(x=>[x.target,x.quantity]),[['claude',1],['gemini',2]]);
  assert.deepEqual(d.receipts[0].recipients,['claude','gemini']);
  assert.equal(full.timeline.at(-1).counts.reduce((n,c)=>n+c,0),3);
  assert.doesNotMatch(JSON.stringify(d),/private/);
  assert.match(Signals.details(d,d.receipts[0]).join(),/Claude、Gemini/);
});
test('group file cues require both posted public message IDs as well as the two completed jobs',()=>{
  const data={type:'flow',item:{id:'x',mode:'chat',lead:'codex',agents:actors,status:'done',handoff:true,
    steps:[{...done('codex','private'),key:'p',taskId:'t',runId:'r',posted:true,messageId:2},
      {...done('claude','private'),key:'w',posted:true,messageId:3}],
    messages:[{id:1,author:'user',kind:'user',text:'private'},
      {id:2,author:'codex',kind:'message',step:'p',text:'sent'},
      {id:3,author:'claude',kind:'message',step:'w',text:'ok'}],
    transfers:[{key:'p',taskId:'t',runId:'r',from:'codex',lead:'codex',to:'claude',receiver:'w',status:'done'}]}};
  const d=snapshot(data),s=story.make(d,true);
  assert.equal(d.receipts.length,2);assert.equal(s.timeline.length,3);
  assert.equal(s.timeline.at(-1).target,'claude');
  assert.doesNotMatch(JSON.stringify(d),/private/);
  data.item.steps[0].messageId=3;assert.equal(snapshot(data).transfers.length,0);
  data.item.steps[0].messageId=2;data.item.steps[1].posted=false;
  assert.equal(snapshot(data).transfers.length,0);
});
test('each supported roster has exactly one front-facing bounded flight per confirmed review, independent of seek order',()=>{
  for(let n=2;n<=6;n++){
    const s=story.make(snapshot(album(n)),true);
    const emitted=s.throws.filter(q=>q.route==='review');
    assert.equal(emitted.length,n);
    for(const q of emitted.toReversed()){
      assert.equal(story.slot(s,q.land-.01).key,q.key);
      assert.equal(story.slot(s,q.start-.19).key,q.key);
      for(const angle of [0,-.83,.61,Math.PI]){
        let last=null;
        for(let i=0;i<=80;i++){
          const v=Craft.directArc(q,i/80,angle);
          assert.ok(v.every(Number.isFinite));
          if(last)assert.ok(Math.hypot(...v.map((x,j)=>x-last[j]))<.29);
          last=v;
        }
      }
    }
  }
});

const {Board}=require('./town/board.mjs');
test('project houses keep their street address across tasks, seat swaps and offline members',()=>{
  const d=multi(2);
  d.district={street:['gemini-2','claude-2','gemini-3','gemini-2','invalid-private','__proto__'],
    seats:['gemini-2','gemini'],busy:['claude-2','codex'],members:['codex','gemini','claude']};
  const q=snapshot(d);
  assert.deepEqual(q.street.map(x=>x.id),[...actors,'deepseek','gemini-2','claude-2','gemini-3']);
  assert.deepEqual(q.members.map(p=>p.id),['gemini-2','gemini']);
  assert.deepEqual(q.street.map(x=>x.state),['busy','available','here','preview','here','busy','available']);
  const next=snapshot({...raw(),district:{...d.district,seats:[],members:['codex','claude']}});
  assert.deepEqual(q.street.map(x=>[x.id,x.address]),next.street.map(x=>[x.id,x.address]));
  assert.equal(next.street[4].state,'outside');
  assert.equal(Board.homeText(next,{address:4,id:'gemini-2'}),'项目外');
  assert.equal(story.make(q).residents.length,7);
  assert.doesNotMatch(JSON.stringify(q),/private|__proto__/);
});
test('independent answers and assigned roles keep separate folders without exposing instructions',()=>{
  const a=raw('done',[done('codex'),done('claude')]);
  assert.equal(snapshot(a).board.kind,'independent');
  a.item.jobs[1].instruction='private brief';
  const r=snapshot(a);
  assert.equal(r.board.kind,'split');assert.ok(r.members.every(p=>p.personal));
  assert.deepEqual(r.board.rows.map(x=>x.assigned),[false,true]);
  assert.equal(story.make(r).throws.length,2);assert.doesNotMatch(JSON.stringify(r),/private/);
  a.item.jobs[1].instruction='another private task';
  assert.ok(sameSnapshot(r,snapshot(a)));
  const parent=snapshot({type:'flow',item:{id:'owner',status:'done',lead:'codex',agents:['codex','claude'],
    steps:a.item.jobs.map((j,i)=>({...j,key:'w'+i,kind:'work'}))}});
  assert.equal(parent.board.individual,false);
});
test('direct workflow children cannot bypass the public transcript or the plan and handoff filters',()=>{
  const a=raw('done',[done('codex','{"steps":[{"brief":"internal only"}]}')]);
  a.item.flowId='a-0123456789abcdef';
  assert.equal(snapshot(a),null);
  const b=raw('done',[done('claude','[FILE:codex] only.txt\ninternal only\n[/FILE]')]);
  b.origin=a.item;
  assert.equal(snapshot(b),null);
  a.item.flowId='malformed';
  assert.equal(snapshot(a),null);
});
test('parallel work uses active members, explicit edges and an idle invitee, never a forecast',()=>{
  const input={type:'flow',item:{id:'flow',lead:'codex',agents:actors,status:'running',steps:[
    {agent:'claude',key:'c',kind:'work',status:'sent'},
    {agent:'gemini',key:'g',kind:'work',status:'running'}]}};
  const {board:b}=snapshot(input);
  assert.equal(b.workingTogether,true);assert.deepEqual(b.standby,['codex']);
  assert.deepEqual(b.parallel,['claude','gemini']);
  input.item.steps.push({agent:'codex',key:'m',kind:'final',needs:['c','missing','g','m','g'],status:'waiting'});
  const p=snapshot(input);
  assert.deepEqual(p.board.rows[2].needs,[1,2]);assert.equal(p.total,null);
  assert.ok(!snapshot({...input,connected:false}).board.workingTogether);
  input.item.steps[0].status='done';
  assert.ok(!snapshot(input).board.workingTogether);
});
test('a replaced seat keeps old contributions but only an exact acknowledged note marks the new attempt',()=>{
  const r=multi(1),t=r.item;
  t.policy='fresh';t.mode='ask';t.members[0].role='private role';
  t.members[0].session=t.messages[0].session='new-private';
  t.members[0].previousSessions=['old-private'];t.notes=['private update'];t.planned=t.received=2;
  r.district={sameRoles:true};
  t.messages.unshift({...t.messages[0],session:'old-private',updates:2});
  Object.assign(t.messages[1],{earlierAttempts:2,updates:1});
  const g=snapshot(r),b=g.board;
  assert.equal(b.changes[0].kind,'sameRoles');
  assert.equal(b.rows[0].former,true);assert.equal(b.rows[0].updates,undefined);
  assert.equal(b.rows[1].takeover,true);assert.equal(b.rows[1].updates,1);
  assert.equal(b.rows[1].retries,2);assert.deepEqual(b.recovered,[2]);
  assert.equal(b.changes.filter(x=>x.kind==='replaced').length,1);
  assert.equal(g.receipts.length,2);assert.doesNotMatch(JSON.stringify(g),/private/);
  t.messages[0].session='unknown';assert.equal(snapshot(r).complete,false);
});
test('a group interruption is assigned to the first posted reply that actually saw it',()=>{
  const input={type:'flow',item:{id:'f',mode:'chat',agents:actors,status:'running',
    messages:[{kind:'user',id:1,author:'user',text:'private'},{kind:'user',id:2,author:'user',text:'private'},
      {kind:'message',id:3,author:'claude',step:'a',text:'read'},
      {kind:'message',id:4,author:'gemini',step:'b',text:'also read'}],
    steps:[{key:'a',agent:'claude',messageId:3,through:1,status:'done',posted:true},
      {key:'b',agent:'gemini',messageId:4,through:2,status:'done',posted:true}]}};
  const q=snapshot(input);
  assert.deepEqual(q.board.changes.filter(x=>x.kind==='inChat'),[{kind:'inChat',who:'gemini',n:2,count:1}]);
  assert.doesNotMatch(JSON.stringify(q),/private/);
  input.item.steps[1].messageId=3;
  assert.ok(!snapshot(input).board.changes.some(x=>x.kind==='inChat'));
});
test('progress weights consecutive bytes and distinguishes all pages reached from full evidence',()=>{
  const j={agent:'codex',status:'running',pageReads:[{index:1,through:19,size:20},{index:2,through:180,size:180}]};
  const a=raw('running',[j]);a.item.relayIds=['private-1','private-2'];
  a.item.imageMode='original';a.item.fileIds=['private-img','private-doc'];a.images=['private-img','no-consent'];
  const r=snapshot(a).board.reads[0];
  assert.equal(r.percent,99);assert.equal(r.images,1);assert.equal(r.verified,false);
  j.pageReads[0].through=20;j.status=a.item.status='done';
  const d=snapshot(a);assert.equal(d.board.reads[0].percent,100);assert.equal(d.board.reads[0].verified,false);
  assert.doesNotMatch(JSON.stringify(d),/private|no-consent/);
  j.effectiveFileIds=[];assert.equal(snapshot(a).board.reads[0].images,0);
  j.requireFull=true;assert.equal(snapshot(a).board.issues[0].kind,'proof');
});
test('a malformed page range never paints a green receipt or a made-up percentage',()=>{
  for(const page of [{index:1,through:-1,size:8},{index:2,through:8,size:8},{index:1,through:9,size:8},
                     {index:1,through:0,size:0},{index:1,through:0,size:Number.MAX_SAFE_INTEGER+1}]){
    const j={...done('codex'),pageReads:[page],evidence:{verified:true,pages:1}};
    const a=raw('done',[j]);a.item.relayIds=['private'];
    const r=snapshot(a),p=r.board.reads[0];
    assert.equal(p.percent,null);assert.equal(p.flagged,true);assert.equal(p.verified,false);
    assert.equal(r.receipts[0].coverage,'unverified');assert.equal(r.board.issues[0].kind,'proof');
  }
});
test('only explicit headings in delivered summaries become links, never diagnoses or votes',()=>{
  assert.deepEqual(Board.topics('前文提到共识\n~~~js\n分歧：示例\n~~~\n**共识**：甲\n## 分歧\n- 待决事项：谁参加？\n共识：乙'),
    [{kind:'agreement',line:4},{kind:'difference',line:5},{kind:'question',line:6}]);
  assert.deepEqual(Board.topics('没有分歧\n一致通过\n被提及的共识：\n我同意\nConsensus building'),[]);
  assert.deepEqual(Board.topics('### Agreements\nDisagreement: A\nOpen questions'),[
    {kind:'agreement',line:0},{kind:'difference',line:1},{kind:'question',line:2}]);
  const r=raw('done',[done('codex','共识：甲')]);assert.equal(snapshot(r).board.summary,undefined);
});
test('decisions, restored versions and progress remain separate, scoped to the current review',()=>{
  const origin=raw('done',[done('claude')]).item;
  const j={...done('codex','## 共识\n正文'),runId:'private',savedVersions:1,
    savedEditions:[{number:3,createdAt:when(9),restored:true,title:'private'}]};
  const input={type:'task',origin,review:{id:origin.id,currentId:'f',status:'done',decisions:['private','private'],
    steps:[{id:'f',stage:'summary'}]},item:{id:'f',review:{rootId:origin.id},jobs:[j]},answered:[1,9]};
  const x=snapshot(input);
  assert.deepEqual(x.board.summary.headings,[{kind:'agreement',line:0}]);
  assert.deepEqual(x.board.decisions,[false,true]);assert.doesNotMatch(JSON.stringify(x),/private/);
  assert.deepEqual(x.board.results[0].editions,[{number:3,at:Date.parse(when(9)),restored:true}]);
  j.savedEditions[0].number=0;assert.deepEqual(snapshot(input).board.results[0].editions,[]);
  delete j.runId;assert.deepEqual(snapshot(input).board.results,[]);
  input.review.currentId='x';const q=snapshot(input);
  assert.equal(q.board.summary,undefined);assert.deepEqual(q.board.decisions,[]);
});

test('only walk geometry survives a response update and the story still lands and returns at the right times',()=>{
 const latest=multi(6),pending=structuredClone(latest);
 pending.item.messages.splice(2);pending.item.status='running';pending.item.received=2;
 const prior=story.make(snapshot(pending)),fresh=story.make(snapshot(latest));
 const next=story.make(snapshot(latest),false,prior,prior.hold);
 assert.equal(next.end,fresh.end);
 assert.deepEqual(next.timeline,fresh.timeline);
 for(const a of next.order){
  const trip=next.trips.get(a.id),old=prior.trips.get(a.id),ref=fresh.trips.get(a.id);
  assert.notEqual(trip,old);assert.equal(trip.route,old.route);
  assert.ok(old.enter>1e6);assert.equal(trip.enter,ref.enter);
  for(const time of [trip.depart,trip.arrive,next.hold,trip.back+.25,trip.enter]){
   const value=story.person(next,a,time),equivalent=story.person(fresh,a,time);
   assert.deepEqual(value.pos,equivalent.pos);assert.equal(value.mode,equivalent.mode)
  }
 }
 const rewind=story.make(snapshot(pending),false,next,next.hold);
 assert.equal(rewind.trips.get('gemini-6').lastLand,undefined);
 assert.ok(next.trips.get('gemini-6').lastLand>0)
});
test('new project, shifted lots, new chair and a new roster all recalculate walk geometry',()=>{
 const input=multi(4),a=snapshot(input),first=story.make(a);
 const route=first.trips.get('gemini').route;
 const changed=[{...a,key:'new project'},{...a,chair:'codex'},{...a,leader:'gemini-2'},snapshot(multi(6))];
 const moved=structuredClone(a);[moved.street[4],moved.street[5]]=[moved.street[5],moved.street[4]];changed.push(moved);
 for(const x of changed){
  const next=story.make(x,false,first,first.hold);
  assert.notEqual(next.trips.get('gemini').route,route)
 }
});
