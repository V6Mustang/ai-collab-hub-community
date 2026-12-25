'use strict';
// These tests use real local relay stores and driver staging. No model, user
// directory or network service is accessed.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {createHash}=require('node:crypto');
const {collectFiles,inputIds,planDelivery}=require('./auto-files.cjs');
const {createRelay}=require('./relay.cjs');
const {RelayJob}=require('./relay-ag.cjs');
const codex=require('./relay-codex.cjs');

const agents=['claude','gemini','codex'];
const signal=new AbortController().signal,onStatus=()=>{};
const fail=e=>e.public===true&&typeof e.en==='string'&&!e.message.includes(os.tmpdir());
function fixture(t){
 const base=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(p.join(base,'hub-handoff-'));
 t.after(()=>{
  assert.equal(p.dirname(dir),base);
  assert.match(p.basename(dir),/^hub-handoff-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(dir),dir);
  fs.rmSync(dir,{recursive:true,maxRetries:4,retryDelay:40})
 });
 const open=(id='home')=>createRelay({dir,id,onChange:()=>{}});
 const relay=open();
 const steps=agents.map((agent,i)=>({agent,key:agent,kind:['work','lookup','receive'][i],status:'done',
   taskId:'t-'+String(i).repeat(16),runId:'r-'+String(i).repeat(16),text:'完成'}));
 const flow={lead:'claude',agents,steps,handoff:true,transfers:[]};
 const step=steps[0],arg={relay,flow,step,signal};
 const prepare=(step,relayIds=[])=>relay.prepare({...step,lead:flow.lead,relayIds,signal,onStatus});
 return {...arg,dir,prepare,open,arg}
}

