'use strict';
const test=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const {createWorkspace}=require('./workspace.cjs'),{hash}=require('./town-log.cjs');
const hex=n=>randomBytes(n).toString('hex');
const wait=async fn=>{for(let i=0;i<300;i++){const r=fn();if(r)return r;await delay(8)}throw Error('Timeout')};
const fresh=(action,props={})=>({action,...props,nonce:randomUUID()});
const trio=['codex','claude','gemini'].map(agent=>({agent,role:agent+' assignment'}));
function sample(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'town-relay-test-')));
 const calls=[];
 const adapter={name:'Codex',max:3,status:()=>({epoch:'a'.repeat(32),online:true,model:'test'}),
   async run(options){
     const {question,previous,onSent}=options,key=previous?.key||hex(16),route=hash(key).slice(0,8);
     calls.push(question);onSent({route});
     return {answer:'Lead '+calls.length,handle:{key},route,model:'test'}
   }};
 const drivers={manualHandoff:true,agents:()=>({codex:{online:true}}),sessionAdapters:{codex:adapter}};
 let workspace;
 const open=()=>{
   workspace=createWorkspace({root,drivers,onChange(){},online:a=>a==='codex'});
   const rt=workspace.get('home'),desk=rt.town(),service=rt.sessions();
   const run=(args={})=>service.submit(fresh('start',{mode:'auto',topic:'Swapping books',members:trio,policy:'fresh',lead:'codex',...args})).id;
   const get=(scope,name='desk',params={})=>desk.read(scope,name,new URLSearchParams(params));
   const act=(id,ticket,step,props={})=>desk.operate(id,fresh('handoff',{mode:'work',ticket:ticket.id,code:ticket.code,confirm:true,step,...props}));
   return {rt,desk,calls,workspace,service,run,get,act,open}
 };
 t.after(()=>{workspace?.close();A.match(path.basename(root),/^town-relay-test-\w{6}$/);A.equal(fs.realpathSync.native(root),root);fs.rmSync(root,{recursive:true,maxRetries:4,retryDelay:80})});
 return open()
}
test('the requesting lead performs the plan and merge, correct tickets only, repeated command is idempotent',async t=>{
 const {get,run,act,desk,calls,service}=sample(t),id=run();
 await wait(()=>get(id).handoffs.length===2||!service.busy());
 const list=get(id).handoffs;A.equal(list.length,2,JSON.stringify(service.get(id).messages.map(m=>m.error)));
 const [one,two]=list;
 A.equal(one.agent,'claude');A.equal(two.agent,'gemini');
 A.equal(one.stage,'draft');A.notEqual(one.code,two.code);
 A.match(get(id,'handoff',{mode:'work',ticket:one.id}).prompt,/Lead 1/);
 A.doesNotMatch(JSON.stringify(get(id)),/Swapping books|TOWN-.*Lead 1/);
 A.throws(()=>get(id,'handoff',{mode:'private',ticket:one.id}));
 A.throws(()=>act(id,one,'answer',{text:one.code+'\nToo early'}));
 A.throws(()=>act(id,one,'sent',{code:two.code}));
 A.throws(()=>act(id,one,'sent',{confirm:false}));
 const sent=fresh('handoff',{step:'sent',ticket:one.id,mode:'work',code:one.code,confirm:true});
 A.deepEqual(desk.operate(id,sent),desk.operate(id,sent));
 A.throws(()=>act(id,one,'sent'));
 A.throws(()=>act(id,one,'answer',{text:two.code+'\nWrong'}),/回执码/);
 A.throws(()=>act(id,one,'answer',{text:one.code+'\nMix\n'+two.code+'\nWrong'}));
 A.throws(()=>act(id,one,'answer',{text:'prefix '+one.code+' fake'}));
 A.throws(()=>act(id,one,'answer',{text:one.code+'fake'}));
 A.throws(()=>act(id,one,'answer',{text:one.code+' mixed '+two.code+' answer'}));
 A.throws(()=>act(id,one,'answer',{text:one.code+' empty '+one.code}));
 A.throws(()=>act(id,one,'answer',{text:'**'+one.code+' mixed'}));
 A.equal(get(id).handoffs.length,2);
 act(id,one,'answer',{text:'**'+one.code+'**\r\nBluebell'});
 A.throws(()=>act(id,one,'answer',{text:one.code+'\nReplay'}));
 act(id,two,'sent');act(id,two,'answer',{text:two.code+' Snowdrop'});
 await wait(()=>!service.busy());
 A.equal(service.get(id).status,'done');A.equal(service.get(id).calls,5);
 A.equal(calls.length,3);
 A.match(calls.at(-1),/Bluebell/);A.match(calls.at(-1),/Snowdrop/);
 A.doesNotMatch(JSON.stringify(get(id,'export')),/TOWN-/);
 A.equal(get(id).handoffs.length,0)
});
test('private, public and work receipts are independent even for the same member',async t=>{
 const {get,run,act,desk,calls,service}=sample(t),id=run();
 await wait(()=>get(id).handoffs.length===2);
 const [{contact},{contact:other}]=get(id).contacts.slice(1);
 const mode='private',scope={mode,contact};
 const posted=desk.operate(id,fresh('send',{ask:true,contact,mode,text:'violet-secret'}));
 A.equal(posted.manual,true);
 const p=()=>get(id,mode,{contact}),priv=await wait(()=>p().handoffs[0]);
 A.equal(p().rows[0].manual,true);
 A.equal(p().rows[0].state,'sending');
 A.deepEqual(get(id,'public',{contact}).handoffs,[]);
 A.deepEqual(get(id,'private',{contact:other}).handoffs,[]);
 A.throws(()=>get(id,'handoff',{...scope,contact:other,ticket:priv.id}));
 A.throws(()=>get(id,'handoff',{...scope,mode:'public',ticket:priv.id}));
 A.throws(()=>act(id,priv,'sent',{...scope,mode:'public'}));
 A.match(get(id,'handoff',{...scope,ticket:priv.id}).prompt,/violet-secret/);
 act(id,priv,'sent',scope);A.equal(p().rows[0].state,'accepted');
 act(id,priv,'answer',{...scope,text:priv.code+'\nplum-secret'});
 await wait(()=>p().rows[0].state==='replied');
 const pub={mode:'public',contact};
 desk.operate(id,fresh('send',{ask:true,...pub,text:'glasshouse'}));
 const q=()=>get(id,pub.mode,{contact}),letter=await wait(()=>q().handoffs[0]);
 A.doesNotMatch(get(id,'handoff',{...pub,ticket:letter.id}).prompt,/secret/);
 act(id,letter,'sent',pub);act(id,letter,'answer',{...pub,text:letter.code+'\nivy'});
 await wait(()=>q().rows[0].state==='replied');
 desk.operate(id,fresh('send',{ask:false,...pub,text:'admission'}));
 A.equal(q().rows[1].state,'saved');A.ok(!q().rows[1].manual);
 for(const w of get(id).handoffs){
   const prompt=get(id,'handoff',{mode:'work',ticket:w.id}).prompt;
   A.doesNotMatch(prompt,/secret|glasshouse|admission/);
   act(id,w,'sent');act(id,w,'answer',{text:w.code+'\nGood'})
 }
 await wait(()=>!service.busy());A.equal(service.get(id).status,'done');
 A.match(calls.at(-1),/glasshouse/);A.match(calls.at(-1),/admission/);
 A.doesNotMatch(JSON.stringify([get(id),get(id,'project'),get(id,'public'),service.get(id),calls]),/secret/);
 A.match(JSON.stringify(get(id,'private-export',{contact})),/plum-secret/)
});
test('a restart keeps interrupted letters uncertain and never reopens a handoff',async t=>{
 const {get,run,desk,workspace,open}=sample(t),id=run();
 await wait(()=>get(id).handoffs.length===2);
 const {contact}=get(id).contacts[1],mode='private';
 desk.operate(id,fresh('send',{ask:true,contact,mode,text:'unfinished'}));
 const priv=await wait(()=>get(id,mode,{contact}).handoffs[0]);
 workspace.close();await delay(25);
 const next=open();
 A.equal(next.service.get(id).status,'stopped');A.equal(next.get(id).handoffs.length,0);
 const thread=next.get(id,mode,{contact});
 A.equal(thread.rows[0].state,'uncertain');A.equal(thread.rows[0].manual,true);
 A.throws(()=>next.act(id,priv,'sent',{contact,mode}))
});
test('manual participants never receive unsupported material. Closing the last handoff releases the run',async t=>{
 const {get,run,act,service,calls}=sample(t);
 A.throws(()=>run({deliver:true}),/文字/);A.equal(calls.length,0);
 const id=run({mode:'ask',members:trio.slice(1,2)});
 const ticket=await wait(()=>get(id).handoffs[0]);
 act(id,ticket,'cancel');await wait(()=>!service.busy());
 A.equal(service.get(id).status,'error');A.equal(get(id).handoffs.length,0);
 A.throws(()=>act(id,ticket,'sent'))
});
test('fresh manual continuation across review and revision includes only the expected completed turns',async t=>{
 const {get,run,act,service}=sample(t),id=run({mode:'review',members:trio.slice(1)});
 let count=0;
 for(const stage of ['draft','review','revise','merge']){
   await wait(()=>get(id).handoffs.some(h=>h.stage===stage)||!service.busy());
   const slips=get(id).handoffs;A.equal(slips.length,stage==='merge'?1:2);
   for(const entry of slips){
     const prompt=get(id,'handoff',{mode:'work',ticket:entry.id}).prompt;
     A.match(prompt,/Swapping books/);
     if(stage!=='draft')A.ok(prompt.includes(entry.agent+'-draft'));
     if(stage==='merge')A.match(prompt,/gemini-revise/);
     act(id,entry,'sent');act(id,entry,'answer',{text:entry.code+'\n'+entry.agent+'-'+stage});
     count++
   }
 }
 await wait(()=>!service.busy());A.equal(service.get(id).status,'done');A.equal(service.get(id).calls,count)
});

