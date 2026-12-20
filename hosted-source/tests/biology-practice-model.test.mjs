import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BIOLOGY_PRACTICE_SCHEMA,
  KINDS,
  SOURCE_TYPES,
  COMPLETIONS,
  ERROR_FAMILIES,
  createBlankRecord,
  validateRecord,
  summarise,
  parseUtcIso,
  validColomboDate,
  colomboDate,
  official2026Blocked,
  retestWindow,
  elapsedAttemptTime,
  measuredAttemptMinutes,
  quickRetestTimestamp,
  retestTimeChoices,
  reviewRevision,
} from '../app/biology-practice/model.mjs';

const NOW = '2026-11-29T10:00:00.000Z';

function record(patch = {}) {
  return {
    ...createBlankRecord(NOW),
    topic: 'Genetics',
    reference: 'Original practice label',
    ...patch,
  };
}

function envelope(id, value, revision = 1) {
  return { id, revision, record: value };
}

function issue(result, code) {
  return result.errors.some((item) => item.code === code);
}

test('exports a distinct, TypeScript-independent journal contract and blank form without seeded rows', () => {
  assert.equal(BIOLOGY_PRACTICE_SCHEMA, 'biology-practice-record-v1');
  assert.deepEqual(KINDS, ['essay', 'structured', 'mcq', 'preparation']);
  assert.deepEqual(SOURCE_TYPES, ['original', 'official', 'other']);
  assert.deepEqual(COMPLETIONS, ['unfinished', 'finished']);
  assert.ok(ERROR_FAMILIES.includes('other'));
  const blank = createBlankRecord(NOW);
  assert.equal(blank.attemptedAt, NOW);
  assert.equal(blank.kind, 'essay');
  assert.equal(blank.completion, 'unfinished');
  assert.equal(blank.attemptAnswer, '');
  assert.equal(blank.earned, '');
  assert.equal(blank.possible, '');
  assert.deepEqual(blank.errors, []);
  assert.equal(Object.hasOwn(blank, 'id'), false);
  assert.equal(Object.hasOwn(blank, 'revision'), false);
  const empty = summarise([], { now: NOW });
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.practiceCount, 0);
  assert.equal(empty.preparationCount, 0);
  assert.deepEqual(empty.attention, []);
});

test('trusted quick schedule keeps same-minute repair and exact 24-hour retest timestamps', () => {
  const attempt = '2026-11-28T09:03:17.305Z';
  const existingRepair = '2026-11-28T09:03:22.473Z';
  const draft = record({ ...createBlankRecord(attempt), topic: 'Genetics', reference: 'Original practice label' });
  const now = '2026-11-28T09:03:45.728Z';
  assert.equal(quickRetestTimestamp('repairAt', attempt, '', '2026-11-28T09:03:00.000Z'), '');
  const repair = quickRetestTimestamp('repairAt', draft.attemptedAt, draft.repairAt, now);
  assert.equal(repair, now);
  const choices = retestTimeChoices(repair, draft.attemptedAt, now);
  assert.deepEqual(choices, [
    { hours: 24, time: '2026-11-29T09:03:45.728Z' },
    { hours: 48, time: '2026-11-30T09:03:45.728Z' },
    { hours: 72, time: '2026-12-01T09:03:45.728Z' },
  ]);
  const previousChoice = retestTimeChoices(existingRepair, attempt, now)[0];
  assert.deepEqual(previousChoice, { hours: 24, time: '2026-11-29T09:03:22.473Z' });
  assert.equal(quickRetestTimestamp('retestedAt', attempt, existingRepair, '2026-11-29T09:03:22.472Z'), '');
  const retestedAt = quickRetestTimestamp('retestedAt', attempt, existingRepair, previousChoice.time);
  assert.equal(retestedAt, previousChoice.time);
  assert.deepEqual(validateRecord({
    ...draft, repairAt: existingRepair, retestDueAt: previousChoice.time, retestedAt, retestResult: 'Completed the retest.',
  }, retestedAt), { valid: true, errors: [] });
});

test('unfinished original essay work and answer drafts are valid without marks', () => {
  const draft = record({
    kind: 'essay',
    sourceType: 'original',
    completion: 'unfinished',
    attemptAnswer: 'A draft response still being written.',
  });
  assert.deepEqual(validateRecord(draft, NOW), { valid: true, errors: [] });
});

