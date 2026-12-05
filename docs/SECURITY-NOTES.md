# Security notes for maintainers

## The GitHub secret-scanning alert on the Firebase API key

GitHub flags the `AIza...` key in the `google-services.json` files as a leaked Google API key. It is the Firebase project's client key for `gymeg-mobile-notifications`, and it has to be in the repository because the Android build reads it. Google includes the same key in every published APK, so treating it as a secret cannot work.

What actually protects it is the key restriction in Google Cloud console (project `gymeg-mobile-notifications`, APIs and services, Credentials, the Android key):

- Application restriction: Android apps, with the package names we ship and their signing SHA-1.
- API restriction: only the APIs the app uses (Firebase Installations, FCM registration, Firebase Auth if used).

A quick check of the current state: `GET https://identitytoolkit.googleapis.com/v1/recaptchaParams?key=<key>` answers `CONFIGURATION_NOT_FOUND` rather than `API_KEY_INVALID`, which means Google accepts the key itself and only the Identity Toolkit product is unconfigured. So the key is live and the restriction has to be verified in the console.

If the key is ever replaced, update every `google-services.json` copy, rebuild both Android apps, and re-run the release checks.
