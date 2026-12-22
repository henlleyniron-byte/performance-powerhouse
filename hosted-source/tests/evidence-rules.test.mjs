import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/evidence-rules.js';
const rules = globalThis.PowerhouseEvidence;
const source = {id:'original', topicKey:'biology|0|0', question:'2023 Q1', date:'2026-10-01'};
const retests = [1,2].map(stage => ({id:String(stage),sourceAttemptId:source.id,topicKey:source.topicKey,stage,due:stage===1?'2026-10-04':'2026-10-08',completedAt:null}));
const proof = {id:'new',sourceAttemptId:'original',topicKey:source.topicKey,question:'2024 Q2',date:'2026-10-08',type:'fresh-transfer',earned:5,total:5,guesses:0,error:'',unaided:true,novelQuestion:true};
test('only a successful unaided fresh question closes the matching due retest stage', () => {
  assert.equal(rules.eligibleRetest(proof,retests,[source]).id,'1');
  assert.equal(rules.eligibleRetest({...proof,type:'delayed-retest'},retests,[source]),null);
  const transferred = {...proof,id:'transfer',date:'2026-10-04'};
  const completed = retests.map(r=>r.stage===1?{...r,completedAt:'2026-10-04',completedByAttemptId:'transfer'}:r);
  assert.equal(rules.eligibleRetest({...proof,type:'delayed-retest',question:'2025 Q3'},completed,[source,transferred]).id,'2');
  assert.equal(rules.eligibleRetest({...proof,type:'delayed-retest'},completed,[source,transferred]),null);
  assert.equal(rules.eligibleRetest({...proof,sourceAttemptId:'different-source'},retests,[source]),null);
  for(const patch of [{type:'topic-question'},{type:'reattempt'},{earned:4},{error:'K'},{guesses:1},{unaided:false},{novelQuestion:false},{question:'  2023 Q1 '},{trustedEarned:4},{date:'2026-10-03'},{topicKey:'physics|0|0'}]) assert.equal(rules.eligibleRetest({...proof,...patch},retests,[source]),null,JSON.stringify(patch));
  assert.equal(rules.eligibleRetest({...proof,type:'delayed-retest',date:'2026-10-07'},retests,[source]),null);
  assert.equal(rules.eligibleRetest(proof,retests,[]),null);
});
test('restoring a cycle cannot invent progress from duplicate or skipped steps', () => {
  assert.deepEqual(rules.normalizeCycle({subject:'physics',step:2.5,done:[0,0,1,3,8]},['biology','chemistry','physics'],7),{subject:'physics',step:0,done:[0,1]});
});
test('date-only scheduling is exact at month, leap-year and year boundaries', () => {
  assert.equal(rules.addDays('2026-12-28',7),'2027-01-04');
  assert.equal(rules.addDays('2028-02-28',1),'2028-02-29');
  for(const date of ['2026-02-29','2026-02-31','2026-13-01','bad']) assert.equal(rules.validDate(date),false);
});
test('backup validation accepts a real round-trip shape and rejects corrupted evidence before mutation', () => {
  const valid = {profile:{name:'Student'},ratings:{'biology|0|0':2},syllabusProgress:{bio1:75},attempts:[{...proof,subject:'biology',type:'topic-question',unaided:false}],retests:[],dailyEntries:[]};
  const validate = data => rules.validateBackup(data,['biology|0|0'],['biology'],['topic-question'],['K'],'2026-10-08',['bio1']);
  assert.equal(validate(valid),valid);
  for(const patch of [{earned:6},{total:0},{date:'2026-02-31'},{date:'2026-10-09'},{topicKey:'biology|9|9'},{guesses:1.5},{id:'<img>'},{question:''},{trustedEarned:6}]) assert.throws(()=>validate({...valid,attempts:[{...valid.attempts[0],...patch}]}));
  assert.throws(()=>validate({...valid,attempts:[valid.attempts[0],valid.attempts[0]]}));
  assert.throws(()=>validate(JSON.parse('{"ratings":{},"attempts":[],"__proto__":{"bad":true}}')));
  assert.throws(()=>validate({...valid,retests:[{id:'check',sourceAttemptId:'missing',topicKey:'biology|0|0',stage:1,due:'2026-10-09'}]}));
  assert.equal(valid.attempts[0].earned,5);
});

test('unlinked new checks cannot close an error, while historical exact links remain replayable',()=>{assert.equal(rules.eligibleRetest({...proof,sourceAttemptId:null},retests,[source]),null);assert.equal(rules.completedLinks([{sourceAttemptId:'original',completedByAttemptId:'old',completedAt:'2026-10-04'}]).old,'original');assert.equal(rules.completedLinks([{sourceAttemptId:'original',completedByAttemptId:'old',completedAt:'2026-10-04'},{sourceAttemptId:'another',completedByAttemptId:'old',completedAt:'2026-10-04'}]).old,false);});

