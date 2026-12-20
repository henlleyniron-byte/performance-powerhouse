import { expect, test } from '@playwright/test';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';

test.use({ serviceWorkers: 'allow' });

test('an offline upgrade replaces warm copies of all three retest scripts', async ({ page }) => {
  const files = ['/evidence-rules.js', '/powerhouse/verification.js', '/powerhouse/repair-inspector-model.js'];
  const publicDir = new URL('../../hosted-source/public/', import.meta.url);
  const read = path => readFileSync(new URL('.' + path, publicDir), 'utf8');
  const paperFiles = new Set(readdirSync(new URL('paper-analysis/', publicDir), { withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => '/paper-analysis/' + entry.name));
  const current = files.map(read);
  const old = '// fictional previous retest rules';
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
      return res.end(read(path));
    }
    // The worker verifies these public assets during every installation.
    if (paperFiles.has(path)) return res.end(read(path));
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><title>Offline retest fixture</title>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await page.goto('http://127.0.0.1:' + server.address().port);
    const readScripts = () => page.evaluate(paths =>
      Promise.all(paths.map(async path => (await fetch(path)).text())), files);
    expect(await readScripts()).toEqual(files.map(() => old));
    previous = false;
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js'));
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    server.close();
    server.closeAllConnections();
    const installed = await page.evaluate(paths =>
      Promise.all(paths.map(async path => (await caches.match(path))?.text())), files);
    const offline = await readScripts();
    expect(files.filter((_, i) => installed[i] !== current[i] || offline[i] !== current[i]),
      'stale or missing retest scripts').toEqual([]);
  } finally {
    if (server.listening) server.close();
    server.closeAllConnections();
  }
});
