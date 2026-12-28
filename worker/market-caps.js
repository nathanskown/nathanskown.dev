// Fixed upstream and cache key. Only the screener's three reference fields leave this Worker.
const source = "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=25&download=true";
const positive = value => {
  const n = Number(String(value ?? "").replace(/[$,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function trimCaps(payload) {
  const rows = payload?.data?.rows;
  if (!Array.isArray(rows)) return null;
  const quotes = new Map();
  for (const row of rows) {
    const symbol = typeof row?.symbol === "string" ? row.symbol.trim().toUpperCase() : "";
    const marketCap = positive(row?.marketCap), lastsale = positive(row?.lastsale);
    if (/^[A-Z0-9][A-Z0-9.^/-]{0,19}$/.test(symbol) && marketCap && lastsale)
      quotes.set(symbol, {symbol, marketCap, lastsale});
  }
  if (quotes.size < 3000 || !["AAPL", "MSFT", "NVDA"].every(s => quotes.has(s))) return null;
  return {data: {rows: Array.from(quotes.values())}};
}

export async function handleMarketCaps(request, ctx) {
  if (request.method !== "GET") return new Response(null, {status:405, headers:{allow:"GET"}});
  if (new URL(request.url).search) return new Response(null, {status:400});
  const cache = caches.default;
  const key = new Request("https://nathanskown.dev/api/market-caps");
  const hit = await cache.match(key);
  if (hit) return hit;
  const fail = () => Response.json({error:"Nasdaq market caps unavailable"}, {status:503, headers:{"cache-control":"no-store"}});
  try {
    const r = await fetch(source, {
      headers: {
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        accept: "application/json, text/plain, */*", "accept-language": "en-US,en;q=0.9",
        origin: "https://www.nasdaq.com", referer: "https://www.nasdaq.com/"
      },
      signal: AbortSignal.timeout(20000)
    });
    if (!r.ok) return fail();
    const payload = trimCaps(await r.json());
    if (!payload) return fail();
    const response = Response.json(payload, {headers:{"cache-control":"public, max-age=1800"}});
    ctx.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch {
    return fail();
  }
}
