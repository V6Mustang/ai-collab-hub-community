'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createHash } = require('node:crypto');
const { crc32, deflateSync } = require('node:zlib');
const { Files, MAX_FILE, MAX_TOTAL, MAX_TEXT, preparePngUpload, inspect } = require('./files.cjs');

function fixture(t) {
  const base = fs.realpathSync.native(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base,'ai-files-'));
  t.after(() => {
    assert.equal(path.dirname(root),base);
    assert.match(path.basename(root),/^ai-files-[a-z0-9]{6}$/i);
    assert.equal(fs.realpathSync.native(root),root);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const files = new Files(root);
  const part = (m,file) => path.join(root,'shared-files',m.id,file);
  return {root,files,part};
}
function rejects(fn, regex) {
  assert.throws(fn, e => e.public===true && Number.isInteger(e.statusCode) &&
    (!regex || regex.test(e.message)) && !e.message.includes(os.tmpdir()));
}
function makePNG(width=1,height=1) {
  const block=(type,data)=>{
    const buf=Buffer.alloc(12+data.length);
    buf.writeUInt32BE(data.length);buf.write(type,4);data.copy(buf,8);
    buf.writeUInt32BE(crc32(buf.subarray(4,-4)),buf.length-4);
    return buf;
  };
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(width);hdr.writeUInt32BE(height,4);
  hdr[8]=8;hdr[9]=6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),block('IHDR',hdr),
    block('IDAT',deflateSync(Buffer.from([0,10,20,30,255]))),block('IEND',Buffer.alloc(0))]);
}
test('PNG trailing bytes require local opt-in and never become part of a stored file',t=>{
  const {files}=fixture(t), good=makePNG(), trailer=Buffer.from('private suffix');
  const original=Buffer.concat([good,trailer,good]);
  rejects(()=>files.add('test.png',original),/IEND/);
  rejects(()=>inspect('test.png',original),/IEND/);
  assert.equal(files.list().length,0);
  const {bytes,info}=preparePngUpload(original);
  assert.deepEqual(info,{originalSize:original.length,size:good.length,trailingBytes:good.length+trailer.length,width:1,height:1});
  assert.deepEqual(bytes,good);assert.notEqual(bytes.buffer,original.buffer);
  assert.equal(bytes.buffer.byteLength,good.length);
  assert.deepEqual(original,Buffer.concat([good,trailer,good]));
  const f=files.add('test.clean.png',bytes);
  assert.deepEqual(files.read(f.id),good);
  assert.equal(f.sha256,createHash('sha256').update(good).digest('hex'));
  assert.equal(preparePngUpload(bytes).info.trailingBytes,0);
});
test('PNG preparation follows chunk lengths and CRC, never a byte-pattern match',()=>{
  const good=makePNG(),iend=good.subarray(-12);
  const text=Buffer.alloc(12+iend.length);
  text.writeUInt32BE(iend.length);text.write('teXt',4);iend.copy(text,8);
  text.writeUInt32BE(crc32(text.subarray(4,-4)),text.length-4);
  const png=Buffer.concat([good.subarray(0,33),text,good.subarray(33)]);
  const framed=Buffer.concat([Buffer.alloc(7),png,Buffer.from('extra')]);
  const input=framed.subarray(7);
  assert.deepEqual(preparePngUpload(input).bytes,png);
  for(const i of [0,16,39,png.length-1]){
    const broken=Buffer.from(input);broken[i]^=1;
    rejects(()=>preparePngUpload(broken));
  }
  rejects(()=>preparePngUpload(good.subarray(0,-1)));
  rejects(()=>preparePngUpload(Buffer.concat([good.subarray(0,33),iend,good])));
  rejects(()=>preparePngUpload(Buffer.concat([good.subarray(0,33),good.subarray(8)])));
  rejects(()=>preparePngUpload(makePNG(16000,16000)));
  rejects(()=>preparePngUpload(Buffer.concat([good,Buffer.alloc(MAX_FILE)])),/20 MiB/);
});
test('streamed PNG boundaries, including split CRCs and an extra IEND, match one-shot inspection',()=>{
  const {reader,inspect}=require('./png-upload.js');
  const good=makePNG(), bytes=Buffer.concat([good,good.subarray(-12)]);
  for(let n=1;n<=bytes.length;n++){
    const scan=reader(bytes.length);
    for(let i=0;i<bytes.length;i+=n)scan.write(bytes.subarray(i,i+n));
    assert.deepEqual(scan.finish(),inspect(bytes));
    assert.equal(scan.finish().trailingBytes,12);
  }
  const short=reader(good.length);short.write(good.subarray(0,-2));
  assert.throws(()=>short.finish(),/IEND/);
});
const gltf = '{"asset":{"version":"2.0"},"scenes":[{}]}';
function glb() {
  const payload=Buffer.from(gltf.padEnd(Math.ceil(gltf.length/4)*4));
  const h=Buffer.alloc(20);
  h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(payload.length+20,8);
  h.writeUInt32LE(payload.length,12);h.write('JSON',16);
  return Buffer.concat([h,payload]);
}

