// Screens for a pull request, captured inside CI so a UI change can be looked at without a
// Vercel preview (branch previews are off) and without a local build.
//
//   SCREENS_BASE=http://127.0.0.1:3000 SCREENS_ROUTES=/sign-in,/member node tests/e2e/screens.mjs
//
// Every route is captured at 390 and 1280, Arabic and English, light and dark. A capture that is
// blank, that threw on the page, or that came back smaller than a readable screen fails the run:
// an empty picture is not evidence.
//
// A console screen sits behind the sign-in. Ask for one by prefixing the token with `club:` and
// the run signs in first with E2E_DEMO_EMAIL / E2E_DEMO_PASSWORD — the rehearsal club account, kept
// in the repository secrets. The sign-in itself is checked before anything is captured, and a
// capture that lands back on the sign-in form fails the run, so a broken login can never look like
// a screenshot of the dashboard.
//
//   club            the console after signing in
//   club:finance    Collections
//   club:dues       Memberships & balances, Collect balances tab
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';

const BASE = process.env.SCREENS_BASE ?? 'http://127.0.0.1:3000';
const OUT = process.env.SCREENS_OUT ?? 'tests/e2e/screens';
const ROUTES = (process.env.SCREENS_ROUTES ?? '/,/pricing,/sign-in,/member')
  .split(',').map(r => r.trim()).filter(Boolean);
const VIEWPORTS = [{width: 390, height: 844, name: '390'}, {width: 1280, height: 900, name: '1280'}];
const LANGS = ['ar', 'en'];
const THEMES = ['light', 'dark'];
const MIN_BYTES = 8_000;
const EMAIL = process.env.E2E_DEMO_EMAIL ?? '';
const PASSWORD = process.env.E2E_DEMO_PASSWORD ?? '';
// A console screen needs a database behind it to sign in to, and the build this job serves has
// none: it is the pull request's own tree, started with `npm start` and nothing else. So a `club:`
// route is captured on the deployed site instead, where the rehearsal club exists, and the file
// name says `live-` so nobody mistakes it for the pull request's own build.
const LIVE = process.env.SCREENS_LIVE_BASE ?? 'https://gymeg.com';

// The console names each section in the reader's language; both are matched so the capture works
// in the Arabic and the English pass.
const SECTIONS = {
  finance: {ar: 'التحصيل', en: 'Collections'},
  operations: {ar: 'الاشتراكات والمستحقات', en: 'Memberships & balances'},
};
const TABS = {
  dues: {ar: 'تحصيل المستحقات', en: 'Collect balances'},
};

await mkdir(OUT, {recursive: true});
const browser = await chromium.launch({channel: 'chrome'});
const failures = [];
let count = 0;

