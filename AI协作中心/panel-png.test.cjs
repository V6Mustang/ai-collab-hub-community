'use strict';
// Exercise the browser CRC path and the actual File objects passed to fetch.
// Only synthetic files and a loop-free mock API are used.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const src=read('panel.js'),png=read('png-upload.js');
const clean=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const tail=Buffer.from('test-tail-IEND-do-not-send');
const photo=(name='图.png',parts=[clean,tail])=>new File(parts,name,{type:'image/png'});
const txt=new File(['hello'],'note.txt');
function fixture(answers=[],mode='new'){
 const requests=[],messages=[],prompts=[],relays=[],draft={fileIds:[],relayIds:[]};
 const ctx=vm.createContext({
  tPanel:(s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''),
  File,Uint8Array,AbortSignal,TextEncoder,draft,state:{key:'test'},working:false,
  basePath:'/api/p/home/',tab:mode,page:()=>mode,go:()=>{},syncDraft:()=>{},sync:async()=>{},
  window:{confirm:msg=>{
   assert.equal(requests.length,0,'No uploads before final approval');
   prompts.push(msg);return answers.shift()===true
  }},
  toast:msg=>messages.push(msg),RelayUI:{upload:files=>relays.push(files)},
  fetch:async(url,opts)=>{
   assert.equal(url,'/api/p/home/files');
   assert.equal(opts.method,'POST');
   assert.equal(opts.headers['X-AI-Hub-Name'],encodeURIComponent(opts.body.name));
   requests.push(opts.body);
   return {ok:true,json:async()=>({id:'file-'+requests.length})}
  }
 });
 vm.runInContext(png,ctx);
 const upload=vm.runInContext(src.slice(src.indexOf('async function api('),src.indexOf('function setLive('))+
  src.slice(src.indexOf('const pngMaterial='),src.indexOf('function exportText('))+'\nuploadFiles',ctx);
 return {requests,messages,prompts,relays,draft,ctx,upload}
}

test('ordinary PNG keeps name and bytes, no permission prompt or model dispatch',async()=>{
 const f=fixture();
 await f.upload([txt,photo('素材.PNG',[clean])],true);
 assert.deepEqual(f.prompts,[]);
 assert.equal(f.requests[0],txt);
 assert.equal(f.requests[1].name,'素材.PNG');
 assert.deepEqual(Buffer.from(await f.requests[1].arrayBuffer()),clean);
 assert.deepEqual(f.draft.fileIds,['file-1','file-2']);
});

test('after consent only a verified in-memory prefix reaches the API, never the tail',async()=>{
 const f=fixture([true],'files');
 const selected=photo('截图.PNG'),original=Buffer.from(await selected.arrayBuffer());
 let reads=0;
 const file={name:selected.name,type:selected.type,size:selected.size,
  arrayBuffer:async()=>{assert.equal(++reads,1);return selected.arrayBuffer()}};
 await f.upload([file],false);
 assert.equal(f.prompts.length,1);
 for(const word of ['截图.PNG',tail.length+' 字节','原文件','尾部数据不会上传','截图.clean.png','取消'])assert.ok(f.prompts[0].includes(word));
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].name,'截图.clean.png');
 assert.deepEqual(Buffer.from(await f.requests[0].arrayBuffer()),clean);
 assert.equal(f.requests[0].size,clean.length);
 assert.deepEqual(Buffer.from(await selected.arrayBuffer()),original);
 assert.deepEqual(f.draft.fileIds,[]);
 assert.match(f.messages.at(-1),/PNG 副本/);
 assert.ok(![...f.prompts,...f.messages].join('').includes(tail.toString()));
});

test('declining any PNG cancels the entire batch and leaves the draft alone',async()=>{
 const f=fixture([true,false]);
 await f.upload([txt,photo('one.png'),photo('two.png')],true);
 assert.equal(f.prompts.length,2);
 assert.equal(f.requests.length+f.relays.length+f.draft.fileIds.length,0);
 assert.match(f.messages.at(-1),/已取消/);
 assert.equal(f.ctx.working,false);
});

test('damaged PNG, missing inspector and empty input fail before confirmation or upload',async()=>{
 const f=fixture([true]);
 const bad=Buffer.from(clean);bad[bad.length-1]^=1;
 await assert.rejects(f.upload([txt,photo(),photo('bad.png',[bad,tail])],true),/CRC/);
 await assert.rejects(f.upload([txt,photo('x.png',[])],true),/非空/);
 f.ctx.window.PngUpload=null;
 await assert.rejects(f.upload([photo()],true),/检查工具/);
 assert.equal(f.requests.length+f.prompts.length+f.relays.length,0);
});

test('oversize and mixed drops cannot bypass PNG checks via automatic relay',async()=>{
 const f=fixture();
 const large={size:20*1024*1024+1,name:'large.zip'};
 await assert.rejects(f.upload([photo(),large],true),/20 MiB/);
 await assert.rejects(f.upload([{...large,name:'big.PNG'}],false),/20 MiB/);
 assert.equal(f.requests.length+f.prompts.length+f.relays.length,0);
 await f.upload([large],false);
 assert.equal(f.relays[0][0],large);
 const direct=fixture([],'relay'),original=photo();
 await direct.upload([original],false);
 assert.equal(direct.relays[0][0],original);
 assert.equal(direct.requests.length+direct.prompts.length,0);
});
