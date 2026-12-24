// The provider id wppconnect sends is not unique per message: on 2026-12-24 three different
// messages in one chat all carried `false_24547034`, and two more shared `false_19756458`.
// A dedupe keyed on it alone would treat a new message as a redelivery and drop it, so the key
// has to name the message - and every path that still drops one has to leave a row behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composeProviderMessageId } from '../app/lib/wpp-provider-key.ts';

const raw = 'false_24547034';
const chat = '201097905455@c.us';

test('three messages that shared one provider id get three different keys', () => {
  const keys = [1766554740, 1766554801, 1766554984].map((timestamp) =>
    composeProviderMessageId({chatId: chat, timestamp}, raw)
  );
  assert.equal(new Set(keys).size, 3, `keys collided: ${JSON.stringify(keys)}`);
});

test('a true redelivery still gets the same key, so dedupe keeps working', () => {
  const payload = {chatId: chat, timestamp: 1766554740};
  assert.equal(composeProviderMessageId(payload, raw), composeProviderMessageId({...payload}, raw));
});

test('the same id and timestamp in two chats are two different messages', () => {
  const a = composeProviderMessageId({chatId: '111@c.us', timestamp: 1}, raw);
  const b = composeProviderMessageId({chatId: '222@c.us', timestamp: 1}, raw);
  assert.notEqual(a, b);
});

test('a payload with no id has no key, and the key never exceeds the column width', () => {
  assert.equal(composeProviderMessageId({chatId: chat, timestamp: 1}, null), null);
  const long = composeProviderMessageId({chatId: 'x'.repeat(400), timestamp: 1}, 'y'.repeat(400));
  assert.equal(long.length, 200);
});

test('no path drops a message without writing an audit row', () => {
  const source = readFileSync(new URL('../app/api/whatsapp/wpp-webhook/route.ts', import.meta.url), 'utf8');
  const lines = source.split('\n');
  const drops = lines
    .map((line, index) => ({line: line.trim(), index}))
    .filter(({line}) => /return reply\(\{ ok: true, (ignored: true|duplicate: true) \}\)/.test(line));
  // Two drops happen before a connection exists (no session, unknown session). They have no
  // owner to write a row for, so they are excluded by name rather than silently allowed - and
  // the count is asserted, so a third such path cannot appear unnoticed.
  const preConnection = ({line, index}) =>
    /if \(!sessionId\)|if \(!conn\)/.test(line) ||
    /if \(!sessionId\)|if \(!conn\)/.test(lines.slice(Math.max(0, index - 14), index).join('\n'));
  // 24 December 2026: a plain "auditDrop within four lines" window is not enough. A drop added just
  // after an audited block picks up that block's auditDrop call and passes, which is exactly the hole
  // this guard exists to close. The call has to sit in the same block as the return: nothing that
  // closes a block or opens another branch may come between them.
  const boundary = /^\s*(\}|(if|else|for|while|switch)\b)/;
  const unaudited = drops.filter((drop) => {
    const window = lines.slice(Math.max(0, drop.index - 6), drop.index);
    let at = -1;
    for (let i = window.length - 1; i >= 0; i -= 1) if (/auditDrop\(/.test(window[i])) { at = i; break; }
    if (at === -1) return !preConnection(drop);
    const between = window.slice(at + 1);
    // Only the commit and comments may sit between the audit row and the drop it explains: anything
    // else is a different branch reusing a neighbour's auditDrop, which is the hole this closes.
    const allowed = /^\s*$|^\s*\/\/|^\s*await client\.query\('COMMIT'\);\s*$/;
    if (between.some((line) => !allowed.test(line) || boundary.test(line))) return !preConnection(drop);
    return false;
  });
  assert.equal(drops.filter(preConnection).length, 2, 'exactly the two pre-connection drops may skip the row');
  assert.deepEqual(unaudited.map(({line, index}) => `${index + 1}: ${line}`), [],
    'every drop after the connection exists must write a gymos.whatsapp_audit_logs row');
  assert.ok(drops.length >= 3, `expected at least 3 drop paths, found ${drops.length}`);
});
