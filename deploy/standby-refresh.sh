#!/usr/bin/env bash
# Keep the standby VM on origin/main.
#
# Runs from a systemd timer. Builds the new commit in its own release directory and
# only then repoints the container, so a failed build never touches what is serving.
# A release that fails to build is marked .failed and skipped on later runs.
set -uo pipefail

ROOT=/opt/gymeg-app
SRC=$ROOT/src
REL=$ROOT/releases
LOG=$ROOT/refresh.log
CONTAINER=gymeg-app-standby
BRANCH=main
IMAGE=node:24-bookworm-slim

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG"; }

# A run that was turned away left a marker; if main moved while this run was busy,
# go round once more before exiting. One extra pass only, so a busy main cannot
# turn this into a build loop.
maybe_rerun() {
  [ -f "$ROOT/refresh.pending" ] || return 0
  [ "${REFRESH_QUEUED_RUN:-0}" = "1" ] && return 0
  rm -f "$ROOT/refresh.pending"
  log "main moved while the last run was busy, running one more pass"
  exec 9>&-
  REFRESH_QUEUED_RUN=1 exec "$0"
}

# systemd starts this without a login environment, and the repo belongs to ubuntu.
export HOME=${HOME:-/root}
# One build at a time: the timer and the push hook can fire together, and two
# builds over the same release directory would corrupt it. A second caller
# exits immediately and leaves the running release alone.
exec 9>/run/standby-refresh.lock 2>/dev/null || exec 9>"$ROOT/refresh.lock"
if ! flock -n 9; then
  # Leave a marker so the run that holds the lock starts one more pass when it
  # finishes. A push that lands mid-build is otherwise dropped and waits for the
  # next push, which is how the served commit drifted 20-30 minutes behind main.
  printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$ROOT/refresh.pending" 2>/dev/null || true
  log "another refresh is already running, queued one more run"
  exit 0
fi

# --- WhatsApp stack watch -------------------------------------------------------
# This script never restarts and never re-pairs the WhatsApp bridge. A restart cannot
# repair a dead session (that needs a QR scan from the owner) and it can cost the
# session, so the only automatic thing done here is telling a human, on the same
# Telegram channel as the watchdog. The bridge and its worker are separate containers
# defined in infra/wppconnect/docker-compose.yml; this watch only reports on them.
WPP_CONTAINER=gymeg-wppconnect
WORKER_CONTAINER=gymeg-wpp-worker
SESSION_STALE_MIN=${SESSION_STALE_MIN:-20}
WA_ALERT_STATE=$ROOT/wa-alert.state
WA_ALERT_COOLDOWN_MIN=${WA_ALERT_COOLDOWN_MIN:-60}

container_state() { docker inspect --format '{{.State.Status}}' "$1" 2>/dev/null || printf 'missing\n'; }

telegram_send() {
  local token chat
  if [ "${WA_ALERT_DRY_RUN:-0}" = "1" ]; then
    log "wa-watch: DRY RUN, would send: $(printf '%s' "$1" | tr '\n' '|')"
    return 0
  fi
  token=$(grep -m1 -E '^TELEGRAM_BOT_TOKEN=' "$ROOT/runtime.env" 2>/dev/null | cut -d= -f2-)
  chat=$(grep -m1 -E '^TELEGRAM_CHAT_ID=' "$ROOT/runtime.env" 2>/dev/null | cut -d= -f2-)
  if [ -z "$token" ] || [ -z "$chat" ]; then
    log "wa-watch: no Telegram credentials in runtime.env, alert not sent"
    return 1
  fi
  if curl -fsS -m 15 -o /dev/null -X POST "https://api.telegram.org/bot$token/sendMessage" \
      --data-urlencode "chat_id=$chat" --data-urlencode "text=$1" 2>/dev/null; then
    log "wa-watch: alert sent"
    return 0
  fi
  log "wa-watch: Telegram send failed"
  return 1
}

