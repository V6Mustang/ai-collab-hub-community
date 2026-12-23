'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {createHash} = require('node:crypto');
const {Files} = require('./files.cjs');
const {stageImages} = require('./image-stage.cjs');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const jpg = Buffer.from('ffd8ffc0000b080001000101011100ffda0008010100003f0000ffd9','hex');
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');

function fixture(t) {
  const base = fs.realpathSync.native(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base,'ai-stage-check-'));
  t.mock.method(os,'tmpdir',()=>root);
  const store = new Files(root), ids = [];
  function add(name,bytes) {
    const {id} = store.add(name,bytes);
    ids.push(id);
    return id;
  }
  t.after(()=>{
    assert.equal(path.dirname(root),base);
    assert.equal(fs.realpathSync.native(root),root);
    assert.match(path.basename(root),/^ai-stage-check-[a-z0-9]{6}$/i);
    for (const id of ids) {
      const d = path.join(root,'shared-files',id);
      assert.equal(fs.realpathSync.native(d),d);
      for (const leaf of ['meta.json','data.bin','removed']) {
        const file = path.join(d,leaf);
        if (fs.existsSync(file)) fs.unlinkSync(file);
      }
      fs.rmdirSync(d);
    }
    fs.rmdirSync(path.join(root,'shared-files'));
    fs.rmdirSync(root);
  });
  return {root,store,add};
}

test('only images are staged, in order, with original bytes and fresh private names',t=>{
  const {root,store,add} = fixture(t);
  const ids = [add('原图.PNG',png),add('原图.svg',Buffer.from('<svg/>')),
    add('样例.jpeg',jpg),add('另一个.webp',webp),add('a.pdf',Buffer.from('%PDF-1.4\n%%EOF\n'))];
  const rows = store.describe(ids), before = structuredClone(rows);
  const {files,cleanup} = stageImages(store,rows);
  const stages = files.filter(row=>row.kind==='image');
  const dir = path.dirname(stages[0].imagePath);
  try {
    assert.deepEqual(rows,before);
    assert.deepEqual(files.map(f=>f.id),ids);
    for (const index of [1,4]) assert.deepEqual(files[index],rows[index]);
    assert.equal(path.dirname(dir),root);
    if (process.platform !== 'win32') assert.equal(fs.statSync(dir).mode & 0o077,0);
    assert.equal(stages.length,3);
    stages.forEach((f,i)=>{
      const source = [png,jpg,webp][i];
      assert(path.isAbsolute(f.imagePath));
      assert.equal(path.dirname(f.imagePath),dir);
      assert.equal(path.extname(f.imagePath),['.png','.jpg','.webp'][i]);
      assert.equal(f.text,'图片附件 '+(i+1)+' · 1×1');
      assert.equal(f.sha256,createHash('sha256').update(source).digest('hex'));
      assert.deepEqual(fs.readFileSync(f.imagePath),source);
      if (process.platform !== 'win32') assert.equal(fs.statSync(f.imagePath).mode & 0o077,0);
    });
  } finally { cleanup();cleanup() }
  assert(!fs.existsSync(dir));
  assert.deepEqual(store.read(ids[0]),png);
});

test('no temporary directory or store access for text-only and empty requests',t=>{
  const {store,add} = fixture(t);
  const rows = store.describe([add('简报.md',Buffer.from('方案。'))]);
  const mk = t.mock.method(fs,'mkdtempSync',()=>assert.fail('unexpected allocation'));
  for (const r of [rows,[]]) {
    const staged = stageImages(null,r);
    assert.deepEqual(staged.files,r);
    staged.cleanup();
  }
  assert.equal(mk.mock.callCount(),0);
});

test('concurrent deliveries and altered output rows cannot redirect cleanup',t=>{
  const {store,add} = fixture(t);
  const rows = store.describe([add('x.png',png)]);
  const a = stageImages(store,rows), b = stageImages(store,rows);
  const av = a.files[0].imagePath, bv = b.files[0].imagePath;
  try {
    assert.notEqual(path.dirname(av),path.dirname(bv));
    a.files[0].imagePath = bv;
    a.cleanup();
    assert(!fs.existsSync(av));
    assert.deepEqual(fs.readFileSync(bv),png);
  } finally { a.cleanup(); b.cleanup() }
});

test('a replacement file and unowned entries survive cleanup',t=>{
  const {store,add} = fixture(t);
  const {files,cleanup} = stageImages(store,store.describe([add('x.png',png)]));
  const file = files[0].imagePath, dir = path.dirname(file);
  const moved = path.join(dir,'moved'), extra = path.join(dir,'other.txt');
  fs.renameSync(file,moved);
  fs.writeFileSync(file,'replacement',{flag:'wx'});
  fs.writeFileSync(extra,'extra',{flag:'wx'});
  try {
    cleanup();cleanup();
    assert.equal(fs.readFileSync(file,'utf8'),'replacement');
    assert.equal(fs.readFileSync(extra,'utf8'),'extra');
    assert.deepEqual(fs.readFileSync(moved),png);
  } finally {
    for (const f of [moved,file,extra]) if (fs.existsSync(f)) fs.unlinkSync(f);
    if (fs.existsSync(dir)) fs.rmdirSync(dir);
  }
});

test('invalid, removed and tampered attachments fail without disclosing paths or retaining earlier copies',t=>{
  const {root,store,add} = fixture(t);
  const [first,second,txt] = store.describe([add('a.png',png),add('b.png',png),add('c.txt',Buffer.from('abc'))]);
  const reject = r=>{
    assert.throws(()=>stageImages(store,[first,r]),e=>e.public && !e.message.includes(root));
    assert.deepEqual(fs.readdirSync(root),['shared-files']);
  };
  reject({...txt,kind:'image'});
  reject({...second,name:'../changed.png'});
  const data = path.join(root,'shared-files',second.id,'data.bin');
  fs.writeFileSync(data,Buffer.alloc(png.length));
  reject(second);
  store.remove(second.id);
  reject(second);
});

test('a partial write is cleaned and the filesystem error stays private',t=>{
  const {root,store,add} = fixture(t);
  const rows = store.describe([add('a.png',png),add('b.png',png)]);
  const write = fs.writeFileSync;
  let count = 0;
  const mock = t.mock.method(fs,'writeFileSync',(fd,bytes)=>{
    if (++count === 2) {
      write(fd,bytes.subarray(0,3));
      throw Error('simulated failure '+root);
    }
    return write(fd,bytes);
  });
  try {
    assert.throws(()=>stageImages(store,rows),e=>e.public && !e.message.includes(root) && !e.message.includes('simulated'));
    assert.equal(count,2);
    assert.deepEqual(fs.readdirSync(root),['shared-files']);
  } finally { mock.mock.restore() }
});
