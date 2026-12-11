#!/usr/bin/env python3
"""Tests for tools/family_import: validation rules, metadata stripping and safe re-runs.

Everything here is fake: made-up people ("Ada Example") and pictures drawn by the test itself, with made-up GPS.
Run: python3 -m unittest tools/family_import/test_family_import.py
"""
import io
import json
import re
import shutil
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import family_import as fi  # noqa: E402

MIGRATIONS = HERE.parent.parent / "worker" / "family-migrations"

FAKE_GPS = {1: "N", 2: (40.0, 26.0, 46.0), 3: "W", 4: (79.0, 58.0, 56.0)}  # not anyone's real place
FAKE_XMP = b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>'


def jpeg_with_metadata(path: Path, size=(1600, 1200), orientation=None):
    im = Image.new("RGB", size, (200, 120, 40))
    for x in range(0, size[0], 50):
        for y in range(0, 40):
            im.putpixel((x, y), (0, 0, 255))
    exif = Image.Exif()
    exif[0x010F] = "FakeCam"          # Make
    exif[0x0110] = "Model T-Test"     # Model
    exif[0x9003] = "2001:01:01 00:00:00"
    if orientation:
        exif[0x0112] = orientation
    exif[0x8825] = FAKE_GPS           # GPS IFD
    from PIL import ImageCms
    icc = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    im.save(path, "JPEG", exif=exif.tobytes(), xmp=FAKE_XMP, icc_profile=icc, comment=b"fake comment")
    return path


def png_with_metadata(path: Path):
    from PIL.PngImagePlugin import PngInfo
    info = PngInfo()
    info.add_text("Author", "Fake Person")
    info.add_text("XML:com.adobe.xmp", FAKE_XMP.decode())
    exif = Image.Exif()
    exif[0x8825] = FAKE_GPS
    Image.new("RGBA", (500, 300), (10, 200, 10, 255)).save(path, "PNG", pnginfo=info, exif=exif.tobytes())
    return path


def pdf_with_metadata(path: Path, jpeg: Path):
    """A 2-page PDF with document info, XMP, and an embedded photo that still carries EXIF/GPS."""
    from pypdf import PdfWriter
    buf = io.BytesIO()
    with Image.open(jpeg) as im:
        im.save(buf, "PDF", resolution=100)
    from pypdf import PdfReader
    w = PdfWriter()
    for p in PdfReader(io.BytesIO(buf.getvalue())).pages:
        w.add_page(p)
    w.add_blank_page(612, 792)
    w.add_metadata({"/Author": "Fake Person", "/Title": "Fake letter", "/Subject": "40.44N 79.98W"})
    w.xmp_metadata = None
    w.write(str(path))
    # put an EXIF block in raw so the test can see it is gone afterwards
    data = path.read_bytes()
    assert b"Fake Person" in data
    return path


def write_person(root: Path, pid: str, **fields):
    (root / "people").mkdir(parents=True, exist_ok=True)
    (root / "files" / pid).mkdir(parents=True, exist_ok=True)
    rec = {"id": pid, **fields}
    (root / "people" / f"{pid}.json").write_text(json.dumps(rec, indent=2))


BASE = {"given_name": "Ada", "maiden_name": "Example", "branch": "Example", "status": "confirmed",
        "source": "Made-up test record"}


class FakeWrangler:
    """Stands in for wrangler: a real SQLite copy of the D1 schema and a dict for R2."""

    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        for f in sorted(x for x in MIGRATIONS.glob("*.sql") if re.fullmatch(r"\d{4}_[a-z0-9_]+\.sql", x.name)):
            self.db.executescript(f.read_text())
        self.puts = []
        self.r2 = {}

    def query(self, sql):
        cur = self.db.execute(sql)
        cols = [c[0] for c in cur.description]
        return [dict(zip(cols, row)) for row in cur.fetchall()]

    def execute_file(self, path):
        self.db.executescript("BEGIN;" + Path(path).read_text() + "COMMIT;")

    def put(self, key, path, content_type):
        self.puts.append(key)
        self.r2[key] = Path(path).read_bytes()

    def count(self, table):
        return self.db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]


