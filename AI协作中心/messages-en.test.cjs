'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const context={window:{}};
vm.runInNewContext(read('messages-en.js'),context,{filename:'messages-en.js'});
const translate=context.window.HubEnglishMessage;
const han=/\p{Script=Han}/u;
function english(source){
 const result=translate(source);
 assert.ok(result&&result!==source,source);
 assert.doesNotMatch(result,han);
 assert.equal(translate(result),result);
 return result;
}

test('connector drift and duplicate workspace fields identify the right recovery step',()=>{
 assert.match(english('成果正文超过 65,536 个 UTF-16 码元时，最多可存 48,000 个码点和 160,000 个 UTF-8 字节。请缩短正文。'),/65,536.*48,000.*160,000/);
 assert.match(english('专用连接的会话绑定已变化或不可读，请核对绑定并重启连接和协作中心。'),/bindings.*restart/);
 assert.match(english('准备任务期间专用连接能力已变化，未投递。请核对连接后再试。'),/capabilities.*Nothing was sent/);
 assert.match(english('Codex 工作区回执包含重复字段或结构异常，已拒收。请核对原回复，未重发。'),/duplicate.*original.*resent/);
});
test('Backend messages work synchronously with no DOM, storage or network',()=>{
 assert.deepEqual(Object.keys(context.window),['HubEnglishMessage']);
 const files=['ag','codex-peer','codex','files','harness','hub','image-stage','marks',
  'native-artifact','queue','relay-ag','relay-codex','relay-store','relay','review','spaces','workspace'];
 const translated=new Set();
 for(const file of files){
  const code=read(file+'.cjs');
  let hits=0;
  for(const [,s] of code.matchAll(/'([^'\r\n]*\p{Script=Han}[^'\r\n]*)'/gu)){
   if(translate(s)===s)continue; // e.g. instructions addressed to the model
   english(s);
   translated.add(s);
   hits++;
  }
  assert.ok(hits>0,file);
 }
 assert.ok(translated.size>=320,'Expected coverage across the delivery and workspace modules');
 assert.equal(english('等待分配'),'Waiting for assignment');
 assert.match(english('已停止接收，已提交的请求可能仍在生成。'),/still be running/);
 assert.match(english('回复轮次校验失败，已拒收。'),/rejected/);
 assert.match(english('Codex 暂时达到用量限制，请稍后重试。'),/Codex.*limit/);
 assert.match(english('正文已保存，未生成共享文件。请检查文件中心。'),/saved.*Shared files/);
});

test('missing-material and denied search alerts preserve the member and length without translating arbitrary text',()=>{
 assert.match(english('gemini · 成员报告【材料不全】，已拒收。请核对原文和原回复，未重发。'),/^gemini .*missing material.*Nothing was resent/);
 assert.match(english('codex · 收到 267 个字符。代搜关键词未通过校验，未发出。请改为单行 2–100 字公开关键词或跳过此次代搜。分工和原回复已保留。'),/^codex .*267.*blocked.*2–100.*saved/);
 assert.match(english('claude · MDN · 检索超时，未自动重试。'),/^claude · MDN .*timed out/);
 assert.match(english('仍无法写入共享副本，原回复保留，未重发。'),/shared copy.*kept.*resent/);
 assert.match(english('已补存共享副本，未重发。'),/Shared copy saved.*resent/);
 assert.equal(translate('codex · 自定义内容'),'codex · 自定义内容')
});
test('Length errors retain the observed size, limits, original and retry status',()=>{
 for(const [line,expected] of [
  ['回复有 12001 个字符，超过 12000 个字符上限。原件已保留，未自动重发。',/12001 characters.*12000/],
  ['回复有 48001 个字符，超过 48000 个字符上限。原件已保留，未自动重发。',/48001 characters.*48000/],
  ['回复文件有 171232 字节，超过 160000 字节上限。原件已保留，未自动重发。',/171232 bytes.*160000 bytes/]
 ]){
  const text=english(line);
  assert.match(text,expected);assert.match(text,/original was kept.*No automatic retry/);
 }
 assert.match(english('回复文件无法读取或 JSON 格式无效，已拒收。请检查原件，未自动重发。'),/JSON.*original.*No automatic retry/);
});

