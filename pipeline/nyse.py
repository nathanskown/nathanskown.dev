"""NYSE trading calendar shared by the data pipeline and tools/check_freshness.py.

Full-day closures and 1 PM early closes, from nyse.com/markets/hours-calendars. Add next year's dates each December
(the freshness check warns when the list runs out). Nothing here fetches anything.
"""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
OPEN, CLOSE, EARLY = time(9, 30), time(16, 0), time(13, 0)

HOLIDAYS = {
    "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03",
    "2026-09-07", "2026-11-26", "2026-12-25",
    "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05",
    "2027-09-06", "2027-11-25", "2027-12-24",
    # 2028: New Year's Day falls on a Saturday, so no holiday is observed for it
    "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04",
    "2028-11-23", "2028-12-25",
}
EARLY_CLOSE = {"2026-11-27", "2026-12-24", "2027-11-26", "2028-07-03", "2028-11-24"}
COVERED_THROUGH = 2028


def trading_day(d):
    return d.weekday() < 5 and d.isoformat() not in HOLIDAYS


def is_holiday(d):
    """A weekday the exchange is closed."""
    return d.weekday() < 5 and d.isoformat() in HOLIDAYS


def close_time(d):
    return EARLY if d.isoformat() in EARLY_CLOSE else CLOSE


def prev_trading_day(d):
    d -= timedelta(days=1)
    while not trading_day(d):
        d -= timedelta(days=1)
    return d


def next_trading_day(d):
    d += timedelta(days=1)
    while not trading_day(d):
        d += timedelta(days=1)
    return d


def session(d):
    """(open, close) of day d as aware New York datetimes, or None when the exchange is closed."""
    if not trading_day(d):
        return None
    return datetime.combine(d, OPEN, NY), datetime.combine(d, close_time(d), NY)


def is_open(dt):
    s = session(dt.astimezone(NY).date())
    return bool(s) and s[0] <= dt < s[1]


def stale_after(dt, minutes=120):
    """The moment data stamped `dt` has been around for `minutes` of NYSE open-market time.

    Market data is called stale only while the market is open, so the clock runs only during sessions: a Friday
    close stamped 4:00 PM goes stale at 11:30 AM on the next trading day if nothing newer has arrived by then."""
    left = timedelta(minutes=minutes)
    cur = dt.astimezone(NY)
    for _ in range(30):  # at most a few weeks of sessions; the holiday list never has more than 4 closed days in a row
        s = session(cur.date())
        if s:
            start = max(cur, s[0])
            if start < s[1]:
                if start + left <= s[1]:
                    return (start + left).astimezone(timezone.utc)
                left -= s[1] - start
        cur = datetime.combine(cur.date() + timedelta(days=1), time(0, 0), NY)
    return (dt + timedelta(days=30)).astimezone(timezone.utc)


def today_ny(now=None):
    return (now or datetime.now(timezone.utc)).astimezone(NY).date()


def covered(d):
    return isinstance(d, date) and d.year <= COVERED_THROUGH
