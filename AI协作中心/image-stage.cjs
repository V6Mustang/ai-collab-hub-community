'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const suffix = new Map([['image/png','.png'],['image/jpeg','.jpg'],['image/webp','.webp']]);

function check(ok) {
  if (!ok) throw Error('图片附件校验失败。');
}
function local(dir) {
  return path.isAbsolute(dir) && !/^[/\\]{2}/.test(dir) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(dir));
}
function directory(dir) {
  const st = fs.lstatSync(dir,{bigint:true});
  check(st.isDirectory() && !st.isSymbolicLink() &&
    path.relative(dir,fs.realpathSync.native(dir)) === '');
  return st;
}
function same(a,b) {
  return a && b && a.dev === b.dev && a.ino === b.ino && a.birthtimeNs === b.birthtimeNs;
}

// One private directory per delivery. Track identity independently of mutable
// output rows so a caller cannot redirect cleanup by editing an imagePath.
function stageImages(filesStore,rows) {
  let dir, created;
  const copies = new Map();
  function cleanup() {
    if (!created) return;
    for (const [file,original] of copies) {
      try {
        if (!same(created,directory(dir))) return;
        const st = fs.lstatSync(file,{bigint:true,throwIfNoEntry:false});
        if (st && st.isFile() && !st.isSymbolicLink() && same(original,st)) fs.unlinkSync(file);
        copies.delete(file);
      } catch { /* Busy files can be retried without touching any other entries. */ }
    }
    try {
      if (same(created,directory(dir))) {
        fs.rmdirSync(dir); // Never remove unknown entries.
        created = null;
      }
    } catch { /* Leave nonempty or replaced directories alone. */ }
  }
  try {
    const files = rows.map(row => {
      if (row.kind !== 'image') return row;
      const m = filesStore.get(row.id);
      const ext = suffix.get(m.mime);
      check(ext && m.kind === 'image' && m.id === row.id && m.name === row.name);
      // Files.read verifies storage, content type, dimensions and checksum.
      const bytes = filesStore.read(row.id);
      check(Buffer.isBuffer(bytes) && bytes.length === m.size &&
        createHash('sha256').update(bytes).digest('hex') === m.sha256);
      if (!dir) {
        const tmp = os.tmpdir();
        check(local(tmp));
        const parent = fs.realpathSync.native(tmp);
        check(local(parent));
        dir = fs.mkdtempSync(path.join(parent,'ai-v2-images-'));
        created = directory(dir);
      }
      check(same(created,directory(dir)));
      const n = copies.size + 1;
      const imagePath = path.join(dir,'image-'+n+ext);
      const fd = fs.openSync(imagePath,'wx',0o600);
      try {
        const original = fs.fstatSync(fd,{bigint:true});
        copies.set(imagePath,original);
        check(original.isFile() && original.nlink === 1n);
        fs.writeFileSync(fd,bytes);
      } finally { fs.closeSync(fd) }
      check(same(created,directory(dir)));
      const copy = fs.lstatSync(imagePath,{bigint:true});
      check(copy.isFile() && copy.nlink === 1n && copy.size === BigInt(m.size) &&
        same(copies.get(imagePath),copy));
      return {...row,imagePath,sha256:m.sha256,truncated:false,
        text:'图片附件 '+n+' · '+m.width+'×'+m.height};
    });
    return {files,cleanup};
  } catch {
    cleanup();
    throw Object.assign(Error('无法准备图片附件，请检查共享文件及本机临时目录。'),{public:true});
  }
}

module.exports = {stageImages};
