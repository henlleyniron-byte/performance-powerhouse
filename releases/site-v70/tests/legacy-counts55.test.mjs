import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import '../public/evidence-rules.js';

const rules = globalThis.PowerhouseEvidence;
const page = name => readFileSync(new URL('../public/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const sample = {id:'a',type:'topic-question',subject:'physics',date:'2026-03-02',question:'Older paper A',
  error:'M',topicKey:'physics|0|0',earned:0,total:5,unaided:true,futureDetail:{detail:'keep this'}};
const next = {...sample,id:'b',date:'2026-03-03',question:'Other paper B',items:1,guesses:0,earned:1};
const answer = {...next,id:'answer',type:'fresh-transfer',question:'New item C',sourceAttemptId:'a',
  date:'2026-03-05',novelQuestion:true,earned:4};
const backup = () => ({version:8,profileSetupComplete:true,ratings:{},attempts:[sample,next,answer],
  retests:[{id:'t',sourceAttemptId:'a',topicKey:sample.topicKey,stage:1,due:'2026-03-05',completedAt:null}]});
function load(file,record) {
  const text=page(file);
  const start=text.indexOf('function loadState() {');
  const end=text.indexOf('\n}',start)+2;
  assert.ok(start>0 && end>start);
  const context={PowerhouseCoreStore:{raw:JSON.stringify(record),readOnly:false},defaultState:()=>({}),
    OLD_V6_DAILY_TARGETS:{},DEFAULT_DAILY_TARGETS:{},normalizeDailyTargets:x=>x};
  return vm.runInNewContext(text.slice(start,end)+'\nloadState()',context);
}
function verify(attempts) {
  assert.equal(attempts.length,3);
  assert.equal(Object.hasOwn(attempts[0],'items'),false);
  assert.equal(Object.hasOwn(attempts[0],'guesses'),false);
  assert.deepEqual(attempts[0].futureDetail,sample.futureDetail);
  assert.deepEqual([attempts[1].items,attempts[1].guesses],[1,0]);
  assert.deepEqual(attempts.map(x=>x.earned),[0,1,4]);
}
for (const file of ['index.html','al-performance-command-centre.html']) {
  test(file+' keeps missing historical counts absent, explicit zero present and unknown fields intact',()=>{
    const raw=backup(),before=JSON.stringify(raw);
    const view=load(file,raw);
    verify(JSON.parse(JSON.stringify(view.attempts)));
    const second=load(file,JSON.parse(JSON.stringify(view)));
    verify(JSON.parse(JSON.stringify(second.attempts)));
    assert.equal(JSON.stringify(raw),before);
  });
}

for (const file of ['index.html','data-safety/powerhouse-backup-import.js']) {
  test(file+' backup preparation cannot turn a missing guess count into a recorded zero',()=>{
    const text=page(file);
    const mapping=text.match(/attempts:\s*(incoming\.attempts\.map\(a => \(\{[^\n]*?\}\)\)),/);
    assert.ok(mapping);
    const incoming=backup(), original=JSON.stringify(incoming);
    const rows=vm.runInNewContext(mapping[1],{incoming});
    verify(JSON.parse(JSON.stringify(rows)));
    assert.equal(JSON.stringify(incoming),original);
  });
}

test('the loaded incomplete record can identify a loss but cannot establish an unguessed first comparison',()=>{
  const result=raw=>{
    const state=load('index.html',raw);
    return rules.recurringLosses(state.attempts,state.retests,'2026-03-09').groups[0];
  };
  const group=result(backup());
  assert.equal(group.lost,9);
  assert.equal(group.stages[0].pairs,0);
  const reviewed=backup();
  reviewed.attempts[0]={...sample,items:1,guesses:0};
  assert.equal(result(reviewed).stages[0].pairs,1);
  const explicitNull=backup();
  explicitNull.attempts[0]={...sample,items:null,guesses:null};
  assert.equal(result(explicitNull).stages[0].pairs,0);
});