test('all supported kinds, sources, and completion values are explicit', () => {
  for (const kind of KINDS) {
    for (const sourceType of SOURCE_TYPES) {
      for (const completion of COMPLETIONS) {
        const item = record({ kind, sourceType, completion, paperYear: sourceType === 'official' ? '2019' : '' });
        assert.equal(validateRecord(item, NOW).valid, true, `${kind}/${sourceType}/${completion}`);
      }
    }
  }
});

test('record and nested error unknown fields fail closed without mutating source objects', () => {
  const input = record({ extra: 'preserve elsewhere' });
  const before = structuredClone(input);
  const result = validateRecord(input, NOW);
  assert.equal(result.valid, false);
  assert.ok(issue(result, 'unknown_field'));
  assert.deepEqual(input, before);
  const nested = record({ errors: [{ family: 'calculation', point: 'sign error', repaired: false, answer: 'not allowed' }] });
  assert.ok(validateRecord(nested, NOW).errors.some((item) => item.path === 'errors.0.answer' && item.code === 'unknown_field'));
});

test('error-family entries are capped without truncating or mutating the submitted record', () => {
  const one = { family: 'content-recall', point: 'named structure', repaired: false };
  const submitted = record({ errors: Array.from({ length: 101 }, () => ({ ...one })) });
  const result = validateRecord(submitted, NOW);
  assert.ok(result.errors.some((item) => item.path === 'errors' && item.code === 'too_many'));
  assert.equal(submitted.errors.length, 101);
});

test('missing required form keys are reported rather than silently defaulted', () => {
  const item = record();
  delete item.attemptAnswer;
  const result = validateRecord(item, NOW);
  assert.ok(result.errors.some((entry) => entry.path === 'attemptAnswer' && entry.code === 'missing_field'));
});

test('real UTC timestamps reject impossible dates, offsets, and normalized calendar values', () => {
  assert.notEqual(parseUtcIso('2024-02-29T00:00:00Z'), null);
  for (const value of [
    '2026-02-29T00:00:00Z',
    '2026-04-31T00:00:00Z',
    '2026-13-01T00:00:00Z',
    '2026-01-01T24:00:00Z',
    '2026-01-01T00:00:60Z',
    '2026-01-01T00:00:00+05:30',
    '2026-01-01',
    'bad',
  ]) assert.equal(parseUtcIso(value), null, value);
  assert.equal(validColomboDate('2024-02-29'), true);
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-01', 'bad']) {
    assert.equal(validColomboDate(value), false, value);
  }
  assert.throws(() => createBlankRecord('2026-02-29T00:00:00Z'), TypeError);
});

test('attempt, repair, and retest timestamps cannot be in the future', () => {
  assert.ok(issue(validateRecord(record({ attemptedAt: '2026-11-29T10:00:00.001Z' }), NOW), 'future_timestamp'));
  assert.ok(issue(validateRecord(record({ repairAt: '2026-11-29T10:00:00.001Z' }), NOW), 'future_timestamp'));
  assert.ok(issue(validateRecord(record({ retestedAt: '2026-11-29T10:00:00.001Z' }), NOW), 'future_timestamp'));
});

test('official 2026 material stays blocked by trusted Colombo date, regardless of backdated attempt time', () => {
  const official = record({ sourceType: 'official', paperYear: '2026', attemptedAt: '2026-01-01T00:00:00Z' });
  const lastSecond = '2027-06-30T18:29:59Z';
  const firstReleasedSecond = '2027-06-30T18:30:00Z';
  assert.equal(colomboDate(lastSecond), '2027-06-30');
  assert.equal(colomboDate(firstReleasedSecond), '2027-07-01');
  assert.equal(official2026Blocked(lastSecond), true);
  assert.equal(official2026Blocked(firstReleasedSecond), false);
  assert.ok(issue(validateRecord(official, lastSecond), 'official_2026_not_released'));
  assert.equal(validateRecord(official, firstReleasedSecond).valid, true);
  assert.ok(issue(validateRecord(official, undefined), 'trusted_time_required'));
  assert.ok(issue(validateRecord(record({ sourceType: 'official', paperYear: '' }), NOW), 'official_year_required'));
});

