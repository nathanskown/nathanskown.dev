"""Track record: every house projection, saved before kickoff and graded after the final.

Live log (every run)
  For each game that has not started, the current projection is saved or refreshed. Once the game
  starts the pick is frozen, so what gets graded is the last projection made before kickoff, never
  one that has seen the result. When the game is final, the pick is graded against the score.
  Picks are kept in data/sports/track/_picks_{lg}.json (internal); the page reads summary.json.

Backtest (daily run)
  Replays every completed game this season in date order, rating teams only from games played
  strictly before it. It shows how the same method would have done on games that are already
  over. It is a backtest, not a track record, and the page labels it that way.

MLB is logged too: its projections carry the announced starting pitchers (model.spEdges), which a pick picks up once
the starters are announced, as it is refreshed every run until first pitch. Games ESPN postpones or cancels are dropped,
not graded."""
import glob
import math
import re
from datetime import datetime, timezone
from statistics import NormalDist

from .common import DATA, read, write, now_iso
from . import model as M

LEAGUES = ["nfl", "ncaaf", "mlb", "nhl", "nba", "ncaab", "ncaah"]
WEEKLY = {"nfl", "ncaaf"}                  # leagues whose schedule is grouped by week
BUCKETS = [(0.5, 0.55), (0.55, 0.6), (0.6, 0.65), (0.65, 0.75), (0.75, 1.01)]
RECENT, PENDING = 40, 40
FLIP = 0.005           # a pick within half a point of 50% shows as 50%: a coin flip, not graded right or wrong


def _parse(d):
    return datetime.fromisoformat(d + ":00+00:00") if len(d) == 16 else datetime.fromisoformat(d.replace("Z", "+00:00"))


def _enough(model, t):
    return t is not None and (t.get("gp", 0) >= model.get("minGp", 0) or t.get("prior") is not None)


def rest_edge(model, H, A, start):
    """Rest edge for a game starting at `start` (ISO), from each team's game dates in the model file.
    Zero when the league has no rest setting, no start is given, or the game is beyond the dates written."""
    if not model.get("rest") or not start or start[:10] > model.get("restUntil", ""):
        return 0.0
    cap = model.get("restCap", 7)
    day = M._day(start)

    def rest(T):
        prev = [d for d in (T.get("dates") or []) if d < start[:10]]
        return min(cap, day - M._day(prev[-1])) if prev else cap
    return model["rest"] * (rest(H) - rest(A))


def project(model, h, a, neutral, start=None):
    """(home margin, P(home win)) from a model file, or None if either team is too thin."""
    T = model.get("teams") or {}
    H, A = T.get(h), T.get(a)
    if not (_enough(model, H) and _enough(model, A)):
        return None
    hfa = 0.0 if neutral else model.get("hfa", 0.0)
    if not neutral and model.get("divHfa") is not None and H.get("group") and H.get("group") == A.get("group"):
        hfa = model["divHfa"]
    m = H["rating"] - A["rating"] + hfa + rest_edge(model, H, A, start)
    if model.get("spEdges") and start:
        m += model["spEdges"].get(f"{start[:16]}|{h}|{a}", 0.0)
    if model.get("qbEdges") and start:
        m += model["qbEdges"].get(f"{start[:16]}|{h}|{a}", 0.0)      # NFL starting-QB adjustment (nflqb.py)
    if model.get("ctxEdges") and start:
        m += model["ctxEdges"].get(f"{start[:16]}|{h}|{a}", 0.0)     # who is playing: goalies, star availability, college QBs (ctx.py)
    if model.get("lu") and model.get("luEdges") and start:            # NBA lineup-strength blend (tune.lineup_blend)
        lu = model["luEdges"].get(f"{start[:16]}|{h}|{a}")
        if lu is not None:
            m = model["lu"][0] + model["lu"][1] * m + model["lu"][2] * lu
    if model.get("ms"):
        m = hfa + model["ms"] * (m - hfa)                           # margin stretch (tune.margin_scale); the home edge is not stretched
    sg = spread(model, H, A)
    p = M.phi(m / sg)
    e = model.get("elo")
    if e and e.get("w") and H.get("elo") is not None and A.get("elo") is not None:      # Elo blend (elo.py)
        p = (1 - e["w"]) * p + e["w"] / (1 + 10 ** (-((H["elo"] - A["elo"]) + (0 if neutral else e["hfa"])) / 400))
        m = implied_margin(p, sg)       # the margin that goes with the blended chance, so the two never point at different teams
    return m, p


