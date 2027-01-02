// On-demand quote data for any US-listed ticker, served at /api/quote (routed from worker/index.js).
//   /api/quote?part=price&sym=AAPL           Yahoo prices, charts, stats, news       (cached 2 min in session, 15 min otherwise)
//   /api/quote?part=lite&sym=AAPL            just price, change, % and trade time    (cached 2 min)
//   /api/quote?part=fin&cik=320193           SEC XBRL quarterly financials, shares   (cached 12 h)
//   /api/quote?part=filings&cik=320193       SEC Form 4, 13D/G, 8-K                   (cached 1 h)
// The quote page calls all three in parallel and assembles the same shape the nightly
// pipeline writes for the core tickers. Three small calls keep each one inside the
// free plan's per-request limits (CPU time and 50 outbound requests). Pages that need only one price (watchlist,
// status, Fed and ownership pages) use part=lite: one small Yahoo call instead of five.

import { cacheError } from "./guard.js";
import { settle } from "./session.js";

const SEC_UA = "nathanskown.dev finance data bot skownclaude@agentmail.to";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";
const YAHOO = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const API_VERSION = 14; // bump when the output changes: new cache namespace, and the deploy check waits for it
const TTL = { price: 900, lite: 120, fin: 43200, filings: 3600 };
// Outbound requests one SEC part may make, retries included, so a cache miss can never hit the free plan's 50 cap
// (the cached submissions/concept fetches still count as requests).
const SEC_BUDGET = 40;

// During the NYSE session (with a few minutes either side) prices are kept only 2 minutes, so the edge cache doesn't
// stack another 15 on top of Yahoo's own ~15-minute delay (audit F-M12). Holidays fall back to the longer, harmless TTL.
export function inSessionNY(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday === "Sat" || p.weekday === "Sun") return false;
  const m = +p.hour * 60 + +p.minute;
  return m >= 9 * 60 + 25 && m <= 16 * 60 + 15;
}

const r = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
const json = (obj, status = 200, ttl = 0) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": ttl ? `public, max-age=${ttl}` : "no-store",
    },
  });

function spend(budget) {
  if (!budget) return;
  if (budget.left <= 0) { const err = new Error("request budget used up"); err.status = 429; throw err; }
  budget.left--;
}

