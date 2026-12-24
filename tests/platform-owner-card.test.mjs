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
    /\{data\.platform&&<Link className="quiet" href="\/platform">/,
    'a card in the platform owner\'s own list no longer links to /platform',
  );
});

// 23 December 2026, third report on the same card. The link to /platform existed, but only on the
// cards the server labels platform-owner - the customer clubs. On the owner's OWN club the card
// read «صاحب النادي» and offered «دخول لوحة النادي» alone, so the one card he opens had no way to
// his own dashboard. The condition is the viewer's platform flag, not the card's role.
test('every card in the platform owner list reaches /platform, his own clubs included', () => {
  const src = read('app/club-hub.tsx');
  assert.doesNotMatch(src, /c\.role==='platform-owner'&&data\.platform&&<Link className="quiet" href="\/platform">/,
    'the platform link is gated on the card role again');
  assert.match(src, /\{data\.platform&&<Link className="quiet" href="\/platform">\{t\('لوحة المنصة/, 'the link carries its own label');
  assert.match(src, /<button disabled=\{busy\} onClick=\{\(\)=>open\(c\)\}>\{t\('دخول لوحة النادي','Enter club workspace'\)\}<\/button>\{data\.platform&&<Link/,
    'the platform link sits beside «دخول لوحة النادي», not instead of it');
});

// The link is inline by default, so it shared the button's line and its label wrapped across two
// lines on the served card (seen on e95d35ae, 390 and 1280). It gets its own line under the button.
test('the platform link under a club card sits on its own line', () => {
  const css = ((read('app/globals.css') + read('app/app-globals.css')).replace(/@media \(/g,'@media('));
  assert.match(css, /\.commercial-card>a\.quiet\{display:inline-flex;align-items:center;margin-block-start:10px/, 'the quiet link is a block-level link with its own spacing');
  assert.match(css, /\.commercial-card>a\.quiet\{[^}]*border:0/, 'it no longer draws a second button border');
});
