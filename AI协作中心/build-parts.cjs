'use strict';
// Local gallery builder. No app process, session, connector or release package.
const fs = require('node:fs');
const path = require('node:path');
const files = {codex:'white-dragon.png',claude:'claude-amber.png',gemini:'gemini.png','gemini-base':'gemini-base.png',costume:'costume.png',sleeves:'sleeves.png'};
const names = {codex:'Codex',claude:'Claude',gemini:'Gemini'};
const target = '三人桌宠_动作与拆件.html';
const symbols = {
  paw:'<ellipse cx="4.6" cy="10.5" rx="1.9" ry="2.5"/><ellipse cx="9.4" cy="5.8" rx="1.9" ry="2.7"/><ellipse cx="15.5" cy="6.1" rx="1.9" ry="2.7"/><ellipse cx="19.9" cy="11.1" rx="1.9" ry="2.5"/><path d="M7 15Q12 7 17 15C22 22 16 21 12 20S2 22 7 15Z"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  leaf:'<path d="M20 3C18 8 3 2 4 15c1 8 20 8 16-12ZM3 21l11-10"/>',
  laptop:'<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20M8 9l2 2-2 2m5 0h3"/>',
  star:'<path d="M10 3q1 9 9 10-8 1-9 9-1-8-8-9 7-1 8-10ZM19 2v5m-2.5-2.5h5"/>',
  sleep:'<path d="M20 15a9 9 0 0 1-12-12A9 9 0 1 0 20 15ZM15 4h6l-6 6h6"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>',
  pointer:'<path d="m10 10 10 5-4 1 3 4-2 1-3-4-2 3Z"/><path d="M6 14a6 6 0 1 1 9-8M9 3V1M3 9H1"/>',
  next:'<path d="m9 6 6 6-6 6"/>',
  save:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  expand:'<path d="M9 4H4v5m16 0V4h-5M9 20H4v-5m16 0v5h-5"/>'
};
const icon = key => '<svg aria-hidden="true" class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+symbols[key]+'</svg>';

