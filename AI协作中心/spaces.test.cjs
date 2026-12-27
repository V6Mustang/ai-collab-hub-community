'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Spaces}=require('./spaces.cjs');

function fixture(t) {
  const base=fs.realpathSync.native(os.tmpdir());
  const root=fs.mkdtempSync(path.join(base,'ai-spaces-test-'));
  t.after(()=>{
    assert.equal(path.dirname(root),base);
    assert.match(path.basename(root),/^ai-spaces-test-[a-z0-9]{6}$/i);
    assert.equal(fs.realpathSync.native(root),root);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const events=[],s=new Spaces({root,onChange:id=>events.push(id)});
  const create=(name='新方案')=>s.act({action:'create',name}).id;
  return {root,s,events,create};
}
function reject(fn) {
  assert.throws(fn,e=>e.public===true&&e.statusCode>=400&&!e.message.includes(os.tmpdir()));
}
test('home, independent folders, public summaries and membership survive reopening',t=>{
  const {s,root,events}=fixture(t);
  assert.equal(s.list().length,1);
  assert.equal(s.list()[0].id,'home');
  assert.deepEqual(s.get('home').members,['codex','claude','gemini']);
  assert.equal(s.context('home'),'');
  const {id}=s.act({action:'create',name:'设计',members:['codex']});
  assert.match(id,/^p-[a-f0-9]{16}$/);
  assert.equal(s.directory(id),path.join(root,'spaces',id));
  assert.notEqual(s.directory(id),s.directory('home'));
  for(const p of ['home',id]) {
    for(const child of ['tasks','shared-files']) {
      const folder=path.join(s.directory(p),child);fs.mkdirSync(folder);
      fs.writeFileSync(path.join(folder,'marker'),p);
    }
  }
  s.act({action:'rename',id,name:'新设计'});
  const copy=s.act({action:'members',id,members:['claude','gemini']});
  copy.members.pop();s.list()[0].members.push('fake');
  assert.equal(s.get(id).name,'新设计');
  assert.deepEqual(s.get(id).members,['claude','gemini']);
  assert.deepEqual(events,[id,id,id]);
  const again=new Spaces({root});
  assert.deepEqual(again.list(),s.list());
  assert.deepEqual(again.get(id,{summary:true}),s.list().find(p=>p.id===id));
  for(const p of ['home',id])for(const child of ['tasks','shared-files'])
    assert.equal(fs.readFileSync(path.join(again.directory(p),child,'marker'),'utf8'),p);
});
test('confirmed memory is restorable and distinct from decisions, projects and unapproved outputs',t=>{
  const {s,root,create}=fixture(t),id=create();
  const initial=s.act({id,action:'memory',text:'已定偏好：明亮'});
  const first=initial.memoryVersions[0].id;
  initial.memoryVersions[0].text='被客户端改写';
  s.act({id,action:'memory',text:'后续版本'});
  s.act({id,action:'memory',text:''});
  assert.equal(s.context(id),'');
  const restored=s.act({id,action:'restoreMemory',versionId:first});
  assert.equal(restored.memoryCount,4);
  assert.equal(restored.memoryVersions[0].restoredFrom,first);
  assert.notEqual(restored.memoryVersions[0].id,first);
  assert.equal(restored.memory,'已定偏好：明亮');
  const d=s.act({id,action:'decision',text:'保留入口'}).decisions[0].id;
  s.act({id,action:'decision',text:'新增天窗'});
  s.saveVersion(id,{title:'自动答复',text:'未确认的观点'});
  assert.match(s.context(id),/明亮[\s\S]*新增天窗[\s\S]*保留入口/);
  assert.doesNotMatch(s.context(id),/后续版本|未确认|客户端/);
  assert.equal(s.context('home'),'');
  reject(()=>s.act({id:'home',action:'restoreMemory',versionId:first}));
  reject(()=>s.act({id:'home',action:'removeDecision',decisionId:d}));
  s.act({id,action:'removeDecision',decisionId:d});
  assert.doesNotMatch(s.context(id),/保留入口/);
  const brief=s.get(id,{summary:true});
  assert.equal(brief.decisionCount,1);assert.equal(brief.memoryCount,4);
  assert.equal(brief.versionCount,1);assert.equal(brief.memoryLength,restored.memory.length);
  assert.doesNotMatch(JSON.stringify(s.list()),/未确认|保留入口|明亮|新增天窗/);
  assert.deepEqual(new Spaces({root}).get(id),s.get(id));
});
test('context preserves full memory and every decision including emoji',t=>{
  const {s}=fixture(t),id='home';
  s.act({id,action:'memory',text:'甲'+'🥥'.repeat(1999)});
  const verify=()=>{
    const out=s.context(id);
    assert(out.length>2000&&out.isWellFormed());
    assert.doesNotMatch(out,/节选/);
    return out;
  };
  assert.match(verify(),/甲/);
  for(let n=0;n<5;n++)s.act({id,action:'decision',text:n+'🥥'.repeat(249)});
  assert.match(verify(),/甲🥥{1999}[\s\S]*4🥥[\s\S]*0🥥{249}/u);
  s.act({id,action:'memory',text:''});
  assert.doesNotMatch(verify(),/甲/);
});
test('save, line comparison, recovery and independent series retain provenance and all history',t=>{
  const {s,create,root}=fixture(t),id=create();
  const source={taskId:'t-0123456789abcdef',runId:'r-9876543210abcdef',agent:'claude'};
  const a=s.saveVersion(id,{title:'报告',text:'开头\n旧\n共同\n结尾',...source});
  const another=s.act({action:'saveVersion',id,title:'其他',text:'另一个成果'}).versions[0];
  const b=s.saveVersion(id,{title:'报告',text:'开头\r\n新\r\n共同\r\n补充\r\n结尾'});
  assert.deepEqual([a.number,another.number,b.number],[1,1,2]);
  const compared=s.compare(id,a.id,b.id);
  assert.deepEqual(compared.left,a);assert.deepEqual(compared.right,b);
  assert.deepEqual(compared.lines,[
    {type:'same',text:'开头'},{type:'remove',text:'旧'},{type:'add',text:'新'},
    {type:'same',text:'共同'},{type:'add',text:'补充'},{type:'same',text:'结尾'}
  ]);
  const old=s.restoreVersion(id,a.id);
  assert.equal(old.number,3);assert.equal(old.restoredFrom,a.id);
  assert.deepEqual(old,{...a,id:old.id,number:3,createdAt:old.createdAt,restoredFrom:a.id});
  const task={id:source.taskId,jobs:[{status:'done',agent:source.agent,runId:source.runId}]};
  assert.deepEqual([...s.versionsForJobs(id,task)],[['claude',2]]);
  const editions=s.editionsForJobs(id,task).get('claude').sort((x,y)=>x.number-y.number);
  assert.deepEqual(editions,[{number:1,createdAt:a.createdAt,restored:false},
    {number:3,createdAt:old.createdAt,restored:true}]);
  assert.equal(s.editionsForJobs(id,{...task,id:'t-9876543210fedcba'}).size,0);
  assert.equal(s.editionsForJobs(id,{...task,jobs:[{...task.jobs[0],status:'error'}]}).size,0);
  assert.equal(s.versionsForJobs('home',task).size,0);
  assert.equal(s.versionsForJobs(id,{...task,id:'t-9876543210fedcba'}).size,0);
  for(const patch of [{runId:'r-0123456789abcdef'},{agent:'codex'},{status:'running'}])
    assert.equal(s.versionsForJobs(id,{...task,jobs:[{...task.jobs[0],...patch}]}).size,0);
  assert.notEqual(old.id,a.id);
  assert(s.compare(id,a.id,old.id).lines.every(l=>l.type==='same'));
  const again=new Spaces({root});
  assert.deepEqual(again.get(id).versions,[old,b,another,a]);
  const latest=again.act({id,action:'restoreVersion',versionId:b.id});
  assert.equal(latest.versions[0].number,4);
  assert.equal(latest.versions[0].text,b.text);
  reject(()=>again.restoreVersion('home',a.id));
  reject(()=>again.compare('home',a.id,b.id));
});
test('extended version saves keep both historical UTF-16 maxima and bounded Unicode outputs after reopening',t=>{
  const {s,root}=fixture(t),id='home',title='成果';
  const prior=s.saveVersion(id,{title,text:'甲'.repeat(65536)});
  assert.equal(Buffer.byteLength(prior.text),196608);
  const text='🐳'.repeat(37333)+'x'.repeat(10666)+'é';
  assert.equal([...text].length,48000);assert.equal(Buffer.byteLength(text),160000);
  const extra=s.act({action:'saveVersion',id,title,text}).versions[0];
  for(const bad of ['x'.repeat(65537),'🐳'.repeat(20000)+'x'.repeat(28001),
    text.replace('x','é'),text.replace('x','\u0001'),text.slice(0,-1)+'\ud800']){
    reject(()=>s.saveVersion(id,{title,text:bad}))
  }
  const opened=new Spaces({root});
  assert.deepEqual(opened.get(id).versions,[extra,prior]);
  const restored=opened.restoreVersion(id,extra.id);
  assert.equal(restored.number,3);assert.equal(restored.sha256,extra.sha256);
  const again=new Spaces({root});
  assert.deepEqual(again.get(id).versions,[restored,extra,prior]);
  assert.deepEqual(again.compare(id,extra.id,restored.id).lines,[{type:'same',text}]);
  assert.equal(again.restoreVersion(id,prior.id).text,prior.text);
  assert.equal(fs.readdirSync(path.join(again.directory(id),'versions')).length,2)
});
test('editing an extended version preserves whitespace and blocks oversized text before save',async()=>{
  const vm=require('node:vm'),requests=[],errors=[],fields={vText:{},vTitle:{value:'Version'},modal:{close(){}}};
  let markup;
  const context=vm.createContext({URLSearchParams,location:{search:''},TextEncoder,
    btn:()=>'',esc:s=>s,$:k=>fields[k],toast(){},sync(){},api:async(route,data)=>requests.push(data),
    showDialog:(title,html)=>{markup=html},showDialogIssue:(message,field)=>errors.push({message,field}),systemText:s=>s});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'studio.js'),'utf8'),context);
  const text='\n'+'🐳'.repeat(20000)+'x'.repeat(27998)+' ';
  context.saved={id:'v',title:'Version',text};
  vm.runInContext("records={versions:[saved]};versionDialog('v')",context);
  assert.match(markup,/id="vText"[^>]*maxlength="96000"/);assert.equal(fields.vText.value,text);
  const save=()=>vm.runInContext("extraStudio('storeVersion')",context);
  for(const bad of [text+'x','🐳'.repeat(40001)]){
    fields.vText.value=bad;await save();
    assert.equal(errors.at(-1)?.field,fields.vText);assert.equal(fields.vText.value,bad);assert.equal(requests.length,0)
  }
  fields.vText.value=text;await save();
  assert.equal(requests.length,1);assert.equal(requests[0].text,text)
});
test('large completely different texts use bounded comparison and remain reconstructable',t=>{
  const {s}=fixture(t),id='home',title='长文';
  const a=s.saveVersion(id,{title,text:'\uFEFF'+('甲\n'.repeat(32000))});
  const b=s.saveVersion(id,{title,text:'乙\n'.repeat(32768)});
  const {lines}=s.compare(id,a.id,b.id);
  assert.equal(lines.filter(l=>l.type!=='add').map(l=>l.text).join('\n'),a.text);
  assert.equal(lines.filter(l=>l.type!=='remove').map(l=>l.text).join('\n'),b.text);
});
test('archived projects are readable, write-protected, restorable and never silently deleted',t=>{
  const {s,create,root}=fixture(t),id=create();
  const saved=s.saveVersion(id,{title:'提案',text:'第一版'});
  reject(()=>s.act({id:'home',action:'archive'}));
  s.act({id,action:'archive'});
  const again=new Spaces({root});
  assert(again.get(id).archived);
  assert.equal(again.get(id).versions[0].text,'第一版');
  reject(()=>again.act({id,action:'memory',text:'修改'}));
  reject(()=>again.restoreVersion(id,saved.id));
  reject(()=>again.act({id,action:'delete'}));
  again.act({id,action:'restore'});
  assert.equal(again.restoreVersion(id,saved.id).number,2);
});
test('bad fields, cross-project paths and malformed ids are rejected without a state change',t=>{
  const {s,events}=fixture(t),id='home',before=s.get(id);
  for(const bad of ['../home','home/../../','p-0000000000000000',null,[],{}]) {
    reject(()=>s.directory(bad));reject(()=>s.get(bad));
  }
  for(const members of [[],['fake'],['codex','codex'],['__proto__'],null])
    reject(()=>s.act({id,action:'members',members}));
  for(const input of [
    {action:'create',name:' '},{action:'rename',name:'a\nb'},{action:'rename',name:'x'.repeat(61)},
    {action:'memory',text:'x'.repeat(4001)},{action:'memory',text:'\ud800'},
    {action:'decision',text:'x'.repeat(501)},{action:'decision',text:'\x00'},
    {action:'saveVersion',title:'x',text:' '},{action:'saveVersion',title:'x',text:'x'.repeat(65537)},
    {action:'saveVersion',title:'x'.repeat(101),text:'x'},
    {action:'saveVersion',title:'x',text:'x',taskId:'../t'},
    {action:'saveVersion',title:'x',text:'x',runId:'bad'},
    {action:'saveVersion',title:'x',text:'x',agent:'unknown'}
  ])reject(()=>s.act({...input,id}));
  assert.deepEqual(events,[]);assert.deepEqual(s.get(id),before);
});
test('stale writers and interrupted snapshot saves never overwrite committed metadata',t=>{
  const {s,root,events}=fixture(t),id='home',stale=new Spaces({root});
  const before=s.act({id,action:'memory',text:'保留'});
  reject(()=>stale.act({id,action:'rename',name:'旧进程写入'}));
  const rename=fs.renameSync;
  const mock=t.mock.method(fs,'renameSync',(a,b)=>{
    if(path.basename(b)==='space.json')throw Error('simulated '+root);
    return rename(a,b);
  });
  try { reject(()=>s.act({id,action:'memory',text:'不应写入'})) }
  finally { mock.mock.restore() }
  assert.equal(events.length,1);
  assert.deepEqual(s.get(id),before);
  assert.deepEqual(new Spaces({root}).get(id),before);
  assert.deepEqual(fs.readdirSync(s.directory(id)).sort(),['space.json','versions']);
});
test('lightweight summaries skip bodies but corrupt or hard-linked versions cannot be read or restored',t=>{
  const {s,root}=fixture(t),id='home';
  const v=s.saveVersion(id,{title:'报告',text:'管理内容'});
  const file=path.join(s.directory(id),'versions',v.sha256+'.txt'),link=path.join(root,'test-link');
  fs.linkSync(file,link);
  reject(()=>s.get(id));fs.unlinkSync(link);
  fs.writeFileSync(file,'其他内容');
  assert.equal(s.list()[0].versionCount,1);
  assert.equal(s.get(id,{summary:true}).versionCount,1);
  reject(()=>s.get(id));reject(()=>s.restoreVersion(id,v.id));reject(()=>s.compare(id,v.id,v.id));
  const snapshot=path.join(s.directory(id),'space.json');
  fs.writeFileSync(snapshot,'{bad');
  reject(()=>new Spaces({root}));
  assert.equal(fs.readFileSync(snapshot,'utf8'),'{bad');
});
