"""Prices (Yahoo Finance chart API), Treasury yields (treasury.gov), index lists (Wikipedia)."""
import csv
import io
import re
from datetime import datetime, timezone
from html.parser import HTMLParser

from . import nyse
from .net import get, r
from .nyse import NY

YAHOO = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]


def chart(symbol, rng="1d", interval="5m", events=None, prepost=False):
    """One Yahoo chart call -> {meta, t[], c[], v[], div{}}. prepost=True adds pre-market and after-hours bars."""
    params = {"range": rng, "interval": interval, "includePrePost": "true" if prepost else "false"}
    if events:
        params["events"] = events
    last = None
    for base in YAHOO:
        try:
            j = get(f"{base}/v8/finance/chart/{symbol}", params=params)
            res = (j.get("chart") or {}).get("result") or []
            if not res:
                raise RuntimeError(f"no chart result for {symbol}: {str(j)[:160]}")
            res = res[0]
            q = (res.get("indicators") or {}).get("quote") or [{}]
            t, c, v, days = [], [], [], []
            for ts, close, vol in zip(res.get("timestamp") or [], q[0].get("close") or [], q[0].get("volume") or [None] * 10**6):
                days.append((ts, close))
                if close is None:
                    continue
                t.append(ts)
                c.append(close)
                v.append(vol or 0)
            div = {}
            for d in ((res.get("events") or {}).get("dividends") or {}).values():
                div[d["date"]] = d["amount"]
            return {"meta": res.get("meta") or {}, "t": t, "c": c, "v": v, "div": div, "days": days}
        except Exception as e:  # try the second host before giving up
            last = e
    raise last


def prev_close(days, at, quoted=None, expect=None):
    """The close just before the session `at` belongs to. days: [(time, close or None)] daily bars, oldest first.
    expect: the New York date that session must have (US indexes). While the bar is still empty, Yahoo's own previous
    close is used only if it is not simply an older session's close. None when it cannot be verified.
    Same rule as worker/session.js. Seen Dec 22, 2026: ^GSPC named Friday's close as Monday's, turning a 0.42% fall
    into a 0.23% rise. Seen Dec 23, 2026: Yahoo's daily bars had no Dec 22 at all, so two-day moves passed for one-day
    ones; a bar that isn't the expected session counts as an empty one."""
    k = max((i for i, (ts, _) in enumerate(days or []) if ts <= at + 600), default=-1)
    if k < 1:
        return None
    ts, close = days[k - 1]
    absent = bool(expect) and datetime.fromtimestamp(ts, NY).date() != expect
    if close is not None and not absent:
        return close
    if not quoted or any(c and abs(c / quoted - 1) < 1e-4 for _, c in days[:k if absent else k - 1]):
        return None
    return quoted


def prior_session(at):
    """The New York date of the NYSE session before the one a price stamped `at` belongs to."""
    return nyse.prev_trading_day(datetime.fromtimestamp(at, NY).date())


def settle(ch, days, us_session=False):
    """(price, time, prev): the newer of the quote and the last chart bar, with a verified comparison close."""
    m = ch["meta"]
    price, at = m.get("regularMarketPrice"), m.get("regularMarketTime")
    if ch["c"] and (price is None or not at or ch["t"][-1] > at + 900):   # the quote was rolled back behind its own chart
        price, at = ch["c"][-1], ch["t"][-1]
    if price is None or not at:
        return price, at, None
    expect = prior_session(at) if us_session else None
    return price, at, prev_close(days, at, m.get("chartPreviousClose") or m.get("previousClose"), expect)


def daily(symbol):
    """Recent daily bars, empty ones included, for prev_close."""
    return chart(symbol, "1mo", "1d")["days"]


def quote_from_chart(ch, days, us_session=False):
    m = ch["meta"]
    price, at, prev = settle(ch, days, us_session)
    chg = (price - prev) if (price is not None and prev) else None
    return {"price": r(price, 4), "prev": r(prev, 4), "chg": r(chg, 4),
            "pct": r(chg / prev * 100, 3) if chg is not None and prev else None,
            "time": at, "currency": m.get("currency"),
            "hi52": r(m.get("fiftyTwoWeekHigh"), 4), "lo52": r(m.get("fiftyTwoWeekLow"), 4),
            "name": m.get("longName") or m.get("shortName"), "exch": m.get("fullExchangeName") or m.get("exchangeName")}