const styles = `
:root{font:15px/1.55 "Segoe UI","PingFang SC","Microsoft YaHei UI","Noto Sans CJK SC",sans-serif;
 --ink:#223e3a;--muted:#607b74;--line:#d9e9e1;--mint:#13765e;--shadow:0 2px 3px #23514407,0 12px 36px -16px #295e5138;color:var(--ink)}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;min-height:100vh;background:
 radial-gradient(ellipse at 3% 0%,#d4f2e5c9,transparent 46%),
 radial-gradient(ellipse at 94% 88%,#e5f4ea,transparent 40%),#f4faf6}
.booklet{width:min(1280px,94vw);margin:auto;padding:clamp(20px,4.5vh,54px) 0 38px}
button,.buddy{font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
button{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid transparent;border-radius:13px;
 background:none;min-height:41px;font-weight:600;color:var(--muted);padding:8px 16px;white-space:nowrap;
 transition:color .15s,background-color .15s,transform .15s}
button:hover:not(:disabled){background:#dff1e8;color:#17664f}
button:active:not(:disabled){transform:translateY(1px)}
button:disabled{opacity:.44;cursor:default}
button:focus-visible,.buddy:focus-visible{outline:3px solid #53aa8d;outline-offset:3px}
.glyph{width:19px;height:19px;flex:none}
h1,h2,h3,p{margin:0}
header,.wordmark,.switch,.controls,.clue,.card-name,.rail,.ends,.piece-title,.swatches{display:flex;align-items:center}
header,.card-name,.rail,.piece-title,.ends{justify-content:space-between}
.wordmark{gap:12px}.seal{width:51px;height:51px;flex:none;transform:rotate(-6deg)}
h1{font-size:clamp(24px,2.1vw,31px);line-height:1.3;letter-spacing:.04em;font-weight:800}
.switch{background:#ffffffde;gap:3px;padding:5px;border:1px solid var(--line);border-radius:18px;
 box-shadow:0 3px 12px #1e6c4b09}
.switch button[aria-pressed=true],.save-main{color:white;background:var(--mint);box-shadow:0 3px 6px #10574026}
.switch button[aria-pressed=true]:hover,.save-main:hover:not(:disabled){background:#0e6651;color:white}
.controls{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;margin:clamp(20px,4.5vh,48px) 0 20px}
.clue{gap:7px;color:var(--muted);font-size:14px}
#hold{justify-self:end;border-color:var(--line);background:#fff;color:#245a4b;box-shadow:0 3px 9px #39634e05}
#hold .glyph{display:block}
#hold[aria-pressed=true]{background:#e1f2ea;color:#12634e}
.modes button{padding-inline:clamp(14px,2vw,27px)}
.modes button[aria-pressed=true]{background:#d7f3e6;color:#125b48;box-shadow:none}
.trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(14px,1.7vw,25px)}
[data-id=codex]{--tone:#e8e5fb;--hue:#7965b7;--accent:#5c4997}
[data-id=claude]{--tone:#ffebdb;--hue:#dc8548;--accent:#99502a}
[data-id=gemini]{--tone:#e1ecff;--hue:#658ace;--accent:#3f5d9b}
.frame{position:relative;min-width:0;padding:7px;border:1px solid #fff;border-radius:30px;background:#fff;
 box-shadow:var(--shadow);isolation:isolate}
.sky{position:relative;isolation:isolate;display:grid;place-items:center;border-radius:23px;
 padding:clamp(28px,5vh,60px) 3% clamp(16px,2.5vh,38px);
 background:radial-gradient(ellipse at 50% 47%,#ffffffdb 5%,#ffffff00 63%),linear-gradient(165deg,var(--tone),#fafbfc)}
.sky:before{content:"";position:absolute;inset:0;border-radius:inherit;background:radial-gradient(#fff 1.4px, transparent 1.5px) 0 0 / 18px 18px;
 mask-image:linear-gradient(150deg,#000 0%,transparent 43%,transparent 69%,#000 100%);z-index:-1}
.orb{width:81%;aspect-ratio:1;position:absolute;left:9.5%;top:50%;transform:translateY(-50%);border-radius:50%;
 border:1.5px solid #fffffffb;box-shadow:inset 0 0 0 9px #ffffff38;z-index:-1}
.orb:before,.orb:after{content:"";position:absolute;top:14%;left:10%;background:var(--hue);opacity:.5;
 width:6%;height:8%;clip-path:polygon(50% 0,61% 38%,100% 50%,61% 62%,50% 100%,39% 62%,0 50%,39% 38%)}
.orb:after{top:76%;left:93%;width:5%;height:6%}
.buddy{display:grid;place-items:center;width:min(100%,max(205px,44vh));border-radius:26%;user-select:none;
 outline-offset:-8px;position:relative;z-index:1}
.buddy .pet-art{display:block;margin:0;width:100%;height:auto;pointer-events:none;
 filter:drop-shadow(0 3px 0 #ffffffac) drop-shadow(0 8px 7px #342d6124)}
.buddy .pet-art svg{width:100%;height:auto;display:block;overflow:visible}
.buddy[data-mood=offline] .pet-art{filter:saturate(.64) drop-shadow(0 5px 7px #342d611f)}
.buddy:hover .pet-art{transform:translateY(-3px)}
.stilled .buddy,.stilled .buddy *,.stilled .buddy:after{animation-play-state:paused!important;transition:none!important}
.stilled .buddy:hover .pet-art{transform:none}
.card-name{padding:18px clamp(10px,1.45vw,22px) 13px;gap:5px}
.card-name h2{font-size:clamp(20px,1.8vw,27px);font-weight:700;letter-spacing:-.03em;line-height:1.4}
.card-name h2:before{content:"";display:inline-block;background:var(--hue);margin-right:10px;width:9px;height:9px;
 border-radius:3px;transform:translateY(-3px) rotate(45deg)}
.inspect{gap:3px;font-size:14px;padding:6px 10px 6px 13px;color:var(--accent);background:color-mix(in srgb,var(--tone),white 46%);min-height:34px}
.inspect .glyph{width:15px;height:15px}
.workbench{margin-top:30px;display:grid;grid-template-columns:minmax(0,1.24fr) minmax(355px,1fr);gap:24px;align-items:start}
.paper,.settings{padding:clamp(16px,2vw,28px);border-radius:25px;background:#fff;box-shadow:var(--shadow);min-width:0}
.rail{margin-bottom:16px;gap:8px}.swatches{gap:7px}.tone{padding:0;width:30px;height:30px;min-height:0;
 border:1px solid #d1dfda;border-radius:50%}
.tone[aria-pressed=true]{outline:2px solid var(--mint);outline-offset:2px}
.grid-paper,.paper[data-bg=grid] .sheet{background-color:#fafdfe;
 background-image:conic-gradient(#eaf0ef 25%,#0000 0 50%,#eaf0ef 0 75%,#0000 0);background-size:24px 24px}
.tone.grid-paper{background-size:12px 12px}
.paper[data-bg=dark] .sheet,.swatches .tone[data-tone=dark]{background:#333748}
.paper[data-bg=light] .sheet,.swatches .tone[data-tone=light]{background:#fff}
.sheet{border:1px solid var(--line);border-radius:16px;display:grid;place-items:center;min-height:280px;height:clamp(300px,53vh,650px);padding:20px}
.sheet canvas{object-fit:contain;width:100%;height:100%;min-height:0;min-width:0;max-height:100%}
#fit{min-height:33px;font-size:13px;padding:5px 10px;background:#eef6f2;color:#2f6656}
.piece-title{margin-top:15px;gap:8px}.piece-title h2{font-size:19px}.piece-title span{font-size:13px;color:var(--muted);white-space:nowrap}
.characters{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--line);padding-bottom:19px;gap:8px}
.characters button{flex-direction:column;min-width:0;gap:5px;padding:9px 5px 7px;color:var(--ink)}
.characters button[aria-pressed=true]{background:linear-gradient(var(--tone),#fff);border-color:var(--hue);color:var(--accent)}
.characters img{height:clamp(40px,7vh,76px);aspect-ratio:1254/1440;object-fit:contain}
.settings h3{font-size:17px;margin:18px 0 11px}
.settings h3 span{color:var(--muted);font-weight:400;font-size:14px;margin-left:8px}
.options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr));gap:8px}
.options button{min-width:0;white-space:normal;overflow-wrap:anywhere;line-height:1.45;font-size:14px;padding:7px;
 border-color:var(--line);border-radius:11px}
.options button[aria-pressed=true]{border-color:var(--mint);background:#eaf8f1;color:var(--mint)}
.ends{gap:10px;margin-top:22px}.ends button{flex:1;min-width:0;font-size:15px}
#saveSVG{border-color:#a7cfc0;color:var(--mint)}
#message{min-height:1.5em;margin-top:10px;color:var(--muted);font-size:13px}
@media(max-width:930px){
 .controls{grid-template-columns:1fr auto}.clue{display:none}.modes{justify-self:start}
 .card-name{padding:13px 5px 7px;flex-wrap:wrap}.inspect{padding-inline:8px}
 .workbench{grid-template-columns:1fr 1fr;gap:14px}.characters{gap:4px}
}
@media(max-width:720px){
 .booklet{width:min(92vw,560px)}header{gap:13px;flex-wrap:wrap}.wordmark{gap:7px}
 .seal{width:37px;height:37px}h1{font-size:21px}.switch button{font-size:14px;padding:7px 11px;min-height:36px}
 .controls{gap:6px;margin:20px 0 14px}.switch{padding:4px;gap:1px}
 .modes button{padding-inline:clamp(9px,2.7vw,18px)}.modes .glyph{display:none}
 #hold{font-size:14px;padding:6px 10px;gap:5px}.trio{grid-template-columns:1fr}
 .buddy{width:min(86%,320px)}.card-name{padding:12px 14px 9px}.workbench{grid-template-columns:1fr;margin-top:16px}
 .sheet{min-height:220px;height:38vh}.paper,.settings{padding:15px}.characters img{height:40px}
}
@media(max-width:420px){
 .switch button{padding-inline:9px}.switch button .glyph{display:none}
 #hold{font-size:13px;padding:6px 9px}.controls{display:flex;flex-wrap:wrap;justify-content:space-between}
 .ends button{font-size:14px;padding-inline:6px}
}
`;

