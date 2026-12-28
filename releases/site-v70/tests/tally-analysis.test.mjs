import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('../public/powerhouse/paper-tally.js',import.meta.url),'utf8'),context);
const {score,diagnostics}=context.PowerhouseTally;
const diag=(...args)=>JSON.parse(JSON.stringify(diagnostics(...args)));
const part=(earned,total,guessed='no')=>({earned,total,guessed});
test('A blank, invalid mark or absent guess choice cannot produce a report',()=>{
 for(const row of [null,'',undefined,'clear',1,'__proto__','unknown'])assert.equal(diag('mcq',['right',row]),null);
 for(const row of [part('','4'),part('2','1'),part('1',''),part('1','1',''),part('1','1','unknown'),part('0','0')])assert.equal(diag('written',[row]),null);
 assert.equal(diag('mcq',Array(50)),null);
 assert.equal(diag('mcq',[]),null);
});
test('Paper positions follow the actual question range, even when the range crosses tens',()=>{
 const rows=Object.freeze(['right','wrong','guessWrong','guessRight','right']);
 const r=diag('mcq',rows,39);
 assert.deepEqual(r.blocks,[
   {bucket:3,start:39,end:40,earned:1,total:2,loss:1,guessed:0,review:1},
   {bucket:4,start:41,end:43,earned:2,total:3,loss:1,guessed:2,review:2}
 ]);
 assert.deepEqual(r.flagged.map(i=>i.n),[40,41,42]);
 assert.equal(r.firstLoss,40);assert.equal(r.firstFullGuess,42);
 assert.equal(r.guessedLosses,1);assert.equal(r.fullGuesses,1);assert.equal(r.marksLost,2);
 for(const n of [0,1.5,-1,NaN,'41',47,51])assert.equal(diag('mcq',rows,n),null);
 assert.equal(diag('mcq',['wrong'],50).firstLoss,50);
 assert.equal(diag('written',[part('0','1')],2),null);
});
test('The 50-question synthetic set flags each missed or guessed item only once',()=>{
 const rows=Object.freeze([...Array(15).fill('wrong'),...Array(4).fill('guessRight'),...Array(31).fill('right')]);
 const r=diag('mcq',rows);
 assert.deepEqual(r.blocks.map(b=>b.earned),[0,5,10,10,10]);
 assert.equal(r.flagged.length,19);
 assert.equal(r.marksLost,15);assert.equal(r.fullGuesses,4);
 assert.equal(score('mcq',rows).earned,35);
 assert.equal(diag('mcq',Array(50).fill('guessWrong')).flagged.length,50);
});
test('Each completed outcome combination preserves earned marks and overlapping categories',()=>{
 const states=['right','wrong','guessRight','guessWrong'];
 for(let bits=0;bits<256;bits++){
   const rows=Array.from({length:4},(_,i)=>states[(bits>>(2*i))&3]);
   const r=diag('mcq',rows,9);
   const earned=rows.filter(t=>['right','guessRight'].includes(t)).length;
   const flagged=rows.filter(t=>t!=='right').length;
   assert.equal(r.blocks.reduce((n,t)=>n+t.earned,0),earned);
   assert.equal(r.marksLost,4-earned);
   assert.equal(r.flagged.length,flagged);
   assert.equal(new Set(r.flagged.map(t=>t.n)).size,flagged);
   assert.equal(r.guessedLosses,rows.filter(t=>t==='guessWrong').length);
   assert.equal(r.fullGuesses,rows.filter(t=>t==='guessRight').length);
   assert.equal(r.blocks.reduce((n,t)=>n+t.review,0),flagged);
   assert.equal(r.firstLoss,rows.findIndex(t=>['wrong','guessWrong'].includes(t))<0?null:9+rows.findIndex(t=>['wrong','guessWrong'].includes(t)));
 }
});
test('A written report weights actual marks, distinguishes first from largest loss and accepts true halves',()=>{
 const rows=Object.freeze([part('.5','1.00'),part('1.50','5.5','yes'),part('0.50','0.50','yes')].map(r=>Object.freeze(r)));
 const r=diag('written',rows);
 assert.equal(r.marksLost,4.5); assert.equal(r.firstLoss,1);
 assert.equal(r.largestLoss.n,2);assert.equal(r.largestLoss.lost,4);
 assert.equal(r.fullGuesses,1);assert.equal(r.guessedLosses,1);
 assert.equal(r.blocks[0].earned,2.5);assert.equal(r.blocks[0].total,7);
 assert.equal(score('written',[part('0.0','1000.00')]).earned,0);
 for(const s of ['-0','-1','1e0','1000.5','1.25','.','NaN','Infinity','+0','0x01','0.05','1.',' . ','.0'])assert.equal(diag('written',[part(s,'1000')]),null);
});
test('Full marks and full marks from a guess keep different follow-up advice',()=>{
 const solid=diag('written',[part('2.0','2')]),guess=diag('mcq',['guessRight'],41);
 assert.deepEqual(solid.flagged,[]);assert.equal(solid.firstLoss,null);assert.equal(solid.largestLoss,null);
 assert.equal(guess.firstFullGuess,41);assert.equal(guess.firstLoss,null);assert.equal(guess.marksLost,0);
});
