import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wahaToWppInbound} from '../app/lib/waha-inbound.ts';

// WAHA's inbound event, translated into the one shape the app's WhatsApp intake already reads.
// The intake is shared with the wppconnect worker, so what matters here is that nothing else
// slips through as a message: an ack, a session change, or the club's own outgoing message must
// all come back as null, or the club answers itself and every send counts twice.

const message = (over = {}) => ({
  event: 'message',
  session: 'default',
  payload: {id: 'wamid-1', from: '201097905455@c.us', body: 'أهلاً', fromMe: false, ...over},
});

test('an inbound WAHA message becomes the onmessage shape the intake reads', () => {
  const inbound = wahaToWppInbound(message());
  assert.deepEqual(inbound, {
    event: 'onmessage',
    session: 'default',
    id: 'wamid-1',
    from: '201097905455@c.us',
    fromMe: false,
    body: 'أهلاً',
    sender: {pushname: ''},
  });
});

test('a message the club itself sent is never treated as inbound', () => {
  assert.equal(wahaToWppInbound(message({fromMe: true})), null);
});

test('an ack is not a message', () => {
  assert.equal(
    wahaToWppInbound({event: 'message.ack', session: 'default', payload: {id: 'wamid-1', ackName: 'READ'}}),
    null,
  );
});

test('a session event is not a message', () => {
  assert.equal(wahaToWppInbound({event: 'session.status', session: 'default', payload: {status: 'WORKING'}}), null);
});

test('an event with no session or no sender is dropped instead of stored against nobody', () => {
  assert.equal(wahaToWppInbound({event: 'message', payload: {id: 'x', from: '2010@c.us', body: 'hi'}}), null);
  assert.equal(wahaToWppInbound({event: 'message', session: 'default', payload: {id: 'x', body: 'hi'}}), null);
});

test('an empty body still arrives as a message, so the intake records it and logs the source', () => {
  const inbound = wahaToWppInbound(message({body: ''}));
  assert.ok(inbound);
  assert.equal(inbound.body, '');
  assert.equal(inbound.from, '201097905455@c.us');
});

test('message.any is a message too: WAHA sends it for the same chat', () => {
  const inbound = wahaToWppInbound({event: 'message.any', session: 'default', payload: {id: 'wamid-2', from: '2010@c.us', body: 'hi'}});
  assert.ok(inbound);
  assert.equal(inbound.id, 'wamid-2');
});

test('anything that is not a WAHA event returns null instead of throwing', () => {
  assert.equal(wahaToWppInbound(null), null);
  assert.equal(wahaToWppInbound('not json'), null);
  assert.equal(wahaToWppInbound({}), null);
});
