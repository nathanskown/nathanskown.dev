"""Known-answer tests for the share counts behind every market cap and ownership percentage. No network.

    python3 tools/test_shares.py

Every company here is made up and the right answer is worked out by hand in the comment beside it."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from pipeline import jobs, share_counts, share_facts as sf, share_units as su  # noqa: E402

TODAY = "2026-12-22"
QUARTERS = ["2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"]


def check(ok, what):
    if not ok:
        raise AssertionError(what)


def near(a, b, tol=0.002):
    return a is not None and b is not None and abs(a / b - 1) <= tol


def cover(rows, form="10-Q", period="2026-09-30"):
    return {"form": form, "period": period, "accn": period, "rows": rows}


def one(n, day="2026-10-28", sym="TEST", **kw):
    return {"cls": "", "sym": sym, "title": "Common Stock", "n": n, "date": day, **kw}


def owned(held, period="2026-09-30"):
    """An ownership page as the 13F build leaves it: {quarter: shares held}, one holder with a tenth of the last quarter."""
    last = held[period]
    return {"sym": "TEST", "period": period, "so": None, "read": "Institutions added to TEST. Index funds hold 9.9% of shares outstanding.",
            "tiles": {"inst": None, "instChg": None, "passive": 1.0, "top10": None}, "trend": [{"p": p, "shares": v, "so": None, "inst": None} for p, v in held.items()],
            "top": [{"n": "Holder", "sh": last / 10, "pct": None}], "top25": [{"n": "Holder", "sh": last / 10, "pct": None}],
            "passive": {"trend": [{"p": p, "sh": v / 5, "pct": None} for p, v in held.items()], "families": [], "net": 0}}


def test_words():
    for text, want in (("American Depositary Shares, each representing eight Ordinary Shares", 8), ("ADSs, each representing ten (10) Series B shares", 10),
                       ("American Depositary Shares, each representing 1/5 of one ordinary share", .2), ("each ADS represents one-half of one Class A ordinary share", .5),
                       ("American Depositary Shares, each representing four 25p ordinary shares", 4), ("Common Stock, par value $0.01", None),
                       ("American depositary shares (every three ADSs represent two Class A ordinary shares)", 2 / 3),
                       ("American Depositary Shares, each three representing one Class A common share", 1 / 3),
                       ("American Depositary Shares, or ADSs, each twenty (20) ADSsrepresenting one (1) Common Share", .05),
                       ("American depositary shares (two American depositary shares representing three Class A ordinary share)", 1.5)):
        check(near(sf.receipt_terms(text) or 0, want, 1e-4) if want else sf.receipt_terms(text) is None, f"receipt terms: {text} -> {sf.receipt_terms(text)}")


def test_receipt():
    """5,000M home shares, 1 receipt = 5: 1,000M receipts. At $200 that is $200B; managers' 147M receipts are 14.7%."""
    c = cover([one(5e9, "2025-12-31"), {"cls": "Adr", "sym": "TEST", "title": "American Depositary Shares", "ads": 5, "isAds": True}], "20-F", "2025-12-31")
    c["rows"][0]["sym"] = None
    u = dict(su.resolve("TEST", TODAY, [c]), today=TODAY)
    check(near(u["all"], 1e9) and u["ratio"] == 5, f"receipt count {u['all']}")
    o = su.rebase(owned({"2026-06-30": 145e6, "2026-09-30": 147e6}), u)
    check([t["inst"] for t in o["trend"]] == [14.5, 14.7] and o["tiles"]["inst"] == 14.7, "the ratio applies to every quarter")
    check(o["top"][0]["pct"] == 1.47 and o["tiles"]["passive"] == 2.9, "holder and index-fund shares use the same count")
    # nothing states the ratio and nothing can confirm it: blank, never a guess
    c2 = cover([one(5e9, "2025-12-31"), {"cls": "Adr", "sym": "TEST", "title": "American Depositary Shares", "isAds": True}], "20-F", "2025-12-31")
    u2 = su.resolve("TEST", TODAY, [c2])
    check(u2["all"] is None and u2["why"], "an unconfirmed receipt ratio leaves the count blank")
    u3 = su.resolve("TEST", TODAY, [c2], ref=(200e9, TODAY, 200), price=200)
    check(u3["ratio"] == 5 and u3["est"] and "Nasdaq" in u3["ratioSrc"], "a ratio read off Nasdaq's market cap says so")


