'use strict';
// Local snapshots and synthetic clients only. No model or live hub is used.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {setTimeout:wait}=require('node:timers/promises');
const {createSessions}=require('./sessions.cjs');
const nonce=()=>crypto.randomUUID();
const start=(mode='auto',n=3)=>({action:'start',nonce:nonce(),mode,topic:'<original>',review:mode==='auto',
 members:Array.from({length:n},(_,i)=>({agent:'gemini',role:'<role'+i+'>'}))});
const recover=(r,opts={})=>({action:'recover',nonce:nonce(),id:r.id,confirmed:true,version:r.version,...opts});
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
async function finish(h,id){
 for(let i=0;i<500&&h.busy();i++)await wait(5);
 assert(!h.busy(),'runner did not settle');
 return h.get(id)
}
function directory(t){
 const dir=fs.realpathSync.native(fs.mkdtempSync(p.join(os.tmpdir(),'multi-recover-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return dir
}
function fixture(t){
 const dir=directory(t),log=[],checked=[],replies=new Map(),hooks={epoch:'a'.repeat(32),members:['codex','gemini']};
 const snapshot=id=>p.join(dir,'sessions-v2',id+'.json');
 const driver={max:6,name:'Gemini',status:()=>({online:true,model:'test',epoch:hooks.epoch}),
  available:handle=>handle.key!==hooks.expired,
  async run(args){
   const {lane,previous,attemptId}=args,key=previous?.key||digest(attemptId).slice(0,32);
   const stage=hooks.current.get(attemptId),index=log.length;
   const result={route:digest(key).slice(0,8),answer:'<'+stage+'-'+lane+'-'+index+'>',handle:{key},model:'synthetic'};
   log.push({...args,stage,result});
   args.onSent({route:result.route});
   replies.set(attemptId,result);
   if(hooks.run)await hooks.run(args,result,stage);
   return result
  },
  recheck(args){
   checked.push(args);return hooks.recheck?.(args,replies.get(args.attemptId))||null
  }
 };
 hooks.current=new Map();
 const open=(path=dir)=>createSessions({dir:path,project:'home',summary:()=>({members:hooks.members}),adapters:{gemini:driver},
  memory:()=>'<private-memory>',preference:()=>'<private-preference>',
  beforeDispatch:(m,r)=>hooks.before?.(m,r),
  transfers:{
   validate:b=>hooks.validate?.(b)||[],
   prepare:(r,m)=>{
    hooks.current.set(m.attemptId,m.stage);
    return hooks.prepare?.(r,m)
   }
  }});
 const h=open();t.after(()=>h.close());
 return {dir,snapshot,open,log,hooks,h,checked}
}
test('C draft is interrupted before dispatch, then only that draft is sent on the original run and nonce',async t=>{
 const {h,hooks,log,snapshot,open,checked}=fixture(t);
 hooks.before=m=>!(m.stage==='draft'&&m.member==='Gemini C');
 const b={...start(),withMemory:true},r=await finish(h,h.submit(b).id);
 assert.equal(r.status,'error');assert.equal(r.calls,3);assert.equal(r.received,3);
 assert.equal(r.confirmed,3);assert.equal(r.uncertain,0);assert.equal(r.minimumBudget,11);
 assert.equal(r.needsHandoff,false);assert.equal(r.recoverable,true);
 assert.deepEqual(r.missing,[{member:'Gemini C',stage:'draft',status:'error'}]);
 assert.deepEqual(log.map(a=>a.stage+a.lane),['planA','draftA','draftB']);
 assert.equal(read(snapshot(r.id)).run.messages[3].attemptId,undefined);
 h.close();hooks.before=undefined;
 const restart=open();
 assert.equal(restart.get('request/'+b.nonce).version,r.version);
 assert.throws(()=>restart.submit(recover(r,{confirmed:false})),/明确确认/);
 assert.throws(()=>restart.submit(recover(r,{version:r.version-1})),/最新回执/);
 assert.equal(log.length,3);
 const op=recover(r),receipt=restart.submit(op);
 assert.equal(receipt.id,r.id);assert.equal(restart.submit(op).version,receipt.version);
 assert.throws(()=>restart.submit({...op,budget:12}),/编号/);
 const out=await finish(restart,r.id);
 assert.equal(out.status,'done',out.error);assert.equal(out.calls,11);assert.equal(out.confirmed,11);
 assert.equal(out.received,11);assert.deepEqual(out.missing,[]);assert.equal(checked.length,0);
 assert.equal(out.messages.length,11);assert.equal(log[3].stage,'draft');assert.equal(log[3].lane,'C');
 assert.equal(log.length,11);assert.equal(new Set(log.map(x=>x.attemptId)).size,11);
 assert.equal(log.filter(x=>!x.previous).length,3);
 assert.deepEqual(out.messages.slice(0,3),r.messages.slice(0,3));
 assert.equal(restart.get('request/'+op.nonce).id,r.id);
 const raw=JSON.stringify([out,restart.list()]);
 for(const hidden of [op.nonce,b.nonce,hooks.epoch,'<private-preference>','<private-memory>',...log.flatMap(x=>[x.result.handle.key,x.attemptId])])assert(!raw.includes(hidden),hidden);
 restart.close();
 const third=open();assert.equal(third.get('request/'+op.nonce).id,r.id);
 assert.equal(third.submit(op).status,'done');assert.equal(log.length,11);third.close()
});
test('after an actual sent attempt, the same live handle is retried once only with explicit extra budget',async t=>{
 const {h,hooks,log,open,checked,snapshot}=fixture(t);
 hooks.run=(a,x,stage)=>{if(a.lane==='C'&&stage==='review')throw Error('timeout')};
 const failed=await finish(h,h.submit(start()).id);
 assert.equal(failed.calls,7);assert.equal(failed.confirmed,7);assert.equal(failed.received,6);
 assert.equal(failed.uncertain,1);assert.equal(failed.minimumBudget,12);
 assert.equal(failed.needsHandoff,false);
 const prev=log[6],disk=read(snapshot(failed.id)).run;
 assert.equal(disk.messages[6].attemptId,prev.attemptId);
 assert.equal(disk.messages[6].previous.key,prev.previous.key);
 assert.throws(()=>h.submit(recover(failed)),/预算/);assert.equal(log.length,7);
 assert.equal(checked.length,1);
 hooks.run=null;h.close();const next=open();
 const out=await finish(next,next.submit(recover(failed,{budget:12})).id);
 assert.equal(out.status,'done',out.error);
 assert.equal(log[7].lane,'C');assert.equal(log[7].stage,'review');
 assert.equal(log[7].previous.key,prev.previous.key);assert.notEqual(log[7].attemptId,prev.attemptId);
 assert.equal(out.calls,12);assert.equal(out.messages.length,11);assert.equal(out.received,11);assert.equal(out.confirmed,12);
 assert.equal(out.uncertain,1);assert.equal(checked.length,2);assert.equal(checked[1].epoch,hooks.epoch);
 assert.equal(checked[1].attemptId,prev.attemptId);assert.deepEqual(checked[1].previous,prev.previous);
 assert.equal(read(snapshot(failed.id)).run.attempts[0].attemptId,prev.attemptId);
 next.close();const third=open();assert.equal(third.get(out.id).calls,12);third.close()
});
test('expired conversations need opt-in, use only their own completed work and preserve original message IDs',async t=>{
 const {h,hooks,log,open}=fixture(t);
 hooks.before=m=>!(m.stage==='review'&&m.member==='Gemini C');
 const r=await finish(h,h.submit(start()).id);
 const before=r.messages.slice(0,6);
 hooks.epoch='b'.repeat(32);hooks.before=null;h.close();
 const next=open();
 assert.equal(next.get(r.id).needsHandoff,true);
 assert.throws(()=>next.submit(recover(r)),/授权新会话/);
 assert.equal(log.length,6);
 const out=await finish(next,next.submit(recover(r,{handoff:true})).id);
 assert.equal(out.status,'done',out.error);assert.deepEqual(out.messages.slice(0,6),before);
 const fresh=log.slice(6).filter(a=>!a.previous);
 assert.deepEqual(fresh.map(a=>a.lane),['C','A','B']);
 for(const [i,m] of out.members.entries()){
  assert.deepEqual(m.previousSessions,[r.members[i].session]);
  const a=fresh.find(x=>x.lane==='ABC'[i]);
  for(const q of ['<original>','<role'+i+'>',...before.filter(x=>x.member===m.label).map(x=>x.answer)])assert(a.question.includes(q),q);
  assert(!a.question.includes('<private-memory>'));assert(!a.question.includes(r.members[i].session))
 }
 assert(!fresh[0].question.includes(before[2].answer));
 next.close();const third=open();assert.deepEqual(third.get(out.id).members,out.members);third.close()
});
test('recheck captures delayed verified replies without dispatch or automatic continuation of dependents',async t=>{
 const {h,hooks,log,checked}=fixture(t);
 hooks.run=(a,x,stage)=>{if(stage==='draft'&&a.lane!=='A')throw Error('no ack')};
 const failed=await finish(h,h.submit(start()).id);
 hooks.recheck=(a,x)=>a.lane==='B'?x:null;
 const partly=h.submit({action:'recheck',id:failed.id});
 assert.equal(partly.received,3);assert.equal(partly.status,'error');assert.equal(partly.uncertain,1);
 assert.equal(partly.missing[0].member,'Gemini C');assert.equal(log.length,4);assert.equal(checked.length,2);
 assert.throws(()=>h.submit(recover(failed,{budget:13})),/最新回执/);
 hooks.recheck=(a,x)=>x;hooks.run=null;
 const done=await finish(h,h.submit(recover(partly)).id);
 assert.equal(done.status,'done',done.error);assert.equal(done.uncertain,0);assert.equal(done.calls,11);
 assert.equal(checked.length,3);assert.equal(log[4].stage,'review')
});
test('an abrupt exit leaves exact attempt IDs on disk, no auto-replay, late final receipt satisfies recover',async t=>{
 const {h,hooks,snapshot,open,log}=fixture(t);
 let capture,release;
 const waitForCompletion=new Promise(resolve=>{release=resolve});
 hooks.run=async a=>{if(a.lane==='B')await waitForCompletion};
 const {id}=h.submit(start('ask',2));
 await wait(12);
 capture=read(snapshot(id));assert.equal(capture.run.messages[0].status,'done');assert.equal(capture.run.messages[1].status,'sent');
 assert.equal(capture.run.messages[1].attemptId,log[1].attemptId);
 h.close();release();await wait(3);
 fs.writeFileSync(snapshot(id),JSON.stringify(capture));
 const restart=open(),r=restart.get(id);assert.equal(r.status,'stopped');assert.equal(r.uncertain,1);
 assert.equal(log.length,2);hooks.recheck=(a,x)=>x;
 const request=recover(r),out=restart.submit(request);
 assert.equal(out.status,'done');assert.equal(out.received,2);assert.equal(out.uncertain,0);
 assert.equal(restart.get('request/'+request.nonce).id,id);assert.equal(log.length,2);
 restart.close()
});
test('a changed project roster, archived scope, untrusted late receipt or stale version cannot trigger a dispatch',async t=>{
 const {h,hooks,log}=fixture(t);
 hooks.run=()=>{throw Error('timeout')};
 const r=await finish(h,h.submit(start('ask',1)).id),b=recover(r,{budget:2,handoff:true});
 hooks.members=['codex'];assert.throws(()=>h.submit(b),/成员/);
 hooks.members.push('gemini');hooks.recheck=(a,x)=>({...x,route:'deadbeef'});
 assert.throws(()=>h.submit(b),/原回执/);assert.equal(log.length,1);
 assert.equal(h.get(r.id).status,'error');assert.equal(h.get('request/'+b.nonce).found,false);
 assert.throws(()=>h.submit({...start('ask',1),beforeDispatch:true}),/未知字段/)
});
test('files stay bound to the run, full-read evidence is required only on a fresh seat and private metadata is not returned',async t=>{
 const {h,hooks,open,log}=fixture(t),file={id:'f-1111111111111111',name:'notes.txt',kind:'text',size:3,sha256:digest('abc')};
 const output={...file,id:'f-2222222222222222'};
 hooks.validate=()=>[{...file,source:'<PRIVATE-PATH>'}];
 hooks.prepare=(r,m)=>({id:m.attemptId});
 hooks.run=(a,result,stage)=>{
  assert.equal(a.transfer.id,a.attemptId);
  if(!a.previous)result.evidence={verified:true,pages:2};
  if(!['plan','review'].includes(stage))result.outputs=[{...output,token:'<PRIVATE-TOKEN>'}];
  result.tool='test'
 };
 hooks.before=m=>!(m.member==='Gemini C'&&m.stage==='draft');
 const b={...start(),fileIds:[file.id],requireFull:true,deliver:true,handoff:true};
 assert.throws(()=>h.submit({...b,nativeImage:true}));
 assert.throws(()=>h.submit({...b,deliver:false}));
 const r=await finish(h,h.submit(b).id);
 assert(h.usingFile(file.id)&&h.usingFile(output.id));
 assert.deepEqual(r.inputs,[file]);assert.equal(r.messages[0].evidence.pages,2);
 assert.deepEqual(r.messages[1].outputs,[output]);assert.equal(r.messages[1].tool,'test');
 assert(!JSON.stringify(r).includes('<PRIVATE-'));
 h.close();hooks.before=null;
 const next=open(),out=await finish(next,next.submit(recover(r)).id);
 assert.equal(out.status,'done',out.error);assert.equal(log.length,11);
 assert(!next.usingFile(file.id));assert.equal(out.messages.filter(m=>m.evidence).length,3);
 next.close()
});
test('read-only v1 migration overlays just the changed run and never rewrites unrelated task snapshots',async t=>{
 const {h,open,snapshot,log,hooks}=fixture(t);
 const first=start('ask',1),r=await finish(h,h.submit(first).id);
 const {run,seats}=read(snapshot(r.id));
 for(const k of ['version','attempts','operations','inputs'])delete run[k];
 for(const m of run.messages)for(const k of ['dispatchAt','attemptId','epoch','outputs'])delete m[k];
 const path=directory(t),old=p.join(path,'sessions.json');
 fs.writeFileSync(old,JSON.stringify({v:1,project:'home',runs:[run],seats}));
 const before=fs.readFileSync(old),original=fs.statSync(old);
 const next=open(path);
 assert.equal(next.get('request/'+first.nonce).status,'done');
 assert(!fs.existsSync(p.join(path,'sessions-v2')));
 const follow=await finish(next,next.submit({...start('ask',1),from:r.id}).id);
 assert.equal(follow.status,'done');assert.equal(log[1].previous.key,log[0].result.handle.key);
 const current=p.join(path,'sessions-v2',follow.id+'.json'),stamp=fs.statSync(current),bytes=fs.readFileSync(current);
 hooks.before=()=>false;
 const extra=await finish(next,next.submit(start('ask',1)).id);
 assert.equal(extra.status,'error');
 assert.deepEqual(fs.readFileSync(current),bytes);assert.equal(fs.statSync(current).ino,stamp.ino);
 next.close();
 const reopened=open(path);
 assert.equal(reopened.list().runs.length,3);assert.equal(reopened.get(follow.id).status,'done');
 reopened.submit({action:'archive',id:extra.members[0].session});reopened.close();
 assert.deepEqual(fs.readFileSync(old),before);assert.equal(fs.statSync(old).ino,original.ino);
 assert(!fs.existsSync(p.join(path,'sessions-v2',r.id+'.json')))
});
test('stale or linked snapshots and redirected directories are rejected without dispatch or overwriting files',async t=>{
 const {h,open,dir,snapshot,log}=fixture(t),r=h.submit(start('ask',1));
 const file=snapshot(r.id),before=fs.readFileSync(file);
 fs.appendFileSync(file,' ');
 assert.throws(()=>h.submit({action:'pause',id:r.id}),/保存异常/);
 await wait(3);assert.equal(log.length,0);assert.equal(fs.readFileSync(file,'utf8'),before.toString()+' ');
 assert.throws(()=>open(),/记录或目录异常/);
 fs.writeFileSync(file,before);fs.linkSync(file,p.join(dir,'linked'));
 assert.throws(()=>open(),/记录或目录异常/);
 const path=directory(t),elsewhere=directory(t);
 fs.symlinkSync(elsewhere,p.join(path,'sessions-v2'),process.platform==='win32'?'junction':'dir');
 assert.throws(()=>open(path),/记录或目录异常/);
 assert.deepEqual(fs.readdirSync(elsewhere),[])
});
test('transient Windows sharing locks retry only the verified local rename',async t=>{
 const {h,dir,log}=fixture(t),rename=fs.renameSync;
 let count=0;
 t.mock.method(fs,'renameSync',(from,to)=>{
  if(p.dirname(to)===p.join(dir,'sessions-v2')&&count++<2)throw Object.assign(Error('sharing violation'),{code:'EPERM'});
  return rename(from,to)
 });
 const out=await finish(h,h.submit(start('ask',1)).id);
 assert.equal(out.status,'done',out.error);assert.equal(log.length,1);assert.equal(out.calls,1);
 assert(count>2)
});
test('a connector can expire one seat without rotating its epoch, only that seat needs an authorized handoff',async t=>{
 const {h,hooks,open,log}=fixture(t);
 hooks.run=(a,x,stage)=>{
  if(a.lane==='C'&&stage==='review')throw Object.assign(Error('expired'),{expiredSession:true})
 };
 const failed=await finish(h,h.submit(start()).id);
 assert.equal(failed.needsHandoff,true);assert.equal(failed.calls,7);
 const previous=failed.members[2].session;
 h.close();hooks.run=null;
 const next=open();
 assert.equal(next.list().sessions.find(s=>s.id===previous).status,'expired');
 assert.throws(()=>next.submit(recover(failed,{budget:12})),/授权新会话/);
 assert.equal(log.length,7);
 const result=await finish(next,next.submit(recover(failed,{budget:12,handoff:true})).id);
 assert.equal(result.status,'done',result.error);
 assert.deepEqual(result.members.slice(0,2),failed.members.slice(0,2));
 assert.deepEqual(result.members[2].previousSessions,[previous]);
 assert.deepEqual(log.slice(7).filter(x=>!x.previous).map(x=>x.lane),['C']);
 assert(log[7].question.includes('<original>')&&log[7].question.includes(log[3].result.answer));
 next.close()
});
