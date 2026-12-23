"""One share count per ticker and date, in the units that ticker trades in.

Every market cap and ownership percentage divides or multiplies by a share count, and four things make the raw SEC
count wrong for that: a stock split after the count was taken, a depositary receipt that bundles several home-market
shares, a company with more than one share class, and a filing error. This module settles all four from dated
evidence (pipeline/share_facts.py) and keeps two answers apart:

  quarter counts   for a 13F quarter: that ticker's own class, in the units in force on the quarter's last day,
                   because that is what the managers reported
  today's count    for market cap: every share class, in today's units

Working rule: a count taken on day D, divided by the receipt ratio, times every split after D, is the count in
today's units. Split events on a receipt can be a change in the receipt ratio rather than a split of the home shares;
the company's own counts before and after the date tell which (see _is_ratio_change).
"""
import math
import re
from datetime import date

QUARTERLY_DAYS, ANNUAL_DAYS = 185, 460   # how old a count may be: 10-Q filers, and 20-F / 40-F filers (one count a year)
TOO_HIGH = 120                           # % of a class held by 13F filers above which the count, not the holding, is wrong
GAP = 0.10                               # difference from Nasdaq's market cap that needs an explanation


def _d(x):
    return date.fromisoformat(x)


def days(a, b):
    return (_d(b) - _d(a)).days


def is_split(k, before=None, after=None):
    """True for a real split or stock dividend. Whole-number ratios (2:1, 1:40) and halves (3:2) are taken as given.
    Yahoo also lists spin-offs as odd 'splits' such as 1118:1000, which move the price but leave the share count alone,
    so any other ratio counts only when the company's own share counts moved by about that much."""
    if not k or k <= 0 or abs(k - 1) < 1e-9:
        return False
    if any(abs(x - round(x)) < 1e-6 and round(x) >= 2 for x in (k, 1 / k)) or any(abs(k - x) < 1e-6 for x in (1.5, 2.5, 0.4, 2 / 3)):
        return True
    if not before or not after:
        return False
    q = after / before
    return abs(math.log(q / k)) < abs(math.log(q)) and abs(math.log(q / k)) < 0.06


def factor(events, a, b):
    """New units per old unit between two days: events after a, up to and including b (inverse when b is earlier)."""
    if a > b:
        return 1 / factor(events, b, a)
    out = 1.0
    for day, k in events:
        if a < day <= b:
            out *= k
    return out


def _power_of_ten(x):
    """The power of ten x sits on (within 12%), or 0."""
    if not x or x <= 0:
        return 0
    m = round(math.log10(x))
    return m if m and abs(x / 10 ** m - 1) <= 0.12 else 0


def _near(obs, day, limit):
    hit = [o for o in obs if abs(days(o[0], day)) <= limit]
    return min(hit, key=lambda o: abs(days(o[0], day))) if hit else None


def _letter(s):
    """Share class letter named in a title or an XBRL member: 'Class B Common Stock', 'CommonClassBMember' -> 'B'."""
    import re
    m = re.search(r"\b(?:class|series)\s+([a-z])\b", s or "", re.I) or re.search(r"(?:Class|Series)([A-Z])(?![a-z])", s or "")
    return m.group(1).upper() if m else None


def _vote(s):
    """'non' for a non-voting class, 'vote' for a voting one, None when the name does not say."""
    import re
    s = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", s or "")
    return "non" if re.search(r"non.?voting", s, re.I) else "vote" if re.search(r"\bvoting", s, re.I) else None


def norm(sym):
    return (sym or "").upper().replace("-", "").replace(".", "")