async function getUp(url, { kind = "json", sec = false, cacheTtl = 0, timeout = 15000, budget = null } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const init = {
      headers: sec
        ? { "User-Agent": SEC_UA, "Accept-Encoding": "gzip, deflate" }
        : { "User-Agent": BROWSER_UA, Accept: "*/*", "Accept-Language": "en-US,en;q=0.9" },
      signal: ctl.signal,
    };
    if (cacheTtl) init.cf = { cacheTtl, cacheEverything: true };
    spend(budget);
    let res = await fetch(url, init);
    for (let k = 0; sec && (res.status === 403 || res.status === 429) && k < 2 && (!budget || budget.left > 0); k++) {
      await new Promise((ok) => setTimeout(ok, 1200 * (k + 1)));  // SEC rate limit: back off and retry
      spend(budget);
      res = await fetch(url, init);
    }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} ${url.slice(0, 100)}`);
      err.status = res.status;
      throw err;
    }
    return kind === "json" ? await res.json() : await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// run async jobs with limited concurrency (SEC asks for <= 10 requests a second)
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k]); } catch (e) { out[k] = null; }
    }
  });
  await Promise.all(workers);
  return out;
}

// ---------------------------------------------------------------- prices (Yahoo)
async function chart(sym, range, interval, events, cacheTtl = 0) {
  let last;
  for (const base of YAHOO) {
    try {
      const q = new URLSearchParams({ range, interval, includePrePost: "false" });
      if (events) q.set("events", events);
      const j = await getUp(`${base}/v8/finance/chart/${encodeURIComponent(sym)}?${q}`, { cacheTtl });
      const res = ((j.chart || {}).result || [])[0];
      if (!res) throw new Error(`no chart result for ${sym}`);
      const qt = ((res.indicators || {}).quote || [{}])[0];
      const t = [], c = [], v = [], days = [];
      (res.timestamp || []).forEach((ts, k) => {
        const close = (qt.close || [])[k];
        days.push([ts, close ?? null]);
        if (close === null || close === undefined) return;
        t.push(ts); c.push(close); v.push((qt.volume || [])[k] || 0);
      });
      const div = {};
      Object.values(((res.events || {}).dividends) || {}).forEach((d) => { div[d.date] = d.amount; });
      return { meta: res.meta || {}, t, c, v, days, div, splits: splitList((res.events || {}).splits) };
    } catch (e) { last = e; }
  }
  throw last;
}

function sliceSince(t, c, since) {
  let i = t.findIndex((x) => x >= since);
  if (i < 0) i = t.length;
  return [t.slice(i), c.slice(i)];
}

function rssItems(xml) {
  const clean = (s) => (s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ").trim();
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (name) => { const x = m[1].match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return x ? clean(x[1]) : ""; };
    const pub = tag("pubDate");
    const d = pub ? new Date(pub) : null;
    const item = { title: tag("title"), link: tag("link"), published: d && !isNaN(d) ? d.toISOString().replace(/\.\d{3}Z$/, "+00:00") : null };
    if (item.title && item.link) out.push(item);
  }
  return out;
}

/* Splits of the last 800 days as [day, new shares per old share], oldest first: the page puts an SEC share count dated
   before a split into today's units with these. */
export function splitList(ev, now = Date.now()) {
  const day = (s) => new Date(s * 1000).toISOString().slice(0, 10);
  return Object.values(ev || {}).filter((x) => x && x.date > 0 && x.numerator > 0 && x.denominator > 0 && x.numerator !== x.denominator
    && x.date * 1000 <= now && now - x.date * 1000 <= 800 * 86400000)
    .map((x) => [day(x.date), x.numerator / x.denominator]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/* Trailing-year dividends per share, split into regular and special. A payment is special when it is more than
   2.5x the median of the (up to) four payments before it, which a one-step raise never is. */
export function splitDividends(div, now) {
  const pays = Object.entries(div || {}).map(([ts, a]) => [+ts, +a]).filter(([, a]) => a > 0).sort((x, y) => x[0] - y[0]);
  let regular = 0, special = 0;
  pays.forEach(([ts, a], k) => {
    const prev = pays.slice(Math.max(0, k - 4), k).map((p) => p[1]).sort((x, y) => x - y);
    const med = prev.length ? (prev[(prev.length - 1) >> 1] + prev[prev.length >> 1]) / 2 : null;
    const isSpecial = med !== null && a > 2.5 * med;
    if (ts >= now - 365 * 86400) { if (isSpecial) special += a; else regular += a; }
  });
  return { regular, special };
}

/* Daily bars can lag the quote (Yahoo posts a day's close late, and our copy can be 15 minutes old), so a chart could
   end a day before the price above it. This ends the bars on the quote itself: same New York day, replace the last
   bar; later day, add one. */
export function endOnQuote(t, c, quote) {
  if (!t.length || !(quote.price > 0) || !(quote.time > t[t.length - 1])) return [t, c];
  const day = (s) => new Date(s * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const keep = day(t[t.length - 1]) === day(quote.time) ? -1 : undefined;
  return [[...t.slice(0, keep), quote.time], [...c.slice(0, keep), quote.price]];
}

export async function partPrice(sym) {
  const [d1, d5, y5, spx, news] = await Promise.allSettled([
    // the S&P 500's 5-year series only feeds beta, so one copy a few hours old is fine for every ticker
    chart(sym, "1d", "5m"), chart(sym, "5d", "30m"), chart(sym, "5y", "1d", "div,split", 900), chart("^GSPC", "5y", "1d", null, 21600),
    getUp(`https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(sym)}&region=US&lang=en-US`, { kind: "text", cacheTtl: 900 }),
  ]);
  if (d1.status !== "fulfilled") throw new Error(`price unavailable: ${d1.reason && d1.reason.message}`);
  const quote = quoteOf(d1.value, y5.status === "fulfilled" ? y5.value.days : []);
  // every step-th point, counted back from the newest so the last one is always kept
  const pack = (t, c, step = 1) => { const on = (_, k) => (t.length - 1 - k) % step === 0; return { t: t.filter(on), c: c.filter(on).map((x) => r(x, 3)) }; };
  const charts = { "1D": pack(d1.value.t, d1.value.c) };
  if (d5.status === "fulfilled") charts["5D"] = pack(d5.value.t, d5.value.c);
  const stats = { hi52: quote.hi52, lo52: quote.lo52, divYield: 0, avgVol3m: null, beta: null };
  let ytd = null, y1 = null;
  if (y5.status === "fulfilled") {
    const { t, c, v, div } = y5.value;
    const now = Date.now() / 1000;
    // the year of the last session, not the calendar's: from Jan 1 until the first session of the new year there is no
    // new year to measure, and the last close is still the old year's (the screener's rule, pipeline/src_screen.py)
    const lastBar = t.filter((x, i) => c[i] && x <= (quote.time || Infinity)).pop() || now;
    const yearStart = Date.UTC(new Date(lastBar * 1000).getUTCFullYear(), 0, 1) / 1000;
    const [ct, cc] = endOnQuote(t, c, quote);
    for (const [key, days] of [["1M", 31], ["6M", 183]]) charts[key] = pack(...sliceSince(ct, cc, now - days * 86400));
    // the line starts at last year's final close, the base of `ytd` below, so the chart's % and the site's agree
    const y0 = ct.findIndex((x) => x >= yearStart);
    charts.YTD = pack(...(y0 > 0 ? [ct.slice(y0 - 1), cc.slice(y0 - 1)] : sliceSince(ct, cc, yearStart)));
    charts["5Y"] = pack(ct, cc, 5);
    const px = quote.price;
    const k0 = t.findIndex((x) => x >= yearStart);
    const priorClose = k0 > 0 ? c[k0 - 1] : null;
    if (px && priorClose) ytd = (px / priorClose - 1) * 100;
    // same rule as the pipeline's year_return (pipeline/src_screen.py): the first close on or after one year before the
    // last bar, so the quote page, peer table and screener show one 1Y figure (audit F-H4: 21.95% vs 21.7% for Costco)
    // anchor on the bar of the quote's own session: before the open Yahoo can already list an empty bar for today
    const qt = quote.time || Infinity, last = t.filter((x, i) => x <= qt && c[i]).pop() || t[t.length - 1], from = last - 365 * 86400;
    const kb = t.findIndex((x, i) => x >= from && c[i]);
    charts["1Y"] = pack(...sliceSince(ct, cc, kb >= 0 ? t[kb] : from));   // starts on that same close, so the chart's % is y1
    if (px && kb >= 0 && t[0] <= from + 7 * 86400) y1 = (px / c[kb] - 1) * 100;
    // special dividends (Costco's $15 or $30 one-offs) would swamp the yield; split them out (same rule as pipeline/jobs.py)
    const { regular, special } = splitDividends(div, now);
    stats.dividends = div || {};
    stats.divYield = px && regular ? r((regular / px) * 100, 2) : 0;
    stats.divSpecial = special ? r(special, 2) : 0;
    const vols = v.slice(-63).filter(Boolean);
    stats.avgVol3m = vols.length ? r(vols.reduce((a, x) => a + x, 0) / vols.length, 0) : null;
    if (spx.status === "fulfilled" && t.length > 300) {
      // weekly returns vs the S&P 500 over 5 years, sampled on the same trading days
      const day = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
      const spByDay = new Map(spx.value.t.map((ts, k) => [day(ts), spx.value.c[k]]));
      const pts = [];
      for (let k = 0; k < t.length; k++) { const s0 = spByDay.get(day(t[k])); if (s0) pts.push([c[k], s0]); }
      const pairs = [];
      for (let k = 5; k < pts.length; k += 5) pairs.push([pts[k][0] / pts[k - 5][0] - 1, pts[k][1] / pts[k - 5][1] - 1]);
      if (pairs.length > 30) {
        const mx = pairs.reduce((a2, p2) => a2 + p2[1], 0) / pairs.length, my = pairs.reduce((a2, p2) => a2 + p2[0], 0) / pairs.length;
        let cov = 0, vr = 0;
        for (const [y, x] of pairs) { cov += (x - mx) * (y - my); vr += (x - mx) ** 2; }
        stats.beta = vr ? r(cov / vr, 2) : null;
      }
    }
  }
  const newsItems = news.status === "fulfilled" ? rssItems(news.value).slice(0, 6) : [];
  // which optional pieces failed, by name only (the reasons, with upstream addresses, stay in the Worker log)
  const errors = [["5d", d5], ["5y", y5], ["news", news]].filter(([, x]) => x.status === "rejected").map(([k]) => k);
  if (errors.length) console.warn("quote price partial", sym, [d5, y5, news].filter((x) => x.status === "rejected").map((x) => String(x.reason && x.reason.message).slice(0, 140)));
  return { sym, updated: nowIso(), quote, charts, stats, ytd: r(ytd, 2), y1: r(y1, 2), splits: y5.status === "fulfilled" ? y5.value.splits : null, news: newsItems, errors };
}

function quoteOf(ch, days) {
  const m = ch.meta;
  const { price, time, prev } = settle(ch, days, 6);
  const chg = price !== null && prev ? price - prev : null;
  return {
    price: r(price, 4), prev: r(prev, 4), chg: r(chg, 4), pct: chg !== null && prev ? r((chg / prev) * 100, 3) : null,
    time, currency: m.currency ?? null, hi52: r(m.fiftyTwoWeekHigh, 4), lo52: r(m.fiftyTwoWeekLow, 4),
    name: m.longName || m.shortName || null, exch: m.fullExchangeName || m.exchangeName || null, type: m.instrumentType || null,
  };
}

// one price: a single 5-day chart call (one bar a day keeps it small), so the change is measured against a dated close. Same field names as part=price's quote.
async function partLite(sym) {
  let ch, q;
  try {
    ch = await chart(sym, "5d", "1d");
    // a 5-day call's own "previous close" is the one before the five days, so only the bars count here
    q = quoteOf({ ...ch, meta: { ...ch.meta, chartPreviousClose: null, previousClose: null } }, ch.days);
    if (q.prev === null) q = quoteOf(await chart(sym, "1d", "1d"), ch.days);   // yesterday's bar is not filled in yet
  } catch (e) { throw new Error(`price unavailable: ${e && e.message}`); }
  if (q.price === null) throw new Error("price unavailable: empty");
  return { sym, updated: nowIso(), quote: { price: q.price, prev: q.prev, chg: q.chg, pct: q.pct, time: q.time, currency: q.currency, name: q.name } };
}

// ---------------------------------------------------------------- financials (SEC XBRL)
const REV = ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
  "RevenuesNetOfInterestExpense", "RevenueFromContractWithCustomerIncludingAssessedTax"];
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

const ODD = [];
function quarters(units, label = "") {
  const q = {}, fy = {}, ytd9 = {};
  if (!Array.isArray(units)) {  // SEC sometimes returns an unexpected shape; skip it rather than fail
    if (units) ODD.push(`${label}:${typeof units}:${JSON.stringify(units).slice(0, 80)}`);
    return q;
  }
  for (const f of units) {
    if (!f.start || !["10-Q", "10-K", "10-Q/A", "10-K/A"].includes(f.form)) continue;
    const n = days(f.start, f.end);
    if (n >= 80 && n <= 100) q[f.end] = f.val;
    else if (n >= 350 && n <= 380) fy[f.end] = [f.val, f.start];
    else if (n >= 230 && n <= 300) ytd9[f.end] = [f.val, f.start];   // wide: 52/53-week filers (Costco) report 36-week year-to-date
  }
  for (const [end, [val, start]] of Object.entries(fy)) {
    if (end in q) continue;
    const nine = Object.entries(ytd9).find(([e, [, s]]) => s === start && days(e, end) >= 70 && days(e, end) <= 130);
    if (nine) q[end] = val - nine[1][0];
  }
  return q;
}


// Fourth-quarter EPS is not tagged on its own in the 10-K. Subtracting the nine-month EPS from the annual EPS drifts by a cent
// because the share counts differ, so derive it as fourth-quarter net income over fourth-quarter weighted shares instead.
function q4Shares(units) {
  const out = {};
  if (!Array.isArray(units)) return out;
  const fy = [], ytd = [];
  for (const f of units) {
    if (!f.start || !["10-K", "10-K/A", "10-Q", "10-Q/A"].includes(f.form)) continue;
    const n = days(f.start, f.end);
    if (n >= 350 && n <= 380) fy.push(f); else if (n >= 230 && n <= 300) ytd.push(f);
  }
  for (const a of fy) {
    const b = ytd.find((y) => y.start === a.start && days(y.end, a.end) >= 70 && days(y.end, a.end) <= 130);
    // the fourth quarter's weighted share count, weighting by period length (Costco's Q4 is 16 weeks, not 13)
    if (b) { const w = days(b.start, b.end) / days(a.start, a.end), q = (a.val - w * b.val) / (1 - w); if (Math.abs(q / a.val - 1) < 0.03) out[a.end] = q; }   // sanity band: share counts barely move in a quarter
  }
  return out;
}
const directEnds = (units) => new Set(Array.isArray(units) ? units.filter((f) => f.start && days(f.start, f.end) >= 80 && days(f.start, f.end) <= 100).map((f) => f.end) : []);

async function concept(cik, ns, tag, budget) {
  try {
    const j = await getUp(`https://data.sec.gov/api/xbrl/companyconcept/CIK${String(cik).padStart(10, "0")}/${ns}/${tag}.json`,
      { sec: true, cacheTtl: 43200, budget });
    return j.units || {};
  } catch (e) {
    if (e.status === 404) return null; // company never reported this tag: normal
    if (e.status === 403 || e.status === 429) { LIMITED.n++; return null; }
    throw e;
  }
}
const LIMITED = { n: 0 };

