'use strict';
// The only listener is a temporary, loopback-only hub with synthetic drivers.
// The tests do not launch Codex, the classic hub, or an Antigravity connection.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const http=require('node:http'),{randomUUID}=require('node:crypto');
const {setImmediate:next}=require('node:timers/promises');
const {start}=require('./hub.cjs');
const roles=['codex','claude','gemini'];
const job=()=>({nonce:randomUUID(),title:'测试展馆',topic:'请独立分析门厅布置',agents:roles,
  instructions:{codex:'结构',claude:'动线',gemini:'采光'}});

async function fixture(t,vision=true){
  const parent=fs.realpathSync.native(os.tmpdir());
  const root=fs.mkdtempSync(path.join(parent,'ai-mock-hub-'));
  const calls=[];
  let app;
  t.after(()=>{
    app?.close();
    assert.equal(path.dirname(root),parent);
    assert.match(path.basename(root),/^ai-mock-hub-[A-Za-z0-9]{6}$/);
    assert.equal(fs.realpathSync.native(root),root);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const drivers={
    classic:'conflict',check:async()=>{},
    agents:()=>Object.fromEntries(roles.map(a=>[a,{online:true,vision:vision||a==='codex',reason:'模拟连接'}])),
    run:r=>new Promise((resolve,reject)=>{
      calls.push({...r,resolve,reject});
      r.signal.addEventListener('abort',()=>reject(Error('test cancelled')),{once:true});
    })
  };
  app=await start({port:0,root,drivers});
  const origin=app.origin,endpoint=new URL(origin);
  assert.equal(endpoint.hostname,'127.0.0.1');
  const options={host:'127.0.0.1',port:Number(endpoint.port),agent:false,timeout:4000};
  function request(url,data=null,overrides={}){
    const method=data===null?'GET':'POST';
    const payload=method==='POST' ? Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data)):null;
    const headers={'x-ai-hub-panel':'2',origin,...(payload?{'content-type':'application/json',
      'content-length':payload.length,'x-ai-hub-token':token}:{}),...overrides};
    for(const k of Object.keys(headers))if(headers[k]===null)delete headers[k];
    return new Promise((resolve,reject)=>{
      const req=http.request({...options,path:url,method,headers},res=>{
        const chunks=[];
        res.on('error',reject);
        res.on('data',b=>chunks.push(b));
        res.on('end',()=>{
          const bytes=Buffer.concat(chunks);
          try{
            const body=res.headers['content-type']?.startsWith('application/json')?
              JSON.parse(bytes.toString('utf8')):bytes;
            resolve({code:res.statusCode,headers:res.headers,body});
          }catch(e){reject(e)}
        });
      });
      req.on('error',reject);req.on('timeout',()=>req.destroy(Error('local timeout')));
      req.end(payload);
    });
  }
  const upload=(name,content,headers={})=>request('/api/files',Buffer.from(content),{
    'content-type':'application/octet-stream','x-ai-hub-name':encodeURIComponent(name),...headers
  });
  const initial=await request('/api/state');
  assert.equal(initial.code,200);assert.deepEqual(initial.body.tasks,[]);assert.deepEqual(initial.body.files,[]);
  const token=initial.body.key;
  assert.match(token,/^[a-f0-9]{64}$/);
  return {calls,request,upload,token,options,origin};
}

