import { expect, test } from '@playwright/test';
import { coreRecord, saveAttempt, startPrivateWorkbench } from './workbench.mjs';

async function openOriginal(page) {
  await page.clock.install({ time: new Date('2026-07-11T08:00:00+05:30') });
  await startPrivateWorkbench(page);
  await saveAttempt(page, { question: 'Example conversion', date: '2026-07-01', earned: 2 });
  const { id } = (await coreRecord(page)).attempts[0];
  // Hold the background refresh from the Repairs tab until after the choice.
  await page.clock.pauseAt(new Date('2026-07-11T09:00:00+05:30'));
  await page.locator('#app-tabs [data-panel="repairs"]').click();
  const source = page.getByRole('combobox', { name: 'Original marked attempt', exact: true });
  await source.focus({ timeout: 5000 });
  await source.selectOption(id);
  await expect(source).toHaveValue(id);
  return source;
}

test('choosing an original keeps Tab next to its verification draft', async ({ page }) => {
  const source = await openOriginal(page);
  await expect.soft(source).toBeFocused();
  const skill = page.locator('#v7-form [name=skill]');
  await page.keyboard.press('Tab');
  await expect.soft(skill).toBeFocused();
  await skill.fill('Prefix');
  await page.clock.runFor(60);
  await expect(skill).toBeFocused();
  await page.keyboard.type(' conversion');
  await expect(skill).toHaveValue('Prefix conversion');
  await expect(page.locator('#v7-verification')).toContainText('0 recorded chains');
});

test('an earlier tab click cannot replace Save between press and release', async ({ page }) => {
  await openOriginal(page);
  const form = page.locator('#v7-form');
  await form.locator('[name=skill]').fill('Time conversion');
  await form.locator('[name=diagnosis]').fill('Missing prefix');
  await form.locator('[name=repair]').fill('Use seconds');
  await form.locator('[name=markingSource]').fill('Example key');
  await form.locator('button[type=submit]').hover();
  await page.mouse.down();
  await page.clock.runFor(60);
  await page.mouse.up();
  await expect(page.locator('#v7-verification')).toContainText('1 recorded chains');
  await expect(page.locator('#v7-form [name=skill]')).toHaveValue('Time conversion');
});
