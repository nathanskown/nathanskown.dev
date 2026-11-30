"""Exit 0 if every staged data change is only a timestamp (so the commit, and the redeploy it triggers, can be skipped).

Used by the data workflows: python tools/only_timestamps.py && echo skip

    python tools/only_timestamps.py --heartbeat data/finance/status.json 120

Same check, but when the only changes are timestamps and the committed copy of that status file is more than
120 minutes old, exit 2 instead of 0: the workflow then commits the status file alone, so the status page shows
the job ran (with its run time) without a data commit every hour.
"""
import json
import subprocess
import sys
from datetime import datetime, timezone

NOISE = {"updated", "generated", "asOf", "sectionAsOf", "finished", "seconds", "at", "fetched"}


def strip(o):
    if isinstance(o, dict):
        return {k: strip(v) for k, v in o.items() if k not in NOISE}
    if isinstance(o, list):
        return [strip(v) for v in o]
    return o


def _heartbeat_due(path, minutes):
    old = subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, text=True)
    try:
        t = datetime.fromisoformat(str(json.loads(old.stdout).get("updated")).replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return True
    if t.tzinfo is None:
        t = t.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - t).total_seconds() > minutes * 60


def main():
    args = sys.argv[1:]
    beat = (args[1], float(args[2])) if len(args) >= 3 and args[0] == "--heartbeat" else None
    files = subprocess.run(["git", "diff", "--cached", "--name-only"], capture_output=True, text=True).stdout.split()
    if not files:
        return 0
    for f in files:
        if not f.endswith(".json"):
            return 1
        old = subprocess.run(["git", "show", f"HEAD:{f}"], capture_output=True, text=True)
        if old.returncode != 0:  # new file
            return 1
        try:
            new = json.load(open(f))
            if strip(json.loads(old.stdout)) != strip(new):
                return 1
        except (OSError, ValueError):
            return 1
    if beat and beat[0] in files and _heartbeat_due(*beat):
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
