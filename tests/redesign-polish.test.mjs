import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');

test('the band under the hero is his three pills, not a marquee', () => {
  // 24 December (b1cf3401), from his board: the volt marquee came out - "an extra band the board
  // does not have" - and the three pills under the hero carry the same three facts instead. The
  // marquee and its reverse row are gone, so the old assertion had nothing left to measure; what
  // this guards now is that the band says the three things and stays three, not a scrolling ribbon.
  const s = read('app/public-site.tsx');
  assert.doesNotMatch(s, /marqueeReverse/, 'the marquee band is gone');
  assert.match(s, /تطبيقات','Three apps'/, 'his three apps');
  assert.match(s, /عربي وإنجليزي/, 'Arabic and English');
  assert.match(s, /نسخة مشفرة كاملة يوميًا/, 'a full encrypted backup daily');
  assert.match(s, /14 يوم مجانًا/, 'and the trial length is still stated');
});

test('footers have columns and bottom bar everywhere', () => {
  const chrome = read('app/public-chrome.tsx');
  assert.match(chrome, /footerCols/);
  assert.match(chrome, /footerBar/);
  for (const f of ['app/public-site.tsx','app/features/features-site.tsx','app/pricing/pricing-site.tsx','app/legal-page.tsx']) {
    assert.match(read(f), /<PublicFooter en=/, f);
  }
});

test('login uses real product screenshots, not a stock athlete', () => {
  const s = read('app/sign-in/login.tsx');
  assert.match(s, /app-overview-demo/);
  assert.match(s, /member-app-home/);
  assert.doesNotMatch(s, /login-hero/);
});
