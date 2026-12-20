const HOUR_MS = 60 * 60 * 1000;
const COLOMBO_ZONE = 'Asia/Colombo';
const RELEASE_DATE_COLOMBO = '2027-07-01';
const MAX_ERRORS_PER_RECORD = 100;

export const BIOLOGY_PRACTICE_SCHEMA = 'biology-practice-record-v1';
export const KINDS = Object.freeze(['essay', 'structured', 'mcq', 'preparation']);
export const SOURCE_TYPES = Object.freeze(['original', 'official', 'other']);
export const COMPLETIONS = Object.freeze(['unfinished', 'finished']);
export const ERROR_FAMILIES = Object.freeze([
  'content-recall',
  'concept-understanding',
  'question-reading',
  'application',
  'method-selection',
  'calculation',
  'units-and-significant-figures',
  'terminology',
  'diagram-or-graph',
  'experimental-reasoning',
  'time-management',
  'exam-technique',
  'other',
]);

const RECORD_KEYS = Object.freeze([
  'kind', 'sourceType', 'paperYear', 'topic', 'reference', 'attemptedAt',
  'durationMinutes', 'completion', 'earned', 'possible', 'errors',
  'firstLostMark', 'attemptAnswer', 'rewrite', 'transferQuestion',
  'transferAnswer', 'repairAt', 'retestDueAt', 'retestedAt', 'retestResult',
]);
const RECORD_KEY_SET = new Set(RECORD_KEYS);
const ERROR_KEYS = new Set(['family', 'point', 'repaired']);
const ATTENTION_ORDER = Object.freeze({
  'retest-overdue': 1,
  'retest-due': 2,
  'retest-draft': 3,
  'retest-unscheduled': 4,
  'awaiting-mark': 5,
  'partial-mark': 6,
  'unfinished-attempt': 7,
  'recurring-error-family': 8,
});

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function validColomboDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

/** Return epoch milliseconds only for real UTC ISO timestamps, else null. */
export function parseUtcIso(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fractionText = ''] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (!validColomboDate(`${yearText}-${monthText}-${dayText}`)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  const millisecond = Number(fractionText.padEnd(3, '0') || 0);
  const time = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const parsed = new Date(time);
  // Date.UTC treats years 0-99 specially. Check all fields rather than accept
  // that adjustment as a valid timestamp.
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day || parsed.getUTCHours() !== hour ||
      parsed.getUTCMinutes() !== minute || parsed.getUTCSeconds() !== second ||
      parsed.getUTCMilliseconds() !== millisecond) return null;
  return time;
}

function epochFromNow(now) {
  if (now instanceof Date) {
    const time = now.getTime();
    return Number.isFinite(time) ? time : null;
  }
  return parseUtcIso(now);
}

function requireNow(now, name = 'now') {
  const time = epochFromNow(now);
  if (time === null) throw new TypeError(`${name} must be a valid Date or strict UTC ISO timestamp`);
  return time;
}

function utcIso(value) {
  return new Date(value).toISOString();
}

/** Convert an absolute instant to a calendar date in Sri Lanka. */
export function colomboDate(value) {
  const time = value instanceof Date ? value.getTime() : parseUtcIso(value);
  if (!Number.isFinite(time)) throw new TypeError('value must be a valid Date or strict UTC ISO timestamp');
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(time));
  const fields = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map(({ type, value: partValue }) => [type, partValue]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

/** True while an official 2026 paper must remain blocked by Colombo date. */
export function official2026Blocked(now) {
  return colomboDate(utcIso(requireNow(now))) < RELEASE_DATE_COLOMBO;
}

/** Inclusive 24–72 elapsed-hour retest bounds after a repair timestamp. */
export function retestWindow(repairAt) {
  const repairTime = parseUtcIso(repairAt);
  if (repairTime === null) throw new TypeError('repairAt must be a strict UTC ISO timestamp');
  const earliestAt = utcIso(repairTime + 24 * HOUR_MS);
  const latestAt = utcIso(repairTime + 72 * HOUR_MS);
  return Object.freeze({
    earliestAt,
    latestAt,
    earliestColomboDate: colomboDate(earliestAt),
    latestColomboDate: colomboDate(latestAt),
  });
}

/** Prepare a draft from two revisions of the same record without writing either. */
export function reviewRevision(base, draft, saved) {
  const record = structuredClone(draft);
  const conflicts = [];
  const savedFields = [];
  const same = (a, b) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
    return a.length === b.length && a.every((item, index) =>
      item.family === b[index].family && item.point === b[index].point && item.repaired === b[index].repaired);
  };
  for (const key of RECORD_KEYS) {
    const mine = draft[key];
    const theirs = saved[key];
    if (same(mine, theirs)) continue;
    if (base && same(mine, base[key])) {
      record[key] = structuredClone(theirs);
      savedFields.push(key);
    } else if (!base || !same(theirs, base[key])) {
      conflicts.push({ key, mine: structuredClone(mine), saved: structuredClone(theirs) });
    }
  }
  return { record, conflicts, savedFields };
}

