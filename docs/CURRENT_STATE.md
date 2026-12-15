---
id: gymeg-current-state
type: reference
aliases: [current state, الحالة الحالية]
---
# GymEG — current state

This is the only current-state record. Everything dated in
[docs/archive/](archive/README.md) describes an earlier release.

Last checked: **15 December 2026**.

## Versions

| Application | Version | Source of truth |
|---|---:|---|
| GymEG Desktop (Windows, WPF/WebView2) | 1.1.33 | `windows/GymOS.Windows.csproj`, `app/lib/windows-release.ts` |
| GymEG Manager (Android) | 1.1.26 | `public/downloads/gymeg-management-android.json` |
| GymEG Members (Android) | 1.1.28 | `public/downloads/gymeg-members-android.json` |
| GymEG Support (Android) | 1.0.26 | `public/downloads/support-android.json` |
| iPhone roles | web app | role website installed through Safari |

The download card on the public site links `/downloads/windows`, which redirects
to the GitHub release asset only after checking that the asset exists. The page
`/windows-install` explains the first-run SmartScreen warning.

## Running system

- Production site: `https://gymeg.com` (Cloudflare in front, Oracle primary, Vercel fallback).
- The Windows build is published automatically when anything under `windows/` changes on `main`;
  the version in `windows/GymOS.Windows.csproj` and `app/lib/windows-release.ts` must match, and the
  release workflow refuses to publish when they do not.
- Database: Supabase Postgres, schema `gymos`, free tier. `/platform` shows the
  database size against the 500 MB free limit, plus club, owner, trial, paid and
  open-order counts.
- Licence expiry reminders: `app/api/cron/licence-reminders` sends one push to a
  club's owner and managers 7, 3 and 1 day before a paid licence ends, with the
  transfer details. It is triggered by the `vercel.json` schedule at 06:00 UTC and
  by `.github/workflows/licence-reminders.yml` at 06:15 UTC; each step is claimed
  in `gymos.licence_reminders`, so a second run on the same day sends nothing.
- WhatsApp automation: the daily run at 08:00 UTC, authorized with `CRON_SECRET`.
- Uptime: `.github/workflows/uptime.yml` checks `/api/health` every 15 minutes and
  fails on a non-200 answer or a response slower than 5 seconds. The alert route
  `/api/internal/uptime-alert` queues one WhatsApp message to the owner's own
  number, throttled to one per 30 minutes. `infra/uptime/` holds the host watcher
  that covers the case where the site cannot answer at all.

## Payments

Licences are bought by InstaPay or wallet transfer with a reference; the platform
owner reviews the transfer and activates the licence. InstaPay has no merchant
API. Club payment details are per-club and visible to that club's owner only;
platform payment details are visible to the platform owner only.

## What is not verified

- Physical-device acceptance of Android and Windows notifications.
- Live payment-provider acceptance (manual transfer review is the live path).
- Restore of a full database dump into a fresh empty Supabase project.
- The `/platform` screens need the platform owner's own login; other accounts
  cannot open them.
