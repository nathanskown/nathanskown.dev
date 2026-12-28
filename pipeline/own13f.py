"""13F institutional ownership for every widely held US equity, from the SEC's quarterly 13F data sets.

Two passes over the data-set zips (saved to disk, not memory):
  1. SUBMISSION tables -> which filing counts for each manager and quarter (the latest one filed).
  2. INFOTABLE tables  -> per stock and quarter: holder count and total shares (all 8 quarters),
                          plus each manager's position for the latest two quarters only.
Keeping per-manager detail for two quarters (not eight) is what keeps memory in check: the full
history is ~25 million rows.

CUSIPs are matched to tickers with OpenFIGI (free; an OPENFIGI_KEY secret raises the rate limit) and the
matches are cached in data/finance/cusip_map.json, so only new securities are looked up each quarter.
"""
import csv
import io
import re
import os
import pathlib
import tempfile
import time
import zipfile
from datetime import date, timedelta
from collections import Counter
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from . import net as netmod
from . import share_counts
from . import share_units as su
from . import src_sec as sec
from .net import CONFIG, DATA, attempt, get, now_iso, post_json, r, read, record, write

VERSION = 19          # bump when this logic changes so the next push rebuilds ownership
MIN_HOLDERS = 30     # a security needs this many 13F holders to get a page
FIGI_KEY = os.environ.get("OPENFIGI_KEY", "").strip()


def _tsv(zf, suffix, cols, dtypes=None):
    member = next(n for n in zf.namelist() if n.upper().endswith(suffix))
    with zf.open(member) as fh:
        head = fh.readline().decode("latin-1").rstrip("\r\n").split("\t")
    use = [c for c in cols if c in head]
    with zf.open(member) as fh:
        return pd.read_csv(io.TextIOWrapper(fh, encoding="latin-1"), sep="\t", usecols=use, dtype=dtypes or str,
                           quoting=csv.QUOTE_NONE, on_bad_lines="skip", low_memory=False)


def _download(links, folder):
    paths = []
    for url in links:
        name = url.rsplit("/", 1)[-1]
        resp = attempt(f"13F set {name}", get, url, stream=True, timeout=300)
        if not resp:
            continue
        path = pathlib.Path(folder) / name
        with open(path, "wb") as fh:
            for chunk in resp.iter_content(1 << 20):
                fh.write(chunk)
        paths.append(path)
    return paths


def _submissions(paths):
    """Which filings count for each manager and quarter.

    An original 13F-HR is the baseline. A 13F-HR/A amendment is one of two kinds, named on its cover page:
      RESTATEMENT   replaces everything filed before it for that quarter
      NEW HOLDINGS  adds positions the earlier filing left out, so it is counted together with the baseline
    Ignoring amendments (as earlier versions did) can make a manager look like it added or dropped a huge position
    when its restated or supplemental filing is simply missing from the quarter it belongs to. An amendment whose
    kind is not stated is skipped, since guessing wrong would swing positions either way."""
    frames, names, kinds = [], {}, {}
    for path in paths:
        with zipfile.ZipFile(path) as zf:
            s = _tsv(zf, "SUBMISSION.TSV", ["ACCESSION_NUMBER", "SUBMISSIONTYPE", "PERIODOFREPORT", "FILING_DATE", "CIK"])
            s = s[s["SUBMISSIONTYPE"].str.upper().isin(["13F-HR", "13F-HR/A"])].copy()
            s["amend"] = s["SUBMISSIONTYPE"].str.upper().str.endswith("/A")
            s["period"] = pd.to_datetime(s["PERIODOFREPORT"], format="%d-%b-%Y", errors="coerce").dt.strftime("%Y-%m-%d")
            s["filed"] = pd.to_datetime(s["FILING_DATE"], format="%d-%b-%Y", errors="coerce").dt.strftime("%Y-%m-%d")
            s["cik"] = pd.to_numeric(s["CIK"], errors="coerce")
            frames.append(s.dropna(subset=["period", "filed", "cik"])[["ACCESSION_NUMBER", "cik", "period", "filed", "amend"]])
            c = _tsv(zf, "COVERPAGE.TSV", ["ACCESSION_NUMBER", "FILINGMANAGER_NAME", "AMENDMENTTYPE"])
            names.update(zip(c["ACCESSION_NUMBER"], c["FILINGMANAGER_NAME"]))
            if "AMENDMENTTYPE" in c.columns:
                kinds.update(zip(c["ACCESSION_NUMBER"], c["AMENDMENTTYPE"]))
    subs = pd.concat(frames, ignore_index=True).drop_duplicates("ACCESSION_NUMBER")
    subs["cik"] = subs["cik"].astype("int64")
    kind = subs["ACCESSION_NUMBER"].map(kinds).fillna("").astype(str).str.upper()
    subs["restate"] = ~subs["amend"] | kind.str.startswith("RESTATEMENT")
    supplement = subs["amend"] & kind.str.startswith("NEW HOLDINGS")
    subs = subs[subs["restate"] | supplement].sort_values(["cik", "period", "filed", "ACCESSION_NUMBER"])
    subs["ord"] = subs.groupby(["cik", "period"]).cumcount()
    # the baseline is the latest original or restatement; everything after it is a supplement to count with it
    base = subs[subs["restate"]].groupby(["cik", "period"])["ord"].max().rename("base")
    subs = subs.join(base, on=["cik", "period"])
    win = subs[subs["base"].notna() & (subs["ord"] >= subs["base"])].drop(columns=["ord", "base", "amend", "restate"])
    mgr = {}
    for acc, cik in zip(win["ACCESSION_NUMBER"], win["cik"]):
        if names.get(acc):
            mgr[int(cik)] = names[acc]
    return win, mgr


ETF_ISSUER = re.compile(r"\bETF\b|ISHARES|SPDR|SELECT SECTOR|INVESCO QQQ|PROSHARES|WISDOMTREE|SCHWAB STRATEGIC|GLOBAL X|VANECK|"
                        r"DIREXION|FIRST TR (?:EXCHANGE|NASDAQ|VALUE|LRG|MID|SML)|VANGUARD (?:INDEX|WORLD|SCOTTSDALE|ADMIRAL|SPECIALIZED|"
                        r"TAX|STAR|BD|INTL|WHITEHALL|MALVERN|CHARLOTTE)|INVESCO EXCHANGE|J P MORGAN EXCHANGE|DIMENSIONAL ETF")


