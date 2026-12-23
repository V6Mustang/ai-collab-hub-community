'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),p=require('node:path');
const {createHash}=require('node:crypto');
const {RelayStore,MAX,CHUNK,extensions,validName}=require('./relay-store.cjs');

function fixture(t){
 const tmp=fs.realpathSync.native(os.tmpdir()),base=fs.mkdtempSync(p.join(tmp,'relay-test-'));
 t.after(()=>{
  assert.equal(p.dirname(base),tmp);
  assert.match(p.basename(base),/^relay-test-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(base),base);
  fs.rmSync(base,{recursive:true,force:true});
 });
 const folder=p.join(base,'主任');
 return {base,folder,store:new RelayStore(folder)};
}
const error=e=>e.public===true&&Number.isInteger(e.statusCode)&&!e.message.includes(os.tmpdir());
const hash=b=>createHash('sha256').update(b).digest('hex');
const put=async(store,name,contents)=>{
 const buf=Buffer.from(contents),{id}=store.begin({name,size:buf.length});
 await store.append(id,0,buf);
 return store.finish(id)
};

test('relay resumes after reopening, checks 24 MiB+ and publishes only complete files',async t=>{
 const {store,folder}=fixture(t);
 const block=Buffer.alloc(CHUNK,0x31),tail=Buffer.from('最后一块。');
 const digest=createHash('sha256');
 for(let i=0;i<6;i++)digest.update(block);
 const sha256=digest.update(tail).digest('hex'),size=6*CHUNK+tail.length,name='项目 甲 (交接).bin';
 const {id,offset}=store.begin({name,size,sha256});
 assert.match(id,/^w-[a-f0-9]{16}$/);assert.equal(offset,0);
 assert.equal(store.root,folder);
 await store.append(id,0,block);
 assert.deepEqual(store.list(),[]);
 assert.throws(()=>store.get(id),error);
 await assert.rejects(store.finish(id),error);
 const next=new RelayStore(folder);
 const partial=next.status(id);
 assert.deepEqual(partial,{name,size,id,offset:CHUNK,prefix:hash(block)});
 for(let i=1;i<6;i++)assert.deepEqual(await next.append(id,i*CHUNK,block),{id,offset:(i+1)*CHUNK});
 await next.append(id,6*CHUNK,tail);
 const ready=await next.finish(id);
 assert.equal(ready.sha256,sha256);assert.equal(ready.owner,'user');
 assert.deepEqual(store.list(),[ready]);
 const readers=await Promise.all([store.verify(id),store.verify(id),next.verify(id)]);
 assert.deepEqual(readers,[ready,ready,ready]);
 const filename=store.path(id);
 assert.equal(p.basename(filename),name);assert.equal(fs.statSync(filename).size,size);
 assert.throws(()=>next.status(id),error);
 await assert.rejects(next.append(id,size,tail),error);
 assert.throws(()=>next.cancel(id),error);
});

test('relay rejects wrong offset, duplicate writes, overflow, short chunks with bad digests and cancels pending items',async t=>{
 const {store}=fixture(t);
 assert.equal(MAX,8*1024**3);
 assert.equal(CHUNK,4*1024**2);
 for(const size of [0,-1,NaN,MAX+1,1.5,'2',undefined])assert.throws(()=>store.begin({name:'x.zip',size}),error);
 const a=store.begin({name:'max.7z',size:MAX});
 await assert.rejects(store.append(a.id,0,Buffer.alloc(CHUNK+1)),error);
 store.cancel(a.id);
 const {id}=store.begin({name:'x.zip',size:3,sha256:'0'.repeat(64)});
 const buf=Buffer.from('a');
 for(const [offset,data] of [[0,null],[0,new Uint8Array(1)],[0,Buffer.alloc(0)],[1,buf],['0',buf],[0,Buffer.alloc(4)]]){
  await assert.rejects(store.append(id,offset,data),error);
 }
 const saved=store.append(id,0,buf);
 assert.throws(()=>store.cancel(id),error);
 await assert.rejects(store.append(id,0,buf),error);
 await saved;
 await assert.rejects(store.append(id,0,buf),error);
 await assert.rejects(store.append(id,1,Buffer.alloc(3)),error);
 await store.append(id,1,Buffer.from('bc'));
 await assert.rejects(store.finish(id),/SHA-256/);
 assert.deepEqual(store.list(),[]);
 store.cancel(id);
 assert.throws(()=>store.status(id),error);
});

