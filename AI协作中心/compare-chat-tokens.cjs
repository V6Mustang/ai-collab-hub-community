'use strict';
// Local, offline development tool. Pipe the official o200k_base.tiktoken to stdin.
// No network access or delegation and no raw message text in output.
// The vocabulary digest and encoder checks match compare-tokens.cjs.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {contextPair}=require('./chat-context.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const counts=new Map(),pieces=new Map();
const vocab=fs.readFileSync(0,'utf8').replace(/\r\n/g,'\n').trim();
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
if(keys.join()!=='6,7,8')throw Error('Tokenizer self-test failed');

// Each total compares the same turns and the same material. Only the chat
// history changes. No hypothetical extra billable calls, no hidden client
// prompts, model reasoning, file contents, transport, caching or output.
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const metric=(full,sent)=>({full,sent,saved:full-sent,savedPct:full?Math.round((full-sent)/full*1000)/10:0});
const combine=(rows,key)=>metric(rows.reduce((sum,x)=>sum+x[key].full,0),rows.reduce((sum,x)=>sum+x[key].sent,0));
function measure(r,tasks){
 const turns=[];
 check(r.messages[0]?.author==='user'&&r.messages[0].text===r.topic,'The original topic is missing');
 for(const s of r.steps){
  const t=tasks.get(s.taskId),j=t?.jobs[0],actual=t?.inputs?.[s.agent]||'';
  check(j?.agent===s.agent&&t.jobs.length===1&&j.status==='done'&&t.id===s.taskId,'A step or task is missing, unfinished, or mismatched');
  check(Number.isSafeInteger(s.through)&&s.through>=1&&s.through<=r.messages.at(-1).id,'Missing message boundary');
  check(!r.searches?.length||Number.isSafeInteger(s.searchCount),'Missing search boundary');
  const {full,sent,sources,compiled}=contextPair(r,s);
  check(t.topic===r.topic&&actual===compiled,'Stored topic or context differs from replay. Use the original app version');
  check(s.stats?.sent===sent.length&&s.stats?.full===full.length,'Transcript length counters disagree with replay');
  const previous=[full,sources].filter(Boolean).join('\n');
  const topicTokens=toks(t.topic),instructionTokens=toks(j.instruction),contextTokens=toks(actual);
  const fixed=topicTokens+instructionTokens;
  turns.push({turn:turns.length+1,agent:s.agent,kind:s.kind,through:s.through,
   topicTokens,instructionTokens,contextTokens,completeHistory:full===sent,
   history:metric(toks(full),toks(sent)),characters:metric(full.length,sent.length),
   visibleInput:metric(fixed+toks(previous),fixed+contextTokens)})
 }
 const total=key=>turns.reduce((sum,x)=>sum+x[key],0);
 return {basis:'o200k_base (local proxy, not vendor billing)',run:r.sample?'synthetic':'verified stored inputs',
  scope:'History excludes topic and snippets. Visible input sums topic, instruction and context fields. No transport, hidden prompts, tools, outputs or caching.',
  calls:turns.length,completeHistoryTurns:turns.filter(x=>x.completeHistory).length,
  topicTokens:total('topicTokens'),instructionTokens:total('instructionTokens'),contextTokens:total('contextTokens'),
  history:combine(turns,'history'),characters:combine(turns,'characters'),
  visibleInput:combine(turns,'visibleInput'),turns}
}
function readRecord(filename){
 const st=fs.lstatSync(filename);
 check(st.isFile()&&st.nlink===1&&st.size<=8*1024*1024&&!path.relative(fs.realpathSync.native(filename),filename),'Invalid or linked local record');
 return JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''))
}
function stored(filename){
 const file=path.resolve(filename),base=path.dirname(path.dirname(file)),slug=path.basename(file,'.json');
 check(path.basename(path.dirname(file))==='autonomy'&&/^a-[0-9a-f]{16}$/.test(slug)&&path.extname(file)==='.json','Specify one project autonomy/a-ID.json file');
 const r=readRecord(file);
 check(r.id===slug&&r.mode==='chat'&&r.status==='done'&&Array.isArray(r.messages)&&r.steps.length&&r.steps.length<=12,'Expected one completed group chat');
 check(!r.extra&&!r.retrying,'This benchmark requires a completed run without retries');
 const tasks=new Map();
 for(const s of r.steps){
  check(/^t-[0-9a-f]{16}$/.test(s.taskId)&&!tasks.has(s.taskId),'Missing or duplicate step identifier');
  tasks.set(s.taskId,readRecord(path.join(base,'tasks',s.taskId+'.json')))
 }
 return measure(r,tasks)
}
function sample(){
 const topic='为周末社区图书馆做一次亲子读书会，安排二十人，最多四十分钟。请讨论后给一份方案。';
 const authors=['codex','claude','gemini'];
 const messages=[{id:1,kind:'user',author:'user',text:topic}];
 const r={lang:'zh',topic,messages,steps:[],sample:true,agents:authors,lead:'codex',
  budget:7,extra:0,handoff:false,search:false,searches:[]},tasks=new Map();
 const {inputFor}=require('./chat-room.cjs');
 const replies=[
  '建议先用五分钟做图书接龙，每人用一个词形容封面。接下来十二分钟朗读一段，然后让孩子和家长对调角色。最后回到圆圈分享。二十人围坐一圈，主持人不需要扩音器。留三分钟机动，避免签到挤占分享时间。',
  '我担心最后的轮流分享来不及。二十个人每人一分钟，光最后一轮就要用完二十分钟。如果家长也想讲，时间更紧。建议按四人一组拆成五桌，每桌先互相说一个观察，再选一位代表讲给全场听。代表发言限制在四十秒内。',
  '如果有孩子不敢开口，能不能用画面补充？我想到一个小办法，每桌放一张纸和两支笔，选出最打动自己的那页，画一个特别的细节。分享时其他桌猜发生了什么。这样年龄小的孩子也有参与感。纸笔由主持人在活动前发下去。',
  '我赞成保留图画，但画画不用另开一段。可以让大家边听边画，结束时先给同桌猜一猜。原来的朗读时间改成十分钟，给猜图留下足够余量。最后主持人拍照前要问家长是否同意。没有获得许可时就只保留图画。',
  '还有一个缺口，活动结束后需要几分钟归还书和清点文具。可以删掉拍照，开场五分钟，朗读十分钟，同桌交流十分钟，全场分享十分钟，收尾五分钟。这样正好四十分钟。如果现场只来了十二人，就把四人桌改为三人桌。',
  '小组交流时每组不必选最佳画作。孩子可以自愿展示，没人想讲就请桌长转述。把五桌提问统一成一句“哪一页让你最惊讶”，家长也知道怎么陪孩子聊。主持人手边放计时卡，最后一分钟提醒每桌准备收笔。'
 ];
 for(let i=0;i<=replies.length;i++){
  const final=i===replies.length,agent=authors[i%3],s={taskId:String(i),kind:final?'final':'work',agent,through:messages.at(-1).id,searchCount:0};
  r.steps.push(s);
  const input=inputFor({},r,s,r.steps);
  tasks.set(s.taskId,{id:s.taskId,topic,inputs:input.contexts,
   jobs:[{agent,status:'done',instruction:input.instructions[agent]}]});
  if(!final)messages.push({id:i+2,kind:'message',author:agent,text:replies[i],...(i===1||i===3?{replyTo:2}:{})})
 }
 return measure(r,tasks)
}
if(require.main===module){
 try{
  const [arg,...rest]=process.argv.slice(2);
  check(arg&&rest.length===0,'Usage: supply o200k_base.tiktoken on stdin and specify --sample or the selected autonomy/a-ID.json on the command line');
  console.log(JSON.stringify(arg==='--sample'?sample():stored(arg),null,2))
 }catch(e){
  // Do not echo private chat text or OS paths on malformed input.
  console.error(e instanceof SyntaxError?'Malformed local record':e.code?'Cannot read specified local file':e.message);
  process.exitCode=1
 }
}
