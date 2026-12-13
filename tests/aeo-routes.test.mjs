import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

// Every answer page is its own route directory. A root-level catch-all would make the linter treat
// every path in the app as a page and turn ordinary <a href> links into errors across the codebase,
// so the pages are explicit and this test keeps them that way.
const source = readFileSync(new URL('../app/lib/aeo-pages.ts', import.meta.url), 'utf8');
const slugs = [...source.matchAll(/"slug": "([^"]+)"/g)].map((m) => m[1]);

test('the answer pages are listed', () => {
  assert.equal(slugs.length, 10, 'ten answer pages');
});

test('each answer page has its own Arabic and English route', () => {
  for (const slug of slugs) {
    if (slug.startsWith('/compare/')) continue;
    const name = slug.replace(/^\//, '');
    assert.ok(existsSync(new URL(`../app/${name}/page.tsx`, import.meta.url)), `app/${name}/page.tsx exists`);
    assert.ok(existsSync(new URL(`../app/en/${name}/page.tsx`, import.meta.url)), `app/en/${name}/page.tsx exists`);
  }
});

test('no root-level catch-all route swallows the rest of the site', () => {
  assert.equal(existsSync(new URL('../app/[slug]/page.tsx', import.meta.url)), false, 'app/[slug] is gone');
  assert.equal(existsSync(new URL('../app/en/[slug]/page.tsx', import.meta.url)), false, 'app/en/[slug] is gone');
});

test('each route looks its page up by the slug without a leading slash', () => {
  // findPage builds the lookup key itself, so passing "/faq" asked for "//faq", returned null,
  // and the page answered 404 even though the route existed.
  for (const slug of slugs) {
    if (slug.startsWith('/compare/')) continue;
    const name = slug.replace(/^\//, '');
    for (const dir of [`app/${name}`, `app/en/${name}`]) {
      const source = readFileSync(new URL(`../${dir}/page.tsx`, import.meta.url), 'utf8');
      assert.match(source, new RegExp(`findPage\\('', '${name}'\\)`), `${dir} looks up "${name}"`);
      assert.doesNotMatch(source, /findPage\('', '\//, `${dir} passes no leading slash`);
    }
  }
});
