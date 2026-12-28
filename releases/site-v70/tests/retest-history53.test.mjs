import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/evidence-rules.js';

const rules = globalThis.PowerhouseEvidence;
const base = Object.freeze({id:'A',type:'topic-question',question:'Task A',subject:'physics',topicKey:'physics|0|0',
  date:'2024-03-01',earned:1,total:5,error:'M'});
const proof = Object.freeze({...base,id:'B',type:'fresh-transfer',sourceAttemptId:'A',date:'2024-03-10',
  question:'Task B',earned:5,error:'',unaided:true,novelQuestion:true});
const first = Object.freeze({id:'one',stage:1,sourceAttemptId:'A',topicKey:base.topicKey,due:'2024-03-04',completedAt:null});
const later = Object.freeze({...first,id:'two',stage:2,due:'2024-03-12',annotation:{comment:'keep'}});
const noNew = () => assert.fail('Reuse both slot IDs');
const validate = (attempts,retests) => rules.validateBackup({ratings:{},attempts,retests},[base.topicKey],
  ['physics'],['topic-question','fresh-transfer','delayed-retest'],['M'],'2024-04-01');
const replay = (attempts,rows,change,old) => rules.rebuildRetests(attempts,rows,noNew,change,old);

for(const due of ['2024-03-12','2024-03-14']) {
  test('a known delayed limit of '+due+' survives a late transfer, backup and unlink',()=>{
    const before = [first,{...later,due}];
    const saved = replay([base,proof],before,proof,[base]);
    assert.equal(saved[1].due,'2024-03-14');
    const restored = JSON.parse(JSON.stringify(validate([base,proof],saved)));
    const unlinked={...proof,sourceAttemptId:null};
    const next=replay([base,unlinked],restored.retests,unlinked,restored.attempts);
    assert.equal(next[1].due,due);
    assert.deepEqual(next[1].annotation,later.annotation);
    const earlier={...proof,id:'C',date:'2024-03-05'};
    const delay={...proof,id:'D',type:'delayed-retest',question:'Task D'};
    const result=replay([base,unlinked,earlier,delay],next,delay,[base,unlinked,earlier]);
    assert.equal(result[1].completedAt,null);
    assert.equal(result[1].due,due);
    assert.equal(before[1].due,due);
    assert.equal(rules.retestDecision(delay,result,[base,earlier],true).reason,'early');
    validate([base,unlinked,earlier,delay],result);
  });
}
test('moving the original later and back does not swallow custom first or second dates',()=>{
  for (const day of ['2024-03-09','2024-03-11']) {
    const old=[{...first,due:'2024-03-12'},later];
    const moved={...base,date:day};
    const after=replay([moved],old,moved,[base]);
    const back=replay([base],after,base,[moved]);
    assert.deepEqual(back.map(row=>row.due),[old[0].due,old[1].due]);
    validate([base],back);
  }
});
test('a clean historical source keeps its existing checks on a proof note edit without creating new slots',()=>{
  const full={...base,earned:5,error:''};
  const imported=[{...first,completedAt:proof.date,completedByAttemptId:proof.id,extra:'history'}];
  const note={...proof,note:'revised note'};
  validate([full,proof],imported);
  assert.deepEqual(replay([full,note],imported,note,[full,proof]),imported);
  assert.deepEqual(replay([full],[],full,[]),[]);
  assert.deepEqual(replay([full],[first,later],full,[base]),[]);
});
test('a proof with a time-zone offset keeps its chronological place on replay',()=>{
  const early={...proof,createdAt:'2024-03-10T11:30:00+05:30'};
  const late={...proof,id:'late',question:'Task C',createdAt:'2024-03-10T07:00:00Z'};
  const before=[{...first,completedAt:proof.date,completedByAttemptId:proof.id},{...later,due:'2024-03-14'}];
  for(const order of [[base,late,early],[base,early,late]]) {
    const saved=replay(order,before,base,order);
    assert.equal(saved[0].completedByAttemptId,early.id);
    validate(order,saved);
  }
});
test('a timestamp tie or missing historical clock keeps the exact valid saved link',()=>{
  for (const at of [undefined,'2024-03-10T07:00:00Z']) {
    const existing={...proof,createdAt:at};
    const other={...proof,id:'000',question:'Task C',createdAt:at};
    const before=[{...first,completedAt:proof.date,completedByAttemptId:proof.id},{...later,due:'2024-03-14'}];
    for(const order of [[base,other,existing],[base,existing,other]]) {
      assert.equal(replay(order,before,base,order)[0].completedByAttemptId,proof.id);
    }
  }
});
test('compatibility spelling changes cannot count a repeated question as fresh',()=>{
  const closed={...first,completedByAttemptId:proof.id,completedAt:proof.date};
  const checks=[closed,{...later,due:'2024-03-14'}];
  const same={...proof,question:'  ＴＡＳＫ  Ａ '};
  assert.equal(rules.retestDecision(same,[first,later],[base]).reason,'repeat');
  assert.equal(rules.retestDecision({...proof,id:'d',date:'2024-03-15',type:'delayed-retest',
    question:'Task Ｂ'},checks,[base,proof]).reason,'repeat');
  assert.equal(replay([base,same],[first,later],same,[base])[0].completedAt,null);
  assert.equal(rules.scheduleEvidence([base,same],checks,'2024-03-20').proven.size,0);
});
test('an explicit wrong subject cannot close a matching topic by accident',()=>{
  assert.equal(rules.eligibleRetest({...proof,subject:'biology'},[first,later],[base]),null);
});
test('editing a note cannot turn two disputed claims for one answer into proof',()=>{
  const one={...first,completedByAttemptId:proof.id,completedAt:proof.date};
  const before=[one,{...one,id:'other'},later];
  const changed={...base,note:'updated'};
  const next=replay([changed,proof],before,changed,[base,proof]);
  assert.deepEqual(next,before);
  assert.equal(rules.scheduleEvidence([changed,proof],next,'2024-03-20').proven.size,0);
});
test('legacy chains follow only a previously consistent link when explicitly reassigned',()=>{
  const original={...proof,chainId:base.id};
  const relink = sourceAttemptId => rules.editedAttempt(original,{...proof,sourceAttemptId,createdAt:'2024-03-29T12:00:00Z'});
  assert.equal(relink('Z').chainId,'Z');
  assert.equal(relink(null).chainId,null);
  assert.equal(relink('A').chainId,'A');
  assert.equal(rules.editedAttempt({...original,chainId:'conflict'},{...proof,sourceAttemptId:'Z'}).chainId,'conflict');
  assert.equal(rules.editedAttempt(proof,{...proof,sourceAttemptId:'Z'}).chainId,undefined);
  assert.equal(original.chainId,'A');
});

