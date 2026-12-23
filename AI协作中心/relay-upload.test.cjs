'use strict';
// Browser module in isolation, with real File/Blob and Web Crypto primitives.
// The HTTP boundary and checkpoints are simulated in memory.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const code=fs.readFileSync(p.join(__dirname,'relay-upload.js'),'utf8');
const chunk=4*1024**2,sha=b=>createHash('sha256').update(b).digest('hex');
const file=(data,name='模型.bin',mtime=12)=>new File([data],name,{lastModified:mtime});
function hub(){
 const pending=new Map(),items=[],posts=[],storage=new Map(),toasts=[];
 let issued=0;
 const h={pending,items,posts,storage,toasts};
 h.tab=(project='home')=>{
  const window={navigator:{locks:{request:async(key,options,fn)=>fn(h.locked?null:{name:key})}}};
  const localStorage={
   getItem:key=>storage.get(key)||null,
   setItem:(key,value)=>{if(h.blocked)throw Error('quota');storage.set(key,value)},
   removeItem:key=>storage.delete(key)
  };
  const document=new EventTarget(),state={key:'session',relay:{items,extensions:['bin','txt']}};
  const api=async(route,args)=>{
   if(route==='state')return state;
   assert.equal(route,'relay');
   const {action,id,lead,name,size,sha256}=args;
   if(action==='begin'){
    const id='w-'+String(++issued).padStart(16,'0');
    pending.set(id,{id,project,lead,name,size,parts:[],offset:0});
    return {id,offset:0}
   }
   const r=pending.get(id);if(!r)throw Error('找不到此上传，请重新选择文件。');
   assert.equal(r.lead,lead);assert.equal(r.project,project);
   if(action==='cancel'){pending.delete(id);return {ok:true}}
   const prefix=sha(Buffer.concat(r.parts));
   if(action==='status')return {id,name:r.name,size:r.size,offset:r.offset,prefix};
   assert.equal(action,'finish');assert.equal(sha256,prefix);assert.equal(r.offset,r.size);
   const meta={id,name:r.name,size:r.size,owner:'user',lead,sha256};
   pending.delete(id);items.push(meta);
   if(h.dropFinish){h.dropFinish=false;throw TypeError('lost reply')}
   return meta
  };
  const basePath='/api/p/'+project+'/';
  const fetch=async(url,options)=>{
   assert(url.startsWith(basePath+'relay/'));
   const [lead,id,pos]=url.slice((basePath+'relay/').length).split('/');
   const r=pending.get(id);assert(r);assert.equal(r.lead,lead);assert.equal(r.project,project);
   const {headers,body}=options;
   assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
   assert.equal(headers['X-AI-Hub-Token'],state.key);assert.equal(headers['X-AI-Hub-Panel'],'2');
   assert.equal(headers['Content-Type'],'application/octet-stream');assert.equal(headers['X-AI-Hub-Digest'],sha(Buffer.from(body)));
   assert.equal(Number(pos),r.offset);assert(body.byteLength>0&&body.byteLength<=chunk);
   posts.push([lead,id,r.offset,body.byteLength]);r.offset+=body.byteLength;r.parts.push(Buffer.from(body));
   if(posts.length===h.dropAt)throw TypeError('lost reply');
   return {ok:true,json:async()=>({id,offset:r.offset})}
  };
  vm.runInNewContext(code,{Event,AbortSignal,TextEncoder,window,document,state,api,fetch,localStorage,
   crypto:webcrypto,project,basePath,toast:msg=>toasts.push(msg)});
  const ui=window.RelayUpload,events=[];
  document.addEventListener('relay-progress',()=>{const s=ui.status();events.push(s);h.onProgress?.(s,ui)});
  return {...ui,events}
 };
 return h
}
test('serial multi-file uploads, progress, per-block digests and final receipt',async()=>{
 const h=hub(),ui=h.tab(),data=Buffer.alloc(chunk+37,29),received=[];
 await ui.start({0:file(data),1:file('中文','记录.txt'),length:2},'gemini',f=>received.push(f));
 assert.equal(ui.status(),null);assert.deepEqual(h.toasts,[]);assert.deepEqual(received,h.items);
 assert.deepEqual(h.posts.map(r=>r.slice(2)),[[0,chunk],[chunk,37],[0,6]]);
 assert.equal(received[0].sha256,sha(data));assert.equal(received[1].name,'记录.txt');
 assert.equal(h.storage.size,0);assert.equal(h.pending.size,0);
 assert(ui.events.some(s=>s?.loaded===chunk&&s.total===data.length&&s.lead==='gemini'&&s.busy));
 assert.equal(ui.events.at(-1),null)
});
test('pause at an acknowledged boundary, resume in this tab, cancel a separate queue',async()=>{
 const h=hub(),ui=h.tab(),data=file(Buffer.alloc(chunk+11));
 h.onProgress=(s,u)=>{if(s?.loaded===chunk){h.onProgress=null;u.pause()}};
 await ui.start([data],'codex');assert.equal(ui.status().paused,true);assert(!ui.status().busy);
 assert.equal(h.posts.length,1);assert.equal(h.storage.size,1);
 assert(!JSON.stringify([...h.storage]).includes(data.name));
 await ui.resume();assert.equal(ui.status(),null);assert.equal(h.posts[1][2],chunk);
 h.dropAt=3;
 await ui.start([data,file('next')],'claude');assert(ui.status().paused);
 await ui.cancel();assert.equal(ui.status(),null);assert.equal(h.items.length,1);
 assert.equal(h.pending.size,0);assert.equal(h.storage.size,0)
});
test('lost chunk reply and a reload require checking every previous block before writing more',async()=>{
 const h=hub(),a=h.tab(),original=Buffer.alloc(chunk*2+1,40);h.dropAt=2;
 await a.start([file(original)],'codex');assert(a.status().paused);assert.equal(h.posts.length,2);
 const bad=Buffer.from(original);bad[chunk+1]++;
 const b=h.tab();await b.start([file(bad)],'codex');assert(b.status().paused);
 assert.match(h.toasts.at(-1),/断点不一致/);assert.equal(h.posts.length,2);
 const c=h.tab();await c.start([file(original)],'codex');assert.equal(c.status(),null);
 assert.equal(h.posts.length,3);assert.equal(h.posts[2][2],chunk*2);assert.equal(h.posts[2][1],h.posts[0][1]);
 assert.equal(h.items[0].sha256,sha(original));assert.equal(h.storage.size,0)
});
test('same file in a different project, lead or modification time starts a fresh transfer',async()=>{
 const h=hub(),a=h.tab(),data=Buffer.alloc(chunk+7,1);h.dropAt=1;
 await a.start([file(data)],'codex');assert(a.status().paused);
 await h.tab('elsewhere').start([file(data)],'codex');
 await h.tab().start([file(data)],'claude');
 await h.tab().start([file(data,'模型.bin',14)],'codex');
 assert.equal(h.items.length,3);assert.equal(h.pending.size,1);
 await a.resume();assert.equal(h.storage.size,0);assert.equal(h.items.length,4);assert.equal(h.posts.at(-1)[2],chunk)
});
test('a lost final response resolves to the existing receipt without re-uploading',async()=>{
 const h=hub(),ui=h.tab(),received=[];h.dropFinish=true;
 await ui.start([file('value')],'gemini',f=>received.push(f));
 assert(ui.status().paused);assert.equal(h.items.length,1);assert.equal(received.length,0);
 await ui.resume();assert.deepEqual(received,h.items);assert.equal(h.items.length,1);assert.equal(h.posts.length,1);
 assert.equal(ui.status(),null);assert.equal(h.storage.size,0)
});
test('disabled local persistence still permits in-tab resume after network failure',async()=>{
 const h=hub(),ui=h.tab();h.blocked=true;h.dropAt=1;
 await ui.start([file('message')],'claude');assert(ui.status().paused);assert.equal(h.storage.size,0);
 await ui.resume();assert.equal(h.items.length,1);assert.equal(ui.status(),null);assert.equal(h.posts.length,1)
});
test('cancel cannot remove a checkpoint now owned by another active tab',async()=>{
 const h=hub(),a=h.tab();h.dropAt=1;
 await a.start([file('sample')],'codex');assert(a.status().paused);
 h.locked=true;await a.cancel();assert.equal(a.status(),null);assert.equal(h.pending.size,1);
 h.locked=false;await h.tab().start([file('sample')],'codex');assert.equal(h.items.length,1);assert.equal(h.posts.length,1)
});
test('reject invalid names, oversized or empty files, and concurrent tab conflicts before posting',async()=>{
 const h=hub(),ui=h.tab();
 for(const f of [file(''),file('x','bad.exe'),file('x','../x.txt'),{name:'a.bin',size:8*1024**3+1}]){
  await ui.start([f],'gemini');assert.equal(ui.status(),null)
 }
 h.locked=true;await ui.start([file('valid')],'gemini');assert(ui.status().paused);
 assert.equal(h.posts.length,0);assert.equal(h.pending.size,0);
 h.locked=false;await ui.resume();assert.equal(h.items.length,1)
});