def _holdings(paths, win, detail_periods, keep_ciks=()):
    """-> (agg: period,cusip -> holders, shares), detail rows for detail_periods (and for every quarter for keep_ciks,
    the index-family filers, so their trend can be drawn), issuer names, dropped count, and per-filer stats for the
    latest detail quarter: {cik: [positions, portfolio value, value in ETFs]} (used to guess a holder's style)."""
    keep_ciks = list(keep_ciks)
    acc_info = win.set_index("ACCESSION_NUMBER")[["cik", "period"]]
    aggs, details, issuers, dropped = [], [], {}, 0
    latest_p = max(detail_periods) if detail_periods else None
    fstats = {}
    for path in paths:
        with zipfile.ZipFile(path) as zf:
            it = _tsv(zf, "INFOTABLE.TSV", ["ACCESSION_NUMBER", "NAMEOFISSUER", "CUSIP", "VALUE", "SSHPRNAMT", "SSHPRNAMTTYPE", "PUTCALL"],
                      {"ACCESSION_NUMBER": "category", "NAMEOFISSUER": "category", "CUSIP": "category", "VALUE": str,
                       "SSHPRNAMT": str, "SSHPRNAMTTYPE": "category", "PUTCALL": "category"})
        it = it[it["ACCESSION_NUMBER"].isin(acc_info.index)]
        it = it[(it["SSHPRNAMTTYPE"].astype(str).str.upper().isin(["SH", "NAN"])) & (it["PUTCALL"].isna())]
        it = it.assign(cusip=it["CUSIP"].astype(str).str.upper().str.strip(), sh=pd.to_numeric(it["SSHPRNAMT"], errors="coerce"),
                       val=pd.to_numeric(it["VALUE"], errors="coerce").fillna(0))
        it = it[it["sh"] > 0].drop(columns=["CUSIP", "VALUE", "SSHPRNAMT", "SSHPRNAMTTYPE", "PUTCALL"])
        it["ACCESSION_NUMBER"] = it["ACCESSION_NUMBER"].astype(str)
        it = it.join(acc_info, on="ACCESSION_NUMBER")
        for cu, nm in it.drop_duplicates("cusip")[["cusip", "NAMEOFISSUER"]].itertuples(index=False):
            issuers.setdefault(cu, nm)
        # shares keyed in the wrong unit: implied price far from the median for that stock and quarter.
        # value-in-thousands filers are kept (their share counts are right).
        px = it["val"] / it["sh"]
        grp = it.assign(px=px).groupby(["cusip", "period"])["px"]
        med, cnt = grp.transform("median"), grp.transform("size")
        ok = (cnt < 20) | (it["val"] <= 0) | px.between(med / 3, med * 3) | (px * 1000).between(med / 3, med * 3)
        dropped += int((~ok).sum())
        it = it[ok]
        if latest_p is not None:
            lp = it[it["period"] == latest_p]
            if len(lp):
                etf = lp["NAMEOFISSUER"].astype(str).str.upper().str.contains(ETF_ISSUER)
                st = lp.assign(ev=lp["val"].where(etf, 0)).groupby("cik").agg(n=("cusip", "nunique"), v=("val", "sum"), e=("ev", "sum"))
                for c, n, v, e in st.itertuples():
                    a = fstats.setdefault(int(c), [0, 0.0, 0.0])
                    a[0] += int(n)
                    a[1] += float(v)
                    a[2] += float(e)
            del lp
        pos = it.groupby(["period", "cusip", "cik"], as_index=False)[["sh", "val"]].sum()
        aggs.append(pos.groupby(["period", "cusip"]).agg(holders=("cik", "size"), shares=("sh", "sum")).reset_index())
        details.append(pos[pos["period"].isin(detail_periods) | pos["cik"].isin(keep_ciks)])
        del it, pos
    agg = pd.concat(aggs).groupby(["period", "cusip"], as_index=False).agg(holders=("holders", "sum"), shares=("shares", "sum"))
    det = pd.concat(details).groupby(["period", "cusip", "cik"], as_index=False)[["sh", "val"]].sum()
    return agg, det, issuers, dropped, fstats


def _figi(cusips):
    """CUSIP -> ticker via OpenFIGI, cached across runs."""
    cache = read("cusip_map.json", {}) or {}
    todo = [c for c in cusips if c not in cache]
    batch = 100 if FIGI_KEY else 10
    gap = 0.25 if FIGI_KEY else 2.5  # 25 requests per 6 s with a key, 25 per minute without
    headers = {"X-OPENFIGI-APIKEY": FIGI_KEY} if FIGI_KEY else {}
    done, fails = 0, 0
    for i in range(0, len(todo), batch):
        chunk = todo[i:i + batch]
        try:
            res = post_json("https://api.openfigi.com/v3/mapping",
                            [{"idType": "ID_CUSIP", "idValue": c, "exchCode": "US"} for c in chunk], headers=headers)
        except Exception as e:  # noqa: BLE001
            fails += 1
            record("openfigi batch", False, error=str(e)[:200])
            if fails >= 3:
                break
            continue
        for c, item in zip(chunk, res):
            hit = next((d for d in item.get("data") or [] if d.get("marketSector") == "Equity" and d.get("ticker")), None)
            cache[c] = hit["ticker"].replace("/", "-").replace(".", "-").upper() if hit else ""
            done += 1
        time.sleep(gap)
    write("cusip_map.json", dict(sorted(cache.items())))
    record("openfigi cusip lookup", fails < 3, n=done, note=f"{len(todo)} new CUSIPs, {done} looked up, {len(cache)} cached")
    return cache


# Managers that file under several legal entities are shown as one name, so an internal transfer between
# them (T. Rowe Price Associates -> T. Rowe Price Investment Management) doesn't show up as a buyer and a seller.
MANAGER_GROUPS = [
    ("T. ROWE PRICE", "T. Rowe Price"), ("PRICE T ROWE", "T. Rowe Price"),
    ("VANGUARD", "Vanguard"), ("BLACKROCK", "BlackRock"), ("STATE STREET", "State Street"),
    ("FMR LLC", "Fidelity (FMR)"), ("FIDELITY", "Fidelity (FMR)"), ("GEODE CAPITAL", "Geode Capital"),
    ("CAPITAL RESEARCH", "Capital Group"), ("CAPITAL INTERNATIONAL", "Capital Group"), ("CAPITAL WORLD", "Capital Group"),
    ("JPMORGAN", "JPMorgan Chase"), ("J P MORGAN", "JPMorgan Chase"), ("MORGAN STANLEY", "Morgan Stanley"),
    ("GOLDMAN SACHS", "Goldman Sachs"), ("WELLS FARGO", "Wells Fargo"), ("UBS ", "UBS"), ("INVESCO", "Invesco"),
    ("NORTHERN TRUST", "Northern Trust"), ("DIMENSIONAL", "Dimensional"), ("WELLINGTON", "Wellington"),
]
_SMALL = {"Llc.": "LLC", "L.l.c.": "LLC", "L.L.C.": "LLC", "Llp.": "LLP", "Lp.": "LP", "Co.": "Co.", "Corp.": "Corp.", "Llc": "LLC", "Llp": "LLP", "Lllp": "LLLP", "Pllc": "PLLC", "Lp": "LP", "L.P.": "LP", "Inc": "Inc.", "Inc.": "Inc.", "Ltd": "Ltd.",
          "Co": "Co.", "Corp": "Corp.", "N.A.": "N.A.", "Na": "N.A.", "Plc": "PLC", "Ag": "AG", "Gmbh": "GmbH", "Sa": "SA", "Nv": "NV", "Ab": "AB",
          "Asa": "ASA", "Se": "SE", "Sarl": "SARL", "Gp": "GP", "Fmr": "FMR", "Ubs": "UBS", "Bny": "BNY", "Jpmorgan": "JPMorgan",
          "Blackrock": "BlackRock", "Aqr": "AQR", "Ii": "II", "Iii": "III", "Iv": "IV", "Alliancebernstein": "AllianceBernstein",
          "Cloudalpha": "CloudAlpha", "Kkr": "KKR", "Tpg": "TPG", "Tcw": "TCW", "Mfs": "MFS", "Pnc": "PNC", "Hsbc": "HSBC", "Cibc": "CIBC",
          "Rbc": "RBC", "Bmo": "BMO", "Td": "TD", "Bnp": "BNP", "Abn": "ABN", "Amro": "AMRO", "Dnb": "DNB", "Ing": "ING", "Axa": "AXA",
          "Aig": "AIG", "Dws": "DWS", "Pimco": "PIMCO", "Lpl": "LPL", "Mml": "MML", "Hrt": "HRT", "Ark": "ARK", "Ssga": "SSGA", "Sei": "SEI",
          "Ieq": "IEQ", "Seb": "SEB", "Fil": "FIL", "Lsv": "LSV", "Amg": "AMG", "Usaa": "USAA", "Tiaa": "TIAA", "Apg": "APG",
          "Psp": "PSP", "Cppib": "CPPIB", "Aew": "AEW", "Ubp": "UBP", "Uob": "UOB", "Ocbc": "OCBC", "Ifm": "IFM"}
_LOWER_WORDS = {"Of", "And", "The", "For", "In", "De", "Du", "La", "Van", "Von", "Der", "Den", "Y", "E", "Et", "El", "Del", "Da", "Di"}


