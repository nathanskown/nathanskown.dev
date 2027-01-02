"""Small offline tests for the data pipeline's plumbing (no network):  python3 tools/test_pipeline.py

Covers secret redaction in error text, the NYSE stale-data clock, the status-file merge driver and job picking.
"""
import json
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
    js = (Path(__file__).resolve().parent.parent / "worker" / "nyse.js").read_text()
    check(set(re.findall(r'"(\d{4}-\d{2}-\d{2})"', js)) == set(nyse.HOLIDAYS), "worker/nyse.js holidays match pipeline/nyse.py")
    page = (Path(__file__).resolve().parent.parent / "status" / "index.html").read_text()
    page = page[page.index("var HOLIDAYS = ["):]
    check(set(re.findall(r"'(\d{4}-\d{2}-\d{2})'", page[:page.index("]")])) == set(nyse.HOLIDAYS), "status page holidays match pipeline/nyse.py")
    check(set(jobs.HOLIDAYS) == set(nyse.HOLIDAYS) and set(jobs.EARLY_CLOSE) == set(nyse.EARLY_CLOSE),
          "the data bots read the same holiday list")


def test_earnings_feed_down():
    """Nasdaq down: reporters without an EPS stay listed, the file says the source is down, and once it answers again the
    missed days are asked for."""
    from datetime import date
    from pipeline import jobs
    d0 = date(2026, 12, 22)
    row = {"sym": "MU", "name": "Micron", "date": "2026-12-17", "when": "AMC", "mcap": 9e11, "est": 38.2, "eps": None, "surprise": None, "nEst": 9, "lastYearEps": 4.8, "fq": "Nov/2026"}
    files = {"earnings_cache.json": {"days": {"2026-12-17": [dict(row)]}, "movesV": 2, "lastOk": "2026-12-17T15:00:00+00:00"}}
    asked = []

    def down(*args):
        raise RuntimeError("timed out")

    def up(day):
        asked.append(day)
        return [{**row, "eps": 40.0, "surprise": 4.7}] if day == "2026-12-17" else []
    fakes = {"today": lambda: d0, "read": lambda p, default=None: files.get(p, default), "write": files.__setitem__,
             "ny_now": lambda: datetime.fromisoformat("2026-12-22T13:00:00-05:00"), "_pending_releases": lambda p: None,
             "headline_themes": lambda: {}, "_release": lambda *a: None, "_gaap": lambda *a: None}
    keep = {k: getattr(jobs, k) for k in fakes}
    keep_day, keep_save, keep_chart = jobs.mi.earnings_day, jobs.sec.save_releases, jobs.mk.chart
    keep_filed = jobs.sec.results_filed
    jobs.sec.results_filed = lambda day: {}
    try:
        for k, v in fakes.items():
            setattr(jobs, k, v)
        jobs.sec.save_releases, jobs.mk.chart = (lambda: None), down
        jobs.mi.earnings_day = down
        jobs.earnings({"sp500": ["MU"], "sectors": {}})
        out = files["earnings.json"]
        check([x["sym"] for x in out["pending"]] == ["MU"] and not out["feed"]["ok"] and out["feed"]["lastOk"] == "2026-12-17T15:00:00+00:00",
              "with the earnings source down, a five-day-old reporter stays listed and the last good time is kept")
        jobs.mi.earnings_day = up
        jobs.earnings({"sp500": ["MU"], "sectors": {}})
        out = files["earnings.json"]
        check("2026-12-17" in asked and out["feed"]["ok"] and not out["pending"] and out["progress"]["reported"] == 1,
              "once the source answers, the missed day is asked for again and its result is filled in")
        files["earnings_cache.json"] = {"days": {"2026-12-17": [dict(row)]}}
        jobs.mi.earnings_day = lambda day: down(day) if day in ("2026-12-17", "2026-12-24") else []
        jobs.earnings({"sp500": ["MU"]})
        result = files["earnings.json"]
        check(result["feed"]["partial"] and not result["feed"]["ok"] and
              result["feed"]["failedDates"] == ["2026-12-17", "2026-12-24"] and
              result["pending"][0]["sym"] == "MU", "partial failure preserves overdue reports and flags missing dates")
        # No previously scheduled row: an empty fallback must survive an hourly
        # refresh as a retry, then become a real result on the next daily run.
        files["earnings_cache.json"] = {"days": {}, "retryDates": []}
        jobs.mi.earnings_day = down
        jobs.earnings({"sp500": ["MU"]})
        jobs.mi.earnings_day = up
        jobs.earnings({"sp500": ["MU"]}, live=True)
        asked.clear()
        jobs.earnings({"sp500": ["MU"]})
        check("2026-12-17" in asked and files["earnings.json"]["progress"]["reported"] == 1,
              "an outage before a first reading is repaired after service returns")
        asked.clear()
        jobs.earnings({"sp500": ["MU"]})
        check("2026-12-16" not in asked and "2026-12-17" not in asked,
              "confirmed empty and complete dates stop retrying")
        files["earnings_cache.json"] = {"days": {"2026-12-17": []}}
        asked.clear()
        jobs.earnings({"sp500": ["MU"]})
        check("2026-12-17" in asked, "legacy empty dates get a recovery check")
    finally:
        for k, v in keep.items():
            setattr(jobs, k, v)
        jobs.mi.earnings_day, jobs.sec.save_releases, jobs.mk.chart = keep_day, keep_save, keep_chart
        jobs.sec.results_filed = keep_filed


def test_form4_issuer():
    """A company's own trades in other companies are not insider trades in its stock."""
    from pipeline import src_sec as sec
    xml = """<ownershipDocument><issuer><issuerCik>0000797468</issuerCik></issuer><reportingOwner><reportingOwnerId><rptOwnerName>BERKSHIRE HATHAWAY INC</rptOwnerName></reportingOwnerId></reportingOwner>
    <nonDerivativeTable><nonDerivativeTransaction><transactionDate><value>2026-12-18</value></transactionDate><transactionCoding><transactionCode>P</transactionCode></transactionCoding>
    <transactionAmounts><transactionShares><value>100</value></transactionShares><transactionPricePerShare><value>50</value></transactionPricePerShare></transactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>"""
    keep, sec.get = sec.get, lambda *a, **k: xml.encode()
    try:
        check(sec.form4(1067983, "x", "f.xml") == [] and len(sec.form4(797468, "x", "f.xml")) == 1, "a Form 4 counts only for the company it names")
    finally:
        sec.get = keep


