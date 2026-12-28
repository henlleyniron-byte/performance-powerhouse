import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import '../public/powerhouse/verification.js';
import '../public/powerhouse/model.js';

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

import '../public/evidence-rules.js';
import '../public/powerhouse/repair-inspector-model.js';
import '../public/powerhouse/repair-session-model.js';
import '../public/powerhouse/repair-board-model.js';
import '../public/powerhouse/planning.js';
import '../public/powerhouse/launchpad-model.js';

const today='2026-10-16';
const other={...original,id:'second',question:'Fictional force question'};
const failed={...delayed,id:'failed',type:'delayed-retest',date:'2026-10-12',earned:1};
const originalRows=[original,other,reattempt,transfer,delayed];
const savedLink=id=>({completedAt:'2026-10-12',completedByAttemptId:failed.id,sourceAttemptId:id,stage:2});

test('conflicting failed retest stays visible and blocked without reopening either original',()=>{
  for(const [direct,restored] of [
    [{sourceAttemptId:original.id,chainId:other.id},[]],
    [{chainId:original.id},[savedLink(other.id)]],
    [{sourceAttemptId:original.id},[savedLink(original.id),savedLink(other.id)]],
  ]){
    const rows=[...originalRows,{...failed,...direct}];
    const bytes=JSON.stringify({rows,restored});
    const links=PowerhouseEvidence.completedLinks(restored);
    for(const originalId of [original.id,other.id]){
      const c={...chain,originalId};
      assert.equal(E.assess(c,rows,today,links).stage,'retained');
      const list=E.reviewChecks(c,rows,today,failed.id,links);
      if([direct.chainId,direct.sourceAttemptId,links.failed].includes(originalId)){
        assert.equal(list[0].record.id,failed.id);
        assert.equal(list[0].ready,false);
        assert.match(list[0].status,/another original/);
      } else assert.deepEqual(list,[]);
    }
    assert.equal(JSON.stringify({rows,restored}),bytes);
  }
});

test('one historical retest link reopens only its own source in review, inspector, brief, board, planner and launchpad',()=>{
  const retests=[savedLink(other.id)];
  const rows=[...originalRows,failed],links=PowerhouseEvidence.completedLinks(retests);
  const records={[original.id]:chain,[other.id]:{...chain,originalId:other.id}};
  const old=JSON.stringify({rows,records,retests});
  assert.equal(E.assess(chain,rows,today,links).stage,'retained');
  assert.equal(E.assess(records.second,rows,today,links).reopenedBy,'failed');
  assert.equal(PowerhouseRepairInspector.inspect(records.second,rows,today,links).assessment.reopenedBy,'failed');
  assert.equal(PowerhouseRepairSession.plan(other.id,rows,records,today,links).reopenedBy,'failed');
  const board=PowerhouseRepairBoard.build(rows,records,today,E.assess,links);
  assert.equal(board.find(r=>r.id===other.id).group,'repair');
  assert.equal(board.find(r=>r.id===original.id).group,'retained');
  assert.deepEqual(PowerhousePlanning.candidates(rows,retests,today,records).filter(r=>r.type==='repair').map(r=>r.source),[other.id]);
  const snapshots={core:{data:{attempts:rows,retests}},verification:{data:records}};
  const queue=PowerhouseLaunchpad.queue({snapshots,errors:[]},today,E.assess);
  assert.ok(queue.some(r=>r.id==='core-error:second'));
  assert.equal(queue.some(r=>r.id==='core-error:original'),false);
  assert.equal(JSON.stringify({rows,records,retests}),old);
});

test('most recent independent failure wins across reordered ledgers including linked paper results and an equal-date tie',()=>{
  const earlier={...failed,sourceAttemptId:original.id};
  const later={...earlier,id:'paper-b',type:'paper',date:'2026-10-15'};
  const sameDate={...later,id:'paper-a'};
  const outdated={...reattempt,id:'old-retry',type:'reattempt',sourceAttemptId:original.id,date:'2026-10-13'};
  const current={...outdated,id:'fresh-retry',date:today};
  const future={...later,id:'future',date:'2026-10-17'};
  const rows=[...originalRows,earlier,later,sameDate,outdated,current,future];
  for(const records of [rows,[...rows].reverse()]){
    const before=JSON.stringify(records);
    const assessment=E.assess(chain,records,today);
    assert.equal(assessment.reopenedBy,sameDate.id);
    const review=E.reviewChecks(chain,records,today);
    const old=review.find(r=>r.record.id===outdated.id);
    assert.equal(old.ready,false);
    assert.match(old.status,/2026-10-15/);
    assert.equal(review.find(r=>r.record.id===current.id).ready,true);
    assert.equal(JSON.stringify(records),before);
  }
});

