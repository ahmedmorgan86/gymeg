import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The apps hand a Keystore cipher to the biometric prompt and then use it to seal or open the
// device secret. A success callback that fired without the framework proving that same cipher was
// unlocked would let the code below run on an authentication that never touched the key, so every
// cipher prompt now checks the CryptoObject that comes back before it reports success.

const apps=[
 ['staff','android-support/src/com/gymos/support/'],
 ['management','mobile-android/management/src/com/pushtorq/management/'],
 ['members','mobile-android/members/src/com/pushtorq/members/'],
];

const cipherCheck=/onAuthenticationSucceeded\([A-Za-z.]*AuthenticationResult result\)\{\s*if\(!unlocked\(result\.getCryptoObject\(\),cipher\)\)\{callback\.onFailure\(false\);return;\}\s*callback\.onSuccess\(\);/g;

for(const [name,dir] of apps){
 test(`${name}: both cipher prompts prove the cipher came back before success`,()=>{
  const gate=readFileSync(`${dir}BiometricGate.java`,'utf8');
  assert.equal((gate.match(cipherCheck)||[]).length,2,'BiometricPrompt and the API 26-27 FingerprintManager path both check');
  // No success handler may report without the check: the presence-only prompt now runs around
  // a gate cipher too, so every path has a CryptoObject to prove.
  assert.equal((gate.match(/onAuthenticationSucceeded\([A-Za-z.]*AuthenticationResult result\)\{callback\.onSuccess\(\);\}/g)||[]).length,0,'no success handler reports without the check');
  assert.match(gate,/private static boolean unlocked\(BiometricPrompt\.CryptoObject object,Cipher expected\)\{[\s\S]{0,120}object\.getCipher\(\)==expected;/);
  assert.match(gate,/private static boolean unlocked\(FingerprintManager\.CryptoObject object,Cipher expected\)\{[\s\S]{0,120}object\.getCipher\(\)==expected;/);
 });

 test(`${name}: the prompt is given the cipher as its CryptoObject, and the key needs a biometric per use`,()=>{
  const gate=readFileSync(`${dir}BiometricGate.java`,'utf8');
  const credential=readFileSync(`${dir}BiometricCredential.java`,'utf8');
  assert.match(gate,/prompt\.authenticate\(new BiometricPrompt\.CryptoObject\(cipher\)/,'the API 28+ prompt binds the cipher');
  assert.match(gate,/manager\.authenticate\(new FingerprintManager\.CryptoObject\(cipher\)/,'the fallback binds the cipher');
  assert.match(credential,/setUserAuthenticationRequired\(true\)/,'the Keystore key cannot be used without an authentication');
  assert.match(credential,/setInvalidatedByBiometricEnrollment\(true\)/,'a new fingerprint invalidates the key');
 });
}

test('a failure inside the cipher prompt never reports success',()=>{
 for(const [name,dir] of apps){
  const gate=readFileSync(`${dir}BiometricGate.java`,'utf8');
  const successIndex=gate.indexOf('if(!unlocked(result.getCryptoObject(),cipher)){callback.onFailure(false);return;}');
  assert.ok(successIndex>0,`${name}: the check is present`);
 }
});

test('the presence-only prompt runs around a gate cipher instead of no cipher at all',()=>{
 for(const [name,dir] of apps){
  const gate=readFileSync(`${dir}BiometricGate.java`,'utf8');
  assert.match(gate,/static void prompt\(final Activity a,final String title,final String negative,final Callback callback\)\{\s*if\(a==null\)\{callback\.onFailure\(true\);return;\} if\(!permitted\(a\)\)\{callback\.onFailure\(true\);return;\}\s*final Cipher cipher;\s*try\{cipher=gateCipher\(\);\}catch\(Throwable t\)\{callback\.onFailure\(false\);return;\}\s*prompt\(a,cipher,title,negative,callback\);/,
   `${name}: the shell gate delegates to the cipher prompt`);
  assert.doesNotMatch(gate,/manager\.authenticate\(null,/,'no prompt authenticates without a CryptoObject');
  assert.match(gate,/KeyGenParameterSpec\.Builder\(GATE_ALIAS,KeyProperties\.PURPOSE_ENCRYPT\)[\s\S]{0,400}setUserAuthenticationRequired\(true\)[\s\S]{0,200}setInvalidatedByBiometricEnrollment\(true\)/,
   `${name}: the gate key needs an authentication per use and dies with a new enrolment`);
 }
});