def test_calendar_shape():
    from unittest.mock import patch
    from pipeline import src_misc
    for reply in ({"data": None}, {"message": "error"}, {"data": {"rows": [None]}},
                  {"data": {"rows": [{"symbol": 1}]}}, {"data": {"rows": {}}}):
        with patch.object(src_misc, "get", return_value=reply):
            try:
                src_misc.earnings_day("2026-12-24")
            except ValueError:
                continue
            raise AssertionError("invalid reply accepted as an empty day")
    with patch.object(src_misc, "get", return_value={"data": {"rows": []}}):
        check(src_misc.earnings_day("2026-12-24") == [], "confirmed empty day")
    # Nasdaq's normal reply for a day with no reports: rows are null, status 200, and it names the day
    empty = {"data": {"asOf": "Fri, Dec 25, 2026", "headers": None, "rows": None}, "message": None, "status": {"rCode": 200}}
    with patch.object(src_misc, "get", return_value=empty):
        check(src_misc.earnings_day("2026-12-25") == [], "a holiday's null rows are a confirmed empty day")
        try:
            src_misc.earnings_day("2026-12-28")
        except ValueError:
            pass
        else:
            raise AssertionError("an empty reply for a different day was accepted")
    for bad in ({"data": {"rows": None}}, {"data": {"rows": None}, "status": {"rCode": 400}}, {"data": {"asOf": "Fri, Dec 25, 2026"}, "status": {"rCode": 200}}):
        with patch.object(src_misc, "get", return_value=bad):
            try:
                src_misc.earnings_day("2026-12-25")
            except ValueError:
                continue
            raise AssertionError("an unrecognised empty reply was accepted")


def test_malformed_day_retries():
    """The whole earnings job on raw Nasdaq replies: a malformed row costs that day only, keeps the saved report, marks
    the source incomplete and is asked for again; an empty holiday is not."""
    from datetime import date
    from unittest.mock import patch
    from pipeline import jobs, net, src_misc
    saved = {"sym": "MU", "name": "Micron", "date": "2026-12-17", "when": "AMC", "mcap": 9e11, "est": 38.2, "eps": None, "surprise": None, "nEst": 9, "lastYearEps": 4.8, "fq": "Nov/2026"}
    files = {"earnings_cache.json": {"days": {"2026-12-17": [dict(saved)]}, "movesV": 2}}
    good = {"symbol": "MU", "name": "Micron", "time": "time-after-hours", "marketCap": "$900,000,000,000", "epsForecast": "$38.20", "eps": "$40.00", "surprise": "4.7", "noOfEsts": "9"}
    asked, broken = [], [True]

    def reply(url, params=None, **kw):
        if "calendar/earnings" not in url:
            raise RuntimeError("offline")
        day = params["date"]
        asked.append(day)
        if day == "2026-12-17":
            return {"data": {"rows": [good, None] if broken[0] else [good]}, "status": {"rCode": 200}}
        return {"data": {"rows": None}, "status": {"rCode": 200}}
    fakes = {"today": lambda: date(2026, 12, 22), "read": lambda p, default=None: files.get(p, default), "write": files.__setitem__,
             "ny_now": lambda: datetime.fromisoformat("2026-12-22T13:00:00-05:00"), "_pending_releases": lambda p: None,
             "headline_themes": lambda: {}, "_release": lambda *a: None, "_gaap": lambda *a: None}

    def offline(*a, **k):
        raise RuntimeError("offline")
    with patch.multiple(jobs, **fakes), patch.object(src_misc, "get", reply), patch.object(jobs.mk, "chart", offline), patch.object(jobs.sec, "save_releases", lambda: None), \
            patch.object(jobs.sec, "results_filed", lambda day: {}):
        jobs.earnings({"sp500": ["MU"]})
        out = files["earnings.json"]
        check(out["feed"]["failedDates"] == ["2026-12-17"] and out["pending"][0]["sym"] == "MU", "a malformed row marks its day and keeps the saved report")
        broken[0] = False
        asked.clear()
        jobs.earnings({"sp500": ["MU"]})
        out = files["earnings.json"]
        check("2026-12-17" in asked and out["feed"]["ok"] and out["progress"]["reported"] == 1, "the day is asked for again and repaired")
        bars, sc = out["bars"], out["score"]
        check(len(bars) == sc["n"] and [b[2] for b in bars].count("beat") == sc["beats"] and all(b[0] == "MU" for b in bars), "one bar per scored report")
        asked.clear()
        jobs.earnings({"sp500": ["MU"]})
        check("2026-12-16" not in asked, "confirmed empty days are not asked for again")
    net.STATUS.clear()


def test_market_sessions():
    """Same cases as worker/test/session.test.mjs: price, change and chart must describe one session."""
    from pipeline import src_market as mk
    at = lambda s: int(datetime.fromisoformat(s + "-05:00").timestamp())  # noqa: E731
    days = [(at("2026-12-17T09:30"), 7196.6), (at("2026-12-18T09:30"), 7301.33), (at("2026-12-21T09:30"), 7349.16), (at("2026-12-22T09:30"), None)]
    ch = {"t": [at("2026-12-22T09:30"), at("2026-12-22T15:55")], "c": [7320, 7315.88]}
    meta = lambda p, t, prev: {"regularMarketPrice": p, "regularMarketTime": at(t), "chartPreviousClose": prev}  # noqa: E731
    q = mk.quote_from_chart({**ch, "meta": meta(7318.07, "2026-12-22T16:36", 7301.33)}, days, True)
    check(q["prev"] == 7349.16 and q["pct"] == -0.423, "a two-session-old previous close is replaced by the prior day's bar")
    q = mk.quote_from_chart({**ch, "meta": meta(7349.16, "2026-12-21T16:00", 7301.33)}, days, True)
    check(q["price"] == 7315.88 and q["time"] == at("2026-12-22T15:55"), "a price rolled back behind its chart gives way to the last bar")
    check(mk.prev_close(days, at("2026-12-22T16:00"), None, nyse.prev_trading_day(datetime(2026, 12, 22).date())) == 7349.16, "the bar must be the prior NYSE session")
    gap = [days[1], (at("2026-12-22T09:30"), 1.0)]
    check(mk.quote_from_chart({**ch, "meta": meta(7318.07, "2026-12-22T16:36", 7301.33)}, gap, True)["pct"] is None, "a missing session leaves the change blank")
    check(mk.prev_close([(1, 40000.0), (2, 44984.32), (3, None), (4, 47018.0)], 5, 44984.32) is None, "an older close is not accepted as yesterday's")
    from pipeline import jobs
    old = {"price": 7318.07, "prev": 7301.33, "pct": 0.229, "time": at("2026-12-22T16:36"), "t": [at("2026-12-22T16:00")], "c": [7318.07]}
    new = {"price": 7315.88, "prev": 7349.16, "pct": -0.453, "time": at("2026-12-22T15:55"), "t": [at("2026-12-22T15:55")], "c": [7315.88]}
    out = jobs.keep_newer(new, old)
    check(out["price"] == 7318.07 and out["prev"] == 7349.16 and out["pct"] == -0.423 and out["c"] == [7318.07], "the later close on file stays, with the right comparison")
    check(jobs.keep_newer({**new, "time": at("2026-12-23T09:35")}, old)["price"] == 7315.88, "a new session's price replaces it")
    after = [(at("2026-11-25T09:30"), 10.0), (at("2026-11-27T09:30"), 11.0)]
    check(mk.prev_close(after, at("2026-11-27T13:00"), None, nyse.prev_trading_day(datetime(2026, 11, 27).date())) == 10.0, "after a holiday and on an early close")


