#!/usr/bin/env python3
"""Import timeline and map events into D1. Writes SQL; --dry-run needs no network.

    python3 tools/family_import/family_timeline_import.py family-handoff \\
        --places places.csv --bio-places bio-places-review.csv --dry-run --out family-timeline-out

The places file columns are exactly: place_name,level,lat,lon
The bio review file uses the researcher's header. Only review_status approved is imported.
Neither file is committed.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from family_dates import parse_date  # noqa: E402
from family_privacy import (  # noqa: E402
    blank, flagged_text, format_source, looks_ukrainian, place_excluded,
    polish_display, refuse_place, scrub_source, strip_omitted,
)

KINDS = {"birth", "marriage", "death", "burial", "immigration", "census",
         "residence", "naturalization", "military", "origin"}
SINGLE_KINDS = {"birth", "death", "burial"}
REPEATABLE_KINDS = {"residence", "census", "immigration", "military", "naturalization"}
LEVELS = {"town", "county", "state", "country"}
BIO_HEADER = [
    "origin", "person_slug", "person_name", "context", "approx_year", "place_as_found",
    "proposed_normalized_place", "confidence", "ambiguous", "mentions", "source_field",
    "source_snippet", "review_status", "reviewer_note", "corrected_place", "review_label",
    "review_note",
]
PLACE_HEADER = ["place_name", "level", "lat", "lon"]

CONTEXT_KIND = {
    "birth": "birth", "born": "birth", "birthplace": "birth",
    "marriage": "marriage", "married": "marriage",
    "death": "death", "died": "death",
    "burial": "burial", "buried": "burial",
    "immigration": "immigration", "immigrated": "immigration", "arrival": "immigration",
    "census": "census",
    "residence": "residence", "lived": "residence", "residence place": "residence",
    "naturalization": "naturalization", "naturalized": "naturalization",
    "military": "military",
    "origin": "origin",
}


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def event_id(person_id, kind, date_text, place, spouse_id="", origin=""):
    raw = "|".join([person_id or "", kind or "", date_text or "", place or "", spouse_id or "", origin or ""])
    return hashlib.sha256(raw.encode()).hexdigest()[:20]


def place_id_for(name):
    return hashlib.sha256(name.encode()).hexdigest()[:16]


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
    if not path or not Path(path).is_file():
        return [], []
    with Path(path).open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        return list(reader.fieldnames or []), list(reader)


def kind_of(context):
    s = str(context or "").strip().lower()
    if s in CONTEXT_KIND:
        return CONTEXT_KIND[s]
    for word, kind in CONTEXT_KIND.items():
        if re.search(rf"\b{re.escape(word)}\b", s):
            return kind
    return s if s in KINDS else None


def origin_of(value):
    s = str(value or "").strip().lower()
    if s in ("structured",):
        return "structured"
    return "bio_reviewed"


def is_structured_field(value):
    s = str(value or "").strip().lower()
    return s in {"structured field", "structured"}


def reviewed_place(row):
    corrected = (row.get("corrected_place") or "").strip()
    proposed = (row.get("proposed_normalized_place") or "").strip()
    return corrected or proposed


def note_text(row):
    return f"{row.get('reviewer_note') or ''} {row.get('review_note') or ''}".lower()


def own_life_kind(row):
    """Birth, death or burial when the note says the place is that event, even if it also mentions a census."""
    blob = note_text(row)
    if re.search(r"birth\s*place|birth certificate|birth record", blob):
        return "birth"
    if re.search(r"death\s*place|death certificate|death record", blob):
        return "death"
    if re.search(r"burial\s*place|burial certificate|burial record", blob):
        return "burial"
    return None


def note_says_residence(row):
    if own_life_kind(row):
        return False
    blob = note_text(row)
    return "census" in blob or "residence" in blob or "household" in blob


def note_says_own_event(row, kind):
    if note_says_residence(row):
        return False
    blob = note_text(row)
    return f"own {kind}" in blob or own_life_kind(row) == kind


def row_year(row):
    text = None if blank(row.get("approx_year")) else str(row.get("approx_year")).strip()
    return parse_date(text)["year"], text


def years_merge(a, b):
    return a is None or b is None or a == b


def place_key(rec):
    return (rec.get("place_label") or "").strip()


def find_merge_target(kept, pid, kind, year, place):
    """Event a prose row should merge into, or None."""
    same = [rec for rec in kept if rec["person_id"] == pid and rec["kind"] == kind]
    if kind in SINGLE_KINDS:
        structured = [rec for rec in same if rec.get("origin") == "structured"]
        return (structured or same or [None])[0]
    if kind == "marriage":
        for rec in same:
            if years_merge(rec.get("year"), year):
                return rec
        return None
    if kind in REPEATABLE_KINDS:
        for rec in same:
            if rec.get("year") == year and place_key(rec) == (place or "").strip():
                return rec
        return None
    return None


def match_structured(kept, row):
    """Structured event for a structured-field review row, or None."""
    pid = (row.get("person_slug") or "").strip()
    kind = kind_of(row.get("context"))
    year = parse_date(None if blank(row.get("approx_year")) else str(row.get("approx_year")).strip())["year"]
    raw = strip_omitted(row.get("place_as_found") or "")
    best, best_score = None, 0
    for rec in kept:
        if rec.get("origin") != "structured" or rec["person_id"] != pid:
            continue
        if kind and rec["kind"] != kind:
            continue
        if not kind and (row.get("context") or "").strip().lower() != rec["kind"]:
            continue
        year_hit = year is not None and rec.get("year") == year
        place_hit = bool(raw) and strip_omitted(rec.get("raw_place") or "") == raw
        if not year_hit and not place_hit:
            continue
        score = (2 if year_hit else 0) + (1 if place_hit else 0)
        if score > best_score:
            best, best_score = rec, score
    return best


def label_of(value):
    s = str(value or "").strip().lower()
    if s == "confirmed":
        return "confirmed"
    return "unconfirmed"


def load_places(path: Path):
    places, refused = {}, []
    header, rows = read_csv(path)
    if header and header != PLACE_HEADER:
        # still read by column name if the required columns are present
        missing = [c for c in PLACE_HEADER if c not in header]
        if missing:
            raise SystemExit(f"{path} must have columns {', '.join(PLACE_HEADER)}")
    for i, row in enumerate(rows, start=2):
        name = strip_omitted(row.get("place_name") or "")
        level = (row.get("level") or "").strip().lower()
        why = refuse_place(row.get("place_name") or "")
        if why:
            refused.append((name or f"places:{i}", why))
            continue
        if not name or level not in LEVELS:
            continue
        try:
            lat, lon = float(row.get("lat")), float(row.get("lon"))
        except (TypeError, ValueError):
            continue
        display = polish_display(name)
        places[name] = {
            "place_id": place_id_for(name),
            "display_name": display,
            "level": level,
            "region": None,
            "country": None,
            "lat": lat,
            "lon": lon,
            "approved": 1,
            "place_name": name,
        }
    return places, refused


def source_or_withheld(raw, report, label):
    flags = flagged_text(raw or "")
    if flags:
        report["flagged"].append(f"{label}: {', '.join(flags)}")
    cleaned = format_source(raw) if not isinstance(raw, str) else scrub_source(raw)
    if cleaned:
        return cleaned
    if str(raw or "").strip():
        return "Source withheld"
    return ""


def attach_place(place_text, places, report):
    """-> (place_id, place_label, mapped_row or None). Unmatched places keep their name and no pin."""
    if blank(place_text):
        return None, None, None
    why = refuse_place(place_text)
    name = strip_omitted(place_text)
    if why:
        report["refused"].append((name or place_text, why))
        return None, None, None
    hit = places.get(name) or places.get(place_text)
    if not hit:
        # exact match only, as specified
        report["unmatched"].append(name)
        return None, polish_display(name), None
    return hit["place_id"], hit["display_name"], hit


def run(handoff: Path, places_file, bio_file, out_dir: Path, dry_run=True):
    report = {
        "by_kind": Counter(), "by_status": Counter(),
        "mapped": 0, "unmatched": [], "living_skipped": [],
        "ignored": [], "flagged": [], "refused": [],
        "no_source": [], "unlabeled": [], "events": 0,
        "merged": 0, "unconfirmed_place_not_merged": 0, "year_conflicts": [], "held_out": [],
    }
    events_path = handoff / "timeline" / "events.json"
    events = json.loads(events_path.read_text(encoding="utf-8")) if events_path.is_file() else []
    people = load_people(handoff)
    places, refused = load_places(places_file) if places_file else ({}, [])
    report["refused"] = refused

    kept, approvals = [], []
    pending_unconfirmed = []

    def keep(rec):
        kept.append(rec)
        report["by_kind"][rec["kind"]] += 1
        report["by_status"][rec["status"]] += 1
        if rec["place_id"]:
            report["mapped"] += 1
        report["events"] += 1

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
        source = source_or_withheld(ev.get("source") or "", report, f"{pid} {kind}")
        if not source:
            report["no_source"].append(f"{pid} {kind}")
            continue
        status = str(ev.get("label") or ev.get("status") or "").strip().lower()
        if status not in ("confirmed", "unconfirmed"):
            status = "unconfirmed"
            report["unlabeled"].append(f"{pid} {kind}")
        origin = ev.get("origin") if ev.get("origin") in ("structured", "bio_reviewed") else "structured"
        date_text = None if blank(ev.get("date_text")) else str(ev.get("date_text")).strip()
        parsed = parse_date(date_text)
        raw_place = None if blank(ev.get("place")) else str(ev.get("place")).strip()
        # Raw export place text is only a matching key. A structured event gets a
        # place only from an approved structured-field review row.
        if raw_place and refuse_place(raw_place):
            report["refused"].append((raw_place, refuse_place(raw_place)))
        if kind == "origin" and (brickie_person(person) or looks_ukrainian(raw_place)):
            status = "unconfirmed"
        keep({
            "id": event_id(pid, kind, date_text, raw_place or "", spouse or "", "structured"),
            "person_id": pid, "spouse_id": spouse if spouse else None, "kind": kind,
            "date_text": date_text, "year": parsed["year"], "month": parsed["month"], "day": parsed["day"],
            "precision": parsed["precision"], "place_id": None, "place_label": None,
            "origin": "structured", "status": status, "source": source, "raw_place": raw_place,
        })

    if bio_file:
        header, rows = read_csv(bio_file)
        if header and any(col not in header for col in ("review_status", "person_slug", "context")):
            raise SystemExit("bio review CSV is missing required columns")
        for i, row in enumerate(rows, start=2):
            status_review = (row.get("review_status") or "").strip()
            if is_structured_field(row.get("origin")):
                if status_review != "approved":
                    report["ignored"].append(f"bio:{i} review_status={status_review or 'blank'}")
                    continue
                if note_says_residence(row):
                    row = dict(row)
                    row["context"] = "residence"
                target = match_structured(kept, row)
                if target is None:
                    report["ignored"].append(f"bio:{i} structured field matched no event")
                    continue
                person = people.get(target["person_id"]) or {}
                raw_place = reviewed_place(row)
                place_id, place_label, mapped = attach_place(raw_place, places, report)
                if place_excluded(target["person_id"], target["kind"], raw_place, place_label or "", person):
                    place_id, place_label, mapped = None, None, None
                target["place_id"] = place_id
                target["place_label"] = place_label
                label = str(row.get("review_label") or "").strip().lower()
                if label in ("confirmed", "unconfirmed"):
                    target["status"] = label
                if target["kind"] == "origin" and (brickie_person(person) or looks_ukrainian(raw_place) or looks_ukrainian(place_label)):
                    target["status"] = "unconfirmed"
                    if mapped:
                        mapped["level"] = "country"
                continue
            if status_review != "approved":
                report["ignored"].append(f"bio:{i} review_status={status_review or 'blank'}")
                continue
            context = str(row.get("context") or "").strip().lower()
            if not note_says_residence(row) and (context == "other mention" or context.startswith("other mention")):
                report["ignored"].append(f"bio:{i} context={row.get('context')!r}")
                continue
            pid = (row.get("person_slug") or "").strip()
            person = people.get(pid) or {}
            if not pid:
                report["ignored"].append(f"bio:{i} missing person_slug")
                continue
            if person.get("is_living") is True:
                report["living_skipped"].append(pid)
                continue
            kind = own_life_kind(row) or ("residence" if note_says_residence(row) else kind_of(row.get("context")))
            if kind not in KINDS:
                report["ignored"].append(f"bio:{i} context={row.get('context')!r}")
                continue
            source = source_or_withheld(row.get("source_snippet") or "", report, f"{pid} {kind} bio")
            if not source:
                report["no_source"].append(f"{pid} {kind} bio")
                continue
            year, year_text = row_year(row)
            if own_life_kind(row):
                own_event = next((rec for rec in kept if rec["person_id"] == pid and rec["kind"] == kind and rec.get("origin") == "structured"), None)
                if own_event and own_event.get("year") is not None:
                    year = own_event["year"]
                    year_text = own_event.get("date_text") or year_text
            parsed = parse_date(year_text)
            raw_place = reviewed_place(row)
            status = label_of(row.get("review_label"))
            target = find_merge_target(kept, pid, kind, year, raw_place)
            if (target is not None and kind in SINGLE_KINDS and target.get("origin") == "structured"
                    and target.get("year") is not None and year is not None
                    and abs(target["year"] - year) > 1
                    and not note_says_own_event(row, kind)):
                report["year_conflicts"].append(
                    f"{pid} {kind}: structured {target['year']}, prose {year}"
                )
                continue
            if target is not None:
                if target["status"] == "confirmed" and status == "unconfirmed":
                    if kind in SINGLE_KINDS:
                        # Decide after every merge into the Confirmed event, so a later
                        # Confirmed place can make this row a duplicate.
                        pending_unconfirmed.append({
                            "pid": pid, "kind": kind, "raw_place": raw_place, "source": source, "person": person,
                        })
                        continue
                    if not place_key(target):
                        report["unconfirmed_place_not_merged"] += 1
                        continue
                report["merged"] += 1
                if not place_key(target) and raw_place:
                    place_id, place_label, mapped = attach_place(raw_place, places, report)
                    if place_excluded(pid, kind, raw_place, place_label or "", person):
                        place_id, place_label, mapped = None, None, None
                    target["place_id"] = place_id
                    target["place_label"] = place_label
                    if kind == "origin" and (brickie_person(person) or looks_ukrainian(raw_place) or looks_ukrainian(place_label)):
                        target["status"] = "unconfirmed"
                        if mapped:
                            mapped["level"] = "country"
                if target.get("origin") != "structured" and status == "confirmed" and target["status"] != "confirmed":
                    target["status"] = "confirmed"
                    if raw_place:
                        place_id, place_label, mapped = attach_place(raw_place, places, report)
                        if place_excluded(pid, kind, raw_place, place_label or "", person):
                            place_id, place_label, mapped = None, None, None
                        target["place_id"] = place_id
                        target["place_label"] = place_label
                        target["source"] = source
                continue
            place_id, place_label, mapped = attach_place(raw_place, places, report)
            if place_excluded(pid, kind, raw_place, place_label or "", person):
                place_id, place_label, mapped = None, None, None
            origin = origin_of(row.get("origin"))
            if kind == "origin" and (brickie_person(person) or looks_ukrainian(raw_place) or looks_ukrainian(place_label)):
                status = "unconfirmed"
                if mapped:
                    mapped["level"] = "country"
            rec = {
                "id": event_id(pid, kind, year_text, raw_place or "", "", origin),
                "person_id": pid, "spouse_id": None, "kind": kind,
                "date_text": year_text, "year": parsed["year"], "month": parsed["month"], "day": parsed["day"],
                "precision": parsed["precision"] if parsed["year"] else "unknown",
                "place_id": place_id, "place_label": place_label,
                "origin": origin, "status": status, "source": source, "raw_place": raw_place,
            }
            keep(rec)
            if origin == "bio_reviewed":
                approvals.append(rec)

    for item in pending_unconfirmed:
        pid, kind, raw_place = item["pid"], item["kind"], item["raw_place"]
        person = item["person"]
        confirmed = next((rec for rec in kept if rec["person_id"] == pid and rec["kind"] == kind
                          and rec.get("origin") == "structured" and rec["status"] == "confirmed"), None)
        if confirmed is None or place_excluded(pid, kind, raw_place, raw_place, person):
            continue
        place_id, place_label, mapped = attach_place(raw_place, places, report)
        if place_key(confirmed):
            same = (confirmed.get("place_label") or "").strip().lower() == (place_label or raw_place or "").strip().lower()
            if same or (confirmed.get("place_id") and confirmed.get("place_id") == place_id):
                continue
        report["unconfirmed_place_not_merged"] += 1
        if not place_id:
            report["held_out"].append(f"{pid} {kind}: {raw_place or 'no place'} not in the places file")
            continue
        rec = {
            "id": event_id(pid, kind, confirmed.get("date_text"), raw_place or "", "", "bio_reviewed"),
            "person_id": pid, "spouse_id": None, "kind": kind,
            "date_text": confirmed.get("date_text"), "year": confirmed.get("year"),
            "month": confirmed.get("month"), "day": confirmed.get("day"),
            "precision": confirmed.get("precision") or "unknown",
            "place_id": place_id, "place_label": place_label,
            "origin": "bio_reviewed", "status": "unconfirmed", "source": item["source"], "raw_place": raw_place,
        }
        keep(rec)
        approvals.append(rec)

    sql = []
    for p in places.values():
        sql.append(
            "INSERT INTO places (place_id, display_name, level, region, country, lat, lon, approved) VALUES "
            f"({q(p['place_id'])}, {q(p['display_name'])}, {q(p['level'])}, {q(p['region'])}, {q(p['country'])}, "
            f"{p['lat']}, {p['lon']}, 1) ON CONFLICT (place_id) DO UPDATE SET display_name=excluded.display_name, "
            "level=excluded.level, lat=excluded.lat, lon=excluded.lon, approved=excluded.approved;"
        )
        sql.append(
            "INSERT INTO place_aliases (raw, place_id, approved) VALUES "
            f"({q(p['place_name'].lower())}, {q(p['place_id'])}, 1) ON CONFLICT (raw) DO UPDATE SET "
            "place_id=excluded.place_id, approved=excluded.approved;"
        )
    for rec in approvals:
        sql.append(
            "INSERT INTO bio_place_approvals (approval_id, person_id, kind, date_text, place_raw, review_status, source) VALUES "
            f"({q(rec['id'])}, {q(rec['person_id'])}, {q(rec['kind'])}, {q(rec['date_text'])}, {q(rec['place_label'])}, "
            f"'approved', {q(rec['source'])}) ON CONFLICT (approval_id) DO UPDATE SET review_status='approved', source=excluded.source;"
        )
    for rec in kept:
        cols = ["id", "person_id", "spouse_id", "kind", "date_text", "year", "month", "day",
                "precision", "place_id", "place_label", "origin", "status", "source"]
        vals = ", ".join(q(rec[c]) for c in cols)
        upd = ", ".join(f"{c}=excluded.{c}" for c in cols[1:])
        sql.append(
            f"INSERT INTO life_events ({', '.join(cols)}) VALUES ({vals}) "
            f"ON CONFLICT (id) DO UPDATE SET {upd};"
        )

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "import.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    report["sql"] = str(out_dir / "import.sql")
    report["unmatched"] = sorted(set(report["unmatched"]))
    report["unmatched_count"] = len(report["unmatched"])
    report["mapped"] = sum(1 for rec in kept if rec["place_id"])
    report["by_kind"] = Counter(rec["kind"] for rec in kept)
    report["by_status"] = Counter(rec["status"] for rec in kept)
    report["events"] = len(kept)
    return report


def brickie_person(person):
    blob = " ".join(str(person.get(k) or "") for k in ("branch", "maiden_name", "married_name", "display_name", "id"))
    return "brickie" in blob.lower()


def print_report(r, out=sys.stdout):
    print("=== Timeline import summary ===", file=out)
    print(f"Events: {r['events']}", file=out)
    print("By kind: " + ", ".join(f"{k} {v}" for k, v in sorted(r["by_kind"].items())), file=out)
    print("By status: " + ", ".join(f"{k} {v}" for k, v in sorted(r["by_status"].items())), file=out)
    print(f"Mapped places: {r['mapped']}", file=out)
    print(f"Unmatched places: {r['unmatched_count']}", file=out)
    for x in r["unmatched"]:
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
    print(f"Merged rows: {r['merged']}", file=out)
    print(f"Unconfirmed place not merged: {r['unconfirmed_place_not_merged']}", file=out)
    print(f"Year conflict, held: {len(r['year_conflicts'])}", file=out)
    for x in r["year_conflicts"]:
        print(f"  - {x}", file=out)
    print(f"Held out: {len(r['held_out'])}", file=out)
    for x in r["held_out"]:
        print(f"  - {x}", file=out)
    print(f"SQL: {r['sql']}", file=out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("handoff", type=Path)
    ap.add_argument("--places", type=Path, required=True, help="places CSV: place_name,level,lat,lon (never committed)")
    ap.add_argument("--bio-places", type=Path, help="bio-places-review.csv (approved rows only; never committed)")
    ap.add_argument("--out", type=Path, default=Path("family-timeline-out"))
    ap.add_argument("--dry-run", action="store_true", help="write SQL and print counts; do not talk to D1")
    a = ap.parse_args(argv)
    report = run(a.handoff, a.places, a.bio_places, a.out, dry_run=True)
    print_report(report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
