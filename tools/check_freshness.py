"""Stale-data check for nathanskown.dev.

Looks at the data files the pages read and flags anything a visitor would take as current when it isn't:
yesterday's moves shown as today's, an old Digest under today's date, pre-market wording after the open,
companies that already reported still listed as upcoming, and the homepage lagging the close.

    python3 tools/check_freshness.py            # check the files in this repo (what the next deploy will serve)
    python3 tools/check_freshness.py --live     # check what https://nathanskown.dev serves right now
    python3 tools/check_freshness.py --now 2026-11-10T15:30:00Z   # pretend it's another time (testing)
    python3 tools/check_freshness.py --json     # machine-readable output

Only reads; changes nothing. Exit code 1 when anything is STALE, 0 otherwise (WARN alone doesn't fail).
Market times follow New York (NYSE) hours. Holidays live in pipeline/nyse.py (2026-2028); extend the list each year.
"""
import argparse
import json
import re
import ssl
import sys
import urllib.request
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from pipeline.nyse import COVERED_THROUGH, EARLY_CLOSE, HOLIDAYS, stale_after  # noqa: E402  (one holiday list for site and bots)

SITE = "https://nathanskown.dev"
NY = ZoneInfo("America/New_York")
OPEN, CLOSE = time(9, 30), time(16, 0)
STALE_TRADING_MIN = 120   # US index data older than 2 hours of open-market time is stale

# Pre-market wording that is wrong once the session has started.
PREMARKET = re.compile(r"futures point|before the open|ahead of the open|pre-?market|at the open today|"
                       r"set to open|expected to open", re.I)
# Earnings report times ("KR Thu before the open", "reports today before the open") are a schedule, not session
# wording, so they're removed before PREMARKET is matched.
REPORT_TIME = re.compile(r"\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+(?:before the open|after the close)|"
                         r"\breports?\s+(?:today\s+|tomorrow\s+)?(?:before the open|after the close)", re.I)
# Headlines the digest quotes from the news (pipeline/jobs.py writes them as ': "Title" (Source)' or 'Roundup: "Title".').
# They're someone else's words, so "premarket" in one doesn't make the digest's own writing out of date.
QUOTED = re.compile(r': "[^\n]{1,130}?"(?= \([^)]+\)|\.)')
PRIOR_LABEL = re.compile(r"""(>|['"])\s*prior close\s*(<|['"])""", re.I)
FILLER = re.compile(r"no headline in our feed yet", re.I)


# ---------------------------------------------------------------- market clock
def trading_day(d):
    return d.weekday() < 5 and d.isoformat() not in HOLIDAYS


def close_time(d):
    return time(13, 0) if d.isoformat() in EARLY_CLOSE else CLOSE


def prev_trading_day(d):
    d -= timedelta(days=1)
    while not trading_day(d):
        d -= timedelta(days=1)
    return d


class Clock:
    """Where the US stock market is right now, in New York time."""

    def __init__(self, now_utc):
        self.utc = now_utc
        self.ny = now_utc.astimezone(NY)
        self.today = self.ny.date()
        self.is_trading_day = trading_day(self.today)
        t = self.ny.time()
        if not self.is_trading_day:
            self.state = "closed"          # weekend or holiday
        elif t < OPEN:
            self.state = "pre"
        elif t < close_time(self.today):
            self.state = "open"
        else:
            self.state = "post"
        # the session whose moves count as "today's" on the site
        self.session = self.today if self.state in ("open", "post") else prev_trading_day(self.today)
        self.open_at = datetime.combine(self.today, OPEN, NY)
        self.close_at = datetime.combine(self.today, close_time(self.today), NY)

    def minutes_since_open(self):
        return (self.ny - self.open_at).total_seconds() / 60

    def minutes_since_close(self):
        return (self.ny - self.close_at).total_seconds() / 60

    def describe(self):
        words = {"pre": "before the open", "open": "market open", "post": "after the close", "closed": "market closed today"}
        return f"{self.ny:%a %b %d %I:%M %p} New York ({words[self.state]})"


# ---------------------------------------------------------------- refresh timetable
RUN_GRACE = timedelta(minutes=30)   # time for a run to finish and deploy


