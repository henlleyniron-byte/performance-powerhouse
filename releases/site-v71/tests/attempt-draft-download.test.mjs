import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const key = 'alpp_attempt_draft_v14';
const original = ' \n' + JSON.stringify({
  schema: 'powerhouse-attempt-draft-v1',
  fields: { 'attempt-question': 'Fictional question Δ' }
}) + '\n';

// Exercise the exported recovery script and its real store without a browser.
function mount(raw = original) {
  const values = new Map([[key, raw]]);
  const jobs = new Map(), downloads = [], revoked = [], prompts = [];
  const field = {
    id: 'attempt-question', tagName: 'INPUT', type: 'text', value: '',
    cloneNode() { return { ...this }; }
  };
  const form = Object.assign(new EventTarget(), {
    isConnected: true, contains: node => node === field, querySelectorAll: () => [field]
  });
  const status = {}, button = { focus() {} };
  const nodes = {
    'attempt-form': form, 'attempt-dialog': {}, 'attempt-question': field,
    'panel-attempts': { prepend(node) { node.isConnected = true; } },
    'v14-draft-status': status, 'v14-draft-restore': { focus() {} }, 'v14-draft-export': button
  };
  const controls = { action: 'allow', refuse: false, clicks: 0 };
  class ObjectURL extends URL {
    static createObjectURL(blob) {
      if (controls.action === 'url-error') throw Error('private detail');
      downloads.push(blob);
      return 'blob:synthetic/' + downloads.length;
    }
    static revokeObjectURL(url) { revoked.push(url); }
  }
  const document = Object.assign(new EventTarget(), {
    body: { classList: { contains: () => false } },
    getElementById: id => nodes[id],
    createElement(tag) {
      if (tag !== 'a') return { setAttribute() {} };
      const link = new EventTarget();
      controls.onPrepare?.();
      link.click = () => {
        controls.clicks++;
        if (controls.action === 'throw') throw Error('private detail');
        if (controls.action === 'silent') return;
        // A later listener may still cancel after the export handler sees the click.
        if (controls.action === 'cancel') link.addEventListener('click', e => e.preventDefault());
        link.dispatchEvent(new Event('click', { cancelable: true }));
        controls.onClick?.();
      };
      return link;
    }
  });
  const window = new EventTarget();
  const context = vm.createContext({
    document, window, Event, URL: ObjectURL, Blob, shareSafeMode: false,
    location: { href: 'https://example.invalid/' }, navigate() {},
    confirm(text) { prompts.push(text); return false; },
    localStorage: {
      getItem: k => values.get(k) ?? null,
      setItem(k, v) {
        if (controls.refuse) throw Error('Quota exceeded.');
        values.set(k, v);
      },
      removeItem: k => values.delete(k)
    },
    setTimeout(fn, ms) { jobs.set(fn, ms); return fn; },
    clearTimeout(fn) { jobs.delete(fn); }
  });
  for (const file of ['safe-store.js', 'powerhouse-evidence-v14.js']) {
    vm.runInContext(readFileSync('public/data-safety/' + file, 'utf8'), context, { filename: file });
  }
  return {
    controls, values, downloads, revoked, prompts, status, context, api: window.PowerhouseAttemptDraft,
    download() { button.onclick(); },
    edit(value) { field.value = value; form.dispatchEvent(new Event('input')); },
    tick(ms) { for (const [fn, delay] of jobs) if (delay === ms) { jobs.delete(fn); fn(); } }
  };
}

for (const action of ['cancel', 'silent', 'throw', 'url-error']) {
  test(action + ' keeps the replacement prompt and allows an exact retry', async () => {
    const q = mount();
    q.controls.action = action;
    q.download();
    assert.equal(q.api.beforeNew(), false);
    assert.equal(q.prompts.length, 1);
    assert.equal(q.revoked.length, q.downloads.length);
    assert.match(q.status.textContent, /did not start/i);
    assert.doesNotMatch(q.status.textContent, /private detail/);
    q.controls.action = 'allow';
    q.download();
    assert.equal(q.revoked.length, q.downloads.length - 1);
    assert.equal(await q.downloads.at(-1).text(), original);
    assert.match(q.status.textContent, /download requested/i);
    assert.equal(q.api.beforeNew(), true);
    assert.deepEqual([...q.values], [[key, original]]);
    q.tick(1000);
    assert.deepEqual(q.revoked, q.downloads.map((_, i) => 'blob:synthetic/' + (i + 1)));
  });
}

test('a failed second request invalidates the earlier shortcut', () => {
  const q = mount();
  q.download();
  q.controls.action = 'cancel';
  q.download();
  assert.equal(q.api.beforeNew(), false);
  assert.equal(q.prompts.length, 1);
});

test('a failed pending download retains the quota warning and the latest unsaved edit', async () => {
  const q = mount();
  q.controls.refuse = true;
  q.edit('Fictional pending edit');
  q.controls.action = 'cancel';
  q.download();
  q.tick(250);
  assert.match(q.status.textContent, /saving is paused/i);
  assert.match(q.status.textContent, /did not start/i);
  q.controls.action = 'allow';
  q.download();
  assert.equal(JSON.parse(await q.downloads.at(-1).text()).fields['attempt-question'], 'Fictional pending edit');
  assert.match(q.status.textContent, /saving is paused/i);
  assert.equal(q.api.beforeNew(), false);
  assert.deepEqual([...q.values], [[key, original]]);
});

test('a captured export handler cannot download in a shared view or after submission', () => {
  for (const share of [{ shareSafeMode: true }, { location: { href: 'https://example.invalid/?share=0&share=1' } }]) {
    const q = mount();
    Object.assign(q.context, share);
    q.download();
    assert.equal(q.downloads.length, 0);
  }
  const q = mount(JSON.stringify({ ...JSON.parse(original), status: 'submitted' }));
  q.download();
  assert.equal(q.downloads.length, 0);
});

test('a changed saved copy still blocks replacement, even after an export', async () => {
  const q = mount();
  q.values.set(key, original.replace('Δ', 'Ω'));
  q.download();
  assert.equal(await q.downloads[0].text(), original);
  assert.match(q.status.textContent, /another tab/i);
  assert.equal(q.api.beforeNew(), false);
  assert.equal(q.values.get(key), original.replace('Δ', 'Ω'));
});

test('an awaiting-mark draft still asks before replacement and a new edit resets the notice', () => {
  const q = mount(JSON.stringify({ ...JSON.parse(original), status: 'awaiting-mark' }));
  q.download();
  assert.match(q.status.textContent, /awaiting marking/i);
  assert.match(q.status.textContent, /download requested/i);
  assert.equal(q.api.beforeNew(), false);
  assert.equal(q.prompts.length, 1);
  q.edit('Another fictional question');
  assert.doesNotMatch(q.status.textContent, /download requested/i);
});

test('an edit arriving during activation keeps its own replacement warning', () => {
  const q = mount();
  q.controls.onClick = () => q.edit('Revised during click');
  q.download();
  assert.doesNotMatch(q.status.textContent, /download requested/i);
  assert.equal(q.api.beforeNew(), false);
  assert.equal(q.prompts.length, 1);
});

test('entering Share-safe during preparation releases the private URL without clicking', () => {
  const q = mount();
  q.controls.onPrepare = () => { q.context.shareSafeMode = true; };
  q.download();
  assert.equal(q.controls.clicks, 0);
  assert.deepEqual(q.revoked, ['blob:synthetic/1']);
  assert.deepEqual([...q.values], [[key, original]]);
});
