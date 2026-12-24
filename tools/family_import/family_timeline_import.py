#!/usr/bin/env python3
"""Import timeline and map events into D1. Writes SQL; does not need the network for --dry-run.

    python3 tools/family_import/family_timeline_import.py family-handoff \\
        --places family-handoff/places-approved.csv --dry-run --out family-timeline-out

Places come only from the reviewed approved file. Unmapped raw places leave the
event without a place and are listed for review. Bio-extracted rows are imported
only when review_status is exactly "approved".
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from family_dates import parse_date  # noqa: E402
from family_privacy import (  # noqa: E402
    alias_key, blank, flagged_text, looks_ukrainian, place_excluded,
    polish_display, refuse_place, scrub_source, strip_omitted,
)

KINDS = {"birth", "marriage", "death", "burial", "immigration", "census",
         "residence", "naturalization", "military", "origin"}
LEVELS = {"town", "county", "state", "country"}


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def event_id(person_id, kind, date_text, place, spouse_id=""):
    raw = "|".join([person_id or "", kind or "", date_text or "", place or "", spouse_id or ""])
    return hashlib.sha256(raw.encode()).hexdigest()[:20]


def load_people(handoff: Path):
    people = {}
    d = handoff / "people"
    if not d.is_dir():
        return people
    for f in d.glob("*.json"):
        try:
            raw = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(raw, dict) and raw.get("id"):
            people[raw["id"]] = raw
    return people


def read_csv(path: Path):
    if not path or not path.is_file():
        return []
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def truthy(v):
    return str(v or "").strip().lower() in {"1", "true", "yes", "approved"}


def load_places(paths):
    places, aliases, review, ignored, refused = {}, {}, [], [], []
    bio_rows = []
    for path in paths:
        for i, row in enumerate(read_csv(path), start=2):
            origin = (row.get("origin") or "structured").strip() or "structured"
            review_status = (row.get("review_status") or "").strip()
            corrected = strip_omitted(row.get("corrected_place") or "")
            raw = strip_omitted(corrected or row.get("raw") or row.get("place") or "")
            why = refuse_place(corrected or row.get("raw") or row.get("place") or "")
            if why:
                refused.append((raw or f"{path.name}:{i}", why))
                continue
            if (origin == "bio_reviewed" or row.get("person_id")) and review_status != "approved":
                ignored.append(f"{path.name}:{i} review_status={review_status or 'blank'}")
                continue
            approved = truthy(row.get("approved")) or review_status == "approved"
            if origin == "bio_reviewed" or row.get("person_id"):
                bio_rows.append(row)
            if not approved:
                ignored.append(f"{raw or path.name + ':' + str(i)} unapproved")
                if raw:
                    review.append(raw)
                continue
            pid = (row.get("place_id") or "").strip()
            display = polish_display((row.get("display_name") or "").strip(), row.get("country") or "", row.get("region") or "")
            level = (row.get("level") or row.get("precision") or "").strip().lower()
            try:
                lat, lon = float(row.get("lat")), float(row.get("lon"))
            except (TypeError, ValueError):
                review.append(raw or f"{path.name}:{i}")
                continue
            if not pid or not display or level not in LEVELS:
                review.append(raw or f"{path.name}:{i}")
                continue
            places[pid] = {
                "place_id": pid, "display_name": display, "level": level,
                "region": (row.get("region") or "").strip() or None,
                "country": (row.get("country") or "").strip() or None,
                "lat": lat, "lon": lon, "approved": 1,
            }
            if raw:
                aliases[alias_key(raw)] = pid
            original = strip_omitted(row.get("raw") or row.get("place") or "")
            if original:
                aliases[alias_key(original)] = pid
    return places, aliases, review, ignored, refused, bio_rows


def brickie_person(person):
    blob = " ".join(str(person.get(k) or "") for k in ("branch", "maiden_name", "married_name", "display_name", "id"))
    return "brickie" in blob.lower()


def run(handoff: Path, place_files, bio_file, out_dir: Path, dry_run=True):
    report = {
        "by_kind": Counter(), "by_status": Counter(),
        "mapped": 0, "unmapped": [], "living_skipped": [],
        "ignored": [], "flagged": [], "refused": [],
        "no_source": [], "unlabeled": [], "events": 0,
    }
    events_path = handoff / "timeline" / "events.json"
    events = json.loads(events_path.read_text(encoding="utf-8")) if events_path.is_file() else []
    people = load_people(handoff)
    files = [p for p in place_files if p]
    if bio_file:
        files.append(bio_file)
    places, aliases, review, ignored, refused, bio_rows = load_places(files)
    report["ignored"] = ignored
    report["refused"] = refused
    report["unmapped"] = list(review)

    kept = []
    approvals = []
    for ev in events:
        if not isinstance(ev, dict):
            continue
        pid = ev.get("person_id")
        person = people.get(pid) or {}
        if person.get("is_living") is True:
            report["living_skipped"].append(pid)
            continue
        spouse = ev.get("spouse_id")
        if spouse and (people.get(spouse) or {}).get("is_living") is True:
            report["living_skipped"].append(f"{pid} spouse {spouse}")
            continue
        kind = ev.get("kind")
        if kind not in KINDS:
            continue
        source = scrub_source(ev.get("source") or "")
        flags = flagged_text(ev.get("source") or "")
        if flags:
            report["flagged"].append(f"{pid} {kind}: {', '.join(flags)}")
        if not source:
            report["no_source"].append(f"{pid} {kind}")
            continue
        status = ev.get("label") or ev.get("status") or ""
        status = str(status).strip().lower()
        if status not in ("confirmed", "unconfirmed"):
            status = "unconfirmed"
            report["unlabeled"].append(f"{pid} {kind}")
        origin = ev.get("origin") if ev.get("origin") in ("structured", "bio_reviewed") else "structured"
        date_text = None if blank(ev.get("date_text")) else str(ev.get("date_text")).strip()
        parsed = parse_date(date_text)
        raw_place = None if blank(ev.get("place")) else strip_omitted(ev.get("place"))
        why = refuse_place(ev.get("place") or "")
        place_id = None
        if why:
            report["refused"].append((raw_place or ev.get("place"), why))
            raw_place = None
        elif raw_place:
            place_id = aliases.get(alias_key(raw_place))
            if not place_id:
                report["unmapped"].append(raw_place)
        mapped = places.get(place_id) or {}
        if place_excluded(pid, kind, raw_place or "", mapped.get("display_name") or "", person):
            place_id = None
        # Brickie Ukrainian origin is country-level and unconfirmed until Nathan says otherwise
        if kind == "origin" and (brickie_person(person) or looks_ukrainian(raw_place) or looks_ukrainian(mapped.get("display_name"))):
            status = "unconfirmed"
            if place_id and mapped:
                mapped["level"] = "country"
        rec = {
            "id": event_id(pid, kind, date_text, raw_place or "", spouse or ""),
            "person_id": pid, "spouse_id": spouse if spouse else None, "kind": kind,
            "date_text": date_text, "year": parsed["year"], "month": parsed["month"], "day": parsed["day"],
            "precision": parsed["precision"], "place_id": place_id, "origin": origin,
            "status": status, "source": source, "raw_place": raw_place,
        }
        if origin == "bio_reviewed":
            approvals.append(rec)
        kept.append(rec)
        report["by_kind"][kind] += 1
        report["by_status"][status] += 1
        if place_id:
            report["mapped"] += 1
        report["events"] += 1

    # bio-reviewed rows from the approved file, only when review_status is approved
    for row in bio_rows:
        if (row.get("review_status") or "").strip() != "approved":
            continue
        pid = (row.get("person_id") or "").strip()
        person = people.get(pid) or {}
        if person.get("is_living") is True:
            report["living_skipped"].append(pid)
            continue
        kind = (row.get("kind") or "").strip()
        if kind not in KINDS:
            continue
        source = scrub_source(row.get("source") or "")
        if not source:
            report["no_source"].append(f"{pid} {kind} bio")
            continue
        date_text = None if blank(row.get("date_text")) else str(row.get("date_text")).strip()
        raw_place = None if blank(row.get("corrected_place") or row.get("raw") or row.get("place")) else strip_omitted(
            row.get("corrected_place") or row.get("raw") or row.get("place")
        )
        parsed = parse_date(date_text)
        place_id = aliases.get(alias_key(raw_place)) if raw_place else (row.get("place_id") or None)
        mapped = places.get(place_id) or {}
        if place_excluded(pid, kind, raw_place or "", mapped.get("display_name") or "", person):
            place_id = None
        status = "unconfirmed" if kind == "origin" and brickie_person(person) else (
            "confirmed" if (row.get("status") or row.get("label") or "").strip().lower() == "confirmed" else "unconfirmed"
        )
        if kind == "origin" and (brickie_person(person) or looks_ukrainian(raw_place)):
            status = "unconfirmed"
            if place_id and mapped:
                mapped["level"] = "country"
        rec = {
            "id": event_id(pid, kind, date_text, raw_place or "", ""),
            "person_id": pid, "spouse_id": None, "kind": kind,
            "date_text": date_text, "year": parsed["year"], "month": parsed["month"], "day": parsed["day"],
            "precision": parsed["precision"], "place_id": place_id, "origin": "bio_reviewed",
            "status": status, "source": source, "raw_place": raw_place,
        }
        kept.append(rec)
        approvals.append(rec)
        report["by_kind"][kind] += 1
        report["by_status"][status] += 1
        if place_id:
            report["mapped"] += 1
        report["events"] += 1

    sql = []
    for p in places.values():
        sql.append(
            "INSERT INTO places (place_id, display_name, level, region, country, lat, lon, approved) VALUES "
            f"({q(p['place_id'])}, {q(p['display_name'])}, {q(p['level'])}, {q(p['region'])}, {q(p['country'])}, "
            f"{p['lat']}, {p['lon']}, 1) ON CONFLICT (place_id) DO UPDATE SET display_name=excluded.display_name, "
            "level=excluded.level, region=excluded.region, country=excluded.country, lat=excluded.lat, "
            "lon=excluded.lon, approved=excluded.approved;"
        )
    for raw, pid in aliases.items():
        sql.append(
            "INSERT INTO place_aliases (raw, place_id, approved) VALUES "
            f"({q(raw)}, {q(pid)}, 1) ON CONFLICT (raw) DO UPDATE SET place_id=excluded.place_id, approved=excluded.approved;"
        )
    for rec in approvals:
        aid = rec["id"]
        sql.append(
            "INSERT INTO bio_place_approvals (approval_id, person_id, kind, date_text, place_raw, review_status, source) VALUES "
            f"({q(aid)}, {q(rec['person_id'])}, {q(rec['kind'])}, {q(rec['date_text'])}, {q(rec['raw_place'])}, "
            f"'approved', {q(rec['source'])}) ON CONFLICT (approval_id) DO UPDATE SET review_status='approved', source=excluded.source;"
        )
    for rec in kept:
        cols = ["id", "person_id", "spouse_id", "kind", "date_text", "year", "month", "day",
                "precision", "place_id", "origin", "status", "source"]
        vals = ", ".join(q(rec[c]) for c in cols)
        upd = ", ".join(f"{c}=excluded.{c}" for c in cols[1:])
        sql.append(
            f"INSERT INTO life_events ({', '.join(cols)}) VALUES ({vals}) "
            f"ON CONFLICT (id) DO UPDATE SET {upd};"
        )

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "import.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    report["sql"] = str(out_dir / "import.sql")
    report["unmapped"] = sorted(set(report["unmapped"]))
    return report


def print_report(r, out=sys.stdout):
    print("=== Timeline import summary ===", file=out)
    print(f"Events: {r['events']}", file=out)
    print("By kind: " + ", ".join(f"{k} {v}" for k, v in sorted(r["by_kind"].items())), file=out)
    print("By status: " + ", ".join(f"{k} {v}" for k, v in sorted(r["by_status"].items())), file=out)
    print(f"Mapped places: {r['mapped']}", file=out)
    print(f"Places to review: {len(r['unmapped'])}", file=out)
    for x in r["unmapped"]:
        print(f"  - {x}", file=out)
    print(f"Skipped living people: {len(r['living_skipped'])}", file=out)
    for x in r["living_skipped"]:
        print(f"  - {x}", file=out)
    print(f"Ignored unapproved rows: {len(r['ignored'])}", file=out)
    for x in r["ignored"]:
        print(f"  - {x}", file=out)
    print(f"Refused places: {len(r['refused'])}", file=out)
    for x in r["refused"]:
        print(f"  - {x}", file=out)
    print(f"Flagged text: {len(r['flagged'])}", file=out)
    for x in r["flagged"]:
        print(f"  - {x}", file=out)
    print(f"Skipped, no source: {len(r['no_source'])}", file=out)
    print(f"SQL: {r['sql']}", file=out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("handoff", type=Path)
    ap.add_argument("--places", type=Path, required=True, help="approved place table (CSV, kept outside git)")
    ap.add_argument("--bio-places", type=Path, help="optional bio-places-review.csv (approved rows only; never committed)")
    ap.add_argument("--out", type=Path, default=Path("family-timeline-out"))
    ap.add_argument("--dry-run", action="store_true", help="write SQL and print counts; do not talk to D1")
    a = ap.parse_args(argv)
    report = run(a.handoff, [a.places], a.bio_places, a.out, dry_run=True)
    print_report(report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
