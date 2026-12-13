# Assistant knowledge base

What the assistant is allowed to answer from, and where every line comes from.

## The rule

Every statement here carries its source: a file path, a route, or a page on the
site with the date it was read. Nothing is written from memory. A number that
lives in a database is recorded as "read from this source", never typed in by
hand, because a stale price in a knowledge file is worse than no price at all.

If something is not here, the assistant says it is not sure and points to support.
It does not fill the gap.

## Files

| File | Covers | Built from |
| --- | --- | --- |
| `pricing.md` | plans, prices, the free trial, what may and may not be quoted | `app/pricing/pricing-site.tsx`, the live pricing page |
| `signup.md` | how a club starts: trial, activation request, sign-in | `app/api/register`, `app/api/session`, `app/club-hub.tsx` |
| `roles.md` | who can do what | `app/lib/permissions`, `fullAdministration`, `canOpenPage` |
| `screens.md` | every screen and what it is for | the workspace navigation and page components |
| `reports.md` | the reports that exist and what each shows | the report screens and their routes |
| `whatsapp.md` | the WhatsApp features and their limits | `app/api/whatsapp`, `app/lib/whatsapp-server.ts` |
| `backup.md` | backup and restore | `app/lib/backup.ts`, the backup route and screen |
| `faq.md` | the questions people actually ask, answered from the above | the files above |

## How it reaches the assistant

The files are small enough to sit in the system prompt, so they do: no
embeddings, no vector store, no paid retrieval service. `buildPublicSystemPrompt`
loads the public-safe ones; the club assistant loads the ones about the product
plus the club's own data from its session, and nothing else.
