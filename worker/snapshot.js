// What a visitor without JavaScript, a search crawler or a link preview sees.
//
// The pages are static files whose numbers are filled in by JavaScript. As a page is served, this fills a few slots
// with the latest published data so the HTML itself carries real content:
//   Markets pages   the index levels (with their session and as-of time) and the latest headlines, from dashboard.json
//   Sports pages    today's games from ESPN (through the site's own cached ESPN proxy); team pages add the team's record
//   Home            the market and sports cards, the Right Now panel and "Last updated"
//   Under the hood  "By the numbers", the track record, the model-fit table and "What's new"
// With JavaScript on, the page's own scripts replace all of it, as before. Every snapshot shows its source and time.
// Nothing is typed in: a slot whose data is missing keeps the page's own placeholder. Any failure leaves the page as it was.

import { handleEspn } from "./sports.js";
import { handleTicker } from "./ticker.js";

const TZ = "America/New_York";
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (n, d) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const etDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
const etTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }) + " ET";
const etStamp = (ms) => new Date(ms).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" }) + ", " + etTime(ms);
const etMins = (ms) => { const [h, m] = new Date(ms).toLocaleTimeString("en-US", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":"); return +h * 60 + +m; };

// Unfinished projects are named only under /wip/, so the change history skips them (same list in under-the-hood/index.html).
const WIP = /\/wip\b|\bwip\b|Dingers|Derby|Zombie|Redrawn|Breach|Please Hold|Nuke|clubhouse|career mode|batting|at-bats?|pitcher|dugout|walk-up|cutscene/i;
// Pages that get a snapshot. Their HTML is fetched whole (no 304), and the rewritten copy drops the file's ETag.
export function wantsSnapshot(url) {
  return url.pathname === "/" || url.pathname === "/under-the-hood/" || /^\/(?:finance|sports)\/(?:.*\/)?$/.test(url.pathname);
}

async function data(env, origin, path) {
  const r = await env.ASSETS.fetch(new Request(origin + path));
  if (!r.ok) throw new Error(path + " " + r.status);
  return r.json();
}

// The finished snapshot is kept in the edge cache for a short while, so each visit doesn't re-read the data files.
async function cached(key, ttl, ctx, make) {
  const c = typeof caches !== "undefined" ? caches.default : null;
  const k = new Request("https://nathanskown.dev/__snapshot/v1/" + encodeURIComponent(key));
  if (c) { try { const hit = await c.match(k); if (hit) return await hit.json(); } catch (e) { /* cache unavailable: build it */ } }
  const val = await make();
  if (c && val != null) ctx.waitUntil(c.put(k, new Response(JSON.stringify(val), { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + ttl } })).catch(() => {}));
  return val;
}

/* ---------- markets ---------- */

// Which session the index numbers are from: "TODAY" while it's open, else "TUE CLOSE" (same rule as the homepage).
function session(d) {
  const s = d.session || {}, date = s.date || (d.asOf ? etDay(d.asOf * 1000) : "");
  if (!date) return "";
  const close = Date.parse(s.closeAt || "");
  const open = date === etDay(Date.now()) && (isNaN(close) ? Date.now() - d.asOf * 1000 < 20 * 60000 : Date.now() < close);
  return open ? "TODAY" : new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).toUpperCase() + " CLOSE";
}
const TILES = [["spx", "S&P 500"], ["ixic", "Nasdaq"], ["dji", "Dow"], ["rut", "Russell 2000"], ["tnx", "US 10Y"], ["vix", "VIX"]];
function change(t) {
  const up = (t.pct || 0) >= 0;
  if (t.pct == null) return [true, "—"];
  if (t.id === "tnx" && t.chg != null) return [up, (up ? "▲ +" : "▼ −") + Math.abs(Math.round(t.chg * 100)) + " bp"];
  return [up, (up ? "▲ +" : "▼ −") + Math.abs(t.pct || 0).toFixed(2) + "%"];
}
const price = (t) => (t.id === "tnx" ? t.price.toFixed(2) + "%" : num(t.price, 2));
// VIX and the 10-year trade overnight: a price outside 9:30 AM-5:30 PM New York time is shown with its own time
const offHours = (t) => t.time && (etMins(t.time * 1000) < 570 || etMins(t.time * 1000) > 1050);

