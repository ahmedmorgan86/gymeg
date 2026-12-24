// A control that cannot act must say why, in plain Arabic, with the real reason (2026-12-17): the backup
// button was disabled with nothing on screen, and a 409 clubChanged came out as "Backup download failed".
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {actionReason, failureCode} from '../app/lib/action-reasons.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the club-being-written reason is the sentence the owner asked for, and offers a retry', () => {
  assert.equal(actionReason('clubChanged', true).text, 'النادي قيد التعديل الآن، حاول بعد قليل');
  assert.equal(actionReason('clubChanged', true).retry, true);
  assert.equal(actionReason('conflict', true).text, actionReason('clubChanged', true).text, 'a revision conflict says the same thing');
});

test('reasons that cannot be fixed by trying again do not offer a retry', () => {
  assert.equal(actionReason('forbidden', true).retry, false);
  assert.equal(actionReason('auth', true).retry, false);
});

test('an unknown code still says what to do instead of going silent', () => {
  const reason = actionReason('somethingNew', true);
  assert.ok(reason.text.length > 10);
  assert.match(reason.text, /جرّب تاني/);
  assert.equal(reason.retry, true);
});

test('the code survives a thrown error and a bare string', () => {
  assert.equal(failureCode(new Error('clubChanged')), 'clubChanged');
  assert.equal(failureCode('busy'), 'busy');
  assert.equal(failureCode(null), '');
});

test('the backup panel shows the reason while disabled, and the reason plus a retry when refused', () => {
  const panel = read('../app/backup-panel.tsx');
  assert.match(panel, /const blocked=busy\|\|Boolean\(clubBusy\)/, 'a workspace write disables the button up front');
  assert.match(panel, /id="backup-download-blocked"[^>]*>\{actionReason\('clubChanged',ar\)\.text\}/, 'the pre-click reason is on screen');
  assert.match(panel, /id="backup-download-why"/, 'the busy state says it is preparing');
  assert.match(panel, /actionReason\(failure,ar\)\.text/, 'the refusal shows the server reason');
  assert.match(panel, /runDownload\(\)\}\>\{t\('جرّب تاني','Try again'\)\}/, 'the retry sits next to it');
  const workspace = read('../app/workspace.tsx');
  assert.match(workspace, /<BackupPanel[^>]*clubBusy=\{busy\}/, 'the panel is told when the club is being written');
});

test('a refused download keeps the server code instead of a flat backup error', () => {
  const client = read('../app/lib/backup-client.ts');
  assert.match(client, /const errorCode=async\(r:Response\)/, 'the client reads the code off the response');
  assert.doesNotMatch(client, /if\(!r\.ok\)throw Error\('backup'\)/, 'no refusal is flattened to "backup"');
});

test('a licence refusal keeps its own sentence, not a connection message', () => {
  assert.match(actionReason('licenseReadOnly', true).text, /ترخيص|يُفعّل/);
  assert.equal(actionReason('licenseReadOnly', true).retry, false);
});

test('the console submit carries the reason instead of one vague line', () => {
  const ops = read('../app/operations.tsx');
  assert.doesNotMatch(ops, /تعذر تنفيذ العملية\. راجع بيانات الاشتراك والاتصال/, 'a cancelled confirmation is not an operation failure');
  assert.doesNotMatch(ops, /تعذر تنفيذ العملية\. راجع الاتصال والحقول/, 'the catch no longer collapses every code into one line');
  assert.match(ops, /setNotice\(actionReason\(e,ar\)\.text\)/, 'the thrown code decides the sentence');
});

test('a download start waits out the club-being-written window, bounded', () => {
  const client = read('../app/lib/backup-client.ts');
  assert.match(client, /const RETRY_GAP_MS=2500,RETRY_ATTEMPTS=3/, 'three attempts, 2.5s apart');
  assert.match(client, /retryOnBusy&&\(code==='conflict'\|\|code==='clubChanged'\)&&attempt<RETRY_ATTEMPTS/, 'only those two codes, only while attempts remain');
  assert.match(client, /request\(owner,\{action:'downloadStart',recovery\},true\)/, 'the text download start retries');
  assert.match(client, /request\(owner,\{action:'downloadStart',format:3,recovery\},true\)/, 'the v3 download start retries');
  assert.match(client, /request\(owner,\{action:'uploadCommit',id:m\.id,revision,confirm:'RESTORE'\}\)/, 'nothing that writes is retried');
});

test('a pulse announcement is only remembered once the write landed', () => {
  const ws = read('../app/workspace.tsx');
  assert.match(ws, /if\(ok\)\{try\{localStorage\.setItem\(storeKey/, 'the announced list is written after a successful pulse.evaluate');
  assert.match(ws, /else autoPulseKey\.current=''/, 'a refused write can be tried again');
});
test('the members console answers a missing permission instead of going dead', () => {
  const cons = read('../app/member-console.tsx');
  assert.match(cons, /function refusalFor\(ar:boolean\)\{return actionReason\('forbidden',ar\)\.text;\}/, 'one sentence for a refused action');
  assert.match(cons, /disabled=\{p\.busy\|\|!code\} type="submit"/, 'check-in stays live: only an empty field or a write in flight stops it');
  assert.match(cons, /if\(!permission\(p,'visit\.scan'\)\)\{setNoticeOk\(false\);setNotice\(refusalFor\(ar\)\);return;\}/, 'and says why when the role cannot check in');
  assert.match(cons, /disabled=\{p\.busy\} onClick=\{\(\)=>\{if\(!permission\(p,'member\.register'\)\)/, 'add-member is live too, and answers on click');
});