export function elapsedAttemptTime({ startedAt, elapsedMs }, now) {
  return elapsedMs + (startedAt === null ? 0 : Math.max(0, now - startedAt));
}

export function measuredAttemptMinutes(elapsedMs) {
  const minutes = Math.round(elapsedMs / 6000) / 10;
  return minutes > 0 ? minutes.toFixed(1) : '';
}

/** Keep the trusted instant intact for draft repair and delayed-retest actions. */
export function quickRetestTimestamp(action, attemptedAt, repairAt, now) {
  const attempt = parseUtcIso(attemptedAt);
  const current = parseUtcIso(now);
  if (attempt === null || current === null || current < attempt) return '';
  if (action === 'repairAt') return now;
  if (action !== 'retestedAt') return '';
  const repair = parseUtcIso(repairAt);
  return repair !== null && repair >= attempt && current - repair >= 24 * HOUR_MS ? now : '';
}

export function retestTimeChoices(repairAt, attemptedAt, now) {
  const repair = parseUtcIso(repairAt);
  const attempt = parseUtcIso(attemptedAt);
  const trustedNow = parseUtcIso(now);
  if (repair === null || attempt === null || trustedNow === null || repair < attempt || repair > trustedNow) return [];
  const { earliestAt, latestAt } = retestWindow(repairAt);
  return [
    { hours: 24, time: earliestAt },
    { hours: 48, time: utcIso(repair + 48 * HOUR_MS) },
    { hours: 72, time: latestAt },
  ];
}

export function createBlankRecord(now) {
  const attemptedAt = utcIso(requireNow(now));
  return {
    kind: 'essay',
    sourceType: 'original',
    paperYear: '',
    topic: '',
    reference: '',
    attemptedAt,
    durationMinutes: '',
    completion: 'unfinished',
    earned: '',
    possible: '',
    errors: [],
    firstLostMark: '',
    attemptAnswer: '',
    rewrite: '',
    transferQuestion: '',
    transferAnswer: '',
    repairAt: '',
    retestDueAt: '',
    retestedAt: '',
    retestResult: '',
  };
}

function error(errors, path, code, message) {
  errors.push({ path, code, message });
}

function checkText(record, key, errors, { required = false, max = 4000 } = {}) {
  const value = record[key];
  if (typeof value !== 'string') {
    error(errors, key, 'type', 'Must be text.');
    return;
  }
  if (required && value.trim() === '') error(errors, key, 'required', 'This field is required.');
  if (value.length > max) error(errors, key, 'too_long', `Must be at most ${max} characters.`);
}

function checkOptionalTimestamp(record, key, errors, nowTime, { allowFuture = false } = {}) {
  const value = record[key];
  if (typeof value !== 'string') {
    error(errors, key, 'type', 'Must be an empty string or strict UTC ISO timestamp.');
    return null;
  }
  if (value === '') return null;
  const time = parseUtcIso(value);
  if (time === null) {
    error(errors, key, 'timestamp', 'Must be a real UTC ISO timestamp.');
    return null;
  }
  if (!allowFuture && time > nowTime) error(errors, key, 'future_timestamp', 'Cannot be later than the trusted current time.');
  return time;
}