# One line per thing a human has to act on: a container that is not running, or a club
# whose WhatsApp session is not CONNECTED / is older than the stale threshold.
wa_problems() {
  local name state line
  for name in "$WPP_CONTAINER" "$WORKER_CONTAINER"; do
    state=$(container_state "$name")
    [ "$state" = running ] || printf '%s is %s\n' "$name" "$state"
  done
  # A branch that has never connected is not a fault: it is a second number nobody has
  # paired yet, and alerting on it every hour would train everyone to ignore the channel.
  # Only a session that was connected and then went stale or dropped is reported.
  docker exec gymeg-sb-db psql -U postgres -d gymeg -tA -F'|' -c "
    SELECT coalesce(nullif(t.name, ''), coalesce(t.storage_key, c.owner_id::text)), c.branch,
           coalesce(c.status,'none'),
           round(extract(epoch FROM (now() - c.last_connected_at)) / 60)::text,
           coalesce(nullif(c.last_error, ''), '-')
    FROM gymos.whatsapp_provider_connections c
    LEFT JOIN gymos.tenants t ON 'tenant:' || t.id::text = c.owner_id
    WHERE c.provider = 'wppconnect' AND c.last_connected_at IS NOT NULL
    ORDER BY 1, 2" 2>/dev/null \
  | while IFS='|' read -r club branch status age err; do
      [ -n "$club" ] || continue
      if [ "$status" != CONNECTED ] || { [ -n "$age" ] && [ "$age" -gt "$SESSION_STALE_MIN" ]; }; then
        printf 'club %s, branch %s: session %s, last connected %s minutes ago, last error: %s\n' \
          "$club" "$branch" "$status" "$age" "$err"
      fi
    done
}

# Alert once when the picture changes, at most once per cooldown while it stays broken,
# and once when it clears. Never silently: a quiet channel has to mean healthy.
wa_watch() {
  local problems now sig last_sig last_at
  problems=$(wa_problems)
  now=$(date +%s)
  if [ -z "$problems" ]; then
    if [ -f "$WA_ALERT_STATE" ]; then
      telegram_send "GymEG WhatsApp is healthy again: bridge and worker running, every club session CONNECTED." || true
      rm -f "$WA_ALERT_STATE"
    fi
    log "wa-watch: healthy"
    return 0
  fi
  sig=$(printf '%s' "$problems" | sha256sum | cut -c1-16)
  last_sig=""; last_at=0
  if [ -f "$WA_ALERT_STATE" ]; then
    last_sig=$(sed -n '1p' "$WA_ALERT_STATE" 2>/dev/null)
    last_at=$(sed -n '2p' "$WA_ALERT_STATE" 2>/dev/null)
    case "$last_at" in ''|*[!0-9]*) last_at=0 ;; esac
  fi
  if [ "$sig" = "$last_sig" ] && [ $((now - last_at)) -lt $((WA_ALERT_COOLDOWN_MIN * 60)) ]; then
    log "wa-watch: still broken, inside the ${WA_ALERT_COOLDOWN_MIN}m cooldown, not alerting again"
    return 1
  fi
  if telegram_send "GymEG WhatsApp needs a person. Nothing was restarted automatically.
$problems
A dead session needs a QR scan from the owner; a restart cannot repair it."; then
    [ "${WA_ALERT_DRY_RUN:-0}" = "1" ] || printf '%s\n%s\n' "$sig" "$now" > "$WA_ALERT_STATE"
  fi
  log "wa-watch: problems reported"
  return 1
}

WA_STATUS=0
wa_watch || WA_STATUS=1

# Refuse to deploy when the app would come up on the wrong database.
# The cutover config lives in runtime.cutover.env; runtime.env must point DATABASE_URL
# at the self-hosted database on this box. On 16 Dec a deploy recreated the container
# from the pre-cutover runtime.env and silently put production back on the old Supabase
# database; this check turns that into a loud refusal instead.
NEW_DB_MARKER=${NEW_DB_MARKER:-172.17.0.1:5433}
if ! grep -qE "^DATABASE_URL=.*${NEW_DB_MARKER}" "$ROOT/runtime.env" 2>/dev/null; then
  log "REFUSING to deploy: $ROOT/runtime.env does not point DATABASE_URL at $NEW_DB_MARKER - a deploy here would switch databases. Fix runtime.env from runtime.cutover.env first."
  exit 1
fi

DB_HOST=$(grep -E "^DATABASE_URL=" "$ROOT/runtime.env" 2>/dev/null | sed -E 's#.*@([^/]+)/.*#\1#')
log "promoting against database host ${DB_HOST:-unknown}"

git config --global --add safe.directory '*' >/dev/null 2>&1 || true