test('Dynamic job states, validators, PNG diagnostics and receipt details preserve numbers',()=>{
 const cases=[
  '正在核验工作区原件 2 / 6','正在收取成果 1 / 3','已接收 3 份工作区成果',
  '工具名称由成员报告，已核验本轮新图和工作区副本 · 180 KiB','已准备 2 张本轮图片',
  '正在结合 1 张图片作答','项目名称需要填写单行文字。','成果标题需要填写单行文字。',
  '仅文件信息，PNG，836 字节，43 × 18。','图片附件 1 · 43×18','仅文件信息，ZIP，446 字节。',
  'PNG 结束块 IEND 后还有 345 字节。请在普通材料上传时确认仅上传去尾副本。',
  '工作区 PNG 结束块后还有 762 字节，未发送。请先通过普通材料确认上传去尾副本。'
 ];
 for(const name of ['任务内容','标题','成员分工','项目名称','项目记忆','用户决策','成果标题','成果正文']){
  cases.push(name+'格式不正确或超过 100 字。');
 }
 for(const base of ['准备独立投递','等待专用连接投递','已投递，等待独立回复','已投递工作区原件 0 份，等待回传','已请求查看 6 张图片']){
  for(const suffix of ['',' · 材料含节选',' · 长文件名已缩写',' · 材料含节选 · 长文件名已缩写'])cases.push(base+suffix);
 }
 for(const line of cases)assert.deepEqual(english(line).match(/\d+/g),line.match(/\d+/g));
});

test('Unknown messages, model output, field names, markup and filenames pass through unchanged',()=>{
 for(const input of [
  null,undefined,0,{},'','__proto__','toString','constructor','已完成\n','用户说“已完成”',
  '【无法看图】文件不存在或已移除。','【生图不可用】请检查文件中心。','【原图】已完成.png',
  '尚未知道的新提示。','已请求查看 2 张图片 · 备注','这是用户注释 · 材料含节选',
  '任务内容','标题','项目名称','未知格式不正确或超过 10 字。','正文已保存，未生成共享文件。自定义消息。',
  '回复有 42 个字符，超过 30 个字符上限。原件已保留，未自动重发。','<b>已完成</b>'
 ])assert.equal(translate(input),input);
 const file='报告 · 已完成.png';
 assert.equal(translate('核对工作区原件 · '+file),'Checking workspace file · '+file);
});

test('supplement and verification diagnostics translate system details without rewriting arbitrary reports',()=>{
 for(const s of ['codex · 派发前检查未通过，按成员报告【材料不全】处理。附件 #2 为空、为节选或无法确认全文。请提供完整 UTF-8 文本。','已投递工作区全文 2 份，等待回传 · 附完整原文','补充说明格式不正确或超过 12000 字。','工作区需至少 131 页，超过单轮 128 次工具调用上限。请拆分材料，未派发。',
  '附件 #2 为空、为节选或无法确认全文。请提供完整 UTF-8 文本。','工作区 #1 不是可校验的非空文本原件。请重新选择。',
  '工作区 #3 并非完整有效的 UTF-8 文本或正文为空。请提供文字版。','工作区 #4 原件已变更或无法核验，未派发。请重新选择原件。',
  '工作区尚未完整交付：#1 缺字节 [80, 240)，#2 缺字节 [2, 9)。未接收成果。','【材料不全】整文投递超出连接容量。大文件连同标题与上下文最多 260,000 个 UTF-16 码元，请拆分材料。',
  '请核对原任务、补料参数和本次请求编号。','【材料不全】附件 #3 为空、为节选或无法确认全文。请提供完整 UTF-8 文本。'
 ])assert.deepEqual(english(s).match(/\d+/g),s.match(/\d+/g));
 const custom='【材料不全】请给我第二章';assert.equal(translate(custom),custom)
});
