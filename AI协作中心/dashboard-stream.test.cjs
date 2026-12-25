'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),vm=require('node:vm');
const {setImmediate:tick}=require('node:timers/promises');

test('six legacy tabs cannot monopolize a six-socket pool, even with more visible panels',{timeout:9000},async t=>{
 const parent=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(parent,'dashboard-events-'));
 const pool=new http.Agent({keepAlive:true,maxSockets:6});
 let app;
 t.after(()=>{
  pool.destroy();app?.close();
  assert.equal(p.dirname(root),parent);assert.equal(fs.realpathSync.native(root),root);
  assert.match(p.basename(root),/^dashboard-events-\w{6}$/);
  fs.rmSync(root,{recursive:true,force:true})
 });
 const drivers={classic:'idle',check:async()=>{},run:()=>assert.fail('no model calls'),
  agents:()=>Object.fromEntries(['codex','gemini','claude'].map(a=>[a,{online:true}]))};
 app=await require('./hub.cjs').start({root,drivers,port:0});
 assert.equal(new URL(app.origin).hostname,'127.0.0.1');
 const panel={'x-ai-hub-panel':'2'};
 function get(url,first=false,headers={}){
  return new Promise((resolve,reject)=>{
   const req=http.get(app.origin+url,{agent:pool,headers},res=>{
    const chunks=[];
    function finish(){resolve({res,body:Buffer.concat(chunks)})}
    res.on('data',chunk=>{chunks.push(chunk);if(first)finish()});
    res.on('end',finish);res.on('error',reject)
   });
   req.on('error',reject)
  })
 }
 const old='/api/events',modern=old+'?panel=2';
 const legacy=await Promise.all(Array.from({length:6},()=>get(old,true)));
 for(const item of legacy){
  assert.equal(item.res.statusCode,200);
  assert.match(item.body.toString(),/^retry: \d+\ndata: \d+\n\n$/)
 }
 const current=await get(modern,true);
 const initial=current.body.toString();
 assert.match(initial,/^retry: \d+\nid: [a-f0-9]{16}\ndata: \d+\n\n$/);
 const [extra,art,html,status,refused]=await Promise.all([
  get(modern),get('/gemini.png'),get('/'),get('/api/p/home/revision',false,panel),get('/api/revision')
 ]);
 assert.equal(legacy.filter(x=>!x.res.complete).length,2);
 assert.equal(current.res.complete,false);
 assert.match(extra.body.toString(),/^retry: \d+\nid: [a-f0-9]{16}\nevent: standby\ndata: \d+\n\n$/);
 assert.equal(extra.res.complete,true);
 assert.equal(art.res.statusCode,200);assert.equal(art.body.readUInt32BE(),0x89504e47);
 assert.equal(html.res.statusCode,200);assert.match(html.body.toString(),/<title>/);
 assert.equal(refused.res.statusCode,403);
 const snapshot=JSON.parse(status.body);
 assert.deepEqual(Object.keys(snapshot).sort(),['boot','rev']);
 assert.ok(initial.includes('id: '+snapshot.boot+'\ndata: '+snapshot.rev+'\n\n'));
 assert.equal((await get('/api/revision',false,{...panel,origin:'https://example.invalid'})).res.statusCode,403);
 assert.equal((await get('/api/revision',false,{...panel,'sec-fetch-site':'cross-site'})).res.statusCode,403)
});

