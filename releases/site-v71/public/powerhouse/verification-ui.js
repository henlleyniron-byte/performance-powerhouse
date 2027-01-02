/* V7 evidence verification, additive: all V3/V4/V6 data remains unchanged. */
(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {const KEY='alpp_verification_chains_v7',E=PowerhouseVerification;let records={},hydrated=true,unreadableRaw=null,storageUnavailable=false,storedBaseline,conflicted=false,verificationStore=null,legacyBaseline=null,importRevision=0,viewRevision=0,pageActive=true,selectedOriginalFile=null;const drafts=new Map();
 function parseStored(text){const raw=JSON.parse(text||'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>20000)throw Error('Invalid stored ledger');const clean={},strings=['originalId','skill','diagnosis','repair','markingSource','reattemptId','transferId','delayedId'],flags=['confirmSkill','keyHold'];for(const [id,r] of Object.entries(raw)){if(!r||typeof r!=='object'||Array.isArray(r)||r.originalId!==id||['__proto__','constructor','prototype'].includes(id))throw Error('Invalid stored chain');if(Object.keys(r).some(key=>!strings.includes(key)&&!flags.includes(key)))throw Error('Unsupported verification fields need recovery review; original data was preserved.');for(const k of strings)if(r[k]!==undefined&&(typeof r[k]!=='string'||r[k].length>(k.endsWith('Id')?100:1500)))throw Error('Unsupported verification field length or type; original data was preserved.');for(const k of flags)if(r[k]!==undefined&&typeof r[k]!=='boolean')throw Error('Invalid confirmation');clean[id]=r;}return clean;}
 try{if(!globalThis.TrinityStore)throw Error('The data-safety guard is unavailable.');verificationStore=TrinityStore.open({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),keys:()=>Object.keys(localStorage),removeItem:key=>localStorage.removeItem(key)},KEY,{isolated:true,validate:value=>parseStored(JSON.stringify(value))});legacyBaseline=localStorage.getItem(KEY);storedBaseline=verificationStore.raw;records=parseStored(storedBaseline);conflicted=verificationStore.readOnly;}catch{try{unreadableRaw=localStorage.getItem(KEY);}catch{storageUnavailable=true;}hydrated=false;}
 const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const host=document.createElement('section');host.className='panel v7-verification';host.id='v7-verification';document.getElementById('panel-repairs').prepend(host);
 const sharedView=()=>{try{return shareSafeMode||document.body.classList.contains('share-safe')||Boolean(globalThis.location&&new URLSearchParams(globalThis.location.search).getAll('share').includes('1'));}catch{return true;}};
 const privateActive=()=>pageActive&&!sharedView()&&host.isConnected;
 let originalId='',recentCheckId='',notice=conflicted?'Saved verification records need review. Saving is paused; export the opened ledger and recovery copies before reloading.':storageUnavailable?'Browser storage is unavailable. Existing verification data cannot be read; change browser settings before editing.':hydrated?'This separate verification ledger saves in this browser only. It does not sync to Notion or the existing cloud ledger.':'An existing verification backup is unreadable. Export its original bytes or import a valid backup before replacing it.';
 function save(c){if(!privateActive())return false;if(storageUnavailable){notice='Save blocked: browser storage is unavailable. Existing stored data was not replaced.';return false;}if(unreadableRaw!==null){notice='Save blocked: export the unreadable recovery copy or import a valid backup first.';return false;}try{const previous=localStorage.getItem(KEY);if(conflicted||!verificationStore||verificationStore.readOnly||verificationStore.raw!==storedBaseline||previous!==legacyBaseline){conflicted=true;notice='Another tab changed this ledger. Saving is paused. Export your in-tab draft and reload to compare the latest saved copy.';window.dispatchEvent(new Event('powerhouse-verification-changed'));return false;}const next={...records,[c.originalId]:c},text=JSON.stringify(next);verificationStore.save(next);storedBaseline=text;records=next;drafts.delete(c.originalId);window.dispatchEvent(new Event('powerhouse-verification-changed'));notice='Chosen weakness saved. All statuses are derived from linked evidence and remain self-reported.';return true;}catch{notice='Saving failed. Existing stored data was preserved; export before leaving.';return false;}}
 const checkFields=['reattemptId','transferId','delayedId'];
 const unavailable=id=>id&&!state.attempts.some(a=>a.id===id);
 function options(selected,original=false){
  // A partial restore must not turn a missing link into an intentional blank.
  // Keep it in FormData so validation blocks saving until the user chooses.
  const missing=unavailable(selected);
  const prompt=missing&&!original?'Clear this link':'Choose a marked attempt';
  const retained=missing?'<option value="'+escape(selected)+'" selected>Missing '+(original?'original':'check')+' · '+escape(selected)+'</option>':'';
  return '<option value="">'+prompt+'</option>'+retained+state.attempts.slice().reverse().map(a=>'<option value="'+escape(a.id)+'" '+(selected===a.id?'selected':'')+'>'+escape(a.date+' · '+a.subject+' · '+a.question+' · '+a.earned+'/'+a.total)+'</option>').join('');
 }
 // A network interruption may leave the new editor with older credit rules.
 // Keep the original ledger read-only until the matching scripts are loaded.
 const compatible=typeof E.reviewPage==='function';
 function reviewLinks(){return globalThis.PowerhouseEvidence?.completedLinks?.(state.retests||[]);}
 function renderCheckReview(form,chain,currentForm,capture,requested=0){
  const panel=form.querySelector('#v25-check-review');
  if(!hydrated||storageUnavailable||conflicted||unreadableRaw!==null){panel.hidden=true;panel.replaceChildren();return;}
  const {rows,page,total,size}=E.reviewPage(chain,state.attempts,todayISO(),recentCheckId,reviewLinks(),requested);
  panel.hidden=!rows.length;
  panel.innerHTML=rows.length?'<h4 id="v25-check-title" tabindex="-1">Review marked checks</h4><p>Check the question, marking and skill before selecting. Save the chain to apply your choice.</p><ul>'+rows.map(({record,label,status,ready,field})=>'<li><div><strong>'+escape(label)+' · '+escape(record.question)+'</strong><span>'+escape(record.date)+' · '+escape(record.earned)+' / '+escape(record.total)+'</span><p>'+escape(chain[field]===record.id&&records[chain.originalId]?.[field]!==record.id?'Selected in this form. Save the chain to apply.':status)+'</p></div>'+(ready?'<button class="secondary-btn" type="button" data-check-id="'+escape(record.id)+'">Select for '+escape(label.toLowerCase())+'</button>':'')+'</li>').join('')+'</ul>':'';
  const active=button=>currentForm()&&panel.contains(button)&&hydrated&&!storageUnavailable&&!conflicted&&unreadableRaw===null;
  if(total>size){
   const start=page*size, end=start+rows.length;
   const nav=document.createElement('div');
   nav.setAttribute('role','group');
   nav.setAttribute('aria-label','Browse linked checks');
   nav.innerHTML='<p role="status">Checks '+(start+1)+'–'+end+' of '+total+'</p>'+
    (page>0?'<button class="secondary-btn" type="button" data-review-page="'+(page-1)+'">Previous checks</button> ':'')+
    (end<total?'<button class="secondary-btn" type="button" data-review-page="'+(page+1)+'">Next checks</button>':'');
   panel.append(nav);
   nav.querySelectorAll('[data-review-page]').forEach(button=>button.onclick=()=>{
    if(!active(button))return;
    // Paging reads any live edits without creating a draft or saving work.
    renderCheckReview(form,drafts.get(chain.originalId)||chain,currentForm,capture,Number(button.dataset.reviewPage));
    panel.querySelector('h4')?.focus();
   });
  }
  panel.querySelectorAll('[data-check-id]').forEach(button=>button.onclick=()=>{
   if(!active(button))return;
   const current=capture();
   const selected=E.reviewChecks(current,state.attempts,todayISO(),button.dataset.checkId,reviewLinks()).find(row=>row.record.id===button.dataset.checkId&&row.ready);
   if(!selected){renderCheckReview(form,current,currentForm,capture);panel.querySelector('h4')?.focus();return;}
   const picker=form.querySelector('[name="'+selected.field+'"]'),scope=form.querySelector('[name="confirmSkill"]');
   picker.value=selected.record.id;scope.checked=false;scope.removeAttribute('checked');
   recentCheckId=selected.record.id;
   capture();render();
   host.querySelector('[name="'+selected.field+'"]')?.focus();
  });
 }
 const importLimit=1_000_000;
 const jsonFile=(data,spaces)=>new Blob([JSON.stringify(data,null,spaces)],{type:'application/json'});

 function ledgerDownload(){
  const damaged=unreadableRaw!==null;
  // A newer write can be visible in storage before its event reaches this tab.
  if(conflicted||verificationStore?.readOnly){
   const copies=verificationStore.copies();
   // Preserve the existing byte-for-byte export of a lone unreadable ledger.
   // If there is another copy, never silently discard it from recovery.
   if(conflicted||!damaged||copies.checkpointRaw!==null||copies.originalsRaw!==null||
      copies.storedRaw!==unreadableRaw||copies.pendingWrites.length){
    return {
     file:jsonFile({schema:'powerhouse-verification-conflict-recovery-v1',copies,openedRecords:records},2),
     name:'powerhouse-verification-conflict-original.json',
     note:'Recovery copies for comparison only. Export any in-tab drafts separately.'
    };
   }
  }
  if(damaged)return {
   file:new Blob([unreadableRaw],{type:'application/json'}),
   name:'powerhouse-verification-v7-unreadable-recovery.json',
   note:'Unreadable original for recovery. Keep it before importing a replacement.'
  };
  const data={schema:'powerhouse-verification-v7',records};
  // The picker measures UTF-8 bytes. Remove indentation before giving up.
  let file=jsonFile(data,2);
  if(file.size>importLimit)file=jsonFile(data);
  return {
   file,name:'powerhouse-verification-v7.json',
   note:file.size>importLimit
    ? 'This complete ledger exceeds 1,000,000 bytes. This version cannot import it. Keep your browser data.'
    : 'Saved records only. Export any in-tab drafts separately.'
  };
 }

 function bindDownloads(currentView){
  const status=host.querySelector('#v7-download-status');
  function request(prepare){
   if(!currentView())return;
   let url;
   try{
    const {file,name,note}=prepare();
    if(!currentView())return;
    const link=document.createElement('a');
    url=URL.createObjectURL(file);
    link.href=url;
    link.download=name;
    let activation;
    link.addEventListener('click',event=>{activation=event;},{once:true});
    if(!currentView())return;
    link.click();
    if(!currentView())return;
    // A link activation cannot tell us whether the native Save completed.
    if(activation&&!activation.defaultPrevented){
     status.textContent='Download requested. Check the file in Downloads before closing this tab. '+note;
     return;
    }
   }catch{
    // Browser errors may contain private filenames or record details.
   }finally{
    if(url)setTimeout(()=>URL.revokeObjectURL(url),1000);
   }
   if(currentView())status.textContent='Download did not start. Keep this tab open and try again.';
  }
  host.querySelector('#v7-draft-export').onclick=()=>{
   if(!currentView())return;
   if(!drafts.size){
    notice='No unsaved chain draft is held in this tab. Existing saved records have their own ledger export.';
    render();
    return;
   }
   request(()=>({
    file:jsonFile({
     schema:'powerhouse-verification-drafts-v1',exportedAt:new Date().toISOString(),
     notice:'Unsubmitted drafts only. These fields are not assessed or saved evidence. Review and re-enter them after comparing the latest saved ledger.',
     drafts:Object.fromEntries(drafts)
    },2),
    name:'powerhouse-private-chain-drafts.json',note:'Private drafts only. Keep a separate copy of the saved ledger.'
   }));
  };
  host.querySelector('#v7-export').onclick=()=>{
   if(!currentView())return;
   if(storageUnavailable||(!hydrated&&unreadableRaw===null)){
    status.textContent='Export unavailable. The original stored data could not be read. Keep this tab open and export your drafts separately.';
    return;
   }
   const pause=hydrated&&!conflicted&&verificationStore?.readOnly;
   if(pause)conflicted=true;
   request(ledgerDownload);
   if(pause&&currentView()){
    // Do not keep counting evidence we just found may be stale.
    const feedback=status.textContent;
    notice='Saving is paused. Export your drafts and compare the recovery copies before reloading.';
    render();
    host.querySelector('#v7-download-status').textContent=feedback;
    window.dispatchEvent(new Event('powerhouse-verification-changed'));
   }
  };
  host.querySelector('#v7-import-original').onclick=()=>{
   if(!selectedOriginalFile)return;
   request(()=>({
    file:new Blob([selectedOriginalFile],{type:'application/json'}),
    name:'powerhouse-selected-verification-original.json',note:'Selected file unchanged. This copy does not verify its contents.'
   }));
  };
 }
 function render(){importRevision++;const view=++viewRevision,currentView=()=>privateActive()&&view===viewRevision;if(sharedView()){host.innerHTML='<h3>Verification desk</h3><p>Personal repair records are hidden in Share-safe mode. Return to your private view to inspect them.</p>';return;}
 if(!compatible){host.innerHTML='<h3>Verification paused</h3><p role="status">The update loaded only partly. Keep any unfinished work safe, then reconnect and reload this page. Your saved records are unchanged.</p>';return;}
 const c=drafts.get(originalId)||records[originalId]||{originalId,skill:'',diagnosis:'',repair:'',markingSource:'',reattemptId:'',transferId:'',delayedId:''};
 const links=reviewLinks(),assessment=originalId?E.assess(c,state.attempts,todayISO(),links):null,values=Object.values(records).map(r=>E.assess(r,state.attempts,todayISO(),links)),retained=values.filter(a=>a.stage==='retained').length;
 host.innerHTML='<div class="panel-head"><div><div class="eyebrow">V71 · chosen weakness verification</div><h3>Prove the repair, one check at a time.</h3><p>A correction is not closure. Link real marked attempts through reattempt, unseen transfer and a delayed check.</p></div></div><p>'+((conflicted||!hydrated||storageUnavailable||unreadableRaw!==null)?'Saved verification counts are paused until recovery. The fields below remain in this tab.':retained+' retained chosen weaknesses / '+values.length+' recorded chains. No whole-topic mastery or predicted examination score is implied.')+'</p><p class="v7-notice" role="status">'+escape(notice)+'</p><label>Original marked attempt<select id="v7-original">'+options(originalId,true)+'</select></label>'+(originalId?'<form id="v7-form"><section id="v25-check-review" aria-labelledby="v25-check-title" hidden></section><div class="v7-grid"><label>Which weakness is being checked?<input name="skill" maxlength="1500" value="'+escape(c.skill)+'" required></label><label>Diagnosis<textarea name="diagnosis" maxlength="1500" required>'+escape(c.diagnosis)+'</textarea></label><label>Smallest targeted repair<textarea name="repair" maxlength="1500">'+escape(c.repair)+'</textarea></label><label>Verified marking source / scheme reference<input name="markingSource" maxlength="1500" value="'+escape(c.markingSource)+'"></label></div><label><input type="checkbox" name="keyHold" '+(c.keyHold?'checked':'')+'> The answer key remains unverified or disputed</label><div class="v7-grid">'+[['reattemptId','Independent reattempt'],['transferId','Fresh unseen transfer'],['delayedId','Delayed unseen check, at least 7 days later']].map(([key,label])=>'<label>'+label+'<select name="'+key+'">'+options(c[key])+'</select></label>').join('')+'</div><label><input type="checkbox" name="confirmSkill" '+(c.confirmSkill?'checked':'')+'> I checked that all selected attempts assessed this chosen weakness, were independently marked and used the stated verified source.</label><p><strong>'+escape(assessment.label)+'</strong> — '+escape(assessment.next)+'</p><p>Each passing check needs all recorded marks, no unresolved audited lost marks or errors, no guessed items and unaided conditions. Transfer and delayed checks need different actual question references and must be labeled unseen in the attempt ledger. Equivalent references are detected; you must still judge whether the question is materially different. A later explicitly linked failed check reopens the weakness; use Reopen for an unlinked or same-day failure. If a whole paper has unrelated lost marks, log the honestly marked relevant subset as its own attempt; do not change the real paper score.</p><button type="submit" class="primary-btn">Save and assess this chain</button> <button type="button" id="v7-reopen" class="secondary-btn">Reopen chosen weakness</button></form>':'<p>Log your first independent marked attempt before making a repair chain. No sample scores are inserted.</p>')+'<div class="v7-actions"><button type="button" id="v7-export" class="secondary-btn">Export verification ledger</button><button type="button" id="v7-draft-export" class="secondary-btn">Export in-tab chain drafts</button><button type="button" id="v7-import" class="secondary-btn">Import ledger</button><button type="button" id="v7-import-original" class="secondary-btn"'+(selectedOriginalFile?'':' hidden')+'>Export selected ledger file unchanged</button><input id="v7-file" type="file" accept=".json,application/json" hidden></div><p id="v7-download-status" role="status"></p><details><summary>First use: one truthful evidence chain</summary><ol><li>Attempt a small question set without notes or AI.</li><li>Mark against an authoritative source and log the actual result.</li><li>Name one weakness, repair narrowly and link a closed-book check.</li><li>Use a new question for transfer, then wait at least seven days for a delayed check.</li><li>If a later result fails, reopen the chosen weakness.</li></ol><p>Notion holds the canonical Paper Engine and academic Error Bank; Calendar stores intended time; Drive stores sources. This local desk is an execution aid.</p><a href="https://ai-mastery-atlas.phenlleyniron.chatgpt.site/#beginner-academy" target="_blank" rel="noreferrer">Learn Notion, RemNote and Claude Code from the first step</a></details>';
 document.getElementById('v7-original').onchange=e=>{if(!currentView())return;originalId=e.target.value;recentCheckId='';render();};
 if(originalId){const form=document.getElementById('v7-form'),sourceId=originalId,currentForm=()=>currentView()&&form.isConnected&&host.querySelector('#v7-form')===form&&originalId===sourceId,capture=()=>{if(!currentForm())return null;importRevision++;const f=new FormData(form),draft={originalId:sourceId,...Object.fromEntries(f),keyHold:f.has('keyHold'),confirmSkill:f.has('confirmSkill')};const prior=drafts.get(sourceId)||c;
 if(checkFields.some(key=>(prior[key]??'')!==(draft[key]??''))||
    ['skill','markingSource'].some(key=>String(prior[key]??'').trim()!==String(draft[key]??'').trim())){
  const box=form.querySelector('[name="confirmSkill"]');
  if(box){box.checked=false;box.removeAttribute('checked');}
  draft.confirmSkill=false;
 }
 host.querySelector('#v7-download-status').textContent='';
 drafts.set(sourceId,draft);if(!conflicted&&hydrated&&!storageUnavailable){notice='Unsaved draft kept in this tab. Save the chain or export drafts before closing.';const status=host.querySelector('.v7-notice');if(status&&status.textContent!==notice)status.textContent=notice;}return draft;};form.oninput=capture;form.onchange=()=>{const draft=capture();if(draft)renderCheckReview(form,draft,currentForm,capture);};renderCheckReview(form,c,currentForm,capture);form.onsubmit=e=>{e.preventDefault();if(!currentForm())return;
  const draft=capture();
  if(checkFields.some(key=>unavailable(draft[key]))){
   notice='Chain not saved. Restore the missing checks in the attempt ledger, or replace or clear each missing link. Your draft is still here.';
  }else{
   try{save(E.validate(draft,state.attempts,todayISO()));}catch(err){notice=err.message;}
  }
  render();
 };
 document.getElementById('v7-reopen').onclick=()=>{if(!currentForm())return;const current=capture();if(!confirm('Reopen this chosen weakness and keep a recovery copy?')||!currentForm())return;const next={...current,reattemptId:'',transferId:'',delayedId:'',confirmSkill:false};if(!save(next))drafts.set(sourceId,next);render();};}
 bindDownloads(currentView);
 const fileInput=document.getElementById('v7-file');
 document.getElementById('v7-import').onclick=()=>{if(currentView())fileInput.click();};
 fileInput.addEventListener('cancel',()=>{if(currentView())importRevision++;});
 fileInput.onchange=async e=>{
  if(!currentView()||e.target!==fileInput)return;
  const revision=++importRevision,currentRead=()=>currentView()&&revision===importRevision&&fileInput.isConnected&&host.querySelector('#v7-file')===fileInput;
  try{
   const f=fileInput.files[0];if(!f)return;
   // Even a rejected file must replace the previous download target.
   selectedOriginalFile=f;
   host.querySelector('#v7-import-original').hidden=false;
   host.querySelector('#v7-download-status').textContent='';
   if(f.size>importLimit)throw Error('Backup too large. Choose a file of at most 1,000,000 bytes.');
   const incomingText=await f.text();if(!currentRead()||fileInput.files[0]!==f)return;
   const d=JSON.parse(incomingText);if(d.schema!=='powerhouse-verification-v7'||!d.records||typeof d.records!=='object'||Array.isArray(d.records)||Object.keys(d.records).length>20000)throw Error('Wrong backup format.');
   const reviewed=parseStored(JSON.stringify(d.records)),clean={};for(const [id,r] of Object.entries(reviewed)){const c=E.validate(r,state.attempts,todayISO());if(id!==c.originalId)throw Error('Source mismatch.');clean[id]=c;}
   if(!currentRead()||!verificationStore)return;
   const form=host.querySelector('#v7-form'),source=originalId,fields=()=>form?new FormData(form):null,retainForm=()=>{if(!currentRead()||!form||host.querySelector('#v7-form')!==form||originalId!==source)return;const data=fields();drafts.set(source,{originalId:source,...Object.fromEntries(data),keyHold:data.has('keyHold'),confirmSkill:data.has('confirmSkill')});};
   // Retain visible fields before a later render can detach their controls.
   retainForm();
   const review={store:verificationStore,opened:storedBaseline,copies:JSON.stringify(verificationStore.copies()),attempts:JSON.stringify(state.attempts),fields:form?JSON.stringify([...fields()]):null};
   if(!currentRead()||!confirm('Replace this separate verification ledger? Existing attempts stay unchanged and a recovery copy is kept.'))return;
   // Native modal dialogs can leave same-task storage reads stale in Chromium.
   // A genuine new task must run before any recovery archive or ledger write.
   await new Promise(resolve=>setTimeout(resolve,0));
   if(!currentRead()||fileInput.files[0]!==f)return;
   retainForm();
   if(verificationStore!==review.store||storedBaseline!==review.opened||originalId!==source||host.querySelector('#v7-form')!==form||JSON.stringify(state.attempts)!==review.attempts||(form?JSON.stringify([...fields()]):null)!==review.fields)throw Error('The selected source, attempts or current fields changed. Review the ledger file again.');
   if(JSON.stringify(verificationStore.copies())!==review.copies||verificationStore.raw!==storedBaseline||localStorage.getItem(KEY)!==legacyBaseline)throw Error('Another tab changed this ledger. Export in-tab drafts and reload before importing.');
   verificationStore.replace(clean);records=clean;storedBaseline=JSON.stringify(clean);unreadableRaw=null;hydrated=true;conflicted=false;originalId='';notice='Verification ledger imported; statuses were recalculated from current attempts. In-tab drafts and the selected original file remain separately exportable; compare them before saving.';window.dispatchEvent(new Event('powerhouse-verification-changed'));
  }catch(err){if(!currentRead())return;notice=err.message+' Existing ledger was kept. The selected file remains exportable without alteration.';}
  if(currentRead())render();
 };
 }
 function open(id,field='',checkId=''){
  if(!privateActive()||!state.attempts.some(a=>a.id===id))return false;
  originalId=id;recentCheckId=checkId;navigate('repairs');render();
  const allowed=['skill','diagnosis','repair','markingSource','reattemptId','transferId','delayedId','confirmSkill'];
  const target=checkId?host.querySelector('#v25-check-title'):allowed.includes(field)?host.querySelector('[name="'+field+'"]'):null;
  (target||host).scrollIntoView({block:'start'});
  (target||document.getElementById('v7-original'))?.focus({preventScroll:true});
  return true;
 }
 function snapshot(){if(!compatible)return {readable:false,incompleteUpdate:true,records};return {readable:hydrated&&!storageUnavailable&&!conflicted&&unreadableRaw===null,records};}
 window.PowerhouseVerificationDesk=Object.freeze({snapshot,open,reviewSavedCheck(id){
  if(!privateActive()||!snapshot().readable)return false;
  const result=state.attempts.find(row=>row.id===id);
  const links=reviewLinks(),source=result?.sourceAttemptId||result?.chainId||links?.[id];
  const chain=source&&records[source];
  if(!chain||!E.reviewChecks(chain,state.attempts,todayISO(),id,links).some(row=>row.record.id===id))return false;
  return open(chain.originalId,'',id);
 }});
 render();if(typeof window.dispatchEvent==='function'&&typeof Event==='function')window.dispatchEvent(new Event('powerhouse-verification-changed'));const earlier=window.PowerhouseUpgrade?.onSave;if(window.PowerhouseUpgrade)window.PowerhouseUpgrade.onSave=function(){earlier?.apply(this,arguments);render();};
 document.addEventListener('click',e=>{const target=typeof e.target?.closest==='function'?e.target:e.target?.parentElement;if(target?.closest('#v7-verification')||e.composedPath?.().includes(document.getElementById('v7-verification')))return;if(target?.closest('#share-safe-btn')){render();return;}if(target?.closest('#rt-review-key'))return;const seen=viewRevision;setTimeout(()=>{if(seen===viewRevision&&!host.contains(document.activeElement))render();},50);});
 document.addEventListener('powerhouse-share-state',()=>render());
 if(typeof MutationObserver==='function'){new MutationObserver(records=>{if(sharedView()||records.some(record=>(record.oldValue||'').split(/\s+/).includes('share-safe')))render();}).observe(document.body,{attributes:true,attributeFilter:['class'],attributeOldValue:true});}
 window.addEventListener('pagehide',()=>{pageActive=false;importRevision++;viewRevision++;});
 window.addEventListener('pageshow',()=>{pageActive=true;render();});
 window.addEventListener('popstate',()=>render());
 window.addEventListener('hashchange',()=>render());
 window.addEventListener('storage',e=>{if(e.key===null||e.key===KEY||e.key===verificationStore?.checkpointKey){conflicted=true;notice='Another tab changed this ledger. Saving is paused; your in-tab drafts are preserved. Export drafts and reload before editing the latest copy.';try{
  // Current saves wrap the ledger in an isolated checkpoint. A legacy
  // write carries the ledger directly. Neither grants this tab write access.
  if(e.key===verificationStore?.checkpointKey&&e.newValue!==null){
   const cp=JSON.parse(e.newValue);
   if(cp?.schema!=='trinity-checkpoint-v1'||(cp.mode!==undefined&&cp.mode!=='isolated-v1')||typeof cp.head!=='string'||!cp.head)throw Error('Invalid checkpoint');
   parseStored(cp.head);
  }else if(e.key===KEY&&e.newValue!==null){
   if(e.newValue==='')throw Error('Empty ledger');
   parseStored(e.newValue);
  }
 }catch{notice='Another tab wrote unreadable verification data. Your in-tab drafts are preserved; export them and reload for recovery.';}render();window.dispatchEvent(new Event('powerhouse-verification-changed'));}});
});
