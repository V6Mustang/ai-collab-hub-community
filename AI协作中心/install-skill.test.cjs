'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {run}=require('./install-skill.cjs');
const skill='ai-collab-hub';
const names=['SKILL.en.md','SKILL.md','agents/openai.yaml','scripts/hub.cjs'];

function fixture(t) {
  const tmp=fs.realpathSync.native(os.tmpdir());
  const dir=fs.mkdtempSync(path.join(tmp,'ai-skill-'));
  t.after(()=>{
    assert.equal(path.dirname(dir),tmp);
    assert.match(path.basename(dir),/^ai-skill-\w{6}$/);
    assert.equal(fs.realpathSync.native(dir),dir);
    fs.rmSync(dir,{force:true,recursive:true});
  });
  const home=path.join(dir,'临时 用户','.codex'),root=path.join(dir,'临时 发行版');
  const dest=path.join(home,'skills',skill),base=path.join(root,'skills',skill);
  const src=rel=>path.join(base,rel),out=rel=>path.join(dest,rel);
  const put=(file,text)=>{
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,text);
  };
  for(const n of names)put(src(n),'// example '+n);
  put(src('hub.local.json'),'private settings');
  put(src('scripts/unrelated.cjs'),'unrelated file');
  return {home,root,dest,src,out,put,dir,invoke:(...args)=>run(args,root,home)};
}
test('preview never writes or reports local paths, install copies only the four files and its own binding',t=>{
  const {root,home,invoke,out,dest,dir}=fixture(t);
  assert.equal(invoke('--check').status,'ready');
  assert.ok(!JSON.stringify(invoke('--check')).includes(path.basename(dir)));
  assert.ok(!fs.existsSync(home));
  assert.equal(invoke('--install').status,'installed');
  assert.deepEqual(fs.readdirSync(dest).sort(),['SKILL.en.md','SKILL.md','agents','hub.local.json','scripts']);
  assert.deepEqual(fs.readdirSync(out('scripts')),['hub.cjs']);
  assert.deepEqual(fs.readdirSync(out('agents')),['openai.yaml']);
  for(const n of names)assert.equal(fs.readFileSync(out(n),'utf8'),'// example '+n);
  assert.deepEqual(JSON.parse(fs.readFileSync(out('hub.local.json'),'utf8')),{root,scanSiblings:false});
});
test('both language guides are checked before any installation writes',t=>{
  const {home,src,invoke}=fixture(t);
  fs.unlinkSync(src('SKILL.en.md'));
  assert.throws(()=>invoke('--check'),/源文件|source file/);
  assert.throws(()=>invoke('--install'),/源文件|source file/);
  assert.ok(!fs.existsSync(home));
});
test('existing private skill and its neighbours stay untouched',t=>{
  const {home,invoke,out,put}=fixture(t);
  const neighbour=path.join(home,'skills','other','SKILL.md');
  put(neighbour,'hello');
  put(out('hub.local.json'),'original');
  assert.equal(invoke('--check').status,'exists');
  assert.equal(invoke('--install').status,'exists');
  assert.equal(fs.readFileSync(out('hub.local.json'),'utf8'),'original');
  assert.equal(fs.readFileSync(neighbour,'utf8'),'hello');
  assert.ok(!fs.existsSync(out('SKILL.md')));
});
test('refuses unrecognised operations and non-local or ambiguous destinations',t=>{
  const {root,home,invoke}=fixture(t);
  for(const args of [[],['--force'],['--install','--check'],['--install','other-dir']])
    assert.throws(()=>invoke(...args),/预检|preflight/);
  for(const h of ['relative','.','\\\\server\\share',path.parse(home).root,home+path.sep+'..'+path.sep+'other'])
    assert.throws(()=>run(['--install'],root,h),/CODEX_HOME/);
  assert.ok(!fs.existsSync(home));
});
test('a missing or hard-linked file is rejected before creating a profile',t=>{
  const {home,src,invoke}=fixture(t);
  fs.unlinkSync(src('scripts/hub.cjs'));
  assert.throws(()=>invoke('--install'),/源文件|source file/);
  fs.linkSync(src('hub.local.json'),src('scripts/hub.cjs'));
  assert.throws(()=>invoke('--install'),/链接|link/);
  assert.ok(!fs.existsSync(home));
});
test('rejects source and destination junctions without following them for a write',t=>{
  const {src,home,invoke,dir}=fixture(t);
  const outside=path.join(dir,'outside');
  fs.mkdirSync(outside);
  fs.mkdirSync(home,{recursive:true});
  const parent=path.join(home,'skills');
  const junction=process.platform==='win32'?'junction':'dir';
  try { fs.symlinkSync(outside,parent,junction); }
  catch (e) {
    // Some test sandboxes prohibit junction creation. Exercise the same checks
    // by simulating the lstat result for a reparse point in each position.
    if(!['EPERM','EACCES'].includes(e.code))throw e;
    const lstat=fs.lstatSync;
    let linked=parent;
    const mock=t.mock.method(fs,'lstatSync',(d,opts)=>d===linked?
      {isDirectory:()=>true,isSymbolicLink:()=>true}:lstat(d,opts));
    try {
      assert.throws(()=>invoke('--install'),/链接|link/);
      linked=src('agents');
      assert.throws(()=>invoke('--install'),/链接|link/);
    } finally {mock.mock.restore()}
    assert.ok(!fs.existsSync(parent));
    return;
  }
  assert.throws(()=>invoke('--install'),/链接|link/);
  assert.deepEqual(fs.readdirSync(outside),[]);
  fs.unlinkSync(parent);
  fs.renameSync(src('agents'),path.join(dir,'moved'));
  fs.symlinkSync(path.join(dir,'moved'),src('agents'),junction);
  assert.throws(()=>invoke('--install'),/链接|link/);
  assert.ok(!fs.existsSync(parent));
});
