import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('the profile looks forward; the plan and the tokens explain themselves', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-profile');
  // Nothing done yet: no wall of zeros.
  await expect(page.locator('#view-profile .stat-tile')).toHaveCount(0);
  await expect(page.locator('#view-profile')).toContainText('Your record fills in as you go.');
  await expect(page.locator('#openBadges')).toHaveText('See all badges');

  // A token chip opens what it is.
  await page.getByRole('button', { name: /^Streak Freezes:/ }).click();
  await expect(page.locator('dialog[open]')).toContainText('keep a streak through a missed day');
  await page.keyboard.press('Escape');

  // The plan sheet holds the goal, vacation and title, summed up on its row.
  await expect(page.locator('#openPlan')).toContainText('150 XP a day');
  await page.click('#openPlan');
  await expect(page.locator('#goalStepper')).toBeVisible();
  await expect(page.locator('dialog[open]')).toContainText('Vacation Mode');
  await page.locator('#goalStepper button').last().click();
  await page.click('#saveGoal');
  await page.keyboard.press('Escape');
  await expect(page.locator('#openPlan')).toContainText('175 XP a day');
});