async function market(env, origin, ctx) {
  return cached("market", 300, ctx, async () => {
    const d = await data(env, origin, "/data/finance/dashboard.json");
    const by = {};
    for (const t of d.tiles || []) if (t && t.price != null) by[t.id] = t;
    const tiles = TILES.filter(([id]) => by[id]).map(([id, name]) => {
      const t = by[id], [up, ch] = change(t);
      return { id, name, price: price(t), up, ch, at: offHours(t) ? etStamp(t.time * 1000) : "" };
    });
    const heads = (d.headlines || []).filter((h) => h && h.title && h.type !== "SEC filing").slice(0, 6)
      .map((h) => ({ title: h.title, link: /^https:\/\//.test(h.link || "") ? h.link : "", src: h.publisher || h.source || "", at: Date.parse(h.published || "") || 0 }));
    return { label: session(d), asOf: d.asOf ? d.asOf * 1000 : 0, updated: Date.parse(d.updated || "") || 0, tiles, heads };
  });
}

function marketHtml(m) {
  if (!m.tiles.length) return "";
  const rows = m.tiles.map((t) => `<tr><td>${esc(t.name)}${t.at ? ` <span class="dim">(${esc(t.at)})</span>` : ""}</td><td class="r">${esc(t.price)}</td><td class="r ${t.up ? "up" : "dn"}">${esc(t.ch)}</td></tr>`).join("");
  const heads = m.heads.map((h) => `<li>${h.link ? `<a href="${esc(h.link)}" rel="noopener">${esc(h.title)}</a>` : esc(h.title)} <span class="dim">${esc(h.src)}${h.at ? " · " + esc(etStamp(h.at)) : ""}</span></li>`).join("");
  return `<h2>Markets${m.label ? " · " + esc(m.label) : ""}</h2>`
    + `<p class="dim">As of ${esc(etStamp(m.asOf))} · prices delayed ~15 min · source: Yahoo Finance</p>`
    + `<table><tbody>${rows}</tbody></table>`
    + (heads ? `<h2>Latest headlines</h2><ul>${heads}</ul>` : "")
    + `<p class="dim">Snapshot of the site's market file, updated ${esc(etStamp(m.updated))}. Not investment advice.</p>`;
}

/* ---------- sports ---------- */

const LEAGUES = { nfl: ["NFL", "football/nfl"], nba: ["NBA", "basketball/nba"], nhl: ["NHL", "hockey/nhl"], mlb: ["MLB", "baseball/mlb"],
  ncaaf: ["CFB", "football/college-football"], ncaab: ["CBB", "basketball/mens-college-basketball"], ncaah: ["CHK", "hockey/mens-college-hockey"] };
const PRO = ["nfl", "nba", "nhl", "mlb"];

async function scoreboard(lg, origin, ctx) {
  return cached("games:" + lg, 120, ctx, async () => {
    const day = etDay(Date.now());
    const r = await handleEspn(new Request(`${origin}/api/espn/site/v2/sports/${LEAGUES[lg][1]}/scoreboard?dates=${day.replace(/-/g, "")}`), ctx);
    if (!r.ok) throw new Error("espn " + r.status);
    const sb = await r.json();
    return (sb.events || []).map((e) => {
      const c = (e.competitions || [])[0] || {}, st = (c.status || e.status || {}).type || {}, cs = c.competitors || [];
      const side = (h) => cs.find((x) => x.homeAway === h) || {};
      const team = (x) => ({ id: String((x.team || {}).id || ""), ab: (x.team || {}).abbreviation || (x.team || {}).shortDisplayName || "?",
        sc: x.score && typeof x.score === "object" ? x.score.displayValue : x.score == null ? "" : String(x.score) });
      return { lg, at: Date.parse(e.date) || 0, state: st.state || "", detail: st.shortDetail || "", away: team(side("away")), home: team(side("home")) };
    }).filter((g) => g.at && etDay(g.at) === day);
  });
}

function gameRow(g) {
  const tbd = /^(0|1439|1440)$/.test(String(etMins(g.at)));
  const status = g.state === "post" ? "Final" : g.state === "in" ? g.detail : tbd ? "Time TBD" : etTime(g.at);
  const score = g.state === "pre" ? `${esc(g.away.ab)} @ ${esc(g.home.ab)}` : `${esc(g.away.ab)} ${esc(g.away.sc)} @ ${esc(g.home.ab)} ${esc(g.home.sc)}`;
  return `<tr><td>${esc(LEAGUES[g.lg][0])}</td><td>${score}</td><td class="r">${esc(status)}</td></tr>`;
}
const ordinal = (n) => { const x = ["th", "st", "nd", "rd"], v = n % 100; return n + (x[(v - 20) % 10] || x[v] || x[0]); };
const gamesNote = () => `<p class="dim">Source: ESPN · as of ${esc(etStamp(Date.now()))}. Times are Eastern.</p>`;

async function sportsHtml(origin, ctx, team) {
  const day = new Date(etDay(Date.now()) + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
  if (team) {
    const [lg, id] = team;
    let out = "";
    try {
      const s = await cached("standings:" + lg, 900, ctx, () => data(team.env, origin, `/data/sports/standings/${lg}.json`));
      for (const g of s.groups || []) {
        const i = (g.teams || []).findIndex((t) => String(t.id) === String(id));
        if (i < 0) continue;
        const t = g.teams[i], rec = t.overall || [t.w, t.l].concat(t.t ? [t.t] : []).join("-");
        out += `<h2>Record</h2><p>${esc(rec)} · ${ordinal(i + 1)} in ${esc(g.name)}${t.streak ? " · streak " + esc(t.streak) : ""}</p>`
          + `<p class="dim">Source: ESPN standings, ${esc(s.season || "")} season.</p>`;
        break;
      }
    } catch (e) { /* no record line */ }
    let games = null;
    try { games = (await scoreboard(lg, origin, ctx)).filter((g) => g.away.id === String(id) || g.home.id === String(id)); } catch (e) { /* skip */ }
    if (games) out += `<h2>Today · ${esc(day)}</h2>` + (games.length ? `<table><tbody>${games.map(gameRow).join("")}</tbody></table>` : "<p>No game today.</p>") + gamesNote();
    return out;
  }
  const lists = await Promise.all(PRO.map((lg) => scoreboard(lg, origin, ctx).catch(() => null)));
  if (lists.every((x) => x === null)) return "";
  const all = [].concat(...lists.filter(Boolean)).sort((a, b) => a.at - b.at);
  const shown = all.slice(0, 24);
  return `<h2>Pro games today · ${esc(day)}</h2>`
    + (shown.length ? `<table><tbody>${shown.map(gameRow).join("")}</tbody></table>` + (all.length > shown.length ? `<p class="dim">+${all.length - shown.length} more games today.</p>` : "")
      : "<p>No NFL, NBA, NHL or MLB games today.</p>")
    + gamesNote();
}

/* ---------- page rewriters ---------- */

// Replaces an element's contents with html; a builder that fails or returns nothing leaves the page's own content.
const fill = (build) => ({
  async element(el) {
    try { const h = await build(el); if (h) el.setInnerContent(h, { html: true }); } catch (e) { console.error("snapshot", String((e && e.message) || e).slice(0, 200)); }
  },
});

// /sports/team/?lg=&id= serves one design for every team (743 of them): give each its own title, description and
// canonical URL so search engines and link previews see the team, not "Team" (audit SP-H2)
const TEAM_WHAT = { nfl: "NFL", nba: "NBA", nhl: "NHL", mlb: "MLB", ncaaf: "college football", ncaab: "college basketball", ncaah: "college hockey" };
function teamQuery(url) {
  if (url.pathname !== "/sports/team/") return null;
  const lg = url.searchParams.get("lg") || "", id = url.searchParams.get("id") || "";
  return LEAGUES[lg] && /^\w{1,12}$/.test(id) ? [lg, id] : null;
}
async function teamMeta(env, origin, ctx, lg, id) {
  const all = await cached("teamlist", 3600, ctx, () => data(env, origin, "/data/sports/teams.json"));
  const t = ((all && all.leagues && all.leagues[lg]) || []).find((x) => String(x.id) === id);
  if (!t || !t.name) return null;
  const name = lg.startsWith("ncaa") ? t.name + " " + { ncaaf: "football", ncaab: "basketball", ncaah: "hockey" }[lg] : t.name;
  return { name, full: name + " · NSKN Terminal", desc: `${name} (${TEAM_WHAT[lg]}): record, schedule and results, standings, injuries, leaders and house-model ratings.`,
    url: `https://nathanskown.dev/sports/team/?lg=${lg}&id=${id}` };
}

// /sports/game/?lg=&id= (and /sports/game/<sport>/?id=): one design for every game; give each its own title,
// description and one canonical URL (audit S-M3). Names and date come from the site's cached ESPN game summary.
const GAME_PRESET = { football: "nfl", baseball: "mlb", basketball: "nba", hockey: "nhl" };
function gameQuery(url) {
  const m = /^\/sports\/game\/(?:([a-z]+)\/)?$/.exec(url.pathname);
  if (!m) return null;
  const lg = url.searchParams.get("lg") || GAME_PRESET[m[1]] || "", id = url.searchParams.get("id") || "";
  return LEAGUES[lg] && /^\d{1,14}$/.test(id) ? [lg, id] : null;
}
async function gameMeta(origin, ctx, lg, id) {
  const url = `https://nathanskown.dev/sports/game/?lg=${lg}&id=${id}`;
  const g = await cached("gamemeta:" + lg + ":" + id, 3600, ctx, async () => {
    const r = await handleEspn(new Request(`${origin}/api/espn/site/v2/sports/${LEAGUES[lg][1]}/summary?event=${id}`), ctx);
    if (!r.ok) throw new Error("espn " + r.status);
    const c = (((await r.json()).header || {}).competitions || [])[0] || {};
    const side = (h) => (((c.competitors || []).find((x) => x.homeAway === h) || {}).team || {});
    const a = side("away"), h = side("home");
    return { away: a.displayName || a.shortDisplayName || "", home: h.displayName || h.shortDisplayName || "", date: c.date || "", neutral: !!c.neutralSite };
  }).catch(() => null);
  if (!g || !g.away || !g.home) return { url };   // still one canonical address, with the page's own title
  const day = g.date ? new Date(g.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" }) : "";
  const name = `${g.away} ${g.neutral ? "vs." : "at"} ${g.home}`;
  return { name, url, full: name + (day ? " · " + day : "") + " · NSKN Terminal",
    desc: `${LEAGUES[lg][0]} game center${day ? " for " + day : ""}: ${name}. Score, box score, plays, win probability and the house-model pick.` };
}

// /finance/ir/, /finance/quote/ and /finance/ownership/ with ?sym=: name the company in the title and link preview
const STOCK_WHAT = { ir: ["IR view", (n) => `Who owns ${n}, who bought and sold last quarter, and who to call next. Built from SEC filings.`],
  quote: ["Quote", (n) => `${n}: delayed price, charts, results, valuation, insider trades and SEC filings.`],
  ownership: ["Ownership", (n) => `Institutional ownership of ${n} from SEC 13F filings: largest holders, buyers, sellers and trend.`] };
const INDEXES = { "^GSPC": "S&P 500", "^DJI": "Dow Jones Industrial Average", "^IXIC": "Nasdaq Composite", "^NDX": "Nasdaq 100", "^RUT": "Russell 2000", "^VIX": "VIX" };
function stockQuery(url) {
  const m = /^\/finance\/(ir|quote|ownership)\/$/.exec(url.pathname);
  const sym = (url.searchParams.get("sym") || "").toUpperCase().trim().replace(/[./]/g, "-");
  return m && (INDEXES[sym] || /^[A-Z0-9][A-Z0-9-]{0,11}$/.test(sym)) ? [m[1], sym] : null;
}
async function stockMeta(env, origin, page, sym) {
  if (INDEXES[sym]) {
    const name = `${INDEXES[sym]} (${sym})`;
    return { name, full: `${name} ${STOCK_WHAT[page][0]} · NSKN`, desc: page === "quote" ? `${name}: delayed index level, change, 52-week range and chart.` : `${name} is an index, so it has no shareholders of its own. Look up a company instead.`, url: `https://nathanskown.dev/finance/${page}/?sym=${encodeURIComponent(sym)}` };
  }
  const r = await handleTicker(new Request(origin + "/api/ticker?sym=" + sym), env, new URL(origin + "/api/ticker?sym=" + sym));
  if (!r.ok) return null;
  const raw = String((await r.json()).name || sym);
  const name = (raw === raw.toUpperCase() ? raw.toLowerCase().replace(/(^|[\s&(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : raw).replace(/\s*\/[A-Za-z]{2,4}\/?$/, "");
  const [label, desc] = STOCK_WHAT[page];
  return { name: `${name} (${sym})`, full: `${sym} ${label} · ${name} · NSKN`, desc: desc(`${name} (${sym})`), url: `https://nathanskown.dev/finance/${page}/?sym=${sym}` };
}

// Addresses that show one league or one month of a page: each gets its own title, description and canonical URL.
export function variantMeta(url) {
  const lg = url.searchParams.get("lg") || "", m = url.searchParams.get("m") || "", base = "https://nathanskown.dev" + url.pathname;
  const what = Object.hasOwn(TEAM_WHAT, lg) ? TEAM_WHAT[lg] : "", What = what && what[0].toUpperCase() + what.slice(1);
  if (what && url.pathname === "/sports/teams/") return { name: `${What} teams`, full: `${What} teams · Nathan Skown`, url: base + "?lg=" + lg,
    desc: `Every ${what} team, with its record and house-model rating.` };
  if (what && url.pathname === "/sports/model-history/") return { name: `${What} model history`, full: `${What} model history · Nathan Skown`, url: base + "?lg=" + lg,
    desc: `How the ${what} house model improved: each ingredient added in turn and scored on seasons it never saw.` };
  if (url.pathname === "/finance/notes/" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m)) {
    const month = new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    return { name: `Data notes, ${month}`, full: `Data notes, ${month} · Nathan Skown`, url: base + "?m=" + m, desc: `The market data note for ${month}: what changed, with the source of every figure.` };
  }
  // the game and team pages with nothing chosen: their own address, since the design carries none
  if (/^\/sports\/(game|team)\/$/.test(url.pathname)) return { url: base };
  return null;
}

function sectionPage(resp, url, env, ctx) {
  const origin = url.origin, tq = teamQuery(url), gq = tq ? null : gameQuery(url), sq = stockQuery(url);
  const meta = sq ? stockMeta(env, origin, sq[0], sq[1]).catch(() => null) : tq ? teamMeta(env, origin, ctx, tq[0], tq[1]).catch(() => null) : gq ? gameMeta(origin, ctx, gq[0], gq[1]).catch(() => null) : variantMeta(url);
  const attr = (name, pick) => ({ async element(el) { const m = meta && await meta; if (m && pick(m)) el.setAttribute(name, pick(m)); } });
  let rw = new HTMLRewriter(), hasCanon = false;
  // the print view of a company page is a copy of the page itself
  if (url.searchParams.get("print") === "1") rw = rw.on("head", { element(el) { el.append('<meta name="robots" content="noindex">', { html: true }); } });
  if (meta) {
    rw = rw.on("title", { async element(el) { const m = await meta; if (m && m.full) el.setInnerContent(m.full); } })
      .on('meta[name="description"]', attr("content", (m) => m.desc))
      .on('meta[property="og:description"]', attr("content", (m) => m.desc))
      .on('meta[property="og:title"]', attr("content", (m) => m.full))
      .on('meta[property="og:url"]', attr("content", (m) => m.url))
      .on('script[type="application/ld+json"]', { async element(el) { const m = await meta; if (m && m.full) el.remove(); } })
      // one canonical per page: change the page's own, or add one where the design has none (teams and games)
      .on('link[rel="canonical"]', { async element(el) { const m = await meta; hasCanon = true; if (m) el.setAttribute("href", m.url); } })
      .on("head", { element(el) { el.onEndTag(async (end) => { const m = await meta; if (m && !hasCanon) end.before(`<link rel="canonical" href="${esc(m.url)}">`, { html: true }); }); } })
      .on(".dc-pre h1", fill(async () => { const m = await meta; return m && m.name ? esc(m.name) : ""; }))
      .on(".dc-pre > p:first-of-type", fill(async () => { const m = await meta; return m && m.desc ? esc(m.desc) : ""; }));
  }
  return rw.on(".dc-snap", fill(async (el) => {
    let key = el.getAttribute("data-snap") || "";
    if (tq && key === "sports" && await meta) key = "team:" + tq[0] + ":" + tq[1];
    const path=url.pathname;
    const list = rows => "<ul>"+rows.filter(Boolean).slice(0,8).map(r=>"<li>"+esc(r)+"</li>").join("")+"</ul>";
    const table = (caption, headers, rows) => rows.length ?
      "<table><caption>" + esc(caption) + "</caption><thead><tr>" +
      headers.map(h => '<th scope="col">' + esc(h) + "</th>").join("") +
      "</tr></thead><tbody>" + rows.slice(0,10).map(row =>
        "<tr>" + row.map(v => "<td>" + esc(v) + "</td>").join("") + "</tr>").join("") + "</tbody></table>" : "";
    if (sq) {
      const [page,sym] = sq;
      const facts = await data(env,origin,"/data/finance/"+(page==="quote"?"quotes":"ownership")+"/"+encodeURIComponent(sym)+".json");
      if (page==="quote") return list((facts?.fin||[]).slice(-4).map(q=>q.end+" · "+(q.form||"SEC filing")+(q.eps==null?"":" · EPS $"+q.eps)));
      const t=facts?.tiles;
      return t?list([facts.period+" · "+sym,t.holders!=null?num(t.holders,0)+" reporting holders":"",t.inst!=null?t.inst+"% institutional ownership":""]):"";
    }
    if (key==="finance" && !["/finance/","/finance/overview/"].includes(path)) {
      const page=path==="/finance/index-calendar/"?"calendar":path.split("/")[2];
      const month = url.searchParams.get("m") || "";
      const source={notes:/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? "notes/"+month : "notes/latest",macro:"macro",digest:"digest",headlines:"headlines",earnings:"earnings",calendar:"index_changes",screener:"members",quote:"quotes/index",ir:"quotes/index",ownership:"ownership/index"}[page];
      if(!source)return "";
      const d=await data(env,origin,"/data/finance/"+source+".json");
      if (!d) return "";
      if (page === "notes") {
        const clean = text => esc(String(text || "")
          .replace("valued at today's price", "valued at Oct 28, 2026 closing prices")
          .replace("index funds alone hold", "index-heavy managers hold")
          .replace("463 S&P 500 companies have reported Q3 2026 so far (466 of 503); 82%", "466 of 503 S&P 500 companies have reported Q3 2026. Of the 463 with an estimate, 82%"));
        const correction = ["2026-10","2026-11"].includes(d.month) ? "<p>" + esc("Correction · Dec 28, 2026. October estimated 27.6% using Vanguard, BlackRock, State Street and Geode. The Nov 30 build added matches for Charles Schwab Investment Management, Legal & General and SSGA. November estimated 29.2% using that broader definition. Both use June 30 filings. These estimates count all holdings of matched managers, including actively managed funds. The difference does not measure buying.") + "</p>" : "";
        return "<h2>" + clean(d.label) + "</h2><p>" + clean(d.lead) + "</p>" + correction +
          d.sections.map(s => "<h3>" + clean(s.h) + "</h3>" + s.items.map(t => "<p>" + clean(t) + "</p>").join("")).join("");
      }
      if (page === "ownership") return table("Institutional ownership",["Company","Held"],d.tickers.filter(t=>t.inst!=null).sort((a,b)=>b.inst-a.inst).map(t=>[t.name,t.inst+"%"]));
      if (page === "macro") return table("Latest releases",["Indicator","Reading","Period"],d.tiles.map(t=>[t.label,t.value,t.period]));
      if(page==="digest")return list([d.date,...d.top.map(t=>t.lead+" "+t.rest)]);
      if(page==="headlines")return list(d.items.map(t=>t.title));
      if(page==="earnings")return table("Upcoming earnings",["Date","Company"],d.upcoming.map(t=>[t.date,t.name]));
      if(page==="calendar")return list((d.changes||[]).map(c=>c.date+" · "+c.sym+" · "+c.change));
      const symbols=d.sp500 || d.tickers.map(t=>t.sym);
      return "<h2>Explore companies</h2>"+symbols.slice(0,8).map(t=>'<a href="/finance/'+(page==="screener"?"quote":page)+'/?sym='+encodeURIComponent(t)+'">'+esc(t)+'</a>').join(" · ");
    }
    if(key==="sports" && !["/sports/","/sports/scores/"].includes(path)) {
      const league = url.searchParams.get("lg") || "nfl";
      const lg = Object.hasOwn(LEAGUES, league) ? league : "nfl";
      if (path === "/sports/model-history/") {
        const history = await data(env,origin,"/data/sports/model/evolution.json");
        const h = history.leagues[lg];
        if (!h) return "";
        const extra = {nfl:"Play efficiency and quarterback", nhl:"Expected goals", mlb:"Starting pitchers"}[lg] || "League adjustments";
        return "<h2>" + esc(h.label) + "</h2>" + h.ladder.map(step =>
          "<h3>" + esc(step.id === "extra" ? extra : step.label) + "</h3><p>" +
          esc(step.id === "extra" ? "" : step.note) + " Brier score " + esc(step.pooled?.brier) + "</p>").join("");
      }
      if (path === "/sports/teams/" || path === "/sports/odds/") {
        const [teams,model] = await Promise.all([data(env,origin,"/data/sports/teams.json"),
          data(env,origin,"/data/sports/model/"+lg+".json").catch(() => ({}))]);
        const roster = teams.leagues[lg] || [];
        if (path === "/sports/teams/") return table(lg.toUpperCase()+" teams",["Team","Rating"],
          roster.map(t=>[t.name,model.teams?.[t.id]?.rating ?? "—"]).sort((a,b)=>Number(b[1])-Number(a[1])));
        return table(lg.toUpperCase()+" playoff chances",["Team","Playoffs"],roster
          .filter(t=>model.odds?.[t.id]?.playoff != null)
          .sort((a,b)=>model.odds[b.id].playoff-model.odds[a.id].playoff)
          .map(t=>[t.name,(100*model.odds[t.id].playoff).toFixed(1)+"%"]));
      }
      if(path==="/sports/track-record/"){
        const d=await data(env,origin,"/data/sports/track/summary.json");
        return list(Object.entries(d?.leagues||{}).filter(([,v])=>v.stats?.n).map(([lg,v])=>lg.toUpperCase()+" · "+v.stats.n+" graded forecasts"));
      }
      return "";
    }
    if (key === "finance") return marketHtml(await market(env, origin, ctx));
    if (key === "sports") return sportsHtml(origin, ctx, null);
    const m = /^team:([a-z]+):(\w+)$/.exec(key);
    if (m && LEAGUES[m[1]]) { const t = [m[1], m[2]]; t.env = env; return sportsHtml(origin, ctx, t); }
    return "";
  })).transform(resp);
}

async function lastUpdated(env, origin, ctx) {
  return cached("updated", 300, ctx, async () => {
    const all = await Promise.all(["/data/finance/status.json", "/data/sports/status.json"].map((p) => data(env, origin, p).catch(() => null)));
    const t = all.map((s) => s && Date.parse(s.updated)).filter((x) => x > 0);
    return t.length ? Math.max(...t) : 0;
  });
}

function homePage(resp, url, env, ctx) {
  const origin = url.origin;
  const mkt = market(env, origin, ctx).catch(() => null);
  const upd = lastUpdated(env, origin, ctx).catch(() => 0);
  return new HTMLRewriter()
    .on("#lastUpd", fill(async () => { const t = await upd; return t ? esc(new Date(t).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" }).toUpperCase() + ", " + etTime(t).toUpperCase()) : ""; }))
    .on("#dataAt", fill(async () => { const t = await upd; return t ? esc(etTime(t).toUpperCase()) : ""; }))
    .on("#cardMkt", fill(async () => {
      const m = await mkt, s = m && m.tiles.find((t) => t.id === "spx");
      return s ? `S&amp;P 500 <b>${esc(s.price)} ${esc(s.ch.replace(" +", "").replace(" −", ""))}</b> · ${esc(m.label || "AS OF " + etStamp(m.asOf))}` : "";
    }))
    .on("#cardSprt", fill(async () => {
      const lists = await Promise.all(PRO.map((lg) => scoreboard(lg, origin, ctx).catch(() => null)));
      if (lists.every((x) => x === null)) return "";
      const all = [].concat(...lists.filter(Boolean));
      const live = all.filter((g) => g.state === "in"), next = all.filter((g) => g.state === "pre" && g.at > Date.now()).sort((a, b) => a.at - b.at);
      if (live.length) { const g = live[0]; return `<b>${live.length} IN PROGRESS</b> · ${esc(LEAGUES[g.lg][0] + " " + g.away.ab + " " + g.away.sc + "-" + g.home.sc + " " + g.home.ab)}`; }
      if (next.length) { const g = next[0]; return `NEXT · <b>${esc(LEAGUES[g.lg][0] + " " + g.away.ab + " @ " + g.home.ab)}</b> TODAY ${esc(etTime(g.at).toUpperCase())}`; }
      return all.length ? "Today's games are final · scores and schedules for every league" : "Scores and schedules for every league";
    }))
    .on("#now", fill(async () => {
      const m = await mkt;
      if (!m || !m.tiles.length) return "";
      const rows = m.tiles.filter((t) => ["spx", "ixic", "tnx", "vix"].includes(t.id))
        .map((t) => `<dt>${esc(t.name === "Nasdaq" ? "NASDAQ" : t.name)}</dt><dd>${esc(t.price)}</dd><dd class="nk-chg${t.up ? "" : " nk-dn"}">${esc(t.ch)}</dd>`).join("");
      return `<dt class="nk-now-h">MARKETS${m.label ? " · " + esc(m.label) : ""}</dt>${rows}<dd class="nk-now-note">Delayed ~15 min · as of ${esc(etStamp(m.asOf))}</dd>`;
    }))
    .transform(resp);
}

const LG_NAME = { nfl: "NFL", ncaaf: "College football", nba: "NBA", nhl: "NHL", mlb: "MLB", ncaab: "College basketball", ncaah: "College hockey" };
const fmt = (n) => Number(n).toLocaleString("en-US");

function hoodPage(resp, url, env, ctx) {
  const origin = url.origin;
  const site = cached("site", 600, ctx, () => data(env, origin, "/data/site.json")).catch(() => null);
  const keyOf = { tick: ["markets", "tickersSearchable"], own: ["markets", "ownershipFiles"], mem: ["markets", "indexMembers"], games: ["sports", "historyGames"],
    teams: ["sports", "teamsRated"], picks: ["sports", "picksGraded"], songs: ["music", "songs"], arts: ["music", "artists"] };
  return new HTMLRewriter()
    .on("#nums [data-k]", fill(async (el) => {
      const s = await site, k = keyOf[el.getAttribute("data-k")];
      const v = s && k && (s[k[0]] || {})[k[1]];
      return typeof v === "number" ? esc(fmt(v)) : "";
    }))
    .on("#numsNote", fill(async () => { const s = await site; const t = s && Date.parse(s.updated); return t ? "Counted from the published files, " + esc(etStamp(t)) + "." : ""; }))
    .on("#trk", fill(async () => {
      const T = await cached("track", 600, ctx, () => data(env, origin, "/data/sports/track/summary.json"));
      const a = (T && T.all) || {};
      if (!a.n) return '<p class="note">Collecting games: the scorecard appears once the first picks are graded.</p>';
      const pc = (x) => Math.round(x * 100) + "%";
      // same cards as the page's own scorecard (under-the-hood/index.html), minus the per-league miss tile
      const thru = T.updated ? new Date(T.updated).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET" : "—";
      const top = Object.entries(T.leagues || {}).map(([k, v]) => [k, (v && v.stats) || {}]).filter((x) => x[1].n).sort((p, q) => q[1].n - p[1].n)[0];
      const mix = top && top[1].n / a.n >= 0.35 ? " · " + pc(top[1].n / a.n) + " of picks are " + (LG_NAME[top[0]] || top[0].toUpperCase()) + " (" + pc(top[1].acc) + " right, home team won " + pc(top[1].homeRate) + "); per-league results on the track record page" : "";
      return [["Graded through", thru, fmt(a.decided) + " of " + fmt(a.n) + " picks had a clear favorite and a winner (ties and near-50/50 calls are left out of win %)"],
        ["Picked the winner", pc(a.acc), "home team won " + pc(a.homeRate) + mix],
        ["Brier score", a.brier.toFixed(3).replace(/^0/, ""), "coin flip .250" + (typeof a.homeBrier === "number" ? " · always-home " + a.homeBrier.toFixed(3).replace(/^0/, "") : "") + " · lower is better"]]
        .map((x) => `<div class="n spt"><div class="k">${esc(x[0])}</div><div class="v">${esc(x[1])}</div><div class="d">${esc(x[2])}</div></div>`).join("");
    }))
    .on("#cal", fill(async () => '<text x="280" y="125" fill="#7fc78a" font-size="14" text-anchor="middle">The chart draws when JavaScript is on.</text>'))
    .on("#fit", fill(async () => {
      const t = await cached("tuned", 600, ctx, () => data(env, origin, "/data/sports/model/tuned.json"));
      const rows = Object.keys(LG_NAME).filter((k) => t[k] && t[k].seasons).map((k) => {
        const x = t[k], base = (x.folds || []).map((f) => (f.preset || {}).logloss).filter((v) => v > 0);
        const rel = base.length ? x.gain / (base.reduce((a, b) => a + b, 0) / base.length) : null;
        // same four columns as the page's own table (under-the-hood/index.html)
        return `<tr><th scope="row">${LG_NAME[k]}</th><td class="r">${x.seasons[0]}–${x.seasons[1]}</td><td class="r">${fmt(x.games)}</td><td class="r">${x.adopt && rel !== null ? (rel * 100).toFixed(1) + "%" : "kept simple"}</td></tr>`;
      });
      const when = t.updated ? '<tr><td colspan="4" class="note">Fit run ' + esc(new Date(t.updated).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })) + "</td></tr>" : "";
      return rows.length ? rows.join("") + when : '<tr><td colspan="4" class="note">Collecting games: results appear after the first full season is fit.</td></tr>';
    }))
    .on("#log", fill(async () => {
      const c = await cached("changes", 600, ctx, () => data(env, origin, "/data/changes.json")).catch(() => null);
      const items = ((c && c.items) || []).filter((x) => !WIP.test(x.msg)).slice(0, 12);
      if (!items.length) return '<li class="note">The change history is on <a href="https://github.com/nathanskown/nathanskown.dev/commits/main">GitHub</a>.</li>';
      return items.map((x) => `<li><time datetime="${esc(x.at)}">${esc(new Date(x.at).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" }))}</time> ${esc(x.msg)}</li>`).join("");
    }))
    .transform(resp);
}

export function addSnapshot(resp, url, env, ctx) {
  try {
    if (resp.status !== 200 || !(resp.headers.get("content-type") || "").includes("text/html")) return resp;
    let out;
    if (url.pathname === "/") out = homePage(resp, url, env, ctx);
    else if (url.pathname === "/under-the-hood/") out = hoodPage(resp, url, env, ctx);
    else out = sectionPage(resp, url, env, ctx);
    const h = new Headers(out.headers);
    h.delete("etag");          // the body now differs from the file, so the file's validators no longer describe it
    h.delete("last-modified");
    h.set("cache-control", "no-cache");
    return new Response(out.body, { status: out.status, statusText: out.statusText, headers: h });
  } catch (e) {
    return resp;
  }
}
