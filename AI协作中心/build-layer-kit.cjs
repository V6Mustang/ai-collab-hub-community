'use strict';
// Rebuild from the same masks, drawing primitives and signed textures as the panel.
// No browser, running hub, project data, native graphics library or network needed.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {deflateRawSync,crc32}=require('node:zlib');
const filename='三人桌宠_分层原稿.zip';
const costumeSHA='1b7b25c36b7ee467010b09c461dfbd1326045bc50f920ef42f8a5596df3f43dc';
const sleevesSHA='3cede2fb61ad39e97a8bd306545a113e917596ca3cc86e81e97e3c6d6fa8a41b';
const characters={
  codex:['Codex','white-dragon.png','热可可','键盘与电脑','03fecb9a10c3aa58f0adc0b7e6b75d895b8d6eb28f64d0f711ba58e24cf526e1'],
  claude:['Claude','claude-amber.png','精装书','书本与羽毛笔','d04f5da1331cbec71c93ec4e469a4d6bf2bccb142353c05953d24d89d30272e0'],
  gemini:['Gemini','gemini-base.png','毛线球','星图与放大镜','6c2f9a6e24c369fb3b2f9b3a6244aed3f1d79486aa6ce5511d1f3ddfc879a9f3']
};
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=file=>fs.readFileSync(path.join(__dirname,file));
function loadArt(){
  const context=vm.createContext({window:{}},{codeGeneration:{strings:false,wasm:false}});
  for (const file of ['pet-parts.js','pet-art.js']){
    vm.runInContext(new TextDecoder('utf8',{fatal:true}).decode(read(file)), context, {filename:file,timeout:3000});
  }
  return context.window;
}
const ns='xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:xlink="http://www.w3.org/1999/xlink"';
const hidden=new Set(['rig-lash','rig-smile','rig-wink','rig-grin','rig-glints','rig-flush','rig-voice','rig-sleep','rig-star','work-item','work-effects','steam','glimmer']);
const names={
  shadow:'投影', lower:'身体', tail:'尾部', 'rear-hair':'背部发束', sleeves:'双臂', 'portrait-uv':'头部', 'avatar-pieces':'五官、发束与配饰',
  'head-crown':'头部轮廓','under-locks':'后发','face-plane':'连续脸底与腮红','hair-feather':'发型','hair-shell':'外发与轮廓','forelocks':'刘海与鬓发','roots':'发根','ink-eye':'睁眼','pupil-stack':'眼白与虹膜','cursor-iris':'虹膜与高光','upper-lid':'眼线','rig-sleep':'熟睡嘴型','rig-star':'发饰高光', steam:'热气',glimmer:'闪光',
  writing:'手写笔迹',process:'进度条',discovery:'星光', 'work-effects':'工作特效',idea:'灵感',codes:'工作符号',
  'symbol-waiting':'排队','symbol-paused':'暂停','symbol-error':'出错',
  'symbol-offline':'休息','symbol-celebrate':'庆祝'
};
const wrappers=new Set(['sleeve-left','sleeve-right','bounce','pet-upper','pet-head','mirror','tap-paw','tea','restbook','yarn','laptop','book','quill','lens']);
const escapeAttr=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');

