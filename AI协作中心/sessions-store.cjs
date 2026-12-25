'use strict';
// A single hub owns each project. One atomic snapshot holds the task and its
// seats, so a receipt can't be committed separately from its session binding.
const fs=require('node:fs'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
const limit=32*1024*1024;
const invalid='多会话记录或目录异常，已保留原文件。请核对本机项目目录。';
const check=x=>{if(!x)throw Object.assign(Error(invalid),{public:true})};
const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false,bigint:true});
const stamp=s=>s&&[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.nlink].join('/');
const same=(a,b)=>a&&b&&a.dev===b.dev&&a.ino===b.ino;
const digest=s=>createHash('sha256').update(s).digest('hex');
const runId=/^r-[0-9a-f]{16}$/;
const exact=(x,names)=>x&&Object.getPrototypeOf(x)===Object.prototype&&
 Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k));
const seatIds=r=>new Set(r.members.flatMap(m=>[m.session,...(m.previousSessions||[])]));
function folder(d,init){
 const s=stat(d);
 check(same(s,init)&&s.isDirectory()&&!s.isSymbolicLink()&&path.relative(fs.realpathSync.native(d),d)==='');
 return s
}
function read(f){
 const s=stat(f);
 if(!s)return null;
 check(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.size>0n&&s.size<=BigInt(limit));
 const fd=fs.openSync(f,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{
  check(stamp(fs.fstatSync(fd,{bigint:true}))===stamp(s));
  const bytes=fs.readFileSync(fd);
  check(bytes.length===Number(s.size)&&stamp(stat(f))===stamp(s));
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
 }finally{fs.closeSync(fd)}
}
function parse(raw){
 const value=JSON.parse(raw);
 check(JSON.stringify(value)===raw);
 return value
}
function open(dir,project){
 check(typeof dir==='string'&&path.isAbsolute(dir)&&!/^[/\\]{2}/.test(dir));
 const base=folder(dir,stat(dir)),legacy=path.join(dir,'sessions.json'),heap=path.join(dir,'sessions-v2');
 const legacyStamp=stamp(stat(legacy)),old=read(legacy);
 const data=old===null?{v:1,project,runs:[],seats:[]}:parse(old);
 check(exact(data,['v','project','runs','seats'])&&data.v===1&&data.project===project&&
  Array.isArray(data.runs)&&Array.isArray(data.seats)&&legacyStamp===stamp(stat(legacy)));
 const order=new Map(data.runs.map((r,i)=>[r.id,i])),seats=new Map(data.seats.map(s=>[s.id,s]));
 check(order.size===data.runs.length&&seats.size===data.seats.length);
 const hashes=new Map(),records=[];
 let generation=0,initial=stat(heap);
 if(initial){
  folder(heap,initial);
  for(const name of fs.readdirSync(heap)){
   // A process can die between fsync and rename. Never adopt its temp file.
   if(/^r-[0-9a-f]{16}\.json\.[a-f0-9-]{36}\.tmp$/.test(name))continue;
   check(/^r-[a-f0-9]{16}\.json$/.test(name));
   const raw=read(path.join(heap,name)),row=parse(raw);
   check(exact(row,['v','project','generation','order','run','seats'])&&row.v===2&&row.project===project&&
    Number.isSafeInteger(row.generation)&&row.generation>0&&Number.isSafeInteger(row.order)&&row.order>=0&&
    row.run.id+'.json'===name&&Array.isArray(row.seats));
   records.push(row);hashes.set(row.run.id,digest(raw))
  }
  // Session ownership can advance across tasks; the newest checkpoint wins.
  for(const row of records.sort((a,b)=>a.generation-b.generation)){
   check(row.generation>generation);generation=row.generation;
   const wanted=seatIds(row.run);
   for(const s of row.seats){
    const prev=seats.get(s.id);
    check(wanted.delete(s.id)&&(!prev||s.agent===prev.agent&&s.lane===prev.lane&&s.epoch===prev.epoch));
    seats.set(s.id,s)
   }
   check(!wanted.size)
  }
  for(const {run,order:i} of records.sort((a,b)=>a.order-b.order)){
   check(order.has(run.id)?order.get(run.id)===i&&data.runs[i].nonce===run.nonce:i===data.runs.length);
   order.set(run.id,i);data.runs[i]=run
  }
  data.seats=[...seats.values()]
 }
 function verify(){
  folder(dir,base);
  check(legacyStamp===stamp(stat(legacy)));
  folder(heap,initial)
 }
 function save(run,seatMap){
  check(runId.test(run.id));
  folder(dir,base);
  if(!initial){
   check(!stat(heap));fs.mkdirSync(heap,{mode:0o700});initial=stat(heap)
  }
  verify();
  const file=path.join(heap,run.id+'.json'),temp=file+'.'+randomUUID()+'.tmp';
  const n=order.get(run.id)??order.size,owned=[...seatIds(run)].map(i=>seatMap.get(i));
  check(owned.every(Boolean));
  const next=JSON.stringify({v:2,project,generation:generation+1,order:n,run,seats:owned});
  const reserve=run.messages.filter(m=>['waiting','sent'].includes(m.status)).length*500000;
  check(Buffer.byteLength(next)+reserve<=limit);
  function unchanged(){
   verify();
   const previous=read(file);
   check(previous===null?!hashes.has(run.id):digest(previous)===hashes.get(run.id))
  }
  unchanged();
  fs.writeFileSync(temp,next,{flag:'wx',mode:0o600,flush:true});
  const own=stat(temp);
  try{
   // Windows readers can hold a short sharing lock. Retry only this local
   // rename, revalidating both files each time, never the model operation.
   const backoff=[4,12,30,60,100];
   for(let i=0;;i++){
    unchanged();check(read(temp)===next&&same(own,stat(temp)));
    try{fs.renameSync(temp,file);break}catch(e){
     if(i>=backoff.length||!['EPERM','EBUSY','EACCES'].includes(e.code))throw e;
     Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,backoff[i])
    }
   }
   generation++;order.set(run.id,n);hashes.set(run.id,digest(next))
  }catch(e){
   try{verify();if(same(own,stat(temp)))fs.unlinkSync(temp)}catch{}
   throw e
  }
 }
 return {loaded:data,save}
}
function sessionStore(dir,project){
 try{return open(dir,project)}catch{check(false)}
}
module.exports={sessionStore};
