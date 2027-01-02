import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { coreRecord, saveAttempt, startPrivateWorkbench } from './workbench.mjs';

const commandCentre = '/al-performance-command-centre.html';
const original = { question: 'Fictional units A', date: '2026-07-01', earned: 2 };
const transfer = { type: 'fresh-transfer', question: 'Fictional units B', date: '2026-07-05', earned: 5, novel: true };
const delayed = { type: 'delayed-retest', question: 'Fictional units C', date: '2026-07-09', earned: 5, novel: true };

async function openLedger(page, path) {
  await page.goto(path);
  await page.locator('#app-tabs [data-panel="attempts"]').click();
}

test('the Command Centre respects the exact original and reopens both stages when transfer proof is deleted', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const first = await coreRecord(page);
  await openLedger(page, commandCentre);

  // A second poor answer on the same topic used to complete the first check.
  await saveAttempt(page, { ...original, question: 'Fictional units D', date: '2026-07-04' });
  const before = await coreRecord(page);
  const sourceId = before.attempts[1].id;
  expect(before.retests.slice(0, 2)).toEqual(first.retests);
  expect(before.retests).toHaveLength(4);
  await expect(page.locator('#kpi-due')).toHaveText('2');
  await expect(page.locator('#repair-due-badge')).toHaveText('2');

  await saveAttempt(page, { ...transfer, date: '2026-07-07' });
  await saveAttempt(page, { ...transfer, sourceId, date: '2026-07-07', earned: 3 });
  expect((await coreRecord(page)).retests).toEqual(before.retests);
  await page.locator('#app-tabs [data-panel="repairs"]').click();
  await page.locator(`[data-repair-source="${sourceId}"]`).click();
  await expect(page.locator('#attempt-dialog')).toBeVisible();
  await expect(page.locator('#attempt-question')).toHaveValue('');
  await expect(page.locator('#fs-source')).toHaveValue(sourceId);
  await expect(page.locator('#attempt-type')).toHaveValue('fresh-transfer');
  await expect(page.locator('#attempt-unaided')).not.toBeChecked();
  await expect(page.locator('#attempt-novel')).not.toBeChecked();
  await page.locator('#attempt-dialog').getByRole('button', { name: 'Cancel' }).click();
  await page.locator('#app-tabs [data-panel="attempts"]').click();

  await saveAttempt(page, { ...transfer, sourceId, question: 'Fictional units E', date: '2026-07-08' });
  const linked = await coreRecord(page);
  const transferId = linked.attempts.at(-1).id;
  expect(linked.retests.slice(0, 2)).toEqual(first.retests);
  expect(linked.retests[2].completedByAttemptId).toBe(transferId);
  expect(linked.retests[3].due).toBe('2026-07-12');

  await openLedger(page, '/index.html');
  await saveAttempt(page, { ...delayed, sourceId, date: '2026-07-12' });
  const completed = await coreRecord(page);
  expect(completed.retests[3].completedByAttemptId).toBe(completed.attempts.at(-1).id);

  await openLedger(page, commandCentre);
  page.once('dialog', dialog => dialog.accept());
  await page.locator(`[data-delete-attempt="${transferId}"]`).click();
  await expect(page.locator(`[data-delete-attempt="${transferId}"]`)).toHaveCount(0);
  await page.reload();
  const reopened = await coreRecord(page);
  expect(reopened.retests).toEqual(before.retests);
  expect(reopened.attempts).toEqual(completed.attempts.filter(a => a.id !== transferId));
});

test('clearing a link in V22 stays cleared after another save and reload', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const first = await coreRecord(page);
  const sourceId = first.attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId });
  await saveAttempt(page, { ...delayed, sourceId });
  const completed = await coreRecord(page);
  expect(completed.retests).toHaveLength(2);
  expect(completed.retests.every(row => row.completedAt)).toBe(true);
  const id = completed.attempts[1].id;
  await page.locator(`[data-v6-edit="${id}"]`).click();
  await expect(page.locator('#fs-source')).toHaveValue(sourceId);
  await page.locator('#fs-source').selectOption('');
  await page.locator('#attempt-form button[type="submit"]').click();
  await expect(page.locator('#attempt-dialog')).toBeHidden();
  await saveAttempt(page, { question: 'Fictional independent item', date: '2026-07-13', earned: 5 });
  await page.reload();
  const after = await coreRecord(page);
  expect(after.attempts.find(a => a.id === id).sourceAttemptId).toBeNull();
  expect(after.retests).toEqual(first.retests);
  await expect(page.locator('#repair-due-badge')).toHaveText('1');
});

const recoveryKey = 'al_performance_powerhouse_v4_recovery';

async function refuseWrites(page, prefix = 'al_performance_powerhouse_v4__trinity_claim_v1:') {
  await page.evaluate(blocked => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith(blocked)) {
        throw new DOMException('Simulated quota failure', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  }, prefix);
}

test('a refused Command Centre save keeps the form open and the last committed evidence intact', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await openLedger(page, commandCentre);
  const before = await coreRecord(page);
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-question').fill('Fictional unsaved solution');
  await page.locator('#marks-earned').fill('5');
  await page.locator('#marks-total').fill('5');
  await page.locator('#attempt-minutes').fill('3');
  await refuseWrites(page);
  await page.locator('#attempt-form button[type="submit"]').click();
  await expect(page.locator('#trinity-data-status')).toHaveAttribute('data-paused', 'true');
  await expect(page.locator('#attempt-dialog')).toBeVisible();
  await expect(page.locator('#attempt-question')).toHaveValue('Fictional unsaved solution');
  expect(errors).toEqual([]);
  expect(await coreRecord(page)).toEqual(before);
  await page.reload();
  expect(await coreRecord(page)).toEqual(before);
});

