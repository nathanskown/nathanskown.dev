"""Slow-changing ESPN data, saved as small JSON files the pages read directly:

  data/sports/teams.json             every team in every team league (ids, names, colours, logos, group)
  data/sports/standings/{lg}.json    division/conference tables, slimmed to what the pages show
  data/sports/injuries/{lg}.json     pro injury reports keyed by ESPN team id (status and body part only)
  data/sports/leaders/{lg}.json      pro team stat leaders, athlete names resolved

Live scores and game pages do not come from here; the Worker passes those through from ESPN.
ESPN's written injury notes and recaps are editorial text and are deliberately not copied."""
import re

from .common import ESPN, ESPN_V2, get, read, write
from .leagues import LEAGUES, PRO, TEAM_LEAGUES, path

CORE = "https://sports.core.api.espn.com/v2/sports/"


# ---------------------------------------------------------------- season info
def season_info(lg):
    """{year, type} of the league's current season according to its scoreboard."""
    L = LEAGUES[lg]
    params = {"groups": L["groups"]} if L.get("groups") else None
    d = get(ESPN + path(lg) + "/scoreboard", params)
    s = d["leagues"][0]["season"]
    return {"year": int(s["year"]), "type": int(s["type"]["type"]), "label": s.get("displayName"),
            "calendar": d["leagues"][0].get("calendar") or [], "calendarType": d["leagues"][0].get("calendarType")}


# ---------------------------------------------------------------- standings
def _num(v):
    try:
        return float(str(v).replace("+", "").replace("%", ""))
    except (TypeError, ValueError):
        return None


def _rec_pct(s):
    """'6-1-1, 13 PTS' / '4-0' -> win share (ties/OT losses count half)."""
    if not s:
        return None
    m = re.match(r"\s*(\d+)-(\d+)(?:-(\d+))?", s)
    if not m:
        return None
    w, l, t = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
    n = w + l + t
    return (w + 0.5 * t) / n if n else None


def _leaves(node, parent=None):
    if node.get("standings", {}).get("entries"):
        yield node, parent
    for c in node.get("children", []) or []:
        yield from _leaves(c, node)


def _row(e, college=False):
    t = e["team"]
    st = {}
    by_type = {}
    for x in e.get("stats", []):
        st[x["name"]] = x
        if x.get("type"):
            by_type[x["type"]] = x
    def dv(name, typ=None):
        x = st.get(name) or (by_type.get(typ) if typ else None)
        return x.get("displayValue") if x else None
    def val(name):
        x = st.get(name)
        if not x:
            return None
        v = x.get("value")
        return v if v is not None else _num(x.get("displayValue"))
    overall = dv("overall", "total") or ""
    logo = (t.get("logos") or [{}])[0].get("href")
    r = {
        "id": t["id"], "abbr": t.get("abbreviation"), "name": t.get("displayName"), "short": t.get("shortDisplayName"),
        "logo": logo,
        "w": val("wins"), "l": val("losses"), "t": val("ties"), "otl": val("otLosses"),
        "gp": val("gamesPlayed"), "pts": val("points"),
        "pct": _num(dv("winPercent")), "gb": dv("gamesBehind"),
        "pf": val("pointsFor"), "pa": val("pointsAgainst"), "diff": dv("pointDifferential") or dv("differential"),
        "streak": dv("streak"), "seed": val("playoffSeed"), "clinch": dv("clincher"),
        "overall": overall.split(",")[0].strip() or None,
        "home": dv("Home", "home") or dv("home", "homerecord"),
        "road": dv("Road", "road") or dv("away", "awayrecord") or dv("Road", "awayrecord"),
        "conf": dv("vs. Conf.", "vsconf"), "div": dv("vs. Div.", "vsdiv"), "l10": dv("Last Ten Games", "lasttengames"),
    }
    # college splits come through with prefixed names; fall back to the stat type
    for k, typ in (("home", "homerecord"), ("road", "awayrecord"), ("conf", "vsconf")):
        if not r[k] and typ in by_type:
            r[k] = by_type[typ].get("displayValue")
    if college:
        # college "wins"/"pointsFor" stats are conference-only and inconsistent; use the record strings
        for k in ("w", "l", "t", "otl", "gp", "pf", "pa", "diff", "seed", "gb", "pct", "pts"):
            r.pop(k, None)
        m = re.match(r"\s*(\d+)-(\d+)(?:-(\d+))?", r.get("overall") or "")
        if m:
            r["w"], r["l"] = int(m.group(1)), int(m.group(2))
            if m.group(3):
                r["t"] = int(m.group(3))
            r["gp"] = r["w"] + r["l"] + (r.get("t") or 0)
    if r.get("gp") is None:
        r["gp"] = sum(int(x or 0) for x in (r["w"], r["l"], r["t"], r["otl"]))
    return {k: (int(v) if isinstance(v, float) and v.is_integer() and k not in ("pct",) else v) for k, v in r.items() if v not in (None, "")}


