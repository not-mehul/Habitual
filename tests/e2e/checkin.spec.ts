import { expect, test } from '@playwright/test';
import { onboard, toast } from './helpers';

// Today's check-in: the morning plan with the task to start on, done from
// the card; "Later" until the day turns late; and the settings for the
// morning plan and the last call.

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
});

test('the morning plan names a task, and the card does it', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const card = page.locator('#checkIn');
  await expect(card).toHaveAttribute('data-kind', 'morning');
  await expect(card.locator('.eyebrow')).toHaveText('Morning plan');
  await expect(page.locator('#checkInTask .t-field-label')).toHaveText('Quickest way in');
  const title = (await page.locator('#checkInTask .task-title').textContent())!.trim();
  await expect(card).not.toContainText('!');
  await page.click('#checkInDone');
  if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
  await expect(toast(page)).toContainText(`for ${title}`);
  // Something done: the morning has passed, and the card checks in on what's left.
  await expect(card).toHaveAttribute('data-kind', 'progress');
  await expect(page.locator('#checkInTask .task-title')).not.toHaveText(title);
});

test('the suggested task opens, or starts on the timer', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const title = (await page.locator('#checkInTask .task-title').textContent())!.trim();
  await page.click('#checkInTask');
  await expect(page.getByRole('dialog').getByRole('heading', { name: title })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#checkInStart');
  await expect(page.locator('#timerChip')).toBeVisible();
});

test('later hides it for the day, until the last call', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#checkInDone');
  if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
  await expect(page.locator('#checkIn')).toHaveAttribute('data-kind', 'progress');
  await page.click('#checkInLater');
  await expect(page.locator('#checkIn')).toHaveCount(0);
  await expect(toast(page)).toContainText('Hidden for now');
  // Late in the day, with XP earned and the goal still open, it's a new check-in.
  await page.clock.fastForward('12:30:00');
  await page.click('#tab-tasks');
  await page.click('#tab-today');
  await expect(page.locator('#checkIn')).toHaveAttribute('data-kind', 'lastCall');
  await expect(page.locator('#checkIn .eyebrow')).toHaveText('Last call');
});

test('the morning plan and the last call each have a switch', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#openSettings');
  await expect(page.getByRole('switch', { name: 'Morning plan' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Last call' })).toBeChecked();
  await page.getByRole('switch', { name: 'Morning plan' }).click();
  await expect(page.getByRole('switch', { name: 'Morning plan' })).not.toBeChecked();
  await expect(page.locator('#morningTime')).toHaveCount(0);
});
