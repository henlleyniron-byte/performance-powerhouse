import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';

const rules = globalThis.PowerhouseEvidence;
const today = '2024-03-20';
const original = Object.freeze({
  id:'original', type:'topic-question', subject:'physics', topicKey:'physics|0|0', question:'Fictional A',
  date:'2024-02-26', earned:1, total:5, error:'M'
});
const transfer = Object.freeze({
  ...original, id:'transfer', type:'fresh-transfer', question:'Fictional B', sourceAttemptId:original.id,
  date:'2024-02-29', earned:5, error:'', unaided:true, novelQuestion:true
});
const delayed = Object.freeze({...transfer, id:'delayed', type:'delayed-retest', question:'Fictional C', date:'2024-03-04'});
const first = Object.freeze({id:'first', sourceAttemptId:original.id, stage:1, topicKey:original.topicKey, due:transfer.date, completedAt:null});
const second = Object.freeze({...first, id:'second', stage:2, due:delayed.date});
const proven = Object.freeze({...first, completedAt:transfer.date, completedByAttemptId:transfer.id});
const unchangedId = () => assert.fail('Existing IDs must survive replay');
const validate = data => rules.validateBackup(data, [original.topicKey], ['physics'],
  ['topic-question','fresh-transfer','delayed-retest'], ['M'], today);
const pairs = (answers, checks=[first,second]) => rules.firstChecks([original,...answers], checks, today).stages[0];
const retry = (answers, filter={}, checks=[first,second]) =>
  rules.queueReview([original,...answers],checks,today,filter).matches;
const timed = (id, createdAt, earned=1) => ({...transfer,id,question:'Fictional '+id,createdAt,earned,error:'M'});
const permutations = rows => rows.length < 2 ? [rows] : rows.flatMap((item,i) =>
  permutations(rows.filter((_,j)=>j!==i)).map(others=>[item,...others]));

test('a valid single later transfer floor survives preview, replay, a same-date edit and round-trip', () => {
  const later = Object.freeze({...first, due:'2024-03-08', extra:'keep this field'});
  const saved = {ratings:{}, attempts:[original], retests:[later]};
  validate(saved);
  const before = JSON.stringify(saved);
  const early = rules.retestDecision(transfer, saved.retests, saved.attempts, true);
  assert.equal(early.reason, 'early');
  const checks = rules.rebuildRetests([original,transfer], saved.retests, ()=>'new', transfer, saved.attempts);
  assert.deepEqual(checks[0], later);
  assert.equal(checks[1].stage, 2);
  const edited = {...original, earned:2};
  const replay = rules.rebuildRetests([edited,transfer], checks, unchangedId, edited, [original,transfer]);
  assert.deepEqual(replay, checks);
  assert.deepEqual(rules.rebuildRetests([edited,transfer], checks, unchangedId), checks);
  const due = {...transfer,id:'eligible',date:later.due};
  const result = rules.rebuildRetests([edited,transfer,due], replay, unchangedId, due);
  assert.equal(result[0].completedByAttemptId, due.id);
  assert.equal(result[1].due, '2024-03-12');
  validate({ratings:{},attempts:[edited,transfer,due],retests:result});
  assert.equal(JSON.stringify(saved), before);
});

test('moving an original earlier recalculates derived dates and keeps later non-derived bounds', () => {
  const changed = {...original,date:'2024-02-22'};
  const recalc = checks => rules.rebuildRetests([changed], checks, unchangedId, changed, [original]);
  assert.deepEqual(recalc([first,second]).map(r=>r.due), ['2024-02-25','2024-02-29']);
  const custom = [{...first,due:'2024-03-08'},{...second,due:'2024-03-16'}];
  assert.deepEqual(recalc(custom), custom);
});

test('a later delayed date blocks early credit and survives unlinking while generated dates reset', () => {
  const transferred = {...transfer,date:'2024-03-06'};
  const closed = {...proven,completedAt:transferred.date};
  const late = {...second,due:'2024-03-14'};
  const check = {...delayed,date:'2024-03-11'};
  const previous = [closed,late];
  const attempts = [original,transferred];
  assert.equal(rules.retestDecision(check,previous,attempts,true).reason, 'early');
  assert.deepEqual(rules.rebuildRetests([...attempts,check],previous,unchangedId,check,attempts), previous);
  const unlink = {...transferred,sourceAttemptId:null};
  const reopen = row => rules.rebuildRetests([original,unlink],[closed,row],unchangedId,unlink,attempts);
  assert.deepEqual(reopen(late), [first,late]);
  assert.deepEqual(reopen({...late,due:'2024-03-10'}), [first,second]);
});

