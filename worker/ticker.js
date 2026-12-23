// GET /api/ticker?sym=MOD: one row of the published ticker list, so a page does not download all of it (about 500 KB).
let held = null, heldAt = 0;
const TTL_MS = 600000;

export async function handleTicker(request, env, url) {
  const answer = (body, status, age) => new Response(JSON.stringify(body), { status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": age ? "public, max-age=" + age : "no-store" } });
  if (request.method !== "GET") return answer({ error: "GET only" }, 405);
  const sym = (url.searchParams.get("sym") || "").toUpperCase().trim().replace(/[./]/g, "-");
  if (!/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(sym)) return answer({ error: "bad sym" }, 400);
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
  const x = held.get(sym);
  return x ? answer({ sym: x[0], name: x[1], cik: x[2] || null, exch: x[3] || null }, 200, 600) : answer({ error: "unknown_symbol" }, 404, 600);
}
