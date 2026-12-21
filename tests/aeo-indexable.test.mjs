import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The answer pages are finished content with real prices, linked from every page's footer.
// They used to inherit the app-wide noindex from app/layout.tsx, so eight pages in two
// languages asked Google to stay away; Search Console showed 7 impressions in 90 days.
// These guards keep the answer pages indexable and keep the app itself out of the index.
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('the answer pages declare themselves indexable', () => {
  const page = read('app/aeo-page.tsx');
  const start = page.indexOf('export function aeoMetadata');
  assert.notEqual(start, -1, 'aeoMetadata must exist');
  const body = page.slice(start, page.indexOf('\n}', start));
  assert.match(body, /robots:\s*\{index:\s*indexingAllowed\(\),\s*follow:\s*true\}/, 'the answer pages must set robots index and follow explicitly, or they inherit the app default');
});

test('the app default stays noindex, so only pages that ask are indexed', () => {
  const layout = read('app/layout.tsx');
  assert.match(layout, /robots:\{index:false,follow:false\}/, 'the root layout must keep its noindex default');
});
