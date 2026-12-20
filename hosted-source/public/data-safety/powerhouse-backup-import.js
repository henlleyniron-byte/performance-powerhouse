'use strict';

// One backup picker for both pages that write the shared attempt ledger.
let backupImportRevision = 0, backupImportActive = null, backupImportPageActive = true;
function retireBackupImport() { backupImportRevision += 1; }
function backupImportPrivate() {
  try { return backupImportPageActive && !shareSafeMode && !document.body.classList.contains('share-safe') && !new URLSearchParams(location.search).getAll('share').includes('1'); }
  catch { return false; }
}
function backupImportSignature() {
  // Only V22 has a separate cycle store. The Command Centre keeps any
  // embedded cycle fields in the backup without changing that store.
  const cycle = typeof evidenceCycle === 'undefined' ? null : { evidenceCycle, raw: localStorage.getItem(CYCLE_KEY) };
  return JSON.stringify({ state, copies: PowerhouseCoreStore.copies(), cycle });
}
document.addEventListener('input', retireBackupImport);
document.addEventListener('change', event => { if (event.target !== $('import-file')) retireBackupImport(); });
$('import-file').addEventListener('cancel', retireBackupImport);
$('import-file').addEventListener('change', event => {
  const file = event.target.files?.[0];
  event.target.value = ''; // Allow another review of the same file after Cancel.
  if (file) importData(file);
  else retireBackupImport();
});
$('share-safe-btn').addEventListener('click', retireBackupImport);
window.addEventListener('pagehide', () => { backupImportPageActive = false; retireBackupImport(); });
window.addEventListener('pageshow', () => { backupImportPageActive = true; retireBackupImport(); });
window.addEventListener('popstate', retireBackupImport);
window.addEventListener('hashchange', retireBackupImport);
window.addEventListener('storage', event => {
  if (event.key === null || (typeof CYCLE_KEY !== 'undefined' && event.key === CYCLE_KEY) ||
      event.key === APP_KEY || event.key === PowerhouseCoreStore.checkpointKey ||
      event.key === PowerhouseCoreStore.originalsKey || event.key === PowerhouseCoreStore.sourceKey ||
      event.key?.startsWith(APP_KEY + '__trinity_claim_v1:')) retireBackupImport();
});
if (typeof MutationObserver === 'function') new MutationObserver(records => {
  if (document.body.classList.contains('share-safe') || records.some(record => (record.oldValue || '').split(/\s+/).includes('share-safe'))) retireBackupImport();
}).observe(document.body, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });

function prepareCoreBackup(incoming) {
  const base = defaultState();
  return {
    ...base, ...incoming, version: base.version, productVersion: base.productVersion,
    profileSetupComplete: true,
    profile: { ...base.profile, ...(incoming.profile || {}) },
    ratings: incoming.ratings && typeof incoming.ratings === 'object' ? incoming.ratings : base.ratings,
    syllabusProgress: incoming.syllabusProgress && typeof incoming.syllabusProgress === 'object' ? incoming.syllabusProgress : {},
    attempts: incoming.attempts.map(a => ({ type:'topic-question', items:1, guesses:0, trustedEarned:null, ...a })),
    retests: Array.isArray(incoming.retests) ? incoming.retests : [],
    dailyTargets: JSON.stringify(incoming.dailyTargets || {}) === JSON.stringify(OLD_V6_DAILY_TARGETS) ? JSON.parse(JSON.stringify(DEFAULT_DAILY_TARGETS)) : normalizeDailyTargets(incoming.dailyTargets || base.dailyTargets),
    dailyEntries: Array.isArray(incoming.dailyEntries) ? incoming.dailyEntries : [],
    courseCorrection: {
      ...base.courseCorrection,
      ...(incoming.courseCorrection || {}),
      dailyAudits: incoming.courseCorrection?.dailyAudits && typeof incoming.courseCorrection.dailyAudits === 'object' ? incoming.courseCorrection.dailyAudits : {},
      rabbitHoleEvents: Array.isArray(incoming.courseCorrection?.rabbitHoleEvents) ? incoming.courseCorrection.rabbitHoleEvents : [],
      planningOverrides: Array.isArray(incoming.courseCorrection?.planningOverrides) ? incoming.courseCorrection.planningOverrides : [],
      rescueRuns: Array.isArray(incoming.courseCorrection?.rescueRuns) ? incoming.courseCorrection.rescueRuns : []
    }
  };
}

