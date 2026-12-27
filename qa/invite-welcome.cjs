'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {browser,pageFor,cache,delay}=require('./fixture.cjs');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'../AI协作中心'));
const source='https://github.com/V6Mustang/ai-collab-hub-community';
const screen=path.join(cache,'preview10','welcome');
async function verify(b,w,h){
 const c=await pageFor(b,'file:',w,h),p=c.page;
 try{
  await p.addInitScript(()=>{
   const clipboard={writeText:async v=>{window.testCopy=v}};
   Object.defineProperty(navigator,'clipboard',{value:clipboard})
  });
  await p.goto(pathToFileURL(path.join(dir,'快速开始.html')).href+'#zh');await c.wait('#copy');
  const prompt=p.locator('#prompt'),shot=async lang=>{
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   A.ok(await prompt.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'default message must fit');
   await p.screenshot({path:path.join(screen,w+'-'+lang+'.png'),fullPage:true})
  };
  const copy=async()=>{
   const before=await prompt.inputValue();await p.locator('#copy').click();
   A.equal(await p.evaluate(()=>window.testCopy),source+'\n'+before);A.ok((await p.locator('#status').innerText()).length)
  };
  A.equal(await p.locator('#link').innerText(),source);
  A.match(await prompt.inputValue(),/帮我装一下/);
  await p.locator('#only').click();A.equal(await p.evaluate(()=>window.testCopy),source);
  await copy();await shot('zh');
  await prompt.fill('装在当前电脑上');await p.locator('#use').click();
  const saved='写一封周末聚会邀请函';await prompt.fill(saved);
  await p.locator('#dev').click();await copy();A.match(await prompt.inputValue(),/接着开发.*进度/);
  await p.locator('#lang').click();await copy();A.equal(await p.locator('html').getAttribute('lang'),'en');
  await shot('en-dev');await p.locator('#use').click();await copy();A.match(await prompt.inputValue(),/Claude and Gemini/);
  await p.locator('#lang').click();A.equal(await prompt.inputValue(),saved);
  await p.locator('#reset').click();A.match(await prompt.inputValue(),/Claude.+Gemini/);
  await p.locator('#install').click();A.equal(await prompt.inputValue(),'装在当前电脑上');
  await p.locator('#lang').click();await shot('en');
  await prompt.fill('   ');await p.locator('#copy').click();A.match(await p.locator('#status').innerText(),/Add a request/);
  await p.locator('#reset').click();await copy();
  await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('blocked')};document.execCommand=()=>false});
  await p.locator('#copy').click();A.equal(await p.locator('#manual').inputValue(),source+'\n'+await prompt.inputValue());
  A.equal(await p.locator('#manual').evaluate(el=>el.selectionEnd-el.selectionStart===el.value.length),true);
  await p.locator('#only').click();A.equal(await p.locator('#manual').inputValue(),source);
  await p.locator('#use').click();A.equal(await p.locator('#manual').isVisible(),false);
  A.deepEqual(c.errors,[]);A.deepEqual(c.writes,[]);A.ok(c.requests.every(x=>x.startsWith('file:')));
  console.log(w,'copy, edit, switch workflow, switch language, reset, offline pass')
 }finally{await p.close()}
}
(async()=>{
 fs.mkdirSync(screen,{recursive:true});
 const b=await browser();try{for(const wh of [[1440,920],[390,844],[320,660]])await verify(b,...wh)}
 finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,530));process.exitCode=1});
