const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const context={module:{exports:{}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/paper-analysis/model.js'),'utf8'),context);
const M=context.module.exports;
const plain=value=>JSON.parse(JSON.stringify(value));

function aggregate(id,year,expected,counts,extra={}) {
 return {id,subject:'physics',examYear:year,sitting:id,medium:'English',syllabus:'Declared course A',expectedQuestions:expected,
  source:{label:'Synthetic annual labels',locator:'Synthetic record '+id,sha256:'',review:'inherited',basis:'aggregate'},
  questions:[],unitRegister:['Mechanics','Thermal','Unresolved'],unitCounts:counts,...extra};
}
const bundle=papers=>M.validate({schema:M.SCHEMA,title:'Synthetic inventory',notes:'',papers});
function history(papers){return plain(M.unitHistory(bundle(papers).papers,'Mechanics'));}
const yearFilters={subject:'physics',medium:'English',from:2019,to:2021,syllabus:'all',reviewedOnly:false};
const packetControls={unit:'Mechanics',review:'any',count:10,minutes:20};

test('two sitting comparison uses bounded shares, actual denominators and individually identified sittings',()=>{
 const a=aggregate('main',2020,60,{Mechanics:9,Thermal:46,Unresolved:3});
 const b=aggregate('resit',2020,50,{Mechanics:13,Thermal:37},{unitRegister:['Mechanics','Thermal','Unresolved','Electricity']});
 const input=bundle([a,b]),original=JSON.stringify(input);
 const pair=M.compareSittings(a,b);
 assert.deepEqual([pair.reference.held,pair.reference.missing,pair.comparison.held,pair.comparison.missing],[3,2,0,0]);
 const mechanics=pair.rows.find(x=>x.unit==='Mechanics');
 assert.deepEqual([mechanics.reference.lower,mechanics.reference.upper,mechanics.comparison.lower,mechanics.comparison.upper],[9,14,13,13]);
 assert.equal(mechanics.change.direction,'higher');
 assert.ok(Math.abs(mechanics.change.lower-(26-100*14/60))<1e-12);
 assert.equal(mechanics.change.upper,11);
 assert.equal(pair.rows.find(x=>x.unit==='Thermal').change.direction,'lower');
 assert.equal(pair.rows.find(x=>x.unit==='Electricity').change,null);
 assert.equal(pair.rows.some(x=>x.unit==='Unresolved'),false);
 assert.equal(JSON.stringify(input),original);
});

test('share directions distinguish equal percentages, open bounds, missing sizes and incompatible variants',()=>{
 const a=aggregate('a',2019,50,{Mechanics:10,Thermal:40});
 const b=aggregate('b',2020,60,{Mechanics:12,Thermal:48});
 const change=(other)=>M.compareSittings(a,other).rows.find(x=>x.unit==='Mechanics').change;
 assert.deepEqual(plain(change(b)),{lower:0,upper:0,direction:'equal'});
 assert.equal(change({...b,unitCounts:{Mechanics:9,Thermal:46}}).direction,'undetermined');
 assert.equal(change({...b,unitCounts:{Mechanics:12,Thermal:45}}).direction,'equal-or-higher');
 assert.equal(change({...b,unitCounts:{Mechanics:9,Thermal:48}}).direction,'equal-or-lower');
 assert.equal(change({...b,expectedQuestions:null}),null);
 for(const other of [a,{...b,subject:'biology'},{...b,medium:'Tamil'},{...b,syllabus:'Different variant'}])assert.equal(M.compareSittings(a,other),null);
 for(const extra of [{medium:'Unspecified'},{syllabus:'Variant not rechecked'},{syllabus:'N/A'},{syllabus:'Format not recorded'}])assert.equal(M.compareSittings({...a,...extra},{...b,...extra}),null);
});

test('weights paper sizes, pools all sittings of each endpoint year, and excludes missing years',()=>{
 const groups=history([
  aggregate('a',2019,60,{Mechanics:12,Thermal:48}),
  aggregate('b',2021,50,{Mechanics:5,Thermal:45}),
  aggregate('c',2021,50,{Mechanics:15,Thermal:35}),
 ]);
 const g=groups[0];
 assert.deepEqual(g.pooled,{lower:32,upper:32,denominator:160});
 assert.deepEqual([g.present,g.absent,g.uncertain,g.pooledSittings],[3,0,0,3]);
 assert.deepEqual(g.change,{firstYear:2019,lastYear:2021,lower:0,upper:0});
 assert.deepEqual(g.rows.map(row=>row.paper.id),['b','c','a']);
});
test('separates a real zero, a lower bound, unknown taxonomy and an unknown paper size',()=>{
 const papers=[
  aggregate('first',2019,50,{Thermal:50}),
  aggregate('held',2020,50,{Mechanics:3,Thermal:42,Unresolved:2}),
  aggregate('unregistered',2020,60,{Thermal:60},{unitRegister:['Thermal']}),
  aggregate('unknown-size',2020,null,{Mechanics:1,Thermal:2}),
 ];
 const g=history(papers)[0], byId=Object.fromEntries(g.rows.map(r=>[r.paper.id,r]));
 assert.deepEqual([byId.first.lower,byId.first.upper],[0,0]);
 assert.deepEqual([byId.held.lower,byId.held.upper],[3,8]);
 assert.deepEqual([byId.unregistered.lower,byId.unregistered.upper],[null,null]);
 assert.deepEqual([byId['unknown-size'].lower,byId['unknown-size'].upper],[1,null]);
 assert.deepEqual([g.present,g.absent,g.uncertain,g.pooledSittings],[2,1,1,2]);
 assert.deepEqual(g.pooled,{lower:3,upper:8,denominator:100});
 assert.equal(g.change,null);
});
test('retains ambiguity in first-to-last change and isolates medium, era and unspecified labels',()=>{
 const a=aggregate('a',2019,50,{Mechanics:5,Thermal:43,Unresolved:2});
 const b=aggregate('b',2021,50,{Mechanics:6,Thermal:44});
 const c=aggregate('c',2022,50,{Mechanics:20,Thermal:30},{syllabus:'Other era'});
 const d={...b,id:'d',medium:'Tamil'};
 const e={...a,id:'e',syllabus:'Variant not rechecked'};
 const f={...b,id:'f',syllabus:'Variant not rechecked'};
 const g=history([a,b,c,d,e,f]);
 assert.equal(g.length,4);
 const change=g.find(x=>x.syllabus===a.syllabus&&x.medium==='English').change;
 assert.equal(change.firstYear,2019); assert.equal(change.lastYear,2021);
 assert.ok(Math.abs(change.lower+2)<1e-9);assert.ok(Math.abs(change.upper-2)<1e-9);
 assert.equal(g.find(x=>x.syllabus===e.syllabus).change,null);
 assert.equal(g.find(x=>x.medium==='Tamil').change,null);
});
test('per-sitting packet keeps resits separate, preserves v1 shape, and rejects a missing or filtered sitting',()=>{
 function exact(id){
  const p=aggregate(id,2020,2,{});
  p.source={...p.source,basis:'question-records'};
  p.questions=[1,2].map(number=>({number,unit:'Mechanics',topic:'Synthetic',review:'inherited',locator:id+' Q'+number,rationale:'Synthetic classification'}));
  return p;
 }
 const data=bundle([exact('main'),exact('resit')]),before=JSON.stringify(data);
 const all=M.practicePacket(data,yearFilters,packetControls);
 const one=M.practicePacket(data,yearFilters,packetControls,'resit');
 assert.deepEqual(plain(one.questions.map(q=>q.paperId)),['resit','resit']);
 assert.deepEqual(plain([one.selection.from,one.selection.to,one.selection.syllabus,one.scope.registeredPapers,one.scope.missingYears]),[2020,2020,'Declared course A',1,[]]);
 assert.deepEqual(Object.keys(one.selection),Object.keys(all.selection));
 assert.ok(M.packetWorksheetMarkdown(one,'attempt').includes('resit Q2'));
 assert.equal(all.questions.length,4);assert.equal(JSON.stringify(data),before);
 for(const filters of [yearFilters,{...yearFilters,medium:'Tamil'}]){
  const id=filters.medium==='English'?'removed':'resit';
  assert.throws(()=>M.practicePacket(data,filters,packetControls,id),/sitting/i);
 }
});