def last_refresh_due(now_utc, daily=True):
    """Start of the newest refresh-finance run that should be live by now (cron lines in refresh-finance.yml):
    the market job at :07 from 13 to 21 UTC and 21:37 on trading days, plus (daily=True) the 11:17 UTC daily job.
    Overnight nothing runs, so a check made then must not expect data newer than the evening's last run."""
    t = now_utc - RUN_GRACE
    for back in range(12):
        d = (t - timedelta(days=back)).date()
        slots = [(11, 17)] if daily else []
        if trading_day(d):
            slots += [(h, 7) for h in range(13, 22)] + [(21, 37)]
        due = [x for x in (datetime(d.year, d.month, d.day, h, m, tzinfo=timezone.utc) for h, m in slots) if x <= t]
        if due:
            return max(due)
    return t


# ---------------------------------------------------------------- helpers
def parse_ts(v):
    """ISO string or epoch seconds -> aware UTC datetime (None if missing)."""
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return datetime.fromtimestamp(v, timezone.utc)
    try:
        dt = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def ny(dt):
    return dt.astimezone(NY) if dt else None


def fmt(dt):
    return ny(dt).strftime("%a %b %d %I:%M %p ET") if dt else "no time"


def age_min(clock, dt):
    return (clock.utc - dt).total_seconds() / 60 if dt else None


class Loader:
    def __init__(self, live):
        self.live = live
        self.ctx = ssl.create_default_context()

    def json(self, rel):
        try:
            if self.live:
                req = urllib.request.Request(f"{SITE}/{rel}?fresh={int(datetime.now().timestamp())}",
                                             headers={"User-Agent": "nskn-freshness-check/1.0", "Cache-Control": "no-cache"})
                with urllib.request.urlopen(req, timeout=30, context=self.ctx) as r:
                    return json.load(r)
            return json.loads((ROOT / rel).read_text())
        except Exception as e:  # missing file or network trouble is reported, not fatal
            return {"__error__": f"{type(e).__name__}: {e}"}

    def text(self, rel):
        p = ROOT / rel
        return p.read_text() if p.exists() else ""


class Report:
    def __init__(self):
        self.items = []

    def add(self, level, page, msg, fix=""):
        self.items.append({"level": level, "page": page, "msg": msg, "fix": fix})

    def stale(self, page, msg, fix=""):
        self.add("STALE", page, msg, fix)

    def warn(self, page, msg, fix=""):
        self.add("WARN", page, msg, fix)

    def ok(self, page, msg):
        self.add("OK", page, msg)


# ---------------------------------------------------------------- checks
INDEX_TILES = ("spx", "ixic", "dji", "rut")


