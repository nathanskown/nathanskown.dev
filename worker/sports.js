// Live sports data for the Sports pages: a thin, cached pass-through to ESPN's public site API.
//
//   /api/espn/site/v2/sports/football/nfl/scoreboard      -> https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard
//   /api/espn/v2/sports/hockey/nhl/standings?level=3      -> https://site.api.espn.com/apis/v2/sports/hockey/nhl/standings?level=3
//
// Scoreboards and team schedules are trimmed here to the fields assets/sports-data.js actually reads
// (same ESPN shape, ~85-95% smaller), and the trimmed copy is cached at the edge, so the parse runs about
// once per cache window, not once per visitor. Very large responses skip the trim and pass straight
// through, to stay inside the free plan's per-request CPU limit. Other routes are passed through as-is.
// Only an allowlist of paths and query parameters is forwarded.

import { cacheError } from "./guard.js";

const UPSTREAM = "https://site.api.espn.com/apis/";
const SPORTS = "(?:football|baseball|hockey|basketball|soccer|golf|tennis)";
const LEAGUE = "[a-z0-9.\\-]{2,40}";
const TEAM = "[a-z0-9]{1,12}";

// [pattern, edge cache seconds]
const ROUTES = [
  [new RegExp(`^site/v2/sports/${SPORTS}/${LEAGUE}/scoreboard$`), 30],
  [new RegExp(`^site/v2/sports/${SPORTS}/${LEAGUE}/summary$`), 30],
  [new RegExp(`^site/v2/sports/${SPORTS}/${LEAGUE}/teams/${TEAM}/schedule$`), 300],
  [new RegExp(`^site/v2/sports/${SPORTS}/${LEAGUE}/teams/${TEAM}$`), 600],
  [new RegExp(`^site/v2/sports/${SPORTS}/${LEAGUE}/teams$`), 86400],
  [new RegExp(`^v2/sports/${SPORTS}/${LEAGUE}/standings$`), 900],
];
// Every key the browser-side normalizers read (scores(), schedule() in assets/sports-data.js).
// Pruning keeps these at any depth and drops everything else (logos, links, odds blobs, leaders...).
const KEEP = new Set(("events week season byeWeek team id date endDate name shortName number text type year seasonType " +
  "competitions groupings grouping displayName round status state completed shortDetail detail description period " +
  "displayClock neutralSite venue fullName address city broadcasts names media broadcast notes headline series summary " +
  "competitors homeAway winner score value displayValue records record curatedRank current linescores tiebreak " +
  "abbreviation shortDisplayName location color alternateColor recordSummary standingSummary athlete position thru order " +
  "situation downDistanceText possession outs onFirst onSecond onThird").split(" "));
const TRIM = [/\/scoreboard$/, /\/teams\/[a-z0-9]+\/schedule$/];
const TRIM_MAX = 1500000; // bytes: above this, pass through untrimmed (CPU limit)
const TRIM_VERSION = 4;   // bump when KEEP changes: new edge-cache namespace

const WHOLE = new Set(["season"]); // passed to the page as-is, so kept whole

// tennis scoreboards carry every draw; the pages show singles only
export function slim(path, j) {
  const t = prune(j);
  if (path.includes("/tennis/") && Array.isArray(t.events)) {
    for (const e of t.events) if (Array.isArray(e.groupings)) e.groupings = e.groupings.filter((g) => /singles/i.test((g.grouping || {}).displayName || ""));
  }
  return t;
}

export function prune(o) {
  if (Array.isArray(o)) return o.map(prune);
  if (o && typeof o === "object") {
    const out = {};
    for (const k in o) if (KEEP.has(k)) out[k] = WHOLE.has(k) ? o[k] : prune(o[k]);
    return out;
  }
  return o;
}

const PARAMS = new Set(["dates", "week", "seasontype", "groups", "group", "limit", "event", "season", "level", "league"]);
const LIMIT_STEPS = [25, 50, 100, 300, 500, 1000];
const DATES_DAYS = 400;   // a scoreboard day more than this far from today is dropped (the pages page through a week)

/* Each distinct query string is its own edge-cache entry, so odd values (any date in history, limit=301, 302...) would
   each cost a trip to ESPN. Keep only the shapes the pages send: one YYYYMMDD day near today, limit rounded up to a
   few steps, small whole numbers for week/seasontype/level/group(s), a 4-digit season near now, a numeric event id. */
