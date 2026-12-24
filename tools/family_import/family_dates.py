"""Parse the date wording used in the family export. Keeps the original text."""
from __future__ import annotations

import re

MONTHS = {
    "january": 1, "jan": 1, "february": 2, "feb": 2, "march": 3, "mar": 3,
    "april": 4, "apr": 4, "may": 5, "june": 6, "jun": 6, "july": 7, "jul": 7,
    "august": 8, "aug": 8, "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10, "november": 11, "nov": 11, "december": 12, "dec": 12,
}
MONTH_RE = r"(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)"


def _month(name):
    return MONTHS.get(str(name or "").lower())


def parse_date(text):
    """-> dict year, month, day, precision. date_text is the caller's to keep."""
    raw = "" if text is None else str(text).strip()
    out = {"year": None, "month": None, "day": None, "precision": "unknown"}
    if not raw:
        return out
    s = re.sub(r"\s+", " ", raw)
    low = s.lower()

    about = bool(re.match(r"^(about|abt\.?|circa|c\.)\b", low))
    before = bool(re.match(r"^before\b", low))
    after = bool(re.match(r"^after\b", low))
    core = re.sub(r"^(about|abt\.?|circa|c\.|before|after)\s+", "", s, flags=re.I)

    # "A or B" / "1868 or 1869"
    if re.search(r"\bor\b", core, re.I):
        years = [int(y) for y in re.findall(r"\b(1[0-9]{3}|20[0-9]{2})\b", core)]
        if years:
            out["year"] = years[0]
            out["precision"] = "about" if about else "range"
            return out

    # "18 [month unclear] 1877"
    m = re.match(r"^(\d{1,2})\s+\[month unclear\]\s+(\d{4})$", core, re.I)
    if m:
        out.update(year=int(m.group(2)), day=int(m.group(1)), precision="year")
        return out

    # D Month YYYY
    m = re.match(rf"^(\d{{1,2}})\s+{MONTH_RE}\s+(\d{{4}})$", core, re.I)
    if m:
        out.update(year=int(m.group(3)), month=_month(m.group(2)), day=int(m.group(1)))
        out["precision"] = "about" if about else "before" if before else "after" if after else "day"
        return out

    # Month D, YYYY
    m = re.match(rf"^{MONTH_RE}\s+(\d{{1,2}}),?\s+(\d{{4}})$", core, re.I)
    if m:
        out.update(year=int(m.group(3)), month=_month(m.group(1)), day=int(m.group(2)))
        out["precision"] = "about" if about else "before" if before else "after" if after else "day"
        return out

    # Month YYYY
    m = re.match(rf"^{MONTH_RE}\s+(\d{{4}})$", core, re.I)
    if m:
        out.update(year=int(m.group(2)), month=_month(m.group(1)))
        out["precision"] = "about" if about else "before" if before else "after" if after else "month"
        return out

    # YYYY
    m = re.match(r"^(\d{4})$", core)
    if m:
        out["year"] = int(m.group(1))
        out["precision"] = "about" if about else "before" if before else "after" if after else "year"
        return out

    years = [int(y) for y in re.findall(r"\b(1[0-9]{3}|20[0-9]{2})\b", core)]
    if years:
        out["year"] = years[0]
        out["precision"] = "about" if about else "before" if before else "after" if after else "year"
        return out
    if about:
        out["precision"] = "about"
    elif before:
        out["precision"] = "before"
    elif after:
        out["precision"] = "after"
    return out


def year_of(text):
    return parse_date(text)["year"]


def iso_death(text):
    """Best-effort YYYY / YYYY-MM / YYYY-MM-DD for the existing importer."""
    p = parse_date(text)
    if not p["year"]:
        return None
    if p["precision"] == "day" and p["month"] and p["day"]:
        return f"{p['year']:04d}-{p['month']:02d}-{p['day']:02d}"
    if p["month"] and p["precision"] in ("month", "day"):
        return f"{p['year']:04d}-{p['month']:02d}"
    return f"{p['year']:04d}"
