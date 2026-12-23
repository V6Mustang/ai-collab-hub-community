'use strict';
// Windows entry point. No installation, PowerShell script or execution-policy change.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawn,execFile}=require('node:child_process');
const execFileAsync=require('node:util').promisify(execFile);
const {createHash}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const url='http://127.0.0.1:48733/';
const rootHash=createHash('sha256').update(path.resolve(__dirname).toLowerCase()).digest('hex');
const hub=path.join(__dirname,'hub.cjs'),reports=path.join(__dirname,'data');
const windows=process.env.SystemRoot||process.env.windir;

function health(){
 return new Promise((resolve,reject)=>{
  // Direct loopback only. A foreign server or a redirect is never treated as offline.
  const req=http.get(url+'health',{agent:false,signal:AbortSignal.timeout(1800)},res=>{
   const invalid=()=>{reject(Error('本机 48733 端口响应异常，已取消操作。'));res.destroy()};
   res.on('error',invalid);
   if(res.statusCode!==200||Number(res.headers['content-length'])>8192)return invalid();
   const chunks=[];let size=0;
   res.on('data',buf=>{size+=buf.length;if(size>8192)return invalid();chunks.push(buf)});
   res.on('end',()=>{
    let info;
    try{info=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return invalid()}
    if(info?.app!=='ai-studio-v21'||info.rootHash!==rootHash||
       typeof info.active!=='boolean'||!Number.isSafeInteger(info.pid)||info.pid<=0||info.pid>0xffffffff){
     reject(Error('本机 48733 端口由其他服务或目录使用，已取消操作。'));return;
    }
    resolve(info);
   });
  });
  req.on('error',err=>{
   if(err.code==='ECONNREFUSED')return resolve(null);
   reject(Error('本机协作中心 V2未正常响应，请稍后重试。'));
  });
 });
}

function isCodex(file){
 if(!file||!path.isAbsolute(file)||!(/^[A-Z]:[\\/]/i.test(file))||
    path.basename(file).toLowerCase()!=='codex.exe')return false;
 try{return fs.statSync(file).isFile()}catch{return false}
}
async function findCodex(){
 if(isCodex(process.env.AI_HUB_CODEX_BIN))return process.env.AI_HUB_CODEX_BIN;
 const powershell=path.join(windows,'System32','WindowsPowerShell','v1.0','powershell.exe');
 // Fixed discovery command only. No shell interpolation of caller-provided data.
 const query=[
  '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
  'foreach ($pkg in (Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue | Sort-Object Version -Descending)) {',
  ' if ($pkg.InstallLocation) {',
  "  $file = Join-Path $pkg.InstallLocation 'app\\resources\\codex.exe'",
  '  if (Test-Path -LiteralPath $file -PathType Leaf) { Write-Output $file; exit 0 }',
  ' }',
  '}',
  'Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source'
 ].join('\n');
 try{
  const {stdout}=await execFileAsync(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',query],
   {encoding:'utf8',windowsHide:true,timeout:10000,maxBuffer:65536});
  const file=stdout.trim();
  if(isCodex(file))return file;
 }catch{}
 throw Error('没有找到 codex.exe，请检查本机 Codex 安装。');
}

// Store updates can replace a versioned installation while the hub stays open.
// Refresh the service's own environment only. Never hold up task polling.
function createCodexRefresh({env=process.env,find=findCodex,valid=isCodex,now=Date.now}={}){
 let pending=false,retryAt=0;
 return async function refresh(){
  if(pending||now()<retryAt||valid(env.AI_HUB_CODEX_BIN))return;
  pending=true;
  try{
   const file=await find();
   if(!valid(file))throw Error('Codex unavailable');
   if(!valid(env.AI_HUB_CODEX_BIN))env.AI_HUB_CODEX_BIN=file;
   retryAt=0;
  }catch{retryAt=now()+60000}
  finally{pending=false}
 };
}
module.exports={createCodexRefresh};

function launch(file,args,opts){
 return new Promise((resolve,reject)=>{
  const child=spawn(file,args,{windowsHide:true,stdio:'ignore',shell:false,...opts});
  child.once('error',reject);
  child.once('spawn',()=>{child.unref();resolve(child)});
 });
}
async function start(){
 if(!fs.statSync(hub).isFile())throw Error('没有找到 hub.cjs。');
 const env={...process.env};
 try{env.AI_HUB_CODEX_BIN=await findCodex()}catch{delete env.AI_HUB_CODEX_BIN}
 const child=await launch(process.execPath,[hub],{cwd:__dirname,detached:true,env});
 const deadline=Date.now()+18000;
 do{
  await sleep(250);
  const info=await health();
  if(info)return info;
  if(child.exitCode!==null||child.signalCode)throw Error('协作中心 V2启动后已退出，请检查安装与端口。');
 }while(Date.now()<deadline);
 throw Error('等待协作中心 V2启动超时，可稍后再次查看状态。');
}

async function stop(info){
 if(info.active)throw Error('仍有进行中或暂停的讨论，请先在网页内结束讨论。');
 const check=await health();
 if(!check)return;
 if(check.pid!==info.pid||check.active)throw Error('协作中心 V2状态已变化，请重新检查任务。');
 const st=fs.lstatSync(reports);
 if(!st.isDirectory()||st.isSymbolicLink()||fs.realpathSync.native(reports).toLowerCase()!==reports.toLowerCase())
  throw Error('报告目录异常，已取消停止。');
 // The hub alone consumes this empty marker and rechecks that it is idle.
 fs.writeFileSync(path.join(reports,'hub-stop-'+info.pid),'',{flag:'wx'});
 const deadline=Date.now()+12000;
 do{
  await sleep(350);
  const current=await health();
  if(!current)return;
  if(current.pid!==info.pid||current.active)break;
 }while(Date.now()<deadline);
 throw Error('已请求后台自行退出，但未能确认关闭。没有强制结束任何进程。');
}

async function main(action){
 if(!['Open','Start','Status','Stop'].includes(action))throw Error('可用操作为 Open、Start、Status、Stop。');
 let current=await health();
 if(action==='Stop'){
  if(current)await stop(current);
  console.log('协作中心 V2后台已停止。');return;
 }
 if(!current&&action!=='Status')current=await start();
 if(action==='Open')await launch(path.join(windows,'explorer.exe'),[url],{});
 console.log(JSON.stringify(current?{online:true,url,pid:current.pid,active:current.active}:{online:false,url}));
}
if(require.main===module)main(process.argv[2]||'Open').catch(e=>{console.error(e.message);process.exitCode=1});