for (const path of ['/index.html', commandCentre]) {
  test(`a refused deletion preserves the saved and in-memory recovery copies on ${path}`, async ({ page }) => {
    await startPrivateWorkbench(page);
    await saveAttempt(page, original);
    const sourceId = (await coreRecord(page)).attempts[0].id;
    await saveAttempt(page, { ...transfer, sourceId });
    if (path === commandCentre) await openLedger(page, path);
    const before = await coreRecord(page);
    await refuseWrites(page);
    page.once('dialog', dialog => dialog.accept());
    await page.locator(`[data-delete-attempt="${sourceId}"]`).click();
    await expect(page.locator('#trinity-data-status')).toHaveAttribute('data-paused', 'true');
    expect(await coreRecord(page)).toEqual(before);

    // The paused export includes the live state. A reload alone would mask a failed rollback.
    await page.locator('#data-btn').click();
    const recovery = JSON.parse(await downloadLedger(page));
    expect(recovery.inMemoryDraft.attempts).toEqual(before.attempts);
    expect(recovery.inMemoryDraft.retests).toEqual(before.retests);
  });
}

async function downloadLedger(page) {
  const downloading = page.waitForEvent('download');
  await page.locator('#export-data').click();
  return readFile(await (await downloading).path());
}

async function reviewBackup(page, buffer, accept) {
  const prompt = page.waitForEvent('dialog');
  const upload = page.locator('#import-file').setInputFiles({
    name: 'fictional-backup.json', mimeType: 'application/json', buffer
  });
  const dialog = await prompt;
  const message = dialog.message();
  if (accept) await dialog.accept();
  else await dialog.dismiss();
  await upload;
  expect(dialog.type()).toBe('confirm');
  return message;
}

test('the Command Centre can cancel and then restore the same V22 backup with exact retest links', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId });
  await page.locator('#data-btn').click();
  const backup = await downloadLedger(page);
  const exported = JSON.parse(backup);
  expect(exported.retests[0].completedByAttemptId).toBe(exported.attempts[1].id);

  await openLedger(page, commandCentre);
  await saveAttempt(page, { ...delayed, sourceId });
  const before = await coreRecord(page);
  await page.locator('#data-btn').click();
  expect(await reviewBackup(page, backup, false)).toContain('3 attempts with 2 imported attempts');
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('cancelled');
  expect(await coreRecord(page)).toEqual(before);

  await reviewBackup(page, backup, true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await openLedger(page, '/index.html');
  const restored = await coreRecord(page);
  expect(restored.attempts).toEqual(exported.attempts);
  expect(restored.retests).toEqual(exported.retests);
  await expect(page.locator('#repair-due-badge')).toHaveText('1');
});

test('a refused backup replacement keeps the Command Centre recovery download intact', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await openLedger(page, commandCentre);
  const before = await coreRecord(page);
  const empty = Buffer.from(JSON.stringify({ ...before, attempts: [], retests: [] }));
  await refuseWrites(page);
  await page.locator('#data-btn').click();
  await reviewBackup(page, empty, true);
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('could not be saved');
  await expect(page.locator('#trinity-data-status')).toHaveAttribute('data-paused', 'true');
  expect(await coreRecord(page)).toEqual(before);
  const recovery = JSON.parse(await downloadLedger(page));
  expect(recovery.inMemoryDraft.attempts).toEqual(before.attempts);
  expect(recovery.inMemoryDraft.retests).toEqual(before.retests);
});

async function requestReset(page) {
  page.once('dialog', dialog => dialog.accept('RESET'));
  await page.locator('#reset-data').click();
}

for (const path of ['/index.html', commandCentre]) {
  test(`a blocked recovery snapshot stops import and reset but permits export on ${path}`, async ({ page }) => {
    await startPrivateWorkbench(page);
    await saveAttempt(page, original);
    if (path === commandCentre) await openLedger(page, path);
    const before = await coreRecord(page);
    const empty = Buffer.from(JSON.stringify({ ...before, attempts: [], retests: [] }));
    await refuseWrites(page, recoveryKey);
    await page.locator('#data-btn').click();
    const status = page.locator('#data-dialog .backup-import-status');
    await reviewBackup(page, empty, true);
    await expect(status).toContainText('Could not save a recovery snapshot');
    expect(await coreRecord(page)).toEqual(before);
    await requestReset(page);
    await expect(status).toContainText('Reset stopped');
    expect(await coreRecord(page)).toEqual(before);
    const exported = JSON.parse(await downloadLedger(page));
    expect(exported.attempts).toEqual(before.attempts);
    expect(exported.retests).toEqual(before.retests);
  });
}

test('a refused reset keeps the live Command Centre ledger in the paused download', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await openLedger(page, commandCentre);
  const before = await coreRecord(page);
  await refuseWrites(page);
  await page.locator('#data-btn').click();
  await requestReset(page);
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('Reset could not be saved');
  const recovery = JSON.parse(await downloadLedger(page));
  expect(recovery.inMemoryDraft.attempts).toEqual(before.attempts);
  expect(recovery.inMemoryDraft.retests).toEqual(before.retests);
  expect(await coreRecord(page)).toEqual(before);
});

