(function(){'use strict';
const M=window.PaperObservatory, $=id=>document.getElementById(id), maxYear=new Date().getFullYear();
const sharedUrl=()=>new URLSearchParams(location.search).getAll('share').includes('1');
let bundled, active, privateData=null, originalFile=null, pending=null, currentAnalysis=null;
let shared=sharedUrl(), suspended=false, lastCell=null, importRevision=0, readingImport=null;
let exactSelectionCurrent=null;
let packet=null,packetSource=null,packetContext='',worksheetPacket=null,worksheetContext='';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const privateBlocked=()=>suspended||shared||sharedUrl();
function status(text){$('status').textContent=text;}function download(name,body,type='application/json'){if(privateBlocked())return;const u=URL.createObjectURL(new Blob([body],{type})),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function options(){return {subject:$('subject').value,medium:$('medium').value,from:Number($('from').value),to:Number($('to').value),syllabus:$('variant').value,reviewedOnly:$('reviewed').checked};}
function packetSettings(){return {unit:$('packet-unit').value||null,review:$('packet-review').value,count:Number($('packet-count').value),minutes:Number($('packet-minutes').value)};}
function packetSignature(){return JSON.stringify({filters:options(),paperId:$('packet-sitting').value,settings:packetSettings(),metric:$('metric').value,importRevision});}
function clearWorksheet(message=''){worksheetPacket=null;worksheetContext='';$('worksheet-output').textContent='';$('worksheet-results').hidden=true;for(const id of ['worksheet-html','worksheet-markdown'])$(id).disabled=true;$('worksheet-status').textContent=message;}
function clearPacket(message=''){exactSelectionCurrent=null;delete $('packet-results').dataset.sheetOnly;packet=null;packetSource=null;packetContext='';clearWorksheet();$('worksheet-prepare').disabled=true;$('worksheet-phase').disabled=true;$('packet-output').replaceChildren();$('packet-results').hidden=true;document.body.classList.remove('packet-printing');for(const id of ['packet-json','packet-markdown','packet-print','packet-clear'])$(id).disabled=true;$('packet-status').textContent=message;}
function currentPacket(){if(privateBlocked()||!packet||packetSource!==active||packetContext!==packetSignature()||(exactSelectionCurrent&&!exactSelectionCurrent())||pending){clearPacket(privateBlocked()?'':'The dataset or controls changed. Build a new packet from the current selection.');return null;}return packet;}
function worksheetSignature(){return JSON.stringify([packetSignature(),$('worksheet-phase').value]);}
function prepareWorksheet(){const p=currentPacket();clearWorksheet();if(!p)return;try{const phase=$('worksheet-phase').value,md=M.packetWorksheetMarkdown(p,phase);$('worksheet-output').textContent=md;worksheetPacket=p;worksheetContext=worksheetSignature();$('worksheet-results').hidden=false;for(const id of ['worksheet-html','worksheet-markdown'])$(id).disabled=false;$('worksheet-status').textContent='Blank '+(phase==='attempt'?'closed-book answer':'unverified marking and repair')+' sheet prepared. No answers or marks were collected. Download the private HTML to print separately.';}catch(error){clearWorksheet(error.message);}}
function currentWorksheet(){const p=currentPacket();if(!p||worksheetPacket!==p||worksheetContext!==worksheetSignature()){clearWorksheet(privateBlocked()?'':'The packet or worksheet phase changed. Prepare the current blank sheet again.');return null;}return {packet:p,phase:$('worksheet-phase').value};}
function packetSittings(){
 const control=$('packet-sitting'), previous=control.value;
 const papers=M.selected(active,options());
 control.replaceChildren(new Option('All matching sittings',''));
 for(const paper of papers)control.add(new Option(paper.examYear+' · '+paper.sitting+' · '+paper.syllabus,paper.id));
 if(papers.some(paper=>paper.id===previous))control.value=previous;
}
function packetUnits(){
 const control=$('packet-unit'),previous=control.value;
 const inventory=M.packetInventory(active,options(),$('packet-sitting').value);
 control.replaceChildren(new Option('All named units',''));
 for(const unit of inventory.units)control.add(new Option(unit,unit));
 if(inventory.units.includes(previous))control.value=previous;
 $('packet-inventory').textContent=inventory.questions.length+' named question references available · '+inventory.heldQuestions+' held references · '+inventory.aggregatePapers+' aggregate sittings ('+inventory.aggregateQuestions+' MCQs). '+inventory.missingYears.length+' years in this packet selection have no registered sitting.';
}
function buildPacket(numbers=null){if(privateBlocked()||!active)return;clearPacket();try{const next=M.practicePacket(active,options(),packetSettings(),$('packet-sitting').value,numbers);packet=next;packetSource=active;packetContext=packetSignature();const box=$('packet-output'),s=next.selection;box.append(el('h3',next.questions.length+' question references · '+s.minutes+' minute planned timebox'),el('p',M.SUBJECTS[s.subject].name+' · '+s.medium+' · '+s.from+'–'+s.to+' · '+s.syllabus+' · '+(s.unit||'all named units')+' · declared review: '+s.review));box.append(el('p',next.limits),el('p','Selected '+next.scope.selectedQuestions+' of '+next.scope.eligibleQuestions+' eligible exact references in source order. '+next.scope.heldQuestions+' held references and '+next.scope.aggregateQuestions+' aggregate MCQs are excluded. '+next.scope.incompletePapers+' registered papers have incomplete classifications. Missing years: '+(next.scope.missingYears.join(', ')||'none within this selected inventory')+'.'));const list=el('ol');for(const q of next.questions){const item=el('li');item.append(el('h4','Original Q'+q.number+' · '+q.examYear+' · '+q.unit),el('p',q.sitting+' · '+q.medium+' · '+q.syllabus),el('p','Exact paper ID: '+q.paperId+' · Topic label: '+q.topic),el('p','Question/page locator: '+q.questionLocator),el('p','Source: '+q.source.label+' · '+q.source.locator),el('p','Source SHA-256: '+(q.source.sha256||'Not supplied')),el('p','Declared source / question / conservative review: '+q.source.review+' / '+q.questionReview+' / '+q.effectiveReview));list.append(item);}box.append(list,el('h3','Carry out and record the real work'));const steps=el('ol');for(const step of next.guidance)steps.append(el('li',step));box.append(steps);$('packet-results').hidden=false;$('worksheet-prepare').disabled=false;$('worksheet-phase').disabled=false;for(const id of ['packet-json','packet-markdown','packet-print','packet-clear'])$(id).disabled=false;$('packet-status').textContent='Private locator packet prepared in memory. Verify the original paper and marking scheme before using it; no attempt was logged.';}catch(error){clearPacket(error.message);}}
function variants(){if(!active)return;const selected=$('variant').value;$('variant').replaceChildren(new Option('All declared variants','all'));for(const v of [...new Set(active.papers.filter(p=>p.subject===$('subject').value&&p.medium===$('medium').value).map(p=>p.syllabus))].sort())$('variant').add(new Option(v,v));if([...$('variant').options].some(o=>o.value===selected))$('variant').value=selected;}
function rangeText(lower,upper,digits=1,signed=false){
 const format=n=>(signed&&n>0?'+':'')+(Object.is(n,-0)?0:n).toFixed(digits);
 if(Math.abs(upper-lower)<1e-9)return format(Math.round(lower*10**digits)/10**digits);
 const scale=10**digits;
 return format(Math.floor(lower*scale+1e-9)/scale)+' to '+format(Math.ceil(upper*scale-1e-9)/scale);
}
function renderSittingPair(){
 const analysis=currentAnalysis,referenceId=$('pair-reference').value,comparisonId=$('pair-comparison').value;
 const first=analysis?.papers.find(paper=>paper.id===referenceId);
 const second=analysis?.papers.find(paper=>paper.id===comparisonId);
 const pair=M.compareSittings(first,second);
 const table=$('pair-table'),sources=$('pair-sources');
 table.replaceChildren();sources.replaceChildren();$('pair-scroll').hidden=true;
 if(!pair){
  $('pair-summary').textContent='Choose two sittings with the same identified subject, medium and syllabus or format. Widen the year range if only one sitting is available.';
  return;
 }
 const sessionFilters=JSON.stringify(options()),review=$('packet-review').value;
 const practiceUnits=new Map();
 const scope=el('details');
 scope.append(el('summary','Sources and classification coverage'));
 for(const side of [pair.reference,pair.comparison]){
  const paper=side.paper,source=paper.source;
  if(!privateBlocked()&&source.basis==='question-records'){
   const eligible=paper.questions.filter(q=>review==='any'||M.questionReview(paper,q)===review);
   practiceUnits.set(paper,new Set(eligible.map(q=>q.unit)));
  }
  const missing=side.missing===null?'missing count unknown':side.missing+' missing';
  const basis=source.basis==='aggregate'?'aggregate counts':'numbered references';
  const block=el('div');
  block.append(el('strong',paper.sitting+' ('+paper.examYear+')'),el('p',source.review+' · '+basis+' · '+side.held+' unresolved · '+missing),el('p',source.label+' · '+source.locator));
  if(source.sha256)block.append(el('small','SHA-256 '+source.sha256));
  scope.append(block);
 }
 sources.append(scope);
 if(!pair.rows.length){$('pair-summary').textContent='These sittings have no named units to compare.';return;}
 $('pair-summary').textContent='Change is the comparison share minus the reference share. Ranges allow each unresolved or missing MCQ to belong to the unit.';
 table.append(el('caption',M.SUBJECTS[first.subject].name+' · '+first.medium+' · '+first.syllabus));
 const head=el('thead'),heading=el('tr'),body=el('tbody');
 for(const [title,paper] of [['Primary unit'],['Reference',first],['Comparison',second],['Change in share (percentage points)']]){
  const cell=el('th',paper?title+' · '+paper.sitting+' ('+paper.examYear+')':title);cell.scope='col';
  if(paper)cell.append(el('small',paper.source.review+' · '+(paper.source.basis==='aggregate'?'aggregate counts':'numbered references')));
  heading.append(cell);
 }
 head.append(heading);table.append(head);
 for(const row of pair.rows){
  const line=el('tr'),label=el('th',row.unit);label.scope='row';line.append(label);
  for(const result of [row.reference,row.comparison]){
   const {paper,lower,upper}=result,cell=el('td');
   let measurement='Unit membership unknown';
   if(lower!==null)measurement=upper===null?lower+' observed · total unknown':rangeText(lower,upper,0)+' / '+paper.expectedQuestions;
   cell.append(el('span',measurement));
   if(upper!==null)cell.append(el('small',rangeText(100*lower/paper.expectedQuestions,100*upper/paper.expectedQuestions)+'%'));
   if(practiceUnits.get(paper)?.has(row.unit)){
    const button=el('button','Practise');button.type='button';
    button.setAttribute('aria-label','Practise '+row.unit+' from '+paper.sitting+' ('+paper.examYear+')');
    button.addEventListener('click',()=>{
     if(privateBlocked()||pending||analysis!==currentAnalysis||sessionFilters!==JSON.stringify(options())||
        $('pair-reference').value!==referenceId||$('pair-comparison').value!==comparisonId||$('packet-review').value!==review)return;
     $('packet-sitting').value=paper.id;packetUnits();$('packet-unit').value=row.unit;buildPacket();$('packet-title').focus();
    });
    cell.append(button);
   }
   line.append(cell);
  }
  const movement=el('td');
  if(row.change){
   const words={higher:'Higher',lower:'Lower',equal:'Equal shares','equal-or-higher':'Equal or higher','equal-or-lower':'Equal or lower',undetermined:'Direction unresolved'};
   const tiny=[row.change.lower,row.change.upper].some(value=>value!==0&&Math.abs(value)<0.01);
   movement.append(el('strong',words[row.change.direction]),el('small',rangeText(row.change.lower,row.change.upper,tiny?3:2,true)+' pp'));
  }else movement.textContent='Insufficient data';
  line.append(movement);body.append(line);
 }
 table.append(body);$('pair-scroll').hidden=false;
}
function pairChoices(){
 const all=currentAnalysis?.papers||[],first=all.find(p=>p.id===$('pair-reference').value);
 const control=$('pair-comparison'),previous=control.value;
 const candidates=all.filter(p=>M.comparableSittings(first,p)).sort((a,b)=>b.examYear-a.examYear||a.sitting.localeCompare(b.sitting));
 control.replaceChildren();
 for(const p of candidates)control.add(new Option(p.examYear+' · '+p.sitting,p.id));
 control.disabled=!candidates.length;
 control.value=candidates.some(p=>p.id===previous)?previous:candidates[0]?.id||'';
 renderSittingPair();
}
function pairSittings(analysis){
 const papers=[...analysis.papers].sort((a,b)=>a.examYear-b.examYear||a.sitting.localeCompare(b.sitting));
 const control=$('pair-reference'),previous=control.value;
 control.replaceChildren();
 for(const p of papers)control.add(new Option(p.examYear+' · '+p.sitting+' · '+p.syllabus,p.id));
 control.disabled=!papers.length;
 const latest=papers.at(-1);
 control.value=papers.some(p=>p.id===previous)?previous:(papers.find(p=>M.comparableSittings(p,latest))||latest)?.id||'';
 pairChoices();
}
function renderUnitHistory(){
 const analysis=currentAnalysis,unit=$('history-unit').value,container=$('history-groups');
 const filtersAtRender=JSON.stringify(options());
 container.replaceChildren();
 if(!analysis||!unit){$('unit-history-status').textContent='No named units match these filters.';return;}
 const groups=M.unitHistory(analysis.papers,unit);
 const covered=analysis.coverage.filter(year=>year.registered>0).length;
 $('unit-history-status').textContent=covered+' of '+analysis.years.length+' selected years have a registered sitting. Ranges allow for unassigned questions. Each syllabus or format label is shown separately.';
 for(const [index,group] of groups.entries()){
  const details=el('details',undefined,'history-group');details.open=index===0;
  const total=group.rows.length;
  details.append(el('summary',group.syllabus+' · '+total+(total===1?' sitting':' sittings')));
  const summary='Present in '+group.present+' · confirmed absent in '+group.absent+' · uncertain in '+group.uncertain+'.';
  details.append(el('p',summary));
  if(group.pooled){
   const {lower,upper,denominator}=group.pooled;
   const share=rangeText(100*lower/denominator,100*upper/denominator);
   details.append(el('p','Pooled paper share '+share+'% ('+rangeText(lower,upper,0)+' of '+denominator+' MCQs across '+group.pooledSittings+' of '+total+' sittings).'));
  }
  if(group.change){
   const {firstYear,lastYear,lower,upper}=group.change;
   details.append(el('p',firstYear+' to '+lastYear+' change in paper share '+rangeText(lower,upper,1,true)+' percentage points.'));
  }else if(total>1){
   details.append(el('p','A first-to-last comparison needs two distinct years, matching identified format and medium, and usable counts for every sitting in both endpoint years.','quiet'));
  }
  const list=el('ul',undefined,'history-rows');
  for(const row of group.rows){
   const {paper,lower,upper}=row;
   const item=el('li'), description=el('div');
   description.append(el('strong',paper.examYear+' · '+paper.sitting));
   let measure='Unit membership unknown for this sitting.';
   if(lower!==null){
    if(upper===null)measure=lower+' observed · total paper size unknown.';
    else measure=rangeText(lower,upper,0)+' of '+paper.expectedQuestions+' MCQs · '+rangeText(100*lower/paper.expectedQuestions,100*upper/paper.expectedQuestions)+'% of paper.';
   }
   description.append(el('p',measure),el('small',paper.source.review+' · '+(paper.source.basis==='aggregate'?'annual counts only':'question-level references')));
   const source=el('details',undefined,'history-source');
   source.append(el('summary','Source details'),el('p',paper.source.label),el('p',paper.source.locator));
   if(paper.source.sha256)source.append(el('small','SHA-256 '+paper.source.sha256));
   description.append(source);
   item.append(description);
   if(!privateBlocked()&&paper.source.basis==='question-records'&&lower>0){
    const action=el('button','Prepare practice');
    action.type='button';
    action.setAttribute('aria-label','Prepare '+unit+' practice from '+paper.sitting+' ('+paper.examYear+', '+paper.syllabus+')');
    action.addEventListener('click',()=>{
     if(privateBlocked()||pending||analysis!==currentAnalysis||$('history-unit').value!==unit||
        filtersAtRender!==JSON.stringify(options()))return;
     $('packet-sitting').value=paper.id;
     packetUnits();
     $('packet-unit').value=unit;
     buildPacket();
     $('packet-title').focus();
    });
    item.append(action);
   }
   list.append(item);
  }
  details.append(list);
  container.append(details);
 }
}
function historyUnits(analysis){
 pairSittings(analysis);
 const control=$('history-unit'), previous=control.value;
 const units=analysis.units.filter(unit=>!M.heldUnit(unit));
 control.replaceChildren();
 for(const unit of units)control.add(new Option(unit,unit));
 control.value=units.includes(previous)?previous:analysis.ranking.find(row=>!M.heldUnit(row.unit))?.unit||'';
 control.disabled=!units.length;
 renderUnitHistory();
}
function inspect(year,unit){
 if(!currentAnalysis?.units.includes(unit))return;
 const papers=currentAnalysis.papers.filter(p=>p.examYear===year);
 if(!papers.length)return;
 const selection=currentAnalysis;
 lastCell={year,unit};
 $('inspect-title').textContent=unit+' · '+year;
 const box=$('inspector');
 box.replaceChildren();
 for(const p of papers){
  const card=el('article',undefined,'source');
  const n=M.counts(p).get(unit)??(M.complete(p)&&p.unitRegister?.includes(unit)?0:null);
  card.append(el('h3',p.sitting+' · '+p.medium+' · '+p.syllabus));
  card.append(el('p',p.source.review+' / '+p.source.basis+' · '+(n??'Unknown')+' primary-unit MCQs; '+M.observed(p)+' observed of '+(p.expectedQuestions??'unknown')+' expected.'));
  card.append(el('p','Source: '+p.source.label),el('p','Locator: '+p.source.locator),el('p','SHA-256: '+(p.source.sha256||'Not supplied')));
  const rows=p.questions.filter(q=>q.unit===unit);
  if(rows.length){
   const list=el('ol');
   for(const q of rows)list.append(el('li','Q'+q.number+' · '+q.topic+' · '+q.review+' · '+q.locator+' — '+q.rationale));
   card.append(list);
   const mapLink=el('a','Show these positions on the MCQ map');
   mapLink.href='#position-title';
   mapLink.addEventListener('click',event=>{
     if(selection!==currentAnalysis||lastCell?.year!==year||lastCell.unit!==unit){
       event.preventDefault();
       return;
     }
     $('position-paper').value=p.id;
     renderPositionMap(M.heldUnit(unit)?'':unit,rows[0].number);
     $('position-title').focus();
   });
   card.append(mapLink);
  }else{
   card.append(el('p',n===0&&!M.complete(p)?'Zero observed so far. An incomplete mapping can still contain questions in this unit.':n===0?'The complete declared taxonomy establishes zero mapped questions in this unit. There is no question locator to select here.':p.source.basis==='aggregate'?'Aggregate-only summary: individual question locators are not available here. No question references have been invented.':'No classified question in this unit. An incomplete paper cannot establish zero frequency.'));
  }
  box.append(card);
 }
 if(privateBlocked()||M.heldUnit(unit)||!papers.some(p=>p.questions.some(q=>q.unit===unit)))return;
 const action=el('button','Practise exact questions from this cell');
 action.type='button';
 action.addEventListener('click',()=>{
  if(privateBlocked()||pending||selection!==currentAnalysis||lastCell?.year!==year||lastCell.unit!==unit)return;
  $('from').value=String(year);
  $('to').value=String(year);
  $('packet-sitting').value='';
  render();
  $('packet-unit').value=unit;
  buildPacket();
  $('packet-title').focus();
 });
 box.append(action);
}
// Each render owns its own selection. Detached controls must never re-open private data.
let positionView=null;
function clearPositionMap(){
 resetPractice();
 positionView=null;
 $('position-paper').replaceChildren();
 $('position-unit').replaceChildren();
 $('position-grid').replaceChildren();
 $('position-inspector').replaceChildren();
 $('position-summary').textContent='';
 $('position-source').textContent='';
 $('position-map').hidden=true;
}
function sittingVariant(paper){
 return paper.syllabus==='Source format era: old_60_question'?'60-question format':paper.syllabus;
}
function positionSittings(analysis){
 const picker=$('position-paper');
 const previous=picker.value;
 const sittings=[...analysis.papers].sort((a,b)=>b.examYear-a.examYear||a.sitting.localeCompare(b.sitting));
 picker.replaceChildren();
 for(const paper of sittings){
   const basis=paper.source.basis==='aggregate'?' · counts only':'';
   const variant=sittingVariant(paper);
   picker.add(new Option(paper.examYear+' · '+paper.sitting+' · '+variant+basis,paper.id));
 }
 const preferred=sittings.find(p=>p.id===previous)??sittings.find(p=>p.questions.length)??sittings[0];
 picker.value=preferred?.id??'';
 picker.disabled=!preferred;
 $('position-map').hidden=false;
 renderPositionMap();
}
function showAttemptSheet(){
 $('packet-results').dataset.sheetOnly='true';
 $('worksheet-phase').value='attempt';
 prepareWorksheet();
 if($('worksheet-results').hidden)return false;
 $('worksheet-html').focus();
 return true;
}
function clearPositionSheet(){
 if(positionView?.sheet&&exactSelectionCurrent===positionView.sheet)clearPacket();
}
function positionIsCurrent(view){
 return positionView===view&&currentAnalysis===view.analysis&&active===view.dataset&&
   $('position-paper').value===view.paper.id&&$('position-unit').value===view.unit&&
   JSON.stringify(options())===view.filters;
}
function inspectPosition(view,button,row){
 if(!positionIsCurrent(view))return;
 const review=$('packet-review').value;
 if(view.button===button&&view.review===review&&view.blocked===privateBlocked())return;
 clearPositionSheet();
 view.review=review;
 view.blocked=privateBlocked();
 if(view.button){
   view.button.tabIndex=-1;
   view.button.setAttribute('aria-pressed','false');
 }
 view.button=button;
 button.tabIndex=0;
 button.setAttribute('aria-pressed','true');
 const inspector=$('position-inspector');
 const heading=el('h3','Q'+row.number+' · '+(row.state==='missing'?'Missing reference':row.state==='held'?'Unit under review':row.unit));
 inspector.replaceChildren(heading);
 if(row.state==='missing'){
   inspector.append(el('p','No source locator is recorded for this position. Its unit is unknown.'));
   return;
 }
 inspector.append(el('p',row.locator,'position-locator'),el('p','Declared review · '+row.effectiveReview,'quiet'));
 if(row.state==='held'||view.blocked)return;
 if(review!=='any'&&review!==row.effectiveReview){
   inspector.append(el('p','The practice review filter excludes this reference.','quiet'));
   return;
 }
 const action=el('button','Prepare Q'+row.number+' worksheet','private');
 action.type='button';
 action.id='position-practise';
 const isSelected=()=>positionIsCurrent(view)&&view.button===button&&
   $('packet-review').value===review&&Array.from(inspector.children).includes(action);
 action.addEventListener('click',()=>{
   if(!isSelected()||privateBlocked()||pending||readingImport===importRevision)return;
   $('packet-sitting').value=view.paper.id;
   if($('packet-sitting').value!==view.paper.id)return;
   packetUnits();
   $('packet-unit').value=row.unit;
   if($('packet-unit').value!==row.unit)return;
   buildPacket([row.number]);
   if(packet){
     view.sheet=isSelected;
     exactSelectionCurrent=isSelected;
     if(showAttemptSheet())return;
   }
   $('packet-title').focus();
 });
 inspector.append(action);
}
function renderPositionMap(highlight=$('position-unit').value,selectedNumber=null){
 const prefs=timedView&&!privateBlocked()?{count:$('timed-count').value,minutes:$('timed-minutes').value}:null;
 resetPractice();
 clearPositionSheet();
 positionView=null;
 const paper=currentAnalysis?.papers.find(p=>p.id===$('position-paper').value);
 const filter=$('position-unit'),grid=$('position-grid'),summary=$('position-summary');
 const units=[...new Set((paper?.questions??[]).map(q=>q.unit).filter(unit=>!M.heldUnit(unit)))].sort();
 const unit=units.includes(highlight)?highlight:'';
 filter.replaceChildren(new Option('All assigned units',''));
 for(const name of units)filter.add(new Option(name,name));
 filter.value=unit;
 filter.disabled=!units.length;
 grid.replaceChildren();
 $('position-inspector').replaceChildren();
 $('position-source').textContent='';
 $('position-layout').hidden=true;
 if(!paper){
   summary.textContent='No sittings match these filters. Try a different medium or year range.';
   return;
 }
 const map=M.questionPositionMap(paper,unit);
 $('position-source').textContent=paper.medium+' · '+paper.source.label+' · '+paper.source.locator;
 if(map.basis==='aggregate'){
   summary.textContent='This sitting has unit counts only. Original question numbers are unavailable.';
   return;
 }
 const count=map.expected===null
   ?map.recorded+' numbered references. Paper length unknown. Only recorded positions are shown.'
   :map.recorded+' of '+map.expected+' positions recorded · '+map.missing+' missing.';
 const match=unit?' '+map.matching+' recorded for '+unit+'.':'';
 summary.textContent=count+' '+map.held+' awaiting unit review.'+match;
 if(!map.positions.length)return;
 $('position-layout').hidden=false;
 const view={paper,unit,prefs,analysis:currentAnalysis,dataset:active,filters:JSON.stringify(options())};
 positionView=view;
 renderTimed(view);
 const first=map.positions.find(row=>row.number===selectedNumber)??map.positions.find(row=>row.state==='match')??map.positions.find(row=>row.state==='other')??map.positions[0];
 for(const row of map.positions){
   const cell=el('button',String(row.number));
   cell.type='button';
   cell.tabIndex=-1;
   cell.dataset.number=String(row.number);
   cell.dataset.state=row.state;
   const label=row.state==='missing'?'missing reference':row.state==='held'?'unit under review':row.unit;
   cell.setAttribute('aria-label','Q'+row.number+', '+label+(row.state==='match'?', highlighted':''));
   cell.setAttribute('aria-pressed','false');
   cell.addEventListener('click',()=>inspectPosition(view,cell,row));
   grid.append(cell);
   if(row===first)inspectPosition(view,cell,row);
 }
}
$('position-grid').addEventListener('keydown',event=>{
 if(event.target.tagName!=='BUTTON'||event.ctrlKey||event.altKey||event.metaKey)return;
 const grid=$('position-grid');
 const cells=Array.from(grid.children);
 const index=cells.indexOf(event.target);
 const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
 const indices={ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index-columns,ArrowDown:index+columns,Home:0,End:cells.length-1};
 if(!Object.hasOwn(indices,event.key))return;
 event.preventDefault();
 const next=cells[indices[event.key]];
 if(next){next.focus();next.click();}
});
$('position-paper').addEventListener('change',()=>renderPositionMap());
$('position-unit').addEventListener('change',()=>renderPositionMap());
$('packet-review').addEventListener('change',()=>{
 if(positionView?.button)positionView.button.click();
});
// The map describes the source. Practice filters only affect which references can be used.
let timedView=null,timedRun=null;
const timedInputs=['timed-from','timed-to','timed-count','timed-minutes','timed-review'];
const timedRange=(view)=>view.paper.expectedQuestions??Math.max(...view.paper.questions.map(q=>q.number));
function resetPractice(){
 clearRetest();
 discardRun();
 timedView=null;
 $('position-distribution').hidden=true;
 $('position-bands').replaceChildren();
 $('band-unit').textContent='';
 $('band-note').textContent='';
 $('band-detail').open=false;
 $('band-matrix').replaceChildren();
 $('timed-builder').hidden=true;
 $('timed-link').hidden=true;
 for(const id of timedInputs)$(id).value='';
 $('timed-from').max=$('timed-to').max='200';
 $('timed-scope').textContent='';
 $('timed-selection').replaceChildren();
 for(const suffix of ['start','sheet','next-set','prev-set'])$('timed-'+suffix).disabled=true;
}
function rangeLabel(start,end){return 'Q'+start+(start===end?'':'–'+end);}
function renderBands(view){
 const {paper,unit}=view;
 const {bands}=M.positionBands(paper,unit||null);
 $('position-distribution').hidden=false;
 $('band-unit').textContent=unit||'All assigned units';
 $('band-detail').hidden=!bands.length;
 if(!bands.length){
   $('band-note').textContent=paper.expectedQuestions===null?
     'Paper length unknown. Only recorded numbers can be selected. There is no reliable early, middle or late split.':
     'At least three positions are needed to compare thirds.';
   return;
 }
 const labels={early:'Early',middle:'Middle',late:'Late'};
 for(const b of bands){
   const card=el('article',undefined,'band');
   card.dataset.band=b.key;
   const range=rangeLabel(b.start,b.end);
   const heading=el('h4',labels[b.key]+' · '+range);
   const size=b.end-b.start+1;
   const count=el('div',undefined,'band-count');
   count.append(el('strong',String(b.matching)),el('span',(unit?'matching':'assigned')+' of '+size+' positions'));
   const meter=el('progress');
   meter.max=size;meter.value=b.matching;
   meter.setAttribute('aria-label',labels[b.key]+' observed '+(unit||'assigned questions'));
   card.append(heading,count,meter,el('p',b.assigned+' assigned · '+b.held+' held · '+b.missing+' missing','quiet'));
   if(!privateBlocked()){
     const action=el('button','Choose '+range,'private');
     action.type='button';
     action.addEventListener('click',()=>{
       if(!positionIsCurrent(view)||view!==timedView||privateBlocked()||timedRun)return;
       setTimedRange(view,b.start,b.end);
       $('timed-title').focus();
     });
     card.append(action);
   }
   $('position-bands').append(card);
 }
 $('band-note').textContent='Thirds use original question numbers. Extra positions go to earlier thirds. Counts show recorded labels only. Gaps and held units can hide matches. Position does not establish difficulty.';
 const table=el('table'),head=el('thead'),row=el('tr');
 table.append(el('caption','Recorded references by unit. A dash means none observed in that range.'));
 for(const text of ['Unit',...bands.map(b=>labels[b.key]),'Total']){
   const th=el('th',text);th.scope='col';row.append(th);
 }
 head.append(row);
 const body=el('tbody'),totals=new Map();
 for(const q of paper.questions){
   if(M.heldUnit(q.unit))continue;
   const index=bands.findIndex(b=>q.number>=b.start&&q.number<=b.end);
   if(!totals.has(q.unit))totals.set(q.unit,[0,0,0]);
   totals.get(q.unit)[index]++;
 }
 for(const [name,values] of [...totals].sort(([a],[b])=>a.localeCompare(b))){
   const tr=el('tr'),th=el('th',name);
   th.scope='row';tr.append(th);
   if(name===unit)tr.classList.add('band-chosen');
   for(const n of [...values,values.reduce((a,b)=>a+b,0)])tr.append(el('td',n?String(n):'—'));
   body.append(tr);
 }
 table.append(head,body);
 $('band-matrix').replaceChildren(table);
}
function renderTimed(view){
 renderBands(view);
 if(privateBlocked()||!view.paper.questions.length)return;
 timedView=view;
 $('timed-builder').hidden=false;
 $('timed-link').hidden=false;
 $('timed-scope').textContent=M.SUBJECTS[view.paper.subject].name+' · '+view.paper.examYear+' · '+view.paper.medium+' · '+(view.unit||'All assigned units')+'. Uses the map selection and the packet review filter.';
 const prefs=view.prefs;
 $('timed-count').value=prefs?.count??'5';
 $('timed-minutes').value=prefs?.minutes??'10';
 $('timed-review').value=$('packet-review').value;
 const limit=timedRange(view);
 $('timed-from').max=$('timed-to').max=String(limit);
 setTimedRange(view,1,limit);
}
function setTimedRange(view,from,to){
 $('timed-from').value=String(from);
 $('timed-to').value=String(to);
 view.offset=0;
 refreshTimed();
}
function timedSignature(){
 return JSON.stringify([...timedInputs.map(id=>$(id).value),$('packet-review').value]);
}
function timedReady(view){
 return view&&view===timedView&&positionIsCurrent(view)&&!privateBlocked()&&
   !pending&&readingImport!==importRevision&&$('timed-review').value===$('packet-review').value;
}
function readTarget(view){
 const settings={unit:view.unit||null,review:$('timed-review').value,count:Number($('timed-count').value),minutes:Number($('timed-minutes').value)};
 const from=Number($('timed-from').value),to=Number($('timed-to').value);
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||from>to||to>timedRange(view))
   throw Error('Enter a whole-number range from 1 to '+timedRange(view)+', with the lower number first.');
 if(!Number.isInteger(settings.count)||settings.count<1||settings.count>20)
   throw Error('Choose between 1 and 20 questions per set.');
 if(!Number.isInteger(settings.minutes)||settings.minutes<5||settings.minutes>120)
   throw Error('Choose a whole number of minutes from 5 to 120.');
 const {eligible,numbers}=M.timedSelection(view.paper,{unit:settings.unit,review:settings.review,count:settings.count,from,to,offset:view.offset});
 return {eligible,numbers,settings};
}
function refreshTimed(){
 const view=timedView;
 const preview=$('timed-selection');
 preview.replaceChildren();
 for(const suffix of ['start','sheet','next-set','prev-set'])$('timed-'+suffix).disabled=true;
 if(!view)return;
 view.choice=null;
 if(!timedReady(view))return;
 try{
   const {eligible,numbers,settings}=readTarget(view);
   if(!numbers.length){
     preview.textContent='No eligible references in this range. Try a wider range, another unit or a different review filter.';
     return;
   }
   const last=view.offset+numbers.length;
   const pace=settings.minutes*60/numbers.length;
   const detail=el('span','Set '+(1+view.offset/settings.count)+' of '+Math.ceil(eligible.length/settings.count)+' · '+numbers.length+' of '+eligible.length+' eligible · about '+Math.round(pace)+' s per question');
   preview.append(detail,el('strong',numbers.map(n=>'Q'+n).join('  ·  ')));
   view.choice={signature:timedSignature(),numbers,settings};
   $('timed-next-set').disabled=last>=eligible.length;
   $('timed-prev-set').disabled=view.offset===0;
   $('timed-start').disabled=$('timed-sheet').disabled=false;
 }catch(error){preview.textContent=error.message;}
}
function shiftSet(direction){
 const view=timedView;
 if(timedRun||!timedReady(view)||!view.choice||view.choice.signature!==timedSignature())return;
 const offset=view.offset+direction*view.choice.settings.count;
 if(offset<0||offset>=readTarget(view).eligible.length)return;
 view.offset=offset;
 refreshTimed();
}
for(const id of timedInputs){
 for(const event of (id==='timed-review'?['change']:['input','change']))$(id).addEventListener(event,()=>{
   if(!timedView||timedRun||privateBlocked())return;
   if(id==='timed-review'){
     $('packet-review').value=$(id).value;
     $('packet-review').dispatchEvent(new Event('change'));
     return;
   }
   timedView.offset=0;
   refreshTimed();
 });
}
$('packet-review').addEventListener('change',()=>{
 if(!timedView||timedRun)return;
 $('timed-review').value=$('packet-review').value;
 timedView.offset=0;refreshTimed();
});
$('timed-reset').addEventListener('click',()=>{
 if(timedReady(timedView)&&!timedRun)setTimedRange(timedView,1,timedRange(timedView));
});
$('timed-prev-set').addEventListener('click',()=>shiftSet(-1));
$('timed-next-set').addEventListener('click',()=>shiftSet(1));
function useTimed(start){
 const view=timedView;
 if(timedRun||!timedReady(view)||!view.choice||view.choice.signature!==timedSignature())return;
 try{
   const {settings,numbers}=readTarget(view);
   if(!numbers.length||JSON.stringify(numbers)!==JSON.stringify(view.choice.numbers))return;
   const target=M.practicePacket(active,options(),settings,view.paper.id,numbers);
   if(start)startRun(view,target);
   else download('private-paper-timed-worksheet.html',M.packetWorksheetHTML(target,'attempt'),'text/html;charset=utf-8');
 }catch(error){
   discardRun();
   $('timed-selection').textContent=error.message;
 }
}
$('timed-start').addEventListener('click',()=>useTimed(true));
$('timed-sheet').addEventListener('click',()=>useTimed(false));
// Answers stay on paper. No response, elapsed time or self-mark is persisted.
let waitingForBundle=false;
// A retest file carries references only. It never supplies question text, answers or marks.
// The checksum detects changed bytes and source drift. It does not authenticate a learner.
const retestSchema='powerhouse-retest-v1';
let retestPreview=null,retestRevision=0,archiveReady=false;
function retestAvailable(){
 return Boolean(active&&(active===bundled||waitingForBundle)&&!privateData&&!privateBlocked()&&!pending&&readingImport!==importRevision);
}
function clearRetest(message=''){
 retestRevision++;
 retestPreview=null;
 $('retest-file').value='';
 $('retest-browse').textContent='Choose retest file (.json)';
 $('retest-minutes').value='';
 $('retest-file').disabled=!archiveReady||!retestAvailable();
 $('retest-status').textContent=!archiveReady&&retestAvailable()?'Loading paper references…':message;
 $('retest-controls').hidden=true;
 $('retest-start').disabled=true;
 $('retest-start').textContent='Start retest';
 $('retest-panel').hidden=$('retest-link').hidden=!retestAvailable();
}
function retestPhase(at,now){
 const hours=(now-at)/3600000;
 if(hours<0)return 'Check device clock';
 return hours<24?'Early practice':hours<=72?'In-window retest':'Late practice';
}
function retestSource(data){
 if(!data||data.schema!==retestSchema||typeof data.paperId!=='string'||!Array.isArray(data.numbers)||
    data.numbers.length<1||data.numbers.length>20||!Number.isSafeInteger(data.minutes)||data.minutes<5||data.minutes>120||
    !Number.isSafeInteger(data.repairedAt)||data.repairedAt<=0||data.repairedAt>Date.now()||
    data.numbers.some((n,i)=>!Number.isInteger(n)||n<1||n>200||(i>0&&n<=data.numbers[i-1])))throw Error('Invalid retest');
 const paper=active.papers.find(p=>p.id===data.paperId);
 if(!paper||paper.source.basis!=='question-records')throw Error('Unavailable sitting');
 const filters={subject:paper.subject,medium:paper.medium,syllabus:paper.syllabus,from:paper.examYear,to:paper.examYear,reviewedOnly:false};
 const settings={unit:null,review:'any',count:data.numbers.length,minutes:data.minutes};
 const packet=M.practicePacket(active,filters,settings,paper.id,data.numbers);
 return {paper,filters,settings,packet};
}
async function retestDigest(data,source){
 const p=source.paper;
 const metadata=[data.schema,data.paperId,data.numbers,data.repairedAt,data.minutes,
   p.subject,p.examYear,p.sitting,p.medium,p.syllabus,p.expectedQuestions,p.source.label,p.source.locator,p.source.sha256,p.source.review,
   source.packet.questions.map(q=>[q.number,q.questionLocator,q.unit,q.questionReview,q.effectiveReview])];
 const bytes=new TextEncoder().encode(JSON.stringify(metadata));
 const result=await window.crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('');
}
function offerRetest(run,key,numbers,controls,note,valid){
 if(!run.repairs.has(key))return;
 if(privateData)return;
 const save=el('button','Save retest file');
 save.type='button';
 save.dataset.retestSave=key;
 save.setAttribute('aria-label','Save private retest file for '+numbers.map(n=>'Q'+n).join(', '));
 const status=el('span');
 status.setAttribute('role','status');
 const at=run.repairs.get(key);
 const current=()=>valid()&&retestAvailable()&&run.repairs.get(key)===at;
 save.addEventListener('click',async()=>{
   if(save.disabled||!current())return;
   save.disabled=true;
   try{
     const minutes=Math.max(5,Math.ceil(run.choice.settings.minutes*numbers.length/run.questions.length));
     const data={schema:retestSchema,paperId:run.view.paper.id,numbers,repairedAt:at,minutes};
     const digest=await retestDigest(data,retestSource(data));
     if(!current())return;
     download('private-paper-retest.json',JSON.stringify({...data,digest}));
     status.textContent=' Download requested. Keep this file private. Open it under Return to a saved retest.';
   }catch{
     if(current())status.textContent=' Could not create the file. Download your review before closing.';
   }finally{save.disabled=false;}
 });
 controls.append(save);
 note.append(status);
}
function updateRetestPreview(){
 const item=retestPreview;
 if(!item)return;
 const {paper,data}=item;
 const phase=retestPhase(data.repairedAt,Date.now());
 const minutes=Number($('retest-minutes').value);
 const valid=Number.isInteger(minutes)&&minutes>=5&&minutes<=120;
 $('retest-browse').textContent='Choose another retest file';
 const status=$('retest-status');
 status.replaceChildren(el('strong',phase+' · '+data.numbers.map(n=>'Q'+n).join(', ')),
   el('span',M.SUBJECTS[paper.subject].name+' · '+paper.examYear+' · '+paper.medium+' · '+paper.sitting),
   el('span',sittingVariant(paper)+' · '+paper.id,'quiet'),
   el('span',repairWindow(data.repairedAt),'retest-window'));
 if(!valid)status.append(el('span','Choose a whole number of minutes between 5 and 120.'));
 $('retest-start').textContent=phase==='Early practice'?'Start early practice':phase==='Late practice'?'Start late practice':'Start retest';
 $('retest-start').disabled=!valid||phase==='Check device clock';
}
$('retest-file').addEventListener('change',async()=>{
 const file=$('retest-file').files?.[0];
 clearRetest();
 if(!file||timedRun||!archiveReady||!retestAvailable())return;
 const version=retestRevision,revision=importRevision,dataset=active;
 const current=()=>version===retestRevision&&revision===importRevision&&dataset===active&&!timedRun&&retestAvailable();
 $('retest-status').textContent='Checking this file against the bundled paper…';
 try{
   if(!Number.isInteger(file.size)||file.size<1||file.size>4096)throw Error('File size');
   const raw=await file.text();
   if(!current())return;
   const parsed=JSON.parse(raw);
   const {schema,paperId,numbers,repairedAt,minutes,digest}=parsed;
   const data={schema,paperId,numbers,repairedAt,minutes};
   if(typeof digest!=='string'||!/^([a-f0-9]{64})$/.test(digest)||JSON.stringify({...data,digest})!==raw.trim())throw Error('File format');
   const source=retestSource(data);
   const expected=await retestDigest(data,source);
   if(!current())return;
   if(digest!==expected)throw Error('Changed references');
   retestPreview={data,paper:source.paper,current};
   $('retest-controls').hidden=false;
   $('retest-minutes').value=String(data.minutes);
   updateRetestPreview();
 }catch{
   if(current())clearRetest('Cannot open this retest. Keep the original file. Check the device clock and use an unchanged retest file with the matching bundled paper.');
 }
});
$('retest-clear').addEventListener('click',()=>{clearRetest();$('retest-file').focus();});
for(const event of ['input','change'])$('retest-minutes').addEventListener(event,updateRetestPreview);
window.addEventListener('focus',updateRetestPreview);
$('retest-start').addEventListener('click',()=>{
 const item=retestPreview;
 if(!item||!item.current())return;
 updateRetestPreview();
 if($('retest-start').disabled)return;
 try{
   const {paper,filters,settings,packet}=retestSource({...item.data,minutes:Number($('retest-minutes').value)});
   const choice={settings,numbers:item.data.numbers};
   startRun({paper,dataset:active,retestFilters:filters,choice,retestAt:item.data.repairedAt},packet);
 }catch{
   clearRetest('Cannot open this retest. The original file is unchanged.');
 }
});
// The timing label is fixed at start. Only the student can confirm independent reasoning.
function retestDecision(run){
 const entries=run.entries;
 if(entries.length!==run.questions.length||entries.some(e=>e.state==='blank'))return 'Incomplete. Retry the unanswered questions closed-book.';
 if(entries.some(e=>e.mark==='unmarked'))return 'Mark every written answer from a verified key before judging the result.';
 if(entries.some(e=>e.mark==='missed'))return 'Repair the first missed step and test it again on another question.';
 if(entries.some(e=>e.state==='guessed'))return 'Correct guesses need an unaided explanation and a different question.';
 if(run.watch37&&entries.some(e=>e.aid37==='help'))return 'Help was used in this set. Keep the mark and try a fresh unaided answer.';
 if(!run.independent)return 'Check each explanation without cues before treating this as independent work.';
 if(entries.some((_,i)=>stepSeconds(run,i)>run.limit/1000/run.questions.length))return 'Correct and self-reported independent. Recheck the slower steps under time pressure.';
 return run.phase==='In-window retest'?'All answers correct and self-reported independent in the retest window. Check transfer on an unfamiliar question.':
   'Correct and self-reported independent. This attempt was outside the 24–72 hour window.';
}
function independentEligible(run){
 return run.entries.length===run.questions.length&&run.entries.every(e=>e.state==='answered'&&e.mark==='correct');
}
function showRetestOutcome(run){
 if(!run.phase)return;
 const box=$('retest-outcome');
 const label=el('label'),check=el('input'),decision=el('strong',retestDecision(run));
 check.type='checkbox';
 check.checked=false;
 check.dataset.retestEvidence='reasoning';
 check.disabled=!independentEligible(run)||run.entries.some(e=>e.aid37==='help');
 decision.setAttribute('role','status');
 check.addEventListener('change',()=>{
   if(!runValid(run)||!run.done||run.evidenceControl!==check)return;
   if(!independentEligible(run)||check.disabled){check.checked=false;return;}
   run.independent=check.checked;
   decision.textContent=retestDecision(run);
 });
 run.evidenceControl=check;
 label.append(check,el('span','I explained every answer closed-book and checked against a verified key.'));
 box.replaceChildren(el('h3',run.phase),el('p',repairWindow(run.view.retestAt),'quiet'),label,decision,
   el('p','This whole-set reflection does not change individual evidence. Only the timed declaration and each checked mark count towards closed-book retests.','quiet'));
}
function stopClock(run){
 if(run?.ticker!=null){clearInterval(run.ticker);run.ticker=null;}
}
function discardRun(){
 const remeasure=Boolean(timedRun);
 clearEntry37();
 timedRun?.input37?.clear();
 clearPoints36(timedRun);
 clearWhy36();
 timedRun?.evidence36?.clear();
 clearWriting36(timedRun);
 timedRun?.text36?.clear();
 $('writing-status36').textContent='';
 stopYear(timedRun);
 stopClock(timedRun);
 if(timedRun?.m33){
  for(const item of timedRun.m33.items){
   for(const input of [item.source,item.error,item.repair,item.retry])input.value='';
   item.checked.checked=false;
  }
  timedRun.m33=null;
 }
 timedRun=null;reader34(null);$('answer34').value='';$('confidence34').value='unknown';$('save-status').textContent='';
 const session=$('timed-session');
 if(session.open)session.close();
 for(const id of ['paper','progress','question','clock','outcome','summary','rows','repair'])$('timed-'+id).replaceChildren();
 $('repair-analysis').replaceChildren();
 $('retest-outcome').replaceChildren();
 $('timed-meter').value=0;
 $('timed-meter').max=1;
 $('timed-running').hidden=true;
 $('timed-results').hidden=true;
 $('timed-heading').textContent='Timed practice';
 $('timed-report').disabled=true;
 $('timed-retry').disabled=true;
 $('timed-retry-note').textContent='';
 if(typeof refreshDesk38==='function')refreshDesk38();
 if(typeof updatePhysics38==='function')updatePhysics38();
 if(remeasure&&ready34()&&comparisonPanel47?.open)mountChange47();
}
function runValid(run){
 if(!run||run!==timedRun)return false;
 const validView=(run.phase||run.view.focused34)?retestAvailable()&&run.view.dataset===active:
   timedReady(run.view)&&run.choice.signature===timedSignature();
 if(!validView||run.revision!==importRevision||run.choice!==run.view.choice||!$('timed-session').open){
   discardRun();
   return false;
 }
 return true;
}
function clockText(seconds){
 const pair=n=>String(n).padStart(2,'0');
 return pair(Math.floor(seconds/60))+':'+pair(seconds%60);
}
function runTime(run){
 // Recompute from the start after a suspended tab or a slow interval. A backwards clock cannot add time.
 run.elapsed=Math.min(run.limit,Math.max(run.elapsed,Date.now()-run.start,performance.now()-run.origin));
 return run.elapsed;
}
function updateClock(run){
 if(!runValid(run)||run.done)return false;
 const remaining=run.limit-runTime(run);
 if(remaining<=0){endRun(run,'Time expired');return false;}
 $('timed-meter').value=remaining;
 $('timed-clock').textContent=clockText(Math.ceil(remaining/1000));
 return true;
}
function localClock(ms){
 return new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
// Paper II responses stay in the current timed run and private Markdown only.
function writing36(run){
 return !!(run&&run.view.paper.manual34&&run.view.paper.second&&run.view.paper.medium==='English'&&run.view.paper.examYear<=2025);
}
function textStatus36(entry){
 if(!entry)return 'Unrecorded draft';
 if(entry.state==='blank')return 'Draft only · recorded blank';
 return entry.state==='guessed'?'Recorded guess':'Recorded answer';
}
function writtenSection36(run,i){
 const q=run.questions[i],draft=run.text36?.get(q.number);
 if(!writing36(run)||!draft?.trim())return [];
 return ['### Written work · Q'+q.number+' · '+textStatus36(run.entries[i]),'',M.worksheetBlock(draft),''];
}
function clearWriting36(run){
 const slot=$('writing36');
 for(const node of slot.querySelectorAll?.('textarea')||[])node.value='';
 slot.hidden=true;slot.replaceChildren();
 if(run?.done)return;
}
function endWriting36(run){
 clearWriting36(run);
 if(!writing36(run))return;
 const count=[...(run.text36?.values()||[])].filter(s=>s.trim()).length;
 if(count)$('writing-status36').textContent=count+' written '+(count===1?'response':'responses')+' retained for this review. Save the private Markdown to keep the words, including any unrecorded draft. History saves results only.';
}
function prompt36(run){
 clearWriting36(run);
 if(!writing36(run)||run.done)return;
 if(!run.text36)run.text36=new Map();
 const slot=$('writing36'),number=run.questions[run.entries.length].number;
 const copy=text36('response',run.text36.get(number)||'',12000);
 copy.rows=5;copy.autocapitalize='off';copy.setAttribute('autocorrect','off');
 const hint=el('span',undefined,'quiet'),status=el('p',undefined,'quiet');
 const save=button36('Download draft (.md)','draft');
 status.setAttribute('role','status');
 const line=el('div',undefined,'p36-toolbar');
 line.append(hint,save);
 const help=el('p','Optional. Write here or on paper. Use paper for diagrams. Record an outcome before time runs out. A draft alone earns no completion credit.','quiet');
 slot.append(field36('Your answer · Q'+number,copy),line,help,status);slot.hidden=false;
 const valid=()=>run===timedRun&&!run.done&&slot.contains(copy)&&run.questions[run.entries.length]?.number===number&&ready34();
 function refresh(){
  const words=copy.value.trim().split(/\s+/u).filter(Boolean).length;
  hint.textContent=words+' '+(words===1?'word':'words')+' · '+copy.value.length+' / 12,000 characters';
  save.disabled=![...run.text36.values()].some(v=>v.trim());
 }
 copy.addEventListener('input',()=>{
  if(!valid()||!updateClock(run)){copy.value='';return;}
  run.text36.set(number,copy.value.slice(0,12000));
  refresh();status.textContent='';
 });
 save.addEventListener('click',()=>{
  if(!valid()||save.disabled||!updateClock(run))return;
  const p=run.view.paper;
  const lines=['# Private Paper II draft','',M.SUBJECTS[p.subject].name+' · '+p.examYear+' · Paper II','',
    'In progress. Only written text is included. This does not save the timer, mark an attempt or complete a question.',''];
  run.questions.forEach((q,i)=>lines.push(...writtenSection36(run,i)));
  download('private-paper-written-draft.md',lines.join('\n'),'text/markdown;charset=utf-8');
  status.textContent='Private draft download requested. Check the file before closing. The clock is still running.';
 });
 refresh();
}
function writtenReview36(run,i,node){
 const text=run.text36?.get(run.questions[i].number);
 if(!writing36(run)||!text?.trim())return;
 const details=el('details',undefined,'p36 p36-words');
 details.append(el('summary',textStatus36(run.entries[i])+' · show text'),el('p',text));
 node.append(details);
}
function positionRead36(run,pane,controls,status,page,load){
 const jump=el('select');
 jump.setAttribute('aria-label','Page in the open document');
 jump.dataset.field36='page';
 const wrap=field36('Go to page',jump);
 wrap.hidden=true;wrap.className='p36-page';
 let activeKind=null,total=0;
 jump.addEventListener('change',()=>{
  const n=Number(jump.value);
  if(run!==timedRun||!wrap.isConnected||jump.disabled||!activeKind||!Number.isInteger(n)||n<1||n>total)return;
  load(activeKind,n);
 });
 controls.append(wrap);status.setAttribute('role','status');
 page.tabIndex=0;page.setAttribute('role','region');page.setAttribute('aria-label','Document page, scroll or zoom');
 return {
  reset(){jump.disabled=true;wrap.hidden=true;},
  show(kind,n,pages){
   if(!Number.isInteger(pages)||pages<1||pages>500||n>pages)return;
   if(activeKind!==kind||total!==pages){
    jump.replaceChildren(...Array.from({length:pages},(_,i)=>new Option(String(i+1)+' / '+pages,String(i+1))));
   }
   total=pages;activeKind=kind;
   jump.value=String(n);jump.disabled=false;wrap.hidden=pages<=1;
   if(!run.lastPage36)run.lastPage36={};
   run.lastPage36[kind]=n;
  }
 };
}

function clearWhy36(){
 for(const id of ['why36','reason36']){
  const slot=$(id);
  for(const input of slot.querySelectorAll?.('textarea')||[])input.value='';
  slot.hidden=true;slot.replaceChildren();
 }
}
function questionWhy36(run){
 clearWhy36();
 if(!run.view.origin36||run.done)return;
 if(!run.evidence36)run.evidence36=new Map();
 const slot=$('why36'),n=run.questions[run.entries.length].number;
 const r=run.evidence36.get(n)||{why:'',change:'',checked:false};
 run.evidence36.set(n,r);
 const fields=el('div',undefined,'p36-pair');
 for(const [k,label] of [['why','Which principle explains your choice?'],['change','What changed here and how did you adapt?']]){
  const input=text36(k,r[k],300);
  input.addEventListener('input',()=>{
   if(run!==timedRun||run.done||!slot.contains(input)||!ready34()||!updateClock(run)){input.value='';return;}
   r[k]=input.value.slice(0,300);
  });
  fields.append(field36(label,input));
 }
 slot.append(el('strong','Fresh-year check · Q'+n),el('p','Optional. Explain from memory before marking. The clock keeps running. Missing explanations leave transfer unconfirmed.','quiet'),fields);
 slot.hidden=false;
}
function whyReview36(run){
 clearWhy36();
 if(!run.view.origin36||!run.done)return;
 const slot=$('reason36');slot.hidden=false;
 slot.append(el('h3','Check your reasoning'),el('p','A shared unit can contain different principles. Use the exact question and scheme. Your original retest stays separate. Explanations are included only in the private Markdown.','quiet'));
 for(const [i,q] of run.questions.entries()){
  const e=run.entries[i],r=run.evidence36?.get(q.number);
  const result=transferResult36(e,r);
  const row=el('section',undefined,'p36-card'),hint=el('p',result.label,'p36-verdict');
  hint.setAttribute('role','status');
  row.append(el('strong','Q'+q.number),hint);
  if(r?.why||r?.change)row.append(el('p','Principle · '+(r.why||'No explanation recorded')),el('p','Change · '+(r.change||'No change recorded')));
  if(result.eligible){
   const input=el('input');input.type='checkbox';input.checked=!!r.checked;input.dataset.field36='reason-check';
   const label=field36('I checked the exact key and used the same principle independently under a changed condition.',input);
   label.className='p36-check';row.append(label);
   input.addEventListener('change',()=>{
    if(!input.isConnected||!runValid(run)||!run.done||!ready34()||!transferResult36(e,r).eligible)return;
    r.checked=input.checked;
    hint.textContent=transferResult36(e,r).label;
   });
  }
  slot.append(row);
 }
}
function whyReport36(run){
 if(!run.view.origin36)return [];
 const lines=['## Cross-year reasoning','',M.worksheetBlock(run.view.origin36),'','Learner reports only. Separate from delayed checks.',''];
 for(const [i,q] of run.questions.entries()){
  const r=run.evidence36?.get(q.number);
  lines.push('Q'+q.number+' · '+transferResult36(run.entries[i],r).label,'');
  for(const [k,label] of [['why','Principle'],['change','Adaptation']])if(r?.[k])lines.push(label,'',M.worksheetBlock(r[k]),'');
 }
 return lines;
}

function currentPrompt(run){
 prompt36(run);
 questionWhy36(run);
 prompt37(run);
 $('answer34').value='';$('confidence34').value='unknown';
 const i=run.entries.length,q=run.questions[i];
 $('timed-progress').textContent='Question '+(i+1)+' of '+run.questions.length+' · Stop at '+localClock(run.start+run.limit);
 $('timed-question').replaceChildren(el('h3','Original Q'+q.number),el('p',q.questionLocator));
 $('timed-undo').disabled=i===0;
 $('answer34').disabled=!!run.view.paper.second;
}
function startRun(view,target){if(physicsBusy42?.()){status('Resume and finish your existing Physics practice before starting a second timer.');return;}
 const session=$('timed-session');
 if(session.open)return;
 ++revision36;
 $('points-confirm36').replaceChildren();$('points-state36').textContent='';
 const questions=target.questions.map(q=>({number:q.number,questionLocator:q.questionLocator}));
 const run={view,choice:view.choice,revision:importRevision,questions,entries:[],limit:target.selection.minutes*60000,
   start:Date.now(),origin:performance.now(),elapsed:0,done:false};
 clearRetest();
 run.phase=view.retestAt?retestPhase(view.retestAt,run.start):null;
 prepare37(run);
 timedRun=run;if(updatePhysics38)updatePhysics38();reader34(run);
 $('timed-paper').textContent=(run.phase?run.phase+' · ':'')+M.SUBJECTS[view.paper.subject].name+' · '+view.paper.examYear+' · '+view.paper.medium+' · '+view.paper.sitting+' · '+sittingVariant(view.paper)+' · '+view.paper.id;
 $('timed-meter').max=run.limit;
 $('timed-results').hidden=true;
 $('timed-running').hidden=false;
 $('timed-report').disabled=true;
 currentPrompt(run);
 session.showModal();
 $('timed-heading').focus();
 if(updateClock(run))run.ticker=setInterval(()=>updateClock(run),250);
}
function recordStep(state){
 const run=timedRun;
 if(!updateClock(run))return;
 const aid37=state==='blank'?'unknown':run.input37?.get(run.questions[run.entries.length].number)||'unknown';
 run.entries.push({state,aid37,key37:false,end:run.elapsed,mark:'unmarked',answer:state==='blank'?'':$('answer34').value,confidence:state==='blank'?'unknown':$('confidence34').value});
 if(run.entries.length===run.questions.length)endRun(run,'End of set');
 else currentPrompt(run);
}
for(const state of ['answered','guessed','blank'])$('timed-'+state).addEventListener('click',event=>{
 if(!(event.detail>1))recordStep(state);
});
$('timed-undo').addEventListener('click',()=>{
 const run=timedRun;
 if(!updateClock(run)||!run.entries.length)return;
 const previous=run.entries.pop();
 currentPrompt(run);
 if(previous&&previous.state!=='blank'){
  $('answer34').value=previous.answer||'';
  $('confidence34').value=previous.confidence||'unknown';
 }
});
$('timed-finish').addEventListener('click',()=>{
 const run=timedRun;
 if(updateClock(run))endRun(run,'Finished early');
});
window.addEventListener('focus',()=>updateClock(timedRun));
document.addEventListener?.('visibilitychange',()=>updateClock(timedRun));
function stepSeconds(run,i){
 return Math.max(0,(run.entries[i].end-(run.entries[i-1]?.end??0))/1000);
}
function describeStep(run,i){
 const entry=run.entries[i];
 if(!entry)return 'Unrecorded';
 return (entry.state==='blank'?'Left blank':entry.state==='guessed'?'Guessed':'Answered')+' · '+stepSeconds(run,i).toFixed(1)+' s';
}
function reviewStats(run){
 const count=state=>run.entries.filter(e=>e.state===state).length;
 const markedAs=mark=>run.entries.filter(e=>e.state!=='blank'&&e.mark===mark).length;
 const flagged=run.entries.flatMap((e,i)=>e.state==='guessed'&&e.mark==='correct'?['Q'+run.questions[i].number]:[]);
 const pace=run.limit/run.questions.length/1000;
 const slow=run.entries.flatMap((e,i)=>stepSeconds(run,i)>pace?['Q'+run.questions[i].number]:[]);
 const totals=markedAs('correct')+' correct · '+markedAs('missed')+' missed · '+markedAs('unmarked')+' unmarked · '+count('blank')+' blank · '+(run.questions.length-run.entries.length)+' unrecorded';
 const guesses=count('guessed')+' guessed'+(flagged.length?' · Correct guesses to recheck: '+flagged.join(', '):'');
 const timing='Over the planned average of '+pace.toFixed(1)+' s: '+(slow.join(', ')||'none recorded');
 const first=run.entries.findIndex(e=>e.mark==='missed');
 let next='Keep unverified results open. Mark from your written answers and a verified key.';
 if(first>=0)next='Start with Q'+run.questions[first].number+', the first recorded miss. Identify the first wrong step, repair it and retry closed-book.';
 else if(flagged.length)next='Explain '+flagged[0]+' closed-book. A correct guess needs a fresh transfer question.';
 else if(!run.entries.some(e=>e.state!=='blank'))next='No answers were recorded. Attempt the original questions on paper before marking.';
 else if(!markedAs('unmarked'))next=count('blank')||run.entries.length<run.questions.length?'Return to blank and unrecorded questions separately.':'Check your reasoning on a different, unseen question.';
 return {totals,guesses,timing,next};
}
function retryNumbers(run){
 return run.entries.flatMap((entry,i)=>entry.state==='guessed'||entry.state==='blank'||entry.mark==='missed'?[run.questions[i].number]:[]);
}
// Review only the original positions in this set. Correct guesses and pace flags overlap outcomes.
const repairFamilies=[
 ['K','Knowledge','Write the missing fact from memory and check the exact wording.'],
 ['C','Concept','Explain why the tempting alternative fails, then change one condition.'],
 ['R','Retrieval','Hide the cue and retrieve the rule before looking at the options.'],
 ['M','Method / calculation','Redo the first faulty step and check the units independently.'],
 ['P','Presentation / wording','Rewrite the answer using the required term, sign or unit.'],
 ['T','Timing / selection','Choose a move-on point and retry under the same time limit.'],
 ['A','Attention / misreading','Underline the decisive qualifier and restate what is asked.'],
 ['G','Unsupported guess','Cover the options and justify the answer before choosing.']
];
function positionReview(run){
 if(run.view.paper.manual34)return [];
 const pace=run.limit/run.questions.length/1000;
 return M.positionBands(run.view.paper).bands.flatMap(({key,start,end})=>{
   const indices=run.questions.flatMap(({number},i)=>number>=start&&number<=end?[i]:[]);
   if(!indices.length)return [];
   const count=predicate=>indices.filter(i=>predicate(run.entries[i],i)).length;
   const outcomes=['correct','missed','unmarked'].map(mark=>count(e=>e&&e.state!=='blank'&&e.mark===mark)+' '+mark);
   outcomes.push(count(e=>e?.state==='blank')+' blank',count(e=>!e)+' unrecorded');
   const flags=count(e=>e?.state==='guessed')+' guessed · '+count((e,i)=>e&&stepSeconds(run,i)>pace)+' over pace';
   return [{heading:key[0].toUpperCase()+key.slice(1)+' · Q'+start+'–'+end+' · '+indices.length+' selected',
     outcomes:outcomes.join(' · '),flags}];
 });
}
const noPositions='Original thirds unavailable for this paper. Use the individual question numbers above.';
const positionNote='Selected questions only. Guess and pace flags can overlap any recorded result. Pace uses the planned average.';
const repairNote='After repair, retry closed-book. Then use a different question. On the delayed retest, check both the answer and your reasoning against a verified source.';
function repairGroups(run){
 return repairFamilies.flatMap(([key,label,action])=>{
   const numbers=run.entries.flatMap((entry,i)=>entry.family===key?[run.questions[i].number]:[]);
   if(!numbers.length)return [];
   const title=key+' · '+label+(numbers.length>1?' · Repeated in this set':'');
   const refs=numbers.map(n=>'Q'+n).join(', ');
   return [{key,title,refs,numbers,action}];
 });
}
function repairWindow(at){
 if(at===undefined)return 'Repair unconfirmed. No retest window yet.';
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const after=hours=>fmt.format(at+hours*3600000);
 return 'Repair confirmed '+after(0)+'. Retest 24–72 h later, '+after(24)+' to '+after(72)+' (Sri Lanka time).';
}
function showPositions(run){
 const bands=positionReview(run);
 run.bands.replaceChildren();
 for(const {heading,outcomes,flags} of bands){
   const card=el('div',undefined,'repair-band');
   card.append(el('strong',heading),el('p',outcomes),el('small',flags));
   run.bands.append(card);
 }
 run.bandNote.textContent=bands.length?positionNote:noPositions;
}
// A different number can test transfer, but only the learner knows whether it is unfamiliar.
function transferChoices(run){
 const {paper}=run.view;
 const {unit,review}=run.choice.settings;
 const {eligible}=M.timedSelection(paper,{unit,review,from:1,to:timedRange(run.view),count:1});
 const units=new Map(paper.questions.map(q=>[q.number,q.unit]));
 const used=new Set(run.questions.map(q=>q.number));
 const tagged=run.entries.flatMap((entry,i)=>entry.family?[run.questions[i].number]:[]);
 return eligible.flatMap(number=>{
   if(used.has(number))return [];
   const matches=tagged.filter(n=>units.get(n)===units.get(number));
   if(!matches.length)return [];
   const label='Q'+number+' · matches '+matches.map(n=>'Q'+n).join(', ');
   return [{number,label}];
 });
}
function showTransfer(run){
 const panel=run.transfer;
 run.transferVersion++;
 panel.replaceChildren();
 if(!run.entries.some(entry=>entry.family))return;
 const choices=transferChoices(run);
 panel.append(el('h4','Try a different question'));
 if(!choices.length){
   panel.append(el('p','No other matching number in this sitting under the current unit and review filters. Choose a fresh question from another paper.','quiet'));
   return;
 }
 const label=el('label','Same unit as a tagged question');
 const field=el('select');
 field.dataset.transfer='choice';
 field.setAttribute('aria-label','Choose a different question for transfer');
 field.replaceChildren(new Option('Choose an original number',''),...choices.map(({number,label})=>new Option(label,String(number))));
 field.value='';
 label.append(field);
 const action=el('button','Download transfer sheet');
 action.type='button';
 action.dataset.transfer='sheet';
 action.disabled=true;
 const version=run.transferVersion;
 const valid=()=>runValid(run)&&run.done&&version===run.transferVersion;
 const note=el('p','Choose an unfamiliar, unreserved question from this paper. The list can extend beyond the timed range. A unit match alone doesn’t establish transfer.','quiet');
 const status=el('p',undefined,'repair-status');
 status.setAttribute('role','status');
 field.addEventListener('change',()=>{
   if(!valid())return;
   const chosen=choices.find(q=>String(q.number)===field.value);
   run.transferChoice=chosen;
   action.disabled=!chosen;
   status.textContent=chosen?chosen.label+'. Planned only. Explain your reasoning before checking the key.':'';
 });
 action.addEventListener('click',()=>{
   if(!valid()||!run.transferChoice||String(run.transferChoice.number)!==field.value)return;
   const {number}=run.transferChoice;
   try{
     const target=M.practicePacket(active,run.view.retestFilters??options(),{...run.choice.settings,count:1},run.view.paper.id,[number]);
     download('private-paper-transfer.html',M.packetWorksheetHTML(target,'attempt'),'text/html;charset=utf-8');
   }catch{
     status.textContent='The sheet could not be prepared. Check the original paper and filters.';
   }
 });
 panel.append(note,label,action,status);
}
// An optional one-question follow-up stays inside the original temporary review.
// A started attempt has its own immutable selection. Retagging cannot silently replace it.
function yearControl(tag,name,text){
 const node=el(tag,text);
 node.dataset.year=name;
 if(tag==='button')node.type='button';
 return node;
}
function yearField(name,control){
 const label=el('label',name);
 control.setAttribute('aria-label',name);
 label.append(control);
 return label;
}
function yearToggle(name,text){
 const field=yearControl('input',name),label=el('label',undefined,'year-toggle');
 field.type='checkbox';
 field.checked=false;
 label.append(field,el('span',text));
 return {field,label};
}
function yearEvidence(a){
 if(a.relation==='unit')return 'Same unit only. Choose another question that requires the original reasoning step.';
 if(a.relation==='repeat'||a.repeated)return 'Familiar question or repeated setup. Keep this as rehearsal and try an unseen variation.';
 if(a.relation!=='changed')return 'Transfer unresolved. Compare the deciding steps before judging the match.';
 const prefix='Same principle with a changed condition, by your assessment. ';
 if(a.state==='guessed')return prefix+'A guess cannot confirm transfer. Try a new example closed-book.';
 if(a.mark==='missed')return prefix+'Repair the first step affected by the change and retry without cues.';
 if(a.mark!=='correct'||!a.explained)return prefix+'Check the official key and explain the changed step before counting this as evidence.';
 return prefix+'One self-reported transfer. Retest after 24–72 hours to check retention.';
}
function yearFeedback(attempt){
 if(!attempt.state)return 'Write your answer and the deciding step before checking the key.';
 if(attempt.state==='expired')return 'Time expired. No response was logged. Retry the step before marking.';
 if(attempt.state==='blank')return 'Blank. Rebuild the first step on paper before another attempt.';
 if(attempt.mark==='unmarked')return 'Check your written answer with a verified key. Keep disputed results unmarked.';
 if(attempt.mark==='missed')return 'Missed. Compare the first wrong step with your original repair.';
 if(attempt.state==='guessed')return 'Correct guess. Explain the deciding step without the options and try another question.';
 if(attempt.relation==='unit'||attempt.relation==='repeat'||attempt.repeated)return 'Correct on this question. The comparison does not demonstrate fresh transfer.';
 return attempt.explained?'Self-reported independent answer. Check whether the same principle held under the changed condition.':
   'Correct. Explain the deciding step and check whether the same principle applies.';
}
function stopYear(run){
 const attempt=run?.yearAttempt;
 if(attempt?.ticker!=null){clearInterval(attempt.ticker);attempt.ticker=null;}
}
function updateYearClock(run){
 const attempt=run?.yearAttempt;
 if(!attempt||attempt.state||!runValid(run))return false;
 attempt.elapsed=Math.min(attempt.limit,Math.max(attempt.elapsed,Date.now()-attempt.started,performance.now()-attempt.origin));
 if(attempt.elapsed>=attempt.limit){finishYear(run,'expired');return false;}
 attempt.clock.textContent=clockText(Math.ceil((attempt.limit-attempt.elapsed)/1000));
 return true;
}
window.addEventListener('focus',()=>updateYearClock(timedRun));
document.addEventListener?.('visibilitychange',()=>updateYearClock(timedRun));
function disputedBiology(plan){
 return !privateData&&plan.paper.id==='biology-2019-new-en-provisional'&&
   M.biologyComparison([plan.paper])?.rows[0].differences.includes(plan.q.number);
}
function yearReference(plan){
 const {paper,q,sourceNumber,review,comparable}=plan;
 const box=el('div',undefined,'year-reference');
 box.append(el('strong','Q'+sourceNumber+' → '+paper.examYear+' · Q'+q.number),
   el('span',paper.sitting+' · '+paper.medium+' · '+sittingVariant(paper)),
   el('span',paper.id+' · '+review+' mapping','quiet'),
   el('span',q.locator),
   el('span',comparable?'Matching format label. Verify the tested principle.':'Different or unconfirmed format. Check syllabus relevance before using this question.',comparable?'quiet':'year-warning'));
 if(disputedBiology(plan))box.append(el('strong','The 2019 unit maps disagree here. Verify the principle before choosing this reference.','year-warning'));
 return box;
}
function showYearAttempt(run){
 const a=run.yearAttempt,panel=run.yearPanel;
 const current=()=>runValid(run)&&run.done&&run.yearAttempt===a;
 const reset=yearControl('button','reset','Clear cross-year attempt');
 reset.addEventListener('click',()=>{
   if(!current()||!confirm('Clear this cross-year attempt? Download the review first to keep a copy. The original set will stay open.'))return;
   stopYear(run);
   run.yearAttempt=null;
   showYearChoices(run);
   run.yearSource?.focus();
 });
 const area=el('div',undefined,'year-attempt'),actions=el('div',undefined,'actions');
 const heading=el('h4','Cross-year practice');
 heading.tabIndex=-1;
 panel.replaceChildren(heading,yearReference(a.plan),area,reset);
 const feedback=yearControl('strong','feedback',yearFeedback(a));
 feedback.setAttribute('role','status');
 if(!a.state){
   a.clock=yearControl('strong','clock',clockText(a.limit/1000));
   a.clock.setAttribute('role','timer');
   const line=el('div',undefined,'year-time');
   line.append(el('span','Time remaining'),a.clock);
   for(const [state,name] of [['answered','Answered'],['guessed','Guessed'],['blank','Blank']]){
     const button=yearControl('button',state,name);
     button.addEventListener('click',()=>{if(current()&&updateYearClock(run))finishYear(run,state);});
     actions.append(button);
   }
   area.append(line,feedback,actions);
 }else{
   const outcome=el('p',a.state==='expired'?'Time expired':a.state==='blank'?'Left blank':a.state==='guessed'?'Guessed':'Answered');
   outcome.textContent+=' · '+(a.elapsed/1000).toFixed(1)+' s used';
   area.append(outcome);
   if(a.state==='answered'||a.state==='guessed'){
     const relation=yearControl('select','relation');
     relation.replaceChildren(new Option('Not checked yet','pending'),new Option('Same unit, different principle','unit'),
       new Option('Familiar or repeated setup','repeat'),new Option('Same principle, new condition','changed'));
     relation.value='pending';
     const evidence=yearControl('strong','evidence',yearEvidence(a));
     evidence.setAttribute('role','status');
     const mark=yearControl('select','mark');
     mark.replaceChildren(new Option('Unmarked','unmarked'),new Option('Correct','correct'),new Option('Missed','missed'));
     mark.value='unmarked';
     const explain=yearToggle('explained','I checked a verified key and explained the changed condition without cues.');
     explain.field.disabled=true;
     mark.addEventListener('change',()=>{
       if(!current())return;
       a.mark=['correct','missed'].includes(mark.value)?mark.value:'unmarked';
       a.explained=explain.field.checked=false;
       explain.field.disabled=a.mark!=='correct'||a.state!=='answered';
       feedback.textContent=yearFeedback(a);
       evidence.textContent=yearEvidence(a);
     });
     explain.field.addEventListener('change',()=>{
       if(!current())return;
       a.explained=explain.field.checked=Boolean(explain.field.checked&&a.state==='answered'&&a.mark==='correct');
       feedback.textContent=yearFeedback(a);
       evidence.textContent=yearEvidence(a);
     });
     relation.addEventListener('change',()=>{
       if(!current())return;
       const next=['unit','repeat','changed'].includes(relation.value)?relation.value:'pending';
       if(a.relation!==next)a.explained=explain.field.checked=false;
       a.relation=next;
       feedback.textContent=yearFeedback(a);
       evidence.textContent=yearEvidence(a);
     });
     area.append(yearField('Mark the transfer answer',mark),
       el('p','Cover the options. Name the rule both answers need, then write what changed and how it affected the deciding step.'),
       yearField('How do the questions compare?',relation),explain.label,feedback,el('p','Transfer evidence'),evidence);
   }
   if(a.state!=='answered'&&a.state!=='guessed')area.append(feedback);
 }
 panel.append(el('p','Recorded separately in this temporary review. Download the review to keep it.','quiet'));
 heading.focus();
}
function finishYear(run,state){
 stopYear(run);
 run.yearAttempt.state=state;
 showYearAttempt(run);
}
function showYearChoices(run){
 if(run.yearAttempt)return;
 const {paper}=run.view,panel=run.yearPanel;
 const token={};
 run.yearVersion=token;
 run.yearSource=null;
 panel.replaceChildren();
 const sources=run.entries.flatMap((e,i)=>e.family&&run.repairs.has(e.family)?[run.questions[i].number]:[]);
 if(!sources.length)return;
 const current=()=>runValid(run)&&run.done&&run.yearVersion===token&&!run.yearAttempt;
 const source=yearControl('select','source');
 run.yearSource=source;
 source.replaceChildren(new Option('Choose a repaired question',''),...sources.map(n=>new Option('Q'+n,String(n))));
 source.value='';
 const wider=yearToggle('wider','Include different or unconfirmed syllabus labels for manual review');
 const scope=el('p','Search all years for the same subject, medium and unit with your review filters. Check the principle and syllabus yourself.','quiet');
 const destination=el('div');
 const startText=paper.examYear+' · '+M.SUBJECTS[paper.subject].name+' · '+paper.medium+' · '+sittingVariant(paper);
 panel.append(el('h4','Try another year'),el('p',startText),yearField('Original question',source),scope,wider.label,destination);
 function choosePaper(){
   if(!current())return;
   const n=Number(source.value);
   const revision={};
   run.yearRevision=revision;
   destination.replaceChildren();
   if(!sources.includes(n))return;
   const opts={review:run.choice.settings.review,reviewedOnly:(run.view.retestFilters??options()).reviewedOnly,wider:wider.field.checked};
   const matches=M.crossYearChoices(active.papers,paper,n,opts);
   const valid=()=>current()&&run.yearRevision===revision&&source.value===String(n)&&wider.field.checked===opts.wider;
   if(!matches.length){
     const message=opts.wider?'No eligible question in a different year. Keep this check open or choose another repaired question.':
       'No other year matches the identified format and filters. You can review other syllabus labels separately.';
     const note=el('p',message,'year-warning');
     note.setAttribute('role','status');
     destination.append(note);
     return;
   }
   const groups=new Map();
   for(const item of matches){
     if(!groups.has(item.paperId))groups.set(item.paperId,[]);
     groups.get(item.paperId).push(item);
   }
   const papers=active.papers.filter(p=>groups.has(p.id)).sort((a,b)=>
     Number(groups.get(b.id)[0].comparable)-Number(groups.get(a.id)[0].comparable)||b.examYear-a.examYear||a.id.localeCompare(b.id));
   const target=yearControl('select','paper');
   const question=yearControl('select','number');
   const fields=el('div',undefined,'year-fields');
   target.replaceChildren(new Option('Choose a sitting',''),...papers.map(p=>{
     const group=groups.get(p.id);
     return new Option(p.examYear+' · '+p.sitting+' · '+sittingVariant(p)+(group[0].comparable?'':' · Check syllabus')+' · '+p.id,p.id);
   }));
   target.value='';
   question.replaceChildren(new Option('Choose a number',''));
   question.disabled=true;
   const content=el('div');
   fields.append(yearField('Other paper',target),yearField('Target question',question));
   const years=new Set(papers.map(p=>p.examYear)).size;
   destination.append(el('p',matches.length+(matches.length===1?' reference in ':' references in ')+years+(years===1?' other year.':' other years.'),'quiet'),fields,content);
   target.addEventListener('change',()=>{
     if(!valid())return;
     content.replaceChildren();
     run.yearSelection=null;
     const items=groups.get(target.value)??[];
     question.replaceChildren(new Option('Choose a number',''),...items.slice().sort((a,b)=>a.number-b.number)
       .map(item=>new Option('Q'+item.number+' · '+item.review,String(item.number))));
     question.value='';
     question.disabled=!items.length;
   });
   question.addEventListener('change',()=>{
     if(!valid())return;
     content.replaceChildren();
     run.yearSelection=null;
     const selected=papers.find(p=>p.id===target.value);
     const row=groups.get(target.value)?.find(item=>String(item.number)===question.value);
     if(!selected||!row)return;
     const q=selected.questions.find(item=>item.number===row.number);
     const plan={sourceNumber:n,paper:selected,q,review:row.review,comparable:row.comparable};
     run.yearSelection=plan;
     const seenKey=JSON.stringify([selected.id,q.number]);
     const repeated=run.yearSeen?.has(seenKey)===true;
     const fresh=yearToggle('fresh',repeated?'I am repeating a question started in this review. It fits my syllabus and is available for practice.':'I retried the repair closed-book. This question is new to me, fits my syllabus and isn’t reserved for a later test.');
     const sheet=yearControl('button','sheet','Blank sheet · 5 min');
     const start=yearControl('button','start','Start 2 min practice');
     const actions=el('div',undefined,'actions'),message=el('p',undefined,'quiet');
     message.setAttribute('role','status');
     sheet.disabled=start.disabled=true;
     const chosen=()=>valid()&&run.yearSelection===plan&&target.value===selected.id&&question.value===String(q.number);
     fresh.field.addEventListener('change',()=>{
       if(chosen())sheet.disabled=start.disabled=!fresh.field.checked;
     });
     function use(startTimer){
       if(!chosen()||!fresh.field.checked||sheet.disabled||start.disabled)return;
       try{
         const filters={subject:selected.subject,medium:selected.medium,from:selected.examYear,to:selected.examYear,
           syllabus:selected.syllabus,reviewedOnly:opts.reviewedOnly};
         const settings={unit:q.unit,review:opts.review,count:1,minutes:5};
         const packet=M.practicePacket(active,filters,settings,selected.id,[q.number]);
         if(!startTimer){
           offered36.add(transferKey36(selected,q.number));
           download('private-paper-cross-year.html',M.packetWorksheetHTML(packet,'attempt'),'text/html;charset=utf-8');
           message.textContent='Use the worksheet or timer for your first attempt. A download alone records no result.';
           return;
         }
         offered36.add(transferKey36(selected,q.number));
         const a={plan,started:Date.now(),origin:performance.now(),limit:120000,elapsed:0,state:null,mark:'unmarked',explained:false};
         a.repeated=repeated;
         a.relation='pending';
         (run.yearSeen??=new Set()).add(seenKey);
         run.yearAttempt=a;
         run.yearVersion=null;
         showYearAttempt(run);
         if(updateYearClock(run))a.ticker=setInterval(()=>updateYearClock(run),250);
       }catch{
         message.textContent='Cannot prepare this exact question. Keep your review open and check the source.';
       }
     }
     sheet.addEventListener('click',()=>use(false));
     start.addEventListener('click',()=>use(true));
     actions.append(start,sheet);
     content.append(yearReference(plan),fresh.label,actions,message);
   });
 }
 source.addEventListener('change',()=>{wider.field.checked=false;choosePaper();});
 wider.field.addEventListener('change',choosePaper);
}
function yearMarkdown(run){
 const a=run.yearAttempt;
 if(!a)return [];
 const {paper,q,sourceNumber,comparable,review}=a.plan;
 const lines=['## Cross-year practice','','From original Q'+sourceNumber+' to '+paper.examYear+' Q'+q.number+'.','',
   M.worksheetBlock(paper.id+' · '+paper.sitting+' · '+paper.medium+' · '+paper.syllabus),'',
   M.worksheetBlock(paper.source.label+' · '+paper.source.locator),'',M.worksheetBlock(q.locator),'',
   (comparable?'Matching format label':'Different or unresolved format, manual check')+' · '+review+' mapping.',
   '','Started '+new Date(a.started).toISOString()+' · 120 s timebox.',''];
 if(disputedBiology(a.plan))lines.push('The 2019 unit maps disagree here. Verify the principle separately.','');
 if(!a.state)lines.push('In progress. No result recorded.','');
 else{
   const marked=a.state==='answered'||a.state==='guessed';
   lines.push('Response · '+a.state+' · '+(a.elapsed/1000).toFixed(1)+' s'+(marked?' · '+a.mark:''),'',yearFeedback(a),'');
   if(marked)lines.push(yearEvidence(a),'');
 }
 lines.push('Changed condition and reasoning: __________','','Verified marking source and next step: __________','',
   'Separate, self-reported practice. No automatic credit.','');
 return lines;
}

function refreshGroups(run,focusKey){
 if(!focusKey)run.transferChoice=undefined;
 const version=++run.groupVersion;
 const groups=repairGroups(run);
 const repeated=groups.filter(g=>g.numbers.length>1).length;
 run.familyStatus.textContent=groups.length?groups.length+(groups.length===1?' tagged family · ':' tagged families · ')+repeated+' repeated in this set.':'No error families assigned.';
 run.groups.replaceChildren();
 for(const {key,title,numbers,refs,action} of groups){
   const card=el('section',undefined,'repair-group');
   const controls=el('div',undefined,'actions');
   const sheet=el('button','Blank sheet · '+numbers.length+' Q');
   const repaired=el('button',run.repairs.has(key)?'Undo confirmation':'I repaired these now');
   const note=el('p',repairWindow(run.repairs.get(key)),'repair-window');
   note.setAttribute('role','status');
   sheet.type=repaired.type='button';
   sheet.dataset.repairSheet=key;
   repaired.dataset.repairDone=key;
   for(const btn of [sheet,repaired])btn.setAttribute('aria-label',btn.textContent+' · '+title);
   // Reject detached controls after a new run, changed membership or a revised mark.
   const valid=()=>runValid(run)&&run.done&&run.groupVersion===version;
   sheet.addEventListener('click',()=>{
     if(!valid())return;
     try{
       const packet=M.practicePacket(active,run.view.retestFilters??options(),{...run.choice.settings,count:numbers.length},run.view.paper.id,numbers);
       download('private-paper-repair.html',M.packetWorksheetHTML(packet,'attempt'),'text/html;charset=utf-8');
     }catch{
       run.familyStatus.textContent='The blank sheet could not be prepared. Keep this review open and use the original references.';
     }
   });
   repaired.addEventListener('click',()=>{
     if(!valid())return;
     if(run.repairs.has(key))run.repairs.delete(key);
     else run.repairs.set(key,Date.now());
     refreshGroups(run,key);
   });
   if(run.view.paper.manual34)controls.append(repaired);else controls.append(sheet,repaired);
   if(!run.view.paper.manual34)offerRetest(run,key,numbers,controls,note,valid);
   card.append(el('strong',title),el('p',refs,'repair-refs'),el('p',action),controls,note);
   run.groups.append(card);
   if(key===focusKey)repaired.focus();
 }
 if(run.view.paper.manual34)return;
 if(!focusKey)showTransfer(run);
 showYearChoices(run);
}
function createRepairReview(run){
 const panel=$('repair-analysis');
 run.bands=el('div',undefined,'repair-bands');
 run.bandNote=el('p',undefined,'quiet');
 panel.replaceChildren(el('h3','Results by original paper position'),run.bands,run.bandNote);
 if(!run.entries.length)return;
 run.repairs=new Map();
 run.groupVersion=0;
 run.transferVersion=0;
 run.transfer=el('div',undefined,'repair-transfer');
 run.yearPanel=yearControl('section','panel');
 run.yearPanel.className='year-panel';
 const details=el('details',undefined,'repair-details');
 const fields=el('div',undefined,'repair-fields');
 run.groups=el('div',undefined,'repair-groups');
 run.familyStatus=el('p',undefined,'repair-status');
 run.familyStatus.setAttribute('role','status');
 run.entries.forEach((entry,i)=>{
   const number=run.questions[i].number;
   const label=el('label');
   const field=el('select');
   field.dataset.repairNumber=String(number);
   field.setAttribute('aria-label','Error family for original Q'+number);
   field.replaceChildren(new Option('No tag',''),...repairFamilies.map(([key,name])=>new Option(key+' · '+name,key)));
   field.value='';
   const state=entry.state==='blank'?'blank':entry.state==='guessed'?'guessed':'answered';
   const caption=el('span');
   entry.updateCaption=()=>{caption.textContent='Q'+number+' · '+state+(state==='blank'?'':' · '+entry.mark);};
   entry.updateCaption();
   field.addEventListener('change',()=>{
     if(!runValid(run)||!run.done)return;
     const next=repairFamilies.some(([key])=>key===field.value)?field.value:'';
     if(next===(entry.family||''))return;
     run.repairs.delete(entry.family);
     run.repairs.delete(next);
     entry.family=next;
     refreshGroups(run);
   });
   label.append(caption,field);
   fields.append(label);
 });
 details.append(el('summary','Group errors and plan a retest'),
   el('p','Tag the first error you can explain. Leave uncertain causes untagged. Changing a mark or tag resets the affected repair and transfer choice. A started cross-year attempt stays until you clear it.','quiet'),
   fields,run.familyStatus,run.groups,
   el('p',run.view.paper.manual34?'Save the session to queue repaired items.':privateData?'Retest files are available only for bundled papers. Keep your private review to revisit these references.':
   'Save a private retest file after confirming a repair. It contains the paper ID, question numbers, repair time, minutes and a checksum. No answers or marks. Undoing a repair cannot revoke an earlier download.','quiet'),
   run.transfer,run.yearPanel,el('p',repairNote,'quiet'),
   el('p','Confirm only after doing the repair. Times use this device’s clock. Download your review to keep the dates. No reminders are created.','quiet'));
 panel.append(details);
 refreshGroups(run);
}
function repairMarkdown(run){
 const bands=positionReview(run);
 const lines=['## Results by original paper position','',bands.length?positionNote:noPositions,''];
 for(const b of bands)lines.push('- '+b.heading+' · '+b.outcomes+' · '+b.flags);
 const groups=repairGroups(run);
 if(groups.length){
   lines.push('','## Self-reported error families','',repairNote,'');
   for(const g of groups)lines.push('### '+g.title,'',g.refs,'',g.action,'',repairWindow(run.repairs.get(g.key)),'',
     'First wrong step and correction: __________','','Closed-book retry and unseen transfer: __________','','Delayed result and evidence: __________','');
 }
 if(run.transferChoice)lines.push('## Planned transfer question','',run.transferChoice.label+' by unit in the same sitting.',
   'Unfamiliarity and outcome unverified. Record the first attempt and evidence: __________','');
 lines.push(...yearMarkdown(run));
 return lines;
}
// Teacher-review metadata only. Never use this list to infer a mark or a unit.
const biologyReviewNumbers={"2019": [36, 37, 42, 43, 47, 48, 49], "2020": [21, 28, 34, 35, 41, 43, 47], "2021": [8, 9, 11, 35, 39, 42, 43, 49, 50], "2022": [4, 8, 11, 16, 20, 38, 39, 46, 47, 49, 50], "2023": [4, 8, 16, 30, 34, 41, 42, 43, 49, 50], "2024": [4, 8, 9, 10, 15, 31, 35, 36, 38, 40, 42, 45, 46, 48, 50], "2025": [2, 16, 18, 34, 36, 37, 42, 45, 47]};
function markingNote(run,q,entry){
 if(!run.done||!entry||entry.state==='blank'||privateData||active!==bundled||privateBlocked())return '';
 const p=run.view.paper;
 if(p.subject!=='biology'||p.medium!=='English'||p.id!=='biology-'+p.examYear+'-new-en-provisional')return '';
 if(!biologyReviewNumbers[p.examYear]?.includes(q.number))return '';
 const priority=p.examYear===2023&&q.number===30;
 return (priority?'Priority review':'Check the key')+' · '+p.examYear+' Q'+q.number+
  ' is on the workbook review list. Match the official English scheme and syllabus. Leave unmarked if unresolved.';
}
// Biology scheme notes belong only to this private, finished run.
function m33Allowed(run){
 if(!run?.done||privateBlocked()||privateData||active!==bundled||!runValid(run))return false;
 const p=run.view.paper;
 return p.subject==='biology'&&p.medium==='English'&&p.examYear>=2019&&p.examYear<=2025&&
   p.id==='biology-'+p.examYear+'-new-en-provisional';
}
function m33Read(field){
 return String(field.value||'').slice(0,240).trim();
}
function m33Render(run,rows){
 if(!m33Allowed(run)||!run.entries.length)return;
 const panel=el('details',undefined,'m33-check');
 const progress=el('p',undefined,'quiet');
 progress.setAttribute('role','status');
 panel.append(el('summary','Check the Biology scheme and repair the first error'),progress,
  el('p',run.view.paper.examYear+' · English Biology I. Match the year, syllabus, question and any amendments. If sources disagree, leave the mark unresolved. Checks are self-reported.'),
  el('p','Private session notes appear in your downloaded review. Download before closing or sharing. Use short references, never private links.','quiet'));
 const items=[];
 run.entries.forEach((entry,i)=>{
  if(!entry)return;
  const n=run.questions[i].number;
  const card=el('details',undefined,'m33-question');
  const caption=el('summary');
  const fields=el('div',undefined,'m33-fields');
  const add=(key,title,box=false)=>{
   const label=el('label'),input=el('input');
   input.type=box?'checkbox':'text';
   input.dataset.m33=key;
   input.dataset.number=String(n);
   input.setAttribute('aria-label','Q'+n+' · '+title);
   input.setAttribute('autocomplete','off');
   input.setAttribute('spellcheck','false');
   if(box)label.append(input,el('span',title));
   else{
    input.maxLength=240;
    label.append(el('span',title),input);
   }
   fields.append(label);
   return input;
  };
  const source=add('source','Official scheme reference · version and page');
  const checked=add('checked','I checked this item against that scheme',true);
  checked.disabled=true;
  const error=add('error','First lost mark or uncertainty · what broke first?');
  const repair=add('repair','Correct rule or distinction in your own words');
  const retry=add('retry','Closed-book retry · actual result or remaining gap');
  const item={n,entry,caption,source,checked,error,repair,retry,last:entry.mark};
  items.push(item);
  source.addEventListener('input',()=>{
   checked.checked=false;
   m33Refresh(run);
  });
  checked.addEventListener('change',()=>m33Refresh(run));
  card.append(caption,fields);
  panel.append(card);
 });
 if(items.length){
  run.m33={items,progress};
  rows.append(panel);
  m33Refresh(run);
 }
}
function m33Refresh(run){
 if(!run?.m33||!m33Allowed(run))return;
 let checkedCount=0,markedWithoutCheck=0;
 for(const item of run.m33.items){
  const {entry,checked,source,caption,n}=item;
  if(item.last!==entry.mark){
   checked.checked=false;
   item.last=entry.mark;
  }
  checked.disabled=!m33Read(source);
  if(checked.disabled)checked.checked=false;
  const marked=entry.state!=='blank'&&['correct','missed'].includes(entry.mark);
  if(checked.checked)checkedCount++;
  else if(marked)markedWithoutCheck++;
  const state=entry.state==='blank'?'blank':(entry.state==='guessed'?'guess · ':'')+(entry.mark||'unmarked');
  caption.textContent='Q'+n+' · '+state+' · '+(checked.checked?'check recorded':'scheme unchecked');
 }
 run.m33.progress.textContent=checkedCount+' of '+run.m33.items.length+' scheme checks recorded · '+markedWithoutCheck+' marked without a check. Changing the mark or source resets its check.';
}
function m33Report(run){
 if(!run?.m33||!m33Allowed(run))return '';
 m33Refresh(run);
 const lines=['## Biology scheme checks (self-reported)','',run.m33.progress.textContent,''];
 for(const item of run.m33.items){
  lines.push('### Q'+item.n+' · '+(item.checked.checked?'check recorded':'scheme unchecked'),'');
  for(const [title,field] of [['Scheme reference',item.source],['First error or uncertainty',item.error],['Repair',item.repair],['Closed-book retry',item.retry]]){
   const value=m33Read(field);
   if(value)lines.push(title,'',M.worksheetBlock(value),'');
  }
 }
 return lines.join('\n');
}

function unitHeat33(run){
 if(!m33Allowed(run))return [];
 const p=run.view.paper, units=new Map(), byNumber=new Map(p.questions.map(q=>[q.number,q]));
 const comparison=M.biologyComparison([p]);
 if(!comparison)return [];
 const allowed=new Set(comparison.rows[0].matches);
 run.questions.forEach(({number},i)=>{
  const u=byNumber.get(number)?.unit;
  const name=!u||M.heldUnit(u)||!allowed.has(number)?'Unit unresolved':u;
  if(!units.has(name))units.set(name,{name,marked:0,correct:0,guessed:0,lucky:0,blank:0,pending:0,absent:0,items:[]});
  const cell=units.get(name),entry=run.entries[i];
  let state='unrecorded',tone='none';
  if(!entry)cell.absent++;
  else if(entry.state==='blank'){cell.blank++;state='blank';tone='blank';}
  else{
   const guess=entry.state==='guessed';
   if(guess)cell.guessed++;
   if(entry.mark==='correct'||entry.mark==='missed'){
    cell.marked++;
    if(entry.mark==='correct'){cell.correct++;if(guess)cell.lucky++;}
    state=entry.mark;
    tone=guess&&state==='correct'?'guess':state;
   }else{cell.pending++;state='unmarked';}
   if(guess)state+=' · guess';
  }
  cell.items.push({number,state,tone});
 });
 return [...units.values()].map(c=>{
  c.label=c.marked?c.correct+'/'+c.marked+' correct':'No marks yet';
  c.detail=(c.marked-c.correct)+' missed · '+c.guessed+' guessed ('+c.lucky+' correct) · '+c.pending+' unmarked · '+c.blank+' blank · '+c.absent+' unrecorded';
  return c;
 });
}
function renderHeat33(run){
 const data=unitHeat33(run);
 if(!data.length)return;
 const box=el('section',undefined,'unit-heat33');
 box.append(el('h3','Biology · unit heatmap'),el('p','This set only. Fractions count marked answers. A correct guess still needs a fresh question. Unit labels are provisional.'));
 for(const c of data){
  const row=el('div',undefined,'unit-row33'),cells=el('div',undefined,'unit-cells33');
  row.append(el('strong',c.name+' · '+c.label));
  for(const v of c.items)cells.append(el('span','Q'+v.number+' · '+v.state,'tone33-'+v.tone));
  row.append(cells,el('p',c.detail));
  box.append(row);
 }
 $('timed-summary').append(box);
}
function heatReport33(run){
 const cells=unitHeat33(run);
 return cells.length?['## Biology units in this set','','Only marked answers enter the fractions. Unit labels are provisional.','',...cells.flatMap(c=>[M.worksheetBlock(c.name+' · '+c.label+' · '+c.detail+'\n'+c.items.map(v=>'Q'+v.number+' '+v.state).join(', ')),''])]:[];
}
function updateReview(run){
 m33Refresh(run);
 showPositions(run);
 const stats=reviewStats(run);
 $('timed-summary').replaceChildren(el('strong',stats.totals),el('p',stats.guesses),el('p',stats.timing));
 renderHeat33(run);
 $('timed-repair').textContent=(run.view.origin36?'Fresh-year practice from '+run.view.origin36+'. Explain how the tested principle applies here before checking the key. A correct choice alone does not confirm transfer. ':'')+stats.next;
 const retry=retryNumbers(run);
 $('timed-retry').disabled=!!run.view.paper.manual34||!retry.length;
 $('timed-retry-note').textContent=run.view.paper.manual34?'Use saved history to retry the selected references. For Paper II, record the result on the specific marking point you chose.':retry.length?'Retry misses, guesses and explicit blanks: '+retry.map(n=>'Q'+n).join(', ')+'. Use the same questions for a closed-book retry after repair.':'No misses, guesses or explicit blanks selected for retry.';
}
function endRun(run,reason){
 if(!runValid(run)||run.done)return;
 run.done=true;clearEntry37();endWriting36(run);reader34(run);$('history-save').disabled=!ready34()||!run.entries.length||run.view.paper.medium!=='English'||run.view.paper.examYear>=2026;
 stopClock(run);
 $('timed-running').hidden=true;
 $('timed-clock').textContent='00:00';
 $('timed-question').replaceChildren();
 $('timed-heading').textContent='Review your written answers';
 $('timed-results').hidden=false;
 run.outcome=(run.phase?run.phase+' · ':'')+reason+' · '+clockText(Math.floor(run.elapsed/1000))+' elapsed · '+run.choice.settings.minutes+' min planned';
 $('timed-outcome').textContent=run.outcome;
 const rows=$('timed-rows');
 rows.replaceChildren();
 run.questions.forEach((q,i)=>{
   const entry=run.entries[i],row=el('div',undefined,'timed-row');
   const detail=el('div');
   detail.append(el('strong','Q'+q.number+' · '+describeStep(run,i)),el('p',q.questionLocator,'quiet'));
   const check=markingNote(run,q,entry);
   if(check)detail.append(el('p',check,'marking-check'));
   if(entry&&entry.state!=='blank')detail.append(el('p',(entry.answer?'Choice '+entry.answer+' · ':'')+'Confidence '+entry.confidence,'quiet'));
   writtenReview36(run,i,detail);
   row.append(detail);
   if(entry&&entry.state!=='blank'){
     const select=el('select');
     select.dataset.number=String(q.number);
     select.setAttribute('aria-label','Mark original Q'+q.number);
     select.replaceChildren(new Option('Unmarked','unmarked'),new Option('Correct','correct'),new Option('Missed','missed'));
     select.value='unmarked';
     select.addEventListener('change',()=>{
       if(!runValid(run)||!run.done)return;
       const next=['correct','missed'].includes(select.value)?select.value:'unmarked';
       if(entry.mark===next)return;
       entry.mark=next;entry.key37=false;
       showKeys37(run);
       if(run.invalidatePoint36)run.invalidatePoint36(q.number);
       if(run.evidence36?.has(q.number))run.evidence36.get(q.number).checked=false;
       whyReview36(run);
       entry.updateCaption();
       run.independent=false;
       showRetestOutcome(run);
       if(entry.family){
         run.repairs.delete(entry.family);
         refreshGroups(run);
       }
       updateReview(run);
     });
     row.append(select);
   }
   rows.append(row);
 });
 m33Render(run,rows);
 renderPoints36(run);showKeys37(run);
 whyReview36(run);
 createRepairReview(run);
 showRetestOutcome(run);
 updateReview(run);
 $('timed-report').disabled=false;
 $('timed-heading').focus();
 $('timed-session').scrollTop=0;
}
function runMarkdown(run){
 if(run.yearAttempt&&!run.yearAttempt.state)updateYearClock(run);
 const {paper}=run.view;
 const lines=[paper.second?'# Private Paper II review':'# Private timed MCQ review','','Self-reported practice from written answers. Unmarked, blank and unrecorded positions remain separate. No score or completion credit is inferred.',''];
 const field=(label,value)=>lines.push('**'+label+'**','',M.worksheetBlock(String(value)),'');
 field('Paper',M.SUBJECTS[paper.subject].name+' · '+paper.examYear+' · '+paper.medium+' · '+paper.sitting+' · '+paper.syllabus);
 field('Exact paper ID',paper.id);
 field('Source',paper.source.label);
 field('Source locator',paper.source.locator);
 field('Unit filter',run.view.unit||'All assigned units');
 field('Review filter',run.choice.settings.review);
 lines.push('Started '+new Date(run.start).toISOString()+' (UTC)','',run.outcome,'');
 const stats=reviewStats(run);
 lines.push(stats.totals,'',stats.guesses,'',stats.timing,'','## Original references','');
 run.questions.forEach((q,i)=>{
   const entry=run.entries[i];
   const mark=entry&&entry.state!=='blank'?' · '+entry.mark:'';
   lines.push('### Q'+q.number+' · '+describeStep(run,i)+mark,'',M.worksheetBlock(q.questionLocator),'');
   const check=markingNote(run,q,entry);
   if(entry&&entry.state!=='blank')lines.push((entry.answer?'Choice '+entry.answer+' · ':'')+'Confidence '+entry.confidence,'');
   if(check)lines.push(check,'');
   lines.push(...writtenSection36(run,i));
 });
 const retry=retryNumbers(run);
 const retryLine=retry.length?'Retry misses, guesses and explicit blanks: '+retry.map(n=>'Q'+n).join(', '):'No questions flagged for a retry.';
 if(run.phase)lines.push('## Retest evidence','',repairWindow(run.view.retestAt),'',
   'At start (device clock) · '+run.phase,'','Closed-book explanation and verified key · '+(run.independent&&independentEligible(run)?'self-confirmed':'unconfirmed'),'',
   retestDecision(run),'','No automatic mastery or completion credit.','');
 lines.push(...heatReport33(run));
 lines.push(...pointReport36(run),...whyReport36(run),...receiptReport37(run));
 const scheme=m33Report(run);if(scheme)lines.push(scheme);
 lines.push(...repairMarkdown(run),'');
 lines.push('## Follow-up','',stats.next,'',retryLine,'','Verified marking source and first reasoning error: __________','',
   'Repair and closed-book retry: __________','','Fresh transfer question and actual result: __________','',
   'Delayed retest 24–72 hours after repair, planned and actual results: __________','');
 return lines.join('\n');
}
$('timed-retry').addEventListener('click',()=>{
 const run=timedRun;
 if(!runValid(run)||!run.done)return;
 const numbers=retryNumbers(run);
 if(!numbers.length)return;
 try{
   const retry=M.practicePacket(active,run.view.retestFilters??options(),{...run.choice.settings,count:numbers.length},run.view.paper.id,numbers);
   download('private-paper-timed-retry.html',M.packetWorksheetHTML(retry,'attempt'),'text/html;charset=utf-8');
 }catch{
   $('timed-retry-note').textContent='The sheet could not be prepared. Keep this review open and check the original references.';
 }
});
$('timed-report').addEventListener('click',()=>{
 const run=timedRun;
 if(runValid(run)&&run.done)download('private-paper-timed-review.md',runMarkdown(run),'text/markdown;charset=utf-8');
});
function leaveSession(){
 const run=timedRun;
 if(!runValid(run))return;
 if(!run.done){if(updateClock(run))endRun(run,'Finished early');return;}
 if(!confirm('Clear this temporary review? Download it first if you need a copy.'))return;
 discardRun();
 if(waitingForBundle){waitingForBundle=false;active=bundled;variants();render();}
 if(run.phase)$('retest-file').focus();
 else if(!$('timed-builder').hidden)$('timed-start').focus();
}
$('timed-close').addEventListener('click',leaveSession);
$('timed-session').addEventListener('cancel',event=>{event.preventDefault();leaveSession();});
$('timed-session').addEventListener('close',()=>{if(!$('timed-session').open)discardRun();});
$('timed-share').addEventListener('click',()=>{
 if(!runValid(timedRun))return;
 const url=new URL(location.href);
 url.searchParams.set('share','1');
 history.replaceState(history.state,'',url);
});
function historicalPositions(paper){
 const details=el('details',undefined,'historical-positions');
 const summary=el('summary','Question numbers and source pages');
 const body=el('div');
 details.append(summary,body);
 details.addEventListener('toggle',()=>{
   body.replaceChildren();
   if(!details.open)return;
   const {ordered,missing,openEnded}=M.questionPositions(paper);
   if(!ordered.length){
     body.append(el('p','This sitting has no numbered references.'));
     return;
   }
   if(missing.length){
     const ranges=missing.map(([first,last])=>first===last?'Q'+first:'Q'+first+'–'+last);
     body.append(el('p','No recorded question reference for '+ranges.join(', ')+'.'));
   }else if(!openEnded){
     body.append(el('p','Every declared question number has a reference.'));
   }
   if(openEnded)body.append(el('p','The final question number is unconfirmed. Coverage beyond Q'+ordered[ordered.length-1].number+' is unknown.'));
   const label=el('label','Find questions by unit ');
   const select=el('select');
   const all=el('option','All recorded units');
   all.value='';
   select.append(all);
   const units=[...new Set(ordered.map(question=>question.unit))].sort((a,b)=>a.localeCompare(b));
   for(const unit of units){
     const option=el('option',unit);
     option.value=unit;
     select.append(option);
   }
   label.append(select);
   const status=el('p');
   status.setAttribute('role','status');
   const list=el('ul');
   function showUnit(){
     const matches=ordered.filter(question=>!select.value||question.unit===select.value);
     status.textContent=matches.length+' of '+ordered.length+' recorded question references shown.';
     list.replaceChildren();
     for(const question of matches){
       const item=el('li');
       item.append(el('strong','Q'+question.number+' · '+question.topic),
         el('span',question.unit+' · '+M.questionReview(paper,question)),el('small',question.locator));
       list.append(item);
     }
   }
   select.addEventListener('change',showUnit);
   body.append(label,status,list);
   showUnit();
 });
 return details;
}
function clearCrossUnits(){
 if(exactSelectionCurrent)clearPacket();
 const control=$('cross-unit');
 control.replaceChildren(new Option('Choose a unit',''));
 control.disabled=true;
 $('cross-status').textContent='';
 $('cross-results').replaceChildren();
}
function renderCrossUnits(analysis,opt,refreshOptions=true){
 if(exactSelectionCurrent)clearPacket();
 const control=$('cross-unit'),results=$('cross-results'),status=$('cross-status');
 const index=M.historicalUnitIndex(analysis.papers,control.value,opt.reviewedOnly);
 const unit=index.units.includes(control.value)?control.value:'';
 if(refreshOptions){
   control.replaceChildren(new Option('Choose a unit',''));
   for(const name of index.units)control.add(new Option(name,name));
   control.value=unit;
 }
 control.disabled=!index.units.length;
 results.replaceChildren();
 const held=index.held ? ' '+index.held+(index.held===1?' reference without a named unit is':' references without a named unit are')+' excluded.' : '';
 if(!unit){
   status.textContent=(index.units.length?'Choose a recorded unit to see its original question numbers and source pages.':'No numbered references with a named unit match these filters.')+held;
   return;
 }
 status.textContent=index.total+' numbered '+(index.total===1?'reference':'references')+' in '+index.groups.length+' of '+index.registeredPapers+' matching historical '+(index.registeredPapers===1?'sitting':'sittings')+'. Only recorded references are counted.'+held;
 for(const {paper,questions,coverage} of index.groups){
   const group=el('article');
   group.dataset.paperId=paper.id;
   group.append(el('h4',paper.examYear+' · '+paper.sitting),el('p',paper.medium+' · '+paper.syllabus),
     el('p',paper.source.label+' · '+paper.source.locator,'cross-source'));
   const scope=[questions.length+' matched this unit.'];
   if(coverage.expected===null){
     scope.push(coverage.recorded+' numbered '+(coverage.recorded===1?'question':'questions')+' recorded. Total paper size unknown.');
   }else{
     scope.push(coverage.recorded+' of '+coverage.expected+' numbered '+(coverage.expected===1?'question':'questions')+' recorded.');
     if(coverage.missing)scope.push(coverage.missing+' still missing.');
   }
   if(coverage.unassigned)scope.push(coverage.unassigned+(coverage.unassigned===1?' recorded question awaits':' recorded questions await')+' a unit assignment.');
   group.append(el('p',scope.join(' '),'cross-coverage'));
   const list=el('ul'),choices=[];
   const reviewFilter=$('packet-review').value;
   const cap=Number($('packet-count').value);
   for(const {question,review} of questions){
     const item=el('li');
     item.dataset.questionNumber=String(question.number);
     const reviewLabel=el('small','Review · ');
     reviewLabel.append(el('span',review,'cross-review'));
     if(!privateBlocked()){
       const pick=el('input',undefined,'cross-question private');
       pick.type='checkbox';
       pick.value=String(question.number);
       pick.disabled=reviewFilter!=='any'&&review!==reviewFilter;
       pick.setAttribute('aria-label','Select Q'+question.number+' in '+paper.examYear+' '+paper.sitting);
       const label=el('label',undefined,'cross-question-label');
       label.append(pick,el('strong','Q'+question.number));
       choices.push(pick);item.append(label);
     }else item.append(el('strong','Q'+question.number));
     if($('cross-topics').checked)item.append(el('span',question.topic,'cross-topic'));
     item.append(el('span',question.locator,'cross-locator'),reviewLabel);
     list.append(item);
   }
   group.append(list);
   if(!privateBlocked()){
     const button=el('button','Practise this unit here','cross-practise private');
     button.type='button';
     button.setAttribute('aria-label','Practise '+unit+' in '+paper.examYear+' '+paper.sitting+' '+paper.medium);
     const exact=el('button','Prepare selected questions','cross-exact-sheet private');
     exact.type='button';
     exact.disabled=true;
     const panel=el('details',undefined,'cross-reserve-panel private');
     panel.append(el('summary','Reserve questions for later practice'),
       el('p','Choose a different set for after your initial attempt. Check your own history before treating these questions as unseen.'));
     const reserveChoices=[];
     const reserveButton=el('button','Prepare reserve sheet','cross-reserve-sheet private');
     reserveButton.type='button';reserveButton.disabled=true;
     const planHtml=el('button','Printable plan (.html)','cross-plan-html private');
     const planMarkdown=el('button','Markdown plan (.md)','cross-plan-markdown private');
     const markingHtml=el('button','Printable marking sheet (.html)','cross-marking-html private');
     const markingMarkdown=el('button','Marking sheet (.md)','cross-marking-markdown private');
     const documents=[
       {button:planHtml,format:'html',file:'practice-plan',render:M.practicePlanHTML,label:'Two-round practice plan'},
       {button:planMarkdown,format:'md',file:'practice-plan',render:M.practicePlanMarkdown,label:'Two-round practice plan'},
       {button:markingHtml,format:'html',file:'marking-sheet',render:M.markingSheetHTML,label:'Marking and retest sheet'},
       {button:markingMarkdown,format:'md',file:'marking-sheet',render:M.markingSheetMarkdown,label:'Marking and retest sheet'}
     ];
     for(const {button:action} of documents){action.type='button';action.disabled=true;}
     const planStatus=el('p');
     planStatus.setAttribute('role','status');
     const numberList=inputs=>inputs.filter(choice=>choice.checked&&!choice.disabled).map(choice=>Number(choice.value));
     const dataset=active;
     const currentCard=()=>readingImport!==importRevision&&active===dataset&&Array.from(results.children).includes(group)&&control.value===unit&&
       currentAnalysis===analysis&&JSON.stringify(options())===JSON.stringify(opt);
     const withinLimit=numbers=>numbers.length>0&&numbers.length<=cap;
     function refreshChoices(){
       if(privateBlocked()||pending||!currentCard())return;
       if(exactSelectionCurrent)clearPacket();
       choices.forEach((pick,i)=>{
         const reserve=reserveChoices[i];
         const ineligible=reviewFilter!=='any'&&questions[i].review!==reviewFilter;
         pick.disabled=ineligible||Boolean(reserve?.checked);
         if(reserve)reserve.disabled=ineligible||pick.checked;
       });
       const initial=numberList(choices),reserved=numberList(reserveChoices);
       exact.textContent=initial.length>cap?'Choose at most '+cap+' questions':'Prepare selected questions'+(initial.length?' ('+initial.length+')':'');
       exact.disabled=!withinLimit(initial);
       reserveButton.textContent=reserved.length>cap?'Choose at most '+cap+' reserve questions':'Prepare reserve sheet'+(reserved.length?' ('+reserved.length+')':'');
       reserveButton.disabled=!withinLimit(initial)||!withinLimit(reserved);
       for(const {button:action} of documents)action.disabled=reserveButton.disabled;
       planStatus.textContent='';
     }
     for(const pick of choices)pick.addEventListener('change',refreshChoices);
     panel.addEventListener('toggle',()=>{
       if(!panel.open||reserveChoices.length||privateBlocked()||pending||!currentCard())return;
       const grid=el('div',undefined,'cross-reserve-grid');
       for(const [i,{question,review}] of questions.entries()){
         const label=el('label'),box=el('input',undefined,'cross-reserve-question private');
         box.type='checkbox';box.value=String(question.number);
         box.disabled=choices[i].checked||(reviewFilter!=='any'&&review!==reviewFilter);
         box.setAttribute('aria-label','Reserve Q'+question.number+' in '+paper.examYear+' '+paper.sitting);
         box.addEventListener('change',refreshChoices);
         reserveChoices.push(box);label.append(box,el('span','Q'+question.number));grid.append(label);
       }
       const planActions=el('div',undefined,'actions');
       planActions.append(planHtml,planMarkdown);
       const markingActions=el('div',undefined,'actions');
       markingActions.append(markingHtml,markingMarkdown);
       panel.append(grid,reserveButton,el('h5','Two-round practice plan'),
         el('p','These downloads show both sets of question references. Use the individual sheets to keep the rounds separate.'),planActions,
         el('h5','Marking and retest sheet'),el('p','After each attempt, record your marks, guesses and lost marking points.'),markingActions,planStatus);
     });
     function downloadDocument({format,file,render:renderDocument,label}){
       if(privateBlocked()||pending||!currentCard()||reviewFilter!==$('packet-review').value||cap!==Number($('packet-count').value))return;
       const initial=numberList(choices),reserved=numberList(reserveChoices);
       if(!withinLimit(initial)||!withinLimit(reserved))return;
       try{
         const settings={...packetSettings(),unit};
         const first=M.practicePacket(dataset,opt,settings,paper.id,initial);
         const later=M.practicePacket(dataset,opt,settings,paper.id,reserved);
         const body=renderDocument(first,later);
         download('private-paper-'+file+'.'+format,body,format==='html'?'text/html;charset=utf-8':'text/markdown;charset=utf-8');
         planStatus.textContent=label+' is ready to download.';
       }catch(error){planStatus.textContent=error.message;}
     }
     function openSelection(blankSheet,numbers=null,reserve=false){
       if(privateBlocked()||pending||!currentCard())return;
       if(numbers&&(!withinLimit(numbers)||reviewFilter!==$('packet-review').value||cap!==Number($('packet-count').value)))return;
       const initial=numberList(choices);
       if(reserve&&(!withinLimit(initial)||numbers.some(n=>initial.includes(n))))return;
       $('packet-sitting').value=paper.id;
       if($('packet-sitting').value!==paper.id)return;
       packetUnits();
       $('packet-unit').value=unit;
       if($('packet-unit').value!==unit)return;
       buildPacket(numbers);
       if(numbers&&packet){
         if(reserve)packet.worksheetRole='reserve';
         exactSelectionCurrent=()=>currentCard()&&JSON.stringify(numberList(reserve?reserveChoices:choices))===JSON.stringify(numbers)&&
           (!reserve||JSON.stringify(numberList(choices))===JSON.stringify(initial));
       }
       if(blankSheet&&packet&&showAttemptSheet())return;
       $('packet-title').focus();
     }
     const sheet=el('button','Prepare blank attempt sheet','cross-sheet private');
     sheet.type='button';
     sheet.setAttribute('aria-label','Prepare blank attempt sheet for '+unit+' in '+paper.examYear+' '+paper.sitting+' '+paper.medium);
     button.addEventListener('click',()=>openSelection(false));
     sheet.addEventListener('click',()=>openSelection(true));
     exact.addEventListener('click',()=>openSelection(true,numberList(choices)));
     reserveButton.addEventListener('click',()=>openSelection(true,numberList(reserveChoices),true));
     for(const doc of documents)doc.button.addEventListener('click',()=>downloadDocument(doc));
     group.append(button,sheet,exact,panel);
   }
   results.append(group);
 }
}
$('cross-unit').addEventListener('change',()=>{
 if(currentAnalysis&&!$('historical-records').hidden)renderCrossUnits(currentAnalysis,options(),false);
});
$('cross-topics').addEventListener('change',()=>{
 if(currentAnalysis&&!$('historical-records').hidden)renderCrossUnits(currentAnalysis,options(),false);
});
function renderHistorical(analysis,opt){
 positionSittings(analysis);
 const eligible=opt.subject==='physics'||opt.subject==='chemistry';
 $('historical-controls').hidden=!eligible;
 const section=$('historical-records'),list=$('historical-list'),summary=$('historical-summary');
 list.replaceChildren();summary.textContent='';
 const first=Math.max(1980,opt.from),last=Math.min(1999,opt.to);
 section.hidden=!eligible||first>last;
 if(section.hidden){clearCrossUnits();return;}
 renderCrossUnits(analysis,opt);
 const years=analysis.coverage.filter(row=>row.year>=first&&row.year<=last);
 const papers=analysis.papers.filter(p=>p.examYear>=first&&p.examYear<=last);
 const missing=years.filter(row=>!row.registered).map(row=>row.year);
 summary.textContent=(years.length-missing.length)+' of '+years.length+' examination years have a matching sitting. '+
   (missing.length?'No matching record for '+missing.join(', ')+'.':'Every year in this selection has a matching record.');
 for(const paper of [...papers].sort((a,b)=>a.examYear-b.examYear||a.sitting.localeCompare(b.sitting))){
   const row=el('article'),heading=el('h3',paper.examYear+' · '+paper.sitting);
   const assigned=[...M.counts(paper)].reduce((total,[unit,n])=>total+(M.heldUnit(unit)?0:n),0);
   const numbered=paper.questions.length;
   const verified=paper.questions.filter(q=>M.questionReview(paper,q)==='reviewed').length;
   row.append(heading,el('p',paper.medium+' · '+paper.syllabus),
     el('p',assigned+' assigned to named units · '+numbered+' numbered references · '+verified+' question-reviewed.'),
     el('p',paper.expectedQuestions===null?'Original paper length unconfirmed.':'Declared paper length: '+paper.expectedQuestions+' MCQs.'),
     el('small',paper.source.label+' · '+paper.source.locator));
   row.append(historicalPositions(paper));
   if(numbered&&!privateBlocked()){
     const button=el('button','Practise this sitting');
     button.type='button';
     button.setAttribute('aria-label','Practise '+paper.examYear+' '+paper.sitting+' '+paper.medium);
     button.addEventListener('click',()=>{
       if(privateBlocked()||pending||currentAnalysis!==analysis||JSON.stringify(options())!==JSON.stringify(opt))return;
       $('packet-sitting').value=paper.id;
       if($('packet-sitting').value!==paper.id)return;
       packetUnits();$('packet-unit').value='';buildPacket();$('packet-title').focus();
     });
     row.append(button);
   }
   list.append(row);
 }
}
$('historical-range').addEventListener('click',()=>{
 if(!active||!['physics','chemistry'].includes($('subject').value))return;
 $('from').value='1980';$('to').value='1999';lastCell=null;
 render();$('historical-records').open=true;
});
// Biology comparisons are confined to the vetted bundle. Rebuild from the
// current scope so a stale selection cannot prepare a different paper.
let bioRevision=0;
let bioAudit40Clear=()=>{},bioAudit40Draft=null,bioJournal41Entries=[],bioJournal41Seq=0,bioAudit40EditingId=null;
function clearBiology(){
 bioAudit40Clear();bioAudit40Clear=()=>{};bioAudit40Draft=null;bioJournal41Entries=[];bioJournal41Seq=0;bioAudit40EditingId=null;
 bioRevision++;
 $('bio-lab').hidden=true;
 for(const name of ['summary','years','ranking','detail','period','unit'])$('bio-'+name).replaceChildren();
 $('bio-form').value='all';
 $('bio-audit').open=false;
}
function renderBiology(analysis,opt,chosen=null){
 if(!analysis||privateData||active!==bundled||opt.subject!=='biology'||opt.medium!=='English'||opt.reviewedOnly){
   clearBiology();return;
 }
 const unit=$('bio-unit').value,form=$('bio-form').value||'all',data=M.biologyComparison(analysis.papers,unit,form);
 if(!data){clearBiology();return;}
 const rev=++bioRevision,signature=JSON.stringify(opt);
 const current=()=>rev===bioRevision&&analysis===currentAnalysis&&active===bundled&&!privateData&&
   !timedRun&&!pending&&readingImport!==importRevision&&JSON.stringify(options())===signature&&
   $('bio-form').value===form&&$('bio-unit').value===unit;
 $('bio-lab').hidden=false;
 $('bio-unit').replaceChildren(new Option('All units',''),...data.units.map((u,i)=>new Option('U'+(i+1)+' · '+u,u)));
 $('bio-unit').value=unit;$('bio-form').value=form;
 const rows=data.rows,n=rows.length;
 const focused=rows.find(r=>r.year===chosen)??[...rows].reverse().find(r=>r.matches.length)??rows[n-1];
 $('bio-period').textContent=n===1?String(rows[0].year):rows[0].year+'–'+rows[n-1].year;
 const summary=$('bio-summary');
 summary.replaceChildren();
 for(const [value,label] of [[data.matches+' / '+data.slots,'Matching positions'],[data.observedYears+' / '+n,'Years with matches'],[data.excluded,'Set aside'],[data.differences,'Unit disagreements']]){
   const card=el('div');card.append(el('strong',String(value)),el('span',label));summary.append(card);
 }
 const rank=$('bio-ranking');rank.replaceChildren();
 data.units.forEach((name,i)=>{
   const button=el('button'),meter=el('progress');
   button.type='button';button.dataset.bioUnit=String(i+1);
   button.setAttribute('aria-pressed',String(name===unit));
   meter.max=Math.max(1,...data.counts);meter.value=data.counts[i];meter.setAttribute('aria-hidden','true');
   button.append(el('span','U'+(i+1)),el('span',name),el('strong',String(data.counts[i])),meter);
   button.addEventListener('click',()=>{
     if(!current())return;
     $('bio-unit').value=name===unit?'':name;
     renderBiology(analysis,opt,focused.year);
     rank.children[i].focus();
   });
   rank.append(button);
 });
 const years=$('bio-years');years.replaceChildren();
 rows.forEach((row,i)=>{
   const button=el('button'),strip=el('span',undefined,'bio-strip');
   button.type='button';button.dataset.bioYear=String(row.year);
   button.setAttribute('aria-pressed',String(row===focused));
   button.setAttribute('aria-label',row.year+' · '+row.matches.length+' of '+row.n+' matches · '+row.excluded.length+' set aside');
   strip.setAttribute('aria-hidden','true');
   for(let k=data.from;k<=data.to;k++){
     const mark=el('span',undefined,row.excluded.includes(k)?'bio-gap':row.matches.includes(k)?'bio-hit':'bio-rest');
     strip.append(mark);
   }
   button.append(el('strong',String(row.year)),strip,el('span',row.matches.length+' / '+row.n));
   button.addEventListener('click',()=>{
     if(!current())return;
     renderBiology(analysis,opt,row.year);years.children[i].focus();
   });
   years.append(button);
 });
 const detail=$('bio-detail'),label=unit||'All units';
 const numbers=list=>list.length?list.map(k=>'Q'+k).join(' · '):'None';
 detail.replaceChildren(el('h3',focused.year+' · '+label+' · Q'+data.from+'–'+data.to),
  el('p',focused.matches.length?'Matching references · '+numbers(focused.matches):'No matching assigned references in this selection.'),
  el('p','Set aside across this range · '+numbers(focused.excluded),'quiet'),
  el('p','Unit disagreements · '+numbers(focused.differences),'quiet'));
 if(focused.conflicts.length)detail.append(el('p','The 2019 legacy map still includes '+numbers(focused.conflicts)+'. Check those labels before practising.','bio-caution'));
 if(privateBlocked())return;
 const actions=el('div',undefined,'actions');
 const inspect=el('button','Inspect '+focused.year+' map');inspect.type='button';
 inspect.id='bio-map';actions.append(inspect);
 const go=prepare=>{
   if(!current()||privateBlocked())return;
   const paper=analysis.papers.find(p=>p.id===focused.id);
   if(!paper)return;
   $('position-paper').value=paper.id;
   renderPositionMap(focused.matches.length?unit:'',focused.matches[0]??null);
   if(prepare&&timedReady(timedView)&&timedView.paper===paper&&timedView.unit===unit){
     setTimedRange(timedView,data.from,data.to);
     $('timed-title').focus();
   }else $('position-title').focus();
 };
 inspect.addEventListener('click',()=>go(false));
 const review=$('packet-review').value;
 if(focused.matches.length&&!focused.conflicts.length){
   if(['any','provisional'].includes(review)){
     const prepare=el('button','Prepare timed set');prepare.type='button';prepare.id='bio-prepare';
     prepare.addEventListener('click',()=>{if(review===$('packet-review').value)go(true);});
     actions.append(prepare);
   }else detail.append(el('p','Your practice review filter excludes provisional references.','quiet'));
 }
 detail.append(actions);
 bioAudit40Clear=mountBioAudit40(detail,focused.year,current,download);
}
for(const name of ['unit','form']){
 $('bio-'+name).addEventListener('change',()=>{
   if(currentAnalysis&&!timedRun)renderBiology(currentAnalysis,options());
 });
}
$('packet-review').addEventListener('change',()=>{
 if(currentAnalysis&&!timedRun&&!$('bio-lab').hidden)renderBiology(currentAnalysis,options());
});
function clearAnalysis(){
 clearBiology();
 clearPositionMap();
 clearCrossUnits();
 $('historical-list').replaceChildren();$('historical-summary').textContent='';$('historical-records').hidden=true;
 $('historical-controls').hidden=!active||!['physics','chemistry'].includes($('subject').value);
 currentAnalysis=null;
 lastCell=null;
 for(const id of ['pair-reference','pair-comparison','pair-sources','pair-table','pair-summary'])$(id).replaceChildren();
 $('pair-reference').disabled=true;$('pair-comparison').disabled=true;$('pair-scroll').hidden=true;
 $('dataset-title').textContent='Paper inventory';
 $('inspect-title').textContent='Inspect a cell';
 for(const id of ['dataset-notes','metrics','coverage','heatmap','ranking','inspector','packet-inventory','unit-history-status','history-groups','history-unit'])$(id).replaceChildren();
 $('packet-unit').replaceChildren(new Option('All named units',''));
 $('history-unit').disabled=true;
 $('packet-sitting').replaceChildren(new Option('All matching sittings',''));
}
function render(){clearPacket();render34();shelfRender34();if(!active)return;const opt=options();if(!Number.isInteger(opt.from)||!Number.isInteger(opt.to)||opt.from<M.SUBJECTS[opt.subject].start||opt.to>maxYear||opt.from>opt.to){clearAnalysis();status('Choose a valid examination-year interval within this subject’s requested scope.');return;}const a=M.analyse(active,opt);currentAnalysis=a;renderHistorical(a,opt);renderBiology(a,opt);$('dataset-title').textContent=active.title;$('dataset-notes').textContent=privateData?active.notes:active.notes.replace('Biology has 50 provisional 2019 references, including Q42 with an unresolved unit.', 'Biology has 350 English references for 2019 to 2025. The main map preserves 2019 labels. The comparison sets aside disputed assignments.');$('metrics').replaceChildren();for(const [value,label]of [[a.papers.length,'registered paper sittings'],[a.total,'observed primary-unit MCQs'],[a.expected===null?'Unknown':a.expected,'declared expected MCQs'],[a.reviewedQuestions,'locally declared question-reviewed MCQs']]){const c=el('div',undefined,'metric');c.append(el('strong',String(value)),el('span',label));$('metrics').append(c);}
 $('coverage').replaceChildren();for(const c of a.coverage){const fully=c.registered&&c.complete===c.registered,reviewed=fully&&c.questionReviewed===c.registered,tile=el('div',String(c.year),'year'+(c.registered?' present':'')+(reviewed?' reviewed':''));tile.append(el('span',!c.registered?'— Missing':(reviewed?'✓ ':fully?'● ':'◐ ')+c.registered+' sitting'+(c.registered===1?'':'s')));tile.title=!c.registered?'No record is available; this is not a zero count.':c.questionReviewed+' complete question-reviewed; '+c.complete+' complete declared mappings';$('coverage').append(tile);}
 const table=$('heatmap');table.replaceChildren();const caption=el('caption',M.SUBJECTS[opt.subject].name+' · '+opt.medium+' · '+opt.from+'–'+opt.to+' · '+(opt.reviewedOnly?'Question-reviewed only':'Includes inherited/provisional classifications')+' · '+(a.expected===null?'Unknown total denominator':a.total+' / '+a.expected+' declared questions observed')+'. Review labels describe the supplied records, not an independent certification.');table.append(caption);if(!a.units.length){const body=el('tbody'),row=el('tr'),cell=el('td','No eligible topic records. Missing data is not zero frequency.','empty');row.append(cell);body.append(row);table.append(body);}else{const head=el('thead'),hr=el('tr');hr.append(el('th','Primary unit'));for(const y of a.years){const th=el('th',String(y));th.scope='col';hr.append(th);}head.append(hr);table.append(head);const body=el('tbody');let first=true;for(const [ri,r]of a.cells.entries()){const tr=el('tr'),th=el('th',r.unit);th.scope='row';tr.append(th);for(const [ci,c]of r.years.entries()){const td=el('td');if(c.count===null)td.textContent='—';else{const useShare=$('metric').value==='share',value=useShare?c.share:c.count,label=value===null?'?':useShare?value.toFixed(1):String(value),heat=value===null?0:Math.min(5,Math.ceil(value/(useShare?6:3))),button=el('button',label,'h'+heat);button.type='button';button.dataset.row=String(ri);button.dataset.col=String(ci);button.tabIndex=first?0:-1;first=false;button.setAttribute('aria-label',r.unit+', '+c.year+': '+(value===null?'unknown denominator':label+(useShare?' percent of declared paper size':' observed MCQs'))+(c.complete?'':', partial classification'));button.addEventListener('click',()=>{table.querySelectorAll('button').forEach(b=>b.tabIndex=-1);button.tabIndex=0;inspect(c.year,r.unit);if(!M.heldUnit(r.unit)&&$('history-unit').value!==r.unit){$('history-unit').value=r.unit;renderUnitHistory();}});td.append(button);}tr.append(td);}body.append(tr);}table.append(body);}
 $('ranking').replaceChildren();if(!a.ranking.length)$('ranking').append(el('p','No eligible classifications in this selection.'));else{const list=el('ol');for(const r of a.ranking){const li=el('li');li.append(el('strong',r.unit),el('span',r.count+' MCQs · '+(r.observedShare===null?'Unknown share':r.observedShare.toFixed(1)+'%')+' of observed classifications · present in '+r.papersHit+'/'+r.papersObserved+' registered papers'));list.append(li);}$('ranking').append(list);}if(lastCell&&a.papers.some(p=>p.examYear===lastCell.year)&&a.units.includes(lastCell.unit))inspect(lastCell.year,lastCell.unit);else{$('inspect-title').textContent='Inspect a cell';$('inspector').replaceChildren(el('p','Select a populated heatmap cell to inspect its exact source and review status.'));lastCell=null;}$('original').disabled=!originalFile||privateBlocked();packetSittings();packetUnits();historyUnits(a);}
function closePreview(){
 pending=null;
 if($('preview').open)$('preview').close();
 $('preview-details').textContent='';
 $('preview-summary').textContent='';
 $('import').value='';
}
// Begin Stage 34 analytics
function a34Model(sessions){
 const seen=new Set(),subjects=new Map(),pending=new Map();
 const empty=()=>({right:0,marked:0,guesses:0,lucky:0,blanks:0,unmarked:0});
 const count=(s,x)=>{
  if(x.state==='blank'){s.blanks++;return;}
  const correct=x.mark==='correct',marked=correct||x.mark==='missed';
  if(x.state==='guessed'){
   s.guesses++;
   if(correct)s.lucky++;
  }
  if(!marked){s.unmarked++;return;}
  s.marked++;
  if(correct)s.right++;
 };
 const ordered=sessions.filter(s=>Number.isFinite(Date.parse(s.at))).slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 for(const session of ordered){
  const {subject,id,paper,year}=session;
  if(seen.has(id)||!session.items.length)continue;
  seen.add(id);
  if(!subjects.has(subject))subjects.set(subject,{subject,sessions:0,units:new Map(),bands:new Map(),issues:new Map(),
   repair:{total:0,right:0,missed:0,guess:0}});
  const group=subjects.get(subject);
  group.sessions++;
  const at=Date.parse(session.at),numbers=new Set();
  for(const x of session.items){
   if(numbers.has(x.number))continue;
   numbers.add(x.number);
   const unit=x.unit||null;
   if(!group.units.has(unit))group.units.set(unit,{unit,...empty(),sessions:new Set()});
   const row=group.units.get(unit);
   row.sessions.add(id);
   count(row,x);
   const band=x.confidence||'unknown';
   if(x.state!=='blank'){
    if(!group.bands.has(band))group.bands.set(band,empty());
    count(group.bands.get(band),x);
   }
   const marked=x.state!=='blank'&&['correct','missed'].includes(x.mark);
   if(unit&&marked&&x.mark==='missed'&&x.family){
    const key=JSON.stringify([unit,x.family]);
    if(!group.issues.has(key))group.issues.set(key,{unit,family:x.family,ids:new Set(),questions:new Set()});
    const issue=group.issues.get(key);
    issue.ids.add(id);
    issue.questions.add(year+' Q'+x.number);
   }
   const ref=JSON.stringify([subject,paper,year,x.number]);
   const since=(at-pending.get(ref))/3600000;
   if(marked&&since>=24&&since<=72){
    if(x.state==='guessed')group.repair.guess++;
    else if(x.mark==='correct')group.repair.right++;
    else group.repair.missed++;
    pending.delete(ref);
   }
   if(x.repaired){
    group.repair.total++;
    pending.set(ref,at);
   }
  }
 }
 return [...subjects.values()];
}
function analytics34(sessions,box){
 box.replaceChildren();
 const groups=a34Model(sessions);
 if(!groups.length){
  box.append(el('p','Record a timed set to compare units. Unmarked responses will stay separate from scores.','quiet'));
  return;
 }
 const rate=r=>r.marked?r.right+'/'+r.marked+' · '+Math.round(100*r.right/r.marked)+'%':'No marks';
 const heat=r=>!r.marked?'empty':r.marked<5?'small':r.right/r.marked>=.8?'strong':r.right/r.marked>=.6?'mid':'low';
 const note=text=>el('p',text,'quiet');
 for(const g of groups){
  const panel=el('section',undefined,'a34');
  panel.append(el('h3',g.subject[0].toUpperCase()+g.subject.slice(1)+' · '+g.sessions+' saved set'+(g.sessions===1?'':'s')),
   note('Correct / marked attempts, including guesses and retries. Under five marks stays neutral. Colour bands start at 60% and 80%. Unit tags are provisional.'));
  const repeats=[...g.issues.values()].filter(i=>i.ids.size>1).sort((a,b)=>b.ids.size-a.ids.size);
  if(repeats.length){
   const area=el('div',undefined,'a34-repeat');
   area.append(el('strong','Repeated misses across sets'));
   for(const issue of repeats.slice(0,4)){
    const family=repairFamilies.find(f=>f[0]===issue.family);
    const refs=[...issue.questions];
    area.append(el('p',issue.unit+' · '+(family?.[1]||issue.family)+' · '+issue.ids.size+' sets · '+refs.length+' distinct reference'+(refs.length===1?'':'s')+' ('+refs.slice(-3).join(', ')+')'));
    if(family)area.append(note(family[2]));
   }
   if(repeats.length>4)area.append(note('Showing four of '+repeats.length+' recurring patterns, ordered by set count.'));
   panel.append(area);
  }else panel.append(note('No repeated tagged misses in the same known unit across distinct sets.'));
  const grid=el('div',undefined,'a34-grid');
  const ordered=[...g.units.values()].sort((a,b)=>(b.marked-b.right)-(a.marked-a.right)||b.marked-a.marked);
  for(const row of ordered){
   const cell=el('div',undefined,'a34-cell a34-'+(row.unit?heat(row):'empty'));
   cell.append(el('strong',row.unit||'Unit unresolved'),el('b',rate(row)),
    el('span',row.sessions.size+' set'+(row.sessions.size===1?'':'s')+' · '+(row.marked-row.right)+' missed'),
    el('span',row.guesses+' guessed · '+row.lucky+' guessed right'),
    el('span',row.unmarked+' unmarked · '+row.blanks+' blank'));
   grid.append(cell);
  }
  panel.append(grid);
  const detail=el('details');
  detail.append(el('summary','Confidence and delayed checks'));
  detail.append(note('Compare stated confidence with marked accuracy. Guesses count toward accuracy and are also shown separately.'));
  for(const level of ['high','medium','low','unknown']){
   const band=g.bands.get(level);
   if(!band)continue;
   const label=level==='unknown'?'Unrated':level[0].toUpperCase()+level.slice(1);
   detail.append(el('p',label+' · '+rate(band)+' · '+(band.marked-band.right)+' missed · '+band.guesses+' guessed · '+band.unmarked+' unmarked'));
  }
  if(!g.bands.size)detail.append(note('No answered items yet.'));
  const high=g.bands.get('high');
  if(high&&high.marked>high.right)detail.append(note('Start with a high-confidence miss. Identify the assumption that made the wrong option seem certain.'));
  const r=g.repair,matched=r.right+r.missed+r.guess;
  detail.append(el('h4','Same-question check · 24–72 h'),
   el('p',matched+' of '+r.total+' repairs matched · '+r.right+' correct without guessing · '+r.missed+' missed without guessing · '+r.guess+' guessed · '+(r.total-matched)+' unmatched'),
   note('Uses save times as estimates for repair and retest. A new repair replaces an unmatched one for that item. Only the first marked repeat in the window counts. Unmatched repairs have no recorded outcome. This does not prove retention or fresh transfer.'));
  panel.append(detail);
  box.append(panel);
 }
}
// End Stage 34 analytics

// Stage 34. Derive private follow-ups from the saved sessions, never from a download.
function retestQueue34(sessions,now,evidence=typeof proof37==='undefined'?null:proof37){
 const day=86400000, pending=new Map(), unresolved=new Map(), clocks=new Set();
 const events=sessions.map(session=>({session,time:Date.parse(session.at)})).sort((a,b)=>a.time-b.time);
 for(const {session,time} of events){
   if(!Number.isFinite(time)||time>now){clocks.add(session.id);continue;}
   for(const item of session.items){
     const key=JSON.stringify([session.subject,session.year,session.paper,item.number]);
     const entry={session,item,time};
     const prior=pending.get(key);
     const check=item.mark!=='correct'&&item.mark!=='missed'&&item.state!=='blank';
     if(check)unresolved.set(key,entry);
     else unresolved.delete(key);
     if(prior?.start!==undefined&&item.state==='answered'&&item.mark==='correct'&&evidence?.get(session.id)?.items.some(x=>x.number===item.number&&x.aid==='help')){
       pending.set(key,{...prior,afterHelp:true,time,start:time+day,end:time+3*day});
     }else if(item.state==='blank'||item.state==='guessed'||item.mark==='missed'){
       if(item.repaired===true){
         pending.set(key,{...entry,start:time+day,end:time+3*day});
       }else pending.set(key,{...entry,reason:'Repair first'});
     }else if(!check&&item.state==='answered'&&item.mark==='correct'){
       if(item.confidence==='low'||item.confidence==='unknown'){
         if(!prior)pending.set(key,{...entry,reason:'Recheck low confidence'});
       }else if(prior&&prior.start!==undefined&&time>=prior.start){
         // Preserve historical scheduling for marks-only exports. A captured attempt
         // must independently qualify before retiring a scheduled retest.
         const proof=evidence?.get(session.id);
         if(proof){
          const v=verdict37({at:new Date(prior.time).toISOString()},session,item,proof);
          if(v.passed||v.timing==='late'&&v.reason==='confirmed')pending.delete(key);
         }else pending.delete(key);
       }else if(prior?.reason==='Recheck low confidence'&&time>prior.time)pending.delete(key);
     }
   }
 }
 const groups=new Map(),windows=new Set();
 const order=['Repair first','Overdue','Due now','Check marking','Recheck low confidence','Upcoming'];
 for(const key of new Set([...pending.keys(),...unresolved.keys()])){
   const p=pending.get(key),open=unresolved.get(key);
   const e=p||open;
   const label=p?(p.reason||(now<p.start?'Upcoming':now>p.end?'Overdue':'Due now')):'Check marking';
   if(p?.end>now)windows.add(p.start);
   const id=JSON.stringify([label,e.session.id,e.start||0,!!e.afterHelp]);
   if(!groups.has(id))groups.set(id,{...e,label,numbers:[],unmarked:[]});
   const group=groups.get(id);
   group.numbers.push(e.item.number);
   if(open)group.unmarked.push(e.item.number);
 }
 const rows=[...groups.values()].sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label)||a.time-b.time);
 return {rows,windows:[...windows].sort((a,b)=>a-b),clockIssues:clocks.size};
}
function retestCalendar34(windows,now){
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Powerhouse//Private review windows//EN','CALSCALE:GREGORIAN'];
 const starts=new Set(windows.filter(t=>Number.isFinite(t)&&t+172800000>now).map(t=>Math.floor(t/1000)*1000));
 if(!starts.size)return '';
 for(const start of starts){
   lines.push('BEGIN:VEVENT','UID:review-'+start+'@powerhouse.invalid','DTSTAMP:'+stamp(now),
     'DTSTART:'+stamp(start),'DTEND:'+stamp(start+172800000),'CLASS:PRIVATE','TRANSP:TRANSPARENT',
     'SUMMARY:Study review window','DESCRIPTION:Choose a short time to practise from memory.','END:VEVENT');
 }
 return [...lines,'END:VCALENDAR',''].join('\r\n');
}
function retests34(sessions,box,practice){
 box.replaceChildren();
 if(privateBlocked())return;
 const now=Date.now(),{rows,windows,clockIssues}=retestQueue34(sessions,now);
 const pane=el('section',undefined,'queue34');
 const valid=()=>!privateBlocked()&&pane.isConnected!==false&&pane.parentNode===box;
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const list=ns=>ns.map(n=>'Q'+n).join(', ');
 const refresh=el('button','Refresh queue');
 refresh.type='button';
 refresh.addEventListener('click',()=>{if(valid()){retests34(sessions,box,practice);showCalendar35();insights36();jumps36(ready34());}});
 pane.append(el('h3','Retest queue'),el('p','Sri Lanka time · '+fmt.format(now)+'. Retest 24–72 hours after saving a repair. Early correct answers leave the prompt open.'),refresh);
 if(clockIssues)pane.append(el('p','Check your clock. Sessions with future or invalid times were left out.'));
 if(!rows.length)pane.append(el('p','No outstanding checks in the available history.'));
 for(const row of rows){
   const card=el('div',undefined,'queue34-row'),s=row.session;
   const subject={biology:'Biology',chemistry:'Chemistry',physics:'Physics'}[s.subject];
   card.append(el('strong',row.label+' · '+subject+' '+s.year+(/-II$/.test(s.paper)?' · Paper II':' · Paper I')+' · '+list(row.numbers)));
   if(row.afterHelp)card.append(el('p','Help recorded. The 24–72 hour delay starts again from that save for these questions.'));
   if(row.start!==undefined)card.append(el('p',fmt.format(row.start)+' – '+fmt.format(row.end)));
   if(row.unmarked.length)card.append(el('p','Unmarked · '+list(row.unmarked)+'. Check a verified scheme before recording a mark.'));
   if(row.label==='Repair first')card.append(el('p','Correct the first wrong step. Confirm and save your repair before starting the delay.'));
   if(row.label!=='Upcoming'&&row.label!=='Check marking'){
     const launch=el('button',row.label==='Repair first'?'Prepare repair practice':'Prepare recheck');
     launch.type='button';
     launch.addEventListener('click',()=>{
       if(!valid())return;
       if(Date.now()<row.time||row.start!==undefined&&Date.now()<row.start){retests34(sessions,box,practice);return;}
       practice(s,[...row.numbers]);
     });
     card.append(launch);
   }
   pane.append(card);
 }
 if(windows.length){
   const save=el('button','Download review windows (.ics)');
   save.type='button';
   const note=el('p','Optional Google Calendar import. Each 48-hour window shows as free. Dates are visible to anyone with the file. Choose a private calendar and avoid duplicate imports.');
   note.setAttribute('role','status');
   save.addEventListener('click',()=>{
     if(!valid())return;
     const t=Date.now(),next=retestQueue34(sessions,t);
     if(JSON.stringify(next.windows)!==JSON.stringify(windows)){retests34(sessions,box,practice);return;}
     const file=retestCalendar34(windows,t);
     if(!file)return;
     download('private-paper-retests.ics',file,'text/calendar;charset=utf-8');
     note.textContent='Download requested. Import the file yourself into a private calendar. No event was scheduled here.';
   });
   pane.append(save,note);
 }
 box.append(pane);
}


let pageRev34=0;
function reader34(run){
 const slot=$('reader34');slot.replaceChildren();
 const token=++pageRev34;
 if(!run||!ready34()||typeof window.paperPage34!=='function')return;
 const p=run.view.paper;
 if(p.medium!=='English'||p.examYear>=2026)return;
 const pane=el('details'),head=el('summary',run.done?'Check paper or marking scheme':'Read the original paper');
 const controls=el('div',undefined,'actions'),status=el('p','Choose a document. Only catalogued copies can open. Check the printed sitting.','quiet');
 const page=el('div',undefined,'page34');
 const prev=el('button','Previous page'),next=el('button','Next page'),zoom=el('button','Zoom');
 const valid=()=>token===pageRev34&&run===timedRun&&ready34()&&runValid(run);
 const position=positionRead36(run,pane,controls,status,page,show);
 let kind='paper',n=1,rev=0;
 async function show(k,v){
  if(!valid()||(k==='scheme'&&!run.done))return;
  const seq=++rev;
  position.reset();page.replaceChildren();prev.disabled=next.disabled=true;status.textContent='Opening local page…';
  try{
   const res=await window.paperPage34({subject:p.subject,year:p.examYear,kind:k,page:v,second:!!p.second});
   if(!valid()||seq!==rev)return;
   if(!res?.image){status.textContent='No verified local '+k+' for this sitting. Use your own matching copy.';return;}
   kind=k;n=v;position.show(k,v,res.pages);
   const img=el('img');img.alt=p.subject+' '+p.examYear+' '+k+' page '+v;img.src=res.image;
   page.append(img);page.scrollTop=0;page.scrollLeft=0;
   status.textContent=p.examYear+' · '+k+' · page '+n+' of '+res.pages+' · '+(res.label||'Check your edition');
   prev.disabled=n<=1;next.disabled=n>=res.pages;
  }catch{if(valid()&&seq===rev)status.textContent='The local file or page could not be verified.';}
 }
 for(const k of run.done?['paper','scheme']:['paper']){
  const b=el('button',k==='paper'?'Open paper':'Open marking scheme');
  b.type='button';b.addEventListener('click',()=>show(k,run.lastPage36?.[k]||1));controls.append(b);
 }
 prev.disabled=next.disabled=true;
 prev.addEventListener('click',()=>show(kind,n-1));next.addEventListener('click',()=>show(kind,n+1));
 zoom.setAttribute('aria-pressed','false');
 zoom.addEventListener('click',()=>{if(!valid())return;zoom.setAttribute('aria-pressed',String(page.classList.toggle('zoom34')));});
 controls.append(prev,next,zoom);pane.append(head,controls,status,page);slot.append(pane);
}
// Stage 42 Physics structured explorer
const physicsData42={"index":[{"id":"LK-PHY-2025-IIA-Q1","year":2025,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Liquid density · weighted boiling tube","related_NIE_experiments":["9"]},{"id":"LK-PHY-2025-IIA-Q2","year":2025,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Specific heat of lead shot · mixtures","related_NIE_experiments":["25"]},{"id":"LK-PHY-2025-IIA-Q3","year":2025,"q":3,"primary_family":"Prism optics","topic":"Prism index · critical angle","related_NIE_experiments":["18"]},{"id":"LK-PHY-2025-IIA-Q4","year":2025,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · internal resistance of a dry cell","related_NIE_experiments":["34"]},{"id":"LK-PHY-2024-IIA-Q1","year":2024,"q":1,"primary_family":"Measuring instruments","topic":"Micrometer · density of a wire’s material","related_NIE_experiments":["2"]},{"id":"LK-PHY-2024-IIA-Q2","year":2024,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Specific latent heat · steam and water","related_NIE_experiments":["28"]},{"id":"LK-PHY-2024-IIA-Q3","year":2024,"q":3,"primary_family":"Prism optics","topic":"Spectrometer · minimum deviation","related_NIE_experiments":["19","20"]},{"id":"LK-PHY-2024-IIA-Q4","year":2024,"q":4,"primary_family":"Metre bridges","topic":"Metre bridge · temperature coefficient","related_NIE_experiments":["32"]},{"id":"LK-PHY-2023-IIA-Q1","year":2023,"q":1,"primary_family":"Springs or pendulums","topic":"Simple pendulum · finding g","related_NIE_experiments":["10"]},{"id":"LK-PHY-2023-IIA-Q2","year":2023,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Ice · specific latent heat of fusion","related_NIE_experiments":["27"]},{"id":"LK-PHY-2023-IIA-Q3","year":2023,"q":3,"primary_family":"Lenses or microscopes","topic":"Convex lens · focal length and images","related_NIE_experiments":["21.1"]},{"id":"LK-PHY-2023-IIA-Q4","year":2023,"q":4,"primary_family":"Metre bridges","topic":"Metre bridge · wire resistivity","related_NIE_experiments":["2","32"]},{"id":"LK-PHY-2022-IIA-Q1","year":2022,"q":1,"primary_family":"Forces and moments","topic":"Force parallelogram · relative density","related_NIE_experiments":["5"]},{"id":"LK-PHY-2022-IIA-Q2","year":2022,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Specific latent heat of vaporisation","related_NIE_experiments":["28"]},{"id":"LK-PHY-2022-IIA-Q3","year":2022,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · speed of sound","related_NIE_experiments":["14","15"]},{"id":"LK-PHY-2022-IIA-Q4","year":2022,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · compare cell e.m.f.s","related_NIE_experiments":["33"]},{"id":"LK-PHY-2021-IIA-Q1","year":2021,"q":1,"primary_family":"Springs or pendulums","topic":"Spring · period and suspended mass","related_NIE_experiments":["11"]},{"id":"LK-PHY-2021-IIA-Q2","year":2021,"q":2,"primary_family":"Humidity","topic":"Dew point and relative humidity","related_NIE_experiments":["29"]},{"id":"LK-PHY-2021-IIA-Q3","year":2021,"q":3,"primary_family":"Lenses or microscopes","topic":"Travelling microscope · refractive index of a liquid","related_NIE_experiments":["16"]},{"id":"LK-PHY-2021-IIA-Q4","year":2021,"q":4,"primary_family":"Metre bridges","topic":"Metre bridge · wire resistivity and temperature coefficient","related_NIE_experiments":["32"]},{"id":"LK-PHY-2020-IIA-Q1","year":2020,"q":1,"primary_family":"Springs or pendulums","topic":"Spring constant · extension vs load","related_NIE_experiments":[]},{"id":"LK-PHY-2020-IIA-Q2","year":2020,"q":2,"primary_family":"Gas laws or thermal expansion","topic":"Quill tube · Boyle’s law","related_NIE_experiments":["22"]},{"id":"LK-PHY-2020-IIA-Q3","year":2020,"q":3,"primary_family":"Sonometers","topic":"Sonometer · vibrating string","related_NIE_experiments":["12","13"]},{"id":"LK-PHY-2020-IIA-Q4","year":2020,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Cell e.m.f. and internal resistance from V vs I","related_NIE_experiments":["31"]},{"id":"LK-PHY-2019-IIA-Q1","year":2019,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Capillary rise · surface tension","related_NIE_experiments":["41"]},{"id":"LK-PHY-2019-IIA-Q2","year":2019,"q":2,"primary_family":"Conduction","topic":"Searle’s method · thermal conductivity","related_NIE_experiments":["30"]},{"id":"LK-PHY-2019-IIA-Q3","year":2019,"q":3,"primary_family":"Prism optics","topic":"Spectrometer · prism angle and index","related_NIE_experiments":["19","20"]},{"id":"LK-PHY-2019-IIA-Q4","year":2019,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · cell resistance and LEDs","related_NIE_experiments":["34"]},{"id":"LK-PHY-2018-IIA-Q1","year":2018,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Hare’s apparatus · relative density","related_NIE_experiments":["8"]},{"id":"LK-PHY-2018-IIA-Q2","year":2018,"q":2,"primary_family":"Gas laws or thermal expansion","topic":"Charles’s law · trapped gas","related_NIE_experiments":["23"]},{"id":"LK-PHY-2018-IIA-Q3","year":2018,"q":3,"primary_family":"Lenses or microscopes","topic":"Glass block · travelling microscope","related_NIE_experiments":["16"]},{"id":"LK-PHY-2018-IIA-Q4","year":2018,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Photodiode pulses, transformer and Zener regulation","related_NIE_experiments":[]},{"id":"LK-PHY-2017-IIA-Q1","year":2017,"q":1,"primary_family":"Forces and moments","topic":"Moments · balancing a metre rule","related_NIE_experiments":["6"]},{"id":"LK-PHY-2017-IIA-Q2","year":2017,"q":2,"primary_family":"Cooling curves","topic":"Cooling curve · liquid specific heat capacity","related_NIE_experiments":["26"]},{"id":"LK-PHY-2017-IIA-Q3","year":2017,"q":3,"primary_family":"Sonometers","topic":"Sonometer · mass per unit length","related_NIE_experiments":["12","13"]},{"id":"LK-PHY-2017-IIA-Q4","year":2017,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Voltmeter resistance and loading","related_NIE_experiments":[]},{"id":"LK-PHY-2016-IIA-Q1","year":2016,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Bulk density vs material density","related_NIE_experiments":[]},{"id":"LK-PHY-2016-IIA-Q2","year":2016,"q":2,"primary_family":"Humidity","topic":"Dew point and relative humidity","related_NIE_experiments":["29"]},{"id":"LK-PHY-2016-IIA-Q3","year":2016,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · end correction","related_NIE_experiments":["14"]},{"id":"LK-PHY-2016-IIA-Q4","year":2016,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Cell e.m.f. and internal resistance from V vs I","related_NIE_experiments":["31"]},{"id":"LK-PHY-2015-IIA-Q1","year":2015,"q":1,"primary_family":"Springs or pendulums","topic":"Pendulum · timing and g","related_NIE_experiments":["10"]},{"id":"LK-PHY-2015-IIA-Q2","year":2015,"q":2,"primary_family":"Gas laws or thermal expansion","topic":"Pressure law · fixed gas volume","related_NIE_experiments":["24"]},{"id":"LK-PHY-2015-IIA-Q3","year":2015,"q":3,"primary_family":"Lenses or microscopes","topic":"Convex lens · no parallax","related_NIE_experiments":["21.1"]},{"id":"LK-PHY-2015-IIA-Q4","year":2015,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · internal resistance","related_NIE_experiments":["34"]},{"id":"LK-PHY-2014-IIA-Q1","year":2014,"q":1,"primary_family":"Measuring instruments","topic":"Vernier callipers · vessel dimensions","related_NIE_experiments":["1"]},{"id":"LK-PHY-2014-IIA-Q2","year":2014,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Vaporisation · electrical heating","related_NIE_experiments":[]},{"id":"LK-PHY-2014-IIA-Q3","year":2014,"q":3,"primary_family":"Prism optics","topic":"Spectrometer · prism index","related_NIE_experiments":["19","20"]},{"id":"LK-PHY-2014-IIA-Q4","year":2014,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Unknown resistance · V and I","related_NIE_experiments":[]},{"id":"LK-PHY-2013-IIA-Q1","year":2013,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Hydrostatics · upthrust","related_NIE_experiments":[]},{"id":"LK-PHY-2013-IIA-Q2","year":2013,"q":2,"primary_family":"Gas laws or thermal expansion","topic":"Linear expansion of a perforated lead tube","related_NIE_experiments":[]},{"id":"LK-PHY-2013-IIA-Q3","year":2013,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · air column","related_NIE_experiments":["14","15"]},{"id":"LK-PHY-2013-IIA-Q4","year":2013,"q":4,"primary_family":"Metre bridges","topic":"Metre bridge · resistance comparison","related_NIE_experiments":["32"]},{"id":"LK-PHY-2012-IIA-Q1","year":2012,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Stone density · displacement","related_NIE_experiments":[]},{"id":"LK-PHY-2012-IIA-Q2","year":2012,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Ice · specific latent heat of fusion","related_NIE_experiments":["27"]},{"id":"LK-PHY-2012-IIA-Q3","year":2012,"q":3,"primary_family":"Lenses or microscopes","topic":"Convex lens · graph of lens formula","related_NIE_experiments":["21.1"]},{"id":"LK-PHY-2012-IIA-Q4","year":2012,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · internal resistance","related_NIE_experiments":["34"]},{"id":"LK-PHY-2011-IIA-Q1","year":2011,"q":1,"primary_family":"Measuring instruments","topic":"Spherometer · radius of curvature","related_NIE_experiments":["3"]},{"id":"LK-PHY-2011-IIA-Q2","year":2011,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Heat exchange · calorimeter and cup","related_NIE_experiments":["25"]},{"id":"LK-PHY-2011-IIA-Q3","year":2011,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · speed and correction","related_NIE_experiments":["15"]},{"id":"LK-PHY-2011-IIA-Q4","year":2011,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Voltmeter · unknown resistance","related_NIE_experiments":[]},{"id":"LK-PHY-2010-IIA-Q1","year":2010,"q":1,"primary_family":"Springs or pendulums","topic":"Spring · load and extension","related_NIE_experiments":[]},{"id":"LK-PHY-2010-IIA-Q2","year":2010,"q":2,"primary_family":"Humidity","topic":"Humidity · vapour pressure","related_NIE_experiments":["29"]},{"id":"LK-PHY-2010-IIA-Q3","year":2010,"q":3,"primary_family":"Lenses or microscopes","topic":"Microscope · image formation","related_NIE_experiments":[]},{"id":"LK-PHY-2010-IIA-Q4","year":2010,"q":4,"primary_family":"Metre bridges","topic":"Metre bridge · resistance of a coil","related_NIE_experiments":["32"]},{"id":"LK-PHY-2009-IIA-Q1","year":2009,"q":1,"primary_family":"Fluids, density or surface tension","topic":"Hare’s apparatus · liquid columns","related_NIE_experiments":["8"]},{"id":"LK-PHY-2009-IIA-Q2","year":2009,"q":2,"primary_family":"Conduction","topic":"Conduction along a metal rod","related_NIE_experiments":["30"]},{"id":"LK-PHY-2009-IIA-Q3","year":2009,"q":3,"primary_family":"Sonometers","topic":"Sonometer · resonant length","related_NIE_experiments":["12","13"]},{"id":"LK-PHY-2009-IIA-Q4","year":2009,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · e.m.f. comparison","related_NIE_experiments":["33"]},{"id":"LK-PHY-2008-IIA-Q1","year":2008,"q":1,"primary_family":"Springs or pendulums","topic":"Oscillations of a loaded spring","related_NIE_experiments":["11"]},{"id":"LK-PHY-2008-IIA-Q2","year":2008,"q":2,"primary_family":"Conduction","topic":"Searle’s method · conduction","related_NIE_experiments":["30"]},{"id":"LK-PHY-2008-IIA-Q3","year":2008,"q":3,"primary_family":"Prism optics","topic":"Prism · ray path and refraction","related_NIE_experiments":["17"]},{"id":"LK-PHY-2008-IIA-Q4","year":2008,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Ammeter and voltmeter readings","related_NIE_experiments":[]},{"id":"LK-PHY-2007-IIA-Q1","year":2007,"q":1,"primary_family":"Measuring instruments","topic":"Mixed measuring instruments","related_NIE_experiments":["1","2","3"]},{"id":"LK-PHY-2007-IIA-Q2","year":2007,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Specific heat capacity","related_NIE_experiments":["25"]},{"id":"LK-PHY-2007-IIA-Q3","year":2007,"q":3,"primary_family":"Sonometers","topic":"Sonometer · stretched string","related_NIE_experiments":["12","13"]},{"id":"LK-PHY-2007-IIA-Q4","year":2007,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · balance lengths","related_NIE_experiments":["33","34"]},{"id":"LK-PHY-2006-IIA-Q1","year":2006,"q":1,"primary_family":"Springs or pendulums","topic":"Simple pendulum · oscillations","related_NIE_experiments":["10"]},{"id":"LK-PHY-2006-IIA-Q2","year":2006,"q":2,"primary_family":"Cooling curves","topic":"Liquid specific heat by cooling","related_NIE_experiments":["26"]},{"id":"LK-PHY-2006-IIA-Q3","year":2006,"q":3,"primary_family":"Prism optics","topic":"Spectrometer · prism deviation","related_NIE_experiments":["19","20"]},{"id":"LK-PHY-2006-IIA-Q4","year":2006,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Current balance · magnetic force","related_NIE_experiments":[]},{"id":"LK-PHY-2005-IIA-Q1","year":2005,"q":1,"primary_family":"Forces and moments","topic":"Parallelogram of forces","related_NIE_experiments":["5"]},{"id":"LK-PHY-2005-IIA-Q2","year":2005,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Ice · latent heat of fusion","related_NIE_experiments":["27"]},{"id":"LK-PHY-2005-IIA-Q3","year":2005,"q":3,"primary_family":"Sonometers","topic":"Sonometer · resonance","related_NIE_experiments":["12","13"]},{"id":"LK-PHY-2005-IIA-Q4","year":2005,"q":4,"primary_family":"Potentiometers","topic":"Potentiometer · internal resistance","related_NIE_experiments":["34"]},{"id":"LK-PHY-2004-IIA-Q1","year":2004,"q":1,"primary_family":"Measuring instruments","topic":"Micrometer · wire measurements","related_NIE_experiments":["2"]},{"id":"LK-PHY-2004-IIA-Q2","year":2004,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Heat exchange · water and metal","related_NIE_experiments":["25"]},{"id":"LK-PHY-2004-IIA-Q3","year":2004,"q":3,"primary_family":"Lenses or microscopes","topic":"Lens · object and image distances","related_NIE_experiments":["21.1"]},{"id":"LK-PHY-2004-IIA-Q4","year":2004,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Moving-coil galvanometer","related_NIE_experiments":[]},{"id":"LK-PHY-2003-IIA-Q1","year":2003,"q":1,"primary_family":"Fluids, density or surface tension","topic":"U-tube · relative density","related_NIE_experiments":["7"]},{"id":"LK-PHY-2003-IIA-Q2","year":2003,"q":2,"primary_family":"Humidity","topic":"Humidity and vapour pressure","related_NIE_experiments":["29"]},{"id":"LK-PHY-2003-IIA-Q3","year":2003,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · tuning forks","related_NIE_experiments":["14","15"]},{"id":"LK-PHY-2003-IIA-Q4","year":2003,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Circuit · voltmeter resistance","related_NIE_experiments":[]},{"id":"LK-PHY-2002-IIA-Q1","year":2002,"q":1,"primary_family":"Measuring instruments","topic":"Vernier callipers · dimensions","related_NIE_experiments":["1"]},{"id":"LK-PHY-2002-IIA-Q2","year":2002,"q":2,"primary_family":"Heat capacity, exchange or latent heat","topic":"Specific heat of a composite sample","related_NIE_experiments":["25"]},{"id":"LK-PHY-2002-IIA-Q3","year":2002,"q":3,"primary_family":"Resonance tubes","topic":"Resonance tube · speed of sound","related_NIE_experiments":["14"]},{"id":"LK-PHY-2002-IIA-Q4","year":2002,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Milliammeter · resistance scale","related_NIE_experiments":[]},{"id":"LK-PHY-2001-IIA-Q1","year":2001,"q":1,"primary_family":"Springs or pendulums","topic":"Spring extension and friction","related_NIE_experiments":[]},{"id":"LK-PHY-2001-IIA-Q2","year":2001,"q":2,"primary_family":"Humidity","topic":"Vapour pressure and humidity","related_NIE_experiments":["29"]},{"id":"LK-PHY-2001-IIA-Q3","year":2001,"q":3,"primary_family":"Prism optics","topic":"Prism · deviation of light","related_NIE_experiments":["17"]},{"id":"LK-PHY-2001-IIA-Q4","year":2001,"q":4,"primary_family":"Other circuits, meters or magnetism","topic":"Wheatstone bridge · strain gauge","related_NIE_experiments":[]}],"sources":[{"year":2025,"source_type":"Marking scheme scan","language":"EN","locator":"Printed pp. 15–26 · provisional","public_url":""},{"year":2024,"source_type":"Paper + marking scheme","language":"EN","locator":"e-thaksalawa · II pp. 2–8","public_url":"https://e-thaksalawa.moe.gov.lk/lcms/pluginfile.php/51563/mod_resource/content/1/eal_phy_pp_p12_ans_2024.pdf"},{"year":2023,"source_type":"Marking scheme","language":"SI","locator":"Ctech · 2023 (2024)","public_url":"https://ctech.lk/wp-content/uploads/2025/12/2023-AL-Physics-Marking-Scheme-.pdf"},{"year":2022,"source_type":"Marking scheme","language":"EN","locator":"Past Papers WiKi · 2022 (2023)","public_url":"https://pastpapers.wiki/download/24091/2022-a-l-marking-scheme/83883/20222023-al-physics-marking-scheme-english-medium-2.pdf"},{"year":2021,"source_type":"Marking scheme","language":"EN","locator":"Past Papers WiKi · 2021 (2022)","public_url":"https://cdn.pastpapers.wiki/download/12/a-l-physics/31/2021-al-physics-marking-scheme-english-medium.pdf"},{"year":2020,"source_type":"Marking scheme","language":"TA","locator":"Past Papers WiKi · joint scheme","public_url":"https://pastpapers.wiki/download/10405/sinhala/20311/2020-a-l-physics-marking-scheme-tamil-medium.pdf"},{"year":2019,"source_type":"Marking scheme","language":"EN","locator":"Department · joint scheme","public_url":"https://www.doenets.lk/documents/evaluation-reports/old/01%20Physics.pdf"},{"year":2018,"source_type":"Question paper","language":"EN","locator":"Department of Examinations","public_url":"https://doenets.lk/documents/past-papers/01English0102.pdf"},{"year":2017,"source_type":"Question paper","language":"SI","locator":"Department of Examinations","public_url":"https://doenets.lk/documents/past-papers/01sinhala0102-09262019175902.pdf"},{"year":2016,"source_type":"Evaluation report","language":"EN","locator":"Department · section 2.2","public_url":"https://www.doenets.lk/documents/evaluation-reports/al/2016/english/01_Physics_Evaluation_Report%20_2016%20AL_%28E%29.pdf"},{"year":2015,"source_type":"Evaluation report","language":"EN","locator":"Department · section 2.2","public_url":"https://www.exams.gov.lk/documents/evaluation-reports/al/2015/english/Physics%20AL15E.pdf"},{"year":2014,"source_type":"Question paper","language":"SI","locator":"Agaram · Part A","public_url":"https://agaram.lk/sinhala/downloads/gce_al/past/2014/14Aug13PhysicsS_s.pdf"},{"year":2013,"source_type":"Question paper","language":"TA","locator":"Kalvi · Part A","public_url":"https://kalvi.lk/download/exam-paper/79915cddf865440989ee13edfdf493ab73b47540"},{"year":2012,"source_type":"Evaluation report","language":"EN","locator":"Department · Paper II","public_url":"https://www.doenets.lk/documents/evaluation-reports/al/2012/english/Physics%20%281%29.pdf"},{"year":2011,"source_type":"Question paper","language":"SI","locator":"PaperHub · Part A","public_url":"https://paperhub.lk/wp-content/uploads/2024/01/2011_al_physics_past_paper_sinhala_medium_paperhub.pdf"},{"year":2010,"source_type":"Question paper","language":"TA","locator":"Past Papers WiKi · Part A","public_url":"https://pastpapers.wiki/download/7820/gce-a-l/28997/2010-ppr-2.pdf"},{"year":2009,"source_type":"Question paper","language":"TA","locator":"Past Papers WiKi · Part A","public_url":"https://pastpapers.wiki/download/7820/gce-a-l/28994/2009-ppr.pdf"},{"year":2008,"source_type":"Structured paper","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/inbound7272565214442195785.pdf"},{"year":2007,"source_type":"Marking scheme","language":"TA","locator":"Past Papers WiKi · questions 1–4","public_url":"https://pastpapers.wiki/download/7820/gce-a-l/28919/2007.pdf"},{"year":2001,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2001_physics_past_paper.pdf"},{"year":2002,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2002_physics_past_paper.pdf"},{"year":2003,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2003_physics_past_paper.pdf"},{"year":2004,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2004_physics_past_paper.pdf"},{"year":2005,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2005_physics_past_paper.pdf"},{"year":2006,"source_type":"Past-paper collection","language":"TA","locator":"Aswar Physics · Part A","public_url":"https://aswarphysics.weebly.com/uploads/4/6/2/1/46211853/2006_physics_past_paper.pdf"}],"original":[{"id":"ORIGINAL-A1","title":"A floating tube","stem":"A weighted tube floats upright. The cylindrical section has an external cross-sectional area of 2.50 cm². Each time a mass is added, the tube settles at rest without touching the vessel.","parts":[{"part":"a","task":"Explain why the external area is needed.","marks":1,"worked_answer":"The water displaced depends on the tube’s outside volume. The inside diameter would omit the glass wall."},{"part":"b","task":"An extra 6.00 g causes the tube to sink another 3.00 cm. Find the liquid density in kg m⁻³.","marks":2,"worked_answer":"Extra volume = 2.50 × 3.00 = 7.50 cm³. At equilibrium, extra displaced mass = mass added. Thus ρ = 6.00/7.50 = 0.800 g cm⁻³ = 8.00 × 10² kg m⁻³. Allow one mark for volume and one for density."},{"part":"c","task":"Now plot added mass in grams vertically against the extra depth in cm. Give the slope with its unit. How does it change if the area doubles in the same liquid?","marks":2,"worked_answer":"The slope is Δm/Δℓ = 6.00/3.00 = 2.00 g cm⁻¹. It equals ρA, so doubling A gives 4.00 g cm⁻¹. One mark per result."}],"total":5},{"id":"ORIGINAL-A2","title":"Ice in a calorimeter","stem":"A cup and stirrer of combined heat capacity 40 J K⁻¹ contain 0.085 kg of water at 35 °C. Blot ice at 0 °C to remove surface water. Add 0.020 kg of this ice. All the ice melts. The final temperature is 15 °C. Ignore heat transfer to the room. Take c for water as 4,200 J kg⁻¹ K⁻¹.","parts":[{"part":"a","task":"Find the energy released by the water, cup and stirrer together.","marks":1,"worked_answer":"Q = (0.085 × 4,200 + 40)(35 − 15) = 7,940 J."},{"part":"b","task":"Calculate the specific latent heat of fusion of the ice. Show the term for warming the meltwater.","marks":3,"worked_answer":"Warming the meltwater takes 0.020 × 4,200 × 15 = 1,260 J. Melting therefore takes 7,940 − 1,260 = 6,680 J. Divide by 0.020 kg to get 3.34 × 10⁵ J kg⁻¹. Count one mark for each step."},{"part":"c","task":"If some of the mass added was liquid water at 0 °C, would the calculated value be high or low? Explain.","marks":1,"worked_answer":"Too low. The liquid portion needs no energy for melting, yet the calculation divides the fusion energy by the full mass added."}],"total":5},{"id":"ORIGINAL-A3","title":"Two loud maxima","stem":"A tube is closed at one end by water. A 500 Hz tuning fork produces the first two successive resonances at air-column lengths 0.160 m and 0.500 m. Assume one constant end correction.","parts":[{"part":"a","task":"Write the two length equations in terms of the wavelength λ and the end correction e.","marks":2,"worked_answer":"0.160 + e = λ/4 and 0.500 + e = 3λ/4, with all lengths in metres. One mark per equation."},{"part":"b","task":"Use both readings to calculate the speed of sound.","marks":2,"worked_answer":"Subtract to get λ/2 = 0.340 m, so λ = 0.680 m. Then v = fλ = 500 × 0.680 = 340 m s⁻¹. One mark for wavelength and one for speed."},{"part":"c","task":"Find the end correction in millimetres.","marks":1,"worked_answer":"e = 0.680/4 − 0.160 = 0.010 m = 10 mm."}],"total":5},{"id":"ORIGINAL-A4","title":"A loaded cell","stem":"With the load disconnected, a cell balances at 80.0 cm on a uniform potentiometer wire. A 6.0 Ω resistor is then connected across the cell. The new balance length is 60.0 cm. The wire’s potential gradient remains 2.0 V m⁻¹.","parts":[{"part":"a","task":"Calculate the e.m.f. and loaded terminal voltage.","marks":2,"worked_answer":"Without the load, E = 2.0 × 0.800 = 1.6 V. Under load, V = 2.0 × 0.600 = 1.2 V. One mark each."},{"part":"b","task":"Find the internal resistance of the cell.","marks":2,"worked_answer":"V/E = R/(R + r), so r = R(E/V − 1). Substitution gives 6.0 × (1.6/1.2 − 1) = 2.0 Ω. One mark for the relation and one for the result."},{"part":"c","task":"A student says that zero galvanometer current means zero current in the 6.0 Ω resistor. Test the claim with a calculation.","marks":1,"worked_answer":"The load draws V/R = 1.2/6.0 = 0.20 A. Only the detector branch has zero current at balance."}],"total":5}],"retests":[{"id":"ORIGINAL-B1","after":"ORIGINAL-A1","title":"A density graph with reversed axes","task":"A floating tube has external area 4.0 cm². This time plot extra depth vertically against added mass. The slope is 0.25 cm g⁻¹. What is the liquid density in g cm⁻³?","worked_answer":"The slope is 1/(ρA), so ρ = 1/(0.25 × 4.0) = 1.0 g cm⁻³. The axes are reversed from the first practice set.","marks":1},{"id":"ORIGINAL-B2","after":"ORIGINAL-A2","title":"A different heat balance","task":"A 0.20 kg metal block cools from 90 °C to 40 °C, giving 4,500 J to the water and cup together. What is the specific heat capacity of the metal?","worked_answer":"Use Q = mcΔT. Here ΔT = 50 K, so c = 4,500/(0.20 × 50) = 450 J kg⁻¹ K⁻¹.","marks":1},{"id":"ORIGINAL-B3","after":"ORIGINAL-A3","title":"Only the first resonance","task":"For a tube closed at one end, plot the first resonant air length in m against 1/f in seconds. The gradient is 85 m s⁻¹ and the intercept is −0.012 m. Find the speed and end correction.","worked_answer":"L₁ = (v/4)(1/f) − e. Therefore v = 4 × 85 = 340 m s⁻¹ and e = 12 mm.","marks":1},{"id":"ORIGINAL-B4","after":"ORIGINAL-A4","title":"A bridge instead of a potentiometer","task":"A 12 Ω resistor is in the left gap of a metre bridge. An unknown resistance X is on the right. The balance point is 40 cm from the left end. Find X, assuming a uniform wire and negligible end corrections.","worked_answer":"Match left to left. 12/X = 40/60, so X = 18 Ω. The right segment is longer, consistent with the higher resistance.","marks":1}]};
// Stage 42 • Paper II A. Read the original guide without turning every keyword into an extra count.
function physicsModel42(data,notes) {
 const questions=new Map(), sources=new Map(), terms=new Map();
 const normal=s=>String(s).normalize('NFKD').toLowerCase()
   .replace(/e\s*\.?\s*m\s*\.?\s*f\s*\.?s?\b/g,'emf')
   .replace(/\bmeters?\s+bridge/g,'metre bridge')
   .replace(/\bcalipers?\b/g,'callipers').replace(/vaporization/g,'vaporisation')
   .replace(/vapor\b/g,'vapour').replace(/\b(?:question|q)\s*([1-4])\b/g,'q$1')
   .replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 for(const ref of data.sources){
  if(!Number.isInteger(ref.year)||ref.year<2001||ref.year>2025||sources.has(ref.year))throw Error('Invalid source year');
  if(ref.public_url){
   const u=new URL(ref.public_url);
   if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Unexpected source format');
  }
  sources.set(ref.year,ref);
 }
 for(const raw of data.index){
  const {year,q,id,primary_family:family}=raw;
  if(!sources.has(year)||!Number.isInteger(q)||q<1||q>4||id!=='LK-PHY-'+year+'-IIA-Q'+q||questions.has(id)||!family)throw Error('Duplicate or invalid Physics reference');
  const key=year+'-Q'+q, method=notes.methods[key];
  const aliases=[];
  if(/^(Metre bridges|Potentiometers)$/.test(family))aliases.push('null detector balance point balance length galvanometer');
  if(/micrometer/i.test(raw.topic))aliases.push('screw gauge');
  if(/microscope/i.test(raw.topic))aliases.push('travelling microscope');
  if(/Humidity|Cooling curves|Heat capacity/.test(family))aliases.push('thermometer temperature');
  if(/vaporisation/.test(raw.topic.toLowerCase()))aliases.push('vaporisation');
  if(/sonometer/i.test(raw.topic))aliases.push('vibrating string');
  if(/resonance tube/i.test(raw.topic))aliases.push('air column sound');
  const row={...raw,method,ref:sources.get(year)};
  questions.set(id,row);
  terms.set(id,normal([id,year,'q'+q,raw.topic,family,...aliases,...(method?.tags||[]),...raw.related_NIE_experiments.map(n=>'nie '+n)].join(' ')));
 }
 if(questions.size!==100||sources.size!==25)throw Error('Incomplete Physics guide');
 const rows=Array.from(questions.values()).sort((a,b)=>b.year-a.year||a.q-b.q);
 const range=(from,to)=>Number.isInteger(from)&&Number.isInteger(to)&&from>=2001&&to<=2025&&from<=to?rows.filter(r=>r.year>=from&&r.year<=to):[];
 const filter=(input,{query='',position=0,family='',skill='',lang='',unseen=false,checked=false},seen=()=>false)=>{
  const words=normal(query).split(' ').filter(Boolean);
  return input.filter(r=>(!position||position===r.q)&&(!family||family===r.primary_family)&&
   (!lang||lang===r.ref.language)&&(!checked||r.method?.verified===true)&&(!skill||(r.method?.verified===true&&r.method.tags.includes(skill)))&&
   (!unseen||!seen(r))&&words.every(w=>terms.get(r.id).includes(w)));
 };
 function frequency(input,q){
  const selected=new Map(input.filter(r=>r.q===q).map(r=>[r.id,r]));
  const groups=new Map(rows.filter(r=>r.q===q).map(r=>[r.primary_family,[]]));
  for(const r of selected.values())groups.get(r.primary_family).push(r.year);
  return [...groups].map(([family,years])=>({family,years,n:years.length,total:selected.size}));
 }
 return {rows,questions,sources,range,filter,frequency};
}
function printIndex42(rows){
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const content=rows.map(r=>'<tr><th scope="row">'+r.year+' Q'+r.q+'</th><td>'+esc(r.topic)+'</td><td>'+esc(r.ref.language)+' · '+esc(r.ref.source_type)+(r.year===2025?' · provisional':'')+'</td></tr>').join('');
 return '<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'"><title>Physics · Part A index</title><style>body{font:11pt/1.4 system-ui;margin:1.2em;color:#152530}table{border-collapse:collapse;width:100%}tr{break-inside:avoid}td,th{text-align:left;border-bottom:1px solid #aec3ca;padding:.55em;overflow-wrap:anywhere}th{width:22%}h1{font-size:1.6em}@page{margin:14mm}</style><h1>Physics · Paper II · Part A</h1><p>'+rows.length+' selected references · independent study index. EN English, SI Sinhala, TA Tamil. Verify exact edition and amendments before marking.</p><table><thead><tr><th>Exam</th><th>Task</th><th>Source supplied</th></tr></thead><tbody>'+content+'</tbody></table></html>';
}

// Two independently authored voltage and current exercises. Neither changes legacy C4.
const circuit46 = [
 {id:'PH46-LOAD-A',title:'What did the ammeter measure?',minutes:3,
  task:'A resistor and a 2.00 kΩ voltmeter are in parallel. The ammeter is before the junction. Two points on the straight V against I graph are (12.0 mA, 4.80 V) and (20.0 mA, 8.00 V). Find the gradient in Ω and the resistance of the resistor alone. Explain why the two values differ.',
  gradient:400,resistance:500,
  steps:['Convert the current difference to amperes. The gradient is (8.00 − 4.80) V / 0.00800 A = 400 Ω.','The ammeter reads both currents. Subtract the voltmeter conductance from the total conductance.','1/R = 1/400 − 1/2000 = 0.00200 S. Hence R = 500 Ω. The parallel path lowers the measured resistance.']},
 {id:'PH46-LOAD-B',title:'Check a different meter',minutes:3,
  task:'An ammeter reads the combined current of a fixed resistor and a 1.20 kΩ voltmeter across it. At 2.40 V the reading is 10.0 mA. At 6.00 V it is 25.0 mA. Use the gradient of V against I to determine the effective resistance. Then recover the fixed resistance by subtracting the meter current at 6.00 V.',
  gradient:240,resistance:300,
  steps:['The gradient is (6.00 − 2.40) V / 0.0150 A = 240 Ω.','At 6.00 V the voltmeter draws 6.00/1200 A = 5.00 mA. The resistor therefore carries 20.0 mA.','R = 6.00 / 0.0200 = 300 Ω. The resistance of the resistor alone is larger than the gradient.']}
];

// Independent method notes for Physics II A. The flag covers the topic checked
// in the named paper or scheme. The wording and study advice are original.
function physicsMethods42() {
 const methods = {};
 function add(id, basis, tags, measure, plot, error, verified = true) {
  methods[id] = {measure, plot, error, basis, verified, tags};
 }
 const v24 = '2024 English scheme · amendments possible · ';
 const v22 = '2022 (2023) English scheme copy · ';
 const v21 = '2021 (2022) Department scheme · ';
 const v20 = '2020 English joint scheme copy · ';
 const lead23 = '2023 (2024) English paper · ';
 const lead25 = '2025 English · scheme before amendments · ';

 add('2024-Q1', v24+'Q1(c–g), pp. 16–17', ['apparatus'],
  'Measure wire diameter d with a micrometer, length L with a metre rule and mass m with a laboratory balance. Use ρ = 4m/(πd²L) in SI units.',
  '',
  'Subtract the signed zero error before squaring d. Use the ratchet to limit force and sample several positions along the wire.');
 add('2024-Q2', v24+'Q2, pp. 18–20', ['apparatus'],
  'Weigh the calorimeter with stirrer, then with water, then after steam condenses. Use thermometers for the steam, initial water and final mixture. Include condensation and cooling of the condensate.',
  '',
  'A steam trap removes liquid droplets. Counting those droplets as steam underestimates the latent heat. Use the measured boiling point.');
 add('2024-Q3', v24+'Q3, pp. 20–22', ['apparatus'],
  'Use the spectrometer with monochromatic light. Find the prism angle A and the minimum deviation D. In air, n = sin[(A + D)/2] / sin(A/2).',
  '',
  'A stationary reading alone can miss the minimum. Slowly turn the prism table and track the slit image through the telescope until its motion reverses.');
 add('2024-Q4', v24+'Q4(d, f, g), pp. 23–26', ['graph','apparatus'],
  'Keep standard resistance S on the left and the coil on the right. Measure balance length ℓ in cm from the left of the uniform metre bridge and record the bath temperature θ in °C.',
  'Plot (100/ℓ − 1) against θ. Neglecting end corrections, the intercept is R₀/S and the gradient is αR₀/S in °C⁻¹. Divide gradient by intercept to find α.',
  'Long, thin connecting leads add resistance. Use short copper leads of large cross-sectional area.');

 add('2022-Q1', v22+'Q1, pp. 16–18', ['apparatus'],
  'Use a force board, pulleys and a scale drawing. The parallelogram diagonal gives the balancing weight. Repeat with the stopper immersed in water and then in the test liquid.',
  '',
  'Remove attached bubbles and keep the stopper clear of the beaker. Divide the loss of weight in the test liquid by the loss in water. Relative density has no unit.');
 add('2022-Q2', v22+'Q2, pp. 18–20', ['apparatus'],
  'Use a balance and thermometers. Find the mass of steam condensed from the gain in mass. Record steam temperature, initial water temperature and maximum mixture temperature.',
  '',
  'Fit a steam trap to intercept droplets. Include both the heat released by condensation and the heat released as the new water cools.');
 add('2022-Q3', v22+'Q3, pp. 20–23', ['graph','apparatus'],
  'For each tuning fork, measure successive resonant air lengths L₁ and L₂ in the same water-closed tube with a metre rule. A common end correction cancels in the difference.',
  'Plot L₂ − L₁ in m against 1/f in s. Gradient = v/2 in m s⁻¹. For a first-length-only plot the gradient would be v/4.',
  'Locate each maximum from both sides. Use an attached scale to reduce reading error and record the air temperature.');
 add('2022-Q4', v22+'Q4, pp. 23–24', ['apparatus'],
  'Use the same potentiometer wire for both unloaded cells. Find each balance length from the same end at zero detector current. At constant potential gradient, E₁/E₂ = ℓ₁/ℓ₂.',
  '',
  'Changing the current in the main wire changes the potential gradient. Keep the setting fixed and recheck the first balance after measuring the second.');

 add('2021-Q1', v21+'Q1, pp. 16–19', ['graph','apparatus'],
  'For each suspended mass, time several small vertical oscillations with a stopwatch and a fixed pointer. Divide total time by the number of complete cycles.',
  'Plot T² in s² against mass m in kg. Gradient = 4π²/k in s² kg⁻¹. The spring’s own mass can give a non-zero intercept.',
  'Start and stop as the pointer passes the same mark in the same direction. Timing many cycles reduces the fractional effect of reaction time.');
 add('2021-Q2', v21+'Q2, pp. 20–22', ['apparatus'],
  'Use a polished calorimeter, stirrer and thermometer. Note when dew first dulls the surface on cooling and when the shine returns on warming. Estimate the dew point from the mean.',
  '',
  'Exhaled moisture can condense on the vessel. Use a screen that still allows stirring. Read the onset of misting before large drops form.');
 add('2021-Q3', v21+'Q3, pp. 23–25 · liquid sample', ['graph','apparatus'],
  'Use a travelling microscope to focus on the pin before and after adding liquid, then on floating particles at its surface. Find the liquid depth h and apparent upward displacement d. NIE 16 uses a glass block for a related method.',
  'Plot d against h in the same units. The gradient is dimensionless. For near-normal viewing in air, gradient = 1 − 1/n, so n = 1/(1 − gradient).',
  'Keep the optical axis vertical. Approach each focus from the same direction to reduce backlash.');
 add('2021-Q4', v21+'Q4, pp. 26–28 · wire resistivity', ['apparatus'],
  'Use the metre bridge with known R on the left and wire resistance S on the right. With ℓ in cm from the left and negligible end corrections, S = R(100 − ℓ)/ℓ. Use wire length L and diameter d to obtain ρ = Sπd²/(4L).',
  '',
  'Choose R to give balance near the middle of the wire. Measure diameter at several points and convert mm to m before calculating resistivity in Ω m.');

 add('2020-Q1', v20+'Q1, pp. 17–19', ['graph','apparatus'],
  'Read a pointer against a metre rule for each mass on the spring. Subtract the unloaded reading to obtain extension x.',
  'Plot x against mass M. In m and kg the gradient is g/k in m kg⁻¹. Convert cm and g before using k = g/gradient. Plotting x against force instead gives 1/k in m N⁻¹.',
  'Read at eye level after oscillations stop. Remain within the region where extension is proportional to load.');
 add('2020-Q2', v20+'Q2, Boyle’s law and atmospheric pressure', ['graph','apparatus'],
  'Use the quill tube diagram to identify trapped air length ℓ, full tube length L, mercury column length x and vertical height h of the raised end above the other.',
  'For the compressing orientation, plot 1/ℓ against h. With lengths in cm, the gradient has unit cm⁻². Atmospheric pressure in cm of Hg equals (intercept/gradient) × x/L.',
  'The liquid pressure depends on vertical height. Project the mercury column onto the vertical and let the air return to room temperature before taking readings.');
 add('2020-Q3', v20+'Q3(c, h), sonometer', ['graph','apparatus'],
  'Use tuning forks and a sonometer. Measure the vibrating wire length ℓ at fundamental resonance for each frequency f. Keep the tension and wire unchanged.',
  'Plot ℓ in m against 1/f in s. The gradient is half the wave speed in m s⁻¹.',
  'The paper rider can move over a range of lengths. Repeat the resonance search for each fork and average the lengths.');
 add('2020-Q4', '2020 English paper pp. 7–8 · joint scheme copy pp. 25–27', ['graph','apparatus'],
  'Connect the ammeter, tap key, 10 Ω resistor and rheostat in series. Read the voltmeter across the cell with each load.',
  'Plot terminal V in volts against I in mA. From V = E − Ir, the intercept is E in V. With slope in V/mA, r in Ω equals −1000 × slope. With current in A, use −slope.',
  'Read the axis unit before interpreting the gradient. Close the tap key only briefly to reduce heating and discharge.');

 add('2023-Q1', lead23+'pp. 2–3', ['graph','apparatus'],
  'Measure the pendulum length ℓ from pivot to bob centre. Use a stopwatch to time several complete oscillations at small amplitude.',
  'Plot T² in s² against ℓ in cm. Convert the horizontal interval to metres to find g = 4π² Δℓ / Δ(T²) in m s⁻².',
  'Using only the string length omits the bob radius. Release without a push. Check the scale before finding the slope.');
 add('2023-Q2', lead23+'pp. 4–5', ['graph','apparatus'],
  'Use a calorimeter, balance, stirrer and thermometer. Compare heat lost by water and vessel with heat needed to melt ice at 0 °C and warm the meltwater.',
  'Sketch temperature against time. Identify the minimum after adding ice and the subsequent warming by the surroundings.',
  'Blot the ice. Surface water increases the apparent mass of ice yet needs no fusion energy, biasing the estimate low. Check whether the vessel cools below the dew point.');
 add('2023-Q3', lead23+'pp. 5–6 · scheme copy pp. 21–23', ['graph','apparatus'],
  'Locate a real image of an object pin using a convex lens and image pin. Measure distances from the optical centre. Keep a consistent sign convention.',
  'With positive object and image distances, plot 1/v against 1/u. The slope is −1 and the vertical intercept is 1/f. Use the same length unit throughout.',
  'Space out 1/u and leave room on the bench for the image. Move your eye sideways and adjust the image pin until it shows no relative motion against the image.');
 add('2023-Q4', lead23+'pp. 7–8', ['apparatus'],
  'R is on the left and S on the right. Measure ℓ in cm from A. With a uniform bridge wire, S = R(100 − ℓ)/ℓ = k(L + x), where L is hidden and x is exposed.',
  '',
  'Use two balances to find k = ΔS/Δx. Convert k to Ω m⁻¹ before calculating ρ = kπd²/4 with diameter d in m. State the temperature.');

 add('2025-Q1', lead25+'paper pp. 2–3 · scheme pp. 15–18', ['graph','apparatus'],
  'Measure the external diameter of the weighted boiling tube with vernier calipers. For cylindrical area A, added mass Δm = ρAΔℓ. Tube mass and volume below the scale zero affect the intercept.',
  'Plot ℓ in cm against added mass m in g. With A in cm² the slope is 1/(ρA) in cm g⁻¹, so ρ is in g cm⁻³. Multiply by 1000 for kg m⁻³.',
  'Keep the waterline on the cylindrical portion. Check the tube floats upright and clear of the vessel. Do not force the line through the origin.');
 add('2025-Q2', lead25+'paper pp. 4–5 · scheme pp. 19–21', ['apparatus'],
  'Weigh in stages to obtain the masses of lead shot and water. Use the steady initial metal temperature and the highest stirred mixture temperature.',
  '',
  'Balance heat lost by lead against heat gained by the water and copper calorimeter with stirrer. Include both heat capacities in (e)(i). Only (e)(ii) asks you to neglect the vessel contribution.');
 add('2025-Q3', lead25+'paper pp. 6–7 · scheme pp. 22–24', ['apparatus'],
  'Sight through face BC of the equilateral prism and find where the image just disappears. Reconstruct the limiting ray at AC.',
  '',
  'Measure the internal critical angle c from the normal at AC. Halve the angle if you measured the full angle between the two internal segments. In air, n ≈ 1/sin c.');
 add('2025-Q4', lead25+'paper pp. 7–8 · scheme pp. 24–26', ['graph','apparatus'],
  'For a dry cell of e.m.f. E with internal resistance r, vary load R and record potentiometer length ℓ at balance. Keep potential gradient k in V m⁻¹ constant.',
  'Plot 1/ℓ in m⁻¹ against 1/R in Ω⁻¹. With kℓ = ER/(R + r), the gradient is kr/E in Ω m⁻¹ and intercept k/E in m⁻¹. Their ratio gives r. Divide k by the intercept to get E.',
  'At balance, only the detector current vanishes. The load still draws current. Take brief readings to limit drift.');

 const p19='2019 new syllabus · English · ';
 const p18='2018 · scheme before amendments · ';
 add('2019-Q1',p19+'paper pp. 2–3 · scheme pp. 28–30',['graph','apparatus'],
  'Use a clean capillary of radius r and the rise h above the surrounding free surface. Adjust the laboratory jack until the pointer just touches the surface. For a wetting liquid with negligible contact angle, 2πrT = πr²hρg.',
  'Plot h vertically against 1/r. The slope in SI units is 2T/(ρg) in m². Apply the 10⁻³ and 10³ multipliers on the two axes before using T = ρg × slope / 2.',
  'Check that you measured the radius. If the contact angle is appreciable, the vertical component includes its cosine.');
 add('2019-Q2',p19+'paper pp. 4–5 · scheme pp. 30–32',['apparatus'],
  'Searle’s apparatus has two thermometers in the rod and two in the cooling water. Supply steam at A and feed cooling water at M. Wait for steady temperatures. Collect mass m of water over time t.',
  '',
  'Equate kA|Δθrod|/Δx to (m/t)c|Δθwater|. Use probe separation along the rod for Δx and the cross-sectional area for A. State k in W m⁻¹ K⁻¹.');
 add('2019-Q3',p19+'paper pp. 5–7 · scheme pp. 32–34',['graph','apparatus'],
  'The collimator supplies parallel rays. Obtain the angle 2A between the two reflected directions and halve it for the prism angle. Account for a reading crossing zero.',
  'Plot the angle of emergence i₂ against the angle of incidence i₁ in degrees. Where i₁ = i₂, the least deviation D = 2i₁ − A.',
  'Use n = sin((A + D)/2) / sin(A/2) in air. Check that the reflected directions and the transmitted ray were kept distinct.');
 add('2019-Q4',p19+'paper pp. 7–8 · scheme pp. 35–37 · error alternatives require review',['graph','apparatus'],
  'Use a fixed potential gradient. Record the balance length ℓ₀ with no external load and ℓ for each connected load R. Bracket the LED transition when locating the null.',
  'Plot ℓ₀/ℓ against 1/R. The gradient gives the internal resistance r in Ω and the intercept is 1. If instead using 1/ℓ vertically, divide gradient by intercept.',
  'Check the ratio direction. The maximum-error alternatives on scheme p. 36 are inconsistent. For equal length uncertainty and fixed R, test a larger numerator and a smaller denominator directly.');
 add('2018-Q1',p18+'paper pp. 2–3 · scheme pp. 14–17',['graph','apparatus'],
  'In Hare’s apparatus reset the pointers at both beaker surfaces when levels change. With constant offsets x, the pressure balance gives (h_water + x_water)ρ_water = (h_liquid + x_liquid)ρ_liquid.',
  'Plot the other liquid reading against the water reading in the same units. The gradient is water density divided by liquid density. Take the reciprocal for relative density.',
  'Fixed offsets can shift the intercept. Use the taller column to determine how far the readings can be varied.');
 add('2018-Q2',p18+'paper pp. 4–5 · scheme pp. 17–19',['graph','apparatus'],
  'The uniform bore makes gas volume proportional to trapped length. The thread supplies a constant pressure contribution. Add the omitted ring stirrer. Mix the bath and wait for a stationary thread before recording each temperature.',
  'Plot gas length ℓθ vertically against Celsius temperature θ. From ℓθ = ℓ₀(1 + γₚθ), the intercept is ℓ₀ and the gradient is ℓ₀γₚ.',
  'A Celsius graph need not pass through the origin. Divide the gradient by the intercept to obtain γₚ.');
 add('2018-Q3',p18+'paper pp. 5–7 · mixed headers pp. 6–7 · scheme pp. 20–22',['apparatus'],
  'Level the travelling microscope. Focus the cross-wires, then read the position of the bare mark X, the image of X through the block and the powder on top. Adjust vertically without changing telescope focus.',
  '',
  'For near-normal viewing, n = |top − bare| / |top − through|. Use consistent units. Derive the least count as 0.5 mm / 50 = 0.01 mm = 0.001 cm.');
 add('2018-Q4',p18+'paper pp. 7–8 · mixed header p. 7 · scheme pp. 23–24 · circuit discrepancy',['graph','apparatus'],
  'The rheostat controls a motor driving a perforated disc between an LED and a photodiode. Pulses per second equal holes per revolution multiplied by revolutions per second.',
  'Sketch the nonnegative voltage pulses against time. Identify how the step-up transformer and regulation stage affect the next trace. Check which circuit is being used.',
  'Printed paper p. 8 omits a rectifier shown on scheme p. 24. Keep (f)(ii), (f)(iii) and (g) outside independent scoring. Assess the first seven marks only. Do not infer the corrected output from the printed circuit.');

 const p16='2016 English · evaluation report excerpt · ';
 const p17='2017 English local copies · scheme before amendments · ';
 add('2016-Q1',p16+'paper pp. 2–3 · report pp. 27–28',['apparatus'],
  'Count diameters along each edge of the regular packing. Measure the packed volume of the green gram in a dry measuring cylinder. Find the volume of the grains themselves from the rise in water level when they are submerged.',
  '',
  'Packing fraction is the material volume divided by the packed volume. Use packed volume for bulk density and bag capacity, displaced volume for material density. Convert cm³ to m³ before reporting densities in kg m⁻³.');
 add('2016-Q2',p16+'paper pp. 3–4 · report pp. 30–31',['apparatus'],
  'Stir as you add small ice pieces one at a time. Record the temperatures when dew first appears and just disappears on the polished surface. Measure room temperature separately.',
  '',
  'Shield the surface from breath and draughts. Keep the cold saturated air inside with a lid. Relative humidity (%) = 100 × saturation vapour pressure at the dew point divided by saturation vapour pressure at room temperature.');
 add('2016-Q3',p16+'paper pp. 4–5 · report pp. 33–34',['apparatus'],
  'Begin with the water at the top. Lower the reservoir beside the fixed calibrated tube to find the first two resonances. On a displacement diagram place a node at the water and an antinode just outside the open end.',
  '',
  'With one fork, ℓ₀ + e = λ/4 and ℓ₁ + e = 3λ/4. Subtract to remove the common end correction. Use v = 2f(ℓ₁ − ℓ₀) for these successive resonances with lengths in metres.');
 add('2016-Q4',p16+'paper pp. 6–7 · report pp. 36–38 · check the load in (d)',['graph','apparatus'],
  'Adjust the rheostat with the tap key open. Close it briefly to read V and I. Repeat the first setting at the end to check for cell drift.',
  'Plot terminal voltage V against current I in A. From V = E − Ir the intercept is E and the gradient is −r. Choose widely separated points on the fitted line.',
  'The denominator printed on report p. 37 conflicts with the load. Use the 30 Ω load and the 8.6–9.0 V range on the paper. Include the total series internal resistance. The second cell follow-up shares readings with this graph. Recognised data count as practice.');
 add('2017-Q1',p17+'paper pp. 2–3 · scheme pp. 13–15',['graph','apparatus'],
  'Balance the bare rule to locate its centre of gravity G. Keep G on the knife-edge and balance the rock of mass M at distance ℓ₂ against a known mass m at distance ℓ₁ on the opposite side.',
  'Since mℓ₁ = Mℓ₂, plot ℓ₂ vertically against ℓ₁ in the same units. The gradient is m/M. Divide m by the gradient to find M.',
  'Measure both arms from the pivot. Short arms give larger fractional errors. To measure the rule’s own mass, move the pivot between G and the known mass.');
 add('2017-Q2',p17+'paper pp. 3–4 · scheme pp. 16–17',['graph','apparatus'],
  'Record room temperature θ₀. Stir and measure the liquid temperature θ at regular intervals. Compare equal volumes in the same vessel at the same excess temperature so that the heat loss rates are comparable.',
  'Draw θ against time t. Use tangent gradients to plot the positive cooling rate −dθ/dt against θ − θ₀. In the Newton cooling range expect a straight line through the origin.',
  'The scheme uses positive cooling rates despite its derivative notation. Multiply the cooling rate by the combined heat capacity of liquid, vessel, lid and stirrer. The liquid contributes mc, where c is its specific heat capacity.');
 add('2017-Q3',p17+'paper pp. 5–6 · scheme pp. 18–19',['apparatus'],
  'Touch the vibrating fork stem to the sonometer box. Put a paper rider halfway between the bridges. Adjust bridge B to find the length ℓ for which the rider jumps off most rapidly.',
  '',
  'For the fundamental λ = 2ℓ. With tension T = Mg, the mass per unit length is μ = T/(4f²ℓ²) in kg m⁻¹. Convert ℓ to metres before squaring. Increasing T at fixed frequency increases the resonant length.');
 add('2017-Q4',p17+'paper pp. 6–7 · scheme pp. 20–21',['graph','apparatus'],
  'The resistance box R and voltmeter of resistance r₀ are in parallel across XY. The ammeter measures their total current I. Both branches have the potential difference V.',
  'Plot I/V vertically against 1/R. Both axes are in Ω⁻¹. The gradient is 1 and the intercept is 1/r₀. Take the reciprocal of the intercept to obtain r₀.',
  'Distinguish the ideal indicator in the equivalent circuit from the whole voltmeter. The real branch draws current V/r₀ and loads the circuit.');

 const yr13='2013 English reprint · provisional compilation · ';
 const yr14='2014 English reprint · provisional compilation · ';
 add('2013-Q1',yr13+'p. 12 · A-2',['graph','apparatus'],
  'Use a travelling microscope to read the reference ring P and the two liquid surfaces without disturbing the floating tube. Measure both heights from P.',
  'Plot water height ℓ₂ against oil height ℓ₁. For thin walls the gradient is the oil density divided by the water density. Multiply the gradient by the water density.',
  'The mass of the empty tube and its displaced volume below P affect the intercept. For thick walls use the internal area for the oil and the external area for displaced water.');
 add('2013-Q2',yr13+'pp. 12–13 · A-2 · conversion misprint',['graph','apparatus'],
  'Heat the perforated lead tube. Record the thermocouple reading and pointer position X. Align the pointer with its mirror image. The tube extends by (p/q)(X − X₀) with p/q = 2/10.',
  'Plot pointer position X in mm against the temperature rise. Divide the gradient by 5ℓ₀, using mm for ℓ₀ too. The coefficient of linear expansion has unit K⁻¹.',
  'The compilation has a length conversion error. 250 mm is 0.250 m. When checking the minimum length, state the absolute uncertainty assumed.');
 add('2013-Q3',yr13+'pp. 13–14 · A-2 to A-3 · confirm the decimal',['apparatus'],
  'Raise the tube slowly. Measure the first two resonant air lengths from the water surface to the rim. Place the displacement node at the water and the antinode just outside the open end.',
  '',
  'Subtract ℓ₁ + e = λ/4 from ℓ₂ + e = 3λ/4. Then v = 2f(ℓ₂ − ℓ₁). The expression 4(ℓ₁ + e) is a wavelength. The provisional substitution assumes 0.169 m for the first length. The printed decimal is unclear. Verify it on a clean copy before awarding marks.');
 add('2013-Q4',yr13+'p. 14 · A-3',['graph','apparatus'],
  'Put the known resistance R₁ in the left gap and the fixed unknown R₂ on the right. Protect the centre-zero galvanometer. At null measure ℓ from the left end of the wire of length L.',
  'Using R₁/R₂ = ℓ/(L − ℓ), plot 1/ℓ vertically against 1/R₁. The intercept is 1/L. Multiply the gradient by L in the same length unit to get R₂.',
  'Avoid very short balance lengths. A small error in length or the contact position then has a large fractional effect.');
 add('2014-Q1',yr14+'Q-8 · A-2 · confirm the depth',['apparatus'],
  'Close the external jaws and record the signed zero error. Correct the outer diameter D, inner diameter d, height H and cavity depth h. Measure mass M with a balance.',
  '',
  'The solid volume is π(D²H − d²h)/4. Use ρ = M/V with consistent units. Subtracting a +0.2 mm error from 30.2 mm gives 30.0 mm. Check the depth row in the provisional copy before using it.');
 add('2014-Q2',yr14+'Q-8 to Q-9 · A-2 · check the gradient',['graph','apparatus'],
  'After steady boiling begins, record the decrease in the balance reading. Keep the heater submerged. Silvered walls reduce radiation while a vacuum limits conduction and convection.',
  'Plot cumulative mass lost against time. Convert the slope from g min⁻¹ to kg s⁻¹. Neglecting losses, divide heater power by the slope to get the specific latent heat.',
  'Use the table entries 106 g at 8 min and 26 g at 2 min. The alternative numerator in the provisional copy is inconsistent. Distinguish remaining mass from mass lost.');
 add('2014-Q3',yr14+'Q-9 to Q-10 · A-3',['apparatus'],
  'Focus the cross-wires, focus the telescope on a distant object and then adjust the collimator for a sharp slit. Rotate the prism table slowly until the refracted image reverses direction.',
  '',
  'Compare direct and minimum-deviation readings on the same scale. Borrow 60 minutes per degree if needed. In air n = sin[(A + D)/2] / sin(A/2), where A is the prism angle and D the minimum deviation.');
 add('2014-Q4',yr14+'Q-10 · A-3 · check the denominator',['graph','apparatus'],
  'Use one end of the rheostat and the slider. Place the voltmeter across R and the ammeter before the parallel branches. Record total current I and voltage V.',
  'Plot V against total I in A. The gradient Rₑ measures the parallel combination. To recover R, subtract conductances using 1/R = 1/Rₑ − 1/Rᵥ.',
  'For the approximate minimum current the paper uses a 2000 Ω rheostat and a nominal 500 Ω load. The sum is 2500 Ω. One line of the provisional calculation adds an extra 500 Ω.');

// Stage 48 · 2010 English Physics II, Part A. Original study guidance.
// The matching scheme is provisional. Printed page numbers refer to the local scans.
 const provisional10='2010 English paper and provisional scheme · ';
 add('2010-Q1',provisional10+'pp. 14–15 and p. 26',['graph'],
  'The smallest division on the ramp scale is 1 mm. For an ideal spring, the stored energy is ½kx². At the maximum height the gain in gravitational potential energy is Mgh.',
  'Equate the energies to obtain h = kx²/(2Mg). Plot h against x². The gradient is k/(2Mg), so k = 2Mg × gradient.',
  'Check the units of x before squaring. Spread measurements across the x² range, and avoid leaving the middle of the graph empty.');
 add('2010-Q2',provisional10+'pp. 15–16 and pp. 26–27',['apparatus','graph'],
  'Measure the trapped air length and water temperature after equilibrium. Keep the air column below the water level and place the thermometer and scale close to the tube.',
  'Neglecting the water-thread pressure and assuming constant tube area, (100 − p)ℓ/(273 + θ) = (100 − 5) × 3/300. Here p is in kPa and ℓ is in cm.',
  'For a 1 cm water thread, ρgh is about 100 Pa, small beside 100 kPa. A bend in the curve can occur when all the liquid water has evaporated.');
 add('2010-Q3',provisional10+'pp. 16–18 and p. 26',['apparatus'],
  'Trace two rays from each end of the object through the objective. Locate the real inverted intermediate image. Use it as the object for the eyepiece and trace the emerging rays.',
  '',
  'Keep the intermediate image on the correct side of the eyepiece. In the ruled-paper view, compare the apparent spacing of adjacent lines with the original spacing.');
 add('2010-Q4',provisional10+'pp. 18–19 and pp. 26–27',['graph','apparatus'],
  'Identify Rθ as the resistance at θ, R₀ as the resistance at 0 °C and α as the temperature coefficient. Use a bridge to measure resistance while the coil and thermometer share a stirred bath.',
  'Plot Rθ vertically against θ. From Rθ = R₀(1 + αθ), the intercept is R₀ and the gradient is R₀α. Divide gradient by intercept to find α.',
  'A suitable oil reduces electrical conduction between turns and permits a higher temperature range. The measuring current can heat the coil; keep it small and allow the bath to equilibrate.');

// Stage 48 · 2009 English Physics II, Part A. Original study guidance.
// The paper year comes from its printed code. The matching marking material is an answer compilation.
 const matched09='2009 English paper and matching marking material · check edition · ';
 add('2009-Q1',matched09+'pp. 13–14 and p. 26',['apparatus','graph'],
  'Use Hare’s apparatus to compare the heights of the two liquid columns at the same air pressure. Read both heights from their own free surfaces. For the capillary version include the pressure change across each meniscus.',
  'For zero contact angles, h_w = (d_l/d_w)h_l + 2(T_w − T_l)/(d_w g r). Plot h_w against h_l. The gradient gives d_l/d_w and the intercept gives the surface-tension difference.',
  'Use the same units for both heights and the tube radius. Longer columns reduce the fractional effect of a fixed reading uncertainty.');
 add('2009-Q2',matched09+'pp. 14–15 and p. 26',['apparatus','graph'],
  'Steam maintains the hot end of the rod near a constant temperature. Stir the calorimeter water. At steady state the heat conducted through the rod per second equals the heat lost to the surroundings per second.',
  'Use R = 0.16(θ − θ_R) for the heat-loss rate. Then k = RL/[A(100 − θ)] for the stated setup. At 60 °C with room temperature 30 °C, R = 4.8 W.',
  'Distinguish the rate of heat flow from total heat. Strongly insulating the calorimeter changes the heat-loss balance needed for this method.');
 add('2009-Q3',matched09+'pp. 16–17 and pp. 26–27',['apparatus','graph'],
  'Adjust the sonometer bridge until the wire and tuning fork resonate in the fundamental mode. Taking moments about the lever pivot gives T = Mgn for slot n.',
  'From f = (1/2ℓ)√(T/m), plot ℓ² against n. The gradient G = Mg/(4mf²), so f = √[Mg/(4mG)]. Here m is mass per unit length.',
  'Measure the wire diameter with a micrometer to obtain m from its density. Check that the greatest tension at slot 5 stays within the stated limit.');
 add('2009-Q4',matched09+'pp. 18–19 and p. 27',['apparatus','graph'],
  'Use the potentiometer’s fixed potential gradient to compare the balance lengths across R₁ and across R₁ + R₂. Keep the same circuit current for each pair. Adjust R₃ between pairs.',
  'With l₁ across R₁ and l₂ across R₁ + R₂, l₂ = (1 + R₂/R₁)l₁. Plot l₂ against l₁. The voltmeter resistance is R₂ = R₁(gradient − 1).',
  'Check the galvanometer deflections at the two ends of the potentiometer wire. Increase R₃ if the voltmeter approaches full scale. Avoid assuming the voltmeter is ideal.');

// Stage 49 · 2007–2008 English Physics II, Part A.
// Original study guidance based on the local papers and matching marking compilations.
 const matched08='2008 English paper and matching marking material · check edition · ';
 const matched07='2007 English paper and matching marking material · check edition · ';
 add('2008-Q1',matched08+'pp. 15–16 and p. 28',['apparatus','graph'],
  'Place the ruler beside the pointer and measure extension from its unloaded position. In this paper k is expressed in kg m⁻¹, so Mg = kg × e for an ideal spring.',
  'Plot e against M. The gradient is 1/k. For oscillations plot T² against M. Its gradient is 4π²/(kg) and its intercept divided by the gradient is m/3.',
  'Time several oscillations and divide by their number. Distinguish the mass-per-length k used here from the force-per-length spring constant in N m⁻¹.');
 add('2008-Q2',matched08+'pp. 17–18 and p. 28',['apparatus','graph'],
  'Use Searle’s method with steam at one end and flowing water at the other. At steady state compare the temperatures at two positions on the rod and the inlet and outlet water temperatures.',
  'The water gains heat at rate ṁc(θ₄ − θ₃). Equate this to kA(θ₁ − θ₂)/d. For the stated data k = 400 W m⁻¹ K⁻¹.',
  'Collect the water over a measured time. Insulation limits heat loss, including convection that would occur in an air gap.');
 add('2008-Q3',matched08+'pp. 18–20 and pp. 28–29',['apparatus'],
  'At a glass–air boundary, draw the normal first. A ray above the critical angle is totally internally reflected. A ray below it can refract into air.',
  '',
  'For the prism method, mark the faces and use the apparent position of the pin at the onset of disappearance. Measure the angle from the normal. For air outside the glass, sin C ≈ 1/n.');
 add('2008-Q4',matched08+'pp. 20–21 and p. 29',['apparatus'],
  'For a galvanometer with resistance Rg and full-scale current I₀, the full-scale voltage is I₀Rg. Connect a multiplier resistance in series to extend the voltage range.',
  '',
  'For a desired full-scale voltage V, use R = V/I₀ − Rg. Convert milliamperes to amperes before calculating the resistance.');
 add('2007-Q1',matched07+'p. 14 and p. 25',['apparatus'],
  'Use a balance for the sheet mass, a ruler for length and width, and a micrometer for thickness. Take thickness readings at several positions.',
  '',
  'Density is m/(lwt) in consistent units. If m is in grams and l and w are in centimetres, grammage is 10⁴m/(lw) in g m⁻². Measuring a bundle reduces the fractional thickness uncertainty.');
 add('2007-Q2',matched07+'p. 15 and p. 25',['apparatus'],
  'Weigh the calorimeter and stirrer, then with water, and determine the metal mass. Record the initial water temperature and the highest temperature after adding the hot metal balls.',
  '',
  'Set heat lost by the metal equal to heat gained by water, calorimeter and stirrer when losses are negligible. For the stated data c = 2400/(0.3 × 64) = 125 J kg⁻¹ K⁻¹.');
 add('2007-Q3',matched07+'pp. 16–17 and p. 25',['apparatus','graph'],
  'Adjust the sonometer bridge to find the fundamental resonance for each tuning fork. Keep the wire tension fixed. Repeat the balance-length measurement to estimate the range of resonance positions.',
  'Since v = 2fℓ, plot ℓ against 1/f. The gradient is v/2. Use widely separated points on the fitted line and keep the length in metres.',
  'Start with the highest frequency for data collection after checking that the lowest frequency fits the available wire length. Distinguish ruler resolution from the width of the resonance region.');
 add('2007-Q4',matched07+'pp. 17–18 and p. 26',['apparatus','graph'],
  'Use a steady current in the potentiometer wire. Find the approximate null with a brief jockey contact, then close the key for the precise balance. Compare both cells at the same potential gradient.',
  'E₁ = kl₁ and E₂ = kl₂, so E₁/E₂ = l₁/l₂. Vary the primary current between pairs to obtain a graph of l₁ against l₂ with gradient E₁/E₂.',
  'The driving e.m.f. must permit both balance lengths to lie on the wire. If the lengths are too close to the full wire length, increase the available potential gradient with a suitable driving source.');

// Stage 49 · 2001–2006 Physics II, Part A. Original study guidance.
// Each guide refers to a locally matched paper and marking compilation.
 add("2006-Q1",
  "2006 English paper and matching marking material · check edition · pdf pp. 1–2 and scheme p. 26",
  ["graph","apparatus"],
  "For small oscillations use T = 2π√(ℓ/g), with ℓ measured to the centre of the bob. Time several oscillations at the centre crossing.",
  "Plot T² against the measured length L. If ℓ = L + r, the gradient is 4π²/g and the intercept is 4π²r/g.",
  "Time the same number of crossings in the same direction. The bob moves fastest at the centre, making the crossing time easier to identify.");
 add("2006-Q2",
  "2006 English paper and matching marking material · check edition · pdf pp. 1–2 and scheme p. 26",
  ["graph","apparatus"],
  "Compare cooling curves for equal liquid volumes in the same calorimeter. Stir each liquid and compare cooling rates at the same temperature.",
  "At a common temperature, the rate of heat loss is the same under the stated conditions. Equate (C + m c) times the cooling rate for water and for the liquid.",
  "Include the calorimeter and stirrer heat capacity C. Use the time intervals over the same temperature range.");
 add("2006-Q3",
  "2006 English paper and matching marking material · check edition · pdf pp. 2–3 and scheme pp. 26–27",
  ["apparatus"],
  "Adjust the eyepiece for sharp cross-wires, then focus the telescope and collimator. Level the prism table and use a narrow vertical slit.",
  "",
  "Find the two reflected slit positions to obtain the prism angle. At minimum deviation D, n = sin[(A + D)/2] / sin(A/2). Use the correct angular units.");
 add("2006-Q4",
  "2006 English paper and matching marking material · check edition · pdf pp. 2–3 and scheme p. 27",
  ["graph","apparatus"],
  "In the current balance, the field of the long straight wire is B = μ₀I/(2πh). The force on the parallel segment of length b is B i b.",
  "Balance the magnetic torque against the rider torque mgΔx. With lever arm a, I = 2πhmgΔx/(μ₀ i a b). If the currents are in series, solve for I².",
  "Check which current is held fixed. The force direction determines which way the rider must move.");
 add("2005-Q1",
  "2005 English paper and matching marking material · check edition · pp. 14–15 and scheme p. 26",
  ["apparatus"],
  "Mark the direction of each taut string at two points. Draw vectors to a common scale from the junction, then complete the parallelogram.",
  "",
  "The diagonal gives the resultant of the two inclined forces. Compare its magnitude and direction with the third force. Include the masses of non-negligible pans.");
 add("2005-Q2",
  "2005 English paper and matching marking material · check edition · pp. 15–16 and scheme p. 26",
  ["apparatus"],
  "Start with the water above room temperature. Dry each small ice piece before adding it, stir and record the minimum temperature after melting.",
  "",
  "Heat lost by water and calorimeter supplies melting and warming of the melted ice. Include the heat capacity of the calorimeter and stirrer.");
 add("2005-Q3",
  "2005 English paper and matching marking material · check edition · pp. 16–17 and scheme pp. 26–27",
  ["apparatus"],
  "For a stretched wire vibrating in its fundamental mode, the bridge separation is half a wavelength. Adjust the second wire until it resonates with the first.",
  "",
  "Use f = (1/2ℓ)√(T/m), with m the mass per unit length. A small change in length changes frequency inversely. The beat frequency is the magnitude of the difference.");
 add("2005-Q4",
  "2005 English paper and matching marking material · check edition · pp. 17–18 and scheme p. 27",
  ["apparatus"],
  "Use a series resistance in the potentiometer primary circuit to reduce the potential gradient. Find the null with a protective resistance and a key in the secondary circuit.",
  "",
  "The wire voltage is proportional to its balance length. For the stated 40 mV across 600 cm, a 240 cm balance corresponds to 16 mV.");
 add("2004-Q1",
  "2004 English paper and matching marking material · check edition · pp. 14–15 and scheme p. 26",
  ["apparatus"],
  "Read the sleeve and thimble scales of the micrometer, then subtract the signed zero error. Use the ratchet to avoid excessive pressure.",
  "",
  "Choose the instrument for the scale of each dimension. Measure disk thickness at several positions. For a very thin sheet, measure a stack and divide by the number of sheets.");
 add("2004-Q2",
  "2004 English paper and matching marking material · check edition · pp. 15–16 and scheme p. 26",
  ["apparatus"],
  "Use the stated water mass and temperature rise to find Q = mcΔθ. Divide by the heating time in seconds to estimate the power transferred to the water.",
  "",
  "The given values yield 15.12 W. Heat absorbed by the vessel and loss to the surroundings explain why this is below the rated power. Electrical work around water requires a supervised, approved setup.");
 add("2004-Q3",
  "2004 English paper and matching marking material · check edition · pp. 16–18 and scheme pp. 26–27",
  ["graph","apparatus"],
  "Use the image pin to locate the real image of the object pin. Move the eye sideways and adjust until there is no relative motion between the pin and image.",
  "For positive object and real-image distances, 1/v = 1/f − 1/u. Plot 1/v against 1/u. The vertical intercept is 1/f.",
  "State the sign convention. A virtual image requires a different location method, such as the plane-mirror arrangement in the question.");
 add("2004-Q4",
  "2004 English paper and matching marking material · check edition · pp. 18–19 and scheme p. 27",
  ["apparatus"],
  "For a straight wire use F = BIl sin θ. For the rectangular coil, the forces on opposite sides form a couple.",
  "",
  "The angle α is between the plane of the coil and the field, so the torque is NIBA cos α. If the angle is measured from the normal, use the corresponding sine.");
 add("2003-Q1",
  "2003 English paper and matching marking material · check edition · pp. 14–15 and scheme p. 26",
  ["apparatus","graph"],
  "Measure both liquid-column heights from the same horizontal level at the interface. Equal pressure at that level gives ρ₁gh₁ = ρ₂gh₂.",
  "The density follows from the ratio of the two heights. Keep the liquid labels attached to their own heights when finding the gradient.",
  "Add oil to vary the column heights. Adding water alone can leave the relevant height difference unchanged.");
 add("2003-Q2",
  "2003 English paper and matching marking material · check edition · pp. 15–16 and scheme p. 26",
  ["apparatus","graph"],
  "Cool the polished calorimeter slowly and stir the water. Record the temperatures at the first appearance and final disappearance of dew.",
  "Relative humidity = 100 × p_sat(dew point)/p_sat(room temperature). Read both pressures from the same curve and use the same units.",
  "The mean of the two dew temperatures estimates the dew point. The thermometer represents the surface temperature only when the water is well mixed.");
 add("2003-Q3",
  "2003 English paper and matching marking material · check edition · pp. 17–18 and scheme p. 26",
  ["graph","apparatus"],
  "Vary the air-column length with the piston and find the first maximum in sound intensity. The next resonance is near three times the first effective length.",
  "For a closed pipe the resonant effective lengths are odd multiples of λ/4. Record the air temperature when reporting the speed of sound.",
  "For sound level S, S = 10 log₁₀(I/I₀). At 60 dB with I₀ = 10⁻¹² W m⁻², I = 10⁻⁶ W m⁻².");
 add("2003-Q4",
  "2003 English paper and matching marking material · check edition · pp. 18–19 and scheme p. 26",
  ["apparatus","graph"],
  "Connect the ammeter in series with the 60 Ω resistor and the voltmeter across it. Vary the divider setting to collect paired V and I readings.",
  "Plot V against I. The gradient is the resistance in ohms if current is in amperes.",
  "Use the full-scale current range that can accommodate the largest expected current. Keep meter polarity consistent.");
 add("2002-Q1",
  "2002 English paper and matching marking material · check edition · pp. 14–15 and scheme p. 27",
  ["apparatus"],
  "Use the external jaws for the outer diameter and height, internal jaws for the bore diameter, and the depth bar for the hole depth.",
  "",
  "For a cylindrical piece with a blind cylindrical hole, V = π(d₁²h₁ − d₂²h₂)/4. Apply the vernier zero correction before calculating volume.");
 add("2002-Q2",
  "2002 English paper and matching marking material · check edition · pp. 15–16 and scheme p. 27",
  ["apparatus"],
  "Determine the masses of the calorimeter, water and composite nails. Record the initial water temperature and final equilibrium temperature after adding the hot nails.",
  "",
  "The nail heat capacity is m(0.3cₚ + 0.7cₘ). Balance its heat loss against the water and calorimeter heat gain. Transfer the nails promptly to limit cooling.");
 add("2002-Q3",
  "2002 English paper and matching marking material · check edition · pp. 16–17 and scheme p. 27",
  ["apparatus","graph"],
  "Raise the open tube slowly from the water while sounding the tuning fork. Read the positions of the water surface and tube mouth at each resonance.",
  "For a closed air column ℓ + e = n v/(4f), where n is odd. Two successive resonances give v = 2f(ℓ₂ − ℓ₁), eliminating the end correction.",
  "Use the difference of the lengths in metres. The given 15 cm and 48 cm at 512 Hz give about 338 m s⁻¹.");
 add("2002-Q4",
  "2002 English paper and matching marking material · check edition · pp. 17–18 and scheme pp. 27–28",
  ["apparatus","graph"],
  "For the series resistance meter, the unknown R reduces the current. The zero-resistance end gives full-scale deflection; an open circuit gives zero current.",
  "",
  "Use I = E/(S + Rₘ + R). The half-scale resistance equals S + Rₘ. At quarter scale it is three times that value. The resistance scale is nonlinear.");
 add("2001-Q1",
  "2001 English paper and matching marking material · check edition · pp. 16–17 and scheme p. 27",
  ["graph","apparatus"],
  "Calibrate the spring using known weights. Read the force at the length where the block just begins to slide. Repeat with added loads.",
  "Plot limiting friction F against normal reaction R. The gradient is the coefficient of static friction μ.",
  "Use the calibration graph to convert each spring length into force. Measure the spring without parallax and include the block’s weight in R.");
 add("2001-Q2",
  "2001 English paper and matching marking material · check edition · pp. 18–19 and scheme p. 27",
  ["graph","apparatus"],
  "Keep a short water thread in a closed capillary inside a stirred water bath. Record temperature and trapped-air length after each equilibrium.",
  "At each temperature the dry-air pressure is P − p. For constant cross-section, (P − p₁)ℓ₁/(273 + θ₁) = (P − p₂)ℓ₂/(273 + θ₂).",
  "Use kelvin in the gas-law ratio. The saturated vapour pressure rises nonlinearly with temperature.");
 add("2001-Q3",
  "2001 English paper and matching marking material · check edition · pp. 19–20 and scheme pp. 27–28",
  ["apparatus"],
  "Place the incident-ray pins well apart and trace the prism faces. Look through the second face and align two further pins with the images of the first pair.",
  "",
  "For a prism, d = (i₁ − r₁) + (i₂ − r₂). Check r₁ + r₂ = A and compare r₂ with the critical angle before drawing an emergent ray.");
 add("2001-Q4",
  "2001 English paper and matching marking material · check edition · p. 20 onwards and scheme p. 28",
  ["apparatus","graph"],
  "Vary R₂ through the balance point of the bridge. At zero galvanometer current, the two junctions have equal potential.",
  "For the labels in this diagram, R₁/R₃ = R₂/R₄ at balance. Hence R₄ = R₂R₃/R₁.",
  "Check the arm labels before using a memorised bridge ratio. The galvanometer deflection changes sign as the balance point is crossed.");

// Stage 47. Independently reviewed English pages. Site references keep their original edition and language.
 const provisional11='2011 English paper and provisional scheme · ';
 const report12='2012 English scan matched to the evaluation report · ';
 add('2011-Q1',provisional11+'pp. 12–13 and p. 22',['apparatus'],
  'Measure the screw travel over several turns. Divide by the turns for pitch, then by the divisions per turn for the smallest reading. Use the plane mirror to locate first contact by coincidence with the image. Take the magnitude of the change in reading for h.',
  '',
  'Average the three centre-to-centre distances for b. Use R = b²/(6h) + h/2 with one length unit. Approach contact in the same direction each time to reduce the effect of play in the thread.');
 add('2011-Q2',provisional11+'pp. 13–14 and p. 22',['apparatus'],
  'Use mass differences for water and metal. Heat lost by the hot iron equals heat gained by the water, vessel and stirrer in an insulated system. Use the copper setup to determine the specific heat capacity of the iron.',
  '',
  'Recalculate every temperature difference at the foam cup’s own equilibrium temperature. Its heat gain is a small residual and is sensitive to rounding. An insulating wall need not have the same outer surface temperature as the contents.');
 add('2011-Q3',provisional11+'pp. 15–16 and p. 22',['graph','apparatus'],
  'At the first resonance the water surface is a displacement node. The antinode is e beyond the open end. Start with the highest frequency for the shortest required air column.',
  'Plot the first resonant length ℓ against 1/f. From ℓ = (v/4)(1/f) − e, the speed is four times the gradient and the end correction is the negative of the vertical intercept.',
  'Space the readings on the reciprocal-frequency axis. If the air warms as 1/f increases, the later resonant lengths can lie above the fixed-temperature line.');
 add('2011-Q4',provisional11+'pp. 16–17 and p. 23 · note the meter assumption',['graph','apparatus'],
  'For a source V₀, the unknown series resistance Rₓ and voltage V across the variable resistor R, start with the same current through the two resistors only if meter current is negligible.',
  'Plot 1/V vertically against 1/R. For an ideal meter the slope is Rₓ/V₀ and the intercept is 1/V₀. Divide the slope by the intercept for Rₓ.',
  'Keep R small compared with the voltmeter resistance Rᵥ. A finite Rᵥ can preserve a straight line while shifting the intercept to (1 + Rₓ/Rᵥ)/V₀. Straightness alone cannot rule out loading. Repeat the first reading to check for source drift.');
 add('2012-Q1',report12+'pp. 12–13 and report pp. 25–26',['apparatus'],
  'Use internal dimensions for capacity. Subtract the volume of water needed to fill the gaps to obtain the solid volume. Find the mass of the same sample, converting weight to mass if necessary.',
  '',
  'Check the ruler origin before measuring depth. A smaller area at the fill line reduces the volume uncertainty for a given height uncertainty. Explain why the small fragment must represent the larger rock.');
 add('2012-Q2',report12+'pp. 13–14 and report pp. 28–29',['apparatus'],
  'Explain the procedure. Weigh the stirrer consistently. Use insulation and choose temperatures roughly equally spaced above and below room temperature. Add small, surface-dried pieces of ice singly. Keep them submerged, record the minimum temperature and reweigh.',
  '',
  'Keep the vessel above the dew point. Meltwater already on the ice falsely increases the inferred ice mass. A small difference between large mass readings increases fractional uncertainty. This task asks for a procedure, so a latent heat calculation alone misses the point.');
 add('2012-Q3',report12+'pp. 14–15 and report pp. 31–32 · sign convention matters',['graph','apparatus'],
  'Draw rays with arrows, and locate the image by removing parallax between the image and the reference pin. For a virtual image place the object inside the focal length and use a taller pin on the object side.',
  'The increasing 1/V against 1/U line in the report is consistent with U positive and V negative for a real image. In this convention 1/V = 1/U − 1/f. The slope is +1 and the horizontal intercept is 1/f. Define the signs before interpreting a different plot.',
  'The eye should move sideways while the pin tips remain aligned. Reversing a real conjugate pair exchanges the distances but does not supply an independent new measurement.');
 add('2012-Q4',report12+'pp. 15–16 and report pp. 34–35',['apparatus'],
  'Set the wire gradient using the longer open-circuit balance. Keep that gradient fixed. Use a centre-zero galvanometer to locate each null. The two lengths measure the e.m.f. and the loaded terminal potential difference on the same scale.',
  '',
  'For load R, internal resistance r = R(ℓopen − ℓloaded)/ℓloaded. A very large R brings the lengths close together and increases the fractional uncertainty of the difference.');
 // Use only the reviewed raw part allocation. Never turn the possible marks into a learner score.
 [[2,2,2,4],[1,1,2,1,3,1,1],[1,2,2,1,3,1],[2,2,3,2,1]].forEach((parts,i)=>{methods['2012-Q'+(i+1)].parts47=parts;});

 const pairs = [
  {q:1,a:2017,b:2022,ask:'Both experiments use equilibrium. What must balance in each one, and which measurement gives the unknown?',answer:'In 2017 use moments about the knife-edge, with the pivot at the rule’s centre of gravity when finding the rock mass. In 2022 use the vector sum of the tensions to obtain the balancing weight. The losses of weight in the two liquids give a density ratio.'},
  {q:2,a:2016,b:2021,ask:'How do you reduce the error in locating the dew point? Which extra reading lets you turn it into relative humidity?',answer:'Bracket the dew point using first misting on cooling and clearing on warming, then average the readings. Keep breath away. Use room temperature for the denominator of the saturation vapour pressure ratio. Multiply by 100 to express a percentage.'},
  {q:3,a:2017,b:2020,ask:'One sonometer task gives a single resonant length. The other changes the fork. Which quantity can you find in each case?',answer:'Both use a fundamental wavelength of 2ℓ. In 2017 calculate μ = T/(4f²ℓ²). In 2020 keep the wire and tension fixed. The gradient of ℓ against 1/f is v/2, so double the gradient to get the wave speed.'},
  {q:4,a:2016,b:2017,ask:'Which resistance is being measured, and how do the graph axes change the meaning and units of the intercept?',answer:'The 2016 plot of V against I has e.m.f. in volts as intercept and −r as gradient. The 2017 plot of I/V against 1/R has voltmeter conductance in Ω⁻¹ as intercept. Invert this to find the voltmeter resistance.'},
  {q:4,a:2022,b:2024,ask:'Both setups give a null reading. Which physical quantity does each balance length determine?',answer:'In 2022 the wire has a fixed potential gradient. The ratio of two balance lengths gives the ratio of the cell e.m.f.s. In 2024 a single balance divides the bridge wire into two lengths. Their ratio gives a resistance ratio at that temperature. Match the gaps to the correct ends.'},
  {q:3,a:2024,b:2025,ask:'Which angle would you measure in each prism experiment, and where is its reference line?',answer:'In 2024 find the least deviation D between the incident and emergent directions and use the prism angle A. In the 2025 experiment, measure the internal critical angle from the surface normal. In air, use n ≈ 1/sin c.'},
  {q:1,a:2020,b:2021,ask:'The same mass is added to a spring. Which vertical axis would you choose each year, and how would you recover k?',answer:'Use mass in kg on each horizontal axis. In 2020 use static extension in m, giving k = g/gradient. In 2021 use period squared in s², giving k = 4π²/gradient. Convert the axis scales first.'},
  {q:2,a:2023,b:2024,ask:'Which side of the heat balance contains the change of state? What happens to the resulting water?',answer:'In 2023, ice at 0 °C takes in heat to melt and the meltwater then warms. In 2024 steam gives out heat as it condenses and the condensate then cools. Include the heat capacity of the cup and stirrer in both balances.'},
  {q:4,a:2014,b:2017,exercise:true,ask:'Which currents reach the ammeter? What quantity does each graph reveal about the meter or the combination?',answer:'In 2014 the slope of V against total I gives the parallel resistance. Remove the meter’s conductance to find R. In 2017 the intercept of I/V against 1/R is the voltmeter conductance. Both ammeter readings include the voltmeter branch.'},
  {q:4,a:2013,b:2024,ask:'The same bridge can measure a fixed resistance or its change with temperature. Which variable do you change, and how do you use the slope?',answer:'In 2013 vary the known resistance. On the reciprocal graph multiply the slope by the wire length for the fixed unknown. In 2024 vary the temperature with a fixed standard. For the graph of (100/ℓ − 1) against temperature, divide the gradient by the intercept.'},
  {q:3,a:2013,b:2016,ask:'What moves to change the air column in each setup, and why can you remove the end correction?',answer:'In 2013 raise the tube. In 2016 lower the water reservoir beside the fixed tube. For a fixed frequency and opening, successive lengths have the same end correction. Their difference is half a wavelength.'},
  {q:3,a:2014,b:2024,ask:'How do you recognise minimum deviation, and which two directions define the angle?',answer:'Rotate the prism slowly and find where the emergent image changes direction. Compare the telescope readings for the direct beam and the emergent beam at that turning point. Check the scale and any crossing of zero before subtracting.'}
,
  {q:1,a:2012,b:2016,ask:'Which volume contains gaps? Explain what the water reading measures in each setup before choosing a density formula.',answer:'In 2012 the added water fills voids. Subtract it from the box capacity to obtain rock volume. In 2016 the rise after immersion directly measures the volume of the grains. The dry packed volume includes gaps and is appropriate for bulk density.'},
  {q:2,a:2011,b:2012,ask:'In each mixture experiment, which mass must you obtain by subtraction, and which object can take heat that you might forget?',answer:'Use successive weighings to isolate the hot metal or added ice. A metal cup and stirrer can absorb heat in 2011. In 2012 the initially warmer vessel and stirrer release heat. Keep the weighed components consistent and exclude surface water on the ice.'},
  {q:3,a:2011,b:2013,ask:'How can the tube end correction be found from one graph and eliminated by a subtraction in the other experiment?',answer:'For first resonances, ℓ = v/(4f) − e gives a vertical intercept of −e on a plot against 1/f. For two successive resonances at the same frequency, subtract the lengths to cancel the same e, leaving λ/2. Check the unclear decimal in the 2013 scan before scoring.'},
  {q:4,a:2012,b:2016,ask:'How do two null readings and a straight line each reveal internal resistance? Identify the reading that represents the e.m.f.',answer:'In 2012 the ratio of open to loaded balance lengths gives E/V. Multiply (E/V − 1) by the load resistance. In 2016 the graph of terminal voltage against current gives E at zero current. The magnitude of its negative gradient gives r.'},
  {q:3,a:2012,b:2023,ask:'Two students obtain opposite gradients using a convex lens. Which definitions must they compare before repeating the experiment?',answer:'Define the signs of both distances. The 2012 plot is consistent with U positive and V negative for a real image, giving a slope of +1. In 2023 taking both real distances as positive gives a slope of −1. Each horizontal intercept is 1/f. Check the axes and signs together.'}
 ];
 const handbook = {
  url:'https://www.nie.lk/pdffiles/other/eALOM%20PysicsPracBook.pdf',
  status:'NIE English practical handbook, effective from 2017. Experiment titles checked on pp. x–xi. Numbers point to related practice. Some exam setups differ.'
 };
 return {methods,pairs,handbook};
}

// Stage 43. Pure assessment of one session. No answer text, global history or storage.
function physicsRepair43(session,items,now){
 const day=86400000;
 const result=session.rows.map((r,i)=>{
  const parts=items[i].parts,t=r.transfer;
  const conflict=!r.working.trim()&&r.marks.some(n=>n>0);
  const complete=!conflict&&r.marks.every(Number.isInteger);
  const n=complete?r.marks.reduce((x,y)=>x+y,0):null;
  const loss=r.marks.findIndex((m,j)=>m!==null&&m<parts[j].marks);
  const missing=r.marks.indexOf(null);
  const first=loss>=0&&(missing<0||missing>loss)?parts[loss].part:null;
  const guessed=r.confidence==='guess',wrong=complete&&n<items[i].total;
  const requires=complete&&(wrong||guessed||r.redone!==null||Boolean(r.proof?.past?.length));
  const proof=r.proof,at=proof?.marks;
  const same=!!at&&at.length===r.marks.length&&at.every((m,j)=>m===r.marks[j]);
  const repaired=complete&&r.redone!==null&&same&&!proof.seen;
  const before=r.redone!==null&&t!==null&&t.started<r.redone;
  const anchor=r.redone!==null&&!before?r.redone:session.finished;
  const opens=anchor+day,closes=anchor+3*day;
  const due=now>=opens&&now<=closes;
  const needsRewrite=requires&&!repaired;
  let outcome='',passed=false;
  if(t){
   if(t.finished===null)outcome='Finish this transfer before checking the answer.';
   else if(t.mark===null)outcome='Enter a score after comparing both the result and the reasoning.';
   else if(t.mark===0)outcome='Rework the first incorrect step. Use another unseen problem for the next check.';
   else if(!t.working.trim())outcome='The saved mark has no working. Check the original record.';
   else if(t.confidence==='guess')outcome='Correct with a guess. Explain the step unaided on another question.';
   else if(!t.confidence)outcome='Confidence unrecorded. Use a new question to check recall.';
   else if(!t.unaided)outcome='Fresh, independent work was not confirmed.';
   else if(!complete)outcome='Check the original marks before interpreting this result.';
   else if(before)outcome='This transfer preceded the rewrite. Use a new question to check the correction.';
   else if(needsRewrite)outcome='No matching closed-book rewrite. Use a new question after repair.';
   else if(!r.check44?.launch)outcome='Earlier transfer retained. Its starting marks were not recorded. Use the follow-up to check recall.';
   else if(r.check44.launch.guided||recentGuide45(r,anchor,t.started))outcome='Guidance was opened before this transfer. Keep this result as practice.';
   else if(!launchMatches44(r.check44.launch,r,anchor,null))outcome='Starting marks or repair evidence do not match. Use a new question.';
   else if(t.started<opens||t.started>closes||t.finished>closes)outcome='Practice outside the 24–72 hour window. Both start and finish must fall inside it.';
   else{passed=true;outcome='Correct on this delayed transfer. Freshness and marks are self-reported.';}
  }
  let label,rank,tone;
  if(conflict){label='Check blank answer';rank=0;tone='check';}
  else if(!complete){label='Mark ('+parts[missing].part+')';rank=3;tone='mark';}
  else if(needsRewrite){
   label=r.redone!==null?'Recheck repair':wrong?'Repair ('+first+')':guessed?'Explain guess':'Finish repair';
   rank=r.confidence==='high'?2:4;tone='check';
  }else if(t){
   label=t.finished===null?'Finish transfer':t.mark===null?'Mark transfer':passed?'Delayed check passed':'Use a new question';
   rank=t.mark===null?1:passed?9:5;tone=passed?'done':'check';
  }else if(due){label='Transfer due';rank=1;tone='due';}
  else if(now>closes){label='Late practice';rank=6;tone='check';}
  else{label='Waiting for 24 h';rank=7;tone='wait';}
  return orderTransfer45(r,withFollow44(r,{i,n,first,complete,conflict,guessed,wrong,requires,repaired,needsRewrite,before,anchor,opens,closes,
   eligible:complete&&!needsRewrite&&!t&&due,passed,outcome,label,rank,tone},now),now);
 });
 const count=fn=>result.filter(fn).length;
 const ordered=result.slice().sort((a,b)=>a.rank-b.rank||a.closes-b.closes||a.i-b.i);
 return {rows:result,next:ordered[0],marked:count(x=>x.complete),due:count(x=>x.eligible),passed:count(x=>x.passed),
  highLoss:count(x=>x.wrong&&session.rows[x.i].confidence==='high'),
  guessFull:count(x=>x.guessed&&x.complete&&!x.wrong),pending:count(x=>x.needsRewrite),
  repaired:count(x=>x.requires&&x.repaired),required:count(x=>x.requires)};
}

// Stage 44. Four original exercises, held back until the first transfer is marked.
// The chapter and year index is a separate dataset. No receipt is an official score.
const challenges44=[
 {id:'ORIGINAL-C1',title:'Reading a floating scale',task:'An upright floating tube has a uniform outside diameter of 2.00 cm throughout its working range. With 2.00 g added, its immersion is 4.20 cm. With a total of 10.48 g added, its immersion is 7.20 cm. Find the density in kg m⁻³. Why is the unknown immersion without a load unnecessary?',
  worked_answer:'1 mark · The extra displaced mass is 8.48 g. Its volume is π × (1.00 cm)² × 3.00 cm. The density is 0.900 g cm⁻³ or 9.00 × 10² kg m⁻³.\n1 mark · Subtracting the two equilibrium readings cancels the constant contribution from the tube and its initial immersion.'},
 {id:'ORIGINAL-C2',title:'Finding the missing heat capacity',task:'A cup, stirrer and 0.180 kg of water start at 30.0 °C. Add 0.0200 kg of ice at 0 °C, blotted to remove surface water. All of it melts. The final temperature is 20.0 °C. Ignore heat exchange with the room. Take L = 334,000 J kg⁻¹ and c = 4,200 J kg⁻¹ K⁻¹. Find the combined heat capacity of cup and stirrer. If you used the data to estimate L and ignored that heat capacity, which way would L be biased? Explain.',
  worked_answer:'1 mark · Melting and warming require 6,680 + 1,680 = 8,360 J. The initial water supplies 7,560 J. The remaining 800 J over 10.0 K gives 80 J K⁻¹.\n1 mark · Ignoring the heat released by the cup and stirrer underestimates the energy available for melting. The estimate of L is too low.'},
 {id:'ORIGINAL-C3',title:'One resonance in between',task:'A 430 Hz fork is held above a tube closed at one end by water. As the air column lengthens, the first and third distinct resonances occur at 0.185 m and 0.985 m. Exactly one resonance is between them. Assume a constant end correction. Find the speed of sound and the end correction in mm.',
  worked_answer:'1 mark · The effective lengths are λ/4 and 5λ/4. Their difference is one wavelength, 0.800 m. The speed is 430 × 0.800 = 344 m s⁻¹.\n1 mark · The correction is 0.800/4 − 0.185 = 0.015 m or 15 mm.'},
 {id:'ORIGINAL-C4',title:'A cell under two loads',task:'On a straight graph of terminal voltage against current, two points are (100 mA, 1.45 V) and (300 mA, 1.35 V). The cell has constant e.m.f. and internal resistance. Calculate its internal resistance and e.m.f. Show the units used for current.',
  worked_answer:'1 mark · Use V = E − Ir. The current change is 0.200 A and the voltage change is −0.10 V. The internal resistance is the negative slope, 0.50 Ω.\n1 mark · At 0.100 A, E = 1.45 + 0.100 × 0.50 = 1.50 V.'}
];
function launchMatches44(snapshot,row,anchor,prior){
 return !!snapshot&&snapshot.ready&&!snapshot.guided&&snapshot.anchor===anchor&&snapshot.prior===prior&&
  snapshot.redone===row.redone&&snapshot.marks.length===row.marks.length&&snapshot.marks.every((v,j)=>v===row.marks[j]);
}
function followPlan44(row,state,now){
 const day=86400000,t=row.transfer,c=row.check44?.follow;
 const marked=!!t?.finished&&Number.isInteger(t.mark);
 const retry=marked&&!state.passed;
 const needsWork=marked&&(t.mark===0||!t.working.trim()||t.confidence==='guess');
 const after=state.repaired&&row.redone>=t?.finished;
 const needsCorrection=needsWork&&!after;
 const anchor=Math.max(row.redone??0,t?.finished??0);
 const opens=anchor+day,closes=anchor+3*day;
 const ready=retry&&state.complete&&!state.needsRewrite&&!needsCorrection;
 let outcome='',passed=false;
 if(c){
  if(!c.finished)outcome='Finish this follow-up before checking your answer.';
  else if(c.mark===null)outcome='Check both steps and enter your mark out of two.';
  else if(!c.working.trim())outcome='A blank follow-up cannot show independent recall.';
  else if(c.mark<2)outcome='Find the first missing step and repair it. Use a different unseen problem next.';
  else if(c.confidence==='guess'||!c.confidence)outcome='Guessed or missing confidence. Check this method on a different problem.';
  else if(!c.unaided||c.snapshot.guided||recentGuide45(row,anchor,c.started))outcome='Practice only. Independent recall was not established.';
  else if(!ready||!launchMatches44(c.snapshot,row,anchor,t.mark))outcome='The earlier evidence changed. Keep this result as practice.';
  else if(c.started<opens||c.finished>closes)outcome='Practice outside the 24–72 hour window. Both timestamps must be inside it.';
  else{passed=true;outcome='Correct delayed follow-up. Both marks, freshness and independence are self-reported.';}
 }
 return {offered:retry||!!c,ready,needsCorrection,anchor,opens,closes,due:ready&&!c&&now>=opens&&now<=closes,passed,outcome};
}
function withFollow44(row,state,now){
 const plan=followPlan44(row,state,now),c=row.check44?.follow;
 const result={...state,plan,firstPassed:state.passed};
 if(!plan.offered)return result;
 if(c){
  result.passed=plan.passed;
  if(!state.complete||state.needsRewrite)return result;
  result.label=!c.finished?'Finish follow-up':c.mark===null?'Mark follow-up':plan.passed?'Delayed check passed':'Find another question';
  result.rank=c.mark===null?1:plan.passed?9:5;
  result.tone=plan.passed?'done':'check';
 }else if(plan.needsCorrection&&state.complete&&!state.needsRewrite){
  result.label='Repair transfer';result.rank=2;result.tone='check';
 }else if(plan.ready){
  result.eligible=plan.due;
  result.label=plan.due?'Follow-up due':now>plan.closes?'Late follow-up':'Follow-up waiting';
  result.rank=plan.due?1:now>plan.closes?6:7;result.tone=plan.due?'due':'wait';
 }
 return result;
}

// Adjudicate each trial against evidence that existed when it started.
// Guidance for a later trial cannot change the result of a completed one.
function recentGuide45(row,anchor,at){
 const viewed=row.check44?.revealed;
 return Number.isSafeInteger(viewed)&&viewed>=anchor&&viewed<=at&&at-viewed<86400000;
}
function orderTransfer45(row,state,now){
 const next=!!row.transfer;
 const p=next?state.plan:state;
 if(next?(!p.ready||row.check44?.follow):(!state.complete||state.needsRewrite))return state;
 const last=row.check44?.revealed;
 const earliest=Number.isSafeInteger(last)&&last>=p.anchor?Math.max(p.opens,last+86400000):p.opens;
 const pending=earliest>now&&earliest>p.opens;
 const expired=now>p.closes||earliest>p.closes;
 const due=!expired&&now>=earliest;
 const result={...state,eligible:due,opens:earliest,closes:p.closes,
  availability:{earliest,closes:p.closes,pending,expired,due,originalOpens:p.opens}};
 if(next)result.plan={...p,due};
 if(expired){
  result.label=next?'Follow-up practice only':'Transfer practice only';
  result.rank=6;result.tone='check';
 }else if(pending){
  result.label='Wait after guidance';result.rank=7;result.tone='wait';
 }
 return result;
}

// One on-screen sitting of the same four practical questions used by the paper drill.
// Only an explicit file download carries the draft or its results beyond this page.
function mountPractice42(holder,allowed,drills,isBusy,onBusyChange=()=>{}){
 const items=physicsData42.original;
 const transfers=items.map(q=>physicsData42.retests.find(b=>b.after===q.id));
 const limit=drills.first.minutes*60000;
 const day=86400000;
 const schema='powerhouse-physics-mini-1';
 const nextSchema='powerhouse-physics-mini-2';
 const thirdSchema='powerhouse-physics-mini-3';
 const evidence=()=>({marks:null,seen:false,past:[]});
 function proofFor(row){
  if(session.schema===schema){
   for(const r of session.rows){
    r.proof=evidence();
    if(r.rewrite.trim()&&r.redone===null)r.proof.seen=true;
   }
   session.schema=nextSchema;
  }
  return row.proof;
 }
 function ledger(row){
  proofFor(row);
  if(session.schema===nextSchema){
   for(const r of session.rows)r.check44={launch:null,follow:null,revealed:null};
   session.schema=thirdSchema;
  }
  return row.check44;
 }
 // A later reveal must never erase evidence that an earlier start was assisted.
 function recordGuide46(row,now){
  const book=ledger(row);
  if(book.launch&&row.transfer&&recentGuide45(row,book.launch.anchor,row.transfer.started)){
   book.launch.guided=true;
  }
  book.revealed=Math.max(book.revealed??0,now);
 }
 function capture(row,anchor,ready,prior,now){
  const keyOpen=!!content?.querySelector('[data-practice42=key]');
  const displayedAtLaunch=keyOpen&&now>=anchor+day;
  if(displayedAtLaunch)recordGuide46(row,now);
  return {anchor,ready,prior,redone:row.redone,marks:row.marks.slice(),
   guided:displayedAtLaunch||recentGuide45(row,anchor,now)};
 }
 const analyse=()=>physicsRepair43(session,items,Date.now());
 const confidenceOptions=[['','Unrecorded'],['high','Confident'],['medium','Some doubt'],['low','Unsure'],['guess','Guessed']];
 const confidence=value=>confidenceOptions.find(([v])=>v===value)?.[1];
 const blank=()=>({working:'',units:'',confidence:''});
 const create=timed=>({
  schema,timed,started:Date.now(),finished:null,position:0,activity:'answer',
  rows:items.map(q=>({id:q.id,...blank(),marks:q.parts.map(()=>null),lost:'',repair:'',rewrite:'',redone:null,transfer:null}))
 });
 const local=t=>cal35Local(t).replace('T',' ');
 const score=row=>row.marks.every(Number.isInteger)&&(row.working.trim()||!row.marks.some(n=>n>0))?row.marks.reduce((a,b)=>a+b,0):null;
 const mainKeys=['schema','timed','started','finished','position','activity','rows'];
 const rowKeys=['id','working','units','confidence','marks','lost','repair','rewrite','redone','transfer'];
 const retestKeys=['id','started','finished','working','units','confidence','unaided','mark'];
 // Require exact shapes at every level. Keep incomplete marks as null and never infer
 // completion from prose, the presence of a file, or a timestamp in the future.
 function validate(data,now){
  const check=ok=>{if(!ok)throw Error('Invalid Physics practice file');};
  const record=(r,keys)=>check(r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===keys.length&&keys.every(k=>Object.hasOwn(r,k)));
  const text=(s,n)=>check(typeof s==='string'&&s.length<=n&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s));
  const stamp=(v,lower)=>check(Number.isSafeInteger(v)&&v>=lower&&v<=now);
  const answer=r=>{text(r.working,5000);text(r.units,120);check(confidenceOptions.some(([v])=>v===r.confidence));};
  const grade=(value,maximum)=>check(value===null||Number.isInteger(value)&&value>=0&&value<=maximum);
  record(data,mainKeys);
  const third=data.schema===thirdSchema;
  check((data.schema===schema||data.schema===nextSchema||third)&&typeof data.timed==='boolean'&&Number.isInteger(data.position)&&data.position>=0&&data.position<4);
  check(Array.isArray(data.rows)&&data.rows.length===4);
  stamp(data.started,1);
  if(data.finished===null)check(data.activity==='answer');
  else{stamp(data.finished,data.started);check(['review','rewrite','transfer'].includes(data.activity)||third&&data.activity==='follow');}
  data.rows.forEach((row,i)=>{
   record(row,data.schema===schema?rowKeys:third?[...rowKeys,'proof','check44']:[...rowKeys,'proof']);check(row.id===items[i].id);answer(row);
   text(row.lost,800);text(row.repair,1200);text(row.rewrite,2500);
   check(Array.isArray(row.marks)&&row.marks.length===items[i].parts.length);
   row.marks.forEach((m,j)=>grade(m,items[i].parts[j].marks));
   if(data.finished===null)check(row.marks.every(m=>m===null)&&!row.lost&&!row.repair&&!row.rewrite&&row.redone===null&&row.transfer===null);
   if(row.redone!==null){
    stamp(row.redone,data.finished);
    check(Boolean(row.repair.trim()&&row.rewrite.trim()));
   }
   if(data.activity==='rewrite'&&i===data.position)check(row.redone===null&&Boolean(row.repair.trim()));
   if(data.schema===nextSchema||third){
    const p=row.proof;
    record(p,['marks','seen','past']);
    const snapshot=(marks,when)=>{
     if(marks===null)return;
     check(when!==null&&Array.isArray(marks)&&marks.length===row.marks.length);
     marks.forEach((m,j)=>grade(m,items[i].parts[j].marks));
    };
    check(typeof p.seen==='boolean'&&Array.isArray(p.past)&&p.past.length<=3);
    if(data.finished===null)check(p.marks===null&&!p.seen&&p.past.length===0);
    snapshot(p.marks,row.redone);
    let last=data.finished;
    for(const a of p.past){
     record(a,['repair','rewrite','redone','marks','seen']);
     text(a.repair,1200);text(a.rewrite,2500);
     check(typeof a.seen==='boolean'&&Boolean(a.repair.trim()&&a.rewrite.trim()));
     stamp(a.redone,last);last=a.redone;
     snapshot(a.marks,a.redone);
    }
    if(row.redone!==null)check(row.redone>=last);
   }
   const t=row.transfer;
   if(data.activity==='transfer'&&i===data.position)check(t!==null);
   if(t!==null){
    record(t,retestKeys);check(t.id===transfers[i].id&&typeof t.unaided==='boolean');answer(t);grade(t.mark,1);
    stamp(t.started,data.finished);
    if(t.finished===null)check(data.activity==='transfer'&&i===data.position&&t.mark===null);
    else stamp(t.finished,t.started);
   }
   if(third){
    const book=row.check44;
    record(book,['launch','follow','revealed']);
    check(data.finished!==null);
    if(book.revealed!==null)stamp(book.revealed,data.finished);
    const validateStart=(s,trial,second)=>{
     record(s,['anchor','ready','prior','redone','marks','guided']);
     check(typeof s.ready==='boolean'&&typeof s.guided==='boolean'&&Array.isArray(s.marks)&&s.marks.length===row.marks.length);
     s.marks.forEach((m,j)=>grade(m,items[i].parts[j].marks));
     if(s.ready)check(s.marks.every(Number.isInteger));
     if(s.redone!==null){stamp(s.redone,data.finished);check(s.redone<=trial.started);}
     stamp(s.anchor,data.finished);
     check(s.anchor===Math.max(s.redone??data.finished,second?t.finished:data.finished)&&s.anchor<=trial.started);
     if(second)check([0,1].includes(s.prior)&&s.ready);
     else check(s.prior===null);
    };
    if(book.launch!==null){check(!!t);validateStart(book.launch,t,false);}
    const c=book.follow;
    if(data.activity==='follow'&&i===data.position)check(c!==null);
    if(c!==null){
     record(c,[...retestKeys,'snapshot']);
     check(!!t?.finished&&c.id===challenges44[i].id&&typeof c.unaided==='boolean');
     stamp(c.started,t.finished);answer(c);grade(c.mark,2);validateStart(c.snapshot,c,true);
     if(c.finished===null)check(data.activity==='follow'&&i===data.position&&c.mark===null);
     else stamp(c.finished,c.started);
    }
   }
  });
  return data;
 }
 const safe=()=>!disposed&&allowed()&&!isBusy()&&!privateBlocked()&&holder.isConnected;
 const visible=()=>safe()&&screen?.open&&screen.parentNode===holder;
 const busy=()=>!!screen?.open||!!session&&(
  session.activity==='answer'||session.activity==='rewrite'||
  session.activity==='transfer'&&!session.rows[session.position].transfer.finished||
  session.activity==='follow'&&!session.rows[session.position].check44.follow.finished);
 let shield=false,reportedBusy=false,session=null,screen=null,content=null,status=null,clock=null,tick=null,disposed=false,fileEpoch=0,dirty=false;
 const openButton=el('button','Practise on screen');
 openButton.type='button';openButton.dataset.practice42='launch';holder.append(openButton);
 const paperButtons=Array.from(holder.querySelectorAll('[data-drill38="first"],[data-drill38="later"]'));
 function refresh(){
  if(disposed)return;
  openButton.textContent=session?'Resume on-screen practice':'Practise on screen';
  const next=busy();
  for(const b of paperButtons)b.disabled=next;
  if(next!==reportedBusy){reportedBusy=next;onBusyChange();}
 }
 function unload(e){
  if(dirty&&session&&!privateBlocked()){e.preventDefault();e.returnValue='';}
 }
 function changed(){
  if(!dirty)window.addEventListener('beforeunload',unload);
  dirty=true;
 }
 function clean(){
  dirty=false;window.removeEventListener?.('beforeunload',unload);
 }
 function stop(){if(tick!==null)clearInterval(tick);tick=null;}
 function dismiss(){
  stop();fileEpoch++;
  const old=screen;
  screen=content=status=clock=null;
  if(old){
   if(old.open)old.close();
   old.replaceChildren();old.remove();
  }
  refresh();
  if(safe())openButton.focus();
 }
 function clear(){
  disposed=true;session=null;clean();dismiss();openButton.remove?.();
 }
 function tell(message){
  if(!visible())return;
  status.textContent=message;
  status.scrollIntoView({block:'nearest'});
 }
 function button(parent,key,title,action,style=''){
  const b=el('button',title,style);
  b.type='button';b.dataset.practice42=key;
  b.addEventListener('click',()=>{
   if(!visible()||!screen.contains(b)||!parent.contains(b)||b.disabled)return;
   status.textContent='';action();
  });
  parent.append(b);return b;
 }
 function line(parent){
  const bar=el('div',undefined,'p42-actions');parent.append(bar);return bar;
 }
 function field(parent,key,title,control,apply){
  const label=el('label',title);
  control.dataset.practice42=key;control.autocomplete='off';control.spellcheck=false;
  const change=()=>{
   if(!visible()||!screen.contains(control)||control.disabled)return;
   if(expired()&&session.activity==='answer'){paint();return;}
   const value=control.value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ');
   const changedInput=value!==control.value;
   if(changedInput)control.value=value;
   status.textContent='';apply(value);
   updateProgress();changed();
   if(changedInput)tell('A pasted control character was replaced with a space. Check the entry before submitting.');
  };
  control.addEventListener(control.tagName==='SELECT'||control.type==='checkbox'?'change':'input',change);
  label.append(control);parent.append(label);return control;
 }
 function notes(parent,row,key,title,max,short=false){
  const input=el(short?'input':'textarea');input.value=row[key];input.maxLength=max;
  if(!short)input.rows=key==='working'||key==='rewrite'?5:2;
  return field(parent,key,title,input,v=>{row[key]=v;});
 }
 function choice(parent,key,title,options,current,onChange){
  const select=el('select');
  for(const [value,label] of options){const opt=el('option',label);opt.value=value;select.append(opt);}
  select.value=current;
  return field(parent,key,title,select,onChange);
 }
 function marking(parent,key,title,max,n,onChange){
  const options=[['','Unmarked'],...Array.from({length:max+1},(_,v)=>[String(v),v+' / '+max])];
  return choice(parent,key,title,options,n===null?'':String(n),v=>onChange(v===''?null:Number(v)));
 }
 function response(parent,row,locked=false){
  const area=el('div',undefined,'p42-response');
  const work=notes(area,row,'working','Working and answer',5000);work.placeholder='Write your method and result. Label each part.';
  const detail=el('div',undefined,'p42-fields');
  const units=notes(detail,row,'units','Units, if applicable',120,true);
  const level=choice(detail,'confidence','Confidence',confidenceOptions,row.confidence,v=>{row.confidence=v;});
  work.disabled=units.disabled=level.disabled=locked;
  area.append(detail);parent.append(area);
 }
 function originalResponse(box,r,label='Your first response'){
  const answer=el('div',undefined,'p42-original');
  answer.append(el('strong',label+' · '+confidence(r.confidence)),el('p',r.working.trim()?r.working:'No working entered.'));
  if(r.units.trim())answer.append(el('p','Units · '+r.units));
  box.append(answer);
 }
 function question(parent,i){
  const q=items[i];
  parent.append(el('h4','Q'+(i+1)+' · '+q.title),el('p',q.stem));
  for(const part of q.parts)parent.append(el('p','('+part.part+') '+part.task+' ['+part.marks+']'));
 }
 function expired(){
  return session?.activity==='answer'&&session.timed&&Date.now()>=session.started+limit;
 }
 function printCopy(showAnswers){
  if(!visible()||showAnswers&&(shield||session?.activity!=='review'))return;
  if(showAnswers&&keysBlocked()){tell('A delayed check is protected. Save the private JSON or finish the check before printing solutions.');return;}
  const title=showAnswers?'Worked solutions':'Questions only';
  const sheet=el('main');
  sheet.append(el('h1','Physics practical mini-paper'),el('h2',title),el('p',showAnswers?
   'Suggested self-marking for original practice. Accept equivalent correct methods.':
   'Original practice · 20 marks · allow 20 minutes. Show your working and units. Mark guesses before checking your answers.'));
  items.forEach((q,i)=>{
   const box=el('section');
   if(showAnswers){
    box.append(el('h3','Q'+(i+1)+' · '+q.title));
    for(const p of q.parts)box.append(el('p','('+p.part+') '+p.worked_answer+' ['+p.marks+']'));
   }else question(box,i);
   sheet.append(box);
  });
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
   '<title>Physics · '+title+'</title><style>body{font:12pt/1.5 system-ui,sans-serif;color:#15263c;margin:auto;padding:1rem;max-width:44rem}section{break-inside:avoid;border-top:1px solid #536a80}h1,h2{margin:.2em 0}p{margin:.45em 0}h4,h3{font-size:1.1em;margin:.6em 0}section{padding-bottom:.9rem}@media print{body{font-size:11pt;color:black;padding:0}}</style></head><body>'+sheet.outerHTML+'</body></html>';
  download('private-paper-physics-'+(showAnswers?'solutions':'questions')+'.html',html,'text/html');
  tell(title+' requested. Open the downloaded page to print.');
 }

 function save(){
  if(!visible()||!session)return;
  try{validate(session,Date.now());}
  catch{tell('Check your clock and entries. Keep this window open until the session can be saved.');return;}
  download('private-paper-physics-session.json',JSON.stringify(session));
  tell('Download requested. Verify the JSON before leaving.'+(session.schema===thirdSchema?' Transfer evidence requires Stage 44 or later. Keep the earlier file.':session.schema===nextSchema?' This file needs Stage 43 or later. Keep your old file for rollback.':' This page cannot confirm the save.'));
 }
 function markdown(){
  if(!visible()||shield||session?.activity!=='review')return;
  if(keysBlocked()){tell('A delayed check is protected. Save the private JSON to resume later.');return;}
  const scores=session.rows.map(score);
  const needs=session.rows.filter((row,i)=>scores[i]!==items[i].total||row.confidence==='guess');
  const report=analyse();
  const repair=needs.length&&report.rows.every(x=>!x.requires||x.repaired)&&scores.every(Number.isInteger)?
   Math.max(...needs.map(r=>r.redone)):null;
  const start=session.started,end=session.finished;
  const iso=t=>new Date(t).toISOString();
  const lines=[drills.first.title,'Independent on-screen practice · self-assessed',
   'Started: '+cal35Local(start),'Finished: '+cal35Local(end),'Timezone: Asia/Colombo',
   'Mini-paper record v1','Start UTC: '+iso(start),'Finish UTC: '+iso(end),'Repair UTC: '+(repair===null?'unconfirmed':iso(repair))];
  scores.forEach((n,i)=>lines.push('Q'+(i+1)+': '+(n===null?'Unmarked':n+' / 5')+(session.rows[i].confidence==='guess'?' · guessed':'')));
  const notes=session.rows.map((r,i)=>r.lost.trim()?'Q'+(i+1)+' · '+r.lost.trim():'').filter(Boolean);
  for(const [i,r] of session.rows.entries()){
   const t=r.transfer;
   if(t)notes.push('Q'+(i+1)+' transfer · '+iso(t.started)+' to '+iso(t.finished)+' · '+(t.mark===null?'unmarked':t.mark+'/1')+' · '+confidence(t.confidence)+' · '+(t.unaided?'self-reported new and unaided':'independence unconfirmed')+' · '+report.rows[i].outcome);
  }
  for(const [i,r] of session.rows.entries()){
   const c=r.check44?.follow;
   if(c)notes.push('Q'+(i+1)+' follow-up · '+iso(c.started)+' to '+iso(c.finished)+' · '+(c.mark===null?'unmarked':c.mark+'/2')+' · '+confidence(c.confidence)+' · '+(c.unaided?'self-reported new and unaided':'independence unconfirmed')+' · '+report.rows[i].plan.outcome);
  }
  const loss=notes.join('\n');
  // This older format accepts only 1,200 characters of notes. Do not silently truncate work.
  if(loss.length>1200){
   tell('The older review holds 1,200 characters of notes. Use Save session to keep the complete record.');return;
  }
  lines.push(total39(scores),'First lost step','',...(loss||'Unrecorded').split('\n').map(s=>'    '+s),'',
   window39(repair??end)+(repair===null?' from completion. Use a later repair time if appropriate.':' from confirmed repair.'));
  const source=lines.join('\n')+'\n';
  try{readMini39(source,Date.now());}
  catch{tell('The review format or time could not be verified. Keep your answers with Save session.');return;}
  download('private-paper-physics-review.md',source,'text/markdown');
  tell('Review requested for the 8-minute paper retest. Save session separately for all working and individual dates.');
 }
 function loadControl(parent){
  const label=el('label','Open a saved on-screen session (.json)'),file=el('input');
  file.type='file';file.accept='.json,application/json';file.dataset.practice42='load';
  label.append(file);parent.append(label);
  file.addEventListener('change',async()=>{
   if(!visible()||session||!content.contains(file))return;
   const selected=file.files?.[0];
   if(!selected)return;
   const ticket=++fileEpoch;
   const current=()=>ticket===fileEpoch&&visible()&&!session&&content.contains(file);
   file.value='';status.textContent='Checking the saved session…';
   try{
    if(!selected.size||selected.size>512*1024||!/[.]json$/i.test(selected.name))throw Error();
    const bytes=await selected.arrayBuffer();
    if(!current())return;
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    const parsed=validate(JSON.parse(raw),Date.now());
    if(!current())return;
    session=parsed;shield=session.activity==='review'&&anyWindow();
    clean();paint();
    tell('Private session opened in this tab. The selected file stays unchanged.');
   }catch{
    if(current())tell('Cannot open this session. Check the file version, dates and marks. Keep the original JSON for recovery.');
   }
  });
 }
 function startPage(){
  content.append(el('h4','Four practicals · 20 marks'),el('p','Work through one question at a time. Submit the full set to unlock the worked answers. A guess still needs checking.'));
  const start=timed=>{if(session)return;fileEpoch++;session=create(timed);changed();paint();};
  const actions=line(content);
  button(actions,'timed','Start 20 minutes',()=>start(true),'p42-primary');
  button(actions,'untimed','Start untimed',()=>start(false));
  content.append(el('p','The timer runs through breaks and reloads. When it ends, writing stops and you choose when to submit.','quiet'));
  button(content,'questions','Printable questions only',()=>printCopy(false));
  const files=el('section');
  files.append(el('h4','Continue later'),el('p','Save your private JSON before leaving. Closing this panel retains drafts in this tab. Share-safe, reload and leaving the page clear them.'));
  loadControl(files);
  content.append(files,el('p','Original practice for self-study. Answers can be inspected in the page code. This mode cannot secure a live examination.','quiet'));
 }
 function duration(ms){
  const n=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
 }
 function updateProgress(){
  if(!session)return;
  const hints=content.querySelectorAll('.p42-switch small');
  hints.forEach((hint,i)=>{
   const r=session.rows[i],n=score(r);
   hint.textContent=session.finished===null?(r.working.trim()?'draft':'blank'):(n===null?'unmarked':n+'/5');
  });
 }
 function progress(){
  const per=el('div',undefined,'p42-switch');
  per.setAttribute('role','group');per.setAttribute('aria-label','Question');
  session.rows.forEach((_,i)=>{
   const q='Q'+(i+1);
   const b=button(per,'q'+(i+1),q,()=>{session.position=i;paint();});
   b.append(el('small'));
   b.setAttribute('aria-pressed',String(session.position===i));
  });
  content.append(per);updateProgress();
 }
 function displayAnswer(i,row){
  const lock=expired();
  progress();question(content,i);response(content,row,lock);
  if(lock)content.append(el('p','Time is up. Answers are locked. Submit when ready to self-mark.','p42-warn'));
  const n=line(content);
  if(i)button(n,'previous','Previous',()=>{session.position--;paint();});
  if(i<3)button(n,'next','Next question',()=>{session.position++;paint();},'p42-primary');
  const submit=button(n,'submit','Submit full set',()=>{
   if(panel.childElementCount)return;
   const count=session.rows.filter(r=>r.working.trim()).length;
   panel.append(el('p',count+' of 4 questions have working. Submission locks these first answers. You can mark blanks afterwards.'));
   const actions=line(panel);
   button(actions,'cancel','Go back',()=>{panel.replaceChildren();submit.focus();});
   button(actions,'confirm','Lock answers and self-mark',()=>{
    if(session.finished!==null)return;
    const now=Date.now();
    if(now<session.started){tell('The current time precedes the start. Check your clock.');return;}
    session.finished=now;session.activity='review';session.position=0;changed();paint();
   },'p42-primary').focus();
  },i===3||lock?'p42-primary':'');
  const panel=el('div',undefined,'p42-confirm');content.append(panel);
  if(session.timed){
   const countdown=()=>{
    if(!visible()){stop();return;}
    const ms=session.started+limit-Date.now();
    clock.textContent=ms>0?duration(ms)+' left':'Time is up';
    if(!lock&&ms<=0){stop();paint();tell('Time is up. Your draft is locked.');}
   };
   countdown();
   if(!lock&&!expired())tick=setInterval(countdown,1000);
  }else clock.textContent='Untimed';
 }
 const repairs=[
  ['Sketch the outside surface in contact with the liquid.','Equate the added mass to the mass displaced by the extra depth.','Label both axes and derive the gradient with its unit.'],
  ['List each object losing thermal energy and its heat capacity.','Separate melting from the warming of the meltwater.','Decide which fraction of the mass actually melted.'],
  ['Mark the node and the first two antinode positions.','Subtract the length equations to remove the common end correction.','Use one resonance length to recover the correction. Check the unit.'],
  ['Convert each balance length to metres before applying the gradient.','Separate the open-circuit e.m.f. from the loaded terminal voltage.','Draw the load and detector as distinct branches.']
 ];
 function protect(i){
  const r=session.rows[i],x=analyse().rows[i];
  if(r.check44?.follow)return false;
  // Marking an earlier test late can open the follow-up immediately.
  if(r.transfer?.finished&&r.transfer.mark===null&&Date.now()>=Math.max(r.transfer.finished,r.redone??0)+day)return true;
  return !!x.availability&&Date.now()>=x.availability.originalOpens;
 }
 function keysBlocked(){return session.rows.some((_,i)=>protect(i));}
 function anyWindow(){
  return session.rows.some((r,i)=>!r.transfer&&Date.now()>=reference(r)+day||protect(i));
 }
 function queue(parent){
  const map=analyse(),best=map.next;
  parent.replaceChildren();
  const heading=el('div',best.rank===9?'All four delayed checks passed':'Next · Q'+(best.i+1)+' · '+best.label,'p43-next');
  heading.setAttribute('role','status');
  const repairsText=map.required?map.repaired+'/'+map.required+' repairs · ':'';
  const tally=el('p',map.marked+'/4 marked · '+repairsText+map.due+' due · '+map.passed+'/4 delayed checks passed','p43-metrics');
  const grid=el('div',undefined,'p43-map');
  grid.setAttribute('role','group');grid.setAttribute('aria-label','Question status and next steps');
  for(const x of map.rows){
   const r=session.rows[x.i];
   const b=button(grid,'step-'+(x.i+1),'Q'+(x.i+1)+' · '+x.label,()=>{
    session.activity='review';session.position=x.i;shield=protect(x.i)||(!r.transfer&&x.complete&&x.repaired);paint();
    const target=content.querySelector(shield||x.plan.ready||r.check44?.follow?'[data-practice42=follow],[data-practice42=transfer],[data-practice42=unshield]':x.needsRewrite||x.plan.needsCorrection?'[data-practice42=repair],[data-practice42=again]':r.transfer?'[data-practice42=transfer]':'.p42-mark select');
    target?.focus();
   });
   b.dataset.tone=x.tone;b.setAttribute('aria-pressed',String(x.i===session.position));
   b.append(el('small',(x.n===null?'Pending':x.n+'/5')+' · '+confidence(r.confidence)));
  }
  parent.append(heading,tally,grid,el('p',map.highLoss+' confident errors · '+map.guessFull+' guessed full marks. Marks and independence are self-reported.','p43-metrics'));
 }
 function shieldedReview(i,row){
  content.append(el('h4','Check recall before reviewing'),el('p','The worked answers and your correction are hidden. Choose a question to see its retest window.'));
  const box=el('section',undefined,'p43-review');content.append(box);queue(box);
  if(analyse().rows[i].plan.ready&&!row.check44?.follow)followPanel(i,row);
  else if(row.transfer)content.append(el('p','This question has already been opened. Pick another question above or return to your review.','quiet'));
  else transferPanel(i,row);
  const active=protect(i);
  if(active&&row.transfer?.finished){
   const section=el('section',undefined,'p46-first');
   section.append(el('strong',row.transfer.mark===null?'First transfer still unmarked':'First transfer saved'),
    el('p','Saving keeps the solution hidden. Opening it now records guidance for this question.'));
   button(section,'review-b',row.transfer.mark===null?'Mark first transfer and record guidance':'Review first transfer and record guidance',()=>{
    recordGuide46(row,Date.now());session.activity='transfer';shield=false;changed();paint(true);
   });
   content.append(section);
  }
  if(active)content.append(el('p','Showing guidance records the reveal in this session. A check started within the next 24 hours will count as practice.','p42-warn'));
  button(content,'unshield',active?'Show guidance and record exposure':'Show my first answers and guidance',()=>{
   if(protect(i)){recordGuide46(row,Date.now());changed();}
   session.activity='review';shield=false;paint(true);
   tell('Review opened. Keep a separate copy of your earlier file.');
  });
 }
 function displayReview(i,row){
  const q=items[i];
  progress();
  const panel=el('section',undefined,'p43-review');content.append(panel);
  const stats=el('p',undefined,'p42-total');stats.setAttribute('role','status');
  content.append(stats,el('p',(session.timed?
   (session.finished-session.started>limit?'Submitted after the timer. Writing locked at 20 minutes.':'20-minute sitting.'):
   'Untimed sitting.')+' Submitted '+local(session.finished)+' · Sri Lanka.','quiet'));
  question(content,i);
  originalResponse(content,row);
  const key=el('section');key.dataset.practice42='key';
  key.append(el('h4','Self-mark each part'),el('p','Use the suggested marks for an equivalent correct method. Enter zero for a blank. Leave unchecked marks empty.','quiet'));
  const advice=el('p',undefined,'p42-advice');
  const update=()=>{
   const total=score(row);
   queue(panel);
   const state=analyse().rows[i];
   stats.textContent=total39(session.rows.map(score))+' · Q'+(i+1)+(total===null?' pending':' · '+total+' / 5')+(row.confidence==='guess'?' · guessed':'');
   const missing=row.marks.findIndex((mark,j)=>mark===null||mark<q.parts[j].marks);
   if(state.conflict)advice.textContent='A saved positive mark has no first response. The original is preserved. Check it or leave the question unmarked.';
   else if(missing>=0){
    const part='('+q.parts[missing].part+')';
    advice.textContent=row.marks[missing]===null?'Mark part '+part+' to locate the first lost mark.':
     'First lost mark in '+part+'. '+repairs[i][missing];
   }else if(row.confidence==='guess')advice.textContent='Full marks with a guess. Explain the uncertain step from memory before transferring.';
   else advice.textContent='All parts awarded.'+(row.transfer?' Review your recorded transfer.':' Use a fresh transfer to check your reasoning.');
   if(row.redone!==null&&!state.repaired)advice.textContent+=' The recorded rewrite is unverified for these marks. Retain it and recheck the correction.';
   const again=content.querySelector('[data-practice42=again]');
   if(again)again.hidden=state.repaired&&!state.plan.needsCorrection;
   const follow=content.querySelector('.p44-follow');
   if(follow)followPanel(i,row,follow);
   for(const k of ['solutions','markdown']){
    const b=content.querySelector('[data-practice42='+k+']');if(b)b.disabled=keysBlocked();
   }
  };
  q.parts.forEach((part,j)=>{
   const group=el('div',undefined,'p42-mark');
   group.append(el('p','('+part.part+') '+part.worked_answer));
   const mark=marking(group,'mark-'+part.part,'Part ('+part.part+')',part.marks,row.marks[j],value=>{
    if(value>0&&!row.working.trim()){
     mark.value=row.marks[j]===null?'':String(row.marks[j]);tell('This response was blank. Enter zero or leave the part unmarked.');return;
    }
    row.marks[j]=value;update();
   });
   key.append(group);
  });
  update();content.append(key,advice);
  const repair=el('section');repair.append(el('h4','Repair one step'));
  notes(repair,row,'lost','First lost step or uncertain reasoning',800);
  if(row.redone===null){
   notes(repair,row,'repair','Correction to make',1200);
   if(row.transfer)repair.append(el('p','Keep the first result. Rewrite the step you missed before opening the follow-up.'));
   button(repair,'redo','Hide guidance and rewrite',()=>{
     if(!row.repair.trim()){tell('Write the specific correction first.');return;}
     proofFor(row);
     session.activity='rewrite';changed();paint();
   });
  }else{
   const proof=row.proof;
   repair.append(el('p','Rewrite recorded '+local(row.redone)+' · Sri Lanka.'),el('p',row.repair),
    el('strong',!proof?.marks?'Earlier rewrite · conditions unverified':proof.seen?'Rewrite after viewing guidance':'Rewrite from memory · self-reported'),el('p',row.rewrite));
   const again=button(repair,'again','Keep this rewrite and start a new correction',()=>{
    const p=proofFor(row);
    if(p.past.length>=3){tell('All four rewrite slots are in use. Save this record before starting a new session.');return;}
    p.past.push({repair:row.repair,rewrite:row.rewrite,redone:row.redone,marks:p.marks,seen:p.seen});
    p.marks=null;p.seen=false;row.repair='';row.rewrite='';row.redone=null;changed();paint();
    content.querySelector('[data-practice42=repair]')?.focus();
   });
   const current=analyse().rows[i];
   again.hidden=current.repaired&&!current.plan.needsCorrection;
  }
  if(row.proof?.past.length){
   const past=el('details',undefined,'p43-history');past.append(el('summary','Earlier corrections · '+row.proof.past.length));
   for(const a of row.proof.past)past.append(el('strong',local(a.redone)+' · '+(a.marks?a.marks.map(v=>v??'–').join(' / '):'marks unverified')),el('p',a.repair),el('p',a.rewrite));
   repair.append(past);
  }
  content.append(repair);
  transferPanel(i,row);
  if(row.transfer?.finished)followPanel(i,row);
  if(i<3)button(content,'next','Mark Q'+(i+2),()=>{session.position++;paint();},'p42-primary');
 }

 function displayRewrite(i,row){
  content.append(el('p','Closed-book rewrite · Rebuild the corrected step without looking at your notes.','p42-advice'));
  question(content,i);
  notes(content,row,'rewrite','Write the method from memory, with units',2500);
  const options=line(content);
  const p=row.proof??{seen:true};
  if(p.seen)content.append(el('p','This retained draft may have been seen alongside guidance. It will be recorded as assisted practice.','p42-warn'));
  button(options,'record',p.seen?'Record assisted practice':'I rewrote this from memory',()=>{
   if(!row.rewrite.trim()){tell('Enter your rewrite first.');return;}
   const now=Date.now();
   if(now<Math.max(row.check44?.follow?.finished??0,row.transfer?.finished??session.finished,p.past?.at(-1)?.redone??0)){tell('Check the time before recording this rewrite.');return;}
   const evidenceNow=proofFor(row);
   evidenceNow.seen=p.seen;evidenceNow.marks=row.marks.slice();row.redone=now;session.activity='review';changed();paint();
   tell('Rewrite recorded. Compare it with the marking guidance.');
  },'p42-primary');
  button(options,'return','Return without confirming',()=>{
   if(row.rewrite.trim())proofFor(row).seen=true;
   session.activity='review';changed();paint();
   tell('Draft retained. No repair time recorded.');
  });
 }
 function reference(row){
  return row.redone!==null&&(!row.transfer||row.redone<=row.transfer.started)?row.redone:session.finished;
 }
 function showWindow45(box,i){
  const w=analyse().rows[i].availability;
  if(!w||!w.pending||w.closes<Date.now())return;
  const text=w.earliest>w.closes?
   'Guidance leaves no independent time in this window. Use this question as practice only.':
   'After guidance, retry from '+local(Math.ceil(w.earliest/60000)*60000)+' · Sri Lanka. Starting now counts as practice.';
  const hint=el('p',text,'p45-time');
  hint.dataset.practice42='guide-delay';box.append(hint);
 }
 function transferPanel(i,row){
  const box=el('section',undefined,'p42-transfer'),anchor=reference(row),now=Date.now();
  box.append(el('h4','Q'+(i+1)+' · Change the method'));
  if(row.transfer===null){
   const opening=anchor+day,closing=anchor+3*day;
   box.append(el('p','Sri Lanka · '+local(opening)+' to '+local(closing)+' · 24–72 hours after '+(row.redone===null?'submission.':'the rewrite.')));
   showWindow45(box,i);
   if(analyse().rows[i].needsRewrite)box.append(el('p','Recheck the correction first. Starting now will use this transfer before the repair.','p42-warn'));
   if(now<opening)box.append(el('p','You can practise early. Once seen, this question cannot count as a fresh delayed attempt.','quiet'));
   if(now>closing)box.append(el('p','The 72-hour window has passed. This still works as practice.','quiet'));
   button(box,'transfer',now<opening?'Practise this transfer early':'Try this transfer',()=>{
    const started=Date.now();
    if(started<anchor){tell('Check the current time against your last attempt.');return;}
    if(started<Math.max(row.redone??0,row.proof?.past.at(-1)?.redone??0)){tell('Check your clock before starting a transfer.');return;}
    const state=analyse().rows[i];
    ledger(row).launch=capture(row,anchor,state.complete&&!state.needsRewrite,null,started);
    shield=false;row.transfer={id:transfers[i].id,started,finished:null,...blank(),unaided:false,mark:null};
    session.activity='transfer';changed();paint();
   });
  }else{
   box.append(el('p',timing39(row.transfer.started,anchor,false)+' '+(row.transfer.mark===null?'Unmarked.':row.transfer.mark+' / 1.')+(row.transfer.confidence==='guess'?' Guessed.':'')),el('p',analyse().rows[i].outcome,'p43-detail'));
   button(box,'transfer','Review the transfer',()=>{
    if(protect(i)){recordGuide46(row,Date.now());changed();}
    session.activity='transfer';shield=false;paint(true);
   });
  }
  content.append(box);
 }
 function followPanel(i,row,existing=null){
  const plan=analyse().rows[i].plan,c=row.check44?.follow;
  const box=existing||el('section',undefined,'p44-follow');
  box.replaceChildren();
  if(!existing)content.append(box);
  box.hidden=!plan.offered;
  if(!plan.offered)return;
  box.append(el('h4','Q'+(i+1)+' · Second transfer'));
  if(c){
   box.append(el('p',(c.mark===null?'Unmarked':c.mark+' / 2')+' · '+confidence(c.confidence)),el('p',plan.outcome,'p43-detail'));
   button(box,'follow','Review second transfer',()=>{shield=false;session.activity='follow';paint();});
   return;
  }
  if(!plan.ready){
   box.append(el('p',plan.needsCorrection?'Repair the first transfer and rewrite the step from memory. Keep your previous correction if you already recorded one.':'Finish the original marking and repair before using the second transfer.'));
   return;
  }
  const now=Date.now();
  box.append(el('p','Original problem · two marks · one opportunity in this session','p44-label'),
   el('p',local(plan.opens)+' to '+local(plan.closes)+' · Sri Lanka','p44-time'),
   el('p','The window starts 24 hours after your first transfer or later repair. Your first result stays in the record.','p44-muted'));
  if(now>plan.closes)box.append(el('p','The window has closed. You can still practise.','p42-warn'));
  showWindow45(box,i);
  if(i===3)box.append(el('p','This follow-up reuses two readings from the 2016 Q4 graph. If you recognise them, leave the independent-work box unchecked.','p45-time'));
  button(box,'follow',now<plan.opens?'Use second transfer early':now>plan.closes?'Use as late practice':'Start second transfer',()=>{
   const started=Date.now(),fresh=analyse().rows[i].plan;
   if(!fresh.ready||row.check44?.follow||started<fresh.anchor){tell('Check the repair and your clock before starting.');return;}
   if(started<fresh.opens&&!window.confirm('Opening this question early uses it up. Continue as practice?'))return;
   if(!visible())return;
   const book=ledger(row);
   book.follow={id:challenges44[i].id,started,finished:null,...blank(),unaided:false,mark:null,
    snapshot:capture(row,fresh.anchor,true,row.transfer.mark,started)};
   session.activity='follow';shield=false;changed();paint();
  },'p42-primary');
 }
 function displayTransfer(i,row){
  const second=session.activity==='follow';
  const q=second?challenges44[i]:transfers[i],t=second?row.check44.follow:row.transfer;
  const snap=second?t.snapshot:row.check44?.launch,anchor=snap?.anchor??reference(row);
  const timing=timing39(t.started,anchor,false);
  content.append(el('h4',(second?'Second transfer ':'Transfer ')+(i+1)+' · '+q.title),el('p',timing+' '+(second?'From the first transfer or later repair.':anchor===row.redone?'From the rewrite.':'From the first submission.'),'quiet'),el('p',q.task+(second?' [2]':' [1]')));
  if(second&&i===3)content.append(el('p','Data overlap with 2016 Q4. If you recognise these readings, record practice only.','p45-time'));
  if(snap?.guided||recentGuide45(row,anchor,t.started))content.append(el('p','Recent guidance recorded. This is practice only.','p42-warn'));
  if(t.finished===null){
   response(content,t);
   const unaided=el('input');unaided.type='checkbox';unaided.checked=t.unaided;
   const check=field(content,'unaided','This question was new to me. I worked closed-book without help.',unaided,()=>{t.unaided=unaided.checked;});
   check.parentNode.className='p42-check';
   if(snap?.guided||recentGuide45(row,anchor,t.started))check.disabled=true;
   button(content,'submit-transfer','Submit transfer and see solution',()=>{
    const now=Date.now();
    if(now<t.started){tell('The current time precedes the start of this transfer. Check your clock.');return;}
    if(!t.working.trim()&&!window.confirm('Submit a blank transfer and show the solution?'))return;
    if(!visible())return;
    t.finished=now;changed();paint();
   },'p42-primary');
   return;
  }
  originalResponse(content,t,'Your transfer');
  const key=el('section');key.dataset.practice42='key';
  key.append(el('h4','Check your reasoning'),el('p',q.worked_answer,'p44-rubric'));
  const outcome=el('p',undefined,'p42-advice');outcome.setAttribute('role','status');
  const show=()=>{
   const initial=score(row);
   const state=analyse().rows[i],text=second?state.plan.outcome:state.outcome;
   outcome.textContent='First attempt · '+(initial===null?'pending':initial+' / 5')+(row.confidence==='guess'?' · guessed':'')+'. '+text;
  };
  const mark=marking(key,(second?'mark-c':'mark-b')+(i+1),second?'Follow-up mark':'Transfer mark',second?2:1,t.mark,v=>{
   if(v>0&&!t.working.trim()){
    mark.value=t.mark===null?'':String(t.mark);tell('A blank transfer cannot earn a mark. Enter zero or leave it unmarked.');return;
   }
   if(!second&&!row.check44?.follow&&Date.now()>=Math.max(t.finished,row.redone??0)+day)recordGuide46(row,Date.now());
   t.mark=v;show();
  });
  show();key.append(outcome);content.append(key);
  button(content,'return','Return to your first attempt',()=>{session.activity='review';paint();});
 }
 function paint(showGuidance=false){
  if(!visible())return;
  stop();clock.textContent='';content.replaceChildren();status.textContent='';
  if(!session)startPage();
  else{
   const i=session.position,row=session.rows[i];
   // Render a protected review without changing the saved activity or the draft bytes.
   const resumed=session.activity==='transfer'&&!!row.transfer?.finished&&protect(i)&&showGuidance!==true;
   if(resumed||session.activity==='review'&&protect(i)&&showGuidance!==true)shield=true;
   if(session.activity==='answer')displayAnswer(i,row);
   else if(resumed||session.activity==='review'&&shield)shieldedReview(i,row);
   else if(session.activity==='review')displayReview(i,row);
   else if(session.activity==='rewrite')displayRewrite(i,row);
   else displayTransfer(i,row);
   const footer=el('section',undefined,'p42-files');
   footer.append(el('p','This tab only. Keep a private JSON file for the next session. Share-safe and reload clear this copy.','quiet'));
   const actions=line(footer);
   button(actions,'save','Save session (.json)',save,'p42-primary');
   if(session.activity==='review'&&!shield){
    const block=keysBlocked();
    button(actions,'markdown','Review for paper retest (.md)',markdown).disabled=block;
    button(actions,'solutions','Printable worked solutions',()=>printCopy(true)).disabled=block;
    if(block)footer.append(el('p','Whole-set review and solution downloads are locked while a delayed check is protected. Save your JSON instead.','p44-muted'));
   }
   if(['answer','review'].includes(session.activity)){
    button(actions,'questions','Printable questions only',()=>printCopy(false));
   }
   button(actions,'reset','Reset this session',()=>{
    if(!window.confirm('Clear this entire on-screen sitting, including drafts, marks and transfers? Save a private session file first if you need a copy.'))return;
    if(!visible())return;
    fileEpoch++;clean();session=null;shield=false;paint();
   });
   content.append(footer);
  }
  refresh();
  screen.scrollTop=0;
  const heading=content.querySelector('h4');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 }
 function open(){
  if(screen||!safe()||!holder.contains(openButton))return;
  if(session?.activity==='review'&&anyWindow())shield=true;
  const panel=el('dialog',undefined,'p42-sheet');
  screen=panel;panel.setAttribute('aria-label','Physics on-screen practice');
  const tools=el('div',undefined,'p42-toolbar');
  clock=el('span',undefined,'p42-clock');clock.setAttribute('role','timer');tools.append(clock);
  button(tools,'close','Close',dismiss);
  button(tools,'share','Share-safe',()=>{
   const share=$('share');share.checked=true;share.dispatchEvent(new Event('change'));
  });
  content=el('div',undefined,'p42-body');
  status=el('p',undefined,'p42-status');status.setAttribute('role','status');
  panel.append(tools,content,status);
  panel.addEventListener('cancel',e=>{e.preventDefault();if(screen===panel)dismiss();});
  panel.addEventListener('close',()=>{if(screen===panel)dismiss();});
  holder.append(panel);panel.showModal();paint();
 }
 openButton.addEventListener('click',open);
 return {clear,busy,refresh,hasSession:()=>!!session};
}

// The directory, detail dialog and legacy quick picker use the same paper and history IDs.
// A missing attempt in this tab says nothing about attempts elsewhere.
function relatedPhysics43(rows,current,seen,unseenOnly){
 const candidates=[];
 for(const row of rows){
  if(row.id===current.id||row.q!==current.q||row.primary_family!==current.primary_family)continue;
  const repeat=Boolean(seen(row));
  if(!repeat||!unseenOnly)candidates.push({row,repeat,distance:Math.abs(row.year-current.year)});
 }
 candidates.sort((a,b)=>Number(a.repeat)-Number(b.repeat)||a.distance-b.distance||b.row.year-a.row.year);
 return candidates[0]||null;
}
function mountExplorer42(parent,card,legacy,live,practiceActive){
 const notes=physicsMethods42(), model=physicsModel42(physicsData42,notes);
 const root=el('section',undefined,'x42');
 root.id='physics-index42';root.setAttribute('aria-label','Find a structured question');
 parent.append(root);
 let closed=false,detail=null,anchor=null,pair=null,pickedYear=2025,remembered='',activeFamily='',activeSkill='',firstLoad=true;
 const narrow=window.matchMedia?.('(max-width: 760px)')||{matches:false,addEventListener(){},removeEventListener(){}};
 const valid=()=>!closed&&live()&&!privateBlocked()&&!practiceActive()&&root.isConnected;
 const locked=()=>closed||!live()||privateBlocked()||practiceActive();
 const info=r=>physicsInfo38({year:r.year,number:r.q,id:'scan34-physics-'+r.year+'-II'},shelf34,sessions34,Date.now());
 const lang={EN:'English',SI:'Sinhala',TA:'Tamil'};
 const name=r=>r.year+' · Q'+r.q;
 function btn(key,label,action,cls=''){
  const b=el('button',label,cls);b.type='button';b.dataset.x42=key;
  b.addEventListener('click',()=>{if(valid()&&b.isConnected&&root.contains(b)&&!b.disabled)action(b);});return b;
 }
 function selector(key,label,values,defaultValue){
  const wrap=el('label',label),field=el('select');field.dataset.x42=key;
  field.autocomplete='off';wrap.append(field);controls.append(wrap);
  for(const [v,s] of values)field.add(new Option(s,String(v)));
  field.value=String(defaultValue);return field;
 }
 function pressed(b,on){b.setAttribute('aria-pressed',String(Boolean(on)));}
 function visit(row,opening){
  if(!valid()||!row)return;
  const available=info(row).paper;
  if(!available||row.year===2015)return;
  const paper=localPaper34(available.id);
  if(!paper?.second||!paper.paper||paper.examYear!==row.year||paper.subject!=='physics')return;
  if(opening)closeDetail(false);
  beginLocal34(paper,[row.q],10);
 }
 const controls=el('div',undefined,'x42-controls');
 const search=el('input');search.type='search';search.autocomplete='off';search.maxLength=100;
 search.placeholder='Try 2022 Q1, metre bridge or emf';search.dataset.x42='search';
 const box=el('label','Search by task, instrument, year or question','x42-search');box.append(search);controls.append(box);
 const values=Array.from({length:25},(_,i)=>[2025-i,2025-i]);
 const position=selector('q','Question',[['','All positions'],[1,'Q1'],[2,'Q2'],[3,'Q3'],[4,'Q4']],'');
 const from=selector('from','From',values,2001),to=selector('to','Through',values,2025);
 const medium=selector('language','Guide source language',[['','All languages'],...Object.entries(lang)],'');
 const actions=el('div',undefined,'x42-actions');
 const all=btn('all','All 25 years',()=>windowRange(2001));
 const recent=btn('recent','2019–2025',()=>windowRange(2019));
 const graphs=btn('graphs','Graph practice',()=>chooseSkill('graph'));
 const equipment=btn('equipment','Apparatus & precautions',()=>chooseSkill('apparatus'));
 const unseen=el('input');unseen.autocomplete='off';unseen.type='checkbox';unseen.dataset.x42='unseen';
 const checked=el('input');checked.autocomplete='off';checked.type='checkbox';checked.dataset.x42='checked';
 const checkedLabel=el('label',undefined,'f38-option');
 checkedLabel.append(checked,el('span','Checked methods only'));
 const notSeen=el('label',undefined,'f38-option');notSeen.append(unseen,el('span','Unseen in loaded history'));
 actions.append(all,recent,graphs,equipment,btn('clear','Clear filters',()=>{clear();render();search.focus();}),checkedLabel,notSeen);
 const stats=el('details',undefined,'x42-stats'),statsTitle=el('summary','Compare topic frequencies');
 const charts=el('div',undefined,'x42-charts');
 stats.append(statsTitle,el('p','Bars count all sittings for that position in the date range. Choosing a family keeps your other filters, so the list may show fewer questions.','quiet'),charts);
 const pairList=el('details',undefined,'x42-pairlist'),pairs=el('div',undefined,'x42-pairs'),comparison=el('div');
 pairList.append(el('summary','What changed between two papers?'),el('p','Pick a pair. For a 20-minute drill, open each question in turn and allow ten minutes per attempt. Check your reasoning after both. Fixed pairs are independent of the index filters.','quiet'),pairs,comparison);
 const result=el('p',undefined,'x42-result');result.setAttribute('role','status');
 const index=el('div',undefined,'x42-index'),toolbar=el('div',undefined,'x42-top'),pager=el('div',undefined,'x42-pager');
 const save=btn('print','Printable index',()=>{
  const rows=matching();if(rows.length)download('private-paper-physics-index.html',printIndex42(rows),'text/html');
 });
 toolbar.append(result,save);
 let expanded=false;
 const filterToggle=btn('filters','More filters',()=>{expanded=!expanded;updateFilters();},'x42-filter-toggle');
 controls.id='x42-fields';actions.id='x42-options';filterToggle.setAttribute('aria-controls','x42-fields x42-options');
 function updateFilters(){
  const folded=narrow.matches&&!expanded;
  const count=[position.value,medium.value,from.value!=='2001'||to.value!=='2025',activeSkill,activeFamily,unseen.checked,checked.checked].filter(Boolean).length;
  filterToggle.hidden=!narrow.matches;
  filterToggle.setAttribute('aria-expanded',String(!folded));
  filterToggle.textContent=(folded?'More filters':'Hide filters')+(count?' · '+count+' active':'');
  for(const field of [position,medium,from,to])field.parentElement.hidden=folded;
  actions.hidden=folded;
 }
 root.append(controls,filterToggle,actions,stats,pairList,toolbar,pager,index);
 const resetPage=()=>{pickedYear=0;};
 function clear(){
  search.value='';position.value=medium.value='';activeSkill=activeFamily='';unseen.checked=false;checked.checked=false;
  from.value='2001';to.value='2025';resetPage();
 }
 function windowRange(y){from.value=String(y);to.value='2025';resetPage();render();}
 function chooseSkill(skill){
  activeSkill=activeSkill===skill?'':skill;resetPage();render();
 }
 const dateRows=()=>model.range(Number(from.value),Number(to.value));
 function matching(){
  return model.filter(dateRows(),{position:Number(position.value),lang:medium.value,query:search.value,
   checked:checked.checked,skill:activeSkill,family:activeFamily,unseen:unseen.checked},r=>info(r).seen);
 }
 function chart(){
  charts.replaceChildren();const scope=dateRows();
  if(!scope.length){charts.append(el('p','Choose a valid range to compare frequencies.'));return;}
  for(const q of [1,2,3,4]){
   const section=el('section');section.append(el('h4','Q'+q+' · '+['Mechanics & measurement','Thermal physics','Light & sound','Electricity & magnetism'][q-1]));
   model.frequency(scope,q).sort((a,b)=>b.n-a.n).forEach(group=>{
    const selected=activeFamily===group.family&&Number(position.value)===q;
    const b=btn('family','',()=>{
     position.value=selected?'':String(q);activeFamily=selected?'':group.family;resetPage();
     render();result.tabIndex=-1;result.focus({preventScroll:true});toolbar.scrollIntoView({block:'nearest'});
    },'x42-frequency');
    b.dataset.q=String(q);b.dataset.family=group.family;b.disabled=group.n===0;pressed(b,selected);
    const bar=el('progress');bar.max=group.total;bar.value=group.n;bar.setAttribute('aria-hidden','true');
    b.append(el('span',group.family),el('strong',group.n+'/'+group.total),bar);section.append(b);
   });charts.append(section);
  }
 }
 function render(){
  if(!valid()||!card.open)return;
  updateFilters();
  const data=matching(),years=[...new Set(data.map(r=>r.year))];
  const invalid=Number(from.value)>Number(to.value);
  result.textContent=invalid?'Choose a start year before or equal to the end year.':
   data.length+' of '+dateRows().length+' references · '+years.length+' matching '+(years.length===1?'year':'years')+
   (activeFamily?' · '+activeFamily:'')+(activeSkill?' · source-checked '+(activeSkill==='graph'?'graphs':'apparatus'):'')+
   (checked.checked?' · checked methods':'')+(unseen.checked?' · No attempt in loaded history':'');
  pressed(all,from.value==='2001'&&to.value==='2025');pressed(recent,from.value==='2019'&&to.value==='2025');
  pressed(graphs,activeSkill==='graph');pressed(equipment,activeSkill==='apparatus');
  statsTitle.textContent='Topic frequencies · '+from.value+'–'+to.value;
  save.disabled=!data.length;chart();pager.replaceChildren();index.replaceChildren();
  if(!data.length){
   index.append(el('p',invalid?'There are no sittings in this interval.':'No matches. Try a shorter term or another language.'),
    btn('reset','Show all questions',()=>{clear();render();search.focus();}));return;
  }
  if(!years.includes(pickedYear))pickedYear=years[0];
  const compact=narrow.matches;
  const offset=compact?years.indexOf(pickedYear):0;
  const jump=el('select');jump.dataset.x42='jump';jump.setAttribute('aria-label','Jump to a matching year');
  for(const y of years)jump.add(new Option(String(y),String(y)));jump.value=String(pickedYear);
  function go(y,restore){
   if(!valid()||!years.includes(y))return;pickedYear=y;
   if(compact){render();const target=pager.querySelector('[data-x42="'+restore+'"]');(target&&!target.disabled?target:pager.querySelector('select')).focus({preventScroll:true});}
   else{const row=index.querySelector('[data-year42="'+y+'"]');row?.querySelector('button')?.focus({preventScroll:true});row?.scrollIntoView({block:'nearest'});}
  }
  jump.addEventListener('change',()=>go(+jump.value,'jump'));
  const newer=btn('newer','Newer',()=>go(years[offset-1],'newer')),older=btn('older','Older',()=>go(years[offset+1],'older'));
  newer.disabled=offset<1;older.disabled=offset>=years.length-1;
  if(compact)pager.append(newer,jump,older);
  else pager.append(el('span','Jump to year'),jump);
  const table=el('table');table.setAttribute('aria-label','Physics structured questions by exam year');
  const head=table.createTHead().insertRow();
  const columns=position.value?[+position.value]:[1,2,3,4];
  for(const title of ['Year',...columns.map(q=>'Q'+q+' · '+['Measurement','Thermal','Light & sound','Electricity'][q-1])]){
   const h=el('th',title);h.scope='col';head.append(h);
  }
  const body=table.createTBody();
  for(const y of (compact?[pickedYear]:years)){
   const tr=body.insertRow(),th=el('th',String(y));tr.dataset.year42=String(y);th.scope='row';
   th.append(el('small',model.sources.get(y).language+(y===2025?' · provisional':'')));tr.append(th);
   for(const n of columns){
    const r=data.find(x=>x.year===y&&x.q===n),cell=tr.insertCell();
    if(!r){cell.textContent='—';cell.className='x42-unused';continue;}
    const v=info(r),b=btn('row','',trigger=>openDetail(r,trigger),'x42-task');b.dataset.id42=r.id;
    b.setAttribute('aria-label',name(r)+' · '+r.topic+(v.seen?' · seen':''));
    b.append(el('b','Q'+r.q),el('span',r.topic));
    if(v.seen||v.paper)b.append(el('small',v.seen?'Seen in history':v.paper.provisional?'Check edition':'Local scan'));
    cell.append(b);
   }
  }
  index.append(table);
 }
 function links(box,target,text,answers=false){
  const url=new URL(target);
  if(url.protocol!=='https:')return;
  const a=el('a',text+(answers?' · Includes answers':''),'x42-ref');
  a.href=url.href;a.rel='noreferrer noopener';a.target='_blank';a.referrerPolicy='no-referrer';
  const gate=e=>{if(!valid()||!detail?.open||!detail.contains(a)){e.preventDefault();return;}};
  a.addEventListener('click',gate);a.addEventListener('auxclick',gate);box.append(a);
 }
 function putHash(id){
  const u=new URL(location.href);u.hash=id;
  if(u.href!==location.href)history.replaceState(history.state,'',u);
 }
 function closeDetail(restore=true,change=true){
  const old=detail;detail=null;if(old){if(old.open)old.close();old.replaceChildren();old.remove();}
  if(change&&model.questions.has(location.hash.slice(1)))putHash(remembered);
  if(restore&&anchor?.isConnected)anchor.focus({preventScroll:true});
  anchor=null;
 }
 function openDetail(row,trigger){
  if(!valid()||!row)return;
  if(!detail){
   anchor=trigger;remembered=model.questions.has(location.hash.slice(1))?'':location.hash;
   detail=el('dialog',undefined,'x42-dialog');root.append(detail);detail.setAttribute('aria-labelledby','x42-focus');
   const mounted=detail;
   mounted.addEventListener('cancel',e=>{e.preventDefault();if(detail===mounted)closeDetail();});
   mounted.addEventListener('close',()=>{if(detail===mounted)closeDetail();});
  }
  const {year,q,method,ref}=row,v=info(row),head=el('h3',row.topic);head.id='x42-focus';head.tabIndex=-1;
  const nav=el('div',undefined,'x42-top');
  nav.append(el('strong',name(row)+' · Part A','d38-kicker'),btn('back','Close',()=>closeDetail()));
  detail.replaceChildren(nav,head,el('p',row.primary_family+' · '+(method?.verified?'Topic checked':'Revision lead'),'quiet'));
  if(year===2013&&q===3)detail.append(el('p','The first length in the local scan has an unclear decimal. Check it against a clean copy before starting. If you cannot verify it, practise the method without awarding a numerical mark.','p45-time'));
  if(year===2016&&q===4)detail.append(el('p','Two readings also appear in the second electricity transfer. If you recognise them, use the other exercise as practice.','p45-time'));
  if(v.seen)detail.append(el('p',v.seen+' loaded attempt'+(v.seen===1?'':'s')+' · latest '+(v.last||'mark pending')+(v.guessed?' · guessed':'')+'.'));
  if(v.paper){
   detail.append(el('p',(v.paper.provisional?'Check this provisional edition. ':'')+'Confirm the printed Q'+q+' on the scan. '+(v.paper.scheme?'Marking material opens after finishing.':'Bring the matching scheme.')),
    btn('start','Start Q'+q+' · 10 min',()=>visit(row,true),'x42-primary'));
  }else detail.append(el('p',year===2015?'The local extract contains marking commentary. Bring a clean paper for this question.':'Use your own matching English Paper II. This entry is a topic label.','quiet'));
  const task=el('details',undefined,'x42-note');task.append(el('summary','Review the method after attempting'));
  if(method){
   task.append(el('p',method.basis,method.verified?'quiet':'f38-warn'));
   if(method.parts47)task.append(el('strong','Reported raw marks by part'),el('p',method.parts47.map((v,i)=>String.fromCharCode(97+i)+' · '+v).join('   /   ')+' · 10 available. Record only marks you have checked.','gain47-parts'));
   for(const [label,copy] of [['Measurements',method.measure],['Graph',method.plot],['Error control',method.error]]){
    if(copy)task.append(el('strong',label),el('p',copy));
   }
   task.append(el('small','Independent explanation. Use the matching scheme to award marks.'));
  }else task.append(el('p','No checked method for this sitting. Use the original diagram to identify what changes, what stays fixed and which quantities are measured.'));
  detail.append(task);
  const refBox=el('details',undefined,'x42-note');refBox.append(el('summary','Source & related practicals'),
   el('p',lang[ref.language]+' · '+ref.source_type+' · '+ref.locator));
  if(year===2013||year===2014)refBox.append(el('p','The guide link is '+(year===2013?'Tamil':'Sinhala')+'. The method uses an English reprint and a provisional answer compilation. Check your exact edition.','quiet'));
  if(year===2017)refBox.append(el('p','The supplied link is Sinhala. The method review used separate English paper and pre-amendment scheme copies.','quiet'));
  if(year===2016)refBox.append(el('p','The supplied evaluation report contains marking material. The question review used separate English pages.','quiet'));
  if(year===2024||year===2025)refBox.append(el('p','Check for amendments before marking.','f38-warn'));
  if(!ref.public_url)refBox.append(el('p','No public link supplied. The 2025 scan is provisional.','f38-warn'));
  else{
   const risky=/scheme|collection|evaluation/i.test(ref.source_type);
   const jump=year===2021?'https://www.doenets.lk/images/resources/EVRE/01Physics-E_1681709770971.pdf#page='+[16,20,23,26][q-1]:ref.public_url;
   links(refBox,jump,year===2021?'Department scheme':'Open supplied copy',risky);
   refBox.append(el('p','External reference. If the copy is unavailable offline, use the exam year, question and locator above. Confirm the medium and edition.','quiet'));
  }
  if(row.related_NIE_experiments.length){
   links(refBox,notes.handbook.url,'Related NIE practice · '+row.related_NIE_experiments.join(', '));
   refBox.append(el('p',notes.handbook.status,'quiet'));
  }else refBox.append(el('p','No related NIE number supplied.'));
  detail.append(refBox);
  // Exact searches such as "2022 Q1" should still lead to a different year.
  const nextRelated=()=>relatedPhysics43(model.filter(dateRows(),{lang:medium.value,skill:activeSkill,checked:checked.checked}),
   row,r=>info(r).seen,unseen.checked);
  const related=nextRelated();
  if(related){
   const other=related.row;
   detail.append(el('h4','Try the same family'),btn('related',name(other)+' · '+other.topic+
    (related.repeat?' · Seen in history':' · No loaded attempt'),()=>{
     const latest=nextRelated();
     if(!latest||latest.row.id!==other.id||latest.repeat!==related.repeat){openDetail(row,null);return;}
     openDetail(other,null);
    }));
  }else if(unseen.checked){
   const empty=el('p','No other question in this family matches your filters outside the loaded history.','quiet');
   empty.dataset.x42='related-empty';detail.append(empty);
  }
  const id=el('a','Link to this question','x42-ref');id.href='#'+row.id;id.dataset.x42='permalink';
  id.addEventListener('click',e=>{e.preventDefault();if(valid()&&detail?.contains(id))putHash(row.id);});
  detail.append(id);
  if(!detail.open)detail.showModal();putHash(row.id);detail.scrollTop=0;head.focus({preventScroll:true});
 }
 // The standalone paper exercise never changes an existing mini-paper or a saved result.
 function circuitPractice46(){
  const section=el('section',undefined,'p46-extra');
  const exercise=circuit46[0];
  section.append(el('strong','New problem · '+exercise.minutes+' min on paper'),el('p','Try new readings without opening a worked method. Keep your working on paper. This exercise saves no mark.'));
  const begin=btn('new-load','Try the voltmeter problem',()=>{
   const title=el('h4',exercise.title);title.tabIndex=-1;
   const start=Date.now();
   const check=btn('check-load','I have finished · show the method',()=>{
    if(!section.isConnected||privateBlocked()||!section.contains(check))return;
    const elapsed=Math.floor(Math.max(0,Date.now()-start)/1000);
    const answer=el('div',undefined,'p46-result');answer.tabIndex=-1;
    answer.append(el('strong','Time on task · '+Math.floor(elapsed/60)+' min '+(elapsed%60)+' s'));
    for(const [index,step] of exercise.steps.entries())answer.append(el('p',(index+1)+'. '+step));
    const close=btn('hide-load','Close the method',()=>{answer.remove();section.replaceWith(circuitPractice46());comparison.querySelector('[data-x42="new-load"]')?.focus();});
    answer.append(el('p','Cover the solution and rewrite your first missed step. Use new readings next time.'),close);
    check.replaceWith(answer);answer.focus();
   });
   section.replaceChildren(title,el('p',exercise.task),el('p','Write the units and the reason before checking.'),check);
   title.focus();
  });
  section.append(begin);return section;
 }
 for(const item of notes.pairs){
  const b=btn('pair','Q'+item.q+' · '+item.a+' and '+item.b,()=>{
   pair=item;comparison.replaceChildren();
   for(const x of pairs.children)pressed(x,x===b);
   const desk=el('div',undefined,'x42-compare');
   for(const y of [item.a,item.b]){
    const r=model.questions.get('LK-PHY-'+y+'-IIA-Q'+item.q);
    const side=el('div');side.append(el('strong',String(y)),el('p',r.topic),el('small',r.method?.verified?'Topic checked':'Provisional example'));desk.append(side);
   }
   const prompts=el('div',undefined,'s45-prompts');
   for(const y of [item.a,item.b]){
    const r=model.questions.get('LK-PHY-'+y+'-IIA-Q'+item.q);
    const control=btn('pair-open','Open '+y+' Q'+item.q,()=>openDetail(r,control));
    control.setAttribute('aria-label','Open '+y+' Physics Q'+item.q+' in the question index');
    prompts.append(control);
   }
   const reveal=btn('reveal','Check my reasoning',()=>{
    if(pair!==item)return;
    const answer=el('p',item.answer,'x42-answer');
    const hide=btn('conceal','Hide explanation',()=>{
     if(pair===item){answer.remove();hide.replaceWith(reveal);reveal.focus();}
    });
    answer.tabIndex=-1;reveal.replaceWith(answer,hide);answer.focus();
   });
   comparison.append(desk,prompts,el('p',item.ask,'s45-ask'),el('p','Answer from memory before revealing the explanation.','quiet'),reveal);
   if(item.exercise)comparison.append(circuitPractice46());
  });pairs.append(b);
 }
 pairList.addEventListener('toggle',()=>{
  if(!pairList.open){
   comparison.replaceChildren();pair=null;
   for(const b of pairs.children)pressed(b,false);
  }
 });
 function handleHash(){
  if(!valid())return;
  const row=model.questions.get(location.hash.slice(1));
  if(row){
   card.open=true;render();openDetail(row,root.querySelector('[data-id42="'+row.id+'"]')||search);
  }else if(detail)closeDetail(true,false);
 }
 function refresh(){
  if(closed)return;
  const guard=locked();
  root.hidden=legacy.hidden=guard;
  if(guard){
   closeDetail(false);comparison.replaceChildren();pair=null;
   for(const b of pairs.children)pressed(b,false);
   return;
  }
  if(firstLoad){firstLoad=false;if(model.questions.has(location.hash.slice(1))){handleHash();return;}}
  if(card.open&&!detail)render();
 }
 for(const field of [search,from,to,position,medium,unseen,checked]){
  field.addEventListener(field===search?'input':'change',()=>{
   if(!valid())return;
   if(field===position)activeFamily='';
   resetPage();render();
  });
 }
 const changed=()=>{if(valid()){updateFilters();if(!detail)render();}};
 narrow.addEventListener('change',changed);
 window.addEventListener('hashchange',handleHash);
 return {refresh,clear(){
  closed=true;closeDetail(false,false);
  narrow.removeEventListener?.('change',changed);window.removeEventListener?.('hashchange',handleHash);
  root.replaceChildren();root.remove();
 }};
}

// Stage 38 Physics guide model
const structured38=[[2025,["Liquid density with a weighted boiling tube",1],["Specific heat capacity of lead shot by mixing",0],["Prism refractive index and critical angle",0],["Dry-cell internal resistance by potentiometer",0]],[2024,["Wire density using a micrometer",2],["Latent heat from steam and water",0],["Minimum deviation with a spectrometer",0],["Temperature coefficient by metre bridge",1]],[2023,["Gravitational acceleration with a simple pendulum",0],["Specific latent heat of fusion of ice",0],["Convex-lens focal length and images",1],["Wire resistivity by metre bridge",1]],[2022,["Force parallelogram and relative density",3],["Specific latent heat of vaporisation",0],["Speed of sound with a resonance tube",2],["Comparing cell e.m.f.s by potentiometer",0]],[2021,["Spring oscillation period and suspended mass",0],["Dew point and relative humidity",1],["Liquid refractive index by travelling microscope",1],["Wire resistivity and temperature coefficient by metre bridge",1]],[2020,["Spring constant from load and extension",0],["Boyle’s law with a quill tube",2],["Vibrating string on a sonometer",3],["Cell e.m.f. and internal resistance from V–I data",2]],[2019,["Surface tension from capillary rise",1],["Thermal conductivity by Searle’s method",3],["Prism angle and refractive index by spectrometer",0],["Cell resistance and LEDs using a potentiometer",0]],[2018,["Relative density with Hare’s apparatus",1],["Charles’s law for trapped gas",2],["Glass block and travelling microscope",1],["Photodiode pulses, transformer and Zener regulation",2]],[2017,["Moments of a balanced metre rule",3],["Liquid heat capacity from a cooling curve",4],["String mass per unit length by sonometer",3],["Voltmeter resistance and loading",2]],[2016,["Bulk density and material density",1],["Dew point and relative humidity",1],["Resonance-tube end correction",2],["Cell e.m.f. and internal resistance from V–I data",2]],[2015,["Pendulum timing and gravitational acceleration",0],["Pressure law at fixed gas volume",2],["Convex lens and no parallax",1],["Internal resistance by potentiometer",0]],[2014,["Vessel dimensions with vernier callipers",2],["Latent heat of vaporisation by electrical heating",0],["Prism refractive index by spectrometer",0],["Unknown resistance from voltage and current",2]],[2013,["Hydrostatic upthrust",1],["Linear expansion of a perforated lead tube",2],["Resonance of an air column",2],["Comparing resistances by metre bridge",1]],[2012,["Stone density by displacement",1],["Specific latent heat of fusion of ice",0],["Graph of the convex-lens formula",1],["Internal resistance by potentiometer",0]],[2011,["Radius of curvature by spherometer",2],["Heat exchange between calorimeter and cup",0],["Speed of sound and end correction in a resonance tube",2],["Voltmeter and unknown resistance",2]],[2010,["Spring load and extension",0],["Humidity and vapour pressure",1],["Microscope image formation",1],["Coil resistance by metre bridge",1]],[2009,["Liquid columns in Hare’s apparatus",1],["Heat conduction along a metal rod",3],["Resonant length on a sonometer",3],["Comparing e.m.f.s by potentiometer",0]],[2008,["Oscillations of a loaded spring",0],["Heat conduction by Searle’s method",3],["Ray path and refraction in a prism",0],["Ammeter and voltmeter readings",2]],[2007,["Mixed measuring instruments",2],["Specific heat capacity",0],["Stretched string on a sonometer",3],["Potentiometer balance lengths",0]],[2006,["Simple pendulum oscillations",0],["Liquid specific heat by cooling",4],["Prism deviation by spectrometer",0],["Magnetic force in a current balance",2]],[2005,["Parallelogram of forces",3],["Latent heat of fusion of ice",0],["Sonometer resonance",3],["Internal resistance by potentiometer",0]],[2004,["Wire measurement with a micrometer",2],["Heat exchange between water and metal",0],["Lens object and image distances",1],["Moving-coil galvanometer",2]],[2003,["Relative density using a U-tube",1],["Humidity and vapour pressure",1],["Tuning forks with a resonance tube",2],["Voltmeter resistance in a circuit",2]],[2002,["Dimensions measured with vernier callipers",2],["Specific heat of a composite sample",0],["Speed of sound with a resonance tube",2],["Milliammeter resistance scale",2]],[2001,["Spring extension and friction",0],["Vapour pressure and humidity",1],["Deviation of light by a prism",0],["Strain gauge and Wheatstone bridge",2]]];
const topics38=[
 ['Springs and pendulums','Fluids, density and surface tension','Measuring instruments','Forces and moments'],
 ['Heat capacity, exchange and latent heat','Humidity','Gas laws and thermal expansion','Conduction','Cooling curves'],
 ['Prism optics','Lenses and microscopes','Resonance tubes','Sonometers'],
 ['Potentiometers','Metre bridges','Other circuits, meters and magnetism']
];
function physicsHits38(q,group=-1,from=2001){
 if(!Number.isInteger(q)||q<1||q>4||!Number.isInteger(group)||group< -1||group>=topics38[q-1].length||![2001,2019].includes(from))return [];
 return structured38.filter(r=>r[0]>=from&&r[0]<=2025&&(group===-1||r[q][1]===group)).map(r=>({year:r[0],number:q,task:r[q][0],group:r[q][1],id:'scan34-physics-'+r[0]+'-II'}));
}
function physicsInfo38(hit,entries,history,now){
 const paper=entries.find(p=>p.id===hit.id&&p.paper===true&&p.second===true&&p.year===hit.year&&p.subject==='physics'&&hit.year!==2015&&hit.year<=2025);
 const rows=history.filter(s=>s.paper===hit.id&&s.subject==='physics'&&s.year===hit.year&&Date.parse(s.at)<=now&&s.items.some(item=>item.number===hit.number)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const item=rows[0]?.items.find(i=>i.number===hit.number);
 return {paper,seen:rows.length,last:item?.state==='blank'?'blank':item?.mark||'',guessed:item?.state==='guessed'};
}
// End Stage 38 Physics guide model

let updatePhysics38=null,clearPhysics38=null,physicsBusy42=null;
function physicsView38(){
 const host=$('physics38');
 if(!host)return;
 if(!ready34()){
  if(clearPhysics38)clearPhysics38();
  updatePhysics38=clearPhysics38=null;host.replaceChildren();host.hidden=true;return;
 }
 if(updatePhysics38){updatePhysics38();return;}
 host.hidden=false;
 const card=el('details',undefined,'f38');card.id='phys38-main';
 const heading=el('summary','Physics · Structured questions');
 card.append(heading);host.append(card);
 const live=()=>host===$('physics38')&&!host.hidden&&card.parentNode===host&&card.isConnected&&ready34()&&!timedRun;

 const button=(title,id,fn)=>{
  const b=el('button',title);b.type='button';b.dataset.phys38=id;
  b.addEventListener('click',()=>{if(live()&&card.contains(b)&&b.isConnected)fn();});return b;
 };
 const tag=el('div',undefined,'f38-intro');
 tag.append(el('span','Paper II · Part A','d38-kicker'),el('h3','Find a question. Test the method.'),el('p','2001–2025 · 100 question references · English revision guide. Counts describe past tasks. They do not predict the next paper.','quiet'));
 const drills=el('div',undefined,'f38-drills'),picks=el('div',undefined,'f38-tabs'),graph=el('div',undefined,'f38-chart'),results=el('div',undefined,'f38-results');
 const sub=el('div',undefined,'f38-split'),left=el('div'),right=el('div'),years=el('div',undefined,'f38-years');
 const recent=el('input'),unseen=el('input');recent.type=unseen.type='checkbox';recent.autocomplete=unseen.autocomplete='off';
 function label(s,field){const wrapper=el('label',undefined,'f38-option');wrapper.append(field,el('span',s));return wrapper;}
 const chips=el('div',undefined,'f38-tabs');
 chips.append(label('2019–2025 only',recent),label('Unseen in loaded Paper II history',unseen));
 const summary=el('div',undefined,'f38-total');summary.setAttribute('role','status');
 let pos=4,group=-1,year=2022;
 const chosen=el('div',undefined,'f38-focus');
 const all=()=>physicsHits38(pos,group,recent.checked?2019:2001);
 const info=r=>physicsInfo38(r,shelf34,sessions34,Date.now());
 function show(r){
  chosen.replaceChildren();
  if(!r){chosen.append(el('p','No references match. Clear a filter or choose another topic.'));return;}
  year=r.year;
  for(const b of years.children)b.setAttribute('aria-pressed',String(b.dataset.phys38==='year-'+year));
  const v=info(r),p=v.paper;
  chosen.append(el('span',year+'  /  Q'+pos,'d38-kicker'),el('h4',r.task));
  if(year===2025)chosen.append(el('p','Provisional task label. Verify it in the printed paper.','f38-warn'));
  if(v.seen)chosen.append(el('p',v.seen+' loaded attempt'+(v.seen===1?'':'s')+' · latest '+v.last+(v.guessed?' · guessed':'')+'. Open saved work to check repair dates.'));
  else chosen.append(el('p','No matching attempt in loaded scan history. Check your other work before treating this as new.','quiet'));
  if(p){
   if(p.provisional)chosen.append(el('p','Archive date only for the paper or marking copy. Verify the printed edition.','f38-warn'));
   chosen.append(el('p','Paper II scan · '+(p.scheme?'marking material after finishing':'bring a matching scheme')+'. The scan may be partial. Check the question before recording a result.','quiet'));
   const start=button('Start '+year+' Q'+pos+' · 10 min','start',()=>{
    const paper=localPaper34(r.id);
    if(!live()||!info(r).paper||!paper?.second||!paper.paper||paper.examYear!==r.year||r.number!==pos||year!==r.year||r.year===2015)return;
    beginLocal34(paper,[r.number],10);
   });
   chosen.append(start);
  }else chosen.append(el('p',year===2015?'Use a clean copy of your own. The local extract contains marking commentary.':'Use your own English Paper II and seek Q'+pos+'. No scan for this sitting is attached here.','f38-warn'));
 }
 function refresh(){
  if(!live()||!card.open)return;
  const rows=all().filter(r=>!unseen.checked||!info(r).seen);
  const n=rows.filter(r=>info(r).paper).length;
  summary.textContent=rows.length+' references · '+n+' local paper entries';
  years.replaceChildren();
  for(const r of rows){
   const b=button(String(r.year),'year-'+r.year,()=>show(r));
   const state=info(r);
   b.setAttribute('aria-label',r.year+' Q'+pos+' · '+r.task+(state.seen?' · attempted':'')+(!state.paper?' · own copy required':''));
   b.append(el('small',state.seen?'Seen':!state.paper?'Own copy':state.paper.provisional?'Check date':'Scan'));
   years.append(b);
  }
  show(rows.find(r=>r.year===year)||rows[0]);
 }
 function chart(){
  for(const b of picks.children)b.setAttribute('aria-pressed',String(b.dataset.phys38==='q'+pos));
  graph.replaceChildren();
  const labels=topics38[pos-1];
  const reset=button('All Q'+pos+' topics','all',()=>{group=-1;chart();});
  reset.setAttribute('aria-pressed',String(group===-1));graph.append(reset);
  const axis=el('div',undefined,'f38-axis');
  for(const name of ['Main task','All 25','Last 7'])axis.append(el('span',name));
  graph.append(axis);
  labels.forEach((name,i)=>{
   const b=button('','topic-'+i,()=>{group=i;chart();});
   b.className='f38-bar';b.append(el('span',name));b.setAttribute('aria-pressed',String(group===i));
   for(const [start,total] of [[2001,25],[2019,7]]){
    const count=physicsHits38(pos,i,start).length;
    const cell=el('span',count+'/'+total);
    const bar=el('progress');bar.max=total;bar.value=count;bar.setAttribute('aria-hidden','true');cell.append(bar);b.append(cell);
   }
   graph.append(b);
  });
  refresh();
 }
 const labels=['Measurement','Thermal','Light & sound','Electricity'];
 labels.forEach((s,i)=>picks.append(button('Q'+(i+1)+' · '+s,'q'+(i+1),()=>{pos=i+1;group=-1;chart();})));
 const pairs=el('div',undefined,'f38-tabs');
 for(const [q,a,b] of [[4,2022,2024],[3,2011,2022],[2,2014,2024],[1,2020,2021]]){
  pairs.append(button('Q'+q+' · '+a+' / '+b,'pair-'+q,()=>{
   pos=q;group=-1;recent.checked=unseen.checked=false;year=a;chart();
   const changeTo=y=>{if(pos!==q||group!==-1)return;year=y;refresh();};
   const dock=el('div',undefined,'f38-tabs');
   dock.append(el('span','Compare Q'+q),button('First · '+a,'first',()=>changeTo(a)),button('Transfer · '+b,'second',()=>changeTo(b)));
   pairBar.replaceChildren(dock);
  }));
 }
 const pairBar=el('div',undefined,'f38-pair');
 const resetPair=()=>pairBar.replaceChildren();
 picks.addEventListener('click',resetPair);graph.addEventListener('click',resetPair);
 for(const field of [recent,unseen])field.addEventListener('change',()=>{resetPair();refresh();});
 const guide=el('details',undefined,'f38-method');
 guide.append(el('summary','How to use the guide and check a mark'),el('p','Attempt the printed question first. After time, check the exact edition and subpart against your scheme. Record the first lost step, correct it and rewrite from memory. Then compare another year and retest in 24–72 hours.'),
  el('p','For a graph, name both axes and units. Check the gradient, sign, intercept and fixed quantities. For an experiment, state what changes, what you measure and how you repeat it.'),
  el('p','Independent revision guide, pages 2–6. Each position has one main task per exam year. Mixed questions may test several skills. The guide cites 9 English, 4 Sinhala and 12 Tamil sources. Some older collections include solutions. Verify the English wording, current syllabus and amendments before marking. The 2025 guide labels are provisional. Look for later amendments to 2024 and 2025 schemes. The sample and retest below use their own self-marking keys.'));
 left.append(el('h4','Filter by main task'),graph,el('h4','Compare two methods'),pairs);
 right.append(el('h4','Pick a sitting'),chips,summary,years,pairBar,chosen);
 sub.append(left,right);results.append(sub);
 const legacy=el('details',undefined,'x42-legacy');
 legacy.append(el('summary','Quick picker by position'),picks,results,guide);
 const outlet=el('div'),notice=el('p','Save before closing the page. Share-safe clears private work. Hidden keys support self-study only.','quiet');
 const lock=el('p','Finish or reset the active practice to reopen the index and source links.','quiet');lock.hidden=true;
 drills.append(notice,lock);card.append(tag,drills,outlet,legacy);
 let explorer=null;
 const drill=attachDrill38(drills,live,()=>{if(explorer){explorer.refresh();lock.hidden=!drill.busy();}});
 const busy=()=>drill.busy();
 const update=()=>{
  if(!explorer&&live()&&(card.open||/^#LK-PHY-\d{4}-IIA-Q[1-4]$/.test(location.hash)))explorer=mountExplorer42(outlet,card,legacy,live,busy);
  explorer?.refresh();drill.refresh();if(!busy())refresh();
 };
 window.addEventListener('hashchange',update);
 physicsBusy42=(includeSaved=false)=>busy()||(includeSaved&&drill.hasSession());
 clearPhysics38=()=>{physicsBusy42=null;window.removeEventListener?.('hashchange',update);explorer?.clear();drill.clear();};
 updatePhysics38=update;
 card.addEventListener('toggle',()=>{if(live()&&card.open){chart();update();}});
 chart();update();
}
// End Stage 38 Physics view

// Stage 39 Physics review helpers
// Only parse the printable review format that this drill produces. Ignore note contents.
function total39(values){
 const n=values.filter(Number.isInteger).length;
 return n===4?'Total · '+values.reduce((a,b)=>a+b,0)+' / 20':'Total pending · '+n+' of 4 scores entered';
}
function window39(ms){
 return 'Transfer window in Sri Lanka · '+cal35Local(ms+86400000)+' to '+cal35Local(ms+259200000);
}
function readMini39(source,now){
 const requireField=ok=>{if(!ok)throw new Error('Invalid mini-paper review');};
 requireField(Number.isFinite(now)&&typeof source==='string'&&source.length<=16384&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(source));
 const lines=source.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').split('\n');
 requireField(lines.length>=15&&lines.length<=1220&&!lines.some(l=>l.includes('\r')));
 requireField(lines.shift()==='Physics practical mini-paper');
 requireField(['Independent on-paper practice · self-assessed','Independent on-screen practice · self-assessed'].includes(lines.shift()));
 const time=label=>{
  const line=lines.shift()||'';
  requireField(line.startsWith(label));
  const parsed=cal35Parse(line.slice(label.length));
  requireField(parsed>0&&parsed<=now);
  return parsed;
 };
 let start=time('Started: '),end=time('Finished: '),repair=null;
 requireField(start<=end&&lines.shift()==='Timezone: Asia/Colombo');
 const exact=lines[0]?.startsWith('Mini-paper record ');
 if(exact){
  requireField(lines.shift()==='Mini-paper record v1');
  const precise=prefix=>{
   const v=lines.shift()||'';
   requireField(v.startsWith(prefix));
   const iso=v.slice(prefix.length),ms=Date.parse(iso);
   requireField(ms>0&&ms<=now&&new Date(ms).toISOString()===iso);
   return ms;
  };
  const a=precise('Start UTC: '),b=precise('Finish UTC: ');
  requireField(b>=a&&cal35Local(a)===cal35Local(start)&&cal35Local(b)===cal35Local(end));
  start=a;end=b;
  if(lines[0]==='Repair UTC: unconfirmed')lines.shift();
  else{repair=precise('Repair UTC: ');requireField(repair>=end);}
 }
 const scores=[],guesses=[];
 for(let i=1;i<=4;i++){
  const m=/^Q([1-4]): (Unmarked|[0-5] \/ 5)( · guessed)?$/.exec(lines.shift()||'');
  requireField(m&&Number(m[1])===i);
  scores.push(m[2]==='Unmarked'?null:Number(m[2][0]));
  guesses.push(Boolean(m[3]));
 }
 requireField(lines.shift()===total39(scores)&&lines.shift()==='First lost step'&&lines.shift()==='');
 const anchor=repair??end;
 if(lines.at(-1)==='')lines.pop();
 const footer=window39(anchor)+(repair===null?' from completion. Use a later repair time if appropriate.':' from confirmed repair.');
 requireField(lines.pop()===footer&&lines.pop()===''&&lines.length>0&&lines.every(s=>s.startsWith('    ')));
 requireField(lines.map(s=>s.slice(4)).join('\n').length<=1200);
 return {start,end,repair,anchor,exact,scores,guesses};
}
function timing39(stamp,ref,approximate){
 if(ref===null||!Number.isFinite(ref)||!Number.isFinite(stamp)||stamp<ref)return 'Retest timing unverified.';
 const elapsed=stamp-ref,uncertainty=approximate?59999:0;
 if(elapsed<86400000)return 'Started before the 24-hour window.';
 if(elapsed>259200000+uncertainty)return 'Started after the 72-hour window.';
 if(elapsed<86400000+uncertainty||elapsed>259200000)return 'Retest timing unverified. The recorded minute overlaps the window boundary.';
 return 'Started within 24–72 hours.';
}
function compare39(prior,marks,guesses,conditions){
 const skills=['Measurement','Thermal physics','Waves','Circuits'];
 const tasks=['Write both axis labels, then derive the slope and its unit.',
  'Identify the heat gained and lost. Separate warming from a change of state.',
  'Write the resonance condition before reading a slope or intercept.',
  'Label the two circuit branches and justify the ratio before substituting.'];
 return skills.map((skill,i)=>{
  const mark=marks[i],first=prior.scores[i];
  const description=(n,outOf,guess)=>(n===null?'Unmarked':n+' / '+outOf)+(guess?' · guessed':'');
  const pair='Q'+(i+1)+' · '+skill+' — Mini '+description(first,5,prior.guesses[i])+' → Transfer '+description(mark,1,guesses[i]);
  let action;
  if(mark===null)action='Mark the transfer response first.';
  else if(!mark||guesses[i])action=(!mark?'Repair. ':'Check the reasoning without guessing. ')+tasks[i];
  else if(first===null)action='Correct transfer. First mark unknown.';
  else if(!conditions.unaided)action='Correct. Fresh, unaided work unconfirmed.';
  else if(!conditions.onTime)action='Correct. Timer exceeded or timing uncertain.';
  else if(!conditions.inWindow)action='Correct practice. Delay outside the window or unverified.';
  else if(first===5&&!prior.guesses[i])action='Both correct on this pair.';
  else if(!conditions.repaired)action='Correct transfer. Repair time unconfirmed.';
  else action='Passed this delayed transfer. Check the original lost step separately.';
  return {pair,action};
 });
}
// End Stage 39 Physics review helpers
// Local, on-paper revision guide practice. Nothing is persisted by this component.
function attachDrill38(container, live, notify) {
 const drills = {
  first: {title:'Physics practical mini-paper', minutes:20, max:5, items:[
   ['Floating tube', 'A weighted tube floats upright without touching the vessel. Its cylindrical section has external area 2.50 cm². (a) Explain why the external area matters [1]. (b) A further 6.00 g makes it sink 3.00 cm. Calculate the liquid density in kg m⁻³ [2]. (c) Plot added mass (g) vertically against extra depth (cm). Find the slope and unit, and state what happens if the area doubles [2].',
    '1 mark for explaining that the external section displaces liquid. 2 marks for 7.50 cm³ displaced and 800 kg m⁻³. 2 marks for the slope 2.50 × 0.800 = 2.00 g cm⁻¹ and for stating that the slope doubles.'],
   ['Ice calorimetry', 'A cup and stirrer have combined heat capacity 40 J K⁻¹. They contain 0.085 kg of water at 35 °C. Add 0.020 kg of blotted ice at 0 °C. All the ice melts and the mixture reaches 15 °C. Ignore heat transfer to the surroundings. Take c = 4,200 J kg⁻¹ K⁻¹. (a) Find the energy released by the water, cup and stirrer [1]. (b) Calculate the specific latent heat of fusion, allowing for warming the meltwater [3]. (c) If some added mass was liquid water at 0 °C, would the calculated value be high or low? Explain why. [1]',
    '1 mark for (0.085 × 4200 + 40) × 20 = 7,940 J. For (b), 1 each for 1,260 J to warm the meltwater, 6,680 J for melting, and 3.34 × 10⁵ J kg⁻¹. 1 mark for explaining why the result is too low. Liquid included in the measured mass requires no latent heat.'],
   ['Two resonance lengths', 'A 500 Hz fork sounds above a tube closed by water. The first two successive maxima occur at air lengths 0.160 m and 0.500 m, with a constant end correction. (a) Give both length equations [2]. (b) Determine wavelength and sound speed [2]. (c) Find the end correction in millimetres [1].',
    '1 mark each for 0.160 + e = λ/4 and 0.500 + e = 3λ/4. Subtract to get λ = 0.680 m [1], then v = 340 m s⁻¹ [1]. The end correction is +10 mm [1].'],
   ['Loaded cell', 'With no load, a dry cell balances at 80.0 cm on a potentiometer. With a 6.0 Ω resistor across the cell the balance is 60.0 cm. The potential gradient stays at 2.0 V m⁻¹. (a) Calculate the e.m.f. and loaded terminal voltage [2]. (b) Find the internal resistance [2]. (c) Test the claim that zero detector current means zero load current [1].',
    '1 mark each for 1.6 V and 1.2 V. Use r = R(E/V − 1) [1] to obtain 2.0 Ω [1]. Load current is 0.20 A. The zero current is in the detector branch [1].']
  ]},
  later: {title:'Closed-book transfer', minutes:8, max:1, items:[
   ['Reversed density axes','A floating tube has external area 4.0 cm². With extra depth plotted vertically against added mass, the slope is 0.25 cm g⁻¹. Find the liquid density in g cm⁻³ and justify your result [1].','1.0 g cm⁻³. The slope is 1/(ρA), because depth is on the vertical axis.'],
   ['Heat capacity','A 0.20 kg metal sample cools from 90 °C to 40 °C and gives 4,500 J to the water and cup. Determine the specific heat capacity, showing your reasoning [1].','450 J kg⁻¹ K⁻¹, using c = Q/(mΔT) and a 50 K change.'],
   ['First-resonance graph','The graph of first resonant air length in metres against 1/f in seconds has gradient 85 m s⁻¹ and intercept −0.012 m. Find the sound speed and end correction and justify both [1].','From L = (v/4)(1/f) − e, v = 340 m s⁻¹ and e = +12 mm.'],
   ['Metre bridge','A 12 Ω resistor occupies the left gap and X the right. Balance is 40 cm from the left along a uniform metre wire. Determine X and justify the ratio [1].','At balance 12/X = 40/60, giving X = 18 Ω.']
  ]}
 };
 const holder = el('div',undefined,'drill38-launcher');
 container.append(holder);
 let dialog=null, timer=null, disposed=false, origin=null, lastFinish=null, lastRepair=null;
 const allowed=()=>!disposed&&live()&&container.isConnected&&holder.parentNode===container;
 function clearDialog(restore=false) {
  if(timer!==null)clearInterval(timer);
  timer=null;
  const old=dialog; dialog=null;
  if(old){ if(old.open)old.close(); old.remove(); }
  if(!disposed)notify();if(restore&&allowed()&&origin?.isConnected)origin.focus();
 }
 function button(text,key,onClick,parent) {
  const b=el('button',text); b.type='button'; b.dataset.drill38=key; parent.append(b);
  b.addEventListener('click',()=>{
   if(!allowed()||privateBlocked()||!b.isConnected||!parent.contains(b)||!holder.contains(b))return;
   if(parent!==holder&&(!dialog?.open||!dialog.contains(b)))return;
   onClick(b);
  });
  return b;
 }
 function open(key,from) {
  if(dialog||typed.busy())return;
  origin=from;
  const d=drills[key], screen=el('dialog',undefined,'drill38');
  dialog=screen; holder.append(screen); notify(); screen.setAttribute('aria-label',d.title);
  const title=el('h3',d.title);screen.append(title);
  const nav=el('div',undefined,'drill38-actions');screen.append(nav);
  let dirty=false;
  const closeNow=()=>{if(!dirty||window.confirm('Close and discard unsaved drill entries? Download a private review first if you need a copy.'))clearDialog(true);};
  button('Close','close',closeNow,nav);
  button('Share-safe','share',()=>{
   clearDialog();lastFinish=lastRepair=null;
   const share=$('share');share.checked=true;share.dispatchEvent(new Event('change'));
  },nav);
  const body=el('div');screen.append(body);
  const status=el('p');status.setAttribute('role','status');screen.append(status);
  const alive=()=>allowed()&&dialog===screen&&screen.open&&!privateBlocked();
  screen.addEventListener('cancel',e=>{e.preventDefault();if(dialog===screen)closeNow();});
  screen.addEventListener('close',()=>{if(dialog===screen)clearDialog(true);});
  screen.showModal();
  let stamp=null,ended=null,reference=null,prepare=()=>true;
  body.append(el('p',d.minutes+' minutes · '+(4*d.max)+' marks. Work on paper. This practice has its own self-assessment. It does not change your exam marks. Closing clears this drill.'));
  let date,prior=null,pending=false,chosenRepair=false,approximate=false;
  if(key==='later'){
   const panel=el('section',undefined,'review39');
   panel.append(el('h4','Return to a saved mini-paper'),
    el('p','Optional. Choose your private .md review. Only the times, marks and guesses are used. The first marks stay hidden until you finish.'));
   const fileLabel=el('label','Mini-paper review'),file=el('input');
   file.type='file';file.accept='.md,text/markdown';file.dataset.review39='file';fileLabel.append(file);
   const summary=el('p');summary.dataset.review39='summary';summary.setAttribute('role','status');
   const label=el('label','Previous completion or repair (Sri Lanka time, optional)');
   date=el('input');date.type='datetime-local';date.autocomplete='off';date.dataset.drill38='anchor';
   let inMemory=lastRepair??lastFinish;
   if(inMemory!==null)date.value=cal35Local(inMemory);
   const repairLabel=el('label'),repairCheck=el('input');repairCheck.type='checkbox';repairCheck.autocomplete='off';
   repairCheck.dataset.review39='repair';
   repairLabel.append(repairCheck,el('span','I completed the repair and closed-book rewrite at the selected time.'));
   const hint=el('p');hint.className='review39-window';
   const update=()=>{
    const ms=cal35Parse(date.value);
    const original=prior&&date.value===cal35Local(prior.anchor);
    const fixedRepair=original?prior.repair!==null:inMemory!==null&&lastRepair!==null&&date.value===cal35Local(lastRepair);
    repairCheck.disabled=Boolean(pending||!date.value||fixedRepair);
    if(fixedRepair)repairCheck.checked=true;
    const basis=repairCheck.checked?'Repair':'Completion';
    const exact=prior?original&&prior.exact:inMemory!==null&&date.value===cal35Local(inMemory);
    hint.textContent=!Number.isFinite(ms)?'No time entered. You can still practise.':
     ms>Date.now()?'Use a valid past Sri Lanka time.':
     prior&&ms<Math.floor(prior.anchor/60000)*60000?'Use the loaded time or a later repair.':
     basis+' · '+window39(ms)+(exact?' (displayed to the minute).':' (approximate to the minute).');
   };
   let request=0;
   label.append(date);panel.append(fileLabel,summary);
   const remove=button('Remove loaded review','remove39',()=>{
    ++request;inMemory=null;prior=null;file.value='';date.value='';repairCheck.checked=false;
    pending=false;date.disabled=false;remove.hidden=true;summary.textContent='Review removed.';status.textContent='';update();
   },panel);
   remove.hidden=true;
   panel.append(label,repairLabel,hint);body.append(panel);
   date.addEventListener('input',()=>{repairCheck.checked=false;status.textContent='';update();});
   repairCheck.addEventListener('change',()=>{status.textContent='';update();});update();
   file.addEventListener('change',async()=>{
    if(!alive()||stamp!==null||!body.contains(file))return;
    const selected=file.files?.[0];if(!selected)return;
    const ticket=++request;
    const active=()=>ticket===request&&alive()&&stamp===null&&body.contains(file);
    inMemory=null;file.value='';pending=true;date.disabled=true;remove.hidden=false;
    prior=null;date.value='';repairCheck.checked=false;update();summary.textContent='Checking review…';status.textContent='';
    try{
     if(selected.size>16384||!selected.size||!/[.]md$/i.test(selected.name))throw Error('format');
     const bytes=await selected.arrayBuffer();
     if(!active())return;
     const parsed=readMini39(new TextDecoder('utf-8',{fatal:true}).decode(bytes),Date.now());
     prior=parsed;date.value=cal35Local(parsed.anchor);
     summary.textContent='Mini-paper loaded · '+(parsed.repair===null?'completion':'confirmed repair')+' · '+cal35Local(parsed.anchor).replace('T',' ')+(parsed.exact?'':' · older review, minute precision');
    }catch{
     if(active()){summary.textContent='Could not read this mini-paper. Choose an original, complete .md mini-paper review. No comparison is linked.';remove.hidden=true;}
    }finally{
     if(active()){pending=false;date.disabled=false;status.textContent='';update();}
    }
   });
   function validateReference(ms){
    if(pending){status.textContent='Wait for the review to load or remove it.';return false;}
    if(!date.value&&!date.validity.badInput&&!prior)return true;
    const parsed=cal35Parse(date.value);
    if(!Number.isFinite(parsed)||parsed>ms){status.textContent='Use a valid past Sri Lanka time, or leave it blank.';date.focus();return false;}
    const original=prior&&date.value===cal35Local(prior.anchor);
    if(prior&&!original&&(parsed<prior.anchor||!repairCheck.checked)){
     status.textContent='Use the loaded time or confirm a later repair. Remove the review to practise separately.';return false;
    }
    const sameSession=!prior&&inMemory!==null&&date.value===cal35Local(inMemory);
    reference=original?prior.anchor:sameSession?inMemory:parsed;
    if(reference>ms){status.textContent='The start time precedes the reference. Check your clock.';return false;}
    approximate=original?!prior.exact:!sameSession;
    chosenRepair=repairCheck.checked;
    return true;
   }
   prepare=validateReference;
  }
  const timeStatus=()=>timing39(stamp,reference,approximate);
  button('Start '+d.minutes+'-minute timer','start',()=>{
   if(!alive()||stamp!==null)return;
   const ms=Date.now();
   if(!prepare(ms))return;
   stamp=ms; status.textContent='';
   body.replaceChildren();
   const clock=el('p',undefined,'drill38-clock');clock.setAttribute('role','timer');body.append(clock);
   const tick=()=>{
    if(!alive()){if(dialog===screen)clearDialog();return;}
    const sec=Math.max(0,Math.ceil((stamp+d.minutes*60000-Date.now())/1000));
    clock.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+' remaining';
    if(sec===0){clearInterval(timer);timer=null;status.textContent='Time is up. Stop writing and finish to mark your work.';}
   };
   tick();timer=setInterval(tick,1000);
   if(key==='later')body.append(el('p',timeStatus()));
   d.items.forEach(([label,prompt],i)=>{const card=el('section');card.append(el('h4','Q'+(i+1)+' · '+label),el('p',prompt));body.append(card);});
   const endButton=button('Finish and show marking guidance','finish',()=>{
    if(ended!==null)return;
    ended=Date.now(); if(key==='first'){lastFinish=ended;lastRepair=null;}
    clearInterval(timer);timer=null;endButton.remove();status.textContent='';
    clock.textContent=(ended-stamp>d.minutes*60000?'Finished after timer · ':'Finished · ')+cal35Local(ended).replace('T',' ')+' Sri Lanka time';
    const heading=el('h4','Self-mark your work');heading.tabIndex=-1;body.append(heading);heading.focus();
    body.append(el('p','Enter 0 for a blank answer. Leave an unmarked score empty.'));
    const total=el('p');total.setAttribute('role','status');
    const inputs=[];
    body.addEventListener('input',()=>{dirty=true;status.textContent='';refresh();});
    function values(){return inputs.map(({mark})=>mark.value!==''&&mark.validity.valid?mark.valueAsNumber:null);}
    function refresh(){const v=values();total.textContent=v.length===4&&v.every(Number.isInteger)?'Total · '+v.reduce((sum,n)=>sum+n,0)+' / '+(4*d.max):'Total pending · '+v.filter(Number.isInteger).length+' of 4 scores entered';updateReview();}
    d.items.forEach(([label,,keyText],i)=>{
     const card=el('section'), name='Q'+(i+1);
     card.append(el('h4',name+' · '+label),el('p',keyText));
     const scoreLabel=el('label',name+' score / '+d.max),mark=el('input');
     mark.type='number';mark.min='0';mark.max=String(d.max);mark.step='1';mark.dataset.drill38='mark';mark.autocomplete='off';
     scoreLabel.append(mark);
     const guessLabel=el('label'),guess=el('input');guess.type='checkbox';guess.autocomplete='off';guess.dataset.drill38='guess';guessLabel.append(guess,el('span',name+' involved a guess'));
     card.append(scoreLabel,guessLabel);body.append(card);inputs.push({mark,guess});
    });
    const lostLabel=el('label','First lost step (optional)'),lost=el('textarea');lost.maxLength=1200;lost.autocomplete='off';lost.spellcheck=false;lost.dataset.drill38='lost';lostLabel.append(lost);body.append(lostLabel,total);
    let repair=null,independent=null,compare=null,comparison=[],windowText=null;
    const onTime=ended>=stamp&&ended-stamp<=d.minutes*60000;
    if(key==='first'){
     windowText=el('p',undefined,'review39-window');body.append(windowText);
     body.append(el('p','Correct the first lost step. Cover the key, rewrite the method from memory and check it. Confirm only after you have done the rewrite.'));
     const record=button('I finished the repair and rewrite now','record39',()=>{
      if(!alive())return;
      const now=Date.now();
      if(now<ended){status.textContent='Check the clock before recording a repair.';return;}
      lastRepair=repair=now;dirty=true;record.hidden=true;undo.hidden=false;status.textContent='Repair time set. Download a new private review to keep this time.';refresh();
     },body);
     const undo=button('Remove repair time','undo39',()=>{
      lastRepair=repair=null;dirty=true;record.hidden=false;undo.hidden=true;status.textContent='Repair time removed from this view.';refresh();
     },body);
     undo.hidden=true;
    }else{
     independent=el('input');independent.type='checkbox';independent.autocomplete='off';independent.dataset.review39='unaided';
     const label=el('label');label.append(independent,el('span','These questions were new to me and I worked closed-book without help.'));body.append(label);
     if(prior){
      compare=el('section',undefined,'review39-results');compare.dataset.review39='compare';body.append(compare);
     }
    }
    function updateReview(){
     if(windowText)windowText.textContent=window39(repair??ended).replace(/(\d)T/g,'$1 ')+
       (repair===null?' · from completion. Confirm a later repair if needed.':' · from confirmed repair.');
     if(!compare)return;
     const conditions={unaided:independent.checked,onTime,inWindow:timeStatus()==='Started within 24–72 hours.',repaired:chosenRepair};
     comparison=compare39(prior,values(),inputs.map(row=>row.guess.checked),conditions);
     compare.replaceChildren(el('h4','How did the method transfer?'),el('p','Different questions and mark scales. Check the reasoning for each pair.'));
     for(const row of comparison){
      const entry=el('div');entry.append(el('strong',row.pair),el('p',row.action));compare.append(entry);
     }
    }
    refresh();
    button('Download private review','save',()=>{
     if(!alive())return;
     if(inputs.some(({mark})=>!mark.validity.valid)){status.textContent='Correct the score outside the allowed range before downloading.';return;}
     if(ended<stamp||Date.now()<(repair??ended)){status.textContent='Check the clock. Keep your work open until the recorded times are valid.';return;}
     const v=values();
     refresh();
     const rows=[d.title,'Independent on-paper practice · self-assessed','Started: '+cal35Local(stamp),'Finished: '+cal35Local(ended),'Timezone: Asia/Colombo'];
     const iso=ms=>new Date(ms).toISOString();
     if(key==='first'){
      rows.push('Mini-paper record v1','Start UTC: '+iso(stamp),'Finish UTC: '+iso(ended),'Repair UTC: '+(repair===null?'unconfirmed':iso(repair)));
     }else{
      rows.push(timeStatus(),onTime?'Within eight minutes':'Over time',
       independent.checked?'Self-reported fresh and unaided':'Fresh and unaided work unconfirmed');
      if(reference!==null)rows.push((chosenRepair?'Reported repair: ':'Previous completion: ')+cal35Local(reference)+(approximate?' (minute precision)':''));
     }
     v.forEach((n,i)=>rows.push('Q'+(i+1)+': '+(n===null?'Unmarked':n+' / '+d.max)+(inputs[i].guess.checked?' · guessed':'')));
     rows.push(total.textContent,'First lost step','',...(lost.value.trim()||'Unrecorded').replace(/[\u0000-\u0008\u000b-\u001f]/g,' ').split('\n').map(line=>'    '+line),'');
     if(key==='first')rows.push(window39(repair??ended)+(repair===null?' from completion. Use a later repair time if appropriate.':' from confirmed repair.'));
     if(prior){
      rows.push('Mini-paper finished: '+cal35Local(prior.end),total39(prior.scores).replace('Total','Mini-paper total'));
      for(const row of comparison)rows.push(row.pair,row.action);
     }
     download('private-paper-physics-review.md',rows.join('\n')+'\n','text/markdown');
     status.textContent='Download requested. Check the saved file before closing.';
    },body);
   },body);
  },body);
 }
 button('20-minute physics mini-paper','first',b=>open('first',b),holder);
 button('8-minute transfer retest','later',b=>open('later',b),holder);
 const typed=mountPractice42(holder,allowed,drills,()=>!!dialog,notify);
 return {busy:()=>!!dialog||typed.busy(),hasSession:typed.hasSession,refresh:typed.refresh,clear:()=>{disposed=true;lastFinish=lastRepair=null;typed.clear();clearDialog();container.replaceChildren();}};
}

// Stage 38 local desk model
function catalog38(entries,subject){
 const first={biology:2019,chemistry:1980,physics:1980}[subject];
 if(!Number.isInteger(first))return [];
 const years=Array.from({length:2026-first},(_,i)=>({year:2025-i,parts:[null,null]}));
 const seen=new Set();
 for(const row of entries){
  if(row?.subject!==subject||!Number.isInteger(row.year)||row.year<first||row.year>2025||row.paper!==true||typeof row.second!=='boolean')continue;
  const key='scan34-'+subject+'-'+row.year+(row.second?'-II':'-I');
  if(key!==row.id)continue;
  const slot=years[2025-row.year].parts;
  if(seen.has(key))throw Error('Duplicate local paper part');
  seen.add(key);
  const part=row.second?'II':'I';
  const paired=row.scheme===true&&(!row.schemeOnly||row.schemeOnly===part);
  const uncertain=row.paperProvisional===true||row.paperProvisional===undefined&&row.provisional===true;
  const schemeUncertain=paired&&(row.schemeProvisional===true||row.schemeProvisional===undefined&&row.provisional===true);
  slot[Number(row.second)]={entry:row,part,paired,uncertain,schemeUncertain,provisional:uncertain||schemeUncertain};
 }
 return years.map(row=>({...row,hasPaper:row.parts.some(Boolean),hasKey:row.parts.some(p=>p?.paired),
   paired:row.parts.filter(p=>p?.paired).length,completePair:row.parts.every(p=>p?.paired),
   provisional:row.parts.some(p=>p?.provisional)}));
}
function nearby38(years,year,part){
 return years.filter(row=>row.year!==year&&row.parts[part]?.paired&&!row.parts[part].provisional)
  .sort((a,b)=>Math.abs(a.year-year)-Math.abs(b.year-year)||b.year-a.year)[0]?.parts[part]||null;
}
function refs38(value){
 const ids=new Set();
 if(typeof value!=='string'||value.length>120)throw Error('Invalid question list');
 for(const field of value.split(',')){
  const m=field.trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
  if(!m)throw Error('Invalid question number');
  const lo=Number(m[1]),hi=Number(m[2]||m[1]);
  if(lo<1||hi<lo||hi>200)throw Error('Invalid range');
  for(let n=lo;n<=hi;n++)ids.add(n);
 }
 if(!ids.size||ids.size>60)throw Error('Too many questions');
 return [...ids].sort((a,b)=>a-b);
}
function work38(p,sessions,queue,known,now){
 const tried=new Set(),mapped=new Set(),latest=new Map(),visits=new Set();
 const eligible=session=>session.subject===p.subject&&session.year===p.year&&Number.isFinite(Date.parse(session.at))&&Date.parse(session.at)<=now;
 const rows=sessions.filter(eligible).slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 for(const s of rows){
  if(visits.has(s.id))continue;
  visits.add(s.id);
  const same=s.paper===p.id;
  if(!same&&(p.second||!known.has(s.paper)))continue;
  for(const item of s.items){
   if(same){tried.add(item.number);latest.set(item.number,item);}
   else mapped.add(item.number);
  }
 }
 const fresh=(n)=>!tried.has(n)&&!mapped.has(n);
 const rowsForPaper=queue.rows.filter(r=>r.session.paper===p.id&&eligible(r.session));
 const unresolved=new Set(rowsForPaper.flatMap(r=>r.unmarked||[]));
 const held=rowsForPaper.flatMap(r=>r.numbers.filter(n=>unresolved.has(n)&&r.label!=='Check marking'));
 const pending=label=>[...new Set(rowsForPaper.filter(r=>r.label===label).flatMap(r=>r.numbers).filter(n=>!unresolved.has(n)))].sort((a,b)=>a-b);
 const due=rowsForPaper.filter(r=>(r.label==='Due now'||r.label==='Overdue')&&Number.isFinite(r.start)&&now>=r.start)
  .map(r=>({...r,numbers:r.numbers.filter(n=>!unresolved.has(n))})).filter(r=>r.numbers.length)
  .sort((a,b)=>a.end-b.end||a.time-b.time);
 const open=pending('Repair first'),recheck=pending('Recheck low confidence');
 const corrected=open.filter(n=>latest.get(n)?.state==='answered'&&latest.get(n)?.mark==='correct');
 const repair=open.filter(n=>!corrected.includes(n));
 const unmarked=[...latest.values()].filter(i=>i.state!=='blank'&&i.mark==='unmarked');
 return {fresh,tried,mapped,due,repair,recheck,unmarked,held,corrected};
}
function plan38(p,sessions,known,queue,now,kind,input,cap){
 if(!p?.paper||p.year>=2026||![3,5,10].includes(cap)||!['fresh','due','repair','recheck'].includes(kind))return null;
 const work=work38(p,sessions,queue,known,now);
 if(kind==='due'){
  const row=work.due[0];
  if(!row)return null;
  return {numbers:[...new Set(row.numbers)].sort((a,b)=>a-b).slice(0,cap),at:row.time,label:row.label,expires:row.end};
 }
 if(kind==='repair'||kind==='recheck'){
  const numbers=work[kind].slice(0,cap);
  return numbers.length?{numbers,at:null,label:kind==='repair'?'Repair practice':'Confidence recheck'}:null;
 }
 const numbers=refs38(input).filter(work.fresh).slice(0,cap);
 return numbers.length?{numbers,at:null,label:'New in loaded history'}:null;
}
// End Stage 38 local desk model

// Stage 38 local desk UI
let refreshDesk38=null;
function mountDesk38(box,entries,controls){
 const {list,numbers,minutes,search,paired,confirmed,refill}=controls;
 const wrap=el('section',undefined,'desk38');wrap.id='desk38';wrap.setAttribute('aria-label','Paper coverage and focused sets');
 const live=()=>ready34()&&entries===shelf34&&wrap.isConnected&&wrap.parentNode===box&&box===document.getElementById('shelf34');
 const btn=(s,key,fn)=>{
  const b=el('button',s);b.type='button';b.dataset.action38=key;
  b.addEventListener('click',()=>{if(live()&&b.isConnected&&wrap.contains(b))fn(b);});return b;
 };
 const group=(s)=>{const g=el('div',undefined,'d38-pills');g.setAttribute('role','group');g.setAttribute('aria-label',s);return g;};
 const words=ns=>ns.map(n=>'Q'+n).join(', ');
 const title=el('div',undefined,'d38-title');
 const heading=el('div');heading.append(el('span','FOCUSED PRACTICE','d38-kicker'),el('h3','Choose your next set'));
 const refresh=btn('Refresh','refresh',()=>{reload();});
 title.append(heading,refresh);
 const detail=el('div',undefined,'d38-summary');
 const modes=group('Practice selection'),sizes=group('Maximum questions');
 const runner=el('div',undefined,'d38-runner');
 const planBox=el('div',undefined,'d38-plan');planBox.setAttribute('role','status');
 const start=btn('Start timed set','launch',()=>{
  if(timedRun||!snapshot)return;
  const prior=snapshot;
  updateQueue();calculate();
  if(!snapshot||prior.token!==snapshot.token||prior.owner!==sessions34){
   planBox.prepend(el('p','This selection changed. Review it before starting.'));return;
  }
  if(kind==='fresh'&&!checked.checked)return;
  const {p,plan,mins}=snapshot;
  snapshot=null;start.disabled=true;checked.checked=false;
  beginLocal34(p,plan.numbers,mins,plan.at);
 });
 const checked=el('input');checked.type='checkbox';checked.autocomplete='off';
 const confirm=el('label',undefined,'d38-confirm');
 confirm.append(checked,el('span','I checked these printed numbers and have not tried them elsewhere.'));
 const setup=el('div',undefined,'d38-setup');
 const modebox=el('div'),sizebox=el('div');
 modebox.append(el('strong','Choose work'),modes);sizebox.append(el('strong','Up to'),sizes);
 setup.append(modebox,sizebox);
 runner.append(title,detail,setup,planBox,confirm,start);
 const atlas=el('details',undefined,'d38-atlas');
 const subjectBar=group('Years by subject'),filterBar=group('Coverage filter');
 const summary=el('div',undefined,'d38-totals'),grid=el('div',undefined,'d38-grid');
 grid.setAttribute('role','group');grid.setAttribute('aria-label','Sittings by year');
 const inspector=el('div',undefined,'d38-year');inspector.setAttribute('aria-live','polite');
 const msg=el('p',undefined,'d38-feedback');msg.setAttribute('role','status');
 atlas.append(el('summary','Paper years and marking coverage'),el('p','English copies on this laptop. Each year has separate slots for Paper I and II. A listed copy may be an excerpt.','quiet'),subjectBar,summary,filterBar,
  el('p','I and II show the paper parts. + means marking material, – means no paper, and * means an archive date.','quiet'),grid,inspector,msg);
 wrap.append(runner,atlas);box.append(wrap);
 let kind='fresh',cap=5,snapshot=null,sub=localPaper34(list.value)?.subject||'biology',chosen=localPaper34(list.value)?.year||2025,filter='all';
 const paperName=p=>M.SUBJECTS[p.subject].name+' '+p.year+' · Paper '+(p.second?'II':'I');
 const pages=n=>Number.isInteger(n)&&n>0?' · '+n+' pages':'';
 const known=new Set((bundled.papers||[]).filter(p=>p.medium==='English'&&!p.second&&p.examYear<2026).map(p=>p.id));
 let owner=null,queue=null;
 const updateQueue=()=>{owner=sessions34;queue=retestQueue34(owner,Date.now());};
 function current(p){
  if(owner!==sessions34||!queue)updateQueue();
  return work38(p,sessions34,queue,known,Date.now());
 }
 function pressed(bar,value){for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.action38===String(value)));}
 function calculate(){
  if(!live())return;
  const p=localPaper34(list.value),mins=Number(minutes.value);
  start.textContent='Start timed set';
  const last=snapshot;snapshot=null;start.disabled=true;planBox.replaceChildren();
  confirm.hidden=kind!=='fresh';
  pressed(modes,kind);pressed(sizes,cap);
  if(!p||!p.paper||p.examYear>=2026){checked.checked=false;detail.textContent='Find an available sitting above or open the year index below.';return;}
  const w=current(p);
  detail.replaceChildren(el('strong',paperName(p)),el('span',w.tried.size+' seen · '+w.unmarked.length+' to mark · '+w.repair.length+' to repair · '+w.recheck.length+' to recheck · '+w.due.reduce((s,r)=>s+r.numbers.length,0)+' due'));
  if(w.corrected.length)detail.append(el('span','Latest try correct, repair still unconfirmed for '+words(w.corrected.slice(0,10))+(w.corrected.length>10?' and '+(w.corrected.length-10)+' more':'')+'. Review the earlier miss in your history.','d38-warn'));
  if(w.held.length)detail.append(el('span','Mark the latest try before resuming '+words(w.held.slice(0,10))+(w.held.length>10?' and '+(w.held.length-10)+' more.':'.'),'d38-warn'));
  if(p.provisional)detail.append(el('span','Archive-dated copy. Verify the printed year.','d38-warn'));
  const advise=t=>{checked.checked=false;planBox.append(el('p',t));};
  if(!Number.isInteger(mins)||mins<5||mins>120)return advise('Set 5–120 minutes above.');
  let plan;
  try{plan=plan38(p,sessions34,known,queue,Date.now(),kind,numbers.value,cap);}
  catch{return advise('Enter the printed question range above, for example 1–5, 8. Use up to 60 numbers.');}
  if(!plan&&kind!=='fresh'&&w.held.length)return advise('No ready questions here. Check outstanding marks above before restarting practice.');
  if(!plan&&kind==='repair'&&w.corrected.length)return advise('Check the unconfirmed repairs above. They have no delayed retest yet.');
  if(!plan&&kind==='recheck')return advise('No correct answers with low or unknown confidence awaiting a recheck.');
  if(!plan)return advise(kind==='fresh'?'All these numbers already occur in loaded work. Choose a different printed range.':kind==='due'?'No due retest for this exact scan. Refresh after a deadline or load your history.':'No latest miss, blank or guess awaiting repair on this scan.');
  const token=JSON.stringify([p.id,kind,cap,mins,plan,kind==='fresh'?numbers.value:'']);
  if(!last||last.token!==token||last.owner!==sessions34)checked.checked=false;
  snapshot={token,p,plan,mins,owner:sessions34};
  planBox.append(el('strong',plan.label+' · '+words(plan.numbers)));
  if(kind==='fresh')planBox.append(el('p','Uses your printed range. Excludes numbers already seen in loaded work, including same-year mapped English MCQs for Paper I.','quiet'));
  else if(kind==='due')planBox.append(el('p','Uses the earliest open repair window for this exact paper, independently of the range above. Deadline '+cal35Local(plan.expires).replace('T',' ')+' · Sri Lanka.','quiet'));
  else if(kind==='recheck')planBox.append(el('p','Try these correct answers again without help. Their recorded confidence was low or unknown.','quiet'));
  else planBox.append(el('p','Uses open repairs for this exact scan. Repaired questions keep their separate retest dates.','quiet'));
  if(!p.scheme)planBox.append(el('p','No matching marking material on this desk. Bring a verified key.','d38-warn'));
  start.textContent='Start '+plan.numbers.length+' question'+(plan.numbers.length===1?'':'s')+' · '+mins+' min';
  start.disabled=Boolean(timedRun)||(kind==='fresh'&&!checked.checked);
 }
 function reload(){
  if(!live())return;
  checked.checked=false;snapshot=null;updateQueue();calculate();
  if(atlas.open)draw();
 }
 function apply(p){
  if(!live()||timedRun||!localPaper34(p.id))return;
  if(list.value!==p.id&&numbers.value.trim()&&!window.confirm('Switching papers clears the printed range only. Keep the current paper by cancelling.'))return;
  if(list.value!==p.id)numbers.value='';
  search.value=p.subject+' '+p.year+' '+(p.second?'II':'I');
  paired.checked=false;confirmed.checked=false;refill();
  if(list.value!==p.id){msg.textContent='This part is unavailable. Check the desk above.';return;}
  list.dispatchEvent(new Event('change'));
  msg.textContent='Selected '+paperName(p)+'. The timer is off.';
  numbers.focus();numbers.scrollIntoView({block:'center'});
 }
 function inspect(row){
  inspector.replaceChildren();
  if(!row){inspector.append(el('p','No years match this view.'));return;}
  inspector.append(el('h4',M.SUBJECTS[sub].name+' '+row.year));
  for(const [i,item] of row.parts.entries()){
   const line=el('div',undefined,'d38-part'),text=el('div');
   text.append(el('strong','Paper '+(i?'II':'I')+(item?pages(item.entry.paperPages):' · unavailable')));
   text.append(el('p',!item?'No usable English paper in this collection.':item.paired?'Marking material'+pages(item.entry.schemePages)+' · check the edition after finishing.':'No matched marking material for this part.','quiet'));
   if(item?.provisional)text.append(el('p','Archive date only for the '+(item.uncertain&&item.schemeUncertain?'paper and key':item.uncertain?'paper':'key')+'.','d38-warn'));
   if(sub==='physics'&&row.year===1990&&item&&!item.paired)text.append(el('p','The August scheme was held back because it did not match this sitting.','d38-warn'));
   if(sub==='physics'&&row.year===2017&&item?.paired)text.append(el('p','Marking page 44 appears nearly blank. Verify unresolved marks.','d38-warn'));
   line.append(text);
   const actions=el('div',undefined,'d38-opts');
   if(item)actions.append(btn('Use '+item.part,'use-'+item.part,()=>apply(item.entry)));
   if(!item?.paired){
    const near=nearby38(catalog38(entries,sub),row.year,i);
    if(near)actions.append(btn('Alternative · '+near.entry.year+' '+near.part+' + key','near-'+near.part,()=>apply(near.entry)));
   }
   line.append(actions);inspector.append(line);
  }
 }
 function draw(){
  if(!live())return;
  const years=catalog38(entries,sub);
  pressed(subjectBar,sub);pressed(filterBar,filter);msg.textContent='';
  const papers=years.filter(r=>r.hasPaper).length,schemes=years.filter(r=>r.hasKey).length;
  summary.replaceChildren();
  for(const [n,label] of [[papers+'/'+years.length,'years with a paper'],[schemes+'/'+years.length,'years with marking'],[years.reduce((s,r)=>s+r.paired,0),'parts with marking']]){
   const x=el('div');x.append(el('strong',n),el('span',label));summary.append(x);
  }
  const subset=years.filter(r=>filter==='all'||(filter==='missing'&&(!r.hasPaper||!r.hasKey))||(filter==='parts'&&!r.completePair)||(filter==='paired'&&r.completePair&&!r.provisional));
  if(!subset.some(r=>r.year===chosen))chosen=subset[0]?.year||null;
  grid.replaceChildren();
  const openYear=r=>{chosen=r.year;pressed(grid,chosen);inspect(r);};
  for(const row of subset){
   const b=btn(String(row.year),row.year,()=>openYear(row));
   b.dataset.status38=!row.hasPaper?'gap':row.provisional?'warn':row.completePair?'full':'part';
   const names=row.parts.map((p,i)=>!p?'–':(i?'II':'I')+(p.paired?'+':'')+(p.provisional?'*':''));
   b.append(el('small',names.join('  ')));
   b.setAttribute('aria-label',row.year+' · '+row.parts.map((p,i)=>'Paper '+(i?'two':'one')+(!p?' missing':(p.paired?' with marking':' paper only')+(p.provisional?', archive date':''))).join(' · '));
   grid.append(b);
  }
  pressed(grid,chosen);
  inspect(subset.find(row=>row.year===chosen));
 }
 for(const [key,text] of [['fresh','New questions'],['repair','Repair'],['recheck','Recheck'],['due','Due retests']])modes.append(btn(text,key,()=>{kind=key;reload();}));
 for(const n of [3,5,10])sizes.append(btn(String(n),n,()=>{cap=n;reload();}));
 for(const subject of ['biology','chemistry','physics'])subjectBar.append(btn(M.SUBJECTS[subject].name,subject,()=>{sub=subject;chosen=2025;draw();}));
 for(const [f,name] of [['all','All years'],['missing','Missing paper or key'],['parts','Any part missing'],['paired','Both parts + keys · dated']])filterBar.append(btn(name,f,()=>{filter=f;draw();}));
 atlas.addEventListener('toggle',()=>{if(atlas.open)draw();});
 checked.addEventListener('change',calculate);
 list.addEventListener('change',reload);
 for(const field of [search,numbers,minutes])field.addEventListener('input',calculate);
 for(const field of [paired,confirmed])field.addEventListener('change',reload);
 refreshDesk38=reload;reload();
}
// End Stage 38 local desk UI

let request38=0;
let shelf34=[];
function localPaper34(id){
 const entry=shelf34.find(p=>p.id===id);
 if(!entry)return null;
 return {...entry,examYear:entry.year,manual34:true,medium:'English',sitting:entry.second?'Paper II · local scan':'Paper I · local scan',syllabus:'Check printed edition',source:{label:'Local scan',locator:'Numbers selected by learner'}};
}
function beginLocal34(p,numbers,minutes,at=null){
 if(!ready34()||timedRun||!localPaper34(p.id))return;
 const choice={settings:{count:numbers.length,minutes,review:'any',unit:null},numbers};
 const target={selection:{minutes},questions:numbers.map(number=>({number,questionLocator:'Check printed Q'+number+' on the matching English paper.'}))};
 startRun({paper:p,dataset:active,choice,retestAt:at,focused34:true},target);
}
async function shelfRender34(){
 const ticket=++request38;refreshDesk38=null;
 const box=$('shelf34'),token=epoch34;
 box.hidden=true;box.replaceChildren();
 if(!ready34()||typeof window.paperShelf34!=='function')return;
 let entries;
 try{entries=await window.paperShelf34();}catch{return;}
 if(!ready34()||ticket!==request38||token!==epoch34||!entries?.length)return;
 shelf34=entries;box.hidden=false;jumps36(true);
 const title=el('h3','Digital paper desk'),list=el('select'),numbers=el('input'),minutes=el('input'),start=el('button','Start timed questions');
 const note=el('p',undefined,'quiet'),warn=el('p');warn.setAttribute('role','status');
 const label=(text,field)=>{const l=el('label',text);l.append(field);return l;};
 const search=el('input'),paired=el('input'),confirmed=el('input'),count=el('span',undefined,'quiet');
 search.type='search';search.placeholder='e.g. physics 2019';search.maxLength=64;search.autocomplete='off';
 paired.type=confirmed.type='checkbox';count.setAttribute('aria-live','polite');
 const update=()=>{
  const p=localPaper34(list.value);
  note.textContent=(p?.paper?p.label:'Have the paper ready on your desk.')+' '+(p?.scheme?p.schemeLabel+'. Available after finishing.':'Bring the matching scheme for marking.');
 };
 const refill=()=>{
  const selected=list.value,terms=search.value.trim().toLowerCase().split(/\s+/);
  list.replaceChildren();
  for(const p of entries){
   if(paired.checked&&(!p.scheme||!p.paper)||confirmed.checked&&p.provisional)continue;
   const name=M.SUBJECTS[p.subject].name+' '+p.year+' · '+(p.paper?(p.second?'Paper II':'Paper I'):'Own paper needed')+(p.scheme?' + scheme':'');
   if(!terms.every(w=>w==='i'||w==='ii'?p.paper&&(p.second?'ii':'i')===w:name.toLowerCase().includes(w)))continue;
   list.append(new Option(name,p.id,false,selected===p.id));
  }
  count.textContent=list.length?list.length+' options':'No matching papers. Try a different year or remove the filter.';
  start.disabled=list.disabled=!list.length;
  if(list.length)update();else note.textContent='';
 };
 search.addEventListener('input',refill);paired.addEventListener('change',refill);confirmed.addEventListener('change',refill);
 list.addEventListener('change',update);refill();
 numbers.placeholder='e.g. 1–5, 8';numbers.maxLength=120;
 minutes.type='number';minutes.min='5';minutes.max='120';minutes.value='10';
 start.addEventListener('click',()=>{
  if(!ready34()||start.parentNode!==fields||fields.parentNode!==box||!box.isConnected||entries!==shelf34||!list.value)return;
  const refs=new Set();
  try{
   for(const token of numbers.value.split(',')){
    const m=token.trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
    if(!m)throw Error();const lo=+m[1],hi=+(m[2]||m[1]);
    if(lo<1||hi<lo||hi>200)throw Error();
    for(let n=lo;n<=hi;n++)refs.add(n);
   }
   const mins=Number(minutes.value);
   if(!Number.isInteger(mins)||mins<5||mins>120||!refs.size||refs.size>60)throw Error();
   warn.textContent='';
   beginLocal34(localPaper34(list.value),[...refs].sort((a,b)=>a-b),mins);
  }catch{warn.textContent='Choose up to 60 printed question numbers, comma separated or as a range, and 5–120 minutes.';}
 });
 const fields=el('div',undefined,'actions');
 fields.append(label('English sitting',list),label('Printed question numbers',numbers),label('Minutes',minutes),start);
 const filters=el('div',undefined,'actions');
 filters.append(label('Find a sitting',search),label('With marking material',paired),label('Hide archive-dated copies',confirmed),count);
 box.append(title,filters,el('p','Search by subject, year or paper (I or II). Check the printed sitting and question numbers. A scan may be partial. For unit analysis, start from a mapped set below.'),fields,note,warn);
 mountDesk38(box,entries,{list,numbers,minutes,search,paired,confirmed,refill});
}

let sessions34=[],epoch34=0;
function ready34(){return archiveReady&&active===bundled&&retestAvailable();}
function unit34(p,n){
 if(p.manual34){if(n<1||n>200)throw Error();return null;}
 const q=p.questions.find(x=>x.number===n);
 if(!q)throw Error('Unknown question');
 if(M.heldUnit(q.unit)||p.subject==='biology'&&!M.biologyComparison([p])?.rows[0].matches.includes(n))return null;
 return q.unit;
}
function check34(s){
 if(!fields36(s,['id','at','paper','year','subject','items']))throw Error('Unsupported snapshot');
 const p=bundled.papers.find(x=>x.id===s.paper)||localPaper34(s.paper);
 if(!p||p.subject!==s.subject||p.examYear!==s.year||s.year>=2026||p.medium!=='English'||!Array.isArray(s.items)||!s.items.length||s.items.length>100||
  typeof s.id!=='string'||!/^[a-z0-9-]{8,65}$/i.test(s.id)||typeof s.at!=='string'||new Date(s.at).toISOString()!==s.at||Date.parse(s.at)>Date.now()||Date.parse(s.at)<1)throw Error('Invalid session');
 const seen=new Set();
 const items=s.items.map(i=>{
  if(!fields36(i,['number','unit','state','mark','confidence','family','repaired'])||!Number.isInteger(i.number)||seen.has(i.number)||i.unit!==unit34(p,i.number)||!['answered','guessed','blank'].includes(i.state)||
    !['correct','missed','unmarked'].includes(i.mark)||!['unknown','low','medium','high'].includes(i.confidence)||
    !['','K','C','R','M','P','T','A','G'].includes(i.family)||typeof i.repaired!=='boolean'||(i.repaired&&!i.family)||
    (i.state==='blank'&&(i.mark!=='unmarked'||i.confidence!=='unknown')))throw Error('Invalid response');
  seen.add(i.number);
  return {number:i.number,unit:i.unit,state:i.state,mark:i.mark,confidence:i.confidence,family:i.family,repaired:i.repaired};
 });
 return {id:s.id,at:s.at,paper:s.paper,subject:p.subject,year:p.examYear,items};
}
function merge34(rows){sessions34=stageHistory37(rows);}
function stageHistory37(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>300)throw Error('Invalid size');
 const next=new Map(sessions34.map(s=>[s.id,s]));
 for(const raw of rows){
  const s=check34(raw);
  if(next.has(s.id)&&JSON.stringify(next.get(s.id))!==JSON.stringify(s))throw Error('Conflict');
  next.set(s.id,s);
 }
 if(next.size>300||JSON.stringify([...next.values()]).length>2000000)throw Error('Limit');
 return [...next.values()].sort((a,b)=>a.at.localeCompare(b.at));
}
function backup34(){
 if(ready34()&&sessions34.length)download('private-paper-history.json',JSON.stringify({schema:'powerhouse-history-1',sessions:sessions34}));
}
function practice34(s,nums){
 if(!ready34()||timedRun||!sessions34.includes(s))return;
 try{
 const numbers=[...new Set(nums)].sort((a,b)=>a-b).slice(0,20);
 if(numbers.some(n=>!s.items.some(i=>i.number===n)))throw Error();
 const resets=retestQueue34(sessions34,Date.now()).rows.filter(r=>r.afterHelp&&r.session.id===s.id&&r.numbers.some(n=>numbers.includes(n)));
 const repairedAt=Math.max(Date.parse(s.at),...resets.map(r=>r.time));
 const data={schema:retestSchema,paperId:s.paper,numbers,minutes:Math.max(5,2*numbers.length),repairedAt};
 const scan=localPaper34(s.paper);
 const {paper,filters,settings,packet}=scan?{paper:scan,settings:{minutes:data.minutes}}:retestSource(data);
 const btn=el('button','Start '+settings.minutes+' min · '+paper.subject+' '+paper.examYear+' · Q'+numbers.join(', Q'));
 const slot=$('history-start');
 slot.replaceChildren(btn);btn.focus();
 btn.addEventListener('click',()=>{
  if(!ready34()||timedRun||btn.parentNode!==slot||!sessions34.includes(s))return;
  slot.replaceChildren();
  const repaired=numbers.every(n=>s.items.find(i=>i.number===n).repaired);
  if(scan)return beginLocal34(scan,numbers,settings.minutes,repaired?data.repairedAt:null);
  startRun({paper,dataset:active,retestFilters:filters,choice:{settings,numbers},retestAt:repaired?data.repairedAt:null,focused34:true},packet);
 });
 }catch{$('history-status').textContent='These references are unavailable for a timed set. Check the original paper.';}
}
// Modern Sri Lankan examination sessions. Local wall time is UTC+05:30,
// independent of the browser's OS zone. Reject normalized invalid dates.
function cal35Local(ms){
 return new Date(ms+19800000).toISOString().slice(0,16);
}
function cal35Parse(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return NaN;
 const ms=Date.parse(value+':00+05:30');
 return Number.isFinite(ms)&&cal35Local(ms)===value?ms:NaN;
}
function cal35Stamp(ms){
 return new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
}
function cal35Available(sessions,now){
 return retestQueue34(sessions,now).rows.filter(r=>Number.isFinite(r.start)&&r.end>=now+1200000)
   .sort((a,b)=>a.end-b.end);
}
function conflicts35(start,end,busy){
 return busy&&busy.some(pair=>start<pair[1]&&end>pair[0]);
}

// Find a daytime slot with the requested duration. Existing selections stay intact.
function slot36(earliest,end,duration,busy,rows,current,after){
 if(![10,15,20].includes(duration)||!Number.isFinite(earliest)||!Number.isFinite(end)||!Number.isFinite(after))return null;
 const taken=[...(busy||[])];
 for(const row of rows){
  if(!row.checked||row===current)continue;
  const t=cal35Parse(row.value);
  if(Number.isFinite(t))taken.push([t,t+Number(row.minutes)*60000]);
 }
 const delta=duration*60000;
 for(let start=Math.ceil(Math.max(earliest,after)/300000)*300000;start+delta<=end;start+=300000){
  const h=Number(cal35Local(start).slice(11,13));
  if(h<7||h>=21||cal35Local(start+delta).slice(11)>'21:00')continue;
  if(!conflicts35(start,start+delta,taken))return start;
 }
 return null;
}

function bestTime35(earliest,end,cursor,busy){
 const stride=300000;
 for(const duration of [15,10]){
  for(let t=Math.ceil(Math.max(earliest,cursor)/stride)*stride;t+duration*60000<=end;t+=stride){
   const hour=Number(cal35Local(t).slice(11,13));
   const finish=cal35Local(t+duration*60000).slice(11);
   if(hour<7||hour>=21||finish>'21:00'||conflicts35(t,t+duration*60000,busy))continue;
   return {start:t,minutes:duration};
  }
 }
 return null;
}
function cal35Plan(rows,now,busy=null){
 const slots=[];
 for(const row of rows){
   if(!row.checked)continue;
   const start=cal35Parse(row.value),minutes=Number(row.minutes);
   if(!Number.isFinite(start)||![10,15,20].includes(minutes))return {error:'Choose a valid date, time and duration.'};
   const end=start+minutes*60000;
   if(start<now+600000)return {error:'Choose a start at least 10 minutes ahead for the reminder.'};
   if(start<row.window.start||end>row.window.end)return {error:'Keep every session inside its full 24–72 hour window.'};
   if(conflicts35(start,end,busy))return {error:'That time overlaps a busy period on the primary calendar. Choose another time.'};
   slots.push({start,end,row});
 }
 if(!slots.length)return {error:'Select at least one appointment.'};
 slots.sort((a,b)=>a.start-b.start);
 if(slots.some((s,i)=>i>0&&slots[i-1].end>s.start))return {error:'Selected appointments overlap. Change a time or uncheck one.'};
 return {slots};
}
// Calendar payloads accept only validated numeric times. All event text is fixed.
function cal35Url(slot){
 return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=Study%20review&dates='+
   cal35Stamp(slot.start)+'%2F'+cal35Stamp(slot.end)+'&ctz=Asia%2FColombo';
}
function cal35ICS(slots,now){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Powerhouse//Private appointments//EN','CALSCALE:GREGORIAN'];
 for(const slot of slots){
   const start=cal35Stamp(slot.start);
   lines.push('BEGIN:VEVENT','UID:practice-'+start+'@powerhouse.invalid','DTSTAMP:'+cal35Stamp(now),
     'DTSTART:'+start,'DTEND:'+cal35Stamp(slot.end),'CLASS:PRIVATE','SUMMARY:Study review',
     'BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY','DESCRIPTION:Study review','END:VALARM','END:VEVENT');
 }
 return [...lines,'END:VCALENDAR',''].join('\r\n');
}
function calendar35(sessions,box,privateBlocked,download,busy=null){
 box.replaceChildren();
 if(privateBlocked())return;
 const now=Date.now(),windows=cal35Available(sessions,now);
 const section=el('section',undefined,'calendar35');
 const valid=()=>!privateBlocked()&&section.parentNode===box&&section.isConnected!==false;
 const field=(tag,name,text)=>{
   const node=el(tag,text);
   node.dataset.cal35=name;
   if(tag==='button')node.type='button';
   return node;
 };
 const label=(name,node)=>{
   const l=el('label');
   l.append(el('span',name),node);
   return l;
 };
 section.append(el('h3','Plan a short retest'));
 box.append(section);
 if(!windows.length){
   section.append(el('p','A saved repair needs at least 20 minutes left in its window for a reminder and a short retest.'));
   return;
 }
 section.append(el('p','Sri Lanka time (UTC+05:30). Select a session and edit the suggested time. Allow 10 minutes for a reminder. Suggested starts fall between 07:00 and 21:00. The 48-hour windows above are an alternative to these short appointments.'),
   el('p',busy?'Primary calendar snapshot · 14 Dec 2026 through 13 Jan 2027, Sri Lanka. Busy times in that snapshot are blocked. Outside those dates and after later calendar changes, check availability again. Nothing is sent automatically.':'Offline draft only. Your live calendar is not checked. Verify availability before importing.'));
 section.append(el('p','Check privacy and reminder settings before saving. Use one method per appointment. Imported events do not sync back.','quiet'));
 const rows=[],status=field('p','status'),save=field('button','save','Download appointments (.ics)');
 status.setAttribute('role','status');
 const snapshot=rs=>JSON.stringify(rs.map(r=>[r.session.id,r.start,r.end,r.numbers]));
 const initial=snapshot(windows);
 function review(){
   if(!valid())return null;
   for(const r of rows){r.url.value='';r.url.hidden=true;}
   const time=Date.now();
   const plan=snapshot(cal35Available(sessions,time))===initial?cal35Plan(rows,time,busy):
     {error:'The available windows changed. Refresh the review before exporting.'};
   save.disabled=Boolean(plan.error);
   const partial=busy&&plan.slots?.some(slot=>slot.start<Date.parse('2026-12-14T00:00:00+05:30')||slot.end>Date.parse('2027-01-14T00:00:00+05:30'));
   for(const r of rows)r.google.disabled=save.disabled||!r.checked;
   status.textContent=plan.error||('Ready to export · '+plan.slots.length+' selected. Nothing scheduled yet.'+(partial?' Check availability outside the snapshot.':''));
   return plan.error?null:{...plan,time};
 }
 let cursor=now+900000;
 for(const [i,w] of windows.entries()){
   const card=el('div',undefined,'cal35-row');
   const include=field('input','include'),time=field('input','time'),duration=field('select','duration');
   include.type='checkbox';include.checked=false;
   time.type='datetime-local';time.step='60';time.autocomplete='off';
   const earliest=Math.ceil(Math.max(now+600000,w.start)/60000)*60000;
   const max=Math.floor((w.end-600000)/60000)*60000;
   if(earliest>max)continue;
   const best=bestTime35(earliest,w.end,cursor,busy);
   const minutes=best?.minutes||10;
   if(best)cursor=best.start+minutes*60000;
   time.min=cal35Local(earliest);time.max=cal35Local(max);time.value=best?cal35Local(best.start):'';
   if(!best)card.append(el('p','No daytime suggestion left here. Review your actual schedule and choose manually if appropriate.'));
   for(const m of [10,15,20]){
     const option=el('option',m+' min');option.value=String(m);duration.append(option);
   }
   duration.value=String(minutes);
   const google=field('button','google','Show Google Calendar link'),url=field('textarea','url');
   url.readOnly=true;url.hidden=true;url.rows=3;url.spellcheck=false;
   url.setAttribute('aria-label','Copy Google Calendar link for appointment '+(i+1));
   const row={window:w,google,url,get checked(){return include.checked;},get value(){return time.value;},get minutes(){return duration.value;}};
   rows.push(row);
   const another=field('button','another','Find next free time'),info=el('p',undefined,'quiet');
   info.setAttribute('role','status');
   another.addEventListener('click',()=>{
    if(!valid()||another.parentNode!==card)return;
    const ms=Date.now(),old=cal35Parse(time.value);
    const first=Math.max(ms+600000,w.start),length=Number(duration.value);
    let when=slot36(first,w.end,length,busy,rows,row,Number.isFinite(old)?old+60000:first);
    if(when===null&&Number.isFinite(old))when=slot36(first,w.end,length,busy,rows,row,first);
    if(when===null||when===old){info.textContent='No other daytime gap fits this duration. Your selection is unchanged.';return;}
    time.value=cal35Local(when);review();
    info.textContent='Suggested '+time.value.replace('T',' ')+' · '+length+' min. Check your calendar before saving.';
   });
   for(const input of [include,time,duration]){
     const changed=()=>{info.textContent='';review();};
     input.addEventListener('input',changed);input.addEventListener('change',changed);
   }
   google.addEventListener('click',()=>{
     const slot=review()?.slots.find(s=>s.row===row);
     if(!slot)return;
     url.value=cal35Url(slot);url.hidden=false;url.focus();url.select();
     status.textContent='Copy the selected URL into your browser. Verify the time, privacy and reminder before saving in Google Calendar.';
   });
   const title=(i+1)+'. '+w.session.subject+' '+w.session.year+(/-II$/.test(w.session.paper)?' · Paper II':' · Paper I')+' · '+w.numbers.map(n=>'Q'+n).join(', ');
   card.append(label(title,include),el('p','Window · '+cal35Local(w.start).replace('T',' ')+' to '+cal35Local(w.end).replace('T',' ')),
     label('Start in Sri Lanka',time),label('Duration',duration),another,info,google,url);
   section.append(card);
 }
 save.addEventListener('click',()=>{
   const plan=review();
   if(!plan)return;
   download('private-paper-appointments.ics',cal35ICS(plan.slots,plan.time),'text/calendar;charset=utf-8');
   status.textContent='Download requested. Import the file into your private calendar and check that the 10-minute alert was retained.';
 });
 section.append(save,status,el('p','The file requests a 10-minute alert. Calendar apps may apply their own settings. These draft times are temporary.'));
 review();
}

function showCalendar35(){
 const box=$('history-calendar'),current=epoch34;
 box.replaceChildren();
 if(!ready34()||!sessions34.length)return;
 const owner=sessions34;
 const valid=()=>ready34()&&owner===sessions34&&current===epoch34;
 const show=data=>{if(valid())calendar35(owner,box,()=>!valid(),download,data);};
 if(typeof window.localBusy35==='function')window.localBusy35().then(show).catch(()=>show(null));else show(null);
}
// Stage 36 · pure review logic
function parts36(s){return /-II$/.test(s.paper)?'II':'I';}
function ref36(s,n){return s.subject+' '+s.year+' · '+parts36(s)+' · Q'+n;}
function fields36(o,keys){
 return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
}
function point36(){
 return {phrase:'',written:'',weight:'',result:'open',cause:'',rewrite:'',retry:'open'};
}
function weight36(value){
 if(typeof value!=='string'||!/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/.test(value))return null;
 const n=Math.round(Number(value)*100);
 return n>0&&n<=10000?n:null;
}
function review36(notes){
 const summary={entered:0,open:0,earned:0,lost:0,marked:0,first:null,checked:0,passed:0};
 for(const [index,row] of notes.rows.entries()){
  if(!row.phrase.trim()&&!row.written.trim()&&!row.weight&&!row.cause&&!row.rewrite.trim()&&row.result==='open')continue;
  summary.entered++;
  const weight=weight36(row.weight);
  if(!notes.source.trim()||!notes.checked||!row.phrase.trim()||weight===null||!['met','lost'].includes(row.result)||(row.result==='met'&&!row.written.trim())){
   summary.open++;continue;
  }
  summary.marked++;
  if(row.result==='met')summary.earned+=weight;
  else{
   summary.lost+=weight;
   if(!summary.first)summary.first={index,row};
   if(row.retry!=='open'&&row.rewrite.trim()){
    summary.checked++;
    if(row.retry==='met')summary.passed++;
   }
  }
 }
 return summary;
}
function compareWords36(phrase,written){
 const words=t=>t.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:[-.][\p{L}\p{N}]+)*/gu)||[];
 const present=new Set(words(written));
 return [...new Set(words(phrase))].filter(w=>!present.has(w));
}
function validateNotes36(raw,session){
 const check=(v,max=300)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
 if(!session||!fields36(raw,['schema','snapshot','questions'])||raw.schema!=='private-points-1'||
  raw.snapshot!==JSON.stringify(session)||!Array.isArray(raw.questions)||!raw.questions.length||raw.questions.length>session.items.length)throw Error('Session mismatch');
 const seen=new Set();
 for(const notes of raw.questions){
  if(!fields36(notes,['number','source','checked','rows'])||!session.items.some(i=>i.number===notes.number)||seen.has(notes.number)||
   !check(notes.source,160)||typeof notes.checked!=='boolean'||(notes.checked&&!notes.source.trim())||
   !Array.isArray(notes.rows)||notes.rows.length<1||notes.rows.length>20)throw Error('Unexpected question');
  seen.add(notes.number);
  for(const r of notes.rows){
   if(!fields36(r,Object.keys(point36()))||![r.phrase,r.written,r.rewrite].every(v=>check(v))||!check(r.weight,6)||
    !['open','met','lost'].includes(r.result)||!['open','met','lost'].includes(r.retry)||
    !['','term','qualifier','sequence','reason','calculation','omission','other'].includes(r.cause)||
    (r.retry!=='open'&&(!r.rewrite.trim()||!r.phrase.trim()||r.result!=='lost')))throw Error('Unexpected marking point');
  }
 }
 return raw.questions;
}
function historyGrid36(sessions,subject,since=0){
 const group=new Map(),cols=[],bands=new Map();
 for(const s of sessions.slice().sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))){
  if(s.subject!==subject||Date.parse(s.at)<since||s.year>=2026)continue;
  cols.push(s);
  for(const item of s.items){
   if(!group.has(item.unit))group.set(item.unit,{unit:item.unit,cells:new Map(),missed:0,high:0});
   const row=group.get(item.unit);
   if(!row.cells.has(s.id))row.cells.set(s.id,{s,items:[],right:0,marked:0,guessed:0,blank:0,open:0});
   const cell=row.cells.get(s.id);cell.items.push(item);
   if(item.state==='blank'){cell.blank++;continue;}
   if(item.state==='guessed')cell.guessed++;
   if(!['correct','missed'].includes(item.mark)){cell.open++;continue;}
   if(!bands.has(item.confidence))bands.set(item.confidence,{attempted:0,right:0,guesses:0,lucky:0});
   const band=bands.get(item.confidence);
   if(item.state==='guessed'){
    band.guesses++;
    if(item.mark==='correct')band.lucky++;
    continue;
   }
   cell.marked++;band.attempted++;
   if(item.mark==='correct'){cell.right++;band.right++;}
   else{row.missed++;if(item.confidence==='high')row.high++;}
  }
 }
 return {cols,rows:[...group.values()].sort((a,b)=>b.high-a.high||b.missed-a.missed),bands};
}
function delayed36(sessions,subject,since){
 const pending=new Map(),out={repairs:0,held:0,missed:0,uncertain:0,late:0};
 for(const s of sessions.slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))){
  if(s.subject!==subject||s.year>=2026||Date.parse(s.at)<since)continue;
  for(const i of s.items){
   const k=JSON.stringify([s.paper,i.number]),ms=Date.parse(s.at);
   if(pending.has(k)&&i.state!=='blank'&&i.mark!=='unmarked'){
    const age=(ms-pending.get(k))/3600000;
    if(age>=24){
     if(age>72)out.late++;
     else if(i.state==='guessed')out.uncertain++;
     else if(i.mark==='missed')out.missed++;
     else if(i.confidence==='low'||i.confidence==='unknown')out.uncertain++;
     else out.held++;
     pending.delete(k);
    }
   }
   if(i.repaired&&(i.state!=='answered'||i.mark==='missed')){
    out.repairs++;pending.set(k,ms);
   }
  }
 }
 out.open=out.repairs-out.held-out.missed-out.uncertain-out.late;
 return out;
}
function next36(sessions,queue,subject){
 const repeats=new Map(),picks=[];
 for(const s of sessions){
  if(s.subject!==subject||s.year>=2026)continue;
  for(const i of s.items){
   if(i.mark!=='missed'||!i.family||!i.unit)continue;
   const k=JSON.stringify([i.unit,i.family]);
   if(!repeats.has(k))repeats.set(k,new Set());
   repeats.get(k).add(s.id);
  }
 }
 const order=['Due now','Overdue','Repair first','Check marking','Recheck low confidence','Upcoming'];
 for(const r of queue.rows){
  const s=r.session;
  if(s.subject!==subject||s.year>=2026)continue;
  for(const number of r.numbers){
   const item=s.items.find(i=>i.number===number);
   if(!item)continue;
   const repeat=repeats.get(JSON.stringify([item.unit,item.family]))?.size||0;
   const high=item.confidence==='high'&&item.mark==='missed';
   picks.push({s,item,label:r.label,repeat,high,deadline:r.end??Infinity,unmarked:r.unmarked.includes(number)});
  }
 }
 return picks.sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label)||a.deadline-b.deadline||Number(b.high)-Number(a.high)||b.repeat-a.repeat||a.item.number-b.item.number);
}
function unseen36(source,number,sessions,candidates,lookup,unitFor,attempted){
 const used=new Set(attempted||[]),give=[];
 for(const s of sessions)if(s.subject===source.subject&&parts36(s)==='I')for(const i of s.items)used.add([s.subject,s.year,i.number].join('/'));
 const unit=source.items.find(x=>x.number===number)?.unit;
 if(!unit||parts36(source)!=='I')return [];
 for(const c of candidates){
  const p=lookup(c.paperId);
  if(!p||p.subject!==source.subject||p.examYear===source.year||p.examYear>2025||p.medium!=='English'||!c.comparable)continue;
  const key=transferKey36(p,c.number);
  if(used.has(key)||unitFor(p,c.number)!==unit)continue;
  used.add(key);give.push(c);
 }
 return give;
}
// Aggregate only learner-confirmed, positively weighted losses from still-matching reviews.
function patterns36(sessions,reviews,subject,since=0){
 const totals=new Map();
 let questions=0,sources=0;
 for(const s of sessions){
  if(s.subject!==subject||s.year>=2026||Date.parse(s.at)<since)continue;
  const notes=reviews.get(s.id);
  if(!notes)continue;
  sources++;
  for(const q of notes){
   const item=s.items.find(i=>i.number===q.number);
   if(!item||!q.checked||!q.source.trim())continue;
   questions++;
   for(const r of q.rows){
    const d=review36({...q,rows:[r]});
    if(!d.lost)continue;
    const code=r.cause||'unknown';
    if(!totals.has(code))totals.set(code,{code,loss:0,points:0,rewritten:0,passed:0,sessions:new Set(),refs:new Map()});
    const row=totals.get(code);
    row.sessions.add(s.id);
    row.refs.set(s.id+'#'+item.number,{s,item});
    row.points++;row.loss+=d.lost;row.rewritten+=d.checked;row.passed+=d.passed;
   }
  }
 }
 const rows=[...totals.values()].sort((a,b)=>b.sessions.size-a.sessions.size||b.loss-a.loss||a.code.localeCompare(b.code));
 return {rows,sources,questions};
}
function transferKey36(p,n){return [p.subject,p.examYear,n].join('/');}
function transferGroups36(options,lookup){
 const picked=new Map();
 for(const c of options){
  const p=lookup(c.paperId);
  if(!p)continue;
  if(!picked.has(p.id))picked.set(p.id,{p,candidates:[]});
  picked.get(p.id).candidates.push(c);
 }
 return [...picked.values()].sort((a,b)=>b.p.examYear-a.p.examYear||a.p.id.localeCompare(b.p.id));
}
// Claims about transfer need evidence recorded while the timer was running.
function transferResult36(e,r){
 if(!e||e.state==='blank')return {eligible:false,label:'No recorded answer'};
 if(e.state==='guessed')return {eligible:false,label:'A guess keeps this principle open'};
 if(e.mark==='missed')return {eligible:false,label:'Repair the first wrong step on this question'};
 if(e.mark!=='correct')return {eligible:false,label:'Mark the answer against the matching scheme first'};
 if(!['high','medium'].includes(e.confidence))return {eligible:false,label:'Correct but uncertain. Try another unused example'};
 if(!r?.why?.trim()||!r?.change?.trim())return {eligible:false,label:'Correct answer only. No complete explanation before marking'};
 if(r.why.trim().replace(/\s+/g,' ').toLowerCase()===r.change.trim().replace(/\s+/g,' ').toLowerCase())return {eligible:false,label:'The principle and the changed condition need separate explanations'};
 return {eligible:true,label:r.checked?'Self-checked transfer on this example':'Check the shared principle, new condition and reasoning'};
}
// End Stage 36 pure review logic


// Private marking-point review. No persistence, grading or calendar actions on edit.
const imported36=new Map(),offered36=new Set();
let revision36=0;
function button36(text,key){
 const b=el('button',text);b.type='button';b.dataset.action36=key;return b;
}
function field36(title,node){
 const l=el('label');l.append(el('span',title),node);return l;
}
function select36(key,choices,selected){
 const f=el('select');f.dataset.field36=key;
 for(const [k,v] of choices)f.append(new Option(v,k));
 f.value=selected;return f;
}
function text36(key,value,limit=300,large=true){
 const f=el(large?'textarea':'input');
 f.dataset.field36=key;f.maxLength=limit;f.value=value;f.autocomplete='off';f.spellcheck=false;
 if(large)f.rows=2;else f.type='text';
 return f;
}
const causes36=[['','Choose if known'],['term','Scientific term'],['qualifier','Missing qualifier'],['sequence','Order or direction'],['reason','Reasoning step'],['calculation','Calculation or units'],['omission','Omitted point'],['other','Other']];
function pointLine36(notes){
 const d=review36(notes);
 if(!d.entered)return 'No points entered yet.';
 const scored=d.marked?d.earned/100+' / '+(d.earned+d.lost)/100+' marks across '+d.marked+' checked point'+(d.marked===1?'':'s'):'No checked marks';
 return scored+' · '+d.open+' unresolved'+(d.first?' · First recorded loss at point '+(d.first.index+1):'')+(d.checked?' · '+d.passed+'/'+d.checked+' rewrites met the point':'');
}
function pointReport36(run){
 if(!run.points36?.size)return [];
 const out=['## Private marking points','Self-checked excerpts only. These totals are separate from the timed set.',''];
 for(const notes of run.points36.values()){
  if(!notes.source&&!review36(notes).entered)continue;
  out.push('### Q'+notes.number,'',pointLine36(notes),notes.checked?'Source matched by learner':'Source unconfirmed',M.worksheetBlock(notes.source),'');
  notes.rows.forEach((r,i)=>{
   out.push('Point '+(i+1)+' · '+r.result+' · retry '+r.retry);
   for(const [k,v] of [['Available marks',r.weight],['Scheme wording',r.phrase],['Written evidence',r.written],['Error',r.cause],['Unaided rewrite',r.rewrite]])if(v)out.push(k,'',M.worksheetBlock(v),'');
  });
 }
 return out.length>3?out:[];
}
// Stage 37 review evidence · does not persist written answers or change the V1 record.
function keys37(value,names){
 return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===names.length&&names.every(n=>Object.hasOwn(value,n));
}
function flagged37(i){return i.repaired&&(i.mark==='missed'||i.state==='blank'||i.state==='guessed');}
function stamp37(iso){
 const t=Date.parse(iso);
 if(typeof iso!=='string'||!Number.isFinite(t)||t<=0||new Date(t).toISOString()!==iso)throw Error('Invalid timing');
 return t;
}
function validate37(e,byId){
 if(!keys37(e,['id','start','limit','items'])||!Array.isArray(e.items)||!Number.isInteger(e.limit)||e.limit<5||e.limit>120)throw Error('Invalid format');
 const s=byId.get(e.id),start=stamp37(e.start);
 if(!s||s.items.length!==e.items.length||start>stamp37(s.at))throw Error('Missing result');
 let last=0;
 const items=e.items.map((r,j)=>{
  const i=s.items[j];
  if(!keys37(r,['number','end','aid','key'])||i.number!==r.number||!Number.isInteger(r.end)||r.end<last||r.end>e.limit*60000||
    start+r.end>stamp37(s.at)+1000||!['own','help','unknown'].includes(r.aid)||typeof r.key!=='boolean'||
    (r.key&&(i.mark==='unmarked'||i.state==='blank'))||(i.state==='blank'&&r.aid!=='unknown'))throw Error('Invalid evidence');
  last=r.end;
  return {number:r.number,end:r.end,aid:r.aid,key:r.key};
 });
 return {id:s.id,start:e.start,limit:e.limit,items};
}
function build37(run,s){
 return {id:s.id,start:new Date(run.start).toISOString(),limit:run.choice.settings.minutes,items:run.entries.map((entry,j)=>({
  number:s.items[j].number,end:Math.floor(entry.end),aid:entry.state==='blank'?'unknown':entry.aid37||'unknown',
  key:(!run.view?.compare47||run.entries.length===run.questions.length)&&!!entry.key37&&entry.state!=='blank'&&entry.mark!=='unmarked'
 }))};
}
function add37(existing,sessions,added,bindings){
 if(!Array.isArray(added)||added.length>300)throw Error('Invalid set');
 const all=new Map(sessions.map(s=>[s.id,s])),next=new Map(existing),seen=new Set();
 for(const raw of added){
  if(!raw||seen.has(raw.id)||!bindings.has(raw.id))throw Error('Duplicate or orphaned evidence');
  const e=validate37(raw,all);
  if(next.has(e.id)&&JSON.stringify(next.get(e.id))!==JSON.stringify(e))throw Error('Conflicting evidence');
  next.set(e.id,e);seen.add(e.id);
 }
 return next;
}
function envelope37(sessions,evidence){
 return evidence.size?{schema:'powerhouse-retest-history-1',sessions,evidence:[...evidence.values()]}:{schema:'powerhouse-history-1',sessions};
}
function parse37(raw){
 if(keys37(raw,['schema','sessions'])&&raw.schema==='powerhouse-history-1')return [];
 if(!keys37(raw,['schema','sessions','evidence'])||raw.schema!=='powerhouse-retest-history-1'||!Array.isArray(raw.evidence)||!raw.evidence.length)throw Error('Unsupported format');
 return raw.evidence;
}
function row37(proof,n){return proof?.items.find(r=>r.number===n);}
function verdict37(prior,s,i,proof){
 const row=row37(proof,i.number),base=Date.parse(prior.at),day=86400000;
 const start=row?Date.parse(proof.start):Date.parse(s.at),end=row?start+row.end:start;
 const timing=start<base?'overlap':start<base+day?'early':end>base+3*day?'late':'window';
 const uncertain=i.confidence!=='high'&&i.confidence!=='medium';
 let reason='confirmed';
 if(i.state==='blank')reason='blank';
 else if(i.mark==='unmarked')reason='unmarked';
 else if(i.mark==='missed')reason='missed';
 else if(i.state==='guessed')reason='guess';
 else if(uncertain)reason='uncertain';
 else if(!row)reason='legacy';
 else if(row.aid==='help')reason='help';
 else if(row.aid!=='own')reason='unknown';
 else if(!row.key)reason='key';
 const index=row?proof.items.indexOf(row):-1;
 const duration=row?row.end-(index>0?proof.items[index-1].end:0):null;
 const slow=!!row&&duration>proof.limit*60000/proof.items.length;
 const passed=timing==='window'&&reason==='confirmed';
 return {timing,reason,start,end,passed,slow,duration};
}
function results37(sessions,evidence,subject,since,now){
 const pending=new Map(),events=[],unique=new Set();
 const ordered=sessions.slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 for(const s of ordered){
  const t=Date.parse(s.at);
  if(s.subject!==subject||s.year>=2026||t<since||t>now||unique.has(s.id))continue;
  unique.add(s.id);
  for(const i of s.items){
   const key=JSON.stringify([s.paper,i.number]);
   const p=pending.get(key),proof=evidence.get(s.id);
   if(p){
    const outcome=verdict37(p.s,s,i,proof);
    const e={s,i,from:p.s,afterHelp:!!p.afterHelp,...outcome};
    events.push(e);
    if(i.state==='answered'&&i.mark==='correct'&&row37(proof,i.number)?.aid==='help')pending.set(key,{s,i,afterHelp:true});
    else if(outcome.passed||outcome.timing==='late'&&outcome.reason==='confirmed')pending.delete(key);
   }
   if(flagged37(i))pending.set(key,{s,i});
   else if(i.state==='blank'||i.state==='guessed'||i.mark==='missed')pending.delete(key);
  }
 }
 const timed=events.filter(e=>e.timing==='window'&&e.reason!=='legacy'&&evidence.has(e.s.id)&&!['unmarked','blank'].includes(e.reason));
 const confirmed=timed.filter(e=>e.passed);
 return {events:events.reverse(),onTime:timed.length,confirmed:confirmed.length,slow:confirmed.filter(e=>e.slow).length,
   unknown:events.filter(e=>!evidence.has(e.s.id)).length,help:events.filter(e=>e.reason==='help').length};
}
// End Stage 37 review evidence

// Stage 37 · timed evidence only. No origin storage, notes, answer choices or calendar data.
let proof37=new Map();
function clearProof37(){
 proof37.clear();
 $('compat37').hidden=true;
 $('proofNotice37').textContent='';
}
function clearEntry37(){
 for(const id of ['aid37','keys37']){
  const slot=$(id);
  slot.hidden=true;slot.replaceChildren();
 }
}
// Compare observations inside a single student's loaded history. No analytics collection.
function pairedMCQ47(sessions,proof,subject,compatible,now=Date.now()){
 const exclusions=new Map(),counts={sessions:0,eligible:0};
 const omit=why=>exclusions.set(why,(exclusions.get(why)||0)+1);
 const seen=new Map(),groups=new Map(),eligible=[],pairs=new Map();
 const relevant=sessions.filter(s=>s.subject===subject&&!/-II$/.test(s.paper)&&s.year<2026);
 // Ignore file order. A retagged alias for a paper question is still a repeat.
 for(const s of relevant){
  const when=Date.parse(proof.get(s.id)?.start||s.at);
  for(const x of s.items){
   const id=s.year+'/'+x.number, prior=seen.get(id);
   if(!prior||when<prior.when)seen.set(id,{when,id:s.id});
   else if(when===prior.when)prior.id=null;
  }
 }
 for(const s of relevant){
  counts.sessions++;
  const rows=s.items,p=proof.get(s.id),unit=rows[0]?.unit;
  const at=Date.parse(s.at),start=Date.parse(p?.start);
  if(!unit||rows.some(x=>x.unit!==unit)){omit('Unmapped or mixed units');continue;}
  if(!p||p.items.length!==rows.length){omit('No timing and key record');continue;}
  if(!Number.isFinite(start)||start>=at||at>now||!Number.isInteger(p.limit)||p.limit<5||p.limit>120||
   p.items.some((r,i)=>r.number!==rows[i].number||!Number.isInteger(r.end)||r.end<=(i?p.items[i-1].end:0)||r.end>p.limit*60000||start+r.end>at+1000)){
   omit('Timing incomplete or inconsistent');continue;
  }
  if(rows.some(x=>x.state==='blank'||!['missed','correct'].includes(x.mark))){omit('Blank or unmarked response');continue;}
  if(p.items.some(x=>x.aid!=='own'||x.key!==true)){omit('Help, unknown aid or unchecked key');continue;}
  if(rows.some(x=>seen.get(s.year+'/'+x.number)?.id!==s.id)){omit('Previously tried or ambiguous question');continue;}
  const score=rows.filter(x=>x.mark==='correct').length;
  const guesses=rows.filter(x=>x.state==='guessed').length;
  const secure=rows.filter(x=>x.mark==='correct'&&x.state==='answered'&&['medium','high'].includes(x.confidence)).length;
  const entry={s,unit,at,start,minutes:p.limit,n:rows.length,score,guesses,secure};
  const k=JSON.stringify([unit,entry.n,p.limit]);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(entry);eligible.push(entry);counts.eligible++;
 }
 const cmp=(a,b)=>a.start-b.start||a.at-b.at||a.s.id.localeCompare(b.s.id);
 eligible.sort(cmp);
 for(const set of groups.values()){
  set.sort(cmp);
  for(let j=set.length-1;j>0;j--){
   const b=set[j],prev=pairs.get(b.unit);
   if(prev&&cmp(prev.b,b)>=0)break;
   const a=set.slice(0,j).find(old=>old.s.year!==b.s.year&&old.at<b.start&&compatible(old.s,b.s));
   if(!a)continue;
   const hours=(b.start-a.at)/3600000;
   pairs.set(b.unit,{a,b,hours,diff:b.score-a.score,points:100*(b.score-a.score)/a.n});
   break;
  }
 }
 return {counts,eligible,exclusions:[...exclusions],pairs:[...pairs.values()].sort((a,b)=>b.b.start-a.b.start)};
}
// Use the existing syllabus and edition checks. A unit name alone is insufficient.
function paperMatches47(papers){
 const cache=new Map(),byId=new Map(papers.map(p=>[p.id,p]));
 function choices(s){
  if(!cache.has(s)){
   const source=byId.get(s.paper);
   const allowed=source&&source.medium==='English'&&source.examYear===s.year&&s.year<=2025?
    s.items.map(r=>new Set(M.crossYearChoices(papers,source,r.number).filter(x=>x.comparable).map(x=>x.paperId+'/'+x.number))):[];
   const targets=new Set(allowed[0]||[]);
   for(const k of targets)if(!allowed.every(a=>a.has(k)))targets.delete(k);
   cache.set(s,targets);
  }
  return cache.get(s);
 }
 return (a,b)=>a.subject===b.subject&&a.year!==b.year&&b.items.length===a.items.length&&b.items.every(x=>choices(a).has(b.paper+'/'+x.number));
}
function measurementOptions47(papers,subject,sessions,offered,base){
 const used=new Set(offered);
 for(const s of sessions)if(s.subject===subject&&!/-II$/.test(s.paper))for(const x of s.items)used.add([s.subject,s.year,x.number].join('/'));
 const all=[];
 for(const p of papers){
  if(p.subject!==subject||p.medium!=='English'||p.source.basis!=='question-records'||p.examYear>2025)continue;
  const units=new Map();
  for(const q of p.questions){
   const unit=unit34(p,q.number);
   if(!unit||used.has(transferKey36(p,q.number)))continue;
   if(!units.has(unit))units.set(unit,[]);
   units.get(unit).push(q.number);
  }
  for(const [unit,numbers] of units)all.push({p,unit,numbers:numbers.sort((a,b)=>a-b)});
 }
 function next(s,n){
  const p=papers.find(t=>t.id===s.paper);if(!p)return null;
  const candidates=s.items.map(x=>new Set(M.crossYearChoices(papers,p,x.number).filter(t=>t.comparable).map(c=>c.paperId+'/'+c.number)));
  for(const row of all){
   if(row.p.examYear===s.year||row.unit!==s.items[0].unit)continue;
   const targets=row.numbers.filter(i=>candidates.every(set=>set.has(row.p.id+'/'+i)));
   if(targets.length>=n)return {...row,numbers:targets.slice(0,n)};
  }
  return null;
 }
 if(base){
  if(base.n>20)return [];
  const b=next(base.s,base.n);
  return b?[{...b,minutes:base.minutes,from:base.s}]:[];
 }
 const options=new Map();
 for(const a of all){
  if((options.get(a.unit)?.numbers.length||0)>=Math.min(a.numbers.length,5))continue;
  for(let n=Math.min(a.numbers.length,5);n>0&&(options.get(a.unit)?.numbers.length||0)<n;n--){
   const numbers=a.numbers.slice(0,n);
   const b=next({paper:a.p.id,year:a.p.examYear,items:numbers.map(number=>({unit:a.unit,number}))},n);
   if(b){options.set(a.unit,{...a,numbers,minutes:Math.max(5,2*n),otherYear:b.p.examYear});break;}
  }
 }
 return [...options.values()].sort((a,b)=>b.numbers.length-a.numbers.length||a.unit.localeCompare(b.unit));
}

// Reusable classroom comparison. The host decides whether this private view is live.
function ownPapers47(host,live){
 'use strict';
 function node(parent,tag,key,text){
  const el=document.createElement(tag);
  if(key)el.setAttribute('data-own47',key);
  if(text)el.textContent=text;
  parent.append(el);
  return el;
 }
 const panel=node(host,'section','panel');
 panel.className='gain47-own';
 panel.setAttribute('aria-label','Compare my own papers');
 const rows=[];
 let retired=false;
 function allowed(){
  try{return !retired&&panel.parentNode===host&&live()===true;}
  catch{return false;}
 }
 if(!allowed()){panel.remove();return;}
 node(panel,'p',null,'Use two marked attempts on the same skill in any course. Enter totals once, or split both papers into up to four matching parts. Use each mark once.');
 node(panel,'p',null,'Numbers only, with up to two decimal places. A blank means unknown. Nothing is saved here.');
 const list=node(panel,'div','parts');
 const controls=node(panel,'div','actions');
 function button(parent,key,text,run){
  const b=node(parent,'button',key,text);
  b.type='button';
  bind(b,'click',run);
  return b;
 }
 function bind(el,event,run){
  el.addEventListener(event,()=>{
   if(!allowed()||panel.isConnected===false){dispose();return;}
   if(!el.disabled&&panel.contains(el))run();
  });
 }
 const add=button(controls,'add','Add a matching part',()=>{
  if(rows.length>=4)return;
  invalidate();
  addRow();
  rows[rows.length-1].max.focus();
 });
 const remove=button(controls,'remove','Remove last part',()=>{
  if(rows.length<=1)return;
  invalidate();
  dropRow();
  updateButtons();
  add.focus();
 });
 function consent(key,words){
  const label=node(panel,'label');
  const input=node(label,'input',key);
  input.type='checkbox';
  input.autocomplete='off';
  node(label,'span',null,words);
  bind(input,'input',clearResult);
  bind(input,'change',clearResult);
  return input;
 }
 const same=consent('same','Both attempts used the same marking rules and time limit, with similar difficulty.');
 const fresh=consent('fresh','I worked without help on both attempts. The second used new questions I had not seen.');
 const actions=node(panel,'div','actions');
 button(actions,'compare','Compare marks',compare);
 button(actions,'clear','Clear marks',()=>{
  invalidate();
  while(rows.length)dropRow();
  addRow();
  rows[0].max.focus();
 });
 const result=node(panel,'div','result');
 result.setAttribute('role','status');
 result.setAttribute('aria-atomic','true');
 function clearResult(){result.textContent='';}
 function invalidate(){
  clearResult();
  same.checked=false;
  fresh.checked=false;
 }
 function updateButtons(){
  add.disabled=rows.length>=4;
  remove.disabled=rows.length<=1;
  remove.hidden=remove.disabled;
 }
 function addRow(){
  const box=node(list,'fieldset','row');
  node(box,'legend',null,'Part '+(rows.length+1));
  const grid=node(box,'div');
  grid.className='gain47-grid';
  const row={box};
  for(const [key,title] of [['max','Out of'],['before','Before'],['after','After']]){
   const label=node(grid,'label',null,title);
   const input=node(label,'input',key);
   input.type='number';
   input.inputMode='decimal';
   input.autocomplete='off';
   input.min=key==='max'?'0.01':'0';
   input.step='0.01';
   input.required=true;
   bind(input,'input',invalidate);
   bind(input,'change',invalidate);
   row[key]=input;
  }
  rows.push(row);
  updateButtons();
 }
 function dropRow(){
  const row=rows.pop();
  for(const input of [row.max,row.before,row.after])input.value='';
  row.box.remove();
 }
 function dispose(){
  retired=true;
  invalidate();
  while(rows.length)dropRow();
  panel.remove();
 }
 // Use integer hundredths for the total and differences, including real zeroes.
 function units(input){
  const raw=input.value;
  if(input.disabled||!panel.contains(input)||!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw))return null;
  const [whole,fraction='']=raw.split('.');
  const value=Number(whole+fraction.padEnd(2,'0'));
  return Number.isSafeInteger(value)&&value<=Math.floor(Number.MAX_SAFE_INTEGER/4)?value:null;
 }
 const marks=n=>String(n/100);
 const change=n=>n===0?'No change':(n>0?'Gained ':'Lost ')+marks(Math.abs(n))+(Math.abs(n)===100?' mark':' marks');
 function compare(){
  clearResult();
  let max=0,before=0,after=0;
  const parts=[];
  for(const [i,row] of rows.entries()){
   const out=units(row.max),a=units(row.before),b=units(row.after);
   if(out===null||out===0||a===null||b===null||a>out||b>out){
    result.textContent='Check part '+(i+1)+'. Enter a positive maximum and two marks from zero to that maximum. Leave unknown marks blank and compare after marking.';
    return;
   }
   max+=out;before+=a;after+=b;
   parts.push({out,a,b});
  }
  if(!same.checked||!fresh.checked||same.disabled||fresh.disabled||!panel.contains(same)||!panel.contains(fresh)){
   result.textContent='Compare only if both statements are true. Otherwise keep the attempts separate.';
   return;
  }
  const diff=after-before;
  const pp=Number((100*Math.abs(diff)/max).toFixed(2));
  const amount=pp?String(pp):'less than 0.01';
  const direction=diff===0?'0 percentage points':(diff>0?'up ':'down ')+amount+(pp===1?' percentage point':' percentage points');
  node(result,'p','delta',change(diff)+' · '+direction).className='gain47-value';
  node(result,'p','totals','Before '+marks(before)+'/'+marks(max)+' · After '+marks(after)+'/'+marks(max));
  if(parts.length>1){
   const details=node(result,'ul','breakdown');
   for(const [i,p] of parts.entries())node(details,'li',null,'Part '+(i+1)+' · '+change(p.b-p.a)+' · '+marks(p.b)+'/'+marks(p.out)+' after');
  }
  const gap=parts.reduce((pick,p,i)=>p.out-p.b>parts[pick].out-parts[pick].b?i:pick,0);
  node(result,'p','next',after===max?'Try another unseen question after 24–72 hours.':'Find the first missed marking point in part '+(gap+1)+'. Rewrite from memory, then try a new question after 24–72 hours.');
  node(result,'p',null,'This compares two attempts. It cannot show what caused the change.');
 }
 addRow();
 return dispose;
}

// Private practice tools mounted in the existing paper history panel.
let lastSubject47='biology',retireOwn47=null,comparisonPanel47=null;
function mountChange47(){
 const existing=comparisonPanel47;
 const status=$('history-status');
 if(!ready34()||privateBlocked()||!status?.after){
  retireOwn47?.();retireOwn47=null;
  if(existing){existing.replaceChildren();existing.remove();}
  comparisonPanel47=null;lastSubject47='biology';return;
 }
 let host=existing;
 if(!host?.isConnected){
  host=el('details',undefined,'gain47');host.id='marks47';
  host.append(el('summary','Measure mark change'));
  const inner=el('div');inner.id='results47';host.append(inner);
  const plain=el('details');plain.id='own47';plain.append(el('summary','Compare my own papers · any course'));
  const body=el('div');plain.append(body);host.append(plain);
  status.after(host);comparisonPanel47=host;
  retireOwn47?.();
  retireOwn47=ownPapers47(body,()=>ready34()&&!privateBlocked()&&body.isConnected&&host===comparisonPanel47);
 }
 const inner=host.querySelector('#results47'),owner=sessions34;
 const valid=()=>ready34()&&!privateBlocked()&&!timedRun&&owner===sessions34&&host===comparisonPanel47&&inner.isConnected;
 const sub=select36('marks-subject',['biology','chemistry','physics'].map(k=>[k,M.SUBJECTS[k].name]),lastSubject47);
 sub.autocomplete='off';sub.dataset.gain47='subject';
 const results=el('div');results.id='changes47';results.setAttribute('aria-live','polite');
 const toolbar=el('div',undefined,'gain47-head');
 toolbar.append(el('h3','Marks on a different paper'),field36('Subject',sub));
 inner.replaceChildren(toolbar,el('p','Use one learner’s history at a time. Load the complete history before starting. Each correct MCQ counts as one mark, including guesses.','quiet'),results);
 const reference=s=>s.year+' · '+s.items.map(x=>'Q'+x.number).join(', ');
 const signed=x=>(x>0?'+':'')+Number(x.toFixed(1));
 const when=ms=>cal35Local(ms).replace('T',' ');
 const metric=(row,t)=>{
  const d=el('div',undefined,'gain47-cell');
  d.append(el('small',t+' · '+when(row.start)),el('strong',row.score+' / '+row.n,'gain47-value'),el('span',reference(row.s)),
    el('small',row.secure+' confident correct · '+row.guesses+' guessed'));
  const meter=el('meter');meter.max=row.n;meter.value=row.score;meter.setAttribute('aria-label',t+' MCQ marks');d.append(meter);return d;
 };
 const waiting=el('div');waiting.id='plan47';inner.append(waiting);
 const draw=()=>{
  if(!valid())return;
  lastSubject47=sub.value;results.replaceChildren();waiting.replaceChildren();
  const subject=sub.value;
  const t=pairedMCQ47(owner,proof37,subject,paperMatches47(bundled.papers));
  const summary=el('div',undefined,'gain47-summary');
  summary.dataset.gain47='summary';
  if(t.pairs.length){
   const up=t.pairs.filter(p=>p.diff>0).length,flat=t.pairs.filter(p=>!p.diff).length;
   summary.append(el('strong',up+' higher · '+flat+' unchanged · '+(t.pairs.length-up-flat)+' lower'),
    el('span','One comparison per matched unit in this history.'));
  }else summary.append(el('strong','No matched marks yet'),el('span','Two different years with the same unit, set size and time limit are needed.'));
  results.append(summary);
  for(const pair of t.pairs){
   const {a,b,diff,points}=pair;
   const block=el('article',undefined,'gain47-unit'),grid=el('div',undefined,'gain47-grid');
   grid.append(metric(a,'First'),metric(b,'Later'));
   const change=el('p',signed(diff)+(Math.abs(diff)===1?' mark':' marks')+' · '+signed(points)+' percentage points','gain47-diff');
   change.dataset.trend=diff>0?'up':diff===0?'flat':'down';
   const gap=Math.floor(pair.hours*60);
   const worry=b.guesses?'Recheck the guessed answers without cues.':diff<=0?'Locate the first lost point and repair it before another set.':'Check the result on another fresh set after a delay.';
   if(Math.min(a.s.year,b.s.year)<2019)block.append(el('small','Historical practice · check the syllabus before using these results.'));
   block.append(el('h4',a.unit),grid,change,el('p',a.minutes+' min limit per set · '+Math.floor(gap/60)+' h '+gap%60+' min from earlier save to later start. '+worry,'quiet'));
   results.append(block);
  }
  const why=el('details');why.dataset.gain47='coverage';
  why.append(el('summary',t.counts.eligible+' of '+t.counts.sessions+' Paper I sessions eligible · How this works'));
  why.append(el('p','We use only recorded answers from single-unit sets, first seen in this history, with a timed closed-book declaration and a checked key for every response. Confident correct means an unguessed correct answer at medium or high confidence. Each unit uses its latest match with the earliest compatible set. Earlier saves must precede later starts. Dates use Sri Lanka time.'));
  why.append(el('p','An eligible set can still lack a match. Older files have no planned question count. Check that you recorded every planned question. Different difficulty, unfinished sets or prior exposure outside this history can affect results. These are self-marked observations. They cannot establish cause, whole-paper grades or delayed retest credit.'));
  for(const [reason,count] of t.exclusions)why.append(el('p',reason+' · '+count,'gain47-note'));
  results.append(why);
  const prompt=el('div',undefined,'gain47-prompt');
  waiting.append(prompt);
  const first=measurementOptions47(bundled.papers,subject,owner,offered36,null);
  const baseList=t.eligible.filter(a=>a.n<=20).slice().reverse();
  const sources=select36('comparison-source',[['new','Start a new baseline'],...baseList.map((a,i)=>[String(i),a.unit+' · '+when(a.start)+' · '+a.s.year+' · '+a.n+' MCQs'])],baseList.length?'0':'new');
  sources.dataset.gain47='source';
  const place=el('div');
  prompt.append(el('h4','Build a matched set'),field36('First set to compare',sources),place);
  let activePlan=0;
  const plan=()=>{
   const base=sources.value==='new'?null:baseList[Number(sources.value)];
   const list=base?measurementOptions47(bundled.papers,subject,owner,offered36,base):first;
   const serial=++activePlan;place.replaceChildren();
   if(!list.length){
    place.append(el('p','No unused compatible set is available for this choice. Try another baseline or compare your own papers below.','quiet'));return;
   }
   const pick=select36('mark-unit',list.map((a,i)=>[String(i),a.unit]),'0');
   pick.dataset.gain47='unit';
   if(!base)place.append(field36('Unit',pick));
   const title=el('p'),hint=el('p',undefined,'quiet'),fresh=el('input');
   fresh.type='checkbox';fresh.autocomplete='off';fresh.dataset.gain47='fresh';
   const label=field36('I have the matching paper ready. These questions are new to me and I will work without help.',fresh);label.className='p36-check';
   const go=button36(base?'Start matched set':'Start first set','mark-start');
   go.dataset.gain47='start';go.disabled=true;
   const reset=()=>{
    const row=list[Number(pick.value)];fresh.checked=false;go.disabled=true;
    title.textContent=row.p.examYear+' · '+row.unit+' · '+row.minutes+' min · '+row.numbers.map(n=>'Q'+n).join(', ');
    hint.textContent=(base?'Compare with '+reference(base.s)+'. ':'A second year is available ('+row.otherYear+'). ')+
    (row.p.examYear<2019||row.otherYear<2019||base?.s.year<2019?'Historical practice. Check syllabus and format before comparing with current work. ':'')+
    'Check the edition and difficulty. During the timer, select closed book for each unaided answer. After marking, confirm the key, save the snapshot and keep the download.';
   };
   pick.addEventListener('change',reset);reset();
   fresh.addEventListener('change',()=>{go.disabled=!fresh.checked;});
   place.append(title,hint,label,go);
   go.addEventListener('click',()=>{
    if(!valid()||!go.isConnected||serial!==activePlan||!fresh.checked||go.disabled)return;
    const selected=list[Number(pick.value)];
    const recent=measurementOptions47(bundled.papers,subject,owner,offered36,base);
    if(!recent.some(row=>row.p===selected.p&&row.numbers.join()===selected.numbers.join()&&row.minutes===selected.minutes)){draw();return;}
    try{
     const {p:paper,numbers,minutes}=selected;
     const filters={subject,medium:paper.medium,syllabus:paper.syllabus,from:paper.examYear,to:paper.examYear,reviewedOnly:false};
     const settings={unit:null,review:'any',count:numbers.length,minutes};
     const packet=M.practicePacket(active,filters,settings,paper.id,numbers);
     if(packet.questions.map(q=>q.number).join()!==numbers.join())throw Error('Wrong set');
     startRun({paper,dataset:active,retestFilters:filters,choice:{settings,numbers},focused34:true,compare47:true},packet);
     if(timedRun?.view.compare47){
      for(const n of numbers)offered36.add(transferKey36(paper,n));
      fresh.checked=false;go.disabled=true;
      hint.textContent='Set opened. Save your marked snapshot and keep its file. To prepare another set, update the selection.';
     }
    }catch{hint.textContent='This set could not be opened. Check the edition and try a different unit.';}
   });
  };
  sources.addEventListener('change',()=>{if(valid())plan();});plan();
 };
 sub.addEventListener('change',draw);
 host.ontoggle=()=>{if(host.open&&valid())draw();};
 if(host.open&&valid())draw();
}

function prepare37(run){
 const paper=run.view.paper;
 if(!ready34()||paper.medium!=='English'||paper.examYear>=2026)return;
 const seen=new Set();
 for(const s of sessions34)if(s.paper===paper.id)for(const i of s.items)if(flagged37(i))seen.add(i.number);
 run.watch37=!!run.view?.compare47||run.questions.some(q=>seen.has(q.number))||!!run.phase;
 run.input37=new Map();
}
function prompt37(run){
 clearEntry37();
 if(!run.watch37)return;
 const n=run.questions[run.entries.length].number,slot=$('aid37');
 const use=select36('aid37',[['unknown','Not recorded'],['own','Closed book · no hints'],['help','Used notes or help']],run.input37.get(n)||'unknown');
 use.addEventListener('change',()=>{
  if(timedRun!==run||run.done||!slot.contains(use)||!ready34()||!updateClock(run))return;
  if(['own','help','unknown'].includes(use.value))run.input37.set(n,use.value);
 });
 slot.hidden=false;slot.append(field36('Q'+n+' · How did you answer?',use),
  el('p','Choose before recording the answer. Only an unaided answer can count towards a closed-book retest.','quiet'));
}
function showKeys37(run){
 const box=$('keys37');box.replaceChildren();box.hidden=true;
 if(!run.watch37||!run.done||!ready34())return;
 if(run.view?.compare47&&run.entries.length!==run.questions.length){box.hidden=false;box.append(el('p','Partial set · '+run.entries.length+' of '+run.questions.length+' answers recorded. Save these for practice. Mark comparison needs a completed set.','gain47-note'));return;}
 box.hidden=false;
 box.append(el('h3',run.view?.compare47?'Check every MCQ mark':'Check your retest evidence'),el('p','Check each recorded mark against the matching scheme. The timed declaration is locked. A guessed or assisted answer stays separate.','quiet'));
 const group=el('div',undefined,'p37-rows');
 for(const [j,entry] of run.entries.entries()){
  const q=run.questions[j],row=el('div',undefined,'p37-line');
  const check=el('input');check.type='checkbox';check.dataset.key37=String(q.number);
  check.checked=!!entry.key37;check.disabled=entry.state==='blank'||entry.mark==='unmarked'||!!run.snapshot36;
  const state=entry.state==='blank'?'Blank':entry.state==='guessed'?'Guessed':entry.aid37==='own'?'Closed book':entry.aid37==='help'?'Used help':'Aid unknown';
  const label=field36('Checked the scheme',check);label.className='p36-check';
  row.append(el('strong','Q'+q.number+' · '+state),el('span',entry.mark+' · '+entry.confidence+' confidence','quiet'),label);
  check.addEventListener('change',()=>{
   if(!check.isConnected||check.disabled||!runValid(run)||!ready34()||!run.done||run.snapshot36)return;
   entry.key37=check.checked;
  });
  group.append(row);
 }
 box.append(group,el('p',run.snapshot36?'The saved evidence is frozen. Later changes belong to your current review only.':'Save the session to keep this evidence. The older history format cannot carry these fields.','quiet'));
}
function receiptReport37(run){
 if(!run.watch37)return [];
 const lines=['## Timed retest evidence','','Self-reported at the time of the response. A checked key confirms the marking step only.',''];
 for(const [j,e] of run.entries.entries())lines.push('Q'+run.questions[j].number+' · '+(e.state==='blank'?'blank':e.aid37==='own'?'closed book':e.aid37==='help'?'used help':'aid unknown')+' · '+(e.key37?'key checked':'key unconfirmed')+' · '+Math.round(stepSeconds(run,j))+' seconds','');
 return lines;
}
function commit37(rows,added){
 // Validate the entire input against a proposed snapshot. No writes until both parts agree.
 const staged=stageHistory37(rows);
 const next=add37(proof37,staged,added,new Set(rows.map(s=>s.id)));
 const out=envelope37(staged,next);
 if(new Blob([JSON.stringify(out)]).size>7500000)throw Error('History export too large');
 sessions34=staged;proof37=next;
}
function backup37(){
 if(!ready34()||!sessions34.length)return;
 if(!proof37.size)return backup34();
 download('private-retest-history.json',JSON.stringify(envelope37(sessions34,proof37)));
}
function reviewTrail37(host,data){
 const root=el('details',undefined,'p37-trail');
 root.append(el('summary','Retest evidence · '+data.confirmed+' confirmed · '+data.unknown+' without timing evidence'));
 root.append(el('p','Confirmed means a correct, non-guessed answer with medium or high confidence, a closed-book declaration before submitting and a checked scheme. The set must start at least 24 hours after saving the repair and the answer must arrive within 72 hours. Recording a correct answer with help restarts the delay for that question. Late marking cannot make an early answer count.','quiet'));
 root.append(el('p','Only checks with both records in the selected period appear here. Older files have marks only. Their original scheduling is preserved. Self-reports are not independently verified.','quiet'));
 if(!data.events.length)root.append(el('p','No saved repeat of a repaired question in this period.'));
 const caption={
  confirmed:'Correct · closed book and checked',help:'Help used · try without notes',unknown:'Aid undeclared · retry closed book',key:'Key unchecked · verify before saving the next attempt',legacy:'Result only · independence unknown',
  missed:'Missed · repair the first wrong step',blank:'No answer',guess:'Guessed · explain without cues',uncertain:'Confidence low or unknown',unmarked:'Not marked'
 };
 const timing={legacy:'Timing unknown',early:'Early practice',late:'Outside 72 h',overlap:'Started before repair',window:'24–72 h'};
 const area=el('div',undefined,'p37-rows'),more=button36('More retests','more-retests');
 let n=0;
 function next(){
  for(const v of data.events.slice(n,n+6)){
   const row=el('div',undefined,'p37-record'),desc=el('div');
   const time=t=>cal35Local(t).replace('T',' ');
   const has=proof37.has(v.s.id);
   row.dataset.result=v.passed?'met':has?'open':'legacy';
   desc.append(el('strong',ref36(v.s,v.i.number)),el('p',caption[v.reason]),el('p',(v.afterHelp?'Help recorded ':'Repair saved ')+time(Date.parse(v.from.at))+' · '+(has?'Answer recorded ':'Result saved ')+time(v.end)+' · Sri Lanka','quiet'));
   const badge=el('span',has?timing[v.timing]:timing.legacy,'p36-badge');
   row.append(badge,desc);
   if(v.slow)desc.append(el('p','Above the equal time share for this set. Check your working speed.','quiet'));
   area.append(row);
  }
  n+=6;more.hidden=n>=data.events.length;
 }
 next();more.addEventListener('click',()=>{if(more.isConnected&&ready34())next();});
 root.append(area,more);host.append(root);
}
// End Stage 37 UI

function clearPoints36(run){
 ++revision36;
 if(run?.modal36?.open)run.modal36.close();
 if(run?.points36)run.points36.clear();
 const slot=$('points36');
 slot.replaceChildren();slot.hidden=true;
}
function renderPoints36(run){
 const slot=$('points36');slot.replaceChildren();slot.hidden=true;
 if(!run.done||!ready34()||!run.entries.length||run.view.paper.medium!=='English'||run.view.paper.examYear>2025)return;
 const notesByNumber=run.points36=new Map();
 const pane=el('details',undefined,'p36'),body=el('div'),report=el('p',undefined,'p36-summary'),notice=el('p',undefined,'quiet');
 const activeNow=()=>run===timedRun&&run.done&&runValid(run)&&ready34()&&pane.parentNode===slot;
 const choose=select36('number',run.entries.map((e,i)=>[String(run.questions[i].number),'Q'+run.questions[i].number+' · '+e.state]),String(run.questions[0].number));
 const save=button36('Download private points','points-out');
 const status=el('p',undefined,'quiet');status.setAttribute('role','status');
 const numberLabel=field36('Printed question',choose);
 const top=el('div',undefined,'p36-toolbar');
 top.append(numberLabel,report);
 pane.append(el('summary','Mark individual points and practise a rewrite'),
  el('p','After marking, enter only the points you checked. Give each independently awarded point its own row. No score is inferred from similar wording.','quiet'),top,body,
  el('p','These private notes stay out of history and calendar files. Save the session first to download a matching points file, or keep your work in the private Markdown review.','quiet'),save,notice,status);
 slot.append(pane);slot.hidden=false;
 function refresh(){
  const notes=notesByNumber.get(Number(choose.value));
  report.textContent=notes?pointLine36(notes):'No points entered yet.';
  const enabled=Boolean(run.snapshot36&&[...notesByNumber.values()].some(n=>n.source||review36(n).entered));
  save.disabled=!enabled;
  notice.textContent=run.snapshot36?'The points file includes your saved session details and written responses. Keep both files private.':'The original marks in the timed set stay separate. Save the session before downloading points.';
 }
 run.refresh36=refresh;
 function show(){
  if(!activeNow())return;
  body.replaceChildren();status.textContent='';
  const number=Number(choose.value);
  if(!run.entries.some((_,i)=>run.questions[i].number===number))return;
  const notes=notesByNumber.get(number)||{number,source:'',checked:false,rows:[point36()]};
  if(!notesByNumber.has(number))notesByNumber.set(number,notes);
  const current=()=>activeNow()&&Number(choose.value)===number&&source.isConnected!==false;
  const source=text36('source',notes.source,160,false);source.placeholder='Year, part, page and subquestion';
  const verify=el('input');verify.type='checkbox';verify.dataset.field36='verify';verify.checked=notes.checked;verify.disabled=!notes.source.trim();
  const confirm=field36('I matched this question to this scheme',verify);confirm.className='p36-check';
  const cards=el('div',undefined,'p36-cards'),add=button36('Add marking point','point-add');
  const invalidate=r=>{r.retry='open';};
  source.addEventListener('input',()=>{
   if(!current())return;
   notes.source=source.value;notes.checked=verify.checked=false;verify.disabled=!source.value.trim();
   notes.rows.forEach(invalidate);renderCards();refresh();
  });
  verify.addEventListener('change',()=>{
   if(!current())return;
   notes.checked=verify.checked&&Boolean(notes.source.trim());
   if(!notes.checked)notes.rows.forEach(invalidate);
   renderCards();refresh();
  });
  function renderCards(){
   cards.replaceChildren();
   notes.rows.forEach((r,index)=>{
    const card=el('section',undefined,'p36-card');
    const valid=()=>current()&&card.parentNode===cards;
    const name=el('strong','Point '+(index+1)),words=el('p',undefined,'quiet'),resultNote=el('p',undefined,'p36-verdict');
    const phrase=text36('phrase',r.phrase),written=text36('written',r.written);
    const weight=text36('weight',r.weight,6,false);weight.inputMode='decimal';weight.placeholder='e.g. 1';
    const cause=select36('cause',causes36,r.cause);
    const result=select36('result',[['open','Unresolved'],['met','Awarded'],['lost','Missed']],r.result);
    const rewrite=button36(r.rewrite?'Retry without notes':'Rewrite without notes','rewrite');
    const textPair=el('div',undefined,'p36-pair'),marks=el('div',undefined,'p36-marks');
    textPair.append(field36('Required wording from your scheme',phrase),field36('What you actually wrote',written));
    marks.append(field36('Available marks',weight),field36('Your verdict',result),field36('First cause',cause));
    const feedback=()=>{
     if(!valid())return;
     const missing=compareWords36(r.phrase,r.written);
     words.textContent=r.phrase.trim()&&r.written.trim()?(missing.length?'Check these exact terms · '+missing.slice(0,12).join(' · '):'All terms appear. Check meaning, order and qualifiers yourself.'):'Compare the precise clause, direction and condition. A wording difference alone does not cost a mark.';
     const why=!notes.checked?'Confirm the source before counting marks.':!r.phrase.trim()?'Enter the required wording.':weight36(r.weight)===null?'Enter a positive mark value up to 100 with at most two decimals.':r.result==='met'&&!r.written.trim()?'Cite the words that earned this point.':r.result==='open'?'Leave this point unresolved until you can check it.':'';
     resultNote.textContent=why||(r.result==='lost'?'Missed · '+(r.retry==='met'?'Rewrite met this point on self-check':r.retry==='lost'?'Rewrite still needs repair':'Try an unaided rewrite'):'Awarded on self-check');
     rewrite.disabled=!!why||r.result!=='lost';
     refresh();
    };
    for(const [key,field] of Object.entries({phrase,written,weight,result,cause})){
     field.addEventListener(key==='result'||key==='cause'?'change':'input',()=>{
      if(!valid())return;
      if(r[key]!==field.value&&key!=='cause')invalidate(r);
      r[key]=field.value;status.textContent='';feedback();
     });
    }
    rewrite.addEventListener('click',()=>{
     if(!valid()||rewrite.disabled||run.modal36?.open)return;
     const modal=el('dialog',undefined,'p36-modal p36'),draft=text36('rewrite',''),compare=button36('Compare with the point','compare'),back=button36('Back to review','back'),resultBox=el('div');
     run.modal36=modal;
     modal.setAttribute('aria-label','Closed-book rewrite');
     modal.append(el('h3','Q'+number+' · Point '+(index+1)),el('p','Without looking back, write the missing clause. Leave it blank if you cannot recall it.'),field36('Your rewrite',draft),compare,resultBox,back);
     compare.disabled=true;card.append(modal);
     const live=()=>valid()&&run.modal36===modal&&modal.open;
     const cleanup=()=>{draft.value='';modal.replaceChildren();modal.remove();if(run.modal36===modal)run.modal36=null;};
     draft.addEventListener('input',()=>{compare.disabled=!draft.value.trim();});
     compare.addEventListener('click',()=>{
      if(!live()||!draft.value.trim()||draft.readOnly)return;
      draft.readOnly=true;compare.disabled=true;
      resultBox.append(el('strong','Check against the exact wording'),el('p',r.phrase),el('p','Did you earn this point without help?'));
      for(const [value,caption] of [['met','Yes, on my own'],['lost','Still missing or unsure']]){
       const b=button36(caption,'retry-'+value);resultBox.append(b);
       b.addEventListener('click',()=>{
        if(!live())return;
        r.retry=value;r.rewrite=draft.value;rewrite.textContent='Retry without notes';status.textContent='Rewrite recorded separately from the original mark.';
        modal.close();feedback();
       });
      }
      resultBox.querySelector('button').focus();
     });
     back.addEventListener('click',()=>{if(live())modal.close();});
     modal.addEventListener('close',cleanup,{once:true});
     modal.showModal();draft.focus();
    });
    card.append(name,textPair,words,marks,resultNote,rewrite);cards.append(card);feedback();
   });
   add.disabled=notes.rows.length>=20;
  }
  add.addEventListener('click',()=>{
   if(!current()||notes.rows.length>=20)return;
   notes.rows.push(point36());renderCards();cards.lastElementChild.querySelector('textarea').focus();
  });
  body.append(field36('Scheme reference',source),confirm,cards,add);
  renderCards();refresh();
 }
 run.invalidatePoint36=number=>{
  if(!activeNow())return;
  const notes=notesByNumber.get(number);
  if(!notes)return;
  notes.checked=false;
  for(const r of notes.rows)r.retry='open';
  if(Number(choose.value)===number)show();
  refresh();
  status.textContent='Q'+number+' changed. The original words are preserved. Recheck its scheme and any rewrite. A saved session stays unchanged.';
 };
 save.addEventListener('click',()=>{
  if(!activeNow()||save.disabled||!run.snapshot36)return;
  const s=run.snapshot36;
  if(!sessions34.includes(s))return;
  const questions=[...notesByNumber.values()].filter(n=>n.source||review36(n).entered);
  const file={schema:'private-points-1',snapshot:JSON.stringify(s),questions};
  try{
   validateNotes36(file,s);
   const payload=JSON.stringify(file);
   if(new Blob([payload]).size>4500000)throw Error();
   download('private-paper-points.json',payload,'application/json');
   status.textContent='Private download requested. Keep it with the matching history file.';
  }catch{status.textContent='The point review could not be saved. Keep this review open and use the private Markdown download.';}
 });
 choose.addEventListener('change',show);
 pane.addEventListener('toggle',()=>{if(pane.open&&!body.firstChild)show();});
 refresh();
}


function drawNotes36(host,focusId,number){
 host.replaceChildren();
 const available=sessions34.filter(s=>imported36.has(s.id)).reverse();
 if(!available.length)return;
 const choose=select36('notes',available.map(s=>[s.id,s.subject+' '+s.year+' · '+parts36(s)+' · '+cal35Local(Date.parse(s.at)).replace('T',' ')]),focusId||available[0].id);
 const result=el('div',undefined,'p36-notes');
 host.append(field36('Loaded point reviews',choose),result);
 function inspect(){
  if(!ready34()||!host.isConnected)return;
  result.replaceChildren();
  const questions=imported36.get(choose.value);
  if(!questions)return;
  for(const n of questions){
   const row=el('details');row.append(el('summary','Q'+n.number+' · '+pointLine36(n)),el('p','Source · '+(n.source||'Unconfirmed')));
   n.rows.forEach((r,i)=>{
    row.append(el('strong','Point '+(i+1)+' · '+r.result+' · '+(r.weight||'Weight unknown')),el('p','Scheme · '+(r.phrase||'Not entered')),el('p','Original · '+(r.written||'No evidence entered')));
    if(r.cause)row.append(el('p','Cause · '+causes36.find(a=>a[0]===r.cause)[1]));
    if(r.rewrite)row.append(el('p','Rewrite · '+r.rewrite+' · '+r.retry));
   });
   result.append(row);if(n.number===number){row.open=true;row.querySelector("summary").focus();}
  }
 }
 choose.addEventListener('change',()=>{number=null;inspect();});inspect();
}
function clear36(){
 clearProof37();
 imported36.clear();offered36.clear();revision36++;
 $('points-input36').value='';
 for(const id of ['points-state36','points-confirm36','notes36','insight36'])$(id).replaceChildren();
}
$('points-input36').addEventListener('change',async()=>{
 const f=$('points-input36').files?.[0],scope=++revision36,stamp=epoch34,owner=sessions34;
 const valid=()=>owner===sessions34&&scope===revision36&&stamp===epoch34&&ready34()&&!timedRun;
 const hint=$('points-state36'),confirm=$('points-confirm36');
 $('points-input36').value='';confirm.replaceChildren();
 if(!valid()||!f)return;
 const fail=()=>{hint.textContent='Review unchanged. Conflicting, unsupported and oversized copies are refused. Keep your original.';};
 hint.textContent='Checking this review…';
 try{
  if(f.size>4500000)throw Error();
  const text=await f.text();
  if(!valid())return;
  const raw=JSON.parse(text);
  if(typeof raw.snapshot!=='string'||raw.snapshot.length>250000)throw Error();
  const s=check34(JSON.parse(raw.snapshot));
  const notes=validateNotes36(raw,s),existing=owner.find(x=>x.id===s.id);
  if(existing&&JSON.stringify(existing)!==raw.snapshot)throw Error();
  const old=imported36.get(s.id);
  if(old&&JSON.stringify(old)!==JSON.stringify(notes))throw Error();
  if(!old){
   let size=text.length;
   for(const previous of imported36.values())size+=JSON.stringify(previous).length;
   if(size>8000000)throw Error();
  }
  if(!existing){
   const restore=button36('Restore this session and its notes','restore'),cancel=button36('Cancel','cancel');
   hint.textContent='This file includes a saved session missing from this tab. '+M.SUBJECTS[s.subject].name+' '+s.year+' · Paper '+parts36(s)+' · '+cal35Local(Date.parse(s.at)).replace('T',' ')+' · '+s.items.length+' recorded. Restore only if this is your own work.';
   const permitted=()=>valid()&&restore.parentNode===confirm&&confirm.isConnected;
   cancel.addEventListener('click',()=>{
    if(!permitted())return;
    confirm.replaceChildren();hint.textContent='Cancelled. No session or notes added.';
    $('points-input36').focus();
   });
   restore.addEventListener('click',()=>{
    if(!permitted())return;
    try{
     merge34([s]);
    }catch{confirm.replaceChildren();fail();return;}
    imported36.set(s.id,notes);
    render34();drawNotes36($('notes36'),s.id);
    hint.textContent='Restored one session and its private notes in this tab. Keep the original file.';
   });
   confirm.append(restore,cancel);return;
  }
  if(!old)imported36.set(s.id,notes);
  drawNotes36($('notes36'),s.id);insights36();
  hint.textContent=old?'Identical review already loaded.':'Private point review opened. History and marks are unchanged.';
 }catch{
  if(valid())fail();
 }
});
function jumps36(on){
 if(typeof physicsView38==='function')physicsView38();
 const bar=$('practice-jumps36');
 if(!bar)return;
 bar.replaceChildren();bar.hidden=!on;
 if(!on)return;
 const show=(id,label,focus,action)=>{
  const b=button36(label,action);
  b.addEventListener('click',()=>{
   const target=$(id);
   if(!ready34()||timedRun||bar.hidden||b.parentNode!==bar||target.hidden)return;
   if(id==='history34'||id==='physics38')target.querySelector('details').open=true;
   const f=action==='due'?$('history-queue'):focus?$(focus):target;
   if(!focus)f.tabIndex=-1;
   f.focus({preventScroll:true});(action==='due'?f:target).scrollIntoView({block:'start'});
  });
  bar.append(b);
 };
 if(!$('shelf34').hidden)show('shelf34','Choose a paper',null,'desk');
 if($('physics38')&&!$('physics38').hidden)show('physics38','Physics · Paper II',null,'guide38');
 show('history34',sessions34.length?'Review saved work':'Load saved work',sessions34.length?null:'history-input','history');
 if($('history-status')?.after){const gain=button36('Measure mark change','marks47');gain.addEventListener('click',()=>{if(!ready34()||timedRun||gain.parentNode!==bar||!comparisonPanel47)return;const box=comparisonPanel47;$('history34').querySelector('details').open=true;box.open=true;box.querySelector('summary').focus({preventScroll:true});box.scrollIntoView({block:'start'});});bar.append(gain);}
 if(sessions34.length){
  const queue=retestQueue34(sessions34,Date.now());
  const due=queue.rows.filter(x=>x.label==='Due now'||x.label==='Overdue').reduce((n,r)=>n+r.numbers.length,0);
  if(due)show('history34',due+(due===1?' question due':' questions due'),null,'due');
 }
}
function transfer36(host,s,item,allowed){
 host.replaceChildren();
 const valid=()=>allowed()&&host.isConnected!==false&&!timedRun;
 const source=bundled.papers.find(p=>p.id===s.paper);
 const hint=el('p',undefined,'quiet');host.append(hint);
 if(!source||!item.unit||parts36(s)!=='I'||!item.repaired){
  hint.textContent='Transfer needs a confirmed repair and a mapped Paper I question with an agreed unit. A desk entry alone cannot supply a unit.';return;
 }
 const getPaper=id=>bundled.papers.find(p=>p.id===id);
 const candidates=M.crossYearChoices(bundled.papers,source,item.number,{review:'any',reviewedOnly:false,wider:false});
 const fresh=()=>unseen36(s,item.number,sessions34,candidates,getPaper,unit34,offered36);
 const options=fresh();
 if(!options.length){hint.textContent='No unused match in a comparable sitting. Keep this skill open.';return;}
 const groups=transferGroups36(options,getPaper);
 const year=select36('target-year',groups.map(({p,candidates})=>[p.id,p.examYear+' · '+p.sitting+' · '+candidates.length+' available']),groups[0].p.id);
 const size=select36('target-count',[],''),ack=el('input'),refs=el('p'),start=button36('Start transfer','start-transfer');
 ack.type='checkbox';ack.dataset.field36='fresh';
 const field=field36('I have not seen or reserved these questions. I will check the principle after answering.',ack);field.className='p36-check';
 const inputs=el('div',undefined,'p36-pair');
 inputs.append(field36('Different year',year),field36('Set size',size));
 host.append(inputs,refs,field,start);
 hint.textContent='Original '+ref36(s,item.number)+' · '+item.unit+'. The unit label is provisional. The search excludes known attempts and earlier launches in this tab. Confirm freshness yourself.';
 const current=()=>groups.find(g=>g.p.id===year.value)?.candidates||[];
 const selection=()=>current().slice(0,Number(size.value));
 const preview=()=>{
  ack.checked=false;start.disabled=true;
  const group=selection();
  refs.textContent=group.map(c=>'Q'+c.number).join(' · ')+' · '+group.length+(group.length===1?' question · ':' questions · ')+Math.max(5,2*group.length)+' min';
 };
 const refresh=()=>{
  const count=Math.min(3,current().length);
  size.replaceChildren(...Array.from({length:count},(_,i)=>new Option(String(i+1),String(i+1))));
  size.value='1';preview();
 };
 year.addEventListener('change',refresh);size.addEventListener('change',preview);refresh();
 ack.addEventListener('change',()=>{start.disabled=!ack.checked;});
 start.addEventListener('click',()=>{
  if(!valid()||!ack.checked||start.parentNode!==host)return;
  const choices=selection(),check=fresh();
  if(!choices.length||choices.length>3||choices.some(x=>x.paperId!==choices[0].paperId||!check.includes(x))){
   hint.textContent='The available set changed. Choose a fresh set again.';start.disabled=true;return;
  }
  try{
   const numbers=choices.map(x=>x.number).sort((a,b)=>a-b),minutes=Math.max(5,2*numbers.length);
   const {paper,filters,settings,packet}=retestSource({schema:retestSchema,paperId:choices[0].paperId,numbers,minutes,repairedAt:Date.parse(s.at)});
   startRun({paper,dataset:active,retestFilters:filters,choice:{settings,numbers},focused34:true,origin36:ref36(s,item.number)},packet);
   if(timedRun?.view.origin36){
    for(const n of numbers)offered36.add(transferKey36(paper,n));
    host.replaceChildren(el('p','Set started. Save its result after marking to keep the references in your history.','quiet'));
   }
  }catch{hint.textContent='This reference could not be prepared. Check the paper and edition.';}
 });
}
function insights36(){
 const box=$('insight36'),owner=sessions34;
 box.replaceChildren();
 if(!owner.length||!ready34())return;
 const panel=el('section',undefined,'p36 p36-board');
 const valid=()=>owner===sessions34&&ready34()&&panel.parentNode===box&&panel.isConnected!==false;
 const subjects=[...new Set(owner.slice().reverse().map(s=>s.subject))];
 const subject=select36('subject',subjects.map(k=>[k,M.SUBJECTS[k].name]),subjects[0]);
 const period=select36('period',[['0','All sessions'],['7','Last 7 days'],['30','Last 30 days']], '0');
 const header=el('div',undefined,'p36-toolbar'),filters=el('div',undefined,'p36-pair');
 const view=el('div'),kicker=el('span','PRIVATE  /  PRACTICE','p36-kicker');
 filters.append(field36('Subject',subject),field36('Analysis period',period));
 header.append(el('h3','What to practise next'),filters);
 panel.append(kicker,header,view);box.append(panel);
 const jump=el('div',undefined,'p36-shortcuts');
 for(const [id,caption] of [['history-queue','Retest queue'],['history-calendar','Plan a retest'],['points-store36','Point reviews'],['history-data','All results']]){
  const link=button36(caption,'jump-'+id);
  link.addEventListener('click',()=>{
   if(!valid()||timedRun||!link.isConnected)return;
   const target=$(id);if(id==='points-store36')target.open=true;
   target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
  });
  jump.append(link);
 }
 panel.insertBefore(jump,view);
 const label=b=>b[0].toUpperCase()+b.slice(1);
 const rate=(n,d)=>d?n+'/'+d+' · '+Math.round(100*n/d)+'%':'No marks';
 const when=t=>cal35Local(t).replace('T',' ');
 function render(){
  if(!valid())return;
  view.replaceChildren();
  const now=Date.now(),sub=subject.value,since=period.value==='0'?0:now-Number(period.value)*86400000;
  const stats=historyGrid36(owner,sub,since);
  const delayed=delayed36(owner,sub,since);
  const queue=retestQueue34(owner,now),priority=next36(owner,queue,sub);
  const focus=el('div',undefined,'p36-focus'),next=priority[0],tf=el('div',undefined,'p36-transfer');
  const current=()=>valid()&&focus.parentNode===view&&!timedRun;
  const actions=(parent,s,i,canRepeat)=>{
   if(canRepeat){
    const go=button36('Prepare Q'+i.number,'repeat');
    go.addEventListener('click',()=>{if(current()&&go.isConnected)practice34(s,[i.number]);});
    parent.append(go);
   }
   if(i.repaired&&i.unit&&parts36(s)==='I'){
    const other=button36('Find a fresh year','transfer');
    other.addEventListener('click',()=>{if(current()&&other.isConnected){transfer36(tf,s,i,current);tf.tabIndex=-1;tf.focus();}});
    parent.append(other);
   }
  };
  if(next){
   const {s,item,label:status,high,repeat}=next;
   const reset=queue.rows.some(r=>r.afterHelp&&r.session===s&&r.numbers.includes(item.number));
   const reasons=[reset?'Delay restarted after help':'',high?'Missed with high confidence':'',repeat>1?'Same unit and error family in '+repeat+' sessions':'',item.unit||'Unit unassigned'].filter(Boolean);
   focus.append(el('span',status,'p36-badge'),el('h4',ref36(s,item.number)),el('p',reasons.join(' · '),'quiet'));
   const family=repairFamilies.find(v=>v[0]===item.family);
   const cue=next.unmarked?'Confirm the mark before judging the repair.':status==='Upcoming'?'Leave the original closed until '+when(next.deadline-48*3600000)+'.':status==='Repair first'?(family?.[2]||'Find the first lost marking point. Repair it before starting the delay.'):status==='Check marking'?'Check this response against the correct edition.':'Write a new solution without looking at your previous answer.';
   focus.append(el('p',cue));
   if(status==='Due now')focus.append(el('strong','Window closes '+when(next.deadline)+' · Sri Lanka'));
   actions(focus,s,item,!next.unmarked&&!['Upcoming','Check marking'].includes(status));
  }else focus.append(el('strong','No outstanding checks in this subject.'),el('p','Use a different paper for the next timed attempt.'));
  view.append(focus,tf,el('p','Due checks come first across all saved sessions. The period filters the evidence below.','quiet'));
  if(!stats.cols.length){view.append(el('p','No saved attempts during this period. Choose a wider range.'));return;}
  const breakdown=patterns36(owner,imported36,sub,since);
  if(breakdown.sources){
   const causes=el('details',undefined,'p36-causes');
   const known=breakdown.rows.filter(r=>r.code!=='unknown'&&r.code!=='other'&&r.sessions.size>1);
   causes.append(el('summary','Marking-point losses · '+known.length+' recurring '+(known.length===1?'cause':'causes')),
     el('p','Based on '+breakdown.sources+' private reviews in this period. Only points with confirmed sources and valid weights count. A recurring cause spans at least two different sessions. These are excerpts, not a paper score.','quiet'));
   if(!breakdown.rows.length)causes.append(el('p','No checked marking-point losses in these reviews.'));
   const guidance={
    term:'Name the precise scientific term before you write the sentence.',
    qualifier:'Underline the condition or limit. Include it in the first sentence of your next answer.',
    sequence:'Draw the direction and sequence from memory before writing prose.',
    reason:'Name the cause, the intermediate step and the result.',
    calculation:'Check the substitution, sign and final unit independently.',
    omission:'Count the distinct points the question asks for before you stop.'
   };
   for(const r of breakdown.rows){
    const title=causes36.find(([k])=>k===r.code)?.[1]||'Unclassified';
    const wrap=el('div',undefined,'p36-cause');
    wrap.append(el('strong',title+' · '+r.loss/100+' marks across '+r.sessions.size+' '+(r.sessions.size===1?'session':'sessions')),
     el('p',r.points+' missed · '+r.passed+' rewrites met · '+(r.rewritten-r.passed)+' still missed · '+(r.points-r.rewritten)+' awaiting rewrite','quiet'),
     el('p',guidance[r.code]||'Recheck each point before assigning a cause.'));
    const refs=[...r.refs.values()].sort((a,b)=>Date.parse(b.s.at)-Date.parse(a.s.at));
    const list=el('details');list.append(el('summary','Review '+refs.length+' question '+(refs.length===1?'reference':'references')));
    const items=el('div'),more=button36('More references','more-refs');
    let start=0;
    function showRefs(){
     for(const {s,item} of refs.slice(start,start+6)){
      const link=button36(ref36(s,item.number)+' · '+when(Date.parse(s.at)),'show-note');
      link.addEventListener('click',()=>{
       if(!current()||!link.isConnected)return;
       $('points-store36').open=true;drawNotes36($('notes36'),s.id,item.number);
      });
      items.append(link);
     }
     start+=6;more.hidden=start>=refs.length;
    }
    more.addEventListener('click',showRefs);showRefs();
    list.append(items,more);wrap.append(list);causes.append(wrap);
   }
   view.append(causes);
  }
  const band=stats.bands.get('high');
  const kpis=el('div',undefined,'p36-kpis');
  const checks=results37(owner,proof37,sub,since,now);
  for(const [title,value,hint] of [
   ['High-confidence misses',band?.attempted?(band.attempted-band.right)+' / '+band.attempted:'—','Excludes guesses'],
   ['Correct on a guess',[...stats.bands.values()].reduce((n,b)=>n+b.lucky,0),'Keep these under review'],
   ['Closed-book retests',checks.onTime?checks.confirmed+' / '+checks.onTime:'—',checks.unknown+' without evidence · '+checks.slow+' confirmed above pace']
  ]){
   const k=el('div');k.append(el('span',title),el('b',String(value)),el('span',hint,'quiet'));kpis.append(k);
  }
  view.append(kpis);reviewTrail37(view,checks);view.append(el('h4','Unit performance by session'),el('p','Each cell shows correct / marked answers without guessing. Select a cell to inspect the printed questions. A dash means no eligible marks. Under five marks stays neutral.','quiet'));
  const nav=el('div',undefined,'p36-toolbar'),older=button36('Older','older'),newer=button36('Newer','newer'),counter=el('span',undefined,'quiet');
  nav.append(newer,counter,older);
  const scroll=el('div',undefined,'p36-scroll'),table=el('table'),inspect=el('div',undefined,'p36-detail');
  scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Session heatmap, scroll for more columns');
  scroll.append(table);view.append(nav,scroll,inspect);
  let offset=0;
  function grid(){
   const cols=stats.cols.slice(offset,offset+5);
   table.replaceChildren();inspect.replaceChildren();
   older.disabled=offset+5>=stats.cols.length;newer.disabled=!offset;
   counter.textContent=(offset+1)+'–'+(offset+cols.length)+' of '+stats.cols.length+' · newest first';
   const head=el('tr'),unit=el('th','Unit');unit.scope='col';head.append(unit);
   for(const s of cols){
    const th=el('th',s.year+' · '+parts36(s));th.scope='col';th.append(el('small',when(Date.parse(s.at)).slice(5)));head.append(th);
   }
   const thead=el('thead'),tbody=el('tbody');thead.append(head);table.append(thead,tbody);
   for(const row of stats.rows){
    if(!cols.some(s=>row.cells.has(s.id)))continue;
    const tr=el('tr'),th=el('th',row.unit||'Unassigned');th.scope='row';tr.append(th);
    for(const s of cols){
     const cell=row.cells.get(s.id),td=el('td');tr.append(td);
     if(!cell){td.textContent='—';continue;}
     const btn=button36(cell.marked?cell.right+'/'+cell.marked:'—','inspect');
     btn.dataset.shade=!row.unit||cell.marked<5?'neutral':cell.right/cell.marked>=.8?'strong':cell.right/cell.marked>=.6?'mid':'low';
     btn.setAttribute('aria-label',(row.unit||'Unit unassigned')+' · '+s.year+' Paper '+parts36(s)+' · '+when(Date.parse(s.at))+' · '+rate(cell.right,cell.marked)+' · '+cell.guessed+' guessed');
     btn.setAttribute('aria-pressed','false');
     btn.addEventListener('click',()=>{
      if(!current()||!btn.isConnected)return;
      for(const b of table.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===btn));
      inspect.replaceChildren(el('strong',(row.unit||'Unassigned')+' · '+when(Date.parse(s.at))),el('p',cell.guessed+' guessed · '+cell.open+' unmarked · '+cell.blank+' blank','quiet'));
      let limit=8;
      const items=cell.items.slice().sort((a,b)=>Number(b.mark==='missed')-Number(a.mark==='missed'));
      const list=el('div'),more=button36('More questions','more');
      function rows(){
       list.replaceChildren();
       for(const i of items.slice(0,limit)){
        const line=el('div',undefined,'p36-question');
        line.append(el('strong','Q'+i.number),el('span',i.state+' · '+i.mark+' · '+i.confidence));
        const future=priority.some(p=>p.s.paper===s.paper&&p.item.number===i.number&&p.label==='Upcoming');
        actions(line,s,i,!future);list.append(line);
       }
       more.hidden=items.length<=limit;
      }
      more.addEventListener('click',()=>{limit+=8;rows();});inspect.append(list,more);rows();inspect.tabIndex=-1;inspect.focus();
     });
     td.append(btn);
    }
    tbody.append(tr);
   }
  }
  newer.addEventListener('click',()=>{offset=Math.max(0,offset-5);grid();});
  older.addEventListener('click',()=>{offset+=5;grid();});grid();
  const cal=el('details');cal.append(el('summary','Confidence and repair outcomes'));
  for(const k of ['high','medium','low','unknown']){
   const b=stats.bands.get(k);if(!b)continue;
   cal.append(el('p',(k==='unknown'?'Unrated':label(k))+' · '+rate(b.right,b.attempted)+' without guessing · '+b.guesses+' marked guesses'));
  }
  cal.append(el('p','First repeat by save time · '+delayed.held+' confident and correct · '+delayed.missed+' missed · '+delayed.uncertain+' guessed or uncertain · '+delayed.late+' late · '+delayed.open+' unmatched'),
   el('p','These older summary counts use save times. A confident result may include help. The Retest evidence section above uses the timed declaration and key check. Both records must be in the period.','quiet'));
  view.append(cal);
 }
 subject.addEventListener('change',render);period.addEventListener('change',render);render();
}
// End private Stage 36 UI

function render34(){
 if(typeof refreshDesk38==='function')refreshDesk38();
 const panel=$('history34');
 jumps36(ready34());
 $('points-confirm36').replaceChildren();
 panel.hidden=!ready34();
 if(panel.hidden){clear36();mountChange47();}
 $('points-input36').disabled=false;
 $('points-input36').value='';$('points-state36').textContent='';
 $('insight36').replaceChildren();$('notes36').replaceChildren();
 for(const id of ['history-data','history-target','history-start','history-queue','history-calendar'])$(id).replaceChildren();
 $('history-status').textContent='';
 $('history-input').value='';
 if(panel.hidden)return;
 mountChange47();
 $('history-count').textContent=sessions34.length+' saved sessions';
 $('history-export').disabled=!sessions34.length;
 $('compat37').hidden=!proof37.size;
 $('history-export').textContent=proof37.size?'Download history with evidence':'Download history';
 $('proofNotice37').textContent=proof37.size?'This history includes timed declarations and key checks. Keep it private. The older copy omits those fields.':sessions34.length?'Older results remain available. A correct mark alone cannot establish independent work.':'';
 if(!sessions34.length)return;
 insights36();drawNotes36($('notes36'));
 analytics34(sessions34.slice(),$('history-data'));
 retests34(sessions34.slice(),$('history-queue'),practice34);
 showCalendar35();
 const last=new Map();
 for(const s of sessions34)for(const i of s.items)last.set(s.paper+'#'+i.number,{s,i});
 const targets=[...last.values()].filter(({i})=>i.mark==='missed'||i.state!=='answered'||(i.mark==='correct'&&i.confidence==='low'));
 const rank=i=>i.mark==='missed'?(i.confidence==='high'?0:1):i.state==='blank'?2:3;
 targets.sort((a,b)=>rank(a.i)-rank(b.i));
 if(targets.length){
 const s=targets[0].s, ns=targets.filter(t=>t.s===s).slice(0,5).map(t=>t.i.number);
 const b=el('button','Prepare targeted practice · '+s.subject+' '+s.year+(/-II$/.test(s.paper)?' · Paper II':' · Paper I')+' · '+ns.length+(ns.length===1?' question':' questions'));
 b.addEventListener('click',()=>{if(b.parentNode===$('history-target'))practice34(s,ns);});
 $('history-target').append(el('p','Optional repeat practice uses the original numbers. High-confidence misses come first. Repeating early does not earn delayed credit. Follow the retest window above for a delayed check.'),b);
 }
}
$('history-export').addEventListener('click',backup37);
$('compat37').addEventListener('click',()=>{
 if(!ready34()||timedRun||!proof37.size||$('compat37').hidden)return;
 backup34();
 $('proofNotice37').textContent='Older format requested. Keep your complete retest file too. Older versions cannot recover independence or timing evidence.';
});
$('history-input').addEventListener('change',async()=>{
 const f=$('history-input').files?.[0],token=++epoch34;
 $('history-input').value='';
 $('points-confirm36').replaceChildren();$('points-state36').textContent='';
 showCalendar35();
 if(!ready34()||!f||timedRun)return;
 try{
  if(f.size>7500000)throw Error();
  const raw=JSON.parse(await f.text());
  if(!ready34()||token!==epoch34||timedRun)return;
  commit37(raw.sessions,parse37(raw));
 }catch{
  if(token===epoch34&&ready34())$('history-status').textContent='History unchanged. Unsupported, conflicting or oversized file. Keep your original.';
  return;
 }
 render34();$('history-status').textContent='History loaded. Identical sessions counted once.';
});
$('history-save').addEventListener('click',()=>{
 const r=timedRun;
 if(r?.snapshot36||!r?.done||!ready34()||!runValid(r)||!r.entries.length)return;
 const p=r.view.paper;
 try{
 const items=r.entries.map((e,j)=>{const number=r.questions[j].number;return {number,unit:unit34(p,number),mark:e.mark,state:e.state,confidence:e.confidence||'unknown',family:e.family||'',repaired:!!e.family&&r.repairs.has(e.family)};});
 const id=r.id34||(r.id34=window.crypto.randomUUID());
 const session={id,at:new Date().toISOString(),paper:p.id,year:p.examYear,subject:p.subject,items};
 commit37([session],r.watch37?[build37(r,session)]:[]);
 r.snapshot36=sessions34.find(s=>s.id===id);
 if(r.refresh36)r.refresh36();
 }catch{$('save-status').textContent='Could not add this snapshot. Keep your private review. No existing session was replaced.';return;}
 $('history-save').disabled=true;
 $('save-status').textContent='Snapshot added. Check your history download. Later edits are separate from this snapshot.';
 showKeys37(r);
 if(proof37.size)$('save-status').textContent='Snapshot added. Keep the new retest history file. Earlier versions use the separate marks-only copy.';
 render34();backup37();
});

function setView(on){
 if(on&&typeof clearPhysics38==='function'){clearPhysics38();updatePhysics38=clearPhysics38=null;$('physics38').replaceChildren();$('physics38').hidden=true;}
 if(on){clear36();sessions34=[];shelf34=[];epoch34++;$('history-count').textContent='';}
 waitingForBundle=false;
 shared=on;
 importRevision++;
 closePreview();
 clearPacket();
 clearAnalysis();
 $('variant').replaceChildren(new Option('All declared variants','all'));
 if(on){
  $('packet-review').value='any';
  $('packet-count').value='5';
  $('packet-minutes').value='20';
  $('worksheet-phase').value='attempt';
 }
 $('share').checked=on;
 document.body.classList.toggle('shared',on);
 for(const link of document.querySelectorAll('a[href^="/"]')){
  const target=new URL(link.getAttribute('href'),location.href);
  if(target.origin!==location.origin)continue;
  if(on)target.searchParams.set('share','1');
  else target.searchParams.delete('share');
  link.setAttribute('href',target.pathname+target.search+target.hash);
 }
 $('original').disabled=on||!originalFile;
 active=on?bundled:privateData||bundled;
 clearRetest();
 status(on?'Share-safe shows the bundled inventory. Private previews and exports are closed.':'Private view. Datasets stay in this tab.');
 if(active){variants();render();}
}
function syncView(){
 const on=suspended||sharedUrl();
 if(on!==shared)setView(on);
}
$('share').addEventListener('change',()=>{
 const url=new URL(location.href);
 if($('share').checked)url.searchParams.set('share','1');
 else url.searchParams.delete('share');
 history.replaceState(history.state,'',url);
});
$('pair-reference').addEventListener('change',pairChoices);
$('pair-comparison').addEventListener('change',renderSittingPair);
$('packet-review').addEventListener('change',renderSittingPair);
for(const id of ['packet-review','packet-count'])$(id).addEventListener('change',()=>{
 if(currentAnalysis&&!$('historical-records').hidden)renderCrossUnits(currentAnalysis,options(),false);
});
for(const method of ['pushState','replaceState']){
 const native=history[method];
 history[method]=function(...args){
  const result=native.apply(this,args);
  syncView();
  return result;
 };
}
window.addEventListener('popstate',syncView);
window.addEventListener('pagehide',()=>{suspended=true;syncView();});
window.addEventListener('pageshow',()=>{suspended=false;syncView();});
$('subject').addEventListener('change',()=>{if(Number($('to').value)<M.SUBJECTS[$('subject').value].start)$('to').value=String(maxYear);$('from').min=M.SUBJECTS[$('subject').value].start;$('from').value=M.SUBJECTS[$('subject').value].start;lastCell=null;variants();render();});$('medium').addEventListener('change',()=>{variants();render();});for(const id of ['from','to','variant','reviewed','metric'])$(id).addEventListener('change',render);
 $('heatmap').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)||e.target.tagName!=='BUTTON')return;const all=[...$('heatmap').querySelectorAll('button')],r=Number(e.target.dataset.row),c=Number(e.target.dataset.col),same=all.filter(b=>Number(b.dataset.row)===r);let next;if(e.key==='Home')next=same[0];else if(e.key==='End')next=same.at(-1);else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const candidates=same.filter(b=>e.key==='ArrowLeft'?Number(b.dataset.col)<c:Number(b.dataset.col)>c);next=e.key==='ArrowLeft'?candidates.at(-1):candidates[0];}else{const candidates=all.filter(b=>Number(b.dataset.col)===c&&(e.key==='ArrowUp'?Number(b.dataset.row)<r:Number(b.dataset.row)>r));next=e.key==='ArrowUp'?candidates.at(-1):candidates[0];}if(next){e.preventDefault();all.forEach(b=>b.tabIndex=-1);next.tabIndex=0;next.focus();next.click();}});
 $('import-open').addEventListener('click',()=>{if(!privateBlocked())$('import').click();});
async function reviewableInventory(data){
 // The v1 inventory records exam year but has no official/mock distinction.
 if(Array.isArray(data?.papers)&&data.papers.some(p=>p?.examYear===2026||p?.examYear==='2026')){
  let released=false;
  try{
   const response=await fetch('/api/paper-release',{cache:'no-store',credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
   released=response.ok&&(await response.json())?.released===true;
  }catch{/* The clock could not be verified. Keep the inventory closed. */}
  if(!released)throw Error('2026 paper inventories stay sealed until the site confirms 1 July 2027 in Sri Lanka. Use an earlier inventory or keep the original file for later.');
 }
 return M.validate(data);
}
$('import').addEventListener('change',async()=>{
 if(privateBlocked()||timedRun)return;
 const file=$('import').files[0];
 if(file&&physicsBusy42?.(true)){
  $('import').value='';
  status('Your existing Physics session is still open. Save it, check the file and reset that session before replacing the inventory.');
  return;
 }
 clearRetest();
 const ticket=++importRevision;
 closePreview();
 if(!file)return;
 clearPacket('Reviewing a new file. Prepare a new packet after choosing the dataset.');
 if(file.size>M.MAX_BYTES){status('File too large. Keep the original file. The import limit is 8 MB.');return;}
 readingImport=ticket;
 try{
  const raw=await file.text();
  if(privateBlocked()||ticket!==importRevision)return;
  const data=await reviewableInventory(M.readInventoryJSON(raw));
  if(privateBlocked()||ticket!==importRevision)return;
  pending={data,file};
  $('preview-summary').textContent=data.title+' · '+data.papers.length+' sittings · '+data.papers.reduce((n,p)=>n+M.observed(p),0)+' observed MCQs';
  $('preview-details').textContent=data.notes+'\n\n'+data.papers.map(p=>p.subject+' / '+p.examYear+' / '+p.sitting+' / '+p.syllabus+' / '+p.medium+' / '+p.source.review+' / '+M.observed(p)+' of '+p.expectedQuestions).join('\n');
  $('preview').showModal();
 }catch(error){
  if(privateBlocked()||ticket!==importRevision)return;
  status(error.message+' The opened inventory is unchanged.');
 }finally{
  if(readingImport===ticket){readingImport=null;if(!pending)clearRetest();}
 }
});
$('apply').addEventListener('click',()=>{
 if(privateBlocked()||!pending)return;
 importRevision++;
 privateData=pending.data;
 originalFile=pending.file;
 active=privateData;
 closePreview();
 $('packet-sitting').value='';
 lastCell=null;
 variants();render();
 status('Reviewed inventory opened in this tab. Source labels describe the supplied records.');
});
function cancelPreview(){importRevision++;closePreview();clearRetest();}
$('cancel').addEventListener('click',cancelPreview);
$('preview').addEventListener('cancel',cancelPreview);
$('reset').addEventListener('click',()=>{
 if(privateBlocked())return;
 if(!bundled){status('The bundled inventory is unavailable. Your current inventory is still open.');return;}
 if(privateData&&!confirm('Return to bundled records? Your original file stays on your device.'))return;
 cancelPreview();
 privateData=null; originalFile=null; active=bundled; lastCell=null;
 $('packet-sitting').value='';
 variants();render();
 status('Bundled records restored in this tab.');
});
$('export').addEventListener('click',()=>{if(!privateBlocked()&&active)download('paper-observatory-current.json',JSON.stringify(active));});
$('original').addEventListener('click',()=>{if(!privateBlocked()&&originalFile)download('paper-observatory-exact-original.json',originalFile);});
$('csv').addEventListener('click',()=>{if(!privateBlocked()&&active)download('paper-observatory-filtered-counts.csv',M.csv(active,options()),'text/csv;charset=utf-8');});
 $('template').addEventListener('click',()=>download('paper-observatory-template.json',JSON.stringify({schema:M.SCHEMA,title:'Your reviewed MCQ paper inventory',notes:'Add actual question records and exact source locators. Do not call a source reviewed until it has been inspected. Missing years remain missing; do not fill them with zero counts.',papers:[]},null,2)));
 $('packet-build').addEventListener('click',()=>buildPacket());$('packet-clear').addEventListener('click',()=>clearPacket('Packet cleared from this tab.'));$('packet-json').addEventListener('click',()=>{const p=currentPacket();if(p)download('paper-practice-packet.json',JSON.stringify(p));});$('packet-markdown').addEventListener('click',()=>{const p=currentPacket();if(p)download('paper-practice-packet.md',M.packetMarkdown(p),'text/markdown;charset=utf-8');});$('packet-print').addEventListener('click',()=>{if(!currentPacket())return;document.body.classList.add('packet-printing');try{window.print();}finally{document.body.classList.remove('packet-printing');}});window.addEventListener('afterprint',()=>document.body.classList.remove('packet-printing'));for(const id of ['subject','medium','from','to','variant','reviewed','metric','packet-sitting','packet-unit','packet-review','packet-count','packet-minutes'])for(const event of ['input','change'])$(id).addEventListener(event,()=>clearPacket('Controls changed. Prepare a new packet from this selection.'));
 $('history-unit').addEventListener('change',renderUnitHistory);
 $('packet-sitting').addEventListener('change',()=>{if(!privateBlocked()&&currentAnalysis)packetUnits();});
 $('worksheet-prepare').addEventListener('click',prepareWorksheet);for(const event of ['input','change'])$('worksheet-phase').addEventListener(event,()=>clearWorksheet('Worksheet phase changed. Prepare the selected blank sheet.'));
 for(const [id,extension,type,format]of [['worksheet-html','html','text/html;charset=utf-8',M.packetWorksheetHTML],['worksheet-markdown','md','text/markdown;charset=utf-8',M.packetWorksheetMarkdown]])$(id).addEventListener('click',()=>{const current=currentWorksheet();if(!current)return;try{download((current.packet.worksheetRole==='reserve'?'paper-reserve-':'private-paper-')+current.phase+'-worksheet.'+extension,format(current.packet,current.phase),type);}catch(error){clearWorksheet(error.message);}});
$('to').max=maxYear;$('to').value=maxYear;$('from').max=maxYear;
let practicePacketInteracted = false;
const markPracticePacketInteraction = () => { practicePacketInteracted = true; };
window.addEventListener('pointerdown', markPracticePacketInteraction, { once: true, passive: true });
window.addEventListener('keydown', markPracticePacketInteraction, { once: true });
window.addEventListener('wheel', markPracticePacketInteraction, { once: true, passive: true });
window.addEventListener('touchstart', markPracticePacketInteraction, { once: true, passive: true });
function focusPracticePacketFromHash() {
 if(location.hash !== '#practice-packet' || privateBlocked() || practicePacketInteracted) return;
 const title = $('packet-title');
 if(!title) return;
 requestAnimationFrame(() => {
  if(location.hash !== '#practice-packet' || privateBlocked() || practicePacketInteracted || !title.isConnected) return;
  title.focus({preventScroll:true});
  title.scrollIntoView({block:'start'});
 });
}
setView(shared);
fetch('seed.json',{cache:'no-cache'}).then(async response=>{
 if(!response.ok)throw Error('Bundled inventory is unavailable.');
 const base=await reviewableInventory(await response.json());
 bundled=base;
 if(!active){active=base;variants();render();}
 try{
   const r=await fetch('historical.json',{cache:'no-cache'});
   if(!r.ok)throw Error('Missing archive');
   const archive=await reviewableInventory(await r.json());
   if(!archive.papers.length||archive.papers.some(p=>p.examYear<1980||p.examYear>1999||!['physics','chemistry'].includes(p.subject)))throw Error('Unexpected historical inventory');
   bundled=M.validate({...base,title:'Paper inventory · 1980–2025',notes:archive.notes+' '+base.notes,papers:[...base.papers,...archive.papers]},maxYear);
 }catch{
   bundled={...base,notes:'The historical sample could not be loaded. Reload to retry. '+base.notes};
 }
 archiveReady=true;
 if(timedRun&&active===base&&!shared)waitingForBundle=true;
 else if(shared||active===base||!active){active=bundled;variants();render();focusPracticePacketFromHash();}
}).catch(()=>{
 if(active)return;
 clearAnalysis();
 $('dataset-title').textContent='Bundled inventory unavailable';
 status(shared?'Share-safe is active. The bundled inventory could not be loaded.':'The bundled inventory could not be loaded. You can still review a private file.');
});


// Stage 41 Biology exam journal
// Stage 41 · Biology Paper II written-answer audit and private attempt journal
// Learner-entered only. No answer key, server write, durable browser storage or auto-marking.
// Stage 47 · paired Biology scores from the in-memory Paper II journal.
// No schema changes. The selected records supply the scores. The full list
// is used only to detect conflicting copies and re-used references.
function biologyChange48(filtered,all=filtered,now=Date.now()){
 const lane=()=>({pairs:[],excluded:{},higher:0,same:0,lower:0,mean:null});
 const out={transfer:lane(),retest:lane(),attempts:0,duplicates:0};
 const words=x=>typeof x==='string'?x.trim():'';
 const ref=x=>words(x).normalize('NFKC').toLowerCase().replace(/\bquestion\s*(?=\d)/g,'q').replace(/[^\p{L}\p{N}]/gu,'');
 const num=x=>{
  if(typeof x==='number')return Number.isFinite(x)?x:NaN;
  const raw=words(x);
  if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw))return NaN;
  return Number(raw);
 };
 function score(earned,available){
  const m=num(earned),a=num(available);
  return a>=0.01&&a<=1000&&m>=0&&m<=a?{earned:m,available:a}:null;
 }
 // Check calendar validity before Date.parse can roll e.g. 31 April into May.
 function stamp(value){
  const m=/^(\d{4})-(\d\d)-(\d\d)T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)?$/.exec(words(value));
  if(!m||m[2]<1||m[2]>12||m[3]<1||m[3]>new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate())return NaN;
  return Date.parse(value);
 }
 // The importer produces a fixed field order. Re-export times alone do not
 // distinguish two entries. Distinct edits or work categories need review.
 const fingerprint=e=>JSON.stringify([e.workType,{...e.record,updatedAt:undefined}]);
 const entries=new Map(),visible=new Set(),conflicts=new Set(),identities=new Map(),references=new Map();
 const add=(map,key,owner)=>{
  if(!map.has(key))map.set(key,new Set());
  map.get(key).add(owner);
 };
 function keys(value,year){
  const k=ref(value);
  if(!k)return [];
  // A year following the question must not become part of its number.
  // Count subparts of one printed question as overlapping evidence.
  const y=/(?:2019|202[0-5])/.exec(k);
  const q=/q0*(\d+)/.exec(y?k.replace(y[0],''):k);
  const result=[k];
  if(q&&(y||year))result.push((y?.[0]||year)+'q'+q[1]);
  return result;
 }
 for(const group of [all,filtered]){
  for(const entry of group){
   const sig=fingerprint(entry);
   if(group===filtered)visible.add(sig);
   if(entries.has(sig))continue;
   const r=entry.record,s=r.sources||{},start=stamp(r.attempt?.startedAt);
   const id=entries.size;
   entries.set(sig,{entry,id,start});
   for(const alias of [ref(s.paperRef),ref(s.question)]){
    if(alias&&Number.isFinite(start))add(identities,JSON.stringify([s.year,alias,start]),id);
   }
   for(const alias of [...keys(s.paperRef,s.year),...keys(s.question,s.year)])add(references,alias,id+'/base');
   for(const field of ['transfer','retest']){
    for(const alias of keys(r[field]?.sourceRef,s.year))add(references,alias,id+'/'+field);
   }
  }
 }
 for(const owners of identities.values())if(owners.size>1)for(const id of owners)conflicts.add(id);
 out.attempts=visible.size;
 out.duplicates=filtered.length-visible.size;
 function base(r,start,id){
  if(conflicts.has(id))return 'Review conflicting copies of the same attempt';
  const s=r.sources||{};
  if(!/^20(?:19|2[0-5])$/.test(s.year)||[s.paperRef,s.question,s.schemeRef].some(x=>/2026/.test(ref(x)))||s.schemeConfirmed!==true||!ref(s.paperRef)||!ref(s.question)||!ref(s.schemeRef))
   return 'Match the 2019–2025 paper, question and marking scheme';
  if(!r.points?.length)return 'Enter the original marking points';
  let earned=0,available=0;
  for(const p of r.points){
   const marks=score(p.earned,p.available);
   if(!marks||!words(p.criterion)||!words(p.evidence))return 'Finish checking all original points and marks';
   earned+=marks.earned;available+=marks.available;
  }
  const repair=stamp(r.repair?.completedAt);
  if(!words(r.repair?.action)||!words(r.repair?.closedBookRewrite)||!r.repair?.completedAt)
   return 'Record a repair, its completion time and a closed-book rewrite';
  const minutes=r.attempt?.minutes;
  const duration=minutes==null||minutes===''?0:num(minutes);
  if(!(duration>=0&&duration<=600&&start>0&&repair>start&&repair>=start+duration*60000&&repair<=now))
   return 'Check the original time, duration and repair order';
  const missed=r.points.find(p=>num(p.earned)<num(p.available));
  return {earned,available,repair,firstLost:missed?words(missed.criterion):null};
 }
 function compare(row,field,first){
  if(typeof first==='string')return first;
  const {entry,start}=row,r=entry.record,f=r[field]||{},isTransfer=field==='transfer';
  const at=stamp(f.attemptedAt),marks=score(f.marks,f.available),aliases=keys(f.sourceRef,r.sources.year);
  if(!f.attemptedAt)return 'No actual attempt time recorded';
  if(!marks)return 'Check the later mark and maximum';
  if(!aliases.length||/2026/.test(ref(f.sourceRef)))return 'Identify the later question with an eligible reference';
  if(aliases.some(alias=>references.get(alias)?.size!==1))return 'A question reference repeats or overlaps another record';
  if(!(at>first.repair&&at<=now))return 'Check when the later question was attempted';
  const other=stamp(r[isTransfer?'retest':'transfer']?.attemptedAt);
  if(Number.isFinite(other)&&(isTransfer?other<=at:other>=at))return 'Check the order of transfer and retest';
  if(isTransfer&&(f.unseen!==true||f.unaided!==true))return 'Fresh and unaided work was not confirmed';
  const hours=(at-first.repair)/3600000;
  if(!isTransfer&&(hours<24||hours>72))return 'Retest was outside 24–72 hours after repair';
  const d=100*(marks.earned/marks.available-first.earned/first.available);
  return {question:words(r.sources.question),year:r.sources.year,workType:entry.workType,start,at,hours,
   firstLost:first.firstLost,before:{earned:first.earned,available:first.available},after:marks,delta:Math.abs(d)<1e-10?0:d};
 }
 for(const sig of visible){
  const row=entries.get(sig),original=base(row.entry.record,row.start,row.id);
  for(const field of ['transfer','retest']){
   const bucket=out[field],result=compare(row,field,original);
   if(typeof result==='string'){
    bucket.excluded[result]=(bucket.excluded[result]||0)+1;
    continue;
   }
   bucket.pairs.push(result);
   bucket[result.delta>0?'higher':result.delta<0?'lower':'same']++;
  }
 }
 for(const group of [out.transfer,out.retest]){
  group.pairs.sort((a,b)=>b.at-a.at);
  if(group.pairs.length)group.mean=group.pairs.reduce((sum,p)=>sum+p.delta,0)/group.pairs.length;
 }
 return out;
}

function renderBiologyChange48(comparison,filtered,all){
 // Called only from the live private journal after its old contents are cleared.
 if(typeof privateBlocked!=='function'||privateBlocked())return;
 const make=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
 };
 const box=make('section',undefined,'gain47-bio');
 box.append(make('h4','How did my Biology marks change?'));
 if(!filtered.length){
  box.append(make('p','Use one learner’s journal. Record marks before repair and on a different question afterwards. The filters select original attempts.','gain47-note'));
  comparison.append(box);
  return;
 }
 const report=biologyChange48(filtered,all);
 const format=x=>String(Number(x.toPrecision(12)));
 const marks=s=>format(s.earned)+' / '+format(s.available);
 const difference=x=>{
  if(Math.abs(x)<1e-10)return '0 pp';
  if(Math.abs(x)<0.01)return (x>0?'Up':'Down')+' by less than 0.01 pp';
  return (x>0?'+':'−')+Number(Math.abs(x).toFixed(2))+' pp';
 };
 const lanes=make('div',undefined,'gain47-grid');
 const label={official:'Past paper',mock:'Mock',class:'Class',preparation:'Practice',transfer:'Transfer or retest',unclassified:'Unclassified'};
 const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 const stamp=ms=>date.format(ms);
 box.append(make('p','Use one learner’s journal. Filters select original attempts. Each pair has equal weight. Changes are in percentage points (pp). Different questions can vary in difficulty, so a higher score alone cannot prove a repair worked.','gain47-note'));
 if(report.duplicates)box.append(make('p','Exact copies counted once · '+report.duplicates+' repeats ignored.','gain47-note'));
 for(const field of ['transfer','retest']){
  const group=report[field],fresh=field==='transfer',count=group.pairs.length;
  const panel=make('section',undefined,'gain47-'+field);
  panel.append(make('h5',fresh?'Fresh transfer':'Delayed retest'),
   make('strong',count?'Mean change · '+difference(group.mean):'No comparable marks yet','gain47-value'),
   make('p',count+' of '+report.attempts+' records paired'+(count?' · '+group.higher+' higher · '+group.same+' level · '+group.lower+' lower':''),'gain47-detail'),
   make('p',fresh?'Use an unseen question. Confirm that you answered without help after your rewrite.':'Uses the actual attempt time 24–72 hours after repair. This journal does not verify retest independence.','gain47-note'));
  if(count){
   const latest=group.pairs[0];
   const next=latest.firstLost
    ? 'Review the first recorded point below full marks for '+latest.year+' '+latest.question+' · '+latest.firstLost+'. Rewrite it from memory before another fresh question.'
    : 'The original points have full marks. Check the later marking points and choose another unseen question when ready.';
   panel.append(make('p',next,'gain48-next'));
   const detail=make('details'),list=make('ol');
   detail.append(make('summary','See paired marks'));
   for(const p of group.pairs){
    const item=make('li'),equal=Math.abs(p.before.available-p.after.available)<1e-10;
    item.append(make('strong',p.year+' · '+p.question),
     make('p',marks(p.before)+' before · '+marks(p.after)+' after · '+difference(p.delta)+(equal?'':' · Different maxima'),'gain47-detail'),
     make('p',(label[p.workType]||'Unclassified')+' · '+stamp(p.start)+' to '+stamp(p.at),'gain47-note'));
    if(p.firstLost)item.append(make('p','First recorded point below full marks · '+p.firstLost,'gain48-point'));
    list.append(item);
   }
   detail.append(list);panel.append(detail);
  }
  if(count<report.attempts){
   const detail=make('details'),list=make('ul');
   detail.append(make('summary','Excluded records · '+(report.attempts-count)));
   for(const [reason,n] of Object.entries(group.excluded))list.append(make('li',reason+' · '+n));
   detail.append(list);panel.append(detail);
  }
  lanes.append(panel);
 }
 box.append(lanes);comparison.append(box);
}

function mountBioAudit40(host,selectedYear,isCurrent,downloadFile){
 bioAudit40Clear?.();
 let disposed=false,readTicket=0,journalImportTicket=0,nextPoint=1;
 const root=document.createElement('section');root.className='bio40';root.id='bio-written-audit40';
 const title=document.createElement('h3');title.textContent='Paper II written-answer audit';
 const intro=document.createElement('p');intro.className='bio40-note';intro.textContent='Open the exact paper and matching marking scheme yourself. Enter the scheme points and your own answer evidence. Marks are learner-entered; nothing is auto-marked or sent to site storage.';
 const state=document.createElement('p');state.className='bio40-status';state.setAttribute('role','status');state.setAttribute('aria-live','polite');
 const form=document.createElement('form');form.noValidate=true;
 const src=document.createElement('fieldset');const srcLegend=document.createElement('legend');srcLegend.textContent='Attempt and sources';src.append(srcLegend);
 const grid=document.createElement('div');grid.className='bio40-grid';
 const field=(parent,labelText,name,tag='input',attrs={})=>{const label=document.createElement('label');label.className='bio40-field';label.textContent=labelText;const control=document.createElement(tag);control.name=name;for(const [k,v] of Object.entries(attrs))control.setAttribute(k,String(v));if(tag==='textarea')control.rows=3;label.append(control);parent.append(label);return control;};
 const year=field(grid,'Examination year','year','input',{type:'number',min:2019,max:2025,step:1,required:'required'});year.value=String(Math.min(2025,Math.max(2019,Number(selectedYear)||2019)));
 const topic=field(grid,'Topic or syllabus label (optional)','topic','input',{type:'text',maxlength:160,autocomplete:'off'});
 const qref=field(grid,'Paper II question and page reference','paperRef','input',{type:'text',maxlength:300,required:'required',autocomplete:'off'});
 const sref=field(grid,'Matching marking-scheme page and section','schemeRef','input',{type:'text',maxlength:300,required:'required',autocomplete:'off'});
 const qname=field(grid,'Question identifier or short title','question','input',{type:'text',maxlength:240,required:'required',autocomplete:'off'});
 const started=field(grid,'Attempt date and time','startedAt','input',{type:'datetime-local',required:'required'});
 const minutes=field(grid,'Time used in minutes','minutes','input',{type:'number',min:0,max:600,step:'any'});
 src.append(grid);
 const confirmation=document.createElement('label');confirmation.className='bio40-check';const verified=document.createElement('input');verified.type='checkbox';verified.name='schemeConfirmed';confirmation.append(verified,el('span',' I checked that the paper and marking scheme are the intended matching versions.'));src.append(confirmation);
 const pointsBox=document.createElement('fieldset');pointsBox.className='bio40-points';const pointsLegend=document.createElement('legend');pointsLegend.textContent='Marking points and answer evidence';pointsBox.append(pointsLegend);
 const pointIntro=document.createElement('p');pointIntro.className='bio40-note';pointIntro.textContent='Copy only the concise criterion you need from your chosen scheme. Quote or describe your own written evidence. Enter marks exactly as awarded after checking.';pointsBox.append(pointIntro);
 const points=document.createElement('div');points.className='bio40-point-list';pointsBox.append(points);
 const add=document.createElement('button');add.type='button';add.className='bio40-add';add.textContent='Add marking point';pointsBox.append(add);
 const lossBox=document.createElement('fieldset');lossBox.className='bio40-repair';const lossLegend=document.createElement('legend');lossLegend.textContent='First lost mark and repair';lossBox.append(lossLegend);
 const lossGrid=document.createElement('div');lossGrid.className='bio40-grid';
 const firstLost=field(lossGrid,'First lost marking point','firstLost','select');firstLost.add(new Option('Not determined yet','unknown'));firstLost.add(new Option('No mark lost','none'));
 const error=field(lossGrid,'Main error family','errorFamily','select');for(const [label,value] of [['Choose later',''],['Omitted marking point','omission'],['Concept or mechanism','concept'],['Causal link','causal'],['Scientific term or precision','terminology'],['Data or evidence interpretation','data'],['Diagram or label','diagram'],['Time allocation','time'],['Other','other']])error.add(new Option(label,value));
 const lostWhy=field(lossGrid,'Why the first mark was lost (your diagnosis)','firstLostWhy','textarea',{maxlength:1500});
 const repairAt=field(lossGrid,'Repair completed at','repairAt','input',{type:'datetime-local'});
 const repair=field(lossGrid,'Targeted repair completed','repair','textarea',{maxlength:2000});
 const rewrite=field(lossGrid,'Closed-book rewrite (your own answer)','rewrite','textarea',{maxlength:3000});
 const retestWindow=document.createElement('p');retestWindow.className='bio40-window';retestWindow.setAttribute('role','status');retestWindow.textContent='Enter the actual repair completion time to calculate a 24–72 hour retest window.';
 lossBox.append(lossGrid,retestWindow);
 const transferBox=document.createElement('fieldset');transferBox.className='bio40-repair';const transferLegend=document.createElement('legend');transferLegend.textContent='Fresh transfer and delayed retest';transferBox.append(transferLegend);
 const transferGrid=document.createElement('div');transferGrid.className='bio40-grid';
 const transferRef=field(transferGrid,'Fresh transfer question source and reference','transferRef','input',{type:'text',maxlength:300,autocomplete:'off'});
 const transferAt=field(transferGrid,'Fresh transfer attempt time','transferAt','input',{type:'datetime-local'});
 const transferScore=field(transferGrid,'Fresh transfer marks earned','transferScore','input',{type:'number',min:0,max:1000,step:'any'});
 const transferMax=field(transferGrid,'Fresh transfer marks available','transferMax','input',{type:'number',min:0.01,max:1000,step:'any'});
 const transferFlags=document.createElement('div');transferFlags.className='bio40-checkrow';
 const unseenLabel=document.createElement('label');unseenLabel.className='bio40-check';const unseen=document.createElement('input');unseen.type='checkbox';unseen.name='transferUnseen';unseenLabel.append(unseen,el('span',' This was a fresh question I had not answered before.'));
 const unaidedLabel=document.createElement('label');unaidedLabel.className='bio40-check';const unaided=document.createElement('input');unaided.type='checkbox';unaided.name='transferUnaided';unaidedLabel.append(unaided,el('span',' I completed it closed-book without help.'));transferFlags.append(unseenLabel,unaidedLabel);
 const planned=field(transferGrid,'Planned retest time (must be within the suggested window)','plannedRetest','input',{type:'datetime-local'});
 const retestRef=field(transferGrid,'Delayed retest source and reference','retestRef','input',{type:'text',maxlength:300,autocomplete:'off'});
 const retestedAt=field(transferGrid,'Delayed retest attempt time','retestedAt','input',{type:'datetime-local'});
 const retestScore=field(transferGrid,'Delayed retest marks earned','retestScore','input',{type:'number',min:0,max:1000,step:'any'});
 const retestMax=field(transferGrid,'Delayed retest marks available','retestMax','input',{type:'number',min:0.01,max:1000,step:'any'});
 const retestNote=field(transferGrid,'Retest result or remaining error','retestNote','textarea',{maxlength:1500});
 transferBox.append(transferGrid,transferFlags);
 const actions=document.createElement('div');actions.className='bio40-actions';
 const save=document.createElement('button');save.type='button';save.textContent='Download editable private record';
 const report=document.createElement('button');report.type='button';report.textContent='Download readable review';
 const journalSave=document.createElement('button');journalSave.type='button';journalSave.id='bio41-save';journalSave.textContent='Add or update in-memory journal';
 const fresh=document.createElement('button');fresh.type='button';fresh.textContent='Start a blank attempt';
 const importLabel=document.createElement('label');importLabel.className='bio40-import';importLabel.append(el('span','Reopen an editable record '));const importFile=document.createElement('input');importFile.type='file';importFile.accept='.json,application/json';importFile.setAttribute('aria-label','Choose an exported Biology audit JSON record');importLabel.append(importFile);
 actions.append(save,report,journalSave,fresh,importLabel);
 const journal=document.createElement('details');journal.className='bio41';journal.id='bio-journal41';journal.open=true;const journalSummary=document.createElement('summary');journalSummary.textContent='Attempt journal · attention, repairs and delayed retests';
 const journalIntro=document.createElement('p');journalIntro.className='bio40-note';journalIntro.textContent='Import saved audit JSON files or an earlier journal bundle. Files stay on your device. This working list is only in this private tab; export a new bundle to keep edits. Work categories are self-classified, and duplicate imports remain visible but count once in summaries.';
 const journalActions=document.createElement('div');journalActions.className='bio41-actions';const journalLabel=document.createElement('label');journalLabel.className='bio40-import';journalLabel.append(el('span','Import multiple audits or one journal bundle '));const journalInput=document.createElement('input');journalInput.id='bio41-import';journalInput.type='file';journalInput.multiple=true;journalInput.accept='.json,application/json';journalInput.setAttribute('aria-label','Import multiple Biology audit records or journal bundles');journalLabel.append(journalInput);const journalExport=document.createElement('button');journalExport.type='button';journalExport.id='bio41-export';journalExport.textContent='Download editable journal bundle';journalExport.disabled=true;journalActions.append(journalLabel,journalExport);
 const journalFilters=document.createElement('div');journalFilters.className='bio41-filters';const filterTopic=field(journalFilters,'Filter by topic or question','journalTopic','input',{type:'search',maxlength:160,autocomplete:'off'});const filterFrom=field(journalFilters,'Attempt date from','journalFrom','input',{type:'date'});const filterTo=field(journalFilters,'Attempt date through','journalTo','input',{type:'date'});
 const journalCount=document.createElement('p');journalCount.id='bio41-count';journalCount.className='bio40-status';journalCount.setAttribute('role','status');journalCount.setAttribute('aria-live','polite');
 const journalCards=document.createElement('div');journalCards.id='bio41-cards';journalCards.className='bio41-cards';
 const journalViews=document.createElement('div');journalViews.className='bio41-views';
 const repairView=document.createElement('section');repairView.setAttribute('aria-labelledby','bio41-repair-title');const repairTitle=document.createElement('h4');repairTitle.id='bio41-repair-title';repairTitle.textContent='Repairs still unfinished';const repairList=document.createElement('ul');repairList.id='bio41-repairs';repairView.append(repairTitle,repairList);
 const dueView=document.createElement('section');dueView.setAttribute('aria-labelledby','bio41-due-title');const dueTitle=document.createElement('h4');dueTitle.id='bio41-due-title';dueTitle.textContent='Retests due';const dueList=document.createElement('ul');dueList.id='bio41-due';dueView.append(dueTitle,dueList);
 const errorView=document.createElement('section');errorView.setAttribute('aria-labelledby','bio41-error-title');const errorTitle=document.createElement('h4');errorTitle.id='bio41-error-title';errorTitle.textContent='Recurring marking-point errors';const errorList=document.createElement('ul');errorList.id='bio41-errors';errorView.append(errorTitle,errorList);journalViews.append(repairView,dueView,errorView);
 const comparison=document.createElement('div');comparison.id='bio41-comparison';comparison.className='bio41-comparison';
 const tableWrap=document.createElement('div');tableWrap.className='bio41-table-wrap';const table=document.createElement('table');table.className='bio41-table';const caption=document.createElement('caption');caption.textContent='Imported and edited attempt records';const thead=document.createElement('thead'),headRow=document.createElement('tr');for(const label of ['Attempt','Topic and question','Marks entered','Repair / retest','Work type','Actions']){const th=document.createElement('th');th.scope='col';th.textContent=label;headRow.append(th);}thead.append(headRow);const tbody=document.createElement('tbody');table.append(caption,thead,tbody);tableWrap.append(table);
 journal.append(journalSummary,journalIntro,journalActions,journalFilters,journalCount,journalCards,journalViews,comparison,tableWrap);
 const footer=document.createElement('p');footer.className='bio40-note';footer.textContent='The journal and draft clear when you leave private Biology or turn Share-safe on. Export the journal bundle before switching subjects or sharing. Source files are never changed. This app does not create calendar events.';
 form.append(src,pointsBox,lossBox,transferBox,actions,state,footer);root.append(title,intro,journal,form);host.append(root);
 function live(){try{return !disposed&&isCurrent()&&!privateBlocked();}catch{return false;}}
 function setStatus(message){if(live())state.textContent=message;}
 const pointInputs42=new WeakMap();
 function addPoint(value={}){
  const requestedId=String(value.id??''),id=/^[1-9]\d{0,5}$/.test(requestedId)?Number(requestedId):nextPoint;nextPoint=Math.max(nextPoint,id+1);const row=document.createElement('section');row.className='bio40-point';row.dataset.pointId=String(id);row.setAttribute('aria-labelledby','bio40-point-title-'+id);
  const head=document.createElement('div');head.className='bio40-point-head';const h=document.createElement('h4');h.id='bio40-point-title-'+id;h.textContent='Marking point '+(points.children.length+1);const remove=document.createElement('button');remove.type='button';remove.textContent='Remove point '+(points.children.length+1);remove.setAttribute('aria-label',remove.textContent);remove.addEventListener('click',()=>{if(!live())return;row.remove();renumber();refreshLossChoices();bioAudit40Draft=readData(false);setStatus('Point removed from this draft. Export a new copy if you want to keep the edit.');});head.append(h,remove);
  const g=document.createElement('div');g.className='bio40-grid';const criterion=field(g,'Scheme criterion','criterion-'+id,'textarea',{maxlength:1500});criterion.value=value.criterion||'';const evidence=field(g,'Evidence in my answer','evidence-'+id,'textarea',{maxlength:2000});evidence.value=value.evidence||'';const available=field(g,'Marks available for this point','available-'+id,'input',{type:'number',min:0.01,max:1000,step:'any'});available.value=value.available??'';const earned=field(g,'Marks I earned','earned-'+id,'input',{type:'number',min:0,max:1000,step:'any'});earned.value=value.earned??'';pointInputs42.set(row,{heading:h,remove,criterion,evidence,available,earned});row.append(head,g);points.append(row);renumber();refreshLossChoices();return row;
 }
 function renumber(){[...points.children].forEach((r,i)=>{pointInputs42.get(r).heading.textContent='Marking point '+(i+1);pointInputs42.get(r).remove.textContent='Remove point '+(i+1);pointInputs42.get(r).remove.setAttribute('aria-label','Remove point '+(i+1));});}
 function refreshLossChoices(selected=firstLost.value){firstLost.replaceChildren(new Option('Not determined yet','unknown'),new Option('No mark lost','none'));[...points.children].forEach((r,i)=>firstLost.add(new Option('Point '+(i+1),r.dataset.pointId)));firstLost.value=[...firstLost.options].some(o=>o.value===selected)?selected:'unknown';}
 function recalcWindow(){const raw=repairAt.value;if(!raw){retestWindow.textContent='Enter the actual repair completion time to calculate a 24–72 hour retest window.';return null;}const t=Date.parse(raw);if(!Number.isFinite(t)){retestWindow.textContent='Repair time is invalid. Check the actual local date and time.';return null;}const from=new Date(t+24*60*60*1000),to=new Date(t+72*60*60*1000);const fmt=d=>new Intl.DateTimeFormat('en-LK',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Colombo'}).format(d);retestWindow.textContent='Suggested delayed retest window: '+fmt(from)+' to '+fmt(to)+' (Sri Lanka time). This is guidance only; no calendar event is created.';return {from,to};}
 repairAt.addEventListener('input',()=>{if(live())recalcWindow();});
 add.addEventListener('click',()=>{if(!live())return;addPoint();setStatus('New blank marking point added.');});
 function readData(withTimestamp=true){
  const pointRows=[...points.children].map(r=>({id:r.dataset.pointId,criterion:pointInputs42.get(r).criterion.value.trim(),evidence:pointInputs42.get(r).evidence.value.trim(),available:pointInputs42.get(r).available.value,earned:pointInputs42.get(r).earned.value}));
  return {schema:'powerhouse.biology-paper2-audit',version:1,...(withTimestamp?{updatedAt:new Date().toISOString()}:{}),sources:{year:year.value,paperRef:qref.value.trim(),schemeRef:sref.value.trim(),question:qname.value.trim(),topic:topic.value.trim(),schemeConfirmed:verified.checked},attempt:{startedAt:started.value,minutes:minutes.value},points:pointRows,firstLostPoint:firstLost.value,errorFamily:error.value,firstLostWhy:lostWhy.value.trim(),repair:{completedAt:repairAt.value,action:repair.value.trim(),closedBookRewrite:rewrite.value.trim()},transfer:{sourceRef:transferRef.value.trim(),attemptedAt:transferAt.value,marks:transferScore.value,available:transferMax.value,unseen:unseen.checked,unaided:unaided.checked},retest:{plannedAt:planned.value,sourceRef:retestRef.value.trim(),attemptedAt:retestedAt.value,marks:retestScore.value,available:retestMax.value,resultNote:retestNote.value.trim()}};
 }
 function validate(d){
  const problems=[];if(!d.sources?.schemeConfirmed)problems.push('confirm that you matched the paper and marking scheme');if(!/^20(?:1[9]|2[0-5])$/.test(String(d.sources?.year)))problems.push('use an examination year from 2019 to 2025; 2026 official papers remain sealed');if(!d.sources?.paperRef)problems.push('enter the exact Paper II reference');if(!d.sources?.schemeRef)problems.push('enter the matching scheme reference');if(!d.sources?.question)problems.push('identify the question');if(!d.attempt?.startedAt)problems.push('enter the actual attempt time');if(!Array.isArray(d.points)||!d.points.length)problems.push('add at least one marking point');
  let earned=0,available=0,lost=false;for(const [i,p]of (d.points||[]).entries()){const a=Number(p.available),m=String(p.earned??'').trim()===''?NaN:Number(p.earned);if(!p.criterion)problems.push('enter the scheme criterion for point '+(i+1));if(!p.evidence)problems.push('enter your answer evidence for point '+(i+1));if(!Number.isFinite(a)||a<=0||!Number.isFinite(m)||m<0||m>a)problems.push('check the entered marks for point '+(i+1));else{available+=a;earned+=m;if(m<a)lost=true;}}
  if(!Number.isFinite(Date.parse(d.attempt?.startedAt||'')))problems.push('enter a valid actual attempt date and time');if(d.attempt?.minutes!==''&&d.attempt?.minutes!=null&&(!Number.isFinite(Number(d.attempt.minutes))||Number(d.attempt.minutes)<0||Number(d.attempt.minutes)>600))problems.push('check the time-used value');
  if(lost&&d.firstLostPoint==='none')problems.push('choose the first lost point, or mark it as not determined');if(!lost&&!['unknown','none'].includes(d.firstLostPoint))problems.push('the selected first-lost point has no entered mark loss');if(lost&&d.firstLostPoint!=='unknown'&&d.firstLostPoint!=='none'){const first=(d.points||[]).find(p=>String(p.id)===String(d.firstLostPoint));if(!first||Number(first.earned)>=Number(first.available))problems.push('the selected first-lost point has no entered mark loss');}if(d.firstLostPoint==='unknown'&&lost&&!d.firstLostWhy)problems.push('briefly record why the first lost mark is not yet determined');
  if(d.retest?.plannedAt&&!d.repair?.completedAt)problems.push('enter the actual repair completion time before planning the delayed retest');if(d.repair?.completedAt&&d.retest?.plannedAt){const win=new Date(Date.parse(d.repair.completedAt)),plan=new Date(Date.parse(d.retest.plannedAt));const delta=plan-win;if(!Number.isFinite(delta)||delta<86400000||delta>259200000)problems.push('planned retest must fall 24 to 72 hours after repair completion');}
  for(const [name,score,max] of [['transfer',d.transfer?.marks,d.transfer?.available],['retest',d.retest?.marks,d.retest?.available]])if(score!==''&&score!=null){const m=Number(score),a=Number(max);if(!Number.isFinite(m)||!Number.isFinite(a)||a<=0||m<0||m>a)problems.push('check the '+name+' marks and denominator');}
  return {problems,earned,available};
 }
 function sanitizeRecord(d){
  if(d?.schema!=='powerhouse.biology-paper2-audit'||d?.version!==1||(d.points!==undefined&&!Array.isArray(d.points))||(d.points?.length||0)>50)throw Error('This is not a supported Biology audit record. Your draft was not changed.');
  const only=(o,allowed)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('This record has unsupported fields. Your source file was not changed.');};
  const source=d.sources||{},attempt=d.attempt||{},repair=d.repair||{},transfer=d.transfer||{},retest=d.retest||{},sourcePoints=d.points||[];only(d,['schema','version','updatedAt','sources','attempt','points','firstLostPoint','errorFamily','firstLostWhy','repair','transfer','retest']);only(source,['year','topic','paperRef','schemeRef','question','schemeConfirmed']);only(attempt,['startedAt','minutes']);only(repair,['completedAt','action','closedBookRewrite']);only(transfer,['sourceRef','attemptedAt','marks','available','unseen','unaided']);only(retest,['plannedAt','sourceRef','attemptedAt','marks','available','resultNote']);
  const str=(x,n)=>{if(x===undefined||x===null)return '';if(typeof x!=='string'||x.length>n)throw Error('The record contains invalid or overlong text. Your draft was not changed.');return x;};
  const stamp=x=>{const s=str(x,40);if(s&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s)||!Number.isFinite(Date.parse(s))))throw Error('A date or time in the record is invalid. Your draft was not changed.');return s;};
  const numeric=x=>{if(x===undefined||x===null||x==='')return '';if(!['string','number'].includes(typeof x)||!String(x).trim()||String(x).length>30||!Number.isFinite(Number(x)))throw Error('A numeric entry in the record is invalid. Your draft was not changed.');return String(x);};
  const yearValue=str(String(source.year??''),4);if(yearValue&&!/^20(?:1[9]|2[0-5])$/.test(yearValue))throw Error('Only 2019–2025 audit records can be opened here; 2026 official papers remain sealed. Your draft was not changed.');if(source.schemeConfirmed!==undefined&&typeof source.schemeConfirmed!=='boolean')throw Error('The source-match flag is invalid. Your draft was not changed.');
  const pointIds=new Set();const pointsValue=sourcePoints.map((p,i)=>{if(!p||typeof p!=='object'||Array.isArray(p))throw Error('A marking point was unreadable. Your draft was not changed.');only(p,['id','criterion','evidence','available','earned']);const id=p.id===undefined?String(i+1):str(String(p.id),6);if(!/^[1-9]\d{0,5}$/.test(id)||pointIds.has(id))throw Error('Marking point identifiers are invalid or repeated. Your draft was not changed.');pointIds.add(id);const row={id,criterion:str(p.criterion,1500),evidence:str(p.evidence,2000),available:numeric(p.available),earned:numeric(p.earned)};const a=Number(row.available),m=Number(row.earned);if(row.available!==''&&(!Number.isFinite(a)||a<=0)||row.earned!==''&&(!Number.isFinite(m)||m<0)||row.earned!==''&&row.available!==''&&m>a)throw Error('Entered marks are invalid. Your draft was not changed.');return row;});
  const errorValue=str(d.errorFamily||'',40);if(!['','omission','concept','causal','terminology','data','diagram','time','other'].includes(errorValue))throw Error('An error category is unsupported. Your draft was not changed.');
  const lost=str(d.firstLostPoint||'unknown',40);if(!['none','unknown',...pointsValue.map(p=>p.id)].includes(lost))throw Error('The first lost-point selection is invalid. Your draft was not changed.');
  const out={schema:'powerhouse.biology-paper2-audit',version:1,...(d.updatedAt?{updatedAt:stamp(d.updatedAt)}:{}),sources:{year:yearValue,topic:str(source.topic,160),paperRef:str(source.paperRef,300),schemeRef:str(source.schemeRef,300),question:str(source.question,240),schemeConfirmed:source.schemeConfirmed===true},attempt:{startedAt:stamp(attempt.startedAt),minutes:numeric(attempt.minutes)},points:pointsValue,firstLostPoint:lost,errorFamily:errorValue,firstLostWhy:str(d.firstLostWhy,1500),repair:{completedAt:stamp(repair.completedAt),action:str(repair.action,2000),closedBookRewrite:str(repair.closedBookRewrite,3000)},transfer:{sourceRef:str(transfer.sourceRef,300),attemptedAt:stamp(transfer.attemptedAt),marks:numeric(transfer.marks),available:numeric(transfer.available),unseen:transfer.unseen===true,unaided:transfer.unaided===true},retest:{plannedAt:stamp(retest.plannedAt),sourceRef:str(retest.sourceRef,300),attemptedAt:stamp(retest.attemptedAt),marks:numeric(retest.marks),available:numeric(retest.available),resultNote:str(retest.resultNote,1500)}};
  if(out.attempt.minutes!==''&&(Number(out.attempt.minutes)<0||Number(out.attempt.minutes)>600))throw Error('The time-used value is invalid. Your draft was not changed.');for(const [name,x] of [['transfer',out.transfer],['retest',out.retest]])if(x.marks!==''&&x.available!==''&&(!Number.isFinite(Number(x.available))||Number(x.available)<=0||Number(x.marks)<0||Number(x.marks)>Number(x.available)))throw Error('The '+name+' marks are invalid. Your draft was not changed.');
  return out;
 }
 function importData(raw){
  const d=sanitizeRecord(raw);
  // Sanitize the complete record before touching any input. A malformed later
  // field can never leave the editor half-replaced.
  year.value=d.sources.year;topic.value=d.sources.topic;qref.value=d.sources.paperRef;sref.value=d.sources.schemeRef;qname.value=d.sources.question;verified.checked=d.sources.schemeConfirmed===true;started.value=d.attempt.startedAt;minutes.value=d.attempt.minutes;repairAt.value=d.repair.completedAt;repair.value=d.repair.action;rewrite.value=d.repair.closedBookRewrite;lostWhy.value=d.firstLostWhy;error.value=d.errorFamily;
  points.replaceChildren();nextPoint=1;for(const p of d.points)addPoint(p);refreshLossChoices(d.firstLostPoint);
  for(const [node,value] of [[transferRef,d.transfer.sourceRef],[transferAt,d.transfer.attemptedAt],[transferScore,d.transfer.marks],[transferMax,d.transfer.available],[planned,d.retest.plannedAt],[retestRef,d.retest.sourceRef],[retestedAt,d.retest.attemptedAt],[retestScore,d.retest.marks],[retestMax,d.retest.available],[retestNote,d.retest.resultNote]])node.value=value;
  unseen.checked=d.transfer.unseen;unaided.checked=d.transfer.unaided;recalcWindow();bioAudit40Draft=readData(false);
 }
 const workTypes=[['Not classified','unclassified'],['Official past-paper attempt','official'],['Mock examination','mock'],['Class or school assessment','class'],['Question practice / preparation','preparation'],['Fresh transfer or retest','transfer']];

 function journalFingerprint(record){const copy={...record};delete copy.updatedAt;return JSON.stringify(copy);}
 function parseJournal(raw){
  if(raw?.schema==='powerhouse.biology-paper2-audit')return [{record:sanitizeRecord(raw),workType:'unclassified'}];
  if(raw?.schema!=='powerhouse.biology-paper2-journal'||raw.version!==1||!Array.isArray(raw.records)||raw.records.length>200)throw Error('Unsupported journal or audit schema. The entire selected batch was left out.');
  const only=(o,allowed)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('This journal contains unsupported fields. No records were imported.');};
  only(raw,['schema','version','updatedAt','records']);if(raw.updatedAt!==undefined&&raw.updatedAt!==null&&raw.updatedAt!==''&&(typeof raw.updatedAt!=='string'||raw.updatedAt.length>40||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(raw.updatedAt)||!Number.isFinite(Date.parse(raw.updatedAt))))throw Error('The journal update time is invalid. No records were imported.');
  return raw.records.map(item=>{only(item,['workType','record']);if(!workTypes.some(x=>x[1]===item.workType))throw Error('A work category is unknown. No records were imported.');return {record:sanitizeRecord(item.record),workType:item.workType};});
 }
 function journalFiltered(){const q=filterTopic.value.trim().toLocaleLowerCase(),from=filterFrom.value,to=filterTo.value;return bioJournal41Entries.filter(entry=>{const r=entry.record,d=String(r.attempt?.startedAt||'').slice(0,10),search=(String(r.sources?.topic||'')+' '+String(r.sources?.question||'')).toLocaleLowerCase();return (!q||search.includes(q))&&(!from||d>=from)&&(!to||d<=to);});}
 function journalUnique(entries){const seen=new Set(),out=[];for(const e of entries){const k=journalFingerprint(e.record);if(seen.has(k))continue;seen.add(k);out.push(e);}return out;}
 function hasLoss(r){return (r.points||[]).some(p=>p.available!==''&&p.earned!==''&&Number.isFinite(Number(p.available))&&Number.isFinite(Number(p.earned))&&Number(p.available)>0&&Number(p.earned)>=0&&Number(p.earned)<Number(p.available));}
 function needsRepair(r){return hasLoss(r)&&(!r.repair?.completedAt||!r.repair?.action||!r.repair?.closedBookRewrite);}
 function retestDue(r,now=Date.now()){if(!r.repair?.completedAt||!r.retest?.plannedAt||r.retest?.attemptedAt)return false;const delta=Date.parse(r.retest.plannedAt)-Date.parse(r.repair.completedAt);return Number.isFinite(delta)&&delta>=86400000&&delta<=259200000&&Date.parse(r.retest.plannedAt)<=now;}
 function recordTitle(r){return (r.sources?.topic||'Topic not entered')+' · '+(r.sources?.question||'Question not titled');}
 function markTotal(r){const rows=r.points||[],complete=rows.length>0&&rows.every(p=>p.available!==''&&p.earned!==''&&Number.isFinite(Number(p.available))&&Number.isFinite(Number(p.earned))&&Number(p.available)>0&&Number(p.earned)>=0&&Number(p.earned)<=Number(p.available));return complete?rows.reduce((t,p)=>({complete:true,earned:t.earned+Number(p.earned),available:t.available+Number(p.available)}),{complete:true,earned:0,available:0}):{complete:false,earned:0,available:0};}
 function renderJournal(){
  if(!live())return;
  const filtered=journalFiltered(),unique=journalUnique(filtered),repairs=unique.filter(e=>needsRepair(e.record)),due=unique.filter(e=>retestDue(e.record)),groups=new Map();
  for(const e of unique){const r=e.record,topic=String(r.sources.topic||'').trim(),family=String(r.errorFamily||'').trim();if(!topic||!family)continue;const key=topic.toLocaleLowerCase()+'\u0000'+family;const g=groups.get(key)||{topic,family,count:0};g.count++;groups.set(key,g);}
  const recurring=[...groups.values()].filter(g=>g.count>=2).sort((a,b)=>b.count-a.count||a.topic.localeCompare(b.topic));
  journalCount.textContent=filtered.length+' imported records · '+unique.length+' unique attempts in this filter. Exact duplicate files remain visible and count once.';
  journalExport.disabled=bioJournal41Entries.length===0;
  journalCards.replaceChildren();
  const exam=unique.filter(e=>['official','mock','class'].includes(e.workType)),prep=unique.filter(e=>['preparation','transfer'].includes(e.workType)),unclassified=unique.filter(e=>e.workType==='unclassified');
  const sums=list=>list.reduce((t,e)=>{const m=markTotal(e.record);if(m.complete){t.count++;t.earned+=m.earned;t.available+=m.available;}return t;},{count:0,earned:0,available:0});
  const makeCard=(label,value,detail)=>{const c=document.createElement('div');c.className='bio41-card';const strong=document.createElement('strong');strong.textContent=String(value);const span=document.createElement('span');span.textContent=label;const small=document.createElement('small');small.textContent=detail;c.append(strong,span,small);journalCards.append(c);};
  const es=sums(exam),ps=sums(prep);makeCard('Exam work · self-classified',es.count+' fully marked',exam.length+' attempts · '+es.earned+' / '+es.available+' marks');makeCard('Preparation · self-classified',ps.count+' fully marked',prep.length+' attempts · '+ps.earned+' / '+ps.available+' marks');makeCard('Not classified',unclassified.length,'Classification remains unknown');makeCard('Repairs unfinished',repairs.length,'Known lost marks without a completed repair and rewrite');makeCard('Retests due',due.length,'Valid 24–72 hour window passed; no retest attempt recorded');
  const fillList=(list,entries,empty,kind)=>{list.replaceChildren();if(!entries.length){const li=document.createElement('li');li.textContent=empty;list.append(li);return;}for(const e of entries){const li=document.createElement('li'),r=e.record;let detail=recordTitle(r)+' · '+String(r.attempt.startedAt||'Attempt time missing');if(kind==='due')detail+=' · planned '+String(r.retest.plannedAt||'');if(kind==='repair')detail+=' · '+String(r.errorFamily||'error not classified');li.textContent=detail;list.append(li);}};
  fillList(repairList,repairs,'No unfinished repair records in this filter.','repair');fillList(dueList,due,'No due retests in this filter.','due');
  errorList.replaceChildren();if(!recurring.length){const li=document.createElement('li');li.textContent='No repeated topic and error-family pair in this filter.';errorList.append(li);}else for(const g of recurring){const li=document.createElement('li');li.textContent=g.topic+' · '+g.family+' · '+g.count+' distinct attempts';errorList.append(li);}
  comparison.replaceChildren();const compareNote=document.createElement('p');compareNote.className='bio40-note';compareNote.textContent='Recorded work categories are your own classifications. Marks are entered by you and are not independently checked. Unclassified records stay outside both totals.';comparison.append(compareNote);renderBiologyChange48(comparison,filtered,bioJournal41Entries);
  tbody.replaceChildren();if(!filtered.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='Import one or more audit JSON files to build this private working view. Missing records are not treated as zero.';tr.append(td);tbody.append(tr);}
  const seen=new Set();for(const entry of [...filtered].sort((a,b)=>String(b.record.attempt.startedAt).localeCompare(String(a.record.attempt.startedAt)))){const r=entry.record,sig=journalFingerprint(r),duplicate=seen.has(sig);seen.add(sig);const tr=document.createElement('tr');tr.dataset.recordId=String(entry.id);const attempt=document.createElement('td');attempt.textContent=r.attempt.startedAt||'Attempt time missing';const about=document.createElement('td');about.textContent=recordTitle(r)+' · '+String(r.sources.paperRef||'paper reference missing');const total=markTotal(r),marks=document.createElement('td');marks.textContent=total.complete?total.earned+' / '+total.available:'Marks incomplete';const attention=document.createElement('td');const planned=r.retest?.plannedAt,anchor=r.repair?.completedAt,delta=planned&&anchor?Date.parse(planned)-Date.parse(anchor):NaN;attention.textContent=needsRepair(r)?'Repair and rewrite unfinished':retestDue(r)?'Retest due':!total.complete?'Attempt or marking incomplete':planned&&!Number.isFinite(delta)?'Retest timing is incomplete':planned&&(delta<86400000||delta>259200000)?'Retest window needs correction':r.retest?.attemptedAt&&r.retest?.marks===''?'Retest attempted; marks incomplete':planned?'Retest scheduled':'No open repair/retest flag';const category=document.createElement('td'),select=document.createElement('select');select.setAttribute('aria-label','Self-classify '+recordTitle(r));for(const [label,value]of workTypes)select.add(new Option(label,value));select.value=entry.workType;select.addEventListener('change',()=>{if(!live())return;entry.workType=select.value;renderJournal();});category.append(select);if(duplicate){const mark=document.createElement('small');mark.className='bio41-duplicate';mark.textContent='Possible duplicate · excluded from summaries';category.append(mark);}const actionCell=document.createElement('td'),edit=document.createElement('button');edit.type='button';edit.textContent='Open to edit';edit.addEventListener('click',()=>{if(!live())return;importData(entry.record);bioAudit40EditingId=entry.id;bioAudit40Draft=readData(false);setStatus('Loaded this record into the editor. Saving changes updates only this in-memory copy; the original file remains unchanged.');form.scrollIntoView({block:'start',behavior:'smooth'});qref.focus();});actionCell.append(edit);tr.append(attempt,about,marks,attention,category,actionCell);tbody.append(tr);}
 }
 function addOrUpdateJournal(){if(!live())return;const data=readData(),validation=validate(data);if(validation.problems.length){setStatus('Finish these fields before adding the attempt: '+validation.problems.join('; ')+'.');return;}let entry=bioJournal41Entries.find(e=>e.id===bioAudit40EditingId);if(entry){entry.record=sanitizeRecord(data);setStatus('Updated the in-memory journal copy. Its original file was not changed. Export a fresh record or journal bundle to keep the edits.');}else{entry={id:++bioJournal41Seq,record:sanitizeRecord(data),workType:'unclassified'};bioJournal41Entries.push(entry);setStatus('Added this attempt to the in-memory journal. Export a journal bundle to keep it after leaving this tab.');}bioAudit40EditingId=null;bioAudit40Draft=readData(false);renderJournal();}
 journalSave.addEventListener('click',addOrUpdateJournal);
 journalInput.addEventListener('change',async()=>{const ticket=++journalImportTicket,files=[...(journalInput.files||[])];if(!files.length||!live())return;const bytes=files.reduce((n,f)=>n+f.size,0);if(files.length>100||bytes>8*1024*1024||files.some(f=>f.size>2*1024*1024)){journalCount.textContent='Nothing imported. Select at most 100 JSON files, no file larger than 2 MB and no more than 8 MB total.';journalInput.value='';return;}try{const staged=[];for(const file of files){const raw=await file.text();if(!live()||ticket!==journalImportTicket)return;const parsed=JSON.parse(raw);staged.push(...parseJournal(parsed));if(staged.length+bioJournal41Entries.length>200)throw Error('This view is limited to 200 records. No files were imported.');}if(!live()||ticket!==journalImportTicket)return;const next=bioJournal41Entries.slice();for(const item of staged){const entry={id:++bioJournal41Seq,record:item.record,workType:item.workType};next.push(entry);}if(next.length>200)throw Error('This view is limited to 200 records. No files were imported.');bioJournal41Entries=next;renderJournal();setStatus(staged.length+' record'+(staged.length===1?'':'s')+' imported into this tab. The selected files were not changed.');}catch(err){if(live()&&ticket===journalImportTicket)journalCount.textContent='Nothing imported; the existing list and draft are unchanged. '+String(err?.message||'Check the selected files.');}finally{if(live()&&ticket===journalImportTicket)journalInput.value='';}});
 for(const control of [filterTopic,filterFrom,filterTo])control.addEventListener('input',renderJournal);
 for(const control of [filterFrom,filterTo])control.addEventListener('change',renderJournal);
 journalExport.addEventListener('click',()=>{if(!live()||!bioJournal41Entries.length)return;const bundle={schema:'powerhouse.biology-paper2-journal',version:1,updatedAt:new Date().toISOString(),records:bioJournal41Entries.map(e=>({workType:e.workType,record:e.record}))};const body=JSON.stringify(bundle,null,2)+'\n';if(new Blob([body]).size>8*1024*1024){journalCount.textContent='Bundle exceeds 8 MB. Export smaller groups of audit records. No record was changed.';return;}downloadFile('private-paper-biology-journal.json',body,'application/json');setStatus('Journal bundle download requested. Confirm the new file exists; earlier files are not overwritten.');});
 function reportMarkdown(d,result){const clean=x=>String(x??'').replace(/[\r\n]+/g,' ').replace(/\|/g,'\\|');const lines=['# Biology Paper II written-answer audit','',`- Examination year: ${clean(d.sources.year)}`,`- Paper reference: ${clean(d.sources.paperRef)}`,`- Marking-scheme reference: ${clean(d.sources.schemeRef)}`,`- Question: ${clean(d.sources.question)}`,`- Topic: ${clean(d.sources.topic)||'Not entered'}`,`- Attempt time: ${clean(d.attempt.startedAt)}`,`- Time used: ${clean(d.attempt.minutes)||'Not entered'} minutes`,'',`- Learner-entered total: ${result.earned} / ${result.available}`,`- First lost point: ${clean(d.firstLostPoint)}`,`- Error family: ${clean(d.errorFamily)||'Not entered'}`,`- First-loss diagnosis: ${clean(d.firstLostWhy)||'Not entered'}`,'','## Marking points',''];for(const [i,p]of d.points.entries())lines.push(`### Point ${i+1}`,`Scheme criterion: ${clean(p.criterion)}`,`My answer evidence: ${clean(p.evidence)}`,`Marks entered: ${clean(p.earned)} / ${clean(p.available)}`,'');lines.push('## Repair and transfer','',`Repair completed: ${clean(d.repair.completedAt)||'Not entered'}`,`Repair: ${clean(d.repair.action)||'Not entered'}`,`Closed-book rewrite: ${clean(d.repair.closedBookRewrite)||'Not entered'}`,`Fresh transfer reference: ${clean(d.transfer.sourceRef)||'Not entered'}`,`Fresh transfer result: ${clean(d.transfer.marks)} / ${clean(d.transfer.available)}`,`Unseen question confirmed: ${d.transfer.unseen?'Yes':'No'}`,`Unaided attempt confirmed: ${d.transfer.unaided?'Yes':'No'}`,`Planned retest: ${clean(d.retest.plannedAt)||'Not entered'}`,`Retest reference: ${clean(d.retest.sourceRef)||'Not entered'}`,`Retest result: ${clean(d.retest.marks)} / ${clean(d.retest.available)}`,`Retest note: ${clean(d.retest.resultNote)||'Not entered'}`,'','Self-entered study record. Scores and source matching have not been independently verified. 2026 official papers remain sealed until July 2027.');return lines.join('\n');}
 function produce(kind){if(!live())return;const d=readData(),v=validate(d);if(v.problems.length){setStatus('Finish these fields first: '+v.problems.join('; ')+'.');const first= form.querySelector(':invalid')||(!verified.checked?verified:(!qref.value?qref:(!sref.value?sref:(!qname.value?qname:started))));first?.focus();return;}const due=recalcWindow();if(due&&d.retest.plannedAt){const t=Date.parse(d.retest.plannedAt);if(t<due.from.getTime()||t>due.to.getTime()){setStatus('The planned retest must be within the 24–72 hour window shown above.');planned.focus();return;}}if(kind==='json'){downloadFile('private-paper-biology-audit.json',JSON.stringify(d,null,2)+'\n','application/json');setStatus('Editable record download requested. Confirm the new file exists in worksheet-exports; an older file was not overwritten.');}else{downloadFile('private-paper-biology-audit.md',reportMarkdown(d,v),'text/markdown;charset=utf-8');setStatus('Readable review download requested. Confirm the file exists before leaving this paper.');}}
 save.addEventListener('click',()=>produce('json'));report.addEventListener('click',()=>produce('md'));
 fresh.addEventListener('click',()=>{if(!live())return;const d=readData(false),hasDraft=Boolean(d.sources.paperRef||d.sources.schemeRef||d.sources.question||d.points.some(p=>p.criterion||p.evidence||p.available||p.earned)||d.repair.action||d.repair.closedBookRewrite);if(hasDraft&&!confirm('Clear this in-memory editor draft? The imported source file and journal records will stay unchanged.'))return;form.reset();year.value=String(Math.min(2025,Math.max(2019,Number(selectedYear)||2019)));points.replaceChildren();nextPoint=1;addPoint();firstLost.value='unknown';error.value='';bioAudit40EditingId=null;bioAudit40Draft=readData(false);state.textContent='Blank attempt ready. No existing record or file was changed.';});
 importFile.addEventListener('change',async()=>{const ticket=++readTicket;const file=importFile.files?.[0];if(!file||!live())return;if(file.size>1048576){setStatus('That file is over 1 MB. The file was not opened.');importFile.value='';return;}try{const raw=await file.text();if(!live()||ticket!==readTicket)return;const parsed=JSON.parse(raw);importData(parsed);bioAudit40EditingId=null;if(!live()||ticket!==readTicket)return;setStatus('Record loaded into this editor. The selected file and any earlier export remain unchanged. Check it, then download a new copy after edits.');}catch(err){if(live()&&ticket===readTicket)setStatus('Could not open this record. The selected file and current exports were left unchanged. '+String(err?.message||'Check the JSON file.'));}finally{if(live()&&ticket===readTicket)importFile.value='';}});
 const cached=bioAudit40Draft;
 if(cached){year.value=cached.sources?.year||year.value;topic.value=cached.sources?.topic||'';qref.value=cached.sources?.paperRef||'';sref.value=cached.sources?.schemeRef||'';qname.value=cached.sources?.question||'';verified.checked=cached.sources?.schemeConfirmed===true;started.value=cached.attempt?.startedAt||'';minutes.value=cached.attempt?.minutes||'';if(cached.points?.length){points.replaceChildren();nextPoint=1;for(const p of cached.points)addPoint(p);}firstLost.value=cached.firstLostPoint||'unknown';refreshLossChoices(cached.firstLostPoint||'unknown');error.value=cached.errorFamily||'';lostWhy.value=cached.firstLostWhy||'';repairAt.value=cached.repair?.completedAt||'';repair.value=cached.repair?.action||'';rewrite.value=cached.repair?.closedBookRewrite||'';transferRef.value=cached.transfer?.sourceRef||'';transferAt.value=cached.transfer?.attemptedAt||'';transferScore.value=cached.transfer?.marks||'';transferMax.value=cached.transfer?.available||'';unseen.checked=cached.transfer?.unseen===true;unaided.checked=cached.transfer?.unaided===true;planned.value=cached.retest?.plannedAt||'';retestRef.value=cached.retest?.sourceRef||'';retestedAt.value=cached.retest?.attemptedAt||'';retestScore.value=cached.retest?.marks||'';retestMax.value=cached.retest?.available||'';retestNote.value=cached.retest?.resultNote||'';recalcWindow();}
 else addPoint();
 const remember=()=>{if(live())bioAudit40Draft=readData(false);};form.addEventListener('input',remember);form.addEventListener('change',remember);
 add.addEventListener('click',()=>{if(live())bioAudit40Draft=readData(false);});
 renderJournal();
 function dispose(){disposed=true;readTicket++;journalImportTicket++;root.replaceChildren();root.remove?.();}
 return dispose;
}
})();
