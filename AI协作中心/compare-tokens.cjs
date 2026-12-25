const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),{Readable}=require('node:stream');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const counts=new Map(),pieces=new Map();
const vocab=fs.readFileSync(0,'utf8').trim();
if(hash(vocab+'\n')!=='446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d')throw Error('check vocabulary SHA256');
for(const line of vocab.split('\n')){
 let [encoded,id]=line.trim().split(" ");
 pieces.set(Buffer.from(encoded,'base64').toString('latin1'),Number(id));
}
if(pieces.size!==199998)throw Error('vocabulary mismatch '+pieces.size);
const re=/[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]*[\p{Ll}\p{Lm}\p{Lo}\p{M}]+(?i:'s|'t|'re|'ve|'m|'ll|'d)?|[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]+[\p{Ll}\p{Lm}\p{Lo}\p{M}]*(?i:'s|'t|'re|'ve|'m|'ll|'d)?|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n\/]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;
function toks(s){
 let result=0;
 for(const [m] of s.matchAll(re)){
  if(counts.has(m)){result+=counts.get(m);continue}
  let b=Buffer.from(m).toString('latin1');
  if(pieces.has(b)){counts.set(m,1);result++;continue}
  let a=b.split('');
  while(a.length>1){
    let low=1e6, at=-1;
    for(let k=0;k<a.length-1;k++){
     let cost=pieces.get(a[k]+a[k+1]);if(cost!==undefined && cost<low){low=cost;at=k}
    }
    if(at===-1)break;
    a.splice(at,2,a[at]+a[at+1]);
  }
  counts.set(m,a.length);result+=a.length;
 }
 return result;
}
const keys=['antidisestablishmentarianism','2 + 2 = 4','お誕生日おめでとう'].map(toks);
if(keys.join()!=='6,7,8')throw Error(keys);

const [oldArg,before,after]=process.argv.slice(2);
if(!oldArg)throw Error('node compare-tokens.cjs <trusted old app folder> [old.jsonl new.jsonl], pipe o200k_base.tiktoken to stdin');
const base=path.resolve(oldArg),current=__dirname;
const json=JSON.stringify;
const report={};const metric=(name,a,b)=>{report[name]={old:a,new:b,saving:Math.round(1000*(a-b)/a)/10}};
const doc=(folder,f)=>toks(read(path.join(folder,f)));
const skill='skills/ai-collab-hub/SKILL.md';
metric('skill',doc(base,skill),doc(current,skill));
metric('requiredReading',doc(base,skill)+doc(base,'AGENTS.md'),doc(current,skill));
metric('agentGuide',doc(base,'AGENTS.md'),doc(current,'AGENTS.md'));
const topic='请给读书会想三个名字。只回一行，三个名字用顿号隔开，每个名字不超过四个字。';
const answer='拾页集、书间月、共读时';
const id=(k,n)=>k+'-'+hash('fixed-'+k+n).slice(0,16);
const stamp='2026-01-01T01:02:03.456Z',team=['codex','claude','gemini'];
const mods=['test-codex','test-claude','test-gemini'];
const agents=Object.fromEntries(team.map((a,k)=>[a,{online:true,vision:true,relay:true,nativeImage:k===2,reason:'本机连接就绪',model:mods[k]}]));
function task(n,members,done,repeat){
 return {id:id('t',n),title:topic,status:done?'done':'running',fileIds:[],lead:'codex',persona:false,
  archived:false,createdAt:stamp,updatedAt:stamp,jobs:members.map(agent=>({agent,runId:id('r',n+agent),
   status:done?'done':'running',outputId:done?id('f',n+agent):null,note:done?'已完成':'已投递，等待独立回复',
   model:mods[team.indexOf(agent)],source:agent==='codex'?'codex':'self-report',startedAt:stamp,endedAt:stamp,
   text:done?answer.repeat(repeat):'',error:''}))};
}
const file=n=>({id:id('f',n),name:'示例-'+n+'.png',kind:'image',size:2837612,owner:'user',
 taskId:null,runId:null,createdAt:stamp,sha256:hash('png-'+n),width:1600,height:976});