def implied_margin(p, sg):
    """The projected margin a win probability implies under the model's normal spread."""
    return sg * NormalDist().inv_cdf(min(max(p, 1e-6), 1 - 1e-6))


def _agree(pk, sg):
    """Picks logged before the fix above could carry a margin and a chance that favor different teams (the chance was
    blended with Elo, the margin was not). Show and grade the margin the logged chance implies instead."""
    m = pk["m"]
    if (pk["p"] - 0.5) * m < 0:
        m = round(implied_margin(pk["p"], sg), 2)
    return m


def spread(model, H, A):
    """The league's sigma, widened by how unsure both ratings still are when the model says so (pv)."""
    s = model["sigma"]
    if model.get("pv") and H.get("w") and A.get("w"):
        s *= math.sqrt(1 + 1 / H["w"] + 1 / A["w"])
    return s


def _swapped(pk, g):
    """True when ESPN now lists the pick's away team as home (it re-labels some neutral-site games after a pick is
    logged). The pick keeps its own sides, so the score and lines from ESPN have to be turned round to match it."""
    return (g["h"], g["a"]) == (pk["a"], pk["h"]) and pk["h"] != pk["a"]


def _score(pk, g):
    """(home score, away score) from the pick's side."""
    return (g["as"], g["hs"]) if _swapped(pk, g) else (g["hs"], g["as"])


def _result(hs, as_):
    return 1.0 if hs > as_ else (0.0 if hs < as_ else 0.5)


def mark(r):
    """1 right, 0 wrong, - for a tie or a toss-up: the same rule score() counts by."""
    if r["res"] == 0.5 or abs(r["p"] - 0.5) < FLIP:
        return "-"
    return "1" if (r["p"] >= 0.5) == (r["res"] == 1.0) else "0"


def score(rows):
    """rows: dicts with p (home win prob), res (1/0/0.5) and err (actual margin minus projected)."""
    n = len(rows)
    if not n:
        return {"n": 0}
    dec = [r for r in rows if r["res"] != 0.5 and abs(r["p"] - 0.5) >= FLIP]
    hits = sum(1 for r in dec if (r["p"] >= 0.5) == (r["res"] == 1.0))
    home_rate = sum(r["res"] for r in rows) / n
    ll = [-(r["res"] * math.log(max(r["p"], 1e-6)) + (1 - r["res"]) * math.log(max(1 - r["p"], 1e-6))) for r in rows]
    out = {
        "n": n, "decided": len(dec), "hits": hits, "ties": sum(1 for r in rows if r["res"] == 0.5),
        "flips": sum(1 for r in rows if r["res"] != 0.5 and abs(r["p"] - 0.5) < FLIP), "acc": round(hits / len(dec), 3) if dec else None,
        "brier": round(sum((r["p"] - r["res"]) ** 2 for r in rows) / n, 4),
        "logloss": round(sum(ll) / n, 4),
        "mae": round(sum(abs(r["err"]) for r in rows) / n, 2),
        "bias": round(sum(r["err"] for r in rows) / n, 2),
        "homeRate": round(home_rate, 3),
        "homeBrier": round(sum((home_rate - r["res"]) ** 2 for r in rows) / n, 4),   # always guess the observed home rate
        "coinBrier": 0.25,
    }
    cal = []
    for lo, hi in BUCKETS:
        bucket = [r for r in dec if lo <= max(r["p"], 1 - r["p"]) < hi]
        if bucket:
            cal.append({"lo": lo, "hi": min(hi, 1.0), "n": len(bucket),
                        "exp": round(sum(max(r["p"], 1 - r["p"]) for r in bucket) / len(bucket), 3),
                        "act": round(sum(1 for r in bucket if (r["p"] >= 0.5) == (r["res"] == 1.0)) / len(bucket), 3)})
    out["cal"] = cal
    return out