def test_missing_session():
    """Dec 23, 2026: Yahoo's daily bars had no Dec 22 for any stock, and two-day moves were shown as one day's."""
    from pipeline import src_market as mk, src_screen as sc
    at = lambda s: int(datetime.fromisoformat(s + "-05:00").timestamp())  # noqa: E731
    days, now = [(at("2026-12-18T09:30"), 324.33), (at("2026-12-21T09:30"), 322.41), (at("2026-12-23T09:30"), 278.68)], at("2026-12-23T16:00")
    prior = mk.prior_session(now)
    check(mk.prev_close(days, now, 277.71, prior) == 277.71, "an absent session uses the quoted close")
    check(mk.prev_close(days, now, 322.41, prior) is None and mk.prev_close(days, now, None, prior) is None, "never the session before it")
    hist = {s: ([x for _, x in days], [t for t, _ in days]) for s in ("CDNS", "XXX")}
    hist["OK"] = ([1.0, 2.0], [at("2026-12-22T09:30"), now])
    asked = []
    blank = sc.fill_prior_close(hist, lambda syms: asked.extend(syms) or {"CDNS": {"prev": 277.71}})
    check(asked == ["CDNS", "XXX"] and blank == {"XXX"}, "only stocks with a gap are looked up; one with no answer is left blank")
    check(sc.price_features(*hist["CDNS"])["d1"] == 0.35 and len(hist["OK"][0]) == 2, "the screener's 1-day change is one day")


def test_results_search_retries():
    """The SEC search fails on some pages at random; the day is still read in full, and a real outage still raises."""
    from unittest.mock import patch
    from pipeline import src_sec as sec
    docs = [{"_source": {"items": ["2.02"], "ciks": [str(i)], "adsh": str(i)}} for i in range(269)]

    def reply(url, params=None, **kw):
        if params["from"] == 200:
            raise RuntimeError("HTTP 500")
        return {"hits": {"total": {"value": 269}, "hits": docs[params["from"]:params["from"] + 100]}}

    def down(*a, **k):
        raise RuntimeError("HTTP 500")
    with patch.object(sec, "get", reply):
        check(len(sec.results_filed("2026-02-24")) == 269, "a failed page is read from a little earlier")
    with patch.object(sec, "get", down):
        try:
            sec.results_filed("2026-02-24")
            check(False, "an outage raises")
        except RuntimeError:
            check(True, "an outage raises")

    # through the real request code: page errors use up one strike per day, not one per retry; a rate limit always counts
    from pipeline import net

    class Reply:
        def __init__(self, code, body=None):
            self.status_code, self.body = code, body

        def json(self):
            return self.body

    def page(url, params=None, **kw):
        return Reply(500) if 100 < params["from"] <= 200 and params["from"] > 140 else Reply(200, reply(url, {"from": params["from"]}))
    for code, strikes in ((500, 1), (429, 3)):
        with patch.dict(net._dead, clear=True), patch.object(net.time, "sleep", lambda s: None), \
             patch.object(net.SESSION, "get", lambda *a, **k: Reply(code)):
            try:
                sec.results_filed("2026-02-24")
            except RuntimeError:
                pass
            check(net._dead.get("efts.sec.gov") == strikes, f"HTTP {code}: {strikes} strike(s) for a failed day")
    with patch.dict(net._dead, clear=True), patch.object(net.time, "sleep", lambda s: None), patch.object(net.SESSION, "get", page):
        check(len(sec.results_filed("2026-02-24")) == 269, "four failed tries in a row do not end the search")


def test_spark_movers():
    """The movers and breadth step reads every field _spark returns (a changed shape once failed every run unseen)."""
    from unittest.mock import patch
    from pipeline import src_market as mk
    at = lambda s: int(datetime.fromisoformat(s + "-05:00").timestamp())  # noqa: E731
    t0, t1 = at("2026-12-21T09:30"), at("2026-12-22T16:00")

    def reply(url, params=None, **kw):
        ts, cl = ([t1], [110.0]) if params["range"] == "1d" else ([t0, t1], [100.0, 110.0])
        return {"spark": {"result": [{"symbol": s, "response": [{"meta": {"regularMarketPrice": 110.0, "regularMarketTime": t1, "chartPreviousClose": 100.0},
                "timestamp": ts, "indicators": {"quote": [{"close": cl}]}}]} for s in params["symbols"].split(",")]}}
    with patch.object(mk, "get", reply):
        out = mk.spark(["AAA", "BBB"])
    check(set(out) == {"AAA", "BBB"} and out["AAA"]["pct"] == 10.0 and out["AAA"]["prev"] == 100.0, "spark returns each symbol's move against its prior close")


def test_sec_reports_fill_gaps():
    """Days the calendar cannot deliver are filled from results filings, once per quarter and never twice."""
    from pipeline import jobs
    old = {"sym": "PAYX", "date": "2026-09-25", "eps": 1.2}
    days = {"2026-09-25": [old], "2026-11-20": [{"sym": "NKE", "date": "2026-11-20", "eps": 0.5}], "2026-12-18": []}
    jobs.add_sec_reports(days, ["2026-12-18", "2026-12-21"], {"PAYX", "NKE", "CCL"}, {"PAYX": "Paychex"},
                         lambda day: {1: "a", 2: "b", 9: "c"} if day == "2026-12-18" else {1: "d"}, {"PAYX": 1, "NKE": 2, "CCL": 3})
    check([x["sym"] for x in days["2026-12-18"]] == ["PAYX"], "a filing lists its company; a mid-quarter update and an unknown filer do not")
    check(days["2026-12-18"][0]["eps"] is None and days["2026-12-18"][0]["name"] == "Paychex", "the EPS stays blank, never guessed")
    check(not days.get("2026-12-21"), "the same report is not listed twice")


