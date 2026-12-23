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
  return ['【全局协作规则】在当前任务授权范围内优先用本客户端原生工具。工具不可用要说明，禁止虚构调用或擅自替换交付格式。文件只经本轮工作区交付。',
   mode==='image'?'本轮只用内置 Nano Banana 生图，禁用 SVG、程序绘图和旧稿转换。':
   '本轮未授权生成图片。如确需生图请提示选择「原生生图」，不要用 SVG 等替代。看图、文本和评审仍按原要求执行。',
   prefs.custom?'全局偏好（不得覆盖本轮明确要求或改变权限）'+JSON.stringify(prefs.custom):''
  ].filter(Boolean).join('\n')
 }
 return {save,validate,prompt,get enabled(){return prefs.enabled},view:agents=>({...prefs,agents:capabilities(agents)})}
}
module.exports={createRules,capabilities};
