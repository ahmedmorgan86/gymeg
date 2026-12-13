
## The API-level guard

`node scripts/android-api-guard.mjs` fails when an app names a type newer than its `minSdk` in a
method signature, a field or a static initialiser. Those are resolved when the class is verified,
which happens before any `try/catch` can run, so one of them takes the whole app down at launch.
That is how members 1.1.23 stopped opening: a biometric helper had an API 28 class in a method
signature with `minSdk 26`.

The rule for this repository: a newer API may only be used inside `if (Build.VERSION.SDK_INT >= N)`
in a method body. Anonymous `@Override` callbacks are exempt because the inner class is only
instantiated from that guarded branch. The deprecated `FingerprintManager` is banned outright; use
`BiometricPrompt` with a `CryptoObject`.

`tests/android-api-guard.test.mjs` runs the guard in the test suite, so the check cannot be skipped
by not running it. It currently covers the member app; Support and Manager are added once their own
pull request replaces the deprecated fingerprint path and rebuilds their APKs.

Android Lint's `NewApi` check covers the same ground with full type resolution when a lint binary is
available (`sdkmanager "cmdline-tools;latest"` then `lint --check NewApi --fatal NewApi`); it is not
wired into CI here because the release build runs on a machine without the lint distribution.

## Support matrix

All three apps build with `compileSdk 36` and `targetSdk 36`, so they run under the current
Android behaviour rules, and they open on the oldest device the libraries allow.

`minSdk` is **24 (Android 7.0 Nougat)**. That floor is set by the libraries, not by choice:
`com.google.firebase:firebase-messaging:26.0.1` (Firebase BoM 35.1.0) declares `minSdkVersion 24`
in its own manifest, and the manifest merger refuses a lower value with
`uses-sdk:minSdkVersion 23 cannot be smaller than version 24 declared in library`. Dropping the
floor further would mean replacing Firebase messaging, which the push notifications depend on.

Every version-dependent feature has a rung below it, and no rung can stop the app opening:

| Feature | API 24-25 | API 26-27 | API 28-29 | API 30+ | If the device cannot do it |
| --- | --- | --- | --- | --- | --- |
| Fingerprint unlock | not offered | not offered (no prompt API) | Class 3 biometric through a Keystore CryptoObject | Class 3 through CryptoObject, else any biometric as a presence check | Phone and PIN; the gate never blocks the app |
| Notifications | legacy Notification.Builder | channel + builder | channel + builder | channel + builder | POST_NOTIFICATIONS is requested on 33+; a refusal only means no notifications |
| Edge to edge | system bars as the framework draws them | same | same | setDecorFitsSystemWindows(false) + insets | Older versions simply keep the system bars |
| Back gesture | onBackPressed | same | same | same, plus OnBackInvokedDispatcher on 33+ | Nothing to fall back to; both paths are wired |
| Crash report screen | available | available | available | available | If the trace file cannot be written, the logcat tail still shows |

The biometric rung order lives in `mobile-android/members/src/com/pushtorq/members/BiometricGate.java`:
a Class 3 key first, then a presence-only prompt, then phone and PIN. A failure writes the exact
error code to `biometric-last-failure.txt` in the app's files directory and shows one line of it on
the failure screen.
