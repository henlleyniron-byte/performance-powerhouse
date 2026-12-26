import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { coreRecord, saveAttempt, startPrivateWorkbench } from './workbench.mjs';

const draftKey = 'alpp_attempt_draft_v14';

async function savedDraft(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), draftKey);
}

test('both retest queues preserve an unfinished correction and reopen the right check after saving', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional units A', date: '2026-07-01', earned: 2 });
  await saveAttempt(page, { question: 'Fictional units B', date: '2026-07-01', earned: 3 });
  const [first, second] = (await coreRecord(page)).attempts;
  await saveAttempt(page, {
    type: 'fresh-transfer', question: 'Fictional transfer B', date: '2026-07-05',
    earned: 5, novel: true, sourceId: second.id
  });
  const before = await coreRecord(page);
  const dialog = page.locator('#attempt-dialog');
  const restore = page.locator('#v14-draft-restore');
  const note = 'Fictional correction for A only';
  await page.locator(`[data-v6-edit="${first.id}"]`).click();
  await expect(dialog).toBeVisible();

  // Keep the edit, close and queue click inside the same 250 ms autosave window.
  await page.evaluate(({ note, id }) => {
    const field = document.getElementById('attempt-note');
    field.value = note;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#attempt-form [data-close-dialog]').click();
    document.querySelector('#app-tabs [data-panel="repairs"]').click();
    document.querySelector(`[data-repair-source="${id}"]`).click();
  }, { note, id: second.id });
  await expect(dialog).toBeHidden();
  await expect(restore).toBeFocused();
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-note']).toBe(note);
  const draft = await savedDraft(page);

  // After a cold reload the Command queue must respect the saved draft too.
  await page.reload();
  await page.waitForFunction(() => Boolean(window.PowerhouseAttemptDraft));
  await page.locator('#app-tabs [data-panel="command"]').click();
  await page.getByText('Detailed dashboard · subject summaries, diagnostics & execution guard', { exact: true }).click();
  await page.getByText('Evidence detail & weekly review', { exact: true }).click();
  const transfer = page.locator(`[data-retest-source="${first.id}"]`);
  await expect(transfer).toBeVisible();
  await transfer.click();
  await expect(dialog).toBeHidden();
  await expect(restore).toBeFocused();
  expect(await savedDraft(page)).toEqual(draft);
  expect(await coreRecord(page)).toEqual(before);

  await restore.click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#v6-edit-id')).toHaveValue(first.id);
  await expect(page.locator('#attempt-note')).toHaveValue(note);
  await dialog.locator('button[type=submit]').click();
  await expect.poll(async () => (await savedDraft(page))?.status).toBe('submitted');
  const corrected = await coreRecord(page);
  expect(corrected.attempts[0]).toMatchObject({ id: first.id, note });
  expect(corrected.attempts.slice(1)).toEqual(before.attempts.slice(1));
  expect(corrected.retests).toEqual(before.retests);

  for (const [panel, button, id, type] of [
    ['command', transfer, first.id, 'fresh-transfer'],
    ['repairs', page.locator(`[data-repair-source="${second.id}"]`), second.id, 'delayed-retest']
  ]) {
    await page.locator(`#app-tabs [data-panel="${panel}"]`).click();
    await button.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('#v6-edit-id')).toHaveValue('');
    await expect(page.locator('#fs-source')).toHaveValue(id);
    await expect(page.locator('#v6-source-id')).toHaveValue(id);
    await expect(page.locator('#attempt-type')).toHaveValue(type);
    await expect(page.locator('#marks-earned')).toHaveValue('');
    await expect(page.locator('#attempt-unaided')).not.toBeChecked();
    await expect(page.locator('#attempt-novel')).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  }
  expect(await coreRecord(page)).toEqual(corrected);
});

