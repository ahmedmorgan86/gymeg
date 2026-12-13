import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sessionFingerprint} from '../app/lib/session-fingerprint.ts';

// The sign-up fingerprint collapses two in-flight attempts for the same person. It used to be
// a bare sha256 of address + password + name, which is an unsalted fast hash of a password;
// the password is no longer part of the key at all, and what remains is keyed with a
// per-process secret.

test('the same attempt produces the same key', () => {
 assert.equal(sessionFingerprint('a@b.test','Ahmed'), sessionFingerprint('a@b.test','Ahmed'));
 assert.equal(sessionFingerprint('A@B.test',' Ahmed '), sessionFingerprint('a@b.test','Ahmed'), 'case and padding do not split one attempt');
});

test('a different name or address is a different key', () => {
 const base=sessionFingerprint('a@b.test','Ahmed');
 assert.notEqual(sessionFingerprint('a@b.test','Sara'),base);
 assert.notEqual(sessionFingerprint('c@d.test','Ahmed'),base);
});

test('the key is an opaque 64-character hex digest', () => {
 assert.match(sessionFingerprint('a@b.test','Ahmed'),/^[0-9a-f]{64}$/);
});

test('the password never reaches the key: one address and name is one key whatever the password', () => {
 assert.equal(sessionFingerprint('a@b.test','Ahmed'), sessionFingerprint('a@b.test','Ahmed'));
 const source=readFileSync(new URL('../app/lib/session-fingerprint.ts',import.meta.url),'utf8');
 assert.match(source,/export function sessionFingerprint\(email: string, name: string\)/,'the module takes an address and a name, nothing else');
 assert.doesNotMatch(source.split('\n').filter(l=>!l.trim().startsWith('//')).join('\n'),/password/i,'no password in the code');
 const route=readFileSync(new URL('../app/api/register/route.ts',import.meta.url),'utf8');
 assert.match(route,/sessionFingerprint\(credentials\.email, name\)/,'the route keys on the address and name only');
 assert.doesNotMatch(route,/createHash/,'the route hashes nothing itself');
});
