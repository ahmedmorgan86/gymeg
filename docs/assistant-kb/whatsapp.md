# WhatsApp

Sources: `app/lib/whatsapp-server.ts`, `app/lib/wppconnect.ts`,
`app/api/whatsapp/route.ts`. Everything below is behaviour the code enforces.

## Who sends, and through what

- A club connects **its own** WhatsApp number, one connection per club and branch
  (`gymos.whatsapp_connections`, session id derived from club + branch).
- Messages leave through an outbox (`gymos.whatsapp_outbox`): a row is `pending`,
  then `sending`, then `sent`, `failed`, `cancelled` or `unknown`.
- Automation only runs when the club's licence is writable **and** the club's plan
  allows WhatsApp automation (`clubAllows(owner,'whatsappAutomation')`).

## When a message actually goes out

At send time the sender re-checks everything and can still cancel the row:

- the member has not opted out (`gymos.whatsapp_opted_out` by phone digest);
- the rule still exists and is still enabled;
- the reminder is still due and still addressed to the same number.

If any of those changed, the row becomes `cancelled` and nothing is sent.

## What happens when sending fails

- The provider answers with an error: the row is `failed` with
  `provider_<code>` and is **not** retried automatically.
- A crash after the attempt: the row is marked
  `delivery_unconfirmed_do_not_retry_automatically`, because a crashed sender may
  already have delivered. Only three transient codes (`wpp_404`, `wpp_502`,
  `wpp_503`) are ever put back to `pending`.
- Outside the allowed sending window the row is deferred back to `pending` rather
  than sent.

## Does the owner have to approve?

- For Pulse items: yes. A message is queued only after the club approves the item,
  and only if the club has a connected number (`enqueuePulseWhatsApp`).
- Reminder rules the club switched on run on their own, inside the window above.

## What the public assistant may say

That a club can connect its own WhatsApp number and message its members, and that
whether a particular club has done so is that club's data, which the public
assistant cannot see.
