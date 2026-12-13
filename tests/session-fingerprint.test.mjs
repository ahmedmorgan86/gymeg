import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sessionFingerprint} from '../app/lib/session-fingerprint.ts';

// The sign-up fingerprint is a singleFlight key that includes the password. It used to be
// a plain sha256, which is an unsalted fast hash of a password in memory; it is keyed with
// a per-process secret now. These tests pin the behaviour the route relies on and the
// property that made the alert worth fixing.

test('the same attempt produces the same key', () => {
 assert.equal(sessionFingerprint('a@b.test','correct horse battery','Ahmed'), sessionFingerprint('a@b.test','correct horse battery','Ahmed'));
 assert.equal(sessionFingerprint('A@B.test','correct horse battery',' Ahmed '), sessionFingerprint('a@b.test','correct horse battery','Ahmed'), 'case and padding do not split one attempt');
});

test('a different password, name or address is a different key', () => {
 const base=sessionFingerprint('a@b.test','one','Ahmed');
 assert.notEqual(sessionFingerprint('a@b.test','two','Ahmed'),base);
 assert.notEqual(sessionFingerprint('a@b.test','one','Sara'),base);
 assert.notEqual(sessionFingerprint('c@d.test','one','Ahmed'),base);
});

test('the key is an opaque 64-character hex digest that carries no part of the password', () => {
 const password='correct horse battery staple';
 const key=sessionFingerprint('a@b.test',password,'Ahmed');
 assert.match(key,/^[0-9a-f]{64}$/);
 assert.ok(!key.includes(password));
 assert.ok(!key.includes('correct'));
 assert.notEqual(key,createHash('sha256').update('a@b.test\u0000'+password+'\u0000Ahmed').digest('hex'),'keyed, so a bare sha256 of the same fields is not the answer');
});
