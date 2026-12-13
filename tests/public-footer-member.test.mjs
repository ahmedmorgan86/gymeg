import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('both public footers send people to the members app and nowhere else', () => {
  for (const file of ['app/public-chrome.tsx', 'app/public-site.tsx']) {
    const source = read(file);
    assert.match(source, /href="\/member"/, `${file} links the members sign-in`);
    assert.doesNotMatch(source, /member-preview/, `${file} keeps the internal preview out of the footer`);
  }
});

test('robots.txt keeps the member app routes out of search', () => {
  const source = read('app/robots.ts');
  assert.match(source, /'\/member'/, '/member stays disallowed');
  assert.match(source, /'\/member-preview'/, '/member-preview stays disallowed');
});