// The rig emits a closed grammar of inline SVG tags with double-quoted attributes.
// Preserve drawing order, defs, transforms and clipping. Only unstyled layout
// wrappers are unwrapped so editing does not require opening empty parent layers.
function annotate(svg,id,head,api){
  const {PetParts:parts,PetArt:art}=api;
  const [who,,idle,work]=characters[id];
  const labels={...names,'rest-item':'待机道具 · '+idle,'work-item':'工作道具 · '+work};
  const clothing={...art.labels,sleeveL:'左臂 · '+art.labels.sleeveL,sleeveR:'右臂 · '+art.labels.sleeveR,rest:idle,desk:{codex:'笔记本电脑',claude:'书本',gemini:'星图'}[id],tool:id==='claude'?'羽毛笔与手臂':'放大镜与手臂'};
  const tally=new Map(),stack=[],layers=[];
  const layer=(key,label,off)=>{
    const index=(tally.get(key)||0)+1;
    tally.set(key,index);
    const suffix=index>1?'-'+index:'';
    const code='layer-'+id+'-'+key+suffix;
    layers.push({code,key,label,off});
    return ' id="'+code+'" inkscape:groupmode="layer" inkscape:label="'+escapeAttr(label)+'"'+(off?' style="display:none"':'');
  };
  const clean=head==='baseHead';
  const title=who+' · '+(clean?'完整头模（无眼口）':head?'头部分层':'全身分层');
  const dims=svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  assert(dims,'没有有效画布');
  const [width,height]=dims.slice(1).map(Number);
  assert.equal(width,head?1254:156);
  assert.equal(height,head?1440:184);
  const tagRE=/<\/?g\b[^>]*>/g;
  const source=svg
    .replace(' aria-hidden="true"','')
    .replace(/<g class="tail" *>\s*<\/g>/,'')
    .replace(/<svg\b([^>]+)>/,(_,attributes)=>'<svg'+attributes+' '+ns+
      (head?' fill="none" stroke="none" stroke-linecap="round" stroke-linejoin="round"':' width="'+width*10+'" height="'+height*10+'"')+'><title>'+title+'</title>')
    .replace(/(<\/defs>)(<ellipse\b[^>]*\/>)/,'$1<g class="shadow">$2</g>')
    .replace(/\s(href)=/g,' xlink:href=')
    .replace(/ clip-rule="evenodd"/g,' clip-rule="evenodd" fill-rule="evenodd"')
    .replace(/ (fill|stroke)="#([a-f\d]{6})([a-f\d]{2})"/ig,(_,attr,hex,a)=>
      ' '+attr+'="#'+hex+'" '+attr+'-opacity="'+(parseInt(a,16)/255).toFixed(4)+'"');
  const output=source.replace(tagRE,tag=>{
    if(tag==='</g>'){
      const row=stack.pop();
      assert(row,'分层的结尾没有对应的开头');
      return row.unwrap?'':tag;
    }
    const classes=(tag.match(/\bclass="([^"]*)"/)?.[1]||'').split(' ');
    const key=classes.find(n=>n.startsWith('symbol-'))||classes[0];
    const piece=tag.match(/ data-piece="([^"]+)"/)?.[1];
    const cloth=tag.match(/ data-cloth="([^"]+)"/)?.[1];
    const parent=stack.at(-1);
    const unwrap=!cloth&&!piece&&wrappers.has(key)&&/^<g class="[^"]+" *>$/i.test(tag);
    const k=cloth?'cloth-'+cloth:key;
    let name=cloth?clothing[cloth]:piece?parts.titles[piece]:labels[key];
    if(cloth==='trim')name=stack.some(row=>row.key==='rear-hair')?'后发':'尾巴';
    const canLayer=parent?.canLayer??true;
    if(!unwrap&&!name&&wrappers.has(key))name='造型';
    stack.push({key,unwrap,canLayer:canLayer&&(unwrap||!!name)});
    if(unwrap)return '';
    if(!name||!canLayer)return tag;
    assert(!tag.includes(' id="'),'命名图层发生 ID 冲突');
    return tag.slice(0,-1)+layer(k,name,hidden.has(key)||key.startsWith('symbol-'))+'>';
  });
  assert.equal(stack.length,0);
  const expressions=['left','right','lip','lash','smile','wink','grin','glints','flush','voice','sleep'];
  for(const piece of parts.all(id)){
    if(clean&&expressions.includes(piece)){
      assert(!layers.some(x=>x.key==='rig-'+piece),'头模中不应包含 '+piece);
      continue;
    }
    assert.equal(layers.filter(x=>x.key==='rig-'+piece).length,1,who+' 图层缺失或重复 '+piece);
  }
  if(!head)for(const key of art.keys(id)){
    assert.equal(layers.filter(x=>x.key==='cloth-'+key).length,1,who+' 服饰或道具图层缺失 '+key);
  }
  if(!head){
    assert.equal(layers.find(row=>row.key==='cloth-trim')?.label,id==='claude'?'后发':'尾巴');
    for(const key of ['sleeveL','sleeveR'])assert(layers.some(row=>row.key==='cloth-'+key&&row.label===clothing[key]&&!row.off));
  }
  assert(layers.some(x=>x.key==='face-plane'&&!x.off),'缺少完整脸底');
  if(clean)return {svg:output,layers:layers.length,hidden:layers.filter(row=>row.off).length};
  for(const key of ['rig-core','rig-left','rig-right','rig-lip',...(head?[]:['rest-item','lower'])]){
    assert(layers.some(row=>row.key===key&&!row.off),'默认图层缺失 '+key);
  }
  for(const key of ['rig-lash','rig-smile','rig-wink','rig-grin','rig-glints','rig-flush','rig-voice','rig-sleep',...(head?[]:['work-item','work-effects'])]){
    assert(layers.some(row=>row.key===key&&row.off),'未正确隐藏 '+key);
  }
  return {svg:output,layers:layers.length,hidden:layers.filter(row=>row.off).length};
}

