import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';
import '../public/powerhouse/review-model.js';

const rules = globalThis.PowerhouseEvidence;
const review = globalThis.PowerhouseReview;
const today = '2024-03-20';
const topicKey = 'physics|0|0';
const original = { id:'a', subject:'physics', topicKey, question:'Original A', date:'2024-02-26',
  type:'topic-question', total:5, earned:0, error:'M' };
const transfer = { ...original, id:'b', date:'2024-02-29', question:'Different B', type:'fresh-transfer',
  sourceAttemptId:'a', earned:5, error:'', unaided:true, novelQuestion:true };
const delayed = { ...transfer, id:'c', type:'delayed-retest', question:'Different C', date:'2024-03-04' };
const slot = { id:'one', sourceAttemptId:'a', topicKey, stage:1, due:'2024-02-29', completedAt:null };
const second = { ...slot, id:'two', stage:2, due:'2024-03-04' };
const done = { ...slot, completedAt:transfer.date, completedByAttemptId:transfer.id };
const decision = (row, retests=[slot,second], attempts=[original]) =>
  rules.retestDecision(row, retests, attempts, true);
const data = (attempts, retests) => ({ratings:{}, attempts, retests});

test('feedback distinguishes blank scores from genuine zero and never closes a schedule', () => {
  const draft = { ...transfer, earned:null };
  const before = JSON.stringify([draft,slot,second]);
  assert.equal(decision(draft).reason,'marks');
  assert.equal(decision({...draft,earned:0}).reason,'score');
  assert.equal(decision({...draft,earned:5}).match, slot);
  assert.equal(JSON.stringify([draft,slot,second]),before);
});

test('feedback uses the same full-credit, independent, correctly linked rules as grading', () => {
  for (const [patch, reason] of [
    [{type:'reattempt'},'type'], [{sourceAttemptId:''},'source'], [{chainId:'other'},'conflict'],
    [{topicKey:'biology|0|0'},'topic'], [{date:'2024-02-26'},'date'], [{date:'2024-02-28'},'early'],
    [{question:' '},'reference'], [{question:'  ORIGINAL   A '},'repeat'], [{guesses:1},'audit'],
    [{trustedEarned:0},'audit'], [{error:'K'},'error'], [{unaided:false},'help'], [{novelQuestion:false},'fresh']
  ]) {
    const attempt = {...transfer,...patch};
    assert.equal(decision(attempt).reason, reason);
    assert.equal(rules.eligibleRetest(attempt,[slot,second],[original]),null);
  }
  assert.equal(decision(transfer).match,rules.eligibleRetest(transfer,[slot,second],[original]));
  assert.equal(decision(transfer,[done,second],[original,transfer]).reason,'schedule');
});

test('delayed feedback needs the actual transfer and keeps early or repeated questions open', () => {
  const rows = [original,transfer];
  assert.equal(decision(delayed).reason,'transfer');
  assert.equal(decision(delayed,[done,second]).reason,'transfer');
  assert.equal(decision({...delayed,question:transfer.question},[done,second],rows).reason,'repeat');
  assert.equal(decision({...delayed,date:'2024-03-03'},[done,second],rows).reason,'early');
  assert.equal(decision(delayed,[done,second],rows).match,second);
});

test('contradictory legacy links cannot earn transfer credit or unlock the next step during replay', () => {
  const conflict = {...transfer,chainId:'not-a'};
  const before = JSON.stringify([original,conflict,delayed,slot,second]);
  const replayed = rules.rebuildRetests([original,conflict,delayed],[slot,second],()=>assert.fail());
  assert.deepEqual(replayed,[slot,second]);
  assert.deepEqual(rules.actionableRetests(replayed),[slot]);
  assert.equal(JSON.stringify([original,conflict,delayed,slot,second]),before);
  const matching = rules.rebuildRetests([original,{...transfer,chainId:'a'},delayed],[slot,second],()=>assert.fail());
  assert.deepEqual(matching.map(r=>r.completedByAttemptId),['b','c']);
});

test('date-only history stays actionable in the summary, including when only the delayed date is due later', () => {
  const history = {...slot,completedAt:transfer.date};
  const raw = data([original,transfer],[history,{...second,due:'2024-04-01'}]);
  const before = JSON.stringify(raw);
  const normalized = review.normalize(raw,today);
  assert.equal(normalized.retests[0].completed,false);
  assert.equal(review.compact(raw,today).seven.due,1);
  assert.equal(decision(transfer,raw.retests).match,history);
  assert.equal(JSON.stringify(raw),before);
});

