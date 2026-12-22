const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const context = vm.createContext({ Intl, Date });
for (const path of ['evidence-rules.js', 'powerhouse/review-model.js']) {
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../public', path), 'utf8'), context);
}
const M = context.PowerhouseReview;
function fixture(){return {ratings:{},lastExportedAt:'2026-10-18T12:00:00Z',attempts:[{id:'a',subject:'biology',date:'2026-10-12',question:'Test source A',earned:2,total:4,trustedEarned:null},{id:'b',subject:'chemistry',date:'2026-10-18',question:'Test source B',earned:9,total:10,trustedEarned:8,error:'M'},{id:'old',subject:'physics',date:'2026-09-30',question:'Test source C',earned:1,total:2}],retests:[{sourceAttemptId:'a',stage:1,due:'2026-10-15'},{sourceAttemptId:'a',stage:2,due:'2026-10-16'},{sourceAttemptId:'missing',stage:1,due:'2026-10-10'}]};}
test('seven-day summaries preserve denominators, audit coverage and inclusive Colombo dates',()=>{const raw=fixture(),before=JSON.stringify(raw),data=M.normalize(raw,'2026-10-18'),s=M.summarize(data,'2026-10-18',7);assert.equal(s.count,2);assert.equal(s.earned,11);assert.equal(s.total,14);assert.equal(s.trusted,8);assert.equal(s.auditedTotal,10);assert.equal(s.due,1);assert.equal(s.start,'2026-10-12');assert.equal(JSON.stringify(raw),before);});
test('historical dates do not hide a due transfer or unlock a delayed check in the review', () => {
  const raw = fixture();
  const [first, second] = raw.retests;
  const today = '2026-10-18';
  first.completedAt = '2026-10-15';
  second.due = '2026-10-19';
  assert.equal(M.compact(raw, today).seven.due, 1);

  raw.attempts.push({ ...raw.attempts[0], id: 'check', date: first.completedAt, earned: 4,
    question: 'Fresh example', type: 'fresh-transfer', sourceAttemptId: 'a', novelQuestion: true, unaided: true });
  first.completedByAttemptId = 'check';
  assert.equal(M.compact(raw, today).seven.due, 0);
  second.completedAt = second.due;
  raw.retests.reverse();
  const data = M.normalize(raw, second.due);
  assert.equal(M.summarize(data, second.due, 7, 'biology').due, 1);
  assert.equal(M.summarize(data, second.due, 7, 'physics').due, 0);
  assert.equal(M.compact(raw, second.due).thirty.due, 1);
});
test('weekly counts wait four days from the first proven transfer even with an older saved due date', () => {
  const raw = fixture();
  const [first, second] = raw.retests;
  raw.attempts.push({ ...raw.attempts[0], id: 'fresh', date: '2026-10-18', earned: 4,
    question: 'Fresh question', type: 'fresh-transfer', sourceAttemptId: 'a', novelQuestion: true, unaided: true });
  first.completedAt = '2026-10-18';
  first.completedByAttemptId = 'fresh';
  raw.retests = [second, first];
  const before = JSON.stringify(raw);
  assert.equal(M.compact(raw, '2026-10-21').seven.due, 0);
  assert.equal(M.compact(raw, '2026-10-22').thirty.due, 1);
  assert.equal(JSON.stringify(raw), before);
});
test('invalid, duplicate, future and inflated marks fail before producing a summary',()=>{for(const mutate of [x=>x.attempts[0].date='2026-02-30',x=>x.attempts[0].date='2027-01-01',x=>x.attempts[1].id='a',x=>x.attempts[0].earned=5,x=>x.attempts[0].trustedEarned=3,x=>x.attempts[0].total=NaN]){const raw=fixture();mutate(raw);assert.throws(()=>M.compact(raw,'2026-10-18'));}});
test('compact snapshots retain aggregate evidence without copying questions or private notes',()=>{const raw=fixture();raw.attempts[0].note='private-note-fixture';const s=M.compact(raw,'2026-10-18'),text=JSON.stringify(s);assert.equal(s.thirty.count,3);assert.ok(!text.includes('private-note-fixture'));assert.ok(!text.includes('Test source'));assert.ok(!text.includes('ratings'));assert.equal(M.validateCompact(s).schema,'command-evidence-summary-v1');});
test('imported summaries discard extra payloads and reject conflicting totals and dates',()=>{const snapshot=M.compact(fixture(),'2026-10-18');snapshot.privateQuestions=['not retained'];assert.ok(!JSON.stringify(M.validateCompact(snapshot)).includes('not retained'));snapshot.seven.bySubject.biology.earned=3;assert.throws(()=>M.validateCompact(snapshot));const next=M.compact(fixture(),'2026-10-18');next.seven.start='2026-01-01';assert.throws(()=>M.validateCompact(next));});
test('legacy blank audit fields remain unaudited and never become zero trusted marks',()=>{const raw=fixture();raw.attempts[0].trustedEarned='';const result=M.compact(raw,'2026-10-18');assert.equal(result.seven.audited,1);assert.equal(result.seven.auditedTotal,10);});