test('score fields preserve blank versus numeric zero and allow staged marking', () => {
  const waiting = record({ completion: 'finished', earned: '', possible: '12' });
  const partial = record({ completion: 'finished', earned: '0', possible: '' });
  const zero = record({ completion: 'finished', earned: '0', possible: '12' });
  assert.equal(validateRecord(waiting, NOW).valid, true);
  assert.equal(validateRecord(partial, NOW).valid, true);
  assert.equal(validateRecord(zero, NOW).valid, true);
  const summary = summarise([
    envelope('waiting', waiting),
    envelope('partial', partial),
    envelope('zero', zero),
  ], { now: NOW });
  assert.equal(summary.awaitingMarkCount, 1);
  assert.equal(summary.partialMarkCount, 1);
  assert.equal(summary.scoredCount, 1);
});

test('score ranges, mark decimals, paper years, and duration fractions validate precisely', () => {
  assert.equal(validateRecord(record({ completion: 'finished', earned: '0.5', possible: '1.5', durationMinutes: '2.25' }), NOW).valid, true);
  assert.ok(issue(validateRecord(record({ earned: '11', possible: '10' }), NOW), 'score_range'));
  assert.ok(issue(validateRecord(record({ possible: '0' }), NOW), 'positive'));
  assert.ok(issue(validateRecord(record({ durationMinutes: '0' }), NOW), 'positive'));
  assert.ok(issue(validateRecord(record({ durationMinutes: '-1' }), NOW), 'number'));
  assert.ok(issue(validateRecord(record({ paperYear: '26' }), NOW), 'year'));
  assert.ok(issue(validateRecord(record({ paperYear: '1899' }), NOW), 'year'));
});

test('preparation rows are valid but cannot carry marks', () => {
  const prep = record({ kind: 'preparation', reference: 'Prepare diagrams', completion: 'finished', durationMinutes: '15' });
  assert.equal(validateRecord(prep, NOW).valid, true);
  assert.ok(issue(validateRecord({ ...prep, earned: '1', possible: '1' }, NOW), 'preparation_score'));
});

test('Sri Lankan calendar helpers handle month rollover and the 24–72 hour retest window', () => {
  const bounds = retestWindow('2026-11-29T18:00:00Z');
  assert.equal(bounds.earliestAt, '2026-11-30T18:00:00.000Z');
  assert.equal(bounds.latestAt, '2026-12-02T18:00:00.000Z');
  assert.equal(bounds.earliestColomboDate, '2026-11-30');
  assert.equal(bounds.latestColomboDate, '2026-12-02');
  assert.throws(() => retestWindow('2026-02-29T00:00:00Z'), TypeError);
});

test('retest due timestamps are optional while staged, but constrained to 24–72 hours when entered', () => {
  const repairAt = '2026-11-28T10:00:00Z';
  const earliest = '2026-11-29T10:00:00Z';
  const latest = '2026-12-01T10:00:00Z';
  const attemptedAt = '2026-11-27T10:00:00Z';
  assert.equal(validateRecord(record({ attemptedAt, repairAt }), NOW).valid, true);
  assert.equal(validateRecord(record({ attemptedAt, repairAt, retestDueAt: earliest }), NOW).valid, true);
  assert.equal(validateRecord(record({ attemptedAt, repairAt, retestDueAt: latest }), NOW).valid, true);
  assert.ok(issue(validateRecord(record({ retestDueAt: earliest }), NOW), 'repair_required'));
  assert.ok(issue(validateRecord(record({ attemptedAt, repairAt, retestDueAt: '2026-11-29T09:59:59Z' }), NOW), 'retest_window'));
  assert.ok(issue(validateRecord(record({ attemptedAt, repairAt, retestDueAt: '2026-12-01T10:00:01Z' }), NOW), 'retest_window'));
  assert.ok(issue(validateRecord(record({ attemptedAt: '2026-11-29T11:00:00Z', repairAt }), NOW), 'repair_before_attempt'));
});

test('missed retest remains recordable after its due time', () => {
  const missed = record({
    completion: 'finished',
    attemptedAt: '2026-11-24T10:00:00Z',
    earned: '3',
    possible: '5',
    repairAt: '2026-11-25T10:00:00Z',
    retestDueAt: '2026-11-26T10:00:00Z',
    retestedAt: '2026-11-29T09:00:00Z',
    retestResult: 'Repeated the question later; still missed one causal link.',
  });
  assert.equal(validateRecord(missed, NOW).valid, true);
  const summary = summarise([envelope('late', missed)], { now: NOW });
  assert.equal(summary.retest.completedCount, 1);
  assert.equal(summary.retest.overdueCount, 0);
  assert.equal(summary.retest.draftCount, 0);
});