def pretty_manager(raw):
    """Readable manager name: drop SEC state suffixes (/Md/, /Adv), fix the casing title() gets wrong
    (LLP, HRT, UBS, "Bank of America"). Anything with no vowels and four letters or fewer is an acronym."""
    n = re.sub(r"\s*/[A-Za-z]{2,4}/?\s*$", "", str(raw or "").strip())
    n = re.sub(r"\s+", " ", n).strip(" ,\\")
    words = []
    for i, w in enumerate(n.title().split(" ")):
        comma = w.endswith(",")
        core = w.rstrip(",")
        bare = core.strip("()")
        if core in _SMALL:
            core = _SMALL[core]
        elif bare in _SMALL:
            core = core.replace(bare, _SMALL[bare])
        elif i and core in _LOWER_WORDS:
            core = core.lower()
        elif re.fullmatch(r"[A-Za-z]{1,4}", bare) and not re.search(r"[AEIOUYaeiouy]", bare):
            core = core.replace(bare, bare.upper())
        words.append(core + ("," if comma else ""))
    return " ".join(words).replace(", Inc.", " Inc.").replace(" Inc.,", " Inc.")


@lru_cache(maxsize=None)
def manager_group(raw):
    up = " " + str(raw or "").upper() + " "
    for key, label in MANAGER_GROUPS:
        if " " + key in up:
            return label
    return pretty_manager(raw)


# ---------------- holder style (13F filings don't say what kind of investor a filer is) ----------------
# Best guess from the filer's name, how many stocks it holds and how much of its portfolio is ETFs. Used to sort the
# shareholder base the way an IR team does, and to keep trading desks, wealth platforms and index funds off the
# "who to call" list. Order matters: the first rule that matches wins.
# index-heavy families beyond config's four, including the sponsors of rules-based ETFs
EXTRA_INDEX = ["CHARLES SCHWAB INVESTMENT MANAGEMENT", "LEGAL & GENERAL", "SSGA", "NORTHERN TRUST", "RHUMBLINE",
               "FIRST TRUST ADVISORS", "VAN ECK ASSOCIATES", "MIRAE ASSET GLOBAL ETFS", "RAFFERTY ASSET", "PROFUND ADVISORS",
               "TIDAL INVESTMENTS", "NEOS INVESTMENT", "VEST FINANCIAL", "ALPS ADVISORS", "EXCHANGE TRADED CONCEPTS", "VIDENT ADVISORY",
               "INSPIRE INVESTING", "EMPIRICAL FINANCE"]
STYLE_INDEX, STYLE_ACTIVE, STYLE_HEDGE = "Index", "Active manager", "Hedge fund / quant"
STYLE_TRADING, STYLE_BANK, STYLE_WEALTH = "Trading desk", "Bank / broker", "Wealth / advisor"
STYLE_PENSION, STYLE_INSURER = "Pension / sovereign", "Insurer"
TARGETABLE = {STYLE_ACTIVE}
_TRADING = ["CITADEL SECURITIES", "VIRTU", "JANE STREET", "SUSQUEHANNA", "XTX", "HUDSON RIVER TRADING", "HRT FINANCIAL", "OPTIVER",
            "IMC CHICAGO", "IMC-CHICAGO", "FLOW TRADERS", "WOLVERINE", "GROUP ONE TRADING", "SIMPLEX", "PEAK6", "OLD MISSION",
            "AKUNA", "DRW ", "TOWER RESEARCH", "JUMP TRADING", "JUMP FINANCIAL", "GTS SECURITIES", "SECURITIES", "TRADING",
            "CAPITAL MARKETS", "DERIVATIVES", "MARKET MAKING", "SG AMERICAS"]
_BANKS = ["JPMORGAN", "J P MORGAN", "MORGAN STANLEY", "GOLDMAN SACHS", "BANK OF AMERICA", "WELLS FARGO", "CITIGROUP",
          "BARCLAYS", "DEUTSCHE BANK", "BNP PARIBAS", "HSBC", "ROYAL BANK OF CANADA", "TORONTO DOMINION", "BANK OF MONTREAL",
          "CANADIAN IMPERIAL", "BANK OF NOVA SCOTIA", "MIZUHO", "NOMURA", "SOCIETE GENERALE", "CREDIT AGRICOLE", "SUMITOMO MITSUI",
          "MITSUBISHI UFJ", " UBS ", "BANK OF NEW YORK MELLON", "NORTHERN TRUST", "STATE STREET BANK", "CREDIT SUISSE", "JEFFERIES",
          "RAYMOND JAMES", "STIFEL", "PIPER SANDLER", " CIBC ", " BMO ", " RBC ", " TD ", " PNC ", "US BANCORP", "TRUIST", "CITIZENS FINANCIAL"]
_PENSION = ["PENSION", "RETIREMENT SYSTEM", "RETIREMENT FUND", "RETIREMENT BOARD", "TEACHER", "PUBLIC EMPLOYEE", "STATE BOARD OF ADMIN",
            "NORGES BANK", "CPP INVESTMENT", "CAISSE DE DEPOT", "ONTARIO", "GOVERNMENT OF", "SOVEREIGN", "TREASURER OF",
            "INVESTMENT BOARD", "UNIVERSITY", "ENDOWMENT", "FOUNDATION", "COMMONWEALTH OF", "STATE OF "]
_INSURER = ["INSURANCE", "ASSURANCE", "ALLSTATE", "AVIVA", "MUTUAL LIFE", "LIFE CO", "PRUDENTIAL PLC", "MASSACHUSETTS MUTUAL",
            "NORTHWESTERN MUTUAL", "NEW YORK LIFE", "TRAVELERS", "PROGRESSIVE CORP", "CHUBB", "AFLAC", "METLIFE"]
_HEDGE = ["TWO SIGMA", "RENAISSANCE TECHNOLOGIES", "D. E. SHAW", "D.E. SHAW", "DE SHAW", "AQR ", "QUBE", "MILLENNIUM", "CITADEL ADVISORS",
          "SQUAREPOINT", "ARROWSTREET", "MARSHALL WACE", "VOLEON", "PDT PARTNERS", "POINT72", "BALYASNY", "EXODUSPOINT",
          "SCHONFELD", "VERITION", "BRIDGEWATER", "WORLDQUANT", "CUBIST", "GSA CAPITAL", "WINTON", "QUANT", "ACADIAN",
          "MAVERICK CAPITAL", "TIGER GLOBAL", "COATUE", "VIKING GLOBAL", "LONE PINE", "D1 CAPITAL", "ELLIOTT",
          "PERSHING SQUARE", "STARBOARD", "JANA PARTNERS", "TRIAN", "THIRD POINT", "ADAGE CAPITAL", "CITADEL"]
_ACTIVE = ["FIDELITY", "FMR", "CAPITAL GROUP", "CAPITAL RESEARCH", "CAPITAL WORLD", "CAPITAL INTERNATIONAL", "T. ROWE", "PRICE T ROWE",
           "WELLINGTON", "INVESCO", "FRANKLIN", "NUVEEN", "AMUNDI", "MFS", "JANUS", "PUTNAM", "ALLIANCEBERNSTEIN", "LORD ABBETT",
           "NEUBERGER", "FEDERATED HERMES", "COLUMBIA", "PGIM", "PRINCIPAL", "VICTORY CAPITAL", "AMERICAN CENTURY",
           "BERKSHIRE HATHAWAY", "DODGE & COX", "HARRIS ASSOCIATES", "BAILLIE GIFFORD", "JENNISON", "LOOMIS", "ARTISAN", "BROWN ADVISORY",
           "WILLIAM BLAIR", "MANNING & NAPIER", "GAMCO", "ROYCE", "SCHRODER", "ABERDEEN", "ALLSPRING", "GOLDMAN SACHS ASSET",
           "J.P. MORGAN ASSET", "MORGAN STANLEY INVESTMENT", "BLACKROCK ACTIVE"]
