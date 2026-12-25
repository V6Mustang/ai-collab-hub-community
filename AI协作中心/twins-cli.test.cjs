'use strict';
// All requests are in memory. No live hub, credentials, saved chats or models.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {run,requestKey}=require('./twins-cli.cjs');
const origin='http://127.0.0.1:48733',key='a'.repeat(64),project='p-0123456789abcdef';
const rootHash=createHash('sha256').update(__dirname.toLowerCase()).digest('hex');
const first='g-1111111111111111',second='g-2222222222222222',requestId='Demo0123';
const open=['open','--a','问题甲','--b','问题乙','--request-id',requestId];
const query=['result','--request-id',requestId];
const receipt=(id,body)=>({
 id,...(body.parent?{parent:body.parent}:{}),createdAt:'2026-12-13T08:00:00.000Z',
 lanes:['A','B'].filter(l=>body[l.toLowerCase()]).map(lane=>({lane,question:body[lane.toLowerCase()],status:'waiting'})),
 canContinue:false
});
function mock(space='home'){
 const calls=[],posted=[],records=new Map(),base='/api/p/'+space+'/';
 const f={base,calls,posted,records};
 const request=async(url,opts)=>{
  const path=new URL(url).pathname;
  calls.push({url,...opts});
  const res=(data,status=200)=>({url,ok:status>=200&&status<300,status,json:async()=>structuredClone(data)});
  if(path==='/health')return res({app:'ai-studio-v21',rootHash});
  if(path===base+'agent')return res({key});
  if(path.startsWith(base+'twins/'))return res(records.get(path.split('/').pop())||{found:false});
  if(path!==base+'twins')throw Error('Unexpected path');
  const entries=[...records.values()].reverse();
  if(opts.method==='GET')return res({online:true,model:'Gemini',entries});
  const body=JSON.parse(opts.body);
  posted.push(body);
  if(body.action==='stop'){
   const old=entries.find(row=>row.id===body.id);
   for(const item of old.lanes)item.status='stopped';
   return res(old);
  }
  const row=receipt(records.size?second:first,body);
  records.set(body.nonce,row);
  return res(row,201);
 };
 f.run=(args,intercept)=>run(args,{project:space,request:intercept?
  async(url,opts)=>intercept(await request(url,opts),opts):request});
 return f;
}
test('offline help, strict grammar, project and UTF-16 validation before any lookup',async()=>{
 const f=mock();
 assert.ok((await f.run(['help'])).help.length);
 for(const args of [
  ['--url','http://other'],['constructor'],['result'],['result',first,...query.slice(1)],
  ['result','g-../id'],['status','--project','home'],['stop'],['stop',first,'--a','x'],
  ['continue',first,...query.slice(1)],['continue','g-XYZ','--b','x',...query.slice(1)],
  ['open','--b','x',...query.slice(1)],open.slice(0,5),[...open,'--a','重复'],[...open,'--url','http://other'],
  ...[' ','🚀'.repeat(600)+'x','\ud800','a\0b','--b',''].map(s=>open.with(2,s)),
  ...['7Shortx','abc_de-f','a'.repeat(49),'编号01234567','12345678\n'].map(s=>open.with(-1,s))
 ])await assert.rejects(f.run(args),{code:'INVALID_ARGUMENT'});
 assert.equal(f.calls.length,0);
 const bad=mock('home/../../api');
 await assert.rejects(bad.run(open),{code:'INVALID_ARGUMENT'});
 assert.equal(bad.calls.length,0);
});
test('request ID is stable across restarts and gets the UUID v4 version/variant bits',()=>{
 assert.equal(requestKey(requestId),'6f4c032d-0053-4cd1-98bc-ea4f03c63782');
 assert.match(requestKey('A'.repeat(48)),/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.notEqual(requestKey('demo0123'),requestKey(requestId));
});
test('only a single project-scoped POST gets a token, no poll or question in the acknowledgement',async()=>{
 const f=mock(project),a='🚀'.repeat(600),nonce=requestKey(requestId);
 const ack=await f.run(open.with(2,a));
 assert.equal(ack.id,first);assert.equal(ack.next,'result '+first);assert.equal(ack.requestId,requestId);
 assert.deepEqual(ack.lanes,[{lane:'A',status:'waiting'},{lane:'B',status:'waiting'}]);
 assert.doesNotMatch(JSON.stringify(ack),/问题乙|🚀|aaaaaaa/);
 assert.deepEqual(f.posted,[{action:'open',a,b:'问题乙',nonce}]);
 assert.deepEqual(f.calls.map(r=>r.url),['/health',f.base+'twins/'+nonce,f.base+'agent',f.base+'twins'].map(p=>origin+p));
 for(const {headers,method,redirect} of f.calls){
  assert.equal(headers.Origin,origin);assert.equal(headers['X-AI-Hub-Panel'],'2');
  assert.equal(headers['X-AI-Hub-Token'],method==='POST'?key:undefined);
  assert.equal(redirect,'error');
 }
 assert.equal(f.calls.at(-1).headers['Content-Type'],'application/json');
});
test('matches server trimming before replay, preserves internal newlines and checks raw length',async()=>{
 const f=mock();
 await assert.rejects(f.run(open.with(2,' '+'x'.repeat(1200))),{code:'INVALID_ARGUMENT'});
 assert.equal(f.calls.length,0);
 const ack=await f.run(open.with(2,' \n问题\n  甲 \t').with(4,' 问题乙 '));
 assert.equal(f.posted[0].a,'问题\n  甲');assert.equal(f.posted[0].b,'问题乙');
 assert.deepEqual(await f.run(open.with(2,'问题\n  甲')),ack);
 assert.equal(f.posted.length,1);
});
test('read-only results preserve all answers while list/status omit content, credentials and unrelated records',async()=>{
 const f=mock(),row=receipt(first,{a:'问题甲',b:'问题乙'}),answer='完整回复'.repeat(4000);
 Object.assign(row.lanes[0],{status:'done',answer,model:'Gemini',route:'A',privateKey:key});
 Object.assign(row.lanes[1],{status:'error',error:'连接中断'});
 row.secret=key;
 f.records.set(requestKey(requestId),row);
 f.records.set(requestKey('Other123'),receipt(second,{parent:first,b:'另一条追问'}));
 const status=await f.run(['status']),list=await f.run(['list']);
 assert.deepEqual(status,{project:'home',online:true,model:'Gemini',count:2});
 assert.deepEqual(list.entries.map(r=>r.id),[second,first]);
 assert.doesNotMatch(JSON.stringify([list,status]),/问题|完整回复|另一条|aaaaaaa/);
 const result=await f.run(['result',first]);
 assert.equal(result.lanes[0].answer,answer);assert.equal(result.lanes[1].error,'连接中断');
 assert.doesNotMatch(JSON.stringify(result),/另一条|aaaaaaa/);
 assert.deepEqual(await f.run(query),{...result,requestId});
 await assert.rejects(f.run(['result','g-3333333333333333']),{code:'NOT_FOUND'});
 await assert.rejects(f.run(query.with(-1,'Other999')),{code:'NOT_FOUND'});
 assert.ok(f.calls.every(c=>c.method==='GET'&&!c.url.endsWith('/agent')));
});
test('continue supports either or both lanes, binds parent and rejects changed requests',async()=>{
 for(const flags of [['--a','继续甲'],['--b','继续乙'],['--a','继续甲','--b','继续乙']]){
  const f=mock(),args=['continue',first,...flags,'--request-id','Follow01'];
  await f.run(open);const result=await f.run(args);
  assert.equal(result.id,second);assert.equal(result.parent,first);
  assert.deepEqual(f.posted[1],{action:'continue',parent:first,nonce:requestKey('Follow01'),
   ...(flags.includes('--a')?{a:'继续甲'}:{}),...(flags.includes('--b')?{b:'继续乙'}:{})});
  assert.deepEqual(await f.run(args),result);
  for(const modified of [args.with(1,'g-3333333333333333'),args.with(3,'改动'),args.with(-1,requestId),open.with(2,'改动')])
   await assert.rejects(f.run(modified),{code:'REQUEST_CONFLICT'});
  assert.equal(f.posted.length,2);
 }
});
test('lost acknowledgement and untrusted POST responses never cause an automatic retry',async()=>{
 for(const mode of ['drop','malformed','different','redirect','timeout','server']){
  const f=mock();
  await assert.rejects(f.run(open,(res,opts)=>{
   if(opts.method!=='POST')return res;
   if(mode==='drop')throw Error('private '+key);
   if(mode==='malformed')return {...res,json:async()=>{throw Error('private '+key)}};
   if(mode==='different')return {...res,json:async()=>receipt(first,{a:'x',b:'y'})};
   if(mode==='redirect')return {...res,url:'http://other/'};
   return {...res,ok:false,status:mode==='timeout'?408:500};
  }),err=>{
   assert.equal(err.code,'RECEIPT_UNKNOWN');assert.equal(err.dispatchKnown,false);
   assert.equal(err.next,query.join(' '));assert.equal(err.requestId,requestId);
   assert.doesNotMatch(err.message,/private|aaaaaaa/);return true;
  });
  assert.equal(f.posted.length,1);
  assert.equal((await f.run(query)).id,first);
  assert.equal((await f.run(open)).id,first);
  assert.equal(f.posted.length,1);
 }
});
test('wrong installation, redirects, lookup failures, malformed receipts and invalid auth all block submission',async()=>{
 for(const [part,patch,code] of [
  ['/health',{json:async()=>({app:'ai-studio-v21',rootHash:'other'})},'WRONG_INSTALL'],
  ['/health',{redirected:true},'INVALID_RECEIPT'],['/agent',{json:async()=>({key:'bad'})},'INVALID_RECEIPT'],
  ['/twins/',{ok:false,status:404},'NOT_FOUND'],['/twins/',{ok:false,status:500},'UNAVAILABLE'],
  ['/twins/',{json:async()=>({})},'INVALID_RECEIPT'],['/twins/',{json:async()=>({found:false,id:first})},'INVALID_RECEIPT']
 ]){
  const f=mock();
  await assert.rejects(f.run(open,res=>res.url.includes(part)?{...res,...patch}:res),{code});
  assert.equal(f.posted.length,0);
 }
});
test('stop targets the given ID only, with read-only verification after an ambiguous response',async()=>{
 const f=mock(),args=['stop',first];
 await f.run(open);
 const stopped=await f.run(args);
 assert.ok(stopped.lanes.every(row=>row.status==='stopped'));
 assert.deepEqual(f.posted[1],{action:'stop',id:first});
 const lost=mock();await lost.run(open);
 await assert.rejects(lost.run(args,(res,opts)=>opts.method==='POST'?{...res,json:async()=>({id:second})}:res),
  {code:'RECEIPT_UNKNOWN',next:'result '+first,dispatchKnown:false});
 assert.equal((await lost.run(['result',first])).lanes[0].status,'stopped');
 assert.equal(lost.posted.length,2);
});