def check_dashboard(clock, d, r):
    """Index tiles feed the dashboard, the homepage Right Now panel, its ticker and the MKT card."""
    page = "Dashboard + Home"
    if "__error__" in d:
        return r.stale(page, f"dashboard.json could not be read ({d['__error__']})")
    upd = parse_ts(d.get("updated"))
    asof = parse_ts(d.get("asOf"))
    tiles = {t.get("id"): t for t in d.get("tiles") or []}

    for label, ts in (("updated", upd), ("asOf", asof)):
        a = age_min(clock, ts)
        if a is not None and a < -5:
            r.stale(page, f"dashboard.json {label} is {-a:.0f} min in the future ({fmt(ts)}); a clock or time-zone bug")

    if clock.state == "open" and clock.minutes_since_open() > 75:
        a = age_min(clock, upd)
        if a is None or a > 90:
            r.stale(page, f"market data last refreshed {fmt(upd)} ({a:.0f} min ago); it should refresh hourly while the market is open",
                    "check the refresh-finance workflow's latest runs")
        else:
            r.ok(page, f"market data refreshed {a:.0f} min ago")

    lag = []
    for tid in INDEX_TILES:
        t = tiles.get(tid)
        if not t:
            continue
        tt = parse_ts(t.get("time"))
        if not tt:
            continue
        last_trade_day = ny(tt).date()
        if clock.state == "open" and clock.minutes_since_open() > 75 and last_trade_day < clock.today:
            lag.append(f"{t.get('name', tid)} {t.get('pct', 0):+.2f}% (last trade {fmt(tt)})")
        if clock.state == "pre" and last_trade_day < clock.session:
            lag.append(f"{t.get('name', tid)} is from {last_trade_day} (prior session was {clock.session})")
    us = [parse_ts(tiles[t].get("time")) for t in INDEX_TILES if tiles.get(t) and tiles[t].get("time")]
    us = [t for t in us if t]
    if us and clock.state == "open":
        due = stale_after(max(us), STALE_TRADING_MIN)
        if clock.utc >= due:
            r.stale(page, f"US index data is from {fmt(max(us))}: more than 2 hours of open-market time old (stale since {fmt(due)})",
                    "check that refresh-finance ran this hour (GitHub drops scheduled runs; the Cloudflare cron should start it)")
        else:
            r.ok(page, f"US index data from {fmt(max(us))} is fresh until {fmt(due)}")
    if lag:
        r.stale(page, "index tiles show an earlier session's move as today's: " + "; ".join(lag),
                "show the prior session as 'prior close' until today's first trade arrives")
    elif clock.state == "pre" and tiles.get("spx"):
        r.warn(page, f"before the open, the S&P tile's {tiles['spx'].get('pct', 0):+.2f}% is the prior session's "
                     f"({clock.session}) move; the page must label it as the prior close, not today",
               "label index moves 'prior close' before 9:30 ET (or show futures instead)")

    if clock.state == "post" and clock.minutes_since_close() > 30:
        if not asof or asof < clock.close_at:
            r.stale(page, f"after the close but the homepage/dashboard snapshot is from {fmt(asof)}, before today's close; "
                          f"S&P {tiles.get('spx', {}).get('pct', 0):+.2f}% is not the closing move",
                    "add a post-close market refresh (~4:20 PM ET)")
        else:
            r.ok(page, f"snapshot is post-close ({fmt(asof)})")


def check_quotes(clock, q, d, r):
    """quotes/index.json is written once a day (pre-market); its moves are the prior session's."""
    page = "Quotes strip + Watchlist"
    if "__error__" in q:
        return r.stale(page, f"quotes/index.json could not be read ({q['__error__']})")
    upd = parse_ts(q.get("updated"))
    if upd and ny(upd).date() < prev_trading_day(clock.today) and clock.is_trading_day:
        r.stale(page, f"nightly quotes file is from {fmt(upd)}, more than one session old",
                "check the daily refresh-finance run")
    session_started = clock.state in ("open", "post")
    def labeled(name):
        """The page shows a visible 'prior close' label: element text (>PRIOR CLOSE<) or a quoted label string
        (' prior close'), not just the words somewhere in a comment, tooltip or caption like 'dashed line = prior close'."""
        try:
            return bool(PRIOR_LABEL.search((ROOT / "src" / "finance" / name).read_text()))
        except OSError:
            return False
    if session_started and upd and upd < clock.open_at and labeled("Main.dc.html"):
        r.ok(page, "tracked-tickers strip shows the nightly file, labeled PRIOR CLOSE")
    elif session_started and upd and upd < clock.open_at:
        top = sorted(q.get("tickers") or [], key=lambda t: -abs(t.get("pct") or 0))[:3]
        ex = ", ".join(f"{t['sym']} {t.get('pct', 0):+.2f}%" for t in top)
        r.warn(page, f"tracked-tickers strip reads quotes/index.json from {fmt(upd)}: those are {clock.session if clock.state != 'open' else prev_trading_day(clock.today)}'s moves "
                     f"(e.g. {ex}); OK only if the page labels them 'prior close'",
               "feed the strip from live quotes, or label it 'prior close'")
    # dashboard watchlist copies the same nightly numbers
    idx = {t["sym"]: (t.get("price"), t.get("pct")) for t in q.get("tickers") or [] if "sym" in t}
    watch = (d or {}).get("watch") or []
    same = [w["sym"] for w in watch if idx.get(w.get("sym")) == (w.get("price"), w.get("pct"))]
    if session_started and watch and len(same) == len(watch) and upd and upd < clock.open_at and not labeled("Dashboard.dc.html"):
        r.stale(page, f"dashboard watchlist ({', '.join(same)}) shows the nightly prior-session prices and moves while the market "
                      f"is {'open' if clock.state == 'open' else 'closed for the day'}; first paint reads as today's",
                "load live watchlist prices first, or label first paint 'prior close'")