_WEALTH = ["WEALTH", "PRIVATE CLIENT", "PRIVATE ADVIS", "PRIVATE BANK", "FAMILY OFFICE", "FINANCIAL ADVIS", "FINANCIAL PLANNING",
           "FINANCIAL PARTNERS", "FINANCIAL GROUP", "FINANCIAL SERVICES", "FINANCIAL NETWORK", "PLANNING", "RETIREMENT", "ADVISORY SERVICES",
           "ADVISORNET", "ADVISOR OS", "ADVISORS NETWORK", "TRUST CO", "TRUST COMPANY", "BANK & TRUST", "BANK AND TRUST", "TRUST INC",
           "TRUST, N.A", "LPL FINANCIAL", "AMERIPRISE", "EDWARD JONES", "JONES FINANCIAL", "ENVESTNET", "OSAIC", "COMMONWEALTH EQUITY",
           "CETERA", "ASSETMARK", "VISE TECHNOLOGIES", "SANCTUARY ADVISORS", "CAMBRIDGE INVESTMENT RESEARCH", "BANQUE CANTONALE",
           "KANTONALBANK", "BANCORP", "BANKSHARES", "BANK "]


# Checked by hand for large filers whose names mislead the rules below. This table wins over every rule except the
# index families. Keys are matched at the start of a word.
STYLE_TABLE = {
    STYLE_ACTIVE: ["MASSACHUSETTS FINANCIAL SERVICES", "NEUBERGER BERMAN", "THRIVENT", "PRUDENTIAL FINANCIAL", "1607 CAPITAL",
                   "RUSSELL INVESTMENTS", "NOMURA ASSET MANAGEMENT", "BNP PARIBAS ASSET MANAGEMENT", "TD ASSET MANAGEMENT",
                   "MIRAE ASSET GLOBAL INVESTMENTS"],
    STYLE_HEDGE: ["VOLORIDGE", "MOORE CAPITAL MANAGEMENT", "TUDOR INVESTMENT", "CAXTON", "ALYESKA", "TWIN TREE", "CAPITAL FUND MANAGEMENT",
                  "QUADRATURE", "WALLEYE", "WOODLINE", "LMR PARTNERS", "HUDSON BAY CAPITAL", "BOOTHBAY", "SABA CAPITAL", "ALGERT",
                  "POLAR ASSET MANAGEMENT", "CASTLEKNIGHT", "RUBRIC CAPITAL", "NANTAHALA", "GOTHAM ASSET MANAGEMENT", "SCULPTOR",
                  "GRAHAM CAPITAL MANAGEMENT", "ENGINEERS GATE", "WEISS ASSET", "FARALLON", "DAVIDSON KEMPNER", "MAN GROUP",
                  # rules-based managers and hedge funds that read like stock pickers by name
                  "DIMENSIONAL", "BRIDGEWAY CAPITAL", "HOLOCENE", "ASSENAGON", "LSV ASSET", "INTECH INVESTMENT", "PANAGORA", "JACOBS LEVY",
                  "MARTINGALE ASSET", "NEW AGE ALPHA", "CAPSTONE INVESTMENT", "CAPITOLIS", "INTERVAL PARTNERS", "PRANA CAPITAL",
                  "AVENTAIL CAPITAL", "QUINN OPPORTUNITY", "GRANTHAM MAYO", "GRANTHAM  MAYO"],
    STYLE_PENSION: ["KLP KAPITALFORVALTNING", "APG ASSET", "MN SERVICES", "ANDRA AP", "AUSTRALIANSUPER", "UNISUPER", "UNITED SUPER",
                    "KOREA INVESTMENT CORP", "SOUTH DAKOTA INVESTMENT COUNCIL", "BRITISH COLUMBIA INVESTMENT", "ENSIGN PEAK"],
    STYLE_WEALTH: ["PARK AVENUE SECURITIES", "PRINCIPAL SECURITIES", "FOUNDATIONS INVESTMENT ADVISORS", "BESSEMER GROUP",
                   "NORTHWESTERN MUTUAL WEALTH", "EMPOWERED FUNDS", "IEQ CAPITAL", "CHEVY CHASE TRUST", "ADVISORS ASSET MANAGEMENT"],
    STYLE_BANK: ["SCOTIA CAPITAL", "STONEX", "WEDBUSH", "SBI SECURITIES", "CANTOR FITZGERALD", "CLEAR STREET", "MAREX",
                 "FEDERATION DES CAISSES DESJARDINS"],
}


def _has(up, words):
    return any(w in up for w in words)


def holder_style(name, stats=None, index=False, churn=None):
    """name: the manager's group name (or raw filer name). stats: [positions, portfolio value, value in ETFs] for the
    latest quarter, summed over the group's filers. index: the group is one of the index families. churn: % of the
    portfolio that changed hands in the quarter, one way (None when its two filings cannot be compared)."""
    up = " " + str(name or "").upper().replace(",", " ") + " "
    if index or _has(up, EXTRA_INDEX):
        return STYLE_INDEX
    for style, names in STYLE_TABLE.items():
        if any(" " + n in up for n in names):
            return style
    if _has(up, _TRADING):
        return STYLE_TRADING
    if _has(up, _PENSION):
        return STYLE_PENSION
    if _has(up, _INSURER):
        return STYLE_INSURER
    if _has(up, _HEDGE):
        return STYLE_HEDGE
    if _has(up, _ACTIVE):
        return STYLE_ACTIVE
    if _has(up, _BANKS):
        return STYLE_BANK
    n, v, e = stats or (0, 0.0, 0.0)
    if _has(up, _WEALTH) or (v and e / v >= 0.25):   # advisor portfolios hold lots of ETFs; institutional managers rarely do
        return STYLE_WEALTH
    if churn is not None and churn >= 45 and n >= 300:   # half of a broad book replaced in one quarter
        return STYLE_HEDGE
    if n >= 2500:   # thousands of names and not an index family: a trading or quant book, not a stock picker
        return STYLE_HEDGE
    return STYLE_ACTIVE


def active_movers(delta, passive_grp, dprv, dcur, n=5, skip=()):
    """Top buyers and sellers among actively managed holders: the big index families are left out, because an index
    fund moves with its benchmark and fund flows, not with a view on the company, so it cannot be persuaded.
    Trading desks (market makers, derivatives desks) are left out too: their positions are hedges, not a view.
    (13F filings do not label funds, so "active" here means every manager outside those groups.)"""
    act = {g: d for g, d in delta.items() if g not in passive_grp and g not in skip}

    def mover(g, d):
        note = "New position" if not dprv.get(g) else ("Sold out" if not dcur.get(g) else f"{'Added' if d > 0 else 'Cut'} {abs(d / dprv[g] * 100):.0f}%")
        return {"n": g, "sh": d, "note": note}
    buy = sorted(((g, d) for g, d in act.items() if d > 0), key=lambda x: -x[1])[:n]
    sell = sorted(((g, d) for g, d in act.items() if d < 0), key=lambda x: x[1])[:n]
    return [mover(g, d) for g, d in buy], [mover(g, d) for g, d in sell]


def passive_trend(by_period, periods, so_at, cap=0.3):
    """Index-fund holdings of one stock in each quarter: [{p, sh, pct}]. by_period: {period: {cik: shares}} for the
    index-family filers only. A single filer above `cap` of shares outstanding is a data error and is dropped, as in the
    main table. Quarters with no share count get a share total but no percentage."""
    out = []
    for p in periods:
        so = so_at(p)
        pos = by_period.get(p, {})
        if so:
            pos = {c: v for c, v in pos.items() if v <= cap * so}
        tot = float(sum(pos.values()))
        out.append({"p": p, "sh": tot, "pct": r(tot / so * 100, 1) if so and tot else (0.0 if so else None)})
    return out


