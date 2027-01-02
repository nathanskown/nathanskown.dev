"""SEC EDGAR: company facts, Form 4 insiders, 13D/13G holders, 13F data sets."""
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from .net import get, num, r, read, write

_TICKERS = None


def tickers():
    """ticker -> (cik, title), all SEC-listed companies."""
    global _TICKERS
    if _TICKERS is None:
        j = get("https://www.sec.gov/files/company_tickers.json")
        _TICKERS = {v["ticker"].upper().replace(".", "-"): (int(v["cik_str"]), v["title"]) for v in j.values()}
    return _TICKERS


def cik_to_ticker():
    out = {}
    for t, (cik, _) in tickers().items():
        out.setdefault(cik, t)
    return out


def submissions(cik):
    return get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json")


def recent_filings(sub):
    rec = sub["filings"]["recent"]
    keys = list(rec.keys())
    return [dict(zip(keys, vals)) for vals in zip(*[rec[k] for k in keys])]


def filing_url(cik, acc, doc=""):
    return f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/{doc}"


# ---------------- 8-K press releases (exhibit 99.1) ----------------
_REL = None  # accession -> exhibit URL, or "" when the filing has no EX-99 (filings never change, so lookups are kept)


def exhibit_99(html, base="https://www.sec.gov"):
    """The press-release exhibit in an EDGAR filing index page: EX-99.1 (or EX-99 / EX-99.01), else the first EX-99.x."""
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html or "", re.S | re.I):
        href = re.search(r'href="(/Archives/[^"]+)"', tr)
        typ = [c.strip().upper() for c in re.findall(r"<td[^>]*>([^<]*)</td>", tr)]
        t = next((c for c in typ if c.startswith("EX-99")), None)
        if href and t:
            rows.append((t, base + href.group(1)))
    best = [u for t, u in rows if re.fullmatch(r"EX-99(\.0?1)?", t)]
    return (best or [u for _, u in rows] or [None])[0]


def earnings_release(cik, f):
    """URL of the results press release attached to an item 2.02 8-K; None if there is none (or the lookup failed)."""
    global _REL
    if _REL is None:
        _REL = read("sec_releases.json", {}) or {}
    acc = f["accessionNumber"]
    if acc not in _REL:
        html = get(filing_url(cik, acc, f"{acc}-index.htm"), kind="text")
        _REL[acc] = {"url": exhibit_99(html) or "", "date": f.get("filingDate")}
    return _REL[acc]["url"] or None


def is_results(f):
    return f.get("form") == "8-K" and bool(re.search(r"(^|,)\s*2\.02", f.get("items") or ""))


def save_releases(keep_days=550):
    """Write the lookups back, dropping filings older than about 18 months."""
    if _REL is None:
        return
    cut = date.fromordinal(date.today().toordinal() - keep_days).isoformat()
    write("sec_releases.json", {k: v for k, v in _REL.items() if (v.get("date") or "9") >= cut})


# ---------------- company facts -> quarterly financials ----------------
REV_TAGS = ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
            "RevenuesNetOfInterestExpense", "RevenueFromContractWithCustomerIncludingAssessedTax"]
