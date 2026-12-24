// The settings screen used to draw two tab rows: the page's own row of three, and a second row of
// four nested inside its first tab. Two rows claimed an active tab at once, and «المظهر والألوان»
// looked dead because it opened below a section that stayed on screen, so there was no path from
// the interface to the light theme (design review, 19 December 2026). These hold the fix.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workspace = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');

test('the settings screen draws one tab row, not two', () => {
  const rows = workspace.match(/<TaskPanels/g) ?? [];
  assert.equal(rows.length, 1, 'exactly one task row exists in the workspace shell');
});

test('the appearance gallery is not hidden behind a second row of tabs', () => {
  assert.ok(!workspace.includes('المظهر والألوان'), 'the nested appearance tab is gone');
  assert.match(workspace, /settings-sections/, 'its sections are stacked in the one tab that holds them');
});

test('the stacked sections are laid out, not run together', () => {
  const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
  assert.match(css, /\.settings-sections\{[^}]*display:grid/, 'the four sections are separated');
});