test('a recovery selection cannot switch to another snapshot after a refused reset in a second tab', async ({ page, context }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId });
  const linked = await coreRecord(page);
  const transferId = linked.attempts[1].id;
  expect(linked.retests[0].completedByAttemptId).toBe(transferId);

  // Keep the linked version in recovery and remove the link from the working copy.
  await page.locator(`[data-v6-edit="${transferId}"]`).click();
  await page.locator('#fs-source').selectOption('');
  await page.locator('#attempt-form button[type="submit"]').click();
  await expect(page.locator('#attempt-dialog')).toBeHidden();
  const current = await coreRecord(page);
  expect(current.retests.every(row => !row.completedAt)).toBe(true);
  await page.locator('#data-btn').click();
  const picker = page.locator('#v6-recovery-select');
  await expect(picker.locator('option:checked')).toContainText('pre-attempt-edit');

  // The snapshot fits but the ledger write fails. Both copies have two attempts.
  const other = await context.newPage();
  await other.goto('/index.html');
  await refuseWrites(other);
  await other.locator('#data-btn').click();
  await requestReset(other);
  await expect(other.locator('#data-dialog .backup-import-status')).toContainText('Reset could not be saved');
  await other.close();
  const history = () => page.evaluate(key => localStorage.getItem(key), recoveryKey);
  const saved = await history();
  expect(JSON.parse(saved).map(row => row.label)).toEqual(['pre-reset', 'pre-attempt-edit']);
  expect(await coreRecord(page)).toEqual(current);

  const restore = page.locator('#v6-restore-recovery');
  const prompts = [];
  page.on('dialog', dialog => { prompts.push(dialog.message()); return dialog.accept(); });
  await restore.click();
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('Recovery snapshots changed');
  await expect(restore).toBeDisabled();
  expect(prompts).toHaveLength(0);
  expect(await history()).toBe(saved);
  expect(await coreRecord(page)).toEqual(current);

  await page.locator('#data-dialog [data-close-data]').click();
  await page.locator('#data-btn').click();
  await picker.selectOption('1');
  await expect(picker.locator('option:checked')).toContainText('pre-attempt-edit');
  await restore.click();
  await expect(page.locator('#data-dialog')).toBeHidden();
  expect(prompts).toHaveLength(1);
  await page.reload();
  const restored = await coreRecord(page);
  expect(restored.attempts).toEqual(linked.attempts);
  expect(restored.retests).toEqual(linked.retests);
});

test('V22 can undo a reset with exact proof links and the original evidence cycle', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId });
  const before = await coreRecord(page);
  await page.locator('#app-tabs [data-panel="command"]').click();
  await page.locator('#cycle-subject').selectOption('physics');
  await page.locator('#data-btn').click();
  await requestReset(page);
  await expect(page.locator('#welcome-dialog')).toBeVisible();
  expect((await coreRecord(page)).attempts).toEqual([]);

  await startPrivateWorkbench(page);
  await page.locator('#app-tabs [data-panel="command"]').click();
  await page.locator('#cycle-subject').selectOption('biology');
  await page.locator('#data-btn').click();
  await expect(page.locator('#v6-recovery-select option:checked')).toContainText('pre-reset');
  await refuseWrites(page, recoveryKey);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#v6-restore-recovery').click();
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('Could not restore');
  expect((await coreRecord(page)).attempts).toEqual([]);

  // A fresh page removes the simulated quota error. The same snapshot is still available.
  await page.reload();
  await page.locator('#data-btn').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#v6-restore-recovery').click();
  await expect(page.locator('#data-dialog')).toBeHidden();
  await page.reload();
  const restored = await coreRecord(page);
  expect(restored.attempts).toEqual(before.attempts);
  expect(restored.retests).toEqual(before.retests);
  await expect(page.locator('#cycle-subject')).toHaveValue('physics');
});

test('a transfer linked only by its restored check follows the original in the ledger and CSV', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await saveAttempt(page, { ...original, question: 'Fictional units D' });
  const [first, other] = (await coreRecord(page)).attempts;
  await saveAttempt(page, { ...transfer, sourceId: first.id });
  const backup = await coreRecord(page);
  const answer = backup.attempts[2];
  delete answer.sourceAttemptId;
  delete answer.chainId;
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await openLedger(page, '/index.html');

  const row = page.locator(`[data-attempt-id="${answer.id}"]`);
  await expect(row.locator('.v14-stage')).toHaveText('Delayed retest ready');
  await row.getByRole('button', { name: 'Inspect evidence chain' }).click();
  await expect(page.locator('#v7-original')).toHaveValue(first.id);
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Check the stated unit');
  await form.locator('[name=repair]').fill('Convert milliseconds first');
  await form.locator('[name=markingSource]').fill('Fictional disputed key');
  await form.locator('[name=keyHold]').check();
  await form.locator('button[type=submit]').click();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-ledger-stage').selectOption('repair');
  await expect(row.locator('.v14-stage')).toHaveText('Marking key on verification hold');
  await expect(page.locator('#attempt-table-body tr')).toHaveCount(2);
  const download = page.waitForEvent('download');
  await page.locator('#v6-csv').click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain(first.question);
  expect(csv).toContain(answer.question);
  expect(csv).not.toContain(other.question);
  const saved = await coreRecord(page);
  expect(saved.attempts).toEqual(backup.attempts);
  expect(saved.retests).toEqual(backup.retests);
});