COST_TAGS = ["CostOfGoodsAndServicesSold", "CostOfRevenue", "CostOfGoodsSold"]  # gross profit = revenue - cost when GrossProfit isn't tagged
TAGS = {"rev": REV_TAGS, "gp": ["GrossProfit"], "op": ["OperatingIncomeLoss"], "ni": ["NetIncomeLoss"],
        "eps": ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"]}


def _days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def _quarters(units):
    """Standalone quarterly values keyed by period end; Q4 derived as FY minus 9-month YTD when needed.
    The 9-month window is wide (230-300 days) because 52/53-week filers like Costco report 36-week year-to-date
    periods (252 days) and a 16-week fourth quarter; a narrower window dropped their fourth quarter entirely."""
    q, fy, ytd9 = {}, {}, {}
    for f in units:
        if "start" not in f or f.get("form") not in ("10-Q", "10-K", "10-Q/A", "10-K/A"):
            continue
        n = _days(f["start"], f["end"])
        key = f["end"]
        if 80 <= n <= 100:
            q[key] = (f["val"], f["filed"])
        elif 350 <= n <= 380:
            fy[key] = (f["val"], f["start"])
        elif 230 <= n <= 300:
            ytd9[key] = (f["val"], f["start"])
    for end, (val, start) in fy.items():
        if end in q:
            continue
        nine = [v for e, (v, s) in ytd9.items() if s == start and 70 <= _days(e, end) <= 130]
        if nine:
            q[end] = (val - nine[0], None)
    return {e: v for e, (v, _) in q.items()}


# Companies that moved to a new SEC registrant (holding-company reorganizations): the new CIK only has filings since
# the move, so earlier quarters come from the old one. Same map as the screener (pipeline/jobs.py PREDECESSOR_CIK).
PREDECESSOR_CIK = {2115436: 34088,   # ExxonMobil Holdings Corp. <- Exxon Mobil Corp.
                   2134688: 96021}   # Sysco Holdings Corp <- Sysco Corp (8-K12B of 2026-12-16)


def financials(cik):
    facts = get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json")
    gaap = facts.get("facts", {}).get("us-gaap", {})
    older = []
    if cik in PREDECESSOR_CIK:
        try:
            older = [get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{PREDECESSOR_CIK[cik]:010d}.json").get("facts", {}).get("us-gaap", {})]
        except Exception as e:  # noqa: BLE001 - the new registrant's own quarters still show
            print("predecessor facts skip", cik, e)
    out = {}
    for key, tags in TAGS.items():
        merged = {}  # companies switch tags over the years: merge them, earlier tags in the list win a tie
        for src in [gaap] + older:  # the current registrant wins; the predecessor fills earlier quarters
            for tag in tags:
                units = src.get(tag, {}).get("units", {})
                vals = units.get("USD/shares" if key == "eps" else "USD") or []
                for end, val in _quarters(vals).items():
                    merged.setdefault(end, val)
        out[key] = merged
    # quarters without a GrossProfit tag (Costco reports merchandise costs instead): revenue minus cost of sales
    cost = {}
    for tag in COST_TAGS:
        for end, val in _quarters(gaap.get(tag, {}).get("units", {}).get("USD") or []).items():
            cost.setdefault(end, val)
    for e, c in cost.items():
        if out["gp"].get(e) is None and out["rev"].get(e):
            out["gp"][e] = out["rev"][e] - c
    ends = sorted(set(out["rev"]) | set(out["ni"]), reverse=True)[:8]
    quarters = [{"end": e, **{k: out[k].get(e) for k in TAGS}} for e in sorted(ends)]
    # the filing each quarter comes from (first filed, so an amendment doesn't replace the original), so the page can
    # link every column to its 10-Q or 10-K (audit 9:45 limits #7)
    first = {}
    for tag in list(TAGS["rev"]) + list(TAGS["ni"]):
        for f in gaap.get(tag, {}).get("units", {}).get("USD") or []:
            if f.get("accn") and f.get("form") in ("10-Q", "10-K") and f.get("end") in ends:
                if f["end"] not in first or f.get("filed", "") < first[f["end"]][1]:
                    first[f["end"]] = (f["accn"], f.get("filed", ""), f["form"])
    for q_ in quarters:
        if q_["end"] in first:
            q_["accn"], q_["form"] = first[q_["end"]][0], first[q_["end"]][2]
    shares = defaultdict(int)
    for f in facts.get("facts", {}).get("dei", {}).get("EntityCommonStockSharesOutstanding", {}).get("units", {}).get("shares", []):
        shares[f["end"]] = max(shares[f["end"]], f["val"])
    diluted = None
    for tag in ("WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"):
        qs = _quarters(gaap.get(tag, {}).get("units", {}).get("shares") or [])
        if qs:
            diluted = qs[max(qs)]
            break
    last4 = quarters[-4:]
    eps4 = [q["eps"] for q in last4 if q["eps"] is not None]
    # trailing twelve months only from four back-to-back quarters (a gap would mix in a quarter from over a year ago)
    run = len(last4) == 4 and 250 <= _days(last4[0]["end"], last4[-1]["end"]) <= 300 \
        and _days(last4[-1]["end"], date.today().isoformat()) <= 200   # and recent: never a year-old "trailing" figure
    return {"quarters": quarters, "shares": sorted(shares.items())[-12:], "diluted": diluted, "ttmOk": run,
            "epsTTM": r(sum(eps4), 3) if run and len(eps4) == 4 else None}


def cover_shares(cik, filings):
    """Shares outstanding by share class, read from the cover page of the latest 10-Q/10-K (inline XBRL).
    The SEC's company-facts API drops class-level values, so multi-class companies need this."""
    f = next((x for x in filings if x["form"] in ("10-Q", "10-K")), None)
    if not f:
        raise RuntimeError("no 10-Q/10-K on file")
    doc = get(filing_url(cik, f["accessionNumber"], f["primaryDocument"]), kind="text", timeout=60)
    ctx = {}
    for m in re.finditer(r'<xbrli:context[^>]*id="([^"]+)"(.*?)</xbrli:context>', doc, re.S):
        mem = re.search(r'<xbrldi:explicitMember[^>]*>([^<]+)</xbrldi:explicitMember>', m.group(2))
        ctx[m.group(1)] = mem.group(1).strip() if mem else ""
    out = {}
    for m in re.finditer(r'<ix:nonFraction([^>]*name="dei:EntityCommonStockSharesOutstanding"[^>]*)>(.*?)</ix:nonFraction>', doc, re.S):
        attrs, txt = m.group(1), re.sub(r"<[^>]+>", "", m.group(2))
        c = re.search(r'contextRef="([^"]+)"', attrs)
        sc = re.search(r'scale="(-?\d+)"', attrs)
        try:
            val = float(txt.replace(",", "").strip()) * 10 ** int(sc.group(1) if sc else 0)
        except ValueError:
            continue
        out[ctx.get(c.group(1), "") if c else ""] = val
    if not out:
        raise RuntimeError("no cover-page share counts found")
    return {"asOf": f["reportDate"] or f["filingDate"], "classes": out}


# ---------------- Form 4 insider transactions ----------------
CODES = {"P": "Open-market buy", "S": "Sale", "M": "Option exercise", "A": "Award / grant", "F": "Tax withholding",
         "G": "Gift", "D": "Disposition to issuer", "C": "Conversion", "X": "Option exercise"}


def _t(node, path):
    el = node.find(path)
    return el.text.strip() if el is not None and el.text else None


_NEG = re.compile(r"\b(not|no|neither|nor|without)\b", re.I)


def plan_note(text):
    """True when footnote text says the trade was made under a Rule 10b5-1 plan. Sentences that mention 10b5-1 with
    a negation ("not made pursuant to a 10b5-1 plan") don't count."""
    for sent in re.split(r"(?<=[.;])\s+", text or ""):
        if "10b5-1" in sent.lower().replace(" ", "") and not _NEG.search(sent):
            return True
    return False


def owner_names(names):
    """A Form 4 can list several reporting owners (a fund and its manager, say): show them all, two at most by name."""
    names = [person_name(n) for n in names if n] or ["?"]
    return " & ".join(names[:2]) + (f" +{len(names) - 2}" if len(names) > 2 else "")


def form4(cik, acc, doc):
    raw = re.sub(r"^xsl[^/]+/", "", doc)
    xml = get(filing_url(cik, acc, raw), kind="bytes")
    root = ET.fromstring(xml)
    issuer = _t(root, "issuer/issuerCik")
    if issuer and issuer.isdigit() and int(issuer) != int(cik):
        return []  # the company's own trade in another company's stock (Berkshire buying Occidental, say), not an insider trade here
    owners = [_t(o, "reportingOwnerId/rptOwnerName") for o in root.findall("reportingOwner")]
    rel = root.find("reportingOwner/reportingOwnerRelationship")
    role = None
    if rel is not None:
        role = _t(rel, "officerTitle") or ("Director" if _t(rel, "isDirector") in ("1", "true") else None) or (
            "10% owner" if _t(rel, "isTenPercentOwner") in ("1", "true") else None)
    plan = (_t(root, "aff10b5One") or "") in ("1", "true")
    ex_px = {}  # option exercises: the strike, from the derivative table, when the share row has no price
    for tx in root.findall("derivativeTable/derivativeTransaction"):
        code = _t(tx, "transactionCoding/transactionCode")
        cp = _t(tx, "conversionOrExercisePrice/value")
        if code and cp:
            ex_px.setdefault(code, cp)
    out = []
    for tx in root.findall("nonDerivativeTable/nonDerivativeTransaction"):
        code = _t(tx, "transactionCoding/transactionCode")
        sh = _t(tx, "transactionAmounts/transactionShares/value")
        px = _t(tx, "transactionAmounts/transactionPricePerShare/value")
        ad = _t(tx, "transactionAmounts/transactionAcquiredDisposedCode/value")
        if not code or not sh:
            continue
        notes = {f.get("id"): (f.text or "") for f in root.iter("footnote")}
        refs = [x.get("id") for x in tx.iter("footnoteId")]
        foot = " ".join(notes.get(i, "") for i in refs) if refs else " ".join(notes.values())
        if code in ("M", "X") and not (px and float(px) > 0):
            px = ex_px.get(code) or ex_px.get("M") or ex_px.get("X") or px
        if re.search(r"\b(?:pesos?|ARS|BRL|EUR|JPY|TWD|MXN|CNY|reais|euros?|yen|yuan)\b", foot, re.I):
            px = None
        price = r(px, 2) if px else None
        out.append({"name": owner_names(owners), "nameFmt": "first-last", "role": role, "code": code, "type": CODES.get(code, code),
                    "plan": plan or plan_note(foot), "shares": r(sh, 0), "price": price if price else None,
                    "value": r(float(sh) * price, 0) if price and sh else None,
                    "ad": ad, "date": _t(tx, "transactionDate/value"),
                    "left": num(_t(tx, "postTransactionAmounts/sharesOwnedFollowingTransaction/value")),
                    "direct": _t(tx, "ownershipNature/directOrIndirectOwnership/value") == "D"})
    return out


def one_report(rows):
    """Count a trade once. Related owners (a family's partnerships, their managers and the people behind them) each file
    their own Form 4 for the same sale: Constellation Brands' 450,000 shares on Nov 16, 2026 came in four times over.
    The same trade has the same date, code, shares and price and leaves the same balance; the filing by the owner that
    holds the shares directly is kept. A parent can also report the whole block as one line: an indirect
    row equal to the sum of another filing's rows for that date and price, with a balance that covers theirs, is dropped. Same rule as oneReport in worker/quote.js."""
    by = {}
    for x in rows:
        by.setdefault((x.get("date"), x["code"], x["price"]), []).append(x)
    drop = set()
    for (_, code, price), xs in by.items():
        if code not in ("P", "S") or not price or len({x.get("acc") for x in xs}) < 2:
            continue
        for x in xs:
            for acc in {y.get("acc") for y in xs} - {x.get("acc")}:
                parts = [y for y in xs if y.get("acc") == acc]
                if (len(parts) > 1 and not x.get("direct") and x.get("left") is not None and abs(sum(y["shares"] for y in parts) - x["shares"]) < 1
                        and x["left"] >= sum(y.get("left") or 0 for y in parts)):
                    drop.add(id(x))
        seen = {}
        for x in sorted((x for x in xs if id(x) not in drop), key=lambda x: not x.get("direct")):
            if x.get("left") is None:
                continue
            first = seen.setdefault((x["shares"], x["left"]), x)
            if first is not x and first.get("acc") != x.get("acc"):
                drop.add(id(x))
    return [{k: v for k, v in x.items() if k not in ("acc", "left", "direct")} for x in rows if id(x) not in drop]


_ENTITY = re.compile(r"\b(llc|inc|corp|corporation|trust|lp|l\.p\.|fund|capital|holdings?|partners|ltd|plc|group|management|company|co|foundation|bank|n\.a\.|ag|sa)\b", re.I)
_SUFFIX = {"jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "md", "phd"}


_HONORIFIC = {"mr", "mrs", "ms", "miss", "mx", "dr", "hon", "sir", "dame", "prof", "rev"}


def person_name(raw):
    """SEC lists people surname first ('LEVINSON ARTHUR D'); show them first name first ('Arthur D Levinson').
    Companies and trusts keep their order."""
    s = re.sub(r"\s+", " ", (raw or "?").replace(",", " ")).strip()
    nice = s.title() if s.upper() == s or s.lower() == s else s
    if _ENTITY.search(s):
        return nice
    # honorifics SEC filers sometimes type into the name ('JEWELL SARAH MR SALLY'): drop them (audit 9:45 M3)
    parts = [x for x in nice.split(" ") if x.lower().rstrip(".") not in _HONORIFIC] or nice.split(" ")
    if len(parts) < 2:
        return " ".join(parts)
    suffix = [parts.pop()] if parts[-1].lower() in _SUFFIX and len(parts) > 2 else []
    return " ".join(parts[1:] + parts[:1] + suffix)


def insiders(cik, filings, days=365, limit=80):
    """Every Form 4 filed in the last `days` (newest first, `limit` at most, so the 12-month totals see the whole year),
    as transaction rows sorted by transaction date, newest first."""
    since = (datetime.now(timezone.utc).date() - timedelta(days=days)).isoformat()
    rows = []
    for f in [x for x in filings if x["form"] == "4" and x["filingDate"] >= since][:limit]:
        try:
            for tx in form4(cik, f["accessionNumber"], f["primaryDocument"]):
                tx["filed"], tx["acc"] = f["filingDate"], f["accessionNumber"]
                rows.append(tx)
        except Exception as e:  # one malformed filing should not sink the rest
            print("form4 skip", f["accessionNumber"], e)
    rows = one_report(rows)
    rows.sort(key=lambda x: str(x.get("date") or x.get("filed") or ""), reverse=True)
    return rows


# ---------------- 13D / 13G (5%+ holders) ----------------
BIG = ("SC 13D", "SC 13G", "SCHEDULE 13D", "SCHEDULE 13G")


def filed_by(hdr):
    """(filer name, subject company CIK) from a 13D/G index header. A company's own filing list also holds the 13D/Gs
    it filed about stakes it owns in other companies (Generac's in Wallbox, say); those have another subject company
    and are not holders of this stock. The name is read only inside the FILED BY block. Missing parts: None."""
    hdr = hdr or ""

    def block(label):
        m = re.search(label + r":(.*?)(?=SUBJECT COMPANY:|FILED BY:|\Z)", hdr, re.S)
        return m.group(1) if m else ""
    fb, sc = block("FILED BY"), block("SUBJECT COMPANY")
    n = re.search(r"COMPANY CONFORMED NAME:\s*([^\n<]+)", fb)
    k = re.search(r"CENTRAL INDEX KEY:\s*(\d+)", sc)
    return (n.group(1).strip() if n else None), (int(k.group(1)) if k else None)


def big_holders(cik, filings, limit=8, scan=16):
    """5%+ holder filings: the latest one per filer, newest first."""
    out = []
    for f in [x for x in filings if x["form"].upper().startswith(BIG)][:scan]:
        acc = f["accessionNumber"]
        filer, pct = None, None
        try:
            hdr = get(filing_url(cik, acc, f"{acc}-index-headers.html"), kind="text")
            filer, subject = filed_by(hdr)
            if subject and int(subject) != int(cik):
                continue   # the company's own filing about a stake in another company
            filer = filer.title() if filer else None
        except Exception as e:
            print("13D header skip", acc, e)
        out.append({"form": f["form"], "date": f["filingDate"], "filer": filer, "pct": pct,
                    "activist": "13D" in f["form"].upper(), "url": filing_url(cik, acc, f["primaryDocument"])})
    return latest_per_filer(out)[:limit]


def latest_per_filer(rows):
    """Newest first, one row per filer (amendments and re-filings by the same holder collapse to the latest)."""
    key = lambda n: re.sub(r"[^a-z0-9]", "", re.sub(r"\b(llc|inc|corp|co|ltd|lp|plc|the)\b", "", (n or "").lower()))  # noqa: E731
    seen, out = set(), []
    for x in sorted(rows, key=lambda x: x.get("date") or "", reverse=True):
        k = key(x.get("filer")) or x.get("url")
        if k in seen:
            continue
        seen.add(k)
        out.append(x)
    return out


# ---------------- pending mergers ----------------
_VOTE = re.compile(r"^(DEFM14A|PREM14A|DEFM14C|PREM14C|SC TO-T|SC 14D9)")


def pending_deal(filings, now):
    """The company's announced, unfinished merger from its own filing list, or None. The same rule as pendingDeal in
    worker/quote.js. An 8-K with item 1.01 alone can be any contract, so it counts only with merger papers behind it:
    a merger proxy or tender offer in the next 200 days, or soliciting material (DEFA14A) within 4 days. Soliciting
    material filed before the shareholder meeting of an earlier proxy (DEF 14A; its report date is the meeting day) is
    about that meeting, so it doesn't count, and it stops counting once 200 days pass with no merger proxy."""
    day = lambda s: date.fromisoformat(s)  # noqa: E731
    items = lambda f: [x.strip() for x in (f.get("items") or "").split(",")]  # noqa: E731
    for f in sorted((x for x in filings if x["form"] == "8-K" and "1.01" in items(x)), key=lambda x: x["filingDate"], reverse=True):
        at = day(f["filingDate"])
        if (day(now) - at).days > 540:
            return None
        gap = lambda x: (day(x["filingDate"]) - at).days  # noqa: E731
        meeting = any(x["form"] == "DEF 14A" and -120 <= gap(x) <= 4
                      and (x["reportDate"] >= f["filingDate"] if x.get("reportDate") else gap(x) >= -45) for x in filings)
        early = not meeting and (day(now) - at).days <= 200
        papers = any((_VOTE.match(x["form"]) and 0 <= gap(x) <= 200) or (early and x["form"] == "DEFA14A" and 0 <= gap(x) <= 4) for x in filings)
        if not papers:
            continue
        over = any(gap(x) > 0 and ((x["form"] == "8-K" and {"1.02", "2.01", "5.01"} & set(items(x))) or x["form"].startswith(("15-12", "25"))) for x in filings)
        return None if over else f
    return None


def deal_cash(text):
    """The cash price per share a merger release states, or None unless it states exactly one."""
    t = re.sub(r"&#160;|&nbsp;|\s+", " ", re.sub(r"<[^>]+>", " ", text or ""))
    seen = {float(m.replace(",", "")) for m in re.findall(r"\$\s?(\d[\d,]*\.?\d*) (?:in cash )?per share(?: of [\w ]{0,40})?,? in cash", t)}
    return seen.pop() if len(seen) == 1 else None


# ---------------- industry codes ----------------
FACT_SETS = "https://www.sec.gov/dera/data/financial-statement-data-sets"


def industry_codes():
    """{cik: SIC code} for every company that filed financial statements, from the SEC's newest quarterly data set."""
    import csv
    import io
    import tempfile
    import zipfile
    page = get(FACT_SETS, kind="text")
    links = sorted(set(re.findall(r'href="([^"]*?(\d{4}q[1-4])\.zip)"', page, re.I)), key=lambda x: x[1], reverse=True)
    if not links:
        raise RuntimeError("no financial statement data set links found")
    url = links[0][0]
    url = "https://www.sec.gov" + url if url.startswith("/") else url
    out = {}
    with tempfile.TemporaryFile() as fh:
        for chunk in get(url, stream=True, timeout=300).iter_content(1 << 20):
            fh.write(chunk)
        with zipfile.ZipFile(fh) as zf, zf.open("sub.txt") as sub:
            for row in csv.DictReader(io.TextIOWrapper(sub, encoding="utf-8", errors="replace"), delimiter="\t", quoting=csv.QUOTE_NONE):
                if (row.get("sic") or "").isdigit() and (row.get("cik") or "").isdigit():
                    out[int(row["cik"])] = int(row["sic"])
    if len(out) < 3000:
        raise RuntimeError(f"only {len(out)} industry codes")
    return out


def current_codes(ciks):
    """{cik: SIC code} as each company's own SEC filing page shows it today. One request per company, at the SEC's pace."""
    from concurrent.futures import ThreadPoolExecutor

    def one(cik):
        try:
            code = str(submissions(int(cik)).get("sic") or "")
            return int(cik), int(code) if code.isdigit() else None
        except Exception:  # noqa: BLE001 - this company keeps its code from the quarterly set
            return int(cik), None
    with ThreadPoolExecutor(3) as ex:
        return {c: code for c, code in ex.map(one, ciks) if code}


# SIC ranges -> the sector names the S&P lists use. First match wins; shells, trusts and funds get no sector.
_SECTORS = [
    ((6726, 6726), None), ((6770, 6770), None), ((6221, 6221), None), ((6189, 6189), None),
    ((2833, 2836), "Health Care"), ((3841, 3851), "Health Care"), ((8000, 8099), "Health Care"), ((5122, 5122), "Health Care"),
    ((5047, 5047), "Health Care"), ((8731, 8731), "Health Care"), ((6324, 6324), "Health Care"), ((5912, 5912), "Consumer Staples"),
    ((3570, 3579), "Information Technology"), ((3661, 3679), "Information Technology"), ((3820, 3829), "Information Technology"),
    ((7370, 7379), "Information Technology"), ((5045, 5045), "Information Technology"), ((5065, 5065), "Information Technology"),
    ((4800, 4899), "Communication Services"), ((2710, 2741), "Communication Services"), ((7810, 7841), "Communication Services"),
    ((7310, 7319), "Communication Services"),
    ((1220, 1389), "Energy"), ((2900, 2999), "Energy"), ((5171, 5172), "Energy"), ((4610, 4619), "Energy"), ((4922, 4922), "Energy"),
    ((4900, 4991), "Utilities"), ((6500, 6599), "Real Estate"), ((6798, 6798), "Real Estate"), ((6000, 6799), "Financials"),
    ((1000, 1099), "Materials"), ((1400, 1499), "Materials"), ((2600, 2699), "Materials"), ((2800, 2829), "Materials"),
    ((2840, 2844), "Consumer Staples"), ((2850, 2899), "Materials"), ((3200, 3399), "Materials"),
    ((100, 999), "Consumer Staples"), ((2000, 2199), "Consumer Staples"), ((5140, 5159), "Consumer Staples"), ((5400, 5499), "Consumer Staples"),
    ((5180, 5182), "Consumer Staples"), ((2200, 2399), "Consumer Discretionary"), ((2500, 2599), "Consumer Discretionary"),
    ((3000, 3199), "Consumer Discretionary"), ((3630, 3659), "Consumer Discretionary"), ((3711, 3716), "Consumer Discretionary"),
    ((3900, 3999), "Consumer Discretionary"), ((5200, 5999), "Consumer Discretionary"), ((7000, 7299), "Consumer Discretionary"),
    ((7900, 7999), "Consumer Discretionary"), ((8200, 8299), "Consumer Discretionary"), ((1520, 1531), "Consumer Discretionary"),
    ((1500, 1799), "Industrials"), ((2400, 2499), "Industrials"), ((2750, 2799), "Industrials"), ((3400, 3819), "Industrials"),
    ((4000, 4799), "Industrials"), ((4950, 4959), "Industrials"), ((5000, 5199), "Industrials"), ((7300, 7699), "Industrials"), ((8700, 8799), "Industrials"),
]


def sector_of(code):
    return next((name for (lo, hi), name in _SECTORS if lo <= code <= hi), None)


# ---------------- results filings of one day ----------------
def results_filed(day):
    """{cik: accession} of every 8-K with item 2.02 (results of operations) filed on a day, from EDGAR full-text search."""
    out, start, misses = {}, 0, 0
    while start < 1000:
        # the search fails on some pages at random (HTTP 500, seen Dec 23, 2026); the same filings come back when the
        # page starts a little earlier, so step back over ground already covered
        at = max(0, start - 15 * misses)
        try:
            j = get("https://efts.sec.gov/LATEST/search-index", tries=1, strike=misses >= 5,
                    params={"q": '"results of operations"', "forms": "8-K", "startdt": day, "enddt": day, "from": at})
        except Exception:
            misses += 1
            if misses > 5:
                raise
            continue
        start, misses = at, 0
        hits = (j.get("hits") or {}).get("hits") or []
        for h in hits:
            src = h.get("_source") or {}
            if "2.02" in (src.get("items") or []):
                for c in src.get("ciks") or []:
                    out.setdefault(int(c), src.get("adsh"))
        start += len(hits)
        if not hits or start >= ((j.get("hits") or {}).get("total") or {}).get("value", 0):
            break
    return out


# ---------------- 13F data sets (quarterly institutional holdings) ----------------
DATASETS = "https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets"


def dataset_links():
    html = get(DATASETS, kind="text")
    links = sorted(set(re.findall(r'href="([^"]+form13f\.zip)"', html, re.I)))
    links = [("https://www.sec.gov" + l) if l.startswith("/") else l for l in links]
    if not links:
        raise RuntimeError("no 13F data set links found")

    def key(u):  # newest first; names look like 01jun2025-31aug2025_form13f.zip or 2023q4_form13f.zip
        name = u.rsplit("/", 1)[-1].lower()
        m = re.match(r"(\d{2}[a-z]{3}\d{4})-(\d{2}[a-z]{3}\d{4})", name)
        if m:
            return datetime.strptime(m.group(2), "%d%b%Y")
        m = re.match(r"(\d{4})q(\d)", name)
        return datetime(int(m.group(1)), int(m.group(2)) * 3, 28) if m else datetime(1900, 1, 1)
    return sorted(links, key=key, reverse=True)
