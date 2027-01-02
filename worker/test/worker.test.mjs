// Unit tests for the site Worker's pure helpers and the music replay rule. No network.
// Run: node --test worker/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// worker/music.js imports "cloudflare:workers"; give it a tiny stand-in so it loads under Node
register("data:text/javascript," + encodeURIComponent(`
  export async function load(url,ctx,next) {
    if(url.endsWith(".json")) return next(url,{...ctx,importAttributes:{type:"json"}});
    return next(url,ctx);
  }
  export async function resolve(spec, ctx, next) {
    if (spec === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true };
    return next(spec, ctx);
  }`));

const { dispatchesFor, cronMatches, fieldMatches, SCHEDULES } = await import("../cron.js");
const { rateKey, bucketFor, allowLocal, errorTtl } = await import("../guard.js");
const { errorCode, partPrice, form4Rows, oneReport, endOnQuote } = await import("../quote.js");
const { isWebLink, parseFeed } = await import("../live.js");
const { cleanParams } = await import("../sports.js");
const { ipHashInput, readJson, MusicBoard } = await import("../music.js");

const at = (iso) => new Date(iso);
const due = (iso) => dispatchesFor(at(iso)).map((d) => d.workflow + ":" + d.jobs).sort();

test("cron fields", () => {
  assert.ok(fieldMatches("13-21", 13) && fieldMatches("13-21", 21) && !fieldMatches("13-21", 22));
  assert.ok(fieldMatches("0,6", 6) && !fieldMatches("0,6", 3));
  assert.ok(fieldMatches("*/15", 30) && !fieldMatches("*/15", 31));
  assert.ok(fieldMatches("*", 59));
  assert.ok(cronMatches("23 9 3 * *", at("2026-12-03T09:23:00Z")) && !cronMatches("23 9 3 * *", at("2026-12-04T09:23:00Z")));
});

test("cron -> workflow jobs, same as the workflow files", () => {
  // Monday 2026-11-30
  assert.deepEqual(due("2026-11-30T13:07:00Z"), ["refresh-finance.yml:market fed"]);
  assert.deepEqual(due("2026-11-30T21:07:00Z"), ["refresh-finance.yml:market fed"]);
  assert.deepEqual(due("2026-11-30T22:07:00Z"), []);                       // weekday 22:07: nothing
  assert.deepEqual(due("2026-11-30T11:17:00Z"), ["refresh-finance.yml:daily screener notes fed"]);
  assert.deepEqual(due("2026-11-30T14:17:00Z"), ["refresh-finance.yml:macro", "refresh-sports.yml:live"]);
  assert.deepEqual(due("2026-11-30T03:17:00Z"), ["refresh-sports.yml:live"]);
  assert.deepEqual(due("2026-11-30T09:17:00Z"), ["refresh-sports.yml:live"]);
  assert.deepEqual(due("2026-11-30T08:17:00Z"), []);
  assert.deepEqual(due("2026-11-30T10:41:00Z"), ["refresh-sports.yml:daily"]);
  assert.deepEqual(due("2026-11-30T02:47:00Z"), ["refresh-sports.yml:live"]);  // half-hour runs through the game window
  assert.deepEqual(due("2026-11-30T00:47:00Z"), ["refresh-sports.yml:live"]);
  assert.deepEqual(due("2026-11-30T18:47:00Z"), ["refresh-sports.yml:live"]);
  assert.deepEqual(due("2026-11-30T06:47:00Z"), []);
  assert.deepEqual(due("2026-11-30T14:47:00Z"), []);
  // Saturday 2026-11-28: weekend headlines at 14:07 and 22:07 only
  assert.deepEqual(due("2026-11-28T14:07:00Z"), ["refresh-finance.yml:market fed"]);
  assert.deepEqual(due("2026-11-28T15:07:00Z"), []);
  assert.deepEqual(due("2026-11-28T22:07:00Z"), ["refresh-finance.yml:market fed"]);
  // after-close market run (weekdays 21:37)
  assert.deepEqual(due("2026-11-30T21:37:00Z"), ["refresh-finance.yml:market"]);
  assert.deepEqual(due("2026-11-28T21:37:00Z"), []);
  // quarterly 13F: 1st, 4th, 9th, 16th of Mar/Jun/Sep/Dec
  assert.deepEqual(due("2026-12-04T09:23:00Z"), ["refresh-finance.yml:quarterly"]);
  assert.deepEqual(due("2026-12-03T09:23:00Z"), []);
  assert.deepEqual(due("2027-01-04T09:23:00Z"), []);
});