def ir_extras(delta, dcur, dprv, passive_grp):
    """Who drove the quarter: net buying split into index funds and everyone else, and how much of the
    comparable holders' position changed hands. Every share traded shows up twice in the filings, as one manager's sale
    and another's purchase, so turnover is half of buys plus sells, over average holdings."""
    idx = sum(d for g, d in delta.items() if g in passive_grp)
    net = sum(delta.values())
    gross = sum(abs(d) for d in delta.values())
    base = (sum(dcur.values()) + sum(dprv.values())) / 2
    return {"index": idx, "active": net - idx, "gross": gross, "turnover": r(gross / 2 / base * 100, 1) if base else None, "oneWay": True}


# Market makers, broker-dealers and high-frequency traders file 13Fs for inventory they hold for hours, not as investors.
# They are never "who to call" targets.
MARKET_MAKER_RE = re.compile(r"\b(citadel securities|jane street|virtu|two sigma securities|xtx|v-square|susquehanna|hudson river trading|"
                             r"optiver|flow traders|imc (chicago|trading|financial)|jump (trading|financial)|tower research|drw|wolverine|"
                             r"peak6|g1 execution|simplex|cantor fitzgerald|interactive brokers|robinhood|clear street|marex|"
                             r"securities,? (llc|inc|l\.?p\.?|ltd|corp)|broker|brokerage|clearing|market mak\w*|quantitative)\b", re.I)
TARGET_MIN_VALUE = 1_000_000  # a peer position under $1M is too small to show a real interest in the sector


def peer_targets(holders, peer_sets, passive, n=10, style_of=None):
    """Managers who own many of a stock's sector peers but none of the stock: the classic IR target list.
    holders: groups owning the stock; peer_sets: one {group: value held} per peer (a plain set also works);
    passive: index-fund groups. Only managers whose style is in TARGETABLE count, so market makers, quant books,
    wealth platforms and banks' trading arms (which own nearly everything) don't crowd out the stock pickers.
    A manager needs at least 3 peers, and 40% of them, and is ranked by peers held, then by money in those peers."""
    if len(peer_sets) < 5:
        return []
    cnt, val = Counter(), Counter()
    for gs in peer_sets:
        cnt.update(list(gs))   # one count per peer held, whatever the value
        if isinstance(gs, dict):
            val.update({g: v for g, v in gs.items() if v})
    need = max(3, int(0.4 * len(peer_sets) + 0.999))
    hits = [(g, k) for g, k in cnt.items() if k >= need and g not in holders and g not in passive
            and not MARKET_MAKER_RE.search(g or "") and (style_of is None or style_of(g) in TARGETABLE)]
    hits.sort(key=lambda x: (-x[1], -val.get(x[0], 0), x[0]))
    return [{"n": g, "peers": k, "of": len(peer_sets), "style": style_of(g) if style_of else None} for g, k in hits[:n]]


SHORT_LIST = 5   # a same-industry call list with fewer names than this is filled from the wider sector


def fill_targets(targets, holders, sector_sets, passive, n=10, style_of=None):
    """targets, then managers found the same way among the sector peers closest in size (marked wide), up to n names.
    A big company's direct rivals share most of their owners, so few managers hold many of them and not the stock."""
    have = {t["n"] for t in targets}
    more = [t for t in peer_targets(holders, sector_sets, passive, n + len(have), style_of) if t["n"] not in have]
    return targets + [{**t, "wide": True} for t in more[:max(0, n - len(targets))]]


def size_peers(sym, sector_syms, mcap, n=25):
    """The n sector peers closest in market cap to sym (log distance), so a small cap is compared with small caps.
    Falls back to the given order (most widely held first) when sym's market cap is unknown."""
    import math
    me = mcap.get(sym)
    others = [s for s in sector_syms if s != sym]
    if not me or me <= 0:
        return others[:n]
    sized = [s for s in others if (mcap.get(s) or 0) > 0]
    sized.sort(key=lambda s: (abs(math.log(mcap[s] / me)), s))
    return sized[:n]


def one_class(syms, cik_of, held, own=None):
    """syms with one ticker per company (the most widely held class), leaving out company `own` altogether."""
    top = {}
    for s in syms:
        c = cik_of.get(s) or s
        if c != own and (c not in top or (held.get(s, 0), s) > (held.get(top[c], 0), top[c])):
            top[c] = s
    keep = set(top.values())
    return [s for s in syms if s in keep]


PEER_MIN = 8   # an industry group needs at least this many other stocks before it replaces the broad sector