def spark(symbols, priced_only=False):
    """Batch daily change for many symbols (S&P 500 movers): Yahoo spark endpoint, 20 per call. Each move is measured
    against the symbol's own daily bars; one that cannot be verified is left out (kept without a move when priced_only, for a stock's first day)."""
    now, week = _spark(symbols, "1d"), _spark(symbols, "5d")
    out = {}
    for sym, (closes, times, quoted, live, _) in now.items():
        px, at = live[0] or (closes[-1] if closes else None), live[1] or (times[-1] if times else None)
        prev = prev_close(week[sym][4], at, quoted, prior_session(at)) if px and at and sym in week else None
        if prev or (priced_only and px):
            out[sym] = {"price": r(px, 4), "prev": r(prev, 4), "pct": r((px - prev) / prev * 100, 3) if prev else None}
    if not out:
        raise RuntimeError("spark returned no prices")
    return out


def _spark(symbols, rng):
    """{symbol: (closes, times, Yahoo's previous close, (quote price, quote time), daily bars)}"""
    out = {}
    for i in range(0, len(symbols), 20):
        chunk = symbols[i:i + 20]
        j = None
        for base in YAHOO:
            try:
                j = get(f"{base}/v8/finance/spark", params={"symbols": ",".join(chunk), "range": rng, "interval": "1d"})
                break
            except Exception:
                j = None
        if not j:
            continue
        if isinstance(j, dict) and "spark" in j:  # older shape
            rows = []
            for res in (j["spark"].get("result") or []):
                resp = (res.get("response") or [{}])[0]
                rows.append((res.get("symbol"), resp.get("meta") or {}, resp.get("timestamp") or [],
                             ((resp.get("indicators") or {}).get("quote") or [{}])[0].get("close") or []))
        else:  # newer shape: {SYM: {timestamp: [...], close: [...], chartPreviousClose: x}}
            rows = [(d.get("symbol") or s, d, d.get("timestamp") or [], d.get("close") or [])
                    for s, d in (j.items() if isinstance(j, dict) else []) if isinstance(d, dict)]
        for sym, m, ts, cl in rows:
            good = [(t, x) for t, x in zip(ts, cl) if x is not None]
            if sym:
                out[sym] = ([x for _, x in good], [t for t, _ in good], m.get("chartPreviousClose") or m.get("previousClose"),
                            (m.get("regularMarketPrice"), m.get("regularMarketTime")), list(zip(ts, cl)))
    return out


def treasury_curve():
    """Daily par yield curve from treasury.gov: latest row and the row ~1 month earlier."""
    # treasury.gov retired the old ".../daily-treasury-rates.csv/<year>/all" download (HTTP 404 from Dec 1 2026) and now
    # publishes one archive file per year plus a current-month file. Each file is fetched on its own so one missing
    # file (e.g. last year's) can't stop the curve; the run only fails if none of them load.
    base = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates"
    year = datetime.now(timezone.utc).year
    urls = [f"{base}/daily-treasury-rate-archives/par-yield-curve-rates-{y}.csv" for y in (year - 1, year)]
    urls.append(f"{base}/current-month/par-yield-curve/csv/current-month.csv")
    by_date, errors = {}, []
    for url in urls:
        try:
            text = get(url, kind="text")
            for row in csv.DictReader(io.StringIO(text.lstrip("﻿"))):
                if re.fullmatch(r"\d{2}/\d{2}/\d{4}", (row.get("Date") or "").strip()):
                    by_date[row["Date"].strip()] = row
        except Exception as e:  # noqa: BLE001 - keep going with the other files
            errors.append(f"{url.rsplit('/', 1)[-1]}: {e}")
    rows = list(by_date.values())
    if not rows:
        raise RuntimeError("no treasury rows; " + "; ".join(errors))

    def d(row):
        return datetime.strptime(row["Date"], "%m/%d/%Y")
    rows.sort(key=d)
    latest = rows[-1]
    target = d(latest).toordinal() - 30
    month_ago = min(rows, key=lambda row: abs(d(row).toordinal() - target))
    prev_day = rows[-2] if len(rows) > 1 else latest
    tenors = [("3M", "3 Mo"), ("2Y", "2 Yr"), ("5Y", "5 Yr"), ("10Y", "10 Yr"), ("30Y", "30 Yr")]

    def pick(row):
        return [r(row.get(col) or None, 3) for _, col in tenors]
    return {"date": d(latest).strftime("%Y-%m-%d"), "monthAgoDate": d(month_ago).strftime("%Y-%m-%d"),
            "tenors": [t for t, _ in tenors], "now": pick(latest), "prevDay": pick(prev_day), "monthAgo": pick(month_ago)}


class _Tables(HTMLParser):
    """Collect every <table> on a page as rows of cell text."""

    def __init__(self):
        super().__init__()
        self.tables, self._t, self._row, self._cell = [], None, None, None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self._t = []
        elif tag == "tr" and self._t is not None:
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append(re.sub(r"\s+", " ", "".join(self._cell)).strip())
            self._cell = None
        elif tag == "tr" and self._row is not None and self._t is not None:
            if self._row:
                self._t.append(self._row)
            self._row = None
        elif tag == "table" and self._t is not None:
            self.tables.append(self._t)
            self._t = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def no_marks(s):
    """Wikipedia footnote marks ("MKS Inc.[18]", "[a]") are not part of a name."""
    return re.sub(r"\s*\[(?:\d{1,3}|[a-z]{1,2}|note \d+)\]", "", s or "").strip()