test('all linked checks stay reachable in bounded review pages with contradictory assignments blocked',()=>{
 const seen={...chain,transferId:'',delayedId:''};
 const valid={...transfer,id:'old-valid',type:'fresh-transfer',sourceAttemptId:original.id};
 const newer=Array.from({length:10},(_,i)=>({...valid,id:'mix-'+i,date:'2026-10-'+String(i+4).padStart(2,'0'),chainId:'other'}));
 const attempts=[original,reattempt,valid,...newer,{...valid,id:'unrelated',sourceAttemptId:'other'}];
 const before=JSON.stringify({seen,attempts});
 const page=n=>E.reviewPage(seen,attempts,'2026-10-16','mix-0',undefined,n);
 const history=[page(0),page(1),page(2)];
 assert.deepEqual(history.map(h=>h.rows.length),[5,5,1]);
 assert.equal(history[0].total,11);
 assert.deepEqual(history[0].rows,E.reviewChecks(seen,attempts,'2026-10-16','mix-0'));
 assert.equal(history[0].rows[0].record.id,'mix-0');
 const rows=history.flatMap(p=>p.rows);
 assert.equal(new Set(rows.map(r=>r.record.id)).size,11);
 assert.deepEqual(rows.filter(r=>r.ready).map(r=>r.record.id),['old-valid']);
 assert.ok(rows.slice(0,10).every(r=>!r.ready&&/another original/.test(r.status)));
 assert.equal(page(999).page,2);
 assert.equal(page(-10).page,0);
 assert.equal(page('2').page,0);
 assert.equal(E.reviewPage(seen,[],'2026-10-16').total,0);
 assert.equal(JSON.stringify({seen,attempts}),before);
});

test('older callers use restored ownership only for the matching live ledger',()=>{
 const c=vm.createContext({});
 for(const file of ['public/evidence-rules.js','public/powerhouse/verification.js'])vm.runInContext(readFileSync(file,'utf8'),c);
 const competing={...transfer,type:'fresh-transfer',sourceAttemptId:original.id};
 const attempts=[original,reattempt,competing,delayed];
 const saved=[{completedAt:transfer.date,sourceAttemptId:'other',completedByAttemptId:transfer.id}];
 c.state={attempts,retests:saved};
 const before=JSON.stringify(c.state);
 const rules=c.PowerhouseVerification;
 const draft={...chain,transferId:'',delayedId:''};
 assert.equal(rules.assess(chain,attempts,'2026-10-16').stage,'transfer');
 const pending=rules.reviewChecks(draft,attempts,'2026-10-16').find(row=>row.record.id===transfer.id);
 assert.equal(pending.ready,false);
 assert.match(pending.status,/another original/);
 assert.equal(rules.assess(chain,attempts.slice(),'2026-10-16').stage,'retained');
 assert.equal(JSON.stringify(c.state),before);
});

// Dec 27. Exercise the hand-off between verified evidence and the evidence table.
import '../public/data-safety/powerhouse-record-review.js';
test('filtered review respects a saved transfer on day six, seven, and later without changing its independent practice reminder',()=>{
 const rows=[original,reattempt,transfer];
 const pending={...chain,delayedId:'',confirmSkill:true};
 const records={[original.id]:pending};
 const reminders=[{sourceAttemptId:original.id,stage:1,completedAt:transfer.date,completedByAttemptId:transfer.id},
 {sourceAttemptId:original.id,stage:2,due:'2026-10-07'}];
 const before=structuredClone({rows,records,reminders});
 const links=PowerhouseEvidence.completedLinks(reminders);
 for(const date of ['2026-10-09','2026-10-10','2026-10-11']){
  const ready=date>='2026-10-10';
  const view=PowerhouseRecordReview.forLedger(rows,reminders,{readable:true,records},date,E.assess);
  assert.equal(view(original).kind,ready?'ready':'waiting');
  assert.deepEqual(view(transfer),view(original));
  assert.equal(E.assess(pending,rows,date,links).due,'2026-10-10');
  assert.equal(PowerhouseRepairSession.plan(original.id,rows,records,date,links).waiting,!ready);
  const board=PowerhouseRepairBoard.build(rows,records,date,E.assess,links);
  assert.equal(board.find(r=>r.id===original.id).group,ready?'due':'waiting');
 }
 assert.equal(PowerhouseRecordReview.forLedger(rows,reminders,{readable:false,records},today,E.assess)(transfer).kind,'repair');
 assert.equal(PowerhouseRecordReview.status(transfer,rows,reminders,{original:{...pending,keyHold:true}},today,E.assess).kind,'repair');
 assert.deepEqual({rows,records,reminders},before);
});

import '../public/powerhouse/review-model.js';

test('a saved day-six pass cannot age into a valid delayed check on day seven', () => {
  const onTime = {...delayed, type:'delayed-retest', sourceAttemptId:original.id};
  const early = {...onTime, id:'early', date:'2026-10-09', question:'Fictional question 4'};
  const rows = [onTime, early, transfer, reattempt, original];
  const pending = {...chain, delayedId:''};
  const before = structuredClone({rows, pending});
  const selected = {...chain, delayedId:early.id};

  for (const date of [early.date, onTime.date, today]) {
    const result = E.assess(selected, rows, date);
    assert.equal(result.stage, 'delayed');
    assert.equal(result.due, onTime.date);
    assert.equal(result.waiting, date === early.date);
  }

  const choices = E.reviewChecks(pending, rows, onTime.date);
  assert.equal(choices.find(row => row.record.id === early.id).ready, false);
  assert.equal(choices.find(row => row.record.id === onTime.id).ready, true);
  assert.equal(E.assess(chain, rows, onTime.date).stage, 'retained');
  assert.deepEqual({rows, pending}, before);
});
