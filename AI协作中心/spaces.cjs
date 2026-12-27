'use strict';
// One writer (the local hub). Each project has its own task and file stores.
// A single atomic metadata snapshot references immutable, project-local texts.
const fs = require('node:fs'), path = require('node:path');
const {randomBytes,createHash} = require('node:crypto');
const agents = ['codex','claude','gemini'];
const generate = prefix => prefix+'-'+randomBytes(8).toString('hex');
const digest = data => createHash('sha256').update(data).digest('hex');
const token = (value,prefix) => typeof value==='string' && value.startsWith(prefix+'-') &&
  /^[a-z]-[0-9a-f]{16}$/.test(value);
const validId = id => id==='home' || token(id,'p');
const record = value => value && typeof value==='object' && !Array.isArray(value);
const validMembers = a => Array.isArray(a) && a.length>0 && a.length<=agents.length &&
  new Set(a).size===a.length && Array.from(a).every(v=>agents.includes(v));
const iso = s => typeof s==='string' && s.length===24 && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString()===s;
const validText = (s,max) => typeof s==='string' && s.length<=max && s.isWellFormed() &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
const validLabel = (s,max) => validText(s,max) && !!s && s.trim()===s &&
  !/[\r\n\t\u2028\u2029]/.test(s);
const validSource = v => (v.taskId===null || token(v.taskId,'t')) &&
  (v.runId===null || token(v.runId,'r')) && (v.agent===null || agents.includes(v.agent));
const limitIndex = 32*1024*1024;
const invalid = '项目记录损坏或格式不兼容，已保留原文件。';
const unsafe = '项目目录或文件异常，请检查是否使用了链接。';
class SpaceError extends Error {
  constructor(message,statusCode=400) {
    super(message);this.public=true;this.statusCode=statusCode;
  }
}
function check(ok,message=invalid,code) { if(!ok) throw new SpaceError(message,code) }
function guard(fn) {
  try { return fn() }
  catch(e) {
    if(e instanceof SpaceError)throw e;
    throw new SpaceError('项目读写失败，请检查本机数据目录、权限和磁盘空间。',500);
  }
}
function text(s,max,kind,empty=false) {
  check(validText(s,max) && (empty||s.trim()),kind+'格式不正确或超过 '+max+' 字。');
  return s;
}
// Keep every legacy version, including 65,536 BMP characters (196,608 bytes
// for Chinese text). A long verified reply can use two UTF-16 units per
// code point. That additional branch still fits the original file byte cap.
function versionBody(s) {
  if(typeof s!=='string'||s.length<=65536)return text(s,65536,'成果正文');
  check(s.length<=96000&&[...s].length<=48000&&Buffer.byteLength(s)<=160000,
    '成果正文超过 65,536 个 UTF-16 码元时，最多可存 48,000 个码点和 160,000 个 UTF-8 字节。请缩短正文。');
  return text(s,96000,'成果正文');
}
function label(s,max,kind) {
  const value = text(s,max,kind).trim().normalize('NFC');
  check(validLabel(value,max),kind+'需要填写单行文字。');
  return value;
}
function folder(dir) {
  const st=fs.lstatSync(dir);
  check(st.isDirectory()&&!st.isSymbolicLink()&&path.relative(fs.realpathSync.native(dir),dir)==='',unsafe);
  return dir;
}
const exists = file => !!fs.lstatSync(file,{throwIfNoEntry:false});
function bytes(file,max) {
  folder(path.dirname(file));
  const st=fs.lstatSync(file);
  check(st.isFile()&&st.nlink===1&&!st.isSymbolicLink()&&st.size>0&&st.size<=max,unsafe);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try {
    const opened=fs.fstatSync(fd);
    check(opened.isFile()&&opened.nlink===1&&st.dev===opened.dev&&st.ino===opened.ino&&
      st.size===opened.size,unsafe);
    const raw=fs.readFileSync(fd);
    check(raw.length===st.size,invalid);
    return raw;
  } finally { fs.closeSync(fd) }
}
function atomic(file,raw) {
  const dir=folder(path.dirname(file)),tmp=path.join(dir,'.'+generate('w'));
  let opened=false;
  try {
    const fd=fs.openSync(tmp,'wx',0o600);opened=true;
    try { fs.writeFileSync(fd,raw);fs.fsyncSync(fd) }
    finally { fs.closeSync(fd) }
    folder(dir);fs.renameSync(tmp,file);
  } catch(e) {
    if(opened)try {folder(dir);fs.unlinkSync(tmp)} catch {}
    throw e;
  }
}
function validate(s,id) {
  check(record(s)&&s.schema===1&&s.id===id&&validId(id)&&validLabel(s.name,60)&&
    validMembers(s.members)&&typeof s.archived==='boolean'&&!(id==='home'&&s.archived)&&
    iso(s.createdAt)&&iso(s.updatedAt)&&Array.isArray(s.memoryVersions)&&
    Array.isArray(s.decisions)&&Array.isArray(s.versions));
  const seen=new Map(),counts=new Map();
  const remember=(r,prefix)=>{
    check(record(r)&&token(r.id,prefix)&&!seen.has(r.id)&&iso(r.createdAt));
    seen.set(r.id,r);
  };
  for(let i=s.memoryVersions.length-1;i>=0;i--) {
    const r=s.memoryVersions[i];
    check(record(r)&&validText(r.text,4000)&&(r.restoredFrom===null||
      token(r.restoredFrom,'m')&&seen.get(r.restoredFrom)?.text===r.text));
    remember(r,'m');
  }
  for(const d of s.decisions) {
    remember(d,'d');check(validText(d.text,500)&&d.text.trim());
    if(d.stepId!=null)check(token(d.stepId,'t')&&Number.isSafeInteger(d.questionIndex)&&d.questionIndex>=0);
  }
  for(let i=s.versions.length-1;i>=0;i--) {
    const v=s.versions[i];
    check(record(v)&&validLabel(v.title,100)&&validSource(v)&&
      typeof v.sha256==='string'&&/^[0-9a-f]{64}$/.test(v.sha256));
    const n=(counts.get(v.title)||0)+1;
    const prior=seen.get(v.restoredFrom);
    check(v.number===n&&(v.restoredFrom===null||prior?.title===v.title&&prior.sha256===v.sha256));
    counts.set(v.title,n);remember(v,'v');
  }
}
function current(s) { return s.memoryVersions[0]?.text||'' }
function summary(s) {
  const {id,name,archived,createdAt,updatedAt}=s;
  return {id,name,archived,createdAt,updatedAt,members:[...s.members],
    memoryCount:s.memoryVersions.length,memoryLength:current(s).length,
    decisionCount:s.decisions.length,versionCount:s.versions.length};
}
function context(s) {
  const memory=current(s);
  return [memory&&'【已确认项目记忆】\n'+memory,
    s.decisions.length?'【用户决策，最新在前】\n'+s.decisions.map(d=>'• '+d.text).join('\n'):''].filter(Boolean).join('\n');
}

