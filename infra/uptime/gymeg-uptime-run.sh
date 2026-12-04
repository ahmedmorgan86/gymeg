#!/bin/bash
# Runs the uptime watcher inside the wpp-worker container (it has node and reaches wppconnect).
# The WPPConnect secret is read from the running wppconnect container at run time and never stored.
set -euo pipefail
E=$(mktemp /run/gymeg-uptime.XXXXXX); chmod 600 "$E"; trap 'rm -f "$E"' EXIT
{
 echo "WPP_SECRET_KEY=$(docker inspect gymeg-wppconnect --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^SECRET_KEY=//p')"
 echo "WPP_URL=http://gymeg-wppconnect:21465"
 echo "WPP_SESSION=gym_29e5da4736b8a5f936c60e21"
 echo "UPTIME_ALERT_PHONE=201097905455"
 echo "UPTIME_STATE=/tmp/gymeg-uptime-state.json"
} > "$E"
docker exec -i --env-file "$E" gymeg-wpp-worker node --input-type=module - < /opt/gymeg-uptime/uptime-watch.mjs
