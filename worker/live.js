// Fresher-than-hourly market data and headlines, served at /api/live (routed from worker/index.js).
//   /api/live?part=tiles     index/commodity tiles, sectors and watchlist     (cached 60 s)
//   /api/live?part=movers    S&P 500 gainers, losers and breadth              (cached 90 s)
//   /api/live?part=news      feed items newer than the last hourly run        (cached 60 s)
// The output shapes match what the hourly pipeline writes (data/finance/dashboard.json and
// headlines.json), so the pages overlay these on top of the static files. If any call fails the
// page just keeps showing the hourly data.

import { cacheError } from "./guard.js";
import { prevClose, settle } from "./session.js";

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";
const SEC_UA = "nathanskown.dev finance data bot skownclaude@agentmail.to";
const YAHOO = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const API_VERSION = 4; // 4: moves measured against verified closes; 2: news items carry `dash` (dashboard-worthy); 3: tighter dash rule
const TTL = { tiles: 60, movers: 90, news: 60 };

const TILES = [["spx", "^GSPC", "S&P 500", "", 2], ["ixic", "^IXIC", "Nasdaq Comp.", "", 2], ["dji", "^DJI", "Dow Jones", "", 2],
  ["rut", "^RUT", "Russell 2000", "", 2], ["vix", "^VIX", "VIX", "", 2], ["tnx", "^TNX", "US 10Y yield", "%", 2],
  ["dxy", "DX-Y.NYB", "US Dollar Idx", "", 2], ["wti", "CL=F", "WTI crude", "$", 2], ["gold", "GC=F", "Gold", "$", 2],
  ["btc", "BTC-USD", "Bitcoin", "$", 0]];
const US_SESSION = new Set(["spx", "ixic", "dji", "rut", "vix", "tnx"]);
const SECTORS = [["XLK", "Technology"], ["XLE", "Energy"], ["XLC", "Communication"], ["XLF", "Financials"],
  ["XLY", "Cons. Discretionary"], ["XLI", "Industrials"], ["XLB", "Materials"], ["XLV", "Health Care"],
  ["XLRE", "Real Estate"], ["XLP", "Cons. Staples"], ["XLU", "Utilities"]];
