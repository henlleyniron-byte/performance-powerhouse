import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';

const dom = process.env.DOM_QA_PACKAGE;
const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const root = 'https://example.invalid';

async function openLibrary(search = '') {
  const {parseHTML} = await import(pathToFileURL(dom).href);
  const {document, Element, Event, MutationObserver} = parseHTML(read('study-library/index.html'));
  const location = new URL(root + '/study-library/' + search);
  const context = vm.createContext({
    document, Element, MutationObserver, URL, location, addEventListener() {},
    // The appearance controls are unrelated to navigation.
    StudyTheme: {}
  });
  context.window = context;
  // Run the actual navigation handlers and the late-loading workspace directory.
  for (const path of ['ui-theme/theme.js', 'study-library/science-model.js',
    'study-library/model.js', 'study-library/practice-model.js',
    'study-library/app.js', 'workspace-shell/shell.js']) {
    vm.runInContext(read(path), context, {filename:path});
  }
  await settle();
  const find = selector => document.querySelector(selector);
  return {
    find,
    toggle:() => find('#share').click(),
    url:node => new URL(node.getAttribute('href'), location),
    async filter(value) {
      const field = find('.fs-search');
      field.value = value;
      field.dispatchEvent(new Event('input', {bubbles:true}));
      await settle();
    },
    follow(node, type) {
      node.dispatchEvent(new Event(type, {bubbles:true, cancelable:true}));
    }
  };
}

test('hiding Study Library carries share mode to the workbench before a click or copy', {skip:!dom}, async () => {
  const ui = await openLibrary('?view=practice');
  const brand = ui.find('header .brand');
  const repairs = ui.find('.fs-quick a:last-child');
  const external = ui.find('header a[href^="https:"]');
  const original = [brand, repairs, external].map(link => link.getAttribute('href'));
  ui.toggle();
  assert.equal(ui.url(brand).href, root + '/?share=1');
  for (const type of ['click', 'auxclick', 'contextmenu']) {
    ui.follow(repairs, type);
    assert.equal(ui.url(repairs).href, root + '/?share=1#repairs');
  }
  assert.equal(ui.find('.skip').getAttribute('href'), '#workspace');
  assert.equal(ui.find('#recovery-link').hasAttribute('href'), false);
  assert.equal(external.getAttribute('href'), original[2]);
  ui.toggle();
  assert.deepEqual([brand, repairs, external].map(link => link.getAttribute('href')), original);
  assert.equal(ui.find('#recovery-link').getAttribute('href'), './recovery.html');
});

test('newly filtered directory links keep both the chosen view and the privacy flag', {skip:!dom}, async () => {
  const ui = await openLibrary();
  ui.toggle();
  await ui.filter('private practice desk');
  const link = ui.find('.fs-results a');
  assert.equal(ui.url(link).pathname, '/study-library/');
  assert.equal(ui.url(link).searchParams.get('view'), 'practice');
  assert.deepEqual(ui.url(link).searchParams.getAll('share'), ['1']);
  ui.toggle();
  assert.equal(ui.url(link).href, root + '/study-library/?view=practice');
  await ui.filter('paper evidence');
  assert.equal(ui.url(ui.find('.fs-results a')).href, root + '/#attempts');
});

test('a shared entry protects copied links even when the shell loads after the library', {skip:!dom}, async () => {
  const ui = await openLibrary('?share=0&view=practice&share=1');
  assert.equal(ui.find('#load').disabled, true);
  assert.equal(ui.url(ui.find('.fs-bar a')).href, root + '/?share=1');
  assert.equal(ui.url(ui.find('.fs-quick a')).href, root + '/?share=1#command');
});

test('navigation excludes downloads and unrelated links while keeping a pre-existing query', {skip:!dom}, async () => {
  const ui = await openLibrary();
  const nav = ui.find('header nav');
  nav.insertAdjacentHTML('beforeend', '<a href="/example.json" download>File</a>' +
    '<a href="/?unit=F1&share=0#attempts" id="test-unit">Unit</a>');
  ui.toggle();
  assert.equal(ui.find('header [download]').getAttribute('href'), '/example.json');
  const unit = ui.url(ui.find('#test-unit'));
  assert.equal(unit.searchParams.get('unit'), 'F1');
  assert.deepEqual(unit.searchParams.getAll('share'), ['1']);
  assert.equal(unit.hash, '#attempts');
  ui.toggle();
  assert.equal(ui.find('#test-unit').getAttribute('href'), '/?unit=F1&share=0#attempts');
});