// The page toast is behind an open modal. Announce import errors in the
// dialog and stop pending reviews when the student leaves it.
for (const id of ['data-dialog', 'welcome-dialog']) {
  const dialog = $(id);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.className = 'backup-import-status';
  dialog.querySelector('.dialog-body')?.append(status);
  dialog.addEventListener('close', () => {
    status.textContent = '';
    if (!dialog.open) retireBackupImport();
  });
}

function preserveCurrentLedger(label) {
  if (!backupImportPrivate() || PowerhouseCoreStore.readOnly) {
    throw new Error('Saving is paused. Review your recovery copies first');
  }
  if (snapshotState(label) !== true) {
    throw new Error('Could not save a recovery snapshot. Export your current work before retrying');
  }
}

// The recovery download reads live state, even while saving is paused.
function saveLedgerChange(next) {
  const previous = state;
  let saved = false;
  state = next;
  try { saved = saveState(); return saved; }
  finally { if (!saved) state = previous; }
}

function reportBackupStatus(message, dialog = $('data-dialog')) {
  const status = dialog?.querySelector('.backup-import-status');
  if (status && dialog.open) status.textContent = message;
  else toast(message);
}

$('reset-data').addEventListener('click', async () => {
  const dialog = $('data-dialog');
  if (!backupImportPrivate() || !dialog.open || PowerhouseCoreStore.readOnly) return;
  retireBackupImport();
  backupImportActive = null;
  const revision = backupImportRevision;
  try {
    const before = backupImportSignature();
    const beforeRecovery = typeof recoveryBytes === 'function' ? recoveryBytes() : null;
    const typed = prompt('This resets ratings, syllabus progress, attempts, retests, daily output and execution history. A recovery snapshot is created first. Type RESET to continue.');
    if (typed !== 'RESET') return reportBackupStatus('Reset cancelled.');
    // A native prompt may resume with a stale view of another tab's writes.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!dialog.open || !backupImportPrivate()) return;
    if (revision !== backupImportRevision || backupImportSignature() !== before ||
        (typeof recoveryBytes === 'function' && recoveryBytes() !== beforeRecovery)) {
      return reportBackupStatus('Reset cancelled because the ledger or view changed. Review the latest copy first.');
    }
    preserveCurrentLedger('pre-reset');
    if (!saveLedgerChange({ ...defaultState(), ratings: {} })) {
      return reportBackupStatus('Reset could not be saved. Existing evidence was kept.');
    }
  } catch {
    return reportBackupStatus('Reset stopped. Could not save a recovery snapshot. Export your current work before retrying.');
  }
  refreshAll();
  dialog.close();
  toast('Local ledger reset.');
  setTimeout(showWelcome, 80);
});

