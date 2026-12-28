(function(root) {
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + 'T00:00:00Z'))
    && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
  // Equivalent references are detected; semantic similarity still needs human review.
  const reference = value => typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') : '';
  const fullPass = attempt => !!attempt && attempt.unaided === true
    && typeof attempt.total === 'number' && Number.isFinite(attempt.total) && attempt.total > 0
    && typeof attempt.earned === 'number' && attempt.earned === attempt.total
    && (attempt.guesses == null || attempt.guesses === 0)
    && !attempt.error
    && (attempt.tags == null || Array.isArray(attempt.tags) && attempt.tags.length === 0)
    && (attempt.trustedEarned == null || attempt.trustedEarned === attempt.total);
  const days = (from, to) => validDate(from) && validDate(to)
    ? (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000 : -1;

  // Older paper records may be linked manually. An explicit assignment on a
  // marked check takes precedence over the selection in the verification desk.
  const checkStages = new Map([
    ['reattempt', 'reattempt'], ['fresh-transfer', 'transfer'], ['delayed-retest', 'delayed']
  ]);
  // Older backups can name the original only on the completed retest.
  // Keep false from the index so conflicting saved links cannot affect a chain.
  function originalLinks(attempt, links) {
    return [attempt.sourceAttemptId, attempt.chainId, links?.[attempt.id]]
      .filter(id => id != null && id !== '');
  }
  function linkedTo(attempt, originalId, links) {
    const assignments = originalLinks(attempt, links);
    return assignments.length > 0 && assignments.every(id => id === originalId);
  }
  function selectionProblem(attempt, originalId, stage, links) {
    if (!attempt) return '';
    if (originalLinks(attempt, links).some(id => id !== originalId)) {
      return 'This check is linked to another original attempt. Select a check for this original.';
    }
    const recorded = checkStages.get(attempt.type);
    return recorded && recorded !== stage
      ? 'This check was logged for a different stage. Select a check for this step.' : '';
  }

  // V69 callers omit restored retest links. Only consult the active ledger
  // for its own exact attempt array, never for an import or unrelated data.
  function liveLinks(attempts, links) {
    if (links !== undefined || typeof state === 'undefined' || attempts !== state?.attempts ||
        !Array.isArray(state.retests)) return links;
    return root.PowerhouseEvidence?.completedLinks?.(state.retests);
  }

  function assess(chain, attempts, today, links) {
    links = liveLinks(attempts, links);
    if (!validDate(today)) return {stage:'invalid-date', label:'Assessment date is invalid', next:'Use a real completion date before assessing this chain.'};
    const original = attempts.find(attempt => attempt.id === chain?.originalId);
    if (!original || !validDate(original.date) || original.date > today || !reference(original.question)) {
      return {stage:'missing-source', label:'Original attempt is unavailable or incomplete', next:'Restore a dated source attempt with its actual question reference before trusting this chain.'};
    }
    if (!chain.skill?.trim() || !chain.diagnosis?.trim()) return {stage:'diagnose', label:'Diagnosis needed', next:'Name the chosen weakness and why the mark was lost.'};
    if (!chain.repair?.trim() || !chain.markingSource?.trim()) return {stage:'repair', label:'Targeted repair needed', next:'Record the smallest repair and the verified marking source.'};
    if (chain.keyHold) return {stage:'hold', label:'Marking key on verification hold', next:'Verify the source key before counting any repair as retained.'};
    const reattempt = attempts.find(attempt => attempt.id === chain.reattemptId);
    const transfer = attempts.find(attempt => attempt.id === chain.transferId);
    const delayed = attempts.find(attempt => attempt.id === chain.delayedId);
    const good = attempt => fullPass(attempt) && validDate(attempt.date) && attempt.date <= today
      && attempt.subject === original.subject && attempt.id !== original.id && reference(attempt.question);
    const repeatProblem = selectionProblem(reattempt, original.id, 'reattempt', links);
    if (repeatProblem || !good(reattempt) || days(original.date, reattempt?.date) < 0) {
      return {stage:'reattempt', label:'Independent reattempt needed', next:repeatProblem || 'Log a correctly marked unaided check with an actual question reference, no guesses and no unresolved lost marks.'};
    }
    const transferProblem = selectionProblem(transfer, original.id, 'transfer', links);
    if (transferProblem || !good(transfer) || transfer.id === reattempt.id || transfer.novelQuestion !== true
      || days(reattempt.date, transfer.date) < 0
      || [original, reattempt].some(attempt => reference(attempt.question) === reference(transfer.question))) {
      return {stage:'transfer', label:'Fresh transfer needed', next:transferProblem || 'Use a different unseen question reference. A new attempt ID or an unseen checkbox does not prove transfer.'};
    }
    const delayedProblem = selectionProblem(delayed, original.id, 'delayed', links);
    if (delayedProblem || !good(delayed) || [reattempt.id, transfer.id].includes(delayed.id) || delayed.novelQuestion !== true
      || days(transfer.date, delayed.date) < 7
      || [original, reattempt, transfer].some(attempt => reference(attempt.question) === reference(delayed.question))) {
      const due = new Date(Date.parse(transfer.date + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0,10);
      return {stage:'delayed', due, waiting:due>today, label:'Delayed check needed', next:delayedProblem || 'Return at least seven days after transfer for a different independent unseen question with no unresolved lost marks.'};
    }
    // A restored ledger need not be in completion order. Only dates after the delayed check count.
    let latestFailure = null;
    for (const attempt of attempts) {
      if (attempt.subject !== original.subject || attempt.unaided !== true
        || !Number.isFinite(attempt.total) || attempt.total <= 0 || !Number.isFinite(attempt.earned)) continue;
      const failed = attempt.earned < attempt.total || attempt.error || Array.isArray(attempt.tags) && attempt.tags.length
        || attempt.trustedEarned != null && attempt.trustedEarned < attempt.total;
      if (!failed || !linkedTo(attempt, original.id, links) || !validDate(attempt.date)
        || attempt.date <= delayed.date || attempt.date > today) continue;
      // On a tie, display a consistent example without inferring a sequence within the day.
      if (!latestFailure || attempt.date > latestFailure.date
        || (attempt.date === latestFailure.date && attempt.id < latestFailure.id)) latestFailure = attempt;
    }
    if (latestFailure) return {stage:'reattempt', reopenedBy:latestFailure.id, label:'Chosen weakness reopened by a later failed check', next:'Repair the new failure and select a new independent reattempt, transfer and delayed check. Earlier evidence is preserved.'};
    if (!chain.confirmSkill) return {stage:'scope', label:'Check the evidence scope', next:'Confirm that each selected check actually assessed this chosen weakness.'};
    return {stage:'retained', label:'Chosen weakness retained — self-reported', next:'This is evidence for the chosen weakness, not proof of whole-topic mastery. Reopen if a later check fails.'};
  }

  const checks = Object.freeze({
    reattempt: {type:'reattempt', field:'reattemptId', label:'Closed-book reattempt'},
    transfer: {type:'fresh-transfer', field:'transferId', label:'Fresh transfer'},
    delayed: {type:'delayed-retest', field:'delayedId', label:'Delayed retest'}
  });

  // Keep review bounded while making older linked checks reachable. Paging
  // never assigns a check, changes its eligibility, or edits the ledger.
  function reviewPage(chain, attempts, today, recentId='', links, page=0) {
    const size = 5;
    links = liveLinks(attempts, links);
    const source = attempts.find(row => row.id === chain.originalId);
    if (!source) return {rows:[], page:0, total:0, size};
    const prior = assess(chain, attempts, today, links);
    const linked = attempts.filter(row => row.id !== source.id && row.subject === source.subject &&
      originalLinks(row, links).includes(source.id) &&
      Object.values(checks).some(check => check.type === row.type));
    // A linked paper can reopen this repair even when it is outside the suggested check types.
    const failure = prior.reopenedBy && attempts.find(row => row.id === prior.reopenedBy);
    const recent = linked.slice().sort((a,b) =>
      Number(b.id === recentId) - Number(a.id === recentId) ||
      String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const stage = checks[prior.stage];
    const lastPage = Math.max(0, Math.ceil(recent.length / size) - 1);
    const index = Number.isSafeInteger(page) && page > 0 ? Math.min(page, lastPage) : 0;
    const rows = recent.slice(index * size, (index + 1) * size).map(record => {
      const check = Object.values(checks).find(check => check.type === record.type);
      const base = {record, label:check.label, field:check.field, ready:false};
      const conflict = selectionProblem(record, source.id, checkStages.get(record.type), links);
      if (conflict) return {...base, status:conflict};
      if (chain[check.field] === record.id) return {...base, status:'Selected in this chain'};
      if (!fullPass(record)) return {...base, status:'Needs a fully marked, unaided pass with no guesses or unresolved errors'};
      if (stage !== check) return {...base, status:prior.label};
      if (failure && record.date < failure.date) return {...base, status:`This pass came before the failed check on ${failure.date}. Choose a newer reattempt.`};
      const proposed = assess({...chain, [check.field]:record.id, confirmSkill:false}, attempts, today, links);
      if (proposed.stage === prior.stage) return {...base, status:proposed.next};
      return {...base, ready:true, status:'Ready to review for this stage'};
    });
    return {rows, page:index, total:recent.length, size};
  }

  function reviewChecks(chain, attempts, today, recentId='', links) {
    return reviewPage(chain, attempts, today, recentId, links).rows;
  }

  function validate(chain, attempts, today) {
    if (!validDate(today)) throw Error('Invalid assessment date.');
    if (!chain || typeof chain !== 'object' || Array.isArray(chain)) throw Error('Invalid chain.');
    const clean = {};
    for (const key of ['originalId','skill','diagnosis','repair','markingSource','reattemptId','transferId','delayedId']) {
      if (chain[key] !== undefined && typeof chain[key] !== 'string') throw Error('Invalid field.');
      clean[key] = String(chain[key] || '').slice(0, key.endsWith('Id') ? 100 : 1500);
    }
    clean.confirmSkill = chain.confirmSkill === true;
    clean.keyHold = chain.keyHold === true;
    if (!attempts.some(attempt => attempt.id === clean.originalId)) throw Error('Choose an existing original attempt.');
    for (const key of ['reattemptId','transferId','delayedId']) if (clean[key] && !attempts.some(attempt => attempt.id === clean[key])) {
      throw Error('A selected check is not in the current attempt ledger.');
    }
    return clean;
  }
  root.PowerhouseVerification = Object.freeze({assess, validate, fullPass, validDate, days, reference, selectionProblem, reviewChecks, reviewPage});
})(globalThis);