function checkNumericString(record, key, errors, { positive = false } = {}) {
  const value = record[key];
  if (typeof value !== 'string') {
    error(errors, key, 'type', 'Must be an empty string or a numeric string.');
    return null;
  }
  if (value === '') return null;
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    error(errors, key, 'number', 'Use digits and an optional decimal point, without rounding or separators.');
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number) || (positive && number <= 0)) {
    error(errors, key, positive ? 'positive' : 'number', positive ? 'Must be greater than zero.' : 'Must be a finite non-negative number.');
    return null;
  }
  return number;
}

export function validateRecord(record, now) {
  const errors = [];
  const nowTime = epochFromNow(now);
  if (nowTime === null) error(errors, '$', 'trusted_time_required', 'Pass a trusted server time as a Date or strict UTC ISO timestamp.');
  if (!isPlainObject(record)) {
    error(errors, '$', 'record_type', 'Record must be a plain object.');
    return { valid: false, errors };
  }

  for (const key of Object.keys(record)) {
    if (!RECORD_KEY_SET.has(key)) error(errors, key, 'unknown_field', 'Unknown fields are rejected; preserve the source and review this schema.');
  }
  for (const key of RECORD_KEYS) {
    if (!Object.hasOwn(record, key)) error(errors, key, 'missing_field', 'Required record field is missing.');
  }

  if (!KINDS.includes(record.kind)) error(errors, 'kind', 'choice', 'Choose a supported record kind.');
  if (!SOURCE_TYPES.includes(record.sourceType)) error(errors, 'sourceType', 'choice', 'Choose a supported source type.');
  if (!COMPLETIONS.includes(record.completion)) error(errors, 'completion', 'choice', 'Choose unfinished or finished.');

  if (typeof record.paperYear !== 'string' || (record.paperYear !== '' &&
      (!/^\d{4}$/.test(record.paperYear) || Number(record.paperYear) < 1900 || Number(record.paperYear) > 2100))) {
    error(errors, 'paperYear', 'year', 'Use an empty value or a four-digit year string.');
  }
  if (record.sourceType === 'official' && record.paperYear === '') {
    error(errors, 'paperYear', 'official_year_required', 'An official paper must include its year so release limits cannot be bypassed.');
  }
  checkText(record, 'topic', errors, { required: true, max: 160 });
  checkText(record, 'reference', errors, { required: true, max: 240 });
  checkText(record, 'firstLostMark', errors, { max: 4000 });
  checkText(record, 'attemptAnswer', errors, { max: 30000 });
  checkText(record, 'rewrite', errors, { max: 12000 });
  checkText(record, 'transferQuestion', errors, { max: 12000 });
  checkText(record, 'transferAnswer', errors, { max: 12000 });
  checkText(record, 'retestResult', errors, { max: 12000 });

  const attemptedAt = typeof record.attemptedAt === 'string' ? parseUtcIso(record.attemptedAt) : null;
  if (attemptedAt === null) error(errors, 'attemptedAt', 'timestamp', 'Use a real UTC ISO timestamp.');
  else if (nowTime !== null && attemptedAt > nowTime) error(errors, 'attemptedAt', 'future_timestamp', 'Attempt time cannot be later than trusted server time.');

  checkNumericString(record, 'durationMinutes', errors, { positive: true });
  const earned = checkNumericString(record, 'earned', errors);
  const possible = checkNumericString(record, 'possible', errors, { positive: record.possible !== '' });
  if (earned !== null && possible !== null && earned > possible) {
    error(errors, 'earned', 'score_range', 'Earned marks cannot exceed possible marks.');
  }
  // A duration of zero is not meaningful. Empty duration remains valid for an
  // unfinished or un-timed record; fractional minutes remain valid.
  if (record.kind === 'preparation' && (record.earned !== '' || record.possible !== '')) {
    error(errors, 'earned', 'preparation_score', 'Preparation records are tracked separately and do not carry marks.');
  }

  if (!Array.isArray(record.errors)) {
    error(errors, 'errors', 'type', 'Errors must be an array.');
  } else {
    if (record.errors.length > MAX_ERRORS_PER_RECORD) {
      error(errors, 'errors', 'too_many', `Use at most ${MAX_ERRORS_PER_RECORD} error entries per record.`);
    }
    for (let index = 0; index < Math.min(record.errors.length, MAX_ERRORS_PER_RECORD); index += 1) {
      const item = record.errors[index];
      const path = `errors.${index}`;
      if (!isPlainObject(item)) {
        error(errors, path, 'type', 'Each error must be a plain object.');
        continue;
      }
      for (const key of Object.keys(item)) {
        if (!ERROR_KEYS.has(key)) error(errors, `${path}.${key}`, 'unknown_field', 'Unknown error fields are rejected.');
      }
      for (const key of ERROR_KEYS) {
        if (!Object.hasOwn(item, key)) error(errors, `${path}.${key}`, 'missing_field', 'Error field is missing.');
      }
      if (!ERROR_FAMILIES.includes(item.family)) error(errors, `${path}.family`, 'choice', 'Choose a supported error family.');
      if (typeof item.point !== 'string' || item.point.trim() === '') error(errors, `${path}.point`, 'required', 'Describe the missed point briefly.');
      else if (item.point.length > 1000) error(errors, `${path}.point`, 'too_long', 'Must be at most 1000 characters.');
      if (typeof item.repaired !== 'boolean') error(errors, `${path}.repaired`, 'type', 'Repaired must be true or false.');
    }
  }

  const repairAt = checkOptionalTimestamp(record, 'repairAt', errors, nowTime ?? Number.POSITIVE_INFINITY);
  const retestDueAt = checkOptionalTimestamp(record, 'retestDueAt', errors, nowTime ?? Number.POSITIVE_INFINITY, { allowFuture: true });
  const retestedAt = checkOptionalTimestamp(record, 'retestedAt', errors, nowTime ?? Number.POSITIVE_INFINITY);
  if (repairAt !== null && attemptedAt !== null && repairAt < attemptedAt) {
    error(errors, 'repairAt', 'repair_before_attempt', 'Repair time cannot predate this attempt.');
  }
  if (retestDueAt !== null) {
    if (repairAt === null) error(errors, 'retestDueAt', 'repair_required', 'Record the repair time before scheduling its retest.');
    else {
      const earliest = repairAt + 24 * HOUR_MS;
      const latest = repairAt + 72 * HOUR_MS;
      if (retestDueAt < earliest || retestDueAt > latest) {
        error(errors, 'retestDueAt', 'retest_window', 'Schedule the retest from 24 through 72 hours after repair.');
      }
    }
  }
  if (retestedAt !== null) {
    if (repairAt === null) error(errors, 'retestedAt', 'repair_required', 'Record the repair time before completing a delayed retest.');
    else if (retestedAt < repairAt + 24 * HOUR_MS) {
      error(errors, 'retestedAt', 'retest_too_early', 'A delayed retest must be at least 24 hours after repair.');
    }
  }

  if (record.sourceType === 'official' && record.paperYear === '2026' && nowTime !== null && official2026Blocked(utcIso(nowTime))) {
    error(errors, 'paperYear', 'official_2026_not_released', 'Official 2026 paper content remains unavailable until 1 July 2027 in Sri Lanka.');
  }

  return { valid: errors.length === 0, errors };
}

