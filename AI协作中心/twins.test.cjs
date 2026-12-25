'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const path=require('node:path'),os=require('node:os'),{randomUUID}=require('node:crypto');
const {createTwins}=require('./twins.cjs');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const open=()=>({action:'open',a:'问题一',b:'问题二',nonce:randomUUID()});
const follow=(parent,q)=>({action:'continue',parent,nonce:randomUUID(),...q});
const denied=fn=>assert.throws(fn,e=>e.public===true&&!e.message.includes(os.tmpdir()));
const key=lane=>lane.toLowerCase().repeat(32),route=lane=>key(lane).slice(0,8);
function result(lane,overrides={}){return {route:route(lane),model:'Gemini',answer:'回复 '+lane,handle:{key:key(lane)},...overrides}}
function setup(t){
 const dir=fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()),'hub-twins-test-'));
 t.after(()=>{
  assert.equal(path.dirname(dir),fs.realpathSync.native(os.tmpdir()));
  assert(path.basename(dir).startsWith('hub-twins-test-'));
  fs.rmSync(dir,{recursive:true,force:true})
 });
 const state={online:true,model:'Gemini',epoch:'e'.repeat(32)},calls=[],changes=[];
 const driver={status:()=>state,run:arg=>new Promise((resolve,reject)=>calls.push({...arg,resolve,reject}))};
 const file=path.join(dir,'twins.json');
 const make=opts=>createTwins({dir,project:'home',driver,changed:()=>changes.push(1),...opts});
 const finish=async(start=0)=>{for(const c of calls.slice(start))c.resolve(result(c.lane));await wait()};
 return {dir,file,make,calls,state,changes,finish}
}
test('two sends start together after the durable marker, private proof stays local and the nonce is idempotent',async t=>{
 const {file,make,calls,state,changes}=setup(t),h=make(),b=open();
 assert.equal(h.find(b.nonce),null);
 const e=h.submit(b);
 assert.deepEqual(calls.map(c=>c.lane),['A','B']);assert(h.busy());
 assert(calls.every(c=>c.pair===e.id&&c.project==='home'&&!c.previous));
 assert.equal(JSON.parse(fs.readFileSync(file)).entries[0].nonce,b.nonce);
 assert.deepEqual(h.find(b.nonce),e);assert.deepEqual(h.submit(b),e);
 denied(()=>h.submit({...b,a:'不同问题'}));denied(()=>h.submit(open()));
 calls[0].onSent({route:route('A')});
 assert.deepEqual(h.find(b.nonce).lanes.map(l=>l.status),['sent','waiting']);
 calls[1].resolve(result('B',{answer:[state.epoch,b.nonce,key('B')].join(' ')}));await wait();
 assert(h.busy());assert.equal(h.list().entries[0].lanes[1].status,'done');
 calls[0].resolve(result('A'));await wait();
 assert(!h.busy());assert(h.find(b.nonce).canContinue);
 const json=JSON.stringify(h.list());
 for(const s of [state.epoch,b.nonce,key('A'),key('B'),'"handle"','"nonce"','"epoch"'])assert(!json.includes(s));
 e.lanes[0].question='改过的副本';assert.equal(h.find(b.nonce).lanes[0].question,b.a);
 assert.equal(h.submit(b).id,e.id);assert.equal(calls.length,2);assert(changes.length>=4);
 h.close();assert.equal(make().submit(b).id,e.id);assert.equal(calls.length,2)
});
test('only the successful tip can continue, previous handles survive alternating single-lane questions and restart',async t=>{
 const {make,calls,state,finish}=setup(t),h=make(),one=h.submit(open());
 await finish();const args=follow(one.id,{a:'追问 A'}),two=h.submit(args);
 assert.equal(calls.length,3);assert.deepEqual(calls[2].previous,{key:key('A')});
 calls[2].previous.key='changed';await finish(2);h.close();
 const k=make();assert.deepEqual(k.list().entries.map(e=>e.canContinue),[true,false]);
 assert.equal(k.submit(args).id,two.id);
 denied(()=>k.submit(follow(one.id,{a:'旧节点'})));
 state.epoch='f'.repeat(32);assert(!k.list().entries[0].canContinue);
 denied(()=>k.submit(follow(two.id,{b:'换连接'})));state.epoch='e'.repeat(32);
 const three=k.submit(follow(two.id,{b:'追问 B'}));
 assert.equal(three.parent,two.id);assert.equal(three.lanes.length,1);
 assert.deepEqual(calls[3].previous,{key:key('B')});await finish(3);
 const four=k.submit(follow(three.id,{a:'继续 A',b:'继续 B'}));
 assert.deepEqual(calls.slice(4).map(c=>c.previous.key),[key('A'),key('B')]);await finish(4);
 assert.deepEqual(k.list().entries.map(e=>e.id),[four.id,three.id,two.id,one.id])
});
test('private failures never leak, explicit warnings remain visible and neither rejection is retried',async t=>{
 const {make,calls}=setup(t),h=make(),b=open(),e=h.submit(b);
 calls[0].reject(Error('internal detail'));
 calls[1].reject(Object.assign(Error('公开提示'),{public:true}));await wait();
 const record=h.find(b.nonce);
 assert(!JSON.stringify(record).includes('internal detail'));
 assert.equal(record.lanes[1].error,'公开提示');assert(!record.canContinue);
 denied(()=>h.submit(follow(e.id,{a:'继续'})));h.close();
 assert.deepEqual(make().submit(b),record);assert.equal(calls.length,2)
});
test('wrong recipient, swapped handle and two aliases pointing at the same chat are rejected',async t=>{
 const {make,calls,finish}=setup(t),h=make(),e=h.submit(open());await finish();
 h.submit(follow(e.id,{a:'继续 A',b:'继续 B'}));
 calls[2].resolve(result('A',{route:'cccccccc'}));
 calls[3].resolve(result('B',{handle:{key:key('A')}}));await wait();
 assert.deepEqual(h.list().entries[0].lanes.map(l=>l.status),['error','error']);
 h.submit(open());calls[4].resolve(result('A'));calls[5].resolve(result('B',{handle:{key:key('A')}}));await wait();
 assert.equal(h.list().entries[0].lanes[1].status,'error');
 h.submit(open());calls[6].onSent({route:route('A')});
 calls[6].resolve(result('A',{route:'11111111'}));calls[7].resolve(result('B',{route:route('A')}));await wait();
 assert.deepEqual(h.list().entries[0].lanes.map(l=>l.status),['error','error'])
});
test('stop and close abort pending work, keep completed results and ignore late callbacks',async t=>{
 const {make,calls,finish}=setup(t),h=make(),b=open(),e=h.submit(b);
 calls[0].resolve(result('A'));await wait();
 const stop={action:'stop',id:e.id},frozen=h.submit(stop);assert(calls[1].signal.aborted);
 assert.deepEqual(frozen.lanes.map(l=>l.status),['done','stopped']);
 calls[1].onSent({route:route('B')});await finish(1);
 assert.deepEqual(h.submit(stop),frozen);assert.deepEqual(h.submit(b),frozen);assert(!h.busy());
 h.submit(open());h.close();assert(calls.slice(2).every(c=>c.signal.aborted));
 await finish(2);assert(make().list().entries[0].lanes.every(l=>l.status==='stopped'));
 denied(()=>h.submit(open()))
});
test('a crash after one answer leaves the other stopped and no request is replayed',async t=>{
 const {make,calls,file}=setup(t),b=open(),h=make();h.submit(b);
 calls[1].onSent({route:route('B')});calls[0].resolve(result('A'));await wait();
 const restarted=make(),e=restarted.submit(b);
 assert.deepEqual(e.lanes.map(l=>l.status),['done','stopped']);
 const original=fs.readFileSync(file);assert.deepEqual(make().submit(b),e);assert.equal(calls.length,2);
 calls[1].resolve(result('B'));await wait();assert.deepEqual(fs.readFileSync(file),original)
});
test('malformed, cross-project and linked state stays untouched, including an edit after load',async t=>{
 const {dir,make,calls,file,finish}=setup(t);
 denied(()=>make({dir:'relative'}));denied(()=>make({project:'../outside'}));
 const h=make();h.submit(open());await finish();
 denied(()=>make({project:'p-'+'1'.repeat(16)}));
 const copy=path.join(dir,'other.json');fs.linkSync(file,copy);
 denied(make);assert.equal(fs.statSync(copy).nlink,2);fs.unlinkSync(copy);
 const data=JSON.parse(fs.readFileSync(file));data.entries[0].lanes[1].handle={key:key('A')};
 for(const raw of [JSON.stringify(data),'{"version":1,"version":1,"project":"home","entries":[]}','{','null']){
  fs.writeFileSync(file,raw);denied(make);assert.equal(fs.readFileSync(file,'utf8'),raw)
 }
 denied(()=>h.submit(open()));assert.equal(calls.length,2);assert.equal(fs.readFileSync(file,'utf8'),'null');
 assert(!h.list().online)
});
test('only exact bounded questions can dispatch, and unavailable drivers stay idle',async t=>{
 const {make,calls,state,finish}=setup(t),h=make(),b=open();
 for(const bad of [null,[],{}, {...b,lane:'A'}, {...b,a:' '}, {...b,b:7}, {...b,a:'🦊'.repeat(601)},
  {...b,b:'\ud800'}, {...b,nonce:'a'}, {...b,b:'a\0b'}, {...b,action:'stop'},follow('g-'+'1'.repeat(16),{})]){
  denied(()=>h.submit(bad))
 }
 state.online=false;denied(()=>h.submit(b));state.online=true;assert.equal(calls.length,0);
 h.submit({...b,a:'🦊'.repeat(600)});await finish();
 assert.equal(calls.length,2);assert.equal(calls[0].question.length,1200)
});
test('a conflicting disk write keeps the local reply readable, hides its handle and disables dispatch',async t=>{
 const {file,make,calls,finish}=setup(t),h=make(),b=open();h.submit(b);
 fs.writeFileSync(file,'preserve');
 calls[0].resolve(result('A',{answer:'已收到 '+key('A')}));await wait();
 assert(calls[1].signal.aborted);await finish(1);
 const e=h.find(b.nonce);
 assert.equal(e.lanes[0].answer,'已收到 [已隐去]');assert.match(e.lanes[0].error,/未能安全保存/);
 assert.equal(e.lanes[1].status,'stopped');assert(!e.canContinue);assert(!h.list().online);
 assert.deepEqual(h.submit(b),e);denied(()=>h.submit(open()));
 assert.equal(fs.readFileSync(file,'utf8'),'preserve');assert.equal(calls.length,2)
});
