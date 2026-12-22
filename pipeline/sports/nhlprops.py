"""NHL player shots on goal (the "board"), from the NHL's own free box scores. Walk-forward like the NFL board: every
game is projected only from games before it.

  shots = (player's shots per minute, recency weighted, pulled toward his position's league rate)
        x (expected ice time, recency weighted, pulled toward the position's average)
        x (opponent's shots allowed relative to the league, shrunk) x a small home/away factor

The chance of each shot count is not a formula: it is how often players with projections of that size actually
finished with 0, 1, 2 ... shots in the previous three seasons (twelve projection bands). On held-out seasons that
beat a plain Poisson and negative binomial, and the "1+ ... 5+" chances matched results within a point.

  data/sports/props/nhl.json   (history/nhl_skaters_{year}.json holds the box scores)"""
import collections
import time
from datetime import datetime, timedelta, timezone

import math
import numpy as np
from zoneinfo import ZoneInfo

from .common import get, now_iso, read, write

HL_R, HL_T = 30.0, 8.0          # half-lives in games: shot rate, ice time
KM, KT, K_OPP = 150.0, 4.0, 8.0     # KM was 300 until Nov 20, 2026: 150 scored better in both held-out seasons and shrank the theory-lab gaps
K = 10                          # shot counts above this are pooled ("10+")
QS = [.08, .16, .25, .33, .42, .5, .58, .67, .75, .83, .9, .94, .97, .985, .995]   # band edges as quantiles of projected shots; finer at the top, where the stars are
NBANDS = len(QS) + 1
ESPN2NHL = {"TB": "TBL", "NJ": "NJD", "SJ": "SJS", "LA": "LAK", "UTAH": "UTA"}
KG, HL_G, HL_S, KS = 250.0, 80.0, 60.0, 800.0   # shooting-pct pseudo-shots and half-life; goalie half-life and pseudo-shots
KSAVE = 50                                            # save counts above this are pooled
OUT_STATUS = {"Out", "Injured Reserve", "Doubtful", "Suspension"}


def _toi(s):
    p = str(s or "0:00").split(":")
    return int(p[0]) * 60 + int(p[1]) if len(p) == 2 and p[0].isdigit() else 0


def collect_current(cur, budget=240):
    """Add any newly finished games of the current season to history/nhl_skaters_{cur}.json (a handful per day)."""
    name = f"history/nhl_skaters_{cur}.json"
    store = read(name) or {"year": cur, "g": {}}
    t0, added, idle = time.time(), 0, 0
    top = max([int(g[-4:]) for g in store["g"]] + [0])
    # games numbered below the newest saved one can finish later (late starts, postponements): ask for those again first,
    # or they stay missing for good. Only games past the newest one count toward giving up.
    gaps = [n for n in range(1, top) if f"{cur - 1}02{n:04d}" not in store["g"]]
    for n in gaps + list(range(top + 1, 1500)):
        if time.time() - t0 >= budget or idle >= 12:
            break
        gid = f"{cur - 1}02{n:04d}"
        try:
            b = get(f"https://api-web.nhle.com/v1/gamecenter/{gid}/boxscore", timeout=30)
        except Exception:
            idle += n > top
            continue
        if b.get("gameState") not in ("OFF", "FINAL"):
            idle += n > top
            continue
        idle = 0
        pg = b.get("playerByGameStats") or {}

        def sk(side):
            return [[x.get("playerId"), (x.get("name") or {}).get("default"), x.get("position"), _toi(x.get("toi")), x.get("sog") or 0,
                     x.get("goals") or 0, x.get("assists") or 0] for grp in ("forwards", "defense") for x in ((pg.get(side) or {}).get(grp) or [])]
        store["g"][gid] = [b.get("gameDate"), (b.get("homeTeam") or {}).get("abbrev"), (b.get("awayTeam") or {}).get("abbrev"), sk("homeTeam"), sk("awayTeam")]
        added += 1
    if added:
        write(name, store)
    return added


