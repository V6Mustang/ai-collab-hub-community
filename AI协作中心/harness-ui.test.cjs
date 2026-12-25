'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),p=require('node:path');
const read=file=>fs.readFileSync(p.join(__dirname,file),'utf8');
function render(){
 const ids=['codex','claude','gemini'],names={codex:'Codex',claude:'Claude',gemini:'Gemini'};
 const nodes={},$=id=>nodes[id]??={classList:{toggle(){}},querySelector:()=>$(id+'-button'),addEventListener(){}};
 const state={rulesEnabled:true,project:{members:ids},agents:Object.fromEntries(ids.map(a=>[a,{nativeImage:a==='gemini',online:true,relay:true,vision:true}]))};
 const draft={agents:ids.slice(),useRelay:false,relayIds:[],fileIds:[]};
 const context={window:{},ids,names,state,draft,working:false,$,document:{querySelector:$},syncDraft(){},icon:()=>'',person:a=>names[a],btn:()=>'',esc:s=>String(s??'').replaceAll('<','&lt;'),live:s=>s==='running'};
 vm.runInNewContext(read('harness-ui.js'),context);
 return {...context.window.HarnessUI,context,state,draft,$}
}
test('native generation is an explicit, recipient-narrowing choice and locks original collection',()=>{
 const h=render();
 assert(!h.option().includes('checked'));
 h.choose(true);
 assert.deepEqual(h.draft.agents,['gemini']);
 assert.equal(h.check(),'');
 assert.equal(h.$('collectRaw').disabled,true);
 assert.equal(h.draft.useRelay,true);
 assert.equal(h.$('card-claude-button').disabled,true);
 assert.match(h.$('imageHint').textContent,/Nano Banana/);
 h.choose(false);
 assert.equal(h.draft.useRelay,false);
 h.draft.agents=['codex'];
 h.choose(true);
 assert.deepEqual(h.draft.agents,[]);
 assert.match(h.check(),/选择/);
 h.draft.relayIds=['w-0000000000000000'];
 h.choose(false);
 assert.equal(h.draft.useRelay,true)
});
test('native tasks are blocked after a disconnect or global deactivation, without silently downgrading',()=>{
 const h=render();
 h.choose(true);
 for(const key of ['nativeImage','online','vision','relay']){
  h.state.agents.gemini[key]=false;
  assert.match(h.check(),/没有可用/);
  h.state.agents.gemini[key]=true
 }
 h.state.rulesEnabled=false;
 assert.match(h.check(),/已关闭/);
 assert.equal(h.draft.toolMode,'image');
 h.choose(false);
 assert(!h.check())
});
test('tool reports remain distinct from file verification and never inject HTML',()=>{
 const h=render(),t={toolMode:'image'},j={toolReceipt:{status:'reported',name:'<svg>',detail:'<img onerror=1>'}};
 assert.doesNotMatch(h.receipt(j,t),/<img|<svg|原图已核验/);
 assert.match(h.receipt(j,t),/成员自报/);
 j.toolReceipt.status='verified';
 assert.match(h.receipt(j,t),/原图已核验/);
 assert.match(h.receipt(j,t),/工具名（自报）/);
 for(const state of ['unavailable','missing']){
  j.toolReceipt.status=state;
  assert.match(h.receipt(j,t),/请求工具/);
  assert.doesNotMatch(h.receipt(j,t),/自报/)
 }
 assert.match(h.receipt({status:'running'},t),/等待工具回执/);
 assert.equal(h.receipt({},{}),'')
});
test('global rules are loaded separately and save only the switch and custom preference',async()=>{
 const h=render(),calls=[];
 h.context.api=async(path,payload)=>{
  calls.push([path,payload]);
  return {enabled:true,agents:h.state.agents,custom:'</textarea><script>'}
 };
 h.context.showDialog=(_title,html)=>assert.doesNotMatch(html,/<script>/);
 await h.open();
 h.$('ruleCustom').value='图片保留原件';
 h.$('ruleEnabled').checked=true;
 h.$('modal').close=()=>{};
 h.context.sync=async()=>{};
 h.context.toast=()=>{};
 await h.save();
 assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['rules',null],['rules',{enabled:true,custom:'图片保留原件'}]])
});
test('native image hint never silently enables generation or shares a comparison',()=>{
 const h=render();
 h.draft.topic='请用 Nano Banana 重画头像';
 h.check();
 assert.equal(h.$('imageHint').hidden,false);
 assert.equal(h.draft.toolMode,undefined);
 assert.equal(h.draft.useRelay,false);
 const t={id:'t-1234567890123456',lead:'codex',toolMode:'image',jobs:[{status:'done',agent:'gemini',runId:'r-new',toolReceipt:{status:'verified'}}]};
 const input={id:'f-1234567890123456',name:'<original>.png',width:300,height:400,kind:'image'};
 h.state.files=[input];
 h.context.basePath='/api/p/home/';
 h.context.location={hash:'#'+t.id+'/compare/'+input.id};
 const img={id:'w-1234567890123456',lead:'codex',owner:'gemini',taskId:t.id,runId:'r-new',name:'new.jpg'};
 h.state.relay={items:[{...img,runId:'r-old'}]};
 assert.doesNotMatch(h.art(t),/<img/);
 h.state.relay.items.push(img);
 const page=h.art(t);
 assert.match(page,/原图对照/);
 assert.match(page,/relay\/codex\/w-1234567890123456/);
 assert.doesNotMatch(page,/<original>/);
 assert.match(page,/files\/f-1234567890123456\/view/);
 h.context.location.hash='#'+t.id+'/compare/f-0000000000000000';
 assert.doesNotMatch(h.art(t),/files\//);
 assert.equal(h.draft.fileIds.length,0);
});

test('workspace pagination distinguishes initial preview from fetched pages',()=>{
 const h=render(),job=through=>({agent:'codex',pageReads:[{index:1,size:23456,through}]});
 assert.match(h.label(job(0)),/仅首尾预览/);assert.match(h.label(job(12288)),/分页未取全.*12288\/23456/);
 assert.match(h.label(job(23456)),/分页已取全/);
})
