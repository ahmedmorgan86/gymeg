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

test('with nothing stored the system preference decides, like the client does', () => {
  assert.equal(run({light: true}).theme, 'light');
  assert.equal(run({light: false}).theme, 'dark');
});

test('a browser without matchMedia falls back to light', () => {
  assert.equal(run({noMedia: true}).theme, 'light');
});

test('a junk stored value is ignored, not painted', () => {
  assert.equal(run({stored: 'purple', light: true}).theme, 'light');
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
