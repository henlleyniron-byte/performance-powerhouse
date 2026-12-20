const test=require('node:test'),assert=require('node:assert/strict');require('../public/powerhouse/verification.js');require('../public/powerhouse/repair-inspector-model.js');const E=globalThis.PowerhouseVerification,I=globalThis.PowerhouseRepairInspector;
const a={id:'a',question:'Q1',date:'2026-10-01',subject:'physics',earned:2,total:5,guesses:0,unaided:true};const b={...a,id:'b',earned:5,date:'2026-10-02'},c={...b,id:'c',question:'Q2',date:'2026-10-03',novelQuestion:true},d={...c,id:'d',question:'Q3',date:'2026-10-10'};const chain={originalId:'a',skill:'force model',diagnosis:'wrong model',repair:'diagram first',markingSource:'scheme',reattemptId:'b',transferId:'c',delayedId:'d',confirmSkill:true};
test('inspector explains a complete chain without changing its authoritative stage or records',()=>{const rows=[a,b,c,d],before=JSON.stringify({chain,rows}),r=I.inspect(chain,rows,'2026-10-19');assert.equal(r.assessment.stage,E.assess(chain,rows,'2026-10-19').stage);assert.equal(r.assessment.stage,'retained');assert.ok(r.steps.every(s=>s.passed));assert.equal(JSON.stringify({chain,rows}),before);});
test('inspection exposes guessed, assisted, audited, repeated and early checks individually',()=>{const bad={...d,guesses:1,unaided:false,trustedEarned:3,question:'Q2',date:'2026-10-09'},r=I.inspect(chain,[a,b,c,bad],'2026-10-19'),step=r.steps.find(s=>s.id==='delayed'),text=step.problems.join(' ');for(const word of ['unaided','Guessed','Audited','seven full days','repeats'])assert.match(text,new RegExp(word));assert.equal(r.assessment.stage,'delayed');});
test('a missing link and a marking hold remain visible instead of implying success',()=>{const r=I.inspect({...chain,keyHold:true,reattemptId:'missing'},[a,c,d],'2026-10-19');assert.equal(r.assessment.stage,'hold');assert.equal(r.steps.find(s=>s.id==='reattempt').passed,false);assert.match(r.steps.find(s=>s.id==='repair').problems.join(' '),/hold/);});
test('future delayed dates and later linked failures preserve the existing verifier result',()=>{let r=I.inspect({...chain,delayedId:''},[a,b,{...c,date:'2026-10-17'}],'2026-10-19');assert.equal(r.due,'2026-10-24');assert.match(r.steps.find(s=>s.id==='delayed').detail,/still waiting/);const failure={...b,id:'f',date:'2026-10-18',sourceAttemptId:'a',earned:1};r=I.inspect(chain,[a,b,c,d,failure],'2026-10-19');assert.equal(r.assessment.stage,'reattempt');assert.match(r.assessment.label,/reopened/);assert.equal(r.steps.at(-1).record.id,'f');});

const today = '2026-10-19';
const other = { ...a, id: 'other', question: 'Q4' };
const checks = [
  { ...b, sourceAttemptId: a.id, type: 'reattempt' },
  { ...c, sourceAttemptId: a.id, type: 'fresh-transfer' },
  { ...d, sourceAttemptId: a.id, type: 'delayed-retest' }
];

function expectConflict(index, patch, reason) {
  const rows = [a, other, ...checks.map((check, i) => i === index ? { ...check, ...patch } : check)];
  const before = structuredClone({ chain, rows });
  const stage = ['reattempt', 'transfer', 'delayed'][index];
  const result = I.inspect(chain, rows, today);
  const step = result.steps.find(item => item.id === stage);
  assert.equal(result.assessment.stage, stage);
  assert.match(result.assessment.next, reason);
  assert.equal(step.passed, false);
  assert.ok(step.problems.includes(result.assessment.next));
  assert.equal(step.record.id, checks[index].id);
  assert.equal(result.due, stage === 'delayed' ? d.date : null);
  assert.deepEqual({ chain, rows }, before);
}

test('a manual selection cannot borrow a check explicitly linked to another original', () => {
  checks.forEach((_, i) => {
    expectConflict(i, { sourceAttemptId: other.id }, /another original/);
    expectConflict(i, { sourceAttemptId: null, chainId: other.id }, /another original/);
    expectConflict(i, { chainId: other.id }, /another original/);
  });
});

test('an answer filed for a different check stage cannot supply a missing step', () => {
  checks.forEach((check, i) => {
    for (const { type } of checks) {
      if (type !== check.type) expectConflict(i, { type }, /different stage/);
    }
  });
});

test('matching links and older manual paper selections still support a complete chain', () => {
  for (const patch of [{}, { sourceAttemptId: null, chainId: a.id }, { sourceAttemptId: '', type: 'paper-section' }]) {
    const rows = [a, other, ...checks.map(check => ({ ...check, ...patch }))];
    const result = I.inspect(chain, rows, today);
    assert.equal(result.assessment.stage, 'retained');
    assert.ok(result.steps.every(step => step.passed));
    assert.equal(result.due, d.date);
  }
});

test('the Stage 50 review list and inspector agree on a conflicting transfer and keep a valid alternative', () => {
  const pending = { ...chain, transferId: '', delayedId: '', confirmSkill: false };
  const conflict = { ...checks[1], id: 'conflict', chainId: other.id };
  const matching = checks[1];
  const rows = [a, other, checks[0], conflict, matching];
  const before = structuredClone({ pending, rows });
  const suggestions = E.reviewChecks(pending, rows, today, conflict.id);
  const blocked = suggestions.find(item => item.record.id === conflict.id);
  assert.equal(blocked.ready, false);
  assert.match(blocked.status, /another original/);
  assert.equal(suggestions.find(item => item.record.id === matching.id).ready, true);
  assert.equal(E.selectionProblem(conflict, a.id, 'transfer'), blocked.status);
  const inspected = I.inspect({ ...pending, transferId: conflict.id }, rows, today);
  assert.equal(inspected.assessment.next, blocked.status);
  assert.equal(inspected.assessment.stage, 'transfer');
  assert.deepEqual({ pending, rows }, before);
});