test('legacy ambiguous shortening requires explicit approval and cancellation leaves the ledger untouched',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runInNewContext}=await import('node:vm');
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const handlers=html.slice(html.indexOf('function completeEligibleRetests('),html.indexOf('function actionableRetests('));
  const unlinked={...proof,sourceAttemptId:null};
  const old={attempts:[base,proof],retests:[{...first,completedAt:proof.date,completedByAttemptId:proof.id},{...later,due:'2024-03-14'}]};
  const before=JSON.stringify(old);
  for (const approve of [false,true]) {
    const calls=[];
    const context={state:old,PowerhouseEvidence:rules,uid:noNew,toast(){},window:{PowerhouseCoreStore:{readOnly:false}},
      next:[base,unlinked],privateRetests:()=>true,confirm(s){calls.push(s);return approve;}};
    runInNewContext(handlers+'\ncompleteEligibleRetests(next[1],next);',context);
    assert.equal(calls.length,1);
    assert.match(calls[0],/2024-03-14 to 2024-03-08/);
    assert.equal(context.state.retests[1].due,approve?'2024-03-08':'2024-03-14');
    if(!approve)assert.equal(context.state,old);
    assert.equal(JSON.stringify(old),before);
  }
});
test('replaying varying saved deadlines and unlinking cannot turn an early answer into evidence',()=>{
  for(let n=8;n<=22;n++) {
    const floor=rules.addDays(base.date,n);
    for(let d=3;d<=25;d++) {
      const transfer={...proof,date:rules.addDays(base.date,d)};
      const saved=replay([base,transfer],[first,{...later,due:floor}],transfer,[base]);
      const expected=rules.addDays(transfer.date,4);
      assert.equal(saved[1].due,expected>floor?expected:floor);
      const unlinked={...transfer,sourceAttemptId:null};
      const restored=replay([base,unlinked],saved,unlinked,[base,transfer]);
      assert.equal(restored[1].due,floor);
      assert.equal(restored[1].completedAt,null);
      assert.equal(restored[1].annotation.comment,'keep');
    }
  }
});

