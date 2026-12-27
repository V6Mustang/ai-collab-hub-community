'use strict';
// Standalone launch path for the fusion copy. Never calls the classic-port
// probe, looks up an installed binding, or reuses the main hub directory.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {start}=require('./hub.cjs'),native=require('./codex.cjs');
const refresh=require('./launcher.cjs').createCodexRefresh();
const requireFolder=target=>{
 if(!fs.existsSync(target)){
  // The first launcher and a connection check can arrive in the same tick.
  // EEXIST is acceptable only after revalidating the actual directory below.
  try{fs.mkdirSync(target,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
 }
 const st=fs.lstatSync(target);
 if(!st.isDirectory()||st.isSymbolicLink()||path.relative(fs.realpathSync.native(target),target)!=='')throw Error('请检查小镇数据目录是否为普通文件夹。');
 return target
};
function dataDirectory(){
 const local=process.env.LOCALAPPDATA;
 if(typeof local!=='string'||!/^[A-Za-z]:[\\/]/.test(local)||!fs.existsSync(local))throw Error('找不到本机应用数据目录。');
 return requireFolder(path.join(requireFolder(path.join(local,'CollabTownCommunity')), 'Town'))
}
function localDrivers(test=false,{manual=false}={}){
 const offline=()=>({online:false,reason:'可在成员与会话中用独立对话接力。Manual relay is available under Members & sessions.'});
 const probe=test?offline:native.status;
 const team=!test&&!manual&&require('./town-setup.cjs').present()?require('./town-agy.cjs').createTeam():null;
 const status=id=>{
  if(!team)return offline();
  const {epoch,...info}=team.adapters[id].status();
  return {...info,textOnly:true,vision:false,relay:false,fullContext:false}
 };
 return {classic:'conflict',manualHandoff:!test&&!team,sessionCodex:probe,
  ...(team?{townDelivery:true,sessionAdapters:team.adapters}:{}),
  warmup:async()=>{if(!test){void team?.refresh().catch(()=>{});await refresh()}},
  check:test?async()=>{}:async()=>{await Promise.all([refresh(),team?.refresh()])},
  agents:()=>({codex:{...probe(),vision:true,relay:true,fullContext:true,optionalTools:['hub_calculate','hub_find','hub_read_page']},
   claude:status('claude'),gemini:status('gemini')}),
  run:arg=>{
   if(!test&&arg.agent==='codex')return native.run(arg);
   if(team)return team.ordinary(arg);
   throw Error('此成员未连接。Member unavailable.')
  },
  close:()=>team?.close()}
}
async function launch({test=false,dir=test?fs.mkdtempSync(path.join(os.tmpdir(),'town-launch-')):dataDirectory(),
 drivers=localDrivers(test),publish=!test}={}){
 if(Number(process.versions.node.split('.')[0])<24)throw Error('需要 Node.js 24 或更高版本。');
 const root=requireFolder(path.join(dir,'hub'));
 if(!test){
  // Don't block the visible launcher on a background network inventory.
  if(drivers.warmup)await drivers.warmup();
  else await drivers.check()
 }
 const server=await start({port:0,root,drivers,townCopy:true});
 const {origin}=server;
 let remove;
 const stop=server.close;
 server.close=()=>{remove?.();stop();drivers.close?.()};
 let task='';
 try{
   if(require('./town-link.cjs').origin(Number(new URL(origin).port))!==origin)throw Error('小镇地址冲突。');
   if(publish){
    const auth=await fetch(origin+'/api/p/home/agent',{headers:{Origin:origin,'X-AI-Hub-Panel':'2'},redirect:'error'});
    if(!auth.ok)throw Error('不能核对小镇实例。');
    remove=require('./town-link.cjs').publish(dir,origin,(await auth.json()).key)
   }
   const summary=await fetch(origin+'/api/p/home/sessions',{headers:{Origin:origin,'X-AI-Hub-Panel':'2'},redirect:'error'});
   if(!summary.ok)throw Error('无法核对副本记录。');
   const runs=(await summary.json()).runs;
   const recent=runs.find(r=>r.members?.length>1&&r.status==='done');
   if(recent&&/^r-[0-9a-f]{16}$/.test(recent.id))task=recent.id;
   if(test&&(runs.length||new URL(origin).port==='48733'))throw Error('独立启动检测失败。')
 }catch(e){server.close();throw e}
 return {server,dir,url:origin+'/?lang=zh#'+(task||'new')}
}
async function main(){
 const args=process.argv.slice(2),test=args.length===1&&args[0]==='--verify';
 if(args.length&&!test)throw Error('仅支持 --verify。');
 const {server,dir,url}=await launch({test,publish:true});
 if(test){
   const link=require('./town-link.cjs');
   try{
     const client=await link.connect(dir);
     if(client?.address!==server.origin||(await client.api('/sessions')).runs.length)throw Error('独立连接检测失败。')
   }finally{server.close()}
   if(link.read(dir))throw Error('临时连接未结束。');
   if(path.dirname(dir)===os.tmpdir()&&/^town-launch-\w{6}$/.test(path.basename(dir))&&fs.realpathSync.native(dir)===dir)
     fs.rmSync(dir,{recursive:true,maxRetries:3,retryDelay:100});
   console.log('TOWN_OK');return
 }
 console.log('TOWN_READY '+url);
 let ended=false;
 const stop=async()=>{
   if(ended)return;
   const r=await fetch(server.origin+'/health',{redirect:'error'});
   if(!r.ok||(await r.json()).active){console.log('TOWN_BUSY');return}
   ended=true;server.close();process.stdin.pause();console.log('TOWN_CLOSED')
 };
 const check=()=>{void stop().catch(()=>console.log('TOWN_BUSY'))};
 process.stdin.setEncoding('utf8');process.stdin.on('data',s=>{if(s.trim()==='close')check()});
 process.stdin.on('end',()=>{if(!ended)server.close()});
 for(const name of ['SIGINT','SIGTERM'])process.on(name,check)
}
module.exports={launch,localDrivers,dataDirectory};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
