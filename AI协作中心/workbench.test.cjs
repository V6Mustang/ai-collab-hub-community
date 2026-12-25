'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,name),'utf8');
const wb=read('workbench.js'),panel=read('panel.js');
test('Quick find, modal and drawer prevent background uploads, including clipboard images',()=>{
 const src=panel.slice(panel.indexOf('const canDrop='),panel.indexOf("$('modal').addEventListener('input'"))+panel.slice(panel.indexOf("document.addEventListener('paste',e=>{"));
 for(const type of ['jumpBox','modal','drawer','none']){
  const listeners={},uploads=[],document={addEventListener:(k,fn)=>listeners[k]=fn,body:{classList:{contains:k=>type==='drawer'&&k==='showNav',remove(){},add(){}}},querySelector:k=>k==='dialog[open]'&&['jumpBox','modal'].includes(type)};
  vm.runInNewContext(src,{document,state:{project:{}},window:{},page:()=>'new',working:false,connected:true,alertError(){},uploadFiles:async(files,attach)=>uploads.push([files.length,attach])});
  const files=[{type:'image/png'}];let pastePrevented=false;
  listeners.paste({clipboardData:{files},preventDefault(){pastePrevented=true}});
  listeners.drop({dataTransfer:{files},preventDefault(){}});
  assert.equal(uploads.length,type==='none'?2:0);assert.equal(pastePrevented,type==='none')
 }
});
function shell(narrow=false){
 const el={},events={},flags=new Set(),navFocus=[],drawer={};
 const classes={toggle(k,v){if(v)flags.add(k);else flags.delete(k)},contains:k=>flags.has(k)};
 const document={addEventListener:(k,f)=>events[k]=f,body:{classList:classes},querySelector(s){if(s==='.main')return $('main');if(s.includes('menu'))return $('drawer');if(s==='dialog[open]')return this.modal||null;return null},querySelectorAll:()=>[]};
 function $(id){return el[id]??=( {id,style:{},childNodes:[{nodeType:3,textContent:id}],dataset:{icon:'doc'},classList:classes,addEventListener(k,f){this['e'+k]=f},querySelector(s){return $(s)},querySelectorAll:()=>[],insertAdjacentHTML(){},replaceChildren(){},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},showModal(){document.modal=this},close(){document.modal=null;this.eclose()},focus(){document.activeElement=this;navFocus.push(id)},isConnected:true} )}
 $('drawer')['aria-expanded']='false';
 const ctx={document,window:{addEventListener(){}},langUI:{en:false},$,matchMedia:()=>({matches:narrow,addEventListener(){}}),state:null,working:false,phase:{done:'ok'},ChatUI:{title:'chat'},AutoUI:{title:'auto'},icon:()=>'',esc:s=>s.replaceAll('<','&lt;'),go:k=>ctx.dest=k};
 vm.runInNewContext(wb,ctx);
 const key=k=>events.keydown({ctrlKey:k==='k',key:k,preventDefault(){}});
 ctx.state={allTasks:[],flows:[]};
 return {ctx,$,key,document}
}
test('Escape closes the top dialog before the drawer, preserving inert and focus state',()=>{
 const {ctx,$,key,document}=shell(true);
 ctx.Workbench.menu(true);assert.equal($('main').inert,true);
 document.modal=$('modal');key('Escape');assert.equal($('main').inert,true);
 document.modal=null;key('Escape');assert.equal($('main').inert,false);
 assert.equal($('drawer')['aria-expanded'],'false');assert.equal(document.activeElement,$('drawer'));
 $('brief').focus();key('k');assert.equal(document.activeElement,$('jumpTerm'));$('jumpTerm').value='unmatched';$('jumpTerm').oninput();
 assert.equal($('jumpTerm')['aria-expanded'],'false');assert.equal($('jumpList').hidden,true);
 $('jumpClose').onclick();assert.equal(document.activeElement,$('brief'));
 key('k');$('jumpBox').getBoundingClientRect=()=>({left:20,right:400,top:20,bottom:350});
 $('jumpBox').eclick({target:$('jumpBox'),clientX:5,clientY:5});assert.equal(document.modal,null);

 assert.match(panel,/e.key==='Escape'&&!globalThis.Workbench/);
});
test('Quick find can reach result 41, safely escapes titles and keeps archived and child records out',()=>{
 const {ctx,$,key}=shell();
 const tasks=Array.from({length:41},(_,i)=>({id:'t-'+String(i).padStart(16,'0'),title:'<brief'+i,status:'done'}));
 ctx.state.allTasks=[...tasks,{...tasks[0],archived:true},{...tasks[0],flowId:'hidden'}];
 key('k');const term=$('jumpTerm');term.value='brief';term.oninput();
 assert.match($('matchCount').textContent,/^41 /);assert.ok(!$('jumpList').innerHTML.includes('<brief'));assert.match($('jumpList').innerHTML,/&lt;brief40/);
 term.onkeydown({key:'ArrowUp',preventDefault(){}});term.onkeydown({key:'Enter',preventDefault(){}});assert.equal(ctx.dest,tasks[40].id);
});
test('Recent tasks show an autonomous run only once, while keeping its jobs intact',()=>{
 const {ctx}=shell(),rows=[{flowId:'a'},{flowId:'a'},{id:'z'},{id:'hidden',archived:true}];
 const list=ctx.Workbench.recent(rows,[{id:'a',topic:'brief',status:'done'}]);
 assert.equal(list.length,2);assert.equal(list[0].id,'a');assert.equal(list[1].id,'z');assert.equal(rows.length,4)
});
