// The member app, rendered from the real component against a synthetic member.
//
// Four defects a person found by hand on 10 Dec 2026, each now a cell that fails the build:
//   1. the member header leaving the top edge, or content painting above it
//   2. (music CSP lives in the unit suite: it needs the policy source, not a browser)
//   3. the sign-in form painting over a signed-in member when the first request is slow
//   4. visit counts and their Arabic wording disagreeing with the history underneath
//
// Nothing here reads the app's own helpers as an oracle: the Arabic count rule is written out
// again below, so a wrong rule in the app cannot make its own test pass.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

const servers: {memberAr: string; memberEn: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

type Opts = {lang?: 'ar' | 'en'; theme?: 'light' | 'dark'; q?: Record<string, string | number>};

async function open(page: Page, {lang = 'ar', theme = 'light', q = {}}: Opts = {}) {
  // The assistant launcher floats with a slow rise and fall, and a moving button never
  // passes the click actionability check. The app switches every animation off under
  // prefers-reduced-motion, so the harness renders that environment.
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.addInitScript(([l, th]) => {
    localStorage.setItem('gymos.language', l);
    localStorage.setItem('gymos.member-theme', th);
  }, [lang, theme]);
  const query = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
  const base = lang === 'en' ? servers.memberEn : servers.memberAr;
  await page.goto(base + (query ? '?' + query : ''));
}

// The sign-in screen is six PIN boxes, not one masked field (app/member/pin-boxes.tsx).
const signInForm = (page: Page) => page.locator('.member-login .pin-box');
// 2026-12-17: the member door now offers a phone code first, with the membership
// number and PIN kept in a disclosure underneath so a club whose line dies still
// has a door. The code form is what appears on a 401; the six PIN boxes are still
// in the DOM and still work, one click away.
const codeForm = (page: Page) => page.locator('.member-login form').first();
const pinForm = (page: Page) => page.locator('.member-login form.member-pin-fallback');

// ---------------------------------------------------------------- 1. the header

const HEADER_CELLS = [
  {name: 'phone-390', width: 390, height: 844},
  {name: 'phone-short-390x640', width: 390, height: 640},
  {name: 'desktop-1280', width: 1280, height: 800},
];

for (const cell of HEADER_CELLS) {
  for (const theme of ['light', 'dark'] as const) {
    for (const lang of ['ar', 'en'] as const) {
      test(`header stays on the top edge, nothing above it: ${cell.name} ${theme} ${lang}`, async ({page}, info) => {
        test.skip((cell.width === 1280) !== (info.project.name === 'desktop-1280'), 'each width runs in its own project');
        await page.setViewportSize({width: cell.width, height: cell.height});
        await open(page, {lang, theme, q: {visits: 60}});
        await page.locator('.member-topbar').waitFor();
        await page.locator('.member-overview').waitFor();
        // the long list is the attendance tab: that is where a header that scrolls away shows
        await page.getByRole('button', {name: lang === 'ar' ? 'حضوري' : 'Attendance', exact: true}).first().click();
        await page.locator('.member-app-scroll article:has(> b):has(> p)').first().waitFor();

        const scroller = page.locator('.member-app-scroll');
        const room = await scroller.evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(room, 'the fixture must be tall enough to scroll, or this cell proves nothing').toBeGreaterThan(300);

        for (const where of [0, 0.25, 0.5, 1]) {
          await scroller.evaluate((el, f) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * f; }, where);
          await page.waitForTimeout(80);
          const m = await page.evaluate(() => {
            const bar = document.querySelector('.member-topbar') as HTMLElement;
            const r = bar.getBoundingClientRect();
            // the layout width: a reserved scrollbar gutter (html{scrollbar-gutter:stable}) is not part of it
            const layoutW = document.documentElement.getBoundingClientRect().width;
            const probes: {x: number; y: number; ok: boolean; tag: string}[] = [];
            for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) {
              for (const y of [1, Math.round(r.height / 2), Math.round(r.height) - 2]) {
                const x = Math.round(layoutW * fx);
                const hit = document.elementFromPoint(x, y);
                probes.push({x, y, ok: !!hit && bar.contains(hit), tag: hit ? hit.tagName + '.' + String(hit.className).slice(0, 40) : 'none'});
              }
            }
            const first = document.querySelector('.member-app-scroll > *') as HTMLElement | null;
            return {
              top: r.top, left: r.left, width: r.width, height: r.height, vw: layoutW,
              position: getComputedStyle(bar).position,
              pageScroll: Math.max(document.documentElement.scrollTop, document.body.scrollTop, scrollY),
              pageOverflow: document.documentElement.scrollHeight - innerHeight,
              bg: getComputedStyle(bar).backgroundColor,
              bad: probes.filter((p) => !p.ok),
              firstContentTop: first ? first.getBoundingClientRect().top : null,
            };
          });
          const at = `scroll ${Math.round(where * 100)}%`;
          expect(m.position, at).toBe('fixed');
          expect(Math.abs(m.top), `header top edge at ${at}`).toBeLessThanOrEqual(0.5);
          expect(Math.abs(m.left), `header left edge at ${at}`).toBeLessThanOrEqual(0.5);
          expect(Math.abs(m.width - m.vw), `header must be full width at ${at}`).toBeLessThanOrEqual(1);
          expect(m.pageScroll, `the page itself must never scroll at ${at}`).toBe(0);
          expect(m.pageOverflow, `the page must not overflow the screen at ${at}`).toBeLessThanOrEqual(1);
          expect(m.bg, 'the header needs an opaque surface or content shows through').not.toMatch(/rgba\(\s*0,\s*0,\s*0,\s*0\)|transparent/);
          expect(m.bad, `something paints over or above the header at ${at}`).toEqual([]);
        }

        // At rest the first block of content starts below the header, not under it.
        await scroller.evaluate((el) => { el.scrollTop = 0; });
        const gap = await page.evaluate(() => {
          const bar = document.querySelector('.member-topbar')!.getBoundingClientRect();
          const first = document.querySelector('.member-app-scroll > *')!.getBoundingClientRect();
          return first.top - bar.bottom;
        });
        expect(gap, 'content must start below the header at scroll 0').toBeGreaterThanOrEqual(-0.5);
      });
    }
  }
}

