import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { exampleLibrary } from './library.mjs';

function practiceLibrary(id) {
  const data = exampleLibrary('Fictional ' + id);
  data.practice_prompts = [{
    id, source_id: 'sample', source_version: 'v1', subject: 'physics', unit: 'U1',
    status: 'fictional', prompt: 'Practice on ' + id,
  }];
  return JSON.stringify(data);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/study-library/?view=practice');
  await page.locator('#import').setInputFiles({
    name: 'initial.json', mimeType: 'application/json', buffer: Buffer.from(practiceLibrary('time')),
  });
  await button(page, 'Use selected practice prompt').click();
  await page.locator('#practice-earned').fill('0');
});

async function exportAndClear(page) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Export private practice draft').click(),
  ]);
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toMatchObject({
    earned: 0, total: null, target: { id: 'time' },
  });
  await button(page, 'Clear practice draft').click();
  await expect(page.locator('#practice-earned')).toHaveCount(0);
  return file;
}

test('the same library file can be chosen again after protecting an unfinished draft', async ({ page }, testInfo) => {
  const picker = page.locator('#import');
  // A real path matters. Two different in-memory objects can hide a cancelled selection.
  const replacement = testInfo.outputPath('replacement.json');
  await writeFile(replacement, practiceLibrary('force'));
  await picker.setInputFiles(replacement);
  await expect(page.locator('#status')).toContainText('clear your open practice draft');
  await expect(page.locator('#practice-earned')).toHaveValue('0');

  await exportAndClear(page);
  await picker.setInputFiles(replacement);
  await expect(page.locator('#status')).toContainText('Imported 1');
  await button(page, 'Use selected practice prompt').click();
  await expect(page.locator('.practice-workspace')).toContainText('Practice on force');
  await expect(page.locator('#practice-earned')).toHaveValue('');
});

test('a temporary read failure permits restoring the same downloaded draft', async ({ page }, testInfo) => {
  const saved = await exportAndClear(page);
  const path = testInfo.outputPath('draft.json');
  await saved.saveAs(path);
  const picker = page.getByLabel('Restore an exported practice draft');
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      File.prototype.text = read;
      throw new Error('Example file is temporarily unavailable');
    };
  });
  await picker.setInputFiles(path);
  await expect(page.locator('#status')).toContainText('temporarily unavailable');
  await expect(page.locator('#practice-earned')).toHaveCount(0);

  await picker.setInputFiles(path);
  await expect(page.locator('#status')).toContainText('Private practice draft restored');
  await expect(page.locator('#practice-earned')).toHaveValue('0');
  await expect(page.locator('#practice-total')).toHaveValue('');
});