test('completed delayed retest requires repair and at least 24 elapsed hours; late completion remains valid', () => {
  const attemptedAt = '2026-11-24T10:00:00Z';
  const repairAt = '2026-11-25T10:00:00Z';
  const retestResult = 'Retest completed after a four-day delay.';
  assert.ok(issue(validateRecord(record({ attemptedAt, retestedAt: '2026-11-26T10:00:00Z', retestResult }), NOW), 'repair_required'));
  assert.ok(issue(validateRecord(record({ attemptedAt, repairAt, retestedAt: '2026-11-26T09:59:59Z', retestResult }), NOW), 'retest_too_early'));
  assert.equal(validateRecord(record({ attemptedAt, repairAt, retestedAt: '2026-11-29T10:00:00Z', retestResult }), NOW).valid, true);
});

test('a one-field retest result or timestamp stays visibly unfinished until both are saved', () => {
  const attemptedAt = '2026-11-24T10:00:00Z';
  const repairAt = '2026-11-25T10:00:00Z';
  const resultDraft = record({ attemptedAt, repairAt, retestResult: 'Draft result note.' });
  const timeDraft = record({ attemptedAt, repairAt, retestedAt: '2026-11-26T10:00:00Z' });
  for (const [id, row] of [['result-draft', resultDraft], ['time-draft', timeDraft]]) {
    assert.equal(validateRecord(row, NOW).valid, true);
    const summary = summarise([envelope(id, row)], { now: NOW });
    assert.equal(summary.retest.draftCount, 1);
    assert.equal(summary.retest.completedCount, 0);
    assert.equal(summary.attention[0].code, 'retest-draft');
  }
});

test('summary separates unfinished, awaiting-mark, partial, scored, preparation, and completed timed work', () => {
  const rows = [
    envelope('unfinished', record({ attemptAnswer: 'Still writing.' })),
    envelope('awaiting', record({ completion: 'finished', possible: '20' })),
    envelope('partial', record({ completion: 'finished', earned: '2' })),
    envelope('scored-timed', record({ completion: 'finished', earned: '0', possible: '20', durationMinutes: '0.75' })),
    envelope('prep', record({ kind: 'preparation', completion: 'finished', durationMinutes: '3' })),
  ];
  const summary = summarise(rows, { now: NOW });
  assert.equal(summary.totalCount, 5);
  assert.equal(summary.practiceCount, 4);
  assert.equal(summary.preparationCount, 1);
  assert.equal(summary.unfinishedCount, 1);
  assert.equal(summary.finishedCount, 3);
  assert.equal(summary.finishedPreparationCount, 1);
  assert.equal(summary.awaitingMarkCount, 1);
  assert.equal(summary.partialMarkCount, 1);
  assert.ok(summary.attention.some((item) => item.id === 'partial' && item.code === 'partial-mark'));
  assert.equal(summary.scoredCount, 1);
  assert.equal(summary.finishedTimedCount, 1);
});

test('error recurrence counts distinct stored records, not repeated points in one row or generic other labels', () => {
  const error = { family: 'concept-understanding', point: 'link cause to effect', repaired: false };
  const rows = [
    envelope('a', record({ errors: [error, { ...error, point: 'same family, another point' }, { family: 'other', point: 'misc', repaired: false }] })),
    envelope('b', record({ errors: [{ ...error, point: 'a second attempt' }] })),
    envelope('c', record()),
  ];
  const summary = summarise(rows, { now: NOW });
  assert.deepEqual(summary.recurringErrorFamilies, [{ family: 'concept-understanding', recordCount: 2, ids: ['a', 'b'] }]);
  const attention = summary.attention.find((item) => item.code === 'recurring-error-family');
  assert.equal(attention.family, 'concept-understanding');
  assert.deepEqual(attention.recordIds, ['a', 'b']);
});

