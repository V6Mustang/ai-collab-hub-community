'use strict';
// Offline. No extraction, installation, model calls or network access.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {run}=require('./takeover.cjs');
function verify(dir){
 const result=run('--release');
 const state=require('../PROJECT_STATE.json');
 const base=fs.realpathSync.native(dir);
 const media=Object.values(state.tutorials).flatMap(t=>[t.video,t.subtitles]);
 const list=[state.share.installer,state.kit,...media];
 const checked=list.concat(state.checksums).map(asset=>{
  const file=path.join(base,asset.name),st=fs.lstatSync(file);
  A.ok(st.isFile()&&st.size===asset.bytes&&fs.realpathSync.native(file)===file,asset.name);
  const data=fs.readFileSync(file);
  A.equal(createHash('sha256').update(data).digest('hex'),asset.sha256,asset.name);
  if(file.endsWith('.mp4'))A.ok(data.toString('ascii',4,8)==='ftyp'&&data.includes('moov')&&data.includes('mdat'));
  if(file.endsWith('.srt'))A.equal((data.toString('utf8').match(/ --> /g)||[]).length,17);
  return data
 });
 const [installer,kit]=checked;
 A.equal(installer.toString('ascii',0,2),'MZ');A.equal(kit.readUInt32LE(0),0x04034b50);
 A.ok(installer.includes(kit),'Installer must embed the verified ZIP');
 A.equal(checked.at(-1).toString('utf8'),list.map(a=>a.sha256+'  '+a.name+'\n').join(''));
 return {...result,assets:checked.length,embeddedZip:true,videos:2,subtitles:2}
}
module.exports={verify};
if(require.main===module)try{
 A.equal(process.argv.length,3,'Provide a local release asset directory');
 console.log(JSON.stringify(verify(process.argv[2])))
}catch(e){console.error('Check the release assets and source revision.',e.code||'CHECK_FAILED');process.exitCode=1}
