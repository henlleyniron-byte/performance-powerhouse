import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { exampleLibrary } from './library.mjs';

test('a cancelled draft link keeps the discard warning until a new request', async ({ page }) => {
  const source = exampleLibrary('Fictional circuits');
  source.practice_prompts = [{
    id: 'current', source_id: 'sample', source_version: 'v1', subject: 'physics', unit: 'U2',
    status: 'fictional', prompt: 'What does the ammeter read?',
  }];
  await page.goto('/study-library/?view=practice');
  await page.locator('#import').setInputFiles({
    name: 'circuits.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(source)),
  });
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Use selected practice prompt').click();
  const answer = page.locator('#practice-answer');
  await answer.fill('Fictional reading · 0 A');
  await page.locator('#practice-earned').fill('0');
  const save = button('Export private practice draft');
  const clear = button('Clear practice draft');
  const files = [];
  const confirmations = [];
  page.on('download', file => files.push(file));
  page.on('dialog', async dialog => {
    confirmations.push(dialog.message());
    await dialog.dismiss();
  });

  // This is a cancelled link activation, before any native Save dialog.
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download.startsWith('private-practice-draft-')) return click.call(this);
      HTMLAnchorElement.prototype.click = click;
      this.addEventListener('click', event => {
        event.preventDefault();
        window.cancelledDraft = event.defaultPrevented;
      }, { once: true });
      return click.call(this);
    };
  });
  await save.press('Enter');
  expect(await page.evaluate(() => window.cancelledDraft)).toBe(true);
  await expect(save).toBeFocused();
  expect(files).toHaveLength(0);
  const feedback = await page.locator('#status').textContent();
  await clear.press('Enter');
  expect(confirmations).toEqual([expect.stringMatching(/unsaved practice draft/i)]);
  expect(feedback).toMatch(/keep this tab open.*try again/i);
  await expect(answer).toHaveValue('Fictional reading · 0 A');
  await expect(page.locator('#practice-earned')).toHaveValue('0');

  await answer.fill('Fictional reading · 0.00 A');
  const [file] = await Promise.all([page.waitForEvent('download'), save.press('Space')]);
  expect(files).toHaveLength(1);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({
    answer: 'Fictional reading · 0.00 A', earned: 0, marked: false,
  });
  await expect(page.locator('#status')).toContainText(/requested.*verify/i);
  await clear.press('Enter');
  expect(confirmations).toHaveLength(1);
  await expect(answer).toHaveCount(0);
  await page.getByLabel('Restore an exported practice draft').setInputFiles(path);
  await expect(answer).toHaveValue('Fictional reading · 0.00 A');
  await expect(page.locator('#practice-earned')).toHaveValue('0');
});
