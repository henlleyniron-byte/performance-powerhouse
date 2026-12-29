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
function example(large) {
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
    const room = limit - new Blob([JSON.stringify(library)]).size;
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
async function recover(library) {
  const ui = await page(true);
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
  assert.equal(ui.downloads.length, 1);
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
