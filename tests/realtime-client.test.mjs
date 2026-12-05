import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  createRealtimeClient,
  heartbeatFrame,
  joinFrame,
  parseRealtimeFrame,
  realtimeWebSocketUrl,
  reconnectDelay,
} from '../app/lib/realtime-client.ts';

test('Realtime websocket URL keeps the project host and carries apikey and protocol version', () => {
  const url = new URL(realtimeWebSocketUrl('https://abcd1234.supabase.co', 'pk_test_key'));
  assert.equal(url.protocol, 'wss:');
  assert.equal(url.host, 'abcd1234.supabase.co');
  assert.equal(url.pathname, '/realtime/v1/websocket');
  assert.equal(url.searchParams.get('apikey'), 'pk_test_key');
  assert.equal(url.searchParams.get('vsn'), '1.0.0');
  assert.equal(new URL(realtimeWebSocketUrl('http://localhost:54321', 'k')).protocol, 'ws:');
  assert.equal(new URL(realtimeWebSocketUrl('https://x.supabase.co/', 'k')).pathname, '/realtime/v1/websocket');
});

test('Join frame subscribes to broadcast only: no presence, no postgres changes, no self echo', () => {
  const frame = JSON.parse(joinFrame('club:tenant-1:workspace', '7'));
  assert.equal(frame.topic, 'realtime:club:tenant-1:workspace');
  assert.equal(frame.event, 'phx_join');
  assert.equal(frame.ref, '7');
  assert.deepEqual(frame.payload.config.broadcast, {ack: false, self: false});
  assert.deepEqual(frame.payload.config.postgres_changes, []);
  assert.deepEqual(frame.payload.config.presence, {enabled: false});
  assert.equal(JSON.parse(heartbeatFrame('9')).topic, 'phoenix');
});

test('Incoming frames are classified without throwing on garbage', () => {
  assert.deepEqual(parseRealtimeFrame('not json'), {kind: 'other'});
  assert.deepEqual(parseRealtimeFrame('null'), {kind: 'other'});
  assert.deepEqual(
    parseRealtimeFrame(JSON.stringify({topic: 'realtime:club:t:workspace', event: 'phx_reply', ref: '2', payload: {status: 'ok'}})),
    {kind: 'reply', ref: '2', status: 'ok', topic: 'realtime:club:t:workspace'},
  );
  assert.deepEqual(
    parseRealtimeFrame(JSON.stringify({topic: 'realtime:club:t:workspace', event: 'broadcast', payload: {type: 'broadcast', event: 'workspace.updated', payload: {revision: 42}}})),
    {kind: 'broadcast', topic: 'realtime:club:t:workspace', event: 'workspace.updated', payload: {revision: 42}},
  );
  assert.deepEqual(parseRealtimeFrame(JSON.stringify({event: 'presence_state', payload: {}})), {kind: 'other'});
});

test('Reconnect backoff grows, stays bounded and never collapses to zero', () => {
  assert.equal(reconnectDelay(0, () => 0), 500);
  assert.equal(reconnectDelay(1, () => 0), 1000);
  assert.equal(reconnectDelay(2, () => 0), 2000);
  assert.equal(reconnectDelay(20, () => 0), 30000);
  assert.equal(reconnectDelay(0, () => 0.999), 999);
  assert.ok(reconnectDelay(-3, () => 0) >= 500);
});

