// The 404 title in the language of the path, in the raw HTML and in the browser.
//
//   GYMEG_BASE_URL=https://gymeg.com node --test tests/e2e/not-found-title.test.mjs
//
// Until 25 December 2026 the SSR HTML of an unmatched address carried the site's marketing title,
// and after the first fix it carried the Arabic title at every path: an English visitor, or a
// crawler, was told «الصفحة غير موجودة» under lang="en". The browser view sets the right title on
// its own, so the raw HTML is the half that fails silently — both are read here, three times each,
// and they must agree with the language of the path.

import {test} from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.GYMEG_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const CASES = [
  {path: '/zzz-nope', lang: 'ar', title: 'الصفحة غير موجودة'},
  {path: '/en/zzz-nope', lang: 'en', title: 'Page not found'},
];

let chromium;
try {
  ({chromium} = await import('@playwright/test'));
} catch {
  chromium = null;
}

const titleOf = (html) => (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [, ''])[1].trim();

test('an address that does not exist answers in the language of its path', async () => {
  const found = [];
  for (const {path, lang, title} of CASES) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await fetch(BASE + path, {headers: {'cache-control': 'no-cache'}});
      const html = await response.text();
      const raw = titleOf(html);
      if (response.status !== 404) found.push(`${path} #${attempt}: answered HTTP ${response.status}, expected 404`);
      if (!raw.includes(title)) found.push(`${path} #${attempt}: raw <title> is «${raw}», expected «${title}» for lang=${lang}`);
      const htmlLang = (html.match(/<html[^>]*\blang="([^"]*)"/i) || [, ''])[1];
      if (htmlLang && htmlLang !== lang) found.push(`${path} #${attempt}: <html lang="${htmlLang}"> under a ${lang} address`);
    }
  }
  assert.deepEqual(found, [], `404 title by path:\n${found.join('\n')}`);
});

test('the browser shows the same title the raw HTML carries', {skip: chromium ? false : 'playwright is not installed here'}, async () => {
  const browser = await chromium.launch();
  const found = [];
  try {
    const tab = await browser.newPage();
    for (const {path, lang, title} of CASES) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        const response = await tab.goto(BASE + path, {waitUntil: 'load', timeout: 60000});
        if (!response || response.status() !== 404) {
          found.push(`${path} #${attempt}: the page did not answer 404 — HTTP ${response ? response.status() : 'no response'}. This is the runner or the server, not the title.`);
          continue;
        }
        await tab.waitForTimeout(400);
        const seen = (await tab.title()).trim();
        if (!seen.includes(title)) found.push(`${path} #${attempt}: document.title is «${seen}», expected «${title}» for lang=${lang}`);
      }
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual(found, [], `404 title in the browser:\n${found.join('\n')}`);
});
