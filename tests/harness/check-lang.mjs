import {chromium} from '@playwright/test';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
const en = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
const browser = await chromium.launch({channel: 'chrome'});
const ctx = await browser.newContext({viewport: {width: 390, height: 844}});
const page = await ctx.newPage();
await page.goto(en.url + '?mode=auth&lang=en');
await page.locator('.member-login .pin-box').first().waitFor();
await page.waitForTimeout(500);
const info = await page.evaluate(() => ({
  htmlLang: document.documentElement.lang,
  dir: document.documentElement.dir,
  stored: localStorage.getItem('gymos.language'),
  labels: Array.from(document.querySelectorAll('.member-login label')).map((l) => (l.textContent || '').trim().slice(0, 30)),
  button: (document.querySelector('.member-login form button')?.textContent || '').trim(),
  hint: (document.querySelector('.member-login-hint')?.textContent || '').trim(),
}));
console.log(JSON.stringify(info, null, 1));
await browser.close(); await en.close();
