import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

// Screenshot tests: every main screen in Dusk and Dawn, compared with the
// pictures in tests/visual/screens.spec.ts-snapshots. Run them before and
// after a change to the look (npm run test:visual), and accept a deliberate
// change with npm run test:visual:update. They aren't part of CI: a browser
// build other than the one that made the pictures draws text a pixel apart.
export default defineConfig({
  ...base,
  testDir: 'tests/visual',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' } },
  snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}{ext}',
  use: {
    ...base.use,
    ...devices['Pixel 7'],
    // One pixel per CSS pixel keeps the pictures small.
    deviceScaleFactor: 1,
  },
});
