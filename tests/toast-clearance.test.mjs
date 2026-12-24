// Toasts must never sit under the assistant launcher, and never paint on top of the open assistant sheet
// (2026-12-17). The clearance lives in one variable; the sheet case moves the toast above the sheet.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
const panel = readFileSync(new URL('../app/assistant-panel.tsx', import.meta.url), 'utf8');

test('a toast is placed above the launcher by the clearance variable', () => {
  assert.match(css, /\.toast\{[^}]*bottom:calc\(25px \+ var\(--assistant-clearance,84px\)\)/);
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
  assert.match(css, /body:has\(\[data-assistant="open"\]\) \.toast\{bottom:calc\(var\(--assistant-sheet,60dvh\) \+ 30px\)\}/);
  assert.doesNotMatch(css, /@media\(max-width:640px\)\{[^}]*data-assistant/, 'the toast rule is not phone-only');
  assert.match(panel, /setProperty\(.--assistant-sheet./, 'the panel must report its real height');
  assert.match(panel, /new ResizeObserver\(measure\)/, 'and keep reporting it as the panel grows');
});