test('exact recurring marking points normalize case/whitespace, dedupe within an attempt, and keep unrelated points separate', () => {
  const rows = [
    envelope('a', record({ errors: [
      { family: 'calculation', point: '  Correct   ratio\nwith units ', repaired: false },
      { family: 'calculation', point: 'correct ratio with units', repaired: true },
      { family: 'concept-understanding', point: 'Correct ratio with units', repaired: false },
    ] })),
    envelope('b', record({ errors: [
      { family: 'calculation', point: 'correct RATIO with units  ', repaired: false },
      { family: 'calculation', point: 'a related but different point', repaired: false },
    ] })),
    envelope('c', record({ errors: [
      { family: 'calculation', point: 'Correct ratio with units, then state the condition', repaired: false },
    ] })),
  ];
  const summary = summarise(rows, { now: NOW });
  assert.deepEqual(summary.recurringMarkingPoints, [{
    family: 'calculation',
    point: 'Correct ratio with units',
    recordCount: 2,
    ids: ['a', 'b'],
  }]);
  assert.equal(summary.recurringErrorFamilies.find((item) => item.family === 'calculation').recordCount, 3);
});

test('retest and study attention priorities are explicit and overdue retests lead', () => {
  const attemptedAt = '2026-11-26T10:00:00Z';
  const rows = [
    envelope('unfinished', record()),
    envelope('awaiting', record({ completion: 'finished' })),
    envelope('due-now', record({ attemptedAt, completion: 'finished', earned: '2', possible: '5', repairAt: '2026-11-28T10:00:00Z', retestDueAt: NOW })),
    envelope('overdue', record({ attemptedAt, completion: 'finished', earned: '2', possible: '5', repairAt: '2026-11-27T10:00:00Z', retestDueAt: '2026-11-28T10:00:00Z' })),
  ];
  const summary = summarise(rows, { now: NOW });
  assert.equal(summary.retest.scheduledCount, 2);
  assert.equal(summary.retest.dueCount, 2);
  assert.equal(summary.retest.overdueCount, 1);
  assert.deepEqual(summary.attention.slice(0, 4).map(({ id, code, priority }) => [id, code, priority]), [
    ['overdue', 'retest-overdue', 1],
    ['due-now', 'retest-due', 2],
    ['awaiting', 'awaiting-mark', 5],
    ['unfinished', 'unfinished-attempt', 7],
  ]);
});

test('repairs with no scheduled/completed retest surface a next action', () => {
  const repaired = record({
    attemptedAt: '2026-11-27T10:00:00Z',
    errors: [{ family: 'concept-understanding', point: 'repaired causal link', repaired: true }],
  });
  const summary = summarise([envelope('repaired', repaired)], { now: NOW });
  assert.equal(summary.retest.unscheduledCount, 1);
  assert.ok(summary.attention.some((item) => item.id === 'repaired' && item.code === 'retest-unscheduled'));
});

test('topic/date filters use inclusive Sri Lankan calendar days', () => {
  const rows = [
    envelope('before-midnight', record({ attemptedAt: '2026-10-07T18:29:59Z', topic: 'Cells' })),
    envelope('after-midnight', record({ attemptedAt: '2026-10-07T18:30:00Z', topic: 'Cells' })),
    envelope('other-topic', record({ attemptedAt: '2026-10-08T10:00:00Z', topic: 'Genetics' })),
  ];
  const summary = summarise(rows, { now: NOW, topic: 'Cells', from: '2026-10-08', to: '2026-10-08' });
  assert.equal(summary.totalCount, 1);
  assert.equal(summary.unfinishedCount, 1);
  assert.throws(() => summarise(rows, { now: NOW, from: '2026-02-29' }), RangeError);
  assert.throws(() => summarise(rows, { now: NOW, from: '2026-10-09', to: '2026-10-08' }), RangeError);
});

test('duplicate ids and invalid storage envelopes are surfaced instead of merged or silently counted', () => {
  const duplicated = [
    envelope('same', record()),
    envelope('same', record({ topic: 'Other' }), 2),
    { id: '', revision: 0, record: record(), hidden: true },
  ];
  const summary = summarise(duplicated, { now: NOW });
  assert.equal(summary.totalCount, 0);
  assert.equal(summary.invalidRecords.length, 3);
  assert.ok(summary.invalidRecords.some(({ errors }) => errors.some((item) => item.code === 'duplicate_id')));
  assert.ok(summary.invalidRecords.some(({ errors }) => errors.some((item) => item.code === 'unknown_field')));
});