function importData(file) {
  retireBackupImport();
  const input = $('import-file');
  if (!backupImportPrivate() || !input?.isConnected) return;
  const dialog = document.querySelector('#data-dialog[open], #welcome-dialog[open]');
  const status = dialog?.querySelector('.backup-import-status');
  const report = message => {
    if (status && dialog.open) status.textContent = message;
    else toast(message);
  };
  if (!file || file.size > 5_000_000) { report('Choose a JSON backup under 5 MB. Existing data was kept.'); return; }
  const request = { revision: backupImportRevision, file, input };
  backupImportActive = request;
  document.dispatchEvent(new CustomEvent('powerhouse-backup-review-file', { detail: file }));
  const current = () => backupImportActive === request && request.revision === backupImportRevision &&
    backupImportPrivate() && (!dialog || dialog.open) && input.isConnected && $('import-file') === input;
  let before;
  try { before = backupImportSignature(); }
  catch { report('Backup review could not read the current saved context. Existing data was kept.'); return; }
  const requireCurrent = () => {
    if (!current() || backupImportSignature() !== before) {
      throw new Error('Another edit or view change interrupted this import. Review the latest saved copy again. The selected file remains available for private export');
    }
  };
  const committed = () => document.dispatchEvent(new CustomEvent('powerhouse-backup-review-committed', { detail: file }));
  const reader = new FileReader();
  reader.onload = async () => {
    let saved = false, archived = false;
    try {
      requireCurrent();
      if (PowerhouseCoreStore.readOnly) throw new Error('Saving is paused. Review your recovery copies first');
      const incoming = JSON.parse(reader.result);
      if (!incoming || typeof incoming !== 'object') throw new Error('Invalid backup');

      const isBackup = Array.isArray(incoming.attempts) && incoming.ratings && typeof incoming.ratings === 'object';
      const ratings = !Array.isArray(incoming) ? Object.entries(incoming) : [];
      let next, message, closeWelcome = false;
      if (isBackup) {
        // Validate the source version before applying this page's defaults.
        TrinityStore.core({ retests: [], ...incoming });
        PowerhouseEvidence.validateBackup(incoming, allTopics().map(t => t.key), SUBJECTS, Object.keys(ATTEMPT_TYPE_NAMES), Object.keys(ERROR_NAMES), todayISO(), SYLLABUS_PLAN.map(row => row.id));
        if (!confirm(`Replace this browser’s ${state.attempts.length} attempts with ${incoming.attempts.length} imported attempts? Export your current backup first if needed.`)) {
          report('Import cancelled. Your current work was kept.');
          return;
        }
        // A native dialog can resume inside a task with an old storage snapshot.
        await new Promise(resolve => setTimeout(resolve, 0));
        requireCurrent();
        preserveCurrentLedger('pre-import');
        next = prepareCoreBackup(incoming);
        closeWelcome = true;
        message = 'Powerhouse backup imported successfully.';
      } else if (ratings.length && ratings.every(([key, value]) => /^(physics|chemistry|biology)\|\d+\|\d+$/.test(key) && [1, 2, 3].includes(Number(value)))) {
        next = { ...state, ratings: { ...state.ratings, ...incoming } };
        message = `${ratings.length} legacy ratings imported.`;
      } else {
        const { entries, reason } = mapDonatedTrackerToDaily(incoming);
        if (entries) {
          closeWelcome = true;
          next = { ...state, dailyEntries: [...state.dailyEntries, ...entries] };
          message = `${entries.length} legacy daily-progress rows imported.`;
        } else {
          const raw = localStorage.getItem(DONATED_TRACKER_ARCHIVE_KEY);
          const archive = raw === null ? [] : JSON.parse(raw);
          if (!Array.isArray(archive)) throw new Error('The legacy archive needs review');
          // Do not evict older unmapped work to make room for an unreviewed file.
          if (archive.length >= 10) throw new Error('The legacy archive is full. Keep the selected file for manual mapping');
          archive.unshift({ id: uid(), at: new Date().toISOString(), reason, payload: incoming });
          requireCurrent();
          if (localStorage.getItem(DONATED_TRACKER_ARCHIVE_KEY) !== raw) throw new Error('The legacy archive changed during import. Review it first');
          localStorage.setItem(DONATED_TRACKER_ARCHIVE_KEY, JSON.stringify(archive));
          archived = true;
          next = { ...state, legacyArchiveCount: archive.length };
          message = 'Legacy tracker data preserved in a local archive. Review subject mapping before merging.';
        }
      }

      // saveState reads the live ledger. Never leave an uncommitted candidate
      // in the editor or the paused recovery download after a refused write.
      saved = saveLedgerChange(next);
      if (!saved) throw new Error('Import could not be saved');
      committed();
      refreshAll();
      if ($('data-dialog').open) $('data-dialog').close();
      if (closeWelcome && $('welcome-dialog').open) $('welcome-dialog').close();
      if (isBackup && incoming.evidenceCycle && typeof evidenceCycle !== 'undefined') {
        evidenceCycle = PowerhouseEvidence.normalizeCycle(incoming.evidenceCycle, SUBJECTS, CYCLE_STEPS.length);
        saveCycle();
        renderCycle();
      }
      report(message);
    } catch (error) {
      if (backupImportActive !== request || !backupImportPrivate()) return;
      const reason = error instanceof SyntaxError ? 'Invalid JSON' : (error.message || 'Invalid backup').replace(/\.$/, '');
      if (saved) report('Backup saved. Reload to refresh this view.');
      else if (archived) report('The legacy file was archived, but the ledger count could not be saved.');
      else report(reason + '. Existing evidence was kept.');
    }
  };
  reader.onerror = () => { if (current()) report('Backup could not be read. Existing data was kept. The selected file remains available for private export.'); };
  if (status) status.textContent = 'Checking backup…';
  reader.readAsText(file);
}

