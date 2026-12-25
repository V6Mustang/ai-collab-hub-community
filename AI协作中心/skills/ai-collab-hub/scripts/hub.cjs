'use strict';
// Resolve only the configured installation and, when opted in, its direct
// versioned siblings. Never search the caller's cwd, archives or checkout tree.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const config = path.join(__dirname, '..', 'hub.local.json');
const required = ['AGENTS.md','index.html','hub.cjs','launcher.cjs','v2.cjs','relay-cli.cjs'];
const versioned = /^(?:\d+_)?AI协作中心[_ -]V\d+\.\d+(?:\.\d+)?$/i;
const read = f => fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'');
function compare(a,b){
  const x=a.split('.').map(Number), y=b.split('.').map(Number);
  return x[0]-y[0] || x[1]-y[1] || (x[2]||0)-(y[2]||0);
}
function inspect(dir){
  const file = n => path.join(dir,n);
  const guide = read(file('AGENTS.md')).match(/^# AI 协作中心 V(\d+\.\d+(?:\.\d+)?)(?=\s|$)/)?.[1];
  if(!guide) throw Error('无法识别安装版本，请核对 '+dir);
  return {dir,version:guide};
}
function locate({root,scanSiblings=false}){
  if(!root || !path.isAbsolute(root) || /^[/\\]{2}/.test(root))
    throw Error('请在 hub.local.json 中指定本机安装目录的绝对路径。');
  const anchor=path.resolve(root), parent=path.dirname(anchor);
  const fold=s=>process.platform==='win32'?s.toLowerCase():s;
  const paths=new Map([[fold(anchor),anchor]]);
  if(scanSiblings===true){
    for(const item of fs.readdirSync(parent,{withFileTypes:true})){
      if(item.isDirectory() && versioned.test(item.name)){
        const dir=path.join(parent,item.name);
        paths.set(fold(dir),dir);
      }
    }
  }
  const candidates=[];
  for(const dir of paths.values()){
    if(!fs.existsSync(dir))continue;
    if(fold(fs.realpathSync.native(dir))!==fold(dir) || fs.lstatSync(dir).isSymbolicLink())
      throw Error('安装目录不能是链接：'+dir);
    if(!fs.existsSync(path.join(dir,'AGENTS.md')) && fold(dir)!==fold(anchor))continue;
    candidates.push(inspect(dir));
  }
  // Stable tie-break: the registered installation comes first.
  candidates.sort((a,b)=>compare(b.version,a.version));
  const latest=candidates[0];
  if(!latest || compare(latest.version,'2.2.4')<0)throw Error('未找到兼容的 V2.2.4 或更高版本。请核对安装位置。');
  const {dir,version}=latest;
  if(fold(dir)!==fold(anchor) && candidates[1] && compare(candidates[1].version,version)===0)
    throw Error('存在多份同版本安装，请在 hub.local.json 中指定要使用的目录。');
  for(const name of required){
    const st=fs.lstatSync(path.join(dir,name),{throwIfNoEntry:false});
    if(!st?.isFile() || st.isSymbolicLink())throw Error('最新安装缺少常规文件 '+name+'，已停止，未切换旧版。');
  }
  const title='<title>AI 协作中心 V'+version+'</title>';
  if(!read(path.join(dir,'index.html')).includes(title))
    throw Error('最新安装的网页和 Agent 指南版本不一致，请先核对。');
  return {dir,version};
}

function invoke(dir,entry,args,capture=false){
  const out=spawnSync(process.execPath,[path.join(dir,entry),...args],{
    windowsHide:true,shell:false,encoding:'utf8',
    stdio:capture?['ignore','pipe','pipe']:'inherit'
  });
  if(out.error)throw out.error;
  if(!capture)return out.status??1;
  if(out.status!==0)throw Error(out.stderr.trim()||'协作中心检查失败。');
  return JSON.parse(out.stdout);
}

async function run(args,settings,call=invoke,request=fetch){
  const hub=locate(settings), [cmd='locate',...rest]=args;
  if(['locate','status','start'].includes(cmd)&&rest.length)throw Error('此命令不接受额外参数。');
  const shortcut=cmd==='agent'?rest:['help','schema','ask','send','result','sessions','chat','auto'].includes(cmd)||
    cmd==='review'&&rest.length>=2||['files','list'].includes(cmd)&&rest.length?args:null;
  if(shortcut){
    if(compare(hub.version,'2.4.0')<0)throw Error('此命令需要 V2.4.0。');
    const entry=path.join(hub.dir,'agent-cli.cjs');
    if(!fs.lstatSync(entry).isFile())throw Error('Agent 入口不是普通文件。');
    // CLI verifies /health + rootHash itself. help/schema also work offline.
    return call(hub.dir,'agent-cli.cjs',shortcut);
  }
  if(cmd==='locate')return hub;
  // The native launcher verifies app and rootHash, even when another copy
  // listens on the same port. Never select a different server after failure.
  const check=call(hub.dir,'launcher.cjs',[cmd==='start'?'Start':'Status'],true);
  const info={...hub,online:check.online,url:check.url};
  if(check.online!==true){
    if(cmd==='status' && check.online===false)return info;
    throw Error('选定的协作中心未启动。需要时使用 start，再核对状态。');
  }
  if(!/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(check.url))throw Error('协作中心地址异常。');
  const page=await request(check.url,{redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!page.ok || !(await page.text()).includes('<title>AI 协作中心 V'+hub.version+'</title>'))
    throw Error('在线面板与本机安装版本不一致，已停止。');
  if(cmd==='status'||cmd==='start'){
    const state=call(hub.dir,'v2.cjs',['status'],true);
    if(state.online!==true)throw Error('未确认服务在线。');
    return {...state,...info};
  }
  if(cmd==='relay')return call(hub.dir,'relay-cli.cjs',rest);
  return call(hub.dir,'v2.cjs',args);
}
module.exports={locate,run};
if(require.main===module){
  (async()=>{
    if(!fs.existsSync(config))throw Error('缺少 hub.local.json，请按仓库 README 绑定实际运行目录。');
    const result=await run(process.argv.slice(2),JSON.parse(read(config)));
    if(typeof result==='number')process.exitCode=result;
    else console.log(JSON.stringify(result));
  })().catch(e=>{console.error(e.message);process.exitCode=1});
}
