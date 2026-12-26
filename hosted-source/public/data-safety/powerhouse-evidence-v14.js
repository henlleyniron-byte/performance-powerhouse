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
 let lastStatus=null;
 function render(){
  if(!notice.isConnected)return;
  const status=recoveryStatus();
  notice.hidden=!status;
  el('v14-draft-restore').disabled=status!=='restore';
  el('v14-draft-export').disabled=!pending&&!draft.raw;
  el('v14-draft-export').textContent=pending?'Export this tab’s pending draft':'Export draft original';
  el('v14-draft-status').textContent=status?(draft.problem||'An unsubmitted attempt draft is available. Restoring fields does not add marks or retest credit.'):'';
  if(status!==lastStatus){
   lastStatus=status;
   window.dispatchEvent(new Event('powerhouse-attempt-recovery-changed'));
  }
 }
 const collect=()=>({schema:'powerhouse-attempt-draft-v1',savedAt:new Date().toISOString(),fields:Object.fromEntries([...form.querySelectorAll('input[id],textarea[id],select[id]')].filter(input=>!['submit','button'].includes(input.type)).map(input=>[input.id,input.type==='checkbox'?input.checked:input.value]))});
 function saveDraft(snapshot) {
  clearTimeout(timer);
  timer = null;
  if (!snapshot || !privateActive()) return;
  try { draft.save(snapshot); pending = null; }
  catch (error) { el('v14-draft-status').textContent = error.message; }
  render();
 }
 function flush() { saveDraft(pending); }
 // Every editor opens with a form reset. Loading a ledger row, even the same
 // attempt ID, does not mean the user restored the unfinished correction.
 let editorDraft = null;
 const warning = el('v14-draft-warning');
 form.addEventListener('reset', () => {
  editorDraft = null;
  if (warning) warning.hidden = !latestDraft();
 });
 function rememberFields() {
  const dialog = el('attempt-dialog');
  if (!privateActive() || !dialog?.open) return;
  const earlier = latestDraft();
  if (!editorDraft && earlier) {
   // An earlier draft may still be waiting for its autosave timer.
   const replace = !draft.readOnly && window.confirm('Replace your unfinished attempt draft with this form? Cancel discards this change and returns to the earlier draft.');
   if (!privateActive() || !dialog.open || earlier !== latestDraft()) return;
   if (!replace) {
    dialog.close();
    openRecovery();
    return;
   }
  }
  if (warning && !warning.hidden) warning.hidden = true;
  pending = collect();
  editorDraft = pending;
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
  render();
 }
 form.addEventListener('input', rememberFields);
 form.addEventListener('change', rememberFields);
 // A mobile browser can suspend a hidden tab without firing pagehide.
 document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && privateActive()) flush();
 });
 window.addEventListener('pagehide', flush);
 window.addEventListener('beforeunload', flush);
 form.addEventListener('powerhouse-attempt-saved', () => {
  if (!privateActive() || !editorDraft || editorDraft !== latestDraft() || PowerhouseCoreStore.readOnly) return;
  saveDraft({ ...editorDraft, status: 'submitted' });
  editorDraft = null;
 });
 function restoreSnapshot(draftValue) {
  validate(draftValue);
  const fields = { ...draftValue.fields };
  // The answer being corrected can disappear while its original question remains.
  const editId = fields['v6-edit-id'];
  if (editId && !state.attempts.some(attempt => attempt.id === editId)) {
   throw Error('The attempt this draft edits is no longer in Evidence. Export the draft for review. No attempt was added.');
  }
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
  openAttemptDialog();
  if (fields['v6-edit-id']) el('attempt-title').textContent = 'Correct a recorded attempt';
  if (fields['attempt-subject']) {
   el('attempt-subject').value = fields['attempt-subject'];
   fillTopicSelect(fields['attempt-subject'], fields['attempt-topic'] || '');
  }
  for (const input of form.querySelectorAll('input[id],textarea[id],select[id]')) {
   if (input.type === 'checkbox') input.checked = fields[input.id] ?? false;
   else input.value = fields[input.id] ?? '';
  }
  if (typeof refreshDiagnosisHint === 'function') refreshDiagnosisHint();
  if (el('fs-source')) form.dispatchEvent(new Event('powerhouse-draft-restored'));
  editorDraft = latest;
  if (warning) warning.hidden = true;
  status.textContent = 'Latest available draft fields restored without saving. Verify missing selections, date, question and marks before submitting.';
 };
 el('v14-draft-export').onclick=()=>{if(!privateActive())return;const a=document.createElement('a'),raw=pending?JSON.stringify(pending):draft.raw,url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.href=url;a.download='powerhouse-unsubmitted-attempt.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 // A work brief may prepare fields, but it must never reset another unsubmitted attempt.
 function openRecovery(){
  if(!recoveryStatus())return false;
  navigate('attempts');
  render();
  const restore=el('v14-draft-restore'),exportButton=el('v14-draft-export');
  if(!restore.disabled)restore.focus();
  else if(!exportButton.disabled)exportButton.focus();
  else el('data-btn')?.focus();
  return true;
 }
 window.PowerhouseAttemptDraft=Object.freeze({recoveryStatus,openRecovery,openLinked(id,type){
  if(!privateActive())return {ok:false,message:'Return to the private view to log completed work.'};
  if(PowerhouseCoreStore.readOnly)return {ok:false,message:'Core saving is paused. Preserve the current copies before logging new work.'};
  if(!['reattempt','fresh-transfer','delayed-retest'].includes(type))return {ok:false,message:'Open the verification desk to inspect this stage.'};
  const source=state.attempts.find(attempt=>attempt.id===id);
  if(!source||!['biology','chemistry','physics'].includes(source.subject))return {ok:false,message:'The exact source attempt is unavailable. Recover it before logging a check.'};
  const topic=typeof allTopics==='function'?allTopics(source.subject).find(row=>row.key===source.topicKey):null;
  if(!topic)return {ok:false,message:'This source has no matching syllabus topic. Review the original and use the existing log to choose its actual topic. No fields were changed.'};
  if(el('attempt-dialog').open)return {ok:false,message:'An attempt editor is already open. Its current fields were kept.'};
  if(openRecovery()){
   return {ok:false,message:'Your draft was kept. Restore it or export a copy from Evidence before starting another check.'};
  }
  openAttemptDialog(source.topicKey||'',type);el('attempt-subject').value=source.subject;fillTopicSelect(source.subject,source.topicKey||'');
  if(el('v6-source-id'))el('v6-source-id').value=id;
  form.dispatchEvent(new Event('powerhouse-draft-restored'));
  el('attempt-question').value='';el('attempt-unaided').checked=false;el('attempt-novel').checked=false;
  el('attempt-dialog').querySelector('h2').textContent='Log completed '+(type==='reattempt'?'closed-book reattempt':type==='fresh-transfer'?'fresh transfer':'delayed check');
  el('attempt-question').focus();return {ok:true,message:'Exact source and check type prepared. Enter only actual completed work; no marks or confirmations were filled.'};
 }});
 document.addEventListener('click',event=>{const button=event.target.closest('[data-v14-chain]');if(!button)return;navigate('repairs');const picker=el('v7-original');if(picker&&[...picker.options].some(option=>option.value===button.dataset.v14Chain)){picker.value=button.dataset.v14Chain;picker.dispatchEvent(new Event('change'));el('v7-verification').scrollIntoView({block:'start'});}else toast('The source attempt is unavailable. Inspect its original backup.');});
 const requested=new URL(location.href).searchParams.get('attempt');if(requested){PowerhouseUpgrade.showEvidence({record:requested,search:'',range:'all',subject:'all',type:'all',error:'all'});}
 document.addEventListener('powerhouse-share-state', () => {
  // The debounce may have expired while storage was suspended in Share-safe.
  if (pending && privateActive() && !draft.readOnly) flush();
  else render();
 });
 window.addEventListener('storage',event=>{if(event.key===null||event.key===KEY||event.key===draft.checkpointKey||event.key?.startsWith(KEY+'__trinity_claim_v1:'))render();});
 render();
});
