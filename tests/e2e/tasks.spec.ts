import { expect, test } from '@playwright/test';
import { onboard, toast } from './helpers';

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

test('a task sheet: Edit in the header, Mark done at the foot, Archive a quiet line', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('#view-tasks .task-main', { hasText: 'Wipe down counters' }).click();
  const sheet = page.locator('dialog[open]');
  await expect(sheet.locator('.sheet-head #editTask')).toBeVisible();
  await expect(sheet.locator('.sheet-foot #completeTask')).toBeVisible();
  await expect(sheet.locator('.sheet-foot #startTimer')).toBeVisible();
  await sheet.locator('#archiveTask').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  // Archived, it can come back from its sheet's foot.
  await page.locator('#view-tasks .list-toggle', { hasText: 'Archived' }).click();
  await page.locator('#view-tasks .task-main', { hasText: 'Wipe down counters' }).click();
  await page.locator('dialog[open] #restoreTask').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#view-tasks .task-row', { hasText: 'Wipe down counters' })).toHaveCount(1);
});

test('the first run counts what is chosen beside its way forward', async ({ page }) => {
  await page.goto('/');
  const bar = page.locator('.onboard-bar');
  await expect(bar).toContainText('0 areas');
  await page.click('.choice-card[data-domain="kitchen"]');
  await expect(bar).toContainText('1 area');
  await page.click('#stepNext');
  await expect(bar).toContainText(/\d+ tasks/);
});

test('a half-made task closed is discarded, and Undo opens it again where it was', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#addTask');
  await page.fill('#taskTitle', 'Descale the kettle');
  await page.click('#stepNext');
  await page.getByRole('dialog').locator('.sheet-close').click();
  await expect(page.locator('#taskTitle')).toHaveCount(0);
  await expect(toast(page)).toContainText('Discarded your draft.');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  // Back on the step it was left at, with what was typed.
  await expect(page.locator('[data-tier="MEDIUM"]')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('#taskTitle')).toHaveValue('Descale the kettle');
});

test('a task’s steps move by their grip, with ↑ and ↓', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#addTask');
  await page.fill('#taskTitle', 'Clean the oven');
  for (let i = 0; i < 4; i++) await page.click('#stepNext');
  for (const step of ['Racks', 'Door', 'Floor']) {
    await page.fill('#newSubTask', step);
    await page.keyboard.press('Enter');
  }
  const steps = page.locator('.sub-editor li .input');
  await page.getByRole('button', { name: 'Move step 3' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => steps.evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual(['Racks', 'Floor', 'Door']);
  await expect(page.getByRole('button', { name: 'Move step 2' })).toBeFocused();
});
