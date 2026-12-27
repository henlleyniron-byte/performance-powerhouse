import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import '../public/powerhouse/verification.js';
import '../public/powerhouse/model.js';
import '../public/evidence-rules.js';
import '../public/data-safety/powerhouse-record-review.js';
import '../public/powerhouse/repair-inspector-model.js';
import '../public/powerhouse/repair-session-model.js';
import '../public/powerhouse/repair-board-model.js';
import '../public/powerhouse/planning.js';
import '../public/powerhouse/launchpad-model.js';

const E = globalThis.PowerhouseVerification;
const original = {id:'original',subject:'physics',question:'2023 Q1',date:'2026-10-01',earned:1,total:2,guesses:0,unaided:true};
const reattempt = {...original,id:'re',date:'2026-10-02',earned:2};
const transfer = {...reattempt,id:'tr',question:'2024 Q2',date:'2026-10-03',novelQuestion:true};
const delayed = {...transfer,id:'de',question:'2025 Q3',date:'2026-10-10'};
const chain = {originalId:'original',skill:'directions',diagnosis:'sign error',repair:'draw and label forces',markingSource:'checked scheme',reattemptId:'re',transferId:'tr',delayedId:'de',confirmSkill:true};
const assess = rows => E.assess(chain, rows, '2026-10-16');

test('fresh and delayed checks need different actual question references, beyond new IDs and checkboxes', () => {
  assert.equal(assess([original,reattempt,transfer,delayed]).stage,'retained');
  for (const question of ['2023 Q1',' ２０２３—Ｑ１ ', '2023-q1']) {
    assert.equal(assess([original,reattempt,{...transfer,question},delayed]).stage,'transfer');
  }
  for (const question of [original.question, reattempt.question, transfer.question, '', '---']) {
    assert.equal(assess([original,reattempt,transfer,{...delayed,question}]).stage,'delayed');
  }
});

test('raw full marks do not override audited lost marks, recorded errors or malformed scores', () => {
  for (const patch of [{trustedEarned:1},{trustedEarned:'2'},{error:'K'},{tags:['units']},{total:Infinity,earned:Infinity},{total:'2',earned:'2'},{guesses:'0'},{guesses:1}]) {
    assert.equal(E.fullPass({...delayed,...patch}),false,JSON.stringify(patch));
    assert.notEqual(assess([original,reattempt,transfer,{...delayed,...patch}]).stage,'retained');
  }
  assert.equal(E.fullPass({...delayed,trustedEarned:2}),true);
});

test('a later explicitly linked independent failure reopens the chosen weakness without mutating evidence', () => {
  const failure = {...delayed,id:'failed',sourceAttemptId:original.id,date:'2026-10-12',earned:1};
  const rows = [original,reattempt,transfer,delayed,failure], before = JSON.stringify(rows);
  assert.equal(assess(rows).stage,'reattempt');
  assert.match(assess(rows).label,/reopened/);
  assert.equal(JSON.stringify(rows),before);
  for (const patch of [{sourceAttemptId:'another-error'},{date:'2026-10-17'},{date:'2026-10-10'},{unaided:false},{subject:'biology'}]) {
    assert.equal(assess([original,reattempt,transfer,delayed,{...failure,...patch}]).stage,'retained');
  }
});

test('the latest linked failure guides the repair and rules out earlier passes in any backup order', () => {
  const today = '2026-10-16';
  const first = { ...reattempt, id: 'first', sourceAttemptId: original.id, type: 'reattempt', date: '2026-10-11', earned: 1 };
  const stale = { ...first, id: 'stale', date: '2026-10-12', earned: 2 };
  const latest = { ...first, id: 'latest', date: '2026-10-13' };
  const fresh = { ...stale, id: 'fresh', date: '2026-10-14' };
  const disputed = { ...first, id: 'disputed', date: '2026-10-15', chainId: 'other' };
  // An older paper result can reopen the weakness without being a suggested reattempt.
  const paper = { ...latest, type: 'paper-section', sourceAttemptId: null };
  for (const [checks, links] of [
    [[first, stale, latest, fresh], {}],
    [[fresh, latest, stale, first], {}],
    [[stale, paper, fresh], { [paper.id]: original.id }]
  ]) {
    const attempts = [original, reattempt, transfer, delayed, ...checks, disputed];
    const before = structuredClone(attempts);
    assert.equal(E.assess(chain, attempts, today, links).reopenedBy, latest.id);
    const trail = PowerhouseRepairInspector.inspect(chain, attempts, today, links);
    assert.equal(trail.steps.at(-1).record.id, latest.id);
    const plan = PowerhouseRepairSession.plan(original.id, attempts, { [original.id]: chain }, today, links);
    assert.equal(plan.reopenedBy, latest.id);
    const review = E.reviewChecks(chain, attempts, today, stale.id, links);
    assert.equal(review[0].record.id, stale.id);
    assert.match(review[0].status, /before the failed check on 2026-10-13/);
    assert.deepEqual(review.filter(row => row.ready).map(row => row.record.id), [fresh.id]);
    assert.deepEqual(attempts, before);
  }
});

