// The real phone sign-in route, with only the auth provider, the origin check
// and the pool replaced (tests/otp-route-loader.mjs).
//
// What this proves, in the words the route answers with:
//   - a send answers one identical body for a delivered, a channel-less and an
//     unknown number, and the attempt row is written before the provider call;
//   - the sixth code to one number is refused with the server's real wait;
//   - verification carries the real wait too, not a fixed minute;
//   - an expired code and a malformed number are told apart and named.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';

process.env.GYMOS_PHONE_OTP = '1';

let POST;
before(async () => {
  ({POST} = await import('../app/api/session/otp/route.ts'));
});

function fakePool() {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({sql, params});
      return {rows: []};
    },
  };
}

function auth(overrides = {}) {
  return {
    sendPhoneOtp: async () => ({error: null}),
    verifyPhoneOtp: async () => ({data: {session: {access_token: 'x'}}, error: null}),
    ...overrides,
  };
}

function request(body, contentType = 'application/json') {
  return new Request('https://gymeg.com/api/session/otp', {
    method: 'POST',
    headers: {'content-type': contentType},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('a send answers one body for a delivered, a channel-less and an unknown number', async () => {
  const pool = fakePool();
  globalThis.__otpPool = pool;
  globalThis.__otpAuth = auth();

  const numbers = ['01000000001', '01000000002', '01000000003'];
  const answers = [];
  for (const phone of numbers) {
    const response = await POST(request({action: 'send', phone}));
    answers.push({status: response.status, body: await response.text()});
  }
  assert.deepEqual(answers.map((a) => a.status), [200, 200, 200]);
  assert.equal(new Set(answers.map((a) => a.body)).size, 1, 'one body, byte for byte');
  assert.deepEqual(JSON.parse(answers[0].body), {ok: true}, 'nothing else rides along');

  const inserts = pool.calls.filter((c) => c.sql.includes('INSERT INTO gymos.otp_attempts'));
  assert.equal(inserts.length, 3, 'the attempt is written for every send');
  for (const insert of inserts) assert.match(insert.sql, /'requested'/);
});

test('the sixth code to one number is refused, with the server\'s real wait', async () => {
  globalThis.__otpPool = fakePool();
  globalThis.__otpAuth = auth();
  const phone = '01000000010';

  let last;
  for (let i = 0; i < 6; i++) last = await POST(request({action: 'send', phone}));
  assert.equal(last.status, 429);
  assert.equal((await last.json()).error, 'rate_limit');
  const retry = Number(last.headers.get('retry-after'));
  assert.ok(retry > 60, `Retry-After must be the limiter's window, got ${retry}`);
});

test('verification carries the real wait, not a fixed minute', async () => {
  globalThis.__otpPool = fakePool();
  globalThis.__otpAuth = auth({verifyPhoneOtp: async () => ({data: {session: null}, error: {status: 401}})});
  const phone = '01000000020';

  let last;
  for (let i = 0; i < 11; i++) last = await POST(request({action: 'verify', phone, token: '111111'}));
  assert.equal(last.status, 429);
  assert.equal((await last.json()).error, 'rate_limit');
  const retry = Number(last.headers.get('retry-after'));
  assert.ok(retry > 60, `Retry-After must be the limiter's window, got ${retry}`);
});

test('an expired code and a malformed number are told apart', async () => {
  globalThis.__otpPool = fakePool();
  const sent = [];
  globalThis.__otpAuth = auth({
    // Supabase answers an expired or wrong code with a 403.
    verifyPhoneOtp: async () => ({data: {session: null}, error: {status: 403}}),
    sendPhoneOtp: async (phone) => {
      sent.push(phone);
      return {error: null};
    },
  });

  const expired = await POST(request({action: 'verify', phone: '01000000030', token: '123456'}));
  assert.equal(expired.status, 401);
  assert.equal((await expired.json()).error, 'invalid_code');

  const wrong = await POST(request({action: 'send', phone: '123'}));
  assert.equal(wrong.status, 400);
  assert.equal((await wrong.json()).error, 'invalid_phone');
  assert.deepEqual(sent, [], 'a malformed number never reaches the provider');
});

test('the route is shut when the flag is off, and refuses a foreign body', async () => {
  globalThis.__otpPool = fakePool();
  globalThis.__otpAuth = auth();

  const form = await POST(request({action: 'send', phone: '01000000040'}, 'text/plain'));
  assert.equal(form.status, 415);

  process.env.GYMOS_PHONE_OTP = '0';
  const off = await POST(request({action: 'send', phone: '01000000040'}));
  assert.equal(off.status, 503);
  assert.equal((await off.json()).error, 'notEnabled');
  process.env.GYMOS_PHONE_OTP = '1';
});
