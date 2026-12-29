import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const worker = process.env.DOM_QA_PACKAGE;
const domTest = (name, fn) => test(name, {skip: !worker}, fn);
const read = name => readFileSync(new URL('../public/study-library/' + name, import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

async function openPractice({discard = false} = {}) {
  const {parseHTML} = await import(pathToFileURL(worker).href);
  const {document, Event} = parseHTML(read('index.html'));
  // LinkeDOM exposes a read-only select.value. This fixture only needs the first prompt.
  const create = document.createElement.bind(document);
  document.createElement = tag => {
    const node = create(tag);
    if (tag === 'select') Object.defineProperty(node, 'value', {writable:true, value:''});
    return node;
  };
  const $ = id => document.getElementById(id);
  const events = {}, downloads = [], replies = [];
  const origin = 'https://example.invalid';
  const opener = {location:{href:origin + '/chemistry-intelligence/'}, postMessage:m => replies.push(m)};
  let confirmations = 0, loads = 0;
  const context = vm.createContext({
    document, opener, location:{href:origin + '/study-library/?view=practice'},
    addEventListener(name, callback) { events[name] = callback; },
    confirm() { confirmations++; return discard; },
    Blob, setTimeout() {},
    URL:class extends URL {
      static createObjectURL(blob) { downloads.push(blob); return 'blob:test'; }
    }
  });
  for (const name of ['science-model.js', 'model.js', 'practice-model.js']) {
    vm.runInContext(read(name), context);
  }
  // Isolate the draft controls from the private corpus and IndexedDB.
  const library = {
    captured_at:'2025-01-01', resources:[], heatmaps:[],
    science_package:{dataset_version:'test', original_practice:[
      {id:'a', subject:'physics', unit:'U1', question_form:'Test', prompt:'Fictional prompt', status:'test'}
    ]}
  };
  context.StudyLibrary = {
    ...context.StudyLibrary, parse:() => library, validate:p => p,
    readSaved:async () => { loads++; return {package:library, revision:'r1'}; }
  };
  vm.runInContext(read('app.js'), context);
  const upload = async (node, value) => {
    node.files = [{size:value.length, text:async () => value}];
    node.dispatchEvent(new Event('change'));
    await settle();
  };
  const click = label => {
    const node = [...document.querySelectorAll('button')].find(b => b.textContent === label);
    assert.ok(node, label + ' missing. ' + $('status').textContent);
    node.click();
  };
  const edit = (id, value) => {
    const input = id === 'interval'
      ? [...document.querySelectorAll('label')].find(label => label.textContent.startsWith('First proposed retest')).querySelector('input')
      : $('practice-' + id);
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
    $, click, choose, edit, warns, downloads,
    restore:raw => upload($('content').querySelector('input[type=file]'), raw ?? replacement),
    importLibrary:() => upload($('import'), '{}'),
    requestPrompt() {
      events.message({origin, source:opener, data:{
        type:'henlley-study-open-practice-v1', request_id:'new', library, target
      }});
      return replies.at(-1).accepted;
    },
    get confirmations() { return confirmations; },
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
