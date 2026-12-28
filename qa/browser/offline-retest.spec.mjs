import { expect, test } from '@playwright/test';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';

test.use({ serviceWorkers: 'allow' });

test('a warm-cache offline upgrade replaces the workbench, Academy and retest rules together', async ({ page, context }) => {
  const files = [
    '/index.html', '/community-share.html', '/al-performance-command-centre.html', '/evidence-rules.js',
    '/data-safety/powerhouse-core-ui.js', '/data-safety/powerhouse-record-review.js',
    '/data-safety/powerhouse-evidence-v14.js', '/powerhouse/app.js', '/powerhouse/model.js',
    '/powerhouse/execution-v10.js', '/powerhouse/launchpad-model.js', '/powerhouse/launchpad-ui.js',
    '/powerhouse/planning.js', '/powerhouse/planning-ui.js', '/powerhouse/review-model.js',
    '/powerhouse/verification.js', '/powerhouse/verification-ui.js', '/powerhouse/workspace-v12.js',
    '/powerhouse/repair-session-model.js', '/powerhouse/repair-inspector-model.js',
    '/powerhouse/repair-board-model.js', '/powerhouse/repair-board-ui.js',
    '/powerhouse/command-plan-model.js', '/powerhouse/command-plan-ui.js',
    '/powerhouse/command-workspace-v13.js',
    '/biology-academy/index.html', '/biology-academy/academy.css', '/biology-academy/academy.js',
    '/biology-academy/sim-engine.js', '/biology-academy/labs.js',
    '/biology-academy/journal-entry.js', '/biology-academy/content.js'
  ];
  const publicDir = new URL('../../hosted-source/public/', import.meta.url);
  const read = path => readFileSync(new URL('.' + path, publicDir), 'utf8');
  const paperFiles = new Set(readdirSync(new URL('paper-analysis/', publicDir), { withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => '/paper-analysis/' + entry.name));
  const current = files.map(read);
  const old = '// fictional previous public asset';
  const worker = read('/sw.js');
  const currentCache = /^const CACHE='([^']+)';/m.exec(worker)[1];
  const previousCache = currentCache.replace(/^powerhouse-local-[0-9a-f]{16}/, 'powerhouse-local-fixture-previous');
  expect(previousCache).not.toBe(currentCache);
  const previousWorker = worker.replace(currentCache, previousCache);
  let previous = true;
  // Give the browser a real HTTP cache. Playwright request routing disables it.
  const server = createServer((req, res) => {
    const path = req.url;
    if (files.includes(path)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.end(previous ? old : current[files.indexOf(path)]);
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
    const readAssets = client => client.evaluate(paths =>
      Promise.all(paths.map(async path => (await fetch(path)).text())), files);
    // Warm the HTTP cache, install the previous worker, and verify its old cache.
    expect(await readAssets(page)).toEqual(files.map(() => old));
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js'));
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const cachedBefore = await page.evaluate(async ({ paths, cacheName }) => {
      const cache = await caches.open(cacheName);
      return Promise.all(paths.map(async path => (await cache.match(path))?.text()));
    }, { paths: files, cacheName: previousCache });
    expect(cachedBefore).toEqual(files.map(() => old));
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
    const installed = await upgraded.evaluate(async ({ paths, cacheName }) => {
      const cache = await caches.open(cacheName);
      return Promise.all(paths.map(async path => (await cache.match(path))?.text()));
    }, { paths: files, cacheName: currentCache });
    const offline = await readAssets(upgraded);
    expect(files.filter((_, i) => installed[i] !== current[i] || offline[i] !== current[i]),
      'stale or missing shell assets after upgrade').toEqual([]);
  } finally {
    if (upgraded && !upgraded.isClosed()) await upgraded.close();
    if (server.listening) server.close();
    server.closeAllConnections();
  }
});
