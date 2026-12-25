'use strict';
// stdio only. Never relay a client-provided command, path, environment or URL.
const {once}=require('node:events');
const {available,argv}=require('./schema.cjs');
const extra=require('./mcp-sessions.cjs');
const locale=require('./cli-en.cjs');
const legacy=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const modern='2026-07-28',prefix='io.modelcontextprotocol/';
const info={capabilities:{tools:{}},serverInfo:{name:'ai-collab-hub',version:'2.8.4'}};
const INPUT=98304,SESSION_INPUT=180000,OUTPUT=262144,CONCURRENT=8;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validId=x=>Number.isSafeInteger(x)||typeof x==='string'&&x.length<=256&&x.isWellFormed();
const identity=x=>object(x)&&typeof x.name==='string'&&typeof x.version==='string';
const error=(id,code,message,data)=>({jsonrpc:'2.0',id,error:{code,message,...(data?{data}:{})}});
const invalid=id=>error(id,-32602,'Invalid params');
const fail=(code,message,details={})=>({isError:true,content:[{type:'text',text:JSON.stringify({code,message,...details})}]});
const invoke=(args,options)=>require('./agent-cli.cjs').run(args,options);

async function execute(args,requestId,run,signal){
 const details=requestId?{requestId}:{};
 try{
  const output=await run(args,{signal});
  if(!object(output))throw Error('No receipt');
  // Use a single JSON text block for all clients, with no second copy of answers.
  const text=JSON.stringify(output);
  if(Buffer.byteLength(text)>OUTPUT){
   if(/^r-[a-f0-9]{16}$/.test(output.id)){
    const first=output.messages?.[0]?.number;
    details.next='sessions result '+output.id+' --message '+(Number.isInteger(first)&&first>=1&&first<=24?first:1);
   }
   return fail('TOO_LARGE',locale.ui('回执过大，未节选。请查原任务或使用命令行。','Receipt too large to return in full. Check the original task or use the CLI.'),details);
  }
  return {content:[{type:'text',text}],...(output.code||output.ok===false||['error','partial','interrupted'].includes(output.status)?{isError:true}:{})};
 }catch(e){
  if(e?.public===true){
   const result=fail(e.code||'HUB_ERROR',e.message,{...details,next:e.next,dispatchKnown:e.dispatchKnown});
   if(Buffer.byteLength(result.content[0].text)<=4096)return result;
  }
  return fail('RECEIPT_UNKNOWN',locale.ui('未确认结果。请立即告知用户，先查原任务，勿重发。','Receipt unconfirmed. Notify the user immediately and check the original task. Do not resend.'),details);
 }
}
function session({dispatch=false,sessions=false,run=invoke}={}){
 const tools=available(dispatch).map(locale.describe);
 const added=sessions===true?extra.available(dispatch):[];
 tools.push(...added);
 let phase='new';
 async function handle(msg,signal){
  if(!object(msg)||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(null,-32600,'Invalid Request');
  const {id,method,params:p={}}=msg;
  if(!Object.hasOwn(msg,'id')){
   if(method==='notifications/initialized'&&phase==='initializing'&&object(p))phase='ready';
   return;
  }
  if(!validId(id))return error(null,-32600,'Invalid Request');
  if(!object(p)||p._meta!==undefined&&!object(p._meta))return invalid(id);
  const version=p._meta?.[prefix+'protocolVersion'];
  const current=version!==undefined;
  const ok=result=>({jsonrpc:'2.0',id,result:current?{resultType:'complete',...result}:result});
  if(current){
   if(typeof version!=='string'||version.length>64)return invalid(id);
   if(version!==modern)return error(id,-32022,'Unsupported protocol version',{supported:[modern,...legacy],requested:version});
   if(!identity(p._meta[prefix+'clientInfo'])||!object(p._meta[prefix+'clientCapabilities']))return invalid(id);
   if(method==='server/discover')return ok({...info,supportedVersions:[modern,...legacy]});
  }else if(method==='initialize'){
   if(phase!=='new'||typeof p.protocolVersion!=='string'||!identity(p.clientInfo)||!object(p.capabilities))return invalid(id);
   phase='initializing';
   return ok({...info,protocolVersion:legacy.includes(p.protocolVersion)?p.protocolVersion:legacy[0]});
  }
  if(method==='ping')return ok({});
  if(!current&&phase!=='ready')return error(id,-32600,'Initialize first');
  if(method==='tools/list')return p.cursor==null?ok({tools}):invalid(id);
  if(method!=='tools/call')return error(id,-32601,'Method not found');
  if(!tools.some(t=>t.name===p.name)||Object.keys(p).some(k=>!['name','arguments','_meta'].includes(k)))return invalid(id);
  const translate=added.some(t=>t.name===p.name)?extra.argv:argv;
  const args=translate(p.name,p.arguments===undefined?{}:p.arguments,dispatch);
  if(!args)return ok(fail('INVALID_INPUT',locale.ui('请核对工具参数、用户授权与请求编号。未派发。','Check the arguments, user permissions and request ID. Nothing sent.')));
  return ok(await execute(args,p.arguments?.requestId,run,signal));
 }
 return handle;
}
// Discard oversized frames completely, including fragments across data events.
// An EOF without a final newline is never treated as a dispatch instruction.
async function* frames(input,sessions=false){
 // A 24,000-unit Chinese topic can occupy 144,000 bytes when JSON escaped.
 const limit=sessions===true?SESSION_INPUT:INPUT;
 let buf=Buffer.alloc(limit),length=0,overflow=false;
 for await(const bytes of input){
  const part=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
  for(let start=0;start<part.length;){
   const nl=part.indexOf(10,start),end=nl<0?part.length:nl;
   if(length+end-start>limit)overflow=true;
   if(!overflow)length+=part.copy(buf,length,start,end);
   if(nl<0)break;
   if(overflow)yield null;
   else if(length){
    let line;
    try{line=new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,length))}
    catch{line=null}
    if(line?.trim()||line===null)yield line;
   }
   length=0;overflow=false;start=nl+1;
  }
 }
}
async function serve({input=process.stdin,output=process.stdout,...options}={}){
 const handle=session(options),active=new Map(),pending=new Set(),waiting=new Set();
 let drain=null;
 const write=res=>{
  if(res&&!output.write(JSON.stringify(res)+'\n')&&!drain)drain=once(output,'drain').finally(()=>{drain=null});
 };
 try{
  for await(const line of frames(input,options.sessions)){
   if(drain)await drain;
   let msg;
   try{if(line===null)throw Error();msg=JSON.parse(line)}
   catch{write(error(null,-32700,'Parse error'));continue}
   if(object(msg)&&msg.jsonrpc==='2.0'&&!Object.hasOwn(msg,'id')&&typeof msg.method==='string'){
    if(msg.method==='notifications/cancelled')active.get(msg.params?.requestId)?.abort();
    else await handle(msg);
    continue;
   }
   const id=validId(msg?.id)?msg.id:null;
   if(active.has(id)){write(error(null,-32600,'Duplicate request id'));continue}
   if(active.size>=CONCURRENT){write(error(id,-32603,'Busy; no action taken'));continue}
   const controller=new AbortController();
   active.set(id,controller);
   if(msg?.method==='tools/call'&&['hub_result','hub_flow','hub_sessions'].includes(msg.params?.name)&&msg.params.arguments?.wait===true)waiting.add(controller);
   const job=handle(msg,controller.signal).catch(()=>error(id,-32603,'Internal error'))
    .then(res=>{if(!controller.signal.aborted)write(res)})
    .finally(()=>{active.delete(id);pending.delete(job);waiting.delete(controller)});
   pending.add(job);
  }
  // Closing stdin ends long-lived watches. Never cancel the actual hub task.
  for(const c of waiting)c.abort();
  await Promise.all(pending);
  if(drain)await drain;
 }finally{for(const c of active.values())c.abort()}
}
module.exports={session,serve,frames};
if(require.main===module){
 const args=process.argv.slice(2);
 if(args.length!==new Set(args).size||args.some(k=>!['--allow-dispatch','--sessions'].includes(k))){
  console.error('node mcp.cjs [--sessions] [--allow-dispatch]');process.exitCode=2;
 }else{
  process.stdout.on('error',()=>process.exit(1));
  serve({dispatch:args.includes('--allow-dispatch'),sessions:args.includes('--sessions')}).catch(()=>{console.error('MCP stdio closed');process.exitCode=1});
 }
}
