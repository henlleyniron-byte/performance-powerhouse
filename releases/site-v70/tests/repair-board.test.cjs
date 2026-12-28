const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({});for(const file of ['review-model.js','verification.js','repair-board-model.js'])vm.runInContext(fs.readFileSync('public/powerhouse/'+file,'utf8'),ctx);
const M=ctx.PowerhouseRepairBoard,E=ctx.PowerhouseVerification;
const attempt=(id,date,earned=5,question=id)=>({id,date,earned,total:5,question,subject:'biology',unaided:true,novelQuestion:true,guesses:0,error:''});
const attempts=[attempt('source','2026-10-01',2),attempt('repeat','2026-10-02'),attempt('transfer','2026-10-17')];
const chain={originalId:'source',skill:'Name the limiting factor',diagnosis:'Interpretation error',repair:'Contrast the axes',markingSource:'Scheme Q4',reattemptId:'repeat',transferId:'transfer',confirmSkill:true};
test('future delayed checks remain waiting, become due on day seven, and do not mutate evidence',()=>{const before=JSON.stringify({attempts,chain});let rows=M.build(attempts,{source:chain},'2026-10-19',E.assess);assert.equal(rows[0].group,'waiting');assert.equal(rows[0].due,'2026-10-24');assert.equal(M.filter(rows).length,0);rows=M.build(attempts,{source:chain},'2026-10-24',E.assess);assert.equal(rows[0].group,'due');assert.equal(JSON.stringify({attempts,chain}),before);});
test('a disputed marking source stays on hold and never creates a delayed due date',()=>{const rows=M.build(attempts,{source:{...chain,keyHold:true}},'2026-10-25',E.assess);assert.equal(rows[0].group,'hold');assert.equal(rows[0].due,null);});
test('all unlinked lost-mark attempts remain reachable and filters preserve exact IDs',()=>{const many=Array.from({length:41},(_,i)=>({...attempt('q'+i,'2026-10-01',2,'Question '+i),subject:i%2?'physics':'biology'}));const rows=M.build(many,{},'2026-10-19',E.assess);assert.equal(rows.length,41);assert.equal(M.filter(rows,{subject:'physics',group:'unlinked'}).length,20);assert.equal(M.filter(rows,{query:'Question 40'})[0].id,'q40');assert.equal(M.filter(rows,{query:'unfindable'}).length,0);});
test('missing source remains visible and damaged chains fail instead of implying an empty queue',()=>{const rows=M.build([],{source:chain},'2026-10-19',E.assess);assert.equal(rows[0].stage,'missing-source');assert.throws(()=>M.build(attempts,{source:{...chain,repair:3}},'2026-10-19',E.assess),/unreadable/);});
test('private brief exports every selected record without modifying original evidence',()=>{const rows=M.build(attempts,{source:chain},'2026-10-24',E.assess),brief=M.brief(rows,'2026-10-24');assert.match(brief,/Name the limiting factor/);assert.match(brief,/2026-10-24/);assert.match(brief,/Keep this file private/);assert.match(brief,/no external reminders/);});

test('runway uses calendar days across leap days and year boundaries without treating availability as a deadline',()=>{
  const day=M.readiness;
  assert.equal(day('2028-03-01','2028-02-28'),'Opens in 2 days');
  assert.equal(day('2027-01-01','2026-12-31'),'Opens tomorrow');
  assert.equal(day('2027-01-01','2027-01-01'),'Ready today');
  assert.equal(day('2026-12-31','2027-01-01'),'Ready since yesterday');
  assert.equal(day('2027-02-27','2027-03-01'),'Ready for 2 days');
  assert.equal(day('2027-02-29','2027-03-01'),'');
  assert.equal(day(null,'2027-03-01'),'');
  assert.equal(day('2027-03-01','invalid'),'');
});