test("every schedule minute is covered by the wrangler trigger", async () => {
  const { readFileSync } = await import("node:fs");
  const cfg = JSON.parse(readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  const minutes = cfg.triggers.crons[0].split(" ")[0].split(",").map(Number);
  for (const [, line] of SCHEDULES) for (const m of line.split(" ")[0].split(",")) assert.ok(minutes.includes(+m), line);
});

test("cron lines match the workflow files", async () => {
  const { readFileSync } = await import("node:fs");
  for (const wf of new Set(SCHEDULES.map((s) => s[0]))) {
    const yml = readFileSync(new URL("../../.github/workflows/" + wf, import.meta.url), "utf8");
    const lines = [...yml.matchAll(/- cron: "([^"]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(SCHEDULES.filter((s) => s[0] === wf).map((s) => s[1]).sort(), lines, wf);
  }
});

test("rate-limit keys and buckets", () => {
  assert.equal(rateKey("203.0.113.9", "api"), "api|203.0.113.9");
  assert.equal(rateKey("2001:DB8:1:2:3:4:5:6", "api"), "api|2001:db8:1:2::/64");
  assert.equal(rateKey("2001:db8:1:2:ffff::1", "api"), rateKey("2001:db8:1:2:3:4:5:6", "api"));
  assert.equal(rateKey("2001:db8::1", "heavy"), "heavy|2001:db8:0:0::/64");
  assert.equal(rateKey(null, "api"), "api|unknown");
  assert.equal(bucketFor("/api/quote", new URLSearchParams("part=filings&cik=1")), "heavy");
  assert.equal(bucketFor("/api/quote", new URLSearchParams("part=fin&cik=1")), "heavy");
  assert.equal(bucketFor("/api/quote", new URLSearchParams("part=lite&sym=A")), "api");
  assert.equal(bucketFor("/api/espn/x", new URLSearchParams()), "api");
  const t = 1e12;
  let ok = 0;
  for (let i = 0; i < 10; i++) if (allowLocal("k", 3, t)) ok++;
  assert.equal(ok, 3);
  assert.ok(allowLocal("k", 3, t + 61000), "new window");
});

test("on New Year's Day, year to date is still the old year's until the first session", async () => {
  const real = globalThis.fetch, day = (iso) => Date.parse(iso) / 1000;
  const run = async (stamps, closes) => {
    const chart = { chart: { result: [{ meta: { regularMarketPrice: closes.at(-1), chartPreviousClose: closes.at(-2), regularMarketTime: stamps.at(-1) + 23400, currency: "USD", longName: "Apple", fiftyTwoWeekHigh: 200, fiftyTwoWeekLow: 50 },
      timestamp: stamps, indicators: { quote: [{ close: closes, volume: closes.map(() => 1e6) }] } }] } };
    globalThis.fetch = async (url) => String(url).includes("headline") ? new Response("<rss></rss>", { status: 200 }) : new Response(JSON.stringify(chart), { status: 200 });
    return partPrice("AAPL");
  };
  try {
    const old = ["2025-12-31T14:30:00Z", "2026-01-02T14:30:00Z", "2026-06-15T13:30:00Z", "2026-12-31T14:30:00Z"].map(day);
    const a = await run(old, [80, 82, 90, 100]); // the last session is Dec 31, 2026, whatever today's date is
    assert.equal(a.ytd, 25); assert.equal(a.charts.YTD.c.length, 4);
    const b = await run([...old, day("2027-01-04T14:30:00Z")], [80, 82, 90, 100, 103]); // the first session of 2027
    assert.equal(b.ytd, 3); assert.equal(b.charts.YTD.c.length, 2);
    // the chart page prints last point over first, so that has to be the same figure as ytd
    for (const x of [a, b]) { const c = x.charts.YTD.c; assert.equal(Math.round((c.at(-1) / c[0] - 1) * 1e4) / 100, x.ytd); }
    // the same for the 1-year chart and y1, whatever today's date is
    for (const x of [a, b]) { const c = x.charts["1Y"].c; assert.equal(Math.round((c.at(-1) / c[0] - 1) * 1e4) / 100, x.y1); }
    const n = await run(old.slice(1), [82, 90, 100]); // listed during the year: no earlier close, so it starts at its first
    assert.equal(n.ytd, null); assert.deepEqual(n.charts.YTD.c, [82, 90, 100]);
  } finally { globalThis.fetch = real; }
});

test("part=price computes the year change from the quote price", async () => {
  const real = globalThis.fetch;
  const day = (iso) => Date.parse(iso) / 1000;
  const chart = (price) => ({
    chart: { result: [{
      meta: { regularMarketPrice: price, chartPreviousClose: price - 1, regularMarketTime: day("2026-11-30T15:00:00Z"), currency: "USD", longName: "Apple", fiftyTwoWeekHigh: 200, fiftyTwoWeekLow: 100 },
      timestamp: [day("2025-12-15T15:00:00Z"), day("2026-01-02T15:00:00Z"), day("2026-11-28T15:00:00Z")],
      indicators: { quote: [{ close: [price - 10, price - 5, price], volume: [1e6, 1e6, 1e6] }] },
    }] },
  });
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("headline")) return new Response("<rss></rss>", { status: 200 });
    const price = u.includes("GSPC") ? 7000 : 100;
    return new Response(JSON.stringify(chart(price)), { status: 200 });
  };
  try {
    const out = await partPrice("AAPL");
    assert.equal(out.quote.price, 100);
    assert.equal(typeof out.ytd, "number");
    assert.ok(out.charts["1D"].c.length > 0);
  } finally {
    globalThis.fetch = real;
  }
});

