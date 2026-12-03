#!/bin/bash
# Daily WhatsApp automation job.
# Primary runner: the Vercel cron (vercel.json: 0 20 * * * UTC).
# Fallback runner: this VM. It used to skip whenever gymeg.com answered, which
# meant a Vercel cron that never fired looked exactly like a job with nothing to
# do. It now skips only when the job left a recent execution trace, and otherwise
# takes over through the local mirror.
#
# Install: /usr/local/bin/gymeg-whatsapp-cron.sh, cron: 0 20 * * * root
# Tunables: HB_MAX_AGE (seconds, default 3600), GRACE_SECONDS (default 240),
#           GRACE_TRIES (default 3).
set -u
LOG=/var/log/gymeg-whatsapp-cron.log
NAME=whatsapp
SITE=${SITE:-https://gymeg.com}
MIRROR=${MIRROR:-http://127.0.0.1:3200}
HB_MAX_AGE=${HB_MAX_AGE:-3600}
GRACE_SECONDS=${GRACE_SECONDS:-240}
GRACE_TRIES=${GRACE_TRIES:-3}
TOKEN_FILE=${TOKEN_FILE:-/etc/gymeg/whatsapp-cron.token}

log(){ echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

# Age of the newest finished run in seconds, or empty when there is no trace.
heartbeat_age(){
  curl -s -m 10 "$1/api/cron/heartbeat?name=$NAME" \
    | sed -n 's/.*"age_seconds":\([0-9][0-9]*\).*/\1/p'
}

run_job(){
  local tok body code
  if [ ! -r "$TOKEN_FILE" ]; then
    log "cannot run via $1: missing $TOKEN_FILE"
    return 1
  fi
  tok=$(cat "$TOKEN_FILE")
  body=$(mktemp)
  code=$(curl -s -m 90 -o "$body" -w "%{http_code}" \
    -H "Authorization: Bearer $tok" "$1/api/cron/whatsapp?source=vm")
  log "ran via $1 http=$code body=$(cat "$body")"
  rm -f "$body"
}

served=$(curl -s -m 12 -o /dev/null -D - "$SITE/api/health" | tr -d '\r' \
  | awk -F': ' 'tolower($1)=="x-served-by"{print $2}')

if [ "$served" = "mirror" ]; then
  log "vercel not serving (x-served-by=mirror); running locally"
  run_job "$MIRROR"
  exit $?
fi

age=$(heartbeat_age "$SITE")
for _ in $(seq 1 "$GRACE_TRIES"); do
  if [ -n "${age:-}" ] && [ "$age" -le "$HB_MAX_AGE" ]; then
    log "skipped: fresh heartbeat ${age}s (vercel ran it, x-served-by=${served:-none})"
    exit 0
  fi
  sleep "$GRACE_SECONDS"
  age=$(heartbeat_age "$SITE")
done

if [ -n "${age:-}" ] && [ "$age" -le "$HB_MAX_AGE" ]; then
  log "skipped: fresh heartbeat ${age}s after grace (x-served-by=${served:-none})"
  exit 0
fi

log "no execution trace after grace (age=${age:-none}, x-served-by=${served:-none}); running locally"
run_job "$MIRROR"
