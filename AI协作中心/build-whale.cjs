'use strict';
// Standalone, offline art board. The hub, member sessions and project files are
// never opened. Share the A3 rig with the panel and embed its three source images.
const fs=require('node:fs'),p=require('node:path');
const target='大肥鱼_动作与拆件.html';
const read=name=>fs.readFileSync(p.join(__dirname,name));
const text=name=>new TextDecoder('utf-8',{fatal:true}).decode(read(name));

// Reuse the gallery's static button, paper, grid and mobile styles. Don't execute
// the other builder or include the three other characters' artwork.
function sheet(){
 const match=/const styles = \`([^\`]+)\`;/.exec(text('build-parts.cjs'));
 if(!match||match[1].includes('${'))throw Error('无法读取原有拆件画廊的静态样式。');
 return match[1];
}
const glyphs={
 motion:'M9 4v16l11-8z',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 fish:'M3 12q7-10 14-2l5-3-1 5 1 5-5-3q-7 8-14-2zM7 11h.1',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14M5 9h4m-4 4h4m6-4h4m-4 4h4',
 rice:'M2 10h20a10 10 0 0 1-20 0ZM8 20v1h8v-1M4 10a4 4 0 0 1 3-5q5-6 10 0a4 4 0 0 1 3 5',
 star:'M10 4q1 9 9 10-8 1-9 9-1-8-8-9 7-1 8-10zM19 2v5m-2.5-2.5h5',
 moon:'M20 15a9 9 0 0 1-12-12A9 9 0 1 0 20 15ZM15 4h6l-6 6h6',
 pause:'M8 5v14M16 5v14',
 save:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 forward:'M4 12h16m-6-6 6 6-6 6',
 size:'M9 4H4v5m16 0V4h-5M9 20H4v-5m16 0v5h-5',
};
const icon=k=>`<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[k]}"/></svg>`;
const moods=[['idle','fish','待机'],['working','book','工作'],['done','star','庆祝'],['offline','moon','休息']];
const styles=`
:root{--mint:#215dc1;--ink:#192f58;--line:#dce6f5;--muted:#5e7193;--shadow:0 22px 66px -38px #25519962,0 1px 3px #3552830a}
body{background:radial-gradient(ellipse at 8% 2%,#daecff,transparent 56%),radial-gradient(ellipse at 98% 96%,#ddf7ff,transparent 55%),#f5f9ff}
.booklet{width:min(94vw,1100px);padding-top:clamp(16px,5vh,52px)}
header{gap:10px;flex-wrap:wrap}
.wordmark .seal{transform:none}
.edition{font-weight:650;font-size:14px;color:#305fa8;letter-spacing:.02em;border-left:1px solid #a7c8e5;padding-left:12px;margin-left:2px}
header .switch{box-shadow:0 3px 12px #2148930d}
button:hover:not(:disabled),#fit:hover{background:#edf4ff;color:#164fbc}
button:focus-visible,.buddy:focus-visible,a:focus-visible{outline:3px solid #6099fa;outline-offset:3px}
.switch button[aria-pressed=true]:hover,.save-main:hover:not(:disabled){background:#1246a2}
#gallery,.workbench{margin-top:clamp(16px,3.8vh,38px)}
#gallery{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(325px,1fr);padding:8px}
.sky{--tone:#d9eaff;--hue:#748ad8;overflow:hidden;min-height:440px;padding:7% 8% 5%;
 background:radial-gradient(at 53% 48%,#ffffffec 0%,transparent 56%),linear-gradient(153deg,#bfddfe,#eaf6ff 60%,#bfe9fb)}
.orb{width:76%;left:12%}
.surf{position:absolute;bottom:0;left:0;width:100%;pointer-events:none;z-index:-1}
.bubble{position:absolute;border-radius:100%;width:5%;aspect-ratio:1;border:2px solid #fffc;
 background:radial-gradient(circle at 27% 27%,white 7%,transparent 12%),linear-gradient(150deg,#ffffff29,#90b6ff61);animation:drift 5.7s ease-in-out infinite}
.bubble.a{top:69%;left:11%}.bubble.b{top:78%;left:8%;width:2.3%;animation-delay:-2.6s}
.bubble.c{right:11%;top:24%;width:6.7%;animation-delay:-3.8s}.bubble.d{right:9%;top:19%;width:2.2%;animation-delay:-1.2s}
@keyframes drift{50%{transform:translateY(-11px)}}
.stilled .bubble{animation-play-state:paused}
.sky .buddy{width:min(100%,max(300px,49vh),425px);aspect-ratio:156/184;min-width:0;padding:0;background:none!important;border:0;outline-offset:-8px}
.sky .pet-art,.sky .pet-art>svg{display:block;width:100%;height:auto;overflow:visible}
.sky .pet-art{transition:transform .2s ease-out}
.stilled .pet-art,.stilled .pet-art *{animation-play-state:paused!important;transition:none!important}
.sky .buddy[aria-disabled=true]{cursor:default}
#hold{position:absolute;right:16px;top:16px;z-index:2;min-height:36px;padding:6px 12px;font-size:13px;
 background:#fffffff0;color:var(--mint);border-color:#fffffff7;box-shadow:0 4px 16px #3467ab0a}
#hold .glyph,#fit .glyph{height:16px;width:16px}
.mixer{min-width:0;padding:clamp(20px,3.5vw,48px);display:flex;flex-direction:column;justify-content:center;gap:clamp(18px,3.6vh,32px)}
.mixer h2{font-size:clamp(22px,2.2vw,29px);letter-spacing:-.02em}
.identity{display:flex;gap:16px;align-items:center;padding-bottom:22px;border-bottom:1px solid var(--line)}
#portrait{flex:0 0 78px;min-width:0;aspect-ratio:1;border-radius:24px;background:linear-gradient(135deg,#def5ff,#e3e7ff);display:grid;grid-template-columns:minmax(0,1fr);place-items:center;overflow:hidden}
#portrait>svg{display:block;width:90%;height:auto;overflow:hidden}.identity p,.mixer .hint{font-size:14px;color:var(--muted)}
.identity h2 small{font-size:14px;font-weight:500;margin-left:10px;letter-spacing:.08em;color:var(--muted)}
.mixer h3{font-size:15px;margin-bottom:10px}
.states,.gestures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.states button,.gestures button{padding:8px 6px;border-color:var(--line);min-height:47px;color:var(--ink)}
.states .glyph{color:var(--mint)}
.states button[aria-pressed=true],.options button[aria-pressed=true]{background:#e8f2ff;color:#174fac;border-color:#79a7ed}
.gestures button{min-height:39px;font-size:14px}
#eat:not(:disabled){color:#164fa5;background:#f4f9ff;border-color:#b6cff5}
#eat:not(:disabled):hover,#eat[aria-pressed=true]:not(:disabled){background:#dfedff}
.mixer .hint{margin-top:10px;font-size:13px}
.actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.actions>*{min-width:0;padding:9px 6px;font-size:14px;min-height:46px}
#original{font-weight:600;color:var(--mint);display:flex;align-items:center;justify-content:center;gap:7px;text-decoration:none;border-radius:13px;border:1px solid var(--line)}
#original:hover{background:#edf4ff}
.credit{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px 10px;font-size:13px;line-height:1.8;color:var(--muted);padding:20px 8px 0}
.credit a{color:#225398;text-underline-offset:3px}.credit p{flex-basis:100%}
#fit,.grid-paper{color:#2355a1}#fit{background:#ebf3ff}#saveSVG{border-color:#aac4ef}
.settings h3:first-child{margin-top:0}.workbench .paper{position:sticky;top:18px}
.options button{min-height:38px}.sheet{min-height:210px;height:clamp(235px,calc(100vh - 350px),590px)}
@media(max-width:850px){#gallery{grid-template-columns:minmax(0,1fr) minmax(294px,1fr)}.mixer{padding:18px}.identity{gap:9px}#portrait{flex-basis:58px}}
@media(max-width:720px){.booklet{width:min(94vw,580px)}#gallery,.workbench{grid-template-columns:minmax(0,1fr)}.workbench .paper{position:static}
 .sky{min-height:0;padding:17px 5% 8px}.sky .buddy{width:min(84%,285px,34vh)}#hold{top:9px;right:9px}
 .mixer{gap:16px;padding:18px 11px 12px}.identity{padding-bottom:12px}.states{grid-template-columns:repeat(4,1fr)}
 .states button{min-height:40px;font-size:14px}.states .glyph{display:none}
 .piece-title{align-items:flex-start;flex-wrap:wrap}.piece-title h2{font-size:16px}.settings h3{margin-top:14px}
 .gestures{grid-template-columns:repeat(4,minmax(0,1fr))}.gestures .glyph{display:none}
 .sheet{min-height:0;height:clamp(174px,30vh,310px);padding:10px}.rail{margin-bottom:10px}
 .piece-title,.ends{margin-top:10px}.credit{font-size:12px;padding:14px 4px 0}
}
@media(max-width:720px) and (min-height:680px){.workbench .paper{position:sticky;top:6px;z-index:2}.settings{padding-bottom:22px}}
@media(max-width:560px){header .switch{width:100%}.switch button{flex:1}.edition{font-size:13px}.booklet{padding-top:14px}}
@media(max-width:355px){.actions .glyph{display:none}.mixer{padding-inline:4px}.gestures,.states{gap:4px}.paper{padding:11px}}
@media(prefers-reduced-motion:reduce){.bubble{animation:none}.sky .pet-art{transition:none}.buddy:hover .pet-art{transform:none}}
`;
function layout(){
 return `<main class="booklet">
<header>
 <div class="wordmark">
  <svg aria-hidden="true" class="seal" viewBox="0 0 54 54">
   <rect width="54" height="54" rx="17" fill="#2965cb"/>
   <path fill="#f6fcff" d="M8 29C7 17 24 13 29 24Q34 34 40 24Q34 23 34 15Q39 15 42 20Q44 15 50 16Q49 23 44 24C39 44 11 44 8 29Z"/>
   <circle cx="16" cy="27" r="1.8" fill="#1c377b"/><path d="M20 13Q21 8 25 8M18 14Q16 10 13 10" fill="none" stroke="#96edff" stroke-width="2.3" stroke-linecap="round"/>
   <path d="M22 31Q26 31 31 29Q28 40 22 31Z" fill="#9de8ff"/>
  </svg><h1>大肥鱼</h1><span class="edition">A3 · 白米饭版</span>
 </div>
 <nav class="switch" aria-label="视图">
  <button id="showGallery" aria-pressed="true" aria-controls="gallery">${icon('motion')}动作画廊</button>
  <button id="showParts" aria-pressed="false" aria-controls="parts">${icon('layers')}拆件导出</button>
 </nav>
</header>
<section id="gallery" class="frame" aria-label="动作画廊">
 <div class="sky">
  <div class="orb"></div>
  <svg aria-hidden="true" class="surf" viewBox="0 0 600 144">
   <path fill="#75b9ed" opacity=".23" d="M0 58Q140 -2 300 71T600 33V144H0Z"/>
   <path fill="#8cdceb" opacity=".52" d="M0 50Q150 143 310 85T600 78V144H0Z"/>
   <path fill="#ffffff" opacity=".55" d="M0 104Q113 56 297 108T600 75V144H0Z"/>
  </svg>
  ${['a','b','c','d'].map(k=>'<span aria-hidden="true" class="bubble '+k+'"></span>').join('')}
  <button type="button" id="buddy" class="buddy" data-id="deepseek" data-mood="idle" aria-label="和大肥鱼互动"><span class="pet-art"></span></button>
  <button id="hold" aria-pressed="false"><span id="pauseLabel">${icon('pause')}</span><span id="playLabel" hidden>${icon('motion')}</span><span id="holdText">暂停</span></button>
 </div>
 <div class="mixer">
  <div class="identity"><div id="portrait" aria-hidden="true"></div><div><h2>DeepSeek<small>溟月</small></h2><p id="caption" aria-live="polite">饭盛好了，就等你喊开饭。</p></div></div>
  <div><h3>动作状态</h3>
   <div class="states" role="group" aria-label="动作状态">
   ${moods.map(([key,glyph,label])=>`<button data-view="${key}" aria-pressed="${key==='idle'}">${icon(glyph)}${label}</button>`).join('')}
   </div>
  </div>
  <div><h3>点击互动</h3><div class="gestures" role="group" aria-label="点击互动">
   <button id="eat" aria-pressed="false">${icon('rice')}开饭</button>
   <button data-pose="smile">摸摸头</button><button data-pose="wink">眨单眼</button><button data-pose="star">星星眼</button>
  </div><p class="hint">待机时可以开饭。点大肥鱼切换表情。</p></div>
  <div class="actions">
   <a id="original" download="大肥鱼_A3_白米饭.png" title="保存 1155 × 1362 透明 PNG 原图">${icon('save')}保存原图</a>
   <button id="inspect" class="save-main">查看拆件${icon('forward')}</button>
  </div>
 </div>
</section>
<section id="parts" class="workbench" aria-label="拆件导出" hidden>
 <div class="paper" data-bg="grid">
  <div class="rail">
   <div class="swatches" role="group" aria-label="预览背景">
    <button class="tone grid-paper" data-tone="grid" title="透明网格" aria-label="透明网格" aria-pressed="true"></button>
    <button class="tone" data-tone="light" title="白色背景" aria-label="白色背景" aria-pressed="false"></button>
    <button class="tone" data-tone="dark" title="深色背景" aria-label="深色背景" aria-pressed="false"></button>
   </div>
   <button id="fit" disabled>${icon('size')}<span>查看原位</span></button>
  </div>
  <div class="sheet"><canvas id="preview" width="1" height="1" aria-label="拆件预览"></canvas></div>
  <div class="piece-title"><h2 id="pieceName"></h2><span id="dimensions"></span></div>
  <div class="ends">
   <button id="saveSVG" disabled>${icon('save')}导出 SVG</button>
   <button id="savePNG" class="save-main" disabled>${icon('save')}导出 PNG</button>
  </div>
  <p id="message" role="status" aria-live="polite"></p>
 </div>
 <div class="settings" id="choices"></div>
</section>
<footer class="credit">
 <span>「溟月」角色原型来自 <a href="https://space.bilibili.com/4456176" target="_blank" rel="noopener noreferrer">上善无形</a>，女仆造型参考 <a href="https://www.bilibili.com/opus/1238267551429951496" target="_blank" rel="noopener noreferrer">ZipZipPipe 的三视图</a>。</span>
 <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>
 <p>A3 版重绘了蓝眼睛、卷发和饭碗，保留手帐与互动动作。仅限非商业使用，分享改编图时请保留署名、注明改动并沿用相同协议。</p>
</footer>
</main>`;
}

