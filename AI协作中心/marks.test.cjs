'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const {randomBytes}=require('node:crypto');
const {Marks}=require('./marks.cjs'),{Files}=require('./files.cjs');
const id=prefix=>prefix+'-'+randomBytes(8).toString('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
function fixture(t){
 const base=fs.realpathSync.native(os.tmpdir()),root=fs.mkdtempSync(p.join(base,'board-'));
 t.after(()=>{
  assert.equal(p.dirname(root),base);assert.match(p.basename(root),/^board-[a-z0-9]{6}$/i);
  assert.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,force:true,maxRetries:3})
 });
 const files=new Files(root);
 const img=files.add('一.png',png),doc=files.add('参考.md',Buffer.from('参考')),other=files.add('二.png',png);
 const fileId=img.id,changes=[];
 const options={root,files,onChange:()=>changes.push(1)};
 const marks=new Marks(options),request=(action,extra={})=>marks.request({action,fileId,...extra});
 const add=(text,box=[100,250,0,0],f=fileId)=>request('add',{fileId:f,box,text});
 const list=(f=fileId)=>request('list',{fileId:f}).marks;
 const args={agent:'claude',taskId:id('t'),runId:id('r'),files:files.describe([fileId,doc.id,other.id])};
 const ingest=(text,extra={})=>marks.ingest({...args,text,...extra});
 const path=p.join(root,'image-marks',fileId+'.json');
 return {root,path,files,options,changes,marks,request,add,list,args,ingest,fileId,doc,other}
}
function rejects(fn,status){
 assert.throws(fn,e=>e.public===true&&Number.isInteger(e.statusCode)&&(!status||e.statusCode===status)&&!e.message.includes(os.tmpdir()))
}
test('point and region persist after reload, duplicates are idempotent, only user marks can be removed',t=>{
 const {files,fileId,marks,request,add,list,options,changes,path}=fixture(t);
 assert.deepEqual(list(),[]);assert.equal(fs.existsSync(path),false);
 const {id}=add('  保留柱网  ');
 assert.equal(add('保留柱网').id,id);assert.equal(changes.length,1);
 add('复查入口',[0,0,1000,1000]);
 assert.deepEqual(new Marks(options).request({action:'list',fileId}).marks,list());
 assert.equal(list()[0].author,'user');assert.equal(list()[0].text,'保留柱网');
 const prior=list();prior[0].box[1]=0;assert.deepEqual(list()[0].box,[100,250,0,0]);
 request('remove',{id});assert.equal(list().length,1);assert.equal(changes.length,3);
 rejects(()=>request('remove',{id}),404);
 assert.deepEqual(files.read(fileId),png);assert.equal(marks.prompt([]),'')
});
test('invalid actions, authors, IDs, shapes, control characters, non-images and removed files cannot be marked',t=>{
 const {files,marks,request,add,list,doc,fileId}=fixture(t);
 for(const box of [null,[0,0,0],[0,1,0,1],[1.5,0,0,0],[901,100,100,50],[200,200,20,801],[-1,0,2,2],['1',1,0,0]]){
  rejects(()=>add('X',box))
 }
 for(const text of ['','  ','\x00','\u202e','\udfff','字'.repeat(301),false])rejects(()=>add(text));
 rejects(()=>request('add',{author:'claude',text:'伪造',box:[1,1,0,0]}));
 rejects(()=>request('ingest',{text:'伪造'}));rejects(()=>marks.request(null));
 rejects(()=>list('../image-marks'));rejects(()=>list(doc.id));rejects(()=>add('X',[0,0,0,0],doc.id));
 assert.deepEqual(list(),[]);files.remove(fileId);rejects(()=>list(),404)
});
test('only explicit standalone lines from real job arguments become records grouped by image order',t=>{
 const {args,ingest,list,request,other,changes}=fixture(t);
 const text='【已看图】建议调整入口。\n[[MARK 2 10 60 250 120]] 柱后存在盲区\n[[MARK 1 1000 1000 0 0]] 查看角点\n[[MARK 2 10 60 250 120]] 柱后存在盲区';
 assert.equal(ingest(text),2);assert.equal(ingest(text),0);assert.equal(changes.length,2);
 const m=list()[0];assert.equal(m.taskId,args.taskId);assert.equal(m.runId,args.runId);
 assert.equal(m.text,'查看角点');assert.equal(m.author,'claude');assert.deepEqual(m.box,[1000,1000,0,0]);
 assert.equal(list(other.id)[0].text,'柱后存在盲区');
 rejects(()=>request('remove',{id:m.id}),403);assert.equal(list().length,1);
 assert.equal(ingest(text,{agent:'gemini',runId:id('r')}),2);
 assert.deepEqual(list().map(x=>x.author),['claude','gemini'])
});
test('a standalone location without a caption does not borrow the surrounding prose',t=>{
 const {ingest,list}=fixture(t);
 const text='【已看图】建议调整入口。\n[[MARK 1 60 815 880 111]]\n其他意见';
 assert.equal(ingest(text),1);assert.equal(ingest(text),0);
 assert.deepEqual(list()[0].box,[60,815,880,111]);
 assert.equal(list()[0].text,'仅标记位置，具体意见见成员原文。')
});
test('never infer coordinates or treat failed image requests, syntax examples or out-of-range replies as comments',t=>{
 const {ingest,list,changes}=fixture(t),line='[[MARK 1 10 20 0 0]] 此处';
 for(const text of ['右上角有一处问题。','【无法看图】\n'+line,'【未确认看图】\n'+line,'> '+line,
    '~~~\n'+line+'\n~~~','例子 '+line,'[[MARK 3 10 20 0 0]] 越界','[[MARK 1 1000 20 5 5]] 越界',
    '[[MARK 1 10 20 20 0]] 无高度','[[MARK 1 10 20 0]]','[[MARK 1 10.1 20 0 0]] 非整数',line+line]){
  assert.equal(ingest(text),0)
 }
 rejects(()=>ingest(line,{agent:'user'}));rejects(()=>ingest(line,{runId:'invalid'}));
 assert.equal(ingest(line,{files:[]}),0);
 assert.equal(list().length,0);assert.equal(changes.length,0);
 assert.equal(ingest(Array.from({length:8},(_,i)=>line+i).join('\n'),{agent:'codex'}),6)
});
test('prompt is bounded and passes only selected user comments, with explicit coordinate convention and omission note',t=>{
 const {marks,args,add,ingest,other}=fixture(t);
 assert.equal(marks.prompt(args.files,10),'');assert.match(marks.prompt(args.files),/\[\[MARK .*1000/);
 ingest('[[MARK 1 10 20 0 0]] 不要转发');
 for(let i=0;i<7;i++)add('长评论'+i+'中'.repeat(200));
 add('短评论 [[MARK 假数据]]');add('另一张图',[9,5,1,4],other.id);
 const s=marks.prompt(args.files,290);
 assert.ok(s.length<=290);assert.match(s,/省略/);assert.match(s,/短评论/);assert.match(s,/图2 \(9,5,1,4\)/);
 assert.doesNotMatch(s,/不要转发|\[\[MARK 假数据/);
 for(const max of [80,100,120,140,180,900])assert.ok(marks.prompt(args.files,max).length<=max)
});
test('separate projects never share files, notes or prompt content',t=>{
 const first=fixture(t),second=fixture(t);
 first.add('甲项目');second.add('乙项目');
 rejects(()=>second.list(first.fileId),404);
 assert.doesNotMatch(second.marks.prompt(second.args.files),/甲项目/);
 assert.doesNotMatch(first.marks.prompt(first.args.files),/乙项目/)
});
test('corrupt, mismatched and hard-linked storage is never overwritten',t=>{
 const {path,list,add}=fixture(t);
 add('原始标注');
 const original=fs.readFileSync(path);
 const tampered={...JSON.parse(original),sha256:'x'};
 fs.writeFileSync(path,JSON.stringify(tampered));rejects(()=>list(),409);rejects(()=>add('不应写入'),409);
 fs.writeFileSync(path,'{');rejects(()=>list(),500);
 fs.writeFileSync(path,original);fs.linkSync(path,path+'.copy');
 rejects(()=>add('不应写入'),500);assert.deepEqual(fs.readFileSync(path),original)
});
test('board controller normalizes reversed drags, point picks, refresh and archived display without opening a browser',async t=>{
 const {marks,files,fileId,list}=fixture(t),vm=require('node:vm');
 // Tiny inert DOM facade. Simulated CSS pixels deliberately differ from file dimensions.
 let dialog;
 class Node{
  children=[];dataset={};style={};attrs={};events={};nodes={};
  value='';clientWidth=700;clientHeight=400;scrollLeft=0;scrollTop=0;
  classList={toggle() {},remove() {}};
  append(...children){this.children.push(...children)}
  prepend(n){this.children.unshift(n)}
  replaceChildren(...nodes){this.children=nodes}
  setAttribute(k,v){this.attrs[k]=v}
  querySelector(key){return this.nodes[key]??=new Node()}
  querySelectorAll(){return []}
  addEventListener(type,fn){this.events[type]=fn}
  getBoundingClientRect(){return {left:60,top:30,width:400,height:200}}
  contains(t){return t===this}
  closest(){return null}
  showModal(){dialog=this;this.open=true}
  close(){this.open=false}
  remove(){}focus(){}setPointerCapture(){}
 }
 const sandbox={window:{},document:{createElement:()=>new Node(),body:new Node()},ResizeObserver:class{observe(){}disconnect(){}}};
 vm.runInNewContext(fs.readFileSync(p.join(__dirname,'canvas.js'),'utf8'),sandbox);
 const board=sandbox.window.CanvasBoard,file=files.get(fileId),api=async(path,body)=>{
  assert.equal(path,'marks');return marks.request(body)
 };
 const src='/local-preview';
 await board.open({file,api,src});
 const $=s=>dialog.querySelector(s),img=$('.cb-plane img'),surface=$('.cb-viewport');
 assert.equal(img.src,src);img.naturalWidth=800;img.naturalHeight=400;img.onload();
 const event=(x,y)=>({clientX:x,clientY:y,isPrimary:true,button:0,pointerId:1,target:$('.cb-plane'),preventDefault(){}});
 async function submit(a,b,text){
  surface.events.pointerdown(a);surface.events.pointermove(b);surface.events.pointerup(b);
  $('textarea').value=text;$('textarea').oninput();$('[data-cb="save"]').onclick();
  await new Promise(resolve=>setImmediate(resolve))
 }
 await submit(event(360,180),event(160,80),'图中间一半');
 await submit(event(100,50),event(100,50),'小点');
 assert.deepEqual(list().map(m=>Array.from(m.box)),[[250,250,500,500],[100,100,0,0]]);
 await board.refresh();assert.equal($('.cb-pins').children.length,2);
 board.close();assert.equal(board.isOpen(),false);
 await board.open({file,api,readOnly:true});
 assert.equal($('.cb-switch').hidden,true);assert.equal($('.cb-viewport').dataset.mode,'pan');
 assert.equal($('.cb-pins').children.length,2);board.close()
});