test('PNG browser guard is served before panel.js, raw uploads still reject a suffix',async t=>{
  const {request,upload,calls}=await fixture(t);
  const html=(await request('/')).body.toString();
  assert.match(html,/src="\/png-upload\.js".*src="\/panel\.js"/s);
  assert.equal((await request('/png-upload.js')).code,200);
  const good=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const rejected=await upload('frame.png',Buffer.concat([good,Buffer.from('private')]));
  assert.equal(rejected.code,400);assert.match(rejected.body.error,/IEND.*7 字节/);
  assert.doesNotMatch(rejected.body.error,/private/);
  assert.deepEqual((await request('/api/state')).body.files,[]);
  const clean=await upload('frame.clean.png',good);
  assert.equal(clean.code,201);
  assert.deepEqual((await request('/api/files/'+clean.body.id)).body,good);
  assert.deepEqual(calls,[]);
});
test('welcome page shows only connection flags and ships static assets',async t=>{
 const {request,calls}=await fixture(t);
 const flags=await request('/api/onboarding');
 assert.equal(flags.code,200);
 assert.deepEqual(Object.keys(flags.body),roles);
 for(const role of roles)assert.deepEqual(flags.body[role],{online:true,vision:true,relay:false,nativeImage:false});
 assert.equal((await request('/api/onboarding',null,{'x-ai-hub-panel':null})).code,403);
 const {body}=await request('/welcome.html');
 assert.match(body.toString(),/把你的 AI 接进来/);
 for(const [,name] of body.toString().matchAll(/(?:src|href)="([^":#]+\.(?:css|js|svg))"/g)){
   assert.ok(fs.existsSync(path.join(__dirname,name)),name);
   assert.equal((await request('/'+name)).code,200,name);
 }
 assert.equal(calls.length,0);
});

test('file entry opens the local guide, with working relative dragon assets and no network',()=>{
 const vm=require('node:vm'),elements=new Map();
 function element(){
   const out={style:{},setAttribute(){},append(){},addEventListener(){},checked:false,scrollHeight:30};
   return out;
 }
 const file=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
 let redirected;
 const env=vm.createContext({window:{},location:{protocol:'file:',replace:v=>redirected=v},
  document:{createElement:element,createTextNode:s=>s,getElementById:id=>{
    if(!elements.has(id))elements.set(id,element());
    return elements.get(id)
  }}});
 for(const name of ['entry.js','pet-parts.js','pet-art.js','welcome.js'])vm.runInContext(file(name),env,{filename:name});
 assert.equal(redirected,'./第一次使用.html');
 assert.ok(fs.existsSync(path.join(__dirname,redirected)));
 assert.equal(elements.get('roles').href,'http://127.0.0.1:48733/#personas');
 assert.match(elements.get('prompt').value,/connect\.cjs --check/);
 const images=[...elements.get('art').innerHTML.matchAll(/href="([^"]+\.png)"/g)].map(m=>m[1]);
 assert.ok(images.includes('avatars/white-dragon.png'));
 for(const name of images){
   assert.match(name,/^avatars\//);
   assert.ok(fs.existsSync(path.join(__dirname,name)),name);
 }
});

test('peer review keeps one dispatch per request, validates stage, and isolates workspaces',async t=>{
 const {request,calls}=await fixture(t);
 const space=await request('/api/project',{action:'create',name:'联调'});
 assert.equal(space.code,200);
 const base='/api/p/'+space.body.id+'/';
  const direct=await request('/?project='+space.body.id,null,{'sec-fetch-site':'none','x-ai-hub-panel':null,origin:null});
  assert.equal(direct.code,200);
  assert.match(direct.headers['content-type'],/^text\/html/);
  assert.equal((await request(base+'state',null,{'sec-fetch-site':'none'})).code,403);
 const task=await request(base+'tasks',job());
 assert.equal(task.code,201);
 const id=task.body.id,review=data=>request(base+'review',data);
 await next();
 assert.equal(calls.length,3);
 for(const c of calls)c.resolve({text:'测试 '+c.agent,model:'mock',source:'unavailable'});
 await next();
 const spec={id,action:'start',moderator:'codex',auto:false,nonce:randomUUID()};
 const first=await review(spec);
 assert.equal(first.code,200,JSON.stringify(first.body));
 assert.equal((await review(spec)).body.currentId,first.body.currentId);
 assert.equal((await review({...spec,moderator:'claude'})).code,400);
 await next();assert.equal(calls.length,6);
 for(const c of calls.slice(3))c.resolve({text:'评审 '+c.agent,model:'mock',source:'unavailable'});
 await next();
 async function waitForPause(){
  for(let n=0;n<50;n++){
   const state=(await request(base+'state')).body.reviews[0];
   if(state.status==='paused')return state;
   await new Promise(resolve=>setTimeout(resolve,80))
  }
  assert.fail('Review still pending after 4 seconds')
 }
 const r=await waitForPause();
 assert.equal(r.status,'paused');
 const resume={action:'resume',id,expectedId:r.currentId,nonce:randomUUID()};
 assert.equal((await review(resume)).code,200);
 await next();assert.equal(calls.length,9);
 for(const c of calls.slice(6))c.resolve({text:'修订 '+c.agent,model:'mock',source:'unavailable'});
 await next();
 await waitForPause();
 assert.equal((await review(resume)).body.status,'paused');
 assert.equal((await review({...resume,nonce:randomUUID()})).code,400);
 assert.equal((await request('/api/state')).body.tasks.length,0);
 assert.equal(calls.length,9)
});

test('loopback hub admits only same-origin panel mutations and protects private state',async t=>{
  const {request,calls,token}=await fixture(t);
  const health=await request('/health',null,{origin:null,'x-ai-hub-panel':null});
  assert.equal(health.code,200);assert.equal(health.body.app,'ai-studio-v21');
  assert.equal(health.body.active,false);assert(!('key' in health.body));
  assert.equal(health.headers['cache-control'],'no-store');
  const page=await request('/');
  assert.equal(page.code,200);assert(!page.body.includes(token));
  assert.equal(page.headers['x-frame-options'],'DENY');
  assert.match(page.headers['content-security-policy'],/object-src 'none'/);
  for(const h of [{origin:'http://example.invalid'},{host:'example.invalid'},
     {'x-ai-hub-panel':'1'},{'x-ai-hub-panel':null},{'sec-fetch-site':'cross-site'}]){
    const read=await request('/api/state',null,h);
    assert.equal(read.code,403);assert(!JSON.stringify(read.body).includes(token));
    assert.equal((await request('/api/tasks',job(),h)).code,403);
  }
  for(const h of [{origin:null},{'x-ai-hub-token':null},{'x-ai-hub-token':'test'}]){
    assert.equal((await request('/api/tasks',job(),h)).code,403);
    assert.equal((await request('/api/files',Buffer.from('x'),h)).code,403);
  }
  assert.equal(calls.length,0);
  assert.deepEqual((await request('/api/state')).body.tasks,[]);
});

test('file center serves active content only as downloads and permits validated image previews',async t=>{
  const {request,upload}=await fixture(t);
  const content='<title>设计资料</title><h1>资料</h1>';
  const {code,body:m}=await upload('说明.html',content);
  assert.equal(code,201);assert.equal(m.kind,'text');
  assert.equal(m.name,'说明.html');assert.match(m.id,/^f-[a-f0-9]{16}$/);
  const file='/api/files/'+m.id;
  const download=await request(file);
  assert.equal(download.code,200);assert.equal(download.body.toString(),content);
  assert.match(download.headers['content-disposition'],/^attachment; filename\*=UTF-8''/);
  assert.equal(download.headers['x-content-type-options'],'nosniff');
  assert.equal(download.headers['content-type'],'application/octet-stream');
  assert.equal((await request(file+'/view')).code,403);
  assert.equal((await request(file,null,{'sec-fetch-site':'cross-site'})).code,403);
  const description=await request('/api/describe',{ids:[m.id]});
  assert.equal(description.code,200);assert.equal(description.body[0].text,content);
  // Static local app artwork, never a personal attachment.
  const png=fs.readFileSync(path.join(__dirname,'avatars','white-dragon.png'));
  const image=await upload('示例.png',png);
  assert.equal(image.code,201);
  const preview=await request('/api/files/'+image.body.id+'/view');
  assert.equal(preview.code,200);assert.equal(preview.headers['content-type'],'image/png');
  assert.equal(preview.headers['content-disposition'],'inline');
  assert(preview.body.equals(png));
  assert.equal((await request('/api/remove',{id:m.id})).code,200);
  assert((await request(file)).code>=400);
  assert.deepEqual((await request('/api/state')).body.files.map(f=>f.id),[image.body.id]);
});

test('image jobs need explicit intent and pass isolated original bytes, never paths to the client',async t=>{
  const {request,upload,calls}=await fixture(t);
  const bytes=fs.readFileSync(path.join(__dirname,'avatars','gemini.png'));
  const photo=(await upload('图卡.png',bytes)).body;
  const notes=(await upload('说明.md','核对右下角')).body;
  const spec={...job(),fileIds:[notes.id,photo.id]};
  assert.equal((await request('/api/tasks',spec)).code,400);
  assert.equal(calls.length,0);
  const preview=(await request('/api/describe',{ids:spec.fileIds})).body;
  assert.equal(preview[0].text,'核对右下角');
  assert.match(preview[1].text,/图片附件 1/);
  assert(!JSON.stringify(preview).includes('imagePath'));
  const result=await request('/api/tasks',{...spec,imageMode:'original'});
  assert.equal(result.code,201);assert.equal(result.body.imageMode,'original');
  assert.equal(calls.length,3);
  const paths=calls.map(c=>c.files[1].imagePath);
  assert.equal(new Set(paths).size,3);
  for(const [idx,f] of paths.entries()){
    assert(fs.readFileSync(f).equals(bytes));
    assert.equal(calls[idx].files[0].text,'核对右下角');
    calls[idx].resolve({text:'图卡',source:'unavailable'})
  }
  await next();
  const details=await request('/api/tasks/'+result.body.id);
  assert.equal(details.body.status,'done');assert(!JSON.stringify(details.body).includes('imagePath'));
  for(const f of paths)assert(!fs.existsSync(f));
  assert((await request('/api/files/'+photo.id+'/view')).body.equals(bytes))
});
test('one unavailable image member blocks the whole send without falling back to metadata',async t=>{
  const {request,upload,calls}=await fixture(t,false);
  const bytes=fs.readFileSync(path.join(__dirname,'avatars','claude-amber.png'));
  const photo=(await upload('图.png',bytes)).body;
  const spec={...job(),fileIds:[photo.id],imageMode:'original'};
  assert.equal((await request('/api/tasks',spec)).code,400);
  assert(!calls.length)
});

test('a nonce deduplicates three independent jobs, preserving each assignment and shared output',async t=>{
  const {request,upload,calls}=await fixture(t);
  const material=await upload('布局.md','一楼梯间');
  assert.equal(material.code,201);
  const spec={...job(),fileIds:[material.body.id]};
  const replies=await Promise.all([request('/api/tasks',spec),request('/api/tasks',spec)]);
  assert.deepEqual(replies.map(r=>r.code).sort(),[200,201]);
  const id=replies[0].body.id;
  assert.equal(replies[1].body.id,id);assert.equal(calls.length,3);
  assert((await request('/health')).body.active);
  const taskUrl='/api/tasks/'+id;
  assert.equal((await request(taskUrl,null,{'x-ai-hub-panel':null})).code,403);
  for(const call of calls){
    assert.equal(call.taskId,id);
    assert.equal(call.instruction,spec.instructions[call.agent]);
    assert.equal(call.topic,spec.topic);
    assert.deepEqual(call.files.map(d=>d.text),['一楼梯间']);
  }
  const remove={id:material.body.id};
  assert.equal((await request('/api/remove',remove)).code,400);
  assert.equal((await request('/api/action',{id,action:'archive'})).code,400);
  calls[0].onDelta('流式片段');
  const partial=await request(taskUrl);assert.equal(partial.body.jobs[0].text,'流式片段');
  const summary=(await request('/api/state')).body.tasks;
  assert.equal(summary.length,1);
  assert(!JSON.stringify(summary).includes('流式片段'));assert(!JSON.stringify(summary).includes(spec.topic));
  for(const c of calls)c.resolve({text:'稿件 '+c.agent,model:'mock',source:'unavailable'});
  await next();
  const final=(await request(taskUrl)).body;
  assert.equal(final.status,'done');
  const output=final.jobs.find(j=>j.agent==='claude').outputId;
  const listed=(await request('/api/state')).body.files;
  assert.equal(listed.length,4);
  assert.equal(listed.find(f=>f.id===output).owner,'claude');
  assert.equal((await request('/api/files/'+output)).body.toString(),'稿件 claude');
  assert.equal((await request('/api/action',{id,action:'archive'})).body.archived,true);
  assert.equal((await request('/api/action',{id,action:'restore'})).body.archived,false);
  assert.equal((await request('/api/remove',remove)).code,200);
  assert.equal((await request('/health')).body.active,false);
  const follow=await request('/api/tasks',{...job(),agents:['codex'],fileIds:[output]});
  assert.equal(follow.code,201);assert.equal(calls.length,4);
  assert.equal(calls[3].files[0].text,'稿件 claude');
  const stopped=await request('/api/action',{id:follow.body.id,action:'stop'});
  assert.equal(stopped.body.status,'stopped');assert(calls[3].signal.aborted);
});

test('invalid input and unsafe file types cannot create work or expose implementation files',async t=>{
  const {request,upload,calls}=await fixture(t);
  for(const url of ['/hub.cjs','/data','/../data','/api/tasks/not-an-id','/api/files/target/path']){
    assert.equal((await request(url)).code,404);
  }
  for(const name of ['tool.exe','launch.cmd','../稿件.md','bad.png']){
    const denied=await upload(name,'invalid');
    assert(denied.code>=400&&denied.code<500);
  }
  assert.equal((await upload('素材.md','x',{'x-ai-hub-name':'%ZZ'})).code,400);
  assert.equal((await request('/api/tasks',Buffer.from('{'))).code,400);
  assert.equal((await request('/api/tasks',Buffer.alloc(48001))).code,413);
  assert.equal((await request('/api/tasks',job(),{'content-type':'text/plain'})).code,400);
  for(const input of [{nonce:''},{agents:['other']},{agents:[]},{topic:''},{fileIds:['../secret']}]){
    assert.equal((await request('/api/tasks',{...job(),...input})).code,400);
  }
  assert.equal((await request('/api/describe',{ids:Array(7).fill('x')})).code,400);
  const {body}=await request('/api/state');
  assert.deepEqual(body.files,[]);assert.deepEqual(body.tasks,[]);assert.equal(calls.length,0);
});

test('SSE publishes revision counters without task text or credentials',async t=>{
  const {request,options,token}=await fixture(t);
  const req=http.get({...options,path:'/api/events'});
  req.on('timeout',()=>req.destroy(Error('no local SSE events')));
  t.after(()=>req.destroy());
  const response=await new Promise((resolve,reject)=>req.on('error',reject).once('response',resolve));
  assert.equal(response.statusCode,200);assert.match(response.headers['content-type'],/^text\/event-stream/);
  let data='',numbers=[],added=false;
  const spec=job();
  for await(const chunk of response){
    data+=chunk.toString();numbers=[...data.matchAll(/data: (\d+)\n/g)].map(m=>+m[1]);
    if(!added&&numbers.length){
      added=true;
      assert.equal((await request('/api/tasks',spec)).code,201);
    }
    if(numbers.length>=2)break;
  }
  assert(numbers[1]>numbers[0]);assert(!data.includes(token));assert(!data.includes(spec.topic));
});

test('project creation accepts JSON with an explicit UTF-8 charset only, without starting work',async t=>{
 const {request,calls}=await fixture(t);
 for(const type of ['application/json; charset=utf-8','application/json;charset="UTF-8"']){
  const result=await request('/api/project',{action:'create',name:'测试项目🍚'},{'content-type':type});
  assert.equal(result.code,200);assert.match(result.body.id,/^p-[a-f0-9]{16}$/)
 }
 for(const type of ['text/plain; charset=utf-8','application/json; charset=gbk','application/json; charset=utf-8; bad=1']){
  assert.equal((await request('/api/project',{action:'create',name:'不应创建'},{'content-type':type})).code,400)
 }
 assert.equal(calls.length,0)
});
