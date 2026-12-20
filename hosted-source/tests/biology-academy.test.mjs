import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const source = name => readFile(new URL('../public/' + name, import.meta.url), 'utf8');
const dom = process.env.DOM_QA_PACKAGE;

function entryHarness({url = 'https://example.test/biology-academy/', parent = 'top', allowed = true, bodyShare = false} = {}) {
  const link = {hidden: true, listeners: new Map(), addEventListener(name, callback) { this.listeners.set(name, callback); }};
  const requests = [];
  const events = new Map();
  const observers = [];
  const localClasses = new Set(bodyShare ? ['share-safe'] : []);
  const body = {classList: {
    contains(name) { return localClasses.has(name); },
    toggle(name, enabled) { if (enabled) localClasses.add(name); else localClasses.delete(name); }
  }};
  const document = {body, querySelectorAll(selector) { assert.equal(selector, '[data-owner-journal]'); return [link]; }};
  const context = vm.createContext({
    URL, URLSearchParams,
    location: new URL(url),
    document,
    history: {pushState() {}, replaceState() {}},
    MutationObserver: class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} },
    fetch: async (path, options) => {
      requests.push({path, options});
      return {ok: allowed, json: async () => ({allowed})};
    },
    addEventListener(name, callback) { events.set(name, callback); }
  });
  context.window = context;
  context.parent = context;
  if (parent === 'same-origin') {
    const outerClasses = new Set();
    const outer = {location: new URL('https://example.test/'), document: {body: {classList: {contains: name => outerClasses.has(name)}}}};
    outer.parent = outer;
    context.parent = outer;
  } else if (parent === 'shared-parent') {
    const outer = {location: new URL('https://example.test/?share=1'), document: {body: {classList: {contains: () => false}}}};
    outer.parent = outer;
    context.parent = outer;
  } else if (parent === 'shared-parent-class') {
    const outer = {location: new URL('https://example.test/'), document: {body: {classList: {contains: name => name === 'share-safe'}}}};
    outer.parent = outer;
    context.parent = outer;
  } else if (parent === 'cross-origin') {
    const outer = {location: new URL('https://wrapper.example/'), document: {body: {classList: {contains: () => false}}}};
    outer.parent = outer;
    context.parent = outer;
  } else if (parent === 'inaccessible') {
    const outer = {document: {body: {classList: {contains: () => false}}}};
    Object.defineProperty(outer, 'location', {get() { throw new Error('SecurityError'); }});
    outer.parent = outer;
    context.parent = outer;
  }
  const source = readFileSync(new URL('../public/biology-academy/journal-entry.js', import.meta.url), 'utf8');
  vm.runInContext(source, context);
  return {link, requests, events, localClasses, observers};
}

