import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {aeoPages} from '../app/lib/aeo-pages.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sitemapSource = read('app/sitemap.ts');

test('the sitemap lists every answer and comparison page in both languages', () => {
  assert.match(sitemapSource, /aeoPages/, 'the sitemap builds its answer entries from the page list');
  for (const page of aeoPages) {
    assert.ok(page.slug.startsWith('/'), `${page.slug} is absolute`);
  }
  const answerPages = aeoPages.filter((page) => !page.slug.startsWith('/compare/'));
  assert.equal(answerPages.length, 8, 'seven answer pages plus the FAQ');
  assert.equal(aeoPages.filter((page) => page.slug.startsWith('/compare/')).length, 2, 'two comparison pages');
  assert.match(sitemapSource, /origin\+'\/en'\+page\.slug/, 'each page is listed in English too');
  assert.match(sitemapSource, /'x-default':ar/, 'each pair names its default language');
});

test('the trial page carries the site header and footer and keeps the language in its links', () => {
  const demo = read('app/demo/page.tsx');
  assert.match(demo, /<PublicChrome/, 'the trial page renders the shared chrome');
  assert.match(demo, /en \? '\/sign-in\?register=1&lang=en' : '\/sign-in\?register=1'/, 'sign-up keeps the language');
  assert.match(demo, /en \? '\/en' : '\/'/, 'back to home follows the language');
  assert.doesNotMatch(demo, /<main className="auth-shell" dir=/, 'the chrome owns the direction, not the card');
});

test('the 404 answers in the language of the address that failed', () => {
  const view = read('app/not-found-view.tsx');
  assert.match(view, /usePathname/, 'the 404 reads the address');
  assert.match(view, /startsWith\('\/en\/'\)/, 'an English address answers in English');
  assert.match(view, /<PublicChrome/, 'the 404 carries the header and footer');
  assert.doesNotMatch(view, /This page could not be found\.\s*<\/p>\s*<\/div>\s*<\/main>/, 'no English line is left inside the Arabic view');
});

test('the shared chrome is bilingual and links the real pages', () => {
  const chrome = read('app/public-chrome.tsx');
  assert.match(chrome, /export function PublicHeader/);
  assert.match(chrome, /export function PublicFooter/);
  assert.match(chrome, /<SiteBadge \/>/, 'the footer keeps the listing badge');
  assert.match(chrome, /'\/en\/pricing' : '\/pricing'/, 'pricing follows the language');
});
