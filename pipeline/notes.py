"""Monthly data notes: short, numbered findings computed from the site's own data files. No language model and no
hand-typed numbers: every sentence is a template filled from data/finance (13F ownership, screener prices, earnings,
macro, index changes) and data/sports (the house model's graded picks).

    python -m pipeline.notes            # write the note for the month that just ended (first week of a month)
    python -m pipeline.notes --now      # write a month-to-date edition for the current month

Output: data/finance/notes/<YYYY-MM>.json and data/finance/notes/index.json.
"""
import json
import re
import statistics
import sys
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIN, SPT = ROOT / "data" / "finance", ROOT / "data" / "sports"


def load(p, default=None):
    try:
        return json.loads(Path(p).read_text())
    except (OSError, ValueError):
        return default


def pct(v, d=1, sign=True):
    return ("+" if sign and v > 0 else "−" if v < 0 else "") + f"{abs(v):.{d}f}%"


def money(v):
    a = abs(v)
    s = f"${a / 1e9:.1f} billion" if a >= 1e9 else f"${a / 1e6:.0f} million"
    return s


def nice_day(iso, year=True):
    """'2026-11-01' (or a timestamp) -> 'Nov 1, 2026': readers should never see an ISO date."""
    if not iso:
        return ""
    try:
        if len(str(iso)) > 10:
            from zoneinfo import ZoneInfo
            d = datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(ZoneInfo("America/New_York")).date()
        else:
            d = date.fromisoformat(str(iso)[:10])
    except ValueError:
        return str(iso)
    return f"{d.strftime('%b')} {d.day}" + (f", {d.year}" if year else "")


def med(xs):
    xs = [x for x in xs if x is not None]
    return statistics.median(xs) if xs else None


def columns(scr):
    d = scr.get("d") or {}
    n = len(d.get("sym") or [])
    return [{k: d[k][i] for k in d} for i in range(n)]


def ownership_section(members, scr=None):
    sp = members.get("sp500") or []
    nm = members.get("names") or {}
    rows = []
    for s in sp:
        o = load(FIN / "ownership" / f"{s}.json")
        if o and o.get("tiles"):
            o["name"] = nm.get(s) or o.get("name") or s
            rows.append(o)
    if len(rows) < 100:
        return None
    t = [o["tiles"] for o in rows]
    period = rows[0].get("period")
    inst = med([x.get("inst") for x in t])
    passive = med([x.get("passive") for x in t])
    chg = med([x.get("instChg") for x in t])
    bul = []
    bul.append(f"Across the {len(rows)} S&P 500 companies with 13F data, the median company is {inst:.1f}% owned by institutions, "
               f"and index-heavy managers (including their actively managed funds) hold a median {passive:.1f}% of shares outstanding.")
    if chg is not None:
        bul.append(f"The median change in institutional ownership from the prior quarter was {pct(chg, 1).replace('%', ' points')}.")
    # value every stock's net share flow at one price date: the screener's closing prices
    d = (scr or {}).get("d") or {}
    scr_px = dict(zip(d.get("sym") or [], d.get("px") or []))
    px_day = (scr or {}).get("pxDate")
    flows = []
    for o in rows:
        net = (o.get("tiles") or {}).get("net")
        px = (scr_px.get(o["sym"]) or o["price"]) if o.get("price") else None
        if net and (not o.get("so") or abs(net) > 0.2 * o["so"]):
            continue  # a fifth of the company changing hands in one quarter is a split or unit mismatch, not a flow
        if net and px:
            flows.append((net * px, o["sym"], o.get("name", o["sym"])))
    flows.sort()
    if len(flows) >= 6:
        top = flows[-3:][::-1]
        bot = flows[:3]
        bul.append(f"Largest net institutional buying (shares bought, valued at the {nice_day(px_day, False) + ' ' if px_day else 'latest '}close): " + "; ".join(f"{n} ({s}) {money(v)}" for v, s, n in top) + ".")
        bul.append("Largest net selling: " + "; ".join(f"{n} ({s}) {money(v)}" for v, s, n in bot) + ".")
    conc = sorted(((o["tiles"].get("top10") or 0, o["sym"], o.get("name", o["sym"])) for o in rows), reverse=True)[:3]
    bul.append("Most concentrated shareholder bases (top 10 holders' share): " + "; ".join(f"{n} ({s}) {c:.0f}%" for c, s, n in conc) + ".")
    idx_heavy = sum(1 for x in t if (x.get("passive") or 0) >= 25)
    bul.append(f"{idx_heavy} of {len(rows)} companies now have a quarter or more of their shares held by index funds, which caps how much "
               "of the shareholder base an investor-relations program can actually move.")
    return {"h": "Who owns the S&P 500", "src": f"SEC 13F filings, quarter ended {nice_day(period)}", "items": bul}