test('Retest ready and its CSV include a saved verification chain from day seven', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-11T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { type: 'reattempt', question: 'Fictional retry', date: '2026-07-02', earned: 5, sourceId });
  await saveAttempt(page, { ...transfer, sourceId });
  await saveAttempt(page, { question: 'Fictional separate item', date: '2026-07-06', earned: 5 });
  const before = await coreRecord(page);
  const [, repeat, fresh, unrelated] = before.attempts;

  await page.locator('#app-tabs [data-panel="repairs"]').click();
  await page.locator('#v7-original').selectOption(sourceId);
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Missed a prefix');
  await form.locator('[name=repair]').fill('Convert milliseconds first');
  await form.locator('[name=markingSource]').fill('Fictional key');
  await form.locator('[name=reattemptId]').selectOption(repeat.id);
  await form.locator('[name=transferId]').selectOption(fresh.id);
  await form.locator('button[type=submit]').click();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  const filter = page.locator('#v14-ledger-stage');
  const rows = page.locator('#attempt-table-body [data-attempt-id]');
  await filter.selectOption('waiting');
  await expect(rows.locator('.v14-stage')).toHaveText(Array(3).fill('Delayed retest from 2026-07-12'));
  await expect(page.locator('#rc-summary [data-rc-group="waiting"] strong')).toHaveText('1');
  await filter.selectOption('ready');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('#v6-csv')).toBeDisabled();

  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await openLedger(page, '/index.html');
  await expect(page.locator('#rc-summary [data-rc-group="due"] strong')).toHaveText('1');
  await filter.selectOption('waiting');
  await expect(rows).toHaveCount(0);
  await filter.selectOption('ready');
  await expect(rows.locator('.v14-stage')).toHaveText(Array(3).fill('Delayed retest ready'));
  const download = page.waitForEvent('download');
  await page.locator('#v6-csv').click();
  const csv = await readFile(await (await download).path(), 'utf8');
  for (const attempt of [original, repeat, fresh]) expect(csv).toContain(attempt.question);
  expect(csv).not.toContain(unrelated.question);
  const saved = await coreRecord(page);
  expect(saved.attempts).toEqual(before.attempts);
  expect(saved.retests).toEqual(before.retests);
});

test('restored checks appear for their original and cannot close another repair on the same topic', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await saveAttempt(page, { ...original, question: 'Fictional units D' });
  const [first, other] = (await coreRecord(page)).attempts;
  await saveAttempt(page, { question: 'Fictional paper check', date: '2026-07-02', earned: 5 });
  await saveAttempt(page, { ...transfer, sourceId: first.id });
  await saveAttempt(page, { ...delayed, sourceId: first.id, date: '2026-07-12' });
  const backup = await coreRecord(page);
  const [, , repeat, fresh, later] = backup.attempts;
  for (const answer of [fresh, later]) {
    delete answer.sourceAttemptId;
    delete answer.chainId;
  }
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await page.reload();
  await page.locator('#app-tabs [data-panel="repairs"]').click();
  const source = page.locator('#v7-original');
  const review = page.locator('#v25-check-review');
  await source.selectOption(first.id);
  await expect(review).toContainText(fresh.question);
  await expect(review).toContainText(later.question);
  await source.selectOption(other.id);
  await expect(review).toBeHidden();

  // A manual selection must still respect the assignments in the restored backup.
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Check the prefix');
  await form.locator('[name=diagnosis]').fill('Missed a unit conversion');
  await form.locator('[name=repair]').fill('Convert to seconds');
  await form.locator('[name=markingSource]').fill('Fictional key');
  await form.locator('[name=reattemptId]').selectOption(repeat.id);
  await form.locator('[name=transferId]').selectOption(fresh.id);
  await form.locator('[name=delayedId]').selectOption(later.id);
  await form.locator('[name=confirmSkill]').check();
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('This check is linked to another original attempt');
  await expect(page.locator('#v7-verification')).toContainText('0 retained chosen weaknesses / 1 recorded chains');
  await openLedger(page, '/index.html');
  await expect(page.locator(`[data-attempt-id="${other.id}"] .v14-stage`)).toHaveText('Fresh transfer needed');
  const saved = await coreRecord(page);
  expect(saved.attempts).toEqual(backup.attempts);
  expect(saved.retests).toEqual(backup.retests);
});

test('after two failures the restored repair only offers the pass since the latest failure', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-17T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...original, type: 'reattempt', sourceId, date: '2026-07-02', earned: 5 });
  await saveAttempt(page, { ...transfer, sourceId });
  await saveAttempt(page, { ...delayed, sourceId, date: '2026-07-12' });
  const backup = await coreRecord(page);
  const [, repeat, fresh, later] = backup.attempts;
  for (const [day, earned] of [[13, 2], [14, 5], [15, 2], [16, 5]]) {
    backup.attempts.push({
      ...repeat, id: `retry-${day}`, date: `2026-07-${day}`, question: `Fictional retry ${day}`,
      earned, error: earned < 5 ? 'M' : ''
    });
  }
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await page.reload();
  await page.locator('#app-tabs [data-panel="repairs"]').click();
  await page.locator('#v7-original').selectOption(sourceId);
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Missed the prefix');
  await form.locator('[name=repair]').fill('Convert to seconds');
  await form.locator('[name=markingSource]').fill('Fictional key');
  await form.locator('[name=reattemptId]').selectOption(repeat.id);
  await form.locator('[name=transferId]').selectOption(fresh.id);
  await form.locator('[name=delayedId]').selectOption(later.id);
  await form.locator('[name=confirmSkill]').check();
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('Chosen weakness reopened by a later failed check');
  const review = form.locator('#v25-check-review');
  await expect(review.locator('li').filter({ hasText: 'Fictional retry 14' })).toContainText('before the failed check on 2026-07-15');
  await expect(review.locator('[data-check-id]')).toHaveCount(1);
  await review.locator('[data-check-id="retry-16"]').click();
  await expect(form.locator('[name=reattemptId]')).toHaveValue('retry-16');
  await expect(form.locator('[name=confirmSkill]')).not.toBeChecked();
  const saved = await coreRecord(page);
  expect(saved.attempts).toEqual(backup.attempts);
  expect(saved.retests).toEqual(backup.retests);
});

