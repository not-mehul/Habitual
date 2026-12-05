import { expect, test } from '@playwright/test';
import { onboard, toast } from './helpers';

// Skipping and snoozing a task that has fallen due, and a day that ends
// after midnight.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test('skip lets a due task go until its next day, and Undo puts it back', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const due = page.locator('#todoToday .task-row');
  const before = await due.count();
  const title = (await due.first().locator('.task-title').textContent())!.trim();
  await due.first().locator('.task-main').click();
  await page.click('#skipTask');
  await expect(toast(page)).toContainText(`Skipped ${title}`);
  await expect(due).toHaveCount(before - 1);
  await expect(page.locator('#doneToday li')).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(due).toHaveCount(before);
});

test('snooze moves a due task to tomorrow', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const due = page.locator('#todoToday .task-row');
  const before = await due.count();
  const title = (await due.first().locator('.task-title').textContent())!.trim();
  await due.first().locator('.task-main').click();
  await page.click('#snoozeTask');
  await page.click('#snoozeTomorrow');
  await expect(toast(page)).toContainText(`${title} moved to tomorrow`);
  await expect(due).toHaveCount(before - 1);
  await page.clock.fastForward(24 * 3600_000);
  await page.reload();
  await expect(page.locator('#todoToday .task-row', { hasText: title })).toBeVisible();
});

test('a day that ends at 2am keeps the small hours for the day before', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#openSettings');
  await page.click('#dayEndsAt');
  await page.getByRole('option', { name: '2:00 AM' }).click();
  await expect(page.locator('#dayEndsAt')).toContainText('2:00 AM');
  // Changes are saved one after another: once a later one shows, this one is saved.
  const dawn = page.getByRole('radio', { name: 'Dawn' });
  await dawn.click();
  await expect(dawn).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  // 01:30 on Tuesday is still Monday.
  await page.clock.fastForward('16:30:00');
  await page.reload();
  await expect(page.locator('header .eyebrow, .app-header .eyebrow').first()).toContainText('Monday');
});