def market_section(scr, members):
    rows = [r for r in columns(scr) if (r.get("idx") or 0) & 1 and r.get("m1") is not None]
    if len(rows) < 100:
        return None
    up = sum(1 for r in rows if r["m1"] > 0)
    m = med([r["m1"] for r in rows])
    by = {}
    for r in rows:
        if r.get("sector"):
            by.setdefault(r["sector"], []).append(r["m1"])
    sec = sorted(((statistics.median(v), k, len(v)) for k, v in by.items() if len(v) >= 8), reverse=True)
    rows.sort(key=lambda r: r["m1"])
    bul = [f"{up} of {len(rows)} S&P 500 stocks rose over the past month ({up / len(rows) * 100:.0f}%); the median member returned {pct(m)}."]
    if len(sec) >= 2:
        bul.append(f"Strongest sector: {sec[0][1]} (median {pct(sec[0][0])}). Weakest: {sec[-1][1]} (median {pct(sec[-1][0])}).")
    bul.append("Best performers: " + "; ".join(f"{r['name']} ({r['sym']}) {pct(r['m1'])}" for r in rows[-3:][::-1]) + ".")
    bul.append("Worst performers: " + "; ".join(f"{r['name']} ({r['sym']}) {pct(r['m1'])}" for r in rows[:3]) + ".")
    gap = [r for r in rows if r.get("offHi") is not None]
    if gap:
        near = sum(1 for r in gap if r["offHi"] > -5)
        bul.append(f"{near} members sit within 5% of their 52-week high.")
    return {"h": "The month in stocks", "src": (f"Prices as of the {nice_day(scr['pxDate'])} close, delayed" if scr.get("pxDate")
                                                       else f"Prices as of {nice_day(scr.get('asOf') or scr.get('updated'))}, delayed"), "items": bul}


def earnings_section(e):
    sc = e.get("score") or {}
    if not sc.get("n"):
        return None
    season = (e.get("season") or {}).get("label", "")
    pr = e.get("progress") or {}
    # one count per sentence: how many reported, then how many of those could be scored (audit F-M8: "463 … (466 of 503)")
    rep = pr.get("reported", sc["n"])
    scored = "" if sc["n"] == rep else f" Of the {sc['n']} with a consensus estimate to compare,"
    bul = [f"{rep} of {pr.get('total', 503)} S&P 500 companies have reported {season} so far." + (scored or "")
           + f" {sc.get('beatPct', 0):.0f}% beat the consensus EPS estimate, by {pct(sc.get('avgSurprise') or 0)} on average (median {pct(sc.get('medSurprise') or 0)})."]
    if sc.get("moveBeat") is not None and sc.get("moveMiss") is not None:
        bul.append(f"The average next-day stock move was {pct(sc['moveBeat'])} after a beat and {pct(sc['moveMiss'])} after a miss"
                   + (", so beating has not been enough to be rewarded." if sc["moveBeat"] <= 0 else "."))
    secs = [s for s in (e.get("sectors") or []) if (s.get("n") or 0) >= 5]
    if secs:
        secs.sort(key=lambda s: -s["beat"] / s["n"])
        bul.append("Beat rate by sector, where at least five have reported: " + "; ".join(f"{s['name']} {s['beat']}/{s['n']}" for s in secs) + ".")
    return {"h": "Earnings season", "src": "Nasdaq earnings calendar and consensus estimates", "items": bul}


def macro_section(m):
    lat = m.get("latest") or []
    if not lat:
        return None
    bul = [f"{x['n']}: {x['act']} (prior {x['prior']})." for x in lat[:6]]
    sig = m.get("signals") or []
    if sig:
        warn = [s["n"] for s in sig if s.get("kind") != "ok"]
        bul.append(f"{len(warn)} of {len(sig)} recession signals flashing" + (": " + ", ".join(warn) + "." if warn else "."))
    return {"h": "The economy", "src": "FRED, St. Louis Fed", "items": bul}


def ipo_section(i):
    sc = i.get("score") or {}
    if not sc.get("n"):
        return None
    return {"h": "IPOs", "src": "Nasdaq IPO calendar", "items": [
        f"{sc['n']} IPOs have priced on US exchanges in {i.get('year')}, raising {money(sc.get('proceeds') or 0)}; {sc.get('nSpac', 0)} were SPACs.",
        f"The median first-day move was {pct(sc.get('medD1') or 0)} (average {pct(sc.get('avgD1') or 0)}, skewed by a few big pops); {sc.get('withdrawn', 0)} deals were withdrawn or postponed."]}