def test_receipt_ratio_change():
    """The receipt went from 1 to 20 home shares on 11 Apr 2025 (a 1:20 'split' on Yahoo). The home count stays 400M:
    400M receipts before, 20M after. 40M receipts held in March 2025 and 2M in September 2026 are both 10%."""
    rows = [one(400e6, "2026-10-28"), {"cls": "Adr", "sym": "TEST", "title": "ADS", "ads": 20, "isAds": True}]
    rows[0]["sym"] = None
    ser = {"cover": [("2025-02-20", 400e6, "a"), ("2025-07-25", 400e6, "b"), ("2026-10-28", 400e6, "c")]}
    u = dict(su.resolve("TEST", TODAY, [cover(rows)], ser, events=[["2025-04-11", .05]]), today=TODAY)
    check(near(u["all"], 20e6), f"receipts today {u['all']}")
    o = su.rebase(owned({"2025-03-31": 40e6, "2026-09-30": 2e6}), u)
    check([t["inst"] for t in o["trend"]] == [10.0, 10.0] and near(o["trend"][0]["so"], 400e6), f"a receipt-ratio change does not move ownership {o['trend']}")


def test_reverse_split_after_quarter():
    """120M shares in August, 60M held on 30 Sep (50%), then 1:40 on 9 Nov. Ownership stays 50%; today's count is 3M."""
    u = dict(su.resolve("TEST", TODAY, [cover([one(120e6, "2026-08-21")])], events=[["2026-11-09", 1 / 40]]), today=TODAY)
    check(near(u["all"], 3e6), "today's count is after the split")
    o = su.rebase(owned({"2026-06-30": 60e6, "2026-09-30": 60e6}), u)
    check(o["tiles"]["inst"] == 50.0 and near(o["so"], 120e6), "the quarter keeps its own units")
    check(near(o["now"]["unit"], 1 / 40), "the page is told how to turn quarter-end shares into today's units")


def test_split_between_quarters():
    """2:1 on 11 Aug 2026. 100M shares and 40M held in June, 200M and 80M in September: 40% both times."""
    ser = {"cover": [("2026-07-28", 100e6, "a"), ("2026-10-28", 200e6, "b")]}
    u = dict(su.resolve("TEST", TODAY, [cover([one(200e6)])], ser, events=[["2026-08-11", 2.0]]), today=TODAY)
    o = su.rebase(owned({"2026-06-30": 40e6, "2026-09-30": 80e6}), u)
    check([t["inst"] for t in o["trend"]] == [40.0, 40.0], f"split between quarters {[t['inst'] for t in o['trend']]}")
    check([round(t["so"] / 1e6) for t in o["trend"]] == [100, 200], "each quarter's count is in its own units")


def test_forward_split_after_count():
    """142M shares on 26 Oct, 8:1 on 20 Nov: 1,136M today."""
    u = su.resolve("TEST", TODAY, [cover([one(142e6, "2026-10-26")])], events=[["2026-11-20", 8.0]])
    check(near(u["all"], 1136e6), "forward split after the count")
    # a spin-off listed as a 1.118:1 'split' leaves the count alone
    u = su.resolve("TEST", TODAY, [cover([one(142e6, "2026-10-26")])], events=[["2026-11-20", 1.118]])
    check(near(u["all"], 142e6), "a spin-off is not a split")


def test_stale_count():
    """The only cover count is from 2015. The September average (all classes) is current: used, and called an estimate."""
    ser = {"cover": [("2015-07-17", 855e6, "a")], "average": [("2026-08-31", 1483e6, "b")]}
    u = su.resolve("TEST", TODAY, [], ser)
    check(near(u["all"], 1483e6) and u["est"], "a stale cover gives way to a current average, marked as an estimate")
    u = su.resolve("TEST", TODAY, [], {"cover": [("2015-07-17", 855e6, "a")]})
    check(u["all"] is None and u["why"], "a stale count alone is never used")
    # yearly filers get 15 months, quarterly filers about six
    old = [one(1e9, "2025-12-31")]
    check(su.resolve("TEST", TODAY, [cover(old, "40-F", "2025-12-31")])["all"] == 1e9, "a yearly filer's count lasts until the next report")
    check(su.resolve("TEST", TODAY, [cover(old, "10-K", "2025-12-31")])["all"] is None, "a quarterly filer's does not")


def test_tenfold_error():
    """The cover says 1,858M; the balance sheet says 18,580M and last year's cover 18,474M. 8 per receipt: 2,322M."""
    c = cover([one(1.858e9, "2026-03-31"), {"cls": "Adr", "sym": "TEST", "title": "ADS", "ads": 8, "isAds": True}], "20-F", "2026-03-31")
    c["rows"][0]["sym"] = None
    ser = {"cover": [("2025-03-31", 18.474e9, "a"), ("2026-03-31", 1.858e9, "b")], "balance": [("2026-03-31", 18.58e9, "b")], "average": [("2026-03-31", 18.57e9, "b")]}
    u = dict(su.resolve("TEST", TODAY, [c], ser), today=TODAY)
    check(near(u["all"], 18.58e9 / 8) and "corrected" in u["note"], f"tenfold error {u['all']}")
    o = su.rebase(owned({"2025-12-31": 230e6, "2026-09-30": 232e6}), u)
    check(all(abs(t["inst"] - 10) < 0.2 for t in o["trend"]), "history does not jump tenfold")
    # one disagreeing count is not enough to overrule a filing
    u = su.resolve("TEST", TODAY, [cover([one(90e6)])], {"average": [("2026-09-30", 90e9, "x")]})
    check(near(u["all"], 90e6), "a slip in the average count does not change the cover count")


