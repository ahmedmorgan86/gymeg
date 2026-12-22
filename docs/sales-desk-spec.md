# GymEG sales desk: lead capture and a bounded follow-up cadence

Status: rev 5, after two cold reviews of rev 4. Rev 5 is the reviewer's five blocking findings and
the small items, and nothing else. No implementation yet.

Scope: platform-owner sales only. Nothing in this document touches a club's member messaging.

---

## 0. What this is, in one paragraph

Two things for the gym outreach: a gym that answers on WhatsApp becomes a row in a sales desk
inside GymEG (who it is, when they wrote, what they asked) instead of living only in a chat thread;
and a gym that did not answer gets at most three messages in total, spaced so the number is not put
at risk, then nothing. There is no automatic reply to a gym anywhere in this design: a gym's question
is recorded and shown to Ahmed, and a human writes the answer.

The promise is about **a gym we messaged**. A number that is not one of the seeded gyms is not stored
at all (§4.3), and the desk counts what it dropped so that "no leads" can never be confused with "not
looking" (§4.4).

## 1. The scope, and the decision left open

**The scope.** `branch = 'sales'` under the platform owner's own tenant (the tenant that already
carries the automation line). That is forced by the schema:
`gymos.whatsapp_outbox.owner_id` has a foreign key to `gymos.gym_states(user_id)`
(`supabase/migrations/20261022212137_member_portal_messaging_presence.sql:36`), so an outbox row for
an owner with no club state row cannot exist. A real tenant satisfies the key, gives the scope its own
session id through `deriveWppSessionId(owner, branch)` (`app/lib/wppconnect.ts:43`), and leaves the
club's `main` session untouched. The sales branch is never added to the club's state, so it can never
appear in the club's WhatsApp panel and can never receive a member reminder.

**Left open, his to decide:** which phone number carries the sales line.

- **A. Link 01097905455 (his personal number).** Replies to the December messages land in the desk and
  a follow-up continues the existing thread. Cost: his personal WhatsApp becomes a session on GymEG's
  server; every inbound message on that number reaches the webhook, and §4.3 drops everything that is
  not a seeded gym before storage.
- **B. Link another line.** Nothing of his personal traffic reaches GymEG. Cost: a follow-up arrives
  from a number the gym has not seen, and replies to the December messages stay invisible.

Until a line is linked the desk says so and the cadence does not fire. Nothing is sent by default.

## 2. Where the truth is today (code facts this design is built on)

1. **Inbound WhatsApp lands in the database.** `app/api/whatsapp/wpp-webhook/route.ts` handles
   `qrcode`, `phoneCode` and `status-find` from `:67`, `onmessage` at `:104` (normalize, dedupe at
   `:120`, STOP at `:134`, member match at `:150`, inbox `:168`, messages `:179`, auto-reply `:193`)
   and `onack` at `:233`. The session's own connect and receipt events run through the same route.
2. **The webhook resolves the tenant from the session id alone:**
   `SELECT owner_id, branch FROM gymos.whatsapp_provider_connections WHERE session_id = $1`.
3. **A session is one row** in `gymos.whatsapp_provider_connections`, primary key `(owner_id, branch)`,
   unique `session_id` (`20261127000000_wppconnect_multitenant.sql:4-26`).
4. **Sending needs no worker change.** The Oracle worker pulls `GET /api/whatsapp/worker/pull`, which
   claims outbox rows joined to a connected session (`pull/route.ts:118`), applies the session's daily
   limit (`:140`), then a per-job loop that asks `whatsapp_opted_out` and cancels the row as
   `opted_out_or_invalid` (`:148-155`), then marks rows `sending` (`:160`). It reports to
   `/api/whatsapp/worker/report`, which writes `sent`/`failed` and bumps
   `provider_connections.sent_today` (`report/route.ts:100-115`). The worker iterates whatever
   `sessionId` the pull returns (`infra/wppconnect/worker/index.mjs:93-130`), so a second session
   needs no image change.
5. **The opt-out decision is in that loop, not in the claim query.** This is why §7.3 changes the loop
   and not only the WHERE: a sales row must never reach `whatsapp_opted_out`.
