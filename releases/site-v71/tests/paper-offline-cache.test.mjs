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
  vm.runInNewContext(worker, { self, caches, URL, Request, Response, fetch, AbortController, setTimeout, clearTimeout });
  return handlers;
}

function dispatch(handler, event, hook) {
  let response;
  handler({ ...event, [hook](pending) { response = pending; } });
  return response;
}

async function installedShell() {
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
  return requests;
}

test('a workbench upgrade revalidates the retest desk, planner and private review together', async () => {
  const requests = await installedShell();
  // An ordinary request can reuse a fresh HTTP response from the previous version.
  const workbench = [
    '/index.html', '/evidence-rules.js',
    '/data-safety/powerhouse-core-ui.js', '/data-safety/powerhouse-evidence-v14.js',
    '/data-safety/powerhouse-record-review.js', '/powerhouse/app.js',
    '/powerhouse/execution-v10.js', '/powerhouse/launchpad-model.js', '/powerhouse/launchpad-ui.js',
    '/powerhouse/planning.js', '/powerhouse/planning-ui.js', '/powerhouse/review-model.js',
    '/powerhouse/workspace-v12.js'
  ];
  assert.equal(requests.get('/al-performance-command-centre.html'), 'no-store');
  assert.equal(requests.get(verificationUI), 'no-store');
  assert.deepEqual(workbench.filter(path => !['no-cache', 'reload'].includes(requests.get(path))), []);
});

