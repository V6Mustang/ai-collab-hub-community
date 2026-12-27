'use strict';
// Start only the copy next door, with no access to any installed connector.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {start}=require('../AI协作中心/hub.cjs');
const {chromium}=require('playwright');
const base=path.join(__dirname,'..'),proof=path.join(base,'verification'),cache=path.join(base,'.checks');
async function browser(){
 const shell=path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
 return chromium.launch({headless:true,executablePath:process.env.TOWN_BROWSER||(fs.existsSync(shell)?shell:chromium.executablePath()),
  args:['--no-first-run','--disable-component-update','--disable-background-networking','--disable-sync']});
}
const people=['codex','claude','gemini'];
const example={title:'风铃湾的灯会邀请函',topic:'给第一次来风铃湾的邻居准备一份周六灯会邀请函。晚上六点在广场集合，先沿湖看花灯，再到码头放纸船。',
 agents:people,lead:'codex',instructions:{codex:'写好邀请页的时间与集合点。',claude:'写一段给邻居们的邀请文案。',gemini:'整理出发前要带的物品。'}};
const answers={claude:'一盏灯，换一个故事。\n\n周六傍晚六点，风铃广场见。沿着湖畔亮起的灯，我们一路散步到码头，送一只纸船去追月亮。',
 gemini:'出发前的小清单\n\n- [ ] 带一盏小灯，写上你的名字\n- [ ] 给纸船准备一张旧报纸\n- [ ] 湖边有风，记得带件薄外套',
 codex:'邀请页已经标出会合时间和地点。\n\n~~~html\n<time datetime="18:00">周六 18:00</time>\n<p>风铃广场 · 钟楼下集合</p>\n~~~'};
const host=()=>Object.fromEntries(people.map(a=>[a,{online:true,vision:true,reason:'示例连接'}]));
async function fixture(extra={},openHub=start){
 fs.mkdirSync(cache,{recursive:true});
 // Keep high-frequency atomic writes out of sync folders. The disposable
 // directory contains mock receipts only and never a user profile.
 const temp=fs.realpathSync.native(require('node:os').tmpdir());
 const root=fs.mkdtempSync(path.join(temp,'ai-town-mock-')),calls=[],agents=host();
 const dispose=()=>{
   assert.equal(path.dirname(root),temp);assert.match(path.basename(root),/^ai-town-mock-[a-zA-Z0-9]{6}$/);
   assert.equal(fs.realpathSync.native(root),root);
   assert.ok(!fs.lstatSync(root).isSymbolicLink());
   fs.rmSync(root,{recursive:true,maxRetries:5,retryDelay:120});
 };
 const drivers={classic:'conflict',check:async()=>{},agents:()=>agents,
  run:r=>new Promise((resolve,reject)=>{
   calls.push({...r,resolve,reject});
   r.signal.addEventListener('abort',()=>reject(Error('cancelled example')),{once:true});
  }),...extra};
 let app;
 try{app=await openHub({port:0,root,drivers})}catch(e){dispose();throw e}
 const origin=app.origin;
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);assert.notEqual(new URL(origin).port,'48733');
 let token=null;
 async function api(url='state',body){
  const headers={'X-AI-Hub-Panel':'2',Origin:origin},method=body?'POST':'GET';
  if(body){headers['Content-Type']='application/json';headers['X-AI-Hub-Token']=token}
  const r=await fetch(origin+'/api/p/home/'+url,{method,headers,body:body?JSON.stringify(body):undefined,redirect:'error'});
  const info=await r.json();if(!r.ok)throw Error(url+' '+r.status+' '+info.error);
  return info;
 }
 token=(await api()).key;
 const send=(changes={})=>api('tasks',{nonce:randomUUID(),...example,...changes});
 async function answer(agent,text=answers[agent]){
  const item=calls.find(c=>c.agent===agent&&!c.resolved);
  assert.ok(item,'mock not called: '+agent);item.resolved=true;
  item.resolve({text,model:'本地示例',source:'unavailable'});await delay(36);
 }
 let closed=false;
 function close(){
   if(closed)return;
   closed=true;app.close();
   setTimeout(dispose,180);
 }
 return {origin,api,send,answer,agents,calls,close};
}
async function pageFor(b,origin,w=1440,h=900,opts={}){
 for(const dir of [proof,cache,path.join(base,'preview')])fs.mkdirSync(dir,{recursive:true});
 const page=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,...opts});
 const errors=[],requests=[],writes=[];
 page.setDefaultTimeout(12500);
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,270))});
 page.on('pageerror',e=>errors.push(e.stack?.slice(0,500)||e.message));
 page.on('request',r=>{requests.push(r.url().slice(0,128));if(r.method()!=='GET')writes.push(r.method()+' '+r.url().slice(0,132))});
 await page.route('**/*',route=>{
   const link=route.request().url();
   if(link.startsWith(origin+'/')||/^(?:data|blob|about):/.test(link)||origin==='file:'&&link.startsWith('file:/'))return route.continue();
   errors.push('unexpected dependency '+link.slice(0,80));return route.abort();
 });
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 const shot=async(name,preview=false)=>{
  await page.screenshot({path:path.join(preview?path.join(base,'preview'):cache,name+'.png'),animations:'disabled',timeout:15000});
 };
 const wait=selector=>page.locator(selector).first().waitFor({state:'visible'});
 return {page,errors,requests,writes,shot,wait};
}
async function town(p){
 await p.locator('button.watchTown[data-town-open]').click();
 await p.locator('#townWatch canvas').waitFor();
 await p.locator('#townWatch .busy').waitFor({state:'hidden'});
 await p.waitForFunction(()=>{const host=document.querySelector('#townPortal');return host?.shadowRoot.querySelector('.tag')?.hasAttribute('data-action')});
}
module.exports={fixture,browser,pageFor,town,people,example,answers,host,base,proof,cache,delay};