test('a missing or conflicting answer does not hide the transfer from weekly review', () => {
  const upcoming = {...second,due:'2024-04-01'};
  for (const row of [null,{...transfer,date:'2024-03-01'},{...transfer,chainId:'other'},{...transfer,type:'delayed-retest'}]) {
    assert.equal(review.compact(data(row?[original,row]:[original],[done,upcoming]),today).thirty.due,1);
  }
  const historical = data([original,{...transfer,sourceAttemptId:null}],[done,upcoming]);
  assert.equal(review.compact(historical,today).thirty.due,0);
  assert.equal(review.compact(data([original,transfer],[second,done]),today).thirty.due,1);
});

test('the queue keeps separate originals, real zero, latest uncredited checks and all due dates', () => {
  const old = {...transfer,id:'old',earned:1,date:'2024-02-27'};
  const recent = {...transfer,id:'again',earned:0,question:'Timing exercise',date:'2024-03-09'};
  const other = {...original,id:'o',question:'Another A'};
  const extra = {...slot,id:'extra',sourceAttemptId:'o',due:'2024-03-21'};
  const rows = [other,recent,original,old,{...transfer,id:'unlinked',sourceAttemptId:'',date:today}];
  const checks = [extra,second,slot];
  const before = JSON.stringify([rows,checks]);
  const queue = filter=>rules.queueReview(rows,checks,today,filter);
  assert.equal(queue().total,2);
  assert.equal(queue().due,1);
  assert.equal(queue().matches[0].source,original);
  assert.equal(queue().matches[0].recent.earned,0);
  assert.equal(queue({when:'later'}).matches[0].source,other);
  assert.equal(queue({when:'retry'}).matches.length,1);
  assert.equal(queue({stage:'2'}).matches.length,0);
  assert.equal(queue({subject:'biology'}).matches.length,0);
  assert.equal(queue({query:'TIMING 2024-02-26'}).matches[0].source,original);
  assert.equal(queue({query:'2024-03-21'}).matches[0].source,other);
  assert.equal(queue({when:'due'}).matches.length,1);
  assert.equal(JSON.stringify([rows,checks]),before);
});

test('a credited answer never appears as a failed retry on a duplicate slot', () => {
  const duplicate = {...slot,id:'also',due:'2024-03-01'};
  const rows = rules.queueReview([original,transfer],[done,duplicate,second],today);
  assert.equal(rows.matches.length,2);
  assert.equal(rows.matches[0].recent,undefined);
  assert.equal(rows.matches[1].recent,undefined);
});

test('subject, step and retry filters never relabel the wrong discipline or retest step', () => {
  const late = {...delayed,earned:2};
  const rows = [original,transfer,late];
  const pick = filter=>rules.queueReview(rows,[second,done],today,filter).matches;
  assert.equal(pick({subject:'physics',stage:'2',when:'retry'})[0].recent,late);
  assert.equal(pick({stage:'1'}).length,0);
  assert.equal(pick({subject:'chemistry'}).length,0);
  assert.equal(pick({query:'Original A'})[0].row,second);
});

const firstChecks=(rows,checks=[slot,second],subject='')=>rules.firstChecks(rows,checks,today,subject);
const initial={...original,earned:3};
const miss={...transfer, id:'miss', earned:0, error:'M',question:'First timed check'};
const later={...transfer,id:'later',date:'2024-03-02',question:'Later pass'};

test('first checks keep a genuine zero and include failures, even when a later check earned full marks', () => {
  const snapshot=data([later,initial,miss],[{...done,completedAt:later.date,completedByAttemptId:later.id},second]);
  const before=JSON.stringify(snapshot);
  const results=firstChecks(snapshot.attempts,snapshot.retests);
  assert.deepEqual(results.stages[0],{pairs:1,original:3,followUp:0,total:5,higher:0,same:0,lower:1,excluded:0});
  assert.equal(results.stages[1].pairs,0);
  assert.equal(firstChecks(snapshot.attempts,snapshot.retests,'chemistry').stages[0].pairs,0);
  assert.equal(JSON.stringify(snapshot),before);
  assert.ok(!JSON.stringify(results).includes('timed check'));
});

test('a later full pass cannot replace an unequal denominator, unsupported credit or a guessed first try', () => {
  for (const part of [{total:10},{guesses:1},{trustedEarned:2,earned:4},{error:'G'},{earned:null}]) {
    const result=firstChecks([initial,{...miss,...part},later]).stages[0];
    assert.equal(result.pairs,0);
    assert.equal(result.excluded,1);
  }
  assert.equal(firstChecks([{...initial,guesses:1},transfer]).stages[0].pairs,0);
});

