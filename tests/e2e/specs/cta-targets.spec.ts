import {test, expect, type Page} from '@playwright/test';

// A button must land where its own words say. Each case names the page, the exact label
// and the path that label promises, so a failure reads as: home / "الأسعار والباقات" went
// to /clubs, expected /pricing.
type CtaCase = {page: string; label: string; expect: string};

const CASES: CtaCase[] = [
  {page: '/', label: 'الباقات', expect: '/pricing'},
  {page: '/', label: 'المميزات', expect: '/features'},
  // The one that broke: a button labelled "prices and plans" that opened the club list.
  {page: '/', label: 'الأسعار والباقات', expect: '/pricing'},
  {page: '/', label: 'دخول العضو', expect: '/member'},
  {page: '/pricing', label: 'المميزات', expect: '/features'},
  {page: '/en/pricing', label: 'Pricing', expect: '/en/pricing'},
  {page: '/en/pricing', label: 'Features', expect: '/en/features'},
  // /features has one trial destination since the bar branch: its own CTA opens registration.
  {page: '/features', label: 'ابدأ التجربة المجانية', expect: '/sign-in?register=1'},
];

// The trial button is moving: the home page still opens the registration screen, and the
// change in review (#640) sends it to /demo like the pricing page already does. Both keep
// the button's promise, so both pass; the club list and a missing page do not.
const TRIAL_TARGETS = ['/demo', '/sign-in?register=1'];

const path = (href: string, base: string) => {
  const url = new URL(href, base);
  return url.pathname + url.search;
};

// Under 718px the public header becomes a real menu (a2c3b8b): the desktop nav is
// display:none and the same links live inside a closed <details>. getByRole reads the
// accessibility tree, so at a phone width neither copy is there until the menu is open.
// Opening it is what a visitor does, so the test does the same instead of failing on a
// link that is one tap away.
async function openHeaderMenu(page: Page) {
  // A route that is still painting its skeleton has not answered the question yet, and the
  // skeleton is not a header without links. Wait for the page's own header furniture to be on
  // screen first - the nav or the phone menu, whichever this width uses - and fail loudly and
  // quickly if it never arrives. The check below is unchanged: once a header is on screen, a
  // header with no reachable link and no menu button still fails.
  try {
    // Visible, not merely present: at a phone width the desktop nav is still in the DOM with
    // display:none, and waiting on the first match would wait on the copy nobody can see.
    await page.locator('header nav:visible, header details:visible').first().waitFor({state: 'visible', timeout: 15000});
  } catch {
    throw new Error('no visible <header> nav or menu within 15s, so the header could not be judged');
  }
  const desktopNav = page.locator('header nav').first();
  if (await desktopNav.count() && await desktopNav.isVisible()) return;
  // A header may also keep its links and let them wrap onto more rows instead of hiding them
  // behind a menu - the pricing page does exactly that, and it navigates fine. What has to be
  // true is that a visible element reaches the page; which of the two shapes the header chose
  // is not this test's business.
  const links = page.locator('header a[href$="/features"], header a[href$="/pricing"]');
  for (let i = 0; i < await links.count(); i += 1) {
    if (await links.nth(i).isVisible()) return;
  }
  const menu = page.locator('header details summary').first();
  if (!(await menu.count())) {
    // Say what the header actually was, once, instead of only that it was wrong: the failing page
    // is intermittent and the shape of the header at that moment is the whole question.
    const shape = await page.evaluate(() => Array.from(document.querySelectorAll('header')).map((h) => ({
      navs: Array.from(h.querySelectorAll('nav')).map((n) => ({visible: Boolean(n.getBoundingClientRect().width), links: Array.from(n.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'))})),
      details: Array.from(h.querySelectorAll('details')).map((d) => ({visible: Boolean(d.getBoundingClientRect().width), summary: Boolean(d.querySelector('summary'))})),
    })));
    console.log('header shape at failure: ' + JSON.stringify(shape));
  }
  // Neither a visible link nor a menu button is a real regression, not a reason to carry on:
  // without one a visitor at this width has no way to reach /pricing or /features at all.
  if (!(await menu.count())) {
    throw new Error('no visible header link reaches /features or /pricing and there is no menu button, so nothing at this width can reach them');
  }
  // The English pricing page renders its Arabic header first and swaps to English a moment later,
  // so a click aimed at the old <summary> lands on an element that has just been replaced
  // ("element was detached from the DOM"). Wait for the header to settle in the page's own
  // language, then click, and re-resolve once if it is swapped again mid-click. The condition
  // this helper protects - a real control that reaches the page - is unchanged.
  const wantLang = page.url().includes('/en') ? 'en' : 'ar';
  await page.waitForFunction((lang) => document.documentElement.lang === lang, wantLang, {timeout: 15000}).catch(() => {});
  // The route skeleton is replaced by the real page once it arrives, and that replacement takes the
  // header's <summary> with it. Waiting for the network to go quiet means the click lands on the
  // settled header rather than on the one that is about to be swapped out.
  await page.waitForLoadState('networkidle').catch(() => {});
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await menu.click({timeout: 7000});
      return;
    } catch (error) {
      if (attempt === 2) throw error;
      await page.waitForTimeout(400);
    }
  }
}

test('/ · the free-trial button opens a trial page, never the club list', async ({page, baseURL}) => {
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  // Found by its hook, not by its words: the button's label changes with the copy, the promise
  // that it opens a trial page does not.
  const link = page.getByTestId('trial-cta').first();
  await expect(link, 'the home page has no trial CTA').toHaveCount(1);
  const href = await link.getAttribute('href');
  expect(TRIAL_TARGETS, `the trial CTA on / opens ${href}`).toContain(path(href!, baseURL!));
});

for (const item of CASES) {
  test(`${item.page} · "${item.label}" goes to ${item.expect}`, async ({page, baseURL}) => {
    await page.goto(item.page, {waitUntil: 'domcontentloaded'});
    await openHeaderMenu(page);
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
  // The owner changed this on 15 Dec: a trial button opens the trial sign-up, not the demo
  // page, so the visitor lands where the account is created instead of reading another page.
  await page.waitForURL((url) => url.pathname === '/sign-in' && url.searchParams.get('register') === '1', {timeout: 20_000});

  // The home hero's primary button follows the same rule.
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  const hero = page.getByRole('link', {name: /ابدأ تجربة 30 يومًا|Start the 30-day trial/i}).first();
  await expect(hero, 'the home hero has no trial button').toBeVisible();
  await hero.click();
  await page.waitForURL((url) => url.pathname === '/sign-in' && url.searchParams.get('register') === '1', {timeout: 20_000});
});
