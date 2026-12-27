'use strict';

// Single writer. Bind the server's port before constructing this queue.
const fs = require('node:fs');
const path = require('node:path');
const { renameLocal } = require('./local-rename.cjs');
const { randomBytes, createHash } = require('node:crypto');

const names = ['codex', 'claude', 'gemini'];
const retryable = ['error', 'stopped', 'interrupted'];
const active = ['running', 'queued', 'paused'];
const taskId = /^t-[a-f0-9]{16}$/;
const runId = /^r-[a-f0-9]{16}$/;
const fileId = /^f-[a-f0-9]{16}$/;
const id = prefix => prefix + '-' + randomBytes(8).toString('hex');
const now = () => new Date().toISOString();
const maxText = 65536;
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const clean = s => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g, '');
function publicError(message) {
  return Object.assign(new Error(message), { public: true });
}
// Adapters check before publishing files, then the queue checks again before
// recording success. Only an explicit leading signal is a failure, never a
// mention in the body, a filename or ordinary language about missing data.
const missingMessage = '成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。';
const preflightMessage='派发前检查未通过，按成员报告【材料不全】处理。';
const materialFailure=j=>j.error===missingMessage||j.blockedBeforeDispatch===true&&
  typeof j.error==='string'&&j.error.startsWith(preflightMessage);
class IncompleteMaterial extends Error {
  constructor(report) {
    super(missingMessage);
    this.public = true;
    // Keep the checked, redacted report out of serialized API errors and logs.
    Object.defineProperty(this, 'report', {value:report});
  }
  static check(text) {
    if (typeof text !== 'string') return;
    const report = clean(text);
    const start = report.replace(/[\u200b-\u200f\u2060\ufeff]/g, '');
    const prefix = /\s+|【(?:已看图|未确认看图)】|\[AGREE\]|\[REPLY:#?[1-9]\d?\]|#[1-9]\d?(?!\d)|#{1,6}(?=\s)|[-+](?=\s)|[*_>：:，,\x60]+/iy;
    let pos=0;
    while (prefix.test(start)) pos=prefix.lastIndex;
    const tag = start.slice(pos,pos+48).replace(/^【([^】]*)】/u,'[$1]');
    if (/^\[\s*(?:材料不全|materials?[_ -]incomplete|(?:incomplete|missing)[_ -]materials?)\s*\]/i.test(tag)) {
      throw new IncompleteMaterial(report.length<=maxText ? report : '');
    }
  }
}
function check(ok, message) {
  if (!ok) throw publicError(message);
}
function message(e, fallback) {
  // Never surface a raw filesystem error, provider response, stack, or command line.
  if (e?.public !== true || typeof e.message !== 'string') return fallback;
  return clean(e.message).replace(/\s+/g, ' ').trim().slice(0, 320) || fallback;
}
function field(value, limit, label) {
  check(typeof value === 'string' && value.length <= limit && value.isWellFormed() && clean(value) === value,
    label + '格式不正确或超过 ' + limit + ' 字。');
  return value.trim();
}
function selected(values, max, valid) {
  return Array.isArray(values) && values.length <= max &&
    new Set(values).size === values.length && Array.from(values).every(v => typeof v === 'string' && valid(v));
}
const toolCounts = counts => isObject(counts) && Object.entries(counts).every(([k,n])=>
 ['hub_calculate','hub_find','hub_read_page'].includes(k)&&Number.isSafeInteger(n)&&n>0);
function validPages(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.length<=6&&rows.every((item,i)=>
  isObject(item)&&Object.keys(item).length===3&&Number.isSafeInteger(item.index)&&item.index>=1&&item.index<=6&&
  (!i||item.index>rows[i-1].index)&&Number.isSafeInteger(item.size)&&item.size>0&&
  Number.isSafeInteger(item.through)&&item.through>=0&&item.through<=item.size)
}
function newJob(agent, instruction) {
  return {
    agent, instruction, runId: id('r'), status: 'queued', note: '等待分配',
    startedAt: null, endedAt: null, text: '', error: '', model: null, source: null, outputId: null
  };
}
function state(jobs, paused) {
  const seen = new Set(jobs.map(j => j.status));
  if (seen.has('running') || seen.has('queued')) {
    if (paused) return 'paused';
    return seen.has('running') ? 'running' : 'queued';
  }
  if (seen.has('stopped')) return 'stopped';
  if (seen.has('interrupted')) return 'interrupted';
  if (seen.has('error')) return seen.has('done') ? 'partial' : 'error';
  return 'done';
}
function interrupt(t) {
  for (const j of t.jobs) {
    if (j.status === 'running') Object.assign(j, {
      status: 'interrupted', endedAt: now(), note: '投递可能已经生效，请先核对回执。',
      error: '后台已中断，未自动重发。'
    });
    if (j.status === 'queued') j.note = '后台已重启或停止，等待手动继续。';
  }
  t.status = state(t.jobs, true);
}

const canonical = p => process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p);
function directory(p) {
  const s = fs.lstatSync(p,{bigint:true});
  check(s.isDirectory() && !s.isSymbolicLink() && canonical(fs.realpathSync.native(p)) === canonical(p),
    '任务目录无效，请检查是否使用了链接。');
  return s;
}
function regular(file, optional = false) {
  const s = fs.lstatSync(file, { throwIfNoEntry: false, bigint:true });
  if (optional && !s) return;
  check(s?.isFile() && !s.isSymbolicLink() && s.nlink === 1n && s.size <= 8388608n, '任务文件异常。');
  return s;
}
const iso = s => typeof s === 'string' && s.length === 24 && Number.isFinite(Date.parse(s));
const optionalTime = s => s === null || iso(s);
const string = (v, max) => typeof v === 'string' && v.length <= max;
// Persist positive eligibility. Old jobs lack a durable flowStep flag, so a
// retry must never infer "standalone" solely from the absence of review data.
const standalone=t=>t.requireFull===true&&!t.review&&!t.reviewPlan&&!t.imageMode&&!t.toolMode&&t.relayIds===undefined;
const extendedText=(t,j)=>t.extendedText===true&&standalone(t)&&j.requireFull===true&&
  ['claude','gemini'].includes(j.agent)&&!j.effectiveRelayIds?.length&&!j.supplements?.some(r=>r.imageMode);