def test_holder_rules():
    """Turnover counts each trade once; hand-checked styles win; every company gets a sector; names are tidied."""
    from pipeline import own13f as o, src_sec as sec
    for name, want in (("Massachusetts Financial Services Co.", o.STYLE_ACTIVE), ("Voloridge Investment Management, LLC", o.STYLE_HEDGE),
                       ("Moore Capital Management, LP", o.STYLE_HEDGE), ("Tudor Investment Corp", o.STYLE_HEDGE), ("Northern Trust Corp", o.STYLE_INDEX),
                       ("Principal Securities, Inc.", o.STYLE_WEALTH)):
        check(o.holder_style(name, [3000, 1e9, 0]) == want, f"{name} is {want}")
    check(o.pretty_manager("REINHART PARTNERS, LLC.") == "Reinhart Partners, LLC" and o.pretty_manager("ADAGE CAPITAL PARTNERS GP, L.L.C.") == "Adage Capital Partners GP, LLC", "legal suffixes are tidied")
    check(sec.sector_of(7372) == "Information Technology" and sec.sector_of(6022) == "Financials" and sec.sector_of(6770) is None, "SIC codes map to sectors; shells get none")


def test_one_class():
    from pipeline import own13f as o
    cik, held = {"GOOG": 1, "GOOGL": 1, "BRK-A": 2, "BRK-B": 2, "JPM": 3}, {"GOOG": 5, "GOOGL": 9, "BRK-A": 1, "BRK-B": 8, "JPM": 7}
    check(o.one_class(list(cik), cik, held, 1) == ["BRK-B", "JPM"], "one share class per company, never the stock's own")
    for n, want in (("Dimensional", o.STYLE_HEDGE), ("Holocene Advisors, LP", o.STYLE_HEDGE), ("Rafferty Asset Management, LLC", o.STYLE_INDEX),
                    ("APG Asset Management N.V.", o.STYLE_PENSION), ("Grantham, Mayo, van Otterloo & Co. LLC", o.STYLE_HEDGE), ("Wellington", o.STYLE_ACTIVE), ("Royce & Associates LP", o.STYLE_ACTIVE)):
        check(o.holder_style(n, [500, 1e9, 0]) == want, f"{n} is {want}")


def test_fill_targets():
    from pipeline import own13f as o
    style = lambda g: o.STYLE_INDEX if g == "ETF" else o.STYLE_ACTIVE  # noqa: E731
    sector = [{"A": 5, "B": 9, "Owner": 9, "ETF": 9} for _ in range(6)] + [{"B": 1}]
    own = [{"n": "A", "peers": 5, "of": 8, "style": o.STYLE_ACTIVE}]
    out = o.fill_targets(own, {"Owner"}, sector, set(), style_of=style)
    check([t["n"] for t in out] == ["A", "B"] and out[0] == own[0] and out[1]["wide"] and out[1]["of"] == 7,
          "sector matches follow the industry ones, marked, with no repeats, owners or index funds")
    many = [{f"M{i}": 1 for i in range(30)} for _ in range(6)]
    check(len(o.fill_targets(own, set(), many, set(), style_of=style)) == 10, "a filled list stops at ten names")
    check(o.fill_targets(own, set(), sector[:3], set(), style_of=style) == own, "too few sector peers adds nothing")


def test_no_betting_fields():
    """What pages load holds nothing worked out from betting prices; the private copy keeps it."""
    from unittest.mock import patch
    import validate_data as v
    from pipeline.sports import nflprops
    from pipeline.sports.run import public_status
    job = {"sources":{"board":{"result":{"week":3,"book":{"record":{}}, "kalshiRecord":{}}}}}
    public_status({"daily":job,"updated":"today"})
    check(job["sources"]["board"]["result"] == {"week":3}, "status only publishes board counts")
    kept = {}
    board = {"updated": "x", "book": {"roi": 1}, "kalshiEdges": [1], "kalshiRecord": {}, "backtest": {"totals": {"mae": 10, "lineMae": 9, "ou": [1, 2]}},
             "props": [{"player": "A", "market": "rec_yds", "espn": "1", "median": 5, "kalshi": {"p": .5}}]}
    with patch.object(nflprops, "write", lambda n, o: kept.update({n: o})):
        out = nflprops.public_board(board)
    c = v.Checks()
    v.no_betting(out, c, "t")
    check(not c.fails and out["props"][0]["median"] == 5 and out["backtest"]["totals"] == {"mae": 10}, "the public board has no betting fields")
    check(kept["props/_book_nfl.json"]["kalshi"][0]["p"] == .5, "the private copy keeps them")
    c = v.Checks()
    v.no_betting(board, c, "t")
    check(bool(c.fails), "a public file with betting fields is held back")
    root = Path(__file__).resolve().parent.parent
    keep, sync = (root / ".gitignore").read_text(), (root / "tools/private_data.sh").read_text()
    for p in ("model/lines_*", "model/_totals_line_*", "model/_tuned_market.json", "props/_book_*", "track/_*"):
        check(f"data/sports/{p}" in keep and f"data/sports/{p}" in sync, f"{p} is kept out of the public repo and saved to the private one")


def test_releases_landed():
    from pipeline import jobs
    cal = [{"name": "GDP", "date": "2026-12-23", "at": "2026-12-23T08:30:00-05:00", "et": "8:30"}]
    sid = jobs.RELEASE_SERIES["GDP"][0]
    now = datetime.fromisoformat("2026-12-23T09:00:00-05:00")
    prev = {"releaseBase": {"2026-12-23|GDP": {s: "2026-07-01|2.1" for s in jobs.RELEASE_SERIES["GDP"]}}}
    got = lambda v: jobs.releases_today(cal, {s: v for s in jobs.RELEASE_SERIES["GDP"]}, prev, now)[0][0]["landed"]  # noqa: E731
    check(got("2026-07-01|2.3") and not got("2026-07-01|2.1"), "a revised figure for the same quarter counts as landed")
    old = {"releaseBase": {"2026-12-23|GDP": {s: "2026-07-01" for s in jobs.RELEASE_SERIES["GDP"]}}}
    check(not jobs.releases_today(cal, {s: "2026-07-01|2.1" for s in jobs.RELEASE_SERIES["GDP"]}, old, now)[0][0]["landed"], "an older baseline without the figure still works")


