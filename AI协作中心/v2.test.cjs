'use strict';
// All requests use an in-memory handler, including health and uploads.
// The fake routes below exercise the default project, regardless of the invoking shell.
delete process.env.AI_HUB_PROJECT;
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Readable}=require('node:stream'), {createHash}=require('node:crypto');
const {run,parse}=require('./v2.cjs');
const origin='http://127.0.0.1:48733',id='t-0123456789abcdef',fid='f-0123456789abcdef',rid='r-0123456789abcdef';
const hash=s=>createHash('sha256').update(s).digest('hex');
const health={app:'ai-studio-v21',rootHash:hash(__dirname.toLowerCase()),active:true};
const key='c'.repeat(64);
const row=(status='queued')=>({id,status,archived:false,title:'评审',fileIds:[fid],topic:'hidden-topic',
  jobs:[{agent:'gemini',status,runId:rid,note:'进度',error:'',text:'结果',outputId:fid,instruction:'隐藏的分工'}]});
const agents={codex:{online:true,reason:'可用'},gemini:{online:true,reason:'在线'},claude:{online:false,reason:'等待'}};
const state={key,classic:'idle',agents,files:[{id:fid,name:'记录.md',privatePath:'private'}],tasks:[row()]};
const task={agents:['gemini'],topic:'帮我评审',instructions:{gemini:'找问题'},fileIds:[fid]};
function fake(routes={},leadHint=''){
  const lines=[],calls=[],handlers={'/health':health,'/api/state':state,['/api/tasks/'+id]:row(),...routes};
  async function request(url,opts){
    const endpoint=url.slice(origin.length);calls.push({url,endpoint,...opts});
    const handler=handlers[endpoint];
    if(!handler)throw Error('unexpected path');
    const value=typeof handler==='function'?await handler(opts):handler;
    if(value.mockError)return {ok:false,status:value.mockError,json:async()=>value};
    return {ok:true,status:200,url,json:async()=>value};
  }
  const call=(args,data=task)=>run(args,{input:Readable.from([typeof data==='string'?data:JSON.stringify(data)]),
    log:s=>lines.push(s),wait:async()=>{},request,leadHint});
  return {call,lines,calls,posts:()=>calls.filter(r=>r.method==='POST')};
}
test('connection preflight reads capabilities only, never project state',async()=>{
 const f=fake({'/api/onboarding':agents});
 const res=await f.call(['connection']);
 assert.equal(res.agents.claude.online,false);
 assert.equal(res.agents.codex.online,true);
 assert.deepEqual(f.calls.map(c=>c.endpoint),['/health','/api/onboarding']);
 assert.ok(f.calls.every(c=>c.method==='GET'));
 assert.doesNotMatch(f.lines.join(''),/reason|等待|记录|隐藏|结果|private|key/);
});
test('status and lists do not leak API key, unrelated conversations or internal fields',async()=>{
  const f=fake();
  const status=await f.call(['status']);
  assert.equal(status.agents.claude.online,false);
  assert(!/评审|结果|记录/.test(f.lines[0]));
  assert.equal((await f.call(['list']))[0].title,'评审');
  assert.equal((await f.call(['files']))[0].name,'记录.md');
  assert.doesNotMatch(f.lines.join(''),new RegExp(key+'|private|hidden-topic|隐藏的分工|结果'));
  for(const c of f.calls){
    assert.equal(c.method,'GET');assert.equal(c.redirect,'error');
    assert.equal(c.headers.Origin,origin);assert.equal(c.headers['X-AI-Hub-Panel'],'2');
    assert(!c.headers['X-AI-Hub-Token']);assert.equal(new URL(c.url).origin,origin);
  }
});
test('checks app and directory before task access, never posts when key is absent',async()=>{
  for(const bad of [{...health,app:'ai-collab-v1'},{...health,rootHash:'elsewhere'}]){
    const f=fake({'/health':bad});
    await assert.rejects(f.call(['create']),/已停止/);assert.equal(f.calls.length,1);assert.equal(f.posts().length,0);
  }
  const f=fake({'/api/state':{...state,key:null}});
  await assert.rejects(f.call(['pause',id]),/授权无效/);assert.equal(f.posts().length,0);
});
test('create posts exactly once from UTF-8 stdin with a generated nonce, returns a scoped receipt',async()=>{
  const f=fake({'/api/tasks':row()});
  const receipt=await f.call(['create'],'\uFEFF'+JSON.stringify(task)+'\n');
  assert.equal(receipt.id,id);assert.equal(receipt.url,origin+'/#'+id);
  assert.equal(f.posts().length,1);
  const post=f.posts()[0],payload=JSON.parse(post.body);
  assert.equal(post.endpoint,'/api/tasks');
  assert.equal(post.headers['X-AI-Hub-Token'],key);assert.equal(post.headers['X-AI-Hub-Panel'],'2');
  assert.equal(post.headers['Content-Type'],'application/json');
  assert.match(payload.nonce,/^[0-9a-f-]{36}$/);
  delete payload.nonce;assert.deepEqual(payload,task);
  assert.doesNotMatch(f.lines.join(''),/隐藏的分工|结果|hidden-topic/);
});
test('invalid arguments and bad JSON never dispatch',async()=>{
  const f=fake();
  for(const args of [['stop'],['pause','../x'],['retry',id],['retry',id,'unknown'],['create','topic'],['delete',id]])
    assert.throws(()=>parse(args));
  for(const data of ['{invalid',{}, {...task,nonce:'chosen'}, {...task,agents:['gemini','gemini']},
    {...task,topic:' '.repeat(4)}, {...task,topic:'字'.repeat(1201)}, {...task,fileIds:['../a']},
    {...task,instructions:{claude:'无关分工'}},{...task,agents:['__proto__']}]){
    await assert.rejects(f.call(['create'],data));
  }
  assert.equal(f.calls.length,0);
});
test('create honors the initiating agent, requested persona and relay opt-in including an empty list',async()=>{
  const relayIds=Array.from({length:5},(_,i)=>'w-'+String(i).padStart(16,'0'));
  for(const [hint,extra,expected] of [
    ['claude',{},'claude'],
    ['claude',{lead:'gemini',persona:false},'gemini'],
    ['invalid',{lead:'codex',persona:true,relayIds},'codex'],
    ['',{relayIds:[]},'codex']
  ]){
    const answer={...row(),...extra,lead:expected,persona:extra.persona??false};
    const f=fake({'/api/tasks':answer},hint);
    const saved=await f.call(['create'],{...task,...extra});
    const msg=JSON.parse(f.posts()[0].body);
    assert.equal(msg.lead,expected);
    assert.equal(msg.persona,extra.persona);
    assert.equal(saved.lead,expected);
    assert.deepEqual(msg.relayIds,extra.relayIds);
    assert.deepEqual(saved.relayIds,extra.relayIds);
  }
});
test('invalid lead, persona, relay references and mixed oversize lists never reach the hub',async()=>{
  const wid='w-0123456789abcdef',f=fake();
  for(const invalid of [
    {lead:'me'},{lead:null},{lead:[]},{persona:'true'},{persona:1},{persona:null},
    {relayIds:null},{relayIds:{}},{relayIds:[wid,wid]},{relayIds:[fid]},{relayIds:[wid+'/file.md']},
    {relayIds:Array.from({length:6},(_,i)=>'w-'+String(i).padStart(16,'0'))}
  ])await assert.rejects(f.call(['create'],{...task,...invalid}));
  assert.equal(f.calls.length,0);
  const wrong=fake({},'not-an-agent');
  await assert.rejects(wrong.call(['create']),/Agent/);
  assert.equal(wrong.calls.length,0);
  const old=fake({'/api/tasks':row()});
  await assert.rejects(old.call(['create'],{...task,relayIds:[]}),/未自动重发/);
  assert.equal(old.posts().length,1);
});
test('status, list and show expose relay capability and scope without local workspace paths',async()=>{
  const saved={...row(),lead:'gemini',persona:true,relayIds:['w-0123456789abcdef']};
  const s={...state,agents:{...agents,claude:{...agents.claude,relay:true}},tasks:[saved],relay:{roots:{codex:'sensitive-root'}}};
  const f=fake({'/api/state':s,['/api/tasks/'+id]:saved});
  const report=(await f.call(['status'])).agents;
  assert.equal(report.claude.relay,true);assert.equal(report.codex.relay,false);
  for(const item of [(await f.call(['list']))[0],await f.call(['show',id])]){
    assert.equal(item.lead,'gemini');assert.equal(item.persona,true);
    assert.deepEqual(item.relayIds,saved.relayIds);
  }
  assert.doesNotMatch(f.lines.join(''),/sensitive-root/);
  const old=await fake().call(['show',id]);
  assert.equal(old.lead,'codex');assert.equal(old.persona,false);assert(!Object.hasOwn(old,'relayIds'));
});
test('lost or invalid acknowledgements never trigger a retry and do not print raw server errors',async()=>{
  for(const handler of [()=>{throw Error('C:\\Private\\token '+key)}, {mockError:500,error:key},
    {mockError:400,error:key},{...row(),id:'wrong'}]){
    const f=fake({'/api/tasks':handler});
    await assert.rejects(f.call(['create']),e=>!e.message.includes(key) && !e.message.includes('Private') && e.message.includes('未自动重发'));
    assert.equal(f.posts().length,1);assert.equal(f.lines.length,0);
  }
});
test('show and watch read only one task, suppress repeated progress and finish on pause or completion',async()=>{
  const endpoint='/api/tasks/'+id;
  const visible=await fake({[endpoint]:row('done')}).call(['show',id]);
  assert.equal(visible.jobs[0].text,'结果');
  const error=row('error');error.jobs[0].error='C:\\Private\\password';error.jobs[0].note=key;
  const f=fake({[endpoint]:error});await f.call(['show',id]);
  assert.doesNotMatch(f.lines[0],new RegExp(key+'|Private'));
  for(const status of ['paused','done']){
    const final=row('done');final.status=status;
    if(status==='paused')final.jobs[0].status='queued';
    const snapshots=[row(),row(),row('running'),final];
    const w=fake({[endpoint]:()=>snapshots.shift()});
    const result=await w.call(['watch',id]);
    assert.equal(result.status,status);assert.equal(w.lines.length,3);
    assert.equal(JSON.parse(w.lines[2]).event,'snapshot');assert(!w.lines[1].includes('结果'));
    assert(w.calls.every(c=>c.method==='GET'&&['/health',endpoint].includes(c.endpoint)));
  }
});
test('controls name the target, retry includes the specific failed run, never resubmits other jobs',async()=>{
  for(const action of ['pause','resume','stop','archive','restore']){
    const f=fake({'/api/action':row()});
    await f.call([action,id]);assert.deepEqual(JSON.parse(f.posts()[0].body),{action,id});
  }
  const f=fake({'/api/action':row(),['/api/tasks/'+id]:row('interrupted')});
  await f.call(['retry',id,'gemini']);
  assert.deepEqual(JSON.parse(f.posts()[0].body),{action:'retry',id,agent:'gemini',runId:rid});
  for(const agent of ['gemini','claude']){
    const active=fake();await assert.rejects(active.call(['retry',id,agent]));assert.equal(active.posts().length,0);
  }
});
function uploadDir(t){
  const base=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(path.join(base,'ai-cli-'));
  t.after(()=>{
    assert.equal(path.dirname(dir),base);assert.match(path.basename(dir),/^ai-cli-[a-z0-9]{6}$/i);
    assert.equal(fs.realpathSync.native(dir),dir);fs.rmSync(dir,{recursive:true,force:true});
  });
  return dir;
}
test('upload passes only verified local bytes and encoded basename, never a path or link',async t=>{
  const dir=uploadDir(t);
  const diskName='资料 Cafe\u0301.md',name=diskName.normalize('NFC'),bytes=Buffer.from('资料'),file=path.join(dir,diskName);
  fs.writeFileSync(file,bytes);
  const f=fake({'/api/files':{id:fid,name,size:bytes.length,sha256:hash(bytes)}});
  const receipt=await f.call(['upload',file]);
  assert.equal(receipt.id,fid);assert.equal(f.posts().length,1);
  const post=f.posts()[0];
  assert.equal(post.headers['X-AI-Hub-Name'],encodeURIComponent(name));assert.deepEqual(post.body,bytes);
  assert.equal(post.headers['Content-Type'],'application/octet-stream');
  assert(!JSON.stringify(post).includes(path.basename(dir)));
  fs.linkSync(file,path.join(dir,'link.md'));
  for(const bad of [name,file,'\\\\host\\share\\file.md',path.join(dir,'missing.txt')]){
    await assert.rejects(f.call(['upload',bad]),e=>!e.message.includes(path.basename(dir)));
  }
  assert.equal(f.posts().length,1);
});

