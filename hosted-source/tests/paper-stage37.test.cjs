const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'../public/paper-analysis/app.js'),'utf8');
function block(a,b){
 const start=app.indexOf(a),end=app.indexOf(b,start+a.length);assert.ok(start>=0&&end>start);return app.slice(start,end);
}
const h=3600000,base=Date.parse('2026-10-01T05:00:00+05:30'),at=t=>new Date(t).toISOString(),sAt=(hr)=>at(base+hr*h);
const paper='scan34-biology-2024-II';
function session(id,hr,extra={}){
 return {id,at:sAt(hr),subject:'biology',year:2024,paper,items:[{number:3,unit:null,state:'answered',confidence:'high',mark:'correct',family:'',repaired:false,...extra}]};
}
const repair=()=>session('repair-001',0,{mark:'missed',family:'M',repaired:true});
const later=(extra={})=>session('answer-001',38,extra);
function proof(aid='own',key=true,hr=36,id='answer-001'){
 return {id,start:sAt(hr),limit:5,items:[{number:3,end:25000,aid,key}]};
}
function fresh(){
 const g=vm.createContext({Blob,proof37:new Map(),sessions34:[],bundled:{papers:[]},shelf34:[{id:paper,subject:'biology',year:2024,second:true}]});
 vm.runInContext([block('// Stage 37 review evidence','// End Stage 37 review evidence'),block('function fields36(','function point36('),block('function localPaper34(','function beginLocal34('),block('function unit34(','function backup34('),block('function commit37(','function backup37('),block('function retestQueue34(','function retestCalendar34('),block('// Modern Sri Lankan examination sessions.','function showCalendar35(')].join('\n'),g);
 return g;
}
const snap=g=>JSON.stringify(g.envelope37(g.sessions34,g.proof37));
const status=(g,hr=40)=>g.retestQueue34(g.sessions34,base+hr*h).rows[0]?.label;
const metrics=(g,from=0)=>g.results37(g.sessions34,g.proof37,'biology',from,base+96*h);
function pair(e=proof(),item={},second=later(item)){
 const g=fresh();g.commit37([repair(),second],e?[e]:[]);return g;
}
test('Stage 37 accepts a timed independently checked answer inside the correct window',()=>{
 const g=pair(),m=metrics(g);assert.equal(m.confirmed,1);assert.equal(m.events[0].reason,'confirmed');assert.equal(status(g),undefined);assert.equal(m.onTime,1);
});
test('Stage 37 assisted, undeclared and unchecked correct answers retain the due row',()=>{
 for(const [aid,checked,reason] of [['help',true,'help'],['unknown',true,'unknown'],['own',false,'key']]){
  const g=pair(proof(aid,checked));assert.equal(status(g),aid==='help'?'Upcoming':'Due now');assert.equal(metrics(g).confirmed,0);assert.equal(metrics(g).events[0].reason,reason);
  assert.equal(g.cal35Available(g.sessions34,base+40*h).length,1);
 }
});
test('Stage 37 a guess, blank, unmarked answer or miss cannot satisfy a retest',()=>{
 for(const extra of [{state:'guessed'},{mark:'missed'},{state:'blank',mark:'unmarked',confidence:'unknown'},{mark:'unmarked'}]){
  const g=pair(proof(extra.state==='blank'?'unknown':'own',extra.mark!=='unmarked'),extra);assert.equal(metrics(g).confirmed,0);assert.ok(status(g));
 }
});
test('Stage 37 uncertain and unrated responses remain under review',()=>{
 for(const confidence of ['unknown','low']){const g=pair(proof(),{confidence});assert.equal(status(g),'Due now');assert.equal(metrics(g).events[0].reason,'uncertain');}
 assert.equal(metrics(pair(proof(),{confidence:'medium'})).confirmed,1);
});
test('Stage 37 starting even one millisecond early cannot pass through a later save',()=>{
 const e=proof();e.start=at(base+24*h-1);
 const g=pair(e);assert.equal(status(g),'Due now');assert.equal(metrics(g).events[0].timing,'early');assert.equal(metrics(g).confirmed,0);
});
test('Stage 37 exact 24-hour start and 72-hour response boundaries are inclusive',()=>{
 for(const [start,result] of [[24*h,true],[72*h-25000,true],[72*h-24999,false]]){
  const e=proof();e.start=at(base+start);const g=pair(e,{},session('answer-001',75));
  assert.equal(!!metrics(g).confirmed,result);assert.equal(status(g,80),undefined);
 }
});
test('Stage 37 unknown timing on older results cannot establish independence',()=>{
 const g=pair(null);assert.equal(JSON.parse(snap(g)).schema,'powerhouse-history-1');assert.equal(status(g),undefined);
 assert.deepEqual([metrics(g).confirmed,metrics(g).unknown,metrics(g).onTime],[0,1,0]);
});
test('Stage 37 another sitting, part, question or subject cannot repair the original',()=>{
 const g=fresh();for(const changes of [{paper:'other'},{paper:'scan34-biology-2024-I'},{subject:'physics'},{items:later({number:7}).items},{year:2026}]){
  const result={...later(),...changes};const row=g.results37([repair(),result],new Map([['answer-001',proof()]]),'biology',0,base+50*h);assert.equal(row.confirmed,0);
 }
});
test('Stage 37 ordering, period and repeated session identities cannot inflate counts',()=>{
 const g=pair();const m=g.results37([later(),repair(),later()],g.proof37,'biology',0,base+40*h);
 assert.equal(m.confirmed,1);assert.equal(metrics(g,base+1).events.length,0);
 assert.equal(g.results37(g.sessions34,g.proof37,'biology',0,base+37*h).events.length,0);
});
test('Stage 37 a later unaided result after help is separate and closes the reminder',()=>{
 const g=pair(proof('help'));g.commit37([session('answer-002',66)],[proof('own',true,65,'answer-002')]);
 const m=metrics(g);assert.equal(m.onTime,2);assert.equal(m.help,1);assert.equal(m.confirmed,1);assert.equal(status(g,68),undefined);
});
test('Stage 37 rerepair starts a new clock and an answer after the earlier deadline stays early',()=>{
 const g=pair(proof(),{mark:'missed',family:'M',repaired:true});g.commit37([session('answer-002',45)],[proof('own',true,44,'answer-002')]);
 assert.equal(status(g,46),'Upcoming');assert.equal(metrics(g).confirmed,0);assert.equal(metrics(g).events[0].from.id,'answer-001');
});
test('Stage 37 an answer started before a competing repair cannot erase it',()=>{
 const e=proof();e.start=at(base-1000);const g=pair(e);assert.equal(status(g),'Due now');assert.equal(metrics(g).events[0].timing,'overlap');
});
test('Stage 37 a per-question time budget flags a slow answer separately',()=>{
 const first=repair(),second=later(),e=proof();
 for(const s of [first,second])s.items.push({...s.items[0],number:4});
 e.items[0].end=155000;e.items.push({...e.items[0],number:4,end:160000});
 const g=fresh();g.commit37([first,second],[e]);const m=metrics(g);assert.equal(m.slow,1);assert.equal(m.confirmed,2);assert.equal(m.events.find(x=>x.i.number===4).duration,5000);
});
test('Stage 37 proof format carries no words, source links or selected answer',()=>{
 const g=fresh(),r={start:base+36*h,choice:{settings:{minutes:5}},entries:[{end:25000.28,state:'answered',answer:'marker private',aid37:'own',mark:'correct',key37:true}],text36:'SECRET'};
 const b=g.build37(r,later());assert.equal(JSON.stringify(b),JSON.stringify(proof()));assert.doesNotMatch(JSON.stringify(b),/SECRET|marker private/);
});
test('Stage 37 identical imports and downgrade copies leave current evidence unchanged',()=>{
 const g=pair(),s=snap(g),file=JSON.parse(s);g.commit37(file.sessions,g.parse37(file));assert.equal(snap(g),s);g.commit37(file.sessions,[]);assert.equal(snap(g),s);
 const other=fresh();other.commit37(file.sessions,other.parse37(file));assert.equal(snap(other),s);
});
test('Stage 37 rejects conflicting evidence atomically alongside new sessions',()=>{
 const g=pair(),s=snap(g),before=g.sessions34,records=g.proof37;
 assert.throws(()=>g.commit37([later(),session('another-02',78)],[proof('help')]),/Conflicting/);
 assert.equal(snap(g),s);assert.equal(before,g.sessions34);assert.equal(records,g.proof37);
});
test('Stage 37 partial, invalid or unsupported history cannot replace valid data',()=>{
 const g=pair(),s=snap(g),file=JSON.parse(s);
 for(const f of [{schema:'powerhouse-retest-history-2',sessions:file.sessions,evidence:file.evidence},{...file,evidence:[]},{...file,future:true},null,[]])assert.throws(()=>g.parse37(f));
 assert.throws(()=>JSON.parse(s.slice(0,-1)));assert.equal(snap(g),s);
});
test('Stage 37 rejects extra metadata, bad clocks, impossible durations and mismatched references',()=>{
 for(const update of [e=>e.note='secret',e=>e.items[0].note='secret',e=>e.limit=121,e=>e.limit=1,e=>e.start='bad',e=>e.start=sAt(39),e=>e.items[0].end=300001,e=>e.items[0].end=-1,e=>e.items[0].aid='known',e=>e.items[0].number=2,e=>e.items[0].key='true',e=>e.items=[],e=>e.items[0].end=2.7]){
  const g=fresh(),e=proof();update(e);assert.throws(()=>g.commit37([later()],[e]));assert.equal(g.sessions34.length+g.proof37.size,0);
 }
});
test('Stage 37 duplicate, orphaned or impossible evidence cannot attach to an unrelated file',()=>{
 const g=fresh();g.commit37([later()],[]);const before=snap(g);
 assert.throws(()=>g.commit37([later()],[proof(),proof()]));assert.throws(()=>g.commit37([repair()],[proof()]));assert.equal(snap(g),before);
 for(const extra of [{mark:'unmarked'},{state:'blank',mark:'unmarked',confidence:'unknown'}])assert.throws(()=>pair(proof(),extra));
});
test('Stage 37 first and last questions can fall on different sides of the 72h deadline',()=>{
 const f=repair(),s=session('answer-001',74),e=proof();e.start=at(base+72*h-30000);
 for(const x of [f,s])x.items.push({...x.items[0],number:4});
 e.items.push({...e.items[0],number:4,end:45000});
 const g=fresh();g.commit37([f,s],[e]);const m=metrics(g);assert.equal(m.confirmed,1);assert.equal(m.onTime,1);assert.equal(m.events.find(x=>x.i.number===4).timing,'late');
});
test('Stage 37 a correct answer immediately after help cannot earn delayed credit or clear the new appointment',()=>{
 const g=pair(proof('help'));g.commit37([session('answer-002',46)],[proof('own',true,45,'answer-002')]);
 assert.equal(status(g,48),'Upcoming');const r=g.cal35Available(g.sessions34,base+48*h);
 assert.equal(r.length,1);assert.equal(r[0].start,base+62*h);assert.equal(r[0].end,base+110*h);
 assert.equal(metrics(g).confirmed,0);assert.equal(metrics(g).events[0].timing,'early');
 assert.equal(metrics(g).events[0].afterHelp,true);
});
test('Stage 37 aid resets only the affected question, splitting the windows for a mixed session',()=>{
 const g=fresh(),a=repair(),b=later(),e=proof('help');
 a.items.push({...a.items[0],number:4});b.items.push({...b.items[0],number:4,confidence:'low'});
 e.items.push({...e.items[0],number:4,aid:'own',end:30000});
 g.commit37([a,b],[e]);const q=g.retestQueue34(g.sessions34,base+42*h);
 assert.equal(q.rows.length,2);assert.equal(q.rows.find(x=>x.label==='Upcoming').numbers.join(','),'3');assert.equal(q.rows.find(x=>x.label==='Due now').numbers.join(','),'4');
 assert.deepEqual(Array.from(q.windows),[base+24*h,base+62*h]);
});
test('Stage 37 the exact end of the reset period still permits an unaided answer',()=>{
 const g=pair(proof('help'));const p=proof('own',true,80,'answer-002');
 p.start=at(base+110*h-25000);g.commit37([session('answer-002',111)],[p]);
 assert.equal(status(g,112),undefined);const data=g.results37(g.sessions34,g.proof37,'biology',0,base+115*h);
 assert.equal(data.confirmed,1);assert.equal(data.events[0].afterHelp,true);
});
