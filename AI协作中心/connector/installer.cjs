'use strict';
// New, local Windows installation only. Does not launch the application or send a message.
const fs=require('node:fs'),p=require('node:path');
const {randomBytes,createHash}=require('node:crypto');
const {fileURLToPath}=require('node:url');
const {isDeepStrictEqual}=require('node:util');
const root=__dirname,key='ai-hub-link',owner='AI-Hub/v1';
const encode=x=>JSON.stringify(x,null,2)+'\n';
const parse=text=>JSON.parse(text.replace(/^\uFEFF/,''));
const canonical=s=>process.platform==='win32'?p.resolve(s).toLowerCase():p.resolve(s);
const equal=(a,b)=>canonical(a)===canonical(b);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{public:true})};
const exists=f=>!!fs.lstatSync(f,{throwIfNoEntry:false});
const create=(f,data)=>fs.writeFileSync(f,data,{flag:'wx',mode:0o600});
function plain(f){
 const st=fs.lstatSync(f);
 check(!st.isSymbolicLink()&&equal(f,fs.realpathSync.native(f)),'拒绝使用重定向路径。');
 return st
}
function directory(dir,make=false){
 if(make&&!exists(dir))fs.mkdirSync(dir,{mode:0o700});
 check(plain(dir).isDirectory(),'需要普通目录。')
}
function bytes(file,max=262144){
 const st=plain(file);
 check(st.isFile()&&st.nlink===1&&st.size<=max,'需要有效的普通本地文件。');
 const raw=fs.readFileSync(file);
 check(raw.length<=max,'本地文件过大。');
 return raw
}
function verifyProject(file,exchange){
 check(exists(file),'找不到指定的本机项目，请检查 projectId。');
 const resources=parse(bytes(file,4194304).toString())?.projectResources?.resources;
 const reason='专用项目必须仅包含本安装目录中的 connector/exchange。';
 check(Array.isArray(resources)&&resources.length===1,reason);
 const item=resources[0],folders=[item?.folder,item?.localFolder,item?.gitFolder].filter(Boolean);
 check(folders.length===1&&typeof folders[0].folderUri==='string',reason);
 try{
  const uri=new URL(folders[0].folderUri);
  check(uri.protocol==='file:'&&!uri.hostname&&!uri.search&&!uri.hash&&equal(fileURLToPath(uri),exchange),reason);
 }catch{check(false,reason)}
}
// Insert one JSON member. Preserve unrelated settings byte-for-byte, including large numbers.
function addEntry(raw,projectId){
 const text=raw.toString('utf8'),settings=parse(text);
 check(Buffer.from(text).equals(raw)&&record(settings),'客户端配置必须是 UTF-8 JSON 对象。');
 const has=Object.hasOwn(settings,'sidecars');
 check(!has||settings.sidecars===null||record(settings.sidecars),'客户端的 sidecars 字段异常。');
 const entry={projectId,enabled:true};
 const parent=has?(settings.sidecars??{}):settings;
 check(!has||!Object.hasOwn(parent,key),'已登记同名连接，本工具仅支持初装。');
 let index=text.indexOf('{')+1;
 if(has){
  let depth=0,found=0;
  for(const item of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:|[{}\[\]]|"(?:[^"\\]|\\.)*"/g)){
   const s=item[0];
   if(s==='{'||s==='[')depth++;
   else if(s==='}'||s===']')depth--;
   else if(depth===1&&s.endsWith(':')&&JSON.parse(s.slice(0,-1))==='sidecars'){
    found++;
    index=text.indexOf(settings.sidecars===null?'null':'{',item.index+s.length)+(settings.sidecars===null?0:1);
   }
  }
  check(found===1&&index>0,'配置包含歧义，未修改。')
 }
 const pair=has?{[key]:entry}:{sidecars:{[key]:entry}};
 const insert=JSON.stringify(pair).slice(1,-1)+(Object.keys(parent).length?',':'');
 const empty=has&&settings.sidecars===null;
 const out=empty?text.slice(0,index)+JSON.stringify(pair)+text.slice(index+4):text.slice(0,index)+insert+text.slice(index);
 if(empty)settings.sidecars=parent;
 Object.assign(parent,pair);
 check(isDeepStrictEqual(parse(out),settings),'无法保留其他设置，未修改。');
 return Buffer.from(out)
}
function run(args,env=process.env){
 const mode=args.join(' ');
 check(['init','install --dry-run','--dry-run','install'].includes(mode)&&args.every(x=>!/\s/.test(x)),
  '请使用 init、install --dry-run 或 install。');
 const exchange=p.join(root,'exchange'),reports=p.join(root,'reports'),local=p.join(root,'routes.local.json');
 directory(root);
 for(const d of [exchange,reports])directory(d,mode==='init');
 if(mode==='init'){
  if(!exists(local))create(local,encode({projectId:'',routes:{
   claude:{recipient:'',model:''},gemini:{recipient:'',model:''}
  }}));
  else bytes(local,8192);
  return '已准备本地目录。请在 routes.local.json 中填写专用项目、两个会话和模型，已有文件均保留。'
 }
 check([env.USERPROFILE,env.ProgramFiles,env.LOCALAPPDATA].every(x=>x&&p.isAbsolute(x)),
  '需要本机 Windows 用户目录和标准 Node.js 安装。');
 const home=p.join(env.USERPROFILE,'.gemini','config'),base=p.join(home,'sidecars'),folder=p.join(base,key);
 const projects=p.join(home,'projects'),config=p.join(home,'config.json');
 const runtime=p.join(env.ProgramFiles,'nodejs','node.exe');
 const app=p.join(env.LOCALAPPDATA,'Programs','antigravity','resources','bin','language_server.exe');
 const source=p.join(root,'hub-sidecar.cjs'),entry=p.join(root,'..','vision-entry.cjs');
 const relay=p.join(root,'..','relay-ag.cjs');
 directory(home);directory(projects);
 if(exists(base))directory(base);
 check(!exists(folder),'同名安装目录已存在，未覆盖。');
 check(exists(runtime)&&plain(runtime).isFile(),'请先在 Program Files 中安装 Node.js。');
 check(exists(app)&&plain(app).isFile(),'未找到当前用户的 Antigravity 桌面客户端。');
 check(exists(entry),'缺少上级目录中的 vision-entry.cjs。');
 check(exists(relay),'缺少上级目录中的 relay-ag.cjs。');
 const twin=p.join(root,'..','twins-bridge.cjs');
 const files=new Map([[source,bytes(source)],[entry,bytes(entry)],[relay,bytes(relay)],[local,bytes(local,8192)]]);
 if(exists(twin))files.set(twin,bytes(twin));
 let binding;
 try{binding=require('./hub-sidecar.cjs')}catch{check(false,'请检查 routes.local.json 中的项目和会话 UUID、模型标识以及连接文件。')}
 const {projectId,routesHash}=binding;
 check(createHash('sha256').update(files.get(local)).digest('hex')===routesHash,'本机路由刚刚变化，请重新运行检查。');
 const projectFile=p.join(projects,projectId+'.json');
 verifyProject(projectFile,exchange);
 const raw=bytes(config,16777216),updated=addEntry(raw,projectId);
 if(mode!=='install')return '预检通过，无写入。请在客户端人工核对两条会话归属和可用模型。';
 const descriptor={command:runtime,args:['relay-ag.cjs'],restart_policy:'never',display_name:'AI Hub Link',
  description:'固定会话与按需新建的多条 Gemini 会话，每 10 分钟合计最多 12 次。'};
 const nonce=randomBytes(8).toString('hex'),backup=config+'.'+key+'.'+nonce+'.bak',tmp=backup+'.tmp';
 const installed=new Map([...files].map(([f,b])=>[p.join(folder,p.basename(f)),b]));
 installed.set(p.join(folder,'binding.json'),Buffer.from(encode({owner,root,project:projectId})));
 installed.set(p.join(folder,'sidecar.json'),Buffer.from(encode(descriptor)));
 const checkSame=(file,data)=>check(bytes(file,16777216).equals(data),'检测到并发修改，已停止。');
 checkSame(config,raw);
 create(backup,raw);checkSame(backup,raw);
 directory(base,true);
 // mkdir and exclusive writes refuse an existing installation, including races.
 fs.mkdirSync(folder,{mode:0o700});
 const created=[];
 let committed=false;
 try{
  directory(folder);
  for(const [file,data] of installed){create(file,data);created.push([file,data])}
  create(tmp,updated);created.push([tmp,updated]);
  for(const [file,data] of [...files,...created])checkSame(file,data);
  directory(exchange);directory(reports);verifyProject(projectFile,exchange);
  checkSame(config,raw);
  fs.renameSync(tmp,config);committed=true;
  checkSame(config,updated)
 }catch(e){
  if(!committed){
   // Remove only our own newly created, still identical files. Never replace a changed config.
   for(const [file,data] of created.reverse())try{checkSame(file,data);fs.unlinkSync(file)}catch{}
   try{directory(folder);fs.rmdirSync(folder)}catch{}
  }
  throw e
 }
 return '已安装 ai-hub-link。配置备份保存在客户端配置目录，文件名为 '+p.basename(backup)+'。请重新打开 Antigravity。'
}
if(require.main===module){
 try{console.log(run(process.argv.slice(2)))}catch(e){
  console.error(e.public?e.message:'未能完成安装，请检查初始化目录、客户端配置和文件权限。'+(e.code||''));
  process.exitCode=1
 }
}
module.exports={run};
