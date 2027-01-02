"""Stock screener data: one-year price history (Yahoo spark, 20 symbols per call) and company fundamentals
from the SEC's XBRL "frames" API, which returns one concept for every filer in a single call
(about 40 calls cover the whole market instead of thousands of per-company requests)."""
from datetime import date, datetime
from math import isfinite

from .net import get, r
from .src_market import YAHOO

FRAMES = "https://data.sec.gov/api/xbrl/frames"

# (key, taxonomy, tags in priority order, unit, kind)  kind: "d" = duration over a period, "i" = instant at a date
CONCEPTS = [
    ("rev", "us-gaap", ["RevenuesNetOfInterestExpense", "Revenues", "RegulatedAndUnregulatedOperatingRevenue", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax",
                        "SalesRevenueGoodsNet"], "USD", "d"),
    ("ni", "us-gaap", ["NetIncomeLoss", "ProfitLoss"], "USD", "d"),
    ("eps", "us-gaap", ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"], "USD-per-shares", "d"),
    ("gp", "us-gaap", ["GrossProfit"], "USD", "d"),
    ("op", "us-gaap", ["OperatingIncomeLoss"], "USD", "d"),
    ("ocf", "us-gaap", ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"], "USD", "d"),
    ("capex", "us-gaap", ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"], "USD", "d"),
    ("dps", "us-gaap", ["CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid"], "USD-per-shares", "d"),
    ("assets", "us-gaap", ["Assets"], "USD", "i"),
    ("liab", "us-gaap", ["Liabilities"], "USD", "i"),
    ("equity", "us-gaap", ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"], "USD", "i"),
    ("cash", "us-gaap", ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"], "USD", "i"),
    ("shares", "dei", ["EntityCommonStockSharesOutstanding"], "shares", "i"),
]


def frame(tax, tag, unit, period, dates=None):
    """{cik: value} for one concept and period, or {} when the SEC has no such frame."""
    try:
        j = get(f"{FRAMES}/{tax}/{tag}/{unit}/{period}.json", timeout=60)
    except RuntimeError as e:
        if "HTTP 404" in str(e):
            return {}
        raise
    if dates is not None:
        for row in j.get("data", []):
            if row.get("val") is not None and row.get("end"):
                dates.setdefault(int(row["cik"]), row["end"])
    return {int(x["cik"]): x["val"] for x in (j.get("data") or []) if x.get("val") is not None}


def merged(tax, tags, unit, period, dates=None):
    out = {}
    for tag in tags:
        for cik, v in frame(tax, tag, unit, period, dates).items():
            if out.get(cik) in (None, 0):  # a zero under one tag (Flowserve's "Revenues") gives way to the real figure under the next
                out[cik] = v
    return out


def quarter_ids(today, n=5):
    """Newest-first calendar quarters that have fully ended: [(year, q), ...]."""
    y, q = today.year, (today.month - 1) // 3  # q = quarters completed this year
    out = []
    while len(out) < n:
        if q == 0:
            y, q = y - 1, 4
        out.append((y, q))
        q -= 1
    return out


def full_year(annual, ends, cik, year, before):
    """Is this year's frame the company's annual report? Some quarterly reports carry a trailing-12-month net income and
    cash flow (Amazon's), and a proxy statement repeats net income alone (Clorox's). The SEC files either under the newest
    year, where it must not replace the last full annual figures. `before`: the year the company is on now."""
    if before is None:
        return True
    has = lambda key, y: cik in annual.get((key, f"CY{y}"), {})  # noqa: E731
    if has("rev", year):
        return True
    had = [k for k in ("rev", "eps") if has(k, before)]
    if had and not any(has(k, year) for k in had):
        return False
    end = lambda y: next((ends[(k, f"CY{y}")][cik] for k in ("rev", "ni", "eps") if cik in ends.get((k, f"CY{y}"), {})), None)  # noqa: E731
    a, b = end(before), end(year)
    if a and b:  # a real annual report ends about a whole number of years after the last one
        gap = (date.fromisoformat(b) - date.fromisoformat(a)).days
        return abs(gap - 365.25 * (year - before)) <= 20
    return True


def fundamentals(today, failures):
    """Per-CIK dict of the latest annual, quarterly and balance-sheet facts. failures collects frames that errored."""
    qs = quarter_ids(today)
    fy = today.year - 1
    data = {}

    annual, ends = {}, {}
    def fetch(label, tax, tags, unit, period):
        try:
            if "Q" in period:
                return merged(tax, tags, unit, period)
            cache_key = (label, period)
            if cache_key not in annual:
                annual[cache_key] = merged(tax, tags, unit, period, ends.setdefault(cache_key, {}))
            return annual[cache_key]
        except Exception as e:  # noqa: BLE001
            failures.append(f"{label} {period}: {str(e)[:80]}")
            return {}

    for key, tax, tags, unit, kind in CONCEPTS:
        if kind == "d":
            for year in (fy-2, fy-1, fy, fy+1):   # fy-2: the year before, for companies whose newest annual is fy-1
                fetch(key, tax, tags, unit, f"CY{year}")
            a, a0 = {}, {}
            # latest quarter with decent coverage versus the one before it, then the same quarter a year earlier
            q_new, q_old, qlabel = {}, {}, None
            if key in ("rev", "ni"):
                got = [(qq, fetch(key, tax, tags, unit, f"CY{qq[0]}Q{qq[1]}")) for qq in qs[:2]]
                best = got[0] if len(got[0][1]) >= 0.5 * max(len(got[1][1]), 1) else got[1]
                qlabel = f"{best[0][0]}Q{best[0][1]}"
                q_new = best[1]
                q_old = fetch(key, tax, tags, unit, f"CY{best[0][0] - 1}Q{best[0][1]}")
            data[key] = {"a": a, "a0": a0, "q": q_new, "q0": q_old, "ql": qlabel}
        else:
            vals, used = {}, {}
            for (yy, qq) in qs:  # newest first, older fills the gaps
                for cik, v in fetch(key, tax, tags, unit, f"CY{yy}Q{qq}I").items():
                    if cik not in vals:
                        vals[cik] = v
                        used[cik] = f"{yy}Q{qq}"
            data[key] = {"v": vals, "when": used}
    # Keep one reporting period per company, even if a metric is missing.
    periods = {}
    for year in (fy-1, fy, fy+1):
        for cik in set().union(*(annual.get((key, f"CY{year}"), {}) for key in ("rev", "ni", "eps"))):
            if full_year(annual, ends, cik, year, periods.get(cik)):
                periods[cik] = year
    for key, _, _, _, kind in CONCEPTS:
        if kind != "d":
            continue
        for cik, year in periods.items():
            for field, offset in (("a",0),("a0",1)):
                v = annual.get((key, f"CY{year-offset}"), {}).get(cik)
                if v is not None:
                    data[key][field][cik] = v
    data["period"] = periods
    data["fyEnd"] = {
        cik: next((ends[(key, f"CY{year}")][cik] for key in ("rev","ni","eps")
                   if cik in ends.get((key,f"CY{year}"),{})), None) for cik,year in periods.items()
    }
    for cik, rev in list(data["rev"]["a"].items()):
        if rev <= 0 or data["ni"]["a"].get(cik,0) > rev:
            del data["rev"]["a"][cik]
    # Trailing earnings calculations need the prior calendar frame as their base.
    data["ttm"] = trailing(today, annual, fetch, "ni")
    # trailing diluted EPS, built the same way: the Street's P/E basis and the one the quote pages use (audit 9:45 H6)
    data["epsTtm"] = trailing(today, annual, fetch, "eps")
    return data


ANNUAL_SEASON = 4   # January to April: last year's annual reports are still arriving


def trailing(today, annual, fetch, key):
    """{cik: trailing 12 months} as of today. Until a company files last year's annual report, its newest twelve months
    still run through last year's third quarter, so from January to April those companies keep the sum worked out
    on last year's frames. Without this, nearly every trailing figure vanished on January 1."""
    fy = today.year - 1
    out = ni_ttm(today.year, annual.get((key, f"CY{fy}"), {}), fetch, key)
    if today.month <= ANNUAL_SEASON:
        for cik, v in ni_ttm(fy, annual.get((key, f"CY{fy - 1}"), {}), fetch, key).items():
            out.setdefault(cik, v)
    return out


def ni_ttm(y, annual, fetch, key="ni"):
    """{cik: trailing-12-month net income}, seen from calendar year y. A fiscal year that ended in y (frame CY{y}) is used
    as is; otherwise the year before's annual plus y's first three calendar-quarter frames minus the year before's same
    three (only when all six quarters are on file). Anything else keeps the last annual figure."""
    c = next(c for c in CONCEPTS if c[0] == key)
    tags, unit = c[2], c[3]
    this_year = fetch(key, "us-gaap", tags, unit, f"CY{y}")
    new = [fetch(key, "us-gaap", tags, unit, f"CY{y}Q{q}") for q in (1, 2, 3)]
    old = [fetch(key, "us-gaap", tags, unit, f"CY{y - 1}Q{q}") for q in (1, 2, 3)]
    out = dict(this_year)
    for cik, a in annual.items():
        if cik in this_year:
            out[cik] = this_year[cik]
        elif all(cik in d for d in new + old):
            out[cik] = a + sum(d[cik] for d in new) - sum(d[cik] for d in old)
        else:
            out[cik] = a
    for cik, v in this_year.items():
        out.setdefault(cik, v)
    return out


def spark_year(symbols):
    """{sym: (closes[], timestamps[])} with one year of daily closes; 20 symbols per Yahoo call."""
    out, fails = {}, 0
    for i in range(0, len(symbols), 20):
        chunk = symbols[i:i + 20]
        j = None
        for base in YAHOO:
            try:
                j = get(f"{base}/v8/finance/spark", params={"symbols": ",".join(chunk), "range": "2y", "interval": "1d"}, timeout=40)
                break
            except Exception:
                j = None
        if not j:
            fails += 1
            continue
        items = []
        if isinstance(j, dict) and "spark" in j:
            for res in (j["spark"].get("result") or []):
                resp = (res.get("response") or [{}])[0]
                closes = ((resp.get("indicators") or {}).get("quote") or [{}])[0].get("close") or []
                items.append((res.get("symbol"), closes, resp.get("timestamp") or []))
        elif isinstance(j, dict):
            for sym, d in j.items():
                if isinstance(d, dict):
                    items.append((d.get("symbol") or sym, d.get("close") or [], d.get("timestamp") or []))
        for sym, closes, ts in items:
            pairs = [(c, t) for c, t in zip(closes, ts or [None] * len(closes)) if c]
            # two years are fetched because Yahoo's "1y" starts a day after the same date last year; keep ~13 months,
            # enough for the 1-year return's base close (same date a year ago) and last year's final close (YTD)
            if pairs and pairs[-1][1]:
                pairs = [p for p in pairs if not p[1] or p[1] >= pairs[-1][1] - 400 * 86400]
            if len(pairs) >= 22:
                out[sym] = ([p[0] for p in pairs], [p[1] for p in pairs])
    if not out:
        raise RuntimeError("spark returned no one-year history")
    return out, fails


def fill_prior_close(hist, moves):
    """Yahoo's daily history sometimes lacks the session before the latest one (seen Dec 23, 2026: every stock), which
    turns a two-day move into the 1-day change. Put the close back from moves (symbols -> {sym: {"prev": x}}, the
    batch quotes); a stock whose close can't be found is returned, so its 1-day change is left blank."""
    from .src_market import NY, prior_session
    day = lambda t: datetime.fromtimestamp(t, NY).date()  # noqa: E731
    gaps = [s for s, (c, t) in hist.items() if len(t) > 1 and t[-1] and t[-2] and day(t[-2]) < prior_session(t[-1])]
    found = moves(gaps) if gaps else {}
    blank = set()
    for s in gaps:
        c, t = hist[s]
        prev = (found.get(s) or {}).get("prev")
        if prev:
            at = int(datetime.combine(prior_session(t[-1]), datetime.min.time(), NY).timestamp()) + 34200
            hist[s] = (c[:-1] + [prev, c[-1]], t[:-1] + [at, t[-1]])
        else:
            blank.add(s)
    return blank


def price_features(closes, stamps):
    c = closes
    px = c[-1]
    pc = lambda k: r((px / c[-1 - k] - 1) * 100, 2) if len(c) > k and c[-1 - k] else None  # noqa: E731
    ma = lambda n: sum(c[-n:]) / n if len(c) >= n else None  # noqa: E731
    ytd = None
    if stamps and stamps[-1]:
        yr = date.fromtimestamp(stamps[-1]).year
        prior = [cc for cc, t in zip(c, stamps) if t and date.fromtimestamp(t).year < yr]
        ytd = r((px / prior[-1] - 1) * 100, 2) if prior else None  # needs last year's final close in the one-year window
    # 14-day RSI with Wilder's smoothing, the standard definition (audit F-L: it was a plain 14-day average):
    # seed with the first 14 days' averages, then each day ag = (ag*13 + gain)/14 over the whole history we have
    d = [c[k] - c[k - 1] for k in range(1, len(c))]
    ag = al = None
    if len(d) >= 14:
        ag, al = sum(max(x, 0) for x in d[:14]) / 14, sum(max(-x, 0) for x in d[:14]) / 14
        for x in d[14:]:
            ag, al = (ag * 13 + max(x, 0)) / 14, (al * 13 + max(-x, 0)) / 14
    if ag is None:
        ag = al = 0
    rsi = 100.0 if al == 0 and ag > 0 else (r(100 - 100 / (1 + ag / al), 1) if al else None)
    return {"px": r(px, 2 if px >= 1 else 4), "d1": pc(1), "m1": pc(21), "m3": pc(63), "m6": pc(126), "y1": year_return(c, stamps), "ytd": ytd,
            "offHi": r((px / max(c) - 1) * 100, 2), "aboveLo": r((px / min(c) - 1) * 100, 2),
            "v50": r((px / ma(50) - 1) * 100, 2) if ma(50) else None, "v200": r((px / ma(200) - 1) * 100, 2) if ma(200) else None, "rsi": rsi}


# ---------------- share basis: ADRs, share classes, names ----------------
# Depositary receipts trade in the US as bundles of home-market shares (one LATAM ADR = 2,000 shares). The SEC
# cover page counts home-market shares, so price x that count overstates the company by the bundle size.
# Ratios below are the usual bundle sizes; a ratio implied by Nasdaq's market cap is snapped to the nearest one.
NICE_RATIOS = [1 / 10, 1 / 5, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14, 15, 16, 20, 25, 30, 40, 50, 60, 75, 80,
               100, 120, 125, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 10000]
CAP_CEILING = 6e12  # no listed company is worth more than this; a bigger figure is a share-count error


def nice_ratio(k, tol=0.15):
    """The usual depositary ratio nearest to k, or None when k is not within tol of one."""
    if not k or k <= 0:
        return None
    best = min(NICE_RATIOS, key=lambda x: abs(x / k - 1))
    return best if abs(best / k - 1) <= tol else None


def year_back(closes, stamps):
    """When the 1-year return's base close was: the first daily close on or after one year before the last bar."""
    start = stamps[-1] - 365 * 86400 if stamps and stamps[-1] else 0
    return next((t for c, t in zip(closes, stamps) if t and t >= start and c), start)


def year_return(closes, stamps, price=None):
    """% change from the first daily close on or after one year before the last bar to `price` (default: last close).
    The screener and the quote pages both use this, so the 1Y figure is the same everywhere."""
    if not closes or not stamps or not stamps[-1]:
        return None
    start = stamps[-1] - 365 * 86400
    if stamps[0] and stamps[0] > start + 7 * 86400:
        return None  # history does not reach back a full year
    base = next((c for c, t in zip(closes, stamps) if t and t >= start and c), None)
    px = price if price else closes[-1]
    return r((px / base - 1) * 100, 2) if base and px else None


_KEEP_UPPER = {"SA", "AG", "NV", "PLC", "LLC", "LP", "SAB", "CV", "ADR", "ADS", "II", "III", "IV", "USA", "US", "AB", "ASA", "SE", "SPA",
               "NA", "BV", "KK", "AS", "OYJ", "REIT", "ETF", "UK", "HK", "PT", "TBK", "DE", "LT", "AI", "ESG", "IT", "TV"}
_ABBR = {"JPMORGAN": "JPMorgan", "ICICI": "ICICI", "CORP": "Corp.", "INC": "Inc.", "CO": "Co.", "LTD": "Ltd.", "HLDGS": "Holdings", "INTL": "International"}


def clean_name(s, n=40):
    """SEC conformed names -> readable: 'TOYOTA MOTOR CORP/' -> 'Toyota Motor Corp.'; cut at a word, not mid-word."""
    import re
    s = (s or "").strip()
    s = re.sub(r"\s*/[A-Z]{0,3}/?\s*$", "", s).strip(" /,")  # state-of-incorporation tags: /DE/, /MD, trailing '/'
    if s and s == s.upper() and any(ch.isalpha() for ch in s):
        words = []
        for w in s.split():
            core = w.strip(".,()")
            if core in _ABBR:
                words.append(w.replace(core, _ABBR[core]).replace("..", "."))
            elif core in _KEEP_UPPER or re.fullmatch(r"([A-Z]\.)+[A-Z]?", core) or not re.search(r"[AEIOUY]", core) or re.search(r"[\d&]", core):
                words.append(w)
            else:
                words.append("-".join(p[:1] + p[1:].lower() for p in w.split("-")))
        s = " ".join(words)
        s = re.sub(r"\bOf\b|\bAnd\b|\bThe\b(?!^)", lambda m: m.group(0).lower(), s)
        s = s[:1].upper() + s[1:]
    if len(s) > n:
        cut = s[:n + 1].rsplit(" ", 1)[0].rstrip(",&-")
        s = cut if len(cut) >= n // 2 else s[:n]
    return s


def nasdaq_caps():
    """Use the cached Worker first. GitHub runners often time out reaching Nasdaq directly."""
    try:
        return _priced_caps(get("https://nathanskown.dev/api/market-caps", tries=2, timeout=28))
    except (RuntimeError, ValueError) as relay:
        try:
            return _priced_caps(get("https://api.nasdaq.com/api/screener/stocks",
                                    params={"tableonly": "true", "limit": "25", "download": "true"},
                                    tries=1, timeout=15))
        except (RuntimeError, ValueError) as direct:
            raise RuntimeError(f"Nasdaq relay: {relay}; direct: {direct}") from direct


def _priced_caps(j):
    data = j.get("data") if isinstance(j, dict) else None
    rows = data.get("rows") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        raise ValueError("Missing Nasdaq rows")
    out = {}
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("symbol"), str):
            continue
        sym = row["symbol"].strip().upper().replace("/", "-").replace("^", "-").replace(".", "-")
        try:
            cap = float(str(row.get("marketCap") or "").replace(",", "").replace("$", "") or 0)
            px = float(str(row.get("lastsale") or "").replace(",", "").replace("$", "") or 0)
        except ValueError:
            continue
        if sym and isfinite(cap) and isfinite(px) and cap > 0 and px > 0:
            out[sym] = (cap, px)
    if len(out) < 3000 or not {"MSFT", "NVDA", "AAPL"} <= out.keys():
        raise RuntimeError(f"Incomplete Nasdaq screener ({len(out)} priced rows)")
    return out


def earnings_caps(ecache, earn, today_iso):
    """{sym: (market cap $, date)} from Nasdaq's earnings calendar (already saved by the earnings job): the latest
    report on or before today, else the next upcoming one (whose cap was read when the calendar was fetched)."""
    past, ahead = {}, {}
    days = dict((ecache or {}).get("days") or {})
    for e in (earn or {}).get("upcoming", []) or []:
        days.setdefault(e.get("date") or "", []).append(e)
    for d in sorted(days):
        for e in days[d] or []:
            if not e.get("sym") or not e.get("mcap") or e["mcap"] <= 0:
                continue
            if d <= today_iso:
                past[e["sym"]] = (e["mcap"], d)
            else:
                ahead.setdefault(e["sym"], (e["mcap"], d))
    return {**ahead, **past}


def preview(screen):
    """Small first paint. Only used until the complete table arrives."""
    d = screen["d"]
    order = sorted(range(screen["n"]), key=lambda i: d["mcap"][i] or 0, reverse=True)[:25]
    return {**screen, "preview": True, "n": len(order),
            "d": {k: [values[i] for i in order] for k,values in d.items()}}
