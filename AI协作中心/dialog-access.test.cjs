'use strict';
// Exercise the live panel's dialog helpers with synthetic DOM elements only.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const js=read('panel.js'),html=read('index.html');
function fixture(en=false){
 const doc={},fields=[],timers=new Set();
 const node=()=>({isConnected:true,dataset:{},attributes:{},value:'',textContent:'',focus(){doc.activeElement=this},
  setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]}});
 const map=Object.fromEntries(['modal','dtitle','dcontent','dError','dStatus','toast','page','opener'].map(k=>[k,node()]));
 doc.body=node();doc.activeElement=map.opener;
 const {modal,dcontent}=map;
 modal.showModal=()=>{modal.open=true};modal.open=false;
 dcontent.contains=el=>fields.includes(el)||el?.button;
 dcontent.querySelector=()=>fields[0];
 dcontent.querySelectorAll=selector=>selector.includes('maxlength')?fields.filter(f=>'maxlength' in f.attributes):fields;
 const c=vm.createContext({$:id=>map[id],document:doc,langUI:{en},tPanel:s=>s,timer:null,pendingConfirm:null,
  setTimeout:fn=>{timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn)});
 vm.runInContext(js.slice(js.indexOf('let dialogOpener='),js.indexOf('function confirmBox('))+
  '\n'+js.match(/function alertError\(e\)\{[^\n]+/)[0],c);
 const button=(name='createSpace')=>({button:true,dataset:{do:name},classList:{contains:name=>name==='primary'}});
 const field=()=>{const f=node();f.attributes.maxlength='60';f.maxLength=60;fields.push(f);map.spaceName=f;return f};
 return {doc,map,c,modal,fields,button,field,expire:()=>[...timers].forEach(fn=>fn())}
}
test('named dialog provides independent live regions and keyboard focus target',()=>{
 assert.match(html,/<dialog[^>]+aria-labelledby="dtitle"/);
 assert.match(html,/id="dtitle"[^>]*tabindex="-1"/);
 assert.match(html,/id="dError"[^>]*role="alert"[^>]*aria-atomic="true"/);
 assert.match(html,/id="dStatus"[^>]*role="status"/);
 assert.match(js,/if\(dialogBlocked\(b\)\)return;act\(/);
 assert.match(js,/addEventListener\('close',dialogClosed\)/)
});
test('modal errors use textContent, persist after status expiry and disappear on replacement',()=>{
 const {c,map,doc,expire}=fixture();
 c.showDialog('First','form');const untrusted='<b>bad input</b>';c.alertError(Error(untrusted));
 assert.equal(map.dError.textContent,untrusted);assert.equal(map.dError.innerHTML,undefined);
 assert.equal(doc.activeElement,map.dError);
 c.toast('background update');assert.equal(map.dStatus.textContent,'background update');expire();
 assert.equal(map.dStatus.textContent,'');assert.equal(map.dError.textContent,untrusted);
 c.showDialog('Second','another');assert.equal(map.dError.textContent,'');assert.equal(doc.activeElement,map.dtitle);
 assert.equal(map.dtitle.textContent,'Second')
});
for(const en of [false,true])test('preserve long pastes, explain and focus invalid project input '+(en?'en':'zh'),()=>{
 const {c,map,doc,button,field}=fixture(en);
 const name=field();c.showDialog('Project','form');assert.equal(doc.activeElement,name);
 assert.equal(name.attributes.maxlength,undefined);assert.equal(name.dataset.dialogLimit,'60');
 name.value='  ';assert(c.dialogBlocked(button()));assert.match(map.dError.textContent,en?/project name/:/项目名称/);
 assert.equal(name.attributes['aria-errormessage'],'dError');assert.equal(name.attributes['aria-invalid'],'true');
 name.value='a'.repeat(60)+'end';assert(c.dialogInput(name));assert.match(map.dError.textContent,/3/);
 assert(c.dialogBlocked(button('renameSpace')));assert.equal(name.value.slice(-3),'end');
 assert.equal(c.dialogBlocked(button('close')),false);
 name.value='Revised';assert.equal(c.dialogInput(name),false);assert.equal(map.dError.textContent,'');
 assert.equal(name.attributes['aria-invalid'],undefined);assert.equal(c.dialogBlocked(button()),false)
});
test('restore focus on close or missing opener, ignore obsolete close events',()=>{
 const {c,map,doc,modal}=fixture();
 c.showDialog('First','x');c.showDialog('Second','y');c.alertError(Error('still here'));c.dialogClosed();
 assert.equal(map.dError.textContent,'still here');
 modal.open=false;doc.activeElement=doc.body;c.dialogClosed();assert.equal(doc.activeElement,map.opener);
 c.showDialog('Third','z');map.opener.isConnected=false;modal.open=false;doc.activeElement=doc.body;
 c.dialogClosed();assert.equal(doc.activeElement,map.page);c.toast('done');assert.equal(map.toast.textContent,'done')
});