import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PUBLIC_THEME_BOOTSTRAP,PUBLIC_THEME_COOKIE,validPublicTheme} from '../app/lib/public-theme-bootstrap.ts';
import {publicSurface} from '../app/lib/public-language.ts';

// The bootstrap runs in the browser before anything else, so it is exercised here against the
// smallest document it touches: the four inputs it reads (localStorage, document.cookie,
// matchMedia, nothing at all) and the two attributes it writes.
function run({stored = null, cookie = null, light = true, noMedia = false} = {}) {
  const html = {attributes: {}, style: {}, setAttribute(k, v) { this.attributes[k] = v; }};
  const store = {getItem: () => stored};
  const document = {
    documentElement: html,
    cookie: cookie === null ? '' : `${PUBLIC_THEME_COOKIE}=${cookie}`,
  };
  const window = noMedia ? {} : {matchMedia: () => ({matches: light})};
  new Function('document', 'window', 'localStorage', PUBLIC_THEME_BOOTSTRAP)(document, window, store);
  return {theme: html.attributes['data-theme'], colorScheme: html.style.colorScheme};
}

test('the first paint takes the stored choice', () => {
  assert.equal(run({stored: 'light', light: false}).theme, 'light');
  assert.equal(run({stored: 'dark', light: true}).theme, 'dark');
});

test('the cookie carries the choice the server already rendered', () => {
  assert.deepEqual(run({cookie: 'dark', light: true}), {theme: 'dark', colorScheme: 'dark'});
});

// 23 December 2026, the owner's design kit v2 (8bf1dd22): dark is the default for a reader who has
// not chosen, and the operating system no longer decides. The three tests below used to assert the
// opposite - system preference, then light - which is the behaviour the kit replaced. What they
// guard now is the rule the kit set: an unset page is dark whatever the system says, and a stored
// choice still wins.
test('with nothing stored the kit default decides, not the system preference', () => {
  assert.equal(run({light: true}).theme, 'dark', 'a light system does not lighten an unset page');
  assert.equal(run({light: false}).theme, 'dark');
  assert.equal(run({stored: 'light', light: false}).theme, 'light', 'a chosen light still wins');
});

test('a browser without matchMedia still gets the kit default, and does not throw', () => {
  assert.equal(run({noMedia: true}).theme, 'dark');
});

test('a junk stored value is ignored, not painted', () => {
  assert.equal(run({stored: 'purple', light: true}).theme, 'dark', 'the junk is dropped and the default stands');
  assert.equal(validPublicTheme('purple'), false);
});

test('the theme attribute is written with color-scheme, so the scrollbar matches', () => {
  assert.equal(run({stored: 'dark'}).colorScheme, 'dark');
});

test('account surfaces never carry the public palette, public ones always do', () => {
  assert.equal(publicSurface('/', ''), true);
  assert.equal(publicSurface('/en', ''), true);
  assert.equal(publicSurface('/pricing', ''), true);
  assert.equal(publicSurface('/', '?workspace=1'), false);
  assert.equal(publicSurface('/clubs', ''), false);
  assert.equal(publicSurface('/member', ''), false);
  assert.equal(publicSurface('/platform', ''), false);
});
