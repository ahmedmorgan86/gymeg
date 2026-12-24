import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clubDesignStyle, defaultClubDesign, presetAccentStyle, presetThemeStyle} from '../app/lib/club-design.ts';

/* The palette keys a club design used to write straight onto <html>. Inline custom properties beat the
   stylesheet, so a design saved before the design kit kept the page grey while every token in
   app/design-kit.css measured correct. These keys are the ones the kit now owns. */
const PALETTE = ['--bg', '--background', '--surface', '--surface-soft', '--text', '--muted', '--line', '--ink', '--sub'];

test('a design saved before the kit keeps its identity and stops painting the page', () => {
  const legacy = defaultClubDesign();
  assert.equal('v' in legacy, false, 'a legacy design carries no version');
  const vars = clubDesignStyle(legacy);
  for (const key of PALETTE) assert.equal(key in vars, false, `${key} must not be set by a legacy design`);
  assert.ok(vars['--purple'], 'the accent still applies');
  assert.ok(vars['--club-radius'], 'the radius still applies');
  assert.ok(vars['--club-background-image'] !== undefined, 'the club images still apply');
});

test('a design saved by the current editor still applies its whole palette', () => {
  const vars = clubDesignStyle({...defaultClubDesign(), v: 2});
  for (const key of PALETTE) assert.ok(key in vars, `${key} should be set by a v2 design`);
});

test('the editor stamps the version, so the migration cannot come back', () => {
  const editor = readFileSync(new URL('../app/club-design-editor.tsx', import.meta.url), 'utf8');
  assert.match(editor, /save\(\{\.\.\.d,\s*v:\s*2\}\)/, 'a save must record v:2');
});

/* The preview is the only place the owner sees the colours before saving, and it sits inside the same
   `<html>` that a legacy design no longer paints. Asking it for `d` (no version) left the four colour
   pickers painting nothing until the save, and the save stamps v:2 - so the preview promised one page
   and delivered another, which is the same lie this file exists to end. */
test('the editor preview asks for the palette the save will store', () => {
  const editor = readFileSync(new URL('../app/club-design-editor.tsx', import.meta.url), 'utf8');
  assert.match(editor, /clubDesignStyle\(\{\.\.\.\(valid\?d:defaultClubDesign\(theme\)\),v:2\}\)/, 'the preview must request the v2 palette');
});

test('the theme preset writes no palette onto <html>', () => {
  /* #1309 gated the club design and the page stayed grey: the palette was also coming from the theme
     preset, which workspace.tsx merged into the same inline style on <html>. Inline beats the
     stylesheet, so app/design-kit.css measured correct while the screen kept #1B1729. */
  const accent = presetAccentStyle();
  for (const key of PALETTE) assert.equal(key in accent, false, `${key} must not be written onto <html> by the preset`);
  assert.ok(accent['--purple'], 'the accent still applies');
  assert.ok(accent.colorScheme, 'the colour scheme still applies');

  const full = presetThemeStyle();
  assert.ok(full['--bg'], 'presetThemeStyle keeps its palette for the surfaces that scope it');
});

test('the workspace mirrors the accent, not the palette, onto <html>', () => {
  const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  const effect = source.slice(source.indexOf('document.documentElement'), source.indexOf('document.documentElement') + 600);
  assert.match(effect, /presetAccentStyle\(/, 'the <html> effect must use the accent-only preset');
  assert.doesNotMatch(effect, /presetThemeStyle\(/, 'the <html> effect must not merge the full preset');
});
