# Schema migrations ledger drift (production project aynycpumwcopbnkbkqhr)

Recorded 2026-12-10. Read this before anyone points `MIGRATION_DATABASE_URL` at this project.

## What the ledger says

`gymos.schema_migrations` has two columns, `name` and `applied_at`, and holds 50 rows.
The newest row by `applied_at` is `20261122070000_member_summary_branch.sql`; the newest by
name is `20261206150000_helper_notifications.sql`. The two disagree, so the ledger is not a
reliable ordering of what has been applied.

## Files on `main` with no ledger row

`supabase/migrations` on `main` holds 63 files. These 13 have no row in
`gymos.schema_migrations`:

- 20261022212137_member_portal_messaging_presence
- 20261023220355_member_phone_pin_signin
- 20261117135000_owner_scoped_membership_cards
- 20261121041000_member_pin_hash_only
- 20261121213000_auth_handoff_support_client
- 20261122040000_member_photo_content_cap
- 20261130010000_wpp_pairing_code
- 20261203000000_whatsapp_cron_url_gymeg
- 20261203010000_published_plans
- 20261205120000_coach_role
- 20261210120000_notification_reads
- 20261210150000_otp_attempts
- 20261210170000_member_device_credentials

Objects confirmed present in the live database on 2026-12-10, so these three are applied:
`gymos.notification_reads`, `gymos.otp_attempts`, `gymos.member_device_credentials`
(with `gymos.member_device_login(text)`). The other ten still need an object-by-object check
before anyone claims they are applied; they are the ones a re-run would hit first.

## The opposite drift

These two were recorded in the ledger but their objects did not exist in the live database:

- 20261117138000_whatsapp_webhook_consent
- 20261119170000_whatsapp_optouts_rls_policy

Both were applied by hand on 2026-12-10 through the dashboard SQL editor as `postgres`, so
`gymos.whatsapp_optouts`, `gymos.whatsapp_webhook_events` and the two `whatsapp_outbox`
delivery columns now exist. Until that day the ledger was claiming work that had never run,
which is why the member device path answered 503.

## Not on `main` yet

`20261210203000_staff_device_credentials` (branch `feat/staff-device-signin`, PR 417) was also
applied by hand on 2026-12-10: `gymos.staff_device_credentials`, `gymos.staff_device_epoch`
and `gymos.staff_device_login(text)` resolve. It has no ledger row and its file is not on
`main`, so the ledger and the repository will disagree again as soon as it merges.

## What not to do

Do not run the migration runner against this project until the ledger is reconciled by hand:
it would re-run files whose objects already exist. Fixing the ledger is deliberately out of
scope tonight.
