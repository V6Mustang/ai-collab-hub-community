'use strict';
// Exercise the shipped script with a synthetic panel, clock and read-only API.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'connection-alerts.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const issue={id:'hash-1',agent:'gemini',harness:'Antigravity',code:'restart_required',reason:'连接版本过旧',
 action:'请手动重启客户端。',reasonEn:'Outdated connection',actionEn:'Restart the client manually.'};
const other={id:'hash-2',agent:'partner',harness:'Another client',code:'connection_check',
 reason:'<img src=x onerror=alert(1)>',action:'请核对连接配置。',reasonEn:'Check access',actionEn:'Verify your settings.'};
function events(){
 const handlers={};
 return {addEventListener(name,fn){(handlers[name]??=[]).push(fn)},
  emit(name,e={}){for(const fn of handlers[name]||[])fn(e)}}
}
function panel({en=false,alerts=[],storage=new Map(),hidden=false,editing=false,restricted=false}={}){
 let now=1234567890,active=true,otherDialog=false,canvas=false;
 const calls=[],timers=new Set(),classes=new Set(),map={},intervals=[];
 function createElement(tag){
  return {...events(),tag,children:[],attributes:{},open:false,shows:0,
   set id(value){map[value]=this},setAttribute(k,v){this.attributes[k]=v},
   set textContent(text){this.children=[text]},get textContent(){return this.children.map(el=>typeof el==='string'?el:el.textContent).join(' ')},
   append(...els){this.children.push(...els)},after(el){this.sibling=el},
   replaceChildren(...els){this.children=els},
   matches(s){return s.split(',').includes(tag)},
   showModal(){assert(!otherDialog&&!this.open);this.open=true;this.shows++},
   close(){this.open=false;this.emit('close');doc.emit('close')},
   set innerHTML(value){throw Error('Unexpected HTML interpolation')}
  }
 }
 map.connection=createElement('span');
 const body=createElement('body');
 body.classList={contains:name=>classes.has(name)};
 const doc={...events(),hidden,body,createElement,hasFocus:()=>active,activeElement:editing?createElement('textarea'):body,
  querySelector(s){assert.equal(s,'dialog[open]');return otherDialog||map.connectionAlerts?.open},
  getElementById:id=>map[id]};
 const localStorage={
  getItem(k){if(restricted===true)throw Error('No storage');return storage.get(k)??null},
  setItem(k,v){if(restricted)throw Error('No storage');storage.set(k,v)},
  removeItem(k){if(restricted)throw Error('No storage');storage.delete(k)}
 };
 const win={...events(),CanvasBoard:{isOpen:()=>canvas}};
 const c=vm.createContext({document:doc,window:win,HubLocale:{en},working:false,studioLock:false,Date:{now:()=>now},
  localStorage,agents:{gemini:{online:false}},response:{alerts},
  async api(...args){calls.push(args);if(c.response instanceof Error)throw c.response;return c.response},
  setInterval(fn,ms){intervals.push({fn,ms})},
  setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)}
 });
 vm.runInContext(script,c);
 assert.equal(intervals.length,1);
 assert.ok(intervals[0].ms>=5000);
 return {doc,win,c,calls,storage,map,classes,button:map.connectionNotice,dialog:map.connectionAlerts,
  async poll(next){if(next)c.response=next;intervals[0].fn();await tick()},
  refresh:()=>intervals[0].fn(),settle(){for(const fn of [...timers]){timers.delete(fn);fn()}},
  advance(ms){now+=ms},focus(on){active=on},otherDialog(on){otherDialog=on},canvas(on){canvas=on},
  verify(){assert.ok(calls.length);for(const args of calls)assert.deepEqual(args,['attention'])}}
}

