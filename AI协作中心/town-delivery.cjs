'use strict';
// A text delivery is an exact copy of an accepted final message. No path
// comes from a model, and no file tools are enabled by this opt-in.
const {createHash}=require('node:crypto');
const {displayName}=require('./files.cjs');
const digest=b=>createHash('sha256').update(b).digest('hex');
const binding=(scope,key,text)=>'desk-'+digest(scope+'/'+key+'/'+digest(text)).slice(0,24);
const reject=()=>{throw Object.assign(Error('请提供普通的 Markdown 文件名。Choose a plain Markdown file name.'),{public:true})};
function filename(name){
 if(typeof name!=='string'||name.length>120||name.trim()!==name||!/^.+\.md$/i.test(name))reject();
 try{return displayName(name)}catch{reject()}
}
function deliver(store,r){
 const m=r.messages.at(-1),author=r.members[0];
 if(r.status!=='done'||r.lead!=='codex'||r.mode!=='auto'||author.agent!=='codex'||
    m?.stage!=='merge'||m.status!=='done'||m.member!==author.label||m.session!==author.session||
    !m.answer?.trim()||r.messages.length!==r.planned||!r.messages.every(x=>x.status==='done')||m.outputs?.length)
   throw Error('Incomplete merge');
 const name=filename(r.townFile),data=Buffer.from(m.answer),runId=binding(r.id,'s'+(r.messages.length-1),m.answer);
 const rows=store.list().filter(f=>f.taskId===r.id&&f.runId===runId&&f.owner===author.agent);
 if(rows.length>1)throw Error('Multiple saved copies');
 const f=rows[0]||store.add(name,data,{owner:author.agent,taskId:r.id,runId});
 if(f.name!==name||f.size!==data.length||f.kind!=='text'||f.sha256!==digest(data)||
    f.owner!==author.agent||f.taskId!==r.id||f.runId!==runId||!store.read(f.id).equals(data))
   throw Error('Unverified saved copy');
 return {id:f.id,name:f.name,size:f.size,kind:f.kind,sha256:f.sha256}
}
module.exports={filename,binding,deliver};
