# The subscription lifecycle

The club's subscription, as Ahmed specified it on 17 December 2026. His words, then the rules
that follow from them, then where each rule lives in the code.

## What he asked for

- The club sees how many days are left on its subscription, inside the app.
- Before it ends the app tells them: seven days, three days and one day.
- When it ends the app locks them out completely - no login at all, not read-only.
- He is told that the subscription ended.
- He has a screen where he reactivates or stops a club by hand, with an end date.
- Data is never deleted. The lock is on access, not on the record, and reactivating restores it.
- A club that is already signed in is thrown out at the moment the subscription ends: the live
  session ends, not just the next login.

## The rules

**Closed means no access.** `closedCode()` in `app/lib/licensing.ts` is the single predicate.
It returns one of three codes, because the three are not the same thing and the screen says
something different for each:

| state | code | what the club is told |
| --- | --- | --- |
| trial past its end date | `trialExpired` | the trial ended, pay to activate |
| monthly / annual past its end date | `subscriptionEnded` | the subscription ended, transfer and enter the reference |
| suspended by the platform owner | `subscriptionSuspended` | the owner stopped it, contact them |

**Enforced on the server, on every authenticated request.** `context()` in
`app/lib/server-workspace.ts` throws the code with a 403. Every route that touches club data
goes through it, so the next request after expiry fails even from a tab that was already open.
The client cannot decide this: it only renders the answer.

**The client has no cache path out of a closed answer.** An unreachable server is an outage and
may show the club's saved copy. A server that says *closed* ends the session: the workspace
drops its cached packet, stops polling and shows the lock screen (`app/subscription-state.tsx`).
A write that comes back closed does the same, so a stale tab cannot keep working quietly.

**The lock never reaches the door.** The door-hardware gateway (`app/api/adms/**`) is
deliberately outside the predicate. A gym whose subscription lapsed must not find its door
refusing to open at 2am; that is a worse outcome than the thing the lock is for, and it is not
what he asked for. The gateway is unchanged.

**The platform panel is his.** `context()` exempts the platform owner (`platformOwnerAccess`)
and support sessions, and the panel itself (`/platform`, `/api/commercial`) never calls
`context()` - it reads and writes through `commercialDirectory` / `commercialAction`. So a club
expiring can never take away the screen he needs to reactivate it. `context(true)` stays
available for the backup routes, so a locked club can still export its own data.

**Perpetual never locks.** A perpetual licence has no end date; `closedCode()` returns null for
it regardless of the clock.

**A licence that has not started is read-only, not locked.** A club created on a paid plan keeps
a `pending` licence until it is activated; it can sign in and see its own state, and every write
is refused. Sign-up depends on this, so `pending` is not part of the predicate.

**Nothing about expiry touches data.** No cascade, no cleanup job, no "expired accounts" sweep.
The only code that deletes a club is the explicit `club.delete` action in the platform panel,
which requires a typed confirmation and is unrelated to expiry. Expiry writes at most one
operational row (`gymos.subscription_end_alerts`) naming the club and the end date.

## What the club sees

- **Days left**, in the dashboard banner for every licence with an end date
  (`SubscriptionDaysNotice`), turning into a warning inside seven days, and on the
  subscription card in `/clubs`.
- **Warnings at seven, three and one days** by push to the club's own devices, from
  `app/api/cron/licence-reminders` (daily, 06:15 UTC, GitHub workflow
  `.github/workflows/licence-reminders.yml`). Trials are included. The message is Arabic, the
  way the club's own screens are: how many days are left, the end date written out
  (`24 ديسمبر 2026`, never an ISO string), the transfer routes with the reference step named,
  and a plain sentence that the account locks and the data stays. Each step is claimed in
  `gymos.licence_reminders` only after a send reached a device, so a repeated run is safe and a
  club with no device keeps its reminder for the next run.
- **The lock screen** when the subscription has ended: why, the end date, a link to `/clubs` to
  pay and a way to check again. It says plainly that nothing was deleted.

## What he gets, and what the club gets

**To him**, on Telegram, once per club per end date, in his own words: the club, the plan,
the date in Arabic ("16 ديسمبر 2026"), that the account is closed until renewal, and the
three taps that renew it - لوحة المنصة ← الأندية ← تجديد الاشتراك. Claimed in
`gymos.subscription_end_alerts` after Telegram accepts it, so a reactivation followed by a
second expiry alerts again and a repeated run stays quiet. A successful send is logged.

**To the club**, the same news on the channel its devices already use for the 7/3/1
reminders (web push and FCM to the club's staff devices, plus the helper alert that push
enqueues). It never mentions the platform panel - that screen is his, not theirs - and it
names the club's own subscription page and the review step, because an unreviewed transfer
is the thing a club gets wrong. A club with no registered device is not a failure of the
alert: he has been told, the claim is written, and the log records how many devices the
club message reached.

## The money path

Manual activation is the whole money path: the platform panel's **Manual licence activation**
(`license.grant`: mode, start date, end date, reason, audited) plus **Suspend/Resume**. The
club-side flow (request a quotation, transfer, submit the reference, review) is unchanged. There
is no payment gateway in this flow and Paymob is not touched.
