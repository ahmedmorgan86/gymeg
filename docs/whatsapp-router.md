# WhatsApp inbound router

Every message that arrives on a club's WhatsApp line is classified **before any reply is chosen**.
The class decides which reply path runs, and a message the router is not sure about goes to a
person instead of to a rule.

Four classes: **sales**, **support**, **booking**, **other**. Anything below **0.7** confidence
goes to a person, and so does `other` at any confidence.

## Why a rule classifier and not a model

The club line has a standing constraint: zero paid AI. The webhook's auto-reply is keyword based
for that reason (`evaluateAutoReply` in `app/lib/wppconnect.ts`), and the router follows the same
rule. It is a weighted phrase match over normalized Arabic and English text, so it is
deterministic, testable, free, and works with the worker's latency budget.

## Where it runs

`app/lib/whatsapp-router.ts` is pure: text in, decision out.

`app/api/whatsapp/wpp-webhook/route.ts`, on `onmessage` for a club session (not the `sales`
desk line), in this order:

1. sender normalized, deduplicated, opt-out checked;
2. **`routeInbound(bodyText)`**;
3. the class and its confidence are written with the inbound message (`whatsapp_messages.intent`,
   `intent_confidence`), and the thread takes the class (`whatsapp_inbox.intent`);
4. if the decision is `toHuman`: **no auto-reply at all** — with one carve-out. A message that is
   nothing but a greeting (`isGreeting`: greeting vocabulary and nothing else, confidence 0) gets
   the club's own welcome text, because "السلام عليكم" is the first message of a new customer in
   Egypt, not a question. The welcome obeys the rule's cooldown. Either way the thread is then
   flagged (`whatsapp_inbox.needs_human`) and one audit row `router.handoff` records
   `intent=… confidence=… path=…` — never the message body;
5. otherwise the auto-reply rules run, filtered to the rules written for that class
   (`whatsapp_auto_replies.intents`), with the existing hours and handoff behaviour;
6. a message no rule answered leaves one audit row `router.skip` naming the rules that were
   skipped and why (`cooldown`, `off_hours`, `no_keyword`, or `opt_out`), so a question that went
   unanswered is visible in the log instead of looking like a message that never arrived.

A thread's `needs_human` flag stays set until a person deals with it: a later confident message
does not clear it (`needs_human = needs_human OR excluded.needs_human`). A rule that answers does
clear it, because that thread is no longer waiting on a person.

## The club switch comes first (16 Dec 2026)

`settings.whatsappInboundReplies` is checked before either reply is queued, and it is off unless
the club turns it on in the WhatsApp panel. Off means nothing automatic leaves the app: no welcome
for a greeting, no rule reply. The inbound is still stored, classified, flagged for a person and
alerted on, so silence never hides a message; it only withholds the send. Both withheld cases log
`router.skip … skip=replies_off`. The router and the rules are untouched, so turning the switch on
restores the behaviour above. The club asked for this on 16 Dec 2026 after a sender whose message
had nothing to do with the gym got an answer: until the club has a number dedicated to messages,
nobody is answered automatically.

A rule also has to name the classes it answers. `ruleAcceptsIntent` returns false for a rule with
no `intents`; before 16 Dec 2026 an empty list meant every class, which let a rule written before
the router answer a message it was never written for. Rules created before the column existed
carry all four classes from the migration default.

## The cooldown is per rule, not per thread

A rule's cooldown protects one rule on one thread: the same rule does not answer the same thread
twice inside its `cooldown_minutes`. It is not a thread-wide mute. On 15 Dec the thread stamp was
read as one gate for every rule, so a sales answer at 17:45 silenced a support question at 18:14
and a booking request at 18:15 for the full hour, and the reply that was rejected by the provider
(`wpp_400`) bought that silence too.

`gymos.whatsapp_auto_reply_sends` is the gate
(`supabase/migrations/20261215180000_whatsapp_auto_reply_sends.sql`): one row per queued reply,
keyed by the rule and the thread, marked `sent` only when the provider accepts it. A failed reply
starts no cooldown. The webhook reads the last sent time per rule and passes it to
`evaluateAutoReplyWithTrace`; the worker's report endpoint stamps the row
(`app/lib/whatsapp-reply-ledger.ts`). `whatsapp_inbox.last_auto_reply_at` remains as the panel's
display value, written when a reply is actually sent.

## How confidence is computed

Each class has a small weighted phrase list: a multi-word phrase weighs 3 (hard to say by
accident), a bare noun 1–2. Arabic is matched on a normalized form (no harakat, one alef, one
yaa, `ة`→`ه`, Arabic-Indic digits to ASCII), because Arabic attaches its articles and
prepositions to the word. Latin words match whole words only.

```
confidence = share × evidence
share      = topScore / totalScore          # how much of the evidence agrees
evidence   = 1 − exp(−topScore / 2)         # how much evidence there is at all
```

Consequences, all covered by tests:

| message | class | confidence | result |
| --- | --- | --- | --- |
| بكام الاشتراك الشهري؟ | sales | 0.95 | sales path |
| التطبيق مش بيفتح عندي | support | 0.86 | support path |
| عايز احجز حصة بكرة | booking | 1.00 | booking path |
| مواعيد الجيم ايه | booking | 0.39 | a person |
| بكام الحجز (tie) | other | 0.31 | a person |
| السلام عليكم | other | 0 | welcome text, then a person |
| تمام | other | 0 | a person, silent |

A refusal ("مش عايز اشترك") carries sales vocabulary and is never answered with a price: it is
treated as `other` and handed to a person.

## What a club sees

The manager's WhatsApp panel shows the thread's class next to the name and a "needs staff" mark
while a message is waiting for a person (`app/whatsapp-panel.tsx`).

## Deliberately out of scope

- **The sales desk line** (`branch = 'sales'`) already has its own path and never auto-replies;
  it returns before the club branch runs.
- **The Meta Cloud webhook** (`app/api/whatsapp/webhook/route.ts`) is not wired: the club line in
  production is wppconnect. Wiring it is the same three lines when Meta is used.
- **No per-club tuning UI yet.** A club's rules can already be restricted to a class through
  `whatsapp_auto_replies.intents`; the editor for it comes next.

## Migration

`supabase/migrations/20261215160000_whatsapp_intent_router.sql` adds columns only — no new table,
no new grant, no policy change. Existing rules default to all four classes, so no club's replies
change by themselves; the only behaviour change is that a message the router cannot place is no
longer answered automatically.
