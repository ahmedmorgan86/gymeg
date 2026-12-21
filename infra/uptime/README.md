# Uptime watch and owner alerts

Two checks watch the site. Both alert the owner's own phone only.

1. `.github/workflows/uptime.yml` runs every 15 minutes from GitHub and calls
   `https://gymeg.vercel.app/api/health`. It fails on a non-200 answer or a
   response slower than 5 seconds, and then posts to `/api/internal/uptime-alert`
   with the repository secret `GYMEG_CRON_TOKEN`.
2. `uptime-watch.mjs` runs on the WhatsApp host every 5 minutes. It covers the
   case where the site cannot answer at all, because it sends through the local
   WPPConnect session instead of the site. It checks five real pages -
   `/api/health`, `/`, `/sign-in`, `/downloads` and `/guides/windows` - because a
   monitor watching one endpoint cannot see an origin that is half up: on 16 Dec
   five paths answered 502 for a couple of minutes while `/api/health` stayed 200.
   A page below 400 is up; a redirect counts as up. Two bad checks in a row (a page
   failing, or the slowest page slower than 5 seconds) send one message naming the
   failing paths; repeats wait 30 minutes; a single "back up" message follows
   recovery.

Both paths are limited to the owner's number `201097905455`, fixed in code, and
both are throttled, so an outage cannot turn into a stream of messages.

## Server-side alert route

`POST /api/internal/uptime-alert` with `Authorization: Bearer $CRON_SECRET` and a
JSON body `{"state":"down"|"slow","seconds":12.4}`. It queues one message in the
club's WhatsApp outbox through the one connected session and wakes the worker.
The same 30-minute window is enforced by the outbox unique key, so repeated
calls answer `{"sent":false,"reason":"throttled"}` instead of queueing again.

## Installing the host watcher

The WhatsApp host (Oracle VM1) has no Node. The watcher runs inside the
`gymeg-wpp-worker` container, which has Node 22 and reaches WPPConnect on the same
Docker network. `gymeg-uptime-run.sh` reads the WPPConnect secret from the running
`gymeg-wppconnect` container at each run into a temporary 600 file and deletes it
afterwards, so no secret is stored. Edit the session name and phone in the script
if they change. The state file lives in the container's /tmp; losing it only
resets the two-bad-checks counter.

```sh
sudo mkdir -p /opt/gymeg-uptime
sudo cp uptime-watch.mjs /opt/gymeg-uptime/
sudo install -m 755 gymeg-uptime-run.sh /usr/local/bin/
sudo cp gymeg-uptime.service gymeg-uptime.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gymeg-uptime.timer
```

Run it once by hand to see the log line: `sudo systemctl start gymeg-uptime.service`
then `journalctl -u gymeg-uptime.service -n 5`.

## Testing the site alert

Run the "Uptime check" workflow by hand with `test` set to true. It sends one
test message to the owner number through the site route, which proves the whole
alert path without an outage. Repeat runs within 5 minutes answer throttled.