def test_industry_peers():
    """The call list compares a stock with its own SEC industry first, then its major group, then the broad sector."""
    from pipeline import own13f as o
    sic = {"ME": 3585}
    cap = {"ME": 5e9}
    for i in range(9):
        sic[f"M{i}"], cap[f"M{i}"] = 3585, (i + 1) * 1e9        # same 3-digit industry (refrigeration and heating)
        sic[f"R{i}"], cap[f"R{i}"] = 5812, 5e9                  # restaurants: the same broad sector in some lists
    peers, basis = o.industry_peers("ME", sic, list(sic), cap, n=5)
    check(basis == "industry" and set(peers) <= {f"M{i}" for i in range(9)} and peers[0] == "M4", "peers come from the same industry, closest in size")
    few = {k: v for k, v in sic.items() if not k.startswith("M") or k in ("M0", "M1")}
    check(o.industry_peers("ME", few, list(few), cap) == (None, None), "too few industry peers: fall back to the sector")
    check(o.pretty_manager("IEQ CAPITAL, LLC") == "IEQ Capital, LLC" and o.pretty_manager("FIL LTD") == "FIL Ltd.", "investor acronyms keep their capitals")


def test_earnings_relay():
    """When Nasdaq doesn't answer the runner, the same calendar day comes through the site's Worker relay."""
    from unittest.mock import patch
    from pipeline import src_misc
    row = {"symbol": "PAYX", "name": "Paychex", "time": "time-pre-market", "marketCap": "$45,000,000,000", "epsForecast": "$1.22"}
    asked = []

    def reply(url, params=None, **kw):
        asked.append(url)
        if "api.nasdaq.com" in url:
            raise RuntimeError("ReadTimeout")
        return {"data": {"asOf": "Tue, Dec 22, 2026", "rows": [row]}, "status": {"rCode": 200}}
    with patch.object(src_misc, "get", reply):
        out = src_misc.earnings_day("2026-12-22")
    check(len(asked) == 2 and asked[1] == src_misc.EARNINGS_RELAY and out[0]["sym"] == "PAYX" and out[0]["when"] == "BMO", "a timed-out day is read through the relay")

    def both_down(url, params=None, **kw):
        raise RuntimeError("ReadTimeout" if "nasdaq" in url else "relay 503")
    with patch.object(src_misc, "get", both_down):
        try:
            src_misc.earnings_day("2026-12-22")
            check(False, "both down raises")
        except RuntimeError as e:
            check("ReadTimeout" in str(e), "with both down, the error reported is Nasdaq's own")


def test_estimated_dates():
    """No calendar date: last year's results-filing day, 52 weeks on, marked estimated; never over a known date."""
    from datetime import date
    from pipeline import jobs
    ly = {"2025-12-30": [1], "2026-01-02": [4], "2026-01-13": [2, 3]}
    cik_of = {"STZ": 1, "JPM": 2, "XOM": 3, "WBA": 4}
    sp = {"STZ", "JPM", "WBA"}
    known = [{"sym": "JPM", "date": "2027-01-12"}]
    out = {x["sym"]: x for x in jobs.estimated_dates(known, ly, sp, {"STZ": "Constellation Brands"}, cik_of, {"STZ": 4e10}, date(2026, 12, 23), date(2027, 2, 21))}
    check(out["STZ"]["date"] == "2026-12-29" and out["STZ"]["dateEst"] and out["STZ"]["lastYear"] == "2025-12-30" and out["STZ"]["mcap"] == 4e10,
          "last year's day, 52 weeks on, is marked estimated")
    check(out["WBA"]["date"] == "2027-01-04", "an estimate that lands on New Year's Day moves to the next trading day")
    check("JPM" not in out, "a company with a known date gets no estimate")
    check("XOM" not in out, "only S&P 500 members are estimated")
    check(not jobs.estimated_dates([], {"2025-12-01": [1]}, sp, {}, cik_of, {}, date(2026, 12, 23), date(2027, 2, 21)), "an estimate already past is dropped")

    two = {"2026-01-12": [1], "2026-01-13": [2], "2026-02-23": [1]}
    out = {x["sym"]: x["date"] for x in jobs.estimated_dates([], two, sp, {}, cik_of, {}, date(2026, 12, 23), date(2027, 3, 1))}
    check(out == {"STZ": "2027-02-22", "JPM": "2027-01-12"}, "a January preview gives way to the full report; a bank's early report stays")
    one = {x["sym"]: x["date"] for x in jobs.estimated_dates([], two, sp, {}, cik_of, {}, date(2026, 12, 23), date(2027, 1, 31))}
    check(one == {"JPM": "2027-01-12"}, "a preview date is not shown even when the full report is past the window")

    asked = []
    store = {"2025-12-24": [9], "2025-11-01": [8]}
    jobs.last_year_filings(store, date(2026, 12, 23), lambda d: asked.append(d) or {7: "acc"}, date(2027, 1, 2), cap=3)
    check(asked == ["2025-12-25", "2025-12-26", "2025-12-29"], "each past weekday is asked for once, capped per run")
    check(store["2025-12-25"] == [7] and "2025-11-01" not in store, "answers are kept; days over a year old are dropped")


def test_announced_dates():
    """A company's own press release that sets its results date counts as confirmed; its results release does not."""
    from datetime import date
    from pipeline import jobs, src_misc
    d0 = date(2026, 12, 23)
    check(src_misc.announced_date("Acme Corp to Report Fourth Quarter Results on Thursday, January 28, 2027, before the market opens", d0) == ("2027-01-28", "BMO"),
          "a date set in a release title is read, with its time")
    check(src_misc.announced_date("Acme Announces Fourth Quarter Earnings Release Date. Acme will release results after the market closes on February 4", d0) == ("2027-02-04", "AMC"),
          "a date with no year is taken as the next one")
    check(src_misc.announced_date("Acme Reports Third Quarter Results for the quarter ended November 30, 2026", d0) is None, "a results release is not a date announcement")
    check(src_misc.announced_date("Acme to host investor day on January 12, 2027", d0) is None, "an event that isn't results is ignored")
    ann = {}
    jobs._note_announced(ann, {"title": "Acme Corp (NYSE: ACME) to Report Fourth Quarter Results on January 28, 2027", "summary": "", "link": "https://example.com/r"}, d0)
    check(ann.get("ACME", {}).get("date") == "2027-01-28", "the date is kept under the ticker the release names")
    rows = jobs.announced_rows({"ACME": {"date": "2027-01-28", "when": "BMO"}, "OLD": {"date": "2026-12-01"}, "CAL": {"date": "2027-01-20"}},
                               [{"sym": "CAL", "date": "2027-01-21"}], {"ACME", "OLD", "CAL"}, {}, {}, d0)
    check([x["sym"] for x in rows] == ["ACME"] and rows[0]["src"] == "press release" and not rows[0].get("dateEst"),
          "announced dates fill in only where the calendar has none, and only ahead")


