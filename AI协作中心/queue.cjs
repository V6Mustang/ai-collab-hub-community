'use strict';

// Single writer. Bind the server's port before constructing this queue.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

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
  const s = fs.lstatSync(p);
  check(s.isDirectory() && !s.isSymbolicLink() && canonical(fs.realpathSync.native(p)) === canonical(p),
    '任务目录无效，请检查是否使用了链接。');
}
function regular(file, optional = false) {
  const s = fs.lstatSync(file, { throwIfNoEntry: false });
  if (optional && !s) return;
  check(s?.isFile() && !s.isSymbolicLink() && s.nlink === 1 && s.size <= 2 * 1024 * 1024, '任务文件异常。');
}
const iso = s => typeof s === 'string' && s.length === 24 && Number.isFinite(Date.parse(s));
const optionalTime = s => s === null || iso(s);
const string = (v, max) => typeof v === 'string' && v.length <= max;
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const receipt = r => isObject(r) && Object.keys(r).length === 3 + Number('retryOf' in r) &&
  (!('retryOf' in r) || (isObject(r.retryOf) && Object.keys(r.retryOf).length === 2 &&
    names.includes(r.retryOf.agent) && typeof r.retryOf.runId === 'string' && runId.test(r.retryOf.runId))) &&
  typeof r.nonce === 'string' && /^[a-f0-9-]{24,64}$/i.test(r.nonce) &&
  digest(r.digest) && (r.equivalent === null || digest(r.equivalent));
// Receipts live inside the same atomic file as dispatch state. Keep them out of
// every public task snapshot, the review context and the downstream adapters.
const publicFields = ['id','title','topic','createdAt','updatedAt','status','archived','fileIds',
  'jobs','toolMode','lead','persona','relayIds','imageMode','reviewPlan','review','inputs'];