test('the hosted Academy has a navigation entry and assets for all ten syllabus units', async () => {
  const [shell, dashboard, worker, content] = await Promise.all(
    ['workspace-shell/shell.js', 'index.html', 'sw.js', 'biology-academy/content.js'].map(source)
  );
  assert.match(shell, /\['Biology Academy','\/biology-academy\//);
  assert.match(dashboard, /data-academy-link>Practise in Biology Academy/);
  for (const file of ['index.html', 'academy.js', 'academy.css', 'content.js']) {
    assert.ok(worker.includes('"./biology-academy/' + file + '"'));
    assert.ok((await source('biology-academy/' + file)).length > 0);
  }
  const context = vm.createContext({});
  vm.runInContext(content, context);
  const {units, modules} = context.PowerhouseBiologyAcademy;
  assert.equal(modules.length, 10);
  assert.deepEqual([...new Set(Array.from(modules).flatMap(track => Array.from(track.units)))].sort(),
    Array.from(units, unit => unit.id));
});

test('the journal entry is hidden until owner access passes and any shared or inaccessible ancestor fails closed', async () => {
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const page = await source('biology-academy/index.html');
  assert.match(page, /data-owner-journal target="_top" hidden>Biology exam work/);
  assert.match(page, /journal-entry\.js/);

  const owner = entryHarness();
  await settle();
  assert.equal(owner.requests.length, 1);
  assert.equal(owner.requests[0].path, '/api/biology-practice/access');
  assert.equal(owner.requests[0].options.cache, 'no-store');
  assert.equal(owner.requests[0].options.headers['X-Powerhouse-View'], 'biology-practice');
  assert.equal(owner.link.hidden, false);

  const sameOriginOwner = entryHarness({parent: 'same-origin'});
  await settle();
  assert.equal(sameOriginOwner.requests.length, 1);
  assert.equal(sameOriginOwner.link.hidden, false);

  for (const options of [
    {url: 'https://example.test/biology-academy/?share=1'},
    {bodyShare: true},
    {parent: 'shared-parent'},
    {parent: 'shared-parent-class'},
    {parent: 'cross-origin'},
    {parent: 'inaccessible'}
  ]) {
    const blocked = entryHarness(options);
    await settle();
    assert.equal(blocked.link.hidden, true, JSON.stringify(options));
    assert.equal(blocked.requests.length, 0, JSON.stringify(options));
  }

  const denied = entryHarness({allowed: false});
  await settle();
  assert.equal(denied.link.hidden, true);
});
test('the printable Academy question sheet excludes solutions and private drafts', {skip: !dom}, async () => {
  const {parseHTML} = await import(pathToFileURL(dom).href);
  const {document, window} = parseHTML(await source('biology-academy/index.html'));
  const location = new URL('https://example.test/biology-academy/?share=1');
  const context = vm.createContext({document, window, location, URL, history: {pushState() {}}});
  vm.runInContext(await source('biology-academy/content.js'), context);
  vm.runInContext(await source('biology-academy/academy.js'), context);
  const edit = document.querySelector('#lesson textarea');
  edit.value = 'synthetic private answer';
  const paper = document.querySelector('.academy-paper');
  window.dispatchEvent(new window.Event('beforeprint'));
  assert.match(paper.textContent, /Blank question sheet/);
  assert.doesNotMatch(paper.textContent, /Correct answer:|synthetic private answer/);
  const printKind = document.getElementById('paper-kind');
  Object.defineProperty(printKind, 'value', {value: 'answers'});
  window.dispatchEvent(new window.Event('beforeprint'));
  assert.match(paper.textContent, /Marking guide.*Correct answer:/);
  assert.doesNotMatch(paper.textContent, /synthetic private answer/);
  assert.ok([...document.querySelectorAll('[data-academy-destination]')].every(link => link.href.includes('share=1')));
});

async function openPracticeFixture() {
  const {parseHTML} = await import(pathToFileURL(dom).href);
  const {document, window} = parseHTML(await source('biology-academy/index.html'));
  const location = new URL('https://example.test/biology-academy/');
  const update = (_state, _title, url) => { if (url) location.href = new URL(url, location.href).href; };
  const history = {pushState: update, replaceState: update};
  const context = vm.createContext({document, window, location, history, URL, URLSearchParams, setInterval, clearInterval});
  for (const file of ['content.js','sim-engine.js','labs.js','academy.js']) {
    vm.runInContext(await source('biology-academy/' + file), context);
  }
  function track(id) {
    location.hash = id;
    window.dispatchEvent(new window.Event('hashchange'));
  }
  return {document, history, track};
}

test('marking points stay inside one closed disclosure and a revised response cannot carry a stale score', {skip: !dom}, async () => {
  const {document, history} = await openPracticeFixture();
  const disclosure = () => document.querySelector('#molecular-biology-structured').parentElement.querySelector('details');
  const answer = document.querySelector('#molecular-biology-structured');
  const guide = disclosure();
  assert.equal(guide.hasAttribute('open'), false);
  const checks = [...document.querySelectorAll('#lesson [data-rubric-point]')];
  assert.equal(checks.length, 3);
  assert.ok(checks.every(item => item.closest('details') === guide));
  assert.equal(guide.querySelector('ul'), null);
  guide.setAttribute('open', '');
  const record = guide.querySelector('[data-record-self-mark]');
  const status = guide.querySelector('[data-self-mark-status]');
  record.click();
  assert.match(status.textContent, /0\/3/);
  checks[0].checked = true;
  checks[0].dispatchEvent(new document.defaultView.Event('change'));
  assert.match(status.textContent, /record the mark again/);
  record.click();
  assert.match(status.textContent, /1\/3/);
  answer.dispatchEvent(new document.defaultView.Event('input'));
  assert.match(status.textContent, /record the mark again/);
  history.replaceState(null, '', '?share=1#molecular-biology');
  assert.notEqual(disclosure(), guide);
  assert.equal(disclosure().hasAttribute('open'), false);
  assert.equal(disclosure().querySelectorAll('li').length, 3);
  assert.equal(document.querySelectorAll('#lesson [data-rubric-point]').length, 0);
  assert.equal(document.querySelector('#lesson span[data-academy-private-handoff]').hidden, true);
  assert.equal(document.querySelector('#lesson .actions[data-academy-private-handoff]').hidden, true);
  history.replaceState(null, '', '?share=0#molecular-biology');
  assert.equal(disclosure(), guide);
  assert.equal(checks[0].checked, true);
});

test('an in-place shared Academy view isolates lessons and sprint answers and restores the private draft', {skip: !dom}, async () => {
  const {document, history, track} = await openPracticeFixture();
  const answer = () => document.querySelector('#molecular-biology-structured');
  const sprint = () => document.querySelector('#bioatlas-exam-sprint');
  answer().value = 'private original response';
  const firstSprint = sprint();
  const privateOption = firstSprint.querySelector('input[type=radio]');
  privateOption.checked = true;
  track('biotechnology');
  document.querySelector('#biotechnology-transfer').value = 'private transfer';
  history.replaceState(null, '', '?share=0&share=1#biotechnology');
  assert.equal(document.querySelector('#biotechnology-transfer').value, '');
  assert.notEqual(sprint(), firstSprint);
  track('molecular-biology');
  assert.equal(answer().value, '');
  answer().value = 'shared demonstration';
  assert.equal([...sprint().querySelectorAll('input')].some(input => input.checked), false);
  history.replaceState(null, '', '?share=0#molecular-biology');
  assert.equal(answer().value, 'private original response');
  assert.equal(sprint(), firstSprint);
  assert.equal(privateOption.checked, true);
  track('biotechnology');
  assert.equal(document.querySelector('#biotechnology-transfer').value, 'private transfer');
});

test('a cross-lab handoff updates the receiving simulation and preserves the existing assessment', {skip: !dom}, async () => {
  const {document, track} = await openPracticeFixture();
  track('biotechnology');
  const answer = document.getElementById('biotechnology-structured');
  answer.value = 'keep my answer';
  const before = document.querySelector('.lab-card');
  const mark = document.querySelector('[data-self-mark-status]');
  document.querySelector('[data-record-self-mark]').click();
  track('molecular-biology');
  const send = [...document.querySelectorAll('button')].find(button => button.textContent.includes('Send DNA to Lab 03'));
  send.click();
  assert.notEqual(document.querySelector('.lab-card'), before);
  assert.equal(document.getElementById('biotechnology-structured').value, 'keep my answer');
  assert.equal(document.querySelector('[data-self-mark-status]'), mark);
  assert.match(mark.textContent, /genuine zero/);
});
