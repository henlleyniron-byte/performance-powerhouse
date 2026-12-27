import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const context=vm.createContext({Intl,Date});vm.runInContext(readFileSync('public/evidence-rules.js','utf8'),context);
vm.runInContext(readFileSync('public/powerhouse/planning.js','utf8'),context);const P=context.PowerhousePlanning;
const e=(id,start,end,kind='study')=>({id,title:id,start:'2026-10-12T'+start+':00+05:30',end:'2026-10-12T'+end+':00+05:30',kind});
const snapshot=events=>({schema:'powerhouse-calendar-v1',timezone:'Asia/Colombo',fetchedAt:'2026-10-12T10:00:00Z',startDate:'2026-10-12',endDate:'2026-10-26',events});
test('protected overlapping reservations subtract from study capacity',()=>{const t=P.timetable(P.validateCalendar(snapshot([e('work','08:00','11:00'),e('meal','09:00','10:00','recovery')])), '2026-10-12');assert.equal(t.conflicts.length,1);assert.equal(t.windows.reduce((n,[a,b])=>n+(b-a)/60000,0),120);const p=P.fit([{minutes:55},{minutes:30}],t.windows,180);assert.equal(p.capacity,96);assert.equal(p.used,85);assert.ok(p.placed.every(x=>x.end<=Date.parse('2026-10-12T09:00:00+05:30')||x.start>=Date.parse('2026-10-12T10:00:00+05:30')));});
test('cross-midnight sleep is clipped to the chosen local date',()=>{const t=P.timetable(snapshot([{id:'sleep',title:'Sleep',kind:'sleep',start:'2026-10-11T23:00:00+05:30',end:'2026-10-12T07:00:00+05:30'}]),'2026-10-12');assert.equal(t.sleepMinutes,420);assert.equal(t.events.length,1);assert.equal(P.timetable(snapshot([]),'2026-10-26').covered,false);});
test('a long deferred task must not prevent a short task using available space',()=>{const p=P.fit([{minutes:55,id:'long'},{minutes:25,id:'short'}],[[0,30*60000],[60*60000,90*60000]],60);assert.equal(p.placed.length,1);assert.equal(p.placed[0].id,'short');assert.equal(p.deferred[0].id,'long');});
test('today cannot place new work in elapsed time and past dates cannot create work',()=>{const p=P.fit([{minutes:30}],[[0,180*60000]],180,90*60000);assert.equal(p.available,90);assert.equal(p.placed[0].start,90*60000);assert.equal(P.fit([{minutes:30}],[[0,180*60000]],180,Infinity).placed.length,0);});
test('invalid snapshots cannot inject HTML, invalid intervals, duplicate ids or missing timezone',()=>{assert.throws(()=>P.validateCalendar(snapshot([e('bad','10:00','09:00')])));assert.throws(()=>P.validateCalendar(snapshot([e('x','08:00','09:00'),e('x','10:00','11:00')])));assert.throws(()=>P.validateCalendar({...snapshot([]),timezone:'UTC'}));assert.throws(()=>P.timetable(snapshot([]),'2026-02-30'));});
test('planning respects key holds, exact transfers and delayed evidence even with historical dates', () => {
  const a = {id:'a',date:'2026-10-01',subject:'physics',earned:0,total:10,question:'Q1',confidence:'high',type:'mcq'};
  const first = {id:'first',sourceAttemptId:'a',stage:1,due:'2026-10-04',completedAt:'2026-10-04'};
  const second = {id:'second',sourceAttemptId:'a',stage:2,due:'2026-10-08'};
  const attempts = [a];
  const tasks = (rows, chains) => P.candidates(attempts, rows, '2026-10-12', chains).filter(t => t.source === 'a');
  assert.equal(tasks([second]).some(t => t.type === 'retest'), false);
  assert.equal(tasks([{...first, completedAt:null}], {a:{keyHold:true}}).length, 0);
  assert.equal(tasks([second, first])[0].id, first.id);
  assert.match(tasks([second, first])[0].label, /Fresh transfer/);
  second.completedAt = '2026-10-09';
  assert.equal(tasks([second])[0].type, 'repair');
  const fresh = {...a, id:'fresh', date:first.completedAt, type:'fresh-transfer', sourceAttemptId:a.id,
    question:'Q2', earned:10, unaided:true, novelQuestion:true};
  attempts.push(fresh);
  first.completedByAttemptId = fresh.id;
  assert.equal(tasks([second, first])[0].id, second.id);
  assert.match(tasks([second, first])[0].label, /Delayed retest/);
  attempts.push({...fresh, id:'delayed', question:'Q3', type:'delayed-retest', date:second.completedAt});
  second.completedByAttemptId = 'delayed';
  assert.equal(tasks([second, first]).length, 0);
});
test('an early imported date cannot schedule a transfer or delayed task prematurely', () => {
  const source = { id: 'a', subject: 'physics', date: '2026-10-01', question: 'Fictional A', earned: 1, total: 2 };
  const first = { id: 'one', sourceAttemptId: 'a', stage: 1, due: source.date };
  const second = { id: 'two', sourceAttemptId: 'a', stage: 2, due: '2026-10-08' };
  const attempts = [source];
  const due = date => P.candidates(attempts, [second, first], date).find(task => task.type === 'retest');
  assert.equal(due('2026-10-03'), undefined);
  assert.equal(due('2026-10-04').id, first.id);
  first.completedAt = '2026-10-09';
  first.completedByAttemptId = 'fresh';
  attempts.push({ ...source, id: 'fresh', type: 'fresh-transfer', sourceAttemptId: 'a', date: first.completedAt,
    question: 'Fictional B', earned: 2, unaided: true, novelQuestion: true });
  assert.equal(due('2026-10-12'), undefined);
  assert.match(due('2026-10-13').reason, /2026-10-13/);
});

test('planning never writes evidence and share mode suppresses personal render',()=>{const source=readFileSync('public/powerhouse/planning-ui.js','utf8');assert.ok(source.includes('if(shareSafeMode)'));assert.ok(!source.includes('state.attempts.push'));assert.ok(!source.includes('saveState('));assert.ok(source.includes('localStorage.getItem(KEY)!==baseline'));assert.ok(source.includes('esc(e.title)'));});
