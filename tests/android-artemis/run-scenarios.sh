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
SCENARIO_TIMEOUT="${SCENARIO_TIMEOUT:-600}"
# The model layer is optional by design: the deterministic device checks decide
# pass or fail. Set RUN_MODEL=1 to also let Artemis drive the scenario.
RUN_MODEL="${RUN_MODEL:-0}"
MODEL_TIMEOUT="${MODEL_TIMEOUT:-300}"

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
# A cold CI emulator throws "Pixel Launcher isn't responding" and other system
# dialogs over the app. Hide error dialogs and close whatever is open, so a
# scenario starts on a clean screen instead of dismissing chrome.
adb shell settings put global hide_error_dialogs 1 || true
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
adb devices -l

# Deterministic, on-device assertions: the flow may be driven by the model, but
# "did we get there" is read from the accessibility tree, not from the model's
# opinion. Returns 0 when the screen shows one of the expected markers.
screen_text() {
  # uiautomator refuses to dump while the UI is still animating, which a
  # WebView does for a few seconds after every navigation: retry once quietly.
  # A dump can hang for a long time on a busy screen; never let it run away.
  if ! timeout 25 adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; then
    sleep 2
    timeout 25 adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || return 1
  fi
  adb shell cat /sdcard/ui.xml 2>/dev/null
}
shot() { adb exec-out screencap -p > "$REPO_ROOT/fail-$1.png" 2>/dev/null || true; }
assert_screen() {
  local name="$1" dump any none hit attempt
  # The WebView paints a moment after the tap and the first dump can catch a
  # blank frame, so look again for up to ~30s before calling it a failure.
  for attempt in 1 2 3; do
    dump="$(screen_text)" && [ -n "$dump" ] && break
    sleep 5
  done
  [ -n "${dump:-}" ] || { echo "::warning::$name: could not dump the screen"; return 1; }
  any="$(jq -r --arg n "$name" '.[$n].assert_any // [] | .[]' tests/android-artemis/scenarios.json)"
  none="$(jq -r --arg n "$name" '.[$n].assert_none // [] | .[]' tests/android-artemis/scenarios.json)"
  hit=""
  while IFS= read -r marker; do
    [ -z "$marker" ] && continue
    if printf '%s' "$dump" | grep -qF -- "$marker"; then hit="$marker"; break; fi
  done <<< "$any"
  if [ -z "$hit" ]; then
    echo "::error::$name: none of the expected on-device markers appeared"
    printf '%s' "$dump" | tr '<' '\n' | grep -o 'text="[^"]*"' | head -25
    return 1
  fi
  echo "assert: found '$hit' on screen"
  while IFS= read -r marker; do
    [ -z "$marker" ] && continue
    if printf '%s' "$dump" | grep -qF -- "$marker"; then
      echo "::error::$name: the screen still shows '$marker' (the flow did not leave it)"
      return 1
    fi
  done <<< "$none"
  return 0
}

echo "== installing the APKs the repo builds =="
manager_apk=$(find mobile-android -name '*production-debug.apk' -path '*management*' | head -1)
members_apk=$(find mobile-android -name '*production-debug.apk' -path '*members*' | head -1)
echo "manager: ${manager_apk:-MISSING}"
echo "members: ${members_apk:-MISSING}"
[ -n "$manager_apk" ] || { echo "::error::management APK was not built"; exit 1; }
[ -n "$members_apk" ] || { echo "::error::members APK was not built"; exit 1; }
adb install -r -g "$manager_apk"
adb install -r -g "$members_apk"


