#!/usr/bin/env python3
"""Import a family handoff folder into the private archive (D1 "family" + R2 "family-archive").

Run it on your own computer, never in GitHub Actions. See tools/family_import/README.md for the folder format.

    python3 tools/family_import/family_import.py family-handoff --dry-run     # check everything, upload nothing
    python3 tools/family_import/family_import.py family-handoff               # upload (needs CLOUDFLARE_API_TOKEN)

What it does with every file: re-encodes it from its pixels so ALL metadata (EXIF, GPS, XMP, IPTC, comments, color
profiles) is gone, checks that no GPS or EXIF survived, makes a 768px WebP thumbnail, uploads both to R2 under a key
that holds no names, and writes the database rows. Running it again updates rows in place: nothing is duplicated.

It refuses (and says why): any record without status or source, any place field on a living person, unknown fields,
and any image that still carries GPS or EXIF after stripping.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image, ImageCms, ImageOps
except ImportError:  # pragma: no cover
    sys.exit("Pillow is needed: python3 -m pip install -r tools/family_import/requirements.txt")

Image.MAX_IMAGE_PIXELS = 200_000_000  # big scans are fine; refuse absurd "decompression bomb" files

BUCKET = "family-archive"
DATABASE = "family"
THUMB_PX = 400   # tiles are about 240px wide; 400 stays sharp on high-density screens
VIEW_PX = 1600   # the copy shown on an item page; the original is kept for "Download original"
STATUSES = {"confirmed", "unconfirmed"}
ITEM_TYPES = {"photo", "document", "clipping"}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")
DATE_RE = re.compile(r"^\d{4}(-\d{2}(-\d{2})?)?$")
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp", ".gif", ".bmp"}
PDF_EXT = {".pdf"}

PERSON_FIELDS = {"id", "given_name", "maiden_name", "married_name", "birth_year", "death_date", "is_living", "branch",
                 "bio", "summary", "portrait", "display_name", "sex", "status", "source", "relationships", "items"}
# allowed only for people who have died
DECEASED_PLACE_FIELDS = {"birth_place", "death_place", "burial_place"}
# anything that looks like a place: refused outright on a living person (and unknown on anyone else)
PLACE_WORDS = re.compile(r"place|city|town|residen|address|street|zip|postal|county|state|country|location|"
                         r"coord|lat|lon|lng|gps|geo|home|lives|living_in", re.I)
REL_FIELDS = {"type", "person", "status", "source"}
REL_TYPES = {"parent", "child", "spouse", "sibling"}
ITEM_FIELDS = {"file", "type", "title", "date", "caption", "status", "source", "people"}


@dataclass
class Report:
    added: list = field(default_factory=list)
    updated: list = field(default_factory=list)
    skipped: list = field(default_factory=list)
    notes: list = field(default_factory=list)

    def skip(self, what, why):
        self.skipped.append((what, why))

    def print(self, out=sys.stdout):
        print("\n=== Summary ===", file=out)
        for title, rows in (("Added", self.added), ("Updated", self.updated)):
            print(f"{title}: {len(rows)}", file=out)
            for r in rows:
                print(f"  + {r}", file=out)
        print(f"Skipped: {len(self.skipped)}", file=out)
        for what, why in self.skipped:
            print(f"  - {what}: {why}", file=out)
        for n in self.notes:
            print(f"  note: {n}", file=out)


def blank(v):
    return v is None or (isinstance(v, str) and not v.strip())


def need_status_source(rec: dict) -> str | None:
    if blank(rec.get("status")):
        return "missing status"
    if rec.get("status") not in STATUSES:
        return f"status must be 'confirmed' or 'unconfirmed', not {rec.get('status')!r}"
    if blank(rec.get("source")):
        return "missing source"
    if not isinstance(rec.get("source"), str):
        return "source must be text"
    return None


# ---------------------------------------------------------------- validation

def validate_person(raw: dict, file_id: str) -> tuple[dict | None, str | None, list[str]]:
    """-> (clean person, refusal reason, notes)."""
    notes = []
    if not isinstance(raw, dict):
        return None, "not a JSON object", notes
    pid = raw.get("id", file_id)
    if pid != file_id:
        return None, f"id {pid!r} does not match the file name {file_id!r}", notes
    if not ID_RE.match(str(pid)):
        return None, "id must be 2-64 characters of a-z, 0-9 and '-'", notes
    why = need_status_source(raw)
    if why:
        return None, why, notes
    if not isinstance(raw.get("is_living"), bool):
        return None, "is_living must be true or false", notes
    living = raw["is_living"]

    place_keys = [k for k in raw if k in DECEASED_PLACE_FIELDS or (k not in PERSON_FIELDS and PLACE_WORDS.search(k))]
    if living and any(not blank(raw[k]) for k in place_keys):
        return None, f"place field on a living person ({', '.join(sorted(place_keys))}): living people get no place fields", notes
    unknown = sorted(set(raw) - PERSON_FIELDS - DECEASED_PLACE_FIELDS)
    if unknown:
        return None, f"unknown field(s): {', '.join(unknown)}", notes
    if blank(raw.get("given_name")):
        return None, "missing given_name", notes
    if blank(raw.get("branch")):
        return None, "missing branch", notes
    by = raw.get("birth_year")
    if by is not None and not (isinstance(by, int) and 1000 <= by <= 2100):
        return None, "birth_year must be a 4-digit year (a full birth date is not stored)", notes
    dd = raw.get("death_date")
    if living and not blank(dd):
        return None, "a living person can't have a death_date", notes
    if not blank(dd) and not DATE_RE.match(str(dd)):
        return None, "death_date must be YYYY, YYYY-MM or YYYY-MM-DD", notes
    bio = raw.get("bio")
    if living and not blank(bio):
        notes.append(f"{pid}: bio left out (living people show only name, birth year and relationships)")
        bio = None

    dn, sex = raw.get("display_name"), raw.get("sex")
    if not blank(dn) and not isinstance(dn, str):
        return None, "display_name must be text", notes
    if sex is not None and sex not in ("male", "female"):
        return None, "sex must be male, female or left out", notes
    summary, portrait = raw.get("summary"), raw.get("portrait")
    if not blank(summary) and not isinstance(summary, str):
        return None, "summary must be text", notes
    if not blank(portrait) and (not isinstance(portrait, str) or "/" in portrait or "\\" in portrait or portrait.startswith(".")):
        return None, "portrait must be the file name of one of this person's photos", notes
    if living and (not blank(summary) or not blank(portrait)):
        notes.append(f"{pid}: summary and portrait left out (living people show only name, birth year and relationships)")
        summary = portrait = None

    person = {
        "id": pid,
        "given_name": raw["given_name"].strip(),
        "maiden_name": None if blank(raw.get("maiden_name")) else raw["maiden_name"].strip(),
        "married_name": None if blank(raw.get("married_name")) else raw["married_name"].strip(),
        "birth_year": by,
        "death_date": None if blank(dd) else str(dd),
        "is_living": 1 if living else 0,
        "branch": raw["branch"].strip(),
        "bio": None if blank(bio) else bio.strip(),
        "summary": None if blank(summary) else summary.strip(),
        "display_name": None if blank(dn) else dn.strip(),
        "sex": sex,
        "status": raw["status"],
        "source": raw["source"].strip(),
    }
    places = None
    if not living:
        places = {k: (None if blank(raw.get(k)) else str(raw[k]).strip()) for k in sorted(DECEASED_PLACE_FIELDS)}
        if not any(places.values()):
            places = None
    person["_places"] = places
    person["_portrait"] = None if blank(portrait) else portrait.strip()
    return person, None, notes


def validate_relationship(raw, owner: str) -> tuple[tuple | None, str | None]:
    """-> ((person_a, person_b, type, status, source) normalised, reason)."""
    if not isinstance(raw, dict):
        return None, "not a JSON object"
    unknown = sorted(set(raw) - REL_FIELDS)
    if unknown:
        return None, f"unknown field(s): {', '.join(unknown)}"
    why = need_status_source(raw)
    if why:
        return None, why
    typ, other = raw.get("type"), raw.get("person")
    if typ not in REL_TYPES:
        return None, f"type must be one of {', '.join(sorted(REL_TYPES))}"
    if not isinstance(other, str) or not ID_RE.match(other) or other == owner:
        return None, "person must be another person's id"
    if typ == "parent":      # owner is a parent of other
        a, b, t = owner, other, "parent"
    elif typ == "child":     # owner is a child of other
        a, b, t = other, owner, "parent"
    else:
        a, b, t = (owner, other, typ) if owner < other else (other, owner, typ)
    return (a, b, t, raw["status"], raw["source"].strip()), None


def validate_item(raw, owner: str, folder: Path) -> tuple[dict | None, str | None]:
    if not isinstance(raw, dict):
        return None, "not a JSON object"
    unknown = sorted(set(raw) - ITEM_FIELDS)
    if unknown:
        return None, f"unknown field(s): {', '.join(unknown)}"
    why = need_status_source(raw)
    if why:
        return None, why
    name = raw.get("file")
    if blank(name) or "/" in name or "\\" in name or name.startswith("."):
        return None, "file must be a plain file name inside files/<person-id>/"
    path = folder / name
    if not path.is_file():
        return None, f"file not found: files/{owner}/{name}"
    ext = path.suffix.lower()
    if ext not in IMAGE_EXT | PDF_EXT:
        return None, f"{ext or 'no extension'} files are not taken (use JPEG, PNG, TIFF, WebP, GIF, BMP or PDF; convert HEIC to JPEG first)"
    if raw.get("type") not in ITEM_TYPES:
        return None, "type must be photo, document or clipping"
    if blank(raw.get("title")):
        return None, "missing title"
    if not blank(raw.get("date")) and not DATE_RE.match(str(raw["date"])):
        return None, "date must be YYYY, YYYY-MM or YYYY-MM-DD"
    people = raw.get("people") or []
    if not isinstance(people, list) or not all(isinstance(p, str) for p in people):
        return None, "people must be a list of person ids"
    return {
        "path": path, "type": raw["type"], "title": raw["title"].strip(),
        "date": None if blank(raw.get("date")) else str(raw["date"]),
        "caption": None if blank(raw.get("caption")) else raw["caption"].strip(),
        "status": raw["status"], "source": raw["source"].strip(),
        "people": [owner] + [p for p in people if p != owner],
        "owner": owner, "file": name,
    }, None


# ---------------------------------------------------------------- metadata stripping

class StripError(Exception):
    pass


def _pixels_only(im: Image.Image) -> Image.Image:
    """A brand-new image holding only the pixels: no EXIF, GPS, XMP, IPTC, comments or color profile."""
    im = ImageOps.exif_transpose(im)  # keep the photo the right way up before the orientation tag is dropped
    icc = im.info.get("icc_profile")
    if icc:  # turn wide-gamut colors into plain sRGB so dropping the profile doesn't shift them
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            mode = "RGBA" if "A" in im.getbands() else "RGB"
            im = ImageCms.profileToProfile(im, src, ImageCms.createProfile("sRGB"), outputMode=mode)
        except Exception:
            pass
    if im.mode == "P":
        im = im.convert("RGBA" if "transparency" in im.info else "RGB")
    if im.mode in ("I;16", "I;16B", "I;16L", "I"):
        im = im.point(lambda v: v / 256).convert("L")
    if im.mode == "CMYK" or im.mode not in ("RGB", "RGBA", "L", "LA"):
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
    return Image.frombytes(im.mode, im.size, im.tobytes())


def leftover_metadata(data: bytes) -> list[str]:
    """What metadata is still in an image file (empty list = clean)."""
    found = []
    with Image.open(io.BytesIO(data)) as im:
        exif = im.getexif()
        if exif.get_ifd(0x8825):
            found.append("GPS")
        if len(exif):
            found.append("EXIF")
        for k in ("exif", "xmp", "XML:com.adobe.xmp", "photoshop", "iptc", "icc_profile", "comment"):
            if im.info.get(k):
                found.append(k)
        if getattr(im, "applist", None):
            for marker, payload in im.applist:
                if marker in ("APP1", "APP13") or payload.startswith((b"Exif", b"http://ns.adobe.com", b"Photoshop")):
                    found.append(marker)
    if b"Exif\x00\x00" in data:
        found.append("EXIF block")
    if b"http://ns.adobe.com/xap/" in data or b"<x:xmpmeta" in data:
        found.append("XMP")
    if b"Photoshop 3.0\x00" in data:
        found.append("IPTC")
    return sorted(set(found))


def clean_image(path: Path) -> tuple[bytes, str, bytes]:
    """-> (clean original bytes, extension 'jpg' or 'png', 400px webp thumbnail bytes). See make_view for the
    viewing copy."""
    try:
        with Image.open(path) as src:
            src.seek(0)  # first frame of a GIF / multi-page TIFF
            src.load()
            fmt = src.format
            im = _pixels_only(src)
    except Exception as e:
        raise StripError(f"could not read the image ({e.__class__.__name__})")
    out = io.BytesIO()
    if fmt == "JPEG" and im.mode in ("RGB", "L"):
        im.save(out, "JPEG", quality=92, optimize=True)
        ext = "jpg"
    else:  # PNG, TIFF, WebP, GIF, BMP -> lossless PNG
        im.save(out, "PNG", optimize=True)
        ext = "png"
    data = out.getvalue()
    thumb = make_thumb(im)
    for label, blob in (("original", data), ("thumbnail", thumb)):
        left = leftover_metadata(blob)
        if left:
            raise StripError(f"{label} still has {', '.join(left)} after stripping")
    return data, ext, thumb


def make_view(path: Path) -> bytes | None:
    """A 1600px WebP viewing copy of an image (from the cleaned pixels), or None for a PDF."""
    if path.suffix.lower() == ".pdf":
        return None
    with Image.open(path) as src:
        src.seek(0)
        src.load()
        im = _pixels_only(src)
    blob = make_thumb(im, VIEW_PX, 82)
    left = leftover_metadata(blob)
    if left:
        raise StripError(f"viewing copy still has {', '.join(left)} after stripping")
    return blob


def make_thumb(im: Image.Image, px: int = THUMB_PX, quality: int = 80) -> bytes:
    t = im.copy()
    t.thumbnail((px, px), Image.LANCZOS)  # longest side px, never enlarged
    if t.mode not in ("RGB", "RGBA"):
        t = t.convert("RGBA" if "A" in t.getbands() else "RGB")
    t = Image.frombytes(t.mode, t.size, t.tobytes())
    out = io.BytesIO()
    t.save(out, "WEBP", quality=quality, method=6)
    return out.getvalue()


def clean_pdf(path: Path, dpi: int = 150) -> tuple[bytes, bytes]:
    """Re-draws every page as a picture and builds a new PDF from those pictures, so nothing from the original file
    (document info, XMP, embedded photos' EXIF/GPS, hidden layers, scripts) survives. -> (pdf bytes, webp thumb)."""
    pdftoppm = shutil.which("pdftoppm")
    if not pdftoppm:
        raise StripError("pdftoppm is needed for PDFs (Mac: brew install poppler)")
    with tempfile.TemporaryDirectory() as tmp:
        r = subprocess.run([pdftoppm, "-r", str(dpi), "-png", str(path), os.path.join(tmp, "p")],
                           capture_output=True, text=True, timeout=600)
        pages = sorted(Path(tmp).glob("p*.png"), key=lambda p: int(re.sub(r"\D", "", p.stem) or 0))
        if r.returncode != 0 or not pages:
            raise StripError("could not read the PDF (is it password-protected?)")
        images = []
        for p in pages:
            with Image.open(p) as im:
                images.append(_pixels_only(im.convert("RGB")))
    raw = io.BytesIO()
    images[0].save(raw, "PDF", save_all=True, append_images=images[1:], resolution=dpi, quality=85)
    data = strip_pdf_info(raw.getvalue())
    left = pdf_leftover_metadata(data)
    if left:
        raise StripError(f"PDF still has {', '.join(left)} after stripping")
    return data, make_thumb(images[0])


def strip_pdf_info(data: bytes) -> bytes:
    """Drops the document-information dictionary (title, dates, producer) Pillow writes."""
    try:
        from pypdf import PdfReader, PdfWriter
    except ImportError:
        raise StripError("pypdf is needed for PDFs: python3 -m pip install -r tools/family_import/requirements.txt")
    reader = PdfReader(io.BytesIO(data))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    writer.metadata = None
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def pdf_leftover_metadata(data: bytes) -> list[str]:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    found = []
    if reader.metadata:
        found.append("document info (" + ", ".join(sorted(reader.metadata.keys())) + ")")
    if "/Metadata" in reader.trailer["/Root"]:
        found.append("XMP")
    for page in reader.pages:
        if "/Metadata" in page:
            found.append("page XMP")
            break
    for marker in (b"Exif\x00\x00", b"<x:xmpmeta", b"Photoshop 3.0\x00"):
        if marker in data:
            found.append(marker.decode("latin1").strip("\x00 "))
    return found


def clean_file(path: Path) -> tuple[bytes, str, bytes]:
    """-> (clean bytes, extension, thumbnail)."""
    if path.suffix.lower() in PDF_EXT:
        data, thumb = clean_pdf(path)
        return data, "pdf", thumb
    return clean_image(path)


# ---------------------------------------------------------------- SQL

def q(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def person_sql(p: dict, now: str) -> list[str]:
    cols = ["id", "given_name", "maiden_name", "married_name", "birth_year", "death_date", "is_living", "branch", "bio",
            "summary", "display_name", "sex", "status", "source"]
    vals = ", ".join(q(p[c]) for c in cols)
    upd = ", ".join(f"{c} = excluded.{c}" for c in cols[1:]) + ", updated_at = excluded.updated_at"
    out = []
    if p["is_living"]:  # going (back) to living: places must go first, or the database refuses the change
        out.append(f"DELETE FROM deceased_places WHERE person_id = {q(p['id'])};")
    out.append(f"INSERT INTO persons ({', '.join(cols)}, updated_at) VALUES ({vals}, {q(now)}) "
               f"ON CONFLICT (id) DO UPDATE SET {upd};")
    if not p["is_living"]:
        pl = p.get("_places")
        if pl:
            out.append("INSERT INTO deceased_places (person_id, birth_place, death_place, burial_place) VALUES "
                       f"({q(p['id'])}, {q(pl['birth_place'])}, {q(pl['death_place'])}, {q(pl['burial_place'])}) "
                       "ON CONFLICT (person_id) DO UPDATE SET birth_place = excluded.birth_place, "
                       "death_place = excluded.death_place, burial_place = excluded.burial_place;")
        else:
            out.append(f"DELETE FROM deceased_places WHERE person_id = {q(p['id'])};")
    return out


def rel_sql(r: tuple, now: str) -> str:
    a, b, t, status, source = r
    return ("INSERT INTO relationships (person_a, person_b, type, status, source, updated_at) VALUES "
            f"({q(a)}, {q(b)}, {q(t)}, {q(status)}, {q(source)}, {q(now)}) ON CONFLICT (person_a, person_b, type) "
            "DO UPDATE SET status = excluded.status, source = excluded.source, updated_at = excluded.updated_at;")


def item_sql(it: dict, now: str) -> list[str]:
    cols = ["id", "type", "title", "date", "caption", "mime", "r2_original", "r2_thumb", "r2_view", "status", "source"]
    vals = ", ".join(q(it[c]) for c in cols)
    upd = ", ".join(f"{c} = excluded.{c}" for c in cols[1:]) + ", updated_at = excluded.updated_at"
    out = [f"INSERT INTO items ({', '.join(cols)}, updated_at) VALUES ({vals}, {q(now)}) ON CONFLICT (id) DO UPDATE SET {upd};"]
    for pid in it["people"]:
        out.append(f"INSERT OR IGNORE INTO item_people (item_id, person_id) VALUES ({q(it['id'])}, {q(pid)});")
    return out


# ---------------------------------------------------------------- Cloudflare (through wrangler)

class Wrangler:
    def __init__(self, local: bool):
        self.local = local
        exe = shutil.which("wrangler")
        self.base = [exe] if exe else [shutil.which("npx") or "npx", "--yes", "wrangler"]
        self.where = "--local" if local else "--remote"

    def run(self, args, capture=True):
        r = subprocess.run(self.base + args, capture_output=capture, text=True)
        if r.returncode != 0:
            err = (r.stderr or r.stdout or "").strip().splitlines()
            raise RuntimeError("wrangler " + " ".join(args[:3]) + " failed: " + (err[-1] if err else "no output"))
        return r.stdout

    def query(self, sql):
        out = self.run(["d1", "execute", DATABASE, self.where, "--json", "--command", sql])
        data = json.loads(out[out.index("["):])
        return data[0].get("results", []) if data else []

    def execute_file(self, path):
        self.run(["d1", "execute", DATABASE, self.where, "--file", str(path), "--yes"])

    def put(self, key, path, content_type):
        self.run(["r2", "object", "put", f"{BUCKET}/{key}", "--file", str(path), "--content-type", content_type,
                  self.where])


# ---------------------------------------------------------------- main flow

MIME = {"jpg": "image/jpeg", "png": "image/png", "pdf": "application/pdf"}


def load_handoff(root: Path, report: Report):
    """-> (persons by id, relationships, raw item specs) with every refusal recorded."""
    people_dir = root / "people"
    if not people_dir.is_dir():
        raise SystemExit(f"{people_dir} not found. See tools/family_import/README.md")
    persons, rels, items = {}, {}, []
    for f in sorted(people_dir.glob("*.json")):
        fid = f.stem
        try:
            raw = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            report.skip(f"people/{f.name}", f"not valid JSON ({e})")
            continue
        person, why, notes = validate_person(raw, fid)
        report.notes.extend(notes)
        if why:
            report.skip(f"person {fid}", why)
            continue
        persons[fid] = person
        for i, r in enumerate(raw.get("relationships") or []):
            rel, why = validate_relationship(r, fid)
            if why:
                report.skip(f"{fid} relationship #{i + 1}", why)
                continue
            key = rel[:3]
            if key not in rels or (rels[key][3] != "confirmed" and rel[3] == "confirmed"):
                rels[key] = rel  # listed by both people: keep one, preferring a confirmed one
        for i, it in enumerate(raw.get("items") or []):
            spec, why = validate_item(it, fid, root / "files" / fid)
            label = f"{fid} item #{i + 1}" + (f" ({it.get('file')})" if isinstance(it, dict) and it.get("file") else "")
            if why:
                report.skip(label, why)
                continue
            spec["label"] = label
            items.append(spec)
    return persons, list(rels.values()), items


CONTEXT_FIELDS = {"title", "text", "url", "date", "status", "source"}


def load_general(root: Path, report: Report):
    """general.json -> list of context rows, or None when the handoff has no general.json (context left as it is)."""
    path = root / "general.json"
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError) as e:
        report.skip("general.json", f"not valid JSON ({e})")
        return None
    rows = []
    for kind, key in (("note", "notes"), ("link", "links")):
        for i, it in enumerate(raw.get(key) or []):
            label = f"general {kind} #{i + 1}"
            if not isinstance(it, dict) or set(it) - CONTEXT_FIELDS:
                report.skip(label, "not an object with title, text/url, date, status and source")
                continue
            why = need_status_source(it)
            if why or blank(it.get("title")):
                report.skip(label, why or "missing title")
                continue
            body = None if blank(it.get("text")) else str(it["text"]).strip()
            url = None if blank(it.get("url")) else str(it["url"]).strip()
            if kind == "note" and not body:
                report.skip(label, "a note needs text")
                continue
            if kind == "link" and not re.match(r"^https?://[^\s\"'<>]+$", url or ""):
                report.skip(label, "a link needs an http(s) url")
                continue
            title = it["title"].strip()
            rows.append({"id": hashlib.sha256(f"{kind}|{title}".encode()).hexdigest()[:16], "kind": kind, "title": title,
                         "body": body, "url": url, "date": None if blank(it.get("date")) else str(it["date"]).strip(),
                         "status": it["status"], "source": it["source"].strip()})
    return rows


def run(root: Path, dry_run: bool, local: bool, out_dir: Path | None = None, wrangler=None, report=None) -> Report:
    report = report or Report()
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    persons, rels, item_specs = load_handoff(root, report)
    context = load_general(root, report)

    cf = None if dry_run else (wrangler or Wrangler(local))
    existing_people, existing_items, existing_rels = set(), {}, set()
    if cf:
        existing_people = {r["id"] for r in cf.query("SELECT id FROM persons")}
        # id -> thumbnail key: an item whose stored sizes are older than this importer's gets its files uploaded again
        existing_items = {r["id"]: r["r2_thumb"] for r in cf.query("SELECT id, r2_thumb FROM items")}
        existing_rels = {(r["a"], r["b"], r["t"]) for r in cf.query("SELECT person_a AS a, person_b AS b, type AS t FROM relationships")}
    known = set(persons) | existing_people

    keep_rels = []
    for r in rels:
        missing = [x for x in r[:2] if x not in known]
        if missing:
            report.skip(f"relationship {r[0]} {r[2]} {r[1]}", f"unknown person {', '.join(missing)}")
        else:
            keep_rels.append(r)

    work = Path(out_dir) if out_dir else Path(tempfile.mkdtemp(prefix="family-import-"))
    work.mkdir(parents=True, exist_ok=True)
    items, by_file = {}, {}
    for spec in item_specs:
        raw = spec["path"].read_bytes()
        iid = hashlib.sha256(raw).hexdigest()[:16]  # same file -> same item, however often it's listed
        by_file[(spec["owner"], spec["file"])] = (iid, spec["type"])
        unknown_people = [p for p in spec["people"] if p not in known]
        if unknown_people:
            report.notes.append(f"{spec['label']}: not linked to unknown person {', '.join(unknown_people)}")
        people = [p for p in spec["people"] if p in known]
        if iid in items:  # the same file under another person: just add the people
            items[iid]["people"] = list(dict.fromkeys(items[iid]["people"] + people))
            continue
        try:
            data, ext, thumb = clean_file(spec["path"])
        except StripError as e:
            report.skip(spec["label"], str(e))
            continue
        key_o, key_t = f"items/{iid}/original.{ext}", f"items/{iid}/thumb-{THUMB_PX}.webp"
        (work / iid).mkdir(exist_ok=True)
        po, pt = work / iid / f"original.{ext}", work / iid / f"thumb-{THUMB_PX}.webp"
        po.write_bytes(data)
        pt.write_bytes(thumb)
        try:
            view = make_view(spec["path"])
        except StripError as e:
            report.skip(spec["label"], str(e))
            continue
        key_v = pv = None
        if view is not None:
            key_v, pv = f"items/{iid}/view-{VIEW_PX}.webp", work / iid / f"view-{VIEW_PX}.webp"
            pv.write_bytes(view)
        items[iid] = {"id": iid, "type": spec["type"], "title": spec["title"], "date": spec["date"],
                      "caption": spec["caption"], "mime": MIME[ext], "r2_original": key_o, "r2_thumb": key_t, "r2_view": key_v,
                      "status": spec["status"], "source": spec["source"], "people": people,
                      "_files": [(key_o, po, MIME[ext]), (key_t, pt, "image/webp")] + ([(key_v, pv, "image/webp")] if key_v else []),
                      "label": spec["label"]}

    sql = [s for p in persons.values() for s in person_sql(p, now)]
    sql += [rel_sql(r, now) for r in keep_rels]
    sql += [s for it in items.values() for s in item_sql(it, now)]
    # portraits last: the photo must be in the database before a person can point at it
    for pid, p in persons.items():
        iid = None
        if p.get("_portrait"):
            hit = by_file.get((pid, p["_portrait"]))
            if not hit:
                report.notes.append(f"{pid}: portrait {p['_portrait']} is not one of this person's items; left out")
            elif hit[1] != "photo":
                report.notes.append(f"{pid}: portrait {p['_portrait']} is a {hit[1]}, not a photo; left out")
            elif hit[0] not in items and hit[0] not in existing_items:
                report.notes.append(f"{pid}: portrait {p['_portrait']} was skipped above; left out")
            else:
                iid = hit[0]
        sql.append(f"UPDATE persons SET portrait = {q(iid)} WHERE id = {q(pid)};")
    if context is not None:  # general.json is the whole list: replace what was there
        sql.append("DELETE FROM context;")
        cols = ["id", "kind", "title", "body", "url", "date", "status", "source"]
        for c in context:
            sql.append(f"INSERT INTO context ({', '.join(cols)}, updated_at) VALUES ({', '.join(q(c[k]) for k in cols)}, {q(now)});")
    (work / "import.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")

    if cf:
        for it in items.values():
            if existing_items.get(it["id"]) == it["r2_thumb"]:
                continue  # already uploaded at these sizes on an earlier run: the files for this id never change
            for key, path, ctype in it["_files"]:
                cf.put(key, path, ctype)
        cf.execute_file(work / "import.sql")

    verb = "would add" if dry_run else ""
    for pid, p in persons.items():
        line = f"person {pid} ({p['branch']}, {p['status']})"
        (report.updated if pid in existing_people else report.added).append((verb + " " + line).strip())
    for r in keep_rels:
        line = f"relationship {r[0]} {r[2]} {r[1]} ({r[3]})"
        (report.updated if r[:3] in existing_rels else report.added).append((verb + " " + line).strip())
    for it in items.values():
        line = f"item {it['id']} {it['label']} -> {it['r2_original']}"
        (report.updated if it["id"] in existing_items else report.added).append((verb + " " + line).strip())
    for c in context or []:
        report.added.append((verb + f" general {c['kind']}: {c['title']}").strip())
    report.notes.append(f"cleaned files and import.sql are in {work}" + (" (delete it when done)" if not out_dir else ""))
    return report


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("handoff", type=Path, help="the handoff folder (holds people/ and files/)")
    ap.add_argument("--dry-run", action="store_true", help="check and clean everything, upload nothing")
    ap.add_argument("--local", action="store_true", help="write to wrangler's local copies (for testing with wrangler dev)")
    ap.add_argument("--out", type=Path, help="keep the cleaned files and import.sql in this folder")
    a = ap.parse_args(argv)
    if not a.dry_run and not a.local and not os.environ.get("CLOUDFLARE_API_TOKEN"):
        sys.exit("Set CLOUDFLARE_API_TOKEN first (see tools/family_import/README.md), or use --dry-run.")
    report = run(a.handoff, a.dry_run, a.local, a.out)
    report.print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
