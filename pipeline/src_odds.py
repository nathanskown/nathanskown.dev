"""Prediction-market odds from Kalshi's public market-data API (no key needed)."""
from .net import get, r

# Kalshi serves the same public data from both addresses; the second is asked only when the first refuses.
HOSTS = ("https://external-api.kalshi.com/trade-api/v2", "https://api.elections.kalshi.com/trade-api/v2")


def kalshi(path, params):
    err = None
    for base in HOSTS:
        try:
            return get(base + path, params=params)
        except RuntimeError as e:
            err = e
    raise err


# series -> (group id, title, link to the market on kalshi.com)
SERIES = [
    ("KXFED", "fed", "Fed rate decision", "https://kalshi.com/markets/kxfed"),
    ("KXCPI", "cpi", "Next CPI report", "https://kalshi.com/markets/kxcpi"),
    ("KXRECSSNBER", "recession", "US recession", "https://kalshi.com/markets/kxrecssnber"),
]


def _cents(m, base):
    """Kalshi quotes either integer cents (last_price) or dollar strings (last_price_dollars); return cents or None."""
    for key in (base, base + "_dollars"):
        v = m.get(key)
        if v in (None, "", 0, "0", "0.0000"):
            continue
        try:
            x = float(v)
        except (TypeError, ValueError):
            continue
        return x * 100 if key.endswith("_dollars") else x
    return None


def market_pct(m):
    """Best estimate of the chance the market resolves yes: midpoint of bid/ask, else last trade."""
    bid, ask = _cents(m, "yes_bid"), _cents(m, "yes_ask")
    if bid is not None and ask is not None and ask >= bid:
        return r((bid + ask) / 2, 1)
    last = _cents(m, "last_price")
    return r(last, 1) if last is not None else None


def strike_of(m):
    """The level in a threshold market's ticker (KXFED-26DEC-T4.00 -> 4.0, KXCPI-26NOV-T-0.1 -> -0.1)."""
    import re
    t = re.search(r"-T(-?\d+(?:\.\d+)?)$", m.get("ticker") or m.get("id") or "")
    if t:
        return float(t.group(1))
    v = m.get("floor_strike")
    return float(v) if isinstance(v, (int, float)) else None


def _ladder(markets):
    """(strike, chance) pairs, lowest strike first, with the chance never rising as the strike rises
    (bid/ask midpoints can wobble by a point between neighbours)."""
    pts = sorted((m["strike"], m["pct"]) for m in markets if m.get("strike") is not None and m.get("pct") is not None)
    out, cap = [], 100.0
    for k, p in pts:
        cap = min(cap, p)
        out.append((k, cap))
    return out


def fed_plain(markets, upper):
    """Kalshi's Fed ladder -> cut / hold / hike odds. Each rung pays if the target range's upper bound is strictly
    greater than the strike after the meeting (Kalshi's rules: "greater than 4.25%"). With the range at 4.00-4.25%,
    "above 4.25%" at 70% is a 70% chance of a hike, and "above 4.00%" minus "above 4.25%" is the chance of a hold.
    Checked against settled markets: after the Dec 9, 2026 hike to 4.25%, "above 4.00%" settled yes and
    "above 4.25%" settled no."""
    lad = _ladder(markets)
    if not lad or upper is None:
        return []
    def gt(x):  # chance the upper bound ends strictly above x
        hit = next((p for k, p in lad if abs(k - x) < 1e-6), None)
        if hit is not None:
            return hit
        return 100.0 if x < lad[0][0] else 0.0
    rng = lambda u: f"{u - 0.25:.2f}–{u:.2f}%"  # noqa: E731
    rows = [("Cut 0.50 pt or more", 100.0 - gt(upper - 0.50)),
            (f"Cut 0.25 pt (to {rng(upper - 0.25)})", gt(upper - 0.50) - gt(upper - 0.25)),
            (f"Hold ({rng(upper)})", gt(upper - 0.25) - gt(upper)),
            (f"Hike 0.25 pt or more (to {rng(upper + 0.25)}+)", gt(upper))]
    return [{"label": a, "pct": r(max(0.0, b), 1)} for a, b in rows]


