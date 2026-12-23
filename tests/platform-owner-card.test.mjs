import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 23 December 2026, Ahmed's screenshot: a club where he is platform owner showed
//   «صاحب المنصة — إدارة النادي» and under it «نشط · تجربة مجانية»
// and offered only «دخول لوحة النادي», with no way to reach /platform from the card.
// The card printed the licence status for every role, and the licence row for that club is a
// trial row, so the platform owner's own account was advertised to him as a free trial.
test('a platform owner club card does not say trial, and offers the platform dashboard', () => {
  const src = read('app/club-hub.tsx');
  assert.match(
    src,
    /c\.role==='platform-owner'\?<p>\{t\('صاحب المنصة — مجاني دائم، بلا تجربة ولا تجديد'/,
    'the platform owner card no longer has its own permanent-licence line',
  );
  assert.match(
    src,
    /c\.role==='platform-owner'&&data\.platform&&<Link className="quiet" href="\/platform">/,
    'the platform owner card no longer links to /platform',
  );
  // The trial wording must not be reachable from the platform-owner branch.
  const branch = src.slice(src.indexOf("c.role==='platform-owner'?<p>"), src.indexOf('دخول لوحة النادي'));
  assert.ok(!/تجربة مجانية/.test(branch), 'the platform-owner branch still carries trial wording');
});
