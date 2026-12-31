import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';
import '../public/data-safety/safe-store.js';
import '../public/powerhouse/verification.js';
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

function ledgerFor(state, records = {}, day = '2028-03-19') {
  // A local copy can contain incomplete or inconsistent claims that a new
  // backup import rejects. Exercise the real table filter on that copy.
  globalThis.TrinityStore.core(state);
  const context = {
    state, PowerhouseEvidence:E, PowerhouseRecordReview:globalThis.PowerhouseRecordReview,
    PowerhouseVerification:globalThis.PowerhouseVerification,
    todayISO:() => day, window:{PowerhouseVerificationDesk:{snapshot:() => ({readable:true, records})}},
    filters:{search:'', range:'all', subject:'all', type:'all', error:'all'}
  };
  const script = section('index.html', 'let checkedSchedule;', 'function openRetestDesk(') +
    section('powerhouse/app.js', 'function reviewer()', 'function renderLedger(');
  return runInNewContext(script + '(stage => {filters.stage=stage; return filtered().map(a => a.id);})', context);
}

for (const [name, damage] of [
  ['lost marks', data => { data.attempts[1] = {...transfer, earned:1}; }],
  ['missing completion day', data => { delete data.retests[1].completedAt; }],
  ['reused answer', data => { data.retests.push({...data.retests[1], id:'again'}); }],
  ['undated duplicate', data => { data.retests.push({...data.retests[1], id:'again', completedAt:null}); }]
]) {
  test('review a disputed transfer with ' + name + ' without blocking its neighbour', () => {
    const data = restored(true);
    damage(data);
    data.attempts.push({...original, id:'other'});
    data.retests.push({id:'third', sourceAttemptId:'other', stage:1, topicKey, due:'2028-03-01'});
    const before = JSON.stringify(data);
    const filter = ledgerFor(data);
    assert.deepEqual([...filter('ready')], ['other']);
    assert.deepEqual([...filter('repair')].sort(), ['a','b']);
    const {schedule, transfers} = E.scheduleEvidence(data.attempts, data.retests, '2028-03-19');
    assert.equal(transfers.size, 0);
    assert.equal(schedule[1].evidenceConflict, true);
    assert.equal(E.retestDecision({...transfer, date:'2028-03-19'}, schedule, data.attempts, true).reason, 'conflict');
    assert.deepEqual(suggestions(data, '2028-03-19').map(card => card.id), ['core-retest:third:2028-03-01']);
    assert.deepEqual(globalThis.PowerhousePlanning.candidates(data.attempts, data.retests, '2028-03-19')
      .filter(t => t.type === 'retest').map(t => t.id), ['third']);
    assert.equal(JSON.stringify(data), before);
  });
}

test('a disputed delayed result is not labelled recorded and keeps its valid transfer', () => {
  const data = restored(true);
  data.attempts.push({...delayed, date:'2028-03-15', unaided:false});
  Object.assign(data.retests[0], {completedAt:'2028-03-15', completedByAttemptId:'c'});
  const filter = ledgerFor(data);
  assert.deepEqual([...filter('recorded')], []);
  assert.deepEqual([...filter('repair')].sort(), ['a','b','c']);
  const {transfers, proven} = E.scheduleEvidence(data.attempts, data.retests, '2028-03-19');
  assert.equal(transfers.get('a'), data.retests[1]);
  assert.deepEqual([...proven], [data.retests[1]]);
});

test('date-only history and a valid older link still reach their own practice filters', () => {
  const data = restored(true);
  data.attempts[1] = {...transfer, sourceAttemptId:null};
  data.retests[0].completedAt = '2028-03-10';
  assert.deepEqual([...ledgerFor(data, {}, '2028-03-11')('waiting')].sort(), ['a','b']);
  assert.deepEqual([...ledgerFor(data, {}, '2028-03-12')('ready')].sort(), ['a','b']);
});

test('a separate verification chain still uses its seven-day rule and key hold', () => {
  const data = restored(true);
  data.attempts.push({...transfer, id:'retry', type:'reattempt', date:'2028-03-02', question:original.question});
  data.retests[1].completedByAttemptId = 'missing';
  const chain = {originalId:'a', skill:'sign', diagnosis:'wrong direction', repair:'redraw',
    markingSource:'checked example', reattemptId:'retry', transferId:'b', confirmSkill:true};
  assert.equal(ledgerFor(data, {a:chain}, '2028-03-14')('waiting').length, 3);
  assert.equal(ledgerFor(data, {a:chain}, '2028-03-15')('ready').length, 3);
  assert.equal(ledgerFor(data, {a:{...chain, keyHold:true}})('repair').length, 3);
});

