// 24 December 2026: every public page that wanted "talk to us" pointed at the platform owner's
// personal WhatsApp number. Publishing a person's number on nine pages is his decision; the company
// address is not. The band gives the public pages one company route, and keeps WhatsApp behind a flag.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the company route exists and carries no personal number', () => {
  const band = read('app/contact-band.tsx');
  assert.match(band, /export const SUPPORT_EMAIL = 'support@gymeg\.com'/, 'the company address');
  assert.match(band, /export const CONTACT_PATH = '\/contact'/, 'and the contact page');
  assert.match(band, /export const WHATSAPP_ENABLED = false/, 'WhatsApp is a switch that is off');
  assert.doesNotMatch(band, /201097905455/, 'no personal number in the shared component');
  assert.ok(existsSync(new URL('../app/contact/page.tsx', import.meta.url)), 'the contact page exists');
  // 25 December 2026: the view moved to app/contact/contact-view.tsx so that /en/contact could render
  // the same copy instead of a second one. The behaviour is the same, so the assertions follow it.
  const page = read('app/contact/page.tsx');
  const view = read('app/contact/contact-view.tsx');
  assert.match(page, /<ContactView en=\{requested === 'en'\}\/>/, 'the Arabic route renders the view with the query language');
  assert.match(view, /mailto:' \+ SUPPORT_EMAIL/, 'the page offers the inbox');
  assert.match(view, /const t = \(ar: string, enText: string\) => \(en \? enText : ar\)/, 'and answers in both languages');
  assert.ok(existsSync(new URL('../app/en/contact/page.tsx', import.meta.url)), 'the English path exists too');
});

test('the public pages that ask a question offer the company route', () => {
  for (const [file, why] of [
    ['app/demo/page.tsx', 'not ready to create an account'],
    ['app/aeo-page.tsx', 'the FAQ and guide pages'],
    ['app/pricing/pricing-site.tsx', 'under the price table'],
    ['app/features/features-site.tsx', 'not sure it fits your club'],
    ['app/downloads/page.tsx', 'not ready to create an account, on the downloads page'],
    ['app/sign-in/login.tsx', 'need help before you create an account'],
    ['app/pricing/pricing-site.tsx', 'which plan fits your club, under the cards'],
  ]) {
    const src = read(file);
    assert.match(src, /ContactBand/, `${why} (${file}) renders the band`);
    assert.doesNotMatch(src, /201097905455/, `${file} carries no personal number`);
  }
});