test('moving a legacy transfer keeps its backup restorable and clearing it removes both links', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await saveAttempt(page, { ...original, question: 'Fictional units D', date: '2026-07-02' });
  const [first, second] = (await coreRecord(page)).attempts;
  await saveAttempt(page, { ...transfer, sourceId: first.id });
  await saveAttempt(page, { ...delayed, sourceId: first.id });

  // The older backup identifies the original through the check and its completed retest.
  const legacy = await coreRecord(page);
  const check = legacy.attempts[2];
  check.chainId = first.id;
  check.sourceAttemptId = null;
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(legacy)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await openLedger(page, '/index.html');

  async function changeSource(from, to) {
    await page.locator(`[data-v6-edit="${check.id}"]`).click();
    await expect(page.locator('#attempt-dialog')).toBeVisible();
    await expect(page.locator('#v6-edit-id')).toHaveValue(check.id);
    await expect(page.locator('#fs-source')).toHaveValue(from);
    await page.locator('#fs-source').selectOption(to);
    await page.locator('#attempt-form button[type="submit"]').click();
    await expect(page.locator('#attempt-dialog')).toBeHidden();
    return coreRecord(page);
  }
  const moved = await changeSource(first.id, second.id);
  expect(moved.attempts[2]).toMatchObject({ id: check.id, sourceAttemptId: second.id, chainId: second.id });
  expect(moved.retests.map(row => row.id)).toEqual(legacy.retests.map(row => row.id));
  expect(moved.retests.filter(row => row.completedAt)).toEqual([
    expect.objectContaining({ sourceAttemptId: second.id, stage: 1, completedByAttemptId: check.id })
  ]);
  const prior = await page.evaluate(key => JSON.parse(localStorage.getItem(key))[0].state, recoveryKey);
  expect(prior.attempts[2]).toEqual(check);
  expect(prior.retests).toEqual(legacy.retests);

  await page.locator('#data-btn').click();
  const backup = await downloadLedger(page);
  await page.locator('#data-dialog [data-close-data]').click();
  const cleared = await changeSource(second.id, '');
  expect(cleared.attempts[2]).toMatchObject({ id: check.id, sourceAttemptId: null, chainId: null });
  expect(cleared.retests.every(row => !row.completedAt)).toBe(true);

  await page.locator('#data-btn').click();
  await reviewBackup(page, backup, true);
  await expect(page.locator('#data-dialog')).toBeHidden();
  await page.reload();
  const restored = await coreRecord(page);
  expect(restored.attempts).toEqual(moved.attempts);
  expect(restored.retests).toEqual(moved.retests);
});

test('an invalid transfer cannot replace saved work through either backup picker', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId });
  const before = await coreRecord(page);
  expect(before.retests[0].completedByAttemptId).toBe(before.attempts[1].id);
  const invalid = structuredClone(before);
  Object.assign(invalid.attempts[1], { earned: 0, trustedEarned: null, error: 'M' });
  const buffer = Buffer.from(' \n' + JSON.stringify(invalid) + '\n ');
  const file = { name: 'fictional-stale-proof.json', mimeType: 'application/json', buffer };
  const prompts = [];
  page.on('dialog', dialog => { prompts.push(dialog.message()); return dialog.dismiss(); });

  await page.locator('#data-btn').click();
  await page.locator('#import-file').setInputFiles(file);
  await expect(page.locator('#data-dialog .backup-import-status')).toContainText('retest answer');
  expect(await coreRecord(page)).toEqual(before);
  await page.locator('#data-dialog [data-close-data]').click();

  const details = page.locator('#trinity-data-status details');
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#trinity-export-incoming').click();
  expect(await readFile(await (await downloading).path())).toEqual(buffer);

  await page.locator('#trinity-core-file').setInputFiles(file);
  await expect(page.locator('#trinity-restore-message')).toContainText('retest answer');
  expect(prompts).toEqual([]);
  await page.reload();
  expect(await coreRecord(page)).toEqual(before);
});

for (const [path, panel] of [['/index.html', 'review'], [commandCentre, 'repairs']]) {
  test(`returning from ${panel} shows Command at the top immediately on ${path}`, async ({ page }) => {
    await startPrivateWorkbench(page);
    await saveAttempt(page, original);
    if (path === commandCentre) await page.goto(path);
    const before = await coreRecord(page);

    for (const reducedMotion of ['reduce', 'no-preference']) {
      await page.emulateMedia({ reducedMotion });
      await page.locator(`#app-tabs [data-panel="${panel}"]`).click();
      // Use the page default when revealing off-screen content. Forcing instant
      // scrolling here would hide an animation that can move a button mid-click.
      const offsets = await page.locator('#app-tabs [data-panel="command"]').evaluate(tab => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const previous = window.scrollY;
        tab.click();
        return { previous, current: window.scrollY };
      });
      expect(offsets.previous, reducedMotion).toBeGreaterThan(0);
      expect(offsets.current, reducedMotion).toBe(0);
      await expect(page.locator('#panel-command')).toBeVisible();
    }
    expect((await coreRecord(page)).retests).toEqual(before.retests);
  });
}

