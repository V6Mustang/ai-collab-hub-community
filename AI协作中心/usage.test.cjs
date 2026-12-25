'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const usage=require('./usage.cjs'),Peer=require('./codex-peer.cjs');
test('meter: repeated subject and exact lines only for the same agent in this flow',()=>{
 const queue={get:agent=>({topic:'题',inputs:{[agent]:'重复\nABCD'},jobs:[{agent,instruction:'a',startedAt:'time',text:'回答'}]})};
 const steps=['codex','claude','codex'].map(agent=>({agent,taskId:agent}));
 assert.deepEqual(usage.flow({steps},queue).steps.map(s=>s.textEstimate.repeat),[0,0,4]);
 assert.deepEqual(usage.task(queue.get('claude')).jobs[0].textEstimate,{input:5,context:3,output:2,repeat:0});
 assert.deepEqual(usage.flow({id:1},queue),{id:1})
});
test('meter: exact peer thread and turn, reject invalid or unrelated totals',()=>{
 const events=[],peer=Object.assign(Object.create(Peer.prototype),{hub:true,thread:'th',active:{id:'current'},log:(k,u)=>events.push([k,u])});
 function emit(turnId,threadId,cachedInputTokens){
  peer.onmsg({method:'thread/tokenUsage/updated',params:{turnId,threadId,tokenUsage:{total:{inputTokens:14,outputTokens:9,cachedInputTokens}}}})
 }
 emit('other','th',6);emit('current','else',6);emit('current','th',15);emit('current','th',6);
 assert.deepEqual(events,[['codex.usage',{input:14,output:9,cached:6}]])
});
