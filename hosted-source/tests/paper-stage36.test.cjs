const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../public/paper-analysis/app.js'),'utf8');
function section(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,start);
 return app.slice(a,b);
}
const ctx=vm.createContext({});
vm.runInContext(section('// Stage 36 · pure review logic','// End Stage 36 pure review logic')+'\n'+
 section('function retestQueue34(','function retestCalendar34(')+'\n'+
 section('// Modern Sri Lankan examination sessions.','function showCalendar35('),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const epoch=Date.parse('2026-12-01T07:00:00+05:30'),h=3600000,m=60000;
const item=(extra={})=>({number:42,unit:'X',state:'answered',mark:'missed',confidence:'high',family:'M',repaired:true,...extra});
const source=(at=0,extra={},changes={})=>({id:'session-'+at,subject:'biology',year:2025,paper:'bio-2025-I',at:new Date(epoch+at*h).toISOString(),items:[item(extra)],...changes});
const row=(extra={})=>({...ctx.point36(),phrase:'A specific phrase',written:'A phrase',weight:'1',cause:'qualifier',result:'lost',...extra});
const note=(rows=[row()],extra={})=>({number:42,source:'Synthetic reference',checked:true,rows,...extra});
const file=(s=source())=>({schema:'private-points-1',snapshot:JSON.stringify(s),questions:[note()]});
test('Stage 36 marks use positive hundredths without inferred or rounded inputs',()=>{
 for(const [v,n] of [['1',100],['0.01',1],['2.5',250],['100.00',10000]])assert.equal(ctx.weight36(v),n);
 for(const v of [null,1,NaN,'0','-1','+2','01','1e1','1.234','100.01','1 ',' ','0x2','Infinity'])assert.equal(ctx.weight36(v),null);
});
test('Stage 36 reviewer separates unknown, missed and self-awarded partial marks',()=>{
 const r=ctx.review36(note([ctx.point36(),row({result:'met',weight:'0.25'}),row({written:'',weight:'1.5'}),row({result:'met',written:' '}),row({phrase:' '})]));
 assert.deepEqual([r.entered,r.marked,r.earned,r.lost,r.open,r.first.index],[4,2,25,150,2,2]);
 assert.equal(ctx.review36(note([row()],{checked:false})).marked,0);
 assert.equal(ctx.review36(note([row()],{source:'  '})).marked,0);
});
test('Stage 36 blank notes and an unanswered question cannot become earned marks',()=>{
 const r=ctx.review36(note([ctx.point36()]));assert.equal(r.entered+r.open+r.marked,0);
 assert.equal(ctx.review36(note([row({weight:'',result:'met'})])).open,1);
 assert.equal(ctx.review36(note([row({result:'open'})])).lost,0);
});
test('Stage 36 successful and incomplete rewrites preserve original loss',()=>{
 const r=ctx.review36(note([row({retry:'met',rewrite:'new'}),row({retry:'lost',rewrite:'unsure'}),row({retry:'open',rewrite:'draft'})]));
 assert.deepEqual([r.marked,r.lost,r.checked,r.passed,r.earned],[3,300,2,1,0]);
});
test('Stage 36 terminology comparison is case and Unicode tolerant, never a verdict',()=>{
 assert.deepEqual(plain(ctx.compareWords36('ION, ion and co-factor → H₂O','ion AND H2O')),['co-factor']);
 assert.deepEqual(plain(ctx.compareWords36('A leads to B','B leads to A')),[]);
 assert.deepEqual(plain(ctx.compareWords36('cell cells CELL','cells')),['cell']);
});
test('Stage 36 matching sidecar binds exact saved session and preserves text as text',()=>{
 const s=source(),f=file(s);f.questions[0].rows[0].phrase='<img src=x onerror=alert(1)>';
 assert.equal(ctx.validateNotes36(f,s),f.questions);
 for(const drift of [{id:'another-id'},{year:2024},{subject:'chemistry'},{at:source(1).at},{items:[item({mark:'correct'})]}]){
  assert.throws(()=>ctx.validateNotes36(f,{...s,...drift}));
 }
});
test('Stage 36 rejects future sidecar formats, nested unknown fields and duplicate questions',()=>{
 for(const change of [f=>f.extra=true,f=>f.schema='private-points-2',f=>f.questions[0].key='x',f=>f.questions[0].rows[0].answer='z',
 f=>f.questions.push(f.questions[0]),f=>f.questions=[],f=>f.questions[0].number=7,f=>f.questions[0].checked='yes',f=>f.questions[0].source=' ']){
  const s=source(0,{}, {items:[item(),item({number:43})]}),f=file(s);change(f);assert.throws(()=>ctx.validateNotes36(f,s));
 }
});
test('Stage 36 rejects oversized and contradictory private reviews',()=>{
 for(const bad of [{phrase:'a'.repeat(301)},{weight:'1234567'},{written:'x\u0000'},{cause:'?'},{result:'no'},{retry:'met'},{retry:'lost',rewrite:'X',result:'met'}]){
  const f=file();f.questions[0]=note([row(bad)]);assert.throws(()=>ctx.validateNotes36(f,source()));
 }
 const f=file();f.questions[0].rows=Array.from({length:21},()=>row());assert.throws(()=>ctx.validateNotes36(f,source()));
});
test('Stage 36 unit cells separate guesses, unmarked answers and blanks from accuracy',()=>{
 const s=source(0,{}, {items:[item(),item({number:3,mark:'correct'}),item({number:4,state:'guessed',mark:'correct'}),item({number:5,state:'blank',mark:'unmarked'}),item({number:6,mark:'unmarked'})]});
 const grid=ctx.historyGrid36([s],'biology');
 const c=grid.rows[0].cells.get(s.id);assert.deepEqual([c.marked,c.right,c.guessed,c.blank,c.open],[2,1,1,1,1]);
 assert.deepEqual(plain(grid.bands.get('high')),{attempted:2,right:1,guesses:1,lucky:1});
});
test('Stage 36 no guessed, held or sealed unit is backfilled',()=>{
 const grid=ctx.historyGrid36([source(0),source(6,{unit:null}),source(7,{}, {year:2026}),source(8,{}, {subject:'physics'})],'biology',epoch+6*h);
 assert.equal(grid.rows.length,1);assert.equal(grid.rows[0].unit,null);assert.equal(grid.cols.length,1);
});
test('Stage 36 repeated cause requires distinct confirmed reviews, never inflated by repeats on one question',()=>{
 const sessions=[source(),source(24),source(48),source(72,{}, {subject:'chemistry'})];
 const reviews=new Map(sessions.map((s,i)=>[s.id,[note([row({weight:'0.5'}),row({retry:'met',rewrite:'new'}),row({result:'met'} )],{checked:i!==2})]]));
 const result=ctx.patterns36(sessions,reviews,'biology');
 assert.deepEqual([result.sources,result.questions,result.rows.length],[3,2,1]);
 const r=result.rows[0];assert.deepEqual([r.loss,r.points,r.sessions.size,r.refs.size,r.passed],[300,4,2,2,2]);
 assert.equal(ctx.patterns36(sessions,reviews,'biology',epoch+24*h).rows[0].sessions.size,1);
});
test('Stage 36 repair credit requires the original question in the 24–72 hour window',()=>{
 for(const [offset,field] of [[24*h-1,'open'],[24*h,'held'],[72*h,'held'],[72*h+1,'late']]){
  const s=source(10,{mark:'correct',repaired:false},{at:new Date(epoch+offset).toISOString()});
  const a=ctx.delayed36([s,source()],'biology',0);assert.equal(a[field],1);assert.equal(a.repairs,1);
 }
});
test('Stage 36 delayed guesses and uncertainty do not count as held',()=>{
 for(const [i,field] of [[{state:'guessed'},'uncertain'],[{confidence:'unknown'},'uncertain'],[{confidence:'low'},'uncertain'],[{mark:'missed'},'missed'],[{mark:'unmarked'},'open'],[{number:3},'open'],[{confidence:'medium'},'held']]){
  const a=ctx.delayed36([source(),source(36,{mark:'correct',repaired:false,...i})],'biology',0);assert.equal(a[field],1);
 }
});
test('Stage 36 fresh transfer cannot close a same-paper check or overwrite its outcome',()=>{
 const ss=[source(),source(25,{mark:'correct',repaired:false},{year:2024,paper:'bio-2024-I'}),source(36,{mark:'missed',repaired:false}),source(48,{mark:'correct',repaired:false})];
 const r=ctx.delayed36(ss,'biology',0);assert.equal(r.missed,1);assert.equal(r.held,0);
 assert.equal(ctx.delayed36(ss,'biology',epoch+1).repairs,0);
});
test('Stage 36 next task promotes deadlines and separates recurring units and error families',()=>{
 const ss=[source(0,{number:1}),source(60,{number:2}),source(90,{unit:null}),source(98,{number:5,repaired:false})];
 const picks=ctx.next36(ss,ctx.retestQueue34(ss,epoch+100*h),'biology');
 assert.deepEqual(plain(picks.map(p=>p.label)),['Due now','Overdue','Repair first','Upcoming']);
 assert.equal(picks[0].repeat,3);assert.equal(picks.at(-1).repeat,0);
});
test('Stage 36 confidence is a tiebreaker, repeat count uses sessions rather than questions',()=>{
 const a=source(0,{}, {items:[item({number:1,confidence:'medium'}),item({number:8})]});
 const p=ctx.next36([a],ctx.retestQueue34([a],epoch+24*h),'biology');
 assert.deepEqual([p[0].item.number,p[0].high,p[0].repeat],[8,true,1]);
});
test('Stage 36 transfer excludes recorded manual numbers, earlier offers, another subject, same year and sealed years',()=>{
 const s=source(),papers=new Map([2023,2024,2025,2026].map(y=>[String(y),{subject:'biology',examYear:y,id:String(y),medium:'English'}]));
 papers.set('2023',{...papers.get('2023'),subject:'physics'});
 const options=[...[2023,2024,2025,2026].map(y=>({paperId:String(y),number:2,comparable:true})),...[1,3,4,5,6,7].map(n=>({paperId:'2024',number:n,comparable:n!==6}))];
 const previous=source(1,{number:1},{paper:'scan34-biology-2024-I',year:2024});
 const other=source(2,{number:3},{paper:'scan34-biology-2024-II',year:2024});
 const list=ctx.unseen36(s,42,[s,previous,other],options,k=>papers.get(k),(p,n)=>n===5?null:n===7?'Y':'X',new Set(['biology/2024/4','physics/2024/3']));
 assert.deepEqual(plain(list.map(c=>c.number)),[2,3]);
 assert.equal(ctx.unseen36({...s,paper:'biology-II'},42,[],options,k=>papers.get(k),()=>null).length,0);
});
test('Stage 36 set builder never mixes different editions of the same sitting',()=>{
 const candidates=['a','b','a'].map((paperId,i)=>({paperId,number:i+1}));
 const groups=ctx.transferGroups36(candidates,id=>({id,examYear:2024}));assert.equal(groups.length,2);
 assert.deepEqual(plain(groups.map(g=>g.candidates.length)),[2,1]);
});
test('Stage 36 alternative appointment respects snapshot, selected durations and exact boundaries',()=>{
 const busy=[[epoch,epoch+30*m]],row={value:ctx.cal35Local(epoch+30*m),checked:true,minutes:15},other={value:ctx.cal35Local(epoch+45*m),checked:false,minutes:20};
 assert.equal(ctx.slot36(epoch,epoch+65*m,20,busy,[row,other],other,epoch),epoch+45*m);
 assert.equal(ctx.slot36(epoch,epoch+64*m,20,busy,[row],null,epoch),null);
 assert.equal(ctx.slot36(epoch,epoch+50*m,20,busy,[row],row,epoch),epoch+30*m);
 assert.equal(row.checked,true);
});
test('Stage 36 Colombo suggestions respect 07–21, reject invalid durations and avoid night-time spill',()=>{
 for(const d of [1,11,25,NaN])assert.equal(ctx.slot36(epoch,epoch+h,d,[],[],null,epoch),null);
 assert.equal(ctx.slot36(epoch-h,epoch+h,20,null,[],null,epoch-h),epoch);
 assert.equal(ctx.slot36(epoch+14*h-20*m,epoch+15*h,20,null,[],null,epoch+13*h),epoch+14*h-20*m);
 assert.equal(ctx.slot36(epoch+14*h-19*m,epoch+15*h,20,null,[],null,epoch+13*h),null);
});
test('Stage 36 high confidence and full explanations cannot promote a guess, omission or wrong answer',()=>{
 const r={why:'First principle',change:'Different sign',checked:true};
 for(const i of [null,item(),item({mark:'correct',state:'guessed'}),item({mark:'correct',state:'blank'}),item({mark:'unmarked'}),item({mark:'correct',confidence:'low'}),item({mark:'correct',confidence:'unknown'})]){
  const d=ctx.transferResult36(i,r);assert.equal(d.eligible,false);
  assert.doesNotMatch(d.label,/Self-checked/);
 }
});
test('Stage 36 different-year transfer requires distinct pre-marking explanations and a separate learner check',()=>{
 const e=item({mark:'correct'}),r={why:'Shared principle',change:'New condition',checked:false};
 for(const bad of [null,{why:' ',change:'x'},{why:'x',change:' '},{why:'Same  TERM',change:'same term'}])assert.equal(ctx.transferResult36(e,bad).eligible,false);
 assert.equal(ctx.transferResult36(e,r).eligible,true);assert.doesNotMatch(ctx.transferResult36(e,r).label,/Self-checked/);
 assert.match(ctx.transferResult36(e,{...r,checked:true}).label,/Self-checked/);
});
test('Stage 36 missing confidence cannot silently clear a live repair window',()=>{
 const a=source(),b=source(36,{mark:'correct',repaired:false,confidence:'unknown'});
 const q=ctx.retestQueue34([a,b],epoch+40*h);assert.equal(q.rows[0].label,'Due now');
 assert.equal(ctx.delayed36([a,b],'biology',0).uncertain,1);
});