class State:
    def __init__(self):
        self.P = collections.defaultdict(lambda: {"sog": 0.0, "min": 0.0, "toi": 0.0, "n": 0.0, "g": 0.0, "s": 0.0, "gp": 0, "team": None, "name": None, "pos": "F", "tgp": 0, "moved": False})
        self.TA = collections.defaultdict(lambda: [0.0, 0.0])
        self.SF = collections.defaultdict(lambda: [0.0, 0.0])
        self.G = {}
        self.lgs = [0.0, 0.0]; self.lsv = [0.0, 0.0]
        self.lastgk = {}
        self.lastdate = {}
        self.fG, self.fS = 0.5 ** (1 / HL_G), 0.5 ** (1 / HL_S)
        self.lgp = {"F": [0.0, 0.0], "D": [0.0, 0.0]}
        self.lgt = {"F": [0.0, 0.0], "D": [0.0, 0.0]}
        self.tl = [0.0, 0.0]
        self.recent = collections.defaultdict(lambda: collections.deque(maxlen=3))   # team -> last 3 games' player sets
        self.fR, self.fT = 0.5 ** (1 / HL_R), 0.5 ** (1 / HL_T)

    def mu(self, pid, p, opp, home):
        st = self.P[pid]
        tav = (self.tl[0] / self.tl[1]) if self.tl[1] > 0 else 30.0
        ta = self.TA[opp]
        of = ((ta[0] + K_OPP * tav) / (ta[1] + K_OPP)) / tav
        r0 = self.lgp[p][0] / self.lgp[p][1] if self.lgp[p][1] > 0 else (0.07 if p == "D" else 0.11)
        t0 = self.lgt[p][0] / self.lgt[p][1] if self.lgt[p][1] > 0 else (21.0 if p == "D" else 15.0)
        rate = (st["sog"] + KM * r0) / (st["min"] + KM)
        toi = (st["toi"] + KT * t0) / (st["n"] + KT)
        self.parts = (rate, of)
        return rate * toi * of * (1.03 if home else 0.97), toi

    def gmu(self, pid, mu):
        """Expected goals = expected shots x his own shooting percentage (pulled toward the league's)."""
        st = self.P[pid]
        p0 = self.lgs[0] / self.lgs[1] if self.lgs[1] > 0 else 0.10
        return mu * (st["g"] + KG * p0) / (st["s"] + KG)

    def gk_mu(self, gid_, team, opp, home):
        """Shots the goalie's team will face (the opponent's shots for x this team's shots allowed, relative to the league) and his save pct."""
        sf_avg = self.tl[0] / self.tl[1] if self.tl[1] > 0 else 29.0
        o, t = self.SF[opp], self.TA[team]
        of = ((o[0] + 8 * sf_avg) / (o[1] + 8)) / sf_avg
        df = ((t[0] + 8 * sf_avg) / (t[1] + 8)) / sf_avg
        sh = sf_avg * of * df * (0.985 if home else 1.015)
        sv0 = self.lsv[0] / self.lsv[1] if self.lsv[1] > 0 else 0.905
        g = self.G.get(gid_, [0.0, 0.0, 0])
        sv = (g[1] + KS * sv0) / (g[0] + KS)
        return sh, sv, g[2]

    def gk_update(self, team, gs):
        for g in gs:
            if g[3] <= 0 or g[4] is None:
                continue
            st = self.G.setdefault(g[0], [0.0, 0.0, 0])
            st[0] = st[0] * self.fG + g[4]; st[1] = st[1] * self.fG + g[5]; st[2] += 1
            self.lsv[0] += g[5]; self.lsv[1] += g[4]
            if g[2] and g[3] > 1200:
                self.lastgk.setdefault(team, collections.deque(maxlen=10)).append((g[0], g[1]))

    def update(self, h, a, hs, as_, dt=None):
        self.lastdate[h] = self.lastdate[a] = dt
        for sk, team, opp in ((hs, h, a), (as_, a, h)):
            ts = sum(x[4] for x in sk)
            seen = set()
            for pid, name, pos, sec, sog, g_, a_ in sk:
                if sec <= 0:
                    continue
                p = "D" if pos == "D" else "F"
                st = self.P[pid]
                st["sog"] = st["sog"] * self.fR + sog
                st["min"] = st["min"] * self.fR + sec / 60.0
                st["toi"] = st["toi"] * self.fT + sec / 60.0
                st["n"] = st["n"] * self.fT + 1.0
                st["g"] = st["g"] * self.fS + g_; st["s"] = st["s"] * self.fS + sog
                self.lgs[0] += g_; self.lgs[1] += sog
                if st["team"] is not None and st["team"] != team:
                    st["tgp"] = 0; st["moved"] = True
                st["tgp"] += 1
                st["gp"] += 1; st["team"] = team; st["name"] = name; st["pos"] = p
                self.lgp[p][0] += sog; self.lgp[p][1] += sec / 60.0
                self.lgt[p][0] += sec / 60.0; self.lgt[p][1] += 1
                seen.add(pid)
            self.recent[team].append(seen)
            sf = self.SF[team]
            sf[0] = sf[0] * self.fR + ts; sf[1] = sf[1] * self.fR + 1
            ta = self.TA[opp]
            ta[0] = ta[0] * self.fR + ts; ta[1] = ta[1] * self.fR + 1
            self.tl[0] += ts; self.tl[1] += 1


