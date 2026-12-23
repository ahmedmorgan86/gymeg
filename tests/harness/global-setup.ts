// One bundle and one pair of servers for the whole run, shared by every worker. Bundling
// per worker meant four esbuild passes and four multi-megabyte page loads per run, which is
// what made the grid too slow to sit in front of a merge.
import {mkdirSync, writeFileSync} from 'node:fs';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
import {ASSISTANT} from './define.mjs';

export default async function globalSetup() {
  const rtl = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'ar', dir: 'rtl'});
  const ltr = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'en', dir: 'ltr'});
  const memberAr = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const memberEn = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  const signinAr = await serveBundle(await bundle('signin.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const signinEn = await serveBundle(await bundle('signin.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  const clubAr = await serveBundle(await bundle('clubhub.tsx', {globalCss: true, lang: 'ar'}), {lang: 'ar', dir: 'rtl'});
  const clubEn = await serveBundle(await bundle('clubhub.tsx', {globalCss: true, lang: 'en'}), {lang: 'en', dir: 'ltr'});
  // The consent card: three states, so the spec can prove the two choices are on screen even
  // when the record already holds an answer.
  const consentAr = await serveBundle(await bundle('consent.tsx', {globalCss: true, lang: 'ar'}), {lang: 'ar', dir: 'rtl'});
  const consentEn = await serveBundle(await bundle('consent.tsx', {globalCss: true, lang: 'en'}), {lang: 'en', dir: 'ltr'});
  const pinAr = await serveBundle(await bundle('pin.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const pinEn = await serveBundle(await bundle('pin.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  // A bundle that throws on load makes every spec report its own empty section, which reads as five
  // separate regressions and sends the reader looking in the wrong place: that is what a type error in
  // declaration order did on 2026-12-17 (the workspace rendered nothing, so settings and import "were not
  // in the menu"). Load the page once, catch the crash, and stop the whole run with the one real reason.
  await assertWorkspaceBoots(rtl.url, 'ar');
  await assertWorkspaceBoots(ltr.url, 'en');
  mkdirSync('test-results', {recursive: true});
  writeFileSync('test-results/servers.json', JSON.stringify({rtl: rtl.url, ltr: ltr.url, memberAr: memberAr.url, memberEn: memberEn.url, signinAr: signinAr.url, signinEn: signinEn.url, pinAr: pinAr.url, pinEn: pinEn.url, clubhubAr: clubAr.url, clubhubEn: clubEn.url, consentAr: consentAr.url, consentEn: consentEn.url}));
  return async () => {
    await rtl.close();
    await ltr.close();
    await memberAr.close();
    await memberEn.close();
    await signinAr.close();
    await signinEn.close();
    await clubAr.close();
    await clubEn.close();
    await consentAr.close();
  await consentEn.close();
  await pinAr.close();
    await pinEn.close();
  };
}

async function assertWorkspaceBoots(url: string, lang: string) {
  const {chromium} = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const crashes: string[] = [];
    const notServedAsScript: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (e) => crashes.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('response', (r) => {
      if (r.request().resourceType() !== 'script') return;
      const type = (r.headers()['content-type'] || '').toLowerCase();
      if (!/javascript|ecmascript/.test(type)) notServedAsScript.push(`${r.url()} answered ${type || 'no content type'}`);
    });
    await page.goto(url, {waitUntil: 'load'});
    await page.waitForTimeout(1500);
    // A crash in the bundle and a bundle that was never served as a script are different
    // problems with different fixes, so they never share one sentence.
    if (crashes.length) {
      throw new Error(`the ${lang} workspace bundle threw on load, so no section can be tested: ${crashes[0]}`);
    }
    if (notServedAsScript.length) {
      throw new Error(`the ${lang} page asked for a script and did not get javascript back, so the bundle never ran: ${notServedAsScript[0]}`);
    }
    const rendered = (await page.evaluate(() => document.body.innerText.trim().length)) > 0;
    if (!rendered) {
      const first = consoleErrors[0] ? ` The first console error was: ${consoleErrors[0]}` : '';
      throw new Error(`the ${lang} workspace bundle rendered an empty page, so no section can be tested.${first}`);
    }
  } finally {
    await browser.close();
  }
}