for (const file of ['index.html', 'al-performance-command-centre.html']) {
  test(file + ' does not award or replace disputed proof when saving a note', () => {
    const handlers = section(file, 'function completeEligibleRetests(', 'function actionableRetests(');
    for (const kind of ['missing day', 'duplicate', 'missing answer', 'failed', 'valid']) {
      const state = restored(true);
      const claim = state.retests[1];
      if (kind === 'missing day') delete claim.completedAt;
      if (kind === 'duplicate') state.retests.push({...claim, id:'again', completedAt:null});
      if (kind === 'missing answer') claim.completedByAttemptId = 'absent';
      if (kind === 'failed') state.attempts[1] = {...transfer, earned:1, error:'M'};
      const originalRows = JSON.stringify(state.retests);
      const context = {state, PowerhouseEvidence:E, uid:() => assert.fail('unexpected ID'),
        privateRetests:() => true, window:{}, confirm:() => assert.fail('unexpected change')};
      runInNewContext(handlers, context);
      const edit = {...state.attempts[1], note:'Rechecked units'};
      const closed = context.completeEligibleRetests(edit, [original,edit]);
      const after = context.state;
      const valid = kind === 'valid';
      assert.equal(closed, valid, kind);
      assert.equal(E.scheduleEvidence(after.attempts, after.retests, '2028-03-19').proven.size, +valid, kind);
      assert.equal(JSON.stringify(after.retests), originalRows, kind);
      assert.equal(after.attempts[1].note, edit.note);
    }
  });
}

test('saving a delayed check rechecks cross-original claims on both answers', () => {
  const data = restored(true);
  const final = {...delayed, date:'2028-03-13'};
  data.attempts.push(final, {...original, id:'other'});
  Object.assign(data.retests[0], {completedAt:final.date, completedByAttemptId:final.id});
  assert.equal(E.creditedCheck(final, data.attempts, data.retests), true);
  for (const row of data.retests) {
    const duplicate = {...row, id:'also', sourceAttemptId:'other', completedAt:null};
    for (const rows of [[duplicate,...data.retests], [...data.retests,duplicate]]) {
      assert.equal(E.creditedCheck(final, data.attempts, rows), false);
      assert.equal(E.creditedCheck(transfer, data.attempts, rows), row.stage === 2);
    }
  }
});

test('removing a real answer reopens the same transfer without reserving a missing ID', () => {
  const data = restored(true);
  const rows = E.rebuildRetests([original], data.retests, () => assert.fail('unexpected ID'),
    {id:transfer.id}, data.attempts);
  assert.deepEqual(rows.map(r => r.id), ['two','one']);
  assert.ok(rows.every(r => !r.completedByAttemptId));
  assert.deepEqual(E.actionableRetests(rows).map(r => r.id), ['one']);
});

test('a new check cannot silently take an incomplete or missing link', () => {
  const next = {...transfer, id:'new', question:'Fictional wave D', date:'2028-03-21'};
  for (const defect of [{completedAt:null}, {completedByAttemptId:'absent'}]) {
    const data = restored(true);
    Object.assign(data.retests[1], defect);
    const before = JSON.stringify(data.retests);
    const attempts = [...data.attempts,next];
    const rows = E.rebuildRetests(attempts, data.retests, () => assert.fail('unexpected ID'), next, data.attempts);
    assert.equal(JSON.stringify(rows), before);
    assert.equal(E.creditedCheck(next, attempts, rows), false);
    assert.equal(E.creditedCheck(transfer, attempts, rows), false);
  }
});

test('a changed mark alongside a note still reopens the check', () => {
  const data = restored(true);
  const edit = {...transfer, earned:0, error:'M', note:'Corrected the mark'};
  const attempts = [original,edit];
  const rows = E.rebuildRetests(attempts, data.retests, () => assert.fail('unexpected ID'), edit, data.attempts);
  assert.equal(E.creditedCheck(edit, attempts, rows), false);
  assert.deepEqual(E.actionableRetests(rows).map(row => row.id), ['one']);
});

