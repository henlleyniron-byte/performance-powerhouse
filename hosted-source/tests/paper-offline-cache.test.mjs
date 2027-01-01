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

function startWorker(caches, fetch) {
  const handlers = {};
  const self = {
    location: { origin },
    addEventListener(type, callback) { handlers[type] = callback; },
    clients: { claim: async () => {} }
  };
  vm.runInNewContext(worker, {
    self, caches, URL, Request, Response, fetch, AbortController, setTimeout, clearTimeout
  });
  return handlers;
}

function dispatch(handler, event, hook) {
  let response;
  handler({ ...event, [hook](pending) { response = pending; } });
  return response;
}

test('an upgrade revalidates the workbench and Resource Desk interface files together', async () => {
  const requests = new Map();
  const handlers = startWorker({ open: async name => ({
    addAll: async assets => {
      if (!name.startsWith('powerhouse-local-')) return;
      for (const asset of assets) {
        const request = typeof asset === 'string' ? new Request(new URL(asset, origin)) : asset;
        requests.set(new URL(request.url).pathname, request);
      }
    }
  }) });
  await dispatch(handlers.install, {}, 'waitUntil');

  // An ordinary request can reuse a fresh HTTP response from the previous version.
  const interfaceFiles = [
    '/resource-desk/', '/resource-desk/styles.css', '/resource-desk/app.js',
    '/index.html', '/al-performance-command-centre.html', '/evidence-rules.js',
    '/data-safety/powerhouse-core-ui.js', '/data-safety/powerhouse-record-review.js', '/powerhouse/app.js',
    '/powerhouse/execution-v10.js', '/powerhouse/launchpad-model.js', '/powerhouse/launchpad-ui.js',
    '/powerhouse/planning.js', '/powerhouse/planning-ui.js', '/powerhouse/review-model.js',
    '/powerhouse/verification-ui.js', '/powerhouse/workspace-v12.js'
  ];
  assert.deepEqual(interfaceFiles.filter(path => !['no-cache', 'reload'].includes(requests.get(path)?.cache)), []);
  // A response that followed an index.html redirect cannot serve an offline navigation.
  assert.equal(requests.has('/resource-desk/index.html'), false);
  assert.equal(requests.get('/resource-desk/').redirect, 'error');
  assert.equal(requests.get('/resource-desk/').credentials, 'omit');
});

test('online visits revalidate the Resource Desk UI and preserve explicit cache modes', async () => {
  const requests = [];
  const handlers = startWorker({}, async (request, options) => {
    requests.push([new URL(request.url).pathname, options.cache ?? request.cache]);
    const response = new Response('fixture', { headers: { 'Cache-Control': 'no-store' } });
    return Object.defineProperty(response, 'url', { value: request.url });
  });
  const get = (path, cache = 'default') => dispatch(handlers.fetch, {
    request: new Request(origin + path, { cache })
  }, 'respondWith');

  for (const path of ['/resource-desk/', '/resource-desk/index.html',
    '/resource-desk/styles.css', '/resource-desk/app.js']) {
    assert.equal((await get(path)).status, 200);
    assert.deepEqual(requests.pop(), [path, 'no-cache']);
  }
  await get('/resource-desk/app.js', 'no-store');
  await get('/resource-desk/styles.css', 'force-cache');
  await get('/resource-desk/catalogue.json');
  assert.equal(get('/api/records'), undefined);
  assert.deepEqual(requests, [
    ['/resource-desk/app.js', 'no-store'],
    ['/resource-desk/styles.css', 'force-cache'],
    ['/resource-desk/catalogue.json', 'default']
  ]);
});

test('offline Resource Desk URLs resolve to the same direct document', async () => {
  const lookups = [];
  const handlers = startWorker({
    match: async (key, options) => {
      const url = new URL(typeof key === 'string' ? key : key.url, origin);
      lookups.push([url.pathname + url.search, options.cacheName]);
      return url.pathname === '/resource-desk/' && !url.search ? new Response('catalogue') : undefined;
    }
  }, async () => { throw new Error('offline'); });
  for (const path of ['/resource-desk/', '/resource-desk/index.html', '/resource-desk/?share=1',
    '/resource-desk/index.html?offline=1']) {
    const request = new Request(origin + path);
    Object.defineProperty(request, 'mode', { value: 'navigate' });
    const response = await dispatch(handlers.fetch, { request }, 'respondWith');
    assert.equal(await response.text(), 'catalogue', path);
  }
  assert.ok(lookups.every(([, name]) => name.startsWith('powerhouse-local-')));
  const unknown = new Request(origin + '/resource-desk/missing.js');
  assert.equal((await dispatch(handlers.fetch, { request: unknown }, 'respondWith')).status, 503);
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

