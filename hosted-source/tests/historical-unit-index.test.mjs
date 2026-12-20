import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import '../public/paper-analysis/model.js';

const model=globalThis.PaperObservatory;
const archive=JSON.parse(readFileSync(new URL('../public/paper-analysis/historical.json',import.meta.url),'utf8'));
const historical=model.validate(archive);

test('English Physics 1999 Q39–46 retain PDF page 5 without assigning a printed folio absent from the scan',()=>{
  const paper=historical.papers.find(p=>p.subject==='physics'&&p.medium==='English'&&p.examYear===1999);
  const page=paper.questions.filter(q=>q.locator.includes('PDF page 5,'));
  assert.deepEqual(page.map(q=>q.number),[39,40,41,42,43,44,45,46]);
  for(const q of page)assert.ok(q.locator.endsWith('printed page number not visible, Q'+q.number));
});

test('historical unit index resolves every assignable bundled question to its exact sitting and source',()=>{
  let named=0,held=0,provisional=0;
  for(const subject of ['physics','chemistry']){
    for(const medium of ['English','Sinhala']){
      const scoped=model.selected(historical,{subject,medium,from:1980,to:1999});
      const initial=model.historicalUnitIndex(scoped);
      assert.equal(initial.groups.length,0);
      assert.equal(initial.registeredPapers,scoped.length);
      const expected=scoped.flatMap(paper=>paper.questions
        .filter(q=>q.unit!=='Unclassified / boundary review').map(question=>({paper,question})));
      const recorded=new Set();
      assert.deepEqual(new Set(initial.units),new Set(expected.map(entry=>entry.question.unit)));
      for(const unit of initial.units){
        const index=model.historicalUnitIndex(scoped,unit);
        const matches=expected.filter(entry=>entry.question.unit===unit);
        assert.equal(index.total,matches.length);
        for(const {paper,questions} of index.groups){
          assert.equal(paper,scoped.find(row=>row.id===paper.id));
          const ordered=matches.filter(entry=>entry.paper===paper)
            .sort((a,b)=>a.question.number-b.question.number);
          assert.equal(questions.length,ordered.length);
          questions.forEach(({question,review},i)=>{
            assert.equal(question,ordered[i].question);
            assert.ok(question.locator && paper.source.locator);
            assert.equal(review,paper.source.review); // All bundled per-question flags are reviewed.
            if(review==='provisional')provisional++;
            recorded.add(paper.id+'#'+question.number);
          });
        }
      }
      assert.equal(recorded.size,expected.length);
      named+=recorded.size;
      held+=initial.held;
    }
  }
  assert.deepEqual({named,held,provisional},{named:489,held:2,provisional:89});
});

test('historical index excludes aggregate and held-only units, keeps distinct sittings and preserves input order',()=>{
  const base=historical.papers.find(p=>p.subject==='physics'&&p.medium==='English');
  const q={...base.questions[0],unit:'Mechanics',number:1};
  const paper=(id,questions)=>({...base,id,sitting:id,examYear:1994,questions,expectedQuestions:null});
  const left=paper('variant-a',[{...q,number:7},q,{...q,number:3,unit:'Unresolved boundary'}]);
  const right=paper('variant-b',[{...q,number:2}]);
  right.source={...right.source,review:'provisional'};
  right.questions[0].review='inherited';
  const summary={...paper('aggregate',[]),source:{...base.source,basis:'aggregate',review:'inherited'},
    unitCounts:{'Summary label only':27}};
  const outside={...left,id:'outside',examYear:2000};
  const biology={...left,id:'biology',subject:'biology',examYear:2019};
  const scope=[right,summary,biology,outside,left];
  const original=JSON.stringify(scope);
  const result=model.historicalUnitIndex(scope,'Mechanics');
  assert.deepEqual(result.units,['Mechanics']);
  assert.equal(result.registeredPapers,3);
  assert.equal(result.held,1);
  assert.deepEqual(result.groups.map(({paper,questions})=>[paper.id,questions.map(row=>row.question.number)]),
    [['variant-a',[1,7]],['variant-b',[2]]]);
  assert.equal(result.groups[1].questions[0].review,'inherited');
  const reviewed=model.historicalUnitIndex(scope,'Mechanics',true);
  assert.equal(reviewed.total,2);
  assert.equal(reviewed.registeredPapers,1);
  for(const unit of ['mechanics','Summary label only','Unresolved boundary','']){
    assert.equal(model.historicalUnitIndex(scope,unit).total,0);
  }
  assert.equal(JSON.stringify(scope),original);
});

test('each matched sitting distinguishes missing positions, unknown paper size and recorded questions awaiting a unit',()=>{
  const base=historical.papers.find(p=>p.subject==='physics'&&p.medium==='English');
  const question=base.questions[0];
  const questions=['Mechanics','Unresolved boundary','Electricity'].map((unit,i)=>({...question,unit,number:i+1}));
  const withSize=(id,expectedQuestions)=>({...base,id,sitting:id,expectedQuestions,questions});
  const papers=[withSize('partial',5),withSize('unknown',null),withSize('numbered',3)];
  const result=model.historicalUnitIndex(papers,'Mechanics');
  assert.deepEqual(result.groups.map(({paper,questions,coverage})=>[paper.id,questions.length,coverage]),[
    ['numbered',1,{recorded:3,expected:3,unassigned:1,missing:0}],
    ['partial',1,{recorded:3,expected:5,unassigned:1,missing:2}],
    ['unknown',1,{recorded:3,expected:null,unassigned:1,missing:null}]
  ]);
  assert.equal(result.held,3);
});

test('explicit question choices keep source numbers beyond the automatic limit and reject ineligible selections',()=>{
  const paper=historical.papers.find(p=>p.subject==='physics'&&p.medium==='English'&&p.examYear===1999);
  const unit='Oscillations and Waves';
  const rows=paper.questions.filter(q=>q.unit===unit).sort((a,b)=>a.number-b.number);
  assert.ok(rows.length>2);
  const filters={subject:paper.subject,medium:paper.medium,from:1999,to:1999,syllabus:'all',reviewedOnly:false};
  const settings={unit,review:'any',count:2,minutes:15};
  const prepare=(numbers,extra={},id=paper.id)=>model.practicePacket(historical,filters,{...settings,...extra},id,numbers);
  const wanted=[rows.at(-1),rows[0]];
  const packet=prepare(wanted.map(q=>q.number));
  assert.deepEqual(packet.questions.map(q=>[q.number,q.questionLocator]),[...wanted].reverse().map(q=>[q.number,q.locator]));
  assert.equal(packet.scope.eligibleQuestions,rows.length);
  assert.deepEqual(prepare(null).questions.map(q=>q.number),rows.slice(0,2).map(q=>q.number));
  for(const invalid of [[],[0],[wanted[0].number,wanted[0].number],[String(wanted[0].number)],rows.slice(0,3).map(q=>q.number),[paper.questions.find(q=>q.unit!==unit).number]])assert.throws(()=>prepare(invalid));
  assert.throws(()=>prepare([wanted[0].number],{},''));
  assert.throws(()=>prepare([wanted[0].number],{review:'inherited'}));
});
