import assert from 'node:assert/strict';
import test from 'node:test';
import {ankiText, readDeck, mergeDeck, schedule, schema, reviewQueue} from '../public/powerhouse/recall-model.mjs';

const today = '2026-12-31';
const card = {id: 'card-1', subject: 'physics', topic: 'Optics', prompt: 'Draw the first ray.',
  answer: 'Start a ray parallel to the principal axis.', reference: 'Notes p. 2',
  due: today, interval: 0, reviews: 0, lastRating: null};

test('Recall schedules each rating, including retry today and a year boundary', () => {
  assert.deepEqual(['again', 'hard', 'good', 'easy'].map(rating => schedule(card, rating, today).due),
    [today, '2027-01-01', '2027-01-02', '2027-01-04']);
  const reviewed = schedule({...card, interval: 100, reviews: 4}, 'easy', today);
  assert.equal(reviewed.interval, 180);
  assert.equal(reviewed.reviews, 5);
  assert.throws(() => schedule(reviewed, 'good', today), /already been scheduled/);
});

test('Recall filters by subject and due day, with overdue cards first', () => {
  const earlier = {...card, id: 'card-2', due: '2026-12-30'};
  const chemistry = {...earlier, id: 'card-3', subject: 'chemistry'};
  assert.deepEqual(reviewQueue([card, chemistry, earlier, schedule(card, 'good', today)], 'physics', today),
    [earlier, card]);
});

test('Recall merges identical cards and rejects conflicts or malformed backups', () => {
  const validated = readDeck({schema, cards: [card]});
  assert.deepEqual(mergeDeck(validated, validated), [card]);
  assert.throws(() => mergeDeck(validated, [schedule(card, 'good', today)]), /conflicts/);
  assert.throws(() => readDeck({schema, cards: [card, card]}), /duplicate/);
  assert.throws(() => readDeck({schema, cards: [{...card, due: '2026-02-31'}]}), /invalid/);
  assert.throws(() => readDeck({schema, cards: [{...card, answer: '    '}]}), /invalid/);
});

test('Anki export keeps card text and source references inside three safe fields', () => {
  const text = ankiText([{...card, prompt: 'A < B\nThen "x"\t?', answer: '<img src=x> & value', reference: 'Paper Q5'}]);
  const lines = text.trimEnd().split('\n');
  assert.deepEqual(lines.slice(0, 3), ['#separator:Tab', '#html:true', '#tags column:3']);
  assert.deepEqual(lines[3].split('\t'), [
    'Physics · Optics<br>A &lt; B<br>Then &quot;x&quot;&#9;?',
    '&lt;img src=x&gt; &amp; value<br><br>Paper Q5',
    'powerhouse::physics'
  ]);
});