function makeAsset(api,id,head,png,costume,sleeves){
  const source=head?api.PetParts.layer(id,head==='baseHead'?'baseHead':'',undefined,'folio-'):api.PetArt.draw(id,'folio');
  const {svg,layers,hidden}=annotate(source,id,head,api);
  const refs=[...svg.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  const ids=new Set(refs);
  assert.equal(ids.size,refs.length,'重复 SVG ID');
  for(const [,ref] of svg.matchAll(/(?:xlink:href="#|url\(#)([^")]+)/g))assert(ids.has(ref),'未找到 '+ref);
  const textures=new Map([[api.PetParts.source(id),png]]);
  if(!head){
    textures.set('/costume.png',costume);
    textures.set('/sleeves.png',sleeves);
  }
  assert.equal((svg.match(/<image\b/g)||[]).length,textures.size);
  for(const file of textures.keys())assert(svg.includes('xlink:href="'+file+'"'),'缺少纹理 '+file);
  assert.doesNotMatch(svg.replace(/xlink:href="\/(?:costume|sleeves|codex|claude|gemini-base)\.png"/g,''),/\b(?:href|src)="(?!#)|url\((?!#)|<(script|foreignObject|style)\b|\son\w+=|\bNaN\b|\bundefined\b|file:|[a-z]:\\|127\.0\.0\.1|\bapi[_ -]?(?:token|key)\b/i);
  const data=svg.replace(/xlink:href="(\/[^"]+)"/g,(_,file)=>'xlink:href="data:image/png;base64,'+textures.get(file).toString('base64')+'"');
  return {data:Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\n'+data+'\n'),layers,hidden};
}

