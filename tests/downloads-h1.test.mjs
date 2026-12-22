import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Measured on the live build 53fc9298, 22 December: /en/downloads was the only public page with
// no <h1> (h1:0) - every other page measured exactly one. The Arabic page passes titleAs="h1"
// to the shared downloads block; the English page did not, so the block printed its title as an
// h2 and the page had no heading at all.

const en = readFileSync(new URL('../app/en/downloads/page.tsx', import.meta.url), 'utf8');
const ar = readFileSync(new URL('../app/downloads/page.tsx', import.meta.url), 'utf8');

test('the English downloads page gives its title to the h1', () => {
  assert.match(en, /<DownloadsSection[^>]*titleAs="h1"/, 'the block prints the page heading as h1');
  assert.doesNotMatch(en, /<h1/, 'the page adds no second h1 of its own');
});

test('the Arabic downloads page keeps its own h1', () => {
  assert.match(ar, /<DownloadsSection[^>]*titleAs="h1"/, 'same heading level on the Arabic page');
});

test('the shared block only prints an h1 when it is asked to', () => {
  const block = readFileSync(new URL('../app/downloads-section.tsx', import.meta.url), 'utf8');
  assert.match(block, /titleAs='h2'/, 'the default stays h2, so the home page keeps one h1');
});