def own_words(v):
    """The digest's own writing as one string: quoted news headlines and the source list are left out."""
    if isinstance(v, dict):
        return " | ".join(own_words(x) for k, x in v.items() if k != "sources")
    if isinstance(v, list):
        return " | ".join(own_words(x) for x in v)
    return QUOTED.sub(": ", v) if isinstance(v, str) else ""


def check_digest(clock, g, ed, d, src, r):
    page = "Digest"
    if "__error__" in g:
        return r.stale(page, f"digest.json could not be read ({g['__error__']})")
    gdate = g.get("date")
    upd = parse_ts(g.get("updated"))
    auto = g.get("auto") or {}
    story = auto.get("story") or {}
    words = json.dumps(story) + " " + (auto.get("tone") or "")

    # today's edition is due once the day's first market run has had time to land, not from midnight
    built = last_refresh_due(clock.utc, daily=False).astimezone(NY).date()
    if clock.is_trading_day and built == clock.today and gdate and gdate < clock.today.isoformat():
        r.stale(page, f"Digest is dated {gdate}; today is {clock.today}", "check the digest job in refresh-finance")

    if clock.state in ("open", "post") and clock.minutes_since_open() > 75:
        m = PREMARKET.findall(REPORT_TIME.sub(" ", own_words([story, auto.get("tone")])))
        if m:
            r.stale(page, f"auto story uses pre-market wording after the open: {', '.join(sorted(set(x.lower() for x in m)))} "
                          f"(written {fmt(upd)})",
                    "switch to session wording once the market opens; drop futures lines after 9:30 ET")

    # Story quotes index moves that belong to an earlier session than the Digest's date
    spx = next((t for t in (d or {}).get("tiles") or [] if t.get("id") == "spx"), None)
    if spx and gdate and re.search(r"S&P 500 is [+-−]?\d", story.get("lede", "")):
        tdate = ny(parse_ts(spx.get("time"))).date().isoformat() if spx.get("time") else None
        if tdate and tdate < gdate:
            r.stale(page, f"Digest dated {gdate} says \"{story.get('headline', '')}\" and \"The S&P 500 is {spx.get('pct', 0):+.1f}%\": "
                          f"that is {tdate}'s session, written up as today's",
                    "before the open, write the prior session in past tense ('Monday: stocks rose') and lead with futures")

    n_filler = len(FILLER.findall(words))
    if n_filler:
        r.warn(page, f"auto story has {n_filler} filler line(s) 'no headline in our feed yet'", "drop movers with no headline")

    # Hand-written edition: an old one must never show under today's date (first paint uses it while digest.json loads)
    if ed and "__error__" not in ed and gdate and ed.get("date") and ed["date"] != gdate:
        if re.search(r":\s*HAND\)\s*;", src):
            r.stale(page, f"hand-written edition is from {ed['date']}, and the page falls back to it before digest.json loads "
                          f"(src/finance/Digest.dc.html), so first paint can show it under today's date",
                    "render the hand-written edition only when its date matches today's; otherwise show 'loading'")
        else:
            r.ok(page, f"hand-written edition is from {ed['date']} and is not used as a fallback")

    # Today's watch items that already happened
    if clock.state in ("open", "post") and gdate == clock.today.isoformat():
        done = [w.get("e") for w in g.get("watch") or [] if w.get("t") == "BMO"]
        if done:
            r.stale(page, f"'What to watch' still lists before-the-open reports after the open: {'; '.join(done)}",
                    "move BMO reporters to 'reported' once 9:30 ET passes")


def digest_shows_reported(x, today, t):
    """The digest labels a 'reporting today' row 'Reported · results pending' once its status is
    pending, or once its report time has passed: before-the-open at 9:30 ET, anything else at 5:30 PM ET."""
    if x.get("status") == "pending":
        return True
    d = x.get("date") or ""
    if d and d < today:
        return True
    if d != today:
        return False
    when = (x.get("when") or "").upper()
    return t >= (OPEN if when == "BMO" else time(17, 30))


