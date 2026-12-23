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
 const locale=window.HubLocale;
 const en=locale?.en===true;
 const t=(zh,english)=>en?english:zh;
 if(en){
  document.documentElement.lang='en';
  for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en;
  for(const el of document.querySelectorAll('[data-en-label]'))el.setAttribute('aria-label',el.dataset.enLabel);
  for(const el of document.querySelectorAll('[data-content]'))el.hidden=el.dataset.content!=='en';
 }
 if(locale?.switchTo){
  const button=$('guideLang');
  button.hidden=false;
  button.lang=en?'zh-CN':'en';
  button.textContent=t('English','中文');
  button.addEventListener('click',()=>locale.switchTo(en?'zh':'en'));
 }
 if(en){
  const tips=[
   ['Start and receive tasks','Open the extracted folder in a local Codex project, or start Codex CLI there. For access from other projects, see the optional skill below.','Let me scout ahead. Open the folder in Codex and we’ll check the setup together.'],
   ['Start here, bind members separately','Open the extracted folder in a regular local project. To receive tasks, create a separate project containing only connector/exchange. See the steps below.','Claude and Gemini each need a dedicated chat. Let’s start the hub first.'],
   ['Run local commands','Start Claude Code in the extracted folder. Review each request to run a local command. To send tasks to Claude from the hub, set up Antigravity separately.','Claude Code can start the hub. To give Claude a seat at the table, you’ll also need Antigravity.'],
   ['Run local commands','Open the folder in VS Code, check its source and choose local Agent mode. Review each terminal request. A chat-only session cannot run the commands.','Choose a local Agent session and approve just the commands you need.'],
   ['Local terminal required','Open the folder in Agent mode with access to a local terminal. If your session runs remotely, use the manual command below on this PC.','You’ll need a terminal on this computer so I can reach the hub.'],
   ['Requires existing access','Use an account that still has Gemini CLI access. Start a local session in the extracted folder and review the commands. Personal accounts can also try Antigravity.','No Gemini CLI access? Try Antigravity on this PC.'],
   ['Run local commands','Start OpenCode in the extracted folder. Choose a local session that lets you review shell commands one at a time. Switch out of read-only planning mode.','One quick check first. Read the command before you approve it.'],
   ['Local terminal required','Choose a client that can read this folder, run Node.js commands locally on Windows and reach the local port. For chat-only tools, start the hub manually.','Even a dragon can’t type into a terminal that isn’t there. Try the manual steps below.']
  ];
  channels.forEach((row,i)=>{
   const [capability,instructions,quote]=tips[i];
   row[2]=capability;row[3]=instructions;row[5]=quote;
  });
  channels[7][0]='Other client';
 }
 const disk=location.protocol==='file:';
 const base=disk?'http://127.0.0.1:48733/':location.origin+'/';
 const localLink=fragment=>locale?.url?locale.url(base+fragment):base+fragment;
 $('roles').href=localLink('#personas');$('work').href=localLink('#new');
 const buttons=[];
 let current=0,tip=0;
 const initial=$('speech').textContent;
 function promptFor(){
  const name=channels[current][0];
  let s;
  if(!en){
   s='请在当前 Windows 本机用'+(name==='其他客户端'?'这个客户端':' '+name+' ')+'接入 AI 协作中心。先确认已打开含 connect.cjs 的解压目录，阅读 AGENTS.md 的首次接入段。检查 node -v 至少为 24，运行 node connect.cjs --check。仅在 ok 为 true 且 online 为 false 时运行 node connect.cjs --start。失败就停下说明原因。回报版本、面板链接和各成员在线状态。不要读聊天、发送任务、关闭服务或修改权限。';
   if($('opt').checked&&current===0)s+=' 如果面板在线，请运行 node install-skill.cjs --check。仅当状态为 ready 且我确认安装后才执行 node install-skill.cjs --install。已有技能不要覆盖。';
   if($('opt').checked&&current===1)s+=' 面板在线后，阅读 connector/README.md。请先解释专用目录和绑定方式，等我确认再运行 node connector/installer.cjs init。只指导我在本机填写，不代填或输出会话编号，不安装连接。';
  }else{
   const client=current===7?'this client':name;
   s='Connect '+client+' to AI Collab Hub on this Windows PC. Confirm you are in the extracted folder with connect.cjs. Read the first setup section of AGENTS.en.md. Check node -v for Node.js 24 or newer, then run node connect.cjs --check. Only run node connect.cjs --start if ok is true and online is false. Stop and explain any failure. Report the version, dashboard URL and each member’s online status. Do not read chats, send tasks, stop services or change permissions.';
   if($('opt').checked&&current===0)s+=' Once the hub is online, run node install-skill.cjs --check. Run node install-skill.cjs --install only if the status is ready and I confirm the installation. Never overwrite an existing skill.';
   if($('opt').checked&&current===1)s+=' Once the hub is online, read connector/README.en.md. Explain the dedicated folder and chat bindings. Wait for my confirmation before running node connector/installer.cjs init. Guide me through entering the settings locally. Do not fill in or print chat IDs or install the connector.';
  }
  $('prompt').value=s;
  $('prompt').style.height='auto';
  $('prompt').style.height=($('prompt').scrollHeight+5)+'px';
  $('copyNote').className='';
  $('copyNote').textContent=$('opt').checked?t('包含额外步骤，需另行确认。','Optional steps require your confirmation.'):t('只检查连接和启动面板，不派发任务。','Checks the connection and starts the hub if needed. Sends no tasks.');
 }
 function choose(i,first=false){
  current=i;
  buttons.forEach((btn,n)=>btn.setAttribute('aria-pressed',String(n===i)));
  const [name,,label,how,docs,quote]=channels[i];
  $('clientName').textContent=name;$('kind').textContent=label;$('how').textContent=how;
  $('speech').textContent=first?initial:quote;
  $('docs').hidden=!docs;if(docs)$('docs').href=docs;else $('docs').removeAttribute('href');
  $('extra').hidden=i>1;$('opt').checked=false;
  $('optText').textContent=i===0?t('也帮我准备跨聊天调用的 Codex 技能（可选）','Also help me set up the Codex skill for other chats (optional)'):t('还想让 Claude 和 Gemini 在面板接单，带我准备专用连接（可选）','Help me set up Claude and Gemini to receive tasks (optional)');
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
  $('copyNote').textContent=copied?t('已复制，粘贴到 '+channels[current][0]+' 的本机对话。','Copied. Paste the prompt into '+(current===7?'your local chat':'a local '+channels[current][0]+' chat')+'.'):t('文字已选中，请按 Ctrl+C 复制。','Text selected. Press Ctrl+C to copy.');
  $('speech').textContent=copied?t('拿好。把这段贴过去，等它回报版本号。复制完还不算连上哦。','All yours. Send the prompt to your AI and wait for the version number.'):t('这次浏览器没借我剪贴板。按 Ctrl+C，剩下的你来。','My claws can’t reach your clipboard. Press Ctrl+C and take it from here.')
 });
 if(window.PetArt){
  const art=window.PetArt.draw('codex','guide');
  $('art').innerHTML=disk?art.replaceAll('href="/codex.png"','href="avatars/white-dragon.png"').replace(/href="\/(costume|sleeves)\.png"/g,'href="avatars/$1.png"'):art;
  $('dragon').addEventListener('click',()=>{
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)window.PetArt.respond($('dragon'));
   const tips=en?['That’s my armor. Checking the connection won’t use any model credits.','Ask for the version first, then check which members are available.','Want to meet the whale? Open the character page to add her to your companions.']:['摸到硬壳了？刚叠的甲。接入测试可不用花模型额度。','先看版本，再看成员。要我作证？让它把检测结果带回来。','想见大肥鱼？进「角色与人设」点「加入桌宠」，我给她留个位。'];
   $('speech').textContent=tips[tip++%tips.length]
  })
 }
 async function refresh(){
  $('refresh').disabled=true;
  try{
   const r=await fetch('/api/onboarding',{headers:{'X-AI-Hub-Panel':'2'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)throw Error('status');
   const state=await r.json();
   $('badge').textContent=t('本机面板已启动','Local dashboard is running');
   $('result').textContent=['Codex','Claude','Gemini'].map(n=>n+(state[n.toLowerCase()]?.online===true?t(' 在线',' online'):t(' 未连接',' offline'))).join(t('　','  ·  '))
  }catch{$('badge').textContent=t('未确认连接','Connection unconfirmed');$('result').textContent=t('请检查后台是否运行，再点重新检查。','Make sure the hub is running, then choose Check again.')}
  finally{$('refresh').disabled=false}
 }
 if(!disk){
  try{localStorage.setItem('ai-hub:intro:1','read')}catch{}
  $('manual').hidden=true;$('check').hidden=false;
  $('refresh').addEventListener('click',refresh)
 }
 // Scripted example, independent of projects, drafts, task transport and history.
 const example=en?[
  ['codex','I’ll make time for everyone to speak.','Start with a 5-minute icebreaker, spend 25 minutes in pairs and share for 15 minutes.'],
  ['claude','I’ll check what we can do with ¥100.','Use a free room. Eight teas cost ¥64 and stationery costs ¥16. That leaves ¥20.'],
  ['gemini','What if we started with a favorite line?','Write a line you love and put it in a box. Draw a slip and find the person who picked it.']
 ]:[
  ['codex','我来排时间，保证每个人都能说上话。','先用 5 分钟破冰，25 分钟两人对读，最后 15 分钟一起分享。'],
  ['claude','我来算算，100 元够不够办完这场活动。','借免费场地，8 杯茶 64 元，纸笔 16 元，还能留 20 元备用。'],
  ['gemini','先别急着报名字！我有个破冰的点子。','每人写一句喜欢的原文，折好放进盒子。抽到谁的句子，就和谁聊。']
 ];
 const plans=en?{
  original:['Book club · 45 minutes','All three ideas fit. Start with a favorite line and give everyone time to talk.',[
   ['5 min','Write down a favorite line, introduce yourself briefly and put your slip in a box.'],
   ['25 min','Make four pairs. Swap slips with your partner and share why you picked that line.'],
   ['15 min','Let each pair share a discovery. Save the last 3 minutes to vote on the next book.']]],
  quiet:['Anonymous book club · 45 minutes','You skipped introductions. With anonymous notes, even people who prefer to listen can take part.',[
   ['5 min','Copy a favorite line onto a slip without signing it. Fold it and put it in a box.'],
   ['25 min','Each pair draws two slips. Talk about them or write a comment in private.'],
   ['15 min','The host reads the comments anonymously. Use stickers to vote for the most memorable line.']]],
  short:['Mini book club · 20 minutes','You have 20 minutes. Keep the paired reading and end with one line from each pair.',[
   ['3 min','Write down a line you like and trade it with the person next to you.'],
   ['12 min','Take 6 minutes each to share a memory that the line brings to mind.'],
   ['5 min','Give each pair a minute to read a line aloud. Use the last minute for a group photo.']]]
 }:{
  original:['45 分钟读书会','保留三人的提议，让一句喜欢的话成为开场白。',[
   ['5 分钟','写下一句书摘，简单介绍自己，把纸条放进盒子。'],
   ['25 分钟','分成四组，每组两人交换纸条，说说为什么选这句。'],
   ['15 分钟','每组分享一句发现，最后 3 分钟投票选下期的书。']]],
  quiet:['匿名书摘读书会 · 45 分钟','你取消了自我介绍。Gemini 的纸条改成匿名留言，想听的人也能全程参与。',[
   ['5 分钟','每人抄一句书摘，不署名，折好投入盒子。'],
   ['25 分钟','每两人一组，随机抽两张。可以聊感受，也可以只写批注。'],
   ['15 分钟','主持人代读匿名批注，大家用贴纸投票，选出最有共鸣的一句。']]],
  short:['快闪读书会 · 20 分钟','你把时间缩到 20 分钟。保留两人对读，取消轮流发言，改成一句话收尾。',[
   ['3 分钟','各自挑一句书摘写在纸条上，跟身边的人交换。'],
   ['12 分钟','两人一组，每人 6 分钟，聊一段和这句话有关的经历。'],
   ['5 分钟','每组用 1 分钟读一句书摘，最后 1 分钟合影留念。']]]
 };
 const cost=t('预算合计 80 元　·　场地免费，茶水 64 元，纸笔 16 元，余 20 元。','Total ¥80  ·  Free room, ¥64 for tea, ¥16 for stationery. ¥20 left.');
 const ops=['tryDemo','pauseDemo','skipDemo','originalPlan','quietPlan','shortPlan','redoDemo','copyPlan'];
 let stage='ready',shown=0,timer,copyText='',copyGeneration=0;
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function demoArt(){
  if(!window.PetArt)return;
  const urls={codex:'white-dragon',claude:'claude-amber','gemini-base':'gemini-base',gemini:'gemini',costume:'costume',sleeves:'sleeves'};
  example.forEach(([id],i)=>{
   const svg=window.PetArt.draw(id,'sample');
   $('figure'+i).innerHTML=disk?svg.replace(/href="\/([a-z-]+)\.png"/g,(_,key)=>'href="avatars/'+urls[key]+'.png"'):svg;
  });
 }
 function showDemo(step,focus=true){
  if(timer!==undefined){clearTimeout(timer);timer=undefined}
  stage=step;
  const finished=step==='result',choice=step==='choice',run=step==='running';
  const selected=finished?2:choice?1:0;
  for(let i=0;i<3;i++){
   const n=$('phase'+i);
   n.setAttribute('data-progress',i===selected?'current':i<selected?'done':'later');
   n.setAttribute('aria-current',i===selected?'step':'false');
   const card=$('sample'+i);
   card.setAttribute('data-ready',String(i<shown));
   const actor=$('figure'+i).parentElement;
   if(actor)actor.dataset.mood=reduced()?'idle':i<shown?'done':run?'working':'idle';
   $('proposal'+i).textContent=i<shown?example[i][2]:step==='ready'?example[i][1]:run?t('正在整理提案…','Working on an idea…'):t('等待继续','Paused');
  }
  $('demoTeam').hidden=finished;$('sampleResult').hidden=!finished;
  const buttons=finished?['redoDemo','copyPlan']:choice?['originalPlan','quietPlan','shortPlan']:step==='ready'?['tryDemo']:['pauseDemo','skipDemo'];
  ops.forEach(id=>$(id).hidden=!buttons.includes(id));
  $('pauseDemo').textContent=step==='paused'?t('继续','Resume'):t('暂停','Pause');
  $('sampleHint').textContent=finished?t('方案已汇总，试试换一个要求。','Your plan is ready. Play again to try a different choice.'):
   choice?t('临时有变化？选一个要求，让大家改方案。','Your turn. Keep the plan or change it.'):
   step==='ready'?t('不用登录。先看三位搭档怎么分工，再由你做决定。','No sign-in needed. Watch the team pitch ideas, then make the call.'):
   (run?t('正在模拟三人协作　','Demo running · '):t('已暂停　','Paused · '))+shown+t(' / 3 份提案',' of 3 ideas ready');
  if(focus)$(buttons[0]).focus({preventScroll:true});
  if(run)timer=setTimeout(()=>{
   ++shown;
   showDemo(shown===3?'choice':'running',shown===3&&['pauseDemo','skipDemo'].includes(document.activeElement?.id))
  },shown===0?1050:1350);
 }
 function choosePlan(kind){
  const [title,reason,steps]=plans[kind];
  $('planTitle').textContent=title;$('planReason').textContent=reason;
  $('planCost').textContent=cost;
  $('planSteps').replaceChildren();
  for(const [minutes,body] of steps){
   const li=document.createElement('li'),b=document.createElement('b');
   b.textContent=minutes;li.append(b,document.createTextNode(body));$('planSteps').append(li);
  }
  copyText=[title,reason,...steps.map(pair=>pair.join(t('　','  '))),cost].join('\n');
  $('fallbackPlan').hidden=true;showDemo('result');
 }
 $('tryDemo').addEventListener('click',()=>showDemo('running'));
 $('pauseDemo').addEventListener('click',()=>showDemo(stage==='running'?'paused':'running'));
 $('skipDemo').addEventListener('click',()=>{shown=3;showDemo('choice')});
 for(const key of Object.keys(plans))$(key+'Plan').addEventListener('click',()=>choosePlan(key));
 $('redoDemo').addEventListener('click',()=>{
  shown=0;copyGeneration++;copyText='';
  $('fallbackPlan').hidden=true;$('fallbackPlan').value='';
  showDemo('ready');
 });
 $('copyPlan').addEventListener('click',async()=>{
  const ticket=++copyGeneration;
  try{
   await navigator.clipboard.writeText(copyText);
   if(ticket===copyGeneration)$('sampleHint').textContent=t('已复制完整方案。','Plan copied.');
  }catch{
   if(ticket!==copyGeneration)return;
   const field=$('fallbackPlan');field.value=copyText;field.hidden=false;field.focus();field.select();
   $('sampleHint').textContent=t('已选中方案，请按 Ctrl+C 复制。','Plan selected. Press Ctrl+C to copy.');
  }
 });
 let checked=false;
 function view(){
  const connect=location.hash==='#connect'||location.hash==='#members';
  if(connect&&stage==='running')showDemo('paused',false);
  $('demoPane').hidden=connect;$('demoNext').hidden=connect;$('setupPane').hidden=!connect;
  $('demoTab').setAttribute('aria-current',connect?'false':'page');
  $('connectTab').setAttribute('aria-current',connect?'page':'false');
  $('pageKicker').textContent=connect?t('首次使用　/　WINDOWS','GET STARTED  /  WINDOWS'):t('首次使用　/　新手体验','GET STARTED  /  DEMO');
  $('pageTitle').textContent=connect?t('把你的 AI 接进来','Connect your AI'):t('先试一次 AI 协作','Try working with three AIs');
  document.title=(connect?t('白龙带你接入','Connect your AI'):t('体验示范任务','Try the demo'))+t(' · AI 协作中心 V2.4.0',' · AI Collab Hub V2.4.0');
  if(connect){
   const box=$('prompt');box.style.height='auto';box.style.height=(box.scrollHeight+5)+'px';
   if(!disk&&!checked){checked=true;void refresh()}
  }
  if(location.hash==='#members'){$('members').open=true;$('members').scrollIntoView?.()}
  else window.scrollTo?.(0,0);
 }
 demoArt();showDemo('ready',false);view();
 window.addEventListener?.('hashchange',view);
})();
