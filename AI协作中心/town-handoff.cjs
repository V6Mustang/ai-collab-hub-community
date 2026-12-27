'use strict';
// Optional text-only, operator-mediated handoff for the isolated launcher.
// No client selectors, OS hooks, model credentials or vendor API calls. A
// response code is a routing check, never proof of who produced a reply.
const {randomBytes}=require('node:crypto');
const {IncompleteMaterial}=require('./queue.cjs');
const hex=n=>randomBytes(n).toString('hex');
const fail=message=>Object.assign(Error(message),{public:true,statusCode:400});
function check(ok,msg='请核对接力单和收件人。Check the handoff and recipient.'){
 if(!ok)throw fail(msg)
}
const signature=/^TOWN-[0-9A-F]{12}$/;
const usable=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&s.isWellFormed()&&!/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(s);
function createHandoff(project,notify=()=>{}){
 const pending=new Map(),held=new Map(),epoch=hex(16);
 let closed=false;
 const changed=()=>{if(!closed)notify()};
 function remove(item){
   pending.delete(item.id);item.signal.removeEventListener('abort',item.abort)
 }
 function reject(item,message){
   remove(item);item.decline(fail(message));changed()
 }
 function adapter(agent,name){
   function release(handle){if(held.get(handle?.key)?.agent===agent)held.delete(handle.key)}
   function available(handle){return !closed&&held.get(handle?.key)?.agent===agent}
   function status(){return {online:!closed,model:name,epoch}}
   function run(input){
     const {scope,lane,mode='work',contact='',stage='',member,question,previous,signal,onSent}=input;
     check(!closed&&input.project===project&&input.epoch===epoch&&/^[tra]-[0-9a-f]{16}$/.test(scope));
     check((mode==='work'&&contact===''&&scope.startsWith('r-'))||(['private','public'].includes(mode)&&/^[0-9a-f]{24}$/.test(contact)));
     check(usable(question,180000)&&/^[A-F]$/.test(lane)&&!input.transfer&&usable(member,120));
     signal.throwIfAborted();
     const prior=previous&&held.get(previous.key);
     if(previous)check(prior&&prior.agent===agent&&prior.scope===scope&&prior.lane===lane&&mode==='work');
     check(!Array.from(pending.values()).some(x=>x.scope===scope&&x.mode===mode&&x.agent===agent&&x.lane===lane&&x.contact===contact));
     const ticket={id:hex(12),code:'TOWN-'+hex(6).toUpperCase(),scope,agent,name,member,lane,stage,mode,contact,
       english:input.english??require('./sessions-steps.cjs').englishBrief(input.topic||input.question),key:previous?.key||hex(16),route:prior?.route||hex(4),question,onSent,sent:false,signal};
     return new Promise((resolve,decline)=>{
       ticket.resolve=resolve;ticket.decline=decline;
       ticket.abort=()=>reject(ticket,'接力已停止。请勿重发。Handoff stopped. Do not resend.');
       signal.addEventListener('abort',ticket.abort,{once:true});
       pending.set(ticket.id,ticket);changed()
     })
   }
   return {manual:true,name,max:1,status,available,release,run}
 }
 const adapters={claude:adapter('claude','Claude'),gemini:adapter('gemini','Gemini')};
 function list(scope,mode='work',contact=''){
   const out=[];
   for(const x of pending.values())if(x.scope===scope&&x.mode===mode&&x.contact===contact)
     out.push({id:x.id,member:x.member,agent:x.agent,stage:x.stage,code:x.code,sent:x.sent});
   return out
 }
 function lookup(scope,mode,contact,id){
   const x=pending.get(id);
   check(!closed&&x&&x.scope===scope&&x.mode===mode&&x.contact===contact&&!x.signal.aborted,'接力单已变化或结束。This handoff changed or ended.');
   return x
 }
 function prompt(scope,mode,contact,id){
   const x=lookup(scope,mode,contact,id);
   const language=!x.english;
   const heading=language?'仅完成这次文字协作。只使用下文，不读取项目、其他会话或文件，不使用工具，不执行代码。请把校验码单独写在回复第一行，下一行起写正文，不包整段代码框。校验码为 ':
    'Use only this text. No tools, files, other chats or code execution. Put the receipt code alone on the first line, then the answer. Receipt code: ';
   return {code:x.code,sent:x.sent,prompt:heading+x.code+'\n\n'+x.question+'\n\n'+
     (language?'请以独立一行 '+x.code+' 开头，再写正文。最多 12000 字符。':'Start with '+x.code+' on its own line. Up to 12,000 characters.')}
 }
 function act(scope,mode,contact,cmd){
   const x=lookup(scope,mode,contact,cmd.ticket);
   check(x.code===cmd.code&&signature.test(x.code)&&cmd.confirm===true);
   if(cmd.step==='cancel'){
     reject(x,x.sent?'用户停止等待，已发送的内容无法撤回。Waiting stopped. The sent message cannot be recalled.':
       '用户结束人工接力，未确认外部投递。Manual handoff closed without a delivery confirmation.');
     return {state:'cancelled'}
   }
   if(cmd.step==='sent'){
     check(!x.sent,'已标记送出，请勿重复发送。Already marked sent. Do not resend.');
     x.onSent({route:x.route});x.sent=true;changed();return {state:'accepted'}
   }
   check(cmd.step==='answer'&&x.sent&&usable(cmd.text,24100),'请先确认已在外部发送。Confirm external delivery first.');
   const body=cmd.text.trim().replace(/\r\n?/g,'\n');
   // Some clients fold the soft break after a receipt into a space.
   // Anchor the code, accept only matching wrappers and reject mixed slips.
   const first=/^(\*\*|`|)(TOWN-[0-9A-F]{12})\1\s+/u.exec(body);
   check(first?.[2]===x.code,'回执码不符。请粘贴以本单校验码开头的完整回复。Receipt mismatch. Paste the full reply starting with the correct code.');
   const answer=body.slice(first[0].length).trim();
   check(usable(answer,24000)&&[...answer].length<=12000&&!/TOWN-[0-9A-F]{12}/i.test(answer),'正文为空、过长或混入其他回执。Check answer length and receipt codes.');
   try{IncompleteMaterial.check(answer)}catch(error){
     if(!(error instanceof IncompleteMaterial))throw error;
     remove(x);x.decline(error);changed();
     return {state:'incomplete'}
   }
   remove(x);
   if(mode==='work')held.set(x.key,{agent:x.agent,lane:x.lane,scope,route:x.route});
   x.resolve({answer,model:x.name+' · Manual relay',route:x.route,handle:{key:x.key}});
   changed();return {state:'received'}
 }
 function close(){
   closed=true;
   for(const item of pending.values())reject(item,'接力已结束，未自动重发。Handoff closed without retry.');
   held.clear()
 }
 return {adapters,list,prompt,act,close}
}
module.exports={createHandoff};
