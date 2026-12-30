import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';
import '../public/powerhouse/model.js';
import '../public/data-safety/powerhouse-record-review.js';
import '../public/powerhouse/planning.js';
import '../public/powerhouse/launchpad-model.js';
import '../public/powerhouse/review-model.js';

const E = globalThis.PowerhouseEvidence;
const topicKey = 'physics|0|0';
const original = {id:'a', date:'2028-02-27', subject:'physics', topicKey,
  question:'Synthetic wave A', type:'topic-question', earned:0, total:3, error:'M'};
const transfer = {...original, id:'b', date:'2028-03-08', type:'fresh-transfer',
  question:'Synthetic wave B', sourceAttemptId:'a', earned:3, error:'', unaided:true, novelQuestion:true};
const delayed = {...transfer, id:'c', type:'delayed-retest', question:'Synthetic wave C'};

function restored(late, due) {
  const first = {id:'one', sourceAttemptId:'a', stage:1, topicKey, due:'2028-02-28'};
  const second = {...first, id:'two', stage:2, due:'2028-03-05'};
  const attempts = [original];
  if (late) {
    attempts.push(transfer);
    Object.assign(first, {completedAt:transfer.date, completedByAttemptId:transfer.id});
  }
  if (due) (late ? second : first).due = due;
  // Older exports can put the delayed reminder first.
  return {attempts, retests:[second, first], ratings:{}};
}

function suggestions(data, today, records = {}) {
  return globalThis.PowerhouseLaunchpad.queue({snapshots:{core:{data}}, errors:[]},
    today, null, {readable:true, records}).filter(r => r.id.startsWith('core-retest:'));
}

for (const [name, late, before, opens, custom] of [
  ['first transfer over a leap day', false, '2028-02-29', '2028-03-01'],
  ['delayed check after a late transfer', true, '2028-03-11', '2028-03-12'],
  ['later saved transfer deadline', false, '2028-03-03', '2028-03-04', true],
  ['later saved delayed deadline', true, '2028-03-15', '2028-03-16', true]
]) {
  test(name + ' agrees with credit across restore, planning and review', () => {
    const data = restored(late, custom ? opens : undefined);
    const saved = JSON.stringify(data);
    const {attempts, retests} = E.validateBackup(JSON.parse(saved), [topicKey], ['physics'],
      ['topic-question','fresh-transfer','delayed-retest'], ['M'], before);
    const pending = retests[late ? 0 : 1];
    const answer = late ? delayed : transfer;
    assert.equal(E.retestDecision({...answer, date:before}, retests, attempts).reason, 'early');
    assert.equal(E.eligibleRetest({...answer, date:opens}, retests, attempts), pending);
    for (const [day, count] of [[before, 0], [opens, 1]]) {
      const {schedule, transfers} = E.scheduleEvidence(attempts, retests, day);
      const [row] = E.actionableRetests(schedule);
      assert.equal(row.due, opens);
      assert.equal(row.id, pending.id);
      assert.ok(schedule.includes(row), 'the timed dialog checks row identity');
      const target = globalThis.PowerhouseModel.timedTarget(row, original, day, transfers.get('a'));
      assert.equal(target?.due ?? null, count ? opens : null);
      assert.equal(E.queueReview(attempts, schedule, day, {when:'due'}).matches.length, count);
      const plan = globalThis.PowerhousePlanning.candidates(attempts, retests, day);
      assert.equal(plan.filter(t => t.type === 'retest').length, count);
      const [card] = suggestions(data, day);
      assert.equal(card.id, 'core-retest:' + pending.id + ':' + pending.due);
      assert.equal(card.due, opens);
      assert.equal(card.priority, count ? 0 : 3);
      const summary = globalThis.PowerhouseReview.compact(data, day);
      assert.equal(summary.seven.due, count);
      assert.equal(summary.thirty.due, count);
      assert.deepEqual(suggestions(data, day, {a:{originalId:'a', keyHold:true}}), []);
    }
    assert.equal(JSON.stringify({attempts, retests, ratings:{}}), saved);
    assert.equal(JSON.stringify(data), saved);
  });
}

test('a disputed transfer cannot open the delayed reminder or create a launchpad suggestion', () => {
  const data = restored(true);
  data.attempts[1] = {...transfer, earned:1};
  const {schedule, transfers} = E.scheduleEvidence(data.attempts, data.retests, '2028-03-13');
  assert.equal(transfers.size, 0);
  assert.equal(schedule[1].evidenceConflict, true);
  assert.deepEqual(suggestions(data, '2028-03-13'), []);
});

test('only a proven transfer for this original moves a pending date', () => {
  const data = restored(true);
  const other = {...original, id:'other', date:'2028-03-01'};
  const history = {...data.retests[1], sourceAttemptId:other.id, id:'history', due:other.date,
    completedAt:'2028-03-04', completedByAttemptId:null};
  const locked = {...data.retests[0], sourceAttemptId:other.id, id:'locked'};
  data.attempts.push(other);
  data.retests.push(history, locked);
  const saved = JSON.stringify(data);
  const {schedule} = E.scheduleEvidence(data.attempts, data.retests, '2028-03-10');
  assert.deepEqual(E.actionableRetests(schedule).map(r => [r.id,r.due]), [
    ['history','2028-03-04'], ['two','2028-03-12']
  ]);
  assert.equal(schedule[2].completedAt, history.completedAt);
  assert.equal(schedule[3], locked);
  assert.equal(JSON.stringify(data), saved);
});

function section(file, start, end) {
  const text = readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const a = text.indexOf(start), b = text.indexOf(end, a);
  assert.ok(a >= 0 && b > a, 'missing ' + start);
  return text.slice(a, b);
}

test('a hold refresh keeps the timed row unless that exact original is held', () => {
  const state = restored(true);
  const ledger = {readable:true, records:{}};
  const window = {PowerhouseVerificationDesk:{snapshot:() => ledger}};
  const read = runInNewContext(section('index.html', 'let checkedSchedule;', 'function openRetestDesk(') +
    'scheduledEvidence', {PowerhouseEvidence:E, state, window, todayISO:() => '2028-03-12'});
  const current = read().schedule[0];
  assert.equal(current.due, '2028-03-12');
  ledger.records = {other:{originalId:'other', keyHold:true}};
  assert.ok(read(true).schedule.includes(current));
  ledger.records.a = {originalId:'a', keyHold:true};
  assert.ok(!read(true).schedule.includes(current));
  ledger.records = {};
  state.retests = state.retests.slice();
  assert.ok(!read().schedule.includes(current), 'a replacement snapshot invalidates the timer');
});

test('ledger filters and the older dashboard follow a replacement without changing stored dates', () => {
  const context = {
    state:restored(true), PowerhouseEvidence:E, PowerhouseRecordReview:globalThis.PowerhouseRecordReview,
    todayISO:() => '2028-03-11', window:{PowerhouseVerificationDesk:{snapshot:() => ({readable:true, records:{}})}}
  };
  const script = section('index.html', 'let checkedSchedule;', 'function openRetestDesk(') +
    section('powerhouse/app.js', 'function reviewer()', 'function filtered(') +
    section('al-performance-command-centre.html', 'function rebuildRetests(', 'function submitAttempt(');
  const read = runInNewContext(script + '(() => [reviewer()(state.attempts[0]).kind, actionableRetests()[0].due])', context);
  assert.deepEqual([...read()], ['waiting', '2028-03-12']);
  assert.equal(context.state.retests[0].due, '2028-03-05');
  context.state = restored(false);
  assert.deepEqual([...read()], ['ready', '2028-03-01']);
});
