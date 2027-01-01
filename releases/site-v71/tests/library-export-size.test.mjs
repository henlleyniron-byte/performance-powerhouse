import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const limit = 16_000_000;
const read = name => readFileSync(new URL('../public/study-library/' + name, import.meta.url), 'utf8');
const dom = process.env.DOM_QA_PACKAGE;
const settle = () => new Promise(resolve => setImmediate(resolve));

// Match the source picker's file.size check. Text length alone misses this boundary.
function inputJSON(library) {
  // Keep the fixture's extension in its original short numeric form.
  return JSON.stringify(library).replace('"source_bytes":1000000', '"source_bytes":1e6');
}

function example(large, withExponent = false) {
  const library = {
    schema:'henlley-study-library', schema_version:1, captured_at:'2026-02-01',
    title:'Example', scope:'Practice', review_notes:[], heatmaps:[], science_package:{},
    resources:Array.from({length:7}, (_,i) => ({
      id:'r'+i, title:'Example', subject:'physics', kind:'document', status:'synthetic',
      text:i && large ? 'අத'.repeat(400_000) : '', modified_at:'', captured_at:'2026-02-01',
      sha256:'', url:'https://nie.lk/', tables:[]
    }))
  };
  if (large) {
    if (withExponent) library.resources[0].source_bytes = 1_000_000;
    const room = limit - new Blob([inputJSON(library)]).size;
    library.resources[0].text = 'අ'.repeat(Math.floor(room / 3)) + 'x'.repeat(room % 3);
    const pretty = JSON.stringify(library, null, 2);
    assert.ok(pretty.length < limit && new Blob([pretty]).size > limit);
  }
  return library;
}

async function page(recovery) {
  const {parseHTML} = await import(pathToFileURL(dom).href);
  const {document, Event} = parseHTML(read(recovery ? 'recovery.html' : 'index.html'));
  const downloads = [];
  const context = vm.createContext({
    document, location:{href:'https://example.invalid/study-library/?view=review'},
    opener:null, addEventListener() {}, setTimeout() {}, Blob,
    URL:class extends URL {
      static createObjectURL(file) { downloads.push(file); return 'blob:example'; }
    }
  });
  context.window = context.top = context;
  if (!recovery) {
    // Only the science corpus is omitted. Exercise the real file input, parser and size guard.
    context.ScienceIntelligence = {validatePackage() {}};
    vm.runInContext(read('model.js'), context);
  }
  vm.runInContext(read(recovery ? 'recovery.js' : 'app.js'), context);
  const get = id => document.getElementById(id);
  return {
    get, downloads, context,
    async importFile(file) {
      // Resolve Blob I/O before triggering the change. The handler reads it on the next microtask.
      const text = await file.text();
      get('import').files = [{size:file.size, text:async () => text}];
      get('import').dispatchEvent(new Event('change'));
      await settle();
      return get('status').textContent;
    }
  };
}

// Supply only the read events the standalone recovery page uses. It cannot depend on app.js.
async function readSaved(ui, library) {
  const cursor = {result:{value:{revision:'saved', package:library}}};
  const tx = {objectStore:() => ({openCursor:() => cursor})};
  const request = {result:{
    version:2, objectStoreNames:{contains:() => true}, transaction:() => tx, close() {}
  }};
  ui.context.indexedDB = {open:() => request};
  ui.get('recover').click();
  request.onsuccess();
  cursor.onsuccess();
  tx.oncomplete();
  await settle();
}

async function recover(library, { after = () => {}, legacy = false } = {}) {
  const ui = await page(true);
  if (legacy) vm.runInContext('JSON.rawJSON = undefined', ui.context);
  await readSaved(ui, library);
  assert.equal(ui.downloads.length, 1);
  after(ui.get('message').textContent);
  return ui.downloads[0];
}

