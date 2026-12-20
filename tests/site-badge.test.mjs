import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const badge = readFileSync(new URL('../app/site-badge.tsx', import.meta.url), 'utf8');
const footers = ['../app/public-site.tsx', '../app/pricing/pricing-site.tsx', '../app/features/features-site.tsx', '../app/legal-page.tsx'];

test('the Machroui badge is plain markup with the exact address, box and loading rule', () => {
  assert.match(badge, /href="https:\/\/machroui\.com\/s\/gymeg\?utm_source=badge"/, 'the listing link carries their utm source');
  assert.match(badge, /src="https:\/\/machroui\.com\/api\/badge\?slug=gymeg"/, 'the badge image is their own endpoint');
  assert.match(badge, /alt="Featured on Machroui"/, 'the image has their alt text');
  assert.match(badge, /width=\{240\} height=\{56\}/, 'the box is 240x56');
  assert.match(badge, /loading="lazy"/, 'it loads lazily');
  assert.match(badge, /rel="noopener"/, 'the new tab cannot reach back');
  // Rendered by React, so it is in the HTML the server returns, not injected afterwards.
  assert.doesNotMatch(badge, /createElement\('script'\)/, 'no script injects it after load');
  // Their endpoint can fail; a broken-image icon in every footer is worse than no badge.
  // The markup still ships from the server and only leaves after the image reports failure.
  assert.match(badge, /onError=\{\(\)=>setFailed\(true\)\}/, 'a failed image hides the badge');
  assert.match(badge, /naturalWidth===0/, 'an image that failed before hydration is caught too');
  assert.match(badge, /if\(failed\)return null/, 'the failed badge leaves the footer entirely');
});

for (const path of footers) {
  test(`${path} renders the badge in its footer`, () => {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /import SiteBadge from '\.\.?\/(site-badge|\.\.\/site-badge)'/, 'the footer imports it');
    assert.match(source, /<SiteBadge\/>/, 'the footer renders it');
  });
}
