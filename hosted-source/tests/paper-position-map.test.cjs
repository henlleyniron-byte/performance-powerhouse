const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const asset = name => readFileSync(join(__dirname, '../public/paper-analysis', name), 'utf8');
const context = { module: { exports: {} } };
vm.runInNewContext(asset('model.js'), context);
const M = context.module.exports;
const seed = M.parse(asset('seed.json'));
const history = M.parse(asset('historical.json'));

function sample(expectedQuestions) {
  const question = (number, unit, review) => ({
    number, unit, review, locator: 'Page 2 Q' + number, topic: 'Topic cue', rationale: 'Answer cue'
  });
  const paper = {
    id: 'sample', subject: 'physics', medium: 'English', examYear: 1986,
    sitting: 'Synthetic sitting', syllabus: 'Test variant', expectedQuestions,
    source: { basis: 'question-records', label: 'Sample', locator: 'Paper page 2', review: 'provisional', sha256: '' },
    questions: [
      question(5, 'Mechanics', 'reviewed'),
      question(2, 'Boundary-review: disputed', 'provisional'),
      question(4, 'Fields', 'inherited')
    ],
    unitCounts: {}
  };
  return M.validate({schema:M.SCHEMA, title:'Sample dataset', notes:'', papers:[paper]}).papers[0];
}

test('position maps distinguish missing, held, selected and other references without exposing cues', () => {
  const paper = sample(6);
  const before = JSON.stringify(paper);
  const map = M.questionPositionMap(paper, 'Mechanics');
  assert.deepEqual(Array.from(map.positions, row => [row.number, row.state]), [
    [1,'missing'], [2,'held'], [3,'missing'], [4,'other'], [5,'match'], [6,'missing']
  ]);
  assert.deepEqual([map.expected, map.recorded, map.assigned, map.held, map.missing, map.matching], [6,3,2,1,3,1]);
  const gap = map.positions[0];
  assert.deepEqual([gap.unit, gap.locator, gap.effectiveReview], [null, null, null]);
  const match = map.positions[4];
  assert.deepEqual([match.unit, match.locator, match.effectiveReview], ['Mechanics','Page 2 Q5','provisional']);
  assert.equal(map.positions[3].effectiveReview, 'inherited');
  assert.equal(map.positions[1].locator, 'Page 2 Q2');
  assert.doesNotMatch(JSON.stringify(map), /Topic cue|Answer cue|rationale|topic/);
  assert.equal(JSON.stringify(paper), before);
  match.unit = 'Different';
  assert.equal(JSON.stringify(paper), before);
});

test('open-ended sittings expose supplied numbers only, even with leading and internal gaps', () => {
  const paper = sample(null);
  for (const unit of [undefined, '', 'Boundary-review: disputed']) {
    const map = M.questionPositionMap(paper, unit);
    assert.deepEqual(Array.from(map.positions, row => [row.number,row.state]), [[2,'held'],[4,'other'],[5,'other']]);
    assert.deepEqual([map.expected, map.recorded, map.missing, map.matching], [null,3,null,null]);
  }
  const reprint = history.papers.find(p => p.subject === 'chemistry' && p.examYear === 1985);
  const map = M.questionPositionMap(reprint);
  assert.equal(map.expected, null);
  assert.equal(map.missing, null);
  assert.deepEqual(Array.from(map.positions, row => row.number), Array.from(reprint.questions, q => q.number));
});

test('aggregate counts cannot become inferred question positions, even for a declared paper size', () => {
  const paper = seed.papers.find(p => p.source.basis === 'aggregate' && p.expectedQuestions === 60);
  const map = M.questionPositionMap(paper, Object.keys(paper.unitCounts)[0]);
  assert.equal(map.basis, 'aggregate');
  assert.equal(map.positions.length, 0);
  assert.deepEqual([map.expected,map.recorded,map.assigned,map.held,map.missing,map.matching], [60,0,null,null,null,null]);
});

test('the map respects the selected sitting and review filter, retaining held Biology and Chemistry positions', () => {
  const cases = [['biology',2019,[42]], ['chemistry',2019,[11,14]], ['chemistry',1999,[9,11]]];
  for (const [subject,year,held] of cases) {
    const data = year === 1999 ? history : seed;
    const filters = {subject, medium:'English', from:year, to:year, reviewedOnly:year === 1999};
    const [paper] = M.selected(data, filters);
    const map = M.questionPositionMap(paper, paper.questions[0].unit);
    assert.deepEqual(Array.from(map.positions.filter(row => row.state === 'held'), row => row.number), held);
    assert.equal(map.assigned + map.held, map.recorded);
    assert.equal(map.recorded, map.expected);
    assert.equal(map.missing, 0);
    assert.equal(map.matching, M.counts(paper).get(paper.questions[0].unit));
  }
  const [physics] = M.selected(history, {subject:'physics', medium:'English', from:1999, to:1999, reviewedOnly:true});
  const map = M.questionPositionMap(physics, 'Oscillations and Waves');
  assert.equal(map.positions.length, 60);
  const matches = map.positions.filter(row => row.state === 'match');
  assert.ok([6,8,49,52].every(number => matches.some(row => row.number === number)));
  assert.ok(matches.every(row => row.effectiveReview === 'reviewed'));
});
