(function(root){
  'use strict';
  function forLedger(attempts, retests, ledger, today, assess) {
    // Older backups can name the original only on the completed check.
    // Match the editor without guessing from a topic or a date alone.
    const evidence = root.PowerhouseEvidence;
    const links = evidence.completedLinks(retests);
    const sourceFor = attempt => attempt.sourceAttemptId || links[attempt.id] || attempt.id;
    if (!ledger?.readable) return attempt => ({
      kind: 'paused', label: 'Verification paused · open Repairs', source: sourceFor(attempt)
    });

    // Keep the index local to one render or CSV download. A subsequent view
    // must see any saved change to a link or marking hold.
    const byId = new Map(), bySource = new Map(), stages = new Map();
    for (const attempt of attempts) byId.set(attempt.id, attempt);
    for (const row of retests) {
      if (!bySource.has(row.sourceAttemptId)) bySource.set(row.sourceAttemptId, []);
      bySource.get(row.sourceAttemptId).push(row);
    }
    function sourceStatus(source) {
      const chain = ledger.records?.[source];
      if (chain && assess) {
        const { stage, label, next, due, waiting } = assess(chain, attempts, today, links);
        if (stage === 'delayed') {
          if (waiting === false) return { kind: 'ready', label: 'Delayed retest ready', next, source };
          return { kind: 'waiting', label: due ? `Delayed retest from ${due}` : label, next, source };
        }
        const kinds = { retained: 'retained', transfer: 'transfer', reattempt: 'reattempt' };
        return { kind: kinds[stage] || 'repair', label, next, source };
      }
      const checks = bySource.get(source);
      if (!checks) return null;
      const original = byId.get(source);
      const due = evidence.actionableRetests(checks, original ? [original] : []).find(row => row.due <= today);
      if (due) return {
        kind: 'ready', label: due.stage === 1 ? 'Fresh transfer ready' : 'Delayed retest ready', source,
        next: 'Inspect the source and perform an independent marked check; scheduling is not completion.'
      };
      if (checks.some(row => !evidence.hasProof(row))) return {
        kind: 'waiting', label: 'Retest scheduled · eligibility pending', source,
        next: 'Check the due date and preceding transfer evidence before claiming a result.'
      };
      if (checks.some(row => row.completedAt && row.completedAt <= today)) return {
        kind: 'recorded', label: 'Retest completion recorded', source,
        next: 'Inspect its actual linked attempt. A completion date alone does not establish mastery.'
      };
      return null;
    }

    return attempt => {
      const source = sourceFor(attempt);
      if (!stages.has(source)) stages.set(source, sourceStatus(source));
      const stage = stages.get(source);
      if (stage) return stage;
      // Without a shared decision, each attempt keeps its own marking result.
      if (attempt.error || Number(attempt.earned) < Number(attempt.total) || Number(attempt.guesses) > 0) return {
        kind: 'repair', label: 'Diagnosis / repair evidence needed', source,
        next: 'Review the scheme, name one weakness and link the independent follow-up.'
      };
      return {
        kind: 'recorded', label: 'Marked attempt recorded', source,
        next: 'This result describes this question, not whole-topic mastery.'
      };
    };
  }

  function status(attempt, attempts, retests, chains, today, assess) {
    return forLedger(attempts, retests, { readable: true, records: chains }, today, assess)(attempt);
  }
  root.PowerhouseRecordReview = { status, forLedger };
  if (typeof module !== 'undefined') module.exports = root.PowerhouseRecordReview;
})(globalThis);
