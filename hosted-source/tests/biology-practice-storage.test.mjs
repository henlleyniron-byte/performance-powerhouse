import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import test from 'node:test';
import { ownerKey, privateReply, privateRequest } from '../app/api/biology-practice/access-policy.ts';
import { readJournal, writeJournal } from '../app/api/biology-practice/store.ts';
import { createBlankRecord } from '../app/biology-practice/model.mjs';

const now = '2026-11-28T12:00:00.000Z';
const entry = 'ca0f6eb7-6825-430f-9742-dc655c303d02';
function record(reference) {
  return { ...createBlankRecord(now), kind: 'essay', topic: 'Plant transport', reference,
    sourceType: 'original', attemptedAt: now, completion: 'unfinished' };
}
function isolatedDB() {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0000_wet_moon_knight', '0001_lush_major_mapleleaf']) {
    db.exec(readFileSync(new URL('../drizzle/' + file + '.sql', import.meta.url), 'utf8'));
  }
  db.prepare('INSERT INTO powerhouse_snapshots(user_id,payload_json,revision,updated_at) VALUES(?,?,?,?)')
    .run('legacy', '{"opaque":"keep exact"}', 3, now);
  db.exec(readFileSync(new URL('../drizzle/0002_biology_practice_revisions.sql', import.meta.url), 'utf8'));
  // Execute the production SQL against real SQLite, using the D1 statement interface.
  const binding = { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind(...args) { return {
      async first() { return statement.get(...args) ?? null; },
      async all() { return { results: statement.all(...args) }; },
    }; } };
  } };
  return { db, binding };
}

test('the additive journal migration preserves a populated legacy snapshot and starts with no records', async () => {
  const { db, binding } = isolatedDB();
  assert.deepEqual(await readJournal(binding, 'owner', now), { records: [], preservedCount: 0 });
  assert.equal(db.prepare('SELECT payload_json FROM powerhouse_snapshots WHERE user_id=?').get('legacy').payload_json, '{"opaque":"keep exact"}');
  db.close();
});

test('a no-mark draft, a genuine zero and older revisions all survive edits and an interrupted acknowledgement', async () => {
  const { db, binding } = isolatedDB();
  const initial = record('Essay draft');
  const marked = { ...initial, completion: 'finished', earned: '0', possible: '5' };
  await writeJournal(binding, 'owner', entry, 0, initial, now);
  const saved = await writeJournal(binding, 'owner', entry, 1, marked, now);
  assert.equal(saved.revision, 2);
  assert.equal((await writeJournal(binding, 'owner', entry, 1, marked, now)).revision, 2);
  assert.equal((await readJournal(binding, 'owner', now)).records[0].earned, '0');
  const versions = db.prepare('SELECT payload_json FROM biology_practice_revisions ORDER BY revision').all();
  assert.deepEqual(versions.map(row => JSON.parse(row.payload_json).earned), ['', '0']);
  assert.deepEqual(await readJournal(binding, 'another-owner', now), { records: [], preservedCount: 0 });
  db.close();
});

test('concurrent changes to one record have one winner and independent entries can still save', async () => {
  const { db, binding } = isolatedDB();
  await writeJournal(binding, 'owner', entry, 0, record('Original'), now);
  const attempts = await Promise.allSettled(['Tab one', 'Tab two'].map(name =>
    writeJournal(binding, 'owner', entry, 1, record(name), now)));
  assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1);
  assert.equal(attempts.find(a => a.status === 'rejected').reason.status, 409);
  await writeJournal(binding, 'owner', 'independent-entry', 0, record('Another essay'), now);
  assert.equal((await readJournal(binding, 'owner', now)).records.length, 2);
  db.close();
});

for (const [name, schema, bytes] of [
  ['unreadable', 'biology-practice-record-v1', '{'],
  ['empty', 'biology-practice-record-v1', ''],
  ['unsupported', 'future-v99', '{"future":"kept"}'],
  ['structurally incomplete', 'biology-practice-record-v1', '{"topic":"unfinished import"}'],
]) {
  test(name + ' prior bytes survive both opening and saving', async () => {
    const { db, binding } = isolatedDB();
    db.prepare('INSERT INTO biology_practice_revisions VALUES(?,?,?,?,?,?)').run('owner', entry, 1, schema, bytes, now);
    await writeJournal(binding, 'owner', 'another-entry', 0, record('Readable'), now);
    const opened = await readJournal(binding, 'owner', now);
    assert.equal(opened.preservedCount, 1);
    assert.equal(opened.records[0].reference, 'Readable');
    await assert.rejects(writeJournal(binding, 'owner', entry, 1, record('Recovery'), now), {status: 409});
    const rows = db.prepare('SELECT payload_json FROM biology_practice_revisions WHERE entry_id=?').all(entry);
    assert.deepEqual(rows.map(r => r.payload_json), [bytes]);
    db.close();
  });
}

test('shared, cross-site and ordinary public requests cannot be treated as private journal requests', async () => {
  const path = 'https://powerhouse.example/api/biology-practice';
  const hdr = {'x-powerhouse-view':'biology-practice'};
  assert.equal(privateRequest(new Request(path)), false);
  assert.equal(privateRequest(new Request(path + '?share=0&share=1', {headers:hdr})), false);
  assert.equal(privateRequest(new Request(path, {headers:{...hdr, referer:'https://powerhouse.example/?share=1'}})), false);
  assert.equal(privateRequest(new Request(path, {headers:{...hdr, 'sec-fetch-site':'cross-site'}})), false);
  assert.equal(privateRequest(new Request(path, {headers:{...hdr, referer:'https://powerhouse.example/biology-practice'}})), true);
  assert.equal(await ownerKey(new Headers()), null);
  assert.equal(await ownerKey(new Headers({'oai-authenticated-user-id':'other','oai-authenticated-user-email':'different@example.test'})), null);
  assert.match(privateReply({}).headers.get('cache-control'), /no-store/);
});

test('the public service worker never reads or caches the private page, component response, or journal API', () => {
  const listeners = new Map();
  const location = new URL('https://powerhouse.example/');
  const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, { URL, self: { location, addEventListener: (type, fn) => listeners.set(type, fn) } });
  for (const path of ['/biology-practice','/biology-practice?share=1','/biology-practice.rsc','/biology-practice.rsc?share=1','/api/biology-practice','/api/biology-practice/access']) {
    listeners.get('fetch')({request:new Request(new URL(path,location)),respondWith(){assert.fail('A private request entered the public cache: '+path);}});
  }
});
