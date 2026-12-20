const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const asset = name => readFileSync(join(__dirname, '../public/paper-analysis', name), 'utf8');
const context = { module: { exports: {} } };
vm.runInNewContext(asset('model.js'), context);
const M = context.module.exports;
const papers = ['historical.json', 'seed.json'].flatMap(name => M.parse(asset(name)).papers);
const sitting = (subject, year) => papers.find(p => p.subject === subject && p.examYear === year);
const bundle = paper => ({ schema:M.SCHEMA, title:'Single sitting', notes:'', papers:[paper] });
const bands = (paper, unit) => structuredClone(M.positionBands(paper, unit).bands);
const select = (paper, options) => structuredClone(M.timedSelection(paper, options));

function partial(size = 10) {
  const q = (number, unit, review='reviewed') => ({
    number, unit, review, locator:'Page 2 Q' + number, topic:'Topic cue', rationale:'Answer cue'
  });
  const paper = {
    id:'partial', subject:'physics', examYear:1996, medium:'English',
    sitting:'Synthetic sitting', syllabus:'Fixture', expectedQuestions:size,
    source:{basis:'question-records', label:'Fixture', locator:'Fixture page 2', review:'provisional', sha256:''},
    unitCounts:{}, questions:[
      q(10, 'Mechanics'), q(1, 'Fields', 'inherited'), q(9, 'Mechanics', 'inherited'),
      q(7, 'Fields', 'provisional'), q(4, 'Boundary-review: disputed'), q(8, ' Unknown unit'),
      q(6, 'Mechanics')
    ].filter(row => size === null || row.number <= size)
  };
  return M.validate(bundle(paper)).papers[0];
}

function makePacket(paper, settings, numbers) {
  const {subject, medium, examYear} = paper;
  const filters = {subject, medium, from:examYear, to:examYear, syllabus:'all', reviewedOnly:false};
  const {unit=null, review='any', count} = settings;
  return M.practicePacket(bundle(paper), filters, {unit,review,count,minutes:10}, paper.id, numbers);
}

test('bands retain gaps and held positions in their original thirds, even with a named-unit filter', () => {
  const p = partial();
  const before = JSON.stringify(p);
  assert.deepEqual(bands(p, 'Mechanics'), [
    {key:'early', start:1, end:4, assigned:1, held:1, missing:2, matching:0},
    {key:'middle', start:5, end:7, assigned:2, held:0, missing:1, matching:1},
    {key:'late', start:8, end:10, assigned:2, held:1, missing:0, matching:2}
  ]);
  assert.ok(bands(p).every(b => b.assigned === b.matching));
  assert.ok(bands(p, 'Absent unit').every(b => b.matching === 0));
  assert.equal(JSON.stringify(p), before);
});

test('every supported length yields complete, balanced contiguous thirds with any extra slots first', () => {
  for (let size = 3; size <= 200; size++) {
    const p = partial(size);
    const result = bands(p);
    const lengths = result.map(b => b.end-b.start+1);
    assert.equal(result.length, 3);
    assert.equal(result[0].start, 1);
    assert.equal(result[0].end+1, result[1].start);
    assert.equal(result[1].end+1, result[2].start);
    assert.equal(result[2].end, size);
    assert.ok(lengths[0] >= lengths[1] && lengths[1] >= lengths[2] && lengths[0]-lengths[2] <= 1);
    result.forEach((b, i) => assert.equal(b.assigned+b.held+b.missing, lengths[i]));
  }
});

test('aggregate and undeclared lengths yield no bands, as do one- and two-question sittings', () => {
  const aggregate = sitting('physics', 2000);
  assert.equal(aggregate.source.basis, 'aggregate');
  for (const p of [aggregate, partial(null), partial(1), partial(2)]) {
    assert.deepEqual(bands(p), []);
  }
  assert.deepEqual(select(aggregate, {from:1,to:50,count:4}), {eligible:[], numbers:[]});
  assert.deepEqual(select(partial(2), {from:1,to:2,count:4}), {eligible:[1], numbers:[1]});
});

