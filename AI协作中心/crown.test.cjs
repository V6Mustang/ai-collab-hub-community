'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'crown.js'),'utf8');

function fixture(){
 let onChange,refreshes=0;
 const targets=[],window={DeskPets:{refreshLead(){refreshes++}}};
 const element=name=>({
  name,attrs:{},children:[],
  setAttribute(k,v){this.attrs[k]=String(v)},
  removeAttribute(k){delete this.attrs[k]},
  append(child){this.children.push(child);child.remove=()=>this.children.splice(this.children.indexOf(child),1)}
 });
 const body={insertAdjacentHTML(_where,html){this.symbol=html},matches:()=>false,childElementCount:1,querySelectorAll:()=>targets};
 const document={body,createElementNS:(ns,name)=>{assert.equal(ns,'http://www.w3.org/2000/svg');return element(name)}};
 class MutationObserver{constructor(fn){onChange=fn}observe(){}}
 vm.runInNewContext(src,{window,document,MutationObserver});
 function add(cls,ancestors={}){
  const n=Object.assign(element('div'),{
   nodeType:1,isConnected:true,classList:{contains:id=>cls.split(' ').includes(id)},
   closest:q=>ancestors[q]||null,matches:()=>true,querySelector(){return this.children[0]}
  });
  targets.push(n);onChange([{type:'childList',addedNodes:[n]}]);return n
 }
 return {add,element,api:window.LeadCrown,refreshes:()=>refreshes,body,targets}
}
test('the selected lead moves between portraits and heads without stacking or replacing the art',()=>{
 const {api,add,refreshes,body}=fixture();
 const members=['codex','claude','gemini'];
 const faces=members.map(id=>add('portrait '+id));
 const heads=members.map(id=>add('pet-head',{'.buddy':{dataset:{id},closest:()=>null}}));
 assert.match(body.symbol,/id="lead-diadem"/);
 for(const id of [...members,'gemini','codex']){
  api.sync(id);
  for(const [i,key] of members.entries()){
   const expected=Number(id===key);
   assert.equal(faces[i].children.length,expected);
   assert.equal(heads[i].children.length,expected);
   if(expected){
    assert.equal(faces[i].children[0].attrs['aria-label'],'主 Agent');
    assert.equal(heads[i].children[0].attrs.href,'#lead-diadem');
   }
  }
 }
 assert.equal(refreshes(),3);
});
test('historical task rows retain their own leader and late canvas authors follow the current session',()=>{
 const {api,add}=fixture(),row={'.miniatures[data-lead]':{dataset:{lead:'claude'}}};
 const a=add('portrait claude',row),b=add('portrait gemini',row);
 api.sync('gemini');
 const avatar=add('cb-jump',{'.cb-card':{dataset:{author:'gemini'}}});
 const human=add('cb-jump',{'.cb-card':{dataset:{author:'user'}}});
 assert.deepEqual([a,b,avatar,human].map(n=>n.children.length),[1,0,1,0]);
 api.sync('__proto__');
 assert.equal(api.current,'codex');
 assert.deepEqual([a,b,avatar,human].map(n=>n.children.length),[1,0,0,0]);
});
test('changing the character inside a persistent inspector button clears its previous role',()=>{
 const {add,element,targets}=fixture();
 const buddy=Object.assign(element('button'),{dataset:{id:'codex'},closest:q=>q==='#pet-study'});
 add('pet-head',{'.buddy':buddy});
 assert.equal(buddy.attrs['aria-description'],'主 Agent');
 targets.pop();buddy.dataset.id='claude';
 const head=add('pet-head',{'.buddy':buddy});
 assert.equal(head.children.length,0);
 assert.equal(buddy.attrs['aria-description'],undefined);
});
