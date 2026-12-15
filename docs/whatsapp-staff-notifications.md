# Staff alerts for an inbound WhatsApp message

The club inbox has an unread counter and nothing else, so a message the router hands to a person is
invisible until somebody opens the panel. Ahmed noticed exactly that on 15 Dec: a real message
arrived and no notification of any kind was produced.

## What it does

When the router hands a message to a person (no rule answered it), one row is written to
`gymos.whatsapp_staff_notifications`. A drain sends it through the push paths the app already
uses, then marks it sent.

- **One alert per thread per ten-minute window.** `window_start` is the ten-minute bucket and it is
  part of the unique key, so a burst is one alert and two racing webhook deliveries still write one
  row. A thread with an unanswered alert does not re-alert inside the same window.
- **Only for a handoff.** A message a rule answered needs no human, so it never alerts.
- **Generic text only.** Club name and "رسالة واتساب جديدة محتاجة حد يرد / A WhatsApp message is
  waiting for a reply". No message content, no phone number, no member name — the same rule already
  set for the support app. The table has no column that could hold them.
- **Free.** Web push and FCM are the existing free paths; no new service, no paid tier.

## Who receives it

`sendCommunityPush(owner, branch, 'staff', …)` — the same call Pulse uses for its owner alert, which
targets the branch's registered staff devices (owner and manager roles in the push-subscription
filter). **Reception devices are not in that filter today**; including them means widening the
shared push filter, which is a separate change with its own blast radius.

## Where it runs

1. `wpp-webhook`: the row is queued **inside the inbound transaction**, so an alert exists only if
   the message does. The drain runs in `after()`, so a slow push never delays the provider's
   webhook call.
2. `app/api/cron/whatsapp`: the scheduled run drains anything still pending (a crash between the
   commit and the `after()` drain), isolated so an alert can never affect club sending.

## Failure behaviour

Each row is claimed before sending (`FOR UPDATE SKIP LOCKED`, two-minute claim lease), so two
drains cannot both deliver it. A failure clears the claim and retries on a later drain, up to three
attempts; rows older than an hour are dropped. When no push is configured for a club the row is
marked done with `push_not_configured` rather than retried forever — the unread counter still
stands.

## Migration

`supabase/migrations/20261215170000_whatsapp_staff_notifications.sql`: one table, FORCE RLS, the
same owner/worker policy as the rest of the messaging schema, and one partial index on pending
rows.
