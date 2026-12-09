# Phone login by code (OTP)

Console login by mobile number, with a 6-digit code. Off by default.

## What the user sees

`/sign-in` gets a third tab, "الدخول بالموبايل": type the number, receive a code, type the code. Email and password stay on the same screen and are never removed, so a broken channel can never lock anyone out.

## How it works

1. The browser posts to `/api/session/otp` with `{action:'send', phone}`.
2. The server asks Supabase Auth for a code (`POST /auth/v1/otp`, `create_user:false`, so a typo cannot create an account).
3. Supabase calls the project's **Send SMS Hook** — our `/api/auth/sms-hook` — with a signed payload containing the code.
4. The hook verifies the standard-webhooks signature and delivers the code through the club's own channel:
   - the club's connected WhatsApp session first (an outbox row the existing worker already picks up), then
   - the club's own SMS gateway (SMSGate device or the club's Twilio), branch by branch.
   No paid SMS account of ours is involved.
5. The browser posts `{action:'verify', phone, token}`; the server verifies at Supabase and sets the normal session cookie.

The code is never logged. Only a masked phone number is.

## Flags and settings

| Name | Where | Meaning |
| --- | --- | --- |
| `GYMOS_PHONE_OTP` | server | `1` turns the two routes on. Off by default. |
| `NEXT_PUBLIC_GYMOS_PHONE_OTP` | server (build time) | `1` shows the tab on `/sign-in`. |
| `SEND_SMS_HOOK_SECRET` | server | The hook secret from the Supabase dashboard (`v1,whsec_…`). |
| `GYMOS_PHONE_OTP_SEND_LIMIT` | server | Codes per number per window, default 5. |
| `GYMOS_PHONE_OTP_VERIFY_LIMIT` | server | Verifications per number per window, default 10. |

## One-time dashboard setup (Supabase)

1. Authentication → Providers → Phone: enable it.
2. Authentication → Hooks → Send SMS (Auth Hook): HTTP, URL `https://<app>/api/auth/sms-hook`, copy the secret into `SEND_SMS_HOOK_SECRET`, enable the hook.
3. Authentication → Rate limits: keep the 60-second minimum between sends; set the code expiry to 10 minutes.

## Delivery prerequisites per club

A club needs at least one of these before a code can reach its users:

- a connected WhatsApp session (`gymos.whatsapp_provider_connections`, `status='CONNECTED'`), or
- an SMS connection (`GYMOS_SMS_CONNECTIONS` or the stored SMSGate/Twilio row) for one of its branches.

With neither, the hook answers `noChannel` and the sign-in screen says so in plain words instead of failing silently.

## What is deliberately not here

- No self-signup by phone: `create_user:false` means an unknown number never becomes an account.
- No code in logs, no code in the URL, no code in analytics.
- No change to the password path, the session codec, or RLS.
