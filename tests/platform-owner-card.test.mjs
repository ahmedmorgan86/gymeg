import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 23 December 2026. Two things were wrong in a row, and the second one is why this test exists.
//
// 1. A club card read «صاحب المنصة — إدارة النادي» over «نشط · تجربة مجانية» for a customer's club.
//    The cause is app/lib/platform-directory.ts:4 - when the viewer is the platform owner the server
//    appends every tenant to their list and labels each one with the VIEWER's role. So the label
//    described Ahmed's relationship to a customer's club, and read like the customer's own role.
//    No customer holds platform rights: /platform is gated by ownerComplimentary(), which compares
//    the verified user id against GYMOS_PLATFORM_OWNER_ACCOUNT_ID and fails closed.
// 2. The first fix made it worse: it printed «مجاني دائم» for those clubs, which would tell the
//    owner that a paying customer is free. A customer club must always show its own licence.
test('a customer club listed for the platform owner reads as oversight, with its own licence', () => {
  const src = read('app/club-hub.tsx');
  assert.match(
    src,
    /c\.role==='platform-owner'\?t\('إشراف المنصة — نادي عميل','Platform oversight — a customer club'\)/,
    'the platform-owner label no longer says it is oversight of a customer club',
  );
  assert.ok(
    !/مجاني دائم، بلا تجربة ولا تجديد/.test(src),
    'a card can say "permanently free" again - that wording must never replace a customer club\'s own licence',
  );
  assert.match(
    src,
    /c\.role==='platform-owner'&&data\.platform&&<Link className="quiet" href="\/platform">/,
    'the platform owner card no longer links to /platform',
  );
});
