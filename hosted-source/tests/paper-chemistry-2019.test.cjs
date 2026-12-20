const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const assets = join(__dirname, '../public');
const readAsset = path => readFileSync(join(assets, path), 'utf8');
const context = { module: { exports: {} } };
vm.runInNewContext(readAsset('paper-analysis/model.js'), context);
const observatory = context.module.exports;
const inventory = JSON.parse(readAsset('paper-analysis/seed.json'));
const chemistry2019 = inventory.papers.find(paper => (
  paper.subject === 'chemistry' && paper.examYear === 2019
));
const chemistry2025 = inventory.papers.find(paper => (
  paper.subject === 'chemistry' && paper.examYear === 2025
));
const sourceLocator = 'https://github.com/henlleyniron-byte/performance-powerhouse/blob/76b64133e5e77a4f79cbf6614e1f90b7a686c436/demo/chemistry-2019-paper-index.html#paper-2019';
const heldLabel = 'Unclassified / boundary review';

test('the August 2019 Chemistry record carries only the published locator and unit metadata', () => {
  assert.ok(chemistry2019);
  assert.ok(chemistry2025);
  assert.equal(chemistry2019.sitting, 'August 2019 · AL/2019/02/E-I (NEW)');
  assert.equal(chemistry2019.medium, 'English');
  assert.equal(chemistry2019.syllabus, 'New syllabus · NIE 2017');
  assert.equal(chemistry2019.expectedQuestions, 50);
  assert.equal(chemistry2019.source.locator, sourceLocator);
  assert.equal(chemistry2019.source.sha256, '2e81975b4ffb35eceda6ec6717d849fa6002a3b304ec4f3f2e30ab30ca7eb8c5');
  assert.equal(chemistry2019.source.review, 'provisional');
  assert.equal(chemistry2019.source.basis, 'question-records');
  assert.deepEqual(chemistry2019.unitCounts, {});
  assert.deepEqual(chemistry2019.unitRegister, [...chemistry2025.unitRegister, heldLabel]);

  const html = readAsset('chemistry-intelligence/index.html');
  const published = [...html.matchAll(/data-question="(\d+)"\s+data-page="(\d+)"\s+data-unit="(\d+)"/g)]
    .map(([, number, page, unit]) => ({ number: Number(number), page: Number(page), unit: Number(unit) }))
    .sort((left, right) => left.number - right.number);

  assert.deepEqual(published.map(row => row.number), Array.from({ length: 50 }, (_, index) => index + 1));
  assert.deepEqual(published.filter(row => row.unit === 0).map(row => [row.number, row.page]), [[11, 2], [14, 3]]);
  assert.equal(chemistry2019.questions.length, 50);
  for (const [index, row] of published.entries()) {
    const held = row.unit === 0;
    assert.deepEqual(chemistry2019.questions[index], {
      number: row.number,
      unit: held ? heldLabel : chemistry2025.unitRegister[row.unit - 1],
      topic: held ? 'Primary unit unresolved' : 'Paper I question locator',
      review: 'provisional',
      locator: 'AL/2019/02/E-I (NEW), printed page ' + row.page + ', Q' + row.number,
      rationale: held
        ? 'Primary unit held for further review in the published editorial index.'
        : 'Primary unit from the published editorial index.',
    });
  }
});

test('held Chemistry items preserve the paper size without becoming practice or reviewed evidence', () => {
  observatory.validate(inventory);
  const filters = { subject: 'chemistry', medium: 'English', syllabus: chemistry2019.syllabus, from: 2019, to: 2019, reviewedOnly: false };
  const analysis = observatory.analyse(inventory, filters);
  assert.equal(analysis.papers.length, 1);
  assert.equal(analysis.expected, 50);
  assert.equal(analysis.total, 50);
  assert.equal(observatory.counts(chemistry2019).get(heldLabel), 2);
  assert.equal(analysis.coverage[0].complete, 0);

  const practice = observatory.packetInventory(inventory, filters);
  assert.equal(practice.questions.length, 48);
  assert.equal(practice.heldQuestions, 2);
  assert.ok(practice.questions.every(row => row.q.number !== 11 && row.q.number !== 14));

  assert.equal(observatory.analyse(inventory, { ...filters, reviewedOnly: true }).total, 0);
  assert.equal(chemistry2025.source.review, 'inherited');
  assert.equal(chemistry2025.questions.length, 50);
});