test('saving unchanged ledger entries keeps an unfinished correction available after reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional graph A', date: '2026-07-01', earned: 2 });
  await saveAttempt(page, { question: 'Fictional graph B', date: '2026-07-02', earned: 3 });
  const before = await coreRecord(page);
  const [first, second] = before.attempts;
  const dialog = page.locator('#attempt-dialog');
  const save = dialog.locator('button[type=submit]');
  const note = 'Fictional correction to graph A';
  await page.locator(`[data-v6-edit="${first.id}"]`).click();
  await dialog.locator('#attempt-note').fill(note);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-note']).toBe(note);
  const raw = await page.evaluate(key => localStorage.getItem(key), draftKey);

  // Even opening the same row from the ledger loads the old note, not the draft.
  for (const row of [second, first]) {
    await page.locator(`[data-v6-edit="${row.id}"]`).click();
    await expect(dialog.locator('#attempt-note')).toHaveValue(row.note);
    await save.click();
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(key => localStorage.getItem(key), draftKey)).toBe(raw);
  }

  await page.reload();
  await page.waitForFunction(() => Boolean(window.PowerhouseAttemptDraft));
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-draft-restore').click();
  await expect(dialog.locator('#v6-edit-id')).toHaveValue(first.id);
  await expect(dialog.locator('#attempt-note')).toHaveValue(note);
  await save.click();
  await expect.poll(async () => (await savedDraft(page))?.status).toBe('submitted');
  const after = await coreRecord(page);
  expect(after.attempts).toMatchObject([{ id: first.id, note }, { id: second.id, note: second.note }]);
  expect(after.retests).toEqual(before.retests);
});

test('editing another record asks before replacing an unfinished draft', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-12T08:00:00+05:30'));
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional circuit A', date: '2026-07-01', earned: 2 });
  await saveAttempt(page, { question: 'Fictional circuit B', date: '2026-07-02', earned: 3 });
  const before = await coreRecord(page);
  const [first, second] = before.attempts;
  const dialog = page.locator('#attempt-dialog');
  const warning = page.locator('#v14-draft-warning');
  const note = 'Fictional correction to circuit A';
  const prompts = [];
  let replace = false;
  page.on('dialog', async prompt => {
    prompts.push(prompt.message());
    if (replace) await prompt.accept();
    else await prompt.dismiss();
  });
  await page.locator(`[data-v6-edit="${first.id}"]`).click();
  // Keep both edits in one task so the first draft is still pending.
  await page.evaluate(({ note, id }) => {
    const field = document.getElementById('attempt-note');
    field.value = note;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#attempt-form [data-close-dialog]').click();
    document.querySelector(`[data-v6-edit="${id}"]`).click();
    field.value = 'Fictional change to B';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }, { note, id: second.id });
  expect(prompts).toEqual([expect.stringMatching(/replace your unfinished attempt draft/i)]);
  await expect(dialog).toBeHidden();
  await expect(page.locator('#v14-draft-restore')).toBeFocused();
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-note']).toBe(note);

  await page.reload();
  await page.waitForFunction(() => Boolean(window.PowerhouseAttemptDraft));
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-draft-restore').click();
  await expect(warning).toBeHidden();
  await expect(dialog.locator('#v6-edit-id')).toHaveValue(first.id);
  await expect(dialog.locator('#attempt-note')).toHaveValue(note);
  await dialog.locator('#attempt-note').fill('Fictional resumed correction');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-note']).toBe('Fictional resumed correction');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.locator('#log-from-ledger').click();
  await expect(warning).toBeVisible();
  expect(prompts).toHaveLength(1);
  replace = true;
  await dialog.locator('#attempt-subject').selectOption('chemistry');
  await expect(warning).toBeHidden();
  await dialog.locator('#attempt-question').fill('Fictional new question');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('Fictional new question');
  expect(prompts).toHaveLength(2);
  expect((await savedDraft(page)).fields['v6-edit-id']).toBe('');
  const after = await coreRecord(page);
  expect(after.attempts).toEqual(before.attempts);
  expect(after.retests).toEqual(before.retests);
});

