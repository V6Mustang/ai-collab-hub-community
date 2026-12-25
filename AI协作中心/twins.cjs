'use strict';
// One local hub writer per project. No exchange files or model calls here.
const fs=require('node:fs'),path=require('node:path'),{randomBytes,randomUUID}=require('node:crypto');
const invalid='双会话记录或目录异常，已保留原文件。请检查本机项目目录。';
const storage='双会话记录未能安全保存。请核对原单，已暂停派发，未自动重发。';
const mismatch='双会话投递凭证不符，已拒收。请核对原会话，未重发。';
const interrupted='等待已中断。已派发的请求仍可能计费，请核对原会话，未重发。';
const limit=32*1024*1024;
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,...names)=>record(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
const matches=(s,re)=>typeof s==='string'&&re.test(s);
const pair=s=>matches(s,/^g-[0-9a-f]{16}$/);
const key=s=>matches(s,/^[0-9a-f]{32}$/);
const alias=s=>matches(s,/^[0-9a-f]{8}$/);
const handle=h=>exact(h,'key')&&key(h.key);
const valid=(s,max)=>typeof s==='string'&&s.length<=max&&s.isWellFormed()&&!/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
const text=(s,max)=>valid(s,max)&&!!s.trim();
const model=s=>text(s,160)&&!/[\r\n\t]/.test(s);
const pending=l=>l.status==='waiting'||l.status==='sent';
function check(ok,message=invalid){if(!ok)throw Object.assign(Error(message),{public:true})}
function nonce(s){
 check(matches(s,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),'请提供有效的双会话请求编号。');
 return s.toLowerCase()
}
function guarded(fn){
 try{return fn()}catch(e){if(e?.public===true)throw e;check(false,invalid)}
}
function failure(e){
 if(e?.public===true&&text(e.message,2000))return e.message.replace(/\s+/g,' ').trim().slice(0,320).toWellFormed();
 return '双会话任务失败。请核对原会话，已派发的请求可能计费，未重发。'
}
// Reconstruct the two private handles at each chain tip. A partial follow-up
// inherits its untouched side without duplicating its prompt or answer.
function index(data,project){
 check(exact(data,'version','project','entries')&&data.version===1&&data.project===project&&Array.isArray(data.entries));
 const ids=new Map(),requests=new Map(),tips=new Map(),privateValues=new Set();
 for(const e of data.entries){
  check(exact(e,'id','createdAt','epoch','nonce','lanes',...('parent' in e?['parent']:[]))&&
   pair(e.id)&&!ids.has(e.id)&&key(e.epoch)&&nonce(e.nonce)===e.nonce&&!requests.has(e.nonce)&&
   typeof e.createdAt==='string'&&Number.isFinite(Date.parse(e.createdAt))&&new Date(e.createdAt).toISOString()===e.createdAt&&
   Array.isArray(e.lanes)&&(e.lanes.length===2||e.lanes.length===1&&e.parent));
  const prior=tips.get(e.parent);
  if('parent' in e)check(pair(e.parent)&&prior&&ids.get(e.parent).epoch===e.epoch);
  const both={...prior};
  for(const [i,l]of e.lanes.entries()){
   check(record(l)&&(e.lanes.length===2?l.lane==='AB'[i]:['A','B'].includes(l.lane))&&
    text(l.question,1200)&&l.question===l.question.trim());
   const fields=['lane','question','status'];
   if('route' in l){
    check(alias(l.route)&&(!prior||prior[l.lane].route===l.route));
    fields.push('route')
   }
   if(l.status==='done'){
    check('route' in l&&text(l.answer,160000)&&model(l.model)&&handle(l.handle)&&
     (!prior||prior[l.lane].handle.key===l.handle.key));
    fields.push('answer','model','handle');
    privateValues.add(l.handle.key);both[l.lane]=l
   }else if(pending(l)){
    check(e===data.entries.at(-1)&&(l.status==='sent')===('route' in l))
   }else{
    check(['error','stopped'].includes(l.status)&&text(l.error,320));
    fields.push('error')
   }
   check(exact(l,...fields))
  }
  if(e.lanes[0].route)check(e.lanes[0].route!==e.lanes[1]?.route);
  ids.set(e.id,e);requests.set(e.nonce,e);tips.delete(e.parent);
  privateValues.add(e.epoch);privateValues.add(e.nonce);
  if(e.lanes.every(l=>l.status==='done')){
   check(both.A.route!==both.B.route&&both.A.handle.key!==both.B.handle.key);
   tips.set(e.id,both)
  }
 }
 return {ids,requests,tips,privateValues}
}
function store(dir,multi=false){
 check(typeof dir==='string'&&path.isAbsolute(dir)&&!/^[/\\]{2}/.test(dir));
 const file=path.join(dir,multi?'sessions.json':'twins.json'),initial=fs.lstatSync(dir);
 function folder(){
  const s=fs.lstatSync(dir);
  check(s.isDirectory()&&!s.isSymbolicLink()&&initial.dev===s.dev&&initial.ino===s.ino&&
   path.relative(fs.realpathSync.native(dir),dir)==='')
 }
 function read(){
  folder();
  const s=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!s)return null;
  check(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size>0&&s.size<=limit);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
   const o=fs.fstatSync(fd);
   check(o.isFile()&&o.nlink===1&&o.dev===s.dev&&o.ino===s.ino&&o.size===s.size);
   const bytes=fs.readFileSync(fd);
   check(bytes.length===s.size);
   return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
  }finally{fs.closeSync(fd)}
 }
 let raw=read();
 const loaded=raw===null?null:JSON.parse(raw);
 check(raw===null||loaded&&JSON.stringify(loaded)===raw);
 function save(data){
  const next=JSON.stringify(data),tmp=file+'.'+randomUUID()+'.tmp';
  // Leave room for each in-flight answer before making a billable call.
  const reserve=multi?data.runs.at(-1)?.messages.filter(pending).length*500000||0:data.entries.at(-1).lanes.filter(pending).length*500000;
  check(Buffer.byteLength(next)+reserve<=limit&&read()===raw,storage);
  fs.writeFileSync(tmp,next,{flag:'wx',mode:0o600,flush:true});
  try{
   check(read()===raw,storage);
   fs.renameSync(tmp,file);raw=next
  }catch(e){try{folder();fs.unlinkSync(tmp)}catch{}throw e}
 }
 return {loaded,save}
}
function createTwins(options){
 return guarded(()=>manager(options))
}
function manager({dir,project,driver,changed=()=>{}}){
 check(matches(project,/^(home|p-[a-f0-9]{16})$/)&&typeof driver?.status==='function'&&
  typeof driver.run==='function'&&typeof changed==='function');
 const file=store(dir),data=file.loaded??{version:1,project,entries:[]};
 let db=index(data,project),active=null,closed=false,fault=false,unsaved=null;
 const notify=()=>{try{changed()}catch{}};
 function interrupt(e,error){
  for(const l of e.lanes)if(pending(l))Object.assign(l,{status:'stopped',error})
 }
 function save(){
  const next=index(data,project);
  file.save(data);db=next
 }
 const latest=data.entries.at(-1);
 if(latest?.lanes.some(pending)){interrupt(latest,interrupted);save();notify()}
 function state(){
  try{
   const s=driver.status();
   if(model(s.model)&&key(s.epoch))return {online:!closed&&!fault&&s.online===true,model:s.model,epoch:s.epoch}
  }catch{}
  return {online:false,model:'未知'}
 }
 function canContinue(e,s){return !!(s.online&&!active&&e.epoch===s.epoch&&db.tips.has(e.id))}
 function visible(str,s){
  return str.replace(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}|[a-f0-9]{32}/ig,v=>
   db.privateValues.has(v.toLowerCase())||v.toLowerCase()===s.epoch?'[已隐去]':v)
 }
 function entry(e,s=state()){
  const lanes=e.lanes.map(l=>{
   const out={lane:l.lane,question:visible(l.question,s),status:l.status};
   for(const k of ['route','answer','model','error'])if(l[k]!==undefined)out[k]=visible(l[k],s);
   if(e===unsaved&&!out.error)out.error=storage;
   return out
  });
  return {id:e.id,createdAt:e.createdAt,lanes,canContinue:canContinue(e,s),...(e.parent?{parent:e.parent}:{})}
 }
 function list(){
  const s=state();
  return {online:s.online,model:visible(s.model,s),entries:data.entries.map(e=>entry(e,s)).reverse()}
 }
 function find(value){const e=db.requests.get(nonce(value));return e?entry(e):null}
 function update(e){
  try{save()}catch{
   // Keep any completed reply readable even if another writer replaced the
   // file. Never publish a new handle or offer a follow-up from volatile data.
   fault=true;unsaved=e;interrupt(e,storage);
   for(const l of e.lanes)if(l.handle)db.privateValues.add(l.handle.key);
   active?.controller.abort()
  }
  notify()
 }
 async function send(e,l,prior,signal){
  const live=()=>!signal.aborted&&pending(l);
  const verify=route=>check(alias(route)&&(!l.route||route===l.route)&&(!prior||prior.route===route)&&
   !e.lanes.some(x=>x!==l&&x.route===route),mismatch);
  try{
   if(!live())return;
   const result=await driver.run({pair:e.id,project,lane:l.lane,question:l.question,
    ...(prior?{previous:{...prior.handle}}:{}),signal,onSent:({route})=>{
     if(!live())return;
     verify(route);
     if(!l.route){Object.assign(l,{route,status:'sent'});update(e)}
    }});
   if(!live())return;
   const {route,answer,model:name,handle:h}=result;
   verify(route);
   check(handle(h)&&(!prior||prior.handle.key===h.key)&&!e.lanes.some(x=>x.handle?.key===h.key)&&
    text(answer,160000)&&model(name),mismatch);
   Object.assign(l,{status:'done',route,answer,model:name,handle:{key:h.key}})
  }catch(err){
   if(!live())return;
   Object.assign(l,{status:'error',error:failure(err)})
  }
  update(e)
 }
 function stop(e){
  if(active?.e===e&&e.lanes.some(pending)){
   interrupt(e,interrupted);active.controller.abort();update(e)
  }
  return entry(e)
 }
 function submit(b){
  const bad='双会话请求格式不正确。';
  check(record(b),bad);
  if(b.action==='stop'){
   check(exact(b,'action','id')&&pair(b.id)&&db.ids.has(b.id),bad);
   return stop(db.ids.get(b.id))
  }
  const follow=b.action==='continue';
  check((b.action==='open'||follow&&pair(b.parent))&&exact(b,'action','nonce',...(follow?['parent']:[]),
   ...['a','b'].filter(k=>Object.hasOwn(b,k))),bad);
  const request=nonce(b.nonce),lanes=[];
  for(const k of ['a','b']){
   const question=Object.hasOwn(b,k)?b[k]:'';
   check(valid(question,1200),'每路问题最多 1200 个 UTF-16 码元，请检查长度和字符。');
   if(question.trim())lanes.push({lane:k.toUpperCase(),question:question.trim(),status:'waiting'})
  }
  check(lanes.length>=(follow?1:2),follow?'请至少填写一路追问。':'请分别填写 A 和 B 的问题。');
  const existing=db.requests.get(request);
  if(existing){
   check(existing.parent===b.parent&&existing.lanes.length===lanes.length&&lanes.every((l,i)=>
    l.lane===existing.lanes[i].lane&&l.question===existing.lanes[i].question),'请求编号已用于另一组问题，未重发。');
   return entry(existing)
  }
  const s=state(),parent=follow&&db.ids.get(b.parent);
  check(!fault,storage);
  check(s.online,'双会话连接未就绪，未派发。');
  check(!active,'本项目已有双会话任务正在执行。');
  check(!follow||parent&&canContinue(parent,s),'仅能追问当前连接中两路均成功的最后一轮。');
  const previous=parent&&db.tips.get(parent.id);
  const e={id:'g-'+randomBytes(8).toString('hex'),createdAt:new Date().toISOString(),nonce:request,
   epoch:s.epoch,lanes,...(parent?{parent:parent.id}:{})};
  data.entries.push(e);
  // Durable idempotency barrier before either branch may call the driver.
  try{save()}catch{data.entries.pop();fault=true;check(false,storage)}
  const controller=new AbortController();
  active={e,controller};notify();
  Promise.allSettled(lanes.map(l=>send(e,l,previous?.[l.lane],controller.signal))).then(()=>{
   active=null;notify()
  });
  return entry(e)
 }
 return {list,find,busy:()=>!!active,submit:b=>guarded(()=>submit(b)),
  close(){closed=true;if(active)stop(active.e)}}
}
module.exports={createTwins,sessionStore:dir=>store(dir,true)};