function layout() {
  const moods = [['idle','leaf','待机'],['working','laptop','工作'],['done','star','完成'],['offline','sleep','离线']];
  const ids=Object.keys(names);
  return `<main class="booklet">
<header>
  <div class="wordmark">
    <svg class="seal" aria-hidden="true" viewBox="0 0 54 54">
      <rect x="2" y="2" width="50" height="50" rx="17" fill="#167960"/>
      <path d="M13 23Q9 7 20 17Q26 15 32 17Q43 6 40 23C49 45 6 46 13 23" fill="#fffefa"/>
      <path d="M20 26v2m12-2v2m-9 3q3 4 6 0" fill="none" stroke="#245449" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M41 29q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9Z" fill="#ffdb86"/>
    </svg><h1>三人桌宠</h1>
  </div>
  <nav class="switch" aria-label="视图">
    <button id="showGallery" aria-pressed="true" aria-controls="gallery">${icon('paw')}动作画廊</button>
    <button id="showParts" aria-pressed="false" aria-controls="parts">${icon('layers')}拆件导出</button>
  </nav>
</header>
<section id="gallery" aria-label="动作画廊">
  <div class="controls">
    <p class="clue">${icon('pointer')}点同一位，轮换三种反应</p>
    <div class="switch modes" role="group" aria-label="动作状态">
      ${moods.map(([key,glyph,text])=>`<button data-view="${key}" aria-pressed="${key==='idle'}">${icon(glyph)}${text}</button>`).join('')}
    </div>
    <button id="hold" aria-pressed="false"><span id="pauseLabel">${icon('pause')}</span><span id="playLabel" hidden>${icon('play')}</span><span id="holdText">暂停</span></button>
  </div>
  <div class="trio">
    ${ids.map(id=>`<article class="frame" data-id="${id}">
      <div class="sky"><div class="orb"></div>
        <div class="buddy" role="button" tabindex="0" data-id="${id}" data-mood="idle" aria-label="和 ${names[id]} 互动"><div class="pet-art"></div></div>
      </div>
      <div class="card-name"><h2>${names[id]}</h2><button class="inspect" data-open="${id}" aria-label="查看 ${names[id]} 拆件">查看拆件${icon('next')}</button></div>
    </article>`).join('')}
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
      <button id="fit">${icon('expand')}<span>查看原位</span></button>
    </div>
    <div class="sheet"><canvas id="preview" width="1" height="1" aria-label="拆件预览"></canvas></div>
    <div class="piece-title"><h2 id="pieceName"></h2><span>1254 × 1440 px</span></div>
  </div>
  <div class="settings">
    <div class="characters" role="group" aria-label="角色">
      ${ids.map(id=>`<button data-id="${id}" data-who="${id}"><img alt="" draggable="false">${names[id]}</button>`).join('')}
    </div>
    <h3>选择部件<span id="count"></span></h3>
    <div id="choices" class="options" role="group" aria-label="拆件"></div>
    <div class="ends">
      <button id="saveSVG" disabled>${icon('save')}导出 SVG</button>
      <button id="savePNG" class="save-main" disabled>${icon('save')}导出 PNG</button>
    </div>
    <p id="message" role="status" aria-live="polite"></p>
  </div>
</section>
</main>`;
}

