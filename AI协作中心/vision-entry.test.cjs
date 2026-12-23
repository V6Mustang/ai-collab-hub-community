'use strict';
// Only imageSender is imported. All filesystem state and routes are synthetic,
// and even the successful delivery path uses an in-memory execute callback.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createHash} = require('node:crypto');
const {imageSender} = require('./vision-entry.cjs');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const jpg = Buffer.from('ffd8ffc0000b080001000101011100ffda0008010100003f0000ffd9','hex');
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const sha = b=>createHash('sha256').update(b).digest('hex');
const write = (file,obj)=>fs.writeFileSync(file,JSON.stringify(obj)+'\n');
const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
const id = 'h-0123456789abcdef';
const routes = {
  claude:{model:'fake-claude',recipient:'fake-A'},
  gemini:{model:'fake-gemini',recipient:'fake-B'}
};
function fixture(t,route='claude') {
  const base = fs.realpathSync.native(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base,'vision-entry-test-'));
  const meta = path.join(root,'reports'), exchange = path.join(root,'exchange');
  const d = path.join(meta,id), q = path.join(exchange,id);
  t.after(()=>{
    assert.equal(path.dirname(root),base);
    assert.equal(fs.realpathSync.native(root),root);
    assert.match(path.basename(root),/^vision-entry-test-[a-z0-9]{6}$/i);
    fs.rmSync(root,{recursive:true,force:true});
  });
  for (const dir of [meta,exchange,d,q]) fs.mkdirSync(dir);
  const request = path.join(q,'c1.json'), job = path.join(d,'bound1.json');
  const manifest = path.join(d,'images1.json'), receipt = path.join(d,'image-request1.json');
  const args = ['agentapi','send-message','--as-user','--model='+routes[route].model,
    routes[route].recipient,'仅查看 '+id+'/c1.json。纯文字要求应原样保留。'];
  const app = 'simulated-only', io = {shell:false}, result = {simulated:true}, calls = [];
  const sender = imageSender({meta,exchange,routes},(...argv)=>{calls.push(argv);return result});
  const send = (argv=args)=>sender(app,argv,io);
  function configure(images,opts={}) {
    write(request,{round:1,limit:1,topic:'private-topic',token:'private-token',...opts.request});
    const digest = sha(fs.readFileSync(request));
    write(job,{id,round:1,at:new Date().toISOString(),route,digest,...opts.job});
    if (images) write(manifest,{id,route,digest,images,...opts.manifest});
    return digest;
  }
  function attachment(name='image-1.png',bytes=png) {
    // File creation is always local. Invalid names are injected only into JSON.
    assert.match(name,/^image-\d+\.[a-z]+$/);
    fs.writeFileSync(path.join(q,name),bytes);
    return {name,hash:sha(bytes)};
  }
  function rejected(argv=args) {
    assert.throws(()=>send(argv));
    assert.equal(calls.length,0);
    assert(!fs.existsSync(receipt));
  }
  return {root,q,d,exchange,request,job,manifest,receipt,args,app,io,result,calls,
    configure,attachment,send,rejected};
}

test('text-only tasks preserve the exact original arguments, even with an unlisted local image',t=>{
  const f = fixture(t);
  f.configure(null);
  f.attachment();
  const before = f.args.slice();
  assert.equal(f.send(),f.result);
  assert.deepEqual(f.calls,[[f.app,before,f.io]]);
  assert.equal(f.calls[0][1],f.args);
  assert(!fs.existsSync(f.receipt));
});

test('other command types and later rounds pass through without the vision prompt',t=>{
  const f = fixture(t);
  f.configure([f.attachment()]);
  for (const [i,value] of [[0,'other'],[1,'status'],[2,'--other'],[5,id+'/c2.json'],[5,'no task']]) {
    const args = f.args.with(i,value);
    assert.equal(f.send(args),f.result);
    assert.equal(f.calls.at(-1)[1],args);
    assert(!fs.existsSync(f.receipt));
  }
});