test('relay local file imports keep bytes and provenance, isolate rooms and never overwrite sources',async t=>{
 const {store,base,folder}=fixture(t);
 const intake=p.join(base,'in.txt');
 const raw=Buffer.from('é㊀😀\n'.repeat(600000));
 fs.writeFileSync(intake,raw);
 const info={name:'中文.md',owner:'gemini',taskId:'t-9123456789abcdef',runId:'r-0123456789abcdef'};
 const a=await store.addFile(intake,info);
 assert.deepEqual(a,{...info,id:a.id,sha256:hash(raw),size:raw.length,createdAt:a.createdAt});
 const b=await put(store,info.name,'其他内容');
 assert.notEqual(a.id,b.id);
 const again=new RelayStore(folder);
 assert.deepEqual(again.list(),[b,a]);
 const file=again.path(a.id);
 assert.deepEqual(fs.readFileSync(file),raw);
 const another=new RelayStore(p.join(base,'其他项目'));
 assert.throws(()=>another.path(a.id),error);
 assert.deepEqual(another.list(),[]);
 again.remove(a.id);
 assert.deepEqual(store.list(),[b]);
 assert.deepEqual(fs.readFileSync(file),raw);
 assert.deepEqual(fs.readFileSync(intake),raw);
 for(const op of ['get','path','remove','cancel'])assert.throws(()=>store[op](a.id),error);
 await assert.rejects(store.verify(a.id),error);
});

test('relay limits local paths, source identities, names, metadata and IDs',async t=>{
 const {store,base}=fixture(t);
 assert.throws(()=>new RelayStore('relative'),error);
 assert.throws(()=>new RelayStore(p.parse(base).root),error);
 for(const ext of ['7z','gz','zip','docx','fbx','psd','glb','uasset','mp4','png','svg','html','json','js']){
  assert(extensions.includes(ext));assert(validName('角色.'+ext.toUpperCase()));
 }
 for(const name of ['secret.exe','bad.cmd','..\\x.md','h/x.md','ａ／b.md','/x.md','C:x.md','a::b.md','aux.doc','ＣＯＭ１.png',
   '.cfg.md','CON .txt','a\n.md','b\u202e.md','z'.repeat(180)+'.md','中'.repeat(88)+'.txt','a.\0txt','a.txt ',{},undefined]){
  assert.equal(validName(name),false);
  assert.throws(()=>store.begin({name,size:1}),error);
 }
 for(const extra of [{owner:'intruder'},{taskId:'../../out'},{runId:'odd'},{sha256:'wrong'}])
  assert.throws(()=>store.begin({name:'x.md',size:1,...extra}),error);
 for(const id of ['../','w-123','w-1234567890abcdef/..',{},null]){
  for(const op of ['get','path','status','remove','cancel'])assert.throws(()=>store[op](id),error);
  await assert.rejects(store.verify(id),error);
 }
 await assert.rejects(store.addFile('relative.txt'),error);
 await assert.rejects(store.addFile(base,{name:'x.md'}),error);
});

test('relay rejects altered files, hard links and unsafe folders without losing good records',async t=>{
 const {store,base}=fixture(t);
 const good=await put(store,'safe.txt','good');
 const a=await put(store,'locked.txt','test');
 const file=store.path(a.id);
 const link=p.join(base,'link.txt');
 fs.linkSync(file,link);
 assert.throws(()=>store.path(a.id),error);
 assert.deepEqual(store.list(),[good]);
 await assert.rejects(store.addFile(link),error);
 fs.unlinkSync(link);
 fs.writeFileSync(file,'edit');
 await assert.rejects(store.verify(a.id),error);
 fs.appendFileSync(file,'!');
 assert.throws(()=>store.path(a.id),error);
 const dir=p.dirname(store.path(good.id));
 const original=fs.lstatSync;
 const stub=t.mock.method(fs,'lstatSync',(name,opts)=>{
  const st=original(name,opts);
  if(name===dir)st.isSymbolicLink=()=>true;
  return st;
 });
 try{assert.throws(()=>store.path(good.id),error)}
 finally{stub.mock.restore()}
 assert.deepEqual(await store.verify(good.id),good);
});

test('relay resumes only checkpointed bytes after a partially written chunk and checks the sender hash',async t=>{
 const {store,folder}=fixture(t);
 const {id}=store.begin({name:'doc.txt',size:8});
 await store.append(id,0,Buffer.from('abc'));
 fs.appendFileSync(p.join(folder,'.part-'+id,'doc.txt'),'junk');
 const next=new RelayStore(folder);
 assert.equal(next.status(id).offset,3);
 await next.append(id,3,Buffer.from('d'));
 await next.append(id,4,Buffer.from('efgh'));
 await assert.rejects(next.finish(id,'f'.repeat(64)),/SHA-256/);
 assert.deepEqual(store.list(),[]);
 await next.finish(id,hash('abcdefgh'));
 assert.equal(fs.readFileSync(next.path(id),'utf8'),'abcdefgh');
});

test('relay verifies streamed SHA-256 again at publication and consumption',async t=>{
 const {store,folder}=fixture(t);
 const {id}=store.begin({name:'answer.md',size:5});
 await store.append(id,0,Buffer.from('bytes'));
 const record=p.join(folder,'.part-'+id,'.relay');
 const partial=JSON.parse(fs.readFileSync(record));
 fs.writeFileSync(record,JSON.stringify({...partial,prefix:'0'.repeat(64)}));
 await assert.rejects(store.finish(id),error);
 fs.writeFileSync(record,JSON.stringify(partial));
 await store.finish(id);
 const committed=p.join(folder,id,'.relay');
 const info=JSON.parse(fs.readFileSync(committed));
 fs.writeFileSync(committed,JSON.stringify({...info,sha256:'a'.repeat(64)}));
 await assert.rejects(store.verify(id),error);
});
