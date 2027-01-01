import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { exampleLibrary } from './library.mjs';

const saved = page => page.evaluate(() => StudyLibrary.readSaved());
const remove = page => page.getByRole('button', { name: 'Remove saved browser copy', exact: true });

async function openFile(page, title) {
  await page.locator('#import').setInputFiles({
    name: 'example.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exampleLibrary(title))),
  });
  await expect(page.locator('#content')).toContainText(title);
}

async function saveFile(page, title) {
  await openFile(page, title);
  await page.locator('#remember').press('Enter');
  await expect(page.locator('#status')).toContainText('Library saved');
  const entry = await saved(page);
  expect(entry.package.resources[0].title).toBe(title);
  return entry;
}

// Intercept only the next library write in this disposable page. A successful
// request can still be rolled back until its IndexedDB transaction commits.
function abortReplacement() {
  const put = IDBObjectStore.prototype.put;
  const events = [];
  window.writeEvents = events;
  IDBObjectStore.prototype.put = function (...args) {
    const request = put.apply(this, args);
    if (this.name === 'library' && args[1] === 'owner-import') {
      IDBObjectStore.prototype.put = put;
      const transaction = this.transaction;
      transaction.addEventListener('abort', () => events.push('abort'));
      request.addEventListener('success', () => {
        events.push('success');
        transaction.abort();
      });
    }
    return request;
  };
}

test.beforeEach(async ({ page }) => {
  await page.goto('/study-library/');
});

test('an aborted replacement leaves the previous copy and the separate import available', async ({ page }) => {
  const first = await saveFile(page, 'Fictional speed question');
  // Both files have the same library title, file name and capture date.
  const second = 'Fictional force question';
  await openFile(page, second);
  await page.evaluate(abortReplacement);
  await page.locator('#remember').press('Enter');
  await expect(page.locator('#status')).toHaveAttribute('data-error', 'true');
  expect(await page.evaluate(() => window.writeEvents)).toEqual(['success', 'abort']);
  expect(await saved(page)).toEqual(first);

  await remove(page).press('Enter');
  await expect(page.locator('#share')).toBeEnabled();
  expect((await saved(page))?.revision).toBe(first.revision);
  const dialog = page.getByRole('dialog', { name: 'Remove the saved copy?' });
  await expect(dialog).toHaveAccessibleDescription(/earlier copy.*separate import/i);
  await expect(dialog.getByRole('button', { name: 'Keep saved copy' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#content')).toContainText(second);
  await expect(page.locator('#export')).toBeEnabled();
  expect(await saved(page)).toEqual(first);
});

test('confirmation in an older tab cannot erase a newer saved revision', async ({ page, context }) => {
  const first = await saveFile(page, 'Fictional speed question');
  await remove(page).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const other = await context.newPage();
  await other.goto('/study-library/');
  await other.locator('#load').click();
  await expect(other.locator('#content')).toContainText('Fictional speed question');
  const next = await saveFile(other, 'Fictional force question');
  expect(next.revision).not.toBe(first.revision);

  await dialog.getByRole('button', { name: 'Remove saved copy', exact: true }).click();
  await expect(page.locator('#status')).toContainText('saved copy changed');
  await expect(page.locator('#content')).toContainText('Fictional speed question');
  await other.reload();
  await other.locator('#load').click();
  await expect(other.locator('#content')).toContainText('Fictional force question');
  expect(await saved(other)).toEqual(next);
});

test('a cancelled recovery link keeps the saved library available for a keyboard retry', async ({ page }) => {
  const entry = await saveFile(page, 'Fictional recovery question');
  await page.goto('/study-library/recovery.html');
  const recover = page.getByRole('button', { name: 'Export saved private JSON' });
  const downloads = [];
  page.on('download', file => downloads.push(file));
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download !== 'private-study-library-recovery.json') return click.call(this);
      HTMLAnchorElement.prototype.click = click;
      this.addEventListener('click', event => {
        event.preventDefault();
        window.blockedRecovery = event.defaultPrevented;
      }, { once: true });
      return click.call(this);
    };
  });

  await recover.press('Enter');
  await page.waitForFunction(() => window.blockedRecovery);
  const status = page.getByRole('status');
  expect(await status.textContent()).toMatch(/download did not start.*saved copy.*try again/i);
  expect(downloads).toHaveLength(0);
  await expect(recover).toBeEnabled();
  await expect(recover).toBeFocused();

  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Space')]);
  expect(downloads).toHaveLength(1);
  expect(file.suggestedFilename()).toBe('private-study-library-recovery.json');
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(entry.package);
  await expect(status).toHaveText(/download requested.*verify/i);
  await page.goto('/study-library/');
  expect(await saved(page)).toEqual(entry);
});