# Deterministic sign-in: the critical path must not depend on the model's aim.
# Taps the field whose node carries the given marker, types the value, then taps
# the button whose label carries the second marker.
tap_marker() {
  local marker="$1" xml coords
  xml="$(screen_text)" || return 1
  coords="$(printf '%s' "$xml" | MARKER="$marker" python3 -c '
import os,re,sys
data=sys.stdin.read(); target=os.environ["MARKER"]
for tag in re.findall(r"<node[^>]*>", data):
    if target in tag:
        b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
        if b:
            x=(int(b.group(1))+int(b.group(3)))//2; y=(int(b.group(2))+int(b.group(4)))//2
            print(x,y); break
')"
  [ -n "$coords" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $coords
  sleep 1
}
# The sign-in form's inputs are painted inside the WebView and are not exposed
# as EditText nodes, but their labels are. The field sits right under its label,
# so tap a little below the label's box (the widest node with that exact text).
tap_below_label() {
  local label="$1" xml coords
  xml="$(screen_text)" || return 1
  coords="$(printf '%s' "$xml" | LABEL="$label" python3 -c '
import os,re,sys
data=sys.stdin.read(); target=os.environ["LABEL"]
best=None
for tag in re.findall(r"<node[^>]*>", data):
    t=re.search(r"text=\"([^\"]*)\"", tag)
    if not t or t.group(1).strip()!=target: continue
    b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
    if not b: continue
    x1,y1,x2,y2=(int(b.group(i)) for i in range(1,5))
    if best is None or (x2-x1)>(best[2]-best[0]): best=(x1,y1,x2,y2)
if best:
    x1,y1,x2,y2=best
    print((x1+x2)//2, y2+90)
')"
  [ -n "$coords" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $coords
  sleep 1
}
type_text() {
  local value="${1// /%s}"
  adb shell "input text '$(printf '%s' "$value" | sed "s/'/'\\''/g")'"
  sleep 1
}
adb_sign_in_manager() {
  local pkg="$1"
  [ -n "${GYMEG_TEST_EMAIL:-}" ] && [ -n "${GYMEG_TEST_PASSWORD:-}" ] || return 1
  adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1 || true
  sleep 8
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
  # The WebView needs a moment to paint the form; poll for the label first.
  for _ in $(seq 1 12); do
    screen_text | grep -qF -- "البريد الإلكتروني" && break
    sleep 3
  done
  if ! tap_below_label "البريد الإلكتروني"; then
    echo "::warning::sign-in: email field not found"
    adb pull /sdcard/ui.xml "$REPO_ROOT/ui-signin.xml" > /dev/null 2>&1 || true
    return 1
  fi
  type_text "$GYMEG_TEST_EMAIL" || return 1
  if ! tap_below_label "كلمة المرور"; then
    echo "::warning::sign-in: password field not found"
    adb pull /sdcard/ui.xml "$REPO_ROOT/ui-signin.xml" > /dev/null 2>&1 || true
    return 1
  fi
  type_text "$GYMEG_TEST_PASSWORD" || return 1
  adb shell input keyevent 111 > /dev/null 2>&1 || true   # ESC: close the soft keyboard
  tap_marker "تسجيل الدخول" || { echo "::warning::sign-in: button not found"; return 1; }
  sleep 8
  return 0
}


# Deterministic add-member walk: club card -> sidebar -> new member -> the two
# required fields -> save. Everything is anchored to text the screen itself
# shows, so a renamed button fails loudly instead of tapping the wrong thing.
wait_for_text() {
  local marker="$1" tries="${2:-8}"
  local i
  for i in $(seq 1 "$tries"); do
    screen_text | grep -qF -- "$marker" && return 0
    sleep 5
  done
  return 1
}
dump_texts() {
  echo "--- texts on screen ---"
  screen_text | tr '<' '\n' | grep -o 'text="[^"]*"' | head -40
}
adb_add_member() {
  local name="$1" phone="$2"
  tap_marker "دخول لوحة النادي" || tap_marker "أنديتي" || { echo "::warning::add-member: club card not found"; dump_texts; shot club; return 1; }
  # The workspace is a heavy page on an emulator; give it up to 90s to paint.
  sleep 10; dump_texts
  wait_for_text "الأعضاء" 10 || { echo "::warning::add-member: workspace never painted"; dump_texts; shot workspace; return 1; }
  tap_marker "الأعضاء" || { echo "::warning::add-member: members tab not found"; dump_texts; shot members; return 1; }
  wait_for_text "إضافة عضو جديد" 8 || true
  tap_marker "إضافة عضو جديد" || { echo "::warning::add-member: add-member button not found"; dump_texts; return 1; }
  wait_for_text "الاسم الكامل" 6 || true
  tap_below_label "الاسم الكامل" || { echo "::warning::add-member: name field not found"; dump_texts; return 1; }
  type_text "$name" || return 1
  tap_below_label "الهاتف الأساسي" || { echo "::warning::add-member: phone field not found"; dump_texts; return 1; }
  type_text "$phone" || return 1
  adb shell input keyevent 111 > /dev/null 2>&1 || true
  tap_marker "حفظ بيانات العضو" || { echo "::warning::add-member: save button not found"; dump_texts; return 1; }
  sleep 6
  return 0
}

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
  # Plain str.replace, not shell parameter expansion: a password containing
  # shell-special characters must land in the goal byte-for-byte.
  goal="$(GOAL="$goal" EMAIL="${GYMEG_TEST_EMAIL:-}" PASS="${GYMEG_TEST_PASSWORD:-}" python3 -c 'import os;g=os.environ["GOAL"];print(g.replace("GYMEG_TEST_EMAIL",os.environ["EMAIL"]).replace("GYMEG_TEST_PASSWORD",os.environ["PASS"]),end="")')"
  # Print the resolved goal with the credentials redacted here, not only by
  # GitHub's masking, so no secret ever reaches the log text.
  echo "goal: $(PASS="${GYMEG_TEST_PASSWORD:-}" EMAIL="${GYMEG_TEST_EMAIL:-}" python3 -c 'import os,sys;g=sys.stdin.read();g=g.replace(os.environ["PASS"],"<password>").replace(os.environ["EMAIL"],"<email>");print(g)' <<< "$goal")"

  echo "== scenario: $name ($pkg) =="
  adb shell am force-stop "$pkg" || true
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
  if [ "$app" != "members" ]; then
    adb_sign_in_manager "$pkg" && echo "sign-in: typed the account on the device" || echo "sign-in: device sign-in skipped"
  fi
  if [ "$name" = "add-member" ]; then
    # Never let one walk eat the job: the whole sequence is capped at 7 minutes.
    ( set +u; export -f adb_add_member tap_marker tap_below_label type_text wait_for_text dump_texts screen_text shot; timeout 420 bash -c 'adb_add_member "اختبار Artemis" "01000000099"' ) \
      && echo "add-member: filled the form on the device" || echo "add-member: the walk did not finish"
  fi
  if [ "$app" = "members" ]; then apk_abs="$REPO_ROOT/$members_apk"; else apk_abs="$REPO_ROOT/$manager_apk"; fi
  artemis_log="$REPO_ROOT/artemis-$name.log"
  rc=0
  : > "$artemis_log"
  if [ "$RUN_MODEL" = "1" ]; then
  ( cd "$ARTEMIS_DIR" && timeout "$MODEL_TIMEOUT" uv run artemis run "$goal" \
      --profile "$ARTEMIS_PROFILE" \
      --standalone \
      --device-serial "$(adb devices | awk 'NR==2{print $1}')" \
      --app-path "$apk_abs" \
      --locked-app "$pkg" \
      --test-name "$name" \
      --traces-path "$ARTEMIS_TRACES_DIR" ) > "$artemis_log" 2>&1 && rc=0 || rc=$?
  tail -20 "$artemis_log"
  else
    echo "model layer: skipped (RUN_MODEL=$RUN_MODEL); the device checks decide"
  fi
  # The model provider is a free tier that answers 429/503/504 under load. That
  # is an outage, not a broken app, so it is reported as a warning; the
  # deterministic on-device check below is what decides pass or fail.
  if grep -qE '429 Too Many Requests|503 UNAVAILABLE|504 DEADLINE_EXCEEDED|LLMExhaustedError' "$artemis_log" 2>/dev/null; then
    echo "::notice::$name: the model provider failed (free tier); it does not affect the verdict"
  fi
  if assert_screen "$name"; then
    adb exec-out screencap -p > "$REPO_ROOT/scenario-$name.png" 2>/dev/null || true
    echo "PASS $name (device check)"
  else
    echo "::error::FAIL $name (the device did not show the expected screen; artemis exit ${rc:-0})"
    failed="$failed $name"
  fi
  adb shell am force-stop "$pkg" || true
done

echo "== collecting device log =="
adb logcat -d -v threadtime > "$REPO_ROOT/logcat.txt" || true
adb exec-out screencap -p > "$REPO_ROOT/screen-final.png" || true
if [ -n "$failed" ]; then echo "::error::failed scenarios:$failed"; exit 1; fi
echo "all requested scenarios passed: $SCENARIOS"