6. **`whatsapp_opted_out` is shared and unscoped.** It is `SECURITY DEFINER` and matches
   `o.owner_id = owner_in OR o.owner_id = '*'`
   (`20261117138000_whatsapp_webhook_consent.sql:78-84`).
7. **The quiet-hours predicate does not cover a sales row.** `automatedRowWindowOk` only applies when
   `AUTOMATED_WPP_ROW` is true, i.e. `message_type='rule'` with a source/rule/pulse/kind payload
   (`app/lib/whatsapp-quiet-hours.ts:71-84`). A `message_type='sales_followup'` row is claimable at
   any hour.
8. **The digest has a bug the sales path would inherit.** `whatsappPhoneDigest` prepends `+` before
   calling `whatsappPhone` (`app/lib/whatsapp-server.ts:44`), and that takes `whatsappPhone`'s plus
   branch (`app/lib/whatsapp.ts:17`), which short-circuits the `00` and leading-`0` branches at `:18-19`.
   So it returns **null** for `01097905455` and for `00201097905455`, and a hash only for the two
   international spellings. §3 fixes this in the app with a one-line change: call
   `whatsappPhone(raw)` without forcing the plus. Every existing caller passes already-normalized
   digits, so the change is a no-op for them, and it makes the four spellings agree.
9. **The club-facing WhatsApp API cannot serve this scope** (`app/api/whatsapp/route.ts:35` needs an
   owner/manager session and a club branch), so the desk has its own endpoints (§6.2).
10. **The platform-owner surface exists:** `app/platform/page.tsx` behind `platformAuthority`
    (`app/lib/platform-authority.ts:12`); `proxy.ts:11` lists `/platform`.
11. **Scheduled work is GitHub Actions, not Vercel.** `vercel.json` carries a `schedules` key Vercel
    does not read; daily jobs run from workflows, e.g. `.github/workflows/licence-reminders.yml`
    (cron, `workflow_dispatch`, `curl` with `Authorization: Bearer ${{ secrets.GYMEG_CRON_TOKEN }}`).
12. **RLS is the rule.** Every `gymos` table has RLS forced and a policy; the worker reads through
    `current_setting('app.messaging_worker') = '1'` (`20261127000000_wppconnect_multitenant.sql:126`).
    `extensions.digest(..., 'sha256')` is already used in migrations
    (`20261022213838_messaging_vault_scheduler.sql:9`).

### 2.13 What was actually sent in December (the cadence counts this, not the plan)

- **7 December, 13:29-14:04, from his personal number 01097905455 through WhatsApp Web:** 16 gyms
  received the first message, each with its time in the follow-up round's `threads.csv` (Evolution
  1:29 PM, Power Fitness 1:30, One Fit 1:31, Fit Zone 1:32, Fit Plus 2nd number 1:40, Eagle 1:41,
  Grand 1:42, Power Gym 1:50, World Gym Alex 1:50, Dragon 1:50, BeFit 360 1:51, Samia Allouba 1:59,
  Transformers 2:00, H2O 2:01, Sport Addicts 2:02, Pro Plus 2nd number 2:04).
- **8 December, 18:47-18:57:** the approved follow-up to 15 of those 16, each verified after Enter.
  Transformers was skipped because its business account auto-replied.
- **8 December, 19:14-19:38:** a second wave of first messages: 18 sent, 2 skipped (numbers not on
  WhatsApp), 0 failed.
- **Four of those 18 auto-replied within minutes:** چيم زمان, UNITED GYM, COBRA GYM, Olympic Gym
  Janaklees. The rule used on 8 December counts an auto-reply as a reply, so they are `replied` in the
  seed. The rule is not changed for them.
- **The linked device was removed** at about 19:40 on 8 December (logout from inside WhatsApp Web; the
  screenshot shows the QR screen).
- **Totals:** 34 numbers messaged, none repeated. 5 `replied`. 29 live: 15 at two messages, 14 at one.
  Nothing has been sent to any gym since 19:38 on 8 December.

The per-contact seed with the evidence for every row is `gymeg-sales-seed.md`, delivered beside this
document. The migration loads exactly those rows and no others.

## 3. Data model

