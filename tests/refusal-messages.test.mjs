import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { licenceStateOf, refusalCode, refusalText, refusalFrom } from '../app/lib/refusal.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const en = (_ar, english) => english;
const ar = (arabic) => arabic;

test('only a licence or support refusal is a refusal', () => {
  assert.equal(refusalCode('licenseReadOnly'), 'licenseReadOnly');
  assert.equal(refusalCode('supportReadOnly'), 'supportReadOnly');
  for (const other of ['conflict', 'unavailable', 'auth', '', null, undefined, 403]) {
    assert.equal(refusalCode(other), null);
  }
});

test('the message names the licence state it was given', () => {
  assert.match(refusalText('licenseReadOnly', false, 'pending'), /not active yet.*Clubs & licenses.*free trial/);
  assert.match(refusalText('licenseReadOnly', false, 'suspended'), /not active yet/);
  assert.match(refusalText('licenseReadOnly', false, 'expired'), /licence has ended or is suspended.*renew/);
  assert.match(refusalText('licenseReadOnly', true, 'pending'), /لم يُفعّل بعد/);
  assert.match(refusalText('supportReadOnly', false), /Read-only support session/);
  // No state at hand: both possibilities, and never the word connection.
  for (const text of [refusalText('licenseReadOnly', false), refusalText('licenseReadOnly', true)]) {
    assert.doesNotMatch(text, /connection|الاتصال|internet|الإنترنت/);
  }
  assert.match(refusalText('licenseReadOnly', false), /not active yet or its licence has ended/);
});

test('the licence state is read from the licence the screen already holds', () => {
  const now = Date.now();
  const base = {status: 'active', mode: 'monthly', starts_at: new Date(now - 86400000).toISOString(), ends_at: new Date(now + 86400000).toISOString(), maintenance_until: null};
  assert.equal(licenceStateOf(base), 'active');
  // Three grace days follow the term end before the licence reads expired.
  assert.equal(licenceStateOf({...base, ends_at: new Date(now - 1000).toISOString()}), 'grace');
  assert.equal(licenceStateOf({...base, ends_at: new Date(now - 4 * 86400000).toISOString()}), 'expired');
  // A cancelled licence gets no grace: it reads expired the moment the term ends.
  assert.equal(licenceStateOf({...base, ends_at: new Date(now - 1000).toISOString(), cancelled_at: new Date(now - 86400000).toISOString()}), 'expired');
  assert.equal(licenceStateOf({...base, status: 'pending'}), 'pending');
  assert.equal(licenceStateOf(null), undefined);
  assert.equal(licenceStateOf('nonsense'), undefined);
});

test('a refusal is read from the response body and a broken body is not one', async () => {
  assert.equal(await refusalFrom(Response.json({error: 'licenseReadOnly'}, {status: 403})), 'licenseReadOnly');
  assert.equal(await refusalFrom(Response.json({error: 'conflict'}, {status: 409})), null);
  assert.equal(await refusalFrom(new Response('not json', {status: 502})), null);
});

// Every screen that used to report a licence refusal as a network problem now reads the refusal.
test('the handlers that lied about the network read the refusal first', () => {
  const handlers = {
    'app/club-settings.tsx': /refusalFrom\(response\)/,
    'app/team-page.tsx': /refusalFrom\(r\)/,
    // operations.tsx asks action-reasons for the sentence, which reads the licence refusal from this helper
    // first; the import lives there now, so the screen still names a refusal instead of a connection.
    'app/operations.tsx': /setNotice\(actionReason\(e,ar\)\.text\)/,
    'app/face-attendance.tsx': /refusalCode\(e instanceof Error\?e\.message:''\)/,
    'app/member/member-pin-form.tsx': /refusalFrom\(r\)/,
  };
  for (const [path, pattern] of Object.entries(handlers)) {
    const source = read('../' + path);
    const importsRefusal = /from '\.\.?\/(lib\/)?refusal'|from '\.\.\/lib\/refusal'|from '\.\/lib\/refusal'/.test(source);
    const importsReasons = /from '\.\.?\/(lib\/)?action-reasons'/.test(source);
    assert.ok(importsRefusal || importsReasons, `${path} reads the refusal, directly or through action-reasons`);
    assert.match(source, pattern, `${path} checks the refusal`);
  }
  // The two screens that map error codes keep the licence among them, with the way forward.
  assert.match(read('../app/sms-settings-card.tsx'), /licenseReadOnly:\[[^\]]*Clubs & licenses/);
  assert.match(read('../app/invoice-send.tsx'), /license:\[[^\]]*Clubs & licenses/);
  assert.match(read('../app/segments-panel.tsx'), /case 'license':return t\([^)]*Clubs & licenses/);
});