def _tables(rows, years):
    mu = np.array([r[1] for r in rows if r[0] in years]); a = np.minimum(np.array([r[2] for r in rows if r[0] in years]), K).astype(int)
    edges = np.quantile(mu, QS)
    pmf = []
    for b in range(NBANDS):
        lo = -np.inf if b == 0 else edges[b - 1]; hi = np.inf if b == NBANDS - 1 else edges[b]
        k = (mu >= lo) & (mu < hi)
        c = np.bincount(a[k], minlength=K + 1) + 0.5
        pmf.append(c / c.sum())
    return edges, pmf


def _goal_table(rows, years, nb=12):
    """Chance of scoring at least once, by band of expected goals (expected shots x his shooting percentage)."""
    g = np.array([r[5] for r in rows if r[0] in years]); f = np.array([r[6] for r in rows if r[0] in years], float)
    e = np.quantile(g, np.linspace(0, 1, nb + 1)[1:-1])
    rate = []
    for b in range(nb):
        k = (g >= (-np.inf if b == 0 else e[b - 1])) & (g < (np.inf if b == nb - 1 else e[b]))
        rate.append(float(f[k].mean()))
    return e, rate


def _gk_tables(grows, years, nb=14):
    mu = np.array([r[1] for r in grows if r[0] in years]); a = np.minimum(np.array([r[2] for r in grows if r[0] in years]), KSAVE).astype(int)
    e = np.quantile(mu, np.linspace(0, 1, nb + 1)[1:-1])
    pm = []
    for b in range(nb):
        k = (mu >= (-np.inf if b == 0 else e[b - 1])) & (mu < (np.inf if b == nb - 1 else e[b]))
        c = np.bincount(a[k], minlength=KSAVE + 1) + 0.05
        pm.append(c / c.sum())
    return e, pm


def _rps(p, a):
    c = np.cumsum(p)
    return float(np.sum((c - (np.arange(K + 1) >= min(a, K))) ** 2))


def _score(items, pos_toi=None):
    """items = [(pmf, actual)] -> ranked probability score (like CRPS for counts) and how the 1+..5+ chances compare with results."""
    if not items:
        return None
    r = sum(_rps(p, a) for p, a in items) / len(items)
    lad = []
    for k in range(1, 6):
        pr = np.mean([np.cumsum(p[::-1])[::-1][k] for p, a in items]); ac = np.mean([a >= k for p, a in items])
        lad.append({"k": k, "pred": round(float(pr), 3), "act": round(float(ac), 3)})
    return {"n": len(items), "rps": round(r, 4), "ladder": lad}


def _poisson(mu):
    """Poisson chances of 0..K shots, with everything above K folded into K."""
    k = np.arange(K + 1)
    lg = k * np.log(max(mu, 1e-6)) - mu - np.array([math.lgamma(i + 1) for i in k])
    p = np.exp(lg); p[K] += max(0.0, 1 - p.sum())
    return p


THEORIES = [
    ("b2b", "Second night of a back-to-back", "His team also played yesterday. Theory: tired legs, fewer shots."),
    ("hot", "Hot hand", "His last five games averaged at least one shot more than his season. Theory: ride the streak."),
    ("cold", "Cold spell", "His last five games averaged at least one shot fewer than his season. Theory: fade him (or: due to bounce back)."),
    ("zero", "Shut out last game", "He had zero shots last game. Theory: he bounces back."),
    ("big", "Coming off a big night", "He had five or more shots last game. Theory: it carries over."),
    ("road", "On the road", "Away game. Theory: road skaters shoot less than projected, even after the model's home adjustment."),
]


class _Tags:
    """Situations at game time, from earlier games only: back-to-backs and recent form."""

    def __init__(self):
        self.last_day = {}
        self.recent = collections.defaultdict(lambda: collections.deque(maxlen=5))
        self.seas = collections.defaultdict(lambda: [None, 0, 0])

    def tags(self, pid, team, dt, y, home=None):
        out = []
        if team and self.last_day.get(team) == (datetime.fromisoformat(dt[:10]).date() - timedelta(days=1)).isoformat():
            out.append("b2b")
        r, se = self.recent[pid], self.seas[pid]
        if r:
            if r[-1] == 0:
                out.append("zero")
            elif r[-1] >= 5:
                out.append("big")
        if len(r) == 5 and se[0] == y and se[2] >= 10:
            avg, m5 = se[1] / se[2], sum(r) / 5
            if m5 >= avg + 1:
                out.append("hot")
            elif m5 <= avg - 1:
                out.append("cold")
        if home == 0:
            out.append("road")
        return tuple(out)

    def update(self, h, a, hs, as_, dt, y):
        for team, sk in ((h, hs), (a, as_)):
            self.last_day[team] = dt[:10]
            for pid, name, pos, sec, sog, g_, a_ in sk:
                if sec <= 0:
                    continue
                self.recent[pid].append(sog)
                se = self.seas[pid]
                if se[0] != y:
                    se[:] = [y, 0, 0]
                se[1] += sog; se[2] += 1