Tables live in `gymos_sales`, RLS forced, `GRANT` to `gymos_app`, one policy each:
`current_setting('app.sales_scope', true) = owner_id OR current_setting('app.messaging_worker', true) = '1'`.
`app.sales_scope` carries the owner id itself, so a request scoped to another owner matches no row.

**`gymos_sales.sales_contacts`**
```
owner_id text NOT NULL, id text NOT NULL, gym_name text NOT NULL,
phone_e164 text NOT NULL, phone_hash text NOT NULL,
state text NOT NULL DEFAULT 'active'
  CHECK (state IN ('active','replied','declined','signed_up','stopped')),
seeded_positions int NOT NULL CHECK (seeded_positions BETWEEN 0 AND 3),
note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
PRIMARY KEY (owner_id, id), UNIQUE (owner_id, phone_hash)
```
`seeded_positions` is what the evidence says this gym has already received (1 or 2). §7.5 refuses to
enable on a mismatch between it and the rows actually seeded.

**`gymos_sales.sales_sends`** — every message that has gone, or is committed to go, to a contact. This
table alone carries the bound.
```
owner_id text NOT NULL, id text NOT NULL, contact_id text NOT NULL,
position int NOT NULL CHECK (position BETWEEN 1 AND 3),
kind text NOT NULL CHECK (kind IN ('original','followup','final')),
channel text NOT NULL CHECK (channel IN ('browser','wppconnect')),
seeded boolean NOT NULL DEFAULT false,
outbox_id text, sent_at timestamptz, evidence text NOT NULL DEFAULT '',
created_at timestamptz NOT NULL DEFAULT now(),
PRIMARY KEY (owner_id, id), UNIQUE (owner_id, contact_id, position)
```
`CHECK (position BETWEEN 1 AND 3)` plus the unique key means a fourth message is impossible in the
database: there is no position left to insert. The count of messages is `count(*)`, never a mutable
integer. The seed writes the December sends as positions 1 and 2 (or 1 alone) with `sent_at`,
`evidence` and `seeded = true`; the enqueue writes the next position with `seeded = false` and
`sent_at` NULL; §3.1 sets `sent_at` when the outbox reports it. `seeded` is what lets §7.5 compare the
seed against the evidence at any time, long after the first live send.

**`gymos_sales.sales_leads`**
```
owner_id text NOT NULL, id text NOT NULL, contact_id text NOT NULL,
phone_hash text NOT NULL, display_phone text NOT NULL, contact_name text NOT NULL DEFAULT '',
status text NOT NULL DEFAULT 'new'
  CHECK (status IN ('new','replied','interested','not_interested','signed_up')),
unread_count int NOT NULL DEFAULT 0,
first_message_at timestamptz NOT NULL, last_message_at timestamptz NOT NULL,
last_body_preview text NOT NULL DEFAULT '',
PRIMARY KEY (owner_id, id), UNIQUE (owner_id, phone_hash)
```

**`gymos_sales.sales_messages`**
```
owner_id text NOT NULL, id text NOT NULL, lead_id text NOT NULL,
direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
provider_message_id text, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
PRIMARY KEY (owner_id, id)
```
with a separate statement, because a partial predicate is not valid in a table constraint:
`CREATE UNIQUE INDEX sales_messages_provider_dedup ON gymos_sales.sales_messages (owner_id, provider_message_id) WHERE provider_message_id IS NOT NULL;`

**`gymos_sales.sales_ignored`** — a content-free count of what the desk dropped, so "quiet" can be told
apart from "blind".
```
owner_id text NOT NULL, day date NOT NULL, ignored int NOT NULL DEFAULT 0,
PRIMARY KEY (owner_id, day)
```
No phone, no hash, no body. The page shows "N numbers wrote this week that are not on the list".

**`gymos_sales.sales_settings`** — inserted by the migration with `enabled = false`, so the tick's
`SELECT ... FOR UPDATE` always has a row to lock.
```
owner_id text PRIMARY KEY, tenant_id text NOT NULL,
enabled boolean NOT NULL DEFAULT false, activated_at timestamptz,
paused_reason text NOT NULL DEFAULT '', daily_cap int NOT NULL DEFAULT 20,
last_tick_at timestamptz
```

