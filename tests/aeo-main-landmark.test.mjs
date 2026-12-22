import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Measured on the live site 22 December, build 53fc9298: /faq and /faq?lang=en were the only
// public pages with no <main> in the DOM (main:0), because the shared AEO page view rendered an
// <article> as its root. Every AEO page inherits that view, so the landmark belongs here rather
// than in app/faq/page.tsx.

const view = readFileSync(new URL('../app/aeo-page.tsx', import.meta.url), 'utf8');

test('the AEO page view renders a main landmark', () => {
  assert.match(view, /<main className=\{styles\.page\}>/, 'the page body is a main element');
  assert.doesNotMatch(view, /<article className=\{styles\.page\}>/, 'the article root is gone');
});

test('the landmark keeps the class the stylesheet sizes', () => {
  // aeo-page.module.css sizes `.page` and never names an element, so swapping the tag cannot
  // move the layout. This fails if someone adds an element selector that the swap would miss.
  const css = readFileSync(new URL('../app/aeo-page.module.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /(^|[},])\s*article\b/m, 'no rule depends on the article element');
  assert.match(css, /\.page\{[^}]*max-width/, 'the .page class carries the layout');
});

test('the page routes that use this view do not wrap it in a second main', () => {
  const route = readFileSync(new URL('../app/faq/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(route, /<main/, 'the route adds no landmark of its own');
});