// ---------------------------------------------------------------- 3. slow first request

test('a slow first request never shows the sign-in form over a signed-in member', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-390', 'one width is enough for the request-order cells');
  test.setTimeout(40_000);
  await page.setViewportSize({width: 390, height: 844});
  const SLOW = 9000; // well past the old 4 s timer
  const t0 = Date.now();
  await open(page, {q: {visits: 3, delay: SLOW}});
  await page.locator('.member-topbar').waitFor();

  let seenForm = 0;
  while (Date.now() - t0 < SLOW - 600) {
    seenForm += (await signInForm(page).count()) > 0 ? 1 : 0;
    await page.waitForTimeout(200);
  }
  expect(seenForm, 'the sign-in form was painted while the portal request was still pending').toBe(0);
  expect(await page.evaluate(() => (window as any).__portalCalls), 'the request must still be the one in flight').toBeGreaterThanOrEqual(1);

  await expect(page.locator('.member-overview')).toBeVisible({timeout: 12_000});
  expect(await signInForm(page).count(), 'the form must not appear once the member is signed in').toBe(0);
});

test('a signed-out member gets the sign-in form as soon as the request answers, not on a timer', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-390', 'one width is enough');
  await page.setViewportSize({width: 390, height: 844});
  await open(page, {q: {mode: 'auth', delay: 700}});
  // Measured in the page: from the moment the 401 reached it to the moment the six boxes are
  // in the DOM. A runner under load slows both clocks equally, a fixed timer does not.
  const timing = await page.evaluate(async () => {
    const start = performance.now();
    let answeredAt: number | null = null;
    let formAt: number | null = null;
    while (performance.now() - start < 8000) {
      if (answeredAt === null && (window as any).__portalAnsweredAt) answeredAt = (window as any).__portalAnsweredAt;
      if (formAt === null && document.querySelectorAll('.member-login form').length > 0) formAt = performance.now();
      if (answeredAt !== null && formAt !== null) break;
      await new Promise((r) => setTimeout(r, 16));
    }
    return {answeredAt, formAt};
  });
  expect(timing.formAt, 'the sign-in form never appeared').not.toBeNull();
  expect(timing.formAt! - timing.answeredAt!, 'the form should follow the 401, not wait for a fixed delay').toBeLessThan(1500);
  await expect(codeForm(page)).toBeVisible();
  // The PIN door is still there, one click away, and still six boxes.
  await expect(signInForm(page)).toHaveCount(6);
  await expect(pinForm(page), 'the PIN door is open, not behind a disclosure').toBeVisible();
  await expect(signInForm(page).first()).toBeVisible();
  await expect(page.locator('.member-login input[name="pin"]'), 'the single field is gone').toHaveCount(0);
});

