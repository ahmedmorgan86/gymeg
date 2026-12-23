import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wahaConfigFromEnv, sendWithWaha} from '../app/lib/waha-config.ts';

// WAHA's settings, and the rule that matters: a host told to use WAHA with no URL or no key must
// fail at the point of use. A bridge that silently sends nothing looks exactly like a quiet day,
// and nobody finds out until a member says they never got the message.

const good = {GYMEG_WAHA_URL: 'http://127.0.0.1:3001', GYMEG_WAHA_API_KEY: 'test-key'};

test('a complete environment becomes a config, with the session defaulted and the URL trimmed', () => {
  const result = wahaConfigFromEnv({...good, GYMEG_WAHA_URL: 'http://127.0.0.1:3001/'});
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.config.baseUrl, 'http://127.0.0.1:3001');
  assert.equal(result.config.session, 'default');
  assert.equal(result.config.apiKey, 'test-key');
});

test('a named session is used as given', () => {
  const result = wahaConfigFromEnv({...good, WAHA_SESSION: 'gymeg'});
  assert.equal(result.ok && result.config.session, 'gymeg');
});

test('a missing key is named, not guessed', () => {
  const result = wahaConfigFromEnv({GYMEG_WAHA_URL: 'http://127.0.0.1:3001'});
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.missing, ['GYMEG_WAHA_API_KEY']);
  assert.match(result.message, /GYMEG_WAHA_API_KEY/);
  assert.match(result.message, /WHATSAPP_BRIDGE/);
});

test('a missing URL is named too', () => {
  const result = wahaConfigFromEnv({GYMEG_WAHA_API_KEY: 'test-key'});
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.missing, ['GYMEG_WAHA_URL']);
});

test('both missing are both named', () => {
  const result = wahaConfigFromEnv({});
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.missing, ['GYMEG_WAHA_URL', 'GYMEG_WAHA_API_KEY']);
});

test('a URL without a scheme is refused rather than used', () => {
  const result = wahaConfigFromEnv({...good, GYMEG_WAHA_URL: '127.0.0.1:3001'});
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.missing, ['GYMEG_WAHA_URL']);
});

test('a misconfigured send fails with the reason instead of doing nothing', async () => {
  let called = false;
  const result = await sendWithWaha('201000000000', 'hello', {
    env: {},
    fetchImpl: async () => {
      called = true;
      return new Response('{}', {status: 200});
    },
  });
  assert.equal(called, false, 'no request is attempted without a configuration');
  assert.equal(result.ok, false);
  assert.equal(result.retryable, false, 'a missing setting is not worth retrying');
  assert.match(result.error ?? '', /waha_not_configured/);
});

test('a configured send posts the WAHA shape and reports success', async () => {
  const seen = {};
  const result = await sendWithWaha('01097905455', 'رسالة اختبار', {
    env: good,
    fetchImpl: async (url, init) => {
      seen.url = String(url);
      seen.body = String(init.body);
      seen.key = init.headers['X-Api-Key'];
      return new Response(JSON.stringify({id: 'true_201000000000@c.us_ABC'}), {status: 200, headers: {'Content-Type': 'application/json'}});
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'http://127.0.0.1:3001/api/sendText');
  assert.equal(seen.key, 'test-key');
  const body = JSON.parse(String(seen.body));
  assert.deepEqual(body, {session: 'default', chatId: '201097905455@c.us', text: 'رسالة اختبار'});
});

test('a rejected send comes back as a failure, not a success', async () => {
  const result = await sendWithWaha('01097905455', 'x', {
    env: good,
    fetchImpl: async () => new Response(JSON.stringify({message: 'session not working'}), {status: 422, headers: {'Content-Type': 'application/json'}}),
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 422);
  assert.equal(result.retryable, false, 'a 4xx is the request being wrong, not the server asking again');
});

test('a 503 is retryable and a 422 is not', async () => {
  const withStatus = (status) =>
    sendWithWaha('01097905455', 'x', {
      env: good,
      fetchImpl: async () => new Response('{}', {status, headers: {'Content-Type': 'application/json'}}),
    });
  assert.equal((await withStatus(503)).retryable, true);
  assert.equal((await withStatus(429)).retryable, true);
  assert.equal((await withStatus(400)).retryable, false);
});
