import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dom = process.env.DOM_QA_PACKAGE;
const domTest = (name, fn) => test(name, { skip: !dom }, fn);
const KEY = 'alpp_verification_chains_v7';

async function mountVerification({ search = '' } = {}) {
  const { parseHTML } = await import(pathToFileURL(dom).href);
  const { window } = parseHTML('<html><body><button id="share-safe-btn">Share-safe</button><section id="panel-repairs"></section></body></html>');
  const document = window.document;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLElement.prototype.focus = () => {};
  Object.defineProperty(window.HTMLSelectElement.prototype, 'value', {
    configurable: true,
    get() { return this.querySelector('option[selected]')?.value || this.querySelector('option')?.value || ''; },
    set(value) {
      for (const option of this.querySelectorAll('option')) {
        if (option.value === String(value)) option.setAttribute('selected', '');
        else option.removeAttribute('selected');
      }
    },
  });
  const legacy = JSON.stringify({
    a: { originalId: 'a', skill: 'Saved skill', diagnosis: 'Saved diagnosis', repair: 'Saved repair', markingSource: 'Scheme' },
  });
  const extra = new Map();
  let writes = 0;
  const localStorage = {
    getItem: (k) => (k === KEY ? legacy : extra.get(k) ?? null),
    setItem(k, v) { writes += 1; extra.set(k, v); },
    keys: () => [KEY, ...extra.keys()],
    removeItem: (k) => extra.delete(k),
  };
  class FormDataFixture {
    constructor(form) {
      return new Map([...form.querySelectorAll('[name]')].filter((c) => c.type !== 'checkbox' || c.checked || c.hasAttribute('checked')).map((c) => [c.name || c.getAttribute('name'), c.value || '']));
    }
  }
  const location = { search };
  const context = vm.createContext({
    window, document, location, URLSearchParams, localStorage, FormData: FormDataFixture,
    Event: window.Event, Blob, URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    setTimeout: (fn, delay) => (delay === 0 ? setTimeout(fn, 0) : 1),
    confirm: () => true, shareSafeMode: false, PowerhouseUpgrade: {},
    state: { attempts: [{ id: 'a', question: 'Synthetic source Q1', date: '2026-10-01', subject: 'biology', earned: 2, total: 5, guesses: 0, unaided: true }] },
    todayISO: () => '2026-10-19', navigate() {},
  });
  window.PowerhouseUpgrade = context.PowerhouseUpgrade;
  for (const file of ['public/data-safety/safe-store.js', 'public/powerhouse/verification.js', 'public/powerhouse/verification-ui.js']) {
    vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file });
  }
  return { window, document, context, location, get writes() { return writes; } };
}

domTest('Verification desk respects multi-parameter ?share=0&share=1 URLs and hides private forms without writes', async () => {
  const q = await mountVerification({ search: '?keep=1&share=0&share=1' });
  assert.equal(q.document.querySelector('#v7-form'), null);
  assert.match(q.document.querySelector('#v7-verification').textContent, /Share-safe mode/);
  assert.equal(q.window.PowerhouseVerificationDesk.open('a'), false);
  assert.equal(q.writes, 0);
});

domTest('Verification desk reacts synchronously to powerhouse-share-state transitions and restores unsaved drafts', async () => {
  const q = await mountVerification({ search: '' });
  assert.equal(q.window.PowerhouseVerificationDesk.open('a'), true);
  const skill = q.document.querySelector('[name="skill"]');
  skill.value = 'Unsaved draft across programmatic share transition';
  skill.dispatchEvent(new q.window.Event('input', { bubbles: true }));

  // Enter Share-safe programmatically via location + event (no click on #share-safe-btn)
  q.location.search = '?share=0&share=1';
  q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));
  assert.equal(q.document.querySelector('#v7-form'), null);
  assert.match(q.document.querySelector('#v7-verification').textContent, /Share-safe mode/);

  // Return to private via event -> exact unsaved draft returns with zero storage writes
  q.location.search = '';
  q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));
  assert.equal(q.document.querySelector('[name="skill"]').value, 'Unsaved draft across programmatic share transition');
  assert.equal(q.writes, 0);
});

domTest('Biology Academy preserves share=1 across multi-parameter ?share=0&share=1 and conceals private handoff actions', async () => {
  const { parseHTML } = await import(pathToFileURL(dom).href);
  const read = (f) => readFile(new URL('../public/biology-academy/' + f, import.meta.url), 'utf8');
  const { document, window } = parseHTML(await read('index.html'));
  const location = new URL('https://example.test/biology-academy/?share=0&share=1');
  const context = vm.createContext({ document, window, location, URL, URLSearchParams, history: { pushState() {} } });
  for (const file of ['content.js', 'sim-engine.js', 'labs.js', 'academy.js']) {
    vm.runInContext(await read(file), context, { filename: file });
  }
  const dests = [...document.querySelectorAll('[data-academy-destination]')];
  assert.ok(dests.length >= 2);
  assert.ok(dests.every((a) => new URL(a.href).searchParams.get('share') === '1'));
  const privatePanels = [...document.querySelectorAll('[data-academy-private-handoff]')];
  assert.ok(privatePanels.length >= 2);
  assert.ok(privatePanels.every((n) => n.hidden === true));
});

test('Biology Journal enforces multi-param share guard, aligned due-retest filtering, and 24-72h loop helpers; sw.js caches new Academy assets safely', async () => {
  const journal = await readFile(new URL('../app/biology-practice/Journal.tsx', import.meta.url), 'utf8');
  assert.match(journal, /searchParams\.getAll\("share"\)\.includes\("1"\)/);
  assert.doesNotMatch(journal, /searchParams\.get\("share"\)\s*===\s*"1"/);
  assert.match(journal, /"due-retests": \["retest-due", "retest-overdue"\]/);
  assert.match(journal, /"unfinished-retests": \["retest-draft"\]/);
  assert.match(journal, /dueAndRepairSummary\?\.attention\.filter/);
  assert.match(journal, /if \(followUpIds && !followUpIds\.has\(id\)\) return false/);
  assert.match(journal, /retestWindow/);
  assert.match(journal, /Attempt to delayed retest progress/);

  const sw = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('"./biology-academy/sim-engine.js"'));
  assert.ok(sw.includes('"./biology-academy/labs.js"'));
  assert.match(sw, /\/\^\\\/biology-practice/);
  assert.ok(sw.includes('WITHHELD_DOWNLOADS'));
});

test('Launchpad UI exits safely without throwing when Share-safe detaches #panel-command before boot completes', async () => {
  const src = await readFile(new URL('../public/powerhouse/launchpad-ui.js', import.meta.url), 'utf8');
  const ctx = vm.createContext({
    PowerhouseLaunchpad: { read: () => ({ errors: [] }), queue: () => [], KEYS: {} },
    escapeHTML: (v) => String(v),
    document: { getElementById: () => null },
    window: { addEventListener() {} },
  });
  assert.doesNotThrow(() => vm.runInContext(src, ctx, { filename: 'launchpad-ui.js' }));
});

test('Codebase-wide Share-safe invariant: zero files in public/ or app/ use single-value .get("share") instead of .getAll("share")', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const offenders = [];
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (/\.(js|mjs|ts|tsx|html)$/.test(name)) {
        const text = readFileSync(full, 'utf8');
        if (/\.get\(\s*['"]share['"]\s*\)/.test(text)) offenders.push(full);
      }
    }
  }
  walk(join(root, 'public'));
  walk(join(root, 'app'));
  assert.deepEqual(offenders, [], `Found single-value .get('share') bypass risk in: ${offenders.join(', ')}`);
});