def check_earnings(clock, e, g, r):
    page = "Earnings"
    if "__error__" in e:
        return r.stale(page, f"earnings.json could not be read ({e['__error__']})")
    today = clock.today.isoformat()
    t = clock.ny.time()
    # The pages move a company to "reported, results pending" on their own once its report time passes (F.reportPassed).
    # The file catches up at the next refresh, so a leftover row is a fault only if a refresh was due after that time.
    due = last_refresh_due(clock.utc).astimezone(NY)
    waiting, past, bmo, amc = [], [], [], []
    rows = [("Upcoming", x) for x in e.get("upcoming") or []] + [("Digest 'reporting today'", x) for x in (g or {}).get("reportingToday") or []]
    for where, x in rows:
        if x.get("eps") is not None:
            continue
        # The digest already says these have reported. Flagging them as still upcoming is a false alarm.
        if where.startswith("Digest") and digest_shows_reported(x, today, t):
            continue
        lab = f"{x.get('sym')} ({x.get('date')} {x.get('when') or '?'}) in {where}"
        is_bmo = (x.get("when") or "").upper() == "BMO"
        if x.get("date"):
            reported = datetime.combine(date.fromisoformat(x["date"]), OPEN if is_bmo else time(17, 30), NY)
            if due < reported <= clock.ny:
                waiting.append(lab)
                continue
        if x.get("date") and x["date"] < today:
            past.append(lab)
        elif x.get("date") == today and (x.get("when") or "").upper() == "BMO" and t >= OPEN:
            bmo.append(lab)
        elif x.get("date") == today and (x.get("when") or "").upper() == "AMC" and t >= time(17, 30):
            amc.append(lab)
    if past:
        r.stale(page, "listed as upcoming but the date has passed: " + "; ".join(past))
    if bmo:
        r.stale(page, "before-the-open reporters still shown as upcoming after 9:30 ET: " + "; ".join(bmo),
                "treat BMO names as reported after the open, even before EPS arrives ('reported, results pending')")
    if amc:
        r.warn(page, "after-the-close reporters with no results yet: " + "; ".join(amc))
    unknown = [x.get("sym") for x in e.get("upcoming") or [] if x.get("date") == today and not x.get("when")]
    if unknown:
        r.warn(page, f"today's reporters with unknown timing (shows '—'): {', '.join(unknown)}")
    if not (past or bmo or amc):
        r.ok(page, "reported since the last refresh, shown on the pages as 'results pending': " + "; ".join(waiting) if waiting
             else "no already-reported companies in Upcoming")


# File -> (what writes it, max age in minutes that's normal, when that limit applies)
CADENCE = [
    ("data/finance/headlines.json", "hourly in trading hours", 90, "open"),
    ("data/finance/digest.json", "hourly in trading hours", 90, "open"),
    ("data/finance/earnings.json", "daily (~6 AM CT) + hourly", 26 * 60, "any"),
    ("data/finance/macro.json", "daily", 26 * 60, "any"),
    ("data/sports/status.json", "hourly 9 AM-1 AM CT", 120, "sports"),
]


def check_cadence(clock, L, r):
    for rel, sched, limit, when in CADENCE:
        j = L.json(rel)
        if "__error__" in j:
            r.warn("Data files", f"{rel} could not be read ({j['__error__']})")
            continue
        upd = parse_ts(j.get("updated") or (j.get("market") or {}).get("finished"))
        if not upd:
            continue
        hr_ct = clock.utc.astimezone(ZoneInfo("America/Chicago")).hour
        applies = when == "any" or (when == "open" and clock.state == "open" and clock.minutes_since_open() > 75) or \
                  (when == "sports" and (hr_ct >= 10 or hr_ct < 1))
        a = age_min(clock, upd)
        if a < -5:
            r.stale("Data files", f"{rel} is dated {fmt(upd)}, {-a:.0f} min in the future; a clock or time-zone bug")
            continue
        if applies and a > limit:
            r.stale("Data files", f"{rel} last updated {fmt(upd)} ({a / 60:.1f} h ago); expected {sched}")


