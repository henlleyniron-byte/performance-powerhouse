import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/powerhouse/model.js';
const {checkTime,timedTarget} = globalThis.PowerhouseModel;
const source=Object.freeze({id:'a',subject:'physics',topicKey:'physics|0|0',type:'topic-question',date:'2024-02-26',question:'Fictional 1',note:'private',earned:0,total:5});
const slot=Object.freeze({stage:1,due:'2024-02-29',sourceAttemptId:'a',topicKey:source.topicKey});
const second=Object.freeze({...slot,stage:2,due:'2024-03-04'});
const transfer=Object.freeze({...slot,completedAt:'2024-03-01',completedByAttemptId:'b'});
test('only a matching open due check supplies a minimal timer target',()=>{
  assert.deepEqual(timedTarget(slot,source,'2024-02-29'),{id:'a',type:'fresh-transfer',topic:source.topicKey,due:slot.due});
  for(const changes of [{stage:0},{stage:3},{due:'2024-02-30'},{due:'2024-03-02'},{evidenceConflict:true},{completedByAttemptId:'b'},{topicKey:'physics|1|0'},{sourceAttemptId:'z'}]){
    assert.equal(timedTarget({...slot,...changes},source,'2024-03-01'),null);
  }
});
test('dates and incomplete originals never create a premature timer invitation',()=>{
  for(const changes of [{id:null},{subject:'biology'},{topicKey:2},{question:3},{question:'  '},{date:'2024-02-31'},{type:'reattempt'},{type:'fresh-transfer'}]){
    assert.equal(timedTarget(slot,{...source,...changes},'2024-02-29'),null);
  }
  assert.equal(timedTarget({...slot,due:'2024-02-27'},source,'2024-02-28'),null);
  assert.equal(timedTarget(slot,source,'not-a-date'),null);
});
test('a delayed clock needs four days since a verified transfer of this exact original',()=>{
  for(const changes of [{completedByAttemptId:''},{sourceAttemptId:'else'},{stage:2},{topicKey:'biology|0|0'},{completedAt:'2024-02-28'}]){
    assert.equal(timedTarget(second,source,'2024-03-05',{...transfer,...changes}),null);
  }
  assert.equal(timedTarget(second,source,'2024-03-05'),null);
  assert.equal(timedTarget(second,source,'2024-03-04',transfer),null);
  assert.equal(timedTarget(second,source,'2024-03-05',transfer).type,'delayed-retest');
});
test('the countdown never fills a whole minute for sub-minute work',()=>{
  assert.deepEqual(checkTime(15,1000,1000),{elapsed:0,remaining:900,finished:false,logMinutes:null});
  assert.equal(checkTime(5,1000,60999).logMinutes,null);
  assert.equal(checkTime(5,1000,61000).logMinutes,1);
  assert.equal(checkTime(10,1000,91000).logMinutes,2);
});
test('sleep and tab suspension cap answer time at the chosen duration',()=>{
  for(const minutes of [5,10,15]){
    const elapsed=minutes*60;
    const end={elapsed,remaining:0,finished:true,logMinutes:minutes};
    assert.deepEqual(checkTime(minutes,0,elapsed*1000),end);
    assert.deepEqual(checkTime(minutes,0,elapsed*1000+2400000),end);
    assert.equal(checkTime(minutes,0,elapsed*1000-1).finished,false);
  }
  for (const bad of [[5,5,4],[5,0,NaN],[10,Infinity,0],[20,0,1],['5',0,1]]) assert.equal(checkTime(...bad),null);
});
