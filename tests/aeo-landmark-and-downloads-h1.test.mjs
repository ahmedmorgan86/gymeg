import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 22 December, measured on the live build 53fc9298: /faq and /faq?lang=en were the only public
// pages with no <main> (main:0), and /en/downloads the only one with no <h1> (h1:0). Both come
// from shared blocks, so both are fixed in the block or in the page that calls it - not per route.
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the AEO page view renders a main landmark', () => {
  const view = read('app/aeo-page.tsx');
  assert.match(view, /<main[ >]/, 'the AEO view carries a main landmark');
});

test('the English downloads page gives its title to the h1', () => {
  const en = read('app/en/downloads/page.tsx');
  assert.match(en, /<DownloadsSection[^>]*titleAs="h1"/, 'the block prints the page heading as h1');
  assert.doesNotMatch(en, /<h1/, 'the page adds no second h1 of its own');
});

test('the Arabic downloads page keeps its own h1, and the block defaults to h2', () => {
  assert.match(read('app/downloads/page.tsx'), /<DownloadsSection[^>]*titleAs="h1"/, 'same heading level on the Arabic page');
  assert.match(read('app/downloads-section.tsx'), /titleAs='h2'/, 'the default stays h2, so the home page keeps one h1');
});
