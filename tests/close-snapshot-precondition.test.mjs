// 23 December 2026: «اعتماد لقطة الإقفال» looked live and did nothing. The handler was not dead:
// the form's submit returned silently when the counted-cash field was empty or not a plain number,
// so the button looked pressable and nothing happened - no dialog, no toast, no request. The
// precondition is now named on the screen and the button is disabled until it is met.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../app/reports-page.tsx', import.meta.url), 'utf8');

test('the close snapshot button is disabled until a counted amount is entered', () => {
  assert.match(page, /const closeCashValid=\/\^\\d\+\(\\\.\\d\{1,2\}\)\?\$\/\.test\(closeCash\)/, 'validity is computed from the field');
  assert.match(page, /<button className="button primary" disabled=\{!closeCashValid\}>/, 'the button cannot be pressed without it');
});

test('the screen says what is missing instead of staying silent', () => {
  assert.match(page, /!closeCashValid&&<p className="form-note" role="status">/, 'a status line names the precondition');
  assert.match(page, /النقدية الفعلية الأول كرقم عادي زي 1250 أو 1250\.50/, 'the line says what a valid amount looks like, not just that one is required');
  assert.match(page, /value=\{closeCash\} onChange=\{e=>setCloseCash\(e\.target\.value\)\}/, 'the field is controlled, so validity tracks what is typed');
});

test('the profile archive button needs a modal that can actually open', () => {
  const ws = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  // ModalContent() returns null when !canEdit, so a visible button there opens nothing.
  assert.match(ws, /onArchive=\{canEdit\?\(m\)=>\{setProfileId\(null\);setModal\(\{type:"archive",member:m\}\);\}:undefined\}/, 'the handler is only passed when the workspace can open the archive modal');
});
