import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { onboard } from './helpers';

// Accessibility: axe finds no WCAG 2.1 A/AA problems on each tab, and with
// text at 200% (WCAG 1.4.4) nothing is wider than a phone screen.

const TABS = ['#tab-today', '#tab-tasks', '#tab-skills', '#tab-insights', '#tab-profile'];

async function axe(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    where,
  ).toEqual([]);
}

async function fits(page: Page, where: string) {
  const over = await page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth);
  expect(over, where).toBeLessThanOrEqual(1);
}

for (const scheme of ['dark', 'light'] as const) {
  test(`every tab passes axe in ${scheme === 'dark' ? 'Dusk' : 'Dawn'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await onboard(page, ['kitchen', 'finance']);
    for (const tab of TABS) {
      await page.click(tab);
      await axe(page, tab);
    }
    await page.click('#openBadges');
    await axe(page, 'badge cabinet');
    await page.keyboard.press('Escape');
    await page.click('#openSettings');
    await axe(page, 'settings');
  });
}

test('the first run passes axe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await axe(page, 'onboarding');
});

test('every tab fits with text at 200%', async ({ page }) => {
  // Confetti flies past the edges for a moment; this measures the layout.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onboard(page, ['kitchen']);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  for (const tab of TABS) {
    await page.click(tab);
    await fits(page, tab);
  }
});
