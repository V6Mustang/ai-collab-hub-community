'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
function renderer(timers={}){
 const ctx=vm.createContext({window:{},...timers});
 for(const name of ['pet-parts.js','pet-art.js'])vm.runInContext(script(name),ctx,{filename:name});
 return ctx.window;
}
const expected={
 codex:['left','right','lip','curl','ribbon','wing','wingR'],
 claude:['left','right','lip','bow','flower','charm'],
 gemini:['left','right','lip','earL','earR','curl','charm']
};
test('repeated taps rotate per character, cancel previous callbacks and keep work status',()=>{
 let serial=0;
 const pending=new Map();
 const {PetArt}=renderer({setTimeout(fn,ms){assert(ms>1000&&ms<1800);pending.set(++serial,fn);return serial},clearTimeout(key){pending.delete(key)}});
 const el={dataset:{id:'codex',mood:'working'},classList:new Set(['fidget'])};
 el.classList.remove=k=>el.classList.delete(k);
 assert.equal(PetArt.respond(el),'smile');
 const early=pending.get(serial);
 assert(!el.classList.has('fidget'));
 assert.equal(PetArt.respond(el),'wink');
 early();
 assert.equal(el.dataset.reaction,'wink');
 assert.equal(pending.size,1);
 el.dataset.id='claude';
 assert.equal(PetArt.respond(el),'smile');
 el.dataset.id='codex';
 assert.equal(PetArt.respond(el),'star');
 assert.equal(PetArt.respond(el),'smile');
 assert.equal(PetArt.respond(el,'star'),'star');
 pending.get(serial)();
 assert.equal(el.dataset.reaction,undefined);
 assert.equal(el.dataset.mood,'working');
 assert(!el.classList.has('boop'));
 assert.equal(pending.size,0);
});
test('each character has distinctive, separately exportable reaction art',()=>{
 const {PetParts}=renderer();
 for(const part of ['smile','wink','glints','grin']){
  const paths=new Set();
  for(const id of Object.keys(expected)){
   const art=PetParts.layer(id,part).split('data-piece="'+part+'"')[1];
   assert(art);
   paths.add(art.match(/ d="([^"]+)"/)[1]);
  }
  assert.equal(paths.size,3);
 }
});
test('the 22 costume, hand and prop cutouts can be exported separately',()=>{
 const {PetArt}=renderer();
 let total=0;
 for(const id of Object.keys(expected)){
  const svg=PetArt.draw(id);
  for(const key of PetArt.keys(id)){
   total++;
   const cut=PetArt.accessory(id,key,'data:image/png;base64,AAAA');
   assertLinked(cut);
   assert.equal(cut.match(/data-cloth=/g).length,1);
   assert(cut.includes('data-cloth="'+key+'"')&&PetArt.labels[key]);
   assert(svg.includes('data-cloth="'+key+'"'));
   assert.doesNotMatch(cut,/href="\//);
  }
 }
 assert.equal(total,22);
});
function assertLinked(markup){
 const refs=Array.from(markup.matchAll(/(?:href="#|url\(#)([^")]+)/g),m=>m[1]);
 const ids=Array.from(markup.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,'Every SVG id is unique');
 if(refs.length)assert(ids.length>0);
 for(const ref of refs)assert(ids.includes(ref),'missing '+ref);
 assert.doesNotMatch(markup,/\bundefined\b|NaN|<script|foreignObject|onerror=/i);
}
test('page loads the rig before the animated companions and keeps one portrait plus two common costume sheets per character',()=>{
 const app=script('index.html'),scripts=Array.from(app.matchAll(/<script defer src="\/([^"]+)"/g),m=>m[1]);
 assert(scripts.includes('pet-parts.js'));
 assert(scripts.indexOf('pet-parts.js')<scripts.indexOf('pet-art.js'));
 assert(scripts.indexOf('pet-art.js')<scripts.indexOf('pets.js'));
 const {PetArt}=renderer(),combined=[];
 for(const id of Object.keys(expected)){
  const svg=PetArt.draw(id);
  assert.deepEqual(Array.from(svg.matchAll(/<image .*?href="([^"]+)"/g),m=>m[1]),['/costume.png','/sleeves.png',id==='gemini'?'/gemini-base.png':'/'+id+'.png']);
  for(const layer of expected[id])assert(svg.includes('data-piece="'+layer+'"'));
  for(const layer of ['rig-core','rig-lash','rig-smile','rig-voice','work-item','rest-item'])assert(svg.includes(layer));
  combined.push(svg)
 }
 assertLinked(combined.join(''));
});
test('standalone exports share the same artboard, with only the requested component visible',()=>{
 const {PetParts}=renderer();
 const src='data:image/png;base64,AAAA';
 for(const id of Object.keys(expected)){
  const keys=PetParts.all(id);
  assert.equal(new Set(keys).size,keys.length);
  for(const k of expected[id])assert(keys.includes(k));
  for(const key of keys){
   const svg=PetParts.layer(id,key,src);
   assert.ok(PetParts.titles[key]);
   assert(svg.includes('viewBox="0 0 1254 1440"'));
   const texture=(id==='gemini'&&['tuftL','tuftR'].includes(key))||['core','wing','wingR','curl','earL','earR','ribbon','charm','bow','flower'].includes(key);
   assert.equal(svg.includes(src),texture,id+' '+key);
   if(!texture)assert.doesNotMatch(svg,/<image\b|<use\b/);
   assert.deepEqual(Array.from(svg.matchAll(/data-piece="([^"]+)"/g),m=>m[1]),[key]);
   assert.doesNotMatch(svg,/\shref="\/|<foreignObject/);
   assertLinked(svg)
  }
 }
});
test('Gemini uses the complete painted curls instead of fading the sides into generic locks',()=>{
 const {PetParts}=renderer();
 const base=PetParts.layer('gemini','baseHead');
 assert.doesNotMatch(base,/hair-feather|under-locks|fade"|\/gemini\.png/);
 assert.match(base,/href="\/gemini-base\.png"/);
 for(const side of ['tuftL','tuftR']){
  const lock=PetParts.layer('gemini',side);
  assertLinked(lock);
  assert.match(lock,/href="\/gemini-base\.png"/);
  assert.ok(lock.includes('data-piece="'+side+'"'));
  assert.ok(lock.includes('class="piece piece-'+side+'"'));
 }
 assert.ok(base.includes('earRoots'));
 assert.ok(!base.includes('expression-uv'));
});
test('Gemini portraits and animation use separate local artwork in both viewers',()=>{
 assert.match(script('hub.cjs'),/assets\['\/gemini-base\.png'\]/);
 assert.match(script('panel.js'),/gemini-portrait/);
 assert.match(script('build-parts.cjs'),/gemini-base\.png/);
 assert.match(script('build-layer-kit.cjs'),/gemini-base\.png/);
 const gallery=script('三人桌宠_动作与拆件.html');
 for(const name of ['gemini','gemini-base']){
  const png=fs.readFileSync(path.join(__dirname,'avatars',name+'.png'));
  assert.equal(png.readUInt32BE(16),1254);
  assert.equal(png.readUInt32BE(20),1254);
  assert.equal(png[25],6);
  assert.ok(gallery.includes('data:image/png;base64,'+png.toString('base64')));
 }
});
test('a complete expression-free head and the live portrait use the identical continuous foundation',()=>{
 const {PetParts}=renderer();
 for(const id of Object.keys(expected)){
  const src='data:image/png;base64,AAAA';
  const clean=PetParts.layer(id,'baseHead',src),full=PetParts.layer(id,'',src);
  assertLinked(clean);
  assert.doesNotMatch(clean,/eyeSocket|hidden-fringe|base-blank|pupil-stack|ink-eye|rig-(?:left|right|lip|lash|smile|wink|grin|sleep|voice|flush|glints)\b/);
  assert.equal(clean.match(/class="face-plane"/g)?.length,1);
  const start=clean.indexOf('<g class="rig-core"'),end=full.indexOf('<g class="rig-left"');
  assert(start>0&&end>start);
  assert.equal(clean.slice(0,end),full.slice(0,end));
  for(const name of expected[id].slice(3))assert(clean.includes('data-piece="'+name+'"'));
  const cutout=clean.match(/<clipPath id="[^"]+-aperture"[^>]*><path d="([^"]+)"/)[1];
  assert.equal(cutout.match(/M/g).length,1,'one continuous hairline and jaw, without eye holes');
  assert.match(cutout,/Z$/);
 }
});
test('iris tracking stays inside the eye white and every eyelid change is independent of the skin',()=>{
 const {PetParts}=renderer();
 const shapes=new Set();
 for(const id of Object.keys(expected)){
  for(const key of ['left','right','lash','wink','smile','lip','grin','voice','sleep']){
   const svg=PetParts.layer(id,key);
   assert.doesNotMatch(svg,/<image\b|<use\b|face-plane|cheekTone|eyeSocket|url\(#[^)]*skin\)/);
   if(['left','right'].includes(key)){
    assert.match(svg,/class="ink-eye".+?class="pupil-stack" clip-path="url\(#[^)]+\)".+?class="cursor-iris".+?class="upper-lid"/s);
   }else assert.doesNotMatch(svg,/class="cursor-iris"/);
   if(key==='lash')shapes.add(svg.match(/class="lash-draw"[^>]*><path[^>]* d="([^"]+)"/)[1]);
  }
 }
 assert.equal(shapes.size,3);
});