def read_cover(cover, sym):
    """(this ticker's own class count, all classes, day, receipt?, stated receipt ratio, classes) from one cover page."""
    rows = cover.get("rows") or []
    counted = [x for x in rows if x.get("n")]
    # debt and preferred lines carry their own amounts and are not part of a US company's common count
    if (cover.get("form") or "").startswith("10-"):
        from .share_facts import NOT_COMMON
        counted = [x for x in counted if not NOT_COMMON.search(x.get("title") or "")] or counted
        counted = [x for x in counted if not re.search(r"^(Pre-?[Ff]unded)?Warrant|^PreFundedWarrant|^PreferredUnits?Member", x.get("cls") or "")] or counted
    # receipts listed with their own count are the same shares as the home-market line, not more of them
    is_ads = lambda x: bool(x.get("isAds")) or bool(re.search(r"AmericanDepositaryShare|^ADSs?Member", x.get("cls") or ""))
    per = next((x["ads"] for x in rows if x.get("ads")), 1)
    home_n = [x["n"] for x in counted if not is_ads(x)]
    counted = [x for x in counted if not (is_ads(x) and any(abs(x["n"] * k / n - 1) < 0.05 for n in home_n for k in (1, per)))]
    # a line that adds up the others ("fully diluted shares") is a total, not one more class
    lines = [x for x in counted if x.get("cls")]
    if len(lines) > 2:
        whole = sum(x["n"] for x in lines)
        counted = [x for x in counted if x not in lines or abs(whole - 2 * x["n"]) > 0.002 * whole]
    if not counted:
        return None
    parts = [x for x in counted if x.get("cls")]
    whole = [x for x in counted if not x.get("cls")]
    total = sum(x["n"] for x in parts)
    if whole and (not parts or abs(whole[0]["n"] / total - 1) <= 0.02 or total < 0.1 * whole[0]["n"]):
        total = whole[0]["n"]   # the plain line is the total (or the parts are only slivers of it)
    elif whole:
        total += whole[0]["n"]
    listed = next((x for x in rows if norm(x.get("sym")) == norm(sym)), None)
    receipt = listed if listed and listed.get("isAds") else next((x for x in rows if x.get("isAds")), None) if not listed or not listed.get("n") else None
    own = None
    if listed and listed.get("n") and not (receipt and len(counted) > 1):
        own = listed["n"]
    elif len(counted) == 1 and not (listed and not receipt and counted[0].get("sym") and norm(counted[0]["sym"]) != norm(sym)):
        own = counted[0]["n"]
    elif not parts and whole:
        own = whole[0]["n"]
    else:
        want = _letter((listed or {}).get("title")) or _letter((listed or {}).get("cls")) or (sym[-1] if "-" in sym else None)
        hit = [x for x in counted if want and _letter(x.get("cls")) == want or want and _letter(x.get("title")) == want]
        plain = [x for x in counted if not _letter(x.get("cls")) and not _letter(x.get("title"))]
        votes = _vote((listed or {}).get("title")) or "vote"   # plain 'Common Stock' is the class that votes
        same = [x for x in counted if (_vote(x.get("cls")) or "vote") == votes]
        big = [x for x in counted if x["n"] > 0.99 * sum(y["n"] for y in counted)]
        if len(hit) == 1:
            own = hit[0]["n"]
        elif not want and len(plain) == 1:  # 'Common Stock' beside a lettered class: the unlettered one is the listed one
            own = plain[0]["n"]
        elif listed and len(same) == 1 and any(_vote(x.get("cls")) for x in counted):
            own = same[0]["n"]
        elif listed and len(big) == 1:   # the other class is a handful of shares (Interactive Brokers: 100)
            own = big[0]["n"]
    day = max(x.get("date") or cover.get("period") or "" for x in counted) or None
    return {"own": own, "all": total, "day": day, "receipt": bool(receipt), "ratio": (receipt or {}).get("ads"),
            "classes": len([x for x in counted]) if parts else 1,
            "rows": [(x.get("sym"), x["n"]) for x in (parts or whole)]} if day else None


def _is_ratio_change(event, raw):
    """On a receipt, did this event change the receipt ratio (home-market count unchanged) or split the shares?"""
    day, k = event
    before = [o for o in raw if o[0] < day]
    after = [o for o in raw if o[0] >= day]
    if not before or not after:
        return False   # nothing to compare: the arithmetic is the same either way for counts taken before the event
    q = after[0][1] / before[-1][1]
    return abs(math.log(q)) < abs(math.log(q / k))


def _as_filed(pts, events):
    """Puts a balance-sheet or average count back in the units of its own day. A report filed after a split restates
    earlier periods, so a count dated before the split may already be in new units: it sits next to the later counts
    without the split, not with it."""
    pts = list(pts)
    for ev_day, k in reversed(events):
        ref = next((n * factor(events, d, ev_day) for d, n in pts if ev_day <= d and days(ev_day, d) <= 480), None)
        if not ref or abs(math.log(k)) < 0.2:
            continue
        pts = [(d, n / k) if d < ev_day and days(d, ev_day) <= 900 and abs(math.log(n * factor(events, d, ev_day) / k / ref)) < abs(math.log(n * factor(events, d, ev_day) / ref)) / 2
               else (d, n) for d, n in pts]
    return pts