def test_share_classes():
    """Class A 281M (unlisted), Class B 1,204M (listed as TEST). Market cap uses 1,485M, ownership 1,204M."""
    c = cover([{"cls": "", "sym": "TEST", "title": "Class B Common Stock"}, {"cls": "CommonClassAMember", "n": 281e6, "date": "2026-09-28"},
               {"cls": "CommonClassBMember", "n": 1204e6, "date": "2026-09-28"}])
    u = dict(su.resolve("TEST", TODAY, [c]), today=TODAY)
    check(near(u["all"], 1485e6) and near(u["own"], 1204e6), f"classes {u['all']} {u['own']}")
    o = su.rebase(owned({"2026-06-30": 602e6, "2026-09-30": 602e6}), u)
    check(o["tiles"]["inst"] == 50.0 and near(o["soTotal"], 1485e6), "ownership divides by the class managers hold")
    # two listed classes with their own symbols
    c = cover([{"cls": "CommonClassAMember", "sym": "TSTA", "title": "Class A", "n": 200e6, "date": "2026-10-28"}, {"cls": "CommonClassBMember", "sym": "TSTB", "title": "Class B", "n": 220e6, "date": "2026-10-28"}])
    a, b = su.resolve("TSTA", TODAY, [c]), su.resolve("TSTB", TODAY, [c])
    check((a["own"], b["own"], a["all"], b["all"]) == (200e6, 220e6, 420e6, 420e6), "each ticker gets its own class")


def test_company_held_shares():
    """The cover counts 478M shares a subsidiary holds, every quarter; the balance sheet and average do not."""
    ser = {"cover": [("2026-04-20", 2676e6, "a"), ("2026-07-15", 2680e6, "b")], "balance": [("2026-03-31", 2199e6, "a"), ("2026-06-30", 2202e6, "b")],
           "average": [("2026-03-31", 2198e6, "a"), ("2026-06-30", 2202e6, "b")]}
    check(near(su.resolve("TEST", TODAY, [cover([one(2680e6, "2026-07-15")], period="2026-06-30")], ser)["all"], 2202e6), "shares the company itself holds are left out")
    # a jump in the newest quarter only is a real share issue
    ser["cover"][0] = ("2026-04-20", 2199e6, "a")
    check(near(su.resolve("TEST", TODAY, [cover([one(2680e6, "2026-07-15")], period="2026-06-30")], ser)["all"], 2680e6), "a new share issue is kept")


def test_acquisition_after_count():
    """333M shares on 29 Oct. An 8-K item 2.01 on 2 Nov closes an acquisition. Nasdaq: $62B at $101 = 614M."""
    u = su.resolve("TEST", TODAY, [cover([one(333e6, "2026-10-29")])])
    ref = (62e9, TODAY, 101.0)
    got = su.explain_gap(u, 101.0, ref, [{"date": "2026-11-02", "items": "2.01,9.01"}])
    check(near(got["all"], 62e9 / 101) and got["est"] and got["src"] == "Nasdaq", "acquisition shares are counted, as an estimate")
    check(su.explain_gap(u, 101.0, ref, [])["all"] == u["all"], "without a filing that explains it, the SEC count stands")
    check(su.explain_gap(u, 101.0, ref, [{"date": "2026-10-01", "items": "2.01"}])["all"] == u["all"], "an acquisition before the count is already in it")
    check(near(su.rebase(owned({"2026-06-30": 200e6, "2026-09-30": 200e6}), dict(got, today=TODAY))["so"], 333e6), "the quarter-end percentage keeps the count of that quarter")


def test_too_high():
    """Holdings of 150M on a 100M count: the count is wrong, so nothing is shown."""
    u = dict(su.resolve("TEST", TODAY, [cover([one(100e6)])]), today=TODAY)
    o = su.rebase(owned({"2026-06-30": 90e6, "2026-09-30": 150e6}), u)
    check(o["tiles"]["inst"] is None and o["so"] is None and "more than" in o["soNote"], "an impossible percentage is held back")
    check(o["trend"][0]["inst"] == 90.0, "the good quarter stays")
    o = su.rebase(owned({"2026-06-30": 90e6, "2026-09-30": 106e6}), u)
    check(o["tiles"]["inst"] == 106.0, "just over 100% (shares on loan) is shown as reported")


