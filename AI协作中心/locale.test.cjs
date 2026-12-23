'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
function fixture(lang){
 const location=new URL('http://localhost/?project=home&lang='+lang+'#new');
 const ctx=vm.createContext({URL,URLSearchParams,navigator:{language:'en-US'},location,document:{documentElement:{}}});
 ctx.window=ctx;
 for(const file of ['locale.js','strings-en.js','messages-en.js'])vm.runInContext(read(file),ctx,{filename:file});
 return ctx.HubLocale
}
test('language switching keeps the selected project and view, never rewrites assignments',()=>{
 const en=fixture('en'),zh=fixture('zh');
 assert.equal(zh.en,false);assert.equal(en.en,true);
 const url=new URL(zh.url('http://localhost/?project=home&lang=en#board'));
 assert.equal(url.hash,'#board');assert.equal(url.searchParams.get('project'),'home');assert.equal(url.searchParams.get('lang'),'zh');
 assert.equal(en.text('新建任务'),'New task');assert.equal(zh.text('新建任务'),'新建任务');
 assert.equal(en.text`<b>新建任务</b>${'新建任务'}`,'<b>New task</b>新建任务');
 const s={tasks:[{title:'新建任务',topic:'归档'}],projects:[{id:'custom',name:'默认项目'}],agents:{},presets:{}};
 const orig=JSON.stringify(s);en.localizeState(s);assert.equal(JSON.stringify(s),orig);
});
test('English character profiles cover every voice, clip and click line',()=>{
 const en=fixture('en'),s={presets:structuredClone(require('./personas.cjs').presets)};
 en.localizeState(s);
 for(const v of Object.values(s.presets)){
  for(const k of ['traits','title','name','nickname','voice','chat','avoid','lore','sample']){
   assert.ok(v[k]);assert.doesNotMatch(v[k],/[\u3400-\u9fff]/)
  }
  for(const c of v.clips)assert.doesNotMatch(c[1],/[\u3400-\u9fff]/)
 }
 const lines=read('pets.js').split('const reactions=')[1].split('let prefs=')[0];
 const quotes=Array.from(lines.matchAll(/tPets\('([^']+)'\)/g),m=>m[1]);
 assert.equal(quotes.length,52);
 for(const q of quotes){assert.doesNotMatch(en.text(q),/[\u3400-\u9fff<>]/)}
});
test('English catalogue cannot introduce markup into author templates',()=>{
 const ctx=vm.createContext({window:{}});
 vm.runInContext(read('strings-en.js'),ctx);
 for(const [key,value] of Object.entries(ctx.window.HubStrings)){
  assert.equal(typeof value,'string');assert.doesNotMatch(value,/[<>"\r\n]/,key)
 }
});
