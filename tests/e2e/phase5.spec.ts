import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { onboard, openAnytime, toast } from './helpers';

// Phase 5: the save file, its checks, and a restore through its preview.

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function saveCopy(page: import('@playwright/test').Page, path: string) {
  await page.click('#openSettings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btnSaveCopy')]);
  expect(download.suggestedFilename()).toMatch(/^habitual-backup-\d{8}-\d{4}\.json$/);
  await download.saveAs(path);
  await expect(toast(page)).toContainText('Saved habitual-backup-');
}

test('a saved copy restores after everything changed', async ({ page }, info) => {
  await onboard(page, ['kitchen']);
  await openAnytime(page);
  await page.locator('#view-today .task-row', { hasText: 'Wipe down counters' }).locator('.task-check').click();
  await expect(page.locator('#doneToday li')).toHaveCount(1);
  const file = info.outputPath('backup.json');
  await saveCopy(page, file);
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ appName: 'Habitual', summary: { completionCount: 1 } });

  // Undo the completion, then restore the copy that has it.
  await page.click('#settingsBack');
  await page.locator('#doneToday .btn-icon').first().click();
  await expect(page.locator('#doneToday')).toHaveCount(0);
  await page.click('#openSettings');
  await page.setInputFiles('#importFile', file);
  await expect(page.locator('#restorePreview')).toContainText('Completions');
  await expect(page.locator('#restorePreview .restore-made')).toContainText('on this phone');
  // Merge keeps this phone's copy of a completion both hold (here, undone); Replace takes the backup's.
  await page.getByRole('radio', { name: 'Replace' }).click();
  await page.locator('#restorePreview').getByRole('button', { name: 'Replace' }).click();
  await expect(toast(page)).toContainText('Restored');
  await page.click('#settingsBack');
  await expect(page.locator('#doneToday li')).toHaveCount(1);
  // Safe & Sound came with the first copy.
  await page.click('#tab-profile');
  await expect(page.locator('#view-profile .list-head', { hasText: 'Badge cabinet' })).not.toContainText('0 /');
});

test('a damaged or foreign file is refused, and nothing changes', async ({ page }, info) => {
  await onboard(page, ['kitchen']);
  const file = info.outputPath('backup.json');
  await saveCopy(page, file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  backup.payload.userProfile.totalProfileXP = 99999;
  const tampered = info.outputPath('tampered.json');
  writeFileSync(tampered, JSON.stringify(backup));
  await page.setInputFiles('#importFile', tampered);
  await expect(toast(page)).toContainText('checksum doesn’t match');
  await expect(page.locator('#restorePreview')).toHaveCount(0);

  const other = info.outputPath('ledger-backup.json');
  writeFileSync(other, JSON.stringify({ app: 'ledger', entries: [] }));
  await page.setInputFiles('#importFile', other);
  await expect(toast(page)).toContainText('isn’t a Habitual backup');

  const newer = info.outputPath('newer.json');
  writeFileSync(newer, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), schemaVersion: 99 }));
  await page.setInputFiles('#importFile', newer);
  await expect(toast(page)).toContainText('newer Habitual');
});

test('the folder backup is Android only; its schedule is still set here', async ({ page }) => {
  await onboard(page, ['kitchen']);
  await page.click('#openSettings');
  await expect(page.locator('#backupFolder')).toContainText('comes with the Android app');
  await page.click('[data-every="monthly"]');
  await expect(page.locator('[data-every="monthly"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#backupSection')).toContainText('older than that');
  await page.click('[data-every="off"]');
  await expect(page.locator('#backupSection')).toContainText('Only when you tap Back up now.');
});
