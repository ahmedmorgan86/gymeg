import {test} from 'node:test';
import assert from 'node:assert/strict';

// GYMOS_DATA_BACKEND has no default. Both backends work, so a host that loses the variable would
// keep serving while writing club data to the wrong place, and nothing would look broken until
// someone went looking for a member. These tests hold the selector to that: only the two named
// values are accepted, and anything else stops the process with the variable named.
const {isFirestorePersistence} = await import('../app/lib/firestore-db.ts');

function withBackend(value, run) {
  const before = process.env.GYMOS_DATA_BACKEND;
  if (value === undefined) delete process.env.GYMOS_DATA_BACKEND;
  else process.env.GYMOS_DATA_BACKEND = value;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env.GYMOS_DATA_BACKEND;
    else process.env.GYMOS_DATA_BACKEND = before;
  }
}

test('postgres selects the Postgres backend', () => {
  assert.equal(withBackend('postgres', isFirestorePersistence), false);
});

test('firestore selects the Firestore backend', () => {
  assert.equal(withBackend('firestore', isFirestorePersistence), true);
});

test('an unset variable refuses to start and names the variable', () => {
  assert.throws(() => withBackend(undefined, isFirestorePersistence), (error) => {
    assert.match(error.message, /GYMOS_DATA_BACKEND/);
    assert.match(error.message, /unset/);
    return true;
  });
});

test('an empty variable refuses to start instead of falling back', () => {
  assert.throws(() => withBackend('', isFirestorePersistence), /GYMOS_DATA_BACKEND/);
});

test('an unknown value refuses to start and quotes what it was given', () => {
  assert.throws(() => withBackend('mysql', isFirestorePersistence), (error) => {
    assert.match(error.message, /GYMOS_DATA_BACKEND/);
    assert.match(error.message, /"mysql"/);
    return true;
  });
});
