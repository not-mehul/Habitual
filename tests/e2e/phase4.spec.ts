import { expect, test } from '@playwright/test';
import { onboard, openAnytime, toast } from './helpers';

// Phase 4: achievements, the badge cabinet, Insights and notification settings.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T10:00:00') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the first chore unlocks a feat, kept in the badge cabinet', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  await page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check').click();
  await expect(toast(page)).toContainText('Feat unlocked: First Step');
  await page.click('#tab-profile');
  await expect(page.locator('#openBadges')).toContainText('1 of 138 unlocked');
  await page.click('#openBadges');
  await page.click('#badgeCategory');
  await page.locator('[data-value="volume"]').click();
  await expect(page.locator('[data-badge="vol_1"]')).toContainText('Unlocked');
  await expect(page.locator('[data-badge="vol_25"]')).toContainText('1 / 25');
  // Hidden feats keep their secret until found.
  await page.click('#badgeCategory');
  await page.locator('[data-value="hidden"]').click();
  await expect(page.locator('[data-badge="sec_3am"]')).toContainText('Hidden feat');
  await expect(page.locator('[data-badge="sec_3am"]')).not.toContainText('3 and 4');
});

test('Insights reads the year, by pointer or keyboard', async ({ page }) => {
  await onboard(page, ['kitchen'], 75);
  await page.locator('#view-today .task-row').first().locator('.task-check').click();
  await page.click('#tab-insights');
  await expect(page.locator('.heat-cell.heat-partial')).toHaveCount(2); // the cell and its legend swatch
  await page.locator('.heatmap').focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#heatReadout')).toContainText('Sunday, November 29: nothing logged');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#heatReadout')).toContainText('of 75 XP, Below goal');
  await expect(page.locator('.stat-tile', { hasText: 'All time' })).toContainText('15');
});

test('a task carries a reminder time', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('.task-main', { hasText: 'Organize pantry' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.click('#addReminder');
  await page.click('#saveTask');
  await expect(toast(page)).toContainText('Task saved');
  // The form closes back onto the task's sheet.
  await expect(page.locator('#taskReminder')).toHaveText('9:00 AM');
});

test('notification settings keep their choices', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#openSettings');
  await expect(page.locator('#notificationSettings')).toContainText('come with the Android app');
  const quiet = page.getByRole('switch', { name: /Quiet hours/ });
  await expect(quiet).toHaveAttribute('aria-checked', 'true');
  await quiet.click();
  await expect(quiet).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#quietStart')).toHaveCount(0);
  await page.reload();
  await page.click('#openSettings');
  await expect(page.getByRole('switch', { name: /Quiet hours/ })).toHaveAttribute('aria-checked', 'false');
});
