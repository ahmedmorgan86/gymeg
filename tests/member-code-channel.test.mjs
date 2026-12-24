// Which channel a member's login code travels on, and what a club with nothing
// connected is told. Written 2026-12-17.
//
// Why this file exists: Morgan Club has a connected WhatsApp line, so the
// "no line at all" branch would never show itself in a manual check on the only
// production club. It is the branch that decides between an honest message and a
// dead button, so it is tested here instead of hoped for.
import {test} from 'node:test';
import assert from 'node:assert/strict';

const {memberCodeDeliveryAnswer, NO_CHANNEL_MESSAGE} = await import('../app/lib/member-code-channel.ts');

test('a connected line carries the code, and names the branch and session it used', () => {
  assert.deepEqual(
    memberCodeDeliveryAnswer({ line: { branch: 'main', session_id: 'sess-1' }, smsAvailable: false }),
    { channel: 'whatsapp', branch: 'main', session: 'sess-1' }
  );
});

test('a connection row missing its branch or session is not a line', () => {
  assert.deepEqual(memberCodeDeliveryAnswer({ line: { session_id: 'sess-1' }, smsAvailable: false }), { channel: 'none' });
  assert.deepEqual(memberCodeDeliveryAnswer({ line: { branch: 'main' }, smsAvailable: false }), { channel: 'none' });
  assert.deepEqual(memberCodeDeliveryAnswer({ line: { branch: '', session_id: 'sess-1' }, smsAvailable: false }), { channel: 'none' });
});

test('no line but a working SMS gateway is a real channel', () => {
  assert.deepEqual(memberCodeDeliveryAnswer({ line: null, smsAvailable: true }), { channel: 'sms' });
  assert.deepEqual(memberCodeDeliveryAnswer({ line: undefined, smsAvailable: true }), { channel: 'sms' });
});

test('a club with neither says so, and the words it says are the plain ones', () => {
  assert.deepEqual(memberCodeDeliveryAnswer({ line: null, smsAvailable: false }), { channel: 'none' });
  assert.match(NO_CHANNEL_MESSAGE.ar, /فلا توجد طريقة لإرسال رمز إليك/);
  assert.match(NO_CHANNEL_MESSAGE.ar, /الرقم السري/);
  assert.match(NO_CHANNEL_MESSAGE.en, /no WhatsApp or SMS line/);
  assert.match(NO_CHANNEL_MESSAGE.en, /membership number and PIN/);
});

test('the route refuses before it writes a code when there is no channel', async () => {
  const {readFile} = await import('node:fs/promises');
  const route = await readFile(new URL('../app/api/member-session/code/route.ts', import.meta.url), 'utf8');
  const answerAt = route.indexOf('memberCodeDeliveryAnswer(');
  const issueAt = route.indexOf('member_login_code_issue');
  assert.ok(answerAt > 0 && issueAt > answerAt, 'the channel is decided before a code is issued');
  assert.match(route, /plan\.channel === 'none'\) return reply\(\{ error: 'noChannel' \}, 503\)/, 'no channel is answered plainly, never as a queued code');
});
