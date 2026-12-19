# Licence reminders: the daily cron call, from the box

The app sends a club's owner and managers one push when a paid licence has 7, 3 or 1 day
left, and one message to the platform owner when a subscription has actually ended. Both
live in `GET /api/cron/licence-reminders`. Something has to call it once a day.

## Why this is on the box and not in GitHub Actions

It used to be a workflow (`.github/workflows/licence-reminders.yml`, `15 6 * * *`). That
workflow posted to the frozen Vercel host, where a maintenance page answers 200, so it
reported success while calling nothing. When it was pointed at the standby it got 403: it
authenticates with the repository secret `GYMEG_CRON_TOKEN`, and that value no longer
matches the app's `CRON_SECRET`.

Two copies of one secret is the defect, not the symptom. The app's `CRON_SECRET` already
lives on this box in `/opt/gymeg-app/runtime.env`, so the schedule moves to the box and
there is only ever one copy. The workflow is no longer scheduled; do not put it back.

## What is here

- `gymeg-licence-reminders.sh` — reads `CRON_SECRET` from `/opt/gymeg-app/runtime.env`,
  calls the route with it, and appends the status and the response body to
  `/var/log/gymeg-licence-reminders.log`. Trims that log to the last 2000 lines.
- `gymeg-licence-reminders.service` — oneshot, runs the script.
- `gymeg-licence-reminders.timer` — daily at 06:15 UTC, the time the workflow used,
  `Persistent=true` so a missed run happens after boot rather than being skipped.

## Install

```bash
sudo install -m 755 gymeg-licence-reminders.sh /usr/local/bin/gymeg-licence-reminders.sh
sudo install -m 644 gymeg-licence-reminders.service /etc/systemd/system/
sudo install -m 644 gymeg-licence-reminders.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymeg-licence-reminders.timer
```

Run it once by hand before enabling the timer, and read the log line it writes:

```bash
sudo systemctl start gymeg-licence-reminders.service
sudo tail -2 /var/log/gymeg-licence-reminders.log
```

A good line ends in the route's own JSON: `{"today":"...","checked":N,"due":0,"already":0,
"sent":0,...,"ended":{...}}`.

## What counts as success, and what does not

The script exits 0 only when the response is 200 **and** the body contains the route's
`"checked"` counter. That second condition is the point: a maintenance page, a proxy error
page or an empty body can all arrive as HTTP 200, and treating those as success is exactly
how the old workflow reported health for weeks while doing nothing. Anything else is logged
with the body and exits non-zero, so `systemctl --failed` and the log both show it.

The common failures and what they mean:

- `http=403 {"error":"forbidden"}` — `CRON_SECRET` in `runtime.env` is not the one the app
  is running with. That means the container was built or started with a different value;
  check `runtime.env` before touching anything else.
- `http=500` with an empty body — the route threw. Read
  `docker logs gymeg-app-standby --since 10m`: the app logs the Postgres error with its code
  and position. On 17 Dec 2026 this was `operator does not exist: uuid = text` in the
  end-of-subscription query.
- `http=200` but not the cron's answer — something in front of the app answered instead.

## What the route does

For each active monthly, annual or trial licence whose end date is 7, 3 or 1 day away, it
pushes one message to the club's staff. A step is claimed in `gymos.licence_reminders` only
after a send actually reached a device, so a club that cannot be reached keeps its reminder
for the next run and a second run the same day does not notify anyone twice. Separately, it
tells the platform owner once when a subscription has actually ended, claimed in
`gymos.subscription_end_alerts` by club and end date.

Running it twice in a day is safe by design. That is what makes the timer harmless to
re-run, and what makes a manual call a legitimate way to test it.
