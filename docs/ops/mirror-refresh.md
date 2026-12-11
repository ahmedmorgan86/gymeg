# How a merge reaches gymeg.com

gymeg.com is served by the Oracle standby VM (`gymeg-app-standby`), not by Vercel. Vercel
holds the failover copy. So "is the fix live?" is a question about the standby, and the
answer is `/api/version` on gymeg.com, which reports the commit the container is running.

## The two triggers

1. **Push hook (primary).** A GitHub webhook on the `gymeg` repository (push events) posts to
   `https://mirror2.gymeg.com/deploy-hook/<token>`. Caddy serves only that exact path without
   the mirror key and proxies it to a small listener on `127.0.0.1:3210`
   (`gymeg-deploy-hook.service`, `/opt/gymeg-app/deploy-hook.py`). The listener checks the
   token against `/opt/gymeg-app/deploy-hook.token` and queues
   `systemctl start --no-block standby-refresh.service`. Any other path or token gets a 404,
   and every other mirror route still requires `X-Mirror-Key`.
2. **Timer (fallback).** `standby-refresh.timer` fires every minute. It exists so a missed or
   failed webhook still deploys within about a minute.

## What the refresh does

`/opt/gymeg-app/standby-refresh.sh`:

- takes a lock (`flock` on `/run/standby-refresh.lock`) so the hook and the timer can never run
  two builds over the same release directory;
- fetches `origin/main` and stops if the container already runs that commit — except when
  `runtime.env` is newer than the container, in which case it recreates the container so a new
  key reaches the app (a `docker restart` does not re-read `--env-file`);
- otherwise builds the commit in its own release directory, health-checks it, then repoints the
  container; a failed build or health check keeps the previous release serving, and a failed
  health check rolls back.

## Verifying

    curl -s https://gymeg.com/api/version            # expect the merge commit
    curl -sI https://gymeg.com/api/version | grep -i x-served-by   # expect mirror
    sudo tail -5 /opt/gymeg-app/refresh.log          # trigger, build and deploy lines

If gymeg.com answers with `x-served-by: vercel`, the Cloudflare worker has failed over to
Vercel and the standby needs attention first.

## Changing it

The Caddyfile lives at `/opt/gymeg-app/caddy/Caddyfile` and is reloaded with
`docker exec gymeg-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile`.
Validate before reloading. Backups from the change that introduced the hook:
`Caddyfile.bak-20261211` and `standby-refresh.sh.bak-20261211`.
