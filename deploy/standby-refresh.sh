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

mkdir -p "$REL"
cd "$SRC" || { log "missing $SRC"; exit 1; }
git fetch origin "$BRANCH" -q 2>>"$LOG" || { log "fetch failed"; exit 1; }
SHA=$(git rev-parse "origin/$BRANCH")
PREV=$(running_sha)

if [ "$PREV" = "$SHA" ]; then
  log "up to date $SHA"
  exit 0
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
