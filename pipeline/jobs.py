"""The three jobs. Each writes JSON files under data/finance/ that the pages read.

market    (hourly in market hours): dashboard tiles, intraday charts, movers, sectors, yields, watchlist, headlines
daily     (each morning): index members, per-ticker quote pages, earnings season, macro
quarterly (monthly check): 13F institutional ownership from the SEC's quarterly data sets
"""
import re
import statistics
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from . import nyse as _nyse
from . import share_counts
from . import share_facts as facts
from . import share_units as su
from . import src_market as mk
from . import src_misc as mi
from . import src_sec as sec
from .net import CONFIG, STATUS, attempt, fomc_dates, get, now_iso, num, r, read, record, write

UNIVERSE = CONFIG["universe"]
TILES = [("spx", "^GSPC", "S&P 500", "", 2), ("ixic", "^IXIC", "Nasdaq Comp.", "", 2), ("dji", "^DJI", "Dow Jones", "", 2),
         ("rut", "^RUT", "Russell 2000", "", 2), ("vix", "^VIX", "VIX", "", 2), ("tnx", "^TNX", "US 10Y yield", "%", 2),
         ("dxy", "DX-Y.NYB", "US Dollar Idx", "", 2), ("wti", "CL=F", "WTI crude", "$", 2), ("gold", "GC=F", "Gold", "$", 2),
         ("btc", "BTC-USD", "Bitcoin", "$", 0),
         # global markets: off by default on the dashboard, visitors can add them from Customize
         ("ftse", "^FTSE", "FTSE 100", "", 2), ("dax", "^GDAXI", "DAX", "", 2), ("sx5e", "^STOXX50E", "Euro Stoxx 50", "", 2),
         ("n225", "^N225", "Nikkei 225", "", 2), ("hsi", "^HSI", "Hang Seng", "", 2), ("tsx", "^GSPTSE", "S&P/TSX", "", 2),
         ("eurusd", "EURUSD=X", "EUR/USD", "", 4), ("usdjpy", "JPY=X", "USD/JPY", "", 2), ("gbpusd", "GBPUSD=X", "GBP/USD", "", 4)]
SECTORS = [("XLK", "Technology"), ("XLE", "Energy"), ("XLC", "Communication"), ("XLF", "Financials"),
           ("XLY", "Cons. Discretionary"), ("XLI", "Industrials"), ("XLB", "Materials"), ("XLV", "Health Care"),
           ("XLRE", "Real Estate"), ("XLP", "Cons. Staples"), ("XLU", "Utilities")]


# ---- New York market clock. "Today" for stocks is the NYSE session, whatever the server's zone. ----
NY = ZoneInfo("America/New_York")
OPEN_MIN, CLOSE_MIN, EARLY_CLOSE_MIN = 9 * 60 + 30, 16 * 60, 13 * 60
INDEX_IDS = ("spx", "ixic", "dji", "rut")   # tiles that trade only in the US stock session


def split_dividends(div, now):
    """Trailing-year dividends per share as (regular, special). A payment is special when it is more than 2.5x the
    median of the (up to) four payments before it, which a one-step raise never is (same rule as worker/quote.js)."""
    pays = sorted((int(ts), float(a)) for ts, a in (div or {}).items() if a and float(a) > 0)
    regular = special = 0.0
    for k, (ts, a) in enumerate(pays):
        prev = [p[1] for p in pays[max(0, k - 4):k]]
        is_special = bool(prev) and a > 2.5 * statistics.median(prev)
        if ts >= now - 365 * 86400:
            if is_special:
                special += a
            else:
                regular += a
    return regular, special


def _utcnow():
    """The one clock every market-time decision here reads (tests replace it to check weekends and holidays)."""
    return datetime.now(timezone.utc)


HOLIDAYS, EARLY_CLOSE = frozenset(_nyse.HOLIDAYS), frozenset(_nyse.EARLY_CLOSE)  # one list: pipeline/nyse.py


def ny_now():
    return _utcnow().astimezone(NY)


def today():
    """Today's date in New York (not UTC: after 7-8 PM ET the UTC date is already tomorrow)."""
    return ny_now().date()


def trading_day(d):
    return d.weekday() < 5 and d.isoformat() not in HOLIDAYS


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


def close_min(d):
    return EARLY_CLOSE_MIN if d.isoformat() in EARLY_CLOSE else CLOSE_MIN