def _settle(raw, balance, average, events):
    """Checks each cover count against the company's other counts. -> [(day, count, note)], day on or after which the
    count is in that day's units. raw / balance / average: [(day, count), ...] oldest first, one share class."""
    out = []
    for k, (day, n) in enumerate(raw):
        note = None
        near = [x for x in (_near(balance, day, 100), _near(average, day, 135)) if x]
        rest = [o for j, o in enumerate(raw) if j != k and abs(days(o[0], day)) <= 480]
        rest = sorted(rest, key=lambda o: abs(days(o[0], day)))[:2]
        others = [x[1] * factor(events, x[0], day) for x in near + rest]
        # a slipped decimal: at least two independent counts agree with each other and are a power of ten away
        votes = [_power_of_ten(x / n) for x in others]
        for m in set(votes) - {0}:
            if votes.count(m) >= 2 and votes.count(m) > len(votes) / 2:
                n, note = n * 10 ** m, f"filing shows {n:,.0f}; corrected by {'x' if m > 0 else '1/'}{10 ** abs(m):,} to match the balance sheet and earlier filings"
        # shares held by the company's own subsidiary (PG&E): the cover counts them, the balance sheet does not, every quarter
        if not note:
            b, a = _near(balance, day, 140), _near(average, day, 140)
            if b and a and n > 1.1 * b[1] and abs(a[1] / b[1] - 1) < 0.04:
                prev = next((o for o in reversed(raw[:k]) if days(o[0], day) > 60), None)
                pb = _near(balance, prev[0], 100) if prev else None
                if pb and prev[1] > 1.1 * pb[1]:
                    n, note = b[1], "balance-sheet count: the cover also counts shares the company itself holds"
        # a cover dated just before a split but filed after it can already be in new units
        for ev_day, s in events:
            if 0 < days(day, ev_day) <= 120 and abs(math.log(s)) > 0.2 and k:
                q = n / raw[k - 1][1]
                if raw[k - 1][0] < day and abs(math.log(q / s)) < abs(math.log(q)) / 3:
                    day = ev_day
        out.append((day, n, note))
    return sorted(out)


def _without_held(cover, held):
    """The cover with the company's own holding taken out of the count that includes it."""
    if not held or held.get("for") != cover.get("accn"):
        return cover
    if held.get("idle"):   # a class with votes but no share of the business
        rows = [x for x in cover["rows"] if _letter(x.get("cls")) != held["idle"]]
        if any(x.get("n") for x in rows):
            cover = dict(cover, rows=rows)
    if not held.get("n"):
        return cover
    return dict(cover, held=held["n"], rows=[dict(x, n=x["n"] - held["n"]) if x.get("n") == held["of"] else x for x in cover["rows"]])


