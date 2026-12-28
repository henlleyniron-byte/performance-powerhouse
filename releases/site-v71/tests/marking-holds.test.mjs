import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';
import '../public/powerhouse/launchpad-model.js';
import '../public/powerhouse/planning.js';
import '../public/powerhouse/review-model.js';

const E=globalThis.PowerhouseEvidence, L=globalThis.PowerhouseLaunchpad;
const P=globalThis.PowerhousePlanning, M=globalThis.PowerhouseReview;
const today='2026-07-18',topicKey='physics|0|0';
const original=id=>({id,subject:'physics',topicKey,question:'Synthetic '+id,date:'2026-07-01',type:'topic-question',earned:2,total:5,error:'M',guesses:0});
const stages=id=>[1,2].map(stage=>({id:id+stage,sourceAttemptId:id,topicKey,stage,due:stage===1?'2026-07-04':'2026-07-08'}));
const live=records=>({readable:true,records});
const hold=id=>({originalId:id,markingSource:'Synthetic key',keyHold:true});
const resolve=(attempts,checks,ledger)=>E.availableChecks(E.scheduleEvidence(attempts,checks,today).schedule,ledger);

test('saved key holds apply to the exact original across all views and preserve the raw schedule',()=>{
  const attempts=['a','b','c'].map(original),retests=attempts.flatMap(a=>stages(a.id));
  const value={attempts,retests,ratings:{}},raw=JSON.stringify(value);
  for(let mask=0;mask<8;mask++){
    const records=Object.fromEntries(attempts.flatMap(({id},i)=>mask&(1<<i)?[[id,hold(id)]]:[]));
    const ledger=live(records),available=resolve(attempts,retests,ledger);
    const allowed=attempts.map(a=>a.id).filter(id=>!Object.hasOwn(records,id));
    assert.equal(available.held,3-allowed.length);
    assert.deepEqual(E.actionableRetests(available.rows).map(r=>r.sourceAttemptId),allowed);
    assert.deepEqual(P.candidates(attempts,retests,today,records).filter(t=>t.type==='retest').map(t=>t.source),allowed);
    const queue=L.queue({snapshots:{core:{data:value}},errors:[]},today,null,ledger);
    assert.equal(queue.filter(r=>r.id.startsWith('core-retest:')).length,allowed.length);
    const report=M.compact({...value,retests:available.rows},today);
    assert.equal(report.seven.due,allowed.length);
    assert.equal(report.thirty.due,allowed.length);
    assert.doesNotMatch(JSON.stringify(report),/Synthetic|markingSource|keyHold/);
    assert.equal(JSON.stringify(value),raw);
  }
});

test('unreadable or incomplete verification pauses proposals, preserving unrelated records',()=>{
  const attempts=[original('a')],retests=stages('a');
  for(const ledger of [undefined,null,{readable:false,records:{}},{readable:true},live([]),live({a:hold('b')})]){
    const view=resolve(attempts,retests,ledger);
    assert.equal(view.paused,true);
    assert.deepEqual(view.rows,[]);
    assert.equal(view.firstHeld,null);
    assert.match(view.notice,/paused/);
  }
  const queue=L.queue({snapshots:{core:{data:{attempts,retests}}},errors:[]},today,null,{readable:false,records:{}});
  assert.ok(queue.some(t=>t.id==='verification-review'));
  assert.equal(queue.some(t=>t.id.startsWith('core-')),false);
  assert.deepEqual(retests,stages('a'));
});

test('legacy completion dates do not open delayed checks or suppress a fresh transfer',()=>{
  const attempts=[original('a')],retests=stages('a');
  for(const row of retests)row.completedAt=row.due;
  const raw=JSON.stringify(retests);
  const held=resolve(attempts,retests,live({a:hold('a')}));
  assert.equal(held.held,1);
  const open=resolve(attempts,retests,live({}));
  assert.deepEqual(E.actionableRetests(open.rows).map(r=>r.stage),[1]);
  assert.deepEqual(P.candidates(attempts,retests,today).filter(t=>t.type==='retest').map(t=>t.id),['a1']);
  assert.equal(JSON.stringify(retests),raw);
});

test('holds keep verified answers, suppress a pending delayed check and never promote disputed link evidence',()=>{
  const a=original('a'),b=original('b');
  const check={...a,id:'t',question:'Fresh test',date:'2026-07-05',type:'fresh-transfer',sourceAttemptId:'a',earned:5,error:'',unaided:true,novelQuestion:true,guesses:0};
  const attempts=[a,b,check],retests=stages('a');
  Object.assign(retests[0],{completedAt:check.date,completedByAttemptId:check.id});
  const held=resolve(attempts,retests,live({a:hold('a')}));
  assert.equal(held.firstHeld,'a');
  assert.equal(held.rows.length,1);
  assert.equal(held.rows[0],retests[0]);
  assert.deepEqual(E.actionableRetests(held.rows),[]);
  assert.deepEqual(E.actionableRetests(resolve(attempts,retests,live({})).rows).map(r=>r.stage),[2]);
  const duplicate={...retests[0],id:'b1',sourceAttemptId:'b'};
  const dispute=resolve(attempts,[...retests,duplicate],live({b:hold('b')}));
  assert.equal(dispute.rows[0].evidenceConflict,true);
  assert.equal(E.actionableRetests(dispute.rows).some(r=>r.stage===2),false);
  assert.equal(retests[0].completedByAttemptId,'t');
});