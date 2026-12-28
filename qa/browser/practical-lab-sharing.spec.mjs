import { test, expect } from '@playwright/test';

const key = 'performance_powerhouse_practical_lab_v3';
const route = '/practical-lab/';
const activity = 'phy-042';

async function ready(page) {
  await expect(page.locator('#results [data-open]')).toHaveCount(126);
}

test('a shared Practical Lab link opens the public activity without touching progress', async ({ page }) => {
  await page.addInitScript(key => {
    window.progressAccess = [];
    localStorage.setItem(key, 'fictional unreadable record');
    for (const action of ['getItem', 'setItem', 'removeItem']) {
      const original = Storage.prototype[action];
      Storage.prototype[action] = function (name, ...args) {
        if (name.startsWith(key)) window.progressAccess.push(action);
        return original.call(this, name, ...args);
      };
    }
  }, key);
  await page.goto(route + '?share=0&share=1&activity=' + activity + '&stage=transfer&chain=fictional#activity');
  await ready(page);
  await expect(page.locator('#activity-title')).toBeVisible();
  await expect(page.locator('#private-backup')).toBeHidden();
  await expect(page.locator('#activity form')).toHaveCount(0);
  expect(await page.evaluate(() => window.progressAccess)).toEqual([]);
  await expect(page.locator('#notice')).not.toContainText('Stored progress');
  const url = new URL(page.url());
  expect(url.searchParams.getAll('share')).toEqual(['1']);
  expect(url.searchParams.get('activity')).toBe(activity);
  expect(url.searchParams.has('chain')).toBe(false);
  expect(url.hash).toBe('#activity');
  await page.reload();
  await ready(page);
  await expect(page.locator('#activity-title')).toBeVisible();
  await page.locator('#study-reveal').click();
  await expect(page.locator('#guidance')).toBeVisible();
  expect(await page.evaluate(() => window.progressAccess)).toEqual([]);

  await page.locator('#share').click();
  expect(new URL(page.url()).searchParams.has('share')).toBe(false);
  await expect(page.locator('#notice')).toContainText('Stored progress');
  await page.locator('#export').click();
  await expect(page.locator('#export-json')).toHaveValue('fictional unreadable record');
  await page.locator('#export-close').click();
  expect(await page.evaluate(() => window.progressAccess)).toEqual(['getItem', 'getItem']);
});

test('sharing clears hidden Lab drafts and reopens the latest private progress only on return', async ({ page }) => {
  await page.goto(route + '?activity=' + activity);
  await ready(page);
  await page.locator('#response').fill('Fictional draft A');
  await page.locator('#save-draft').click();
  await expect(page.locator('#notice')).toContainText('saved privately');
  const old = await page.evaluate(key => localStorage.getItem(key), key);
  await page.locator('#close-activity').click();
  await page.locator('#export').click();
  expect(JSON.parse(await page.locator('#export-json').inputValue())).toEqual(JSON.parse(old));
  await page.locator('#export-close').click();
  await page.locator('#share').click();
  await expect(page.locator('#activity')).toBeEmpty();
  await expect(page.locator('#export-json')).toHaveValue('');
  await expect(page.locator('#export-download')).not.toHaveAttribute('href', /.+/);
  await expect(page.locator('#notice')).not.toContainText('saved privately');
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(old);

  const other = await page.context().newPage();
  try {
    await other.goto(route + '?activity=' + activity);
    await ready(other);
    await expect(other.locator('#response')).toHaveValue('Fictional draft A');
    await other.locator('#response').fill('Fictional draft B');
    await other.locator('#save-draft').click();
    await expect(other.locator('#notice')).toContainText('saved privately');
  } finally {
    await other.close();
  }
  await expect(page.locator('#notice')).not.toContainText('changed in another tab');
  await page.locator('#share').click();
  await page.locator('#continue').click();
  await expect(page.locator('#response')).toHaveValue('Fictional draft B');
  expect(await page.evaluate(key => localStorage.getItem(key + '_recovery'), key)).toBe(old);
});

test('a file still being read when sharing starts cannot open a stale Lab import preview', async ({ page }) => {
  await page.goto(route);
  await ready(page);
  await page.locator('#export').click();
  const backup = await page.locator('#export-json').inputValue();
  await page.locator('#export-close').click();
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = function () {
      File.prototype.text = original;
      return new Promise(resolve => { window.finishReading = resolve; });
    };
  });
  await page.locator('#import-file').setInputFiles({
    name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(backup),
  });
  await page.waitForFunction(() => typeof window.finishReading === 'function');
  await page.locator('#share').click();
  await page.locator('#share').click();
  await page.evaluate(value => window.finishReading(value), backup);
  expect(await page.locator('#import-dialog').evaluate(el => el.open)).toBe(false);
  await expect(page.locator('#import-preview')).toBeEmpty();
  const file = { name: 'fresh.json', mimeType: 'application/json', buffer: Buffer.from(backup) };
  await page.locator('#import-file').setInputFiles(file);
  await expect(page.locator('#import-dialog')).toBeVisible();
  await page.locator('#import-cancel').click();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
});

test('returning to the same Lab question keeps the draft and ignores the previous form', async ({ page }) => {
  await page.goto(route + '?activity=' + activity);
  await ready(page);
  await page.locator('#response').fill('Fictional active draft');
  await page.locator('#save-draft').click();
  await page.reload();
  await expect(page.locator('#response')).toHaveValue('Fictional active draft');
  const priorValue = await page.evaluate(key => localStorage.getItem(key), key);
  const oldStage = await page.locator('#stage').elementHandle();

  await page.locator('#share').click();
  await expect(page.locator('#response')).toHaveCount(0);
  await expect(page.locator('#activity')).toContainText('Share-safe view');
  await page.locator('#share').click();
  await expect(page.locator('#response')).toHaveValue('Fictional active draft');
  // A late change from the detached form must not discard a current draft.
  await oldStage.evaluate(field => {
    field.value = 'reattempt';
    field.dispatchEvent(new Event('change'));
  });
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(priorValue);
  await expect(page.locator('#response')).toHaveValue('Fictional active draft');
});
