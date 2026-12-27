'use strict';

// Only generated IDs appear on disk. Display names, model responses, markup and
// archives are data, never paths or instructions. One local hub owns the store.
const fs = require('node:fs');
const path = require('node:path');
const { renameLocal } = require('./local-rename.cjs');
const { createHash, randomBytes } = require('node:crypto');
const PngUpload = require('./png-upload.js');
const MAX_FILE = 20 * 1024 * 1024, MAX_TOTAL = 512 * 1024 * 1024;
const MAX_TEXT = 96000;
const ID = /^f-[a-f0-9]{16}$/;
const TYPES = new Map([
  ...'txt md json csv html htm css js svg gltf'.split(' ').map(ext => [ext, ['text', 'text/plain; charset=utf-8']]),
  ['png', ['image', 'image/png']], ['jpg', ['image', 'image/jpeg']],
  ['jpeg', ['image', 'image/jpeg']], ['webp', ['image', 'image/webp']],
  ['glb', ['model', 'model/gltf-binary']], ['pdf', ['document', 'application/pdf']],
  ['zip', ['archive', 'application/zip']]
]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const ext = name => path.extname(name).slice(1).toLowerCase();
const decode = bytes => new TextDecoder('utf-8', {fatal:true}).decode(bytes);
const samePath = (a, b) => path.relative(a, b) === '';

class FileError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.public = true;
    this.status = this.statusCode = status;
  }
}
function check(condition, message = '文件类型与内容不符，或文件已损坏。', status) {
  if (!condition) throw new FileError(message, status);
}
function guard(fn) {
  try { return fn() }
  catch (err) {
    if (err instanceof FileError) throw err;
    throw new FileError('共享文件读写失败，请检查目录权限和磁盘空间。', 500);
  }
}
const unsafe = '共享文件路径异常，拒绝访问。';
const missing = '文件不存在或已移除。';
function validDir(dir) {
  const stat = fs.lstatSync(dir);
  check(stat.isDirectory() && !stat.isSymbolicLink() && samePath(dir, fs.realpathSync.native(dir)), unsafe);
  return stat;
}
function regular(file, max, expected) {
  const st = fs.lstatSync(file, {throwIfNoEntry:false});
  check(st, missing, 404);
  check(st.isFile() && st.nlink === 1 && !st.isSymbolicLink() &&
    samePath(file, fs.realpathSync.native(file)), unsafe);
  check(st.size <= max && (expected === undefined || st.size === expected), '共享文件大小与登记信息不符。');
  return st;
}
function readPlain(file, max, expected) {
  const before = regular(file, max, expected);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    check(st.isFile() && st.nlink === 1 && before.ino === st.ino &&
      before.dev === st.dev && before.size === st.size, unsafe);
    const data = Buffer.alloc(st.size);
    for (let n = 0; n < data.length;) {
      const count = fs.readSync(fd, data, n, data.length - n, n);
      check(count > 0, '文件内容在读取期间发生变化。');
      n += count;
    }
    return data;
  } finally { fs.closeSync(fd) }
}
function displayName(name) {
  const bad = '文件名无效，请仅使用不含路径的普通文件名。';
  check(typeof name === 'string' && name.isWellFormed() && name.length <= 200, bad);
  name = name.normalize('NFC');
  const simple = name.normalize('NFKC');
  check(simple && simple === simple.trim() && !/^[.]|[.]$|[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>:"/\\|?*]/u.test(simple)
    && !/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9]|lpt[0-9])\s*(?:\.|$)/i.test(simple)
    && Buffer.byteLength(name) <= 240, bad);
  check(TYPES.has(ext(name)), '不支持该文件格式。请选用文本、PNG、JPEG、WebP、GLB、PDF 或 ZIP。');
  return name;
}
function identifier(s) {
  return typeof s === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,127}$/u.test(s);
}
function dimensions(w, h) {
  check(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 64000000,
    '图片尺寸无效或过大，请将长边控制在 16384 像素内，总像素不超过 6400 万。');
  return {width:w, height:h};
}

