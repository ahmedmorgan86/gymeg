#!/bin/bash
# Post this box's disk and memory to the edge watchdog every five minutes.
# The key lives in /etc/gymeg/host-report.key (root only) and is never printed.
set -uo pipefail
URL="https://gymeg-watchdog.ahmed-morgan2009.workers.dev/__host-report"
KEYFILE=/etc/gymeg/host-report.key
LOG=/var/log/gymeg-host-report.log
log() { echo "[$(date -u +%FT%TZ)] $*" >> "$LOG"; }

read -r disk_pct disk_free_gb <<<"$(df -P / | awk 'NR==2 {gsub("%","",$5); printf "%s %.1f", $5, $4/1048576}')"
read -r mem_total mem_avail <<<"$(awk '/^MemTotal:/{t=$2} /^MemAvailable:/{a=$2} END{print t, a}' /proc/meminfo)"
mem_pct=$(awk -v t="$mem_total" -v a="$mem_avail" 'BEGIN{ if (t>0) printf "%.1f", (t-a)*100/t; else print 0 }')
load1=$(cut -d' ' -f1 /proc/loadavg)
uptime_s=$(cut -d. -f1 /proc/uptime)
body=$(printf '{"disk_pct":%s,"disk_free_gb":%s,"mem_pct":%s,"load1":%s,"uptime_s":%s}' "$disk_pct" "$disk_free_gb" "$mem_pct" "$load1" "$uptime_s")
key=$(cat "$KEYFILE" 2>/dev/null)
[ -n "$key" ] || { log "no key at $KEYFILE"; exit 1; }
out=$(curl -sS --max-time 20 -w '\n%{http_code}' -X POST "$URL" -H "Authorization: Bearer $key" -H 'content-type: application/json' -d "$body" 2>&1)
code=$(printf '%s' "$out" | tail -1); resp=$(printf '%s' "$out" | head -n -1)
if [ "$code" = "200" ]; then log "reported disk=${disk_pct}% free=${disk_free_gb}G mem=${mem_pct}% load=${load1} -> $resp"; else log "report failed http=$code body=$resp"; fi
tail -n 2000 "$LOG" > "$LOG.tmp" 2>/dev/null && mv "$LOG.tmp" "$LOG"
exit 0
