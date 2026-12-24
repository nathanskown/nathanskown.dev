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
    r"\b(?:informants?|cause of death|funeral homes?|mortuar(?:y|ies)|undertakers?)\b",
    re.I,
)
BARBARA = "barbara-gassman"
EMMA_HOECH = "emma-hoech"

# Import exclusion list. A matching event is kept, but its place is left off.
# Barbara Gassman: death and burial places. Emma Hoech: Pin Oak burial, held out for now.
PLACE_EXCLUSIONS = (
    {"person_id": BARBARA, "kinds": ("death", "burial"), "place_contains": None},
    {"person_id": EMMA_HOECH, "kinds": ("burial",), "place_contains": "pin oak"},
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
    """Remove sensitive wording and street names from a source that will be shown."""
    s = str(text or "")
    s = OMITTED.sub(" ", s)
    s = SENSITIVE.sub(" ", s)
    s = STREET_NAME.sub(" ", s)
    s = HOUSE_NUMBER.sub(" ", s)
    s = LATLON.sub(" ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,;:-")
    return s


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
    raw = f"{raw_place or ''} {display_name or ''}".lower()
    for rule in PLACE_EXCLUSIONS:
        if kind not in rule["kinds"]:
            continue
        if rule["person_id"] == EMMA_HOECH:
            if not is_emma_hoech(person_id, person):
                continue
        elif person_id != rule["person_id"]:
            continue
        needle = rule["place_contains"]
        if needle and needle not in raw:
            continue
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
