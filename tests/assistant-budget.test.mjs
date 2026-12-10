/**
 * The assistant must answer inside the function ceiling: attempts share one
 * deadline, and a spent budget comes back as a soft failure, not a hang.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { askAssistant } from '../app/lib/assistant.ts';

const slow = (ms) => async (_url, init) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(new Response('{"candidates":[{"content":{"parts":[{"text":"late"}]}}]}', { status: 200 })), ms);
    init.signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });

test('a spent whole-call budget returns a soft failure instead of running on', async () => {
  const started = Date.now();
  const result = await askAssistant({
    message: 'ازاي اضيف عضو',
    lang: 'ar',
    apiKey: 'x',
    model: 'gemini-3.1-flash-lite',
    transport: slow(5000),
    totalBudgetMs: 1200,
    perAttemptMs: 700,
  });
  const ran = Date.now() - started;
  assert.equal(result.ok, false);
  assert.ok(ran < 2500, `took ${ran}ms, outside the 1200ms budget`);
});

test('an answer that arrives inside the budget is returned normally', async () => {
  const result = await askAssistant({
    message: 'ازاي اضيف عضو',
    lang: 'ar',
    apiKey: 'x',
    model: 'gemini-3.1-flash-lite',
    transport: slow(50),
    totalBudgetMs: 3000,
    perAttemptMs: 1000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.reply, 'late');
});
