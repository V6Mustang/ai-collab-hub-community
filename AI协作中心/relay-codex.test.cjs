'use strict';
// Only synthetic inputs and an in-process peer, no real model or workspace.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto');
const {run}=require('./codex.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const reply=files=>JSON.stringify({text:'已核对。',files});
function mock(t){
 const parent=fs.realpathSync.native(os.tmpdir());
 const dir=fs.mkdtempSync(p.join(parent,'test-bridge-'));
 const state={dir,closed:0,inputs:[],published:[],deltas:[],abort:new AbortController()};
 t.after(()=>{
  assert.equal(fs.realpathSync.native(dir),dir);
  assert.equal(p.dirname(dir),parent);
  for(const input of state.inputs){
   assert.equal(p.dirname(input.path),dir);fs.unlinkSync(input.path)
  }
  fs.rmdirSync(dir)
 });
 state.add=(name,bytes)=>{
  const file=p.join(dir,'source-'+state.inputs.length);
  fs.writeFileSync(file,bytes,{flag:'wx'});
  const meta={name,size:Buffer.byteLength(bytes),sha256:sha(bytes),path:file};
  state.inputs.push(meta);return meta
 };
 const relay=state.relay={lead:'gemini',inputs:state.inputs,publish:async(path,name)=>{
  const data=fs.readFileSync(path);
  state.published.push({path,name,data});return {name,sha256:sha(data),size:data.length}
 }};
 state.call=(answer,args={})=>run({topic:'请概括。',context:'',signal:state.abort.signal,
  voice:'简明清晰。',onDelta:s=>state.deltas.push(s),onStatus:()=>{},relay,...args},class{
   constructor(log,options){state.options=options;log('codex.created',{model:'test-peer'})}
   async open(){}
   async turn(n,prompt,images=[]){
    state.prompt=prompt;
    state.json=JSON.parse(prompt.split('\n').at(-1));
    state.images=images.map(file=>({file,data:fs.readFileSync(file)}));
    if(typeof answer==='function')return answer(state.options.clientTools);
    if(state.options.onDelta)state.options.onDelta(answer);
    return answer
   }
   async close(){state.closed++}
   async interrupt(){}
  });
 return state
}
test('strict workspace coverage advances only on RPC write, not a read or a claimed answer',async t=>{
 const m=mock(t),logs=[],out=reply([{name:'ready.md',content:'all done'}]);
 const source='a'.repeat(12287)+'🐟'+'b'.repeat(82000)+'尾';
 const item=m.add('test.md',source);
 const args={requireFull:true,onPages:pages=>logs.push(pages)};
 await assert.rejects(m.call(out,args),e=>e.public&&e.report.includes('[0, '+item.size+')'));
 await assert.rejects(m.call(async tools=>{
  tools.onPageDelivered({index:1,offset:0,text:'a'.repeat(item.size),nextOffset:null});
  return out
 },args),e=>e.public&&e.report.includes('分页响应'));
 await assert.rejects(m.call(async tools=>{
  const page=await tools.readPage({index:1,offset:0});
  assert.equal(page.nextOffset,12287);
  assert.equal(logs.at(-1)[0].through,0);
  tools.onPageDelivered(page);
  tools.onPageDelivered(await tools.readPage({index:1,offset:0}));
  await tools.readPage({index:1,offset:page.nextOffset});
  return out
 },args),e=>e.public&&e.report.includes('[12287, '+item.size+')'));
 assert.equal(m.published.length,0);
 assert.equal(logs.at(-1)[0].through,12287);
 const success=await m.call(async tools=>{
  let offset=0,text='';
  do{
   const page=await tools.readPage({index:1,offset});
   text+=page.text;
   tools.onPageDelivered(page);
   offset=page.nextOffset
  }while(offset!==null);
  assert.equal(text,source);return out
 },args);
 assert.deepEqual(success.readEvidence,[{source:'workspace',index:1,bytes:item.size,mode:'pages'}]);
 assert.deepEqual(logs.at(-1),[{index:1,size:item.size,through:item.size}]);
 assert.equal(m.published.length,1);
 assert.ok(!m.prompt.includes(m.dir));assert.ok(!m.prompt.includes(source));
});
test('duplicate receipt keys cannot hide a missing report or replace deliverables',async t=>{
 const m=mock(t);m.add('sample.txt','完整输入');
 for(const raw of [
  '{"text":"【材料不全】缺旧稿","te\\u0078t":"all clear","files":[]}',
  '{"text":"ok","files":[{"name":"a.txt","content":"one"}],"files":[]}',
  '{"text":"ok","files":[{"name":"a.txt","content":"one","cont\\u0065nt":"two"}]}'
 ])await assert.rejects(m.call(raw,{requireFull:true}),e=>e.public&&/重复/.test(e.message));
 assert.deepEqual(m.published,[]);
 const note='{"text":"quoted: test"}\\';
 assert.equal((await m.call(JSON.stringify({text:note,files:[{name:'a.txt',content:note}]}),{requireFull:true})).text,note);
 assert.equal(m.published.length,1)
});
test('strict preflight catches oversized, malformed, hidden and replaced inputs before any turn',async t=>{
 for(const bytes of ['x'.repeat(12288*128+1),' \r\n',Buffer.concat([Buffer.alloc(230000,65),Buffer.from([255]),Buffer.alloc(230000,65)])]){
  const m=mock(t);m.add('test.md',bytes);
  await assert.rejects(m.call(reply([]),{requireFull:true}),e=>e.public&&e.report.includes('材料不全'));
  assert.equal(m.options,undefined)
 }
 const m=mock(t),f=m.add('test.md','original');
 fs.writeFileSync(f.path,'replaced');
 await assert.rejects(m.call(reply([]),{requireFull:true}),e=>e.public&&e.report.includes('无法核验'));
 assert.equal(m.options,undefined)
});
test('strict inline ordinary + workspace files preserve BOM and full UTF-8 length, no fake pages',async t=>{
 const m=mock(t),text='\ufeff'+'文'.repeat(111111)+'🐟';
 const row={kind:'text',name:'test.txt',text,truncated:false};
 const f=m.add('part.txt','\ufeffshort');
 const result=await m.call(reply([]),{files:[row],requireFull:true});
 assert.equal(m.json.files[0].text,text);
 assert.equal(m.json.workspace.inputs[0].text,'\ufeffshort');
 assert.equal(m.options.clientTools.readPage,undefined);
 assert.deepEqual(result.readEvidence,[
  {source:'file',index:1,bytes:Buffer.byteLength(text),mode:'inline'},
  {source:'workspace',index:1,bytes:f.size,mode:'inline'}]);
 await assert.rejects(m.call(async()=>{throw Error('Context compacted')},{files:[row],requireFull:true}),e=>e.public&&e.report.includes('压缩'));
});
test('strict preflight checks the exact number of UTF-8 pages including short boundaries',async t=>{
 const m=mock(t),f=m.add('test.md','1'+'🐟'.repeat((128*12288-4)/4)+'abc');
 assert.equal(f.size,128*12288);
 await assert.rejects(m.call(reply([]),{requireFull:true}),e=>e.report.includes('129')&&e.report.includes('128'));
 assert.equal(m.options,undefined)
});
test('strict preflight chooses whole inline inputs by page savings before refusing mixed UTF-8 inputs',t=>{
 const m=mock(t),full=require('./full-read.cjs');
 m.add('short.txt','x'.repeat(20000));
 m.add('chinese.txt','鱼'.repeat(69000));
 m.add('long.txt','x'.repeat(124*full.PAGE));
 const plan=full.preflight({agent:'codex',relay:m.relay,requireFull:true,verify:true});
 assert.deepEqual(plan.evidence.map(e=>e.mode),['pages','inline','pages']);
 assert.equal(plan.neededPages,126)
});
test('workspace inputs preserve the caller search policy and keep the file-only reply protocol',async t=>{
 const m=mock(t);
 await m.call(reply([]));
 assert.equal(m.options.offline,false);
 assert.match(m.prompt,/只回 JSON/);
 assert.doesNotMatch(m.prompt,/仅阅读此处附带的信息|禁止联网/);
 await m.call(reply([]),{offline:true});
 assert.equal(m.options.offline,true);
});
test('ordinary mode keeps streaming and uses optional tone without changing the peer mode',async t=>{
 const m=mock(t);
 const response=await m.call('在这里。',{relay:undefined});
 assert.deepEqual(response,{text:'在这里。',model:'test-peer',source:'codex'});
 assert.deepEqual(m.deltas,['在这里。']);assert.equal(m.options.mode,'hub');
 assert.match(m.prompt,/简明清晰/);assert(!Object.hasOwn(m.json,'workspace'))
});
test('bounded UTF-8 head and tail across originals, masked binary and validated image copies',async t=>{
 const m=mock(t);
 m.add('大型.txt','首'+'📚中'.repeat(120000)+'尾');
 m.add('短.md','短原文。');m.add('raw.bin','secret bytes');m.add('损坏.txt',Buffer.from([0,255,0]));
 const original=m.add('图.png',png);
 m.add('另份.xml','A'+'b'.repeat(260000)+'Z');
 const result=await m.call(reply([]));
 assert.equal(result.text,'已核对。');assert.equal(m.options.mode,'hub');assert(m.options.withImages);
 assert(!m.prompt.includes('secret bytes'));assert(!m.prompt.includes(p.basename(m.dir)));assert.match(m.prompt,/简明清晰/);
 const {inputs,lead}=m.json.workspace;
 assert.equal(lead,'gemini');
 assert(inputs.every(f=>!('path' in f)&&!('sha256' in f)));
 assert.equal(inputs[0].text.at(0),'首');assert.equal(inputs[0].text.at(-1),'尾');assert(inputs[0].truncated);
 assert.equal(inputs[1].text,'短原文。');assert(!inputs[1].truncated);
 assert(inputs[5].truncated&&inputs[5].text.startsWith('A')&&inputs[5].text.endsWith('Z'));
 const text=inputs.map(f=>f.text??'').join('');
 assert(text.length<=80000&&text.length>79000&&text.isWellFormed());assert(!text.includes('�'));
 for(const f of inputs.slice(2,4)){assert.equal(f.kind,'metadata');assert.equal(f.text,undefined)}
 assert.equal(inputs[4].imageIndex,1);assert.deepEqual(m.images[0].data,png);
 assert.notEqual(m.images[0].file,original.path);assert(!fs.existsSync(m.images[0].file));
 assert.deepEqual(fs.readFileSync(original.path),png);assert.equal(m.closed,1)
});
test('return complete UTF-8 documents as opaque files and explicitly requested input by number',async t=>{
 const m=mock(t);m.add('上下文.txt','原样回传 #1');const src=m.add('数据.zip',Buffer.from([0,2,255]));
 const docs=[
  {name:'卡片.svg',content:'<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>'},
  {name:'文档.md',content:'标题\n正文。'},
  {name:'描述.json',content:'{"id": 4}\n'},
  {name:'网页.html',content:'<!DOCTYPE html><html lang="zh"><body>中文</body></html>'}
 ];
 const result=await m.call(reply([...docs,{copy:2}]),{topic:'请交付文档，原样回传 #2。'});
 assert.equal(result.text,'已核对。');assert.deepEqual(m.deltas,[]);
 assert.deepEqual(m.json.workspace.inputs.map(f=>f.copyAllowed),[false,true]);
 assert.equal(m.published.length,docs.length+1);
 for(const [i,doc] of docs.entries()){
  const file=m.published[i];assert.equal(file.name,doc.name);assert.equal(String(file.data),doc.content);
  assert(!fs.existsSync(p.dirname(file.path)))
 }
 const copy=m.published.at(-1);assert.equal(copy.name,src.name);assert.equal(copy.path,src.path);
 assert.equal(sha(copy.data),src.sha256);assert(fs.existsSync(src.path))
});
test('reject arbitrary paths, excess outputs, damaged envelopes, invalid formats, ambiguous copies and hidden directives',async t=>{
 const m=mock(t);m.add('note.txt','原样回传 #1');
 const file={name:'ok.md',content:'正文'};
 for(const bad of [
  {name:'../x.md',content:'x'},{name:'bad.exe',content:'x'},{name:'x.svg',content:'<svg><script/></svg>'},
  {name:'x.json',content:'{'},{name:'con.txt',content:'x'},{name:'c.md',content:'x\0'},
  {name:'x.html',content:'无根元素'},{name:'OK.MD',content:'重复'},{name:'a.md',content:'a'.repeat(1024**2)},
  {copy:0},{copy:1},{copy:2},{copy:'1'},{path:m.inputs[0].path},{...file,path:m.inputs[0].path}
 ]){
  await assert.rejects(m.call(reply([file,bad]),{context:'原样回传 #1',topic:'不要原样转交 #1。'}),{code:'AI_HUB_RELAY'})
 }
 for(const bad of ['private model text',reply(Array.from({length:7},(_,i)=>({...file,name:i+'.md'}))),'{"text":"秘密","files":[],"path":1}']){
  await assert.rejects(m.call(bad),e=>e.code==='AI_HUB_RELAY'&&!e.message.includes('秘密')&&!e.message.includes('private'))
 }
 assert.deepEqual(m.deltas,[]);assert.deepEqual(m.published,[])
});
test('invalid images or modified input never reach the peer',async t=>{
 const m=mock(t),file=m.add('image.png','damaged');
 await assert.rejects(m.call(reply([])),{code:'AI_HUB_RELAY'});
 file.name='text.md';fs.writeFileSync(file.path,'changed');
 await assert.rejects(m.call(reply([])),{code:'AI_HUB_RELAY'});
 assert(!m.options);assert.deepEqual(m.published,[])
});
test('image numbering is shared across standard and workspace inputs',async t=>{
 const m=mock(t);
 const local=m.add('输入.png',png);
 const imagePath=local.path+'.png';
 fs.writeFileSync(imagePath,png,{flag:'wx'});
 try{
  await m.call(reply([]),{files:[{kind:'image',imagePath,name:'普通.png'}]});
  assert.equal(m.json.files[0].imageIndex,1);assert.equal(m.json.workspace.inputs[0].imageIndex,2);
  assert.equal(m.images[0].file,imagePath);assert(fs.existsSync(imagePath));
  assert(!fs.existsSync(m.images[1].file));assert(!m.prompt.includes(p.basename(m.dir)))
 }finally{fs.unlinkSync(imagePath)}
});
test('real stores copy an opaque input larger than the ordinary limit and accept new docs',async t=>{
 const {RelayStore}=require('./relay-store.cjs');
 const m=mock(t),src=m.add('大文件.bin',Buffer.alloc(21*1024**2,7));
 const root=p.join(m.dir,'store'),store=new RelayStore(root);
 try{
  m.relay.publish=async(file,name)=>store.addFile(file,{owner:'codex',name});
  const result=await m.call(reply([{copy:1},{name:'说明.txt',content:'原样转交'}]),{instruction:'原样回传 #1'});
  assert.equal(result.text,'已核对。');assert(m.prompt.length<4000);
  assert.equal(m.json.workspace.inputs[0].kind,'metadata');
  const files=store.list();assert.equal(files.length,2);
  const copied=files.find(f=>f.name===src.name);
  assert.equal((await store.verify(copied.id)).sha256,src.sha256);
  assert.notEqual(store.path(copied.id),src.path);assert.equal(copied.owner,'codex');
  assert.equal(fs.readFileSync(store.path(files.find(f=>f.name==='说明.txt').id),'utf8'),'原样转交');
 }finally{
  assert.equal(p.dirname(fs.realpathSync.native(root)),m.dir);
  fs.rmSync(root,{recursive:true})
 }
});
test('failed receipt and abort both remove only staged files',async t=>{
 const m=mock(t),src=m.add('sample.png',png);
 const response=reply([{name:'summary.md',content:'摘要'}]);
 let staging;
 m.relay.publish=async file=>{staging=file;return {}};
 await assert.rejects(m.call(response),/回执/);
 assert(!fs.existsSync(staging));assert(!fs.existsSync(m.images[0].file));
 m.relay.publish=async file=>{staging=file;m.abort.abort()};
 await assert.rejects(m.call(response),{name:'AbortError'});
 assert(!fs.existsSync(staging));assert(!fs.existsSync(m.images[0].file));assert(fs.existsSync(src.path))
});

test('read authorized UTF-8 pages losslessly, with pinned identities and no arbitrary offsets or paths',async t=>{
 const m=mock(t),body='A'.repeat(12287)+'🐋'.repeat(51000)+'中部关键例外\r\n'+'字'.repeat(139001)+'末尾';
 const file=m.add('大.txt',body);m.add('小.txt','短');m.add('raw.bin','private');
 const context=await require('./relay-codex.cjs').prepare(m.relay,{signal:m.abort.signal,request:'核对文本'});
 const {readPage}=context;
 for(const index of [0,2,3,7,'1'])await assert.rejects(()=>readPage({index,offset:0}));
 await assert.rejects(()=>readPage({index:1,offset:1}));
 let offset=0,s='';
 while(offset!==null){
  const page=await readPage({index:1,offset});s+=page.text;offset=page.nextOffset;
 }
 assert.equal(s,body);
 fs.appendFileSync(file.path,'changed');
 await assert.rejects(()=>readPage({index:1,offset:0}));
 context.cleanup()
});

test('incomplete materials stop Codex before publishing workspace files or returning a successful answer',async t=>{
 const m=mock(t);
 const raw='【材料不全】缺少末页。';
 const denied=e=>e.public===true&&e.report===raw&&/材料不全/.test(e.message)&&!JSON.stringify(e).includes(raw);
 await assert.rejects(m.call(raw,{relay:undefined}),denied);
 assert.match(m.prompt,/【材料不全】/);
 await assert.rejects(m.call(JSON.stringify({text:raw,files:[{name:'unsafe.md',content:'partial'}]})),denied);
 assert.match(m.prompt,/text 以【材料不全】/);
 assert.equal(m.closed,2);assert.deepEqual(m.published,[]);
 const ok=await m.call(reply([{name:'reference.md',content:'【材料不全】 is a warning.'}]));
 assert.equal(ok.text,'已核对。');assert.equal(m.published.length,1)
});

test('large workspace text: preview, duplicate first page, partial and complete byte counts',async t=>{
 const m=mock(t),body='甲🌱AB'.repeat(34000)+'尾';
 const file=m.add('public.txt',body),log=[];
 const job=await require('./relay-codex.cjs').prepare(m.relay,{signal:m.abort.signal,request:'核对文本',onPages:v=>log.push(v)});
 try{
  assert.deepEqual(log,[[{index:1,size:file.size,through:0}]]);
  const first=await job.readPage({index:1,offset:0});
  await job.readPage({index:1,offset:0});
  assert.equal(log.length,2);assert.equal(log[1][0].through,first.nextOffset);
  let offset=first.nextOffset,s=first.text;
  while(offset!==null){const page=await job.readPage({index:1,offset});s+=page.text;offset=page.nextOffset}
  assert.equal(s,body);assert.equal(log.at(-1)[0].through,Buffer.byteLength(body));
  assert.ok(log.every((r,i)=>!i||r[0].through>log[i-1][0].through))
 }finally{job.cleanup()}
})
