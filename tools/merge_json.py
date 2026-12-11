"""Git merge driver for the shared status and log files that several data bots write (see .gitattributes).

The finance, sports, history and lab workflows run at the same time and each rewrites a whole one-line JSON file
(data/*/status.json, data/validation.json, data/site.json). A plain text merge sees one changed line on both sides,
and `-X theirs` then threw away the other bot's entries. This driver merges by key instead:

  - a key only one side changed keeps that side's value (so each job keeps its own entry)
  - "picks" (the sports pick logs): merged game by game, a graded copy beating an ungraded one (merge_picks)
  - a key both sides changed takes the value from the side written last (its "updated"/"at"), except
      "recent" lists (validation log history): union of both, newest first, 10 kept
      timestamps ("updated", "at", "lastHeld"): the later one

Git calls it as:  python3 tools/merge_json.py %O %A %B   (base, ours = result file, theirs)
It writes the merged JSON to %A and exits 0. If a side isn't valid JSON it keeps "theirs" (the commit being replayed,
which is what `-X theirs` did before) so a bot run never stops on a conflict.
"""
import json
import sys

TIME_KEYS = ("updated", "at", "lastHeld")


def _load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            txt = fh.read()
        return json.loads(txt) if txt.strip() else {}
    except (OSError, ValueError):
        return None


def _stamp(d):
    return str(d.get("updated") or d.get("at") or "") if isinstance(d, dict) else ""


def merge(base, ours, theirs):
    if not (isinstance(ours, dict) and isinstance(theirs, dict)):
        return theirs
    base = base if isinstance(base, dict) else {}
    newer_is_ours = _stamp(ours) > _stamp(theirs)
    out = {}
    for k in list(ours) + [k for k in theirs if k not in ours]:
        a, b, o = ours.get(k), theirs.get(k), base.get(k)
        if k not in theirs:
            if k in base and b is None and a == o:   # theirs deleted it and ours didn't touch it
                continue
            out[k] = a
        elif k not in ours:
            if k in base and a is None and b == o:   # ours deleted it and theirs didn't touch it
                continue
            out[k] = b
        elif a == b or b == o:
            out[k] = a
        elif a == o:
            out[k] = b
        elif k == "picks" and isinstance(a, dict) and isinstance(b, dict):
            out[k] = merge_picks(o if isinstance(o, dict) else {}, a, b)
        elif k in TIME_KEYS:
            out[k] = max(str(a), str(b))
        elif k == "recent" and isinstance(a, list) and isinstance(b, list):
            seen, rows = set(), []
            for x in sorted(a + b, key=lambda x: str((x or {}).get("at", "")), reverse=True):
                key = json.dumps(x, sort_keys=True)
                if key not in seen:
                    seen.add(key)
                    rows.append(x)
            out[k] = rows[:10]
        else:
            out[k] = a if newer_is_ours else b
    return out


def _graded(p):
    return isinstance(p, dict) and p.get("hs") is not None and p.get("as") is not None


def merge_picks(base, ours, theirs):
    """Pick logs (data/sports/track/_picks_*.json) keyed by game id: every game from either side is kept, and when
    both sides changed the same game the graded copy (final score filled in) wins, then the one with more fields.
    A grade written by one bot can no longer be overwritten by another bot's older copy of the same log."""
    out = {}
    for g in list(ours) + [g for g in theirs if g not in ours]:
        a, b, o = ours.get(g), theirs.get(g), base.get(g)
        if b is None or a == b or b == o:
            out[g] = a if a is not None else b
        elif a is None or a == o:
            out[g] = b
        elif _graded(a) != _graded(b):
            out[g] = a if _graded(a) else b
        else:
            out[g] = a if len(a) >= len(b) else b
    return out


def main(argv):
    base_p, ours_p, theirs_p = argv[1:4]
    base, ours, theirs = _load(base_p), _load(ours_p), _load(theirs_p)
    if ours is None or theirs is None:  # not JSON: fall back to the commit being replayed, byte for byte
        with open(theirs_p, "rb") as src, open(ours_p, "wb") as dst:
            dst.write(src.read())
        return 0
    result = merge(base, ours, theirs)
    with open(ours_p, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(result, separators=(",", ":"), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
