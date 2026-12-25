'use strict';
const {ui}=require('./cli-en.cjs');

// A preflight for terminal-capable assistants. Use only the CLIs beside this file.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const url = 'http://127.0.0.1:48733/';
const members = ['codex', 'claude', 'gemini'];
const fail = (code, message) => ({ok:false, sent:false, code, message});

function inspectInstallation() {
  const file = name => path.join(__dirname, name);
  for (const name of ['AGENTS.md','index.html','launcher.cjs','hub.cjs','v2.cjs']) {
    if (!fs.lstatSync(file(name)).isFile()) throw Error('incomplete');
  }
  const guide = fs.readFileSync(file('AGENTS.md'), 'utf8').replace(/^\uFEFF/, '');
  const version = guide.match(/^# AI 协作中心 V(\d{1,3}\.\d{1,3}(?:\.\d{1,3})?)(?=\s|$)/)?.[1];
  const html = fs.readFileSync(file('index.html'), 'utf8');
  if (!version || !html.includes('<title>AI 协作中心 V'+version+'</title>')) throw Error('version');
  return version;
}

function invoke(script, action) {
  const result = spawnSync(process.execPath, [path.join(__dirname, script), action], {
    cwd:__dirname, windowsHide:true, shell:false, timeout:action==='Start'?40000:20000,
    stdio:['ignore','pipe','pipe'], encoding:'utf8', maxBuffer:65536,
    env:{...process.env, AI_HUB_PROJECT:'home'}
  });
  // Do not forward child exceptions, stderr, model labels or unrecognised fields.
  if (result.error || result.status !== 0) throw Error('cli');
  return JSON.parse(result.stdout);
}

function run(args, {platform=process.platform, node=process.versions.node,
                    inspect=inspectInstallation, call=invoke}={}) {
  if (args.length !== 1 || !['--check','--start'].includes(args[0])) {
    return fail('usage',ui('请运行 node connect.cjs --check 或 node connect.cjs --start。','Run node connect.cjs --check or node connect.cjs --start.'));
  }
  if (platform !== 'win32' || !(Number(node.split('.')[0]) >= 24)) {
    return fail('runtime',ui('请在 Windows 本机终端中使用 Node.js 24 或更高版本。','Use a local Windows terminal with Node.js 24 or newer.'));
  }
  let version;
  try { version = inspect() }
  catch { return fail('installation',ui('安装文件缺失或版本不一致。请完整解压同一版本后重试。','Missing files or mismatched versions. Extract one complete release and try again.')) }

  // The launcher verifies the service identity and directory hash, even on Start.
  const launch = action => {
    const info = call('launcher.cjs', action);
    if (info?.url !== url || typeof info.online !== 'boolean') throw Error('identity');
    return info.online;
  };
  let online;
  try { online = launch('Status') }
  catch { return fail('status',ui('无法核实本机服务。请检查 48733 端口和安装目录，未尝试启动或关闭其他服务。','Cannot verify the local service. Check port 48733 and the installation directory. No service was started or stopped.')) }
  const base = {ok:true, version, sent:false, url};
  if (!online && args[0] === '--check') {
    return {...base, online:false, active:null, agents:null,
      message:ui('安装检查通过，后台未启动。需要使用时可运行 node connect.cjs --start。','Installation verified. Backend offline. Run node connect.cjs --start when needed.')};
  }
  if (!online) {
    try { online = launch('Start') } catch { online = false }
    if (!online) return fail('start',ui('未能确认启动结果。请检查目录写入权限与端口，再运行 --check 核对。','Startup unconfirmed. Check write access and the port, then run --check again.'));
  }
  try {
    const state = call('v2.cjs', 'connection');
    if (state?.online !== true || typeof state.active !== 'boolean') throw Error('state');
    const agents = {};
    for (const name of members) {
      const a = state.agents?.[name];
      if (typeof a?.online !== 'boolean') throw Error('member');
      agents[name] = {online:a.online, vision:a.vision===true, relay:a.relay===true, nativeImage:a.nativeImage===true};
    }
    const attention=require('./attention.cjs').createAttention().list({},Array.isArray(state.attention)?state.attention:[]);
    return {...base, online:true, active:state.active, agents,...(attention.length?{attention}:{}),
      message:ui('后台在线。成员状态仅反映连接和功能，未验证登录或任务收发。','Backend online. Member status describes connectivity and capabilities only. Sign-in and delivery remain unverified.')};
  } catch {
    return fail('members',ui('无法核实成员状态。请检查后台和安装目录，稍后再运行 --check。','Cannot verify members. Check the backend and installation directory, then run --check again.'));
  }
}

module.exports = {run};
if (require.main === module) {
  const result = run(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result)+'\n');
  process.exitCode = result.ok ? 0 : 1;
}
