// Every console modal has to close the two ways a person expects: a click on the backdrop, and Escape.
//
// Measured on the live console 26 December 2026: «تسجيل عضو جديد» stayed open after a backdrop click
// and after Escape, because ConsoleDialog put the Escape handler on the backdrop's own onKeyDown (so
// it only fired while focus sat inside it) and had no backdrop click at all. The report preview had
// the same missing backdrop click. These assertions pin both handlers to the shared dialog so a new
// console modal inherits them instead of re-implementing them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const console_ = readFileSync(new URL('../app/member-console.tsx', import.meta.url), 'utf8');
const preview = readFileSync(new URL('../app/report-preview.tsx', import.meta.url), 'utf8');

test('the console dialog closes on a backdrop click and on Escape wherever focus is', () => {
  const dialog = console_.slice(console_.indexOf('export function ConsoleDialog'));
  assert.match(dialog, /onMouseDown=\{e=>\{if\(e\.target===e\.currentTarget\)close\(\);\}\}/, 'a click on the backdrop closes the dialog');
  assert.match(dialog, /document\.addEventListener\('keydown',onKey\)/, 'Escape is heard on the document, not only inside the dialog');
  assert.match(dialog, /if\(e\.key==='Escape'\)\{e\.stopPropagation\(\);close\(\);\}/, 'and it closes rather than just stopping the event');
  assert.match(dialog, /document\.removeEventListener\('keydown',onKey\)/, 'the listener is removed when the dialog unmounts');
});

test('the report preview closes on a backdrop click too', () => {
  assert.match(preview, /className="modal-backdrop" onMouseDown=\{e=>\{if\(e\.target===e\.currentTarget\)onClose\(\);\}\}/, 'a click outside the report closes it');
});
