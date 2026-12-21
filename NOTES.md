# Worker in the deploy pipeline - what this is, what it costs

## Files
1. `.github/workflows/worker-deploy.yml` (new) - deploys `worker/gymeg-failover.js` on push to main,
   behind the same six checks the box's ci-gate.sh enforces, plus an emergency `workflow_dispatch`
   that requires a typed reason.
2. `worker/README.md` (edit) - deploy section rewritten: CI-deployed, the secrets it needs, the
   emergency path, and "do not hand-deploy any more".

Commit message:
`ci: deploy the edge worker from the pipeline, behind the same six checks as the app`

## What changes
The worker stops being the one component that can reach production without a green check. A push
to main now uploads it after `verify`, `harness-gate`, `windows-devices`, `harness / browser`,
`gate / public e2e` and `gate / screens` are all green on that commit.

## What it could break
- **Bindings are replaced by the upload.** A wrong or empty `GYMEG_MIRROR_KEY` makes Caddy 403 every
  request: the site is down for everyone. The workflow refuses to upload if the secret is empty, but
  it cannot tell a wrong key from a right one. Mitigation if it ever happens: fix the secret and
  re-run; the previous script version is still in Cloudflare's version history.
- **`MAINTENANCE_PREVIEW_KEY`**: if the repository value differs from the one at Cloudflare, the
  preview branch key changes. Harmless to visitors, but whoever tests the maintenance page needs the
  new key.
- **Routes and the worker name are not touched** by this call; they stay as configured.
- **Gate logic is duplicated.** The authoritative copy stays `/opt/gymeg-app/ci-gate.sh` on the box;
  this workflow re-implements the same rules. If the required list changes in one place it must change
  in the other, or the weaker one becomes the real gate. Follow-up worth doing: put ci-gate.sh in the
  repo and have both call it.
- **A worker deploy is now tied to the app's checks.** A red app check blocks a worker fix. That is
  the point, and the emergency dispatch is the release valve.

## Not verified here
I cannot run GitHub Actions from this box, and I have no token to push. What I did verify:
the workflow parses as YAML; the gate's decision logic was run against six fixtures (all green -> pass;
red `gate / public e2e` -> failed; check not yet registered -> keeps waiting, refused at the deadline;
skipped -> unproven; duplicate names -> the newest run decides). The deploy steps themselves
(Cloudflare upload, header proof) are untested until the first run with the real secrets.

## Secrets to add (repository settings, Actions secrets)
- `CLOUDFLARE_API_TOKEN` - Account -> **Workers Scripts:Edit**. Nothing else.
- `CLOUDFLARE_ACCOUNT_ID` - the account that owns `gymeg-failover`.
- `GYMEG_MIRROR_KEY` - the existing MIRROR_KEY value Caddy accepts.
- `GYMEG_MAINTENANCE_PREVIEW_KEY` - optional.

## Separately: purge on deploy (needs the same token, on the box)
The edge keeps HTML for about 300 seconds, so a deploy is invisible on a page for up to five
minutes. Once the current worker is deployed its no-store headers stop the edge caching HTML at
all; this purge is the belt-and-braces for anything the rule still holds. It needs a token file
readable only by root, e.g. `/opt/gymeg-app/cloudflare.token` (0600), and this block after a
successful switch in `standby-refresh.sh`:

```sh
# The edge keeps a copy of an HTML page for minutes; a deploy must not be invisible that long.
if [ -r "$ROOT/cloudflare.token" ] && [ -r "$ROOT/cloudflare.zone" ]; then
  purge=$(curl -sS -m 20 -X POST \
    "https://api.cloudflare.com/client/v4/zones/$(cat "$ROOT/cloudflare.zone")/purge_cache" \
    -H "Authorization: Bearer $(cat "$ROOT/cloudflare.token")" \
    -H 'Content-Type: application/json' \
    --data '{"files":["https://gymeg.com/","https://gymeg.com/pricing","https://gymeg.com/en/pricing","https://gymeg.com/features","https://gymeg.com/en/features","https://gymeg.com/terms","https://gymeg.com/privacy","https://gymeg.com/en/faq"]}')
  echo "$(date -u +%FT%TZ) cache purge: $(printf '%s' "$purge" | jq -r '.success')" >> /var/log/gymeg-purge.log
fi
```
Token scope for this: Zone (gymeg.com) -> **Cache Purge:Purge**. It fails quietly if the files are
absent, so the deploy never depends on it.

## Why the deploy proof is not theatre (checked against the live site, 2026-12-21)
- `cloudflare-cdn-cache-control: no-store` can only come from the worker. Caddy sets only
  `X-Served-By: primary` (grep of /opt/gymeg-app/caddy/Caddyfile), the app never sets any
  CDN-Cache-Control (grep of app/ and lib/), and Cloudflare does not add one. The live responses carry
  `x-served-by: mirror`, the worker's own stamp, so the worker is in the path for /api/version and /pricing.
- /api/version is `cf-cache-status: DYNAMIC`, so it is never an edge copy: a stale cached object cannot
  produce the header.
- The header proves a worker with the current code is answering. The step before it proves the stronger
  claim: it GETs the deployed script content from the Cloudflare API and compares its sha256 with the file
  in the commit, so a deploy that uploaded the wrong bytes fails even if the header appears.
- The header poll retries for ten minutes: worker propagation is usually seconds, and a red run on a good
  deploy teaches people to ignore red runs.

## After the worker is current: re-measure the edge
`recheck-edge.sh` in this folder does it. Plain URLs only - a cache-buster always MISSes and proves
nothing. Expectation once the new worker answers: `cf-cache-status` on /pricing and /en/pricing stops
being HIT (MISS, or DYNAMIC once the no-store headers are honoured). If HIT with a growing age persists,
the zone has a Cache Rule overriding the origin and it has to be named and changed - that is the token's
second job.