test('only new unaided checks after the scheduled delay can enter the comparison', () => {
  for (const part of [{date:'2024-02-28'},{novelQuestion:false},{unaided:false},{subject:'biology'},
    {sourceAttemptId:'other'},{chainId:'other'},{topicKey:'physics|1|0'},{date:'2024-04-06'},
    {question:' ORIGINAL   A '},{type:'reattempt'}]) {
    assert.equal(firstChecks([initial,{...miss,...part}]).stages[0].pairs,0);
  }
  assert.equal(firstChecks([initial,{...miss,date:'2024-02-28'}],[{...slot,due:'2024-02-28'}]).stages[0].pairs,0);
});

test('same-day checks need an unambiguous order and later changes cannot erase an older first try', () => {
  const tied=firstChecks([initial,transfer,miss]).stages[0];
  assert.equal(tied.pairs,0);
  assert.equal(tied.excluded,1);
  const earlier={...miss,createdAt:'2024-02-29T04:00:00Z'};
  const newest={...transfer,createdAt:'2024-02-29T08:00:00Z'};
  assert.equal(firstChecks([initial,newest,earlier]).stages[0].followUp,0);
  assert.equal(firstChecks([initial,earlier,newest]).stages[0].followUp,0);
  const prior={...initial,date:'2024-01-20'};
  const rows=[prior,{...miss,date:'2024-01-26'},later];
  assert.equal(firstChecks(rows,[{...slot,due:'2024-01-23'}]).stages[0].pairs,0);
});

test('delayed outcomes require verified transfer proof, four days and a different question', () => {
  const attempts=[initial,transfer,delayed];
  const groups=firstChecks(attempts,[second,done]).stages;
  assert.equal(groups[0].higher,1);
  assert.equal(groups[1].higher,1);
  assert.equal(firstChecks(attempts).stages[1].pairs,0);
  assert.equal(firstChecks([initial,{...transfer,earned:0},delayed],[second,done]).stages[1].pairs,0);
  assert.equal(firstChecks([initial,transfer,{...delayed,question:transfer.question}],[done,second]).stages[1].pairs,0);
  const early={...delayed,date:'2024-03-03'};
  const wrongDue={...second,due:early.date};
  assert.equal(firstChecks([initial,transfer,early],[done,wrongDue]).stages[1].pairs,0);
  assert.equal(decision(early,[done,wrongDue],[initial,transfer]).reason,'early');
});

test('duplicate slots cannot double count a mark pair and a verified historical link remains usable', () => {
  const attempts=[initial,{...transfer,sourceAttemptId:null}];
  const expected=firstChecks(attempts,[done,{...slot,id:'duplicate'}]).stages[0];
  assert.equal(expected.pairs,1);
  assert.equal(expected.total,5);
  assert.equal(expected.higher,1);
  assert.equal(firstChecks([original,miss]).stages[0].same,1);
});

test('inconsistent claims are preserved for recovery, excluded from credit and do not invalidate unrelated work', () => {
  const source2={...initial,id:'second'};
  const proof2={...transfer,sourceAttemptId:source2.id,id:'good'};
  const valid={...done,id:'good-check',sourceAttemptId:source2.id,completedByAttemptId:proof2.id};
  const attempts=[initial,{...transfer,earned:0},source2,proof2];
  const raw=data(attempts,[valid,second,done]);
  const before=JSON.stringify(raw);
  const {proven,schedule}=rules.scheduleEvidence(raw.attempts,raw.retests,today);
  assert.deepEqual([...proven],[valid]);
  assert.equal(schedule[2].evidenceConflict,true);
  assert.equal(schedule[2].completedByAttemptId,done.completedByAttemptId);
  assert.equal(schedule[2].completedAt,null);
  assert.equal(review.normalize(raw,today).retests[2].completed,false);
  assert.equal(JSON.stringify(raw),before);
});

test('a single answer cited twice awards no scheduled credit even with rearranged history', () => {
  const duplicate={...done,id:'duplicate'};
  const history=[second,duplicate,done];
  const {proven,schedule}=rules.scheduleEvidence([original,transfer],history,today);
  assert.equal(proven.size,0);
  assert.deepEqual(rules.actionableRetests(schedule).map(r=>r.stage),[1,1]);
  assert.equal(review.compact(data([original,transfer],history),today).seven.due,2);
});
