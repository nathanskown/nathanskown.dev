#!/usr/bin/env python3
"""Convert a researcher export (site-export/) into the importer's handoff format.

Reads site-export/people/<slug>.json and writes:
  <out>/people/<id>.json     handoff records the existing importer already accepts
  <out>/timeline/events.json structured life events for deceased people only

Living people keep names and relationships only. Prose (bio notes, events[].text)
is never copied into timeline events. Export and output folders stay git-ignored.

    python3 tools/family_import/convert_export.py site-export --out family-handoff
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from family_dates import iso_death, year_of  # noqa: E402
from family_privacy import blank, format_source, relevant_source, strip_omitted  # noqa: E402

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")


def slug_of(raw, fallback):
    for k in ("id", "slug", "person_id"):
        v = raw.get(k) if isinstance(raw, dict) else None
        if isinstance(v, str) and ID_RE.match(v):
            return v
    s = re.sub(r"[^a-z0-9]+", "-", str(fallback).lower()).strip("-")
    return s if ID_RE.match(s) else None


def label_status(label):
    s = str(label or "").strip().lower()
    if s == "confirmed":
        return "confirmed"
    if s in ("unconfirmed", "not yet confirmed"):
        return "unconfirmed"
    return None


def person_status(raw):
    return label_status(raw.get("status") or raw.get("label")) or "unconfirmed"


def person_source(raw):
    for k in ("source", "sources"):
        v = raw.get(k)
        text = format_source(v)
        if text:
            return text
        if v:
            return "Source withheld"
    return ""


def nested(raw, key):
    v = raw.get(key)
    return v if isinstance(v, dict) else {}


def event_source(obj, person, kind="", date_text=""):
    if isinstance(obj, dict):
        for k in ("source", "citation", "record"):
            v = obj.get(k)
            text = relevant_source(v, kind, date_text) if v else ""
            if text:
                return text
            if v:
                return "Source withheld"
    raw = None
    for k in ("source", "sources"):
        if person.get(k):
            raw = person.get(k)
            break
    text = relevant_source(raw, kind, date_text) if raw else ""
    if text:
        return text
    if raw:
        return "Source withheld"
    return ""


def split_name(full):
    s = str(full or "").strip()
    given, maiden, married = s, None, None
    m = re.match(r'^(.+?)\s+"[^"]+"\s+(.+)$', s)
    if m:
        given, rest = m.group(1), m.group(2)
    else:
        parts = s.split()
        given, rest = (parts[0], " ".join(parts[1:])) if parts else ("", "")
    # "Ada (Adeline) Example (Testperson)"
    m = re.match(r"^(.*?)\s+\(([^)]+)\)\s*$", rest)
    if m and rest:
        married = m.group(2).strip()
        rest = m.group(1).strip()
    if rest:
        maiden = rest
    if not given:
        given = s or "Unknown"
    return given, maiden, married


def names_of(raw):
    display = (raw.get("display_name") or raw.get("full_name") or "").strip() or None
    given = (raw.get("given_name") or "").strip()
    maiden = None if blank(raw.get("maiden_name")) else str(raw.get("maiden_name")).strip()
    married = None if blank(raw.get("married_name")) else str(raw.get("married_name")).strip()
    if not given:
        given, m2, w2 = split_name(display or raw.get("name") or "Unknown")
        maiden = maiden or m2
        married = married or w2
    return given, maiden, married, display


def rel_entry(typ, person, status, source):
    if not person or not ID_RE.match(str(person)):
        return None
    st = label_status(status) or "unconfirmed"
    src = (source or "").strip()
    if not src:
        return None
    return {"type": typ, "person": str(person), "status": st, "source": src}


def other_id(obj):
    if isinstance(obj, str):
        return obj
    if isinstance(obj, dict):
        for k in ("person", "id", "slug", "person_id"):
            v = obj.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()
    return None


def relationships_of(raw, living, source):
    out = []
    mapping = (
        ("parents", "child"),
        ("father", "child"),
        ("mother", "child"),
        ("children", "parent"),
        ("spouses", "spouse"),
        ("siblings", "sibling"),
        ("relationships", None),
    )
    for key, default_typ in mapping:
        val = raw.get(key)
        if val is None:
            continue
        items = val if isinstance(val, list) else [val]
        for it in items:
            if key == "relationships" and isinstance(it, dict):
                typ = it.get("type")
                pid = other_id(it)
                st = it.get("status") or it.get("label")
                src = it.get("source") or source
            else:
                typ = default_typ
                pid = other_id(it)
                st = it.get("status") or it.get("label") if isinstance(it, dict) else None
                src = (it.get("source") if isinstance(it, dict) else None) or source
            if living and typ not in ("parent", "child", "spouse", "sibling"):
                continue
            rec = rel_entry(typ, pid, st, src)
            if rec:
                out.append(rec)
    # unique
    seen, uniq = set(), []
    for r in out:
        k = (r["type"], r["person"])
        if k not in seen:
            seen.add(k)
            uniq.append(r)
    return uniq


def add_event(events, summary, *, person_id, kind, date_text, place, label, source, spouse_id=None):
    if blank(date_text) and blank(place):
        return
    src = (source or "").strip()
    if not src:
        summary["skipped_no_source"].append(f"{person_id} {kind}")
        return
    status = label_status(label)
    if status is None:
        status = "unconfirmed"
        summary["unlabeled"].append(f"{person_id} {kind} {date_text or ''}".strip())
    rec = {
        "person_id": person_id,
        "kind": kind,
        "date_text": None if blank(date_text) else str(date_text).strip(),
        "place": None if blank(place) else strip_omitted(place),
        "label": status,
        "source": src,
        "origin": "structured",
    }
    if spouse_id:
        rec["spouse_id"] = spouse_id
    events.append(rec)


def convert_person(raw, file_id, living_ids, summary):
    pid = slug_of(raw, file_id)
    if not pid:
        summary["skipped"].append(f"{file_id}: id is not usable")
        return None, []
    living = bool(raw.get("is_living"))
    given, maiden, married, display = names_of(raw)
    source = person_source(raw)
    status = person_status(raw)
    if not source:
        summary["skipped"].append(f"{pid}: missing source")
        return None, []
    branch = (raw.get("branch") or maiden or married or given or "Family").strip()
    handoff = {
        "id": pid,
        "given_name": given,
        "is_living": living,
        "branch": branch,
        "status": status,
        "source": source,
    }
    if maiden:
        handoff["maiden_name"] = maiden
    if married:
        handoff["married_name"] = married
    if display:
        handoff["display_name"] = display
    sex = raw.get("sex")
    if sex in ("male", "female"):
        handoff["sex"] = sex
    rels = relationships_of(raw, living, source)
    if rels:
        handoff["relationships"] = rels

    events = []
    if living:
        summary["living_skipped"].append(pid)
        # names and relationships only: no dates, places, bio, events
        return handoff, events

    birth, death, burial = nested(raw, "birth"), nested(raw, "death"), nested(raw, "burial")
    by = raw.get("birth_year")
    if by is None:
        by = year_of(birth.get("date") or raw.get("birth_date"))
    if isinstance(by, int) and 1000 <= by <= 2100:
        handoff["birth_year"] = by
    dd = raw.get("death_date") or iso_death(death.get("date") or "")
    if dd:
        handoff["death_date"] = dd
    if not blank(raw.get("bio")):
        handoff["bio"] = raw["bio"]
    if not blank(raw.get("summary")):
        handoff["summary"] = raw["summary"]
    if not blank(raw.get("portrait")):
        handoff["portrait"] = raw["portrait"]
    for src_key, dest in (("birth_place", "birth_place"), ("death_place", "death_place"), ("burial_place", "burial_place")):
        val = raw.get(src_key)
        if blank(val) and src_key == "birth_place":
            val = birth.get("place")
        if blank(val) and src_key == "death_place":
            val = death.get("place")
        if blank(val) and src_key == "burial_place":
            val = burial.get("place")
        if not blank(val):
            handoff[dest] = strip_omitted(val)

    add_event(events, summary, person_id=pid, kind="birth",
              date_text=birth.get("date") or raw.get("birth_date"),
              place=birth.get("place") or raw.get("birth_place"),
              label=birth.get("label") or raw.get("birth_label"),
              source=event_source(birth, raw, "birth", birth.get("date") or raw.get("birth_date")))
    add_event(events, summary, person_id=pid, kind="death",
              date_text=death.get("date") or raw.get("death_date_text") or raw.get("death_date"),
              place=death.get("place") or raw.get("death_place"),
              label=death.get("label") or raw.get("death_label"),
              source=event_source(death, raw, "death", death.get("date") or raw.get("death_date")))
    add_event(events, summary, person_id=pid, kind="burial",
              date_text=burial.get("date"),
              place=burial.get("place") or raw.get("burial_place"),
              label=burial.get("label") or raw.get("burial_label"),
              source=event_source(burial, raw, "burial", burial.get("date")))

    for sp in raw.get("spouses") or []:
        if not isinstance(sp, dict):
            continue
        sid = other_id(sp)
        if sid and sid in living_ids:
            summary["living_skipped"].append(f"marriage {pid}+{sid}")
            continue
        add_event(events, summary, person_id=pid, kind="marriage",
                  date_text=sp.get("marriage_date") or sp.get("date"),
                  place=sp.get("marriage_place") or sp.get("place"),
                  label=sp.get("label") or sp.get("marriage_label"),
                  source=event_source(sp, raw, "marriage", sp.get("marriage_date") or sp.get("date")),
                  spouse_id=sid if sid and ID_RE.match(sid) else None)
    return handoff, events


def marriage_key(ev):
    a, b = ev["person_id"], ev.get("spouse_id") or ""
    pair = tuple(sorted([a, b])) if b else (a, "")
    return (pair, ev.get("date_text") or "", ev.get("place") or "")


def load_export(folder: Path):
    people_dir = folder / "people" if (folder / "people").is_dir() else folder
    files = sorted(people_dir.glob("*.json"))
    if not files:
        raise SystemExit(f"no people/*.json in {folder}")
    rows = []
    for f in files:
        raw = json.loads(f.read_text(encoding="utf-8"))
        rows.append((f.stem, raw))
    return rows


def convert(export_dir: Path, out_dir: Path):
    rows = load_export(export_dir)
    living_ids = set()
    for stem, raw in rows:
        pid = slug_of(raw, stem)
        if pid and raw.get("is_living"):
            living_ids.add(pid)
    summary = {"skipped": [], "living_skipped": [], "unlabeled": [], "skipped_no_source": [],
               "people": 0, "events": 0}
    people_out = out_dir / "people"
    people_out.mkdir(parents=True, exist_ok=True)
    (out_dir / "timeline").mkdir(parents=True, exist_ok=True)
    events = []
    for stem, raw in rows:
        if not isinstance(raw, dict):
            summary["skipped"].append(f"{stem}: not a JSON object")
            continue
        handoff, evs = convert_person(raw, stem, living_ids, summary)
        if not handoff:
            continue
        (people_out / f"{handoff['id']}.json").write_text(json.dumps(handoff, indent=2) + "\n", encoding="utf-8")
        summary["people"] += 1
        events.extend(evs)
    # one marriage per couple
    kept, seen = [], set()
    for ev in events:
        if ev["kind"] != "marriage":
            kept.append(ev)
            continue
        k = marriage_key(ev)
        if k in seen:
            continue
        seen.add(k)
        kept.append(ev)
    summary["events"] = len(kept)
    (out_dir / "timeline" / "events.json").write_text(json.dumps(kept, indent=2) + "\n", encoding="utf-8")
    files_src = export_dir / "files"
    if files_src.is_dir():
        summary["note"] = "files/ was not copied; copy it into the handoff folder if you are importing media"
    return summary


def print_summary(summary, out=sys.stdout):
    print("=== Conversion summary ===", file=out)
    print(f"People written: {summary['people']}", file=out)
    print(f"Timeline events: {summary['events']}", file=out)
    print(f"Living people (names and relationships only): {len(summary['living_skipped'])}", file=out)
    for x in summary["living_skipped"]:
        print(f"  - {x}", file=out)
    print(f"Unlabeled events stored as unconfirmed: {len(summary['unlabeled'])}", file=out)
    for x in summary["unlabeled"]:
        print(f"  - {x}", file=out)
    print(f"Skipped, no usable source: {len(summary['skipped_no_source'])}", file=out)
    for x in summary["skipped_no_source"]:
        print(f"  - {x}", file=out)
    print(f"Skipped people: {len(summary['skipped'])}", file=out)
    for x in summary["skipped"]:
        print(f"  - {x}", file=out)
    if summary.get("note"):
        print(summary["note"], file=out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("export", type=Path, help="researcher export folder (site-export/)")
    ap.add_argument("--out", type=Path, required=True, help="handoff folder to write")
    a = ap.parse_args(argv)
    summary = convert(a.export, a.out)
    print_summary(summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
