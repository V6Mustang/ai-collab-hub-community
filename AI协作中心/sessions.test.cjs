'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {setTimeout:wait}=require('node:timers/promises');
const {createSessions}=require('./sessions.cjs');
const build=(n=3)=>({action:'start',mode:'auto',topic:'公开示例',review:true,budget:11,members:Array.from({length:n},()=>({agent:'gemini'})),nonce:crypto.randomUUID()});
function demo(t){
 const dir=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'multi-hub-')));
 const log=[],hooks={},hash=x=>crypto.createHash('sha256').update(x).digest('hex');
 const client={max:6,name:'Gemini',status:()=>({epoch:hooks.epoch||'a'.repeat(32),model:'gemini',online:true}),nextAvailable:()=>hooks.time||0,
 async run(arg){
  log.push(arg);const {lane,question,previous,onSent}=arg,key=previous?.key||crypto.randomBytes(16).toString('hex');
  const route=hash(key).slice(0,8);onSent({route});await wait(lane==='A'?9:1);
  return {route,handle:{key},answer:hooks.fail===lane?'【材料不全】缺参考资料':lane+'-reply-'+log.length,model:'gemini-test'}
 }};
 const open=()=>createSessions({dir,project:'home',summary:()=>({members:['codex','gemini']}),memory:()=>'思路abc',preference:()=>'偏好XYZ',adapters:{gemini:client,codex:{...client,name:'Codex',max:3}}});
 const hub=open();t.after(()=>{hub.close();fs.rmSync(dir,{recursive:true,force:true})});
 return {hub,log,hooks,open,dir}
}
async function result(h,id){
 for(let i=0;i<200&&h.busy();i++)await wait(7);
 assert(!h.busy());return h.get(id)
}
test('three independent native sessions stay bound across planning, ring review, revision and merge',async t=>{
 const {hub:h,log,open,hooks}=demo(t),b={...build(),withMemory:true};
 assert.throws(()=>h.submit({...b,budget:10}),/预算/);
 const r=h.submit(b);assert.equal(h.submit(b).id,r.id);
 assert.throws(()=>h.submit({...b,topic:'different'}),/编号/);
 const out=await result(h,r.id);assert.equal(out.status,'done',out.error);
 assert.equal(out.calls,11);assert.equal(log.filter(m=>!m.previous).length,3);
 assert.equal(log.filter(x=>x.question.includes('思路abc')).length,3);
 assert.equal(log.filter(x=>x.question.includes('偏好XYZ')).length,3);
 assert.deepEqual(out.messages.filter(m=>m.target).map(m=>m.target),['Gemini B','Gemini C','Gemini A']);
 const ids=new Set(log.filter(m=>m.previous).map(m=>m.previous.key));assert.equal(ids.size,3);
 for(const privateId of [...ids,b.nonce,'a'.repeat(32)])assert(!JSON.stringify([out,h.list()]).includes(privateId));
 assert.equal(h.get('request/'+b.nonce).id,r.id);
 const next=open();assert.equal(next.list().sessions.length,3);
 const c=next.submit({...build(),mode:'chat',review:false,from:r.id});
 assert.equal((await result(next,c.id)).status,'done');
 assert(log.slice(11).every(x=>ids.has(x.previous.key)));
 assert.throws(()=>next.submit({...build(),from:r.id}),/已更新/);
 hooks.epoch='b'.repeat(32);assert(next.list().sessions.every(x=>x.status==='expired'));
 assert.throws(()=>next.submit({...build(),from:c.id}),/已失效/);next.close()
});
test('pause is a batch barrier, stop prevents next call and ignores late results',async t=>{
 const {hub:h,log}=demo(t),r=h.submit(build());await wait(1);
 h.submit({id:r.id,action:'pause'});await wait(40);assert.equal(log.length,1);
 h.submit({id:r.id,action:'intervene',note:'补充C'});
 h.submit({id:r.id,action:'resume'});await wait(1);assert(log[1].question.includes('补充C'));
 h.submit({id:r.id,action:'stop'});await wait(40);assert.equal(log.length,4);
 const out=h.get(r.id);assert.equal(out.status,'stopped');
 assert.deepEqual(out.messages.map(m=>m.updates),[0,1,1,1]);
 assert.ok(out.messages.every(m=>!Object.hasOwn(m,'question')))
});
test('rate gate waits before dispatch, no auto-retry on missing materials',async t=>{
 const {hub:h,log,hooks}=demo(t);hooks.time=Date.now()+20000;
 const r=h.submit(build());await wait(4);assert.equal(log.length,0);assert.equal(h.get(r.id).stage,'waiting_quota');
 h.submit({id:r.id,action:'pause'});hooks.time=0;hooks.fail='B';h.submit({id:r.id,action:'resume'});
 const out=await result(h,r.id);assert.equal(out.status,'error');assert.equal(log.length,4);
 assert.equal(h.list().sessions.find(s=>s.label==='Gemini B').status,'blocked')
});
test('project seat scope, mixed providers, new + continue, archive and unknown material rejection',async t=>{
 const {hub:h}=demo(t);
 assert.throws(()=>h.submit({...build(),files:['hidden']}));
 assert.throws(()=>h.submit({...build(),members:[{agent:'claude'},{agent:'codex'}]}));
 const b={...build(1),mode:'ask',review:false};
 assert.throws(()=>h.submit({...b,members:[{agent:'gemini',session:'s-0000000000000000'}]}));
 const a=(await result(h,h.submit(b).id)).members[0];
 const one={agent:a.agent,session:a.session};
 assert.throws(()=>h.submit({...build(),members:[one,one]}));
 const r=h.submit({...build(),members:[{agent:'codex'},one]});
 assert.equal((await result(h,r.id)).status,'done');h.submit({action:'archive',id:a.session});
 assert.throws(()=>h.submit({...b,members:[one],nonce:crypto.randomUUID()}))
});
test('Codex uses a native isolated peer for each fresh session and releases on archive',async()=>{
 let opens=0,ends=0;
 class Fake{turns=0;async open(){this.thread='test-'+(++opens)}async turn(){return 'ok'+(++this.turns)}async close(){ends++}}
 const d=require('./sessions-codex.cjs').adapter(()=>({online:true}),()=>({}),Fake);
 const ask=previous=>d.run({project:'home',lane:'A',topic:'hello',question:'hello',signal:new AbortController().signal,onSent(){},previous});
 const a=await ask(),b=await ask(),c=await ask(a.handle);
 assert.notEqual(a.route,b.route);assert.equal(a.route,c.route);assert.equal(c.answer,'ok2');
 d.release(a.handle);await assert.rejects(ask(a.handle));d.close();assert.equal(ends,2)
});
test('common attention detection handles other harnesses without false offline prompts',()=>{
 const {createAttention}=require('./attention.cjs');let time=0;
 const h=createAttention({clock:()=>time});
 assert.equal(h.list({claude:{online:false}}).length,0);
 assert.equal(h.list({other:{expectedBuild:'A',loadedBuild:'B',heartbeatFresh:true}})[0].code,'restart_required');
 const x={harness:'Example',agent:'local',revision:'2',code:'restart_required'};
 h.report(x);assert.equal(h.list({})[0].harness,x.harness);
 assert.throws(()=>h.report({...x,reason:'untrusted'}));time=130000;
 assert.equal(h.list({})[0].code,'connection_check');
 h.report({...x,revision:'1',code:'ready'});assert.equal(h.list({}).length,1);
 h.report({...x,code:'ready'});assert.equal(h.list({}).length,0)
});

