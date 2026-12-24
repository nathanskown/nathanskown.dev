"""Privacy filters shared by the family timeline conversion and import."""
from __future__ import annotations

import re

STREET_WORD = (
    r"(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|"
    r"way|place|pl|terrace|ter|circle|cir|highway|hwy|parkway|pkwy|alley|aly)"
)
HOUSE_NUMBER = re.compile(rf"\b\d{{1,6}}\s+{STREET_WORD}\b", re.I)
DIGIT_STREET = re.compile(rf"\b\d+\s+\w*\s*{STREET_WORD}\b", re.I)
# "St." followed by a capitalized name is Saint, not the street word "St".
SAINT_ST = re.compile(r"\bSt\.\s+[A-Z]")
LATLON = re.compile(
    r"[-+]?\d{1,3}\.\d+\s*[,/ ]\s*[-+]?\d{1,3}\.\d+"
    r"|\b\d{1,3}(?:\.\d+)?\s*[°]?\s*[NS]\b.+\b\d{1,3}(?:\.\d+)?\s*[°]?\s*[EW]\b",
    re.I,
)
OMITTED = re.compile(r"\[street address omitted\]", re.I)
STREET_NAME = re.compile(rf"\b[A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+)*\s+{STREET_WORD}\b\.?", re.I)
SENSITIVE = re.compile(
    r"funeral|undertaker|mortuar|informant|cause[\s-]*of[\s-]*death|obituar",
    re.I,
)
FUNERAL_HOST = re.compile(r"funeral|obituar|\bobits?\b|findagrave|legacy\.com|tributearchive", re.I)
BARBARA = "barbara-gassman"

# Import exclusion list. A matching event is kept, but its place is left off.
# Matched by person and event type, not by a place-name substring.
PLACE_EXCLUSIONS = (
    {"person_id": BARBARA, "kinds": ("death", "burial")},
)
NO_ADDRESS_PHRASE = re.compile(r"\bno(?:\s+street)?\s+address(?:\s+given)?\b", re.I)


def blank(v):
    return v is None or (isinstance(v, str) and not str(v).strip())


def normalize_place(raw):
    s = OMITTED.sub(" ", str(raw or ""))
    s = re.sub(r"\s+", " ", s).strip(" ,;")
    return s


def alias_key(raw):
    return normalize_place(raw).lower()


def _saint_st(text, match):
    """True when this match ends at St. and the next word is a capitalized name."""
    token = match.group(0)
    if not re.search(r"\bSt\.?$", token, re.I):
        return False
    rest = text[match.end():]
    if token.endswith("."):
        return bool(re.match(r"\s+[A-Z]", rest))
    return bool(re.match(r"\.\s+[A-Z]", rest))


def _street_hit(pattern, text):
    for match in pattern.finditer(text):
        if not _saint_st(text, match):
            return match
    return None


def refuse_place(raw):
    """Reason a raw place string is refused, or None if it may be looked up."""
    s = str(raw or "")
    if not s.strip():
        return None
    if LATLON.search(s):
        return "lat/lon pair"
    if _street_hit(HOUSE_NUMBER, s) or _street_hit(DIGIT_STREET, s):
        return "house number or street address"
    if re.search(r"\b\d{1,6}\s+[A-Za-z]", s) and _street_hit(re.compile(STREET_WORD, re.I), s):
        # A house number plus a real street word. "12 St. Louis" is a Saint name, not a street.
        if not (re.search(r"\b\d{1,6}\s+St\.\s+[A-Z]", s) and not _street_hit(re.compile(
            r"\b(?:street|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct)\b", re.I
        ), s)):
            return "house number or street address"
    return None


def strip_omitted(raw):
    return normalize_place(raw)


