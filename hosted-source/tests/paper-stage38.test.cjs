const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const file=f=>fs.readFileSync(path.join(__dirname,'../public/paper-analysis/',f),'utf8');
const app=file('app.js');
function block(a,b){const lo=app.indexOf(a),hi=app.indexOf(b,lo+a.length);assert.ok(lo>=0&&hi>lo);return app.slice(lo,hi);}
const core=block('// Stage 38 local desk model','// End Stage 38 local desk model');
const ui=block('// Stage 38 local desk UI','// End Stage 38 local desk UI');
const ctx={};vm.runInNewContext(core+block('function retestQueue34','function retestCalendar34'),ctx);
const {catalog38:years,nearby38:near,refs38:refs,work38:work,plan38:plan,retestQueue34:queue}=ctx;
const stamp=Date.parse('2026-12-01T00:00:00Z'),hrs=3600000;
const row=(year=2024,second=false,subject='biology',props={})=>({id:'scan34-'+subject+'-'+year+'-'+(second?'II':'I'),subject,year,second,paper:true,scheme:true,...props});
const p=row(),other=row(2024,true);
const item=(number,props={})=>({number,mark:'correct',state:'answered',confidence:'high',repaired:false,...props});
const miss=(n,repaired=false)=>item(n,{mark:'missed',repaired});
const session=(id,age,items,paper=p)=>({id,subject:paper.subject,year:paper.year,paper:paper.id,at:new Date(stamp-age*hrs).toISOString(),items});
const known=new Set(['mapped-en']),run=(sessions=[],kind='fresh',input='1–7',cap=5,paper=p)=>plan(paper,sessions,known,queue(sessions,stamp),stamp,kind,input,cap);
const nums=r=>r?Array.from(r.numbers):null;
const get=(a,y)=>a.find(x=>x.year===y);
test('Stage 38 covers 99 subject-years ending in 2025 without manufacturing papers',()=>{
 const all=['biology','chemistry','physics'].map(s=>years([],s));
 assert.deepEqual(all.map(x=>x.length),[7,46,46]);assert.ok(all.flat().every(x=>!x.hasPaper&&!x.hasKey&&x.year<2026));
 assert.equal(years([],'invalid').length,0);
});
test('Stage 38 excludes unlisted, wrong-id, mismatched, unsupported and sealed slots',()=>{
 const a=years([row(2026),row(2018),row(2024,false,'chemistry'),{...p,year:'2024'},{...p,id:'wrong'},{...p,paper:false},{...p,second:'no'},null],'biology');
 assert.ok(!a.some(x=>x.hasPaper));
});
test('Stage 38 part II alone never implies a paired Part I',()=>{
 const r=get(years([other],'biology'),2024);assert.ok(r.hasPaper&&r.hasKey&&!r.completePair);assert.equal(r.paired,1);assert.equal(r.parts[0],null);
});
test('Stage 38 distinguishes a complete pair from a year with partial marking',()=>{
 const r=get(years([p,{...other,schemeOnly:'I'}],'biology'),2024);assert.equal(r.paired,1);assert.equal(r.completePair,false);
 assert.equal(get(years([other,p],'biology'),2024).completePair,true);
});
test('Stage 38 duplicate sitting IDs fail before double-counting',()=>assert.throws(()=>years([p,p],'biology'),/Duplicate/));
test('Stage 38 flags archive year uncertainty for papers and schemes separately',()=>{
 const r=get(years([{...p,schemeProvisional:true},{...other,paperProvisional:true}],'biology'),2024);
 assert.ok(r.provisional&&r.parts[0].schemeUncertain&&!r.parts[0].uncertain&&r.parts[1].uncertain&&!r.parts[1].schemeUncertain);
});
test('Stage 38 legacy shelves with one provisional flag remain conservative',()=>{
 const r=get(years([{...p,provisional:true}],'biology'),2024);assert.ok(r.provisional&&r.parts[0].schemeUncertain&&r.parts[0].uncertain);
});
test('Stage 38 suggestions prefer nearest year with equal part and confirmed date, then most recent',()=>{
 const a=years([row(2021),row(2022,true),row(2023),row(2024),row(2025)],'biology');
 assert.equal(near(a,2022,0).entry.year,2023);assert.equal(near(a,2022,1),null);
});
test('Stage 38 suggestions never substitute provisional or unpaired editions',()=>{
 assert.equal(near(years([{...p,scheme:false},row(2025,false,'biology',{provisional:true})],'biology'),2023,0),null);
});
test('Stage 38 uses the printed numbers only, sorting overlaps and accepting en dashes',()=>{
 assert.deepEqual(Array.from(refs(' 11-13, 3–5, 4,200, 1 ')),[1,3,4,5,11,12,13,200]);assert.equal(refs('1–60').length,60);
});
test('Stage 38 rejects malformed or excessive lists instead of starting a partial run',()=>{
 for(const bad of ['',null,'1,','1.0','-3','1-61','201','5–4','0','1-2-3','1e2','1,'.repeat(61)+'2'])assert.throws(()=>refs(bad));
});
test('Stage 38 cannot plan on sealed, missing or invalid selections',()=>{
 for(const b of [row(2026),{...p,paper:false},null])assert.equal(run([],'fresh','1',3,b),null);
 assert.equal(run([],'bad'),null);assert.equal(run([],'fresh','1',4),null);
});
test('Stage 38 cap is a ceiling, not a fabricated question count',()=>{
 for(const c of [3,5,10])assert.equal(run([],'fresh','1-20',c).numbers.length,c);
 assert.deepEqual(nums(run([],'fresh','22,45',5)),[22,45]);
});
test('Stage 38 new questions exclude scans and mapped English MCQs for Paper I',()=>{
 const sessions=[session('a',2,[item(2)]),session('b',1,[item(1)],{...p,id:'mapped-en'}),session('c',2,[item(3)],other)];
 assert.deepEqual(nums(run(sessions)),[3,4,5,6,7]);assert.deepEqual(nums(run(sessions,'fresh','1-4',5,other)),[1,2,4]);
});
test('Stage 38 no cross-subject, year or unknown transfer into freshness',()=>{
 const sessions=[session('a',2,[item(2)],row(2025)),session('b',1,[item(1)],{...p,id:'other'}),session('c',2,[item(3)],row(2024,false,'physics'))];
 assert.deepEqual(nums(run(sessions)),[1,2,3,4,5]);
});
test('Stage 38 blank or unmarked seen references are still attempts',()=>{
 const s=session('a',1,[item(1,{state:'blank',mark:'unmarked'}),item(2,{mark:'unmarked'})]);
 assert.equal(run([s],'fresh','1,2'),null);assert.equal(work(p,[s],queue([s],stamp),known,stamp).unmarked.length,1);
});
test('Stage 38 future and unreadable timestamps do not suppress new work or create repairs',()=>{
 const a=[session('a',-1,[miss(1)]),{...session('b',3,[miss(2)]),at:'invalid'}];
 assert.deepEqual(nums(run(a)),[1,2,3,4,5]);assert.equal(run(a,'repair'),null);
});
test('Stage 38 a guessed correct choice, blank and miss are repair candidates',()=>{
 const s=session('a',1,[item(2,{state:'guessed'}),item(3,{state:'blank',mark:'unmarked'}),miss(4),miss(5,true)]);
 assert.deepEqual(nums(run([s],'repair','')), [2,3,4]);
});
test('Stage 38 repair uses latest state irrespective of import order',()=>{
 const a=session('a',10,[miss(1),miss(2)]),b=session('b',1,[item(1),miss(2,true)]);
 assert.equal(run([b,a],'repair'),null);assert.equal(run([a,b],'repair'),null);
});
test('Stage 38 shows due and overdue only from 24 hours and preserves 72h boundary',()=>{
 const at=h=>run([session('a',h,[miss(3,true)])],'due','');
 assert.equal(at(23.99),null);assert.equal(at(24).label,'Due now');assert.equal(at(72).label,'Due now');assert.equal(at(73).label,'Overdue');
});
test('Stage 38 deadline order, timestamps and caps are preserved without mixing repair windows',()=>{
 const a=session('a',40,[miss(6,true)]),b=session('b',50,[4,2,3,1].map(i=>miss(i,true)));
 const r=run([a,b],'due','',3);assert.deepEqual(nums(r),[1,2,3]);assert.equal(r.at,stamp-50*hrs);assert.equal(r.expires,stamp+22*hrs);
});
test('Stage 38 an early correct answer does not clear due work, qualified later success does',()=>{
 const a=session('a',50,[miss(1,true)]);assert.deepEqual(nums(run([a,session('b',30,[item(1)])],'due')),[1]);
 assert.equal(run([a,session('b',20,[item(1)])],'due'),null);
});
test('Stage 38 help restarts the repair clock and never backdates the selected retest',()=>{
 const a=session('a',66,[miss(2,true)]),b=session('b',25,[item(2)]),history=[a,b];
 const q=queue(history,stamp,new Map([['b',{items:[{number:2,aid:'help'}]}]]));
 assert.equal(plan(p,history,known,q,stamp,'due','',5).at,stamp-25*hrs);
});
test('Stage 38 does not fold other papers or unrepaired misses into a due session',()=>{
 assert.equal(run([session('a',30,[miss(1,true)],other),session('b',53,[miss(2)])],'due'),null);
});
test('Stage 38 planner does not mutate inputs or introduce storage, cross-site or answer access',()=>{
 const a=[session('a',50,[miss(1,true),miss(4)])],before=JSON.stringify(a);for(const k of ['fresh','due','repair'])run(a,k);
 assert.equal(JSON.stringify(a),before);assert.doesNotMatch(core+ui,/\b(?:fetch|localStorage|sessionStorage|XMLHttpRequest|indexedDB|innerHTML|window\.open|document\.cookie)\b/);
 assert.match(ui,/entries===shelf34&&wrap.isConnected/);assert.match(ui,/prior\.token!==snapshot\.token/);
});
test('Stage 38 is local only, hides printed private work and retains the HTML mirror',()=>{
 assert.equal(file('index.html'),file('index.html.txt'));assert.match(file('styles.css'),/@media print\{\.desk38,#shelf34\{display:none!important/);
 assert.match(app,/ticket!==request38/);assert.match(app,/typeof window\.paperShelf34!=='function'/);
});
test('Stage 38 flags low or unknown correct answers separately without scheduling misses',()=>{
 const s=session('a',15,[item(1,{confidence:'low'}),item(3,{confidence:'unknown'}),item(2),miss(4)]);
 assert.deepEqual(nums(run([s],'recheck','')),[1,3]);assert.deepEqual(nums(run([s],'repair')),[4]);assert.equal(run([s],'due'),null);
 assert.deepEqual(nums(run([s,session('b',10,[item(1)])],'recheck')),[3]);
});
test('Stage 38 an unmarked retry holds open repairs and due questions without obstructing marked peers',()=>{
 const a=session('a',45,[miss(1),miss(2,true),miss(3,true),miss(4)]),b=session('b',2,[item(1,{mark:'unmarked'}),item(2,{mark:'unmarked'})]);
 const h=[a,b],w=work(p,h,queue(h,stamp),known,stamp);assert.deepEqual(Array.from(w.held).sort(),[1,2]);
 assert.deepEqual(nums(run(h,'repair')),[4]);assert.deepEqual(nums(run(h,'due')),[3]);assert.deepEqual(nums(run(h,'fresh','1–5')),[5]);
});
test('Stage 38 shows an outstanding repair record after a correct retry without treating it as a fresh miss or a closed repair',()=>{
 const sessions=[session('a',45,[miss(3)]),session('b',3,[item(3)])],q=queue(sessions,stamp);
 const w=work(p,sessions,q,known,stamp);assert.deepEqual(Array.from(w.corrected),[3]);
 assert.equal(run(sessions,'repair'),null);assert.equal(run(sessions,'due'),null);assert.equal(run(sessions,'fresh','3'),null);
 assert.equal(q.rows[0].label,'Repair first');
});

const guide38=block('// Stage 38 Physics guide model','// End Stage 38 Physics guide model');
const guideCtx={};vm.runInNewContext(guide38,guideCtx);
const {physicsInfo38:info,physicsHits38:hits}=guideCtx;
test('Physics 38 uses 25 labelled sittings and exactly 100 unique Part A positions',()=>{
 const set=new Set();for(const q of [1,2,3,4]){const a=hits(q);assert.equal(a.length,25);
 for(const [i,r] of a.entries()){assert.equal(r.year,2025-i);assert.equal(r.number,q);assert.equal(r.id,'scan34-physics-'+r.year+'-II');assert.ok(r.task.length>5);set.add(r.id+'/'+r.number);}}
 assert.equal(set.size,100);
});
test('Physics 38 all 32 guide frequency cells are recomputed from year labels',()=>{
 const expected=[[[8,8,6,3],[3,2,1,1]],[[11,5,4,3,2],[4,1,1,1,0]],[[7,7,6,5],[3,2,1,1]],[[8,5,12],[3,3,1]]];
 expected.forEach((x,i)=>x.forEach((counts,w)=>assert.deepEqual(counts.map((_,g)=>hits(i+1,g,w?2019:2001).length),counts)));
});
test('Physics 38 selects the guide pair without merging unlike circuit methods',()=>{
 const r=hits(4,0,2019),b=hits(4,1,2019);
 assert.deepEqual(Array.from(r,x=>x.year),[2025,2022,2019]);assert.deepEqual(Array.from(b,x=>x.year),[2024,2023,2021]);
 assert.match(r[1].task,/potentiometer|emf|e.m.f/i);assert.match(b[0].task,/bridge/i);
});
test('Physics 38 keeps the mixed Q1 under forces and 2015 under the historical denominator',()=>{
 assert.ok(hits(1,3).some(x=>x.year===2022));assert.ok(hits(4).some(x=>x.year===2015));
 const r=hits(1).find(x=>x.year===2015);assert.equal(info(r,[row(2015,true,'physics')],[],stamp).paper,undefined);
});
test('Physics 38 unknown group, wrong year and non-Part-A input do not open an entry',()=>{
 for(const args of [[1,5],[0],[5],[2,-2],['3'],[1,-1,2026]])assert.equal(hits(...args).length,0);
 const r=hits(2)[1];for(const b of [row(2024),row(2024,false,'physics'),row(2023,true,'physics'),row(2024,true,'physics',{paper:false})])assert.equal(info(r,[b],[],stamp).paper,undefined);
});
test('Physics 38 scan-specific history cannot borrow marks or unseen status from a different sitting',()=>{
 const r=hits(2)[1],paper=row(2024,true,'physics'),earlier=session('earlier-1',20,[miss(2)],paper);
 const wrong=session('wrong-123',2,[item(2)],row(2024,false,'physics'));
 const next=session('newer-01',1,[item(2,{state:'guessed'})],paper);
 const s=info(r,[paper],[next,wrong,earlier,session('future-1',-1,[miss(2)],paper)],stamp);
 assert.equal(s.paper,paper);assert.equal(s.seen,2);assert.equal(s.last,'correct');assert.ok(s.guessed);
 assert.equal(info(r,[paper],[wrong],stamp).last,'');assert.equal(info(hits(1)[1],[paper],[next],stamp).seen,0);
});
test('Physics 38 uses a local guide with no personal URLs, messages, external requests or automatic writes',()=>{
 const view=block('// Stage 38 Physics guide model','// Stage 38 local desk model');
 assert.doesNotMatch(view,/https?:|@gmail|file:\/\/|localStorage|sessionStorage|innerHTML|XMLHttpRequest|indexedDB|\bfetch\s*\(|document\.cookie|[0-9a-f]{16}/i);
 assert.match(view,/attachDrill38/);assert.match(file('index.html'),/id="physics38"[^>]+hidden/);assert.match(file('styles.css'),/@media print\{#physics38/);
});
test('Physics 38 inverse axes, latent heat, resonance and loaded cell practice keys are internally consistent',()=>{
 const heat=(.085*4200+40)*20;assert.equal(heat,7940);assert.equal((heat-.020*4200*15)/.020,334000);
 assert.equal(6/(2.5*3)*1000,800);assert.equal(6/3*2,4);assert.equal(1/(.25*4),1);
 const wavelength=2*(.5-.16);assert.equal(Math.round(wavelength*500),340);assert.equal(Math.round((wavelength/4-.16)*1000),10);
 assert.equal(Math.round(6*(.8/.6-1)),2);assert.equal(12*60/40,18);assert.equal(4500/(.2*(90-40)),450);assert.equal(4*85,340);
});
