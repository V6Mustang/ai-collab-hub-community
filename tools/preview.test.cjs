'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {randomUUID} = require('node:crypto');
const {createInterface} = require('node:readline');
const {setTimeout:delay} = require('node:timers/promises');
const {checkCopy} = require('./preview.cjs');

test('refuses daily installations by name before loading the hub or reading settings', t => {
  const dir = path.resolve(__dirname, 'synthetic');
  let marker;
  t.mock.method(fs, 'lstatSync', file => file === marker ? {} : undefined);
  for (const name of ['client.local.json','data','主Agent工作区','connector/routes.local.json',
    'connector/reports','connector/exchange']) {
    marker = path.join(dir, name);
    assert.throws(() => checkCopy(dir), /干净源码/);
  }
});

test('the CLI serves an isolated loopback project, answers locally and exits with q',
  {timeout:15000}, async t => {
    const child = spawn(process.execPath, [path.join(__dirname,'preview.cjs')], {windowsHide:true});
    const exit = once(child, 'exit');
    t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill() });
    let origin, error = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { error += chunk });
    for await (const line of createInterface({input:child.stdout})) {
      if (line.startsWith('预览地址 ')) {
        assert.match(line, /^预览地址 http:\/\/127\.0\.0\.1:\d+\/#new$/);
        const url = new URL(line.slice('预览地址 '.length));
        assert.ok(!['48731','48732','48733'].includes(url.port));
        origin = url.origin;
        break;
      }
    }
    assert.ok(origin, error || 'Missing preview address');
    const headers = {'x-ai-hub-panel':'2'};
    const get = async route => (await fetch(origin+route, {headers})).json();
    assert.equal((await get('/health')).pid, child.pid);
    const state = await get('/api/state');
    assert.equal(state.hasClassic, false);
    assert.equal(state.townCopy,true);
    const invitation=await fetch(origin+'/welcome.html');
    assert.equal(invitation.status,200);
    assert.match(await invitation.text(),/github\.com\/V6Mustang\/ai-collab-hub-community<\/code>/);
    assert.equal(state.project.name, '仅预览 · 模拟回复');
    assert.deepEqual(state.tasks, []);
    assert.deepEqual(state.files, []);
    const response = await fetch(origin+'/api/tasks', {
      method:'POST', headers:{...headers, origin, 'content-type':'application/json','x-ai-hub-token':state.key},
      body:JSON.stringify({nonce:randomUUID(), topic:'临时演示', agents:['codex','claude','gemini']})
    });
    assert.equal(response.status, 201);
    let task = await response.json();
    for (let i=0; i<50 && task.status!=='done'; i++) {
      await delay(40);
      task = await get('/api/tasks/'+task.id);
    }
    assert.equal(task.status,'done');
    assert.equal(task.jobs.length, 3);
    for (const job of task.jobs) {
      assert.equal(job.source, 'preview');
      assert.match(job.text, /固定回复/);
    }
    child.stdin.end('q\n');
    assert.deepEqual(await exit, [0,null]);
  });
