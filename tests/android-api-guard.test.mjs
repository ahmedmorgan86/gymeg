import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

// A type newer than minSdk in a method signature, a field or a static initialiser is resolved when
// the class is verified, before any try/catch can run, and it takes the whole app down at launch.
// That is how members 1.1.23 stopped opening, so the guard runs in the test suite too.

test('no Android app names an API-above-minSdk type outside a guarded body', () => {
 const output = execFileSync(process.execPath, ['scripts/android-api-guard.mjs'], {encoding: 'utf8'});
 assert.match(output, /Android API guard: clean/);
});

test('the guard itself would catch the shape that broke 1.1.23', () => {
 const source = readFileSync(new URL('../scripts/android-api-guard.mjs', import.meta.url), 'utf8');
 assert.match(source, /BiometricPrompt: 28/, 'the API 28 class is on the list');
 assert.match(source, /method signature/, 'it names signatures as the hazard');
 assert.match(source, /FingerprintManager: 'use BiometricPrompt with a CryptoObject'/, 'the deprecated API is banned outright');
});
