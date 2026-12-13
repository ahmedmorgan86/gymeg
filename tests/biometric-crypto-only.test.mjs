import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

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
    assert.doesNotMatch(gate, /prompt\(final Activity a,final String title/, 'the cipher-less overload is gone');
    assert.doesNotMatch(gate, /authenticate\(new CancellationSignal\(\),executor/, 'a prompt never starts without a CryptoObject');
    assert.match(gate, /prompt\.authenticate\(crypto,new CancellationSignal\(\),executor/, 'the only prompt carries the crypto object');
    assert.equal((gate.match(/authenticate\(/g) ?? []).length, 1, 'exactly one authenticate call');
  });

  test(`${name}: the deprecated fingerprint API is gone`, () => {
    assert.doesNotMatch(gate, /import android\.hardware\.fingerprint/, 'no import');
    assert.doesNotMatch(gate, /FingerprintManager\./, 'no call into it');
  });

  test(`${name}: the authorised cipher comes back from the prompt result`, () => {
    assert.match(gate, /result\.getCryptoObject\(\)/, 'reads the crypto object off the result');
    assert.match(gate, /void onSuccess\(javax\.crypto\.Cipher authenticated\)/, 'the callback hands the cipher on');
    assert.match(gate, /if\(authorised==null\)\{callback\.onFailure\(false\);return;\}/, 'a missing cipher is a failure, never a success');
  });

  test(`${name}: below API 28 the app sends the person to phone and PIN`, () => {
    assert.match(gate, /if\(Build\.VERSION\.SDK_INT<28\)\{callback\.onFailure\(false\);return;\}/, 'no prompt, no fake success');
    assert.match(gate, /if\(a==null\|\|Build\.VERSION\.SDK_INT<28\)return false;/, 'readiness says no on 24-27');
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