# ---------------------------------------------------------------- live log
def update_picks(lg, now=None):
    now = now or datetime.now(timezone.utc)
    cache = read(f"model/_games_{lg}.json") or {}
    model = read(f"model/{lg}.json") or {}
    if not cache.get("events") or not model.get("teams"):
        return None
    store = read(f"track/_picks_{lg}.json") or {}
    if store.get("season") != cache.get("season"):
        if store.get("picks") and store.get("season"):
            # a new season starts a new log; the finished one is kept, never thrown away
            write(f"track/_picks_{lg}_{store['season']}.json", store)
        store = {"season": cache.get("season"), "picks": {}}
    picks = store["picks"]
    from . import blend
    mkt = blend.market(lg, model)
    close = blend.closing(lg, model)
    tots = (read(f"model/totals_{lg}.json") or {}).get("games", {})
    stamp = now.replace(microsecond=0).isoformat()
    added = graded = 0
    for eid, g in cache["events"].items():
        if g.get("t") not in (2, None) and lg not in WEEKLY:
            continue
        pk = picks.get(eid)
        if g["off"]:
            picks.pop(eid, None)
            continue
        if pk and "hs" in pk:                             # already graded; ESPN sometimes corrects a final score
            if g["done"] and g.get("hs") is not None and g.get("as") is not None and (pk["hs"], pk["as"]) != _score(pk, g):
                pk["hs"], pk["as"] = _score(pk, g)          # also repairs picks graded before sides were matched
            continue
        start = _parse(g["d"])
        if not g["done"] and start > now:                 # not started: save or refresh
            pr = project(model, g["h"], g["a"], g["n"], g["d"])
            if pr is None:
                picks.pop(eid, None)
                continue
            if not pk:
                added += 1
            picks[eid] = {"d": g["d"], "h": g["h"], "a": g["a"], "n": int(g["n"]), "m": round(pr[0], 2), "p": round(pr[1], 4),
                          "s": (pk or {}).get("s", stamp), "u": stamp}     # s: first logged, u: last refreshed before the start
            mk = blend.lookup(mkt, g["h"], g["a"], g["d"])
            if mk is not None:                       # watched, never used in the forecast; internal file, not published
                picks[eid]["mk"], picks[eid]["mp"] = round(mk[0], 2), round(mk[1], 4)
            t = tots.get(f"{g['d'][:16]}|{g['h']}|{g['a']}")
            if t:
                picks[eid]["t"] = round(float(t[0]), 1)  # house projected total (totals.py), logged so totals can be graded too
        elif pk and g["done"] and g.get("hs") is not None and g.get("as") is not None:
            hs, as_ = _score(pk, g)
            pk.update({"hs": hs, "as": as_, "d": g["d"]})
            graded += 1
    lined = closed = 0
    for pk in picks.values():                         # clear any already-stored close that fails the check below
        if pk.get("ck") is not None and implausible_close(pk.get("mk"), pk["ck"]):
            for k in ("ck", "cp", "ct"):
                pk.pop(k, None)
    for eid, pk in picks.items():                     # graded games: fill in market numbers the live pass missed
        if "hs" not in pk:
            continue
        if pk.get("mp") is None:                      # odds file keeps the last line seen before kickoff for 21 days
            mk = blend.lookup(mkt, pk["h"], pk["a"], pk["d"])
            if mk is not None:
                pk["mk"], pk["mp"] = round(mk[0], 2), round(mk[1], 4)
                lined += 1
        if eid in close:                              # ESPN closing line, once the daily box-score pass has the game
            ck, cp, ct, home = close[eid]
            if home is not None and home == pk["a"] and home != pk["h"]:
                ck, cp = -ck, 1 - cp                  # the line is from the other side (ESPN swapped home and away)
            ck, cp = round(ck, 2), round(cp, 4)
            if implausible_close(pk.get("mk"), ck):          # a wrong-game match or flipped sides at the source: skip it
                print(f"closing line skipped {lg} {eid}: earlier line {pk.get('mk')}, close {ck}")
                for k in ("ck", "cp", "ct"):
                    pk.pop(k, None)
                continue
            if (pk.get("ck"), pk.get("cp")) != (ck, cp):    # set once, or put right if an earlier run had the sides crossed
                if pk.get("cp") is None:
                    closed += 1
                pk["ck"], pk["cp"] = ck, cp
            if ct is not None:
                pk["ct"] = float(ct)
    write(f"track/_picks_{lg}.json", store)
    return {"added": added, "graded": graded, "total": len(picks), "lineFilled": lined, "closeFilled": closed}