def _sort_key(lg, r):
    if lg == "nhl" and r.get("pts") is not None:
        return (-(r.get("pts") or 0), r.get("gp") or 0, -(r.get("w") or 0))
    if lg.startswith("ncaa"):
        return (-(_rec_pct(r.get("conf")) or 0), -(_rec_pct(r.get("overall")) or 0), -(r.get("w") or 0))
    return (-(r.get("pct") if r.get("pct") is not None else (_rec_pct(r.get("overall")) or 0)), -(r.get("w") or 0))


def standings(lg, season=None):
    L = LEAGUES[lg]
    params = {"seasontype": "2"}
    if lg in PRO:
        params["level"] = "3"           # divisions; ESPN returns conferences without it
    if L.get("groups"):
        params["group"] = L["groups"]
    if season:
        params["season"] = str(season)
    d = get(ESPN_V2 + path(lg) + "/standings", params)
    year = (d.get("season") or {}).get("year") if isinstance(d.get("season"), dict) else d.get("season")
    leaves = list(_leaves(d))
    member = {e["team"]["id"]: i for i, (node, _) in enumerate(leaves) for e in node["standings"]["entries"]
              if not re.search(r"independ|other", node.get("name") or "", re.I)}
    splits = _splits_from_games(lg, member, year) if lg.startswith("ncaa") else {}
    groups = []
    for node, parent in leaves:
        rows = [_row(e, lg.startswith("ncaa")) for e in node["standings"]["entries"]]
        for r in rows:
            for k, v in (splits.get(r["id"]) or {}).items():
                r.setdefault(k, v)      # ESPN's own split wins when it sends one
        rows.sort(key=lambda r: _sort_key(lg, r))
        groups.append({"name": node.get("name"), "abbr": node.get("abbreviation"),
                       "parent": parent.get("name") if parent and parent is not d else None,
                       "teams": rows})
    if not groups:
        raise RuntimeError("no standings groups returned")
    return {"lg": lg, "season": year, "groups": groups}


def _splits_from_games(lg, member, year):
    """Home, road and conference records from the house model's game cache, for college leagues where ESPN's
    standings leave them out (college hockey sends only the overall record). A conference game is one between two
    teams in the same standings group; neutral-site games count in neither home nor road. Ties stay ties (college
    hockey settles conference points by shootout, which the scores don't show)."""
    c = read(f"model/_games_{lg}.json") or {}
    if not c.get("events") or (year and str(c.get("season")) != str(year)):
        return {}
    rec = {}
    def add(tid, key, res):
        r = rec.setdefault(tid, {}).setdefault(key, [0, 0, 0])
        r["WLT".index(res)] += 1
    for g in c["events"].values():
        if not g.get("done") or g.get("t") not in (2, None) or g.get("hs") is None or g.get("as") is None:
            continue
        h, a = g["h"], g["a"]
        rh = "T" if g["hs"] == g["as"] else ("W" if g["hs"] > g["as"] else "L")
        ra = {"W": "L", "L": "W", "T": "T"}[rh]
        if not g.get("n"):
            add(h, "home", rh)
            add(a, "road", ra)
        if h in member and a in member and member[h] == member[a]:
            add(h, "conf", rh)
            add(a, "conf", ra)
    fmt = lambda x: f"{x[0]}-{x[1]}" + (f"-{x[2]}" if lg == "ncaah" else "")
    out = {}
    for tid in set(member) | set(rec):
        r = rec.get(tid, {})
        out[tid] = {k: fmt(r.get(k, [0, 0, 0])) for k in ("home", "road", "conf") if k != "conf" or tid in member}
    return out


FULL_SEASON_GP = {"ncaab": 27, "ncaah": 30, "ncaaf": 11}