function emptyCounts() {
  return {
    totalCount: 0,
    practiceCount: 0,
    preparationCount: 0,
    unfinishedCount: 0,
    finishedCount: 0,
    finishedPreparationCount: 0,
    awaitingMarkCount: 0,
    partialMarkCount: 0,
    scoredCount: 0,
    finishedTimedCount: 0,
    retest: { unscheduledCount: 0, scheduledCount: 0, dueCount: 0, overdueCount: 0, completedCount: 0, draftCount: 0 },
    recurringErrorFamilies: [],
    recurringMarkingPoints: [],
    attention: [],
    invalidRecords: [],
  };
}

function envelopeError(entry, index) {
  const errors = [];
  if (!isPlainObject(entry)) return [{ path: `$[${index}]`, code: 'envelope_type', message: 'Stored row must be a plain object.' }];
  const allowed = new Set(['id', 'revision', 'record']);
  for (const key of Object.keys(entry)) {
    if (!allowed.has(key)) error(errors, `$[${index}].${key}`, 'unknown_field', 'Unknown storage-envelope field.');
  }
  if (typeof entry.id !== 'string' || entry.id.trim() === '' || entry.id.length > 128) error(errors, `$[${index}].id`, 'id', 'Stored row needs a non-empty id of at most 128 characters.');
  if (!Number.isSafeInteger(entry.revision) || entry.revision < 1) error(errors, `$[${index}].revision`, 'revision', 'Revision must be a positive safe integer.');
  if (!Object.hasOwn(entry, 'record')) error(errors, `$[${index}].record`, 'missing_field', 'Stored row record is missing.');
  return errors;
}

