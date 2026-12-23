'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCodexRefresh}=require('./launcher.cjs');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');

test('CLI rediscovery is asynchronous and only replaces unavailable paths',async()=>{
 const env={AI_HUB_CODEX_BIN:'old'},valid=x=>x==='current'||x==='pinned';
 let calls=0,release;
 const check=createCodexRefresh({env,valid,find:()=>new Promise(resolve=>{calls++;release=resolve})});
 const inFlight=check();
 await check();
 assert.equal(calls,1);
 release('current');await inFlight;
 await check();
 assert.equal(calls,1);
 assert.equal(env.AI_HUB_CODEX_BIN,'current');
 env.AI_HUB_CODEX_BIN='old';
 const next=check();env.AI_HUB_CODEX_BIN='pinned';release('current');await next;
 assert.equal(env.AI_HUB_CODEX_BIN,'pinned');
});
test('missing and invalid candidates stay offline with a one minute retry',async()=>{
 const env={};let now=0,calls=0;
 const check=createCodexRefresh({env,valid:x=>x==='valid',now:()=>now,find:async()=>{
  calls++;if(calls===1)throw Error('not installed');
  return calls===2?'invalid':'valid';
 }});
 await check();now=59999;await check();
 assert.equal(calls,1);
 now=60000;await check();assert.equal(calls,2);
 assert.equal(env.AI_HUB_CODEX_BIN,undefined);
 now=120000;await check();assert.equal(env.AI_HUB_CODEX_BIN,'valid');
});
test('open eyes and closed lashes use a single discrete blink with a stable paused pose',()=>{
 const css=read('pet-motion.css');
 assert.doesNotMatch(css,/lidSweep|lashReveal|scaleY\(0\)/);
 assert.match(css,/portraitBlink var\(--wink\) steps\(1,end\) infinite/);
 assert.match(css,/\.ink-eye\{opacity:var\(--eye-open,1\)\}/);
 assert.match(css,/\.rig-lash\{display:block;opacity:calc\(1 - var\(--eye-open,1\)\)\}/);
 assert.match(css,/\.stilled \.buddy \.avatar-pieces,[^{]+\{animation:none!important\}/);
 assert.match(css,/data-mood=offline\]:not\(\.boop\).*\.rig-lash,\.rig-sleep.*opacity:1/);
});