test('a failed request shows the sign-in form with a reason straight away', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-390', 'one width is enough');
  await page.setViewportSize({width: 390, height: 844});
  await open(page, {q: {mode: 'down'}});
  await expect(codeForm(page)).toBeVisible({timeout: 3000});
  await expect(signInForm(page), 'the PIN door is still in the DOM').toHaveCount(6);
  await expect(page.locator('main')).toContainText(/تعذر|Could not|failed/i);
});

// ---------------------------------------------------------------- 4. counts and wording

// Written out independently of app/lib/arabic-count: 1 and 2 have their own words,
// 3-10 take the plural, everything else the singular again.
const visitsAr = (n: number) =>
  n === 1 ? 'زيارة واحدة' : n === 2 ? 'زيارتين' : n >= 3 && n <= 10 ? `${n} زيارات` : `${n} زيارة`;
const sessionsAr = (n: number) =>
  n === 1 ? 'جلسة واحدة' : n === 2 ? 'جلستان' : n >= 3 && n <= 10 ? `${n} جلسات` : `${n} جلسة`;
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const visitStat = (page: Page) =>
  page.locator('.member-overview > div').nth(1).locator('strong');

for (const n of [0, 1, 2, 3, 10, 11, 25]) {
  test(`visit count ${n}: number, Arabic wording and history list agree`, async ({page}, info) => {
    test.skip(info.project.name !== 'mobile-390', 'one width is enough');
    await page.setViewportSize({width: 390, height: 844});
    await open(page, {lang: 'ar', q: {visits: n}});
    await page.locator('.member-overview').waitFor();

    const stat = digits((await visitStat(page).innerText()).replace(/\s+/g, ' ').trim());
    expect(stat, `home says "${stat}" for ${n} visits`).toBe(visitsAr(n));

    await page.getByRole('button', {name: 'حضوري', exact: true}).first().click();
    const rows = page.locator('.member-app-scroll article:has(> b):has(> p)');
    await expect(rows).toHaveCount(n);
    if (n === 0) await expect(page.getByText('لا يوجد حضور مسجل بعد.')).toBeVisible();
  });

  test(`visit count ${n}: English wording and history list agree`, async ({page}, info) => {
    test.skip(info.project.name !== 'mobile-390', 'one width is enough');
    await page.setViewportSize({width: 390, height: 844});
    await open(page, {lang: 'en', q: {visits: n}});
    await page.locator('.member-overview').waitFor();
    const stat = (await visitStat(page).innerText()).replace(/\s+/g, ' ').trim();
    expect(stat).toBe(`${n} ${n === 1 ? 'visit' : 'visits'}`);
    await page.getByRole('button', {name: 'Attendance', exact: true}).first().click();
    await expect(page.locator('.member-app-scroll article:has(> b):has(> p)')).toHaveCount(n);
  });
}

for (const sessions of [2, 3, 11]) {
  test(`a visit with ${sessions} sessions says so in the right Arabic and lists exactly ${sessions}`, async ({page}, info) => {
    test.skip(info.project.name !== 'mobile-390', 'one width is enough');
    await page.setViewportSize({width: 390, height: 844});
    await open(page, {lang: 'ar', q: {visits: 4, sessions}});
    await page.locator('.member-overview').waitFor();
    await page.getByRole('button', {name: 'حضوري', exact: true}).first().click();
    const label = page.locator('.member-visit-session-count');
    await expect(label).toHaveCount(1);
    expect(digits((await label.innerText()).trim())).toBe(`${sessionsAr(sessions)} داخل هذه الزيارة`);
    const lines = page.locator('.member-app-scroll article:has(> b) small:not(.member-visit-session-count)');
    await expect(lines).toHaveCount(sessions);
  });
}

