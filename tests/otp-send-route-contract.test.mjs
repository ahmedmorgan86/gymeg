import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// The defect this guards is the one that started the whole harness: a login route that
// answered "sent" without sending anything. Two things came out of it and both are pinned
// here. The send route must write the attempt row before it answers, so a send that was
// committed is never lost and an answer is never a claim the database has not accepted
// (#391). And the answer must not vary with whether the number has an account, because
// anything that varies turns the sign-in form into a way to ask that question one number at
// a time (the same rule publicSendResponse documents).
const stubUrl = new URL('./stubs/otp-send-route-deps.mjs', import.meta.url).href;
const doubled = new Set([
  '../../../lib/auth',
  '../../../lib/server-workspace',
  '../../../lib/auth-rate-limit',
  '../../../lib/otp-attempts',
  '../../../lib/otp-delivery-log',
]);

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('/app/api/session/otp/route.ts') && doubled.has(specifier)) return next(stubUrl, context);
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

process.env.GYMOS_PHONE_OTP = '1';

const deps = await import('./stubs/otp-send-route-deps.mjs');
const {POST} = await import('../app/api/session/otp/route.ts');

const send = (phone) =>
  new Request('https://gymeg.com/api/session/otp', {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({action: 'send', phone}),
  });

test('the route answers only after the attempt row is written', async () => {
  deps.reset();
  let release;
  deps.control.attemptGate = () => new Promise((resolve) => (release = resolve));
  const pending = POST(send('01012345678'));
  let answered = false;
  pending.then(() => (answered = true));
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(answered, false, 'the route answered before the write it depends on finished');
  release();
  const response = await pending;
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {ok: true});
  assert.deepEqual(deps.control.attemptCalls, ['+201012345678'], 'the attempt is written for the normalised number');
});

test('a write that fails is never reported as a code that was sent', async () => {
  deps.reset();
  deps.control.attemptFails = true;
  let response = null;
  try {
    response = await POST(send('01012345678'));
  } catch {
    // A throw is the other acceptable answer: anything but "sent".
    response = null;
  }
  assert.ok(response === null || response.status >= 400, `the route answered ${response?.status} for a write that failed`);
});

test('a registered and an unregistered number get the same answer', async () => {
  deps.reset();
  deps.control.sendAnswer = async (phone) => (phone === '+201012345678' ? {error: {status: 422}} : {error: null});
  const registered = await POST(send('01012345678'));
  const registeredBody = await registered.text();
  const unknown = await POST(send('01099999999'));
  const unknownBody = await unknown.text();
  assert.equal(registered.status, unknown.status, 'the status tells the two numbers apart');
  assert.equal(registeredBody, unknownBody, 'the body tells the two numbers apart');
  assert.equal(registeredBody, JSON.stringify({ok: true}));
});

test('a rate-limited send writes no attempt row and says so', async () => {
  deps.reset();
  deps.control.rate = {allowed: false, outage: false, retryAfter: 45};
  const response = await POST(send('01012345678'));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '45');
  assert.deepEqual(deps.control.attemptCalls, [], 'a send that will not happen still wrote an attempt row');
});

test('with phone sign-in switched off the route refuses instead of pretending', async () => {
  deps.reset();
  const previous = process.env.GYMOS_PHONE_OTP;
  process.env.GYMOS_PHONE_OTP = '0';
  try {
    const response = await POST(send('01012345678'));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {error: 'notEnabled'});
    assert.deepEqual(deps.control.attemptCalls, []);
  } finally {
    process.env.GYMOS_PHONE_OTP = previous;
  }
});
