import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const badge = readFileSync(new URL('../app/site-badge.tsx', import.meta.url), 'utf8');
const footers = ['../app/public-site.tsx', '../app/pricing/pricing-site.tsx', '../app/features/features-site.tsx', '../app/legal-page.tsx'];

test('the Machroui listing link is plain markup, and nothing loads from their server', () => {
  assert.match(badge, /href="https:\/\/machroui\.com\/s\/gymeg\?utm_source=badge"/, 'the listing link carries their utm source');
  // 20 December: their badge endpoint answers 503 with a JSON maintenance page, and Chrome blocks
  // a JSON body in an <img> (ERR_BLOCKED_BY_ORB), which failed the crawl gate on /demo and
  // /privacy. The footer links the listing by name instead, so no request leaves our pages.
  assert.doesNotMatch(badge, /<img|\/api\/badge/, 'no image and no request to their badge endpoint');
  assert.match(badge, /Featured on Machroui/, 'the link still says what it opens');
  assert.match(badge, /rel="noopener"/, 'the new tab cannot reach back');
  assert.doesNotMatch(badge, /useEffect|createElement\('script'\)/, 'no script injects it after load');
});

for (const path of footers) {
  test(`${path} renders the badge in its footer`, () => {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    // Pages render the one unified PublicFooter; the badge lives there.
    const footer = source.includes('PublicFooter')
      ? readFileSync(new URL('../app/public-chrome.tsx', import.meta.url), 'utf8')
      : source;
    assert.match(footer, /import SiteBadge from '\.\.?\/(site-badge|\.\.\/site-badge)'/, 'the footer imports it');
    assert.match(footer, /<SiteBadge \/>|<SiteBadge\/>/, 'the footer renders it');
  });
}
