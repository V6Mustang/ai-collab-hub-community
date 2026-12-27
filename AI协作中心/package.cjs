'use strict';
// Release builder, never bundled. Node 24+, no dependencies or network.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash,randomBytes}=require('node:crypto');
const {crc32,deflateRawSync}=require('node:zlib');
const filename='AI-Collab-Hub-v2.8.4-Town-Windows.zip';
const prefix='AI协作中心/';
const sha=b=>createHash('sha256').update(b).digest('hex');
// Keep verified artwork byte-for-byte, including its embedded provenance credentials.
const avatars=new Map([
 ['harbor.jpg','a6f2258acb84dca4b54ef833581044000c99f4e560f0a85e656e07b0a5453b2f'],
 ['avatars/rice-a3.png','7f57b4ccd84df6ce8c92531a84acfa0d3f20031f87f641aa4e5a2e84f859c2f7'],
 ['avatars/rice-a3-base.png','8297256b33582d541964bf54eee0b85cab59de814283cebd01ecc42ac04fb35a'],
 ['avatars/rice-a3-trim.png','eaf1f8fd3f0835ddac206ba08ab70fb94152d64aeb943f7b86b25051cabcb6f6'],
 ['avatars/rice-book.png','3e6b0e9a8ba688f3bb7e2fcc3b001ad34a9210c969c6fa64ee14a1b37417372e'],
 ['avatars/white-dragon.png','03fecb9a10c3aa58f0adc0b7e6b75d895b8d6eb28f64d0f711ba58e24cf526e1'],
 ['town/paper/done0.webp','edb630573684a6e74be1a0ba1c4371d66f31e375920fea6ee32069b2cde52675'],
 ['town/paper/done1.webp','7be572e9af74402293a9d8e2dc57d3dabac42fbf9ae788308e3bcd76bee68457'],
 ['town/paper/focus0.webp','22c6b405523bb2d7fdb7ef3dcdb94cc63d310026c9b53d2eca7efeb8be7e5d11'],
 ['town/paper/front0.webp','318c3360eb179a5471300feee70fc42b5b64c56858a08566866cd955f60a4a2a'],
 ['town/paper/front1.webp','ec17b2931cb6b7d6ce2083529d3679cc4526facb7184bd1256866c2a5896d2dc'],
 ['town/paper/front2.webp','21f283df31bc936281b692ef60b786eb230c943b2348f0b0a59827bbc576626b'],
 ['town/paper/front3.webp','cac0a20c31be9f770d83246a4d30c0c88a35f378cca4ff4cddcee8a0d5eeefdf'],
 ['town/paper/front4.webp','8da9d83c6ced7780457021a134a1a11c0b9c1125b075f05c22bb3650baee9233'],
 ['town/paper/front5.webp','c87f4828f8f9117272694dd2b5df61ae4116f2dbbff8e7d79f8c056dd3c6f4eb'],
 ['town/paper/front6.webp','dfb175884db9a4acdde80f18dac428b726c81355a7947f73c705677b82c4cfda'],
 ['town/paper/front7.webp','af443d28435040812ca2d20f9af0bdf5f130c167f093f7add20a0e39e7926220'],
 ['town/paper/idle0.webp','17d55e2295b80a2482213d5b1b040550ae94b0b27def889e57aa39953bd5e6fd'],
 ['town/paper/idle1.webp','34afec93b94800eb75560fa9a304a65685a63dcaae3a9139668c9678bbdebdc4'],
 ['town/paper/idle2.webp','a8f79133a65bef55175b44000020c0431921e5e162029e378fd74546023a1989'],
 ['town/paper/idle3.webp','405fb3497862858ed3702567e1510b93c7bcbbf6edda385d03da34f0360adc3e'],
 ['town/paper/rear0.webp','8eddf9a3f82e46d02b1c99ef2edffa9097087f960da33b10844f27d77d4f3212'],
 ['town/paper/rear1.webp','a16756467a48be71466e096dcbdad8e9d5b78584d45688605364089b82245e8c'],
 ['town/paper/rear2.webp','89edb09749fbdae7a92ffae0c15210dd5c556351053e708d807b854e1627e103'],
 ['town/paper/rear3.webp','f8e01b4ae84a275589789a6e1c3265623e2a930ec5c9c0bc96930c91ad86518a'],
 ['town/paper/rear4.webp','0fb062b78c9701f031192a2e3112ede1bbd693a8a90467f05d1e64ca010798db'],
 ['town/paper/rear5.webp','1aae60f12605abc1c21d81f5bccf866866acdbce15e7ca6cb719985c00830aa2'],
 ['town/paper/rear6.webp','e7c72eb8be57b6b323d6a7ad0d90f87201f80171e9cfbf0efedf21547bf46831'],
 ['town/paper/rear7.webp','83b698994b9516544c57b8c9b0408c5756c9e6cebdff9eaf9f8a42cd76d8c2a2'],
 ['town/paper/shut0.webp','e97f5cc8b77bd902a777df9b1da4bb9d094728fe8dbdac3576e3c8cf4d7b06b4'],
 ['town/paper/working0.webp','70ad275d9959bb176da89f9748df160056ac4dd33c1fcf5694eb40b9d48d2770'],
 ['town/paper/working1.webp','c34bd0ecaff81476bb471846b3914c6e75d0132f0456583b6c00ab9c234c281c'],
 ['town/paper/working2.webp','67e4c1da2cfe5f9ee141b959b507b6f1772401d8ba8fd5a0bb84cd2f3b25870b'],
 ['town/paper/working3.webp','5c1a36b7e7be3a0209d26a99ab28357e69aecf0f7bfc7554c8faf46a19fb9574'],
 ['town/paper/working4.webp','6cbe70876162d7b8303bbed35118eecbbe94843010337e9f59305cbc46365292'],
 ['town/paper/working5.webp','197fc0b2359d3c8bc65ab8252d313d4909aca6ef5553122a264c695f5c9d31f1'],
 ['avatars/claude-amber.png','d04f5da1331cbec71c93ec4e469a4d6bf2bccb142353c05953d24d89d30272e0'],
 ['avatars/gemini.png','84157755d2f2651b86b0f978cd020b5dfbd71f077e6c28d8a336d51b0bb9d381'],
 ['avatars/gemini-base.png','6c2f9a6e24c369fb3b2f9b3a6244aed3f1d79486aa6ce5511d1f3ddfc879a9f3'],
 ['avatars/costume.png','1b7b25c36b7ee467010b09c461dfbd1326045bc50f920ef42f8a5596df3f43dc'],
 ['avatars/sleeves.png','3cede2fb61ad39e97a8bd306545a113e917596ca3cc86e81e97e3c6d6fa8a41b']
]);
// No glob, directory traversal, "include everything except", or user-provided manifest.
const manifest=Object.freeze([
 'town-assets.cjs','town-desk.cjs','town-log.cjs','town-handoff.cjs','town-local.cjs','town-link.cjs','town-setup.cjs','town-agy.cjs','town-go.cjs','town-delivery.cjs','打开协作小镇.exe','00-先打开小镇.txt',
 '快速开始.html','TOWN_START.md','CLAUDE.md','GEMINI.md',
  'town/notebook.mjs','town/chronicle.mjs','town/seal.mjs','town/desk.mjs',
  'town/square.mjs','town/board.mjs','town/bulletin.mjs','town/feedback.mjs','town/labels.mjs','town/controls.mjs',
  'town/entry.js','town/entry.css','town/progress.mjs','town/watch.mjs','town/watch.css','town/math.mjs',
  'town/mesh.mjs','town/batches.mjs','town/grid.mjs','town/story.mjs','town/camera.mjs','town/terrain.mjs',
  'town/models.mjs','town/residents.mjs','town/craft.mjs','town/village.mjs','town/interiors.mjs','town/render.mjs',
 'Start Here.html','Start Hub.cmd','Stop Hub.cmd','locale.js','strings-en.js','messages-en.js','cli-en.cjs','AGENTS.en.md','USER_GUIDE.en.md','ARTWORK.en.md','REFERENCE.en.md','MCP.en.md','connector/README.en.md','skills/ai-collab-hub/SKILL.en.md',
 'agent-cli.cjs','hub.cmd','mcp.cjs','schema.cjs','MCP.md','接口参考.md','LICENSE','ARTWORK.md','第一次使用.html','welcome.css','welcome.js','entry.js','connect.cjs','install-skill.cjs',
 'skills/ai-collab-hub/SKILL.md','skills/ai-collab-hub/agents/openai.yaml','skills/ai-collab-hub/scripts/hub.cjs',
 'chat-room.cjs','chat-context.cjs','chat-ui.js','chat.css','autonomy.cjs','auto-actions.cjs','auto-files.cjs','web-search.cjs','research.cjs','auto-ui.js','auto.css','auto-cli.cjs',
 'spaces.cjs','review.cjs','workspace.cjs','marks.cjs','canvas.css','canvas.js','studio.css','studio.js',
 'pet-state.js','pet-art.js','pet-parts.js','pets.js','pets.css','pet-motion.css',
 'personas.cjs','crown.js','crown.css','rice.js','rice.css',
 'relay.cjs','relay-store.cjs','relay-ag.cjs','relay-cli.cjs','relay-codex.cjs',
 'relay-upload.js','relay-ui.js','relay-ui.css','png-upload.js',
 'harness.cjs','harness-ui.js','harness-ui.css','native-artifact.cjs',
 'hub.cjs','queue.cjs','local-rename.cjs','codex-peer.cjs','codex.cjs','ag.cjs','files.cjs','full-read.cjs','usage.cjs','workbench.js','workbench.css','twins.cjs','twins-cli.cjs','twins-driver.cjs','twins-bridge.cjs','twins-ui.js','twins-ui.css','sessions.cjs','sessions-store.cjs','session-files.cjs','CHANGELOG.md','sessions-steps.cjs','sessions-codex.cjs','sessions-cli.cjs','mcp-sessions.cjs','sessions-ui.js','sessions-ui.css','attention.cjs','connection-alerts.js','connection-alerts.css','image-stage.cjs',
 'v2.cjs','launcher.cjs','vision-entry.cjs','index.html','panel.js','panel.css','brand.svg',
 '启动协作中心.cmd','停止协作中心.cmd','简明使用说明.md','AGENTS.md',
 'connector/installer.cjs','connector/hub-sidecar.cjs','connector/README.md',...avatars.keys()
]);
const canonical=p=>process.platform==='win32'?path.resolve(p).toLowerCase():path.resolve(p);
function ordinaryDirectory(dir){
 const s=fs.lstatSync(dir);
 if(!s.isDirectory()||s.isSymbolicLink()||canonical(dir)!==canonical(fs.realpathSync.native(dir)))
  throw Error('不接受链接目录');
}
function read(root,name){
 const file=path.join(root,name);
 ordinaryDirectory(path.dirname(file));
 const s=fs.lstatSync(file);
 if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size<1||s.size>(avatars.has(name)?8:2)*1024*1024)
  throw Error('需要普通非空文件，不接受链接或超大文件');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{
  const before=fs.fstatSync(fd);
  if(before.ino!==s.ino||before.dev!==s.dev||before.size!==s.size||before.nlink!==1)throw Error('文件已变更');
  const bytes=fs.readFileSync(fd);
  if(bytes.length!==s.size||fs.fstatSync(fd).mtimeMs!==s.mtimeMs)throw Error('打包时文件已变更');
  return bytes;
 }finally{fs.closeSync(fd)}
}
const users=[os.userInfo().username,process.env.USERNAME,path.basename(os.homedir()),
 path.basename(process.env.USERPROFILE||'')].filter(Boolean).map(s=>s.normalize('NFKC').toLowerCase());
