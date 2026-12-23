'use strict';
const tCanvas=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

(()=>{
 let active;
 const labels={user:tCanvas('我'),codex:'Codex',claude:'Claude',gemini:'Gemini'};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const el=(tag,cls,text)=>{
  const node=document.createElement(tag);if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node
 };
 const button=(cls,text,title)=>{
  const b=el('button',cls,text);b.type='button';
  if(title){b.title=title;b.setAttribute('aria-label',title)}
  return b
 };
 const layout=[
  '<div class="cb-title"><div class="cb-file"><b></b><small></small></div>',
  tCanvas('<button data-cb="use" hidden>加入任务</button><button class="cb-x" data-cb="close" aria-label="关闭画布" title="关闭画布">×</button></div>'),
  '<div class="cb-main"><div class="cb-view">',
  tCanvas('<div class="cb-tools"><div class="cb-switch"><button data-cb="draw" aria-pressed="true">标注</button><button data-cb="pan" aria-pressed="false">拖动</button></div>'),
  tCanvas('<div class="cb-zoom"><button data-cb="minus" aria-label="缩小">−</button><button data-cb="fit" title="适应窗口" aria-label="适应窗口">适应</button><button data-cb="plus" aria-label="放大">＋</button><button data-cb="actual" title="原图尺寸">1:1</button></div>'),
  tCanvas('<button data-cb="layer" aria-pressed="true">隐藏标注</button></div>'),
  tCanvas('<div class="cb-viewport" tabindex="0" aria-label="图片画布，点选或拖动框选。按住空格可平移。">'),
  '<div class="cb-bounds"><div class="cb-plane" hidden><img draggable="false" alt=""><div class="cb-pins"></div><div class="cb-draft"></div></div></div>',
  tCanvas('<div class="cb-loading">正在读取原图…</div></div>'),
  tCanvas('<div class="cb-hint">点一下标记位置，按住拖动框选区域。滚轮缩放，空格拖动。</div></div>'),
  tCanvas('<section class="cb-disc"><div class="cb-summary"><div class="cb-row"><b>画布评论</b><span class="cb-count"></span><button data-cb="reset">全选</button></div>'),
  tCanvas('<div class="cb-filters" role="group" aria-label="按成员筛选"></div></div>'),
  '<div class="cb-list"></div>',
  tCanvas('<div class="cb-write" hidden><div class="cb-row"><b></b><span class="cb-pos"></span><button data-cb="cancel">取消</button></div>'),
  tCanvas('<textarea rows="3" maxlength="300" placeholder="说说这里需要关注什么…" aria-label="标注评论"></textarea>'),
  tCanvas('<div class="cb-row"><span class="cb-length"></span><button class="primary" data-cb="save">保存标注</button></div></div>'),
  '<div class="cb-alert" role="status" hidden></div></section></div>'
 ].join('');
 function open({file,api,src,onUse,readOnly=false}){
  if(file?.kind!=='image'||typeof api!=='function')throw Error(tCanvas('请选择一张可用的图片。'));
  active?.close();
  const dialog=el('dialog','cb-dialog');
  dialog.setAttribute('aria-label',tCanvas('共享图片画布'));dialog.innerHTML=layout;
  const $=selector=>dialog.querySelector(selector),cmd=k=>$('[data-cb="'+k+'"]');
  const viewport=$('.cb-viewport'),plane=$('.cb-plane'),img=$('.cb-plane img'),layer=$('.cb-pins');
  const pending=$('.cb-draft'),loading=$('.cb-loading'),list=$('.cb-list'),filters=$('.cb-filters');
  const composer=$('.cb-write'),input=$('textarea'),alert=$('.cb-alert'),count=$('.cb-count');
  const visible=new Set(Object.keys(labels)),chips=new Map();
  const time=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  let rows=[],revision=0,current='',draft=null,mode='draw',busy=false,ready=false,grab=null,space=false,removeId='',closed=false;
  let naturalW,naturalH,fit,scale,auto=true,observer;
  const controls={refresh,close};
  active=controls;
  $('.cb-file b').textContent=file.name;$('.cb-file b').title=file.name;
  $('.cb-file small').textContent=tCanvas('共享画布 · ')+file.width+' × '+file.height;
  img.alt=file.name;cmd('use').hidden=readOnly||typeof onUse!=='function';
  if(readOnly){
   $('.cb-switch').hidden=true;
   viewport.setAttribute('aria-label',tCanvas('只读图片画布，拖动平移。'))
  }
  const message=(s='')=>{alert.textContent=s;alert.hidden=!s};
  function close(){
   if(closed)return;
   closed=true;revision++;observer?.disconnect();img.onload=img.onerror=null;
   if(dialog.open)dialog.close();
   dialog.remove();if(active===controls)active=null
  }
  function setLayer(on){
   layer.hidden=!on;cmd('layer').setAttribute('aria-pressed',String(on));
   cmd('layer').textContent=on?tCanvas('隐藏标注'):tCanvas('显示标注')
  }
  function setMode(value){
   mode=readOnly?'pan':value;
   for(const key of ['draw','pan'])cmd(key).setAttribute('aria-pressed',String(mode===key));
   viewport.dataset.mode=space||mode==='pan'?'pan':'draw';
   $('.cb-hint').textContent=readOnly?tCanvas('此画布只读。按住拖动查看细节。'):mode==='pan'?tCanvas('按住拖动查看细节，切回「标注」可继续评论。'):tCanvas('点一下标记位置，按住拖动框选区域。滚轮缩放，空格拖动。')
  }
  function adjust(scaleTo,cx,cy){
   if(!ready)return;
   const vw=viewport.clientWidth,vh=viewport.clientHeight;
   if(vw<=0||vh<=0)return;
   const r=plane.getBoundingClientRect(),v=viewport.getBoundingClientRect();
   const x=Number.isFinite(cx)?cx:v.left+vw/2,y=Number.isFinite(cy)?cy:v.top+vh/2;
   const rx=r.width?(x-r.left)/r.width:.5,ry=r.height?(y-r.top)/r.height:.5;
   fit=Math.max(.0001,Math.min((vw-42)/naturalW,(vh-42)/naturalH));
   const min=Math.min(1,fit)*.4,max=Math.max(4,fit*6);
   scale=clamp(scaleTo||fit,min,max);
   plane.style.width=naturalW*scale+'px';plane.style.height=naturalH*scale+'px';
   const next=plane.getBoundingClientRect();
   viewport.scrollLeft+=next.left+rx*next.width-x;viewport.scrollTop+=next.top+ry*next.height-y;
   cmd('fit').textContent=Math.round(scale*1000)/10+'%';
   cmd('minus').disabled=scale<=min;cmd('plus').disabled=scale>=max
  }
  function zoom(value,x,y){
   if(!ready||grab)return;
   auto=!value;adjust(value,x,y)
  }
  function center(box){
   const r=plane.getBoundingClientRect(),v=viewport.getBoundingClientRect();
   viewport.scrollLeft+=r.left-v.left+r.width*(box[0]+box[2]/2)/1000-viewport.clientWidth/2;
   viewport.scrollTop+=r.top-v.top+r.height*(box[1]+box[3]/2)/1000-viewport.clientHeight/2
  }
  function marker(record,num,isDraft=false){
   const [x,y,w,h]=record.box;
   const shape=el('div','cb-marker'+(w?' cb-area':''));
   shape.dataset.author=record.author;
   shape.style.left=x/10+'%';shape.style.top=y/10+'%';
   shape.style.width=w/10+'%';shape.style.height=h/10+'%';
   const pin=isDraft?el('span','cb-pin','+'):button('cb-pin',num,labels[record.author]+' · '+record.text);
   shape.append(pin);
   if(!isDraft){
    shape.dataset.mark=record.id;
    pin.onclick=()=>select(record.id,true)
   }
   return shape
  }
  function highlight(){
   for(const x of dialog.querySelectorAll('[data-mark]'))x.classList.toggle('cb-current',x.dataset.mark===current)
  }
  function select(id,fromPin=false){
   const m=rows.find(r=>r.id===id);if(!m)return;
   current=id;highlight();setLayer(true);
   if(!fromPin)center(m.box);
   else{
    const card=list.querySelector('[data-mark="'+id+'"]');
    if(card)list.scrollTop+=card.getBoundingClientRect().top-list.getBoundingClientRect().top-8
   }
  }
  function card(m,num){
   const item=el('article','cb-card'),head=el('div','cb-row'),owner=el('span','cb-author',labels[m.author]);
   item.dataset.mark=m.id;item.dataset.author=m.author;
   const jump=button('cb-jump',null,tCanvas('定位第 ')+num+tCanvas(' 条标注'));
   jump.append(el('span','cb-number',num),owner);
   if(m.author!=='user'){
    const avatar=el('img','cb-avatar');avatar.src='/'+m.author+'.png';avatar.alt='';
    jump.insertBefore(avatar,owner)
   }
   jump.onclick=()=>select(m.id);head.append(jump,el('time','',time.format(new Date(m.createdAt))));
   if(m.author==='user'&&!readOnly){
    const remove=button('cb-remove',removeId===m.id?tCanvas('确认删除'):tCanvas('删除'));
    remove.disabled=busy;
    remove.onclick=()=>{
     if(removeId===m.id){void mutate({action:'remove',id:m.id});return}
     removeId=m.id;draw()
    };
    head.append(remove)
   }
   const detail=button('cb-comment',m.text);
   detail.onclick=()=>select(m.id);
   item.append(head,detail);return item
  }
  function draw(){
   const pos=list.scrollTop;
   layer.replaceChildren();list.replaceChildren();
   for(const [author,b] of chips){
    b.setAttribute('aria-pressed',String(visible.has(author)));
    b.title=labels[author]+' · '+rows.filter(m=>m.author===author).length+tCanvas(' 条')
   }
   let shown=0;
   rows.forEach((m,i)=>{
    if(!visible.has(m.author))return;
    shown++;layer.append(marker(m,i+1));list.append(card(m,i+1))
   });
   count.textContent=shown===rows.length?rows.length+tCanvas(' 条'):shown+' / '+rows.length+tCanvas(' 条');
   cmd('reset').disabled=visible.size===chips.size;
   if(!shown){
    const empty=el('div','cb-empty');
    empty.append(el('b','',rows.length?tCanvas('当前筛选没有评论'):tCanvas('还没有标注')),
     el('p','',rows.length?tCanvas('点击「全选」查看全部意见。'):readOnly?tCanvas('此画布只读。'):tCanvas('在图上点选或框选。保存后，下次派发这张图时会附上你的标注摘要。')));
    list.append(empty)
   }
   list.scrollTop=pos;highlight()
  }
  function updateInput(){
   $('.cb-length').textContent=input.value.length+' / 300';
   input.disabled=busy;cmd('save').disabled=busy||!input.value.trim()||!draft;cmd('cancel').disabled=busy
  }
  function showDraft(box,focus=false){
   draft=box;pending.replaceChildren();composer.hidden=!draft;
   if(!box){input.value='';updateInput();return}
   pending.append(marker({author:'user',box},'+',true));
   $('.cb-write b').textContent=box[2]?tCanvas('区域标注'):tCanvas('点标注');
   $('.cb-pos').textContent=Math.round(box[0]/10)+'% · '+Math.round(box[1]/10)+'%';
   updateInput();
   if(focus)input.focus({preventScroll:true})
  }
  async function refresh(){
   if(closed||busy)return;
   const ticket=++revision;
   try{
    const result=await api('marks',{action:'list',fileId:file.id});
    if(ticket!==revision||closed)return;
    if(JSON.stringify(rows)!==JSON.stringify(result.marks)){rows=result.marks;draw()}
   }catch(e){if(ticket===revision&&!closed)message(e.message||tCanvas('暂时无法读取标注。'))}
  }
  async function mutate(change){
   if(readOnly||busy||closed)return;
   busy=true;revision++;message();updateInput();
   try{
    const result=await api('marks',{...change,fileId:file.id});if(closed)return;
    rows=result.marks;removeId='';
    if(change.action==='add'){
     current=result.id;showDraft(null);visible.add('user');setLayer(true)
    }
    draw();
    if(change.action==='add')select(current,true)
   }catch(e){if(!closed)message(e.message||tCanvas('保存失败，请重试。'))}
   finally{
    busy=false;
    if(!closed){updateInput();for(const b of list.querySelectorAll('.cb-remove'))b.disabled=false;void refresh()}
   }
  }
  function save(){
   if(draft&&input.value.trim())void mutate({action:'add',box:draft,text:input.value.trim()})
  }
  function point(e){
   const r=plane.getBoundingClientRect();
   return [Math.round(1000*clamp((e.clientX-r.left)/r.width,0,1)),Math.round(1000*clamp((e.clientY-r.top)/r.height,0,1))]
  }
  function boxAt(e){
   const [x,y]=point(e),[a,b]=grab.start;
   if(Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<5||x===a||y===b)return [a,b,0,0];
   return [Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)]
  }
  viewport.addEventListener('pointerdown',e=>{
   if(!ready||busy||grab||e.button>1||!e.isPrimary||e.target.closest('button'))return;
   const pan=mode==='pan'||space||e.button===1;
   if(!pan&&!plane.contains(e.target))return;
   e.preventDefault();
   grab={id:e.pointerId,x:e.clientX,y:e.clientY,start:point(e),left:viewport.scrollLeft,top:viewport.scrollTop,pan};
   viewport.setPointerCapture(e.pointerId);viewport.classList.toggle('cb-moving',pan)
  });
  viewport.addEventListener('pointermove',e=>{
   if(!grab||grab.id!==e.pointerId)return;
   if(grab.pan){viewport.scrollLeft=grab.left+grab.x-e.clientX;viewport.scrollTop=grab.top+grab.y-e.clientY}
   else pending.replaceChildren(marker({author:'user',box:boxAt(e)},'+',true))
  });
  function release(e,cancel=false){
   if(!grab||grab.id!==e.pointerId)return;
   if(!grab.pan)showDraft(cancel?draft:boxAt(e),!cancel);
   grab=null;viewport.classList.remove('cb-moving')
  }
  viewport.addEventListener('pointerup',e=>release(e));
  viewport.addEventListener('lostpointercapture',e=>release(e,true));
  viewport.addEventListener('pointercancel',e=>release(e,true));
  viewport.addEventListener('wheel',e=>{
   if(!ready||e.ctrlKey||e.metaKey||!e.deltaY)return;
   e.preventDefault();zoom(scale*(e.deltaY<0?1.15:1/1.15),e.clientX,e.clientY)
  },{passive:false});
  dialog.addEventListener('keydown',e=>{
   if(e.target===input){
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();save()}
    return
   }
   if(e.code==='Space'&&!e.target.closest('button')){space=true;setMode(mode);e.preventDefault()}
  });
  dialog.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;setMode(mode)}});
  dialog.addEventListener('cancel',e=>{
   e.preventDefault();if(busy)return;
   if(draft)showDraft(null);else close()
  });
  dialog.addEventListener('close',close);
  dialog.addEventListener('paste',e=>e.stopPropagation());
  for(const type of ['dragover','drop'])dialog.addEventListener(type,e=>{e.preventDefault();e.stopPropagation()});
  dialog.addEventListener('click',e=>{
   if(removeId&&!e.target.closest('.cb-remove')){
    removeId='';for(const b of list.querySelectorAll('.cb-remove'))b.textContent=tCanvas('删除')
   }
   if(e.target===dialog&&(e.clientX<dialog.getBoundingClientRect().left||e.clientX>dialog.getBoundingClientRect().right||e.clientY<dialog.getBoundingClientRect().top||e.clientY>dialog.getBoundingClientRect().bottom)&&!draft&&!busy)close()
  });
  for(const [a,name] of Object.entries(labels)){
   const b=button('cb-chip',name);b.dataset.author=a;b.prepend(el('span','cb-dot'));
   b.onclick=()=>{if(visible.has(a))visible.delete(a);else visible.add(a);draw()};
   filters.append(b);chips.set(a,b)
  }
  cmd('reset').onclick=()=>{for(const a of chips.keys())visible.add(a);draw();setLayer(true)};
  cmd('close').onclick=close;
  cmd('use').onclick=async()=>{try{await onUse(file);close()}catch(e){message(e.message||tCanvas('暂时无法加入任务。'))}};
  cmd('draw').onclick=()=>{setMode('draw');viewport.focus({preventScroll:true})};
  cmd('pan').onclick=()=>{setMode('pan');viewport.focus({preventScroll:true})};
  cmd('layer').onclick=()=>setLayer(layer.hidden);
  cmd('minus').onclick=()=>zoom(scale/1.3);cmd('plus').onclick=()=>zoom(scale*1.3);
  cmd('fit').onclick=()=>zoom(0);cmd('actual').onclick=()=>zoom(1);
  cmd('save').onclick=save;cmd('cancel').onclick=()=>showDraft(null);input.oninput=updateInput;
  document.body.append(dialog);dialog.showModal();setMode('draw');draw();viewport.focus({preventScroll:true});
  observer=new ResizeObserver(()=>{if(!closed&&ready)adjust(auto?0:scale)});
  observer.observe(viewport);
  img.onload=()=>{
   if(closed)return;
   naturalW=img.naturalWidth;naturalH=img.naturalHeight;
   if(!naturalW||!naturalH){img.onerror();return}
   ready=true;loading.hidden=true;plane.hidden=false;adjust(0)
  };
  img.onerror=()=>{loading.textContent=tCanvas('原图不可用，请检查文件或连接。')};
  img.src=src||'/api/files/'+encodeURIComponent(file.id)+'/view';
  return refresh()
 }
 window.CanvasBoard=Object.freeze({open,close:()=>active?.close(),refresh:()=>active?.refresh(),isOpen:()=>!!active});
})();
