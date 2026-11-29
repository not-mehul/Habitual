import { expect, type Page } from '@playwright/test';

/** Opens the app on a fresh install and fails the test on any page error. */
export async function openApp(page: Page): Promise<void> {
  page.on('pageerror', (err) => {
    throw err;
  });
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