test('pages use zero-based offsets within the eligible references, without substitutions or cue fields', () => {
  const p = partial();
  const before = JSON.stringify(p);
  const options = Object.freeze({from:1,to:10,count:2});
  const eligible = [1,6,7,9,10];
  assert.deepEqual(select(p, options), {eligible, numbers:[1,6]});
  assert.deepEqual(select(p, {...options,offset:2}), {eligible, numbers:[7,9]});
  assert.deepEqual(select(p, {...options,offset:4}), {eligible, numbers:[10]});
  assert.deepEqual(select(p, {...options,offset:5}), {eligible, numbers:[]});
  assert.deepEqual(select(p, {...options,from:2,to:5}), {eligible:[], numbers:[]});
  assert.deepEqual(select(p, {...options,from:10,to:10}), {eligible:[10], numbers:[10]});
  assert.deepEqual(select(p, {...options,unit:'Missing unit'}), {eligible:[], numbers:[]});
  const result = M.timedSelection(p, options);
  result.numbers[0] = 999;
  assert.equal(result.eligible[0], 1);
  assert.equal(JSON.stringify(p), before);
});

test('effective question review never promotes a provisional or inherited source', () => {
  const p = partial();
  const options = {from:1,to:10,count:20};
  assert.deepEqual(select(p, {...options,review:'reviewed'}).eligible, []);
  assert.deepEqual(select(p, {...options,review:'provisional'}).eligible, [6,7,10]);
  assert.deepEqual(select(p, {...options,review:'inherited'}).eligible, [1,9]);
  const named = {...options,review:'provisional',unit:'Mechanics'};
  const {numbers} = select(p, named);
  assert.deepEqual(numbers, [6,10]);
  const packet = makePacket(p, named, numbers);
  assert.deepEqual(Array.from(packet.questions, q => q.number), [6,10]);
  assert.throws(() => makePacket(p, {...named,review:'reviewed'}, numbers), /outside/);
  p.source.review = 'inherited';
  assert.deepEqual(select(p, named).numbers, []);
  assert.deepEqual(select(p, {...named,review:'inherited'}).numbers, [6,9,10]);
});

test('selection rejects invalid bounds, limits, offsets, held settings and unsupported inputs without coercion', () => {
  const p = partial();
  const base = {from:1,to:10,count:2};
  for (const field of ['from','to','count','offset']) {
    for (const value of [null, false, -1, 1.25, NaN, Infinity, '2']) {
      assert.throws(() => M.timedSelection(p, {...base,[field]:value}));
    }
  }
  for (const change of [
    {from:0}, {from:undefined}, {from:9,to:8}, {to:11}, {to:undefined},
    {count:undefined}, {count:0}, {count:21}, {offset:201}, {review:'official'},
    {review:null}, {unit:' '}, {unit:42}, {unit:'uNclassified / boundary review'},
    {unit:'Unresolved issue'}, {unit:'boundary_review'}, {extra:true}
  ]) {
    assert.throws(() => M.timedSelection(p, {...base,...change}));
  }
  for (const invalid of [null, undefined, [], '1..10']) assert.throws(() => M.timedSelection(p, invalid));
  assert.throws(() => M.timedSelection(partial(null), {...base,to:201}));
  assert.deepEqual(select(partial(null), {...base,to:200,offset:200}).numbers, []);
});

test('an open-ended historical Chemistry reprint keeps original references and exact packet locators', () => {
  const p = sitting('chemistry', 1985);
  assert.equal(p.expectedQuestions, null);
  assert.deepEqual(bands(p), []);
  const options = {from:4,to:200,count:10,review:'reviewed'};
  const {numbers} = select(p, options);
  assert.deepEqual(numbers, [4,17]);
  const packet = makePacket(p, options, numbers);
  assert.deepEqual(Array.from(packet.questions, q => [q.paperId,q.number,q.questionLocator]),
    numbers.map(number => [p.id,number,p.questions.find(q => q.number === number).locator]));
});

