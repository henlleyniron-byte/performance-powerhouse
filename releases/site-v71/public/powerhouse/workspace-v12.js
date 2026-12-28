/* V12 organizes the existing workspaces. Evidence remains in the original ledgers. */
(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {
 const get=id=>document.getElementById(id),esc=escapeHTML,M=PowerhouseReview,command=get('panel-command'),review=get('v12-review-existing');
 const weekly=document.querySelector('.v6-review');if(weekly){const details=document.createElement('details');details.className='v12-disclosure';const summary=document.createElement('summary');summary.textContent='Weekly report & four-week trend';details.append(summary,weekly);review.append(details);}
 const next=get('next-study-block');if(next)review.append(next);
 const legacy=document.createElement('details');legacy.className='v12-disclosure v12-legacy';const label=document.createElement('summary');label.textContent='Detailed dashboard · subject summaries, diagnostics & execution guard';legacy.append(label);
 const execution=get('execution-desk'),cycle=get('cycle-title')?.closest('section'),sync=document.querySelector('.v6-sync');
 for(const node of [...command.children])if(![execution,cycle,sync].includes(node))legacy.append(node);
 const lead=document.createElement('section');
 lead.className='v12-home practice-desk';
 lead.setAttribute('aria-labelledby','practice-title');
 lead.innerHTML=`
   <div class="practice-intro">
     <h2 id="practice-title">Practice desk</h2>
     <p>Choose a question for a closed-book attempt, or record work you have marked.</p>
     <div class="practice-actions">
       <a class="primary-btn" id="practice-select-questions" href="./paper-analysis/#practice-packet">Choose a practice set</a>
       <button class="secondary-btn" id="practice-record" type="button">Record marked work</button>
     </div>
     <button class="practice-next" type="button" id="practice-next">Go to my next action</button>
     <details class="practice-release"><summary>What’s new in V71</summary><p>When a marking key is disputed, save the hold under Repairs. That question will wait across the timetable, retest desk and weekly review. Use <strong>Review held key</strong> to reopen it.</p><p>Choose <strong>Mark by question</strong> to tally a full set or a range such as Q41–50. Undo a tap, find a missing mark or revisit a correct guess. The review groups MCQs by question number. A guessed mistake counts once.</p><p>Only totals, item count and guess count transfer to the attempt form. Closing this temporary grid clears the individual rows.</p></details>
   </div>
   <aside class="v12-private practice-evidence" aria-labelledby="practice-week-title">
     <h3 id="practice-week-title">Last seven days</h3><div id="v12-home-state" role="status"></div>
   </aside>
   <p class="practice-recovery" id="practice-recovery-status" role="status">Weekly counts are unavailable while your saved data needs review.</p>
   <details class="practice-tools"><summary>Timers, recall and study tools</summary>
     <div class="v12-actions">
       <button class="secondary-btn" id="v12-review" type="button">Review my evidence</button>
       <button class="secondary-btn" id="command-paper-timer" type="button">Paper timer · 120 min</button>
       <button class="secondary-btn" id="physics-structured-timer" type="button">Physics Paper II · 20 min</button>
       <button class="secondary-btn" id="recall-open" type="button">Recall cards <span class="tab-badge" id="recall-due"></span></button>
       <button class="secondary-btn" id="v12-backup" type="button">Data &amp; backup</button>
       <a class="secondary-btn" href="./paper-analysis/">Paper analysis &amp; practice</a>
     </div>
   </details>`;
 const recordButton=lead.querySelector('#practice-record');
 function updateRecordAction(){
   if(shareSafeMode)return;
   const draft=window.PowerhouseAttemptDraft?.recoveryStatus?.();
   recordButton.textContent=draft?'Recover attempt':window.PowerhouseCoreStore?.readOnly?'Review saved data':'Record marked work';
 }
 recordButton.onclick=()=>{
   if(shareSafeMode)return;
   if(window.PowerhouseAttemptDraft?.recoveryStatus?.())window.PowerhouseAttemptDraft.openRecovery();
   else if(window.PowerhouseCoreStore?.readOnly)get('data-btn').click();
   else get('quick-log-btn').click();
 };
 lead.querySelector('#practice-next').onclick=()=>{
   if(shareSafeMode)return;
   const heading=get('repair-next-move')?.querySelector('h3');
   if(heading){heading.tabIndex=-1;heading.focus();heading.scrollIntoView({block:'center'});}
 };
 window.addEventListener('powerhouse-attempt-recovery-changed',updateRecordAction);
 const weekday=new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'});
 function dueLabel(count, paused) {
   if (paused) return 'Retests paused';
   return count + ' linked ' + (count === 1 ? 'check' : 'checks') + ' due';
 }
 function showWeek(normalized,home,paused){
   const days=new Map();
   for(let i=0;i<7;i++)days.set(M.shift(home.start,i),0);
   for(const attempt of normalized.attempts)if(days.has(attempt.date))days.set(attempt.date,days.get(attempt.date)+1);
   const list=Array.from(days,([date,count])=>{
     const day=weekday.format(new Date(date+'T00:00:00Z'));
     return '<li data-active="'+(count>0)+'"><time datetime="'+date+'">'+day+'</time><b>'+count+'</b></li>';
   }).join('');
   get('v12-home-state').innerHTML='<p class="practice-total"><b>'+home.count+'</b> marked '+(home.count===1?'attempt':'attempts')+'</p><ol class="practice-week" aria-label="Marked attempts per day, oldest first">'+list+'</ol><button type="button" class="practice-next" id="practice-due">'+dueLabel(home.due,paused)+' · Open repairs</button>';
   get('practice-due').onclick=()=>{if(!shareSafeMode)openRetestDesk('',home.due>0);};
 }
 command.prepend(lead);if(execution)command.append(execution);if(cycle)command.append(cycle);if(sync)command.append(sync);command.append(legacy);
 const syncGenericLogButtons=()=>{const onPracticeDesk=command.classList.contains('active');get('quick-log-btn').hidden=onPracticeDesk;get('mobile-quick-log').hidden=onPracticeDesk;};
 new MutationObserver(syncGenericLogButtons).observe(command,{attributes:true,attributeFilter:['class']});
 syncGenericLogButtons();
 const ledger=get('panel-attempts').querySelector('.panel');ledger.querySelector('.panel-head h3').textContent='Your marked evidence';
 const clear=document.createElement('button');clear.className='secondary-btn';clear.type='button';clear.id='v12-clear-ledger';clear.textContent='Clear evidence filters';document.querySelector('.v6-filters').append(clear);
 clear.onclick=()=>PowerhouseUpgrade.showEvidence({search:'',subject:'all',type:'all',error:'all',range:'all'});
 get('v12-review').onclick=()=>navigate('review');get('command-paper-timer').onclick=()=>get('paper-first-btn').click();get('physics-structured-timer').onclick=()=>startFocus(20,'Physics Paper II · structured question','physics-structured');get('v12-backup').onclick=()=>get('data-btn').click();
 const fmt=n=>Number.isInteger(n)?String(n):n.toFixed(1);let exportSummary=null;
 function render(){
  updateRecordAction();
  if(shareSafeMode){exportSummary=null;get('v12-home-state').textContent='Personal evidence is hidden.';get('v12-review-data').innerHTML='<p>Turn off Share-safe to review your private records.</p>';get('v12-summary-export').disabled=true;return;}
  try{
   const schedule = window.retestSchedule?.() ?? {
     paused: true, rows: [], notice: 'Reconnect and reopen Powerhouse to refresh the retest rules.'
   };
   const reviewState = { ...state, retests: schedule.rows };
   const today = todayISO();
   const normalized = M.normalize(reviewState, today);
   const days = Number(get('v12-review-range').value), subject = get('v12-review-subject').value;
   const s = M.summarize(normalized, today, days, subject), home = M.summarize(normalized, today, 7);
   if(window.PowerhouseCoreStore?.readOnly){
     get('v12-home-state').textContent='Weekly counts are unavailable while your saved data needs review.';
     get('v12-review-data').textContent='Open Data & backup to review the stored copies.';
     get('v12-summary-export').disabled=true;exportSummary=null;return;
   }
   showWeek(normalized, home, schedule.paused);
   const rows=M.subjects.filter(x=>subject==='all'||x===subject).map(sub=>{const r=s.bySubject[sub];return '<article class="v12-subject"><div><b>'+titleCase(sub)+'</b><span>'+r.count+' attempts</span></div><strong>'+fmt(r.earned)+' / '+fmt(r.total)+'</strong><p>'+(!r.count?'No marked evidence in this window.':r.audited?fmt(r.trusted)+' / '+fmt(r.auditedTotal)+' audited marks · '+r.audited+' audited attempts':'Audited marks not recorded.')+'</p><button type="button" class="secondary-btn" data-v12-subject="'+sub+'">Inspect '+titleCase(sub)+' evidence</button></article>';}).join('');
   const top=s.errors[0];get('v12-review-data').innerHTML='<div class="v12-review-caption">'+s.start+' → '+s.end+' · Asia/Colombo · '+s.daysWithEvidence+' dates with marked evidence</div><div class="v12-review-cards">'+rows+'</div><div class="v12-review-conclusion"><div><b>Largest recorded mark loss</b><p>'+(top?esc(ERROR_NAMES[top[0]]||top[0])+' · '+fmt(top[1])+' lost marks. Review the exact questions before choosing a repair.':'No lost-mark family recorded in this window. Absence of an error record is not proof of mastery.')+'</p></div><div><b>'+dueLabel(s.due,schedule.paused)+'</b><p>'+(schedule.notice || 'Open the repair queue, then inspect the actual source and linked check.')+'</p><button class="secondary-btn" type="button" id="v12-open-repairs">Open repair & verification desk</button></div></div>';
   get('v12-open-repairs').onclick=()=>openRetestDesk(subject,s.due>0);get('v12-review-data').querySelectorAll('[data-v12-subject]').forEach(b=>b.onclick=()=>PowerhouseUpgrade.showEvidence({subject:b.dataset.v12Subject,range:String(days),search:'',type:'all',error:'all'}));
   // The portable format requires a number. Never publish an unknown due count as zero.
   exportSummary = schedule.paused ? null : M.compact({...reviewState, lastExportedAt:new Date().toISOString()}, today);
   get('v12-summary-export').disabled = !exportSummary;
  }catch(error){get('v12-home-state').textContent='Core evidence needs review.';get('v12-review-data').textContent=error.message+' Use Data & backup to preserve the original records.';get('v12-summary-export').disabled=true;exportSummary=null;}
 }
 for(const id of ['v12-review-range','v12-review-subject'])get(id).onchange=render;
 get('v12-summary-export').onclick=()=>{if(!exportSummary||shareSafeMode||!backupImportPrivate()||window.retestSchedule?.()?.paused!==false)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(exportSummary,null,2)],{type:'application/json'}));a.href=url;a.download='powerhouse-command-summary-'+todayISO()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 for(const hook of ['onRender','onSave']){const earlier=PowerhouseUpgrade[hook];PowerhouseUpgrade[hook]=function(){earlier?.apply(this,arguments);render();};}
 window.addEventListener('powerhouse-verification-changed', () => {
   if (!shareSafeMode && lead.isConnected) render();
 });
 document.addEventListener('powerhouse-share-state',render);
 document.querySelectorAll('#app-tabs [data-panel]').forEach(button=>{button.setAttribute('aria-controls','panel-'+button.dataset.panel);if(button.dataset.panel===activePanel)button.setAttribute('aria-current','page');});
 document.addEventListener('keydown',event=>{const typing=event.target.matches('input,textarea,select')||event.target.isContentEditable;if(!typing&&event.key==='/'&&!document.querySelector('dialog[open]')){event.preventDefault();navigate('attempts');get('v6-ledger-search').focus();}});
 window.addEventListener('hashchange',()=>{const panel=location.hash.slice(1);if(get('panel-'+panel))navigate(panel);});
 render();if(location.hash==='#review')navigate('review');
});
