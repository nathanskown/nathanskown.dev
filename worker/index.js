// Site entry point on Cloudflare Workers. wrangler.jsonc sets assets.run_worker_first so pages and the API pass through here
// (and get the CSP and cache headers below); /assets, /data and other static files skip it and use the _headers file.
import { handleQuote } from "./quote.js";
import { handleEspn } from "./sports.js";
import { handleContact } from "./contact.js";
import { handleTicker } from "./ticker.js";
import { handleMarketCaps } from "./market-caps.js";
import { handleEarningsCal } from "./earnings.js";
import { handleLive } from "./live.js";
import { handleMusic, MusicBoard } from "./music.js";
import { allowRequest, tooMany } from "./guard.js";
import { runScheduled } from "./cron.js";
import { handleBreach, BreachBoard } from "./breach.js";
import { handleStudy, StudySync } from "./study.js";
import { wantsSnapshot, addSnapshot } from "./snapshot.js";
import { handleRedrawn } from "./redrawn.js";
import { handleDingers, derbyPreview } from "./dingers.js";
import { handleCareer } from "./dingers-career.js";
import { isFamilyPath, handleFamily, familyHeaders } from "./family.js";
import { checkFamilyLinks } from "./family-links.js";
import { isZombiesPath, handleZombies } from "./zombies.js";

export { MusicBoard, BreachBoard, StudySync };

/* Security headers on every response. Scripts: each page gets a fresh random nonce per request, written onto its own
   <script> tags below (withNonce), so a script injected into a page by anyone else does not run. 'unsafe-inline' stays
   only as a fallback for very old browsers: any browser that understands nonces ignores it. Styles still allow inline
   style="" attributes, which the pages use everywhere. Add a host here when the site starts using one. */
// X's list widget, allowed only on the page that embeds it (/finance/wire/)
const X_HOSTS = "https://platform.twitter.com https://syndication.twitter.com https://cdn.syndication.twimg.com https://*.twimg.com https://x.com https://twitter.com";
function csp(nonce, x) {
  const xs = x ? " " + X_HOSTS : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'unsafe-inline' https://static.cloudflareinsights.com${xs}`,
    "style-src 'self' 'unsafe-inline'" + xs,
    "font-src 'self'",
    // pictures: ESPN team logos and Deezer album covers; audio: Deezer 30-second previews (blob:/data: for the mock clips)
    "img-src 'self' data: https://*.espncdn.com https://*.dzcdn.net https://api.deezer.com" + xs,
    "media-src 'self' blob: data: https://*.dzcdn.net",
    "connect-src 'self' https://music-api.nskown.workers.dev https://en.wikipedia.org https://api.github.com https://cloudflareinsights.com https://static.cloudflareinsights.com" + xs,
    ...(x ? ["frame-src 'self' " + X_HOSTS] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

const SECURITY = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "x-frame-options": "SAMEORIGIN",
};

/* Files are not renamed per deploy, so caching is short for code and longer for pictures. HTML is left alone
   (always revalidated). Data files are fetched with a ?v= that changes every 5 minutes, so 5 minutes is safe. */
function cacheRule(path) {
  if (/\.(?:png|jpe?g|webp|avif|svg|ico|woff2?|mp4)$/i.test(path)) return "public, max-age=604800";
  if (/\.(?:css|js)$/i.test(path)) return "public, max-age=300, stale-while-revalidate=3600";
  if (path.startsWith("/data/") && path.endsWith(".json")) return "public, max-age=300";
  return null;
}

function finish(resp, url) {
  const h = new Headers(resp.headers);
  for (const [k, v] of Object.entries(SECURITY)) h.set(k, v);
  const html = (h.get("content-type") || "").includes("text/html");
  let nonce = null;
  if (html) {
    nonce = makeNonce();
    h.set("content-security-policy", csp(nonce, /^\/finance\/wire\/?$/.test(url.pathname)));
    // the nonce changes on every request, so a page must never be answered with "304 use your old copy" (the old copy
    // carries an old nonce and its scripts would be blocked). Without these validators browsers just fetch it again.
    h.delete("etag");
    h.delete("last-modified");
  }
  if ((resp.status === 200 || resp.status === 206) && !url.pathname.startsWith("/api/") && /max-age=0/.test(h.get("cache-control") || "")) {
    // Versioned pictures and video keep for a year. Versioned code keeps 10 minutes: for a few minutes after an update a
    // new address can still answer with the old file, and a long rule would lock that in (see _headers).
    const versioned = /^[0-9a-f]{8}$/.test(url.searchParams.get("v") || "");
    const rule = versioned && /\.(?:png|jpe?g|webp|avif|mp4)$/i.test(url.pathname) ? "public, max-age=31536000, immutable"
      : versioned && /\.(?:css|js)$/i.test(url.pathname) ? "public, max-age=600" : cacheRule(url.pathname);
    if (rule) h.set("cache-control", rule);
  }
  if (resp.ok && /^\/api\/(live|quote|espn|ticker|earnings-cal)(\/|$)/.test(url.pathname)) {
    // Retain the endpoint's edge cache but require browsers to revalidate live responses.
    h.set("cache-control", "private, no-store");
  }
  if (resp.ok && url.pathname.startsWith("/data/")) h.set("cache-control","public, no-cache");
  if (resp.ok && /\.(?:woff2|ttf)$/.test(url.pathname)) h.set("cache-control","public, max-age=31536000");
  const out = new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
  return nonce && resp.body ? withNonce(out, nonce) : out;
}

export function makeNonce() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b));
}

