'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {inflateRawSync,crc32}=require('node:zlib');
const {createHash}=require('node:crypto');
const {build,manifest}=require('./package.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const expect=[
 'town-assets.cjs','town-desk.cjs','town-log.cjs','town-handoff.cjs','town-local.cjs','town-link.cjs','town-setup.cjs','town-agy.cjs','town-go.cjs','town-delivery.cjs','打开协作小镇.exe','00-先打开小镇.txt',
 '快速开始.html','TOWN_START.md','CLAUDE.md','GEMINI.md',
  'town/notebook.mjs','town/chronicle.mjs','town/seal.mjs','town/desk.mjs',
  'town/square.mjs','town/board.mjs','town/bulletin.mjs','town/feedback.mjs','town/labels.mjs','town/controls.mjs',
  'town/entry.js','town/entry.css','town/progress.mjs','town/watch.mjs','town/watch.css','town/math.mjs',
  'town/mesh.mjs','town/batches.mjs','town/grid.mjs','town/story.mjs','town/camera.mjs','town/terrain.mjs',
  'town/models.mjs','town/residents.mjs','town/craft.mjs','town/village.mjs','town/interiors.mjs','town/render.mjs',
  'town/paper/idle0.webp','town/paper/idle1.webp','town/paper/idle2.webp','town/paper/idle3.webp',
  'town/paper/working0.webp','town/paper/working1.webp','town/paper/working2.webp','town/paper/working3.webp',
  'town/paper/working4.webp','town/paper/working5.webp','town/paper/done0.webp','town/paper/done1.webp',
  'town/paper/shut0.webp','town/paper/focus0.webp','town/paper/front0.webp','town/paper/front1.webp',
  'town/paper/front2.webp','town/paper/front3.webp','town/paper/front4.webp','town/paper/front5.webp',
  'town/paper/front6.webp','town/paper/front7.webp','town/paper/rear0.webp','town/paper/rear1.webp',
  'town/paper/rear2.webp','town/paper/rear3.webp','town/paper/rear4.webp','town/paper/rear5.webp',
  'town/paper/rear6.webp','town/paper/rear7.webp',
 'Start Here.html','Start Hub.cmd','Stop Hub.cmd','locale.js','strings-en.js','messages-en.js','cli-en.cjs','AGENTS.en.md','USER_GUIDE.en.md','ARTWORK.en.md','REFERENCE.en.md','MCP.en.md','connector/README.en.md','skills/ai-collab-hub/SKILL.en.md',
 'agent-cli.cjs','hub.cmd','mcp.cjs','schema.cjs','MCP.md','接口参考.md','LICENSE','ARTWORK.md','第一次使用.html','welcome.css','welcome.js','entry.js','connect.cjs','install-skill.cjs',
 'skills/ai-collab-hub/SKILL.md','skills/ai-collab-hub/agents/openai.yaml','skills/ai-collab-hub/scripts/hub.cjs',
 'chat-room.cjs','chat-context.cjs','chat-ui.js','chat.css','autonomy.cjs','auto-actions.cjs','auto-files.cjs','web-search.cjs','research.cjs','auto-ui.js','auto.css','auto-cli.cjs',
 'spaces.cjs','review.cjs','workspace.cjs','marks.cjs','canvas.css','canvas.js','studio.css','studio.js',
 'pet-state.js','pet-art.js','pet-parts.js','pets.js','pets.css','pet-motion.css',
 'personas.cjs','crown.js','crown.css','rice.js','rice.css','avatars/gemini-base.png','avatars/rice-a3.png','avatars/rice-a3-base.png','avatars/rice-a3-trim.png','avatars/rice-book.png',
 'relay.cjs','relay-store.cjs','relay-ag.cjs','relay-cli.cjs','relay-codex.cjs',
 'relay-upload.js','relay-ui.js','relay-ui.css','png-upload.js',
 'harness.cjs','harness-ui.js','harness-ui.css','native-artifact.cjs',
 'AGENTS.md','ag.cjs','avatars/claude-amber.png','avatars/costume.png','avatars/sleeves.png','avatars/gemini.png','avatars/white-dragon.png',
 'harbor.jpg','brand.svg','codex-peer.cjs','codex.cjs','connector/README.md','connector/hub-sidecar.cjs',
 'connector/installer.cjs','files.cjs','full-read.cjs','usage.cjs','workbench.js','workbench.css','twins.cjs','twins-cli.cjs','twins-driver.cjs','twins-bridge.cjs','twins-ui.js','twins-ui.css','sessions.cjs','sessions-store.cjs','session-files.cjs','CHANGELOG.md','sessions-steps.cjs','sessions-codex.cjs','sessions-cli.cjs','mcp-sessions.cjs','sessions-ui.js','sessions-ui.css','attention.cjs','connection-alerts.js','connection-alerts.css','hub.cjs','image-stage.cjs','index.html','launcher.cjs',
 'panel.css','panel.js','queue.cjs','local-rename.cjs','v2.cjs','vision-entry.cjs','停止协作中心.cmd','启动协作中心.cmd','简明使用说明.md'
].sort();
const archiveName='AI-Collab-Hub-v2.8.4-Town-Windows.zip';
const previousNames=['AI协作中心_V2.2.4_桌宠统一画风版.zip','AI协作中心_V2.2.3_完整发尾版.zip','AI协作中心_V2.2.2_白米饭桌宠版.zip','AI协作中心_V2.1_通用版.zip','AI协作中心_V2.1.1_桌宠版.zip','AI协作中心_V2.1.2_原画桌宠版.zip','AI协作中心_V2.1.3_原画桌宠版.zip','AI协作中心_V2.1.4_原画桌宠版.zip','AI协作中心_V2.1.5_原画桌宠版.zip'];
function fixture(t){
 const parent=fs.realpathSync.native(os.tmpdir());
 const temp=fs.mkdtempSync(path.join(parent,'ai-release-'));
 t.after(()=>{
  assert.equal(path.dirname(temp),parent);
  assert.match(path.basename(temp),/^ai-release-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(temp),temp);
  fs.rmSync(temp,{recursive:true,force:true});
 });
 const root=path.join(temp,'临时 发行目录');
 const file=name=>path.join(root,name);
 const put=(name,value)=>{
  fs.mkdirSync(path.dirname(file(name)),{recursive:true});
  fs.writeFileSync(file(name),value);
 };
 for(const name of expect){
  const content=/\.(png|jpg|webp|exe)$/.test(name)?fs.readFileSync(path.join(__dirname,name)):
    '中文示例 '+name+' / NoLogo / http://127.0.0.1:48733/\n';
  put(name,content);
 }
 return {root,file,put,out:file(archiveName)};
}
function inspectZIP(b,file){
 const end=b.length-22;
 assert.equal(b.readUInt32LE(end),0x06054b50);
 const count=b.readUInt16LE(end+10);
 assert.equal(count,expect.length);
 let c=b.readUInt32LE(end+16),n=0;
 assert.equal(b.readUInt32LE(end+12)+c,end);
 assert.equal(b.readUInt16LE(end+20),0);
 for(const name of manifest){
  assert.equal(b.readUInt32LE(c),0x02014b50);
  assert.equal(b.readUInt32LE(c+42),n);
  assert.equal(b.readUInt32LE(n),0x04034b50);
  assert.deepEqual(b.subarray(n+4,n+30),b.subarray(c+6,c+32));
  assert.equal(b.readUInt16LE(n+6),0x800);
  const length=b.readUInt16LE(n+26);
  assert.equal(b.toString('utf8',n+30,n+30+length),'AI协作中心/'+name);
  assert.equal(b.toString('utf8',c+46,c+46+length),'AI协作中心/'+name);
  assert.equal(b.readUInt16LE(n+28),0);
  assert.equal(b.readUInt16LE(c+32),0);
  const start=n+30+length,method=b.readUInt16LE(n+8);
  const data=b.subarray(start,start+b.readUInt32LE(n+18));
  assert([0,8].includes(method));
  const raw=method===0?data:inflateRawSync(data);
  assert.equal(sha(raw),sha(fs.readFileSync(file(name))));
  assert.equal(b.readUInt32LE(n+14),crc32(raw));
  assert.equal(b.readUInt32LE(n+22),raw.length);
  n=start+data.length;c+=46+length;
 }
 assert.equal(n,b.readUInt32LE(end+16));assert.equal(c,end);
}
test('strict allowlist, deterministic UTF-8 ZIP with one root and no personal state',t=>{
 const {put,root,file,out}=fixture(t);
 assert.deepEqual([...manifest].sort(),expect);
 const {modules,illustrations}=require('./town-assets.cjs');
 assert.deepEqual(manifest.filter(n=>n.startsWith('town/')).sort(),[...modules,...illustrations].sort(),'town service and distribution must contain the same reviewed assets');
 for(const name of previousNames)put(name,'original-release '+name);
 for(const name of ['skills/ai-collab-hub/hub.local.json','skills/ai-collab-hub/secret.txt','data/tasks/private.json','data/files/image.png','connector/routes.local.json',
  '主Agent工作区/home/codex/w-abcdef0123456789/private.zip','data/persona.json','connector/exchange/input.json',
  'connector/exchange/output/report.md','build-whale.cjs','大肥鱼_动作与拆件.html','relay-store.test.cjs',
  'connector/connector.test.cjs','connector/秘密.md','connector/backup.zip','avatars/private.png',
  'AGENTS.local.json','hub.test.cjs','package.cjs','package.test.cjs','upgrade.cjs','原版.zip',
  '其他.cmd','图书馆任务简报.md','.git/config'])put(name,'SENSITIVE-FIXTURE-EXCLUDED');
 const dry=build(root,{checkOnly:true});
 assert(!fs.existsSync(out));assert.equal(dry.count,expect.length);
 const result=build(root);
 assert.equal(result.filename,archiveName);
 assert.equal(result.sha256,dry.sha256);
 const b=fs.readFileSync(out);assert.equal(result.sha256,sha(b));assert.equal(result.size,b.length);
 inspectZIP(b,file);
 assert.throws(()=>build(root),/同名 ZIP/);
 assert.equal(build(root,{replace:true}).sha256,result.sha256);
 for(const name of previousNames)assert.equal(fs.readFileSync(file(name),'utf8'),'original-release '+name);
 assert.deepEqual(fs.readdirSync(root).filter(n=>n.endsWith('.tmp')),[]);
});
test('Windows .NET independently reads the complete archive including Chinese names',{
 skip:process.platform!=='win32'
},t=>{
 const {root,out,file}=fixture(t);build(root);
 const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const code=[
  "$ErrorActionPreference='Stop'",
  '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
  'Add-Type -AssemblyName System.IO.Compression.FileSystem',
  '$a=[System.IO.Compression.ZipFile]::OpenRead($env:TEST_BUNDLE_FILE)',
  'try { foreach($entry in $a.Entries) {',
  '  $s=$entry.Open(); $hasher=[System.Security.Cryptography.SHA256]::Create()',
  '  try { $entry.FullName+"|"+([System.BitConverter]::ToString($hasher.ComputeHash($s))).Replace("-","") } finally { $s.Dispose(); $hasher.Dispose() }',
  '} } finally { $a.Dispose() }'
 ].join('\n');
 const output=execFileSync(shell,['-NoLogo','-NonInteractive','-NoProfile','-Command',code],
  {windowsHide:true,timeout:20000,encoding:'utf8',env:{...process.env,TEST_BUNDLE_FILE:out}});
 assert.deepEqual(output.trim().split(/\r?\n/).sort(),expect.map(n=>
  'AI协作中心/'+n+'|'+sha(fs.readFileSync(file(n))).toUpperCase()).sort());
});
test('private markers stop release without logging their values or replacing an existing ZIP',t=>{
 const {root,put,file,out}=fixture(t);
 put(archiveName,'existing');
 const cases=[
  ['private-hub-fixture','旧项目标识'],['internal-project-name','旧项目标识'],
  ['C:\\Users\\Private\\report','本机绝对路径'],['file:///D:/Projects','本机绝对路径'],
  ['D%3A%5CUsers%5CPrivate','本机绝对路径'],['/Users/private/secret','本机绝对路径'],
  ['12345678-1111-2222-3333-123456789abc','会话或资源编号'],
  ['t-abcdef0123456789','会话或资源编号'],['f'.repeat(64),'密钥或令牌'],
  ['w-abcdef0123456789','会话或资源编号'],['p-abcdef0123456789','会话或资源编号'],
  ['sk-proj-DEMO1234567890123','密钥或令牌'],['Bearer TEST_FREE_0000','密钥或令牌'],
  ['{"access_token":"private-demo"}','固定凭据'],['const apiKey="private-fixture"','固定凭据'],
  ['ABCDEF~1','本机用户名'],[Buffer.from([255,254]),'UTF-8'],['hidden\0text','普通文本']
 ];
 if(os.userInfo().username.length>=4)cases.push([os.userInfo().username,'本机用户名']);
 for(const [marker,rule] of cases){
  put('connector/README.md',marker);
  assert.throws(()=>build(root,{replace:true}),e=>e.message.includes('connector/README.md')&&
    e.message.includes(rule)&&!e.message.includes(String(marker)));
  assert.equal(fs.readFileSync(out,'utf8'),'existing');
 }
 put('connector/README.md','通用说明');
 fs.appendFileSync(file('打开协作小镇.exe'),'unreviewed build');
 assert.throws(()=>build(root,{replace:true}),/小镇启动器校验失败/);
 put('打开协作小镇.exe',fs.readFileSync(path.join(__dirname,'打开协作小镇.exe')));
 fs.appendFileSync(file('avatars/gemini.png'),'do not distribute');
 assert.throws(()=>build(root,{replace:true}),/头像校验失败/);
 assert.equal(fs.readFileSync(out,'utf8'),'existing');
});
test('missing mandatory files, hard links and linked folders are refused',t=>{
 const {root,file,put,out}=fixture(t);
 fs.unlinkSync(file('launcher.cjs'));
 assert.throws(()=>build(root),/launcher.cjs/);
 fs.linkSync(file('hub.cjs'),file('launcher.cjs'));
 assert.throws(()=>build(root),/不接受链接/);
 fs.unlinkSync(file('launcher.cjs'));put('launcher.cjs','safe');
 // Simulate a junction without needing the Windows symlink privilege.
 const stat=fs.lstatSync;
 t.mock.method(fs,'lstatSync',(p,...args)=>p===file('connector')?
   {isDirectory:()=>true,isSymbolicLink:()=>true}:stat(p,...args));
 assert.throws(()=>build(root),/链接目录/);
 assert(!fs.existsSync(out));
});

test('current build has an update entry linked from both user and agent guides',()=>{
 const readDoc=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
 const version=readDoc('index.html').match(/<title>AI 协作中心 V([\d.]+)<\/title>/)?.[1];
 assert.ok(version,'version missing from title');
 const log=readDoc('CHANGELOG.md'),entry=log.split(/^## /m)[1];
 assert.equal(entry?.split(/\s/)[0],'V'+version,'update CHANGELOG.md for this build');
 assert.match(entry,/^[-*] \S/m,'describe what changed in this version');
 for(const name of ['简明使用说明.md','USER_GUIDE.en.md','AGENTS.md','AGENTS.en.md']){
  assert.ok(readDoc(name).includes('](./CHANGELOG.md)'),name);
 }
});
