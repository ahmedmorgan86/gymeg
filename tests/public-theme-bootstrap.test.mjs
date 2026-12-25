import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PUBLIC_THEME_BOOTSTRAP,PUBLIC_THEME_COOKIE,validPublicTheme,resolvePublicTheme} from '../app/lib/public-theme-bootstrap.ts';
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

// The suite above runs the inline script, which is what the browser executes before the first
// paint. `resolvePublicTheme()` is the same rule in TypeScript, and everything on the server and in
// the app reads THAT - so the two can drift apart without a single test noticing. This was the gap
// found on 25 December: changing the function's `return 'dark'` to `'light'` failed nothing.
//
// These tests call the function itself, and then make the two answer the same question side by side.
function callResolve({stored = null, cookie = null, light = true, noMedia = false} = {}) {
  const document = {cookie: cookie === null ? '' : `${PUBLIC_THEME_COOKIE}=${cookie}`};
  const window = noMedia ? {} : {matchMedia: () => ({matches: light})};
  const localStorage = {getItem: () => stored};
  const previous = {document: globalThis.document, window: globalThis.window, localStorage: globalThis.localStorage};
  Object.assign(globalThis, {document, window, localStorage});
  try {
    return resolvePublicTheme();
  } finally {
    Object.assign(globalThis, previous);
  }
}

test('resolvePublicTheme answers the same cases as the script', () => {
  assert.equal(callResolve({stored: 'light', light: false}), 'light', 'a stored light wins over a dark system');
  assert.equal(callResolve({stored: 'dark', light: true}), 'dark', 'a stored dark wins over a light system');
  assert.equal(callResolve({cookie: 'light'}), 'light', 'the cookie the server rendered is read');
  assert.equal(callResolve({}), 'dark', 'nothing stored is the kit default');
  assert.equal(callResolve({noMedia: true}), 'dark', 'a browser without matchMedia is the kit default, not a crash');
  assert.equal(callResolve({stored: 'purple', light: true}), 'dark', 'a junk value is ignored, not painted');
});

test('the function and the inline script agree on every input', () => {
  const cases = [
    {},
    {light: false},
    {stored: 'light'},
    {stored: 'dark'},
    {stored: 'purple'},
    {cookie: 'light'},
    {cookie: 'dark'},
    {cookie: 'nonsense'},
    {noMedia: true},
    {stored: 'dark', cookie: 'light', light: false},
    {stored: null, cookie: 'dark', light: true},
  ];
  for (const input of cases) {
    const fromFunction = callResolve(input);
    const fromScript = run(input).theme;
    assert.equal(fromFunction, fromScript, `function and script disagree for ${JSON.stringify(input)}: ${fromFunction} vs ${fromScript}`);
  }
});