def resolve(sym, today, covers=(), series=None, terms=None, events=(), ref=None, price=None, held=None):
    """Everything known about one ticker's share count, or a reason there is none.

    covers: parsed cover pages, oldest first. series: {cover, balance, average: [(day, count, accession)]}.
    terms: receipt terms read from the annual report. events: [[day, ratio]]. ref: (Nasdaq market cap, day, price then).
    -> {own, all: count in today's units, date, src, est, ratio, ratioSrc, splits, annual, note, points, why}"""
    series = series or {}
    covers = [_without_held(c, held) for c in covers]
    get = lambda k: [(x[0], x[1]) for x in series.get(k, [])]  # noqa: E731
    known = get("cover") or get("balance")
    there = (ref[0] / ref[2] if ref[2] else ref[0] / price if price else None) if ref and ref[0] else None   # Nasdaq's own count
    current = bool(ref) and days(ref[1], today) <= 120

    def moved(day):
        a, b = [n for d, n in known if d < day], [n for d, n in known if d >= day]
        return (a[-1] if a else None, b[0] if b else None)
    events = sorted([d, float(k)] for d, k in events if d <= today and is_split(k, *moved(d)))
    read = [(c, r) for c, r in ((c, read_cover(c, sym)) for c in covers) if r]
    last_cover = covers[-1] if covers else {}
    head = read[-1][1] if read else None
    annual = (last_cover.get("form") or "").startswith(("20-F", "40-F"))
    multi = bool(head and head["classes"] > 1)
    balance, average = get("balance"), get("average")
    # one line per count date, oldest first
    raw_all = {} if multi else dict(get("cover"))
    raw_own = dict(raw_all)
    split_cls = {}
    for _, r in read:
        raw_all[r["day"]] = r["all"]
        if r["own"]:
            raw_own[r["day"]] = r["own"]
        split_cls[r["day"]] = r
    # a yearly count dated before a split, in a report filed after it, can already be in the new units
    if raw_all and there and current:
        d = max(raw_all)
        for ev_day, k in events:
            if 0 < days(d, ev_day) <= 150:
                n = raw_all[d] / ((head or {}).get("ratio") or 1)
                was, now = abs(math.log(n * factor(events, d, today) / there)), abs(math.log(n * factor(events, ev_day, today) / there))
                if now < 0.35 and was > now + 0.5 * abs(math.log(k)):
                    raw_all[ev_day] = raw_all.pop(d)
                    if d in raw_own:
                        raw_own[ev_day] = raw_own.pop(d)
    listed = [x for x in (last_cover.get("rows") or []) if norm(x.get("sym")) == norm(sym)]
    receipt = bool(head and head["receipt"]) or any(x.get("isAds") for x in listed)
    out = {"own": None, "all": None, "date": None, "src": None, "est": False, "ratio": 1, "ratioSrc": None, "annual": annual,
           "splits": events, "note": None, "points": [], "why": None, "classes": head["rows"] if multi else None}

    # ---- receipts: what one traded unit stands for
    ratio = (head or {}).get("ratio") or next((x.get("ads") for x in (last_cover.get("rows") or []) if x.get("isAds") and x.get("ads")), None)
    src = "cover page of the latest filing" if ratio else None
    if not ratio and terms and terms.get("ads") and (receipt or annual):
        ratio, src, receipt = terms["ads"], "latest annual report", True
    implied = None
    if ref and price and raw_all:
        # a slipped decimal in the count itself is settled first, so it is not mistaken for a wrong receipt ratio
        day, n = (sorted(raw_all.items()) if multi else [(d, n) for d, n, _ in _settle(sorted(raw_all.items()), balance, average, events)])[-1]
        cap_now = ref[0] * price / ref[2] if ref[2] else ref[0]
        implied = n * factor(events, day, today) * price / cap_now if cap_now else None
    if ratio and implied and ratio != 1 and _power_of_ten(implied / ratio):   # the cover still prints the ratio from before a tenfold change
        ratio, src = round(ratio * 10 ** _power_of_ten(implied / ratio), 6), "stated ratio, moved by a factor of ten to fit Nasdaq's market cap"
        out["est"] = True
    if ratio and implied and not 0.5 < implied / ratio < 2:
        # the cover still prints an old ratio: undo the ratio changes since, newest first, until it fits Nasdaq's market cap
        k = ratio
        for _, step in reversed(events):
            k /= step
            if 0.8 < implied / k < 1.25:
                ratio, src = round(k, 6), "stated ratio, with the later ratio changes applied"
                break
    from .src_screen import nice_ratio
    if receipt or annual:
        if ratio and implied and not multi and ratio != 1 and abs(implied - 1) < 0.15 and src == "latest annual report" and not (head or {}).get("receipt"):
            ratio, src = 1, "ordinary shares are listed directly"   # the report describes receipts that are not this listing
        if not ratio and implied:
            k = nice_ratio(implied, 0.095)
            if k and (receipt or k != 1):
                ratio, src = k, "implied by Nasdaq's market cap"
                out["est"] = k != 1
        if not ratio and annual and not receipt and terms and terms.get("mentions") is not None and terms["mentions"] < 5:
            ratio, src = 1, "annual report describes no receipts"
        if not ratio and implied and abs(implied - 1) < 0.25:
            ratio, src = 1, "matches Nasdaq's market cap"
        if not ratio and (last_cover.get("form") or "").startswith("40-F"):
            ratio, src = 1, "Canadian shares trade directly"
        if not ratio:
            out["why"] = "The number of home-market shares behind each US receipt could not be confirmed."
            return out
    ratio = ratio or 1
    out["ratio"], out["ratioSrc"] = ratio, src

    # ---- put every count on today's units
    all_sorted, own_sorted = sorted(raw_all.items()), sorted(raw_own.items())
    home = [e for e in events if not (ratio != 1 or receipt) or not _is_ratio_change(e, all_sorted)]
    changes = [e for e in events if e not in home]
    balance, average = _as_filed(balance, home), _as_filed(average, home)

    def today_units(day, n):
        return n / ratio * factor(home, day, today)

    def settled(raw, checks=True):
        if multi or not checks:   # class counts are tagged one by one; the undimensioned totals are not comparable
            return [(d, n, None) for d, n in raw]
        return _settle(raw, balance, average, home)
    pts_all = [(d, today_units(d, n), note) for d, n, note in settled(all_sorted)]
    pts_own = [(d, today_units(d, n), note) for d, n, note in settled(own_sorted)]
    # a cover that counts receipts instead of home shares
    if ratio > 1 and balance and pts_all and not multi:
        d, n = all_sorted[-1]
        b = _near(balance, d, 200)
        if b and abs(n * ratio / b[1] - 1) < 0.1:
            pts_all = [(d2, v * ratio, note) for d2, v, note in pts_all]
            pts_own = [(d2, v * ratio, note) for d2, v, note in pts_own]
    limit = ANNUAL_DAYS if annual else QUARTERLY_DAYS

    def usable(p):
        return 0 <= days(p[0], today) <= limit
    est_src = None
    if not pts_all or not usable(pts_all[-1]):
        # no current cover count: the balance sheet, then the quarter's average count, both covering every class
        share = None
        if pts_own and pts_all and multi:
            share = pts_own[-1][1] / pts_all[-1][1]
        for pts, label in ((balance, "balance sheet"), (average, "average shares for the quarter")):
            hist = [(d, today_units(d, n), None) for d, n in pts]
            if hist and ref and price and hist[-1][1] > 0:   # filed in the wrong scale (thousands marked as millions)
                there = (ref[0] / ref[2] if ref[2] else ref[0] / price) / hist[-1][1]
                m = _power_of_ten(there)
                if m:
                    hist = [(d, v * 10 ** m, None) for d, v, _ in hist]
                elif not 1 / 3 < there < 3:
                    continue
            if hist and usable(hist[-1]) and hist[-1][1] > 0:
                pts_all, est_src = hist, label
                pts_own = [(d, v * share, None) for d, v, _ in hist] if share else hist
                break
        else:
            out["why"] = "No share count recent enough in SEC filings."
            old = pts_own or pts_all
            out["points"] = [(d, v, "SEC filing cover") for d, v, _ in old]
            return out
    d, v, note = pts_all[-1]
    if v < 20000 and there and there > 100 * v and not _power_of_ten(there / v):   # a trust that reports "100" (percent) units
        out["why"] = "The SEC filing gives no usable share count."
        return out
    own = pts_own[-1] if pts_own else None
    out.update(all=v, own=own[1] if own else None, date=d, src=est_src or ("balance sheet" if note and note.startswith("balance") else "SEC filing cover"),
               note=note, est=out["est"] or bool(est_src and est_src.startswith("average")))
    out["points"] = [(d2, v2, est_src or "SEC filing cover") for d2, v2, _ in pts_own]
    # quarters before the first class-level cover: the all-class history times today's class mix, marked as estimates
    if multi and pts_own and not est_src:
        first = pts_own[0]
        mix = first[1] / next((v2 for d2, v2, _ in pts_all if d2 == first[0]), v)
        for pts in (balance, average):
            older = [(d2, today_units(d2, n) * mix, "estimate from all classes") for d2, n in pts if d2 < first[0]]
            chk = _near(pts, first[0], 135)
            if older and chk and abs(today_units(*chk) / next((v2 for d2, v2, _ in pts_all if d2 == first[0]), v) - 1) < 0.1:
                out["points"] = older + out["points"]
                break
    if there and current and not est_src:
        mine = out["own"]
        if multi and mine and (held or {}).get("unpaired") and v > 1.25 * mine and abs(mine / there - 1) < 0.12:
            a = _near(average, d, 140)   # earnings are shared by the listed class alone, and Nasdaq counts it alone
            if a and abs(today_units(*a) / mine - 1) < 0.04:
                v = mine
                out.update(all=mine, note="Counts the listed class: the other class votes but has no share of the earnings")
        m = _power_of_ten(there / v)
        hist = _near(average, d, 200)
        mean = today_units(hist[0], hist[1]) if hist else None
        if m and abs(m) >= 3:   # filed in thousands or millions without saying so
            k = 10.0 ** m
            out.update(all=v * k, own=out["own"] * k if out["own"] else None, est=True, note=f"filing shows {v:,.0f}; scaled to match Nasdaq's market cap")
            out["points"] = [(a, b * k, c) if abs(b / v - 1) < 0.9 else (a, b, c) for a, b, c in out["points"]]
        elif mean and v < 0.75 * mean and abs(mean / there - 1) < 0.15:   # the cover names only the listed class
            out.update(all=mean, est=True, src="average shares for the quarter", date=hist[0],
                       note="The cover counts only the listed class; every class is taken from the quarter's average")
        elif (receipt or ratio != 1) and not 1 / 1.5 < v / there < 1.5 and days(d, today) > 0:
            # the report and Nasdaq cannot both be right and nothing says why: Nasdaq's figure, marked as an estimate
            mine = any(x.get("n") for x in listed)
            out.update(all=there, est=True, src="Nasdaq", date=ref[1], note="The filed count and receipt ratio do not fit Nasdaq's market cap",
                       own=out["own"] if mine else None, points=out["points"] if mine else [], why=None if mine else "The number of shares behind each receipt could not be confirmed.")
    out["ratioChanges"] = changes or None
    if last_cover.get("held") and not note:
        out["note"] = f"Leaves out {last_cover['held']:,.0f} shares the company itself holds, which its cover count includes"
    return out


