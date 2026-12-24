// 24 December 2026: the shared footer carried the owner's personal WhatsApp number and nothing
// else, on eight public pages, while the company already had an address and a contact page. Every
// page now offers support@gymeg.com and /contact; the personal number is left exactly as it was,
// because removing it is the owner's decision, not a side effect of adding a link.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const chrome = readFileSync(new URL('../app/public-chrome.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/public-chrome.module.css', import.meta.url), 'utf8');

test('the footer imports the company address instead of writing it twice', () => {
  assert.match(chrome, /import \{SUPPORT_EMAIL\} from '\.\/contact-band'/, 'one source for the address');
  assert.doesNotMatch(chrome, /support@gymeg\.com/, 'the literal is not repeated in the footer');
  assert.match(chrome, /'mailto:' \+ SUPPORT_EMAIL/, 'the address is a mailto link');
});

test('both footer variants offer the address and the contact page', () => {
  const compact = chrome.slice(chrome.indexOf('if (compact)'), chrome.indexOf('return (\n    <footer'));
  assert.match(compact, /href=\{'\/contact' \+ \(en \? '\?lang=en' : ''\)\}/, 'the compact bar links the contact page');
  assert.match(compact, /mailto:' \+ SUPPORT_EMAIL/, 'the compact bar carries the address');
  const full = chrome.slice(chrome.indexOf('footerCols'));
  assert.match(full, /href=\{'\/contact' \+ \(en \? '\?lang=en' : ''\)\}/, 'the full footer links the contact page');
  assert.match(full, /mailto:' \+ SUPPORT_EMAIL/, 'the full footer carries the address');
});

test('the personal WhatsApp number and the social links stay where they were', () => {
  assert.match(chrome, /wa\.me\/\$\{WHATSAPP_NUMBER\}/, 'the owner number is untouched');
  assert.match(chrome, /facebook\.com\/1456163137578933/, 'facebook stays');
});

test('the address never breaks across a line', () => {
  assert.match(css, /\.footerEmail \{\s*white-space: nowrap;/, 'support@gymeg.com is one token');
});

test('the sign-in chooser offers the address and the contact page beside the WhatsApp link', () => {
  const paths = readFileSync(new URL('../app/sign-in/paths.tsx', import.meta.url), 'utf8');
  assert.match(paths, /import \{SUPPORT_EMAIL\} from '\.\.\/contact-band'/, 'one source for the address');
  assert.match(paths, /mailto:' \+ SUPPORT_EMAIL/, 'the chooser carries the address');
  assert.match(paths, /href=\{'\/contact' \+ \(en \? '\?lang=en' : ''\)\}/, 'the chooser links the contact page');
  assert.match(paths, /wa\.me\/201097905455/, 'the owner number is untouched');
});
