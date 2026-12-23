'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {run} = require('./connect.cjs');

const online = {online:true, url:'http://127.0.0.1:48733/', pid:123};
const offline = {...online, online:false};
const privateValue = 'do-not-print-me';
const state = {online:true, active:true, key:privateValue, tasks:[privateValue],
  agents:{
    codex:{online:true, vision:true, relay:true, model:privateValue},
    claude:{online:false, reason:privateValue},
    gemini:{online:true, nativeImage:true, history:privateValue}
  }};
const status = ['launcher.cjs','Status'], start = ['launcher.cjs','Start'], check = ['v2.cjs','connection'];

// Only inspect static files. Never reach the running hub, clients or the network.
function fixture(args, replies, overrides={}) {
  const calls = [];
  const result = run(args, {platform:'win32',node:'24.0.0', ...overrides, call:(...argv)=>{
    const value = replies[calls.length];
    calls.push(argv);
    if (value instanceof Error) throw value;
    return value;
  }});
  assert.equal(result.sent,false);
  assert.ok(!JSON.stringify(result).includes(privateValue));
  return {result, calls};
}

test('offline preflight checks only the local launcher and cannot imply member readiness',()=>{
  const {result,calls} = fixture(['--check'],[offline]);
  assert.deepEqual(calls,[status]);
  assert.ok(result.ok);
  assert.match(result.version,/^\d+\.\d+(?:\.\d+)?$/);
  assert.equal(result.online,false);
  assert.equal(result.agents,null);
  assert.equal(result.active,null);
});
test('only an explicit start after verified offline starts the local service',()=>{
  const {result,calls} = fixture(['--start'],[offline,online,state]);
  assert.deepEqual(calls,[status,start,check]);
  assert.ok(result.ok && result.online && result.active);
  assert.deepEqual(result.agents,{
    codex:{online:true,vision:true,relay:true,nativeImage:false},
    claude:{online:false,vision:false,relay:false,nativeImage:false},
    gemini:{online:true,vision:false,relay:false,nativeImage:true}
  });
  assert.deepEqual(Object.keys(result).sort(),['active','agents','message','ok','online','sent','url','version']);
});
test('online check and repeated start reuse the service without changing settings',()=>{
  for (const cmd of ['--check','--start']) {
    const {result,calls} = fixture([cmd],[online,state]);
    assert.deepEqual(calls,[status,check]);
    assert.ok(result.ok && result.online);
  }
});
test('invalid flags, unsupported runtimes and missing installation never call the launcher',()=>{
  for (const [args,overrides,code] of [
    [[],{},'usage'], [['--start','--check'],{},'usage'], [['--stop'],{},'usage'],
    [['--start'],{platform:'linux'},'runtime'], [['--start'],{node:'22.0.1'},'runtime'],
    [['--start'],{inspect(){throw Error(privateValue)}},'installation']
  ]) {
    const {result,calls} = fixture(args,[],overrides);
    assert.deepEqual(calls,[]);
    assert.equal(result.code,code);
    assert.equal(result.ok,false);
  }
});
test('ambiguous launcher responses, port conflicts and failed starts stop without retries',()=>{
  for (const bad of [Error(privateValue),null,{...offline,url:privateValue},{...offline,online:'no'}]) {
    const {result,calls} = fixture(['--start'],[bad]);
    assert.equal(result.code,'status');
    assert.deepEqual(calls,[status]);
  }
  for (const bad of [Error(privateValue),offline,null]) {
    const {result,calls} = fixture(['--start'],[offline,bad]);
    assert.equal(result.code,'start');
    assert.deepEqual(calls,[status,start]);
  }
});
test('incomplete or unverified member results fail closed and never leak diagnostics',()=>{
  for (const bad of [Error(privateValue),{...state,online:false},{...state,active:'yes'},
                     {...state,agents:{}},{...state,agents:{...state.agents,claude:{online:1}}}]) {
    const {result,calls} = fixture(['--check'],[online,bad]);
    assert.equal(result.code,'members');
    assert.deepEqual(calls,[status,check]);
  }
});
