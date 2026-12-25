'use strict';
// Broker between project-scoped shared files and the opaque single-turn exchange.
// No user filename or model text is resolved as an input path.
const fs=require('node:fs'),p=require('node:path'),{createHash}=require('node:crypto');
const {MAX_FILE,inspect}=require('./files.cjs');
const {nativeImageName}=require('./twins-bridge.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const {IncompleteMaterial,offlineRequest}=require('./queue.cjs');
const check=(x,message='多会话附件、原文或回执校验失败，请核对原单。')=>{if(!x)throw Object.assign(Error(message),{public:true})};
const supported=/\.(?:txt|md|json|csv|html?|css|js|svg|gltf|png|jpg|jpeg|webp)$/i;
function safe(dir){
 const s=fs.lstatSync(dir);
 check(s.isDirectory()&&!s.isSymbolicLink()&&p.relative(dir,fs.realpathSync.native(dir))==='')
}
function read(path){
 safe(p.dirname(path));
 const st=fs.lstatSync(path);
 check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=MAX_FILE&&p.relative(path,fs.realpathSync.native(path))==='','成果必须是 20 MiB 以内的非空普通文件。');
 const fd=fs.openSync(path,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
 try{
  const same=x=>x.dev===st.dev&&x.ino===st.ino&&x.size===st.size&&x.ctimeMs===st.ctimeMs&&x.mtimeMs===st.mtimeMs&&x.nlink===1&&x.isFile();
  check(same(fs.fstatSync(fd)));
  const bytes=fs.readFileSync(fd);check(bytes.length===st.size&&same(fs.fstatSync(fd))&&same(fs.lstatSync(path)));return bytes
 }finally{fs.closeSync(fd)}
}
function brief({id,name,size,sha256,kind}){return {id,name,size,sha256,kind}}
function validate(b,files,rules){
 const ids=b.fileIds===undefined?[]:b.fileIds;
 check(Array.isArray(ids)&&ids.length<=6&&new Set(ids).size===ids.length&&ids.every(s=>typeof s==='string'&&/^f-[0-9a-f]{16}$/.test(s)),'请选择本项目最多 6 份不重复的共享文件。');
 for(const k of ['deliver','handoff','requireFull','nativeImage'])check(b[k]===undefined||typeof b[k]==='boolean');
 check(b.imageMode===undefined||b.imageMode==='original','必须明确原图授权。');
 check(!b.handoff||b.deliver&&b.mode!=='ask'&&b.members.length>=2,'互传需要至少两名协作成员并开启交件，独立答复不互传。');
 check(!b.nativeImage||b.mode==='ask'&&b.deliver&&rules?.enabled,'原生生图需要启用全局规则，选择独立答复和收取交件。');
 if(ids.length||b.deliver||b.nativeImage||b.requireFull)check(b.members.every(m=>m.agent==='gemini'),'多会话文件功能当前仅接入 Gemini。请在原任务入口使用其他成员的附件能力。');
 const inputs=ids.map(id=>brief(files.get(id)));
 check(inputs.every(f=>supported.test(f.name)&&['image','text'].includes(f.kind)),'仅可选择已支持的文字或图片，未发送其他材料。');
 const images=inputs.some(f=>f.kind==='image');
 check(!images||b.imageMode==='original','必须授权使用原图。');
 check(!b.requireFull||inputs.length&&!images,'全文校验需要至少一份纯文本材料，不可包含图片。');
 let units=0;
 for(const f of inputs){
  const b=files.read(f.id);
  check(f.size===b.length&&sha(b)===f.sha256);
  if(f.kind==='text')units+=b.toString('utf8').length
 }
 check(!b.requireFull||units<=260000,'全文材料合计超过 260000 个 UTF-16 单元，未截断或发送。');
 return inputs
}
function sources(r,m){
 const prev=r.messages.slice(0,r.messages.indexOf(m)<0?r.messages.length:r.messages.indexOf(m));
 const fresh=!prev.some(a=>a.status==='done'&&a.session===m.session);
 const list=fresh?(r.inputs||[]).map(f=>({file:f,source:'user'})):[];
 if(!r.handoff)return list;
 const expects=a=>{
  if(a.status!=='done')return false;
  if(m.stage==='chat')return a.stage==='chat';
  if(m.stage==='review')return a.stage==='draft'&&a.member===m.target;
  if(m.stage==='revise')return a.stage==='review'&&a.target===m.member||a.stage==='draft'&&a.member===m.member;
  if(m.stage==='merge')return a.stage===(r.review?'revise':'draft');
  return false
 };
 for(const a of prev.filter(expects)){
  if(a.stage!=='review')check(a.outputs?.length,'缺少前序交件，已拦截下游步骤。');
  for(const f of a.outputs||[])list.push({file:f,source:a.member+' '+a.stage})
 }
 return list
}
// Plain filenames only. A standalone header opens a block of one name per
// line. Exact set equality is still enforced against regular output files.
function listedNames(text,header){
 const rows=text.split(/\r?\n/).map(x=>x.trim());
 const list=[];let block=false,empty=false;
 for(const row of rows){
  if(!row)continue;
  if(row.startsWith(header)){
   check(!empty,'存在空的交件声明。');
   const tail=row.slice(header.length).trim();
   block=!tail;empty=block;if(tail)list.push(tail);continue
  }
  if(block){
   if(/^【页签】/.test(row)){block=false;continue}
   const name=row.replace(/^[-*] +/,'').replace(/^\x60([^\x60]+)\x60$/,'$1');
   list.push(name);empty=false
  }
 }
 check(!empty&&new Set(list).size===list.length,'交件清单为空或重复。');
 return list
}
function createTransfers({files,rules}){
 return {
  validate:b=>validate(b,files,rules),
  prepare(r,m){
   if(!r.inputs?.length&&!r.deliver&&!r.nativeImage)return null;
   if(r.nativeImage)check(rules?.enabled,'原生生图规则已关闭，未派发。');
   const manifest=sources(r,m),deliver=!!r.deliver&&!['plan','review'].includes(m.stage);
   const full=!!r.requireFull&&manifest.some(x=>x.source==='user');
   const flags={deliver,optional:!!r.deliver&&m.stage==='review',native:!!r.nativeImage,full,offline:offlineRequest(r.topic)};
   function materialize(q,token,initial){
    safe(q);const input=p.join(q,'input'),output=p.join(q,'output');
    if(initial){fs.mkdirSync(input,{mode:0o700});fs.mkdirSync(output,{mode:0o700})}
    safe(input);safe(output);const inputs=[],codes=[];
    function include(f,source,kind,ext,bytes){
     const alias='i'+(inputs.length+1)+ext,file=p.join(input,alias);
     if(initial)fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
     check(read(file).equals(bytes),'附件副本内容已改变，请核对原件。');
     inputs.push({alias,name:f.name,size:bytes.length,sha256:sha(bytes),source,kind})
    }
    for(const {file:f,source} of manifest){
     const meta=brief(files.get(f.id));
     check(f.sha256===meta.sha256&&f.name===meta.name&&f.size===meta.size&&f.kind===meta.kind&&supported.test(meta.name));
     const b=files.read(f.id);check(b.length===meta.size&&sha(b)===meta.sha256);
     if(full&&source==='user'){
      const text=b.toString('utf8');let start=0;
      while(start<text.length){
       let end=Math.min(text.length,start+12288);
       if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end--;
       const body=text.slice(start,end),code=sha(JSON.stringify([token,f.id,start,body])).slice(0,8);
       codes.push(code);include(f,source,'page','.txt',Buffer.from(body+'\n【本页校验码】'+code+'\n'));start=end
      }
     }else include(f,source,f.kind,p.extname(meta.name).toLowerCase(),b)
    }
    check(inputs.length<=60&&fs.readdirSync(input).length===inputs.length);
    return {job:{inputs,...flags},codes}
   }
   return {
    stage(q,token){return materialize(q,token,true).job},
    accept({q,d,packet,text,sent,hide,attemptId}){
     const {job,codes}=materialize(q,packet.token,false);
     check(JSON.stringify(job)===JSON.stringify(packet.job),'交接清单与原始材料不匹配。');
     const hasImages=job.inputs.some(f=>f.kind==='image');
     IncompleteMaterial.check(text);
     if(hasImages)check(/^【已看图】/.test(text),'没有收到明确看图回执，已停止后续步骤。');
     const result={};
     const nativeName=flags.native&&nativeImageName(text);
     if(flags.native)check(nativeName,'请在正文末尾单独声明【原图】和唯一的本轮图片文件名，不带路径。');
     if(codes.length){
      const marks=text.split(/\r?\n/).filter(l=>l.trim().startsWith('【页签】'));
      check(marks.length===1&&marks[0].replace(/^.*?【页签】/,'').trim().toLowerCase().split(/[\s,，、]+/).join(' ')===codes.join(' '),'正文页签缺失或顺序不一致，不能确认完整读取，原回复已保留。');
      result.evidence={verified:true,pages:codes.length};text=text.replace(marks[0],'').trim()
     }
     const output=p.join(q,'output'),names=fs.readdirSync(output);
     check(!names.length||deliver||flags.optional,'未授权交件，已拒绝收取该步输出。');
     if(deliver&&!names.length)throw Object.assign(Error('缺少必需交件，已暂停后续步骤，请核对原单。'),{public:true,missingDeliverable:true});
     if(deliver||flags.optional&&names.length){
      check(names.length<=(flags.native?1:3),'每步最多 3 个交件，生图仅允许 1 个原件。');
      const listed=flags.native?[nativeName]:listedNames(text,'【交件】');
      check(names.length===listed.length&&names.every(n=>listed.includes(n)),'交件清单与文件不一致，未转给其他成员。');
      const outputs=names.map(name=>{
       check(/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]{0,154}$/u.test(name)&&supported.test(name)&&!name.includes('..')&&Buffer.byteLength(name)<=230,'请核对交件文件名及文件格式。');
       const bytes=read(p.join(output,name)),hash=sha(bytes),type=inspect(name,bytes);
       if(type.kind==='text'){
        const raw=bytes.toString('utf8').toLowerCase();
        check(![...hide,...codes].some(x=>x&&raw.includes(x.toLowerCase()))&&!/(?:^|\W)h-[0-9a-f]{16}(?:\/|\\)/i.test(raw),'交件含连接内部字段或回执标记，已拒绝转发。')
       }
       if(flags.native){
        const proof=JSON.parse(read(p.join(d,'native1.json')));
        check(type.kind==='image'&&proof.key===sent.key&&proof.route===sent.route&&proof.name===name&&proof.sha256===hash&&!job.inputs.some(f=>f.sha256===hash),'原生图片未通过来源或内容核验。');
        result.tool='Nano Banana · artifact'
       }
       return {name,bytes,hash}
      });
      // A late receipt can be rechecked after the import itself. Never add
      // another copy or substitute changed bytes for the same attempt.
      const receipt='m-'+sha(r.id+attemptId).slice(0,24);
      const existing=files.list().filter(x=>x.runId===receipt&&x.taskId===r.id);
      check(existing.every(f=>outputs.some(o=>o.name===f.name&&o.hash===f.sha256)),'已有交件与复核副本不同。');
      result.outputs=outputs.map(o=>{
       const old=existing.find(x=>x.name===o.name);
       if(old)check(sha(files.read(old.id))===o.hash);
       const saved=old||files.add(o.name,o.bytes,{owner:'gemini',taskId:r.id,runId:receipt});
       check(saved.sha256===o.hash);return brief(saved)
      })
     }
     check(text.replace(/^【已看图】/,'').replace(/^【(交件|原图)】.*$/gm,'').trim()||flags.native,'没有收到正文。');
     return {...result,answer:text}
    }
   }
  }
 }
}
module.exports={createTransfers,sources};
