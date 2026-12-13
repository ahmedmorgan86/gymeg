# Shadow traffic

Run a candidate build beside the live one on the same read-only request and
compare the two answers. It is a pre-deploy check and an opt-in runtime sample,
never a second write path.

## What it will never do

- Only `GET` and `HEAD`, only paths in the allowlist (`/api/version`,
  `/api/health` by default). No mutation is ever replayed.
- A request that carries a cookie or an `authorization` header is skipped, so a
  member's or an owner's session never leaves the serving host.
- The live answer is returned first and the comparison runs afterwards inside
  `try/catch`. A slow, broken or unreachable candidate cannot change the
  response: fail-open, by construction.
- No database writes, no queue, no paid service. Counters live in process memory
  and each comparison is one log line.

## Before a deploy: compare a candidate

    npm run shadow:compare -- --candidate https://gymeg-abc123.vercel.app

    MATCH /api/version  ref=200 candidate=200
    MATCH /api/health  ref=200 candidate=200

    2/2 paths match (100%) against https://gymeg.com

Exit code 0 when every path matches, 1 when a status or a JSON shape differs, 2
when the arguments are wrong. `--ref` defaults to `https://gymeg.com`, `--paths`
to the allowlist. Nothing signs in and nothing is written.

Comparison is **shape only**: a missing key, an extra key, a type change, an
array that changed shape, or a status change. Values may differ (a build stamp, a
live count) without being reported, so the report is about the deploy rather than
about the data.

## Runtime sampling (off by default)

Set on the host that should sample, then redeploy:

| Variable | Meaning | Default |
| --- | --- | --- |
| `SHADOW_ENABLED` | `1` turns sampling on | off |
| `SHADOW_ORIGIN` | candidate host, e.g. a preview URL | empty |
| `SHADOW_RATE` | share of eligible requests to shadow | `0.05` |
| `SHADOW_MAX_PER_MIN` | hard ceiling per instance per minute | `30` |
| `SHADOW_ALLOW` | comma-separated path allowlist | `/api/version,/api/health` |
| `SHADOW_TIMEOUT_MS` | candidate fetch timeout | `2500` |
| `SHADOW_REPORT_KEY` | required by `/api/shadow/report` | empty |

With `SHADOW_ENABLED` unset the wrapper returns the route handler untouched, so
the deployed behaviour is identical.

## Reading the result

- Vercel logs and `journalctl -u gymeg` on the standby VM carry one
  `shadow_match` or `shadow_diff` line per comparison, with the path, the
  candidate status, the latency and up to eight differences.
- `GET /api/shadow/report` with header `x-shadow-key: $SHADOW_REPORT_KEY` returns
  the counters and the last differences **for the instance that answered**. On
  serverless that is a sample, not the whole record; the log lines are the record.

## Turn it off

Unset `SHADOW_ENABLED` and redeploy. Nothing else is left running: no schedule,
no queue, no table.

## The public assistant flag is compared too

`npm run shadow:compare` posts an empty body to `/api/public-assistant` on both hosts and
compares the outcome. A host without `GYMOS_PUBLIC_ASSISTANT=1` answers `503 notEnabled`
before it reads the body; a host with it answers `400 invalid` for an empty body. That
compares the flag without a model call and without spending a visitor's daily allowance.
`--no-assistant` skips it. On 13 Dec 2026 the two hosts differed exactly this way
(`ref=400 candidate=503`, `enabled` against `notEnabled`) while `/api/version` matched.
