'use strict';
// Harness entry point. A random stable request key is supplied once per user
// action. The actual brief arrives on stdin. There is no port or URL option.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {setTimeout:wait}=require('node:timers/promises');
const {connect,digest,issue}=require('./town-link.cjs'),{filename}=require('./town-delivery.cjs');
const team=['codex','claude','gemini'];
const ok=(v,msg)=>{if(!v)throw issue(msg)};
const unavailable='暂时无法连接本副本。请在本目录打开小镇并核对版本。No matching town. Check this copy.';
const unknown='回执有待核对。请使用同一请求编号查询，切勿再次派单。Check the same request key before retrying.';
const ids=id=>typeof id==='string'&&/^r-[0-9a-f]{16}$/.test(id);
function nonce(key){
 ok(typeof key==='string'&&/^[a-zA-Z0-9_-]{12,80}$/.test(key),'Use one new random request key per user action, 12–80 letters, digits, underscores or hyphens.');
 const h=digest('town/one/v1/'+key);
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-')
}
function proposal(input,key){
 ok(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>['goal','file','language'].includes(k))&&
    typeof input.goal==='string'&&input.goal.trim()&&input.goal.length<=24000&&input.goal.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(input.goal)&&
    [undefined,'zh','en'].includes(input.language),'请提供一段清楚的任务文字。Provide a plain text goal.');
 const en=input.language==='en'||!input.language&&require('./sessions-steps.cjs').englishBrief(input.goal);
 return {action:'start',nonce:nonce(key),mode:'auto',lead:'codex',topic:input.goal.trim(),policy:'fresh',budget:5,
  members:team.map(agent=>({agent})),townFile:filename(input.file===undefined?(en?'Final.md':'协作成稿.md'):input.file)}
}
async function attach(dir){
 for(let i=0;i<140;i++){
  const client=await connect(dir);
  if(client)return client;
  await wait(250)
 }
 throw issue(unavailable)
}
async function open(dir){
 const previous=await connect(dir);
 if(previous)return previous;
 ok(process.platform==='win32',unavailable);
 const file=path.join(__dirname,'打开协作小镇.exe'),st=fs.lstatSync(file);
 ok(st.isFile()&&st.nlink===1&&st.size<2*1024*1024&&fs.realpathSync.native(file)===file&&
  Buffer.from(digest(fs.readFileSync(file)),'hex').toString('base64')==='VOlezSQd340XkzwtwRJrvf+lyKAcQKeKxcNPzp6O/Qk=',unavailable);
 const child=spawn(file,['--assistant'],{cwd:__dirname,stdio:'ignore',shell:false,windowsHide:true,detached:true});
 let ended=false;
 child.once('error',()=>{ended=true});child.once('exit',()=>{ended=true});child.unref();
 for(let i=0;i<120;i++){
  await wait(250);
  const client=await connect(dir);
  if(client)return client;
  if(ended&&i>=12)break
 }
 throw issue(unavailable)
}
// A connection check never submits work, reads an old run, or prints CLI output.
async function loginStatus(){
 await require('./launcher.cjs').createCodexRefresh()();
 if(!require('./codex.cjs').status().online)return 'missing';
 return new Promise(resolve=>{
  const cli=spawn(process.env.AI_HUB_CODEX_BIN,['login','status'],{
   cwd:__dirname,stdio:'ignore',shell:false,windowsHide:true,timeout:12000
  });
  cli.once('error',()=>resolve('unknown'));
  cli.once('exit',code=>resolve(code===0?'signedIn':code===1?'signInRequired':'unknown'))
 })
}
async function connection(client,{login=loginStatus,google=require('./town-setup.cjs').present(),timeout=12000}={}){
 const status=await login().catch(()=>'unknown'),until=Date.now()+timeout;
 for(;;){
  const s=await client.api('/town-connection');
  const seats=team.map(a=>s.adapters?.find(m=>m.agent===a));
  const direct=seats.map(a=>!!a?.online&&!a.manual);
  const auto=!!s.canSaveFinal&&seats.every(a=>a&&!a.manual);
  if(google&&auto&&(!direct[1]||!direct[2])&&Date.now()<until){await wait(500);continue}
  const codexReady=status==='signedIn'&&direct[0];
  const teamReady=codexReady&&auto&&direct.every(Boolean);
  return {connected:true,url:client.address+'/?lang=zh#new',englishUrl:client.address+'/?lang=en#new',
   codex:status,codexReady,googleTool:!!google,claudeReady:direct[1],geminiReady:direct[2],teamReady,
   busy:!!s.busy,dispatches:0,mode:teamReady?'team':codexReady?'codex':'viewer',
   next:!codexReady?status==='missing'?'FIND_CODEX':status==='signedIn'?'CHECK_PROJECT':'CHECK_CODEX_LOGIN':
    teamReady?'READY':!google?'OPTIONAL_GOOGLE_TOOL':!s.canSaveFinal?'REOPEN_TOWN':!auto?'CHECK_PROJECT':'CHECK_GOOGLE_ACCESS'}
 }
}
async function ready(client,ms=100000){
 const until=Date.now()+ms;
 for(;;){
  const s=await client.api('/sessions');
  const seats=team.map(name=>s.adapters?.find(a=>a.agent===name));
  ok(s.canSaveFinal&&seats.every(a=>a&&!a.manual),'需要三个自动连接。请先核对本地工具和项目成员。Three direct connections required.');
  const missing=team.filter((a,i)=>!seats[i].online);
  if(!missing.length)return {ready:true,busy:s.busy,models:seats.map(a=>a.model)};
  ok(Date.now()<until,'暂时无法连接 '+missing.join(', ')+'。请检查账号和模型权限，未发送。Check sign-in and model access. Nothing sent.');
  await wait(1000)
 }
}
function progress(r,client,language){
 ok(ids(r.id)&&r.lead==='codex'&&r.townFile&&r.members.map(m=>m.agent).join(',')===team.join(','),unknown);
 const en=language==='en'||!language&&require('./sessions-steps.cjs').englishBrief(r.topic);
 return {id:r.id,url:client.address+'/?project=home&lang='+(en?'en':'zh')+'#'+r.id,
  status:r.saveError?'text_only':r.status,stage:r.stage,calls:r.calls,confirmed:r.confirmed,received:r.received,planned:r.planned,uncertain:r.uncertain}
}
async function receipt(r,client,language){
 const p=progress(r,client,language);
 if(r.status!=='done')return {...p,...(r.error?{error:r.error}:{})};
 const m=r.messages.at(-1),f=m?.outputs?.[0];
 ok(r.received===r.planned&&m?.stage==='merge'&&m.member===r.members[0].label&&m.status==='done'&&m.answer,unknown);
 const models=Object.fromEntries(r.members.map(m=>[m.agent,r.messages.find(v=>v.member===m.label&&v.stage==='draft')?.model]));
 if(r.saveError)return {...p,status:'text_only',answer:m.answer,models,
  warning:'成稿已保留，文件未保存。请在小镇工作桌补存，不要重发。Text retained. Save at the desk without another dispatch.'};
 ok(m.outputs.length===1&&f.kind==='text'&&f.name===r.townFile&&/^f-[0-9a-f]{16}$/.test(f.id),unknown);
 const content=await client.api('/files/'+f.id);
 ok(content.length===f.size&&digest(content)===f.sha256&&content.equals(Buffer.from(m.answer)),unknown);
 return {...p,models,file:{name:f.name,bytes:f.size,sha256:f.sha256,url:client.address+'/api/p/home/files/'+f.id},answer:m.answer}
}
async function execute({client,action,key,input,onProgress=()=>{},timeout=15*60*1000,interval=1500}){
 if(action==='connect')return connection(client);
 if(action==='check')return ready(client);
 const req=nonce(key),ref='/sessions/request/'+req;
 const body=action==='run'||action==='start'?proposal(input,key):null;
 ok(body||action==='status'||action==='result','Use check, start, run, status or result.');
 let r=await client.api(ref);
 if(body){
  if(r.found===false){
   const availability=await ready(client);
   ok(!availability.busy,'当前项目有任务进行中，未创建新任务。Project busy. Nothing sent.')
  }
  // Even an existing key must match the exact approved payload. The server
  // checks its durable signature before any connection or credit checks.
  try{r=await client.api('/sessions',body)}
  catch(e){
   if(e.public)throw e;
   // An interrupted POST must never trigger a second dispatch.
   r=await client.api(ref).catch(()=>null);
   ok(r&&r.found!==false&&r.topic===body.topic&&r.townFile===body.townFile,unknown)
  }
 }
 if(r.found===false)return {found:false};
 const language=input?.language;
 if(action==='status'||action==='start')return progress(r,client,language);
 if(action==='run'){
  const until=Date.now()+timeout,id=r.id;
  let last='';
  while(r.status==='running'){
   const p=progress(r,client,language),token=JSON.stringify(p);
   if(last!==token){onProgress(p);last=token}
   if(Date.now()>=until)return {...p,notice:unknown};
   await wait(interval);
   r=await client.api('/sessions/'+id);ok(r.id===id,unknown)
  }
 }
 return receipt(r,client,language)
}
async function readInput(){
 const buffers=[];let bytes=0;
 for await(const b of process.stdin){
  bytes+=b.length;ok(bytes<150000,'Input is too large.');buffers.push(b)
 }
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(buffers)))}
 catch{throw issue('请用 UTF-8 提交任务。Send a UTF-8 JSON brief on stdin.')}
}
async function main(args){
 const [command,key]=args,action=command==='attach'?'connect':command,send=['run','start'].includes(action);
 ok((args.length===1&&['connect','check'].includes(action))||(args.length===2&&(send||['status','result'].includes(action))),
    'Usage: node town-go.cjs connect | attach | check | (run|start|status|result) REQUEST_KEY');
 if(key!==undefined)nonce(key);
 const input=send?await readInput():undefined;
 if(send)proposal(input,key);
 const {dataDirectory}=require('./town-local.cjs');
 if(send||action==='check'||action==='connect'&&require('./town-setup.cjs').present())await require('./town-setup.cjs').verify();
 const client=await (command==='attach'?attach:open)(dataDirectory());
 const result=await execute({client,action,key,input,onProgress:p=>console.log(JSON.stringify(p))});
 console.log(JSON.stringify(result));
 if(['stopped','paused','error','text_only'].includes(result.status)||result.found===false)process.exitCode=2
}
module.exports={proposal,execute,nonce,ready,connection};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(JSON.stringify({error:e.public?e.message:unknown}));process.exitCode=1});
