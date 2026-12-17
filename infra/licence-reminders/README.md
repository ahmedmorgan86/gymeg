# Licence reminders: a daily timer on the box

The daily licence-expiry reminders (7, 3 and 1 day before a paid licence ends) are fired from
this box, not from GitHub Actions.

## Why it is here and not in Actions

The workflow that used to do it called `https://gymeg.vercel.app/api/cron/licence-reminders`,
the frozen host, which answers **200 with its maintenance page**. The route never ran and the job
reported success, so no reminder was sent for any club from the cutover until 17 Dec 2026. When
the target was corrected to `gymeg.com`, a dispatch answered `403 {"error":"forbidden"}`: the
repository secret `GYMEG_CRON_TOKEN` and the app's `CRON_SECRET` disagree, and nothing in Actions
can be made to agree with the box without copying a secret into a repository setting.

The secret is already here, in the same `runtime.env` the app reads. So the schedule lives here
too, and the workflow keeps only `workflow_dispatch` for a manual run. Two schedulers would send a
reminder twice; the claim table in `gymos.licence_reminders` would hide that rather than show it.

## What is here

- `gymeg-licence-reminders.sh` - reads `CRON_SECRET` from `/opt/gymeg-app/runtime.env`, calls the
  route, and requires the route's own summary (`checked`, `due`, `sent` and the `ended` block) in
  the answer. A page, an empty body or any other shape fails the run and is logged.
- `gymeg-licence-reminders.service` - oneshot, runs the script.
- `gymeg-licence-reminders.timer` - daily at 06:15 UTC, the time the workflow used to run, with
  `Persistent=true` so a box that was off at 06:15 runs it once on the next boot rather than
  skipping the day.

## Install on a fresh box

```bash
sudo install -m 755 gymeg-licence-reminders.sh /usr/local/bin/gymeg-licence-reminders.sh
sudo install -m 644 gymeg-licence-reminders.service /etc/systemd/system/
sudo install -m 644 gymeg-licence-reminders.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymeg-licence-reminders.timer
```

Run it once by hand and read the log:

```bash
sudo systemctl start gymeg-licence-reminders.service
sudo tail -5 /var/log/gymeg-licence-reminders.log
```

A good line looks like:

```
[2026-12-18T06:15:03Z] ok checked=3 due=1 sent=1 ended_due=0 ended_sent=0
```

A line that starts `failed http=403` means the `CRON_SECRET` in `runtime.env` is not the one the
route accepts: that is a configuration problem to fix, not a run to retry. `failed body=NOT-JSON`
means something answered instead of the route - the maintenance-page failure this unit exists to
make impossible to miss.

## Debugging

Read the log before the code. Each line carries either the route's counts or the status and the
first 300 characters of whatever answered. `journalctl -u gymeg-licence-reminders.service -n 20`
shows the same run from systemd's side.
