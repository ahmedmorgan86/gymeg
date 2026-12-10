import {defineConfig} from '@playwright/test';

// Browser suite for the pull request: the workspace shell (sidebar, rail, drawer) is
// rendered from the real components against a synthetic club, so these tests need no
// database, no session and no network. Public-page tests live in playwright.public.config.ts
// because they need a served build.
export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.ts',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  timeout: 45_000,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', {open: 'never', outputFolder: 'report'}]]
    : [['list']],
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {maxDiffPixels: 80, threshold: 0.15, animations: 'disabled', caret: 'hide'},
  },
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}{ext}',
  use: {
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    colorScheme: 'light',
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {name: 'desktop-1280', use: {viewport: {width: 1280, height: 900}, isMobile: false}},
    {name: 'mobile-390', use: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}},
  ],
});