test("error answers: short codes, cache times", () => {
  assert.equal(errorCode("price unavailable: HTTP 404 https://query1.finance.yahoo.com/v8/..."), "unknown_symbol");
  assert.equal(errorCode("price unavailable: HTTP 500 https://query1..."), "price_unavailable");
  assert.equal(errorCode("HTTP 429 https://data.sec.gov/..."), "rate_limited");
  assert.equal(errorCode("request budget used up"), "rate_limited");
  assert.equal(errorCode("TypeError: something"), "upstream_unavailable");
  assert.equal(errorTtl(404), 60);
  assert.equal(errorTtl(502), 60);
  assert.equal(errorTtl(400), 0);
});

test("feed links: web only", () => {
  assert.ok(isWebLink("https://www.sec.gov/x"));
  assert.ok(isWebLink(" http://example.com/a?b=1 "));
  assert.ok(!isWebLink("javascript:alert(1)"));
  assert.ok(!isWebLink("data:text/html,hi"));
  assert.ok(!isWebLink("//evil.example"));
  assert.ok(!isWebLink('https://a.example/"><script>'));
});

test("dc-runtime drops non-web hrefs", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../assets/dc-runtime.js", import.meta.url), "utf8");
  const m = src.match(/var bare = .*\n\s*if \((.*)\) continue;/);
  assert.ok(m, "href check present");
  const drop = (val) => { const bare = val.replace(/[\x00-\x20]+/g, ""); return eval(m[1]); };
  for (const v of ["javascript:alert(1)", " java\tscript:x", "JAVASCRIPT:x", "data:text/html,x", "vbscript:x"]) assert.ok(drop(v), v);
  for (const v of ["https://x.example", "http://x", "/finance/", "Main.dc.html?sym=AAPL", "#top", "mailto:a@b.c", "?q=1"]) assert.ok(!drop(v), v);
});

test("ESPN params: only shapes the pages send", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  const q = (s) => cleanParams(new URLSearchParams(s), now).toString();
  assert.equal(q("dates=20261129&groups=80&limit=300"), "dates=20261129&groups=80&limit=300");
  assert.equal(q("limit=301"), "limit=500");
  assert.equal(q("limit=7"), "limit=25");
  assert.equal(q("limit=99999"), "limit=1000");
  assert.equal(q("limit=0"), "");
  assert.equal(q("dates=19990101"), "");             // far from today: dropped
  assert.equal(q("dates=20261340"), "");             // not a real day
  assert.equal(q("dates=20261101-20261130"), "");    // ranges not used by the pages
  assert.equal(q("seasontype=2&week=13"), "seasontype=2&week=13");
  assert.equal(q("seasontype=9&week=99"), "");
  assert.equal(q("season=2026&event=401772839"), "event=401772839&season=2026");
  assert.equal(q("season=3000"), "");
  assert.equal(q("level=3&foo=1&groups=80,81"), "level=3");
  assert.equal(q("limit=300&limit=25"), "limit=300");   // first value wins: one key per request
  assert.equal(q("week=05"), "week=5");
});

test("music: salted IP hash input, body cap", async () => {
  assert.equal(ipHashInput("1.2.3.4", ""), "nskn-lb|1.2.3.4");
  assert.equal(ipHashInput("1.2.3.4", undefined), "nskn-lb|1.2.3.4");
  assert.equal(ipHashInput("1.2.3.4", "s3cret"), "nskn-lb|s3cret|1.2.3.4");
  const req = (body, headers = {}) => new Request("https://x/api/music/daily", { method: "POST", body, headers });
  assert.deepEqual(await readJson(req('{"a":"start"}'), 2000), { a: "start" });
  await assert.rejects(readJson(req("{}", { "content-length": "999999" }), 2000), (e) => e.tooBig === true);
  const big = new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode("x".repeat(500))); c.close(); } });
  await assert.rejects(readJson(new Request("https://x/", { method: "POST", body: big, duplex: "half" }), 2000), (e) => e.tooBig === true);
  await assert.rejects(readJson(req("not json"), 2000), (e) => !e.tooBig);
});

// ---------- replay rule, against a fake Durable Object store ----------
function fakeStorage() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
    async put(k, v) { m.set(k, structuredClone(v)); },
    async delete(ks) { for (const k of [].concat(ks)) m.delete(k); },
    async list({ prefix }) { return new Map([...m].filter(([k]) => k.startsWith(prefix))); },
  };
}
const chicagoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const artist = (n) => ({ name: "Artist" + n, tracks: [{ name: "Hit" + n }, { name: "B" + n }], picked: ["Hit" + n, "B" + n], tags: ["rock"] });

