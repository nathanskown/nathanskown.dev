#!/usr/bin/env python3
"""Tests for convert_export.py and family_timeline_import.py. Fake data only."""
import csv
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import convert_export as conv  # noqa: E402
import family_dates as dates  # noqa: E402
import family_import as fi  # noqa: E402
import family_privacy as privacy  # noqa: E402
import family_timeline_import as tl  # noqa: E402

MIGRATIONS = HERE.parent.parent / "worker" / "family-migrations"


def write_json(path: Path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2), encoding="utf-8")


def apply_sql(db, sql_path):
    db.executescript(Path(sql_path).read_text(encoding="utf-8"))


class Dates(unittest.TestCase):
    def test_every_listed_format(self):
        cases = [
            ("19 March 1891", 1891, 3, 19, "day"),
            ("March 19, 1891", 1891, 3, 19, "day"),
            ("March 1891", 1891, 3, None, "month"),
            ("1891", 1891, None, None, "year"),
            ("About 1846", 1846, None, None, "about"),
            ("before 19 March 1891", 1891, 3, 19, "before"),
            ("3 August 1922 or 1923", 1922, None, None, "range"),
            ("18 [month unclear] 1877", 1877, None, 18, "year"),
        ]
        for text, y, m, d, p in cases:
            got = dates.parse_date(text)
            self.assertEqual((got["year"], got["month"], got["day"], got["precision"]), (y, m, d, p), text)


class Conversion(unittest.TestCase):
    def setUp(self):
        self.export = Path(tempfile.mkdtemp())
        self.out = Path(tempfile.mkdtemp())
        write_json(self.export / "people" / "ada-example.json", {
            "id": "ada-example", "full_name": "Ada Example (Testperson)", "is_living": False,
            "sex": "female", "branch": "Example", "status": "confirmed",
            "source": {"title": "Made-up census index", "url": "https://example.com/fake"},
            "birth": {"date": "2 March 1901", "place": "Faketown", "label": "Confirmed", "source": "Made-up birth record"},
            "death": {"date": "about 1980", "place": "Othertown", "label": None, "source": "Made-up death record"},
            "burial": {"date": None, "place": None, "label": None},
            "spouses": [{"person": "bob-sample", "marriage_date": "June 1925", "marriage_place": "Faketown",
                         "label": "Confirmed", "source": "Made-up marriage record"}],
            "events": [{"text": "Prose that must not become a timeline event.", "label": "Confirmed"}],
            "bio": "A made-up life story.",
        })
        write_json(self.export / "people" / "bob-sample.json", {
            "id": "bob-sample", "full_name": "Bob Sample", "is_living": False, "branch": "Example",
            "status": "unconfirmed", "source": "https://example.com/fake",
            "birth": {"date": "1899", "place": "Faketown", "label": "Confirmed", "source": "Made-up census"},
            "spouses": [{"person": "ada-example", "marriage_date": "June 1925", "marriage_place": "Faketown",
                         "label": "Confirmed", "source": "Made-up marriage record"}],
        })
        write_json(self.export / "people" / "cy-example.json", {
            "id": "cy-example", "full_name": "Cy Testperson", "is_living": True, "birth_year": 1990,
            "branch": "Example", "status": "confirmed", "source": "Made-up test record",
            "birth": {"date": "1990", "place": "ShouldNotAppear", "label": "Confirmed"},
            "parents": ["ada-example"],
        })
        write_json(self.export / "people" / "liv-placed.json", {
            "id": "liv-placed", "full_name": "Liv Placed", "is_living": True, "branch": "Example",
            "status": "confirmed", "source": "fake",
            "birth": {"date": "1988", "place": "Faketown", "label": "Confirmed", "source": "fake"},
        })

    def test_handoff_and_events(self):
        summary = conv.convert(self.export, self.out)
        ada = json.loads((self.out / "people" / "ada-example.json").read_text())
        self.assertEqual(ada["source"], "Made-up census index https://example.com/fake")
        self.assertNotIn("{", ada["source"])
        self.assertEqual(ada["given_name"], "Ada")
        self.assertEqual(ada["birth_place"], "Faketown")
        self.assertNotIn("events", ada)
        cy = json.loads((self.out / "people" / "cy-example.json").read_text())
        self.assertTrue(cy["is_living"])
        self.assertNotIn("birth_place", cy)
        self.assertNotIn("birth_year", cy)
        events = json.loads((self.out / "timeline" / "events.json").read_text())
        self.assertTrue(all(e["person_id"] != "cy-example" for e in events))
        self.assertTrue(all("Prose" not in json.dumps(e) for e in events))
        marriages = [e for e in events if e["kind"] == "marriage"]
        self.assertEqual(len(marriages), 1, "each marriage counted once per couple")
        unlabeled = [e for e in events if e["person_id"] == "ada-example" and e["kind"] == "death"]
        self.assertEqual(unlabeled[0]["label"], "unconfirmed")
        self.assertTrue(any("ada-example death" in x for x in summary["unlabeled"]))
        self.assertIn("cy-example", summary["living_skipped"])
        # existing importer accepts the handoff unchanged
        report = fi.Report()
        persons, rels, items = fi.load_handoff(self.out, report)
        self.assertIn("ada-example", persons)
        self.assertFalse(any("unknown" in why for _, why in report.skipped), report.skipped)

    def test_living_export_edited_to_add_places_still_skipped(self):
        raw = json.loads((self.export / "people" / "cy-example.json").read_text())
        raw["birth"]["place"] = "Faketown"
        raw["birth_place"] = "Faketown"
        write_json(self.export / "people" / "cy-example.json", raw)
        conv.convert(self.export, self.out)
        events = json.loads((self.out / "timeline" / "events.json").read_text())
        self.assertEqual([e for e in events if e["person_id"] == "cy-example"], [])
        cy = json.loads((self.out / "people" / "cy-example.json").read_text())
        self.assertNotIn("birth_place", cy)


