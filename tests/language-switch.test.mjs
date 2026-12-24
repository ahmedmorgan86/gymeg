// 24 December 2026: the language chip carried one site-wide guess. On /en/pricing "عربي" went to the
// Arabic home instead of /pricing, and on /pricing "EN" went to /en/about instead of /en. The chip
// now names the same page in the other language, and the addresses it produces were checked against
// the live site: /en/contact is a 404 and /en/demo only redirects, so those pages switch with
// ?lang=en on their own path.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {languageCounterpart} from '../app/lib/seo.ts';

const cases = [
  ['/', false, '/en'],
  ['/en', true, '/'],
  ['/pricing', false, '/en/pricing'],
  ['/en/pricing', true, '/pricing'],
  ['/features', false, '/en/features'],
  ['/en/features', true, '/features'],
  ['/faq', false, '/en/faq'],
  ['/en/faq', true, '/faq'],
  ['/downloads', false, '/en/downloads'],
  ['/en/downloads', true, '/downloads'],
  ['/terms', false, '/en/terms'],
  ['/en/terms', true, '/terms'],
  ['/privacy', false, '/en/privacy'],
  ['/en/privacy', true, '/privacy'],
  ['/about', false, '/en/about'],
  ['/en/about', true, '/about'],
  ['/contact', false, '/contact?lang=en'],
  ['/demo', false, '/demo?lang=en'],
  ['/windows-install', false, '/windows-install?lang=en']
];

test('the chip stays on the same page in the other language', () => {
  for (const [path, en, want] of cases) {
    assert.equal(languageCounterpart(path, en), want, path + (en ? ' (en)' : ' (ar)'));
  }
});

test('no page switches to an address that is a 404 or a redirect', () => {
  for (const [path, en] of cases) {
    const href = languageCounterpart(path, en);
    assert.ok(!href.startsWith('/en/contact'), '/en/contact is a 404 on the live site');
    assert.ok(!href.startsWith('/en/demo'), '/en/demo only redirects to /demo?lang=en');
    assert.ok(href !== '/en/about' || path === '/about', 'the home page switches to /en, not /en/about');
  }
});

test('a page that publishes its English on its own path still wins', () => {
  const header = readFileSync(new URL('../app/public-header.tsx', import.meta.url), 'utf8');
  assert.match(header, /import \{languageCounterpart\} from '\.\/lib\/seo'/, 'the mapping lives in one place');
  assert.match(header, /usePathname/, 'the chip reads the page it is on');
  assert.match(header, /const langHref = langHrefProp \?\? languageCounterpart\(pathname \|\| '\/', en\)/,
    'the explicit prop still wins over the derived address');
});