test('restoring date-only history keeps the transfer due across the practice desk, review and backup comparison', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const backup = await coreRecord(page);
  for (const row of backup.retests) row.completedAt = row.due;
  const transferDue = backup.retests.find(row => row.stage === 1).due;
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();

  // Compare two fictional copies without connecting an account or uploading anything.
  await page.route('**/api/powerhouse', route => route.fulfill({
    json: { accountKey: 'fictional', revision: 1, snapshot: backup }
  }));
  await page.reload();
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  await expect(page.locator('#repair-due-badge')).toHaveText('1');
  await page.locator('#app-tabs [data-panel="review"]').click();
  const tasks = page.locator('#next-study-block article');
  await expect(tasks.filter({ hasText: 'Fresh transfer' })).toContainText(transferDue);
  await expect(tasks.filter({ hasText: 'Delayed retest' })).toHaveCount(0);
  const downloading = page.waitForEvent('download');
  await page.locator('#v12-summary-export').click();
  const text = await readFile(await (await downloading).path(), 'utf8');
  expect(JSON.parse(text)).toMatchObject({ seven: { due: 1 }, thirty: { due: 1 } });
  expect(text).not.toContain(original.question);
  expect(text).not.toContain(backup.attempts[0].id);

  // Both checks are open, but only the transfer can be attempted now.
  await page.locator('#app-tabs [data-panel="command"]').click();
  await page.locator('#v6-connect').click();
  await expect(page.locator('#v6-local-count')).toContainText('2 open retests');
  await expect(page.locator('#v6-cloud-count')).toContainText('2 open retests');
  expect((await coreRecord(page)).retests).toEqual(backup.retests);
});

test('an older backup waits four days after a late transfer on both desks', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-11T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...transfer, sourceId, date: '2026-07-08' });
  const backup = await coreRecord(page);
  const check = backup.retests.find(row => row.stage === 2);
  expect(check.due).toBe('2026-07-12');
  check.due = '2026-07-08';
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();

  for (const path of [commandCentre, '/index.html']) {
    await page.goto(path);
    await expect(page.locator('#repair-due-badge')).toHaveText('0');
    await expect(page.locator('#retest-queue [data-retest-source]')).toHaveText('due 2026-07-12');
    expect((await coreRecord(page)).retests).toEqual(backup.retests);
  }
  await expect(page.locator('#practice-due')).toContainText('0 linked checks due');
  await expect(page.locator('[data-attempt-id="' + sourceId + '"] .v14-stage')).toContainText('eligibility pending');
  await expect(page.locator('#next-study-block article').filter({ hasText: 'Delayed retest' })).toContainText('2026-07-12');

  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await openLedger(page, '/index.html');
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  await saveAttempt(page, { ...delayed, sourceId, date: '2026-07-12' });
  const after = await coreRecord(page);
  expect(after.retests.find(row => row.id === check.id)).toMatchObject({
    completedByAttemptId: after.attempts.at(-1).id, completedAt: '2026-07-12'
  });
});

