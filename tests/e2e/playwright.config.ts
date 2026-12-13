import {defineConfig} from '@playwright/test';

// One suite, two widths, the same assertions. The base URL is the app under test:
// a locally served production build in CI, or any deployment you point it at.
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './specs',
  outputDir: './test-results/artifacts',
  timeout: 120_000,
  expect: {timeout: 15_000},
  fullyParallel: false,
  // One worker in CI: the app under test runs on the same small runner, and two browsers
  // asking it for pages at once made the footer link checks time out under load.
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', {outputFolder: './test-results/html', open: 'never'}],
    ['json', {outputFile: './test-results/results.json'}],
  ],
  use: {
    baseURL,
    // CI installs Chromium; a machine that already has Chrome can run the same suite
    // with E2E_CHANNEL=chrome instead of downloading a second browser.
    ...(process.env.E2E_CHANNEL ? {channel: process.env.E2E_CHANNEL} : {}),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {name: 'mobile-390', use: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 1}},
    {name: 'desktop-1280', use: {viewport: {width: 1280, height: 800}, isMobile: false, hasTouch: false, deviceScaleFactor: 1}},
  ],
});
