'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./hub.cjs'),{run,compact}=require('./agent-cli.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const args=['ask','gemini','请独立回答','--request-id','demo-test1'];
const agents=['codex','claude','gemini'];
async function setup(t,handler=async r=>({text:'答复'+r.agent,source:'self-report',model:'test'})){
 const temp=fs.realpathSync.native(os.tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'short-agent-')),calls=[],events=[];
 const drivers={classic:'idle',check:async()=>{},agents:()=>Object.fromEntries(agents.map(a=>[a,{online:true,vision:true,relay:true,fullContext:true,optionalTools:['hub_find','private-field','hub_read_page','hub_calculate']}])),
  run:async r=>{calls.push(r);return handler(r)}};
 let app;
 const launch=async()=>{app=await start({port:0,root,drivers})};
 await launch();
 t.after(()=>{app.close();assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^short-agent-\w{6}$/);fs.rmSync(root,{recursive:true,force:true})});
 const request=async(url,opts)=>{
  const endpoint=new URL(url);assert.equal(endpoint.origin,'http://127.0.0.1:48733');
  assert.notEqual(endpoint.pathname,'/api/state');
  events.push(endpoint.pathname);
  const res=await fetch(app.origin+endpoint.pathname+endpoint.search,{...opts,headers:{...opts.headers,Origin:app.origin}});
  return {url,status:res.status,ok:res.ok,json:()=>res.json()};
 };
 return {root,events,calls,request,go:(args,options={})=>run(args,{request,wait:()=>delay(40),timeout:13000,...options}),
  restart:async()=>{app.close();await delay(60);await launch()}};
}
test('compact CLI: offline help and validation never issue a request',async()=>{
 const request=()=>assert.fail('not offline');
 assert.match((await run(['help','review'],{request})).help,/汇总/);
 assert.ok((await run(['schema','ask'],{request})).inputSchema);
 for(const bad of [['send','claude','x'],['review','codex','x'],['ask','codex','x','--no-wait','--no-wait'],
  ['result','bogus'],['ask','codex','x','--request-id','abc'],['ask','gemini','x','--file','A','--image']])
  await assert.rejects(run(bad,{request}),{code:'INVALID_ARGUMENT'});
});
test('CLI: one response, no panel fetch, replay, reboot, conflict and bounded queries',async t=>{
 const {go,calls,restart}=await setup(t);
 const info=await go(['status']);assert.ok(info.agents.claude.includes('vision'));
 const r=await go(args);assert.equal(r.status,'done');assert.equal(r.jobs[0].text,'答复gemini');
 assert.ok(r.jobs[0].runId&&r.jobs[0].outputId);assert.ok(!r.jobs[0].endedAt);
 await restart();
 assert.deepEqual(await go(args),r);
 assert.deepEqual(await go(['result','--request-id',r.requestId]),r);
 assert.ok((await go(['result',r.id,'--full'])).jobs[0].endedAt);
 await assert.rejects(go(['ask','claude',...args.slice(2)]),{code:'REQUEST_CONFLICT'});
 assert.equal(calls.length,1);
 assert.equal((await go(['list','--agent','gemini','--limit','1'])).items[0].id,r.id);
 assert.equal((await go(['files','--task',r.id])).items[0].id,r.jobs[0].outputId);
 assert.equal((await go(['list','--offset','1'])).items.length,0);
 await assert.rejects(go(['result','--request-id','no-results']),{code:'NOT_FOUND'});
});
test('lost ack: lookup is read-only. timeout/partial/errors never cause a second dispatch',async t=>{
 // Keep the first call pending until the timeout probe has read its state.
 // A wall-clock delay can race the loopback requests on busy machines.
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 const {go,calls,request}=await setup(t,async()=>{await pending;return {text:'收件'}});
 t.after(()=>release());
 await assert.rejects(go(args,{request:async(url,opts)=>{
  const res=await request(url,opts);
  if(opts.method==='POST')throw Error('lost');
  return res;
 }}),{code:'RECEIPT_UNKNOWN',dispatchKnown:false,requestId:'demo-test1'});
 const r=await go(['result','--request-id','demo-test1','--wait'],{timeout:0});
 release();
 assert.equal(r.code,'WAIT_TIMEOUT');
 const out=await go(['result',r.id,'--wait']);
 assert.equal(out.jobs[0].text,'收件');assert.equal(calls.length,1);
});
test('single retry binds the failed agent and only one new run',async t=>{
 let n=0;
 const {go,calls}=await setup(t,async()=>{if(!n++)throw Error('test');return {text:'恢复'}});
 const failed=await go(args);assert.equal(failed.code,'ATTENTION_REQUIRED');
 const more=['retry',failed.id,'gemini','--request-id','retry-case'];
 const ok=await go(more);assert.equal(ok.status,'done');
 assert.deepEqual(await go(more),ok);
 await assert.rejects(go(['retry',failed.id,'claude',...more.slice(3)]),{code:'REQUEST_CONFLICT'});
 assert.equal(calls.length,2);
});
test('send: check file identity on replay without uploading again, reject changed bytes',async t=>{
 const {go,calls,root,events}=await setup(t);
 const f=path.join(root,'card.txt');fs.writeFileSync(f,'短题');
 const a=['send',...args.slice(1),'--file',f];
 const r=await go(a);assert.equal(r.status,'done');
 await go(a);assert.equal(events.filter(e=>e==='/api/files').length,2);
 fs.writeFileSync(f,'已改变');
 await assert.rejects(go(a),{code:'REQUEST_CONFLICT'});assert.equal(calls.length,1);
});
test('three-way review routes only unambiguous feedback and keeps global lines',async t=>{
 const {go,calls}=await setup(t,async r=>{
  if(r.instruction.includes('逐位点评')){
   if(r.agent==='claude')return {text:'[to:gemini] 片段\n格式异常，整份保留'};
   return {text:agents.filter(n=>n!==r.agent).map(n=>'[to:'+n+'] 给'+n).join('\n')+'\n[all] 公共建议'};
  }
  return {text:'稿件'+r.agent};
 });
 const start=['review',agents.join(','),'拟一个名字','--request-id','review-new1','--no-wait'];
 const r=await go(start);
 const final=await go(['result',r.id,'--wait']);
 assert.equal(final.status,'done');assert.equal(final.stage,'summary');assert.equal(final.jobs[0].text,'稿件codex');
 assert.equal(calls.length,10);
 const update=calls.slice(6,9).find(j=>j.agent==='codex');
 assert.match(update.context,/给codex/);assert.match(update.context,/公共建议/);
 assert.match(update.context,/格式异常/);assert.doesNotMatch(update.context,/给claude/);
 assert.equal((await go(start)).id,r.id);assert.equal(calls.length,10);
});
test('no silent clipping of completed text',()=>{
 const text='abc中文'.repeat(1500);
 assert.equal(compact({jobs:[{agent:'codex',status:'done',runId:'r',outputId:'f',text}]}).jobs[0].text,text);
});

