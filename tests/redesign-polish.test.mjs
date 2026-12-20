import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');

test('marquee is rich: two rows, numbers, trial trio', () => {
  const s = read('app/public-site.tsx');
  assert.match(s, /marqueeReverse/);
  assert.match(s, /30 يوم مجانًا/);
  assert.match(s, /500 /);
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
