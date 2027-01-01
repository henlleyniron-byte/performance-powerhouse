(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {'use strict';const el=id=>document.getElementById(id),form=el('attempt-form'),KEY='alpp_attempt_draft_v14';
 const validate=value=>{if(value.schema!=='powerhouse-attempt-draft-v1'||!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))throw Error('Unsupported attempt draft.');for(const v of Object.values(value.fields))if(!['string','boolean'].includes(typeof v))throw Error('Unreadable draft field.');};
 const draft=TrinityStore.open({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),keys:()=>Object.keys(localStorage),removeItem:key=>localStorage.removeItem(key)},KEY,{validate});let pending=null,timer=null;
 const notice=document.createElement('aside');notice.className='v14-draft-notice';notice.setAttribute('aria-label','Unsubmitted attempt recovery');notice.innerHTML='<p id="v14-draft-status" role="status"></p><button type="button" id="v14-draft-restore">Restore unsubmitted attempt fields</button><button type="button" id="v14-draft-export">Export draft original</button>';el('panel-attempts').prepend(notice);
 const sharedView=()=>{try{return shareSafeMode||document.body.classList.contains('share-safe')||new URL(location.href).searchParams.getAll('share').includes('1');}catch{return true;}};
 const privateActive=()=>!sharedView()&&form.isConnected&&notice.isConnected;
 const latestDraft=()=>pending||(draft.value?.status==='submitted'?null:draft.value);
 function recoveryStatus(){
  if(!privateActive())return null;
  if(draft.readOnly)return 'review';
  return latestDraft()?'restore':null;
 }
 let restoring=false, exportedOriginal=null, ownsDraft=false;
 let lastStatus=null, downloadNote='';
 function resetDownload(){
  exportedOriginal=null;
  downloadNote='';
 }
 function render(){
  if(!notice.isConnected)return;
  const status=recoveryStatus();
  if(!status)resetDownload();
  notice.hidden=!status;
  el('v14-draft-restore').disabled=status!=='restore';
  el('v14-draft-export').disabled=!pending&&!draft.raw;
  el('v14-draft-export').textContent=pending?'Export this tab’s pending draft':'Export draft original';
  const message=latestDraft()?.status==='awaiting-mark'
    ? 'Awaiting marking on this device. Restore the question and time, then enter your actual marks. No score or retest credit has been recorded.'
    : 'An unsubmitted attempt draft is available. Restoring fields does not add marks or retest credit.';
  el('v14-draft-status').textContent=status?[downloadNote,draft.problem||message].filter(Boolean).join(' '):'';
  if(status!==lastStatus){
   lastStatus=status;
   window.dispatchEvent(new Event('powerhouse-attempt-recovery-changed'));
  }
 }
 const collect=()=>({schema:'powerhouse-attempt-draft-v1',savedAt:new Date().toISOString(),fields:Object.fromEntries([...form.querySelectorAll('input[id],textarea[id],select[id]')].filter(input=>!['submit','button'].includes(input.type)).map(input=>[input.id,input.type==='checkbox'?input.checked:input.value]))});
 function flush(){clearTimeout(timer);timer=null;if(!pending||!privateActive())return;try{draft.save(pending);pending=null;}catch(error){el('v14-draft-status').textContent=error.message;}render();}
 function rememberFields() {
  if (!privateActive()) return;
  resetDownload();
  pending = collect();
  ownsDraft = true;
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
  render();
 }
 form.addEventListener('input', rememberFields);
 form.addEventListener('change', rememberFields);
 // Some mobile browsers suspend a tab without a pagehide event.
 document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && pending && privateActive() && !draft.readOnly) flush();
 });
 window.addEventListener('pagehide', flush);
 window.addEventListener('beforeunload', flush);
 // Closing a dialog is not evidence of a successful save. Only the core
 // commit path can retire a draft. A refused write leaves its own copy intact.
 function logCommitted(id) {
  if (!ownsDraft || !privateActive() || !state.attempts.some(row=>row.id===id && row.question===el('attempt-question').value.trim() &&
      row.date===el('attempt-date').value && row.type===el('attempt-type').value)) return;
  if (!privateActive() || PowerhouseCoreStore.readOnly || !el('attempt-dialog').open) return;
  flush();
  if (pending || draft.readOnly || !draft.value || draft.value.status==='submitted') return;
  try { draft.save({...draft.value,status:'submitted'}); ownsDraft=false; }
  catch { /* The store remains paused and exposes the recovery notice. */ }
  render();
 }
 function restoreSnapshot(draftValue) {
  validate(draftValue);
  const fields = { ...draftValue.fields };
  const picker = el('fs-source');
  if (picker && (Object.hasOwn(fields, 'fs-source') || Object.hasOwn(fields, 'v6-source-id'))) {
   const displayed = fields['fs-source'];
   const linked = fields['v6-source-id'];
   // An older draft can capture the chosen menu option before the hidden ID updates.
   if ((displayed !== undefined && typeof displayed !== 'string') ||
       (linked !== undefined && typeof linked !== 'string') ||
       (linked && displayed !== undefined && linked !== displayed)) {
    throw Error('The draft contains conflicting source selections. Export its original and review the intended link.');
   }
   const id = displayed ?? linked ?? '';
   if (id) {
    const sources = PowerhouseEvidence.originalAttemptsForTopic(state.attempts, fields['attempt-topic']);
    if (!sources.some(source => source.id === id && source.subject === fields['attempt-subject']) ||
        !['reattempt', 'fresh-transfer', 'delayed-retest'].includes(fields['attempt-type'])) {
     throw Error('The original attempt is unavailable for this draft’s topic or check type. Export its original to review the link.');
    }
   }
   fields['fs-source'] = id;
   fields['v6-source-id'] = id;
  }
  for (const [id, value] of Object.entries(fields)) {
   const input = el(id);
   if (!input || !form.contains(input) || !['INPUT', 'SELECT', 'TEXTAREA'].includes(input.tagName) || ['button', 'submit', 'file'].includes(input.type)) {
    throw Error('Unsupported recovered field ' + id + '. Review the original draft; no fields were changed.');
   }
   if (input.type === 'checkbox') {
    if (typeof value !== 'boolean') throw Error('Unreadable recovered checkbox ' + id + '. Review the original draft; no fields were changed.');
    continue;
   }
   if (typeof value !== 'string') throw Error('Unreadable recovered field ' + id + '. Review the original draft; no fields were changed.');
   if (id === 'attempt-topic') {
    if (value && (!fields['attempt-subject'] || typeof allTopics !== 'function' || !allTopics(fields['attempt-subject']).some(topic => topic.key === value))) {
     throw Error('The recovered topic needs review against its original subject. No fields were changed.');
    }
    continue;
   }
   // Its live options are populated from the saved topic only after opening the dialog.
   if (id === 'fs-source') continue;
   const probe = input.cloneNode(true);
   probe.value = value;
   if (probe.value !== value) throw Error('Unsupported recovered value for ' + id + '. Review the original draft; no fields were changed.');
  }
  return fields;
 }
 el('v14-draft-restore').onclick = () => {
  if (!privateActive()) return;
  const status = el('v14-draft-status');
  if (el('attempt-dialog').open) {
   status.textContent = 'An attempt editor is already open. Its current fields were kept.';
   return;
  }
  const latest = latestDraft();
  if (!latest || draft.readOnly) return;
  let fields;
  try { fields = restoreSnapshot(latest); }
  catch (error) { status.textContent = error.message; return; }
  restoring=true;
  try { openAttemptDialog(); } finally { restoring=false; }
  if (!el('attempt-dialog').open || !privateActive()) return;
  ownsDraft = true;
  if (fields['attempt-subject']) {
   el('attempt-subject').value = fields['attempt-subject'];
   fillTopicSelect(fields['attempt-subject'], fields['attempt-topic'] || '');
  }
  for (const input of form.querySelectorAll('input[id],textarea[id],select[id]')) {
   if (input.type === 'checkbox') input.checked = fields[input.id] ?? false;
   else input.value = fields[input.id] ?? '';
  }
  if (fields['v6-edit-id'] && typeof startCorrectionReview === 'function') {
   startCorrectionReview(fields['v6-edit-id'], true);
   el('attempt-dialog').querySelector('h2').textContent='Review a saved correction';
  }
  if (typeof refreshDiagnosisHint === 'function') refreshDiagnosisHint();
  if (el('fs-source')) form.dispatchEvent(new Event('powerhouse-draft-restored'));
  status.textContent = 'Latest available draft fields restored without saving. Verify missing selections, date, question and marks before submitting.';
 };
 el('v14-draft-export').onclick=()=>{
  if(!recoveryStatus()||(!pending&&!draft.raw))return;
  resetDownload();
  const edit=pending, original=draft.raw;
  const current=()=>recoveryStatus()&&pending===edit&&draft.raw===original;
  let url, started=false;
  try{
   const raw=edit?JSON.stringify(edit):original;
   url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
   const link=document.createElement('a');
   link.href=url;
   link.download='powerhouse-unsubmitted-attempt.json';
   let activation;
   link.addEventListener('click',event=>{activation=event;},{once:true});
   if(!current())return;
   link.click();
   // Cancellation is observable here. The browser's later Save choice is not.
   started=Boolean(activation&&!activation.defaultPrevented);
  }catch{
   // Keep browser error details out of the recovery message.
  }finally{
   if(url){
    if(started)setTimeout(()=>URL.revokeObjectURL(url),1000);
    else URL.revokeObjectURL(url);
   }
  }
  if(!current())return;
  if(started){
   if(!edit)exportedOriginal=original;
   downloadNote='Download requested. Check Downloads before leaving this tab.';
  }else{
   downloadNote='Download did not start. Keep this tab open and try again.';
  }
  render();
 };
 // A work brief may prepare fields, but it must never reset another unsubmitted attempt.
 function keepForMarking(data) {
  const refuse=message=>({ok:false,message});
  if (!privateActive() || PowerhouseCoreStore.readOnly || !data || el('attempt-dialog').open ||
      recoveryStatus() || !el('fs-source') || !el('v6-source-id')) {
    return refuse('An existing draft or a storage change needs review. Keep your answer and use attempt recovery.');
  }
  const {sourceId,type,day,confidence,minutes}=data;
  const question=typeof data.question==='string'?data.question.trim():'';
  const original=state.attempts.find(a=>a.id===sourceId);
  if (!original || !['fresh-transfer','delayed-retest'].includes(type) || !PowerhouseEvidence.validDate(day) ||
      day!==todayISO() || !PowerhouseEvidence.validDate(original.date) || original.date>=day ||
      !question || question.length>120 || /[\r\n]/.test(question) || !['high','medium','low'].includes(confidence) ||
      !(minutes===null || (Number.isInteger(minutes) && minutes>=1 && minutes<=15))) {
    return refuse('Check the original, date, question reference, confidence and time before saving.');
  }
  // The existing private draft is the only destination. No score, diagnosis,
  // item count, guess count or independence claim is inferred from the clock.
  const fields={
    'attempt-subject':original.subject,'attempt-topic':original.topicKey,'attempt-type':type,
    'attempt-date':day,'attempt-confidence':confidence,'attempt-question':question,
    'attempt-minutes':minutes===null?'':String(minutes),'v6-edit-id':'',
    'v6-source-id':sourceId,'fs-source':sourceId,'marks-earned':'','marks-total':'',
    'trusted-earned':'','attempt-unaided':false,'attempt-novel':false
  };
  const next={schema:'powerhouse-attempt-draft-v1',status:'awaiting-mark',savedAt:new Date().toISOString(),fields};
  try { restoreSnapshot(next); }
  catch { return refuse('The exact link could not be restored. Keep your answer and check the original.'); }
  if (!privateActive() || PowerhouseCoreStore.readOnly || recoveryStatus()) return refuse('The saved records changed. Review them before continuing.');
  try { draft.save(next); }
  catch {
    pending=next;
    render();
    return refuse('Saving paused. Keep your paper answer and export this tab’s pending draft from Attempts before leaving.');
  }
  render();
  return {ok:true,message:'Draft saved on this device. Restore it in Attempts when the marking scheme is available.'};
 }
 window.PowerhouseAttemptDraft=Object.freeze({recoveryStatus,keepForMarking,logCommitted,beforeNew(){
  if (restoring) return true;
  if (!privateActive() || el('attempt-dialog').open) return false;
  // Merely opening another record does not take ownership of the waiting draft.
  ownsDraft=false;
  const status=recoveryStatus();
  if (!status) return true;
  // Preserve the existing export-then-start workflow for a legacy draft.
  // The store retains this exact original on first write or refuses the write.
  if (status==='restore' && !pending && draft.raw && exportedOriginal===draft.raw && draft.value?.status===undefined) {
    try {
      restoreSnapshot(draft.value);
      if (localStorage.getItem(draft.checkpointKey)===null && !draft.readOnly) return true;
    } catch { /* Use the recovery prompt below. */ }
  }
  if (status==='restore') {
    try { restoreSnapshot(latestDraft()); }
    catch { window.PowerhouseAttemptDraft.openRecovery(); return false; }
  }
  if (status==='restore' && typeof confirm==='function' &&
      confirm('A draft is waiting for marking or review. Start a different attempt and replace the draft when you type? Cancel keeps it and opens recovery.')) {
    return privateActive() && !draft.readOnly;
  }
  window.PowerhouseAttemptDraft.openRecovery();
  return false;
 },openRecovery(){
  if(!recoveryStatus())return;
  navigate('attempts');
  render();
  const restore=el('v14-draft-restore'),exportButton=el('v14-draft-export');
  if(!restore.disabled)restore.focus();
  else if(!exportButton.disabled)exportButton.focus();
  else el('data-btn')?.focus();
 },openLinked(id,type){
  if(!privateActive())return {ok:false,message:'Return to the private view to log completed work.'};
  if(PowerhouseCoreStore.readOnly)return {ok:false,message:'Core saving is paused. Preserve the current copies before logging new work.'};
  if(!['reattempt','fresh-transfer','delayed-retest'].includes(type))return {ok:false,message:'Open the verification desk to inspect this stage.'};
  const source=state.attempts.find(attempt=>attempt.id===id);
  if(!source||!['biology','chemistry','physics'].includes(source.subject))return {ok:false,message:'The exact source attempt is unavailable. Recover it before logging a check.'};
  const topic=typeof allTopics==='function'?allTopics(source.subject).find(row=>row.key===source.topicKey):null;
  if(!topic)return {ok:false,message:'This source has no matching syllabus topic. Review the original and use the existing log to choose its actual topic. No fields were changed.'};
  if(el('attempt-dialog').open)return {ok:false,message:'An attempt editor is already open. Its current fields were kept.'};
  if(pending||draft.readOnly||draft.raw&&draft.value?.status!=='submitted'){
   navigate('attempts');render();notice.hidden=false;el('v14-draft-restore').focus();
   return {ok:false,message:'An unsubmitted attempt or unreadable draft already exists. Restore or export it before preparing a different check. Its fields were kept.'};
  }
  if (openAttemptDialog(source.topicKey||'',type)===false || !el('attempt-dialog').open) return {ok:false,message:'Review the waiting editor before logging this check.'};
  el('attempt-subject').value=source.subject;fillTopicSelect(source.subject,source.topicKey||'');
  if(el('v6-source-id'))el('v6-source-id').value=id;
  form.dispatchEvent(new Event('powerhouse-draft-restored'));
  el('attempt-question').value='';el('attempt-unaided').checked=false;el('attempt-novel').checked=false;
  el('attempt-dialog').querySelector('h2').textContent='Log completed '+(type==='reattempt'?'closed-book reattempt':type==='fresh-transfer'?'fresh transfer':'delayed check');
  el('attempt-question').focus();return {ok:true,message:'Exact source and check type prepared. Enter only actual completed work; no marks or confirmations were filled.'};
 }});
 document.addEventListener('click',event=>{const button=event.target.closest('[data-v14-chain]');if(!button)return;navigate('repairs');const picker=el('v7-original');if(picker&&[...picker.options].some(option=>option.value===button.dataset.v14Chain)){picker.value=button.dataset.v14Chain;picker.dispatchEvent(new Event('change'));el('v7-verification').scrollIntoView({block:'start'});}else toast('The source attempt is unavailable. Inspect its original backup.');});
 const requested=new URL(location.href).searchParams.get('attempt');if(requested){PowerhouseUpgrade.showEvidence({record:requested,search:'',range:'all',subject:'all',type:'all',error:'all'});}
 document.addEventListener('powerhouse-share-state', () => {
  // A debounce may have expired while private controls were detached.
  if (pending && privateActive() && !draft.readOnly) flush();
  else render();
 });
 window.addEventListener('storage',event=>{if(event.key===null||event.key===KEY||event.key===draft.checkpointKey||event.key?.startsWith(KEY+'__trinity_claim_v1:'))render();});
 render();
});
