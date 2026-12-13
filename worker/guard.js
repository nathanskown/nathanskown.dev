// Small shared guards for /api/*: a per-visitor rate limit and an edge cache for error answers.
//
// RATE LIMIT. Each Cloudflare location runs its own copies of the Worker, so the in-memory counter below is a speed
// bump, not a wall: it stops one browser or script from hammering the API through one location, which is the common
// case, at no cost. Two stronger options for the owner, both free:
//   a) Cloudflare dashboard > nathanskown.dev zone > Security > WAF > Rate limiting rules > Create rule:
//      "URI Path starts with /api/", counting by IP, 100 requests per 10 seconds, action Block for 10 seconds.
//      (The free plan includes one such rule with a 10-second window.)
//   b) A Workers Rate Limiting binding: add to wrangler.jsonc
//        "ratelimits": [{ "name": "API_RATE_LIMITER", "namespace_id": "1001", "simple": { "limit": 120, "period": 60 } }]
//      and this file uses it automatically (it is checked first when present).

const WINDOW_MS = 60000;
// requests per visitor per minute. The quote page fans out to three parts and the dashboard watchlist to one call per
// ticker, and the Sports home asks for a dozen scoreboards at once, so these leave plenty of room for real use.
export const LIMITS = { heavy: 40, api: 240 };
const MAX_KEYS = 5000;

// SEC-backed quote parts cost up to ~40 outbound requests each on a cache miss; everything else is cheap.
export function bucketFor(pathname, params) {
  if (pathname === "/api/quote") {
    const part = params && typeof params.get === "function" ? params.get("part") : null;
    return part === "fin" || part === "filings" ? "heavy" : "api";
  }
  return "api";
}

// IPv6 visitors usually own a whole /64, so count the /64, not one address in it.
export function rateKey(ip, bucket) {
  let who = String(ip || "unknown").trim().toLowerCase();
  if (who.includes(":")) {
    const parts = who.split("::")[0].split(":");
    who = (parts.concat(["0", "0", "0", "0"])).slice(0, 4).join(":") + "::/64";
  }
  return bucket + "|" + who;
}

const hits = new Map();
let windowStart = 0;

// -> true when the request may go ahead
export function allowLocal(key, limit, now = Date.now()) {
  if (now - windowStart >= WINDOW_MS || hits.size > MAX_KEYS) { hits.clear(); windowStart = now; }
  const n = (hits.get(key) || 0) + 1;
  hits.set(key, n);
  return n <= limit;
}

export async function allowRequest(request, env, url) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const bucket = bucketFor(url.pathname, url.searchParams);
  const key = rateKey(ip, bucket);
  if (env && env.API_RATE_LIMITER && typeof env.API_RATE_LIMITER.limit === "function") {
    try {
      const { success } = await env.API_RATE_LIMITER.limit({ key });
      if (!success) return false;
      return bucket === "heavy" ? allowLocal(key, LIMITS.heavy) : true;
    } catch (e) { /* binding trouble: fall back to the local counter */ }
  }
  return allowLocal(key, LIMITS[bucket] || LIMITS.api);
}

export function tooMany() {
  return new Response(JSON.stringify({ error: "rate_limited" }), {
    status: 429,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "retry-after": "60" },
  });
}

// Short-lived edge copy of an error answer, so a bad symbol or an upstream outage isn't re-fetched by every visitor.
// 404 (nothing there) keeps longer than 502 (upstream down, may come back soon).
export function errorTtl(status) {
  if (status === 404) return 60;   // a page that appears minutes later (a new game id) shouldn't stay "not found" for 5 minutes (audit S-L)
  if (status === 429) return 60;
  if (status >= 500) return 60;
  return 0;
}

export function cacheError(ctx, key, body, status) {
  const ttl = errorTtl(status);
  const res = new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": ttl ? `public, max-age=${ttl}` : "no-store" },
  });
  if (ttl && ctx && key) {
    try { ctx.waitUntil(caches.default.put(key, res.clone())); } catch (e) { /* no cache here (tests) */ }
  }
  return res;
}