test('retest matching keeps the earliest due row for the selected source and preserves tied order', () => {
  const other = { ...source, id: 'other' };
  const row = retests[0];
  const earliest = { ...row, id: 'first', due: '2026-10-05' };
  const queue = [
    { ...row, id: 'unrelated', sourceAttemptId: other.id },
    { ...row, id: 'later', due: '2026-10-06' },
    { ...row, id: 'already-done', completedAt: '2026-10-04' },
    earliest,
    { ...earliest, id: 'same-day' },
  ];
  assert.equal(rules.eligibleRetest(proof, queue, [other, source]), earliest);
  const delayed = { ...proof, type: 'delayed-retest' };
  const transfer = { ...proof, id: 'other-transfer', sourceAttemptId: other.id, question: 'Different question' };
  const otherCompleted = { ...queue[0], completedAt: '2026-10-05', completedByAttemptId: transfer.id };
  assert.equal(rules.eligibleRetest(delayed, [otherCompleted, ...retests], [source, other, transfer]), null);
});

test('reassigning proof replays both sources and preserves unrelated history, IDs and extra fields', () => {
  const original = { ...source, type: 'topic-question', earned: 1, total: 5, error: 'K' };
  const other = { ...original, id: 'other', question: '2023 Q4' };
  const moved = { ...proof, sourceAttemptId: other.id };
  const legacy = { ...retests[0], id: 'legacy-check', sourceAttemptId: 'legacy', completedAt: '2026-10-07' };
  const before = [
    { ...retests[0], completedAt: proof.date, completedByAttemptId: proof.id, note: 'keep me' },
    { ...retests[1], due: '2026-10-12' },
    legacy,
    ...retests.map(row => ({ ...row, sourceAttemptId: other.id, id: 'other-' + row.stage })),
  ];
  const snapshot = structuredClone(before);
  const result = rules.rebuildRetests([moved, other, original], before, () => assert.fail('IDs must survive'), moved);
  assert.deepEqual(before, snapshot);
  assert.deepEqual(result.map(row => row.id), before.map(row => row.id));
  assert.deepEqual(result[0], { ...retests[0], note: 'keep me' });
  assert.deepEqual(result[1], retests[1]);
  assert.deepEqual(result[2], legacy);
  assert.equal(result[3].completedByAttemptId, proof.id);
  assert.equal(result[4].due, '2026-10-12');
  assert.deepEqual(rules.actionableRetests(result).map(row => row.id), ['1', 'legacy-check', 'other-2']);
});

test('a direct edit can clear a historical link and invalidate dependent proof without deleting attempts', () => {
  const original = { ...source, type: 'topic-question', earned: 1, total: 5, error: 'K' };
  const historical = { ...proof, sourceAttemptId: null };
  const delayed = { ...proof, id: 'later', date: '2026-10-12', question: '2025 Q3', type: 'delayed-retest' };
  const attempts = [delayed, historical, original];
  const before = [
    { ...retests[0], completedAt: proof.date, completedByAttemptId: historical.id },
    { ...retests[1], due: delayed.date, completedAt: delayed.date, completedByAttemptId: delayed.id },
  ];
  const makeId = () => assert.fail('The same two checks must be reopened');
  assert.deepEqual(rules.rebuildRetests(attempts, before, makeId), before);
  const after = rules.rebuildRetests(attempts, before, makeId, historical);
  assert.deepEqual(after, retests);
  assert.deepEqual(rules.rebuildRetests(attempts, after, makeId), retests);
  assert.equal(historical.sourceAttemptId, null);
  assert.equal(delayed.sourceAttemptId, original.id);
});

test('partial audit credit still queues checks and unsupported proof cannot close them', () => {
  const original = { ...source, type: 'topic-question', earned: 5, total: 5, trustedEarned: 4 };
  for (const patch of [{ unaided: 'false' }, { novelQuestion: 'yes' }, { guesses: -1 }, { question: '  ' }]) {
    const attempted = { ...proof, ...patch };
    let serial = 0;
    const result = rules.rebuildRetests([original, attempted], [], () => String(++serial));
    assert.deepEqual(result, retests);
    assert.deepEqual(rules.actionableRetests(result), [retests[0]]);
  }
});

