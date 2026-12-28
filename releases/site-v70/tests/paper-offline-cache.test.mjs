import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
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

test('the assembled public shell includes every install asset and excludes private downloads', async () => {
  // Read the actual worker's install event, not a second hand-maintained URL list.
  // This test requires the assembled V70 export, rather than the sparse overlay.
  let shellRequests;
  const handlers = startWorker({ open: async name => ({
    addAll: async assets => {
      if (name.startsWith('powerhouse-local-')) shellRequests = Array.from(assets);
    }
  }) });
  await dispatch(handlers.install, {}, 'waitUntil');
  assert.ok(shellRequests?.length, 'the versioned public shell must declare assets');
  for (const asset of shellRequests) {
    const request = typeof asset === 'string' ? new Request(new URL(asset, origin)) : asset;
    const url = new URL(request.url);
    assert.equal(url.origin, origin, 'only the local public origin can be installed');
    assert.equal(url.search + url.hash, '');
    assert.ok(!/^\/(?:api|auth|oauth|signin|signout|biology-practice)(?:[/.]|$)/.test(url.pathname), 'private route in public cache');
    const relative = '.' + url.pathname;
    const file = new URL(relative + (url.pathname.endsWith('/') ? 'index.html' : ''), publicRoot);
    assert.ok(statSync(file).isFile(), 'missing shell asset: ' + url.pathname);
  }
  const excluded = [
    '/practical-lab/clinic/downloads/Practical_Mastery_V5_Complete.pdf',
    '/practical-lab/clinic/downloads/Practical_Mastery_V5_Model_Answers.pdf',
    '/practical-lab/clinic/downloads/Practical_Mastery_V5_Offline_Pack.zip',
    '/practical-lab/clinic/downloads/v4-source/00A_V4.0_Coverage_Completion_70_Cases.pdf',
    '/practical-lab/clinic/downloads/Practical_Mastery_V5_Student_Workbook.pdf',
  ];
  for (const pathname of excluded) {
    assert.throws(() => statSync(new URL('.' + pathname, publicRoot)), { code: 'ENOENT' });
    const response = await dispatch(handlers.fetch, { request: new Request(origin + pathname) }, 'respondWith');
    assert.equal(response.status, 410);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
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

