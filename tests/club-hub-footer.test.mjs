import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// /clubs is served by app/clubs/page.tsx -> CommercialPanel -> ClubHub. #1009 replaced the
// footer in app/commercial-panel.tsx, which is a branch the signed-in owner never reaches, so
// /clubs kept a footer with no links while /support-install got the shared one (measured live
// on build 1c36c01e, 21 December: /clubs footer.page-footer, 0 links). This holds the line in
// the component that actually renders.

const hub = readFileSync(new URL('../app/club-hub.tsx', import.meta.url), 'utf8');

test('the club hub renders the shared footer, not the bare copyright', () => {
  assert.match(hub, /import \{PublicFooter\} from '\.\/public-chrome';/, 'the shared footer is imported');
  assert.match(hub, /<footer[^>]*><PublicFooter en=\{!ar\}\/><\/footer>/, 'the footer renders PublicFooter with the page language');
  assert.doesNotMatch(hub, /<footer[^>]*><Copyright\/><\/footer>/, 'the copyright-only footer is gone');
});

test('no other public entry point keeps a footer with nothing in it', () => {
  const entryPoints = ['../app/clubs/page.tsx', '../app/commercial-panel.tsx', '../app/support-install/page.tsx'];
  for (const path of entryPoints) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /<footer[^>]*><Copyright\/><\/footer>/, `${path} still renders a footer with no links`);
  }
});
