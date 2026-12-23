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
