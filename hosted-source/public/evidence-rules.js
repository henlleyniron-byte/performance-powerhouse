// Pure rules shared by the dashboard and its regression checks.
globalThis.PowerhouseEvidence = Object.freeze({
  validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  },
  addDays(date, days) {
    if (!this.validDate(date) || !Number.isInteger(days)) throw Error('Invalid calendar date');
    return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
  },
  validateBackup(data, topics, subjects, types, errors, today, planIds = []) {
    const object = v => v && typeof v === 'object' && !Array.isArray(v);
    const fail = message => { throw Error(message); };
    let nodes = 0;
    const inspect = (v, depth = 0) => {
      if (++nodes > 250000 || depth > 20) fail('Backup is too complex');
      if (typeof v === 'string' && v.length > 20000) fail('Backup text is too long');
      if (v && typeof v === 'object') for (const [key, value] of Object.entries(v)) {
        if (['__proto__', 'constructor', 'prototype'].includes(key)) fail('Unsafe backup key');
        inspect(value, depth + 1);
      }
    };
    inspect(data);
    if (!object(data) || !object(data.ratings) || !Array.isArray(data.attempts) || data.attempts.length > 20000) fail('Invalid backup structure');
    const known = new Set(topics), attemptsById = new Map();
    const maps = [['ratings', [1,2,3], known], ['syllabusProgress', [0,25,50,75,100], new Set(planIds)]];
    for (const [name, values, allowed] of maps) if (data[name] !== undefined) {
      if (!object(data[name])) fail('Invalid topic map');
      for (const [key, value] of Object.entries(data[name])) if (!allowed.has(key) || !values.includes(Number(value))) fail('Invalid topic rating');
    }
    for (const a of data.attempts) {
      if (!object(a) || typeof a.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(a.id) || attemptsById.has(a.id)) fail('Invalid or duplicate attempt ID');
      attemptsById.set(a.id, a);
      if (!this.validDate(a.date) || a.date > today || !subjects.includes(a.subject) || !known.has(a.topicKey) || !a.topicKey.startsWith(a.subject + '|')) fail('Invalid attempt date or topic');
      if (!types.includes(a.type || 'topic-question') || typeof a.question !== 'string' || !a.question.trim() || a.question.length > 1000 || (a.error && !errors.includes(a.error))) fail('Invalid question or error family');
      if (![a.earned,a.total].every(n => typeof n === 'number' && Number.isFinite(n)) || a.total <= 0 || a.earned < 0 || a.earned > a.total) fail('Invalid attempt marks');
      if (a.trustedEarned != null && (!Number.isFinite(a.trustedEarned) || a.trustedEarned < 0 || a.trustedEarned > a.earned)) fail('Invalid trusted marks');
      if (a.createdAt != null && (typeof a.createdAt !== 'string' || !Number.isFinite(Date.parse(a.createdAt)))) fail('Invalid creation time');
      for (const field of ['note','confidence']) if (a[field] != null && typeof a[field] !== 'string') fail('Invalid attempt text');
      if (a.items != null && (!Number.isInteger(a.items) || a.items < 1)) fail('Invalid item count');
      if (a.guesses != null && (!Number.isInteger(a.guesses) || a.guesses < 0 || a.guesses > (a.items || 1))) fail('Invalid guessed item count');
      if (a.minutes != null && (!Number.isFinite(a.minutes) || a.minutes < 0)) fail('Invalid duration');
      for (const flag of ['unaided','novelQuestion']) if (a[flag] != null && typeof a[flag] !== 'boolean') fail('Invalid evidence confirmation');
    }
    if (data.retests !== undefined) {
      if (!Array.isArray(data.retests) || data.retests.length > 40000) fail('Invalid retest list');
      const retestIds = new Set();
      const linked = [[], []];
      for (const r of data.retests) {
        if (!object(r) || typeof r.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(r.id) || retestIds.has(r.id) || !attemptsById.has(r.sourceAttemptId) || !known.has(r.topicKey) || ![1,2].includes(r.stage) || !this.validDate(r.due)) fail('Invalid retest reference');
        retestIds.add(r.id);
        const source = attemptsById.get(r.sourceAttemptId);
        if (source.topicKey !== r.topicKey || r.due < source.date) fail('Retest does not match its source');
        if (r.completedAt != null && (typeof r.completedAt !== 'string' || !Number.isFinite(Date.parse(r.completedAt)))) fail('Invalid retest completion');
        // Older date-only records are history. Only explicit claims award credit.
        if (r.completedByAttemptId) linked[r.stage - 1].push(r);
      }
      this.validateRetestProofs(linked, attemptsById);
    }
    if (data.profile !== undefined && (!object(data.profile) || Object.values(data.profile).some(v => typeof v !== 'string'))) fail('Invalid profile');
    if (data.dailyEntries !== undefined && (!Array.isArray(data.dailyEntries) || data.dailyEntries.some(v => !object(v) || !this.validDate(v.date)))) fail('Invalid daily entries');
    if (data.courseCorrection !== undefined && !object(data.courseCorrection)) fail('Invalid course correction');
    return data;
  },
  validateRetestProofs(linked, attemptsById) {
    const credited = new Set(), transfers = this.firstTransfers(linked[0]);
    // File order is arbitrary. Verify transfers first, then check each delayed
    // answer against the first actual transfer for that exact original.
    for (const stage of linked) {
      for (const row of stage) {
        const source = attemptsById.get(row.sourceAttemptId);
        const answer = attemptsById.get(row.completedByAttemptId);
        if (!answer || answer.date !== row.completedAt || credited.has(answer.id) ||
            ['reattempt', 'fresh-transfer', 'delayed-retest'].includes(source.type)) {
          throw Error('A retest has a missing, mismatched or reused answer');
        }
        const transfer = row.stage === 2 ? transfers.get(source.id) : null;
        if (row.stage === 2 && !transfer) throw Error('A delayed retest has no verified transfer');

        // Some older exact links exist only on the check. Use a temporary
        // open check and the live grading rules without rewriting the backup.
        for (const link of [answer.sourceAttemptId, answer.chainId]) {
          if (link != null && link !== '' && link !== source.id) {
            throw Error('A retest answer is linked to a different original attempt');
          }
        }
        const proof = answer.sourceAttemptId ? answer : { ...answer, sourceAttemptId: source.id };
        const pending = { ...row, completedAt: null };
        const checks = transfer ? [transfer, pending] : [pending];
        const evidence = transfer ? [source, attemptsById.get(transfer.completedByAttemptId)] : [source];
        if (this.eligibleRetest(proof, checks, evidence) !== pending) {
          throw Error('A retest answer does not meet the timing or marking rules');
        }
        credited.add(answer.id);
      }
    }
  },
  originalAttemptsForTopic(attempts, topicKey) {
    return attempts.filter(attempt => attempt.topicKey === topicKey &&
      !['reattempt', 'fresh-transfer', 'delayed-retest'].includes(attempt.type));
  },
  completedLinks(retests) {
    const links=Object.create(null);
    for(const r of retests) if(r.completedAt && r.completedByAttemptId && r.sourceAttemptId) {
      if(links[r.completedByAttemptId] && links[r.completedByAttemptId]!==r.sourceAttemptId) links[r.completedByAttemptId]=false;
      else if(links[r.completedByAttemptId]!==false) links[r.completedByAttemptId]=r.sourceAttemptId;
    }
    return links;
  },
  rebuildRetests(attempts, previous, makeId, change = null, beforeEdit = null) {
    const historical = this.completedLinks(previous);
    const previousTransfers = this.firstTransfers(previous);
    const initialDue = (date, stage) => stage === 1 ? this.firstRetestDate(date, 1) : this.addDays(date, 7);
    // A proof can move from one original to another or be explicitly unlinked.
    // Rebuild both ends of that edit and leave unrelated backup rows untouched.
    const affected = change && new Set([change.id]);
    if (change?.sourceAttemptId && ['fresh-transfer', 'delayed-retest'].includes(change.type)) {
      affected.add(change.sourceAttemptId);
    }
    if (change) {
      for (const row of previous) {
        if (row.completedByAttemptId === change.id) affected.add(row.sourceAttemptId);
      }
    }
    const sourceFor = a => a.sourceAttemptId || (a.id !== change?.id && historical[a.id]);
    const existing = new Map();
    const result = previous.map((row, index) => {
      if (affected && !affected.has(row.sourceAttemptId)) return row;
      const key = row.sourceAttemptId + '|' + row.stage;
      if (!existing.has(key)) existing.set(key, []);
      existing.get(key).push({ row, index });
      return null;
    });
    const queues = new Map(), savedDelays = new Set();
    // Process each proof against its own original and at most two stages. A late
    // transfer can move the delayed check, so replay in the order work was done.
    const ordered = attempts
      .filter(a => !affected || affected.has(a.id) || affected.has(sourceFor(a)))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    for (const attempt of ordered) {
      if (attempt.type === 'reattempt') continue;
      if (attempt.type !== 'fresh-transfer' && attempt.type !== 'delayed-retest') {
        if (affected && !affected.has(attempt.id)) continue;
        if (attempt.earned === attempt.total && !attempt.error && !Number(attempt.guesses || 0)
            && (attempt.trustedEarned == null || attempt.trustedEarned === attempt.total)) continue;
        const stages = [];
        const oldDate = beforeEdit?.id === attempt.id ? beforeEdit.date : attempt.date;
        for (const stage of [1, 2]) {
          const slots = existing.get(attempt.id + '|' + stage) || [{ row: {}, index: result.length }];
          const due = initialDue(attempt.date, stage);
          // Only a generated date should move earlier when its original is
          // corrected or a late transfer is moved, deleted or disqualified.
          const transfer = stage === 2 && previousTransfers.get(attempt.id);
          const oldDefault = transfer ? this.firstRetestDate(transfer.completedAt, 2)
            : oldDate === attempt.date ? due : initialDue(oldDate, stage);
          for (const { row, index } of slots) {
            const keepLater = row.due > due && (slots.length > 1 || row.due !== oldDefault);
            const check = {
              ...row, id: row.id || makeId(), sourceAttemptId: attempt.id, topicKey: attempt.topicKey,
              stage, due: keepLater ? row.due : due, completedAt: null
            };
            delete check.completedByAttemptId;
            if (stage === 2 && keepLater) savedDelays.add(check);
            result[index] = check;
            stages.push(check);
          }
        }
        stages.sort((a, b) => a.due.localeCompare(b.due));
        queues.set(attempt.id, { stages, evidence: [attempt] });
        continue;
      }

      // Older records sometimes stored the exact link only on the retest.
      // Never undo a deliberate unlink in the editor or infer a link by topic.
      const sourceId = sourceFor(attempt);
      const queue = queues.get(sourceId);
      if (!queue) continue;
      const proof = attempt.sourceAttemptId ? attempt : { ...attempt, sourceAttemptId: sourceId };
      const match = this.eligibleRetest(proof, queue.stages, queue.evidence);
      if (!match) continue;
      match.completedAt = attempt.date;
      match.completedByAttemptId = attempt.id;
      if (match.stage === 1 && queue.evidence.length === 1) {
        queue.evidence.push(proof);
        const earliest = this.firstRetestDate(attempt.date, 2);
        // The queue and grading already enforce this minimum. Keep a later
        // imported date available in case the transfer is undone.
        for (const row of queue.stages) {
          if (row.stage === 2 && row.due < earliest && !savedDelays.has(row)) row.due = earliest;
        }
      }
    }
    // Retain legacy dates as history without using them as proof during replay.
    for (const slots of existing.values()) {
      for (const { row, index } of slots) {
        if (row.completedAt && !row.completedByAttemptId && result[index] && !result[index].completedAt) {
          result[index].completedAt = row.completedAt;
        }
      }
    }
    // Empty slots belong to originals that were deleted or corrected to full credit.
    return result.filter(Boolean);
  },
  hasProof(row) {
    return Boolean(row.completedAt && row.completedByAttemptId);
  },
  firstRetestDate(start, stage, due) {
    const days = stage === 1 ? 3 : 4;
    // Most saved schedules already respect the interval. Avoid formatting
    // thousands of identical ISO dates while rendering a large ledger.
    if (due && Date.parse(due) - Date.parse(start) >= days * 86400000) return due;
    if (!this.validDate(start)) return null;
    return this.addDays(start, days);
  },
  firstTransfers(retests) {
    const transfers = new Map();
    for (const row of retests) {
      if (row?.stage !== 1 || !this.hasProof(row)) continue;
      const first = transfers.get(row.sourceAttemptId);
      if (!first || row.completedAt < first.completedAt ||
          (row.completedAt === first.completedAt && row.due < first.due)) {
        transfers.set(row.sourceAttemptId, row);
      }
    }
    return transfers;
  },
  pendingRetestDate(retests, attempts = []) {
    // Link by original ID before reading delayed rows. A backup can list them
    // first, or include older date-only history that never unlocked a check.
    const transfers = this.firstTransfers(retests), originals = new Map();
    for (const attempt of attempts) if (attempt) originals.set(attempt.id, attempt.date);
    return row => {
      if (this.hasProof(row) || (row.stage !== 1 && row.stage !== 2)) return null;
      const start = row.stage === 1 ? originals.get(row.sourceAttemptId)
        : transfers.get(row.sourceAttemptId)?.completedAt;
      if (typeof start !== 'string') return row.stage === 1 ? row.due : null;
      // Backups may store the original due date even after a late transfer.
      return this.firstRetestDate(start.slice(0, 10), row.stage, row.due);
    };
  },
  actionableRetests(retests, attempts) {
    const dueFor = this.pendingRetestDate(retests, attempts);
    const pending = [];
    for (const row of retests) {
      const due = dueFor(row);
      if (due) pending.push(row.due === due ? row : { ...row, due });
    }
    return pending.sort((a, b) => a.due.localeCompare(b.due));
  },
  eligibleRetest(attempt, retests, attempts) {
    const stage = attempt.type === 'fresh-transfer' ? 1 : attempt.type === 'delayed-retest' ? 2 : 0;
    if (!stage || attempt.unaided !== true || attempt.novelQuestion !== true || !(attempt.total > 0) || attempt.earned !== attempt.total || attempt.error || Number(attempt.guesses ?? 0) !== 0 || (attempt.trustedEarned != null && attempt.trustedEarned !== attempt.total)) return null;
    // Replay must not award a link that backup validation would reject.
    if (attempt.chainId != null && attempt.chainId !== '' && attempt.chainId !== attempt.sourceAttemptId) return null;
    const reference = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const question = reference(attempt.question);
    const source = attempts.find(item => item.id === attempt.sourceAttemptId);
    if (!source || source.topicKey !== attempt.topicKey || !question || !(source.date < attempt.date) || reference(source.question) === question) return null;

    let start = source.date;
    if (stage === 2) {
      const transfer = this.firstTransfers(retests).get(source.id);
      if (!transfer) return null;
      start = transfer.completedAt;
      const differentQuestion = attempts.some(item =>
        item.id === transfer.completedByAttemptId && reference(item.question) !== question);
      if (!differentQuestion) return null;
    }

    const firstDate = this.firstRetestDate(start, stage);
    if (!firstDate || attempt.date < firstDate) return null;

    let earliest = null;
    for (const retest of retests) {
      if (retest.sourceAttemptId !== source.id || retest.stage !== stage || retest.completedAt ||
          retest.topicKey !== attempt.topicKey || !(retest.due <= attempt.date)) continue;
      if (!earliest || retest.due.localeCompare(earliest.due) < 0) earliest = retest;
    }
    return earliest;
  },
  normalizeCycle(value, subjects, count) {
    const valid = Array.isArray(value?.done) ? [...new Set(value.done)].filter(n => Number.isInteger(n) && n >= 0 && n < count) : [];
    const done = [];
    for (let n = 0; n < count && valid.includes(n); n++) done.push(n);
    return { subject: subjects.includes(value?.subject) ? value.subject : 'biology', step: Number.isInteger(value?.step) ? Math.max(0, Math.min(count - 1, value.step)) : 0, done };
  }
});
