import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {
  normalizeOtpPhone,
  maskPhone,
  verifyHookSignature,
  hookHeaders,
  parseOtpHookPayload,
  otpMessage,
} from '../app/lib/phone-otp.ts';

test('Egyptian numbers in every shape people type them normalise to one E.164 form', () => {
  for (const input of ['01012345678', '0101 234 5678', '+201012345678', '00201012345678', '201012345678', '1012345678']) {
    assert.equal(normalizeOtpPhone(input), '+201012345678', input);
  }
  assert.equal(normalizeOtpPhone('+447911123456'), '+447911123456', 'other countries pass through');
});

test('junk is refused instead of guessed', () => {
  for (const input of ['', '   ', 'abc', '123', '0101234567890123456', '+0', null, undefined, 42]) {
    assert.equal(normalizeOtpPhone(input), null, String(input));
  }
});

test('masking keeps a hint and hides the rest', () => {
  assert.equal(maskPhone('+201012345678'), '+201•••678');
  assert.ok(!maskPhone('+201012345678').includes('2345'));
  assert.equal(maskPhone('+2012'), '•••');
});

function signed(raw, secretBase64, id = 'msg_1', stamp = String(Math.floor(Date.now() / 1000))) {
  const key = Buffer.from(secretBase64, 'base64');
  const signature = createHmac('sha256', key).update(`${id}.${stamp}.${raw}`).digest('base64');
  return new Headers({'webhook-id': id, 'webhook-timestamp': stamp, 'webhook-signature': `v1,${signature}`});
}

test('a correct hook signature verifies and a tampered body does not', () => {
  const secret = Buffer.from('super-secret-key-material').toString('base64');
  const raw = JSON.stringify({user: {id: 'u1', phone: '+201012345678'}, sms: {otp: '123456'}});
  const headers = signed(raw, secret);
  assert.equal(verifyHookSignature(raw, hookHeaders(headers), `v1,whsec_${secret}`), true);
  assert.equal(verifyHookSignature(raw + ' ', hookHeaders(headers), `v1,whsec_${secret}`), false, 'body changed');
  assert.equal(verifyHookSignature(raw, hookHeaders(headers), undefined), false, 'no secret configured');
  assert.equal(verifyHookSignature(raw, hookHeaders(headers), `v1,whsec_${Buffer.from('other').toString('base64')}`), false, 'wrong secret');
});

test('a stale timestamp is rejected, and several signatures are accepted when one matches', () => {
  const secret = Buffer.from('k'.repeat(24)).toString('base64');
  const raw = '{"a":1}';
  const old = String(Math.floor(Date.now() / 1000) - 3600);
  assert.equal(verifyHookSignature(raw, hookHeaders(signed(raw, secret, 'id', old)), `v1,whsec_${secret}`), false);
  const good = signed(raw, secret);
  const signature = good.get('webhook-signature');
  const mixed = new Headers({
    'webhook-id': good.get('webhook-id'),
    'webhook-timestamp': good.get('webhook-timestamp'),
    'webhook-signature': `v1,${Buffer.from('nope').toString('base64')} ${signature}`,
  });
  assert.equal(verifyHookSignature(raw, hookHeaders(mixed), `v1,whsec_${secret}`), true);
});

test('the payload reader takes the id, the normalised phone and the code', () => {
  assert.deepEqual(
    parseOtpHookPayload({user: {id: 'u1', phone: '01012345678'}, sms: {otp: '123456'}}),
    {userId: 'u1', phone: '+201012345678', code: '123456'}
  );
  assert.equal(parseOtpHookPayload({user: {id: 'u1'}, sms: {otp: '123456'}}), null, 'no phone');
  assert.equal(parseOtpHookPayload({user: {id: 'u1', phone: '+201012345678'}, sms: {}}), null, 'no code');
  assert.equal(parseOtpHookPayload({user: {phone: '+201012345678'}, sms: {otp: '123456'}}), null, 'no user id');
});

test('the message carries the code, the ten minutes, and no link', () => {
  for (const lang of ['ar', 'en']) {
    const text = otpMessage('654321', lang);
    assert.ok(text.includes('654321'));
    assert.ok(/10/.test(text));
    assert.doesNotMatch(text, /https?:\/\//);
    assert.ok(text.length < 480, 'fits one message');
  }
});

test('the public send answer is identical for every delivery outcome', async () => {
  const {publicSendResponse, outcomeForCode} = await import('../app/lib/otp-delivery-log.ts');
  const bodies = [null, 'delivered', 'unknownAccount', 'noChannel', 'failed'].map((outcome) =>
    JSON.stringify(publicSendResponse(outcome))
  );
  assert.equal(new Set(bodies).size, 1, `every outcome must answer the same body, got ${bodies.join(' | ')}`);
  assert.deepEqual(publicSendResponse('unknownAccount'), {ok: true}, 'no account must not be distinguishable');
  assert.deepEqual(Object.keys(publicSendResponse(null)), ['ok'], 'the body carries nothing else');
  for (const outcome of ['delivered', 'unknownAccount', 'noChannel', 'failed']) {
    assert.equal(outcomeForCode({delivered: 0, unknownAccount: 1, noChannel: 2, failed: 3}[outcome]), outcome);
  }
  assert.equal(outcomeForCode(9), null, 'an unknown code is not guessed');
});
