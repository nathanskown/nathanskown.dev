"""Entry point:  python -m pipeline.sports.run live|daily|plan

  live   standings, injuries, house model (hourly)
  daily  teams index and team stat leaders, then everything in live

Each source reports into data/sports/status.json; a failed source never blocks the others."""
import os
import sys
import time

from . import avail, mlbpitch, nbaprops, weather, cbbconf, cfbtalent, nhlgoalie, nhlprops, cbbret, cfbret, ctx, elo, market, sgo, totals, nflprops, espn, lines, nflsnap, evolution, extra, history, lab, model, nflqb, odds, track, tune
from .common import STATUS, attempt, now_iso, read, write
from ..redact import redact, redact_obj

LAB_STATUS = "status-lab.json"

JOBS = {
    "live": [("standings", espn.job_standings), ("injuries", espn.job_injuries), ("avail", avail.job_avail), ("model", model.job_model), ("lines", lines.job_lines),
             ("qb", nflqb.job_qb), ("nfl_weather", weather.job_nfl), ("board", nflprops.job_props), ("nhl_board", nhlprops.job_props), ("nba_board", nbaprops.job_props), ("track", track.job_track)],
    "daily": [("standings", espn.job_standings), ("teams", espn.teams_index), ("leaders", espn.job_leaders),
              ("injuries", espn.job_injuries), ("mlb_sp", extra.job_mlb_current), ("mlb_pitch", mlbpitch.job_current), ("nhl_xg", extra.job_nhl_current), ("box", ctx.job_collect_current), ("nhl_goalies", nhlgoalie.job_current), ("nhl_pptoi", lab.job_nhlpptoi_current), ("avail", avail.job_avail), ("nfl_snaps", nflsnap.job_snaps), ("ctx_fit", ctx.job_fit), ("rosters", cbbret.job_rosters), ("cfb_rosters", cfbret.job_rosters), ("odds", odds.job_odds), ("model", model.job_model), ("lines", lines.job_lines), ("qb", nflqb.job_qb), ("nfl_weather", weather.job_nfl), ("sgo", sgo.job_backfill), ("totals", totals.job_totals), ("board", nflprops.job_props), ("nhl_board", nhlprops.job_props), ("nba_board", nbaprops.job_props), ("track", track.job_track),
              ("backtest", track.job_backtest)],
    # one-off, started by hand from the "Sports history and tuning" workflow
    "history": [("history", history.job_history), ("nflqb", nflqb.job_history), ("nfl_snaps", nflsnap.job_snaps)],
    "extra": [("extra", extra.job_extra)],
    "lab-probe": [("probe", lab.job_probe)],
    "lab-collect": [("collect", lab.job_collect)],
    "lab-cfbd": [("cfbd", lab.job_cfbd)],
    "lab-probe2": [("probe2", lab.job_probe2)],
    "lab-bdb": [("bdb", lab.job_bdb)],
    "lab-bdb27": [("bdb27", lab.job_bdb27)],
    "lab-bdb27test": [("bdb27test", lab.job_bdb27test)],
    "lab-kalshi": [("kalshi", lab.job_kalshi)],
    "lab-oddscore": [("oddscore", lab.job_oddscore)],
    "lab-oddsfill": [("oddsfill", lab.job_oddsfill)],
    "market": [("market", market.job_build)],
    "totals": [("totals", totals.job_totals)],
    "lab-retune": [("market", market.job_build), ("tune", tune.job_tune), ("ctx_fit", ctx.job_fit), ("elo_fit", elo.job_fit),
                   ("model", model.job_model), ("totals", totals.job_totals), ("track", track.job_track), ("backtest", track.job_backtest)],
    "lab-sgo": [("sgo", lab.job_sgo)],
    "lab-sgofill": [("sgofill", sgo.job_backfill)],
    "lab-cfbdlines": [("cfbdlines", market.cfbd_lines)],
    "lab-cfbdtalent": [("cfbdtalent", market.cfbd_talent)],
    "lab-nflopen": [("nflopen", lab.job_nflopen)],
    "lab-nhlgoalies": [("nhlgoalies", lab.job_nhlgoalies)],
    "lab-nhlskaters": [("nhlskaters", lab.job_nhlskaters)],
    "lab-mlbpitch": [("mlbpitch", mlbpitch.job_backfill)],
    "lab-nhlpp": [("nhlpp", lab.job_nhlpp)],
    "lab-nhlpptoi": [("nhlpptoi", lab.job_nhlpptoi)],
    "lab-torvik": [("torvik", lab.job_torvik)],
    "lab-cfbdportal": [("cfbdportal", lab.job_cfbdportal)],
    "lab-sgoopen": [("sgoopen", sgo.job_refetch_open)],
    "ctx-fit": [("ctx_fit", ctx.job_fit), ("ret_fit", cbbret.job_fit), ("cfbret_fit", cfbret.job_fit), ("cfbtalent_fit", cfbtalent.job_fit), ("cbbconf_fit", cbbconf.job_fit), ("elo_fit", elo.job_fit), ("model", model.job_model), ("track", track.job_track)],
    "tune": [("market", market.job_build), ("tune", tune.job_tune), ("evolution", evolution.job_evolution), ("qb_fit", nflqb.job_fit), ("ctx_fit", ctx.job_fit), ("ret_fit", cbbret.job_fit), ("cfbret_fit", cfbret.job_fit), ("cfbtalent_fit", cfbtalent.job_fit), ("cbbconf_fit", cbbconf.job_fit), ("elo_fit", elo.job_fit), ("model", model.job_model), ("qb", nflqb.job_qb), ("track", track.job_track), ("backtest", track.job_backtest)],
}


