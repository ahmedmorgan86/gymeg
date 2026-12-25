import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeBridge, workerBridge, sendPaused, whatsappWorkerClaimable} from '../app/lib/whatsapp-bridge.ts';
import {wahaSendText, wahaSendTextWithRetry, parseWahaEvent, wahaChatId} from '../app/lib/waha-client.ts';

// One bridge sends at a time. WhatsApp allows several linked devices, so pairing the club number
// on WAHA does not kill the wppconnect session, and two live senders would double every message
// and every inbound. These tests pin the rule from both sides.

test('the active bridge defaults to wppconnect and only an explicit waha changes it', () => {
  assert.equal(activeBridge(undefined), 'wppconnect');
  assert.equal(activeBridge(''), 'wppconnect');
  assert.equal(activeBridge('wppconnect'), 'wppconnect');
  assert.equal(activeBridge('waha'), 'waha');
  assert.equal(activeBridge('WAHA'), 'wppconnect', 'an unrecognised value falls back, never guesses');
});

test('a worker that names its bridge is believed, one that names nothing is the wppconnect worker', () => {
  assert.equal(workerBridge('waha'), 'waha');
  assert.equal(workerBridge('wppconnect'), 'wppconnect');
  // The only worker that calls without naming itself is the wppconnect one. Answering "the active
  // bridge" here is what would make it claim WAHA rows the day a club moves: it would take them,
  // fail every send, and the app would see them leave the queue.
  assert.equal(workerBridge(null), 'wppconnect');
  assert.equal(workerBridge(undefined), 'wppconnect');
  assert.equal(workerBridge('nonsense'), 'wppconnect');
});

test('a job is claimable only by the bridge that owns it, in both directions', () => {
  assert.equal(whatsappWorkerClaimable('waha', 'waha'), true);
  assert.equal(whatsappWorkerClaimable('wppconnect', 'wppconnect'), true);
  assert.equal(whatsappWorkerClaimable('wppconnect', 'waha'), false);
  assert.equal(whatsappWorkerClaimable('waha', 'wppconnect'), false);
  assert.equal(whatsappWorkerClaimable('meta', 'waha'), false, 'the cloud API rows belong to neither bridge');
  assert.equal(whatsappWorkerClaimable(null, 'wppconnect'), false);
});

test('rows for the bridge that is not running stay queued and drain when it returns', () => {
  const queue = [
    {id: 'a', provider: 'wppconnect'},
    {id: 'b', provider: 'waha'},
    {id: 'c', provider: 'wppconnect'},
  ];
  const claim = (bridge) => queue.filter((row) => whatsappWorkerClaimable(row.provider, bridge)).map((row) => row.id);
  assert.deepEqual(claim('waha'), ['b'], 'a waha worker takes only its own row');
  assert.deepEqual(claim('wppconnect'), ['a', 'c'], 'a wppconnect worker never touches the waha row');
  assert.equal(queue.length, 3, 'nothing is removed by a claim');
  assert.deepEqual(claim('waha'), ['b'], 'and the waha row is still there when waha comes back');
});

test('sending can be paused without stopping the bridge', () => {
  assert.equal(sendPaused(undefined), false);
  assert.equal(sendPaused('0'), false);
  assert.equal(sendPaused('1'), true);
  assert.equal(sendPaused('true'), true);
});

test('a chat id is built from the digits and a bare number is refused', () => {
  assert.equal(wahaChatId('201097905455'), '201097905455@c.us');
  assert.equal(wahaChatId('+20 109 790 5455'), '201097905455@c.us');
  assert.equal(wahaChatId(''), '');
});

function stub(response, calls = []) {
  return async (url, init) => {
    calls.push({url, body: JSON.parse(init.body), headers: init.headers});
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: async () => response.body ?? {},
    };
  };
}

const config = {baseUrl: 'http://127.0.0.1:3001', session: 'club', apiKey: 'k'};

test('a send goes to WAHA with the session, the chat id and the text', async () => {
  const calls = [];
  const result = await wahaSendText(config, '201000000000', 'مرحبا', stub({status: 201, body: {id: 'msg-1'}}, calls));
  assert.equal(result.ok, true);
  assert.equal(result.id, 'msg-1');
  assert.equal(calls[0].url, 'http://127.0.0.1:3001/api/sendText');
  assert.deepEqual(calls[0].body, {session: 'club', chatId: '201000000000@c.us', text: 'مرحبا'});
  assert.equal(calls[0].headers['X-Api-Key'], 'k');
});

test('a server error is retryable and a rejected request is not', async () => {
  const server = await wahaSendText(config, '201000000000', 'x', stub({status: 503, body: {message: 'down'}}));
  assert.equal(server.ok, false);
  assert.equal(server.retryable, true);
  const rejected = await wahaSendText(config, '201000000000', 'x', stub({status: 400, body: {message: 'bad chat'}}));
  assert.equal(rejected.ok, false);
  assert.equal(rejected.retryable, false, 'a 400 means the request is wrong; repeating it repeats the mistake');
  const offline = await wahaSendText(config, '201000000000', 'x', async () => {
    throw Object.assign(new Error('timeout'), {name: 'TimeoutError'});
  });
  assert.equal(offline.retryable, true);
});

test('the retry runs once on a retryable failure and not at all on a rejected one', async () => {
  let attempts = 0;
  const flaky = async () => {
    attempts += 1;
    if (attempts === 1) return {ok: false, status: 502, json: async () => ({message: 'bad gateway'})};
    return {ok: true, status: 200, json: async () => ({id: 'msg-2'})};
  };
  const recovered = await wahaSendTextWithRetry(config, '201000000000', 'x', {attempts: 2, waitMs: 0, fetchImpl: flaky});
  assert.equal(recovered.ok, true);
  assert.equal(attempts, 2);

  let rejectedCalls = 0;
  const rejected = async () => {
    rejectedCalls += 1;
    return {ok: false, status: 400, json: async () => ({message: 'bad chat'})};
  };
  const failed = await wahaSendTextWithRetry(config, '201000000000', 'x', {attempts: 3, waitMs: 0, fetchImpl: rejected});
  assert.equal(failed.ok, false);
  assert.equal(rejectedCalls, 1);
});

test('an inbound WAHA event is read as a message, an ack, or something else', () => {
  const message = parseWahaEvent({event: 'message', session: 'club', payload: {id: 'm1', from: '201000000000@c.us', body: 'تمام', fromMe: false}});
  assert.deepEqual(message, {kind: 'message', id: 'm1', from: '201000000000@c.us', text: 'تمام', fromMe: false, session: 'club'});
  const ack = parseWahaEvent({event: 'message.ack', session: 'club', payload: {id: 'm1', ackName: 'READ'}});
  assert.deepEqual(ack, {kind: 'ack', id: 'm1', status: 'READ', session: 'club'});
  const other = parseWahaEvent({event: 'session.status', payload: {}});
  assert.deepEqual(other, {kind: 'other', event: 'session.status'});
});
