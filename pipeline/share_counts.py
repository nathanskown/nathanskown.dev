"""Joins the evidence (share_facts) with the rules (share_units): one settled share count per ticker, used by the
quote pages, the ownership pages and the Screener alike. Nothing in the browser corrects a share count."""
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from . import share_facts as facts
from . import share_units as su
from . import src_sec as sec
from .net import read, record, write


def _filings(ciks, state, today, limit=400):
    """{cik: [{date, items}]}: recent 8-Ks, fetched only for the few companies whose count needs explaining."""
    cache = state.setdefault("eightK", {})
    due = [c for c in ciks if cache.get(str(c), {}).get("at") != today][:limit]

    def one(c):
        try:
            got = [{"date": f["filingDate"], "items": f.get("items") or ""} for f in sec.recent_filings(sec.submissions(c)) if f["form"].startswith("8-K")][:40]
        except Exception:  # noqa: BLE001 - no list tonight: the SEC count stands
            return c, None
        return c, got
    with ThreadPoolExecutor(3) as ex:
        for c, got in ex.map(one, due):
            if got is not None:
                cache[str(c)] = {"at": today, "f": got}
    return {c: cache.get(str(c), {}).get("f") or [] for c in ciks}


def units_for(ciks, first=(), hints=(), refs=None, prices=None, minutes=35, today=None, evidence=None):
    """{ticker: settled count (share_units.resolve)} for {ticker: cik}. refs / prices come from the Screener job, which
    saves them for the other jobs. evidence: (state, counts) already in hand, for tests and rebuilds."""
    today = today or date.today().isoformat()
    state, series = evidence or facts.collect(ciks, first=first, hints=hints, minutes=minutes)
    if refs is not None:
        state["refs"] = {s: [round(v[0]), v[1], v[2]] for s, v in refs.items() if s in ciks}
    if prices is not None:
        state["px"] = {s: v for s, v in prices.items() if v}
    refs, prices = state.get("refs") or {}, state.get("px") or {}
    out, same_cik = {}, {}
    for sym, cik in ciks.items():
        same_cik.setdefault(int(cik), []).append(sym)
    for sym, cik in ciks.items():
        cik = int(cik)
        old = sec.PREDECESSOR_CIK.get(cik)
        covers = (state["covers"].get(str(old), []) if old else []) + state["covers"].get(str(cik), [])
        ser = {k: sorted((series[k].get(old, []) if old else []) + series[k].get(cik, [])) for k in ("cover", "balance", "average")}
        u = su.resolve(sym, today, covers, ser, state["terms"].get(str(cik)), (state["splits"].get(sym) or {}).get("ev") or (),
                       refs.get(sym), prices.get(sym), (state.get("held") or {}).get(str(cik)))
        # a warrant, right or bank-issued note is not the company's shares: it gets no share count of its own
        listed = {su.norm(x.get("sym")): x.get("title") or "" for x in ((covers[-1].get("rows") or []) if covers else []) if x.get("sym")}
        other = "-" not in sym and su.norm(sym) not in listed and any(su.norm(s) in listed for s in same_cik[cik])
        if other or facts.IS_NOTE.search(listed.get(su.norm(sym), "")):
            u = dict(su.resolve(sym, today, []), why="This is a warrant, right or note of the company, not its shares.")
            refs.pop(sym, None)
        out[sym] = dict(u, today=today, cik=cik, incomplete=bool(state.get("incomplete")))
    # a class priced thousands of times higher (Berkshire A) counts by what it is worth in this class
    for sym, u in out.items():
        if not u.get("classes") or not u.get("all") or not prices.get(sym):
            continue
        raw = sum(n for _, n in u["classes"])
        extra = 0.0
        for other, n in u["classes"]:
            px = prices.get(other) or next((prices[s] for s in prices if su.norm(s) == su.norm(other)), None) if other else None
            k = px / prices[sym] if px else 1
            if su.norm(other) != su.norm(sym) and not 0.5 < k < 2:
                extra += n * (k - 1)
        if extra:
            u["all"] *= (raw + extra) / raw
            u["converted"] = True
    gap = [s for s, u in out.items() if u.get("all") and s in refs and prices.get(s) and not u["annual"]
           and refs[s][0] * (prices[s] / refs[s][2] if refs[s][2] else 1) / prices[s] / u["all"] - 1 > su.GAP]
    lists = _filings(sorted({out[s]["cik"] for s in gap}), state, today)
    for s in gap:
        out[s] = su.explain_gap(out[s], prices[s], refs[s], lists[out[s]["cik"]])
    for s, u in out.items():   # nothing usable at the SEC: Nasdaq's own market cap, said to be an estimate
        if not u.get("all") and refs.get(s) and prices.get(s) and su.days(refs[s][1], today) <= 120 and refs[s][2]:
            u.update(all=refs[s][0] / refs[s][2], date=refs[s][1], src="Nasdaq", est=True, own=None)
    if not evidence:
        write(facts.STATE, state)
    known = [u for u in out.values() if u.get("all")]
    record("share counts settled", True, n=len(known), note=f"of {len(out)}; {sum(1 for u in known if u['est'])} estimates, "
           f"{sum(1 for u in known if u['ratio'] != 1)} receipts, {sum(1 for u in known if u['splits'])} with a split")
    return out


def refresh_pages(units):
    """Rewrites the percentages of ownership pages whose settled count changed since they were built. The holdings,
    the quarter and the date the 13F data was read stay as they were. When SEC data is missing tonight, a page keeps
    its own figures rather than lose some."""
    n = 0
    for sym, u in units.items():
        own = read(f"ownership/{sym}.json")
        if not own or not own.get("trend"):
            continue
        new = su.rebase(own, u)
        known = [sum(1 for t in x["trend"] if t.get("inst") is not None) for x in (own, new)]
        if u.get("incomplete") and known[1] < known[0]:
            continue   # an SEC outage must not blank percentages that were already worked out
        if new != own:
            write(f"ownership/{sym}.json", new)
            n += 1
    record("ownership pages: share counts refreshed", True, n=n)
    return n
