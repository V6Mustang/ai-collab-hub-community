'use strict';
// A policy is a preference, never an arbitrary tool name, path or permission.
const fs=require('node:fs'),p=require('node:path'),{randomUUID}=require('node:crypto');
function check(value,message){
 if(!value)throw Object.assign(Error(message),{public:true})
}
function normalize(data){
 check(data&&typeof data==='object'&&!Array.isArray(data)&&
  Object.keys(data).every(k=>k==='enabled'||k==='custom')&&typeof data.enabled==='boolean'&&
  typeof data.custom==='string'&&data.custom.isWellFormed()&&data.custom.length<=500&&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(data.custom),
  '请提供开关和最多 500 字的全局规则。');
 return {enabled:data.enabled,custom:data.custom.trim()}
}
function nativeReady(agents){
 const g=agents?.gemini;
 return !!(g?.online && g.vision && g.relay && g.nativeImage===true)
}
function capabilities(agents){
 return Object.fromEntries(['codex','claude','gemini'].map(id=>{
  const a=agents?.[id],connected=!!a?.online,ok=id==='gemini'&&nativeReady(agents);
  const tool=id==='gemini'?'Nano Banana':id==='codex'?'ImageGen':'未配置';
  const reason=!connected?(a?.reason||'连接离线'):ok?'已接通生图通道。具体工具和额度以本轮返回为准。':
   id==='codex'?'临时只读会话仅支持看图和文本交付，未接入 ImageGen。':
   id==='claude'?'本连接支持评审，未接入生图。':'生图连接未就绪，请重启已升级的专用连接。';
  return [id,{harness:id==='codex'?'Codex CLI':'Antigravity',nativeImage:ok,tool,reason}]
 }))
}
function createRules(root){
 const file=p.join(root,'harness-rules.json');
 const st=fs.lstatSync(file,{throwIfNoEntry:false});
 let prefs={enabled:true,custom:''};
 if(st){
  check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=4096,'全局规则文件异常。');
  prefs=normalize(JSON.parse(fs.readFileSync(file,'utf8')))
 }
 function save(data){
  const next=normalize(data),tmp=file+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true});
  fs.renameSync(tmp,file);prefs=next
 }
 function validate(mode,team,agents){
  check(mode===undefined||mode==='standard'||mode==='image','不支持此工具模式。');
  if(mode!=='image')return;
  check(prefs.enabled,'全局工具规则已关闭，未派发生图。');
  check(Array.isArray(team)&&team.length===1&&team[0]==='gemini','请只选择已支持原生生图的 Gemini。');
  check(nativeReady(agents),'Gemini 的原生生图连接未就绪，未改发文字任务。')
 }
 function prompt(mode){
  if(!prefs.enabled)return '';
  // Standard requests inherit the client's ordinary choices. Image selection
  // remains an explicit, separately validated operation.
  return [mode==='image'&&'只用 Nano Banana 生图。不可用时请明说，勿用 SVG、程序绘图或旧稿转换替代。',
   prefs.custom&&'偏好（不得越权或覆盖本轮要求）'+JSON.stringify(prefs.custom)
  ].filter(Boolean).join('\n')
 }
 return {save,validate,prompt,get enabled(){return prefs.enabled},view:agents=>({...prefs,agents:capabilities(agents)})}
}
module.exports={createRules,capabilities};