def _theories(items):
    """items = [(tags, pmf, projected, actual)] -> per theory: does the situation beat (or trail) the projection?"""
    out = []
    for key, name, desc in THEORIES:
        g = [(p, m, a) for t, p, m, a in items if key in t]
        if len(g) < 30:
            out.append({"key": key, "name": name, "desc": desc, "n": len(g)})
            continue
        res = np.array([a - m for p, m, a in g], float)
        p3 = float(np.mean([p[3:].sum() for p, m, a in g])); a3 = float(np.mean([a >= 3 for p, m, a in g]))
        out.append({"key": key, "name": name, "desc": desc, "n": len(g), "proj": round(float(np.mean([m for p, m, a in g])), 2), "act": round(float(np.mean([a for p, m, a in g])), 2),
                    "diff": round(float(res.mean()), 3), "z": round(float(res.mean() / (res.std(ddof=1) / np.sqrt(len(res)))), 2) if res.std() > 0 else 0.0,
                    "p3": round(p3, 3), "a3": round(a3, 3)})
    return out


SIZE_BINS = [(0, 1), (1, 1.5), (1.5, 2), (2, 2.5), (2.5, 3), (3, 3.5), (3.5, 99)]


def _by_size(pairs):
    """[(projected, actual)] grouped by projection size: does a 3-shot projection average 3 shots?"""
    out = []
    for lo, hi in SIZE_BINS:
        g = [(m, a) for m, a in pairs if lo <= m < hi]
        if len(g) >= 20:
            out.append({"lo": lo, "hi": hi, "n": len(g), "proj": round(float(np.mean([m for m, a in g])), 2), "act": round(float(np.mean([a for m, a in g])), 2),
                        "mae": round(float(np.mean([abs(a - m) for m, a in g])), 2)})
    return out


def _et_day(start_utc):
    """The NHL files games under the local (Eastern) date; ESPN's start time is UTC."""
    return datetime.fromisoformat(start_utc).replace(tzinfo=timezone.utc).astimezone(ZoneInfo("America/New_York")).date().isoformat()


def _log_and_grade(cur, props, games, pmf, names=None):
    """Keep each pre-game projection (the last made before the game starts wins) and grade it from the box score once the
    game is final. This is the real, un-back-filled record: data/sports/track/_props_nhl.json."""
    store = read("track/_props_nhl.json") or {}
    if store.get("season") != cur:
        store = {"season": cur, "log": {}}
    log = store["log"]
    for r in props:
        if r.get("locked"):
            continue
        k = f"{r['espn']}|{r['pid']}"
        if "act" not in log.get(k, {}):
            log[k] = {"d": _et_day(r["start"]), "t": r["team"], "o": r["opp"], "b": r["band"], "m": r["mean"], "pid": r["pid"], "n": r["player"], "tg": r.get("tg", [])}
    byday = collections.defaultdict(list)
    for dt, y, gid, h, a, hs, as_ in games:
        if y == cur:
            byday[dt].append((h, a, hs, as_))
    shots = {}
    for dt, items in byday.items():
        for h, a, hs, as_ in items:
            for sk, team in ((hs, h), (as_, a)):
                for x in sk:
                    shots[(dt, ESPN2NHL.get(team, team), x[0])] = x[4]
    for k, e in log.items():
        if "act" in e:
            continue
        v = shots.get((e["d"], ESPN2NHL.get(e["t"], e["t"]), e["pid"]))
        if v is not None:
            e["act"] = v
    write("track/_props_nhl.json", store)
    g = [(pmf[e["b"]], e["act"]) for e in log.values() if e.get("act") is not None]
    out = _score(g)
    if out:
        out["pending"] = sum(1 for e in log.values() if "act" not in e)
        # yesterday's board and a 7-day report, from the same graded log
        graded = [e for e in log.values() if e.get("act") is not None]
        today_et = datetime.now(ZoneInfo("America/New_York")).date().isoformat()
        days = sorted({e["d"] for e in graded if e["d"] < today_et})   # full days only: tonight's games are still being played
        def pit(pm, a):
            return float(sum(pm[:a]) + 0.5 * pm[a]) if a < len(pm) else 1.0
        def dayrow(e):
            pm = pmf[e["b"]]; a = min(e["act"], len(pm) - 1)
            return {"player": e.get("n") or (names or {}).get(e["pid"]) or "", "team": e["t"], "opp": e["o"], "mean": e["m"], "mode": int(np.argmax(pm)), "act": e["act"],
                    "pit": round(pit(pm, a), 3), "p90": next((i for i in range(len(pm)) if sum(pm[:i + 1]) >= 0.9), len(pm) - 1)}
        if days:
            last = days[-1]
            ys = sorted((dayrow(e) for e in graded if e["d"] == last), key=lambda r: -r["mean"])
            out["yesterday"] = {"day": last, "n": len(ys), "rows": [r for r in ys if r["player"]][:40],
                                "within1": round(float(np.mean([abs(r["act"] - r["mean"]) <= 1 for r in ys])), 3), "mae": round(float(np.mean([abs(r["act"] - r["mean"]) for r in ys])), 2)}
            wk = []
            for d in days[-7:]:
                ge = [e for e in graded if e["d"] == d]
                sc = _score([(pmf[e["b"]], e["act"]) for e in ge])
                wk.append({"day": d, "n": len(ge), "mae": round(float(np.mean([abs(e["act"] - e["m"]) for e in ge])), 2), "bias": round(float(np.mean([e["act"] - e["m"] for e in ge])), 2),
                           "rps": sc["rps"] if sc else None, "l3": [round(float(np.mean([pmf[e["b"]][3:].sum() for e in ge])), 3), round(float(np.mean([e["act"] >= 3 for e in ge])), 3)]})
            out["week"] = wk
            out["bySize"] = _by_size([(e["m"], e["act"]) for e in graded])
            # theories tracked forward only: entries logged after tags were added carry "tg"; older ones are left out, not back-filled
            fw = [e for e in graded if "tg" in e]
            out["theories"] = {"since": min((e["d"] for e in fw), default=None), "rows": _theories([(tuple(e["tg"]), pmf[e["b"]], e["m"], e["act"]) for e in fw])}
            wkly = collections.defaultdict(list)
            for e in graded:
                d0 = datetime.fromisoformat(e["d"]).date()
                wkly[(d0 - timedelta(days=d0.weekday())).isoformat()].append(e)
            out["weeks"] = [{"week": w, "n": len(v), "mae": round(float(np.mean([abs(e["act"] - e["m"]) for e in v])), 2), "bias": round(float(np.mean([e["act"] - e["m"] for e in v])), 2),
                             "rps": _score([(pmf[e["b"]], e["act"]) for e in v])["rps"], "poisson": round(float(np.mean([_rps(_poisson(e["m"]), e["act"]) for e in v])), 4)}
                            for w, v in sorted(wkly.items(), reverse=True)]
    return out