### 3.1 Two triggers on the shared outbox, both scoped to `branch='sales'`
- **Allowlist, on `BEFORE INSERT OR UPDATE OF payload, branch`:** raise unless
  `gymos_sales.phone_digest(NEW.payload->>'to')` matches an `active` row in `sales_contacts` for that
  owner. The `UPDATE OF` matters: an insert-only trigger lets a later update point the row at any
  number.
- **Receipt, on `AFTER UPDATE`:** when `NEW.status = 'sent'` and `OLD.status <> 'sent'`, set
  `sales_sends.sent_at = COALESCE(sent_at, now())` for `outbox_id = NEW.id`. Without this nothing ever
  writes `sent_at`, every send stays "unconfirmed", and the retry button would re-send a message that
  already went out.

### 3.2 `gymos_sales.phone_digest(text)`
One SQL function, used by both triggers and by §7.3, that reproduces `whatsappPhone` exactly: strip
`[\s().-]`, drop a leading `00`, turn a leading `0` into `20`, keep the rest, then
`encode(extensions.digest(digits, 'sha256'), 'hex')` with no salt — the hash is over the digits
**without** a leading `+`. §2.8's app-side fix makes the TypeScript function agree with it for
`01097905455`, `+201097905455`, `00201097905455` and `201097905455`, and a test pins all four.

## 4. Lead capture

### 4.1 Where the branch goes, and what it must not skip
The sales branch sits **inside `event === 'onmessage'` only**, after the sender is normalized and
before the club dedupe at `:120`. `qrcode`, `phoneCode`, `status-find` (`:67-103`) and `onack`
(`:233`) keep running for a sales session exactly as for a club session: they are what let the line
connect and what records that a sales message was delivered. Branching earlier, at the session lookup,
would leave the line unable to connect and its sends permanently unacknowledged.

For a sales session, `onmessage` is:
1. Normalize with the existing `whatsappPhone` + `whatsappPhoneDigest`.
2. **Allowlist.** Not in `sales_contacts` → increment `sales_ignored` for today (§4.4), `COMMIT`,
   reply `{ok:true,ignored:true}`. No phone, hash or body is stored.
3. **Own dedupe:** `INSERT ... ON CONFLICT (owner_id, provider_message_id) DO NOTHING` on
   `sales_messages`; a duplicate returns `{ok:true,duplicate:true}`. Not the club dedupe, which is a
   different table.
4. **Own STOP:** same keyword set as the club path (`stop|unsubscribe|cancel|end|إلغاء|الغاء|توقف`)
   sets `sales_contacts.state='stopped'`. It must not write `gymos.whatsapp_optouts`: that table is
   read for the club too (§2.6), and a gym stopping a sales message is not a member opting out.
5. Upsert `sales_leads` (bump `last_message_at`, `unread_count`, preview, `contact_name`), insert the
   message, set `sales_leads.status='replied'` and `sales_contacts.state='replied'`.

### 4.2 What it does not do
No auto-reply, no draft, no AI, no forward, no notification send. The gym's message is stored and
shown; a human writes the answer.

### 4.3 The number that is not a gym
Nothing is stored: not the body, not the name, not the number. §0's promise covers a gym we messaged,
and that is the limit of it, because option A in §1 puts a personal line on the server. If the seed
turns out to be missing a gym, that gym's message is not recoverable from GymEG.

### 4.4 So that "quiet" is not "blind"
`sales_ignored` gets one increment per dropped message, per day. The page shows the week's total as a
single number with no identifying data. If a gym answers from the owner's own mobile or from a branch
number, he sees that something arrived and is not stored, rather than an empty desk.

## 5. The follow-up cadence

### 5.1 The rules, as a pure function
`decideNextSends({ contacts, sends, settings, now, timeZone })` returns
`{contactId, position, scheduledAt, copy}`. It is pure, so every rule is a unit test.

A message is due when **all** hold:
- `contacts.state = 'active'`;
- fewer than 3 rows in `sales_sends` for the contact (no position left at 3);
- no inbound has ever arrived from that number (any inbound sets `replied`, so this is a second belt);
- the most recent send's `sent_at` (or `created_at` when it is not yet confirmed) is at least 20 hours
  ago and on an earlier Cairo day;
- no other send in this scope is already scheduled for the Cairo day this one would land on.