test('same-day failures show a consistent example without inferring order on the delayed check date', () => {
  const a = { ...delayed, id: 'a', sourceAttemptId: original.id, date: '2026-10-11', error: 'M' };
  const b = { ...a, id: 'b', error: '', trustedEarned: 1 };
  const rows = [original, reattempt, transfer, delayed];
  assert.equal(assess([...rows, b, a]).reopenedBy, 'a');
  assert.equal(assess([...rows, a, b]).reopenedBy, 'a');
  assert.equal(assess([...rows, { ...a, date: delayed.date }, { ...b, date: delayed.date }]).stage, 'retained');
});

test('a failed check with conflicting original links is visible for review without reopening either chain', () => {
  const other = { ...original, id: 'other', question: 'Fictional friction question' };
  const failure = {
    ...delayed, id: 'failed', type: 'delayed-retest', date: '2026-10-12', earned: 1
  };
  const cases = [
    [{ sourceAttemptId: original.id, chainId: other.id }, {}],
    [{ sourceAttemptId: original.id }, { [failure.id]: other.id }],
    [{ chainId: original.id }, { [failure.id]: false }]
  ];
  for (const [fields, links] of cases) {
    const attempts = [original, other, reattempt, transfer, delayed, { ...failure, ...fields }];
    const before = structuredClone(attempts);
    for (const originalId of [original.id, other.id]) {
      const chainForOriginal = { ...chain, originalId };
      assert.equal(E.assess(chainForOriginal, attempts, '2026-10-16', links).stage, 'retained');
      const suggestions = E.reviewChecks(chainForOriginal, attempts, '2026-10-16', failure.id, links);
      const assignments = [fields.sourceAttemptId, fields.chainId, links[failure.id]];
      if (assignments.includes(originalId)) {
        assert.equal(suggestions[0].record.id, failure.id);
        assert.equal(suggestions[0].ready, false);
        assert.match(suggestions[0].status, /another original/);
      } else assert.deepEqual(suggestions, []);
    }
    assert.deepEqual(attempts, before);
  }

  // A single legacy assignment still identifies the correct original.
  const attempts = [original, other, reattempt, transfer, delayed, failure];
  const links = { [failure.id]: other.id };
  assert.equal(E.assess(chain, attempts, '2026-10-16', links).stage, 'retained');
  assert.equal(E.assess({ ...chain, originalId: other.id }, attempts, '2026-10-16', links).reopenedBy, failure.id);
});

test('impossible dates and invalid assessment dates cannot enter the completed attempt or closure path', () => {
  const input={question:'Q1',earned:1,total:1,trustedEarned:null,minutes:1,items:1,guesses:0};
  for (const date of ['2026-02-30','2026-02-29','2026-04-31','2026-13-01']) {
    assert.notEqual(PowerhouseModel.validateAttempt({...input,date},'2026-10-16'),'');
  }
  assert.equal(PowerhouseModel.validateAttempt({...input,date:'2024-02-29'},'2026-10-16'),'');
  assert.notEqual(PowerhouseModel.validateAttempt({...input,date:'2026-10-16'},'bad'),'');
  assert.equal(E.assess(chain,[original,reattempt,transfer,delayed],'bad').stage,'invalid-date');
  assert.notEqual(assess([{...original,date:'2026-02-30'},reattempt,transfer,delayed]).stage,'retained');
});

