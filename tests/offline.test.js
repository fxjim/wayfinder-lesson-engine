'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const source = path => readFileSync(join(__dirname, '..', path), 'utf8');

test('page permits local static resources and forbids network connections and form posts', () => {
  const page = source('index.html');
  assert.match(page, /default-src 'none'/);
  assert.match(page, /connect-src 'none'/);
  assert.match(page, /form-action 'none'/);
  for (const [, path] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.match(path, /^(?:#main|(?:lib\/)?[a-z.-]+\.(?:js|css))$/);
  }
});

test('runtime handles draft data as text without external transport or persistent storage APIs', () => {
  const runtime = ['app.js', 'lib/engine.js', 'lib/diagram.js', 'lib/lessons.js'].map(source).join('\n');
  assert.doesNotMatch(runtime, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/);
  assert.doesNotMatch(runtime, /\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/);
  assert.doesNotMatch(runtime, /\.innerHTML\b|\beval\s*\(|new\s+Function\s*\(/);
  assert.match(runtime, /JSON\.parse\(text\)/);
});
