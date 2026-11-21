// Breach endpoints (the work-in-progress codebreaking game at /wip/breach/).
//
//   GET  /api/breach/today            today's twist, costs and par (never the code)
//   POST /api/breach/play  {a, ...}   the game, played against the server:
//                                       a:"start" [practice:true]   -> a new session
//                                       a:"move", sid, q            -> run one command ("parity", "cmp 2 4", "try 12345")
//                                       a:"state", sid              -> the session so far, to pick a game back up
//
// The rules live in breach-core.js. Codes and sessions are kept in this Durable Object's private storage
// (SQLite-backed, created by the v2 migration in wrangler.jsonc on deploy).
import { DurableObject } from "cloudflare:workers";
import { BreachCore } from "./breach-core.js";

const ALLOWED_ORIGIN = /^https:\/\/(www\.)?nathanskown\.dev$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

async function hashIp(ip) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nskn-breach|" + ip));
  return Array.from(new Uint8Array(d)).slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class BreachBoard extends DurableObject {
  core() { return this._core || (this._core = new BreachCore(this.ctx.storage)); }
  async today() { return this.core().today(); }
  async play(b, ipHash) { return this.core().play(b, ipHash); }
}

export async function handleBreach(request, env) {
  const url = new URL(request.url);
  if (!env.BREACH) return json({ error: "not_configured" }, 503);
  const stub = env.BREACH.get(env.BREACH.idFromName("global"));

  if (url.pathname === "/api/breach/today" && request.method === "GET") {
    const r = await stub.today();
    return json(r.body, r.status);
  }

  if (url.pathname === "/api/breach/play" && request.method === "POST") {
    const origin = request.headers.get("Origin");
    if (!origin || !ALLOWED_ORIGIN.test(origin)) return json({ error: "origin_not_allowed" }, 403);
    let b;
    try {
      const txt = await request.text();
      if (txt.length > 1000) throw new Error("too big");
      b = JSON.parse(txt);
    } catch (e) { return json({ error: "bad_json" }, 400); }
    if (!b || typeof b !== "object") return json({ error: "bad_json" }, 400);
    const r = await stub.play(b, await hashIp(request.headers.get("CF-Connecting-IP") || "unknown"));
    return json(r.body, r.status);
  }

  return json({ error: "not_found" }, 404);
}
