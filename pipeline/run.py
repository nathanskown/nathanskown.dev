"""Entry point:  python -m pipeline.run market|macro|daily|screener|notes|fed|quarterly|auto|plan

'plan' prints the jobs to run for this trigger; the workflow then runs and commits each one.
Triggers:
  - a manual or scheduler run that names jobs (workflow_dispatch input `jobs`, e.g. "market fed"): exactly those
  - a GitHub schedule: the jobs mapped to that cron line below
  - a manual run with no jobs, or a push to the pipeline: everything (plus 13F when its logic version changed)
On NYSE holidays the market job runs only at 14 and 22 UTC (weekend headline cadence), whoever triggers it.
Writes data/finance/status.json either way, including feeds that have come back empty and when market data goes stale.
"""
import os
import sys
import time
from datetime import datetime, timezone

from . import jobs, nyse, own13f
from .net import CONFIG, STATUS, attempt, now_iso, read, redact, write
from .redact import redact_obj

# cron line (as written in refresh-finance.yml) -> jobs. The Cloudflare scheduler sends the same job names.
CRON_JOBS = {
    "17 11": ["daily", "screener", "notes", "fed"],   # daily, 6:17 AM CT in summer
    "23 9": ["quarterly"],                            # 13F data sets (checks for a new set, skips quickly if none)
    "37 21": ["market"],                              # after the close: closing snapshot
    "47 12,13": ["macro"],                            # 8:47 AM ET (summer, winter): economic releases out at 8:30
    "17 14,15": ["macro"],                            # 10:17 AM ET: 10:00 releases, and 8:30 ones FRED posted late
    "41 13,14": ["market", "fed"],                          # 9:41 AM ET: first post-open Digest by 9:45
}
VALID = ("market", "macro", "daily", "screener", "notes", "fed", "quarterly", "headlines", "odds", "digest")  # names a run may ask for
HOLIDAY_HOURS_UTC = (14, 22)  # on an NYSE holiday the market job (headlines, odds, digest) runs only at these hours
STALE_MIN = 120               # market data older than 2 hours of open-market time counts as stale


def pick(now=None):
    now = now or datetime.now(timezone.utc)
    event = os.environ.get("GITHUB_EVENT_NAME", "")
    cron = os.environ.get("CRON", "")
    named = os.environ.get("JOBS", "").strip()
    if named:  # a manual or scheduler run names the jobs it wants: market daily screener notes fed quarterly
        want = named.split()
    elif event == "schedule":
        want = next((v for k, v in CRON_JOBS.items() if cron.startswith(k)), ["market", "fed"])
    else:
        want = ["market", "daily", "screener", "fed"]
        own = read("ownership/index.json") or {}
        if os.environ.get("RUN_13F") == "1" or own.get("v") != own13f.VERSION:
            want.append("quarterly")
        return want
    unknown = [j for j in want if j not in VALID]
    if unknown:
        print(f"ignoring unknown job names: {' '.join(unknown)}", file=sys.stderr)
        want = [j for j in want if j not in unknown]
    if "market" in want and nyse.is_holiday(nyse.today_ny(now)) and now.hour not in HOLIDAY_HOURS_UTC:
        print(f"NYSE holiday ({nyse.today_ny(now)}): skipping the market job this hour", file=sys.stderr)
        want = [j for j in want if j != "market"]
    return want


def _feeds(status, now):
    """Remember the last day each headline feed returned items, so a feed that quietly comes back empty (or keeps
    failing) shows up on the status page as 'empty for N days' instead of passing as OK."""
    feeds = status.get("feeds") or {}
    newest = None
    for k, v in STATUS.items():
        if not k.startswith("feed: "):
            continue
        src = k[len("feed: "):]
        f = dict(feeds.get(src) or {})
        if v.get("ok") and (v.get("n") or 0) > 0:
            f = {"lastItems": now.date().isoformat()}
        else:
            if not f.get("lastItems"):  # first time we see it empty: date it from the newest stored headline of that source
                if newest is None:
                    newest = {}
                    for h in (read("headlines.json", {}) or {}).get("items", []):
                        d = str(h.get("published") or "")[:10]
                        if d > newest.get(h.get("source"), ""):
                            newest[h.get("source")] = d
                if newest.get(src):
                    f["lastItems"] = newest[src]
            f["emptySince"] = f.get("emptySince") or now.date().isoformat()
            ref = f.get("lastItems") or f["emptySince"]
            f["emptyDays"] = max(0, (now.date() - datetime.fromisoformat(ref[:10]).date()).days)
            f["why"] = ("failing: " + redact(v.get("error") or "")[:120]) if not v.get("ok") else "no items"
        feeds[src] = f
    # a feed taken out of config.json stops being tracked, so the status page doesn't call it empty forever
    listed = {src for group in CONFIG.get("feeds", {}).values() for src in group}
    status["feeds"] = {k: v for k, v in feeds.items() if k in listed}


