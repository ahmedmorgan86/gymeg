# Building the three Android APKs

The published APKs are Gradle release builds with Firebase inside them. `mobile-android/build.py`
is the old custom compiler and must not be used for these: it has no Firebase SDK, so an APK built
that way loses push. `mobile-android/README.md` says the same thing.

## Toolchain

Needs JDK 17, Gradle 8.x, and Android SDK platform 36 with build-tools 36. On a fresh machine:

    curl -sSL -o /tmp/jdk17.tar.gz "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse"
    curl -sSL -o /tmp/cmdline-tools.zip "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
    tar xzf /tmp/jdk17.tar.gz -C /tmp && unzip -q /tmp/cmdline-tools.zip -d /tmp/sdk
    /tmp/sdk/cmdline-tools/bin/sdkmanager --sdk_root=/tmp/sdk --licenses
    /tmp/sdk/cmdline-tools/bin/sdkmanager --sdk_root=/tmp/sdk "platforms;android-36" "build-tools;36.0.0"

Gradle 8.13 unpacks to a directory and runs from there; no wrapper is checked in.

## Signing

The release key is the one whose certificate SHA-256 is
`0607ea6aa68dd049a7bec2be5c95fcf8da09169d6b3e36679a40e5e5c48dcb9a`, recorded in
`docs/identity/android-signing-certificates.json`. Keep the keystore outside the repository; the
password is in the vault as "GymEG Android release keystore password (new key 2026-11-30)".

An update only installs over the published APK when the certificate is the same, so check it before
building:

    apksigner verify --print-certs public/downloads/GymEG-Support-Android-<version>.apk
    keytool -list -v -keystore <keystore> -storepass "$GYMEG_KEYSTORE_PASSWORD" | grep SHA256

## Build

Bump `versionCode` and `versionName` in both the module's `build.gradle` (`defaultConfig`) and its
`AndroidManifest.xml`; the Gradle build takes the values from `defaultConfig`, and
`register-release-artifacts.mjs` reads them from the manifest, so the two must agree or the published
metadata will name the wrong version.

    cd mobile-android
    export JAVA_HOME=<jdk17> ANDROID_HOME=<sdk> ANDROID_SDK_ROOT=<sdk>
    export GYMEG_KEYSTORE=<keystore> GYMEG_KEYSTORE_PASSWORD=<from vault> GYMEG_KEY_ALIAS=<alias>
    <gradle-8.13>/bin/gradle :support:assembleProductionRelease :members:assembleProductionRelease :manager:assembleProductionRelease

Outputs land in `<module>/build/outputs/apk/production/release/<module>-production-release.apk`. The
`production` flavour is the published one; `freshtest`, `coexist` and `gold` are the coexisting
variants and are not published.

## Publish the metadata

    GYMEG_ANDROID_CERT_SHA256=0607ea6a...cb9a node mobile-android/register-release-artifacts.mjs

That copies each APK to `public/downloads/GymEG-<Name>-Android-<version>.apk` and rewrites
`public/downloads/<variant>-android.json` with the APK sha256, its byte count, the certificate and a
hash of every source file. Old APKs stay in `public/downloads` as the release history.

## Verify before calling it done

    apksigner verify public/downloads/GymEG-*.apk
    PATH=<build-tools>:$PATH node scripts/check-release-consistency.mjs
    node --test tests/android-package.test.mjs tests/pushtorq-android.test.mjs

`check-release-consistency.mjs` verifies the signature itself when `apksigner` is on PATH; without it
it reports the certificate as unverified. The behavioural side of a biometric change still needs a
device with an enrolled fingerprint; nothing in this pipeline proves that.