function resultFits(t,j,text){
  if(!extendedText(t,j))return string(text,maxText);
  // Supplementary code points need two UTF-16 units each. The adapter
  // independently checks the entire raw JSON against its 160,000-byte bound.
  return string(text,96000)&&text.isWellFormed()&&Buffer.byteLength(text)<=160000&&[...text].length<=48000
}
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const agProof = v => isObject(v) && Object.keys(v).length === 4 &&
  typeof v.id === 'string' && /^h-[a-f0-9]{16}$/.test(v.id) && digest(v.digest) && digest(v.build) && digest(v.bind);
const mark = (t,j) => createHash('sha256').update(JSON.stringify([
  t.id,j.runId,j.agent,j.startedAt,t.topic,j.instruction,t.inputs?.[j.agent],t.fileIds,t.lead,t.persona,t.review,...(j.supplements?[j.supplements,j.requireFull]:[])
])).digest('hex');
const validRecovery = r => isObject(r) && Object.keys(r).length === 3+Number('answer' in r) && agProof(r.proof) &&
  digest(r.task) && typeof r.restored === 'boolean' && (!('answer' in r)||r.answer===null||digest(r.answer));
const receipt = r => isObject(r) && Object.keys(r).length === 3 + Number('retryOf' in r) &&
  (!('retryOf' in r) || (isObject(r.retryOf) && Object.keys(r.retryOf).length === 2 &&
    names.includes(r.retryOf.agent) && typeof r.retryOf.runId === 'string' && runId.test(r.retryOf.runId))) &&
  typeof r.nonce === 'string' && /^[a-f0-9-]{24,64}$/i.test(r.nonce) &&
  digest(r.digest) && (r.equivalent === null || digest(r.equivalent));
// Receipts live inside the same atomic file as dispatch state. Keep them out of
// every public task snapshot, the review context and the downstream adapters.
const publicFields = ['id','title','topic','createdAt','updatedAt','status','archived','fileIds',
  'jobs','toolMode','lead','persona','relayIds','imageMode','reviewPlan','review','inputs','requireFull'];
function view(t) {
  return structuredClone(Object.fromEntries(publicFields.filter(k => Object.hasOwn(t,k)).map(k => [k,t[k]])));
}
const validUsage=u=>isObject(u)&&Object.keys(u).length===3&&
  ['input','output','cached'].every(k=>Number.isSafeInteger(u[k])&&u[k]>=0)&&u.cached<=u.input;
