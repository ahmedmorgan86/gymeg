// 24 December 2026: /signin is the spelling a typed address or an old link uses. No page in the site
// links to it - 412 internal links were checked - so it only ever answered 404, and a visitor looking
// for the sign-in page got the not-found screen. One redirect, and the address they guessed lands.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import config from '../next.config.ts';

test('a guessed sign-in spelling lands on the sign-in page', async () => {
  const redirects = await config.redirects();
  const rule = redirects.find((r) => r.source === '/signin');
  assert.ok(rule, '/signin has a redirect');
  assert.equal(rule.destination, '/sign-in', 'and it lands on the page that exists');
  assert.equal(rule.permanent, true, 'permanent: the real page is not coming back under this name');
});
