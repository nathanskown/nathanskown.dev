"""Market-informed chance: the sportsbook line ESPN shows on each upcoming game, for the game pages.

Why: in every league tested, the betting line is a sharper forecast than the house model. On held-out seasons the
best mix of the two gave the house 0-15% weight (NFL 2021-25, college football 2021-25, NBA, NHL), and on this
season's graded games the best mix gave it none. The line already carries the news the house cannot see (injuries
reported shortly before games, lineups, weather). So game pages show it next to the house forecast as a separate,
labeled "market-informed" chance. The house forecast itself never uses it, and the track record keeps grading the
house against the market.

Source: ESPN's game summary (pickcenter), the same public endpoint the site already reads, which lists one
sportsbook's line (DraftKings). The win chance is the moneyline with the book's margin removed (no-vig), or, where
only a spread is listed, the chance that spread implies under the league's usual spread of outcomes.

  data/sports/model/lines_{lg}.json   {"updated", "source", "games": {"start16|home|away": {"p": no-vig home win
                                       chance, "from": "moneyline" or "spread", "sp": home margin the line expects (null for hockey: the puck line is
                                       not a margin), "prov": sportsbook, "t": when the line was read}}}

A game's line is refreshed hourly while it is within NEAR_H hours of the start, every FAR_MIN minutes before that,
and frozen once the game starts (the last line seen before it). Entries are dropped KEEP_H hours after the start.
Shown as a labeled line with its source and time, never as a tip or pick."""
from datetime import datetime, timedelta, timezone

from .common import ESPN, get, now_iso, read, write
from .leagues import path
from .market import _novig
from .model import phi

LINE_LEAGUES = ("nfl", "ncaaf", "nba", "ncaab", "nhl")
AHEAD_H = {"nfl": 96, "ncaaf": 72}       # how far ahead to look (football posts lines days early)
AHEAD_DEFAULT = 30
NEAR_H, NEAR_MIN, FAR_MIN = 6, 50, 170
KEEP_H = 36
MAX_CALLS = 300                           # per league per run, so a busy college Saturday cannot stall the hourly job
PUCK = {"nhl"}
SOURCE = "Sportsbook line via ESPN (game summary)"


def _t(s):
    return datetime.fromisoformat(s[:16] + ":00+00:00")


def _parse(summ, lg, sigma=None):
    """{"p", "sp", "prov", "from"} from the summary's first pickcenter entry, or None when it has no usable line.
    The chance comes from the moneyline with the book's margin removed; when only a spread is listed (common for
    lopsided college games) it comes from the spread and the league's spread of outcomes (sigma), marked "spread"."""
    pc = summ.get("pickcenter") or []
    if not pc:
        return None
    o = pc[0]
    home, away = o.get("homeTeamOdds") or {}, o.get("awayTeamOdds") or {}
    p = _novig([home.get("moneyLine"), away.get("moneyLine")])
    src = "moneyline"
    sp = None
    try:
        if o.get("spread") is not None and lg not in PUCK:
            s = abs(float(o["spread"]))
            sp = 0.0 if s == 0 else (s if home.get("favorite") else -s)
    except (TypeError, ValueError):
        sp = None
    if p is None and sp is not None and sigma:
        p, src = round(phi(sp / sigma), 4), "spread"
    if p is None or not 0.005 <= p <= 0.995:
        return None
    return {"p": p, "sp": sp, "prov": (o.get("provider") or {}).get("name") or "sportsbook", "from": src}


def build(lg, now=None):
    now = now or datetime.now(timezone.utc)
    cache = read(f"model/_games_{lg}.json") or {}
    events = cache.get("events") or {}
    store = read(f"model/lines_{lg}.json") or {}
    mdl = read(f"model/{lg}.json") or {}
    sigma = mdl.get("sigmaMargin") or mdl.get("sigma")
    games = store.get("games") or {}
    ahead = timedelta(hours=AHEAD_H.get(lg, AHEAD_DEFAULT))
    stamp = now.replace(microsecond=0).isoformat()
    calls = fresh = 0
    for eid, g in sorted(events.items(), key=lambda kv: kv[1].get("d") or ""):
        if g.get("done") or g.get("off") or not g.get("d") or g.get("t") not in (2, 3, None):   # regular season and postseason (bowls, playoffs)
            continue
        start = _t(g["d"])
        if not (now < start <= now + ahead):
            continue                                         # started games keep the last line seen before kickoff
        k = f"{g['d'][:16]}|{g['h']}|{g['a']}"
        old = games.get(k)
        due = NEAR_MIN if start - now <= timedelta(hours=NEAR_H) else FAR_MIN
        if old and now - datetime.fromisoformat(old["t"]) < timedelta(minutes=due):
            continue
        if calls >= MAX_CALLS:
            break
        calls += 1
        try:
            row = _parse(get(ESPN + path(lg) + "/summary", {"event": eid}), lg, sigma)
        except Exception as e:                               # one bad game must not lose the others
            print(f"lines {lg} {eid}: {str(e)[:100]}")
            continue
        if row:
            games[k] = dict(row, t=stamp)
            fresh += 1
    cutoff = now - timedelta(hours=KEEP_H)
    games = {k: v for k, v in games.items() if _t(k.split("|")[0]) >= cutoff}
    write(f"model/lines_{lg}.json", {"updated": now_iso(), "source": SOURCE, "games": games})
    return {"calls": calls, "updated": fresh, "stored": len(games)}


def job_lines():
    out = {}
    for lg in LINE_LEAGUES:
        try:
            out[lg] = build(lg)
        except Exception as e:
            out[lg] = {"error": str(e)[:160]}
    return out
