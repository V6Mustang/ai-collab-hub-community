'use strict';
// Open the share link from a live, empty, offline town. Intercept the links
// in this tab so the headless context observes every request and response.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),A=require('node:assert/strict');
const {browser,pageFor,cache}=require('./fixture.cjs');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'../AI协作中心'));
const {launch}=require(path.join(dir,'town-local.cjs'));
async function main(){
 const b=await browser(),r=await launch({test:true}),{origin}=r.server;
 const out=path.join(cache,'preview10','share');fs.mkdirSync(out,{recursive:true});
 const result={screens:[],external:0,dispatches:0};
 try{
  for(const w of [1440,390,320])for(const lang of ['zh','en']){
   const c=await pageFor(b,origin,w,w>1000?920:844),p=c.page;
   const id=lang+'-'+w,base=origin+'/welcome.html?lang='+lang;
   try{
    await p.goto(origin+'/?lang='+lang+'#new');await c.wait('.demo-link');
    const a=p.locator('#page a.demo-link').first();
    A.equal(await a.getAttribute('target'),'_blank');
    A.match(await a.getAttribute('rel'),/noopener/);
    A.equal(await a.evaluate(x=>x.href),base+'#install');
    A.match(await a.innerText(),lang==='en'?/Share hub/:/分享协作中心/);
    await p.screenshot({path:path.join(out,id+'.png')});
    A.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),id);
    await p.locator('header [data-do=help]').click();
    await c.wait('.expl a.demo-link');
    const urls=await p.locator('.expl a.demo-link').evaluateAll(links=>links.map(a=>a.href));
    A.deepEqual(urls,['install','dev','use'].map(mode=>base+'#'+mode));
    for(const link of urls){
     await p.goto(link);const mode=link.split('#')[1];
     // Fragment changes in a single browsing context should switch the tab too.
     await p.locator('#'+mode+'[aria-pressed=true]').waitFor({timeout:2500});
     A.equal(await p.locator('#link').textContent(),'https://github.com/V6Mustang/ai-collab-hub-community');
     A.equal(await p.locator('html').getAttribute('lang'),lang==='en'?'en':'zh-CN');
    }
    A.deepEqual(c.errors,[],id);A.deepEqual(c.writes,[],id);A.ok(c.requests.every(x=>x.startsWith(origin+'/')));
    result.screens.push(id)
   }finally{await p.close()}
  }
  console.log(JSON.stringify(result))
 }finally{
  r.server.close();await b.close();
  if(path.dirname(r.dir)===os.tmpdir()&&/^town-launch-\w{6}$/.test(path.basename(r.dir))&&fs.realpathSync.native(r.dir)===r.dir)
   fs.rmSync(r.dir,{recursive:true,maxRetries:3,retryDelay:100})
 }
}
main().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1});