test('a delayed date generated here rolls back on unlink, but the same imported date still needs approval',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runInNewContext}=await import('node:vm');
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const handlers=html.slice(html.indexOf('function completeEligibleRetests('),html.indexOf('function actionableRetests('));
  const calls=[];
  let id=0;
  const context={state:{attempts:[],retests:[]},PowerhouseEvidence:rules,uid:()=>String(++id),toast(){},
    window:{PowerhouseCoreStore:{readOnly:false}},privateRetests:()=>true,confirm(message){calls.push(message);return false;}};
  runInNewContext(handlers,context);
  const delayed={...proof,id:'D',type:'delayed-retest',question:'Task D',date:'2024-03-14'};
  const unlinked={...proof,sourceAttemptId:null};
  context.completeEligibleRetests(base,[base]);
  const initial=JSON.stringify(context.state.retests);
  assert.equal(context.completeEligibleRetests(proof,[base,proof]),true);
  assert.equal(context.completeEligibleRetests(delayed,[base,proof,delayed]),true);
  const active=context.state;
  assert.equal(active.retests[1].due,delayed.date);
  const written=JSON.stringify(active);
  // The same bytes from a backup must never inherit trust from an existing tab.
  context.state=JSON.parse(written);
  assert.equal(context.completeEligibleRetests(unlinked,[base,unlinked,delayed]),null);
  assert.equal(calls.length,1);
  assert.equal(JSON.stringify(context.state),written);
  context.state=active;
  assert.equal(context.completeEligibleRetests(unlinked,[base,unlinked,delayed]),false);
  assert.equal(calls.length,1);
  assert.equal(JSON.stringify(context.state.retests),initial);
  assert.equal(JSON.stringify(active),written);
});

test('changing a generated date in place or replacing its row retires automatic date recognition',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runInNewContext}=await import('node:vm');
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const handlers=html.slice(html.indexOf('function completeEligibleRetests('),html.indexOf('function actionableRetests('));
  for (const replace of [false,true]) {
    let id=0,calls=0;
    const context={state:{attempts:[],retests:[]},PowerhouseEvidence:rules,uid:()=>String(++id),toast(){},
      window:{PowerhouseCoreStore:{readOnly:false}},privateRetests:()=>true,confirm(){calls++;return false;}};
    runInNewContext(handlers,context);
    context.completeEligibleRetests(base,[base]);
    const active={...proof};
    context.completeEligibleRetests(active,[base,active]);
    if (replace) context.state.retests[1]={...context.state.retests[1]};
    else {
      // Change the linked date and its result in place to another plausible schedule.
      active.date=rules.addDays(active.date,1);
      context.state.retests[0].completedAt=active.date;
      context.state.retests[1].due=rules.addDays(active.date,4);
    }
    const unlinked={...active,sourceAttemptId:null};
    const before=JSON.stringify(context.state);
    assert.equal(context.completeEligibleRetests(unlinked,[base,unlinked]),null);
    assert.equal(calls,1);
    assert.equal(JSON.stringify(context.state),before);
  }
});

test('a personal deadline set before transfer survives a calculated tie without asking to move it',async()=>{
  const {readFileSync}=await import('node:fs');
  const {runInNewContext}=await import('node:vm');
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const handlers=html.slice(html.indexOf('function completeEligibleRetests('),html.indexOf('function actionableRetests('));
  let id=0;
  const context={state:{attempts:[],retests:[]},PowerhouseEvidence:rules,uid:()=>String(++id),toast(){},
    window:{PowerhouseCoreStore:{readOnly:false}},privateRetests:()=>true,confirm(){assert.fail('No shortening');}};
  runInNewContext(handlers,context);
  context.completeEligibleRetests(base,[base]);
  context.state.retests[1].due=rules.addDays(proof.date,4);
  assert.equal(context.completeEligibleRetests(proof,[base,proof]),true);
  const unlinked={...proof,sourceAttemptId:null};
  assert.equal(context.completeEligibleRetests(unlinked,[base,unlinked]),false);
  assert.equal(context.state.retests[1].due,'2024-03-14');
  assert.equal(context.state.retests[1].retestFloorV1,'2024-03-14');
});
