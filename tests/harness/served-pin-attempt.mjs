import {chromium} from '@playwright/test';
const browser = await chromium.launch({channel: 'chrome'});
const out = [];
for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
  for (const lang of ['ar', 'en']) {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    await ctx.addInitScript((l) => { try { localStorage.setItem('gymos.language', l); localStorage.setItem('gymos.member-theme', 'light'); } catch {} }, lang);
    const page = await ctx.newPage();
    const posts = [];
    page.on('request', (r) => { if (r.url().includes('/api/member-session') && r.method() === 'POST') posts.push(r.postData()?.slice(0, 120) ?? ''); });
    const responses = [];
    page.on('response', (r) => { if (r.url().includes('/api/member-session')) responses.push(r.status()); });
    const url = 'https://gymeg.com/member?lang=' + lang;
    await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
    let state = {url, w, lang};
    try {
      await page.locator('.member-login .pin-box').first().waitFor({timeout: 30000});
      state.boxes = await page.locator('.member-login .pin-box').count();
      state.singleField = await page.locator('.member-login input[name="pin"]').count();
      const before = `/downloads/served-pin-${tag}-${lang}.png`;
      await page.screenshot({path: before});
      state.before = before;
      await page.locator('.member-login input[name="phone"]').fill('01000000099');
      await page.locator('.member-login .pin-box').first().click();
      await page.keyboard.type('123456');
      state.typed = await page.locator('.member-login .pin-box').evaluateAll((els) => els.map((e) => e.value).join(''));
      await page.locator('.member-login form button').click();
      await page.locator('.member-login .pin-boxes-error').waitFor({timeout: 30000});
      await page.waitForTimeout(800);
      state.after = await page.evaluate(() => {
        const bs = Array.from(document.querySelectorAll('.member-login .pin-box'));
        const err = document.querySelector('.member-login .pin-boxes-error');
        const active = document.activeElement;
        return {
          values: bs.map((b) => b.value).join(''),
          error: err ? (err.textContent || '').trim() : null,
          role: err ? err.getAttribute('role') : null,
          ariaInvalid: bs.map((b) => b.getAttribute('aria-invalid')).join(','),
          focusFirst: active ? (active.classList.contains('pin-box') && active === bs[0]) : false,
        };
      });
      const after = `/downloads/served-pin-reject-${tag}-${lang}.png`;
      await page.screenshot({path: after});
      state.afterShot = after;
    } catch (e) {
      state.error = String(e).slice(0, 200);
      state.title = await page.title().catch(() => '');
      state.bodyStart = (await page.locator('body').innerText().catch(() => '')).slice(0, 200);
      const shot = `/downloads/served-pin-fail-${tag}-${lang}.png`;
      await page.screenshot({path: shot}).catch(() => {});
      state.failShot = shot;
    }
    state.posts = posts; state.responses = responses;
    out.push(state);
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
