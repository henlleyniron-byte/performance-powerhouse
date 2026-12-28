import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import '../public/powerhouse/model.js';

const model=globalThis.PowerhouseModel;
const page=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const main=page('index.html');
const begin=main.indexOf('let correctionReview = null;');
const end=main.indexOf('function openAttemptDialog(',begin);
const row={id:'item',question:'Original <units>',earned:2,total:5,date:'2026-06-02',note:'Keep this rule',other:{tag:2}};
function editor(attempts=[structuredClone(row)]){
  assert.ok(begin>0&&end>begin,'Use the actual correction review code');
  const nodes={'v6-edit-id':{value:row.id},'attempt-dialog':{open:true},'edit-review':{hidden:true,textContent:''}};
  const calls=[];
  const scope=vm.createContext({
    state:{attempts},window:{PowerhouseCoreStore:{readOnly:false}},shareSafeMode:false,
    location:{href:'https://example.invalid/index.html'},URL,
    document:{body:{classList:{contains(){return false;}}}},$:id=>nodes[id],confirm(text){calls.push(text);return false;}
  });
  vm.runInContext(main.slice(begin,end),scope);
  return {scope,nodes,calls,request:{...row,earned:0}};
}

test('cleared counts cannot become an invented one or zero, and explicit zero is valid',()=>{
  for(const guess of ['',null,undefined,' ','-1','0.5','2','x'])assert.ok(model.parseCounts('1',guess).error);
  for(const items of ['',null,undefined,' ','0','-1','1.2','501'])assert.ok(model.parseCounts(items,'0').error);
  for(const items of [1,12,500]) for(const guesses of [0,1,items]){
    assert.deepEqual(model.parseCounts(String(items),String(guesses)),{items,guesses,error:''});
  }
});
test('both logging screens validate counts and marked scores before preparing evidence',()=>{
  for(const source of [main,page('al-performance-command-centre.html')]){
    const submit=source.slice(source.indexOf('function submitAttempt('),source.indexOf('function deleteAttempt('));
    assert.match(submit,/PowerhouseModel\.parseCounts\(/);
    assert.match(submit,/PowerhouseModel\.parseMarks\(/);
    assert.doesNotMatch(submit,/attempt-guesses'\)\.value\s*\|\|/);
    assert.match(source,/<input id="attempt-guesses"[^>]*required/);
  }
});
test('missing and duplicate correction targets cannot be turned into a new attempt',()=>{
  for(const rows of [[],[row,row]]){
    const {scope,request,calls,nodes}=editor(rows);
    scope.startCorrectionReview(row.id,true);
    assert.equal(scope.approveCorrection(request),false);
    assert.equal(calls.length,0);
    assert.match(nodes['edit-review'].textContent,/missing/);
    assert.deepEqual(scope.state.attempts,rows);
  }
});
test('an old correction shows the current result, requires a decision and preserves a zero',()=>{
  const {scope,request,calls,nodes}=editor();
  scope.startCorrectionReview(row.id,true);
  const label=nodes['edit-review'].textContent;
  assert.ok(label.includes('2/5')&&label.includes(row.question)&&label.includes(row.note));
  assert.equal(scope.approveCorrection(request),false);
  assert.equal(calls.length,1);
  assert.match(calls[0],/0\/5/);
  scope.confirm=()=>true;
  assert.equal(scope.approveCorrection(request),true);
  assert.deepEqual(scope.state.attempts,[row]);
  scope.clearCorrectionReview();
  assert.equal(nodes['edit-review'].textContent,'');
  assert.equal(nodes['edit-review'].hidden,true);
});
test('a normal edit keeps its existing workflow but changes to saved data stop it',()=>{
  const {scope,request,calls,nodes}=editor();
  scope.startCorrectionReview(row.id,false);
  assert.equal(scope.approveCorrection(request),true);
  scope.state.attempts[0].other.tag++;
  assert.equal(scope.approveCorrection(request),false);
  nodes['v6-edit-id'].value='';
  assert.equal(scope.approveCorrection({...request,id:'new'}),false);
  assert.equal(calls.length,0);
});
test('a recovered edit is checked again after confirmation including identity, privacy and stale storage',()=>{
  for(const change of [
    q=>{q.scope.state.attempts[0].earned=3;},
    q=>{q.scope.shareSafeMode=true;},
    q=>{q.scope.location.href+='?share=0&share=1';},
    q=>{q.scope.window.PowerhouseCoreStore.readOnly=true;},
    q=>{q.scope.window.PowerhouseAttemptDraft={recoveryStatus:()=>'review'};},
    q=>{q.nodes['attempt-dialog'].open=false;},
    q=>{q.nodes['v6-edit-id'].value='another-id';},
    q=>{q.scope.clearCorrectionReview();}
  ]){
    const q=editor();
    q.scope.startCorrectionReview(row.id,true);
    let prompt=false;
    q.scope.confirm=()=>{prompt=true;change(q);return true;};
    assert.equal(q.scope.approveCorrection(q.request),false);
    assert.equal(prompt,true);
  }
});
test('shared entry cannot request a private comparison or expose a saved correction',()=>{
  const {scope,request,calls,nodes}=editor();
  scope.location.href+='?share=%31';
  scope.startCorrectionReview(row.id,true);
  assert.equal(scope.approveCorrection(request),false);
  assert.equal(calls.length,0);
  assert.equal(nodes['edit-review'].textContent,'');
});
test('a cancelled opening does not fill or replace another editor with the selected row',()=>{
  const script=page('powerhouse/app.js');
  const code=script.slice(script.indexOf('function editAttempt('),script.indexOf('function reviewText('));
  const scope=vm.createContext({shareSafeMode:false,openAttemptDialog:()=>false,el(){assert.fail('No fields may be touched');}});
  vm.runInContext(code,scope);
  scope.editAttempt(row);
});