test('removing an original or its incomplete answer leaves no dangling reminder', () => {
  const data = restored(true);
  const broken = data.retests[1];
  broken.completedAt = null;
  const other = {...original, id:'other'};
  const neighbour = {...broken, id:'third', sourceAttemptId:other.id, completedByAttemptId:null};
  data.attempts.push(other);
  data.retests.push(neighbour);
  const saved = JSON.stringify(data);
  for (const id of [original.id, transfer.id]) {
    const attempts = data.attempts.filter(a => a.id !== id);
    const retests = E.rebuildRetests(attempts, data.retests, () => assert.fail('unexpected ID'), {id}, data.attempts);
    assert.ok(retests.includes(neighbour));
    assert.deepEqual(retests.map(r => r.id), id === original.id ? ['third'] : ['two','one','third']);
    E.validateBackup({attempts,retests,ratings:{}}, [topicKey], ['physics'],
      ['topic-question','fresh-transfer','delayed-retest'], ['M'], '2028-03-19');
    assert.equal(JSON.stringify(data), saved);
  }
});

function manualCheck(state, check) {
  const values = {
    'v6-edit-id':state.attempts.some(a => a.id === check.id) ? check.id : '',
    'v6-source-id':check.sourceAttemptId, 'attempt-subject':check.subject,
    'attempt-topic':check.topicKey, 'attempt-date':check.date, 'attempt-type':check.type,
    'attempt-question':check.question, 'attempt-note':'Test annotation', 'attempt-confidence':'high',
    'marks-earned':String(check.earned), 'marks-total':'3', 'trusted-earned':'',
    'attempt-items':'1', 'attempt-guesses':'0', 'attempt-error':check.error, 'attempt-minutes':'5'
  };
  const fields = Object.fromEntries(Object.entries(values).map(([id,value]) => [id,{value}]));
  fields['attempt-dialog'] = {open:true, close() { this.open = false; }};
  fields['attempt-unaided'] = fields['attempt-novel'] = {checked:true};
  const feedback = fields['rt-feedback'] = {hidden:true};
  const ledger = {readable:true, records:{}};
  const effects = [];
  const context = {state, $:id => fields[id], shareSafeMode:false, todayISO:() => '2028-03-12',
    PowerhouseEvidence:E, PowerhouseModel:globalThis.PowerhouseModel, uid:() => check.id,
    window:{PowerhouseVerificationDesk:{snapshot:() => ledger, reviewSavedCheck:() => false},
      PowerhouseAttemptDraft:{logCommitted:id => effects.push('cleared ' + id)}},
    privateRetests:() => true, snapshotState:() => true, approveCorrection:() => true,
    saveState() { effects.push('saved'); return true; }, rememberAttemptContext(){}, refreshAll(){}, toast(){}};
  runInNewContext(section('index.html','let checkedSchedule;', 'function openRetestDesk(') +
    section('index.html','function completeEligibleRetests(', 'function actionableRetests(') +
    section('index.html','function submitAttempt(', 'const CYCLE_KEY ='), context);
  return {context, ledger, fields, feedback, effects, submit:() => context.submitAttempt({preventDefault(){}})};
}

const keyHold = {originalId:'a', keyHold:true, markingSource:'Private key detail'};
for (const check of [transfer, {...delayed,date:'2028-03-12'}]) {
  test(check.type + ' rechecks the marking hold when the manual form is submitted', () => {
    const data = restored(check.type === 'delayed-retest'), raw = JSON.stringify(data);
    const {context, ledger, fields, feedback, effects, submit} = manualCheck(data, check);
    assert.ok(E.retestDecision(check,context.scheduledEvidence().schedule,data.attempts,true).match);
    ledger.records.a = keyHold;
    submit();
    assert.deepEqual(effects, []);
    assert.equal(context.state, data);
    assert.equal(JSON.stringify(data), raw);
    assert.equal(fields['attempt-dialog'].open, true);
    assert.equal(fields['attempt-question'].value, check.question);
    assert.equal(feedback.hidden, false);
    assert.match(feedback.textContent, /No error linked/);
    assert.match(feedback.textContent, /hold/i);
    assert.doesNotMatch(feedback.textContent, /Private key detail/);
    delete ledger.records.a;
    submit();
    assert.deepEqual(effects, ['saved','cleared ' + check.id]);
    assert.ok(E.creditedCheck(check,context.state.attempts,context.state.retests));
  });
}

test('an unreadable ledger preserves the form and still allows an explicit practice-only save', () => {
  const data = restored(false), form = manualCheck(data,transfer);
  form.ledger.readable = false;
  form.submit();
  assert.deepEqual(form.effects, []);
  assert.equal(form.context.state, data);
  assert.match(form.feedback.textContent, /ledger/i);
  form.fields['v6-source-id'].value = '';
  form.submit();
  assert.deepEqual(form.effects, ['saved','cleared b']);
  assert.equal(form.context.state.attempts.at(-1).sourceAttemptId, null);
  assert.deepEqual(form.context.state.retests, data.retests);
});