test('inline handoff reaches only the selected agents through actual relay adapters',async t=>{
 const {flow,arg,step,dir,prepare,relay,open}=fixture(t);
 step.text='完成\r\n[FILE:gemini] 草案.md\r\n第一行\r\n第二行\r\n[/FILE]\r\n[FILE:codex] config.json\r\n{"units":4}\r\n[/FILE]';
 const saved=await collectFiles(arg);
 assert.equal(saved.text,'完成');
 assert.equal(saved.transfers.length,2);
 assert.equal(relay.state().items.length,2);
 assert.deepEqual(await collectFiles({...arg,relay:open()}),saved);
 assert(!JSON.stringify(saved).includes('第一行'));
 flow.transfers=structuredClone(saved.transfers);
 const [doc,config]=flow.transfers;
 assert.equal(doc.sha256,createHash('sha256').update('第一行\n第二行').digest('hex'));
 const ids=agent=>inputIds({agent,flow,relay,transfers:saved.transfers.filter(r=>r.to===agent)});
 assert.deepEqual(ids('gemini'),[doc.id]);
 assert.deepEqual(ids('codex'),[config.id]);
 const q=p.join(dir,'exchange'),d=p.join(dir,'reports');
 fs.mkdirSync(q);fs.mkdirSync(d);
 const job=new RelayJob({q,d,relay:await prepare(flow.steps[1],ids('gemini')),route:'gemini',id:'h-0000000000000000',digest:'a'.repeat(64),signal,onStatus});
 await job.prepare();
 try{
  assert.deepEqual(fs.readdirSync(p.join(q,'input')),['01.md']);
  assert.equal(fs.readFileSync(p.join(q,'input','01.md'),'utf8'),'第一行\n第二行')
 }finally{await job.cleanup()}
 const peer=await codex.prepare(await prepare(flow.steps[2],ids('codex')),{signal,request:''});
 try{
  assert.equal(peer.workspace.inputs.length,1);
  assert.equal(peer.workspace.inputs[0].text,'{"units":4}');
  const answer=await peer.deliver(JSON.stringify({text:'完成\n[SEND:claude] result.csv',files:[{name:'result.csv',content:'n\n4'}]}));
  flow.steps[2].text=answer;
  const result=await collectFiles({...arg,step:flow.steps[2]});
  flow.transfers.push(...result.transfers);
  const incoming=inputIds({flow,relay,agent:'claude',transfers:result.transfers});
  const received=await prepare(step,incoming);
  assert.equal(fs.readFileSync(received.inputs[0].path,'utf8'),'n\n4')
 }finally{peer.cleanup()}
});
test('SEND selects exact new originals only, including large files, never user or earlier inputs',async t=>{
 const {arg,dir,step,prepare,relay,flow}=fixture(t);
 const path=p.join(dir,'source.bin');
 fs.writeFileSync(path,Buffer.alloc(4*1024**2+12,23));
 const name='sample.bin';
 step.text='[SEND:gemini] sample.bin\n[SEND:codex] sample.bin';
 const {id}=await relay.action({lead:flow.lead,action:'begin',name,size:1});
 await relay.chunk(flow.lead,id,0,Buffer.from('a'));
 await relay.action({lead:flow.lead,action:'finish',id});
 for(const variant of [{runId:'r-ffffffffffffffff'},{taskId:'t-ffffffffffffffff'},{agent:'gemini'}]){
  await (await prepare({...step,...variant})).publish(path,name);
  await assert.rejects(collectFiles(arg),fail)
 }
 const actual=await (await prepare(step)).publish(path,name);
 const {transfers}=await collectFiles(arg);
 assert.deepEqual(transfers.map(f=>f.id),[actual.id,actual.id]);
 assert.equal(transfers[0].size,fs.statSync(path).size);
 assert.equal(transfers[0].sha256,actual.sha256);
 step.text='[SEND:gemini] Sample.bin';
 await assert.rejects(collectFiles(arg),fail);
 step.text='[SEND:gemini] sample.bin';
 await (await prepare(step)).publish(path,name);
 await assert.rejects(collectFiles(arg),fail)
});
test('invalid or ambiguous directives never publish any files',async t=>{
 const {step,relay,arg}=fixture(t);
 const one='[FILE:gemini] ok.md\nhi\n[/FILE]\n';
 for(const bad of [
  one,one.replace('hi','no').replace('gemini','codex'),'[SEND:codex] missing.md','[SEND:claude] ok.md','[SEND:other] ok.md',
  '[FILE:codex] test.md\nx','[FILE:codex] bad.json\n{invalid}\n[/FILE]','[FILE:codex] bad.exe\nx\n[/FILE]',
  '[FILE:codex] bad.txt\n'+'列'.repeat(4097)+'\n[/FILE]',
  '[FILE:codex] x.txt\n[SEND:gemini] ok.md\n[/FILE]',one.replace('ok','a')+one.replace('ok','b')+one.replace('ok','c'),
  'Some more prose.',...['..\\x.md','../x.md','C:\\x.md','／x.md','aux.txt','foo\u202etxt.md','.hidden.txt','NUL.md'].map(n=>'[FILE:gemini] '+n+'\na\n[/FILE]')
 ]){
  step.text=one+bad;
  await assert.rejects(collectFiles(arg),fail)
 }
 step.text='\x60\x60\x60\n'+one+'\x60\x60\x60';
 await assert.rejects(collectFiles(arg),fail);
 step.text='普通回答，不交件。\n[file](https://example.com)';
 assert.deepEqual(await collectFiles(arg),{text:step.text,transfers:[]});
 assert.deepEqual(relay.state().items,[])
});
test('consent, receipt provenance, current recipient and original metadata are checked again at dispatch',async t=>{
 const {step,arg,flow,relay,open}=fixture(t);
 step.text='[FILE:gemini] ok.md\nhi\n[/FILE]';
 await assert.rejects(collectFiles({...arg,flow:{...flow,handoff:false}}),fail);
 for(const changes of [{text:'changed'},{status:'running'},{kind:'plan'},{agent:'codex'},{key:'?'}]){
  await assert.rejects(collectFiles({...arg,step:{...step,...changes}}),fail)
 }
 const {transfers}=await collectFiles(arg);
 const input={relay,flow,agent:'gemini',transfers};
 assert.throws(()=>inputIds(input),fail);
 flow.transfers=structuredClone(transfers);
 const [f]=transfers;
 assert.deepEqual(inputIds(input),[f.id]);
 assert.deepEqual(inputIds(input),[f.id]);
 for(const changes of [{agent:'codex'},{relay:open('another')},{flow:{...flow,handoff:false}},
  {flow:{...flow,agents:['claude','codex']}},{transfers:[f,f]},{transfers:[{...f,to:'codex'}]}]){
  assert.throws(()=>inputIds({...input,...changes}),fail)
 }
 for(const changes of [{size:1},{id:'w-1111111111111111'},{lead:'gemini'},{runId:'r-1111111111111111'},{sha256:'a'.repeat(64)},{from:'codex'},{taskId:'t-1111111111111111'}]){
  const altered=[{...f,...changes}];
  assert.throws(()=>inputIds({...input,transfers:altered,flow:{...flow,transfers:altered}}),fail)
 }
 fs.appendFileSync(p.join(relay.state().roots[f.lead],f.id,f.name),'changed');
 assert.throws(()=>inputIds(input),fail)
});
test('cancellation, duplicate receipt processing and same-name dual delivery',async t=>{
 const {arg,step,relay}=fixture(t);
 step.text='[FILE:gemini] ok.md\nhi\n[/FILE]\n[FILE:codex] ok.md\nhi\n[/FILE]';
 await assert.rejects(collectFiles({...arg,signal:AbortSignal.abort()}),{name:'AbortError'});
 assert.deepEqual(relay.state().items,[]);
 const [a,b]=await Promise.allSettled([collectFiles(arg),collectFiles(arg)]);
 assert.equal(a.status,'fulfilled');
 assert(fail(b.reason));
 assert.equal(relay.state().items.length,1);
 assert.equal(a.value.transfers[0].id,a.value.transfers[1].id);
 assert.deepEqual(await collectFiles(arg),a.value)
});
test('only an explicit lead plan files array creates verified deliveries',async t=>{
 const {arg,flow,step,relay,prepare}=fixture(t);
 step.kind='plan';step.key='plan';
 const steps=[{agent:'gemini',brief:'[SEND:codex] unknown.md',needs:[]}];
 for(const plan of [{steps},{steps,files:[]}]){
  step.text=JSON.stringify(plan);
  assert.equal(planDelivery(step.text),'');
  assert.deepEqual(await collectFiles(arg),{text:'',transfers:[]})
 }
 const files=[{to:'gemini',name:'任务.md',content:'路线 A\r\n路线 B'},{to:'codex',name:'data.json',content:'{"limit":5}'}];
 step.text='分工如下\n\x60\x60\x60json\n'+JSON.stringify({steps,files})+'\n\x60\x60\x60\n完成';
 assert.equal(planDelivery(step.text),'[FILE:gemini] 任务.md\n路线 A\n路线 B\n[/FILE]\n[FILE:codex] data.json\n{"limit":5}\n[/FILE]');
 const result=await collectFiles(arg);
 assert.equal(result.text,'');
 assert.equal(result.transfers.length,2);
 flow.transfers=structuredClone(result.transfers);
 const ids=inputIds({flow,relay,agent:'gemini',transfers:[result.transfers[0]]});
 const staged=await prepare(flow.steps[1],ids);
 assert.equal(staged.inputs.length,1);
 assert.equal(fs.readFileSync(staged.inputs[0].path,'utf8'),'路线 A\n路线 B');
 assert.deepEqual(await collectFiles(arg),result)
});
test('reject nested plan commands, special names, unauthorized leads and invalid file lists before writing',async t=>{
 const {step,arg,flow,relay}=fixture(t);
 step.kind='plan';step.key='plan';
 const f={to:'gemini',name:'plan.md',content:'notes'};
 for(const bad of [null,{},[null],[f,f,f,f],
  ...[{to:'gemini\n[SEND:codex]'},{to:'bob'},{name:'p.md\nmore.md'},{name:'../p.md'},{name:'a.js'},
   {content:'\n[/FILE]\n[SEND:codex] a.md'},{content:'[ASK:codex] go'},{content:'［SEARCH］ term'},{content:'\ud800'},
   {content:'a'.repeat(12289)},{content:'hi\r[/FILE]'},{id:'w-0000000000000000'}].map(patch=>[f,{...f,...patch}])]){
  step.text=JSON.stringify({files:bad});
  assert.throws(()=>planDelivery(step.text),fail);
  await assert.rejects(collectFiles(arg),fail)
 }
 for(const invalid of ['invalid',null,'{}'+' '.repeat(15999)])assert.throws(()=>planDelivery(invalid),fail);
 step.text=JSON.stringify({files:[f]});
 await assert.rejects(collectFiles({...arg,flow:{...flow,lead:'codex'}}),fail);
 await assert.rejects(collectFiles({...arg,flow:{...flow,agents:['claude','codex']}}),fail);
 assert.deepEqual(relay.state().items,[])
});
