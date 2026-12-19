import { expect, test } from '@playwright/test';

test('the downloadable HTML works offline and makes no network requests', async ({ page, context }, testInfo) => {
  const requests = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  // WebKit's offline emulation also blocks file: navigation. Block only
  // HTTP(S) so the browser can open the file while its network is unavailable.
  await context.route(/^https?:/, route => route.abort('internetdisconnected'));
  await page.goto(new URL('../../demo/repair-loop.html', import.meta.url).href);
  const check = page.getByRole('button', { name: 'Check this attempt' });
  await page.getByLabel('Choose a follow-up').selectOption('transfer');
  await check.click();
  await expect(page.locator('#transfer-status')).toHaveText('Recorded');
  await expect(page.locator('#delayed-status')).toHaveText('Open');
  // Preserve a visual reference of the actual synthetic example for reviewers.
  if (testInfo.project.name !== 'desktop-webkit') {
    await page.screenshot({ path: testInfo.outputPath('community-demo.png'), fullPage: true });
  }
  await page.getByLabel('Choose a follow-up').selectOption('delayed');
  await check.click();
  await expect(page.locator('#delayed-status')).toHaveText('Recorded');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute('href', '#main-content');
  await expect(page.getByRole('link', { name: 'Open in share mode' })).toHaveAttribute('href', 'https://al-performance-powerhouse.phenlleyniron.chatgpt.site/?share=1');
  expect(requests).toEqual([]);
});

test('the standalone Biology Academy runs every learning track without a network connection', async ({ page, context }) => {
  const requests = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.abort('internetdisconnected');
  });
  await page.goto(new URL('../../demo/biology-academy.html', import.meta.url).href);
  const links = page.locator('#tracks a');
  await expect(links).toHaveCount(10);
  const titles = await links.allTextContents();
  for (const title of titles) {
    await page.locator('#tracks').getByRole('link', { name: title, exact: true }).click();
    await expect(page.locator('#lesson h2')).toHaveText(title);
    await expect(page.locator('#lesson textarea')).toHaveCount(2);
    await expect(page.locator('#lesson input[type=radio]')).toHaveCount(8);
  }
  await page.locator('#lesson input[type=radio]').first().check();
  await page.getByRole('button', { name: 'Check prediction' }).click();
  await expect(page.locator('#lesson [role=status]').first()).toBeVisible();
  await page.locator('#lesson textarea').first().fill('A fictional written response.');
  await links.first().click();
  await links.last().click();
  await expect(page.locator('#lesson textarea').first()).toHaveValue('A fictional written response.');
  await page.reload();
  await expect(page.locator('#lesson h2')).toHaveText(titles.at(-1));
  await expect(page.locator('#lesson textarea').first()).toHaveValue('');
  await expect(page.getByRole('link', { name: 'Biology Intelligence', exact: true })).toHaveAttribute('href', /^https:\/\/.*\/biology-intelligence\/\?share=1$/);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('changing syllabus units updates the active lesson and Back recovers the written answer', async ({ page }) => {
  await page.goto('/biology-academy/?share=1');
  const firstHeading = await page.locator('#lesson h2').innerText();
  await page.locator('#lesson textarea').first().fill('Fictional answer before changing the unit');
  const unit = page.getByLabel('Filter by syllabus unit');
  await unit.selectOption('06');
  const active = page.locator('#tracks [aria-current="true"]');
  await expect(active).toHaveCount(1);
  await expect(page.locator('#lesson h2')).toHaveText(await active.innerText());
  await expect(page).toHaveURL(/\?share=1#inheritance$/);
  await page.goBack();
  await expect(page.locator('#lesson h2')).toHaveText(firstHeading);
  await expect(page.locator('#lesson textarea').first()).toHaveValue('Fictional answer before changing the unit');
  await expect(unit).toHaveValue('');
  await unit.selectOption('06');
  await page.getByRole('link', { name: 'Skip to academy' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator('#lesson h2')).toHaveText('Genetics and Inheritance');
  await expect(unit).toHaveValue('06');
});

test('the Chemistry index prints every reference without revealing topics on screen', async ({ page, context }) => {
  await context.route(/^https?:/, route => route.abort('internetdisconnected'));
  await page.goto(new URL('../../demo/chemistry-2019-paper-index.html', import.meta.url).href);
  const sections = page.locator('details');
  const open = page.locator('details[open]');
  await expect(sections).toHaveCount(15);
  await expect(open).toHaveCount(0);
  const first = sections.first().locator('summary');
  await first.press('Enter');
  await expect(open).toHaveCount(1);
  await expect(open.locator('li').first()).toContainText('Q1');
  await first.press('Enter');
  await expect(open).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  // Closed details can remain semantically collapsed during printing. Check the laid-out rows.
  const questions = await page.locator('li[data-question]').evaluateAll(rows => rows
    .filter(row => row.getBoundingClientRect().height > 0)
    .map(row => Number(row.dataset.question)).sort((a, b) => a - b));
  expect(questions).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  await page.emulateMedia({ media: 'screen' });
  await expect(open).toHaveCount(0);
});

test('the study kit opens all three subjects offline and separates Physics solutions', async ({ page, context }) => {
  const requests = [];
  await context.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.abort('internetdisconnected');
  });
  const start = new URL('../../demo/START-HERE.html', import.meta.url).href;
  await page.goto(start);
  await expect(page.locator('details[open]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: /^Physics/ }).click();
  await expect(page).toHaveURL(/#physics$/);
  const solutions = page.locator('#solutions');
  const answers = solutions.locator('strong');
  await expect(answers).toHaveText(['15 m/s', '+20 m/s²', '1.5 m/s to the right']);
  await expect(answers.first()).toBeHidden();
  const first = solutions.locator('summary').first();
  await first.press('Enter');
  await expect(answers.first()).toBeVisible();
  await expect(answers.last()).toBeHidden();
  await first.press('Enter');
  await page.emulateMedia({ media: 'print' });
  await expect(solutions).toHaveCSS('break-before', 'page');
  expect(await answers.evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height > 0))).toBe(true);
  await page.emulateMedia({ media: 'screen' });
  await expect(answers.first()).toBeHidden();
  for (const [link, target] of [
    [/^Biology/, '#tracks a'],
    [/^Chemistry/, '#paper-2019-heading'],
    [/interactive Physics example/, '#transfer-status'],
  ]) {
    await page.getByRole('link', { name: link }).click();
    await expect(page.locator(target).first()).toBeVisible();
    await page.goto(start);
  }
  expect(requests).toEqual([]);
});
