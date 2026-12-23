'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {randomUUID,createHash}=require('node:crypto');
const {crc32}=require('node:zlib');
const {collectNative}=require('./native-artifact.cjs');
const {createRelay}=require('./relay.cjs');
const {MAX_FILE}=require('./files.cjs');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const name='蓝鲸_1234.png';
const text='【已看图】生成完毕。\n【工具】generate_image\r\n【原图】'+name;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function setup(t){
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(base,'hub-fixture-'));
 t.after(()=>{
  assert.equal(p.dirname(root),base);
  assert.match(p.basename(root),/^hub-fixture-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(root),root);
  fs.rmSync(root,{recursive:true,force:true})
 });
 const recipient=randomUUID(),dir=p.join(root,recipient),file=p.join(dir,name);
 fs.mkdirSync(dir);
 const outputDir=p.join(root,'output');
 fs.mkdirSync(outputDir);
 const calls=[];
 const relay={async publish(path,name){
  const bytes=fs.readFileSync(path);
  calls.push({path,name,bytes});
  return {name,size:bytes.length,sha256:hash(bytes)}
 }};
 const request={recipient,root,startedAt:Date.now()-2000,text,relay,outputDir};
 return {request,file,dir,calls}
}
async function denied(request){
 await assert.rejects(collectNative(request),e=>e.public===true&&e.code==='AI_HUB_NATIVE'&&!e.message.includes(request.root))
}
test('image receipts allow up to 12000 Unicode code points without weakening source validation',async t=>{
 const {request,file,calls}=setup(t);
 fs.writeFileSync(file,png);
 const long=(length,suffix=text)=>'🌊'.repeat(length-[...suffix].length-1)+'\n'+suffix;
 for(const n of [4097,12000]){
  const body=long(n);
  assert.equal([...body].length,n);
  assert.deepEqual(await collectNative({...request,text:body}),{name,size:png.length});
 }
 for(const body of [long(12001),long(12000,'【原图】../'+name),long(12000,text+'\n【原图】'+name),'\ud800'+text]){
  await denied({...request,text:body});
 }
 assert.equal(calls.length,2);
 assert.deepEqual(fs.readFileSync(file),png);
});
test('one exact, fresh native image is published under the intended task and run',async t=>{
 const {request,file}=setup(t);
 fs.writeFileSync(file,png);
 const service=createRelay({dir:request.root,id:'home',onChange(){}});
 const signal=new AbortController().signal,taskId='t-0123456789abcdef',runId='r-0123456789abcdef';
 const relay=await service.prepare({lead:'codex',agent:'gemini',taskId,runId,relayIds:[],signal});
 assert.deepEqual(await collectNative({...request,relay,signal}),{name,size:png.length});
 const items=service.state().items;
 assert.equal(items.length,1);
 assert.deepEqual(items[0],{id:items[0].id,createdAt:items[0].createdAt,owner:'gemini',lead:'codex',taskId,runId,name,size:png.length,sha256:hash(png)});
 assert.deepEqual(fs.readFileSync(file),png)
});
test('only exact absolute paths match; changes during publication cannot replace validated bytes',async t=>{
 const {request,file,calls}=setup(t);
 fs.writeFileSync(file,png);
 const relay={async publish(path,n){
  fs.writeFileSync(file,'changed');
  return request.relay.publish(path,n)
 }};
 await collectNative({...request,relay,text:'【原图】 '+file});
 assert.deepEqual(calls[0].bytes,png);
 assert.equal(fs.existsSync(calls[0].path),false);
 assert.equal(fs.readFileSync(file,'utf8'),'changed')
});
test('scratch is considered only for a missing basename, never as fallback for a rejected file',async t=>{
 const {request,dir,file,calls}=setup(t);
 const scratch=p.join(dir,'scratch');
 fs.mkdirSync(scratch);fs.writeFileSync(p.join(scratch,name),png);
 await denied({...request,text:'【原图】'+file});
 await collectNative(request);
 fs.writeFileSync(file,'<svg/>');
 await denied(request);
 assert.equal(calls.length,1)
});
test('a single matching file in output takes precedence; ambiguous or mismatched output fails closed',async t=>{
 const {request,file,calls}=setup(t);
 fs.writeFileSync(file,'not a PNG');
 const output=p.join(request.outputDir,name);
 fs.writeFileSync(output,png);
 await collectNative(request);
 assert.deepEqual(fs.readFileSync(output),png);
 fs.writeFileSync(file,png);
 fs.writeFileSync(p.join(request.outputDir,'extra.png'),png);
 await denied(request);
 fs.unlinkSync(output);
 await denied(request);
 assert.equal(calls.length,1)
});
test('reject wrong conversations, traversal, duplicate tags and alternate data streams',async t=>{
 const {request,file,dir,calls}=setup(t);
 fs.writeFileSync(file,png);
 const other=randomUUID();
 fs.mkdirSync(p.join(request.root,other));
 fs.writeFileSync(p.join(request.root,other,name),png);
 for(const raw of [name+'【原图】'+name,name+'\n【原图】'+name,'../'+name,
  './'+name,'..\\'+name,'C:\\fake\\'+name,'file:///'+file,p.join(request.root,other,name),
  dir+p.sep+'..'+p.sep+request.recipient+p.sep+name,name+':data.png','A.svg','CON.png','*','']){
  await denied({...request,text:'【原图】'+raw})
 }
 await denied({...request,text:'no tag'});
 await denied({...request,recipient:'../'+request.recipient});
 assert.equal(calls.length,0)
});
test('reject stale timestamps, invalid format, corrupt CRC, excess pixels and oversized bytes',async t=>{
 const {request,file,calls}=setup(t);
 fs.writeFileSync(file,png);
 const old=new Date(request.startedAt-10000);
 fs.utimesSync(file,old,old);
 await denied(request);
 const large=Buffer.from(png);
 large.writeUInt32BE(16385,16);large.writeUInt32BE(crc32(large.subarray(12,29)),29);
 const corrupt=Buffer.from(png);corrupt[43]^=1;
 for(const bytes of [Buffer.alloc(0),Buffer.from('<svg/>'),large,corrupt]){
  fs.writeFileSync(file,bytes);
  await denied(request)
 }
 fs.truncateSync(file,MAX_FILE+1);
 await denied(request);
 assert.equal(calls.length,0)
});
test('reject hard links and linked directories',async t=>{
 const {request,file,dir,calls}=setup(t);
 fs.writeFileSync(file,png);
 const alias=p.join(dir,'alias.png');
 fs.linkSync(file,alias);
 await denied(request);
 fs.unlinkSync(alias);
 // Simulate an aliased parent folder without requiring symlink privileges.
 const real=fs.realpathSync.native;
 const mocked=t.mock.method(fs.realpathSync,'native',(path,...args)=>
  path===dir?p.join(request.root,'elsewhere'):real(path,...args));
 try{await denied(request)}finally{mocked.mock.restore()}
 assert.equal(calls.length,0)
});
test('cancel, missing files, bad relay acknowledgements and relay errors do not leak private paths',async t=>{
 const {request,file,calls}=setup(t);
 await denied(request);
 fs.writeFileSync(file,png);
 await assert.rejects(collectNative({...request,signal:AbortSignal.abort()}),{name:'AbortError'});
 assert.equal(calls.length,0);
 const paths=[];
 for(const result of [undefined,{name,size:png.length,sha256:'0'.repeat(64)},new Error(file)]){
  const relay={async publish(path){paths.push(path);if(result instanceof Error)throw result;return result}};
  await denied({...request,relay})
 }
 assert.equal(paths.length,3);
 assert.ok(paths.every(path=>!fs.existsSync(path)))
});
