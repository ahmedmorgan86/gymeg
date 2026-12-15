import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';

const ar = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
const en = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  for (const [base, lang] of [[ar.url, 'ar'], [en.url, 'en']]) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    await ctx.addInitScript((l) => { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.member-theme', 'light'); }, lang);
    const page = await ctx.newPage();
    let posted = null;
    await page.route('**/api/member-session', async (route) => {
      if (route.request().method() !== 'POST') return route.fulfill({status: 401, contentType: 'application/json', body: '{"error":"auth"}'});
      posted = route.request().postData();
      await route.fulfill({status: 401, contentType: 'application/json', body: '{"error":"invalidPin"}'});
    });
    await page.goto(base + '?mode=auth&lang=' + lang);
    await page.locator('.member-login .pin-box').first().waitFor({timeout: 20000});
    await page.locator('.member-login input[name="phone"]').fill('01000000001');
    const boxes = page.locator('.member-login .pin-box');
    await boxes.first().click();
    await page.keyboard.type('123456');
    const before = await boxes.evaluateAll((els) => els.map((e) => e.value).join(''));
    await page.locator('.member-login form button').click();
    await page.locator('.member-login .pin-boxes-error').waitFor({timeout: 15000});
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => {
      const bs = Array.from(document.querySelectorAll('.member-login .pin-box'));
      const err = document.querySelector('.member-login .pin-boxes-error');
      const active = document.activeElement;
      return {
        values: bs.map((b) => b.value).join(''),
        ariaInvalid: bs.map((b) => b.getAttribute('aria-invalid')).join(','),
        rowClass: document.querySelector('.member-login .pin-boxes') ? document.querySelector('.member-login .pin-boxes').className : null,
        errorText: err ? (err.textContent || '').trim() : null,
        errorRole: err ? err.getAttribute('role') : null,
        focusOnFirstBox: active ? (active.classList.contains('pin-box') && active === bs[0]) : false,
        messageLine: document.querySelector('.member-login .member-login-error') ? document.querySelector('.member-login .member-login-error').textContent.trim() : null,
      };
    });
    const file = `/downloads/pin-signin-reject-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    out.push({tag, lang, posted, before, ...after, file});
    await ctx.close();
  }
}
await browser.close();
await ar.close(); await en.close();
console.log(JSON.stringify(out, null, 1));