def _blank_if_prior_season(lg, s):
    """Before a college season starts ESPN keeps serving last season's final table under the new year's label.
    Show 0-0 records instead of last year's (and mark the file) so a team page never reports a stale 25-7."""
    if lg not in FULL_SEASON_GP:
        return s
    try:
        pre = season_info(lg)["type"] == 1
    except Exception:
        pre = False
    gps = [t.get("gp") or 0 for g in s["groups"] for t in g["teams"]]
    if not (pre or (gps and max(gps) >= FULL_SEASON_GP[lg] and sum(1 for x in gps if x) > 0.8 * len(gps) and pre is not False)):
        return s
    if pre and gps and max(gps) == 0:
        return s
    for g in s["groups"]:
        for t in g["teams"]:
            for k in ("w", "l", "t", "otl", "gp"):
                if k in t:
                    t[k] = 0
            for k in ("overall", "home", "road", "conf"):
                if k in t:
                    t[k] = "0-0"
            t["streak"] = ""
    s["priorSeasonBlanked"] = True
    return s


def job_standings():
    out = {}
    for lg in TEAM_LEAGUES:
        try:
            s = _blank_if_prior_season(lg, standings(lg))
            write(f"standings/{lg}.json", s)
            out[lg] = sum(len(g["teams"]) for g in s["groups"])
        except Exception as e:      # college hockey/basketball can be empty before the season starts
            out[lg] = f"error: {e}"[:160]
    if all(isinstance(v, str) for v in out.values()):
        raise RuntimeError(f"all standings failed: {out}")
    return out


# ---------------------------------------------------------------- teams index
def teams_index():
    """Every team in every team league. College lists are limited to the division the pages cover
    (FBS, D-I men's basketball) by intersecting with the league's standings groups."""
    out = {"leagues": {}}
    for lg in TEAM_LEAGUES:
        L = LEAGUES[lg]
        params = {"limit": "1000"}
        if L.get("groups"):
            params["groups"] = L["groups"]
        d = get(ESPN + path(lg) + "/teams", params)
        raw = [x["team"] for x in d["sports"][0]["leagues"][0]["teams"]]
        st = read(f"standings/{lg}.json") or {}
        member = {}
        for g in st.get("groups", []):
            for r in g["teams"]:
                member[r["id"]] = (g.get("name"), g.get("parent"))
        rows = []
        for t in raw:
            if not t.get("isActive", True):
                continue
            # FBS / D-I basketball: keep the standings members. ESPN's college hockey standings miss
            # some D-I programs, so hockey keeps the whole list and groups the rest as "Other".
            if lg in ("ncaaf", "ncaab") and member and t["id"] not in member:
                continue
            grp, parent = member.get(t["id"], ("Other" if lg == "ncaah" and member else None, None))
            logo = (t.get("logos") or [{}])[0].get("href")
            rows.append({k: v for k, v in {
                "id": t["id"], "abbr": t.get("abbreviation"), "name": t.get("displayName"), "short": t.get("shortDisplayName"),
                "loc": t.get("location"), "nick": t.get("name"), "color": t.get("color"), "alt": t.get("alternateColor"),
                "logo": logo, "group": grp, "parent": parent,
            }.items() if v})
        # standings members missing from the list (rare) still get a row so every table links somewhere
        have = {r["id"] for r in rows}
        for g in st.get("groups", []):
            for r in g["teams"]:
                if r["id"] not in have:
                    rows.append({"id": r["id"], "abbr": r.get("abbr"), "name": r.get("name"), "short": r.get("short"),
                                 "logo": r.get("logo"), "group": g.get("name"), "parent": g.get("parent")})
                    have.add(r["id"])
        rows.sort(key=lambda r: r.get("name") or "")
        out["leagues"][lg] = rows
    write("teams.json", out)
    return {lg: len(v) for lg, v in out["leagues"].items()}


# ---------------------------------------------------------------- injuries
def _et_day(iso):
    """US Eastern calendar date of an ESPN UTC timestamp ('2026-11-30T01:20Z' -> '2026-11-29')."""
    from datetime import datetime
    from zoneinfo import ZoneInfo
    try:
        t = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
        if t.tzinfo is None:
            from datetime import timezone
            t = t.replace(tzinfo=timezone.utc)
        return t.astimezone(ZoneInfo("America/New_York")).date().isoformat()
    except ValueError:
        return None


def _last_finals(lg):
    """team id -> Eastern date of its latest finished game, from the house model's game cache (empty if missing)."""
    last = {}
    for g in ((read(f"model/_games_{lg}.json") or {}).get("events") or {}).values():
        if g.get("done") and g.get("d"):
            k = _et_day(g["d"])
            for t in (g.get("h"), g.get("a")):
                if k and k > last.get(t, ""):
                    last[t] = k
    return last


# NFL out/doubtful/questionable designations are given for one game; once that game is final ESPN can keep showing
# them until the next week's report, so rows given on or before the team's latest final get "past" (that game's date)
GAME_DESIGNATIONS = {"Out", "Doubtful", "Questionable"}


