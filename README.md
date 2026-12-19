# GymEG — GYM MANAGEMENT SYSTEM

Arabic/English Cairo interface for Windows and web. The Windows release metadata in `app/lib/windows-release.ts` uses 1.1.26 for both the current and source versions; public availability still depends on the release asset checked at runtime. The portable WPF/WebView2 host uses the same Next.js interface as the website.

Colour, spacing, radius and type values, and the file each one was read from, are recorded in [DESIGN.md](DESIGN.md).

## Current deliverables — 4 December 2026

| Application | Current source/download version | What it is |
|---|---:|---|
| GymEG Desktop | Windows 1.1.26 | Windows WPF/WebView2 host; requires internet and WebView2 Runtime |
| GymEG Manager | Android 1.1.14 | Signed WebView application for club management |
| GymEG Members | Android 1.1.13 | Signed WebView application for members |
| GymEG Support | Android 1.0.14 | Signed WebView application for platform support |
| iPhone roles | Web app | Install the role-specific website through Safari; no IPA/App Store build |

### Source of truth for current claims

See [docs/CURRENT_STATE.md](docs/CURRENT_STATE.md) for the same facts in a standalone record. Dated snapshots live in [docs/archive/](docs/archive/README.md) and describe their own release only.

- Android versions and hashes: `public/downloads/gymeg-management-android.json`, `gymeg-members-android.json`, `support-android.json`. Windows version: `app/lib/windows-release.ts`. Older dated reports are historical, not the current version list.
- Test count: the last recorded full unit run was **371 tests (364 pass, 0 fail, 7 external skips)** in `docs/archive/PRODUCTION_READINESS_AUDIT_2026-11-17_AR.md`; rerun the gates before a release instead of treating that number as proof of the current commit.
- Public pages: `app/lib/seo.ts` lists **five** indexable public paths (`/`, `/en/about`, `/demo`, `/terms`, `/privacy`). Older reports that say three describe a previous release.
- Payments: `app/lib/payment-gateway.ts` and `app/api/payments/webhook/route.ts` implement intent signing and provider callbacks. Manual quotation/transfer review remains available; live provider acceptance is a separate external check.
- Privileged access: only the verified account bound by `GYMOS_PLATFORM_OWNER_ACCOUNT_ID`, with server-side platform-admin membership, may open unrelated clubs as `owner`. Support sessions are read-only for club operations; `/api/commercial` accepts only `support.stop` while a support session is active. See `docs/ACCESS_BOUNDARIES_2026-11-29_AR_EN.md`.
- Local verification helpers: `npm run check:env` validates secret boundaries, `npm run verify:payment` checks payment crypto with ephemeral keys, and `npm run smoke` checks public pages against a running server. External acceptance items remain listed in `docs/EXTERNAL_ACCEPTANCE_2026-11-29_AR_EN.md`.

Versioned APK metadata and file hashes are under `public/downloads/`. `npm run release:check` verifies the current Android manifests, metadata, APK hashes, Windows source candidate and separately advertised Windows download version. All three Android apps include the Firebase messaging integration; production credentials and actual device delivery are separate acceptance checks. APKs and the Windows executable have not received complete physical-device acceptance in this source review.

GymEG target origin: https://gymeg.vercel.app/. This source setting does not reserve a Vercel domain or configure Supabase Auth. Verify hosting ownership, redirects and successful sign-in before distributing the new-origin applications. See docs/GymEG_CONTINUATION_VERIFICATION_2026-10-28_AR.md for verified build results and deployment limits.

## Product access

Independent clubs contain their own branches. Commercial platform administration is separate from club ownership. Club owners have full control; administrators operate assigned branches and require all current branches for global/team administration. Reception is read-only by default. The unified console supports explicit owner-issued grants for registration, permitted profile changes, attendance and collection; restore requires an owner or explicitly authorized manager. Server checks remain authoritative.

Monthly, annual and perpetual licenses with annual maintenance are supported. Activation can use quotation/manual transfer review; an electronic payment-gateway integration (signed intents and provider callbacks) also exists in the source, but live provider acceptance is not claimed here. Pending/expired/suspended clubs retain read/export access while operational writes/restore are blocked.

