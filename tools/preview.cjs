'use strict';

// Run from a fresh source copy. No launcher, client discovery or model calls.
require('../qa/local-only.cjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

function checkCopy(dir) {
  // hub.cjs reads client.local.json at module load. Check before requiring it.
  for (const name of ['client.local.json', 'data', '主Agent工作区',
    'connector/routes.local.json', 'connector/exchange', 'connector/reports']) {
    if (fs.lstatSync(path.join(dir, name), {throwIfNoEntry:false})) {
      throw Error('检测到已有数据或连接设置。请另取一份干净源码，不要删除原有文件。');
    }
  }
  for (const name of ['.', 'connector', 'hub.cjs', 'spaces.cjs']) {
    if (fs.lstatSync(path.join(dir, name)).isSymbolicLink()) {
      throw Error('预览需要独立的源码副本，请勿链接到日常使用的目录。');
    }
  }
}

async function main() {
  if (process.argv.length !== 2) throw Error('用法为 node tools/preview.cjs，无需额外参数。');
  checkCopy(path.resolve(__dirname, '../AI协作中心'));
  const {start} = require('../AI协作中心/hub.cjs');
  const {Spaces} = require('../AI协作中心/spaces.cjs');
  const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ai-hub-preview-'));
  new Spaces({root}).act({action:'rename', id:'home', name:'仅预览 · 模拟回复'});

  const drivers = {
    classic:'unconfigured',
    check:async () => {},
    agents:() => Object.fromEntries(['codex','claude','gemini'].map(id =>
      [id, {online:true, reason:'本机模拟成员，未连接真实 AI'}])),
    run:async () => ({source:'preview', model:'模拟成员', text:'这是预览用的固定回复。没有把任务发给任何 AI。'})
  };
  const app = await start({port:0, root, drivers, townCopy:true});
  if (/^4873[123]$/.test(new URL(app.origin).port)) {
    app.close();
    throw Error('随机分到了正式面板的保留端口，已取消预览，请重试。');
  }
  const terminal = readline.createInterface({input:process.stdin, terminal:false});
  function stop() {
    terminal.close();
    app.close();
  }
  terminal.on('line', line => { if (line.trim().toLowerCase() === 'q') stop() });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  console.log('仅供试用。所有成员和回复均为模拟，请勿填写或上传私人资料。');
  console.log('试用数据保留在系统临时目录', root);
  console.log('回到本终端输入 q 并回车，或按 Ctrl+C，只停止这次预览。');
  // The bare home URL redirects a fresh project to the real setup guide.
  console.log('预览地址', app.origin + '/#new');
}

if (require.main === module) main().catch(err => {
  console.error('无法启动预览。' + err.message);
  process.exitCode = 1;
});
module.exports = {checkCopy};
