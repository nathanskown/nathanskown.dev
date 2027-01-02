"""Publishing gate for the data files the site reads.

Runs in the data workflows after a job writes its files and before they are committed. Every changed file under
data/ is checked; a file that fails a hard check is put back to its last committed version, so visitors keep the
last good numbers instead of bad ones. Results go to data/validation.json, which the status page shows.

    python tools/validate_data.py            # check the staged/changed files, revert failures, write the log
    python tools/validate_data.py --all      # check every known file (no reverts), for a local audit

Exit code is 0 even when files were held back: a bad source should never stop the rest of the site updating.
A non-zero exit means this script itself crashed; the workflows then publish nothing from that run (fail closed).
"""
import json
from functools import lru_cache
import math
import re
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))   # so the macro check can read the release schedule in pipeline/jobs.py
DATA = ROOT / "data"


def finite(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


class Checks:
    def __init__(self):
        self.fails, self.n = [], 0

    def ok(self, cond, msg):
        self.n += 1
        if not cond:
            self.fails.append(msg)


# ---------------------------------------------------------------- finance
RANGES = {  # tile id -> (low, high, max one-day % move) for prices that would mean a broken feed if outside
    "spx": (1000, 30000, 15), "ixic": (3000, 100000, 15), "dji": (10000, 200000, 15), "rut": (500, 10000, 20),
    "vix": (5, 150, 120), "tnx": (0, 15, 40), "dxy": (60, 160, 6), "wti": (5, 300, 40), "gold": (500, 20000, 15),
    "btc": (1000, 2000000, 40),
}


def dashboard(d, c):
    tiles = d.get("tiles") or []
    c.ok(len(tiles) >= 6, f"only {len(tiles)} market tiles")
    for t in tiles:
        p = t.get("price")
        c.ok(p is None or finite(p), f"{t.get('id')} price is not a number")
        if t.get("id") in RANGES and finite(p):
            lo, hi, mv = RANGES[t["id"]]
            c.ok(lo <= p <= hi, f"{t['id']} price {p} outside {lo}-{hi}")
            if finite(t.get("pct")):
                c.ok(abs(t["pct"]) <= mv, f"{t['id']} moved {t['pct']}% in a day")
                c.ok(finite(t.get("prev")) and abs((p / t["prev"] - 1) * 100 - t["pct"]) < 0.02, f"{t['id']} move does not match its price and prior close")
        # a quote older than its own chart is a rolled-back price (seen Dec 22, 2026)
        if finite(p) and t.get("time") and t.get("t"):
            c.ok(t["t"][-1] <= t["time"] + 1800, f"{t.get('id')} price is older than its own chart")
    b = d.get("breadth") or {}
    if b.get("n"):
        c.ok(b.get("adv", 0) + b.get("dec", 0) <= b["n"], "breadth adds up to more than the index")
    for s in d.get("sectors") or []:
        c.ok(finite(s.get("pct")) and abs(s["pct"]) < 20, f"sector {s.get('name')} move {s.get('pct')}")


SEC_DOC = "https://www.sec.gov/Archives/edgar/data/"


def sec_links(rows, c, what):
    """Press-release links must point at an SEC filing document, never anywhere else."""
    for x in rows or []:
        u = x.get("release")
        c.ok(u is None or (isinstance(u, str) and u.startswith(SEC_DOC)), f"{what} press-release link {u!r} is not an SEC filing")


@lru_cache(maxsize=1)
def _screen_units():
    path = DATA / "finance/screener.json"
    if not path.exists():
        return {}
    table = json.loads(path.read_text()).get("d", {})
    return {s: cap * 1e6 / px for s, cap, px in zip(table.get("sym", []), table.get("mcap", []),
            table.get("px", [])) if finite(cap) and finite(px) and px > 0 and cap > 0}


def quote(d, c):
    count_record(d.get("basis"), c, f"{d.get('sym')} quote")
    sec_links(d.get("eightK"), c, f"{d.get('sym')} 8-K")
    q = d.get("quote") or {}
    c.ok(d.get("sym"), "quote file has no symbol")
    if q:
        c.ok(finite(q.get("price")) and q["price"] > 0, f"{d.get('sym')} price {q.get('price')}")
    st = d.get("stats") or {}
    if finite(st.get("mcap")) and finite(q.get("price")) and q["price"] > 0:
        shares = _screen_units().get(d.get("sym"))
        if shares:
            expected = shares * q["price"]
            c.ok(abs(st["mcap"] - expected) <= max(1e6, expected * .03),
                 f"{d.get('sym')} market cap disagrees with screener after adjusting for price")
    if finite(st.get("hi52")) and finite(st.get("lo52")):
        c.ok(st["hi52"] >= st["lo52"], f"{d.get('sym')} 52-week high below low")


def macro(d, c):
    c.ok(len(d.get("latest") or []) >= 3, "fewer than 3 macro releases")
    for t in d.get("tiles") or []:
        v = str(t.get("value", "")).replace("%", "").replace("+", "").replace(",", "").replace("K", "").replace("$", "").replace("−", "-").strip()
        try:
            x = float(v)
        except ValueError:
            x = None
        c.ok(v in ("", "—") or (x is not None and math.isfinite(x)), f"macro tile {t.get('id')} reads {t.get('value')!r}")
        if t.get("id") == "UNRATE" and x is not None:
            c.ok(0 < x < 30, f"unemployment rate {x}%")
    for e in d.get("calendar") or []:  # every calendar entry needs a real date and time
        c.ok(bool(re.match(r"^\d{4}-\d{2}-\d{2}$", str(e.get("date") or ""))) and bool(e.get("at")) and bool(e.get("name")),
             f"calendar entry {e!r:.80}")
    try:
        from pipeline.jobs import official_releases
        made = datetime.fromisoformat(str(d.get("updated")).replace("Z", "+00:00")).date()
    except (ImportError, ValueError):
        made = None
    if made:  # the jobs report, CPI and the other scheduled releases of the next two weeks are all listed
        have = [(e.get("name"), str(e.get("date"))) for e in d.get("calendar") or []]
        for s in official_releases(made + timedelta(days=1), made + timedelta(days=14)):
            c.ok(any(n == s["name"] and abs((date.fromisoformat(x) - date.fromisoformat(s["date"])).days) <= 10 for n, x in have),
                 f"calendar is missing {s['name']} ({s['date']})")
    for r_ in d.get("releasedToday") or []:
        c.ok(r_.get("landed") in (True, False, None) and r_.get("series"), f"releasedToday entry {r_!r:.80}")


def headlines(d, c):
    items = d.get("items") or []
    c.ok(len(items) >= 20, f"only {len(items)} headlines")
    c.ok(all(i.get("title") and i.get("link") for i in items[:50]), "headline without a title or link")


def earnings(d, c):
    sec_links(d.get("recent"), c, "earnings")
    sc = d.get("score") or {}
    for k in ("beatPct",):
        v = sc.get(k)
        c.ok(v is None or (finite(v) and 0 <= v <= 100), f"earnings {k} = {v}")
    pr = d.get("progress") or {}
    if finite(pr.get("reported")) and finite(pr.get("total")):
        c.ok(pr["reported"] <= pr["total"], "more S&P 500 reports than companies")
    bars = d.get("bars")
    if bars is not None:   # one row per scored report, in date order, that adds up to the scorecard
        got = [b[2] for b in bars]
        c.ok(len(bars) == (sc.get("n") or 0) and got.count("beat") == sc.get("beats") and got.count("miss") == sc.get("misses"), "earnings bars do not match the scorecard")
        c.ok([b[3] for b in bars] == sorted(b[3] for b in bars), "earnings bars are out of date order")
        c.ok(all(b[1] is None or finite(b[1]) for b in bars), "earnings bar with a bad surprise")


def digest(d, c):
    c.ok(bool(d.get("date")), "digest has no date")
    c.ok(bool((d.get("auto") or {}).get("story")), "digest has no auto-written story")
    # an index that hasn't traded this session must not be quoted as today's move (audit 9:45 C1)
    names = {"ixic": "Nasdaq", "dji": "Dow", "rut": "Russell 2000"}
    st = (d.get("auto") or {}).get("story") or {}
    mk = st.get("market") if isinstance(st.get("market"), dict) else {}
    parts = [st.get("headline") or "", st.get("lede") or ""]
    parts += [(p.get("lead") or "") + " " + (p.get("body") or "") for p in mk.get("points") or [] if isinstance(p, dict)]
    parts += [(w.get("h") or "") for w in st.get("wild") or [] if isinstance(w, dict)]
    txt = " ".join(parts)
    if not d.get("past"):
        for k in d.get("staleIndexes") or []:
            n = names.get(k)
            c.ok(not n or not re.search(re.escape(n) + r"\s*\(?[+-]\d", txt), f"digest quotes a stale {n} move as today's")


def changes(d, c):
    items = d.get("items") or []
    c.ok(0 < len(items) <= 50, f"changes.json has {len(items)} entries")
    c.ok(all(isinstance(x, dict) and x.get("msg") and str(x.get("at", ""))[:2] == "20" for x in items), "a change is missing its date or message")


# ---------------------------------------------------------------- sports
def model(d, c):
    teams = d.get("teams") or {}
    c.ok(len(teams) >= 20, f"model has {len(teams)} teams")
    c.ok(finite(d.get("sigma")) and d["sigma"] > 0, "model sigma missing")
    c.ok(finite(d.get("hfa")) and abs(d["hfa"]) < 10, f"home edge {d.get('hfa')}")
    bad = [t for t, r in teams.items() if not finite(r.get("rating"))]
    c.ok(not bad, f"{len(bad)} teams without a numeric rating")
    sig = d.get("sigma") or 1
    wild = [t for t, r in teams.items() if finite(r.get("rating")) and abs(r["rating"]) > 4 * sig]
    c.ok(not wild, f"{len(wild)} ratings more than 4 sigma from average")
    odds = d.get("odds")
    if isinstance(odds, dict) and odds:
        for t, o in odds.items():
            for k in ("playoff", "div", "conf", "title", "seed1"):
                if k in o:
                    c.ok(0 <= o[k] <= 1, f"{t} {k} probability {o[k]}")
        tot = sum(o.get("title", 0) for o in odds.values())
        c.ok(abs(tot - 1) < 0.02, f"title odds add to {tot:.3f}, not 1")


def _fresh(c, ts, label, max_days=7):
    """The file's own timestamp must parse, not be in the future, and not be older than max_days."""
    try:
        t = datetime.fromisoformat(str(ts))
        if t.tzinfo is None:
            t = t.replace(tzinfo=timezone.utc)
    except ValueError:
        c.ok(False, f"{label} timestamp {ts!r} is not a date")
        return
    age = (datetime.now(timezone.utc) - t).total_seconds() / 86400
    c.ok(age > -1, f"{label} timestamp is in the future")
    c.ok(age <= max_days, f"{label} is {age:.0f} days old")


def nba_props(d, c):
    """NBA threes-made projections (props/nba.json): chances sum to 1, projections are sane numbers."""
    pmf = d.get("pmf") or []
    c.ok(len(pmf) >= 5, "nba props: too few projection bands")
    c.ok(all(abs(sum(r) - 1) < 0.01 and min(r) >= 0 for r in pmf), "nba props: a band's chances do not sum to 1")
    e = d.get("edges") or []
    c.ok(all(e[i] <= e[i + 1] for i in range(len(e) - 1)), "nba props: band edges out of order")
    _fresh(c, d.get("updated"), "nba props", 3)
    for r in d.get("props") or []:
        c.ok(all(finite(r.get(k)) for k in ("mean", "a3", "min")) and 0 <= r["mean"] <= 12 and 0 <= r["min"] <= 48 and 0 <= r.get("band", -1) < len(pmf),
             f"nba props: bad row for {r.get('player')}")


def avail(d, c):
    """How often players listed on the injury report played, by status (track/avail.json)."""
    lgs = d.get("leagues") or {}
    c.ok(bool(lgs), "availability has no leagues")
    _fresh(c, d.get("updated"), "availability", 3)
    for lg, v in lgs.items():
        for r in v.get("status") or []:
            c.ok(isinstance(r.get("status"), str) and r["status"], f"{lg}: status label missing")
            c.ok(finite(r.get("n")) and r["n"] > 0 and finite(r.get("played")) and 0 <= r["played"] <= r["n"], f"{lg} {r.get('status')}: counts out of range")
            c.ok(finite(r.get("rate")) and 0 <= r["rate"] <= 1, f"{lg} {r.get('status')}: rate out of range")


def nhl_trend(d, c):
    """Per-team scoring and shot trends (season and last 15/10/5 games), read by the NHL team pages."""
    teams = d.get("teams") or {}
    c.ok(len(teams) >= 30, f"trend has {len(teams)} teams")
    c.ok(finite(d.get("season")), "trend season missing")
    _fresh(c, d.get("updated"), "trend")
    bad, nowin = [], []
    for t, wins in teams.items():
        if not isinstance(wins, dict) or not isinstance(wins.get("season"), dict):
            nowin.append(t)
            continue
        for w, vals in wins.items():
            if not isinstance(vals, dict) or not all(finite(v) for v in vals.values()):
                bad.append(f"{t}.{w}")
            elif vals.get("gp", 0) < 0 or any(v < 0 for k, v in vals.items() if k in ("gf", "ga", "sf", "sa")):
                bad.append(f"{t}.{w}")
    c.ok(not nowin, f"{len(nowin)} teams without a season trend: {nowin[:4]}")
    c.ok(not bad, f"{len(bad)} trend windows with non-numeric or negative values: {bad[:4]}")


def totals(d, c):
    """Over/under (game total) model for one league: its settings, upcoming game projections and backtest."""
    c.ok(isinstance(d.get("lg"), str) and d["lg"], "totals file has no league")
    c.ok(finite(d.get("season")), "totals season missing")
    _fresh(c, d.get("updated"), "totals", max_days=14)
    conf = d.get("conf") or {}
    c.ok(bool(conf) and all(finite(v) for v in conf.values()), "totals settings are missing or non-numeric")
    games = d.get("games")
    c.ok(isinstance(games, dict), "totals games is not a table")  # an empty table is fine out of season
    bad = [k for k, v in (games or {}).items() if not (isinstance(v, list) and v and all(finite(x) for x in v))]
    c.ok(not bad, f"{len(bad)} games with non-numeric projections: {bad[:3]}")
    b = d.get("backtest") or {}
    c.ok(finite(b.get("games")) and b["games"] > 0, "totals backtest has no games")
    c.ok(finite(b.get("mae")) and 0 < b["mae"] < 30, f"totals backtest error {b.get('mae')}")


def lines(d, c):
    """Sportsbook lines for the market-informed chance (pipeline/sports/lines.py): each a sane no-vig chance with its
    source and the time it was read."""
    c.ok(isinstance(d.get("source"), str) and d["source"], "lines file has no source")
    _fresh(c, d.get("updated"), "lines", max_days=14)
    games = d.get("games")
    c.ok(isinstance(games, dict), "lines games is not a table")  # an empty table is fine out of season
    bad = [k for k, v in (games or {}).items()
           if not (isinstance(v, dict) and finite(v.get("p")) and 0 < v["p"] < 1 and isinstance(v.get("t"), str)
                   and v.get("from") in ("moneyline", "spread") and (v.get("sp") is None or (finite(v["sp"]) and abs(v["sp"]) <= 60)))]
    c.ok(not bad, f"{len(bad)} lines with a missing or impossible chance, spread or time: {bad[:3]}")


def tuning(d, c):
    """Fitted adjustment settings (one league's, or a dict of leagues): whether adopted, size and significance of the gain."""
    units = [d] if "adopt" in d else [v for v in d.values() if isinstance(v, dict)]
    c.ok(bool(units), "tuning file has no results")
    for u in units:
        c.ok(isinstance(u.get("adopt"), bool), "tuning result has no adopt flag")
        c.ok(finite(u.get("gain")) and finite(u.get("z")), "tuning gain or z is not numeric")
        for k in ("beta", "gamma", "w"):
            c.ok(k not in u or finite(u[k]), f"tuning {k} is not numeric")
        c.ok(isinstance(u.get("folds", []), list), "tuning folds is not a list")


def standings(d, c):
    for g in d.get("groups") or []:
        for t in g.get("teams") or []:
            w, l, gp = t.get("w"), t.get("l"), t.get("gp")
            if all(finite(x) for x in (w, l, gp)):
                extra = sum(t.get(k) or 0 for k in ("t", "otl") if finite(t.get(k) or 0))
                c.ok(w + l + extra == gp or not gp, f"{t.get('abbr')} {w}-{l} does not add to {gp} games")


def no_betting(d, c, what):
    """Public sports files hold nothing worked out from betting prices (CLAUDE.md, Betting lines)."""
    bad = {"kalshi", "kalshiEdges", "kalshiRecord", "book", "closeMae", "maeLine", "lineMae", "marketAsOf"}

    def walk(o):
        if isinstance(o, dict):
            return bad & o.keys() or next((x for x in map(walk, o.values()) if x), None)
        return next((x for x in map(walk, o) if x), None) if isinstance(o, list) else None
    found = walk(d)
    c.ok(not found, f"{what} holds betting-derived fields: {sorted(found or [])}")


def track(d, c):
    no_betting(d, c, "track record")
    a = d.get("all") or {}
    if a.get("n"):
        c.ok(a.get("hits", 0) <= a.get("decided", a["n"]) <= a["n"], "track record counts do not tie")
        c.ok(0 <= a.get("brier", 0) <= 1, f"Brier score {a.get('brier')}")
    for lg, e in (d.get("leagues") or {}).items():
        g, st = e.get("grid"), e.get("stats") or {}
        if g is not None:   # the page draws one square per pick: the squares must be the picks that were counted
            c.ok(len(g) == st.get("n", 0) and g.count("1") == st.get("hits", 0) and len(g.replace("-", "")) == st.get("decided", 0), f"{lg} pick grid does not match its record")


def evolution(d, c):
    for lg, v in (d.get("leagues") or {}).items():
        lad = v.get("ladder") or []
        c.ok(len(lad) >= 4, f"{lg} model history has {len(lad)} steps")
        for s in lad:
            b = (s.get("pooled") or {}).get("brier")
            c.ok(finite(b) and 0.05 < b < 0.3, f"{lg} {s.get('id')} Brier {b}")
        c.ok(all(finite(r.get("launch")) and finite(r.get("current")) for r in v.get("seasons") or []), f"{lg} season series has gaps")


def fed(d, c):
    ms = d.get("meetings")
    c.ok(isinstance(ms, list) and len(ms) >= 2, "fed file has no meetings")
    dates = [m.get("date") for m in ms or []]
    c.ok(dates == sorted(dates), "fed meetings are out of order")
    for m in ms or []:
        c.ok(len(m.get("paras") or []) >= 2, f"fed {m.get('date')} statement is too short")
        r = (m.get("decision") or {}).get("range")
        c.ok(r is None or (len(r) == 2 and 0 <= r[0] <= r[1] <= 15), f"fed {m.get('date')} rate range {r}")
        if m.get("ops"):
            new = "".join(t for g, t in m["ops"] if g != "-")
            c.ok(len(new) > 200, f"fed {m.get('date')} redline is empty")


def injuries(d, c):
    c.ok(isinstance(d.get("teams"), dict), "injury file has no teams")


# ---------------------------------------------------------------- shape rules for the remaining published files
MAX_MCAP_M = 6_000_000   # screener market caps are in $ millions: nothing listed is worth $6 trillion or more


def _num_or_none(v):
    return v is None or finite(v)


def screener(d, c):
    if 'nasdaqCaps' in d:
        c.ok(isinstance(d['nasdaqCaps'], bool), 'screener: invalid Nasdaq coverage flag')
    cols, tab = d.get("cols") or [], d.get("d") or {}
    n = d.get("n")
    c.ok(finite(n) and n >= 500, f"screener has {n} rows")
    c.ok(cols and all(k in tab for k in cols), "screener columns missing from the table")
    c.ok(all(isinstance(tab.get(k), list) and len(tab[k]) == n for k in cols), "screener columns have different lengths")
    for k in cols:
        if k in ("sym", "name", "exch", "sector"):
            continue
        bad = sum(1 for v in tab.get(k) or [] if not (_num_or_none(v) or isinstance(v, str)))
        c.ok(not bad, f"screener {k}: {bad} values are not numbers")
    px = tab.get("px") or []
    c.ok(sum(1 for v in px if finite(v) and v > 0) >= 0.9 * max(len(px), 1), "screener: under 90% of rows have a price")
    c.ok(not any(finite(v) and v <= 0 for v in px), "screener has a zero or negative price")
    names = tab.get("name") or []
    etp = [s for s, nm in zip(tab.get("sym") or [], names) if re.search(r"\b(ETFs?|ETNs?|iShares|SPDR|ProShares)\b", nm or "")]
    c.ok(len(etp) <= 3, f"screener lists exchange-traded products as companies: {etp[:5]}")
    caps = [(v, s) for v, s in zip(tab.get("mcap") or [], tab.get("sym") or []) if finite(v)]
    # Traded units must reproduce the screener cap at the same quote price.
    # Multiple classes intentionally use a combined market cap.
    mismatches = [s for s, p, sh, cap, kind in zip(tab.get("sym", []), px, tab.get("sh", []),
                  tab.get("mcap", []), tab.get("capK", []))
                  if kind not in ("all", "u", "x") and all(finite(v) for v in (p, sh, cap))
                  and abs(p * sh - cap * 1e6) > max(1e6, cap * 2e4)]
    c.ok(not mismatches, f"screener share units disagree with market cap: {mismatches[:5]}")
    wild = sorted(((v, s) for v, s in caps if v >= MAX_MCAP_M or v < 0), reverse=True)
    c.ok(not wild, "screener market caps of $6T or more: " + ", ".join(f"{s} ${v / 1e6:.1f}T" for v, s in wild[:4]))


def odds_file(d, c):
    gs = d.get("groups") or []
    c.ok(bool(gs), "prediction-market odds have no groups")
    for g in gs:
        ms = g.get("markets") or []
        c.ok(bool(g.get("title")) and bool(ms), f"odds group {g.get('id')} has no title or markets")
        c.ok(all(finite(m.get("pct")) and 0 <= m["pct"] <= 100 for m in ms), f"odds group {g.get('id')}: a chance outside 0-100%")
    _fresh(c, d.get("updated"), "odds", 3)


def members_file(d, c):
    for k, lo in (("sp500", 490), ("sp400", 390), ("sp600", 580)):
        c.ok(len(d.get(k) or []) >= lo, f"members: {k} has {len(d.get(k) or [])} names")
    c.ok(len(d.get("r1000") or []) >= 900 or not d.get("r1000"), f"members: Russell 1000 has {len(d.get('r1000') or [])} names")
    c.ok(isinstance(d.get("names"), dict) and len(d["names"]) >= 490, "members: names table is short")
    s5, s4, s6 = (set(d.get(k) or []) for k in ("sp500", "sp400", "sp600"))
    both = sorted((s5 & s4) | (s5 & s6) | (s4 & s6))
    c.ok(not both, f"members: {len(both)} stocks are in two S&P indexes ({', '.join(both[:5])})")


def tickers_file(d, c):
    t, f = d.get("t") or [], d.get("fields") or []
    c.ok(len(t) >= 5000, f"ticker list has {len(t)} rows")
    c.ok(all(isinstance(x, list) and len(x) == len(f) and x[0] for x in t[:2000]), "ticker list rows do not match its fields")


def index_changes_file(d, c):
    ch = d.get("changes")
    c.ok(isinstance(ch, list), "index changes is not a list")
    c.ok(all(x.get("date") and x.get("index") and x.get("sym") and x.get("change") in ("added", "removed") for x in ch or []),
         "index change rows missing a date, index, symbol or added/removed")


def quotes_index(d, c):
    t = d.get("tickers") or []
    c.ok(len(t) >= 5, f"quotes index has {len(t)} tickers")
    c.ok(all(x.get("sym") and finite(x.get("price")) and x["price"] > 0 and _num_or_none(x.get("pct")) and abs(x.get("pct") or 0) < 80 for x in t),
         "quotes index has a ticker with a missing, zero or wild price or move")


def count_record(b, c, what):
    """The settled share count the pages read: a positive count with its date and source, or a stated reason for none."""
    if b is None:
        return
    c.ok(isinstance(b, dict), f"{what} share-count record is not an object")
    if b.get("shares") is not None:
        c.ok(finite(b["shares"]) and b["shares"] > 0 and bool(b.get("date")) and bool(b.get("src")), f"{what} share count has no date or source")
    c.ok(finite(b.get("ratio", 1)) and b.get("ratio", 1) > 0 and finite(b.get("unit", 1)) and b.get("unit", 1) > 0, f"{what} share-count ratio is not a positive number")


def share_facts(d, c):
    c.ok(d.get("v") == 1 and len(d.get("covers") or {}) >= 300, "share-count evidence is missing covers")
    c.ok(all(finite(k) and k > 0 for v in (d.get("splits") or {}).values() for _, k in v.get("ev") or []), "share-count evidence has a bad split ratio")


def ownership_page(d, c):
    count_record(d.get("now"), c, f"{d.get('sym')} ownership")
    c.ok(bool(d.get("sym")) and bool(d.get("period")), "ownership file has no symbol or period")
    t = d.get("tiles") or {}
    c.ok(all(_num_or_none(v) for v in t.values()), "ownership tiles are not numbers")
    c.ok(t.get("holders") is None or t["holders"] >= 0, "ownership holder count is negative")
    c.ok(t.get("inst") is None or 0 <= t["inst"] <= 400, f"ownership institutional share {t.get('inst')}%")
    c.ok(all(_num_or_none(r.get("sh")) and _num_or_none(r.get("pct")) for r in d.get("top") or []), "ownership top holders have non-numeric rows")


def ownership_index(d, c):
    c.ok(len(d.get("tickers") or []) >= 5 and len(d.get("all") or []) >= 1000, "ownership index is short")
    c.ok(bool(d.get("latestSet")) and bool(d.get("periods")), "ownership index has no data set or periods")


def note_file(d, c):
    c.ok(bool(d.get("month")) and bool(d.get("label")), "data note has no month")
    secs = d.get("sections") or []
    c.ok(bool(secs) and all(x.get("h") and isinstance(x.get("items"), list) for x in secs), "data note sections are missing or malformed")


def notes_index(d, c):
    ns = d.get("notes")
    c.ok(isinstance(ns, list) and all(n.get("month") for n in ns), "notes index is malformed")


def props_rows(d, c, label, hi):
    rows = d.get("props")
    c.ok(isinstance(rows, list), f"{label} props: no projection list")
    bad = [r.get("player") for r in rows or [] if not (finite(r.get("mean")) and 0 <= r["mean"] <= hi)]
    c.ok(not bad, f"{label} props: {len(bad)} rows with a missing or out-of-range projection {bad[:3]}")
    _fresh(c, d.get("updated"), f"{label} props", 7)


def nfl_props(d, c):
    no_betting(d, c, "NFL projections")
    props_rows(d, c, "nfl", 700)   # yards, receptions, touchdowns


def props_track(d, c):
    """The track record page's slim copy of a props file: dated, with its backtest."""
    c.ok(bool(d.get("updated")), "props track: no updated time")
    c.ok(isinstance(d.get("backtest"), dict) and bool(d["backtest"]), "props track: backtest missing")


def props_yesterday(d, c):
    """The front page's slice of a props file: yesterday's grading or nothing, never a malformed row."""
    c.ok(bool(d.get("updated")), "props yesterday: no updated time")
    y = d.get("yesterday")
    if y:
        rows = y.get("rows") or []
        c.ok(isinstance(y.get("n"), int) and y["n"] >= len(rows), "props yesterday: graded count is off")
        c.ok(all(isinstance(r.get("act"), (int, float)) and isinstance(r.get("mean"), (int, float)) for r in rows), "props yesterday: a row lacks a number")


def nhl_props(d, c):
    props_rows(d, c, "nhl", 15)    # shots on goal
    pmf = d.get("pmf") or []
    c.ok(all(abs(sum(r) - 1) < 0.01 and min(r) >= 0 for r in pmf), "nhl props: a band's chances do not sum to 1")


def leaders_file(d, c):
    c.ok(bool(d.get("lg")) and isinstance(d.get("teams"), dict), "leaders file has no league or teams")
    for tid, rows in (d.get("teams") or {}).items():
        c.ok(isinstance(rows, list) and all(r.get("label") and "value" in r for r in rows), f"leaders team {tid} has malformed rows")


def teams_file(d, c):
    lgs = d.get("leagues") or {}
    for lg, lo in (("nfl", 32), ("nba", 30), ("nhl", 32), ("mlb", 30)):
        c.ok(len(lgs.get(lg) or []) >= lo, f"teams index has {len(lgs.get(lg) or [])} {lg} teams")
    c.ok(all(t.get("id") and t.get("abbr") and t.get("name") for v in lgs.values() for t in v), "teams index has a team without id, abbreviation or name")


RATING_MODELS = {f"sports/model/{lg}.json" for lg in ("nfl", "nba", "nhl", "mlb", "ncaab", "ncaaf", "ncaah")}  # add a new league's model here
TUNING_FILES = {f"sports/model/{n}.json" for n in ("ctx", "elo", "qb", "ret", "cfbret")}


def rule_for(rel):
    if rel == "finance/dashboard.json":
        return dashboard
    if rel == "finance/quotes/index.json":
        return quotes_index
    if rel.startswith("finance/quotes/"):
        return quote
    if rel == "finance/share_facts.json":
        return share_facts
    if rel == "finance/screener.json":
        return screener
    if rel == "finance/odds.json":
        return odds_file
    if rel == "finance/members.json":
        return members_file
    if rel == "finance/tickers.json":
        return tickers_file
    if rel == "finance/index_changes.json":
        return index_changes_file
    if rel == "finance/ownership/index.json":
        return ownership_index
    if rel.startswith("finance/ownership/"):
        return ownership_page
    if rel == "finance/notes/index.json":
        return notes_index
    if rel.startswith("finance/notes/"):
        return note_file
    if rel == "sports/props/nfl.json":
        return nfl_props
    if rel == "sports/props/nhl.json":
        return nhl_props
    if rel.startswith("sports/leaders/"):
        return leaders_file
    if rel == "sports/teams.json":
        return teams_file
    if rel == "finance/macro.json":
        return macro
    if rel == "finance/headlines.json":
        return headlines
    if rel == "finance/earnings.json":
        return earnings
    if rel == "finance/digest.json":
        return digest
    if rel == "finance/fed.json":
        return fed
    if rel == "changes.json":
        return changes
    if rel == "sports/model/evolution.json":
        return evolution
    if rel == "sports/props/nba.json":
        return nba_props
    if rel in ("sports/props/nba_yesterday.json", "sports/props/nhl_yesterday.json"):
        return props_yesterday
    if rel in ("sports/props/nfl_track.json", "sports/props/nhl_track.json", "sports/props/nba_track.json"):
        return props_track
    if rel == "sports/track/avail.json":
        return avail
    if rel == "sports/model/nhl_trend.json":
        return nhl_trend
    if rel.startswith("sports/model/totals_"):
        return totals
    if rel.startswith("sports/model/lines_"):
        return lines
    if rel in TUNING_FILES:
        return tuning
    if rel in RATING_MODELS:  # only real rating models get the rating checks; helper files get their own rule or none
        return model
    if rel.startswith("sports/standings/"):
        return standings
    if rel == "sports/track/summary.json":
        return track
    if rel.startswith("sports/injuries/"):
        return injuries
    return None


def changed():
    out = subprocess.run(["git", "status", "--porcelain", "--", "data"], cwd=ROOT, capture_output=True, text=True).stdout
    files = [line[3:].strip() for line in out.splitlines() if line[3:].strip().endswith(".json")]
    # the lines files are git-ignored (they live in the private data repo), so git never lists them: check them anyway
    return files + [p for p in (str(x.relative_to(ROOT)) for x in DATA.glob("sports/model/lines_*.json")) if p not in files]


def main():
    unknown = [a for a in sys.argv[1:] if a != "--all"]
    if unknown:   # a mistyped flag must not fall through to the run that rewrites files
        sys.exit(f"unknown option {unknown[0]}: use --all to check everything, or nothing to check changed files")
    audit = "--all" in sys.argv
    files = [str(p.relative_to(ROOT)) for p in DATA.rglob("*.json")] if audit else changed()
    log = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "checked": 0, "checks": 0, "held": []}
    try:
        prev = json.loads((DATA / "validation.json").read_text())
    except (OSError, ValueError):
        prev = {}
    seen = set()   # files this run really checked
    for f in sorted(files):
        rel = f[len("data/"):] if f.startswith("data/") else f
        rule = rule_for(rel)
        p = ROOT / f
        if not p.exists():
            continue
        c = Checks()
        try:
            obj = json.loads(p.read_text())
        except ValueError:
            c.fails.append("not valid JSON")
            obj = None
        if obj is not None and rule:
            try:
                rule(obj, c)
            except Exception as e:  # a check that crashes counts as a failure, never as a pass
                c.fails.append(f"check crashed: {e}"[:160])
        if obj is None or rule:
            log["checked"] += 1
            seen.add(rel)
        log["checks"] += c.n
        if c.fails:
            log["held"].append({"file": rel, "why": c.fails[:5]})
            print(f"HOLD {rel}: " + "; ".join(c.fails[:5]))
            if not audit:
                had = subprocess.run(["git", "cat-file", "-e", f"HEAD:{f}"], cwd=ROOT).returncode == 0
                if had:
                    subprocess.run(["git", "checkout", "-q", "HEAD", "--", f], cwd=ROOT)
                else:
                    p.unlink()
    if audit:
        print(json.dumps(log, indent=1))
        return 0
    # keep a short history of held files so the status page can show the last problems, not just this run
    hist = (prev.get("recent") or [])
    if log["held"]:
        hist = ([{"at": log["at"], "held": log["held"]}] + hist)[:10]
    log["recent"] = hist
    log["lastHeld"] = log["at"] if log["held"] else prev.get("lastHeld")
    # A hold ends when a newer copy of that file passes. Until then it stays listed, whichever job runs next
    # (each day's first log starts clean).
    fresh, new_day = bool(log["held"]), str(prev.get("at", ""))[:10] != log["at"][:10]
    before = [] if new_day else prev.get("held") or []
    log["held"] += [h for h in before if h.get("file") not in seen]
    cleared = any(h.get("file") in seen for h in before)
    # written when something was held back or cleared, and otherwise once a day as a heartbeat, so the log alone never
    # turns an hour with no real data change into a commit and a redeploy
    if log["checked"] and (fresh or cleared or new_day):
        (DATA / "validation.json").write_text(json.dumps(log, separators=(",", ":")))
    print(f"validated {log['checked']} files, {log['checks']} checks, held back {len(log['held'])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