const source=fs.readFileSync(p.join(__dirname,'panel.js'),'utf8');
const follow=source.slice(source.indexOf('function followDashboard(){'),source.indexOf('const dashboardStreaming=followDashboard()'));
function dashboard({hidden=false,unsupported=false}={}){
 const streams=[],polls=[],timers=new Map(),actions=[],doc={},win={},draft={text:'untouched'};
 let now=0,next=0,answer={boot:'one',rev:1};
 class Stream{
  constructor(path){assert.equal(path,'/api/events?panel=2');this.readyState=0;streams.push(this)}
  addEventListener(name,cb){this[name]=cb}
  close(){this.closed=true;this.readyState=2}
  emit(type='onmessage',rev=1,boot='one'){
   this.readyState=1;this[type]({data:String(rev),lastEventId:boot})
  }
 }
 const env={document:{hidden,addEventListener:(n,cb)=>doc[n]=cb},window:{addEventListener:(n,cb)=>win[n]=cb,
  ConnectionAlerts:{refresh:()=>actions.push('alerts')}},
  basePath:'/api/p/home/',AbortController,EventSource:unsupported?undefined:Stream,
  state:{rev:1},draft,connected:true,syncing:false,
  sync:()=>{actions.push('sync');env.connected=true},
  setLive:value=>{env.connected=value;actions.push(value?'live':'offline')},
  setTimeout:(fn,ms)=>{timers.set(++next,{fn,ms});return next},clearTimeout:n=>timers.delete(n),
  Date:{now:()=>now},Math:{...Object.fromEntries(['min','floor'].map(k=>[k,Math[k]])),random:()=>0.5},
  fetch:async(path,opts)=>{
   polls.push({path,opts});
   const value=await (typeof answer==='function'?answer(opts):answer);
   return {ok:true,json:async()=>value}
  }
 };
 const isLive=vm.runInNewContext(follow+'\nfollowDashboard()',env);
 return {env,streams,polls,actions,win,isLive,timers,draft,
  visibility(v){env.document.hidden=!v;doc.visibilitychange()},
  reply(a){answer=a},
  async step(){
   assert.equal(timers.size,1,'one timer per visible tab');
   const [id,{fn,ms}]=timers.entries().next().value;
   timers.delete(id);now+=ms;fn();await tick();return ms
  }}
}
test('hidden panels drop streams, reconcile on return and ignore callbacks from the old stream',()=>{
 const f=dashboard({hidden:true});
 assert.equal(f.streams.length,0);assert.equal(f.timers.size,0);
 f.visibility(true);f.win.pageshow();const first=f.streams[0];first.emit();
 assert.equal(f.streams.length,1);assert.equal(f.isLive(),true);assert.deepEqual(f.actions,[]);
 f.visibility(false);assert(first.closed);assert.equal(f.timers.size,0);
 first.emit('onmessage',2);first.onerror();assert.deepEqual(f.actions,[]);
 f.visibility(true);f.streams[1].emit('onmessage',3);
 assert.deepEqual(f.actions,['sync','alerts']);assert.equal(f.env.draft,f.draft);
 f.win.pagehide();assert(f.streams[1].closed);assert.equal(f.timers.size,0);
 f.env.state.rev=3;f.win.pageshow();f.streams[2].emit('onmessage',3,'two');
 assert.deepEqual(f.actions,['sync','alerts','sync','alerts'],'equal revision after restart still refreshes')
});
test('overflow requests carry no task content, refresh only on changes and return to streaming',async()=>{
 const f=dashboard(),s=f.streams[0];s.emit('standby');s.onerror();assert(s.closed);
 const ms=await f.step();assert(ms>=1200&&ms<1800);assert.deepEqual(f.actions,[]);
 f.reply({rev:2,boot:'one'});await f.step();assert.deepEqual(f.actions,['sync','alerts']);
 f.env.state.rev=2;
 for(let i=0;i<26&&f.streams.length===1;i++)await f.step();
 assert.equal(f.streams.length,2);assert(f.polls.length>=8);
 for(const {path,opts} of f.polls){
  assert.equal(path,'/api/p/home/revision');assert.equal(opts.headers['X-AI-Hub-Panel'],'2');
  assert.equal(opts.body,undefined);assert.equal(opts.method,undefined)
 }
 f.streams[1].emit('onmessage',2);assert.equal(f.isLive(),true);assert.equal(f.env.draft,f.draft);
 assert.deepEqual(f.actions,['sync','alerts'])
});
test('failed probes back off, flag disconnect and reconcile once without replay on recovery',async()=>{
 const f=dashboard();f.streams[0].emit();f.streams[0].onerror();
 f.reply(()=>{throw Error('offline')});await f.step();assert.equal(f.env.connected,false);
 const first=await f.step(),second=await f.step();assert(second>first);
 f.reply({rev:1,boot:'one'});await f.step();assert.equal(f.env.connected,true);
 assert.deepEqual(f.actions.slice(-2),['sync','alerts']);assert.equal(f.streams.length,2);
 f.streams[1].emit();assert.equal(f.actions.filter(a=>a==='sync').length,1)
});
test('suspended page aborts a stalled lightweight probe without a late update or retry',async()=>{
 const f=dashboard({unsupported:true});let resolve;
 f.reply(()=>new Promise(done=>{resolve=done}));await f.step();
 f.visibility(false);assert(f.polls[0].opts.signal.aborted);
 resolve({rev:5,boot:'two'});await tick();assert.deepEqual(f.actions,[]);assert.equal(f.timers.size,0)
});
test('stalled opening and missing heartbeats release sockets and switch to short reads',async()=>{
 for(const open of [false,true]){
  const f=dashboard();
  if(open)f.streams[0].emit();
  assert.equal(await f.step(),open?35000:5500);assert(f.streams[0].closed);
  await f.step();assert.equal(f.polls.length,1)
 }
});