// "Notable": whole-word market-moving terms, never spam, and a press release must name a listed company.
// Same rule as pipeline/jobs.py (is_notable) and the headline pages.
const NOTABLE_RE = /\b(acquires?|acquired|acquisition|merger|to buy|buyout|takeover|bankrupt(cy)?|chapter 11|guidance|outlook|forecast|recalls?|subpoena|sec charges|fda (approv|clear)\w*|fomc|rate (cut|hike|decision)s?|tariffs?|downgrades?d?|upgrades?d?|layoffs?|job cuts|ceo|cfo|resigns?|steps down|buyback|repurchase|stock split|ipo|trading halt|halts trading|outage|data breach|activist|13d|beats|misses|earnings)\b/i;
const SPAM_RE = /lost money|who lost|class action|securities fraud|law firm|attorney|investigation on behalf|investors who|reminds investors|shareholder alert|deadline|recover losses|market to reach|market size|cagr|webinar/i;
// Headline junk filter: shareholder-lawsuit solicitations (all sources) and Yahoo Finance pieces that are not earnings recaps.
const LAWSUIT_RE = /securities (fraud|class action|litigation)|class action|class period|lead plaintiff|lost money|who lost|shareholder (alert|rights|class|investigation)|investors? (who|with|that|alert|are encouraged|should)|(encourages?|urges?|reminds?) (\w+ )?(investors|shareholders)|recover\w* (your |their )?(investment |investor )?losses|investigat\w* .{0,60}(on behalf|shareholders|investors)|on behalf of (\w+ )?(shareholders|investors)|law (firm|offices?)|attorneys?\b|fiduciary|pomerantz|rosen law|levi & korsinsky|bragar|faruqi|gross law|bronstein|kessler topaz|robbins (geller|llp)|schall|glancy|hagens berman|johnson fistel|block & leviton|portnoy|kirby mcinerney|halper sadeh|ademi|monteverde|rigrodsky|lowey|bernstein liebhard|\bdj?s law\b|deadline.{0,40}(plaintiff|lawsuit|class)/i;
const YAHOO_EARN_RE = /earnings|quarterly results|\bq[1-4]\b.{0,40}(results|revenue|earnings|profit|sales)|reports? .{0,30}(revenue|profit|results|loss)|\b(beats?|misses|tops)\b|guidance|\brevenue\b|\beps\b|(net|operating|quarterly|adjusted) (profit|income)/i;
const YAHOO_ADVICE_RE = /reasons?\b|should you|buy,? sell|\bto buy\b|buy (now|the dip|and hold|before)|chance to buy|time to (buy|sell)|worth (buying|owning)|what needs to be true|better (buy|stock)|best (stocks?|etfs?)|top (stocks?|etfs?)|\betfs?\b|trim or add|millionaire|compelling|stock i.m buying|\bto sell\b|buy or sell|is it (a )?(buy|sell)|the case for/i;
// The site that wrote the story: Yahoo Finance's feeds carry other publishers' stories, so show their domain
// (same rule as pipeline/src_misc.py publisher(); audit F-L: a beincrypto.com story was credited to Yahoo Finance)
export function publisher(link, source) {
  const m = /^https?:\/\/([^/?#]+)/i.exec(link || "");
  const host = (m ? m[1].toLowerCase() : "").replace(/^(www|feeds|rss|m|amp)\./, "");
  if (!host || host.endsWith("finance.yahoo.com") || host === "yahoo.com") return source || host;
  return source === "Yahoo Finance" ? host : source;
}
const isJunk = (title, source) => LAWSUIT_RE.test(title || "") || (source === "Yahoo Finance" && (!YAHOO_EARN_RE.test(title || "") || YAHOO_ADVICE_RE.test(title || "")));
// Dashboard-worthy (audit 9:45 H3): a news story needs a ticker or a market word, and isn't a lifestyle or advice column
// or a card-points ad; a press release must name a listed company (or be an FDA approval) and be notable; a Federal
// Reserve release counts unless it's routine (single-bank approvals, enforcement actions, fee schedules). Anything
// published more than 36 hours ago stays off the dashboard. Mirrors headline_ok / dash_headlines in pipeline/jobs.py.
const MARKET_RE = /\b(stocks?|shares|market|markets|wall street|dow|nasdaq|s&p|russell|fed|fomc|rates?|yields?|treasur\w+|inflation|cpi|jobs?|payrolls?|economy|economic|earnings|profit|revenue|guidance|oil|crude|gold|bitcoin|dollar|tariffs?|trade|bank|banks|ipo|merger|acquisition|deal|bonds?|credit|recession|investors?|traders?|sector|ceo|layoffs?|futures|equit\w+|indexes|index|opec\+?|chips?|semiconductors?|sanctions?|ecb|boj|central banks?|yen|yuan|gdp|outages?|disruptions?|warns?|ceasefire)\b/i;
const LIFESTYLE_RE = /\b(etiquette|gift(s| guide)?|holiday shopping|toys?|moneyist|my (husband|wife|sister|brother|daughter|son|mother|father|mom|dad|partner|boyfriend|girlfriend|landlord|neighbor)|i.m \d{2}|should i\b|retire (early|at)|recipe|travel tips|dating|wedding|staffing|hires? .{0,30}portfolio manager)\b/i;
const PROMO_RE = /\b\d{1,3},?\d{3}[- ]points?\b|\bpoints? (offer|bonus)|companion pass|sign-?up bonus|welcome (offer|bonus)|ending soon|best credit cards?|ways to get \$/i;
const FED_ROUTINE_RE = /approval of (an |two |three |\w+ )?applications?|enforcement action|college fed|pricing, effective|comment period|dollar thresholds|discount rate meetings|announces? .{0,40}(director|appointment)/i;
const FDA_RE = /\bfda (approv|clear)\w*/i;
export const dashWorthy = (it, now = Date.now()) => {
  const t = it.title || "";
  const age = (now - Date.parse(it.published || "")) / 3600000;
  if (!(age <= 36) || LIFESTYLE_RE.test(t) || PROMO_RE.test(t)) return false;
  if (it.source === "Federal Reserve") return !FED_ROUTINE_RE.test(t);
  if (it.type === "Publication") return (it.tickers || []).length > 0 || MARKET_RE.test(t);
  if (it.type === "Press release") return (!!it.notable && (it.tickers || []).length > 0) || (FDA_RE.test(t) && !SPAM_RE.test(t));
  return false;
};
const isNotable = (title, kind, tickers) => !SPAM_RE.test(title) && !(kind === "Press release" && !tickers.size) && NOTABLE_RE.test(title);

const EN = new Set("the and of to in for on with at by from is are was were after new says say will its over as an has have that this his her their it be not but or up out more than into about how what why who when amid against could would may year q1 q2 q3 q4 reports announces announced announce launches shares stock stocks inc corp".split(" "));
const FOREIGN = new Set("el la los las del y que para con por una un su se es al lo le les des du et pour dans une sur est qui der die das und mit für von den zu ist nicht auf ein eine im dem um da uma os não ao dos nas nos il di per che della degli sono gli en een het van voor och att som på är med av ett de em na pela pelo anuncia resultados trimestre lucro dividendo banco acima esperado anuncian empresa nuevo nueva primer segundo tercer cuarto ganancias".split(" "));
// Heuristic: true for English text; rejects non-Latin scripts and text that reads as Spanish, French, German, Portuguese, Italian, Dutch or Swedish.
function isEnglish(text) {
  const letters = Array.from(text || "").filter((c) => /\p{L}/u.test(c));
  if (!letters.length) return true;
  const nonLatin = letters.filter((c) => c.codePointAt(0) > 0x24f).length;
  if (nonLatin / letters.length > 0.2) return false;
  const accents = letters.filter((c) => { const k = c.codePointAt(0); return k >= 0xc0 && k <= 0x24f; }).length;
  if (accents / letters.length > 0.06) return false;
  if (letters.filter((c) => { const k = c.codePointAt(0); return k >= 0x100 && k <= 0x17f; }).length >= 2) return false;
  const words = (text.toLowerCase().match(/[a-zà-ÿ']+/g) || []);
  let en = 0, fo = 0;
  for (const w of words) { if (EN.has(w)) en++; if (FOREIGN.has(w)) fo++; }
  if (fo >= 2 && fo > en) return false;
  if (words.length >= 5 && en === 0 && fo >= 1) return false;
  return true;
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

async function getUp(url, { kind = "json", sec = false, timeout = 12000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: sec ? { "User-Agent": SEC_UA, "Accept-Encoding": "gzip, deflate" }
                   : { "User-Agent": BROWSER_UA, Accept: "*/*", "Accept-Language": "en-US,en;q=0.9" },
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url.slice(0, 90)}`);
    return kind === "json" ? await res.json() : await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function assetJson(env, path) {
  try {
    const res = await env.ASSETS.fetch(new Request(`https://assets.local${path}`));
    return res.ok ? await res.json() : null;
  } catch (e) { return null; }
}

// ---------------------------------------------------------------- prices
async function chart(sym, rng = "1d", interval = "5m") {
  let last;
  for (const base of YAHOO) {
    try {
      const q = new URLSearchParams({ range: rng, interval, includePrePost: "false" });
      const j = await getUp(`${base}/v8/finance/chart/${encodeURIComponent(sym)}?${q}`);
      const res = ((j.chart || {}).result || [])[0];
      if (!res) throw new Error(`no chart result for ${sym}`);
      const qt = ((res.indicators || {}).quote || [{}])[0];
      const t = [], c = [], days = [];
      (res.timestamp || []).forEach((ts, k) => {
        const close = (qt.close || [])[k];
        days.push([ts, close ?? null]);
        if (close !== null && close !== undefined) { t.push(ts); c.push(close); }
      });
      return { meta: res.meta || {}, t, c, days };
    } catch (e) { last = e; }
  }
  throw last;
}

function quoteFromChart(ch, days, maxGap) {
  const m = ch.meta;
  const { price, time, prev } = settle(ch, days, maxGap);
  const chg = price !== null && prev ? price - prev : null;
  return {
    price: r(price, 4), prev: r(prev, 4), chg: r(chg, 4), pct: chg !== null && prev ? r((chg / prev) * 100, 3) : null,
    time, currency: m.currency || null, hi52: r(m.fiftyTwoWeekHigh, 4), lo52: r(m.fiftyTwoWeekLow, 4),
    name: m.longName || m.shortName || null, exch: m.fullExchangeName || m.exchangeName || null,
  };
}

// Yahoo spark: daily change for up to 20 symbols per call
async function spark(symbols, range = "1d") {
  const chunks = [];
  for (let i = 0; i < symbols.length; i += 20) chunks.push(symbols.slice(i, i + 20));
  const out = {};
  // the S&P 500 is 25 chunks; the second Yahoo host is tried only while the call stays under the free plan's
  // 50-outbound-request cap (two asset reads come first)
  let left = 46 - chunks.length;
  await Promise.all(chunks.map(async (chunk) => {
    let j = null;
    for (const [n, base] of YAHOO.entries()) {
      if (n > 0 && left-- <= 0) break;
      try {
        j = await getUp(`${base}/v8/finance/spark?symbols=${encodeURIComponent(chunk.join(","))}&range=${range}&interval=1d`);
        break;
      } catch (e) { j = null; }
    }
    if (!j) return;
    const items = [];
    if (j.spark) {
      for (const res of j.spark.result || []) {
        const resp = (res.response || [{}])[0] || {};
        const meta = resp.meta || {};
        const closes = (((resp.indicators || {}).quote || [{}])[0] || {}).close || [];
        if (range !== "1d") { out[res.symbol] = bars(resp.timestamp, closes); continue; }
        items.push([res.symbol, meta.regularMarketPrice || closes[closes.length - 1], meta.chartPreviousClose || meta.previousClose, meta.regularMarketTime]);
      }
    } else {
      for (const [sym, d] of Object.entries(j)) {
        if (!d || typeof d !== "object") continue;
        if (range !== "1d") { out[d.symbol || sym] = bars(d.timestamp, d.close); continue; }
        const closes = (d.close || []).filter((x) => x !== null && x !== undefined);
        items.push([d.symbol || sym, closes[closes.length - 1], d.chartPreviousClose || d.previousClose, (d.timestamp || []).slice(-1)[0]]);
      }
    }
    for (const [sym, px, prev, time] of items) {
      if (sym && px && prev) out[sym] = { price: r(px, 4), prev: r(prev, 4), pct: r(((px - prev) / prev) * 100, 3), time };
    }
  }));
  if (!Object.keys(out).length) throw new Error("spark returned no prices");
  return out;
}

const bars = (t, c) => (t || []).map((ts, k) => [ts, (c || [])[k] ?? null]);

/* Re-measure batch quotes against their own daily bars; a move that cannot be verified is left out. */
function verify(px, days) {
  const out = {};
  for (const [sym, q] of Object.entries(px)) {
    const prev = q.time ? prevClose(days[sym], q.time, q.prev, 6) : null;
    if (prev) out[sym] = { ...q, prev: r(prev, 4), pct: r(((q.price - prev) / prev) * 100, 3) };
  }
  return out;
}

async function partTiles(env) {
  const cfg = (await assetJson(env, "/data/finance/config.json")) || {};
  const watchSyms = cfg.watchlist || [];
  const universe = cfg.universe || {};
  const batch = [...SECTORS.map((s) => s[0]), ...watchSyms];
  const [tileRes, dayRes, spRaw, spDays] = await Promise.all([
    Promise.allSettled(TILES.map(([, sym]) => chart(sym))),
    Promise.allSettled(TILES.map(([, sym]) => chart(sym, "5d", "1d"))),
    spark(batch).catch(() => ({})), spark(batch, "5d").catch(() => ({})),
  ]);
  const sp = verify(spRaw, spDays);
  const tiles = [];
  tileRes.forEach((res, k) => {
    if (res.status !== "fulfilled") return;
    const [id, sym, name, unit, dec] = TILES[k];
    const ch = res.value;
    const step = Math.max(1, Math.floor(ch.c.length / 80));
    const q = quoteFromChart(ch, dayRes[k].status === "fulfilled" ? dayRes[k].value.days : [], US_SESSION.has(id) ? 6 : 0);
    tiles.push({ id, sym, unit, dec, ...q, name,  // our label, never Yahoo's raw name ("Crude Oil Jan 27")
      t: ch.t.filter((_, i) => i % step === 0), c: ch.c.filter((_, i) => i % step === 0).map((x) => r(x, 4)) });
  });
  if (!tiles.length) throw new Error("no tile prices");
  const sectors = SECTORS.filter(([s]) => sp[s]).map(([sym, name]) => ({ sym, name, pct: sp[sym].pct }));
  const watch = watchSyms.filter((s) => sp[s]).map((s) => ({ sym: s, name: s, price: sp[s].price, pct: sp[s].pct, time: sp[s].time, inUniverse: s in universe }));
  // asOf is the last US index trade, so a Friday close stays dated Friday all weekend; liveAsOf is the newest trade of
  // any tile (futures, crypto and FX trade around the clock). Same split as pipeline/jobs.py _as_of.
  const INDEX_IDS = new Set(["spx", "ixic", "dji", "rut"]);
  const asOf = Math.max(0, ...tiles.filter((t) => INDEX_IDS.has(t.id)).map((t) => t.time || 0)) || null;
  const liveAsOf = Math.max(0, ...tiles.map((t) => t.time || 0)) || null;
  return { updated: nowIso(), asOf, liveAsOf, tiles, sectors, watch };
}

async function partMovers(env) {
  const mem = (await assetJson(env, "/data/finance/members.json")) || {};
  const syms = mem.sp500 || [];
  if (!syms.length) throw new Error("no S&P 500 member list");
  const px = await spark(syms);
  const rows = Object.entries(px).map(([s, v]) => ({ sym: s, name: (mem.names || {})[s] || s, sector: (mem.sectors || {})[s] || null, ...v }));
  rows.sort((a, b) => a.pct - b.pct);
  // the quote page's ticker strip: today's move for the tracked names during the session (audit 9:45 M6)
  const cfg = (await assetJson(env, "/data/finance/config.json")) || {};
  // the names a page will show are checked against their daily bars (three more calls); breadth keeps the batch figures
  const shown = [...new Set([...rows.slice(0, 12), ...rows.slice(-12)].map((x) => x.sym).concat(Object.keys(cfg.universe || {})))].filter((s) => px[s]);
  const good = verify(Object.fromEntries(shown.map((s) => [s, px[s]])), await spark(shown, "5d").catch(() => ({})));
  const tracked = {};
  for (const s of Object.keys(cfg.universe || {})) if (good[s]) tracked[s] = good[s].pct;
  const top = rows.filter((x) => good[x.sym]).map((x) => ({ ...x, ...good[x.sym] })).sort((a, b) => a.pct - b.pct);
  return {
    updated: nowIso(), tracked,
    movers: { gainers: top.slice().reverse().filter((x) => x.pct > 0).slice(0, 8), losers: top.filter((x) => x.pct < 0).slice(0, 8) },
    breadth: { adv: rows.filter((x) => x.pct > 0).length, dec: rows.filter((x) => x.pct < 0).length, n: rows.length },
  };
}

// ---------------------------------------------------------------- headlines
const decode = (s) => (s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (raw, n) => {
    const cp = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n);
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : raw;
  }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/\s+/g, " ").trim();

export function parseFeed(xml) {
  const out = [];
  const tag = (blk, name) => { const x = blk.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return x ? decode(x[1]) : ""; };
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const pub = tag(m[1], "pubDate") || tag(m[1], "dc:date");
    const d = pub ? new Date(pub) : null;
    out.push({ title: tag(m[1], "title"), link: tag(m[1], "link"), summary: tag(m[1], "description").slice(0, 400),
      published: d && !isNaN(d) ? d.toISOString().replace(/\.\d{3}Z$/, "+00:00") : null });
  }
  for (const m of xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/g)) {
    const href = (m[1].match(/<link[^>]*href="([^"]+)"/) || [])[1] || "";
    const pub = tag(m[1], "updated") || tag(m[1], "published");
    const d = pub ? new Date(pub) : null;
    out.push({ title: tag(m[1], "title"), link: href.replace(/&amp;/g, "&"), summary: tag(m[1], "summary").slice(0, 400),
      published: d && !isNaN(d) ? d.toISOString().replace(/\.\d{3}Z$/, "+00:00") : null });
  }
  // only plain web links reach the page (a feed could carry a javascript: or data: link)
  return out.filter((i) => i.title && isWebLink(i.link));
}

export const isWebLink = (u) => /^https?:\/\/[^\s"'<>]+$/i.test(String(u || "").trim());

async function partNews(env) {
  const cfg = (await assetJson(env, "/data/finance/config.json")) || {};
  const old = (await assetJson(env, "/data/finance/headlines.json")) || { items: [] };
  const seen = new Set((old.items || []).map((h) => h.link));
  const alias = [];
  for (const [t, info] of Object.entries(cfg.universe || {})) {
    for (const a of info.aliases || []) alias.push([new RegExp("\\b" + a.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b"), t]);
  }
  const jobs = [];
  for (const [kind, feeds] of Object.entries(cfg.feeds || {})) {
    if (kind === "SEC filing") continue; // 8-K items need the CIK-to-ticker map; the hourly job covers them
    for (const [src, url] of Object.entries(feeds)) jobs.push({ kind, src, url });
  }
  const results = await Promise.allSettled(jobs.map((j) => getUp(j.url, { kind: "text", timeout: 9000 })));
  const fresh = [];
  const now = nowIso();
  results.forEach((res, k) => {
    if (res.status !== "fulfilled") return;
    const { kind, src } = jobs[k];
    for (const it of parseFeed(res.value).slice(0, 60)) {
      if (seen.has(it.link)) continue;
      seen.add(it.link);
      // an item with no publish date is dropped: stamping it with the fetch time made old stories look new (audit F-M4)
      if (!it.published || !isEnglish(it.title) || isJunk(it.title, src)) continue;
      const low = it.title.toLowerCase();
      const tick = new Set();
      for (const m of (it.title + " " + it.summary).matchAll(/\((?:NYSE|NASDAQ|Nasdaq|NYSE American|Cboe)[^:)]*:\s*([A-Z.]{1,6})\)/g)) tick.add(m[1]);
      for (const m of it.title.matchAll(/\$([A-Z]{1,5})\b/g)) tick.add(m[1]);
      for (const [re, t] of alias) if (re.test(low)) tick.add(t);
      fresh.push({ title: it.title.slice(0, 240), link: it.link.trim(), source: publisher(it.link, src), type: kind, published: it.published, firstSeen: now,
        tickers: [...tick].map((t) => t.replace(".", "-")).sort().slice(0, 6), notable: isNotable(it.title, kind, tick) });
      fresh[fresh.length - 1].dash = dashWorthy(fresh[fresh.length - 1]);
    }
  });
  fresh.sort((a, b) => (a.published < b.published ? 1 : -1));
  return { updated: now, items: fresh.slice(0, 150) };
}

export async function handleLive(request, env, ctx) {
  if (request.method !== "GET") return json({ error: "GET only" }, 405);
  const url = new URL(request.url);
  const part = url.searchParams.get("part") || "";
  if (!(part in TTL)) return json({ error: "part must be tiles, movers or news" }, 400);
  const key = new Request(`${url.origin}/api/live?v=${API_VERSION}&part=${part}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const body = part === "tiles" ? await partTiles(env) : part === "movers" ? await partMovers(env) : await partNews(env);
    body.api = API_VERSION;
    const res = json(body, 200, TTL[part]);
    ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    // the reason (with upstream addresses) goes to the Worker log; the browser gets a short code, kept at the edge 60 s
    console.error("live", part, String((e && e.message) || e).slice(0, 300));
    return cacheError(ctx, key, { error: "upstream_unavailable" }, 502);
  }
}