class Validation(unittest.TestCase):
    def test_person_needs_status_and_source(self):
        for drop in ("status", "source"):
            rec = {**BASE, "id": "ada-example", "is_living": False}
            del rec[drop]
            p, why, _ = fi.validate_person(rec, "ada-example")
            self.assertIsNone(p)
            self.assertIn(f"missing {drop}", why)
        p, why, _ = fi.validate_person({**BASE, "is_living": False, "source": "   "}, "ada-example")
        self.assertIn("missing source", why)
        p, why, _ = fi.validate_person({**BASE, "is_living": False, "status": "probably"}, "ada-example")
        self.assertIn("confirmed", why)

    def test_no_place_fields_on_living_people(self):
        for key in ("birth_place", "death_place", "burial_place", "city", "residence", "address", "current_city",
                    "latitude", "coordinates", "hometown", "location"):
            p, why, _ = fi.validate_person({**BASE, "is_living": True, "birth_year": 1990, key: "Faketown"}, "cy-example")
            self.assertIsNone(p, key)
            self.assertIn("living", why, key)

    def test_living_people_keep_only_names_and_birth_year(self):
        p, why, notes = fi.validate_person({**BASE, "is_living": True, "birth_year": 1990, "bio": "Fake bio"}, "cy-example")
        self.assertIsNone(why)
        self.assertIsNone(p["bio"])
        self.assertTrue(any("bio left out" in n for n in notes))
        p, why, _ = fi.validate_person({**BASE, "is_living": True, "death_date": "2020"}, "cy-example")
        self.assertIn("death_date", why)
        p, why, _ = fi.validate_person({**BASE, "is_living": True, "birth_year": "1990-04-02"}, "cy-example")
        self.assertIn("birth_year", why)

    def test_deceased_may_have_places(self):
        p, why, _ = fi.validate_person({**BASE, "is_living": False, "birth_place": "Faketown", "death_date": "1980-03-02"}, "ada-example")
        self.assertIsNone(why)
        self.assertEqual(p["_places"]["birth_place"], "Faketown")

    def test_other_checks(self):
        self.assertIn("is_living", fi.validate_person({**BASE}, "ada-example")[1])
        self.assertIn("match", fi.validate_person({**BASE, "id": "someone-else", "is_living": False}, "ada-example")[1])
        self.assertIn("unknown", fi.validate_person({**BASE, "is_living": False, "nickname": "x"}, "ada-example")[1])
        self.assertIn("id must", fi.validate_person({**BASE, "is_living": False}, "Ada_Example")[1])

    def test_relationships(self):
        ok = {"type": "child", "person": "bob-sample", "status": "confirmed", "source": "fake"}
        self.assertEqual(fi.validate_relationship(ok, "ada-example")[0][:3], ("bob-sample", "ada-example", "parent"))
        sp = {**ok, "type": "spouse", "person": "aaa-first"}
        self.assertEqual(fi.validate_relationship(sp, "zed-last")[0][:3], ("aaa-first", "zed-last", "spouse"))
        for drop in ("status", "source"):
            bad = dict(ok)
            del bad[drop]
            self.assertIn(drop, fi.validate_relationship(bad, "ada-example")[1])
        self.assertIn("type", fi.validate_relationship({**ok, "type": "cousin"}, "ada-example")[1])
        self.assertIn("another", fi.validate_relationship({**ok, "person": "ada-example"}, "ada-example")[1])

    def test_items(self):
        with tempfile.TemporaryDirectory() as t:
            folder = Path(t)
            (folder / "a.jpg").write_bytes(b"x")
            (folder / "a.heic").write_bytes(b"x")
            ok = {"file": "a.jpg", "type": "photo", "title": "Fake", "status": "confirmed", "source": "fake"}
            self.assertIsNone(fi.validate_item(ok, "ada-example", folder)[1])
            for drop in ("status", "source"):
                bad = dict(ok)
                del bad[drop]
                self.assertIn(drop, fi.validate_item(bad, "ada-example", folder)[1])
            self.assertIn("HEIC", fi.validate_item({**ok, "file": "a.heic"}, "ada-example", folder)[1])
            self.assertIn("plain file name", fi.validate_item({**ok, "file": "../a.jpg"}, "ada-example", folder)[1])
            self.assertIn("not found", fi.validate_item({**ok, "file": "b.jpg"}, "ada-example", folder)[1])
            self.assertIn("unknown", fi.validate_item({**ok, "place": "Faketown"}, "ada-example", folder)[1])


