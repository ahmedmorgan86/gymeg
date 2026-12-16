# Release checklist

Written 2026-12-17, after gymeg.com served build 6183f69c for 35 minutes while `main` had four newer
commits. Every build after 29bb2e91 failed on the box with "Both middleware file './middleware.ts'
and proxy file './proxy.ts' are detected", and the agent watching the deploy read four green runs
that did not include the one that builds the app. The rule below exists so that cannot repeat.

## Nothing is called live until both of these are true

1. **The build step is green on the head.** Open the `Application quality` run for the exact head
   commit and look at step `npm run build`. That step is what decides. A green `Push on main`, a
   green `Uptime check` or a green `Test harness` says nothing about whether the app builds. If the
   run is still going, or the step was cancelled by the concurrency group, the answer is "not
   verified", never "green".
2. **`/api/version` on gymeg.com returns that commit.** Read
   `curl -s https://gymeg.com/api/version` and check `x-served-by: mirror`. The mirror rebuilds from
   `main` and can lag by minutes. If it returns an older build, the change is not live: say the site
   is still on build X, and do not describe the change as live until it is.

If either one cannot be checked from where you are, say that and hand it to whoever can check it.

## One entry point

Next 16 allows one proxy entry point: `proxy.ts`. Adding `middleware.ts` beside it fails every
production build. The stale-origin guard, the support write block, the CSP nonce and the Supabase
session refresh all live in `proxy.ts`. `tests/proxy-boundary.test.mjs` fails if a middleware file
reappears.

## One commit at a time

Push one commit, wait for its checks on the head, then push the next. The `Application quality`
workflow cancels an in-progress run when a newer commit arrives, so a second push hides the first
commit's result.

## Data

- Schema-only is still production. Never test a migration on the live database.
- Migrations are additive, with a fresh backup first and a rollback file ready outside
  `supabase/migrations/` (that directory is applied in full, in tests and in production).
- Morgan Club runs with demo data, labelled on every screen. Switch demo mode off before a real club
  goes live.