def _graded_rows(picks, sg=13.0):
    rows = []
    for eid, pk in picks.items():
        if "hs" not in pk:
            continue
        res = _result(pk["hs"], pk["as"])
        m = _agree(pk, sg)
        rows.append({"id": eid, "d": pk["d"], "h": pk["h"], "a": pk["a"], "hs": pk["hs"], "as": pk["as"], "n": pk.get("n", 0),
                     "p": pk["p"], "m": m, "res": res, "err": (pk["hs"] - pk["as"]) - m, "s": pk.get("s"),
                     "mk": pk.get("mk"), "mp": pk.get("mp"), "ck": pk.get("ck"), "cp": pk.get("cp"), "t": pk.get("t"), "ct": pk.get("ct")})
    rows.sort(key=lambda r: r["d"])
    return rows


ATS_STEP = {"nhl": 0.5, "ncaah": 0.5}      # gap (goals or points) that counts as a real disagreement; 3 points otherwise


def vs_market(rows, km, kp, sg, lg):
    """House and market side by side on the same games, plus how the house did against the line where they differed:
    `ats` counts games where the final margin landed on the house's side of the market number."""
    mrows = [dict(r, p=r[kp] if r.get(kp) is not None else M.phi(r[km] / sg), err=(r["hs"] - r["as"]) - r[km]) for r in rows]
    step = ATS_STEP.get(lg, 3.0)

    def ats(sel):
        dec = [r for r in sel if (r["hs"] - r["as"]) != r[km] and r["m"] != r[km]]
        return {"n": len(dec), "hits": sum(1 for r in dec if (r["m"] > r[km]) == ((r["hs"] - r["as"]) > r[km]))}
    return {"n": len(rows), "house": score(rows), "market": score(mrows),
            "gapMean": round(sum(r[km] - r["m"] for r in rows) / len(rows), 2),
            "gapAbs": round(sum(abs(r[km] - r["m"]) for r in rows) / len(rows), 2),
            "ats": ats(rows), "atsBig": dict(ats([r for r in rows if abs(r[km] - r["m"]) >= step]), gap=step),
            "pickDiffer": (lambda d: {"n": len(d), "houseRight": sum(1 for r in d if (r["p"] >= 0.5) == (r["res"] == 1.0))})(
                [r for r, q in zip(rows, mrows) if r["res"] != 0.5 and (r["p"] >= 0.5) != (q["p"] >= 0.5)])}


def totals_score(rows):
    """House projected totals against final totals, and against the closing total where ESPN has one."""
    act = lambda r: r["hs"] + r["as"]
    out = {"n": len(rows), "mae": round(sum(abs(act(r) - r["t"]) for r in rows) / len(rows), 2),
           "bias": round(sum(act(r) - r["t"] for r in rows) / len(rows), 2)}
    cl = [r for r in rows if r.get("ct") is not None]
    if cl:
        dec = [r for r in cl if act(r) != r["ct"] and r["t"] != r["ct"]]
        out["close"] = {"n": len(cl), "houseMae": round(sum(abs(act(r) - r["t"]) for r in cl) / len(cl), 2),
                        "closeMae": round(sum(abs(act(r) - r["ct"]) for r in cl) / len(cl), 2),
                        "side": {"n": len(dec), "hits": sum(1 for r in dec if (r["t"] > r["ct"]) == (act(r) > r["ct"]))}}
    return out


def hide_tuned_market():
    """model/tuned.json is loaded by pages; its comparison with betting prices moves to an unserved file."""
    t = read("model/tuned.json") or {}
    found = {lg: v["market"] for lg, v in t.items() if isinstance(v, dict) and "market" in v}
    if found:
        write("model/_tuned_market.json", {**(read("model/_tuned_market.json") or {}), **found})
        write("model/tuned.json", {lg: {k: x for k, x in v.items() if k != "market"} if isinstance(v, dict) else v for lg, v in t.items()})


