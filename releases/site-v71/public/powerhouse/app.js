/* V6 working surface. The original storage keys and modules remain compatible. */
(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {
  const M=PowerhouseModel, el=id=>document.getElementById(id), esc=escapeHTML;
  let filters={search:'',subject:'all',type:'all',error:'all',range:'all',record:'',stage:'all',sort:'newest'},page=0,cloud={authenticated:false,enabled:false,revision:0,accountKey:null,busy:false,pending:false,review:null},saveDelay,suppress=false;
  // A response from before sharing must not reopen a comparison after returning.
  let cloudView = 0;
  const currentCloudView = view => view === cloudView && backupImportPrivate();
  const CLOUD_PREF='alpp_cloud_connection_v1';
  const readPref=()=>{try{return JSON.parse(localStorage.getItem(CLOUD_PREF)||'{}')}catch{return {}}};
  const writePref=value=>{try{localStorage.setItem(CLOUD_PREF,JSON.stringify(value))}catch{}};
  const fingerprint=value=>{const s=JSON.stringify(value);let hash=2166136261;for(let i=0;i<s.length;i++){hash^=s.charCodeAt(i);hash=Math.imul(hash,16777619)}return `${s.length}:${hash>>>0}`};
  const snapshot=()=>({...state,evidenceCycle});
  const countCopy=s=>`${s?.attempts?.length||0} attempts · ${s?.retests?.filter(r=>!PowerhouseEvidence.hasProof(r)).length||0} open retests · ${s?.dailyEntries?.length||0} daily entries`;
  const percent=value=>value==null?'—':`${Math.round(value)}%`;
  const download=(name,text,type='application/json')=>{const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  const signedHref='/signin-with-chatgpt?return_to=%2F';
  function inject(){
    const skip=document.createElement('a');skip.className='v6-skip';skip.href='#main-workspace';skip.textContent='Skip to study workspace';document.body.prepend(skip);document.querySelector('main').id='main-workspace';
    const command=el('panel-command');
    command.insertAdjacentHTML('afterbegin',`<div class="v6-sync"><div><span class="v6-dot" id="v6-sync-dot"></span><strong id="v6-sync-title" role="status" aria-live="polite">Checking cloud saving…</strong><small id="v6-sync-note">Your browser copy remains available.</small><small id="v6-sync-scope">Account saving covers the main evidence log, including attempts and retests. It does not back up this browser’s unsubmitted draft or imported Study Library. Study Tracker saves separately.</small></div><div class="v6-sync-actions"><a class="secondary-btn" id="v6-signin" href="${signedHref}" target="_top" hidden>Sign in to save</a><button class="secondary-btn" id="v6-connect" type="button" hidden>Connect evidence</button><button class="secondary-btn" id="v6-sync-now" type="button" hidden>Save now</button></div></div>`);
    command.querySelector('.subject-grid').insertAdjacentHTML('afterend',`<section class="panel v6-review" aria-labelledby="v6-review-title"><div class="panel-head"><div><div class="eyebrow">Your evidence · last 7 days</div><h3 id="v6-review-title">Weekly review</h3><p>Recorded performance across your chosen questions. These are not predicted exam results.</p></div><button class="secondary-btn" id="v6-review-copy" type="button">Copy review</button></div><div class="v6-private"><div class="v6-review-grid" id="v6-review-stats"></div><div class="v6-days" id="v6-review-days"></div><div id="v6-review-subjects"></div><div id="v6-trend-chart"></div><p class="v6-note" id="v6-review-action"></p></div><div class="v6-review-actions"><button class="secondary-btn" id="v6-review-ledger" type="button">Review attempts</button><button class="secondary-btn" id="v6-review-retests" type="button">Open due retests</button></div></section>`);
    const ledger=el('panel-attempts').querySelector('.panel');ledger.querySelector('.panel-head').insertAdjacentHTML('afterend',`<div class="v6-filters"><input id="v6-ledger-search" type="search" aria-label="Search evidence" placeholder="Search question, topic or correction"><select id="v6-ledger-subject" class="filter-select" aria-label="Filter subject"><option value="all">All subjects</option>${SUBJECTS.map(s=>`<option value="${s}">${titleCase(s)}</option>`).join('')}</select><select id="v6-ledger-type" class="filter-select" aria-label="Filter attempt type"><option value="all">All types</option>${Object.entries(ATTEMPT_TYPE_NAMES).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select><select id="v6-ledger-error" class="filter-select" aria-label="Filter error"><option value="all">All errors</option><option value="clean">No error recorded</option>${Object.entries(ERROR_NAMES).map(([v,n])=>`<option value="${v}">${v} · ${n}</option>`).join('')}</select><select id="v6-ledger-range" class="filter-select" aria-label="Filter date range"><option value="all">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select><select id="v14-ledger-stage" class="filter-select" aria-label="Filter next evidence action"><option value="all">All evidence states</option><option value="repair">Diagnosis / repair needed</option><option value="reattempt">Reattempt pending</option><option value="transfer">Fresh transfer needed</option><option value="waiting">Retest waiting</option><option value="ready">Retest ready</option><option value="retained">Chosen weakness retained</option><option value="recorded">Other recorded evidence</option></select><select id="v14-ledger-sort" class="filter-select" aria-label="Sort marked evidence"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="loss">Largest recorded mark loss</option><option value="subject">Subject, then date</option></select><button class="secondary-btn" id="v6-csv" type="button">Export filtered CSV</button></div><p class="v6-count v6-private" id="v6-ledger-count"></p>`);
    ledger.insertAdjacentHTML('beforeend','<div class="v6-review-actions"><button class="secondary-btn" id="v6-ledger-prev" type="button">Previous</button><span class="v6-count" id="v6-ledger-page"></span><button class="secondary-btn" id="v6-ledger-next" type="button">Next</button></div>');
    document.body.insertAdjacentHTML('beforeend',`<dialog id="v6-copy-dialog"><div class="dialog-head"><h2 id="v6-copy-title">Weekly evidence review</h2><button class="icon-btn" data-v6-close="v6-copy-dialog" aria-label="Close">×</button></div><div class="dialog-body"><div class="v6-summary-text" id="v6-copy-text" tabindex="0"></div><p class="v6-note">If clipboard access is unavailable, select and copy the text above.</p><button class="primary-btn" id="v6-copy-again" type="button">Copy text</button></div></dialog><dialog id="v6-cloud-dialog"><div class="dialog-head"><h2>Review your two copies</h2><button class="icon-btn" data-v6-close="v6-cloud-dialog" aria-label="Close">×</button></div><div class="dialog-body"><p>Choose which copy to continue with. Records are not automatically merged or overwritten.</p><div class="v6-cloud-options"><div><h3>This browser</h3><p id="v6-local-count"></p><button class="primary-btn" id="v6-use-local" type="button">Save this copy to cloud</button></div><div><h3>Your cloud copy</h3><p id="v6-cloud-count"></p><p class="v6-note" id="v6-cloud-date"></p><button class="primary-btn" id="v6-use-cloud" type="button">Use cloud copy here</button></div></div><p class="v6-note">Saving this browser copy replaces the cloud copy. Download both before choosing if either has records you need.</p><button class="secondary-btn" id="v6-download-both" type="button">Download both copies</button></div></dialog>`);
    document.querySelectorAll('[data-v6-close]').forEach(b=>b.onclick=()=>el(b.dataset.v6Close).close());
    el('attempt-form').insertAdjacentHTML('afterbegin','<input type="hidden" id="v6-edit-id"><input type="hidden" id="v6-source-id">');
    el('data-dialog').querySelector('.dialog-body').insertAdjacentHTML('beforeend', '<div class="field" style="margin-top:20px"><label for="v6-recovery-select">Recovery snapshots</label><select id="v6-recovery-select"></select><button class="secondary-btn" id="v6-restore-recovery" type="button" style="margin-top:10px">Restore selected snapshot</button></div>');
    el('data-btn').addEventListener('click', renderRecovery);
    el('data-dialog').addEventListener('close', event => {
      if (!event.currentTarget.open) clearRecovery();
    });
    el('v6-restore-recovery').onclick=restoreRecovery;
    const nav=el('app-tabs'),tools=document.createElement('details');tools.className='v6-tools-menu';tools.innerHTML='<summary>Study tools · tracker, resources and subject Intelligence</summary><nav aria-label="Study tools"></nav>';
    nav.querySelectorAll('a').forEach(a=>tools.querySelector('nav').append(a));document.querySelector('main').prepend(tools);
    // Move the frequent actions together while retaining every original view.
    el('v6-review-copy').onclick=()=>showText('Weekly evidence review',reviewText());el('v6-review-ledger').onclick=()=>navigate('attempts');el('v6-review-retests').onclick=()=>navigate('repairs');
    ['search','subject','type','error','range'].forEach(k=>el(`v6-ledger-${k}`).addEventListener(k==='search'?'input':'change',e=>{filters[k]=e.target.value;filters.record='';page=0;renderLedger()}));
    for(const key of ['stage','sort'])el('v14-ledger-'+key).onchange=event=>{filters[key]=event.target.value;filters.record='';page=0;renderLedger();};el('v6-ledger-count').setAttribute('role','status');el('v6-ledger-count').setAttribute('aria-live','polite');
    el('v6-ledger-prev').onclick=()=>{page=Math.max(0,page-1);renderLedger()};el('v6-ledger-next').onclick=()=>{page++;renderLedger()};el('v6-csv').onclick=exportCsv;
    el('v6-copy-again').onclick=async()=>{try{await navigator.clipboard.writeText(el('v6-copy-text').textContent);toast('Text copied.')}catch{toast('Select the text and copy it manually.')}};
    el('v6-connect').onclick=()=>connect();
    el('v6-sync-now').onclick=()=>saveCloud();
    const dialog = el('v6-cloud-dialog');
    const comparisonButtons = ['v6-use-cloud', 'v6-use-local', 'v6-download-both'].map(el);
    const comparisonDetails = ['v6-local-count', 'v6-cloud-count', 'v6-cloud-date'].map(el);
    function clearComparison() {
      cloud.review = null;
      for (const detail of comparisonDetails) detail.textContent = '';
      for (const button of comparisonButtons) button.onclick = null;
    }
    dialog.addEventListener('close', () => {
      // A close event may arrive after a new comparison has opened.
      if (!dialog.open) clearComparison();
    });
    function leavePrivateView() {
      clearRecovery();
      cloudView++;
      clearTimeout(saveDelay);
      const interrupted = cloud.busy || cloud.review;
      clearComparison();
      if (dialog.open) dialog.close();
      if (interrupted) {
        // An upload may already have reached the account. Compare before retrying.
        cloud.busy = false;
        cloud.enabled = false;
        status('Cloud check interrupted', 'Reconnect to review the latest copies.');
        el('v6-connect').hidden = false;
        el('v6-sync-now').hidden = true;
      }
    }
    function resumePrivateView() {
      if (cloud.enabled && cloud.pending) saveCloud();
    }
    window.addEventListener('pagehide', leavePrivateView);
    window.addEventListener('pageshow', event => { if (event.persisted) resumePrivateView(); });
    document.addEventListener('powerhouse-share-state', () => {
      if (shareSafeMode) leavePrivateView();
      else { render(); resumePrivateView(); }
    });
    el('v6-copy-dialog').addEventListener('close',()=>el('v6-copy-text').textContent='');
    document.addEventListener('click',e=>{const b=e.target.closest('[data-v6-edit],[data-v6-mistake]');if(!b)return;const a=state.attempts.find(a=>a.id===(b.dataset.v6Edit||b.dataset.v6Mistake));if(!a)return;if(b.dataset.v6Edit)editAttempt(a);else showText('Mistake Storage Unit',mistakeText(a))});
    window.addEventListener('online',()=>{if(cloud.enabled)saveCloud()});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){render();if(cloud.enabled&&cloud.pending)saveCloud()}});
    window.addEventListener('storage',e=>{if(e.key===APP_KEY){cloud.enabled=false;if(!backupImportPrivate())return;status('Another tab changed your evidence','Review both copies before continuing.','error');el('v6-connect').hidden=false;el('v6-sync-now').hidden=true;toast('Another tab changed the browser copy. Refresh before editing more.')}});
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!document.querySelector('dialog[open]')){e.preventDefault();openAttemptDialog()}});
  }
  // A different tab can prepend a snapshot even if its subsequent ledger save fails.
  // Keep the exact list behind the displayed positions only while reviewing it.
  let recoveryAtOpen = null;
  function clearRecovery() {
    recoveryAtOpen = null;
    el('v6-recovery-select')?.replaceChildren();
    const restore = el('v6-restore-recovery');
    if (restore) restore.disabled = true;
  }
  function renderRecovery() {
    if (!backupImportPrivate() || !el('data-dialog')?.open) return;
    recoveryAtOpen = null;
    const picker = el('v6-recovery-select');
    const restore = el('v6-restore-recovery');
    restore.disabled = true;
    try {
      const raw = recoveryBytes();
      const rows = JSON.parse(raw ?? '[]');
      if (!Array.isArray(rows) || rows.some(row => !row?.state || typeof row.state !== 'object' || Array.isArray(row.state))) {
        throw new Error('Invalid recovery list');
      }
      const options = rows.map((row, index) => {
        const date = new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' });
        return new Option(`${date} · ${row.label} · ${row.state.attempts?.length || 0} attempts`, String(index));
      });
      picker.replaceChildren(...(options.length ? options : [new Option('No recovery snapshots yet')]));
      recoveryAtOpen = raw;
      restore.disabled = !options.length;
    } catch {
      picker.replaceChildren(new Option('Recovery snapshots unavailable'));
    }
  }
  function checkRecoveryList(raw) {
    if (raw !== null && raw === recoveryAtOpen && raw === recoveryBytes()) return true;
    recoveryAtOpen = null;
    el('v6-restore-recovery').disabled = true;
    reportBackupStatus('Recovery snapshots changed. Nothing was restored. Close and reopen Profile & backup, then choose again.');
    return false;
  }
  async function restoreRecovery() {
    const dialog = el('data-dialog');
    if (!backupImportPrivate() || !dialog?.open) return;
    retireBackupImport();
    const revision = backupImportRevision;
    let replaced = false;
    try {
      const selection = el('v6-recovery-select').value;
      const raw = recoveryAtOpen;
      if (!checkRecoveryList(raw)) return;
      if (!/^(?:0|[1-9]\d*)$/.test(selection)) return;
      const row = JSON.parse(raw)[Number(selection)];
      const before = backupImportSignature();
      if (!row || !confirm('Restore the snapshot with ' + (row.state?.attempts?.length || 0) + ' attempts? A recovery copy of your current ledger will be saved first.')) return;
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!dialog.open || !backupImportPrivate()) return;
      if (!checkRecoveryList(raw)) return;
      if (revision !== backupImportRevision || selection !== el('v6-recovery-select').value || before !== backupImportSignature()) {
        reportBackupStatus('Restore cancelled because the selection or saved records changed. Review the latest copies first.');
        return;
      }
      adopt(row.state, 'pre-snapshot-restore', () => { replaced = true; });
      cloud.pending = true;
      onSave();
      dialog.close();
      toast('Recovery snapshot restored.');
    } catch {
      if (!backupImportPrivate() || !dialog.open) return;
      reportBackupStatus(replaced ? 'The ledger was restored. Verify the separate study cycle and sync status before continuing.' : 'Could not restore this snapshot. Export your current copy before retrying.');
    }
  }
  function reviewer(){
    const snapshot=window.PowerhouseVerificationDesk?.snapshot?.();
    if(!snapshot?.readable||!globalThis.PowerhouseRecordReview?.forLedger)return a=>({kind:'repair',source:a.id,label:'Verification paused · open Repairs'});
    const {reminders = state.retests, disputedSources} = scheduledEvidence();
    const review = PowerhouseRecordReview.forLedger(state.attempts,reminders,snapshot,todayISO(),globalThis.PowerhouseVerification?.assess);
    if (!disputedSources?.size) return review;
    // Keep the original links for verification. The fallback ledger must
    // not infer readiness or completion from a disputed practice check.
    return attempt => {
      const result = review(attempt);
      if (result.kind === 'repair' || !disputedSources.has(result.source) ||
          (Object.hasOwn(snapshot.records, result.source) && snapshot.records[result.source])) return result;
      return {kind:'repair', source:result.source, label:'Review retest link in Repairs',
        next:'Export a backup before editing the original or its check.'};
    };
  }
  function filtered(reviewState=reviewer()){const search=filters.search.trim().toLowerCase(),floor=filters.range==='all'?'0000-00-00':M.shift(todayISO(),1-Number(filters.range));const rows=state.attempts.filter(a=>(!filters.record||a.id===filters.record)&&(filters.subject==='all'||a.subject===filters.subject)&&(filters.type==='all'||a.type===filters.type)&&(filters.error==='all'||(filters.error==='clean'?!a.error:a.error===filters.error))&&a.date>=floor&&a.date<=todayISO()&&(filters.stage==='all'||reviewState(a).kind===filters.stage)&&(!search||(a.question+' '+(getTopic(a.topicKey)?.name||'')+' '+(a.note||'')).toLowerCase().includes(search)));const newest=(a,b)=>String(b.date+b.createdAt).localeCompare(String(a.date+a.createdAt));return rows.sort(filters.sort==='oldest'?(a,b)=>-newest(a,b):filters.sort==='loss'?(a,b)=>(b.total-b.earned)-(a.total-a.earned)||newest(a,b):filters.sort==='subject'?(a,b)=>a.subject.localeCompare(b.subject)||newest(a,b):newest);}

  function renderLedger(){
    if (shareSafeMode) return;
    const reviewState=reviewer(),rows=filtered(reviewState),pages=Math.max(1,Math.ceil(rows.length/25));page=Math.min(page,pages-1);const s=M.summary(rows,'0000-00-00','9999-12-31');
    el('v6-ledger-count').textContent=`${rows.length} of ${state.attempts.length} attempts · ${s.earned}/${s.total} raw marks · ${percent(s.accuracy)} raw · ${percent(s.trusted)} trusted (${s.audited} audited)`;
    el('attempt-table-body').innerHTML=rows.length?rows.slice(page*25,(page+1)*25).map(a=>{const topic=getTopic(a.topicKey),review=reviewState(a);return `<tr data-attempt-id="${esc(a.id)}"><td>${esc(a.date)}</td><td>${esc(titleCase(a.subject))}</td><td>${esc(ATTEMPT_TYPE_NAMES[a.type]||'Topic question')}<small>${Number(a.minutes)||0} min · ${Number(a.items)||1} items</small></td><td><strong>${esc(a.question)}</strong><small>${esc(topic?.name||'Topic not mapped')}</small>${a.note?`<small>Rule: ${esc(a.note)}</small>`:''}<span class="v14-stage">${esc(review.label)}</span><a class="v14-record-link" href="./index.html?attempt=${encodeURIComponent(a.id)}#attempts">Exact record link</a></td><td>${Number(a.earned)}/${Number(a.total)}<small>${a.trustedEarned!=null?'Trusted '+Number(a.trustedEarned)+'/'+Number(a.total):'Not audited'}</small></td><td>${esc(a.confidence || 'Not recorded')}<small>${Number.isInteger(a.guesses) ? a.guesses + ' guesses' : 'Guess count not recorded'} · ${a.unaided?'closed book':'assistance not excluded'}</small></td><td>${esc(a.error?`${a.error} · ${ERROR_NAMES[a.error]||'Error'}`:'No error recorded')}</td><td><div class="v6-review-actions"><button class="log-mini" data-v14-chain="${esc(review.source)}">Inspect evidence chain</button><button class="log-mini" data-v6-edit="${esc(a.id)}">Edit</button><button class="log-mini" data-v6-mistake="${esc(a.id)}">Copy correction</button><button class="log-mini" data-delete-attempt="${esc(a.id)}">Delete</button></div></td></tr>`}).join(''):'<tr><td colspan="8"><div class="empty-state">No attempts match. Clear a filter or log a marked attempt.</div></td></tr>';
    el('v6-ledger-prev').disabled=page===0;el('v6-ledger-next').disabled=page>=pages-1;el('v6-ledger-page').textContent=`Page ${page+1} of ${pages}`;
    el('v6-csv').disabled=shareSafeMode||!rows.length;
  }
  function editAttempt(a){
    if (shareSafeMode) return;
    if (openAttemptDialog(a.topicKey, a.type) === false || !el('attempt-dialog').open) return;
    if (typeof startCorrectionReview === 'function') startCorrectionReview(a.id, false);
    el('v6-edit-id').value = a.id;
    el('v6-source-id').value = a.sourceAttemptId || PowerhouseEvidence.completedLinks(state.retests)[a.id] || '';
    el('attempt-dialog').querySelector('h2').textContent = 'Correct a recorded attempt';
    const fields={'attempt-date':a.date,'attempt-question':a.question,'marks-earned':a.earned,'marks-total':a.total,'trusted-earned':a.trustedEarned??'','attempt-minutes':a.minutes,'attempt-items':a.items??'','attempt-confidence':a.confidence??'','attempt-guesses':a.guesses??'','attempt-error':a.error||'','attempt-note':a.note||''};Object.entries(fields).forEach(([id,v])=>el(id).value=v);el('attempt-unaided').checked=!!a.unaided;el('attempt-novel').checked=!!a.novelQuestion;
  }
  function reviewText(){
    const end=todayISO(),start=M.shift(end,-6),s=M.summary(state.attempts,start,end),previous=M.summary(state.attempts,M.shift(start,-7),M.shift(start,-1));
    const lines=[`A/L EVIDENCE REVIEW | ${start} to ${end}`,`Marked attempts: ${s.rows.length} | Evidence days: ${s.days}/7`,`Raw: ${s.earned}/${s.total} (${percent(s.accuracy)})`,`Trusted: ${percent(s.trusted)} (${s.audited} audited attempts)`,`Previous 7 days: ${previous.rows.length} attempts; ${percent(previous.accuracy)} raw`,`Attempt time recorded: ${s.minutes} minutes (not total study time)`,...SUBJECTS.map(subject=>{const t=M.summary(s.rows.filter(a=>a.subject===subject),start,end);return `${titleCase(subject)}: ${t.rows.length} attempts; ${t.earned}/${t.total}; ${percent(t.accuracy)} raw`}),`Clean unaided full-credit attempts: ${s.clean}`,retestSchedule().paused ? retestSchedule().notice : `Overdue/due retests: ${actionableRetests().filter(r=>r.due<=end).length}`];
    const top=Object.entries(s.errors).sort((a,b)=>b[1]-a[1])[0];if(top)lines.push(`Main recorded mark loss: ${top[0]} — ${ERROR_NAMES[top[0]]}: ${top[1]} marks`);
    const due=actionableRetests().find(r=>r.due<=end),priority=priorityTopics(1)[0];lines.push(`Next action: ${due?`${due.stage===1?'fresh transfer':'delayed retest'} — ${getTopic(due.topicKey)?.name||'queued topic'}`:retestSchedule().notice?'review the marking source in Repairs':priority?`repair — ${priority.name}`:'one timed closed-book question set, followed by strict marking'}`,'Question difficulty and type vary. These figures describe logged work, not exam readiness.');return lines.join('\n');
  }
  function mistakeText(a){return [`MISTAKE STORAGE UNIT | ${a.date}`,`Subject: ${titleCase(a.subject)} | ${getTopic(a.topicKey)?.name||'Topic'}`,`What happened: ${a.question} — ${a.earned}/${a.total} marks`,`Why: ${a.error?`${a.error} — ${ERROR_NAMES[a.error]}`:'No error family recorded'}`,`Consequence: ${Math.max(0,a.total-a.earned)} marks lost; ${a.guesses||0} guessed items`,`Corrected approach / prevention rule: ${a.note||'Not recorded — add the precise correction after reviewing the scheme.'}`,`Next check: fresh transfer, then delayed closed-book retest.`].join('\n')}
  function showText(title,text){if(shareSafeMode){toast('Turn off Share-safe before opening personal records.');return}el('v6-copy-title').textContent=title;el('v6-copy-text').textContent=text;el('v6-copy-dialog').showModal();navigator.clipboard?.writeText(text).then(()=>toast('Copied.')).catch(()=>{});}
  function exportCsv(){if(shareSafeMode)return;const cell=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const cols=['date','subject','type','question','topic','earned','trustedEarned','total','minutes','items','guesses','confidence','error','note','unaided','novelQuestion'];const lines=[cols.map(cell).join(','),...filtered().map(a=>cols.map(k=>cell(k==='topic'?getTopic(a.topicKey)?.name||'':a[k])).join(','))];download(`powerhouse-evidence-${todayISO()}.csv`,lines.join('\r\n'),'text/csv;charset=utf-8');toast('Filtered evidence exported.');}
  function renderReview(){
    const end=todayISO(),start=M.shift(end,-6),s=M.summary(state.attempts,start,end);el('v6-review-stats').innerHTML=`<div class="v6-stat"><span>Marked attempts<small>${s.days}/7 days with evidence</small></span><strong>${s.rows.length}</strong></div><div class="v6-stat"><span>Raw accuracy<small>${s.earned}/${s.total} recorded marks</small></span><strong>${percent(s.accuracy)}</strong></div><div class="v6-stat"><span>Trusted accuracy<small>${s.audited} audited attempts</small></span><strong>${percent(s.trusted)}</strong></div>`;
    el('v6-review-days').innerHTML=Array.from({length:7},(_,i)=>{const date=M.shift(start,i),n=s.rows.filter(a=>a.date===date).length;return `<div class="v6-day ${n?'has-proof':''}" title="${date}: ${n} marked attempts"><span>${new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'})}</span><strong>${n}</strong><span>${date.slice(8)}</span></div>`}).join('');
    el('v6-review-subjects').innerHTML=SUBJECTS.map(subject=>{const t=M.summary(s.rows.filter(a=>a.subject===subject),start,end);return `<div class="v6-subject-result"><strong style="color:${SYL[subject].color}">${titleCase(subject)}</strong><span>${t.rows.length} attempts · ${percent(t.accuracy)} raw · ${percent(t.trusted)} trusted</span></div>`}).join('');
    const weeks=Array.from({length:4},(_,i)=>{const finish=M.shift(end,(i-3)*7);return M.summary(state.attempts,M.shift(finish,-6),finish)});
    el('v6-trend-chart').innerHTML=weeks.some(w=>w.rows.length)?`<svg class="v6-chart" viewBox="0 0 620 150" role="img" aria-label="Recorded raw accuracy for four consecutive seven-day windows ending today"><line x1="45" x2="600" y1="115" y2="115"/><text x="4" y="20">100%</text><text x="14" y="118">0%</text>${weeks.map((w,i)=>{const x=80+i*140,h=w.accuracy==null?0:w.accuracy*.8;return `<rect x="${x}" y="${115-h}" width="65" height="${h}" rx="4" fill="${i===3?'#ffd166':'#5bc8ff'}"/><text x="${x}" y="${Math.max(16,107-h)}">${percent(w.accuracy)}</text><text x="${x}" y="138">${i===3?'This 7d':`${3-i}w ago`} · ${w.rows.length}</text>`}).join('')}</svg>`:'<p class="v6-note">Your four-week performance chart appears after the first marked attempt.</p>';
    const top=Object.entries(s.errors).sort((a,b)=>b[1]-a[1])[0];el('v6-review-action').textContent=top?`Repair focus: ${ERROR_NAMES[top[0]]} cost ${top[1]} recorded marks this week. Use the smallest correction, then prove it on a fresh question.`:'One strictly marked question set is enough to start. Keep the evidence honest and the next step small.';el('v6-review-copy').disabled=shareSafeMode;
  }
  function status(title,note,kind='pending'){el('v6-sync-title').textContent=title;el('v6-sync-note').textContent=note;el('v6-sync-dot').className='v6-dot '+kind}
  async function cloudRequest(options={}){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
    try{const response=await fetch('/api/powerhouse',{...options,signal:controller.signal});const data=response.status===401?{}:await response.json();return {response,data}}
    catch(error){if(controller.signal.aborted)throw new Error('Connection timed out. Your browser evidence is intact. Review saved copies before retrying.');throw error}
    finally{clearTimeout(timeout)}
  }
  function pauseForAccountCheck(signedOut = false) {
    clearTimeout(saveDelay);
    cloud.authenticated = cloud.enabled = cloud.pending = false;
    cloud.accountKey = null;
    cloud.revision = 0;
    el('v6-signin').hidden = !signedOut;
    el('v6-connect').hidden = signedOut;
    el('v6-sync-now').hidden = true;
    if (signedOut) status('Browser copy only','Sign in to save the evidence ledger across devices.');
    else status('Cloud saving paused', 'Check your signed-in account, then reconnect to review both copies. Your browser copy is unchanged.', 'error');
  }
  async function fetchCloud(view, expectedAccount) {
    const {response:r, data} = await cloudRequest({cache:'no-store'});
    if (!currentCloudView(view)) return null;
    if (r.status === 401) {
      pauseForAccountCheck(true);
      return null;
    }
    if (!r.ok) throw new Error(data.error || 'Cloud saving unavailable.');
    // A conflict refresh belongs to the same account as the attempted save.
    if (typeof data?.accountKey !== 'string' || !data.accountKey ||
        (expectedAccount !== undefined && data.accountKey !== expectedAccount)) {
      pauseForAccountCheck();
      return null;
    }
    if (data.authenticated !== true && data.authenticated !== undefined) {
      pauseForAccountCheck();
      return null;
    }
    if (!Number.isSafeInteger(data.revision) || data.revision < 0 ||
        (data.revision === 0 ? data.snapshot !== null : !data.snapshot || typeof data.snapshot !== 'object' || Array.isArray(data.snapshot))) {
      cloud.enabled = false;
      throw new Error('Cloud history could not be verified. Keep your browser copy and review a private backup.');
    }
    cloud.authenticated = true;
    cloud.accountKey = data.accountKey;
    el('v6-signin').hidden = true;
    return data;
  }
  function compare(remote) {
    const dialog = el('v6-cloud-dialog');
    cloud.enabled = false;
    const browser = snapshot();
    const review = { browser: JSON.stringify(browser) };
    cloud.review = review;
    const current = () => backupImportPrivate() && dialog.open && dialog === el('v6-cloud-dialog') && cloud.review === review;
    function canReplace() {
      if (!current()) return false;
      if (PowerhouseCoreStore.readOnly || PowerhouseCycleStore.readOnly || JSON.stringify(snapshot()) !== review.browser) {
        dialog.close();
        status('Saved evidence changed', 'Review the latest copies before choosing again.', 'error');
        return false;
      }
      return true;
    }
    el('v6-download-both').onclick = () => {
      if (!current()) return;
      download(`powerhouse-two-copies-${todayISO()}.json`, JSON.stringify({browser:JSON.parse(review.browser), cloud:remote.snapshot || null}, null, 2));
    };
    el('v6-use-cloud').onclick = () => { if (canReplace()) restoreCloudCopy(remote); };
    el('v6-use-local').onclick = () => {
      if (!canReplace()) return;
      cloud.revision = remote.revision;
      cloud.enabled = true;
      dialog.close();
      return saveCloud();
    };
    el('v6-local-count').textContent = countCopy(browser);
    el('v6-cloud-count').textContent = remote.snapshot ? countCopy(remote.snapshot) : 'No cloud copy yet.';
    el('v6-cloud-date').textContent = remote.updatedAt ? `Last saved ${new Date(remote.updatedAt).toLocaleString('en-GB',{timeZone:'Asia/Colombo'})} (Sri Lanka)` : 'Your browser evidence can become the first saved copy.';
    el('v6-use-cloud').disabled = !remote.snapshot;
    dialog.showModal();
    status('Choose a copy to continue','Your evidence has not been overwritten.','error');
    el('v6-connect').hidden = false;
    el('v6-sync-now').hidden = true;
  }
  async function connect(initial = false) {
    if (!backupImportPrivate() || cloud.busy || el('v6-cloud-dialog').open) return;
    if (initial && globalThis.PowerhouseCoreStore?.readOnly) {
      status('Evidence saving paused', PowerhouseCoreStore.problem, 'error');
      return;
    }
    const view = cloudView;
    cloud.busy = true;
    try {
      const remote = await fetchCloud(view);
      if (!currentCloudView(view)) return;
      cloud.busy = false;
      if (remote) {
        if (initial) initCloud(remote);
        else compare(remote);
      }
    } catch (error) {
      if (!currentCloudView(view)) return;
      cloud.busy = false;
      status(initial ? 'Browser copy available' : 'Cloud saving unavailable', error.message, 'error');
      el('v6-connect').hidden = false;
    }
  }
  function adopt(data, label = 'pre-cloud-restore', committed = () => {}){
    if (!backupImportPrivate()) throw new Error('Use the private view to restore a backup.');
    TrinityStore.core({ retests: [], ...data });
    PowerhouseEvidence.validateBackup(data,allTopics().map(t=>t.key),SUBJECTS,Object.keys(ATTEMPT_TYPE_NAMES),Object.keys(ERROR_NAMES),todayISO(),SYLLABUS_PLAN.map(r=>r.id));
    const nextCycle=data.evidenceCycle==null?null:prepareCycle(data.evidenceCycle);
    suppress=true;
    try {
      preserveCurrentLedger(label);
      PowerhouseCoreStore.save(data);
      committed();
      state=loadState();
      const cycleSaved=!nextCycle||saveCycle(nextCycle);
      refreshAll();
      renderCycle();
      if(!cycleSaved)throw new Error('Core evidence was restored, but the study cycle could not be saved. The cloud copy is intact.');
      if(state.profileSetupComplete)el('welcome-dialog').close();
    } finally { suppress=false; }
  }
  function remember(){writePref({accountKey:cloud.accountKey,revision:cloud.revision,savedFingerprint:fingerprint(snapshot())});}
  function connected(){el('v6-connect').hidden=true;el('v6-sync-now').hidden=false;status('Evidence saved to your account','Cloud copy is private to your signed-in account.','saved')}
  function restoreCloudCopy(remote) {
    if (!remote.snapshot) return;
    try {
      adopt(remote.snapshot);
      cloud.revision = remote.revision;
      cloud.enabled = true;
      cloud.pending = false;
      remember();
      el('v6-cloud-dialog').close();
      connected();
      toast('Cloud evidence restored. Previous browser copy is in recovery snapshots.');
    } catch (error) {
      status('Restore needs review', error.message + ' Export a private backup before retrying.', 'error');
    }
  }
  async function saveCloud() {
    if (!backupImportPrivate() || !cloud.enabled || !cloud.authenticated || suppress) return;
    if (cloud.busy) { cloud.pending = true; return; }
    if (PowerhouseCoreStore.readOnly || PowerhouseCycleStore.readOnly) {
      cloud.enabled = false;
      status('Cloud saving paused', 'Review the saved copies in Data & backup before reconnecting.', 'error');
      el('v6-connect').hidden = false;
      el('v6-sync-now').hidden = true;
      return;
    }
    if (!navigator.onLine) {
      cloud.pending = true;
      status('Waiting for connection','Your changes remain in this browser. Keep a backup.','error');
      return;
    }
    const view = cloudView;
    cloud.busy = true;
    cloud.pending = false;
    const accountKey = cloud.accountKey;
    const data = snapshot(), sig = fingerprint(data);
    status('Saving evidence…','Your browser copy is available while saving.');
    try {
      const {response:r, data:result} = await cloudRequest({
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({accountKey, snapshot:data, revision:cloud.revision})
      });
      if (!currentCloudView(view)) return;
      if (r.status === 401 || r.status === 412) {
        pauseForAccountCheck(r.status === 401);
        return;
      }
      if (r.status === 409) {
        const newer = await fetchCloud(view, accountKey);
        if (newer && currentCloudView(view)) compare(newer);
        return;
      }
      if (!r.ok) throw new Error(result.error || 'Cloud saving failed.');
      if (!Number.isSafeInteger(result?.revision) || result.revision !== cloud.revision + 1) {
        cloud.enabled = false;
        el('v6-connect').hidden = false;
        el('v6-sync-now').hidden = true;
        throw new Error('Save receipt incomplete. Reconnect and compare both copies before trying again.');
      }
      cloud.revision = result.revision;
      writePref({accountKey, revision:cloud.revision, savedFingerprint:sig});
      connected();
      if (fingerprint(snapshot()) !== sig) cloud.pending = true;
      if (cloud.pending && cloud.enabled && navigator.onLine) saveDelay = setTimeout(saveCloud,400);
    } catch (error) {
      if (!currentCloudView(view)) return;
      cloud.pending = true;
      status('Changes need cloud saving',error.message,'error');
    } finally {
      if (view === cloudView) cloud.busy = false;
    }
  }
  function initCloud(remote) {
    const pref = readPref();
    if (!pref || pref.accountKey !== remote.accountKey) {
      status('Cloud saving ready to connect', 'Review your browser evidence before saving it to this account.');
      el('v6-connect').hidden = false;
    } else if (fingerprint(snapshot()) === pref.savedFingerprint && remote.snapshot) {
      // Recheck both stores in case another tab wrote during the account request.
      if (PowerhouseCoreStore.readOnly) throw new Error(PowerhouseCoreStore.problem);
      if (PowerhouseCycleStore.readOnly) throw new Error(PowerhouseCycleStore.problem);
      // Reopening an unchanged copy must not consume a recovery slot.
      const sameRevision = Number.isSafeInteger(remote.revision) && remote.revision > 0 && remote.revision === pref.revision;
      if (!sameRevision) adopt(remote.snapshot);
      cloud.revision = remote.revision;
      cloud.enabled = true;
      if (!sameRevision) remember();
      connected();
    } else if (remote.revision === pref.revision) {
      cloud.revision = remote.revision;
      cloud.enabled = true;
      saveCloud();
    } else {
      status('Newer evidence exists on another device', 'Review your browser and cloud copies before saving.', 'error');
      el('v6-connect').hidden = false;
    }
  }
  function render(){if(!el('v6-ledger-search'))return;renderReview();renderLedger()}
  function onSave(){if(suppress)return;cloud.pending=true;clearTimeout(saveDelay);if(cloud.enabled)saveDelay=setTimeout(saveCloud,900)}
  window.PowerhouseUpgrade={onSave,onRender:render,showEvidence(patch={}){if(patch.record===undefined)filters.record='';filters.stage=patch.stage||'all';filters.sort=patch.sort||'newest';el('v14-ledger-stage').value=filters.stage;el('v14-ledger-sort').value=filters.sort;for(const key of ['search','subject','type','error','range','record']){if(patch[key]!==undefined){filters[key]=String(patch[key]);if(el('v6-ledger-'+key))el('v6-ledger-'+key).value=filters[key];}}page=0;navigate('attempts');renderLedger();}};
  window.addEventListener('powerhouse-verification-changed',()=>{if(!shareSafeMode)renderLedger();});
  inject();render();connect(true);
  Promise.resolve().then(()=>{if(!shareSafeMode&&window.PowerhouseVerificationDesk)renderLedger();});
});
