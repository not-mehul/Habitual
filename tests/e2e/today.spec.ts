import { expect, test } from '@playwright/test';
import { onboard, openAnytime, openApp, toast } from './helpers';

test('first run makes skills and tasks from the catalog', async ({ page }) => {
  await onboard(page, ['kitchen', 'laundry'], 250);
  await expect(page.locator('.day-of')).toContainText('250 XP');
  await page.click('#tab-skills');
  await expect(page.locator('.skill-card')).toHaveCount(2);
  await page.click('#tab-tasks');
  await expect(page.locator('.section-head')).toContainText('22 tasks');
});

test('starting empty, then adding a skill and a task by hand', async ({ page }) => {
  await openApp(page);
  await page.click('#startEmpty');
  await page.click('#beginButton');
  await expect(page.locator('.empty-state')).toBeVisible();
  await page.click('#addTask');
  await page.fill('#taskTitle', 'Water the ferns');
  await page.getByRole('button', { name: 'New skill' }).click();
  await page.fill('#skillName', 'Garden');
  await page.click('#saveSkill');
  await page.click('#stepNext');
  await page.click('[data-tier="MEDIUM"]');
  await page.click('#stepNext');
  await page.click('[data-mode="REPEATABLE_ANYTIME"]');
  await page.click('#stepNext');
  await page.click('#stepNext');
  await page.fill('#newSubTask', 'Mist the leaves');
  await page.keyboard.press('Enter');
  await page.click('#saveTask');
  await expect(page.locator('.task-row', { hasText: 'Water the ferns' })).toBeVisible();
  await expect(page.locator('.task-row', { hasText: 'Water the ferns' })).toContainText('Garden');
});

test('completing a task earns XP, and Undo takes it back', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  const row = page.locator('.task-row', { hasText: 'Wipe down counters' });
  await row.locator('.task-check').click();
  await expect(toast(page)).toContainText('+15 XP');
  await expect(page.locator('.day-xp')).toContainText('15');
  await expect(page.locator('#doneToday')).toContainText('Wipe down counters');
  await page.locator('#doneToday .btn-icon').first().click();
  await expect(toast(page)).toContainText('Undone');
  await expect(page.locator('#doneToday')).toHaveCount(0);
  await expect(page.locator('.day-xp-value')).toHaveText('0');
});

test('a duration task asks how long it took', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('.task-main', { hasText: 'Organize pantry' }).click();
  await page.click('#completeTask');
  await expect(page.locator('#xpPreview')).toHaveText('+85'); // 35 + 25 min × 2
  await page.locator('#minutesStepper button').last().click();
  await expect(page.locator('#xpPreview')).toHaveText('+95');
  await page.click('#confirmComplete');
  await expect(toast(page)).toContainText('+95 XP');
});

test('a boost spends a weekly slot and pays 1.75×', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#tab-tasks');
  await page.locator('.task-main', { hasText: 'Load or unload dishwasher' }).click();
  await page.click('#boostToggle');
  await expect(toast(page)).toContainText('1 boost left');
  await page.click('#completeTask');
  await expect(toast(page)).toContainText('+26 XP'); // 15 × 1.75
  await page.click('#tab-profile');
  await expect(page.locator('#boostCount')).toHaveText('1 / 2');
});

test('the daily goal changes from tomorrow once the day has begun', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.locator('.task-row').first().locator('.task-check').click();
  await page.click('#tab-profile');
  await page.click('#openPlan');
  await page.locator('#goalStepper button').last().click();
  await page.click('#saveGoal');
  await expect(toast(page)).toContainText('175 XP takes effect tomorrow');
  await page.keyboard.press('Escape');
  await page.click('#tab-today');
  await expect(page.locator('.day-of')).toContainText('150 XP');
  await expect(page.locator('.notice', { hasText: 'takes effect tomorrow' })).toBeVisible();
});

test('everything survives a reload', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.locator('.task-row').first().locator('.task-check').click();
  await expect(toast(page)).toContainText('XP');
  await page.reload();
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#doneToday li')).toHaveCount(1);
});
