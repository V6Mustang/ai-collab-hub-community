'use strict';
const usage=require('./usage.cjs');
const fs=require('node:fs'),p=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {CHUNK}=require('./relay.cjs');
const {presets}=require('./personas.cjs');
const {MAX_FILE}=require('./files.cjs');
const {Antigravity}=require('./ag.cjs'),codex=require('./codex.cjs');
const {createWorkspace}=require('./workspace.cjs');
const HOST='127.0.0.1',PORT=48733;
const localFile=p.join(__dirname,'client.local.json');
const local=fs.existsSync(localFile)?JSON.parse(fs.readFileSync(localFile,'utf8').replace(/^\uFEFF/,'')):{};
const hasClassic=typeof local.classicFolder==='string'&&/^[\p{L}\p{N}_ -]{1,80}$/u.test(local.classicFolder)&&typeof local.classicApp==='string';
const previous=hasClassic?p.resolve(__dirname,'..',local.classicFolder):p.join(__dirname,'connector');
const hash=s=>crypto.createHash('sha256').update(s.toLowerCase()).digest('hex');
const names=['codex','claude','gemini'];
const rules={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' blob:; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin','Referrer-Policy':'no-referrer'};
const assets={'/harbor.jpg':['harbor.jpg','image/jpeg'],'/':['index.html','text/html'],'/panel.css':['panel.css','text/css'],'/panel.js':['panel.js','text/javascript'],'/brand.svg':['brand.svg','image/svg+xml']};
for(const name of ['canvas','studio','pets']){
 assets['/'+name+'.js']=[name+'.js','text/javascript'];assets['/'+name+'.css']=[name+'.css','text/css']
}
for(const file of ['pet-state.js','pet-art.js','pet-parts.js'])assets['/'+file]=[file,'text/javascript'];
assets['/pet-motion.css']=['pet-motion.css','text/css'];
for(const [i,file]of ['white-dragon','claude-amber','gemini'].entries())assets['/'+names[i]+'.png']=['avatars/'+file+'.png','image/png'];
assets['/costume.png']=['avatars/costume.png','image/png'];
assets['/sleeves.png']=['avatars/sleeves.png','image/png'];
for(const name of ['crown','relay-ui','harness-ui','rice','workbench','twins-ui','sessions-ui','connection-alerts']){
 assets['/'+name+'.js']=[name+'.js','text/javascript'];assets['/'+name+'.css']=[name+'.css','text/css']
}
assets['/gemini-base.png']=['avatars/gemini-base.png','image/png'];
for(const part of ['a3','a3-base','a3-trim','book'])assets['/rice-'+part+'.png']=['avatars/rice-'+part+'.png','image/png'];
assets['/gemini-portrait.png']=assets['/gemini.png'];
assets['/welcome.html']=['第一次使用.html','text/html'];
assets['/welcome.css']=['welcome.css','text/css'];
assets['/welcome.js']=['welcome.js','text/javascript'];
for(const name of ['locale.js','strings-en.js','messages-en.js'])assets['/'+name]=[name,'text/javascript'];
assets['/Start%20Here.html']=['Start Here.html','text/html'];
for(const lang of ['zh','en'])assets['/welcome.html?lang='+lang]=assets['/welcome.html'];
assets['/auto-ui.js']=['auto-ui.js','text/javascript'];
assets['/chat-ui.js']=['chat-ui.js','text/javascript'];
assets['/chat.css']=['chat.css','text/css'];
assets['/auto.css']=['auto.css','text/css'];
assets['/entry.js']=['entry.js','text/javascript'];
assets['/relay-upload.js']=['relay-upload.js','text/javascript'];
assets['/png-upload.js']=['png-upload.js','text/javascript'];
const town=require('./town-assets.cjs');
for(const name of town.modules)assets['/'+name]=[name,name.endsWith('.css')?'text/css':'text/javascript'];
for(const name of town.illustrations)assets['/'+name]=[name,'image/webp'];
function user(message,statusCode=400){return Object.assign(new Error(message),{public:true,statusCode})}
function ok(test,message){if(!test)throw user(message)}
// Adapters may have additional private connection state. Both clients get the
// same allowlisted, flat capability record; never serialize an adapter object.
function capabilities(source){
 return Object.fromEntries(names.map(id=>{
  const a=source?.[id],out={online:a?.online===true};
  for(const k of ['vision','relay','nativeImage','fullContext','textOnly'])if(typeof a?.[k]==='boolean')out[k]=a[k];
  if(id==='codex'&&Array.isArray(a?.optionalTools))out.optionalTools=['hub_calculate','hub_find','hub_read_page'].filter(k=>a.optionalTools.includes(k));
  if(typeof a?.reason==='string')out.reason=a.reason;
  if(typeof a?.model==='string'||a?.model===null)out.model=a.model;
  return [id,out]
 }))
}
// Compare values rather than JSON whitespace or property order. Valid inputs
// are shallow objects (assignments, review plans and ordered attachment IDs).
function canonical(value,depth=0){
 if(!value||typeof value!=='object')return value;
 ok(depth<4,'参数层级过多。');
 if(Array.isArray(value))return value.map(v=>canonical(v,depth+1));
 return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k],depth+1)]))
}
function receipt(kind,data,files){
 const {nonce}=data;
 ok(typeof nonce==='string'&&/^[\da-f-]{24,64}$/i.test(nonce),'缺少本次请求编号。');
 const digest=payload=>crypto.createHash('sha256').update(JSON.stringify([kind,canonical(payload)])).digest('hex');
 const r={nonce,digest:digest(data),equivalent:null};
 if(kind==='retry'){
  ok(names.includes(data.agent)&&typeof data.runId==='string'&&/^r-[a-f0-9]{16}$/.test(data.runId),'请明确原失败成员及其运行编号。');
  r.retryOf={agent:data.agent,runId:data.runId};
 }
 // A lost receipt can lead to a fresh upload. Reuse only same-project,
 // same-origin ordinary files, in the same order. Never alias workspace IDs.
 if(kind==='create'&&Array.isArray(data.fileIds)&&data.fileIds.length&&data.fileIds.length<=6&&
    new Set(data.fileIds).size===data.fileIds.length&&data.fileIds.every(id=>typeof id==='string'&&/^f-[a-f0-9]{16}$/.test(id))){
  let material;
  try{material=data.fileIds.map(id=>{
   const {name,size,kind,mime,owner,taskId,runId,sha256}=files.get(id);
   return {name,size,kind,mime,owner,taskId,runId,sha256}
  })}catch(e){
   // Removed attachments cannot establish equivalence. An exact replay
   // may still return its old receipt; new requests go through validation.
   if(!e.public)throw e;
  }
  if(material)r.equivalent=digest({...data,fileIds:material});
 }
 return r
}
function page(type,query,queue,files){
 const entries=new URLSearchParams(query),q=Object.fromEntries(entries),isFile=type==='files';
 ok(entries.size===Object.keys(q).length&&Object.keys(q).every(k=>['agent','task','id','offset','limit','archived'].includes(k)),'列表筛选参数无效。');
 const {agent,task,id,offset='0',limit='5',archived='all'}=q;
 const tid=/^t-[a-f0-9]{16}$/;
 ok(/^\d{1,3}$/.test(limit)&&Number(limit)>0&&Number(limit)<=100&&/^\d{1,9}$/.test(offset),'每页 1 至 100 条，偏移量须为非负整数。');
 ok((agent===undefined||names.includes(agent)||(isFile&&agent==='user'))&&
    (task===undefined||tid.test(task))&&(id===undefined||(isFile?/^f-[a-f0-9]{16}$/:tid).test(id))&&
    ['all','true','false'].includes(archived),'成员、编号或归档筛选无效。');
 const offsetN=Number(offset),end=offsetN+Number(limit),wantArchived=archived==='true';
 let rows;
 if(isFile){
  const archivedIds=archived==='all'?null:new Set(queue.summaries().filter(t=>t.archived).map(t=>t.id));
  let source;
  if(id){
   try{source=[files.get(id)]}catch(e){if(!e.public||e.statusCode!==404)throw e;source=[]}
  }else source=files.list();
  rows=source.filter(f=>(!task||f.taskId===task)&&(!agent||f.owner===agent)&&
    (!archivedIds||archivedIds.has(f.taskId)===wantArchived));
 }else{
  rows=queue.summaries(id||task).filter(t=>(!task||t.id===task)&&(!agent||t.jobs.some(j=>j.agent===agent))&&
    (archived==='all'||t.archived===wantArchived));
 }
 return {items:rows.slice(offsetN,end),total:rows.length,next:end<rows.length?end:null}
}
function classic(other=false){
 if(!hasClassic)return Promise.resolve('unconfigured');
 return new Promise(resolve=>{
  const req=http.get('http://127.0.0.1:'+(other?48732:48731)+'/health',{agent:false,signal:AbortSignal.timeout(900)},res=>{
   let data='';res.on('data',b=>{if(data.length>2048)res.destroy();else data+=b});res.on('error',()=>resolve('conflict'));
   res.on('end',()=>{try{const a=JSON.parse(data);resolve((other?a.app==='ai-studio-v2':a.app===local.classicApp&&a.rootHash===hash(previous))?(a.active?'active':'idle'):'conflict')}catch{resolve('conflict')}})
  });
  req.on('error',e=>resolve(e.code==='ECONNREFUSED'?'off':'conflict'))
 })
}
function adapters(){
 const ag=new Antigravity({root:previous,requirePreferences:true});
 const refreshCodex=require('./launcher.cjs').createCodexRefresh();
 let prior='checking',pending=false;
 const check=async()=>{
  if(pending)return;
  pending=true;
  if(process.platform==='win32')void refreshCodex();
  try{const [one,two]=await Promise.all([classic(),classic(true)]);prior=two==='active'?'active':one}
  finally{pending=false}
 };
 const twins=require('./twins-driver.cjs').createDriver({root:previous,ready:()=>['checking','conflict','active'].includes(prior)?{online:false}:ag.status()});
 return {check,twins,sessionCodex:codex.status,get classic(){return prior},agents(){
  let remote;try{remote=ag.status()}catch{remote={online:false,reason:'未找到专用连接，请检查原版安装。'}}
  const agents={codex:{...codex.status(),vision:true,relay:true,fullContext:true,optionalTools:['hub_calculate','hub_find','hub_read_page']}};
  for(const id of names.slice(1)){
   const reason=prior==='active'?'其他版本正在使用专用连接':prior==='checking'?'正在检查连接':prior==='conflict'?'经典版端口无法核实，暂缓投递':'';
   agents[id]={online:remote.online&&!reason,vision:!!remote.vision,relay:!!remote.relay,fullContext:!!remote.materials,nativeImage:id==='gemini'&&!!remote.nativeImage,reason:reason||remote.reason||'专用连接已就绪',model:remote.models?.[id]||null}
  }
  return agents
 },recover(arg){return ag.recover(arg)},run(arg){return arg.agent==='codex'?codex.run(arg):ag.run(arg)}}
}
async function body(req,limit){
 const n=Number(req.headers['content-length']);
 if(!Number.isSafeInteger(n)||n<1||n>limit||req.headers['transfer-encoding'])throw user('请求长度不符合要求。',413);
 const blocks=[];let len=0;
 for await(const b of req){len+=b.length;if(len>limit)throw user('文件过大。',413);blocks.push(b)}
 ok(len===n,'文件传输不完整。');return Buffer.concat(blocks)
}
function start({port=PORT,root=p.join(__dirname,'data'),drivers=adapters(),townCopy=false}={}){
 let guide;
 function quickStart(){
  if(guide)return guide;
  const html=fs.readFileSync(p.join(__dirname,'快速开始.html'),'utf8').replace(/\r\n?/g,'\n');
  const tag=key=>{
   const content=html.match(new RegExp('<'+key+'>([\\s\\S]*?)</'+key+'>'))?.[1];
   if(!content)throw Error('Incomplete town guide');
   return "'sha256-"+crypto.createHash('sha256').update(content).digest('base64')+"'"
  };
  const csp="default-src 'none'; script-src "+tag('script')+"; style-src "+tag('style')+
   "; connect-src 'none'; img-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  return guide={bytes:Buffer.from(html),csp}
 }
 const clients=new Set(),key=crypto.randomBytes(32).toString('hex'),seen=new Map();
 // HTTP/1.1 tabs share a small per-origin socket pool. Even pre-upgrade
 // dashboards reconnect here, so limiting only the new JS is insufficient.
 const legacyStreams=new Set(),boot=crypto.randomBytes(8).toString('hex');
 let rawAgents={},authority,origin,workspace,rev=0,closed=false,timer,flush,agents={},signature='',t=0;
 const health=require('./attention.cjs').createAttention({changed});
 const alerts=()=>health.list(rawAgents,[drivers.twins?.attention?.(),...(drivers.attention?.()||[])]);
 const warnings=()=>{const a=alerts();return a.length?{attention:a}:{}};
 const stop=p.join(root,'hub-stop-'+process.pid);
 const busy=()=>workspace.busy();
 function changed(){
  rev++;if(flush||!clients.size)return;
  flush=setTimeout(()=>{flush=null;for(const res of clients)if(!res.destroyed&&res.writableLength<8000)res.write('data: '+rev+'\n\n')},130)
 }
 function close(){
  if(closed)return;
  closed=true;clearInterval(timer);clearTimeout(flush);
  for(const r of clients)r.end();clients.clear();workspace?.close();server.close();server.closeAllConnections()
 }
 function scan(){
  rawAgents=drivers.agents();agents=capabilities(rawAgents);
  // Manual seats in the standalone copy have no fixed-chat transport.
  if(drivers.manualHandoff)for(const id of ['claude','gemini'])if(!agents[id].online)agents[id].manualRelay=true;
  const sig=JSON.stringify([agents,drivers.classic]);
  if(sig!==signature){signature=sig;changed()}
 }
 async function route(req,res){
  const h=req.headers,scope=/^\/api\/p\/(home|p-[a-f0-9]{16})\//.exec(req.url);
  const projectId=scope?.[1]||'home',url=scope?'/api/'+req.url.slice(scope[0].length):req.url;
  const reply=(code,value,mime,extra={})=>{
   const data=mime?value:Buffer.from(JSON.stringify(value));
   res.writeHead(code,{...rules,'Content-Type':mime||'application/json; charset=utf-8','Content-Length':data.length,...extra});res.end(data)
  };
  const deny=()=>reply(403,{error:'只接受本机协作中心的请求。'});
  if(h.host!==authority||req.socket.remoteAddress!==HOST||(h.origin&&h.origin!==origin))return deny();
  if(closed||!workspace)return reply(503,{error:'后台正在切换。'});
  const rt=workspace.get(projectId),{queue,files,reviews,marks}=rt;
  if(req.method==='GET'){
   if(url==='/health')return reply(200,{app:'ai-studio-v21',rootHash:hash(__dirname),pid:process.pid,active:busy()});
   const asset=/^\/\?(?:project=(?:home|p-[0-9a-f]{16})(?:&lang=(?:en|zh))?|lang=(?:en|zh)(?:&project=(?:home|p-[0-9a-f]{16}))?)$/.test(url)?'/':url;
   if(townCopy&&/^\/welcome\.html(?:\?lang=(?:zh|en))?$/.test(asset)){
    const g=quickStart();
    return reply(200,g.bytes,'text/html; charset=utf-8',{'Content-Security-Policy':g.csp})
   }
   if(Object.hasOwn(assets,asset)){
    const [name,mime]=assets[asset],img=mime.startsWith('image/');
    return reply(200,fs.readFileSync(p.join(__dirname,name)),mime+(img?'':'; charset=utf-8'),img?{'Cache-Control':'private, max-age=900'}:{})
   }
   if(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')return deny();
   if(url==='/api/events'||url==='/api/events?panel=2'){
    const legacy=url==='/api/events',busy=clients.size>=3||(legacy&&legacyStreams.size>=2);
    res.writeHead(200,{...rules,'Content-Type':'text/event-stream','Connection':'keep-alive'});
    const hello='retry: '+crypto.randomInt(2400,4800)+'\n'+(legacy?'':'id: '+boot+'\n');
    // Old EventSource clients get one ordinary revision and a staggered
    // retry. New panels switch to short reads without claiming a socket.
    if(busy)return res.end(hello+(legacy?'':'event: standby\n')+'data: '+rev+'\n\n');
    clients.add(res);if(legacy)legacyStreams.add(res);
    res.on('close',()=>{clients.delete(res);legacyStreams.delete(res)});
    res.write(hello+'data: '+rev+'\n\n');return
   }
   const file=/^\/api\/files\/(f-[0-9a-f]{16})(\/view)?$/.exec(url);
   if(file){
    const m=files.get(file[1]),inline=file[2]&&m.kind==='image';
    if(file[2]&&!inline)return deny();
    return reply(200,files.read(m.id),inline?m.mime:'application/octet-stream',{'Content-Disposition':inline?'inline':"attachment; filename*=UTF-8''"+encodeURIComponent(m.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))})
   }
   const download=/^\/api\/relay\/(codex|claude|gemini)\/(w-[a-f0-9]{16})$/.exec(url);
   if(download){
    if(h['x-ai-hub-panel']!=='2'&&h['sec-fetch-site']!=='same-origin')return deny();
    return rt.relay.download(download[1],download[2],req,res,rules)
   }
   if(h['x-ai-hub-panel']!=='2')return deny();
   const desk=/^\/api\/town\/([tra]-[0-9a-f]{16})\/(desk|private|public|export|project|books|book|memory|receipt|private-export|vaults|vault|handoff)(?:\?(.*))?$/.exec(url);
   if(desk){
    if(!scope||h['x-ai-hub-token']!==key)return deny();
    return reply(200,rt.town().read(desk[1],desk[2],new URLSearchParams(desk[3])))
   }
   if(url==='/api/revision')return reply(200,{rev,boot});
   if(url==='/api/attention')return reply(200,{alerts:alerts()});
   if(townCopy&&url==='/api/town-connection'){
    if(!scope||h['x-ai-hub-token']!==key||projectId!=='home')return deny();
    return reply(200,rt.sessions().connections())
   }
   if(url==='/api/sessions')return reply(200,rt.sessions().list());
   const multi=/^\/api\/sessions\/(r-[0-9a-f]{16}|request\/[0-9a-f-]{36})$/.exec(url);
   if(multi)return reply(200,rt.sessions().get(multi[1]));
   if(url==='/api/twins')return reply(200,rt.twins().list());
   const twinReceipt=/^\/api\/twins\/([a-f0-9-]{36})$/.exec(url);
   if(twinReceipt)return reply(200,rt.twins().find(twinReceipt[1])||{found:false});
   if(url==='/api/agent')return reply(200,{key,agents,...warnings(),classic:drivers.classic,rulesEnabled:workspace.rules.enabled,rev});
   const progress=/^\/api\/progress\/(t-[0-9a-f]{16})$/.exec(url);
   if(progress){
    const id=progress[1],s=reviews.get(id),[row]=queue.summaries(s?.currentId||id);
    if(!row)return reply(404,{error:'任务不存在。'});
    const status=s?.status||(reviews.isPending(id)&&row.status==='done'?'running':row.status);
    return reply(200,{id,status,stage:s?.stage,round:s?.round,currentId:s?.currentId,
      members:row.jobs.map(j=>[j.agent,j.status])});
   }
   const listing=/^\/api\/(list|files)(?:\?(.*))?$/.exec(url);
   if(listing)return reply(200,page(listing[1],listing[2],queue,files));
   const lookup=/^\/api\/request\/([a-fA-F0-9-]{24,64})$/.exec(url);
   if(lookup){
    const task=queue.request(lookup[1]);
    return task?reply(200,usage.task(task)):reply(404,{error:'没有找到此请求的回执。'})
   }
   const session=/^\/api\/session\/(t-[a-f0-9]{16})$/.exec(url);
   if(session){
    const id=session[1];
    return reply(200,reviews.get(id)??(reviews.isPending(id)?{id,status:'running',stage:'proposal',round:0,currentId:null}:null))
   }
   if(url==='/api/rules')return reply(200,workspace.rules.view(agents));
   if(url==='/api/onboarding')return reply(200,{...warnings(),...Object.fromEntries(names.map(id=>{
    const a=agents[id];
    return [id,{online:a?.online===true,vision:a?.vision===true,relay:a?.relay===true,nativeImage:a?.nativeImage===true}];
   }))});
   const flow=/^\/api\/auto\/(a-[a-f0-9]{16})(\/status)?$/.exec(url);
   if(flow)return reply(200,usage.flow(rt.flows.view(rt.flows.get(flow[1]),!flow[2]),queue));
   const autoReq=/^\/api\/auto-request\/([a-f0-9-]{24,64})$/.exec(url);
   if(autoReq)return reply(200,usage.flow(rt.flows.view(rt.flows.byNonce(autoReq[1])),queue));
   if(url==='/api/state'){
    const tasks=queue.summaries(),owners=rt.flows.owners();
    for(const t of tasks){const fid=owners.get(t.id);if(fid)t.flowId=fid}
    return reply(200,{rev,key,agents,...(townCopy?{townCopy:true}:{}),...warnings(),rulesEnabled:workspace.rules.enabled,classic:drivers.classic,hasClassic,vision:true,tasks,flows:rt.flows.list(),relay:rt.relay.state(),presets,files:files.list(),project:rt.summary(),projects:workspace.spaces.list(),memory:workspace.spaces.context(projectId),models:rt.models.get(),reviews:reviews.list(),answered:workspace.spaces.answered(projectId)})
   }
   if(url==='/api/project')return reply(200,workspace.spaces.get(projectId));
   const task=/^\/api\/tasks\/(t-[a-f0-9]{16})$/.exec(url);
   if(task){
    const item=usage.task(queue.get(task[1]));
    const editions=workspace.spaces.editionsForJobs(projectId,item);
    for(const j of item.jobs)if(editions.has(j.agent)){
     j.savedEditions=editions.get(j.agent);
     j.savedVersions=j.savedEditions.length;
    }
    return reply(200,{...item,flowId:rt.flows.owner(task[1])})
   }
  }
  if(req.method!=='POST')return reply(404,{error:'没有这个页面。'});
  if(h.origin!==origin||h['x-ai-hub-token']!==key||h['x-ai-hub-panel']!=='2'||(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin'))return deny();
  const archived=rt.summary().archived;
  if(archived&&!['/api/project','/api/describe','/api/marks','/api/rules','/api/tasks','/api/action'].includes(url))throw user('项目已归档，请先恢复。');
  const chunk=/^\/api\/relay\/(codex|claude|gemini)\/(w-[a-f0-9]{16})\/(\d{1,11})$/.exec(url);
  if(chunk){
   ok(h['content-type']==='application/octet-stream','只接受文件分块。');
   const bytes=await body(req,CHUNK);
   ok(!rt.summary().archived,'项目已归档。');
   return reply(200,await rt.relay.chunk(chunk[1],chunk[2],Number(chunk[3]),bytes,h['x-ai-hub-digest']))
  }
  if(url==='/api/files'){
   ok(h['content-type']==='application/octet-stream','只接受文件。');
   let name;try{name=decodeURIComponent(h['x-ai-hub-name']||'')}catch{throw user('文件名无效。')}
   const raw=await body(req,MAX_FILE);const file=files.add(name,raw);changed();return reply(201,file)
  }
  ok(/^application\/json(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:utf-8|"utf-8"))?[ \t]*$/i.test(h['content-type']||''),'请求格式无效。');
  const town=scope&&/^\/api\/town\/([tra]-[0-9a-f]{16})\/(command|import)$/.exec(url);
  const raw=await body(req,town?.[2]==='import'?36*1024*1024:town?128*1024:url==='/api/project'?320000:url==='/api/sessions'?180000:['/api/auto','/api/supplement'].includes(url)?98304:48000);let data;
  try{data=JSON.parse(raw)}catch{throw user('需要 JSON 参数。')}
  ok(data&&typeof data==='object'&&!Array.isArray(data),'参数无效。');
  if(town){
   ok((['import','seal'].includes(data.action))===(town[2]==='import'),'请核对导入类型。');
   return reply(200,rt.town().operate(town[1],data))
  }
  if(url==='/api/attention')return reply(200,health.report(data));
  if(url==='/api/sessions')return reply(200,rt.sessions().submit(data));
  if(url==='/api/twins'){
   const current=rt.summary();
   ok(!current.archived&&current.members.includes('gemini'),'当前项目没有启用 Gemini，或项目已归档。');
   return reply(200,rt.twins().submit(data))
  }
  if(url==='/api/project'){
   ok(!archived||['restore','create','compare'].includes(data.action),'归档项目为只读。');
   const result=rt.changed(data);if(data.action==='create')workspace.get(result.id);
   return reply(200,result)
  }
  if(url==='/api/rules'){
   workspace.rules.save(data);changed();return reply(200,workspace.rules.view(agents))
  }
  if(url==='/api/relay')return reply(200,await rt.relay.action(data,rt));
  if(url==='/api/marks'){
   ok(!archived||data.action==='list','归档项目为只读。');return reply(200,marks.request(data))
  }
  if(url==='/api/supplement'){
   ok(!rt.summary().archived,'项目已归档。');
   ok(typeof data.taskId==='string'&&/^t-[a-f0-9]{16}$/.test(data.taskId)&&names.includes(data.agent)&&
    !reviews.isPending(data.taskId)&&!reviews.get(data.taskId),'请核对任务、成员及评审状态。');
   ok(data.id===(rt.flows.owner(data.taskId)||data.taskId),'请核对原任务和所属流程。');
   try{const out=await rt.supplement(data);changed();return reply(200,out.jobs?usage.task(out):usage.flow(out,queue))}
   catch(e){if(e.public&&e.en&&data.lang==='en')e.message=e.en;throw e}
  }
  if(url==='/api/auto'){
   ok(data.action!=='supplement','请通过补料入口指定原任务。');
   ok(!rt.summary().archived,'项目已归档。');
   try{return reply(200,rt.flows.act(data))}
   catch(e){if(e.public&&e.en&&data.lang==='en')e.message=e.en;throw e}
  }
  if(url==='/api/restore-copy'){
   const t=queue.get(data.id);
   ok(!rt.summary().archived&&rt.summary().members.includes(data.agent)&&!rt.flows.owner(data.id)&&!reviews.isPending(data.id)&&!reviews.get(data.id)&&
    !t.review&&!t.reviewPlan&&Object.keys(data).every(k=>['id','agent','runId','lang'].includes(k)),'请核对原任务及成员。');
   return reply(200,queue.restoreCopy(data.id,data.agent,data.runId))
  }
  if(url==='/api/recover'){
   ok(!rt.summary().archived&&!reviews.isPending(data.id)&&!reviews.get(data.id),'请先核对项目及评审状态。');
   const owner=rt.flows.owner(data.id);
   ok(!owner||rt.flows.get(owner).status==='error','请先等待协作暂停并检查回执。');
   const t=queue.get(data.id);
   ok(rt.summary().members.includes(data.agent)&&!t.review&&!t.reviewPlan,'请核对当前成员与评审状态。');
   const out=queue.recover(data.id,data.agent,data.runId);
   changed();return reply(200,out)
  }
  if(url==='/api/review'){
   const {nonce,...payload}=data;
   ok(typeof nonce==='string'&&/^[\da-f-]{24,64}$/i.test(nonce),'缺少本次评审请求编号，请刷新后再操作。');
   const nonceKey=projectId+':review:'+nonce;
   const digest=crypto.createHash('sha256').update(raw).digest('hex');
   if(seen.has(nonceKey)){
    ok(seen.get(nonceKey)===digest,'请求编号已使用，请核对当前评审。');
    return reply(200,reviews.get(data.id))
   }
   const source=queue.get(data.id);
   ok(!rt.flows.owner(data.id),'请从自主协作页管理此任务。');
   let result;
   if(data.action==='start'){
    ok(source.jobs.every(j=>rt.summary().members.includes(j.agent)),'请先将所有提案人加入项目。');
    if(source.imageMode==='original')ok(source.jobs.every(j=>agents[j.agent]?.vision),'看图连接尚未就绪。');
    const {action,...request}=payload;
    result=reviews.start(request)
   }else result=reviews.act(payload);
   seen.set(nonceKey,digest);if(seen.size>1000)seen.delete(seen.keys().next().value);
   return reply(200,result)
  }
  if(url==='/api/describe'){
   ok(Array.isArray(data.ids)&&data.ids.length<=6,'一次最多选 6 份材料。');
   let idx=0;
   return reply(200,files.describe(data.ids).map(row=>{
    if(row.kind!=='image')return row;
    const f=files.get(row.id);
    return {...row,text:'图片附件 '+(++idx)+' · '+f.width+'×'+f.height}
   }))
  }
  if(url==='/api/tasks'){
   const {title,topic,agents:who,instructions,fileIds,reviewPlan}=data;
   const r=receipt('create',data,files),earlier=queue.request(r.nonce,r);
   if(earlier)return reply(200,usage.task(earlier));
   ok(!rt.summary().archived,'项目已归档，请先恢复。');
   if(reviewPlan!==undefined){
    ok(reviewPlan&&typeof reviewPlan==='object'&&Object.keys(reviewPlan).length===2&&[1,2].includes(reviewPlan.rounds)&&
       Array.isArray(who)&&[2,3].includes(who.length)&&who.includes(reviewPlan.moderator)&&names.includes(reviewPlan.moderator)&&
       data.imageMode===undefined&&data.relayIds===undefined&&data.toolMode!=='image','请选择两到三位不同成员、一到两轮及其中一人汇总。自动评审不接收原图、原件或生图任务。');
   }
   scan();
   workspace.rules.validate(data.toolMode,who,agents);
   if(data.toolMode==='image'&&data.relayIds===undefined)data.relayIds=[];
   const withImages=Array.isArray(fileIds)&&fileIds.length<=6&&fileIds.some(id=>files.get(id).kind==='image');
   if(withImages){
    ok(data.imageMode==='original','需要明确选择发送原图，请刷新面板或设置 imageMode 为 original。');
    ok(Array.isArray(who)&&who.every(a=>agents[a]?.vision===true),'所选成员的图片连接尚未就绪，请查看使用指南或改选已支持图片的成员。未派发。')
   }
   if(data.relayIds!==undefined)ok(Array.isArray(who)&&who.every(a=>agents[a]?.relay===true),'所选成员的工作区连接尚未就绪，未派发。');
   ok(data.requireFull===undefined||typeof data.requireFull==='boolean','请明确选择是否要求全文核验。');
   ok(!data.requireFull||(!reviewPlan&&!withImages&&!data.imageMode&&data.toolMode!=='image'&&(fileIds?.length||data.relayIds?.length)),'全文校验需要已选的文本附件。图片、生图及评审不适用。');
   const out=rt.create({title,topic,...(data.requireFull?{requireFull:true}:{}),toolMode:data.toolMode,agents:who,instructions,fileIds,lead:data.lead,persona:data.persona,relayIds:data.relayIds,receipt:r,reviewPlan,...(withImages?{imageMode:'original'}:{})});
   if(reviewPlan)reviews.plan(out.id,reviewPlan);
   changed();return reply(201,usage.task(out))
  }
  if(url==='/api/action'){
   const {id,action,agent,runId}=data;
   ok(action!=='supplement','请通过补料入口指定原任务。');
   let r;
   if(action==='retry'&&data.nonce!==undefined){
    r=receipt('retry',data,files);
    const earlier=queue.request(r.nonce,r);
    if(earlier)return reply(200,usage.task(earlier));
   }
   ok(!rt.summary().archived,'项目已归档，请先恢复。');
   const out=rt.control({id,action,agent,runId,receipt:r});changed();return reply(200,out.jobs?usage.task(out):out)
  }
  if(url==='/api/remove'){
   ok(rt.canRemove(data.id),'这份文件还有任务或评审在使用。');
   files.remove(data.id);changed();return reply(200,{ok:true})
  }
  if(url==='/api/classic'){
   ok(hasClassic,'没有配置经典版。');
   if(drivers.classic==='conflict'||drivers.classic==='checking')throw user('原版端口尚未核实，未打开。');
   try{
    await promisify(execFile)(process.execPath,[p.join(previous,'launcher.cjs'),'Open'],{cwd:previous,shell:false,windowsHide:true,timeout:30000})
   }catch{throw user('经典版启动失败，请使用原目录中的打开协作中心.cmd。')}
   return reply(200,{ok:true})
  }
  return reply(404,{error:'没有这项操作。'})
 }
 const server=http.createServer({requestTimeout:30000,headersTimeout:8000},(req,res)=>{
  route(req,res).catch(e=>{
   if(res.headersSent)return res.destroy();
   if(!e.public)console.warn('Panel request failed',e.code||e.name);
   res.writeHead(e.public?e.statusCode||400:500,{...rules,'Content-Type':'application/json; charset=utf-8'});
   res.end(JSON.stringify({error:e.public?e.message:'操作未完成，请核对输入、目录及文件权限。'}))
  })
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(port,HOST,()=>{
   try{
    authority=HOST+':'+server.address().port;origin='http://'+authority;
    if(!fs.existsSync(root))fs.mkdirSync(root);
    if(!fs.lstatSync(root).isDirectory()||fs.realpathSync.native(root).toLowerCase()!==p.resolve(root).toLowerCase())throw Error('数据目录不是普通目录');
    scan();workspace=createWorkspace({root,drivers,bases:root===p.join(__dirname,"data")?Object.fromEntries(names.map(a=>[a,p.resolve(__dirname,local.workspaceRoots?.[a]||".")])):undefined,online:id=>!!agents[id]?.online,onChange:changed});
    function tick(){
     if(closed)return;
     try{
      if(fs.existsSync(stop)&&!busy()){
       const info=fs.lstatSync(stop);if(info.isFile()&&!info.isSymbolicLink()&&info.size===0&&info.nlink===1){fs.unlinkSync(stop);close();return}
      }
      if(t++%3===0)void drivers.check().then(()=>{if(!closed)scan()}).catch(()=>{});
      scan();workspace.pump();
      if(t%15===0)for(const r of clients)if(!r.destroyed&&r.writableLength<8000)r.write(legacyStreams.has(r)?': live\n\n':'data: '+rev+'\n\n')
     }catch(e){console.warn('Scheduler check failed',e.code||e.name)}
    }
    timer=setInterval(tick,1000);tick();resolve({close,origin})
   }catch(e){close();reject(e)}
  })
 })
}
module.exports={start,adapters};
if(require.main===module)start().then(app=>{
 for(const event of ['SIGINT','SIGTERM'])process.once(event,app.close);
 console.log('AI 协作中心 V2 · '+app.origin)
}).catch(e=>{console.error('V2 启动失败',e.code||e.name);process.exitCode=1});
