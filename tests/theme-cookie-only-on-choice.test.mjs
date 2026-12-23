import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 23 December 2026: the site wrote gymos.public-theme into the cookie on the first visit, which turned
// the system preference into a stored choice nobody made - a reader whose OS was dark, arriving while
// the page opened light, stayed light for good. The cookie now records an explicit choice only.
const sync = readFileSync(new URL('../app/public-theme-sync.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../app/use-public-theme.ts', import.meta.url), 'utf8');

test('applying the theme never writes the cookie', () => {
  assert.doesNotMatch(sync, /document\.cookie\s*=/, 'the sync writes the attribute, not the stored choice');
});

test('the toggle is what stores the choice, in both places the server and the client read', () => {
  const setTheme = /const setTheme = [\s\S]*?\n  \};/.exec(hook)?.[0] ?? '';
  assert.match(setTheme, /localStorage\.setItem\(KEY, next\)/, 'the client reads localStorage first');
  assert.match(setTheme, /document\.cookie = `\$\{KEY\}=\$\{next\}/, 'and the server reads the cookie, so the choice writes both');
});
