'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PetState = require('./pet-state.js');

const ids = ['codex', 'claude', 'gemini'];
const trio = (codex = 'idle', claude = 'idle', gemini = 'idle') => ({codex, claude, gemini});
const task = (id, jobs, extra = {}) => ({
  id, status: 'running', archived: false,
  jobs: Object.entries(jobs).map(([agent, status]) => ({agent, status})), ...extra
});
const state = (allTasks = [], extra = {}) => ({
  project: {id: 'home', members: [...ids]},
  agents: Object.fromEntries(ids.map(id => [id, {online: true}])),
  tasks: [], allTasks, reviews: [], ...extra
});
const one = (status, extra) => state([task('a', {codex: status}, extra)]);

test('browser script exposes the same factory without a DOM, service, timers or input text', () => {
  const context = {window: {}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'pet-state.js'), 'utf8'), context);
  const update = context.window.PetState.create();
  const current = one('running');
  for (const key of ['topic', 'instructions', 'files', 'inputs']) {
    Object.defineProperty(current.allTasks[0], key, {get() { throw Error('read private task input'); }});
  }
  assert.deepEqual({...update(current, true, 0)}, trio('working'));
  assert.equal(typeof PetState.create, 'function');
});

test('all stages contribute by actual member job, not aggregate task or visible board status', () => {
  const update = PetState.create();
  const root = task('a', trio('done', 'done', 'done'), {status: 'done'});
  const stage = task('b', trio('running', 'queued', 'done'), {review: {rootId: 'a'}});
  const unrelated = task('c', {gemini: 'running'});
  const snapshot = state([root, stage, unrelated], {tasks: [root]});
  const copy = structuredClone(snapshot);
  assert.deepEqual(update(snapshot, true, 0), trio('working', 'queued', 'working'));
  assert.deepEqual(snapshot, copy);
  stage.status = 'paused';
  assert.deepEqual(update(snapshot, true, 1), trio('working', 'paused', 'working'));
  stage.jobs[0].status = 'done';
  assert.deepEqual(update(snapshot, true, 2), trio('done', 'paused', 'working'));
});

test('parallel work wins regardless of ordering, with no delayed celebration after a stop', () => {
  const update = PetState.create();
  const active = task('run', {codex: 'running'});
  const queued = task('wait', {codex: 'queued', claude: 'queued'});
  const paused = task('pause', {codex: 'queued', claude: 'queued', gemini: 'queued'}, {status: 'paused'});
  const list = [active, queued, paused];
  for (const order of [list, [...list].reverse()]) {
    assert.deepEqual(update(state(order), true, 10), trio('working', 'queued', 'paused'));
  }
  active.jobs[0].status = 'done';
  assert.deepEqual(update(state(list), true, 11), trio('queued', 'queued', 'paused'));
  queued.jobs[0].status = 'running';
  assert.equal(update(state(list), true, 12).codex, 'working');
  queued.jobs[0].status = 'stopped';
  assert.equal(update(state([active, queued]), true, 13).codex, 'idle');
});

test('history, new unseen terminal jobs, stopped and archived jobs never start feedback', () => {
  const update = PetState.create();
  const history = task('old', trio('done', 'error', 'interrupted'), {updatedAt: new Date(3000).toISOString()});
  assert.deepEqual(update(state([history]), true, 3000), trio());
  update(one('running'), true, 3001);
  assert.deepEqual(update(state([history, task('new', {codex: 'done'})]), true, 3002), trio());
  update(one('running'), true, 3003);
  assert.deepEqual(update(one('stopped'), true, 3004), trio());
  update(one('running'), true, 3005);
  assert.deepEqual(update(one('done', {archived: true}), true, 3006), trio());
  const archived = task('old', {codex: 'done'}, {archived: true});
  assert.deepEqual(update(state([task('child', {codex: 'running'}, {review: {rootId: 'old'}}), archived]), true, 3007), trio());
});

test('done and failed transitions last exactly six seconds, including a fast job between snapshots', () => {
  const update = PetState.create();
  const current = state([task('a', trio('running', 'running', 'queued'))]);
  const terminal = state([task('a', trio('done', 'error', 'interrupted'), {status: 'partial'})]);
  update(current, true, 10);
  const pulse = trio('done', 'error', 'error');
  assert.deepEqual(update(terminal, true, 125), pulse);
  assert.deepEqual(update(terminal, true, 6124), pulse);
  assert.deepEqual(update(terminal, true, 6125), trio());
  assert.deepEqual(update(terminal, true, 7200), trio());
  assert.deepEqual(update(current, true, 7300), trio('working', 'working', 'queued'));
  assert.deepEqual(update(terminal, true, 7400), pulse);
});

test('a paused review can wait for approval between batches without overriding other active work', () => {
  const update = PetState.create();
  const reviews = [{id: 'root', agents: ids, status: 'paused'}];
  const jobs = [task('stage', trio('done', 'done', 'done'), {status: 'done'}),
                task('other', {codex: 'running', gemini: 'queued'})];
  assert.deepEqual(update(state(jobs, {reviews}), true, 1), trio('working', 'paused', 'queued'));
  reviews[0].status = 'stopped';
  assert.deepEqual(update(state(jobs, {reviews}), true, 2), trio('working', 'idle', 'queued'));
});

test('lost connection, offline agents and removed members take precedence and reset transitions', () => {
  const update = PetState.create();
  const allOffline = trio('offline', 'offline', 'offline');
  assert.deepEqual(update(null, false, 0), allOffline);
  const current = state([task('a', trio('running', 'running', 'running'))]);
  update(current, true, 1);
  const unavailable = structuredClone(current);
  unavailable.agents.codex.online = false;
  unavailable.project.members = ['codex', 'gemini'];
  assert.deepEqual(update(unavailable, true, 2), trio('offline', 'offline', 'working'));
  const terminal = state([task('a', trio('done', 'done', 'done'))]);
  assert.deepEqual(update(terminal, true, 3), trio('idle', 'idle', 'done'));
  assert.deepEqual(update(current, false, 4), allOffline);
  assert.deepEqual(update(terminal, true, 5), trio());
  update(current, true, 6);
  assert.deepEqual(update(null, false, 7), allOffline);
  assert.deepEqual(update(terminal, true, 8), trio());
});

test('project changes and independent panel instances cannot share transitions', () => {
  const a = PetState.create(), b = PetState.create();
  const old = one('running'), complete = one('done');
  a(old, true, 0);
  assert.deepEqual(b(complete, true, 1), trio());
  assert.deepEqual(a(complete, true, 1), trio('done'));
  const other = structuredClone(complete);
  other.project.id = 'second';
  assert.deepEqual(a(other, true, 2), trio());
  a(old, true, 3);
  assert.deepEqual(a(other, true, 4), trio());
  assert.deepEqual(a(old, true, 5), trio('working'));
  assert.deepEqual(a(complete, true, 1), trio());
});
