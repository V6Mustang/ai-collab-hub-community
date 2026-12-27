'use strict';
// Windows .NET Framework compiler. Writes candidates only under .checks.
// Review the hashes, tests and published manifest before promoting a candidate.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const preview=10,root=path.resolve(__dirname,'..'),app=path.join(root,'AI协作中心');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function build(args){
 assert.equal(process.platform,'win32');
 assert.ok(!args.length||(args.length===1&&args[0]==='--launcher'),'Use --launcher or no arguments');
 const launcher=!!args.length,cache=path.join(root,'.checks'),icon=path.join(cache,'town.ico');
 const csc=path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
 assert.ok(fs.statSync(csc).isFile());
 fs.mkdirSync(cache,{recursive:true});
 assert.equal(fs.realpathSync.native(cache),cache);
 if(!fs.existsSync(icon))execFileSync(process.execPath,[path.join(__dirname,'launcher-icon.cjs')],{cwd:root,windowsHide:true});
 assert.ok(fs.lstatSync(icon).isFile());
 const dest=fs.mkdtempSync(path.join(cache,'town-build-'));
 const exe=path.join(dest,launcher?'打开协作小镇.exe':'TownLink.exe');
 const sources=[path.join(__dirname,'TownNode.cs')],options=[],metadata={preview};
 if(launcher){
  sources.push(path.join(__dirname,'TownStart.cs'));
  options.push('/target:winexe','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll')
 }else{
  const kit=require('../AI协作中心/package.cjs').build(app,{checkOnly:true});
  const zip=path.join(app,kit.filename);
  assert.ok(fs.lstatSync(zip).isFile()&&fs.realpathSync.native(zip)===zip&&hash(zip)===kit.sha256,'Build the current kit first.');
  const buildMeta=path.join(dest,'BuildMeta.cs');
  fs.writeFileSync(buildMeta,'internal static class BuildMeta { internal const int Preview='+preview+', Size='+kit.size+', Entries='+kit.count+'; internal const string Zip="'+kit.sha256+'"; }\n',{flag:'wx'});
  sources.push(buildMeta,path.join(__dirname,'TownLink.cs'));
  options.push('/target:exe','/platform:x64','/reference:System.IO.Compression.dll','/reference:System.Web.Extensions.dll','/resource:'+zip+',TownKit');
  metadata.kit=kit.sha256
 }
 execFileSync(csc,['/nologo','/warnaserror+','/codepage:65001','/optimize+','/win32icon:'+icon,'/out:'+exe,...options,...sources],
  {cwd:dest,stdio:'inherit',windowsHide:true});
 return {...metadata,path:path.relative(root,exe),bytes:fs.statSync(exe).size,sha256:hash(exe),
  ...(launcher?{pin:Buffer.from(hash(exe),'hex').toString('base64')}:{})}
}
if(require.main===module)try{console.log(JSON.stringify(build(process.argv.slice(2))))}catch(e){console.error(e.message);process.exitCode=1}