def industry_peers(sym, sic_of, candidates, mcap, n=25):
    """The stocks in sym's own SEC industry (same 3-digit SIC code, else the same 2-digit major group) closest in
    market cap, so a heat-exchanger maker is compared with machinery makers rather than restaurants and home
    builders that share its broad sector. Returns (peers, basis), or (None, None) when no group is big enough."""
    code = sic_of.get(sym)
    if not code:
        return None, None
    for digits, basis in ((3, "industry"), (2, "industry group")):
        key = code // 10 ** (4 - digits)
        grp = [s for s in candidates if s != sym and sic_of.get(s) and sic_of[s] // 10 ** (4 - digits) == key]
        sized = [s for s in grp if (mcap.get(s) or 0) > 0]
        if len(sized) >= PEER_MIN and mcap.get(sym):
            return size_peers(sym, sized, mcap, n), basis
    return None, None


def quarter_prices(det, periods):
    """{period: {cusip: price}} at each quarter end, from the filings themselves: every manager reports a position's
    value at that day's close, so the median of value over shares is the closing price."""
    d = det[det["period"].isin(periods) & (det["val"] > 0) & (det["sh"] > 0)]
    px = (d["val"] / d["sh"]).groupby([d["period"], d["cusip"]])
    med, n = px.median(), px.size()
    out = {p: {} for p in periods}
    for (p, c), v in med[n >= 10].items():
        out[p][c] = float(v)
    return out


def group_churn(det, comp, L, P, prices, name_of):
    """{manager group: % of its book replaced between the two quarters, one way}, for managers with comparable filings.
    Shares are valued at each stock's quarter-end price, and a stock without a price is left out."""
    d = det[det["cik"].isin(comp)]
    px = d["cusip"].map(prices.get(L) or {})
    d = d.assign(v=d["sh"] * px)[["period", "cusip", "cik", "v"]].dropna()
    w = d.pivot_table(index=["cik", "cusip"], columns="period", values="v", aggfunc="sum", fill_value=0)
    if L not in w or P not in w:
        return {}
    w = w.assign(g=[name_of(c) for c in w.index.get_level_values(0)], move=(w[L] - w[P]).abs())
    s = w.groupby("g")[[L, P, "move"]].sum()
    return {g: r(m / (a + b) * 100, 1) for g, a, b, m in zip(s.index, s[L], s[P], s["move"]) if a + b > 0}


def _screener_mcap():
    d = (read("screener.json", None) or {}).get("d") or {}
    syms, caps = d.get("sym") or [], d.get("mcap") or []
    return {s: float(caps[k]) for k, s in enumerate(syms) if k < len(caps) and caps[k]}


def comparable_filers(det, L, P):
    """Managers whose two filings can be compared position by position.

    A manager that filed in only one of the quarters, or whose filing in one quarter lists far fewer stocks
    than the other (a partial or mis-keyed filing), makes every holding look like a new position or a sale.
    Those managers still count as holders, but are left out of buying/selling, net flow and "New position" labels."""
    cl = det[det["period"] == L].groupby("cik").size().to_dict()
    cp = det[det["period"] == P].groupby("cik").size().to_dict()
    ok = set()
    for c in set(cl) & set(cp):
        a, b = cl[c], cp[c]
        if min(a, b) >= 0.5 * max(a, b) or abs(a - b) < 10:
            ok.add(int(c))
    return ok


def main_number(sym_of, held, core):
    """{ticker: CUSIP}. The number in config is preferred, unless holders have moved to another one: a company that
    changed its number (Exxon Mobil, 2026) is followed to the new one. The same input always gives the same answer."""
    best = {}
    for cu in sorted(sym_of, key=lambda c: (-held.get(c, 0) * (10 if c in core else 1), c)):
        best.setdefault(sym_of[cu], cu)
    return best


def drop_misfiled(cur, prv, so):
    """Leaves out a filer above 30% of the class when it looks like a typing error. A controlling holder (a founder's
    fund, a private-equity sponsor) files about the same stake in both quarters, and stays."""
    def ok(c, v, other):
        return v <= 0.3 * so or (v <= so and 0.5 <= other.get(c, 0) / v <= 2)
    return {c: v for c, v in cur.items() if ok(c, v, prv)}, {c: v for c, v in prv.items() if ok(c, v, cur)}


def _issuer_key(name):
    """First real word of an issuer's name, for telling whether two securities belong to one company."""
    w = [x for x in re.sub(r"[^A-Z0-9 ]", "", str(name or "").upper()).split() if x not in ("THE", "NEW", "A")]
    return w[0][:5] if w else ""


def renumbered(agg, best, issuers, units, periods):
    """{old CUSIP: new CUSIP} for companies whose security number changed (a reverse split, a new holding company).
    Managers then report the same shares under a new number, and without the link every holder looks new.
    Linked only on evidence: same issuer name, the old number empties as the new one fills, and shares (split-adjusted)
    and holder counts line up across the change. Two possible matches mean no link."""
    at = {(p, c): (float(s), int(h)) for p, c, s, h in zip(agg["period"], agg["cusip"], agg["shares"], agg["holders"])}
    names = {}
    for c in agg["cusip"].unique():
        names.setdefault(_issuer_key(issuers.get(c)), []).append(c)
    taken, out = set(best.values()), {}
    for sym, new in best.items():
        rows = [at.get((p, new), (0.0, 0)) for p in periods]
        full = next((i for i, x in enumerate(rows) if x[1] >= MIN_HOLDERS and x[0] >= 0.4 * max(y[0] for y in rows[i:i + 2])), None)
        if not full:
            continue
        k = next((i for i in range(full - 1, -1, -1) if rows[i][1] <= 0.1 * rows[full][1]), None)
        if k is None or full - k > 2:
            continue
        ev = (units.get(sym) or {}).get("splits") or []
        want, hits = rows[full][0], []
        for old in names.get(_issuer_key(issuers.get(new)), []) if _issuer_key(issuers.get(new)) else []:
            if old == new or old in taken:
                continue
            a, b = at.get((periods[k], old), (0.0, 0)), at.get((periods[full], old), (0.0, 0))
            if a[1] < 10 or b[1] > 0.35 * a[1]:
                continue
            if 0.6 < a[0] * su.factor(ev, periods[k], periods[full]) / want < 1.67 and 0.4 < a[1] / rows[full][1] < 2.5:
                hits.append(old)
        if len(hits) == 1:
            out[hits[0]] = new
    return out


def build(max_sets=9, force=False):
    links = sec.dataset_links()[:max_sets]
    old = read("ownership/index.json", {}) or {}
    newest = links[0].rsplit("/", 1)[-1]
    if not force and old.get("v") == VERSION and old.get("latestSet") == newest:
        record("13F build", True, note=f"skipped: no new data set since {newest}")
        return old
    universe = CONFIG["universe"]
    core = {v["cusip"].upper(): k for k, v in universe.items() if v.get("cusip")}
    idx_kw = [k.upper() for k in CONFIG.get("index_managers", [])] + EXTRA_INDEX
    with tempfile.TemporaryDirectory() as tmp:
        paths = _download(links, tmp)
        if not paths:
            raise RuntimeError("no 13F data sets downloaded")
        win, mgr = _submissions(paths)
        filers = win.groupby("period")["cik"].apply(set).to_dict()
        big = max(len(s) for s in filers.values())
        periods = sorted(p for p, s in filers.items() if len(s) >= 0.6 * big)[-8:]
        L, P = periods[-1], periods[-2]
        record("13F periods", True, n=len(periods), note=", ".join(periods))
        pcik = sorted(int(c) for c, nm in mgr.items() if any(k in (nm or "").upper() for k in idx_kw))
        agg, det, issuers, dropped, fstats = _holdings(paths, win[win["period"].isin(periods)], [L, P], pcik)
        record("13F index-family filers", True, n=len(pcik))
    record("13F rows dropped (bad units)", True, n=dropped)
    latest = agg[agg["period"] == L]
    wanted = set(latest.loc[latest["holders"] >= MIN_HOLDERS, "cusip"]) | set(core)
    figi = _figi(sorted(wanted - set(core)))
    tick = sec.tickers()
    sym_of = {cu: core.get(cu) or figi.get(cu) for cu in wanted}
    sym_of = {cu: s for cu, s in sym_of.items() if s}
    # one page per ticker: if two CUSIPs map to one ticker, keep the more widely held
    held = dict(zip(latest["cusip"], latest["holders"]))
    best = main_number(sym_of, held, core)
    record("13F tickers", True, n=len(best), note=f"{len(wanted)} CUSIPs with {MIN_HOLDERS}+ holders, {len(best)} matched to tickers")

    # share counts: one dated, split-aware and class-aware count per ticker (pipeline/share_units.py)
    ciks = {s: tick[s][0] for s in best if s in tick}
    held_by_sym = {s: held.get(best[s], 0) for s in best}
    units = share_counts.units_for(ciks, first=sorted(ciks, key=lambda s: -held_by_sym[s]))
    none = {"points": [], "splits": [], "today": date.today().isoformat(), "why": "No verified SEC share count is available for this ticker."}
    record("13F shares outstanding", True, n=sum(1 for u in units.values() if u.get("points")), note=f"{len(ciks)} companies")

    link = renumbered(agg, best, issuers, units, periods)
    record("13F renumbered securities linked", True, n=len(link), note=", ".join(sorted(s for s, c in best.items() if c in set(link.values())))[:600])
    if link:
        agg = agg.assign(cusip=agg["cusip"].replace(link)).groupby(["period", "cusip"], as_index=False).agg(holders=("holders", "sum"), shares=("shares", "sum"))
        det = det.assign(cusip=det["cusip"].replace(link)).groupby(["period", "cusip", "cik"], as_index=False)[["sh", "val"]].sum()
        held = dict(zip(agg.loc[agg["period"] == L, "cusip"], agg.loc[agg["period"] == L, "holders"]))

    agg_ix = agg.set_index(["cusip", "period"])
    comp = comparable_filers(det, L, P)
    record("13F comparable managers", True, n=len(comp), note=f"of {len(filers.get(L, set()))} filing in {L}")
    pas_det = det[det["cik"].isin(pcik)]
    pas_all = {k: grp[["period", "cik", "sh"]] for k, grp in pas_det.groupby("cusip")}
    cur_all = det[det["period"] == L].groupby("cusip")
    prv_all = det[det["period"] == P].groupby("cusip")
    empty = pd.DataFrame(columns=["cik", "sh"])
    diag = {"tooHigh": [], "noShares": [], "bigNew": []}
    done_core, all_syms, n_ok = [], [], 0
    # sector peers for the IR target list: index members only (they carry a sector), most widely held first
    sectors = dict((read("members.json", {}) or {}).get("sectors") or {})
    index_sectors = len(sectors)
    sic = attempt("SEC industry codes", sec.industry_codes, default={}) or {}
    # The quarterly set keeps the code a company had when it last reported; its own filing page has today's. That matters
    # for companies outside the index lists, whose sector and peers both come from the code.
    now_codes = attempt("SEC current industry codes", sec.current_codes, sorted({ciks[s2] for s2 in best if s2 not in sectors and s2 in ciks}), default={}) or {}
    sic = {**sic, **now_codes}
    for s2 in best:   # companies outside the S&P 1500: the sector that fits their SEC industry code
        code = sic.get(ciks.get(s2))
        if s2 not in sectors and code and sec.sector_of(code):
            sectors[s2] = sec.sector_of(code)
    record("13F sectors", True, n=len(sectors), note=f"{index_sectors} from index lists, the rest from SEC industry codes")
    sic_of = {s2: sic.get(ciks.get(s2)) for s2 in best if sic.get(ciks.get(s2))}
    by_sector = {}
    for s2, cu2 in best.items():
        if sectors.get(s2):
            by_sector.setdefault(sectors[s2], []).append((held.get(cu2, 0), s2))
    for v in by_sector.values():
        v.sort(reverse=True)
    passive_all = {manager_group(mgr.get(c) or f"CIK {c}") for c in mgr if any(k in (mgr.get(c) or "").upper() for k in idx_kw)}
    # each manager group's portfolio in the latest quarter (positions, value, ETF value), for its style
    gstats = {}
    for c, (n_, v_, e_) in fstats.items():
        a = gstats.setdefault(manager_group(mgr.get(c) or f"CIK {c}"), [0, 0.0, 0.0])
        a[0] = max(a[0], n_)   # entities of one firm overlap, so take the broadest book, not the sum
        a[1] += v_
        a[2] += e_

    prices = quarter_prices(det, [L, P])
    churn = attempt("13F manager turnover", group_churn, det, comp, L, P, prices, lambda c: manager_group(mgr.get(int(c)) or f"CIK {int(c)}"), default={}) or {}

    @lru_cache(maxsize=None)
    def style_of(g):
        return holder_style(g, gstats.get(g), g in passive_all, churn.get(g))
    style_counts = Counter(style_of(g) for g in gstats)
    record("13F holder styles", True, n=len(gstats), note=str(dict(style_counts.most_common())))
    mcap = _screener_mcap()
    _gsets = {}

    scr = read("screener.json", {}) or {}
    scr_px = dict(zip((scr.get("d") or {}).get("sym") or [], (scr.get("d") or {}).get("px") or []))
    cu_sym = {cu2: s2 for s2, cu2 in best.items()}

    def group_set(cu2, min_value=0):
        """{manager group: value held} for one stock in the latest quarter. With min_value, only positions worth at
        least that much at the latest close count (skipped when the stock has no screener price)."""
        key = (cu2, min_value)
        if key not in _gsets:
            df = cur_all.get_group(cu2) if cu2 in cur_all.groups else empty
            px2 = scr_px.get(cu_sym.get(cu2))
            vals = df["sh"] * px2 if px2 else (df["val"] if "val" in df else df["sh"] * 0)
            if min_value and px2:
                keep = vals >= min_value
                df, vals = df[keep], vals[keep]
            out_g = {}
            for c, v in zip(df["cik"], vals):
                g = manager_group(mgr.get(int(c)) or f"CIK {int(c)}")
                out_g[g] = out_g.get(g, 0.0) + float(v or 0)
            _gsets[key] = out_g
        return _gsets[key]
    for sym, cu in sorted(best.items()):
        if not held.get(cu):
            continue
        try:
            q = read(f"quotes/{sym}.json") or {}
            u = units.get(sym) or none

            def so_at(p):
                got = su.quarter_count(u, p)
                return got[0] if got else None
            # holdings of the earlier quarter in this quarter's units, so a split is not read as buying or selling
            carry = su.factor(u["splits"], P, L)
            trend = []
            for p in periods:
                row = agg_ix.loc[(cu, p)] if (cu, p) in agg_ix.index else None
                tot, n = (float(row["shares"]), int(row["holders"])) if row is not None else (0.0, 0)
                so = so_at(p)
                trend.append({"p": p, "inst": r(tot / so * 100, 1) if so else None, "holders": n, "shares": tot, "so": so})
            # a share count that makes ownership look impossible is the wrong class or unit: don't show that %
            for t in trend:
                if (t["inst"] or 0) > su.TOO_HIGH:
                    diag["tooHigh"].append(f"{sym}:{t['p'][:7]}:{t['so']:.0f}:{t['shares']:.0f}")
                    t["inst"], t["so"] = None, None
            if not u["points"]:
                diag["noShares"].append(sym if sym in ciks else f"{sym}(no CIK)")
            so = trend[-1]["so"]
            cur_df = cur_all.get_group(cu) if cu in cur_all.groups else empty
            prv_df = prv_all.get_group(cu) if cu in prv_all.groups else empty
            cur = dict(zip(cur_df["cik"].astype(int), cur_df["sh"]))
            prv = dict(zip(prv_df["cik"].astype(int), prv_df["sh"] * carry))
            if so:
                cur, prv = drop_misfiled(cur, prv, so)
            # latest two quarters: use the screened per-manager positions so the trend matches the tables
            for t, pos in ((trend[-1], cur), (trend[-2], prv)):
                if t["so"] is None:
                    t["shares"], t["holders"] = float(sum(pos.values())) / (carry if t is trend[-2] else 1), len(pos)
                    continue
                t["shares"], t["holders"] = float(sum(pos.values())) / (carry if t is trend[-2] else 1), len(pos)
                t["inst"] = r(t["shares"] / t["so"] * 100, 1) if t["so"] else None
            # holders: every manager. New/closed are plain set differences, so holders change = new - closed.
            new = [c for c in cur if c not in prv]
            closed = [c for c in prv if c not in cur]
            px = (q.get("quote") or {}).get("price")
            px_end = prices[L].get(cu)   # holdings are valued at the quarter's own closing price, never today's
            # top holders and movers are grouped by manager family (several legal entities, one firm)
            grp_cur, grp_prv, grp_names = {}, {}, {}
            for c, v in cur.items():
                g = manager_group(mgr.get(c) or f"CIK {c}")
                grp_cur[g] = grp_cur.get(g, 0) + v
                grp_names.setdefault(g, []).append(c)
            for c, v in prv.items():
                g = manager_group(mgr.get(c) or f"CIK {c}")
                grp_prv[g] = grp_prv.get(g, 0) + v
                grp_names.setdefault(g, []).append(c)
            passive_of = lambda c: any(k in (mgr.get(c) or "").upper() for k in idx_kw)  # noqa: E731
            passive_grp = {g for g, cs in grp_names.items() if any(passive_of(c) for c in cs)}
            top = sorted(grp_cur.items(), key=lambda kv: -kv[1])[:10]
            top_rows = [{"n": g, "style": STYLE_INDEX if g in passive_grp else style_of(g), "sh": sh,
                         "pct": r(sh / so * 100, 2) if so else None, "val": r(sh * px_end, 0) if px_end else None,
                         "chg": (r((sh / grp_prv[g] - 1) * 100, 1) if grp_prv.get(g)
                                 else "New" if any(c in comp for c in grp_names[g]) else None)} for g, sh in top]
            # buying and selling: only managers whose two filings are comparable
            dcur, dprv = {}, {}
            for c in set(cur) | set(prv):
                if c not in comp:
                    continue
                g = manager_group(mgr.get(c) or f"CIK {c}")
                dcur[g] = dcur.get(g, 0) + cur.get(c, 0)
                dprv[g] = dprv.get(g, 0) + prv.get(c, 0)
            delta = {g: dcur[g] - dprv[g] for g in dcur}
            # A brand-new (or fully sold) stake above 0.5% of a widely held stock is almost always a filing gap
            # (a quarter missing from the data), not a real trade: AAPL showed JPMorgan "new" with $79B.
            if so and len(cur) >= 1000:
                for g in [g for g, d in delta.items() if (not dprv[g] or not dcur[g]) and abs(d) > 0.005 * so]:
                    diag["bigNew"].append(f"{sym}:{g}")
                    del delta[g]
            buyers = sorted(((g, d) for g, d in delta.items() if d > 0), key=lambda x: -x[1])[:5]
            sellers = sorted(((g, d) for g, d in delta.items() if d < 0), key=lambda x: x[1])[:5]
            buyers_a, sellers_a = active_movers(delta, passive_grp, dprv, dcur, skip={g for g in delta if style_of(g) == STYLE_TRADING})

            def mover(g, d):
                note = "New position" if not dprv.get(g) else ("Sold out" if not dcur.get(g) else f"{'Added' if d > 0 else 'Cut'} {abs(d / dprv[g] * 100):.0f}%")
                return {"n": g, "sh": d, "note": note, "style": STYLE_INDEX if g in passive_grp else style_of(g)}
            passive = sum(v for c, v in cur.items() if passive_of(c))
            inst, inst0 = trend[-1]["inst"], trend[-2]["inst"]
            net = sum(delta.values())
            hold, hold0 = len(cur), len(prv)
            mood = "added to" if net > 0 else "trimmed"
            qname = f"Q{(int(L[5:7]) - 1) // 3 + 1} {L[:4]}"  # name the quarter: the data can be months old
            read_txt = (f"Institutions {mood} {sym} in {qname}: {abs(net) / 1e6:.1f}M shares net among managers that filed both "
                        f"quarters. {len(new)} managers opened a position and {len(closed)} closed one.")
            if so:
                read_txt += f" Index funds hold {passive / so * 100:.1f}% of shares outstanding."
            out = {"sym": sym, "name": q.get("name") or (tick.get(sym) or (None, issuers.get(cu) or sym))[1], "cusip": cu,
                   "issuer13f": issuers.get(cu), "cik": ciks.get(sym), "period": L, "prior": P, "updated": now_iso(), "so": so, "price": px,
                   "pxEnd": r(px_end, 4),
                   "priceTime": (q.get("quote") or {}).get("time") if px else None,
                   "soAsOf": None, "soSrc": None, "soTotal": None, "soNote": None,
                   "tiles": {"inst": inst, "instChg": r(inst - inst0, 1) if inst is not None and inst0 is not None else None,
                             "holders": hold, "holdersChg": hold - hold0, "net": net, "new": len(new), "closed": len(closed),
                             "top10": r(sum(sh for _, sh in top) / so * 100, 1) if so else None,
                             "passive": r(passive / so * 100, 1) if so else None},
                   "trend": trend, "top": top_rows, "buyers": [mover(g, d) for g, d in buyers], "sellers": [mover(g, d) for g, d in sellers],
                   "buyersActive": buyers_a, "sellersActive": sellers_a,
                   "mix": {"Index": r(passive / so * 100, 1) if so else None,
                           "Active / other": r((sum(cur.values()) - passive) / so * 100, 1) if so else None},
                   "read": read_txt}
            try:  # IR view extras never block the base page
                # IR view extras: top 25, who drove the quarter, and managers to approach
                top25 = sorted(grp_cur.items(), key=lambda kv: -kv[1])[:25]
                out["top25"] = [{"n": g, "style": STYLE_INDEX if g in passive_grp else style_of(g), "sh": sh,
                                 "pct": r(sh / so * 100, 2) if so else None, "val": r(sh * px_end, 0) if px_end else None,
                                 "chg": (r((sh / grp_prv[g] - 1) * 100, 1) if grp_prv.get(g)
                                         else "New" if any(c in comp for c in grp_names[g]) else None),
                                 "dsh": (sh - grp_prv.get(g, 0)) if g in dcur else None} for g, sh in top25]
                out["tiles"]["top25"] = r(sum(sh for _, sh in top25) / so * 100, 1) if so else None
                out["flows"] = ir_extras(delta, dcur, dprv, passive_grp)
                # index-fund trend: the families' share of the company, quarter by quarter, and who moved this quarter
                by_p = {}
                rows_p = pas_all.get(cu)
                if rows_p is not None:
                    for pp, cc, sh in zip(rows_p["period"], rows_p["cik"], rows_p["sh"]):
                        by_p.setdefault(pp, {})[int(cc)] = float(sh)
                ptr = passive_trend(by_p, periods, so_at)
                fams = [{"n": g, "sh": sh, "pct": r(sh / so * 100, 2) if so else None,
                         "dsh": (sh - grp_prv.get(g, 0)) if g in dcur else None,
                         "chg": (r((sh / grp_prv[g] - 1) * 100, 1) if grp_prv.get(g) and g in dcur else None)}
                        for g, sh in sorted(grp_cur.items(), key=lambda kv: -kv[1]) if g in passive_grp][:5]
                out["passive"] = {"trend": ptr, "families": fams, "net": out["flows"]["index"],
                                  "netPct": r(out["flows"]["index"] / so * 100, 2) if so else None}
                # shareholder base by style: % of shares outstanding held by each kind of investor
                if so:
                    sm = Counter()
                    for g, sh in grp_cur.items():
                        sm[STYLE_INDEX if g in passive_grp else style_of(g)] += sh
                    out["styleMix"] = [{"style": k, "pct": r(v / so * 100, 1), "n": sum(1 for g in grp_cur if (STYLE_INDEX if g in passive_grp else style_of(g)) == k)}
                                       for k, v in sm.most_common()]
                sec_name = sectors.get(sym)
                if sec_name:
                    # one share class per company, and never the stock's own other class
                    pool = one_class([s2 for s2 in best if s2 != sym], ciks, held_by_sym, ciks.get(sym))
                    peers, basis = industry_peers(sym, sic_of, [sym] + pool, mcap)
                    ok = set(pool)
                    in_sector = lambda: size_peers(sym, [s2 for _, s2 in by_sector.get(sec_name, []) if s2 in ok], mcap)  # noqa: E731
                    by_industry = bool(peers)
                    if not peers:
                        peers = in_sector()
                        basis = "size" if mcap.get(sym) else "breadth"
                    out["sector"] = sec_name
                    out["peers"] = peers
                    out["peerBasis"] = basis
                    out["targets"] = peer_targets(set(grp_cur), [group_set(best[s2], TARGET_MIN_VALUE) for s2 in peers], passive_all,
                                                  style_of=style_of)
                    if by_industry and len(out["targets"]) < SHORT_LIST:
                        out["targets"] = fill_targets(out["targets"], set(grp_cur), [group_set(best[s2], TARGET_MIN_VALUE) for s2 in in_sector()],
                                                      passive_all, style_of=style_of)
            except Exception as e:  # noqa: BLE001
                diag.setdefault("irErr", []).append(f"{sym}:{type(e).__name__}:{str(e)[:60]}")
            write(f"ownership/{sym}.json", su.rebase(out, u))   # one place works out every percentage
            all_syms.append(sym)
            n_ok += 1
            if sym in universe:
                done_core.append({"sym": sym, "name": out["name"], "issuer13f": issuers.get(cu), "inst": inst})
                record(f"13F {sym}", True, n=hold, note=f"cusip {cu} = {issuers.get(cu)}")
        except Exception as e:  # noqa: BLE001
            record(f"13F {sym}", False, error=f"{type(e).__name__}: {str(e)[:200]}")
    record("13F pages written", True, n=n_ok)
    record("13F IR extras failed", not diag.get("irErr"), n=len(diag.get("irErr", [])), note=str(diag.get("irErr", [])[:10]))
    with_cik = [x for x in diag["noShares"] if "(no CIK)" not in x]
    record("13F no share count", True, n=len(diag["noShares"]),
           note=f"{len(with_cik)} with an SEC CIK, e.g. {with_cik[:15]}")
    record("13F implausible share count", True, n=len(diag["tooHigh"]), note=str(diag["tooHigh"][:15]))
    record("13F implausible new/closed stakes skipped", True, n=len(diag["bigNew"]), note=str(diag["bigNew"][:15]))
    index = {"updated": now_iso(), "v": VERSION, "latestSet": newest, "periods": periods,
             "tickers": sorted(done_core, key=lambda x: list(universe).index(x["sym"])), "all": sorted(all_syms)}
    write("ownership/index.json", index)
    # a security that no longer has a current page keeps no file either: an old quarter must not stay published
    if len(all_syms) >= 5000:
        gone = [f for f in (DATA / "ownership").glob("*.json") if f.name != "index.json" and f.stem not in set(all_syms)]
        for f in gone:
            f.unlink()
        record("13F old pages retired", True, n=len(gone), note=", ".join(sorted(f.stem for f in gone)[:15]))
    return index