def test_pending_deal():
    """Same cases as worker/test/worker.test.mjs."""
    from pipeline import src_sec as sec
    f = lambda form, d, items="": {"form": form, "filingDate": d, "items": items}  # noqa: E731
    old = [f("8-K", "2026-10-01", "1.01,2.01"), f("425", "2026-09-17")]
    live = [f("DEFA14A", "2026-12-09"), f("8-K", "2026-12-09", "1.01,5.02,8.01,9.01")] + old
    check(sec.pending_deal(live, "2026-12-23")["filingDate"] == "2026-12-09", "an announced merger is found")
    check(sec.pending_deal(old, "2026-12-23") is None, "an ordinary agreement is not a merger")
    check(sec.pending_deal([f("8-K", "2027-01-05", "1.02")] + live, "2027-01-06") is None, "a merger called off is over")
    meeting = [f("DEFA14A", "2026-06-05"), f("8-K", "2026-06-05", "1.01,9.01"), dict(f("DEF 14A", "2026-04-24"), reportDate="2026-06-05")]
    held = live + [dict(f("DEF 14A", "2026-10-13"), reportDate="2026-11-13")]
    check(sec.pending_deal(held, "2026-12-23")["filingDate"] == "2026-12-09", "a meeting already held doesn't hide a merger")
    check(sec.pending_deal(meeting, "2026-07-01") is None, "annual-meeting papers beside an ordinary agreement are not a merger")
    check(sec.pending_deal(live, "2027-08-01") is None, "200 days on with no merger proxy, soliciting papers stop counting")
    check(sec.deal_cash("for $267.35 per share in cash. About $14.5 billion") == 267.35, "the cash price is read")
    check(sec.deal_cash("$20.00 per share in cash, raised to $21.00 per share in cash") is None, "two prices: say neither")


def test_end_on_quote():
    """Same cases as worker/test/worker.test.mjs."""
    from pipeline.jobs import end_on_quote
    at = lambda s: datetime.fromisoformat(s).timestamp()  # noqa: E731
    bars, late = [at("2026-12-18T09:30:00-05:00"), at("2026-12-21T09:30:00-05:00")], at("2026-12-22T16:00:00-05:00")
    same = at("2026-12-21T16:00:00-05:00")
    check(end_on_quote(bars, [10, 11], {"price": 12, "time": late}) == (bars + [late], [10, 11, 12]), "a late daily bar is filled from the quote")
    check(end_on_quote(bars, [10, 11], {"price": 11.5, "time": same}) == ([bars[0], same], [10, 11.5]), "the same day's bar takes the quote's price")
    check(end_on_quote(bars, [10, 11], {"price": None, "time": late}) == (bars, [10, 11]), "no price: the bars stay as they are")


def test_pick_grid():
    """The Track record page draws one square per graded pick: the string must add up to the record beside it."""
    from pipeline.sports import track
    import validate_data
    rows = [{"p": p, "res": r, "err": 0.0} for p, r in ((0.7, 1.0), (0.7, 0.0), (0.3, 0.0), (0.5, 1.0), (0.8, 0.5))]
    grid, st = "".join(track.mark(r) for r in rows), track.score(rows)
    check(grid == "101--", "right, wrong, right, toss-up, tie")

    class Log(list):
        def ok(self, cond, what):
            if not cond:
                self.append(what)
    good, bad = Log(), Log()
    validate_data.track({"leagues": {"nfl": {"grid": grid, "stats": st}}}, good)
    validate_data.track({"leagues": {"nfl": {"grid": "111--", "stats": st}}}, bad)
    check(not good and bad, "a grid that hides a miss is held back")
    good, bad = Log(), Log()
    sc = {"n": 2, "beats": 1, "misses": 1}
    bars = [["AAA", 2.0, "beat", "2026-10-13"], ["BBB", -1.0, "miss", "2026-10-14"]]
    validate_data.earnings({"score": sc, "bars": bars}, good)
    validate_data.earnings({"score": sc, "bars": bars[::-1]}, bad)
    validate_data.earnings({"score": sc, "bars": bars[:1]}, bad)
    check(not good and len(bad) >= 2, "bars out of order or missing a report are held back")


def test_holds_clear():
    """A held file leaves the log as soon as a newer copy passes, and another job's run does not wipe it early."""
    import subprocess
    import tempfile
    from pathlib import Path
    import validate_data as v
    keep = v.ROOT, v.DATA, v.changed, v.rule_for, sys.argv
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "data").mkdir()
        try:
            v.ROOT, v.DATA, sys.argv = root, root / "data", ["validate_data.py"]
            v.rule_for = lambda rel: lambda d, c: c.ok(d["good"], "bad row")
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)

            def run(**files):
                for name, good in files.items():
                    (root / f"data/{name}.json").write_text(json.dumps({"good": good}))
                v.changed = lambda: [f"data/{n}.json" for n in files]
                v.main()
                return json.loads((root / "data/validation.json").read_text())
            check([h["file"] for h in run(a=False, b=True)["held"]] == ["a.json"], "a bad file is held")
            check(len(run(b=False)["held"]) == 2, "another job's hold is added, not swapped in")
            log = run(a=True)
            check([h["file"] for h in log["held"]] == ["b.json"], "a file that passes again leaves the held list")
            log = run(b=True)
            check(log["held"] == [] and len(log["recent"]) == 2 and log["lastHeld"], "all clear, with the history kept")
            path = root / "data/validation.json"
            old = path.read_text()
            run(a=True)
            check(path.read_text() == old, "a clean run writes nothing new")
        finally:
            v.ROOT, v.DATA, v.changed, v.rule_for, sys.argv = keep