export function cleanParams(searchParams, now = new Date()) {
  const qs = new URLSearchParams();
  const year = now.getUTCFullYear();
  const int = (v, lo, hi) => (/^\d{1,4}$/.test(v) && +v >= lo && +v <= hi ? String(+v) : null);
  for (const [k, raw] of searchParams) {
    if (!PARAMS.has(k) || qs.has(k)) continue;
    const v = String(raw).trim();
    let out = null;
    if (k === "dates") {
      const m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
      if (m) {
        const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
        const d = new Date(t);
        const real = d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
        if (real && Math.abs(t - now.getTime()) <= DATES_DAYS * 86400000) out = v;
      }
    } else if (k === "limit") {
      if (/^\d{1,5}$/.test(v) && +v > 0) out = String(LIMIT_STEPS.find((x) => x >= +v) || LIMIT_STEPS[LIMIT_STEPS.length - 1]);
    } else if (k === "week") out = int(v, 1, 30);
    else if (k === "seasontype") out = int(v, 1, 4);
    else if (k === "level") out = int(v, 1, 3);
    else if (k === "group" || k === "groups") out = int(v, 0, 999);
    else if (k === "season") out = /^\d{4}$/.test(v) && +v >= 1990 && +v <= year + 1 ? v : null;
    else if (k === "event") out = /^\d{1,12}$/.test(v) ? v : null;
    else if (k === "league") out = /^[a-z0-9.\-]{2,40}$/i.test(v) ? v.toLowerCase() : null;
    if (out !== null) qs.set(k, out);
  }
  qs.sort(); // stable cache key
  return qs;
}

function json(status, body, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}

export async function handleEspn(request, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "GET only" });
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/espn\//, "").replace(/\/+$/, "");
  const route = ROUTES.find(([re]) => re.test(path));
  if (!route) return json(404, { error: "path_not_allowed" }, 3600);

  const qs = cleanParams(url.searchParams);
  const target = UPSTREAM + path + (qs.toString() ? "?" + qs : "");
  const ttl = route[1];
  const trim = TRIM.some((re) => re.test(path));
  const cache = caches.default;
  const key = new Request(`${url.origin}/api/espn-trimmed/v${TRIM_VERSION}/${path}?${qs}`);
  // trimmed answers and recent upstream errors (any route) are kept in this cache; untrimmed answers use ESPN's own fetch cache
  const hit = await cache.match(key);
  if (hit) return hit;

  let up;
  try {
    up = await fetch(target, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; nathanskown.dev sports pages)", Accept: "application/json" },
      cf: { cacheTtl: ttl, cacheEverything: true },
      signal: AbortSignal.timeout(12000),
    });
  } catch (e) {
    console.error("espn", path, String((e && e.message) || e).slice(0, 200));
    return cacheError(ctx, key, { error: "upstream_unavailable" }, 502);
  }
  // ESPN sometimes refuses one host for one URL (seen: NFL scoreboard 403 on game day) while its mirror answers.
  // Retry once there, without edge caching, so a cached refusal can't stick.
  if (!up.ok && up.status !== 404) {
    try {
      const alt = await fetch(target.replace("https://site.api.espn.com/", "https://site.web.api.espn.com/"), {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; nathanskown.dev sports pages)", Accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      });
      if (alt.ok) up = alt;
    } catch (e) { /* keep the first answer */ }
  }
  if (!up.ok) {
    console.error("espn", path, "HTTP", up.status);
    return cacheError(ctx, key, { error: up.status === 404 ? "not_found" : "upstream_unavailable" }, up.status === 404 ? 404 : 502);
  }

  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": `public, max-age=${Math.min(ttl, 300)}`,
    "x-upstream": "espn",
  };
  const len = Number(up.headers.get("content-length") || 0);
  if (!trim || len > TRIM_MAX) return new Response(up.body, { status: 200, headers: { ...headers, "x-trim": len ? "skipped" : "off" } });

  const raw = await up.text();
  if (raw.length > TRIM_MAX) return new Response(raw, { status: 200, headers: { ...headers, "x-trim": "skipped" } });
  let body;
  try {
    body = JSON.stringify(slim(path, JSON.parse(raw)));
  } catch (e) {
    return new Response(raw, { status: 200, headers: { ...headers, "x-trim": "unparsed" } });
  }
  const res = new Response(body, { status: 200, headers: { ...headers, "x-trim": `${raw.length}>${body.length}` } });
  if (ctx) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
