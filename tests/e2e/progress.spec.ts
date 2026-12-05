import { expect, test } from '@playwright/test';
import { onboard, openAnytime } from './helpers';

// The week in review, a task's record, the guide and its one-time tips.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test('a new week offers last week in review, once', async ({ page }) => {
  await onboard(page, ['kitchen'], undefined, { keepReview: true });
  await openAnytime(page);
  await page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check').click();
  await expect(page.locator('#doneToday li')).toHaveCount(1);
  await page.clock.fastForward(7 * 24 * 3600_000);
  await page.reload();
  await expect(page.locator('#reviewXP')).toHaveText('15');
  await expect(page.locator('#reviewGoalDays')).toHaveText('0 / 7');
  await page.click('#reviewDone');
  await expect(page.locator('#reviewXP')).toHaveCount(0);
  // Back on Today, it isn't offered again (its week is kept as seen: tests/unit/review.test.ts).
  await page.click('#tab-tasks');
  await page.click('#tab-today');
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#reviewXP')).toHaveCount(0);
  // Still there to look back on from Insights.
  await page.click('#tab-insights');
  await page.click('#openReview');
  await expect(page.locator('#reviewXP')).toHaveText('15');
});

test("a task's sheet shows its record", async ({ page }) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  const row = page.locator('#view-today .task-row', { hasText: 'Wipe down counters' });
  for (let i = 0; i < 2; i++) {
    await row.locator('.task-check').click();
    await expect(page.locator('#doneToday li')).toHaveCount(i + 1);
  }
  await row.locator('.task-main').click();
  await expect(page.locator('#taskRecord .stat-tile', { hasText: 'Times done' })).toContainText('2');
  await expect(page.locator('#taskRecord .stat-tile', { hasText: 'Weeks in a row' })).toContainText('1');
  await expect(page.locator('.task-calendar .heat-met_3')).toHaveCount(1);
});

test('the guide opens from the Profile', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-profile');
  await page.click('#openGuide');
  await expect(page.locator('.guide-section')).toHaveCount(10);
  await expect(page.locator('#guide-boss')).toContainText('168 hours');
});

test('a one-time tip explains a Boss Project, then goes', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.clock.fastForward(7 * 24 * 3600_000);
  await page.reload();
  await expect(page.locator('#bossPanel')).toBeVisible();
  await expect(page.locator('#tip-boss')).toBeVisible();
  await page.click('#tipLearn');
  await expect(page.locator('#guide-boss')).toHaveClass(/is-current/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#tip-boss')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#tip-boss')).toHaveCount(0);
});