test('summary rejects invalid authority context and unsupported input shapes', () => {
  assert.throws(() => summarise([], {}), TypeError);
  assert.throws(() => summarise({}, { now: NOW }), TypeError);
  assert.throws(() => summarise([], { now: NOW, topic: 4 }), TypeError);
});

test('timed practice adds separate running intervals and ignores elapsed wall time while paused', () => {
  const first = { startedAt: 0, elapsedMs: 0 };
  const paused = { startedAt: null, elapsedMs: elapsedAttemptTime(first, 60_000) };
  assert.equal(elapsedAttemptTime(paused, 600_000), 60_000);
  const resumed = { ...paused, startedAt: 600_000 };
  assert.equal(measuredAttemptMinutes(elapsedAttemptTime(resumed, 630_000)), '1.5');
  assert.equal(measuredAttemptMinutes(elapsedAttemptTime(resumed, 599_000)), '1.0');
  assert.equal(measuredAttemptMinutes(0), '');
});

test('retest choices use the existing elapsed-hour window and never invent a repair timestamp', () => {
  const attemptedAt = '2026-11-27T18:29:00.000Z';
  const repairAt = '2026-11-27T18:31:00.000Z';
  const { earliestAt, latestAt } = retestWindow(repairAt);
  const choices = retestTimeChoices(repairAt, attemptedAt, NOW);
  assert.deepEqual(choices, [
    { hours: 24, time: earliestAt },
    { hours: 48, time: '2026-11-29T18:31:00.000Z' },
    { hours: 72, time: latestAt },
  ]);
  assert.equal(colomboDate(choices[0].time), '2026-11-29');
  for (const choice of choices) {
    assert.equal(validateRecord(record({ attemptedAt, repairAt, retestDueAt: choice.time }), NOW).valid, true);
  }
  assert.deepEqual(retestTimeChoices('', attemptedAt, NOW), []);
  assert.deepEqual(retestTimeChoices(repairAt, '', NOW), []);
  assert.deepEqual(retestTimeChoices(repairAt, '2026-11-27T18:32:00.000Z', NOW), []);
  assert.deepEqual(retestTimeChoices('2026-11-29T10:01:00.000Z', attemptedAt, NOW), []);
});

test('a private revision comparison combines non-overlapping edits without changing either record', () => {
  const original = record();
  const draft = { ...original, firstLostMark: 'First missed marking point' };
  const saved = { ...original, earned: '0', possible: '3' };
  const comparison = reviewRevision(original, draft, saved);
  assert.deepEqual(comparison.conflicts, []);
  assert.deepEqual(comparison.savedFields, ['earned', 'possible']);
  assert.deepEqual(comparison.record, { ...saved, firstLostMark: draft.firstLostMark });
  assert.equal(draft.earned, '');
  assert.equal(saved.firstLostMark, '');
});

test('overlapping marks and diagnoses need explicit resolution and keep blank values distinct', () => {
  const issue = { family: 'terminology', point: 'Use the exact term', repaired: false };
  const original = record({ earned: '1', errors: [issue] });
  const draft = record({ earned: '', errors: [{ ...issue, repaired: true }] });
  const saved = record({ earned: '0', errors: [{ ...issue, point: 'State direction' }] });
  const comparison = reviewRevision(original, draft, saved);
  assert.deepEqual(comparison.conflicts.map(({ key }) => key), ['earned', 'errors']);
  assert.equal(comparison.conflicts[0].mine, '');
  assert.equal(comparison.conflicts[0].saved, '0');
  assert.deepEqual(comparison.record.errors, draft.errors);
  comparison.record.errors[0].point = 'Edited after review';
  assert.equal(draft.errors[0].point, 'Use the exact term');
});

test('no original base means every differing value is a choice, including an acknowledged-as-identical retry', () => {
  const draft = record({ earned: '0' });
  const saved = record({ earned: '0', firstLostMark: 'Saved explanation' });
  assert.deepEqual(reviewRevision(null, draft, saved), {
    record: draft,
    conflicts: [{ key: 'firstLostMark', mine: '', saved: 'Saved explanation' }],
    savedFields: [],
  });
  assert.deepEqual(reviewRevision(null, saved, saved).conflicts, []);
});