// Bound memory even for adversarial inputs with tens of thousands of short lines.
function diff(a,b) {
  const left=a.split(/\r\n?|\n/),right=b.split(/\r\n?|\n/),lines=[];
  const push=(type,text)=>lines.push({type,text});
  let i=0,x=left.length,y=right.length;
  while(i<x&&i<y&&left[i]===right[i])push('same',left[i++]);
  let j=i;
  while(x>i&&y>j&&left[x-1]===right[y-1]){x--;y--}
  const stride=y-j+1;
  if(i<x&&j<y&&(x-i+1)*stride<=1000000) {
    const table=new Uint16Array((x-i+1)*stride);
    const key=(r,c)=>(x-r)*stride+y-c;
    for(let r=x-1;r>=i;r--)for(let c=y-1;c>=j;c--)
      table[key(r,c)]=left[r]===right[c]?1+table[key(r+1,c+1)]:
        Math.max(table[key(r+1,c)],table[key(r,c+1)]);
    while(i<x&&j<y) {
      if(left[i]===right[j]){push('same',left[i++]);j++}
      else if(table[key(i+1,j)]>=table[key(i,j+1)])push('remove',left[i++]);
      else push('add',right[j++]);
    }
  }
  while(i<x)push('remove',left[i++]);
  while(j<y)push('add',right[j++]);
  while(x<left.length)push('same',left[x++]);
  return lines;
}