// Classic ZIP, UTF-8 names, fixed timestamp. The manifest is closed and below ZIP64 limits.
function zip(entries){
  const data=[],directory=[];
  let offset=0;
  for(const [name,raw] of entries){
    const key=Buffer.from('三人桌宠_分层原稿/'+name),compressed=deflateRawSync(raw,{level:6});
    const local=Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(0x800,6);
    local.writeUInt16LE(8,8);
    local.writeUInt16LE(0x21,12);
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
function build({check=false,replace=false}={}){
  const api=loadArt(),entries=[],summary=[];
  const costume=read(path.join('avatars','costume.png'));
  assert.equal(sha(costume),costumeSHA,'服饰图集与核验的版本不符');
  const sleeves=read(path.join('avatars','sleeves.png'));
  assert.equal(sha(sleeves),sleevesSHA,'衣袖图集与核验的版本不符');
  for(const [id,[who,file,,,digest]] of Object.entries(characters)){
    const png=read(path.join('avatars',file));
    assert.equal(sha(png),digest,who+' 的头像与原始版本不符');
    assert.equal(png.readUInt32BE(16),1254);
    assert.equal(png.readUInt32BE(20),1254);
    const full=makeAsset(api,id,false,png,costume,sleeves),head=makeAsset(api,id,true,png);
    const clean=makeAsset(api,id,'baseHead',png);
    entries.push(['01_全身/'+who+'.svg',full.data],['02_头部/'+who+'.svg',head.data],['03_完整头模/'+who+'.svg',clean.data]);
    summary.push({name:who,pieces:api.PetParts.all(id).length,clothes:api.PetArt.keys(id).length,full:full.layers,head:head.layers});
  }
  const notes=[
    '# 三人桌宠 · 分层原稿',
    '',
    '解压后可直接用浏览器预览。用 Inkscape 打开 SVG，在「图层和对象」面板展开图层，点眼睛图标切换可见性。每份文件都已嵌入对应的原画，可离线单独使用。Gemini 的两侧卷发来自完整头模，五官单独分层。',
    '',
    '## 画布与头模',
    '',
    '- 01_全身保留待机姿势、手臂、服饰、工作道具和状态图标。画布为 1560 × 1840 像素，内嵌原头像、服饰道具图集和衣袖图集。',
    '- 02_头部使用统一的 1254 × 1440 像素透明画布。顶部对齐 1254 × 1254 原头像，底部留给发束。分件导出时选择整页，保留各层的相对位置。',
    '',
    '- 03_完整头模与头部同尺寸同位置，保留脸底、发型和配饰，没有眼睛和嘴型。可将 02_头部 中的眼睛和嘴型组原位复制到这里。',
    '',
    '| 角色 | 头部件 | 服饰与道具件 | 全身文件图层数 | 头部文件图层数 |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...summary.map(row=>'| '+row.name+' | '+row.pieces+' | '+row.clothes+' | '+row.full+' | '+row.head+' |'),
    '',
    '图层数计入父级、隐藏的表情和特效。发型和配饰保留原头像的纹理。每人的连续脸底覆盖整个脸部，眼白、虹膜、高光、睫毛与嘴型由独立矢量图层绘制。',
    '',
    '## 切换造型',
    '',
    '1. 在「双臂」组里可分别调整左袖和右袖。Claude 的「后发」和另两位的「尾巴」可单独移动。工作时隐藏「待机道具」，显示「工作道具」，按需打开「工作特效」。Codex 的两只手可以单独移动，Claude 和 Gemini 可以单独调整手持工具。',
    '2. 眨眼时隐藏「左眼」和「右眼」，显示「闭眼」。微笑用「笑眼」和「浅笑」，隐藏原嘴型。单眼只隐藏「左眼」，打开「俏皮眨眼」。星星眼保留原双眼，叠加「星瞳高光」。可配「红晕」。',
    '3. 休息时可以搭配「闭眼」「熟睡嘴型」和「休息」。先隐藏原本的眼睛与嘴型。',
    '4. 导出 PNG 时保留透明背景。编辑后另存为 Inkscape SVG，方便保留图层名和开关。',
    '',
    '这些文件保存了静态分层造型。动作时序由网页控制，修改独立 SVG 不会自动改动网页。',''
  ].join('\n');
  entries.push(['分层说明.md',Buffer.from(notes)]);
  const bytes=zip(entries);
  if(!check){
    const out=path.join(__dirname,filename);
    const prior=fs.lstatSync(out,{throwIfNoEntry:false});
    if(prior&&(!prior.isFile()||prior.nlink!==1))throw Error('同名路径不是普通文件。');
    if(!prior)fs.writeFileSync(out,bytes,{flag:'wx'});
    else if(!fs.readFileSync(out).equals(bytes)){
      if(!replace)throw Error('同名文件已存在。要更新这份生成包，请加 --replace。');
      fs.writeFileSync(out,bytes);
    }
  }
  return {filename,check,files:entries.length,bytes:bytes.length,sha256:sha(bytes),summary};
}
if(require.main===module){
  const opt=process.argv.slice(2);
  if(opt.length>1||(opt.length&&!['--check','--replace'].includes(opt[0])))throw Error('用法为 node build-layer-kit.cjs [--check | --replace]');
  console.log(JSON.stringify(build({check:opt[0]==='--check',replace:opt[0]==='--replace'}),null,2));
}
module.exports={build};
