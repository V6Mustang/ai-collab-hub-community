'use strict';
// Offline source check. Resume reads only public handoff files and the reviewed
// runtime list. It never starts providers, scans a user's home or edits files.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=fs.realpathSync.native(path.join(__dirname,'..'));
const folder='AI协作中心/';
const source='https://github.com/V6Mustang/ai-collab-hub-community';
const hash=b=>createHash('sha256').update(b).digest('hex');
function read(name){
 const file=path.resolve(root,name);
 A.ok(!name.includes('\\')&&!name.includes(':')&&name.split('/').every(p=>p&&p!=='.'&&p!=='..')&&
   file.startsWith(root+path.sep),'Invalid workspace path');
 const st=fs.lstatSync(file);
 A.ok(st.isFile()&&st.size<64*1024*1024&&fs.realpathSync.native(file)===file,'Invalid source file');
 return fs.readFileSync(file)
}
function snapshot(){
 const {manifest}=require('../AI协作中心/package.cjs');
 const names=[...manifest].sort();
 A.equal(names.length,new Set(names).size);
 return Object.fromEntries(names.map(n=>[n,hash(read(folder+n))]))
}
function run(mode){
 A.ok(+process.versions.node.split('.')[0]>=24,'Use Node.js 24+');
 A.ok(['--resume','--release','--snapshot'].includes(mode),'Use --resume, --release or --snapshot');
 if(mode==='--snapshot')return snapshot();
 const state=JSON.parse(read('PROJECT_STATE.json')),pins=JSON.parse(read('qa/town-files.json'));
 A.equal(state.source,source);
 A.equal(state.branch,'main');
 A.match(state.tag,/^v\d+\.\d+\.\d+-town\.\d+\.\d+$/);
 A.equal(state.tag,'v'+state.baseVersion+'-town.'+state.preview+'.'+state.revision);
 A.equal(state.release,source+'/releases/tag/'+state.tag);
 A.equal(state.share.dispatchOnInstall,false);
 const {installer}=state.share,media=Object.values(state.tutorials).flatMap(t=>[t.video,t.subtitles]);
 const assets=[installer,state.kit,...media,state.checksums];
 A.equal(new Set(assets.map(a=>a.name)).size,7);
 for(const a of assets){
  A.match(a.name,/^[a-z0-9][a-z0-9._-]+$/i);
  A.equal(a.url,source+'/releases/download/'+state.tag+'/'+a.name);
  A.match(a.sha256,/^[a-f0-9]{64}$/);A.ok(a.bytes>0&&Number.isSafeInteger(a.bytes))
 }
 const docs=['AGENTS.md','AGENTS.en.md','CLAUDE.md','GEMINI.md','README.md','README.en.md','SHARE.md',
  'PROJECT_REQUIREMENTS.md','TOWN_HANDOFF.md','SECURITY.md','SECURITY.en.md','AI协作中心/CHANGELOG.md'];
 const text=Object.fromEntries(docs.map(n=>[n,read(n).toString('utf8')]));
 A.ok(Object.values(text).every(t=>t.trim().length>100),'Missing handoff');
 A.equal(Object.keys(pins).length,state.kit.entries);
 let changed=0,missing=0;
 for(const [name,expected] of Object.entries(pins)){
  A.match(expected,/^[a-f0-9]{64}$/);
  try{if(hash(read(folder+name))!==expected)changed++}
  catch(e){if(e.code!=='ENOENT')throw e;missing++}
 }
 if(mode==='--release'){
  A.equal(changed+missing,0,'Review changed or missing runtime files');
  A.deepEqual(snapshot(),pins,'Manifest differs');
  const app=path.join(root,'AI协作中心');
  const kit=require('../AI协作中心/package.cjs').build(app,{checkOnly:true});
  A.equal(kit.sha256,state.kit.sha256);A.equal(kit.count,state.kit.entries);
  A.equal(kit.filename,state.kit.name);A.equal(kit.size,state.kit.bytes);
  const launcher=read(state.launcher.file);
  A.equal(state.launcher.file,folder+'打开协作小镇.exe');
  A.equal(hash(launcher),state.launcher.sha256);A.equal(launcher.length,state.launcher.bytes);
  A.ok(read(folder+'town-go.cjs').includes(Buffer.from(hash(launcher),'hex').toString('base64')));
  for(const f of docs.slice(0,6))A.ok(text[f].includes(source)&&text[f].includes('SHARE.md'),f);
  for(const n of ['README.md','README.en.md']){
   for(const item of media)A.ok(text[n].includes(item.url),'Missing bilingual tutorial');
  }
  for(const pin of [installer.url,installer.bytes,installer.sha256,kit.sha256,state.checksums.url])
   A.ok(text['SHARE.md'].includes(String(pin)),'Stale installation guide');
  A.ok(read(folder+'快速开始.html').includes('<code id="link">'+source+'</code>'));
  A.ok(text[folder+'CHANGELOG.md'].includes(state.tag))
 }
 return {ok:true,mode,release:state.tag,publicSource:source,checked:Object.keys(pins).length,
  changed,missing,releaseVerified:mode==='--release',readOnly:true,dispatches:0,
  next:changed||missing?'Review local source differences before editing.':'Read TOWN_HANDOFF.md and follow the current request.'}
}
module.exports={run};
if(require.main===module)try{
 A.equal(process.argv.length,3,'Expected one mode');
 console.log(JSON.stringify(run(process.argv[2]),null,2))
}catch(e){console.error('Handoff check stopped. Inspect local files without overwriting them.',e.code||'CHECK_FAILED');
 process.exitCode=1}
