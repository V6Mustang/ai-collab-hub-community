'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),vm=require('node:vm');
const bytes=name=>fs.readFileSync(p.join(__dirname,name));
const text=name=>bytes(name).toString('utf8');
const window={};
vm.runInNewContext(text('rice.js'),{window});
const {layer,avatar,draw,parts}=window.Whale;
const matches=(s,re)=>Array.from(s.matchAll(re),m=>m[1]);
test('A3 multiple mounts use isolated SVG definitions and only local plates',()=>{
 const seen=new Set();
 const keys=['body','whole','avatar',...Object.keys(parts)];
 for(const svg of [avatar('card'),draw('dock'),draw('dock'),draw('bad" onerror="msg'),...keys.map(k=>layer('study',k))]){
  assert.doesNotMatch(svg,/undefined|NaN|<script|onerror=|onload=/);
  const ids=matches(svg,/ id="([^"]+)"/g);
  for(const id of ids){assert.ok(!seen.has(id));seen.add(id)}
  for(const id of matches(svg,/url\(#([^)]+)\)/g))assert.ok(ids.includes(id));
  for(const href of matches(svg,/href="([^"]+)"/g)){
   if(href.startsWith('#'))assert.ok(ids.includes(href.slice(1)));
   else assert.match(href,/^\/rice-(a3|a3-base|a3-trim|book)\.png$/);
  }
 }
 assert.throws(()=>layer('test','__proto__'));
 assert.equal(Object.hasOwn(window.Whale,'original'),false);
 assert.equal(window.Whale.portraitSrc,'/rice-a3-trim.png');
});
test('A3 clean face is independent of all expressions and every part exports at registered size',()=>{
 assert.equal(Object.keys(parts).length,16);
 for(const k of Object.keys(parts)){
  const svg=layer('aligned',k,true);
  assert.match(svg,/viewBox="0 0 1155 1362" width="1155" height="1362"/);
  assert.match(svg,/class="rice-figure rice-static"/);
  if(k==='baseHead'){
   assert.match(svg,/rice-a3-base\.png/);
   assert.doesNotMatch(svg,/rice-a3\.png|br-face|br-open|br-lip/);
  }
  if(['lash','smile','wink','sleep','happy','glints','lip'].includes(k))assert.doesNotMatch(svg,/<image /);
  if(['desk','pen'].includes(k))assert.match(svg,/rice-book\.png/);
 }
 const css=text('rice.css');
 assert.match(draw('test'),/rice-live/);
 assert.match(css,/\.rice-live :is\([^\n]+\.br-desk[^\n]+display:none/);
 assert.match(css,/\.rice-static \*\{animation:none!important/);
 for(const flag of ['prefers-reduced-motion:reduce','.pet-quiet','.stilled'])assert.ok(css.includes(flag));
});
test('one shared iris tone covers portraits, animated gaze and standalone eye layers only',()=>{
 for(const svg of [avatar('role'),draw('desk'),...['whole','avatar','left','right'].map(k=>layer('piece',k))]){
  assert.equal(matches(svg,/<filter id="([^"]+irisTone)"/g).length,1);
  assert.match(svg,/color-interpolation-filters="sRGB"/);
  assert.match(svg,/<feColorMatrix type="saturate" values="\.56"/);
  assert.match(svg,/<g filter="url\(#[^"]+irisTone\)"><use href="#[^"]+art"\/><\/g>/);
 }
 for(const k of Object.keys(parts).filter(k=>k!=='left'&&k!=='right'))assert.doesNotMatch(layer('piece',k),/irisTone/);
});
test('short back hair is shared by the avatar and body without replacing eyes and moving props',()=>{
 for(const svg of [draw('dock'),avatar('persona'),...['whole','base','body'].map(k=>layer('part',k))]){
  assert.match(svg,/rice-a3-trim\.png/);
 }
 for(const k of ['left','right','baseHead','rest','tail','hair','pen','desk'])assert.doesNotMatch(layer('part',k),/rice-a3-trim\.png/);
});
test('offline gallery is up to date and contains the verified art without network dependencies',()=>{
 const html=require('./build-whale.cjs').render();
 assert.ok(html===text('大肥鱼_动作与拆件.html'),'run node build-whale.cjs');
 assert.match(html,/connect-src 'none'/);
 assert.doesNotMatch(html,/<script [^>]*src=|<link [^>]*stylesheet/);
 for(const k of ['a3','a3-base','a3-trim','book']){
  const png='rice-'+k+'.png';
  assert.ok(html.includes('data:image/png;base64,'+bytes('avatars/'+png).toString('base64')));
  assert.ok(!html.includes("'/"+png+"'"));
 }
});
