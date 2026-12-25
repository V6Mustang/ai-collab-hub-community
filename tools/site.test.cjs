'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const docs = path.join(__dirname, '..', 'docs');
const read = file => fs.readFileSync(path.join(docs, file), 'utf8');
const pages = 'https://v6mustang.github.io/ai-collab-hub-community/';
const blob = 'https://github.com/V6Mustang/ai-collab-hub-community/blob/main/';

test('human links use readable guides in Edge while agent prompts retain the raw URLs', () => {
  for (const [page, suffix] of [['index.html', ''], ['en.html', '.en']]) {
    const html = read(page);
    const guide = 'install' + suffix + '.md';
    const faq = 'FAQ' + suffix + '.md';
    for (const file of [guide, faq]) {
      assert.ok(html.includes('href="' + blob + 'docs/' + file + '"'));
      assert.match(read(file), /^# /);
    }
    assert.ok(html.match(/<textarea\b[^>]*id="prompt"[^>]*>([\s\S]*?)<\/textarea>/)?.[1].includes(pages + guide));
    assert.doesNotMatch(read(faq), /\]\(https:\/\/v6mustang\.github\.io\/ai-collab-hub-community\/[^)]+\.md\)/);
  }
  for (const page of fs.readdirSync(docs).filter(file => file.endsWith('.html'))) {
    const links = read(page).matchAll(/<a\b[^>]*href="([^"]+\.md)(?:#[^"]*)?"/g);
    for (const [, url] of links) {
      assert.ok(url.startsWith(blob), page + ': ' + url);
      const file = decodeURIComponent(url.slice(blob.length));
      assert.ok(fs.existsSync(path.join(docs, '..', file)), file);
    }
  }
});

test('Pages artwork guide points at the published user manual and license', () => {
  const release = JSON.parse(read('release.json'));
  const artwork = read('ARTWORK.en.md');
  assert.ok(artwork.includes(release.source + '/blob/' + release.version + '/AI协作中心/USER_GUIDE.en.md'));
  assert.ok(artwork.includes('](./LICENSE.txt)'));
  assert.match(read('LICENSE.txt'), /MIT License/);
});

test('both guides and the public installer mirror agree with the tagged file',()=>{
  const meta=JSON.parse(read('release.json')), {version,installer}=meta;
  const name='installers/'+version+'/install.cjs';
  assert.equal(installer.url,pages+name);
  assert.equal(installer.source_url,'https://raw.githubusercontent.com/V6Mustang/ai-collab-hub-community/'+version+'/tools/install.cjs');
  const source=fs.readFileSync(path.join(__dirname,'install.cjs'));
  assert.deepEqual(fs.readFileSync(path.join(docs,name)),source);
  assert.equal(require('node:crypto').createHash('sha256').update(source).digest('hex'),installer.sha256);
  for(const doc of ['install.md','install.en.md']){
    const guide=read(doc);
    const at=guide.indexOf(installer.url),secondary=guide.indexOf(installer.source_url);
    assert.ok(at>0&&secondary>at);
    const verify=guide.indexOf('Get-FileHash',secondary);
    assert.ok(verify>secondary&&guide.indexOf(installer.sha256,verify)>verify);
    assert.ok(guide.indexOf('--check --version '+version+' --sha256 '+meta.sha256)>verify);
    assert.match(guide.slice(verify,verify+240),/throw 'Installer mismatch'/);
  }
  assert.ok(read('llms.txt').includes(installer.url));
});

test('both companion previews retain the developer download and identify preview-only roles', () => {
  const release = JSON.parse(read('release.json'));
  for (const [page, suffix, topic, note] of [
    ['index.html', '', 'AI娘化', /不调用模型.*DeepSeek 仅供预览/],
    ['en.html', '.en', 'anime AI companions', /No model calls.*DeepSeek is a preview/i]
  ]) {
    const html = read(page);
    const app = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(app['@type'], 'SoftwareApplication');
    assert.equal(app.applicationCategory, 'DeveloperApplication');
    assert.equal(app.downloadUrl, release.url);
    for (const word of ['Codex', 'Claude', 'Gemini', 'Antigravity', topic]) {
      assert.ok(app.keywords.includes(word), page + ' missing ' + word);
    }
    assert.equal(html.match(/id="companions"/g)?.length, 1);
    const stage = html.match(/<section\b[^>]*id="companions"[^>]*>([\s\S]*?)<\/section>/)[1];
    const ids = [...stage.matchAll(/<button\b[^>]*data-id="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids, ['codex', 'claude', 'gemini', ...release.preview_only]);
    assert.match(stage, note);
    const url = pages + (suffix ? page : '') + '#companions';
    for (const file of ['llms.txt', 'FAQ' + suffix + '.md', 'install' + suffix + '.md',
      '../README' + suffix + '.md', '../AGENTS' + suffix + '.md']) {
      assert.ok(read(file).includes(url), file + ' missing ' + url);
    }
  }
});