test('retry search ignores conflicting chains and unrelated subjects, topics or dates', () => {
  for (const patch of [{subject:'biology',topicKey:'biology|0|0',chainId:'other'},
    {subject:'biology'}, {topicKey:'physics|0|1'}, {chainId:'other'}, {date:'2024-02-31'}, {date:'2024-03-22'}]) {
    const row = {...transfer, ...patch};
    assert.equal(retry([row],{when:'retry'}).length,0);
    assert.equal(retry([row],{query:'Fictional B'}).length,0);
    assert.equal(retry([row])[0].recent,undefined);
  }
  const matching = {...transfer,chainId:original.id,earned:0};
  assert.equal(retry([matching],{when:'retry'})[0].recent,matching);
});

test('retry order uses actual instants and suppresses only an ambiguous latest day', () => {
  const offset = timed('offset','2024-02-29T12:00:00+05:30');
  const last = timed('latest','2024-02-29T07:00:00Z',0);
  const twin = timed('twin','2024-02-29T12:30:00+05:30');
  const missing = timed('missing',undefined);
  for (const rows of [[offset,last],[last,offset]]) assert.equal(retry(rows)[0].recent,last);
  for (const rows of permutations([last,twin,offset])) assert.equal(retry(rows)[0].recent,undefined);
  for (const rows of permutations([offset,missing,last])) {
    assert.equal(retry(rows)[0].recent,undefined);
    assert.equal(retry([...rows,{...last,id:'tomorrow',date:'2024-03-01'}])[0].recent.id,'tomorrow');
  }
});

test('first and latest depend on their own ties regardless of the order of same-day attempts', () => {
  const a = timed('zero','2024-02-29T07:00:00Z',0);
  const b = timed('one','2024-02-29T10:00:00Z');
  const c = timed('two','2024-02-29T10:00:00Z',2);
  const d = timed('three','2024-02-29T11:00:00Z',3);
  for (const rows of permutations([a,b,c])) {
    assert.equal(pairs(rows).pairs,1);
    assert.equal(pairs(rows).followUp,0);
    assert.equal(retry(rows)[0].recent,undefined);
  }
  for (const rows of permutations([b,c,d])) {
    assert.equal(pairs(rows).excluded,1);
    assert.equal(retry(rows)[0].recent,d);
  }
  for (const rows of permutations([a,b,{...c,createdAt:undefined}])) assert.equal(pairs(rows).excluded,1);
});

test('a disputed first answer cannot earn a mark pair, become a retry or promote a later pass', () => {
  const later = {...transfer,id:'later',date:'2024-03-09'};
  const checks = [proven,{...proven,id:'duplicate'},second];
  const evidence = rules.scheduleEvidence([original,transfer],checks,today);
  assert.equal(evidence.proven.size,0);
  assert.equal(retry([transfer],{when:'retry'},evidence.schedule).length,0);
  for (const answers of [[transfer],[transfer,later],[later,transfer],[{...transfer,sourceAttemptId:null},later]]) {
    const outcome = pairs(answers,checks);
    assert.equal(outcome.pairs,0);
    assert.equal(outcome.excluded,1);
  }
  const earlier = {...transfer,id:'earlier',date:'2024-02-29',createdAt:'2024-02-29T03:00:00Z',earned:0,error:'M'};
  assert.equal(pairs([earlier,{...transfer,createdAt:'2024-02-29T08:00:00Z'}],checks).followUp,0);
  assert.equal(pairs([earlier,{...transfer,createdAt:'2024-02-29T08:00:00Z'}],checks).pairs,1);
});

test('a disputed delayed answer leaves the independent transfer and its score intact', () => {
  const row = {...second,completedAt:delayed.date,completedByAttemptId:delayed.id};
  const checks = [row,proven,{...row,id:'other'}];
  const attempts = [original,transfer,delayed,{...delayed,id:'later',date:'2024-03-05'}];
  const before = JSON.stringify([attempts,checks]);
  const [a,b] = rules.firstChecks(attempts,checks,today).stages;
  assert.equal(a.pairs,1);
  assert.equal(b.excluded,1);
  assert.equal(b.pairs,0);
  assert.equal(JSON.stringify([attempts,checks]),before);
});
