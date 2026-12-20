(function(root){'use strict';
const SCHEMA='al-paper-observatory-v1',SUBJECTS={physics:{start:1980,name:'Physics'},chemistry:{start:1980,name:'Chemistry'},biology:{start:2019,name:'Biology'}},REVIEWS=['reviewed','provisional','inherited'],MEDIA=['English','Tamil','Sinhala','Unspecified'];
const MAX_BYTES=8*1024*1024,MAX_UNITS=60;
function utf8Bytes(s){let bytes=0;for(let i=0;i<s.length;i++){const cp=s.codePointAt(i);bytes+=cp<128?1:cp<2048?2:cp<65536?3:4;if(cp>65535)i++;}return bytes;}
function plain(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function keys(v,allowed,label){if(!plain(v))throw Error(label+' must be an object.');for(const k of Object.keys(v))if(!allowed.includes(k))throw Error(label+' has unsupported field '+k+'. Original import has not been changed.');}
function text(v,label,max=300){if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v))throw Error(label+' needs plain text, at most '+max+' characters.');return v;}
function integer(v,min,max,label){if(!Number.isInteger(v)||v<min||v>max)throw Error(label+' is outside its supported range.');return v;}
function validate(input,year=new Date().getFullYear()){
 keys(input,['schema','title','notes','papers'],'Dataset');if(input.schema!==SCHEMA)throw Error('Unsupported dataset schema. Keep your original file for review.');text(input.title,'Dataset title',180);if(typeof input.notes!=='string'||input.notes.length>6000)throw Error('Dataset notes are required (up to 6000 characters).');if(!Array.isArray(input.papers)||input.papers.length>500)throw Error('At most 500 paper sittings can be opened.');
 const ids=new Set(),identities=new Set(),subjectUnits=new Map();let totalRows=0;
 for(const p of input.papers){keys(p,['id','subject','examYear','sitting','medium','syllabus','expectedQuestions','source','questions','unitCounts','unitRegister'],'Paper');text(p.id,'Paper ID',160);if(ids.has(p.id))throw Error('Duplicate paper ID: '+p.id);ids.add(p.id);if(!Object.hasOwn(SUBJECTS,p.subject))throw Error('Unsupported subject.');integer(p.examYear,SUBJECTS[p.subject].start,year,'Examination year');text(p.sitting,'Exact sitting label',100);text(p.syllabus,'Syllabus/variant label',100);if(!MEDIA.includes(p.medium))throw Error('Unsupported medium.');if(p.expectedQuestions!==null)integer(p.expectedQuestions,1,200,'Expected MCQ count');
  if(p.unitRegister!==undefined){if(!Array.isArray(p.unitRegister)||p.unitRegister.length>MAX_UNITS||new Set(p.unitRegister).size!==p.unitRegister.length)throw Error('Unit register needs at most60unique primary-unit labels.');for(const unit of p.unitRegister)text(unit,'Registered unit',150);}
  const identity=JSON.stringify([p.subject,p.examYear,p.sitting,p.medium,p.syllabus]);if(identities.has(identity))throw Error('Duplicate sitting/variant/medium. Reconcile copies before import.');identities.add(identity);
  keys(p.source,['label','locator','sha256','review','basis'],'Source');text(p.source.label,'Source label',250);text(p.source.locator,'Exact source locator',1600);if(p.source.sha256!==''&&!/^[a-f0-9]{64}$/.test(p.source.sha256))throw Error('Source hash must be SHA-256 or blank when unavailable.');if(!REVIEWS.includes(p.source.review)||!['question-records','aggregate'].includes(p.source.basis))throw Error('Unsupported source review or count basis.');if(!Array.isArray(p.questions)||p.questions.length>200)throw Error('Question records must be an array with at most 200 rows.');keys(p.unitCounts,Object.keys(p.unitCounts??{}),'Unit counts');const unitCounts=Object.entries(p.unitCounts);if(unitCounts.length>60)throw Error('Too many unit labels.');for(const [unit,count]of unitCounts){text(unit,'Unit label',150);integer(count,0,200,'Unit count');}
  if(p.source.basis==='question-records'&&unitCounts.length)throw Error('Question records cannot also supply aggregate counts (double-count risk).');if(p.source.basis==='aggregate'&&p.questions.length)throw Error('Aggregate summaries cannot invent question rows.');if(p.source.review==='reviewed'&&p.source.basis==='aggregate')throw Error('Aggregate-only mappings cannot be called question-reviewed.');
  const numbers=new Set();for(const q of p.questions){keys(q,['number','unit','topic','review','locator','rationale'],'Question');integer(q.number,1,p.expectedQuestions??200,'Question number');if(numbers.has(q.number))throw Error('Duplicate question number in '+p.id);numbers.add(q.number);text(q.unit,'Primary unit',150);text(q.topic,'Topic',300);text(q.locator,'Question/page locator',300);text(q.rationale,'Classification evidence/rationale',1200);if(!REVIEWS.includes(q.review))throw Error('Unsupported question review status.');if(p.source.review==='reviewed'&&q.review!=='reviewed')throw Error('A question-reviewed paper still contains unreviewed questions.');}
  const labels=[...(p.unitRegister||[]),...unitCounts.map(([unit])=>unit),...p.questions.map(q=>q.unit)],registered=new Set(p.unitRegister||[]);if(p.unitRegister&&labels.some(unit=>!registered.has(unit)))throw Error('A primary-unit label is absent from this paper’s declared register.');const seen=subjectUnits.get(p.subject)||new Set();for(const label of labels)seen.add(label);subjectUnits.set(p.subject,seen);if(seen.size>MAX_UNITS)throw Error('At most60distinct primary-unit labels per subject can be analysed. Split incompatible taxonomies before review.');
  const observed=p.questions.length||unitCounts.reduce((n,[,v])=>n+v,0);if(p.expectedQuestions!==null&&observed>p.expectedQuestions)throw Error('Classified count exceeds the declared paper size.');totalRows+=p.questions.length;if(totalRows>40000)throw Error('Dataset exceeds the supported row limit.');
 }
 if(utf8Bytes(JSON.stringify(input))>MAX_BYTES)throw Error('Canonical dataset exceeds8 MB. Keep the original and split the inventory before review.');
 return input;
}
function readInventoryJSON(raw){if(typeof raw!=='string'||raw.length>MAX_BYTES||utf8Bytes(raw)>MAX_BYTES)throw Error('Open a JSON file no larger than 8 MB.');let value;try{value=JSON.parse(raw);}catch{throw Error('Unreadable JSON. Your original bytes have not been saved over.');}return value;}
function parse(raw,year){return validate(readInventoryJSON(raw),year);}
function selected(data,options={}){return data.papers.filter(p=>(!options.subject||p.subject===options.subject)&&(!options.medium||p.medium===options.medium)&&(!options.syllabus||options.syllabus==='all'||p.syllabus===options.syllabus)&&(!options.from||p.examYear>=options.from)&&(!options.to||p.examYear<=options.to)&&(!options.reviewedOnly||p.source.review==='reviewed'));}
function counts(p){if(p.source.basis==='aggregate')return new Map(Object.entries(p.unitCounts));const m=new Map();for(const q of p.questions)m.set(q.unit,(m.get(q.unit)||0)+1);return m;}
function observed(p){return [...counts(p).values()].reduce((a,b)=>a+b,0);}
function heldUnit(unit){return /^(?:unclassified|unknown|unresolved|boundary[\s_-]+review)\b/i.test(unit.trim());}
function classified(tally){return ![...tally].some(([unit,n])=>n>0&&heldUnit(unit));}
// Gaps describe absent numbered references, independent of aggregate unit counts.
function questionPositions(paper){
 const ordered=[...paper.questions].sort((left,right)=>left.number-right.number);
 const missing=[];
 let next=1;
 for(const question of ordered){
  if(question.number>next)missing.push([next,question.number-1]);
  next=question.number+1;
 }
 if(paper.expectedQuestions!==null&&next<=paper.expectedQuestions)missing.push([next,paper.expectedQuestions]);
 return {ordered,missing,openEnded:paper.expectedQuestions===null};
}
// Position counts describe numbered evidence only. A missing row is not a zero for any unit.
function questionPositionMap(paper,unit=null){
 const {basis}=paper.source;
 const expected=paper.expectedQuestions;
 if(basis==='aggregate'){
  return {basis,expected,recorded:0,assigned:null,held:null,missing:null,matching:null,positions:[]};
 }
 const {ordered,missing: gaps}=questionPositions(paper);
 const recorded=ordered.length;
 const positions=[];
 let held=0;
 let matching=unit&&!heldUnit(unit)?0:null;
 for(const question of ordered){
  let state='other';
  if(heldUnit(question.unit)){
   state='held';
   held++;
  }else if(question.unit===unit){
   state='match';
   matching++;
  }
  positions.push({
   number:question.number,state,unit:question.unit,locator:question.locator,
   effectiveReview:questionReview(paper,question)
  });
 }
 if(expected!==null&&gaps.length){
  for(const [start,end] of gaps){
   for(let number=start;number<=end;number++){
    positions.push({number,state:'missing',unit:null,locator:null,effectiveReview:null});
   }
  }
  positions.sort((left,right)=>left.number-right.number);
 }
 return {basis,expected,recorded,assigned:recorded-held,held,missing:expected===null?null:expected-recorded,matching,positions};
}
// Use the declared paper length, never the number of observed or selected rows.
function positionBands(paper,unit=null){
 const size=paper.expectedQuestions;
 const bands=[];
 if(paper.source.basis!=='question-records'||size===null||size<3)return {bands};
 const {positions}=questionPositionMap(paper,unit);
 const third=Math.floor(size/3),remainder=size%3;
 let start=1;
 for(const [i,key] of ['early','middle','late'].entries()){
  const end=start+third+(i<remainder?1:0)-1;
  const band={key,start,end,assigned:0,held:0,missing:0,matching:0};
  for(const row of positions.slice(start-1,end)){
   if(row.state==='missing')band.missing++;
   else if(row.state==='held')band.held++;
   else{
    band.assigned++;
    if(unit===null||unit===''||row.state==='match')band.matching++;
   }
  }
  bands.push(band);
  start=end+1;
 }
 return {bands};
}
// The inclusive range uses original question numbers. The offset counts only eligible rows.
function timedSelection(paper,input){
 keys(input,['unit','review','from','to','count','offset'],'Timed practice settings');
 const {unit=null,review='any',from,to,count,offset=0}=input;
 validatePacketSelection(unit,review,count);
 const limit=paper.expectedQuestions??200;
 integer(from,1,limit,'First question number');
 integer(to,from,limit,'Last question number');
 integer(offset,0,200,'Practice offset');
 const {positions}=questionPositionMap(paper,unit);
 const eligible=positions.filter(row=>
  row.number>=from&&row.number<=to&&
  (row.state==='match'||(unit===null&&row.state==='other'))&&
  (review==='any'||row.effectiveReview===review)
 ).map(row=>row.number);
 return {eligible,numbers:eligible.slice(offset,offset+count)};
}
function complete(p){const tally=counts(p);return p.expectedQuestions!==null&&[...tally.values()].reduce((a,b)=>a+b,0)===p.expectedQuestions&&classified(tally);}
function analyse(data,options={}){const subject=options.subject||'physics',papers=selected(data,{...options,subject}),entries=papers.map(p=>{const tally=counts(p),n=[...tally.values()].reduce((a,b)=>a+b,0);return {p,tally,n,full:p.expectedQuestions!==null&&n===p.expectedQuestions&&classified(tally),register:new Set(p.unitRegister||[])};}),units=[...new Set(entries.flatMap(e=>[...e.register,...e.tally.keys()]))].sort(),years=[],byYear=new Map();for(const e of entries){const rows=byYear.get(e.p.examYear)||[];rows.push(e);byYear.set(e.p.examYear,rows);}const start=options.from||SUBJECTS[subject].start,end=options.to||new Date().getFullYear();for(let y=start;y<=end;y++)years.push(y);
 const cells=units.map(unit=>({unit,years:years.map(year=>{const es=byYear.get(year)||[],explicit=es.filter(e=>e.tally.has(unit)||e.full&&e.register.has(unit));if(!es.length||explicit.length!==es.length)return {year,count:null,share:null,papers:es.length,complete:false};const count=es.reduce((n,e)=>n+(e.tally.get(unit)||0),0),denominator=es.every(e=>e.p.expectedQuestions!==null)?es.reduce((n,e)=>n+e.p.expectedQuestions,0):null;return {year,count,share:denominator?100*count/denominator:null,papers:es.length,complete:es.every(e=>e.full),denominator};})}));
 const total=entries.reduce((n,e)=>n+e.n,0),expected=papers.every(p=>p.expectedQuestions!==null)?papers.reduce((n,p)=>n+p.expectedQuestions,0):null;
 const ranking=units.map(unit=>{const hit=entries.filter(e=>(e.tally.get(unit)||0)>0),n=entries.reduce((n,e)=>n+(e.tally.get(unit)||0),0);return {unit,count:n,observedShare:total?100*n/total:null,expectedShare:expected?100*n/expected:null,papersHit:hit.length,papersObserved:papers.length};}).sort((a,b)=>b.count-a.count||a.unit.localeCompare(b.unit));
 return {papers,units,years,cells,total,expected,ranking,coverage:years.map(year=>{const ps=papers.filter(p=>p.examYear===year);return {year,registered:ps.length,complete:ps.filter(complete).length,questionReviewed:ps.filter(p=>p.source.review==='reviewed'&&complete(p)).length};}),reviewedQuestions:papers.filter(p=>p.source.review==='reviewed').reduce((n,p)=>n+p.questions.length,0)};
}
function paperCoverage(paper){
 const tally=counts(paper);
 let held=0,assigned=0;
 for(const [label,count] of tally){
  if(heldUnit(label))held+=count;
  else assigned+=count;
 }
 const missing=paper.expectedQuestions===null?null:paper.expectedQuestions-assigned-held;
 return {paper,tally,held,missing};
}
function unitEvidence(paper,unit,coverage=paperCoverage(paper)){
 const {tally,held,missing}=coverage;
 const inTaxonomy=tally.has(unit)||Boolean(paper.unitRegister?.includes(unit));
 if(!inTaxonomy)return {paper,lower:null,upper:null};
 const lower=tally.get(unit)??0;
 // Each unassigned position could still belong to this unit.
 return {paper,lower,upper:missing===null?null:lower+held+missing};
}
function identifiedFormat(paper){
 return paper.medium!=='Unspecified'&&!/\b(?:unknown|unspecified|unverified|unconfirmed|TBD|N\/A|not (?:rechecked|checked|verified|reverified|known|confirmed|specified|supplied|recorded))\b/i.test(paper.syllabus);
}
function comparableSittings(first,second){
 return Boolean(first&&second&&first.id!==second.id&&identifiedFormat(first)&&first.subject===second.subject&&
  first.medium===second.medium&&first.syllabus===second.syllabus);
}
// A matching label is only a screening condition. An instructor or learner must
// still check the underlying principle and whether the second question is new.
function crossYearChoices(papers,paper,number,{review='any',reviewedOnly=false,wider=false}={}){
 const normal=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
 const suitable=p=>p?.source?.basis==='question-records'&&p.examYear!==2026&&p.medium!=='Unspecified'&&
   /^[a-f0-9]{64}$/i.test(p.source.sha256)&&(!reviewedOnly||p.source.review==='reviewed');
 if(!Array.isArray(papers)||!suitable(paper)||!papers.includes(paper)||!Number.isInteger(number)||
    !['any',...REVIEWS].includes(review)||typeof wider!=='boolean'||typeof reviewedOnly!=='boolean')return [];
 const original=paper.questions.find(q=>q.number===number);
 if(!original||heldUnit(original.unit))return [];
 const matches=[],topic=normal(original.topic),locator=normal(original.locator);
 const originHash=normal(paper.source.sha256),source=normal(paper.source.locator);
 for(const other of papers){
   if(!suitable(other)||other.id===paper.id||other.examYear===paper.examYear||
      other.subject!==paper.subject||other.medium!==paper.medium||
      normal(other.source.sha256)===originHash||normal(other.source.locator)===source)continue;
   const comparable=comparableSittings(paper,other);
   if(!comparable&&!wider)continue;
   for(const q of other.questions){
     if(q.unit!==original.unit||normal(q.locator)===locator||(topic&&normal(q.topic)===topic))continue;
     const effective=questionReview(other,q);
     if((reviewedOnly&&effective!=='reviewed')||(review!=='any'&&effective!==review))continue;
     matches.push({paperId:other.id,number:q.number,review:effective,comparable});
   }
 }
 return matches;
}
function compareSittings(first,second){
 if(!comparableSittings(first,second))return null;
 const reference=paperCoverage(first),comparison=paperCoverage(second);
 const units=new Set([...(first.unitRegister||[]),...reference.tally.keys(),...(second.unitRegister||[]),...comparison.tally.keys()]);
 const rows=[];
 for(const unit of [...units].filter(label=>!heldUnit(label)).sort((a,b)=>a.localeCompare(b))){
  const a=unitEvidence(first,unit,reference),b=unitEvidence(second,unit,comparison);
  let change=null;
  if(a.upper!==null&&b.upper!==null){
   const denominator=first.expectedQuestions*second.expectedQuestions;
   const low=b.lower*first.expectedQuestions-a.upper*second.expectedQuestions;
   const high=b.upper*first.expectedQuestions-a.lower*second.expectedQuestions;
   let direction='undetermined';
   if(low>0)direction='higher';
   else if(high<0)direction='lower';
   else if(low===0&&high===0)direction='equal';
   else if(low===0)direction='equal-or-higher';
   else if(high===0)direction='equal-or-lower';
   change={lower:100*low/denominator,upper:100*high/denominator,direction};
  }
  rows.push({unit,reference:a,comparison:b,change});
 }
 return {reference,comparison,rows};
}
function poolUnitRows(rows){
 if(!rows.length||rows.some(row=>row.upper===null))return null;
 return rows.reduce((sum,row)=>({
  lower:sum.lower+row.lower,upper:sum.upper+row.upper,denominator:sum.denominator+row.paper.expectedQuestions,
 }),{lower:0,upper:0,denominator:0});
}
function unitHistory(papers,unit){
 if(!unit||heldUnit(unit))return [];
 const byVariant=new Map();
 for(const paper of papers){
  const key=JSON.stringify([paper.subject,paper.medium,paper.syllabus]);
  if(!byVariant.has(key))byVariant.set(key,[]);
  byVariant.get(key).push(unitEvidence(paper,unit));
 }
 const groups=[];
 for(const rows of byVariant.values()){
  rows.sort((a,b)=>b.paper.examYear-a.paper.examYear||a.paper.id.localeCompare(b.paper.id));
  const {subject,medium,syllabus,examYear:lastYear}=rows[0].paper;
  const firstYear=rows.at(-1).paper.examYear;
  const labelled=identifiedFormat(rows[0].paper);
  const usable=rows.filter(row=>row.upper!==null);
  const pooled=labelled||rows.length===1?poolUnitRows(usable):null;
  const present=rows.filter(row=>row.lower!==null&&row.lower>0).length;
  const absent=rows.filter(row=>row.upper===0).length;
  let change=null;
  if(labelled&&firstYear!==lastYear){
   const first=poolUnitRows(rows.filter(row=>row.paper.examYear===firstYear));
   const last=poolUnitRows(rows.filter(row=>row.paper.examYear===lastYear));
   if(first&&last){
    change={firstYear,lastYear,
     lower:100*(last.lower/last.denominator-first.upper/first.denominator),
     upper:100*(last.upper/last.denominator-first.lower/first.denominator)};
   }
  }
  groups.push({subject,medium,syllabus,rows,present,absent,uncertain:rows.length-present-absent,
   pooled,pooledSittings:pooled?usable.length:0,change});
 }
 return groups.sort((a,b)=>b.rows[0].paper.examYear-a.rows[0].paper.examYear||a.syllabus.localeCompare(b.syllabus));
}
function packetFilters(filters){
 keys(filters,['subject','medium','from','to','syllabus','reviewedOnly'],'Packet filters');
 if(!Object.hasOwn(SUBJECTS,filters.subject)||!MEDIA.includes(filters.medium))throw Error('Choose an explicit packet subject and medium.');
 integer(filters.from,SUBJECTS[filters.subject].start,new Date().getFullYear(),'Packet start year');integer(filters.to,filters.from,new Date().getFullYear(),'Packet end year');
 text(filters.syllabus,'Packet syllabus / variant',100);if(typeof filters.reviewedOnly!=='boolean')throw Error('Packet review filter is required.');
 return {...filters};
}
function validatePacketSelection(unit,review,count){
 if(unit!==null){text(unit,'Packet unit',150);if(heldUnit(unit))throw Error('Held or unresolved mappings cannot define a named-unit practice packet. Review their source separately.');}
 if(!['any',...REVIEWS].includes(review))throw Error('Choose a supported declared review status.');
 integer(count,1,20,'Packet question limit');
}
function packetControls(input){
 keys(input,['unit','review','count','minutes'],'Packet settings');
 validatePacketSelection(input.unit,input.review,input.count);
 integer(input.minutes,5,120,'Planned timebox in minutes');return {...input};
}
function questionReview(p,q){return p.source.review==='inherited'||q.review==='inherited'?'inherited':p.source.review==='provisional'||q.review==='provisional'?'provisional':'reviewed';}
function historicalUnitIndex(papers,unit='',reviewedOnly=false){
 const scope=papers.filter(paper=>(paper.subject==='physics'||paper.subject==='chemistry')&&
   paper.examYear>=1980&&paper.examYear<=1999&&(!reviewedOnly||paper.source.review==='reviewed'));
 const units=new Set(),groups=[];
 let held=0,total=0;
 for(const paper of scope){
  if(paper.source.basis!=='question-records')continue;
  const questions=[];
  for(const question of paper.questions){
   if(heldUnit(question.unit)){held++;continue;}
   units.add(question.unit);
   if(question.unit===unit)questions.push({question,review:questionReview(paper,question)});
  }
  if(questions.length){
   questions.sort((a,b)=>a.question.number-b.question.number);
   const {held:unassigned,missing}=paperCoverage(paper);
   groups.push({paper,questions,coverage:{recorded:paper.questions.length,expected:paper.expectedQuestions,unassigned,missing}});
   total+=questions.length;
  }
 }
 groups.sort((a,b)=>a.paper.examYear-b.paper.examYear||a.paper.id.localeCompare(b.paper.id));
 return {units:[...units].sort((a,b)=>a.localeCompare(b)),groups,total,held,registeredPapers:scope.length};
}
function packetInventory(data,filters,paperId=''){
 const selection=packetFilters(filters),units=new Set(),questions=[];
 let papers=selected(data,selection);
 if(paperId!==''){
  const paper=papers.find(item=>item.id===paperId);
  if(!paper)throw Error('The selected sitting is outside the current filters.');
  papers=[paper];
  selection.from=paper.examYear;selection.to=paper.examYear;selection.syllabus=paper.syllabus;
 }
 let heldQuestions=0,aggregateQuestions=0,aggregatePapers=0;
 for(const p of papers){if(p.source.basis==='aggregate'){aggregatePapers++;aggregateQuestions+=observed(p);continue;}for(const q of p.questions){if(heldUnit(q.unit)){heldQuestions++;continue;}units.add(q.unit);questions.push({p,q,review:questionReview(p,q)});}}
 const years=new Set(papers.map(p=>p.examYear)),missingYears=[];for(let year=selection.from;year<=selection.to;year++)if(!years.has(year))missingYears.push(year);
 return {selection,units:[...units].sort(),questions,heldQuestions,aggregateQuestions,aggregatePapers,registeredPapers:papers.length,incompletePapers:papers.filter(p=>!complete(p)).length,missingYears};
}
const PACKET_GUIDANCE=[
 'Before starting: open the actual paper and verify every question/page, medium and variant against its header. These supplied locators have not been independently authenticated by this tool. Find the correct authoritative marking scheme separately.',
 'Attempt closed-book: use the planned timebox as your own limit, not an official paper allowance. Keep answers, reasoning, confidence, guesses and excessive-time items on paper or in your existing records. No timer or completion credit is created here.',
 'Mark strictly: record the actual raw score and available marks using the verified scheme. If the key is missing or disputed, keep the result unverified; this packet supplies no answer key.',
 'Diagnose and repair: name one mark-losing error family, cite the source of the correction, then reattempt closed-book. Do not treat reading the correction as a successful retest.',
 'Fresh transfer and delay: choose a materially different question you have not previously seen only after checking your own history. This tool cannot establish freshness. Later schedule and complete a delayed independent retest in your existing system; no date, mastery or success is awarded by this packet.'
];
function practicePacket(data,filters,settings,paperId='',numbers=null){
 validate(data);const controls=packetControls(settings),inventory=packetInventory(data,filters,paperId);
 if(controls.unit!==null&&!inventory.units.includes(controls.unit))throw Error('That unit has no exact question records in the current filtered dataset.');
 const eligible=inventory.questions.filter(({q,review})=>(controls.unit===null||q.unit===controls.unit)&&(controls.review==='any'||review===controls.review));
 eligible.sort((a,b)=>a.p.examYear-b.p.examYear||a.p.id.localeCompare(b.p.id)||a.q.number-b.q.number);
 let chosen;
 if(numbers===null){
  chosen=eligible.slice(0,controls.count);
 }else{
  if(!paperId||!Array.isArray(numbers)||!numbers.length||numbers.length>controls.count)throw Error('Choose questions from one sitting within the packet limit.');
  const requested=new Set(numbers);
  if(requested.size!==numbers.length||!numbers.every(Number.isInteger))throw Error('Each selected question number must be a unique integer.');
  chosen=eligible.filter(({q})=>requested.has(q.number));
  if(chosen.length!==numbers.length)throw Error('A selected question is outside the current sitting, unit or review filter.');
 }
 const questions=chosen.map(({p,q,review})=>({paperId:p.id,subject:p.subject,examYear:p.examYear,sitting:p.sitting,medium:p.medium,syllabus:p.syllabus,number:q.number,unit:q.unit,topic:q.topic,questionLocator:q.locator,source:{...p.source},questionReview:q.review,effectiveReview:review}));
 if(!questions.length)throw Error('No eligible exact question references match these controls. Aggregate counts and held mappings cannot supply practice questions.');
 return {schema:'al-paper-practice-packet-v1',datasetTitle:data.title,selection:{...inventory.selection,...controls},scope:{eligibleQuestions:eligible.length,selectedQuestions:questions.length,heldQuestions:inventory.heldQuestions,aggregateQuestions:inventory.aggregateQuestions,aggregatePapers:inventory.aggregatePapers,registeredPapers:inventory.registeredPapers,incompletePapers:inventory.incompletePapers,missingYears:[...inventory.missingYears]},order:'Exam year, exact paper ID, then original question number; no randomization, freshness or difficulty assessment.',questions,guidance:[...PACKET_GUIDANCE],limits:'Locator-only planning artifact. No stems, options, answers, scores, attempt IDs, timer, academic save or completion credit. Review labels are supplied declarations, not official-key or independent classification certification.'};
}
function packetMarkdown(packet){
 const block=value=>'    '+String(value).replace(/\r\n?|\u2028|\u2029/g,'\n').split('\n').join('\n    ');
 const s=packet.selection,scope=packet.scope,lines=['# Closed-book practice locator packet','',block(packet.datasetTitle),'','## Selection','',block([s.subject,s.medium,s.from+'-'+s.to,s.syllabus,'Declared review: '+s.review,'Question-reviewed-only filter: '+s.reviewedOnly,'Unit: '+(s.unit??'All named units'),'Planned timebox: '+s.minutes+' minutes; requested '+s.count+' references; selected '+scope.selectedQuestions].join('\n')),'','## Evidence limits','',block(packet.limits),block('Excluded: '+scope.aggregatePapers+' aggregate papers / '+scope.aggregateQuestions+' aggregate MCQs; '+scope.heldQuestions+' held references. Missing years: '+(scope.missingYears.join(', ')||'none within selected inventory scope')+'. '+scope.incompletePapers+' registered papers have incomplete classifications.'),'','## Exact source references'];
 packet.questions.forEach((q,i)=>lines.push('','### '+(i+1)+'. Original Q'+q.number,'',block([q.subject+' / '+q.examYear+' / '+q.medium,q.sitting,q.syllabus,'Paper ID: '+q.paperId,'Unit: '+q.unit,'Topic label: '+q.topic,'Question/page: '+q.questionLocator,'Source: '+q.source.label,'Source locator: '+q.source.locator,'SHA-256: '+(q.source.sha256||'Not supplied'),'Declared source / question / conservative review: '+q.source.review+' / '+q.questionReview+' / '+q.effectiveReview].join('\n'))));
 lines.push('','## Carry out and record the real work','');packet.guidance.forEach((step,i)=>lines.push((i+1)+'. '+step,''));return lines.join('\n');
}
// Blank, export-only views of an existing packet. These never become attempt records.
function worksheetData(packet,phase){
 if(!['attempt','review'].includes(phase))throw Error('Choose the attempt or review worksheet.');
 if(!plain(packet)||packet.schema!=='al-paper-practice-packet-v1'||!Array.isArray(packet.questions))throw Error('Prepare a supported exact-reference packet first.');
 const s=packet.selection;packetFilters({subject:s?.subject,medium:s?.medium,from:s?.from,to:s?.to,syllabus:s?.syllabus,reviewedOnly:s?.reviewedOnly});packetControls({unit:s.unit,review:s.review,count:s.count,minutes:s.minutes});
 integer(packet.questions.length,1,20,'Worksheet reference count');
 if(packet.questions.length>s.count||packet.scope?.selectedQuestions!==packet.questions.length)throw Error('Worksheet references do not match the prepared packet.');
 text(packet.datasetTitle,'Packet dataset label',180);const groups=[],seen=new Set();
 for(const q of packet.questions){
  for(const [key,max]of [['paperId',160],['sitting',100],['syllabus',100],['questionLocator',300]])text(q[key],'Worksheet '+key,max);
  integer(q.number,1,200,'Original question number');integer(q.examYear,s.from,s.to,'Worksheet examination year');
  if(q.subject!==s.subject||q.medium!==s.medium||(s.syllabus!=='all'&&q.syllabus!==s.syllabus))throw Error('Worksheet reference is outside the prepared selection.');
  const source=q.source;if(!plain(source)||source.basis!=='question-records'||!REVIEWS.includes(source.review)||!REVIEWS.includes(q.questionReview))throw Error('Worksheets require exact question records with declared review.');
  text(source.label,'Worksheet source label',250);text(source.locator,'Worksheet source locator',1600);
  if(typeof source.sha256!=='string'||source.sha256!==''&&!/^[a-f0-9]{64}$/.test(source.sha256))throw Error('Worksheet source hash must be SHA-256 or unavailable.');
  text(q.unit,'Worksheet primary unit',150);if(q.effectiveReview!==questionReview({source},{review:q.questionReview})||heldUnit(q.unit))throw Error('Held or inconsistent review records cannot become a worksheet.');
  if(s.unit!==null&&q.unit!==s.unit||s.review!=='any'&&q.effectiveReview!==s.review||s.reviewedOnly&&source.review!=='reviewed')throw Error('Worksheet review or unit is outside the prepared selection.');
  const identity=JSON.stringify([q.paperId,q.number]);if(seen.has(identity))throw Error('Duplicate exact question reference in worksheet.');seen.add(identity);
  const key=JSON.stringify([q.paperId,q.subject,q.examYear,q.sitting,q.medium,q.syllabus,source]);let group=groups.find(g=>g.key===key);if(!group){group={key,fields:[['Exact paper ID',q.paperId],['Subject',SUBJECTS[q.subject].name],['Examination year',String(q.examYear)],['Exact sitting',q.sitting],['Medium',q.medium],['Syllabus / variant',q.syllabus],['Source label (supplied)',source.label],['Exact source locator',source.locator],['Source SHA-256',source.sha256||'Not supplied'],['Declared source review',source.review]],questions:[]};groups.push(group);}
  group.questions.push({number:q.number,locator:q.questionLocator,review:q.questionReview,effectiveReview:q.effectiveReview});
 }
 const title=phase==='attempt'?'Closed-book answer & confidence sheet':'Strict-marking & one-error repair sheet';
 return {phase,title:packet.worksheetRole==='reserve'?'Reserve practice · '+title:title,datasetTitle:packet.datasetTitle,minutes:s.minutes,count:packet.questions.length,groups};
}
const WORKSHEET_NOTICE='Unverified blank worksheet. No answer key, mark, completed attempt, freshness, mastery or retest credit is supplied or saved. Source and review labels are supplied declarations; check the actual paper and authoritative scheme yourself.';
const WORKSHEET_REPRESENTATION='Unpaired UTF-16 code units are shown as visible \\uXXXX escapes so UTF-8 downloads cannot silently replace them. These printable views are representations; existing packet JSON retains the original strings.';
function worksheetLiteral(value){let output='';for(const character of String(value)){const code=character.charCodeAt(0);output+=character.length===1&&code>=0xD800&&code<=0xDFFF?'\\u'+code.toString(16).toUpperCase().padStart(4,'0'):character;}return output;}
function worksheetBlock(value){
 return '    '+worksheetLiteral(value).replace(/\r\n?|\u2028|\u2029/g,'\n').split('\n').join('\n    ');
}
function worksheetEscape(value){
 return worksheetLiteral(value).replace(/[&<>"'\r\n\t\u2028\u2029]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\r':'&#13;','\n':'&#10;','\t':'&#9;','\u2028':'&#8232;','\u2029':'&#8233;'}[c]));
}
const ATTEMPT_FIELDS=[['My answer','________________'],['Confidence BEFORE marking (high / unsure / guessed)','________________'],['Guessed or unsupported? Excessive time?','________________']];
const REVIEW_FIELDS=[['Independently checked key / scheme point','________________'],['Actual earned / available marks (leave unknown if unresolved)','________ / ________'],['Observed error or unsupported answer','________________']];
const REPAIR_FIELDS=[['Chosen original paper ID and Q number','________________'],['One primary error family (K / C / R / M / P / T / A / G)','________________'],['First wrong or missing reasoning step','________________'],['Correction source and exact page / scheme reference','________________'],['Smallest correction / prevention rule','________________'],['Closed-book reattempt: exact reference, actual result, unaided conditions','________________'],['Different transfer question: exact reference; independently check prior exposure','________________'],['Delayed check: proposed date; later actual reference, date and result','________________']];
function worksheetOpening(view){return [['Dataset label (supplied)',view.datasetTitle],['Exact references selected',String(view.count)],['Planned timebox, not an official allowance',view.minutes+' minutes'],['Actual attempt date / start / finish','________________']];}
function worksheetInstructions(phase){return phase==='attempt'?[
 'Verify the exact original questions, medium and sitting before starting. Keep the scheme, notes and AI closed.',
 'Write your answer and confidence before marking. Flag guesses, unsupported reasoning and excessive-time items. Blank fields are for handwriting or your existing records; this page collects no responses.',
 'Topic, primary-unit and classification-rationale fields are withheld from this sheet. Supplied source labels/locators are literal metadata and may themselves contain cues; inspect the actual source.',
 'After the attempt, use the separate review sheet with the correct authoritative marking scheme.'
 ]:[
 'Use only after a real closed-book attempt. Independently verify the exact paper and marking scheme; keep missing or disputed keys and marks unverified.',
 'Mark the original response strictly. Correct guesses and high-confidence errors still need review. This sheet neither computes nor certifies a score.',
 'Choose one observed error to repair. Close correction notes for the reattempt; check your own history before calling a transfer question unseen. Proposed dates prove no completed retest.',
 'Record completed work manually in the existing evidence ledger and verification desk. This blank export does not prefill, transfer, save or link academic records.'
 ];}
function packetWorksheetMarkdown(packet,phase){
 const view=worksheetData(packet,phase),lines=['# '+view.title,'',WORKSHEET_NOTICE,'',WORKSHEET_REPRESENTATION,'','Human-readable Markdown normalizes CR, CRLF and Unicode line separators to line breaks. Each supplied value is an indented literal block under its own trusted label. Existing packet JSON retains the original strings.',''];
 const fields=rows=>{for(const [label,value]of rows)lines.push('**'+label+'**','',worksheetBlock(value),'');};fields(worksheetOpening(view));
 lines.push('## Use this sheet','');for(const step of worksheetInstructions(phase))lines.push('- '+step,'');
 for(const group of view.groups){lines.push('## Exact paper source','');fields(group.fields);if(phase==='review')fields([['Independently checked marking scheme identity / page / date','________________'],['Paper / scheme match and disputed-key status (unverified until checked)','________________']]);for(const q of group.questions){lines.push('### Original Q'+q.number,'');fields([['Exact question / page locator',q.locator],['Declared question / conservative review',q.review+' / '+q.effectiveReview],...(phase==='attempt'?ATTEMPT_FIELDS:REVIEW_FIELDS)]);}}
 if(phase==='review'){lines.push('## One observed error: repair and follow through','');fields(REPAIR_FIELDS);lines.push('Error-family legend: K knowledge; C concept; R retrieval; M method/calculation; P presentation/scheme wording; T timing/selection; A attention/misreading; G unsupported guess. Choose only what the actual response supports.','');}
 return lines.join('\n');
}
function packetWorksheetHTML(packet,phase){
 const view=worksheetData(packet,phase),escape=worksheetEscape;
 const fields=rows=>'<dl>'+rows.map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>').join('')+'</dl>';
 const sections=view.groups.map(group=>'<section><h2>Exact paper source</h2>'+fields(group.fields)+(phase==='review'?fields([['Independently checked marking scheme identity / page / date','________________'],['Paper / scheme match and disputed-key status (unverified until checked)','________________']]):'')+'<table><caption>Original question references and blank '+(phase==='attempt'?'attempt':'marking')+' fields</caption><thead><tr><th scope="col">Original question / exact locator / declared review</th>'+(phase==='attempt'?ATTEMPT_FIELDS:REVIEW_FIELDS).map(([label])=>'<th scope="col">'+escape(label)+'</th>').join('')+'</tr></thead><tbody>'+group.questions.map(q=>'<tr><th scope="row"><strong>Original Q'+q.number+'</strong><span class="literal">'+escape(q.locator)+'</span><span class="literal">'+escape(q.review+' / '+q.effectiveReview)+'</span></th>'+(phase==='attempt'?ATTEMPT_FIELDS:REVIEW_FIELDS).map(([,blank])=>'<td>'+escape(blank)+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>').join('');
 const repair=phase==='review'?'<section class="repair"><h2>One observed error: repair and follow through</h2>'+fields(REPAIR_FIELDS)+'<p>Error-family legend: K knowledge; C concept; R retrieval; M method/calculation; P presentation/scheme wording; T timing/selection; A attention/misreading; G unsupported guess. Choose only what the actual response supports.</p></section>':'';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+view.title+'</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#162432;background:#fff;margin:0 auto;padding:24px;max-width:1000px}h1{font-size:1.8rem;line-height:1.2}h2{font-size:1.15rem;margin-top:26px}.notice{border:2px solid #314d63;padding:12px}dl{margin:12px 0}dl>div{display:grid;grid-template-columns:minmax(145px,28%) 1fr;gap:12px;border-bottom:1px solid #d8e0e5;padding:5px 0}dt{font-weight:650}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:20px 0}caption{text-align:left;font-weight:650;padding:8px 0}th,td{border:1px solid #718491;padding:9px;text-align:left;vertical-align:top;overflow-wrap:anywhere}thead{display:table-header-group}thead th{background:#edf2f5}tbody th{width:36%;font-weight:400}tbody td{height:55px}.literal{display:block;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:5px}tr{break-inside:avoid}.repair dd{min-height:38px}footer{border-top:1px solid #718491;margin-top:25px;padding-top:12px}@media(max-width:600px){body{padding:12px;font-size:12px}dl>div{grid-template-columns:1fr;gap:2px}th,td{padding:5px}}@media print{@page{margin:14mm}body{padding:0;max-width:none;font-size:10pt}.notice{border-width:1px}h2{break-after:avoid}dl>div{break-inside:avoid}tr{break-inside:avoid}.repair{break-before:page}a{color:inherit}}</style></head><body><h1>'+view.title+'</h1><p class="notice">'+WORKSHEET_NOTICE+'</p><p>'+escape(WORKSHEET_REPRESENTATION)+'</p>'+fields(worksheetOpening(view))+'<h2>Use this sheet</h2><ol>'+worksheetInstructions(phase).map(step=>'<li>'+escape(step)+'</li>').join('')+'</ol>'+sections+repair+'<footer>Private blank worksheet. Open this downloaded HTML file in a browser and use Print if needed. No scripts, external resources, answer key, entered responses or academic storage are included. A saved or printed copy cannot be recalled by the site.</footer></body></html>';
}
const PRACTICE_PLAN_TITLE='Two-round practice plan';
const PRACTICE_PLAN_NOTICE='This blank plan shows both sets of references. Use the separate sheets if you want to keep the reserve set out of sight. Check the original paper and marking scheme, then record completed work in your existing ledger.';
const MARKING_SHEET_TITLE='Two-round marking and retest sheet';
const MARKING_SHEET_NOTICE='This sheet shows both question sets. Keep the reserve section covered until after your reserve attempt if you want to avoid seeing its references. Verify the original marking scheme after each attempt. Leave unknown or disputed marks blank. Enter zero only when the scheme confirms it. Record completed work in your existing ledger.';
const MARKING_FIELDS=[
 ['Earned / available marks','________ / ________'],
 ['Unsupported guess','________________________'],
 ['First lost mark or missing marking point','________________________']
];
function twoRoundGroups(initial,reserve){
 const first=worksheetData(initial,'attempt');
 const later=worksheetData(reserve,'attempt');
 const [firstGroup]=first.groups,[laterGroup]=later.groups;
 const unit=initial.selection.unit,question=initial.questions[0];
 if(!['physics','chemistry'].includes(question.subject)||question.examYear<1980||question.examYear>1999){
  throw Error('Choose a historical Physics or Chemistry sitting from 1980–1999.');
 }
 if(!unit||unit!==reserve.selection.unit||first.datasetTitle!==later.datasetTitle||
    first.groups.length!==1||later.groups.length!==1||JSON.stringify(firstGroup.fields)!==JSON.stringify(laterGroup.fields)||
    initial.selection.review!==reserve.selection.review||initial.selection.reviewedOnly!==reserve.selection.reviewedOnly){
  throw Error('Choose initial and reserve questions from the same sitting and unit.');
 }
 const attempted=new Set(firstGroup.questions.map(q=>q.number));
 if(laterGroup.questions.some(q=>attempted.has(q.number)))throw Error('Initial and reserve questions must be different.');
 return {first,later,firstGroup,laterGroup};
}
function practicePlanData(initial,reserve){
 const {first,later,firstGroup,laterGroup}=twoRoundGroups(initial,reserve);
 const blank='________________________';
 return [
  {title:'Exact paper source',fields:[['Dataset label (supplied)',first.datasetTitle],...firstGroup.fields]},
  {title:'Initial attempt',instruction:'Attempt each question closed-book. Record your answer, confidence and time before opening the marking scheme.',
   questions:firstGroup.questions,fields:[['Planned timebox',first.minutes+' minutes'],['Actual date / minutes',blank]]},
  {title:'Mark and repair',instruction:'Verify the scheme, mark the original answers and choose one observed error. After repair, retry that item closed-book.',
   fields:[['Verified scheme and page',blank],['Actual earned / available marks',blank],['Question and first lost mark or unsupported guess',blank],['Correction and source',blank],['Closed-book rewrite or reattempt / actual result',blank]]},
  {title:'Reserve attempt',instruction:'Check your history and choose a materially different question before assessing fresh transfer. Try it closed-book after repairing the first attempt.',
   questions:laterGroup.questions,fields:[['Planned timebox',later.minutes+' minutes'],['Actual date / minutes / result',blank]]},
  {title:'Delayed retest',instruction:'Plan an independent check 24–72 hours after the repair. Enter a result only after marking that later attempt.',
   fields:[['Planned date and time / exact question reference',blank],['Actual date and time / earned and available marks',blank],['If the error recurred, next repair',blank]]}
 ];
}
function markingSheetData(initial,reserve){
 const {first,firstGroup,laterGroup}=twoRoundGroups(initial,reserve);
 const blank='________________________';
 return [
  {title:'Exact paper source',fields:[['Dataset label (supplied)',first.datasetTitle],...firstGroup.fields,['Verified scheme identifier and page',blank]]},
  {title:'Initial marking',instruction:'Mark the original attempt against the scheme. Flag a correct guess if your original reasoning did not support the answer.',questions:firstGroup.questions,questionFields:MARKING_FIELDS},
  {title:'Closed-book repair',instruction:'Choose one observed error, repair it using the original source, then retry the question with the solution out of sight.',
   fields:[['Original question reference and first reasoning error',blank],['Observed error family',blank],['Correction and source page',blank],['Closed-book rewrite or reattempt result',blank]]},
  {title:'Reserve marking and transfer',instruction:'Mark the reserve attempt after completing it. Check prior exposure and whether the question actually applies the repaired skill before recording transfer.',
   questions:laterGroup.questions,questionFields:MARKING_FIELDS,
   fields:[['Transfer question reference and what it tested',blank],['Evidence that the question was unfamiliar',blank],['Actual unaided transfer result',blank]]},
  {title:'Delayed retest',instruction:'Plan a retest 24–72 hours after the repair. Enter the actual date and marks only after completing and marking that attempt.',
   fields:[['Planned date / time and question reference',blank],['Actual date / time and question reference',blank],['Actual earned / available marks','________ / ________'],['Recurring error and next repair',blank]]}
 ];
}
function twoRoundMarkdown(title,notice,sections){
 const lines=['# '+title,'',notice,''];
 function addFields(rows){for(const [label,value] of rows)lines.push('**'+label+'**','',worksheetBlock(value),'');}
 for(const section of sections){
  lines.push('## '+section.title,'');
  if(section.instruction)lines.push(section.instruction,'');
  for(const question of section.questions??[]){
   lines.push('### Original Q'+question.number,'',worksheetBlock(question.locator),'',
    'Declared question / conservative review: '+question.review+' / '+question.effectiveReview,'');
   if(section.questionFields)addFields(section.questionFields);
   else lines.push('Answer __________   Confidence or guess __________   Time __________','');
  }
  addFields(section.fields??[]);
 }
 return lines.join('\n');
}
function twoRoundHTML(title,notice,groups){
 const escape=worksheetEscape;
 const fields=rows=>'<dl>'+rows.map(([label,value])=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd></div>').join('')+'</dl>';
 const sections=groups.map(section=>{
  const instruction=section.instruction?'<p>'+escape(section.instruction)+'</p>':'';
  const questionFields=section.questionFields?fields(section.questionFields):'<span>Answer __________ &nbsp; Confidence or guess __________ &nbsp; Time __________</span>';
  const questions=section.questions?'<ul>'+section.questions.map(question=>
   '<li><strong>Original Q'+question.number+'</strong><span>'+escape(question.locator)+'</span><span>Declared question / conservative review: '+escape(question.review+' / '+question.effectiveReview)+'</span>'+questionFields+'</li>'
  ).join('')+'</ul>':'';
  return '<section><h2>'+section.title+'</h2>'+instruction+questions+(section.fields?fields(section.fields):'')+'</section>';
 }).join('');
 return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<style>
body{font:1rem/1.45 system-ui,sans-serif;color:#182934;margin:0 auto;padding:1rem;max-width:52rem}
h2{font-size:1.2rem;border-bottom:1px solid #99abb5;padding-bottom:.25rem}
dl>div{display:grid;grid-template-columns:minmax(10rem,36%) minmax(0,1fr);gap:.5rem;border-bottom:1px solid #d4dde2;padding:.25rem 0}
dt{font-weight:650}dd{margin:0}dd,li span{white-space:pre-wrap;overflow-wrap:anywhere}li span{display:block}
@media(max-width:36rem){dl>div{grid-template-columns:1fr;gap:.15rem}}
@media print{@page{margin:14mm}body{font-size:10pt;padding:0}h2{break-after:avoid}dl>div,li{break-inside:avoid}}
</style>
</head>
<body><main><h1>${title}</h1><p>${notice}</p>${sections}</main></body>
</html>`;
}
function practicePlanMarkdown(initial,reserve){
 return twoRoundMarkdown(PRACTICE_PLAN_TITLE,PRACTICE_PLAN_NOTICE,practicePlanData(initial,reserve));
}
function practicePlanHTML(initial,reserve){
 return twoRoundHTML(PRACTICE_PLAN_TITLE,PRACTICE_PLAN_NOTICE,practicePlanData(initial,reserve));
}
function markingSheetMarkdown(initial,reserve){
 return twoRoundMarkdown(MARKING_SHEET_TITLE,MARKING_SHEET_NOTICE,markingSheetData(initial,reserve));
}
function markingSheetHTML(initial,reserve){
 return twoRoundHTML(MARKING_SHEET_TITLE,MARKING_SHEET_NOTICE,markingSheetData(initial,reserve));
}
function csvCell(v){const s=String(v??'');return '"'+(/^[\s]*[=+@\-]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';}
function csv(data,options={}){const rows=[['Subject','Examination year','Sitting','Medium','Syllabus / variant','Review','Basis','Expected MCQs','Observed MCQs','Unit','Count','Paper share %','Source locator']];for(const p of selected(data,options))for(const [unit,count]of counts(p))rows.push([p.subject,p.examYear,p.sitting,p.medium,p.syllabus,p.source.review,p.source.basis,p.expectedQuestions,observed(p),unit,count,p.expectedQuestions?(100*count/p.expectedQuestions).toFixed(3):'',p.source.locator]);return rows.map(row=>row.map(csvCell).join(',')).join('\r\n');}
// These are exam-year and question-number differences between the annual
// classifications and the 350-row atlas. They are not student mistakes.
const biologyDifferences={
 2019:[12,18,19,34,35,37,38,40,42,43,47,48,49],2020:[50],2021:[40],
 2022:[15,34,46],2023:[32,44,50],2024:[38],2025:[]
};
function biologyComparison(papers,unit='',form='all'){
 const range={all:[1,50],single:[1,40],combination:[41,50]};
 if(!Array.isArray(papers)||!Object.hasOwn(range,form)||typeof unit!=='string')return null;
 const [from,to]=range[form],rows=[],seen=new Set();
 let register;
 for(const p of papers){
   const y=p.examYear;
   if(p.subject!=='biology'||p.medium!=='English'||!Object.hasOwn(biologyDifferences,y)||
      p.id!=='biology-'+y+'-new-en-provisional'||p.source?.basis!=='question-records')continue;
   if(seen.has(y)||p.expectedQuestions!==50||p.questions?.length!==50||!p.unitRegister)return null;
   seen.add(y);
   register??=p.unitRegister.filter(u=>!heldUnit(u));
   if(register.length!==10||register.some((u,i)=>p.unitRegister[i]!==u)||(unit&&!register.includes(unit)))return null;
   const original=[...p.questions].sort((a,b)=>a.number-b.number);
   if(original.some((q,i)=>q.number!==i+1||(!heldUnit(q.unit)&&!register.includes(q.unit))))return null;
   const part=original.slice(from-1,to),n=part.length;
   const differences=biologyDifferences[y].filter(k=>k>=from&&k<=to);
   const held=part.filter(q=>heldUnit(q.unit)).map(q=>q.number);
   const legacy=differences.filter(k=>!held.includes(k));
   // Preserve the older map, but separate disputed 2019 assignments here.
   const excluded=[...held,...legacy].sort((a,b)=>a-b);
   const mapped=part.filter(q=>!excluded.includes(q.number));
   const matches=mapped.filter(q=>!unit||q.unit===unit).map(q=>q.number);
   const counts=register.map(u=>mapped.filter(q=>q.unit===u).length);
   const conflicts=legacy.filter(k=>!unit||original[k-1].unit===unit);
   rows.push({year:y,id:p.id,n,held,legacy,differences,excluded,matches,counts,conflicts});
 }
 if(!rows.length)return null;
 rows.sort((a,b)=>a.year-b.year);
 const sum=fn=>rows.reduce((s,r)=>s+fn(r),0);
 return {units:[...register],rows,from,to,slots:sum(r=>r.n),matches:sum(r=>r.matches.length),
   excluded:sum(r=>r.excluded.length),differences:sum(r=>r.differences.length),
   observedYears:sum(r=>Number(r.matches.length>0)),
   counts:register.map((_,i)=>sum(r=>r.counts[i]))};
}
const api={biologyComparison,SCHEMA,SUBJECTS,MEDIA,MAX_BYTES,MAX_UNITS,utf8Bytes,validate,readInventoryJSON,parse,selected,counts,observed,questionPositions,questionPositionMap,positionBands,timedSelection,complete,analyse,unitHistory,comparableSittings,crossYearChoices,compareSittings,csv,csvCell,heldUnit,questionReview,historicalUnitIndex,packetInventory,practicePacket,packetMarkdown,worksheetBlock,packetWorksheetMarkdown,packetWorksheetHTML,practicePlanMarkdown,practicePlanHTML,markingSheetMarkdown,markingSheetHTML};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PaperObservatory=api;
})(typeof globalThis!=='undefined'?globalThis:this);