async function playAll(board, ip, how) {
  let r = (await board.daily({ a: "start", game: "artist" }, ip)).body;
  const sid = r.sid;
  for (let i = 0; i < 5; i++) {
    const body = how === "skip" ? { a: "skip", sid } : { a: "guess", sid, guess: "Artist" + i };
    r = (await board.daily(body, ip)).body;
    assert.ok(r.done, JSON.stringify(r));
    r = (await board.daily({ a: "next", sid }, ip)).body;
  }
  assert.ok(r.final);
  return sid;
}

test("music daily ready says whether a schedule is loaded and nothing else", async () => {
  const storage = fakeStorage();
  const board = new MusicBoard({ storage }, {});
  assert.deepEqual(await board.dailyReady(), { ready: false });
  storage.m.set("sched:" + chicagoToday(), { track: [0, 1, 2, 3, 4], artist: [0, 1, 2, 3, 4] });
  assert.deepEqual(await board.dailyReady(), { ready: true });
});

test("music: a second run from the same connection can't be posted", async () => {
  const storage = fakeStorage();
  const board = new MusicBoard({ storage }, {});
  storage.m.set("sched:" + chicagoToday(), { track: [], artist: [0, 1, 2, 3, 4].map(artist) });
  const IP = "aaaaaaaaaaaaaaaaaaaa", OTHER = "bbbbbbbbbbbbbbbbbbbb";
  const first = await playAll(board, IP, "skip");                  // skips everything: every answer revealed
  const replay = await playAll(board, IP, "guess");                // then aces it
  const r1 = await board.score({ sid: replay, name: "Replayer", secret: "0123456789abcdef" }, IP);
  assert.equal(r1.status, 409);
  assert.equal(r1.body.error, "practice_run");
  const r2 = await board.score({ sid: first, name: "Honest", secret: "0123456789abcdef" }, IP);
  assert.equal(r2.status, 200);
  const other = await playAll(board, OTHER, "guess");              // another connection counts normally
  const r3 = await board.score({ sid: other, name: "Someone", secret: "fedcba9876543210" }, OTHER);
  assert.equal(r3.status, 200);
  assert.equal(r3.body.top[0].name, "Someone");
  assert.equal(r3.body.top[0].score, 25);
});

test("music: yesterday's board is yesterday's, under its own date", async () => {
  const storage = fakeStorage(), board = new MusicBoard({ storage }, {});
  const day = new Date(Date.parse(chicagoToday() + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  storage.m.set("d:track:" + day, [{ name: "Ann", score: 20, max: 25, date: day, t: 1 }]);
  assert.deepEqual((await board.board("track", "today")).entries, []);
  const y = await board.board("track", "yesterday");
  assert.equal(y.date, day); assert.equal(y.scope, "yesterday"); assert.equal(y.entries[0].name, "Ann");
});

// ---------- /api/quote with a fake upstream ----------
const { handleQuote } = await import("../quote.js");
const ctx = { waitUntil() {} };
globalThis.caches = { default: { async match() { return undefined; }, async put() {} } };

test("part=lite: one Yahoo call, small answer, measured against the prior day's bar", async () => {
  const calls = [];
  const day = 86400, now = 1764772800;   // a Wednesday, so the bars before it are trading days
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 101.5, chartPreviousClose: 90, regularMarketTime: now,
      currency: "USD", longName: "Test Co" }, timestamp: [now - 2 * day, now - day, now], indicators: { quote: [{ close: [95, 100, 101.5], volume: [5, 5, 5] }] } }] } }), { status: 200 });
  };
  const res = await handleQuote(new Request("https://nathanskown.dev/api/quote?part=lite&sym=test"), ctx);
  const j = await res.json();
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/v8\/finance\/chart\/TEST\?range=5d&interval=1d/);
  assert.deepEqual(j.quote, { price: 101.5, prev: 100, chg: 1.5, pct: 1.5, time: now, currency: "USD", name: "Test Co" });
  assert.equal(j.api, 14);
  assert.match(res.headers.get("cache-control"), /max-age=120/);
});

test("unknown symbol: short code, cached 1 min, no upstream address", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 404 });
  const res = await handleQuote(new Request("https://nathanskown.dev/api/quote?part=lite&sym=ZZZZZ"), ctx);
  const txt = await res.text();
  assert.equal(res.status, 404);
  assert.equal(txt, '{"error":"unknown_symbol"}');
  assert.match(res.headers.get("cache-control"), /max-age=60/);
});

