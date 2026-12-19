(() => {
  'use strict';
  const catalogue = globalThis.PowerhouseBiologyAcademy;
  const unitFilter = document.getElementById('unit');
  const tracks = document.getElementById('tracks');
  const count = document.getElementById('count');
  const lesson = document.getElementById('lesson');

  function syncDestinations() {
    const shared = new URL(location.href).searchParams.get('share') === '1';
    for (const link of document.querySelectorAll('[data-academy-destination]')) {
      const destination = new URL(link.dataset.academyDestination, location.href);
      if (shared) destination.searchParams.set('share', '1');
      link.href = destination.href;
    }
  }

  syncDestinations();
  for (const name of ['popstate', 'pageshow']) window.addEventListener(name, syncDestinations);
  for (const name of ['click', 'auxclick', 'contextmenu']) document.addEventListener(name, syncDestinations, true);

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
  const lessonViews = new Map();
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

  function attemptCard(title, name, prompt, options, showResult, buttonText, hint) {
    const section = card(title);
    const { group, controls } = radioGroup(name, prompt, options);
    if (hint) group.querySelector('legend').after(element('p', hint, 'quiet'));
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
    return section;
  }

  function scenarioChoices(scenario, marking = false) {
    // A measurement needed to answer a question belongs on both copies.
    return scenario.options.map(({ label, observation }) =>
      marking || scenario.paperEvidence ? label + ' — ' + observation : label);
  }

  function buildLesson(module) {
    const view = element('div', undefined, 'lesson-content');
    const heading = element('h2', module.title);
    heading.tabIndex = -1;
    const overview = element('section', undefined, 'card');
    const mapping = module.units.map((id) => id + ' · ' + unitNames.get(id)).join(' / ');
    const concepts = element('details');
    concepts.append(element('summary', 'Review key ideas'), list(module.concepts));
    overview.append(heading, element('p', mapping, 'quiet'), element('p', module.objective), concepts);
    const scenario = module.scenario;
    const model = attemptCard('Predict and check', module.id + '-model',
      scenario.prompt + ' ' + scenario.prediction, scenarioChoices(scenario), (chosen, status, reveal) => {
        if (scenario.paperEvidence) {
          status.textContent = scenario.explanation;
        } else {
          status.textContent = scenario.options[chosen].observation;
          reveal.replaceChildren(element('p', scenario.explanation));
        }
      }, 'Check prediction', scenario.paperEvidence
        ? 'Read all three measurements. Select the test that isolates the limiting factor, then check your reasoning.'
        : 'Predict first. Select one case at a time to see its result and compare your reasoning.');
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
    const structured = writtenCard('Structured response', module.id + '-structured', module.structured.prompt,
      'Compare with the marking points', module.structured.points);
    const transfer = writtenCard('Fresh transfer', module.id + '-transfer', module.transfer.prompt,
      'Check the transfer answer', module.transfer.answer);
    transfer.append(element('p', 'For a delayed retest, note the track name and revisit it in a later study session.', 'quiet'));
    view.append(overview, model, mcq, structured, transfer);
    return { view, heading };
  }

  // Paper copies are generated from the public question bank. They never read
  // the learner's textareas, selected radio buttons, or another track's work.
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
  const includeAll = element('input');
  includeAll.type = 'checkbox';
  includeAll.autocomplete = 'off';
  const allTracks = element('label', undefined, 'print-range');
  allTracks.append(includeAll, 'All ' + modules.length + ' tracks');
  const printButton = element('button', 'Print current track');
  printButton.type = 'button';
  includeAll.addEventListener('change', () => {
    printButton.textContent = includeAll.checked ? 'Print all tracks' : 'Print current track';
  });
  printTools.append(printLabel, printKind, allTracks, printButton);
  lesson.before(printTools);
  const paper = element('article', undefined, 'academy-paper');
  document.body.append(paper);
  document.body.classList.add('academy-printable');

  function paperSection(title, prompt) {
    const section = element('section');
    section.append(element('h2', title), element('p', prompt));
    return section;
  }

  function answerLines(count) {
    const space = element('div', undefined, 'answer-space');
    for (let i = 0; i < count; i++) space.append(element('div'));
    return space;
  }

  function trackSheet(track, marking) {
    const sheet = element('section', undefined, marking ? 'sheet guide' : 'sheet');
    const kind = marking ? 'Marking guide' : 'Blank question sheet';
    const header = element('header');
    const number = modules.indexOf(track) + 1;
    header.append(element('p', 'Biology Academy · ' + kind),
      element('p', 'Track ' + number + ' of ' + modules.length));
    sheet.append(header, element('h1', track.title), element('p', 'Syllabus units ' + track.units.join(', ')));
    const model = paperSection('Prediction', track.scenario.prompt);
    model.append(list(scenarioChoices(track.scenario, marking)));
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
      model.append(answerLines(2));
      structured.append(answerLines(4));
      transfer.append(answerLines(3));
    }
    sheet.append(model, mcq, structured, transfer);
    return sheet;
  }

  function preparePaper() {
    const selected = includeAll.checked ? modules : modules.filter(track => track.id === activeId);
    const marking = printKind.value === 'answers';
    paper.replaceChildren(...selected.map(track => trackSheet(track, marking)));
  }

  window.addEventListener('beforeprint', preparePaper);
  printButton.addEventListener('click', () => {
    preparePaper();
    window.print();
  });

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
    if (!lessonViews.has(module.id)) lessonViews.set(module.id, buildLesson(module));
    const { view, heading } = lessonViews.get(module.id);
    activeId = module.id;
    if (lesson.firstElementChild !== view) lesson.replaceChildren(view);
    renderTracks();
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
  selectFromHash();
})();
