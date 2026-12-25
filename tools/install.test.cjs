'use strict';

// All release responses are synthetic. No network, real install, or model calls.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {crc32,deflateRawSync} = require('node:zlib');
const {run,parse} = require('./install.cjs');
const onWindows = process.platform === 'win32' ? test : test.skip;
const api = 'https://api.github.com/repos/V6Mustang/ai-collab-hub-community/releases/';
const version = 'v2.7.3';
const name = 'AI-Collab-Hub-v2.7.3-Windows.zip';
const url = 'https://github.com/V6Mustang/ai-collab-hub-community/releases/download/' + version + '/' + name;
const cdn = 'https://release-assets.githubusercontent.com/github-production-release-asset/test';
const hash = b => createHash('sha256').update(b).digest('hex');

// Small UTF-8 ZIP containing only inert files. Same record format as package.cjs.
function sample(extra=[]) {
  const entries = ['第一次使用.html','connect.cjs','AGENTS.md','launcher.cjs','hub.cjs','avatars/sample.png',
    'index.html','skills/ai-collab-hub/SKILL.md',...extra];
  const files = [], central = [];
  let offset = 0;
  for (const entry of entries) {
    const key = Buffer.from('AI协作中心/' + entry);
    const stored = entry === 'avatars/sample.png';
    const content = stored ? Buffer.alloc(200_000,0x81) :
      Buffer.from(entry === 'index.html' ? '<title>AI 协作中心 V2.7.3</title>' : 'inert sample');
    const value = stored ? content : deflateRawSync(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(0x800,6);
    local.writeUInt16LE(stored ? 0 : 8,8);
    local.writeUInt16LE(0x21,12);
    local.writeUInt32LE(crc32(content),14);
    local.writeUInt32LE(value.length,18);
    local.writeUInt32LE(content.length,22);
    local.writeUInt16LE(key.length,26);
    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50);
    index.writeUInt16LE(20,4);
    local.copy(index,6,4,30);
    index.writeUInt32LE(offset,42);
    central.push(index,key);
    files.push(local,key,value);
    offset += local.length + key.length + value.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length,8);
  end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(directory.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...files,directory,end]);
}
function fixture(t) {
  const base = fs.realpathSync.native(os.tmpdir());
  const root = fs.mkdtempSync(path.join(base,'hub-installer-'));
  const local = path.join(root,'目录 with spaces');
  fs.mkdirSync(local);
  t.after(()=>{
    assert.equal(path.dirname(root),base);
    assert.equal(fs.realpathSync.native(root),root);
    assert.match(path.basename(root),/^hub-installer-[a-zA-Z0-9]{6}$/);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const calls = [];
  function simulate({bytes=sample(),digest='sha256:' + hash(bytes),redirect=cdn,tag=version,link=url}={}) {
    const request = async (target,options) => {
      calls.push(target);
      assert.equal(options.method,'GET');
      assert.equal(options.redirect,'manual');
      assert.equal(options.credentials,'omit');
      assert.deepEqual(Object.keys(options.headers),['User-Agent','Accept']);
      if (target === api+'latest' || target === api+'tags/'+version)
        return Response.json({draft:false,prerelease:false,tag_name:tag,assets:[
          {name,digest,size:bytes.length,state:'uploaded',browser_download_url:link}
        ]});
      if (target === url) return new Response(null,{status:302,headers:{location:redirect}});
      assert.equal(target,cdn);
      return new Response(bytes);
    };
    return args=>run(args,{request,local});
  }
  return {local,calls,simulate,base:path.join(local,'AI-Collab-Hub')};
}

test('requires a single mode and strict optional values',()=>{
  for (const args of [[],['--install','--check'],['--check','--force'],['--check','--version','latest'],
    ['--install','--version','v2.7.3/../'],['--check','--sha256','invalid'],
    ['--check','--version',version,'--version',version]]) assert.throws(()=>parse(args));
});
onWindows('latest preflight never writes files or downloads the asset',async t=>{
  const f = fixture(t);
  const check = await f.simulate()(['--check']);
  assert.equal(check.status,'ready');
  assert.equal(check.sha256,hash(sample()));
  assert.ok(check.next.endsWith('--install --version '+version+' --sha256 '+check.sha256));
  assert.deepEqual(f.calls,[api+'latest']);
  assert.deepEqual(fs.readdirSync(f.local),[]);
});
onWindows('verified pinned release installs inert files exactly once, never starting a process from the ZIP',async t=>{
  const f = fixture(t);
  const install = f.simulate();
  const args = ['--install','--version',version,'--sha256',hash(sample())];
  const result = await install(args);
  assert.equal(result.status,'installed');
  assert.equal(result.started,false);
  assert.equal(result.dir,path.join(f.base,version,'AI协作中心'));
  assert.equal(fs.readFileSync(path.join(result.dir,'第一次使用.html'),'utf8'),'inert sample');
  assert.deepEqual(fs.readFileSync(path.join(result.dir,'avatars','sample.png')),Buffer.alloc(200_000,0x81));
  assert.deepEqual(f.calls,[api+'tags/'+version,url,cdn]);
  const keep = path.join(result.dir,'connect.cjs');
  fs.writeFileSync(keep,'local changes');
  assert.equal((await install(args)).status,'exists');
  assert.equal(f.calls.length,4);
  assert.equal(fs.readFileSync(keep,'utf8'),'local changes');
});
onWindows('unexpected metadata, digest and redirect never write files',async t=>{
  const f = fixture(t);
  for (const item of [{link:'https://example.invalid/zip'},{tag:'v0.0.1'},{digest:null},
    {digest:'sha256:'+'0'.repeat(64)},{redirect:'https://example.invalid/wrong'}]) {
    await assert.rejects(f.simulate(item)(['--install','--version',version]),/official|SHA-256|release/);
  }
  await assert.rejects(f.simulate()(['--install','--sha256','f'.repeat(64)]),/pinned/);
  assert.deepEqual(fs.readdirSync(f.local),[]);
});
onWindows('invalid paths and duplicate entries never reach the target directory',async t=>{
  const f = fixture(t);
  for (const invalid of ['../../outside.txt','sample:stream','CONNECT.cjs','nul.txt']) {
    await assert.rejects(f.simulate({bytes:sample([invalid])})(['--install']),/extract/);
    assert.deepEqual(fs.readdirSync(f.base),[]);
    assert.deepEqual(fs.readdirSync(f.local),['AI-Collab-Hub']);
  }
});

onWindows('explicit rate limits use only the pinned official Pages manifest',async t=>{
  const {local}=fixture(t);
  const metadata=require('../docs/release.json');
  const preflight=(status,overrides={},headers={})=>run(['--check'],{local,request:async target=>{
    if(target===api+'latest')return new Response('{}',{status,headers});
    assert.equal(target,'https://v6mustang.github.io/ai-collab-hub-community/release.json');
    return new Response(JSON.stringify({...metadata,...overrides}));
  }});
  for(const status of [403,429]){
    const result=await preflight(status,{}, {'x-ratelimit-remaining':'0'});
    assert.equal(result.source,'verified-pages-manifest');
    assert.equal(result.sha256,metadata.sha256);
    assert.equal(result.url,url);
    assert.equal(result.status,'ready');
  }
  await assert.rejects(preflight(403),/403/);
  await assert.rejects(preflight(429,{url:'https://example.org/other'}),/official/);
  await assert.rejects(preflight(429,{sha256:'0'.repeat(64)}),/not recognized/);
  await assert.rejects(preflight(429,{version:'v0.0.0'}),/not recognized/);
  assert.deepEqual(fs.readdirSync(local),[]);
});