test('a correction cannot bring back a deleted transfer or close either retest', async ({ page }) => {
  test.setTimeout(60_000);
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional units A', date: '2026-07-01', earned: 2 });
  const sourceId = (await coreRecord(page)).attempts[0].id;
  await saveAttempt(page, {
    type: 'fresh-transfer', question: 'Fictional transfer B', date: '2026-07-05', earned: 5, novel: true, sourceId
  });
  await saveAttempt(page, {
    type: 'delayed-retest', question: 'Fictional retest C', date: '2026-07-12', earned: 5, novel: true, sourceId
  });
  const completed = await coreRecord(page);
  const [, transfer, later] = completed.attempts;
  expect(completed.retests.map(row => row.completedByAttemptId)).toEqual([transfer.id, later.id]);

  const note = 'Fictional note to check against the marking guide';
  const dialog = page.locator('#attempt-dialog');
  await page.locator(`[data-v6-edit="${transfer.id}"]`).click();
  await dialog.locator('#attempt-note').fill(note);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-note']).toBe(note);
  // Leaving the textarea can schedule one last autosave. Flush it on pagehide
  // before capturing the exact bytes that deletion and recovery must preserve.
  await page.reload();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  const raw = await page.evaluate(key => localStorage.getItem(key), draftKey);
  expect(JSON.parse(raw).fields).toMatchObject({
    'v6-edit-id': transfer.id, 'v6-source-id': sourceId, 'attempt-note': note
  });
  page.once('dialog', prompt => prompt.accept());
  await page.locator(`[data-delete-attempt="${transfer.id}"]`).click();
  await page.reload();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  const reopened = await coreRecord(page);
  expect(reopened.attempts).toEqual([completed.attempts[0], later]);
  expect(reopened.retests.map(row => row.id)).toEqual(completed.retests.map(row => row.id));
  expect(reopened.retests.every(row => !row.completedAt && !row.completedByAttemptId)).toBe(true);

  await page.locator('#v14-draft-restore').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#v14-draft-status')).toContainText('no longer in Evidence');
  const download = page.waitForEvent('download');
  await page.locator('#v14-draft-export').click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(raw);
  expect(await page.evaluate(key => localStorage.getItem(key), draftKey)).toBe(raw);
  expect(await coreRecord(page)).toEqual(reopened);

  // A deliberate recovery of the original record makes the same draft usable again.
  await page.locator('#data-btn').click();
  await expect(page.locator('#v6-recovery-select option:checked')).toContainText('pre-attempt-delete');
  page.once('dialog', prompt => prompt.accept());
  await page.locator('#v6-restore-recovery').click();
  await expect(page.locator('#data-dialog')).toBeHidden();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-draft-restore').click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#v6-edit-id')).toHaveValue(transfer.id);
  await expect(page.locator('#fs-source')).toHaveValue(sourceId);
  await expect(page.locator('#attempt-note')).toHaveValue(note);
  expect((await coreRecord(page)).retests).toEqual(completed.retests);
});

test('a linked draft restores its exact source after a cold reload', async ({ page }) => {
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional milliseconds worksheet', date: '2026-07-01', earned: 2 });
  const before = await coreRecord(page);
  const originalId = before.attempts[0].id;
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-type').selectOption('fresh-transfer');
  await page.locator('#attempt-question').fill('Fictional unfinished transfer');
  // Choosing the original is the last edit before the student leaves.
  await page.locator('#fs-source').selectOption(originalId);
  await expect.poll(async () => (await savedDraft(page))?.fields['fs-source']).toBe(originalId);
  await page.reload();
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.getByRole('button', { name: 'Restore unsubmitted attempt fields' }).click();
  await expect(page.locator('#attempt-dialog')).toBeVisible();
  await expect(page.locator('#attempt-question')).toHaveValue('Fictional unfinished transfer');
  await expect(page.locator('#fs-source')).toHaveValue(originalId);
  await expect(page.locator('#v6-source-id')).toHaveValue(originalId);
  const after = await coreRecord(page);
  expect(after.attempts).toEqual(before.attempts);
  expect(after.retests).toEqual(before.retests);
});

for (const previous of ['no draft', 'an unsubmitted draft', 'a submitted draft']) {
  test(`restore before autosave with ${previous}`, async ({ page }) => {
    await startPrivateWorkbench(page);
    let earlier = null;
    if (previous === 'a submitted draft') {
      earlier = 'Earlier submitted question';
      await saveAttempt(page, { question: earlier, date: '2026-07-01', earned: 2 });
      await expect.poll(async () => (await savedDraft(page))?.status).toBe('submitted');
    }
    const before = await coreRecord(page);
    await page.locator('#log-from-ledger').click();
    if (previous === 'an unsubmitted draft') {
      earlier = 'Earlier unsubmitted question';
      await page.locator('#attempt-question').fill(earlier);
      await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe(earlier);
    }
    // Perform these three DOM actions in one browser task to exercise the 250 ms
    // gap deterministically while keeping the native form and its listeners.
    const observed = await page.evaluate(key => {
      const field = document.getElementById('attempt-question');
      field.value = 'Latest fictional question';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#attempt-form [data-close-dialog]').click();
      document.getElementById('v14-draft-restore').click();
      return { restored: field.value, persisted: JSON.parse(localStorage.getItem(key))?.fields['attempt-question'] ?? null };
    }, draftKey);
    expect(observed).toEqual({ restored: 'Latest fictional question', persisted: earlier });
    await expect(page.locator('#attempt-dialog')).toBeVisible();
    expect(await coreRecord(page)).toEqual(before);
  });
}