def scrub_source(text):
    """Drop a source that names a funeral, informant or cause of death. Otherwise strip street names."""
    s = str(text or "")
    if not s.strip():
        return ""
    if SENSITIVE.search(s) or FUNERAL_HOST.search(s):
        return ""
    if re.search(r"\[snippet withheld:[^\]]*\]", s, re.I):
        s = re.sub(r"\[snippet withheld:[^\]]*\]", " ", s, flags=re.I)
        if not s.strip():
            return ""
    s = OMITTED.sub(" ", s)
    s = _scrub_streets(s)
    s = LATLON.sub(" ", s)
    s = re.sub(r"\(\s*0\s+sources?\b[^)]*\)?", " ", s, flags=re.I)
    s = re.sub(r"\(\s*0\s+sources?\b.*$", " ", s, flags=re.I)
    s = re.sub(r"\(\s*$", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,;:-(")
    if s.count("(") > s.count(")"):
        s = s[:s.rfind("(")].strip(" ,;:-")
    return s


SOURCE_WORDS = {
    "birth": ("birth", "born", "baptis", "christen"),
    "death": ("death", "died", "dying"),
    "burial": ("burial", "buried", "cemetery", "interment", "grave"),
    "marriage": ("marriage", "married", "wedding"),
    "census": ("census",),
    "residence": ("resid", "lived", "directory", "household"),
    "immigration": ("immigr", "arriv", "passenger", "naturaliz"),
    "military": ("military", "enlist", "service", "army", "navy"),
    "registration": ("draft", "registration", "selective service"),
    "naturalization": ("natural", "citizen"),
    "origin": ("origin", "ukrain", "family"),
}


def source_bits(value):
    """Split a source value into separate citations."""
    if value is None:
        return []
    if isinstance(value, list):
        bits = []
        for item in value:
            bits.extend(source_bits(item))
        return bits
    if isinstance(value, dict):
        text = format_source(value)
        return [text] if text else []
    text = str(value)
    parts = re.split(r"\s*;\s*|\n+", text)
    return [p.strip() for p in parts if p.strip()]


def relevant_source(value, kind, date_text=""):
    """Keep the citation that matches this event. A long unmatched list becomes a short fallback."""
    bits = source_bits(value)
    cleaned = []
    withheld = False
    for bit in bits:
        text = format_source(bit) if not isinstance(bit, str) else scrub_source(bit)
        if text:
            cleaned.append(text)
        elif str(bit).strip():
            withheld = True
    if not cleaned:
        return "Source withheld" if withheld or str(value or "").strip() else ""
    year = ""
    m = re.search(r"\b(1[0-9]{3}|20[0-9]{2})\b", str(date_text or ""))
    if m:
        year = m.group(1)
    words = SOURCE_WORDS.get(kind, ())
    matched = []
    for text in cleaned:
        low = text.lower()
        kind_hit = any(w in low for w in words)
        year_hit = bool(year) and year in text
        if kind_hit or (year_hit and kind in ("census", "residence", "registration")):
            matched.append(text)
    if matched:
        return "; ".join(matched)
    joined = "; ".join(cleaned)
    if len(cleaned) == 1 and len(joined) <= 180:
        return joined
    return "See the person's record"


def format_source(value):
    """Turn a source string, list or dict into display text. Uses a dict's title, not str(dict)."""
    if value is None:
        return ""
    if isinstance(value, str):
        return scrub_source(value)
    if isinstance(value, dict):
        title = str(value.get("title") or value.get("name") or "").strip()
        url = str(value.get("url") or value.get("href") or "").strip()
        if url and (FUNERAL_HOST.search(url) or SENSITIVE.search(url)):
            url = ""
        return scrub_source(" ".join(x for x in (title, url) if x))
    if isinstance(value, list):
        bits = [format_source(x) for x in value]
        return "; ".join(b for b in bits if b)
    return scrub_source(str(value))


def _scrub_streets(text):
    held = []

    def keep(match):
        held.append(match.group(0))
        return f"\x00{len(held) - 1}\x00"

    protected = NO_ADDRESS_PHRASE.sub(keep, text)

    def drop_from(pattern, s):
        def drop(match):
            return match.group(0) if _saint_st(s, match) else " "
        return pattern.sub(drop, s)
    s = drop_from(STREET_NAME, protected)
    s = drop_from(HOUSE_NUMBER, s)
    for i, phrase in enumerate(held):
        s = s.replace(f"\x00{i}\x00", phrase)
    return s


def flagged_text(text):
    s = str(text or "")
    hits = []
    if SENSITIVE.search(s):
        hits.append("sensitive wording")
    street_text = NO_ADDRESS_PHRASE.sub(" ", s)
    if _street_hit(STREET_NAME, street_text) or _street_hit(HOUSE_NUMBER, street_text):
        hits.append("street name")
    if LATLON.search(s):
        hits.append("lat/lon")
    if OMITTED.search(s):
        hits.append("street address omitted marker")
    return hits


def is_barbara_hidden(person_id, kind):
    return person_id == BARBARA and kind in ("death", "burial")


def place_excluded(person_id, kind, raw_place="", display_name="", person=None):
    """True when this event's place must stay off the timeline and the map."""
    for rule in PLACE_EXCLUSIONS:
        if kind in rule["kinds"] and person_id == rule["person_id"]:
            return True
    return False


def looks_ukrainian(place):
    s = str(place or "").lower()
    return "ukrain" in s or s in {"ukraine", "western ukraine"}


def polish_display(display, country="", region=""):
    """Polish places read historic name first, e.g. 'Adelnau (now Odolanów), Posen'."""
    s = str(display or "").strip()
    blob = f"{country} {region} {s}".lower()
    polish = any(w in blob for w in ("poland", "polska", "posen", "poznan", "greater poland"))
    if not polish or not s:
        return s
    # "Odolanów (Adelnau)" -> "Adelnau (now Odolanów)"
    m = re.match(r"^([^,(]+?)\s+\(([^)]+)\)(.*)$", s)
    if m and "now " not in m.group(2).lower():
        modern, historic, rest = m.group(1).strip(), m.group(2).strip(), m.group(3)
        if historic and modern and historic.lower() != modern.lower():
            s = f"{historic} (now {modern}){rest}"
    return s