const rules=[
 ['旧项目标识',/(?<!l)ogo|private-hub-fixture|internal-project-name|\d{2}_AI协作中心|\d{2}_协作中心发布/i],
 ['本机绝对路径',/(?<![a-z0-9])(?:[a-z]:[\\/]|file:\/{2,}|\/(?:Users|home|private|mnt|tmp|var|etc|usr|opt|Volumes)\/)|(?<![:\\/\w])(?:\\\\|\/\/)[a-z0-9_.-]+[\\/][.$\w-]/i],
 ['会话或资源编号',/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}|\b[trfpw]-[a-f\d]{16}\b/i],
 ['密钥或令牌',/-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----|\b(?:sk-(?:proj-|ant-)?|tvly-|github_pat_|gh[pousr]_|xox[baprs]-|AIza|AKIA)[\w-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\bBearer\s+[a-z\d._~+/-]{8,}|\b[a-f\d]{32,}\b/i],
 ['固定凭据',/(?:api[_-]?key|access[_-]?key|token|secret|password|authorization|credential|cookie)["']?\s*[:=]\s*(?:["'`][^"'`\r\n]+["'`]|[a-z0-9_-]{18,}(?=[\s,;}]))/i]
];
function inspect(name,bytes){
 if(name==='打开协作小镇.exe')return sha(bytes)==='54e95ecd241ddf8d17933c2dc1126bbdffa5c8a01c40a78ac5c34fce9e8efd09'?[]:['小镇启动器校验失败'];
 if(avatars.has(name))return sha(bytes)===avatars.get(name)?[]:['头像校验失败，请先人工审核来源'];
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 catch{return ['不是有效的 UTF-8 文本']}
 if(!text.trim()||text.includes('\0'))return ['不是普通文本'];
 // Recognise pasted URLs with percent-encoded private locations as well as plain text.
 const norm=text.normalize('NFKC');
 const decoded=norm.replace(/(?:%[0-9a-f]{2})+/ig,s=>{try{return decodeURIComponent(s)}catch{return s}});
 const content=norm+'\n'+decoded;
 const hits=rules.filter(([,re])=>re.test(content)).map(([type])=>type);
 const lower=content.toLowerCase();
 if(users.some(s=>s.length>=4&&lower.includes(s))||/\b[a-z0-9]{5,6}~\d\b/i.test(content))hits.push('本机用户名');
 return hits;
}