## Platform owner complimentary use

The designated platform-owner account receives permanently free personal clubs after the new rule is approved and deployed. Server-side platform-admin membership and a fixed account identity are both required; browser email/flags cannot grant it. The existing Morgan Club has already been activated separately. Customer trials, quotation/transfer approval and fitness memberships remain separate. Financial exemption retains technical data caps. See docs/PLATFORM_OWNER_FREE_AR.md for exact scope and status.

## Safe setup on new hosting

1. Use Node 24 and the committed package lock. Install with npm ci. Build using npm run build (Next.js webpack), never the historical Vinext/Sites scripts.
2. Create separate Supabase/Vercel resources in the intended owner's accounts. Configure the private backend DATABASE_URL and public NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Keep development, preview and production data separate.
3. Provision a limited runtime database login. A separate administrative MIGRATION_DATABASE_URL is required for migrations and must not be stored in the frontend or production runtime.
4. npm run db:migrate installs the base db/*.sql files and then every supabase/migrations/*.sql in name order, recording each applied file in gymos.schema_migrations so a re-run skips what is already there. It refuses to run against an existing GymEG database because a migration applied by hand has no ledger row; on an existing database review the new migration files and apply only those. Do not blindly push migrations or replay already-applied policies.
5. Configure Supabase Auth Site URL, callback/recovery redirect allowlists and production email delivery. Sign-up, sign-in and forgot/reset-password UI are implemented; device/email delivery acceptance and provider setup remain necessary. MFA UI is not implemented.
   - Firebase deployments: set FIREBASE_WEB_API_KEY (Identity Toolkit web API key) for password sign-in, registration and reset emails, and set GYMEG_TRUST_PROXY_IP=1 on Vercel so auth rate limiting keys on the real client IP (otherwise the key is always "unknown").
   - Restrict the Firebase Android API key (the AIza... key in google-services.json) by Android app package name + SHA-1 certificate in Google Cloud Console; an unrestricted key can be extracted from any distributed APK.
   - Password reset/email confirmation run through the Firebase oobCode flow (the branded /auth/action page calls confirmPasswordReset via /api/password). The legacy /auth/callback route accepts only genuine Firebase ID tokens and fails closed (redirect to /sign-in?error=confirmation, no cookie) for anything else.
6. Bootstrap a confirmed platform administrator using scripts/platform-admin.mjs on a trusted administrative machine. Never ship this administrative procedure/credentials in the ordinary club package. Enable GYMOS_COMMERCIAL=1 only after commercial setup is complete.
7. Configure windows/gymos.json with the intended HTTPS origin and rebuild for independent hosting. Do not transfer the existing shared production database/project to an individual club.

## Data migration and backups

Synchronize old-origin offline attendance before moving. Preserve source backups until acceptance. Backup restore accepts only the current tenant or its verified legacy partition; no API flag permits restoring an unrelated tenant. A move to a newly created independent tenant requires a reviewed, authorized out-of-band migration procedure documented in MIGRATION_AR.md.

Operational backups do not move Auth passwords, staff invitations or device-local music; existing staff grants are retained on restore and never imported from the backup file. JSON exports are unencrypted. Backups up to 64 MiB use scoped 384 KiB chunks and SHA256 verification. Live operational state remains capped at 20,000,000 bytes. Activity history is retained in an append-only archive; the live window is 2000 events and the activity page supports older pages. Apply supabase/migrations/20261020183809_reliable_backups_activity_archive.sql and supabase/migrations/20261117134000_backup_transfer_expiry_cleanup.sql before deploying this release. Transfer rows expire after 30 minutes; expired rows are removed opportunistically when a transfer starts and by a disabled 15-minute pg_cron job that can be enabled after deployment. See docs/archive/PRODUCT_REVIEW_2026-10-20.md.

Normalized entities/photos are stored separately in PostgreSQL, but current read/validation paths reconstruct complete club state and use a workspace revision. Entitlement limits are not load-test capacity promises.

## Report export limits

حدود تصدير التقارير: الطلب الواحد يغطي 366 يومًا كحد أقصى وحتى 50,000 حدث مؤرشف (و10,000 صف تفصيلية لتصدير HTML/PDF). يجب تقسيم الفترات الطويلة إلى طلبات منفصلة حسب الفترة؛ عند تجاوز الحد يعيد API رمز 400 أو 413 مع كائن `cap` قابل للقراءة آليًا (`maxDays`, `maxEvents`, `maxRows`). لا يوجد ترقيم صفحات تلقائي.

"Complete report" means every matching record **inside one request**, not an unbounded club lifetime. `/api/reports/export` enforces these exact per-request caps:

- Period: `to - from` may not exceed **366 days** (`periodUpToOneYear`, HTTP 400).
- Archived activity: at most **50,000 events** per branch selection/period (`narrowPeriod`, HTTP 413). The query fetches 50,001 rows only to detect the cap; there is no automatic pagination.
- HTML/PDF output: at most **10,000 detail rows** (`useExcelOrNarrowPeriodForPDF`, HTTP 413). The `xlsx` workbook format has no row cap beyond the 50,000-event archive rule.

Large histories must be **split by period** (for example month by month) and exported one request at a time; narrow the period further whenever the 50,000-event cap is reached. When a cap is hit the API returns HTTP 400 or 413 with JSON containing `error`, a human-readable `message`, and a machine-readable `cap` object (`maxDays`, `maxEvents` or `maxRows`). No cap is raised by this release.

## Windows download and source 1.1.20

Windows 10/11 x64, self-contained .NET 10, requires official Microsoft Edge WebView2 Runtime. Portable executable; no code signing or automatic updater is provided.

Native controls are inside Settings > Windows app settings: choose SQLite backup location, save snapshot, export latest JSON, refresh sign-in and manage official Windows voices. Supabase remains authoritative. SQLite snapshots use Windows DPAPI CurrentUser; export JSON before moving machines/accounts. No database secrets are embedded in the executable. The backup bridge obtains a fresh tenant context and sends X-GymOS-Tenant.

External music platforms open their official site in a small isolated provider window. Local audio remains inside the application. Local music is device/club/branch scoped. Provider accounts/subscriptions/regions can limit playback. Announcements duck local music and stop provider playback; restart the provider manually. Scheduled announcements require the app open and device awake, with one armed speaker device.

Copyright displays © Ahmed Morgan with the current year on web/Windows, including the native splash.

## Checks and manuals

- npm test
- npm run typecheck
- npm run build
- npm run dev
- dotnet publish windows/GymOS.Windows.csproj -c Release -r win-x64 --self-contained true -o windows/release
- dotnet run --project tests/windows-backup/BackupSmoke.csproj -c Release
- dotnet run --project tests/windows-branding/BrandingSmoke.csproj -c Release -- public/icons/icon-512.png

Bilingual handbook sources and renderer: docs/manuals/. Install reportlab, arabic-reshaper and python-bidi, then run python docs/manuals/build_release_current.py for all seven current manuals. Set GYMOS_MANUAL_OUTPUT to override the delivery output folder. Use docs/manuals/requirements.txt and render every generated PDF page for visual review. Render with Poppler and visually inspect Arabic glyphs, page breaks and every page before distribution. Customer delivery includes manager/employee manuals; keep the platform-owner manual separate.

Current review records responsive/emulated coverage and physical-device limitations. Historical *_VERIFICATION.md / TEST_REPORT.md files describe their dated releases and are not blanket certification of current production.

## Public 30-day demo

/demo provides the self-service trial entry. Owners register their own email/password, create a club, start the free trial once and upload their logo in Settings. Trial entitlement: 1 branch, 1000 members, 5 staff; 30 × 24 hours from database activation, no automatic charge. Apply 20261020192657_public_month_trial.sql before deployment.

The private start_public_trial function is the narrow, audited write boundary: it checks creator/active ownership, serializes claims, refuses existing activation and retains immutable per-owner/per-club claims. Operational APIs reject closed trials using server time. Backup export and the club/billing directory remain available to authorized owners. Trial offline attendance/cached workspace access is disabled.

Windows 1.1.6 also saves a DPAPI-protected local first-trial receipt. It never extends the earlier deadline, counts elapsed calendar time while closed, rejects material clock rollback and checks local time against the server at activation. The server remains authoritative; this is not tamper-proof offline DRM against a machine administrator or a new identity. Local receipts are scoped to the Windows profile; reinstalling does not reset the existing account's server claim.

## Provider music - Windows 1.1.20 and web

External platforms open their actual canonical site in a separate small window. Windows uses a480x680 isolated provider window; web requests a popup with a direct-link fallback. No embedded preview-player fallback remains in the music UI. Local audio stays inside GymEG. Sign in with the provider account in its own window; region, subscription and DRM support determine full playback. No provider restriction is bypassed or full-track playback certified.

Autoplay prompts are limited to supported provider hosts. The web app cannot duck audio in another provider window; announcements and provider volume need actual device acceptance. Windows speech stops its provider window. Both the source metadata and the advertised download come from `app/lib/windows-release.ts` at 1.1.20; actual device acceptance remains a separate check.

## Release 1.1.8 — member services and operational reports

Read docs/ROLE_REVIEW_2026-10-23_AR_EN.md for exact tested/untested boundaries. Historical features: member PWA and email-bound invitations (current phone/PIN login described below), consented health/vitals, optional automatic camera attendance, check-out and same-day re-entry, shifts, coach pricing/commission/settlements, scoped WhatsApp rules and full HTML/Excel reports. Reception has no write permissions without explicit owner grants in the unified console. Camera matching is optional and requires device/lighting validation; no biometric accuracy certification is claimed.

Apply 20261022212137_member_portal_messaging_presence.sql and 20261022213838_messaging_vault_scheduler.sql after prior migrations on a fresh independent deployment. They add private RLS-protected member/face/messaging tables and narrow Vault-backed encryption/worker authentication. The scheduler migration deliberately installs disabled: change its production URL for independent hosting, verify the deployed /api/cron/whatsapp route, then enable the named job. The shared production scheduler was enabled and an empty authenticated worker returned 200 with zero sent messages on 23 October 2026. No provider connection or real WhatsApp delivery was tested.

### Legacy gym import and backup entry

Import & backups is a dedicated owner/full-administrator entry. Legacy tables accept CSV UTF-8, JSON arrays/keyed tables or bounded XLSX (sheet selection). Import members/membership dates first, then plans/historical payments. Each row needs a stable legacy id; payment member refers to the member legacy ID. Keep the same source key across files. Dates are YYYY-MM-DD, amounts use a decimal dot and card/phone columns remain text. Maximum 500 records: 1 MiB CSV/JSON or 2 MiB XLSX, with bounded decompression and no spreadsheet formulas. Preview/map before approving. Invalid rows block the entire save; existing differing records are not overwritten. Historic invoices/debts/visits/passwords/consents are not inferred from member rows. Proprietary SQL/BAK/SQLite files need a supported table export; GymEG JSON full restoration is separate and confirmed.

### Public search publishing

/about and /en/about are public product pages; /demo explains the trial. Sitemap lists these three pages only. Private pages/APIs are noindex and authenticated; preview builds block indexing. Set NEXT_PUBLIC_SITE_URL to the HTTPS origin for independent hosting. Optional GOOGLE_SITE_VERIFICATION, BING_SITE_VERIFICATION and YANDEX_SITE_VERIFICATION are public ownership meta codes, not credentials. See docs/SEARCH_PUBLISHING_AR_EN.md for account verification and sitemap submission. node scripts/submit-indexnow.mjs previews public URLs; --submit verifies the production key/pages before notifying IndexNow. Notification acceptance does not guarantee indexing/ranking.

### Verification on 23 October 2026

96 local tests passed, with 5 optional connected PostgreSQL tests run separately successfully. Five API-role integration tests passed. TypeScript, ESLint, local Next production build, GitHub quality workflow and production Vercel status passed. Production dependency audit reported zero advisories; development-only braces/ESLint and database advisory limitations remain documented. Native backup/local-timer/branding/navigation tests passed and fifteen installed Arabic/English voices produced audio bytes. Full visual/device testing, physical scanner/camera/speaker/printer, phone install, actual WhatsApp delivery and subscribed music playback remain unverified. No zero-defect commercial certification is implied.

Interactive member UI preview: /member-preview uses only a fictional, deterministic fixture, makes no member API calls and is noindex. Real member login remains /member. Detailed WhatsApp setup: docs/WHATSAPP_SETUP_AR_EN.md.

## Members Android app

The signed direct-download APK and its checksum metadata are in `public/downloads/`. The main staff app and public Arabic/English site link to the APK and download QR; the member space intentionally contains no installation/download instructions. Android source/build instructions are in `android/`; installation and verification limits are in `docs/ANDROID_MEMBER_APP_AR_EN.md`. Members sign in with their saved mobile and a per-member temporary PIN generated by the system, then must change it before viewing records. Shared default PINs have been removed; see `docs/MEMBER_PIN_SECURITY_2026-11-17_AR_EN.md`. Never publish the private signing keystore/password.


## Historical baseline: Release 1.1.9 — later updates may change these details

See docs/GYMAWY_FEATURE_GAP_2026-10-25_AR_EN.md for the evidence matrix and remaining gaps. Current additions include branch cash shifts/expenses/supplier purchasing, HR duty/leave/payroll, day passes, competitions, manual WhatsApp templates, private member conversations, editable membership/class prices, confirmed-attendance profile popups, required PIN changes and private product images/commercial details. New fields are optional tenant metadata; no new SQL migration is needed for this release. Keep the existing base/commercial/auth migrations correctly installed.

The member mobile UI adds a daily dashboard, current-term days, weekly attendance, next confirmed class, private balance and direct pass/program/chat actions, with six accessible navigation destinations and expandable workout days. Offline labels identify stale last-refresh information; phone/PIN authentication is unchanged. Android apps are signed WebView shells loading the hosted interface; the current package versions are listed at the top of this README and in `public/downloads/*-android.json`.

### Android release — 4 November 2026 (historical release notes)

At that historical point the signed WebView releases were Manager 1.1.9, Members 1.1.8 and Support 1.0.7. Each loads its role-specific interface from `https://gymeg.vercel.app`; card and web-interface changes are served from the live site. APK signing certificate remains unchanged from the preceding Android releases. Release metadata and SHA-256 values are in `public/downloads/*-android.json`; physical-device installation and push delivery were not re-tested for that release. Current versions are the ones at the top of this README. See `docs/MOBILE_APPS_AR_EN.md` and `docs/identity/SIGNING_AR.md`.

The validation counts and logs in `docs/verification/2026-10-25-release119` describe that historical release only. They are not evidence that the current source or current APKs passed the same checks. See `docs/archive/COMMERCIAL_READINESS_2026-11-05_AR.md` for the latest scoped review and explicitly unverified acceptance items.

## Unified member console

The unified Arabic member and attendance console, global confirmed-attendance profile dialogs, historical card registry, discounts/partial payments and server-scheduled administrative checkout are documented in [docs/UNIFIED_MEMBER_CONSOLE_AR.md](docs/UNIFIED_MEMBER_CONSOLE_AR.md). Apply the matching reviewed migration before deployment. The scheduler is installed disabled and must be enabled only after the matching release is verified. Native hardware acceptance remains separate from code tests.

## Club message Push alerts

Member-to-club and club-to-member message alerts use tenant/branch-scoped browser Push subscriptions. Subscription payloads are AES-256-GCM encrypted before storage; chat text is never sent in the push notification. Native Android notifications use the separate Firebase project `gymeg-mobile-notifications` for Manager, Members and Support. See `docs/guides/message-notifications.md` for setup, server variables, migration, and platform boundaries. The production site currently runs commit `c5d0fdc`; source integration and production deployment do not prove delivery on a physical device. Android notification permission, token registration, closed-app delivery, iOS PWA behavior, and Windows background Push still require acceptance testing on real devices. Do not treat this as verified push delivery.