function mount(){
 const $=id=>document.getElementById(id);
 const all=s=>Array.from(document.querySelectorAll(s));
 const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
 const whale=window.Whale,art=window.PetArt,buddy=$('buddy');
 buddy.querySelector('.pet-art').innerHTML=whale.draw('stage');
 $('portrait').innerHTML=whale.layer('portrait','avatar',true);
 $('original').href=whale.portraitSrc;
 const captions={idle:$('caption').textContent,working:'把今天的灵感记进手帐。',done:'写完啦！这顿饭吃得香。',offline:'抱着饭碗，打个小盹。'};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=false,mealTimer,mealUntil=0,remaining=0,nextMeal;
 const idle=()=>buddy.dataset.mood==='idle';
 function planMeal(){
  clearTimeout(nextMeal);
  if(paused||!idle()||document.hidden||$('gallery').hidden||reduced.matches||buddy.classList.contains('fidget'))return;
  nextMeal=setTimeout(eat,6500);
 }
 function clearMeal(){
  clearTimeout(mealTimer);
  clearTimeout(nextMeal);
  remaining=0;
  buddy.classList.remove('fidget');
  pressed($('eat'),false);
 }
 function finishAfter(ms){
  mealUntil=performance.now()+ms;
  mealTimer=setTimeout(()=>{clearMeal();planMeal()},ms);
 }
 function eat(){
  if(paused||!idle()||document.hidden||$('gallery').hidden)return;
  clearMeal();
  art.cancel(buddy);
  center();
  void buddy.offsetWidth;
  buddy.classList.add('fidget');
  pressed($('eat'),true);
  finishAfter(2250);
 }
 function react(pose){
  if(paused)return;
  clearMeal();
  center();
  art.respond(buddy,pose);
  planMeal();
 }
 $('eat').onclick=eat;
 document.addEventListener('visibilitychange',planMeal);
 reduced.addEventListener('change',planMeal);
 planMeal();
 function center(){
  buddy.style.removeProperty('--look-x');
  buddy.style.removeProperty('--look-y');
 }
 buddy.onpointermove=e=>{
  if(paused||!idle()||e.pointerType==='touch'||buddy.dataset.reaction||buddy.classList.contains('fidget'))return;
  const r=buddy.getBoundingClientRect();
  buddy.style.setProperty('--look-x',((e.clientX-r.left)/r.width-.5)*3+'px');
  buddy.style.setProperty('--look-y',((e.clientY-r.top)/r.height-.5)*2.6+'px');
 };
 buddy.onpointerleave=center;
 buddy.onclick=()=>react();
 const poses=all('[data-pose]'),views=all('[data-view]');
 poses.forEach(b=>b.onclick=()=>react(b.dataset.pose));
 views.forEach(b=>b.onclick=()=>{
  const mood=b.dataset.view;
  center();
  art.cancel(buddy);
  clearMeal();
  if(mood==='done'&&buddy.dataset.mood==='done'){
   buddy.dataset.mood='idle';
   void buddy.offsetWidth;
  }
  buddy.dataset.mood=mood;
  $('eat').disabled=paused||!idle();
  $('caption').textContent=captions[mood];
  views.forEach(s=>pressed(s,b===s));
  planMeal();
 });
 $('hold').onclick=()=>{
  paused=!paused;
  pressed($('hold'),paused);
  document.body.classList.toggle('stilled',paused);
  if(paused){
   art.cancel(buddy);center();
   clearTimeout(mealTimer);clearTimeout(nextMeal);
   if(buddy.classList.contains('fidget'))remaining=Math.max(1,mealUntil-performance.now());
  }else if(remaining)finishAfter(remaining);
  else planMeal();
  buddy.setAttribute('aria-disabled',String(paused));
  $('eat').disabled=paused||!idle();
  poses.forEach(b=>b.disabled=paused);
  $('pauseLabel').hidden=paused;
  $('playLabel').hidden=!paused;
  $('holdText').textContent=paused?'继续':'暂停';
 };

 const names={avatar:'头像',whole:'全身',body:'身体组合',...whale.parts};
 const face=[],outfit=[];
 for(const k of Object.keys(whale.parts)){
  if(k!=='baseHead')(Object.hasOwn(whale.frames,k)?face:outfit).push(k);
 }
 const choices=[];
 for(const [title,keys] of [['完整造型',['baseHead','avatar','whole','body']],['五官与表情',face],['服饰与道具',outfit]]){
  if(!keys.length)continue;
  const heading=document.createElement('h3'),group=document.createElement('div');
  heading.textContent=title;
  group.className='options';
  for(const key of keys){
   const b=document.createElement('button');
   b.textContent=names[key];
   b.dataset.key=key;
   pressed(b,false);
   b.onclick=()=>showPiece(key);
   choices.push(b);
   group.append(b);
  }
  $('choices').append(heading,group);
 }
 const tones=all('[data-tone]');
 tones.forEach(b=>b.onclick=()=>{
  document.querySelector('.paper').dataset.bg=b.dataset.tone;
  tones.forEach(s=>pressed(s,s===b));
 });
 let original=null,revision=0,zoom=true;
 const enable=on=>['saveSVG','savePNG','fit'].forEach(id=>$(id).disabled=!on);
 function preview(){
  if(!original)return;
  const c=$('preview'),{canvas,bounds}=original;
  const [x,y,w,h]=zoom?bounds:[0,0,canvas.width,canvas.height];
  c.width=w;c.height=h;
  c.getContext('2d').drawImage(canvas,x,y,w,h,0,0,w,h);
  $('fit').querySelector('span').textContent=zoom?'查看原位':'放大部件';
  $('fit').setAttribute('aria-pressed',String(!zoom));
 }
 $('fit').onclick=()=>{zoom=!zoom;preview()};
 // The preview can zoom independently of the transparent, aligned export.
 function boundsOf(ctx,w,h){
  const data=ctx.getImageData(0,0,w,h).data;
  let l=w,t=h,r=-1,b=-1;
  for(let i=3,y=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
   if(!data[i])continue;
   if(x<l)l=x;
   if(y<t)t=y;
   if(x>r)r=x;
   if(y>b)b=y;
  }
  if(r<0)throw Error('部件为空');
  const pad=Math.ceil(Math.max(r-l,b-t)*.06);
  l=Math.max(0,l-pad);t=Math.max(0,t-pad);
  return [l,t,Math.min(w,r+pad+1)-l,Math.min(h,b+pad+1)-t];
 }
 async function showPiece(key){
  const token=++revision;
  original=null;
  enable(false);
  $('preview').width=1;
  $('pieceName').textContent=names[key];
  $('dimensions').textContent='';
  $('message').textContent='正在准备透明图层…';
  choices.forEach(b=>pressed(b,b.dataset.key===key));
  let url;
  try{
   const markup=whale.layer('piece'+token,key,true);
   const doc=new DOMParser().parseFromString(markup,'image/svg+xml');
   const svg=doc.documentElement;
   if(svg.localName!=='svg'||doc.querySelector('parsererror'))throw Error('无法解析 SVG');
   // Each static layer owns its geometry. Never export hidden animation frames.
   const dimension=k=>Math.round(Number((svg.getAttribute(k)||'').replace(/px$/,'')));
   const w=dimension('width'),h=dimension('height');
   if(!(w>0&&h>0&&w*h<=64000000&&Math.max(w,h)<=16384&&svg.hasAttribute('viewBox')))throw Error('图层画布尺寸无效');
   svg.removeAttribute('aria-hidden');
   const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
   url=URL.createObjectURL(blob);
   const img=new Image();
   img.src=url;
   await img.decode();
   if(revision!==token)return;
   const canvas=document.createElement('canvas');
   canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(img,0,0,w,h);
   original={canvas,blob,key,bounds:boundsOf(ctx,w,h)};
   $('dimensions').textContent=w+' × '+h+' px';
   $('message').textContent='导出保留透明画布与原位，预览缩放不影响原件。';
   preview();
   enable(true);
  }catch(e){
   if(revision===token)$('message').textContent='预览失败，请重新选择部件。';
   console.error(e);
  }finally{if(url)URL.revokeObjectURL(url)}
 }
 function download(key,blob,ext){
  if(!blob){$('message').textContent='导出失败，请重试。';return}
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;
  a.download='大肥鱼_A3_'+names[key]+'.'+ext;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 $('saveSVG').onclick=()=>download(original.key,original.blob,'svg');
 $('savePNG').onclick=()=>{
  const {canvas,key}=original;
  canvas.toBlob(blob=>download(key,blob,'png'),'image/png');
 };
 function panel(parts){
  $('parts').hidden=!parts;
  $('gallery').hidden=parts;
  planMeal();
  pressed($('showGallery'),!parts);
  pressed($('showParts'),parts);
  if(parts&&!revision)showPiece('baseHead');
  scrollTo(0,0);
 }
 $('showGallery').onclick=()=>panel(false);
 $('showParts').onclick=$('inspect').onclick=()=>panel(true);
}

function render(){
 // The A3 animation is self-contained. Avoid overlapping generic mood and
 // reaction animations from the other characters' style sheets.
 const css=[sheet(),text('rice.css'),styles].join('\n');
 let whale=text('rice.js');
 for(const [name,w,h] of [['rice-a3.png',1155,1362],['rice-a3-base.png',1155,1362],['rice-a3-trim.png',1087,1446],['rice-book.png',1774,887]]){
  const file=read('avatars/'+name),src='/'+name;
  if(file.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||file.readUInt32BE(16)!==w||file.readUInt32BE(20)!==h||file[25]!==6)
   throw Error(name+' 应为 '+w+' × '+h+' 的透明 RGBA PNG。');
  if(!whale.includes(src)||whale.indexOf(src)!==whale.lastIndexOf(src))throw Error(name+' 应在脚本中引用一次。');
  whale=whale.replace(src,'data:image/png;base64,'+file.toString('base64'));
 }
 const scripts=[text('pet-art.js'),whale,'('+mount.toString()+')();']
  .map(js=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>').join('\n');
 return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">'+
  '<title>大肥鱼 A3 · 白米饭版动作与拆件</title><style>'+css+'</style></head>\n<body>'+layout()+'\n'+scripts+'</body></html>\n';
}
function build({check=false}={}){
 const html=render(),out=p.join(__dirname,target);
 if(!check){
  const old=fs.lstatSync(out,{throwIfNoEntry:false});
  if(old&&(!old.isFile()||old.nlink!==1))throw Error('输出路径不是独立文件。');
  const tmp=out+'.'+process.pid+'.tmp';
  const fd=fs.openSync(tmp,'wx',0o600);
  try{
   try{fs.writeFileSync(fd,html);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   fs.renameSync(tmp,out);
  }catch(e){fs.rmSync(tmp,{force:true});throw e}
 }
 return {target,bytes:Buffer.byteLength(html),check};
}
if(require.main===module)console.log(JSON.stringify(build({check:process.argv.includes('--check')})));
module.exports={build,render};
