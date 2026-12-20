(() => {
  'use strict';
  const catalogue = globalThis.PowerhouseBiologyAcademy;
  const simEngine = globalThis.BioAtlasSimEngine;
  const labUi = globalThis.BioAtlasLabs;
  const unitFilter = document.getElementById('unit');
  const tracks = document.getElementById('tracks');
  const count = document.getElementById('count');
  const lesson = document.getElementById('lesson');
  let syncPracticeMode;

  function isSharedView() {
    try {
      if (new URL(location.href).searchParams.getAll('share').includes('1') ||
          document.body?.classList.contains('share-safe')) return true;
      let frame = window;
      while (frame.parent && frame.parent !== frame) {
        frame = frame.parent;
        if (frame.location.origin !== location.origin ||
            new URL(frame.location.href).searchParams.getAll('share').includes('1') ||
            frame.document.body?.classList.contains('share-safe')) return true;
      }
      return false;
    } catch {
      return true;
    }
  }

  function syncDestinations() {
    const shared = isSharedView();
    syncPracticeMode?.(shared);
    for (const link of document.querySelectorAll('[data-academy-destination]')) {
      const destination = new URL(link.dataset.academyDestination, location.href);
      if (shared) destination.searchParams.set('share', '1');
      else destination.searchParams.delete('share');
      link.href = destination.href;
    }
    for (const node of document.querySelectorAll('[data-academy-private-handoff]')) {
      node.hidden = shared;
    }
  }

  syncDestinations();
  for (const name of ['popstate', 'pageshow', 'powerhouse-share-state']) window.addEventListener(name, syncDestinations);
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    if (typeof original !== 'function') continue;
    history[method] = function (...args) {
      const result = original.apply(this, args);
      syncDestinations();
      return result;
    };
  }
  for (const name of ['click', 'auxclick', 'contextmenu']) document.addEventListener(name, syncDestinations, true);
  if (typeof MutationObserver === 'function' && document.body) {
    new MutationObserver(syncDestinations).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    let frame = window;
    try {
      while (frame.parent && frame.parent !== frame) {
        frame = frame.parent;
        if (frame.location.origin !== location.origin) break;
        frame.addEventListener('popstate', syncDestinations);
        frame.addEventListener('powerhouse-share-state', syncDestinations);
        if (frame.document.body) new MutationObserver(syncDestinations).observe(frame.document.body, { attributes: true, attributeFilter: ['class'] });
      }
    } catch { /* isSharedView keeps inaccessible frames in shared mode. */ }
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function list(items, tag = 'ul') {
    const result = element(tag);
    for (const item of items) result.append(element('li', item));
    return result;
  }

  if (!catalogue) {
    count.textContent = 'The learning tracks could not load. Reload this page or use the syllabus link below.';
    return;
  }

  const { units, modules } = catalogue;
  const unitNames = new Map(units.map(({ id, title }) => [id, title]));
  const privatePractice = { lessons: new Map(), sprint: null };
  let showingShared = isSharedView();
  let practice = showingShared ? { lessons: new Map(), sprint: null } : privatePractice;
  let activeId;

  for (const { id, title } of units) {
    const option = element('option', id + ' · ' + title);
    option.value = id;
    unitFilter.append(option);
  }

  function card(title) {
    const cardNode = element('section', undefined, 'card');
    cardNode.append(element('h3', title));
    return cardNode;
  }

  function radioGroup(name, prompt, options) {
    const group = element('fieldset');
    group.append(element('legend', prompt));
    const controls = options.map((option) => {
      const label = element('label', undefined, 'choice');
      const input = element('input');
      input.type = 'radio';
      input.name = name;
      label.append(input, element('span', option));
      group.append(label);
      return input;
    });
    return { group, controls };
  }

  function attemptCard(title, name, prompt, options, showResult, buttonText) {
    const section = card(title);
    const { group, controls } = radioGroup(name, prompt, options);
    const button = element('button', buttonText);
    button.type = 'button';
    const status = element('div', undefined, 'callout');
    status.setAttribute('role', 'status');
    status.hidden = true;
    const reveal = element('div');
    reveal.hidden = true;
    controls.forEach((control) => {
      control.addEventListener('change', () => {
        status.hidden = true;
        reveal.hidden = true;
      });
    });
    button.addEventListener('click', () => {
      const chosen = controls.findIndex((control) => control.checked);
      status.hidden = false;
      if (chosen < 0) {
        status.textContent = 'Choose an answer first.';
        return;
      }
      showResult(chosen, status, reveal);
      reveal.hidden = !reveal.childElementCount;
    });
    section.append(group, button, status, reveal);
    return section;
  }

  function writtenCard(title, id, prompt, answerLabel, answer) {
    const section = card(title);
    const label = element('label', prompt);
    label.htmlFor = id;
    const input = element('textarea');
    input.id = id;
    input.autocomplete = 'off';
    const details = element('details');
    details.append(element('summary', answerLabel), Array.isArray(answer) ? list(answer) : element('p', answer));
    section.append(label, input, details);
    return { section, input, details };
  }

  function handleCrossLabHandoff(targetId, handoffState) {
    const target = modules.find((entry) => entry.id === targetId);
    if (!target) return;
    if (handoffState && Object.keys(handoffState).length) {
      const previous = practice.lessons.get(target.id);
      if (previous) {
        const nextLab = labUi?.buildLab(target.id, { onHandoff: handleCrossLabHandoff, initialState: handoffState, isSharedFn: isSharedView });
        if (nextLab) previous.view.querySelector('.lab-card')?.replaceWith(nextLab);
      } else {
        practice.lessons.set(target.id, buildLesson(target, handoffState));
      }
    }
    if (unitFilter.value && !target.units.includes(unitFilter.value)) unitFilter.value = '';
    openTrack(target, true);
  }

  function buildLesson(module, handoffState = {}) {
    const view = element('div', undefined, 'lesson-content');
    const heading = element('h2', module.title);
    heading.tabIndex = -1;
    const overview = element('section', undefined, 'card');
    const mapping = module.units.map((id) => id + ' · ' + unitNames.get(id)).join(' / ');
    const concepts = element('details');
    concepts.append(element('summary', 'Review key ideas'), list(module.concepts));
    overview.append(heading, element('p', mapping, 'quiet'), element('p', module.objective), concepts);

    const scenario = module.scenario;
    const model = attemptCard('1. Predict and check', module.id + '-model', scenario.prompt,
      scenario.options.map(({ label }) => label), (chosen, status, reveal) => {
        status.textContent = scenario.options[chosen].observation;
        reveal.replaceChildren(element('p', scenario.prediction), element('p', scenario.explanation));
      }, 'Check prediction');

    const interactiveLab = labUi ? labUi.buildLab(module.id, { onHandoff: handleCrossLabHandoff, initialState: handoffState, isSharedFn: isSharedView }) : null;

    const question = module.mcq;
    const mcq = attemptCard('Closed-book MCQ', module.id + '-mcq', question.prompt,
      question.options, (chosen, status, reveal) => {
        status.textContent = chosen === question.answer ? 'Correct.' : 'Review the reasoning below before reattempting.';
        reveal.replaceChildren(element('p', 'Correct answer: ' + question.options[question.answer], 'callout'),
          list(question.options.map((option, index) => option + ' — ' + question.explanations[index]), 'ol'));
      }, 'Mark answer');
    const retry = element('button', 'Reattempt MCQ');
    retry.type = 'button';
    retry.addEventListener('click', () => {
      const options = mcq.querySelectorAll('input');
      for (const option of options) option.checked = false;
      for (const panel of mcq.querySelectorAll(':scope > div')) panel.hidden = true;
      options[0].focus();
    });
    mcq.append(retry);

    const structuredWrap = writtenCard('Structured response', module.id + '-structured', module.structured.prompt,
      'Compare with the marking points', module.structured.points);
    const structured = structuredWrap.section;

    // Interactive rubric self-audit: distinguishes unmarked (null) from a deliberate 0/N score.
    let recordedSelfMark = null;
    const rubricPanel = element('div', undefined, 'rubric-audit');
    rubricPanel.setAttribute('data-academy-private-handoff', '1');
    rubricPanel.append(element('p', 'Strict self-marking (in-tab only — never stored automatically): tick only the marking points your written response clearly earned.', 'quiet'));
    const rubricChecks = module.structured.points.map((pt, idx) => {
      const lbl = element('label', undefined, 'rubric-item');
      const cb = element('input');
      cb.type = 'checkbox';
      cb.setAttribute('data-rubric-point', String(idx));
      lbl.append(cb, element('span', pt));
      rubricPanel.append(lbl);
      return cb;
    });
    const firstLostLabel = element('label', 'First lost mark / first point where your answer broke (optional)');
    firstLostLabel.htmlFor = module.id + '-first-lost';
    const firstLostInput = element('input');
    firstLostInput.type = 'text';
    firstLostInput.id = module.id + '-first-lost';
    firstLostInput.autocomplete = 'off';
    firstLostInput.placeholder = 'e.g. Omitted antiparallel 5′->3′ direction or missed term';
    firstLostInput.className = 'lab-text-input';
    const markActions = element('div', undefined, 'actions');
    const recordMarkBtn = element('button', 'Record self-mark (tab-only)');
    recordMarkBtn.type = 'button';
    recordMarkBtn.setAttribute('data-record-self-mark', '1');
    const clearMarkBtn = element('button', 'Clear to unmarked');
    clearMarkBtn.type = 'button';
    const markStatus = element('p', 'Self-mark: not recorded (blank — distinct from 0).', 'callout');
    markStatus.setAttribute('role', 'status');
    markStatus.setAttribute('data-self-mark-status', '1');

    recordMarkBtn.addEventListener('click', () => {
      const earned = rubricChecks.filter((c) => c.checked).length;
      const total = rubricChecks.length;
      recordedSelfMark = { earned, total };
      markStatus.textContent = `Self-mark recorded in tab: ${earned}/${total}${earned === 0 ? ' (genuine zero recorded)' : ''}.`;
    });
    clearMarkBtn.addEventListener('click', () => {
      recordedSelfMark = null;
      for (const cb of rubricChecks) cb.checked = false;
      firstLostInput.value = '';
      markStatus.textContent = 'Self-mark: not recorded (blank — distinct from 0).';
    });
    markActions.append(recordMarkBtn, clearMarkBtn);
    rubricPanel.append(firstLostLabel, firstLostInput, markActions, markStatus);
    // One disclosure per answer. Shared sessions keep the read-only list and
    // never attach private marking controls to the page.
    if (!isSharedView()) {
      structuredWrap.details.querySelector('ul').replaceWith(rubricPanel);
    }

    function invalidateMark() {
      if (recordedSelfMark === null) return;
      recordedSelfMark = null;
      markStatus.textContent = 'Response or checklist changed. Review the points and record the mark again.';
    }
    structuredWrap.input.addEventListener('input', invalidateMark);
    for (const check of rubricChecks) check.addEventListener('change', invalidateMark);

    const transferWrap = writtenCard('Fresh transfer', module.id + '-transfer', module.transfer.prompt,
      'Check the transfer answer', module.transfer.answer);
    const transfer = transferWrap.section;
    const handoffWrap = element('div', undefined, 'actions');
    handoffWrap.setAttribute('data-academy-private-handoff', '1');
    const copyBriefBtn = element('button', 'Copy private journal handoff brief');
    copyBriefBtn.type = 'button';
    const briefStatus = element('span', '', 'quiet');
    briefStatus.setAttribute('role', 'status');
    copyBriefBtn.addEventListener('click', async () => {
      if (isSharedView()) {
        briefStatus.textContent = 'Hidden in Share-safe view.';
        return;
      }
      const scoreLine = recordedSelfMark === null ? 'NOT MARKED (blank)' : `${recordedSelfMark.earned}/${recordedSelfMark.total}`;
      const brief = [
        `Biology Academy Track: ${module.title} (Unit ${module.units.join(', ')})`,
        `Self-mark: ${scoreLine}`,
        `First lost mark: ${firstLostInput.value.trim() || 'Not recorded'}`,
        `Structured prompt: ${module.structured.prompt}`,
        `Fresh transfer prompt: ${module.transfer.prompt}`,
        'Next step: Log in /biology-practice (owner-only), complete closed-book rewrite, then schedule a 24–72h delayed retest.',
      ].join('\n');
      try {
        await navigator.clipboard.writeText(brief);
        briefStatus.textContent = 'Private brief copied — paste into Biology exam work journal.';
      } catch {
        briefStatus.textContent = 'Clipboard unavailable; copy your track name and first lost mark manually.';
      }
    });
    handoffWrap.append(copyBriefBtn, briefStatus);
    const reminder = element('p', 'Try another question closed-book 24–72 hours after the repair.', 'quiet');
    const journalReminder = element('span', ' Keep the result in your private Biology exam work journal.');
    journalReminder.setAttribute('data-academy-private-handoff', '1');
    reminder.append(journalReminder);
    transfer.append(handoffWrap, reminder);

    if (interactiveLab) view.append(overview, model, interactiveLab, mcq, structured, transfer);
    else view.append(overview, model, mcq, structured, transfer);
    syncDestinations();
    return { view, heading };
  }

  // Paper copies are generated from the public question bank. They never read
  // the learner's textareas, selected radio buttons, rubric checks, or another track's work.
  const printTools = element('div', undefined, 'paper-tools');
  const printLabel = element('label', 'Paper copy');
  printLabel.htmlFor = 'paper-kind';
  const printKind = element('select');
  printKind.id = 'paper-kind';
  for (const [value, title] of [['questions', 'Blank question sheet'], ['answers', 'Marking guide']]) {
    const option = element('option', title);
    option.value = value;
    printKind.append(option);
  }
  const printButton = element('button', 'Print current track');
  printButton.type = 'button';
  printTools.append(printLabel, printKind, printButton);
  lesson.before(printTools);
  const paper = element('article', undefined, 'academy-paper');
  document.body.append(paper);
  document.body.classList.add('academy-printable');

  function paperSection(title, prompt) {
    const section = element('section');
    section.append(element('h2', title), element('p', prompt));
    return section;
  }

  function preparePaper() {
    const track = modules.find(entry => entry.id === activeId);
    paper.replaceChildren();
    if (!track) return;
    const marking = printKind.value === 'answers';
    const kind = marking ? 'Marking guide' : 'Blank question sheet';
    paper.append(element('p', 'Performance Powerhouse · Biology Academy · ' + kind),
      element('h1', track.title), element('p', 'Syllabus units ' + track.units.join(', ')));
    const model = paperSection('Prediction', track.scenario.prompt);
    model.append(list(track.scenario.options.map(option => marking
      ? option.label + ' — ' + option.observation : option.label)));
    model.append(element('p', track.scenario.prediction));
    const mcq = paperSection('Closed-book MCQ', track.mcq.prompt);
    const options = list(track.mcq.options, 'ol');
    options.type = 'A';
    mcq.append(options);
    const structured = paperSection('Structured response', track.structured.prompt);
    const transfer = paperSection('Fresh transfer', track.transfer.prompt);
    if (marking) {
      model.append(element('p', track.scenario.explanation));
      const correct = String.fromCharCode(65 + track.mcq.answer);
      mcq.append(element('p', 'Correct answer: ' + correct + '. ' + track.mcq.options[track.mcq.answer]));
      const reasons = list(track.mcq.explanations, 'ol');
      reasons.type = 'A';
      mcq.append(reasons);
      structured.append(list(track.structured.points));
      transfer.append(element('p', track.transfer.answer));
    } else {
      model.append(element('div', undefined, 'answer-space'));
      structured.append(element('div', undefined, 'answer-space extended'));
      transfer.append(element('div', undefined, 'answer-space'));
    }
    paper.append(model, mcq, structured, transfer);
  }

  window.addEventListener('beforeprint', preparePaper);
  printButton.addEventListener('click', () => {
    preparePaper();
    window.print();
  });

  function createSprintTimer() {
    const bar = element('div', undefined, 'lab-timeline');
    const durationMs = 10 * 60 * 1000;
    let remainingMs = durationMs;
    let deadline = null;
    let timerId = null;
    const timerOut = element('span', '10:00', 'sprint-timer');
    timerOut.setAttribute('role', 'timer');
    timerOut.setAttribute('aria-label', 'Time remaining');
    const timerStatus = element('span', '', 'quiet');
    timerStatus.setAttribute('role', 'status');
    const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const startLabel = '▶ Start 10:00 Timer';
    const startBtn = element('button', startLabel, 'lab-chip');
    startBtn.type = 'button';
    const resetTimerBtn = element('button', 'Reset Timer', 'lab-chip');
    resetTimerBtn.type = 'button';

    // Background tabs can miss many ticks. Count elapsed time and use the
    // timeout only to repaint at the next second boundary, even after a pause.
    function syncTimer({ pause = false } = {}) {
      if (deadline === null) return;
      clearTimeout(timerId);
      timerId = null;
      remainingMs = Math.max(0, Math.min(remainingMs, deadline - Date.now()));
      timerOut.textContent = fmt(Math.ceil(remainingMs / 1000));
      if (!pause && remainingMs > 0) {
        timerId = setTimeout(syncTimer, remainingMs % 1000 || 1000);
        return;
      }
      deadline = null;
      document.removeEventListener('visibilitychange', syncTimer);
      window.removeEventListener('pageshow', syncTimer);
      startBtn.textContent = remainingMs > 0 ? '▶ Resume Timer' : startLabel;
      startBtn.classList.remove('lab-chip-active');
      if (remainingMs === 0) timerStatus.textContent = 'Time is up.';
    }
    function stopTimer() {
      syncTimer({ pause: true });
    }
    function resetTimer() {
      stopTimer();
      remainingMs = durationMs;
      timerOut.textContent = fmt(durationMs / 1000);
      timerStatus.textContent = '';
      startBtn.textContent = startLabel;
    }
    startBtn.addEventListener('click', () => {
      if (deadline !== null) { stopTimer(); return; }
      if (remainingMs === 0) resetTimer();
      deadline = Date.now() + remainingMs;
      startBtn.textContent = '⏸ Pause Timer';
      startBtn.classList.add('lab-chip-active');
      document.addEventListener('visibilitychange', syncTimer);
      window.addEventListener('pageshow', syncTimer);
      syncTimer();
    });
    resetTimerBtn.addEventListener('click', resetTimer);
    bar.append(startBtn, resetTimerBtn, timerOut, timerStatus);
    return { bar, stopTimer, resetTimer };
  }

  function renderExamSprint() {
    if (!simEngine || !Array.isArray(simEngine.EXAM_SPRINT_BANK) || !simEngine.EXAM_SPRINT_BANK.length) return;
    const sprintWrap = element('section', undefined, 'card sprint-card');
    sprintWrap.id = 'bioatlas-exam-sprint';
    const sprintDetails = element('details', undefined, 'sprint-details');
    const summary = element('summary', 'Rapid 10-Lab A/L Exam Sprint (10 NIE Invariants · Optional 10:00 Timer)');
    sprintDetails.append(summary);

    const intro = element('p', 'Try all ten questions closed-book. An empty sprint stays unmarked. After grading, you can open the lab for each missed question. The timer keeps running if you switch tabs. You can still finish and grade your answers after time runs out.', 'quiet');
    const { bar, stopTimer, resetTimer } = createSprintTimer();
    const form = element('div', undefined, 'sprint-list');
    const radioMap = new Map();
    const explainMap = new Map();

    simEngine.EXAM_SPRINT_BANK.forEach((q, idx) => {
      const item = element('fieldset', undefined, 'sprint-item');
      item.append(element('legend', `Q${idx + 1} (${q.unit}): ${q.prompt}`));
      const inputs = q.options.map((opt, oIdx) => {
        const lbl = element('label', undefined, 'choice');
        const inp = element('input');
        inp.type = 'radio';
        inp.name = 'bio-sprint-' + q.id;
        inp.value = String(oIdx);
        inp.addEventListener('change', invalidateResult);
        lbl.append(inp, element('span', opt));
        item.append(lbl);
        return inp;
      });
      const fb = element('div', undefined, 'callout sprint-feedback');
      fb.hidden = true;
      item.append(fb);
      radioMap.set(q.id, inputs);
      explainMap.set(q.id, fb);
      form.append(item);
    });

    const actions = element('div', undefined, 'actions');
    const gradeBtn = element('button', 'Grade Exam Sprint', 'lab-chip lab-chip-active');
    gradeBtn.type = 'button';
    gradeBtn.setAttribute('data-grade-sprint', '1');
    const clearBtn = element('button', 'Clear Sprint', 'lab-chip');
    clearBtn.type = 'button';
    const summaryBox = element('div', undefined, 'callout');
    summaryBox.setAttribute('role', 'status');
    summaryBox.setAttribute('data-sprint-summary', '1');
    const blankSummary = 'Sprint score: not recorded (blank — distinct from 0/10).';
    summaryBox.textContent = blankSummary;
    let resultShown = false;

    function clearFeedback(message) {
      for (const fb of explainMap.values()) {
        fb.hidden = true;
        fb.replaceChildren();
      }
      summaryBox.textContent = message;
    }

    function invalidateResult() {
      if (!resultShown) return;
      resultShown = false;
      clearFeedback('Answers changed. Grade again to see your updated score and feedback.');
    }

    gradeBtn.addEventListener('click', () => {
      stopTimer();
      // Grade the visible choices, including any restored by the browser.
      const answers = {};
      for (const [id, inputs] of radioMap) {
        const selected = inputs.find(input => input.checked);
        if (selected) answers[id] = Number(selected.value);
      }
      const res = simEngine.scoreExamSprint(answers);
      resultShown = true;
      if (res.correct === null) {
        clearFeedback('Sprint score: not recorded (0 answered — blank is distinct from 0/10).');
        return;
      }
      summaryBox.textContent = `Sprint score: ${res.correct}/${res.total} (${res.pct}% · ${res.answered} answered, ${res.unanswered} blank)${res.correct === 0 ? ' — genuine zero recorded.' : '.'}`;
      for (const d of res.details) {
        const fb = explainMap.get(d.id);
        if (!fb) continue;
        fb.hidden = false;
        fb.replaceChildren(
          element('p', `${d.answered ? (d.isCorrect ? '✓ Correct — ' : '✗ Review — ') : '○ Unanswered — '}${d.explanation}`)
        );
        if (!d.isCorrect) {
          const jump = element('button', 'Investigate in interactive lab →', 'lab-chip');
          jump.type = 'button';
          jump.addEventListener('click', () => {
            handleCrossLabHandoff(d.labId, {});
            sprintDetails.open = false;
          });
          fb.append(jump);
        }
      }
    });

    clearBtn.addEventListener('click', () => {
      resetTimer();
      for (const inputs of radioMap.values()) for (const i of inputs) i.checked = false;
      resultShown = false;
      clearFeedback(blankSummary);
    });

    actions.append(gradeBtn, clearBtn);
    sprintDetails.append(intro, bar, form, actions, summaryBox);
    sprintWrap.append(sprintDetails);
    return { view: sprintWrap, stopTimer };
  }

  function renderReferenceExtras() {
    if (!simEngine) return;
    const refSection = document.querySelector('.reference');
    if (!refSection) return;

    const graphDetails = element('details', undefined, 'lab-assumptions');
    graphDetails.append(element('summary', 'Cross-Lab Concept Graph (7 connected mechanisms)'));
    const jGrid = element('div', undefined, 'concept-journeys');
    for (const j of simEngine.CROSS_LAB_JOURNEYS) {
      const item = element('div', undefined, 'journey-card');
      item.append(element('strong', j.title), element('p', j.summary));
      const btns = element('div', undefined, 'actions');
      const startBtn = element('button', 'Open starting lab', 'lab-chip');
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => handleCrossLabHandoff(j.from, {}));
      const endBtn = element('button', 'Jump to connected lab →', 'lab-chip');
      endBtn.type = 'button';
      endBtn.addEventListener('click', () => handleCrossLabHandoff(j.to, {}));
      btns.append(startBtn, endBtn);
      item.append(btns);
      jGrid.append(item);
    }
    graphDetails.append(jGrid);

    const covDetails = element('details', undefined, 'lab-assumptions');
    const totalPeriods = simEngine.CURRICULUM_MATRIX.reduce((s, r) => s + r.periods, 0);
    covDetails.append(element('summary', `NIE 2017 syllabus map (${totalPeriods} allocated teaching periods)`));
    covDetails.append(element('p', 'The period counts are the NIE teaching allocations. The labs offer selected practice from each unit.', 'quiet'));
    const tbl = element('table', undefined, 'lab-table');
    const th = element('thead'); const thr = element('tr');
    for (const h of ['Unit', 'NIE 2017 Title', 'Periods', 'Status', 'Interactive Coverage']) thr.append(element('th', h));
    th.append(thr);
    const tb = element('tbody');
    for (const row of simEngine.CURRICULUM_MATRIX) {
      const tr = element('tr');
      tr.append(elCell(row.unit), elCell(row.title), elCell(String(row.periods)), elCell(row.status), elCell(row.coverageNote));
      tb.append(tr);
    }
    tbl.append(th, tb);
    covDetails.append(tbl, element('h3', 'Unit 05 topics sampled in the labs'));
    const annexList = element('ul');
    for (const item of simEngine.UNIT05_ANNEX) {
      annexList.append(element('li', `[${item.status}] ${item.competency}: ${item.summary}`));
    }
    covDetails.append(annexList);
    refSection.append(graphDetails, covDetails);
  }

  function elCell(text) {
    return element('td', text);
  }

  function renderTracks() {
    const visible = modules.filter((track) => !unitFilter.value || track.units.includes(unitFilter.value));
    count.textContent = visible.length + (visible.length === 1 ? ' track' : ' tracks');
    tracks.replaceChildren();
    for (const track of visible) {
      const link = element('a', track.title);
      link.href = '#' + track.id;
      if (track.id === activeId) link.setAttribute('aria-current', 'true');
      link.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
        event.preventDefault();
        openTrack(track, true);
      });
      tracks.append(link);
    }
  }

  function renderLesson(module, focus) {
    if (!practice.lessons.has(module.id)) practice.lessons.set(module.id, buildLesson(module));
    const { view, heading } = practice.lessons.get(module.id);
    activeId = module.id;
    if (lesson.firstElementChild !== view) lesson.replaceChildren(view);
    renderTracks();
    syncDestinations();
    if (focus) heading.focus();
  }

  function openTrack(track, focus) {
    const hash = '#' + track.id;
    if (location.hash !== hash) history.pushState(null, '', hash);
    renderLesson(track, focus);
  }

  function selectFromHash() {
    const id = location.hash.slice(1);
    const linked = modules.find(entry => entry.id === id);
    // Ordinary document anchors, including the skip link, keep the open lesson.
    if (id && !linked && activeId) return;
    const track = linked || modules[0];
    if (unitFilter.value && !track.units.includes(unitFilter.value)) unitFilter.value = '';
    renderLesson(track, false);
  }

  unitFilter.addEventListener('change', () => {
    const visible = modules.filter(track => !unitFilter.value || track.units.includes(unitFilter.value));
    if (visible.some(track => track.id === activeId)) renderTracks();
    else if (visible.length) openTrack(visible[0], false);
    else {
      activeId = undefined;
      lesson.replaceChildren();
      renderTracks();
    }
  });
  window.addEventListener('hashchange', selectFromHash);
  function mountSprint() {
    if (!practice.sprint) practice.sprint = renderExamSprint();
    if (practice.sprint) printTools.before(practice.sprint.view);
  }
  syncPracticeMode = (shared) => {
    if (shared === showingShared) return;
    showingShared = shared;
    practice.sprint?.stopTimer();
    practice.sprint?.view.remove();
    practice = shared ? { lessons: new Map(), sprint: null } : privatePractice;
    mountSprint();
    const track = modules.find(entry => entry.id === activeId);
    if (track) renderLesson(track, false);
  };
  mountSprint();
  renderReferenceExtras();
  selectFromHash();
})();
