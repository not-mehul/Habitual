import { expect, test, type Page } from '@playwright/test';

// Every main screen, in Dusk and Dawn, on a fixed day with a fixed draw:
// the first run, Today fresh, with work done and a week later with its
// review and a Boss,
// a task, the forms, Tasks, Skills, Insights, Profile, the guide, the badge cabinet,
// a medal's card and Settings.

const HIDE = 'tests/visual/hide.css';

async function snap(page: Page, name: string) {
  await page.waitForTimeout(250);
  await expect(page).toHaveScreenshot(`${name}.png`, { stylePath: HIDE });
}

async function start(page: Page, scheme: 'dark' | 'light') {
  await page.clock.install({ time: new Date('2026-11-30T09:00:00') }); // a Monday
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.goto('/');
}

async function onboard(page: Page) {
  for (const d of ['kitchen', 'laundry', 'finance']) await page.click(`.choice-card[data-domain="${d}"]`);
  await page.click('#stepNext');
  await page.click('#stepNext');
  await page.click('#beginButton');
  await expect(page.locator('#view-today')).toBeVisible();
}

/** Completes the first three tasks on Today, closing any card that reveals a win. */
async function doSome(page: Page) {
  for (let i = 0; i < 3; i++) {
    await page.locator('#view-today .task-row .task-check').first().click();
    if (await page.locator('#confirmComplete').isVisible()) await page.click('#confirmComplete');
    while (await page.locator('#revealNext').isVisible()) await page.click('#revealNext');
  }
  // The last completion can land a moment after its click.
  await expect(page.locator('#doneToggle .badge')).toHaveText('3');
}

for (const scheme of ['dark', 'light'] as const) {
  const name = (s: string) => `${scheme}-${s}`;

  test(`first run, ${scheme}`, async ({ page }) => {
    await start(page, scheme);
    await snap(page, name('onboard-domains'));
    for (const d of ['kitchen', 'laundry', 'finance']) await page.click(`.choice-card[data-domain="${d}"]`);
    await page.click('#stepNext');
    await snap(page, name('onboard-tasks'));
    await page.click('#stepNext');
    await snap(page, name('onboard-goal'));
  });

  test(`today, ${scheme}`, async ({ page }) => {
    await start(page, scheme);
    await onboard(page);
    await snap(page, name('today-fresh'));
    await doSome(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await snap(page, name('today-done'));
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#view-today .task-main').first().click();
    await snap(page, name('task-sheet'));
    await page.keyboard.press('Escape');
    await page.click('#addTask');
    await snap(page, name('task-form'));
  });

  test(`a week later, ${scheme}`, async ({ page }) => {
    await start(page, scheme);
    await onboard(page);
    await doSome(page);
    await page.clock.fastForward(7 * 24 * 3600_000);
    await page.reload();
    await expect(page.locator('#reviewDone')).toBeVisible();
    await snap(page, name('review'));
    await page.click('#reviewDone');
    await expect(page.locator('#bossPanel')).toBeVisible();
    await snap(page, name('today-boss'));
  });

  test(`sections, ${scheme}`, async ({ page }) => {
    await start(page, scheme);
    await onboard(page);
    await doSome(page);
    await page.click('#tab-tasks');
    await snap(page, name('tasks'));
    await page.click('#tab-skills');
    await snap(page, name('skills'));
    await page.locator('.skill-card').first().click();
    await snap(page, name('skill-sheet'));
    await page.keyboard.press('Escape');
    await page.click('#tab-insights');
    await expect(page.locator('#view-insights')).toBeVisible();
    await snap(page, name('insights'));
    await page.click('#tab-profile');
    await snap(page, name('profile'));
    await page.evaluate(() => window.scrollTo(0, 900));
    await snap(page, name('profile-lower'));
    await page.click('#openGuide');
    await snap(page, name('guide'));
    await page.keyboard.press('Escape');
    await page.click('#openBadges');
    await snap(page, name('badges'));
    await page.locator('[data-badge="stk_7"] button').click();
    await snap(page, name('badge-card'));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.click('#openSettings');
    await snap(page, name('settings'));
  });
}