def test_not_in_screener():
    """A fund that is not in the Screener still gets its percentage from its own SEC count, and a ticker with no
    evidence at all keeps its page without one."""
    state = {"covers": {"1": [cover([one(262.6e6, "2026-07-24", "FUND")])]}, "splits": {}, "terms": {}}
    units = share_counts.units_for({"FUND": 1, "NONE": 2}, refs={}, prices={}, today=TODAY, evidence=(state, {"cover": {}, "balance": {}, "average": {}}))
    o = su.rebase(owned({"2026-06-30": 220e6, "2026-09-30": 226.9e6}), units["FUND"])
    check(o["tiles"]["inst"] == 86.4, f"fund ownership {o['tiles']['inst']}")
    o = su.rebase(owned({"2026-06-30": 1e6, "2026-09-30": 1e6}), units["NONE"])
    check(o["tiles"]["inst"] is None and o["soNote"] and o["trend"][-1]["shares"] == 1e6, "holdings stay when there is no count")


def test_outage_keeps_the_page():
    """The SEC's bulk files fail one night: a page that already has both quarters keeps them, and gets its update once they load."""
    full = dict(su.resolve("TEST", TODAY, [cover([one(100e6)])], {"balance": [("2026-06-30", 100e6), ("2026-09-30", 100e6)], "cover": [("2026-07-28", 100e6)]}), today=TODAY)
    page = su.rebase(owned({"2025-06-30": 30e6, "2026-06-30": 40e6, "2026-09-30": 41e6}), full)
    files, put = {"ownership/TEST.json": page}, []
    real = share_counts.read, share_counts.write
    share_counts.read, share_counts.write = (lambda n, d=None: files.get(n, d)), (lambda n, x: put.append(n))
    try:
        poor = dict(su.resolve("TEST", TODAY, []), today=TODAY)
        share_counts.refresh_pages({"TEST": dict(poor, incomplete=True)})
        check(not put and page["tiles"]["inst"] == 41.0, "an outage does not touch the page")
        share_counts.refresh_pages({"TEST": dict(poor, incomplete=False)})
        check(put == ["ownership/TEST.json"], "a real loss of the count does")
    finally:
        share_counts.read, share_counts.write = real


def test_rebase_is_stable():
    u = dict(su.resolve("TEST", TODAY, [cover([one(100e6)])]), today=TODAY)
    once = su.rebase(owned({"2026-06-30": 40e6, "2026-09-30": 41e6}), u)
    check(su.rebase(once, u) == once, "running it again changes nothing")


def test_lines_that_are_not_shares():
    """150M common beside $225M of listed notes: 150M shares. 64M ordinary shares also listed as receipts: 64M, not 128M."""
    c = cover([one(150e6), {"cls": "NotesDue2047Member", "sym": "TESTB", "title": "5.20% Senior Notes due 2047", "n": 225e6, "date": "2026-10-28"}])
    c["rows"][0]["cls"] = "CommonStockMember"
    check(near(su.resolve("TEST", TODAY, [c])["all"], 150e6), "notes are not shares")
    c = cover([{"cls": "AdrMember", "sym": "TEST", "title": "", "n": 64e6, "date": "2025-12-31", "ads": .1, "isAds": True},
               {"cls": "OrdinarySharesMember", "title": "", "n": 64e6, "date": "2025-12-31"}], "20-F", "2025-12-31")
    check(near(su.resolve("TEST", TODAY, [c])["all"], 640e6), "receipts are not extra shares")


def test_yearly_count_already_split():
    """39M shares 'as of December 31' in a report filed after a 2:1 split in March, and Nasdaq also has 39M: 39M, not 78M."""
    c = cover([one(39e6, "2025-12-31")], "20-F", "2025-12-31")
    ev, terms = [["2026-03-04", 2.0]], {"ads": None, "mentions": 0}
    u = su.resolve("TEST", TODAY, [c], terms=terms, events=ev, ref=(390e6, "2026-11-10", 10.0), price=10.0)
    check(near(u["all"], 39e6) and u["ratio"] == 1 and not u["est"], f"already split {u}")
    u = su.resolve("TEST", TODAY, [c], terms=terms, events=ev, ref=(780e6, "2026-11-10", 10.0), price=10.0)
    check(near(u["all"], 78e6), f"not yet split {u['all']}")


def test_class_without_a_stake():
    """Class B votes but owns nothing: 498M. When it is paired with partnership units it does own a part: 891M."""
    c = cover([dict(one(498e6), cls="CommonClassAMember"), {"cls": "CommonClassBMember", "title": "", "n": 393e6, "date": "2026-10-28"}])
    text = "Shares of Class B common stock have ten votes per share and have no economic rights."
    check(sf.idle_class(text) == "B" and sf.idle_class(text + " Each LLC unit may be exchanged; LLC units; OpCo units; LLC interests; LLC units.") is None, "reading the filing")
    check(near(su.resolve("TEST", TODAY, [c], held={"for": c["accn"], "n": None, "of": 498e6, "idle": "B"})["all"], 498e6), "votes only")
    check(near(su.resolve("TEST", TODAY, [c])["all"], 891e6), "both classes")
    # the filing never says so, but it mentions no partnership units, and both the earnings average and Nasdaq count A alone
    ser, ref, h = {"average": [("2026-09-30", 497e6, "a")]}, (4965e6, "2026-11-10", 10.0), {"for": c["accn"], "n": None, "of": 498e6, "unpaired": True}
    check(near(su.resolve("TEST", TODAY, [c], ser, ref=ref, price=10.0, held=h)["all"], 498e6), "three witnesses")
    check(near(su.resolve("TEST", TODAY, [c], ser, ref=ref, price=10.0, held=dict(h, unpaired=False))["all"], 891e6), "with units it counts")