def test_nasdaq_caps():
    from unittest.mock import patch
    from pipeline import src_screen as screen
    rows = [{"symbol":sym, "marketCap":"$1,234", "lastsale":"$5.50"}
            for sym in ["AAPL","MSFT","NVDA","BRK.B"] + [f"T{i}" for i in range(3000)]]
    payload = {"data":{"rows":rows + [None, {"symbol":"BAD", "marketCap":"inf", "lastsale":5}]}}
    with patch.object(screen, "get", return_value=payload) as get:
        caps = screen.nasdaq_caps()
        check(get.call_count == 1 and caps["BRK-B"] == (1234, 5.5) and "BAD" not in caps,
              "Nasdaq relay serves normalized finite quotes in one call")
    for failure in [RuntimeError("timeout"), {"data":{"rows":rows[:25]}}, None]:
        with patch.object(screen, "get", side_effect=[failure, payload]) as get:
            check(len(screen.nasdaq_caps()) == 3004 and get.call_args.args[0].startswith("https://api.nasdaq.com/"),
                  "unavailable or incomplete relay falls back to Nasdaq")
    with patch.object(screen, "get", side_effect=RuntimeError("timeout")):
        try:
            screen.nasdaq_caps()
        except RuntimeError as e:
            check("direct:" in str(e), "both failures are visible in the feed status")
        else:
            raise AssertionError("failed sources were silently accepted")


def test_screen_year():
    from datetime import date
    from unittest.mock import patch
    from pipeline import src_screen as screen
    tags = {key: names[0] for key, _, names, _, _ in screen.CONCEPTS}
    def fake(url, **kwargs):
        rows = []
        for year, cik, rev, ni in [(2025,1,100,10),(2026,1,125,15),(2025,2,20,80)]:
            for key, val in (("rev",rev),("ni",ni)):
                if f"/{tags[key]}/" in url and url.endswith(f"/CY{year}.json"):
                    rows.append(dict(cik=cik, val=val, end=f"{year}-09-30"))
        return {"data":rows}
    errors = []
    with patch.object(screen, "get", fake):
        d = screen.fundamentals(date(2026,12,28), errors)
    check(not errors and d["fyEnd"][1] == "2026-09-30" and d["rev"]["a"][1] == 125
          and d["rev"]["a0"][1] == 100, "latest annual facts use the issuer's year and matching prior period")
    check(d["period"][2] == 2025 and 2 not in d["rev"]["a"], "partial bank revenue is withheld")


def test_screen_not_annual():
    """A trailing-12-month figure from a quarterly report, or net income alone from a proxy, never replaces the last full
    annual report (Amazon, Clorox); a zero under one revenue tag gives way to the real figure (Flowserve)."""
    from datetime import date
    from unittest.mock import patch
    from pipeline import src_screen as screen
    tag = {key: names for key, _, names, _, _ in screen.CONCEPTS}
    facts = [("rev", 2, 2025, 1, 700, "2025-12-31"), ("ni", 0, 2025, 1, 77, "2025-12-31"), ("eps", 0, 2025, 1, 7, "2025-12-31"),
             ("ni", 0, 2026, 1, 134, "2026-09-30"),                                        # trailing twelve months
             ("rev", 3, 2025, 2, 71, "2025-06-30"), ("ni", 0, 2025, 2, 8, "2025-06-30"), ("ni", 0, 2026, 2, 6, "2026-06-30"),  # proxy only
             ("ni", 0, 2025, 3, 5, "2025-12-31"), ("ni", 0, 2026, 3, 6, "2026-12-31"),      # a bank with no revenue line moves on
             ("rev", 1, 2025, 4, 0, "2025-12-31"), ("rev", 3, 2025, 4, 47, "2025-12-31"), ("ni", 0, 2025, 4, 3, "2025-12-31")]
    def fake(url, **kwargs):
        return {"data": [dict(cik=c, val=v, end=e) for k, i, y, c, v, e in facts if f"/{tag[k][i]}/" in url and url.endswith(f"/CY{y}.json")]}
    with patch.object(screen, "get", fake):
        d = screen.fundamentals(date(2027, 1, 2), [])
    check(d["fyEnd"][1] == "2025-12-31" and d["rev"]["a"][1] == 700, "a trailing figure from a quarterly report is not a fiscal year")
    check(d["fyEnd"][2] == "2025-06-30" and d["rev"]["a"][2] == 71, "net income alone from a proxy is not a fiscal year")
    check(d["fyEnd"][3] == "2026-12-31", "a company that never tags revenue still moves to its new year")
    check(d["rev"]["a"][4] == 47, "a zero revenue tag gives way to the real one")


def test_official_schedule():
    """The jobs report and CPI are on the calendar even when FRED has no dates for them."""
    from datetime import date
    from pipeline import jobs
    a, b = date(2027, 1, 1), date(2027, 1, 22)
    got, filled = jobs.fill_releases([], a, b)
    days = {c["name"]: c["date"] for c in got}
    check(days["Jobs report (Employment Situation)"] == "2027-01-08" and days["Consumer Price Index (CPI)"] == "2027-01-13"
          and days["Housing starts"] == "2027-01-20" and "GDP" not in days and len(filled) == 6, "the official schedule fills an empty calendar")
    moved, filled = jobs.fill_releases([{"date": "2027-01-15", "name": "Consumer Price Index (CPI)", "et": "08:30"}], a, b)
    check([c["date"] for c in moved if c["name"] == "Consumer Price Index (CPI)"] == ["2027-01-15"], "FRED's own date for a moved release wins")
    for y, names in jobs.OFFICIAL_SCHEDULE.items():
        check(all(len(d) == 12 for d in names.values()) and all(date(y, m, n).weekday() < 5 for d in names.values() for m, n in enumerate(d, 1)),
              "every scheduled release falls on a weekday")
    check(jobs.schedule_gap(date(2027, 11, 30)) is None and jobs.schedule_gap(date(2027, 12, 1)) == 2028, "next year's schedule is asked for in December")


def test_one_report():
    """Related owners' filings of the same sale count once (Constellation Brands, Nov 16, 2026: real filed figures)."""
    from pipeline import src_sec as sec
    row = lambda acc, sh, left, direct=False, who="x": {"acc": acc, "date": "2026-11-16", "code": "S", "price": 145.0, "shares": sh, "left": left, "direct": direct, "name": who}  # noqa: E731
    lots = [(75000, 3231078), (75000, 3290715), (150000, 4916666), (150000, 2014138)]
    rows = [row("manager", s, n) for s, n in lots] + [row("parent", 450000, 19978521)] + \
        [row(f"lp{i}", s, n, True, f"lp{i}") for i, (s, n) in enumerate(lots)] + [row(f"person{i}", s, n) for i, (s, n) in enumerate(lots)] + \
        [row("two", 75000, 3231078), row("two", 75000, 3290715)]
    got = sec.one_report(rows)
    check(sum(x["shares"] for x in got) == 450000 and {x["name"] for x in got} == {"lp0", "lp1", "lp2", "lp3"}, "one family sale is counted once, under its direct owners")
    two = [row("a", 1000, 5000, True, "a"), row("b", 1000, 9000, True, "b"), row("a", 1000, 4000, True, "a")]
    check(len(sec.one_report(two)) == 3, "different people's equal sales all count")


