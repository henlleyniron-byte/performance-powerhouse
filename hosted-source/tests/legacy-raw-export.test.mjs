import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const safeStoreSource = fs.readFileSync(path.join(root, 'public/data-safety/safe-store.js'), 'utf8');
const storeScripts = Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), match => match[1])
  .filter(source => source.includes('globalThis.PowerhouseCoreStore=TrinityStore.open'));
assert.equal(storeScripts.length, 1, 'the entry HTML contains exactly one core storage startup');
const [entryBoot] = storeScripts;
assert.ok(entryBoot, 'Powerhouse startup guard exists in the entry HTML');

const exportStart = html.indexOf('const LEGACY_CC_RAW_FIXED_KEYS');
const exportEnd = html.indexOf('\nfunction exportData()', exportStart);
assert.ok(exportStart >= 0 && exportEnd > exportStart, 'legacy raw export code section exists');
const exportSource = html.slice(exportStart, exportEnd);

const FIXED_KEYS = [
  ...['v3', 'v4', 'v5', 'v6'].flatMap(version => {
    const key = `al_performance_command_centre_${version}`;
    return [key, `${key}__trinity_checkpoint_v1`, `${key}__trinity_originals_v1`];
  }),
  'al_performance_command_centre_v6_recovery'
];
const claimPrefix = version => `al_performance_command_centre_${version}__trinity_claim_v1:`;