def summarize(now=None):
    now = now or datetime.now(timezone.utc)
    out = {"updated": now_iso(), "leagues": {}, "excluded": []}
    stamps = [(read(f"odds/{lg}.json") or {}).get("updated") for lg in LEAGUES]
    # comparisons with betting prices go to the private data repo (track/_*, never served): pages must not load them (CLAUDE.md)
    private = {"updated": out["updated"], "marketAsOf": max((x for x in stamps if x), default=None), "leagues": {}}
    every = []
    for lg in LEAGUES:
        store = read(f"track/_picks_{lg}.json") or {}
        picks = store.get("picks", {})
        sg = (read(f"model/{lg}.json") or {}).get("sigma") or 13.0
        rows = _graded_rows(picks, sg)
        every += rows
        pending = sorted(({"id": e, "d": p["d"], "h": p["h"], "a": p["a"], "n": p.get("n", 0), "m": _agree(p, sg), "p": p["p"]}
                          for e, p in picks.items() if "hs" not in p and _parse(p["d"]) > now), key=lambda x: x["d"])
        open_now = sum(1 for p in picks.values() if "hs" not in p and _parse(p["d"]) <= now)
        entry = {"season": store.get("season"), "logging": bool(picks) or bool(store), "pendingN": len(pending), "inProgress": open_now,
                 "pending": pending[:PENDING],
                 "recent": [{k: r[k] for k in ("id", "d", "h", "a", "hs", "as", "p", "m", "n")} for r in rows[-RECENT:][::-1]],
                 "firstLogged": min((p.get("s") for p in picks.values() if p.get("s")), default=None),
                 "grid": "".join(mark(r) for r in rows),     # one character per graded pick, oldest first
                 "stats": score(rows)}
        past = []
        for f in sorted(glob.glob(str(DATA / "track" / f"_picks_{lg}_*.json"))):      # archived seasons
            mt = re.search(r"_(\d{4})\.json$", f)
            old = read(f"track/_picks_{lg}_{mt.group(1)}.json") if mt else None
            if old and old.get("picks"):
                st = score(_graded_rows(old["picks"], sg))
                past.append({"season": old.get("season"), **{k: st.get(k) for k in ("n", "decided", "hits", "acc", "brier", "homeBrier")}})
        if past:
            entry["past"] = past
        # the frozen pre-game pick for every game that has started, so a finished game's page can show what the house said
        # before it began instead of re-running today's ratings (public: no market numbers in it)
        write(f"track/pregame_{lg}.json", {"updated": out["updated"], "season": store.get("season"),
                                           "fields": ["home", "away", "pHome", "marginHome", "lastRefreshed"],
                                           "games": {e: [p["h"], p["a"], p["p"], _agree(p, sg), p.get("u") or p.get("s")]
                                                     for e, p in picks.items() if _parse(p["d"]) <= now}})
        both = [r for r in rows if r["mk"] is not None]       # graded games that also have a market number
        if both:
            private["leagues"].setdefault(lg, {})["watch"] = vs_market(both, "mk", "mp", sg, lg)
        closed = [r for r in rows if r["ck"] is not None]     # graded games with ESPN's closing line
        if closed:
            private["leagues"].setdefault(lg, {})["close"] = vs_market(closed, "ck", "cp", sg, lg)
        tl = [r for r in rows if r["t"] is not None]
        if tl:
            entry["totals"] = totals_score(tl)
            if "close" in entry["totals"]:
                private["leagues"].setdefault(lg, {})["totalsClose"] = entry["totals"].pop("close")
        out["leagues"][lg] = entry
    out["all"] = score(every)
    write("track/summary.json", out)
    write("track/_market.json", private)
    hide_tuned_market()
    return {lg: v["stats"].get("n", 0) for lg, v in out["leagues"].items()}


CLOSE_MOVE = 8      # points: closing lines never move this far from the earlier line in a real market
CLOSE_FLIP = 3      # points: and never swap favorites when both sides of the swap are bigger than this