function donatedTrackerRows(incoming) {
  if (Array.isArray(incoming?.dailyProgress)) return incoming.dailyProgress;
  if (Array.isArray(incoming?.daily_progress)) return incoming.daily_progress;
  if (Array.isArray(incoming?.progressData)) return incoming.progressData;
  if (Array.isArray(incoming?.progress_data)) return incoming.progress_data;
  if (Array.isArray(incoming) && incoming.some(row => row?.date)) return incoming;
  return [];
}

function mapDonatedTrackerToDaily(incoming) {
  const rows = donatedTrackerRows(incoming);
  if (!rows.length) throw new Error('Invalid backup');

  const subjectNames = incoming?.examSettings?.subjectNames || incoming?.subjectNames || incoming?.exam_settings?.subject_names || {};
  const keyMap = Object.create(null);
  Object.keys(subjectNames || {}).forEach(key => {
    const label = String(subjectNames[key] || '').toLowerCase();
    if (label.includes('physics')) keyMap[key] = 'physics';
    else if (label.includes('chem')) keyMap[key] = 'chemistry';
    else if (label.includes('bio')) keyMap[key] = 'biology';
  });
  ['physics','chemistry','biology'].forEach(key => keyMap[key] ||= key);

  // Never silently discard a populated subject from a legacy tracker.
  // If old keys such as ICT/Math are present and their labels do not tell us
  // whether they correspond to Chemistry/Biology, preserve the payload intact
  // for a later explicit mapping instead of partially importing it.
  const metaKeys = new Set(['date','entryId','timestamp','id','created_at','updated_at','user_id','progress_data','progressData']);
  const unknownPopulated = new Set();
  rows.forEach(row => {
    const source = row.progress_data || row.progressData || row;
    Object.entries(source || {}).forEach(([key, value]) => {
      if (metaKeys.has(key) || keyMap[key] || typeof value !== 'object' || value == null) return;
      const total = Object.values(value).reduce((sum, n) => sum + (Number(n) || 0), 0);
      if (total > 0) unknownPopulated.add(key);
    });
  });
  if (unknownPopulated.size) {
    return { reason: `Subject mapping required for: ${[...unknownPopulated].join(', ')}` };
  }

  const entries = [];
  rows.forEach(row => {
    const source = row.progress_data || row.progressData || row;
    const entry = { id: uid(), date: row.date || source.date || todayISO(), timestamp: row.created_at || row.timestamp || new Date().toISOString(), note:'Imported legacy tracker', ...blankDailyValues() };
    let changed = false;
    Object.entries(keyMap).forEach(([oldKey, subject]) => {
      const values = source?.[oldKey];
      if (!values || typeof values !== 'object') return;
      const candidates = {
        mcqs: Number(values.mcqs || 0),
        structured: Number(values.structured || values.structuredQuestions || 0),
        essays: Number(values.essays || 0),
        fullPapers: Number(values.fullPapers || values.full_papers || 0),
        retests: Number(values.retests || 0)
      };
      DAILY_FIELDS.forEach(field => {
        const n = Math.max(0, Number(candidates[field.id] || 0));
        entry[subject][field.id] += n;
        if (n > 0) changed = true;
      });
    });
    if (changed) entries.push(entry);
  });

  return entries.length ? { entries } : { reason: 'No safely mappable Bio/Chem/Physics output fields' };
}
