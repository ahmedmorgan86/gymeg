#!/bin/bash
# Fire the daily licence-reminder route with the secret the app itself uses.
#
# It runs on the box rather than in GitHub Actions for one reason: the secret is already here, in
# the same runtime.env the app reads, so there is nothing to copy into a repository setting and
# nothing that can drift out of step with the app. The workflow that used to schedule this called
# the frozen Vercel host, which answered 200 with a maintenance page, so the job reported success
# while no reminder was ever sent.
set -uo pipefail
URL="https://gymeg.com/api/cron/licence-reminders"
ENVFILE=${ENVFILE:-/opt/gymeg-app/runtime.env}
LOG=/var/log/gymeg-licence-reminders.log
log() { echo "[$(date -u +%FT%TZ)] $*" >> "$LOG"; }

secret=$(grep -m1 -E '^CRON_SECRET=' "$ENVFILE" 2>/dev/null | cut -d= -f2-)
[ -n "$secret" ] || { log "no CRON_SECRET in $ENVFILE"; exit 1; }

out=$(curl -sS --max-time 90 -w '\n%{http_code}' -H "Authorization: Bearer $secret" "$URL" 2>&1)
code=$(printf '%s' "$out" | tail -1)
body=$(printf '%s' "$out" | head -n -1)

# A 200 is not success by itself. The route answers with its own counts; anything else - a page,
# an empty body, a different shape - is a failure here rather than a green line in a log.
if [ "$code" != "200" ]; then
  log "failed http=$code body=$(printf '%s' "$body" | head -c 300)"
  exit 1
fi
summary=$(printf '%s' "$body" | node -e '
  let raw = "";
  process.stdin.on("data", (chunk) => { raw += chunk; });
  process.stdin.on("end", () => {
    let body;
    try { body = JSON.parse(raw); } catch { console.log("NOT-JSON " + raw.slice(0, 120)); process.exit(0); }
    const counts = body && typeof body.checked === "number" && typeof body.due === "number" && typeof body.sent === "number";
    const ended = body && body.ended && typeof body.ended.due === "number";
    if (!counts || !ended) { console.log("NOT-SUMMARY " + JSON.stringify(body).slice(0, 120)); return; }
    console.log(`checked=${body.checked} due=${body.due} sent=${body.sent} ended_due=${body.ended.due} ended_sent=${body.ended.sent}`);
  });
')
case "$summary" in
  NOT-*) log "failed body=$summary"; exit 1 ;;
  *) log "ok $summary" ;;
esac
tail -n 2000 "$LOG" > "$LOG.tmp" 2>/dev/null && mv "$LOG.tmp" "$LOG"
exit 0