test('both desks save early answers without closing a later restored check', async ({ page }) => {
  test.setTimeout(90_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const backup = await coreRecord(page);
  const sourceId = backup.attempts[0].id;
  const [first, second] = backup.retests;
  first.due = '2026-07-06';
  second.due = '2026-07-13';
  await page.locator('#data-btn').click();
  await reviewBackup(page, Buffer.from(JSON.stringify(backup)), true);
  await expect(page.locator('#data-dialog')).toBeHidden();

  await openLedger(page, '/index.html');
  await page.locator(`[data-v6-edit="${sourceId}"]`).click();
  const note = 'Fictional correction to the units note.';
  await page.locator('#attempt-note').fill(note);
  await page.locator('#attempt-form button[type="submit"]').click();
  await expect(page.locator('#attempt-dialog')).toBeHidden();
  const edited = await coreRecord(page);
  expect(edited.attempts[0]).toMatchObject({ id: sourceId, note });
  expect(edited.retests).toEqual(backup.retests);

  await openLedger(page, commandCentre);
  await saveAttempt(page, { ...transfer, sourceId });
  expect((await coreRecord(page)).retests).toEqual(backup.retests);
  await saveAttempt(page, { ...transfer, sourceId, date: first.due, question: 'Fictional units D' });
  const linked = await coreRecord(page);
  expect(linked.retests[0].completedByAttemptId).toBe(linked.attempts[2].id);
  expect(linked.retests[1]).toEqual(second);

  await openLedger(page, '/index.html');
  await saveAttempt(page, { ...delayed, sourceId, date: '2026-07-12' });
  expect((await coreRecord(page)).retests).toEqual(linked.retests);
  await saveAttempt(page, { ...delayed, sourceId, date: second.due, question: 'Fictional units E' });
  await page.reload();
  const saved = await coreRecord(page);
  expect(saved.attempts).toHaveLength(5);
  expect(saved.retests.map(r => [r.id, r.due, r.completedByAttemptId])).toEqual([
    [first.id, first.due, saved.attempts[2].id],
    [second.id, second.due, saved.attempts[4].id]
  ]);
});

test('saved marking holds govern the ledger and retest suggestions across tabs and reloads', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date('2026-10-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, { ...original, type:'reattempt', date:'2026-07-02', earned:5, sourceId });
  const before = await coreRecord(page);
  const key = 'alpp_verification_chains_v7';
  const legacy = JSON.stringify({ [sourceId]: {
    originalId: sourceId, skill: 'Units', diagnosis: 'Wrong prefix', repair: 'Convert to seconds',
    markingSource: 'Fictional key', keyHold: true, reattemptId: before.attempts[1].id
  } });
  await page.evaluate(({ key, legacy }) => {
    localStorage.setItem(key, legacy);
    localStorage.setItem('alpp_calendar_projection_v1', JSON.stringify({
      schema: 'powerhouse-calendar-v1', timezone: 'Asia/Colombo', fetchedAt: '2026-10-12T07:00:00+05:30',
      startDate: '2026-10-12', endDate: '2026-10-13', events: [{
        id: 'block', kind: 'study', title: 'Fictional block',
        start: '2026-10-12T14:00:00+05:30', end: '2026-10-12T17:00:00+05:30'
      }]
    }));
  }, { key, legacy });
  await page.reload();

  const stage = tab => tab.locator(`[data-attempt-id="${sourceId}"] .v14-stage`);
  const plans = tab => tab.locator('#v8-planning .v8-task').filter({ hasText: original.question });
  const next = tab => tab.locator('#next-study-block article').filter({ hasText: 'Fresh transfer' });
  await expect(stage(page)).toHaveText('Marking key on verification hold');
  await expect(page.locator('#v8-planning')).toContainText('Fictional block');
  await expect(plans(page)).toHaveCount(0);
  await expect(page.locator('#next-study-block')).toContainText('verification hold');
  await expect(next(page)).toHaveCount(0);

  // A scheduled check remains in the backup, but a disputed key cannot be used yet.
  const offers = tab => tab.locator('#retest-queue [data-retest-source], #repair-transfer-list [data-repair-source]');
  await expect(page.locator('#practice-due')).toContainText('0 linked checks due');
  await expect(page.locator('#repair-due-badge')).toHaveText('0');
  await expect(offers(page)).toHaveCount(0);
  await expect(page.locator('#repair-transfer-list')).toContainText('on hold');
  await expect(page.locator('#v10-summary')).toContainText('0 actionable checks due');
  await page.locator('#app-tabs [data-panel="review"]').click();
  const download = page.waitForEvent('download');
  await page.locator('#v12-summary-export').click();
  const summary = await readFile(await (await download).path(), 'utf8');
  expect(JSON.parse(summary)).toMatchObject({ seven: { due: 0 }, thirty: { due: 0 } });
  expect(summary).not.toContain(sourceId);
  expect(summary).not.toContain('Fictional key');
  await page.getByText('Weekly report & four-week trend', { exact: true }).click();
  await page.locator('#v6-review-copy').click();
  await expect(page.locator('#v6-copy-text')).toContainText('Next action: review the marking source');
  await page.locator('#v6-copy-dialog [data-v6-close]').first().click();

  const other = await page.context().newPage();
  await other.goto('/index.html#course');
  await expect(stage(other)).toHaveText('Marking key on verification hold');
  await other.locator('#target-date').fill('2027-09-17');
  await page.bringToFront();
  await page.locator('#app-tabs [data-panel="repairs"]').click();
  await page.locator('#v7-original').selectOption(sourceId);
  const form = page.locator('#v7-form');
  await form.locator('[name=keyHold]').uncheck();
  await expect(offers(page)).toHaveCount(0);
  await expect(stage(page)).toHaveText('Marking key on verification hold');
  await expect(plans(page)).toHaveCount(0);
  await form.locator('button[type=submit]').click();
  await expect(stage(page)).toHaveText('Fresh transfer needed');
  await expect(plans(page)).toContainText('Fresh transfer');
  await expect(next(page)).toHaveCount(1);
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  await expect(page.locator('#repair-due-badge')).toHaveText('1');
  await expect(offers(page)).toHaveCount(2);
  await expect(page.locator('#v10-summary')).toContainText('1 actionable check due');

  await other.bringToFront();
  await expect(stage(other)).toContainText('Verification paused');
  await expect(other.locator('.v7-notice')).toContainText('Another tab changed this ledger');
  await expect(other.locator('#v8-planning')).toContainText('Attempt suggestions paused');
  await expect(other.locator('#next-study-block')).toContainText('Attempt suggestions paused');
  await expect(other.locator('#practice-due')).toContainText('paused');
  await expect(other.locator('#v12-summary-export')).toBeDisabled();
  await expect(offers(other)).toHaveCount(0);
  await expect(other.locator('#target-date')).toHaveValue('2027-09-17');
  await other.close();

  await page.reload();
  await expect(stage(page)).toHaveText('Fresh transfer needed');
  await expect(plans(page)).toContainText('Fresh transfer');
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-ledger-stage').selectOption('transfer');
  await expect(stage(page)).toHaveText('Fresh transfer needed');
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(legacy);
  expect(await coreRecord(page)).toEqual(before);
});

test('holding one delayed check leaves the other question on the same topic due', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  await saveAttempt(page, { ...original, question: 'Fictional units D' });
  const [first, second] = (await coreRecord(page)).attempts;
  await saveAttempt(page, { ...transfer, sourceId: first.id });
  const before = await coreRecord(page);
  await expect(page.locator('#practice-due')).toContainText('2 linked checks due');

  await page.locator('#app-tabs [data-panel="repairs"]').click();
  await page.locator('#v7-original').selectOption(first.id);
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Check units against the stated key');
  await form.locator('[name=repair]').fill('Convert milliseconds first');
  await form.locator('[name=markingSource]').fill('Fictional disputed key');
  await form.locator('[name=keyHold]').check();
  await expect(page.locator('#repair-due-badge')).toHaveText('2');
  await form.locator('button[type=submit]').click();

  const remaining = page.locator('#repair-transfer-list [data-repair-source]');
  await expect(remaining).toHaveCount(1);
  await expect(remaining).toHaveAttribute('data-repair-source', second.id);
  await expect(remaining).toHaveAttribute('data-repair-type', 'fresh-transfer');
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  await page.locator('#data-btn').click();
  const download = page.waitForEvent('download');
  await page.locator('#weekly-report').click();
  const report = await readFile(await (await download).path(), 'utf8');
  expect(report).toContain('Due unfinished checks: 1');
  expect(await coreRecord(page)).toEqual(before);
});

