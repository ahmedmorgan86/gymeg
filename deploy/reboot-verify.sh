#!/usr/bin/env bash
# Does this box come back after a reboot on its own?
#
# Run it on the box, before and after a reboot. Every line prints PASS or FAIL, and
# the script exits non-zero if anything would not come back. Nothing here changes
# state: it only reads. Fixes are in deploy/reboot-hardening.md next to each item.
set -uo pipefail
fails=0
ok()   { printf 'PASS  %s\n' "$*"; }
bad()  { printf 'FAIL  %s\n' "$*"; fails=$((fails+1)); }
check() { if eval "$2" >/dev/null 2>&1; then ok "$1"; else bad "$1"; fi; }

echo "== docker itself"
check "docker service is enabled at boot" "systemctl is-enabled --quiet docker"
check "docker daemon is running" "systemctl is-active --quiet docker"

echo "== containers that must come back"
for c in gymeg-app-standby gymeg-caddy; do
  if docker inspect "$c" >/dev/null 2>&1; then
    pol=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$c")
    case "$pol" in
      always|unless-stopped) ok "$c restart policy is $pol" ;;
      *) bad "$c restart policy is '$pol' (set --restart unless-stopped)" ;;
    esac
    st=$(docker inspect -f '{{.State.Status}}' "$c")
    [ "$st" = running ] && ok "$c is running" || bad "$c is $st"
  else
    bad "$c does not exist on this host"
  fi
done

echo "== the database, which is the thing that must never come back empty"
if command -v pg_isready >/dev/null 2>&1; then
  check "postgres answers pg_isready" "pg_isready -q"
else
  echo "SKIP  pg_isready is not installed here; check the database service by hand"
fi
if docker ps -a --format '{{.Names}}' | grep -qiE 'postgres|supabase'; then
  name=$(docker ps -a --format '{{.Names}}' | grep -iE 'postgres|supabase' | head -1)
  pol=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$name")
  case "$pol" in
    always|unless-stopped) ok "$name (database) restart policy is $pol" ;;
    *) bad "$name (database) restart policy is '$pol'" ;;
  esac
fi
if systemctl list-unit-files 'postgresql*' --no-legend 2>/dev/null | grep -q postgresql; then
  check "postgresql system service is enabled" "systemctl is-enabled --quiet postgresql"
fi

echo "== the refresh timer that keeps the app on origin/main"
check "standby-refresh.timer is enabled" "systemctl is-enabled --quiet standby-refresh.timer"
check "standby-refresh.timer is active" "systemctl is-active --quiet standby-refresh.timer"
check "standby-refresh.timer starts 3 minutes after boot" "systemctl cat standby-refresh.timer | grep -q 'OnBootSec=3min'"

echo "== the WhatsApp worker (VM1)"
if [ -f /opt/gymeg-app/whatsapp-cron.sh ] || crontab -l 2>/dev/null | grep -q gymeg-whatsapp-cron; then
  check "whatsapp cron is installed" "crontab -l | grep -q gymeg-whatsapp-cron"
  check "the cron file is present" "test -s /opt/gymeg-app/whatsapp-cron.sh"
else
  echo "SKIP  no whatsapp cron on this host"
fi

echo
if [ "$fails" -eq 0 ]; then echo "all checks passed"; else echo "$fails check(s) failed"; fi
exit $([ "$fails" -eq 0 ] && echo 0 || echo 1)
