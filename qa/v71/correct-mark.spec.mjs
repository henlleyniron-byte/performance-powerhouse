import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { exampleLibrary } from './library.mjs';

test('correcting a score to zero requires fresh marking after export and restore', async ({ page }) => {
  const source = exampleLibrary('Fictional forces');
  source.practice_prompts = [{
    id: 'force', source_id: 'sample', source_version: 'v1', subject: 'physics', unit: 'U2',
    status: 'fictional', prompt: 'What is the resultant force on the cart?',
  }];
  const field = key => page.locator('#practice-' + key);
  const button = name => page.getByRole('button', { name, exact: true });
  const download = async name => {
    const [file] = await Promise.all([page.waitForEvent('download'), button(name).click()]);
    return file.path();
  };
  const worksheet = async () => readFile(await download('Download practice worksheet'), 'utf8');
  await page.goto('/study-library/?view=practice');
  await page.locator('#import').setInputFiles({
    name: 'forces.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(source)),
  });
  await button('Use selected practice prompt').click();
  await field('answer').fill('2 N left');
  await field('attempted').check();
  await field('earned').fill('2');
  await field('total').fill('4');
  await field('marking_source').fill('Example rubric, page 3');
  await field('error').fill('Missed one force.');
  await field('sourceReady').check();
  await field('marked').check();
  const prepare = button('Prepare source-anchored repair prompt');
  const prompt = page.locator('.practice-workspace textarea[readonly]');
  await prepare.click();
  await expect(prompt).toHaveValue(/marks: 2\/4/);

  // Withdrawing the declaration must still work midway through editing a plan.
  const interval = page.getByLabel('First proposed retest');
  await interval.fill('');
  await field('marked').press('Space');
  await expect(field('marked')).not.toBeChecked();
  await expect(prompt).toHaveCount(0);
  await field('marked').press('Space');
  await expect(field('marked')).not.toBeChecked();
  await expect(page.locator('#status')).toContainText('Retest intervals');
  await interval.fill('5');
  await field('marked').press('Space');
  await expect(field('marked')).toBeChecked();
  await prepare.click();
  await expect(prompt).toHaveValue(/marks: 2\/4/);

  await field('earned').fill('0');
  await expect(field('earned')).toBeFocused();
  await expect(field('marked')).not.toBeChecked();
  await expect(prompt).toHaveCount(0);
  await prepare.click();
  await expect(prompt).toHaveCount(0);
  const sheet = await worksheet();
  expect(sheet).toContain('DRAFT / PLAN');
  expect(sheet).toContain('Actual marks: 0/4');

  await page.locator('#share').press('Enter');
  await expect(field('answer')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Example rubric');
  await page.locator('#share').press('Enter');
  await expect(field('marked')).not.toBeChecked();

  const path = await download('Export private practice draft');
  expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({
    answer: '2 N left', earned: 0, total: 4, marked: false, attempted: true, sourceReady: true,
  });
  await button('Clear practice draft').click();
  await page.getByLabel('Restore an exported practice draft').setInputFiles(path);
  await expect(field('earned')).toHaveValue('0');
  await expect(field('marked')).not.toBeChecked();
  await field('marked').press('Space');
  await expect(field('marked')).toBeChecked();
  await prepare.click();
  await expect(prompt).toHaveValue(/marks: 0\/4/);
  expect(await worksheet()).toContain('SELF-REPORTED MARKED ATTEMPT');
  await field('marking_source').fill('Revised example key');
  await expect(field('marked')).not.toBeChecked();
  await expect(field('sourceReady')).not.toBeChecked();
  await expect(prompt).toHaveCount(0);
});

test('returning from sharing distinguishes blank retest days from typed zeroes', async ({ page }) => {
  const source = exampleLibrary('Fictional motion exercise');
  source.practice_prompts = [{
    id: 'speed', source_id: 'sample', source_version: 'v1', subject: 'physics', unit: 'U2',
    status: 'fictional', prompt: 'What is the speed of the cart?',
  }];
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto('/study-library/?view=practice');
  await page.locator('#import').setInputFiles({
    name: 'motion.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(source)),
  });
  await button('Use selected practice prompt').click();
  const first = page.getByLabel('First proposed retest');
  const second = page.getByLabel('Second proposed retest');
  const share = page.locator('#share');
  const save = button('Export private practice draft');
  for (const [a, b] of [['', '0'], ['0', '']]) {
    await first.fill(a);
    await second.fill(b);
    await share.press('Enter');
    await expect(first).toHaveCount(0);
    await expect(second).toHaveCount(0);
    await expect(save).toHaveCount(0);
    await share.press('Enter');
    await expect(first).toHaveValue(a);
    await expect(second).toHaveValue(b);
    await save.press('Enter');
    await expect(page.locator('#status')).toContainText('Retest intervals');
  }

  await first.fill('1');
  await second.fill('90');
  const [file] = await Promise.all([page.waitForEvent('download'), save.press('Enter')]);
  const draft = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(draft.intervals).toEqual([1, 90]);
  expect(draft.marked).toBe(false);
});
