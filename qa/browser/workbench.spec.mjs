import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { startPrivateWorkbench, coreRecord, saveAttempt } from './workbench.mjs';

test('a marked attempt, reattempt, transfer and delayed retest survive backup and reload', async ({ page }) => {
  test.setTimeout(90_000); // This flow opens and closes independent browser profiles.
  await startPrivateWorkbench(page);
  const original = 'Fictional timing card A';

  await saveAttempt(page, { question: original, date: '2026-07-01', earned: 2 });
  let record = await coreRecord(page);
  const sourceId = record.attempts[0].id;
  const openStages = () => record.retests.filter(row => !row.completedAt).map(row => row.stage).sort();
  expect(openStages()).toEqual([1, 2]);
  await saveAttempt(page, { type: 'reattempt', question: original, date: '2026-07-02', earned: 5, sourceId });
  await saveAttempt(page, { type: 'fresh-transfer', question: 'Unlinked practice card', date: '2026-07-04', earned: 5, novel: true });
  record = await coreRecord(page);
  expect(openStages()).toEqual([1, 2]);

  await saveAttempt(page, { type: 'fresh-transfer', question: 'Fictional timing card B', date: '2026-07-04', earned: 5, sourceId, novel: true });
  record = await coreRecord(page);
  expect(openStages()).toEqual([2]);
  await saveAttempt(page, { type: 'delayed-retest', question: 'Fictional timing card C', date: '2026-07-08', earned: 5, sourceId, novel: true });
  await page.reload();
  record = await coreRecord(page);
  expect(openStages()).toEqual([]);
  expect(record.attempts).toHaveLength(5);
  const proof = record.retests.map(retest => ({
    stage: retest.stage, source: retest.sourceAttemptId,
    question: record.attempts.find(a => a.id === retest.completedByAttemptId)?.question,
  }));
  expect(proof).toEqual([
    { stage: 1, source: sourceId, question: 'Fictional timing card B' },
    { stage: 2, source: sourceId, question: 'Fictional timing card C' },
  ]);

  await page.locator('#data-btn').click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON backup' }).click();
  const download = await downloading;
  const backup = await readFile(await download.path());
  expect(JSON.parse(backup).retests).toEqual(record.retests);

  // Restore in an independent browser profile, as a student changing devices would.
  const fresh = await page.context().browser().newContext();
  try {
    const restored = await fresh.newPage();
    await restored.goto(page.url());
    await expect(restored.locator('#welcome-dialog')).toBeVisible();
    restored.once('dialog', confirm => confirm.accept());
    const chooser = restored.waitForEvent('filechooser');
    await restored.getByRole('button', { name: 'Restore a backup' }).click();
    await (await chooser).setFiles({ name: 'fictional-backup.json', mimeType: 'application/json', buffer: backup });
    await expect(restored.locator('#welcome-dialog')).toBeHidden();
    await restored.reload();
    const imported = await coreRecord(restored);
    expect(imported.retests).toEqual(record.retests);
    expect(imported.attempts.map(a => a.id)).toEqual(record.attempts.map(a => a.id));
  } finally {
    await fresh.close();
  }
});

test('one late transfer closes only one eligible retest stage', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional timing card A', date: '2026-07-01', earned: 2 });
  const sourceId = (await coreRecord(page)).attempts[0].id;

  // Both scheduled dates have passed. One fresh transfer must close stage 1
  // only; stage 2 is rescheduled from the successful transfer.
  await saveAttempt(page, {
    type: 'fresh-transfer', question: 'Fictional timing card B', date: '2026-07-08',
    earned: 5, sourceId, novel: true
  });
  let record = await coreRecord(page);
  let sourceStages = record.retests.filter(row => row.sourceAttemptId === sourceId).sort((a, b) => a.stage - b.stage);
  const transfer = record.attempts.find(attempt => attempt.question === 'Fictional timing card B');
  expect(sourceStages.filter(row => row.completedAt).map(row => row.stage)).toEqual([1]);
  expect(sourceStages.map(row => [row.stage, row.completedByAttemptId])).toEqual([[1, transfer.id], [2, undefined]]);
  expect(sourceStages[1].due).toBe('2026-07-12');

  await saveAttempt(page, {
    type: 'delayed-retest', question: 'Fictional delayed check before due', date: '2026-07-11',
    earned: 5, sourceId, novel: true
  });
  record = await coreRecord(page);
  sourceStages = record.retests.filter(row => row.sourceAttemptId === sourceId).sort((a, b) => a.stage - b.stage);
  expect(sourceStages.filter(row => row.completedAt).map(row => row.stage)).toEqual([1]);

  await saveAttempt(page, {
    type: 'delayed-retest', question: 'Fictional delayed check on due date', date: '2026-07-12',
    earned: 5, sourceId, novel: true
  });
  record = await coreRecord(page);
  sourceStages = record.retests.filter(row => row.sourceAttemptId === sourceId).sort((a, b) => a.stage - b.stage);
  expect(sourceStages.filter(row => row.completedAt).map(row => row.stage)).toEqual([1, 2]);
  expect(new Set(sourceStages.map(row => row.completedByAttemptId)).size).toBe(2);
});

