const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm');
const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/paper-analysis/app.js'),'utf8');
const block=(a,b)=>{const lo=app.indexOf(a),hi=app.indexOf(b,lo+1);assert.ok(lo>=0&&hi>lo);return app.slice(lo,hi);};
const ctx={};
vm.runInNewContext(block('function cal35Local','function cal35Stamp')+block('// Stage 39 Physics review helpers','// End Stage 39 Physics review helpers'),ctx);
const {readMini39:parse,timing39:timing,compare39:compare}=ctx;
const finish=Date.parse('2026-12-14T05:25:38.492Z'),hour=3600000,now=finish+36*hour;
const sample=[
 'Physics practical mini-paper','Independent on-paper practice · self-assessed','Started: 2026-12-14T10:35','Finished: 2026-12-14T10:55','Timezone: Asia/Colombo',
 'Mini-paper record v1','Start UTC: 2026-12-14T05:05:30.201Z','Finish UTC: 2026-12-14T05:25:38.492Z','Repair UTC: unconfirmed',
 'Q1: 0 / 5','Q2: 3 / 5','Q3: 4 / 5 · guessed','Q4: 5 / 5','Total · 12 / 20','First lost step','','    Synthetic only','    Q4: 1 / 5','',
 'Transfer window in Sri Lanka · 2026-12-15T10:55 to 2026-12-17T10:55 from completion. Use a later repair time if appropriate.',''
];
const original=sample.join('\n'),legacy=sample.filter((_,i)=>i<5||i>8).join('\n');
const record=parse(original,now),pass={onTime:true,unaided:true,repaired:true,inWindow:true};
const run=(scores=[1,1,1,1],guesses=[],limits=pass,base=record)=>compare(base,scores,guesses,limits);
test('Physics 39 restores exact Colombo timing and keeps zero and guessed marks without notes',()=>{
 const r=parse('\uFEFF'+original.replaceAll('\n','\r\n'),now);
 assert.deepEqual([...r.scores],[0,3,4,5]);assert.deepEqual([...r.guesses],[false,false,true,false]);
 assert.equal(r.end,finish);assert.equal(r.anchor,finish);assert.equal(r.repair,null);assert.ok(r.exact);
 assert.ok(!JSON.stringify(r).includes('Synthetic'));
});
test('Physics 39 retains older minute precision and never pretends the boundary is exact',()=>{
 const r=parse(legacy,now);assert.equal(r.exact,false);assert.equal(r.end,finish-38492);
 for(const ms of [24*hour,24*hour+59998,72*hour+1,72*hour+59999])assert.match(timing(r.end+ms,r.end,true),/unverified/);
 for(const ms of [24*hour+59999,36*hour,72*hour])assert.match(timing(r.end+ms,r.end,true),/within/);
 assert.match(timing(r.end+72*hour+60000,r.end,true),/after/);
});
test('Physics 39 checks both exact boundaries of the retest window',()=>{
 for(const [ms,pattern] of [[24*hour-1,/before/],[24*hour,/within/],[72*hour,/within/],[72*hour+1,/after/]])assert.match(timing(finish+ms,finish,false),pattern);
 for(const ref of [now+1,null,NaN])assert.match(timing(now,ref,false),/unverified/);
});
test('Physics 39 preserves a partial report with no invented mark or total',()=>{
 const p=parse(original.replace('3 / 5','Unmarked').replace('Total · 12 / 20','Total pending · 3 of 4 scores entered'),now);
 assert.equal(p.scores[1],null);assert.match(run(undefined,[],pass,p)[1].action,/unknown/);
});
test('Physics 39 a separate confirmed repair moves the full window and invalid anchors are rejected',()=>{
 const s=original.replace('unconfirmed','2026-12-14T08:25:38.492Z').replaceAll('T10:55 ','T13:55 ').replace('from completion. Use a later repair time if appropriate.','from confirmed repair.');
 assert.equal(parse(s,now).anchor,finish+3*hour);
 assert.throws(()=>parse(s.replace('08:25:38','04:25:38'),now));
 assert.throws(()=>parse(s.replace('08:25:38','08:25:60'),now));
 assert.throws(()=>parse(s,finish+hour));
});
test('Physics 39 rejects unrelated, unsupported, oversized and truncated reviews',()=>{
 for(const x of ['','{}','x'.repeat(17000),original.slice(0,-5),original.replace('record v1','record v2'),original.replace('Physics practical mini-paper','Closed-book transfer'),original.replace('    Q4:','Q4:'),original+'\nextra',legacy+'\nextra'])assert.throws(()=>parse(x,now));
});
test('Physics 39 detects reordered, duplicate, impossible and conflicting scores and dates',()=>{
 for(const [a,b] of [['0 / 5','6 / 5'],['3 / 5','3.5 / 5'],['3 / 5','3 / 1'],['Q3:','Q2:'],['12 / 20','13 / 20'],['2026-12-14T10:55','2026-02-30T10:55'],['2026-12-15T10:55','2026-12-15T10:56'],['10:35','10:58'],['05:25:38','05:26:38'],['Asia/Colombo','UTC'],['guessed','sure']])assert.throws(()=>parse(original.replace(a,b),now),a);
 assert.throws(()=>parse(original,finish-1));
});
test('Physics 39 comparison keeps two distinct scales and flags guesses on either attempt',()=>{
 const out=run([1,0,1,null],[false,false,true,false]);assert.match(out[0].pair,/0 \/ 5.*1 \/ 1/);assert.match(out[0].action,/Passed/);
 assert.match(out[1].action,/Repair/);assert.match(out[2].pair,/guessed.*guessed/);assert.match(out[2].action,/without guessing/);
 assert.match(out[3].action,/Mark the transfer/);assert.match(run()[3].action,/Both correct/);
});
test('Physics 39 a correct answer alone cannot prove delayed independent repair',()=>{
 for(const k of Object.keys(pass))assert.doesNotMatch(run(undefined,[],{...pass,[k]:false})[0].action,/Passed/);
 assert.doesNotMatch(run(undefined,[true])[0].action,/Passed/);
 assert.match(run()[2].action,/Passed/);
});
test('Physics 39 notes, scores and transfer links use a local user-initiated flow',()=>{
 const ui=block('// Stage 39 Physics review helpers','// Stage 38 local desk model');
 assert.doesNotMatch(ui,/localStorage|sessionStorage|indexedDB|innerHTML|\bfetch\s*\(|XMLHttpRequest|document\.cookie|sendBeacon|eval\s*\(/);
 assert.match(ui,/selected\.size>16384/);assert.match(ui,/ticket===request&&alive\(\)&&stamp===null/);
 assert.match(ui,/file\.value=''/);assert.match(ui,/!privateBlocked\(\)/);
});
