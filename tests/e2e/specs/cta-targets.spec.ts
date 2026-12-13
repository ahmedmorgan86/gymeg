import {test, expect} from '@playwright/test';

// A button must land where its own words say. Each case names the page, the exact label
// and the path that label promises, so a failure reads as: home / "الأسعار والباقات" went
// to /clubs, expected /pricing.
type CtaCase = {page: string; label: string; expect: string};

const CASES: CtaCase[] = [
  {page: '/', label: 'الباقات', expect: '/pricing'},
  {page: '/', label: 'المميزات', expect: '/features'},
  // The one that broke: a button labelled "prices and plans" that opened the club list.
  {page: '/', label: 'الأسعار والباقات', expect: '/pricing'},
  {page: '/', label: 'ابدأ التجربة المجانية', expect: '/sign-in?register=1'},
  {page: '/', label: 'دخول العضو', expect: '/member'},
  {page: '/pricing', label: 'المميزات', expect: '/features'},
  {page: '/en/pricing', label: 'Pricing', expect: '/en/pricing'},
  {page: '/en/pricing', label: 'Features', expect: '/en/features'},
];

const path = (href: string, base: string) => {
  const url = new URL(href, base);
  return url.pathname + url.search;
};

for (const item of CASES) {
  test(`${item.page} · "${item.label}" goes to ${item.expect}`, async ({page, baseURL}) => {
    await page.goto(item.page, {waitUntil: 'domcontentloaded'});
    const link = page.getByRole('link', {name: item.label, exact: true}).first();
    await expect(link, `${item.page} has no link labelled "${item.label}"`).toHaveCount(1);
    const href = await link.getAttribute('href');
    expect(href, `"${item.label}" on ${item.page} has no href`).toBeTruthy();
    expect(path(href!, baseURL!), `"${item.label}" on ${item.page}`).toBe(item.expect);
  });
}

// A price or plan link that opens the club list is the defect this gate exists for, so
// the rule is checked over every link on the page, not only the labels listed above.
for (const item of [{page: '/'}, {page: '/pricing'}, {page: '/en/pricing'}]) {
  test(`${item.page} · no price or plan link opens the club list`, async ({page}) => {
    await page.goto(item.page, {waitUntil: 'domcontentloaded'});
    const offenders = await page.evaluate(() => {
      const matches = /أسعار|باقات|سعر|pricing|plans?|price/i;
      return Array.from(document.querySelectorAll('a[href]'))
        .map((anchor) => ({text: (anchor.textContent ?? '').trim(), href: anchor.getAttribute('href') ?? ''}))
        .filter((link) => matches.test(link.text))
        .filter((link) => /(^|\/)clubs(\?|#|$)/.test(link.href))
        .map((link) => `"${link.text}" -> ${link.href}`);
    });
    expect(offenders, `${item.page} sends price or plan wording to the club list`).toEqual([]);
  });
}

// Reading the href proves the intent; the clicks prove the browser actually goes there.
test('the home price button and a pricing trial button really navigate', async ({page}) => {
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  await page.getByRole('link', {name: 'الأسعار والباقات', exact: true}).first().click();
  await page.waitForURL((url) => url.pathname === '/pricing', {timeout: 20_000});

  await page.goto('/pricing', {waitUntil: 'domcontentloaded'});
  const trial = page.getByRole('link', {name: /30 يوم|30-day|جرّب|Try/i}).first();
  await expect(trial, 'the pricing page has no trial button').toBeVisible();
  await trial.click();
  await page.waitForURL((url) => url.pathname === '/demo', {timeout: 20_000});
});
