// The phone door tells the truth about whether a code can be sent.
//
// Why this file exists: the owner's number got no code and no reason. The send
// route answered the same {ok:true} for a number with no club account, a club
// with no WhatsApp or SMS line, a failing provider and a delivered code, and the
// screen then promised "a code arrives within a minute". A club with no channel
// is a fact about the club, not about the person asking, so it can be said out
// loud without turning the form into a way to ask who is registered. Everything
// that is per-number stays hidden. Written 2026-12-16.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';

const {channelBlocked, recordChannelOutcome, resetChannelState, publicSendResponse, SEND_REPLY_TOTAL_MS} = await import('../app/lib/otp-delivery-log.ts');

beforeEach(() => resetChannelState());

test('a club with no channel is remembered, so the next person is told before being promised anything', () => {
  const now = 1_000_000;
  assert.equal(channelBlocked(now), false);
  recordChannelOutcome('noChannel', now);
  assert.equal(channelBlocked(now + 1000), true);
  assert.equal(channelBlocked(now + 4 * 60 * 1000), true, 'still inside the window');
  assert.equal(channelBlocked(now + 6 * 60 * 1000), false, 'forgotten once the window passes');
});

test('a delivery clears the block, and a per-number failure never sets it', () => {
  const now = 2_000_000;
  recordChannelOutcome('noChannel', now);
  recordChannelOutcome('delivered', now + 1000);
  assert.equal(channelBlocked(now + 2000), false);

  resetChannelState();
  recordChannelOutcome('unknownAccount', now);
  assert.equal(channelBlocked(now + 1), false, 'whether a number is registered is never said out loud');
  recordChannelOutcome('failed', now);
  assert.equal(channelBlocked(now + 1), false);
});

test('the public answer stays identical for every per-number outcome', () => {
  assert.deepEqual(publicSendResponse(null), {ok: true});
  assert.deepEqual(publicSendResponse('unknownAccount'), {ok: true});
  assert.deepEqual(publicSendResponse('failed'), {ok: true});
  assert.deepEqual(publicSendResponse('delivered'), {ok: true});
  assert.ok(SEND_REPLY_TOTAL_MS > 0, 'the reply is still padded to one total');
});

test('the screen asks before it promises, and says plainly when it cannot send', async () => {
  const {readFile} = await import('node:fs/promises');
  const client = await readFile(new URL('../app/sign-in/phone-login.tsx', import.meta.url), 'utf8');
  const messages = await readFile(new URL('../app/lib/otp-messages.ts', import.meta.url), 'utf8');
  // The words the screen shows, wherever they are written: the notice moved into the message
  // module on 2026-12-21, so the guard reads both files instead of only the component.
  const shown = client + '\n' + messages;
  const route = await readFile(new URL('../app/api/session/otp/route.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(client, /كود من 6 أرقام بيوصلك/, 'the old promise is gone');
  assert.match(shown, /طلبنا كود للرقم ده/, 'the screen says a code was requested, not that it arrived');
  // Added 2026-12-21, from the review: the notice named WhatsApp even for a club whose only
  // channel is SMS, and promised a delivery time the outbox-and-worker path cannot keep.
  assert.match(messages, /واتساب النادي/, 'the notice names the club WhatsApp');
  assert.match(messages, /SMS النادي/, 'and the SMS line, for a club without WhatsApp');
  assert.doesNotMatch(messages, /بيوصلك|arrives on WhatsApp|reaches you/, 'it does not promise delivery');
  assert.match(client, /مش قادرين نبعت كود دلوقتي/, 'a club with no line says so');
  // Superseded 2026-12-16: the screen used to say the code reaches "registered member numbers".
  // That was backwards. deliverOtp resolves the club from the requesting user's tenant
  // memberships, so only a number on an existing sign-in account (owner or staff) can ever
  // get a code; a member record alone never queues anything. Proven live: a member number
  // produced no outbox row while a direct club-line send to the same number arrived.
  assert.match(client, /ليها حساب دخول في النظام/, 'the screen names who can get a code: numbers on a sign-in account');
  assert.match(client, /رقم عضو النادي لوحده مش كفاية/, 'and says a member record alone is not enough');
  assert.doesNotMatch(client, /مش مسجل كعضو/, 'the old member-number promise is gone');
  assert.match(route, /channel: 'none'/, 'the route can say a club has no channel');
  assert.match(route, /recordChannelOutcome\(outcome\)/, 'the outcome is what teaches it');
});