def cpi_plain(markets):
    """Kalshi's CPI ladder -> chance of each reading. A rung "above x%" pays when the one-decimal monthly change
    is strictly above x, so the chance of exactly y is rung(y - 0.1) - rung(y)."""
    lad = _ladder(markets)
    if len(lad) < 2:
        return []
    out = [{"label": f"{lad[0][0]:+.1f}% or lower".replace("+0.0", "0.0").replace("-0.0", "0.0"), "pct": r(100.0 - lad[0][1], 1)}]
    for (k0, p0), (k1, p1) in zip(lad, lad[1:]):
        out.append({"label": f"{k1:+.1f}%".replace("+0.0", "0.0").replace("-0.0", "0.0"), "pct": r(max(0.0, p0 - p1), 1)})
    out.append({"label": f"Above {lad[-1][0]:+.1f}%".replace("+0.0", "0.0"), "pct": r(lad[-1][1], 1)})
    # the long thin tails (each bucket under 2%) merge into one "or lower" / "or higher" row at each end, so every
    # reading between them is listed and none goes missing (the ladder jumped +0.3% -> +0.6% -> Above +0.9%; audit 9:45 M4)
    keep = [k for k, x in enumerate(out) if x["pct"] >= 2.0]
    if not keep:
        return [x for x in out if x["pct"] >= 0.5]
    i, j, n = keep[0], keep[-1], len(out) - 1
    fmt = lambda v: f"{v:+.1f}%".replace("+0.0", "0.0").replace("-0.0", "0.0")  # noqa: E731
    rows = [dict(x) for x in out[i:j + 1]]
    if i > 0:  # row i stands for reading lad[i][0] (row 0 is "lad[0] or lower")
        rows[0] = {"label": f"{fmt(lad[i][0])} or lower", "pct": r(sum(x["pct"] for x in out[:i + 1]), 1)}
    if j < n:  # rows j+1..n: readings from lad[j+1][0] up (row n is "above lad[-1]")
        tail = r(sum(x["pct"] for x in out[j + 1:]), 1)
        if tail >= 0.5:
            rows.append({"label": f"{fmt(lad[j + 1][0])} or higher" if j + 1 < n else out[n]["label"], "pct": tail})
    return rows


def fetch_group(series, gid, title, link):
    j = kalshi("/events", params={"series_ticker": series, "status": "open", "with_nested_markets": "true", "limit": 20})
    events = [e for e in (j.get("events") or []) if e.get("markets")]
    if not events:
        raise RuntimeError(f"no open events for {series}")

    def close(e):
        return min((m.get("close_time") or m.get("expiration_time") or "9") for m in e["markets"])
    events.sort(key=close)
    ev = events[0]
    if gid == "recession":
        # one contract per calendar year; from October on, "this year" says little, so show next year's if it's open
        from datetime import date
        yr = date.today().year + (1 if date.today().month >= 10 else 0)
        ev = next((e for e in events if (e.get("event_ticker") or "").endswith(f"-{yr % 100:02d}")), ev)
        m = __import__("re").search(r"-(\d{2})$", ev.get("event_ticker") or "")
        title = f"US recession in 20{m.group(1)}" if m else title
    rows = []
    for m in ev["markets"]:
        p = market_pct(m)
        if p is None:
            continue
        label = m.get("yes_sub_title") or m.get("subtitle") or m.get("title") or m.get("ticker")
        rows.append({"id": m.get("ticker"), "label": str(label)[:80], "pct": p, "vol": m.get("volume") or m.get("volume_fp"),
                     "closes": m.get("close_time"), "strike": strike_of(m), "strikeType": m.get("strike_type")})
    if not rows:
        raise RuntimeError(f"no priced markets for {series}")
    event = ev.get("title")
    m = __import__("re").search(r"^KXCPI-(\d{2})([A-Z]{3})$", ev.get("event_ticker") or "")
    if m:  # "CPI in December" could mean the release in December; name the month measured and when it comes out
        mons = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
        k, yr = mons.index(m.group(2)) if m.group(2) in mons else None, 2000 + int(m.group(1))
        if k is not None:
            names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
            event = f"{names[k]} {yr} CPI (out in {names[(k + 1) % 12]}{' ' + str(yr + 1) if k == 11 else ''})"
    return {"id": gid, "title": title, "event": event, "ticker": ev.get("event_ticker"), "link": link, "markets": rows}


def all_groups():
    from .net import attempt
    out = []
    for series, gid, title, link in SERIES:
        g = attempt(f"kalshi {series}", fetch_group, series, gid, title, link)
        if g:
            out.append(g)
    if not out:
        raise RuntimeError("no Kalshi groups")
    return out