`position = count(sends) + 1`.

### 5.2 Spacing and volume
- At least 20 hours between two messages to the same number, never two in one Cairo day.
- **Across the scope, per Cairo day:** at most `daily_cap` (20) sends, counted from `sales_sends`
  joined to their outbox rows by **the Cairo date of `scheduled_at`**, not of `sent_at`, because a
  queued row has no `sent_at` yet and would otherwise be free to enqueue without limit. A second tick
  the same day adds nothing once the cap is reached.
- Window: outside 10:00-20:00 Cairo a send is scheduled for the next 10:00, and §7.3 enforces the same
  window at claim time.
- Egypt has daylight saving, so "the Cairo day" and "the window" come from `Intl.DateTimeFormat` in
  `Africa/Cairo` on every call (`clubDay`, `app/lib/club-day.ts`), never a stored offset.

### 5.3 When it stops
A reply (including a business auto-reply, the rule used in December), a STOP, a manual
`declined`/`signed_up`, or the pause switch. The decision function checks all of them, and the enqueue
runs in one transaction with those reads.

### 5.4 Where the enqueue writes
In one transaction, per due item:
1. `INSERT INTO gymos_sales.sales_sends (position = count+1, sent_at NULL) ON CONFLICT (owner_id,
   contact_id, position) DO NOTHING`; if no row was written, skip the item.
2. `INSERT INTO gymos.whatsapp_outbox (...) ON CONFLICT DO NOTHING` with the deterministic id from
   `(owner, contact, position)`, `owner_id = tenant`, `branch='sales'`, `provider='wppconnect'`,
   `status='pending'`, `scheduled_at`, `member_id = contact id`, `rule_id='sales_followup'`,
   `occurrence='<contact>:<position>'`, `message_type='sales_followup'`,
   `payload = {"to": phone_e164, "text": ...}`. Without `ON CONFLICT DO NOTHING` a second tick would
   raise a duplicate key and roll the whole tick back.

The opt-out decision for a sales row is the contact's own state, made in the pull loop (§7.3), never
`whatsapp_opted_out`.

### 5.5 The words
Arabic, company voice, as the December messages were. The signup link appears only in a follow-up.

Position 2:
> مساء الخير، فريق GymEG معاكم تاني. لو رسالتنا اللي فاتت عدّت من غير ما تاخد بالكم: GymEG برنامج
> إدارة النادي — اشتراكات، حضور، وحسابات الأعضاء، وشغال بالعربي. التجربة 14 يوم كاملة بدون كارت،
> والنادي بيعمل حسابه بنفسه في دقيقتين من هنا: https://gymeg.com/sign-in?register=1

Position 3:
> دي آخر رسالة مننا وهنبطل نزعجكم بعدها. لو حابين تشوفوا GymEG على ناديكم: التجربة 14 يوم بدون
> كارت من الرابط ده https://gymeg.com/sign-in?register=1 — ولو مش مناسب دلوقتي، ولا يهمكم، مش
> هنبعت تاني.

No claim about a gym's own reviews or ratings (the December wave misfired on that), no feature the 500
plan does not include, one link, no emoji.

### 5.6 Start switch
Nothing runs until Ahmed presses «ابدأ المتابعة» (`enabled = true`, `activated_at = now()`). Before
that the page lists every gym, its messages so far, and the exact words of the next message. Pause
sets `enabled = false`. Enabling runs the §7.5 assertion first and refuses on a mismatch.

## 6. What he sees

### 6.1 The page
`/platform/sales`, behind `platformAuthority`, bilingual, Arabic first. `proxy.ts:11` gains the path.

1. **The line.** Connected number, session state, one button to connect by pairing code. With nothing
   connected: «مفيش رقم مربوط للمبيعات — اربط الرقم اللي عايز الرسايل تطلع منه».
2. **Leads.** One row per gym that wrote: name, number, first and last message time, preview, unread
   count, status picker (جديد / مهتم / مش مهتم / اشترك), and the thread on open. No reply box.
3. **The list.** All 34 gyms with positions 1-3 each dated or «لسه», the state, and for anything not
   confirmed the reason and one «أعد المحاولة» button (§8).