def test_names_and_tickers():
    from pipeline import notes, src_market
    check(src_market.no_marks("MKS Inc.[18]") == "MKS Inc." and src_market.no_marks("Yum! Brands [a]") == "Yum! Brands", "footnote marks are stripped")
    ch = [{"date": "2026-12-11", "index": "S&P MidCap 400", "sym": "TXCP", "name": "Texas Capital Bancshares[35]", "change": "added"},
          {"date": "2026-12-04", "index": "S&P MidCap 400", "sym": "TCBI", "name": "Texas Capital Bancshares", "change": "removed"}]
    line = notes.index_section({"changes": ch}, "2026-12")["items"][0]
    check("changed its ticker from TCBI to TXCP" in line and "added" not in line, "a ticker change is not an add and a removal")


def test_screen_new_year():
    """January 1 must not blank growth or trailing earnings for companies still to file last year's annual report."""
    from datetime import date
    from unittest.mock import patch
    from pipeline import src_screen as screen
    tags = {key: names[0] for key, _, names, _, _ in screen.CONCEPTS}
    # company 1 has filed through the third quarter of 2026; company 2 has already filed its 2026 annual report
    have = {"CY2024": {1: 80, 2: 50}, "CY2025": {1: 100, 2: 60}, "CY2026": {2: 75},
            **{f"CY2025Q{q}": {1: 20} for q in (1, 2, 3)}, **{f"CY2026Q{q}": {1: 30} for q in (1, 2, 3)}}
    def fake(url, **kwargs):
        period = url.rsplit("/", 1)[1][:-5]
        named = any(f"/{tags[k]}/" in url for k in ("rev", "ni", "eps"))
        return {"data": [dict(cik=c, val=v, end="2026-09-30") for c, v in have.get(period, {}).items()] if named else []}
    with patch.object(screen, "get", fake):
        old, new, may = (screen.fundamentals(d, []) for d in (date(2026, 12, 31), date(2027, 1, 1), date(2027, 5, 3)))
    check(old["epsTtm"] == new["epsTtm"] == {1: 130, 2: 75} and old["ttm"] == new["ttm"], "trailing earnings are the same on January 1 as on December 31")
    check(new["rev"]["a0"] == old["rev"]["a0"] == {1: 80, 2: 60}, "so is the prior year behind the growth columns")
    check(may["epsTtm"] == {2: 75}, "after the annual season a company that never filed gets no stale trailing figure")


def test_year_line():
    from pipeline.jobs import year_line
    day = lambda *a: datetime(*a, 14, 30, tzinfo=timezone.utc).timestamp()
    t, c = [day(2025, 12, 30), day(2025, 12, 31), day(2026, 1, 2), day(2026, 12, 31)], [79, 80, 82, 100]
    y = lambda n: datetime(n, 1, 1, tzinfo=timezone.utc).timestamp()
    check(year_line(t, c, y(2026)) == (t[1:], [80, 82, 100]), "the year-to-date line starts at last year's final close")
    check(year_line(t[2:], c[2:], y(2026))[1] == [82, 100], "listed during the year: it starts at the first close")
    check(year_line(t, c, y(2027)) == ([], []), "no session this year, no line")


def test_year_back():
    from pipeline.jobs import _slice_since
    from pipeline.src_screen import year_back, year_return
    day = lambda *a: datetime(*a, 14, 30, tzinfo=timezone.utc).timestamp()
    t = [day(2025, 12, 30), day(2025, 12, 31), day(2026, 1, 2), day(2026, 12, 31)]
    line = lambda c, t: _slice_since(t, c, year_back(c, t))[1]
    check(line([79, 80, 82, 100], t) == [80, 82, 100] and year_return([79, 80, 82, 100], t) == 25, "the 1-year line starts on the close the 1-year return counts from")
    check(line([79, None, 82, 100], t) == [82, 100] and year_return([79, None, 82, 100], t) == 21.95, "an empty bar a year ago is skipped by both")
    check(line([82, 100], t[2:]) == [82, 100] and year_return([90, 100], [day(2026, 6, 1), t[3]]) is None, "listed during the year: the line starts at the first close, with no 1-year figure")


def test_quoted_premarket():
    import check_freshness as cf
    old = lambda story: cf.PREMARKET.findall(cf.REPORT_TIME.sub(" ", cf.own_words(story)))
    title = "Stocks making the biggest moves premarket: Johnson & Johnson, Okta, NRG & more"
    body = f'OKTA (Information Technology, +7.8%): "{title}" (CNBC). Also among the biggest moves: DDOG.'
    check(not old({"body": body, "sources": [{"t": "CNBC: " + title}]}), "a quoted headline and its source may say premarket")
    check(not old({"body": f'Megacaps rose. Roundup: "{title}".'}), "so may a quoted roundup")
    check(old({"body": body + " Futures point lower."}), "the digest's own old wording beside a quote is still caught")
    check(old({"lede": "Stocks are mixed in premarket trading."}) and old({"points": [{"lead": "What to know before the open"}]}),
          "old wording in the digest's own writing is still caught")
    check(old({"body": 'Traders call it "premarket" drift. OKTA: "Shares jump" (CNBC).'}), "a quoted word that isn't a headline is still caught")


if __name__ == "__main__":
    import test_shares
    test_shares.main()
    for t in (test_nasdaq_caps, test_screen_not_annual, test_official_schedule, test_one_report, test_names_and_tickers, test_screen_year, test_screen_new_year, test_year_line, test_year_back, test_end_on_quote, test_market_sessions, test_calendar_shape, test_malformed_day_retries, test_redact, test_clock, test_merge, test_pick, test_holiday_lists_match, test_earnings_feed_down, test_form4_issuer,
              test_missing_session, test_results_search_retries, test_spark_movers, test_sec_reports_fill_gaps, test_holder_rules, test_industry_peers, test_earnings_relay, test_estimated_dates, test_announced_dates, test_pending_deal, test_pick_grid, test_holds_clear, test_one_class, test_fill_targets, test_no_betting_fields, test_releases_landed, test_quoted_premarket):
        t()
    print("all pipeline tests passed")