class FakeSocket {
  static instances = [];
  static OPEN = 1;
  readyState = 0;
  sent = [];
  closed = false;
  onopen = null;
  onmessage = null;
  onclose = null;
  onerror = null;
  constructor(url) {
    this.url = url;
    FakeSocket.instances.push(this);
  }
  send(frame) {
    this.sent.push(frame);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  // test helpers
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  deliver(frame) {
    this.onmessage?.({data: JSON.stringify(frame)});
  }
}

test('Channel joins on open, reports SUBSCRIBED, and forwards the workspace broadcast', () => {
  const original = globalThis.WebSocket;
  globalThis.WebSocket = FakeSocket;
  try {
    const client = createRealtimeClient({url: 'https://ref.supabase.co', key: 'pk'});
    const seen = [];
    const statuses = [];
    const channel = client.channel('club:tenant-9:workspace');
    channel.on('broadcast', {event: 'workspace.updated'}, payload => seen.push(payload));
    channel.subscribe(status => statuses.push(status));

    const socket = FakeSocket.instances.at(-1);
    assert.equal(socket.url, 'wss://ref.supabase.co/realtime/v1/websocket?apikey=pk&vsn=1.0.0');
    socket.open();
    const join = JSON.parse(socket.sent[0]);
    assert.equal(join.topic, 'realtime:club:tenant-9:workspace');
    assert.equal(join.event, 'phx_join');

    socket.deliver({topic: 'realtime:club:tenant-9:workspace', event: 'phx_reply', ref: join.ref, payload: {status: 'ok'}});
    assert.deepEqual(statuses, ['SUBSCRIBED']);

    socket.deliver({topic: 'realtime:club:tenant-9:workspace', event: 'broadcast', payload: {type: 'broadcast', event: 'workspace.updated', payload: {revision: 7}}});
    socket.deliver({topic: 'realtime:club:tenant-9:workspace', event: 'broadcast', payload: {type: 'broadcast', event: 'other.event', payload: {revision: 8}}});
    assert.deepEqual(seen, [{type: 'broadcast', event: 'workspace.updated', payload: {revision: 7}}]);

    channel.unsubscribe();
    assert.equal(socket.sent.some(frame => JSON.parse(frame).event === 'phx_leave'), true);
    assert.equal(socket.closed, true);
  } finally {
    globalThis.WebSocket = original;
  }
});

test('A closed socket reports CLOSED and replays the join after reconnecting', async () => {
  const original = globalThis.WebSocket;
  const originalRandom = Math.random;
  globalThis.WebSocket = FakeSocket;
  Math.random = () => 0;
  const client = createRealtimeClient({url: 'https://ref.supabase.co', key: 'pk'});
  const statuses = [];
  const channel = client.channel('club:tenant-1:workspace');
  try {
    channel.on('broadcast', {event: 'workspace.updated'}, () => {});
    channel.subscribe(status => statuses.push(status));

    const first = FakeSocket.instances.at(-1);
    first.open();
    first.readyState = 3;
    first.onclose?.();
    assert.deepEqual(statuses, ['CLOSED']);

    await new Promise(resolve => setTimeout(resolve, 650));
    const second = FakeSocket.instances.at(-1);
    assert.notEqual(second, first);
    second.open();
    const join = JSON.parse(second.sent[0]);
    assert.equal(join.topic, 'realtime:club:tenant-1:workspace');
    second.deliver({topic: 'realtime:club:tenant-1:workspace', event: 'phx_reply', ref: join.ref, payload: {status: 'ok'}});
    assert.deepEqual(statuses, ['CLOSED', 'SUBSCRIBED']);
  } finally {
    channel.unsubscribe();
    globalThis.WebSocket = original;
    Math.random = originalRandom;
  }
});

test('A rejected join reports CHANNEL_ERROR instead of pretending to be subscribed', () => {
  const original = globalThis.WebSocket;
  globalThis.WebSocket = FakeSocket;
  try {
    const client = createRealtimeClient({url: 'https://ref.supabase.co', key: 'pk'});
    const statuses = [];
    const channel = client.channel('club:tenant-2:workspace');
    channel.subscribe(status => statuses.push(status));
    const socket = FakeSocket.instances.at(-1);
    socket.open();
    const join = JSON.parse(socket.sent[0]);
    socket.deliver({topic: 'realtime:club:tenant-2:workspace', event: 'phx_reply', ref: join.ref, payload: {status: 'error', response: {reason: 'unauthorized'}}});
    assert.deepEqual(statuses, ['CHANNEL_ERROR']);
    channel.unsubscribe();
  } finally {
    globalThis.WebSocket = original;
  }
});
