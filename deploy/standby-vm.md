# GymEG standby VM (Oracle Always Free, Frankfurt)

Second Oracle VM that can serve GymEG when Vercel is down or out of CPU. It runs the
same commit, the same `runtime.env`, and the same Supabase database as production.

## Hosts

| Host | Role | Address |
| --- | --- | --- |
| `gymeg-app` (VM1) | existing mirror, also runs the WhatsApp worker | 130.61.74.84 |
| `gymeg-app-fallback` (VM2) | standby | 130.61.109.106 (private 10.0.0.7) |
| `gymeg.com` | production | Cloudflare Worker `gymeg-failover` → VM2 (primary origin); Vercel is the fallback |
| `mirror.gymeg.com` | mirror hostname | DNS-only A record → VM1 |
| `mirror2.gymeg.com` | standby hostname | DNS-only A record → VM2 |

SSH to VM2 hops through VM1: the key is `~/oci-hunter/vm_key` on VM1.

## How gymeg.com is routed (current design, 6 December 2026)

`gymeg.com` and `www.gymeg.com` do **not** go to Vercel first. A Cloudflare Worker,
`gymeg-failover`, is the origin switch for the whole zone: its primary host is this Oracle
standby and Vercel is the fallback. That direction is a code constant in the Worker, set on
6 December on Ahmed's own instruction; there is no stored flag to clear and no automatic
return. This is why a normal `curl -sD- https://gymeg.com/api/version` answers with
`x-served-by: mirror`, and why the domain reports the standby's commit rather than Vercel's.

The standby therefore carries production. `standby-refresh.timer` rebuilds it from
`origin/main` every 10 minutes, so for up to one refresh window after a merge the domain
still serves the previous commit. That is expected and not an outage. A standby that stops
refreshing is different: the domain then serves an older build with no error and no alert.
The build-drift step in `.github/workflows/uptime.yml` compares the commit the domain
reports against `main` and fails the job (which notifies the repository owner) once the
domain is more than 25 minutes behind.

## What runs on VM2

- `gymeg-app-standby`: `node:24-bookworm-slim` running `node scripts/start-standalone.mjs`
  from `/opt/gymeg-app/src` (bind mount), `--env-file /opt/gymeg-app/runtime.env`,
  published on `127.0.0.1:3200`, `--restart unless-stopped`.
- `gymeg-caddy`: `caddy:2`, host network, config at `/opt/gymeg-app/caddy/Caddyfile`.
  Serves `mirror.gymeg.com`, `mirror2.gymeg.com` (both gated by the `X-Mirror-Key`
  header, 403 otherwise) and `gymeg.com` / `www.gymeg.com` with `tls internal` plus a
  `X-Served-By: mirror` response header for the failover case.

## Build and deploy a new commit on the standby

```bash
# on VM2
cd /opt/gymeg-app/src && git fetch origin main && git checkout origin/main -B standby
cd /opt/gymeg-app && ./build.sh          # docker npm ci + next build, writes build.log
sudo docker restart gymeg-app-standby
curl -s http://127.0.0.1:3200/api/health
```

`build.sh` needs `/opt/gymeg-app/build.env`; the container needs `runtime.env`.

## Firewall

The VM's own iptables rejects everything but 22 by default. 80 and 443 must be
accepted, and the rules persisted:

```bash
sudo iptables -I INPUT 5 -p tcp -m state --state NEW -m tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -p tcp -m state --state NEW -m tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

The OCI NSG `gymeg-app-fallback-nsg` also has to allow 80/443.

## Keeping it current

`standby-refresh.timer` runs `standby-refresh.sh` every 10 minutes (and 3 minutes after
boot). The script fetches `origin/main`, and when the commit differs from the one the
container is running it builds that commit in its own directory under
`/opt/gymeg-app/releases/<sha>`, starts a container on it, health-checks it, and only
then removes the old one. A commit that fails to build is marked `.failed` and skipped, so
a broken `main` never takes the standby down; a container that fails its health check is
rolled back to the previous release.

```
sudo systemctl status standby-refresh.timer
sudo journalctl -u standby-refresh.service -n 50 --no-pager
tail -20 /opt/gymeg-app/refresh.log
```

The script is installed at `/opt/gymeg-app/standby-refresh.sh`; the copies in this
directory are the source of truth, so reinstall after changing them.

## Uptime check

The standby is watched from outside the VM by the agent's own 15-minute check on
`https://mirror2.gymeg.com/api/health`, which reports when the host stops answering.
There is no alerting that survives the agent itself; a permanent watchdog belongs on
Vercel or an external uptime service.

## Switch traffic to the standby, and back

> **Superseded on 6 December.** The live route is the `gymeg-failover` Worker described
> above. Do not flip these DNS records to move traffic; the records still point at Vercel's
> CNAME, but the Worker decides which origin answers. The commands below are kept only as a
> manual escape hatch for a day when the Worker itself is broken.

Cloudflare zone `gymeg.com` (zone id `3fbb7266c14e3bb465d9bced91a3db91`).

```bash
# to the standby
curl -X PATCH -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE/dns_records/$RECORD" \
  -d '{"content":"130.61.109.106"}'

# back to the mirror
curl -X PATCH -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE/dns_records/$RECORD" \
  -d '{"content":"130.61.74.84"}'
```

Records: `mirror.gymeg.com` = `44b94ede3030460570f416a784403160` (DNS-only, TTL 120).
`mirror2.gymeg.com` points at VM2 permanently.

For the real failover, `gymeg.com` and `www.gymeg.com` are **proxied** CNAMEs to
`27a2605df78879b8.vercel-dns-017.com`. Do not change the record type: point the same
CNAME at `mirror2.gymeg.com` instead, which keeps it a single-field change and makes the
revert a single-field change too.

```
gymeg.com   id 372763a70a89997273cd375975145062   (proxied CNAME, ttl auto)
www         id 273dfadf81baa292c3d53f610fcef46c   (proxied CNAME, ttl auto)
```

```
# fail over to the standby
... PATCH /dns_records/372763a70a89997273cd375975145062 -d '{"content":"mirror2.gymeg.com"}'
# back to Vercel
... PATCH /dns_records/372763a70a89997273cd375975145062 -d '{"content":"27a2605df78879b8.vercel-dns-017.com"}'
```

Cloudflare then reaches Caddy over `tls internal`, which needs the zone's SSL mode to be
**Full**, not Full (strict). It already is.

Measured on 2026-12-04: flip visible in ~5s, revert visible in ~6s, live window ~12s.
Verification: `curl -sD- https://gymeg.com/api/version` carries `x-served-by: mirror` on
the standby and `x-vercel-id` on Vercel. Always run the revert in a trap so a failed
check still restores Vercel.

## Verify which host answered

- `GET /api/version` returns the commit the app was built from.
- A route that exists only on newer builds proves freshness: `GET /api/cron/heartbeat`
  returns 200 on a build from `e6b2af65` onward, 404 on the older mirror build.
- `curl -s -D- -H "X-Mirror-Key: $KEY" https://mirror2.gymeg.com/api/health`

## Known gaps

- `mirror.gymeg.com` has no certificate on VM2 yet: Caddy can only issue one while that
  name resolves to VM2, so the drill has to point DNS there first and wait for issuance.
- `runtime.env` is a copy of VM1's, so `VERCEL_GIT_COMMIT_SHA` has to be updated by hand
  on every rebuild or `/api/version` reports whatever commit the file was copied from.
- A refresh that keeps failing leaves the standby on an older commit silently: the failing
  commit is marked `.failed` and skipped, so read `/opt/gymeg-app/refresh.log` when the
  nightly build check reports drift.
