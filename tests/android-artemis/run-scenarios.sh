#!/usr/bin/env bash
# Runs Artemis (google/artemis) against the GymEG Android apps on a running
# emulator. Called from .github/workflows/android-artemis.yml inside the
# android-emulator-runner script step, so a device is already attached.
#
# Env:
#   SCENARIOS           comma list: login,add-member,subscription,member-login
#   GYMEG_TEST_EMAIL    owner/manager account used by the login scenarios
#   GYMEG_TEST_PASSWORD its password (GitHub masks secret values in the log)
#   ARTEMIS_TRACES_DIR  where Artemis writes screenshots/traces
#   ARTEMIS_DIR         checkout of google/artemis (default: ./artemis)
#   ARTEMIS_PROFILE     flash (default) or pro
set -uo pipefail

ARTEMIS_DIR="${ARTEMIS_DIR:-$PWD/artemis}"
ARTEMIS_PROFILE="${ARTEMIS_PROFILE:-flash}"
ARTEMIS_TRACES_DIR="${ARTEMIS_TRACES_DIR:-$PWD/artemis-traces}"
SCENARIOS="${SCENARIOS:-login}"
MANAGER_PKG="com.pushtorq.management"
MEMBERS_PKG="com.pushtorq.members"
SCENARIO_TIMEOUT="${SCENARIO_TIMEOUT:-1500}"

REPO_ROOT="$PWD"
ARTEMIS_DIR="$(cd "$ARTEMIS_DIR" && pwd)"
mkdir -p "$ARTEMIS_TRACES_DIR"
ARTEMIS_TRACES_DIR="$(cd "$ARTEMIS_TRACES_DIR" && pwd)"

echo "== waiting for the emulator =="
adb wait-for-device
for _ in $(seq 1 120); do
  [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 5
done
adb shell getprop sys.boot_completed
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb shell input keyevent 82 || true
adb devices -l

echo "== installing the APKs the repo builds =="
manager_apk=$(find mobile-android -name '*production-debug.apk' -path '*management*' | head -1)
members_apk=$(find mobile-android -name '*production-debug.apk' -path '*members*' | head -1)
echo "manager: ${manager_apk:-MISSING}"
echo "members: ${members_apk:-MISSING}"
[ -n "$manager_apk" ] || { echo "::error::management APK was not built"; exit 1; }
[ -n "$members_apk" ] || { echo "::error::members APK was not built"; exit 1; }
adb install -r -g "$manager_apk"
adb install -r -g "$members_apk"

failed=""
for name in $(echo "$SCENARIOS" | tr ',' ' '); do
  app=$(jq -r --arg n "$name" '.[$n].app // empty' tests/android-artemis/scenarios.json)
  goal=$(jq -r --arg n "$name" '.[$n].goal // empty' tests/android-artemis/scenarios.json)
  if [ -z "$goal" ]; then echo "::error::unknown scenario '$name'"; failed="$failed $name"; continue; fi
  case "$app" in
    members) pkg="$MEMBERS_PKG" ;;
    *) pkg="$MANAGER_PKG" ;;
  esac
  # The agent needs the literal account; the values are GitHub secrets, masked in the log.
  goal="${goal/GYMEG_TEST_EMAIL/${GYMEG_TEST_EMAIL:-}}"
  goal="${goal/GYMEG_TEST_PASSWORD/${GYMEG_TEST_PASSWORD:-}}"

  echo "== scenario: $name ($pkg) =="
  if [ "$app" = "members" ]; then apk_abs="$REPO_ROOT/$members_apk"; else apk_abs="$REPO_ROOT/$manager_apk"; fi
  ( cd "$ARTEMIS_DIR" && timeout "$SCENARIO_TIMEOUT" uv run artemis run "$goal" \
      --profile "$ARTEMIS_PROFILE" \
      --standalone \
      --device-serial "$(adb devices | awk 'NR==2{print $1}')" \
      --app-path "$apk_abs" \
      --locked-app "$pkg" \
      --test-name "$name" \
      --traces-path "$ARTEMIS_TRACES_DIR" ) && rc=0 || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "PASS $name"
  else
    echo "::error::FAIL $name (exit $rc)"
    failed="$failed $name"
  fi
  adb shell am force-stop "$pkg" || true
done

echo "== collecting device log =="
adb logcat -d -v threadtime > "$REPO_ROOT/logcat.txt" || true
adb exec-out screencap -p > "$REPO_ROOT/screen-final.png" || true
if [ -n "$failed" ]; then echo "::error::failed scenarios:$failed"; exit 1; fi
echo "all requested scenarios passed: $SCENARIOS"