def index_members(page):
    """Wikipedia constituents table -> [{sym, name, sector}] (sym in Yahoo form)."""
    html = get(f"https://en.wikipedia.org/wiki/{page}", kind="text", tries=6)
    p = _Tables()
    p.feed(html)
    for t in p.tables:
        head = [h.lower() for h in t[0]]
        si = next((i for i, h in enumerate(head) if h in ("symbol", "ticker symbol", "ticker")), None)
        sec = next((i for i, h in enumerate(head) if "gics sector" in h), None)
        name = next((i for i, h in enumerate(head) if h in ("security", "company")), None)
        if si is None or sec is None or len(t) < 100:
            continue
        out = []
        for row in t[1:]:
            if len(row) <= max(si, sec):
                continue
            sym = no_marks(row[si]).replace(".", "-")
            if sym:
                out.append({"sym": sym, "name": no_marks(row[name]) if name is not None else sym, "sector": no_marks(row[sec])})
        return out
    raise RuntimeError(f"no constituents table on {page}")


# iShares publishes each fund's current holdings at a fixed "latest-holdings.csv" address (the old numbered .ajax download
# started returning the HTML product page instead, which is why the Russell lists were empty). The file opens with a few
# fund-info lines ("Fund Holdings as of,..."), a blank line, then the Ticker table.
ISHARES = {
    "r1000": "https://www.ishares.com/us/products/239707/ishares-russell-1000-etf/latest-holdings.csv",
    "r2000": "https://www.ishares.com/us/products/239710/ishares-russell-2000-etf/latest-holdings.csv",
}
RUSSELL_ASOF = {}   # key -> "YYYY-MM-DD" holdings date of the file last parsed
# iShares writes share classes without the dot (BRKB); Yahoo and the SEC list use BRK-B
ISHARES_FIX = {"BRKB": "BRK-B", "BFB": "BF-B", "BFA": "BF-A", "LENB": "LEN-B", "HEIA": "HEI-A", "MOGA": "MOG-A",
               "UHALB": "UHAL-B", "CWENA": "CWEN-A", "GEFB": "GEF-B", "CRDA": "CRD-A", "LGFA": "LGF-A", "LGFB": "LGF-B"}


def _asof_date(text):
    m = re.search(r'Fund Holdings as of\s*,\s*"?([A-Za-z]{3,9} \d{1,2}, \d{4})', text[:2000])
    if not m:
        return None
    from datetime import datetime as _dt
    for fmt in ("%b %d, %Y", "%B %d, %Y"):
        try:
            return _dt.strptime(m.group(1), fmt).date().isoformat()
        except ValueError:
            pass
    return None


def parse_ishares_holdings(text, key):
    """iShares holdings CSV text -> (sorted tickers, as-of date). Raises when it is not the holdings table (an HTML
    page, a changed layout) or the list is implausibly short, so the caller records a failure instead of storing junk."""
    import csv as _csv
    text = text.lstrip("\ufeff")
    if text.lstrip()[:15].lower().startswith(("<!doctype", "<html")):
        raise RuntimeError(f"iShares {key} returned a web page, not the holdings file")
    lines = [ln.lstrip("\ufeff") for ln in text.splitlines()]
    start = next((i for i, ln in enumerate(lines) if re.match(r'^\s*"?Ticker"?\s*,', ln)), None)
    if start is None:
        raise RuntimeError(f"no holdings table in iShares {key} file; starts {text[:160]!r}")
    out = []
    for row in _csv.DictReader(lines[start:]):
        t = (row.get("Ticker") or "").strip().upper()
        if not t or t == "-" or (row.get("Asset Class") or "").strip() != "Equity":
            continue
        t = ISHARES_FIX.get(t, t.replace(".", "-").replace(" ", "-"))   # "BRK B" / "MOG A" -> BRK-B / MOG-A
        out.append(t)
    if len(out) < (800 if key == "r1000" else 1500):
        raise RuntimeError(f"iShares {key} list looks short: {len(out)}")
    return sorted(set(out)), _asof_date(text)


def russell_members(key):
    """Russell 1000 / 2000 constituents from the iShares IWB / IWM daily holdings file -> [ticker].
    The file's as-of date is left in RUSSELL_ASOF[key]."""
    text = get(ISHARES[key], kind="text", timeout=60)
    tickers, asof = parse_ishares_holdings(text, key)
    RUSSELL_ASOF[key] = asof
    return tickers
