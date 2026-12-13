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

## `js/sql-injection` in `app/lib/retention-archive.ts`

- **Alerts:** #2, #5, #30, #31 (lines 75, 77, 84, 85).
- **What the code does:** builds the archive/restore statements from the `PLANS`
  table: `plan.hot`, `plan.archive`, `plan.select`, `plan.insert` and a `scope`
  fragment made from the table name.
- **Why it is dismissed:** every one of those fragments is a string literal in a
  `const PLANS` object in the same file, keyed by a union type
  (`RetentionTable`). The route that calls in parses the body with
  `z.enum(['workspaceEvents','whatsappMessages','visits','invoices'])`, so the
  table name cannot be anything else, and every value that reaches the query is a
  bound parameter (`$1` owner, `$3` today). The endpoint is owner-only and
  same-origin.
- **Risk accepted:** if a future change let a table name, a column list or a sort
  expression come from the request without passing through that enum, the strings
  would become injectable and these alerts must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.

## `js/insufficient-password-hash` in `app/lib/auth-rate-limit.ts`

- **Alert:** #7 (line 96).
- **What the code does:** `docId` hashes the rate-limit key with sha256 to use as
  a Firestore document id, so a long or hostile key becomes a fixed-length path.
- **Why it is dismissed:** the hashed value is an email plus an IP address, never
  a password. The hash is a document address, not stored credential material, and
  nothing is compared against it as proof of identity.
- **Risk accepted:** if a password ever joined that key, or the digest became the
  thing a sign-in is checked against, the alert must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.

## `js/reflected-xss` in the browser test harness

- **Alerts:** #8, #9, #10, #11 (`tests/dues-screen.browser.mjs`,
  `tests/reports-screen.browser.mjs`, `tests/today-screens.browser.mjs`,
  `tests/visit-trend.browser.mjs`).
- **What the code does:** each file starts a fixture server on `127.0.0.1` on an
  ephemeral port and writes a small HTML page that names internal fixture modules.
- **Why it is dismissed:** the server is bound to the loopback address inside the
  test process, the strings come from fixtures in the repository, and no request
  from outside the test run reaches it. It is not part of the deployed app.
- **Risk accepted:** if any of these fixtures ever served a public address, or
  took a value from the network instead of a fixture, the alerts must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.

## Test-only rules in `tests/`

- **Alerts:** #12, #13 (`js/incomplete-hostname-regexp` in `tests/music.test.mjs`
  and `tests/support-dashboard-fcm.test.mjs`), #16 (`js/double-escaping` in
  `tests/browser-collation.check.mjs`), #17
  (`js/incomplete-multi-character-sanitization` in `tests/account-menu.test.mjs`).
- **What the code does:** compares hostnames against a regex, unescapes text the
  browser escaped, and strips tags from rendered menu markup to compare labels.
- **Why they are dismissed:** each one works on strings produced inside the test
  from repository fixtures. None of it renders to a browser, accepts outside
  input, or ships in the app.
- **Risk accepted:** if a helper like this were moved into application code, or
  started handling a value from a request, the alert must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.

## `py/insecure-protocol` in `windows/installer/test-feed.py`

- **Alert:** #1 (line 19).
- **What the code does:** serves the installer update feed over TLS on
  `127.0.0.1:443` with a self-signed certificate so the Windows installer can be
  exercised end to end.
- **Why it is dismissed:** it is a local fixture bound to loopback with a
  throwaway certificate. It carries no real data and is not reachable from
  another machine.
- **Risk accepted:** if this ever bound a routable interface, or shipped with a
  real certificate, the alert must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.

## `actions/cache-poisoning/poisonable-step` in `.github/workflows/test-harness.yml`

- **Alerts:** #32, #35, #42, #43.
- **What the code does:** the harness jobs restore `~/.npm` with
  `actions/cache/restore` and save it with `actions/cache/save`, both gated on
  `github.ref == 'refs/heads/main'`, then run `npm ci` and the browser suite.
- **Why it is dismissed:** the rule looks for a cache a pull request could fill and
  a later run could execute from, and CodeQL does not evaluate the `if:` guard. The
  guard is what makes it safe: on a pull request the restore step does not run at
  all, so there is no cache to read, and the save step does not run either, so a
  pull request cannot write one. Only a run on `main` can populate the cache, and
  writing to `main` already requires repository write access. The key is built from
  the lockfile hashes and the job name, never from a branch name.
- **A structural split was considered and rejected:** moving the cache into a
  separate `push`-only workflow clears the alert, but the pull request jobs then
  install cold on every run, which is minutes of extra CI per pull request with no
  security gain over the guard above. Dropping the cache entirely has the same cost.
- **Risk accepted:** if the `if: github.ref == 'refs/heads/main'` guard is removed
  from either step, or a cache key starts including a branch name or another value a
  pull request controls, the assumption breaks and these alerts must be reopened.
- **Date:** 13 Dec 2026. **Dismissed as:** won't fix, with this reason on the alert.