test('the ledger follows exact historical links for both stages without inferring a source by topic', () => {
  const topicKey = 'physics|0|0';
  const first = { ...original, topicKey };
  const other = { ...first, id: 'other', question: 'Fictional other' };
  const fresh = { ...transfer, topicKey, type: 'fresh-transfer', date: '2026-10-04' };
  const later = { ...delayed, topicKey, type: 'delayed-retest' };
  const attempts = [first, other, fresh, later];
  const checks = [fresh, later].map((answer, i) => ({
    id: 'check-' + i, topicKey, sourceAttemptId: first.id, stage: i + 1, due: answer.date,
    completedAt: answer.date, completedByAttemptId: answer.id
  }));
  const before = structuredClone({ attempts, checks });
  const records = { [first.id]: { ...chain, keyHold: true } };
  const review = (row, rows = checks) => PowerhouseRecordReview.status(
    row, attempts, rows, records, '2026-10-16', E.assess);
  for (const answer of [fresh, later]) assert.deepEqual(review(answer), review(first));
  assert.equal(review(fresh).label, 'Marking key on verification hold');
  assert.equal(review(other).source, other.id);
  assert.equal(review({ ...fresh, sourceAttemptId: other.id }).source, other.id);
  assert.equal(review(fresh, [{ ...checks[0], completedByAttemptId: null }]).source, fresh.id);
  assert.equal(review(fresh, [...checks, { ...checks[0], sourceAttemptId: other.id }]).source, fresh.id);
  assert.deepEqual({ attempts, checks }, before);
});

function restoredChecks() {
  const today = '2026-10-16', topicKey = 'physics|0|0';
  const first = { ...original, topicKey };
  const other = { ...first, id: 'other', question: 'Fictional other' };
  const repeat = { ...reattempt, topicKey }; // Unassigned paper evidence stays selectable.
  const fresh = { ...transfer, topicKey, type: 'fresh-transfer', date: '2026-10-04' };
  const later = { ...delayed, topicKey, type: 'delayed-retest', date: '2026-10-11' };
  const attempts = [first, other, repeat, fresh, later];
  const retests = [fresh, later].map((answer, i) => ({
    id: 'check-' + i, topicKey, sourceAttemptId: other.id, stage: i + 1, due: answer.date,
    completedAt: answer.date, completedByAttemptId: answer.id
  }));
  const backup = { ratings: {}, attempts, retests };
  PowerhouseEvidence.validateBackup(backup, [topicKey], ['physics'],
    ['topic-question', 'fresh-transfer', 'delayed-retest'], [], today);
  const links = PowerhouseEvidence.completedLinks(retests);
  return { today, first, other, fresh, later, backup, attempts, retests, links };
}

test('a restored transfer and delayed answer can only verify the original named by their checks', () => {
  const { today, first, other, fresh, later, backup, attempts, retests, links } = restoredChecks();
  const before = structuredClone(backup);
  const correct = { ...chain, originalId: other.id };
  assert.equal(E.assess(correct, attempts, today, links).stage, 'retained');
  assert.equal(E.assess(chain, attempts, today, links).stage, 'transfer');
  const review = record => E.reviewChecks(record, attempts, today, '', links).filter(row => row.ready);
  assert.deepEqual(review({ ...chain, transferId: '', delayedId: '' }), []);
  assert.equal(review({ ...correct, transferId: '', delayedId: '' })[0].record.id, fresh.id);
  assert.equal(review({ ...correct, delayedId: '' })[0].record.id, later.id);

  const paper = { ...fresh, id: 'paper', type: 'topic-question' };
  const mixed = { ...chain, transferId: paper.id };
  assert.equal(E.assess(mixed, [...attempts, paper], today, links).stage, 'delayed');
  const history = PowerhouseEvidence.completedLinks(retests.map(row => ({ ...row, completedByAttemptId: null })));
  assert.equal(E.assess(chain, attempts, today, history).stage, 'retained');
  const disputed = PowerhouseEvidence.completedLinks([...retests, { ...retests[0], sourceAttemptId: first.id }]);
  for (const record of [chain, correct]) assert.equal(E.assess(record, attempts, today, disputed).stage, 'transfer');
  assert.deepEqual(backup, before);
});

test('a misassigned restored check leaves the repair visible across the ledger, board and study suggestions', () => {
  const { today, first, backup, attempts, retests, links } = restoredChecks();
  const before = structuredClone(backup);
  const records = { [first.id]: chain };
  const trail = PowerhouseRepairInspector.inspect(chain, attempts, today, links);
  assert.equal(trail.due, null);
  assert.match(trail.steps.find(step => step.id === 'transfer').problems[0], /another original/);
  assert.equal(PowerhouseRepairSession.plan(first.id, attempts, records, today, links).stage, 'transfer');
  const rows = PowerhouseRepairBoard.build(attempts, records, today, E.assess, links);
  assert.equal(rows.find(row => row.id === first.id).group, 'repair');
  assert.equal(PowerhouseRecordReview.status(first, attempts, retests, records, today, E.assess).kind, 'transfer');
  assert.ok(PowerhousePlanning.candidates(attempts, retests, today, records).some(task => task.source === first.id));
  const view = { snapshots: { core: { data: backup }, verification: { data: records } }, errors: [] };
  assert.ok(PowerhouseLaunchpad.queue(view, today, E.assess).some(task => task.id === 'core-error:' + first.id));
  assert.deepEqual(backup, before);
});

