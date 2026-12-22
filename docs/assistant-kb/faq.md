# Questions people actually ask

Each answer comes from a file in this directory or from the code path named beside
it. If a question is not here, the assistant says it is not sure and points to
support rather than inventing an answer.

**How long is the free trial?**
14 days from activation. The trial starts from the club card, after the owner
account exists. Source: the activation section of `app/public-site.tsx`.

**How do I start?**
Create the owner account, confirm the email, then name the club and activate the
trial from its card. Source: `app/public-site.tsx` (the three numbered steps) and
`app/api/register`, `app/api/session`.

**How do I pay after the trial?**
By InstaPay or wallet transfer, and the licence is activated after the transfer is
reviewed. There is no automatic charge. Source: `app/public-site.tsx` and
`app/lib/commercial.ts` (orders and the activation review).

**What does a plan cost?**
The published plans are on the pricing page, read from the same catalogue the page
uses. Source: `docs/assistant-kb/pricing.md`, `app/lib/public-plans.ts`.

**Can I get a discount?**
Discounts and bespoke terms are agreed with the team through the activation
request; the assistant does not quote them. Source: `app/lib/public-assistant.ts`.

**Who can see the reports?**
The owner, and a manager whose scope covers every branch; reception and coaches
cannot. Source: `docs/assistant-kb/roles.md`.

**Does it send WhatsApp messages to members?**
The club's own WhatsApp connection is part of the system; whether a particular club
has it connected is that club's data, which the public assistant cannot see.
Source: `app/api/whatsapp`, `app/lib/whatsapp-server.ts`.

**Is my data backed up?**
A club can export a backup and restore it; the file is validated before it is
applied. Source: `app/lib/backup.ts`.

**Can the assistant see my club's numbers?**
No. The public assistant has no access to any club, member, subscription or payment
record, and says so. Source: `app/lib/public-assistant.ts`.