# ESPN's NFL report lists a player on injured reserve only around the week he goes on it, so long-term IR (and PUP or
# non-football-injury lists) drop out of it: on Dec 10, 2026 Deshaun Watson, Aidan Hutchinson and A.J. Brown were all
# missing, and the QB model still expected Watson back. nflverse's weekly rosters carry every player's roster status;
# the reserve lists are merged in below for players ESPN does not list. The 11 MB roster file is read at most every
# 6 hours and boiled down to history/nfl_reserve.json.
NV_ROSTER = "https://github.com/nflverse/nflverse-data/releases/download/weekly_rosters/roster_weekly_{y}.csv"
RESERVE = {"R01": ("Injured Reserve", None), "R48": ("Injured Reserve", "Designated to return"),
           "R04": ("Out", "PUP list"), "R05": ("Out", "Non-football injury list"), "R49": ("Out", "Non-football illness list")}
RESERVE_HOURS = 6


def nfl_reserve(season):
    """{ESPN team id: [{name, id, pos, status, part}]} for players on an NFL reserve list in the latest roster week."""
    import csv
    import io
    from datetime import datetime, timedelta, timezone
    from .nflqb import AB2ID
    have = read("history/nfl_reserve.json") or {}
    now = datetime.now(timezone.utc)
    fresh = have.get("season") == season and have.get("at") and \
        now - datetime.fromisoformat(have["at"]) < timedelta(hours=RESERVE_HOURS)
    if fresh:
        return have.get("teams") or {}
    try:
        text = get(NV_ROSTER.format(y=season), kind="text", tries=2, timeout=60)
    except Exception:                                     # noqa: BLE001  keep the last list rather than drop it
        return have.get("teams") or {}
    rows = list(csv.DictReader(io.StringIO(text)))
    wk = max((int(r["week"]) for r in rows if r.get("week", "").isdigit()), default=0)
    teams = {}
    for r in rows:
        code = r.get("status_description_abbr")
        if r.get("week") != str(wk) or r.get("status") != "RES" or code not in RESERVE or r.get("team") not in AB2ID:
            continue
        status, part = RESERVE[code]
        teams.setdefault(AB2ID[r["team"]], []).append({k: v for k, v in {
            "name": r.get("full_name"), "id": r.get("espn_id") or None, "pos": r.get("position"),
            "status": status, "part": part, "list": "nflverse"}.items() if v})
    write("history/nfl_reserve.json", {"season": season, "week": wk, "at": now.replace(microsecond=0).isoformat(), "teams": teams})
    return teams


def _with_reserve(teams, season):
    """Add reserve-list players ESPN's report leaves out (matched by ESPN id, then by name)."""
    from .nflqb import _nm
    for tid, extra in nfl_reserve(season).items():
        rows = teams.setdefault(tid, [])
        ids = {r.get("id") for r in rows if r.get("id")}
        names = {_nm(r.get("name")) for r in rows}
        rows.extend(r for r in extra if r.get("id") not in ids and _nm(r.get("name")) not in names)
    return teams


def injuries(lg):
    d = get(ESPN + path(lg) + "/injuries", timeout=60)
    last = _last_finals(lg) if lg == "nfl" else {}
    teams = {}
    for t in d.get("injuries", []):
        rows = []
        for i in t.get("injuries", []):
            if (i.get("status") or "").lower() == "active":     # cleared players stay in ESPN's list
                continue
            a = i.get("athlete") or {}
            det = i.get("details") or {}
            rows.append({k: v for k, v in {
                "name": a.get("displayName"), "id": a.get("id"), "pos": (a.get("position") or {}).get("abbreviation"),
                "status": i.get("status") or (i.get("type") or {}).get("description"),
                "part": det.get("type"), "side": det.get("side") if det.get("side") not in (None, "Not Specified") else None,
                "ret": det.get("returnDate"), "date": (i.get("date") or "")[:10] or None,
            }.items() if v})
            tid, given = str((t.get("id"))), _et_day(i.get("date")) if i.get("date") else None
            if last.get(tid) and given and given <= last[tid] and rows[-1].get("status") in GAME_DESIGNATIONS:
                rows[-1]["past"] = last[tid]
        rank = {"Out": 0, "Injured Reserve": 0, "Doubtful": 1, "Questionable": 2, "Day-To-Day": 3}
        rows.sort(key=lambda r: (rank.get(r.get("status"), 4), r.get("name") or ""))
        teams[str(t.get("id"))] = rows
    if lg == "nfl":
        season = (read("model/nfl.json") or {}).get("season")
        if season:
            teams = _with_reserve(teams, season)
            rank = {"Out": 0, "Injured Reserve": 0, "Doubtful": 1, "Questionable": 2, "Day-To-Day": 3}
            for rows in teams.values():
                rows.sort(key=lambda r: (rank.get(r.get("status"), 4), r.get("name") or ""))
    return {"lg": lg, "teams": teams}


