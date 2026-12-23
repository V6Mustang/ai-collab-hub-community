'use strict';
(() => {
 const channels=[
  ['Codex','⌘','可发起 · 可接单','在 Codex 本机项目中打开「AI协作中心」，或在该目录启动 Codex CLI。想从其他项目调用，可勾选下面的可选技能。','https://developers.openai.com/codex/cli/','我先探路。把文件夹交给本机 Codex，剩下的让它逐项核对。'],
  ['Antigravity','Λ','可发起 · 另绑两位成员','在普通本机项目打开安装目录。若要接收任务，另建只含 connector/exchange 的专用项目，按下方说明绑定。','https://antigravity.google/docs/agent-settings/','小克和小星各要一间专用会话。先接面板，再给她们安排座位。'],
  ['Claude Code','✳','本地命令发起端','在安装目录启动 Claude Code，允许当前会话按需运行本机命令。要让面板给 Claude 派单，请另走 Antigravity 绑定。','https://code.claude.com/docs/en/permissions','小克能在终端帮你开门。至于面板里的座位，还得单独给她留。'],
  ['VS Code Copilot','⌁','本地命令发起端','用 VS Code 打开安装目录，检查来源后选本地 Agent 模式。逐条核对终端请求，普通问答模式无法替你执行。','https://code.visualstudio.com/docs/agents/run/approvals','在本机开个 Agent 会话就好。别把整台电脑的权限都交出来。'],
  ['Cursor','◩','需本机终端','在支持本地终端的 Agent 模式打开安装目录。若你的版本仅提供远程会话，就在本机终端用下方命令。','https://cursor.com/docs/agent/terminal','让它在你这台电脑上敲命令。云上的搭档可摸不到本机端口。'],
  ['Gemini CLI','✦','需已有可用授权','仅限仍可使用 Gemini CLI 的账号。在目录内启动本地会话并确认命令。个人账号可优先选 Antigravity。','https://github.com/google-gemini/gemini-cli/discussions/28017','小星在本机终端才找得到我。个人账号用不了旧 CLI，就选 Antigravity。'],
  ['OpenCode','◇','本地命令发起端','在安装目录启动 OpenCode，使用能按次批准 shell 命令的本地会话。只读规划模式请先切到可执行模式。','https://opencode.ai/docs/permissions/','只需要它帮你跑一次检查。遇到权限提示，先看清要做什么。'],
  ['其他客户端','…','需本机终端','客户端需能读取本文件夹、执行 Windows 本机 Node 命令并访问本机端口。仅网页问答的客户端请改用手动启动。','','有本机终端就能试。遇到纯聊天窗口，本龙也不能隔空替你敲键盘。']
 ];
 const $=id=>document.getElementById(id);
 const disk=location.protocol==='file:';
 const base=disk?'http://127.0.0.1:48733/':location.origin+'/';
 $('roles').href=base+'#personas';$('work').href=base+'#new';
 const buttons=[];
 let current=0,tip=0;
 const initial=$('speech').textContent;
 function promptFor(){
  const name=channels[current][0];
  let s='请在当前 Windows 本机用'+(name==='其他客户端'?'这个客户端':' '+name+' ')+'接入 AI 协作中心。先确认已打开含 connect.cjs 的解压目录，阅读 AGENTS.md 的首次接入段。检查 node -v 至少为 24，运行 node connect.cjs --check。仅在 ok 为 true 且 online 为 false 时运行 node connect.cjs --start。失败就停下说明原因。回报版本、面板链接和各成员在线状态。不要读聊天、发送任务、关闭服务或修改权限。';
  if($('opt').checked&&current===0)s+=' 如果面板在线，请运行 node install-skill.cjs --check。仅当状态为 ready 且我确认安装后才执行 node install-skill.cjs --install。已有技能不要覆盖。';
  if($('opt').checked&&current===1)s+=' 面板在线后，阅读 connector/README.md。请先解释专用目录和绑定方式，等我确认再运行 node connector/installer.cjs init。只指导我在本机填写，不代填或输出会话编号，不安装连接。';
  $('prompt').value=s;
  $('prompt').style.height='auto';
  $('prompt').style.height=($('prompt').scrollHeight+5)+'px';
  $('copyNote').className='';
  $('copyNote').textContent=$('opt').checked?'包含额外步骤，需另行确认。':'只检查连接和启动面板，不派发任务。';
 }
 function choose(i,first=false){
  current=i;
  buttons.forEach((btn,n)=>btn.setAttribute('aria-pressed',String(n===i)));
  const [name,,label,how,docs,quote]=channels[i];
  $('clientName').textContent=name;$('kind').textContent=label;$('how').textContent=how;
  $('speech').textContent=first?initial:quote;
  $('docs').hidden=!docs;if(docs)$('docs').href=docs;else $('docs').removeAttribute('href');
  $('extra').hidden=i>1;$('opt').checked=false;
  $('optText').textContent=i===0?'也帮我准备跨聊天调用的 Codex 技能（可选）':'还想让 Claude 和 Gemini 在面板接单，带我准备专用连接（可选）';
  promptFor()
 }
 channels.forEach(([name,icon],i)=>{
  const b=document.createElement('button'),mark=document.createElement('span');
  b.type='button';b.className='tone'+i;mark.className='sigil';mark.textContent=icon;
  mark.setAttribute('aria-hidden','true');b.append(mark,document.createTextNode(name));
  b.addEventListener('click',()=>choose(i));buttons.push(b);$('clients').append(b)
 });
 $('opt').addEventListener('change',promptFor);
 choose(0,true);
 $('copy').addEventListener('click',async()=>{
  const field=$('prompt'),s=field.value;
  let copied=false;
  try{await navigator.clipboard.writeText(s);copied=true}catch{
   field.focus();field.select();try{copied=document.execCommand('copy')}catch{}
  }
  if(field.value!==s)return;
  $('copyNote').className=copied?'ok':'';
  $('copyNote').textContent=copied?'已复制，粘贴到 '+channels[current][0]+' 的本机对话。':'文字已选中，请按 Ctrl+C 复制。';
  $('speech').textContent=copied?'拿好。把这段贴过去，等它回报版本号。复制完还不算连上哦。':'这次浏览器没借我剪贴板。按 Ctrl+C，剩下的你来。'
 });
 if(window.PetArt){
  const art=window.PetArt.draw('codex','guide');
  $('art').innerHTML=disk?art.replaceAll('href="/codex.png"','href="avatars/white-dragon.png"').replace(/href="\/(costume|sleeves)\.png"/g,'href="avatars/$1.png"'):art;
  $('dragon').addEventListener('click',()=>{
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)window.PetArt.respond($('dragon'));
   const tips=['摸到硬壳了？刚叠的甲。接入测试可不用花模型额度。','先看版本，再看成员。要我作证？让它把检测结果带回来。','想见大肥鱼？进「角色与人设」点「加入桌宠」，我给她留个位。'];
   $('speech').textContent=tips[tip++%tips.length]
  })
 }
 async function refresh(){
  $('refresh').disabled=true;
  try{
   const r=await fetch('/api/onboarding',{headers:{'X-AI-Hub-Panel':'2'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)throw Error('status');
   const state=await r.json();
   $('badge').textContent='本机面板已启动';
   $('result').textContent=['Codex','Claude','Gemini'].map(n=>n+(state[n.toLowerCase()]?.online===true?' 在线':' 未连接')).join('　')
  }catch{$('badge').textContent='未确认连接';$('result').textContent='请检查后台是否运行，再点重新检查。'}
  finally{$('refresh').disabled=false}
 }
 if(!disk){
  try{localStorage.setItem('ai-hub:intro:1','read')}catch{}
  $('manual').hidden=true;$('check').hidden=false;
  $('refresh').addEventListener('click',refresh);void refresh()
 }
})();