class Spaces {
  #base; #onChange; #items=new Map(); #clock=0;
  constructor({root,onChange=()=>{}}) {
    guard(()=>{
      check(typeof root==='string'&&path.isAbsolute(root),'项目目录必须是绝对路径。');
      this.#base=path.join(folder(root),'spaces');
      this.#onChange=onChange;
      if(!exists(this.#base))fs.mkdirSync(this.#base,{mode:0o700});
      for(const id of fs.readdirSync(folder(this.#base)).filter(validId)) {
        const dir=folder(path.join(this.#base,id));
        folder(path.join(dir,'versions'));
        const raw=bytes(path.join(dir,'space.json'),limitIndex);
        const data=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(raw));
        validate(data,id);
        this.#clock=Math.max(this.#clock,Date.parse(data.updatedAt));
        this.#items.set(id,{data,hash:digest(raw)});
      }
      if(!this.#items.has('home'))this.#create('home','默认项目',agents);
    });
  }
  #now() {
    this.#clock=Math.max(this.#clock+1,Date.now());
    return new Date(this.#clock).toISOString();
  }
  #find(id) {
    check(validId(id),'项目编号无效。');
    const item=this.#items.get(id);check(item,'没有找到此项目。',404);
    return item.data;
  }
  directory(id) {
    return guard(()=>folder(path.join(this.#base,this.#find(id).id)));
  }
  list() {
    return [...this.#items.values()].map(x=>summary(x.data)).sort((a,b)=>
      (b.id==='home')-(a.id==='home')||a.archived-b.archived||b.updatedAt.localeCompare(a.updatedAt));
  }
  context(id) { return context(this.#find(id)) }
  answered(id) {
    const list={};
    for(const d of this.#find(id).decisions)if(d.stepId)(list[d.stepId]??=[]).push(d.questionIndex);
    return list
  }
  // Work from the selected project's metadata. Do not reopen saved text or
  // expose titles, version IDs, past run IDs, or unattached manual drafts.
  versionsForJobs(id,task) {
    return new Map([...this.editionsForJobs(id,task)].map(([agent,rows])=>[agent,rows.length]));
  }
  editionsForJobs(id,task) {
    const counts=new Map(),accepted=new Map(task.jobs.filter(j=>j.status==='done'&&j.runId).map(j=>[j.agent,j.runId]));
    if(accepted.size)for(const v of this.#find(id).versions){
      if(v.taskId===task.id&&v.runId&&accepted.get(v.agent)===v.runId){
        if(!counts.has(v.agent))counts.set(v.agent,[]);
        counts.get(v.agent).push({number:v.number,createdAt:v.createdAt,restored:!!v.restoredFrom});
      }
    }
    return counts;
  }
  #body(id,v) {
    const file=path.join(this.directory(id),'versions',v.sha256+'.txt');
    const raw=bytes(file,65536*3);
    check(digest(raw)===v.sha256,'成果内容校验失败，已停止读取。');
    const s=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(raw);
    return versionBody(s);
  }
  #version(s,versionId) {
    const v=s.versions.find(v=>v.id===versionId);
    check(v,'没有找到本项目的成果版本。',404);
    return {...v,text:this.#body(s.id,v)};
  }
  get(id,{summary:brief=false}={}) {
    return guard(()=>{
      const s=this.#find(id);
      if(brief)return summary(s);
      const texts=new Map();
      const versions=s.versions.map(v=>{
        if(!texts.has(v.sha256))texts.set(v.sha256,this.#body(id,v));
        return {...v,text:texts.get(v.sha256)};
      });
      return {...summary(s),memory:current(s),memoryVersions:structuredClone(s.memoryVersions),
        decisions:structuredClone(s.decisions),versions};
    });
  }
  #create(id,name,members=agents) {
    const now=this.#now();
    const s={schema:1,id,name:label(name,60,'项目名称'),members:[...agents],archived:false,
      createdAt:now,updatedAt:now,memoryVersions:[],decisions:[],versions:[]};
    check(validMembers(members),'请选择 1 至 3 位不同成员。');
    s.members=[...members];
    const dir=path.join(folder(this.#base),id),tmp=path.join(this.#base,'.'+generate('n'));
    check(!this.#items.has(id)&&!exists(dir),'项目编号冲突。');
    const raw=JSON.stringify(s);
    fs.mkdirSync(tmp,{mode:0o700});
    try {
      folder(tmp);fs.mkdirSync(path.join(tmp,'versions'),{mode:0o700});
      atomic(path.join(tmp,'space.json'),raw);
      fs.renameSync(tmp,dir);
    } catch(e) {
      try {folder(tmp);fs.unlinkSync(path.join(tmp,'space.json'))} catch {}
      try {folder(tmp);fs.rmdirSync(path.join(tmp,'versions'))} catch {}
      try {folder(tmp);fs.rmdirSync(tmp)} catch {}
      throw e;
    }
    this.#items.set(id,{data:s,hash:digest(raw)});
    return s;
  }
  #commit(s,body) {
    const dir=this.directory(s.id),index=path.join(dir,'space.json');
    const prior=this.#items.get(s.id);
    check(digest(bytes(index,limitIndex))===prior.hash,'项目已被其他进程修改，请重新加载后再试。',409);
    validate(s,s.id);
    const raw=JSON.stringify(s);
    check(Buffer.byteLength(raw)<=limitIndex,'项目记录过大，请新建项目。',413);
    if(body!==undefined) {
      const v=s.versions[0];
      const file=path.join(folder(path.join(dir,'versions')),v.sha256+'.txt');
      if(exists(file))check(this.#body(s.id,v)===body);
      else atomic(file,body);
    }
    atomic(index,raw);
    this.#items.set(s.id,{data:s,hash:digest(raw)});
  }
  #update(input,versionOnly=false) {
    check(record(input),'请指定项目操作。');
    const {action,id}=input;
    let s,body;
    if(action==='create')s=this.#create(generate('p'),input.name,input.members);
    else {
      const prior=this.#find(id);
      check(!prior.archived||action==='restore','请先恢复已归档的项目。');
      s={...prior,updatedAt:this.#now()};
      const createdAt=s.updatedAt;
      switch(action) {
        case 'rename':s.name=label(input.name,60,'项目名称');break;
        case 'members':
          check(validMembers(input.members),'请选择 1 至 3 位不同成员。');
          s.members=[...input.members];break;
        case 'memory':
        case 'restoreMemory': {
          const old=s.memoryVersions.find(m=>m.id===input.versionId);
          check(action==='memory'||old,'没有找到本项目的记忆版本。',404);
          const value=action==='memory'?text(input.text,4000,'项目记忆',true):old.text;
          const m={id:generate('m'),text:value.trim()?value:'',createdAt,
            restoredFrom:action==='memory'?null:old.id};
          s.memoryVersions=[m,...s.memoryVersions];break;
        }
        case 'decision':{
          const {stepId,questionIndex}=input;
          if(stepId!=null){
            check(token(stepId,'t')&&Number.isSafeInteger(questionIndex)&&questionIndex>=0,'评审问题无效。');
            check(!s.decisions.some(d=>d.stepId===stepId&&d.questionIndex===questionIndex),'这项问题已有决策，请从项目记忆核对。')
          }
          s.decisions=[{id:generate('d'),text:text(input.text,500,'用户决策').trim(),createdAt,...(stepId?{stepId,questionIndex}:{})},...s.decisions];
          break;
        }
        case 'removeDecision':
          s.decisions=s.decisions.filter(d=>d.id!==input.decisionId);
          check(s.decisions.length<prior.decisions.length,'没有找到本项目的决策。',404);break;
        case 'archive':
          check(id!=='home','默认项目不能归档。');s.archived=true;break;
        case 'restore':
          check(s.archived,'该项目尚未归档。');s.archived=false;break;
        case 'saveVersion':
        case 'restoreVersion': {
          const old=action==='restoreVersion'?this.#version(s,input.versionId):null;
          const v=old||input;
          const title=label(v.title,100,'成果标题');
          body=versionBody(v.text);
          const source={taskId:v.taskId??null,agent:v.agent??null,runId:v.runId??null};
          check(validSource(source),'成果来源或成员无效。');
          const number=(s.versions.find(r=>r.title===title)?.number||0)+1;
          const item={id:generate('v'),title,number,createdAt,...source,restoredFrom:old?.id??null,
            sha256:digest(body)};
          s.versions=[item,...s.versions];break;
        }
        default:throw new SpaceError('不支持该项目操作。');
      }
      this.#commit(s,body);
    }
    try {this.#onChange(s.id)} catch {}
    return versionOnly?{...s.versions[0],text:body}:this.get(s.id);
  }
  act(input) { return guard(()=>this.#update(input)) }
  saveVersion(id,input) {
    return guard(()=>this.#update({...input,id,action:'saveVersion'},true));
  }
  restoreVersion(id,versionId) {
    return guard(()=>this.#update({id,action:'restoreVersion',versionId},true));
  }
  compare(id,leftId,rightId) {
    return guard(()=>{
      const s=this.#find(id);
      const left=this.#version(s,leftId),right=this.#version(s,rightId);
      return {left,right,lines:diff(left.text,right.text)};
    });
  }
}
module.exports={Spaces};
