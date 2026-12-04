# Current state, 30 Nov 2026 / الحالة الحالية

Only items verified from source or live checks on 30 Nov 2026. Older dated docs stay as records.

| Item | Value | Source |
|---|---|---|
| Manager Android | 1.1.13 (versionCode 18) | `public/downloads/gymeg-management-android.json` |
| Members Android | 1.1.12 (17) | `public/downloads/gymeg-members-android.json` |
| Support Android | 1.0.13 (17) | `public/downloads/support-android.json` |
| Windows | 1.1.23 (site falls back to 1.1.22 until its public release exists), `/downloads/windows` redirects to the GitHub release | `app/lib/windows-release.ts`, live check |
| SMS gateway app (optional, free route) | SMS Gateway for Android 1.79.2, linked from the downloads page; the SMS route stays off until the owner approves | `public/downloads/third-party/` |

## Pulse (member follow-up)

- The manager app (owner/manager) runs the analysis by itself when it finds a new real-member item, and shows one toast. No button press is needed.
- Approve is one tap. Approving queues exactly one WhatsApp message for that member, only if the club has a connected number, the member is eligible (not demo, not archived, WhatsApp not switched off, valid phone, no opt-out). Egyptian local mobile numbers (01xxxxxxxxx) are converted to 20xxxxxxxxxx.
- At most one Pulse message per phone per 24 hours.
- Nothing is queued without a manager's per-item approval. A sweep in the cron route queues approved items that never reached the outbox (idempotent).
- Owner push alert: the cron route sends one generic notification per club when new items exist (no member data).
- Scheduling: `.github/workflows/scheduled-worker.yml` calls `/api/cron/whatsapp` at :07 and :37 every hour using the repository secret `GYMEG_CRON_TOKEN`. Vercel's own cron stays daily (free plan).
- WPPConnect rows are sent by the host worker (Oracle), not by Vercel.

## Verified live test (Morgan Club, owner's own number)

One approved Pulse item produced exactly one outbox row to the owner's own number, status sent. A second approved item for the same phone produced none (daily cap).

## Known limits

- Member-code latency: functions ran in iad1 while the database is in Frankfurt; `vercel.json` pins `fra1` (see the pull request that adds it).
- A duplicate check-in scan returns HTTP 400 `duplicateVisit` by design; the app shows a friendly message.
