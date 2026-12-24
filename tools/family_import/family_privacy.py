"""Privacy filters shared by the family timeline conversion and import."""
from __future__ import annotations

import re

STREET_WORD = (
    r"(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|"
    r"way|place|pl|terrace|ter|circle|cir|highway|hwy|parkway|pkwy|alley|aly)"
)
HOUSE_NUMBER = re.compile(rf"\b\d{{1,6}}\s+{STREET_WORD}\b", re.I)
DIGIT_STREET = re.compile(rf"\b\d+\s+\w*\s*{STREET_WORD}\b", re.I)
LATLON = re.compile(
    r"[-+]?\d{1,3}\.\d+\s*[,/ ]\s*[-+]?\d{1,3}\.\d+"
    r"|\b\d{1,3}(?:\.\d+)?\s*[°]?\s*[NS]\b.+\b\d{1,3}(?:\.\d+)?\s*[°]?\s*[EW]\b",
    re.I,
)
OMITTED = re.compile(r"\[street address omitted\]", re.I)
STREET_NAME = re.compile(rf"\b[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+)*\s+{STREET_WORD}\b")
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


def refuse_place(raw):
    """Reason a raw place string is refused, or None if it may be looked up."""
    s = str(raw or "")
    if not s.strip():
        return None
    if LATLON.search(s):
        return "lat/lon pair"
    if HOUSE_NUMBER.search(s) or DIGIT_STREET.search(s):
        return "house number or street address"
    if re.search(r"\b\d{1,6}\s+[A-Za-z]", s) and re.search(STREET_WORD, s, re.I):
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
    s = STREET_NAME.sub(" ", s)
    s = HOUSE_NUMBER.sub(" ", s)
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


def flagged_text(text):
    s = str(text or "")
    hits = []
    if SENSITIVE.search(s):
        hits.append("sensitive wording")
    if STREET_NAME.search(s) or HOUSE_NUMBER.search(s):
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