test('a failed check preserves date-only history and a pass closes just the earliest matching row', () => {
  const original = { ...source, type: 'topic-question', earned: 0, total: 5, error: 'K' };
  const previous = [
    { ...retests[0], id: 'later', due: '2026-10-06' },
    { ...retests[0], completedAt: '2026-10-04' },
    retests[1],
  ];
  const makeId = () => assert.fail('No scheduled IDs should change');
  const failed = { ...proof, earned: 2, error: 'M' };
  const retained = rules.rebuildRetests([original, failed], previous, makeId, failed);
  assert.deepEqual(retained, previous);
  assert.deepEqual(rules.actionableRetests(retained).map(row => row.id), ['1', 'later']);
  const result = rules.rebuildRetests([original, proof], retained, makeId, proof);
  assert.deepEqual(result.map(row => row.id), ['later', '1', '2']);
  assert.deepEqual(result.filter(rules.hasProof).map(row => row.id), ['1']);
  assert.equal(result[2].due, '2026-10-12');
});

const backupSource = { ...source, subject: 'biology', type: 'topic-question', earned: 2, total: 5 };
const backupTransfer = { ...proof, subject: 'biology', id: 'transfer' };
const backupDelayed = { ...backupTransfer, id: 'delayed', type: 'delayed-retest', question: 'Another item', date: '2026-10-12' };
const transferred = { ...retests[0], completedAt: backupTransfer.date, completedByAttemptId: backupTransfer.id };
const retained = { ...retests[1], due: backupDelayed.date, completedAt: backupDelayed.date, completedByAttemptId: backupDelayed.id };
const validate = data => rules.validateBackup(data, [source.topicKey], ['biology'],
  ['topic-question', 'fresh-transfer', 'delayed-retest'], ['K'], '2026-10-15');

test('backup proof validation accepts reordered stages, historical links and date-only history without mutation', () => {
  const history = { ...transferred, id: 'history', completedByAttemptId: null };
  const data = {
    ratings: {}, attempts: [backupDelayed, backupSource, { ...backupTransfer, sourceAttemptId: null }],
    retests: [retained, history, { ...transferred, extra: 'preserved' }]
  };
  const before = structuredClone(data);
  assert.equal(validate(data), data);
  assert.deepEqual(data, before);
  assert.deepEqual(rules.actionableRetests(data.retests), [history]);
});

test('a backup cannot claim a retest with a missing, reused, mismatched or failed answer', () => {
  const other = { ...backupSource, id: 'other' };
  const attempts = [backupSource, backupTransfer, other];
  const invalid = (rows, answers = attempts) =>
    assert.throws(() => validate({ ratings: {}, attempts: answers, retests: rows }), /retest/i);
  invalid([{ ...transferred, completedByAttemptId: 'missing' }]);
  invalid([{ ...transferred, completedAt: '2026-10-09' }]);
  invalid([transferred, { ...transferred, id: 'duplicate' }]);
  invalid([{ ...transferred, sourceAttemptId: other.id }]);
  invalid([transferred], [{ ...backupSource, type: 'fresh-transfer' }, backupTransfer]);
  invalid([{ ...transferred, due: '2026-10-09' }]);
  const early = '2026-10-03';
  invalid([{ ...transferred, due: early, completedAt: early }], [backupSource, { ...backupTransfer, date: early }]);
  for (const patch of [{ earned: 0 }, { trustedEarned: 3 }, { unaided: false }, { guesses: 1 },
    { question: source.question }, { novelQuestion: false }, { type: 'delayed-retest' }]) {
    invalid([transferred], [backupSource, { ...backupTransfer, ...patch }]);
  }
});

test('a restored delayed check needs a proven transfer and four days even if its stored due date is earlier', () => {
  const invalid = (rows, answer = backupDelayed) => assert.throws(() => validate({
    ratings: {}, attempts: [backupSource, backupTransfer, answer], retests: rows
  }), /retest/i);
  invalid([retained]);
  invalid([retained, { ...transferred, completedByAttemptId: null }]);
  invalid([retained, transferred], { ...backupDelayed, question: backupTransfer.question });
  const early = '2026-10-09';
  invalid([{ ...retained, due: early, completedAt: early }, transferred], { ...backupDelayed, date: early });
});

test('an early schedule cannot offer or credit a check before its evidence window', () => {
  const early = { ...retests[0], due: backupSource.date };
  const later = { ...retests[1], id: 'later', due: '2026-10-14' };
  const history = { ...transferred, id: 'old', completedByAttemptId: null, completedAt: '2026-10-04' };
  const data = { ratings: {}, attempts: [backupSource, backupTransfer],
    retests: [later, retests[1], history, transferred] };
  const before = structuredClone(data);
  validate(data);
  const queue = rows => rules.actionableRetests(rows, data.attempts).map(r => [r.id, r.due]);
  assert.deepEqual(queue([early]), [['1', '2026-10-04']]);
  assert.deepEqual(queue(data.retests), [
    ['old', '2026-10-04'], ['2', '2026-10-12'], ['later', '2026-10-14']
  ]);
  const match = (answer, rows) => rules.eligibleRetest(answer, rows, data.attempts);
  assert.equal(match({ ...backupTransfer, date: '2026-10-03' }, [early]), null);
  assert.equal(match({ ...backupTransfer, date: '2026-10-04' }, [early]), early);
  assert.equal(match({ ...backupDelayed, date: '2026-10-11' }, [transferred, retests[1]]), null);
  assert.equal(match(backupDelayed, data.retests), retests[1]);
  assert.deepEqual(data, before);
});

