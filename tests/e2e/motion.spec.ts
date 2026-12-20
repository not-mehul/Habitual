import { expect, test, type Page } from '@playwright/test';
import { onboard, openAnytime, toast } from './helpers';

// The motion (style.md §11): a done task's check fills and its XP floats
// up, the row folds away, the day's number counts up, and lists settle in
// only the first time. Under reduced motion, none of it plays.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

const due = (page: Page) => page.locator('#todoToday .task-row:not([inert])');

test('ticking a task fills its check, floats its XP and folds the row away', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const before = await due(page).count();
  expect(before).toBeGreaterThan(0);
  const row = due(page).first();
  const check = row.locator('.task-check');
  await check.click();
  if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
  await expect(toast(page)).toContainText('XP');
  // The float rises from the check and is gone by itself; screen readers get the toast instead.
  const float = page.locator('.xp-float');
  await expect(float).toHaveText(/^\+\d+ XP$/);
  await expect(float).toHaveAttribute('aria-hidden', 'true');
  await expect(float).toHaveCount(0, { timeout: 3000 });
  await expect(due(page)).toHaveCount(before - 1);
  await expect(page.locator('#doneToday .done-row')).toHaveCount(1);
  // The number in the ring settles on what was earned.
  const xp = (await page.locator('#doneToday .done-xp').textContent())!.replace('+', '').trim();
  await expect(page.locator('.day-xp-value')).toHaveText(xp);
});

test('a task done any time stays, its check letting go after a moment', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  const check = page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check');
  await check.click();
  await expect(check).toHaveClass(/is-ticked/);
  await expect(toast(page)).toContainText('XP');
  await expect(check).not.toHaveClass(/is-ticked/);
});

test('the last of the day’s work done, Today says so', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await expect(page.locator('#allClear')).toHaveCount(0);
  for (let left = await due(page).count(); left > 0; left = await due(page).count()) {
    await due(page).first().locator('.task-check').click();
    if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
    await expect(due(page)).toHaveCount(left - 1);
  }
  await expect(page.locator('#allClear')).toBeVisible();
  await expect(page.locator('#allClear .all-clear-mark')).toBeVisible();
});

test('lists settle in the first time only', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.click('#tab-today');
  // Back on Today, the list is simply there.
  await expect(page.locator('#todoToday')).toBeVisible();
  await expect(page.locator('#todoToday')).not.toHaveClass(/dd-stagger/);
});

test('under reduced motion, nothing floats and rows go at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onboard(page, ['kitchen']);
  const before = await due(page).count();
  await due(page).first().locator('.task-check').click();
  if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
  await expect(toast(page)).toContainText('XP');
  await expect(page.locator('#todoToday .task-row')).toHaveCount(before - 1);
  await expect(page.locator('.xp-float')).toHaveCount(0);
});
