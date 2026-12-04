# Uptime watch and owner alerts

Two checks watch the site. Both alert the owner's own phone only.

1. `.github/workflows/uptime.yml` runs every 15 minutes from GitHub and calls
   `https://gymeg.vercel.app/api/health`. It fails on a non-200 answer or a
   response slower than 5 seconds, and then posts to `/api/internal/uptime-alert`
   with the repository secret `GYMEG_CRON_TOKEN`.
2. `uptime-watch.mjs` runs on the WhatsApp host every 5 minutes. It covers the
   case where the site cannot answer at all, because it sends through the local
   WPPConnect session instead of the site. Two bad checks in a row (down or
   slower than 5 seconds) send one message; repeats wait 30 minutes; a single
   "back up" message follows recovery.

Both paths are limited to the owner's number `201097905455`, fixed in code, and
both are throttled, so an outage cannot turn into a stream of messages.

## Server-side alert route

`POST /api/internal/uptime-alert` with `Authorization: Bearer $CRON_SECRET` and a
JSON body `{"state":"down"|"slow","seconds":12.4}`. It queues one message in the
club's WhatsApp outbox through the one connected session and wakes the worker.
The same 30-minute window is enforced by the outbox unique key, so repeated
calls answer `{"sent":false,"reason":"throttled"}` instead of queueing again.

## Installing the host watcher

```sh
sudo mkdir -p /opt/gymeg-uptime /var/lib/gymeg-uptime
sudo cp uptime-watch.mjs /opt/gymeg-uptime/
sudo tee /etc/gymeg-uptime.env >/dev/null <<'ENV'
WPP_URL=http://127.0.0.1:21465
WPP_SECRET_KEY=<same value as the wppconnect compose secret>
WPP_SESSION=<linked session name, for example gym_29e5da4736b8a5f936c60e21>
UPTIME_ALERT_PHONE=201097905455
ENV
sudo chmod 600 /etc/gymeg-uptime.env
sudo cp gymeg-uptime.service gymeg-uptime.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymeg-uptime.timer
```

Run it once by hand to see the log line: `sudo systemctl start gymeg-uptime.service`.