def quarter_count(u, period, annual_ok=True):
    """This ticker's own class on a quarter's last day, in the units in force that day: (count, count date, source)."""
    pts = u.get("points") or []
    if not pts:
        return None
    limit = ANNUAL_DAYS if u.get("annual") else QUARTERLY_DAYS + 20
    before = [p for p in pts if p[0] <= period and days(p[0], period) <= limit]
    after = [p for p in pts if p[0] > period and days(period, p[0]) <= limit]
    if not before and not after:   # a filer that stopped reporting is not carried forward forever
        return None
    p = before[-1] if before else after[0]
    # the units of that quarter end: undo the splits that came later
    return p[1] / factor(u.get("splits") or [], period, u["today"]), p[0], p[2]


def explain_gap(u, price, ref, filings_after):
    """A count that disagrees with Nasdaq's market cap by over 10%, when the SEC filing list shows why: an acquisition
    or share issue completed after the count was taken (8-K items 2.01 or 3.02). Then Nasdaq's count is the current
    one, shown as an estimate until the next filing. Without such a filing the SEC count stands."""
    if not (u.get("all") and price and ref and ref[0]):
        return u
    cap = ref[0] * price / ref[2] if ref[2] else ref[0]
    there = cap / price
    if there / u["all"] - 1 <= GAP:
        return u
    hit = next((f for f in filings_after if f["date"] > u["date"] and any(i in (f.get("items") or "") for i in ("2.01", "3.02"))), None)
    if not hit or ref[1] < hit["date"]:
        return u
    return dict(u, all=there, est=True, src="Nasdaq", date=ref[1], filed=u["all"], filedDate=u["date"],
                note=f"New shares issued after the last SEC count: 8-K of {hit['date']}, item {hit['items']}")