function pngFixture(t){
  // Synthetic 1x1 RGBA PNG with unrelated bytes after its checked IEND chunk.
  const clean=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMQMQr4DwACigGWbdwAgAAAAABJRU5ErkJggg==','base64');
  const tail=Buffer.from('private-trailer'),original=Buffer.concat([clean,tail]);
  const dir=uploadDir(t),name='测试截图.PNG',file=path.join(dir,name);
  fs.writeFileSync(file,original);
  const info={originalSize:original.length,size:clean.length,trailingBytes:tail.length,width:1,height:1};
  const receipt={id:fid,name,size:clean.length,sha256:hash(clean),width:1,height:1,kind:'image'};
  return {dir,name,file,clean,original,info,receipt};
}

test('check-png and a refused PNG upload stay local and never print paths or payloads',async t=>{
  const {dir,file,original,info}=pngFixture(t),f=fake();
  assert.deepEqual(await f.call(['check-png',file]),info);
  assert.deepEqual(f.lines,[JSON.stringify(info)]);
  await assert.rejects(f.call(['upload',file]),e=>e.message.includes(info.trailingBytes+' 字节') &&
    e.message.includes('未上传') && e.message.includes('--normalize-png') &&
    !e.message.includes('private-trailer') && !e.message.includes(path.basename(dir)));
  assert.equal(f.calls.length,0);
  assert.deepEqual(fs.readFileSync(file),original);
});