test('a private draft is saved before a backgrounded tab can be suspended', async ({ page }) => {
  await startPrivateWorkbench(page);
  const before = await coreRecord(page);
  await page.locator('#log-from-ledger').click();
  // Exercise the lifecycle event without letting the debounce or pagehide run.
  const captured = await page.evaluate(key => {
    const question = document.getElementById('attempt-question');
    question.value = 'Fictional unfinished circuit';
    question.dispatchEvent(new Event('input', { bubbles: true }));
    const before = localStorage.getItem(key);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
      return { before, after: JSON.parse(localStorage.getItem(key)) };
    } finally {
      delete document.visibilityState;
    }
  }, draftKey);
  expect(captured.before).toBeNull();
  expect(captured.after.fields['attempt-question']).toBe('Fictional unfinished circuit');
  expect(captured.after.status).toBeUndefined();
  await page.reload();
  await page.waitForFunction(() => Boolean(window.PowerhouseAttemptDraft));
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.locator('#v14-draft-restore').click();
  await expect(page.locator('#attempt-question')).toHaveValue('Fictional unfinished circuit');
  expect(await coreRecord(page)).toEqual(before);
});

test('opening a shared view hides draft actions and retains the private draft', async ({ page }) => {
  await startPrivateWorkbench(page);
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-question').fill('Fictional private draft');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('Fictional private draft');
  await page.goto('/index.html?share=1');
  await expect(page.locator('body')).toHaveClass(/share-safe/);
  await expect(page.locator('#app-tabs, #identity-line, #attempt-dialog')).toHaveCount(0);
  await expect(page.locator('#v14-draft-export')).toBeHidden();
  await expect(page.locator('#v14-draft-restore')).toBeHidden();
  await expect(page.locator('body')).not.toContainText('Example Learner');
  expect(await savedDraft(page)).toBeNull();
  await page.goto('/index.html');
  await page.locator('#app-tabs [data-panel="attempts"]').click();
  await page.getByRole('button', { name: 'Restore unsubmitted attempt fields' }).click();
  await expect(page.locator('#attempt-question')).toHaveValue('Fictional private draft');
});

test('private draft actions captured before sharing refuse both shared entry paths', async ({ page }) => {
  await startPrivateWorkbench(page);
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-question').fill('Fictional unpublished notes');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('Fictional unpublished notes');
  await page.locator('#attempt-dialog').getByRole('button', { name: 'Cancel' }).click();
  const actions = await page.evaluateHandle(() => ({
    restore: document.getElementById('v14-draft-restore').onclick,
    exportOriginal: document.getElementById('v14-draft-export').onclick,
  }));
  const share = page.getByRole('button', { name: 'Toggle share-safe mode' });
  const original = await savedDraft(page);
  for (const entry of ['button', 'url']) {
    if (entry === 'button') {
      await share.click();
      await expect(page.locator('body')).toHaveClass(/share-safe/);
    } else {
      await expect(page.locator('body')).not.toHaveClass(/share-safe/);
      // The URL can change before a page handler updates the visibility flag.
      await page.evaluate(() => history.replaceState(null, '', '?share=1'));
    }
    const effects = await actions.evaluate((saved, key) => {
      const before = localStorage.getItem(key);
      let blobs = 0;
      const create = URL.createObjectURL;
      URL.createObjectURL = function (blob) { blobs++; return create.call(URL, blob); };
      try {
        saved.restore();
        saved.exportOriginal();
        return { editorOpen: Boolean(document.getElementById('attempt-dialog')?.open), blobs, changed: localStorage.getItem(key) !== before };
      } finally {
        URL.createObjectURL = create;
      }
    }, draftKey);
    expect(effects).toEqual({ editorOpen: false, blobs: 0, changed: false });
    expect(await savedDraft(page)).toBeNull();
    await expect(page.locator('#attempt-dialog')).toHaveCount(0);
    await page.locator('#share-safe-return').click();
    await expect(page.locator('body')).not.toHaveClass(/share-safe/);
    expect((await savedDraft(page)).fields).toEqual(original.fields);
  }
  await actions.dispose();
});