// ---------------------------------------------------------------- 5. time and meridiem stay together

// «م» / «PM» wrapped onto its own line under the time at 390 because the formatter put an
// ordinary space before it. Whatever the formatter does, a time and its meridiem must never
// be split across two lines, at any phone width.
for (const width of [320, 360, 390]) {
  for (const lang of ['ar', 'en'] as const) {
    test(`a time and its meridiem never split across lines: ${width}px ${lang}`, async ({page}, info) => {
      test.skip(info.project.name !== 'mobile-390', 'widths are set inside the cell');
      await page.setViewportSize({width, height: 800});
      await open(page, {lang, q: {visits: 8, sessions: 3}});
      await page.locator('.member-overview').waitFor();
      await page.getByRole('button', {name: lang === 'ar' ? 'حضوري' : 'Attendance', exact: true}).first().click();
      await page.locator('.member-app-scroll article:has(> b)').first().waitFor();

      const result = await page.evaluate(() => {
        const re = /(\d{1,2}[:٫.]\d{2})[\s\u00a0\u202f]*(ص|م|AM|PM|am|pm)/g;
        const found: {text: string; lines: number}[] = [];
        const walker = document.createTreeWalker(document.querySelector('.member-app-scroll')!, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent ?? '';
          for (const m of text.matchAll(re)) {
            const range = document.createRange();
            range.setStart(n, m.index!);
            range.setEnd(n, m.index! + m[0].length);
            const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top / 4)));
            found.push({text: m[0], lines: tops.size});
          }
        }
        return found;
      });
      expect(result.length, 'the fixture must show both a morning and an evening time').toBeGreaterThan(6);
      expect(new Set(result.map((r) => /ص|AM|am/.test(r.text))).size, 'both meridiems must be present').toBe(2);
      const split = result.filter((r) => r.lines > 1);
      expect(split, 'time and meridiem were split across lines').toEqual([]);
    });
  }
}

// A narrow-height window scrolls the whole member page. In RTL and LTR the pass
// must remain clickable even when scrolling moves it across the launcher's old dock.
for (const [width, height] of [[1280, 130], [1280, 250], [1280, 400], [390, 844]]) {
  for (const lang of ['ar', 'en'] as const) {
    test(`assistant never intercepts entry pass at ${width}x${height} ${lang}`, async ({page}, info) => {
      test.skip((width === 1280) !== (info.project.name === 'desktop-1280'), 'one device profile per width');
      await page.setViewportSize({width, height});
      await open(page, {lang, theme: 'dark'});
      const pass = page.locator('.member-pass-button');
      const launcher = page.locator('.member-assistant-pill');
      await expect(pass).toBeVisible();
      await expect(launcher).toBeVisible();

      for (const fraction of [0, .25, .5, .75, 1]) {
        if (height <= 480 && fraction > 0) {
          await pass.evaluate((element, f) => {
            const box = element.getBoundingClientRect();
            const center = (box.top + box.bottom) / 2 + scrollY;
            scrollTo({top: center - innerHeight * f, behavior: 'instant'});
          }, fraction);
        }
        const geometry = await pass.evaluate((element) => {
          const button = document.querySelector('.member-assistant-pill')!;
          const a = button.getBoundingClientRect(), p = element.getBoundingClientRect();
          const overlaps = Math.min(a.right, p.right) - Math.max(a.left, p.left) > .5 &&
            Math.min(a.bottom, p.bottom) - Math.max(a.top, p.top) > .5;
          const x = (p.left + p.right) / 2, y = (p.top + p.bottom) / 2;
          const hit = y > 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
          return {overlaps, intercepts: !!hit && button.contains(hit)};
        });
        expect(geometry).toEqual({overlaps: false, intercepts: false});
      }

      await pass.click();
      await expect(page.locator('.member-pass-panel')).toBeVisible();
      await expect(pass).toHaveAttribute('aria-expanded', 'true');
      await launcher.click();
      await expect(page.locator('.member-assistant-panel')).toBeVisible();
    });
  }
}