test('only explicit PNG normalization posts the verified copy once and checks its own digest',async t=>{
  const {file,clean,original,info,receipt}=pngFixture(t);
  const f=fake({'/api/files':receipt});
  const result=await f.call(['upload',file,'--normalize-png']);
  assert.deepEqual(result.png,info);
  assert.equal(result.id,fid);
  assert.equal(result.sha256,hash(clean));
  assert.equal(f.posts().length,1);
  assert.deepEqual(f.posts()[0].body,clean);
  assert.equal(f.posts()[0].headers['X-AI-Hub-Name'],encodeURIComponent(receipt.name));
  assert.deepEqual(fs.readFileSync(file),original);
  const bad=fake({'/api/files':{...receipt,sha256:hash(original)}});
  await assert.rejects(bad.call(['upload',file,'--normalize-png']),/未自动重发/);
  assert.equal(bad.posts().length,1);
});

test('standard PNGs keep exact bytes and the existing upload receipt shape',async t=>{
  const {file,clean,receipt,info}=pngFixture(t),f=fake({'/api/files':receipt});
  fs.writeFileSync(file,clean);
  assert.deepEqual(await f.call(['check-png',file]),{...info,originalSize:clean.length,trailingBytes:0});
  for(const args of [['upload',file],['upload',file,'--normalize-png']]){
    const saved=await f.call(args);
    assert(!Object.hasOwn(saved,'png'));
    assert.deepEqual(f.posts().at(-1).body,clean);
  }
});

test('normalization never bypasses CRC, extension, argument or local regular-file checks',async t=>{
  const {dir,file,original,clean}=pngFixture(t),f=fake();
  const wrong=path.join(dir,'wrong.md');
  fs.writeFileSync(wrong,original);
  const corrupted=Buffer.from(original);
  corrupted[clean.length-1]^=1;
  fs.writeFileSync(file,corrupted);
  for(const args of [['check-png',file],['upload',file,'--normalize-png']]){
    await assert.rejects(f.call(args),/PNG 校验失败，未上传/);
    await assert.rejects(f.call([args[0],wrong,...args.slice(2)]),/仅支持 .png/);
  }
  fs.writeFileSync(file,original);
  fs.linkSync(file,path.join(dir,'link.png'));
  for(const args of [['check-png',file],['upload',file,'--normalize-png']])
    await assert.rejects(f.call(args),/本机普通文件/);
  assert.throws(()=>parse(['check-png',file,'--normalize-png']));
  assert.throws(()=>parse(['upload',file,'--normalize']));
  assert.equal(f.calls.length,0);
});
