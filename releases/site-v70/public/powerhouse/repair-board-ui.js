/* Read-only review, opening the existing verification editor by exact source ID. */
(globalThis.powerhouseMountPrivate || (mount => mount()))(() => {
  'use strict';
  const reviewLinks=()=>globalThis.PowerhouseEvidence?.completedLinks?.(state.retests||[]);
  const M=PowerhouseRepairBoard,esc=escapeHTML,host=document.createElement('section');
  host.id='repair-command';host.className='panel repair-command';host.setAttribute('aria-labelledby','repair-command-title');
  document.getElementById('v12-review-summary').after(host);
  const nextMove=document.createElement('section');nextMove.className='panel rc-next-move';nextMove.id='repair-next-move';nextMove.setAttribute('aria-label','Next useful evidence action');document.querySelector('.v12-home').after(nextMove);
  let query='',subject='all',group='active',visible=12,rows=[],failure='',pageActive=true,briefRevision=0,workRevision=0,inspectorRevision=0;
  const sharedView=()=>{try{return Boolean(shareSafeMode)||document.body.classList.contains('share-safe')||new URLSearchParams(location.search).getAll('share').includes('1');}catch{return true;}};
  const privateActive=()=>pageActive&&!sharedView()&&host.isConnected&&nextMove.isConnected;
  const activeControl=(element,owner)=>privateActive()&&element.isConnected&&owner.contains(element);
  const activeDialog=(element,revision,current)=>privateActive()&&element.isConnected&&element.hasAttribute('open')&&revision===current;
  const dialog=document.createElement('dialog');dialog.className='rc-brief-dialog';dialog.setAttribute('aria-labelledby','rc-brief-title');
  dialog.innerHTML='<div class="rc-brief-heading"><div><p class="eyebrow">PRIVATE REVIEW / INSPECT BEFORE EXPORT</p><h2 id="rc-brief-title">Your next repair actions.</h2></div><button class="secondary-btn" type="button" id="rc-brief-close" aria-label="Close repair brief">×</button></div><p>This contains your filtered core review records, including question references and personal diagnoses. Keep it private.</p><label>Complete repair brief<textarea id="rc-brief-text" readonly rows="12"></textarea></label><div class="rc-brief-actions"><a class="primary-btn" id="rc-brief-download">Download Markdown file</a><button class="secondary-btn" type="button" id="rc-brief-copy">Copy complete brief</button><button class="secondary-btn" type="button" id="rc-brief-back">Back to review</button></div><p id="rc-brief-status" role="status">If downloading is unavailable, copy the complete text above.</p>';
  document.body.append(dialog);let briefUrl=null;
  const inspector=document.createElement('dialog');inspector.className='rc-inspector';inspector.setAttribute('aria-labelledby','rc-inspector-title');document.body.append(inspector);
  inspector.addEventListener('close',()=>{if(inspector.hasAttribute('open'))return;inspectorRevision++;inspector.replaceChildren();});
  const work=document.createElement('dialog');work.className='rc-inspector rc-work-dialog';work.setAttribute('aria-labelledby','rc-work-title');document.body.append(work);let workUrl=null;
  function clearWork(){workRevision++;if(workUrl)URL.revokeObjectURL(workUrl);workUrl=null;work.replaceChildren();}
  work.addEventListener('close',()=>{if(!work.hasAttribute('open'))clearWork();});
  function prepare(id){
    if(!privateActive())return;
    try{
      const snapshot=window.PowerhouseVerificationDesk.snapshot();if(!snapshot.readable)throw Error('Preserve and recover the verification ledger before preparing a work brief.');
      const plan=PowerhouseRepairSession.plan(id,state.attempts,snapshot.records,todayISO(),reviewLinks()),text=PowerhouseRepairSession.brief(plan,todayISO());
      clearWork();work.innerHTML='<div class="rc-brief-heading"><div><p class="eyebrow">ONE CHOSEN WEAKNESS / PRIVATE WORK BRIEF</p><h2 id="rc-work-title">'+esc(plan.title)+'</h2></div><button type="button" class="secondary-btn" id="rc-work-close" aria-label="Close work brief">×</button></div><p class="rc-work-source"><strong>'+esc(plan.skill)+'</strong><br>'+esc(titleCase(plan.subject))+' · '+esc(plan.reference)+' · '+esc(plan.sourceDate)+' · '+esc(plan.score)+'</p><p><strong>'+esc(plan.label)+'</strong>'+(plan.due?' · earliest delayed check <time>'+esc(plan.due)+'</time>':'')+'</p><ol class="rc-work-steps">'+plan.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol><p>This brief records no work or credit. Keep repair notes and model answers closed during independent checks. Log the actual marked outcome even when the check fails.</p><div class="rc-brief-actions">'+(plan.type?'<button type="button" class="primary-btn" id="rc-work-log">Log this check after completing it →</button>':'')+'<button type="button" class="secondary-btn" id="rc-work-stage">'+(plan.stage==='missing-source'?'Open Data & backup':'Open exact stage in verification desk')+'</button><button type="button" class="secondary-btn" id="rc-work-evidence">Inspect original marked record</button>'+(['repair','reattempt','retained'].includes(plan.stage)?'<button type="button" class="secondary-btn" id="rc-work-recall">Write a recall card</button>':'')+'</div><details class="rc-work-export"><summary>Private brief / copy or download</summary><label>Complete work brief<textarea id="rc-work-text" readonly rows="8"></textarea></label><div class="rc-brief-actions"><button type="button" class="secondary-btn" id="rc-work-copy">Copy work brief</button><a class="secondary-btn" id="rc-work-download">Download Markdown</a></div><p>No repair answers are included. Question references and linked marks remain private.</p></details><p id="rc-work-status" role="status"></p>';
      work.querySelector('#rc-work-text').value=text;workUrl=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const link=work.querySelector('#rc-work-download');link.href=workUrl;link.download='powerhouse-private-work-brief-'+todayISO()+'.md';
      const revision=workRevision,current=()=>activeDialog(work,revision,workRevision);
      link.onclick=event=>{if(!current())event.preventDefault();};
      work.querySelector('#rc-work-close').onclick=()=>{if(current())work.close();};
      work.querySelector('#rc-work-stage').onclick=()=>{if(!current())return;work.close();if(!privateActive())return;if(plan.stage==='missing-source')document.getElementById('data-btn').click();else window.PowerhouseVerificationDesk.open(id,plan.field);};
      work.querySelector('#rc-work-evidence').onclick=()=>{if(!current())return;work.close();if(privateActive())PowerhouseUpgrade.showEvidence?.({record:id,search:'',subject:'all',range:'all',type:'all',error:'all'});};
      work.querySelector('#rc-work-recall')?.addEventListener('click',()=>{
        if(!current())return;
        work.close();
        if(privateActive())document.dispatchEvent(new CustomEvent('powerhouse-recall-from-repair',{detail:plan}));
      });
      work.querySelector('#rc-work-log')?.addEventListener('click',()=>{
        if(!current())return;
        const ledger=window.PowerhouseVerificationDesk.snapshot();if(!ledger.readable){work.querySelector('#rc-work-status').textContent='The saved ledger changed or needs recovery. Close this brief and refresh before logging a check.';return;}
        const latest=PowerhouseRepairSession.plan(id,state.attempts,ledger.records,todayISO(),reviewLinks());if(latest.type!==plan.type||latest.waiting){work.querySelector('#rc-work-status').textContent='The required stage changed. Close this brief and prepare the current next step.';return;}
        if(!window.PowerhouseAttemptDraft){work.querySelector('#rc-work-status').textContent='Attempt recovery is unavailable. Open the existing attempt desk and preserve any fields before logging work.';return;}
        work.close();const result=window.PowerhouseAttemptDraft.openLinked(id,plan.type);toast(result.message);
      });
      work.querySelector('#rc-work-copy').onclick=async()=>{if(!current())return;const field=work.querySelector('#rc-work-text');try{await navigator.clipboard.writeText(field.value);if(current())work.querySelector('#rc-work-status').textContent='Work brief copied. Keep it private.';}catch{if(!current())return;field.focus();field.select();work.querySelector('#rc-work-status').textContent='Copy the selected work brief manually.';}};
      work.showModal();
    }catch(error){toast(error.message);}
  }
  function inspect(id){
    if(!privateActive())return;
    try{
      const snapshot=window.PowerhouseVerificationDesk.snapshot();if(!snapshot.readable)throw Error('Restore the original verification ledger before inspecting its evidence.');
      const trail=PowerhouseRepairInspector.inspect(snapshot.records[id]||{originalId:id},state.attempts,todayISO(),reviewLinks());
      inspector.innerHTML='<div class="rc-brief-heading"><div><p class="eyebrow">V70 / EVIDENCE TRAIL</p><h2 id="rc-inspector-title">'+esc(trail.skill)+'</h2></div><button type="button" class="secondary-btn" id="rc-inspector-close" aria-label="Close evidence trail">×</button></div><p class="rc-inspector-verdict"><strong>'+esc(trail.assessment.label)+'</strong><br>'+esc(trail.assessment.next)+'</p><p>Read-only inspection of your linked records. The existing verifier owns the overall stage. Matching references alone do not prove that a question is materially new.</p><ol class="rc-trail">'+trail.steps.map(step=>'<li data-passed="'+step.passed+'"><div class="rc-trail-heading"><h3>'+esc(step.title)+'</h3><span>'+(step.passed?'Recorded checks met':'Needs inspection')+'</span></div>'+(step.record?'<p class="rc-trail-reference">'+esc(step.record.question)+' · '+esc(step.record.subject)+' · '+esc(step.record.date)+' · '+esc(step.record.earned)+' / '+esc(step.record.total)+'</p>':'')+(step.detail?'<p>'+esc(step.detail)+'</p>':'')+(step.problems.length?'<ul>'+step.problems.map(reason=>'<li>'+esc(reason)+'</li>').join('')+'</ul>':'<p class="rc-trail-pass">This row meets its recorded checks. Overall retention still requires the complete chain.</p>')+'</li>').join('')+'</ol><div class="rc-brief-actions"><button type="button" class="primary-btn" id="rc-inspector-open">Open existing verification desk →</button><button type="button" class="secondary-btn" id="rc-inspector-back">Back to review</button></div>';
      const revision=++inspectorRevision,current=()=>activeDialog(inspector,revision,inspectorRevision);
      inspector.querySelector('#rc-inspector-close').onclick=inspector.querySelector('#rc-inspector-back').onclick=()=>{if(current())inspector.close();};
      inspector.querySelector('#rc-inspector-open').onclick=()=>{if(!current())return;inspector.close();if(privateActive()&&!window.PowerhouseVerificationDesk.open(id))document.getElementById('data-btn').click();};
      inspector.showModal();
    }catch(error){toast(error.message);}
  }
  const dget=id=>dialog.querySelector('#'+id);
  function clearBrief(){briefRevision++;dget('rc-brief-text').value='';dget('rc-brief-download').removeAttribute('href');if(briefUrl)URL.revokeObjectURL(briefUrl);briefUrl=null;}
  dialog.addEventListener('close',()=>{if(!dialog.hasAttribute('open'))clearBrief();});dget('rc-brief-close').onclick=dget('rc-brief-back').onclick=()=>dialog.close();
  function bindBriefActions(revision){
    const current=()=>activeDialog(dialog,revision,briefRevision);
    dget('rc-brief-copy').onclick=async()=>{if(!current())return;try{await navigator.clipboard.writeText(dget('rc-brief-text').value);if(current())dget('rc-brief-status').textContent='Repair brief copied. Keep this private.';}catch{if(!current())return;dget('rc-brief-text').focus();dget('rc-brief-text').select();dget('rc-brief-status').textContent='Clipboard access is unavailable. The complete brief is selected; copy it manually.';}};
    dget('rc-brief-download').onclick=event=>{if(!current())event.preventDefault();};
  }
  function retireViews(){dialog.close();clearBrief();inspector.close();inspectorRevision++;inspector.replaceChildren();work.close();clearWork();}
  let boardDate='';
  function refresh(){
    rows=[];failure='';boardDate='';
    if(!privateActive()){retireViews();query='';}
    if(privateActive())try{
      boardDate=todayISO();
      PowerhouseReview.normalize(state,boardDate);
      const snapshot=window.PowerhouseVerificationDesk?.snapshot();
      if(snapshot?.incompleteUpdate)throw Error('The verification update loaded only partly. Keep any unfinished work safe, then reconnect and reload this page.');
      if(!snapshot?.readable)throw Error('The verification ledger could not be read safely. Open Repairs to export its original bytes and use the existing recovery controls.');
      rows=M.build(state.attempts,snapshot.records,boardDate,PowerhouseVerification.assess,reviewLinks());
    }catch(error){failure=error.message;}
    render();renderNextMove();
  }
  function openBoard(filter='active'){
    if(!privateActive())return;
    query='';group=filter;visible=12;render();navigate('review');
    const title=host.querySelector('#repair-command-title');
    title.setAttribute('tabindex','-1');title.focus({preventScroll:true});
    host.scrollIntoView({block:'start'});
  }
  // The V69 board supplied exact dates without a relative-day formatter.
  const dayLabel=due=>M.readiness?.(due,boardDate)||(due>boardDate?'Scheduled':'Ready');
  function runwayLane(title, entries, group) {
    const limit = 3;
    const dueNow = group === 'due';
    const list = entries.slice(0, limit).map(row =>
      '<li><div><strong>' + esc(row.title) + '</strong><span>' + esc(titleCase(row.subject)) +
      ' · ' + esc(dayLabel(row.due)) + '</span><span>Earliest <time datetime="' +
      esc(row.due) + '">' + esc(row.due) + '</time></span></div>' +
      '<button type="button" class="secondary-btn" data-runway-id="' + esc(row.id) + '" aria-label="' +
      esc((dueNow ? 'Prepare retest for ' : 'View schedule for ') + row.title + ' · ' +
       titleCase(row.subject) + ' · ' + dayLabel(row.due) + ' · ' + row.due) + '">' +
      (dueNow ? 'Prepare retest' : 'View schedule') + '</button></li>'
    ).join('');
    return '<section class="rc-runway-lane"><h5>' + title + '</h5>' +
      (entries.length ? '<ol>' + list + '</ol>' : '<p>' + (dueNow ? 'Nothing due in this focus.' : 'No upcoming checks in this focus.') + '</p>') +
      (entries.length > limit ? '<button type="button" class="secondary-btn" data-runway-group="' + group + '">View all ' + entries.length + ' ' + (dueNow ? 'due' : 'scheduled') + ' checks</button>' : '') +
      '</section>';
  }
  function renderNextMove(){
    if(!privateActive()){nextMove.innerHTML='<h3>Next Action Desk</h3><p>Private next actions are hidden in Share-safe mode.</p>';return;}
    const draft=window.PowerhouseAttemptDraft?.recoveryStatus?.();
    const corePaused=Boolean(window.PowerhouseCoreStore?.readOnly);
    const {next,waiting,elsewhere,rows:scoped}=PowerhouseRepairSession.focus(rows,subject);
    const controls='<label class="rc-focus-label">Focus this subject<select id="rc-focus"><option value="all">All subjects</option>'+M.subjects.map(s=>'<option value="'+s+'">'+titleCase(s)+'</option>').join('')+'</select></label>';
    const groups=[['due','Due now'],['hold','Source holds'],['repair','Repair in progress'],['unlinked','Unlinked attempts'],['waiting','Waiting']];
    const counts=new Map();
    for(const row of scoped)counts.set(row.group,(counts.get(row.group)||0)+1);
    const groupLinks=groups.filter(([key])=>counts.has(key)).map(([key,label])=>'<button type="button" class="secondary-btn" data-next-group="'+key+'"><strong>'+counts.get(key)+'</strong> '+label+'</button>').join('');
    let heading,description,context='',actions;
    if(draft){
      heading=draft==='restore'?'Pick up your unsubmitted attempt':'Review the attempt recovery copies';
      description=draft==='restore'?'Restore your saved fields, then check the date, question and marks before submitting.':'Saving the draft is paused. Inspect the recovery controls before starting another entry.';
      actions='<button type="button" class="primary-btn" id="rc-next-recover">Open attempt recovery →</button>';
    }else if(corePaused||failure){
      heading='Check your saved evidence';
      description=corePaused?'The core ledger has paused saving. Review and export recoverable copies before logging more work.':failure;
      actions='<button type="button" class="primary-btn" id="rc-next-backup">Open Data &amp; backup →</button>'+(corePaused?'':'<button type="button" class="secondary-btn" id="rc-next-verification">Open Verification Desk</button>');
    }else if(next){
      heading=next.title;
      description=next.next;
      context=titleCase(next.subject)+' · '+next.label+(next.date?' · '+next.date:'')+' · '+next.score;
      actions='<button type="button" class="primary-btn" id="rc-next-prepare">Prepare this exact next step →</button><button type="button" class="secondary-btn" id="rc-next-inspect">Inspect this evidence trail</button>';
    }else{
      heading=waiting.length?'Keep the delayed check scheduled':'Make one marked attempt';
      description=waiting.length?'Earliest check in this focus is '+waiting[0].due+'. Keep the delay and choose a separate question in the meantime.':'Take one closed-book question or a short set. Use the 20-minute study gate, then record the actual marks and one error or guess.';
      if(elsewhere)description+=' Other subjects have actions ready under All subjects.';
      actions=subject==='all' && document.getElementById('practice-record') ? '' :
        '<button type="button" class="primary-btn" id="rc-next-log">Record '+esc(titleCase(subject==='all'?'marked work':subject))+'</button>';
    }
    const due = scoped.filter(row => row.group === 'due');
    const showRunway = !draft && !corePaused && !failure;
    const runway = showRunway ? '<div class="rc-runway" aria-labelledby="rc-runway-title"><div class="rc-runway-heading"><h4 id="rc-runway-title">Retest runway</h4><span>' + due.length + ' due · ' + waiting.length + ' scheduled</span></div>' +
      (due.length || waiting.length ? '<div class="rc-runway-lanes">' +
        runwayLane('Due now', due, 'due') +
        runwayLane('Scheduled', waiting, 'waiting') + '</div>' :
        '<p>No delayed checks in this focus. A qualifying fresh transfer gives its chain an earliest retest date.</p>') + '</div>' : '';
    nextMove.innerHTML='<div><p class="eyebrow">NEXT ACTION DESK</p><h3>'+esc(heading)+'</h3>'+(context?'<p class="rc-next-context">'+esc(context)+'</p>':'')+'<p>'+esc(description)+'</p>'+controls+'</div><div class="rc-next-actions">'+actions+'<button type="button" class="secondary-btn" id="rc-next-all">Open repair board</button></div>'+(!failure&&!corePaused&&groupLinks?'<div class="rc-next-groups" aria-label="Filter the repair board">'+groupLinks+'</div>':'')+runway;
    const get=id=>nextMove.querySelector('#'+id);
    const focus=get('rc-focus');
    const owned=control=>activeControl(focus,nextMove)&&activeControl(control,nextMove);
    const bind=(control,action)=>{
      control?.addEventListener('click',()=>{if(owned(control))action();});
    };
    focus.value=subject;
    focus.onchange=()=>{
      if(!owned(focus))return;
      subject=focus.value;visible=12;render();renderNextMove();get('rc-focus')?.focus();
    };
    nextMove.querySelectorAll('[data-runway-id]').forEach(button=>bind(button,()=>prepare(button.dataset.runwayId)));
    nextMove.querySelectorAll('[data-runway-group]').forEach(button=>bind(button,()=>openBoard(button.dataset.runwayGroup)));
    nextMove.querySelectorAll('[data-next-group]').forEach(button=>bind(button,()=>openBoard(button.dataset.nextGroup)));
    bind(get('rc-next-prepare'),()=>prepare(next.id));
    bind(get('rc-next-inspect'),()=>inspect(next.id));
    bind(get('rc-next-all'),()=>openBoard());
    bind(get('rc-next-recover'),()=>window.PowerhouseAttemptDraft.openRecovery());
    bind(get('rc-next-backup'),()=>document.getElementById('data-btn').click());
    bind(get('rc-next-verification'),()=>navigate('repairs'));
    bind(get('rc-next-log'),()=>{
      if(window.PowerhouseAttemptDraft?.recoveryStatus?.()){window.PowerhouseAttemptDraft.openRecovery();return;}
      if(window.PowerhouseCoreStore?.readOnly){document.getElementById('data-btn').click();return;}
      openAttemptDialog();
      if(subject!=='all'){
        document.getElementById('attempt-subject').value=subject;
        fillTopicSelect(subject);
        refreshDiagnosisHint();
      }
    });
  }
  function render(){
    if(!privateActive()){host.innerHTML='<h2 id="repair-command-title">Repair Command</h2><p>Private repair details and exports are hidden in Share-safe mode.</p>';return;}
    host.innerHTML='<div class="repair-command-heading"><div><p class="eyebrow">V70 / REPAIR COMMAND</p><h2 id="repair-command-title">Close the loop on a lost mark.</h2><p>Every core verification chain, plus marked attempts without a linked chain. Open the original evidence before choosing the next check.</p></div><button class="secondary-btn" id="rc-export" type="button">Export private review brief</button></div><div class="rc-summary" id="rc-summary"></div><div class="rc-filters"><label>Find a repair<input type="search" id="rc-query" placeholder="Question reference, weakness or next step"></label><label>Subject<select id="rc-subject"><option value="all">All subjects</option>'+M.subjects.map(s=>'<option value="'+s+'">'+titleCase(s)+'</option>').join('')+'</select></label><label>Evidence stage<select id="rc-group"><option value="active">Needs action or inspection</option><option value="due">Delayed checks due</option><option value="hold">Marking key on hold</option><option value="repair">Repair / transfer needed</option><option value="unlinked">No linked chain</option><option value="waiting">Waiting for delayed check</option><option value="retained">Retained chosen weakness</option><option value="all">All records</option></select></label></div><p id="rc-count" role="status" aria-live="polite"></p><div id="rc-results" class="rc-results"></div><button class="secondary-btn" type="button" id="rc-more" hidden>Show next 12 records</button><p class="v6-note">Core ledger only: separate subject, practical and workflow logs keep their own records. Scheduled checks do not become due early. “Retained” applies to the linked chosen weakness, not a whole topic or predicted grade.</p>';
    const get=id=>host.querySelector('#'+id);
    const queryField=get('rc-query'),subjectField=get('rc-subject'),groupField=get('rc-group'),more=get('rc-more'),exportButton=get('rc-export');
    const current=()=>activeControl(queryField,host),owned=element=>current()&&activeControl(element,host);
    get('rc-query').value=query;get('rc-subject').value=subject;get('rc-group').value=group;
    get('rc-summary').innerHTML=[['due','Delayed checks due'],['repair','Repair / transfer'],['waiting','Waiting'],['unlinked','Unlinked attempts']].map(([key,label])=>'<button type="button" data-rc-group="'+key+'" aria-pressed="'+(group===key)+'"><strong>'+rows.filter(r=>r.group===key&&(subject==='all'||r.subject===subject)).length+'</strong><span>'+label+'</span><span class="rc-summary-hint">Inspect this group →</span></button>').join('');
    get('rc-summary').querySelectorAll('[data-rc-group]').forEach(button=>button.onclick=()=>{if(!owned(button))return;group=button.dataset.rcGroup;visible=12;render();get('rc-count').focus();});
    get('rc-count').setAttribute('tabindex','-1');
    if(failure)get('rc-summary').replaceChildren();
    const update=()=>{
      if(!current())return;
      const selected=M.filter(rows,{query,subject,group}),shown=selected.slice(0,visible);
      get('rc-count').textContent=failure||`${selected.length} of ${rows.length} core review records match · showing ${shown.length}.`;
      get('rc-results').innerHTML=failure?'':shown.length?shown.map(r=>'<article><div class="rc-row-top"><span class="rc-stage" data-group="'+r.group+'">'+esc(r.label)+'</span><span>'+esc(titleCase(r.subject))+' · '+esc(r.score)+'</span></div><h3>'+esc(r.title)+'</h3><p class="rc-reference">'+esc(r.reference)+' · '+esc(r.date)+'</p><p>'+esc(r.next)+'</p>'+(r.due?'<p class="rc-due">'+esc(dayLabel(r.due))+' · earliest <time datetime="'+esc(r.due)+'">'+esc(r.due)+'</time></p>':'')+'<button type="button" class="secondary-btn" '+(r.stage==='missing-source'?'data-rc-recover':('data-rc-open="'+esc(r.id)+'"'))+'>'+(r.stage==='missing-source'?'Restore original evidence':r.linked?'Open exact verification chain':'Inspect original & start a chain')+' →</button><button type="button" class="secondary-btn rc-inspect-btn" data-rc-inspect="'+esc(r.id)+'">Why this stage? Inspect trail</button></article>').join(''):'<div class="rc-empty"><h3>'+(!rows.length?'Begin with one honest marked attempt.':'No records match these filters.')+'</h3><p>'+(!rows.length?'An empty board does not establish mastery. Log a real question and mark it against the scheme.':'Try All records or a shorter reference. Waiting and retained chains have their own views.')+'</p><button type="button" class="secondary-btn" id="rc-reset">'+(!rows.length?'Log marked work':'Show all records')+'</button></div>';
      get('rc-more').hidden=Boolean(failure)||selected.length<=visible;get('rc-export').disabled=Boolean(failure)||!selected.length;
      get('rc-results').querySelectorAll('[data-rc-open]').forEach(b=>b.onclick=()=>{if(owned(b))window.PowerhouseVerificationDesk.open(b.dataset.rcOpen);});
      get('rc-results').querySelectorAll('[data-rc-inspect]').forEach(b=>b.onclick=()=>{if(owned(b))inspect(b.dataset.rcInspect);});
      get('rc-results').querySelectorAll('article').forEach(article=>{const source=article.querySelector('[data-rc-inspect]');if(!source)return;const button=document.createElement('button');button.type='button';button.className='primary-btn rc-work-button';button.textContent='Prepare the next step →';button.dataset.rcPrepare=source.dataset.rcInspect;button.onclick=()=>{if(owned(button))prepare(button.dataset.rcPrepare);};article.append(button);});
      get('rc-results').querySelectorAll('[data-rc-recover]').forEach(b=>b.onclick=()=>{if(owned(b))document.getElementById('data-btn').click();});
      const reset=get('rc-reset');reset?.addEventListener('click',()=>{if(!owned(reset))return;if(!rows.length)openAttemptDialog();else{query='';subject='all';group='all';visible=12;render();}});
    };
    queryField.oninput=()=>{if(!owned(queryField))return;query=queryField.value;visible=12;update();};
    subjectField.onchange=()=>{if(!owned(subjectField))return;subject=subjectField.value;visible=12;render();renderNextMove();};groupField.onchange=()=>{if(!owned(groupField))return;group=groupField.value;visible=12;render();};
    more.onclick=()=>{if(!owned(more))return;visible+=12;update();};
    exportButton.onclick=()=>{if(!owned(exportButton)||failure)return;const selected=M.filter(rows,{query,subject,group});if(!selected.length)return;clearBrief();const text=M.brief(selected,todayISO());dget('rc-brief-text').value=text;briefUrl=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));const link=dget('rc-brief-download');link.href=briefUrl;link.download='powerhouse-private-repair-brief-'+todayISO()+'.md';dget('rc-brief-status').textContent='If downloading is unavailable, copy the complete text above.';bindBriefActions(briefRevision);dialog.showModal();};
    update();
  }
  for(const hook of ['onRender','onSave']){const previous=PowerhouseUpgrade[hook];PowerhouseUpgrade[hook]=function(){previous?.apply(this,arguments);refresh();};}
  // Recheck the Colombo calendar on return, preserving the student's focus
  // and drafts on ordinary same-day tab switches.
  function checkDate(){
    if(privateActive()&&document.visibilityState!=='hidden'&&boardDate!==todayISO()){
      retireViews();refresh();
    }
  }
  window.addEventListener('focus',checkDate);
  document.addEventListener('visibilitychange',checkDate);
  document.addEventListener('powerhouse-share-state',refresh);
  window.addEventListener('powerhouse-verification-changed',refresh);
  window.addEventListener('powerhouse-attempt-recovery-changed',renderNextMove);
  window.addEventListener('storage',event=>{if(event.key===null||['alpp_verification_chains_v7','al_performance_powerhouse_v4','alpp_verification_chains_v7__trinity_checkpoint_v1','al_performance_powerhouse_v4__trinity_checkpoint_v1'].includes(event.key))setTimeout(refresh,0);});
  window.addEventListener('popstate',()=>{retireViews();refresh();});
  window.addEventListener('hashchange',()=>{retireViews();refresh();});
  window.addEventListener('pagehide',()=>{pageActive=false;refresh();});
  window.addEventListener('pageshow',()=>{pageActive=true;refresh();});
  if(typeof MutationObserver==='function'){
    new MutationObserver(records=>{if(sharedView()||records.some(record=>(record.oldValue||'').split(/\s+/).includes('share-safe'))){retireViews();refresh();}}).observe(document.body,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
    new MutationObserver(records=>{if(records.some(record=>[...record.removedNodes].some(node=>node===host||node===nextMove||typeof node.contains==='function'&&(node.contains(host)||node.contains(nextMove))))){retireViews();refresh();}}).observe(document,{childList:true,subtree:true});
  }
  refresh();
});