test('the ledger, repair board and work brief agree on day seven for a restored transfer', () => {
  const { first, other, fresh, later, attempts, retests } = restoredChecks();
  const rows = attempts.filter(attempt => attempt.id !== later.id);
  const checks = [retests[0], { ...retests[1], due: '2026-10-08', completedAt: null, completedByAttemptId: null }];
  const links = PowerhouseEvidence.completedLinks(checks);
  const pending = { ...chain, originalId: other.id, delayedId: '' };
  const records = { [other.id]: pending };
  const before = structuredClone({ rows, checks, records });
  for (const [today, ready] of [
    ['2026-10-08', false], ['2026-10-10', false], ['2026-10-11', true], ['2026-10-16', true]
  ]) {
    const review = PowerhouseRecordReview.forLedger(rows, checks, { readable: true, records }, today, E.assess);
    const board = PowerhouseRepairBoard.build(rows, records, today, E.assess, links).find(row => row.id === other.id);
    const plan = PowerhouseRepairSession.plan(other.id, rows, records, today, links);
    assert.equal(board.due, '2026-10-11');
    assert.equal(plan.due, board.due);
    assert.equal(board.group, ready ? 'due' : 'waiting');
    assert.equal(plan.waiting, !ready);
    assert.equal(review(other).kind, ready ? 'ready' : 'waiting', today);
    assert.deepEqual(review(fresh), review(other));
    assert.equal(review(first).kind, 'repair');
  }
  // The automatic practice queue still uses its own four-day interval.
  assert.equal(PowerhouseRecordReview.status(other, rows, checks, {}, '2026-10-08', E.assess).kind, 'ready');
  const held = { [other.id]: { ...pending, keyHold: true } };
  assert.equal(PowerhouseRecordReview.status(fresh, rows, checks, held, '2026-10-16', E.assess).kind, 'repair');
  const complete = { [other.id]: { ...pending, delayedId: later.id } };
  assert.equal(PowerhouseRecordReview.status(fresh, attempts, retests, complete, '2026-10-16', E.assess).kind, 'retained');
  assert.deepEqual({ rows, checks, records }, before);
});

test('a ledger view assesses a source once and never reuses its decision for a later view', () => {
  const answer = { ...transfer, sourceAttemptId: original.id };
  const attempts = [original, answer];
  let calls = 0;
  const view = ledger => PowerhouseRecordReview.forLedger(attempts, [], ledger, '2026-10-16', (record, rows, day) => {
    calls++;
    return E.assess(record, rows, day);
  });
  const held = view({ readable: true, records: { original: { ...chain, keyHold: true } } });
  assert.equal(held(original).kind, 'repair');
  assert.equal(held(answer).kind, 'repair');
  assert.equal(calls, 1);
  assert.equal(view({ readable: false })(answer).kind, 'paused');
  const cleared = view({ readable: true, records: {} });
  assert.equal(cleared(original).kind, 'repair');
  assert.equal(cleared(answer).kind, 'recorded');
});

test('completing workflow navigation never announces assessed closure or writes assessment records', () => {
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const source=html.slice(html.indexOf('function markCycleStepDone()'),html.indexOf('function runCycleAction()'));
  const messages=[],destinations=[],state={attempts:[]},evidenceCycle={step:0,done:[]};
  const context=vm.createContext({CYCLE_STEPS:Array(7).fill({}),evidenceCycle,state,backupImportPrivate:()=>true,saveCycle(value){context.evidenceCycle=value;return true;},renderCycle(){},navigate:value=>destinations.push(value),toast:value=>messages.push(value),document:{getElementById:()=>({scrollIntoView(){}})}});
  vm.runInContext(source,context);
  for(let index=0;index<7;index++)vm.runInContext('markCycleStepDone()',context);
  assert.equal(context.evidenceCycle.done.length,7);
  assert.equal(state.attempts.length,0);
  assert.deepEqual(destinations,['repairs']);
  assert.match(messages.at(-1),/does not close the error/);
  assert.doesNotMatch(messages.join(' '),/Full evidence loop closed/);
  assert.match(html,/aria-label="Self-recorded workflow steps"/);
});