def check_feeds(clock, L, e, r):
    """A page can look fresh while the source behind it has been failing for days: read every job's own result."""
    s = L.json("data/finance/status.json")
    if "__error__" in s:
        r.warn("Feeds", f"status.json could not be read ({s['__error__']})")
    else:
        for a in s.get("alerts") or []:
            r.warn("Feeds", a.get("msg") or a.get("id") or "alert")
        for name, x in sorted(feed_rows(s).items()):
            if x.get("ok") is False:
                r.warn("Feeds", f"{name} is failing: {x.get('error') or x.get('note') or 'no reason given'}"[:240])
    if "__error__" not in e and not e.get("upcoming"):
        r.warn("Earnings", "Upcoming is empty: no scheduled reports are listed", "check the earnings calendar source")
    o = L.json("data/finance/odds.json")
    upd = parse_ts(o.get("updated")) if "__error__" not in o else None
    if upd and age_min(clock, upd) > 26 * 60:
        r.warn("Macro", f"prediction-market odds last updated {fmt(upd)}", "Kalshi may be refusing the build servers")


def feed_rows(s):
    """{"job: source": result} for every source of every job's latest run in status.json."""
    return {f"{job}: {name}": x for job, run in s.items() if isinstance(run, dict)
            for name, x in (run.get("sources") or {}).items() if isinstance(x, dict)}


# ---------------------------------------------------------------- main
def check_typed_dates(clock, L, r):
    """The index calendar's FTSE Russell and MSCI dates are typed in (no feed carries them): warn 90 days before they
    run out, so the next year's schedule gets added in time (audit F-L)."""
    import re as _re
    from datetime import date as _date
    src = L.text("src/finance/Calendar.dc.html")
    if not isinstance(src, str):
        return
    days = [_date(int(y), int(m), int(dd)) for y, m, dd in _re.findall(r"D\((\d{4}), (\d{1,2}), (\d{1,2})\)", src)]
    if days and (max(days) - clock.today).days < 90:
        r.warn("Index dates", f"the typed FTSE Russell and MSCI dates run out on {max(days).isoformat()}",
               "add the next published schedules in src/finance/Calendar.dc.html")


def run(clock, live):
    L = Loader(live)
    r = Report()
    d = L.json("data/finance/dashboard.json")
    q = L.json("data/finance/quotes/index.json")
    g = L.json("data/finance/digest.json")
    ed = L.json("data/finance/editorial.json")
    e = L.json("data/finance/earnings.json")
    src = L.text("src/finance/Digest.dc.html")
    if clock.today.year > COVERED_THROUGH:
        r.warn("Checker", "holiday list in tools/check_freshness.py doesn't cover this year; market-hours checks may be off")
    check_dashboard(clock, d, r)
    check_quotes(clock, q, d if "__error__" not in d else {}, r)
    check_digest(clock, g, ed, d if "__error__" not in d else {}, src, r)
    check_earnings(clock, e, g if "__error__" not in g else {}, r)
    check_cadence(clock, L, r)
    check_feeds(clock, L, e, r)
    check_typed_dates(clock, L, r)
    return r


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--live", action="store_true", help="check the live site instead of the repo files")
    ap.add_argument("--now", help="ISO time to check as (default: now)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    now = parse_ts(a.now) if a.now else datetime.now(timezone.utc)
    clock = Clock(now)
    r = run(clock, a.live)
    order = {"STALE": 0, "WARN": 1, "OK": 2}
    items = sorted(r.items, key=lambda x: order[x["level"]])
    if a.json:
        print(json.dumps({"checkedAt": clock.utc.isoformat(), "market": clock.state, "source": SITE if a.live else "repo",
                          "items": items}, indent=1))
    else:
        n = {k: sum(1 for i in items if i["level"] == k) for k in order}
        print(f"Freshness check · {'live site' if a.live else 'repo files'} · {clock.describe()}")
        print(f"{n['STALE']} stale, {n['WARN']} warnings, {n['OK']} ok\n")
        for i in items:
            print(f"[{i['level']}] {i['page']}: {i['msg']}")
            if i["fix"] and i["level"] != "OK":
                print(f"        fix: {i['fix']}")
    sys.exit(1 if any(i["level"] == "STALE" for i in items) else 0)


if __name__ == "__main__":
    main()
