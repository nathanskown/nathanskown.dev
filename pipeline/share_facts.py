"""The evidence behind every share count on the Markets pages, collected once a night.

Three kinds of dated fact, each kept with where it came from:
  covers   the cover page of each company's latest SEC filing (the small R1.htm page SEC renders from the filing's
           own XBRL): shares outstanding for every class, each class's ticker, and what one depositary receipt stands for
  counts   the same cover count, balance-sheet count and average count for past quarters, from SEC's bulk "frames"
           (one call covers every company)
  splits   split dates and ratios from Yahoo's price history

pipeline/share_units.py turns these into one share count per ticker and quarter. Covers and splits are cached in
data/finance/share_facts.json (not published), so a normal night only fetches what changed.
"""
import html
import re
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone

from . import net as netmod
from . import src_sec as sec
from .net import get, read, record, write
from .src_market import YAHOO

STATE = "share_facts.json"
STATE_V = 1
TERMS_V = 2             # raise when the receipt wording rules change: the annual reports are then read again
FRAMES = "https://data.sec.gov/api/xbrl/frames"
QUARTERS = 10          # quarters of counts to load: the 8 shown on ownership pages and one either side
SPLIT_DAYS = 14        # how often a ticker's split history is read again even when nothing hints at a split
KEEP_COVERS = 10

# ---------------- words to numbers, for "each representing five ordinary shares" ----------------
_ONES = {w: k for k, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
                                    "sixteen seventeen eighteen nineteen".split())}
_TENS = {w: 10 * (k + 2) for k, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split())}
_PART = {"half": 2, "third": 3, "quarter": 4, "fourth": 4, "fifth": 5, "sixth": 6, "eighth": 8, "tenth": 10, "twentieth": 20,
         "twenty-fifth": 25, "fiftieth": 50, "hundredth": 100}


def words_number(s):
    """'five' -> 5, 'twenty-five' -> 25, 'two hundred' -> 200, '1/10' or 'one-tenth' -> 0.1, '2,000' -> 2000; else None."""
    s = re.sub(r"\s+", " ", (s or "").lower().replace(",", "").strip(" .()"))
    m = re.fullmatch(r"(\d+(?:\.\d+)?)(?:\s*/\s*(\d+))?(?:th|rd|nd)?", s)
    if m:
        v = float(m.group(1)) / (float(m.group(2)) if m.group(2) else 1) if m.group(2) != "0" else 0
        return v or None
    m = re.fullmatch(r"(one|two|three|a|1)[ -](.+?)s?", s)
    if m and m.group(2) in _PART:
        return {"a": 1, "1": 1}.get(m.group(1), _ONES.get(m.group(1), 1)) / _PART[m.group(2)]
    total = part = 0
    for w in re.split(r"[ -]+", s):
        if w == "and":
            continue
        if w in _ONES:
            part += _ONES[w]
        elif w in _TENS:
            part += _TENS[w]
        elif w == "hundred":
            part = max(part, 1) * 100
        elif w == "thousand":
            total, part = total + max(part, 1) * 1000, 0
        else:
            return None
    return float(total + part) or None


_NUM = r"((?:one|two|three|a|1)[ -](?:half|third|quarter|fourth|fifth|sixth|eighth|tenth|twentieth|twenty-fifth|fiftieth|hundredth)s?" \
       r"|\d[\d,]*(?:\.\d+)?(?:\s*/\s*\d+)?(?:th)?" \
       r"|(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|" \
       r"twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)[ -]?)+)"
_RECEIPT = r"(?:american\s+deposit[ao]ry\s+(?:shares?|receipts?)|global\s+deposit[ao]ry\s+(?:shares?|receipts?)|ADSs?|ADRs?|GDSs?)"
_TERMS = re.compile(_RECEIPT + r"[^.;]{0,90}?represent(?:s|ing|ed\s+by)?\s*(?:the\s+right\s+to\s+receive\s+|an?\s+(?:ownership\s+)?interest\s+in\s+)?" + _NUM +
                    r"\s*(?:\(\s*[\d,./]+\s*\)\s*)?(?:of\s+(?:one|an?|1)\s+)?(?:\(\s*[\d,./]+\s*\)\s*)?"
                    r"(?:(?:of\s+)?(?:the\s+)?(?:\d+p|our|its|registrant.s|company.s|fully[ -]paid|registered|underlying|new|deposited|class\s+[a-z]|series\s+[a-z]|non-?voting|voting|preferred|preference|common|ordinary|equity|[a-z]+)\s+){0,4}"
                    r"(?:shares?|stock|units?|CPOs?)", re.I)


