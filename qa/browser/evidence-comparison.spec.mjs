import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { coreRecord, saveAttempt, startPrivateWorkbench } from './workbench.mjs';

async function prepareCopies(page) {
  const writes = [];
  let cloud = null;
  await page.route('**/api/powerhouse', route => {
    if (route.request().method() === 'POST') {
      writes.push(route.request().postDataJSON());
      return route.fulfill({ json: { revision: 3, ok: true } });
    }
    return route.fulfill({ json: { accountKey: 'fictional', revision: 2, snapshot: cloud } });
  });
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Fictional units A', date: '2026-07-01', earned: 2 });
  cloud = await coreRecord(page);
  await saveAttempt(page, {
    question: 'Fictional units B', date: '2026-07-05', earned: 5, type: 'fresh-transfer',
    novel: true, sourceId: cloud.attempts[0].id
  });
  await page.locator('#app-tabs [data-panel="command"]').click();
  return { cloud, local: await coreRecord(page), writes };
}

test('only the current private comparison can download, restore or upload the two ledgers', async ({ page }) => {
  test.setTimeout(60_000);
  const { cloud, local, writes } = await prepareCopies(page);
  const dialog = page.locator('#v6-cloud-dialog');
  await page.locator('#v6-connect').click();
  await expect(dialog).toBeVisible();
  const old = await page.evaluateHandle(() => ({
    download: document.getElementById('v6-download-both').onclick,
    restore: document.getElementById('v6-use-cloud').onclick,
    upload: document.getElementById('v6-use-local').onclick,
  }));
  const replay = async () => {
    const blobs = await old.evaluate(async actions => {
      const create = URL.createObjectURL;
      let count = 0;
      URL.createObjectURL = blob => { count++; return create.call(URL, blob); };
      try {
        actions.download();
        actions.restore();
        await actions.upload();
        return count;
      } finally { URL.createObjectURL = create; }
    });
    expect(blobs).toBe(0);
    expect(writes).toHaveLength(0);
  };

  await page.evaluate(() => history.replaceState(null, '', '?share=0&share=1'));
  await expect(dialog).toHaveCount(0);
  await replay();
  await page.locator('#share-safe-return').click();
  await replay();
  await page.locator('#v6-connect').click();
  await expect(dialog).toBeVisible();
  await replay();
  await old.dispose();
  await expect(dialog).toBeVisible();
  expect(await coreRecord(page)).toEqual(local);

  const downloading = page.waitForEvent('download');
  await page.locator('#v6-download-both').click();
  const file = await downloading;
  const pair = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(pair.browser.attempts).toEqual(local.attempts);
  expect(pair.browser.retests).toEqual(local.retests);
  expect(pair.cloud).toEqual(cloud);
  await page.locator('#v6-use-local').click();
  await expect(page.locator('#v6-sync-title')).toHaveText('Evidence saved to your account');
  expect(writes).toHaveLength(1);
  expect(writes[0].revision).toBe(2);
  expect(writes[0].snapshot).toEqual(pair.browser);
});

test('a delayed comparison cannot reopen after sharing or replace newer retest evidence', async ({ page }) => {
  test.setTimeout(60_000);
  const { cloud, local, writes } = await prepareCopies(page);
  const dialog = page.locator('#v6-cloud-dialog');
  await expect(page.locator('#v6-connect')).toBeVisible();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/powerhouse', async route => {
    await gate;
    await route.fallback();
  }, { times: 1 });
  const request = page.waitForRequest('**/api/powerhouse');
  const pending = await page.evaluateHandle(() => ({ done: document.getElementById('v6-connect').onclick() }));
  await request;
  try {
    await page.getByRole('button', { name: 'Toggle share-safe mode' }).click();
    await page.locator('#share-safe-return').click();
  } finally { release(); }
  await pending.evaluate(handle => handle.done);
  await pending.dispose();
  await expect(dialog).toBeHidden();
  expect(await coreRecord(page)).toEqual(local);

  await page.locator('#v6-connect').click();
  await expect(dialog).toBeVisible();
  await page.locator('#v6-use-cloud').click();
  await expect(dialog).toBeHidden();
  expect((await coreRecord(page)).retests).toEqual(cloud.retests);
  const recovery = await page.evaluate(() => JSON.parse(localStorage.getItem('al_performance_powerhouse_v4_recovery'))[0]);
  expect(recovery.label).toBe('pre-cloud-restore');
  expect(recovery.state.attempts).toEqual(local.attempts);
  expect(recovery.state.retests).toEqual(local.retests);
  expect(writes).toHaveLength(0);
});

test('reconnecting to the same cloud revision preserves the previous transfer in recovery', async ({ page }) => {
  test.setTimeout(60_000);
  const { cloud, local, writes } = await prepareCopies(page);
  const recovery = () => page.evaluate(() => localStorage.getItem('al_performance_powerhouse_v4_recovery'));
  const saved = page.locator('#v6-sync-title');
  await page.locator('#v6-connect').click();
  await page.locator('#v6-use-cloud').click();
  await expect(saved).toHaveText('Evidence saved to your account');
  const before = await recovery();
  expect(JSON.parse(before)[0].state.retests).toEqual(local.retests);

  await page.reload();
  await expect(saved).toHaveText('Evidence saved to your account');
  expect(await recovery()).toBe(before);
  expect(await coreRecord(page)).toEqual(cloud);

  // Another device saves the linked transfer. Restore it and preserve the browser copy once.
  await page.route('**/api/powerhouse', route => route.fulfill({
    json: { accountKey: 'fictional', revision: 3, snapshot: local }
  }), { times: 1 });
  await page.reload();
  await expect(saved).toHaveText('Evidence saved to your account');
  expect(await coreRecord(page)).toEqual(local);
  const [previous, ...retained] = JSON.parse(await recovery());
  expect(previous.label).toBe('pre-cloud-restore');
  expect(previous.state.retests).toEqual(cloud.retests);
  expect(retained).toEqual(JSON.parse(before));
  expect(writes).toHaveLength(0);
});