function makeStorage(seed) {
  const data = new Map(Object.entries(seed));
  const reads = [];
  const writes = [];
  const deletes = [];
  const storage = {
    get length() { return data.size; },
    key(index) { return [...data.keys()][index] ?? null; },
    getItem(key) { reads.push(key); return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { writes.push([key, value]); data.set(key, String(value)); },
    removeItem(key) { deletes.push(key); data.delete(key); },
    keys() { return [...data.keys()]; }
  };
  return { data, reads, writes, deletes, storage };
}

function runEntry(seed) {
  const disk = makeStorage(seed);
  const context = vm.createContext({ localStorage: disk.storage });
  vm.runInContext(safeStoreSource, context);
  vm.runInContext(entryBoot, context);
  return { ...disk, context };
}

function runExport({ seed = {}, search = '', shareSafe = false, dialogOpen = true } = {}) {
  const disk = makeStorage(seed);
  const downloads = [];
  const blobs = [];
  const toasts = [];
  const dialog = { open: dialogOpen };
  const bodyClasses = new Set(shareSafe ? ['share-safe'] : []);
  const document = {
    body: {
      classList: { contains: name => bodyClasses.has(name) },
      appendChild(element) { downloads.push(element); },
    },
    createElement(tag) {
      assert.equal(tag, 'a');
      const element = { click() { element.clicked = true; }, remove() { element.removed = true; } };
      return element;
    }
  };
  class CapturedBlob {
    constructor(parts, options) { this.parts = parts; this.options = options; blobs.push(this); }
  }
  const fakeURL = {
    createObjectURL(blob) { blobs.push(blob); return 'blob:synthetic'; },
    revokeObjectURL() {}
  };
  const parseCalls = [];
  const context = vm.createContext({
    localStorage: disk.storage,
    document,
    location: { search },
    URLSearchParams,
    URL: fakeURL,
    Blob: CapturedBlob,
    Date,
    JSON: {
      stringify: (value, replacer, space) => JSON.stringify(value, replacer, space),
      parse(value) { parseCalls.push(value); throw new Error('Raw export must never parse stored values.'); }
    },
    setTimeout() {},
    toast(message) { toasts.push(message); },
    shareSafeMode: shareSafe,
    $: selector => selector === 'data-dialog' ? dialog : null
  });
  vm.runInContext(exportSource, context);
  return { ...disk, context, downloads, blobs, toasts, parseCalls };
}

const sample = () => ({
  version: 8,
  productVersion: 'V13',
  profile: { name: 'Synthetic student' },
  ratings: {},
  attempts: [{ id: 'attempt-1', date: '2026-10-01', subject: 'biology', question: 'Synthetic question', earned: 2, total: 4, note: 'Retain exact record' }],
  retests: [],
  dailyEntries: []
});

test('startup keeps Powerhouse current/V13 precedence and performs no Command Centre value reads', () => {
  const currentRaw = JSON.stringify({ ...sample(), productVersion: 'V25', profile: { name: 'Current Powerhouse' } });
  const v13Raw = JSON.stringify(sample());
  const foreignRaw = '{historical-raw-sentinel';
  const seeded = {
    al_performance_powerhouse_v4: currentRaw,
    al_performance_powerhouse_v3: v13Raw,
    al_performance_command_centre_v6: foreignRaw,
    al_performance_command_centre_v6__trinity_checkpoint_v1: 'unparsed-checkpoint-sentinel'
  };
  const run = runEntry(seeded);
  assert.equal(run.context.PowerhouseCoreStore.sourceKey, 'al_performance_powerhouse_v4');
  assert.equal(run.context.PowerhouseCoreStore.value.profile.name, 'Current Powerhouse');
  assert.ok(run.reads.includes('al_performance_powerhouse_v4'));
  assert.ok(!run.reads.includes('al_performance_powerhouse_v3'), 'V13 is only consulted when the current key is absent');
  assert.deepEqual(run.reads.filter(key => key.startsWith('al_performance_command_centre_')), []);
  assert.deepEqual(run.writes, []);
  assert.equal(run.data.get('al_performance_powerhouse_v4'), currentRaw);
  assert.equal(run.data.get('al_performance_powerhouse_v3'), v13Raw);

  const v13Only = runEntry({
    al_performance_powerhouse_v3: v13Raw,
    al_performance_command_centre_v6: foreignRaw
  });
  assert.equal(v13Only.context.PowerhouseCoreStore.sourceKey, 'al_performance_powerhouse_v3');
  assert.equal(v13Only.context.PowerhouseCoreStore.value.profile.name, 'Synthetic student');
  assert.deepEqual(v13Only.reads.filter(key => key.startsWith('al_performance_command_centre_')), []);
  assert.deepEqual(v13Only.writes, []);
});

test('only explicit private export reads retained keys and preserves each exact raw string without writes', () => {
  const sentinels = {
    al_performance_command_centre_v3: '{malformed v3 core bytes  \n',
    al_performance_command_centre_v4__trinity_checkpoint_v1: '{"schema":"unknown","raw":"checkpoint"}',
    al_performance_command_centre_v5__trinity_originals_v1: '  [not-normalized, "original"]\r\n',
    al_performance_command_centre_v6: JSON.stringify(sample()),
    al_performance_command_centre_v6_recovery: '{"old-recovery":"preserve exactly"}',
    'al_performance_command_centre_v6__trinity_claim_v1:pending-123': '{"schema":"future-claim","head":"untouched"}',
    al_performance_powerhouse_v4: JSON.stringify(sample()),
    unrelated_key: 'not part of this export'
  };
  const run = runExport({ seed: sentinels });
  assert.deepEqual(run.reads, [], 'declaring the export code performs no storage reads');
  assert.deepEqual(run.writes, []);
  assert.deepEqual(run.deletes, []);
  assert.equal(run.blobs.length, 0);

  run.context.exportRetainedLegacyRawRecords(); // the explicit private-button action

  assert.deepEqual(run.writes, []);
  assert.deepEqual(run.deletes, []);
  assert.equal(run.parseCalls.length, 0, 'stored strings were not parsed');
  assert.equal(run.downloads.length, 1);
  assert.equal(run.downloads[0].clicked, true);
  assert.match(run.toasts.at(-1), /may mix moments and cannot restore records in-app/i);
  assert.match(run.downloads[0].download, /^powerhouse-retained-legacy-raw-\d{4}-\d{2}-\d{2}\.json$/);
  const blob = run.blobs.find(item => item instanceof Object && item.parts);
  assert.ok(blob);
  const exported = JSON.parse(blob.parts[0]);
  assert.equal(exported.schema, 'powerhouse-retained-legacy-raw-v1');
  const records = new Map(exported.records.map(record => [record.key, record]));
  for (const [key, raw] of Object.entries(sentinels)) {
    if (!key.startsWith('al_performance_command_centre_')) continue;
    if (key.startsWith('al_performance_command_centre_') && (FIXED_KEYS.includes(key) || ['v3', 'v4', 'v5', 'v6'].some(version => key.startsWith(claimPrefix(version))))) {
      assert.equal(records.get(key)?.present, true, `${key} marked present`);
      assert.equal(records.get(key)?.raw, raw, `${key} raw value preserved exactly`);
    }
  }
  assert.ok(FIXED_KEYS.every(key => records.has(key)), 'the reviewed fixed key list is represented, including explicit absent keys');
  assert.equal(records.get('al_performance_command_centre_v3__trinity_checkpoint_v1')?.present, false);
  assert.ok(!run.reads.includes('al_performance_powerhouse_v4'));
  assert.ok(!run.reads.includes('unrelated_key'));
  assert.equal(run.data.get('al_performance_command_centre_v3'), sentinels.al_performance_command_centre_v3);
  assert.equal(run.data.get('al_performance_command_centre_v6_recovery'), sentinels.al_performance_command_centre_v6_recovery);
});

test('Share-safe query, Share-safe state, closed dialog, and unrecognized transitions fail closed before storage access', () => {
  for (const options of [
    { search: '?share=1', dialogOpen: true },
    { search: '', shareSafe: true, dialogOpen: true },
    { search: '', dialogOpen: false }
  ]) {
    const run = runExport({ ...options, seed: { al_performance_command_centre_v6: 'private sentinel' } });
    run.context.exportRetainedLegacyRawRecords();
    assert.deepEqual(run.reads, []);
    assert.deepEqual(run.writes, []);
    assert.deepEqual(run.deletes, []);
    assert.equal(run.downloads.length, 0);
    assert.equal(run.blobs.length, 0);
  }
});

test('private UI labels the action, wires its button, and hides the control in Share-safe mode', () => {
  assert.match(html, /id="export-retained-legacy"[^>]*aria-describedby="legacy-raw-export-help"/);
  assert.match(html, /Optional raw copy of exact stored strings for older Command Centre keys/i);
  assert.match(html, /Keys are read sequentially, so concurrent tab writes can produce a mixed-time file/i);
  assert.match(html, /cannot restore records in-app or replace the original browser profile/i);
  assert.match(html, /It may contain private academic records; keep it private\./);
  assert.match(html, /\$\('export-retained-legacy'\)\.addEventListener\('click', exportRetainedLegacyRawRecords\)/);
  assert.match(html, /body\.share-safe #legacy-raw-export-row \{ display:none !important; \}/);
});
