import { expect, test } from '@playwright/test';
import { onboard, openAnytime, toast } from './helpers';

// Phase 3: the timer, the Energy Filter, Quick Pick and Boss Projects.
// The clock is Playwright's, so minutes and weeks pass on demand, and
// Math.random is pinned so every draw is the first candidate.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test('beat the clock: the timer pays a speed bonus', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  // Hard-tier? No: Easy, 6-minute par, up to +8.
  await page.locator('.task-main', { hasText: 'Wipe down counters' }).click();
  await page.click('#startTimer');
  await expect(page.locator('#timerClock')).toHaveText('6:00');
  await page.clock.fastForward('03:00');
  await expect(page.locator('#timerClock')).toHaveText('3:00');
  await expect(page.locator('#timerXP')).toHaveText('+23'); // 15 + 8 at half par
  await page.keyboard.press('Escape');
  await expect(page.locator('#timerChip')).toContainText('3:00');
  await page.locator('#timerChip').getByRole('button', { name: 'Done' }).click();
  await expect(toast(page)).toContainText('+23 XP');
  await expect(page.locator('#timerChip')).toHaveCount(0);
});

test('the timer survives a reload and pauses', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('.task-main', { hasText: 'Organize pantry' }).click();
  await page.click('#startTimer');
  await page.clock.fastForward('10:00');
  await page.click('#pauseTimer');
  await expect(page.locator('#resumeTimer')).toBeVisible();
  await page.reload();
  await expect(page.locator('#timerChip')).toContainText('10:00');
  await page.clock.fastForward('30:00');
  await expect(page.locator('#timerChip')).toContainText('10:00');
  await page.locator('#timerChip').getByRole('button', { name: 'Done' }).click();
  await expect(toast(page)).toContainText('+55 XP'); // 35 + 10 min × 2
});

test('the energy filter narrows Today, and Quick Pick draws from it', async ({ page }) => {
  await onboard(page, ['kitchen', 'laundry']);
  const rows = page.locator('#view-today .task-row');
  const all = await rows.count();
  await page.click('#filterToggle');
  await page.click('#filterLow');
  // Rows the filter takes away fold up as they go.
  await expect.poll(() => rows.count()).toBeLessThan(all);
  await expect(page.locator('#view-today .task-row', { hasText: 'Medium' })).toHaveCount(0);
  await page.click('#quickPick');
  await expect(page.locator('#quickPicked')).toBeVisible();
  await page.click('#pickDone');
  await expect(toast(page)).toContainText('XP');
});

test('a Boss Project spawns in a new week, and falls at 2.5×', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await expect(page.locator('#bossPanel')).toHaveCount(0);
  // A week on, the roll comes up (Math.random is 0).
  await page.clock.fastForward(7 * 24 * 3600_000);
  await page.reload();
  await expect(page.locator('#bossPanel')).toBeVisible();
  await expect(page.locator('#bossPanel')).toContainText('2.5× XP');
  const title = (await page.locator('#bossTitle').textContent())!.trim();
  await page.click('#bossOpen');
  await expect(page.getByRole('dialog').locator('.notice', { hasText: 'Boss Project' })).toBeVisible();
  await page.click('#completeTask');
  if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
  await expect(toast(page)).toContainText(`Boss Project defeated: ${title}`);
  await expect(page.locator('#bossPanel')).toHaveCount(0);
  await page.click('#tab-profile');
  await expect(page.locator('.stat-tile', { hasText: 'Bosses beaten' })).toContainText('1');
});

test('a finished day is settled on the next launch', async ({ page }) => {
  await onboard(page, ['kitchen'], 75);
  await openAnytime(page);
  const row = page.locator('#view-today .task-row', { hasText: 'Wipe down counters' });
  for (let i = 0; i < 5; i++) {
    await row.locator('.task-check').click();
    await expect(page.locator('#doneToday li')).toHaveCount(i + 1);
  }
  await expect(page.locator('.day-stats')).toContainText('1'); // today counts once met
  await page.clock.fastForward(24 * 3600_000);
  await page.reload();
  await page.click('#tab-profile');
  await expect(page.locator('.stat-tile', { hasText: 'Goal days' })).toContainText('1');
  await expect(page.locator('.stat-tile', { hasText: 'Longest' })).toContainText('1');
});
