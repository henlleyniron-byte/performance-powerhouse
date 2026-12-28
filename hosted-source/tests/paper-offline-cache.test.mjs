import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const publicRoot = new URL('../public/', import.meta.url);
const worker = readFileSync(new URL('sw.js', publicRoot), 'utf8');
const origin = 'https://test.invalid';
const paperFiles = ['index.html.txt', 'styles.css', 'model.js', 'app.js', 'seed.json', 'historical.json'];
const sha = (data, format) => createHash('sha256').update(data).digest(format);

function startWorker(caches) {
  const handlers = {};
  const self = {
    location: { origin },
    addEventListener(type, callback) { handlers[type] = callback; },
    clients: { claim: async () => {} }
  };
  vm.runInNewContext(worker, { self, caches, URL, Request, Response });
  return handlers;
}

function dispatch(handler, event, hook) {
  let response;
  handler({ ...event, [hook](pending) { response = pending; } });
  return response;
}

test('a shell upgrade revalidates the workbench, Academy and retest rules together', async () => {
  const requests = new Map();
  const handlers = startWorker({ open: async name => ({
    addAll: async assets => {
      if (!name.startsWith('powerhouse-local-')) return;
      for (const asset of assets) {
        const request = typeof asset === 'string' ? new Request(new URL(asset, origin)) : asset;
        requests.set(new URL(request.url).pathname, request.cache);
      }
    }
  }) });
  await dispatch(handlers.install, {}, 'waitUntil');

  // An ordinary request can reuse a fresh HTTP response from the previous version.
  const workbench = [
    '/index.html', '/community-share.html', '/al-performance-command-centre.html', '/evidence-rules.js',
    '/data-safety/powerhouse-core-ui.js', '/data-safety/powerhouse-record-review.js',
    '/data-safety/powerhouse-evidence-v14.js', '/powerhouse/app.js', '/powerhouse/model.js',
    '/powerhouse/execution-v10.js', '/powerhouse/launchpad-model.js', '/powerhouse/launchpad-ui.js',
    '/powerhouse/planning.js', '/powerhouse/planning-ui.js', '/powerhouse/review-model.js',
    '/powerhouse/verification.js', '/powerhouse/verification-ui.js', '/powerhouse/workspace-v12.js',
    '/powerhouse/repair-session-model.js', '/powerhouse/repair-inspector-model.js',
    '/powerhouse/repair-board-model.js', '/powerhouse/repair-board-ui.js',
    '/powerhouse/command-plan-model.js', '/powerhouse/command-plan-ui.js',
    '/powerhouse/command-workspace-v13.js', '/powerhouse/recall.css',
    '/powerhouse/recall-ui.mjs', '/powerhouse/recall-model.mjs'
  ];
  const academy = [
    '/biology-academy/index.html', '/biology-academy/academy.css', '/biology-academy/academy.js',
    '/biology-academy/sim-engine.js', '/biology-academy/labs.js',
    '/biology-academy/journal-entry.js', '/biology-academy/content.js'
  ];
  const retestScripts = ['/evidence-rules.js', '/powerhouse/verification.js', '/powerhouse/repair-inspector-model.js'];
  assert.deepEqual(workbench.filter(path => !['no-cache', 'reload'].includes(requests.get(path))), []);
  assert.deepEqual([...academy, ...retestScripts].filter(path => requests.get(path) !== 'reload'), []);
  assert.equal(requests.get('/favicon.svg'), 'no-cache');
  // Include every installed asset so new modules and datasets cannot silently
  // fall back to a fresh HTTP response from the previous release.
  const unvalidated = [...requests].filter(([, mode]) => !['no-cache', 'reload'].includes(mode));
  assert.deepEqual(unvalidated.map(([path]) => path), []);
});

test('paper cache revision pins every bundled public file for both checkout line endings', async () => {
  const document = name => readFileSync(new URL('paper-analysis/' + name, publicRoot), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(document('index.html.txt'), document('index.html'));
  let cacheName;
  let requests;
  const handlers = startWorker({ open: async name => ({
    addAll: async assets => {
      if (name.startsWith('paper-observatory-public-')) {
        cacheName = name;
        requests = Array.from(assets);
      }
    }
  }) });
  await dispatch(handlers.install, {}, 'waitUntil');
  const manifest = {};
  assert.deepEqual(requests.map(request => new URL(request.url).pathname),
    paperFiles.map(file => '/paper-analysis/' + file));
  for (const request of requests) {
    const path = '.' + new URL(request.url).pathname;
    const lf = readFileSync(new URL(path, publicRoot), 'utf8').replace(/\r\n/g, '\n');
    const digests = [lf, lf.replace(/\n/g, '\r\n')].map(data => 'sha256-' + sha(data, 'base64'));
    assert.equal(request.integrity, Array.from(new Set(digests)).join(' '));
    assert.equal(request.cache, 'reload');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    manifest[path] = request.integrity;
  }
  assert.equal(cacheName, 'paper-observatory-public-' + sha(JSON.stringify(manifest), 'hex').slice(0, 16));
});

test('paper cache install failure propagates and private requests bypass the public cache', async () => {
  const matches = [];
  const handlers = startWorker({
    open: async name => ({ addAll: async () => {
      if (name.startsWith('paper-observatory-public-')) throw Error('paper download interrupted');
    } }),
    match: async (key, options) => {
      matches.push({ key, name: options.cacheName });
      return key.endsWith('index.html.txt') ? new Response('public shell') : undefined;
    }
  });
  await assert.rejects(dispatch(handlers.install, {}, 'waitUntil'), /paper download interrupted/);
  const get = path => dispatch(handlers.fetch, { request: new Request(origin + path) }, 'respondWith');
  for (const route of ['/paper-analysis/?share=1', '/paper-analysis/index.html']) {
    const document = await get(route);
    assert.equal(document.headers.get('Content-Type'), 'text/html; charset=utf-8');
    assert.equal(document.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(await document.text(), 'public shell');
  }
  assert.equal((await get('/paper-analysis/model.js')).status, 503);
  assert.equal(get('/biology-practice/'), undefined);
  assert.equal(get('/api/records'), undefined);
  assert.deepEqual(matches.map(match => match.key), ['/paper-analysis/index.html.txt', '/paper-analysis/index.html.txt', '/paper-analysis/model.js']);
  assert.ok(matches.every(match => match.name.startsWith('paper-observatory-public-')));
});