def test_cover_names_one_class():
    """The cover counts 250M Class A only; the quarter's average (850M) and Nasdaq (860M) agree on the whole company."""
    ser = {"average": [("2026-09-30", 850e6, "a")]}
    u = su.resolve("TEST", TODAY, [cover([one(250e6)])], ser, ref=(8600e6, "2026-11-10", 10.0), price=10.0)
    check(near(u["all"], 850e6) and near(u["own"], 250e6) and u["est"], f"one class {u['all']}")
    # Nasdaq alone is not enough
    check(near(su.resolve("TEST", TODAY, [cover([one(250e6)])], ref=(8600e6, "2026-11-10", 10.0), price=10.0)["all"], 250e6), "one witness")


def test_receipt_conflict():
    """5,800M receipts by the filing, 1,570M by Nasdaq, and nothing explains it: Nasdaq's, as an estimate, and no ownership %."""
    c = cover([one(58e9, "2025-12-31", sym=None), {"cls": "Adr", "sym": "TEST", "title": "", "ads": 10, "isAds": True}], "20-F", "2025-12-31")
    u = su.resolve("TEST", TODAY, [c], ref=(15.7e9, "2026-11-10", 10.0), price=10.0)
    check(near(u["all"], 1570e6) and u["est"] and u["own"] is None and not u["points"] and u["src"] == "Nasdaq", f"conflict {u['all']}")
    # exactly ten times off: the ratio printed on the cover is from before a tenfold change (2 -> 0.2)
    c["rows"][1]["ads"] = 2
    u = su.resolve("TEST", TODAY, [c], ref=(2.9e12, "2026-11-10", 10.0), price=10.0)
    check(u["ratio"] == .2 and near(u["all"], 290e9) and u["est"], f"tenfold ratio {u['ratio']}")


def test_outdated_ratio_on_the_cover():
    """The cover still says 4 per receipt, but 2-for-5 and 1-for-10 ratio changes made it 100: 1,600M / 100 = 16M receipts."""
    c = cover([one(1600e6, "2025-12-31", sym=None), {"cls": "Ads", "sym": "TEST", "title": "", "ads": 4, "isAds": True}], "20-F", "2025-12-31")
    ev = [["2024-10-09", 0.4], ["2025-09-17", 0.1]]
    u = su.resolve("TEST", TODAY, [c], events=ev, ref=(30e6, "2026-11-03", 2.0), price=1.5)
    check(near(u["all"], 16e6) and u["ratio"] == 100, f"outdated ratio {u['all']} {u['ratio']}")
    # without those changes nothing explains the difference: the filed ratio stands
    check(su.resolve("TEST", TODAY, [c], ref=(30e6, "2026-11-03", 2.0), price=1.5)["ratio"] == 4, "no unexplained ratio")


def test_tenfold_count_of_a_receipt():
    """The cover says 1,858M home shares; earlier covers say 18,474M and 18,900M. 8 per receipt: 2,322M receipts, which
    Nasdaq's cap confirms. The count is corrected and the ratio left at 8, not the other way round."""
    c = cover([one(1858e6, "2026-03-31", sym=None), {"cls": "Ads", "sym": "TEST", "title": "", "ads": 8, "isAds": True}], "20-F", "2026-03-31")
    ser = {"cover": [("2025-03-31", 18474e6, "a")], "balance": [("2026-03-31", 18580e6, "b"), ("2025-03-31", 18900e6, "a")]}
    u = su.resolve("TEST", TODAY, [c], ser, ref=(24.2e9, "2026-11-19", 10.0), price=10.0)
    check(u["ratio"] == 8 and near(u["all"], 18580e6 / 8), f"tenfold count {u['all']} {u['ratio']}")


