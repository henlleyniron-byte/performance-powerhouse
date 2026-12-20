import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const html = readFileSync('public/index.html', 'utf8');
const packagePath = process.env.DOM_QA_PACKAGE;
const domTest = (name, fn) => test(name, { skip: !packagePath }, fn);
const bootstrap = html.match(/<head><script>([\s\S]*?)<\/script>/)?.[1];
const coreGate = html.match(/<script src="\/data-safety\/compatible-read\.js"><\/script><script src="\/data-safety\/safe-store\.js"><\/script><script>([\s\S]*?)<\/script>/)?.[1];
const transition = html.match(/<script type="application\/x-powerhouse-private" id="private-dashboard-inline">([\s\S]*?)<\/script>/)?.[1];
const transitionStart = transition?.indexOf('let shareSafeMode = false;') ?? -1;
const transitionEnd = transition?.indexOf('\nfunction diagnosisHint(subject)', transitionStart) ?? -1;
assert.ok(bootstrap && coreGate && transitionStart >= 0 && transitionEnd > transitionStart, 'Share-safe bootstrap, guarded store, and dashboard privacy code exist');

function fixtureContext({ search = '', embedded = false, parentCrossOrigin = false, document = { documentElement: { classList: { add() {} } } } } = {}) {
  const counters = { reads: [], writes: [], removes: [], keys: 0, fetches: 0, storeOpens: 0 };
  const values = new Map([['al_performance_powerhouse_v4', 'private sentinel record']]);
  const storage = {
    get length() { return values.size; },
    getItem(key) { counters.reads.push(key); return values.get(key) ?? null; },
    setItem(key, value) { counters.writes.push(key); values.set(key, String(value)); },
    removeItem(key) { counters.removes.push(key); values.delete(key); },
    key(index) { counters.keys += 1; return [...values.keys()][index] ?? null; },
    clear() { values.clear(); }
  };
  const context = {
    localStorage: storage,
    location: { search },
    URL,
    URLSearchParams,
    DOMException,
    document,
    fetch() { counters.fetches += 1; return Promise.resolve(new Response('private response')); },
    TrinityStore: { open(adapter, key, options) { counters.storeOpens += 1; adapter.getItem(key); for (const fallback of options.fallbacks) adapter.getItem(fallback); return { readOnly: false }; } }
  };
  context.window = context;
  context.top = embedded ? {} : context;
  if (embedded) {
    Object.defineProperty(context.top, 'location', { get() { if (parentCrossOrigin) throw new Error('cross-origin'); return { href: 'https://fixture.example/?share=1' }; } });
    context.parent = context.top;
  } else context.parent = context;
  vm.createContext(context);
  vm.runInContext(bootstrap, context, { filename: 'share-safe-head-bootstrap.js' });
  return { context, counters, values, storage, document };
}

