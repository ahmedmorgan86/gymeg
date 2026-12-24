import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clubDesignStyle, defaultClubDesign} from '../app/lib/club-design.ts';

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