process.env.AI_HUB_PROJECT='home';process.env.AI_HUB_LEAD='codex';
async function sample(folder,modern,cmd,members=team,repeat=1){
 const cli=require(path.join(folder,modern?'agent-cli.cjs':'v2.cjs'));
 const completed=task(0,members,true,repeat),running=task(0,members,false,repeat);
 const data={key:'c'.repeat(64),rulesEnabled:true,agents,classic:'idle'};
 const state={...data,tasks:Array.from({length:100},(_,i)=>task(i,['gemini'],true,1)),files:Array.from({length:100},(_,i)=>file(i))};
 const health={app:'ai-studio-v21',rootHash:hash(folder.toLowerCase()),active:false};
 const lines=[];let count=0;
 const request=async(url,opts)=>{
  const p=new URL(url).pathname;
  const item=({'/health':health,'/api/state':state,'/api/agent':data,'/api/tasks':running})[p]??
    (p.startsWith('/api/progress/')?{id:running.id,status:'done',members:[]}:
     p.startsWith('/api/tasks/')?(!modern&&!count++?running:completed):
     ['/api/list','/api/files'].includes(p)?{total:100,next:5,items:(cmd==='files'?state.files:state.tasks).slice(0,5)}:null);
  if(!item)throw Error(p);
  return {ok:true,status:200,url,json:async()=>structuredClone(item)};
 };
 const opts={request,wait:async()=>{},log:s=>lines.push(s),input:Readable.from([json({agents:members,topic})])};
 if(modern)return toks(json(await cli.run(cmd==='task'?['ask',members.join(','),topic,'--request-id','bookclub01']:[cmd],opts)));
 if(cmd!=='task'){await cli.run([cmd],opts);return toks(lines.join('\n'))}
 const r=await cli.run(['create'],opts);lines.length=0;
 await cli.run(['watch',r.id],opts);
 return toks(r.url)+toks(lines.join('\n'));
}
async function prompts(folder,typed=false){
 const s=f=>read(path.join(folder,f));
 const policy=require(path.join(folder,'harness.cjs')).createRules(path.join(folder,'benchmark-empty-settings')).prompt('standard');
 const mode=s('codex-peer.cjs').match(/const hubRules='([^']+)'/)[1];
 let body;
 await require(path.join(folder,'codex.cjs')).run({topic,instruction:'',policy,onStatus(){},signal:new AbortController().signal},
 class{async open(){}async turn(_,text){body=text;return answer}async close(){}});
 const mod=require(path.join(folder,'ag.cjs')),ag=s('ag.cjs');
 const fn=typed?mod.taskPacket:mod.packet??vm.runInNewContext(ag.slice(ag.indexOf('function packet('),ag.indexOf('class Antigravity'))+';packet',{Buffer,check(ok){if(!ok)throw Error('packet')}});
 const pkt=fn(topic,'',[],hash('sample-key').slice(0,32),'',policy);
 const bridge=s('connector/hub-sidecar.cjs');
 const prompt=typed?vm.runInNewContext(bridge.slice(bridge.indexOf('function taskPrompt('),bridge.indexOf('// End v2 task protocol.'))+';taskPrompt')(id('h',1),pkt)
  :vm.runInNewContext(bridge.slice(bridge.indexOf('function promptFor('),bridge.indexOf('module.exports=function createHubPoll'))+';promptFor')(id('h',1),1,1)+' 此为网页自动投递，只处理本次编号内的材料，不引用此前其他任务。';
 return {codex:toks(mode)+toks(body),antigravity:toks(prompt)+toks(json(pkt))};
}
(async()=>{
 for(const name of ['list','files','status'])metric(name,await sample(base,false,name),await sample(current,true,name));
 for(const members of [['gemini'],team])for(const repeat of [1,32])
  metric('fixed_'+members.length+'x'+repeat,await sample(base,false,'task',members,repeat),await sample(current,true,'task',members,repeat));
 const a=await prompts(base),b=await prompts(current),c=await prompts(current,true);
 metric('codex_prompt',a.codex,b.codex);metric('ag_compat',a.antigravity,b.antigravity);metric('ag_v2',a.antigravity,c.antigravity);
 if(before&&after){
  const lines=file=>read(file).replace(/^\uFEFF/,'').trim().split('\n').map(s=>JSON.parse(s));
  const x=lines(before),y=lines(after);
  const last=x.at(-1),final=y.at(-1);
  for(const obj of [last,final])if(obj.status!=='done'||obj.jobs?.length!==3||!obj.jobs.every(j=>j.text&&j.runId&&j.outputId))throw Error('incomplete run');
  const size=arr=>toks(arr.map(r=>json(r)).join('\n'));
  metric('live_visible',toks(x[0].url)+size(x.slice(1)),size(y));
  metric('live_raw_cli',size(x),size(y));
  metric('live_final_only',toks(json(last)),toks(json(final)));
  report.live_answer_tokens=[last,final].map(r=>r.jobs.reduce((n,j)=>n+toks(j.text),0));
  report.progress_count=x.filter(r=>r.event==='progress').length;
 }
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
