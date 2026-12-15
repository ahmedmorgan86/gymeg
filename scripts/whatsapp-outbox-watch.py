#!/usr/bin/env python3
"""WhatsApp outbox watchdog.

Reads the aggregate health of the WPPConnect send path and decides whether the
automation is healthy. Alerts name the club, the count and the newest error code,
and only fire when something is actually wrong.

Conditions, all from the path that really sends (the outbox), never the Meta counter:
  a. a due automated row pending longer than PENDING_MINUTES while the session is CONNECTED
  b. rows came due in 24h but none reached sent in 24h
  c. the session is not CONNECTED, or claims CONNECTED with last_connected_at older than SESSION_MINUTES
  d. FAILED_COUNT or more failed rows in 24h
  e. a club's plan lookup fell back to all-features-on, so it is running on
     entitlements nobody granted: reported once with the club and the reason, and
     reported again when it clears
Exit code 0 when healthy, 1 when anything above is true (so a caller can branch on it).
"""
import json
import os
import subprocess
import sys

PENDING_MINUTES = 60
SESSION_MINUTES = 30
FAILED_COUNT = 3
URL = os.environ.get("HEALTH_URL", "https://gymeg.com/api/cron/whatsapp-health")
TOKEN_FILE = os.environ.get("CRON_TOKEN_FILE", "")


def fetch():
    if not TOKEN_FILE or not os.path.exists(TOKEN_FILE):
        raise SystemExit("no cron token file")
    token = open(TOKEN_FILE).read().strip()
    out = subprocess.run(
        ["curl", "-sS", "-m", "30", "-H", f"Authorization: Bearer {token}", URL],
        capture_output=True, text=True,
    )
    if out.returncode != 0:
        raise SystemExit(f"request failed: {out.stderr.strip()[:120]}")
    try:
        data = json.loads(out.stdout)
    except json.JSONDecodeError:
        raise SystemExit(f"not json: {out.stdout[:160]}")
    # An error answer is not a healthy answer. Without this, a 503 from the route
    # ({"error": "unavailable", ...}) read as zero clubs and reported OK.
    if not isinstance(data, dict) or data.get("error") or "checked_at" not in data:
        raise SystemExit(f"unexpected answer, not a health payload: {str(data)[:160]}")
    return data


def numbers(club):
    """The figures the verdict was made on, so a quiet run can still be checked by hand."""
    return (
        f"{club.get('owner_id','?')}/{club.get('branch','?')}: "
        f"session {club.get('session_status')}, last_connected {club.get('session_age_minutes')} min ago, "
        f"pending {int(club.get('pending') or 0)} (oldest {club.get('oldest_pending_minutes')} min), "
        f"due24h {int(club.get('due_24h') or 0)}, dueSoon {int(club.get('due_soon') or 0)}, sent24h {int(club.get('sent_24h') or 0)}, "
        f"failed24h {int(club.get('failed_24h') or 0)} (newest {club.get('newest_failure_code') or 'none'})"
    )


def verdict(data):
    problems = []
    for club in data.get("clubs", []):
        owner = club.get("owner_id", "?")
        branch = club.get("branch", "?")
        label = f"{owner}/{branch}"
        status = club.get("session_status")
        pending = int(club.get("pending") or 0)
        oldest = club.get("oldest_pending_minutes")
        sent = int(club.get("sent_24h") or 0)
        failed = int(club.get("failed_24h") or 0)
        due = int(club.get("due_24h") or 0)
        age = club.get("session_age_minutes")
        code = club.get("newest_failure_code")
        if pending and oldest is not None and int(oldest) > PENDING_MINUTES and status == "CONNECTED":
            problems.append(f"{label}: {pending} row(s) pending, oldest {oldest} min (a)")
        if due > 0 and sent == 0:
            problems.append(f"{label}: {due} row(s) due in 24h, none sent (b)")
        if status != "CONNECTED":
            problems.append(f"{label}: session {status or 'missing'} (c)")
        elif age is not None and int(age) > SESSION_MINUTES:
            problems.append(f"{label}: session says CONNECTED but last connected {age} min ago (c)")
        if failed >= FAILED_COUNT:
            problems.append(f"{label}: {failed} failed in 24h, newest {code or 'unknown'} (d)")
        # (f) Silence is not health. Members a reminder should reach exist, and no row was
        # created at all, so the enqueue path may be dead rather than the club being quiet.
        due_soon = int(club.get("due_soon") or 0)
        if due_soon > 0 and due == 0:
            problems.append(f"{label}: {due_soon} consented member(s) expiring within 7 days, no row created in 24h (f)")
    for fallback in data.get("plan_fallbacks") or []:
        owner = fallback.get("owner", "?")
        source = fallback.get("source", "unknown")
        problems.append(f"{owner}: plan lookup fell back to all-features-on ({source}) (e)")
    return problems


STATE_FILE = os.environ.get("STATE_FILE", "/workspace/gymeg-watch/state.json")


def previous():
    try:
        return json.load(open(STATE_FILE))
    except Exception:
        return {"alert": False, "problems": []}


def remember(state):
    try:
        json.dump(state, open(STATE_FILE, "w"))
    except Exception:
        pass


def main():
    data = fetch()
    clubs = data.get("clubs", [])
    problems = verdict(data)
    stamp = data.get("checked_at", "")
    was = previous()
    changed = sorted(was.get("problems") or []) != sorted(problems)
    if problems:
        remember({"alert": True, "problems": problems})
        print("numbers:")
        for c in clubs:
            print(f"  {numbers(c)}")
        print(f"ALERT {stamp}{' (changed)' if changed else ' (unchanged)'}")
        for p in problems:
            print(f"  - {p}")
        print(json.dumps({"alert": True, "changed": changed, "problems": problems, "clubs": len(clubs), "checked_at": stamp}))
        return 1
    summary = [numbers(c) for c in clubs]
    recovered = bool(was.get("alert"))
    remember({"alert": False, "problems": []})
    print(f"OK {stamp} clubs={len(clubs)}{' (recovered)' if recovered else ''}")
    for s in summary:
        print(f"  {s}")
    print(json.dumps({"alert": False, "recovered": recovered, "problems": [], "clubs": len(clubs), "checked_at": stamp, "summary": summary}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