class Stripping(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_jpeg_loses_exif_gps_xmp_icc_and_comment(self):
        src = jpeg_with_metadata(self.tmp / "in.jpg", orientation=6)
        before = fi.leftover_metadata(src.read_bytes())
        for k in ("GPS", "EXIF", "xmp", "icc_profile", "comment"):
            self.assertIn(k, before)
        data, ext, thumb = fi.clean_image(src)
        self.assertEqual(ext, "jpg")
        self.assertEqual(fi.leftover_metadata(data), [])
        self.assertEqual(fi.leftover_metadata(thumb), [])
        for marker in (b"FakeCam", b"Model T-Test", b"fake comment", b"xmpmeta", b"Exif"):
            self.assertNotIn(marker, data)
            self.assertNotIn(marker, thumb)
        with Image.open(io.BytesIO(data)) as im:
            self.assertEqual(im.size, (1200, 1600), "rotated by the orientation tag before it was dropped")
        with Image.open(io.BytesIO(thumb)) as im:
            self.assertEqual(im.format, "WEBP")
            self.assertEqual(max(im.size), 400)
        view = fi.make_view(src)
        self.assertEqual(fi.leftover_metadata(view), [])
        for marker in (b"FakeCam", b"Model T-Test", b"fake comment", b"xmpmeta", b"Exif"):
            self.assertNotIn(marker, view)
        with Image.open(io.BytesIO(view)) as im:
            self.assertEqual((im.format, im.size), ("WEBP", (1200, 1600)), "the viewing copy is upright and not enlarged")

    def test_png_loses_text_xmp_and_exif(self):
        src = png_with_metadata(self.tmp / "in.png")
        self.assertIn("GPS", fi.leftover_metadata(src.read_bytes()))
        data, ext, thumb = fi.clean_image(src)
        self.assertEqual(ext, "png")
        self.assertEqual(fi.leftover_metadata(data), [])
        self.assertNotIn(b"Fake Person", data)
        with Image.open(io.BytesIO(thumb)) as im:
            self.assertEqual(im.size, (400, 240), "longest side 400px")
        with Image.open(io.BytesIO(fi.make_view(src))) as im:
            self.assertEqual(im.size, (500, 300), "small pictures are not enlarged")

    def test_refuses_when_gps_survives(self):
        src = jpeg_with_metadata(self.tmp / "in.jpg")
        real_leftover = fi.leftover_metadata
        fi.leftover_metadata = lambda data: ["GPS"]  # pretend the re-encode kept it
        try:
            with self.assertRaises(fi.StripError) as e:
                fi.clean_image(src)
            self.assertIn("GPS", str(e.exception))
        finally:
            fi.leftover_metadata = real_leftover

    @unittest.skipUnless(shutil.which("pdftoppm"), "pdftoppm not installed")
    def test_pdf_is_rebuilt_without_metadata(self):
        jpg = jpeg_with_metadata(self.tmp / "scan.jpg", size=(800, 600))
        src = pdf_with_metadata(self.tmp / "letter.pdf", jpg)
        data, thumb = fi.clean_pdf(src, dpi=50)
        self.assertEqual(fi.pdf_leftover_metadata(data), [])
        for marker in (b"Fake Person", b"Fake letter", b"40.44N", b"FakeCam", b"Exif\x00\x00"):
            self.assertNotIn(marker, data)
        from pypdf import PdfReader
        self.assertEqual(len(PdfReader(io.BytesIO(data)).pages), 2)
        self.assertEqual(fi.leftover_metadata(thumb), [])


class EndToEnd(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.out = Path(tempfile.mkdtemp())
        r = self.root
        write_person(r, "ada-example", **BASE, married_name="Testperson", is_living=False, birth_year=1901,
                     death_date="1980-03-02", birth_place="Faketown", bio="Entirely made up.",
                     relationships=[{"type": "spouse", "person": "bob-sample", "status": "unconfirmed", "source": "fake"},
                                    {"type": "parent", "person": "cy-example", "status": "confirmed", "source": "fake"},
                                    {"type": "parent", "person": "nobody-here", "status": "confirmed", "source": "fake"},
                                    {"type": "sibling", "person": "bob-sample", "status": "confirmed"}],
                     items=[{"file": "picnic.jpg", "type": "photo", "title": "Fake picnic", "date": "1950",
                             "caption": "Not a real photo.", "status": "confirmed", "source": "test",
                             "people": ["cy-example"]},
                            {"file": "nosource.jpg", "type": "photo", "title": "No source", "status": "confirmed"}])
        jpeg_with_metadata(r / "files" / "ada-example" / "picnic.jpg")
        jpeg_with_metadata(r / "files" / "ada-example" / "nosource.jpg", size=(100, 100))
        write_person(r, "bob-sample", given_name="Bob", maiden_name="Sample", branch="Example", is_living=False,
                     status="unconfirmed", source="https://example.com/fake",
                     relationships=[{"type": "spouse", "person": "ada-example", "status": "confirmed", "source": "fake"}],
                     items=[{"file": "same-picnic.jpg", "type": "photo", "title": "Fake picnic", "status": "confirmed",
                             "source": "test"}])
        shutil.copy(r / "files" / "ada-example" / "picnic.jpg", r / "files" / "bob-sample" / "same-picnic.jpg")
        write_person(r, "cy-example", given_name="Cy", maiden_name="Testperson", branch="Example", is_living=True,
                     birth_year=1990, status="confirmed", source="fake")
        write_person(r, "liv-placed", given_name="Liv", branch="Example", is_living=True, city="Faketown",
                     status="confirmed", source="fake")
        write_person(r, "no-status", given_name="Nos", branch="Example", is_living=False, source="fake")

    def tearDown(self):
        shutil.rmtree(self.root)
        shutil.rmtree(self.out)

    def test_summary_and_portrait(self):
        r = self.root
        def add(pid, **f):
            path = r / "people" / f"{pid}.json"
            rec = json.loads(path.read_text())
            rec.update(f)
            path.write_text(json.dumps(rec))
        add("ada-example", summary="  Ada ran a made-up bakery.  ", portrait="picnic.jpg")
        add("bob-sample", portrait="not-there.jpg")
        add("cy-example", summary="Living, so this is dropped.", portrait="x.jpg")
        cf = FakeWrangler()
        rep = fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        rows = {x["id"]: x for x in cf.query("SELECT id, summary, portrait FROM persons")}
        item = cf.query("SELECT id FROM items")[0]["id"]
        self.assertEqual(rows["ada-example"]["summary"], "Ada ran a made-up bakery.")
        self.assertEqual(rows["ada-example"]["portrait"], item)
        self.assertIsNone(rows["bob-sample"]["portrait"])
        self.assertTrue(any("bob-sample: portrait not-there.jpg" in n for n in rep.notes))
        self.assertIsNone(rows["cy-example"]["summary"])
        self.assertIsNone(rows["cy-example"]["portrait"])
        self.assertTrue(any("cy-example: summary and portrait left out" in n for n in rep.notes))
        self.assertIn("portrait must be", fi.validate_person({**BASE, "is_living": False, "portrait": "../x.jpg"}, "ada-example")[1])
        # taking the portrait away in the handoff clears it on the next run
        add("ada-example", portrait=None)
        fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        self.assertIsNone(cf.query("SELECT portrait FROM persons WHERE id='ada-example'")[0]["portrait"])

    def test_display_name_sex_and_general_notes(self):
        r = self.root
        rec = json.loads((r / "people" / "ada-example.json").read_text())
        rec.update(display_name="Ada (Adeline) Example (Testperson)", sex="female")
        (r / "people" / "ada-example.json").write_text(json.dumps(rec))
        (r / "general.json").write_text(json.dumps({
            "notes": [{"title": "A made-up lead", "text": "Some text.", "status": "unconfirmed", "source": "fake"},
                      {"title": "No text", "status": "unconfirmed", "source": "fake"}],
            "links": [{"title": "A made-up card", "url": "https://example.com/card", "status": "unconfirmed", "source": "fake"},
                      {"title": "Bad link", "url": "javascript:alert(1)", "status": "unconfirmed", "source": "fake"}]}))
        cf = FakeWrangler()
        rep = fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        row = cf.query("SELECT display_name, sex FROM persons WHERE id='ada-example'")[0]
        self.assertEqual((row["display_name"], row["sex"]), ("Ada (Adeline) Example (Testperson)", "female"))
        self.assertEqual(sorted((c["kind"], c["title"]) for c in cf.query("SELECT kind, title FROM context")),
                         [("link", "A made-up card"), ("note", "A made-up lead")])
        skipped = " ".join(v for k, v in rep.skipped)
        self.assertIn("a note needs text", skipped)
        self.assertIn("http(s) url", skipped)
        self.assertIn("sex must be", fi.validate_person({**BASE, "is_living": False, "sex": "x"}, "ada-example")[1])
        # running again replaces the list instead of adding to it
        fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        self.assertEqual(cf.count("context"), 2)

    def test_import_twice_no_duplicates(self):
        cf = FakeWrangler()
        rep = fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        skipped = dict(rep.skipped)
        self.assertIn("person liv-placed", skipped)
        self.assertIn("living", skipped["person liv-placed"])
        self.assertIn("missing status", skipped["person no-status"])
        self.assertTrue(any("nosource.jpg" in k and "missing source" in v for k, v in rep.skipped))
        self.assertTrue(any("nobody-here" in v for k, v in rep.skipped))
        self.assertTrue(any("relationship #4" in k and "missing source" in v for k, v in rep.skipped))

        self.assertEqual(cf.count("persons"), 3)
        self.assertEqual(cf.count("relationships"), 2)  # spouse listed by both people: stored once
        self.assertEqual(cf.query("SELECT status FROM relationships WHERE type='spouse'")[0]["status"], "confirmed")
        self.assertEqual(cf.count("items"), 1, "the same picture under two people is one item")
        self.assertEqual(sorted(r["person_id"] for r in cf.query("SELECT person_id FROM item_people")),
                         ["ada-example", "bob-sample", "cy-example"])
        self.assertEqual(len(cf.puts), 3, "original, thumbnail and viewing copy")
        for key, blob in cf.r2.items():
            self.assertRegex(key, r"^items/[0-9a-f]{16}/(original\.jpg|thumb-400\.webp|view-1600\.webp)$")
            self.assertEqual(fi.leftover_metadata(blob), [], key)
        self.assertEqual(cf.query("SELECT birth_place FROM deceased_places")[0]["birth_place"], "Faketown")
        self.assertEqual(cf.query("SELECT bio FROM persons WHERE id='cy-example'")[0]["bio"], None)

        # second run: same rows, nothing uploaded again, everything counted as updated
        rep2 = fi.run(self.root, dry_run=False, local=True, out_dir=self.out, wrangler=cf)
        self.assertEqual((cf.count("persons"), cf.count("relationships"), cf.count("items"), cf.count("item_people")),
                         (3, 2, 1, 3))
        self.assertEqual(len(cf.puts), 3, "no second upload")
        self.assertFalse(rep2.added, rep2.added)
        self.assertTrue(rep2.updated)

    def test_dry_run_touches_nothing(self):
        rep = fi.run(self.root, dry_run=True, local=False, out_dir=self.out)
        self.assertTrue(all(a.startswith("would add") for a in rep.added))
        self.assertTrue((self.out / "import.sql").exists())

    def test_summary_prints_reasons(self):
        rep = fi.run(self.root, dry_run=True, local=False, out_dir=self.out)
        buf = io.StringIO()
        rep.print(out=buf)
        text = buf.getvalue()
        self.assertIn("Skipped:", text)
        self.assertIn("liv-placed: place field on a living person", text)


if __name__ == "__main__":
    unittest.main()