test('real Physics 1999 uses 20-slot thirds and the selected late unit stays on the exact paper', () => {
  const p = sitting('physics', 1999);
  const unit = 'Oscillations and Waves';
  assert.deepEqual(bands(p,unit).map(b => [b.start,b.end,b.matching]), [[1,20,5],[21,40,2],[41,60,3]]);
  const options = {unit,review:'reviewed',from:41,to:60,count:2,offset:2};
  const choice = select(p,options);
  assert.deepEqual(choice, {eligible:[49,52,53],numbers:[53]});
  const packet = makePacket(p, options, choice.numbers);
  assert.deepEqual(Array.from(packet.questions, q => [q.paperId,q.number]), [[p.id,53]]);
});

test('Chemistry 1997 keeps the unobserved middle third empty and does not fill from the edges', () => {
  const p = sitting('chemistry',1997);
  assert.deepEqual(bands(p).map(b => [b.assigned,b.missing]), [[5,15],[0,20],[4,16]]);
  assert.deepEqual(select(p, {from:21,to:40,count:5}), {eligible:[], numbers:[]});
  assert.deepEqual(select(p, {from:41,to:60,count:5}).numbers, [57,58,59,60]);
});

test('the exported worksheet helper keeps every supplied locator line in an indented Markdown block', () => {
  const value = 'Original\r\n# heading\r<script>\u2028[link](url)\u2029Q3\ud800';
  assert.equal(M.worksheetBlock(value), '    Original\n    # heading\n    <script>\n    [link](url)\n    Q3\\uD800');
});

test('real 50-slot papers use 17/17/16 and all five held rows stay outside practice', () => {
  const biology = sitting('biology',2019);
  assert.deepEqual(bands(biology,'Microbiology').map(b => [b.start,b.end,b.held,b.matching]),
    [[1,17,0,0],[18,34,0,0],[35,50,1,4]]);
  assert.deepEqual(select(biology, {from:39,to:43,count:5}).numbers, [39,40,41,43]);
  assert.deepEqual(select(sitting('chemistry',2019), {from:10,to:15,count:10}).numbers, [10,12,13,15]);
  assert.deepEqual(select(sitting('chemistry',1999), {from:8,to:12,count:10}).numbers, [8,10,12]);
  assert.deepEqual(select(sitting('physics',2019), {from:1,to:50,count:20,review:'reviewed'}).numbers, []);
});

test('all bundled sittings paginate in original order and round-trip every eligible number through practicePacket', () => {
  let previous = 0, previousHeld = 0;
  let references = 0;
  let held = 0;
  for (const p of papers) {
    const original = Array.from(p.questions).sort((a,b) => a.number-b.number);
    const expected = original.filter(q => q.unit !== 'Unclassified / boundary review').map(q => q.number);
    const before = JSON.stringify(p);
    const options = {from:1,to:p.expectedQuestions ?? 200,count:7};
    const all = [];
    for (let offset = 0; offset <= expected.length; offset += options.count) {
      const page = select(p, {...options,offset});
      assert.deepEqual(page.eligible, expected, p.id);
      assert.deepEqual(page.numbers, expected.slice(offset,offset+options.count), p.id);
      if (page.numbers.length) {
        const packet = makePacket(p, options, page.numbers);
        all.push(...packet.questions.map(q => q.number));
      }
    }
    assert.deepEqual(all, expected, p.id);
    assert.equal(JSON.stringify(p), before);
    if(p.subject!=='biology'||p.examYear===2019){previous+=all.length;previousHeld+=original.length-expected.length;}
    references += all.length;
    held += original.length - expected.length;
  }
  assert.equal(previous, 686);
  assert.equal(previousHeld, 5);
  assert.equal(references, 894);
  assert.equal(held, 97);
});