function view(t) {
  return structuredClone(Object.fromEntries(publicFields.filter(k => Object.hasOwn(t,k)).map(k => [k,t[k]])));
}
function validTask(t, key) {
  if (!isObject(t) || ('lead' in t && !names.includes(t.lead)) ||
      ('persona' in t && typeof t.persona!=='boolean') ||
      ('relayIds' in t && (!t.lead||!selected(t.relayIds,6,v=>/^w-[a-f0-9]{16}$/.test(v))))) return false;
  if (!isObject(t) || (Object.hasOwn(t,'imageMode') && t.imageMode!=='original') ||
      ('toolMode' in t && (t.toolMode!=='image'||!Array.isArray(t.relayIds)||t.jobs?.length!==1||t.jobs[0]?.agent!=='gemini')) ||
      ('requests' in t && (!Array.isArray(t.requests) || !t.requests.length || !t.requests.every(receipt))) ||
      Object.keys(t).length !== 9+Number('requests' in t)+Number('reviewPlan' in t)+Number('toolMode' in t)+Number("lead" in t)+Number("persona" in t)+Number("relayIds" in t)+Number(t.imageMode==='original')+Number(!!t.review)+Number(!!t.inputs) || t.id !== key ||
      (t.review && (!taskId.test(t.review.rootId)||!['review','revise','summary','followup'].includes(t.review.stage))) ||
      (t.inputs && (!isObject(t.inputs)||!Object.entries(t.inputs).every(([agent,txt])=>names.includes(agent)&&string(txt,6000)))) ||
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
    if (Object.keys(j).length !== 12+Number('toolReceipt' in j) || !string(j.instruction, 1200) || !runId.test(j.runId) ||
        !['running', 'queued', 'done', ...retryable].includes(j.status) ||
        !string(j.note, 320) || !string(j.error, 320) || !string(j.text, maxText) ||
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
  #online;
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

  constructor({root, files, run, online, onChange = () => {}}) {
    check(path.isAbsolute(root), '任务目录必须使用绝对路径。');
    directory(root);
    this.#dir = path.join(root, 'tasks');
    if (!fs.existsSync(this.#dir)) fs.mkdirSync(this.#dir, {mode: 0o700});
    directory(this.#dir);
    this.#files = files;
    this.#run = run;
    this.#online = online;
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
    directory(this.#dir);
    const file = path.join(this.#dir, t.id + '.json');
    if (fresh) check(!fs.lstatSync(file, {throwIfNoEntry:false}), '任务编号冲突。');
    else regular(file);
    const tmp = file + '.' + id('tmp');
    const body = JSON.stringify(t);
    check(Buffer.byteLength(body) <= 2 * 1024 * 1024, '任务记录过长。');
    fs.writeFileSync(tmp, body, {flag:'wx', mode:0o600, flush:true});
    try { fs.renameSync(tmp, file); }
    catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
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
      jobs:t.jobs.map(({agent,status}) => ({agent,status}))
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
    try {
      for (const f of fileIds) check(this.#files.get(f), '选中的文件不可用。');
    } catch (e) { throw publicError(message(e, '选中的文件不可用。')); }
    this.#lastCreated = Math.max(Date.now(), this.#lastCreated + 1);
    const createdAt = new Date(this.#lastCreated).toISOString();
    const t = {id:id('t'), title, topic, createdAt, updatedAt:createdAt, status:'queued',
      archived:false, fileIds:[...fileIds], jobs,...(input.toolMode==='image'?{toolMode:'image'}:{}),
      ...(input.lead!==undefined?{lead:input.lead}:{}),...(input.persona!==undefined?{persona:input.persona}:{}),
      ...(input.relayIds!==undefined?{relayIds:structuredClone(input.relayIds)}:{}),...(input.imageMode==='original'?{imageMode:'original'}:{}),
      ...(input.reviewPlan!==undefined?{reviewPlan:structuredClone(input.reviewPlan)}:{}),
      ...(input.review?{review:structuredClone(input.review)}:{}),...(input.inputs?{inputs:structuredClone(input.inputs)}:{})};
    check(validTask(t,t.id),'任务的评审或材料信息无效。');
    this.#record(t, input.receipt, true);
    for (const j of jobs) this.#waiting.set(j.runId, t.id);
    this.pump();
    this.#changed();
    return this.get(t.id);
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
      case 'retry': {
        const i = t.jobs.findIndex(j => j.agent === agent);
        const j = t.jobs[i];
        check(j && retryable.includes(j.status) && (!input.runId || j.runId === input.runId),
          '请明确选择失败、已停止或中断的成员，并确认需要重新投递。');
        const replacement = newJob(agent, j.instruction);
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

  #available(agent) {
    try { return this.#online(agent) === true; } catch { return false; }
  }
  pump() {
    if (this.#closed || this.#draining || !this.#waiting.size) return;
    this.#draining = true;
    let changed = false;
    try {
      const availability = new Map();
      for (const [rid, key] of this.#waiting) {
        const t = this.#tasks.get(key);
        const j = t.jobs.find(job => job.runId === rid);
        if (this.#closed) break;
        if (t.status === 'paused') continue;
        if (!availability.has(j.agent)) availability.set(j.agent, this.#available(j.agent));
        const note = !availability.get(j.agent) ? '等待成员上线' : this.#busy.has(j.agent) ? '等待上一项任务结束' : '';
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
  async #work(t, j, signal) {
    try {
      const files = t.fileIds.length ? this.#files.describe([...t.fileIds]) : [];
      check(Array.isArray(files) && files.length === t.fileIds.length, '共享文件已不可用，未投递。');
      const result = await this.#run({
        agent:j.agent, taskId:t.id, runId:j.runId, topic:t.topic, lead:t.lead,persona:t.persona,relayIds:t.relayIds?.slice(), instruction:j.instruction, files, signal,imageMode:t.imageMode,toolMode:t.toolMode,
        context:t.inputs?.[j.agent]||'',review:t.review,
        onStatus:s => this.#stream(t, j, 'note', s), onDelta:s => this.#stream(t, j, 'text', s)
      });
      if (!this.#live(t, j)) return;
      check(string(result?.text, maxText) && clean(result.text).trim(), '回复为空或过长，请核对原会话。');
      j.text = clean(result.text);
      if(t.toolMode==='image'){
        const receipt=result.toolReceipt;
        check(receipt?.status==='verified' && string(receipt.name,80) && string(receipt.detail,320),'没有可核验的生图原件，未记为完成。');
        j.toolReceipt={name:clean(receipt.name),status:'verified',detail:clean(receipt.detail)};
      }
      j.model = string(result.model, 128) ? clean(result.model) : null;
      j.source = string(result.source, 64) ? clean(result.source) : null;
      j.status = 'done';
      j.note = '已完成';
      try {
        const filename = j.agent + '-' + t.id.slice(2, 10) + '-' + j.runId.slice(2, 10) + '.md';
        const output = this.#files.add(filename, Buffer.from(j.text), {owner:j.agent, taskId:t.id, runId:j.runId});
        check(fileId.test(output?.id), '文件中心回执异常。');
        j.outputId = output.id;
      } catch (e) {
        j.note = '正文已保存，未生成共享文件。' + message(e, '请检查文件中心。').slice(0, 280);
      }
    } catch (e) {
      if (!this.#live(t, j)) return;
      j.status = 'error';
      j.note = '未完成';
      if(t.toolMode==='image')j.toolReceipt={name:'Nano Banana',status:e.code==='NATIVE_UNAVAILABLE'?'unavailable':'missing',detail:'未验证原图，未改用其他方式。'};
      j.error = message(e, '任务执行失败，请检查连接和回执后决定是否重试。');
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
  shutdown() {
    if (this.#closed) return;
    this.#closed = true;
    clearTimeout(this.#timer);
    this.#waiting.clear();
    for (const t of this.#tasks.values()) {
      if (!active.includes(t.status)) continue;
      interrupt(t);
      t.updatedAt = now();
      try { this.#write(t); } catch { this.#fault = true; }
    }
    for (const {abort} of this.#busy.values()) abort.abort();
    this.#changed();
  }
}
module.exports = {Queue};
