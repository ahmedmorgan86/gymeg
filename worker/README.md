# The edge worker

`gymeg-failover.js` is the script behind `gymeg.com`. This file is the source of truth; the
copy at Cloudflare is only ever a deployed version of it.

## What it does

One origin, no fallback: every request goes to `mirror2.gymeg.com` (the Oracle box),
with `X-Mirror-Key` added. Reads are bounded by a 15 second timeout, writes are not,
websocket upgrades pass through untouched, `www` 308-redirects to the apex, and every
origin answer carries `X-Served-By: mirror`.

When the origin does not answer, it returns `public/maintenance.html` with status 503,
`Retry-After: 30` and `Cache-Control: no-store`. It does **not** fall back to Vercel:
that deployment still points at the pre-migration database, so a fallback there would
serve a working-looking app on stale records.

Every non-asset answer is marked uncacheable three ways (`Cache-Control: no-store,
must-revalidate`, `CDN-Cache-Control: no-store`, `Cloudflare-CDN-Cache-Control: no-store`)
because the edge otherwise keeps an HTML page for minutes after a deploy, and a stale
`/pricing` is a stale price on a selling page. Hashed files under `/_next/static` and
asset extensions stay cacheable for a year.

## The proof path

A request carrying `x-maintenance-preview: <MAINTENANCE_PREVIEW_KEY>` is answered with
the maintenance page and never touches the origin, so the failover page can be checked
without pointing production at a dead server. With no `MAINTENANCE_PREVIEW_KEY` secret
set, the branch cannot be reached.

## How it is deployed

`.github/workflows/worker-deploy.yml`, on every push to main, and only after the six
checks the box's `/opt/gymeg-app/ci-gate.sh` requires have completed with success on that
same commit: `verify`, `harness-gate`, `windows-devices`, `harness / browser`,
`gate / public e2e`, `gate / screens`. A check that never registers is not green; a
cancelled or skipped check is unproven and does not ship; still unsettled after an hour is
refused. The worker serves every request to gymeg.com, so it passes the same gate the app
does instead of going around it.

The upload is one Cloudflare API call (`PUT /accounts/$ACCOUNT_ID/workers/scripts/gymeg-failover`)
with the script and its bindings. Bindings are replaced wholesale by that call, so the
workflow builds the full set: `MIRROR_KEY` always, `MAINTENANCE_PREVIEW_KEY` only when a
value exists. Routes and the worker's name are configured on the Cloudflare side and are
not touched by a deploy.

Secrets the workflow needs on the repository:

| Secret | What it is |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token, scope: Account → Workers Scripts:Edit. No other permission is needed to deploy. |
| `CLOUDFLARE_ACCOUNT_ID` | The account that owns the `gymeg-failover` worker. |
| `GYMEG_MIRROR_KEY` | The `MIRROR_KEY` value Caddy accepts. A deploy with a wrong value makes every request 403. |
| `GYMEG_MAINTENANCE_PREVIEW_KEY` | Optional. The maintenance page preview key. |

After the upload the workflow proves the deploy by fetching `https://gymeg.com/api/version`
and requiring the `cloudflare-cdn-cache-control: no-store` header the current script sends.
The old script did not send it, so its presence is evidence that this upload is what answers
gymeg.com, not a cached copy of the previous one. The job fails if the header does not appear.

## Emergency deploy

Run the workflow by hand from the Actions tab (`Edge worker deploy` → Run workflow) and fill
in the reason. It skips the six-check wait and deploys anyway, printing the reason into the
run summary. That is a production change to the component that serves every request: use it
only when the worker itself is the outage, and say afterwards which checks were skipped and
why. The worker unit test still runs and must pass - an emergency is about the checks, not
about shipping untested code.

Do not deploy the worker from a laptop any more. A hand deploy is invisible to the gate and
to the run history, which is the hole this workflow exists to close.
