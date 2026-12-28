import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';

test.use({ serviceWorkers: 'allow' });

test('a warm-cache offline upgrade replaces the workbench, Academy and retest rules together', async ({ page, context }) => {
  test.setTimeout(60_000); // Two full installs, activation and an offline read of every shell file.
  const publicDir = new URL('../../hosted-source/public/', import.meta.url);
  const read = path => readFileSync(new URL('.' + path, publicDir));
  const worker = read('/sw.js').toString('utf8');
  // Exercise the whole install list, including directory aliases and binary assets.
  const paths = JSON.parse(/^const ASSETS\s*=\s*(\[[\s\S]*?\]);/m.exec(worker)[1]);
  expect(paths).toContain('./index.html');
  const files = paths.map(path => {
    const url = new URL(path, 'https://test.invalid/');
    if (url.origin !== 'https://test.invalid' || url.search || url.hash) throw Error('Unexpected public asset: ' + path);
    return url.pathname;
  });
  const assets = new Map(files.map(path => [path, read(path.endsWith('/') ? path + 'index.html' : path)]));
  const digest = body => createHash('sha256').update(body).digest('hex');
  const paperFiles = new Set(readdirSync(new URL('paper-analysis/', publicDir), { withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => '/paper-analysis/' + entry.name));
  const current = files.map(path => digest(assets.get(path)));
  const old = '// fictional previous public asset';
  const currentCache = /^const CACHE='([^']+)';/m.exec(worker)[1];
  const previousCache = currentCache.replace(/^powerhouse-local-[0-9a-f]{16}/, 'powerhouse-local-fixture-previous');
  expect(previousCache).not.toBe(currentCache);
  const previousWorker = worker.replace(currentCache, previousCache);
  let previous = true;
  // Give the browser a real HTTP cache. Playwright request routing disables it.
  const server = createServer((req, res) => {
    const path = req.url;
    if (assets.has(path)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.end(previous ? old : assets.get(path));
    }
    if (path === '/sw.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(previous ? previousWorker : worker);
    }
    // The worker verifies these public assets during every installation.
    if (paperFiles.has(path)) return res.end(read(path));
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><title>Offline upgrade fixture</title>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let upgraded;
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    await page.goto(origin);
    // Send only digests back to the test runner. Text decoding would lose binary differences.
    const fingerprints = (client, name) => client.evaluate(async ({ paths, name }) => {
      const cache = name ? await caches.open(name) : null;
      return Promise.all(paths.map(async path => {
        const response = cache ? await cache.match(path) : await fetch(path);
        if (!response?.ok) return null;
        const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
        return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      }));
    }, { paths: files, name });
    // Warm the HTTP cache, install the previous worker, and verify its old cache.
    const previousFiles = files.map(() => digest(old));
    expect(await fingerprints(page)).toEqual(previousFiles);
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js'));
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    expect(await fingerprints(page, previousCache)).toEqual(previousFiles);
    // Use the browser's update lifecycle, including waiting while old clients remain.
    previous = false;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
    await page.close();
    await expect.poll(async () => {
      upgraded = await context.newPage();
      await upgraded.goto(origin);
      const ready = await upgraded.evaluate(async ({ oldName, newName }) => {
        const keys = await caches.keys();
        return Boolean(navigator.serviceWorker.controller) && keys.includes(newName) && !keys.includes(oldName);
      }, { oldName: previousCache, newName: currentCache });
      if (!ready) await upgraded.close();
      return ready;
    }, { timeout: 15_000 }).toBe(true);

    server.close();
    server.closeAllConnections();
    await upgraded.reload();
    const installed = await fingerprints(upgraded, currentCache);
    const offline = await fingerprints(upgraded);
    expect(files.filter((_, i) => installed[i] !== current[i] || offline[i] !== current[i]),
      'stale or missing shell assets after upgrade').toEqual([]);
  } finally {
    if (upgraded && !upgraded.isClosed()) await upgraded.close();
    if (server.listening) server.close();
    server.closeAllConnections();
  }
});