test("filings: SEC refusing everything stays under 50 outbound requests", async () => {
  let n = 0;
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => realSetTimeout(fn, ms > 1000 ? 0 : ms);   // skip the back-off waits
  const recent = { form: [], accessionNumber: [], filingDate: [], reportDate: [], primaryDocument: [], items: [] };
  for (let k = 0; k < 40; k++) {
    recent.form.push(k % 2 ? "4" : "SC 13G"); recent.accessionNumber.push("0000000000-26-" + String(k).padStart(6, "0"));
    recent.filingDate.push("2026-11-01"); recent.reportDate.push(""); recent.primaryDocument.push("x.xml"); recent.items.push("");
  }
  globalThis.fetch = async (url) => {
    n++;
    if (/submissions/.test(url)) return new Response(JSON.stringify({ name: "Test", filings: { recent } }), { status: 200 });
    return new Response("slow down", { status: 429 });
  };
  try {
    const res = await handleQuote(new Request("https://nathanskown.dev/api/quote?part=filings&cik=320193"), ctx);
    assert.equal(res.status, 200);
    assert.ok(n <= 41, "outbound requests: " + n);
    console.log("filings outbound requests with SEC refusing:", n);
  } finally { globalThis.setTimeout = realSetTimeout; }
});

/* ---------- Dingers derby leaderboard ---------- */
const { scoreOf, isOpen } = await import("../dingers.js");
const { DingersCore } = await import("../dingers-core.js");
const { cleanName, sha, safeEqual } = await import("../music.js");

test("dingers: a day is open while it's that date somewhere", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  assert.ok(isOpen("2026-12-20", now) && isOpen("2026-12-21", now) && isOpen("2026-12-19", now));
  assert.ok(!isOpen("2026-12-18", now) && !isOpen("2026-12-22", now) && !isOpen("2026-13-40", now) && !isOpen("", now));
});
test("dingers: the score comes from the swings, and only from a finished round", () => {
  const late = Array.from({ length: 10 }, () => [900, 0, 0]);
  assert.equal(scoreOf("2026-12-20", late), null);                              // ten misses: nothing to post
  assert.equal(scoreOf("2026-12-20", [[0, 0.2, 0]]), null);                     // not finished
  assert.equal(scoreOf("2026-12-20", [["x", 0, 0]]), null);
  assert.equal(scoreOf("2026-12-20", { score: 99 }), null);
  let tape = []; while (tape.length < 400 && !scoreOf("2026-12-20", tape)) tape.push(tape.length % 3 ? [5, 0.2, 0] : [tape.length, 0.2, 0]);
  const r = scoreOf("2026-12-20", tape);
  assert.ok(r && r.score >= r.hr && r.far > 300);
  assert.equal(scoreOf("2026-12-20", tape.concat([[0, 0.2, 0]])), null);         // nothing after the last out
});
test("dingers: best score per name, names belong to whoever claimed them", async () => {
  const m = new Map(), core = new DingersCore({ get: async k => m.get(k), put: async (k, v) => { m.set(k, v); }, list: async () => new Map(), delete: async () => {} }, { cleanName, sha, safeEqual });
  const A = "a".repeat(32), B = "b".repeat(32), R = (score, far = 420) => ({ score, hr: score, far, park: "ivy" }), D = "2026-12-20";
  const empty=await core.board(D);
  assert.strictEqual(await core.board(D),empty);
  assert.equal(empty.today.length,0);
  assert.equal((await core.score(D, { name: "Ann", secret: A }, R(8), "1")).body.rank, 1);
  assert.equal((await core.score(D, { name: "Bob", secret: B }, R(11), "2")).body.rank, 1);
  assert.equal((await core.score(D, { name: "ann", secret: B }, R(40), "2")).status, 409);
  const low = (await core.score(D, { name: "Ann", secret: A }, R(3), "1")).body;
  assert.ok(low.kept && low.best === 8 && low.rank === 2);
  assert.equal((await core.score(D, { name: "Ann", secret: A }, R(12), "1")).body.rank, 1);
  const b = await core.board(D);
  assert.deepEqual(b.today.map(e => [e.name, e.score]), [["Ann", 12], ["Bob", 11]]);
  assert.equal(b.all.length, 2); assert.ok(!("t" in b.today[0]));
});

test("dingers: rolling boards include each player once and exclude future rounds", async () => {
  const scores=new Map(), core=new DingersCore({
    get:async k=>scores.get(k), list:async()=>scores
  },{});
  for(const [date,name,score] of [["01","Amy",15],["02","Alex",13],["23","Bo",11],["25","Sam",7],["31","SAM",9]]){
    scores.set("d:2026-12-"+date,[{name,score,far:401,t:1}]);
  }
  const b=await core.board("2026-12-31");
  assert.deepEqual(b.week.map(x=>x.score),[9]);
  assert.deepEqual(b.month.map(x=>x.score),[13,11,9]);
  assert.deepEqual((await core.board("2026-12-30")).week.map(x=>x.score),[7]);
});

