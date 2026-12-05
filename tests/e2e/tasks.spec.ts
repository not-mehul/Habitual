import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('the task list searches by title, and its rows carry one line of detail', async ({ page }) => {
  await onboard(page, ['kitchen', 'laundry']);
  await page.click('#tab-tasks');
  const rows = page.locator('#view-tasks .task-row');
  const all = await rows.count();
  expect(all).toBeGreaterThan(4);
  // Grouped by skill, so the rows don't repeat its name; Hard work wears a pill.
  await expect(page.locator('#view-tasks .task-skill')).toHaveCount(0);
  await page.fill('#taskSearch', 'COUNTERS');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Wipe down counters');
  await page.fill('#taskSearch', 'no such chore');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('#view-tasks')).toContainText('No task matches this search.');
  await page.getByRole('button', { name: 'Clear filter' }).click();
  await expect(rows).toHaveCount(all);
  await expect(page.locator('#taskSearch')).toHaveValue('');
});

test('Today names each row’s skill to screen readers, with its icon on screen', async ({ page }) => {
  await onboard(page, ['kitchen']);
  const skill = page.locator('#view-today .task-row .task-skill').first();
  await expect(skill).toHaveAttribute('title', /Kitchen/);
  await expect(skill.locator('.visually-hidden')).toHaveText(/Kitchen/);
});
