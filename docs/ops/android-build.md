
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
