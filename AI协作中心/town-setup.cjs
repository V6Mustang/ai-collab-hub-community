'use strict';
// Portable Windows x64 dependency. The release is fixed and can never be
// selected by a task, model reply, project file, or environment variable.
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const {execFile}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const {Transform}=require('node:stream');
const version='1.6.4',size=335365632;
const source='https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.4-4620199824064512/windows-x64/cli_windows_x64.exe';
const integrity='sha512-I6Y6yB6sU7VbYvQWOLaEo4yAqWGodZmecaFCeebjOFgiZKJwwfoJhxAGUig5w6+N0eIqmA8U5uZyjJD87RS7LA==';
const unavailable=reason=>{throw Object.assign(new Error(reason),{public:true})};
const supported=()=>process.platform==='win32'&&process.arch==='x64'&&+process.versions.node.split('.')[0]>=24;
const expected=path.join(__dirname,'本地工具','Antigravity','agy.exe');
function location(create=false){
 let dir=__dirname;
 for(const folder of ['本地工具','Antigravity']){
  dir=path.join(dir,folder);
  if(!fs.existsSync(dir)){
   if(!create)return null;
   fs.mkdirSync(dir,{mode:0o700});
  }
  const st=fs.lstatSync(dir);
  if(!st.isDirectory()||st.isSymbolicLink()||path.relative(dir,fs.realpathSync.native(dir)))unavailable('UNSAFE_TOOL_DIRECTORY')
 }
 return expected
}
function stamp(file){
 const st=fs.lstatSync(file,{bigint:true});
 if(!st.isFile()||st.nlink!==1n||st.size!==BigInt(size)||path.relative(file,fs.realpathSync.native(file)))unavailable('WRONG_CLI_FILE');
 return [st.dev,st.ino,st.mtimeNs,st.ctimeNs].join(':')
}
let cached;
function present(){
 const file=location();
 return !!(file&&fs.lstatSync(file,{throwIfNoEntry:false}))
}
async function verify(file=expected){
 if(file===expected&&(!supported()||!present()))unavailable('NEEDS_PORTABLE_CLI');
 const mark=stamp(file);
 if(file===expected&&cached===mark)return file;
 const h=createHash('sha512');
 for await(const b of fs.createReadStream(file))h.update(b);
 if('sha512-'+h.digest('base64')!==integrity||mark!==stamp(file))unavailable('CLI_CHECKSUM_MISMATCH');
 if(file===expected)cached=mark;
 return file
}
async function signature(file){
 const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const env={TOWN_CHECK_PATH:file,PSModulePath:path.join(path.dirname(ps),'Modules')};
 for(const key of ['SystemRoot','WINDIR','USERPROFILE','TEMP','TMP','APPDATA','LOCALAPPDATA','PROGRAMDATA','COMSPEC'])if(process.env[key])env[key]=process.env[key];
 const script="$ErrorActionPreference='Stop'\n$s=Get-AuthenticodeSignature -LiteralPath $env:TOWN_CHECK_PATH\nif ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch '(?:^|,\\s*)O=Google LLC(?:$|,)'){ exit 7 }";
 await new Promise((resolve,reject)=>execFile(ps,['-NoProfile','-NonInteractive','-Command',script],
  {windowsHide:true,env,timeout:60000},e=>e?reject(e):resolve()))
  .catch(e=>unavailable(e.code===7?'CLI_PUBLISHER_NOT_VERIFIED':'WINDOWS_SIGNATURE_CHECK_FAILED'))
}
async function install(){
 if(!supported())unavailable('NEEDS_WINDOWS_X64_NODE24');
 if(present()){await verify();await signature(expected);return false}
 const dest=location(true);
 const tmp=path.join(path.dirname(dest),'verify-'+randomBytes(8).toString('hex')+'.exe');
 const res=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(420000)});
 if(!res.ok||Number(res.headers.get('content-length'))!==size||!res.body)unavailable('CLI_DOWNLOAD_FAILED');
 const fh=await fs.promises.open(tmp,'wx',0o600);
 try{
  let length=0;
  const limit=new Transform({transform(b,_,cb){length+=b.length;cb(length>size?Error('Unexpected size'):null,b)}});
  await pipeline(res.body,limit,fh.createWriteStream());
  await verify(tmp);await signature(tmp);
  if(location()!==dest)unavailable('TOOL_DIRECTORY_CHANGED');
  // Exclusive copy instead of replacing an unknown or running executable.
  fs.copyFileSync(tmp,dest,fs.constants.COPYFILE_EXCL);
 }finally{
  await fh.close().catch(()=>{});
  if(location()===dest&&fs.lstatSync(tmp,{throwIfNoEntry:false})?.isFile())fs.unlinkSync(tmp)
 }
 await verify();return true
}
async function main(args){
 if(args.length!==1||!['--check','--install-approved'].includes(args[0]))unavailable('Usage: node town-setup.cjs --check | --install-approved');
 if(!supported())unavailable('NEEDS_WINDOWS_X64_NODE24');
 const installed=args[0]==='--install-approved'&&await install();
 if(!present()){
  console.log(JSON.stringify({ready:false,action:'ASK_BEFORE_INSTALLING',version,size,source,integrity,permissions:'user folder only',remove:'本地工具/Antigravity'}));return
 }
 await verify();
 if(args[0]==='--check')await signature(expected);
 console.log(JSON.stringify({ready:true,installedNow:installed,version,publisher:'Google LLC',size,integrity}))
}
module.exports={present,verify,version,size,source,integrity};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.public?e.message:'CHECK_OR_DOWNLOAD_FAILED');process.exitCode=1});
