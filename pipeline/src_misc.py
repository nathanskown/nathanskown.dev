"""Nasdaq earnings + IPO calendars, FRED economic data, RSS/Atom headlines."""
import csv
import html
import io
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

from .net import get, num

# ---------------- Nasdaq ----------------


# Nasdaq stopped answering GitHub's runners (every request times out), so when the direct call fails the job asks the
# site's own Worker, which fetches the same calendar day from Cloudflare's network (worker/earnings.js).
EARNINGS_RELAY = "https://nathanskown.dev/api/earnings-cal"


def earnings_day(day):
    """Nasdaq earnings calendar for one date -> list of rows (past dates include actual EPS + surprise)."""
    try:
        j = get("https://api.nasdaq.com/api/calendar/earnings", params={"date": day})
    except Exception as direct:  # noqa: BLE001
        try:
            j = get(EARNINGS_RELAY, params={"date": day}, tries=2, timeout=30)
        except Exception:  # noqa: BLE001
            raise direct from None
    data = j.get("data") if isinstance(j, dict) else None
    rows = data.get("rows") if isinstance(data, dict) else None
    # a day with no reports (a holiday) comes back as a normal reply for that date whose rows are null: status 200, and
    # the date it names, if any, is the one asked for. Any other reply without rows is a failure, and is tried again.
    if isinstance(data, dict) and "rows" in data and rows is None and (j.get("status") or {}).get("rCode") == 200:
        named = re.search(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", str(data.get("asOf") or ""))
        if not named or datetime.strptime(" ".join(named.groups()), "%b %d %Y").date().isoformat() == str(day):
            rows = []
    if not isinstance(rows, list):
        raise ValueError("Invalid earnings calendar response")
    out = []
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("symbol"), str) or not row["symbol"].strip() or not isinstance(row.get("time") or "", str):
            raise ValueError("Malformed earnings calendar row")
        sym = row["symbol"].strip().upper().replace(".", "-").replace("/", "-")
        if not sym:
            continue
        when = (row.get("time") or "").lower()
        out.append({"sym": sym, "name": row.get("name"), "date": day,
                    "when": "BMO" if "pre" in when else ("AMC" if "after" in when else "—"),
                    "mcap": num(row.get("marketCap")), "est": num(row.get("epsForecast")),
                    "eps": num(row.get("eps")), "surprise": num(row.get("surprise")),
                    "nEst": num(row.get("noOfEsts")), "lastYearEps": num(row.get("lastYearEPS")),
                    "fq": row.get("fiscalQuarterEnding")})
    return out


def ipo_month(ym):
    """Nasdaq IPO calendar for YYYY-MM -> {priced, upcoming, filed, withdrawn}."""
    j = get("https://api.nasdaq.com/api/ipo/calendar", params={"date": ym})
    d = j.get("data") or {}

    def rows(block, *path):
        node = d.get(block) or {}
        for p in path:
            node = (node or {}).get(p) or {}
        return node.get("rows") or [] if isinstance(node, dict) else []
    return {"priced": rows("priced"), "upcoming": rows("upcoming", "upcomingTable"),
            "filed": rows("filed"), "withdrawn": rows("withdrawn")}


# ---------------- FRED ----------------
FRED_KEY = os.environ.get("FRED_API_KEY", "").strip()


def fred_series(sid, start="2015-01-01"):
    """[(date, value)] for a FRED series. Official API with a key; public CSV download without one."""
    if FRED_KEY:
        j = get("https://api.stlouisfed.org/fred/series/observations",
                params={"series_id": sid, "api_key": FRED_KEY, "file_type": "json", "observation_start": start})
        return [(o["date"], float(o["value"])) for o in j.get("observations", []) if o.get("value") not in (".", "", None)]
    text = get("https://fred.stlouisfed.org/graph/fredgraph.csv", params={"id": sid, "cosd": start}, kind="text")
    out = []
    for row in csv.reader(io.StringIO(text)):
        if len(row) < 2 or not re.match(r"\d{4}-\d{2}-\d{2}", row[0]):
            continue
        try:
            out.append((row[0], float(row[1])))
        except ValueError:
            continue
    if not out:
        raise RuntimeError(f"no FRED data for {sid}")
    return out


