"""Small offline tests for the data pipeline's plumbing (no network):  python3 tools/test_pipeline.py

Covers secret redaction in error text, the NYSE stale-data clock, the status-file merge driver and job picking.
"""
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from pipeline.redact import redact, redact_obj  # noqa: E402
from pipeline import nyse  # noqa: E402
from merge_json import merge  # noqa: E402


def check(cond, what):
    if not cond:
        raise AssertionError(what)
    print("ok  ", what)


def test_redact():
    url = "https://api.stlouisfed.org/fred/series/observations?series_id=CPIAUCSL&api_key=abc123def456&file_type=json"
    out = redact(f"ReadTimeout: HTTPSConnectionPool(host='x', port=443): Read timed out. (url: {url})")
    check("abc123def456" not in out and "api_key=REDACTED&file_type=json" in out, "FRED api_key is cut out of an error string")
    check("s3cr3t" not in redact("HTTP 401 for https://api.the-odds-api.com/v4/sports/?apiKey=s3cr3t"), "Odds API apiKey is cut out")
    check("tk9" not in redact("failed https://x.test/a?token=tk9&b=1"), "token= is cut out")
    check(redact("monkey=1 https://x.test/?q=key") == "monkey=1 https://x.test/?q=key", "ordinary words and values are left alone")
    check("hush" not in redact('{"apiKey": "hush"}'), "a JSON apiKey value is cut out")
    obj = redact_obj({"market": {"sources": {"fred": {"error": "HTTP 500 for https://a.test/?api_key=zzz"}}}, "n": 3})
    check("zzz" not in str(obj) and obj["n"] == 3, "redact_obj cleans nested status entries and keeps numbers")


def test_clock():
    utc = lambda s: datetime.fromisoformat(s).astimezone(timezone.utc)  # noqa: E731
    check(nyse.stale_after(utc("2026-11-30T10:07:00-05:00")) == utc("2026-11-30T12:07:00-05:00"),
          "data from 10:07 ET goes stale at 12:07 ET the same day")
    check(nyse.stale_after(utc("2026-11-27T16:00:00-05:00")) == utc("2026-11-30T11:30:00-05:00"),
          "Friday's (early) close goes stale at 11:30 ET Monday, not over the weekend")
    check(nyse.stale_after(utc("2026-12-24T12:00:00-05:00")) == utc("2026-12-28T10:30:00-05:00"),
          "Christmas Eve early close and the Christmas holiday are skipped")
    check(not nyse.trading_day(datetime(2026, 11, 26).date()) and nyse.is_holiday(datetime(2026, 11, 26).date()), "Thanksgiving is a holiday")
    check(nyse.trading_day(datetime(2027, 12, 23).date()) and not nyse.trading_day(datetime(2027, 12, 24).date()), "2027 is covered")


def test_merge():
    base = {"live": {"finished": "1"}, "history": {"finished": "0"}, "updated": "2026-11-30T01:00:00+00:00"}
    ours = {"live": {"finished": "2"}, "history": {"finished": "0"}, "updated": "2026-11-30T02:00:00+00:00"}
    theirs = {"live": {"finished": "1"}, "history": {"finished": "1"}, "updated": "2026-11-30T01:30:00+00:00"}
    m = merge(base, ours, theirs)
    check(m["live"]["finished"] == "2" and m["history"]["finished"] == "1", "each bot keeps its own status entry")
    check(m["updated"] == "2026-11-30T02:00:00+00:00", "the later 'updated' wins")
    v1 = {"at": "b", "held": [1], "recent": [{"at": "b", "held": [1]}, {"at": "a"}]}
    v2 = {"at": "c", "held": [], "recent": [{"at": "c", "held": [2]}, {"at": "a"}]}
    m = merge({"at": "a", "recent": [{"at": "a"}]}, v1, v2)
    check([r["at"] for r in m["recent"]] == ["c", "b", "a"] and m["at"] == "c" and m["held"] == [], "validation logs keep both histories")


def test_pick():
    from pipeline import run

    def pick(now, **env):
        for k in ("GITHUB_EVENT_NAME", "CRON", "JOBS"):
            os.environ.pop(k, None)
        os.environ.update(env)
        return run.pick(datetime.fromisoformat(now))
    check(pick("2026-11-30T15:07:00+00:00", GITHUB_EVENT_NAME="workflow_dispatch", JOBS="market fed") == ["market", "fed"],
          "a scheduler dispatch runs the jobs it names")
    check(pick("2026-11-26T15:07:00+00:00", GITHUB_EVENT_NAME="schedule", CRON="7 13-21 * * 1-5") == ["fed"],
          "the hourly market job is skipped on an NYSE holiday")
    check(pick("2026-11-26T22:07:00+00:00", GITHUB_EVENT_NAME="workflow_dispatch", JOBS="market fed") == ["market", "fed"],
          "holiday headlines still refresh at 22 UTC")
    check(pick("2026-11-30T21:37:00+00:00", GITHUB_EVENT_NAME="schedule", CRON="37 21 * * 1-5") == ["market"],
          "the after-close cron runs the market job")
    check(pick("2026-11-30T15:07:00+00:00", GITHUB_EVENT_NAME="workflow_dispatch", JOBS="market rm") == ["market"],
          "unknown job names are dropped")


def test_holiday_lists_match():
    """The page clock in assets/dc-runtime.js keeps a copy of the NYSE list; it must match pipeline/nyse.py."""
    import re
    from pathlib import Path
    from pipeline import jobs, nyse
    js = (Path(__file__).resolve().parent.parent / "assets" / "dc-runtime.js").read_text()
    block = js[js.index("F.NYSE = {"):]
    block = block[:block.index("};")]
    hol = set(re.findall(r"'(\d{4}-\d{2}-\d{2})'", block[:block.index("early:")]))
    early = set(re.findall(r"'(\d{4}-\d{2}-\d{2})'", block[block.index("early:"):]))
    check(hol == set(nyse.HOLIDAYS) and early == set(nyse.EARLY_CLOSE), "page clock holidays match pipeline/nyse.py")
    check(set(jobs.HOLIDAYS) == set(nyse.HOLIDAYS) and set(jobs.EARLY_CLOSE) == set(nyse.EARLY_CLOSE),
          "the data bots read the same holiday list")


if __name__ == "__main__":
    for t in (test_redact, test_clock, test_merge, test_pick, test_holiday_lists_match):
        t()
    print("all pipeline tests passed")
