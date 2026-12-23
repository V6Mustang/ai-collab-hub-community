'use strict';
// Optional local installation. Never execute a script from the supplied skill.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const name = 'ai-collab-hub';
const sources = ['agents/openai.yaml', 'scripts/hub.cjs', 'SKILL.md'];
const win = process.platform === 'win32';
const fold = s => win ? s.toLowerCase() : s;
const stat = p => fs.lstatSync(p, {throwIfNoEntry:false});
class SetupError extends Error {}

function localHome(raw) {
  const home = raw || path.join(os.homedir(), '.codex');
  const parts = home.slice(path.parse(home).root.length).split(/[\\/]/).filter(Boolean);
  if (!path.isAbsolute(home) || /^[/\\]{2}/.test(home) || !parts.length ||
      (win && !/^[a-z]:[\\/]/i.test(home)) ||
      parts.some(s => s === '..' || s === '.' || /[\x00-\x1f]/.test(s) ||
        (win && (/[. ]$|[<>:"|?*]/.test(s) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)))))
    throw new SetupError('请把 CODEX_HOME 设为本机的绝对目录，或取消设置以使用默认目录。');
  return path.resolve(home);
}
function directory(dir, s=stat(dir)) {
  if (!s?.isDirectory() || s.isSymbolicLink() ||
      fold(fs.realpathSync.native(dir)) !== fold(dir))
    throw new SetupError('安装路径缺失、包含链接或不是普通目录，请核对安装位置。');
}
function readSource(base, rel) {
  const file = path.join(base, rel);
  directory(path.dirname(file));
  const s = stat(file);
  if (!s?.isFile() || s.isSymbolicLink() || s.nlink !== 1 || !s.size || s.size > 1024*1024)
    throw new SetupError('技能源文件缺失或异常，不接受链接。请重新解压完整发行包。');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(fd);
    if (opened.dev !== s.dev || opened.ino !== s.ino || opened.nlink !== 1 || opened.size !== s.size)
      throw new SetupError('技能源文件已变动，请重新检查。');
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}
function run(args, root=__dirname, home=process.env.CODEX_HOME) {
  if (args.length !== 1 || !['--check','--install'].includes(args[0]))
    throw new SetupError('只读预检请运行 node install-skill.cjs --check，确认安装请运行 node install-skill.cjs --install。');
  const parent = path.join(localHome(home), 'skills');
  const dest = path.join(parent,name);
  const missing = [];
  for (let d=parent; ; d=path.dirname(d)) {
    const s = stat(d);
    if (s) { directory(d,s); break; }
    if (d === path.dirname(d)) throw new SetupError('找不到技能安装盘。');
    missing.unshift(d);
  }
  const old = stat(dest);
  if (old) {
    directory(dest,old);
    return {status:'exists',message:'已有同名技能，原文件和绑定全部保留。请核对原来的 hub.local.json。'};
  }
  const source = path.join(root,'skills',name);
  directory(source);
  const files = sources.map(rel=>[rel,readSource(source,rel)]);
  if (args[0] === '--check')
    return {status:'ready',message:'技能源文件齐全，未写入。确认安装后将创建当前用户的 skills/ai-collab-hub 并绑定此目录。'};
  // Reserve the final directory exclusively. Write the discovery file last.
  for (const dir of [...missing,dest,path.join(dest,'agents'),path.join(dest,'scripts')]) {
    directory(path.dirname(dir));
    fs.mkdirSync(dir,{mode:0o700});
  }
  const binding = JSON.stringify({root,scanSiblings:false},null,2)+'\n';
  for (const [rel,data] of [['hub.local.json',binding],...files]) {
    const file=path.join(dest,rel);
    directory(path.dirname(file));
    fs.writeFileSync(file,data,{flag:'wx',mode:0o600});
  }
  return {status:'installed',message:'已安装本机技能。请在 Codex 新聊天中输入“用协作中心检查版本和连接，先别派发”。'};
}
module.exports={run};
if (require.main===module) {
  try { console.log(JSON.stringify(run(process.argv.slice(2)))); }
  catch (e) {
    const message=e instanceof SetupError?e.message:'安装未完成。请检查当前用户的写入权限和目标目录，已有文件不会被替换。';
    console.error(JSON.stringify({status:'error',message}));
    process.exitCode=1;
  }
}
