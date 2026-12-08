#!/bin/bash
# Render the member login screen locally and shoot it at phone widths.
cd /tmp/g4 || exit 1
rm -f /tmp/dev.log
npx next dev -p 3100 > /tmp/dev.log 2>&1 &
DEV=$!
ready=0
for i in $(seq 1 40); do
  sleep 3
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 5 http://127.0.0.1:3100/member || true)
  echo "poll $i -> $code"
  if [ "$code" = "200" ]; then ready=1; break; fi
done
if [ "$ready" != "1" ]; then
  echo "dev server did not answer"; tail -20 /tmp/dev.log; kill $DEV 2>/dev/null; exit 1
fi
shoot() {
  google-chrome --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
    --window-size=$2 --screenshot=/downloads/$1 --virtual-time-budget=9000 \
    "http://127.0.0.1:3100/member" > /dev/null 2>&1
  echo "shot $1 $(ls -la /downloads/$1 2>/dev/null | awk '{print $5}')"
}
shoot member-login-390-local.png 390,844
shoot member-login-320-local.png 320,700
kill $DEV 2>/dev/null
wait $DEV 2>/dev/null
echo done
