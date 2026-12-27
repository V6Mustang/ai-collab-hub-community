'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),A=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {browser,pageFor,delay}=require('./fixture.cjs');
const app=path.resolve(process.argv[2]||path.join(__dirname,'../AI协作中心'));
const {launch}=require(path.join(app,'town-local.cjs'));
async function shortcuts(){
 const b=await browser(),room=await launch({test:true});
 const {origin}=room.server,results={files:0,hosted:0,external:0,writes:0};
 try{
  for(const [target,en,local]of [
    ['第一次使用.html',false,true],['Start Here.html',true,true],
    ['index.html?lang=en',true,true],['index.html?lang=zh',false,true],
    ['welcome.html?lang=zh#connect',false,false],['welcome.html?lang=en#members',true,false],
    ['Start%20Here.html',true,false]]){
   const c=await pageFor(b,local?'file:':origin,1024,768,{locale:'zh-CN'}),p=c.page;
   try{
    const [name,query]=target.split('?');
    const url=local?pathToFileURL(path.join(app,name)).href+(query?'?'+query:''):origin+'/'+target;
    await p.goto(url,{waitUntil:'commit'});
    await c.wait('#copy');
    A.equal(await p.locator('html').getAttribute('lang'),en?'en':'zh-CN');
    A.equal(await p.locator('#link').innerText(),'https://github.com/V6Mustang/ai-collab-hub-community');
    A.match(await p.locator('#prompt').inputValue(),/帮我装一下|install AI Collab Hub/);
    await p.locator('#use').click();
    A.match(await p.locator('#prompt').inputValue(),/Claude.*Gemini/);
    await p.locator('#dev').click();
    A.match(await p.locator('#prompt').inputValue(),/接着开发|Continue developing/);
    A.equal(c.writes.length,0);
    A(c.requests.every(r=>r.startsWith(local?'file:':origin+'/')&&!r.includes('/api/')));
    A.deepEqual(c.errors.filter(e=>!local||e.includes('http:')||e.includes('Content Security Policy')),[],target);
    A.deepEqual(await p.evaluate(()=>[document.body.scrollWidth<=innerWidth,!!document.querySelector('#dev[aria-pressed=true]')]),[true,true]);
    results[local?'files':'hosted']++
   }catch(e){console.error('Check entry',target,c.errors.length);throw e}
   finally{await p.close()}
  }
  console.log(JSON.stringify(results))
 }finally{
  await b.close();room.server.close();
  const dir=room.dir;
  if(path.dirname(dir)===os.tmpdir()&&/^town-launch-\w{6}$/.test(path.basename(dir))&&fs.realpathSync.native(dir)===dir)
   fs.rmSync(dir,{recursive:true,maxRetries:3,retryDelay:100})
 }
}
shortcuts().catch(e=>{console.error(e.stack?.slice(0,600));process.exitCode=1});