def index_section(log, month):
    ch = [c for c in (log.get("changes") or []) if str(c.get("date", "")).startswith(month)]
    if not ch:
        return None
    add = [c for c in ch if c["change"] == "added"]
    rem = [c for c in ch if c["change"] == "removed"]
    bul = []
    firm = lambda c: re.sub(r"[^a-z0-9 ]|\b(inc|corp|co|ltd|plc|company|corporation|the)\b", "", re.sub(r"\[\w+\]", "", c["name"].lower())).split()  # noqa: E731
    for idx in sorted({c["index"] for c in ch}):
        a = [c for c in add if c["index"] == idx]
        r = [c for c in rem if c["index"] == idx]
        # the same company leaving under one ticker and joining under another only changed its ticker
        same = [(x, y) for x in r for y in a if x["sym"] != y["sym"] and firm(x) == firm(y)]
        a = [c for c in a if all(c is not y for _, y in same)]
        r = [c for c in r if all(c is not x for x, _ in same)]
        swaps = "".join(f" {x['name']} changed its ticker from {x['sym']} to {y['sym']}." for x, y in same)
        if swaps and not a and not r:
            bul.append(f"{idx}:{swaps}")
            continue
        bul.append(f"{idx}: added " + (", ".join(f"{c['name']} ({c['sym']})" for c in a) or "none") + "; removed " + (", ".join(f"{c['name']} ({c['sym']})" for c in r) or "none") + "." + swaps)
    return {"h": "Index changes", "src": "S&P DJI and FTSE Russell member lists", "items": bul}


def sports_section(t):
    a = (t or {}).get("all") or {}
    if not a.get("n"):
        return None
    return {"h": "The sports model, graded", "src": "Live picks, saved before each game", "items": [
        f"The house model has made {a['n']:,} graded picks from launch through {nice_day(t.get('updated'))} and picked the winner {a['acc'] * 100:.0f}% of the time.",
        f"Its Brier score is {a['brier']:.3f} (a coin flip scores 0.250, always picking the home team {a.get('homeBrier', 0):.3f}); lower is better."]}


def build(month, label, partial):
    members = load(FIN / "members.json", {}) or {}
    scr = load(FIN / "screener.json", {}) or {}
    parts = [ownership_section(members, scr), market_section(scr, members),
             earnings_section(load(FIN / "earnings.json", {}) or {}), macro_section(load(FIN / "macro.json", {}) or {}),
             index_section(load(FIN / "index_changes.json", {}) or {}, month),
             sports_section(load(SPT / "track" / "summary.json", {}))]
    parts = [p for p in parts if p]
    lead = []
    for p in parts[:3]:
        lead.append(p["items"][0])
    note = {"month": month, "label": label, "partial": partial, "published": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "lead": " ".join(lead), "sections": parts}
    out = FIN / "notes"
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{month}.json").write_text(json.dumps(note, separators=(",", ":"), ensure_ascii=False))
    idx = load(out / "index.json", {"notes": []}) or {"notes": []}
    idx["notes"] = [n for n in idx.get("notes", []) if n["month"] != month] + [{"month": month, "label": label, "partial": partial, "published": note["published"]}]
    idx["notes"].sort(key=lambda n: n["month"], reverse=True)
    if idx["notes"][0]["month"] == month:  # the newest note under a fixed name: the page loads it alongside the index
        (out / "latest.json").write_text(json.dumps(note, separators=(",", ":"), ensure_ascii=False))
    (out / "index.json").write_text(json.dumps(idx, separators=(",", ":")))
    return note


def missing_newest():
    """True when the index names a month whose file is not there. Does not write latest.json."""
    out = FIN / "notes"
    idx = load(out / "index.json", {"notes": []}) or {"notes": []}
    notes = [n for n in (idx.get("notes") or []) if n.get("month")]
    if not notes:
        return False
    newest = max(n["month"] for n in notes)
    return not (out / f"{newest}.json").exists()


def main():
    today = date.today()
    built = None
    if "--now" in sys.argv:
        m = today.strftime("%Y-%m")
        built = build(m, today.strftime("%B %Y") + f" (through {today.strftime('%b')} {today.day})", True)
    elif today.day <= 7:
        # first week of a month: the full note for the month that just ended, once
        y, mo = (today.year, today.month - 1) if today.month > 1 else (today.year - 1, 12)
        m = f"{y}-{mo:02d}"
        have = load(FIN / "notes" / f"{m}.json")
        if not (have and not have.get("partial")):
            built = build(m, date(y, mo, 1).strftime("%B %Y"), False)
    if missing_newest():
        return False
    return built


if __name__ == "__main__":
    n = main()
    if n is False:
        raise SystemExit("newest note file is missing")
    print(json.dumps({"month": n["month"], "sections": [s["h"] for s in n["sections"]]}) if n else "no note due")