4. **The blind spot.** One line: "N numbers wrote this week that are not on the list" (§4.4).

### 6.2 The endpoints
- `GET /api/sales` — session, contacts with sends, leads, threads (paged), settings, ignored count.
- `POST /api/sales/session` — connect/disconnect (`desired_action`, `pairing_phone`,
  `wakeWppWorker`, `app/lib/wppconnect.ts:57`).
- `POST /api/sales/settings` — start, pause, daily cap. Enabling runs §7.5.
- `POST /api/sales/lead` — set a lead's status.
- `POST /api/sales/retry` — exactly one outbox row per request, and only when `branch='sales'` and its
  status is `unknown` or `failed`; resets that row to `pending` with the same position. Never a new
  position, never a `sent` row, never a `sending` row.
- `GET/POST /api/cron/sales` — the tick, cron secret only, same auth shape as
  `app/api/cron/whatsapp/route.ts`.

## 7. When the cadence runs

### 7.1 The scheduler, and what happens when it does not run
`.github/workflows/sales-cadence.yml`, modelled on `licence-reminders.yml`: daily `schedule` at
`30 6 * * *` UTC (08:30 Cairo in winter, 09:30 in summer) plus `workflow_dispatch`, calling
`/api/cron/sales` with `Authorization: Bearer ${{ secrets.GYMEG_CRON_TOKEN }}`, failing the job on a
non-200. The hour only decides when rows are *enqueued*; they are scheduled for 10:00 Cairo and the
window is enforced again at claim time.

A skipped, late or failing workflow leaves the list unmoved until Ahmed opens the page, which runs the
lazy tick. That is stated here rather than left implicit, and `/api/sales/health` reports the age of
`sales_settings.last_tick_at` so a stalled cadence is visible instead of looking like a quiet week.

### 7.2 The lazy tick
`GET /api/sales` runs the same tick, at most once every 30 minutes (`last_tick_at`).

### 7.3 The claim path: one WHERE clause, and one branch in the loop
The pull query gains, alongside the existing conditions:
```
AND (o.branch <> 'sales' OR (EXTRACT(hour FROM now() AT TIME ZONE 'Africa/Cairo') BETWEEN 10 AND 19))
AND (o.branch <> 'sales' OR EXISTS (
      SELECT 1 FROM gymos_sales.sales_contacts c
      WHERE c.owner_id = o.owner_id
        AND c.phone_hash = gymos_sales.phone_digest(o.payload->>'to')
        AND c.state = 'active'))
```
The per-job loop at `pull/route.ts:140-160` gets a branch guard: for `o.branch = 'sales'` it does not
call `whatsapp_opted_out` at all and instead takes the decision from `sales_contacts.state`, cancelling
with `error_code='sales_contact_inactive'` when the contact is no longer active. `whatsapp_opted_out`
is never consulted for a sales row, so a club opt-out can neither hold nor cancel one, and a gym's STOP
never touches the club. For every row whose branch is not `sales` both clauses are true by
construction and the loop is unchanged; a test asserts that.

### 7.4 Idempotency
Two ticks, or two at once, cannot double-send: the position insert is unique per
`(contact, position)`, the outbox id derives from the same triple, both inserts use
`ON CONFLICT DO NOTHING`, and the tick takes `SELECT ... FOR UPDATE` on the `sales_settings` row
(which the migration inserts, so the lock always has something to lock).

### 7.5 The seed assertion
Before enabling, and at the start of every tick: for every contact, `seeded_positions` must equal
`count(*) FROM sales_sends WHERE seeded` for that contact. A hand-seeded row that says one message
when the gym actually got two would leave two positions free and widen the bound. On any mismatch the
tick enqueues nothing, enabling is refused, and the page names the contacts that disagree. Comparing
seeded rows only is what keeps the assertion true after the feature has sent messages of its own.

## 8. Failure, recovery, and what can be seen

- **The tick sweeps first.** Before deciding anything, the tick updates its own rows:
  `whatsapp_outbox` rows for `branch='sales'` in `sending` older than ten minutes become `unknown` with
  `delivery_unconfirmed` (the treatment the Meta path gives a crashed sender,
  `app/lib/whatsapp-server.ts:36`), and `pending`/`sending` rows whose contact has since replied or
  STOPped are cancelled with `error_code='contact_replied'` or `'contact_stopped'`. The existing sweep
  is not relied on: it runs at the end of `runWhatsApp`, behind two early returns, and only for the
  owners the cron visits.
