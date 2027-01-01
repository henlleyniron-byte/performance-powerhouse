import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const dom = process.env.DOM_QA_PACKAGE;
const check = (name, fn) => test(name, {skip: !dom}, fn);
const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const page = 'al-performance-command-centre.html';
const key = 'al_performance_powerhouse_v4';
const stored = JSON.stringify({
  version: 8, profileSetupComplete: true, profile: {name: 'Example Learner'},
  attempts: [], retests: [], ratings: {},
  dailyEntries: [{id: 'row-7', date: '2026-08-20', note: 'Fictional journal'}]
});

async function openPage(query = '', frame = '') {
  const {parseHTML} = await import(pathToFileURL(dom).href);
  const {document, Element, Event, MutationObserver} = parseHTML(read(page));
  const location = new URL('https://example.invalid/' + page + query);
  const navigate = (_, __, url) => { location.href = new URL(url, location.href).href; };
  const history = {pushState: navigate, replaceState: navigate};
  const reads = [], writes = [], timers = [], intervals = new Set();
  const events = document.createElement('div');
  function Option(label, value) {
    const node = document.createElement('option');
    node.textContent = label;
    node.value = value;
    return node;
  }
  const scope = vm.createContext({
    document, Element, Event, MutationObserver, Option, location, history, URL, URLSearchParams, navigator: {},
    addEventListener: events.addEventListener.bind(events), scrollTo() {},
    matchMedia: () => ({matches: false, addEventListener() {}}),
    setInterval(fn) { intervals.add(fn); return fn; },
    clearInterval(fn) { intervals.delete(fn); },
    setTimeout(fn) { timers.push(fn); }, clearTimeout() {},
    localStorage: {
      getItem(k) { reads.push(k); return k === key ? stored : null; },
      setItem(k) { writes.push(k); }, removeItem(k) { writes.push(k); }
    }
  });
  scope.window = scope;
  scope.top = scope.parent = frame ? {location: {href: frame}} : scope;
  // Linkedom exposes a read-only select.value, including for dynamic controls.
  const select = Object.getPrototypeOf(document.createElement('select'));
  if (!Object.getOwnPropertyDescriptor(select, 'value')?.set) {
    Object.defineProperty(select, 'value', {configurable: true,
      get() { return this.getAttribute('value') || ''; },
      set(value) { this.setAttribute('value', value); }});
  }
  for (const form of document.querySelectorAll('form')) form.reset = () => {};
  for (const d of document.querySelectorAll('dialog')) {
    d.showModal = () => d.setAttribute('open', '');
    d.close = () => d.removeAttribute('open');
  }
  // Linkedom parses scripts but does not execute them. Run the real classic
  // scripts in the same realm, including each replacement made by the loader.
  function execute(node) {
    const file = node.getAttribute('src');
    const program = file ? read(new URL(file, location).pathname.slice(1)) : node.textContent;
    return vm.runInContext(program, scope, {filename: file || page});
  }
  const scripts = [...document.querySelectorAll('script')];
  for (const node of scripts) {
    const replace = node.replaceWith.bind(node);
    node.replaceWith = active => {
      replace(active);
      execute(active);
      active.onload?.();
    };
  }
  for (const node of scripts) {
    if (!node.getAttribute('type')) await execute(node);
  }
  await new Promise(resolve => setImmediate(resolve));
  for (const fn of timers) fn();
  return {
    document, history, location, reads, writes, intervals,
    find: id => document.getElementById(id),
    send: name => events.dispatchEvent(new Event(name))
  };
}

function hidden(ui) {
  assert.equal(/Fictional journal|Example Learner|Private draft/.test(ui.document.body.textContent), false);
  assert.equal(ui.find('daily-history-body'), null);
  assert.equal(ui.find('data-dialog'), null);
  assert.equal(ui.find('attempt-dialog'), null);
  assert.equal(ui.document.querySelector('dialog[open]'), null);
  assert.equal(ui.find('share-safe-view').hidden, false);
  assert.equal(ui.document.body.classList.contains('command-pending'), false);
}

check('a shared Command Centre launch never opens the ledger, even with a log request', async () => {
  for (const args of [['?share=1&log=1#daily'], ['?share=0&share=%31'], ['', 'https://example.invalid/?share=1'], ['', 'inaccessible']]) {
    const ui = await openPage(...args);
    assert.deepEqual(ui.reads, []);
    assert.deepEqual(ui.writes, []);
    hidden(ui);
  }
});

check('hiding detaches daily history, then restores the same unsaved controls', async () => {
  const ui = await openPage('#daily');
  const field = ui.find('daily-note');
  assert.match(ui.find('daily-history-body').textContent, /Fictional journal/);
  assert.match(ui.find('identity-line').textContent, /Example Learner/);
  field.value = 'Private draft';
  ui.find('share-safe-btn').click();
  hidden(ui);
  ui.find('share-safe-return').click();
  assert.equal(ui.find('daily-note'), field);
  assert.equal(field.value, 'Private draft');
  assert.match(ui.find('daily-history-body').textContent, /Fictional journal/);
  assert.deepEqual(ui.writes, []);
});

check('history changes hide open dialogs and keep drafts out of a shared view', async () => {
  const ui = await openPage('?log=1');
  const dialog = ui.find('attempt-dialog');
  assert.ok(dialog.hasAttribute('open'));
  const input = ui.find('attempt-note');
  input.value = 'Private draft';
  ui.history.pushState(null, '', '?share=0&share=1');
  hidden(ui);
  ui.find('share-safe-return').click();
  assert.equal(ui.location.search, '');
  assert.equal(ui.find('attempt-note'), input);
  assert.ok(dialog.hasAttribute('open'));
  assert.equal(input.value, 'Private draft');
  for (const event of ['popstate', 'pageshow']) {
    ui.location.search = '?share=1';
    ui.send(event);
    hidden(ui);
    ui.history.replaceState(null, '', '?share=0');
    assert.equal(ui.find('attempt-note'), input);
  }
  assert.deepEqual(ui.writes, []);
});

check('late controls stay hidden and the focus timer returns paused', async () => {
  const ui = await openPage();
  ui.find('start-focus-btn').click();
  ui.find('timer-toggle').click();
  assert.equal(ui.intervals.size, 1);
  ui.history.replaceState(null, '', '?share=1');
  assert.equal(ui.intervals.size, 0);
  const control = ui.document.createElement('button');
  control.textContent = 'Private draft';
  ui.document.body.append(control);
  await new Promise(resolve => setImmediate(resolve));
  hidden(ui);
  assert.equal(control.isConnected, false);
  ui.find('share-safe-return').click();
  assert.ok(control.isConnected);
  assert.ok(ui.find('timer-dialog').hasAttribute('open'));
  assert.equal(ui.find('timer-toggle').textContent, 'Start');
  assert.deepEqual(ui.writes, []);
});
