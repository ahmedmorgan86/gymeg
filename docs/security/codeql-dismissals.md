# CodeQL alerts dismissed, and why

One line per dismissal: the alert, the file, the reason, the date, and what the
risk is if the assumption behind the reason ever stops holding.

## `js/weak-cryptographic-algorithm` in `app/lib/report-payments-page.ts`

- **What the code does:** `createHash('md5').update(owner + '|' + id)` builds the
  deterministic `payment_key` used to match payment rows to the invoice allocation
  references stored in `gymos.invoice_allocation_refs`.
- **Why it is dismissed:** md5 is used here as a deterministic storage key, not as
  a signature, not to store a secret, and not to check integrity. No security
  decision is taken from it: the query it feeds is scoped by `owner_id` and the
  ids are also passed and compared as text, so a collision cannot widen the result
  set across clubs.
- **Risk accepted:** md5 collisions are cheap to construct. If a future feature
  ever used this key as proof of anything, or removed the id equality check beside
  it, the assumption breaks and the alert must be reopened.
- **Alternative, not taken now:** move to sha256 with dual-write, backfill and a
  verification pass. That rewrites keys on live financial rows, which is a larger
  risk than the one it removes, so it needs its own plan and its own approval.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.
