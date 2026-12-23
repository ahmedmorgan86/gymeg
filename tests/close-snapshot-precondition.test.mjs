// 23 December 2026: «اعتماد لقطة الإقفال» looked live and did nothing. The handler was not dead:
// the form's submit returned silently when the counted-cash field was empty or not a plain number,
// so the button looked pressable and nothing happened - no dialog, no toast, no request.
//
// The first fix disabled the button. Later the same day it was reversed, and the reason is written
// in the screen itself: a disabled button cannot explain itself, and an empty field made it look
// broken. What has to stay true is that nothing is saved without a plain amount and the screen says
// what is missing - which is what these tests assert.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../app/reports-page.tsx', import.meta.url), 'utf8');

test('the close snapshot cannot be saved without a counted amount', () => {
  // Plain string checks, not regexes: the source it looks for is itself a regular expression, and
  // escaping one regex inside another is how this test came to assert something that was not there.
  assert.ok(page.includes('const closeCashValid=/^\\d+(\\.\\d{1,2})?$/.test(closeCash);'), 'validity is computed from the field');
  assert.ok(page.includes('if(!/^\\d+(\\.\\d{1,2})?$/.test(raw)){setCloseHint(true);return;}'), 'the submit refuses anything that is not a plain amount');
  assert.ok(!page.includes('disabled={!closeCashValid}'), 'the button answers the press instead of being disabled');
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