def _market_clock(status, now):
    """When the dashboard's US index data goes stale (2 hours of open-market time after its newest trade), so the
    status page can flag missed refreshes even when no run happens at all (GitHub drops scheduled runs)."""
    d = read("dashboard.json", {}) or {}
    times = [t.get("time") for t in d.get("tiles") or [] if t.get("id") in ("spx", "ixic", "dji", "rut") and t.get("time")]
    if not times:
        return
    x = max(times)
    ref = datetime.fromtimestamp(x, timezone.utc) if isinstance(x, (int, float)) else datetime.fromisoformat(str(x).replace("Z", "+00:00"))
    after = nyse.stale_after(ref, STALE_MIN)
    status["marketData"] = {"asOf": ref.replace(microsecond=0).isoformat(), "staleAfter": after.replace(microsecond=0).isoformat(),
                            "rule": "stale once US index data is 2 hours of open-market time old"}
    alerts = [a for a in status.get("alerts") or [] if a.get("id") != "market-stale"]
    if now >= after:
        alerts.append({"id": "market-stale", "level": "warn", "since": after.replace(microsecond=0).isoformat(),
                       "msg": f"US index data is from {ref:%a %b %d %H:%M} UTC, more than 2 trading hours old"})
    status["alerts"] = alerts


FEED_DOWN_DAYS = 2   # a source that has failed this long gets an alert, not just a line in the table


def _feed_alerts(status, now):
    """Alerts for the two sources whose silence empties a page: the earnings calendar and the prediction-market odds."""
    alerts = [a for a in status.get("alerts") or [] if a.get("id") not in ("earnings-down", "odds-down", "release-schedule")]
    since = ((read("earnings.json", {}) or {}).get("feed") or {}).get("downSince")
    if since and (now.date() - datetime.fromisoformat(since).date()).days >= FEED_DOWN_DAYS:
        alerts.append({"id": "earnings-down", "level": "warn", "since": since,
                       "msg": f"The Nasdaq earnings calendar has been unavailable since {since}. Reports are taken from SEC filings; upcoming dates are missing."})
    read_at = (read("odds.json", {}) or {}).get("updated")
    if read_at and (now - datetime.fromisoformat(read_at)).days >= FEED_DOWN_DAYS:
        alerts.append({"id": "odds-down", "level": "warn", "since": read_at, "msg": f"Kalshi odds have not updated since {read_at[:10]}."})
    gap = jobs.schedule_gap(now.date())
    if gap:
        alerts.append({"id": "release-schedule", "level": "warn", "since": f"{gap - 1}-12-01",
                       "msg": f"The official {gap} economic release schedule has not been added, so the calendar may miss major releases."})
    status["alerts"] = alerts


def main():
    which = sys.argv[1:] or ["auto"]
    if which == ["plan"]:  # the workflow asks which jobs to run, then runs and commits each one
        print(" ".join(pick()))
        return
    if which == ["auto"]:
        which = pick()
    status = read("status.json", {}) or {}
    loud = []
    for job in which:
        STATUS.clear()
        t0 = time.time()
        attempt(f"job {job}", jobs.macro_release if job == "macro" else getattr(jobs, job))
        status[job] = {"finished": now_iso(), "seconds": round(time.time() - t0), "sources": dict(STATUS),
                       "failed": sorted(k for k, v in STATUS.items() if not v.get("ok"))}
        print(f"== {job}: {len(STATUS)} sources, {len(status[job]['failed'])} failed in {status[job]['seconds']}s")
        for k in status[job]["failed"]:
            print("   FAILED", k, STATUS[k].get("error"))
        if job == "market":
            now = datetime.now(timezone.utc)
            _feeds(status, now)
            _market_clock(status, now)
            _feed_alerts(status, now)
        if job == "notes" and status[job]["failed"]:
            loud.append(job)
    status["updated"] = now_iso()
    write("status.json", redact_obj(status))
    if loud:
        raise SystemExit(f"notes job failed: {', '.join(loud)}")


if __name__ == "__main__":
    main()