running_sha() {
  docker inspect "$CONTAINER" --format '{{range .Mounts}}{{.Source}}{{end}}' 2>/dev/null | sed 's|.*/||'
}

start_container() {
  local dir=$1 sha=$2
  docker rm -f "$CONTAINER" >/dev/null 2>&1
  docker run -d --name "$CONTAINER" --restart unless-stopped \
    -v "$dir:/app" -w /app -p 127.0.0.1:3200:3000 \
    --env-file "$ROOT/runtime.env" -e VERCEL_GIT_COMMIT_SHA="$sha" \
    "$IMAGE" node scripts/start-standalone.mjs >/dev/null
}

healthy() {
  local i
  for i in $(seq 1 20); do
    sleep 3
    curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3200/api/health && return 0
  done
  return 1
}

mkdir -p "$REL"
cd "$SRC" || { log "missing $SRC"; exit 1; }
git fetch origin "$BRANCH" -q 2>>"$LOG" || { log "fetch failed"; exit 1; }
SHA=$(git rev-parse "origin/$BRANCH")
PREV=$(running_sha)

if [ "$PREV" = "$SHA" ]; then
  # The sha can be current while runtime.env changed under it: docker restart
  # does not re-read --env-file, so a new key only reaches the app when the
  # container is recreated. Recreate when the env file is newer than the
  # container started, and leave the release untouched.
  if [ -n "$PREV" ] && [ -d "$REL/$PREV" ]; then
    env_epoch=$(stat -c %Y "$ROOT/runtime.env" 2>/dev/null || echo 0)
    start_epoch=$(date -d "$(docker inspect "$CONTAINER" --format "{{.State.StartedAt}}" 2>/dev/null)" +%s 2>/dev/null || echo 0)
    if [ "$env_epoch" -gt "$start_epoch" ]; then
      log "runtime.env newer than the container, recreating $PREV"
      if start_container "$REL/$PREV" "$PREV" && healthy; then
        log "recreated $PREV with the new runtime.env"
      else
        log "recreate on $PREV failed, leaving the previous container"
      fi
    fi
  fi
  log "up to date $SHA"
  maybe_rerun
  exit "$WA_STATUS"
fi
if [ -f "$REL/$SHA/.failed" ]; then
  log "skip $SHA: an earlier build of this commit failed"
  exit 0
fi

if [ ! -d "$REL/$SHA" ]; then
  git worktree add --force "$REL/$SHA" "$SHA" -q || { log "worktree failed for $SHA"; exit 1; }
fi

cd "$REL/$SHA" || exit 1
set -a
# shellcheck disable=SC1091
. "$ROOT/build.env"
set +a
if ! docker run --rm --cpus 2 --memory 8g --memory-swap 8g \
  -e NODE_OPTIONS=--max-old-space-size=6144 \
  -e VERCEL_GIT_COMMIT_SHA="$SHA" \
  --env-file "$ROOT/build.env" \
  -v "$REL/$SHA:/app" -w /app "$IMAGE" \
  sh -c "npm ci --no-audit --no-fund && npm run build" >>"$LOG" 2>&1; then
  touch "$REL/$SHA/.failed"
  log "build failed for $SHA, keeping $PREV"
  exit 1
fi

if ! "$ROOT/apply-migrations.sh" "$REL/$SHA"; then
  log "migrations refused for $SHA, keeping $PREV running and not promoting"
  exit 1
fi

start_container "$REL/$SHA" "$SHA"
if healthy; then
  log "deployed $SHA (was $PREV)"
else
  log "health check failed for $SHA, rolling back to $PREV"
  if [ -n "$PREV" ] && [ -d "$REL/$PREV" ]; then
    start_container "$REL/$PREV" "$PREV"
    healthy && log "rolled back to $PREV" || log "rollback to $PREV also unhealthy"
  fi
  exit 1
fi

# Keep the current release and one previous one.
cd "$SRC" || exit 1
ls -1dt "$REL"/*/ 2>/dev/null | tail -n +3 | while read -r old; do
  old=${old%/}
  [ "$(basename "$old")" = "$SHA" ] && continue
  git worktree remove --force "$old" 2>/dev/null || rm -rf "$old"
  log "pruned release $(basename "$old")"
done

maybe_rerun
exit "$WA_STATUS"
