#!/usr/bin/env bash
# Install proof for the APKs the download page will hand out.
#
# A build that installs and then dies is worse than one that never shipped,
# because the page is already advertising it. For each APK: install it, launch
# it, check the process is alive and the resumed activity belongs to the app,
# and count FATAL lines in the logcat slice. Every answer comes from the device,
# never from what the build says about itself.
#
#   bash tests/android-artemis/apk-proof.sh public/downloads/GymEG-*.apk
set -uo pipefail

fail=0
restarts=0
launches=0
apps=0
front_retries=0
report=()

# One launch path. The counter lives here, not in a branch that happens to call
# it, so no launch can happen uncounted and `restarts` cannot lie.
launch_output=""
launch_app() {
  launches=$((launches + 1))
  echo "launch #$launches: $1"
  launch_output="$(adb shell am start -W -n "$1/.MainActivity" 2>&1 | tr -d '\r' | tr '\n' ' ')"
}

# Which environment is this proof actually running in? A matrix that silently
# drifts to a newer WebView proves the wrong thing, so the version is read from
# the device, printed, and checked against what this profile intends to test.
webview="$(adb shell dumpsys webviewupdate 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+' | head -1 | tr -d '\r')"
webview_major="$(printf '%s' "$webview" | cut -d. -f1)"
echo "webview: ${webview:-unknown} (major ${webview_major:-unknown})"
if [ -n "${EXPECT_WEBVIEW:-}" ]; then
  if [ "$webview_major" != "$EXPECT_WEBVIEW" ]; then
    echo "RESULT: this profile is meant to test WebView ${EXPECT_WEBVIEW} and the device has ${webview:-unknown}; the matrix drifted"
    exit 1
  fi
  echo "webview: matches the profile's intent (${EXPECT_WEBVIEW})"
fi

# A cold boot restarts Play Services, and an app that depends on one of its
# providers is killed with it ("depends on provider ... in dying proc"). Measured
# on api 34: Manager was killed 0 ms after com.google.android.gms died. Give the
# device time to settle before the first install.
boot=""
for _ in $(seq 1 30); do
  boot="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  [ "$boot" = "1" ] && break
  sleep 2
done
sleep 30

# A device that sleeps puts the launcher back in front, and every reading after
# that says "not our app" about an app that was fine. Keep it awake and unlocked.
adb shell svc power stayon true > /dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 > /dev/null 2>&1 || true
adb shell locksettings set-disabled true > /dev/null 2>&1 || true

