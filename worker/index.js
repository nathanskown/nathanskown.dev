// Site entry point on Cloudflare Workers. wrangler.jsonc sets assets.run_worker_first so pages and the API pass through here
// (and get the CSP and cache headers below); /assets, /data and other static files skip it and use the _headers file.
import { handleQuote } from "./quote.js";
import { handleEspn } from "./sports.js";
import { handleLive } from "./live.js";
import { handleMusic, MusicBoard } from "./music.js";
import { allowRequest, tooMany } from "./guard.js";
import { runScheduled } from "./cron.js";
import { handleBreach, BreachBoard } from "./breach.js";
import { wantsSnapshot, addSnapshot } from "./snapshot.js";
import { handleRedrawn } from "./redrawn.js";

export { MusicBoard, BreachBoard };

/* Security headers on every response. The pages use inline scripts and styles, so the policy allows them, but it
   pins down where scripts, connections, frames and forms may come from. Add a host here when the site starts using one. */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  // pictures: ESPN team logos and Deezer album covers; audio: Deezer 30-second previews (blob:/data: for the mock clips)
  "img-src 'self' data: https://*.espncdn.com https://*.dzcdn.net https://api.deezer.com",
  "media-src 'self' blob: data: https://*.dzcdn.net",
  "connect-src 'self' https://music-api.nskown.workers.dev https://en.wikipedia.org https://api.github.com https://cloudflareinsights.com https://static.cloudflareinsights.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const SECURITY = {
  "strict-transport-security": "max-age=31536000",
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
  if ((h.get("content-type") || "").includes("text/html")) h.set("content-security-policy", CSP);
  if ((resp.status === 200 || resp.status === 206) && !url.pathname.startsWith("/api/") && /max-age=0/.test(h.get("cache-control") || "")) {
    // a ?v=<hash> URL changes whenever the file does (tools/stamp_assets.py), so it can be cached for a year
    const rule = /^[0-9a-f]{8}$/.test(url.searchParams.get("v") || "") && /\.(?:css|js|png|jpe?g|webp|avif|mp4)$/i.test(url.pathname)
      ? "public, max-age=31536000, immutable" : cacheRule(url.pathname);
    if (rule) h.set("cache-control", rule);
  }
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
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
export function canonicalRedirect(url) {
  const host = url.hostname.toLowerCase();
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const moved = canonicalRedirect(url);
    if (moved) return finish(moved, url);

    if (url.pathname.startsWith("/api/") && !(await allowRequest(request, env, url))) return finish(tooMany(), url);

    let resp;
    if (url.pathname === "/api/quote") resp = await handleQuote(request, ctx);
    else if (url.pathname.startsWith("/api/espn/")) resp = await handleEspn(request, ctx);
    else if (url.pathname === "/api/live") resp = await handleLive(request, env, ctx);
    else if (url.pathname.startsWith("/api/music/")) resp = await handleMusic(request, env);
    else if (url.pathname.startsWith("/api/breach/")) resp = await handleBreach(request, env);
    else if (url.pathname.startsWith("/api/redrawn/")) resp = await handleRedrawn(request, env);
    else if (request.method === "GET" && wantsSnapshot(url)) {
      // pages that carry a data snapshot for visitors without JavaScript (worker/snapshot.js): always fetch the whole file
      const plain = new Headers(request.headers);
      plain.delete("if-none-match");
      plain.delete("if-modified-since");
      resp = addSnapshot(await env.ASSETS.fetch(new Request(request, { headers: plain })), url, env, ctx);
    }
    else resp = await withRanges(request, await env.ASSETS.fetch(request)); // falls through to 404.html for unknown paths
    return finish(resp, url);
  },

  // Cloudflare Cron Trigger (wrangler.jsonc "triggers"): starts the GitHub data workflows on time. See worker/cron.js.
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runScheduled(controller.scheduledTime, env));
  },
};