test('Share-safe return permits a linked retest but still catches a real change in another tab', async ({ page, context }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const before = await coreRecord(page);
  const sourceId = before.attempts[0].id;
  const share = page.getByRole('button', { name: 'Toggle share-safe mode' });
  const status = page.locator('#trinity-data-status');

  // Hide private controls without treating the temporary empty view as lost data.
  await share.click();
  await expect(page.locator('#v12-summary-export')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(original.question);
  await page.locator('#share-safe-return').click();
  await expect(status).toHaveAttribute('data-paused', 'false');
  await expect(page.locator('#practice-due')).toContainText('1 linked check due');
  expect(await coreRecord(page)).toEqual(before);

  // A second tab keeps this baseline while the first records the transfer.
  const other = await context.newPage();
  await other.goto('/index.html');
  await expect(other.locator('#practice-due')).toContainText('1 linked check due');
  await other.getByRole('button', { name: 'Toggle share-safe mode' }).click();
  await expect(other.locator('#share-safe-return')).toBeVisible();
  await page.bringToFront();
  await saveAttempt(page, { ...transfer, sourceId });
  const after = await coreRecord(page);
  expect(after.retests.find(row => row.stage === 1).completedByAttemptId).toBe(after.attempts[1].id);
  await other.bringToFront();
  await other.locator('#share-safe-return').click();
  await expect(other.locator('#trinity-data-status')).toHaveAttribute('data-paused', 'true');
  await expect(other.locator('#v12-summary-export')).toBeDisabled();
  await other.reload();
  await expect(other.locator('#trinity-data-status')).toHaveAttribute('data-paused', 'false');
  expect(await coreRecord(other)).toEqual(after);
});

test('saving a diagnosis after an older ledger restore cannot erase a missing verification check', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, original);
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await page.locator('#data-btn').click();
  const early = await downloadLedger(page);
  await openLedger(page, '/index.html');
  await saveAttempt(page, { type: 'reattempt', question: 'Fictional recovery retry', date: '2026-07-02', earned: 5, sourceId });
  const retryId = (await coreRecord(page)).attempts[1].id;
  await page.locator('#data-btn').click();
  const complete = await downloadLedger(page);

  async function editChain() {
    await page.goto('/index.html');
    await page.locator('#app-tabs [data-panel="repairs"]').click();
    await page.locator('#v7-original').selectOption(sourceId);
  }
  async function restore(backup) {
    await page.locator('#data-btn').click();
    await reviewBackup(page, backup, true);
    await expect(page.locator('#data-dialog')).toBeHidden();
  }
  const saved = () => page.evaluate(id => window.PowerhouseVerificationDesk.snapshot().records[id], sourceId);
  const form = page.locator('#v7-form');
  const picker = form.locator('[name=reattemptId]');
  const submit = form.locator('button[type=submit]');
  await editChain();
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Missed prefix');
  await form.locator('[name=repair]').fill('Convert to seconds');
  await form.locator('[name=markingSource]').fill('Fictional key');
  await picker.selectOption(retryId);
  await submit.click();
  const prior = await saved();
  expect(prior.reattemptId).toBe(retryId);

  // The attempt backup and the verification ledger can have different dates.
  await restore(early);
  await editChain();
  expect((await coreRecord(page)).attempts).toHaveLength(1);
  expect(await saved()).toEqual(prior);
  await form.locator('[name=diagnosis]').fill('Check milliseconds');
  await submit.click();
  expect(await saved()).toEqual(prior);
  await expect(picker).toHaveValue(retryId);
  await expect(picker.locator('option:checked')).toContainText('Missing check');
  await expect(picker).toBeFocused();
  await expect(picker).toHaveAccessibleDescription(/Restore the missing checks/);
  await expect(page.locator('.v7-notice')).toContainText('Restore');
  await expect(form.locator('[name=diagnosis]')).toHaveValue('Check milliseconds');
  await page.getByRole('button', { name: 'Toggle share-safe mode' }).click();
  await expect(page.locator('#share-safe-return')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Check milliseconds');
  await expect(page.locator('body')).not.toContainText(retryId);
  await page.locator('#share-safe-return').click();

  await restore(complete);
  await editChain();
  await expect(picker).toHaveValue(retryId);
  await expect(picker.locator('option:checked')).toContainText('Fictional recovery retry');
  await form.locator('[name=diagnosis]').fill('Recheck units');
  await submit.click();
  await editChain();
  expect(await saved()).toEqual({ ...prior, diagnosis: 'Recheck units' });
});