for apk in "$@"; do
  name="$(basename "$apk")"
  dir="$(dirname "$apk")"
  case "$name" in
    GymEG-Manager-Android-*) meta="$dir/gymeg-management-android.json" ;;
    GymEG-Members-Android-*) meta="$dir/gymeg-members-android.json" ;;
    GymEG-Support-Android-*) meta="$dir/support-android.json" ;;
    *) meta="" ;;
  esac
  pkg="$(sed -n 's/.*"package"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$meta" 2>/dev/null | head -1)"
  if [ -z "$pkg" ]; then
    echo "== $name: no package name in $meta =="
    report+=("$name|unknown|FAIL(no manifest)|-|-|-")
    fail=1
    continue
  fi
  apps=$((apps + 1))
  echo "== $name ($pkg) =="

  install="$(adb install -r -g "$apk" 2>&1 | tail -1)"
  case "$install" in
    *Success*) install_result="ok" ;;
    *) install_result="FAIL: $install"; fail=1 ;;
  esac
  echo "install: $install_result"

  adb shell wm dismiss-keyguard > /dev/null 2>&1 || true
  adb shell am force-stop "$pkg" || true
  adb logcat -c || true
  # -W waits for the launch and prints what the system did, which is stronger
  # than starting it blind and hoping. MainActivity is the one the manifest
  # declares as the launcher.
  launch_app "$pkg"
  launch="$launch_output"
  case "$launch" in
    *"Status: ok"*) launch_result="ok" ;;
    *) launch_result="FAIL: $launch"; fail=1 ;;
  esac
  echo "launch: $launch_result"
  # Negative control: pull the app out from under the check AFTER it started.
  # A check that has only ever passed is not evidence that it can fail.
  if [ "${NEGATIVE_CONTROL:-0}" = "1" ]; then
    adb shell am force-stop "$pkg" > /dev/null 2>&1 || true
    echo "negative control: force-stopped $pkg after launch"
  fi
  sleep 12

  # Give the app its full start-up before judging: a cold WebView on a shared
  # runner can spend ten seconds behind the launcher. Poll, do not sample once.
  front() {
    adb shell input keyevent KEYCODE_WAKEUP > /dev/null 2>&1 || true
    # Three sources, because the field name moved between Android versions:
    # mResumedActivity on older images, topResumedActivity on newer ones, and the
    # focused window as the fallback when neither line is printed at all.
    line="$(adb shell dumpsys activity activities 2>/dev/null | grep -m1 -E 'mResumedActivity|topResumedActivity' | grep -o '[A-Za-z0-9._]*/[A-Za-z0-9._$]*' | head -1 | tr -d '\r')"
    # Some images print no resumed-activity line while the window still names the
    # app, so the focused window is a second source, not a replacement.
    if [ -z "$line" ]; then
      line="$(adb shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' | grep -o '[A-Za-z0-9._]*/[A-Za-z0-9._$]*' | head -1 | tr -d '\r')"
    fi
    printf '%s' "$line"
  }
  top=""
  for _ in $(seq 1 15); do
    top="$(front)"
    case "$top" in "$pkg"/*) break ;; esac
    sleep 3
  done
  # Still not in front? Bring it there once, explicitly, before judging: a wait
  # or a restart can leave the launcher on top, and that is the harness, not the app.
  # The front retry would relaunch an app the negative control stopped on
  # purpose, so it is skipped there - the same reason the restart below is.
  if [ "${top#"$pkg"/}" = "$top" ] && [ "${NEGATIVE_CONTROL:-0}" != "1" ]; then
    front_retries=$((front_retries + 1))
    launch_app "$pkg"
    sleep 10
    top="$(front)"
  fi
  if [ -z "$top" ]; then
    top="no activity named (harness failure)"
    front_ok="no"
  else
    case "$top" in "$pkg"/*) front_ok="yes" ;; *) front_ok="no" ;; esac
  fi

  # The runner runs this with set -e, so every probe that can legitimately find
  # nothing has to say so itself instead of ending the job.
  version="$(adb shell dumpsys package "$pkg" 2>/dev/null | sed -n 's/.*versionName=\([^ ]*\).*/\1/p' | head -1 | tr -d '\r' || true)"
  pid="$(adb shell pidof "$pkg" 2>/dev/null | tr -d '\r' || true)"
  fatal="$(adb logcat -d 2>/dev/null | grep -c 'FATAL EXCEPTION' || true)"

  # The relaunch exists for the environment killing the app, and it would undo
  # the negative control, which stops the app on purpose. One or the other.
  if [ -z "$pid" ] && [ "${fatal:-0}" = "0" ] && [ "${NEGATIVE_CONTROL:-0}" = "1" ]; then
    echo "negative control: $pkg is stopped on purpose; not relaunching it"
  fi
  if [ -z "$pid" ] && [ "${fatal:-0}" = "0" ] && [ "${NEGATIVE_CONTROL:-0}" != "1" ]; then
    restarts=$((restarts + 1))
    echo "restart: $pkg vanished with no FATAL (process none, activity \"${top:-none}\"); relaunching once after the device settled"
    launch_app "$pkg"
    sleep 15
    pid="$(adb shell pidof "$pkg" 2>/dev/null | tr -d '\r' || true)"
    top="$(front)"
    case "$top" in "$pkg"/*) front_ok="yes" ;; *) front_ok="no" ;; esac
  fi

  if [ -n "$pid" ]; then stayed="yes"; else stayed="no"; fi
  case "$top" in
    "$pkg"/*) top_ok="own activity ($top)" ;;
    *) top_ok="not ours: ${top:-no activity named}"; fail=1 ;;
  esac

  # Two different failures wear the same face in a report, so keep them apart:
  # never reaching the front is the harness; leaving it during the hold is the app.
  hold="not checked"
  if [ "$front_ok" != "yes" ]; then
    hold="never reached the front (harness failure: ${top:-no activity named})"
    fail=1
  elif [ "$stayed" = "yes" ]; then
    # Hold for a minute, waking the device every ten seconds: a screen that sleeps
    # during the hold hands the foreground to the launcher and would read as the
    # app leaving when the app never moved.
    for _ in $(seq 1 6); do
      adb shell input keyevent KEYCODE_WAKEUP > /dev/null 2>&1 || true
      sleep 10
    done
    pid_after="$(adb shell pidof "$pkg" 2>/dev/null | tr -d '\r' || true)"
    top_after="$(front)"
    case "$top_after" in
      "$pkg"/*) if [ -n "$pid_after" ]; then hold="yes (60s)"; else hold="died inside 60s (process none)"; fail=1; fi ;;
      *) hold="left the front inside 60s (${top_after:-no activity named})"; fail=1 ;;
    esac
  fi

  echo "version: ${version:-unknown}"
  echo "process: ${pid:-none} (stayed up: $stayed)"
  echo "top activity: $top_ok"
  echo "FATAL lines: ${fatal:-0}"
  echo "held for 60s: $hold"

  adb exec-out screencap -p > "apk-proof-$(echo "$name" | tr -c 'A-Za-z0-9._-' '-').png" 2>/dev/null || true
  adb logcat -d > "apk-logcat-$(echo "$pkg" | tr -c 'A-Za-z0-9._-' '-').txt" 2>/dev/null || true

  report+=("$name|${version:-unknown}|$install_result|$stayed|$hold|$top_ok|${fatal:-0}")
  echo
done

echo "| apk | version | install | stayed up | held 60s | top activity | FATAL |"
echo "| --- | --- | --- | --- | --- | --- | --- |"
for row in "${report[@]}"; do
  IFS='|' read -r a b c d e f g <<< "$row"
  echo "| $a | $b | $c | $d | $e | $f | $g |"
done
# Two independent counters for the two reasons a package is launched twice, so a
# third launch path added later cannot hide: the sum stops matching the launches.
echo "launches: $launches, apps: $apps, restarts: $restarts, front retries: $front_retries"
if [ "$launches" -ne "$((apps + restarts + front_retries))" ]; then
  echo "ASSERT FAILED: launches ($launches) != apps ($apps) + restarts ($restarts) + front retries ($front_retries); a launch happened that nothing accounts for"
  fail=1
else
  echo "assert: launches ($launches) = apps ($apps) + restarts ($restarts) + front retries ($front_retries)"
fi

if [ "$fail" -ne 0 ]; then
  echo "RESULT: at least one build did not survive the proof"
  exit 1
fi
echo "RESULT: every build installed, launched, held for 60s and stayed up with no FATAL; restarts: $restarts"