def close_at(d):
    """The NYSE close on day d, as an aware datetime."""
    m = close_min(d)
    return datetime(d.year, d.month, d.day, m // 60, m % 60, tzinfo=NY)


def market_clock(now=None):
    """Where the US stock market is: state pre / open / post (a trading day) or closed (weekend, holiday);
    session = the session whose moves are the latest (today's once it opens, otherwise the prior one);
    edition = the trading day a Digest written now belongs to (no new edition on weekends and holidays)."""
    n = (now or _utcnow()).astimezone(NY)
    d = n.date()
    mins = n.hour * 60 + n.minute
    if not trading_day(d):
        state = "closed"
    elif mins < OPEN_MIN:
        state = "pre"
    elif mins < close_min(d):
        state = "open"
    else:
        state = "post"
    return {"now": n, "today": d, "state": state, "session": d if state in ("open", "post") else prev_trading_day(d),
            "edition": d if trading_day(d) else prev_trading_day(d), "holiday": d.weekday() < 5 and not trading_day(d),
            "earlyClose": d.isoformat() in EARLY_CLOSE}


def session_day(tiles):
    """The New York date of the US stock session the index tiles describe (the S&P 500's last trade)."""
    t = (tiles.get("spx") or {}).get("time")
    return datetime.fromtimestamp(t, NY).date() if t else None


def stale_index_tiles(tiles):
    """Copy of tiles with each US index tile blanked (pct/chg None) when its last trade belongs to an earlier session
    than the S&P 500's, or lags it by more than 30 minutes in the same session. Yahoo's ^RUT can sit on the prior
    close well after the open, and a story built on it invents a small-cap move (audit 9:45 C1). Returns (tiles, ids)."""
    spx = tiles.get("spx") or {}
    st = spx.get("time")
    if not st:
        return tiles, []
    sday = datetime.fromtimestamp(st, NY).date()
    out, stale = dict(tiles), []
    for k in INDEX_IDS:
        t = tiles.get(k)
        if k == "spx" or not t or not t.get("time"):
            continue
        # a price exactly equal to the prior close while the S&P 500 has moved is the feed repeating yesterday's close
        # (seen Dec 11: ^RUT 2653.026 = prior close at 3:58 PM, chg 0.0), not a flat day
        stuck = t.get("price") is not None and t.get("price") == t.get("prev") and (spx.get("chg") or 0) != 0
        if datetime.fromtimestamp(t["time"], NY).date() < sday or st - t["time"] > 1800 or stuck:
            out[k] = {**t, "pct": None, "chg": None, "staleFrom": t.get("time")}
            stale.append(k)
    return out, stale


def report_passed(e, now=None):
    """True once a company's report time has passed on the New York clock: before-the-open reports at the 9:30 open,
    after-the-close reports by 5:30 PM. With no time given the whole day has to pass (5:30 PM) before it counts."""
    now = (now or _utcnow()).astimezone(NY)
    d, today_ = e.get("date") or "", now.date().isoformat()
    if d != today_:
        return d < today_
    return now.hour * 60 + now.minute >= (OPEN_MIN if (e.get("when") or "").upper() == "BMO" else 17 * 60 + 30)


def ds(d):
    return d.isoformat()


# =====================================================================================
# MARKET
# =====================================================================================

US_SESSION = INDEX_IDS + ("vix", "tnx")   # measured against the prior NYSE session's close


def _tile(tid, sym, name, unit, dec):
    ch = mk.chart(sym, "1d", "5m")
    q = mk.quote_from_chart(ch, mk.daily(sym), tid in US_SESSION)
    step = max(1, len(ch["c"]) // 80)
    # our label wins over Yahoo's raw name ("CBOE Interest Rate 10 Year T Note", "Crude Oil Jan 27"): spread q first
    return {**q, "id": tid, "sym": sym, "name": name, "unit": unit, "dec": dec,
            "t": ch["t"][::step], "c": [r(x, 4) for x in ch["c"][::step]]}


def keep_newer(tile, old):
    """After the close the feed can go back to an older quote (Dec 22, 2026). The later trade already on file stays,
    measured against the comparison close just verified for its session."""
    if not old or not old.get("time") or not tile.get("time") or old.get("price") is None or old["time"] <= tile["time"]:
        return tile
    day = lambda x: datetime.fromtimestamp(x["time"], NY).date()  # noqa: E731
    out = {**tile, "price": old["price"], "time": old["time"]}
    if (old.get("t") or [0])[-1] > (tile.get("t") or [0])[-1]:
        out.update(t=old["t"], c=old["c"])
    prev = tile.get("prev") if day(old) == day(tile) else old.get("prev")
    chg = old["price"] - prev if prev else None
    return {**out, "prev": prev, "chg": r(chg, 4), "pct": r(chg / prev * 100, 3) if prev else None}


def members():
    m = read("members.json")
    if not m:
        m = attempt("members (wikipedia)", build_members, default=None) or {"sp500": [], "sectors": {}, "names": {}}
    return m


def build_members():
    old = read("members.json", {}) or {}
    out = {"sectors": dict(old.get("sectors") or {}), "names": dict(old.get("names") or {})}
    # when each S&P list was last read from Wikipedia: a kept list keeps its old date (audit F-M5)
    sp_asof = dict(old.get("spAsOf") or {})
    for key, page in [("sp500", "List_of_S%26P_500_companies"), ("sp400", "List_of_S%26P_400_companies"),
                      ("sp600", "List_of_S%26P_600_companies")]:
        rows = attempt(f"index members {key}", mk.index_members, page, default=None)
        if not rows:
            # Wikipedia sometimes answers 429. Keep yesterday's list instead of publishing a blank one.
            out[key] = list(old.get(key) or [])
            st = STATUS.get(f"index members {key}")
            if st is not None and not st.get("ok"):
                kept = f"kept the last good list ({len(out[key])} names)" if out[key] else "no earlier list to keep"
                st["note"] = kept
            continue
        out[key] = [x["sym"] for x in rows]
        sp_asof[key] = today().isoformat()
        for x in rows:
            out["sectors"][x["sym"]] = x["sector"]
            out["names"][x["sym"]] = x["name"]
    if not out["sp500"]:
        raise RuntimeError("S&P 500 list empty")
    # A stock is in one S&P index at a time. Wikipedia's smaller-index tables are updated late, so a promoted stock can
    # sit in both (PAYC in the 400 and the 600); the larger index wins (audit F-M2).
    seen = set()
    for key in ("sp500", "sp400", "sp600"):
        dup = [s for s in out[key] if s in seen]
        if dup:
            out[key] = [s for s in out[key] if s not in seen]
            record(f"index members {key} overlap removed", True, note=", ".join(sorted(dup))[:200])
        seen |= set(out[key])
    asof, fresh = dict(old.get("russellAsOf") or {}), {}
    for key in ("r1000", "r2000"):  # Russell lists from iShares; keep yesterday's list if today's download fails
        got = attempt(f"index members {key} (iShares)", mk.russell_members, key, default=None)
        got_asof = mk.RUSSELL_ASOF.get(key) if got else None
        if got and got_asof and date.fromisoformat(got_asof).weekday() >= 5:
            # a weekend-dated holdings file is not a trading day's list; keep the last weekday list so changes are
            # measured between two real sessions
            record(f"index members {key} weekend file skipped", True, note=f"holdings dated {got_asof}")
            got = None
        out[key] = got or old.get(key, [])
        fresh[key] = bool(got)
        if got:
            asof[key] = got_asof or today().isoformat()
    # the pages and /status read these: a stale or empty list is shown as such, never silently dropped
    out["russellAsOf"] = asof
    out["russellFresh"] = fresh
    out["spAsOf"] = sp_asof
    log_index_changes(old, out, asof)
    write("members.json", out)
    return out


_NOT_COMMON = __import__("re").compile(r"\d|-(W|WS|WT|R|RT|U|UN|P[A-Z]?)$|-R-W$")


def _common_stock(sym, cik_of):
    """Only ordinary shares count as index changes: no warrants (ENVXW), rights or units (UWMC-R-W), preferreds,
    or the placeholder codes iShares uses for pending corporate actions (2200964D). A W/R/U ending marks a warrant,
    right or unit only when the shorter ticker is the same company (ROKU is not a unit of ROK)."""
    if not sym or _NOT_COMMON.search(sym):
        return False
    for suf in ("WS", "W", "R", "U"):
        base = sym[:-len(suf)]
        if len(sym) > len(suf) + 2 and sym.endswith(suf) and base in cik_of and cik_of.get(sym) == cik_of[base]:
            return False
    return True


def _last_business_day(d):
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return d


def log_index_changes(old, new, russell_asof=None):
    """Keep a running log of index adds and drops (data/finance/index_changes.json), found by comparing
    today's member lists with yesterday's. Lists that came back empty or shrank by more than a tenth are
    treated as a failed download, not as mass deletions. A change is listed only once it is still there on the next
    day's list (iShares files sometimes drop a name for a day and put it back), dated the session it first showed."""
    from .src_screen import clean_name
    t = read("tickers.json", {}) or {}
    cols = t.get("fields") or ["sym", "name", "cik", "exch"]
    sec_names = {row[cols.index("sym")]: row[cols.index("name")] for row in t.get("t", [])}
    cik_of = {row[cols.index("sym")]: row[cols.index("cik")] for row in t.get("t", [])}
    names = {**(old.get("names") or {}), **(new.get("names") or {})}
    nm = lambda s: names.get(s) or clean_name(sec_names.get(s) or "") or s  # noqa: E731
    log = read("index_changes.json", {"changes": []}) or {"changes": []}
    run_day = _last_business_day(today()).isoformat()
    label = {"sp500": "S&P 500", "sp400": "S&P MidCap 400", "sp600": "S&P SmallCap 600", "r1000": "Russell 1000", "r2000": "Russell 2000"}
    pending, confirmed = [], []
    for key, idx_name in label.items():
        a, b = set(old.get(key) or []), set(new.get(key) or [])
        if not a or not b or len(b) < 0.9 * len(a):
            pending += [p for p in log.get("pending", []) if p["index"] == idx_name]  # nothing to check against today
            continue
        day = (russell_asof or {}).get(key) if key in ("r1000", "r2000") else run_day
        day = day or run_day
        diffs = {(s, "added") for s in b - a} | {(s, "removed") for s in a - b}
        for p in [p for p in log.get("pending", []) if p["index"] == idx_name]:
            still = (p["sym"] in b) if p["change"] == "added" else (p["sym"] not in b)
            back = (p["sym"], "removed" if p["change"] == "added" else "added")
            if not still:
                diffs.discard(back)  # flipped back: neither side is a real change
                continue
            if day > p["first"]:
                confirmed.append({"date": p["first"], "index": idx_name, "sym": p["sym"], "name": nm(p["sym"]), "change": p["change"]})
            else:
                pending.append(p)
        for s, ch in sorted(diffs):
            if _common_stock(s, cik_of):
                pending.append({"first": day, "index": idx_name, "sym": s, "change": ch})
    # tidy the whole log with today's rules: common stock only, weekday dates, names instead of tickers
    kept = []
    for c in confirmed + log.get("changes", []):
        if not _common_stock(c["sym"], cik_of):
            continue
        d = date.fromisoformat(c["date"])
        c = {**c, "date": _last_business_day(d).isoformat()}
        if not c.get("name") or c["name"] == c["sym"]:
            c["name"] = nm(c["sym"])
        c["name"] = mk.no_marks(c["name"])
        kept.append(c)
    # an add and a drop of the same stock in the same index within three days is a flip-flop, not two changes
    flip = set()
    for i, c in enumerate(kept):
        for c2 in kept[i + 1:]:
            if c2["sym"] == c["sym"] and c2["index"] == c["index"] and c2["change"] != c["change"] and \
                    abs((date.fromisoformat(c2["date"]) - date.fromisoformat(c["date"])).days) <= 3:
                flip |= {id(c), id(c2)}
    kept = [c for c in kept if id(c) not in flip]
    kept.sort(key=lambda c: c["date"], reverse=True)
    new_log = {"changes": kept[:400], "pending": pending, "updated": log.get("updated")}
    if new_log != {k: log.get(k) for k in new_log}:
        new_log["updated"] = now_iso()
        write("index_changes.json", new_log)


# "Notable": a whole-word match on market-moving terms, never on spam (class-action ads, market-size reports),
# and a press release only counts when it names a listed company. Same rule as worker/live.js and the pages.
NOTABLE_RE = __import__("re").compile(r"\b(acquires?|acquired|acquisition|merger|to buy|buyout|takeover|bankrupt(cy)?|chapter 11|guidance|outlook|forecast|recalls?|subpoena|sec charges|fda (approv|clear)\w*|fomc|rate (cut|hike|decision)s?|tariffs?|downgrades?d?|upgrades?d?|layoffs?|job cuts|ceo|cfo|resigns?|steps down|buyback|repurchase|stock split|ipo|trading halt|halts trading|outage|data breach|activist|13d|beats|misses|earnings)\b", __import__("re").I)
SPAM_RE = __import__("re").compile(r"lost money|who lost|class action|securities fraud|law firm|attorney|investigation on behalf|investors who|reminds investors|shareholder alert|deadline|recover losses|market to reach|market size|cagr|webinar", __import__("re").I)


def is_notable(title, kind, tickers, link=""):
    if SPAM_RE.search(title or "") or mi.is_promo(title, link):
        return False
    if kind == "Press release" and not tickers:
        return False
    return bool(NOTABLE_RE.search(title or ""))


# Digest relevance: a publication story must be about markets, companies or the economy; a press release must not be routine corporate boilerplate
MARKET_RE = __import__("re").compile(r"\b(stocks?|shares|market|markets|wall street|dow|nasdaq|s&p|russell|fed|fomc|rates?|yields?|treasur\w+|inflation|cpi|jobs?|payrolls?|economy|economic|earnings|profit|revenue|guidance|oil|crude|gold|bitcoin|dollar|tariffs?|trade|bank|banks|ipo|merger|acquisition|deal|bonds?|credit|recession|investors?|traders?|etf|sector|ceo|layoffs?|futures|equit\w+|indexes|index)\b", __import__("re").I)
BOILER_RE = __import__("re").compile(r"announces? (the )?(date|timing)|conference call|to (present|participate|host|attend)|webinar|appoints?|names? .{0,40} (as|to) |expands?|launch(es)?|partnership|partners? with|celebrates?|recognized|award|retirement|leadership transition|to ring", __import__("re").I)


def digest_relevant(h):
    t = h.get("title", "")
    if h.get("type") == "Publication":
        return bool(h.get("tickers")) or bool(MARKET_RE.search(t))
    return bool(h.get("notable")) and not BOILER_RE.search(t)


# Headlines page: market words plus the global stories that move markets (oil cartel, chips, sanctions, shipping lanes)
WORLD_MARKET_RE = __import__("re").compile(r"\b(opec\+?|chips?|chipmakers?|semiconductors?|sanctions?|hormuz|tankers?|shipping|imf|ecb|boj|"
                                           r"central banks?|yuan|yen|euro|gdp|exports?|imports?|deficit|debt|budget|ai|startups?|valuation|"
                                           r"funding|bankers?|lenders?|refiner\w*|airlines?|automakers?|retailers?|box office|crypto\w*|utilit\w*)\b", __import__("re").I)


def tracked_tickers():
    """Companies the site follows: the S&P 1500, the Russell 1000 and the quote-page universe."""
    m = read("members.json", {}) or {}
    out = set(UNIVERSE)
    for k in ("sp500", "sp400", "sp600", "r1000"):
        out |= set(m.get(k) or [])
    return out


def headline_ok(h, tracked):
    """Keep a headline only when it is about markets, companies or the economy. A publication story needs a ticker or a
    market word; a press release must name a company the site follows (wires carry charity events and lifestyle PR)."""
    t = h.get("title", "")
    if not mi.is_english(t) or mi.is_junk(t, h.get("source", "")):
        return False
    if h.get("type") == "Publication":
        return bool(h.get("tickers")) or bool(MARKET_RE.search(t)) or bool(WORLD_MARKET_RE.search(t))
    if h.get("type") == "Press release":
        return any(x in tracked for x in h.get("tickers") or []) and not SPAM_RE.search(t)
    return True


def dash_headlines(heads, n=8, floor=4):
    """The dashboard's short Headlines list: news stories and notable press releases first. SEC filings (titled only
    "8-K - Company Inc.", which says nothing on its own) and ordinary press releases only fill in when there are fewer
    than `floor` of those; the full Headlines page still lists them all. Newest first either way."""
    heads = sorted(heads, key=lambda h: h.get("published") or "", reverse=True)
    pick = [h for h in heads if h.get("type") == "Publication" or (h.get("type") == "Press release" and h.get("notable"))][:n]
    if len(pick) < floor:
        pick += [h for h in heads if h not in pick][:floor - len(pick)]
    return sorted(pick, key=lambda h: h.get("published") or "", reverse=True)


ITEM_NOTABLE = ("1.01", "1.03", "2.01", "2.02", "2.05", "2.06", "4.02", "5.02")


ANNOUNCED = "earnings_dates.json"   # results dates companies announced in press releases: {sym: {date, when, link, seen}}
_EXCH_TICKER = __import__("re").compile(r"\((?:NYSE|NASDAQ|Nasdaq|NYSE American|Cboe)[^:)]*:\s*([A-Z.]{1,6})\)")


def _note_announced(announced, it, d0):
    """Keep the results date a company's own press release announces ('Acme to Report Results on January 28')."""
    text = (it.get("title") or "") + ". " + (it.get("summary") or "")
    got = mi.announced_date(text, d0)
    ticks = set(_EXCH_TICKER.findall(text))
    if got and len(ticks) == 1:
        sym = ticks.pop().replace(".", "-")
        announced[sym] = {"date": got[0], "when": got[1], "link": it.get("link"), "seen": now_iso()}


def headlines():
    import re
    old = read("headlines.json", {}) or {}
    tracked = tracked_tickers()
    seen = {}
    for h in old.get("items", []):  # earlier runs' items get today's rules too (prefixes, publisher, off-topic, promo)
        h = {**h, "title": mi.clean_title(h.get("title", ""))}
        h["publisher"] = mi.publisher(h.get("link"), h.get("source", ""))
        if h.get("notable") and mi.is_promo(h["title"], h.get("link")):
            h["notable"] = False
        if headline_ok(h, tracked):
            seen[h["link"]] = h
    c2t = attempt("sec ticker map", sec.cik_to_ticker, default={}) or {}
    alias = {}
    for t, info in UNIVERSE.items():
        for a in info.get("aliases", []):
            alias[a.lower()] = t
    fresh = 0
    announced, d0 = read(ANNOUNCED, {}) or {}, today()
    for kind, feeds in CONFIG["feeds"].items():
        for src, url in feeds.items():
            items = attempt(f"feed: {src}", mi.feed, url, default=[]) or []
            if kind == "Press release":
                for it in items:
                    _note_announced(announced, it, d0)
            if not items:
                st = STATUS.get(f"feed: {src}")
                if st is not None and not st.get("ok"):
                    st["note"] = "kept earlier headlines"
            for it in items[:60]:
                if it["link"] in seen:
                    continue
                if not mi.is_english(it["title"]) or mi.is_junk(it["title"], src):
                    continue
                title, summ = mi.clean_title(it["title"]), it.get("summary", "")
                tick = set(re.findall(r"\((?:NYSE|NASDAQ|Nasdaq|NYSE American|Cboe)[^:)]*:\s*([A-Z.]{1,6})\)", title + " " + summ))
                tick |= set(re.findall(r"\$([A-Z]{1,5})\b", title))
                low = title.lower()
                for a, t in alias.items():
                    if re.search(r"\b" + re.escape(a) + r"\b", low):
                        tick.add(t)
                items_hit = False
                if kind == "SEC filing":
                    m = re.search(r"\((\d{6,10})\)", title)
                    if m and int(m.group(1)) in c2t:
                        tick.add(c2t[int(m.group(1))])
                    items_hit = any(("Item " + x) in summ for x in ITEM_NOTABLE) or "13D" in title
                    title = re.sub(r"\s*\(\d{6,10}\)\s*\((Filer|Subject)\)", "", title)
                notable = items_hit or is_notable(title, kind, tick, it["link"])
                h = {"title": title[:240], "link": it["link"], "source": src, "publisher": mi.publisher(it["link"], src), "type": kind,
                     "published": it.get("published") or now_iso(), "firstSeen": now_iso(),
                     "tickers": sorted(t.replace(".", "-") for t in tick)[:6], "notable": notable}
                if not headline_ok(h, tracked):
                    continue
                seen[it["link"]] = h
                fresh += 1
    items = sorted(seen.values(), key=lambda h: h["published"], reverse=True)[:400]
    write(ANNOUNCED, {s_: a for s_, a in announced.items() if a["date"] >= ds(d0 - timedelta(days=7))})
    write("headlines.json", {"updated": now_iso(), "fresh": fresh, "items": items})
    return items


def ext_movers(syms, names, now=None, n=5):
    """Pre-market (4:00-9:30 AM ET) or after-hours (4:00-8:00 PM ET) moves for the largest S&P 500 companies
    (audit 9:45 limits #5): the last extended-hours trade against the last regular-session close, and its time.
    None outside those windows. Extended-hours trading is thin, so the page says so."""
    from concurrent.futures import ThreadPoolExecutor
    now = now or _utcnow()
    nyn = now.astimezone(NY)
    d, mins = nyn.date(), nyn.hour * 60 + nyn.minute
    if not trading_day(d):
        return None
    if 4 * 60 <= mins < OPEN_MIN:
        kind, lo, hi = "pre", 4 * 60, OPEN_MIN
    elif close_min(d) <= mins < 20 * 60:
        kind, lo, hi = "post", close_min(d), 20 * 60
    else:
        return None

    def one(sym):
        try:
            ch = mk.chart(sym, "5d", "5m", prepost=True)
        except Exception:  # noqa: BLE001
            return None
        # the official last close: Yahoo's regularMarketPrice is the prior close before the open and today's after it
        reg_close, ext_px, ext_t, bars = (ch.get("meta") or {}).get("regularMarketPrice"), None, None, 0
        for t, c in zip(ch["t"], ch["c"]):
            x = datetime.fromtimestamp(t, NY)
            m = x.hour * 60 + x.minute
            if x.date() == d and lo <= m < hi and not (kind == "post" and m < lo + 5):  # 4:00 PM bar = closing auction
                ext_px, ext_t, bars = c, t, bars + 1
        # Yahoo gives no extended-hours volume, so ask for trades in at least three 5-minute bars instead
        if not reg_close or not ext_px or bars < 3:
            return None
        return {"sym": sym, "name": names.get(sym, sym), "price": r(ext_px, 2), "ref": r(reg_close, 2),
                "pct": r((ext_px / reg_close - 1) * 100, 2), "bars": bars, "time": ext_t}
    with ThreadPoolExecutor(max_workers=6) as ex:
        rows = [x for x in ex.map(one, syms) if x]
    record("extended-hours quotes", bool(rows), n=len(rows), note=f"{kind}: {len(rows)} of {len(syms)}")
    if not rows:
        return None
    rows.sort(key=lambda x: x["pct"])
    return {"kind": kind, "asOf": now.replace(microsecond=0).isoformat(), "n": len(rows), "universe": len(syms),
            "up": [x for x in rows[::-1] if x["pct"] > 0][:n], "down": [x for x in rows if x["pct"] < 0][:n]}


def mover_volume(rows, now=None):
    """Volume context for the movers (audit 9:45 limits #1): shares traded in the session so far, the 20-session
    average, and the pace (so-far volume over the average share of a full day by this point of the session, a
    straight-line share of the day; volume runs heavier at the open and close, so early paces run high).
    Adds vol, avgVol, rvol and volAt to each row in place."""
    import statistics
    now = now or _utcnow()
    clock = market_clock(now)
    nyn = now.astimezone(NY)
    d = nyn.date()
    if clock["state"] == "open":
        span = close_min(d) - OPEN_MIN
        frac = min(1.0, max(0.05, (nyn.hour * 60 + nyn.minute - OPEN_MIN) / span))
    else:
        frac = 1.0
    for row in rows:
        ch = attempt(f"volume {row['sym']}", mk.chart, row["sym"], "3mo", "1d", default=None)
        if not ch or len(ch["v"]) < 21:
            continue
        today_v = ch["v"][-1]
        base = [x for x in ch["v"][-21:-1] if x]
        if not today_v or len(base) < 15:
            continue
        avg = statistics.mean(base)
        row.update({"vol": int(today_v), "avgVol": int(avg), "rvol": r(today_v / (avg * frac), 2), "volAt": int(now.timestamp()),
                    "volPace": clock["state"] == "open"})
    return True


def _as_of(tiles):
    """asOf is the last US index trade (S&P 500, Nasdaq, Dow, Russell), so a Friday close stays dated Friday all weekend;
    liveAsOf is the newest trade of any tile (futures, crypto and FX trade around the clock).
    session says which NYSE session the index moves belong to and when it closed, so pages can label it "Fri close"."""
    idx = [t.get("time") or 0 for t in tiles if t.get("id") in INDEX_IDS]
    out = {"asOf": max(idx or [0]) or None, "liveAsOf": max([t.get("time") or 0 for t in tiles] or [0]) or None, "session": None}
    if out["asOf"]:
        d = datetime.fromtimestamp(out["asOf"], NY).date()
        out["session"] = {"date": ds(d), "closeAt": close_at(d).astimezone(timezone.utc).isoformat(), "earlyClose": ds(d) in EARLY_CLOSE}
    return out


def market():
    prev = read("dashboard.json", {}) or {}
    prev_asof = prev.get("sectionAsOf") or {}
    now = now_iso()
    asof = {}

    def carry(key, fresh, ok, items_key=None):
        """When a section's source failed, keep the previous run's section with its own (older) timestamp instead of
        publishing an empty section under a fresh one. Lists that came back partial are topped up item by item."""
        old = prev.get(key)
        if ok:
            asof[key] = now
            if items_key and isinstance(old, list) and isinstance(fresh, list):
                have = {x.get(items_key) for x in fresh}
                missing = [dict(x, asOf=x.get("asOf") or prev_asof.get(key) or prev.get("updated")) for x in old
                           if x.get(items_key) not in have]
                if missing:  # partial: keep the fresh items, carry the rest with their old time
                    order = [x.get(items_key) for x in old]
                    fresh = sorted(fresh + missing, key=lambda x: order.index(x.get(items_key)) if x.get(items_key) in order else len(order))
            return fresh
        if old:
            asof[key] = prev_asof.get(key) or prev.get("updated")
            record(f"carried forward: {key}", True, note=f"source failed; showing the section from {asof[key]}")
            return old
        asof[key] = None
        return fresh

    tiles = [x for x in (attempt(f"chart {t[1]}", _tile, *t) for t in TILES) if x]
    was = {t.get("id"): t for t in prev.get("tiles") or []}
    tiles = [keep_newer(t, was.get(t["id"])) for t in tiles]
    tiles = carry("tiles", tiles, bool(tiles), "id")
    sectors = []
    for sym, name in SECTORS:
        ch, days = attempt(f"sector {sym}", mk.chart, sym, "1d", "1d"), attempt(f"sector {sym} daily", mk.daily, sym)
        q = mk.quote_from_chart(ch, days) if ch and days else {"pct": None}
        if q["pct"] is not None:
            sectors.append({"sym": sym, "name": name, "pct": q["pct"]})
    sectors = carry("sectors", sectors, bool(sectors), "sym")
    mem = members()
    sp = mem.get("sp500", [])
    movers, breadth = {"gainers": [], "losers": []}, None
    px = attempt("S&P 500 batch quotes (spark)", mk.spark, sp, default={}) if sp else {}
    if px:
        rows = [{"sym": s, "name": mem["names"].get(s, s), "sector": mem["sectors"].get(s), **v} for s, v in px.items()]
        rows.sort(key=lambda x: x["pct"])
        movers = {"gainers": rows[::-1][:8], "losers": rows[:8]}
        attempt("movers volume", mover_volume, movers["gainers"] + movers["losers"])
        breadth = {"adv": sum(1 for x in rows if x["pct"] > 0), "dec": sum(1 for x in rows if x["pct"] < 0), "n": len(rows)}
    movers = carry("movers", movers, bool(px))
    breadth = carry("breadth", breadth, bool(px))
    curve = attempt("treasury yield curve", mk.treasury_curve)
    curve = carry("curve", curve, bool(curve))
    watch = []
    for s in CONFIG["watchlist"]:
        ch, days = attempt(f"watch {s}", mk.chart, s, "1d", "5m"), attempt(f"watch {s} daily", mk.daily, s)
        if ch and days:
            q = mk.quote_from_chart(ch, days)
            watch.append({"sym": s, "name": q["name"] or s, "price": q["price"], "pct": q["pct"], "time": q["time"], "inUniverse": s in UNIVERSE})
    watch = carry("watch", watch, bool(watch), "sym")
    heads = attempt("headlines", headlines, default=[]) or (read("headlines.json", {}) or {}).get("items", [])
    tracked = tracked_tickers()
    heads = [h for h in heads if headline_ok(h, tracked)]  # same rules as the Headlines page
    write("dashboard.json", {"updated": now, **_as_of(tiles), "sectionAsOf": asof, "tiles": tiles, "sectors": sectors, "movers": movers,
                             "breadth": breadth, "curve": curve, "watch": watch, "headlines": dash_headlines(heads)})
    attempt("prediction-market odds", odds)
    attempt("earnings season (same-day results)", earnings, mem, True)
    attempt("market digest", digest)


# =====================================================================================
# DAILY: quotes
# =====================================================================================

def _slice_since(t, c, since_ts):
    i = next((k for k, x in enumerate(t) if x >= since_ts), len(t))
    return t[i:], c[i:]


def end_on_quote(t, c, q):
    """End daily bars on the quote itself (same rule as endOnQuote in worker/quote.js): Yahoo can post a day's close late,
    which left the longer charts a day behind the price above them."""
    if not t or not q.get("price") or not q.get("time") or q["time"] <= t[-1]:
        return t, c
    day = lambda s: datetime.fromtimestamp(s, NY).date()
    keep = len(t) - (day(t[-1]) == day(q["time"]))
    return t[:keep] + [q["time"]], c[:keep] + [q["price"]]


def year_line(t, c, year_start):
    """The year-to-date line: last year's final close, then this year's (only this year's if the history starts in it)."""
    k = next((k for k, x in enumerate(t) if x >= year_start), len(t))
    k = k - 1 if 0 < k < len(t) else k
    return t[k:], c[k:]


def quote_page(sym, info, mem, spx_daily, cal, u):
    from .src_screen import clean_name, year_back, year_return
    cik, title = sec.tickers().get(sym, (None, None))
    d1 = mk.chart(sym, "1d", "5m")
    d5 = mk.chart(sym, "5d", "30m")
    y5 = mk.chart(sym, "5y", "1d", events="div")
    q = mk.quote_from_chart(d1, y5["days"])
    price = q["price"]
    t, c, v = y5["t"], y5["c"], y5["v"]
    now = time.time()
    # the year of the last session, not the calendar's (same rule as the screener and worker/quote.js): from Jan 1 until
    # the first session of the new year, year to date is still the old year's
    last_bar = next((x for x, y in zip(reversed(t), reversed(c)) if y), now)
    year_start = datetime(datetime.fromtimestamp(last_bar, timezone.utc).year, 1, 1, tzinfo=timezone.utc).timestamp()

    def pack(tt, cc, step=1):
        k = (len(tt) - 1) % step if tt else 0   # count back from the newest point, so the last one is always kept
        return {"t": tt[k::step], "c": [r(x, 3) for x in cc[k::step]]}
    charts = {"1D": pack(d1["t"], d1["c"]), "5D": pack(d5["t"], d5["c"])}
    ct, cc_ = end_on_quote(t, c, q)
    for key, days in (("1M", 31), ("6M", 183)):
        tt, cc = _slice_since(ct, cc_, now - days * 86400)
        charts[key] = pack(tt, cc)
    charts["1Y"] = pack(*_slice_since(ct, cc_, year_back(c, t)))   # starts on the close `y1` below counts from
    # the line starts at last year's final close, the base of `ytd` below, so the chart's % and the site's agree
    charts["YTD"] = pack(*year_line(ct, cc_, year_start))
    charts["5Y"] = pack(ct, cc_, 5)
    # stats
    prior_close = next((c[k - 1] for k in range(len(t)) if t[k] >= year_start and k > 0), None)
    ytd = (price / prior_close - 1) * 100 if price and prior_close else None
    y1 = year_return(c, t, price)  # same rule as the screener, so both pages show the same 1-year return
    div_ttm, div_special = split_dividends(y5["div"], now)  # special one-offs split out (Costco's $30)
    vols = [x for x in v[-63:] if x]
    beta = None
    if spx_daily and len(t) > 300:  # weekly returns vs the S&P 500, sampled on the same trading days
        day = lambda ts: datetime.fromtimestamp(ts, timezone.utc).date()  # noqa: E731
        sp = {day(ts): x for ts, x in spx_daily}
        pts = [(c[k], sp[day(t[k])]) for k in range(len(t)) if day(t[k]) in sp]
        pairs = [(pts[k][0] / pts[k - 5][0] - 1, pts[k][1] / pts[k - 5][1] - 1) for k in range(5, len(pts), 5)]
        if len(pairs) > 30:
            xs = [p[1] for p in pairs]
            ys = [p[0] for p in pairs]
            mx, my = statistics.mean(xs), statistics.mean(ys)
            var = sum((x - mx) ** 2 for x in xs)
            beta = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / var if var else None
    fin = attempt(f"sec facts {sym}", sec.financials, cik, default=None) if cik else None
    sub = attempt(f"sec filings {sym}", sec.submissions, cik, default=None) if cik else None
    filings = sec.recent_filings(sub) if sub else []
    # one settled share count (pipeline/share_units.py): every class for market cap, this ticker's class for ownership
    shares, eps_ttm = u.get("own") or u.get("all"), (fin or {}).get("epsTTM")
    if eps_ttm and info.get("classRatio"):
        eps_ttm = eps_ttm / info["classRatio"]
    ends = [x["end"] for x in (fin or {}).get("quarters", [])[-4:]]
    if u["ratio"] != 1 or (ends and su.factor(u["splits"], ends[0], ds(today())) != 1):
        eps_ttm = None   # reported per home-market share, or partly before a split: use whole-company earnings below
    mcap = price * u["all"] if price and u.get("all") else None
    nxt = next((x for x in cal if x["sym"] == sym and x["date"] >= ds(today())), None)
    pe = price / eps_ttm if eps_ttm and eps_ttm > 0 and price else None
    ni4 = [q["ni"] for q in (fin or {}).get("quarters", [])[-4:] if q.get("ni") is not None]
    if pe is None and mcap and (fin or {}).get("ttmOk") and len(ni4) == 4 and sum(ni4) > 0:
        pe = mcap / sum(ni4)  # market cap over trailing net income: same ratio, no per-share data needed
    quarters = []
    if fin:
        qs = fin["quarters"]
        by_end = {x["end"]: x for x in qs}
        for x in qs[-5:]:
            ya = (date.fromisoformat(x["end"]) - timedelta(days=365))
            prev = min(by_end.values(), key=lambda y: abs((date.fromisoformat(y["end"]) - ya).days)) if by_end else None
            yoy = None
            if prev and abs((date.fromisoformat(prev["end"]) - ya).days) < 20 and prev.get("rev") and x.get("rev"):
                yoy = (x["rev"] / prev["rev"] - 1) * 100
            quarters.append({"end": x["end"], "rev": r(x["rev"] / 1e6 if x["rev"] else None, 1), "revYoY": r(yoy, 1),
                             "gm": r(x["gp"] / x["rev"] * 100 if x.get("gp") and x.get("rev") else None, 1),
                             "op": r(x["op"] / 1e6 if x.get("op") else None, 1), "ni": r(x["ni"] / 1e6 if x.get("ni") else None, 1),
                             "eps": r(x["eps"], 2), **({"accn": x["accn"], "form": x.get("form")} if x.get("accn") else {})})
    ins = attempt(f"form 4 {sym}", sec.insiders, cik, filings, default=[]) if cik else []
    cutoff = ds(today() - timedelta(days=365))
    yr = [x for x in ins or [] if (x.get("date") or x["filed"]) >= cutoff]
    buys = [x for x in yr if x["code"] == "P"]
    sells = [x for x in yr if x["code"] == "S"]
    unverified = any(not x.get("price") for x in buys + sells)
    net = sum((x["shares"] or 0) * (x["price"] or 0) for x in buys) - sum((x["shares"] or 0) * (x["price"] or 0) for x in sells)
    insider = {"rows": [x for x in (ins or []) if x["code"] in ("P", "S", "M", "A", "F")][:12],
               # every open-market trade of the year, compact, so the page can check each price before adding it up
               "trades": [[x.get("date") or x["filed"], x["code"], x["shares"], x["price"], 0 if x["price"] else 1] for x in buys + sells],
               "net": None if unverified else r(net, 0), "buyers": len({x["name"] for x in buys}), "sellers": len({x["name"] for x in sells}),
               "sales": len(sells), "planSales": sum(1 for x in sells if x["plan"]),
               "since": cutoff, "hasData": bool(ins)}
    holders5 = attempt(f"13D/G {sym}", sec.big_holders, cik, filings, default=[]) if cik else []
    news = attempt(f"news {sym}", mi.feed, f"https://feeds.finance.yahoo.com/rss/2.0/headline?s={sym}&region=US&lang=en-US", default=[]) or []
    idx = [{"name": "S&P 500", "member": sym in mem.get("sp500", [])}, {"name": "S&P MidCap 400", "member": sym in mem.get("sp400", [])},
           {"name": "S&P SmallCap 600", "member": sym in mem.get("sp600", [])}]
    # an empty list means "membership unavailable" (member: None), not "not a member"
    idx += [{"name": "Russell 1000", "member": (sym in mem["r1000"]) if mem.get("r1000") else None},
            {"name": "Russell 2000", "member": (sym in mem["r2000"]) if mem.get("r2000") else None}]
    eight_k = [{"date": f["filingDate"], "items": f.get("items"), "url": sec.filing_url(cik, f["accessionNumber"], f["primaryDocument"]),
                # results 8-Ks: the press release itself (exhibit 99.1), not the mostly empty cover form
                "release": attempt(f"8-K release {sym}", sec.earnings_release, cik, f, default=None) if sec.is_results(f) else None}
               for f in filings if f["form"] == "8-K"][:6]
    deal = None
    f = sec.pending_deal(filings, ds(today()))
    if f:
        rel = attempt(f"merger release {sym}", sec.earnings_release, cik, f, default=None)
        deal = {"date": f["filingDate"], "url": rel or sec.filing_url(cik, f["accessionNumber"], f["primaryDocument"]),
                "cash": sec.deal_cash(attempt(f"merger terms {sym}", sec.get, rel, kind="text", default="")) if rel else None}
    return {"sym": sym, "name": q["name"] or clean_name(title or sym), "exch": q["exch"], "sector": mem.get("sectors", {}).get(sym) or (sub or {}).get("sicDescription"),
            "updated": now_iso(), "quote": q, "charts": charts,
            "stats": {"dividends": y5.get("div") or {}, "pxTime": q.get("time"), "mcap": r(mcap, 0), "pe": r(pe, 1), "divYield": r(div_ttm / price * 100, 2) if price and div_ttm else 0,
                      "divSpecial": r(div_special, 2) if div_special else 0,
                      "hi52": q["hi52"], "lo52": q["lo52"], "avgVol3m": r(statistics.mean(vols), 0) if vols else None,
                      "beta": r(beta, 2), "shares": round(u["all"]) if u.get("all") else None, "sharesAsOf": u.get("date"), "epsTTM": r(eps_ttm, 2)},
            "basis": su.now_block(u, None),
            "ytd": r(ytd, 2), "y1": r(y1, 2), "fin": quarters, "insider": insider, "holders5": holders5, "index": idx,
            "indexAsOf": {"sp": max((mem.get("spAsOf") or {}).values(), default=None), "russell": max((mem.get("russellAsOf") or {}).values(), default=None)},
            "news": [{"title": n["title"], "link": n["link"], "published": n["published"]} for n in news[:6]],
            "next": nxt, "eightK": eight_k, "deal": deal, "peers": info.get("peers", []), "cik": cik}


def quotes(mem, cal, only=None):
    """Build the tracked companies' quote files. only: rebuild just these tickers and leave the other files alone."""
    spx = attempt("chart ^GSPC 5y", mk.chart, "^GSPC", "5y", "1d")
    spx_daily = list(zip(spx["t"], spx["c"])) if spx else None
    pages = {}
    ticks = attempt("sec tickers", sec.tickers, default={}) or {}
    units = attempt("share counts", share_counts.units_for, {s: ticks[s][0] for s in UNIVERSE if s in ticks}, default={}) or {}
    share_counts.refresh_pages(units)   # the quote page's ownership panel reads these files below
    for sym, info in UNIVERSE.items():
        if only is not None and sym not in only:
            continue
        u = units.get(sym)
        if not u or not u.get("all"):   # no count tonight: keep the one on file, with its own date
            old = (read(f"quotes/{sym}.json") or {}).get("basis") or {}
            u = {"all": old.get("shares"), "own": old.get("own"), "date": old.get("date"), "src": old.get("src"), "est": old.get("est"),
                 "ratio": old.get("ratio") or 1, "splits": old.get("splits") or [], "annual": old.get("annual"), "today": ds(today())}
        p = attempt(f"quote page {sym}", quote_page, sym, info, mem, spx_daily, cal, u)
        if p:
            pages[sym] = p
    # peers table needs every page first
    for sym, p in pages.items():
        rows = []
        for s in [sym] + p["peers"]:
            o = pages.get(s) or (read(f"quotes/{s}.json") if only is not None else None)
            if o:
                rows.append({"sym": s, "name": o["name"], "mcap": o["stats"]["mcap"], "pe": o["stats"]["pe"],
                             "ytd": o["ytd"], "y1": o["y1"], "me": s == sym})
        p["peerRows"] = rows
        own = read(f"ownership/{sym}.json")
        if own:
            p["own"] = {"period": own["period"], "inst": own["tiles"]["inst"], "instChg": own["tiles"]["instChg"],
                        "holders": own["tiles"]["holders"], "holdersChg": own["tiles"]["holdersChg"],
                        "trend": [x["inst"] for x in own["trend"]], "buyers": own["buyers"][:3], "sellers": own["sellers"][:3],
                        "buyersActive": own.get("buyersActive", [])[:3] if "buyersActive" in own else None,
                        "sellersActive": own.get("sellersActive", [])[:3] if "sellersActive" in own else None,
                        "read": own["read"], "passive": own["tiles"].get("passive")}
        write(f"quotes/{sym}.json", p)
    sec.save_releases()
    listed = {s: {"sym": s, "name": p["name"], "price": p["quote"]["price"], "pct": p["quote"]["pct"]} for s, p in pages.items()}
    if only is not None:
        listed = {**{x["sym"]: x for x in (read("quotes/index.json", {}) or {}).get("tickers") or []}, **listed}
    if listed:
        write("quotes/index.json", {"updated": now_iso(), "tickers": [x for _, x in sorted(listed.items())]})
    return pages


def quotes_behind(table):
    """Tracked tickers whose published market cap no longer matches the Screener table at the same price. The daily job
    runs before the Screener, so after a real share-count change the publishing check (tools/validate_data.py, same 3%
    rule) holds the new quote file back against the old table."""
    out = []
    for s, cap, px in zip(table.get("sym") or [], table.get("mcap") or [], table.get("px") or []):
        if s not in UNIVERSE or not cap or not px:
            continue
        q = read(f"quotes/{s}.json") or {}
        have, price = (q.get("stats") or {}).get("mcap"), (q.get("quote") or {}).get("price")
        if have and price and abs(have - cap * 1e6 / px * price) > max(1e6, cap * 1e6 / px * price * .03):
            out.append(s)
    return out


# =====================================================================================
# DAILY: earnings season
# =====================================================================================

def _season(d):
    qend = date(d.year, ((d.month - 1) // 3) * 3 + 1, 1) - timedelta(days=1)  # last quarter end
    if (d - qend).days < 8:  # first week after quarter end: still the prior season
        qend = date(qend.year, ((qend.month - 1) // 3) * 3 + 1, 1) - timedelta(days=1)
    q = (qend.month - 1) // 3 + 1
    return qend, f"Q{q} {qend.year}"


def _clean_est(x):
    """Nasdaq sends a $0.00 forecast where it has no consensus (pre-report rows and some reported ones, with no surprise
    figure). Treat it as blank, so a missing estimate is never scored as a beat."""
    if x.get("est") == 0 and x.get("surprise") in (None, 0):
        x["est"] = None


def eps_result(x):
    """'beat', 'inline' or 'miss', comparing EPS with the consensus in whole cents; None without an estimate."""
    if x.get("eps") is None or x.get("est") is None:
        return None
    e, s = round(x["eps"] + 1e-9, 2), round(x["est"] + 1e-9, 2)
    return "beat" if e > s else "miss" if e < s else "inline"


def surprise_pct(x):
    """EPS surprise in %, on the same whole-cent values; None without a usable estimate. In line is exactly 0."""
    if x.get("eps") is None or not x.get("est"):
        return None
    e, s = round(x["eps"] + 1e-9, 2), round(x["est"] + 1e-9, 2)
    return 0.0 if e == s else r((e - s) / abs(s) * 100, 1)


def _release(x, m):
    """Attach the SEC press release for a reported quarter: the company's item 2.02 8-K filed from the day before the
    report date to three days after it. Found links are kept in the earnings memo; a miss is retried after 3 hours."""
    if m.get("release"):
        x["release"] = m["release"]
        return
    tried = m.get("releaseTried")
    if tried and datetime.fromisoformat(tried) > datetime.now(timezone.utc) - timedelta(hours=3):
        return
    m["releaseTried"] = now_iso()
    cik = (attempt("sec ticker map", sec.tickers, default={}) or {}).get(x["sym"], (None,))[0]
    if not cik:
        return
    sub = attempt(f"sec filings {x['sym']}", sec.submissions, cik, default=None)
    d = date.fromisoformat(x["date"])
    lo, hi = ds(d - timedelta(days=1)), ds(d + timedelta(days=3))
    f = next((f for f in (sec.recent_filings(sub) if sub else []) if sec.is_results(f) and lo <= f["filingDate"] <= hi), None)
    url = attempt(f"8-K release {x['sym']}", sec.earnings_release, cik, f, default=None) if f else None
    if url:
        x["release"] = m["release"] = url


def _gaap(x, m):
    """The company's own GAAP diluted EPS and revenue for the reported quarter, from its 10-Q/10-K in SEC XBRL data
    (the quarter ending 10-100 days before the report date). Nasdaq's EPS is a normalized figure that often matches
    neither GAAP nor the company's adjusted number, so the card shows both. Kept once found; retried every 6 hours
    until the 10-Q is filed (press releases are not tagged, so the filing is the first exact source)."""
    if m.get("gaap"):
        x["gaap"] = m["gaap"]
        return
    tried = m.get("gaapTried")
    if tried and datetime.fromisoformat(tried) > datetime.now(timezone.utc) - timedelta(hours=6):
        return
    m["gaapTried"] = now_iso()
    cik = (attempt("sec ticker map", sec.tickers, default={}) or {}).get(x["sym"], (None,))[0]
    fin = attempt(f"sec facts {x['sym']}", sec.financials, cik, default=None) if cik else None
    d = date.fromisoformat(x["date"])
    q = next((q for q in reversed((fin or {}).get("quarters") or [])
              if 10 <= (d - date.fromisoformat(q["end"])).days <= 100), None)
    if q and q.get("eps") is not None:
        x["gaap"] = m["gaap"] = {"end": q["end"], "eps": r(q["eps"], 2), "rev": q.get("rev")}


def basis_flag(x):
    """True when Nasdaq's figures look like a basis mismatch: a surprise over 25% or year-over-year growth over 100%."""
    sp = x.get("surprisePct")
    ly, e = x.get("lastYearEps"), x.get("eps")
    g = (e - ly) / abs(ly) * 100 if ly and e is not None else None
    return bool((sp is not None and abs(sp) > 25) or (g is not None and abs(g) > 100))


def _pending_releases(pending):
    """Companies past their report time whose EPS hasn't reached the Nasdaq feed yet (CIEN read "results pending"
    for seven hours on Dec 10): link the results press release from their item 2.02 8-K, filed the same day, so the
    page can say the release is out. EPS still comes only from the feed."""
    if not pending:
        return
    ciks = {t[0]: t[2] for t in (read("tickers.json", {}) or {}).get("t", []) if len(t) > 2 and t[2]}
    for x in pending:
        cik = ciks.get(x["sym"])
        if not cik:
            continue
        sub = sec.submissions(int(cik)).get("filings", {}).get("recent", {})
        since = ds(date.fromisoformat(x["date"]) - timedelta(days=1))
        for k, form in enumerate(sub.get("form", [])):
            f = {"form": form, "items": sub["items"][k], "accessionNumber": sub["accessionNumber"][k], "filingDate": sub["filingDate"][k]}
            if f["filingDate"] < since:
                break
            if f["filingDate"] > ds(date.fromisoformat(x["date"]) + timedelta(days=4)):
                continue
            if sec.is_results(f):
                x["release"] = sec.earnings_release(int(cik), f) or sec.filing_url(int(cik), f["accessionNumber"], f"{f['accessionNumber']}-index.htm")
                x["releaseFiled"] = f["filingDate"]
                break


EPS_WAIT = 21  # days to keep asking for (and listing) a report whose EPS has not arrived


def _eps_missing(rows, sp, day, d0):
    """A saved past date that still has an S&P 500 report without its EPS: ask again (up to EPS_WAIT days back), so
    reports from days the source was down are filled in once it answers (Nasdaq was down from Dec 17, 2026)."""
    return d0 - timedelta(days=EPS_WAIT) <= day <= d0 and any(x["sym"] in sp and x.get("eps") is None for x in rows or [])


LAST_YEAR = 364                     # 52 weeks: a year on, same weekday
UP_DAYS, UP_MAX, UP_MIN_DAYS = 14, 60, 3   # Upcoming covers two weeks, stretched (up to 60 days) to show 3 report days


def last_year_filings(ly, d0, filed_on, until, cap=25):
    """Who filed results (8-K item 2.02) on each weekday a year before today..until, kept in ly {day: [cik]}. Past days
    never change, so each is asked for once; at most `cap` new days per run."""
    n, day = 0, d0 - timedelta(days=LAST_YEAR)
    while day <= until - timedelta(days=LAST_YEAR) and n < cap:
        key = ds(day)
        if day.weekday() < 5 and key not in ly:
            n += 1
            got = attempt(f"SEC results filings {key}", filed_on, key, default=None)
            if got is not None:
                ly[key] = sorted(got)
        day += timedelta(days=1)
    for k in [k for k in ly if k < ds(d0 - timedelta(days=LAST_YEAR + 7))]:
        del ly[k]


PREVIEW_DAYS, LATE_DAYS = 20, 75   # results this soon after a quarter ends can be a preview; the full report comes by day 75


def is_preview(cik, key, ly):
    """A results filing within 20 days of a quarter's end by a company that filed results again before day 75: the first
    was a preview (a few early figures), not the report. Banks that report that early file once, so they stay."""
    d = date.fromisoformat(key)
    qend = date(d.year, 3 * ((d.month - 1) // 3) + 1, 1) - timedelta(days=1)
    if (d - qend).days >= PREVIEW_DAYS:
        return False
    return any(key < k <= ds(qend + timedelta(days=LATE_DAYS)) and cik in v for k, v in ly.items())


def estimated_dates(known, ly, sp, names, cik_of, caps, d0, until):
    """S&P 500 companies with no date from the calendar or a press release: the day they filed results a year earlier,
    52 weeks on (moved past a market holiday). Marked dateEst, so the pages show them with an asterisk. A company with
    any known report within 60 days before or 30 after that day is skipped: its real date is already known."""
    sym_of = {c: s for s, c in cik_of.items() if s in sp}
    have = defaultdict(list)
    for x in known:
        have[x["sym"]].append(x["date"])
    out = {}
    for key in sorted(ly):
        for c in ly[key]:
            s = sym_of.get(c)
            if not s or is_preview(c, key, ly):
                continue
            est = date.fromisoformat(key) + timedelta(days=LAST_YEAR)
            while not trading_day(est):
                est += timedelta(days=1)
            if not d0 <= est <= until:
                continue
            lo, hi = ds(est - timedelta(days=60)), ds(est + timedelta(days=30))
            if any(lo <= d <= hi for d in have.get(s, [])):
                continue
            out[s] = {"sym": s, "name": names.get(s) or s, "date": ds(est), "when": "—", "mcap": caps.get(s), "est": None,
                      "eps": None, "surprise": None, "nEst": None, "lastYearEps": None, "fq": None, "src": "estimate",
                      "dateEst": True, "lastYear": key}
    return list(out.values())


def announced_rows(announced, known, sp, names, caps, d0):
    """Results dates companies set in their own press releases, for S&P 500 members the calendar has no date for."""
    have = {x["sym"] for x in known if x["date"] >= ds(d0)}
    return [{"sym": s, "name": names.get(s) or s, "date": a["date"], "when": a.get("when") or "—", "mcap": caps.get(s),
             "est": None, "eps": None, "surprise": None, "nEst": None, "lastYearEps": None, "fq": None, "src": "press release"}
            for s, a in sorted(announced.items()) if s in sp and s not in have and a.get("date", "") >= ds(d0)]


def screener_caps():
    """Market caps in dollars from the Screener table (stored in millions)."""
    t = (read("screener.json", {}) or {}).get("d") or {}
    return {s: c * 1e6 for s, c in zip(t.get("sym") or [], t.get("mcap") or []) if c}


def add_sec_reports(days, dates, sp, names, filed_on, cik_of):
    """Dates the Nasdaq calendar could not deliver: list the S&P 500 companies whose results release (8-K item 2.02)
    reached the SEC that day, in place. Their EPS stays blank until a source has it. A company that already reported
    in the last 70 days is skipped: that filing is a mid-quarter update, not a new quarter."""
    sym_of = {cik_of[s]: s for s in sp if s in cik_of}
    for key in dates:
        filed = attempt(f"SEC results filings {key}", filed_on, key, default=None)
        for s in sorted({sym_of[c] for c in filed or {} if c in sym_of}):
            lo = ds(date.fromisoformat(key) - timedelta(days=70))
            near = ds(date.fromisoformat(key) - timedelta(days=4))
            if any(x["sym"] == s for d, rows in days.items() if lo <= d < near for x in rows if x.get("eps") is not None):
                continue
            if any(x["sym"] == s for d, rows in days.items() if near <= d <= ds(date.fromisoformat(key) + timedelta(days=4)) for x in rows):
                continue
            days.setdefault(key, []).append({"sym": s, "name": names.get(s) or s, "date": key, "when": "—", "mcap": None, "est": None, "eps": None,
                                             "surprise": None, "nEst": None, "lastYearEps": None, "fq": None, "src": "SEC"})


def earnings(mem, live=False):
    """Earnings season. live=True (hourly market job) refetches only today and yesterday so reports land the same day."""
    sp = set(mem.get("sp500", []))
    sect = mem.get("sectors", {})
    d0 = today()
    qend, label = _season(d0)
    start, end = qend + timedelta(days=8), qend + timedelta(days=80)
    cache = read("earnings_cache.json", {}) or {}
    # Missing responses are different from confirmed empty trading days. Older
    # caches stored both as [], so recheck ambiguous dates once on a daily run.
    saved = cache.get("days", {})
    retry = set(cache.get("retryDates", []))
    if "retryDates" not in cache:
        retry.update(k for k, rows in saved.items() if not rows)
    days, got, failed = {}, 0, 0
    day = start
    while day <= max(end, d0 + timedelta(days=14)):
        if day.weekday() < 5 and not trading_day(day):
            days[ds(day)] = []   # a market holiday: nobody reports, so there is nothing to ask for
            retry.discard(ds(day))
        elif day.weekday() < 5:
            key = ds(day)
            fresh_needed = day >= d0 - timedelta(days=1) if live else (
                day >= d0 - timedelta(days=3) or key in retry or _eps_missing(saved.get(key), sp, day, d0))
            if key in saved and not fresh_needed:
                days[key] = saved[key]
            else:
                rows = attempt(f"nasdaq earnings {key}", mi.earnings_day, key, default=None)
                got, failed = got + (rows is not None), failed + (rows is None)
                if rows is None:
                    retry.add(key)
                    days[key] = saved.get(key, [])
                else:
                    retry.discard(key)
                    days[key] = rows
        day += timedelta(days=1)
    # A single missing date can hide reports even if the other dates loaded.
    missing_dates = sorted(retry.intersection(days))
    down = bool(missing_dates)
    last_ok = now_iso() if got else cache.get("lastOk")
    down_since = (cache.get("downSince") or min((last_ok or ds(d0))[:10], ds(d0))) if down else None
    ciks = {t[0]: int(t[2]) for t in (read("tickers.json", {}) or {}).get("t", []) if len(t) > 2 and t[2]}
    if down:
        lately = [k for k in missing_dates if ds(d0 - timedelta(days=EPS_WAIT)) <= k <= ds(d0)]
        add_sec_reports(days, lately, sp, mem.get("names", {}), sec.results_filed, ciks)
    # Upcoming shows a date for every company due soon: the calendar's, else one the company announced, else last
    # year's date 52 weeks on (marked estimated). The daily run fills last year's filings; the hourly run reuses them.
    ly = dict(cache.get("lastYear") or {})
    if not live:
        attempt("SEC results filings a year ago", last_year_filings, ly, d0, sec.results_filed, d0 + timedelta(days=UP_MAX + 21), default=None)
    caps, names = screener_caps(), mem.get("names", {})
    cal = [x for v in days.values() for x in v]
    announced = announced_rows(read(ANNOUNCED, {}) or {}, cal, sp, names, caps, d0)
    estimates = estimated_dates(cal + announced, ly, sp, names, ciks, caps, d0, d0 + timedelta(days=UP_MAX))
    record("nasdaq earnings calendar", not down, n=sum(len(v) for v in days.values()),
           error="some calendar dates are unavailable; retaining saved reports" if down else None)
    # v2: reports with no time given now use the same-session window, so moves cached by the old rule are redone
    moves = cache.get("moves", {}) if cache.get("movesV") == 2 else {}
    # Nasdaq drops the report time, estimate count and year-ago EPS from some rows once results are in. Remember
    # what earlier fetches said for each report so those fields stay filled.
    memo = cache.get("memo", {})
    for v in days.values():
        for x in v:
            k = f"{x['sym']}:{x['date']}"
            m = memo.setdefault(k, {})
            for f in ("when", "nEst", "lastYearEps"):
                val = x.get(f)
                if val not in (None, "—"):
                    m[f] = val
                elif m.get(f) is not None:
                    x[f] = m[f]
    memo = {k: v for k, v in memo.items() if k.split(":")[-1] >= ds(start - timedelta(days=7))}
    for v in days.values():
        for x in v:
            _clean_est(x)
    rows = [x for v in days.values() for x in v if x["sym"] in sp]
    # every company that has reported (EPS is in); only those with a consensus estimate are scored beat / in line / miss
    reported = [x for x in rows if x["date"] <= ds(d0) and x["eps"] is not None]
    scored = [x for x in reported if x["est"] is not None]
    live_moves = {}
    for x in reported:
        key = f"{x['sym']}:{x['date']}"
        if key in moves:
            continue
        try:
            ch = mk.chart(x["sym"], "3mo", "1d")
            dts = [datetime.fromtimestamp(ts, timezone.utc).date().isoformat() for ts in ch["t"]]
            if x["date"] in dts:
                i = dts.index(x["date"])
                # AMC reports trade the next session. BMO, and reports with no time given (mostly banks and
                # industrials, which report before the open), trade the same session.
                a, b = (i, i + 1) if x["when"] == "AMC" else (i - 1, i)
                if a >= 0 and b < len(ch["c"]):
                    mv = r((ch["c"][b] / ch["c"][a] - 1) * 100, 2)
                    if dts[b] >= ds(d0):   # today's session isn't over: show it, but don't freeze it in the cache
                        live_moves[key] = mv
                    else:
                        moves[key] = mv
        except Exception as e:
            print("move skip", key, e)
    res = {f"{x['sym']}:{x['date']}": eps_result(x) for x in reported}
    beats = [x for x in scored if res[f"{x['sym']}:{x['date']}"] == "beat"]
    inline = [x for x in scored if res[f"{x['sym']}:{x['date']}"] == "inline"]
    misses = [x for x in scored if res[f"{x['sym']}:{x['date']}"] == "miss"]
    surpr = [s_ for s_ in (surprise_pct(x) for x in scored) if s_ is not None]
    growth = [(x["eps"] - x["lastYearEps"]) / abs(x["lastYearEps"]) * 100 for x in reported if x.get("lastYearEps")]
    allmv = {**moves, **live_moves}
    mv_of = lambda xs: [allmv[f"{x['sym']}:{x['date']}"] for x in xs if allmv.get(f"{x['sym']}:{x['date']}") is not None]  # noqa: E731
    mv_b, mv_m = mv_of(beats), mv_of(misses)
    by_sec = defaultdict(lambda: [0, 0])
    for x in scored:
        s_ = sect.get(x["sym"], "Other")
        by_sec[s_][1] += 1
        if res[f"{x['sym']}:{x['date']}"] == "beat":
            by_sec[s_][0] += 1
    for s_ in set(sect.get(x, "Other") for x in sp):
        by_sec.setdefault(s_, [0, 0])
    weeks = Counter()
    for x in rows:
        dd = date.fromisoformat(x["date"])
        weeks[ds(dd - timedelta(days=dd.weekday()))] += 1
    this_week = ds(d0 - timedelta(days=d0.weekday()))
    recent = sorted([x for x in reported if x["date"] >= ds(d0 - timedelta(days=10))], key=lambda x: -(x["mcap"] or 0))[:12]
    recent_out = []
    for x in recent:
        key = f"{x['sym']}:{x['date']}"
        _release(x, memo.setdefault(key, {}))
        _gaap(x, memo[key])
        recent_out.append({**x, "sector": sect.get(x["sym"]), "move": allmv.get(key), "moveLive": key in live_moves,
                           "result": res[key], "beat": res[key] == "beat", "surprisePct": surprise_pct(x)})
        recent_out[-1]["checkBasis"] = basis_flag(recent_out[-1])
    now_ny = ny_now()
    # a company leaves Upcoming once its report time has passed, even before Nasdaq has its EPS
    cand = sorted([x for x in rows + announced + estimates if x["date"] >= ds(d0) and x["eps"] is None and not report_passed(x, now_ny)],
                  key=lambda x: (x["date"], -(x["mcap"] or 0)))
    through = ds(d0 + timedelta(days=UP_DAYS))
    dates_ = sorted({x["date"] for x in cand})
    if len([d for d in dates_ if d <= through]) < UP_MIN_DAYS and dates_:   # a quiet stretch: show the next few report days
        through = max(through, dates_[min(UP_MIN_DAYS, len(dates_)) - 1])
    upcoming = [x for x in cand if x["date"] <= through]
    pending = sorted([{**x, "sector": sect.get(x["sym"]), "status": "pending"} for x in rows if x["eps"] is None and report_passed(x, now_ny)
                      # while the source is down nobody's EPS can arrive, so reporters stay listed instead of vanishing
                      and x["date"] >= ds(d0 - timedelta(days=EPS_WAIT if x["date"] in retry else 4))], key=lambda x: (x["date"], x["mcap"] or 0), reverse=True)[:24]
    attempt("8-K releases for pending reports", _pending_releases, pending, default=None)
    for x in pending:   # the company's own filed EPS, once its 10-Q is in, while the calendar has none
        _gaap(x, memo.setdefault(f"{x['sym']}:{x['date']}", {}))
    # trim the upcoming table to the biggest names per day
    per_day = defaultdict(list)
    for x in upcoming:
        if len(per_day[x["date"]]) < 6:
            per_day[x["date"]].append({**x, "sector": sect.get(x["sym"])})
    themes = headline_themes()
    sec.save_releases()
    write("earnings_cache.json", {"days": days, "retryDates": sorted(retry.intersection(days)), "moves": moves, "movesV": 2, "memo": memo, "lastOk": last_ok, "downSince": down_since, "lastYear": ly})
    all_cal = [x for v in days.values() for x in v]
    out = {"updated": now_iso(), "feed": {"ok": not down, "lastOk": last_ok, "failedDates": missing_dates, "partial": down and got > 0, "downSince": down_since}, "season": {"label": label, "qend": ds(qend), "start": ds(start)},
           # reported / total use the same base (S&P 500 members); scheduled = members with a date on this season's calendar
           "progress": {"reported": len(reported), "total": len(sp), "scheduled": len({x["sym"] for x in rows}), "scored": len(scored)},
           # every scored report in the order it came in, for the Earnings page's bars: ticker, surprise %, result, date
           "bars": [[x["sym"], surprise_pct(x), res[f"{x['sym']}:{x['date']}"], x["date"]] for x in sorted(scored, key=lambda x: (x["date"], -(x["mcap"] or 0)))],
           "weeks": [{"week": k, "n": n, "current": k == this_week} for k, n in sorted(weeks.items())],
           "score": {"n": len(scored), "beatPct": r(len(beats) / len(scored) * 100, 1) if scored else None,
                     "beats": len(beats), "inline": len(inline), "misses": len(misses),
                     "inlinePct": r(len(inline) / len(scored) * 100, 1) if scored else None,
                     "missPct": r(len(misses) / len(scored) * 100, 1) if scored else None,
                     "avgSurprise": r(statistics.mean(surpr), 1) if surpr else None,
                     "medSurprise": r(statistics.median(surpr), 1) if surpr else None,
                     "medGrowth": r(statistics.median(growth), 1) if growth else None,
                     "moveBeat": r(statistics.mean(mv_b), 2) if mv_b else None, "moveMiss": r(statistics.mean(mv_m), 2) if mv_m else None},
           "sectors": sorted([{"name": s, "beat": b, "n": n} for s, (b, n) in by_sec.items()], key=lambda z: (-z["n"], z["name"])),
           "recent": recent_out, "upcoming": [x for v in per_day.values() for x in v], "upcomingThrough": through, "pending": pending, "themes": themes}
    write("earnings.json", out)
    return all_cal


def headline_themes():
    items = (read("headlines.json", {}) or {}).get("items", [])
    cut = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    # news coverage only: press releases (market-size reports, class-action ads) would drown the signal
    week = [h for h in items if h["published"] >= cut and h.get("type") == "Publication"]
    if not week:
        return None
    since = min(h["published"] for h in week)
    terms = {"tariff": r"tariff", "AI": r"\bai\b|artificial intelligence", "recession": r"recession", "layoffs": r"layoff|job cuts",
             "rate cut": r"rate cuts?|cut rates", "rate hike": r"rate hikes?|hike rates|raise rates", "inflation": r"inflation|\bcpi\b",
             "Fed": r"\bfed\b|fomc|powell"}
    import re
    out = []
    for name, pat in terms.items():
        n = sum(1 for h in week if re.search(pat, h["title"], re.I))
        out.append({"term": name, "n": n, "share": r(n / len(week) * 100, 1)})
    raised = sum(1 for h in week if re.search(r"(raises|raised|boosts|lifts).*(guidance|outlook|forecast)", h["title"], re.I))
    lowered = sum(1 for h in week if re.search(r"(lowers|cuts|reduces|slashes).*(guidance|outlook|forecast)", h["title"], re.I))
    return {"n": len(week), "since": since, "terms": sorted(out, key=lambda x: -x["n"]), "raised": raised, "lowered": lowered}


# =====================================================================================
# DAILY: IPOs
# =====================================================================================

def ipos():
    d0 = today()
    months = []
    m = date(d0.year - 1, d0.month, 1)
    while m <= d0:
        months.append(m.strftime("%Y-%m"))
        m = date(m.year + (m.month == 12), m.month % 12 + 1, 1)
    data = {ym: attempt(f"nasdaq ipo {ym}", mi.ipo_month, ym, default=None) for ym in months}
    cache = read("ipo_cache.json", {}) or {}
    ranges, first = cache.get("ranges", {}), cache.get("first", {})

    def pdate(s):
        try:
            return datetime.strptime(s, "%m/%d/%Y").date()
        except (TypeError, ValueError):
            return None
    priced, upcoming, filed, withdrawn = [], [], [], []
    for ym, dd in data.items():
        if not dd:
            continue
        for x in dd["priced"]:
            pd_ = pdate(x.get("pricedDate"))
            priced.append({"sym": x.get("proposedTickerSymbol"), "name": x.get("companyName"), "exch": x.get("proposedExchange"),
                           "price": num(x.get("proposedSharePrice")), "shares": num(x.get("sharesOffered")),
                           "proceeds": num(x.get("dollarValueOfSharesOffered")), "date": ds(pd_) if pd_ else None})
        if ym == months[-1] or ym == months[-2]:
            for x in dd["upcoming"]:
                sym = x.get("proposedTickerSymbol")
                if sym and x.get("proposedSharePrice"):
                    ranges[sym] = x.get("proposedSharePrice")
                ed = pdate(x.get("expectedPriceDate"))
                upcoming.append({"sym": sym, "name": x.get("companyName"), "exch": x.get("proposedExchange"),
                                 "range": x.get("proposedSharePrice"), "shares": num(x.get("sharesOffered")),
                                 "proceeds": num(x.get("dollarValueOfSharesOffered")), "date": ds(ed) if ed else None})
        for x in dd["filed"]:
            fd = pdate(x.get("filedDate"))
            filed.append({"sym": x.get("proposedTickerSymbol"), "name": x.get("companyName"),
                          "proceeds": num(x.get("dollarValueOfSharesOffered")), "date": ds(fd) if fd else None})
        for x in dd["withdrawn"]:
            wd = pdate(x.get("withdrawDate"))
            withdrawn.append({"sym": x.get("proposedTickerSymbol"), "name": x.get("companyName"), "exch": x.get("proposedExchange"),
                              "proceeds": num(x.get("dollarValueOfSharesOffered")), "date": ds(wd) if wd else None})
    priced = [x for x in {x["sym"] or x["name"]: x for x in priced if x["date"]}.values()]
    priced.sort(key=lambda x: x["date"], reverse=True)
    ytd = [x for x in priced if x["date"] >= f"{d0.year}-01-01"]
    # first-day and since-IPO returns (first day cached forever; latest price refreshed)
    latest = attempt("ipo latest prices (spark)", mk.spark, [x["sym"] for x in ytd if x["sym"]], True, default={}) or {}
    for x in ytd[:60]:
        s = x["sym"]
        if s and s not in first and x["price"]:
            try:
                ch = mk.chart(s, "3mo" if x["date"] >= ds(d0 - timedelta(days=80)) else "1y", "1d")
                dts = [datetime.fromtimestamp(ts, timezone.utc).date().isoformat() for ts in ch["t"]]
                k = next((i for i, dd in enumerate(dts) if dd >= x["date"]), None)
                if k is not None:
                    first[s] = r((ch["c"][k] / x["price"] - 1) * 100, 1)
            except Exception as e:
                print("ipo first-day skip", s, e)
    for x in ytd:
        s = x["sym"]
        x["d1"] = first.get(s)
        lp = (latest.get(s) or {}).get("price")
        x["last"] = lp
        x["since"] = r((lp / x["price"] - 1) * 100, 1) if lp and x["price"] else None
        rg = ranges.get(s)
        x["range"] = rg
        lo_hi = [num(v) for v in (rg or "").split("-")] if rg else []
        if len(lo_hi) == 2 and all(v is not None for v in lo_hi) and x["price"]:
            x["vs"] = "Above" if x["price"] > lo_hi[1] else ("Below" if x["price"] < lo_hi[0] else "Within")
        elif len(lo_hi) == 1 and lo_hi[0] and x["price"]:
            x["vs"] = "Above" if x["price"] > lo_hi[0] else ("Below" if x["price"] < lo_hi[0] else "Within")
        else:
            x["vs"] = None
    # SPACs list at $10 and trade near trust value, so they would drag every average toward zero:
    # stats below cover operating companies only; SPACs are counted separately and flagged in the tables.
    import re as _re
    for x in priced:
        nm, sy = x.get("name") or "", x.get("sym") or ""
        x["spac"] = bool(_re.search(r"\bacquisition (corp|corporation|company|co)\b|\bblank check\b|\bspac\b", nm, _re.I)
                         or (x.get("price") == 10 and sy.endswith("U")))
    ops = [x for x in ytd if not x["spac"]]
    d1s = [x["d1"] for x in ops if x["d1"] is not None]
    since = [x for x in ops if x["since"] is not None]
    by_month = Counter(x["date"][:7] for x in ytd)
    lockups = []
    for x in priced:
        lu = date.fromisoformat(x["date"]) + timedelta(days=180)
        if d0 <= lu <= d0 + timedelta(days=60):
            lp = (latest.get(x["sym"]) or {}).get("price")
            lockups.append({**x, "lockup": ds(lu), "vsIpo": r((lp / x["price"] - 1) * 100, 1) if lp and x["price"] else None})
    lockups.sort(key=lambda x: x["lockup"])
    vs = Counter(x["vs"] for x in ops if x["vs"])
    write("ipo_cache.json", {"ranges": ranges, "first": first})
    write("ipo.json", {
        "updated": now_iso(), "year": d0.year,
        "score": {"n": len(ytd), "proceeds": r(sum(x["proceeds"] or 0 for x in ytd), 0),
                  "avgD1": r(statistics.mean(d1s), 1) if d1s else None, "medD1": r(statistics.median(d1s), 1) if d1s else None,
                  "above": r(sum(1 for x in since if x["since"] > 0) / len(since) * 100, 0) if since else None,
                  "medSize": r(statistics.median([x["proceeds"] for x in ops if x["proceeds"]]), 0) if any(x["proceeds"] for x in ops) else None,
                  "nOps": len(ops), "nSpac": len(ytd) - len(ops),
                  "withdrawn": len([x for x in withdrawn if (x["date"] or "") >= f"{d0.year}-01-01"]),
                  "measuredD1": len(d1s)},
        "months": [{"m": f"{d0.year}-{k:02d}", "n": by_month.get(f"{d0.year}-{k:02d}", 0)} for k in range(1, d0.month + 1)],
        "vs": {k: vs.get(k, 0) for k in ("Above", "Within", "Below")},
        "exch": Counter((x["exch"] or "Other").split(" ")[0] for x in ytd).most_common(5),
        "upcoming": sorted([x for x in upcoming if x["date"] is None or x["date"] >= ds(d0)], key=lambda x: x["date"] or "9999")[:12],
        "recent": ytd[:20], "filed": sorted(filed, key=lambda x: x["date"] or "", reverse=True)[:10],
        "withdrawn": sorted(withdrawn, key=lambda x: x["date"] or "", reverse=True)[:6], "lockups": lockups[:8]})


# =====================================================================================
# DAILY: macro (FRED)
# =====================================================================================
SERIES = ["CPIAUCSL", "CPILFESL", "CPIAUCNS", "CPILFENS", "PCEPILFE", "UNRATE", "PAYEMS", "A191RL1Q225SBEA", "DFF", "DGS10", "T10Y2Y",
          "BAMLH0A0HYM2", "ICSA", "RSAFS", "UMCSENT", "SAHMREALTIME", "FEDFUNDS", "USREC", "DFEDTARL", "DFEDTARU",
          "CUSR0000SAH1", "CUSR0000SASL2RS", "CPIUFDSL", "CUSR0000SACL1E", "CPIENGSL",
          "JTSJOL", "JTSQUR", "CES0500000003", "CIVPART", "CCSA", "LNS12300060"]
# Market-moving releases only, with their usual release time (New York). FRED's calendar lists many minor
# series and a "FOMC Press Release" entry for every day, so the list is matched by name, not taken whole.
MAJOR_RELEASES = [
    ("consumer price index", "Consumer Price Index (CPI)", "08:30"),
    ("employment situation", "Jobs report (Employment Situation)", "08:30"),
    ("gross domestic product", "GDP", "08:30"),
    ("personal income and outlays", "Personal income & PCE inflation", "08:30"),
    ("advance monthly sales for retail", "Retail sales", "08:30"),
    ("producer price index", "Producer Price Index (PPI)", "08:30"),
    ("unemployment insurance weekly claims report", "Initial jobless claims", "08:30"),
    ("new residential construction", "Housing starts", "08:30"),
    ("advance report on durable goods", "Durable goods orders", "08:30"),
    ("g.17 industrial production", "Industrial production", "09:15"),
    ("job openings and labor turnover", "JOLTS job openings", "10:00"),
    ("existing home sales", "Existing home sales", "10:00"),
    ("surveys of consumers", "UMich consumer sentiment", "10:00"),
    ("university of michigan", "UMich consumer sentiment", "10:00"),
]


# The government's own yearly schedule (Office of Management and Budget, "Schedule of release dates for principal federal
# economic indicators"), day of the month, January to December. FRED's release calendar had none of the January 2027 dates
# for these at New Year, so the site listed auctions and left out the jobs report and CPI. FRED's date wins when it has one
# (agencies do move releases); this fills the gaps. Add the next year each fall, when the White House posts it.
OFFICIAL_SCHEDULE = {2027: {
    # https://www.whitehouse.gov/wp-content/uploads/2026/10/FY2027-PFEI.pdf
    "Jobs report (Employment Situation)": (8, 5, 5, 2, 7, 4, 2, 6, 3, 8, 5, 3),
    "Consumer Price Index (CPI)": (13, 11, 10, 13, 12, 10, 14, 11, 14, 14, 10, 10),
    "Producer Price Index (PPI)": (14, 12, 12, 14, 13, 11, 15, 10, 10, 15, 12, 15),
    "Retail sales": (15, 17, 16, 16, 14, 16, 16, 16, 16, 15, 16, 15),
    "Industrial production": (15, 17, 15, 15, 17, 16, 16, 17, 16, 18, 17, 16),
    "Housing starts": (20, 18, 17, 20, 18, 17, 20, 17, 21, 19, 17, 16),
    "Durable goods orders": (27, 25, 25, 27, 27, 25, 28, 25, 27, 27, 24, 22),
    "GDP": (28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22),
    "Personal income & PCE inflation": (28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22),
}}


def official_releases(start, end):
    """[{date, name, et}] from the yearly schedule for start..end, both included."""
    et = {name: t for _, name, t in MAJOR_RELEASES}
    out = []
    for y in range(start.year, end.year + 1):
        for name, days in OFFICIAL_SCHEDULE.get(y, {}).items():
            out += [{"date": ds(d), "name": name, "et": et[name]} for d in (date(y, m, n) for m, n in enumerate(days, 1)) if start <= d <= end]
    return sorted(out, key=lambda c: (c["date"], c["et"]))


def fill_releases(cal, start, end):
    """The calendar plus every scheduled major release it lacks. One FRED already dates within ten days of the schedule
    has been moved, so FRED's date stands alone. -> (calendar, names filled in)"""
    near = lambda a, b: abs((date.fromisoformat(a) - date.fromisoformat(b)).days) <= 10  # noqa: E731
    add = [{**c, "id": None, "src": "OMB schedule"} for c in official_releases(start, end)
           if not any(x["name"] == c["name"] and near(x["date"], c["date"]) for x in cal)]
    return cal + add, [c["name"] for c in add]


def schedule_gap(day):
    """The year whose official schedule is still to be added, from December 1 on; None when nothing is missing."""
    for y in (day.year, day.year + (day.month == 12)):
        if y not in OFFICIAL_SCHEDULE and y > 2026:
            return y
    return None


# curated release name -> FRED series it updates on this site (the economic data table and tiles)
RELEASE_SERIES = {"Consumer Price Index (CPI)": ["CPIAUCSL", "CPILFESL"], "Jobs report (Employment Situation)": ["UNRATE", "PAYEMS"],
                  "GDP": ["A191RL1Q225SBEA"], "Personal income & PCE inflation": ["PCEPILFE"], "Retail sales": ["RSAFS"],
                  "Initial jobless claims": ["ICSA"], "UMich consumer sentiment": ["UMCSENT"]}


def releases_today(cal, raw_last, prev, now=None):
    """Today's releases that feed the site, each marked landed / waiting. The baseline is each series' newest
    observation from a run BEFORE the release time (kept in macro.json as releaseBase), so after 8:30 the page can say
    "released 8:30, waiting for FRED" instead of showing last month's print as the latest (audit 9:45 H1)."""
    from zoneinfo import ZoneInfo
    now = now or _utcnow()
    day = ds(now.astimezone(ZoneInfo("America/New_York")).date())
    base = {k: v for k, v in ((prev or {}).get("releaseBase") or {}).items() if k.startswith(day)}
    out = []
    for c in cal:
        sids = RELEASE_SERIES.get(c.get("name"))
        if c.get("date") != day or not sids:
            continue
        key = f"{day}|{c['name']}"
        at = datetime.fromisoformat(c["at"])
        if now < at:  # not out yet: remember what the newest figure is now
            base[key] = {sid: raw_last.get(sid) for sid in sids}
            continue
        b = base.get(key)
        # a revision (GDP's later estimates) keeps the same period, so the figure counts as well as its date; a baseline
        # saved before this rule holds the date alone
        new = lambda sid: raw_last.get(sid) and (raw_last[sid] if "|" in str(b.get(sid)) else raw_last[sid].split("|")[0]) != b.get(sid)  # noqa: E731
        landed = None if not b else any(new(sid) for sid in sids)
        out.append({"name": c["name"], "et": c["et"], "at": c["at"], "series": sids, "landed": landed})
    return out, base


def quarterly_expirations(start, end):
    """Quarterly options expiration (the third Friday of March, June, September and December, or the Thursday
    before when that Friday is an NYSE holiday). S&P Dow Jones Indices' quarterly rebalance takes effect after the
    close the same day, so volume spikes into that close."""
    out = []
    for y in range(start.year, end.year + 1):
        for m in (3, 6, 9, 12):
            d = date(y, m, 15)
            d += timedelta(days=(4 - d.weekday()) % 7)  # first Friday on or after the 15th = third Friday
            while not trading_day(d):
                d -= timedelta(days=1)
            if start <= d <= end:
                out.append(d)
    return out


def add_market_events(cal, auctions):
    """The release calendar plus the market's own events (audit 9:45 limits #3): note and bond auctions (results at
    about 1:00 PM ET; a weak auction can move yields) and quarterly options expiration / index rebalance."""
    from zoneinfo import ZoneInfo
    ny = ZoneInfo("America/New_York")
    out = list(cal)
    first, last_ = today(), today() + timedelta(days=21)
    for a in auctions:
        if not (ds(first) <= a["date"] <= ds(last_)):
            continue
        name = f"{a['term']}-year {a['kind']} auction" + (" (reopening)" if a.get("reopening") else "")
        if a.get("amount"):
            name += f", ${a['amount'] / 1e9:.0f}B"
        # competitive bids close at 1:00 PM ET for fixed-rate notes, bonds and TIPS, 11:30 AM for floating-rate notes
        out.append({"date": a["date"], "name": name, "et": "11:30" if a["kind"] == "FRN" else "13:00", "id": None, "kind": "auction", "src": "TreasuryDirect"})
    for d in quarterly_expirations(first, last_):
        out.append({"date": ds(d), "name": "Quarterly options expiration and S&P index rebalance (at the close)", "et": "16:00",
                    "id": None, "kind": "expiration"})
    for c in out:
        if not c.get("at"):
            hh, mm = map(int, c["et"].split(":"))
            y, mo, dd = map(int, c["date"].split("-"))
            c["at"] = datetime(y, mo, dd, hh, mm, tzinfo=ny).astimezone(timezone.utc).isoformat()
    out.sort(key=lambda c: c["at"])
    return out


def curate_calendar(cal, fomc_dates):
    """FRED release dates -> [{date, name, et, at}] for major releases on weekdays, plus FOMC decisions from config."""
    from zoneinfo import ZoneInfo
    ny = ZoneInfo("America/New_York")
    out, seen = [], set()
    for c in cal:
        nm = (c.get("name") or "").lower()
        hit = next((x for x in MAJOR_RELEASES if nm.startswith(x[0])), None)
        if not hit:
            continue
        d = date.fromisoformat(c["date"])
        if d.weekday() >= 5 or (c["date"], hit[1]) in seen:
            continue
        seen.add((c["date"], hit[1]))
        out.append({"date": c["date"], "name": hit[1], "et": hit[2], "id": c.get("id")})
    first = min((c["date"] for c in cal), default=ds(today()))
    last_ = max((c["date"] for c in cal), default=first)
    for d in fomc_dates:
        if first <= d <= last_:
            out.append({"date": d, "name": "FOMC rate decision", "et": "14:00", "id": None})
    for c in out:
        hh, mm = map(int, c["et"].split(":"))
        y, mo, dd = map(int, c["date"].split("-"))
        c["at"] = datetime(y, mo, dd, hh, mm, tzinfo=ny).astimezone(timezone.utc).isoformat()
    out.sort(key=lambda c: c["at"])
    return out


def _yoy(obs, lag=12):
    """Year-over-year % change, matched by calendar month. Counting 12 observations back is wrong when a month is
    missing (BLS did not publish October 2025 CPI), which shifted every later reading by about a month."""
    by = {d[:7]: v for d, v in obs}
    out = []
    for d, v in obs:
        prev = by.get(f"{int(d[:4]) - 1}-{d[5:7]}")
        if prev:
            out.append((d, (v / prev - 1) * 100))
    return out


def _monthly(obs):
    by = {}
    for d, v in obs:
        by[d[:7]] = v  # last value in the month
    return sorted((k + "-01", v) for k, v in by.items())


# Days from the newest observation's date (FRED dates a month by its first day, a week by its last) until the NEXT
# figure is late: the next period plus the usual publishing delay and a few days' grace. Past this with nothing new,
# the tile says the release is overdue instead of passing an old month off as the latest.
# UMCSENT reaches FRED about a month after Michigan publishes it, so its window is longer than the release date suggests
# (audit F-M6: it was flagged OVERDUE when it was on its normal schedule).
RELEASE_LAG = {"CPIAUCSL": 81, "CPILFESL": 81, "PCEPILFE": 93, "UNRATE": 71, "PAYEMS": 71, "A191RL1Q225SBEA": 211, "RSAFS": 81,
               "UMCSENT": 95, "ICSA": 12, "DGS10": 6, "T10Y2Y": 6, "BAMLH0A0HYM2": 6, "DFF": 6, "SAHMREALTIME": 71}


def _arrow_pt(new, old, d=1, unit=" pt", up_bad=True, noise=0.0):
    """Arrow and size of a change computed from the two figures as shown (so 3.3% vs 3.1% reads 0.2, never 0.1).
    A change smaller than `noise` keeps its arrow but no good/bad color (48.0 vs 48.1 sentiment is not "worsening")."""
    a, b = round(new, d), round(old, d)
    diff = round(a - b, d)
    arrow = "▲" if diff > 0 else ("▼" if diff < 0 else "■")
    tone = "neutral" if diff == 0 or abs(diff) < noise else (("bad" if diff > 0 else "good") if up_bad else ("good" if diff > 0 else "bad"))
    return f"{arrow} {abs(diff):.{d}f}{unit}", tone


def macro():
    raw = {}
    for sid in SERIES:
        obs = attempt(f"fred {sid}", mi.fred_series, sid, default=None)
        if obs:
            raw[sid] = obs
    record("fred mode", True, note="API key" if mi.FRED_KEY else "public CSV (no API key)")
    # The BLS headline and core CPI year-over-year rates are computed from NOT seasonally adjusted indexes.
    # Year-over-year on the seasonally adjusted series can differ by a few tenths, so use the unadjusted ones.
    for sa, ns in (("CPIAUCSL", "CPIAUCNS"), ("CPILFESL", "CPILFENS")):
        if raw.get(ns):
            raw[sa] = raw[ns]

    def last(sid, k=1):
        o = raw.get(sid) or []
        return o[-k] if len(o) >= k else (None, None)

    def tile(label, sid, value, period, chg, tone):
        minus = lambda s: re.sub(r"(?<![\w.])-(?=\d)", "\u2212", s) if isinstance(s, str) else s   # noqa: E731  the site's one minus sign
        return {"label": label, "id": sid, "value": minus(value), "period": minus(period), "chg": minus(chg), "tone": tone}
    tiles = []

    def mon(dstr):
        return datetime.strptime(dstr, "%Y-%m-%d").strftime("%b %Y")

    def fmt(v, d=1, suf=""):
        return None if v is None else f"{v:.{d}f}{suf}"
    for label, sid in (("CPI inflation (YoY)", "CPIAUCSL"), ("Core PCE (YoY)", "PCEPILFE")):
        if sid not in raw:
            continue
        y = _yoy(raw[sid])
        chg, tone = _arrow_pt(y[-1][1], y[-2][1])
        t_ = tile(label, sid, fmt(y[-1][1], 1, "%"), mon(y[-1][0]) + f" · prior {y[-2][1]:.1f}%", chg, tone)
        newest = raw[sid][-1][0]
        if newest > y[-1][0]:  # a newer month is out, but its year-ago month was never published (BLS skipped Oct 2025)
            t_["note"] = f"{mon(newest)} is out; its year-over-year rate can't be computed because {mon(str(int(newest[:4]) - 1) + newest[4:])} was never published."
        tiles.append(t_)
    if "UNRATE" in raw:
        (d1, v1), (_, v0) = last("UNRATE"), last("UNRATE", 2)
        chg, tone = _arrow_pt(v1, v0, noise=0.15)
        tiles.append(tile("Unemployment rate", "UNRATE", fmt(v1, 1, "%"), mon(d1) + f" · prior {v0:.1f}%", chg, tone))
    if "PAYEMS" in raw and len(raw["PAYEMS"]) > 4:
        p = raw["PAYEMS"]
        ch = [p[i][1] - p[i - 1][1] for i in range(len(p) - 3, len(p))]
        tiles.append(tile("Nonfarm payrolls", "PAYEMS", f"{ch[-1]:+.0f}K", mon(p[-1][0]) + f" · prior {ch[-2]:+.0f}K",
                          f"3-mo avg {statistics.mean(ch):+.0f}K", "neutral"))
    if "A191RL1Q225SBEA" in raw:
        (d1, v1), (_, v0) = last("A191RL1Q225SBEA"), last("A191RL1Q225SBEA", 2)
        qn = (int(d1[5:7]) - 1) // 3 + 1
        chg, tone = _arrow_pt(v1, v0, up_bad=False)
        tiles.append(tile("Real GDP (q/q ann.)", "A191RL1Q225SBEA", f"{v1:+.1f}%", f"Q{qn} {d1[:4]} · prior {v0:+.1f}%", chg, tone))
    if "DFF" in raw:
        d1, v1 = last("DFF")
        lo, hi, _ = fed_target(last("DFEDTARL")[1], last("DFEDTARU")[1], last("DFEDTARU")[0])
        yr = [v for d, v in raw["DFF"] if d <= ds(date.fromisoformat(d1) - timedelta(days=365))]
        chg = f"{(v1 - yr[-1]) * 100:+.0f} bp in 12 mo" if yr else ""
        tiles.append(tile("Fed funds (effective)", "DFF", fmt(v1, 2, "%"), _target_text(lo, hi) if lo is not None and hi is not None else d1, chg, "neutral"))
    # 10-year yield: FRED's DGS10 is the Treasury's own par-curve figure, a day or two late. When the Treasury curve on
    # the dashboard (same source the tape and status read) is newer, use it, so every page shows one number and date.
    curve = (read("dashboard.json", {}) or {}).get("curve") or {}
    if "DGS10" in raw and curve.get("date") and "10Y" in (curve.get("tenors") or []):
        k10 = curve["tenors"].index("10Y")
        cv, cp = (curve.get("now") or [None] * 5)[k10], (curve.get("prevDay") or [None] * 5)[k10]
        if cv is not None and curve["date"] > raw["DGS10"][-1][0]:
            raw["DGS10"] = raw["DGS10"] + [(curve["date"], cv)]
            record("10Y from Treasury curve", True, note=f"{curve['date']} {cv} (FRED DGS10 last {raw['DGS10'][-2][0]})")
    for label, sid, unit in (("10-year Treasury", "DGS10", "%"), ("10Y – 2Y spread", "T10Y2Y", ""), ("High-yield spread", "BAMLH0A0HYM2", "%")):
        if sid in raw:
            (d1, v1), (_, v0) = last(sid), last(sid, 2)
            if sid == "DGS10" and d1 == curve.get("date") and "10Y" in (curve.get("tenors") or []) and cv is not None and cp is not None:
                v1, v0 = cv, cp
            bp = round(round(v1, 2) * 100 - round(v0, 2) * 100)
            t_ = tile(label, sid, (f"{v1:+.2f}" if not unit else f"{v1:.2f}%"), datetime.strptime(d1, "%Y-%m-%d").strftime("%b %d"),
                      f"{'▲' if bp > 0 else ('▼' if bp < 0 else '■')} {abs(bp)} bp",
                      ("bad" if bp > 0 else ("good" if bp < 0 else "neutral")) if sid == "BAMLH0A0HYM2" else "neutral")
            if sid == "DGS10":
                t_["source"] = "U.S. Treasury par yield curve" if d1 == curve.get("date") else "FRED (U.S. Treasury)"
            tiles.append(t_)
    if "ICSA" in raw:
        o = raw["ICSA"]
        tiles.append(tile("Initial jobless claims", "ICSA", f"{o[-1][1] / 1000:.0f}K", "Week ending " + datetime.strptime(o[-1][0], "%Y-%m-%d").strftime("%b %d"),
                          f"4-wk avg {statistics.mean(v for _, v in o[-4:]) / 1000:.0f}K", "neutral"))
    if "RSAFS" in raw:
        o = raw["RSAFS"]
        m1, m0 = (o[-1][1] / o[-2][1] - 1) * 100, (o[-2][1] / o[-3][1] - 1) * 100
        chg, tone = _arrow_pt(m1, m0, up_bad=False)
        tiles.append(tile("Retail sales (MoM)", "RSAFS", f"{m1:+.1f}%", mon(o[-1][0]) + f" · prior {m0:+.1f}%", chg, tone))
    if "UMCSENT" in raw:
        (d1, v1), (_, v0) = last("UMCSENT"), last("UMCSENT", 2)
        chg, tone = _arrow_pt(v1, v0, unit="", up_bad=False, noise=1.0)
        tiles.append(tile("Consumer sentiment", "UMCSENT", f"{v1:.1f}", mon(d1) + f" · prior {v0:.1f}", chg, tone))
    for t_ in tiles:  # a release past its usual date with no new figure is flagged, not shown as the latest
        o = raw.get(t_["id"])
        lag = RELEASE_LAG.get(t_["id"])
        if o and lag:
            due = date.fromisoformat(o[-1][0]) + timedelta(days=lag)
            t_["overdue"] = today() > due
            t_["latestObs"] = o[-1][0]

    # history charts (monthly since 2016)
    def hist(obs):
        return [(d, r(v, 3)) for d, v in obs if d >= "2016-01-01"]
    history = {}
    if "UNRATE" in raw:
        history["UNRATE"] = hist(raw["UNRATE"])
    if "CPIAUCSL" in raw:
        history["CPI"] = hist(_yoy(raw["CPIAUCSL"]))
    if "FEDFUNDS" in raw:
        history["FEDFUNDS"] = hist(raw["FEDFUNDS"])
    for sid in ("DGS10", "T10Y2Y", "BAMLH0A0HYM2"):
        if sid in raw:
            history[sid] = hist(_monthly(raw[sid]))
    recessions = []
    if "USREC" in raw:
        run = None
        for d, v in raw["USREC"]:
            if v == 1 and run is None:
                run = d
            if v == 0 and run is not None:
                recessions.append((run, d))
                run = None
        if run:
            recessions.append((run, raw["USREC"][-1][0]))
    # recession watch
    signals = []
    if "SAHMREALTIME" in raw:
        sd, v = last("SAHMREALTIME")
        # check FRED's reading against the rule worked out from the unemployment rate itself:
        # 3-month average minus its low over the prior 12 months
        u = [x for _, x in raw.get("UNRATE", [])]
        a3 = [sum(u[i - 2:i + 1]) / 3 for i in range(2, len(u))]
        mine = a3[-1] - min(a3[-13:-1]) if len(a3) >= 13 else None
        if mine is not None and abs(mine - v) > 0.1:
            signals.append({"n": "Sahm rule", "id": "SAHMREALTIME", "detail": f"N/A · FRED's {v:.2f} doesn't match the unemployment data ({mine:.2f})",
                            "status": "N/A", "kind": "warn"})
        else:
            signals.append({"n": "Sahm rule", "id": "SAHMREALTIME", "detail": f"Reading {v:.2f} ({mon(sd)}) · triggers at 0.50",
                            "status": "Triggered" if v >= 0.5 else ("Watch" if v >= 0.3 else "OK"), "kind": "warn" if v >= 0.3 else "ok"})
    if "PAYEMS" in raw and len(raw["PAYEMS"]) > 4:
        p = raw["PAYEMS"]
        avg = statistics.mean(p[i][1] - p[i - 1][1] for i in range(len(p) - 3, len(p)))
        signals.append({"n": "Payroll momentum", "id": "PAYEMS", "detail": f"3-month avg {avg:+.0f}K",
                        "status": "Weak" if avg < 100 else "OK", "kind": "warn" if avg < 100 else "ok"})
    if "T10Y2Y" in raw:
        v = last("T10Y2Y")[1]
        signals.append({"n": "Yield curve", "id": "T10Y2Y", "detail": f"10Y–2Y at {v:+.2f}",
                        "status": "Inverted" if v < 0 else "OK", "kind": "warn" if v < 0 else "ok"})
    if "BAMLH0A0HYM2" in raw:
        v = last("BAMLH0A0HYM2")[1]
        signals.append({"n": "Credit spreads", "id": "BAMLH0A0HYM2", "detail": f"HY spread {v:.2f}%",
                        "status": "Wide" if v >= 5 else "OK", "kind": "warn" if v >= 5 else "ok"})
    if "ICSA" in raw:
        v = statistics.mean(x for _, x in raw["ICSA"][-4:]) / 1000
        signals.append({"n": "Jobless claims", "id": "ICSA", "detail": f"4-wk avg {v:.0f}K",
                        "status": "Rising" if v >= 250 else "OK", "kind": "warn" if v >= 250 else "ok"})
    infl = []
    for label, sid in (("Shelter", "CUSR0000SAH1"), ("Services ex-shelter", "CUSR0000SASL2RS"), ("Food", "CPIUFDSL"),
                       ("Core goods", "CUSR0000SACL1E"), ("All items", "CPIAUCSL"), ("Energy", "CPIENGSL")):
        if sid in raw:
            y = _yoy(raw[sid])
            infl.append({"n": label, "id": sid, "v": r(y[-1][1], 1), "period": y[-1][0]})
    labor = []
    for label, sid, f in (("Job openings", "JTSJOL", lambda v: f"{v / 1000:.1f}M"), ("Quits rate", "JTSQUR", lambda v: f"{v:.1f}%"),
                          ("Avg. hourly earnings (YoY)", "CES0500000003", None), ("Labor force participation", "CIVPART", lambda v: f"{v:.1f}%"),
                          ("Continuing claims", "CCSA", lambda v: f"{v / 1e6:.2f}M"), ("Prime-age employment ratio", "LNS12300060", lambda v: f"{v:.1f}%")):
        if sid not in raw:
            continue
        o = raw[sid] if f else _yoy(raw[sid])
        if f is None:
            f = lambda v: f"{v:+.1f}%"  # noqa: E731
        d1, v1 = o[-1]
        ago = min(o, key=lambda x: abs((date.fromisoformat(x[0]) - (date.fromisoformat(d1) - timedelta(days=365))).days))
        labor.append({"n": label, "id": sid, "now": f(v1), "prev": f(ago[1]), "period": d1})
    latest = []  # dashboard "economic data" table: newest releases first
    for label, sid, kind in (("CPI (YoY)", "CPIAUCSL", "yoy"), ("Core CPI (YoY)", "CPILFESL", "yoy"), ("Unemployment rate", "UNRATE", "lvl"),
                             ("Nonfarm payrolls", "PAYEMS", "diff"), ("Retail sales (MoM)", "RSAFS", "mom"), ("Initial jobless claims", "ICSA", "k"),
                             ("Consumer sentiment", "UMCSENT", "lvl1")):
        o = raw.get(sid)
        if not o or len(o) < 14:
            continue
        note = ""
        if kind == "yoy":
            y = _yoy(o)
            a, b, d1 = f"{y[-1][1]:.1f}%", f"{y[-2][1]:.1f}%", y[-1][0]
            if o[-1][0] > d1:  # newer month out, but its year-ago month was never published (BLS skipped Oct 2025)
                note = f"{mon(o[-1][0])} is out, but its yearly rate can't be computed: {mon(str(int(o[-1][0][:4]) - 1) + o[-1][0][4:])} was never published"
            elif (int(d1[:4]) * 12 + int(d1[5:7])) - (int(y[-2][0][:4]) * 12 + int(y[-2][0][5:7])) > 1:  # the month between has no yearly rate
                note = f"Prior is {mon(y[-2][0])}. The month between has no yearly rate, because BLS never published its year-ago figure"
        elif kind == "mom":
            a, b, d1 = f"{(o[-1][1] / o[-2][1] - 1) * 100:+.1f}%", f"{(o[-2][1] / o[-3][1] - 1) * 100:+.1f}%", o[-1][0]
        elif kind == "diff":
            a, b, d1 = f"{o[-1][1] - o[-2][1]:+.0f}K", f"{o[-2][1] - o[-3][1]:+.0f}K", o[-1][0]
        elif kind == "k":
            a, b, d1 = f"{o[-1][1] / 1000:.0f}K", f"{o[-2][1] / 1000:.0f}K", o[-1][0]
        else:
            a, b, d1 = f"{o[-1][1]:.1f}" + ("%" if sid == "UNRATE" else ""), f"{o[-2][1]:.1f}" + ("%" if sid == "UNRATE" else ""), o[-1][0]
        latest.append({"n": label, "id": sid, "act": a, "prior": b, "period": d1, **({"note": note} if note else {})})
    cal = attempt("fred release calendar", mi.fred_release_calendar, default=[]) or []
    cal = curate_calendar(cal, fomc_dates())
    first, last_ = today(), today() + timedelta(days=21)
    cal = [c for c in cal if c.get("name") != "FOMC rate decision"] + [
        {"date": d, "name": "FOMC rate decision", "et": "14:00", "id": None} for d in fomc_dates() if ds(first) <= d <= ds(last_)]
    cal, filled = fill_releases(cal, first, last_)
    if filled:
        record("release calendar filled from the official schedule", True, note=", ".join(filled))
    cal = add_market_events(cal, attempt("treasury auctions", mi.treasury_auctions, default=[]) or [])
    fomc = next((d for d in fomc_dates() if d >= ds(today())), None)
    rel_today, rel_base = releases_today(cal, {sid: f"{o[-1][0]}|{o[-1][1]}" for sid, o in raw.items() if o}, read("macro.json", {}))
    write("macro.json", {"releasedToday": rel_today, "releaseBase": rel_base,"updated": now_iso(), "keyed": bool(mi.FRED_KEY), "tiles": tiles, "history": history,
                         "recessions": recessions, "signals": signals, "infl": infl, "labor": labor, "latest": latest,
                         "calendar": cal, "fomc": fomc,
                         **_macro_target(raw, last)})


def ticker_list():
    """Every SEC-registered company with a US ticker, for the site-wide search and on-demand quote pages."""
    j = get("https://www.sec.gov/files/company_tickers_exchange.json")
    f = j["fields"]
    rows = [dict(zip(f, x)) for x in j["data"]]
    out = sorted({(x["ticker"].upper().replace(".", "-"), x["name"], int(x["cik"]), x.get("exchange") or "") for x in rows if x.get("ticker")})
    write("tickers.json", {"updated": now_iso(), "fields": ["sym", "name", "cik", "exch"], "t": [list(x) for x in out]})
    return out


def macro_release():
    """Release-morning refresh (8:47 and 10:17 ET): rebuild macro.json only when one of the site's releases came out
    today and hasn't reached FRED yet, so a CPI or jobs morning doesn't show last month's print until tomorrow."""
    m = read("macro.json", {}) or {}
    day = ds(ny_now().date())
    due = [c for c in m.get("calendar") or [] if c.get("date") == day and c.get("name") in RELEASE_SERIES
           and datetime.fromisoformat(c["at"]) <= _utcnow()]
    if not due:
        print("macro: no release of ours has come out yet today; skipping")
        return True
    if (m.get("releasedToday") or []) and all(x.get("landed") for x in m["releasedToday"]) and len(m["releasedToday"]) >= len(due):
        print("macro: today's releases are already in; skipping")
        return True
    return macro()


def daily():
    attempt("sec ticker list", ticker_list)
    mem = attempt("members (wikipedia)", build_members, default=None) or read("members.json", {}) or {}
    macro_ok = attempt("macro", macro)
    cal = attempt("earnings season", earnings, mem, default=[]) or []
    attempt("quote pages", quotes, mem, cal)
    return macro_ok


# =====================================================================================
# QUARTERLY: 13F ownership
# =====================================================================================

def quarterly():
    import os
    from . import own13f
    own13f.build(force=os.environ.get("RUN_13F") == "1")


# =====================================================================================
# ODDS + DIGEST (run with the hourly market job)
# =====================================================================================

def _contract(g):
    """The Kalshi event a group's prices belong to (KXCPI-26DEC, KXFED-27JAN), from the group or its market tickers."""
    if not g:
        return None
    if g.get("ticker"):
        return g["ticker"]
    ids = [m.get("id") or "" for m in g.get("markets") or []]
    return ids[0].rsplit("-T", 1)[0] if ids and ids[0] else None


def odds():
    """Prediction-market odds (Kalshi). Keeps the first reading of each UTC day as the 'previous day' baseline."""
    from . import src_odds
    groups = src_odds.all_groups()
    old = read("odds.json", {}) or {}
    day = today().isoformat()
    if old.get("baseDay") == day:
        base, base_day = old.get("base", {}), day
    else:  # new day: yesterday's last readings become the comparison
        base, base_day = old.get("current", {}), day
    current = {}
    mac = read("macro.json", {}) or {}
    upper = fed_target(*((mac.get("target") or [None, None])[:2]), mac.get("targetAsOf"))[1]  # upper bound of the current target range
    for g in groups:
        for m in g["markets"]:
            current[m["id"]] = m["pct"]
            m["prev"] = base.get(m["id"])
        # plain rows for the pages: "Hold (3.75–4.00%) 92%" instead of Kalshi's threshold ladder ("Above 4.00% 96%")
        if g["id"] == "fed":
            g["plain"] = src_odds.fed_plain(g["markets"], upper)
            g["plainNote"] = f"Chance of each outcome at the meeting, from Kalshi's prices; the target range is now {upper - 0.25:.2f}–{upper:.2f}%." if upper else None
        elif g["id"] == "cpi":
            g["plain"] = src_odds.cpi_plain(g["markets"])
            g["plainNote"] = "Chance of each one-month change in the CPI (rounded to 0.1%), from Kalshi's prices."
        # day-over-day change only against the same contract: when Kalshi rolls to the next month or meeting, the
        # buckets keep their labels but price a different event, so the change is not a move (audit F-H5)
        og = next((x for x in old.get("groups", []) if x.get("id") == g["id"]), {})
        old_plain = {x["label"]: x.get("pct") for x in og.get("plain") or []}
        tick = _contract(g)
        if old.get("baseDay") == day:
            pb = old.get("plainBase", {}).get(g["id"], {})
            prev_day, prev_tick = (pb.get("rows", {}), pb.get("ticker")) if "rows" in pb else (pb, _contract(og))
        else:
            prev_day, prev_tick = old_plain, _contract(og)
        rolled = bool(tick and prev_tick and tick != prev_tick)
        g["newContract"] = rolled
        for row in g.get("plain") or []:
            row["prev"] = None if rolled else prev_day.get(row["label"])
        if rolled and g.get("plainNote"):
            g["plainNote"] += " New contract today, so there is no change from the prior day."
    plain_base = old.get("plainBase", {}) if old.get("baseDay") == day else {
        og["id"]: {"ticker": _contract(og), "rows": {x["label"]: x.get("pct") for x in og.get("plain") or []}}
        for og in old.get("groups", []) if og.get("plain")}
    write("odds.json", {"updated": now_iso(), "source": "Kalshi", "groups": groups, "current": current, "base": base, "baseDay": base_day,
                        "plainBase": plain_base})


def _ct_now():
    return _utcnow().astimezone(ZoneInfo("America/Chicago"))


# ---- rule-based daily story: fills the editorial slots from the numbers when no hand-written editorial exists for today (no AI, no cost) ----
_DEFENSIVE = {"Health Care", "Utilities", "Cons. Staples", "Real Estate"}
_RELEASE_WHY = (
    ("cpi", "Inflation is what the Fed watches most. A hotter reading raises rate-hike odds and pressures stock valuations; a cooler one does the opposite."),
    ("pce", "The Fed's preferred inflation gauge. It decides how long rates stay high."),
    ("nonfarm", "The jobs report. Strong hiring supports earnings but can keep the Fed hawkish; weak hiring raises recession fears."),
    ("payroll", "The jobs report. Strong hiring supports earnings but can keep the Fed hawkish; weak hiring raises recession fears."),
    ("jobless", "A weekly read on layoffs. A sustained rise is an early recession warning."),
    ("unemployment", "Labor-market slack. A rising rate is the first sign the jobs market is cooling."),
    ("retail", "Consumer spending is about two-thirds of the economy. A miss raises growth worries."),
    ("housing", "A read on rate-sensitive construction demand; mortgage rates drive it."),
    ("gdp", "The broadest measure of growth. The revision shifts recession and earnings expectations."),
    ("sentiment", "Consumer mood often leads spending. Inflation expectations inside the survey get Fed attention."),
    ("ism", "A survey of factory and service activity. Below 50 means contraction."),
    ("pmi", "A survey of business activity. Below 50 means contraction."),
    ("fomc", "The Fed's rate decision. Markets trade the statement and press conference as much as the rate itself."),
    ("fed", "Fed communication moves rate expectations, which move every asset price."),
    ("treasury", "Auction demand shows how hungry buyers are for government debt; weak auctions push yields up."),
)
_IND_WHY = {
    "CPIAUCSL": "Inflation sets the Fed's path. Faster price growth means higher-for-longer rates, which is a headwind for stock valuations.",
    "CPILFESL": "Core strips out food and energy and shows underlying price pressure, the part the Fed can actually influence.",
    "UNRATE": "A rising jobless rate shows demand for workers cooling. Modest rises ease inflation; fast rises signal recession risk.",
    "PAYEMS": "Hiring pace drives income and spending. Thin payroll growth raises recession odds even as it eases Fed pressure.",
    "RSAFS": "Retail sales track consumer demand, the largest part of GDP and a driver of company revenue.",
    "ICSA": "Weekly layoff filings are the fastest-moving labor indicator. Sustained increases warn of a turn.",
    "UMCSENT": "Consumer mood tends to lead spending. Low readings usually mean cautious shoppers.",
}


def _before_open(clock=None):
    """True before 9:30 AM New York time on an NYSE trading day (weekends, holidays excluded)."""
    return (clock or market_clock())["state"] == "pre"


def _futures_window(clock, es):
    """Futures lead the Digest only while stocks are shut and the next session is still ahead: before the open on a
    trading day, or on a weekend or holiday once futures are trading again (a quote under three hours old)."""
    if clock["state"] not in ("pre", "closed") or not es or es.get("pct") is None or not es.get("time"):
        return False
    return clock["now"].timestamp() - es["time"] < 3 * 3600


def _next_open_label(clock):
    d = clock["today"] if clock["state"] == "pre" else next_trading_day(clock["today"])
    return "today's open" if d == clock["today"] else f"{d:%A}'s open"


_PAST = ((r"\bare outrunning\b", "outran"), (r"\bare beating\b", "beat"), (r"\bis beating\b", "beat"), (r"\bare leading\b", "led"),
         (r"\bvalue lags\b", "value lagged"), (r"\bare moving together\b", "moved together"), (r"\blead while\b", "led while"),
         (r"\boutperform\b", "outperformed"), (r"\bleads\b", "led"), (r"\blags\b", "lagged"), (r"\bis driving\b", "drove"))


def _past_tense(text, dl):
    """Turn the story's present-tense market sentences into past tense for a finished session."""
    import re as _re
    for a, b in _PAST:
        text = _re.sub(a, b, text)
    return text.replace(" today", f" on {dl}") if dl else text


def _usd(v):
    """$1.23 / −$0.12: the minus goes before the dollar sign (audit F-L)."""
    return ("−$" if v < 0 else "$") + f"{abs(v):.2f}"


def _a(v):
    """'a' or 'an' before a number as it's read aloud: an 8.9% gain, an 11.2% drop, a 1.5% gain."""
    lead = f"{abs(v):.1f}".split(".")[0]
    return "an" if lead.startswith("8") or lead in ("11", "18") or (len(lead) in (5, 6) and lead.startswith(("11", "18"))) else "a"


def _beat_word(sp):
    return "in line" if sp == 0 else ("beat" if sp > 0 else "missed")


_WHEN_WORDS = {"BMO": "before the open", "AMC": "after the close"}


def _watch_items(clock, macro_, earn, ups):
    """What to watch: only things still ahead. Releases left today and over the next seven days, today's reporters that
    haven't reported, the week's largest reporters and the next Fed decision. Each item carries its time ("at", UTC) so
    the page can drop it once it has passed, even if the file is a few hours old."""
    now_iso_ = clock["now"].astimezone(timezone.utc).isoformat()
    d0, horizon = clock["today"], clock["today"] + timedelta(days=7)
    out = []
    cal = sorted([c for c in macro_.get("calendar", []) if c.get("at") and c["at"] > now_iso_ and c["date"] <= ds(horizon)],
                 key=lambda c: c["at"])
    fomc_row = next((c for c in macro_.get("calendar", []) if c.get("name") == "FOMC rate decision" and c.get("at", "") > now_iso_), None)
    for c in [c for c in cal if c["name"] != "FOMC rate decision"][:6]:
        dd = date.fromisoformat(c["date"])
        why = next((w for k, w in _RELEASE_WHY if k in c["name"].lower()), "Scheduled release; compare the number with the consensus forecast.")
        out.append({"t": "Today" if dd == d0 else f"{dd:%a %b} {dd.day}", "e": f"{c['name']} · {c['et']} ET" if c.get("et") else c["name"],
                    "why": why, "at": c["at"], "date": c["date"]})
    if ups:
        tops = ", ".join(f"{e['sym']} ({_WHEN_WORDS.get(e.get('when'), 'time not given')})" for e in ups[:5])
        last = max(17 * 60 + 30 if e.get("when") != "BMO" else OPEN_MIN for e in ups)
        at = datetime(d0.year, d0.month, d0.day, last // 60, last % 60, tzinfo=NY).astimezone(timezone.utc).isoformat()
        out.append({"t": "Today", "e": f"{len(ups)} S&P 500 compan{'y reports' if len(ups) == 1 else 'ies report'}", "at": at, "date": ds(d0),
                    "why": f"Largest by market value: {tops}. Guidance and margins move stocks more than the headline EPS beat."})
    # estimated dates (last year's, 52 weeks on) stay on the earnings pages, where they carry an asterisk
    week = sorted([e for e in earn.get("upcoming", []) if ds(d0) < e.get("date", "") <= ds(horizon) and e.get("eps") is None and not e.get("dateEst")],
                  key=lambda e: -(e.get("mcap") or 0))[:5]
    if week:
        week.sort(key=lambda e: (e["date"], -(e.get("mcap") or 0)))
        names = ", ".join(f"{e['sym']} {date.fromisoformat(e['date']):%a}" + (" " + _WHEN_WORDS[e["when"]] if e.get("when") in _WHEN_WORDS else "") for e in week)
        out.append({"t": "Week ahead", "e": f"Largest S&P 500 reporters: {names}", "date": week[0]["date"],
                    "why": "The biggest companies reporting in the next seven days. Their outlooks can move whole sectors."})
    fomc = macro_.get("fomc")
    if fomc:
        days = (date.fromisoformat(fomc) - d0).days
        if 0 <= days <= 21:
            fd = date.fromisoformat(fomc)
            out.append({"t": f"{fd:%a %b} {fd.day}", "e": "FOMC rate decision · 2:00 PM ET", "date": fomc, "at": (fomc_row or {}).get("at"),
                        "why": "Every inflation, jobs and yield move between now and then shifts what traders expect the Fed to do."})
    return out


def _trend_read(l):
    """Where an index sits against its 50- and 200-day averages, in words that match the numbers (within 0.1% = at it)."""
    v50, v200 = l.get("vs50"), l.get("vs200")
    pos = lambda v: "at" if abs(v) < 0.1 else ("above" if v > 0 else "below")  # noqa: E731
    a, b = pos(v50), pos(v200)
    if a == b == "above":
        trend = "above both averages: trend intact"
    elif a == b == "below":
        trend = "below both averages: trend broken"
    elif a == "below" and b == "above":
        trend = "below the 50-day but above the 200-day: pullback inside an uptrend"
    elif a == "above" and b == "below":
        trend = "above the 50-day but below the 200-day: bouncing in a downtrend"
    else:
        trend = f"{a} its 50-day average and {b} its 200-day average"
    return f"{trend}; {abs(l['offHigh']):.1f}% below its 52-week high."


# VIX wording by level, in one place. Upper bound (exclusive) and the word for that band.
_VIX_BANDS = ((15, "calm"), (20, "normal"), (30, "elevated"), (float("inf"), "high"))


def vix_band(level):
    """'calm' under 15, 'normal' 15-20, 'elevated' 20-30, 'high' 30 and up."""
    return next(w for hi, w in _VIX_BANDS if level < hi)


def vix_read(level, pct):
    """Plain read of the VIX: its level band, plus the day's direction when it moved more than 5%."""
    band = vix_band(level)
    move = "" if pct is None or abs(pct) <= 5 else (" and rising" if pct > 0 else (" but easing" if band in ("elevated", "high") else " and easing"))
    return f"{'an' if band == 'elevated' else 'a'} {band} level{move}"


# ---- direction check: every auto sentence's up / down claim has to match that day's numbers ----
_UP_V = r"rose|rise|rises|rising|gained|gains|gain|climbed|climbs|surged|surge|surges|rallied|edged higher|edge higher"
_DN_V = r"fell|fall|falls|falling|dropped|drops|declined|slid|sank|edged lower|edge lower"
# verbs whose claim is about their object: "pressure growth stocks" says growth stocks fell, "eased pressure on X" says X rose
_ON_UP = r"eased? pressure on|eases pressure on|easing pressure on|lifted|lifts|helped|helps"
_ON_DN = r"weighed on|weighs on|weigh on|pressured|pressures|pressure|hit|hurt|hurts"
_PREFIX = re.compile(r"\b(rising|falling|easing|higher|lower)\s+(yields?|bond yields)\b", re.I)


def _claim_subjects(nums, sectors):
    """Names a sentence can make a direction claim about, mapped to that day's move (None = not checkable)."""
    subj = {"S&P 500 stocks": None, "stocks": nums.get("d"), "the stock market": nums.get("d"), "S&P futures": nums.get("es"),
            "Nasdaq 100 futures": None, "S&P 500": nums.get("spx"), "S&P": nums.get("spx"), "Nasdaq": nums.get("ixic"),
            "growth stocks": nums.get("ixic"), "high-valuation growth stocks": nums.get("ixic"), "tech": nums.get("ixic"),
            "Dow": nums.get("dji"), "Russell 2000": nums.get("rut"), "small caps": nums.get("rut"),
            "rate-sensitive stocks": nums.get("rut"), "10-year yield": nums.get("bp"), "yields": nums.get("bp"), "yield": nums.get("bp"),
            "VIX": nums.get("vix"), "Bitcoin": nums.get("btc"), "gold": nums.get("gold"), "WTI crude": nums.get("wti"),
            "crude": nums.get("wti"), "oil": nums.get("wti"), "the dollar": nums.get("dxy")}
    for s in sectors:
        if s.get("name") and s.get("pct") is not None:
            subj[s["name"]] = s["pct"]
    return subj


def claim_problems(text, nums, sectors):
    """Direction claims in `text` that the day's numbers contradict. Quoted headlines are not ours, so they are skipped."""
    t = re.sub(r"\"[^\"]*\"", "", text)
    subj = _claim_subjects(nums, sectors)
    names = "|".join(re.escape(k) for k in sorted(subj, key=len, reverse=True))
    bad = []

    def check(name, up):
        v = subj.get(next((k for k in subj if k.lower() == name.lower()), name))
        if v is not None and ((up and v <= 0) or (not up and v >= 0)):
            bad.append(f"{name} {'up' if up else 'down'} vs {v:+.2f}")
    # "<subject> [a word or two] <verb>"
    for m in re.finditer(rf"\b({names})\b(?:\s+[\w'-]+){{0,2}}?\s+({_UP_V}|{_DN_V})\b", t, re.I):
        check(m.group(1), re.fullmatch(_UP_V, m.group(2), re.I) is not None)
    # "<verb> <object>": "pressure high-valuation growth stocks", "eased pressure on rate-sensitive stocks"
    for m in re.finditer(rf"\b({_ON_UP}|{_ON_DN})\s+({names})\b", t, re.I):
        check(m.group(2), re.fullmatch(_ON_UP, m.group(1), re.I) is not None)
    # "rising yields", "easing yields"
    for m in _PREFIX.finditer(t):
        check("yields", m.group(1).lower() in ("rising", "higher"))
    # "led by <sector>" and "<sector> the weak spot" follow the sentence's own direction
    lead = re.search(rf"\bled by ({names})\b", t)
    if lead:
        up = re.search(rf"\b({_UP_V})\b", t, re.I)
        dn = re.search(rf"\b({_DN_V})\b", t, re.I)
        if up and (not dn or up.start() < dn.start()):
            check(lead.group(1), True)
        elif dn:
            check(lead.group(1), False)
    weak = re.search(rf"\b({names}) the weak spot\b", t)
    if weak:
        check(weak.group(1), False)
    return bad


def keep_true(text, nums, sectors, clauses=False):
    """Drop the sentences (or, for a headline, the clauses after the first) whose direction claims the numbers contradict."""
    if not text:
        return text
    if clauses:
        parts = re.split(r"(?=, led by |, with |; )", text)
        return parts[0] + "".join(p for p in parts[1:] if not claim_problems(parts[0] + p, nums, sectors))
    sents = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"])", text)
    return " ".join(s for s in sents if not claim_problems(s, nums, sectors))


def day_numbers(tiles, es=None, tn=None):
    """The day's moves that direction claims are checked against (percent, except the 10-year in basis points)."""
    pct = lambda k: (tiles.get(k) or {}).get("pct")  # noqa: E731
    spx = pct("spx")
    return {"spx": spx, "ixic": pct("ixic"), "dji": pct("dji"), "rut": pct("rut"), "vix": pct("vix"),
            "btc": pct("btc"), "gold": pct("gold"), "wti": pct("wti"), "dxy": pct("dxy"),
            "es": (es or {}).get("pct"), "d": spx if spx is not None else (es or {}).get("pct"),
            "bp": tn["chg"] * 100 if tn and tn.get("chg") is not None else None}


def _fomc_line(day):
    """One sentence on the FOMC decision released on this session's date (from fed.json), or None."""
    if not day:
        return None
    key = day.isoformat() if hasattr(day, "isoformat") else str(day)
    meets = (read("fed.json", {}) or {}).get("meetings") or []
    m = next((x for x in meets if x.get("date") == key and (x.get("decision") or {}).get("range")), None)
    if not m:
        return None
    lo, hi = m["decision"]["range"]
    prev = next((x for x in meets if x.get("date") == m.get("prev")), None)
    p_hi = ((prev or {}).get("decision") or {}).get("range", [None, None])[1]
    vote = m.get("vote") or {}
    tally = f" (vote {vote['for']}–{vote['against']})" if vote.get("for") is not None else ""
    if p_hi is None or abs(hi - p_hi) < 1e-9:
        return f"The Fed held its target range at {lo:.2f}–{hi:.2f}%{tally}."
    move = abs(hi - p_hi) * 100
    return f"The Fed {'raised' if hi > p_hi else 'cut'} its target range {move:.0f} bp to {lo:.2f}–{hi:.2f}%{tally}."


def _rate_read(bp, ixic, spx, rut, secs, past):
    """What a 3bp+ move in the 10-year meant that day, said only as far as the stocks it names actually moved that way."""
    sec = {s["name"]: s.get("pct") for s in secs}
    if bp > 0:
        if ixic is not None and ixic < 0:
            if spx is not None and abs(ixic - spx) < 0.3:  # the same fall everywhere says nothing about growth stocks
                return f"Yields rose {bp:.0f} bp and the Nasdaq and S&P 500 {'fell' if past else 'are down'} by about the same amount."
            return (f"Rising yields weighed on high-valuation growth stocks: the Nasdaq {'fell' if past else 'is down'} {abs(ixic):.1f}%." if spx is None or ixic <= spx
                    else f"Yields rose {bp:.0f} bp and stocks slipped, though the Nasdaq held up better than the S&P 500.")
        if ixic is not None:
            return f"Yields rose {bp:.0f} bp, but growth stocks {'shrugged it off' if past else 'are shrugging it off'} (Nasdaq {ixic:+.1f}%)."
        return ""
    rs = [v for v in (rut, sec.get("Real Estate"), sec.get("Utilities")) if v is not None]
    if not rs:
        return ""
    if sum(1 for v in rs if v > 0) * 2 > len(rs):
        which = "real estate, utilities and small caps" if rut is not None else "real estate and utilities"   # no small-cap claim without a current Russell print
        return f"Falling yields {'eased' if past else 'ease'} pressure on rate-sensitive stocks like {which}."
    return f"Yields fell {abs(bp):.0f} bp, but rate-sensitive stocks {'did not benefit' if past else 'are not benefiting'}" + (f" (Russell 2000 {rut:+.1f}%)." if rut is not None else ".")


# stocks whose costs move with fuel: airlines, cruise lines, parcel carriers (oil down = cheaper fuel = up)
_FUEL_USERS = {"UAL", "DAL", "LUV", "AAL", "ALK", "JBLU", "RCL", "CCL", "NCLH", "FDX", "UPS"}
_REFINERS = {"VLO", "MPC", "PSX"}   # refiners often trade against crude (cheaper input), so they're left out of the energy side


def _oil_read(wti, secs, movers, pool, past):
    """One or two sentences tying a 3%+ move in crude to the stocks that move with it, saying only what the numbers show
    (audit 9:45 C5: WTI -6% with airlines leading was written up as "no large cross-asset move")."""
    import re as _re
    if wti is None or abs(wti) < 3:
        return ""
    f1 = lambda v: f"{v:+.1f}%"  # noqa: E731
    move = (f"{'fell' if wti < 0 else 'rose'} {abs(wti):.1f}%" if past else f"is {f1(wti)}")
    out = [f"Oil is the cross-asset story: WTI crude {move}."]
    en = next((x for x in secs if x.get("name") == "Energy"), None)
    if en and en.get("pct") is not None and (en["pct"] < 0) == (wti < 0):
        rank = "the weakest sector" if wti < 0 and secs and secs[0] is en else "the strongest sector" if wti > 0 and secs and secs[-1] is en else "a sector"
        out.append(f"Energy {'was' if past else 'is'} {rank} ({f1(en['pct'])}).")
    allm = [m for side in ("gainers", "losers") for m in (movers.get(side) or [])]
    users = [m for m in allm if m.get("sym") in _FUEL_USERS and m.get("pct") is not None and (m["pct"] > 0) == (wti < 0)]
    users.sort(key=lambda m: -abs(m["pct"]))
    if users:
        out.append(("Fuel-heavy companies " + ("gained" if past else "gain") if wti < 0 else "Fuel-heavy companies " + ("fell" if past else "fall"))
                   + " on the fuel-cost change: " + ", ".join(f"{m['sym']} {f1(m['pct'])}" for m in users[:4]) + ".")
    hit = next((h for h in pool if _re.search(r"\b(oil|crude|opec|brent|wti)\b", h.get("title") or "", _re.I)), None)
    if hit:
        out.append(f"Headline: \"{hit['title'][:120]}\" ({hit.get('source') or 'news'}).")
    return " ".join(out)


def _bp(v):
    """'+4 bp', or 'unchanged' when the move rounds to zero (never '+0 bp')."""
    return "unchanged" if round(v) == 0 else f"{v:+.0f} bp"


def _auto_story(day, tiles, dash, futures, levels, macro_, ups, rec, watch_items, heads, od, reads, auto_earn, es, tn, clock=None, stale=()):
    import re as _re
    clock = clock or market_clock()
    pct = lambda k: (tiles.get(k) or {}).get("pct")  # noqa: E731
    f1 = lambda v: f"{v:+.1f}%"  # noqa: E731
    # "up 1.2%" / "down 2.6%" / "flat": a sentence never reads "is -2.6%" (audit F-M1)
    mvw = lambda v: "flat" if round(v, 1) == 0 else f"{'up' if v > 0 else 'down'} {abs(v):.1f}%"  # noqa: E731
    # a sector with no change yet is skipped, so one missing value can't stop the Digest from being written
    secs = sorted((x for x in dash.get("sectors", []) if isinstance(x.get("pct"), (int, float)) and x.get("name")), key=lambda x: x["pct"])
    spx, ixic, dji, rut = pct("spx"), pct("ixic"), pct("dji"), pct("rut")
    vx = tiles.get("vix") or {}
    br = dash.get("breadth") or {}
    sess = session_day(tiles)
    # the index numbers are a finished session's: after the close, before the open, weekends and holidays, or stale data
    past = bool(sess) and (clock["state"] != "open" or sess < clock["today"])
    dl = f"{sess:%A}" if sess else ""
    pt = (lambda t: _past_tense(t, dl)) if past else (lambda t: t)  # noqa: E731
    # headlines that can explain the movers: from the day before that session onward (a weekend no longer empties the pool)
    since = datetime(sess.year, sess.month, sess.day, tzinfo=NY) - timedelta(hours=18) if sess else clock["now"] - timedelta(hours=36)
    cutoff = min(since, clock["now"] - timedelta(hours=36)).astimezone(timezone.utc).isoformat()
    pool = [h for h in heads.get("items", []) if (h.get("published") or "") >= cutoff and h.get("type") != "SEC filing"
            and not mi.is_junk(h["title"], h.get("source", ""))]
    pool_rel = [h for h in pool if digest_relevant(h)]
    # ---- headline + lede ----
    d = spx if spx is not None else (es or {}).get("pct")
    word = ("little changed" if d is None or abs(d) < 0.15 else ("jump" if d > 0 else "slide") if abs(d) >= 2 else ("rise" if d > 0 else "fall") if abs(d) >= 0.6
            else ("edge higher" if d > 0 else "edge lower"))
    lead_sec = f", led by {secs[-1]['name']}" if secs and secs[-1].get("pct", 0) >= 0.8 and d and d > 0 else (f", with {secs[0]['name']} the weak spot" if secs and secs[0].get("pct", 0) <= -0.8 else "")
    if past:
        word = {"jump": "jumped", "slide": "slid", "rise": "rose", "fall": "fell", "edge higher": "edged higher", "edge lower": "edged lower"}.get(word, "were little changed")
        headline = f"Stocks {word} {dl}" + lead_sec
    else:
        headline = ("Stocks " + word if word != "little changed" else "Stocks little changed") + lead_sec
    if d is None:   # no index or futures number at all: never call that "little changed" (audit F-L)
        headline = f"Market recap for {dl}: index data not in yet" if past else "Stocks: index data not in yet"
    # the first half hour is a handful of prints, not a session read: say so (audit 9:45 C2)
    into = clock["now"].hour * 60 + clock["now"].minute - OPEN_MIN if not past else None
    early = into is not None and 0 <= into < 30
    if rut is not None and spx is not None and rut - spx >= 0.9:
        # "surged" only when they actually rose; on a down day they only held up better
        headline += ("; small caps surged" if past else "; small caps surge") if rut >= 0.5 else ("; small caps held up better" if past else "; small caps hold up better")
    elif rut is not None and spx is not None and spx - rut >= 0.9:
        headline += "; small caps lagged" if past else "; small caps lag"
    bits = []
    idx_names = {"ixic": "the Nasdaq", "dji": "the Dow", "rut": "the Russell 2000"}
    if spx is not None:
        rest = [f"{n} {mvw(v)}" for n, v in (("the Nasdaq", ixic), ("the Dow", dji), ("the Russell 2000", rut)) if v is not None]
        tail = (", " + ", ".join(rest[:-1]) + " and " + rest[-1] if len(rest) > 1 else " and " + rest[0] if rest else "") + "."
        bits.append((f"On {dl} the S&P 500 closed {mvw(spx)}" if past else f"The S&P 500 is {mvw(spx)}") + tail)
        late = [idx_names[k] for k in stale if k in idx_names]
        if late and not past:   # say why an index is missing instead of quoting its prior-session move as today's
            who = " and ".join(late)
            bits.append(who[0].upper() + who[1:] + (" has" if len(late) == 1 else " have") + " not updated yet this session.")
    if br.get("n"):
        bits.append(f"{br['adv']} of {br['n']} S&P 500 stocks finished higher." if past else f"{br['adv']} of {br['n']} S&P 500 stocks are up.")
    if _futures_window(clock, es):   # futures only matter until the next session starts
        p = es["pct"]
        bits.append(f"S&P futures are {'up' if p > 0.15 else 'down' if p < -0.15 else 'flat'}" + (f" {abs(p):.2f}%" if abs(p) > 0.15 else "") + f" ahead of {_next_open_label(clock)}.")
    fomc_line = _fomc_line(sess)
    if fomc_line:  # a Fed decision is the story of the day it lands: say it right after the index line
        bits.insert(1, fomc_line)
    if early:
        headline = "Early trade: " + headline[0].lower() + headline[1:]
        bits.insert(0, f"{into} minute{'s' if into != 1 else ''} into the session, so these moves are thin and can reverse.")
    lede = " ".join(bits)
    # ---- what's moving ----
    pts = []
    if fomc_line:
        pts.append({"lead": "Fed decision.", "body": fomc_line + " See the Fed Day Redline for the statement changes and the market reaction."})
    if None not in (spx, ixic, dji):
        if rut is not None and rut - spx >= 0.7:
            read = "Small caps are outrunning large caps. That usually means falling yields or improving growth expectations, because small companies borrow more and are more rate-sensitive."
        elif rut is not None and spx - rut >= 0.7:
            read = "Large caps are beating small caps, a defensive tilt that often shows up when growth or funding worries rise."
        elif dji - ixic >= 0.7:
            read = ("The Dow is beating the Nasdaq: money is rotating out of tech and AI names into cyclical and value stocks." if dji > 0 else
                    "Both the Dow and the Nasdaq are lower, but the Nasdaq is falling more: the selling is heaviest in tech and AI names.")
        elif ixic - dji >= 0.7:
            read = "The Nasdaq is beating the Dow: growth and AI names are leading while value lags."
        else:
            read = "The major indexes are moving together, so there is no strong rotation signal."
        pts.append({"lead": (f"{dl}'s index read: " if past else "Index read: ") + f"S&P {f1(spx)}, Nasdaq {f1(ixic)}, Dow {f1(dji)}" + (f", Russell 2000 {f1(rut)}." if rut is not None else "."), "body": pt(read)})
    if secs:
        dfn = [s["pct"] for s in secs if s["name"] in _DEFENSIVE]
        cyc = [s["pct"] for s in secs if s["name"] not in _DEFENSIVE]
        if dfn and cyc:
            gap = sum(dfn) / len(dfn) - sum(cyc) / len(cyc)
            tilt = (("Defensive and rate-sensitive sectors lead while small caps outperform, which fits easing yields more than a flight to safety." if (None not in (rut, spx) and rut - spx >= 0.7) else
                     "Defensive sectors (health care, utilities, staples, real estate) are beating cyclicals, on average, a risk-off tilt.") if gap >= 0.6 else
                    "Cyclical sectors are beating defensives, a risk-on tilt." if gap <= -0.6 else "Defensives and cyclicals are moving together, so no clear risk-on or risk-off signal.")
            hi_, lo_ = secs[-1], secs[0]
            hi_w = "leads" if hi_["pct"] > 0 else "falls least"
            lo_w = "lags" if lo_["pct"] < 0 else "rose least"
            pts.append({"lead": pt(f"Sectors: {hi_['name']} {hi_w} ({f1(hi_['pct'])}), {lo_['name']} {lo_w} ({f1(lo_['pct'])})."), "body": pt(tilt)})
    mv = (dash.get("movers") or {})
    named = []
    for side in ("gainers", "losers"):
        for m in (mv.get(side) or [])[:3]:
            if abs(m.get("pct") or 0) < 3:
                continue
            nm = _re.sub(r",?\s+(Inc|Corp|Corporation|Co|Company|Ltd|PLC|Holdings?|Group)\.?$", "", m.get("name") or "", flags=_re.I).strip()
            hit = None
            for h in pool:
                if m["sym"] in (h.get("tickers") or []) or (len(nm) >= 4 and _re.search(r"\b" + _re.escape(nm) + r"\b", h["title"], _re.I)):
                    hit = h
                    break
            named.append((m, hit))
    if named:
        counts = Counter(h["title"] for m, h in named[:4] if h)
        shared = [t for t, n in counts.items() if n > 1]
        parts, quiet = [], []
        for m, h in named[:4]:
            # volume says whether a move had real participation (audit 9:45 limits #1)
            vol = ""
            if m.get("rvol") is not None:
                vol = f", {m['rvol']:.1f}x " + ("normal volume pace" if m.get("volPace") else "average volume")
            tag = f"{m['sym']} ({m.get('sector') or 'n/a'}, {f1(m['pct'])}{vol})"
            if h and h["title"] in shared:
                parts.append(tag + ": named in a movers roundup.")
            elif h:
                parts.append(tag + f": \"{h['title'][:110]}\" ({h['source']}).")
            else:
                quiet.append(tag)
        if quiet:   # one plain line for movers with no matching story, instead of a filler sentence for each
            parts.append(("Also among the biggest moves: " if parts else "") + ", ".join(quiet) + ".")
        body = " ".join(parts)
        for t in shared:
            body += f" Roundup: \"{t[:120]}\"."
        pts.append({"lead": f"Biggest S&P 500 movers on {dl}." if past else "Biggest S&P 500 movers.", "body": body})
    macro_bits, rate_read, big_x, x_fallback = [], "", False, ""
    if tn and tn.get("chg") is not None:
        bp = tn["chg"] * 100
        if abs(bp) >= 3:
            rate_read = _rate_read(bp, ixic, spx, rut, secs, past)
        macro_bits.append(f"the 10-year yield {'ended' if past else 'is'} {tn['price']:.2f}% ({_bp(bp)})")
    for k, nm, thr in (("dxy", "the dollar", 0.5), ("wti", "WTI crude", 1.5), ("gold", "gold", 1.0), ("btc", "Bitcoin", 3.0)):
        v = pct(k)
        if v is not None and abs(v) >= thr:
            macro_bits.append(f"{nm} is {mvw(v)}")
            big_x = True
    if vx.get("price") is not None:
        macro_bits.append(f"the VIX {'ended at' if past else 'is'} {vx['price']:.1f} ({f1(vx.get('pct') or 0)}), {vix_read(vx['price'], vx.get('pct'))}")
    oil_read = _oil_read(pct("wti"), secs, dash.get("movers") or {}, pool, past)
    if oil_read:
        rate_read = (rate_read + " " if rate_read else "") + oil_read
    if macro_bits:
        big_x = big_x or abs(vx.get("pct") or 0) >= 10
        quiet_x = "No large cross-asset move stands out." if past else "No large cross-asset move stands out today."
        loud_x = "Other assets moved sharply too, so stocks were not moving alone." if past else "Other assets are moving sharply too, so stocks are not moving alone."
        x_fallback = loud_x if big_x else quiet_x
        pts.append({"lead": "Rates, commodities and volatility: " + "; ".join(macro_bits) + ".", "body": rate_read or x_fallback})
    big = [e for e in rec if e.get("move") is not None and abs(e["move"]) >= 3]
    if big:
        pts.append({"lead": "Recent earnings reactions.", "body": " ".join(
            f"{e['sym']} {f1(e['move'])}" + (" so far today" if e.get("moveLive") and not past else "") + " (" + ("no consensus estimate" if e.get("surprisePct") is None else ("in line with estimates" if e["surprisePct"] == 0 else f"{_beat_word(e['surprisePct'])} by {abs(e['surprisePct']):.1f}%, Nasdaq basis")) + ")." for e in big[:5])})
    # ---- indicators ----
    rows, pos, neg = [], 0, 0
    names = {x["id"]: x["n"] for x in macro_.get("latest", [])}
    for rd in reads:
        rows.append({"n": names.get(rd["id"], rd["id"]), "read": rd["read"], "signal": rd["sig"], "why": _IND_WHY.get(rd["id"], "")})
        pos += rd["sig"] == "pos"
        neg += rd["sig"] == "neg"
    tilt = ("The economic readings lean negative." if neg > pos + 1 else "The economic readings lean positive." if pos > neg + 1 else "The economic readings are mixed.")
    bottom = f"{tilt} {pos} improved and {neg} worsened in the latest releases." + (" Readings that move prices and growth in the wrong direction at once (higher inflation with weaker hiring) are the hardest mix for the Fed and for stock valuations." if any(r["id"] in ("CPIAUCSL", "CPILFESL") and r["sig"] == "neg" for r in reads) and any(r["id"] in ("PAYEMS", "UNRATE") and r["sig"] == "neg" for r in reads) else "")
    # ---- earnings ----
    earn = []
    for e in ups[:4]:
        when = {"BMO": "Reports before the open", "AMC": "Reports after the close"}.get(e.get("when"), "Reports today, time not given")
        res = f"Consensus EPS {_usd(e['est'])}" + (f", {'up from' if e['est'] > e['lastYearEps'] else 'down from' if e['est'] < e['lastYearEps'] else 'level with'} {_usd(e['lastYearEps'])} a year ago" if e.get("lastYearEps") is not None else "") + "." if e.get("est") is not None else "Consensus EPS not available."
        mc = f"${e['mcap'] / 1e9:,.0f}B market cap" if e.get("mcap") else "Large reporter"
        earn.append({"sym": e["sym"], "name": e.get("name", ""), "when": when, "result": res,
                     "why": f"{mc}, so the result and especially the outlook can move {e.get('sector') or 'its sector'} peers. Watch guidance more than the headline beat."})
    for e in rec[:6]:
        if e["sym"] in auto_earn:
            sp = e.get("surprisePct")
            earn.append({"sym": e["sym"], "name": e.get("name", ""), "when": "Reported " + (f"{date.fromisoformat(e['date']):%a %b} {date.fromisoformat(e['date']).day}" if e.get("date") else "recently"),
                         "result": f"EPS {_usd(e.get('eps'))} vs. {_usd(e.get('est'))} expected (" + ("in line" if sp == 0 else f"{sp:+.1f}%, Nasdaq basis") + f"); stock {f1(e['move'])}" + (" so far today" if e.get("moveLive") and not past else "") + ".", "why": auto_earn[e["sym"]]})
    # ---- what to watch: only what is still ahead ----
    watch = [dict(w) for w in watch_items]
    best = None
    for g in od.get("groups", []):
        for m in g.get("markets", []):
            if best is None or abs(m["pct"] - 50) < abs(best[1]["pct"] - 50):
                best = (g, m)
    if best and abs(best[1]["pct"] - 50) <= 15:
        g, m = best
        watch.append({"t": "Odds", "e": f"{g.get('event') or g['title']}: {m['label']} at {m['pct']:.0f}%", "why": "Prediction markets price this near a coin flip, so a surprise in the data can swing it quickly (Kalshi)."})
    lvl_notes = []
    for l in levels:
        near = []
        if l.get("vs50") is not None and abs(l["vs50"]) <= 1:
            near.append(f"its 50-day average ({l['ma50']:,.0f})")
        if l.get("vs200") is not None and abs(l["vs200"]) <= 1.5:
            near.append(f"its 200-day average ({l['ma200']:,.0f})")
        if l.get("offHigh") is not None and abs(l["offHigh"]) <= 1:
            near.append("its 52-week high")
        if near:
            lvl_notes.append(f"{l['n']} near " + " and ".join(near))
    if lvl_notes:
        watch.append({"t": "Levels", "e": "Index levels in play: " + "; ".join(lvl_notes) + ".", "why": "Traders watch these lines for a break or a bounce; a close through one often changes the short-term trend."})
    # ---- anything wild ----
    wild = []
    if br.get("n") and br["adv"] / br["n"] >= 0.8:
        wild.append({"tag": "BREADTH", "h": f"{br['adv']} of {br['n']} S&P 500 stocks " + (f"rose on {dl}" if past else "are rising"), "body": "That is unusually broad participation. Moves with this many stocks up tend to reflect macro news (rates, oil, policy) more than individual company stories."})
    elif br.get("n") and br["adv"] / br["n"] <= 0.2:
        wild.append({"tag": "BREADTH", "h": f"Only {br['adv']} of {br['n']} S&P 500 stocks " + (f"rose on {dl}" if past else "are rising"), "body": "That is a very one-sided tape. Selling this broad is usually driven by macro fear, not stock-specific news."})
    top_mv = max([m for side in ("gainers", "losers") for m in (mv.get(side) or [])], key=lambda m: abs(m.get("pct") or 0), default=None)
    if top_mv and abs(top_mv["pct"]) >= 8:
        wild.append({"tag": "MOVER", "h": f"{top_mv['name']} ({top_mv['sym']}) " + (f"closed {dl} {f1(top_mv['pct'])}" if past else f"is {f1(top_mv['pct'])}"), "body": ("The largest one-day move in the S&P 500 on " + dl if past else "The largest one-day move in the S&P 500 today") + f", in {top_mv.get('sector') or 'its sector'}. Moves this size for a large company usually come from earnings, guidance or a deal."})
    if None not in (rut, ixic) and abs(rut - ixic) >= 1.5:
        wild.append({"tag": "SPREAD", "h": f"A {abs(rut - ixic):.1f}-point gap between the Russell 2000 ({f1(rut)}) and the Nasdaq ({f1(ixic)})", "body": "Big gaps between index groups mark rotation days, when money moves between styles instead of in or out of stocks."})
    if tn and tn.get("price") is not None:
        hist = (macro_.get("history") or {}).get("DGS10") or []
        since_ = next((h for h in reversed(hist[:-1]) if h[1] is not None and h[1] >= tn["price"]), None)
        if tn["price"] >= 4.5:
            ago = None if since_ is None else (int(day[:4]) - int(since_[0][:4])) * 12 + int(day[5:7]) - int(since_[0][5:7])
            note = ("This is the highest monthly level in the roughly ten years of data on this site." if since_ is None else
                    f"The monthly average was last at or above this level in {date.fromisoformat(since_[0][:7] + '-01').strftime('%b %Y')}.")
            wild.append({"tag": "RATES", "h": f"The 10-year Treasury yield {'ended' if past else 'is'} {tn['price']:.2f}%", "body": note + " High yields compete with stocks for money and raise borrowing costs across the economy."})
    for l in levels[:1]:
        if l.get("offHigh") is not None and l["offHigh"] <= -10:
            wild.append({"tag": "DRAWDOWN", "h": f"{l['n']} is {abs(l['offHigh']):.1f}% below its 52-week high", "body": "A drop of 10% or more from the high is the textbook definition of a market correction."})
    wild = wild[:4]
    # only headlines the story actually quotes (the movers section); the rules don't read anything else (audit F-M1)
    srcs, seen_ = [], set()
    for _m, h in named[:4]:
        if h and h.get("link") and h["link"] not in seen_:
            seen_.add(h["link"])
            srcs.append({"t": f"{h['source']}: {h['title'][:100]}", "u": h["link"]})
    # last pass: drop any sentence whose rise / fall / led-by / pressure claim the day's numbers contradict
    nums = day_numbers(tiles, es, tn)
    headline = keep_true(headline, nums, secs, clauses=True)
    lede = keep_true(lede, nums, secs)
    for p_ in pts:
        if not p_["lead"].startswith("Biggest S&P 500 movers"):   # movers quote outside headlines, which are not our claims
            p_["body"] = keep_true(p_["body"], nums, secs) or (x_fallback if p_["lead"].startswith("Rates,") else "")
    for w in wild:
        w["body"] = keep_true(w["body"], nums, secs)
    return {"headline": headline, "lede": lede, "session": sess.isoformat() if sess else None, "past": past,
            "market": {"title": f"What moved the market {dl}" if past else "What is moving the market", "points": pts},
            "data": {"bottom": bottom, "rows": rows}, "earnings": earn, "watch": watch, "wild": wild, "sources": srcs}


def _indicator_reads(latest):
    """Plain reads of the latest economic releases, each tagged positive / negative / mixed for markets and the economy."""
    def num(x):
        try:
            return float(str(x).replace("%", "").replace("K", "").replace("+", "").replace("M", ""))
        except ValueError:
            return None
    # polarity: +1 means a higher reading is good for markets/economy, -1 means higher is bad
    POL = {"CPIAUCSL": (-1, "Inflation", "inflation pressure rising", "inflation pressure easing"), "CPILFESL": (-1, "Core inflation", "underlying inflation pressure rising", "underlying inflation pressure easing"),
           "UNRATE": (-1, "Unemployment", "the unemployment rate rose", "the unemployment rate fell"), "PAYEMS": (1, "Hiring", "hiring picked up", "hiring slowed"),
           "RSAFS": (1, "Consumer spending", "spending picked up", "spending cooled"), "ICSA": (-1, "Layoff claims", "jobless claims rose", "jobless claims fell"),
           "UMCSENT": (1, "Consumer sentiment", "consumer mood is improving", "consumer mood is worsening")}
    # these are changes (monthly sales growth, jobs added), so the sign of the reading itself matters: slower growth is
    # still growth, and only a drop is a negative
    GROWTH = {"RSAFS": ("spending", "rose", "fell"), "PAYEMS": ("employers", "added jobs", "cut jobs")}
    # moves smaller than these are noise: no direction word and no positive / negative tag (audit F-M6)
    # unemployment moves of 0.1 pt are inside the survey's own margin of error (BLS: about ±0.2 pt), so they read as unchanged
    NOISE = {"UMCSENT": 1.0, "ICSA": 10.0, "UNRATE": 0.15}
    reads = []
    for row in latest:
        pol = POL.get(row["id"])
        a, b = num(row["act"]), num(row["prior"])
        if not pol or a is None or b is None:
            continue
        diff = a - b
        if row["id"] in GROWTH:
            who, up, down = GROWTH[row["id"]]
            if a < 0:
                sig, txt = "neg", f"{who[0].upper() + who[1:]} {down} ({row['act']}, after {row['prior']})."
            elif a == 0:  # rounds to 0.0%: flat, neither still rising nor falling
                sig, txt = "mix", f"{who[0].upper() + who[1:]} {'was flat' if row['id'] == 'RSAFS' else 'added no jobs'} ({row['act']}, after {row['prior']})."
            elif diff >= 0:
                sig, txt = "pos", f"{pol[2][0].upper() + pol[2][1:]} ({row['act']}, up from {row['prior']})."
            else:
                sig, txt = "mix", f"{who[0].upper() + who[1:]} still {up}, but more slowly ({row['act']}, after {row['prior']})."
        elif abs(diff) < 1e-9:
            sig, txt = "mix", f"Unchanged from {row['prior']}."
        elif abs(diff) < NOISE.get(row["id"], 0):
            sig, txt = "mix", f"Little changed ({row['act']}, after {row['prior']})."
        else:
            good = (diff > 0) == (pol[0] > 0)
            sig = "pos" if good else "neg"
            phrase = pol[2] if diff > 0 else pol[3]
            txt = f"{phrase[0].upper() + phrase[1:]} ({'up' if diff > 0 else 'down'} from {row['prior']})."
        reads.append({"id": row["id"], "sig": sig, "read": txt})
    # payrolls and unemployment from the same jobs report: when one says the labor market weakened and the other says it
    # strengthened, score them together instead of calling each on its own (audit 9:45 H4)
    by = {x["id"]: x for x in reads}
    rows = {row["id"]: row for row in latest}
    u, p = by.get("UNRATE"), by.get("PAYEMS")
    if u and p and (rows["UNRATE"].get("period") == rows["PAYEMS"].get("period")) and {u["sig"], p["sig"]} == {"pos", "neg"}:
        ua, ub, pa = rows["UNRATE"]["act"], rows["UNRATE"]["prior"], rows["PAYEMS"]["act"]
        if p["sig"] == "neg":
            why = (f"Mixed signal: unemployment fell to {ua} from {ub} in the same report where payrolls showed {pa}. "
                   "That pairing usually means fewer people looking for work, not a tighter job market.")
        else:
            why = (f"Mixed signal: unemployment rose to {ua} from {ub} even as payrolls showed {pa}. "
                   "That pairing usually means more people looking for work, not weaker hiring.")
        u["sig"], u["read"] = "mix", why
        p["sig"] = "mix"
        p["read"] = p["read"].rstrip(".") + "; read it together with the unemployment rate."
    return reads


def digest():
    """Daily briefing built only from data the site already has plus futures, global indexes and index levels.
    An edition belongs to one NYSE session: on weekends and holidays the last session's edition is refreshed, never a new date."""
    clock = market_clock()
    now_ny = clock["now"]
    day = ds(clock["edition"])
    nyday = ds(clock["today"])
    dash, macro_, earn = read("dashboard.json", {}) or {}, read("macro.json", {}) or {}, read("earnings.json", {}) or {}
    heads, od = read("headlines.json", {}) or {}, read("odds.json", {}) or {}

    def quote(sym, name, tag, dec=2):
        ch = attempt(f"digest {sym}", mk.chart, sym, "1d", "5m")
        days = attempt(f"digest {sym} daily", mk.daily, sym)
        if not ch or not days:
            return None
        q = mk.quote_from_chart(ch, days)
        return {"n": name, "tag": tag, "sym": sym, "price": q["price"], "chg": q["chg"], "pct": q["pct"], "dec": dec, "time": q["time"]}
    futures = [x for x in (quote("ES=F", "S&P 500", "FUT"), quote("NQ=F", "Nasdaq 100", "FUT"), quote("YM=F", "Dow Jones", "FUT"),
                           quote("RTY=F", "Russell 2000", "FUT")) if x]
    tiles, stale_idx = stale_index_tiles({t["id"]: t for t in dash.get("tiles", [])})
    macro_rows = []
    for tid, name, tag in (("tnx", "10Y Treasury yield", "YLD"), ("dxy", "US Dollar Idx", "SPOT"), ("wti", "WTI crude", "FUT"),
                           ("gold", "Gold", "FUT"), ("btc", "Bitcoin", "SPOT"), ("vix", "VIX", "IDX")):
        t = tiles.get(tid)
        if t:
            macro_rows.append({"n": name, "tag": tag, "price": t["price"], "chg": t["chg"], "pct": t["pct"], "dec": t.get("dec", 2), "time": t.get("time")})
    # cash indexes, for the panel after 9:30 (futures move below them then; audit 9:45 M5). A stale index keeps its
    # level but no change, like the tiles.
    cash = []
    for tid, name in (("spx", "S&P 500"), ("ixic", "Nasdaq Comp."), ("dji", "Dow Jones"), ("rut", "Russell 2000")):
        t = tiles.get(tid)
        if t and t.get("price") is not None:
            cash.append({"n": name, "tag": "INDEX", "price": t["price"], "chg": t.get("chg"), "pct": t.get("pct"), "dec": t.get("dec", 2),
                         "time": t.get("time"), **({"staleFrom": t["staleFrom"]} if t.get("staleFrom") else {})})
    # world indexes come from the same snapshot as the tiles (which use each market's real prior close), so the Digest
    # and the dashboard can't disagree (audit F-H3: Hang Seng -0.57% here vs -0.08% on the tiles); a separate fetch only
    # when the tile is missing
    def world_row(tid, sym, name, tag):
        t = tiles.get(tid)
        if t and t.get("price") is not None:
            return {"n": name, "tag": tag, "sym": sym, "price": t["price"], "chg": t["chg"], "pct": t["pct"], "dec": t.get("dec", 2), "time": t.get("time")}
        return quote(sym, name, tag)
    world = [x for x in (world_row("sx5e", "^STOXX50E", "Euro Stoxx 50", "EUROPE"), world_row("ftse", "^FTSE", "FTSE 100", "UK"),
                         world_row("n225", "^N225", "Nikkei 225", "JAPAN"), world_row("hsi", "^HSI", "Hang Seng", "HK")) if x]
    # pre-market / after-hours moves for the 100 largest S&P 500 companies by market cap (screener file)
    scr = read("screener.json", {}) or {}
    sd = scr.get("d") or {}
    sp5 = set((members() or {}).get("sp500") or [])
    big100 = []
    if sd.get("sym") and sd.get("mcap"):
        big100 = [sym for sym, cap in sorted(zip(sd["sym"], sd["mcap"]), key=lambda x: -(x[1] or 0)) if sym in sp5][:100]
    ext = attempt("extended-hours movers", ext_movers, big100, (members() or {}).get("names") or {}, default=None) if big100 else None
    # key levels: latest price (the live one during a session, else the close) vs 50- and 200-day averages and the 52-week range
    levels = []
    for sym, name in (("^GSPC", "S&P 500"), ("^IXIC", "Nasdaq Comp."), ("^RUT", "Russell 2000"), ("^DJI", "Dow Jones")):
        ch = attempt(f"levels {sym}", mk.chart, sym, "1y", "1d")
        if not ch or len(ch["c"]) < 60:
            continue
        c = ch["c"]
        px = c[-1]
        ma = lambda n: sum(c[-n:]) / n if len(c) >= n else None  # noqa: E731
        levels.append({"n": name, "price": r(px, 2), "ma50": r(ma(50), 2), "ma200": r(ma(200), 2), "hi52": r(max(c), 2), "lo52": r(min(c), 2),
                       "vs50": r((px / ma(50) - 1) * 100, 2) if ma(50) else None, "vs200": r((px / ma(200) - 1) * 100, 2) if ma(200) else None,
                       "offHigh": r((px / max(c) - 1) * 100, 2)})
    # economic calendar, New York dates: today's releases and the next seven days
    cal = macro_.get("calendar", [])
    end = ds(clock["today"] + timedelta(days=7))
    cal_today = [c for c in cal if c["date"] == nyday]
    cal_week = [c for c in cal if nyday < c["date"] <= end]
    # earnings today that haven't reported yet (a company leaves once its report time has passed), plus reports from the
    # last three sessions (so Monday still shows last week's late reporters)
    todays = [e for e in earn.get("upcoming", []) + earn.get("pending", []) if e.get("date") == nyday and e.get("eps") is None and not e.get("dateEst")]
    todays.sort(key=lambda e: -(e.get("mcap") or 0))
    ups = [e for e in todays if not report_passed(e, now_ny)]
    since = ds(prev_trading_day(prev_trading_day(clock["session"])))
    rec = sorted([e for e in earn.get("recent", []) if (e.get("date") or "") >= since], key=lambda e: -(e.get("mcap") or 0))
    keep = ("sym", "name", "date", "when", "mcap", "est", "eps", "surprisePct", "move", "moveLive", "beat", "result", "sector")
    # result is scored here too, so an earnings.json written before the beat / in-line / miss split still reads right
    trim = lambda e: {**{k: e.get(k) for k in keep}, "result": e.get("result") or eps_result(e),  # noqa: E731
                      **({"status": "pending"} if e.get("eps") is None and report_passed(e, now_ny) else {})}
    # headlines from the last 24 hours, notable first
    cutoff = (_utcnow() - timedelta(hours=24)).isoformat()
    spam = ("lost money", "who lost", "class action", "securities fraud", "law firm", "attorney", "investigation on behalf", "investors who", "lawsuit",
            "reminds investors", "deadline", "recover", "losses")
    pool = [h for h in heads.get("items", []) if (h.get("published") or "") >= cutoff and h.get("type") != "SEC filing"
            and not any(w in h["title"].lower() for w in spam) and mi.is_english(h["title"]) and not mi.is_junk(h["title"], h.get("source", "")) and digest_relevant(h)]
    # publications first (they decide what matters), then notable press releases; newest first within each
    pubs = sorted([h for h in pool if h.get("type") == "Publication"], key=lambda h: h["published"], reverse=True)
    rel = sorted([h for h in pool if h.get("type") != "Publication" and h.get("notable")], key=lambda h: h["published"], reverse=True)
    news = pubs[:6] + rel[:4]
    news.sort(key=lambda h: h["published"], reverse=True)
    # things to watch: only what is still ahead
    watch_items = _watch_items(clock, macro_, earn, ups)
    tgt = macro_.get("target")
    watch = [dict(w) for w in watch_items]
    for w in watch:
        if w["e"].startswith("FOMC") and tgt and None not in tgt:
            w["why"] = f"Fed funds target now {tgt[0]:.2f}–{tgt[-1]:.2f}%"
    # headline summary: plain statements generated from the numbers, no editorial
    top = []
    sess = session_day(tiles)
    past = bool(sess) and (clock["state"] != "open" or sess < clock["today"])
    past_day = f"{sess:%A}" if (sess and past) else ""
    es = next((f for f in futures if f["sym"] == "ES=F"), None)
    fut_ok = _futures_window(clock, es)
    spx_t, ixic_t = tiles.get("spx") or {}, tiles.get("ixic") or {}
    if fut_ok:
        top.append({"lead": f"S&P futures are {'up' if es['pct'] >= 0 else 'down'} {abs(es['pct']):.2f}% ahead of {_next_open_label(clock)}.",
                    "rest": "Nasdaq 100 futures " + next((f"{f['pct']:+.2f}%" for f in futures if f["sym"] == "NQ=F" and f["pct"] is not None), "n/a") + "."})
    if spx_t.get("pct") is not None:
        if past:
            top.append({"lead": f"On {past_day} the S&P 500 closed {'up' if spx_t['pct'] >= 0 else 'down'} {abs(spx_t['pct']):.2f}%.",
                        "rest": "Nasdaq " + (f"{ixic_t['pct']:+.2f}%" if ixic_t.get("pct") is not None else "n/a") + "."})
        else:
            top.append({"lead": f"The S&P 500 is {'up' if spx_t['pct'] >= 0 else 'down'} {abs(spx_t['pct']):.2f}%.",
                        "rest": "Nasdaq " + (f"{ixic_t['pct']:+.2f}%" if ixic_t.get("pct") is not None else "n/a") + "."})
    tn = tiles.get("tnx")
    if tn and tn.get("price") is not None:
        top.append({"lead": f"The 10-year yield {'ended' if past else 'is'} {tn['price']:.2f}%,", "rest": f"{'up' if (tn['chg'] or 0) >= 0 else 'down'} {abs((tn['chg'] or 0) * 100):.0f} bp on {past_day or 'the day'}."})
    best = max(rec, key=lambda e: abs(e.get("surprisePct") or 0), default=None)
    if best and best.get("surprisePct") is not None:
        sp = best["surprisePct"]
        top.append({"lead": f"{best['sym']} " + ("matched estimates." if sp == 0 else f"{_beat_word(sp)} by {abs(sp):.1f}% (Nasdaq basis)."),
                    "rest": f"EPS {_usd(best['eps'])} vs. {_usd(best['est'])} expected."})
    shift = None
    for g in od.get("groups", []):
        for m in g["markets"]:
            if m.get("prev") is not None and (shift is None or abs(m["pct"] - m["prev"]) > abs(shift[1]["pct"] - shift[1]["prev"])):
                shift = (g, m)
    if shift and abs(shift[1]["pct"] - shift[1]["prev"]) >= 3:
        g, m = shift
        top.append({"lead": f"Biggest odds move: {g.get('event') or g['title']} — {m['label']}.", "rest": f"{m['prev']:.0f}% → {m['pct']:.0f}% vs. the prior day."})
    if news:
        top.append({"lead": "Top headline:", "rest": news[0]["title"]})
    # ---- rule-based commentary: plain-English reads generated from the numbers (no AI, no cost) ----
    reads = _indicator_reads(macro_.get("latest", []))
    auto_earn = {}
    for e in rec:
        sp, mv = e.get("surprisePct"), e.get("move")
        if sp is None or mv is None:
            continue
        size = "a large" if abs(sp) >= 5 else "a notable" if abs(sp) >= 2 else "a small"  # Street sizing: 5%+ is large (audit 9:45 H5)
        if e.get("moveLive") and clock["state"] == "open":
            # the reaction day is today and still trading: report the move so far, no verdict on it (audit 9:45 C3)
            eps_bit = "EPS matched the estimate" if sp == 0 else f"{'Beat' if sp > 0 else 'Missed'} by {abs(sp):.1f}% (Nasdaq basis)"
            txt = f"{eps_bit}; the stock is {mv:+.1f}% so far today (as of {now_ny:%-I:%M %p} ET). The reaction isn't settled until the close."
        elif sp == 0:
            txt = f"EPS matched the estimate; the stock {'rose' if mv > 0 else 'fell'} {abs(mv):.1f}%, so the outlook and the details did the talking."
        elif sp > 0 and mv < -1:
            txt = f"Beat by {sp:.1f}% (Nasdaq basis) but the stock fell {abs(mv):.1f}%: expectations were high, or guidance and the mix of results disappointed."
        elif sp > 0 and mv > 1:
            txt = f"{size.capitalize()} beat ({sp:+.1f}%, Nasdaq basis), followed by {_a(mv)} {mv:.1f}% gain."
        elif sp < 0 and mv > 1:
            txt = f"Missed by {abs(sp):.1f}% (Nasdaq basis) yet rose {mv:.1f}%: the bar was low or the outlook helped."
        elif sp < 0 and mv < -1:
            txt = f"{size.capitalize()} miss ({sp:+.1f}%, Nasdaq basis), followed by {_a(mv)} {abs(mv):.1f}% drop."
        else:
            txt = f"{'Beat' if sp > 0 else 'Missed'} by {abs(sp):.1f}% (Nasdaq basis); the stock barely moved ({mv:+.1f}%)."
        auto_earn[e["sym"]] = txt
    tone_bits = []
    if fut_ok:
        p = es["pct"]
        # same 0.15% line as the lede, so the two never disagree about whether futures are up
        tone_bits.append("S&P futures are " + ("sharply lower" if p <= -1 else "lower" if p < -0.15 else "sharply higher" if p >= 1 else "higher" if p > 0.15 else "little changed") + f" ({p:+.2f}%)")
    vx = tiles.get("vix")
    if vx and vx.get("pct") is not None:
        tone_bits.append(f"the VIX {'ended at' if past else 'is'} {vx['price']:.1f} ({vx['pct']:+.1f}%), {vix_read(vx['price'], vx['pct'])}")
    if tn and tn.get("chg") is not None:
        tone_bits.append(f"the 10-year yield {'ended' if past else 'is'} {tn['price']:.2f}% ({_bp(tn['chg'] * 100)})")
    br2 = dash.get("breadth")
    if br2 and br2.get("n"):
        tone_bits.append(f"{br2['adv']} of {br2['n']} S&P 500 stocks " + (f"rose on {past_day}" if past_day else "are up"))
    # a sector with no change yet is skipped, so one missing value can't stop the Digest from being written
    secs = sorted((x for x in dash.get("sectors", []) if isinstance(x.get("pct"), (int, float)) and x.get("name")), key=lambda x: x["pct"])
    if len(secs) >= 2:
        tone_bits.append(f"{secs[-1]['name']} {'led' if past_day else 'leads'} ({secs[-1]['pct']:+.1f}%) and {secs[0]['name']} {'lagged' if past_day else 'lags'} ({secs[0]['pct']:+.1f}%)")
    lvl_reads = [{"n": l["n"], "read": _trend_read(l)} for l in levels if l.get("vs50") is not None and l.get("vs200") is not None]
    tone_bits = [b for b in tone_bits if not claim_problems(b, day_numbers(tiles, es if fut_ok else None, tn), secs)]
    auto = {"tone": ("; ".join(tone_bits)[0].upper() + "; ".join(tone_bits)[1:] + ".") if tone_bits else "", "reads": reads, "earnings": auto_earn, "levels": lvl_reads}
    auto["story"] = attempt("auto story", _auto_story, day, tiles, dash, futures, levels, macro_, ups, rec, watch_items, heads, od, reads, auto_earn, es, tn, clock, stale_idx, default=None)
    write("digest.json", {"auto": auto, "updated": now_iso(), "date": day, "session": ds(sess) if sess else None, "past": past,
                          "market": clock["state"], "holiday": clock["holiday"], "earlyClose": clock["earlyClose"],
                          "top": top, "futures": futures, "cash": cash, "ext": ext, "macro": macro_rows, "world": world,
                          "levels": levels, "calToday": cal_today, "calWeek": cal_week[:14], "latest": macro_.get("latest", [])[:8],
                          "reportingToday": [trim(e) for e in todays[:14]], "reported": [trim(e) for e in rec[:10]], "reportedSince": since, "earnFeed": earn.get("feed"),
                          "news": news, "watch": watch, "breadth": dash.get("breadth"), "odds": od.get("groups", []),
                          "staleIndexes": stale_idx})


SCREENER_MIN_ROWS = 500
# Companies that moved their listing to a new SEC registrant (holding-company reorganizations). The new CIK has only
# the filings since the move, so last fiscal year's figures are read from the old one until the new one files a 10-K.
PREDECESSOR_CIK = sec.PREDECESSOR_CIK


def screener_basis(rows, groups, units):
    """Market value for every screener row, in place, from the settled share counts (pipeline/share_units.py). Sets
    row["sh"] (every share class, in the units the ticker trades in), row["mcap"] ($M) and row["capK"]: "" the SEC count
    as filed, "adj" converted for a receipt or a later split, "all" several listed classes, "est" an estimate (average
    shares, or Nasdaq's figure), "u" no trustworthy count (left blank), "x" an impossible figure (left blank).
    Returns {sym: factor} that reported per-share figures are multiplied by to match the traded price (None: unknown)."""
    from .src_screen import CAP_CEILING
    factor = {}
    by = {x["sym"]: x for x in rows}
    for x in rows:
        u = units.get(x["sym"]) or {}
        x["sh"], x["mcap"], x["capK"] = None, None, "u"
        if not u.get("all"):
            factor[x["sym"]] = None
            continue
        x["sh"] = u["all"]
        x["mcap"] = x["px"] * u["all"] / 1e6 if x["px"] else None
        since = su.factor(u["splits"], u["date"], u["today"])
        x["capK"] = "est" if u["est"] else "adj" if u["ratio"] != 1 or since != 1 else ""
        # last year's per-share figures: times the receipt ratio, divided by splits since that year's report (~75 days after it)
        fy = f"{int(u['today'][:4])}-03-15"
        factor[x["sym"]] = u["ratio"] / su.factor(u["splits"], fy, u["today"])
    for cik, syms in groups.items():  # several listed classes: each class at its own price, one value for the company
        members = [by[s] for s in syms if s in by and by[s].get("mcap")]
        if len(members) < 2:
            continue
        own = {m["sym"]: (units.get(m["sym"]) or {}).get("own") for m in members}
        lead = max(members, key=lambda m: own[m["sym"]] or 0)
        cap = lead["mcap"] + sum((m["px"] - lead["px"]) * own[m["sym"]] / 1e6 for m in members if own[m["sym"]] and 0.5 < m["px"] / lead["px"] < 2)
        for m in members:
            m["mcap"], m["sh"], m["capK"] = cap, cap * 1e6 / m["px"], "all"
    for x in rows:
        if x.get("mcap") and x["mcap"] * 1e6 > CAP_CEILING:
            x["mcap"], x["capK"] = None, "x"
    return factor


_PRODUCT = re.compile(r"\b(ETFs?|ETNs?|Trust II|Funds?|ProShares|iShares|SPDR|Physical Gold|Physical Silver|Notes? due)\b", re.I)


def _not_a_company(sym, name, exch, live_caps):
    """An exchange-traded product rather than an operating company: its name says so, or Nasdaq's stock list
    (which leaves out ETFs, ETNs and trusts) does not carry a listed symbol. The list check runs only when Nasdaq
    returned a full list, and never for OTC names (Nasdaq's list has no OTC stocks)."""
    if _PRODUCT.search(name or ""):
        return True
    return len(live_caps) >= 3000 and sym not in live_caps and exch.upper() not in ("OTC", "")


def screener():
    """Stock screener table: price history for every listed stock with 13F coverage plus the S&P 1,500, joined to SEC fundamentals."""
    import glob as _glob
    import os as _os
    from . import src_screen as sc
    from .net import DATA
    today = _ct_now().date()
    mem = read("members.json", {}) or {}
    t = read("tickers.json", {}) or {}
    cols = t.get("fields") or ["sym", "name", "cik", "exch"]
    info = {row[cols.index("sym")]: row for row in t.get("t", [])}
    sp = {"sp500": set(mem.get("sp500", [])), "sp400": set(mem.get("sp400", [])), "sp600": set(mem.get("sp600", []))}
    owned = {_os.path.basename(f)[:-5] for f in _glob.glob(str(DATA / "ownership" / "*.json")) if not f.endswith("index.json")}
    universe = sorted((owned | sp["sp500"] | sp["sp400"] | sp["sp600"]) & set(info))
    hist, spark_fail = sc.spark_year(universe)
    no_prior = sc.fill_prior_close(hist, lambda syms: attempt("prior closes missing from daily history (spark)", mk.spark, syms, default={}) or {})
    failures = []
    fund = attempt("sec frames", sc.fundamentals, today, failures, default={}) or {}
    if not fund:
        failures.append("SEC frames returned nothing: no fundamentals, only price columns")

    def g(key, sub, cik):
        v = (fund.get(key) or {}).get(sub, {}).get(cik)
        if v is None and sub in ("a", "a0", "v") and cik in PREDECESSOR_CIK:
            v = (fund.get(key) or {}).get(sub, {}).get(PREDECESSOR_CIK[cik])
        return v

    def of_year(key, cik):  # a new holding company's year comes from the company it replaced, like its figures (Exxon, Sysco)
        have = fund.get(key) or {}
        return have.get(cik, have.get(PREDECESSOR_CIK.get(cik)))
    earn = read("earnings.json", {}) or {}
    ecache = read("earnings_cache.json", {}) or {}
    nxt = {}
    for d, rows in sorted((ecache.get("days") or {}).items()):
        if d >= today.isoformat():
            for e in rows:
                nxt.setdefault(e["sym"], d)
    for e in earn.get("upcoming", []):
        if not e.get("dateEst"):
            nxt.setdefault(e["sym"], e["date"])
    # Nasdaq market caps, used only to catch share counts in the wrong unit (ADRs). Today's screener file when it
    # loads, else the caps saved with the earnings calendar, priced at that day's close.
    refs = {}
    for s, (cap, d) in sc.earnings_caps(ecache, earn, today.isoformat()).items():
        h = hist.get(s)
        px_then = None
        if h and d <= today.isoformat():
            px_then = next((c for c, ts in zip(reversed(h[0]), reversed(h[1])) if ts and datetime.fromtimestamp(ts, timezone.utc).date().isoformat() <= d), None)
        refs[s] = (cap, d, px_then)
    live_caps = attempt("Nasdaq stock screener (market caps)", sc.nasdaq_caps, default={}) or {}
    for s, (cap, px) in live_caps.items():
        refs[s] = (cap, today.isoformat(), px)
    index_ciks = {int(info[s][cols.index("cik")]) for s in sp["sp500"] | sp["sp400"] | sp["sp600"] if s in info and info[s][cols.index("cik")]}
    # the tracked names: the quote page's own trailing EPS, so the two pages show the same P/E
    quote_eps = {}
    for s in UNIVERSE:
        q = read(f"quotes/{s}.json", None) or {}
        st = q.get("stats") or {}
        if st.get("epsTTM") and st["epsTTM"] > 0:
            quote_eps[s] = st["epsTTM"]
    # the settled share counts, for every ticker with an ownership page or a screener row, then the ownership pages'
    # percentages on the same counts. Largest index members first, in case the evidence has to be read over several nights.
    ciks = {s: int(info[s][cols.index("cik")]) for s in universe if info[s][cols.index("cik")]}
    first = sorted(sp["sp500"]) + sorted(sp["sp400"]) + sorted(sp["sp600"])
    units = share_counts.units_for(ciks, first=first, hints=facts.split_hints(hist, read("screener.json", None)), refs=refs,
                                   prices={s: h[0][-1] for s, h in hist.items() if h[0]})
    share_counts.refresh_pages(units)
    rows, extra = [], {}
    for sym in universe:
        if sym not in hist:
            continue
        row = info[sym]
        cik = int(row[cols.index("cik")]) if row[cols.index("cik")] else None
        pf = sc.price_features(*hist[sym])
        if sym in no_prior:
            pf["d1"] = None
        own = read(f"ownership/{sym}.json", None) if sym in owned else None
        idx = (1 if sym in sp["sp500"] else 0) | (2 if sym in sp["sp400"] else 0) | (4 if sym in sp["sp600"] else 0)
        f = {k: g(k, "a", cik) for k in ("rev", "ni", "eps", "gp", "op", "ocf", "capex", "dps")} if cik else {}
        rev0, ni0, eps0 = (g("rev", "a0", cik), g("ni", "a0", cik), g("eps", "a0", cik)) if cik else (None, None, None)
        qr, qr0 = (g("rev", "q", cik), g("rev", "q0", cik)) if cik else (None, None)
        bs = {k: g(k, "v", cik) for k in ("assets", "liab", "equity", "cash", "shares")} if cik else {}
        gaap = any(v is not None for v in list(f.values()) + [bs.get(k) for k in ("assets", "liab", "equity", "cash")])
        has_fund = gaap or bs.get("shares") is not None
        if not has_fund and not idx:
            continue  # ETFs, funds and trusts carry no company financials in the SEC data
        if not idx and not live_caps and "-" not in sym and cik in index_ciks:
            continue  # Nasdaq's list is down, so an ETN filed under a bank's SEC number (AMJB, JPMorgan) can't be told apart: leave it out
        if not idx and _not_a_company(sym, row[cols.index("name")] or "", row[cols.index("exch")] or "", live_caps):
            continue  # ETNs, ETFs and commodity trusts: some file 10-Ks, and an issuer's ETN shares the issuer's SEC number
        nm = mem.get("names", {}).get(sym) or row[cols.index("name")] or ""
        rows.append({"sym": sym, "cik": cik, "name": sc.clean_name(nm), "exch": row[cols.index("exch")] or "",
                     "sector": mem.get("sectors", {}).get(sym) or "", "idx": idx, **pf, "sh": None, "mcap": None})
        extra[sym] = (f, rev0, ni0, eps0, qr, qr0, bs, own, gaap)
    by_cik = defaultdict(list)
    for x in rows:
        if x["cik"]:
            by_cik[x["cik"]].append(x["sym"])
    # listed share classes of one company (GOOG/GOOGL, BRK-A/BRK-B, FOX/FOXA); warrants, units, rights and preferreds are not classes
    other = __import__("re").compile(r"-(P|W|U|R)[A-Z]*$|^[A-Z]{4,}(W|WS|U|R)$")
    groups = {c: v for c, v in ((c, [s for s in v if not other.search(s) or len(v) == 1]) for c, v in by_cik.items()) if len(v) > 1}
    factor = screener_basis(rows, groups, units)
    out_rows = []
    # trailing EPS can reach back to the fourth quarter before last while annual reports are still arriving
    split_from = f"{today.year - (2 if today.month <= sc.ANNUAL_SEASON else 1)}-09-30"
    pos = lambda x: x if (x is not None and x > 0) else None  # noqa: E731
    pct = lambda a, b: r(a / b * 100, 1) if (a is not None and b not in (None, 0)) else None  # noqa: E731
    for x in rows:
        sym, px, mcap = x["sym"], x["px"], x["mcap"]
        f, rev0, ni0, eps0, qr, qr0, bs, own, _ = extra[sym]
        frame_year = of_year("period", x["cik"])
        k = factor.get(sym)
        if x["capK"] in ("u", "x") or k is None:
            eps, dps = None, None  # per-share figures are on an unknown basis
        else:
            eps = f.get("eps") * k if (k and f.get("eps") is not None) else f.get("eps")
            dps = f.get("dps") * k if (k and f.get("dps") is not None) else f.get("dps")
        ttm = ((fund.get("ttm") or {}).get(x["cik"]) if x["cik"] else None)
        eps_t = ((fund.get("epsTtm") or {}).get(x["cik"]) if x["cik"] else None)
        if eps_t is not None and k:
            eps_t *= k
        if x["sym"] in quote_eps and px:
            pe = px / quote_eps[x["sym"]]  # the quote page's own trailing EPS, so the two pages never disagree
        elif eps_t and eps_t > 0 and px and x["capK"] not in ("u", "x") and k == 1 and su.factor((units.get(sym) or {}).get("splits") or [], split_from, today.isoformat()) == 1:
            pe = px / eps_t  # price over trailing diluted EPS: the Street's convention and the quote pages' (audit 9:45 H6)
        elif mcap and ttm and ttm > 0 and x["capK"] not in ("u", "x"):
            pe = mcap / (ttm / 1e6)  # trailing 12 months, whole-company value over whole-company earnings (any share class)
        else:
            pe = px / eps if eps and eps > 0 and px else None
        fcf = (f.get("ocf") - f.get("capex")) if (f.get("ocf") is not None and f.get("capex") is not None) else None
        tr = ((own or {}).get("trend") or [{}])[-1] if own else {}
        tl = (own or {}).get("tiles") or {}
        out = {k2: x[k2] for k2 in ("sym", "name", "exch", "sector", "idx", "px", "d1", "m1", "m3", "m6", "y1", "ytd", "offHi", "aboveLo", "v50", "v200", "rsi")}
        out.update({
            "fyEnd": of_year("fyEnd", x["cik"]), "frameYear": frame_year, "sh": r(x["sh"], 0) if x.get("sh") else None, "mcap": r(mcap, 0), "capK": x["capK"], "rev": r(f["rev"] / 1e6, 0) if f.get("rev") is not None else None,
            "revG": pct(f.get("rev") - rev0, abs(rev0)) if f.get("rev") is not None and rev0 else None,
            "qRevG": pct(qr - qr0, abs(qr0)) if qr is not None and qr0 else None,
            "gm": (lambda v: v if v is not None and -100 <= v <= 100 else None)(pct(f.get("gp"), f.get("rev")) if f.get("rev") and f.get("rev") > 0 else None),
            "om": pct(f.get("op"), f.get("rev")) if f.get("rev") and f.get("rev") > 0 else None,
            "nm": pct(f.get("ni"), f.get("rev")) if f.get("rev") and f.get("rev") > 0 else None,
            "roe": (lambda v: v if v is not None and abs(v) <= 300 else None)(pct(f.get("ni"), bs.get("equity")) if bs.get("equity") and bs["equity"] > 0 else None),
            "roa": pct(f.get("ni"), bs.get("assets")) if bs.get("assets") else None,
            "eps": r(eps, 2), "epsG": pct(f.get("eps") - eps0, abs(eps0)) if f.get("eps") is not None and eps0 else None,
            "pe": r(pe, 1),
            "ps": r(mcap / (f["rev"] / 1e6), 2) if mcap and f.get("rev") and f["rev"] > 0 else None,
            "pb": r(mcap / (bs["equity"] / 1e6), 2) if mcap and bs.get("equity") and bs["equity"] > 0 else None,
            "fcf": r(fcf / 1e6, 0) if fcf is not None else None,
            "fcfY": r(fcf / 1e6 / mcap * 100, 2) if fcf is not None and mcap else None,
            "divY": (lambda v: v if v is not None and v <= 25 else None)(r(dps / px * 100, 2) if dps is not None and px and dps >= 0 else None),
            "debtEq": r(bs["liab"] / bs["equity"], 2) if bs.get("liab") is not None and bs.get("equity") and bs["equity"] > 0 else None,
            "cash": r(bs["cash"] / 1e6, 0) if bs.get("cash") is not None else None,
            # 13F totals over 100% (shares on loan reported by both sides, double-counted managers) aren't a real share
            "inst": tr.get("inst") if tr.get("inst") is None or tr.get("inst") <= 100 else None, "holders": tr.get("holders"), "instChg": tl.get("instChg"),
            "earnDays": (date.fromisoformat(nxt[sym]) - today).days if sym in nxt else None})
        out_rows.append(out)
    rows = out_rows
    if len(rows) < SCREENER_MIN_ROWS:
        raise RuntimeError(f"screener built only {len(rows)} rows; refusing to overwrite the last good file")
    # the day of the closing prices the table uses (most common last bar), so the page can say "Nov 27 close"
    last_days = Counter(datetime.fromtimestamp(h[1][-1], timezone.utc).date().isoformat() for h in hist.values() if h[1] and h[1][-1])
    px_date = last_days.most_common(1)[0][0] if last_days else None
    caps = Counter(x["capK"] for x in rows)
    record("screener market-cap basis", True, n=len(rows), note=", ".join(f"{k or 'plain'}={v}" for k, v in sorted(caps.items())))
    keys = [k for k in rows[0]]
    table = {k: [row.get(k) for row in rows] for k in keys}
    fill = {k: sum(1 for v in table[k] if v not in (None, "")) for k in keys}
    screen = {"updated": now_iso(), "asOf": today.isoformat(), "pxDate": px_date, "n": len(rows), "cols": keys, "d": table, "fill": fill,
                            "fy": today.year - 1, "ql": (fund.get("rev") or {}).get("ql"), "sparkBatchFails": spark_fail,
                            "nasdaqCaps": bool(live_caps), "capBasis": dict(caps), "capCeiling": sc.CAP_CEILING,
                            "failures": failures[:40], "universe": {"owned": len(owned), "sp1500": len(sp["sp500"] | sp["sp400"] | sp["sp600"]), "priced": len(hist)}}
    write("screener.json", screen)
    write("screener-preview.json", sc.preview(screen))
    behind = quotes_behind(table)
    if behind:  # publish them with the table they now agree with, not a day later
        attempt("quote pages matched to the screener", quotes, mem, earn.get("upcoming") or [], behind)
    return rows


def notes():
    """Monthly data notes (first week of each month): findings computed from the site's own data files."""
    from . import notes as _notes
    n = _notes.main()
    if n is False:
        raise RuntimeError("the notes index names a month whose file is missing")
    record("data notes", True, note=(n or {}).get("month") if isinstance(n, dict) else "no note due")


def _macro_target(raw, last):
    if "DFEDTARL" not in raw:
        return {"target": None}
    lo, hi, asof = fed_target(last("DFEDTARL")[1], last("DFEDTARU")[1], last("DFEDTARU")[0])
    return {"target": [lo, hi], "targetAsOf": asof}


def fed_target(lo, hi, asof):
    """Current fed funds target range. FRED's DFEDTARL/DFEDTARU lag a decision by a day or more, so the newest FOMC
    decision in fed.json wins when it is at least as new as FRED's last reading. Returns (lo, hi, as-of date)."""
    meets = [m for m in (read("fed.json", {}) or {}).get("meetings") or [] if (m.get("decision") or {}).get("range")]
    m = max(meets, key=lambda x: x["date"], default=None)
    if m and (asof is None or m["date"] >= asof):
        return m["decision"]["range"][0], m["decision"]["range"][1], m["date"]
    return lo, hi, asof


def _target_text(lo, hi):
    return f"Target {lo:.2f}–{hi:.2f}%"


def fed():
    """Fed Day Redline: FOMC statements, their word-level changes and the market reaction (pipeline/fed.py).
    A new decision also updates the target range in macro.json right away (the dashboard, Fed and Macro pages read it),
    instead of waiting a day for FRED."""
    from . import fed as _fed
    out = _fed.job_fed()
    mac = read("macro.json")
    if mac and mac.get("target"):
        lo, hi, asof = fed_target(mac["target"][0], mac["target"][1], mac.get("targetAsOf"))
        if [lo, hi] != mac["target"]:
            mac["target"], mac["targetAsOf"] = [lo, hi], asof
            for t in mac.get("tiles") or []:
                if t.get("id") == "DFF":
                    t["period"] = _target_text(lo, hi)
            write("macro.json", mac)
    return out
