import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';

const evidence = globalThis.PowerhouseEvidence;
const today = '2027-01-10';
const topicKey = 'physics|0|0';
const a = {id:'a',subject:'physics',topicKey,type:'paper-section',question:'2024 • Q 12',
  earned:0,total:5,error:'M',date:'2026-12-12',confidence:'high',unaided:true,guesses:0,note:'Never put the note in the review'};
const b = {...a,id:'b',question:'2025 • Q 4',earned:3.5,date:'2026-12-14',confidence:'low'};
const miss = {...a,id:'f',type:'fresh-transfer',question:'New practice',sourceAttemptId:'a',date:'2026-12-15',novelQuestion:true,earned:2};
const later = {...miss,id:'next',question:'Later pass',date:'2026-12-16',error:'',earned:5};
const due = {id:'due',sourceAttemptId:'a',stage:1,topicKey,due:'2026-12-15',completedAt:null};
const done = {...due,completedAt:later.date,completedByAttemptId:later.id};
const delayed = {...miss,type:'delayed-retest',id:'del',question:'Retention',date:'2026-12-20',earned:0};
const check = {...due,id:'check',stage:2,due:delayed.date};
const review = (attempts,slots=[due],subject='') => evidence.recurringLosses(attempts,slots,today,subject);
const group = (attempts,slots) => review(attempts,slots).groups[0];

test('two different dates and different originals are needed in the same subject, topic and family',()=>{
  for (const overrides of [{date:a.date},{topicKey:'physics|0|1'},{subject:'biology'},{error:'A'},{error:''},
    {type:'reattempt'},{type:'delayed-retest'},{type:'fresh-transfer'},{sourceAttemptId:'a'},{chainId:'z'},{type:'unknown'}]) {
    assert.deepEqual(review([a,{...b,...overrides}]).groups,[]);
  }
  assert.equal(review([a,b],[],'chemistry').groups.length,0);
  assert.equal(review([a,b],[],'physics').groups.length,1);
});

test('the 30-day original window includes a true zero and fractional losses without exposing notes',()=>{
  const report = review([a,b]);
  assert.equal(report.from,'2026-12-12');
  const g=report.groups[0];
  assert.deepEqual([g.lost,g.total,g.high,g.days,g.rows.length],[6.5,10,1,2,2]);
  assert.equal(g.rows[1].earned,0);
  assert.ok(!JSON.stringify(report).includes(a.note));
  for (const overrides of [{earned:null},{earned:5},{earned:-1},{total:Infinity},{total:0},{date:'2026-12-11'},
    {date:'2027-01-11'},{date:'2026-12-44'},{question:' '},{id:'b'},{id:''}]) {
    assert.equal(group([{...a,...overrides},b]),undefined);
  }
  assert.throws(()=>evidence.recurringLosses([a,b],[],'2027-02-29'));
});

test('a previously seen reference, even from an earlier window or an ambiguous first day, cannot create recurrence',()=>{
  const again={...b,question:'   ２０２４  • Q    12  '};
  assert.equal(group([a,again]),undefined);
  assert.equal(group([a,b,{...again,id:'old',date:'2026-11-03'}]),undefined);
  assert.equal(group([a,b,{...a,id:'tied'}]),undefined);
  assert.deepEqual(group([a,b,{...again,id:'again',date:'2026-12-25'}]),group([a,b]));
  assert.deepEqual(group([a,b,{...a,id:'bio',subject:'biology',topicKey:'biology|0|0'}]),group([a,b]));
});

test('the first loss remains visible after a full pass and a different delayed result',()=>{
  const g=group([a,b,later,miss,delayed],[check,done]);
  assert.deepEqual(g.stages[0],{pairs:1,original:0,earned:2,total:5,repeated:1,higher:1,same:0,lower:0});
  assert.deepEqual(g.stages[1],{pairs:1,original:0,earned:0,total:5,repeated:1,higher:0,same:1,lower:0});
  assert.equal(g.rows[1].checks[0].question,miss.question);
  assert.equal(g.rows[1].checks[1].question,delayed.question);
  assert.deepEqual(g.rows[0].checks,[null,null]);
});

test('never substitute a later high score for a guessed, disputed, different-scale or ambiguous first try',()=>{
  for(const overrides of [{earned:null},{trustedEarned:1},{total:8},{guesses:1},{guesses:undefined},{error:'G'}]) {
    assert.equal(group([a,b,{...miss,...overrides},later],[done]).stages[0].pairs,0);
  }
  assert.equal(group([a,b,miss,{...later,date:miss.date}]).stages[0].pairs,0);
  assert.equal(group([a,b,miss,later],[{...done,completedByAttemptId:miss.id}]).stages[0].pairs,0);
});

test('assistance and previous exposure never supply independent improvement evidence',()=>{
  for (const overrides of [{unaided:false},{novelQuestion:false},{subject:'chemistry'},{date:b.date},
    {chainId:'b'},{topicKey:'physics|1|1'},{question:a.question},{question:b.question},{sourceAttemptId:'b'}]) {
    assert.equal(group([a,b,{...miss,...overrides}]).stages[0].pairs,0);
  }
  for (const overrides of [{unaided:false},{guesses:undefined},{guesses:1},{trustedEarned:0}]) {
    const result=group([a,{...b,...overrides},{...miss,date:'2026-12-19',sourceAttemptId:'b'}],
      [{...due,sourceAttemptId:'b',due:'2026-12-17'}]);
    assert.equal(result.stages[0].pairs,0);
  }
  assert.equal(group([a,b,miss,later,{...miss,id:'seen',sourceAttemptId:'b',date:b.date}],[done]).stages[0].pairs,0);
});

test('delayed evidence still needs the verified transfer and its preserved deadline',()=>{
  for (const slots of [[due,check],[done,{...check,due:'2026-12-28'}],[done,check,{...done,id:'extra'}]]) {
    assert.equal(group([a,b,later,delayed],slots).stages[1].pairs,0);
  }
  const historic={...later,sourceAttemptId:null};
  assert.equal(group([a,b,historic,delayed],[check,done]).stages[1].pairs,1);
});

test('separate subjects and families stay ordered by repeat evidence with no changes to attempts or retests',()=>{
  const chem=[a,b].map(x=>({...x,subject:'chemistry',topicKey:'chemistry|1|3',id:'chem'+x.id}));
  const other=[a,b].map(x=>({...x,id:'att'+x.id,error:'A',question:'Attention '+x.id,earned:0}));
  const attempts=[...chem,a,b,...other,miss,later], slots=[check,done], before=JSON.stringify({attempts,slots});
  for(const row of [...attempts,...slots])Object.freeze(row);
  const result=review(Object.freeze(attempts),Object.freeze(slots));
  assert.deepEqual(result.groups.map(row=>row.error),['M','A','M']);
  assert.equal(result.groups[0].subject,'physics');
  assert.deepEqual(review([...attempts].reverse(),[...slots].reverse()),result);
  assert.equal(JSON.stringify({attempts,slots}),before);
});

test('lost marks in another family count as a lower result without claiming the original error returned',()=>{
  const change={...miss,sourceAttemptId:'b',date:'2026-12-18',earned:1,error:'T'};
  const g=group([a,b,change],[{...due,sourceAttemptId:'b',due:'2026-12-17'}]);
  assert.deepEqual(g.stages[0],{pairs:1,original:3.5,earned:1,total:5,repeated:0,higher:0,same:0,lower:1});
  assert.equal(g.rows[0].checks[0].sameError,false);
});
