import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';

// Route the module's lazy database.ts import to the PGlite-backed stub so the
// real SQL runs against a real table, not a copy of it.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './database.ts' && context.parentURL?.endsWith('app/lib/otp-attempts.ts')) {
      return next(new URL('./stubs/database-pglite.mjs', import.meta.url).href, context);
    }
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});

const MINUTE = 60 * 1000;

async function withDb(run) {
  const db = await bootstrapDb({through: '20261210150000_otp_attempts.sql'});
  const stub = await import('./stubs/database-pglite.mjs');
  stub.__setDb(db);
  try { await run(); } finally { await db.close(); }
}

test('a pending send is replayable only inside the code lifetime window', async () => {
  await withDb(async () => {
    const { recordAttempt, staleAttempts, REPLAY_WINDOW_MS } = await import('../app/lib/otp-attempts.ts');
    // The window is the project's code expiry: ten minutes (docs/phone-otp.md).
    assert.equal(REPLAY_WINDOW_MS, 10 * MINUTE);

    const now = Date.UTC(2026, 11, 10, 20, 0, 0);
    await recordAttempt('+201000000001', now - 2 * MINUTE); // just fired, provider call lost
    await recordAttempt('+201000000002', now - 9 * MINUTE); // still inside the window
    await recordAttempt('+201000000003', now - 11 * MINUTE); // past it: the code is dead
    await recordAttempt('+201000000004', now - 6 * 60 * MINUTE); // hours old: never replayed

    const phones = (await staleAttempts(now)).map(row => row.phone).sort();
    assert.deepEqual(phones, ['+201000000001', '+201000000002']);
  });
});

test('a re-fire never reaches a request older than the window, and a fresh one still does', async () => {
  await withDb(async () => {
    const { recordAttempt, refireStaleAttempts } = await import('../app/lib/otp-attempts.ts');
    // refireStaleAttempts reads the real clock, so these rows are placed against it; a fixed
    // date here made the test pass only while wall-clock time was close to that date.
    const now = Date.now();
    await recordAttempt('+201000000011', now - 1 * MINUTE);
    await recordAttempt('+201000000012', now - 30 * MINUTE);

    const sent = [];
    const count = await refireStaleAttempts(async phone => { sent.push(phone); return { error: null }; });
    assert.deepEqual(sent, ['+201000000011']);
    assert.equal(count, 1);
  });
});

test('a delivered or failed attempt is never replayed, whatever its age', async () => {
  await withDb(async () => {
    const { recordAttempt, markAttempt, staleAttempts } = await import('../app/lib/otp-attempts.ts');
    const now = Date.UTC(2026, 11, 10, 20, 0, 0);
    await recordAttempt('+201000000021', now - 1 * MINUTE);
    await markAttempt('+201000000021', 'delivered', now - 1 * MINUTE);
    await recordAttempt('+201000000022', now - 2 * MINUTE);
    await markAttempt('+201000000022', 'failed', now - 2 * MINUTE);
    assert.deepEqual(await staleAttempts(now), []);
  });
});