def job_injuries():
    out = {}
    for lg in PRO:
        try:
            r = injuries(lg)
            write(f"injuries/{lg}.json", r)
            out[lg] = sum(len(v) for v in r["teams"].values())
        except Exception as e:
            out[lg] = f"error: {e}"[:160]
    if all(isinstance(v, str) for v in out.values()):
        raise RuntimeError(f"all injury feeds failed: {out}")
    return out


# ---------------------------------------------------------------- leaders
PREFERRED = {
    "nfl": ["passingYards", "rushingYards", "receivingYards", "sacks", "interceptions", "totalTackles"],
    "nba": ["pointsPerGame", "reboundsPerGame", "assistsPerGame", "stealsPerGame", "blocksPerGame", "fieldGoalPercentage"],
    "nhl": ["goals", "assists", "points", "plusMinus", "savePct", "wins"],
    "mlb": ["avg", "homeRuns", "RBIs", "onBasePlusSlugging", "ERA", "strikeouts"],
}


def _https(u):
    return u.replace("http://", "https://", 1) if u else u


def _athlete(ref, cache):
    ref = _https(ref).split("?")[0]
    if ref not in cache:
        try:
            a = get(ref, {"lang": "en", "region": "us"})
            cache[ref] = {"id": a.get("id"), "name": a.get("displayName"), "short": a.get("shortName"),
                          "pos": (a.get("position") or {}).get("abbreviation"), "jersey": a.get("jersey")}
        except Exception:
            cache[ref] = None
    return cache[ref]


def _team_leaders(lg, year, typ, team_id, cache):
    L = LEAGUES[lg]
    u = f"{CORE}{L['sport']}/leagues/{L['slug']}/seasons/{year}/types/{typ}/teams/{team_id}/leaders"
    d = get(u, {"lang": "en", "region": "us"})
    cats = {c["name"]: c for c in d.get("categories", []) if c.get("leaders")}
    if not cats:
        return None
    names = [n for n in PREFERRED.get(lg, []) if n in cats] or list(cats)[:6]
    rows = []
    for n in names[:6]:
        c = cats[n]
        top = c["leaders"][0]
        a = _athlete((top.get("athlete") or {}).get("$ref"), cache) if top.get("athlete") else None
        if not a:
            continue
        rows.append({"cat": n, "label": c.get("displayName") or n, "abbr": c.get("abbreviation"),
                     "value": top.get("displayValue"), "athlete": a})
    return rows or None


def leaders(lg, team_ids):
    si = season_info(lg)
    year = si["year"]
    tries = [(year, 2)]
    if si["type"] == 3:                    # postseason: regular-season leaders still the right table
        tries = [(year, 2)]
    tries.append((year - 1, 2))             # preseason / no games yet -> last season, labelled as such
    cache, out, used = {}, {}, None
    for y, t in tries:
        # probe several teams: one team with no games yet (or a bad response) must not push the whole league to last season
        for probe in team_ids[:8]:
            try:
                if _team_leaders(lg, y, t, probe, cache):
                    used = (y, t)
                    break
            except Exception:
                continue
        if used:
            break
    if not used:
        raise RuntimeError("no leaders available")
    for tid in team_ids:
        try:
            rows = _team_leaders(lg, used[0], used[1], tid, cache)
        except Exception:
            rows = None
        if rows:
            out[tid] = rows
    return {"lg": lg, "season": used[0], "current": used[0] == year, "teams": out}


def job_leaders():
    idx = read("teams.json") or {}
    out = {}
    for lg in PRO:
        ids = [t["id"] for t in idx.get("leagues", {}).get(lg, [])]
        if not ids:
            out[lg] = "error: no teams index"
            continue
        try:
            r = leaders(lg, ids)
            write(f"leaders/{lg}.json", r)
            out[lg] = f"{len(r['teams'])} teams, season {r['season']}"
        except Exception as e:
            out[lg] = f"error: {e}"[:160]
    if all(str(v).startswith("error") for v in out.values()):
        raise RuntimeError(f"all leaders failed: {out}")
    return out