test("dingers: /dingers redirects to the WIP page and keeps the query", async () => {
  const { default: worker } = await import("../index.js");
  const seen = [];
  const env = { ASSETS: { fetch: async (request) => { seen.push(new URL(request.url).pathname + new URL(request.url).search); return new Response(request.url); } } };
  const origin = "https://nathanskown.dev";
  const cases = [
    ["/dingers/", "/wip/dingers/"],
    ["/dingers", "/wip/dingers/"],
    ["/dingers/index.html", "/wip/dingers/"],
    ["/dingers/?showcase=homer", "/wip/dingers/?showcase=homer"],
    ["/dingers?showcase=homer", "/wip/dingers/?showcase=homer"],
    ["/dingers/index.html?derby=12", "/wip/dingers/?derby=12"],
  ];
  for (const [path, location] of cases) {
    const response = await worker.fetch(new Request(origin + path), env, {});
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get("location"), location, path);
    assert.match(response.headers.get("cache-control") || "", /max-age=3600/, path);
  }
  assert.equal(seen.length, 0, "a redirect does not fetch the page");
  const page = await worker.fetch(new Request(origin + "/wip/dingers/?showcase=homer"), env, {});
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("location"), null);
  const live = await worker.fetch(new Request(origin + "/wip/dingers/js/world.js?v=123"), env, {});
  assert.equal(live.status, 200);
  assert.equal(await live.text(), origin + "/wip/dingers/js/world.js?v=123");
  // files under /dingers/ were not a second copy of the game before it left WIP
  const asset = await worker.fetch(new Request(origin + "/dingers/js/world.js?v=123"), env, {});
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), origin + "/dingers/js/world.js?v=123");
  const api = await worker.fetch(new Request(origin + "/api/dingers/nope"), env, {});
  assert.notEqual(api.status, 301);
});

test("a Form 4 counts only for the company it names", () => {
  const x = "<issuer><issuerCik>0000797468</issuerCik></issuer><rptOwnerName>BERKSHIRE HATHAWAY INC</rptOwnerName><nonDerivativeTransaction><transactionDate><value>2026-12-18</value></transactionDate>" +
    "<transactionCoding><transactionCode>P</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>100</value></transactionShares><transactionPricePerShare><value>50</value></transactionPricePerShare></transactionAmounts></nonDerivativeTransaction>";
  assert.deepEqual(form4Rows("1067983", x, "2026-12-21"), []);
  assert.equal(form4Rows("797468", x, "2026-12-21")[0].price, 50);
  assert.equal(form4Rows("797468", x, "2026-12-21")[0].nameFmt, "first-last", "the page must not turn the name round a second time");
  const local = x + '<footnote id="F1">Price in Argentine pesos</footnote>';
  assert.equal(form4Rows("797468", local, "2026-12-21")[0].price, null);
});

test("RSS quotes decode numeric references without accepting invalid code points", () => {
  const items = parseFeed("<item><title>&#x2018;A&#8217; &amp; B &#99999999;</title><link>https://example.org/</link></item>");
  assert.equal(items[0].title, "‘A’ & B &#99999999;");
});

test("a pending merger needs merger papers, and ends when the deal closes or is called off", async () => {
  const { pendingDeal, dealCash } = await import("../quote.js");
  const f = (form, filingDate, items = "") => ({ form, filingDate, items, accessionNumber: "x", primaryDocument: "y" });
  const old = [f("8-K", "2026-10-01", "1.01,2.01"), f("425", "2026-09-17")];
  const live = [f("DEFA14A", "2026-12-09"), f("8-K", "2026-12-09", "1.01,5.02,8.01,9.01"), ...old];
  assert.equal(pendingDeal(live, "2026-12-23").filingDate, "2026-12-09");
  assert.equal(pendingDeal(old, "2026-12-23"), null, "an ordinary agreement is not a merger");
  assert.equal(pendingDeal([f("8-K", "2027-03-01", "2.01,5.01"), ...live], "2027-03-02"), null, "closed");
  assert.equal(pendingDeal([f("8-K", "2027-01-05", "1.02"), ...live], "2027-01-06"), null, "called off");
  const meeting = [f("DEFA14A", "2026-06-05"), f("8-K", "2026-06-05", "1.01,9.01"), { ...f("DEF 14A", "2026-04-24"), reportDate: "2026-06-05" }];
  assert.ok(pendingDeal([...live, { ...f("DEF 14A", "2026-10-13"), reportDate: "2026-11-13" }], "2026-12-23"), "a meeting already held doesn't hide a merger");
  assert.equal(pendingDeal(meeting, "2026-07-01"), null, "annual-meeting papers beside an ordinary agreement");
  assert.equal(pendingDeal(live, "2027-08-01"), null, "200 days on with no merger proxy");
  assert.equal(dealCash("<p>will acquire it for $267.35 per share in cash, about $14.5&nbsp;billion. Holders receive $267.35 per share in cash</p>"), 267.35);
  assert.equal(dealCash("$20.00 per share in cash, raised to $21.00 per share in cash"), null, "two prices: say neither");
});