// writes the nonce onto every <script> tag of a page (inline ones and the site's own files alike)
export function withNonce(resp, nonce) {
  return new HTMLRewriter().on("script", { element(el) { el.setAttribute("nonce", nonce); } }).transform(resp);
}

// a page address: ends in "/" or ".html", or has no file extension (/finance, /404 paths)
// A past day of the Redrawn game: its own title and description, naming only the date.
function archiveTitle(resp, day) {
  const d = new Date(day + "T12:00:00Z");
  if (isNaN(d)) return resp;
  const when = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  return new HTMLRewriter().on("title", { element(el) { el.setInnerContent(`Redrawn, ${when} · NSKN Terminal`); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", `The Redrawn puzzle from ${when}: guess the album from a cover redrawn in a new art style.`); } })
    .transform(resp);
}

export function isPagePath(pathname) {
  return pathname.endsWith("/") || /\.html$/i.test(pathname) || !/\.[A-Za-z0-9]{1,8}$/.test(pathname);
}

/* Video needs byte ranges: iPhone Safari only plays (and seeks) an .mp4 that answers "Range: bytes=..." with 206
   Partial Content, and the static-asset server sends the whole file instead. So .mp4 range requests are cut here. */
export async function withRanges(request, resp) {
  if (request.method !== "GET" || resp.status !== 200 || !/\.mp4$/i.test(new URL(request.url).pathname)) return resp;
  const h = new Headers(resp.headers);
  h.set("accept-ranges", "bytes");
  const range = (request.headers.get("range") || "").trim();
  if (!range) return new Response(resp.body, { status: 200, headers: h });
  const buf = await resp.arrayBuffer();
  const size = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start = NaN, end = NaN;
  if (m && m[1] !== "") { start = Number(m[1]); end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1); }
  else if (m && m[2] !== "") { start = Math.max(0, size - Number(m[2])); end = size - 1; } // "bytes=-500": the last 500
  if (!(start <= end) || start >= size) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}`, "accept-ranges": "bytes" } });
  }
  h.set("content-range", `bytes ${start}-${end}/${size}`);
  h.set("content-length", String(end - start + 1));
  return new Response(buf.slice(start, end + 1), { status: 206, headers: h });
}

/* One canonical address: https://nathanskown.dev. www and plain http get a permanent redirect that keeps the path and query.
   Local development and the *.workers.dev preview address are left alone. */
const APEX = "nathanskown.dev";
// retired addresses: a real 301 instead of the old pages' meta refresh, so links and search engines move over (audit S-M3)
const MOVED = { "/wip/zombie-apocalypse-story/": "/wip/", "/wip/zombie-survival/": "/wip/zombie-tower/", "/dingers/": "/wip/dingers/" };
export function canonicalRedirect(url) {
  const host = url.hostname.toLowerCase();
  const old = MOVED[url.pathname.endsWith("/") ? url.pathname : url.pathname + "/"] || MOVED[url.pathname.replace(/index\.html$/, "")];
  if (old) return new Response(null, { status: 301, headers: { location: old + url.search, "cache-control": "public, max-age=3600" } });
  const ours = host === APEX || host === "www." + APEX;
  if (!ours) return null;
  if (host === "www." + APEX || url.protocol === "http:") {
    const to = new URL(url.toString());
    to.protocol = "https:";
    to.hostname = APEX;
    to.port = "";
    return new Response(null, { status: 301, headers: { location: to.toString(), "cache-control": "public, max-age=3600" } });
  }
  return null;
}

// Ticker pages have one address, ?sym=AAPL. Older links used ?ticker= or ?s=.
export function tickerAddress(url) {
  // the scores page moved from /sports/ to /sports/scores/; links to one league or day keep working
  if (url.pathname === "/sports/" && url.searchParams.has("lg"))
    return new Response(null, { status: 301, headers: { location: "/sports/scores/" + url.search, "cache-control": "public, max-age=3600" } });
  if (!/^\/finance\/(?:ir|quote|ownership)\/$/.test(url.pathname) || url.searchParams.has("sym")) return null;
  const old = url.searchParams.has("ticker") ? "ticker" : url.searchParams.has("s") ? "s" : null;
  if (!old) return null;
  const q = new URLSearchParams();
  for (const [k, v] of url.searchParams) q.append(k === old ? "sym" : k, v);
  return new Response(null, { status: 301, headers: { location: url.pathname + "?" + q, "cache-control": "public, max-age=3600" } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // private family archive (worker/family.js): every /family and /family-media answer, the login page and
    // redirects included, carries the no-index / no-store headers; nothing there is a static file
    const family = isFamilyPath(url.pathname);
    // quest tracker (worker/zombies.js): open but unlisted, so it carries the same no-index / no-store headers
    const quests = isZombiesPath(url.pathname);

    const moved = canonicalRedirect(url);
    if (moved) return family || quests ? familyHeaders(finish(moved, url)) : finish(moved, url);

    if (family) return familyHeaders(finish(await handleFamily(request, env, url), url));
    if (quests) return familyHeaders(finish(await handleZombies(request, env, url), url));

    if (url.pathname.startsWith("/api/") && !(await allowRequest(request, env, url))) return finish(tooMany(), url);

    const one = tickerAddress(url);
    if (one) return finish(one, url);

    let resp;
    if (url.pathname === "/api/quote") resp = await handleQuote(request, ctx);
    else if (url.pathname === "/api/ticker") resp = await handleTicker(request, env, url);
    else if (url.pathname === "/api/contact") resp = await handleContact(request, env, url);
    else if (url.pathname === "/api/market-caps") resp = await handleMarketCaps(request, ctx);
    else if (url.pathname === "/api/earnings-cal") resp = await handleEarningsCal(request, url);
    else if (url.pathname.startsWith("/api/espn/")) resp = await handleEspn(request, ctx);
    else if (url.pathname === "/api/live") resp = await handleLive(request, env, ctx);
    else if (url.pathname.startsWith("/api/music/")) resp = await handleMusic(request, env);
    else if (url.pathname.startsWith("/api/breach/")) resp = await handleBreach(request, env);
    else if (url.pathname === "/api/study") resp = await handleStudy(request, env);
    else if (url.pathname.startsWith("/api/redrawn/")) resp = await handleRedrawn(request, env);
    else if (url.pathname === "/api/dingers/career") resp = await handleCareer(request, env);
    else if (url.pathname.startsWith("/api/dingers/")) resp = await handleDingers(request, env);
    else if (request.method === "GET" && wantsSnapshot(url)) {
      // pages that carry a data snapshot for visitors without JavaScript (worker/snapshot.js): always fetch the whole file
      const plain = new Headers(request.headers);
      plain.delete("if-none-match");
      plain.delete("if-modified-since");
      resp = addSnapshot(await env.ASSETS.fetch(new Request(request, { headers: plain })), url, env, ctx);
    }
    else if (/^\/404(?:\/|\.html)?$/.test(url.pathname)) {
      // the Not Found page itself is a real file, so its own address would answer 200
      const page = await env.ASSETS.fetch(new Request(url.origin + "/404"));
      resp = new Response(page.body, { status: 404, headers: page.headers });
    }
    else if (isPagePath(url.pathname)) {
      // pages are always sent whole (no 304): see the nonce note in finish()
      const plain = new Headers(request.headers);
      plain.delete("if-none-match");
      plain.delete("if-modified-since");
      resp = await env.ASSETS.fetch(new Request(request, { headers: plain }));
      // the static server adds the trailing slash (/finance -> /finance/) with a temporary 307; make it permanent
      if (resp.status === 307 && resp.headers.get("location")) {
        resp = new Response(null, { status: 301, headers: { location: resp.headers.get("location"), "cache-control": "public, max-age=3600" } });
      }
      const derby = url.pathname === "/wip/dingers/" && /^\d{1,3}$/.test(url.searchParams.get("derby") || "") && +url.searchParams.get("derby");
      if (derby && resp.status === 200) resp = derbyPreview(resp, derby);
      const past = url.pathname === "/wip/redrawn/" && /^20\d\d-\d\d-\d\d$/.exec(url.searchParams.get("archive") || "");
      if (past && resp.status === 200) resp = archiveTitle(resp, past[0]);
    }
    else resp = await withRanges(request, await env.ASSETS.fetch(request)); // falls through to 404.html for unknown paths
    return finish(resp, url);
  },

  // Cloudflare Cron Trigger (wrangler.jsonc "triggers"): starts the GitHub data workflows on time. See worker/cron.js.
  // Once a day (09:07 UTC) it also checks a batch of the family archive's outbound links (worker/family-links.js).
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runScheduled(controller.scheduledTime, env));
    const t = new Date(controller.scheduledTime);
    if (t.getUTCHours() === 9 && t.getUTCMinutes() === 7) {
      ctx.waitUntil(checkFamilyLinks(env, { now: t }).catch((e) => console.error("family link check error", String((e && e.name) || "error"))));
    }
  },
};
