'use strict';
// Inspect only synthetic in-memory requests. No model, connector or server.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Flows}=require('./autonomy.cjs');
const {createRules}=require('./harness.cjs');
const {voiceCue,presets}=require('./personas.cjs');
const agents=['codex','claude','gemini'];
const topic='Please answer in French and explain the steps in detail.';
function fixture(overrides={}){
 let submitted;
 const host={records:new Map(),get(id){return this.records.get(id)},save(){},advance(){},view:x=>x,
  relayReady:()=>true,relay:{resolve:ids=>{assert.deepEqual(ids,[]);return []}},
  queue:{checkMembers(){},request(){},create(input){submitted=input;return {id:'stub'}}}};
 const start=(extra={})=>Flows.prototype.start.call(host,{nonce:'a'.repeat(32),lead:'codex',budget:7,agents,topic,...overrides,...extra});
 const dispatch=(r,kind)=>{
  const s=kind==='plan'?r.steps[0]:{agent:'codex',key:'c'+(r.steps.length+1),kind,brief:'Check the plan',needs:[]};
  if(kind!=='plan')r.steps.push(s);
  Flows.prototype.dispatch.call(host,r,s,r.steps);
  assert.equal(submitted.topic,r.topic);
  return submitted.instructions.codex;
 };
 return {start,dispatch,host}
}
const forbidden=/严格离线|禁止联网|不能.*外部工具|只依据所附材料|约180字|简洁中文|strictly offline|in English|no tool calls|about 80 words/i;
test('group and auto let the user choose language and detail, separating native defaults from hub opt-ins',()=>{
 for(const lang of ['zh','en'])for(const mode of ['chat','auto'])for(const search of [false,true])for(const handoff of [false,true]){
  const {start,dispatch}=fixture({lang,mode,search,handoff});
  const r=start();
  if(mode==='auto'){
   const plan=dispatch(r,'plan');
   assert.match(plan,/"steps".*"agent".*"brief".*"needs"/);
   assert.equal(plan.includes('"query"'),search);
   assert.equal(plan.includes('"to"'),handoff);
   assert.doesNotMatch(plan,forbidden)
  }
  const work=dispatch(r,'work');
  assert.doesNotMatch(work,forbidden);
  assert.match(work,/语言|language/);
  assert.equal(work.includes('[SEARCH]'),search);
  assert.equal(work.includes('[FILE:'),handoff);
  assert.equal(work.includes('[SEND:'),handoff);
  assert.doesNotMatch(work,/\[S1\]/);
  if(mode==='chat'){
   assert.match(work,/\[PASS\].*\[AGREE\]/);
   if(!handoff&&!search)assert.ok(work.length<(lang==='zh'?125:250))
  }else assert.ok(work.includes('Check the plan'));
  const summary=dispatch(r,'final');
  assert.match(summary,/语言|language/);
  assert.doesNotMatch(summary,forbidden);
  assert.doesNotMatch(summary,/\[S1\]|\[SEARCH\]|\[FILE:|搜索|附件|search|attachment/i);
 }
});
test('explicit offline topic conflicts fail before dispatch, default and existing idempotent receipts are preserved',()=>{
 for(const mode of ['chat','auto'])for(const prefix of ['[offline]','【禁止联网】']){
  const f=fixture({mode,topic:prefix+topic});
  f.host.queue.checkMembers=()=>assert.fail('Validation must run before queue access');
  assert.throws(()=>f.start({search:true}),/禁止联网/);
  if(mode==='auto')assert.throws(()=>f.start({web:true,urls:['https://example.org/']}),/禁止联网/);
  f.host.queue.checkMembers=()=>{};
  const r=f.start();assert.equal(r.topic,prefix+topic);
  f.host.queue.checkMembers=()=>assert.fail('Unexpected second dispatch');
  assert.equal(f.start().id,r.id)
 }
});
test('standard tasks omit image boilerplate, preserve user preferences, and keep persona cues optional and compact',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hub-prompt-'));
 t.after(()=>{const file=path.join(tmp,'harness-rules.json');if(fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(tmp)});
 const rules=createRules(tmp);
 assert.equal(rules.prompt(),'');assert.equal(rules.prompt('standard'),'');
 assert.match(rules.prompt('image'),/Nano Banana/);
 rules.save({enabled:true,custom:'明确出处'});
 assert.match(rules.prompt('standard'),/明确出处/);
 assert.doesNotMatch(rules.prompt('standard'),/生图|Nano Banana|SVG/);
 rules.save({enabled:false,custom:'明确出处'});
 assert.equal(rules.prompt('standard'),'');assert.equal(rules.prompt('image'),'');
 assert.throws(()=>rules.validate('image',['gemini'],{}),/已关闭/);
 for(const id of agents){
  const cue=voiceCue(id);
  assert.ok(cue.includes(presets[id].voice)&&cue.includes(presets[id].nickname));
  assert.ok(!cue.includes(presets[id].traits)&&cue.length<=90)
 }
});
