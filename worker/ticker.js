// GET /api/ticker?q=modine: the best few matches by symbol or company name, for the site search.
// GET /api/ticker?sym=MOD: one row of the published ticker list, so a page does not download all of it (about 500 KB).
let held = null, heldAt = 0;
const TTL_MS = 600000;

// Symbol first (exact, then the shortest that starts with it), then names: whole words before the middle of one.
export function matchTickers(rows, q, n = 6) {
  q = q.trim().toUpperCase().replace(/\s+/g, " ");
  const sym = q.replace(/[./ ]/g, "-"), found = [];
  for (const x of rows) {
    const name = x[1].toUpperCase();
    const at = q.length > 1 ? name.indexOf(q) : -1;
    const rank = x[0] === sym ? 0 : at === 0 ? 1 : x[0].startsWith(sym) ? 2 : at > 0 && name[at - 1] === " " ? 3 : at > 0 && q.length > 2 ? 4 : -1;
    if (rank >= 0) found.push([rank, rank === 2 ? x[0].length : 0, found.length, x]);
  }
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  // A bank's preferred shares can fill the whole list: two rows per company name are enough.
  const per = new Map(), few = found.filter((f) => { const c = (per.get(f[3][1]) || 0) + 1; per.set(f[3][1], c); return c <= 2 || f[0] === 0; });
  return few.slice(0, n).map((f) => ({ sym: f[3][0], name: f[3][1], exch: f[3][3] || null }));
}

export async function handleTicker(request, env, url) {
  const answer = (body, status, age) => new Response(JSON.stringify(body), { status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": age ? "public, max-age=" + age : "no-store" } });
  if (request.method !== "GET") return answer({ error: "GET only" }, 405);
  const q = url.searchParams.get("q");
  if (q !== null && (!q.trim() || q.length > 40)) return answer({ error: "bad q" }, 400);
  const sym = (url.searchParams.get("sym") || "").toUpperCase().trim().replace(/[./]/g, "-");
  if (q === null && !/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(sym)) return answer({ error: "bad sym" }, 400);
  try {
    if (!held || Date.now() - heldAt > TTL_MS) {
      const r = await env.ASSETS.fetch(new Request(url.origin + "/data/finance/tickers.json"));
      if (!r.ok) throw new Error("tickers " + r.status);
      const by = new Map();
      for (const x of (await r.json()).t) if (!by.has(x[0])) by.set(x[0], x);
      held = by; heldAt = Date.now();
    }
  } catch (e) {
    if (!held) return answer({ error: "unavailable" }, 503);
  }
  if (q !== null) return answer({ matches: matchTickers(held.values(), q) }, 200, 600);
  const x = held.get(sym);
  return x ? answer({ sym: x[0], name: x[1], cik: x[2] || null, exch: x[3] || null }, 200, 600) : answer({ error: "unknown_symbol" }, 404, 600);
}