test('editing notes and saving early answers cannot bring a restored check forward', () => {
  const later = [{ ...retests[0], due: '2026-10-09' }, { ...retests[1], due: '2026-10-15' }];
  const before = structuredClone(later);
  const original = { ...backupSource, note: 'Fictional correction' };
  const attempts = [original];
  const keepIds = () => assert.fail('Keep both existing check IDs');
  validate({ ratings: {}, attempts, retests: later });
  assert.deepEqual(rules.rebuildRetests(attempts, later, keepIds, original), later);

  function save(answer, rows) {
    attempts.push(answer);
    const result = rules.rebuildRetests(attempts, rows, keepIds, answer);
    validate({ ratings: {}, attempts, retests: result });
    return result;
  }
  assert.deepEqual(save(backupTransfer, later), before);
  const fresh = { ...backupTransfer, id: 'on-time', date: later[0].due, question: 'Fictional transfer' };
  const linked = save(fresh, later);
  assert.equal(linked[0].completedByAttemptId, fresh.id);
  assert.deepEqual(linked[1], later[1]);
  assert.deepEqual(save({ ...backupDelayed, date: '2026-10-14' }, linked), linked);
  const done = save({ ...backupDelayed, id: 'final', date: later[1].due, question: 'Fictional retest' }, linked);
  assert.deepEqual(done.map(r => [r.id, r.due, r.completedByAttemptId]),
    [['1', '2026-10-09', 'on-time'], ['2', '2026-10-15', 'final']]);
  assert.deepEqual(later, before);
});

test('undoing a late transfer recovers the saved delay without waiving the four-day minimum', () => {
  const rows = [retests[0], { ...retests[1], due: '2026-10-14' }];
  const fresh = { ...backupTransfer, date: '2026-10-11' };
  const attempts = [backupSource, fresh];
  const keepIds = () => assert.fail('Keep both existing check IDs');
  const linked = rules.rebuildRetests(attempts, rows, keepIds, fresh);
  validate({ ratings: {}, attempts, retests: linked });
  assert.equal(rules.actionableRetests(linked, attempts)[0].due, '2026-10-15');
  assert.equal(rules.eligibleRetest({ ...backupDelayed, date: rows[1].due }, linked, attempts), null);
  assert.deepEqual(rules.rebuildRetests([backupSource], linked, keepIds, { id: fresh.id }), rows);
});

test('correcting an original date moves generated checks but respects a later saved date', () => {
  const previous = { ...backupSource, date: '2026-10-03' };
  const old = [{ ...retests[0], due: '2026-10-06' }, { ...retests[1], due: '2026-10-10' }];
  const correct = rows => rules.rebuildRetests([backupSource], rows, () => assert.fail(), backupSource, previous);
  assert.deepEqual(correct(old), retests);
  const custom = { ...old[1], due: '2026-10-15' };
  assert.deepEqual(correct([old[0], custom]), [retests[0], custom]);
});

test('a backup preserves matching legacy links and rejects conflicting originals without changing the input', () => {
  for (const sourceAttemptId of [backupSource.id, null, '']) {
    const answer = { ...backupTransfer, sourceAttemptId, chainId: backupSource.id };
    const data = { ratings: {}, attempts: [backupSource, answer], retests: [transferred] };
    const saved = structuredClone(data);
    assert.equal(validate(data), data);
    assert.deepEqual(data, saved);
    const conflict = structuredClone(data);
    conflict.attempts[1].chainId = 'another-original';
    const originalBytes = JSON.stringify(conflict);
    assert.throws(() => validate(conflict), /retest answer.*different original/i);
    assert.equal(JSON.stringify(conflict), originalBytes);
  }
});

test('replaying a check with conflicting original IDs keeps it uncredited and restorable', () => {
  const other = { ...backupSource, id: 'other', question: 'Another original' };
  const answer = { ...backupTransfer, chainId: other.id };
  const attempts = [backupSource, other, answer];
  const rows = [...retests, ...retests.map(row => ({
    ...row, id: 'other-' + row.id, sourceAttemptId: other.id
  }))];
  const data = { ratings: {}, attempts, retests: rows };
  const before = structuredClone(data);
  validate(data);
  const replayed = rules.rebuildRetests(attempts, rows, () => assert.fail('Keep both schedules'), backupSource);
  assert.deepEqual(replayed, rows);
  assert.deepEqual(data, before);
  validate({ ...data, retests: replayed });
});