def implausible_close(early, close):
    """True for a closing line that can't be the same game's market: it moved more than CLOSE_MOVE points from the
    earlier line logged for the game, or flipped the favorite by more than CLOSE_FLIP on both sides (audit SP-H5:
    Jackson State at Baylor 53.5 -> 33.5, Detroit Mercy at MSU 29.5 -> 40.5, Vermont at Merrimack 15.5 -> -1.5).
    With no earlier line, only an absurd spread (over 60) is rejected."""
    if close is None:
        return False
    if abs(close) > 60:
        return True
    if early is None:
        return False
    return abs(close - early) > CLOSE_MOVE or (early * close < 0 and min(abs(early), abs(close)) > CLOSE_FLIP)


def job_track():
    out = {}
    for lg in LEAGUES:
        out[lg] = update_picks(lg)
    out["graded"] = summarize()
    return out


# ---------------------------------------------------------------- backtest
def backtest(lg):
    P = M.get_params(lg)
    cache = read(f"model/_games_{lg}.json") or {}
    ev = sorted((g for g in cache.get("events", {}).values()
                 if g["done"] and not g["off"] and g.get("hs") is not None and g.get("as") is not None and (g.get("t") in (2, None))),
                key=lambda g: g["d"])
    if len(ev) < 20:
        return {"n": 0, "games": len(ev)}
    smap = M._standings_map(lg)
    members = set(M._members(lg))
    ev = [dict(g, h=M.alias(lg, g["h"]), a=M.alias(lg, g["a"])) for g in ev]
    if lg in M.PRO_ONLY:
        ev = [g for g in ev if g["h"] in members and g["a"] in members]
    M.annotate_rest(lg, ev, P)
    M.annotate_xg(lg, cache["season"], ev, P)
    group, hfa_fn, norm = M.context(lg, smap, members)
    prior = M.season_prior(lg, cache["season"], P, members, hfa_fn, norm)
    if not prior and lg == "nba":
        try:
            prior = M._nba_prior(cache["season"])
        except Exception:
            prior = {}
    key = (lambda g: g.get("wk") or g["d"][:10]) if lg in WEEKLY else (lambda g: g["d"][:10])
    slices = {}
    for g in ev:
        slices.setdefault(key(g), []).append(g)
    rows = []
    for k, batch in sorted(slices.items(), key=lambda kv: kv[1][0]["d"]):
        t0 = batch[0]["d"]
        train = [g for g in ev if g["d"] < t0]
        if len(train) < 10:
            continue
        results = [(norm(g["h"]), norm(g["a"]), M.target(g, P), g["n"], g) for g in train]
        results = [r for r in results if r[0] != r[1]]
        gp = {}
        for h, a, *_ in results:
            gp[h] = gp.get(h, 0) + 1
            gp[a] = gp.get(a, 0) + 1
        now = M.datetime.fromisoformat(t0[:16] + ":00+00:00")
        R, eff = M.ridge(results, members, hfa_fn, P["k"], prior, P.get("cap"), P.get("soft"), M.recency(P, [r[4]["d"] for r in results], now))
        for g in batch:
            h, a = M.alias(lg, g["h"]), M.alias(lg, g["a"])
            if h not in members or a not in members or h not in R or a not in R:
                continue
            ok = lambda t: gp.get(t, 0) >= P["minGp"] or t in prior
            if not (ok(h) and ok(a)):
                continue
            m = R[h] - R[a] + (0.0 if g["n"] else hfa_fn(dict(g, h=h, a=a))) + g.get("restEdge", 0.0)
            sg = P["sigma"] * (math.sqrt(1 + 1 / eff[h] + 1 / eff[a]) if P.get("pv") else 1.0)
            p = M.phi(m / sg)
            rows.append({"p": p, "res": _result(g["hs"], g["as"]), "err": (g["hs"] - g["as"]) - m, "d": g["d"]})
    if not rows:
        return {"n": 0, "games": len(ev)}
    out = score(rows)
    out.update({"from": rows[0]["d"][:10], "to": rows[-1]["d"][:10], "games": len(ev)})
    return out


def job_backtest():
    out = {"updated": now_iso(), "leagues": {}}
    brief = {}
    for lg in LEAGUES:
        try:
            out["leagues"][lg] = backtest(lg)
            brief[lg] = out["leagues"][lg].get("n", 0)
        except Exception as e:
            out["leagues"][lg] = {"n": 0, "error": str(e)[:160]}
            brief[lg] = f"error: {e}"[:120]
    write("track/backtest.json", out)
    return brief
