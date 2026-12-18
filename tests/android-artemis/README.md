# Android UI scenarios driven by Artemis

Real end-to-end tests of the GymEG Android apps: an emulator runs the APKs the
repo builds, and [google/artemis](https://github.com/google/artemis) (Apache-2.0)
drives them the way a person would — it reads the screen (accessibility tree and
pixels) and taps/types. The scenarios are plain-language goals in
`scenarios.json`, not selectors, so they survive layout changes that would break
a selector-based test.

## What runs

| Scenario | App | What it proves |
|---|---|---|
| `login` | Manager | The manager app opens, signs in with the test owner account, and lands on the club list |
| `add-member` | Manager | A member can be created from the members screen and shows up in the list |
| `subscription` | Manager | A one-month subscription/invoice can be created for that member |
| `member-login` | Members | A member signs in with phone number + PIN and reaches the member home |

The `add-member`, `subscription` and `member-login` scenarios use the test
member **«اختبار Artemis» / 01000000099 / PIN 4455**. They write only that
member and its invoice into the demo club, and they never touch another member,
club settings, payments or WhatsApp.

## Requirements

- **A device or emulator with USB debugging.** Artemis talks to it over `adb`.
  Locally: an emulator with KVM, or a phone on the desk. On CI:
  `ubuntu-latest` with `/dev/kvm` (GitHub's hosted Ubuntu runners have it), see
  `.github/workflows/android-artemis.yml`.
- **Python 3.12 and uv**, for Artemis itself.
- **A multimodal model API key.** Artemis is an LLM agent; there is no
  selector-script mode. The workflow uses `GEMINI_API_KEY` on Google's free
  tier (`gemini-3.8-flash` for the agent, `gemini-robotics-er-2-preview` for
  coordinate grounding — both reachable with a free AI Studio key). Free-tier
  rate limits are the practical ceiling: a scenario is roughly 15–40 model
  calls, so a full four-scenario run stays inside a day's free quota but should
  not be run in a tight loop.
- **The APKs.** The workflow builds them with Gradle
  (`:manager:assembleProductionDebug`, `:members:assembleProductionDebug`); the
  same tasks work on any machine with JDK 17 and the Android SDK, no Windows
  needed.

## Running it

CI: **Actions → Android Artemis scenarios → Run workflow**, pick a scenario
(`login`, `add-member`, `subscription`, `member-login`, or `all`). Traces,
screenshots and `logcat.txt` come back as a run artifact.

Locally:

```bash
git clone https://github.com/google/artemis.git
cd artemis && uv sync --locked

# in the GymEG repo root, with a device attached:
cd mobile-android && gradle :manager:assembleProductionDebug :members:assembleProductionDebug && cd ..
export GEMINI_API_KEY=... GYMEG_TEST_EMAIL=... GYMEG_TEST_PASSWORD=...
SCENARIOS=login bash tests/android-artemis/run-scenarios.sh
```

`ARTEMIS_PROFILE=pro` trades speed for a planner/checker loop (15–40 s per
step); the default `flash` profile is 3–5 s per step and is what the workflow
uses.

## Reading a failure

Two things decide a scenario: `artemis run` exits non-zero when the goal is not
reached, and then a **deterministic on-device check** reads the accessibility
tree (`uiautomator dump`) for the markers in `scenarios.json`
(`assert_any` / `assert_none`). The model drives the app; the verdict comes from
the device, so a scenario cannot pass on the model's opinion alone. The artifact carries the
step-by-step trace: every screen Artemis saw, the element it picked and the
action it took. `logcat.txt` is the device log from the same run.

## Boundaries

- The account used for sign-in comes from repository secrets and is redacted in the
  harness's own log line before it is printed; GitHub's masking is a second net, not the only one.
- Test data only: the scenarios create nothing except the test member above.
- No payments, no WhatsApp sends, no club-settings changes.
- The apps are WebView shells around gymeg.com, so a scenario exercises the
  live site inside the real Android container (WebView, permissions, back
  handling) — it is not a replacement for the browser-level harness in
  `tests/harness`.

## What the emulator can and cannot see

`uiautomator dump` reads the sign-in screen and the club list, so the login scenario can be
asserted from the device. It comes back **empty on the workspace screen** (measured on a CI
emulator: empty dump, then `workspace never painted`, then `could not dump the screen`, with a
zero-byte screenshot in the same second). The workspace is a heavy WebView page and the
accessibility tree never settles there.

That is why the write paths are proven over HTTP instead:
`tests/android-artemis/http-member-smoke.mjs` signs in, reads `/api/workspace` for the owner and
revision, posts the same `member.save` operation the manager app posts, and reads the member
back. It refuses to write unless the club name looks like a test club, and names every record
`TEST-E2E Artemis <timestamp>`.