test('same name never overwrites data, origin and add order persist, soft delete hides old handles',t=>{
  const {files,root,part}=fixture(t);
  assert.deepEqual(files.list(),[]);
  const bytes=Buffer.from('测试。\n');
  const a=files.add('现场调研.md',bytes);
  const b=files.add('现场调研.md',Buffer.from('修改。'),{owner:'claude',taskId:'t-123',runId:'r-abc'});
  assert.notEqual(a.id,b.id);assert.match(a.id,/^f-[a-f0-9]{16}$/);
  assert.equal(a.sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.equal(a.owner,'user');assert.equal(b.taskId,'t-123');
  assert.equal(a.size,bytes.length);
  const again=new Files(root);
  assert.deepEqual(again.list(),[b,a]);assert.deepEqual(again.read(a.id),bytes);
  again.get(a.id).owner='new';
  assert.equal(files.get(a.id).owner,'user');
  files.remove(a.id);
  assert.deepEqual(again.list(),[b]);
  assert(fs.existsSync(part(a,'data.bin')));
  for(const method of ['get','read','remove'])rejects(()=>again[method](a.id),/移除/);
  rejects(()=>again.describe([a.id]));
});

test('UTF-8 summaries redistribute unused space, preserve Unicode and never render HTML/JS/SVG',t=>{
  const {files}=fixture(t);
  const add=(name,s)=>files.add(name,Buffer.from(s));
  for(const suffix of ['html','css','js','svg','csv']){
    const m=add('sample.'+suffix,'<svg onload="alert(1)"/>');
    assert.equal(m.kind,'text');assert.match(m.mime,/^text\/plain/);
  }
  const a=add('a.txt','\uFEFF甲'+'🥥'.repeat(MAX_TEXT/2));
  const b=add('b.md','B'.repeat(MAX_TEXT));
  const c=add('c.json','{}');
  const values=files.describe([a.id,c.id,b.id,a.id]);
  assert.deepEqual(values.map(v=>v.id),[a.id,c.id,b.id]);
  assert(values.every(v=>v.text.isWellFormed()));
  assert.equal(values[0].text[0],'甲');
  assert.deepEqual(values.map(v=>v.truncated),[true,false,true]);
  assert.equal(values[1].text,'{}');
  assert.equal(values.reduce((n,v)=>n+v.text.length,0),MAX_TEXT);
  assert(Math.abs(values[0].text.length-values[2].text.length)<=2);
  assert(files.describe([a.id])[0].text.isWellFormed());
  assert.deepEqual(files.describe([]),[]);
});

test('binary summaries expose metadata alone, supported formats preserve bytes',t=>{
  const {files}=fixture(t);
  const zip=Buffer.alloc(22);zip.writeUInt32LE(0x06054b50);
  const pdf=Buffer.from('%PDF-1.4\nprivate payload\n%%EOF\n');
  const webp=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
  const jpg=Buffer.from('ffd8ffc0000b080001000101011100ffda0008010100003f0000ffd9','hex');
  const members=[
    ['pic.PNG',makePNG(),'image'],['pic.jpeg',jpg,'image'],['pic.webp',webp,'image'],
    ['study.glb',glb(),'model'],['source.pdf',pdf,'document'],['docs.zip',zip,'archive']
  ];
  const ids=[];
  for(const [name,bytes,kind] of members){
    const m=files.add(name,bytes);ids.push(m.id);
    assert.equal(m.kind,kind);
    if(kind==='image')assert.deepEqual([m.width,m.height],[1,1]);
    assert.deepEqual(files.read(m.id),bytes);
  }
  for(const info of files.describe(ids)){
    assert.match(info.text,/仅文件信息/);
    assert.doesNotMatch(info.text,/private payload|asset|scenes|\x00/);
    assert.equal(info.truncated,false);
  }
  const m=files.add('interior.gltf',Buffer.from(gltf));
  assert.equal(files.describe([m.id])[0].text,gltf);
});

test('nonlocal paths, reserved names, invalid identifiers, unsupported and mismatched uploads fail safely',t=>{
  const {files}=fixture(t);
  rejects(()=>new Files('.'));
  for(const bad of ['../a.txt','b/a.txt','\\x.jpg','file:C.txt','NUL .txt','ＣＯＭ１.md','con.txt',
    'x.exe','x.txt:foo.txt','🙂\n.md','x\u202e.js','.git.md','z'.repeat(250)+'.txt','a.txt ','a\0.md',null,{}])
    rejects(()=>files.add(bad,Buffer.from('x')));
  for(const bad of ['../x','f-aaaaaaaaaaaaaaaa/extra','f-123','f-0123456789abcdef',null,{},[]]){
    rejects(()=>files.read(bad));rejects(()=>files.remove(bad));rejects(()=>files.describe([bad]));
  }
  for(const suffix of ['glb','gltf','jpg','jpeg','png','webp','pdf','zip','json'])
    rejects(()=>files.add('false.'+suffix,Buffer.from('test')));
  rejects(()=>files.add('data.txt',Buffer.from([0,1,2])));
  rejects(()=>files.add('data.txt',Buffer.from([254,255])));
  rejects(()=>files.add('data.txt',Buffer.from('hello'),{taskId:'../../x'}));
  rejects(()=>files.add('big.png',makePNG(20000,20000)));
  const broken=makePNG();broken[20]^=1;
  rejects(()=>files.add('bad.png',broken));
  rejects(()=>files.add('bad.glb',glb().subarray(0,-2)));
  rejects(()=>files.add('huge.txt',Buffer.alloc(MAX_FILE+1)),/20 MiB/);
  assert.deepEqual(files.list(),[]);
});

test('read rejects same-size tampering, changed sizes, hard links and directory links',t=>{
  const {files,root,part}=fixture(t);
  const a=files.add('doc.txt',Buffer.from('first'));
  const data=part(a,'data.bin');
  fs.writeFileSync(data,'other');
  rejects(()=>files.read(a.id),/校验/);
  fs.writeFileSync(data,'first!');
  rejects(()=>files.get(a.id),/大小/);
  fs.writeFileSync(data,'first');
  const link=path.join(root,'hard-link');
  fs.linkSync(data,link);
  rejects(()=>files.read(a.id),/路径/);
  fs.unlinkSync(link);
  // Junction creation is blocked in some Windows sandboxes. Drive the same
  // lstat failure branch without requesting a system privilege for this test.
  const original=fs.lstatSync;
  const stub=t.mock.method(fs,'lstatSync',function(file,...args){
    const st=original(file,...args);
    if(file===path.dirname(data))st.isSymbolicLink=()=>true;
    return st;
  });
  try { rejects(()=>files.read(a.id),/路径/) }
  finally { stub.mock.restore() }
});

test('total limit includes retained soft-deleted data without allocating 512 MiB in test',t=>{
  const {files,part}=fixture(t);
  const entries=new Set();
  const count=Math.ceil(MAX_TOTAL/MAX_FILE);
  const stored=Array.from({length:count},(_,i)=>files.add(i+'.txt',Buffer.from('x')));
  files.remove(stored[0].id);
  let total=0;
  for(const m of stored){
    const filename=part(m,'meta.json');
    const record=JSON.parse(fs.readFileSync(filename));
    record.size=Math.min(MAX_TOTAL-total,MAX_FILE);total+=record.size;
    fs.writeFileSync(filename,JSON.stringify(record));
    entries.add([part(m,'data.bin'),record.size]);
  }
  const sizes=new Map(entries), original=fs.lstatSync;
  const stub=t.mock.method(fs,'lstatSync',function(file,...args){
    const st=original(file,...args);
    if(sizes.has(file))st.size=sizes.get(file);
    return st;
  });
  try { rejects(()=>files.add('over.txt',Buffer.from('y')),/512 MiB/) }
  finally { stub.mock.restore() }
});

test('strict dispatch takes complete ordinary text, preserves BOM, and refuses empty, binary or overflowing batches',t=>{
 const {files}=fixture(t);
 const content='\ufeff'+'字'.repeat(52000)+'标一'+'😃'.repeat(52000)+'末尾';
 const m=files.add('note.txt',Buffer.from(content)),other=files.add('part.md',Buffer.from('x'.repeat(150000)));
 assert.equal(files.describe([m.id])[0].truncated,true);
 assert.deepEqual(files.describeFull([m.id]),[{id:m.id,name:m.name,kind:'text',text:content,truncated:false}]);
 assert.throws(()=>files.describeFull([m.id,other.id]),/260,000/);
 assert.throws(()=>files.describeFull([m.id,m.id]));
 const img=files.add('img.png',makePNG());
 assert.throws(()=>files.describeFull([img.id]),/UTF-8/);
 assert.throws(()=>files.describeFull([files.add('empty.txt',Buffer.from('  ')).id]));
 assert.deepEqual(files.describeFull([]),[])
})

// A production save can fail after writing both files but before publishing.
// Exercise that boundary without actually locking the user's file system.
function simulateRenameFailures(t, failures) {
  const rename = fs.renameSync, attempts = [];
  t.mock.method(fs,'renameSync',(from,to)=>{
    if (path.basename(from).startsWith('.pending-f-')) {
      attempts.push([from,to]);
      const fail=failures[attempts.length-1];
      if (fail) {
        if (typeof fail==='function') fail(from,to);
        throw Object.assign(new Error('fixture sharing lock'),{code:typeof fail==='string'?fail:'EPERM'});
      }
    }
    return rename(from,to);
  });
  return attempts;
}
test('shared files retry a busy final rename in place without rewriting the reply',t=>{
  const {files,root}=fixture(t),original=fs.openSync;
  const writes=[];
  t.mock.method(fs,'openSync',(file,...rest)=>{
    if (rest[0]==='wx'&&String(file).includes('.pending-f-')) writes.push(path.basename(file));
    return original(file,...rest);
  });
  const tries=simulateRenameFailures(t,['EPERM','EBUSY','EACCES']);
  const body=Buffer.from('🐳'.repeat(20000)+'x'.repeat(27999)+'尾');
  const meta=files.add('answer.md',body,{owner:'gemini',taskId:'t-example',runId:'r-example'});
  assert.deepEqual(writes,['data.bin','meta.json']);
  assert.ok(tries.length>=4&&tries.length<=5);
  for (const pair of tries) assert.deepEqual(pair,tries[0]);
  assert.deepEqual(fs.readdirSync(path.join(root,'shared-files')),[meta.id]);
  const reopened=new Files(root);
  assert.deepEqual(reopened.read(meta.id),body);
  assert.deepEqual(reopened.list().map(m=>m.id),[meta.id]);
});
test('persistent sharing failure stops and cleans only the two unchanged staging files',t=>{
  const {files,root}=fixture(t),tries=simulateRenameFailures(t,Array(10).fill('EPERM'));
  rejects(()=>files.add('answer.txt',Buffer.from('reply')),/读写失败/);
  assert.equal(tries.length,5);
  assert.deepEqual(fs.readdirSync(path.join(root,'shared-files')),[]);
});
test('other file errors do not retry the rename',t=>{
  const {files,root}=fixture(t),tries=simulateRenameFailures(t,['ENOSPC']);
  rejects(()=>files.add('answer.txt',Buffer.from('reply')),/读写失败/);
  assert.equal(tries.length,1);
  assert.deepEqual(fs.readdirSync(path.join(root,'shared-files')),[]);
});
test('a new destination is never overwritten or removed on a retry',t=>{
  const {files}=fixture(t);
  const tries=simulateRenameFailures(t,[(_,to)=>{
    fs.mkdirSync(to);
    fs.writeFileSync(path.join(to,'keep'),'existing');
  }]);
  rejects(()=>files.add('answer.txt',Buffer.from('reply')),/冲突/);
  assert.equal(tries.length,1);
  assert.equal(fs.readFileSync(path.join(tries[0][1],'keep'),'utf8'),'existing');
});
test('changed staging data or metadata blocks publication even if the length matches',t=>{
  const {files}=fixture(t);
  const change=part=>from=>{
    const file=path.join(from,part),buf=fs.readFileSync(file);
    buf[0]^=1;
    fs.writeFileSync(file,buf);
  };
  const tries=simulateRenameFailures(t,[change('data.bin'),change('meta.json')]);
  for (const part of ['data.bin','meta.json']) {
    rejects(()=>files.add('answer.txt',Buffer.from('reply')),/暂存文件/);
    const [src,dst]=tries.at(-1);
    assert.ok(!fs.existsSync(dst));
    assert.deepEqual(fs.readdirSync(src),[part]);
  }
  assert.equal(tries.length,2);
  assert.deepEqual(files.list(),[]);
});
test('a replaced staging folder is never published or cleared',t=>{
  const {files,root}=fixture(t);
  const originalRename=fs.renameSync;
  const tries=simulateRenameFailures(t,[from=>{
    originalRename(from,path.join(root,'original-stage'));
    fs.mkdirSync(from);
    fs.writeFileSync(path.join(from,'data.bin'),'reply');
  }]);
  rejects(()=>files.add('answer.txt',Buffer.from('reply')),/路径/);
  const [src,dst]=tries[0];
  assert.ok(!fs.existsSync(dst));
  assert.equal(fs.readFileSync(path.join(src,'data.bin'),'utf8'),'reply');
});

test('a long lock preserves the reply for local recovery after restart without another dispatch',async t=>{
  const {Queue}=require('./queue.cjs');
  const {root,files}=fixture(t);
  const tries=simulateRenameFailures(t,Array(5).fill('EBUSY'));
  let calls=0;
  const text='周六开放日，按侧门指示牌入园。';
  const open=()=>new Queue({root,files,online:()=>true,run:async()=>{calls++;return {text}}});
  const queue=open();
  let id,job;
  try {
    id=queue.create({topic:'写一份邀请函',agents:['codex']}).id;
    await new Promise(resolve=>setImmediate(resolve));
    job=queue.get(id).jobs[0];
    assert.equal(job.status,'done');
    assert.equal(job.text,text);
    assert.equal(job.outputId,null);
    assert.equal(queue.summaries(id)[0].jobs[0].copyMissing,true);
    assert.equal(tries.length,5);
    assert.deepEqual(files.list(),[]);
  } finally { queue.shutdown() }
  const reopened=open();
  try {
    const saved=reopened.restoreCopy(id,'codex',job.runId).jobs[0];
    assert.ok(saved.outputId,saved.note);
    assert.deepEqual(new Files(root).read(saved.outputId),Buffer.from(text));
    const again=reopened.restoreCopy(id,'codex',job.runId).jobs[0];
    assert.equal(again.outputId,saved.outputId);
    assert.equal(files.list().length,1);
    assert.equal(calls,1);
  } finally { reopened.shutdown() }
});

test('a partial write is cleaned locally and never retried as a rename',t=>{
  const {files,root}=fixture(t),original=fs.writeFileSync;
  const tries=simulateRenameFailures(t,[]);
  let writes=0;
  t.mock.method(fs,'writeFileSync',(file,bytes,...rest)=>{
    if (typeof file==='number'&&++writes===2) {
      original(file,bytes.subarray(0,7));
      throw Object.assign(new Error('mock short write'),{code:'ENOSPC'});
    }
    return original(file,bytes,...rest);
  });
  rejects(()=>files.add('answer.txt',Buffer.from('reply')),/读写失败/);
  assert.equal(writes,2);
  assert.deepEqual(tries,[]);
  assert.deepEqual(fs.readdirSync(path.join(root,'shared-files')),[]);
});