_SEVERAL = re.compile(r"(?:\b(?:each|every)\s+)?\b" + _NUM + r"\s*(?:\(\s*[\d,]+\s*\)\s*)?(?:" + _RECEIPT + r"\s*,?\s*)?(?:collectively\s+)?represent(?:s|ing)?\s*" + _NUM +
                      r"\s*(?:\(\s*[\d,./]+\s*\)\s*)?(?:[a-z]+\s+){0,4}shares?", re.I)


def receipt_terms(text):
    """Home-market shares per depositary receipt, read from the filing's own words; the most repeated figure wins.
    Handles several receipts to a share too: 'every three ADSs represent two Class A ordinary shares' is 2/3."""
    votes, taken = defaultdict(int), []
    for m in _SEVERAL.finditer(text or ""):
        a, b = words_number(m.group(1)), words_number(m.group(2))
        if a and b and a > 1 and a == int(a) and (re.search(_RECEIPT, m.group(0), re.I) or re.search(_RECEIPT + r"[^.;]{0,20}$", text[:m.start()][-70:], re.I)):
            votes[round(b / a, 6)] += 1
            taken.append(m.span())
    for m in _TERMS.finditer(text or ""):
        if any(a < m.end() and m.start() < b for a, b in taken):
            continue
        n = words_number(m.group(1))
        if n and 1e-3 <= n <= 1e5:
            votes[n] += 1
    if not votes:
        return None
    best = max(votes, key=lambda n: votes[n])
    return best if votes[best] > sum(votes.values()) / 2 else None


# ---------------- the cover page ----------------
IS_NOTE = re.compile(r"\bETNs?\b|exchange.traded note", re.I)   # a bank's own debt, priced like a fund
NOT_COMMON = re.compile(r"preferred|preference|\bnotes?\b|warrant|\brights?\b|debenture|\bbonds?\b|\bunits?,? each|senior|subordinated|\bdue 20", re.I)
_PARTNER_OK = re.compile(r"common units|limited partner", re.I)


