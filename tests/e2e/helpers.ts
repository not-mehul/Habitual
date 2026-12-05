import { expect, type Page } from '@playwright/test';

/** Opens the app on a fresh install and fails the test on any page error. */
export async function openApp(page: Page): Promise<void> {
  page.on('pageerror', (err) => {
    throw err;
  });
  // A new rank or a rare badge is revealed in its own card; tests that aren't about it move on.
  await page.addLocatorHandler(
    page.locator('#revealNext'),
    async (next) => {
      while (await next.isVisible()) await next.click();
    },
    { noWaitAfter: true },
  );
  await page.goto('/');
  await expect(page.locator('.onboarding')).toBeVisible();
}

/** Runs the first-run flow with the chosen domains (all their tasks) and goal. */
export async function onboard(page: Page, domains: string[] = ['kitchen'], goal?: number): Promise<void> {
  await openApp(page);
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
