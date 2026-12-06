import { expect, type Page } from '@playwright/test';

/** Opens the app on a fresh install and fails the test on any page error. */
export async function openApp(page: Page, options: { keepReview?: boolean } = {}): Promise<void> {
  page.on('pageerror', (err) => {
    throw err;
  });
  // A new rank or a rare badge is revealed in its own card; tests that aren't about it move on.
  // A card on its way out (inert while it leaves) is passed by; only the one arriving is clicked.
  await page.addLocatorHandler(
    page.locator('dialog:not([inert]) #revealNext'),
    async (next) => {
      while (await next.first().isVisible()) await next.first().click();
    },
    { noWaitAfter: true },
  );
  // So does the week in review, offered as a new week begins.
  if (!options.keepReview) await page.addLocatorHandler(page.locator('#reviewDone'), (done) => done.click(), { noWaitAfter: true });
  await page.goto('/');
  await expect(page.locator('.onboarding')).toBeVisible();
}

/** Runs the first-run flow with the chosen domains (all their tasks) and goal. */
export async function onboard(page: Page, domains: string[] = ['kitchen'], goal?: number, options: { keepReview?: boolean } = {}): Promise<void> {
  await openApp(page, options);
  for (const d of domains) await page.click(`.choice-card[data-domain="${d}"]`);
  await page.click('#stepNext');
  await page.click('#stepNext');
  if (goal) await page.locator('.choice-card', { hasText: `${goal} XP` }).click();
  await page.click('#beginButton');
  await expect(page.locator('#view-today')).toBeVisible();
}

export const toast = (page: Page) => page.locator('.toast').last();

/** Unfolds Today's Any time list, folded while something is due. */
export async function openAnytime(page: Page): Promise<void> {
  const toggle = page.locator('#anytimeToggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
