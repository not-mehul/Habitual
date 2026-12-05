import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { onboard, openAnytime, toast } from './helpers';

// Pinning, several reminders, the CSV of completions and Medium Bosses.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test('a pinned task goes to the top of its list', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  const rows = page.locator('#view-today .task-row');
  const last = rows.last();
  const title = (await last.locator('.task-title').textContent())!.trim();
  await last.locator('.task-main').click();
  await page.click('#pinTask');
  await expect(page.locator('#pinTask')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  // First of its group: the first row of Today's list it belongs to.
  const group = page.locator('#view-today .task-list', { has: page.locator('.task-row', { hasText: title }) });
  await expect(group.locator('.task-row').first()).toContainText(title);
  await expect(group.locator('.task-row').first().locator('.task-pin')).toBeVisible();
});

test('a task can have several reminders', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('.task-main', { hasText: 'Organize pantry' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.click('#addReminder');
  await page.click('#addReminder');
  await page.click('#addReminder');
  await expect(page.locator('#addReminder')).toHaveCount(0);
  await page.click('#saveTask');
  await expect(page.locator('#taskReminder')).toHaveText('9:00 AM, 10:00 AM, 11:00 AM');
});

test('completions export as CSV', async ({ page }, info) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  await page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check').click();
  await expect(toast(page)).toContainText('XP');
  await page.click('#openSettings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btnExportCsv')]);
  expect(download.suggestedFilename()).toBe('habitual-completions-2026-11-30.csv');
  const path = info.outputPath('completions.csv');
  await download.saveAs(path);
  const lines = readFileSync(path, 'utf8').trimEnd().split('\r\n');
  expect(lines).toHaveLength(2);
  expect(lines[1]).toMatch(/^2026-11-30,09:0\d,Wipe down counters & stovetop,Kitchen & Culinary,easy,/);
});

test('with Medium Bosses allowed, a Medium task can be the Boss', async ({ page }) => {
  // With its two Hard tasks archived, Laundry has none: the spawn waits, until Medium ones are allowed.
  await onboard(page, ['laundry']);
  await page.click('#tab-tasks');
  for (const title of ['Seasonal wardrobe rotation', 'Polish/clean shoes']) {
    await page.locator('.task-main', { hasText: title }).click();
    await page.click('#archiveTask');
    await expect(toast(page)).toContainText('archived');
  }
  // A week on, in-session (a reload could beat the archives' save): the app's tick settles it.
  await page.clock.fastForward(7 * 24 * 3600_000);
  await page.click('#tab-today');
  await expect(page.locator('#bossAwaiting')).toBeVisible();
  await page.click('#openSettings');
  await page.getByRole('switch', { name: 'Medium Boss Projects' }).click();
  await page.click('#settingsBack');
  // The waiting spawn is taken at the next settling: the app's next tick.
  await page.clock.fastForward('00:31');
  await expect(page.locator('#bossPanel')).toBeVisible();
  await expect(page.locator('#bossAwaiting')).toHaveCount(0);
});
