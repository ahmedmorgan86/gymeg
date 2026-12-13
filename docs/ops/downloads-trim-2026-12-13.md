# Old app builds out of the deployment bundle (2026-12-13)

Every deployment carried the whole download history, so each one shipped about 115 MB and the
Vercel deployment storage grew with every push. `public/downloads` held 92 MB of that, almost all
of it old GymEG builds that nothing linked to.

## What proves they were unused

- No page, component or script in `app/` contains a download path for any of these files. The
  only three URLs the site serves come from the release records (`support-android.json`,
  `gymeg-management-android.json`, `gymeg-members-android.json`), and those name exactly three
  files: `GymEG-Support-Android-1.0.25.apk`, `GymEG-Manager-Android-1.1.25.apk` and
  `GymEG-Members-Android-1.1.24.apk`.
- The version numbers that do appear under `app/` are release-note text, not links.

## What was removed

| File | Bytes |
| --- | --- |
| `GymEG-Manager-Android-1.1.13.apk` | 3,212,984 |
| `GymEG-Manager-Android-1.1.14.apk` | 3,212,976 |
| `GymEG-Manager-Android-1.1.16.apk` | 3,213,036 |
| `GymEG-Manager-Android-1.1.17.apk` | 3,213,040 |
| `GymEG-Manager-Android-1.1.18.apk` | 3,213,040 |
| `GymEG-Manager-Android-1.1.23.apk` | 3,213,044 |
| `GymEG-Members-Android-1.1.12.apk` | 3,194,688 |
| `GymEG-Members-Android-1.1.13.apk` | 3,194,676 |
| `GymEG-Members-Android-1.1.14.apk` | 3,194,744 |
| `GymEG-Members-Android-1.1.15.apk` | 3,194,744 |
| `GymEG-Members-Android-1.1.16.apk` | 3,194,740 |
| `GymEG-Members-Android-1.1.17.apk` | 3,211,128 |
| `GymEG-Members-Android-1.1.22.apk` | 3,211,128 |
| `GymEG-Members-Android-1.1.23-diag.apk` | 3,211,164 |
| `GymEG-Members-Android-1.1.24-safe.apk` | 3,211,196 |
| `GymEG-Members-Android-1.1.25.apk` | 3,211,188 |
| `GymEG-Support-Android-1.0.13.apk` | 3,190,184 |
| `GymEG-Support-Android-1.0.14.apk` | 3,190,180 |
| `GymEG-Support-Android-1.0.16.apk` | 3,206,612 |
| `GymEG-Support-Android-1.0.17.apk` | 3,206,612 |
| `GymEG-Support-Android-1.0.18.apk` | 3,206,612 |
| `GymEG-Support-Android-1.0.23.apk` | 3,206,616 |

Nothing is lost: every one of them is still in the repository history at the commit before this
change (`git log --diff-filter=D -- public/downloads/<name>` finds it, and
`git show <commit>^:public/downloads/<name> > <name>` restores it).

## What stays

- `GymEG-Support-Android-1.0.25.apk` - the official support build.
- `GymEG-Manager-Android-1.1.25.apk` - the official management build.
- `GymEG-Members-Android-1.1.24.apk` - the official members build, the one Ahmed opened.
- `GymEG-Members-Android-1.1.26.apk` - the extra build Ahmed opened and confirmed: it launched and
  the fingerprint worked.

`GymEG-Members-Android-1.1.27.apk` joins them from the pull request that ships it, and replaces
1.1.24 as the official download once Ahmed confirms it opens.

## Effect

`public/downloads` goes from 92 MB to about 12.5 MB, and `public/` from 111 MB to about 31 MB,
which brings one deployment comfortably under the 40 MB target.

## The three pinned identity builds moved, they did not disappear

`docs/identity/android-signing-certificates.json` pins three old builds as the proof of the
original publisher key: Manager 1.1.13, Members 1.1.12 and Support 1.0.13. The signature check in
CI reads those files, so deleting them would have removed the evidence that the certificate never
changed.

They now live in `docs/identity/pinned-apks/`, and the pin file points there. They are only read by
`scripts/verify-android-signatures.mjs`, never served, so moving them takes 9.6 MB out of every
deployment while keeping the proof. `node scripts/verify-android-signatures.mjs` passes with all
three reporting the release certificate `0607ea6a…cb9a`.
