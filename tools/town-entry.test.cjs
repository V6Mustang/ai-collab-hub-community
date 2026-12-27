'use strict';
const {test}=require('node:test');
const A=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const state=require('../PROJECT_STATE.json');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
test('one public URL for the town on both landing pages, independent of the classic channel',()=>{
 for(const page of ['docs/index.html','docs/en.html']){
  const html=read(page),prompt=html.match(/<textarea id="town-request"[^>]*>([\s\S]+?)<\/textarea>/)?.[1];
  A.equal(prompt.split('\n')[0],state.source);
  A.match(prompt.split('\n')[1],/装一下|install AI Collab Hub/);
  A.equal(prompt.match(/https?:\/\//g).length,1);
  for(const t of Object.values(state.tutorials))A.ok(html.includes(t.video.url));
  A.ok(html.includes(state.release)&&html.includes('#town'));
  A.ok(html.includes(require('../docs/release.json').url))
 }
});
test('development handoff is read-only, requires neither provider access nor an installer',()=>{
 const result=require('../qa/takeover.cjs').run('--resume');
 A.equal(result.ok,true);A.equal(result.readOnly,true);A.equal(result.dispatches,0);
 A.equal(result.checked,state.kit.entries);A.equal(result.publicSource,state.source);
 for(const f of ['AGENTS.md','AGENTS.en.md','CLAUDE.md','GEMINI.md','README.md','README.en.md']){
  A.ok(read(f).includes('SHARE.md')&&read(f).includes(state.source),f);
 }
});
test('installation instructions pin a specific release, check before both runs and do not dispatch',()=>{
 const guide=read('SHARE.md'),shell=[...guide.matchAll(/```powershell\n([\s\S]+?)\n```/g)].map(m=>m[1]);
 A.equal(shell.length,3);A.ok(shell[0].includes(state.share.installer.url));
 for(const f of [state.share.installer.sha256,state.kit.sha256])A.ok(shell[0].includes(f));
 A.match(shell[0],/Get-FileHash.+SHA256/);A.match(shell[0],/Test-TownReleaseFile\n\$plan = & \$exe plan/);
 A.match(shell[1],/Test-TownReleaseFile\n\$result = & \$exe install/);
 A.match(shell[2],/qa\/takeover\.cjs --resume/);
 for(const s of shell)A.doesNotMatch(s,/releases\/latest|Invoke-Expression|Unblock-File|--allow-|\.cjs (?:run|start)|ExecutionPolicy/i)
});