def test_ticker_named_on_one_line_counted_on_another():
    """The cover names the ticker on a line without a count. The counted class it means is found by its name."""
    def own(title, *rows):
        c = cover([{"cls": "", "sym": "TEST", "title": title}] + [{"cls": k, "title": "", "n": n, "date": "2026-10-28"} for k, n in rows])
        r = su.read_cover(c, "TEST")
        return r["own"], r["all"]
    check(own("Common Stock", ("CommonClassAMember", 453e6), ("CommonClassBMember", 100)) == (453e6, 453e6 + 100), "a class of 100 shares")
    check(own("Voting Common Shares", ("VotingCommonStockMember", 189e6), ("NonvotingCommonStockMember", 41e6)) == (189e6, 230e6), "voting")
    check(own("Class A Nonvoting Common Stock", ("NonvotingCommonStockMember", 45e6), ("CommonClassBMember", 2e6)) == (45e6, 47e6), "non-voting")
    check(own("Common Stock", ("CommonStockMember", 190e6), ("PrefundedWarrantMember", 15e6)) == (190e6, 190e6), "warrants are not shares")
    check(own("Common Units", ("CommonUnitsMember", 212e6), ("PreferredUnitsMember", 15e6)) == (212e6, 212e6), "preferred units")
    c = cover([{"cls": "", "sym": "TEST", "title": "American Depositary Shares", "ads": 20, "isAds": True},
               {"cls": "OrdinarySharesMember", "title": "", "n": 421e6, "date": "2026-10-28"},
               {"cls": "AmericanDepositaryShareMember", "title": "", "n": 20.6e6, "date": "2026-10-28"}])
    check(su.read_cover(c, "TEST")["all"] == 421e6, "receipts counted on their own line")


def test_average_restated_after_a_split():
    """4:1 split on 2025-06-18. The March average comes from a later report, already restated to 436M; the September
    2024 one was filed before it, 108M. Both are 1/4 of today's units on their own day: ownership does not jump."""
    ev = [("2025-06-18", 4.0)]
    got = su._as_filed([("2024-09-30", 108e6), ("2025-03-31", 436e6), ("2025-06-30", 438e6), ("2025-09-30", 444e6)], ev)
    check([round(n / 1e6) for _, n in got] == [108, 109, 438, 444], f"restated {got}")
    check(su._as_filed([("2025-03-31", 436e6), ("2025-06-30", 1744e6)], ev)[0][1] == 436e6, "a count in its own units stays")
    c = cover([dict(one(453e6), cls="CommonClassAMember"), {"cls": "CommonClassBMember", "title": "", "n": 100, "date": "2026-10-28"}])
    ser = {"average": [("2025-03-31", 436e6, "a"), ("2025-06-30", 438e6, "a"), ("2026-09-30", 452e6, "a")]}
    u = su.resolve("TEST", TODAY, [c], ser, events=[["2025-06-18", 4.0]])
    check(near(su.quarter_count(dict(u, today=TODAY), "2025-03-31")[0], 109e6), f"March quarter in its own units {su.quarter_count(dict(u, today=TODAY), '2025-03-31')}")


def test_quarters_without_holders_are_blank():
    """Holdings filed under an old security number: 0.0% then 77%. The earlier quarters are missing, not zero."""
    own = {"period": "2026-09-30", "trend": [{"p": "2026-03-31", "shares": 0, "holders": 0}, {"p": "2026-06-30", "shares": 1e5, "holders": 2},
                                              {"p": "2026-09-30", "shares": 77e6, "holders": 900}]}
    u = su.resolve("TEST", TODAY, [cover([one(100e6)])], {"balance": [("2026-03-31", 100e6), ("2026-06-30", 100e6), ("2026-09-30", 100e6)]})
    o = su.rebase(own, dict(u, today=TODAY))
    check([t["inst"] for t in o["trend"]] == [None, None, 77.0] and o["tiles"]["instChg"] is None, f"blank quarters {[t['inst'] for t in o['trend']]}")


def test_new_security_number_is_linked():
    """1:10 reverse split gives a new number. The old one held 1,000M across 300 holders, the new one 98M across 310."""
    import pandas as pd
    from pipeline import own13f as f
    P = ["2026-03-31", "2026-06-30", "2026-09-30"]
    rows = [(P[0], "OLD", 310, 1010e6), (P[1], "OLD", 300, 1000e6), (P[2], "OLD", 4, 1e6), (P[2], "NEW", 310, 98e6),
            (P[0], "BOND", 300, 1000e6), (P[1], "BOND", 300, 1000e6), (P[2], "BOND", 300, 1000e6)]
    agg = pd.DataFrame(rows, columns=["period", "cusip", "holders", "shares"])
    names, units = {"OLD": "ACME CORP", "NEW": "ACME HLDGS INC", "BOND": "ACME CORP"}, {"TEST": {"splits": [["2026-08-01", 0.1]]}}
    check(f.renumbered(agg, {"TEST": "NEW"}, names, units, P) == {"OLD": "NEW"}, "linked")
    check(f.renumbered(agg, {"TEST": "NEW"}, names, {}, P) == {}, "shares must line up")
    check(f.renumbered(agg, {"TEST": "NEW"}, dict(names, OLD="OTHER CO"), units, P) == {}, "same issuer only")
    check(f.renumbered(agg, {"TEST": "NEW", "TWO": "OLD"}, names, units, P) == {}, "another ticker's number is never taken")


