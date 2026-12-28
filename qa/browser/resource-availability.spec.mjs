import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const catalogue = JSON.parse(await readFile(new URL('../../hosted-source/public/resource-desk/catalogue.json', import.meta.url), 'utf8'));
const linked = catalogue.filter(item => new URL(item.url).hostname !== 'example.invalid');

test('the public catalogue keeps descriptions while filtering to entries with source links', async ({ page }) => {
  await page.goto('/resource-desk/');
  const cards = page.locator('#catalogue .resource');
  const visible = cards.filter({ visible: true });
  const links = cards.locator('a.open[href]');
  const omitted = cards.locator('[data-omitted-source]');
  const address = await links.evaluateAll(items => items.map(item => item.href));
  // Compare destinations locally. This check never follows a third-party URL.
  expect(address).toEqual(linked.map(item => new URL(item.url).href));
  await expect(cards).toHaveCount(catalogue.length);
  await expect(omitted).toHaveCount(catalogue.length - linked.length);
  await expect(page.locator('a[href*="example.invalid"]')).toHaveCount(0);

  const onlyLinks = page.getByLabel('With source links only');
  await onlyLinks.focus();
  await page.keyboard.press('Space');
  await expect(visible).toHaveCount(linked.length);
  await expect(page.locator('#count')).toHaveAttribute('aria-live', 'polite');
  await expect(page.locator('#count')).toContainText(linked.length + ' resources');
  await page.locator('#subject').selectOption({ label: 'Physics' });
  await expect(visible).toHaveCount(linked.filter(item => item.subject === 'Physics').length);
  await page.locator('#search').fill('no-matching-resource-zz');
  await expect(page.locator('#empty')).toBeVisible();
  await expect(visible).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.locator('#search')).toBeFocused();
  await expect(onlyLinks).not.toBeChecked();
  await expect(visible).toHaveCount(catalogue.length);
  await expect(page.locator('#empty')).toBeHidden();
});

test('the public practical lab identifies omitted PDFs and keeps both local destinations', async ({ page }) => {
  await page.goto('/practical-lab/');
  const area = page.locator('.resources');
  expect(await area.locator('a[href*="example.invalid"]').count()).toBe(0);
  await expect(area.locator('[data-omitted-source]')).toHaveCount(3);
  await expect(area).toContainText('Earlier PDFs are listed for reference');
  await expect(area.locator('a[href="./clinic/"]')).toBeVisible();
  await expect(area.locator('a[download]')).toHaveAttribute('href', './practical-lab-catalog-v3.json');
});
