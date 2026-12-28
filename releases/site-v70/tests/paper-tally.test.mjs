import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code = readFileSync(new URL('../public/powerhouse/paper-tally.js',import.meta.url),'utf8');
const context = vm.createContext({});
vm.runInContext(code,context);
const {score} = context.PowerhouseTally;
const result = (mode,rows) => JSON.parse(JSON.stringify(score(mode,rows)));
test('An unmarked item never becomes a point, zero or a complete score',()=>{
  for (const item of [null,undefined,'','clear','toString','__proto__','correct',{},1]) {
    const x = score('mcq',['right',item]);
    assert.equal(x.complete,false);
    assert.equal(x.earned,null);
    assert.equal(x.total,null);
    assert.equal(x.marked,1);
  }
  assert.equal(score('mcq',Array(50)).marked,0);
});
test('An explicitly marked 35/50 with four correct guesses preserves both totals',()=>{
  const r = result('mcq',[...Array(15).fill('wrong'),...Array(4).fill('guessRight'),...Array(31).fill('right')]);
  assert.deepEqual([r.earned,r.total,r.guesses,r.items],[35,50,4,50]);
  assert.deepEqual(r.lost, Array.from({length:15},(_,i)=>i+1));
  assert.deepEqual(r.guessed,[16,17,18,19]);
});
test('Guessed losses count once in each relevant list and clear actually unmarks',()=>{
  const rows=['guessWrong','wrong','right','guessRight'];
  assert.deepEqual(result('mcq',rows),{complete:true,marked:4,items:4,earned:2,total:4,guesses:2,lost:[1,2],guessed:[1,4]});
  rows[0]='clear';
  assert.equal(score('mcq',rows).complete,false);
  assert.deepEqual(result('mcq',rows).lost,[2]);
  assert.equal(score('mcq',['wrong']).earned,0);
});
test('Written half marks and a true zero carry only deliberate confidence evidence',()=>{
  const rows=[{earned:'0',total:'2.5',guessed:'no'},{earned:'7.5',total:'7.5',guessed:'yes'}];
  assert.deepEqual(result('written',rows),{complete:true,marked:2,items:2,earned:7.5,total:10,guesses:1,lost:[1],guessed:[2]});
  for (const pair of [{earned:''},{earned:' '},{earned:'-1'},{earned:'2.6'},{earned:'2.51'},{earned:'3'},{earned:'1e0'},{total:'0'},{total:''},{guessed:'unknown'},{guessed:''},{guessed:false}]) {
    const r=score('written',[{...rows[0],...pair},rows[1]]);
    assert.equal(r.complete,false);
    assert.equal(r.earned,null);
    assert.equal(r.total,null);
  }
});
test('Unknown modes and impossible grid sizes do not return draft data',()=>{
  for(const [mode,rows] of [['unknown',['right']],['mcq',null],['written',[]],['mcq',[]],['mcq',Array(51)],['written',Array(21)]])assert.equal(score(mode,rows),null);
});
test('Tally runs through private loading and the normal unsubmitted attempt form only',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(html,/type="application\/x-powerhouse-private" data-private-src="\/powerhouse\/paper-tally\.js"/);
  assert.doesNotMatch(code,/localStorage|sessionStorage|indexedDB|\bfetch\(|saveState\(|\.submit\(|requestSubmit\(/);
  assert.match(code,/PowerhouseAttemptDraft\.recoveryStatus\(\) === null/);
  assert.match(code,/powerhouse-share-state/);
  assert.match(code,/openAttemptDialog\(/);
});
