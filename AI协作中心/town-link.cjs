'use strict';
// Private discovery between the assistant entry point and this exact copy.
// The small marker contains no reusable API key, prompt or editor binding.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const digest=b=>createHash('sha256').update(b).digest('hex');
const home=digest(__dirname.toLowerCase());
const marker=dir=>path.join(dir,'town-service-v9.json');
const issue=message=>Object.assign(Error(message),{public:true});
const conflict=()=>{throw issue('请核对正在运行的小镇副本。No matching town instance. Nothing sent.')};
function origin(port){
 if(!Number.isInteger(port)||port<1024||port>65535||[48731,48732,48733].includes(port))conflict();
 return 'http://127.0.0.1:'+port
}
function read(dir){
 const file=marker(dir),stat=fs.lstatSync(file,{throwIfNoEntry:false});
 if(!stat)return null;
 if(!stat.isFile()||stat.nlink!==1||stat.size>512||path.relative(file,fs.realpathSync.native(file)))conflict();
 let r;
 try{r=JSON.parse(fs.readFileSync(file,'utf8'))}catch{conflict()}
 if(!r||Object.keys(r).sort().join(',')!=='copy,pid,port,proof,version'||r.version!==9||!Number.isSafeInteger(r.pid)||r.pid<1||
    ![r.copy,r.proof].every(s=>typeof s==='string'&&/^[\da-f]{64}$/.test(s)))conflict();
 origin(r.port);
 try{process.kill(r.pid,0)}catch(e){if(e.code==='ESRCH')return {stale:true};conflict()}
 if(r.copy!==home)conflict();
 return r
}
function publish(dir,address,key){
 const port=Number(new URL(address).port);
 if(origin(port)!==address||!/^[0-9a-f]{64}$/.test(key))conflict();
 const previous=read(dir),file=marker(dir);
 if(previous&&!previous.stale)conflict();
 if(previous?.stale)fs.unlinkSync(file);
 const content=JSON.stringify({version:9,copy:home,pid:process.pid,port,proof:digest(key)});
 fs.writeFileSync(file,content,{flag:'wx',mode:0o600});
 return ()=>{try{if(read(dir)?.pid===process.pid&&fs.readFileSync(file,'utf8')===content)fs.unlinkSync(file)}catch{}}
}
async function connect(dir){
 const r=read(dir);
 if(!r||r.stale)return null;
 const address=origin(r.port),base=address+'/api/p/home',headers={Origin:address,'X-AI-Hub-Panel':'2'};
 async function fetchLocal(url,options={}){
  return fetch(url,{headers,signal:AbortSignal.timeout(12000),redirect:'error',...options})
 }
 const health=await fetchLocal(address+'/health'),v=health.ok&&await health.json();
 if(!v||v.pid!==r.pid||v.rootHash!==home||v.app!=='ai-studio-v21')conflict();
 const auth=await fetchLocal(base+'/agent'),a=auth.ok&&await auth.json();
 if(typeof a.key!=='string'||digest(a.key)!==r.proof)conflict();
 const authHeaders={...headers,'X-AI-Hub-Token':a.key};
 async function api(endpoint,data){
  if(!/^\/(?:town-connection|sessions(?:\/(r-[a-f0-9]{16}|request\/[0-9a-f-]{36}))?|files\/f-[0-9a-f]{16})$/.test(endpoint)||
   data!==undefined&&endpoint!=='/sessions')conflict();
  const res=await fetchLocal(base+endpoint,data===undefined?{headers:authHeaders}:
   {method:'POST',headers:{...authHeaders,'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!res.ok){
   const msg=await res.json().catch(()=>null);
   throw issue(typeof msg?.error==='string'?msg.error:'请核对原任务。Check the original task.')
  }
  if(endpoint.startsWith('/files/'))return Buffer.from(await res.arrayBuffer());
  return res.json()
 }
 return {address,api}
}
module.exports={connect,publish,origin,read,issue,digest};
