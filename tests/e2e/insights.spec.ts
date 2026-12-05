import { expect, test } from '@playwright/test';
import { onboard, openAnytime } from './helpers';

test('Insights says to come back after a week, then shows the patterns', async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') });
  await onboard(page, ['kitchen']);
  for (let day = 0; day < 7; day++) {
    if (day) {
      await page.clock.fastForward(24 * 3600_000);
      await page.reload();
    }
    await openAnytime(page);
    await page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check').click();
    await expect(page.locator('#doneToday li')).toHaveCount(1);
    if (day === 0) {
      await page.click('#tab-insights');
      await expect(page.locator('#insightsThin')).toContainText('1 of 7 active days');
      await expect(page.locator('#view-insights')).not.toContainText('Through the week');
      await expect(page.locator('#view-insights')).not.toContainText('Boss Projects');
      await page.click('#tab-today');
    }
  }
  await page.click('#tab-insights');
  await expect(page.locator('#insightsThin')).toHaveCount(0);
  await expect(page.locator('#view-insights')).toContainText('Through the week');
  await expect(page.locator('#view-insights')).toContainText('Personal records');
});
