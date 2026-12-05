# Security policy

## Reporting a vulnerability

Please report security problems privately, never in a public issue or pull request.

- Email: security@gymeg.com
- Or use GitHub's private vulnerability reporting on this repository (Security tab, "Report a vulnerability").

Include what you found, where, and how to reproduce it. We aim to reply within 3 working days.

## Scope

In scope: the GymEG web app, the Windows and Android apps, the API routes, the database access rules, and the release pipeline.

Out of scope: findings that need a compromised device or account, spam or rate-limit complaints with no security impact, and the client-side Firebase configuration described below.

## Client-side Firebase configuration is not a secret

`google-services.json` files and the Firebase web config contain the Firebase project's API key. Google ships this key inside every Android app and every browser bundle, so it is public by design and is not a credential. It is committed on purpose because the Android build needs it.

The control that matters is the API key restriction in Google Cloud (package name plus signing certificate SHA-1 for Android, allowed APIs limited to the ones the app uses). If you believe those restrictions are missing or wrong, report that privately instead of the key itself.