test('a competing tab keeps the saved draft and can export its own pending edit', async ({ page, context }) => {
  await startPrivateWorkbench(page);
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-question').fill('Shared starting draft');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('Shared starting draft');

  const other = await context.newPage();
  await other.goto('/index.html');
  await other.locator('#app-tabs [data-panel="attempts"]').click();
  await other.getByRole('button', { name: 'Restore unsubmitted attempt fields' }).click();
  await page.locator('#attempt-question').fill('First tab saved question');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('First tab saved question');

  await other.locator('#attempt-question').fill('Second tab pending question');
  await other.locator('#attempt-dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(other.locator('#v14-draft-status')).toContainText(/paused|another tab/i);
  await expect(other.locator('#v14-draft-restore')).toBeDisabled();
  const downloading = other.waitForEvent('download');
  await other.locator('#v14-draft-export').click();
  const exported = JSON.parse(await readFile(await (await downloading).path(), 'utf8'));
  expect(exported.fields['attempt-question']).toBe('Second tab pending question');
  expect((await savedDraft(page)).fields['attempt-question']).toBe('First tab saved question');
});

test('older source-picker drafts recover a valid choice and preserve ambiguous originals for review', async ({ page, browser }) => {
  test.setTimeout(90_000); // This flow opens and closes independent browser profiles.
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Original timing task', date: '2026-07-01', earned: 2 });
  const source = (await coreRecord(page)).attempts[0];
  const storage = await page.context().storageState();
  const saved = storage.origins.find(origin => origin.origin === new URL(page.url()).origin);
  saved.localStorage = saved.localStorage.filter(item => !item.name.startsWith(draftKey));
  for (const [visible, hidden, valid] of [
    [source.id, '', true], [undefined, source.id, true],
    [source.id, 'other-original', false], ['missing-original', '', false],
  ]) {
    const fields = {
      'attempt-question': 'Historical fictional transfer', 'attempt-subject': source.subject,
      'attempt-type': 'fresh-transfer', 'attempt-topic': source.topicKey,
      'fs-source': visible, 'v6-source-id': hidden,
    };
    const raw = JSON.stringify({ schema: 'powerhouse-attempt-draft-v1', fields });
    const profile = structuredClone(storage);
    profile.origins.find(origin => origin.origin === saved.origin).localStorage.push({ name: draftKey, value: raw });
    const context = await browser.newContext({ storageState: profile });
    try {
      const tab = await context.newPage();
      await tab.goto(page.url());
      await tab.locator('#app-tabs [data-panel="attempts"]').click();
      await tab.locator('#v14-draft-restore').click();
      if (valid) {
        await expect(tab.locator('#fs-source')).toHaveValue(source.id);
        await expect(tab.locator('#v6-source-id')).toHaveValue(source.id);
        await expect(tab.locator('#attempt-dialog')).toBeVisible();
      } else {
        await expect(tab.locator('#attempt-dialog')).toBeHidden();
        await expect(tab.locator('#v14-draft-status')).toContainText(/review/i);
      }
      expect(await tab.evaluate(key => localStorage.getItem(key), draftKey)).toBe(raw);
      expect((await coreRecord(tab)).attempts).toHaveLength(1);
    } finally {
      await context.close();
    }
  }
});

test('a simulated draft quota failure retains the pending download and the saved original', async ({ page }) => {
  await startPrivateWorkbench(page);
  await page.locator('#log-from-ledger').click();
  await page.locator('#attempt-question').fill('Last saved example');
  await expect.poll(async () => (await savedDraft(page))?.fields['attempt-question']).toBe('Last saved example');
  await page.evaluate(prefix => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith(prefix)) throw new DOMException('Simulated quota limit', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  }, draftKey);
  await page.locator('#attempt-question').fill('Pending at the quota limit');
  await page.locator('#attempt-dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#v14-draft-status')).toContainText(/quota/i);
  const downloading = page.waitForEvent('download');
  await page.locator('#v14-draft-export').click();
  const exported = JSON.parse(await readFile(await (await downloading).path(), 'utf8'));
  expect(exported.fields['attempt-question']).toBe('Pending at the quota limit');
  expect((await savedDraft(page)).fields['attempt-question']).toBe('Last saved example');
});
