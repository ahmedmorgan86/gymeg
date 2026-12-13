import type {Page} from '@playwright/test';

// footer: this page renders a <footer>, so its footer links are part of the contract. The
// legal, demo and answer pages do not render one, so there is nothing to walk there.
// knownBroken: a page that is expected to fail, with the reason and the fix. Playwright
// fails an expected failure that starts passing, so the entry cannot outlive the bug.
export type PageSpec = {
  path: string;
  name: string;
  lang: 'ar' | 'en';
  dir: 'rtl' | 'ltr';
  footer?: boolean;
  knownBroken?: string;
};

// The pages a person can reach without signing in. Each one is asserted at 390 and at
// 1280 by the two projects in playwright.config.ts, so a page that only fits one width
// fails the gate.
export const PUBLIC_PAGES: PageSpec[] = [
  {path: '/', name: 'home-ar', lang: 'ar', dir: 'rtl', footer: true},
  {path: '/features', name: 'features-ar', lang: 'ar', dir: 'rtl', footer: true},
  {path: '/pricing', name: 'pricing-ar', lang: 'ar', dir: 'rtl', footer: true},
  {path: '/demo', name: 'demo-ar', lang: 'ar', dir: 'rtl'},
  {path: '/terms', name: 'terms-ar', lang: 'ar', dir: 'rtl'},
  {path: '/privacy', name: 'privacy-ar', lang: 'ar', dir: 'rtl'},
  {
    path: '/faq',
    name: 'faq-ar',
    lang: 'ar',
    dir: 'rtl',
    knownBroken:
      "findPage('', '/faq') builds '//faq' so the page calls notFound(); the fix is in review (#641). Remove this entry in the pull request that merges the fix.",
  },
  {path: '/downloads', name: 'downloads-ar', lang: 'ar', dir: 'rtl', footer: true},
  {path: '/en/about', name: 'home-en', lang: 'en', dir: 'ltr'},
  {path: '/en/features', name: 'features-en', lang: 'en', dir: 'ltr', footer: true},
  {path: '/en/pricing', name: 'pricing-en', lang: 'en', dir: 'ltr', footer: true},
  {
    path: '/en/faq',
    name: 'faq-en',
    lang: 'en',
    dir: 'ltr',
    knownBroken: 'The same defect as /faq; the fix is in review (#641). Remove this entry with it.',
  },
  {path: '/demo?lang=en', name: 'demo-en', lang: 'en', dir: 'ltr'},
];

// Console lines and requests the app emits on purpose, or that a runner cannot satisfy.
// Everything else is a real defect and fails the page.
const IGNORED_CONSOLE = [/Failed to load resource: the server responded with a status of 404/];
const IGNORED_PATHS = [/^\/favicon\.ico$/, /\.map$/, /^\/_next\/static\/.*\.(woff2?|ttf)$/];

export function watchConsole(page: Page) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (IGNORED_CONSOLE.some((pattern) => pattern.test(text))) return;
    problems.push(`console error: ${text}`);
  });
  page.on('pageerror', (error) => problems.push(`uncaught error: ${error.message}`));
  return problems;
}

export function watchFailedRequests(page: Page, origin: string) {
  const problems: string[] = [];
  const record = (status: string, url: string) => {
    if (!url.startsWith(origin)) return;
    const path = new URL(url).pathname;
    if (IGNORED_PATHS.some((pattern) => pattern.test(path))) return;
    problems.push(`${status} ${path}`);
  };
  page.on('response', (response) => {
    if (response.status() < 400) return;
    record(String(response.status()), response.url());
  });
  page.on('requestfailed', (request) => {
    record(`request failed (${request.failure()?.errorText ?? 'unknown'})`, request.url());
  });
  return problems;
}

// Deferred work (an assistant widget, an analytics ping, a lazy image) fails after the
// document is ready, so the assertions read the collected lists after a short settle.
export async function settle(page: Page, ms = 1500) {
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForTimeout(ms);
}
