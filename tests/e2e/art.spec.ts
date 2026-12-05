import { expect, test } from '@playwright/test';
import { onboard, openAnytime } from './helpers';

// The artwork: a new rank is struck in its own card, and every medal and
// emblem opens to say what it takes.

test('a new rank is revealed with its emblem', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onboard(page, ['kitchen'], 75);
  await openAnytime(page);
  await page.removeLocatorHandler(page.locator('#revealNext'));
  const check = page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check');
  // 15 XP a time; Rank II comes at level 3. Any rare badge won on the way is passed by.
  const eyebrow = page.locator('.art-card.is-reveal').locator('xpath=ancestor::dialog').locator('.modal-eyebrow');
  for (let i = 0; i < 40; i++) {
    if (await page.locator('#revealNext').isVisible()) {
      if ((await eyebrow.textContent()) === 'New rank') break;
      await page.click('#revealNext');
    } else {
      await check.click();
    }
    await page.waitForTimeout(100);
  }
  const card = page.locator('.art-card.is-reveal');
  await expect(card).toBeVisible();
  await expect(page.locator('.modal-eyebrow')).toHaveText('New rank');
  await expect(page.locator('#modal-title')).toHaveText('Spark Igniter');
  await expect(card.locator('svg.art')).toHaveAttribute('aria-label', 'Spark Igniter');
  await page.click('#revealNext');
  await expect(card).toHaveCount(0);

  await page.click('#tab-profile');
  await expect(page.locator('#rankStrip [data-rank="2"]')).toContainText('Reached');
  await expect(page.locator('#rankStrip [data-rank="3"]')).toContainText('Level 6');
});

test('medals and emblems open to say what they take', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.locator('#view-today .task-check').first().click();
  await page.click('#tab-profile');

  await page.click('#nextRank');
  await expect(page.locator('#modal-title')).toHaveText('Spark Igniter');
  await expect(page.locator('.art-card')).toContainText('XP to go');
  await page.keyboard.press('Escape');

  await page.click('#openBadges');
  await page.locator('[data-badge="stk_7"] button').click();
  await expect(page.locator('.art-card')).toContainText('7 to go');
  await page.keyboard.press('Escape');
  await page.click('#badgeCategory');
  await page.locator('[data-value="volume"]').click();
  await page.locator('[data-badge="vol_1"] button').click();
  await expect(page.locator('.art-card')).toContainText('Unlocked');
});