def treasury_auctions(days_ahead=21):
    """Upcoming and announced Treasury note and bond auctions (TreasuryDirect, U.S. Treasury). Bills are left out:
    they auction several times a week and rarely move markets. -> [{date, term, kind, reopening, amount, cusip}]"""
    from datetime import date, timedelta
    out, seen = [], set()
    today = date.today()
    for path, params in (("upcoming", {"format": "json"}), ("announced", {"format": "json", "days": 30})):
        for x in get(f"https://www.treasurydirect.gov/TA_WS/securities/{path}", params=params) or []:
            if x.get("securityType") not in ("Note", "Bond", "TIPS") and x.get("type") not in ("Note", "Bond", "TIPS"):
                continue
            d = str(x.get("competitiveAuctionCloseDate") or x.get("auctionDate") or "")[:10]
            if not d or not (0 <= (date.fromisoformat(d) - today).days <= days_ahead) or (x.get("cusip"), d) in seen:
                continue
            seen.add((x.get("cusip"), d))
            yrs, mos = int(x.get("securityTermYear") or 0), int(x.get("securityTermMonth") or 0)
            term = yrs + (1 if mos >= 9 else 0)  # a reopening is sold a few months short of its original term
            kind = "TIPS" if x.get("inflationProtected") == "Yes" else ("FRN" if x.get("floatingRate") == "Yes" else
                                                                         ("bond" if x.get("securityType") == "Bond" else "note"))
            amt = num(x.get("offeringAmount"))
            out.append({"date": d, "term": term, "kind": kind, "reopening": x.get("reopening") == "Yes",
                        "amount": amt, "cusip": x.get("cusip")})
    return sorted(out, key=lambda a: a["date"])


def fred_release_calendar(days_ahead=21):
    """Upcoming release dates (needs a FRED API key)."""
    if not FRED_KEY:
        raise RuntimeError("FRED_API_KEY not set: release calendar needs a key")
    today = datetime.now(timezone.utc).date()
    j = get("https://api.stlouisfed.org/fred/releases/dates",
            params={"api_key": FRED_KEY, "file_type": "json", "realtime_start": today.isoformat(), "realtime_end": (today + timedelta(days=days_ahead)).isoformat(),
                    "include_release_dates_with_no_data": "true", "limit": 1000, "sort_order": "asc"})
    out = []
    for d in j.get("release_dates", []):
        dd = datetime.strptime(d["date"], "%Y-%m-%d").date()
        if 0 <= (dd - today).days <= days_ahead:
            out.append({"date": d["date"], "id": d["release_id"], "name": d.get("release_name")})
    return out


# ---------------- RSS / Atom ----------------
ATOM = "{http://www.w3.org/2005/Atom}"


def _clean(s):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    return re.sub(r"\s+", " ", s).strip()


def _when(s):
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).replace(microsecond=0).isoformat()


def _https(link):
    """Feed links sometimes come as plain http:// (some press-release feeds do); every source the site uses serves https."""
    link = (link or "").strip()
    return "https://" + link[7:] if link.lower().startswith("http://") else link


def feed(url):
    """RSS 2.0 or Atom -> [{title, link, summary, published}]."""
    # The Federal Reserve press feed and EDGAR's current-filings feeds are built on request.
    # A 20 second limit timed out on the Fed feed on Nov 29; give those two hosts more time and one extra try.
    slow = "federalreserve.gov" in url or "sec.gov/cgi-bin" in url
    raw = get(url, kind="bytes", tries=4 if slow else 3, timeout=40 if slow else 20)
    root = ET.fromstring(raw)
    items = []
    for it in root.iter("item"):
        items.append({"title": _clean(it.findtext("title")), "link": _https(it.findtext("link")),
                      "summary": _clean(it.findtext("description"))[:400], "published": _when(it.findtext("pubDate"))})
    for it in root.iter(ATOM + "entry"):
        link = it.find(ATOM + "link")
        items.append({"title": _clean(it.findtext(ATOM + "title")), "link": _https(link.get("href")) if link is not None else "",
                      "summary": _clean(it.findtext(ATOM + "summary"))[:400],
                      "published": _when(it.findtext(ATOM + "updated") or it.findtext(ATOM + "published"))})
    return [i for i in items if i["title"] and i["link"]]