def _trend(games, cur):
    """Per team: this season and the last 15 / 10 / 5 games, per game: goals for and against, shots for and against, shot
    difference, each with its league rank (1 = best). From the same box scores; shots are shots on goal, all situations."""
    per = collections.defaultdict(list)
    prior = collections.defaultdict(list)
    for dt, y, gid, h, a, hs, as_ in sorted(g for g in games if g[1] in (cur, cur - 1)):
        sh_h, sh_a = sum(x[4] for x in hs), sum(x[4] for x in as_)
        go_h, go_a = sum(x[5] for x in hs), sum(x[5] for x in as_)
        d = per if y == cur else prior
        d[h].append((go_h, go_a, sh_h, sh_a)); d[a].append((go_a, go_h, sh_a, sh_h))
    out = {}
    for t, g in per.items():
        out[t] = {}
        for name, n in (("season", None), ("l30", 30), ("l15", 15), ("l10", 10), ("l5", 5)):
            w = g if n is None else g[-n:]
            m = np.mean(np.array(w, float), axis=0)
            out[t][name] = {"gp": len(w), "gf": round(float(m[0]), 2), "ga": round(float(m[1]), 2), "sf": round(float(m[2]), 1), "sa": round(float(m[3]), 1), "sd": round(float(m[2] - m[3]), 1)}
        if prior.get(t):
            m = np.mean(np.array(prior[t], float), axis=0)
            out[t]["last"] = {"gp": len(prior[t]), "gf": round(float(m[0]), 2), "ga": round(float(m[1]), 2), "sf": round(float(m[2]), 1), "sa": round(float(m[3]), 1), "sd": round(float(m[2] - m[3]), 1)}
    for name in ("season", "last", "l30", "l15", "l10", "l5"):
        if name == "last" and not all("last" in v for v in out.values()):
            continue
        for k, rev in (("gf", True), ("ga", False), ("sf", True), ("sa", False), ("sd", True)):
            order = sorted((t for t in out if name in out[t]), key=lambda t: out[t][name][k], reverse=rev)
            for i, t in enumerate(order):
                out[t][name]["r" + k] = 1 + sum(1 for u in order if (out[u][name][k] > out[t][name][k] if rev else out[u][name][k] < out[t][name][k]))
    write("model/nhl_trend.json", {"season": cur, "updated": now_iso(), "teams": out})
    return len(out)