const listTypes = {fileIds:fileId,relayIds:/^w-[a-f0-9]{16}$/};
const patchKeys=['runId','report','time','note','fileIds','relayIds','removeFileIds','removeRelayIds','requireFull','imageMode','usage','pageReads','blockedBeforeDispatch'];
function effective(t,j) {
  let fileIds=t.fileIds.slice(),relayIds=t.relayIds?.slice(),imageMode=t.imageMode;
  let context=t.inputs?.[j.agent]||'', requireFull=!!t.requireFull;
  const runs=new Set([j.runId]);
  for(const row of j.supplements??[]){
    check(isObject(row)&&Object.keys(row).every(k=>patchKeys.includes(k))&&iso(row.time)&&
      typeof row.runId==='string'&&runId.test(row.runId)&&!runs.has(row.runId)&&string(row.report,maxText)&&
      (!('usage' in row)||validUsage(row.usage))&&(!('pageReads' in row)||validPages(row.pageReads))&&
      (!('blockedBeforeDispatch' in row)||row.blockedBeforeDispatch===true)&&
      (!('imageMode' in row)||row.imageMode==='original')&&typeof row.requireFull==='boolean'&&
      (!requireFull||row.requireFull),'补料历史异常，不能降级或复用原轮次。');
    runs.add(row.runId);
    const merge=(ids,key,remove)=>{
      const add=row[key],drop=row[remove],valid=v=>listTypes[key].test(v);
      check(selected(add,6,valid)&&selected(drop,6,valid)&&drop.every(v=>ids.includes(v))&&add.every(v=>!ids.includes(v)),
        '请只移除该成员已收到的材料，新增材料须使用不同的编号。');
      return ids.filter(v=>!drop.includes(v)).concat(add);
    };
    fileIds=merge(fileIds,'fileIds','removeFileIds');
    const originals=merge(relayIds||[],'relayIds','removeRelayIds');
    relayIds=originals.length||t.relayIds!==undefined ? originals : undefined;
    check(fileIds.length+originals.length<=6,'原件和普通材料合计最多 6 份。');
    const note=field(row.note,12000,'补充说明');
    check(note||row.fileIds.length||row.relayIds.length,'请补充说明或新材料，不能仅移除原材料。');
    if(note)context+=(context?'\n':'')+'[用户补充 / User supplement]\n'+row.note;
    requireFull=row.requireFull;
    if(row.imageMode)imageMode=row.imageMode;
  }
  check(context.length<=260000,'原上下文与补充说明合计超过 260,000 个 UTF-16 码元。');
  check(!requireFull||fileIds.length||relayIds?.length,'全文校验至少需要一份可核验的文本附件。');
  return {fileIds,relayIds,requireFull,imageMode,context};
}
function validExtras(t,j){
  if('usage' in j && (j.agent!=='codex'||!validUsage(j.usage)))return false;
  if('blockedBeforeDispatch' in j && (j.blockedBeforeDispatch!==true||j.status!=='error'||!materialFailure(j)))return false;
  if('requireFull' in j && j.requireFull!==true)return false;
  if('supplements' in j && (!Array.isArray(j.supplements)||!j.supplements.length||t.review||t.reviewPlan||t.toolMode))return false;
  const material=effective(t,j);
  if(material.requireFull!==!!j.requireFull)return false;
  if(j.supplements){
    if(JSON.stringify(material.fileIds)!==JSON.stringify(j.effectiveFileIds)||
       JSON.stringify(material.relayIds||[])!==JSON.stringify(j.effectiveRelayIds))return false;
  }else if('effectiveFileIds' in j||'effectiveRelayIds' in j)return false;
  if(j.requireFull&&j.status==='done')return validProof(j.readEvidence,material,j);
  return !('readEvidence' in j);
}
function validProof(evidence,material,j){
  const {fileIds,relayIds=[]}=material;
  return require('./full-read.cjs').validEvidence(evidence,j.agent)&&
    evidence.every(row=>row.mode!=='pages'||j.pageReads?.some(p=>p.index===row.index&&p.through===row.bytes&&p.size===row.bytes))&&
    evidence.length===fileIds.length+relayIds.length&&
    [['file',fileIds],['workspace',relayIds]].every(([source,ids])=>
      ids.every((_,i)=>evidence.some(e=>e.source===source&&e.index===i+1)));
}
function retryJob(t,j,input){
  const next=newJob(j.agent,j.instruction);
  const history=j.supplements?.slice()||[];
  if(input.action==='supplement'){
    const d=input.patch;
    check(input.receipt&&d&&d.agent===j.agent&&d.taskId===t.id&&d.runId===j.runId&&
      j.status==='error'&&materialFailure(j)&&!t.review&&!t.reviewPlan&&!t.toolMode,
      '仅支持在明确报告材料不全的原任务上补料。');
    check((d.requireFull===undefined||typeof d.requireFull==='boolean')&&
      (!(j.requireFull||input.forceFull)||d.requireFull!==false)&&
      (d.imageMode===undefined||d.imageMode==='original'),'请检查原图授权和全文校验模式，不能降级。');
    const {fileIds=[],relayIds=[],removeFileIds=[],removeRelayIds=[],note=''}=d;
    history.push(structuredClone({runId:j.runId,report:j.text,time:now(),note,fileIds,relayIds,removeFileIds,removeRelayIds,
      requireFull:!!(j.requireFull||input.forceFull||d.requireFull),
      ...(d.imageMode?{imageMode:d.imageMode}:{}),...(j.usage?{usage:j.usage}:{}),
      ...(j.pageReads?{pageReads:j.pageReads}:{}),...(j.blockedBeforeDispatch?{blockedBeforeDispatch:true}:{})}));
  }
  if(history.length)next.supplements=history;
  const material=effective(t,next);
  if(material.requireFull)next.requireFull=true;
  if(history.length){
    next.effectiveFileIds=material.fileIds;
    next.effectiveRelayIds=material.relayIds||[];
  }
  return {next,material};
}
function validTask(t, key) {
  if (!isObject(t) || ('lead' in t && !names.includes(t.lead)) ||
      ('persona' in t && typeof t.persona!=='boolean') ||
      ('relayIds' in t && (!t.lead||!selected(t.relayIds,6,v=>/^w-[a-f0-9]{16}$/.test(v))))) return false;
  if (!isObject(t) || (Object.hasOwn(t,'imageMode') && t.imageMode!=='original') ||
      ('toolMode' in t && (t.toolMode!=='image'||!Array.isArray(t.relayIds)||t.jobs?.length!==1||t.jobs[0]?.agent!=='gemini')) ||
      ('requests' in t && (!Array.isArray(t.requests) || !t.requests.length || !t.requests.every(receipt))) ||
      ('recovery' in t && (!isObject(t.recovery)||!Object.entries(t.recovery).every(([k,r]) =>
        ['gemini','claude'].includes(k)&&validRecovery(r)))) ||
      ('retired' in t && (!isObject(t.retired)||!Object.entries(t.retired).every(([k,r])=>runId.test(k)&&validRecovery(r))))||
      ('requireFull' in t && t.requireFull!==true)||
      ('extendedText' in t && (t.extendedText!==true||!standalone(t)))||
      Object.keys(t).length !== 9+Number('extendedText' in t)+Number('retired' in t)+Number('requireFull' in t)+Number('recovery' in t)+Number('requests' in t)+Number('reviewPlan' in t)+Number('toolMode' in t)+Number("lead" in t)+Number("persona" in t)+Number("relayIds" in t)+Number(t.imageMode==='original')+Number(!!t.review)+Number(!!t.inputs) || t.id !== key ||
      (t.review && (!taskId.test(t.review.rootId)||!['review','revise','summary','followup'].includes(t.review.stage))) ||
      (t.inputs && (!isObject(t.inputs)||!Object.entries(t.inputs).every(([agent,txt])=>names.includes(agent)&&string(txt,260000)&&txt.isWellFormed()))) ||
      !string(t.title, 100) || !string(t.topic, 1200) || !t.topic.trim() ||
      !iso(t.createdAt) || !iso(t.updatedAt) || typeof t.archived !== 'boolean' ||
      !selected(t.fileIds, 6, s => fileId.test(s)) ||
      !Array.isArray(t.jobs) || !t.jobs.length ||
      !selected(t.jobs.map(j => j?.agent), names.length, s => names.includes(s))) return false;
  if ('reviewPlan' in t && (!isObject(t.reviewPlan) || Object.keys(t.reviewPlan).length !== 2 ||
      ![1,2].includes(t.reviewPlan.rounds) || t.jobs.length < 2 ||
      !t.jobs.some(j => j.agent === t.reviewPlan.moderator))) return false;
  for (const j of t.jobs) {
    if ('toolReceipt' in j && (!isObject(j.toolReceipt)||Object.keys(j.toolReceipt).length!==3||
        !string(j.toolReceipt.name,80)||!string(j.toolReceipt.detail,320)||!['verified','reported','missing','unavailable'].includes(j.toolReceipt.status))) return false;
    if ('pageReads' in j && (j.agent!=='codex'||!validPages(j.pageReads)))return false;
    if ('toolCounts' in j && (j.agent!=='codex'||!toolCounts(j.toolCounts)))return false;
    if(!validExtras(t,j))return false;
    const extra=['requireFull','supplements','effectiveFileIds','effectiveRelayIds','readEvidence','blockedBeforeDispatch','usage'].filter(k=>k in j).length;
    if (Object.keys(j).length !== 12+extra+Number('toolReceipt' in j)+Number('toolCounts' in j)+Number('pageReads' in j) || !string(j.instruction, 1200) || !runId.test(j.runId) ||
        !['running', 'queued', 'done', ...retryable].includes(j.status) ||
        !string(j.note, 320) || !string(j.error, 320) || !(j.status==='done'?resultFits(t,j,j.text):string(j.text,maxText)) ||
        !optionalTime(j.startedAt) || !optionalTime(j.endedAt) ||
        !(j.model === null || string(j.model, 128)) || !(j.source === null || string(j.source, 64)) ||
        !(j.outputId === null || fileId.test(j.outputId))) return false;
  }
  return state(t.jobs, t.status === 'paused') === t.status && !(t.archived && active.includes(t.status));
}