test('cold duplicate Share-safe query blocks storage, CoreStore fallback reads, and private API fetch before initialization', async () => {
  const q = fixtureContext({ search: '?share=0&share=1' });
  vm.runInContext(coreGate, q.context, { filename: 'guarded-core-store.js' });
  assert.equal(q.context.__POWERHOUSE_SHARE_BOOT__, true);
  assert.equal(q.context.__POWERHOUSE_SHARE_SAFE__, true);
  assert.equal(q.counters.storeOpens, 0, 'private CoreStore and same-origin legacy fallback scan must not start');
  assert.deepEqual(q.counters.reads, []);
  assert.deepEqual(q.counters.writes, []);
  assert.deepEqual(q.counters.removes, []);
  assert.equal(q.counters.keys, 0);
  assert.equal(vm.runInContext("localStorage.getItem('al_performance_powerhouse_v4')", q.context), null);
  vm.runInContext("localStorage.setItem('al_performance_powerhouse_v4', 'shared attempt')", q.context);
  vm.runInContext("localStorage.removeItem('al_performance_powerhouse_v4')", q.context);
  assert.deepEqual(q.counters.reads, []);
  assert.deepEqual(q.counters.writes, []);
  assert.deepEqual(q.counters.removes, []);
  await assert.rejects(vm.runInContext("fetch('/api/powerhouse')", q.context), { name: 'AbortError' });
  assert.equal(q.counters.fetches, 0, 'no academic API request reaches native fetch');
  assert.equal(q.context.PowerhouseCoreStore.readOnly, true);
  assert.match(html, /if \(!globalThis\.__POWERHOUSE_SHARE_BOOT__\)\s*\{\s*\(async \(\) =>/);
  assert.match(html, /id="private-dashboard-inline"/);
  assert.match(html, /data-private-src="\.\/powerhouse\/app\.js"/);
});

test('cold shared embedding fails closed when the outer frame cannot be inspected', () => {
  const q = fixtureContext({ embedded: true, parentCrossOrigin: true });
  assert.equal(q.context.__POWERHOUSE_SHARE_BOOT__, true);
  assert.equal(q.counters.reads.length, 0);
  assert.equal(q.counters.fetches, 0);
});

test('ordinary private boot retains the existing same-origin migration fallback behavior', () => {
  const q = fixtureContext({ search: '?share=0' });
  vm.runInContext(coreGate, q.context, { filename: 'guarded-core-store.js' });
  assert.equal(q.context.__POWERHOUSE_SHARE_BOOT__, false);
  assert.equal(q.counters.storeOpens, 1);
  assert.deepEqual(q.counters.reads.slice(0, 5), [
    'al_performance_powerhouse_v4',
    'al_performance_powerhouse_v3',
    'al_performance_command_centre_v6',
    'al_performance_command_centre_v5',
    'al_performance_command_centre_v4'
  ]);
});

domTest('warm Share-safe history and toggle remove private nodes from the live DOM and restore the exact same draft', async () => {
  const { parseHTML } = await import(pathToFileURL(packagePath).href);
  const { window } = parseHTML('<html><body><section id="share-safe-view" aria-hidden="true"><a href="./" id="share-safe-return">Return private</a></section><header id="private-header"><span id="identity-line">Henlley</span></header><main id="private-main"><p id="private-record">Synthetic private marked answer sentinel</p><textarea id="attempt-draft">Unsubmitted essay draft sentinel</textarea><dialog id="data-dialog"></dialog></main><button id="share-safe-btn">Share</button></body></html>');
  const location = { search: '', get href() { return 'https://fixture.example/' + this.search; } };
  const counters = { reads: [], writes: [], removes: [], fetches: 0 };
  const saved = new Map([['al_performance_powerhouse_v4', 'unchanged raw private record']]);
  const storage = {
    get length() { return saved.size; },
    getItem(key) { counters.reads.push(key); return saved.get(key) ?? null; },
    setItem(key, value) { counters.writes.push(key); saved.set(key, String(value)); },
    removeItem(key) { counters.removes.push(key); saved.delete(key); },
    key() { return null; }
  };
  const context = {
    document: window.document,
    location,
    URL,
    URLSearchParams,
    DOMException,
    Event: window.Event,
    localStorage: storage,
    fetch() { counters.fetches += 1; return Promise.resolve(new Response('ok')); },
    history: {
      pushState(_state, _title, url) { location.search = new URL(url, 'https://fixture.example/').search; },
      replaceState(_state, _title, url) { location.search = new URL(url, 'https://fixture.example/').search; }
    },
    state: { profile: { name: 'Synthetic owner' } },
    profileDisplayLine: () => 'private profile',
    showLastPaper() {}, refreshAll() {}, toast() {}, clearInterval() {},
    addEventListener() {}
  };
  context.window = context;
  context.top = context;
  context.parent = context;
  context.$ = id => context.document.getElementById(id);
  vm.createContext(context);
  vm.runInContext(bootstrap, context);
  vm.runInContext('let timerHandle = null; let timerDeadline = null;', context);
  vm.runInContext(transition.slice(transitionStart, transitionEnd), context, { filename: 'dashboard-share-toggle.js' });

  const transitions = [];
  context.document.addEventListener('powerhouse-share-state', () => {
    transitions.push({
      shared: context.__POWERHOUSE_SHARE_SAFE__,
      draftAttached: Boolean(context.document.getElementById('attempt-draft'))
    });
  });
  const draft = context.document.getElementById('attempt-draft');
  const before = [...saved.entries()];
  assert.equal(draft.value, 'Unsubmitted essay draft sentinel');
  context.history.pushState({}, '', '/?share=0&share=1');
  assert.equal(context.__POWERHOUSE_SHARE_SAFE__, true);
  assert.equal(context.document.getElementById('private-record'), null);
  assert.equal(context.document.querySelector('#attempt-draft'), null);
  assert.doesNotMatch(context.document.body.textContent, /Synthetic private marked answer sentinel|Unsubmitted essay draft sentinel/);
  assert.equal(context.document.getElementById('share-safe-view').getAttribute('aria-hidden'), 'false');
  context.localStorage.setItem('al_performance_powerhouse_v4', 'blocked save');
  await assert.rejects(vm.runInContext("fetch('/api/powerhouse')", context), { name: 'AbortError' });
  assert.deepEqual(counters.writes, []);
  assert.equal(counters.fetches, 0);

  context.history.replaceState({}, '', '/');
  assert.equal(context.__POWERHOUSE_SHARE_SAFE__, false);
  assert.equal(context.document.getElementById('private-record').textContent, 'Synthetic private marked answer sentinel');
  assert.equal(context.document.getElementById('attempt-draft').value, 'Unsubmitted essay draft sentinel');
  assert.equal(context.document.getElementById('share-safe-view').getAttribute('aria-hidden'), 'true');
  assert.deepEqual([...saved.entries()], before, 'private records remain byte-for-byte unchanged during the round trip');

  vm.runInContext('toggleShareSafe()', context);
  assert.equal(context.document.getElementById('private-record'), null);
  const link = context.document.getElementById('share-safe-return');
  const click = new window.Event('click', { bubbles: true, cancelable: true });
  link.dispatchEvent(click);
  assert.equal(click.defaultPrevented, true);
  assert.equal(context.document.getElementById('attempt-draft').value, 'Unsubmitted essay draft sentinel');
  context.history.pushState({}, '', '/?keep=1&share=0&share=1');
  assert.equal(context.document.getElementById('attempt-draft'), null);
  link.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  assert.equal(context.location.search, '?keep=1');
  assert.equal(context.document.getElementById('attempt-draft'), draft);
  assert.deepEqual(transitions, [true, false, true, false, true, false].map(shared => ({
    shared,
    draftAttached: true
  })));
  assert.deepEqual([...saved.entries()], before);
});