// This function runs only in the standalone gallery. The original image bytes
// occur once per avatar in the page, regardless of the number of render layers.
function mount(src,names) {
  'use strict';
  const $=id=>document.getElementById(id);
  const all=selector=>Array.from(document.querySelectorAll(selector));
  const pressed=(el,active)=>el.setAttribute('aria-pressed',String(active));
  const buddies=all('.buddy');
  let mood='idle',paused=false,cursor=0;
  const waiting=new Map();
  for(const el of buddies) {
    const id=el.dataset.id;
    const drawing=window.PetArt.draw(id);
    el.querySelector('.pet-art').innerHTML=drawing.replace(/\/(codex|claude|gemini-base|costume|sleeves)\.png/g,(_,name)=>src[name]);
    el.addEventListener('click',()=>{
      if(paused)return;
      waiting.delete(el);
      window.PetArt.respond(el);
    });
    el.addEventListener('keydown',e=>{
      if(e.key==='Enter'||e.key===' '){ e.preventDefault();if(!e.repeat)el.click() }
    });
    el.addEventListener('pointermove',e=>{
      if(paused||mood!=='idle'||e.pointerType==='touch')return;
      const box=el.getBoundingClientRect();
      el.style.setProperty('--look-x',((e.clientX-box.left)/box.width-.5)*3+'px');
      el.style.setProperty('--look-y',((e.clientY-box.top)/box.height-.5)*2.6+'px');
    });
    el.addEventListener('pointerleave',()=>{
      if(paused)return;
      el.style.removeProperty('--look-x');el.style.removeProperty('--look-y');
    });
  }
  setInterval(()=>{
    if(paused||document.hidden||$('gallery').hidden)return;
    for(const [el,ms] of waiting) {
      if(ms>100)waiting.set(el,ms-100);
      else {el.classList.remove('fidget');waiting.delete(el)}
    }
  },100);
  setInterval(()=>{
    if(mood!=='idle'||paused||document.hidden||$('gallery').hidden)return;
    const el=buddies[cursor++%buddies.length];
    if(!waiting.has(el)&&!el.dataset.reaction){el.classList.add('fidget');waiting.set(el,2340)}
  },4850);
  const modes=all('[data-view]');
  for(const button of modes)button.addEventListener('click',()=>{
    mood=button.dataset.view;waiting.clear();
    for(const el of buddies) {
      window.PetArt.cancel(el);el.classList.remove('fidget');
      el.style.removeProperty('--look-x');el.style.removeProperty('--look-y');
      if(mood==='done'&&el.dataset.mood===mood)el.dataset.mood='idle';
    }
    void $('gallery').offsetWidth;
    for(const el of buddies)el.dataset.mood=mood;
    modes.forEach(b=>pressed(b,b===button));
  });
  $('hold').onclick=()=>{
    paused=!paused;
    if(paused)for(const el of buddies)window.PetArt.cancel(el);
    document.body.classList.toggle('stilled',paused);
    pressed($('hold'),paused);
    $('playLabel').hidden=!paused;$('pauseLabel').hidden=paused;
    $('holdText').textContent=paused?'播放':'暂停';
  };

  const width=1254,height=1440;
  const choices=$('choices'),message=$('message'),preview=$('preview');
  const characters=all('[data-who]'),paper=document.querySelector('.paper');
  const explain='透明底。头像按原位导出，服饰和道具居中导出。';
  const remembered={};
  let who='codex',revision=0,focused=true,selected=null;

  // Fit just the nontransparent pixels in the preview. Downloads always retain
  // the original coordinate system so different pieces align when composited.
  function bounds(ctx) {
    const {data}=ctx.getImageData(0,0,width,height);
    let x0=width,y0=height,x1=-1,y1=-1;
    for(let y=0,p=3;y<height;y++)for(let x=0;x<width;x++,p+=4) {
      if(data[p]<3)continue;
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
    }
    if(x1<0)return [0,0,width,height];
    const pad=Math.ceil(Math.max(x1-x0,y1-y0)*.08)+1;
    const x=Math.max(0,x0-pad),y=Math.max(0,y0-pad);
    return [x,y,Math.min(width,x1+pad+1)-x,Math.min(height,y1+pad+1)-y];
  }
  function paint() {
    if(!selected?.canvas)return;
    const [x,y,w,h]=focused?selected.bounds:[0,0,width,height];
    preview.width=w;preview.height=h;
    preview.getContext('2d').drawImage(selected.canvas,x,y,w,h,0,0,w,h);
  }
  $('fit').onclick=()=>{
    focused=!focused;
    $('fit').querySelector('span').textContent=focused?'查看原位':'放大部件';
    paint();
  };
  for(const b of all('[data-tone]'))b.onclick=()=>{
    paper.dataset.bg=b.dataset.tone;
    all('[data-tone]').forEach(s=>pressed(s,s===b));
  };
  function title(key) {return window.PetParts.titles[key]||window.PetArt.title(who,key)||key}
  function choose(key) {
    remembered[who]=key;
    const token=++revision;
    const name=names[who]+' · '+title(key);
    $('pieceName').textContent=name;
    preview.setAttribute('aria-label',name);
    for(const b of choices.children)pressed(b,b.dataset.part===key);
    $('saveSVG').disabled=true;$('savePNG').disabled=true;$('fit').disabled=true;
    selected=null;preview.width=1;preview.height=1;
    message.textContent='正在渲染部件…';
    try {
      const svg=window.PetArt.labels[key]?window.PetArt.accessory(who,key,src[window.PetArt.sheet(key)],'cloth'+token):window.PetParts.layer(who,key,src[who==='gemini'?'gemini-base':who],'galleryLayer'+token);
      const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});
      const item={blob,name:names[who]+'_'+title(key).replace(/[\\/:*?"<>|]/g,'_')};
      selected=item;
      $('saveSVG').disabled=false;
      const image=new Image(width,height);
      const url=URL.createObjectURL(blob);
      image.onload=()=>{
        URL.revokeObjectURL(url);
        if(token!==revision)return;
        try {
          const canvas=document.createElement('canvas');
          canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext('2d',{willReadFrequently:true});
          ctx.drawImage(image,0,0,width,height);
          item.canvas=canvas;item.bounds=bounds(ctx);
          paint();message.textContent=explain;
          $('savePNG').disabled=false;$('fit').disabled=false;
        } catch {message.textContent='浏览器未能读取透明像素，可先导出 SVG。'}
      };
      image.onerror=()=>{
        URL.revokeObjectURL(url);
        if(token===revision)message.textContent='预览未能载入，可直接导出 SVG。';
      };
      image.src=url;
    } catch {message.textContent='部件无法读取，请重新选择。'}
  }
  function select(id) {
    who=id;
    for(const el of characters)pressed(el,el.dataset.who===id);
    const keys=['baseHead',...window.PetParts.all(id),...window.PetArt.keys(id)];
    $('count').textContent=(keys.length-1)+' 件 + 头模';
    choices.replaceChildren();
    for(const key of keys) {
      const b=document.createElement('button');
      b.dataset.part=key;b.textContent=title(key);
      b.onclick=()=>choose(key);choices.append(b);
    }
    choose(remembered[id]||keys[0]);
  }
  function view(parts,id=who) {
    $('parts').hidden=!parts;$('gallery').hidden=parts;
    pressed($('showParts'),parts);pressed($('showGallery'),!parts);
    if(parts&&(!selected||id!==who))select(id);
    window.scrollTo(0,0);
  }
  for(const b of characters) {
    b.querySelector('img').src=src[b.dataset.who];
    b.onclick=()=>select(b.dataset.who);
  }
  $('showParts').onclick=()=>view(true);
  $('showGallery').onclick=()=>view(false);
  for(const b of all('[data-open]'))b.onclick=()=>view(true,b.dataset.open);

  function download(blob,name) {
    const link=document.createElement('a');
    const url=URL.createObjectURL(blob);
    link.href=url;link.download=name;document.body.append(link);
    link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('saveSVG').onclick=()=>{
    if(selected?.blob)download(selected.blob,selected.name+'.svg');
  };
  $('savePNG').onclick=()=>{
    const item=selected;
    if(!item?.canvas)return;
    $('savePNG').disabled=true;
    const complete=blob=>{
      if(item===selected)$('savePNG').disabled=false;
      if(blob)download(blob,item.name+'.png');
      else if(item===selected)message.textContent='PNG 导出失败，可改用 SVG。';
    };
    try {item.canvas.toBlob(complete,'image/png')} catch {complete(null)}
  };
}

function build() {
  const read=file=>fs.readFileSync(path.join(__dirname,file));
  const source=file=>new TextDecoder('utf8',{fatal:true}).decode(read(file));
  const images={};
  for(const [id,file] of Object.entries(files)) {
    const png=read(path.join('avatars',file));
    if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('原画格式无效 '+file);
    images[id]='data:image/png;base64,'+png.toString('base64');
  }
  const css=['pets.css','pet-motion.css'].map(source).join('\n')+'\n'+styles;
  const scripts=['pet-state.js','pet-parts.js','pet-art.js'].map(file=>{
    const code=source(file).replace(/<\/script/gi,'<\\/script');
    return '<script>\n'+code+'\n</script>';
  }).join('\n');
  const html=`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>三人桌宠 · 动作与拆件</title>
<style>${css}</style>
</head>
<body>
${layout()}
${scripts}
<script>
(${mount.toString()})(${JSON.stringify(images)},${JSON.stringify(names)});
</script>
</body>
</html>`;
  const output=path.join(__dirname,target);
  const tmp=output+'.tmp-'+process.pid;
  const prior=fs.lstatSync(output,{throwIfNoEntry:false});
  if(prior&&(!prior.isFile()||prior.nlink!==1))throw Error('输出位置不是普通文件。');
  const fd=fs.openSync(tmp,'wx',0o600);
  try {
    try {fs.writeFileSync(fd,html);fs.fsyncSync(fd)} finally {fs.closeSync(fd)}
    fs.renameSync(tmp,output);
  } catch(e) {
    try {fs.unlinkSync(tmp)} catch {}
    throw e;
  }
  return {filename:target,size:Buffer.byteLength(html)};
}
if(require.main===module)console.log(JSON.stringify(build()));
module.exports={build};