test('holds leave existing credit, other originals and unsuccessful work alone', () => {
  for (const [data, check, id, credited] of [
    [restored(true), transfer, 'a', true],
    [restored(false), transfer, 'other', true],
    [restored(false), {...transfer,earned:1,error:'M'}, 'a', false]
  ]) {
    const form = manualCheck(data,check);
    form.ledger.records[id] = {...keyHold,originalId:id};
    form.submit();
    assert.deepEqual(form.effects, ['saved','cleared b']);
    const {attempts, retests} = form.context.state;
    assert.equal(E.creditedCheck(check,attempts,retests), credited);
    assert.equal(attempts.at(-1).note, 'Test annotation');
  }
});

test('held duplicate reminders keep the proven slot and both saved identifiers', () => {
  const data = restored(true);
  data.retests[0].due = '2028-03-12';
  data.retests.splice(1, 0, {...data.retests[1],id:'also',completedByAttemptId:null,completedAt:null});
  E.validateBackup(data,[topicKey],['physics'],['topic-question','fresh-transfer'],['M'],'2028-03-12');
  const form = manualCheck(data,{...transfer,id:'new',question:'Control',earned:1,error:'M'});
  form.ledger.records.a = keyHold;
  form.submit();
  assert.deepEqual(form.effects,['saved','cleared new']);
  const after = form.context.state.retests;
  assert.deepEqual(after.map(row => row.id),['two','also','one']);
  assert.equal(after[1].completedByAttemptId ?? null, null);
  assert.equal(after[2].completedByAttemptId,transfer.id);
  assert.equal(after[0].due,'2028-03-12');
});

test('changing the question on a held proof cannot reuse its previous credit', () => {
  const data = restored(true);
  data.retests[0].due = '2028-03-12';
  const form = manualCheck(data,{...transfer,question:'Different wave example'});
  form.ledger.records.a = keyHold;
  form.submit();
  assert.deepEqual(form.effects, []);
  assert.equal(form.context.state, data);
});

test('repairing a low score on hold cannot turn a previously unproven link into proof', () => {
  const data = restored(false);
  data.attempts.push({...transfer, earned:1, error:'M'});
  const form = manualCheck(data, transfer);
  form.ledger.records.a = keyHold;
  form.submit();
  assert.deepEqual(form.effects, []);
  assert.equal(form.context.state, data);
});

test('removing an answer during a hold cannot promote a substitute or erase the reminder', () => {
  const data = restored(true);
  data.retests[0].due = '2028-03-12';
  data.attempts.push({...transfer, id:'spare', question:'Another wave', date:'2028-03-09'});
  const {context, ledger, effects} = manualCheck(data, transfer);
  ledger.records.a = keyHold;
  context.confirm = context.backupImportPrivate = () => true;
  context.deleteAttempt('b');
  assert.deepEqual(effects,['saved']);
  assert.deepEqual(context.state.retests.map(row => row.id),['two','one']);
  assert.ok(context.state.attempts.some(row => row.id === 'spare'));
  assert.equal(context.state.retests.some(E.hasProof),false);
});

test('open feedback follows verification changes and clears in share mode', () => {
  const {context, fields, ledger, feedback, effects} = manualCheck(restored(false),transfer);
  const events = {};
  const target = {addEventListener(type,handler) { events[type] = handler; }};
  context.window.addEventListener = target.addEventListener;
  Object.assign(context, {document:{...target,getElementById:context.$}, form:target, field:{after(){}},
    sourceId:fields['v6-source-id'], attemptDialog:Object.assign(fields['attempt-dialog'],target)});
  runInNewContext(section('workspace-shell/shell.js','const feedback = document.getElementById', 'new MutationObserver('),context);
  events.input();
  assert.match(feedback.textContent,/meets the scheduled/i);
  ledger.records.a = keyHold;
  events['powerhouse-verification-changed']?.();
  assert.match(feedback.textContent,/hold/i);
  assert.doesNotMatch(feedback.textContent,/Private key detail/);
  context.privateRetests = () => false;
  events['powerhouse-share-state']();
  assert.equal(feedback.hidden,true);
  assert.equal(feedback.textContent,'');
  assert.deepEqual(effects,[]);
});
