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
EMMA_HOECH = "emma-hoech"

# Import exclusion list. A matching event is kept, but its place is left off.
# Matched by person and event type, not by a place-name substring.
PLACE_EXCLUSIONS = (
    {"person_id": BARBARA, "kinds": ("death", "burial")},
    {"person_id": EMMA_HOECH, "kinds": ("burial",)},
)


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
    s = OMITTED.sub(" ", s)
    s = _scrub_streets(s)
    s = LATLON.sub(" ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,;:-")
    return s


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
    def drop_from(pattern, s):
        def drop(match):
            return match.group(0) if _saint_st(s, match) else " "
        return pattern.sub(drop, s)
    s = drop_from(STREET_NAME, text)
    return drop_from(HOUSE_NUMBER, s)


def flagged_text(text):
    s = str(text or "")
    hits = []
    if SENSITIVE.search(s):
        hits.append("sensitive wording")
    if _street_hit(STREET_NAME, s) or _street_hit(HOUSE_NUMBER, s):
        hits.append("street name")
    if LATLON.search(s):
        hits.append("lat/lon")
    if OMITTED.search(s):
        hits.append("street address omitted marker")
    return hits


def is_barbara_hidden(person_id, kind):
    return person_id == BARBARA and kind in ("death", "burial")


def is_emma_hoech(person_id, person=None):
    if person_id == EMMA_HOECH:
        return True
    person = person or {}
    blob = " ".join(str(person.get(k) or "") for k in ("given_name", "maiden_name", "married_name", "display_name", "id"))
    return "emma" in blob.lower() and "hoech" in blob.lower()


def place_excluded(person_id, kind, raw_place="", display_name="", person=None):
    """True when this event's place must stay off the timeline and the map."""
    for rule in PLACE_EXCLUSIONS:
        if kind not in rule["kinds"]:
            continue
        if rule["person_id"] == EMMA_HOECH:
            if is_emma_hoech(person_id, person):
                return True
        elif person_id == rule["person_id"]:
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