async function partFin(cik) {
  ODD.length = 0;
  // primary tags in parallel; fall back to older revenue tags only when needed
  LIMITED.n = 0;
  const budget = { left: SEC_BUDGET };
  const tags = [["us-gaap", REV[0]], ["us-gaap", REV[1]], ["us-gaap", "GrossProfit"], ["us-gaap", "OperatingIncomeLoss"],
    ["us-gaap", "NetIncomeLoss"], ["us-gaap", "EarningsPerShareDiluted"], ["dei", "EntityCommonStockSharesOutstanding"],
    ["us-gaap", "WeightedAverageNumberOfDilutedSharesOutstanding"]];
  const [rev1, rev2, gp, op, ni, eps, shares, dil] = await pool(tags, 3, ([ns, tag]) => concept(cik, ns, tag, budget));
  const merge = (...unitsList) => {
    const out = {};
    for (const u of unitsList) if (u) for (const [e, v] of Object.entries(quarters(u))) if (!(e in out)) out[e] = v;
    return out;
  };
  let revQ = merge(rev1 && rev1.USD, rev2 && rev2.USD);
  const latest = Object.keys(revQ).sort().pop();
  if (!latest || days(latest, new Date().toISOString().slice(0, 10)) > 400) {
    const more = await pool(REV.slice(2), 3, (t) => concept(cik, "us-gaap", t, budget));
    revQ = merge(rev1 && rev1.USD, rev2 && rev2.USD, ...more.map((u) => u && u.USD));
  }
  let epsU = eps && eps["USD/shares"];
  if (!epsU) {
    const alt = await concept(cik, "us-gaap", "EarningsPerShareBasic", budget);
    epsU = alt && alt["USD/shares"];
  }
  const epsSeries = merge(epsU);
  const sh4 = q4Shares(dil && dil.shares), direct = directEnds(epsU);
  const niQ = merge(ni && ni.USD);
  for (const e of Object.keys(epsSeries)) {
    if (!direct.has(e) && sh4[e] > 0 && niQ[e] > 0) epsSeries[e] = niQ[e] / sh4[e];
  }
  const gpQ = merge(gp && gp.USD);
  // no GrossProfit tag on recent quarters (Costco reports merchandise costs instead): revenue minus cost of sales
  const recentRev = Object.keys(revQ).sort().slice(-4);
  if (recentRev.length && recentRev.every((e) => gpQ[e] == null)) {
    const cost = await concept(cik, "us-gaap", "CostOfGoodsAndServicesSold", budget).catch(() => null);
    const cq = merge(cost && cost.USD);
    for (const [e, c] of Object.entries(cq)) if (gpQ[e] == null && revQ[e]) gpQ[e] = revQ[e] - c;
  }
  const series = { rev: revQ, gp: gpQ, op: merge(op && op.USD), ni: merge(ni && ni.USD), eps: epsSeries };
  // only recent quarters: some filers stopped using the standard tags years ago, and old numbers shown
  // as "latest" would mislead
  const cutoff = new Date(Date.now() - 548 * 86400000).toISOString().slice(0, 10);
  const allEnds = [...new Set([...Object.keys(series.rev), ...Object.keys(series.ni)])].sort();
  const ends = allEnds[allEnds.length - 1] >= cutoff ? allEnds.slice(-8) : [];
  const qs = ends.map((e) => ({ end: e, rev: series.rev[e] ?? null, gp: series.gp[e] ?? null, op: series.op[e] ?? null, ni: series.ni[e] ?? null, eps: series.eps[e] ?? null }));
  const byEnd = Object.fromEntries(qs.map((x) => [x.end, x]));
  const fin = qs.slice(-5).map((x) => {
    const ya = Date.parse(x.end) - 365 * 86400000;
    let prev = null;
    for (const y of Object.values(byEnd)) if (!prev || Math.abs(Date.parse(y.end) - ya) < Math.abs(Date.parse(prev.end) - ya)) prev = y;
    const yoy = prev && Math.abs(Date.parse(prev.end) - ya) < 20 * 86400000 && prev.rev && x.rev ? (x.rev / prev.rev - 1) * 100 : null;
    return { end: x.end, rev: x.rev ? r(x.rev / 1e6, 1) : null, revYoY: r(yoy, 1), gm: x.gp && x.rev ? r((x.gp / x.rev) * 100, 1) : null,
      op: x.op ? r(x.op / 1e6, 1) : null, ni: x.ni ? r(x.ni / 1e6, 1) : null, eps: r(x.eps, 2) };
  });
  // trailing twelve months only from four back-to-back quarters, the newest ending in the last 200 days; a gap would
  // silently pull in a quarter from over a year ago (same rule as pipeline/src_sec.py financials)
  const last4 = qs.slice(-4);
  const run = last4.length === 4 && days(last4[0].end, last4[3].end) >= 250 && days(last4[0].end, last4[3].end) <= 300
    && days(last4[3].end, new Date().toISOString().slice(0, 10)) <= 200;
  const eps4 = run ? last4.map((x) => x.eps).filter((x) => x !== null) : [];
  const ni4 = run ? last4.map((x) => x.ni).filter((x) => x !== null) : [];
  // shares: largest cover-page count on the latest date (multi-class filers report one line per class)
  let so = null, soEnd = null, soForm = null;
  for (const f of Array.isArray(shares && shares.shares) ? shares.shares : []) {
    if (!soEnd || f.end > soEnd) { soEnd = f.end; so = f.val; soForm = f.form; } else if (f.end === soEnd) so = Math.max(so, f.val);
  }
  if (soEnd && soEnd < cutoff) { so = null; soEnd = null; }
  const dq = quarters((dil && dil.shares) || []);
  let dEnd = Object.keys(dq).sort().pop();
  if (dEnd && dEnd < cutoff) dEnd = null;
  return { cik, updated: nowIso(), fin, epsTTM: eps4.length === 4 ? r(eps4.reduce((a, x) => a + x, 0), 3) : null,
    niTTM: ni4.length === 4 ? ni4.reduce((a, x) => a + x, 0) : null, shares: so, sharesAsOf: soEnd, annual: /^(20|40)-F/.test(soForm || ""), diluted: dEnd ? dq[dEnd] : null,
    staleTags: allEnds.length > 0 && !ends.length && !LIMITED.n, oddShapes: ODD.length, rateLimited: LIMITED.n };
}