def test_controlling_holder_is_kept():
    """A sponsor with 55% in both quarters is real. 60% out of nowhere, or more than the whole company, is a typing error."""
    from pipeline import own13f as f
    cur, prv = f.drop_misfiled({1: 55e6, 2: 5e6, 3: 60e6, 4: 400e6}, {1: 56e6, 2: 5e6, 3: 6e4, 4: 390e6}, 100e6)
    check(set(cur) == {1, 2} and set(prv) == {1, 2, 3}, f"kept {set(cur)} {set(prv)}")


def test_ticker_follows_its_holders_to_a_new_number():
    """Config names the old number, but 4,300 holders now report the new one and 12 the old one."""
    from pipeline import own13f as f
    for order in (["OLD", "NEW"], ["NEW", "OLD"]):
        check(f.main_number({c: "TEST" for c in order}, {"OLD": 12, "NEW": 4300}, {"OLD": "TEST"}) == {"TEST": "NEW"}, "moved")
        check(f.main_number({c: "TEST" for c in order}, {"OLD": 900, "NEW": 1200}, {"OLD": "TEST"}) == {"TEST": "OLD"}, "config preferred")


def test_warrants_and_notes_have_no_share_count():
    """A warrant or a bank's exchange-traded note is not the company: no market cap and no ownership %."""
    from pipeline import share_counts as sc
    c = cover([one(700e6), {"cls": "FangMember", "sym": "NOTE", "title": "FANG+ ETNs"}])
    state = {"covers": {"1": [c]}, "splits": {}, "terms": {}, "refs": {}, "px": {}}
    u = sc.units_for({"TEST": 1, "TESTW": 1, "NOTE": 1, "TEST-B": 1}, today=TODAY, evidence=(state, {"cover": {}, "balance": {}, "average": {}}))
    check(near(u["TEST"]["all"], 700e6) and near(u["TEST-B"]["all"], 700e6), "the company keeps its count")
    check(u["TESTW"]["all"] is None and u["TESTW"]["own"] is None and u["NOTE"]["all"] is None, "warrant and note")


def test_total_line_is_not_a_class():
    """Common 154.4M + exchangeable units 7.6M = 162.0M, and the cover also prints the 162.0M total: 162.0M, not 324M."""
    c = cover([one(154.4e6), {"cls": "ExchangeableUnitsMember", "title": "", "n": 7.6e6, "date": "2026-10-28"},
               {"cls": "FullyDilutedSharesMember", "title": "", "n": 162.0e6, "date": "2026-10-28"}])
    c["rows"][0]["cls"] = "CommonStockMember"
    u = su.resolve("TEST", TODAY, [c])
    check(near(u["all"], 162.0e6) and near(u["own"], 154.4e6), f"total line {u['all']} {u['own']}")
    # two real classes of the same size are still two classes
    c2 = cover([dict(one(50e6), cls="CommonClassAMember"), {"cls": "CommonClassBMember", "title": "", "n": 50e6, "date": "2026-10-28"}])
    check(near(su.resolve("TEST", TODAY, [c2])["all"], 100e6), "equal classes")


def test_shares_the_company_holds():
    """The cover says 670M, of which the company holds 80M: 590M are in other hands."""
    text = "The number of Class A shares outstanding as of December 3, 2026 was 670,000,000 (which number includes 80,000,000 issued shares held by the registrant)."
    check(sf.held_by_company(text, 670e6) == 80000000, "the sentence is read")
    check(sf.held_by_company(text.replace("held by the registrant", "sold in the offering"), 670e6) is None, "other sentences are not")
    c = cover([one(670e6)])
    u = su.resolve("TEST", TODAY, [c], held={"for": c["accn"], "n": 80e6, "of": 670e6})
    check(near(u["all"], 590e6) and "holds" in u["note"], f"company-held {u['all']}")
    check(near(su.resolve("TEST", TODAY, [c], held={"for": "an older filing", "n": 80e6, "of": 670e6})["all"], 670e6), "only for the filing it was read from")


def test_average_in_the_wrong_scale():
    """No cover count; the quarter's average was filed as 83,500M where Nasdaq's cap says 84M: 83.5M, an estimate."""
    ser = {"average": [("2026-06-30", 83.2e9, "a"), ("2026-09-30", 83.5e9, "b")]}
    u = su.resolve("TEST", TODAY, [], ser, ref=(840e6, "2026-11-09", 10.0), price=10.0)
    check(near(u["all"], 83.5e6) and u["est"], f"scale {u['all']}")
    # fifty times off is no slipped decimal: blank
    check(su.resolve("TEST", TODAY, [], ser, ref=(16700e6, "2026-11-09", 10.0), price=10.0)["all"] is None, "an average that fits nothing is not used")