class Queue {
  #dir;
  #files;
  #run;
  #recover;
  #validate;
  #online;
  #slot;
  #notify;
  #tasks = new Map();
  #requests = new Map();
  #waiting = new Map(); // insertion order, explicit retries go to the tail
  #busy = new Map();    // one in-flight operation per agent until its adapter settles
  #dirty = new Set();
  #timer;
  #closed = false;
  #draining = false;
  #lastCreated = 0;
  #fault = false;
  unreadable = 0;

  constructor({root, files, run, recover, validate, online, slot = () => true, onChange = () => {}}) {
    check(path.isAbsolute(root), '任务目录必须使用绝对路径。');
    directory(root);
    this.#dir = path.join(root, 'tasks');
    if (!fs.existsSync(this.#dir)) fs.mkdirSync(this.#dir, {mode: 0o700});
    directory(this.#dir);
    this.#files = files;
    this.#run = run;
    this.#recover = recover;
    this.#validate = validate;
    this.#online = online;
    this.#slot = slot;
    this.#notify = onChange;
    const saved = [];
    for (const name of fs.readdirSync(this.#dir)) {
      if (!/^t-[a-f0-9]{16}\.json$/.test(name)) continue;
      try {
        const file = path.join(this.#dir, name);
        regular(file);
        const t = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!validTask(t, name.slice(0, -5))) throw Error();
        saved.push(t);
      } catch { this.unreadable++; }
    }
    for (const t of saved.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      this.#lastCreated = Math.max(this.#lastCreated, Date.parse(t.createdAt));
      if (active.includes(t.status)) {
        interrupt(t);
        t.updatedAt = now();
        this.#write(t);
      }
      this.#tasks.set(t.id, t);
      for (const r of t.requests ?? []) {
        if (this.#requests.has(r.nonce)) {
          this.unreadable++;
          this.#requests.set(r.nonce, null);
        } else this.#requests.set(r.nonce, {id:t.id, ...r});
      }
      for (const j of t.jobs) if (j.status === 'queued') this.#waiting.set(j.runId, t.id);
    }
  }

  #write(t, fresh = false) {
    const parent = directory(this.#dir);
    const file = path.join(this.#dir, t.id + '.json');
    const before = regular(file, fresh);
    check(!fresh || !before, '任务编号冲突。');
    const tmp = file + '.' + id('tmp');
    const body = JSON.stringify(t);
    check(Buffer.byteLength(body) <= 8 * 1024 * 1024, '任务记录过长。');
    fs.writeFileSync(tmp, body, {flag:'wx', mode:0o600, flush:true});
    const own = regular(tmp);
    const same = (a,b) => a.dev === b.dev && a.ino === b.ino && a.birthtimeNs === b.birthtimeNs;
    const staged = () => {
      check(same(parent,directory(this.#dir)) && same(own,regular(tmp)), '任务暂存路径异常。');
      check(fs.readFileSync(tmp).equals(Buffer.from(body)), '任务暂存内容已改变。');
    };
    try {
      renameLocal(tmp,file,()=>{
        staged();
        const current = regular(file,fresh);
        check(fresh ? !current : same(before,current) && before.size === current.size &&
          before.mtimeNs === current.mtimeNs && before.ctimeNs === current.ctimeNs, '任务记录已改变。');
      });
    } catch (e) {
      try { staged(); fs.unlinkSync(tmp); } catch {}
      throw e;
    }
  }
  #changed() {
    try { this.#notify(); } catch { /* a disconnected observer must not interrupt a task */ }
  }
  #commit(t, fresh = false) {
    try {
      t.updatedAt = now();
      this.#write(t, fresh);
      this.#dirty.delete(t.id);
      this.#tasks.set(t.id, t);
    } catch {
      this.#fault = true;
      this.shutdown();
      throw publicError('无法安全保存任务，已停止投递。请检查目录和磁盘空间后重启。');
    }
  }
  // Coalesce streamed text so one token does not mean one disk sync.
  #stream(t, job, key, data) {
    if (typeof data !== 'string' || !data || !this.#live(t, job)) return;
    if (key === 'text') job.text += clean(data.slice(0, maxText - job.text.length));
    else job.note = clean(data.slice(0, 320));
    this.#dirty.add(t.id);
    this.#timer ??= setTimeout(() => {
      this.#timer = null;
      if (!this.#dirty.size) return;
      try { for (const k of this.#dirty) this.#commit(this.#tasks.get(k)); }
      catch { return; }
      this.#changed();
    }, 180);
  }
  #live(t, j) {
    return !this.#closed && j.status === 'running' && t.jobs.includes(j) && this.#busy.get(j.agent)?.job === j;
  }
  #open() {
    check(!this.#closed, this.#fault ? '任务存储异常，已停止投递。' : '后台正在关闭。');
  }
  #find(key) {
    check(typeof key === 'string' && taskId.test(key) && this.#tasks.has(key), '任务不存在。');
    return this.#tasks.get(key);
  }
  get(key) { return view(this.#find(key)); }
  list() { return [...this.#tasks.values()].reverse().map(view); }
  active() {
    for (const t of this.#tasks.values()) if (active.includes(t.status)) return true;
    return false;
  }
  summaries(key) {
    const rows = key ? (this.#tasks.has(key) ? [this.#tasks.get(key)] : []) : [...this.#tasks.values()].reverse();
    return rows.map(t => ({
      id:t.id, toolMode:t.toolMode, relayIds:t.relayIds?.slice(), lead:t.lead || 'codex',
      persona:!!t.persona, review:structuredClone(t.review), title:t.title, status:t.status,
      archived:t.archived, createdAt:t.createdAt, updatedAt:t.updatedAt,
      jobs:t.jobs.map(({agent,status,outputId,note,runId}) => ({agent,status,
        ...(['error','interrupted'].includes(status)&&runId?{runId}:{}),
        ...(status==='done'&&outputId===null&&!t.review&&!t.reviewPlan&&!t.imageMode&&!t.toolMode&&t.relayIds===undefined&&
          /^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(note)?{copyMissing:true}:{})}))
    }));
  }
  request(nonce, candidate) {
    const existing = this.#requests.get(nonce);
    if (!existing) {
      // A missing/corrupt record cannot prove the operation was never sent.
      if (this.unreadable) throw Object.assign(publicError('有任务记录无法读取，无法排除重复投递，请核对任务目录。'), {statusCode:503});
      return null;
    }
    if (candidate && existing.digest !== candidate.digest &&
        !(existing.equivalent && existing.equivalent === candidate.equivalent)) {
      throw Object.assign(publicError('此请求编号已用于不同的操作或参数，请核对原任务。'), {statusCode:409});
    }
    const task = this.get(existing.id);
    if (!candidate && existing.retryOf) task.retryOf = {...existing.retryOf};
    return task;
  }
  #pending(r) {
    if (r === undefined) return null;
    check(receipt(r), '请求编号或摘要无效。');
    return this.request(r.nonce, r);
  }
  #record(t, r, fresh = false) {
    if (r) (t.requests ??= []).push(structuredClone(r));
    this.#commit(t, fresh);
    if (r) this.#requests.set(r.nonce, {id:t.id,...t.requests.at(-1)});
  }

  create(input) {
    this.#open();
    check(isObject(input), '请填写任务。');
    const previous = this.#pending(input.receipt);
    if (previous) return previous;
    const {agents, instructions = {}, fileIds = []} = input;
    const topic = field(input.topic, 1200, '任务内容');
    check(topic, '请填写任务内容。');
    const title = field(input.title ?? '', 100, '标题') || Array.from(topic.split(/[\r\n]/)[0]).slice(0, 36).join('');
    check(selected(agents, 3, s => names.includes(s)) && agents.length, '请至少选择一位不同的成员。');
    check(isObject(instructions) && Object.keys(instructions).every(a => names.includes(a)), '分工格式有误。');
    check(selected(fileIds, 6, f => fileId.test(f)), '请选择最多六个不同的共享文件。');
    const jobs = agents.map(a => newJob(a, field(instructions[a] ?? '', 1200, '成员分工')));
    check(input.requireFull===undefined||typeof input.requireFull==='boolean','全文校验参数无效。');
    if(input.requireFull)for(const j of jobs)j.requireFull=true;
    try {
      for (const f of fileIds) check(this.#files.get(f), '选中的文件不可用。');
    } catch (e) { throw publicError(message(e, '选中的文件不可用。')); }
    this.#lastCreated = Math.max(Date.now(), this.#lastCreated + 1);
    const createdAt = new Date(this.#lastCreated).toISOString();
    const t = {id:id('t'), title, topic, createdAt, updatedAt:createdAt, status:'queued',
      archived:false, fileIds:[...fileIds], jobs,...(input.requireFull?{requireFull:true}:{}),...(input.toolMode==='image'?{toolMode:'image'}:{}),
      ...(input.lead!==undefined?{lead:input.lead}:{}),...(input.persona!==undefined?{persona:input.persona}:{}),
      ...(input.relayIds!==undefined?{relayIds:structuredClone(input.relayIds)}:{}),...(input.imageMode==='original'?{imageMode:'original'}:{}),
      ...(input.reviewPlan!==undefined?{reviewPlan:structuredClone(input.reviewPlan)}:{}),
      ...(input.review?{review:structuredClone(input.review)}:{}),...(input.inputs?{inputs:structuredClone(input.inputs)}:{})};
    if(!input.flowStep&&standalone(t)&&jobs.some(j=>j.agent!=='codex'))t.extendedText=true;
    check(validTask(t,t.id),'任务的评审或材料信息无效。');
    if(t.requireFull&&!input.flowStep)for(const j of jobs)this.#materials(t,j);
    this.#record(t, input.receipt, true);
    for (const j of jobs) this.#waiting.set(j.runId, t.id);
    this.pump();
    this.#changed();
    return this.get(t.id);
  }

  // No generic action, request replay, pump, retry or network call. Validate
  // the caller's run before even looking up the private transport proof.
  restoreCopy(id, agent, runId) {
    this.#open();
    const t=this.#find(id);
    check(!t.archived&&!active.includes(t.status)&&!t.review&&!t.reviewPlan&&
      !t.toolMode&&!t.imageMode&&t.relayIds===undefined,'仅限已结束的普通文字任务。');
    const j=t.jobs.find(j=>j.agent===agent);
    check(j&&j.runId===runId&&j.status==='done'&&j.text.trim()&&!j.error,'请核对已完成的原单和运行编号。');
    IncompleteMaterial.check(j.text);
    if(j.outputId)return view(t);
    check(/^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(j.note),'该回复不满足补存条件。');
    this.#saveCopy(t,j,true);
    check(j.outputId,'仍无法写入共享副本，原回复保留，未重发。');
    j.note='已补存共享副本，未重发。';
    this.#commit(t);this.#changed();
    return view(t);
  }
  recover(id, agent, runId) {
    this.#open();
    const t=this.#find(id);
    check(!t.archived && !active.includes(t.status) && !t.review && !t.reviewPlan,
      '请先确认原任务已结束且未归档或进入评审。');
    check(['claude','gemini'].includes(agent) && t.relayIds===undefined && !t.imageMode && !t.toolMode,
      '只能恢复 Claude 或 Gemini 的普通文字回执。');
    const j=t.jobs.find(j=>j.agent===agent);
    check(j && j.runId===runId, '本轮运行编号已改变，请先核对最新任务。');
    check(!j.requireFull&&!j.effectiveRelayIds?.length&&!j.supplements?.some(x=>x.imageMode),'全文校验、原图与工作区补料不支持恢复文字回执。');
    const saved=t.recovery?.[agent];
    if (j.status==='done' && saved?.restored) return view(t);
    // A verified missing-material report is conclusive. A later file edit
    // must not turn that same rejected run into a successful delivery.
    check(!materialFailure(j),missingMessage);
    check(retryable.includes(j.status) && j.startedAt && this.#busy.get(agent)?.job!==j,
      '只能恢复已投递后失败、中断或停止的成员。请等待原操作结束。');
    check(saved && saved.task===mark(t,j), '缺少匹配的原单凭证，不能自动恢复旧回执。请核对原会话，未重发。');
    check(typeof this.#recover==='function','专用连接未提供原回执核验，未重发。');
    try {
      const result=this.#recover({taskId:id,runId,agent,proof:{...saved.proof,answer:saved.answer}});
      this.#finish(t,j,result,true);
    } catch(e) {
      if (e instanceof IncompleteMaterial) {
        j.text=e.report;
        j.error=e.message;
        j.note='未完成';
        this.#commit(t);
        this.#changed();
      }
      throw publicError(message(e,'原回执无法安全读取，未恢复，未重发。'));
    }
    j.error='';
    j.note='已从原回执恢复，未重发。'+(j.outputId?'':j.note);
    saved.restored=true;
    j.endedAt=now();
    t.status=state(t.jobs,false);
    this.#commit(t);
    this.#changed();
    return view(t);
  }

  act(input) {
    this.#open();
    check(isObject(input), '任务操作无效。');
    const {action, agent} = input;
    const previous = this.#pending(input.receipt);
    if (previous) return previous;
    const t = this.#find(input.id);
    check(!t.archived || action === 'restore', '请先恢复归档任务。');
    const cancel = [];
    switch (action) {
      case 'pause':
        check(['running','queued'].includes(t.status), '任务当前无法暂停。');
        t.status = 'paused';
        break;
      case 'resume':
        check(t.status === 'paused', '任务没有暂停。');
        t.status = state(t.jobs, false);
        break;
      case 'stop':
        check(active.includes(t.status), '任务已经结束。');
        for (const j of t.jobs) {
          if (j.status === 'running') cancel.push(this.#busy.get(j.agent).abort);
          if (j.status === 'running' || j.status === 'queued') {
            this.#waiting.delete(j.runId);
            j.note = j.startedAt ? '已停止接收，已提交的请求可能仍在生成。' : '未投递。';
            j.status = 'stopped';
            j.endedAt = now();
          }
        }
        t.status = 'stopped';
        break;
      case 'supplement':
      case 'retry': {
        const i = t.jobs.findIndex(j => j.agent === agent);
        const j = t.jobs[i];
        check(j && retryable.includes(j.status) && (!input.runId || j.runId === input.runId),
          '请明确选择失败、已停止或中断的成员，并确认需要重新投递。');
        const {next:replacement,material}=retryJob(t,j,input);
        if(replacement.requireFull||replacement.supplements)this.#materials(t,replacement,material,action==='supplement'?input.patch:null);
        const candidate={...t,jobs:t.jobs.with(i,replacement),status:'queued'};
        check(Buffer.byteLength(JSON.stringify(candidate))<7*1024*1024,'任务记录过长，未重发。');
        if(t.recovery?.[agent]){
          (t.retired??={})[j.runId]=t.recovery[agent];
          delete t.recovery[agent];
        }
        t.jobs[i] = replacement;
        this.#waiting.set(replacement.runId, t.id);
        t.status = state(t.jobs, t.status === 'paused');
        break;
      }
      case 'archive':
        check(!active.includes(t.status), '任务结束后才能归档。');
        t.archived = true;
        break;
      case 'restore':
        check(t.archived, '任务未归档。');
        t.archived = false;
        break;
      default: throw publicError('任务操作无效。');
    }
    this.#record(t, input.receipt);
    for (const controller of cancel) controller.abort();
    this.pump();
    this.#changed();
    return this.get(t.id);
  }

  // A paused job is still queued, but must never reserve another project's turn.
  waitingFor(agent) {
    if(this.#closed||this.#busy.has(agent))return false;
    for(const [rid,key] of this.#waiting){
      const t=this.#tasks.get(key);
      if(t.status!=='paused'&&t.jobs.some(j=>j.runId===rid&&j.agent===agent))return true
    }
    return false
  }
  #available(agent) {
    try { return this.#online(agent) === true; } catch { return false; }
  }
  pump() {
    if (this.#closed || this.#draining || !this.#waiting.size) return;
    this.#draining = true;
    let changed = false;
    try {
      const availability = new Map(), slots = new Map();
      for (const [rid, key] of this.#waiting) {
        const t = this.#tasks.get(key);
        const j = t.jobs.find(job => job.runId === rid);
        if (this.#closed) break;
        if (t.status === 'paused') continue;
        if (!availability.has(j.agent)) availability.set(j.agent, this.#available(j.agent));
        if(availability.get(j.agent)&&!slots.has(j.agent))slots.set(j.agent,this.#slot(j.agent));
        const note = !availability.get(j.agent) ? '等待成员上线' : this.#busy.has(j.agent)||!slots.get(j.agent) ? '等待上一项任务结束' : '';
        if (note) {
          if (j.note !== note) { j.note = note; changed = true; }
          continue;
        }
        this.#waiting.delete(rid);
        this.#launch(t, j);
        changed = true;
      }
    } catch {
      // A storage failure has already closed the queue. Do not let an interval crash the process.
      if (!this.#closed) { this.#fault = true; this.shutdown(); }
    } finally { this.#draining = false; }
    if (changed) this.#changed();
  }
  #launch(t, j) {
    const abort = new AbortController();
    this.#busy.set(j.agent, {job:j, abort});
    j.status = 'running';
    j.note = '准备投递';
    j.startedAt = now();
    t.status = 'running';
    this.#commit(t); // durable dispatch barrier before invoking any external adapter
    this.#work(t, j, abort.signal).catch(() => {
      if (!this.#closed) { this.#fault = true; this.shutdown(); }
    });
  }
  #materials(t,j,material=effective(t,j),patch=null){
    const {fileIds,requireFull}=material;
    const files=requireFull ? this.#files.describeFull(fileIds) : fileIds.length ? this.#files.describe(fileIds) : [];
    check(Array.isArray(files)&&files.length===fileIds.length,'共享文件已不可用，未投递。');
    check(!files.some(row=>row.truncated),'普通材料超过 96,000 个 UTF-16 单位，未投递。请拆分材料或用工作区原件。');
    let expected;
    if(requireFull||j.supplements){
      check(this.#validate,'无法核验补充材料，未投递。');
      expected=this.#validate(t,j,{...material,files},patch);
    }
    return {...material,files,expected,...(files.some(f=>f.kind==='image')?{}:{imageMode:undefined})};
  }
  async #work(t, j, signal) {
    let dispatched=false;
    try {
      const material=this.#materials(t,j);
      const {files,relayIds,imageMode,context,requireFull}=material;
      dispatched=true;
      const result = await this.#run({
        agent:j.agent, taskId:t.id, runId:j.runId, topic:t.topic, lead:t.lead,persona:t.persona,relayIds, instruction:j.instruction, files, signal,imageMode,requireFull,toolMode:t.toolMode,
        context,review:t.review,...(extendedText(t,j)?{allowLongText:true}:{}),
        ...(!t.review && !t.toolMode && !requireFull && !imageMode && relayIds===undefined && j.agent!=='codex' ? {
          onRecovery:proof=>{
            check(this.#live(t,j)&&agProof(proof)&&!t.recovery?.[j.agent], '原任务凭证异常，未投递。');
            (t.recovery??={})[j.agent]={proof:structuredClone(proof),task:mark(t,j),restored:false};
            this.#commit(t); // durable before the adapter exposes bound1.json to the poller
            return answer=>{
              if(this.#live(t,j)) t.recovery[j.agent].answer=digest(answer)?answer:null;
            };
          }
        } : {}),
        ...(j.agent==='codex'?{onUsage:usage=>{
          if(this.#live(t,j)&&validUsage(usage))j.usage={...usage};
        },onPages:rows=>{
          if(!this.#live(t,j)||!validPages(rows))return;
          j.pageReads=structuredClone(rows);
          this.#stream(t,j,'note',j.note||'核对原件');
        }}:{}),
        onStatus:s => this.#stream(t, j, 'note', s), onDelta:s => this.#stream(t, j, 'text', s)
      });
      if (!this.#live(t, j)) return;
      this.#finish(t,j,result,false,material.expected);
      if (t.recovery) delete t.recovery[j.agent];
    } catch (e) {
      if (!this.#live(t, j)) return;
      j.status = 'error';
      j.note = '未完成';
      if((!dispatched||e?.blockedBeforeDispatch===true)&&(j.requireFull||j.supplements||t.relayIds?.length)){
        j.blockedBeforeDispatch=true;
        if(!(e instanceof IncompleteMaterial)){
          const report=message(e,'原件未通过投递前检查。');
          e=new IncompleteMaterial(report.startsWith('【材料不全】')?report:'【材料不全】'+report);
        }
      }
      if(e instanceof IncompleteMaterial) j.text=e.report;
      if(t.toolMode==='image')j.toolReceipt={name:'Nano Banana',status:e.code==='NATIVE_UNAVAILABLE'?'unavailable':'missing',detail:'未验证原图，未改用其他方式。'};
      // Keep trusted preflight diagnostics (e.g. excess PNG byte count) in
      // the visible error too. Never copy an untrusted model reply into it.
      j.error = j.blockedBeforeDispatch ? message({public:true,message:preflightMessage+j.text.replace(/^【材料不全】/,'')},preflightMessage)
        : message(e, '任务执行失败，请检查连接和回执后决定是否重试。');
    } finally {
      this.#busy.delete(j.agent);
      if (!this.#closed && t.jobs.includes(j) && (j.status === 'done' || j.status === 'error')) {
        j.endedAt = now();
        t.status = state(t.jobs, t.status === 'paused');
        this.#commit(t);
        this.#changed();
      }
      this.pump();
    }
  }
  #finish(t,j,result,restoring=false,expected) {
    check(resultFits(t,j,result?.text) && clean(result.text).trim(), '回复为空或过长，请核对原会话。');
    IncompleteMaterial.check(result.text);
    if(j.requireFull){
      if(!validProof(result.readEvidence,effective(t,j),j)||!expected||expected.some((row,i)=>
        Object.keys(row).some(k=>row[k]!==result.readEvidence[i]?.[k])))throw new IncompleteMaterial('【材料不全】缺少完整的全文阅读凭据，未记为完成。');
      j.readEvidence=structuredClone(result.readEvidence);
    }
    j.text = clean(result.text);
    if(t.toolMode==='image'){
      const receipt=result.toolReceipt;
      check(receipt?.status==='verified' && string(receipt.name,80) && string(receipt.detail,320),'没有可核验的生图原件，未记为完成。');
      j.toolReceipt={name:clean(receipt.name),status:'verified',detail:clean(receipt.detail)};
    }
    if(j.agent==='codex'&&toolCounts(result.toolCounts)&&Object.keys(result.toolCounts).length)j.toolCounts={...result.toolCounts};
    j.model = string(result.model, 128) ? clean(result.model) : null;
    j.source = string(result.source, 64) ? clean(result.source) : null;
    j.status = 'done';
    j.note = '已完成';
    this.#saveCopy(t,j,restoring);
  }
  #saveCopy(t,j,restoring) {
    try {
      const filename = j.agent + '-' + t.id.slice(2, 10) + '-' + j.runId.slice(2, 10) + '.md';
      // A crash after file creation but before task commit may leave a verified
      // copy on disk. Reuse only this exact member, run and content.
      const previous=restoring&&this.#files.list?.().find(f=>
        f.owner===j.agent&&f.taskId===t.id&&f.runId===j.runId&&f.name===filename&&
        f.sha256===createHash('sha256').update(j.text).digest('hex'));
      if(previous)check(this.#files.read(previous.id).equals(Buffer.from(j.text)),'共享文件内容校验失败。');
      const output = previous || this.#files.add(filename, Buffer.from(j.text), {owner:j.agent, taskId:t.id, runId:j.runId});
      check(fileId.test(output?.id), '文件中心回执异常。');
      j.outputId = output.id;
    } catch (e) {
      j.note = '正文已保存，未生成共享文件。' + message(e, '请检查文件中心。').slice(0, 280);
    }
  }
  shutdown() {
    if (this.#closed) return;
    this.#closed = true;
    clearTimeout(this.#timer);
    this.#waiting.clear();
    for (const t of this.#tasks.values()) {
      if (!active.includes(t.status)) continue;
      interrupt(t);
      t.updatedAt = now();
      // Never overwrite a conflicting snapshot while handling a storage fault.
      // A clean restart already marks previously running tasks interrupted.
      if (!this.#fault) {
        try { this.#write(t); } catch { this.#fault = true; }
      }
    }
    for (const {abort} of this.#busy.values()) abort.abort();
    this.#changed();
  }
}
// Only an explicit prefix in the original brief sets the no-search mode.
// Do not derive permissions from translated text, a peer, a URL or attachments.
function offlineRequest(topic){
  return typeof topic==='string'&&/^\s*(?:\[offline\]|【禁止联网】)/i.test(topic);
}
module.exports = {Queue,offlineRequest,IncompleteMaterial,materialFailure};