// Identify formats and bound declared dimensions without decoding, executing,
// unpacking, following references, or rendering any uploaded content.
function pngInfo(bytes) {
  try { return PngUpload.inspect(bytes) }
  catch (e) { throw new FileError(e.message) }
}
function png(b) {
  const info = pngInfo(b);
  check(!info.trailingBytes, 'PNG 结束块 IEND 后还有 '+info.trailingBytes+' 字节。请在普通材料上传时确认仅上传去尾副本。');
  return dimensions(info.width, info.height);
}
// Only local upload clients can opt into this. Never silently rewrite stored
// data, model outputs, workspaces, downloads, or untrusted API request bodies.
function preparePngUpload(bytes) {
  check(Buffer.isBuffer(bytes) && bytes.length>0, '请选择非空的 PNG 文件。');
  check(bytes.length<=MAX_FILE, '单个文件不能超过 20 MiB。', 413);
  const info = pngInfo(bytes);
  const clean = Buffer.alloc(info.size);
  bytes.copy(clean,0,0,info.size);
  return {bytes:clean,info};
}
function jpeg(b) {
  check(b.length >= 12 && b.readUInt16BE(0) === 0xffd8 && b.readUInt16BE(b.length-2) === 0xffd9);
  let size;
  for (let i = 2; i + 4 <= b.length;) {
    check(b[i] === 255);
    while (b[i] === 255) i++;
    const marker = b[i++];
    check(i + 2 <= b.length);
    const len = b.readUInt16BE(i);
    check(len >= 2 && i + len <= b.length);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
      check(len >= 8);
      size = dimensions(b.readUInt16BE(i + 5), b.readUInt16BE(i + 3));
    }
    if (marker === 0xda) { check(size && i + len < b.length-2); return size }
    i += len;
  }
  check(false);
}
function webp(b) {
  check(b.length >= 25 && b.toString('latin1',0,4)==='RIFF' && b.readUInt32LE(4)===b.length-8 &&
    b.toString('latin1',8,12)==='WEBP');
  let size, pixels = false, i = 12;
  while (i + 8 <= b.length) {
    const chunk = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4), d = i + 8;
    check(d + n <= b.length);
    if (chunk === 'VP8X') {
      check(n === 10 && i === 12);
      size = dimensions(1 + b.readUIntLE(d + 4, 3), 1 + b.readUIntLE(d + 7, 3));
    } else if (chunk === 'VP8L') {
      check(n >= 5 && b[d] === 47);
      const v = b.readUInt32LE(d+1);
      const actual = dimensions((v & 16383)+1, ((v >>> 14) & 16383)+1);
      size ||= actual; pixels = true;
    } else if (chunk === 'VP8 ') {
      check(n >= 10 && b.readUIntLE(d+3,3) === 0x2a019d);
      const actual = dimensions(b.readUInt16LE(d+6) & 16383, b.readUInt16LE(d+8) & 16383);
      size ||= actual; pixels = true;
    } else if (chunk === 'ANMF' && n >= 24) {
      dimensions(1 + b.readUIntLE(d+6,3), 1 + b.readUIntLE(d+9,3)); pixels = true;
    }
    i = d + n + (n & 1);
  }
  check(size && pixels && i === b.length);
  return size;
}
function json(s) {
  try { return JSON.parse(s) }
  catch { throw new FileError('文件中的 JSON 格式无效。') }
}
function inspect(name, b) {
  const type = ext(name), [kind, mime] = TYPES.get(type);
  let size;
  try {
    if (kind === 'text') {
      let s;
      try { s = decode(b) } catch { throw new FileError('文本文件必须使用 UTF-8 编码。') }
      check(!/[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/.test(s), '文本中包含二进制数据或控制字符。');
      if (type === 'json') json(s);
      if (type === 'gltf') check(json(s)?.asset?.version === '2.0');
    } else if (type === 'png') size = png(b);
    else if (type === 'jpg' || type === 'jpeg') size = jpeg(b);
    else if (type === 'webp') size = webp(b);
    else if (type === 'glb') {
      check(b.length >= 24 && b.toString('latin1',0,4) === 'glTF' && b.readUInt32LE(4) === 2 &&
        b.readUInt32LE(8) === b.length && b.toString('latin1',16,20) === 'JSON');
      let i = 12;
      while (i + 8 <= b.length) {
        const n = b.readUInt32LE(i), end = i + 8 + n;
        check(n % 4 === 0 && end <= b.length);
        if (i === 12) check(json(decode(b.subarray(i+8,end)))?.asset?.version === '2.0');
        i = end;
      }
      check(i === b.length);
    } else if (type === 'pdf') {
      check(/^%PDF-\d\.\d\s/.test(b.toString('latin1',0,12)) && b.subarray(-1024).includes('%%EOF'));
    } else if (type === 'zip') {
      check(b.length >= 22 && [0x04034b50,0x06054b50].includes(b.readUInt32LE(0)));
      const i = b.lastIndexOf('PK\x05\x06');
      check(i >= 0 && i + 22 <= b.length && i + 22 + b.readUInt16LE(i+20) === b.length);
    }
  } catch (e) {
    if (e instanceof FileError) throw e;
    check(false);
  }
  return {kind,mime,...size};
}

// A short-lived Windows sharing lock can prevent the last directory rename
// even after both files have been written. Retry only that local operation.
// Never re-create a task, rewrite a file, or replace another destination.
function publishShared(folder, id, data, record) {
  const tmp = path.join(folder,'.pending-'+id), dest = path.join(folder,id);
  const empty = () => check(!fs.lstatSync(dest,{throwIfNoEntry:false}), '文件编号冲突，请重试。');
  const parent = validDir(folder);
  empty();
  fs.mkdirSync(tmp,{mode:0o700});
  const staged = validDir(tmp);
  function unchanged(after, before) {
    check(before.dev === after.dev && before.ino === after.ino && before.birthtimeMs === after.birthtimeMs, unsafe);
  }
  const parts = [
    {file:path.join(tmp,'data.bin'),bytes:data},
    {file:path.join(tmp,'meta.json'),bytes:record}
  ];
  function verify({file,bytes,own,complete}) {
    unchanged(regular(file,bytes.length),own);
    const actual = readPlain(file,bytes.length,complete ? bytes.length : undefined);
    check(actual.equals(bytes.subarray(0,actual.length)), '暂存文件已变化，未生成共享副本。');
  }
  try {
    for (const part of parts) {
      const fd = fs.openSync(part.file,'wx',0o600);
      try {
        // Remember ownership before a short write can leave a partial file.
        part.own = fs.fstatSync(fd);
        fs.writeFileSync(fd,part.bytes);
        part.complete = true;
      } finally { fs.closeSync(fd) }
    }
    empty();
    renameLocal(tmp,dest,()=>{
      unchanged(validDir(folder),parent);
      unchanged(validDir(tmp),staged);
      check(fs.readdirSync(tmp).length === parts.length, unsafe);
      for (const part of parts) verify(part);
      empty();
    });
  } catch (err) {
    // Only clean up files created by this call that are still our own.
    // Keep an unexpected entry in place for inspection.
    for (const part of parts) {
      if (!part.own) continue;
      try {
        unchanged(validDir(folder),parent);
        unchanged(validDir(tmp),staged);
        verify(part);
        fs.unlinkSync(part.file);
      } catch {}
    }
    try { unchanged(validDir(folder),parent); unchanged(validDir(tmp),staged); fs.rmdirSync(tmp) } catch {}
    throw err;
  }
}

class Files {
  constructor(root) {
    guard(() => {
      check(typeof root === 'string' && path.isAbsolute(root), unsafe);
      validDir(root);
      this.folder = path.join(root,'shared-files');
      if (!fs.lstatSync(this.folder,{throwIfNoEntry:false})) fs.mkdirSync(this.folder,{mode:0o700});
      validDir(this.folder);
    });
  }
  #folder(id) {
    check(typeof id === 'string' && ID.test(id), '文件编号无效。');
    validDir(this.folder);
    const folder = path.join(this.folder,id);
    check(fs.lstatSync(folder,{throwIfNoEntry:false}),missing,404);
    validDir(folder);
    return folder;
  }
  #info(id, includeRemoved = false) {
    const folder = this.#folder(id);
    const deleted = path.join(folder,'removed');
    const removed = !!fs.lstatSync(deleted,{throwIfNoEntry:false});
    if (removed) {
      regular(deleted,0,0);
      check(includeRemoved,missing,404);
    }
    const m = json(decode(readPlain(path.join(folder,'meta.json'),8192)));
    check(m && m.id === id && displayName(m.name) === m.name &&
      Number.isSafeInteger(m.seq) && m.seq > 0 && Number.isSafeInteger(m.size) && m.size > 0 &&
      m.size <= MAX_FILE && typeof m.sha256 === 'string' && /^[a-f0-9]{64}$/.test(m.sha256) &&
      typeof m.createdAt === 'string' && new Date(m.createdAt).toISOString() === m.createdAt &&
      identifier(m.owner) && [m.taskId,m.runId].every(v => v===null || identifier(v)), '文件登记信息无效。');
    const {seq,name,size,owner,taskId,runId,createdAt,sha256} = m;
    const [kind,mime] = TYPES.get(ext(name));
    const dims = kind==='image' ? dimensions(m.width,m.height) : {};
    regular(path.join(folder,'data.bin'),MAX_FILE,size);
    return {seq,removed,meta:{id,name,size,kind,mime,owner,taskId,runId,createdAt,sha256,...dims}};
  }
  #all() {
    validDir(this.folder);
    return fs.readdirSync(this.folder).filter(n=>ID.test(n)).map(id=>this.#info(id,true));
  }
  list() {
    return guard(() => this.#all().filter(row=>!row.removed).sort((a,b)=>b.seq-a.seq).map(row=>row.meta));
  }
  get(id) { return guard(() => this.#info(id).meta) }
  add(name, buffer, options = {}) {
    return guard(() => {
      name = displayName(name);
      check(Buffer.isBuffer(buffer) && buffer.length, '请上传非空文件。');
      check(buffer.length <= MAX_FILE, '单个文件不能超过 20 MiB。',413);
      check(options && typeof options === 'object', '文件来源无效。');
      const {owner='user',taskId=null,runId=null} = options;
      check(identifier(owner) && [taskId,runId].every(v=>v===null || identifier(v)), '文件来源或任务编号无效。');
      let seq = 1, total = buffer.length;
      for (const row of this.#all()) {
        seq = Math.max(seq,row.seq+1);
        total += row.meta.size;
      }
      check(total <= MAX_TOTAL, '共享文件占用已达 512 MiB 上限，包含已移除但仍保留的文件。',413);
      const format = inspect(name,buffer);
      const id = 'f-'+randomBytes(8).toString('hex');
      const meta = {id,name,size:buffer.length,...format,owner,taskId,runId,
        createdAt:new Date().toISOString(),sha256:sha(buffer)};
      publishShared(this.folder,id,buffer,Buffer.from(JSON.stringify({...meta,seq})+'\n'));
      return meta;
    });
  }
  read(id) {
    return guard(() => {
      const m = this.get(id);
      const data = readPlain(path.join(this.#folder(id),'data.bin'),MAX_FILE,m.size);
      check(sha(data) === m.sha256, '共享文件校验失败，已停止读取。');
      inspect(m.name,data);
      return data;
    });
  }
  remove(id) {
    return guard(() => {
      const m = this.get(id);
      fs.writeFileSync(path.join(this.#folder(id),'removed'),'',{flag:'wx',mode:0o600});
      return m;
    });
  }
  // The preview path below is deliberately bounded. Strict dispatch never
  // reuses a preview, even for a single file. Preserve the full decoded text.
  describeFull(ids) {
    return guard(() => {
      check(Array.isArray(ids) && ids.length<=6 && new Set(ids).size===ids.length,'全文校验最多接收 6 份不重复的材料。');
      let left=260000;
      return ids.map(id=>{
        const m=this.get(id);
        check(m.kind==='text','全文校验仅支持 UTF-8 文本。请提供文字版，未派发。');
        check(m.size<=left*3+3,'全文材料合计超过 260,000 个 UTF-16 码元。请拆分后提交。');
        const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(this.read(id));
        check(text.trim().length>0,'全文材料为空白，未派发。');
        left-=text.length;
        check(left>=0,'全文材料合计超过 260,000 个 UTF-16 码元。请拆分后提交。');
        return {id,name:m.name,kind:'text',text,truncated:false};
      });
    });
  }
  describe(ids) {
    return guard(() => {
      check(Array.isArray(ids) && ids.length <= 128, '一次最多选择 128 个共享文件。');
      const rows = [...new Set(ids)].map(id => {
        const m = this.get(id);
        const b = this.read(id);
        const image = m.kind === 'image' ? '，'+m.width+' × '+m.height : '';
        const text = m.kind === 'text' ? decode(b).slice(0,MAX_TEXT+1)
          : '仅文件信息，'+ext(m.name).toUpperCase()+'，'+m.size+' 字节'+image+'。';
        return {id,name:m.name,kind:m.kind,text,truncated:false};
      });
      // Give short sources their full text before dividing the remainder among
      // longer ones. Keep the caller's original order and never split a surrogate.
      let left = MAX_TEXT, remaining = rows.length;
      for (const row of [...rows].sort((a,b)=>a.text.length-b.text.length)) {
        const limit = Math.floor(left/remaining--);
        if (row.text.length > limit) {
          row.truncated = true;
          row.text = row.text.slice(0,limit).replace(/[\ud800-\udbff]$/,'');
        }
        left -= row.text.length;
      }
      return rows;
    });
  }
}
module.exports = Files;
Object.assign(module.exports,{inspect,displayName,preparePngUpload,Files,MAX_FILE,MAX_TOTAL,MAX_TEXT});
