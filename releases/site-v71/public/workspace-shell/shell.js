/* Public navigation only. No study data is read by this shared shell. */
(function initializeWorkspace() {
 if (globalThis.__POWERHOUSE_SHARE_SAFE__ && globalThis.powerhouseMountPrivate) {
   globalThis.powerhouseMountPrivate(initializeWorkspace);
   return;
 }
 const groups=[['Practice',[['Study Execution Studio','/workflow-studio/','Ten guided workflows with checks and repair paths'],['Workbench','/#command','Your next question and correction'],['Paper evidence','/#attempts','Log and review marked work'],['Repairs & retests','/#repairs','Prove improvement on a chosen weakness'],['Private practice desk','/study-library/?view=practice','Questions from your private source library'],['Practical Lab','/practical-lab/','126 activities · theory, supplied data, supervised performance'],['Practical Mastery V5','/practical-lab/clinic/','126 new cases · full activity coverage · private marked practice']]],['Subjects',[['Biology Academy','/biology-academy/','Ten practice tracks, with separate printable questions and answers'],['Biology Intelligence','/biology-intelligence/','Biology diagnostic questions'],['Chemistry Intelligence','/chemistry-intelligence/','Chemistry diagnostic questions'],['Physics Intelligence','/physics-intelligence/','Physics reasoning, errors and retests'],['Science workspace','/science-intelligence/','Source-grounded private diagnostic sessions']]],['Review & plan',[['Study Tracker','/study-tracker/','Record actual study activity'],['Daily Output','/#daily','Review completed work'],['Execution Guard','/#course','Return to a bounded task'],['Syllabus Map','/#planner','Plan against syllabus topics'],['Study guide','/#guide','Understand the evidence cycle']]],['Sources & tools',[['Resource Desk','/resource-desk/','Find sources and review status'],['Private Study Library','/study-library/','Local source and practice workspace'],['Subscription Lab','/subscription-lab/','Optional AI workflow comparisons'],['Subscription Playbook','/subscription-playbook/','Optional tool guidance'],['Community sharing','/community-share.html','Use share-safe summaries']]]];
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const core=typeof navigate==='function',current=location.pathname;
 document.documentElement.classList.add('flagship');
 const bar=document.createElement('nav');bar.className='fs-bar';bar.setAttribute('aria-label','Powerhouse workspace');bar.innerHTML='<a class="fs-wordmark" href="/">P<span>PERFORMANCE<br><b>POWERHOUSE</b></span></a><div class="fs-quick"><a href="/#command">Workbench</a><a href="/practical-lab/">Practical Lab</a><a href="/#repairs">Repairs</a></div><button type="button" class="fs-open">Explore tools <kbd>⌘ / Ctrl K</kbd></button>';
 const skipLink = document.querySelector('body > .skip-link');
 if (skipLink) skipLink.after(bar);
 else document.body.prepend(bar);
 const d=document.createElement('dialog');d.className='fs-directory';d.setAttribute('aria-labelledby','fs-title');d.innerHTML='<div class="fs-directory-head"><div><p class="fs-eyebrow">YOUR STUDY WORKSPACE</p><h2 id="fs-title">Where do you want to work?</h2></div><button type="button" class="fs-close" aria-label="Close tool directory">Close ×</button></div><label class="fs-search-label">Find a tool or subject<input type="search" class="fs-search" placeholder="Try practical, physics, repair or backup…" autocomplete="off"></label><div class="fs-results"></div><p class="fs-caption">Practice → mark → diagnose → repair → closed-book reattempt → fresh transfer → delayed retest</p>';document.body.append(d);
 function render(q=''){d.querySelector('.fs-results').innerHTML=groups.map(([title,rows])=>{const hits=rows.filter(r=>(title+' '+r.join(' ')).toLowerCase().includes(q.toLowerCase()));return hits.length?'<section><h3>'+esc(title)+'</h3>'+hits.map(([n,u,desc])=>'<a href="'+u+'"'+(u===current?' aria-current="page"':'')+'><strong>'+esc(n)+'</strong><span>'+esc(desc)+'</span></a>').join('')+'</section>':'';}).join('')||'<p role="status">No matching tool. Try a subject or “repair”.</p>';}
 render();bar.querySelector('button').onclick=()=>{d.showModal();d.querySelector('input').focus();};d.querySelector('.fs-close').onclick=()=>d.close();d.querySelector('input').oninput=e=>render(e.target.value);
 document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||a.getAttribute('href')?.startsWith('#')||!document.body.classList.contains('share-safe'))return;const u=new URL(a.href);if(u.origin===location.origin&&!u.pathname.startsWith('/api/')&&!u.pathname.includes('signin')){u.searchParams.set('share','1');a.href=u.href;}},true);
 document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(d.open)d.close();else bar.querySelector('button').click();}});
 function route(e){const a=e.target.closest('a');if(!core||!a)return;const u=new URL(a.href);if(u.origin===location.origin&&u.pathname==='/'&&u.hash){e.preventDefault();d.close();navigate(u.hash.slice(1));}}
 bar.addEventListener('click',route);d.addEventListener('click',route);
 if(core){
 document.body.classList.add('fs-core');document.querySelector('.v6-tools-menu')?.remove();
 const cmd=document.getElementById('panel-command'),hero=document.createElement('section');hero.className='fs-hero';hero.innerHTML='<div><p class="fs-eyebrow">V71 · PRACTICE & REVIEW EDITION</p><h2>One question.<br><em>One useful correction.</em></h2><p>Build understanding in Biology, Chemistry and Physics. Let marked work guide the next step.</p><div class="fs-hero-actions"><button class="primary-btn" id="fs-attempt">Log a marked attempt →</button><a class="secondary-btn" href="/workflow-studio/">Choose a guided study workflow →</a></div></div><aside><span>THE STANDARD</span><b>Evidence over guesswork.</b><p>Honest marks. Exact error links. Fresh questions after a delay.</p><small>Viewing a resource earns no marks and proves no practical performance.</small></aside>';cmd.prepend(hero);document.getElementById('fs-attempt').onclick=()=>{if(!shareSafeMode)openAttemptDialog();};
 const fold=(name,selectors)=>{const nodes=selectors.map(s=>cmd.querySelector(s)).filter(Boolean);if(!nodes.length)return;const details=document.createElement('details');details.className='fs-fold';details.innerHTML='<summary>'+name+'</summary>';nodes[0].before(details);nodes.forEach(n=>details.append(n));};
 fold('Focus timer & the seven-step learning loop',['.hero-grid','.cycle-panel']);fold('Evidence detail & weekly review',['.kpi-grid','#subject-pulse','.v6-review','.dashboard-grid']);fold('Capacity planning & recovery',['#v8-planning','.exam-panel']);
 // Keep an explicit source link visible when manually recording a repair check.
 const form=document.getElementById('attempt-form'),field=document.createElement('label');field.className='field full';field.innerHTML='Original error being checked<select id="fs-source"><option value="">No error linked — this will not close a retest</option></select><small>Required to close the exact scheduled transfer or delayed retest. Choose the original attempt.</small>';form.querySelector('.form-grid')?.append(field);
 const select = field.querySelector('select');
 const sourceId = document.getElementById('v6-source-id');
 function sync() {
   if (shareSafeMode || !form.isConnected) return;
   const topic = document.getElementById('attempt-topic').value;
   const type = document.getElementById('attempt-type').value;
   const subject = document.getElementById('attempt-subject').value;
   const sources = PowerhouseEvidence.originalAttemptsForTopic(state.attempts, topic)
     .filter(source => source.subject === subject);
   select.replaceChildren(new Option('No error linked — this will not close a retest', ''));
   for (const source of sources) {
     select.add(new Option(source.date + ' · ' + source.question + ' · ' + source.id, source.id));
   }
   field.hidden = !['reattempt', 'fresh-transfer', 'delayed-retest'].includes(type);
   select.value = field.hidden ? '' : sourceId.value;
   if (select.selectedIndex < 0) select.selectedIndex = 0;
   sourceId.value = select.value;
 }
 // A select fires input before change. Capture the ID before the form takes its draft snapshot.
 function useSelection() {
   if (!shareSafeMode && form.isConnected) sourceId.value = select.value;
 }
 select.addEventListener('input', useSelection);
 select.addEventListener('change', useSelection);
 form.addEventListener('change', event => {
   if (['attempt-topic', 'attempt-type', 'attempt-subject'].includes(event.target.id)) sync();
 });
 form.addEventListener('powerhouse-draft-restored', sync);
 const attemptDialog = document.getElementById('attempt-dialog');
 // Explain the scheduled check independently of the manual verification desk.
 // No field is filled or saved here. Existing edits are replayed only on save.
 const feedback = document.getElementById('rt-feedback');
 function showFeedback() {
   if (!feedback) return;
   const input = id => document.getElementById(id);
   const number = id => input(id).value.trim() === '' ? null : Number(input(id).value);
   const type = input('attempt-type')?.value;
   const active = attemptDialog.open && typeof privateRetests === 'function' && privateRetests()
     && (type === 'fresh-transfer' || type === 'delayed-retest');
   feedback.hidden = !active;
   if (!active) { feedback.textContent = ''; return; }
   let text;
   const hold = typeof retestHoldNotice === 'function' && retestHoldNotice(sourceId.value);
   if (window.PowerhouseCoreStore?.readOnly) {
     text = 'Saving is paused. Keep this draft and review Data & backup.';
   } else if (input('attempt-date').value > todayISO()) {
     text = 'Use the actual date of completed work. Future checks cannot be credited.';
   } else if (number('attempt-guesses') == null) {
     text = 'Enter the guessed or unsupported item count. Use 0 only if there were none.';
   } else if (number('attempt-items') == null) {
     text = 'Enter the number of completed items.';
   } else if (hold) {
     text = hold + ' To record practice without credit, choose “No error linked”.';
   } else if (input('v6-edit-id')?.value) {
     text = 'Editing saved evidence will recheck the linked schedule. Keep the true date, marks and conditions.';
   } else {
     const result = PowerhouseEvidence.retestDecision({
       type, sourceAttemptId: sourceId.value, date: input('attempt-date').value,
       topicKey: input('attempt-topic').value, question: input('attempt-question').value,
       earned: number('marks-earned'), total: number('marks-total'), trustedEarned: number('trusted-earned'),
       guesses: number('attempt-guesses'), error: input('attempt-error').value,
       unaided: input('attempt-unaided').checked, novelQuestion: input('attempt-novel').checked
     }, scheduledEvidence().schedule, state.attempts, true);
     text = result.message;
   }
   if (feedback.textContent !== text) feedback.textContent = text;
 }
 if (feedback) {
   field.after(feedback);
   form.addEventListener('input', showFeedback);
   form.addEventListener('change', showFeedback);
   form.addEventListener('powerhouse-draft-restored', showFeedback);
   attemptDialog.addEventListener('close', showFeedback);
   document.addEventListener('powerhouse-share-state', showFeedback);
   window.addEventListener('pageshow', showFeedback);
   window.addEventListener('powerhouse-verification-changed', showFeedback);
 }

 new MutationObserver(() => {
   if (attemptDialog.isConnected && attemptDialog.open) sync();
   showFeedback();
 }).observe(attemptDialog, { attributes: true, attributeFilter: ['open'] });
 }
})();
