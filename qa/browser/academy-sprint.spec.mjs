import { test, expect } from '@playwright/test';

async function openTimedSprint(page, url) {
  await page.clock.install({ time: '2026-01-01T09:00:00Z' });
  await page.goto(url);
  await page.clock.pauseAt('2026-01-01T09:01:00Z');
  const sprint = page.locator('#bioatlas-exam-sprint');
  await sprint.locator('summary').click();
  return {
    sprint,
    timer: sprint.locator('.sprint-timer'),
    start: sprint.getByRole('button', { name: /Start 10:00 Timer/ }),
    choice: sprint.getByRole('radio').first(),
  };
}

test('the offline sprint counts elapsed time through sleep and can restart after expiry', async ({ page }) => {
  const url = new URL('../../demo/biology-academy.html', import.meta.url).href;
  const { sprint, timer, start, choice } = await openTimedSprint(page, url);
  await choice.check();
  await start.click();
  // Simulate a suspended tab receiving one late callback.
  await page.clock.fastForward('03:30');
  expect(await timer.textContent()).toBe('06:30');
  await expect(timer).toHaveRole('timer');
  await expect(timer).toHaveAccessibleName('Time remaining');
  // Restore visibility before any suspended timer callback has run.
  await page.clock.setSystemTime('2026-01-01T09:11:01Z');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(await timer.textContent()).toBe('00:00');
  await expect(sprint.getByText(/Time is up/)).toBeVisible();
  await expect(choice).toBeChecked();
  await expect(sprint.locator('[data-sprint-summary]')).toContainText('not recorded');

  await start.click();
  await page.clock.runFor(1000);
  expect(await timer.textContent()).toBe('09:59');
  await sprint.getByRole('button', { name: 'Reset Timer' }).click();
  await page.clock.fastForward('01:00');
  expect(await timer.textContent()).toBe('10:00');
  await expect(choice).toBeChecked();
  await expect(sprint.getByText(/Time is up/)).toHaveCount(0);
});

test('pause, sharing, grading and clearing keep the sprint clock with its own attempt', async ({ page }) => {
  const { sprint, timer, start, choice } = await openTimedSprint(page, '/biology-academy/');
  const resume = sprint.getByRole('button', { name: /Resume Timer/ });
  await choice.check();
  await start.click();
  await page.clock.runFor(1500);
  await sprint.getByRole('button', { name: /Pause Timer/ }).click();
  await page.clock.fastForward('02:00');
  expect(await timer.textContent()).toBe('09:59');
  await sprint.getByRole('button', { name: /Resume Timer|Start 10:00 Timer/ }).click();
  await page.clock.runFor(500);
  expect(await timer.textContent()).toBe('09:58');

  await page.evaluate(() => history.replaceState(null, '', '?share=1'));
  await sprint.locator('summary').click();
  expect(await timer.textContent()).toBe('10:00');
  await expect(choice).not.toBeChecked();
  await start.click();
  await page.clock.fastForward('01:00');
  expect(await timer.textContent()).toBe('09:00');
  await page.evaluate(() => history.replaceState(null, '', '?share=0'));
  expect(await timer.textContent()).toBe('09:58');
  await expect(choice).toBeChecked();
  await resume.click();
  await page.clock.runFor(1000);
  await sprint.getByRole('button', { name: 'Grade Exam Sprint' }).click();
  await page.clock.fastForward('01:00');
  expect(await timer.textContent()).toBe('09:57');
  await resume.click();
  await sprint.getByRole('button', { name: 'Clear Sprint' }).click();
  await page.clock.fastForward('01:00');
  expect(await timer.textContent()).toBe('10:00');
  await expect(choice).not.toBeChecked();
  await expect(start).toBeVisible();
});

