'use strict';
// Stress the same dataDirectory entry used by the window and its first
// connection check. Each worker has a private environment and shares no login.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),A=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const rounds=64;
function worker(){
 const {dataDirectory}=require('../AI协作中心/town-local.cjs');
 const sync=new Int32Array(workerData.barrier);let passed=0;
 for(let i=0;i<rounds;i++){
  const local=path.join(workerData.dir,String(i));process.env.LOCALAPPDATA=local;
  if(Atomics.add(sync,i,1)===0)A.notEqual(Atomics.wait(sync,i,1,5000),'timed-out');
  else Atomics.notify(sync,i);
  A.equal(dataDirectory(),path.join(local,'CollabTownCommunity','Town'));passed++;
 }
 parentPort.postMessage(passed)
}
async function main(){
 const base=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(path.join(base,'town-parallel-'));
 const barrier=new SharedArrayBuffer(rounds*4),workers=[];
 try{
  for(let i=0;i<rounds;i++)fs.mkdirSync(path.join(dir,String(i),'CollabTownCommunity'),{recursive:true});
  const results=await Promise.all([1,2].map(()=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:{barrier,dir}});workers.push(w);
   w.once('message',resolve);w.once('error',reject);
   w.once('exit',code=>{if(code)reject(Error('worker exited '+code))})
  })));
  A.deepEqual(results,[rounds,rounds]);
  console.log(JSON.stringify({rounds,workers:results.length,checks:results.reduce((a,b)=>a+b),errors:0,dispatches:0}))
 }finally{
  await Promise.all(workers.map(w=>w.terminate()));
  if(path.dirname(dir)===base&&/^town-parallel-\w{6}$/.test(path.basename(dir))&&fs.realpathSync.native(dir)===dir)
   fs.rmSync(dir,{recursive:true,maxRetries:3,retryDelay:100})
 }
}
if(!isMainThread)worker();
else if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