for (const name of Object.keys(routes)) test('valid '+name+' images are ordered, scoped and marked once',t=>{
  const f = fixture(t,name);
  const images = [f.attachment(),f.attachment('image-2.jpg',jpg),f.attachment('image-3.webp',webp)];
  if (name==='gemini') for (let n=4;n<=6;n++) images.push(f.attachment('image-'+n+'.png'));
  fs.writeFileSync(path.join(f.q,'unlisted.png'),png);
  const digest = f.configure(images), original = f.args.slice();
  assert.equal(f.send(),f.result);
  assert.equal(f.calls.length,1);
  const [[app,args,io]] = f.calls;
  assert.equal(app,f.app);assert.equal(io,f.io);
  assert.deepEqual(f.args,original);
  assert.deepEqual(args.slice(0,5),original.slice(0,5));
  assert.equal(args.length,6);
  const prompt = args[5];
  assert(prompt.includes(id+'/c1.json') && prompt.includes(id+'/a1.json'));
  assert(prompt.includes(images.map(v=>id+'/'+v.name).join('、')));
  assert(!prompt.includes(f.root) && !prompt.includes(original[5]));
  assert.doesNotMatch(prompt,/unlisted|private-token|private-topic|reports/);
  assert.match(prompt,/【已看图】/);assert.match(prompt,/【无法看图】/);
  const proof = read(f.receipt);
  assert.deepEqual(proof,{id,digest,images:images.map(v=>v.name),at:new Date(proof.at).toISOString()});
  assert.throws(()=>f.send());
  assert.equal(f.calls.length,1);
  assert.deepEqual(read(f.receipt),proof);
});

test('an image manifest cannot name unrelated, misordered, duplicate or excessive files',t=>{
  const f = fixture(t);
  const first = f.attachment(), second = f.attachment('image-2.png');
  const sibling = path.join(f.exchange,'outside.png');
  fs.writeFileSync(sibling,png);
  for (const name of ['../outside.png','..\\outside.png',sibling,'image-0.png','image-1.svg',
    'image-1.PNG','image-01.png','image-1.png.exe','image-1.png:extra','image-7.png']) {
    f.configure([{...first,name}]);f.rejected();
  }
  for (const list of [[],[second],[second,first],[first,first],Array(7).fill(first),[null],{}]) {
    f.configure(list);f.rejected();
  }
  assert.deepEqual(fs.readFileSync(sibling),png);
});

test('rejects missing files, linked images, type mismatches and altered pixels before dispatch',t=>{
  const f = fixture(t);
  for (const [name,bytes] of [['image-1.png',jpg],['image-1.jpg',webp],['image-1.webp',png],
    ['image-1.png',Buffer.from('not an image')],['image-1.png',Buffer.alloc(0)]]) {
    f.configure([f.attachment(name,bytes)]);f.rejected();
  }
  const first = f.attachment(), second = f.attachment('image-2.png');
  f.configure([first,second]);
  const file = path.join(f.q,second.name);
  const altered = Buffer.from(png);
  altered[altered.length-1] ^= 1;
  fs.writeFileSync(file,altered);f.rejected();
  fs.unlinkSync(file);f.rejected();
  fs.linkSync(path.join(f.q,first.name),file);f.rejected();
});

test('request bytes, task id, round, research mode and both digests remain bound',t=>{
  const f = fixture(t), images = [f.attachment()];
  const other = 'h-aaaaaaaaaaaaaaaa', bad = '0'.repeat(64);
  for (const opts of [{request:{limit:2}},{request:{round:2}},{job:{round:2}},
    {job:{id:other}},{job:{research:true}},{job:{digest:bad}},
    {manifest:{id:other}},{manifest:{digest:bad}},{job:{digest:bad},manifest:{digest:bad}}]) {
    f.configure(images,opts);f.rejected();
  }
  f.configure(images);
  fs.appendFileSync(f.request,' ');f.rejected();
  for (const file of [f.job,f.request,f.manifest]) {
    f.configure(images);fs.writeFileSync(file,'{bad');f.rejected();
  }
});

test('mismatched or unknown routes, recipients and models never call execute',t=>{
  const f = fixture(t), images = [f.attachment()];
  const gemini = routes.gemini;
  for (const cfg of [{job:{route:'gemini'}},{manifest:{route:'gemini'}},
    {job:{route:'codex'},manifest:{route:'codex'}},
    {job:{route:'__proto__'},manifest:{route:'__proto__'}}]) {
    f.configure(images,cfg);f.rejected();
  }
  f.configure(images);
  f.rejected(f.args.with(3,'--model='+gemini.model));
  f.rejected(f.args.with(4,gemini.recipient));
  f.rejected(f.args.with(3,'--model='+gemini.model).with(4,gemini.recipient));
});
