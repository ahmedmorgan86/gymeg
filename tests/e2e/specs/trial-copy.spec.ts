import {test, expect} from '@playwright/test';
import {TRIAL_DAYS} from '../../../app/lib/licensing';

// The trial length is one constant, and every published sentence has to agree with it.
//
// tests/trial-days.test.mjs proves the arithmetic and fails if a 30-day calculation is
// typed outside the constant, but it reads source files: a sentence that says "30 days
// free" is not a calculation and slipped past it. This test reads the rendered pages, the
// way a visitor does, and fails on any sentence that names a different trial length.
//
// The day-count matcher is deliberately narrow. A number followed by يوم/days is only
// treated as a trial length when a trial word sits in the same window, and the window is
// skipped when it is talking about how long data is kept - that 30 is a different rule and
// must not be "fixed" to 14.

const PAGES = ['/', '/en', '/pricing', '/en/pricing', '/features', '/demo', '/downloads', '/sign-in'];

type Mention = {n: number; snippet: string};

/** Every trial-length mention in a page's visible text, with the sentence around it. */
async function mentions(page: import('@playwright/test').Page): Promise<Mention[]> {
  return page.evaluate(() => {
    const text = document.body.innerText || '';
    const trialWord = /(تجرب|مجان|trial|free)/i;
    // how long the club's data is kept, which is a different promise with its own number
    const retention = /(احتفاظ|محفوظ|بيانات|kept|retention|\bdata\b)/i;
    const out: {n: number; snippet: string}[] = [];
    for (const m of text.matchAll(/(\d{1,3})\s*(?:يوم|days?\b)/gi)) {
      const at = m.index ?? 0;
      const around = text.slice(Math.max(0, at - 90), Math.min(text.length, at + m[0].length + 90));
      if (!trialWord.test(around)) continue;
      if (retention.test(around)) continue;
      out.push({n: Number(m[1]), snippet: around.replace(/\s+/g, ' ').trim()});
    }
    return out;
  });
}

for (const path of PAGES) {
  test(`${path} names the trial as ${TRIAL_DAYS} days wherever it names it`, async ({page}) => {
    const response = await page.goto(path, {waitUntil: 'domcontentloaded'});
    expect(response?.status(), `${path} answered ${response?.status()}`).toBe(200);
    await page.waitForTimeout(400);

    const found = await mentions(page);
    const wrong = found.filter((m) => m.n !== TRIAL_DAYS);
    expect(
      wrong,
      `${path} says the trial is a different length than TRIAL_DAYS=${TRIAL_DAYS}: ` +
        wrong.map((m) => `${m.n} days — "${m.snippet}"`).join(' | '),
    ).toEqual([]);

    // A matcher that finds nothing passes forever. The pages that promise a trial have to
    // produce at least one mention, so the test fails when the copy is reworded past it.
    if (['/', '/en', '/pricing', '/en/pricing'].includes(path)) {
      expect(found.length, `${path} mentions the trial at least once`).toBeGreaterThan(0);
    }
  });
}

// A deploy is only finished when the edge serves the new page. Cloudflare in front of the
// site must not be allowed to keep an HTML response, because a cached page is how a visitor
// sees yesterday's price or yesterday's trial length minutes after the fix went out.
for (const path of ['/', '/pricing']) {
  test(`${path} is not cacheable by a shared cache`, async ({request}) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const cc = (response.headers()['cache-control'] || '').toLowerCase();
    const cdn = (response.headers()['cdn-cache-control'] || '').toLowerCase();
    const sMaxAge = Number((/(?:s-maxage|max-age)=(\d+)/.exec(cc) || [])[1] || 0);
    const shared = /public/.test(cc) && sMaxAge > 0;
    expect(shared, `${path} must not be publicly cacheable (cache-control: ${cc || 'none'})`).toBe(false);
    expect(cc, `${path} should say no-store or no-cache`).toMatch(/no-store|no-cache/);
    if (cdn) expect(cdn, `${path} cdn-cache-control`).toMatch(/no-store|no-cache/);
  });
}