# ---------------- applying a count to an ownership page ----------------
def _pct(n, den, d=1):
    return round(n / den * 100, d) if den and n is not None else None


def now_block(u, period):
    """The current-valuation record stored in ownership and quote files. `unit` converts shares reported for the
    quarter into today's units; `splits` lets the page compare an insider's trade price with the price of that day."""
    x = {"shares": round(u["all"]) if u.get("all") else None, "own": round(u["own"]) if u.get("own") else None, "date": u.get("date"),
         "src": u.get("src"), "est": bool(u.get("est")), "ratio": u.get("ratio") or 1, "ratioSrc": u.get("ratioSrc"),
         "annual": bool(u.get("annual")), "unit": round(factor(u.get("splits") or [], period, u["today"]), 8) if period else 1,
         "splits": [s for s in (u.get("splits") or []) if days(s[0], u["today"]) <= 800], "note": u.get("note"), "why": u.get("why")}
    return {k: v for k, v in x.items() if v is not None and v != []}


def rebase(own, u):
    """Recomputes every percentage in one ownership file from the holdings managers filed and the settled counts.
    Holdings are never changed. A quarter without a trustworthy count shows no percentage."""
    o = dict(own)
    trend, L = [dict(t) for t in o.get("trend") or []], o.get("period")
    if not trend or not L:
        return o
    held_back = None
    for t in trend:
        q = quarter_count(u, t["p"])
        t["so"], t["inst"] = (round(q[0]), _pct(t.get("shares"), q[0])) if q else (None, None)
        if (t["inst"] or 0) > TOO_HIGH:
            held_back = t["p"] if t["p"] == L else held_back
            t["so"], t["inst"] = None, None
    # quarters before a listing, or filed under an earlier security number: next to nothing held, then a full holder
    # base one quarter later. That is missing data, not 0% ownership.
    gap = max((i for i, (a, b) in enumerate(zip(trend, trend[1:])) if a["inst"] is not None and (b["inst"] or 0) >= 5 and a["inst"] < 0.1 * b["inst"]), default=-1)
    for t in trend[:gap + 1]:
        t["so"], t["inst"] = None, None
    q = quarter_count(u, L) if trend[-1]["so"] else None
    so = trend[-1]["so"]
    o["trend"], o["so"] = trend, so
    o["soAsOf"], o["soSrc"] = (q[1], q[2]) if q else (None, None)
    whole = None
    if so and u.get("own") and u.get("all") and u["all"] > 1.005 * u["own"]:
        whole = round(so * u["all"] / u["own"])
    o["soTotal"] = whole
    o["soNote"] = ("Reported holdings add up to more than " + str(TOO_HIGH) + "% of the filed share count, so no percentage is shown." if held_back
                   else None if so else u.get("why") or "No share count for this quarter in SEC filings.")
    at = {t["p"]: t["so"] for t in trend}
    t = dict(o.get("tiles") or {})
    last, prev = trend[-1]["inst"], trend[-2]["inst"] if len(trend) > 1 else None
    t["inst"], t["instChg"] = last, round(last - prev, 1) if last is not None and prev is not None else None
    for key in ("top", "top25"):
        if o.get(key):
            o[key] = [dict(h, pct=_pct(h.get("sh"), so, 2)) for h in o[key]]
    biggest = o.get("top25") or o.get("top") or []
    t["top10"] = _pct(sum(h["sh"] for h in biggest[:10]), so)
    if "top25" in t:
        t["top25"] = _pct(sum(h["sh"] for h in biggest[:25]), so)
    old_so = own.get("so")
    k = old_so / so if old_so and so else None
    if o.get("passive"):
        p = dict(o["passive"])
        p["trend"] = [dict(x, pct=_pct(x.get("sh"), at.get(x["p"]))) for x in p.get("trend") or []]
        p["families"] = [dict(x, pct=_pct(x.get("sh"), so, 2)) for x in p.get("families") or []]
        p["netPct"] = _pct(p.get("net"), so, 2)
        o["passive"] = p
        ix = p["trend"][-1]["sh"] if p["trend"] and p["trend"][-1]["p"] == L else None
        t["passive"] = _pct(ix, so) if ix is not None else None
    elif t.get("passive") is not None:
        t["passive"] = round(t["passive"] * k, 1) if k else None
    o["mix"] = {"Index": t.get("passive"), "Active / other": round(last - t["passive"], 1) if last is not None and t.get("passive") is not None else None}
    if o.get("styleMix"):
        o["styleMix"] = [dict(m, pct=round(m["pct"] * k, 1)) for m in o["styleMix"]] if k else []
    txt = (o.get("read") or "").split(" Index funds hold ")[0]
    o["read"] = txt + (f" Index funds hold {t['passive']:.1f}% of shares outstanding." if txt and t.get("passive") is not None else "")
    o["tiles"] = t
    o["now"] = now_block(u, L)
    return o