# ---- English-only filter for headlines -----------------------------------------------------------------
_EN = set("the and of to in for on with at by from is are was were after new says say will its over as an has have that this his her their "
          "it be not but or up out more than into about how what why who when amid against could would may year q1 q2 q3 q4 reports announces "
          "announced announce launches shares stock stocks inc corp".split())
_FOREIGN = set("el la los las del y que para con por una un su se es al lo le les des du et pour dans une sur est qui der die das und mit "
               "für von den zu ist nicht auf ein eine im dem um da uma os não ao dos nas nos il di per che della degli sono gli i en een het "
               "van voor och att som på är med av ett de em na pela pelo anuncia resultados trimestre lucro dividendo banco acima esperado "
               "anuncian resultados empresa nuevo nueva primer segundo tercer cuarto trimestre ganancias".split()) - {"a", "i", "as", "an"}


def is_english(text):
    """Heuristic: True for English text. Rejects non-Latin scripts and text that reads as Spanish, French, German, Portuguese, Italian, Dutch or Swedish."""
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return True
    non_latin = sum(1 for c in letters if ord(c) > 0x024F)
    if non_latin / len(letters) > 0.2:
        return False
    accents = sum(1 for c in letters if 0xC0 <= ord(c) <= 0x24F)
    if accents / len(letters) > 0.06:
        return False
    if sum(1 for c in letters if 0x100 <= ord(c) <= 0x17F) >= 2:  # Polish, Czech, Turkish and similar letters (ł, ś, č, ř ...)
        return False
    words = re.findall(r"[a-zA-Zà-ÿ']+", text.lower())
    en = sum(1 for w in words if w in _EN)
    fo = sum(1 for w in words if w in _FOREIGN)
    if fo >= 2 and fo > en:
        return False
    if len(words) >= 5 and en == 0 and fo >= 1:
        return False
    return True


# --- headline junk filter (same rules in worker/live.js and src/finance/News.dc.html) ---
import re as _re

# shareholder-lawsuit / securities-fraud solicitations from plaintiff law firms: dropped for every source
LAWSUIT_RE = _re.compile(
    r"securities (fraud|class action|litigation)|class action|class period|lead plaintiff|lost money|who lost|"
    r"shareholder (alert|rights|class|investigation)|investors? (who|with|that|alert|are encouraged|should)|"
    r"(encourages?|urges?|reminds?) (\w+ )?(investors|shareholders)|recover\w* (your |their )?(investment |investor )?losses|"
    r"investigat\w* .{0,60}(on behalf|shareholders|investors)|on behalf of (\w+ )?(shareholders|investors)|"
    r"law (firm|offices?)|attorneys?\b|fiduciary|pomerantz|rosen law|levi & korsinsky|bragar|faruqi|gross law|bronstein|"
    r"kessler topaz|robbins (geller|llp)|schall|glancy|hagens berman|johnson fistel|block & leviton|portnoy|kirby mcinerney|"
    r"halper sadeh|ademi|monteverde|rigrodsky|lowey|bernstein liebhard|\bdj?s law\b|deadline.{0,40}(plaintiff|lawsuit|class)", _re.I)

# Yahoo Finance: keep only earnings / results recaps, and never the "should you buy" advice pieces
YAHOO_EARN_RE = _re.compile(r"earnings|quarterly results|\bq[1-4]\b.{0,40}(results|revenue|earnings|profit|sales)|reports? .{0,30}(revenue|profit|results|loss)|"
                            r"\b(beats?|misses|tops)\b|guidance|\brevenue\b|\beps\b|(net|operating|quarterly|adjusted) (profit|income)", _re.I)
YAHOO_ADVICE_RE = _re.compile(r"reasons?\b|should you|buy,? sell|\bto buy\b|buy (now|the dip|and hold|before)|chance to buy|time to (buy|sell)|worth (buying|owning)|"
                              r"what needs to be true|better (buy|stock)|best (stocks?|etfs?)|top (stocks?|etfs?)|\betfs?\b|trim or add|millionaire|"
                              r"compelling|stock i.m buying|\bto sell\b|buy or sell|is it (a )?(buy|sell)|the case for", _re.I)


def is_junk(title, source=""):
    t = title or ""
    if LAWSUIT_RE.search(t):
        return True
    if source == "Yahoo Finance":
        return not YAHOO_EARN_RE.search(t) or bool(YAHOO_ADVICE_RE.search(t))
    return False