// Deterministic classic ZIP. The fixed, size-limited manifest is far below ZIP64 limits.
// Names use UTF-8 and forward slashes. Exclude file timestamps, comments and extra fields.
function zip(entries){
 const data=[],directory=[];
 let offset=0;
 for(const [name,raw] of entries){
  const key=Buffer.from(prefix+name);
  const compressed=avatars.has(name)?raw:deflateRawSync(raw,{level:9});
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20,4);
  local.writeUInt16LE(0x800,6);
  local.writeUInt16LE(compressed===raw?0:8,8);
  local.writeUInt16LE(0x21,12); // 1980-01-01
  local.writeUInt32LE(crc32(raw),14);
  local.writeUInt32LE(compressed.length,18);
  local.writeUInt32LE(raw.length,22);
  local.writeUInt16LE(key.length,26);
  const central=Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20,4);
  local.copy(central,6,4,30);
  central.writeUInt32LE(offset,42);
  data.push(local,key,compressed);
  directory.push(central,key);
  offset+=local.length+key.length+compressed.length;
 }
 const index=Buffer.concat(directory),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50);
 end.writeUInt16LE(entries.length,8);
 end.writeUInt16LE(entries.length,10);
 end.writeUInt32LE(index.length,12);
 end.writeUInt32LE(offset,16);
 return Buffer.concat([...data,index,end]);
}
function build(root=__dirname,{checkOnly=false,replace=false}={}){
 root=path.resolve(root);
 ordinaryDirectory(root);
 const entries=[],problems=[];
 for(const name of manifest){
  try{
   const bytes=read(root,name),hits=inspect(name,bytes);
   if(hits.length)problems.push(name+' / '+hits.join('、'));
   else entries.push([name,bytes]);
  }catch(e){problems.push(name+' / '+(e.code?'文件缺失或不可读':e.message))}
 }
 if(problems.length)throw Error('未打包，请核实以下文件\n'+problems.join('\n'));
 const bytes=zip(entries),dest=path.join(root,filename);
 if(!checkOnly){
  const existing=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(existing&&(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1))
   throw Error('输出位置不是普通文件，未覆盖。');
  if(existing&&!replace)throw Error('同名 ZIP 已存在。确需覆盖时运行 node package.cjs --replace。');
  const tmp=dest+'.'+randomBytes(8).toString('hex')+'.tmp';
  const fd=fs.openSync(tmp,'wx',0o600);
  try{
   try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   fs.renameSync(tmp,dest);
  }catch(e){try{fs.unlinkSync(tmp)}catch{}throw e}
 }
 return {checkOnly,filename,count:entries.length,size:bytes.length,sha256:sha(bytes)};
}
module.exports={build,manifest};
if(require.main===module){
 const args=process.argv.slice(2);
 try{
  if(args.length>1||(args.length&&!['--check','--replace'].includes(args[0])))
   throw Error('用法为 node package.cjs [--check | --replace]');
  console.log(JSON.stringify(build(__dirname,{checkOnly:args[0]==='--check',replace:args[0]==='--replace'}),null,2));
 }catch(e){console.error(e.code?'打包失败，请检查读写权限及磁盘空间。':e.message);process.exitCode=1}
}