test('an already open panel detects new issues across harnesses and renders each once as plain text',async()=>{
 const p=panel();await tick();
 assert.ok(!p.dialog.open&&p.button.hidden,'ordinary offline state is not an intervention');
 await p.poll({alerts:[issue,other,other]});
 assert.ok(p.dialog.open&&!p.button.hidden);
 assert.equal(p.dialog.attributes.role,'alertdialog');
 assert.equal(p.button.attributes['aria-haspopup'],'dialog');
 assert.equal(p.map.connectionIssues.children.length,2);
 for(const field of [issue.harness,issue.action,issue.reason,other.harness,other.action,other.reason,'需要手动重启','请检查连接','未重发请求'])
  assert.ok(p.dialog.textContent.includes(field),field);
 const row=p.map.connectionIssues.children[0];
 await p.poll();
 assert.equal(p.dialog.shows,1);assert.equal(p.map.connectionIssues.children[0],row);
 await p.poll({alerts:[other]});
 assert.ok(!p.dialog.textContent.includes(issue.harness)&&p.dialog.open);
 await p.poll({alerts:[]});
 assert.ok(!p.dialog.open&&p.button.hidden);
 assert.doesNotMatch(script,/\bNotification\b|requestPermission|\.innerHTML|\bfetch\(|XMLHttpRequest/);
 p.verify()
});

test('active edits, other dialogs, menus, canvases, background tabs and in-progress actions defer the question',async()=>{
 const p=panel({alerts:[issue],editing:true});await tick();
 assert.ok(!p.dialog.open&&!p.button.hidden);
 const controls=[{matches:()=>false,isContentEditable:true},p.doc.createElement('input'),p.doc.createElement('select')];
 for(const control of controls){
  p.doc.activeElement=control;p.doc.emit('focusout');p.settle();assert.ok(!p.dialog.open)
 }
 p.doc.activeElement=p.doc.body;p.otherDialog(true);await p.poll();assert.ok(!p.dialog.open);
 p.otherDialog(false);p.canvas(true);await p.poll();assert.ok(!p.dialog.open);
 p.canvas(false);p.focus(false);await p.poll();assert.ok(!p.dialog.open);
 p.focus(true);p.classes.add('showNav');await p.poll();assert.ok(!p.dialog.open);
 p.classes.clear();p.c.working=true;await p.poll();assert.ok(!p.dialog.open);
 p.c.working=false;p.c.studioLock=true;await p.poll();assert.ok(!p.dialog.open);
 p.c.studioLock=false;p.doc.emit('close');p.settle();assert.ok(p.dialog.open);
 const q=panel({hidden:true,alerts:[issue]});await tick();assert.equal(q.calls.length,0);
 q.doc.hidden=false;q.doc.emit('visibilitychange');await tick();assert.ok(q.dialog.open);
 p.verify();q.verify()
});

test('snooze lasts 15 minutes, Escape defers, toolbar can reopen, recovery clears the prior incident',async()=>{
 for(const restricted of [true,'read-only',false]){
  const p=panel({alerts:[issue],restricted});await tick();
  p.map.connectionLater.emit('click');p.settle();assert.ok(!p.dialog.open&&!p.button.hidden);
  if(!restricted){
   const [[id,expiry]]=JSON.parse([...p.storage.values()][0]);
   assert.equal(id,issue.id);assert.equal(expiry,1234567890+900000);
   assert.ok(!JSON.stringify([...p.storage]).includes(issue.agent))
  }
  p.button.emit('click');assert.ok(p.dialog.open);
  let cancelled=false;
  p.dialog.emit('cancel',{preventDefault(){cancelled=true}});
  assert.ok(cancelled&&!p.dialog.open);
  p.advance(899999);await p.poll();assert.ok(!p.dialog.open);
  p.advance(1);await p.poll();assert.ok(p.dialog.open);
  p.map.connectionLater.emit('click');await p.poll({alerts:[]});
  assert.equal(p.storage.size,0);
  await p.poll({alerts:[issue]});assert.ok(p.dialog.open);
  p.verify()
 }
});

test('snooze follows stable IDs across tabs and reloads without hiding a new problem',async()=>{
 const p=panel({alerts:[issue]}),q=panel({alerts:[issue],storage:p.storage});await tick();
 p.map.connectionLater.emit('click');q.win.emit('storage',{key:[...p.storage.keys()][0]});
 assert.ok(!q.dialog.open&&!q.button.hidden);
 const reload=panel({alerts:[issue],storage:p.storage});await tick();
 assert.ok(!reload.dialog.open&&!reload.button.hidden);
 await reload.poll({alerts:[issue,other]});assert.ok(reload.dialog.open);
 p.verify();q.verify();reload.verify()
});

test('a failed check does not imply recovery, leak errors or replace English guidance with raw provider output',async()=>{
 const p=panel({en:true,alerts:[issue,other]});await tick();
 assert.match(p.dialog.textContent,/Manual restart needed/);
 assert.match(p.dialog.textContent,/Outdated connection/);
 assert.match(p.dialog.textContent,/Verify your settings/);
 assert.match(p.dialog.textContent,/resent any request/);
 p.c.response=Error('PRIVATE PROVIDER DETAIL');p.map.connectionRecheck.emit('click');await tick();
 assert.match(p.map.connectionOutcome.textContent,/Unable to verify/);
 assert.doesNotMatch(p.dialog.textContent,/PRIVATE|[\u4e00-\u9fff]/);
 await p.poll({alerts:[{id:'broken'}]});assert.ok(p.dialog.open&&!p.button.hidden);
 p.c.response={alerts:[issue]};p.map.connectionRecheck.emit('click');await tick();
 assert.match(p.map.connectionOutcome.textContent,/still need attention/);
 p.c.response={alerts:[]};p.map.connectionRecheck.emit('click');await tick();
 assert.ok(!p.dialog.open&&p.button.hidden);p.verify()
});

test('a manual recheck during an in-flight poll reads once more and ignores that stale result',async()=>{
 const p=panel({alerts:[issue]});await tick();
 const stale=Promise.withResolvers();p.c.response=stale.promise;
 p.refresh();p.refresh();p.win.emit('focus');
 assert.equal(p.calls.length,2);
 p.map.connectionRecheck.emit('click');p.map.connectionRecheck.emit('click');
 assert.ok(p.map.connectionRecheck.disabled);assert.equal(p.calls.length,2);
 p.c.response={alerts:[other]};stale.resolve({alerts:[]});await tick();
 assert.equal(p.calls.length,3);assert.equal(p.dialog.shows,1);
 assert.ok(p.dialog.open&&p.dialog.textContent.includes(other.action)&&!p.map.connectionRecheck.disabled);
 p.verify()
});

test('the actual panel API helper reads adapter reports using only the panel GET and closes after a matching ready signal',async()=>{
 const {createAttention}=require('./attention.cjs');
 const health=createAttention(),requests=[];
 const source=fs.readFileSync(path.join(__dirname,'panel.js'),'utf8');
 const p=panel({hidden:true});
 Object.assign(p.c,{basePath:'/api/p/home/',AbortSignal:{timeout:()=>null},
  async fetch(address,opts){
   requests.push([address,opts.method||'GET',opts.headers['X-AI-Hub-Panel'],opts.body]);
   return {ok:true,status:200,json:async()=>({alerts:health.list({gemini:{online:false}})})}
  }
 });
 vm.runInContext(source.slice(source.indexOf('async function api('),source.indexOf('function setLive(')),p.c);
 const report={agent:'sample',harness:'LocalLab',revision:'v2',code:'restart_required'};
 health.report(report);p.doc.hidden=false;p.doc.emit('visibilitychange');await tick();
 assert.ok(p.dialog.open);assert.match(p.dialog.textContent,/LocalLab/);
 health.report({...report,code:'ready',revision:'v1'});await p.poll();assert.ok(p.dialog.open);
 health.report({...report,code:'ready'});p.map.connectionRecheck.emit('click');await tick();
 assert.ok(!p.dialog.open&&p.button.hidden);
 assert.equal(requests.length,3);
 for(const [address,...request] of requests){
  assert.match(address,/^\/api\/(?:p\/home\/)?attention$/);
  assert.deepEqual(request,['GET','2',undefined])
 }
});

test('the sessions action rechecks even snoozed alerts and never starts or resends work',async()=>{
 for(const en of [false,true]){
  const p=panel({en,alerts:[issue]}),notices=[];p.c.toast=s=>notices.push(s);await tick();
  assert.match(p.map.connectionAdvice.textContent,en?/incur charges/:/可能计费/);
  assert.equal(p.map.connectionGuide.href,'/welcome.html?lang='+(en?'en':'zh')+'#connect');
  assert.equal(p.map.connectionGuide.rel,'noreferrer');
  p.map.connectionLater.emit('click');await p.win.ConnectionAlerts.check();
  assert.ok(p.dialog.open);assert.equal(p.dialog.shows,2);
  p.map.connectionLater.emit('click');p.c.response={alerts:[]};await p.win.ConnectionAlerts.check();
  assert.equal(p.dialog.open,false);assert.equal(p.button.hidden,true);
  assert.match(notices.at(-1),en?/No connector/:/当前没有/);
  p.c.response=Error('private details');await p.win.ConnectionAlerts.check();
  assert.match(notices.at(-1),en?/Unable to check/:/无法核对/);assert.doesNotMatch(notices.at(-1),/private/);
  p.verify()
 }
});
test('project changes check connections promptly, without replacing an open dialog',async()=>{
 const p=panel();await tick();p.otherDialog(true);
 p.c.response={alerts:[issue]};p.win.ConnectionAlerts.refresh();await tick();
 assert.equal(p.calls.length,2);assert.equal(p.dialog.open,false);assert.equal(p.button.hidden,false);
 p.otherDialog(false);p.doc.emit('close');p.settle();assert.ok(p.dialog.open);
 const source=fs.readFileSync(path.join(__dirname,'panel.js'),'utf8');
 assert.match(source,/events\.onmessage=.*ConnectionAlerts\?\.refresh\(\)/);p.verify()
});
