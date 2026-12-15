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
    await page.goto(base + '?mode=auth&lang=' + lang);
    await page.locator('.member-login .pin-box').first().waitFor({timeout: 20000});
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const row = document.querySelector('.member-login .pin-boxes');
      const boxes = document.querySelectorAll('.member-login .pin-box');
      const form = document.querySelector('.member-login');
      const r = row?.getBoundingClientRect();
      return {
        innerWidth: window.innerWidth,
        boxes: boxes.length,
        rowWidth: r ? Math.round(r.width) : null,
        rowLeft: r ? Math.round(r.left) : null,
        rowRight: r ? Math.round(r.right) : null,
        formRight: form ? Math.round(form.getBoundingClientRect().right) : null,
        overflowsX: document.documentElement.scrollWidth > window.innerWidth,
        singleField: !!document.querySelector('.member-login input[name="pin"]'),
      };
    });
    const file = `/downloads/pin-signin-${tag}-${lang}.png`;
    await page.screenshot({path: file});
    out.push({tag, lang, ...info, file});

    // the rejection path: the app's own handler answering a 401 from the real endpoint shape
    const ctx2 = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    await ctx2.addInitScript((l) => { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.member-theme', 'light'); }, lang);
    const p2 = await ctx2.newPage();
    await p2.route('**/api/member-session', (route) => route.fulfill({status: 401, contentType: 'application/json', body: '{"error":"invalidPin"}'}));
    await p2.goto(base + '?mode=auth&lang=' + lang);
    await p2.locator('.member-login .pin-box').first().waitFor({timeout: 20000});
    for (let i = 0; i < 6; i++) await p2.locator('.member-login .pin-box').nth(i).fill(String(i + 1));
    await p2.waitForTimeout(150);
    const submit = p2.locator('.member-login button[type="submit"], .member-login form button').first();
    await submit.click();
    await p2.waitForTimeout(1200);
    const after = await p2.evaluate(() => {
      const boxes = Array.from(document.querySelectorAll('.member-login .pin-box'));
      const alert = document.querySelector('.member-login [role="alert"], .member-login .member-field-error');
      return {values: boxes.map((b) => b.value).join(''), alert: alert ? (alert.textContent || '').trim() : null, active: document.activeElement ? document.activeElement.className : ''};
    });
    const file2 = `/downloads/pin-signin-reject-${tag}-${lang}.png`;
    await p2.screenshot({path: file2});
    out.push({tag, lang, reject: after, file: file2});
    await ctx.close(); await ctx2.close();
  }
}
await browser.close();
await ar.close(); await en.close();
console.log(JSON.stringify(out, null, 1));
