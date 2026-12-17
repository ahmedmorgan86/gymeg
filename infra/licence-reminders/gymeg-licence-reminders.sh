#!/bin/bash
# Call the app's daily licence-reminder cron once, from the box.
# The token is the app's own CRON_SECRET, read from runtime.env; it is never printed.
# A 200 with a page instead of JSON is a failure here, not a success: that is exactly how
# the Vercel workflow spent weeks reporting success against a maintenance page.
set -uo pipefail
URL="https://gymeg.com/api/cron/licence-reminders"
ENVFILE=/opt/gymeg-app/runtime.env
LOG=/var/log/gymeg-licence-reminders.log
log() { echo "[$(date -u +%FT%TZ)] $*" >> "$LOG"; }

secret=$(sed -n 's/^CRON_SECRET=//p' "$ENVFILE" 2>/dev/null | head -1 | tr -d '"'"'"'\r')
[ -n "$secret" ] || { log "no CRON_SECRET in $ENVFILE"; exit 1; }

out=$(curl -sS --max-time 90 -w '\n%{http_code}' -H "Authorization: Bearer $secret" "$URL" 2>&1)
code=$(printf '%s' "$out" | tail -1)
body=$(printf '%s' "$out" | head -n -1)

if [ "$code" != "200" ]; then
  log "failed http=$code body=$(printf '%s' "$body" | head -c 600)"
  exit 1
fi
# The route answers JSON with these counters. A maintenance page, a proxy error page or an
# empty body can all arrive as 200; none of them is the cron having run.
case "$body" in
  *'"checked"'*) log "ok http=200 body=$(printf '%s' "$body" | head -c 600)" ;;
  *) log "failed http=200 but not the cron's answer: body=$(printf '%s' "$body" | head -c 600)"; exit 1 ;;
esac

tail -n 2000 "$LOG" > "$LOG.tmp" 2>/dev/null && mv "$LOG.tmp" "$LOG"
exit 0
