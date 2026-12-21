# The edge worker

`gymeg-failover.js` is the script behind `gymeg.com`. **The Cloudflare copy is the
source of truth until this file is deployed**; after that this file is.

## What it does

One origin, no fallback: every request goes to `mirror2.gymeg.com` (the Oracle box),
with `X-Mirror-Key` added. Reads are bounded by a 15 second timeout, writes are not,
websocket upgrades pass through untouched, `www` 308-redirects to the apex, and every
origin answer carries `X-Served-By: mirror`.

When the origin does not answer, it returns `public/maintenance.html` with status 503,
`Retry-After: 30` and `Cache-Control: no-store`. It does **not** fall back to Vercel:
that deployment still points at the pre-migration database, so a fallback there would
serve a working-looking app on stale records.

## The proof path

A request carrying `x-maintenance-preview: <MAINTENANCE_PREVIEW_KEY>` is answered with
the maintenance page and never touches the origin, so the failover page can be checked
without pointing production at a dead server. With no `MAINTENANCE_PREVIEW_KEY` secret
set, the branch cannot be reached.

## How it is deployed

By the Cloudflare API, not wrangler and not from this repo's CI:

```sh
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/gymeg-failover" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -F "metadata={\"main_module\":\"gymeg-failover.js\",\"bindings\":[...]};type=application/json" \
  -F "gymeg-failover.js=@worker/gymeg-failover.js;type=application/javascript+module"
```

Keep the existing bindings (`MIRROR_KEY`, and add `MAINTENANCE_PREVIEW_KEY` as a secret).
The vault holds an API token named "Cloudflare API token gymeg-failover-worker"; whoever
deploys reads it, and no agent reads secrets out of the vault.

## Checking it after a deploy

- `curl -sD- https://gymeg.com/api/version` still answers `x-served-by: mirror`.
- `curl -s -o /dev/null -w '%{http_code}' -H 'x-maintenance-preview: <key>' https://gymeg.com/` answers 503 and the page.
- `curl -s https://gymeg.com/` still serves the site normally.
