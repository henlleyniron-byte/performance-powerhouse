(()=>{'use strict';
const M=PowerhousePractical,$=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params=new URLSearchParams(location.search);let share=params.getAll('share').includes('1'),catalog,store,progress,blocked=false,active='',stage='original',chainId='',locked=null,pendingImport=null,recoveryExported=false,exportUrl=null;
const title=v=>v[0].toUpperCase()+v.slice(1),status=r=>r?.mode?({T:'T · Theory studied',D:'D · Supplied data analysed',P:'P · Supervised performance recorded'}[r.mode]):'Not yet studied';
function notify(message,bad=false){$('notice').textContent=message;$('notice').classList.toggle('bad',bad);}
// Every switch ends the previous view, including any unfinished file or clipboard operation.
const clinicLinks = document.querySelectorAll('a[href="./clinic/"]');
let view = 0;
function clearBackup() {
  pendingImport = null;
  recoveryExported = false;
  $('import-dialog').close();
  $('export-dialog').close();
  $('import-file').value = '';
  $('import-preview').textContent = '';
  $('export-json').value = '';
  $('export-notice').textContent = '';
  if (exportUrl) URL.revokeObjectURL(exportUrl);
  exportUrl = null;
  $('export-download').removeAttribute('href');
}
function loadProgress() {
  // Use a blank in-memory record for public questions, even if storage is unavailable.
  store = null;
  progress = M.blank(catalog);
  blocked = false;
  if (share) return;
  try {
    store = M.store(localStorage,catalog);
    progress = store.get();
  } catch (error) {
    blocked = true;
    notify('Stored progress could not be read. Saving is blocked; export the original recovery bytes. '+error.message,true);
  }
}
function syncShare(initial = false) {
  view++;
  document.body.classList.toggle('share-safe',share);
  $('share').setAttribute('aria-pressed',String(share));
  $('share').textContent = share ? 'Return to private view' : 'Share-safe view';
  $('home').href = share ? '../?share=1' : '../';
  // Copy link and Open in new tab can bypass the shell's click handler.
  for (const link of clinicLinks) {
    link.href = share ? './clinic/?share=1' : './clinic/';
  }
  $('private-backup').hidden = share;
  $('continue').hidden = share;
  $('status').disabled = $('error').disabled = share;
  locked = null;
  clearBackup();
  const url = new URL(location.href);
  if (share) {
    const activity = active || (!catalog ? params.get('activity') : '');
    url.search = '?share=1';
    if (activity) url.searchParams.set('activity',activity);
    stage = 'original';
    chainId = '';
    $('status').value = $('error').value = 'all';
    $('query').value = '';
    // A closed activity may still contain a private draft in its hidden controls.
    $('activity').replaceChildren();
    notify('Share-safe view. Personal progress is hidden.');
  } else if (url.searchParams.getAll('share').includes('1')) {
    url.searchParams.delete('share');
  }
  if (url.href !== location.href) history.replaceState(history.state,'',url.href);
  if (!catalog) return;
  loadProgress();
  renderSummary();
  renderResults();
  if (active) openActivity(active,initial);
  if (!share && !blocked) notify(navigator.onLine
    ? 'V3 catalog validated · 126 activities · browser-local progress · no automatic marks.'
    : 'Offline cached catalog loaded. External PDFs require a connection.');
}
function save(next){if(share||blocked)throw Error('Saving is unavailable in this view.');store.save(next);progress=store.get();}
function editRecord(fn){const next=store.get(),a=catalog.activities.find(a=>a.id===active),r=M.record(next,a);fn(r);next.records[a.id]=r;save(next);}
function pending(){return M.queue(progress);}
function renderSummary(){
 const queue=share?[]:pending();$('summary').innerHTML=Object.entries(M.COUNTS).map(([s,n])=>{
  const rows=share?[]:Object.values(progress.records).filter(r=>r.subject===s),count=m=>rows.filter(r=>r.mode===m).length;
  return '<article class="subject-card" style="border-top-color:var(--'+({biology:'bio',chemistry:'chem',physics:'phys'}[s])+')"><h3>'+title(s)+'<strong>'+n+'</strong></h3><p>'+(share?'Private progress hidden':(n-rows.filter(r=>r.mode).length)+' not yet studied · '+count('T')+' theory')+'</p><p>'+(share?'Public activity catalog':count('D')+' supplied data · '+count('P')+' performed')+'</p><p>'+(share?'Student-prepared companions':new Set(queue.filter(q=>q.subject===s).map(q=>q.activityId)).size+' activities awaiting correction / retest')+'</p><button data-subject="'+s+'">Browse '+title(s)+'</button></article>';
 }).join('');$('summary').querySelectorAll('[data-subject]').forEach(b=>b.onclick=()=>{$('subject').value=b.dataset.subject;renderResults();$('catalog').scrollIntoView();});$('continue').disabled=share||blocked;
}
function renderResults(){
 const q=share?[]:pending(),mode=$('status').value,error=$('error').value;
 const rows=M.search(catalog,$('query').value,$('subject').value).filter(a=>{
  const r=share?null:progress.records[a.id];return (mode==='all'||(mode==='unset'?!r?.mode:mode==='pending'?q.some(x=>x.activityId===a.id):r?.mode===mode))&&(error==='all'||M.categories(a).includes(error)||r?.attempts.some(t=>t.errorFamily===error));
 });$('result-count').textContent=rows.length+' activities';
 $('results').innerHTML=rows.length?rows.map(a=>'<article class="catalog-card"><span class="tag">'+esc(title(a.subject))+' · NIE '+esc(a.nie_number)+' · printed p. '+a.nie_print_page+'</span><h3>'+esc(a.title)+'</h3><p class="small">'+(share?'Private evidence hidden':esc(status(progress.records[a.id]))+(q.some(x=>x.activityId===a.id)?' · Correction / retest pending':''))+'</p><button data-open="'+esc(a.id)+'">Attempt question <span aria-hidden="true">→</span></button></article>').join(''):'<p class="notice">No matching practicals. Try a different subject, phrase, NIE number or printed page.</p>';
 $('results').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{stage='original';chainId='';openActivity(b.dataset.open);});
}
const options=(selected,items)=>items.map(([v,n])=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(n)+'</option>').join('');
// Ignore events retained from an activity that has since closed or been replaced.
function currentActivity(event) {
  return !share && !$('activity').hidden && event?.currentTarget?.isConnected;
}
function openActivity(id,scroll=true){
 const a=catalog.activities.find(a=>a.id===id);if(!a){notify('That activity reference is not in the verified catalog.',true);return;}
 active=id;locked=null;const r=M.record(progress,a),draft=share?null:r.draft;
 if(draft){stage=draft.stage;chainId=draft.chainId;}else if(chainId&&!r.chains[chainId]){stage='original';chainId='';}
 const chain=r.chains[chainId],check=chain?M.assess(r,chain):null;
 $('activity').hidden=false;
 $('activity').innerHTML='<div class="section-heading"><p class="eyebrow">'+esc(title(a.subject))+' · NIE '+esc(a.nie_number)+' · '+esc(a.id)+'</p><button id="close-activity">Close activity</button></div><h2 id="activity-title" tabindex="-1">'+esc(a.title)+'</h2><p class="small">Paraphrased study title · NIE printed page '+a.nie_print_page+' (not the PDF viewer page) · <a href="'+esc(a.handbook_url)+'" target="_blank" rel="noreferrer">Original NIE handbook ↗</a></p>'+
 (share?'<p class="notice">Share-safe view: personal evidence, answers, notes and practice history are hidden. Browse the public question and study guidance here.</p>':'<p class="tag">'+esc(status(r))+' · Formative practice marks; never official examination grades.</p>')+
 '<p><a class="button" href="./clinic/?activity='+encodeURIComponent(a.id)+(share?'&amp;share=1':'')+'">Attempt this activity’s V5 data case →</a></p>'+
 '<h3>'+(stage==='original'?'One-minute retrieval':esc(check?.label||'Verification check'))+'</h3><p class="question">'+esc(a.recall_question)+'</p><p class="prompt-parts">For a three-mark response: explain the scientific principle; use evidence and reasoning; identify a limitation or conclusion the evidence cannot support.</p>'+
 (share?'':'<form id="attempt-form"><label>Check being attempted<select id="stage">'+options(stage,[['original','Original retrieval question'],['reattempt','Closed-book reattempt of a chosen error'],['transfer','Fresh unseen transfer'],['delayed','Delayed unseen retest']])+'</select></label><label id="chain-label" '+(stage==='original'?'hidden':'')+'>Exact original error<select id="chain">'+options(chainId,[['','Choose an original error'],...Object.values(r.chains).map(c=>[c.originalId,r.attempts.find(t=>t.id===c.originalId)?.date+' · '+c.diagnosis+' · '+c.originalId])])+'</select></label><p class="small" id="stage-note">'+esc(check?.next||'Attempt from memory before opening the study guidance.')+'</p>'+
 (['transfer','delayed'].includes(stage)?'<label>Different unseen question, supplied by your teacher or verified source<textarea id="custom-question" maxlength="6000" required>'+esc(draft?.question||'')+'</textarea></label><p class="small">Use a different question testing this same weakness. The catalog question is familiar and cannot count as fresh transfer.</p>':'')+
 '<label>Your answer<textarea id="response" maxlength="6000" placeholder="Write your reasoning before viewing the model response." required>'+esc(draft?.answer||'')+'</textarea></label><label class="check"><input id="unaided" type="checkbox">I wrote this answer without notes, AI or the model response.</label><label class="check"><input id="guessed" type="checkbox">My answer contains a guess.</label>'+(['transfer','delayed'].includes(stage)?'<label class="check"><input id="novel" type="checkbox" required>I had not seen this different question or its answer before this attempt.</label>':'')+'<div class="actions"><button class="primary" type="submit" '+(blocked?'disabled':'')+'>Finish attempt · open marking</button><button id="save-draft" type="button" '+(blocked?'disabled':'')+'>Save unfinished answer</button></div></form>')+
 '<button id="study-reveal">Reveal study guidance without awarding marks</button><div id="marking" hidden></div><div id="guidance" hidden><div class="answer"><h3>Model response to the catalog retrieval question</h3><p>'+esc(a.recall_answer)+'</p></div><h3>Scientific principle</h3><p>'+esc(a.principle)+'</p><h3>Evidence and observation guidance</h3><p>'+esc(a.record_guidance)+'</p><p class="small">Suggested observation headings: '+a.observation_columns.map(esc).join(' · ')+'</p><h3>Analysis guidance</h3><p>'+esc(a.analysis_guidance)+'</p><h3>Common conceptual mistake</h3><p class="warning">'+esc(a.common_error)+'</p><p class="small">Teacher review remains outstanding. Resolve any source discrepancy with your teacher and the official NIE handbook. All hypothetical datasets are fictional practice examples.</p></div>'+
 (share?'':'<details><summary>Record truthful evidence mode & private notes</summary><form id="mode-form"><label>Evidence mode<select id="mode">'+options(r.mode,[['','Not yet studied'],['T','T · Theory reviewed and understood'],['D','D · Teacher-provided data analysed'],['P','P · Personally performed under authorised supervision']])+'</select></label><label>Teacher-provided dataset reference (required for D)<input id="data-source" maxlength="500" value="'+esc(r.dataSource||'')+'"></label><label>Actual supervised performance date (required for P)<input type="date" id="performed-date" max="'+M.day()+'" value="'+esc(r.performedDate)+'"></label><label class="check"><input id="performed-confirm" type="checkbox">I genuinely performed this activity under qualified laboratory supervision on the date entered. I am not substituting reading, model values or supplied data for actual performance.</label><label>Private notes<textarea id="notes" maxlength="6000">'+esc(r.notes)+'</textarea></label><button type="submit" '+(blocked?'disabled':'')+'>Save evidence mode and notes</button></form></details><details><summary>Repair a chosen mistake · '+Object.keys(r.chains).length+' chains</summary><div id="repair"></div></details><details><summary>Private marked history · '+r.attempts.length+' attempts</summary>'+r.attempts.slice().reverse().map(t=>'<p><strong>'+t.score+'/3 · '+esc(t.stage)+'</strong> · '+esc(t.date)+' · '+esc(t.id)+'<br>'+esc(t.question)+'<br>'+esc(t.answer)+'<br>Diagnosis: '+esc(M.ERRORS[t.errorFamily]||'No error recorded')+'</p>').join('')+'</details>');
 $('close-activity').onclick=()=>{$('activity').hidden=true;active='';locked=null;$('query').focus();};
 $('study-reveal').onclick=()=>{$('guidance').hidden=false;if($('attempt-form')){$('attempt-form').hidden=true;}locked=null;$('marking').hidden=true;notify('Study guidance revealed. No marks or performance status were awarded. Start a new attempt by reopening the activity.');};
 if(!share){
 $('stage').onchange=e=>{if(!currentActivity(e))return;stage=e.target.value;chainId='';if(draft){try{editRecord(r=>delete r.draft);}catch(error){notify(error.message,true);return;}}openActivity(id,false);};
 $('chain').onchange=e=>{if(!currentActivity(e))return;chainId=e.target.value;openActivity(id,false);};
 $('save-draft').onclick=e=>{if(!currentActivity(e))return;try{editRecord(r=>{r.draft={answer:$('response').value,question:$('custom-question')?.value||a.recall_question,stage,chainId};});notify('Unfinished response saved privately. Continue studying returns here. No marks awarded.');}catch(e){notify(e.message,true);}};
 $('attempt-form').onsubmit=e=>{e.preventDefault();if(!currentActivity(e))return;try{
  if(stage!=='original'&&!r.chains[chainId])throw Error('Choose the exact original error first.');
  if(stage!=='original'&&M.assess(r,r.chains[chainId]).stage!==stage)throw Error('Complete the current repair step first.');
  locked={answer:$('response').value.trim(),question:$('custom-question')?.value.trim()||a.recall_question,unaided:$('unaided').checked,guessed:$('guessed').checked,novelQuestion:$('novel')?.checked===true};if(!locked.answer)throw Error('Write a genuine answer first.');
  $('attempt-form').hidden=true;$('study-reveal').hidden=true;$('guidance').hidden=false;renderMarking(a);
 }catch(error){locked=null;notify(error.message,true);}};
 $('mode-form').onsubmit=e=>{e.preventDefault();if(!currentActivity(e))return;try{const mode=$('mode').value;editRecord(r=>Object.assign(r,{mode,notes:$('notes').value,dataSource:$('data-source').value,performedDate:mode==='P'?$('performed-date').value:'',performanceConfirmed:mode==='P'&&$('performed-confirm').checked}));notify('Evidence mode saved from your explicit declaration. No observations, results or signatures were created.');renderSummary();renderResults();}catch(error){notify(error.message,true);}};
 renderRepair(r,a);
 if(chainId&&check&&!['reattempt','transfer','delayed'].includes(check.stage)){const form=Array.from($('repair').querySelectorAll('[data-repair]')).find(f=>f.dataset.repair===chainId);if(form){form.closest('details').open=true;if(scroll)queueMicrotask(()=>{form.scrollIntoView();form.querySelector('textarea')?.focus({preventScroll:true});});}}
 }
 if(scroll){$('activity').scrollIntoView();$('activity-title').focus({preventScroll:true});}
}
function renderMarking(a){
 const transfer=['transfer','delayed'].includes(stage);$('marking').hidden=false;$('marking').innerHTML='<form id="mark-form"><h3>Mark your locked response · 0–3 formative marks</h3><p class="small">'+(transfer?'The model below answers the catalog question, not your new question. Mark your new question against its own verified source.':'The short model response is a cue, not a complete official three-mark scheme. Use the principle, evidence guidance and limitations below; consult your teacher if uncertain.')+'</p><fieldset><legend>One mark per demonstrated criterion</legend>'+[['principle','Scientific principle is correct'],['evidence','Evidence and reasoning support the answer'],['evaluation','Critical evaluation or limitation is valid']].map(([id,label])=>'<label class="check"><input type="checkbox" id="mark-'+id+'">'+label+' · 1 mark</label>').join('')+'</fieldset><label>Primary mistake category<select id="mark-error">'+options('none',[['none','No error recorded'],...Object.entries(M.ERRORS)])+'</select></label>'+(transfer?'<label>Verified marking reference for this new question<input id="mark-source" maxlength="1500" required></label>':'')+'<label class="check"><input id="mark-confirm" type="checkbox" required>I compared my written response with the source. These are my actual formative marks, including zero when earned.</label><button class="primary" type="submit">Save genuine practice marks</button></form>';
 $('mark-form').onsubmit=e=>{e.preventDefault();if(!currentActivity(e))return;try{if(!locked||share||blocked)throw Error('Start a new private attempt.');const criteria=['principle','evidence','evaluation'].map(k=>$('mark-'+k).checked),score=criteria.filter(Boolean).length,errorFamily=$('mark-error').value;
 if(score<3&&errorFamily==='none')throw Error('Select the category that explains the lost marks.');
 if(transfer&&!$('mark-source').value.trim())throw Error('Record the marking reference for your new question.');
 const id='pl-'+(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')),at=new Date().toISOString(),input={...locked,id,date:M.day(),at,criteria,score,errorFamily,stage,chainId};
 const next=M.addAttempt(store.get(),catalog,a.id,input);if(transfer)next.records[a.id].attempts.at(-1).markingSource=$('mark-source').value.trim();save(next);locked=null;notify(score+'/3 formative marks saved. Paper scores and unrelated errors/retests were untouched.');stage='original';chainId='';renderSummary();renderResults();openActivity(a.id,false);
 }catch(error){notify(error.message,true);}};
}
function renderRepair(r,a){
 $('repair').innerHTML=Object.values(r.chains).map(c=>{const status=M.assess(r,c),q=M.queue({records:{[a.id]:r}}).find(x=>x.chainId===c.originalId);return '<form data-repair="'+esc(c.originalId)+'"><h3>'+esc(status.label)+'</h3><p class="small">'+esc(c.originalId)+' · '+esc(status.next)+(q?.due?' · Earliest delayed check: '+esc(q.due):'')+'</p>'+[['diagnosis','Exact cause of the lost marks'],['repair','Smallest repair / prevention rule'],['markingSource','Verified source / teacher reference']].map(([key,label])=>'<label>'+label+'<textarea name="'+key+'" maxlength="1500">'+esc(c[key])+'</textarea></label>').join('')+'<label class="check"><input type="checkbox" name="keyHold" '+(c.keyHold?'checked':'')+'>Source or model answer is still unverified / disputed</label><label class="check"><input type="checkbox" name="confirmSkill" '+(c.confirmSkill?'checked':'')+'>All linked checks assess this exact chosen weakness; I verified their marking.</label><button type="submit" '+(blocked?'disabled':'')+'>Save this exact repair</button> <button type="button" data-check="'+esc(c.originalId)+'">Continue this check</button></form>';}).join('')||'<p>No diagnosed original errors yet. Attempt and mark a question first.</p>';
 $('repair').querySelectorAll('[data-repair]').forEach(form=>{form.onsubmit=e=>{e.preventDefault();if(!currentActivity(e))return;try{const data=new FormData(form);editRecord(r=>{const c=r.chains[form.dataset.repair];Object.assign(c,{diagnosis:String(data.get('diagnosis')),repair:String(data.get('repair')),markingSource:String(data.get('markingSource')),keyHold:data.has('keyHold'),confirmSkill:data.has('confirmSkill')});});notify('Targeted repair saved. Closure still requires correctly linked independent checks.');renderSummary();renderResults();openActivity(a.id,false);}catch(error){notify(error.message,true);}};});
 $('repair').querySelectorAll('[data-check]').forEach(b=>b.onclick=e=>{if(!currentActivity(e))return;const c=r.chains[b.dataset.check],s=M.assess(r,c);if(!['reattempt','transfer','delayed'].includes(s.stage)){notify(s.next,true);return;}chainId=c.originalId;stage=s.stage;openActivity(a.id);});
}
$('share').onclick=()=>{share=!share;syncShare();};
$('continue').onclick=()=>{if(share||blocked||!store)return;const unfinished=Object.values(progress.records).find(r=>r.draft);if(unfinished){openActivity(unfinished.activityId);return;}const first=pending().find(q=>!(q.stage==='delayed'&&q.due>M.day()));if(first){chainId=first.chainId;stage=['reattempt','transfer','delayed'].includes(first.stage)?first.stage:'original';openActivity(first.activityId);return;}const next=catalog.activities.find(a=>!progress.records[a.id]?.attempts.length)||catalog.activities[0];stage='original';chainId='';openActivity(next.id);};
['query','subject','status','error'].forEach(id=>$(id).addEventListener(id==='query'?'input':'change',()=>catalog&&renderResults()));
$('export').onclick=()=>{if(share||!catalog)return;try{const raw=localStorage.getItem(M.KEY),payload=blocked?(raw??'null'):JSON.stringify(store.get(),null,2);if(exportUrl)URL.revokeObjectURL(exportUrl);exportUrl=URL.createObjectURL(new Blob([payload],{type:'application/json'}));$('export-download').href=exportUrl;$('export-download').download=blocked?'practical-lab-original-recovery.json':'practical-lab-owner-backup.json';$('export-json').value=payload;$('export-notice').textContent=blocked?'Original unreadable bytes preserved exactly. Save them before restoring a valid backup.':'Current marked progress and private notes are included; other stores are unchanged.';$('export-dialog').showModal();}catch(e){notify('Backup unavailable: '+e.message,true);}};
$('export-copy').onclick=async()=>{
  if(share || !$('export-dialog').open) return;
  const started = view;
  try {
    await navigator.clipboard.writeText($('export-json').value);
    if(started !== view) return;
    if(blocked) recoveryExported=true;
    $('export-notice').textContent='Exact backup JSON copied. Save it as a private .json file.';
  } catch {
    if(started !== view) return;
    $('export-json').focus();
    $('export-json').select();
    $('export-notice').textContent='Select and copy the backup text, then save it privately.';
  }
};
$('export-download').onclick=()=>{if(!share&&blocked&&exportUrl)recoveryExported=true;};
$('export-close').onclick=()=>{$('export-dialog').close();};
$('import').onclick=()=>{if(!share&&catalog)$('import-file').click();};
$('import-file').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file || share || !catalog) return;
  const started = view;
  try {
    if(file.size>12000000) throw Error('Choose a backup below 12 MB.');
    const text = await file.text();
    if(started !== view) return;
    let incoming = JSON.parse(text);
    if(incoming.schema==='powerhouse-browser-recovery-bundle'){
      const entry=incoming.entries?.find(x=>x.key===M.KEY);
      if(!entry||typeof entry.raw!=='string') throw Error('No Practical Lab progress in this bundle. Other module records stay unchanged.');
      incoming=JSON.parse(entry.raw);
    }
    pendingImport=M.validate(incoming,catalog);
    const count=Object.values(pendingImport.records).reduce((n,r)=>n+r.attempts.length,0);
    $('import-preview').textContent=Object.keys(pendingImport.records).length+' activities · '+count+' marked attempts will replace this module’s current progress. Review before restoring.';
    notify('Backup validated for preview. Existing records have not changed.');
    $('import-dialog').showModal();
  } catch(error) {
    if(started !== view) return;
    pendingImport=null;
    notify(error.message+' Existing records were kept.',true);
  }
};
$('import-cancel').onclick=()=>{pendingImport=null;$('import-dialog').close();};
$('import-confirm').onclick=()=>{try{if(!pendingImport||share)throw Error('No valid import selected.');if(blocked){if(!recoveryExported)throw Error('Export the unreadable original recovery bytes before replacing this module.');const raw=localStorage.getItem(M.KEY);if(raw!==null)localStorage.setItem(M.KEY+'_recovery',raw);localStorage.setItem(M.KEY,JSON.stringify(M.validate(pendingImport,catalog)));store=M.store(localStorage,catalog);progress=store.get();blocked=false;}else save(pendingImport);pendingImport=null;$('import-dialog').close();active='';$('activity').hidden=true;renderSummary();renderResults();notify('Practical Lab restored. Previous Lab bytes remain in its recovery key; other module records were untouched.');}catch(e){notify(e.message,true);}};
window.addEventListener('storage',e=>{if(share)return;if(e.key===M.KEY||e.key===null){blocked=true;locked=null;$('activity').hidden=true;active='';notify('Practical Lab changed in another tab. Reload before editing; your stored evidence was preserved.',true);}});
window.addEventListener('offline',()=>notify('Offline: cached catalog and local progress remain usable. External PDFs require a connection.'));window.addEventListener('online',()=>notify('Connection restored. Practical progress stays local; no cloud transmission occurs.'));
async function init(){
 try {
  const response=await fetch('./practical-lab-catalog-v3.json');
  if(!response.ok)throw Error('Catalog could not load. Reconnect and reload.');
  catalog=M.catalog(await response.json());
  $('error').insertAdjacentHTML('beforeend',Object.entries(M.ERRORS).map(([v,n])=>'<option value="'+v+'">'+esc(n)+'</option>').join(''));
  const id = params.get('activity');
  if (id && catalog.activities.some(a=>a.id===id)) active = id;
  if (!share && id && !params.getAll('share').includes('1')) {
    chainId=params.get('chain')||'';
    stage=params.get('stage')||'original';
  }
  syncShare(true);
  if(id && !active) notify('That activity reference is not in the verified catalog.',true);
 }catch(error){blocked=true;notify(error.message+' No personal records were modified.',true);$('results').innerHTML='<p>Catalog unavailable. Reconnect and reload this page.</p>';}}
syncShare();init();
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('../sw.js').catch(()=>notify('Offline installation is unavailable. Local records still save; reconnect to retry.'));
})();