function validateDateFilter(value, name) {
  if (value === undefined || value === '') return '';
  if (!validColomboDate(value)) throw new RangeError(`${name} must be a real YYYY-MM-DD Colombo date`);
  return value;
}

function summaryState(record) {
  if (record.kind === 'preparation') return 'preparation';
  if (record.completion === 'unfinished') return 'unfinished';
  if (record.earned === '') return 'awaitingMark';
  if (record.earned !== '' && record.possible !== '') return 'scored';
  return 'partialMark';
}

/** Summarise storage envelopes without mutating or repairing any saved data. */
export function summarise(records, { now, topic, from, to } = {}) {
  if (!Array.isArray(records)) throw new TypeError('records must be an array of storage envelopes');
  const nowTime = requireNow(now);
  const fromDate = validateDateFilter(from, 'from');
  const toDate = validateDateFilter(to, 'to');
  if (fromDate && toDate && fromDate > toDate) throw new RangeError('from must not be after to');
  if (topic !== undefined && typeof topic !== 'string') throw new TypeError('topic filter must be a string');

  const result = emptyCounts();
  const validRows = [];
  const idCounts = new Map();
  for (const entry of records) {
    if (isPlainObject(entry) && typeof entry.id === 'string' && entry.id.trim() !== '') {
      idCounts.set(entry.id, (idCounts.get(entry.id) ?? 0) + 1);
    }
  }

  for (let index = 0; index < records.length; index += 1) {
    const entry = records[index];
    const errors = envelopeError(entry, index);
    if (isPlainObject(entry) && typeof entry.id === 'string' && idCounts.get(entry.id) > 1) {
      error(errors, `$[${index}].id`, 'duplicate_id', 'Duplicate ids are not treated as distinct records.');
    }
    if (isPlainObject(entry) && Object.hasOwn(entry, 'record')) {
      errors.push(...validateRecord(entry.record, now).errors.map((item) => ({ ...item, path: `$[${index}].record.${item.path}` })));
    }
    if (errors.length) {
      result.invalidRecords.push({ id: isPlainObject(entry) && typeof entry.id === 'string' ? entry.id : '', errors });
      continue;
    }
    const date = colomboDate(entry.record.attemptedAt);
    if (topic !== undefined && topic !== '' && entry.record.topic !== topic) continue;
    if (fromDate && date < fromDate) continue;
    if (toDate && date > toDate) continue;
    validRows.push(entry);
  }

  result.totalCount = validRows.length;
  const recurrence = new Map();
  const markingPointRecurrence = new Map();
  const pendingAttention = [];
  for (const { id, record } of validRows) {
    if (record.kind === 'preparation') {
      result.preparationCount += 1;
      if (record.completion === 'finished') result.finishedPreparationCount += 1;
      continue;
    }

    result.practiceCount += 1;
    const state = summaryState(record);
    if (state === 'unfinished') {
      result.unfinishedCount += 1;
      pendingAttention.push({ id, priority: ATTENTION_ORDER['unfinished-attempt'], code: 'unfinished-attempt', dueAt: '', topic: record.topic, kind: record.kind, reference: record.reference });
    } else {
      result.finishedCount += 1;
      if (record.durationMinutes !== '') result.finishedTimedCount += 1;
      if (state === 'awaitingMark') {
        result.awaitingMarkCount += 1;
        pendingAttention.push({ id, priority: ATTENTION_ORDER['awaiting-mark'], code: 'awaiting-mark', dueAt: '', topic: record.topic, kind: record.kind, reference: record.reference });
      } else if (state === 'partialMark') {
        result.partialMarkCount += 1;
        pendingAttention.push({ id, priority: ATTENTION_ORDER['partial-mark'], code: 'partial-mark', dueAt: '', topic: record.topic, kind: record.kind, reference: record.reference });
      } else result.scoredCount += 1;
    }

    const hasRetestDraft = (record.retestedAt !== '') !== (record.retestResult.trim() !== '');
    const retestComplete = record.retestedAt !== '' && record.retestResult.trim() !== '';
    const hasRepair = record.repairAt !== '' || record.errors.some((item) => item.repaired);
    if (record.retestDueAt !== '' && !retestComplete) result.retest.scheduledCount += 1;
    if (retestComplete) {
      result.retest.completedCount += 1;
    } else if (hasRetestDraft) {
      result.retest.draftCount += 1;
      pendingAttention.push({ id, priority: ATTENTION_ORDER['retest-draft'], code: 'retest-draft', dueAt: record.retestDueAt, topic: record.topic, kind: record.kind, reference: record.reference });
    } else if (record.retestDueAt !== '') {
      const dueTime = parseUtcIso(record.retestDueAt);
      if (dueTime <= nowTime) {
        result.retest.dueCount += 1;
        const code = dueTime < nowTime ? 'retest-overdue' : 'retest-due';
        if (code === 'retest-overdue') result.retest.overdueCount += 1;
        pendingAttention.push({ id, priority: ATTENTION_ORDER[code], code, dueAt: record.retestDueAt, topic: record.topic, kind: record.kind, reference: record.reference });
      }
    } else if (hasRepair) {
      result.retest.unscheduledCount += 1;
      pendingAttention.push({ id, priority: ATTENTION_ORDER['retest-unscheduled'], code: 'retest-unscheduled', dueAt: '', topic: record.topic, kind: record.kind, reference: record.reference });
    }

    const recordFamilies = new Set(record.errors.map((item) => item.family).filter((family) => family !== 'other'));
    for (const family of recordFamilies) {
      const group = recurrence.get(family) ?? { ids: [], hasUnrepaired: false };
      group.ids.push(id);
      if (record.errors.some((item) => item.family === family && !item.repaired)) group.hasUnrepaired = true;
      recurrence.set(family, group);
    }
    for (const item of record.errors) {
      const point = item.point.trim().replace(/\s+/g, ' ');
      const normalizedPoint = point.toLowerCase();
      const key = `${item.family}\u0000${normalizedPoint}`;
      const group = markingPointRecurrence.get(key) ?? { family: item.family, point, normalizedPoint, ids: [] };
      if (!group.ids.includes(id)) group.ids.push(id);
      markingPointRecurrence.set(key, group);
    }
  }

  for (const [family, group] of recurrence) {
    if (group.ids.length < 2) continue;
    const ids = [...group.ids].sort();
    result.recurringErrorFamilies.push({ family, recordCount: ids.length, ids });
    if (group.hasUnrepaired) {
      pendingAttention.push({
        id: null,
        priority: 5,
        code: 'recurring-error-family',
        dueAt: '',
        topic: '',
        kind: '',
        reference: '',
        family,
        recordIds: ids,
      });
    }
  }

  result.recurringErrorFamilies.sort((a, b) => a.family.localeCompare(b.family));
  result.recurringMarkingPoints = [...markingPointRecurrence.values()]
    .filter((item) => item.ids.length >= 2)
    .map(({ family, point, ids }) => ({ family, point, recordCount: ids.length, ids: [...ids].sort() }))
    .sort((a, b) => a.family.localeCompare(b.family) || a.point.toLowerCase().localeCompare(b.point.toLowerCase()));
  result.attention = pendingAttention.sort((a, b) => a.priority - b.priority ||
    (a.dueAt || '').localeCompare(b.dueAt || '') || String(a.id ?? '').localeCompare(String(b.id ?? '')));
  return result;
}

export const dateHelpers = Object.freeze({
  validColomboDate,
  parseUtcIso,
  colomboDate,
  official2026Blocked,
  retestWindow,
});
