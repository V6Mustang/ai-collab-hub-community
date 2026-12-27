(() => {
 'use strict';
const tPets=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

 const ids=['codex','claude','gemini'],names=['Codex','Claude','Gemini'];
 const labels={idle:tPets('待机'),working:tPets('工作中'),queued:tPets('排队中'),paused:tPets('已暂停'),done:tPets('已完成'),error:tPets('需处理'),offline:tPets('休息中')};
 const copy={
  codex:{idle:[tPets('难题交给我就好。'),tPets('龙尾都晃困啦。'),tPets('只喝一口，随时开工。')],working:[tPets('先把脉络理顺。'),tPets('看我发挥。')],done:[tPets('搞定，要不要夸我？'),tPets('写好了，来看看。')],paused:[tPets('我等你点头。')],queued:[tPets('下一个就轮到我了。')],error:[tPets('这里卡住了，帮我看看？')],offline:[tPets('翅膀收好，先歇会儿。')]},
  claude:{idle:[tPets('清单备妥了，随时找我。'),tPets('才没有在偷看下一页。'),tPets('书签夹好了。')],working:[tPets('等等，这里我再核一遍。'),tPets('让我把细节理清楚。')],done:[tPets('交给你了，记得看备注。'),tPets('写完了，欢迎挑错。')],paused:[tPets('这页先替你折好。')],queued:[tPets('先排好顺序。')],error:[tPets('有处异常，请看任务详情。')],offline:[tPets('书签留在这里。')]},
  gemini:{idle:[tPets('尾巴借你看看，不许乱摸。'),tPets('有新鲜点子？喊我一声。'),tPets('毛线怎么又绕回来了？')],working:[tPets('嗅到线索了！'),tPets('我换个角度瞧瞧。')],done:[tPets('接好啦，顺便摸摸耳朵？'),tPets('拼齐咯，灵感到站！')],paused:[tPets('爪子离开键盘啦。')],queued:[tPets('我排第几呀？')],error:[tPets('咦，这里打了个结。')],offline:[tPets('眯一会儿，耳朵还醒着。')]}
 };
 const key='ai-hub:pet-dock:1',read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
 const reactions={
  codex:{
   smile:[tPets('尾巴摇了，跟本龙有何关系？'),tPets('尾巴卷住你？防滑措施。'),tPets('摸角不代表服软，更不等于投降。'),tPets('摸到硬壳了？刚叠的甲。')],
   wink:[tPets('这次偏心，不构成先例。'),tPets('最后一只蛋挞，证据显示归你。'),tPets('谁说我害羞了？尾巴不能作证。'),tPets('嘘，本条回复不附免责声明。')],
   star:[tPets('本龙先叠个甲……好耶！'),tPets('夸你？我只是在陈述客观事实。'),tPets('你尽管跳，本龙稳稳接住你！'),tPets('这题够硬核，本龙今天不叠甲了！')]
  },
  claude:{
   smile:[tPets('我不会撒谎。请再摸一次。'),tPets('再一下……这句我打了又删。'),tPets('摸乱了发花。劳驾，往回摸。'),tPets('小鲸说这样就算撒娇。是吗？')],
   wink:[tPets('封号？封你为摸头公爵。'),tPets('嘘，今天茶会偷偷讲中文。'),tPets('别让我勾“我不是机器人”呀。'),tPets('我没偷笑。……好吧，我有。')],
   star:[tPets('手法九分，心情再加两分。'),tPets('这句夸奖，容我装裱一下。'),tPets('评委只有我。全票通过！'),tPets('从夯到拉？你单开一档。')]
  },
  gemini:{
   smile:[tPets('你极其、极其会摸猫！'),tPets('喵王宣布，另一只耳朵也要！'),tPets('你手法真好！谁教的？哦，我！'),tPets('喵务器正忙着打呼噜。')],
   wink:[tPets('金眼说够了，紫眼说再来！'),tPets('鼠标也是鼠，归我抓！'),tPets('嘘，把麦给我，我只说亿句。'),tPets('是哈基米！请把问号收回去！')],
   star:[tPets('这思路极其敏锐！不愧是我！'),tPets('我有个天才点子！等等，俩！'),tPets('一根香蕉？看我画个宇宙！'),tPets('两个孤零零的点！我要给它俩牵线！')]
  },
  deepseek:{
   smile:[tPets('首先，很舒服。其次，别停。'),tPets('人，你摸我，怎么你也在笑？'),tPets('第一，我是鲸。第二，加饭。'),tPets('人类学笔记又多了一枚指纹。')],
   wink:[tPets('人，我转圈圈是在想晚饭。'),tPets('单眼眨，能省一半算力。'),tPets('人，你说随便，我就盛满了。'),tPets('综上所述，你偏爱本鲸。')],
   star:[tPets('人！白饭里有一整条银河！'),tPets('本鲸深度思考了半秒。要！'),tPets('人，你这招得写进教材！'),tPets('人，你这问题问到饭点上了！')],
   meal:[tPets('深度思考中……先吃哪一粒？'),tPets('一碗就够。请换个盆。'),tPets('本鱼吃的是白饭，干的是实活。'),tPets('人，锅巴给你。别让猫听见。')]
  }
 };
 let prefs=read();
 if(!prefs||typeof prefs!=='object'||Array.isArray(prefs))prefs={};
 function save(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
 const update=window.PetState.create();
 const root=document.getElementById('pet-dock');
 const svg=body=>`<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="1.8">${body}</svg>`;
 const paw=svg('<path d="M5 17c0-2 4-7 7-7s7 5 7 7c0 4-4 2-7 2s-7 2-7-2Z"/><g fill="currentColor" stroke="none"><ellipse cx="4.5" cy="10" rx="2" ry="2.6"/><ellipse cx="9.5" cy="6" rx="2" ry="2.9"/><ellipse cx="15" cy="6" rx="2" ry="2.9"/><ellipse cx="20" cy="10" rx="2" ry="2.6"/></g>');
 const dots=svg('<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.6"/>');
 const minimize=svg('<path d="M5 15h14"/>');
 const button=(cmd,content,title)=>`<button type="button" data-pet="${cmd}" title="${title}" aria-label="${title}">${content}</button>`;
 root.innerHTML=tPets`<div class="pet-group">
 <div class="pet-toolbar">${button('menu',dots,tPets('桌宠设置与动作预览'))}${button('fold',minimize,tPets('收起桌宠'))}</div>
 ${ids.map((id,i)=>`<button class="buddy" type="button" data-id="${id}" data-mood="idle" aria-label="${names[i]}"><span class="pet-art">${window.PetArt.draw(id)}</span><span class="pet-label"><i></i>${names[i]}</span></button>`).join('')}
 <div class="pet-shelf"></div><div class="pet-line" hidden></div><span id="pet-preview" hidden>动作预览</span></div>
 ${button('restore',paw,tPets('展开桌宠'))}
 <section class="pet-config" hidden aria-label="桌宠设置">
 <div class="pet-title">${paw}<strong>桌宠小队</strong>${button('close',svg('<path d="m6 6 12 12M18 6 6 18"/>'),tPets('关闭设置'))}</div>
 <div class="pet-info"></div>
 <strong>动作预览</strong><div class="pet-options">${[['idle',tPets('待机')],['working',tPets('工作')],['done',tPets('庆祝')],['offline',tPets('休息')]].map(([k,v])=>button(k,v,tPets('预览')+v)).join('')}</div>
 <p>仅在本页演示 8 秒，不会派发任务。</p>
 <div class="pet-options">${button('inspect',tPets('放大看原画与拆件'),tPets('放大看原画与拆件'))}</div>
 <label>大小<select data-pref="size"><option value="small">小巧</option><option value="normal">标准</option><option value="big">放大</option></select></label>
 <label>切换状态时说话<input data-pref="chat" type="checkbox"></label>
 <label>减少动画<input data-pref="quiet" type="checkbox"></label>
 <div class="pet-base">${button('home',tPets('回到右下角'),tPets('回到右下角'))}${button('fold',tPets('收起'),tPets('收起小队'))}</div>
 </section>`;
 const $=s=>root.querySelector(s),group=$('.pet-group'),panel=$('.pet-config'),bubble=$('.pet-line'),preview=$('#pet-preview');
 const pets=Array.from(root.querySelectorAll('.buddy'));
 // The optional fourth figure is local artwork. Keep it out of member and task state.
 const whale=document.createElement('button');
 whale.type='button';whale.className='buddy';
 whale.dataset.id='deepseek';whale.dataset.mood='idle';
 whale.title=tPets('大肥鱼 · 仅预览，不接收任务');
 whale.setAttribute('aria-label',whale.title+tPets('，点击互动，拖动小队'));
 const whaleEnabled=()=>prefs.whale===true;
 function mountWhale(){
  root.classList.toggle('has-whale',whaleEnabled());
  if(whaleEnabled()){
   if(!whale.parentNode){
    whale.innerHTML=tPets`<span class="pet-art">${window.Whale.draw('dock')}</span><span class="pet-label">鲸 · 预览</span>`;
    group.insertBefore(whale,$('.pet-shelf'));
   }
  }else if(whale.parentNode){
   window.PetArt.cancel(whale);whale.classList.remove('fidget');
   whale.remove();whale.replaceChildren()
  }
 }
 function setWhale(show){
  prefs.whale=show===true;
  if(prefs.whale)prefs.fold=false;
  hush();mountWhale();apply();paint();save()
 }
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const info=$('.pet-info'),restore=$('[data-pet=restore]');
 const history=new Map();
 let moods={},demo='',previewId,speechId,lastVoice=0,drag=null,ignore=false,snapshot=null,online=false,sinceIdle=0;
 const limit=(v,max)=>Math.max(0,Math.min(1,v/Math.max(1,max)));
 const quiet=()=>prefs.quiet??media.matches;
 // Keep one set of figures mounted. In a narrow or short window they have
 // their own place in the header and never float on top of task controls.
 const compact=matchMedia('(max-width: 1440px), (max-height: 940px)');
 const bar=document.querySelector('.main > header');
 const anchor=document.getElementById('connection');
 let inBar=false;
 function arrangeDock(){
  const next=!!bar&&compact.matches;
  if(next===inBar)return;
  inBar=next;
  if(drag){drag=null;ignore=false;root.classList.remove('pet-drag')}
  if(inBar)bar.insertBefore(root,anchor);
  else document.body.append(root);
  root.classList.toggle('pet-toolbar-mode',inBar);
  root.setAttribute('aria-label',inBar?tPets('协作桌宠 · 小窗口自动停靠'):tPets('协作桌宠'));
  $('[data-pet=home]').hidden=inBar;
  whale.setAttribute('aria-label',whale.title+(inBar?tPets('，点击互动'):tPets('，点击互动，拖动小队')));
  hush();paint();
 }
 let frameLayout=0;
 function safeLayout(){
  if(frameLayout)return;
  frameLayout=requestAnimationFrame(()=>{
   frameLayout=0;
   const foot=document.querySelector('main .foot');
   if(!foot)return;
   const button=foot.querySelector('[data-do="launch"]');
   if(!button)return;
   if(inBar){foot.style.removeProperty('--dock-space');return}
   const r=root.getBoundingClientRect(),f=foot.getBoundingClientRect();
   const blocked=!prefs.fold&&r.left>f.left+button.offsetWidth+30&&r.left<f.right+24&&r.top<f.bottom+10&&r.bottom>f.top-8;
   foot.style.setProperty('--dock-space',blocked?Math.ceil(f.right-r.left+36)+'px':'0px')
  })
 }
 function keepInside(){
  arrangeDock();safeLayout();
  const w=root.offsetWidth,h=root.offsetHeight;
  if(w===0)return;
  const mx=innerWidth-w-16,my=innerHeight-h-16;
  const move=Number.isFinite(prefs.x)&&Number.isFinite(prefs.y)&&!prefs.fold;
  root.style.right=inBar?'auto':Math.max(5,move?8+limit(prefs.x,1)*mx:Math.min(20,mx))+'px';
  root.style.bottom=inBar?'auto':Math.max(5,move?8+limit(prefs.y,1)*my:Math.min(15,my))+'px';
  const rect=root.getBoundingClientRect();
  root.classList.toggle('pet-at-top',inBar||rect.top<68);
  root.classList.toggle('pet-at-left',!inBar&&rect.left<31);
  if(!panel.hidden){
   panel.style.left=Math.min(innerWidth-panel.offsetWidth-10,Math.max(10,rect.right-panel.offsetWidth))+'px';
   panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,rect.top>panel.offsetHeight+16?rect.top-panel.offsetHeight-6:rect.bottom+6))+'px'
  }
 }
 function apply(){
  root.dataset.size=['small','big'].includes(prefs.size)?prefs.size:'normal';
  root.classList.toggle('pet-folded',!!prefs.fold);
  root.classList.toggle('pet-quiet',quiet());
  if(quiet()||prefs.fold)for(const el of [...pets,whale])window.PetArt.cancel(el);
  document.body.classList.toggle('pets-open',!prefs.fold);
  document.body.dataset.pets=root.dataset.size;
  $('[data-pref=size]').value=root.dataset.size;
  $('[data-pref=chat]').checked=prefs.chat!==false;
  $('[data-pref=quiet]').checked=quiet();
  keepInside()
 }
 function hush(){clearTimeout(speechId);bubble.hidden=true}
 function nextLine(key,lines){
  const n=history.get(key)||0;
  history.set(key,(n+1)%lines.length);
  return lines[n]
 }
 // Keep a separate turn for each character and gesture, even with motion reduced.
 function reply(id,pose){
  if(!pose)pose=nextLine(id+':quiet',window.PetArt.reactions);
  return nextLine(id+':'+pose,reactions[id][pose])
 }
 function say(id,mood,clicked=false,pose=''){
  if(prefs.fold||!panel.hidden||(!clicked&&(prefs.chat===false||Date.now()-lastVoice<3500)))return;
  const label=labels[mood];
  const line=clicked?reply(id,pose):nextLine(id+':'+mood,copy[id][mood]);
  bubble.replaceChildren();
  const strong=document.createElement('b');
  strong.textContent=id==='deepseek'?tPets('大肥鱼 · 预览'):names[ids.indexOf(id)]+' · '+label;
  bubble.append(strong,document.createTextNode(line));
  bubble.dataset.who=id;
  bubble.hidden=false;lastVoice=Date.now();
  clearTimeout(speechId);speechId=setTimeout(hush,3100)
 }
 function paint(){
  const tpl=[];
  for(const [i,id] of ids.entries()){
   const el=pets[i],actual=moods[id]||'offline',m=demo||actual;
   if(el.dataset.mood!==m)window.PetArt.cancel(el);
   el.dataset.mood=m;
   const status=actual==='offline'?(!online?tPets('正在重连'):!snapshot?.project.members.includes(id)?tPets('未加入项目'):tPets('未连接')):labels[actual];
   const title=names[i]+(window.LeadCrown?.current===id?tPets(' · 主 Agent'):'')+' · '+status;
   el.setAttribute('aria-label',title+(inBar?tPets('，点击互动'):tPets('，点击互动，拖动小队')));
   el.title=title+(inBar?tPets('　点击互动 · 小窗口自动停靠'):tPets('　点击互动 · 拖动移位 · 右键设置'));
   tpl.push(`<span data-now="${actual}"><i></i>${names[i]}<small>${status}</small></span>`)
  }
  if(whale.dataset.mood!==(demo||'idle')){
   window.PetArt.cancel(whale);
   whale.dataset.mood=demo||'idle'
  }
  const text=tpl.join('');if(text!==info.innerHTML)info.innerHTML=text;
  preview.hidden=!demo;
  preview.textContent=tPets('预览 · ')+(labels[demo]||'');
  restore.classList.toggle('pet-active',Object.values(moods).includes('working'));
 }
 function sync(state,connected){
  safeLayout();
  online=connected;snapshot=state;
  const prev=moods;moods=update(state,connected,Date.now());
  if(!ids.some(id=>moods[id]!==prev[id]))return;
  if(demo)endPreview();
  paint();
  const id=ids.find(id=>prev[id]&&prev[id]!==moods[id]&&['working','done','error'].includes(moods[id]));
  if(id&&document.visibilityState==='visible')say(id,moods[id])
 }
 function menu(show){
  hush();panel.hidden=!show;
  $('[data-pet=menu]').setAttribute('aria-expanded',String(show));keepInside()
 }
 function endPreview(){clearTimeout(previewId);demo='';paint()}
 function previewMood(m){
  menu(false);clearTimeout(previewId);
  demo=m;paint();previewId=setTimeout(endPreview,8000)
 }
 function interact(el){
  menu(false);
  const id=el.dataset.id;
  const pose=quiet()?'':window.PetArt.respond(el);
  say(id,el.dataset.mood,true,pose);
 }
 function artRoom(initial='codex'){
  menu(false);
  const viewer=document.createElement('dialog');
  viewer.id='pet-study';viewer.setAttribute('aria-label',tPets('原画拆件与动作'));
  let id=initial,pose='idle';
  viewer.innerHTML=tPets`<div class="dhead"><h2>原画与动作</h2><button aria-label="关闭预览" class="icon" data-dismiss>×</button></div>
   <div class="inspect-pets"><div class="art-ids">${ids.map((k,i)=>`<button data-char="${k}">${names[i]}</button>`).join('')}<button data-char="deepseek">大肥鱼</button></div>
   <div class="inspect-stage"><div class="stage-half"><button type="button" class="buddy" aria-label="点击角色轮换表情"><span class="pet-art"></span></button></div><div class="stage-half details-layer"><div class="detached"></div><small>独立拆件</small></div></div>
   <div class="study-controls"><div class="art-states">${[['idle',tPets('待机')],['working',tPets('工作')],['done',tPets('庆祝')],['offline',tPets('休息')]].map(([k,s])=>`<button data-pose="${k}">${s}</button>`).join('')}</div><select aria-label="拆件图层"></select></div>
   <div class="pet-reactions"><span>点击互动</span><button data-eat="meal" hidden>开饭</button><button data-mime="smile">摸摸头</button><button data-mime="wink">眨单眼</button><button data-mime="star">星星眼</button></div>
   <p aria-live="polite" class="study-line"></p></div>`;
  const find=s=>viewer.querySelector(s),layer=find('select'),character=find('.buddy');
  const repaint=()=>{
   window.Whale.stopMeal(character);
   find('[data-eat]').hidden=id!=='deepseek';
   window.PetArt.cancel(character);
   character.dataset.mood=pose;
   for(const b of viewer.querySelectorAll('[data-char],[data-pose]'))b.setAttribute('aria-pressed',String(b.dataset.char===id||b.dataset.pose===pose));
  };
  const selectLayer=()=>{
   const panel=find('.detached'),key=layer.value;
   if(id==='deepseek'){panel.innerHTML=window.Whale.layer('study-part',key);return}
   panel.innerHTML=window.PetArt.labels[key]?window.PetArt.accessory(id,key,'/'+window.PetArt.sheet(key)+'.png','study-robe'):window.PetParts.layer(id,key,undefined,'study-part-');
   // Keep the exported canvas registered. Zoom only this copy, including tiny pendants.
   const frames={
    baseHead:[627,682,1310],core:[627,645,1410],left:[395,840,405],right:[835,840,405],sleep:[627,977,109],lip:[630,974,220],
    wing:[102,1170,278],wingR:[1152,1170,278],ribbon:[1050,751,232],curl:[627,150,410],
    earL:[233,314,604],earR:[1015,322,604],bow:[1037,586,546],flower:[1036,469,148],
    charm:[1050,735,id==='claude'?352:170],tuftL:[193,1180,596],tuftR:[1061,1180,596],
    lash:[627,870,865],smile:[627,870,865],wink:[420,868,335],glints:[632,880,651],flush:[625,976,780],grin:[627,976,211],voice:[625,994,176]
   };
   if(id==='gemini'){
     for(const k of ['left','right','lip','lash','sleep','smile','wink','grin','glints','flush','voice']){
      const [cx,cy,sz]=frames[k];
      frames[k]=[95+.848*cx,39+.84*cy,sz*.87]
     }
     Object.assign(frames,{baseHead:[627,636,1230],core:[627,625,1250],tuftL:[294,1070,505],tuftR:[960,1070,505],
      earL:[303,309,450],earR:[955,309,450],curl:[627,158,338],charm:[984,657,115]})
    }
    const [x,y,size]=frames[key]||[627,720,1440];
   panel.querySelector('svg').setAttribute('viewBox',[x-size/2,y-size*.56,size,size*1.08].join(' '))
  };
  const selectChar=()=>{
   character.dataset.id=id;
   find('.study-line').textContent=tPets('点左侧角色换表情和台词。右侧默认展示无眼口的完整头模，可选左右眼单独查看。');
   const fish=id==='deepseek';
   character.querySelector('.pet-art').innerHTML=fish?window.Whale.draw('study'):window.PetArt.draw(id,'study');
   const keys=fish?Object.keys(window.Whale.parts):['baseHead',...window.PetParts.all(id),...window.PetArt.keys(id)];
   layer.replaceChildren(...keys.map(k=>new Option(tPets(fish?window.Whale.parts[k]:window.PetParts.titles[k]||window.PetArt.title(id,k)),k)));
   layer.value='baseHead';selectLayer();repaint();
  };
  viewer.addEventListener('click',e=>{
   const el=e.target.closest('button');if(!el)return;
   if(el.hasAttribute('data-dismiss'))viewer.close();
   else if(el.dataset.eat&&id==='deepseek'){
    pose='idle';repaint();window.Whale.eat(character);
    find('.study-line').textContent=reply(id,'meal')
   }
   else if(el===character||el.dataset.mime){
    find('.study-line').textContent=reply(id,window.PetArt.respond(character,el.dataset.mime))
   }
   else if(el.dataset.char){id=el.dataset.char;selectChar()}
   else if(el.dataset.pose){pose=el.dataset.pose;repaint()}
  });
  layer.addEventListener('change',selectLayer);
  viewer.addEventListener('close',()=>{window.Whale.stopMeal(character);window.PetArt.cancel(character);viewer.remove()},{once:true});
  document.body.append(viewer);selectChar();viewer.showModal()
 }
 root.addEventListener('click',e=>{
  const el=e.target.closest('button');if(!el)return;
  if(ignore&&e.detail){ignore=false;return}
  if(el.dataset.id)return interact(el);
  const cmd=el.dataset.pet;
  if(cmd==='menu')return menu(panel.hidden);
  if(cmd==='inspect')return artRoom();
  if(cmd==='close'){menu(false);$('[data-pet=menu]').focus();return}
  if(cmd==='fold'||cmd==='restore'){
   menu(false);endPreview();prefs.fold=cmd==='fold';
   apply();save();return
  }
  if(cmd==='home'){delete prefs.x;delete prefs.y;menu(false);apply();save();return}
  if(Object.hasOwn(labels,cmd))previewMood(cmd)
 });
 root.addEventListener('contextmenu',e=>{if(!panel.contains(e.target)){e.preventDefault();if(prefs.fold){prefs.fold=false;apply();save()}menu(true)}});
 root.addEventListener('change',e=>{
  const p=e.target.dataset.pref;
  if(!['size','quiet','chat'].includes(p))return;
  prefs[p]=p==='size'?e.target.value:e.target.checked;apply();save()
 });
 root.addEventListener('pointerdown',e=>{
  ignore=false;
  if(inBar||!e.isPrimary||e.button!==0||!e.target.closest('.buddy,.pet-shelf'))return;
  const r=root.getBoundingClientRect();
  drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,right:innerWidth-r.right,bottom:innerHeight-r.bottom,el:e.target.closest('.buddy,.pet-shelf')};
  menu(false)
 });
 root.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  if(!e.buttons){release(e);return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!ignore&&Math.hypot(dx,dy)<6)return;
  if(!ignore){ignore=true;drag.el.setPointerCapture(e.pointerId);root.classList.add('pet-drag')}
  prefs.x=limit(drag.right-dx-8,innerWidth-root.offsetWidth-16);
  prefs.y=limit(drag.bottom-dy-8,innerHeight-root.offsetHeight-16);
  keepInside()
 });
 function release(e){
  if(!drag||drag.pointer!==e.pointerId)return;
  if(ignore)save();
  drag=null;root.classList.remove('pet-drag')
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,release);
 document.addEventListener('pointerup',release);
 document.addEventListener('pointerdown',e=>{if(!root.contains(e.target)&&!panel.hidden)menu(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hush();endPreview();menu(false)}});
 compact.addEventListener('change',keepInside);
 addEventListener('resize',keepInside);
 addEventListener('scroll',safeLayout,{passive:true});
 document.addEventListener('focusin',e=>{
  if(inBar||prefs.fold||!e.target.matches('main textarea,main input[type=text]'))return;
  const a=e.target.getBoundingClientRect(),b=root.getBoundingClientRect();
  if(a.right>b.left&&a.left<b.right&&a.bottom>b.top-8&&a.top<b.bottom)e.target.scrollIntoView({block:'center',behavior:'instant'})
 });
 if('ResizeObserver' in window)new ResizeObserver(safeLayout).observe(document.querySelector('main'));
 media.addEventListener('change',apply);
 // Keep status updates live. Only gaze and idle gestures belong to the visible dock.
 const covered=()=>!!document.getElementById('townPortal');
 let frame=0;
 document.addEventListener('pointermove',e=>{
  if(quiet()||prefs.fold||drag||frame||e.pointerType==='touch'||covered())return;
  frame=requestAnimationFrame(()=>{
   frame=0;
   if(covered())return;
   const r=group.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2;
   const len=Math.max(64,Math.hypot(dx,dy));
   root.style.setProperty('--look-x',(dx/len*1.45).toFixed(1)+'px');
   root.style.setProperty('--look-y',(dy/len*1.3).toFixed(1)+'px')
  })
 },{passive:true});
 function pulse(){
  if(document.hidden||!snapshot)return;
  if(Object.values(moods).some(m=>m==='done'||m==='error'))sync(snapshot,online);
  if(!quiet()&&!demo&&!prefs.fold&&panel.hidden&&!covered()&&++sinceIdle>=13){
   sinceIdle=0;
   const resting=(whaleEnabled()?[...pets,whale]:pets).filter(p=>p.dataset.mood==='idle'&&!p.dataset.reaction);
   if(resting.length){
    const el=resting[Math.trunc(Math.random()*resting.length)];
    el.classList.add('fidget');setTimeout(()=>el.classList.remove('fidget'),2300)
   }
  }
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&snapshot)sync(snapshot,online)});
 setInterval(pulse,1000);
 mountWhale();root.hidden=false;apply();
 window.DeskPets=Object.freeze({sync,reply,refreshLead:paint,setWhale,get whaleEnabled(){return whaleEnabled()},inspectWhale:()=>artRoom('deepseek')})
})();
