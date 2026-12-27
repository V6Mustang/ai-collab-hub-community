'use strict';
// Runs the audited Windows installer only in a new, isolated user-data tree.
// No model discovery or network calls. A separate manual test covers live launch.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),A=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=fs.realpathSync.native(path.join(__dirname,'..'));
const state=JSON.parse(fs.readFileSync(path.join(root,'PROJECT_STATE.json'),'utf8'));
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const file=path.resolve(process.argv[2]||path.join(root,'.checks/TownLink.exe'));
function check(){
 A.equal(process.platform,'win32');
 A.equal(fs.realpathSync.native(file),file);A.equal(sha(file),state.share.installer.sha256);
 const parent=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(path.join(parent,'town-setup-'));
 const base=path.join(dir,'CollabTownCommunity');
 function call(args,{error,missing=false}={}){
  const env={...process.env,LOCALAPPDATA:dir};
  if(missing){
   for(const k of Object.keys(env))if(/^(path|userprofile|programw6432|home)$/i.test(k))delete env[k];
   Object.assign(env,{PATH:path.join(process.env.SystemRoot,'System32'),USERPROFILE:dir,HOME:dir,ProgramW6432:dir})
  }
  const o=spawnSync(file,args,{cwd:dir,windowsHide:true,env,encoding:'utf8',timeout:35000});
  if(o.error)throw o.error;
  A.equal(o.stderr.trim(),'');
  const r=JSON.parse(o.stdout);
  A.equal(r.error,error,args.join(' '));A.equal(o.status,error?2:0);
  A.equal(r.ok,!error);A.equal(r.dispatches,0);A.equal(r.connected,false);
  A.equal(fs.existsSync(path.join(base,'Town')),false,'Unexpected service data');
  return r
 }
 try{
  const plan=call(['plan']);
  A.equal(plan.next,'INSTALL');A.equal(plan.preview,state.preview);A.equal(plan.verifiedKit,state.kit.sha256);
  A.equal(plan.entries,state.kit.entries);A.equal(plan.installed,false);
  A.ok(plan.node&&fs.statSync(plan.node).isFile());A.ok(!fs.existsSync(base));
  A.equal(call(['plan'],{missing:true}).next,'ASK_RUNTIME');
  A.equal(call(['install'],{missing:true,error:'ASK_RUNTIME'}).node,null);
  for(const args of [['plan','--allow-runtime'],['plan','--allow-google'],['runtime'],['install','--url'],['run'],['install','--allow-runtime','--allow-runtime']])
   call(args,{error:'USAGE'});
  A.ok(!fs.existsSync(base));
  const r=call(['prepare']);
  const app=path.join(base,'Packages',state.preview+'-'+state.kit.sha256.slice(0,16),'AI协作中心');
  A.equal(r.appDir,app);A.equal(fs.realpathSync.native(app),app);A.equal(r.installed,true);A.equal(r.reused,false);
  A.equal(r.launcher,path.join(app,'打开协作小镇.exe'));A.equal(r.agentGuide,path.join(app,'TOWN_START.md'));
  const manifest=require('../AI协作中心/package.cjs').manifest;
  for(const f of manifest)A.equal(sha(path.join(app,f)),sha(path.join(root,'AI协作中心',f)),f);
  A.equal(call(['prepare']).reused,true);A.equal(call(['plan']).next,'RECONNECT');
  const script=path.join(app,'town-local.cjs'),original=fs.readFileSync(script),edited=Buffer.from(original);
  edited[0]^=1;fs.writeFileSync(script,edited);
  call(['prepare'],{error:'MODIFIED_INSTALL'});A.ok(edited.equals(fs.readFileSync(script)));
  fs.writeFileSync(script,original);
  const note=path.join(app,'personal-note.txt');fs.writeFileSync(note,'do not replace',{flag:'wx'});
  call(['prepare'],{error:'MODIFIED_INSTALL'});A.equal(fs.readFileSync(note,'utf8'),'do not replace');
  fs.unlinkSync(note);
  const dummy=path.join(dir,'new-project'),link=path.join(app,'unrelated');
  fs.mkdirSync(dummy);fs.symlinkSync(dummy,link,'junction');
  try{call(['prepare'],{error:'UNSAFE_PATH'});A.deepEqual(fs.readdirSync(dummy),[])}
  finally{if(fs.lstatSync(link).isSymbolicLink())fs.unlinkSync(link)}
  A.equal(call(['prepare']).reused,true);
  return {preview:state.preview,files:manifest.length,planReadOnly:true,missingRuntimeStopped:true,
   invalidCommandsRejected:6,reuse:true,editedBytesKept:true,additionalFilesKept:true,junctionRejected:true,dispatches:0}
 }finally{
  if(path.dirname(dir)===parent&&/^town-setup-\w{6}$/.test(path.basename(dir))&&fs.realpathSync.native(dir)===dir)
   fs.rmSync(dir,{recursive:true,maxRetries:3,retryDelay:150})
 }
}
if(require.main===module)try{console.log(JSON.stringify(check()))}catch(e){console.error(e.stack);process.exitCode=1}