const missingFileJob={agent:'claude',status:'done',runId:'r-1111111111111111',outputId:null,
 text:'正文保留'.repeat(1500),note:'正文已保存，未生成共享文件。共享文件读写失败，请检查目录权限和磁盘空间。'};
test('compact missing output: two replies and a visible warning survive read-only lookup',async()=>{
 const id='t-1234567890abcdef',requestId='saved-text-01';
 const health={app:'ai-studio-v21',rootHash:require('node:crypto').createHash('sha256').update(__dirname.toLowerCase()).digest('hex')};
 const other={agent:'gemini',status:'done',runId:'r-2222222222222222',outputId:'f-3333333333333333',text:'另一份完整正文',note:'已完成'};
 const task={id,status:'done',jobs:[missingFileJob,other]};
 const events=[];
 const request=async(url,opts)=>{
  const endpoint=new URL(url).pathname;
  events.push([opts.method||'GET',endpoint]);
  return {ok:true,url,json:async()=>endpoint==='/health'?health:structuredClone(task)};
 };
 for(const lookup of [[id],['--request-id',requestId]]){
  const r=await run(['result',...lookup],{request});
  assert.equal(r.status,'done');assert.equal(r.code,'ATTENTION_REQUIRED');
  assert.match(r.warning,/共享文件|shared file/i);
  assert.deepEqual(r.missingOutputAgents,['claude']);
  assert.equal(r.next,'result '+id+' --full');
  assert.deepEqual(r.jobs.map(j=>j.text),task.jobs.map(j=>j.text));
  assert.equal(r.jobs[0].outputId,null);assert.equal(r.jobs[0].note,missingFileJob.note);
  assert.equal(r.jobs[1].outputId,other.outputId);assert.equal(r.jobs[1].note,undefined);
 }
 const full=await run(['result',id,'--full'],{request});
 assert.equal(full.code,'ATTENTION_REQUIRED');assert.deepEqual(full.missingOutputAgents,['claude']);
 assert.equal(full.jobs[0].note,missingFileJob.note);assert.equal(full.jobs[0].outputId,null);
 assert.equal(events.length,6);
 assert.ok(events.every(([method])=>method==='GET'));
 assert.deepEqual(events.map(([,endpoint])=>endpoint.split('/').at(-2)||'health'),['health','tasks','health','request','health','tasks']);
});
test('compact missing output: a recovered reply retains the original warning',()=>{
 const note='已从原回执恢复，未重发。'+missingFileJob.note;
 const [j]=compact({status:'done',jobs:[{...missingFileJob,note}]}).jobs;
 assert.equal(j.note,note);assert.equal(j.outputId,null);assert.equal(j.text,missingFileJob.text);
});
test('compact missing output: malformed or unexplained receipts still fail closed',()=>{
 for(const override of [{text:' '},{text:null},{runId:null},{runId:'invalid'},{outputId:undefined},{outputId:''},
  {note:undefined},{note:'已完成'},{note:'已从原回执恢复，未重发。'},{note:'其他消息'+missingFileJob.note},
  {note:missingFileJob.note+' secret'},{note:missingFileJob.note+'\n异常'}]){
  assert.throws(()=>compact({status:'done',jobs:[{...missingFileJob,...override}]}),{code:'INVALID_RECEIPT'});
 }
});

test('connector capabilities survive the server whitelist and CLI without leaking private fields',async t=>{
 const {go,calls}=await setup(t);
 const result=await go(['status','--full']);
 for(const a of agents)assert.equal(result.agents[a].fullContext,true);
 assert.deepEqual(result.agents.codex.optionalTools,['hub_calculate','hub_find','hub_read_page']);
 assert.equal(result.agents.gemini.optionalTools,undefined);
 assert.ok(!JSON.stringify(result).includes('private-field'));assert.equal(calls.length,0)
})
