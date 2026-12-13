# One biometric gate for the three apps (2026-12-13)

## The crash

Members 1.1.27 on Android 16 (API 36), a Samsung SM-S908E, crashed the moment the fingerprint
button was pressed:

```
FATAL EXCEPTION: main
java.lang.IllegalArgumentException: Only Strong biometrics supported with crypto
 at android.hardware.biometrics.BiometricPrompt.authenticate(BiometricPrompt.java:1644)
 at com.pushtorq.members.BiometricGate.prompt(BiometricGate.java:136)
 at com.pushtorq.members.MainActivity$10.onClick(MainActivity.java:146)
```

The gate asked for `BIOMETRIC_WEAK` while handing `BiometricPrompt` a `CryptoObject`. The
framework refuses that pair, and the exception was never caught, so it reached the main thread and
took the app down.

## What changed

`mobile-android/shared/src/com/pushtorq/shared/BiometricGate.java` is now the only copy of the
rules. Each app keeps a small file of the same name in its own package that forwards to it, so the
call sites in `MainActivity` did not change:

- `mobile-android/members` (`com.pushtorq.members`)
- `mobile-android/management` (`com.pushtorq.management`)
- `android-support` (`com.gymos.support`)

Each build compiles the shared source directory: `java.srcDirs = ['src', '../shared/src']` in the
two app modules and `['src', '../mobile-android/shared/src']` in the support module.

The shared gate now:

1. Sets `BIOMETRIC_STRONG` as the only allowed authenticator from API 30, which is the only class
   that can unlock a cipher-backed key. Weak is never offered with a `CryptoObject`.
2. Asks `BiometricManager.canAuthenticate(BIOMETRIC_STRONG)` before building the prompt, and takes
   the password path when the answer is not success.
3. Wraps `authenticate()` in `try/catch` for `IllegalArgumentException`, `IllegalStateException`
   and any other runtime refusal, and reports a failed prompt instead of throwing.
4. Never throws out of `prompt`: every path ends in `onSuccess`, or `onFailure(true)` for a
   cancellation, or `onFailure(false)` for anything else, which is what sends the caller to the
   phone-and-PIN button.

## The three builds

| App | Version | Version code | Bytes | SHA-256 (first 16) |
| --- | --- | --- | --- | --- |
| Members | 1.1.28 | 35 | 3,211,188 | fe1df2d35ca7b6ce |
| Management | 1.1.26 | 31 | 3,213,040 | 1b798711422f1a47 |
| Support | 1.0.26 | 30 | 3,206,612 | 1b7602a42fe6f326 |

All three are signed with the release certificate `0607ea6a68dd049a7bec2be5c95fcf8da09169d6b3e36679a40e5e5c48dcb9a`,
keep `minSdk 26` and `targetSdk 36`, and are published as separate files in `public/downloads`
without touching the official release records.

The version numbers were raised locally in each `defaultConfig` to build these APKs and put back
afterwards, so the published official downloads stay on their recorded versions. That is the same
route the earlier extra builds took.

## What is proven and what is not

- Proven: each APK's manifest reports the version above (`aapt2 dump badging`), each is signed with
  the release certificate, and the three compile against the one shared gate.
- Not proven here: a live prompt on an API 36 device. There is no emulator or phone attached to this
  environment. The crash path itself is closed by construction (strong only, capability checked
  first, every framework refusal caught), but the confirmation has to come from Ahmed pressing the
  fingerprint button on the 1.1.28 build.
