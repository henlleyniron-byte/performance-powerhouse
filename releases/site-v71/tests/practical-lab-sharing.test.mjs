import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const domTest = (name, run) => test(name, { skip: !process.env.DOM_QA_PACKAGE }, run);
const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const route = 'https://example.invalid/practical-lab/?activity=phy-042';
const key = 'performance_powerhouse_practical_lab_v3';

async function mount(search, initial = null) {
  const { parseHTML } = await import(pathToFileURL(process.env.DOM_QA_PACKAGE).href);
  const { window, document } = parseHTML(read('practical-lab/index.html'));
  const get = id => document.getElementById(id);
  // Supply the browser defaults and dialog methods missing in LinkeDOM.
  for (const select of document.querySelectorAll('select')) {
    Object.defineProperty(select, 'value', { value: select.options[0].value, writable: true });
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.close = () => { dialog.open = false; };
    dialog.showModal = () => { dialog.open = true; };
  }
  get('activity').scrollIntoView = () => {};
  const access = [];
  const records = new Map([[key, initial]]);
  const localStorage = {
    getItem(name) { access.push(['read', name]); return records.get(name) ?? null; },
    setItem(name, value) { access.push(['write', name]); records.set(name, value); },
  };
  const location = new URL(route + search);
  const context = vm.createContext({
    window, document, localStorage, location, URL, URLSearchParams, structuredClone,
    navigator: { onLine: true },
    history: { replaceState(_state, _title, url) { location.href = url; } },
    fetch: async () => ({ ok: true, json: async () => JSON.parse(read('practical-lab/practical-lab-catalog-v3.json')) }),
  });
  for (const file of ['powerhouse/verification.js', 'practical-lab/model.js', 'practical-lab/app.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(get('activity-title'), get('notice').textContent);
  assert.equal(document.querySelectorAll('#results [data-open]').length, 126);
  return { get, document, records, access, location };
}

domTest('shared questions and copied clinic links stay public until a private return', async () => {
  const { get, document, records, access, location } = await mount('&share=0&share=1&chain=example#activity', 'unreadable');
  assert.deepEqual(access, []);
  assert.equal(get('response'), null);
  assert.equal(get('private-backup').hidden, true);
  assert.deepEqual(location.searchParams.getAll('share'), ['1']);
  assert.equal(location.searchParams.has('chain'), false);
  assert.equal(location.hash, '#activity');
  const clinic = () => [...document.querySelectorAll('a[href^="./clinic/"]')].map(a => new URL(a.href, location));
  assert.ok(clinic().some(url => url.searchParams.get('activity') === 'phy-042'));
  assert.ok(clinic().length > 1 && clinic().every(url => url.searchParams.get('share') === '1'));
  get('study-reveal').click();
  assert.equal(get('guidance').hidden, false);
  assert.deepEqual(access, []);

  get('share').click();
  assert.deepEqual(access, [['read', key]]);
  assert.equal(records.get(key), 'unreadable');
  assert.equal(location.searchParams.has('share'), false);
  assert.ok(clinic().every(url => !url.searchParams.has('share')));
  assert.match(get('notice').textContent, /Stored progress/);
});

domTest('sharing clears a closed form and ignores an import that finishes after returning', async () => {
  const { get, records } = await mount('');
  get('response').value = 'A fictional draft';
  get('save-draft').click();
  const saved = records.get(key);
  assert.match(saved, /A fictional draft/);
  get('close-activity').click();

  let finish;
  const text = new Promise(resolve => { finish = resolve; });
  const reading = get('import-file').onchange({ target: { files: [{ text: () => text }] } });
  get('share').click();
  assert.equal(get('activity').childElementCount, 0);
  assert.equal(get('response'), null);
  get('share').click();
  finish(saved);
  await reading;
  assert.equal(get('import-dialog').open, false);
  assert.equal(get('import-preview').textContent, '');
  get('continue').click();
  assert.equal(get('response').value, 'A fictional draft');
  assert.equal(records.get(key), saved);
});

domTest('a detached stage picker cannot discard the active private draft', async () => {
  const { get, records } = await mount('');
  get('response').value = 'Saved before sharing';
  get('save-draft').click();
  const saved = records.get(key);
  const restored = await mount('', saved);
  const prior = restored.get('stage');
  restored.get('share').click();
  restored.get('share').click();
  assert.equal(prior.isConnected, false);
  prior.onchange({ target: { value: 'reattempt' }, currentTarget: prior });
  assert.equal(restored.records.get(key), saved);
  assert.equal(restored.get('response').value, 'Saved before sharing');
});