for (const recovery of [false, true]) {
  const source = recovery ? 'rollback' : 'library';
  test(source + ' export at the UTF-8 limit reopens intact and larger imports are still refused',
    {skip:!dom}, async () => {
      const ui = await page(false);
      const original = example(true);
      const compact = JSON.stringify(original);
      const file = new Blob([compact]);
      assert.equal(file.size, limit);
      assert.match(await ui.importFile(file), /^Imported 7/);
      assert.match(await ui.importFile(new Blob([file, ' '])), /16 MB/);
      if (!recovery) ui.get('export').click();
      const output = recovery ? await recover(original) : ui.downloads[0];
      assert.equal(output.size, limit);
      assert.ok(await output.text() === compact, 'fields must survive the download');
      assert.match(await ui.importFile(output), /^Imported 7/);
    });
}

test('ordinary library exports and recovery downloads stay readable', {skip:!dom}, async () => {
  const ui = await page(false);
  const small = example(false);
  await ui.importFile(new Blob([JSON.stringify(small)]));
  ui.get('export').click();
  for (const file of [ui.downloads[0], await recover(small)]) {
    assert.equal(await file.text(), JSON.stringify(small, null, 2));
  }
});

for (const recovery of [false, true]) {
  const source = recovery ? 'recovery' : 'library';
  for (const legacy of [false, true]) {
    const expected = legacy ? 'warns when a full download cannot reopen' : 'restores a source that uses exponent notation';
    test(source + ' ' + expected, {skip:!dom || (!legacy && typeof JSON.rawJSON !== 'function')}, async () => {
      const original = example(true, true);
      const input = new Blob([inputJSON(original)]);
      assert.equal(input.size, limit);
      const ui = await page(false);
      if (legacy) vm.runInContext('JSON.rawJSON = undefined', ui.context);
      assert.match(await ui.importFile(input), /^Imported 7/);
      let notice, file;
      if (recovery) {
        file = await recover(original, { legacy, after: text => { notice = text; } });
      } else {
        ui.get('export').click();
        file = ui.downloads[0];
        notice = ui.get('status').textContent;
      }
      const text = await file.text();
      assert.ok(JSON.stringify(JSON.parse(text)) === JSON.stringify(original), 'all parsed fields must survive');
      if (legacy) {
        assert.equal(file.size, limit + 4);
        assert.match(await ui.importFile(file), /16 MB/);
        assert.match(notice, /over 16 MB/i);
        assert.match(notice, /cannot reopen/i);
        assert.match(notice, /keep your original/i);
      } else {
        assert.equal(file.size, limit);
        assert.doesNotMatch(notice, /cannot reopen/i);
        assert.match(await ui.importFile(file), /^Imported 7/);
      }
    });
  }
}

test('recovery still provides all bytes and warns for a saved copy over the limit', {skip:!dom}, async () => {
  const original = example(true);
  original.resources[0].text += 'x';
  let message;
  const file = await recover(original, { after: text => { message = text; } });
  assert.equal(file.size, limit + 1);
  assert.ok(await file.text() === JSON.stringify(original));
  assert.match(message, /cannot reopen/i);
});

for (const failure of ['missing click', 'click exception', 'object URL exception']) {
  test('recovery handles ' + failure + ' without leaking the temporary file or error', {skip:!dom}, async () => {
    const ui = await page(true);
    const {document, URL} = ui.context;
    const revoked = [];
    URL.revokeObjectURL = url => revoked.push(url);
    const fail = () => { throw new Error('Fictional file detail'); };
    if (failure === 'object URL exception') {
      URL.createObjectURL = fail;
    } else {
      const create = document.createElement.bind(document);
      document.createElement = tag => {
        const node = create(tag);
        if (tag === 'a') node.click = failure === 'missing click' ? () => {} : fail;
        return node;
      };
    }

    await readSaved(ui, example(false));
    assert.deepEqual(revoked, failure === 'object URL exception' ? [] : ['blob:example']);
    const message = ui.get('message').textContent;
    assert.doesNotMatch(message, /Fictional file detail|download requested/i);
    assert.match(message, /download did not start.*saved copy.*try again/i);
    assert.equal(ui.get('recover').disabled, false);
  });
}