test('the verification desk keeps a repair open until the transfer matches its original', async ({ page }) => {
  test.setTimeout(90_000);
  await startPrivateWorkbench(page);
  const original = { question: 'Fictional timing A', date: '2026-07-01', earned: 2 };
  await saveAttempt(page, original);
  await saveAttempt(page, { ...original, question: 'Fictional timing B' });
  const [first, second] = (await coreRecord(page)).attempts;
  await saveAttempt(page, {
    type: 'reattempt', question: original.question, date: '2026-07-02', earned: 5, sourceId: first.id
  });
  const transfer = { type: 'fresh-transfer', date: '2026-07-04', earned: 5, novel: true };
  await saveAttempt(page, { ...transfer, question: 'Fictional timing C', sourceId: second.id });
  await saveAttempt(page, { ...transfer, question: 'Fictional timing D', sourceId: first.id });
  await saveAttempt(page, {
    type: 'delayed-retest', question: 'Fictional timing E', date: '2026-07-11', earned: 5, novel: true, sourceId: first.id
  });
  const before = await coreRecord(page);
  const [, , repeat, other, matching, delayed] = before.attempts;
  expect(other.sourceAttemptId).toBe(second.id);

  const repairs = page.locator('#app-tabs [data-panel="repairs"]');
  const form = page.locator('#v7-form');
  await repairs.click();
  await page.locator('#v7-original').selectOption(first.id);
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Mixed up seconds and milliseconds');
  await form.locator('[name=repair]').fill('Convert units before calculating');
  await form.locator('[name=markingSource]').fill('Fictional practice key');
  await form.locator('[name=reattemptId]').selectOption(repeat.id);
  await form.locator('[name=transferId]').selectOption(other.id);
  await form.locator('[name=delayedId]').selectOption(delayed.id);
  await form.locator('[name=confirmSkill]').check();
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('linked to another original');
  await expect(page.locator('#v7-verification')).toContainText('0 retained chosen weaknesses');

  await page.reload();
  await repairs.click();
  await page.locator('#v7-original').selectOption(first.id);
  await expect(form.locator('[name=transferId]')).toHaveValue(other.id);
  await expect(form).toContainText('linked to another original');
  const scope = form.locator('[name=confirmSkill]');
  await expect(scope).toBeChecked();
  await form.locator('[name=transferId]').selectOption(matching.id);
  await expect(scope).not.toBeChecked();
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('Check the evidence scope');
  await expect(page.locator('#v7-verification')).toContainText('0 retained chosen weaknesses');

  await page.reload();
  await repairs.click();
  await page.locator('#v7-original').selectOption(first.id);
  await expect(form.locator('[name=transferId]')).toHaveValue(matching.id);
  await expect(scope).not.toBeChecked();
  await scope.check();
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('Chosen weakness retained');
  await form.locator('[name=diagnosis]').fill('Fictional clarification about units');
  await expect(scope).toBeChecked();
  await form.locator('[name=markingSource]').fill('Fictional revised key');
  await expect(scope).not.toBeChecked();
  await expect(form.locator('#v7-assessment')).toContainText('Confirmation cleared');
  await form.locator('button[type=submit]').click();
  await expect(form).toContainText('Check the evidence scope');
  expect(await coreRecord(page)).toEqual(before);
});