def pick():
    event = os.environ.get("GITHUB_EVENT_NAME", "")
    cron = os.environ.get("CRON", "")
    named = os.environ.get("JOBS", "").strip().split()
    if named:  # a manual or scheduler run (workflow_dispatch input `jobs`): "live" or "daily"
        if read("teams.json") is None:
            return ["daily"]
        ok = [j for j in named if j in ("live", "daily")]
        if len(ok) != len(named):
            print("ignoring job names other than live/daily: " + " ".join(j for j in named if j not in ok), file=sys.stderr)
        return ok or ["daily"]
    if event == "schedule" and not cron.startswith("41 10"):
        # the teams index must exist before anything else is useful; build it on the first run
        return ["daily"] if read("teams.json") is None else ["live"]
    return ["daily"]


def main():
    which = sys.argv[1:] or ["plan"]
    if which == ["plan"]:
        print(" ".join(pick()))
        return
    # lab jobs (one-off research runs) report to a separate file that is not published (.assetsignore), so the public
    # status page lists only the jobs that feed the site
    lab = all(j.startswith("lab-") for j in which)
    fname = LAB_STATUS if lab else "status.json"
    status = read(fname, {}) or {}
    for job in which:
        STATUS.clear()
        t0 = time.time()
        results = {}
        for name, fn in JOBS[job]:
            results[name] = attempt(name, fn)
            if STATUS[name]["ok"]:
                STATUS[name]["result"] = results[name]
        status[job] = {"finished": now_iso(), "seconds": round(time.time() - t0), "sources": dict(STATUS),
                       "failed": sorted(k for k, v in STATUS.items() if not v.get("ok"))}
        print(f"== {job}: {len(STATUS)} sources, {len(status[job]['failed'])} failed in {status[job]['seconds']}s")
        for k, v in STATUS.items():
            print("  ", "ok " if v.get("ok") else "FAILED", k, redact(str(v.get("result") or v.get("error")))[:2000])
    status["updated"] = now_iso()
    if not lab:
        public = status
        moved = {k: public.pop(k) for k in [k for k in public if k.startswith("lab-")]}
        if moved:  # older lab entries move out of the public file once
            old = read(LAB_STATUS, {}) or {}
            write(LAB_STATUS, {**moved, **old, "updated": old.get("updated") or now_iso()})
        # Older job entries survive a partial refresh. Restrict all board results
        # to operational counts, leaving comparisons in the private board.
        public_status(status)
    write(fname, redact_obj(status))


def public_status(status):
    for job in status.values():
        if isinstance(job, dict):
            board = job.get("sources", {}).get("board", {})
            result = board.get("result")
            if isinstance(result, dict):
                board["result"] = {k:v for k,v in result.items()
                                   if k in ("week", "props", "totals") and isinstance(v, (int, float, str))}
    return status


if __name__ == "__main__":
    main()
