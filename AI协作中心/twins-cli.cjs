'use strict';
const {createHash}=require('node:crypto');
const origin='http://127.0.0.1:48733';
const digest=s=>createHash('sha256').update(s).digest('hex');
const idOK=s=>typeof s==='string'&&/^g-[a-f0-9]{16}$/.test(s);
const questionOK=s=>typeof s==='string'&&s.trim()&&s.length<=1200&&s.isWellFormed()&&
 !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
const help=[
 'open --a "A 的问题" --b "B 的问题" --request-id 编号',
 'continue g-ID [--a "追问 A"] [--b "追问 B"] --request-id 新编号',
 'status | list | result g-ID | result --request-id 编号 | stop g-ID',
 '编号限 8–48 位英文字母和数字，单路限 1200 个 UTF-16 单元。续聊至少指定一路。',
 '提交后立即返回。回执不明只用 result 核对，勿重发。stop 不能撤回已发送的消息。'
];
function fail(code,message,next='help'){
 throw Object.assign(new Error(message),{public:true,code,next});
}
function need(ok){
 if(!ok)fail('INVALID_ARGUMENT','请检查项目、命令、会话编号、问题和请求编号。');
}
function valid(ok){
 if(!ok)fail('INVALID_RECEIPT','本机回执不完整，请核对原记录，勿重发。','list');
}
// Stable across processes, commands and restarts. The project scopes the lookup.
function requestKey(requestId){
 need(typeof requestId==='string'&&/^[a-zA-Z0-9]{8,48}$/.test(requestId));
 const bytes=Buffer.from(digest('hub-twins-v1/'+requestId).slice(0,32),'hex');
 bytes[6]=(bytes[6]&15)|0x40;
 bytes[8]=(bytes[8]&63)|0x80;
 return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.+)$/,'$1-$2-$3-$4-$5');
}
function parse([cmd,...args]){
 const options={open:['a','b','request-id'],continue:['a','b','request-id'],result:['request-id'],stop:[],list:[],status:[]};
 need(Object.hasOwn(options,cmd));
 const opt=Object.create(null);
 const id=['continue','stop'].includes(cmd)||cmd==='result'&&args[0]!=='--request-id'?args.shift():undefined;
 if(id!==undefined||['continue','stop'].includes(cmd))need(idOK(id));
 for(let i=0;i<args.length;i+=2){
  const k=args[i].slice(2),v=args[i+1];
  need(args[i].startsWith('--')&&options[cmd].includes(k)&&!Object.hasOwn(opt,k)&&typeof v==='string'&&!v.startsWith('--'));
  opt[k]=v;
 }
 const requestId=opt['request-id'];
 const nonce=requestId!==undefined?requestKey(requestId):undefined;
 const body={action:cmd};
 if(cmd==='result')need(!!id!==!!nonce);
 if(cmd==='stop')body.id=id;
 if(cmd==='open'||cmd==='continue'){
  need(nonce&&(cmd==='open'?opt.a&&opt.b:opt.a!==undefined||opt.b!==undefined));
  body.nonce=nonce;
  if(id)body.parent=id;
  // Match the server: check the unmodified UTF-16 length, then trim only the edges.
  for(const key of ['a','b'])if(Object.hasOwn(opt,key)){need(questionOK(opt[key]));body[key]=opt[key].trim()}
 }
 return {cmd,id,requestId,nonce,body};
}
function entry(row,full=false){
 valid(idOK(row?.id)&&typeof row.createdAt==='string'&&Number.isFinite(Date.parse(row.createdAt))&&
  (row.parent===undefined||idOK(row.parent)&&row.parent!==row.id)&&typeof row.canContinue==='boolean'&&
  Array.isArray(row.lanes)&&row.lanes.length>0&&row.lanes.length<=2&&(row.parent||row.lanes.length===2));
 const seen=new Set();
 const lanes=row.lanes.map(item=>{
  valid(['A','B'].includes(item?.lane)&&!seen.has(item.lane)&&questionOK(item.question)&&
   ['waiting','sent','done','error','stopped'].includes(item.status));
  seen.add(item.lane);
  const out={lane:item.lane,status:item.status};
  if(full){
   out.question=item.question;
   for(const k of ['answer','model','error','route'])if(item[k]!=null){
    valid(typeof item[k]==='string');
    out[k]=item[k];
   }
  }
  return out;
 });
 return {id:row.id,...(row.parent?{parent:row.parent}:{}),createdAt:row.createdAt,lanes,canContinue:row.canContinue};
}
function sameRequest(row,body){
 return row.parent===body.parent&&row.lanes.length===Number('a' in body)+Number('b' in body)&&
  row.lanes.every(({lane,question})=>question===body[lane.toLowerCase()]);
}
async function run(argv,{request=fetch,project=process.env.AI_HUB_PROJECT||'home'}={}){
 if(!argv.length||argv.length===1&&['help','--help'].includes(argv[0]))return {help};
 const {cmd,id,requestId,nonce,body}=parse(argv);
 need(typeof project==='string'&&/^(home|p-[a-f0-9]{16})$/.test(project));
 const base='/api/p/'+project+'/',endpoint=base+'twins';
 const lookup=nonce?'result --request-id '+requestId:id?'result '+id:'list';
 let attempted=false;
 async function api(path,token){
  const url=origin+path,headers={Origin:origin,'X-AI-Hub-Panel':'2'};
  const opts={headers,method:'GET',redirect:'error',signal:AbortSignal.timeout(6000)};
  if(token!==undefined){
   headers['X-AI-Hub-Token']=token;
   headers['Content-Type']='application/json';
   opts.method='POST';opts.body=JSON.stringify(body);
   attempted=true;
  }
  const res=await request(url,opts);
  valid(!res.redirected&&(!res.url||res.url===url));
  if(!res.ok){
   if(res.status===403)fail('FORBIDDEN','本机身份校验未通过。','status');
   if(res.status===409)fail('REQUEST_CONFLICT','请求或会话状态冲突，请核对原记录。',lookup);
   if(res.status===404)fail('NOT_FOUND','请核对项目、编号及后台版本。','list');
   if(res.status>=400&&res.status<500&&res.status!==408)fail('REJECTED','本机后台拒绝操作，请核对原记录。',lookup);
   throw Error();
  }
  return res.json();
 }
 try{
  const health=await api('/health');
  if(health?.app!=='ai-studio-v21'||health.rootHash!==digest(__dirname.toLowerCase()))
   fail('WRONG_INSTALL','端口与当前协作中心目录不符，请检查后台版本。','status');
  if(cmd==='list'||cmd==='status'||cmd==='result'&&id){
   const data=await api(endpoint);
   valid(typeof data?.online==='boolean'&&(data.model==null||typeof data.model==='string')&&Array.isArray(data.entries));
   if(cmd==='status')return {project,online:data.online,model:data.model??null,count:data.entries.length};
   if(cmd==='list')return {project,entries:data.entries.map(r=>entry(r))};
   const rows=data.entries.filter(r=>r?.id===id);
   if(!rows.length)fail('NOT_FOUND','没有对应会话，请核对项目和编号，勿重发。','list');
   valid(rows.length===1);
   return entry(rows[0],true);
  }
  const summary=row=>({...entry(row),...(nonce?{requestId}:{}),next:'result '+row.id});
  if(nonce){
   const prior=await api(endpoint+'/'+nonce);
   // Only an explicit, unambiguous miss may precede a new submission.
   if(prior?.found===false){
    valid(Object.keys(prior).length===1);
    if(cmd==='result')fail('NOT_FOUND','暂未找到回执，请核对项目和编号，勿重发。',lookup);
   }else{
    const old=entry(prior,true);
    if(cmd==='result')return {...old,requestId};
    if(!sameRequest(old,body))fail('REQUEST_CONFLICT','请求编号已用于其他问题或会话。',lookup);
    return summary(old);
   }
  }
  const auth=await api(base+'agent');
  valid(typeof auth?.key==='string'&&/^[a-f0-9]{64}$/.test(auth.key));
  const row=entry(await api(endpoint,auth.key),true);
  valid(cmd==='stop'?row.id===id:sameRequest(row,body));
  return summary(row);
 }catch(e){
  if(attempted&&(!e.public||e.code==='INVALID_RECEIPT'))
   throw Object.assign(new Error('操作回执未确认，请只读核对，勿重发。'),
    {public:true,code:'RECEIPT_UNKNOWN',next:lookup,dispatchKnown:false,requestId});
  if(!e.public)fail('UNAVAILABLE','无法读取本机后台，请检查连接。','status');
  if(requestId)e.requestId=requestId;
  throw e;
 }
}
module.exports={run,requestKey};
if(require.main===module)run(process.argv.slice(2))
 .then(data=>console.log(JSON.stringify(data)))
 .catch(e=>{
  console.log(JSON.stringify(e.public?{code:e.code,message:e.message,next:e.next,requestId:e.requestId,dispatchKnown:e.dispatchKnown}:
   {code:'FAILED',message:'操作失败，请核对本机后台。'}));
  process.exitCode=1;
 });