test("ticker pages have one address and the lookup returns one company", async () => {
  const { tickerAddress } = await import("../index.js");
  const { handleTicker } = await import("../ticker.js");
  const at = (p) => tickerAddress(new URL("https://nathanskown.dev" + p));
  assert.equal(at("/finance/ir/?ticker=MOD").headers.get("location"), "/finance/ir/?sym=MOD");
  assert.equal(at("/finance/ownership/?s=BRK.B&x=1").headers.get("location"), "/finance/ownership/?sym=BRK.B&x=1");
  assert.equal(at("/finance/ir/?sym=MOD"), null);
  assert.equal(at("/finance/ir/"), null);
  assert.equal(at("/sports/?lg=nfl").headers.get("location"), "/sports/scores/?lg=nfl");
  assert.equal(at("/sports/"), null);
  const env = { ASSETS: { fetch: async () => new Response(JSON.stringify({ t: [["MOD", "MODEXUS SOLUTIONS, INC.", 67347, "NYSE"]] })) } };
  const ask = (s) => { const u = new URL("https://nathanskown.dev/api/ticker?sym=" + s); return handleTicker(new Request(u), env, u); };
  assert.equal((await (await ask("mod")).json()).cik, 67347);
  assert.equal((await ask("NOPE")).status, 404);
  assert.equal((await ask("<x>")).status, 400);
  const u = new URL("https://nathanskown.dev/api/ticker?q=modex");
  assert.deepEqual((await (await handleTicker(new Request(u), env, u)).json()).matches.map((m) => m.sym), ["MOD"]);
});

test("company search puts index members first within each kind of match", async () => {
  const { matchTickers } = await import("../ticker.js");
  const rows = [["HOLO", "MicroCloud Hologram Inc."], ["MBOT", "Microbot Medical Inc."], ["MSFT", "MICROSOFT CORP"], ["MICRO", "Exact Symbol Co"]];
  assert.deepEqual(matchTickers(rows, "micro", 6, new Set(["MSFT"])).map((m) => m.sym), ["MICRO", "MSFT", "HOLO", "MBOT"]);
  assert.deepEqual(matchTickers(rows, "micros").map((m) => m.sym), ["MSFT"], "works without the member list");
  assert.deepEqual(matchTickers([["GOOGL", "Alphabet Inc."]], "google").map((m) => m.sym), ["GOOGL"], "a brand finds its company");
});

test("contact form: closed until it can deliver, then one clean email per message", async () => {
  const { handleContact, cleanMessage } = await import("../contact.js");
  const u = new URL("https://nathanskown.dev/api/contact"), sent = [];
  const ready = { CONTACT_TO: "owner@example.com", EMAIL: { send: async (m) => { sent.push(m); return { messageId: "1" }; } } };
  const good = { name: "Ann\r\nBcc: x@example.com", email: "ann@example.com", message: "Hello there, a real question.", ms: 9000 };
  let ip = 0;
  const post = (body, env = ready, origin = u.origin) => handleContact(new Request(u, { method: "POST", body: JSON.stringify(body),
    headers: { origin, "content-type": "application/json", "CF-Connecting-IP": "203.0.113." + (++ip) } }), env, u);
  const open = async (env) => (await (await handleContact(new Request(u), env, u)).json());
  assert.deepEqual(await open({}), { open: false });
  assert.deepEqual(await open({ EMAIL: ready.EMAIL }), { open: false }, "no address set");
  assert.deepEqual(await open(ready), { open: true }, "and the address is never sent to the browser");
  assert.equal((await post(good, {})).status, 503);
  assert.equal((await post(good, ready, "https://elsewhere.example")).status, 403);
  assert.equal((await post({ ...good, site: "http://spam.example" })).status, 400);
  assert.equal((await post({ ...good, ms: 200 })).status, 400);
  assert.equal(sent.length, 0);
  assert.deepEqual(await (await post(good)).json(), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "owner@example.com");
  assert.equal(sent[0].replyTo.email, "ann@example.com");
  assert.ok(!/[\r\n]/.test(sent[0].subject + sent[0].replyTo.name), "no line breaks reach a header");
  const quiet = console.error; console.error = () => {};
  const failed = await post(good, { ...ready, EMAIL: { send: async () => { throw Object.assign(new Error("x"), { code: "E_RECIPIENT_NOT_ALLOWED" }); } } });
  console.error = quiet;
  assert.equal(failed.status, 502, "a message that did not go out is never reported as sent");
  assert.equal(cleanMessage({ ...good, email: "ann@example" }).error, "email");
  assert.equal(cleanMessage({ ...good, email: "a@b.co, c@d.co" }).error, "email");
  assert.equal(cleanMessage({ ...good, message: "hi" }).error, "message");
  assert.equal(cleanMessage({ ...good, name: " " }).error, "name");
  const same = () => handleContact(new Request(u, { method: "POST", body: JSON.stringify(good), headers: { origin: u.origin, "CF-Connecting-IP": "198.51.100.7" } }), ready, u);
  const codes = []; for (let i = 0; i < 4; i++) codes.push((await same()).status);
  assert.deepEqual(codes, [200, 200, 200, 429]);
});

