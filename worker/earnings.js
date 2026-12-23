// GET /api/earnings-cal?date=2026-12-28: one day of Nasdaq's earnings calendar, fetched from Cloudflare's network.
// Nasdaq stopped answering the GitHub Actions runners that refresh the site (every request times out), so the
// earnings job asks this relay when its own request fails. Same source and same fields as pipeline/src_misc.py
// reads; only the columns the site uses are passed on, and each day is cached for an hour.
const NASDAQ = "https://api.nasdaq.com/api/calendar/earnings";
const DAY_MS = 864e5;
const KEEP = ["symbol", "name", "time", "marketCap", "epsForecast", "eps", "surprise", "noOfEsts", "lastYearEPS", "lastYearRptDt", "fiscalQuarterEnding"];

export const validDay = (d, now = Date.now()) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + "T00:00:00Z")) &&
  new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d && Math.abs(Date.parse(d + "T00:00:00Z") - now) <= 120 * DAY_MS;

// Nasdaq's reply cut down to the calendar fields; null when it is not a calendar reply at all.
export function trimCalendar(j) {
  const data = j && typeof j === "object" ? j.data : null;
  if (!data || typeof data !== "object" || !("rows" in data)) return null;
  const rows = Array.isArray(data.rows) ? data.rows.map(r => Object.fromEntries(KEEP.filter(k => r && k in r).map(k => [k, r[k]]))) : null;
  return { status: { rCode: (j.status || {}).rCode ?? null }, data: { asOf: data.asOf ?? null, rows } };
}

export async function handleEarningsCal(request, url) {
  const answer = (body, status, age) => new Response(JSON.stringify(body), { status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": age ? "public, max-age=" + age : "no-store" } });
  if (request.method !== "GET") return answer({ error: "GET only" }, 405);
  const day = url.searchParams.get("date") || "";
  if (!validDay(day)) return answer({ error: "bad date" }, 400);
  try {
    const r = await fetch(NASDAQ + "?date=" + day, {
      headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                 accept: "application/json, text/plain, */*", "accept-language": "en-US,en;q=0.9",
                 origin: "https://www.nasdaq.com", referer: "https://www.nasdaq.com/" },
      cf: { cacheTtl: 3600, cacheEverything: true },
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) return answer({ error: "nasdaq " + r.status }, 502);
    const out = trimCalendar(await r.json());
    return out ? answer(out, 200, 3600) : answer({ error: "not a calendar reply" }, 502);
  } catch (e) {
    return answer({ error: "unavailable" }, 503);
  }
}
