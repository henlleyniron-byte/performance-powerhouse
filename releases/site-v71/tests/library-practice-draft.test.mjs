import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const worker = process.env.DOM_QA_PACKAGE;
const domTest = (name, fn) => test(name, {skip: !worker}, fn);
const read = name => readFileSync(new URL('../public/study-library/' + name, import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

async function openPractice({storage = {}, onDraftClick, modal = false, discard = false, prompt = 'Fictional prompt'} = {}) {
  const {parseHTML} = await import(pathToFileURL(worker).href);
  const {document, Event} = parseHTML(read('index.html'));
  // LinkeDOM exposes a read-only select.value. This fixture only needs the first prompt.
  const create = document.createElement.bind(document);
  document.createElement = tag => {
    const node = create(tag);
    if (tag === 'a' && onDraftClick) {
      const click = node.click.bind(node);
      node.click = () => node.download?.startsWith('private-practice-draft-') ? onDraftClick(click) : click();
    }
    if (tag === 'select') Object.defineProperty(node, 'value', {writable:true, value:''});
    if (tag === 'dialog' && modal) {
      node.showModal = () => { node.open = true; };
      node.close = () => { node.open = false; node.dispatchEvent(new Event('close')); };
    }
    return node;
  };
  const $ = id => document.getElementById(id);
  const events = {}, downloads = [], replies = [], revoked = [];
  const origin = 'https://example.invalid';
  const opener = {location:{href:origin + '/chemistry-intelligence/'}, postMessage:m => replies.push(m)};
  let confirmations = 0, loads = 0, reads = 0;
  const context = vm.createContext({
    document, opener, location:{href:origin + '/study-library/?view=practice'},
    addEventListener(name, callback) { events[name] = callback; },
    confirm() { confirmations++; return discard; },
    Blob, setTimeout(fn) { fn(); },
    URL:class extends URL {
      static createObjectURL(blob) { downloads.push(blob); return 'blob:test'; }
      static revokeObjectURL(url) { revoked.push(url); }
    }
  });
  for (const name of ['science-model.js', 'model.js', 'practice-model.js']) {
    vm.runInContext(read(name), context);
  }
  // Isolate the draft controls from the private corpus and IndexedDB.
  const library = {
    captured_at:'2025-01-01', resources:[], heatmaps:[],
    science_package:{dataset_version:'test', original_practice:[
      {id:'a', subject:'physics', unit:'U1', question_form:'Test', prompt, status:'test'}
    ]}
  };
  const removals = [];
  context.StudyLibrary = {
    ...context.StudyLibrary, parse:() => library, validate:p => p,
    forget:async revision => { removals.push(revision); },
    readSaved:async () => { loads++; return {package:library, revision:'r1'}; },
    ...storage
  };
  vm.runInContext(read('app.js'), context);
  const upload = async (node, value, wait) => {
    node.files = [{size:Buffer.byteLength(value), text:async () => {
      reads++;
      if (wait) await wait;
      return value;
    }}];
    node.dispatchEvent(new Event('change'));
    await settle();
  };
  const click = label => {
    const node = [...document.querySelectorAll('button')].find(b => b.textContent === label);
    assert.ok(node, label + ' missing. ' + $('status').textContent);
    node.click();
  };
  const firstRetest = () => [...document.querySelectorAll('label')]
    .find(label => label.textContent.startsWith('First proposed retest')).querySelector('input');
  const edit = (id, value) => {
    const input = id === 'interval' ? firstRetest() : $('practice-' + id);
    assert.ok(input, id);
    if (typeof value === 'boolean') input.checked = value;
    else input.value = value;
    input.dispatchEvent(new Event(typeof value === 'boolean' ? 'change' : 'input'));
  };
  function warns() {
    let prevented = false;
    events.beforeunload({preventDefault() { prevented = true; }});
    return prevented;
  }
  const choose = () => click('Use selected practice prompt');
  await upload($('import'), '{}');
  choose();
  const target = context.StudyPractice.originalTargets(library)[0];
  const replacement = JSON.stringify(context.StudyPractice.blank(library, target));
  return {
    $, click, choose, edit, firstRetest, warns, downloads, removals, revoked,
    restore:(raw, wait) => upload($('content').querySelector('input[type=file]'), raw ?? replacement, wait),
    importLibrary:wait => upload($('import'), '{}', wait),
    requestPrompt() {
      events.message({origin, source:opener, data:{
        type:'henlley-study-open-practice-v1', request_id:'new', library, target
      }});
      return replies.at(-1).accepted;
    },
    get confirmations() { return confirmations; },
    get reads() { return reads; },
    get loads() { return loads; }
  };
}

domTest('a mark of zero survives prompt selection, close, load, imports and a source handoff', async () => {
  const ui = await openPractice();
  ui.edit('earned', '0');
  const kept = () => assert.equal(ui.$('practice-earned')?.value, '0');
  ui.choose();
  kept();
  ui.$('close').click();
  kept();
  ui.$('load').click();
  await settle();
  assert.equal(ui.loads, 0);
  kept();
  await ui.importLibrary();
  kept();
  await ui.restore();
  kept();
  assert.equal(ui.requestPrompt(), false);
  kept();
});

domTest('isolated practice fields guard unload and a cancelled clear before any answer is typed', async () => {
  for (const [id, value] of Object.entries({
    earned:'0', total:'4', guesses:'0', minutes:'6.5', marking_source:'Fictional key',
    interval:'4', date:'2024-01-02', attempted:true, unaided:true, sourceReady:true,
    answer:'Work', error:'Units', repair:'Convert to metres'
  })) {
    const ui = await openPractice();
    assert.equal(ui.warns(), false);
    ui.edit(id, value);
    assert.equal(ui.warns(), true, id);
    ui.click('Clear practice draft');
    assert.equal(ui.confirmations, 1, id);
    assert.ok(ui.$('practice-answer'), id);
    assert.equal(ui.warns(), true, id);
  }
});

domTest('empty prompts are replaceable and undoing edits restores the initial state', async () => {
  const ui = await openPractice();
  ui.edit('guesses', '0');
  ui.edit('guesses', '');
  assert.equal(ui.warns(), false);
  assert.equal(ui.requestPrompt(), true);
  ui.$('close').click();
  assert.equal(ui.$('practice-answer'), null);
});

domTest('export and restore keep zero distinct from a blank, and subsequent changes need saving', async () => {
  const ui = await openPractice();
  ui.edit('guesses', '0');
  ui.click('Export private practice draft');
  const saved = await ui.downloads[0].text();
  assert.equal(JSON.parse(saved).guesses, 0);
  assert.equal(JSON.parse(saved).earned, null);
  assert.equal(ui.warns(), false);
  ui.choose();
  assert.equal(ui.$('practice-guesses').value, '0');
  ui.click('Clear practice draft');
  assert.equal(ui.confirmations, 0);
  await ui.restore(saved);
  assert.equal(ui.$('practice-guesses').value, '0');
  ui.choose();
  assert.equal(ui.$('practice-guesses').value, '0');
  ui.click('Export private practice draft');
  ui.edit('minutes', '3');
  assert.equal(ui.warns(), true);
  ui.$('share').click();
  assert.equal(ui.$('practice-minutes'), null);
  ui.$('share').click();
  assert.equal(ui.$('practice-minutes').value, '3');
});

for (const failure of ['no click event', 'click exception']) {
  domTest('a draft export with ' + failure + ' keeps the changed answer protected', async () => {
    let blocked = false;
    const ui = await openPractice({
      onDraftClick(click) {
        if (!blocked) return click();
        if (failure === 'click exception') throw new Error('Fictional browser detail');
      },
    });
    ui.edit('answer', 'First prediction');
    ui.click('Export private practice draft');
    assert.equal(ui.warns(), false);
    ui.edit('earned', '0');
    blocked = true;
    ui.click('Export private practice draft');
    assert.equal(ui.warns(), true);
    assert.match(ui.$('status').textContent, /keep this tab open.*try again/i);
    assert.doesNotMatch(ui.$('status').textContent, /Fictional browser detail/);
    assert.deepEqual(ui.revoked, ['blob:test', 'blob:test']);
    ui.click('Clear practice draft');
    assert.equal(ui.confirmations, 1);
    assert.equal(ui.$('practice-earned').value, '0');

    // A failed request must not erase the earlier export or protect the wrong version.
    ui.edit('earned', '');
    assert.equal(ui.warns(), false);
    ui.edit('earned', '0');
    ui.edit('answer', 'Corrected prediction');
    blocked = false;
    ui.click('Export private practice draft');
    assert.equal(ui.warns(), false);
    const retry = JSON.parse(await ui.downloads.at(-1).text());
    assert.equal(retry.answer, 'Corrected prediction');
    assert.equal(retry.earned, 0);
    assert.equal(ui.revoked.length, 3);
  });
}

domTest('confirming a discard clears the guard without writing a study record', async () => {
  const ui = await openPractice({discard:true});
  ui.edit('marking_source', 'Fictional key');
  ui.click('Clear practice draft');
  assert.equal(ui.confirmations, 1);
  assert.equal(ui.$('practice-marking_source'), null);
  assert.equal(ui.warns(), false);
  assert.equal(ui.downloads.length, 0);
  assert.equal(ui.requestPrompt(), true);
  assert.equal(ui.$('practice-marking_source').value, '');
});

domTest('a multilingual draft above 100 kB reopens with the same source, marks and retest plan', async () => {
  const prompt = 'ක'.repeat(9000);
  const ui = await openPractice({prompt});
  const fields = {
    answer:'அ'.repeat(20000), marking_source:'ක'.repeat(2000),
    error:'அ'.repeat(2000), repair:'ක'.repeat(3000),
    earned:'0', total:'5', interval:'4', attempted:true, marked:true
  };
  for (const [key, value] of Object.entries(fields)) ui.edit(key, value);
  ui.click('Export private practice draft');
  const file = ui.downloads[0], raw = await file.text();
  assert.ok(file.size > 100_000 && raw.length < 100_000);
  assert.equal(ui.warns(), false);
  assert.match(ui.$('status').textContent, /older versions/i);
  const reopened = await openPractice({prompt});
  await reopened.restore(raw);
  assert.match(reopened.$('status').textContent, /draft restored/i);
  for (const key of ['answer','marking_source','error','repair','earned','total']) {
    assert.equal(reopened.$('practice-' + key).value, fields[key]);
  }
  assert.equal(reopened.$('practice-marked').checked, true);
  reopened.click('Export private practice draft');
  const copy = JSON.parse(await reopened.downloads[0].text());
  assert.deepEqual(copy.intervals, [4,10]);
  assert.deepEqual(copy, JSON.parse(raw));
  const wrongSource = await openPractice();
  await wrongSource.restore(raw);
  assert.match(wrongSource.$('status').textContent, /source changed/i);
  assert.equal(wrongSource.$('practice-answer').value, '');
});

domTest('compact drafts at the limit stay restorable and an oversized edit keeps the discard guard', async () => {
  const ui = await openPractice();
  ui.edit('earned', '0');
  ui.click('Export private practice draft');
  // An older file can include metadata unknown to this version.
  const draft = {...JSON.parse(await ui.downloads[0].text()), memo:''};
  draft.memo = 'x'.repeat(100_000 - Buffer.byteLength(JSON.stringify(draft)));
  ui.click('Clear practice draft');
  await ui.restore(JSON.stringify(draft));
  assert.match(ui.$('status').textContent, /draft restored/i);
  ui.click('Export private practice draft');
  assert.equal(ui.downloads[1].size, 100_000);
  assert.equal(await ui.downloads[1].text(), JSON.stringify(draft));
  assert.equal(ui.warns(), false);
  ui.edit('answer', 'add');
  ui.click('Export private practice draft');
  assert.match(ui.$('status').textContent, /cannot reopen/i);
  assert.equal(ui.$('status').dataset.error, 'true');
  assert.equal(ui.warns(), true);
  assert.deepEqual(JSON.parse(await ui.downloads[2].text()), {...draft, answer:'add'});
  ui.click('Clear practice draft');
  assert.equal(ui.confirmations, 1);
  assert.equal(ui.$('practice-answer').value, 'add');
});

domTest('a byte ceiling protects the reader and the original text limit still protects the parser', async () => {
  const ui = await openPractice();
  const before = ui.reads;
  await ui.restore('அ'.repeat(100_001));
  assert.equal(ui.reads, before);
  assert.match(ui.$('status').textContent, /too large/i);
  await ui.restore(' '.repeat(100_001));
  assert.equal(ui.reads, before + 1);
  assert.match(ui.$('status').textContent, /too large/i);
  assert.equal(ui.warns(), false);
});

domTest('a retained draft button cannot export while private material is hidden', async () => {
  const ui = await openPractice();
  ui.edit('earned', '0');
  const button = [...ui.$('content').querySelectorAll('button')]
    .find(node => node.textContent === 'Export private practice draft');
  ui.$('share').click();
  button.click();
  assert.equal(ui.downloads.length, 0);
  assert.equal(ui.warns(), true);
  ui.$('share').click();
  assert.equal(ui.$('practice-earned').value, '0');
});

domTest('removal requires a saved revision and a usable confirmation', async () => {
  const ui = await openPractice();
  assert.equal(ui.$('forget').disabled, true);
  ui.$('load').click();
  await settle();
  assert.equal(ui.$('forget').disabled, false);
  // No native showModal in this fixture. A missing dialog must never imply permission.
  ui.$('forget').click();
  await settle();
  assert.deepEqual(ui.removals, []);
  assert.match(ui.$('status').textContent, /confirmation/i);
});

domTest('a pending decision blocks a source handoff and loses authority on share', async () => {
  const ui = await openPractice({modal:true});
  ui.$('load').click();
  await settle();
  ui.$('forget').click();
  const dialog = ui.$('remove-title')?.parentElement;
  assert.ok(dialog?.open);
  assert.equal(ui.requestPrompt(), false);
  const remove = dialog.querySelector('button:last-child');
  ui.$('share').click();
  assert.equal(dialog.open, false);
  ui.$('share').click();
  remove.click();
  await settle();
  assert.deepEqual(ui.removals, []);
  assert.equal(ui.requestPrompt(), true);
});

domTest('explicit removal uses the selected revision once and keeps a zero mark', async () => {
  const ui = await openPractice({modal:true});
  ui.$('load').click();
  await settle();
  ui.choose();
  ui.edit('earned', '0');
  ui.$('forget').click();
  const dialog = ui.$('remove-title')?.parentElement;
  assert.ok(dialog?.open);
  assert.deepEqual(ui.removals, []);
  const remove = dialog.querySelector('button:last-child');
  remove.click();
  remove.click();
  await settle();
  assert.deepEqual(ui.removals, ['r1']);
  assert.equal(ui.$('forget').disabled, true);
  assert.equal(ui.$('practice-earned').value, '0');
  assert.equal(ui.warns(), true);
});

async function markedPractice() {
  const ui = await openPractice();
  const values = {
    answer:'3 N', marking_source:'Example rubric A', earned:'2', total:'4',
    attempted:true, sourceReady:true, marked:true
  };
  for (const [key, value] of Object.entries(values)) ui.edit(key, value);
  assert.equal(ui.$('practice-marked').checked, true);
  return ui;
}

for (const [field, value] of Object.entries({
  earned:'0', total:'5', answer:'4 N', marking_source:'Example rubric B', attempted:false
})) {
  domTest('editing ' + field + ' retires the previous marking declaration', async () => {
    const ui = await markedPractice();
    ui.edit(field, value);
    assert.equal(ui.$('practice-marked').checked, false);
    assert.equal(ui.$('practice-sourceReady').checked, field !== 'marking_source');
    ui.click('Export private practice draft');
    const draft = JSON.parse(await ui.downloads[0].text());
    assert.equal(draft.marked, false);
    assert.equal(draft.sourceReady, field !== 'marking_source');
    assert.equal(draft[field], ['earned','total'].includes(field) ? Number(value) : value);
    ui.edit('marked', true);
    assert.equal(ui.$('practice-marked').checked, field !== 'attempted');
  });
}

domTest('a blank mark can be backed up and re-entering the same value still needs review', async () => {
  const ui = await markedPractice();
  ui.edit('earned', '');
  ui.click('Export private practice draft');
  assert.equal(ui.downloads.length, 1);
  const draft = JSON.parse(await ui.downloads[0].text());
  assert.equal(draft.earned, null);
  assert.equal(draft.marked, false);
  ui.edit('earned', '2');
  assert.equal(ui.$('practice-marked').checked, false);
  assert.equal(ui.warns(), true);
});

domTest('equivalent marks and planning edits preserve a valid marking declaration', async () => {
  const ui = await markedPractice();
  ui.edit('earned', '2.0');
  ui.edit('marking_source', 'Example rubric A');
  ui.edit('minutes', '6');
  ui.edit('interval', '5');
  ui.edit('repair', 'Recheck direction');
  assert.equal(ui.$('practice-marked').checked, true);
  assert.equal(ui.$('practice-sourceReady').checked, true);
});

domTest('an incomplete plan cannot trap a marking declaration or bypass validation', async () => {
  const ui = await markedPractice();
  ui.edit('interval', '');
  ui.edit('marked', false);
  assert.equal(ui.$('practice-marked').checked, false);
  assert.equal(ui.$('practice-sourceReady').checked, true);
  ui.edit('marked', true);
  assert.equal(ui.$('practice-marked').checked, false);
  assert.match(ui.$('status').textContent, /retest intervals/i);

  ui.edit('interval', '5');
  ui.click('Export private practice draft');
  const draft = JSON.parse(await ui.downloads[0].text());
  assert.deepEqual(draft.intervals, [5, 10]);
  assert.equal(draft.marked, false);
  assert.equal(draft.answer, '3 N');
  ui.edit('marked', true);
  assert.equal(ui.$('practice-marked').checked, true);
  assert.equal(ui.$('status').dataset.error, 'false');
});

domTest('a cleared retest day stays empty after sharing and still blocks an invalid export', async () => {
  const ui = await markedPractice();
  for (const day of ['', '0']) {
    ui.edit('interval', day);
    ui.$('share').click();
    ui.$('share').click();
    assert.equal(ui.firstRetest().value, day);
    assert.equal(ui.$('practice-marked').checked, true);
    ui.click('Export private practice draft');
    assert.match(ui.$('status').textContent, /retest intervals/i);
    assert.equal(ui.downloads.length, 0);
    assert.equal(ui.warns(), true);
  }

  ui.edit('interval', '1');
  ui.click('Export private practice draft');
  assert.deepEqual(JSON.parse(await ui.downloads[0].text()).intervals, [1, 10]);
  assert.equal(ui.warns(), false);
});

function assertPrivateContentHidden({$}) {
  assert.equal($('share').getAttribute('aria-pressed'), 'true');
  assert.equal($('share').disabled, false);
  assert.equal($('overview').childElementCount, 0);
  assert.equal($('practice-answer'), null);
  assert.doesNotMatch($('content').textContent, /Fictional prompt|private answer/);
  assert.doesNotMatch($('status').textContent, /2025-01-01|sample failure|draft restored|Imported|removed/i);
  assert.equal($('status').dataset.error, 'false');
  assert.equal($('recovery-link').hasAttribute('href'), false);
  for (const id of ['import', 'load', 'remember', 'close', 'forget', 'export']) {
    assert.equal($(id).disabled, true, id);
  }
}

domTest('Hide during a failed library save keeps the answer and zero, then shows the failure once', async () => {
  const save = Promise.withResolvers();
  let writes = 0;
  const ui = await openPractice({storage:{save:() => { writes++; return save.promise; }}});
  ui.edit('answer', 'private answer');
  ui.edit('earned', '0');
  ui.$('remember').click();
  assert.equal(writes, 1);
  assert.equal(ui.$('share').disabled, false);
  ui.$('share').click();
  assertPrivateContentHidden(ui);
  save.reject(Error('sample failure'));
  await settle();
  assertPrivateContentHidden(ui);
  assert.equal(ui.requestPrompt(), false);
  assertPrivateContentHidden(ui);
  ui.$('share').click();
  assert.match(ui.$('status').textContent, /sample failure/);
  assert.equal(ui.$('status').dataset.error, 'true');
  assert.equal(ui.$('practice-answer').value, 'private answer');
  assert.equal(ui.$('practice-earned').value, '0');
  assert.equal(ui.warns(), true);
  ui.$('share').click();
  ui.$('share').click();
  assert.doesNotMatch(ui.$('status').textContent, /sample failure/);
  assert.equal(writes, 1);
});

for (const draft of [false, true]) {
  domTest('Hide while reading a ' + (draft ? 'practice draft' : 'library file') + ' keeps the result private', async () => {
    const ui = await openPractice();
    const file = Promise.withResolvers();
    if (draft) await ui.restore(undefined, file.promise);
    else await ui.importLibrary(file.promise);
    assert.equal(ui.reads, 2);
    ui.$('share').click();
    assertPrivateContentHidden(ui);
    file.resolve();
    await settle();
    assertPrivateContentHidden(ui);
    ui.$('share').click();
    assert.match(ui.$('status').textContent, draft ? /draft restored/ : /Imported/);
    assert.equal(ui.warns(), draft);
    assert.equal(ui.reads, 2);
  });
}

domTest('Showing the desk before a save settles keeps all writes locked', async () => {
  const save = Promise.withResolvers();
  const ui = await openPractice({storage:{save:() => save.promise}});
  ui.$('remember').click();
  ui.$('share').click();
  assertPrivateContentHidden(ui);
  ui.$('share').click();
  assert.equal(ui.$('share').getAttribute('aria-pressed'), 'false');
  assert.equal(ui.$('remember').disabled, true);
  assert.equal(ui.$('content').inert, true);
  assert.equal(ui.requestPrompt(), false);
  save.resolve('r1');
  await settle();
  assert.match(ui.$('status').textContent, /Library saved/);
  assert.equal(ui.$('remember').disabled, false);
  assert.equal(ui.$('forget').disabled, false);
  assert.equal(ui.$('content').inert, false);
});

domTest('A blocked source handoff cannot replace the result of a delayed saved read', async () => {
  const read = Promise.withResolvers();
  const ui = await openPractice({storage:{readSaved:() => read.promise}});
  ui.$('load').click();
  ui.$('share').click();
  assertPrivateContentHidden(ui);
  assert.equal(ui.requestPrompt(), false);
  read.resolve({package:{captured_at:'2025-01-01', resources:[], heatmaps:[],
    science_package:{dataset_version:'test', original_practice:[]}}, revision:'r2'});
  await settle();
  assertPrivateContentHidden(ui);
  ui.$('share').click();
  assert.match(ui.$('status').textContent, /2025-01-01/);
});

for (const failed of [false, true]) {
  domTest('A delayed removal ' + (failed ? 'failure' : 'success') + ' cannot move focus out of a hidden view', async () => {
    const removal = Promise.withResolvers();
    const ui = await openPractice({modal:true, storage:{forget:() => removal.promise}});
    ui.$('load').click();
    await settle();
    ui.$('forget').click();
    const dialog = ui.$('remove-title').parentElement;
    dialog.querySelector('button:last-child').click();
    let stolen = false;
    for (const id of ['load', 'forget']) ui.$(id).focus = () => { stolen = true; };
    ui.$('share').click();
    assertPrivateContentHidden(ui);
    if (failed) removal.reject(Error('sample failure'));
    else removal.resolve();
    await settle();
    assert.equal(stolen, false);
    assertPrivateContentHidden(ui);
    ui.$('share').click();
    assert.equal(ui.$('forget').disabled, !failed);
    assert.match(ui.$('status').textContent, failed ? /sample failure/ : /removed/);
  });
}
