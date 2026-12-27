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
 function $(id){return el[id]??=( {id,style:{},childNodes:[{nodeType:3,textContent:id}],dataset:{icon:'doc'},classList:classes,addEventListener(k,f){this['e'+k]=f},querySelector(s){return $(s)},querySelectorAll:()=>[],insertAdjacentHTML(){},replaceChildren(){},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},showModal(){document.modal=this;this.open=true},close(){document.modal=null;this.open=false;this.eclose()},focus(){document.activeElement=this;navFocus.push(id)},isConnected:true} )}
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

test('board, recent items and quick find use one active workflow per parent and the latest review status',()=>{
 const {ctx,$,key}=shell(),wb=ctx.Workbench;
 Object.assign(ctx.phase,{running:'进行中',paused:'已暂停',interrupted:'已中断',error:'未完成'});
 const id='t-0000000000000001',f='a-0000000000000002',chat='a-0000000000000003';
 const flow={id:f,status:'running',topic:'流转',agents:['gemini'],updatedAt:'2026-01-02'};
 const root={id,title:'灯塔',status:'done',jobs:[{agent:'codex'}]};
 const session={id:'r-0000000000000004',multi:true,members:[{label:'Claude B',agent:'claude'}],updatedAt:'2026-01-01',status:'done',title:'项目会议'};
 const data=ctx.state={allTasks:[root,{id:'child',flowId:f,updatedAt:'2026-01-04'},
   {id:'arch',archived:true,flowId:f,updatedAt:'2026-01-09'},{id:'chapter',review:{rootId:id},status:'running'}],
   reviews:[{id,status:'paused',updatedAt:'2026-01-05'}],
   flows:[flow,{...flow,id:chat,mode:'chat',topic:'没有首条回复',updatedAt:'2026-01-03'}]};
 const start=JSON.stringify(data);
 const rows=wb.projectRows(data,[session]);
 assert.equal(JSON.stringify(data),start);
 assert.deepEqual(Array.from(rows,r=>r.id),['arch',id,f,chat,session.id]);
 assert.equal(rows[1].status,'paused');assert.equal(rows[2].updatedAt,'2026-01-04');
 assert.deepEqual(Array.from(rows.filter(r=>wb.selected(r,'attention')),r=>r.id),[id]);
 assert.deepEqual(Array.from(wb.recent(rows,data.flows),r=>r.id),[id,f,chat,session.id]);
 assert.ok(wb.matches(rows[4],'claude b'));assert.ok(!wb.matches({title:'Claude',terms:'t-abcdef'},'Claude B'));assert.ok(wb.matches(rows[1],'Codex 待处理'));
 assert.ok(!wb.matches(rows[1],'已完成'));
 key('k');$('jumpTerm').value='灯塔 已暂停';$('jumpTerm').oninput();
 assert.match($('matchCount').textContent,/^1 /);assert.match($('jumpList').innerHTML,/交叉评审/);
 $('jumpTerm').onkeydown({key:'Enter',preventDefault(){}});assert.equal(ctx.dest,id)
});
test('only current unresolved decisions count and completed replies retain missing copy alerts',()=>{
 const {ctx}=shell(),wb=ctx.Workbench;
 const root={id:'task',jobs:[{agent:'codex'}],status:'done',title:'decision'};
 const review={id:root.id,status:'done',currentId:'summary',steps:[{id:'summary'}],decisions:['private','secret']};
 const model={tasks:[root],reviews:[review],answered:{previous:[1],summary:[1,1,-1,3]}};
 const row=()=>wb.projectRows(model)[0];
 assert.equal(row().attention,'1 项待决定');assert.doesNotMatch(row().terms,/private|secret/);
 model.answered.summary.push(0);assert.equal(row().attention,'');
 review.currentId='unknown';assert.equal(row().attention,'');
 model.reviews=[];root.jobs[0].copyMissing=true;
 assert.equal(row().attention,'缺少共享副本');
 root.archived=true;assert.equal(row().attention,'');
});
test('a stopped task is not an automatic failure and recovered sessions keep uncertainty visible',()=>{
 const {ctx}=shell(),wb=ctx.Workbench;
 Object.assign(ctx.phase,{stopped:'已停止',partial:'部分完成',interrupted:'已中断',error:'未完成'});
 const r={id:'r',multi:true,status:'stopped'},row=()=>wb.projectRows({tasks:[]},[r])[0];
 assert.equal(row().attention,'');r.recoverable=true;assert.equal(row().attention,'可继续');
 r.needsHandoff=true;assert.equal(row().attention,'确认接替');
 Object.assign(r,{status:'done',needsHandoff:false,uncertain:1});
 assert.equal(row().attention,'核对回执');assert.ok(wb.selected(row(),'end'));assert.ok(!wb.selected(row(),'live'));
});

test('quick find follows the highlighted ID across a live reorder, even with identical titles',()=>{
 const {ctx,$,key}=shell(),wb=ctx.Workbench;
 const row=i=>({id:'t-'+String(i).padStart(16,'0'),title:'月光集市',status:'done',updatedAt:'2026-01-0'+i});
 ctx.state.allTasks=[row(1),row(2),row(3)];
 key('k');const term=$('jumpTerm');term.value='月光集市';term.oninput();
 const press=key=>term.onkeydown({key,preventDefault(){}});
 press('ArrowDown');
 ctx.state.allTasks.unshift(row(4));wb.refreshSearch();
 assert.match($('matchCount').textContent,/^4 /);assert.equal(term.value,'月光集市');
 press('Enter');assert.equal(ctx.dest,row(2).id)
});
test('a vanished selection requires an explicit new choice instead of opening its neighbour',()=>{
 const {ctx,$,key}=shell(),wb=ctx.Workbench;
 const row=i=>({id:'t-'+String(i).padStart(16,'0'),title:'海边集市',status:'done'});
 ctx.state.allTasks=[row(1),row(2),row(3)];
 key('k');const term=$('jumpTerm');term.value='海边集市';term.oninput();
 const press=key=>term.onkeydown({key,preventDefault(){}});
 press('ArrowDown');ctx.state.allTasks[1].archived=true;wb.refreshSearch();
 assert.match($('matchCount').textContent,/重新选择/);
 press('Enter');assert.equal(ctx.dest,undefined);assert.ok($('jumpBox').open);
 press('ArrowUp');assert.match($('matchCount').textContent,/^2 /);
 press('Enter');assert.equal(ctx.dest,row(3).id)
});

test('small title numbers do not match random IDs in the board or Ctrl+K',()=>{
 const {ctx,key,$}=shell(),wb=ctx.Workbench;
 ctx.state.allTasks=[
  {id:'t-15c1000000000a15',title:'码头 01',status:'done'},
  {id:'t-0d0f000000000123',title:'码头 15',status:'done'}
 ];
 const rows=wb.projectRows(ctx.state);
 const correct=term=>Array.from(rows.filter(row=>wb.matches(row,term)),r=>r.title);
 assert.deepEqual(correct('码头 15'),['码头 15']);
 assert.deepEqual(correct('0A15'),['码头 01']);
 assert.deepEqual(correct('t-15'),['码头 01']);
 assert.deepEqual(correct(rows[0].id),['码头 01']);
 key('k');const term=$('jumpTerm');term.value='码头 15';term.oninput();
 assert.match($('matchCount').textContent,/^1 /);assert.doesNotMatch($('jumpList').innerHTML,/码头 01/);
 term.onkeydown({key:'Enter',preventDefault(){}});assert.equal(ctx.dest,rows[1].id)
});