- **Session down.** The claim needs a `CONNECTED` session, so rows wait. Nothing is lost, nothing is
  marked sent, and the page shows the session state with the pending rows.
- **A crash between claim and send.** The row is `sending`, the worker never reports, the sweep marks
  it `unknown`, `sales_sends.sent_at` stays NULL, and the panel shows «مش متأكد إنها وصلت» with one
  manual retry. Nothing retries automatically, because a retry after a crash can double-send.
- **Send fails.** The worker reports `failed`; the row shows the error and the same manual retry.
- **A reply arrives after a row was queued.** The queued row may still go out; the next tick's sweep
  cancels anything still pending for that contact with a reason, and the panel shows the reply above
  the send so the order is visible.
- **Observable signals.** `GET /api/sales/health` with the cron secret: session status and last
  connected time, contacts by state, sends by position and status, sends today against the cap,
  unconfirmed rows, the age of `last_tick_at`, last inbound time, ignored count for the week, last
  error.
- **Kill switch.** Pause in the panel, or `desired_action='disconnect'`.

## 9. Tests

1. `tests/sales-cadence.test.mjs` — pure function: not due before 20h; same Cairo day never reused; a
   contact at two sends gets position 3 and at three gets nothing; reply, STOP, declined and signed_up
   all stop it; the daily cap counts by the Cairo date of `scheduled_at` across the scope; outside the
   window the schedule moves to 10:00 Cairo; the Cairo day and window are right on both sides of the
   DST boundary (fixed `now` for each case).
2. `tests/sales-allowlist.test.mjs` — the enqueue refuses a contact that is not `active`; the outbox
   trigger rejects an unknown number on insert **and** on an update of `payload`; `phone_digest`
   agrees with `whatsappPhoneDigest` for `01097905455`, `+201097905455`, `00201097905455`,
   `201097905455`.
3. `tests/sales-webhook-route.test.mjs` — a sales `onmessage` writes `sales_leads` and
   `sales_messages` and nothing to `whatsapp_inbox`/`whatsapp_messages`; an unknown number writes only
   an `sales_ignored` increment; a STOP sets the contact's state and writes no `whatsapp_optouts` row;
   a sales session's `qrcode`, `phoneCode`, `status-find` and `onack` still take the club path and
   update the session row; a club message behaves exactly as before.
4. `tests/sales-idempotency.test.mjs` — two ticks produce one position row and one outbox row per
   contact per position; a fourth position is refused by the database; the receipt trigger sets
   `sent_at` exactly once.
5. `tests/sales-pull-guard.test.mjs` — for a sales row the pull loop never calls `whatsapp_opted_out`
   and cancels on contact state with its own error code; for a club row the loop is byte-for-byte the
   old behaviour.
6. `tests/sales-schema.test.mjs` — grants, owner-bound policies, the check constraint, the partial
   unique index, both triggers, and the settings row the migration inserts.

## 10. Out of scope

No automatic reply or drafted reply to a gym. No AI, no n8n, no paid service. No messaging a number
outside the seeded list. No fourth message. No email or Facebook lead capture. No change to the club
WhatsApp path beyond the branch-guarded predicate and loop in §7.3, and no change to the worker image,
the member consent gate or the existing daily cron. No lead scoring or pipeline beyond the five states.

## 11. What would make this unsafe

- Branching the webhook before `onmessage`, which stops the line connecting and its sends being
  acknowledged.
- A bound that lives in an integer rather than in unique rows, or a seed that undercounts what a gym
  already received.
- Sending from a club session when no sales line is linked.
- Any path where a number outside the seed can receive a message, including a free-text "send to" box
  or an outbox row whose payload is updated after insert.
- Letting `whatsapp_opted_out` decide anything for a sales row.
- A `sent_at` that nothing writes, which makes every send look unconfirmed and turns retry into a
  double send.
- An automatic retry after a crash, or a cadence that keeps running after a reply.
- A start switch that defaults to on.
