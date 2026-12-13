import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The rules live in one shared gate now; each app keeps a thin file that forwards to it.
const sharedGate = readFileSync(new URL('../mobile-android/shared/src/com/pushtorq/shared/BiometricGate.java', import.meta.url), 'utf8');
const gates = {
  'android-support': readFileSync(new URL('../android-support/src/com/gymos/support/BiometricGate.java', import.meta.url), 'utf8'),
  management: readFileSync(new URL('../mobile-android/management/src/com/pushtorq/management/BiometricGate.java', import.meta.url), 'utf8'),
};
const credentials = {
  'android-support': readFileSync(new URL('../android-support/src/com/gymos/support/BiometricCredential.java', import.meta.url), 'utf8'),
  management: readFileSync(new URL('../mobile-android/management/src/com/pushtorq/management/BiometricCredential.java', import.meta.url), 'utf8'),
  members: readFileSync(new URL('../mobile-android/members/src/com/pushtorq/members/BiometricCredential.java', import.meta.url), 'utf8'),
};

for (const [name, gate] of Object.entries(gates)) {
  test(`${name}: no prompt runs without a CryptoObject`, () => {
    assert.doesNotMatch(gate, /prompt\(final Activity a,final String title/, 'the app exposes no cipher-less overload');
    assert.match(gate, /com\.pushtorq\.shared\.BiometricGate\.prompt\(a,cipher,/, 'it forwards to the shared gate with its cipher');
    assert.doesNotMatch(sharedGate, /authenticate\(new CancellationSignal\(\),executor/, 'a prompt never starts without a CryptoObject');
    assert.match(sharedGate, /prompt\.authenticate\(new BiometricPrompt\.CryptoObject\(cipher\),new CancellationSignal\(\),executor/, 'the only prompt carries the crypto object');
    assert.equal((sharedGate.match(/authenticate\(/g) ?? []).length, 1, 'exactly one authenticate call');
  });

  test(`${name}: the deprecated fingerprint API is gone`, () => {
    for (const source of [gate, sharedGate]) {
      assert.doesNotMatch(source, /import android\.hardware\.fingerprint/, 'no import');
      assert.doesNotMatch(source, /FingerprintManager\./, 'no call into it');
    }
  });

  test(`${name}: the authorised cipher comes back from the prompt result`, () => {
    assert.match(sharedGate, /unlocked\(result\.getCryptoObject\(\),cipher\)/, 'reads the crypto object off the result and compares it to the cipher it was given');
    assert.match(gate, /void onSuccess\(Cipher authenticated\)/, 'the app callback hands the cipher on');
  });

  test(`${name}: below API 28 the app sends the person to phone and PIN`, () => {
    assert.match(sharedGate, /callback\.onFailure\(false\);return;\}/, 'a refused prompt reports a failure, never a success');
    assert.match(sharedGate, /if\(a==null\|\|Build\.VERSION\.SDK_INT<30\)return false;/, 'readiness says no without a strong biometric');
  });
}

for (const [name, credential] of Object.entries(credentials)) {
  test(`${name}: a dead key is dropped and rebuilt once`, () => {
    assert.match(credential, /catch\(Exception first\)\{if\(!deadKey\(first\)\)throw first;dropKey\(\);return \w+Once\(/, 'one retry after the key is dropped');
    assert.match(credential, /android\.security\.keystore\.KeyPermanentlyInvalidatedException/, 'the invalidated key is recognised');
    assert.match(credential, /private static void dropKey\(\)/, 'the dead key is deleted from the keystore');
  });

  test(`${name}: a key waiting for the prompt is not destroyed`, () => {
    assert.doesNotMatch(credential, /instanceof android\.security\.keystore\.UserNotAuthenticatedException\)return true/, 'waiting for authentication is not a dead key');
  });
}

test('the launch gate opens the sealed credential instead of trusting a bare success', () => {
  for (const path of ['../android-support/src/com/gymos/support/MainActivity.java', '../mobile-android/management/src/com/pushtorq/management/MainActivity.java']) {
    const main = readFileSync(new URL(path, import.meta.url), 'utf8');
    const gate = main.slice(main.indexOf('private void startGate()'), main.indexOf('private void showGateFallback()'));
    assert.match(gate, /BiometricCredential\.decryptCipher\(this\)/, 'the gate builds a key-bound cipher');
    assert.match(gate, /BiometricCredential\.open\(MainActivity\.this,authorised\)/, 'and uses the authorised cipher for the crypto work');
    assert.match(gate, /onSuccess\(javax\.crypto\.Cipher authorised\)/, 'the gate callback receives that cipher');
    assert.doesNotMatch(gate, /onSuccess\(\)/, 'no result-less callback');
  }
});