def job_props():
    cur = (read("model/nhl.json") or {}).get("season")
    if not cur:
        raise RuntimeError("no NHL season in model/nhl.json")
    added = collect_current(cur)
    games = []
    for y in range(cur - 3, cur + 1):
        d = (read(f"history/nhl_skaters_{y}.json") or {}).get("g") or {}
        games += [(v[0], y, gid, v[1], v[2], v[3], v[4]) for gid, v in d.items()]
    games.sort()
    gl = {}
    for y in range(cur - 3, cur + 1):
        gl.update((read(f"history/nhl_goalies_{y}.json") or {}).get("g") or {})
    S = State()
    rows, grows = [], []
    TT = _Tags()
    ppg = {}
    for y in range(cur - 3, cur + 1):
        ppg.update((read(f"history/nhl_pptoi_{y}.json") or {}).get("g") or {})
    PPS = collections.defaultdict(lambda: [0.0, 0.0])          # recent power-play seconds per game (half-life 5 games): display only
    for dt, y, gid, h, a, hs, as_ in games:
        if gid in gl:
            for team, opp, home, gs in ((h, a, 1, gl[gid][3]), (a, h, 0, gl[gid][4])):
                st_ = [g for g in gs if g[2] and g[3] > 1200 and g[4] is not None]
                if st_:
                    sh, sv, gp_ = S.gk_mu(st_[0][0], team, opp, home)
                    if gp_ >= 3:
                        grows.append((y, sh * sv, st_[0][5]))
        for sk, opp, home in ((hs, a, 1), (as_, h, 0)):
            for pid, name, pos, sec, sog, g_, a_ in sk:
                if sec <= 0:
                    continue
                st = S.P[pid]
                if st["gp"] < 5:
                    continue
                mu, toi = S.mu(pid, "D" if pos == "D" else "F", opp, home)
                rows.append((y, mu, sog, "D" if pos == "D" else "F", toi, S.gmu(pid, mu), 1 if g_ >= 1 else 0, TT.tags(pid, h if home else a, dt, y, home)))
        TT.update(h, a, hs, as_, dt, y)
        pg_ = ppg.get(str(gid))
        if pg_:
            for sk in (hs, as_):
                for pid, name, pos, sec, sog, g_, a_ in sk:
                    v = pg_.get(str(pid))
                    if sec > 0 and v:
                        q = PPS[pid]; q[0] = q[0] * 0.87 + v[1]; q[1] = q[1] * 0.87 + 1
        S.update(h, a, hs, as_, dt)
        if gid in gl:
            S.gk_update(h, gl[gid][3]); S.gk_update(a, gl[gid][4])
    years = {y for y in range(cur - 3, cur)}
    edges, pmf = _tables(rows, years | {cur})
    band = lambda m: int(np.searchsorted(edges, m, side="right"))
    # held-out check: each of the last two completed seasons scored with tables from the seasons before it
    back = {}
    th_items = []
    for ty in (cur - 2, cur - 1):
        e2, p2 = _tables(rows, {y for y in range(cur - 3, cur + 1) if y < ty} or {ty})
        te = [(p2[int(np.searchsorted(e2, r[1], side="right"))], r[2]) for r in rows if r[0] == ty]
        # baseline: position and ice-time band only
        tr = [r for r in rows if r[0] < ty]
        base = collections.defaultdict(lambda: np.full(K + 1, 0.5))
        for r in tr:
            base[(r[3], int(r[4] // 3))][min(r[2], K)] += 1
        bs = [_rps(base[(r[3], int(r[4] // 3))] / base[(r[3], int(r[4] // 3))].sum(), r[2]) for r in rows if r[0] == ty and (r[3], int(r[4] // 3)) in base]
        s = _score(te)
        if s:
            s["baselineRps"] = round(float(np.mean(bs)), 4) if bs else None
            # the textbook alternative: a Poisson count around the same projection (what many prop models use)
            tst = [r for r in rows if r[0] == ty]
            s["poissonRps"] = round(float(np.mean([_rps(_poisson(r[1]), r[2]) for r in tst])), 4)
            s["bySize"] = _by_size([(r[1], r[2]) for r in tst])
            back[str(ty)] = s
            th_items.extend((r[7], p2[int(np.searchsorted(e2, r[1], side="right"))], r[1], r[2]) for r in tst)
    # this season so far, scored with the tables above (which already include it, so this is the in-sample view; the backtest is the fair test)
    live = _score([(pmf[band(r[1])], r[2]) for r in rows if r[0] == cur])
    # anytime goal and goalie saves: same walk-forward standard
    gedges, grate = _goal_table(rows, years | {cur})
    gband = lambda m: int(np.searchsorted(gedges, m, side="right"))
    kedges, kpmf = _gk_tables(grows, years | {cur})
    kband = lambda m: int(np.searchsorted(kedges, m, side="right"))
    back_g, back_k = {}, {}
    for ty in (cur - 2, cur - 1):
        yrs = {y for y in range(cur - 3, cur + 1) if y < ty}
        if yrs and any(r[0] == ty for r in rows):
            e2, r2 = _goal_table(rows, yrs)
            te = [r for r in rows if r[0] == ty]
            pr = np.array([r2[int(np.searchsorted(e2, r[5], side="right"))] for r in te]); yv = np.array([r[6] for r in te], float)
            lg_ = float(np.mean([r[6] for r in rows if r[0] in yrs]))
            back_g[str(ty)] = {"n": len(te), "brier": round(float(np.mean((pr - yv) ** 2)), 5), "leagueBrier": round(float(np.mean((lg_ - yv) ** 2)), 5),
                               "calib": [{"lo": lo, "hi": hi, "n": int(((pr >= lo) & (pr < hi)).sum()), "pred": round(float(pr[(pr >= lo) & (pr < hi)].mean()), 3), "act": round(float(yv[(pr >= lo) & (pr < hi)].mean()), 3)}
                                         for lo, hi in ((0, .1), (.1, .2), (.2, .3), (.3, 1)) if ((pr >= lo) & (pr < hi)).sum() > 50]}
        gr = [r for r in grows if r[0] == ty]
        if yrs and len(gr) > 200 and sum(1 for r in grows if r[0] in yrs) > 500:
            e3, p3 = _gk_tables(grows, yrs)
            items = [(p3[int(np.searchsorted(e3, r[1], side="right"))], r[2]) for r in gr]
            sc = collections.Counter(min(r[2], KSAVE) for r in grows if r[0] in yrs)
            lgp_ = np.array([sc.get(i, 0) + 0.05 for i in range(KSAVE + 1)], float); lgp_ /= lgp_.sum()
            lad = [{"k": k, "pred": round(float(np.mean([np.cumsum(p[::-1])[::-1][k] for p, a in items])), 3), "act": round(float(np.mean([a >= k for p, a in items])), 3)} for k in (20, 25, 30, 35)]
            rp = lambda pm_, a: float(np.sum((np.cumsum(pm_) - (np.arange(KSAVE + 1) >= min(a, KSAVE))) ** 2))
            back_k[str(ty)] = {"n": len(items), "rps": round(float(np.mean([rp(p, a) for p, a in items])), 3), "baselineRps": round(float(np.mean([rp(lgp_, a) for p, a in items])), 3), "ladder": lad}
    # upcoming games
    ev = (read("model/_games_nhl.json") or {}).get("events", {})
    teams = {t["id"]: t["abbr"] for t in ((read("teams.json") or {}).get("leagues") or {}).get("nhl", [])}
    inj = (read("injuries/nhl.json") or {}).get("teams", {})
    norm = lambda s: "".join(c for c in (s or "").lower() if c.isalpha())
    key = lambda full: (norm(full.split()[-1]), norm(full.split()[0])[:1]) if full else None
    now16 = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M")
    horizon = (datetime.now(timezone.utc) + timedelta(hours=40)).strftime("%Y-%m-%dT%H:%M")
    out_by_team = {teams.get(t, t): {key(r["name"]) for r in rs if r.get("status") in OUT_STATUS and r.get("pos") != "G"} for t, rs in inj.items()}
    props = []
    for eid, e in sorted(ev.items(), key=lambda kv: kv[1]["d"]):
        if e.get("done") or not (now16 <= e["d"] <= horizon):
            continue
        ha, aa = teams.get(e["h"]), teams.get(e["a"])
        if not ha or not aa:
            continue
        for team_e, opp_e, home in ((ha, aa, 1), (aa, ha, 0)):
            team, opp = ESPN2NHL.get(team_e, team_e), ESPN2NHL.get(opp_e, opp_e)
            pool = set().union(*S.recent[team]) if S.recent[team] else set()
            for pid in pool:
                st = S.P[pid]
                if st["team"] != team or st["gp"] < 5:
                    continue
                nm = st["name"] or ""
                parts = nm.replace(".", ". ").split()
                if parts and (norm(parts[-1]), norm(parts[0])[:1]) in out_by_team.get(team_e, set()):
                    continue
                mu, toi = S.mu(pid, st["pos"], opp, home)
                if toi < 8.0:
                    continue
                rec = list(S.recent[team])
                flag = None
                if rec and pid not in rec[-1]:
                    miss = 1
                    while miss < len(rec) and pid not in rec[-1 - miss]:
                        miss += 1
                    flag = "Missed the last %d game%s" % (miss, "" if miss == 1 else "s") if miss < len(rec) or len(rec) < 3 else "Missed the last 3+ games"
                elif len(rec) > 1 and any(pid not in r_ for r_ in rec[:-1]):
                    flag = "Back from a short absence"
                if flag is None and st["moved"] and st["tgp"] <= 10:
                    flag = "New team (%d games)" % st["tgp"]
                if flag is None and st["gp"] < 20:
                    flag = "Small sample (%d games)" % st["gp"]
                props.append({"pid": pid, **({"flag": flag} if flag else {}), "player": nm, "pos": st["pos"], "team": team_e, "opp": opp_e, "home": bool(home), "espn": eid, "mean": round(float(mu), 2),
                              "band": band(mu), "toi": round(float(toi), 1), "start": e["d"], "spm": round(float(S.parts[0]), 3), "of": round(float(S.parts[1]), 3), "tg": list(TT.tags(pid, team, _et_day(e["d"]), cur, home)), **({"pp": round(PPS[pid][0] / PPS[pid][1] / 60, 1)} if PPS[pid][1] else {}),
                              "pg": round(grate[gband(S.gmu(pid, mu))], 3), "gx": round(float(S.gmu(pid, mu)), 2)})
    _trend(games, cur)
    goalies = []
    out_g = {teams.get(t, t): {key(r["name"]) for r in rs if r.get("status") in OUT_STATUS and r.get("pos") == "G"} for t, rs in inj.items()}
    for eid, e in sorted(ev.items(), key=lambda kv: kv[1]["d"]):
        if e.get("done") or not (now16 <= e["d"] <= horizon):
            continue
        ha, aa = teams.get(e["h"]), teams.get(e["a"])
        if not ha or not aa:
            continue
        day = _et_day(e["d"])
        for team_e, opp_e, home in ((ha, aa, 1), (aa, ha, 0)):
            team, opp = ESPN2NHL.get(team_e, team_e), ESPN2NHL.get(opp_e, opp_e)
            q = list(S.lastgk.get(team) or [])
            if not q:
                continue
            q = [x for x in q if not ((norm(x[1].replace(".", ". ").split()[-1]), norm(x[1].replace(".", ". ").split()[0])[:1]) in out_g.get(team_e, set()))]
            if not q:
                continue
            pick, note = q[-1], "started the last game"
            yday = (datetime.fromisoformat(day) - timedelta(days=1)).date().isoformat()
            if S.lastdate.get(team) == yday:
                others = collections.Counter(x[0] for x in q if x[0] != pick[0])
                if others:
                    pid2 = others.most_common(1)[0][0]
                    pick = next(x for x in q if x[0] == pid2); note = "second game in two nights: backup likely"
                else:
                    note = "second game in two nights"
            sh, sv, gp_ = S.gk_mu(pick[0], team, opp, bool(home))
            if gp_ < 3:
                continue
            goalies.append({"pid": pick[0], "player": pick[1], "team": team_e, "opp": opp_e, "home": bool(home), "espn": eid, "shots": round(float(sh), 1), "sv": round(float(sv), 3),
                            "mean": round(float(sh * sv), 1), "band": kband(sh * sv), "note": note, "start": e["d"]})
    livelog = _log_and_grade(cur, props, games, pmf, {pid: v['name'] for pid, v in S.P.items() if v['name']})
    # keep numbers of games that have started for four days so their pages still show them
    prev = read("props/nhl.json") or {}
    since = (datetime.now(timezone.utc) - timedelta(days=4)).strftime("%Y-%m-%dT%H:%M")
    fresh = {r["espn"] for r in props}
    props += [dict(r, locked=True) for r in prev.get("props") or [] if r["espn"] not in fresh and since <= (ev.get(r["espn"]) or {}).get("d", "") <= now16]
    props.sort(key=lambda r: (r["espn"], -r["mean"]))
    write("props/nhl.json", {"season": cur, "updated": now_iso(), "props": props, "pmf": [[round(float(x), 4) for x in p] for p in pmf], "kmax": K,
                             "live": live, "liveLog": livelog, "backtest": back, "edges": [round(float(x), 3) for x in edges], "theories": _theories(th_items), "goalies": goalies, "gpmf": [[round(float(x), 4) for x in p] for p in kpmf],
                             "backtestGoals": back_g, "backtestSaves": back_k, "source": "NHL box scores (api-web.nhle.com)"})
    nhl_out = read("props/nhl.json", {}) or {}
    # the track record page needs only these parts: a slim copy instead of the whole file (audit S-M5)
    write("props/nhl_track.json", dict({k: nhl_out.get(k) for k in ("season", "updated", "liveLog", "backtest", "backtestGoals", "backtestSaves", "theories", "source")},
                                       propsN=len(nhl_out.get("props") or [])))
    # the Sports front page shows only yesterday's grading: a few KB instead of the whole file (audit S-M5)
    write("props/nhl_yesterday.json", {"updated": now_iso(), "yesterday": (livelog or {}).get("yesterday")})
    return {"added": added, "rows": len(rows), "props": len(props), "back": back, "live": live}
