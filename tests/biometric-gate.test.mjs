import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const shared = read('../mobile-android/shared/src/com/pushtorq/shared/BiometricGate.java');

test('the shared gate only ever allows a strong biometric with the cipher', () => {
  assert.match(shared, /setAllowedAuthenticators\(BiometricManager\.Authenticators\.BIOMETRIC_STRONG\)/, 'the prompt asks for STRONG');
  assert.doesNotMatch(shared, /setAllowedAuthenticators\(BiometricManager\.Authenticators\.BIOMETRIC_WEAK\)/, 'weak is never paired with a CryptoObject');
  assert.match(shared, /canAuthenticate\(BiometricManager\.Authenticators\.BIOMETRIC_STRONG\)/, 'the capability is checked');
  assert.match(shared, /!strongReady\(a\)\)\{callback\.onFailure\(false\);return;\}/, 'a device without a strong biometric goes to the fallback before the prompt');
});

test('the shared gate never lets a framework refusal reach the caller', () => {
  const prompt = shared.slice(shared.indexOf('public static void prompt(final Activity a,final javax.crypto.Cipher cipher'));
  assert.match(prompt, /try\{\s*prompt\.authenticate\(/, 'authenticate is inside a try');
  assert.match(prompt, /catch\(IllegalArgumentException/, 'the strong-with-crypto refusal is caught');
  assert.match(prompt, /catch\(IllegalStateException/, 'a busy prompt is caught');
  assert.match(prompt, /catch\(RuntimeException/, 'anything else the framework throws is caught');
  // Every catch reports a failure instead of rethrowing.
  assert.doesNotMatch(prompt, /catch\([^)]*\)\{[^}]*throw /, 'no catch rethrows');
});

const apps = [
  ['members', '../mobile-android/members/src/com/pushtorq/members/BiometricGate.java'],
  ['management', '../mobile-android/management/src/com/pushtorq/management/BiometricGate.java'],
  ['support', '../android-support/src/com/gymos/support/BiometricGate.java'],
];

for (const [name, path] of apps) {
  test(`${name} uses the one shared gate instead of its own copy`, () => {
    const source = read(path);
    assert.match(source, /com\.pushtorq\.shared\.BiometricGate\./, 'it forwards to the shared class');
    assert.doesNotMatch(source, /BiometricPrompt|setAllowedAuthenticators/, 'it carries no prompt logic of its own');
  });
}

test('all three builds compile the shared source directory', () => {
  for (const [path, dir] of [
    ['../mobile-android/members/build.gradle', '../shared/src'],
    ['../mobile-android/management/build.gradle', '../shared/src'],
    ['../android-support/build.gradle', '../mobile-android/shared/src'],
  ]) {
    assert.ok(read(path).includes(dir), `${path} includes ${dir}`);
  }
});
