'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {parse,run}=require('./relay-cli.cjs');
const {RelayStore,CHUNK}=require('./relay-store.cjs');
const origin='http://127.0.0.1:48733',token='f'.repeat(64);
const hex=bytes=>createHash('sha256').update(bytes).digest('hex');
const health={app:'ai-studio-v21',rootHash:hex(__dirname.toLowerCase())};
const id='w-0123456789abcdef';
const project='p-000123456789abcd';
function fixture(t){
 const base=fs.realpathSync.native(os.tmpdir());
 const folder=fs.mkdtempSync(p.join(base,'relay-cli-'));
 t.after(()=>{
  assert.equal(p.dirname(folder),base);
  assert.match(p.basename(folder),/^relay-cli-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(folder),folder);
  fs.rmSync(folder,{recursive:true,force:true});
 });
 return name=>p.join(folder,name);
}
const fileInfo=(bytes,extra={})=>({id,name:'test.md',owner:'user',size:bytes.length,createdAt:new Date().toISOString(),
  sha256:hex(bytes),lead:'codex',...extra});
const state=items=>({key:token,relay:{items,roots:{codex:'private'}},tasks:['private']});
function mock(items,handle){
 return {env:{},log(){},async request(url,opts){
  if(url===origin+'/health')return Response.json(health);
  if(url===origin+'/api/state')return Response.json(state(items));
  return handle(url,opts)
 }};
}

test('relay CLI transfers exact bytes over chunked, project-scoped local requests and filters private fields',async t=>{
 const file=fixture(t),log=[],calls=[];
 const src=file('传输.bin'),out=file('验收.bin'),data=Buffer.alloc(CHUNK*5+137,98);
 data[0]=42;data[data.length-1]=40;
 fs.writeFileSync(src,data);
 const db=new RelayStore(file('codex'));
 const base=origin+'/api/p/'+project+'/';
 const opts={env:{AI_HUB_PROJECT:project},log:s=>log.push(s),async request(url,options){
  assert.equal(options.redirect,'error');
  assert.equal(options.headers.Origin,origin);
  assert.equal(options.headers['X-AI-Hub-Panel'],'2');
  assert.equal(options.headers['X-AI-Hub-Token'],options.method==='POST'?token:undefined);
  if(url===origin+'/health')return Response.json(health);
  assert(url.startsWith(base));
  const endpoint=url.slice(base.length);
  if(endpoint==='state')return Response.json(state(db.list().map(x=>({...x,lead:'codex',notes:'private'}))));
  if(endpoint==='relay'){
   assert.equal(options.headers['Content-Type'],'application/json');
   const m=JSON.parse(options.body);
   assert.equal(m.lead,'codex');
   if(m.action==='begin')return Response.json(db.begin({name:m.name,size:m.size}));
   assert.equal(m.action,'finish');
   assert.equal(m.sha256,hex(data));
   return Response.json(await db.finish(m.id,m.sha256));
  }
  const [,lead,id,offset]=endpoint.split('/');
  assert.equal(lead,'codex');
  if(options.method==='POST'){
   assert.equal(options.headers['Content-Type'],'application/octet-stream');
   assert(Buffer.isBuffer(options.body));calls.push(options.body.length);
   return Response.json(await db.append(id,Number(offset),options.body));
  }
  const meta=await db.verify(id);
  return new Response(fs.createReadStream(db.path(id)),{headers:{'Content-Length':String(meta.size)}});
 }};
 const row=await run(['put',src],opts);
 assert.deepEqual(calls,[CHUNK,CHUNK,CHUNK,CHUNK,CHUNK,137]);
 assert.deepEqual(await run(['list'],opts),[row]);
 assert.deepEqual(await run(['get',row.id,out],opts),row);
 assert.deepEqual(fs.readFileSync(out),data);
 assert.equal(fs.statSync(out).nlink,1);
 assert.equal(log.length,3);
 assert(!log.join('').includes('private')&&!log.join('').includes(token));
});

test('relay CLI rejects wrong service, bad project, redirected then invalid metadata before sending files',async t=>{
 const file=fixture(t),src=file('x.md');
 fs.writeFileSync(src,'test');
 let count=0;
 for(const res of [Response.json({...health,rootHash:'f'.repeat(64)}),{redirected:true},{url:'http://elsewhere.invalid'}]){
  await assert.rejects(run(['put',src],{env:{},request:async()=>{count++;return res}}));
 }
 assert.equal(count,3);
 await assert.rejects(run(['list'],{env:{AI_HUB_PROJECT:'../'},request:()=>{count++}}),/项目编号/);
 const data=Buffer.from('hello');
 for(const bad of [{id:'../file'},{lead:'other'},{name:'../../private.md'},{sha256:'?'}])
  await assert.rejects(run(['list'],mock([fileInfo(data,bad)],()=>{count++})),/回执异常/);
 assert.equal(count,3);
});

test('relay CLI refuses unsafe names, ambiguous arguments and source aliases',async t=>{
 const file=fixture(t),src=file('x.md'),linked=file('linked.md');
 fs.writeFileSync(src,'a');fs.linkSync(src,linked);
 for(const args of [['get',id,'x.md'],['put','../x.md'],['put','//machine/test.md'],['put','a.cmd'],['put',src,'all'],
   ['get','w-xyz',file('x.md')],['list','ignored']])assert.throws(()=>parse(args,{}));
 assert.equal(parse(['put',src],{AI_HUB_LEAD:'claude'}).lead,'claude');
 assert.equal(parse(['put',src,'gemini'],{AI_HUB_LEAD:'claude'}).lead,'gemini');
 let sent=false;
 await assert.rejects(run(['put',linked],mock([],()=>{sent=true})),/普通文件/);
 assert(!sent);
});

test('relay CLI rejects truncated or changed response bodies and never overwrites an existing destination',async t=>{
 const file=fixture(t),out=file('out.md'),correct=Buffer.from('okay');
 const row=fileInfo(correct);
 const opts=fn=>mock([row],fn);
 for(const invalid of ['oops','okay!','ok']){
  await assert.rejects(run(['get',id,out],opts(()=>new Response(invalid))),/校验/);
  assert.deepEqual(fs.readdirSync(file('.')),[]);
 }
 const race=opts(()=>{fs.writeFileSync(out,'keep');return new Response(correct)});
 await assert.rejects(run(['get',id,out],race),/已存在/);
 await assert.rejects(run(['get',id,out],race),/已存在/);
 assert.equal(fs.readFileSync(out,'utf8'),'keep');
 assert.deepEqual(fs.readdirSync(file('.')),['out.md']);
 await assert.rejects(run(['get',id,file('x.js')],race),/扩展名/);
});

test('relay CLI cancels original upload after invalid chunk acknowledgment, without retry',async t=>{
 const file=fixture(t),src=file('send.json');
 fs.writeFileSync(src,'{}');
 const actions=[];
 const options=mock([],(_,opts)=>{
  if(Buffer.isBuffer(opts.body)){actions.push('chunk');return Response.json({id,offset:1000})}
  const data=JSON.parse(opts.body);
  actions.push(data.action);assert.equal(data.lead,'gemini');
  return Response.json({id,offset:0});
 });
 await assert.rejects(run(['put',src,'gemini'],options),/回执异常/);
 assert.deepEqual(actions,['begin','chunk','cancel']);
});
