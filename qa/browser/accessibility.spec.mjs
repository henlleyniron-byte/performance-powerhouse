import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

async function openForAudit(page, path, theme) {
  await page.addInitScript(mode => localStorage.setItem('study_ui_theme_v1', mode), theme);
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  return async () => {
    // Let the selected palette, text and page geometry reach the screen before
    // axe samples contrast. WebKit can report the attribute before painting.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    return page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      });
      return result.violations.map(rule => ({
        rule: rule.id,
        elements: rule.nodes.map(node => ({ target: node.target, reason: node.failureSummary })),
      }));
    });
  };
}

for (const theme of ['dark', 'light']) {
  test(`Community Share passes automated WCAG A/AA checks in ${theme} mode`, async ({ page }) => {
    const audit = await openForAudit(page, '/community-share.html', theme);
    await expect.poll(audit, { timeout: 10_000, intervals: [250, 750] }).toEqual([]);
  });

  test(`Resource Desk keeps filters and the teacher queue accessible in ${theme} mode`, async ({ page }) => {
    const audit = await openForAudit(page, '/resource-desk/', theme);
    await page.locator('.gate summary').press('Enter');
    const table = page.locator('.gate .table-wrap');
    await expect(table).toBeVisible();
    expect.soft(await audit()).toEqual([]);

    await page.getByRole('link', { name: 'Download the teacher-check list' }).press('Tab');
    await expect(table).toBeFocused();
    await expect(table).toHaveAccessibleName(/Questions to verify/);
    await page.keyboard.press('PageDown');
    await expect.poll(() => table.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await page.locator('.gate summary').press('Space');
    await expect(table).toBeHidden();

    await page.getByLabel('With source links only').press('Space');
    await page.locator('#search').fill('no-matching-resource-zz');
    await expect(page.locator('#empty')).toBeVisible();
    expect(await audit()).toEqual([]);
  });
}