test('a first offline recovery needs the page and script even if neither was visited', async () => {
  const files = await installedShell();
  for (const file of ['recovery.html', 'recovery.js']) {
    assert.equal(files.get('/study-library/' + file), 'no-store', file);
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

test('an upgrade serves installed recovery files even if an earlier HTTP response is fresh', async () => {
  const seen = [];
  const handlers = startWorker({
    match: async (key, {cacheName}) => {
      seen.push(key);
      assert.ok(cacheName.startsWith('powerhouse-local-'));
      return new Response('installed ' + key);
    }
  }, async () => new Response('previous script'));
  const request = (path, method = 'GET') => dispatch(handlers.fetch,
    {request: new Request(new URL(path, origin), {method})}, 'respondWith');
  for (const file of ['recovery.html', 'recovery.js']) {
    const path = '/study-library/' + file;
    for (const query of ['', '?share=0&share=1']) {
      const reply = await request(path + query);
      assert.equal(await reply.text(), 'installed ' + path);
    }
  }
  assert.deepEqual(seen, [
    '/study-library/recovery.html', '/study-library/recovery.html',
    '/study-library/recovery.js', '/study-library/recovery.js'
  ]);
  assert.equal(request('/study-library/recovery.html', 'POST'), undefined);
  assert.equal(request('/api/study-library/recovery.js'), undefined);
  assert.equal(request('https://other.invalid/study-library/recovery.js'), undefined);
});

test('evicted recovery assets bypass the old HTTP cache or return an offline notice', async () => {
  const reads = [];
  const handlers = startWorker({match: async () => undefined}, async request => {
    reads.push([request.url, request.cache]);
    if (reads.length > 1) throw Error('offline');
    return new Response('new script');
  });
  const url = origin + '/study-library/recovery.js';
  const get = () => dispatch(handlers.fetch,
    {request: new Request(url + '?visit=1')}, 'respondWith');
  assert.equal(await (await get()).text(), 'new script');
  const unavailable = await get();
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
  assert.deepEqual(reads, [[url, 'no-store'], [url, 'no-store']]);
});

test('the library installs its confirmation with both public controls and never reuses an old script', async () => {
  const shell = await installedShell();
  const seen = [];
  const handlers = startWorker({
    match: async (key, {cacheName}) => {
      assert.ok(cacheName.startsWith('powerhouse-local-'));
      seen.push(key);
      return new Response('installed ' + key);
    }
  }, async () => new Response('old control'));
  const request = (path, method = 'GET') => dispatch(handlers.fetch,
    {request: new Request(new URL(path, origin), {method})}, 'respondWith');
  for (const file of ['index.html', 'app.js', 'styles.css']) {
    const key = '/study-library/' + file;
    assert.equal(shell.get(key), 'no-store');
    assert.equal(await (await request(key + '?share=1')).text(), 'installed ' + key);
  }
  assert.equal(await (await request('/study-library/?view=practice')).text(),
    'installed /study-library/index.html');
  assert.equal(request('/study-library/app.js', 'POST'), undefined);
  assert.equal(request('https://other.invalid/study-library/app.js'), undefined);
  assert.equal(request('/api/study-library/app.js'), undefined);
  assert.equal(seen.length, 4);
});

test('a missing removal script gives a reconnect message or fetches fresh public bytes', async () => {
  const reads = [];
  const handlers = startWorker({match: async () => undefined}, async request => {
    reads.push([request.url, request.cache, request.credentials, request.redirect]);
    if (reads.length === 1) throw Error('offline');
    return new Response('new control');
  });
  const url = origin + '/study-library/app.js';
  const get = () => dispatch(handlers.fetch,
    {request: new Request(url + '?view=practice')}, 'respondWith');
  const missing = await get();
  assert.equal(missing.status, 503);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
  assert.equal(await (await get()).text(), 'new control');
  assert.deepEqual(reads, Array(2).fill([url, 'no-store', 'omit', 'error']));
});

const commandPage = '/al-performance-command-centre.html';
const verificationUI = '/powerhouse/verification-ui.js';
const pinnedFiles = [
  commandPage, verificationUI, '/study-library/index.html', '/study-library/recovery.html',
  '/study-library/app.js', '/study-library/recovery.js', '/study-library/styles.css'
];

function checkPinnedRequest(request, path) {
  assert.equal(request.url, origin + path);
  assert.equal(request.credentials, 'omit');
  assert.equal(request.cache, 'no-store');
  assert.equal(request.mode, 'same-origin');
  assert.equal(request.redirect, path.endsWith('.html') ? 'follow' : 'error');
  const text = readFileSync(new URL(path.slice(1), publicRoot), 'utf8').replace(/\r\n/g, '\n');
  const pins = [text, text.replace(/\n/g, '\r\n')].map(body => 'sha256-' + sha(body, 'base64'));
  assert.deepEqual(request.integrity.split(' '), pins, path);
}

test('the installed verification desk survives a server returning outdated recovery controls', async () => {
  const reads = [];
  const handlers = startWorker({
    match: async (path, { cacheName }) => {
      assert.ok(cacheName.startsWith('powerhouse-local-'));
      reads.push(path);
      return new Response('installed verification controls');
    }
  }, async () => new Response('earlier script', {status:200}));
  for (const suffix of ['', '?share=1']) {
    const request = new Request(origin + verificationUI + suffix);
    const reply = await dispatch(handlers.fetch, {request}, 'respondWith');
    assert.equal(await reply.text(), 'installed verification controls');
  }
  assert.deepEqual(reads, [verificationUI, verificationUI]);
});

test('install pins verification, Command Centre and library controls with redirects only for HTML', async () => {
  const requests = new Map();
  const handlers = startWorker({open: async () => ({
    addAll: async assets => {
      for (const r of assets) {
        if (typeof r !== 'string') requests.set(new URL(r.url).pathname, r);
      }
    }
  })});
  await dispatch(handlers.install, {}, 'waitUntil');
  for (const path of pinnedFiles) {
    checkPinnedRequest(requests.get(path), path);
  }
});

test('an evicted control requires the same bytes and reports a rejected fetch without caching it', async () => {
  const reads = [];
  const handlers = startWorker({match: async () => undefined}, async request => {
    reads.push(request);
    throw new TypeError('Integrity check failed');
  });
  for (const path of pinnedFiles) {
    const request = new Request(origin + path + '?share=1');
    const reply = await dispatch(handlers.fetch, {request}, 'respondWith');
    assert.equal(reply.status, 503);
    assert.equal(reply.headers.get('cache-control'), 'no-store');
    if (path === verificationUI) assert.match(await reply.text(), /verification/i);
    checkPinnedRequest(reads.at(-1), path);
  }
  assert.equal(reads.length, pinnedFiles.length);
});

test('redirected pages stay at the requested share URL on cache hits and misses', async () => {
  for (const hit of [true, false]) {
    const reads = [];
    function redirected() {
      const response = new Response('verified page', {headers:{'Content-Security-Policy':"default-src 'self'"}});
      Object.defineProperty(response, 'redirected', {value:true});
      return response;
    }
    const handlers = startWorker({
      match: async path => {
        reads.push(path);
        if (hit) return redirected();
      }
    }, async request => {
      assert.equal(request.url, origin + reads.at(-1));
      assert.equal(request.credentials, 'omit');
      assert.equal(request.mode, 'same-origin');
      assert.equal(request.redirect, 'follow');
      assert.match(request.integrity, /^sha256-/);
      return redirected();
    });
    for (const path of [
      '/study-library/', '/study-library/index.html', '/study-library/recovery', '/study-library/recovery.html',
      '/al-performance-command-centre', commandPage
    ]) {
      const request = new Request(origin + path + '?share=0&view=practice&share=1');
      const response = await dispatch(handlers.fetch, {request}, 'respondWith');
      assert.equal(response.redirected, false);
      assert.equal(response.url, '');
      assert.equal(response.headers.get('Content-Security-Policy'), "default-src 'self'");
      assert.equal(await response.text(), 'verified page');
    }
    assert.deepEqual(reads, [
      '/study-library/index.html', '/study-library/index.html',
      '/study-library/recovery.html', '/study-library/recovery.html', commandPage, commandPage
    ]);
  }
});
