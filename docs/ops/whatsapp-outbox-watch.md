# WhatsApp outbox watchdog

`scripts/whatsapp-outbox-watch.py` answers one question: is the path that actually sends
WhatsApp messages still moving?

It reads `GET /api/cron/whatsapp-health` (cron secret, same auth as the other cron routes),
which reports per club the WPPConnect session status and age, how many rows are pending and
how old the oldest due one is, and how many rows came due, were sent and failed in the last
24 hours. It never reads the heartbeat's `last_sent`: that counter belongs to the Meta Cloud
API, which no club uses, so a day with real delivered reminders still reads zero there.

```bash
CRON_TOKEN_FILE=/etc/gymeg/whatsapp-cron.token python3 scripts/whatsapp-outbox-watch.py
```

It prints the numbers it decided on for every club, then a verdict, and exits **1** when any
of these is true, **0** when healthy:

- **a** a due row has been pending more than 60 minutes while the session is CONNECTED
- **b** rows came due in the last 24 hours but none reached `sent`
- **c** the session is not CONNECTED, or says CONNECTED with `last_connected_at` over 30 minutes old
- **d** three or more failed rows in 24 hours
- **e** a club's plan lookup fell back to all-features-on, so it is running on entitlements nobody granted; the alert names the club and the reason (`no-plan` or `unreadable`), and the return to a real plan is reported as `(recovered)`

An answer that is not a health payload — an `error` object, a 503, a page — is a failed run with a non-zero exit, never a healthy one.

State is kept in `/workspace/gymeg-watch/state.json` (override with `STATE_FILE`) so the same
problem is not reported every run: the output marks a new problem `(changed)` and a return to
health `(recovered)`. Run it every 30 minutes; report only on `(changed)` or `(recovered)`.