test("earnings relay: only near dates, only calendar columns", async () => {
  const { validDay, trimCalendar } = await import("../earnings.js");
  const now = Date.parse("2026-12-23T07:00:00Z");
  assert.equal(validDay("2026-12-28", now), true);
  assert.equal(validDay("2026-02-30", now), false);
  assert.equal(validDay("2027-12-28", now), false);
  assert.equal(validDay("../x", now), false);
  const out = trimCalendar({ status: { rCode: 200 }, data: { asOf: "Mon, Dec 28, 2026", rows: [{ symbol: "NKE", time: "time-after-hours", epsForecast: "$0.80", extra: "x" }] } });
  assert.deepEqual(out, { status: { rCode: 200 }, data: { asOf: "Mon, Dec 28, 2026", rows: [{ symbol: "NKE", time: "time-after-hours", epsForecast: "$0.80" }] } });
  assert.deepEqual(trimCalendar({ status: { rCode: 200 }, data: { asOf: null, rows: null } }).data.rows, null);
  assert.equal(trimCalendar({ message: "blocked" }), null);
});

test("www and plain http go to the main address, path and query kept", async () => {
  const { canonicalRedirect } = await import("../index.js");
  for (const [from, to] of [
    ["https://www.nathanskown.dev/finance/?x=1", "https://nathanskown.dev/finance/?x=1"],
    ["http://www.nathanskown.dev/", "https://nathanskown.dev/"],
    ["http://nathanskown.dev/sports/", "https://nathanskown.dev/sports/"],
  ]) {
    const r = canonicalRedirect(new URL(from));
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), to);
  }
  assert.equal(canonicalRedirect(new URL("https://nathanskown.dev/finance/")), null);
});

test("one title and one address per league or month view", async () => {
  const { variantMeta } = await import("../snapshot.js");
  const at = (p) => variantMeta(new URL("https://nathanskown.dev" + p));
  assert.equal(at("/sports/teams/?lg=nfl").full, "NFL teams · Nathan Skown");
  assert.equal(at("/sports/teams/?lg=nfl").url, "https://nathanskown.dev/sports/teams/?lg=nfl");
  assert.equal(at("/sports/model-history/?lg=ncaab").full, "College basketball model history · Nathan Skown");
  assert.equal(at("/finance/notes/?m=2026-11").full, "Data notes, November 2026 · Nathan Skown");
  for (const p of ["/sports/teams/", "/sports/teams/?lg=constructor", "/finance/notes/?m=2026-13", "/finance/notes/?m=\"><b>", "/sports/?lg=nfl"]) assert.equal(at(p), null);
});

test("daily charts end on the quote, never a day behind it", () => {
  const at = (s) => Date.parse(s) / 1000, bars = [at("2026-12-18T14:30:00Z"), at("2026-12-21T14:30:00Z")];
  const quote = { price: 12, time: at("2026-12-22T21:00:00Z") };
  assert.deepEqual(endOnQuote(bars, [10, 11], quote), [[...bars, quote.time], [10, 11, 12]]);
  const same = { price: 11.5, time: at("2026-12-21T21:00:00Z") };
  assert.deepEqual(endOnQuote(bars, [10, 11], same), [[bars[0], same.time], [10, 11.5]]);
  assert.deepEqual(endOnQuote(bars, [10, 11], { price: null, time: quote.time }), [bars, [10, 11]]);
  assert.deepEqual(endOnQuote([], [], quote), [[], []]);
});

test("related owners' Form 4s for one sale count once", () => {
  const row = (acc, shares, left, direct = false) => ({ acc, date: "2026-11-16", code: "S", price: 145, shares, left, direct, name: acc });
  const lots = [[75000, 3231078], [75000, 3290715], [150000, 4916666], [150000, 2014138]];
  const rows = [...lots.map(([s, n]) => row("manager", s, n)), row("parent", 450000, 19978521), ...lots.map(([s, n], i) => row("lp" + i, s, n, true)),
    row("two", 75000, 3231078), row("two", 75000, 3290715)];
  const got = oneReport(rows);
  assert.equal(got.reduce((a, x) => a + x.shares, 0), 450000);
  assert.deepEqual(got.map((x) => x.name), ["lp0", "lp1", "lp2", "lp3"]);
  assert.ok(!("acc" in got[0]) && !("left" in got[0]));
  assert.equal(oneReport([row("a", 1000, 5000, true), row("b", 1000, 9000, true)]).length, 2);
});