class Import(unittest.TestCase):
    def setUp(self):
        self.handoff = Path(tempfile.mkdtemp())
        self.out = Path(tempfile.mkdtemp())
        write_json(self.handoff / "people" / "ada-example.json", {
            "id": "ada-example", "given_name": "Ada", "maiden_name": "Example", "is_living": False,
            "branch": "Example", "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "people" / "cy-example.json", {
            "id": "cy-example", "given_name": "Cy", "is_living": True, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "people" / "barbara-gassman.json", {
            "id": "barbara-gassman", "given_name": "Barbara", "maiden_name": "Gassman", "is_living": False,
            "branch": "Gassman", "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "people" / "brick-one.json", {
            "id": "brick-one", "given_name": "Ira", "maiden_name": "Brickie", "is_living": False,
            "branch": "Brickie", "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "people" / "emma-hoech.json", {
            "id": "emma-hoech", "given_name": "Emma", "maiden_name": "Hoech", "is_living": False,
            "branch": "Hoech", "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "people" / "ned-sample.json", {
            "id": "ned-sample", "given_name": "Ned", "maiden_name": "Sample", "is_living": False,
            "branch": "Sample", "status": "confirmed", "source": "fake",
        })
        write_json(self.handoff / "timeline" / "events.json", [
            {"person_id": "ada-example", "kind": "birth", "date_text": "2 March 1901", "place": "Faketown",
             "label": "confirmed", "source": "Made-up birth record", "origin": "structured"},
            {"person_id": "ada-example", "kind": "death", "date_text": "about 1980", "place": "12 Oak Street, Othertown",
             "label": "confirmed", "source": "informant named on a funeral home record", "origin": "structured"},
            {"person_id": "ada-example", "kind": "burial", "date_text": "1980",
             "place": "Pin Oak Cemetery, Warren County, Missouri",
             "label": "confirmed", "source": "Made-up burial", "origin": "structured"},
            {"person_id": "ada-example", "kind": "census", "date_text": "1910", "place": "Faketown",
             "source": "Made-up census", "origin": "structured"},
            {"person_id": "cy-example", "kind": "birth", "date_text": "1990", "place": "Faketown",
             "label": "confirmed", "source": "fake", "origin": "structured"},
            {"person_id": "barbara-gassman", "kind": "death", "date_text": "1964", "place": "Faketown",
             "label": "confirmed", "source": "Made-up death", "origin": "structured"},
            {"person_id": "brick-one", "kind": "origin", "date_text": "about 1870", "place": "Western Ukraine",
             "label": "confirmed", "source": "Family memory", "origin": "structured"},
            {"person_id": "ada-example", "kind": "residence", "date_text": "1920", "place": "Faketown",
             "label": "confirmed", "origin": "structured"},
            {"person_id": "ned-sample", "kind": "birth", "date_text": "1888", "place": "North Dakota",
             "label": "confirmed", "source": "Made-up state record", "origin": "structured"},
            {"person_id": "emma-hoech", "kind": "burial", "date_text": "1950", "place": "Adams County",
             "label": "confirmed", "source": "Made-up burial", "origin": "structured"},
        ])
        places = self.handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
            w.writerow({"place_name": "Faketown", "level": "town", "lat": "40.1", "lon": "-89.2"})
            w.writerow({"place_name": "Odolanów (Adelnau), Posen", "level": "town", "lat": "51.57", "lon": "17.67"})
            w.writerow({"place_name": "North Dakota", "level": "state", "lat": "47.5", "lon": "-100.5"})
            w.writerow({"place_name": "Pin Oak", "level": "town", "lat": "38.0", "lon": "-90.0"})
            w.writerow({"place_name": "Western Ukraine", "level": "country", "lat": "49.0", "lon": "24.0"})
            w.writerow({"place_name": "Adams County", "level": "county", "lat": "39.9", "lon": "-91.4"})
            w.writerow({"place_name": "Warren County", "level": "county", "lat": "38.7", "lon": "-91.1"})
        self.places = places
        bio = self.handoff / "bio-places-review.csv"
        header = ["origin", "person_slug", "person_name", "context", "approx_year", "place_as_found",
                  "proposed_normalized_place", "confidence", "ambiguous", "mentions", "source_field",
                  "source_snippet", "review_status", "reviewer_note", "corrected_place", "review_label",
                  "review_note"]
        with bio.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=header)
            w.writeheader()
            w.writerow({"origin": "prose", "person_slug": "ada-example", "person_name": "Ada Example",
                        "context": "residence", "approx_year": "1930", "place_as_found": "Faketown",
                        "proposed_normalized_place": "Faketown", "confidence": "low", "ambiguous": "",
                        "mentions": "1", "source_field": "bio", "source_snippet": "Made-up bio",
                        "review_status": "rejected", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Unconfirmed", "review_note": ""})
            w.writerow({"origin": "prose", "person_slug": "ada-example", "person_name": "Ada Example",
                        "context": "census", "approx_year": "1920", "place_as_found": "Wrongville",
                        "proposed_normalized_place": "Wrongville", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "bio", "source_snippet": "Made-up bio census",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "Faketown",
                        "review_label": "Confirmed", "review_note": ""})
            w.writerow({"origin": "prose", "person_slug": "ned-sample", "person_name": "Ned Sample",
                        "context": "residence", "approx_year": "1912", "place_as_found": "Nowhere County",
                        "proposed_normalized_place": "Nowhere County", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "bio",
                        "source_snippet": "See https://example.com/funeral-home/notice",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Unconfirmed", "review_note": ""})
            w.writerow({"origin": "prose", "person_slug": "emma-hoech", "person_name": "Emma Hoech",
                        "context": "burial", "approx_year": "1951", "place_as_found": "Adams County",
                        "proposed_normalized_place": "Adams County", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "bio", "source_snippet": "Made-up burial note",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Confirmed", "review_note": ""})
            # Structured-field rows update the matching export event. They never create a second event.
            w.writerow({"origin": "structured field", "person_slug": "ada-example", "person_name": "Ada Example",
                        "context": "birth", "approx_year": "1901", "place_as_found": "Faketown",
                        "proposed_normalized_place": "Faketown", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "birth", "source_snippet": "Made-up birth record",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Confirmed", "review_note": ""})
            w.writerow({"origin": "structured field", "person_slug": "ned-sample", "person_name": "Ned Sample",
                        "context": "birth", "approx_year": "1888", "place_as_found": "North Dakota",
                        "proposed_normalized_place": "North Dakota", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "birth", "source_snippet": "Made-up state record",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Unconfirmed", "review_note": ""})
            w.writerow({"origin": "structured field", "person_slug": "brick-one", "person_name": "Ira Brickie",
                        "context": "origin", "approx_year": "1870", "place_as_found": "Western Ukraine",
                        "proposed_normalized_place": "Western Ukraine", "confidence": "low", "ambiguous": "",
                        "mentions": "1", "source_field": "origin", "source_snippet": "Family memory",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Confirmed", "review_note": ""})
            w.writerow({"origin": "structured field", "person_slug": "ada-example", "person_name": "Ada Example",
                        "context": "burial", "approx_year": "1980", "place_as_found": "Unknownville",
                        "proposed_normalized_place": "Unknownville", "confidence": "low", "ambiguous": "",
                        "mentions": "1", "source_field": "burial", "source_snippet": "Made-up burial",
                        "review_status": "rejected", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Confirmed", "review_note": ""})
            w.writerow({"origin": "structured field", "person_slug": "ada-example", "person_name": "Ada Example",
                        "context": "burial", "approx_year": "1980",
                        "place_as_found": "Pin Oak Cemetery, Warren County, Missouri",
                        "proposed_normalized_place": "Warren County", "confidence": "high", "ambiguous": "",
                        "mentions": "1", "source_field": "burial", "source_snippet": "Made-up burial",
                        "review_status": "approved", "reviewer_note": "", "corrected_place": "",
                        "review_label": "Unconfirmed", "review_note": ""})
        self.bio = bio

    def db(self):
        db = sqlite3.connect(":memory:")
        db.execute("PRAGMA foreign_keys = ON")
        db.row_factory = sqlite3.Row
        for f in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(f.read_text())
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ada-example','Ada','Example',NULL,1901,'1980',0,'Example',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('cy-example','Cy',NULL,NULL,1990,NULL,1,'Example',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('barbara-gassman','Barbara','Gassman',NULL,1900,'1964',0,'Gassman',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('brick-one','Ira','Brickie',NULL,1870,'1940',0,'Brickie',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('emma-hoech','Emma','Hoech',NULL,1880,'1950',0,'Hoech',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ned-sample','Ned','Sample',NULL,1888,NULL,0,'Sample',NULL,'confirmed','fake','x')")
        return db

    def test_privacy_mapping_idempotent(self):
        report = tl.run(self.handoff, self.places, self.bio, self.out)
        self.assertTrue(any("cy-example" in x for x in report["living_skipped"]))
        self.assertFalse(any("Pin Oak Cemetery" in x for x in report["unmatched"]))
        self.assertTrue(any("street" in str(x).lower() or "house" in str(x).lower() for x in report["refused"]))
        self.assertTrue(any("rejected" in x for x in report["ignored"]))
        db = self.db()
        apply_sql(db, self.out / "import.sql")
        rows = list(db.execute("SELECT * FROM life_events"))
        self.assertFalse(any(r["person_id"] == "cy-example" for r in rows))
        death = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "death"][0]
        self.assertIsNone(death["place_id"])
        self.assertNotRegex(death["source"].lower(), r"informant|funeral")
        self.assertEqual(death["source"], "Source withheld")
        barb = [r for r in rows if r["person_id"] == "barbara-gassman" and r["kind"] == "death"][0]
        self.assertIsNone(barb["place_id"])
        origin = [r for r in rows if r["kind"] == "origin"][0]
        self.assertEqual(origin["status"], "unconfirmed")
        origin_place = db.execute("SELECT level FROM places WHERE place_id = ?", (origin["place_id"],)).fetchone()
        self.assertEqual(origin_place["level"], "country")
        self.assertEqual(origin["place_label"], "Western Ukraine")
        census = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "census" and r["origin"] == "structured"][0]
        self.assertEqual(census["status"], "unconfirmed")
        ned = [r for r in rows if r["person_id"] == "ned-sample" and r["kind"] == "birth"][0]
        self.assertEqual(ned["place_label"], "North Dakota", "state-level events keep their place")
        self.assertIsNotNone(ned["place_id"])
        self.assertEqual(ned["status"], "unconfirmed", "the reviewed label wins over the export label")
        burial = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "burial"]
        self.assertEqual(len(burial), 1, "a structured-field review row does not create a second event")
        self.assertEqual(burial[0]["place_label"], "Warren County")
        self.assertEqual(burial[0]["status"], "unconfirmed")
        self.assertNotIn("Pin Oak Cemetery", " ".join(str(r["place_label"] or "") for r in rows))
        census_raw = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "census" and r["date_text"] == "1910"][0]
        self.assertIsNone(census_raw["place_id"])
        self.assertFalse(census_raw["place_label"], "a structured event with no approved review keeps no place")
        unmatched = [r for r in rows if r["person_id"] == "ned-sample" and r["date_text"] == "1912"][0]
        self.assertIsNone(unmatched["place_id"])
        self.assertEqual(unmatched["place_label"], "Nowhere County")
        self.assertEqual(unmatched["source"], "Source withheld")
        emma_rows = [r for r in rows if r["person_id"] == "emma-hoech" and r["kind"] == "burial"]
        self.assertEqual(len(emma_rows), 1, "a prose burial merges into the structured burial")
        self.assertEqual(emma_rows[0]["place_label"], "Adams County")
        self.assertIsNotNone(emma_rows[0]["place_id"])
        places = list(db.execute("SELECT * FROM places"))
        self.assertTrue(all(p["level"] in ("town", "county", "state", "country") for p in places))
        fake = [p for p in places if p["display_name"] == "Faketown"][0]
        self.assertEqual((fake["lat"], fake["lon"]), (40.1, -89.2))
        adel = [p for p in places if "Adelnau" in p["display_name"] or "Odolan" in p["display_name"]][0]
        self.assertTrue(adel["display_name"].startswith("Adelnau (now Odolanów)"), adel["display_name"])
        bio_ok = [r for r in rows if r["origin"] == "bio_reviewed" and r["date_text"] == "1920"]
        self.assertEqual(len(bio_ok), 1, "approved bio rows are imported")
        self.assertEqual(bio_ok[0]["place_label"], "Faketown", "approved bio row uses the corrected place")
        self.assertEqual(bio_ok[0]["status"], "confirmed")
        n1 = db.execute("SELECT COUNT(*) FROM life_events").fetchone()[0]
        apply_sql(db, self.out / "import.sql")
        n2 = db.execute("SELECT COUNT(*) FROM life_events").fetchone()[0]
        self.assertEqual(n1, n2)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM places").fetchone()[0], len(places))
        self.assertFalse(any(r["date_text"] == "1930" for r in rows), "rejected bio rows are not imported")
        stored = " ".join(str(x) for r in rows for x in r)
        self.assertNotRegex(stored.lower(), r"informant|funeral home|funeral-home|12 oak")


BIO_HEADER = ["origin", "person_slug", "person_name", "context", "approx_year", "place_as_found",
              "proposed_normalized_place", "confidence", "ambiguous", "mentions", "source_field",
              "source_snippet", "review_status", "reviewer_note", "corrected_place", "review_label",
              "review_note"]


def bio_row(**kwargs):
    row = {k: "" for k in BIO_HEADER}
    row.update({"origin": "prose", "review_status": "approved", "source_snippet": "Made-up note",
                "review_label": "Confirmed", "confidence": "high", "mentions": "1"})
    row.update(kwargs)
    if not row["proposed_normalized_place"]:
        row["proposed_normalized_place"] = row.get("place_as_found") or ""
    return row


class ProseMerge(unittest.TestCase):
    def setUp(self):
        self.handoff = Path(tempfile.mkdtemp())
        self.out = Path(tempfile.mkdtemp())
        for pid, name in (("ada-example", "Ada"), ("ned-sample", "Ned"), ("bea-example", "Bea")):
            write_json(self.handoff / "people" / f"{pid}.json", {
                "id": pid, "given_name": name, "is_living": False, "branch": "Example",
                "status": "confirmed", "source": "fake",
            })
        write_json(self.handoff / "timeline" / "events.json", [
            {"person_id": "ada-example", "kind": "birth", "date_text": "1901", "place": "Raw birth",
             "label": "unconfirmed", "source": "Made-up birth", "origin": "structured"},
            {"person_id": "ada-example", "kind": "death", "date_text": "1980", "place": "Raw death",
             "label": "confirmed", "source": "Made-up death", "origin": "structured"},
            {"person_id": "ada-example", "kind": "marriage", "date_text": "1925", "place": "Raw marriage",
             "label": "confirmed", "source": "Made-up marriage", "origin": "structured"},
            {"person_id": "ada-example", "kind": "census", "date_text": "1910", "place": "Faketown",
             "label": "confirmed", "source": "Made-up census", "origin": "structured"},
            {"person_id": "ned-sample", "kind": "birth", "date_text": "1888", "place": "Raw birth",
             "label": "confirmed", "source": "Made-up birth", "origin": "structured"},
            {"person_id": "bea-example", "kind": "birth", "date_text": "1882", "place": "Raw birth",
             "label": "unconfirmed", "source": "Made-up birth", "origin": "structured"},
        ])
        places = self.handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
            w.writerow({"place_name": "Faketown", "level": "town", "lat": "40.1", "lon": "-89.2"})
            w.writerow({"place_name": "Othertown", "level": "town", "lat": "41.0", "lon": "-90.0"})
        self.places = places
        bio = self.handoff / "bio-places-review.csv"
        with bio.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=BIO_HEADER)
            w.writeheader()
            # Unconfirmed birth with no place takes a confirmed prose place when the year is within 1.
            w.writerow(bio_row(person_slug="ada-example", context="birth", approx_year="1902",
                               place_as_found="Faketown", review_label="Confirmed"))
            # A second prose birth collapses into the same event when the year is within 1.
            w.writerow(bio_row(person_slug="ada-example", context="birth", approx_year="1900",
                               place_as_found="Othertown", review_label="Unconfirmed"))
            # A birth year more than 1 away is held, and does not become the birthplace.
            w.writerow(bio_row(person_slug="ada-example", context="birth", approx_year="1910",
                               place_as_found="Othertown", review_label="Confirmed"))
            # A birth context whose note says census residence is a residence, not a birthplace.
            w.writerow(bio_row(person_slug="ned-sample", context="birth", approx_year="1910",
                               place_as_found="Othertown", review_label="Confirmed",
                               reviewer_note="1910 census residence"))
            # A marriage context whose note says census household is a residence, not a marriage.
            w.writerow(bio_row(person_slug="ada-example", context="marriage", approx_year="1900",
                               place_as_found="Othertown", review_label="Confirmed",
                               review_note="1900 census household"))
            # "Own birth" merges even when the year differs by more than 1.
            w.writerow(bio_row(person_slug="bea-example", context="birth", approx_year="1870",
                               place_as_found="Faketown", review_label="Confirmed",
                               review_note="Own birth"))
            # A census note still wins over "Own birth" when the note does not say birthplace.
            w.writerow(bio_row(person_slug="bea-example", context="birth", approx_year="1880",
                               place_as_found="Othertown", review_label="Confirmed",
                               reviewer_note="Own birth, census residence"))
            # Confirmed birth with no place refuses an unconfirmed prose place, which becomes its own event.
            w.writerow(bio_row(person_slug="ned-sample", context="birth", approx_year="1888",
                               place_as_found="Faketown", review_label="Unconfirmed"))
            # A birthplace note that also mentions the census stays a birth, on the person's birth year.
            w.writerow(bio_row(person_slug="ned-sample", context="birth", approx_year="1924",
                               place_as_found="Othertown", review_label="Confirmed",
                               reviewer_note="Birthplace Othertown on her 1924 certificate; also in the census"))
            # Unconfirmed birthplace whose place is not in the places file is held out.
            w.writerow(bio_row(person_slug="ada-example", context="death", approx_year="1980",
                               place_as_found="Missingville", review_label="Unconfirmed",
                               reviewer_note="Own deathplace"))
            # Confirmed death does not take an unconfirmed prose place.
            w.writerow(bio_row(person_slug="ada-example", context="death", approx_year="1980",
                               place_as_found="Othertown", review_label="Unconfirmed"))
            # Marriage merges when the year matches.
            w.writerow(bio_row(person_slug="ada-example", context="marriage", approx_year="1925",
                               place_as_found="Faketown", review_label="Confirmed"))
            # Marriage with a missing year merges into the existing marriage.
            w.writerow(bio_row(person_slug="ada-example", context="marriage", approx_year="",
                               place_as_found="Othertown", review_label="Confirmed"))
            # Marriage with a different year stays separate.
            w.writerow(bio_row(person_slug="ada-example", context="marriage", approx_year="1931",
                               place_as_found="Othertown", review_label="Confirmed"))
            # Census merges only when year and place both match. This structured census has no place yet.
            w.writerow(bio_row(person_slug="ada-example", context="census", approx_year="1910",
                               place_as_found="Faketown", review_label="Confirmed"))
            # Same census year and place collapses.
            w.writerow(bio_row(person_slug="ada-example", context="census", approx_year="1910",
                               place_as_found="Faketown", review_label="Confirmed"))
            # No structured burial: two prose rows become one event, confirmed wins and supplies the place.
            w.writerow(bio_row(person_slug="bea-example", context="burial", approx_year="1940",
                               place_as_found="Othertown", review_label="Unconfirmed"))
            w.writerow(bio_row(person_slug="bea-example", context="burial", approx_year="1941",
                               place_as_found="Faketown", review_label="Confirmed"))
            w.writerow(bio_row(person_slug="ada-example", context="other mention", approx_year="1905",
                               place_as_found="Faketown", review_label="Confirmed"))
        self.bio = bio

    def test_merge_rules(self):
        report = tl.run(self.handoff, self.places, self.bio, self.out)
        self.assertGreaterEqual(report["merged"], 4)
        self.assertGreaterEqual(report["unconfirmed_place_not_merged"], 1)
        self.assertTrue(any("other mention" in x for x in report["ignored"]))
        self.assertTrue(any("ada-example birth" in x and "1901" in x and "1910" in x for x in report["year_conflicts"]))
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        for f in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(f.read_text())
        for pid, name in (("ada-example", "Ada"), ("ned-sample", "Ned"), ("bea-example", "Bea")):
            db.execute(
                "INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES (?,?,NULL,NULL,1900,NULL,0,'Example',NULL,'confirmed','fake','x')",
                (pid, name),
            )
        apply_sql(db, self.out / "import.sql")
        rows = list(db.execute("SELECT * FROM life_events"))
        births = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "birth"]
        self.assertEqual(len(births), 1)
        self.assertEqual(births[0]["place_label"], "Faketown")
        self.assertEqual(births[0]["origin"], "structured")
        self.assertNotEqual(births[0]["place_label"], "Othertown")
        ned_residence = [r for r in rows if r["person_id"] == "ned-sample" and r["kind"] == "residence"]
        self.assertEqual(len(ned_residence), 1)
        self.assertEqual(ned_residence[0]["place_label"], "Othertown")
        self.assertEqual(ned_residence[0]["year"], 1910)
        deaths = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "death"]
        self.assertEqual(len(deaths), 1, "a confirmed death with no place takes the unconfirmed place as one Unconfirmed event")
        self.assertEqual(deaths[0]["place_label"], "Othertown")
        self.assertEqual(deaths[0]["status"], "unconfirmed")
        self.assertTrue(any("ada-example death" in x and "Othertown" in x for x in report["place_merges"]))
        self.assertTrue(any("Missingville" in x for x in report["held_out"]))
        marriages = [r for r in rows if r["kind"] == "marriage"]
        self.assertEqual(len(marriages), 2)
        household = [r for r in rows if r["person_id"] == "ada-example" and r["kind"] == "residence" and r["year"] == 1900]
        self.assertEqual(len(household), 1)
        self.assertEqual(household[0]["place_label"], "Othertown")
        bea_birth = [r for r in rows if r["person_id"] == "bea-example" and r["kind"] == "birth"]
        self.assertEqual(len(bea_birth), 1)
        self.assertEqual(bea_birth[0]["place_label"], "Faketown", "Own birth merges whatever the year")
        bea_residence = [r for r in rows if r["person_id"] == "bea-example" and r["kind"] == "residence"]
        self.assertEqual(len(bea_residence), 1, "a census note wins over Own birth")
        same_year = [r for r in marriages if r["date_text"] == "1925"][0]
        self.assertEqual(same_year["place_label"], "Faketown")
        self.assertEqual(same_year["origin"], "structured")
        censuses = [r for r in rows if r["kind"] == "census"]
        self.assertEqual(len(censuses), 2, "a census with no place is not an exact duplicate of a placed census")
        burials = [r for r in rows if r["person_id"] == "bea-example" and r["kind"] == "burial"]
        self.assertEqual(len(burials), 1)
        self.assertEqual(burials[0]["status"], "confirmed")
        self.assertEqual(burials[0]["place_label"], "Faketown")
        ned = [r for r in rows if r["person_id"] == "ned-sample" and r["kind"] == "birth"]
        ned_structured = [r for r in ned if r["origin"] == "structured"][0]
        self.assertEqual(ned_structured["place_label"], "Othertown",
                         "a confirmed birthplace note keeps the birth and the person's birth year")
        self.assertEqual(ned_structured["year"], 1888)
        ned_extra = [r for r in ned if r["status"] == "unconfirmed"]
        self.assertEqual(len(ned_extra), 1)
        self.assertEqual(ned_extra[0]["place_label"], "Faketown")
        self.assertFalse(any(r["kind"] == "residence" and r["year"] == 1924 for r in rows),
                         "a birthplace certificate note does not become a residence")
        self.assertFalse(any(r["date_text"] == "1905" for r in rows))


class DuplicateBirth(unittest.TestCase):
    def test_unconfirmed_birth_is_dropped_when_confirmed_birth_gets_the_same_place(self):
        handoff = Path(tempfile.mkdtemp())
        out = Path(tempfile.mkdtemp())
        write_json(handoff / "people" / "geo-example.json", {
            "id": "geo-example", "given_name": "Geo", "is_living": False, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(handoff / "people" / "barb-example.json", {
            "id": "barb-example", "given_name": "Barb", "is_living": False, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(handoff / "timeline" / "events.json", [
            {"person_id": "geo-example", "kind": "birth", "date_text": "1918", "place": "Raw birth",
             "label": "confirmed", "source": "Made-up birth", "origin": "structured"},
            {"person_id": "barb-example", "kind": "birth", "date_text": "1877", "place": "Raw birth",
             "label": "confirmed", "source": "Made-up birth", "origin": "structured"},
        ])
        places = handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
            w.writerow({"place_name": "Faketown", "level": "town", "lat": "40.1", "lon": "-89.2"})
            w.writerow({"place_name": "Othertown", "level": "town", "lat": "41.0", "lon": "-90.0"})
        bio = handoff / "bio-places-review.csv"
        with bio.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=BIO_HEADER)
            w.writeheader()
            # Unconfirmed own birth arrives before the confirmed place is filled.
            w.writerow(bio_row(person_slug="geo-example", context="birth", approx_year="1918",
                               place_as_found="Faketown", review_label="Unconfirmed",
                               review_note="Own birth"))
            w.writerow(bio_row(origin="structured field", person_slug="geo-example", context="birth",
                               approx_year="1918", place_as_found="Raw birth",
                               proposed_normalized_place="Faketown", review_label="Confirmed",
                               source_snippet="Made-up draft card"))
            # Confirmed birth stays without a place, so the unconfirmed birthplace stays its own event.
            w.writerow(bio_row(person_slug="barb-example", context="birth", approx_year="1877",
                               place_as_found="Othertown", review_label="Unconfirmed",
                               review_note="Own birthplace"))
        tl.run(handoff, places, bio, out)
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        for mig in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(mig.read_text())
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('geo-example','Geo',NULL,NULL,1918,NULL,0,'Example',NULL,'confirmed','fake','x')")
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('barb-example','Barb',NULL,NULL,1877,NULL,0,'Example',NULL,'confirmed','fake','x')")
        apply_sql(db, out / "import.sql")
        geo = list(db.execute("SELECT * FROM life_events WHERE person_id = 'geo-example' AND kind = 'birth'"))
        self.assertEqual(len(geo), 1, "the unconfirmed birth is a duplicate once the confirmed birth has the same place")
        self.assertEqual(geo[0]["place_label"], "Faketown")
        self.assertEqual(geo[0]["status"], "confirmed")
        barb = list(db.execute("SELECT * FROM life_events WHERE person_id = 'barb-example' AND kind = 'birth'"))
        self.assertEqual(len(barb), 1, "a confirmed birth with no place becomes one Unconfirmed birth that keeps the place")
        self.assertEqual(barb[0]["place_label"], "Othertown")
        self.assertEqual(barb[0]["status"], "unconfirmed")


class Followup(unittest.TestCase):
    def handoff(self):
        handoff = Path(tempfile.mkdtemp())
        write_json(handoff / "people" / "ada-example.json", {
            "id": "ada-example", "given_name": "Ada", "is_living": False, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(handoff / "timeline" / "events.json", [
            {"person_id": "ada-example", "kind": "birth", "date_text": "1901", "place": "Raw birth",
             "label": "confirmed", "source": "Made-up birth record; Made-up census 1910; Made-up death record",
             "origin": "structured"},
            {"person_id": "ada-example", "kind": "death", "date_text": "1980", "place": "Raw death",
             "label": "confirmed", "source": "Made-up death record", "origin": "structured"},
        ])
        places = handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
            w.writerow({"place_name": "Faketown", "level": "town", "lat": "40.1", "lon": "-89.2"})
            w.writerow({"place_name": "Switzerland", "level": "county", "lat": "46.8", "lon": "8.2"})
            w.writerow({"place_name": "Sampleland", "level": "state", "lat": "40.0", "lon": "-89.0"})
            w.writerow({"place_name": "Ukraine", "level": "country", "lat": "49.0", "lon": "32.0"})
        return handoff, places

    def db(self):
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        for mig in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(mig.read_text())
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ada-example','Ada',NULL,NULL,1901,'1980',0,'Example',NULL,'confirmed','fake','x')")
        return db

    def test_country_state_origin_draft_overrides_and_replace(self):
        handoff, places = self.handoff()
        out = Path(tempfile.mkdtemp())
        bio = handoff / "bio-places-review.csv"
        with bio.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=BIO_HEADER + ["timeline_status"])
            w.writeheader()
            w.writerow({**bio_row(person_slug="ada-example", context="birth", approx_year="1901",
                                  place_as_found="Sampleland", review_label="Confirmed",
                                  review_status="rejected", source_snippet="Made-up state birth"),
                        "timeline_status": "approved"})
            w.writerow(bio_row(person_slug="ada-example", context="residence", approx_year="1917",
                               place_as_found="Faketown", review_label="Confirmed",
                               source_snippet="Made-up draft card",
                               reviewer_note="Draft registration residence"))
            w.writerow(bio_row(person_slug="ada-example", context="origin", approx_year="",
                               place_as_found="Ukraine", review_label="Confirmed",
                               source_snippet="Family origin note"))
        overrides = handoff / "event-overrides.csv"
        with overrides.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=tl.OVERRIDE_HEADER)
            w.writeheader()
            w.writerow({"person_id": "ada-example", "kind": "death", "event_key": "1980",
                        "drop": "", "year": "1979", "date_text": "1979", "new_kind": "",
                        "place_id": "", "place_name": "", "clear_place": "1", "status": "unconfirmed",
                        "note": "Corrected death note (no street address given); lived on Oak Street"})
            w.writerow({"person_id": "ada-example", "kind": "burial", "event_key": "missing",
                        "drop": "1", "year": "", "date_text": "", "new_kind": "",
                        "place_id": "", "place_name": "", "clear_place": "", "status": "", "note": ""})
        report = tl.run(handoff, places, bio, out, overrides_file=overrides)
        self.assertTrue(any("ada-example" in x and "dropped" not in x for x in report["overrides_applied"]))
        self.assertTrue(any("burial" in x for x in report["overrides_unmatched"]))
        db = self.db()
        db.execute("INSERT INTO life_events (id, person_id, spouse_id, kind, date_text, year, month, day, precision, place_id, origin, status, source, place_label) VALUES ('stale', 'ada-example', NULL, 'census', '1910', 1910, NULL, NULL, 'year', NULL, 'structured', 'confirmed', 'Old row', NULL)")
        apply_sql(db, out / "import.sql")
        rows = list(db.execute("SELECT * FROM life_events"))
        self.assertFalse(any(r["id"] == "stale" for r in rows), "a re-import removes events that are no longer in the file")
        swiss = db.execute("SELECT level FROM places WHERE display_name = 'Switzerland'").fetchone()
        self.assertEqual(swiss["level"], "country")
        birth = [r for r in rows if r["kind"] == "birth"][0]
        self.assertEqual(birth["place_label"], "Sampleland")
        self.assertEqual(birth["source"], "Made-up birth record")
        self.assertFalse(any(r["kind"] == "residence" and r["year"] == 1917 for r in rows),
                         "a draft registration is not a residence")
        draft = [r for r in rows if r["kind"] == "registration"]
        self.assertEqual(len(draft), 1)
        self.assertEqual(draft[0]["place_label"], "Faketown")
        origin = [r for r in rows if r["kind"] == "origin"][0]
        self.assertEqual(origin["status"], "unconfirmed")
        self.assertEqual(db.execute("SELECT level FROM places WHERE place_id = ?", (origin["place_id"],)).fetchone()["level"], "country")
        death = [r for r in rows if r["kind"] == "death"][0]
        self.assertEqual(death["year"], 1979)
        self.assertIsNone(death["place_id"])
        self.assertEqual(death["status"], "unconfirmed")
        self.assertIn("no street address given", death["source"])
        self.assertNotIn("Oak Street", death["source"])
        self.assertNotIn("( address", death["source"])
        state = db.execute("SELECT level FROM places WHERE display_name = 'Sampleland'").fetchone()
        self.assertEqual(state["level"], "state")

    def test_relevant_source_falls_back_and_withholds(self):
        self.assertEqual(
            privacy.relevant_source("Made-up birth record; Made-up census 1910", "birth", "1901"),
            "Made-up birth record",
        )
        self.assertEqual(privacy.relevant_source("Made-up census 1910; Made-up directory", "death", "1980"),
                         "See the person's record")
        self.assertEqual(privacy.relevant_source("funeral home notice", "death", "1980"), "Source withheld")


class DryRunFixes(unittest.TestCase):
    def test_draft_card_citation_does_not_reclassify_a_birth(self):
        handoff = Path(tempfile.mkdtemp())
        out = Path(tempfile.mkdtemp())
        write_json(handoff / "people" / "ada-example.json", {
            "id": "ada-example", "given_name": "Ada", "is_living": False, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(handoff / "timeline" / "events.json", [
            {"person_id": "ada-example", "kind": "birth", "date_text": "1901", "place": "Faketown",
             "label": "confirmed", "source": "Made-up draft card", "origin": "structured"},
        ])
        places = handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
            w.writerow({"place_name": "Faketown", "level": "town", "lat": "40.1", "lon": "-89.2"})
        bio = handoff / "bio-places-review.csv"
        with bio.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=BIO_HEADER)
            w.writeheader()
            w.writerow(bio_row(origin="structured field", person_slug="ada-example", context="birth",
                               approx_year="1901", place_as_found="Faketown",
                               proposed_normalized_place="Faketown", review_label="Confirmed",
                               source_snippet="Made-up draft card"))
            w.writerow(bio_row(person_slug="ada-example", context="birth", approx_year="1901",
                               place_as_found="Faketown", review_label="Confirmed",
                               source_snippet="Birthplace on a draft card",
                               reviewer_note="Own birth, draft card"))
            w.writerow(bio_row(person_slug="ada-example", context="military", approx_year="1918",
                               place_as_found="Faketown", review_label="Confirmed",
                               source_snippet="Made-up draft card",
                               reviewer_note="Enlistment"))
            w.writerow(bio_row(person_slug="ada-example", context="residence", approx_year="1917",
                               place_as_found="Faketown", review_label="Confirmed",
                               reviewer_note="Registered for the draft"))
        before = tl.event_id("ada-example", "birth", "1901", "Faketown", "", "structured")
        tl.run(handoff, places, bio, out)
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        for mig in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(mig.read_text())
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ada-example','Ada',NULL,NULL,1901,NULL,0,'Example',NULL,'confirmed','fake','x')")
        apply_sql(db, out / "import.sql")
        rows = list(db.execute("SELECT * FROM life_events"))
        births = [r for r in rows if r["kind"] == "birth"]
        self.assertEqual(len(births), 1)
        self.assertEqual(births[0]["id"], before)
        self.assertEqual(births[0]["place_label"], "Faketown")
        self.assertEqual([r["kind"] for r in rows if r["year"] == 1918], ["military"])
        self.assertEqual(len([r for r in rows if r["kind"] == "registration"]), 1)

    def test_country_name_must_be_the_whole_place(self):
        self.assertEqual(tl.country_level("Mexico, Audrain County, Missouri", "county"), "county")
        self.assertEqual(tl.country_level("Mexico", "county"), "country")
        self.assertEqual(tl.country_level("Sampletown", "country"), "country")

    def test_override_can_clear_a_date(self):
        handoff = Path(tempfile.mkdtemp())
        out = Path(tempfile.mkdtemp())
        write_json(handoff / "people" / "ada-example.json", {
            "id": "ada-example", "given_name": "Ada", "is_living": False, "branch": "Example",
            "status": "confirmed", "source": "fake",
        })
        write_json(handoff / "timeline" / "events.json", [
            {"person_id": "ada-example", "kind": "birth", "date_text": "1901", "place": "Faketown",
             "label": "confirmed", "source": "Made-up birth", "origin": "structured"},
        ])
        places = handoff / "places.csv"
        with places.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["place_name", "level", "lat", "lon"])
            w.writeheader()
        overrides = handoff / "event-overrides.csv"
        with overrides.open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=tl.OVERRIDE_HEADER)
            w.writeheader()
            w.writerow({"person_id": "ada-example", "kind": "birth", "event_key": "1901", "year": "undated"})
        tl.run(handoff, places, None, out, overrides_file=overrides)
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        for mig in sorted(MIGRATIONS.glob("*.sql")):
            db.executescript(mig.read_text())
        db.execute("INSERT INTO persons (id, given_name, maiden_name, married_name, birth_year, death_date, is_living, branch, bio, status, source, updated_at) VALUES ('ada-example','Ada',NULL,NULL,1901,NULL,0,'Example',NULL,'confirmed','fake','x')")
        apply_sql(db, out / "import.sql")
        birth = db.execute("SELECT * FROM life_events WHERE kind = 'birth'").fetchone()
        self.assertIsNone(birth["date_text"])
        self.assertIsNone(birth["year"])

    def test_source_notes_drop_withheld_markers_and_fragments(self):
        self.assertEqual(privacy.scrub_source("[snippet withheld: sensitive wording]"), "")
        self.assertEqual(privacy.relevant_source("[snippet withheld: sensitive wording]", "birth", "1901"), "Source withheld")
        self.assertNotIn("(0 sources", privacy.scrub_source("County record (0 sources"))
        self.assertFalse(privacy.scrub_source("County record (").endswith("("))
        self.assertNotIn("[snippet withheld", privacy.scrub_source("County record [snippet withheld: sensitive wording]"))


class Sources(unittest.TestCase):
    def test_hyphen_and_url_sources_are_dropped(self):
        self.assertEqual(privacy.scrub_source("A funeral-home notice"), "")
        self.assertEqual(privacy.scrub_source("https://example.com/funeral-home/ada"), "")
        self.assertEqual(privacy.format_source({"title": "County record", "url": "https://obits.example.com/ada"}), "County record")
        self.assertEqual(privacy.format_source({"title": "Made-up index", "url": "https://example.com/a"}),
                         "Made-up index https://example.com/a")
        self.assertNotIn("{", privacy.format_source({"title": "Made-up index", "url": "https://example.com/a"}))

    def test_no_address_phrase_is_kept(self):
        self.assertEqual(
            privacy.scrub_source("Burial note (no street address given)"),
            "Burial note (no street address given)",
        )
        self.assertEqual(privacy.scrub_source("Residence, no address given"), "Residence, no address given")
        self.assertNotIn("Oak Street", privacy.scrub_source("Lived on Oak Street, no street address given"))
        self.assertEqual(privacy.refuse_place("12 Oak Street, Othertown"), "house number or street address")
        self.assertNotIn("street name", privacy.flagged_text("no street address given"))

    def test_saint_is_not_a_street(self):
        self.assertEqual(privacy.scrub_source("buried at St. Louis"), "buried at St. Louis")
        self.assertEqual(privacy.scrub_source("buried at St. Mary Cemetery"), "buried at St. Mary Cemetery")
        self.assertNotIn("Oak St", privacy.scrub_source("Lived on Oak St. for years"))
        self.assertEqual(privacy.refuse_place("12 Oak Street, Othertown"), "house number or street address")
        self.assertEqual(privacy.refuse_place("12 Oak St."), "house number or street address")
        self.assertIsNone(privacy.refuse_place("St. Louis"))


if __name__ == "__main__":
    unittest.main()
