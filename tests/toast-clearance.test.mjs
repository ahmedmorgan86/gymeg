// Toasts must never sit under the assistant launcher, and never paint on top of the open assistant sheet
// (2026-12-17). The clearance lives in one variable; the sheet case moves the toast above the sheet.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const panel = readFileSync(new URL('../app/assistant-panel.tsx', import.meta.url), 'utf8');

test('a toast hangs under the header, clear of the member rows', () => {
  // 26 December 2026, deliberate change: the toast was pinned to the bottom right and landed on the
  // member rows in the owner's review of the club console. It now sits under the header at every
  // width. The clearance variable is untouched - the shell and the member app still reserve it at
  // the bottom, and the open-sheet case below still lifts the toast above the panel. This test pins
  // the new place on purpose, not the old one.
  // 26 December 2026 (second change, measured): --header-h is published by useHeaderHeight, but a
  // session where the hook has not measured yet must still land the toast under the bar, and the bar
  // is 60px from 641 up and 48px below - the same numbers as --admin-topbar-h - not a guessed 82.
  assert.match(css, /\.toast\{[^}]*top:calc\(var\(--header-h,60px\) \+ 14px\);bottom:auto/);
});

test('the shell and the member app reserve more than the fallback, and the page reserves it too', () => {
  assert.match(css, /\.app-shell\{[^}]*--assistant-clearance:120px/);
  assert.match(css, /\.member-mobile-app\{[^}]*--assistant-clearance:170px/);
  assert.match(css, /@media ?\(max-width: ?640px\)\{[^}]*\.app-shell,\.member-mobile-app\{padding-block-end:var\(--assistant-clearance\)\}/);
});

test('the open assistant sheet marks itself, so a toast can move above it', () => {
  assert.match(panel, /data-assistant="open"/);
  // The rule applies at every width: the panel covers the bottom corner on a desktop too, and the toast
  // landed on top of its suggestion chips there (2026-12-17). 30px is the panel's 18px offset plus a gap.
  // 26 December 2026: with the sheet open the toast goes back to the bottom, above the panel, so
  // the header position has to be released first; top:auto is part of the rule now.
  assert.match(css, /body:has\(\[data-assistant="open"\]\) \.toast\{top:auto;bottom:calc\(var\(--assistant-sheet,60dvh\) \+ 30px\)\}/);
  assert.doesNotMatch(css, /@media\(max-width:640px\)\{[^}]*data-assistant/, 'the toast rule is not phone-only');
  assert.match(panel, /setProperty\(.--assistant-sheet./, 'the panel must report its real height');
  assert.match(panel, /new ResizeObserver\(measure\)/, 'and keep reporting it as the panel grows');
});