def test_cover_page():
    """SEC's rendered cover: two classes under their own headings, a scale in the title, and a co-registrant to skip."""
    def row(tag, val, cls="ro"):
        return f'<tr class="{cls}"><td class="pl"><a onclick="Show.showAR( this, \'defref_{tag}\', window );">x</a></td><td class="text">&#160;</td><td class="nump">{val}<span></span></td></tr>'

    def head(axis, member):
        return f'<tr class="rh"><td class="pl"><a onclick="Show.showAR( this, \'defref_{axis}={member}\', window );">x</a></td><td class="text">&#160;</td><td class="text">&#160;</td></tr>'
    doc = ('<table><tr><th class="tl"><div><strong>Cover - shares<br> shares in Millions</strong></div></th><th class="th">9 Months Ended</th></tr>'
           '<tr><th class="th"><div>Sep. 30, 2026</div></th><th class="th"><div>Oct. 21, 2026</div></th></tr>' + row("dei_DocumentType", "10-Q")
           + head("us-gaap_StatementClassOfStockAxis", "us-gaap_CommonClassAMember") + row("dei_TradingSymbol", "TST.A") + row("dei_EntityCommonStockSharesOutstanding", "5,888")
           + head("us-gaap_StatementClassOfStockAxis", "us-gaap_CommonClassBMember") + row("dei_EntityCommonStockSharesOutstanding", "827")
           + head("dei_LegalEntityAxis", "tst_SubsidiaryMember") + row("dei_EntityCommonStockSharesOutstanding", "999") + '</table>')
    c = sf.parse_cover(doc)
    check(c["form"] == "10-Q" and [(x.get("sym"), x["n"], x["date"]) for x in c["rows"]] == [("TST-A", 5888e6, "2026-10-21"), (None, 827e6, "2026-10-21")], f"cover page {c}")


def test_quotes_catch_up_with_the_screener():
    """The daily job runs before the Screener, so a corrected quote file can be held back against the old table. The
    Screener job then rebuilds those files, and only those."""
    page = lambda s, cap: {"sym": s, "name": s, "peers": ["BBB", "CCC"], "ytd": 1, "y1": 1, "quote": {"price": 50.0, "pct": 0}, "stats": {"mcap": cap, "pe": 10}}  # noqa: E731
    files = {"quotes/AAA.json": page("AAA", 5e9), "quotes/BBB.json": page("BBB", 5e9), "quotes/CCC.json": page("CCC", 5.1e9),
             "quotes/index.json": {"tickers": [{"sym": s, "name": s, "price": 1.0, "pct": 0} for s in ("AAA", "BBB", "CCC")]}}
    # screener price 40: AAA has 200M shares (10B at 50, the file says 5B); BBB 100M (5B, right); CCC 100M (5B, 2% apart)
    table = {"sym": ["AAA", "BBB", "CCC", "ZZZ"], "mcap": [8000.0, 4000.0, 4000.0, 9.0], "px": [40.0, 40.0, 40.0, 1.0]}
    built, names = [], ("UNIVERSE", "read", "write", "attempt", "quote_page")
    real = {n: getattr(jobs, n) for n in names}
    refresh, releases = share_counts.refresh_pages, jobs.sec.save_releases

    def attempt(name, fn, *a, default=None, **k):
        if fn is quote_page:
            return fn(*a)
        return {s: (1, s) for s in ("AAA", "BBB", "CCC")} if name == "sec tickers" else default

    def quote_page(sym, *a):
        built.append(sym)
        return page(sym, 10e9)
    jobs.UNIVERSE, jobs.read, jobs.write = {s: {} for s in ("AAA", "BBB", "CCC")}, (lambda n, d=None: files.get(n, d)), files.__setitem__
    jobs.attempt, jobs.quote_page, share_counts.refresh_pages, jobs.sec.save_releases = attempt, quote_page, (lambda u: None), (lambda: None)
    try:
        check(jobs.quotes_behind(table) == ["AAA"], "only the file more than 3% from the table is behind")
        jobs.quotes({}, [], jobs.quotes_behind(table))
        check(built == ["AAA"] and files["quotes/BBB.json"]["stats"]["mcap"] == 5e9, "the other files are left alone")
        check([x["mcap"] for x in files["quotes/AAA.json"]["peerRows"]] == [10e9, 5e9, 5.1e9], "peers come from their published files")
        check([(x["sym"], x["price"]) for x in files["quotes/index.json"]["tickers"]] == [("AAA", 50.0), ("BBB", 1.0), ("CCC", 1.0)], "the index keeps every ticker")
        check(jobs.quotes_behind(table) == [], "nothing is behind afterwards")
    finally:
        for n, v in real.items():
            setattr(jobs, n, v)
        share_counts.refresh_pages, jobs.sec.save_releases = refresh, releases


def main():
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in tests:
        t()
    print(f"all {len(tests)} share-count tests passed")


if __name__ == "__main__":
    main()