def _cell(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def _iso(s):
    m = re.search(r"([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4})", s)
    if not m:
        return None
    try:
        return datetime.strptime(" ".join(m.groups()), "%b %d %Y").date().isoformat()
    except ValueError:
        return None


def parse_cover(doc):
    """SEC's rendered cover page -> {form, period, rows: [{cls, sym, title, n, date, ads}]}. One row per share class.
    Rows for a different legal entity (a utility listed beside its parent) are left out."""
    body = doc.split('class="authRefData"')[0]
    head = _cell((re.search(r'<th class="tl".*?</th>', body, re.S) or [""])[0])
    mult = 1e6 if re.search(r"shares in millions", head, re.I) else 1e3 if re.search(r"shares in thousands", head, re.I) else 1
    dates = [d for d in (_iso(_cell(t)) for t in re.findall(r'<th class="th".*?</th>', body, re.S)) if d]
    form, period = None, None
    rows, cur, skip = {}, "", False
    for tr in re.findall(r"<tr class=\"(?:r[a-z]*)\">.*?</tr>", body, re.S):
        d = re.search(r"defref_([A-Za-z0-9_\-]+)(?:=([A-Za-z0-9_\-]+))?", tr)
        if not d:
            continue
        cells = [_cell(c) for c in re.findall(r'<td class="(?:text|nump|num|fn)[^>]*>(.*?)</td>', tr, re.S)]
        if d.group(2) or "class=\"rh\"" in tr:
            axes = re.findall(r"defref_([A-Za-z0-9_\-]+)=([A-Za-z0-9_\-]+)", tr)
            skip = any("LegalEntity" in a for a, _ in axes)
            cur = "|".join(m for a, m in axes if "LegalEntity" not in a)
            continue
        tag = d.group(1).split("_", 1)[-1]
        vals = [(k, c) for k, c in enumerate(cells) if c]
        if skip or not vals:
            continue
        if tag == "DocumentType" and not form:
            form = vals[0][1]
        elif tag == "DocumentPeriodEndDate" and not period:
            period = _iso(vals[0][1])
        elif tag in ("Security12bTitle", "Security12gTitle"):
            rows.setdefault(cur, {})["title"] = vals[0][1][:220]
        elif tag == "TradingSymbol":
            rows.setdefault(cur, {})["sym"] = vals[0][1].upper().split(":")[-1].strip().replace(".", "-").replace("/", "-").replace(" ", "")[:10]
        elif tag == "EntityCommonStockSharesOutstanding":
            k, v = vals[-1]
            try:
                n = float(re.sub(r"[^\d.]", "", v)) * mult
            except ValueError:
                continue
            if n > 0:
                x = rows.setdefault(cur, {})
                x["n"], x["date"] = n, dates[k] if k < len(dates) else (dates[-1] if dates else period)
    out = []
    for cls, x in rows.items():
        t = x.get("title") or ""
        if not x.get("n") and NOT_COMMON.search(t) and not _PARTNER_OK.search(t) and not re.search(r"american deposit[ao]ry", t, re.I):
            continue
        ads = receipt_terms(t) if re.search(_RECEIPT, t, re.I) else None
        out.append({k: v for k, v in {"cls": cls.split("_", 1)[-1][:80], "sym": x.get("sym"), "title": t, "n": x.get("n"), "date": x.get("date"),
                                      "ads": ads, "isAds": bool(re.search(_RECEIPT, t, re.I)) or None}.items() if v is not None})
    return {"form": form, "period": period, "rows": out}


def cover(cik, accn):
    c = parse_cover(get(f"https://www.sec.gov/Archives/edgar/data/{cik}/{accn.replace('-', '')}/R1.htm", kind="text", timeout=40))
    return dict(c, accn=accn)


def annual_terms(cik):
    """Receipt terms from the text of the latest annual report, for filers whose cover does not state them.
    -> {ads, mentions, accn, filed}; no mentions means the company's own shares trade here, not receipts."""
    f = next((x for x in sec.recent_filings(sec.submissions(cik)) if x["form"] in ("20-F", "20-F/A", "10-K")), None)
    if not f:
        return {"ads": None, "mentions": None}
    text = _cell(get(sec.filing_url(cik, f["accessionNumber"], f["primaryDocument"]), kind="text", timeout=90))
    return {"ads": receipt_terms(text), "mentions": len(re.findall(_RECEIPT, text, re.I)), "accn": f["accessionNumber"], "filed": f["filingDate"]}


def held_by_company(text, n):
    """Shares the company itself holds that its cover count includes, from the sentence that states the count:
    '... was 670,964,297 (which number includes 81,174,983 issued shares held by the registrant)'."""
    at = text.find(f"{int(n):,}")
    if at < 0 or at > 60000:
        return None
    m = re.search(r"includ(?:es|ing)\s+([\d,]{7,})\s[^.;]{0,60}?(?:held by|owned by|in treasury|treasury shares)", text[at:at + 260], re.I)
    k = int(m.group(1).replace(",", "")) if m else 0
    return k if 0 < k < n else None


_UNITS = re.compile(r"\b(?:LLC|OpCo|Holdings|partnership|common|paired|LP)\s+(?:interests?|units?)\b", re.I)


def idle_class(text):
    """The letter of a class that carries votes but no share of the business, when nothing pairs it with units in an
    operating partnership (those units are a share of the business, so such a class counts): DraftKings' Class B."""
    if len(_UNITS.findall(text)) > 3:
        return None
    m = re.search(r"Class ([A-Z])\b[^.]{0,200}?(?:\bno|\bnot (?:have|carry|possess)(?: any)?|\bwithout(?: any)?)\s+economic", text)
    return m.group(1) if m else None


def _steady(avg):
    """The last four quarterly averages when they stay within a tenth of each other."""
    v = [x[1] for x in avg[-4:]]
    return v if len(v) == 4 and min(v) > 0 and max(v) / min(v) < 1.1 else None


# ---------------- counts for past quarters ----------------
def quarter_frames(today, n=QUARTERS):
    y, q = today.year, (today.month - 1) // 3 + 1
    out = []
    for _ in range(n):
        out.append(f"CY{y}Q{q}")
        y, q = (y, q - 1) if q > 1 else (y - 1, 4)
    return out


def counts(today, failures):
    """{"cover"|"balance"|"average": {cik: [(day, shares, accession), ...oldest first]}} plus {cik: newest accession}."""
    qs = quarter_frames(today)
    jobs = [("cover", "dei/EntityCommonStockSharesOutstanding/shares", q + "I") for q in qs]
    jobs += [("balance", "us-gaap/CommonStockSharesOutstanding/shares", q + "I") for q in qs]
    jobs += [("average", "us-gaap/WeightedAverageNumberOfSharesOutstandingBasic/shares", q) for q in qs]
    jobs += [("filing", "us-gaap/Assets/USD", q + "I") for q in qs[:4]]
    out = {k: defaultdict(list) for k in ("cover", "balance", "average", "filing")}

    def one(j):
        try:
            return j, get(f"{FRAMES}/{j[1]}/{j[2]}.json", timeout=90).get("data") or []
        except Exception as e:  # noqa: BLE001
            if "HTTP 404" not in str(e):
                failures.append(f"{j[0]} {j[2]}: {str(e)[:80]}")
            return j, []
    with ThreadPoolExecutor(3) as ex:
        for (kind, _, _), rows in ex.map(one, jobs):
            for x in rows:
                if x.get("val"):
                    out[kind][int(x["cik"])].append((x["end"], float(x["val"]), x["accn"]))
    for kind in out:
        for v in out[kind].values():
            v.sort()
    latest = {}
    for kind in ("filing", "cover"):
        for cik, v in out[kind].items():
            end, _, accn = v[-1]
            if cik not in latest or end > latest[cik][0]:
                latest[cik] = (end, accn)
    return out, {c: a for c, (_, a) in latest.items()}


# ---------------- splits ----------------
def split_events(sym):
    """[[ISO day, new shares per old share], ...] for the last three years, from Yahoo."""
    j = get(f"{YAHOO[0]}/v8/finance/chart/{sym}", params={"range": "3y", "interval": "3mo", "events": "split"})
    res = ((j.get("chart") or {}).get("result") or [None])[0]
    if not res:
        raise RuntimeError("no chart")
    ev = ((res.get("events") or {}).get("splits") or {}).values()
    return sorted([datetime.fromtimestamp(e["date"], timezone.utc).date().isoformat(), e["numerator"] / e["denominator"]]
                  for e in ev if e.get("denominator") and e.get("numerator"))


def split_hints(hist, screen):
    """Tickers whose old closing price changed since the last run. Yahoo restates past prices when a stock splits, so
    a different price for the same past day means a split happened: read that ticker's split list again tonight."""
    d = (screen or {}).get("d") or {}
    day = (screen or {}).get("pxDate")
    out = set()
    if not day:
        return out
    for sym, px in zip(d.get("sym") or [], d.get("px") or []):
        h = hist.get(sym)
        if not h or not px:
            continue
        then = next((c for c, ts in zip(h[0], h[1]) if ts and c and datetime.fromtimestamp(ts, timezone.utc).date().isoformat() == day), None)
        if then and not 0.97 < then / px < 1.03:
            out.add(sym)
    return out


# ---------------- nightly collection ----------------
def collect(ciks, first=(), hints=(), minutes=35, today=None):
    """Brings the cache up to date for {ticker: cik}. `first` tickers are fetched before the rest when time is short.
    Returns (state, counts); a source that fails keeps what was already on file."""
    today = today or date.today()
    state = read(STATE, None) or {}
    if state.get("v") != STATE_V:
        state = {"v": STATE_V, "covers": {}, "splits": {}, "terms": {}}
    failures, end = [], time.time() + minutes * 60
    series, latest = counts(today, failures)
    order = {s: k for k, s in enumerate(first)}
    syms = sorted(ciks, key=lambda s: (order.get(s, 10 ** 6), s))
    covers, splits, terms = state["covers"], state["splits"], state["terms"]
    # filers absent from the bulk files (foreign companies reporting by share class in their own currency): ask for
    # their newest report by name, once a week
    asked = state.setdefault("asked", {})

    def newest(c):
        if time.time() > end:
            return
        try:
            f = next((x for x in sec.recent_filings(sec.submissions(c)) if x["form"] in ("10-Q", "10-K", "20-F", "40-F")), None)
        except Exception:  # noqa: BLE001 - tried again on the next run
            return
        asked[str(c)] = [today.isoformat(), f["accessionNumber"] if f else None]
    # Joint filers too (a REIT and its partnership, a utility and its parent): the bulk files list such a report under
    # one of the two, so the other one's newest entry looks old.
    seen = {}
    for kind in ("filing", "cover"):
        for c, v in series[kind].items():
            seen[c] = max(seen.get(c, ""), v[-1][0])
    aged = lambda c: today.toordinal() - date.fromisoformat(seen[c]).toordinal() > 130 if c in seen else True  # noqa: E731
    lost = [c for c in dict.fromkeys(int(ciks[s]) for s in syms) if c not in latest or aged(c)]
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(newest, [c for c in lost if str(c) not in asked or today.toordinal() - date.fromisoformat(asked[str(c)][0]).toordinal() > 7]))
    latest.update({c: asked[str(c)][1] for c in lost if asked.get(str(c), [None, None])[1]})
    todo_c = [c for c in dict.fromkeys(int(ciks[s]) for s in syms)
              if c in latest and not any(x.get("accn") == latest[c] for x in covers.get(str(c), []))]
    due = {s: (date.fromisoformat(splits[s]["at"]).toordinal() if s in splits else 0) for s in syms}
    todo_s = [s for s in syms if s in set(hints) or today.toordinal() - due[s] >= SPLIT_DAYS]
    if len(todo_s) < len(syms):  # after the first run spread the routine re-reads out over the fortnight
        fresh = [s for s in todo_s if s in set(hints) or not due[s]]
        todo_s = fresh + sorted((s for s in todo_s if s not in set(fresh)), key=lambda s: due[s])[:len(syms) // SPLIT_DAYS + 1]
    errs, lock = defaultdict(int), threading.Lock()
    saved = [time.time()]

    def keep():  # called with the lock held: a run cut short still leaves its progress on file
        if time.time() - saved[0] > 60:
            saved[0] = time.time()
            write(STATE, state)

    def one_cover(c):
        if time.time() > end:
            return "late"
        try:
            got = cover(c, latest[c])
        except Exception as e:  # noqa: BLE001
            if "HTTP 404" in str(e):  # a filing with no rendered cover (an old or paper form): remember, so it isn't asked for again
                got = {"accn": latest[c], "form": None, "period": None, "rows": []}
            else:
                with lock:
                    errs["cover " + re.sub(r"https?\S+", "", str(e))[:40]] += 1
                return "failed"
        with lock:
            covers[str(c)] = sorted([x for x in covers.get(str(c), []) if x["accn"] != got["accn"]] + [got],
                                    key=lambda x: x.get("period") or "")[-KEEP_COVERS:]
            keep()
        return "ok"

    def one_split(s):
        if time.time() > end:
            return "late"
        try:
            ev = split_events(s)
        except Exception as e:  # noqa: BLE001
            with lock:
                errs["split " + re.sub(r"https?\S+", "", str(e))[:40]] += 1
            return "failed"
        with lock:
            splits[s] = {"at": today.isoformat(), "ev": ev}
            keep()
        return "ok"
    with ThreadPoolExecutor(4) as ex, ThreadPoolExecutor(4) as ex2:  # two hosts at once, each paced by net.get
        fc = [ex.submit(one_cover, c) for c in todo_c]
        fs = [ex2.submit(one_split, s) for s in todo_s]
        rc, rs = [f.result() for f in fc], [f.result() for f in fs]
    if rc.count("failed") > len(rc) // 10 and time.time() + 660 < end:
        # SEC pauses a busy client for ten minutes (HTTP 429). Wait it out once, then go on more slowly.
        time.sleep(620)
        netmod._dead.clear()
        with ThreadPoolExecutor(2) as ex:
            again = list(ex.map(one_cover, [c for c, got in zip(todo_c, rc) if got == "failed"]))
        rc = [got for got in rc if got != "failed"] + again

    def needs_terms(c):
        cov = (covers.get(str(c)) or [None])[-1]
        if not cov or (terms.get(str(c), {}).get("for") == cov["accn"] and terms[str(c)].get("v") == TERMS_V):
            return False
        rows = cov["rows"]
        if any(x.get("ads") for x in rows):
            return False
        return any(x.get("isAds") for x in rows) or (cov.get("form") or "").startswith("20-F")
    todo_t = [c for c in dict.fromkeys(int(ciks[s]) for s in syms) if needs_terms(c)]

    def one_terms(c):
        if time.time() > end:
            return "late"
        try:
            got = annual_terms(c)
        except Exception as e:  # noqa: BLE001
            with lock:
                errs["terms " + re.sub(r"https?\S+", "", str(e))[:40]] += 1
            return "failed"
        with lock:
            terms[str(c)] = dict(got, **{"for": covers[str(c)][-1]["accn"], "v": TERMS_V})
        return "ok"
    with ThreadPoolExecutor(4) as ex:
        rt = list(ex.map(one_terms, todo_t))
    # a cover well above a steady average count may include shares the company holds itself: read its own sentence
    held = state.setdefault("held", {})

    def one_held(c):
        if time.time() > end:
            return
        cov = covers[str(c)][-1]
        top = max(x["n"] for x in cov["rows"] if x.get("n"))
        try:
            f = next((x for x in sec.recent_filings(sec.submissions(c)) if x["accessionNumber"] == cov["accn"]), None)
            text = _cell(get(sec.filing_url(c, cov["accn"], f["primaryDocument"]), kind="text", timeout=90)) if f else ""
        except Exception:  # noqa: BLE001 - tried again on the next run
            return
        held[str(c)] = {"for": cov["accn"], "n": held_by_company(text, top), "of": top, "idle": idle_class(text), "unpaired": len(_UNITS.findall(text)) == 0 and len(text) > 50000}

    def suspect(c):
        cov, v = (covers.get(str(c)) or [None])[-1], _steady(series["average"].get(c, []))
        every = [x["n"] for x in cov["rows"] if x.get("n")] if cov else []
        if not v or not every:
            return False
        return bool((1.05 < max(every) / v[-1] < 3 or len(every) > 1 and 1.25 < sum(every) / v[-1] < 4) and held.get(str(c), {}).get("for") != cov["accn"])
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(one_held, [c for c in dict.fromkeys(int(ciks[s]) for s in syms) if suspect(c)]))
    state["incomplete"] = bool(failures)   # part of the SEC's bulk counts did not load: see share_counts.refresh_pages
    write(STATE, state)
    record("share counts: SEC covers", rc.count("failed") <= max(2, len(rc) // 10), n=len(covers), note=f"{len(rc)} due, {rc.count('ok')} read, {rc.count('late')} left for the next run")
    record("share counts: splits", rs.count("failed") <= max(2, len(rs) // 10), n=len(splits), note=f"{len(rs)} due, {rs.count('ok')} read, {rs.count('late')} left for the next run")
    record("share counts: receipt terms", rt.count("failed") <= max(2, len(rt) // 10), n=len(terms), note=f"{len(rt)} due, {rt.count('ok')} read; errors: {dict(errs)}")
    if failures:
        record("share counts: SEC frames", False, error="; ".join(failures)[:280])
    return state, series
