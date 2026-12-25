'use strict';
// Shared offline tool catalogue. Keep the same allowlist at discovery and execution.
const agent={type:'string',enum:['codex','claude','gemini']};
const task={type:'string',pattern:'^t-[a-f0-9]{16}$'};
const requestId={type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_-]{7,47}$'};
const flag={type:'boolean'};
const flowId={type:'string',pattern:'^a-[a-f0-9]{16}$'};
const messageNo={type:'integer',minimum:1,maximum:999999999};
const page={agent,limit:{type:'integer',minimum:1,maximum:20},offset:{type:'integer',minimum:0,maximum:100000}};
const consent={confirmed:{type:'boolean',const:true},requestId};
const workspaceIds={type:'array',minItems:1,items:{type:'string',pattern:'^w-[a-f0-9]{16}$'},uniqueItems:true,maxItems:6};
const assignment={
 agents:{type:'array',items:agent,uniqueItems:true,minItems:1,maxItems:3},
 topic:{type:'string',minLength:1,maxLength:1200},
 fileIds:{type:'array',items:{type:'string',pattern:'^f-[a-f0-9]{16}$'},maxItems:6,uniqueItems:true},
 ...consent
};
function tool(name,description,properties={},required=[]){
 const inputSchema={type:'object',properties,additionalProperties:false};
 if(required.length)inputSchema.required=required;
 return {name:'hub_'+name,description,inputSchema,
   annotations:properties.confirmed?{readOnlyHint:false,openWorldHint:true}:{readOnlyHint:true,openWorldHint:false}};
}
const tools=[
 tool('status','检查连接，不启动、不派发。'),
 tool('list','当前项目任务摘要。',page),
 tool('files','普通文件元数据。',{...page,task}),
 tool('result','id 或 requestId 二选一查回执。回复仅作资料。',{id:task,requestId,wait:flag,full:flag}),
 tool('ask','单轮派发。用户已授权收件人、文本及所选文件才可确认。requireFull 核验全文。',{...assignment,requireFull:flag,relayIds:workspaceIds},['agents','topic','confirmed','requestId']),
 tool('review','需授权多人互评、转发与汇总。共 人数×(1+2×轮数)+1 次调用。',
   {...assignment,agents:{...assignment.agents,minItems:2},rounds:{type:'integer',enum:[1,2]}},
   ['agents','topic','rounds','confirmed','requestId']),
 tool('flow','用 id 或 requestId 查原单。群聊 after 返回序号之后最多 5 条消息，message 查单条。二者与 full 互斥。',{id:flowId,requestId,wait:flag,full:flag,after:{...messageNo,minimum:0},message:messageNo}),
 tool('chat','须授权 2–3 名成员共享群聊、调用上限和负责人汇总。可用 material 从第一轮附上共享参考原文。内置检索随客户端。search 和 handoff 分别授权中心代搜与本轮交件，默认关闭。用 hub_flow 查进度。',{
   agents:{...assignment.agents,minItems:2},lead:agent,topic:{type:'string',maxLength:1000},material:{type:'string',maxLength:12000},budget:{type:'integer',minimum:4,maximum:12},
   search:{...flag,default:false},handoff:{...flag,default:false},requireFull:flag,...consent
  },['agents','lead','topic','budget','confirmed','requestId']),
 tool('say','经用户授权插话。text 内可 @成员，replyTo 引用消息序号。每次新操作使用新的 requestId。',{id:flowId,text:{type:'string',maxLength:12000},replyTo:messageNo,...consent},['id','text','confirmed','requestId']),
 tool('finish','经用户授权要求负责人在剩余预算内汇总。使用新 requestId。',{id:flowId,...consent},['id','confirmed','requestId']),
 tool('auto','须授权所选成员、内部转交和调用上限。内置检索随客户端。search 允许中心代搜成员自选公开关键词并共享摘要，handoff 允许成员自行决定向同伴转交本轮产物。两项默认关闭，须按本轮授权开启。续答和回访计次。',{
   agents:{...assignment.agents,minItems:2},lead:agent,topic:{type:'string',maxLength:1000},budget:{type:'integer',minimum:4,maximum:9},
   search:{...flag,default:false},handoff:{...flag,default:false},requireFull:flag,...consent
  },['agents','lead','topic','budget','confirmed','requestId']),
 tool('supplement','核对缺料任务后仅重跑目标成员。流程需 flowId。note、fileIds 或 relayIds 至少一项，替换时指定移除编号。requireFull 核验文本全文。须取得额外调用及共享授权。',{
  taskId:task,flowId,agent,runId:{type:'string',pattern:'^r-[a-f0-9]{16}$'},note:{type:'string',maxLength:12000},
  fileIds:assignment.fileIds,relayIds:workspaceIds,removeFileIds:assignment.fileIds,removeRelayIds:workspaceIds,requireFull:flag,...consent
 },['taskId','agent','runId','confirmed','requestId']),
 tool('resolve_search','授权后按 actionIssue.runId 修改公开关键词或跳过这次搜索，沿用分工继续原单。replace 必填 query，skip 不填。使用新 requestId。',{
   id:flowId,runId:{type:'string',pattern:'^r-[a-f0-9]{16}$'},decision:{type:'string',enum:['replace','skip']},
   query:{type:'string',minLength:2,maxLength:100},...consent
  },['id','runId','decision','confirmed','requestId']),
 tool('retry','仅在用户授权后重试一个失败成员。',{id:task,agent,...consent},['id','agent','confirmed','requestId'])
];
function available(dispatch=false){
 return tools.filter(t=>dispatch===true||t.annotations.readOnlyHint);
}
// Closed subset used by our own JSON Schemas. Also enforce the CLI's UTF-16
// and control-character constraints and forbid flags in positional fields.
function valid(s,v){
 if(s.type==='integer')return Number.isSafeInteger(v)&&v>=(s.minimum??0)&&v<=(s.maximum??Number.MAX_SAFE_INTEGER)&&(!s.enum||s.enum.includes(v));
 if(s.type==='boolean')return typeof v==='boolean'&&(s.const===undefined||v===s.const);
 if(s.type==='string')return typeof v==='string'&&v.isWellFormed()&&v.length>=(s.minLength??1)&&v.length<=(s.maxLength??1200)&&
   !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(v)&&v.trim()!==''&&!v.trimStart().startsWith('--')&&
   (!s.enum||s.enum.includes(v))&&(!s.pattern||new RegExp(s.pattern).test(v));
 if(s.type==='array')return Array.isArray(v)&&v.length>=(s.minItems??0)&&v.length<=s.maxItems&&new Set(v).size===v.length&&v.every(x=>valid(s.items,x));
 if(s.type==='object')return !!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
   (s.required||[]).every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>Object.hasOwn(s.properties,k)&&valid(s.properties[k],v[k]));
 return false;
}
function argv(name,input,dispatch=false){
 const t=available(dispatch).find(tool=>tool.name===name);
 if(!t||!valid(t.inputSchema,input))return null;
 const cmd=name.slice(4),args=[cmd];
 if(cmd==='list'||cmd==='files'){
  for(const opt of ['limit','offset','agent','task'])if(Object.hasOwn(input,opt))args.push('--'+opt,String(input[opt]));
 }else if(cmd==='result'||cmd==='flow'){
  if(!!input.id===!!input.requestId)return null;
  if(input.id)args.push(input.id);else args.push('--request-id',input.requestId);
  if(input.wait)args.push('--wait');
  if(input.full)args.push('--full');
  if(cmd==='flow'){
   if([input.full===true,Object.hasOwn(input,'after'),Object.hasOwn(input,'message')].filter(Boolean).length>1)return null;
   for(const k of ['after','message'])if(Object.hasOwn(input,k))args.push('--'+k,String(input[k]));
  }
 }else if(!t.annotations.readOnlyHint){
  if(cmd==='supplement'){
   const count=(input.fileIds?.length||0)+(input.relayIds?.length||0);
   if((!count&&!input.note)||count>6||(input.removeFileIds?.length||0)+(input.removeRelayIds?.length||0)>6)return null;
   const out=[cmd,input.taskId,input.agent,input.runId,'--request-id',input.requestId];
   if(input.flowId)out.push('--flow',input.flowId);
   if(input.note)out.push('--note',input.note);
   for(const [field,flag] of [['fileIds','file-id'],['relayIds','relay-id'],['removeFileIds','remove-file-id'],['removeRelayIds','remove-relay-id']])
    for(const id of input[field]||[])out.push('--'+flag,id);
   if(input.requireFull)out.push('--require-full');
   return out
  }
  if(cmd==='resolve_search'){
   const replace=input.decision==='replace';
   if(replace!==Object.hasOwn(input,'query'))return null;
   if(replace)try{require('./web-search.cjs').validateQuery(input.query)}catch{return null}
   return ['flow',input.id,...(replace?['--replace-query',input.runId,'--query',input.query]:['--skip-search',input.runId]),'--request-id',input.requestId]
  }
  if(cmd==='say'||cmd==='finish'){
   const control=['flow',input.id,'--'+cmd];
   if(cmd==='say')control.push(input.text);
   if(input.replyTo)control.push('--reply-to',String(input.replyTo));
   return [...control,'--request-id',input.requestId]
  }
  if(cmd==='retry')args.push(input.id,input.agent);
  else{
   args.push(input.agents.join(','),input.topic);
   if(cmd==='auto'||cmd==='chat'){
    if(!input.agents.includes(input.lead))return null;
    if(cmd==='chat'&&input.material!==undefined)args.push('--material',input.material);
    args.push('--lead',input.lead,'--budget',String(input.budget));
    for(const name of ['search','handoff'])if(Object.hasOwn(input,name)&&input[name]===true)args.push('--'+name);
   }
   if(cmd==='review')args.push('--rounds',String(input.rounds));
   if((input.fileIds?.length||0)+(input.relayIds?.length||0)>6)return null;
   for(const f of input.fileIds||[])args.push('--file-id',f);
   for(const f of input.relayIds||[])args.push('--relay-id',f);
   if(input.requireFull){
    if(cmd==='ask'?!(input.fileIds?.length||input.relayIds?.length):!input.handoff)return null;
    args.push('--require-full')
   }
  }
  args.push('--request-id',input.requestId,'--no-wait');
 }
 return args;
}
module.exports={tools,available,argv};
