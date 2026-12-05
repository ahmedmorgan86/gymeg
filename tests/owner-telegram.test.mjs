import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../app/lib/owner-telegram.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, createRequire(import.meta.url));
const { notifyOwnerTelegram, ownerAlertText } = mod.exports;

test('does nothing without secrets', async () => {
  let called = false;
  assert.equal(await notifyOwnerTelegram('x', {}, async () => { called = true; return new Response('{}'); }, {}), false);
  assert.equal(called, false);
});

test('sends to the owner chat only, with clean text', async () => {
  let url = '', body;
  const ok = await notifyOwnerTelegram('new support request', { title: 'Hello\nworld', empty: '' }, async (u, init) => { url = u; body = JSON.parse(init.body); return new Response('{}', { status: 200 }); }, { TELEGRAM_BOT_TOKEN: 'T', TELEGRAM_CHAT_ID: '42' });
  assert.equal(ok, true);
  assert.equal(url, 'https://api.telegram.org/botT/sendMessage');
  assert.equal(body.chat_id, '42');
  assert.equal(body.text, 'GymEG: new support request\ntitle: Hello world');
});

test('never throws', async () => {
  assert.equal(await notifyOwnerTelegram('x', {}, async () => { throw new Error('down'); }, { TELEGRAM_BOT_TOKEN: 'T', TELEGRAM_CHAT_ID: '1' }), false);
  assert.equal(ownerAlertText('a', { k: 'v'.repeat(500) }).length < 120, true);
});
