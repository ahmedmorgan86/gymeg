import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readBrandCookie,brandCookieValue,BRAND_COOKIE} from '../app/lib/brand-cookie.ts';

// Ahmed, 25 December: the splash must show the club's own logo from the first frame. The brand is
// known in the browser before the packet arrives, but the splash is drawn on the server - so the
// identity travels in a cookie. The cookie is written by the browser, which makes it untrusted
// input: these are the values the server is allowed to draw, and the values it must refuse.
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ok = JSON.stringify({owner: 'club-a', name: 'Morgan Club', logoVersion: 'abc123'});

test('a usable cookie gives the club name and the logo version', () => {
  assert.deepEqual(readBrandCookie(ok), {owner: 'club-a', name: 'Morgan Club', logoVersion: 'abc123'});
});

test('nothing usable means nothing drawn, never a half brand', () => {
  for (const raw of [undefined, null, '', 'not json', '[]', '{}', '{"owner":"club-a"}', '{"name":"Morgan Club"}']) {
    assert.equal(readBrandCookie(raw), null, `refused: ${String(raw)}`);
  }
});

test('the logo version is an opaque token, and anything else is dropped rather than used', () => {
  for (const bad of ['../../etc/passwd', 'javascript:alert(1)', 'a b', 'x'.repeat(81), 'http://evil.test/x.png', 'data:image/png;base64,AAA']) {
    assert.equal(readBrandCookie(JSON.stringify({owner: 'club-a', name: 'Morgan Club', logoVersion: bad})).logoVersion, null, `dropped: ${bad}`);
  }
  assert.equal(readBrandCookie(JSON.stringify({owner: 'club-a', name: 'Morgan Club', logoVersion: 'v-1_2'}))?.logoVersion, 'v-1_2');
});

test('an image can never ride in the cookie', () => {
  const huge = 'data:image/png;base64,' + 'A'.repeat(5000);
  const parsed = readBrandCookie(JSON.stringify({owner: 'club-a', name: 'Morgan Club', logoVersion: huge}));
  assert.equal(parsed?.logoVersion, null, 'a data URL is not a version');
  const written = brandCookieValue({owner: 'club-a', name: 'Morgan Club', logoVersion: huge});
  assert.ok(written.length < 400, `the written cookie stays small: ${written.length}`);
  assert.equal(written.includes('data:image'), false);
});

test('the page reads the cookie on the server and hands it to the workspace', () => {
  const page = read('app/page.tsx');
  assert.match(page, /readBrandCookie\(\(await cookies\(\)\)\.get\(BRAND_COOKIE\)\?\.value\)/, 'the server awaits cookies() and validates the value');
  assert.match(page, /<Workspace initialBrand=/, 'the workspace is given it as a prop');
  const lazy = read('app/workspace-lazy.tsx');
  assert.match(lazy, /initialBrand=\{initialBrand\}/, 'the lazy wrapper forwards it');
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /useClubBrand\(packet,initialBrand/, 'the hook receives it');
});

test('the splash draws the served logo URL, not the app mark, when the cookie is there', () => {
  const hook = read('app/use-club-brand.ts');
  // The club is named as well as the version: /api/club-logo answers an anonymous request only
  // for the club it was asked about, and this is the one path that draws the brand when there is
  // no session to name it (an expired session on a tab that still holds the brand cookie).
  // Without the owner the route can only answer with the app mark.
  assert.match(hook, /clubLogoUrl\(initial\.logoVersion,initial\.owner\)/, 'the early brand points at /api/club-logo for its own club');
  assert.match(hook, /document\.cookie=BRAND_COOKIE/, 'and the same identity is written back for the next load');
  assert.match(hook, /brandCookieAttributes\(\)/, 'with the shared attributes');
});
