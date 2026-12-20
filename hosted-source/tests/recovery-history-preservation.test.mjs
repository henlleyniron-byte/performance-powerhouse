import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const history = home.match(/function recoveryBytes\(\)[\s\S]*?function recoveryCount\(\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(history, 'test the actual dashboard recovery implementation');
const current = 'al_performance_powerhouse_v4_recovery';
const older = 'al_performance_powerhouse_v3_recovery';
const retained = 'al_performance_command_centre_v6_recovery';
const sample = [{ id: 'earlier', state: { attempts: [{ earned: 0, total: 5 }], futureField: true } }];

function fixture(seed, beforeRead = () => {}) {
  const rows = new Map(Object.entries(seed));
  const writes = [];
  const context = vm.createContext({
    state: { attempts: [{ earned: null, total: 5 }] }, uid: () => 'new-id',
    RECOVERY_KEY: current, PREVIOUS_POWERHOUSE_RECOVERY_KEY: older, PREVIOUS_RECOVERY_KEY: retained,
    localStorage: {
      getItem(key) { beforeRead(key, rows); return rows.get(key) ?? null; },
      setItem(key, value) { writes.push(key); rows.set(key, value); },
    },
  });
  vm.runInContext(history, context);
  return { rows, writes, count: context.recoveryCount, save: context.snapshotState };
}

test('showing the recovery count does not copy a legacy backup, then a new snapshot preserves its original bytes', () => {
  const exact = '  ' + JSON.stringify(sample) + '\n';
  const app = fixture({ [retained]: exact });
  assert.equal(app.count(), 1);
  assert.deepEqual(app.writes, []);
  assert.equal(app.save('before edit'), true);
  assert.equal(app.rows.get(retained), exact);
  assert.deepEqual(app.writes, [current]);
  const next = JSON.parse(app.rows.get(current));
  assert.deepEqual(next.slice(1), sample);
  assert.equal(next[0].state.attempts[0].earned, null);
});

test('empty, unreadable and unsupported newer recovery data wins over an older valid copy and is preserved exactly', () => {
  for (const original of ['', '{', '{"futureVersion":9}', '[{"state":[]}]', '[{"futureRow":true}]']) {
    const app = fixture({ [current]: original, [older]: JSON.stringify(sample) });
    assert.equal(app.save('before restore'), false);
    assert.equal(app.rows.get(current), original);
    assert.deepEqual(app.writes, []);
  }
});

test('a newer edit during snapshot preparation survives and the caller is told to stop', () => {
  let reads = 0;
  const later = JSON.stringify([...sample, { id: 'other-tab', state: { corrected: true } }]);
  const app = fixture({ [current]: JSON.stringify(sample) }, (key, rows) => {
    if (key === current && ++reads === 2) rows.set(current, later);
  });
  assert.equal(app.save('before import'), false);
  assert.equal(app.rows.get(current), later);
  assert.deepEqual(app.writes, []);
});

test('recovery snapshots retain the active study cycle and verify bytes after the write', () => {
  const cycle = { subject: 'physics', step: 2, done: [0, 1] };
  const held = new Map();
  const context = vm.createContext({
    state: { attempts: [{ earned: 0, total: 5 }], unknown: { retain: true } },
    evidenceCycle: cycle, uid: () => 'new-id',
    RECOVERY_KEY: current, PREVIOUS_POWERHOUSE_RECOVERY_KEY: older, PREVIOUS_RECOVERY_KEY: retained,
    localStorage: { getItem: key => held.get(key) ?? null, setItem: () => {} },
  });
  vm.runInContext(history, context);
  assert.equal(context.snapshotState('pre-reset'), false);
  context.localStorage.setItem = (key, value) => held.set(key, value);
  assert.equal(context.snapshotState('pre-reset'), true);
  const [row] = JSON.parse(held.get(current));
  assert.deepEqual(row.state.evidenceCycle, cycle);
  assert.equal(row.state.attempts[0].earned, 0);
  assert.equal(row.state.unknown.retain, true);
});
