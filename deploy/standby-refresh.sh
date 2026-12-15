#!/usr/bin/env bash
# Keep the standby VM on origin/main.
#
# Runs from a systemd timer. Builds the new commit in its own release directory and
# only then repoints the container, so a failed build never touches what is serving.
# A release that fails to build is marked .failed and skipped on later runs.
#
# It also guards the WhatsApp stack. The app is not the only thing on this box: the
# bridge and its worker are separate containers defined in
# infra/wppconnect/docker-compose.yml, and nothing here applies that file on a schedule,
# so a bridge that exits stays down while the worker keeps ticking. The guard runs on
# every tick, including the up-to-date path, and does the smallest thing that can bring
# the bridge back. It never touches the app container and never recreates anything.
set -uo pipefail

ROOT=/opt/gymeg-app
SRC=$ROOT/src
REL=$ROOT/releases
LOG=$ROOT/refresh.log
CONTAINER=gymeg-app-standby
BRANCH=main
IMAGE=node:24-bookworm-slim

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >>"$LOG"; }

# systemd starts this without a login environment, and the repo belongs to ubuntu.
export HOME=${HOME:-/root}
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

# --- WhatsApp stack guard -------------------------------------------------------
# Two independent things can be wrong and they need different actions: a container that
# is not running (start it), and a container that is running with a dead session (restart
# it, but not in a loop on a busy server, and stop entirely when only a QR scan can help).
GUARD_STATE=$ROOT/container-guard.state
WPP_CONTAINER=gymeg-wppconnect
WORKER_CONTAINER=gymeg-wpp-worker
CRON_TOKEN_FILE=${CRON_TOKEN_FILE:-/etc/gymeg/whatsapp-cron.token}
SESSION_STALE_MIN=20
GUARD_COOLDOWN_MIN=30
GUARD_MAX_PER_HOUR=3
# Waits are tunable so the guard can be exercised without sleeping for real.
GUARD_START_WAIT=${GUARD_START_WAIT:-5}
GUARD_RESTART_WAIT=${GUARD_RESTART_WAIT:-20}

container_state() { docker inspect --format '{{.State.Status}}' "$1" 2>/dev/null || printf 'missing\n'; }

# Newest session age across clubs in minutes, or empty when the app cannot say.
session_age_minutes() {
  [ -r "$CRON_TOKEN_FILE" ] || return 0
  curl -fsS -m 10 -H "Authorization: Bearer $(cat "$CRON_TOKEN_FILE")" \
    http://127.0.0.1:3200/api/cron/whatsapp-health 2>/dev/null \
    | grep -o '"session_age_minutes":"[0-9]*"' | sed 's/[^0-9]//g' | sort -n | tail -1
}

guard_history() { [ -f "$GUARD_STATE" ] && grep -E '^[0-9]+$' "$GUARD_STATE" || true; }

guard_restarts_last_hour() {
  local now=$1 n=0 t
  for t in $(guard_history); do [ $((now - t)) -lt 3600 ] && n=$((n + 1)); done
  printf '%s\n' "$n"
}

guard_record_restart() {
  local now=$1 t
  {
    for t in $(guard_history); do [ $((now - t)) -lt 3600 ] && printf '%s\n' "$t"; done
    printf '%s\n' "$now"
  } >"$GUARD_STATE.tmp"
  mv "$GUARD_STATE.tmp" "$GUARD_STATE"
}

guard_pass() {
  local failed=0 name state age now last n
  now=$(date +%s)
  for name in "$WPP_CONTAINER" "$WORKER_CONTAINER"; do
    state=$(container_state "$name")
    case "$state" in
      running) log "guard: $name running" ;;
      restarting) log "guard: $name restarting, leaving it to its own policy" ;;
      missing) log "guard: $name MISSING on this box"; failed=1 ;;
      exited|created|dead|paused)
        log "guard: $name $state -> docker start"
        if docker start "$name" >/dev/null 2>&1; then
          sleep "$GUARD_START_WAIT"
          log "guard: $name now $(container_state "$name")"
        else
          log "guard: $name start failed"; failed=1
        fi
        ;;
      *) log "guard: $name unexpected state '$state'"; failed=1 ;;
    esac
  done

  if [ "$(container_state "$WPP_CONTAINER")" != running ]; then
    log "guard: bridge is not running, session check skipped"
    return 1
  fi

  age=$(session_age_minutes)
  if [ -z "$age" ]; then
    log "guard: session age unavailable (no $CRON_TOKEN_FILE or health failed), not acting"
    return "$failed"
  fi
  if [ "$age" -le "$SESSION_STALE_MIN" ]; then
    log "guard: session age ${age}m, healthy"
    rm -f "$GUARD_STATE.qr" "$GUARD_STATE"
    return "$failed"
  fi
  if [ -f "$GUARD_STATE.qr" ]; then
    log "guard: session age ${age}m after an earlier restart, needs QR pairing; not restarting again"
    return 1
  fi
  n=$(guard_restarts_last_hour "$now")
  last=$(guard_history | sort -n | tail -1)
  if [ "$n" -ge "$GUARD_MAX_PER_HOUR" ]; then
    touch "$GUARD_STATE.qr"
    log "guard: session age ${age}m after $n restarts this hour; giving up and marking needs QR"
    return 1
  fi
  if [ -n "${last:-}" ] && [ $((now - last)) -lt $((GUARD_COOLDOWN_MIN * 60)) ]; then
    log "guard: session age ${age}m, last restart $(( (now - last) / 60 ))m ago, inside the ${GUARD_COOLDOWN_MIN}m cooldown"
    return 1
  fi
  log "guard: session age ${age}m -> docker restart $WPP_CONTAINER (restart $((n + 1)) of $GUARD_MAX_PER_HOUR this hour)"
  guard_record_restart "$now"
  if ! docker restart "$WPP_CONTAINER" >/dev/null 2>&1; then
    log "guard: docker restart $WPP_CONTAINER failed"
    return 1
  fi
  sleep "$GUARD_RESTART_WAIT"
  log "guard: after restart, session age $(session_age_minutes)m; the next tick judges whether it came back"
  return "$failed"
}

GUARD_STATUS=0
guard_pass || GUARD_STATUS=1

mkdir -p "$REL"
cd "$SRC" || { log "missing $SRC"; exit 1; }
git fetch origin "$BRANCH" -q 2>>"$LOG" || { log "fetch failed"; exit 1; }
SHA=$(git rev-parse "origin/$BRANCH")
PREV=$(running_sha)

if [ "$PREV" = "$SHA" ]; then
  log "up to date $SHA"
  exit "$GUARD_STATUS"
fi
if [ -f "$REL/$SHA/.failed" ]; then
  log "skip $SHA: an earlier build of this commit failed"
  exit "$GUARD_STATUS"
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

exit "$GUARD_STATUS"