// ---------------------------------------------------------------- filings (SEC)
const CODES = { P: "Open-market buy", S: "Sale", M: "Option exercise", A: "Award / grant", F: "Tax withholding",
  G: "Gift", D: "Disposition to issuer", C: "Conversion", X: "Option exercise" };
const furl = (cik, acc, doc = "") => `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, "")}/${doc}`;
const xv = (s, path) => {
  // tiny XML reader for Form 4: path like "transactionCoding/transactionCode"
  let cur = s;
  for (const p of path.split("/")) {
    const m = cur.match(new RegExp(`<${p}(?:\\s[^>]*)?>([\\s\\S]*?)</${p}>`));
    if (!m) return null;
    cur = m[1];
  }
  const val = cur.match(/<value>([\s\S]*?)<\/value>/);
  return (val ? val[1] : cur).trim() || null;
};
const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
// SEC lists people surname first ("LEVINSON ARTHUR D"): show first name first, drop honorifics filers type in
// ("JEWELL SARAH MR SALLY" → "Sarah Sally Jewell"); companies and trusts keep their order. Same rule as
// pipeline/src_sec.py person_name() (audit F-L).
const ENTITY_RE = /\b(llc|inc|corp|corporation|trust|lp|l\.p\.|fund|capital|holdings?|partners|ltd|plc|group|management|company|co|foundation|bank|n\.a\.|ag|sa)\b/i;
const HONORIFIC = new Set(["mr", "mrs", "ms", "miss", "mx", "dr", "hon", "sir", "dame", "prof", "rev"]);
const SUFFIX = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "md", "phd"]);
export function personName(raw) {
  const s = String(raw || "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const nice = s === s.toUpperCase() || s === s.toLowerCase() ? titleCase(s) : s;
  if (ENTITY_RE.test(s)) return nice;
  let parts = nice.split(" ").filter((x) => !HONORIFIC.has(x.toLowerCase().replace(/\.$/, "")));
  if (!parts.length) parts = nice.split(" ");
  if (parts.length < 2) return parts.join(" ");
  const suffix = SUFFIX.has(parts[parts.length - 1].toLowerCase()) && parts.length > 2 ? [parts.pop()] : [];
  return parts.slice(1).concat(parts.slice(0, 1), suffix).join(" ");
}

// true when footnote text says the trade was under a Rule 10b5-1 plan; negated sentences don't count (pipeline/src_sec.py plan_note)
export function planNote(text) {
  return String(text || "").split(/(?<=[.;])\s+/).some((s) => s.toLowerCase().replace(/\s/g, "").includes("10b5-1") && !/\b(not|no|neither|nor|without)\b/i.test(s));
}

async function form4(cik, f, budget) {
  const doc = f.primaryDocument.replace(/^xsl[^/]+\//, "");
  const x = await getUp(furl(cik, f.accessionNumber, doc), { kind: "text", sec: true, cacheTtl: 86400 * 30, budget });
  return form4Rows(cik, x, f.filingDate).map((t) => ({ ...t, acc: f.accessionNumber }));
}

// rows of one Form 4. A company's filing list also holds the Form 4s it filed about its own trades in other companies
// (Berkshire's purchases, say): those name another issuer and are not insider trades in this stock (same rule as pipeline/src_sec.py).
export function form4Rows(cik, x, filed) {
  const issuer = (x.match(/<issuerCik>\s*(\d+)\s*<\/issuerCik>/) || [])[1];
  if (issuer && +issuer !== +cik) return [];
  // a filing can list several reporting owners (a fund and its manager): show them all, two at most by name
  const owners = [...x.matchAll(/<rptOwnerName>([\s\S]*?)<\/rptOwnerName>/g)].map((m) => personName(m[1].trim())).filter(Boolean);
  const owner = (owners.slice(0, 2).join(" & ") || "?") + (owners.length > 2 ? ` +${owners.length - 2}` : "");
  const rel = (x.match(/<reportingOwnerRelationship>([\s\S]*?)<\/reportingOwnerRelationship>/) || [])[1] || "";
  const yes = (t) => ["1", "true"].includes((xv(rel, t) || "").toLowerCase());
  const role = xv(rel, "officerTitle") || (yes("isDirector") ? "Director" : yes("isTenPercentOwner") ? "10% owner" : null);
  const notes = {};
  for (const m of x.matchAll(/<footnote\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/footnote>/g)) notes[m[1]] = m[2];
  const box = ["1", "true"].includes((xv(x, "aff10b5One") || "").toLowerCase());
  const out = [];
  for (const m of x.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)) {
    const t = m[1];
    const code = xv(t, "transactionCoding/transactionCode"), sh = xv(t, "transactionAmounts/transactionShares");
    if (!code || !sh) continue;
    let px = xv(t, "transactionAmounts/transactionPricePerShare");
    // only the footnotes this row points to; "not pursuant to a 10b5-1 plan" doesn't count
    const refs = [...t.matchAll(/<footnoteId\s+id="([^"]+)"/g)].map((m) => m[1]);
    const plan = box || planNote(refs.length ? refs.map((id) => notes[id] || "").join(" ") : Object.values(notes).join(" "));
    const foreign = /\b(?:pesos?|ARS|BRL|EUR|JPY|TWD|MXN|CNY|reais|euros?|yen|yuan)\b/i.test((refs.length ? refs.map(id => notes[id]) : Object.values(notes)).join(" "));
    if (foreign) px = null;
    out.push({ name: owner, nameFmt: "first-last", role, foreign, code, type: CODES[code] || code, plan, shares: r(+sh, 0), price: px ? r(+px, 2) : null,
      ad: xv(t, "transactionAmounts/transactionAcquiredDisposedCode"), date: xv(t, "transactionDate"), filed,
      left: r(+(xv(t, "postTransactionAmounts/sharesOwnedFollowingTransaction") || NaN), 0), direct: xv(t, "ownershipNature/directOrIndirectOwnership") === "D" });
  }
  return out;
}

/* Count a trade once: related owners each file their own Form 4 for the same sale, and a parent can report the whole
   block as one line. Same rule as one_report in pipeline/src_sec.py, where it is explained. */
export function oneReport(rows) {
  const by = new Map(), drop = new Set();
  for (const x of rows) { const k = [x.date, x.code, x.price].join("|"); by.set(k, [...(by.get(k) || []), x]); }
  for (const xs of by.values()) {
    const accs = [...new Set(xs.map((x) => x.acc))];
    if (!/^[PS]$/.test(xs[0].code) || !xs[0].price || accs.length < 2) continue;
    for (const x of xs) for (const acc of accs) {
      const parts = acc === x.acc ? [] : xs.filter((y) => y.acc === acc);
      if (parts.length > 1 && !x.direct && Number.isFinite(x.left) && Math.abs(parts.reduce((a, y) => a + y.shares, 0) - x.shares) < 1
        && x.left >= parts.reduce((a, y) => a + (y.left || 0), 0)) drop.add(x);
    }
    const seen = new Map();
    for (const x of xs.filter((y) => !drop.has(y)).sort((a, b) => b.direct - a.direct)) {
      if (!Number.isFinite(x.left)) continue;
      const k = x.shares + "|" + x.left, first = seen.get(k);
      if (!first) seen.set(k, x); else if (first.acc !== x.acc) drop.add(x);
    }
  }
  return rows.filter((x) => !drop.has(x)).map(({ acc, left, direct, ...x }) => x);
}

// [filer name, subject company CIK] from a 13D/G index header (same rule as pipeline/src_sec.py filed_by). A company's
// filing list also holds the 13D/Gs it filed about stakes in other companies; those are not holders of this stock.
export function filedBy(hdr) {
  hdr = hdr || "";
  const block = (label) => { const m = hdr.match(new RegExp(label + ":([\\s\\S]*?)(?=SUBJECT COMPANY:|FILED BY:|$)")); return m ? m[1] : ""; };
  const n = block("FILED BY").match(/COMPANY CONFORMED NAME:\s*([^\n<]+)/);
  const k = block("SUBJECT COMPANY").match(/CENTRAL INDEX KEY:\s*(\d+)/);
  return [n ? n[1].trim() : null, k ? +k[1] : null];
}

// the press-release exhibit in an EDGAR filing index page: EX-99.1 (or EX-99 / EX-99.01), else the first EX-99.x
function exhibit99(html) {
  const rows = [];
  for (const m of String(html || "").matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const href = /href="(\/Archives\/[^"]+)"/.exec(m[1]);
    const t = [...m[1].matchAll(/<td[^>]*>([^<]*)<\/td>/gi)].map((c) => c[1].trim().toUpperCase()).find((c) => c.startsWith("EX-99"));
    if (href && t) rows.push([t, "https://www.sec.gov" + href[1]]);
  }
  const best = rows.find(([t]) => /^EX-99(\.0?1)?$/.test(t)) || rows[0];
  return best ? best[1] : null;
}

