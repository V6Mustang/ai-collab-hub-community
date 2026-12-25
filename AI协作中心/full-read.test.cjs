'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {IncompleteMaterial}=require('./queue.cjs');
const {preflight,validEvidence,PAGE,BUDGET}=require('./full-read.cjs');
const file=(text,overrides={})=>({name:'资料.txt',kind:'text',text,truncated:false,...overrides});
const request={agent:'codex',requireFull:true};
const blocked=e=>e instanceof IncompleteMaterial&&e.blockedBeforeDispatch===true&&e.report.startsWith('【材料不全】');
test('disabled strict checks leave normal requests untouched',()=>{
 assert.deepEqual(preflight({agent:'claude',files:[null]}),{neededPages:0,budget:BUDGET,evidence:[]});
});
test('only intact, explicitly untruncated attachments are admissible',()=>{
 for(const files of [[],[file('')],[file(' \r\n')],[file('a\0b')],[file('a\ud800b')],[file('x',{truncated:true})],
  [file('x',{truncated:undefined})],[file('y',{kind:'image'})],[file('z',{kind:'metadata'})],Array(7).fill(file('a')),
  [file('字'.repeat(260000)),file('b')]]){
  assert.throws(()=>preflight({...request,files}),blocked)
 }
 const text='前'+'🐳'.repeat(129999)+'尾';
 const plan=preflight({...request,files:[file(text)]});
 assert.deepEqual(plan.evidence,[{source:'file',index:1,mode:'inline',bytes:Buffer.byteLength(text)}]);
 assert.ok(validEvidence(plan.evidence,'codex'))
});
test('metadata-only estimates never issue evidence for unresolved files or accept impossible budgets',()=>{
 const input={name:'x.txt',size:PAGE*BUDGET,sha256:'f'.repeat(64)};
 const opts={...request,relay:{inputs:[input]}};
 const conditional=preflight(opts);
 assert.ok(conditional.pending);assert.deepEqual(conditional.evidence,[]);
 assert.equal(conditional.neededPages,BUDGET);
 assert.throws(()=>preflight({...opts,verify:true}),blocked);
 assert.throws(()=>preflight({...opts,agent:'gemini'}),blocked);
 for(const changes of [{size:PAGE*BUDGET+1},{size:0},{sha256:''},{name:'x.png'},{name:'../test.md'}])
  assert.throws(()=>preflight({...request,relay:{inputs:[{...input,...changes}]}}),blocked)
});
test('full-v1 uses a whole-file packing when greedily moving largest files would overflow context',()=>{
 const files=[file('a'.repeat(95000)),file('b'.repeat(95000)),file('c'.repeat(5000))];
 const plan=preflight({...request,agent:'claude',files,context:'d'.repeat(155000)});
 assert.equal(plan.files.length,1);assert.equal(plan.files[0].text.length,95000);
 assert.ok(plan.context.includes(files[2].text));assert.equal(plan.evidence.length,3);
 assert.ok(validEvidence(plan.evidence,'claude'));
 assert.throws(()=>preflight({...request,agent:'gemini',files,context:'d'.repeat(200000)}),blocked)
});
test('evidence cannot mix transports, include local paths, skip inputs or exceed byte limits',()=>{
 const inline={source:'file',index:1,mode:'inline',bytes:91};
 const pages={source:'workspace',index:1,mode:'pages',bytes:100000};
 const direct={...inline,mode:'full-v1'};
 assert.ok(validEvidence([inline,pages],'codex'));assert.ok(validEvidence([direct],'gemini'));
 assert.ok(!validEvidence([direct],'codex'));assert.ok(!validEvidence([inline],'claude'));
 for(const list of [null,[],[inline,inline],[pages,inline],[direct,pages],[{...inline,path:'test'}],
  [{...inline,mode:'pages'}],[{...pages,index:2}],[{...pages,bytes:PAGE*BUDGET+1}],[{...pages,bytes:0}],new Array(1)])
  assert.ok(!validEvidence(list))
});
test('combined evidence respects shared limits after a restart, including unsplittable documents',()=>{
 const pair=(mode,source,bytes)=>[1,2].map(index=>({index,mode,source,bytes}));
 assert.equal(validEvidence(pair('inline','file',400000),'codex'),false);
 assert.equal(validEvidence(pair('inline','workspace',125000),'codex'),false);
 assert.equal(validEvidence(pair('full-v1','workspace',450000),'claude'),false);
 assert.equal(validEvidence(pair('full-v1','file',400000),'gemini'),false);
 assert.equal(validEvidence(pair('inline','file',390000),'codex'),true);
 assert.equal(validEvidence(pair('full-v1','workspace',280000),'claude'),true)
});
