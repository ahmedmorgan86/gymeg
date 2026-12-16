# Reboot hardening: what must come back on its own

The box is the product now: it serves gymeg.com and it holds the live Postgres. A reboot
that leaves any one piece down is an outage with no failover behind it, because the
Vercel fallback was removed from the worker on 16 December.

`deploy/reboot-verify.sh` reads all of this and prints PASS or FAIL per item. Run it on
the box now, then again after the next reboot. It changes nothing.

## The list

| # | What | Why it matters | How it must be set |
| --- | --- | --- | --- |
| 1 | Docker enabled at boot | nothing starts if the daemon does not | `systemctl enable docker` |
| 2 | App container restart policy | a reboot without it leaves the site dark | `docker update --restart unless-stopped gymeg-app-standby` |
| 3 | Caddy restart policy | no proxy, no TLS, no site | `docker update --restart unless-stopped gymeg-caddy` |
| 4 | Postgres comes up and is the same data | this is the live database; an empty one looks like data loss | a container with `--restart unless-stopped`, or `systemctl enable postgresql` for a system service |
| 5 | `standby-refresh.timer` enabled and active | without it the box stops following `main` and silently serves an old build | `systemctl enable --now standby-refresh.timer` (it already runs `OnBootSec=3min` and `Persistent=true`) |
| 6 | WhatsApp cron installed | member messages and the code door stop sending | the cron entry for `gymeg-whatsapp-cron.sh`, plus its token in the environment the cron sees |
| 7 | Secrets survive the reboot | the app reads `runtime.env`; a reboot does not create it | `/opt/gymeg-app/runtime.env` exists and is readable by the container |

## What is already true in the repo

- `deploy/standby-refresh.timer` has `OnBootSec=3min`, `OnUnitActiveSec=10min` and
  `Persistent=true`, so a reboot or a missed window is caught up.
- `deploy/standby-refresh.sh` builds a new release in its own directory and only then
  repoints the container, so a failed build after a reboot cannot replace a working one.
- `.github/workflows/uptime.yml` fails within 15 minutes if the domain stops answering or
  falls more than 25 minutes behind `main`, and notifies the repository owner.
- `.github/workflows/keepalive.yml` checks the live site and database once a day.

## What is not verified here, and why

I have no shell on the box: the SSH key is not in this environment. So items 1-7 are
listed with the exact command that proves each, and the script runs them in one go. The
one thing that cannot be proved from outside is whether the database that comes back is
the same database: `curl https://gymeg.com/api/health` shows the database size, so a
reboot that came back with an empty database would show a size near zero, and that is
worth a look after the first reboot.

## After a reboot, in this order

1. `deploy/reboot-verify.sh` on the box: every line PASS.
2. `curl -sD- https://gymeg.com/api/version`: 200, `x-served-by: mirror`, the build equal to `main`.
3. `curl -s https://gymeg.com/api/health`: `status: ready`, the database size unchanged
   from before the reboot, the WhatsApp worker's last run recent.
4. One real send: a test WhatsApp through the club line, and the outbox row going `sent`.
