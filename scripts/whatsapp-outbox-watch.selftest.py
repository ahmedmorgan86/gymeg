"""What the watchdog's verdict says, without a club and without a network.

This is a test of the alert, not of any club. It feeds made-up health payloads into
`verdict()` and asserts what the watchdog would say, so the silence condition can be shown
to fire before it ever has to fire for real.

    python3 scripts/whatsapp-outbox-watch.selftest.py
"""
import importlib.util
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("watch", HERE / "whatsapp-outbox-watch.py")
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)


def club(**overrides):
    base = {
        "owner_id": "club-a",
        "branch": "main",
        "session_status": "CONNECTED",
        "session_age_minutes": 3,
        "pending": 0,
        "oldest_pending_minutes": None,
        "due_24h": 0,
        "due_soon": 0,
        "sent_24h": 0,
        "failed_24h": 0,
        "newest_failure_code": None,
    }
    base.update(overrides)
    return base


def payload(*clubs, plan_fallbacks=None):
    return {"checked_at": "2026-12-15T09:00:00.000Z", "clubs": list(clubs), "plan_fallbacks": plan_fallbacks or []}


CASES = []


def case(name, data, expected):
    CASES.append((name, data, expected))


# The condition this file exists for: someone is waiting for a reminder and nothing was
# even queued, which is what a dead enqueue path looks like from the outside.
case(
    "silent enqueue path alerts",
    payload(club(due_soon=2, due_24h=0)),
    ["club-a/main: 2 consented member(s) expiring within 7 days, no row created in 24h (f)"],
)

# The same club on a day where a row was created: quiet, not broken.
case("a club with a row created stays silent", payload(club(due_soon=2, due_24h=1, sent_24h=1)), [])

# Nobody waiting: silence is correct and must not alert.
case("a club with nobody due stays silent", payload(club(due_soon=0, due_24h=0)), [])

# A healthy club that also has rows sent is silent on every condition.
case("a healthy club stays silent", payload(club(due_soon=1, due_24h=1, sent_24h=1)), [])

# The old conditions still work, so the new one did not replace them.
case(
    "a stale session still alerts",
    payload(club(due_soon=1, due_24h=1, sent_24h=1, session_age_minutes=45)),
    ["club-a/main: session says CONNECTED but last connected 45 min ago (c)"],
)

failures = 0
for name, data, expected in CASES:
    got = watch.verdict(data)
    if got != expected:
        failures += 1
        print(f"FAIL {name}\n  expected {expected}\n  got      {got}")
    else:
        print(f"ok   {name}")

print(f"\n{len(CASES) - failures}/{len(CASES)} passed")
sys.exit(1 if failures else 0)
