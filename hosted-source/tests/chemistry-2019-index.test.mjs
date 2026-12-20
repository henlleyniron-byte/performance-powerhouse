import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../public/chemistry-intelligence/index.html',import.meta.url),'utf8');
const index = page.split('id="paper-2019"')[1]?.split('</section>')[0] || '';
const units = [...index.matchAll(/<details><summary>(.*?) — (\d+) of 50<\/summary>([\s\S]*?)<\/details>/g)];
const refs = [...index.matchAll(/data-question="(\d+)" data-page="(\d+)" data-unit="(\d+)"/g)]
  .map(([,q,p,u])=>({q:+q,p:+p,u:+u})).sort((a,b)=>a.q-b.q);

test('2019 Chemistry locates all fifty questions exactly once on the printed exam pages',()=>{
  assert.match(page,/href="#paper-2019"/);
  assert.match(index,/AL\/2019\/02\/E-I \(NEW\)/);
  assert.deepEqual(refs.map(r=>r.q),Array.from({length:50},(_,i)=>i+1));
  const ends=[5,11,18,24,30,35,40,50];
  for(const r of refs) assert.equal(r.p,ends.findIndex(last=>r.q<=last)+1,'Q'+r.q);
});
test('editorial unit counts and mixed questions reconcile to the full paper',()=>{
  assert.equal(units.length,15);
  for(const [,label,count,content] of units){
    const unit=label.startsWith('Mixed')?0:Number(label.match(/^Unit (\d+)/)[1]);
    const listed=[...content.matchAll(/data-unit="(\d+)"/g)].map(m=>Number(m[1]));
    assert.deepEqual(listed,Array(Number(count)).fill(unit));
  }
  assert.deepEqual(refs.filter(r=>r.u===0).map(r=>r.q),[11,14]);
  assert.equal(refs.filter(r=>r.u>0).length,48);
  assert.doesNotMatch(index,/data-answer|answer-key|<iframe|drive\.google\.com/i);
});