test('third-party harness health reaches status routes and clears only after matching readiness',async t=>{
 const dir=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'hub-reload-')));
 const drivers={agents:()=>({gemini:{online:false},demo:{online:false},codex:{online:false},claude:{online:false}}),classic:'off',check:async()=>{},run:()=>assert.fail('must not dispatch')};
 const app=await require('./hub.cjs').start({root:dir,drivers,port:0});
 t.after(()=>{app.close();fs.rmSync(dir,{recursive:true,force:true})});
 const headers={origin:app.origin,'x-ai-hub-panel':'2','Content-Type':'application/json'};
 const call=(route,body)=>fetch(app.origin+'/api/'+route,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 const read=async route=>(await call(route)).json();
 const x={harness:'MockIDE',agent:'assistant',revision:'v4',code:'restart_required'};
 assert.equal((await call('attention',x)).status,403);const info=await read('agent');
 assert.equal(info.attention,undefined);
 headers['x-ai-hub-token']=info.key;
 assert.equal((await call('attention',x)).status,200);
 const alerts=(await read('p/home/attention')).alerts;
 assert.equal(alerts.length,1);assert.equal(alerts[0].harness,'MockIDE');
 for(const path of ['agent','state','onboarding'])assert.deepEqual((await read(path)).attention,alerts);
 assert.equal((await call('attention',{...x,message:'not a field'})).status,400);
 await call('attention',{...x,code:'ready',revision:'other'});
 assert.deepEqual((await read('attention')).alerts,alerts);
 await call('attention',{...x,code:'ready'});
 assert.equal((await read('attention')).alerts.length,0)
});
test('hub recovery marks unfinished work stopped without replay',async t=>{
 const {hub,open,dir,log}=demo(t);
 const r=hub.submit(build());
 const file=p.join(dir,'sessions-v2',r.id+'.json'),saved=fs.readFileSync(file);
 hub.close();
 fs.writeFileSync(file,saved);
 const other=open();
 assert.equal(other.get(r.id).status,'stopped');assert.equal(log.length,0);other.close()
});