# --- headline cleanup (same rules in src/finance/News.dc.html) ---
# wire-service prefixes that are not part of the story: "R E P E A T --", "REPEAT:", "UPDATE 2-", "CORRECTED --"
WIRE_PREFIX_RE = _re.compile(r"^\s*(?:(?:R\s+E\s+P\s+E\s+A\s+T|REPEAT|UPDATE(?:\s*\d+)?|CORRECT(?:ED|ION|ING)(?:\s+AND\s+REPLACING)?|REPLACING|RPT)\s*(?:--|-|—|–|:)+\s*)+", _re.I)
# sites whose pieces are mostly paid-newsletter or "what $10,000 would be worth" promotion: shown, never NOTABLE
PROMO_DOMAINS = ("fool.com", "247wallst.com", "investorplace.com", "zacks.com", "insidermonkey.com", "simplywall.st", "gurufocus.com",
                 "marketbeat.com", "tipranks.com", "videonest.co", "stocktwits.com", "benzinga.com/premium")
PROMO_RE = _re.compile(r"\$[\d,.]+[kmb]? investment|could be worth|would be worth|millionaire|we used the weakness|i.m buying|"
                       r"should you (buy|sell)|buy (now|the dip|before)|stocks? to (buy|own|watch)|reasons? to (buy|sell|own)|"
                       r"(top|best) \d* ?(stocks?|etfs?|picks?)|investing club|/investingclub/", _re.I)


def clean_title(t):
    t = WIRE_PREFIX_RE.sub("", t or "").strip()
    return t[:1].upper() + t[1:] if t else t


def publisher(link, source=""):
    """The site that wrote the story. Yahoo Finance's feeds carry other publishers' stories: show their domain."""
    m = _re.match(r"https?://([^/?#]+)", link or "")
    host = (m.group(1).lower() if m else "")
    host = _re.sub(r"^(www|feeds|rss|m|amp)\.", "", host)
    if not host or host.endswith("finance.yahoo.com") or host == "yahoo.com":
        return source or host
    return host if source == "Yahoo Finance" else source


def is_promo(title, link=""):
    host_path = (link or "").lower()
    return any(d in host_path for d in PROMO_DOMAINS) or bool(PROMO_RE.search(title or "")) or bool(PROMO_RE.search(host_path))


# ---------------- earnings dates announced in press releases ----------------
_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
# "to report", "will release", "schedules ... conference call", "announces ... release date": a date to come, not results
_ANNOUNCES = re.compile(r"\b(?:to|will)\s+(?:report|release|announce|issue|publish|host)\b|\brelease\s+date\b|\bschedules?\b|\bsets?\s+date\b", re.I)
_ABOUT = re.compile(r"\b(?:results|earnings)\b", re.I)
_DATE = re.compile(rf"\b(?:(?:Mon|Tues|Wednes|Thurs|Fri)day,?\s+)?({_MONTHS})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?\b(?:,?\s+(\d{{4}}))?", re.I)


def announced_date(text, today, ahead=120):
    """A press release that sets a results date -> (iso date, "BMO" | "AMC" | "—"); None if it doesn't set one.
    'Acme to Report Fourth Quarter Results on Thursday, January 28, 2027, before the market opens' -> ('2027-01-28', 'BMO').
    Only dates from today to `ahead` days on count, so a results release that mentions last quarter's date is ignored."""
    if not text or not _ANNOUNCES.search(text) or not _ABOUT.search(text):
        return None
    for m in _DATE.finditer(text):
        mon = _MONTHS.lower().split("|").index(m.group(1).lower()) + 1
        years = [int(m.group(3))] if m.group(3) else [today.year, today.year + 1]
        for y in years:
            try:
                d = today.replace(year=y, month=mon, day=int(m.group(2)))
            except ValueError:
                continue
            if 0 <= (d - today).days <= ahead:
                low = text.lower()
                when = ("BMO" if re.search(r"before\s+(?:the\s+)?(?:u\.s\.\s+)?(?:stock\s+)?market(?:s)?\s+open", low)
                        else "AMC" if re.search(r"after\s+(?:the\s+)?(?:u\.s\.\s+)?(?:stock\s+)?market(?:s)?\s+close", low) else "—")
                return d.isoformat(), when
    return None
