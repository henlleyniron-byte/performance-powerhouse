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
    const credited = new Set(), transfers = new Map();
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
        const earliest = this.addDays(transfer?.completedAt ?? source.date, transfer ? 4 : 3);
        if (answer.date < earliest || this.eligibleRetest(proof, checks, evidence) !== pending) {
          throw Error('A retest answer does not meet the timing or marking rules');
        }
        credited.add(answer.id);
        const first = transfers.get(source.id);
        if (row.stage === 1 && (!first || row.completedAt < first.completedAt ||
            (row.completedAt === first.completedAt && row.due < first.due))) transfers.set(source.id, row);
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
  editedAttempt(original, edit) {
    const next = { ...original, ...edit, createdAt:original.createdAt, updatedAt:edit.createdAt };
    // Only update an alias that agreed with the old explicit link. Preserve
    // contradictory historical links for review instead of silently repairing them.
    if (original.sourceAttemptId && original.chainId === original.sourceAttemptId &&
        Object.hasOwn(edit, 'sourceAttemptId') && edit.sourceAttemptId !== original.sourceAttemptId) {
      next.chainId = edit.sourceAttemptId;
    }
    return next;
  },
  referenceKey(text) {
    return String(text || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  },
  rebuildRetests(attempts, previous, makeId, change = null, previousAttempts = [], review = null) {
    const before = new Map(previousAttempts.map(a => [a.id, a]));
    const edited = change && before.get(change.id);
    const next = edited && attempts.find(a => a.id === edited.id);
    const removed = edited && !next && edited.id;
    // Keep an annotation-only edit from recalculating restored links.
    if (next && next.note !== edited.note && Object.keys({...edited, ...next}).every(key =>
        key === 'note' || key === 'updatedAt' || edited[key] === next[key])) return previous;
    const historical = this.completedLinks(previous);
    // A missing answer, undated claim or duplicate must not pick up
    // credit on replay. Check the pre-edit IDs so an explicit removal
    // of an existing answer can still reopen its original.
    const seen = new Set(), disputed = new Set();
    for (const row of previous) {
      const id = row.completedByAttemptId;
      if (!id || id === removed) continue;
      if (!row.completedAt || seen.has(id) || (before.size && !before.has(id))) disputed.add(id);
      seen.add(id);
    }
    const disputedSources = new Set(previous.filter(row => disputed.has(row.completedByAttemptId))
      .map(row => row.sourceAttemptId));
    const clean = entry => entry && entry.earned === entry.total && !entry.error && !Number(entry.guesses || 0)
      && (entry.trustedEarned == null || entry.trustedEarned === entry.total);
    const floors = new Map();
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
      if (removed && row.sourceAttemptId === removed) return null;
      if (affected && !affected.has(row.sourceAttemptId)) return row;
      if (disputedSources.has(row.sourceAttemptId)) {
        // A separate disputed slot must not keep a reference to a deleted answer.
        if (!removed || row.completedByAttemptId !== removed) return row;
        const pending = {...row, completedAt:null};
        delete pending.completedByAttemptId;
        return pending;
      }
      const key = row.sourceAttemptId + '|' + row.stage;
      if (!existing.has(key)) existing.set(key, []);
      existing.get(key).push({ row, index });
      return null;
    });
    const queues = new Map();
    // Process each proof against its own original and at most two stages. A late
    // transfer can move the delayed check, so replay in the order work was done.
    const instant = a => typeof a.createdAt === 'string' && /[T ]\d{2}:\d{2}/.test(a.createdAt) ? Date.parse(a.createdAt) : NaN;
    const dayKey = a => JSON.stringify([sourceFor(a), a.type, a.date]);
    const uncertainDays = new Set();
    const ordered = attempts.filter(a => !affected || affected.has(a.id) || affected.has(sourceFor(a)));
    for (const a of ordered) if (sourceFor(a) && !Number.isFinite(instant(a))) uncertainDays.add(dayKey(a));
    ordered.sort((a,b) => {
      const group = a.date.localeCompare(b.date) || dayKey(a).localeCompare(dayKey(b));
      if (group) return group;
      // Preserve the existing valid proof when the historical clock cannot
      // break the tie. This order must never infer a first-try mark gain.
      if (!uncertainDays.has(dayKey(a))) {
        const delta = instant(a) - instant(b);
        if (delta) return delta;
      }
      return Number(seen.has(b.id)) - Number(seen.has(a.id));
    });
    for (const attempt of ordered) {
      if (attempt.type === 'reattempt') continue;
      if (attempt.type !== 'fresh-transfer' && attempt.type !== 'delayed-retest') {
        if (affected && !affected.has(attempt.id)) continue;
        if (disputedSources.has(attempt.id)) continue;
        const alreadyClean = clean(attempt);
        const corrected = edited?.id === attempt.id && !clean(edited);
        if (alreadyClean && corrected) continue;
        // A previous release could store a single check with a later due date.
        // Roll back only an identifiable generated date, never an arbitrary floor.
        const priorDate = edited?.id === attempt.id && this.validDate(edited.date) ? edited.date : attempt.date;
        let priorTransfer;
        for (const {row} of existing.get(attempt.id + '|1') || []) {
          if (this.hasProof(row) && this.validDate(row.completedAt) && row.completedAt >= row.due &&
              (!priorTransfer || row.completedAt < priorTransfer)) priorTransfer = row.completedAt;
        }
        const stages = [];
        for (const stage of [1, 2]) {
          // Some backups contain more than one check for a stage. Keep their
          // individual IDs and dates so eligibleRetest can choose the earliest.
          const savedSlots = existing.get(attempt.id + '|' + stage);
          // Some valid older files schedule a full-mark original. Preserve
          // those exact slots, without generating extra work for clean rows.
          if (alreadyClean && !savedSlots) continue;
          const slots = savedSlots || [{ row: {}, index: result.length }];
          const days = stage === 1 ? 3 : 7;
          const due = this.addDays(attempt.date, days);
          const previousDue = stage === 2 && priorTransfer
            ? this.addDays(priorTransfer, 4) : this.addDays(priorDate, days);
          for (const { row, index } of slots) {
            // Remember a known later bound before a generated date masks it.
            // Leave ordinary rows and unknown historical fields byte-compatible.
            const known = this.validDate(row.retestFloorV1) ? row.retestFloorV1 : '';
            const priorDefault = this.addDays(priorDate, days);
            const custom = row.due > priorDefault && (slots.length > 1 || row.due !== previousDue);
            const floor = (custom || (slots.length > 1 && row.due > due)) && row.due > known ? row.due : known;
            const check = {
              ...row, id: row.id || makeId(), sourceAttemptId: attempt.id, topicKey: attempt.topicKey,
              stage, due: floor > due ? floor : due,
              completedAt: null
            };
            if (floor) floors.set(check, floor);
            delete check.completedByAttemptId;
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
      if (!queue || disputed.has(attempt.id)) continue;
      const proof = attempt.sourceAttemptId ? attempt : { ...attempt, sourceAttemptId: sourceId };
      let match = this.eligibleRetest(proof, queue.stages, queue.evidence);
      if (!match) continue;
      const notice = review?.holdNotice(sourceId);
      if (notice) {
        // On hold, only replay a previously verified answer in its own slot.
        // Older backups can have several open reminders for the same stage.
        const prior = review.priorProof(attempt.id);
        const same = prior && prior.sourceAttemptId === sourceId && prior.stage === match.stage &&
          prior.completedAt === attempt.date &&
          this.referenceKey(before.get(attempt.id)?.question) === this.referenceKey(attempt.question);
        if (same && prior.id !== match.id) {
          const slots = queue.stages.filter(row => row.stage !== prior.stage || row.id === prior.id);
          match = this.eligibleRetest(proof, slots, queue.evidence);
        }
        if (!same || !match) {
          if (attempt.id === change?.id) review.block(notice);
          continue;
        }
      }
      match.completedAt = attempt.date;
      match.completedByAttemptId = attempt.id;
      if (match.stage === 1 && queue.evidence.length === 1) {
        queue.evidence.push(proof);
        const earliest = this.addDays(attempt.date, 4);
        for (const row of queue.stages) {
          if (row.stage === 2 && row.due < earliest) row.due = earliest;
        }
      }
    }
    for (const [row, floor] of floors) {
      if (Object.hasOwn(row, 'retestFloorV1') && !this.validDate(row.retestFloorV1)) continue;
      const next = queues.get(row.sourceAttemptId)?.evidence;
      const start = row.stage === 2 && next?.[1] ? this.addDays(next[1].date, 4)
        : this.addDays(next[0].date, row.stage === 2 ? 7 : 3);
      if (start >= floor || row.retestFloorV1) row.retestFloorV1 = floor;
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
  // A disputed link stays on disk. Its ID alone must not trigger a
  // successful-save message, even when editing the linked answer itself.
  creditedCheck(attempt, attempts, retests) {
    const row = retests.find(item => item.completedByAttemptId === attempt.id);
    if (!row || row.completedAt !== attempt.date) return false;
    // Recheck only this original's answers, including any competing
    // claims elsewhere. Validating the whole history here delays saving.
    const ids = new Set();
    for (const item of retests) {
      if (item.sourceAttemptId === row.sourceAttemptId && item.completedByAttemptId) ids.add(item.completedByAttemptId);
    }
    const claims = retests.filter(item => ids.has(item.completedByAttemptId));
    const records = attempts.filter(item => item.id === row.sourceAttemptId || ids.has(item.id));
    return this.scheduleEvidence(records, claims, attempt.date).proven.has(row);
  },
  hasProof(row) {
    return Boolean(row.completedAt && row.completedByAttemptId);
  },
  // Filter the validated schedule for display. Keep the original rows and
  // completed evidence intact for restores, delayed intervals and backups.
  availableChecks(schedule, ledger) {
    const unknown = { paused:true, rows:[], held:0, firstHeld:null,
      notice:'Retests paused. Open Repairs to review the verification ledger.' };
    const records = ledger?.records;
    if (ledger?.readable !== true || !records || typeof records !== 'object' || Array.isArray(records)) return unknown;
    const held = new Set();
    let firstHeld = null;
    const rows = [];
    for (const row of schedule) {
      const id = row.sourceAttemptId;
      const chain = Object.hasOwn(records,id) ? records[id] : null;
      if (!chain?.keyHold || this.hasProof(row)) {
        rows.push(row);
        continue;
      }
      if (chain.originalId !== id || chain.keyHold !== true) return unknown;
      held.add(id);
      if (!firstHeld || row.due < firstHeld.due) firstHeld = row;
    }
    const notice = !held.size ? '' : held.size +
      (held.size === 1 ? ' question is' : ' questions are') +
      ' on hold. Verify the marking key in Repairs before retrying.';
    return { paused:false, rows, held:held.size, firstHeld:firstHeld?.sourceAttemptId ?? null, notice };
  },
  // Look up an open slot. A proposed completion must not bypass a hold.
  holdNotice(sourceAttemptId, ledger) {
    if (!sourceAttemptId) return '';
    const view = this.availableChecks([{sourceAttemptId}], ledger);
    if (view.paused) return 'Retests paused. Review the verification ledger in Repairs.';
    return view.held ? 'This marking key is on hold. Verify it in Repairs before claiming credit.' : '';
  },
  actionableRetests(retests) {
    const transfers = new Set();
    for (const row of retests) {
      if (row.stage === 1 && this.hasProof(row)) transfers.add(row.sourceAttemptId);
    }
    // Legacy entries with just a date still need an exact, independent proof.
    return retests.filter(row => !this.hasProof(row) &&
      (row.stage === 1 || (row.stage === 2 && transfers.has(row.sourceAttemptId))))
      .sort((a, b) => a.due.localeCompare(b.due));
  },
  // One decision for saved checks, backup replay and the read-only form hint.
  // The hint may review date-only history as pending. It never awards credit.
  retestDecision(attempt, retests, attempts, preview = false) {
    const pending = (reason, message) => ({ match: null, reason, message });
    const stage = attempt.type === 'fresh-transfer' ? 1 : attempt.type === 'delayed-retest' ? 2 : 0;
    if (!stage) return pending('type', 'Only a transfer or a delayed check can close this schedule.');
    const source = attempts.find(item => item.id === attempt.sourceAttemptId);
    if (!source) return pending('source', 'Choose the original marked attempt. Without a link this is practice only.');
    if (attempt.chainId != null && attempt.chainId !== '' && attempt.chainId !== source.id) {
      return pending('conflict', 'The original links disagree. Review the saved records before using this check.');
    }
    if ((attempt.subject && source.subject && attempt.subject !== source.subject) || source.topicKey !== attempt.topicKey) return pending('topic', 'This check belongs to a different topic.');
    if (!this.validDate(source.date) || !this.validDate(attempt.date) || !(source.date < attempt.date)) return pending('date', 'A scheduled check must come after the original attempt.');
    let earliest = null;
    for (const row of retests) {
      if (row.sourceAttemptId !== source.id || row.stage !== stage || row.topicKey !== attempt.topicKey) continue;
      if (row.completedAt && (!preview || this.hasProof(row))) continue;
      if (!earliest || row.due < earliest.due) earliest = row;
    }
    if (earliest?.evidenceConflict) return pending('conflict', 'A saved answer could not be verified. Preserve your backup and review the link before counting this check.');
    if (!earliest) return pending('schedule', 'There is no open check of this type for this original.');
    const reference = value => this.referenceKey(value);
    const question = reference(attempt.question);
    let previous;
    let opens = this.addDays(source.date, 3);
    if (stage === 2) {
      let transfer;
      for (const row of retests) {
        if (row.sourceAttemptId !== source.id || row.stage !== 1 || !this.hasProof(row)) continue;
        if (!transfer || row.completedAt < transfer.completedAt ||
            (row.completedAt === transfer.completedAt && row.due < transfer.due)) transfer = row;
      }
      previous = transfer && attempts.find(item => item.id === transfer.completedByAttemptId);
      if (!previous || previous.date !== transfer.completedAt || !this.validDate(previous.date) || !(transfer.completedAt < attempt.date)) {
        return pending('transfer', 'Complete a qualifying fresh transfer for this original before its delayed check.');
      }
    }
    if (stage === 2) opens = this.addDays(previous.date, 4);
    if (earliest.due > opens) opens = earliest.due;
    if (attempt.date < opens) return pending('early', 'This is early practice. The scheduled check opens on ' + opens + '.');
    if (!question) return pending('reference', 'Enter the actual question reference after attempting it.');
    if (reference(source.question) === question || (previous && reference(previous.question) === question)) {
      return pending('repeat', 'This reference was already used. Try a different unseen question testing the same skill.');
    }
    if (!Number.isFinite(attempt.earned) || !Number.isFinite(attempt.total) || attempt.total <= 0 || attempt.earned < 0 || attempt.earned > attempt.total) {
      return pending('marks', 'Enter the marked score and total. Leave unmarked results blank.');
    }
    if (attempt.earned !== attempt.total) return pending('score', 'Marks were lost. Record the actual result, repair the first error and try a fresh question.');
    if (Number(attempt.guesses ?? 0) !== 0 || (attempt.trustedEarned != null && attempt.trustedEarned !== attempt.total)) {
      return pending('audit', 'Some marks were guessed or unsupported. Keep this result and test the reasoning again.');
    }
    if (attempt.error) return pending('error', 'An error is still recorded. Repair it before the next check.');
    if (attempt.unaided !== true) return pending('help', 'A check needs an independent closed-book attempt. Record assisted work honestly.');
    if (attempt.novelQuestion !== true) return pending('fresh', 'Only a different, genuinely unseen question qualifies.');
    return { match: earliest, reason: 'eligible', message: 'Meets the scheduled check criteria. Credit is recorded only after a successful save.' };
  },
  eligibleRetest(attempt, retests, attempts) {
    return this.retestDecision(attempt, retests, attempts).match;
  },
  // Read-only evidence for review. A date or a stale answer ID alone cannot
  // make a successful transfer. Do not edit, relink or delete the saved rows.
  scheduleEvidence(attempts, retests, today) {
    const byId = new Map(attempts.map(item => [item.id, item]));
    const proven = new Set(), transfers = new Map(), uses = new Map();
    const completed = [[], []];
    for (const row of retests) {
      // An undated claim still ties up the answer ID. A date on its own
      // is history and does not claim any answer.
      if (!row?.completedByAttemptId || ![1, 2].includes(row.stage)) continue;
      if (row.completedAt) completed[row.stage - 1].push(row);
      uses.set(row.completedByAttemptId, (uses.get(row.completedByAttemptId) || 0) + 1);
    }
    for (const group of completed) {
      for (const row of group) {
        const source = byId.get(row.sourceAttemptId);
        const answer = byId.get(row.completedByAttemptId);
        if (!source || !answer || uses.get(answer.id) !== 1 || !this.validDate(row.due) ||
            row.completedAt > today || answer.subject !== source.subject ||
            row.topicKey !== source.topicKey || !this.validDate(source.date)) continue;
        const first = transfers.get(source.id);
        if (row.stage === 2 && !first) continue;
        try {
          this.validateRetestProofs(row.stage === 1 ? [[row], []] : [[first], [row]], byId);
        } catch {
          // A single bad link must not hide unrelated valid work.
          continue;
        }
        proven.add(row);
        if (row.stage === 1 && (!first || row.completedAt < first.completedAt ||
            (row.completedAt === first.completedAt && row.due < first.due))) transfers.set(source.id, row);
      }
    }
    // A restored reminder can predate the first day retestDecision accepts.
    // Only project pending dates. Keep later deadlines and all saved links.
    const starts = [null, new Map(), new Map()];
    const reminders = retests.map(row => {
      if (!row || row.completedByAttemptId) return row;
      const base = row.stage === 1 ? byId.get(row.sourceAttemptId)?.date
        : row.stage === 2 ? transfers.get(row.sourceAttemptId)?.completedAt : null;
      if (typeof base !== 'string' || typeof row.due !== 'string') return row;
      const interval = row.stage === 1 ? 3 : 4;
      // ISO calendar dates parse at midnight UTC. Most reminders already
      // satisfy the minimum, so no new Date or row is needed for them.
      const gap = Date.parse(row.due) - Date.parse(base);
      if (!Number.isFinite(gap) || gap >= interval * 86400000) return row;
      const days = starts[row.stage];
      if (!days.has(base)) {
        if (!this.validDate(base)) return row;
        days.set(base, this.addDays(base, interval));
      }
      return {...row, due:days.get(base)};
    });
    // Keep the original claims for the ledger's link checks. The practice
    // schedule must not count inconsistent claims as passes.
    const disputedSources = new Set();
    const schedule = reminders.map(row => {
      if (!row?.completedByAttemptId || proven.has(row)) return row;
      disputedSources.add(row.sourceAttemptId);
      return {...row, completedAt:null, evidenceConflict:true};
    });
    return {proven, transfers, byId, schedule, reminders, disputedSources};
  },
  // Resolve ordering only within the chosen calendar day. A tie away from
  // the selected instant is harmless. A missing time on that day is not.
  attemptBoundary(current, attempt, latest) {
    const prior = current?.attempt;
    if (!prior || attempt.date !== prior.date) {
      return !prior || (latest ? attempt.date > prior.date : attempt.date < prior.date)
        ? {attempt} : current;
    }
    if (current.unknownTime) return current;
    const time = value => typeof value === 'string' && /[T ]\d{2}:\d{2}/.test(value) ? Date.parse(value) : NaN;
    const left = time(attempt.createdAt), right = time(prior.createdAt);
    if (!Number.isFinite(left) || !Number.isFinite(right)) return {attempt:prior, ambiguous:true, unknownTime:true};
    if (left === right) return {attempt:prior, ambiguous:true};
    return (latest ? left > right : left < right) ? {attempt} : current;
  },
  // Pair the first independent, fresh, on-time try per original and step.
  // Pick before restricting the date window or checking the denominator so
  // a later, higher score cannot silently replace the first result.
  firstChecks(attempts, retests, today, subject = '', onPair = null) {
    if (!this.validDate(today)) throw Error('A valid review date is required.');
    const {byId, proven, transfers} = this.scheduleEvidence(attempts, retests, today);
    const from = this.addDays(today, -29);
    const stageOf = type => type === 'fresh-transfer' ? 1 : type === 'delayed-retest' ? 2 : 0;
    const slots = [new Map(), new Map()];
    const historical = new Map(), disputed = new Set();
    const ref = text => this.referenceKey(text);
    for (const row of retests) {
      if (row.completedByAttemptId && !proven.has(row)) disputed.add(row.completedByAttemptId);
      const source = byId.get(row.sourceAttemptId);
      if (!source || ![1, 2].includes(row.stage) || (subject && source.subject !== subject) ||
          !source.topicKey || source.topicKey !== row.topicKey || !this.validDate(source.date) ||
          !ref(source.question) || !this.validDate(row.due) || stageOf(source.type) || source.type === 'reattempt') continue;
      // A disputed link may block a later result from replacing the first try,
      // but can never award credit, even if a legacy answer lacks its own link.
      if (row.completedByAttemptId) {
        if (!historical.has(row.completedByAttemptId)) historical.set(row.completedByAttemptId, new Set());
        historical.get(row.completedByAttemptId).add(source.id);
      }
      const transfer = row.stage === 2 ? transfers.get(source.id) : null;
      if (row.stage === 2 && !transfer) continue;
      const start = this.addDays(transfer?.completedAt || source.date, transfer ? 4 : 3);
      const due = row.due > start ? row.due : start;
      const map = slots[row.stage - 1];
      if (!map.has(source.id) || due < map.get(source.id).due) {
        map.set(source.id, {source, due, transfer});
      }
    }
    for (const attempt of attempts) {
      const stage = stageOf(attempt.type);
      if (!stage) continue;
      const ids = attempt.sourceAttemptId ? [attempt.sourceAttemptId] : historical.get(attempt.id);
      if (!ids || !this.validDate(attempt.date) || attempt.date > today ||
          attempt.unaided !== true || attempt.novelQuestion !== true) continue;
      const question = ref(attempt.question);
      for (const id of ids) {
        const pair = slots[stage - 1].get(id);
        if (!pair || attempt.subject !== pair.source.subject || attempt.topicKey !== pair.source.topicKey ||
            (attempt.chainId != null && attempt.chainId !== '' && attempt.chainId !== id) || attempt.date < pair.due ||
            !question || question === ref(pair.source.question) ||
            (pair.transfer && question === ref(byId.get(pair.transfer.completedByAttemptId)?.question))) continue;
        pair.first = this.attemptBoundary(pair.first, attempt, false);
      }
    }
    const validScore = a => Number.isFinite(a.earned) && Number.isFinite(a.total) && a.total > 0 &&
      a.earned >= 0 && a.earned <= a.total;
    const stages = slots.map((map,index) => {
      const stats = {pairs:0, original:0, followUp:0, total:0, higher:0, same:0, lower:0, excluded:0};
      for (const {source, first:choice} of map.values()) {
        const first = choice?.attempt;
        if (!first || first.date < from) continue;
        if (choice.ambiguous || disputed.has(first.id) || !validScore(source) || !validScore(first) || source.total !== first.total ||
            [source, first].some(a => Number(a.guesses ?? 0) !== 0 || a.error === 'G' ||
              (a.trustedEarned != null && a.trustedEarned !== '' && a.trustedEarned !== a.earned))) {
          stats.excluded++;
          continue;
        }
        if (onPair) onPair(source, first, index);
        stats.pairs++;
        stats.original += source.earned;
        stats.followUp += first.earned;
        stats.total += source.total;
        stats[first.earned === source.earned ? 'same' : first.earned > source.earned ? 'higher' : 'lower']++;
      }
      return stats;
    });
    return {from, through:today, stages};
  },
  // Count each question at its first recorded appearance in a subject.
  // A tied first day is ambiguous. A later retry cannot change that day.
  recurringLosses(attempts, retests, today, subject = '') {
    if (!this.validDate(today)) throw Error('A valid review date is required.');
    const from = this.addDays(today, -29);
    const originals = new Set(['topic-question','mcq-set','structured-essay','essay','paper-section','full-paper']);
    const firstDay = new Map(), ids = new Set(), ambiguous = new Set();
    const reference = row => typeof row.question === 'string' && this.referenceKey(row.question);
    const keyOf = row => JSON.stringify([row.subject,reference(row)]);
    for (const row of attempts) {
      if (ids.has(row.id)) ambiguous.add(row.id);
      ids.add(row.id);
      if ((subject && row.subject !== subject) || !this.validDate(row.date) || row.date > today || !reference(row)) continue;
      const key = keyOf(row), prior = firstDay.get(key);
      if (!prior || row.date < prior.date) firstDay.set(key, {date:row.date, row});
      else if (row.date === prior.date) prior.row = null;
    }
    const distinct = row => typeof row.id === 'string' && row.id.trim() && !ambiguous.has(row.id) &&
      firstDay.get(keyOf(row))?.row === row;
    const rows = new Map(), groups = new Map();
    for (const row of attempts) {
      if (row.date < from || !originals.has(row.type) || row.sourceAttemptId || row.chainId && row.chainId !== row.id ||
          !['biology','chemistry','physics'].includes(row.subject) ||
          typeof row.topicKey !== 'string' || !row.topicKey.startsWith(row.subject + '|') ||
          !['K','C','R','M','P','T','A','G'].includes(row.error) ||
          !Number.isFinite(row.earned) || !Number.isFinite(row.total) || row.earned < 0 ||
          row.earned >= row.total || !distinct(row)) continue;
      const key = JSON.stringify([row.subject,row.topicKey,row.error]);
      if (!groups.has(key)) groups.set(key, {
        subject:row.subject, topicKey:row.topicKey, error:row.error, lost:0, total:0,
        high:0, days:new Set(), rows:[]
      });
      const group = groups.get(key);
      const entry = {id:row.id, date:row.date, question:row.question, earned:row.earned, total:row.total, checks:[null,null]};
      group.rows.push(entry);
      rows.set(row.id,entry);
      group.days.add(row.date);
      group.lost += row.total - row.earned;
      group.total += row.total;
      if (row.confidence === 'high') group.high++;
    }
    const repeated = [...groups.values()].filter(group => group.days.size >= 2);
    if (!repeated.length) return {from,through:today,groups:[]};
    // Use the same first due attempt (including losses) as the general comparison.
    // Stricter here: both scores must be recorded as independent, with zero guesses.
    this.firstChecks(attempts, retests, today, subject, (source, answer, index) => {
      const entry = rows.get(source.id);
      if (!entry || !distinct(answer) || source.unaided !== true ||
          source.guesses !== 0 || answer.guesses !== 0) return;
      entry.checks[index] = {question:answer.question,date:answer.date,earned:answer.earned,total:answer.total,
        sameError:answer.earned < answer.total && answer.error === source.error};
    });
    const order = (a,b) => a < b ? -1 : a > b ? 1 : 0;
    for (const group of repeated) {
      group.days = group.days.size;
      group.rows.sort((a,b) => order(b.date,a.date) || order(a.id,b.id));
      group.stages = [0,1].map(index => {
        const result = {pairs:0, original:0, earned:0, total:0, repeated:0, higher:0, same:0, lower:0};
        for (const row of group.rows) {
          const check = row.checks[index];
          if (!check) continue;
          result.pairs++;
          result.original += row.earned;
          result.earned += check.earned;
          result.total += row.total;
          if (check.sameError) result.repeated++;
          result[check.earned === row.earned ? 'same' : check.earned > row.earned ? 'higher' : 'lower']++;
        }
        return result;
      });
    }
    repeated.sort((a,b) => b.stages[0].repeated - a.stages[0].repeated ||
      b.stages[1].repeated - a.stages[1].repeated || b.days - a.days || b.lost - a.lost ||
      order(a.topicKey,b.topicKey) || order(a.error,b.error));
    return {from,through:today,groups:repeated};
  },
  // Keep duplicate schedules separate. Show the most recent uncredited check
  // for this original and step, never a guess based on its topic alone.
  queueReview(attempts, retests, today, {subject = '', stage = '', when = 'all', query = ''} = {}) {
    const sources = new Map(attempts.map(row => [row.id, row]));
    const claimed = new Set(retests.map(row => row.completedByAttemptId).filter(Boolean));
    const last = [new Map(), new Map()];
    for (const row of attempts) {
      const bySource = row.type === 'fresh-transfer' ? last[0] : row.type === 'delayed-retest' ? last[1] : null;
      if (!bySource || !row.sourceAttemptId || claimed.has(row.id) || !this.validDate(row.date) || row.date > today) continue;
      const source = sources.get(row.sourceAttemptId);
      if (!source?.subject || !source.topicKey || row.subject !== source.subject || row.topicKey !== source.topicKey ||
          (row.chainId != null && row.chainId !== '' && row.chainId !== source.id)) continue;
      bySource.set(source.id, this.attemptBoundary(bySource.get(source.id), row, true));
    }
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const open = this.actionableRetests(retests);
    const matches = [];
    for (const row of open) {
      if (row.stage !== 1 && row.stage !== 2) continue;
      if (stage && String(row.stage) !== stage) continue;
      if (when === 'due' && row.due > today || when === 'later' && row.due <= today) continue;
      const source = sources.get(row.sourceAttemptId);
      if (subject && source?.subject !== subject) continue;
      const choice = last[row.stage - 1].get(row.sourceAttemptId);
      const recent = !choice?.ambiguous && source?.topicKey === row.topicKey ? choice?.attempt : undefined;
      if (when === 'retry' && !recent) continue;
      if (words.length && !words.every(word => [source?.question, recent?.question, source?.date, row.due].some(s => String(s || '').toLowerCase().includes(word)))) continue;
      matches.push({row, source, recent});
    }
    return {matches, total: open.length, due: open.filter(r => r.due <= today).length};
  },
  normalizeCycle(value, subjects, count) {
    const valid = Array.isArray(value?.done) ? [...new Set(value.done)].filter(n => Number.isInteger(n) && n >= 0 && n < count) : [];
    const done = [];
    for (let n = 0; n < count && valid.includes(n); n++) done.push(n);
    return { subject: subjects.includes(value?.subject) ? value.subject : 'biology', step: Number.isInteger(value?.step) ? Math.max(0, Math.min(count - 1, value.step)) : 0, done };
  }
});