test('the town shows who needs forwarding and who is awaiting manual entry without exposing a ticket',async t=>{
 const {get,run,act,service}=sample(t),id=run();
 const {snapshot}=require('./town/progress.mjs'),{Signals}=require('./town/feedback.mjs');
 await wait(()=>get(id).handoffs.length===2);
 const [first,second]=get(id).handoffs;act(id,first,'sent');
 const town=snapshot({type:'sessions',project:'home',adapters:service.list().adapters,item:service.get(id),connected:true});
 const [,a,b]=town.members;
 A.equal(a.cue,'register');A.equal(b.cue,'forward');
 A.equal(town.facts.register,1);A.equal(town.facts.forward,1);
 A.match(Signals.warning(town,true),/desk/);A.match(Signals.label(town,b),/转交/);
 A.doesNotMatch(JSON.stringify(town),/TOWN-/);
 act(id,first,'cancel');act(id,second,'cancel');await wait(()=>!service.busy())
});
test('handing off a changed project keeps the delivered result, exact file and newest public updates within budget',async t=>{
 const {get,run,act,service,desk}=sample(t),id=run({topic:'Books | Superseded Station, '+'.'.repeat(100)});
 await wait(()=>get(id).handoffs.length===2);
 const note=(text)=>desk.operate(id,fresh('send',{text,mode:'public',contact:get(id).contacts[1].contact,ask:false}));
 note('Meeting point: Garden');note('Admission: Bookmark');
 for(const ticket of get(id).handoffs){
   act(id,ticket,'sent');act(id,ticket,'answer',{text:ticket.code+' Book exchange'})
 }
 await wait(()=>!service.busy());
 const d=get(id);
 desk.operate(id,fresh('save',{revision:d.revision,key:d.take.at(-1).key,name:'Revised invitation.md'}));
 const {Notebook}=require('./town/notebook.mjs'),book=get(id,'export'),c=book.chapters[0];
 const final=c.events.at(-1);final.text='Approved headline '+('🍀'.repeat(5000))+' End caveat';
 const tail={...c.events.find(m=>m.kind==='post'),time:final.time+10,kind:'answer',text:'A peer retells the Superseded Station'};
 c.events.push(tail);
 Notebook.validate(book);
 for(const text of [Notebook.memory(c),Notebook.memory(c,true),Notebook.projectMemory(book,true)]){
    for(const word of ['Books','Approved headline','End caveat','Revised invitation.md','Meeting point: Garden','Admission: Bookmark'])A.ok(text.includes(word),word);
    A.ok(text.length<=3600&&text.isWellFormed());A.doesNotMatch(text,/Superseded Station/);
 }
 A.ok(c.title.includes('Superseded Station'));
 const archived={...book,chapters:Array.from({length:10},(_,i)=>({...c,created:c.created+i,title:'Volume '+i}))};
 const recent=Notebook.projectMemory(archived);
 A.ok(recent.length<=3600);A.match(recent,/Volume 9/);A.doesNotMatch(recent,/Volume [01]\b/);
 const partial=Notebook.memory({...c,status:'stopped'},true);
 A.match(partial,/Unfinished/);A.doesNotMatch(partial,/Last delivery/)
});

test('English manual receipts use the source language and an incomplete report settles without retry',async t=>{
 const {run,service,get,act,calls}=sample(t);
 const id=run({mode:'ask',members:trio.slice(1,2)});
 const entry=await wait(()=>get(id).handoffs[0]);
 const text=get(id,'handoff',{mode:'work',ticket:entry.id}).prompt;
 A.match(text,/User brief/);A.match(text,/Current task/);A.doesNotMatch(text,/[\u3400-\u9fff]/u);
 act(id,entry,'sent');
 const r=act(id,entry,'answer',{text:entry.code+' [MATERIALS_INCOMPLETE] Cannot verify this page'});
 A.equal(r.state,'incomplete');await wait(()=>!service.busy());
 A.equal(service.get(id).status,'error');A.equal(get(id).handoffs.length,0);
 A.equal(service.get(id).received,0);A.equal(service.get(id).calls,1);A.equal(calls.length,0);
 A.ok(!service.get(id).messages[0].answer)
});
