# Host report: disk and memory from the box to the edge watchdog

The watchdog that decides whether to alert the owner runs on Cloudflare, outside the box.
It can see the site answering, but it cannot see the disk filling or the memory going. This
unit closes that gap: every five minutes it posts the box's disk and memory to the worker,
and the worker judges them.

## What is here

- `gymeg-host-report.sh` — reads `df` and `/proc/meminfo`, posts one JSON body to the
  worker, appends the outcome to `/var/log/gymeg-host-report.log`, and trims that log.
- `gymeg-host-report.service` — oneshot, runs the script.
- `gymeg-host-report.timer` — fires 90 seconds after boot, then every 5 minutes.

## Install on a fresh box

```bash
sudo install -m 755 gymeg-host-report.sh /usr/local/bin/gymeg-host-report.sh
sudo install -m 644 gymeg-host-report.service /etc/systemd/system/
sudo install -m 644 gymeg-host-report.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymeg-host-report.timer
```

The key the script posts with lives at `/etc/gymeg/host-report.key`, root only, and must
match the worker's `HOST_REPORT_KEY` secret. It is never in the repository and never
printed.

The worker itself is `gymeg-watchdog` on Cloudflare, and its source is NOT in this
repository: it is deployed with wrangler from the operator's own tree. That matters when
you want to change the alerting rules - they are in the worker, not here, and this unit
only posts to it. Ask the operator for the worker source rather than looking for it in the
repo; there is nothing here to find.

## What the worker does with the figures

`/__host-report` stores the report under `host_last` in KV, then judges it: disk at or above
85% or memory at or above 92% is a fault, and so is a report older than 15 minutes (three
missed posts). A fault sends one Telegram message to the owner and a recovery sends one when
it clears. The thresholds and the grace live in the worker, not here.

## What happens when the post is refused

The worker answers `{"stored": false, ...}` when it could not write the report to KV. That
matters: KV allows 1,000 writes a day on the free plan, and on 17 Dec 2026 the old code spent
them all by 09:11Z. Every report after that was refused, the stored state could never be set
back to healthy, and the worker announced a recovery on every single post: 37 messages to
the owner's phone between 09:15 and 14:42 that day - 35 on the five-minute cadence plus
two test posts - against 31 posts refused.

Two rules came out of that and both are enforced in the worker now:

1. A state change is written first and announced only if the write succeeded. A refused
   write means silence, never a repeated announcement.
2. A refused write is its own alert: one "alerting paused" message per hour, and if even
   that cannot be written there is silence. Silence is the correct failure mode; a phone
   that buzzes every five minutes teaches its owner to ignore the channel.

If you are debugging this unit, read the log before the code: each line carries the worker's
answer, including `stored` and the Telegram message id when one was sent.
