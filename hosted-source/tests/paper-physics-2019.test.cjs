const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const assets = join(__dirname, '../public');
const readAsset = path => readFileSync(join(assets, path));
const physicsSource = readAsset('physics-intelligence/assets/physics-intelligence-data.json');
const physics = JSON.parse(physicsSource);
const context = { module: { exports: {} } };
vm.runInNewContext(readAsset('paper-analysis/model.js').toString('utf8'), context);
const observatory = context.module.exports;
const seed = JSON.parse(readAsset('paper-analysis/seed.json'));
const paper = seed.papers.find(item => item.id === 'inherited-physics-2019');
const paperIdentifier = 'AL/2019/01/E-I(NEW)';

test('the 2019 Physics sitting carries every published question number and primary unit exactly once', () => {
  const sourceHash = createHash('sha256').update(physicsSource).digest('hex');
  assert.equal(sourceHash, '0e8a0733aabe830b41cc3995926bcd246a39096d3c2f5949445729d0ce26eddc');
  const sameYearPapers = seed.papers.filter(item => item.subject === 'physics' && item.examYear === 2019);
  assert.deepEqual(sameYearPapers.map(item => item.id), ['inherited-physics-2019']);
  assert.equal(paper.sitting, 'National examination 2019 · ' + paperIdentifier);
  assert.equal(paper.medium, 'English');
  assert.equal(paper.syllabus, 'Source format era: current_2019_2025');
  assert.equal(paper.expectedQuestions, 50);
  assert.equal(paper.source.basis, 'question-records');
  assert.equal(paper.source.review, 'inherited');
  assert.equal(paper.source.locator, '/physics-intelligence/assets/physics-intelligence-data.json · currentFamilies, 2019 question references');
  assert.equal(paper.source.sha256, sourceHash);
  assert.deepEqual(paper.unitCounts, {});

  const expectedRows = physics.currentFamilies.flatMap(family => family.questionReferences.flatMap(reference => {
    const matched = /^2019 Q(\d+)$/.exec(reference);
    return matched ? [{ number: Number(matched[1]), unit: family.unit }] : [];
  })).sort((left, right) => left.number - right.number);
  assert.deepEqual(expectedRows.map(row => row.number), Array.from({ length: 50 }, (_, index) => index + 1));
  assert.equal(paper.questions.length, expectedRows.length);
  for (const [index, row] of expectedRows.entries()) {
    assert.deepEqual(paper.questions[index], {
      number: row.number,
      unit: row.unit,
      topic: 'Paper I question locator',
      review: 'inherited',
      locator: paperIdentifier + ', Paper I, Q' + row.number,
      rationale: 'Question number and primary unit inherited from the published Physics Intelligence inventory. Printed page not supplied.',
    });
  }
});

test('replacing the 2019 aggregate preserves the Physics heatmap and enables 50 inherited locator-only practice items', () => {
  observatory.validate(seed);
  const filters = {
    subject: 'physics',
    medium: 'English',
    syllabus: 'all',
    from: 1980,
    to: 2025,
    reviewedOnly: false,
  };
  const analysis = observatory.analyse(seed, filters);

  assert.equal(analysis.papers.length, 26);
  assert.equal(analysis.total, 1410);
  assert.equal(analysis.expected, 1410);
  assert.equal(analysis.reviewedQuestions, 0);
  assert.equal(analysis.papers.filter(item => item.source.basis === 'aggregate').length, 25);
  assert.deepEqual(paper.unitRegister, Object.keys(physics.byYear.find(row => row.year === 2019).units));
  for (const row of physics.byYear) {
    for (const [unit, { count }] of Object.entries(row.units)) {
      const unitCells = analysis.cells.find(cell => cell.unit === unit);
      const cell = unitCells.years.find(item => item.year === row.year);
      assert.equal(cell.count, count, row.year + ' / ' + unit);
      assert.equal(cell.denominator, row.questionCount, row.year + ' / ' + unit);
    }
  }
  assert.equal(analysis.cells[0].years.find(cell => cell.year === 1999).count, null);
  assert.equal(observatory.analyse(seed, { ...filters, reviewedOnly: true }).total, 0);

  const practice = observatory.packetInventory(seed, { ...filters, from: 2019, to: 2019 });
  assert.equal(practice.questions.length, 50);
  assert.equal(practice.aggregateQuestions, 0);
  assert.equal(practice.heldQuestions, 0);
  assert.ok(practice.questions.every(row => row.review === 'inherited'));
});