test('offline sprint withdraws the grade and feedback when a marked choice changes', async ({ page, context }) => {
  const requests = [];
  await context.route(/^https?:/, route => {
    requests.push(route.request().url());
    return route.abort('internetdisconnected');
  });
  await page.goto(new URL('../../demo/biology-academy.html', import.meta.url).href);
  const sprint = page.locator('#bioatlas-exam-sprint');
  await sprint.locator('summary').click();
  const grade = sprint.getByRole('button', { name: 'Grade Exam Sprint' });
  const score = sprint.locator('[data-sprint-summary]');
  const items = sprint.locator('.sprint-item');
  const key = await page.evaluate(() => window.BioAtlasSimEngine.EXAM_SPRINT_BANK.map(q => q.answerIndex));
  expect(key).toHaveLength(10);
  for (const [i, answer] of key.entries()) {
    await items.nth(i).getByRole('radio').nth(answer).check();
  }
  await grade.click();
  await expect(score).toContainText('10/10 (100%');
  await expect(items.first().locator('.sprint-feedback')).toContainText('Correct');

  const other = items.first().getByRole('radio').nth(key[0] === 0 ? 1 : 0);
  await other.check();
  await expect(score).toContainText('Grade again');
  await expect(sprint.locator('.sprint-feedback:visible')).toHaveCount(0);
  await expect(sprint.locator('.sprint-feedback > *')).toHaveCount(0);
  await expect(sprint.locator('input:checked')).toHaveCount(10);
  await expect(other).toBeChecked();

  await grade.click();
  await expect(score).toContainText('9/10 (90%');
  await expect(items.first().locator('.sprint-feedback')).toContainText('Review');
  await expect(sprint.locator('.sprint-feedback button')).toHaveCount(1);
  expect(requests).toEqual([]);
});

test('following a missed sprint question to the molecular lab fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(new URL('../../demo/biology-academy.html#inheritance', import.meta.url).href);
  const sprint = page.locator('#bioatlas-exam-sprint');
  await sprint.locator('summary').click();
  const item = sprint.locator('.sprint-item').filter({ hasText: 'DNA template strand' });
  await item.getByRole('radio').first().check();
  await sprint.getByRole('button', { name: 'Grade Exam Sprint' }).click();
  await item.getByRole('button', { name: /Investigate in interactive lab/ }).click();
  await expect(page).toHaveURL(/#molecular-biology$/);

  const transcript = page.locator('.seq-display .seq-mrna');
  await expect(transcript).toContainText('AUG GGC UAA');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('[data-lab-input="dna-sequence"]').fill('TAC ' + 'CCG '.repeat(12) + 'ATT');
  await expect(transcript).toContainText('AUG ' + 'GGC '.repeat(12) + 'UAA');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for (const panel of ['.seq-display', '.lab-mut-output']) {
    expect(await page.locator(panel).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test('a blank, a genuine zero and an edited sprint stay distinct across shared views', async ({ page }) => {
  await page.goto('/biology-academy/');
  const sprint = page.locator('#bioatlas-exam-sprint');
  const grade = sprint.getByRole('button', { name: 'Grade Exam Sprint' });
  const score = sprint.locator('[data-sprint-summary]');
  const items = sprint.locator('.sprint-item');
  const key = await page.evaluate(() => window.BioAtlasSimEngine.EXAM_SPRINT_BANK.map(q => q.answerIndex));
  await sprint.locator('summary').click();
  await grade.click();
  await expect(score).toContainText('0 answered');
  await items.first().getByRole('radio').nth(key[0] === 0 ? 1 : 0).check();
  await expect(score).toContainText('Grade again');
  await grade.click();
  await expect(score).toContainText('0/10 (0%');
  await expect(score).toContainText('1 answered, 9 blank');
  await expect(items.nth(1).locator('.sprint-feedback')).toContainText('Unanswered');

  await items.nth(1).getByRole('radio').nth(key[1]).check();
  await expect(score).toContainText('Grade again');
  await expect(sprint.locator('.sprint-feedback button')).toHaveCount(0);
  await page.evaluate(() => history.replaceState(null, '', '?share=1'));
  await expect(sprint.locator('input:checked')).toHaveCount(0);
  await expect(score).toContainText('not recorded');
  await page.evaluate(() => history.replaceState(null, '', '?share=0'));
  await expect(sprint.locator('input:checked')).toHaveCount(2);
  await expect(score).toContainText('Grade again');
  await grade.click();
  await expect(score).toContainText('1/10 (10%');
  await expect(score).toContainText('2 answered, 8 blank');
  await sprint.getByRole('button', { name: 'Clear Sprint' }).click();
  await expect(sprint.locator('input:checked')).toHaveCount(0);
  await expect(sprint.locator('.sprint-feedback:visible')).toHaveCount(0);
  await expect(score).toContainText('not recorded');

  // A browser may restore controls without dispatching change events.
  const restored = items.first().getByRole('radio').nth(key[0]);
  await restored.evaluate(input => { input.checked = true; });
  await grade.click();
  await expect(score).toContainText('1/10 (10%');
  await restored.evaluate(input => { input.checked = false; });
  await grade.click();
  await expect(score).toContainText('0 answered');
  await expect(sprint.locator('.sprint-feedback:visible')).toHaveCount(0);
});