async function openSection(page, lang, label) {
  const wanted = [label.ar, label.en];
  await page.evaluate(() => document.querySelectorAll('details.nav-group').forEach(d => { d.open = true; }));
  await page.waitForTimeout(400);
  const clicked = await page.evaluate(list => {
    const button = [...document.querySelectorAll('details.nav-group button[aria-label]')]
      .find(b => list.includes((b.getAttribute('aria-label') || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  }, wanted);
  if (!clicked) throw new Error(`nav item not found: ${wanted.join(' / ')} (${lang})`);
  await page.waitForTimeout(5000);
}

async function openTab(page, label) {
  const clicked = await page.evaluate(list => {
    const button = [...document.querySelectorAll('button,[role=tab]')]
      .find(b => list.includes((b.innerText || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  }, [label.ar, label.en]);
  if (!clicked) throw new Error(`tab not found: ${label.ar} / ${label.en}`);
  await page.waitForTimeout(4000);
}

async function signIn(page) {
  if (!EMAIL || !PASSWORD) throw new Error('club: route asked for but E2E_DEMO_EMAIL / E2E_DEMO_PASSWORD are not set');
  await page.goto(LIVE + '/sign-in', {waitUntil: 'domcontentloaded', timeout: 60_000});
  const email = page.locator('input[name=email]').first();
  await email.waitFor({timeout: 30_000});
  await email.fill(EMAIL);
  await page.locator('input[name=password]').first().fill(PASSWORD);
  await Promise.all([
    page.waitForNavigation({timeout: 60_000}).catch(() => {}),
    page.locator('button.primary').first().click(),
  ]);
  await page.waitForTimeout(3000);
  const door = page.getByRole('button', {name: /دخول لوحة النادي|Enter the club console/}).first();
  if (await door.count()) { await door.click(); await page.waitForTimeout(4500); }
  const stillSignIn = await page.evaluate(() => Boolean(document.querySelector('input[name=password]')));
  if (stillSignIn || /\/sign-in/.test(page.url())) throw new Error('sign-in did not take: still on the sign-in form');
  const text = (await page.evaluate(() => document.body?.innerText ?? '')).trim();
  if (text.length < 200) throw new Error('signed in but the console rendered almost no text');
}

async function openClubRoute(page, token) {
  const [, section, extra] = token.split(':');
  if (section === 'finance') await openSection(page, 'club', SECTIONS.finance);
  else if (section === 'dues') { await openSection(page, 'club', SECTIONS.operations); await openTab(page, TABS.dues); }
  else if (section && section !== 'home') throw new Error(`unknown club route: ${token}`);
  else await page.waitForTimeout(2500);
  return extra;
}

for (const route of ROUTES) {
  const isClub = route === 'club' || route.startsWith('club:');
  for (const viewport of VIEWPORTS) {
    for (const lang of LANGS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({viewport: {width: viewport.width, height: viewport.height}});
        await context.addInitScript(([l, t]) => {
          localStorage.setItem('gymos.language', l);
          localStorage.setItem('gymos.public-theme', t);
        }, [lang, theme]);
        const page = await context.newPage();
        const errors = [];
        const resourceErrors = [];
        page.on('pageerror', e => errors.push(e.message));
        // A gated screen answers 401 for its own data before it paints, and that is the screen we
        // came to look at. Resource errors are recorded in the report; only a 5xx fails the run.
        page.on('console', m => {
          if (m.type() !== 'error') return;
          const text = m.text();
          if (/Failed to load resource/.test(text)) resourceErrors.push(text);
          else errors.push(text);
        });
        page.on('response', r => { if (r.status() >= 500) resourceErrors.push(`HTTP ${r.status()} ${r.url()}`); });
        const slug = isClub
          ? 'live-' + (route === 'club' ? 'console' : route.slice(5).replace(/\//g, '-'))
          : (route.replace(/^\/$/, 'home').replace(/^\//, '').replace(/\//g, '-') || 'home');
        const name = `${slug}-${viewport.name}-${lang}-${theme}`;
        try {
          if (isClub) {
            await signIn(page);
            await openClubRoute(page, route);
          } else {
            const response = await page.goto(BASE + route, {waitUntil: 'networkidle', timeout: 60_000});
            if (response && response.status() >= 400) throw new Error(`HTTP ${response.status()}`);
          }
          const file = `${OUT}/${name}.png`;
          const buffer = await page.screenshot({path: file, fullPage: true});
          count += 1;
          if (buffer.length < MIN_BYTES) throw new Error(`blank capture (${buffer.length} bytes)`);
          const text = (await page.evaluate(() => document.body?.innerText ?? '')).trim();
          if (text.length < 20) throw new Error('the page rendered no text');
          if (isClub && await page.evaluate(() => Boolean(document.querySelector('input[name=password]')))) throw new Error('bounced back to the sign-in form');
          if (errors.length) throw new Error(`page errors: ${errors.slice(0, 3).join(' | ')}`);
          const serverError = resourceErrors.find(e => /HTTP 5\d\d/.test(e));
          if (serverError) throw new Error(serverError);
          console.log(`ok ${name}${resourceErrors.length ? ` (${resourceErrors.length} gated resource)` : ''}`);
        } catch (error) {
          failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
          console.log(`FAIL ${name}`);
        } finally {
          await context.close();
        }
      }
    }
  }
}

await writeFile(`${OUT}/report.txt`, failures.length ? failures.join('\n') : `all ${count} captures ok\n`);
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} capture(s) failed:\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`\n${count} captures written to ${OUT}`);