// The company's announced, unfinished merger, from its own filing list, or null. Same rule as pending_deal in
// pipeline/src_sec.py: an 8-K with item 1.01 alone can be any contract, so it counts only with merger papers behind it
// (a merger proxy or tender offer in the next 200 days, or soliciting material within 4 days, unless the
// shareholder meeting of an earlier proxy is still ahead or 200 days have passed with no merger proxy).
const VOTE = /^(DEFM14A|PREM14A|DEFM14C|PREM14C|SC TO-T|SC 14D9)/;
export function pendingDeal(filings, now) {
  const items = (f) => String(f.items || "").split(",").map((x) => x.trim());
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const news = filings.filter((f) => f.form === "8-K" && items(f).includes("1.01")).sort((a, b) => b.filingDate.localeCompare(a.filingDate));
  for (const f of news) {
    if (days(f.filingDate, now) > 540) return null;
    const gap = (x) => days(f.filingDate, x.filingDate);
    const early = days(f.filingDate, now) <= 200 && !filings.some((x) => x.form === "DEF 14A" && gap(x) >= -120 && gap(x) <= 4
      && (x.reportDate ? x.reportDate >= f.filingDate : gap(x) >= -45));   // a proxy's report date is its meeting day
    if (!filings.some((x) => (VOTE.test(x.form) && gap(x) >= 0 && gap(x) <= 200) || (early && x.form === "DEFA14A" && gap(x) >= 0 && gap(x) <= 4))) continue;
    const over = filings.some((x) => gap(x) > 0 && ((x.form === "8-K" && items(x).some((i) => i === "1.02" || i === "2.01" || i === "5.01")) || /^(15-12|25)/.test(x.form)));
    return over ? null : f;
  }
  return null;
}
// the cash price per share a merger release states, or null unless it states exactly one
export function dealCash(html) {
  const t = String(html || "").replace(/<[^>]+>/g, " ").replace(/&#160;|&nbsp;|\s+/g, " ");
  const seen = new Set([...t.matchAll(/\$\s?(\d[\d,]*\.?\d*) (?:in cash )?per share(?: of [\w ]{0,40})?,? in cash/g)].map((m) => +m[1].replace(/,/g, "")));
  return seen.size === 1 ? [...seen][0] : null;
}

async function partFilings(cik) {
  const budget = { left: SEC_BUDGET };
  const sub = await getUp(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`, { sec: true, cacheTtl: 3600, budget });
  const rec = (sub.filings || {}).recent || {};
  const n = (rec.form || []).length;
  const filings = [];
  for (let k = 0; k < n; k++) filings.push({ form: rec.form[k], accessionNumber: rec.accessionNumber[k], filingDate: rec.filingDate[k],
    reportDate: rec.reportDate[k], primaryDocument: rec.primaryDocument[k], items: rec.items ? rec.items[k] : "" });
  // 1 + 20 + 6 + 2 = 29 requests when nothing is retried; retries stop when the budget is used up
  // every Form 4 filed in the last year, 20 at most (the request budget), so the 12-month totals cover the year
  const since = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  const f4All = filings.filter((f) => f.form === "4" && f.filingDate >= since), f4 = f4All.slice(0, 20);
  const big = filings.filter((f) => /^(SC 13[DG]|SCHEDULE 13[DG])/i.test(f.form)).slice(0, 6);
  const [txs, hdrs] = await Promise.all([
    pool(f4, 3, (f) => form4(cik, f, budget)),
    pool(big, 2, (f) => getUp(furl(cik, f.accessionNumber, `${f.accessionNumber}-index-headers.html`), { kind: "text", sec: true, cacheTtl: 86400 * 30, budget })),
  ]);
  // results 8-Ks (item 2.02): link the press release itself (exhibit 99.1), read from the filing index; newest 2 at most
  const eightK = filings.filter((f) => f.form === "8-K").slice(0, 6).map((f) => ({ date: f.filingDate, items: f.items, url: furl(cik, f.accessionNumber, f.primaryDocument), release: null }));
  const results = filings.filter((f) => f.form === "8-K").slice(0, 6).map((f, i) => [f, i]).filter(([f]) => /(^|,)\s*2\.02/.test(f.items || "")).slice(0, 2);
  await Promise.all(results.map(async ([f, i]) => {
    try {
      const html = await getUp(furl(cik, f.accessionNumber, `${f.accessionNumber}-index.htm`), { kind: "text", sec: true, cacheTtl: 86400 * 30, budget });
      eightK[i].release = exhibit99(html);
    } catch (e) { /* keep the cover-form link */ }
  }));
  let deal = null;
  const df = pendingDeal(filings, new Date().toISOString().slice(0, 10));
  if (df) {
    deal = { date: df.filingDate, url: furl(cik, df.accessionNumber, df.primaryDocument), cash: null };
    try {
      const rel = exhibit99(await getUp(furl(cik, df.accessionNumber, `${df.accessionNumber}-index.htm`), { kind: "text", sec: true, cacheTtl: 86400 * 30, budget }));
      if (rel) { deal.url = rel; deal.cash = dealCash(await getUp(rel, { kind: "text", sec: true, cacheTtl: 86400 * 30, budget })); }
    } catch (e) { /* keep the link to the 8-K, without terms */ }
  }
  const ins = oneReport(txs.flat().filter(Boolean)).sort((a, b) => String(b.date || b.filed).localeCompare(String(a.date || a.filed)));
  const cutoff = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  const yr = ins.filter((x) => (x.date || x.filed) >= cutoff);
  const buys = yr.filter((x) => x.code === "P"), sells = yr.filter((x) => x.code === "S");
  const val = (xs) => xs.reduce((a, x) => a + (x.shares || 0) * (x.price || 0), 0);
  const holders5 = big.map((f, k) => {
    const [name, subject] = filedBy(hdrs[k]);
    if (subject && subject !== +cik) return null;   // the company's own filing about a stake in another company
    return { form: f.form, date: f.filingDate, filer: name ? titleCase(name) : null, pct: null,
      activist: /13D/i.test(f.form), url: furl(cik, f.accessionNumber, f.primaryDocument) };
  }).filter(Boolean);
  return {
    cik, updated: nowIso(), name: sub.name, sic: sub.sicDescription || null, tickers: sub.tickers || [], exchanges: sub.exchanges || [],
    insider: { rows: ins.filter((x) => ["P", "S", "M", "A", "F"].includes(x.code)).slice(0, 12), net: yr.some((x) => x.foreign) ? null : r(val(buys) - val(sells), 0),
      // every open-market trade of the year, compact, so the page can check each price before adding it up
      trades: yr.filter((x) => x.code === "P" || x.code === "S").map((x) => [x.date || x.filed, x.code, x.shares, x.price, x.foreign ? 1 : 0]),
      buyers: new Set(buys.map((x) => x.name)).size, sellers: new Set(sells.map((x) => x.name)).size,
      sales: sells.length, planSales: sells.filter((x) => x.plan).length, formsRead: txs.filter(Boolean).length,
      formsInYear: f4All.length, since: cutoff, hasData: ins.length > 0 },
    holders5,
    eightK,
    deal,
  };
}

// ---------------------------------------------------------------- handler
// internal error text -> the short code the browser gets (never an upstream address or message)
export function errorCode(msg) {
  msg = String(msg || "");
  if (/price unavailable/.test(msg)) return /HTTP 404|no chart result/.test(msg) ? "unknown_symbol" : "price_unavailable";
  return /rate|429|budget/i.test(msg) ? "rate_limited" : "upstream_unavailable";
}

export async function handleQuote(request, ctx) {
  if (request.method !== "GET") return json({ error: "GET only" }, 405);
  const url = new URL(request.url);
  const part = url.searchParams.get("part") || "";
  // share classes are written BRK.B on most sites but BRK-B at Yahoo
  const sym = (url.searchParams.get("sym") || "").toUpperCase().trim().replace(/^([A-Z]{1,6})[./]([A-Z]{1,2})$/, "$1-$2");
  const cik = url.searchParams.get("cik") || "";
  const bySym = part === "price" || part === "lite";
  if (!(part in TTL)) return json({ error: "part must be price, lite, fin or filings" }, 400);
  if (bySym && !/^[A-Z0-9^][A-Z0-9.\-=^]{0,11}$/.test(sym)) return json({ error: "bad sym" }, 400);
  if (!bySym && !/^\d{1,10}$/.test(cik)) return json({ error: "bad cik" }, 400);

  // one canonical cache key per part + symbol, so ?v= busters and param order don't fragment it
  const key = new Request(`${url.origin}/api/quote?v=${API_VERSION}&part=${part}&${bySym ? "sym=" + sym : "cik=" + +cik}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const body = part === "price" ? await partPrice(sym) : part === "lite" ? await partLite(sym)
      : part === "fin" ? await partFin(+cik) : await partFilings(+cik);
    body.api = API_VERSION;
    const ttl = body.rateLimited || (body.insider && body.insider.rateLimited) ? 120 : part === "price" && inSessionNY() ? TTL.lite : TTL[part];  // partial: retry soon
    const res = json(body, 200, ttl);
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    // keep upstream URLs and messages out of the response; they go to the Worker log instead
    console.error("quote", part, sym || cik, String(e && e.message || e).slice(0, 300));
    const msg = String(e && e.message || e);
    const code = errorCode(msg);
    // errors are kept at the edge for a minute or five too, so a bad symbol or an outage isn't re-fetched per visitor
    return cacheError(ctx, key, { error: code }, code === "unknown_symbol" ? 404 : 502);
  }
}
