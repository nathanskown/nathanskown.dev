// Private sync for the study tool (/study/). One address, POST /api/study, with a JSON body:
//
//   {a:"get", id}                 -> {v, data}            404 when there is no synced copy
//   {a:"put", id, base, data}     -> {v}                  base 0 makes a new copy; otherwise base must be the stored version
//                                                         (409 when another device saved first, 404 when it was deleted)
//   {a:"delete", id}              -> {ok:true}
//
// There are no accounts. A browser makes one long random code and works out two things from it (assets/study-sync.js): the
// id used here, and a key that never leaves the browser. `data` arrives already encrypted with that key, so neither this
// Worker nor its storage can read anyone's progress. The id goes in the body, never the address, so it isn't logged.
// Storage is this Durable Object's private SQLite (v3 migration in wrangler.jsonc). Tests: worker/test/study.test.mjs
//
// Dingers Career backups (worker/dingers-career.js) use the same rules and class, in an instance of their own with their own
// limits, so the two share no data. A "get" may add have: the version it already holds, and then gets {v} without the data.
import { DurableObject } from "cloudflare:workers";

const ALLOWED_ORIGIN = /^https:\/\/(www\.)?nathanskown\.dev$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const DAY = 864e5;
export const LIMITS = { bytes: 1_000_000, copies: 300, newPerDay: 5, keepDays: 400 };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function visitor(ip) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("nskn-study|" + ip));
  return Array.from(new Uint8Array(d)).slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// -> null when the request makes sense, otherwise the error
export function problem(b) {
  if (!b || typeof b !== "object" || !/^[0-9a-f]{32}$/.test(b.id)) return "bad_request";
  if (b.a === "get" && b.have !== undefined && !Number.isInteger(b.have)) return "bad_request";
  if (b.a === "get" || b.a === "delete") return null;
  if (b.a !== "put" || !Number.isInteger(b.base) || b.base < 0) return "bad_request";
  return typeof b.data === "string" && /^[A-Za-z0-9+/]+=*$/.test(b.data) ? null : "bad_request";
}

export class StudySync extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS copies (id TEXT PRIMARY KEY, v INTEGER NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS made (who TEXT NOT NULL, at INTEGER NOT NULL)");
  }
  // No awaits in here: each call runs start to finish before the next, so two devices can't both save over the same version.
  run(b, who, now = Date.now(), limits = LIMITS) {
    const q = (s, ...x) => this.sql.exec(s, ...x).toArray();
    const row = q("SELECT v, at FROM copies WHERE id = ?", b.id)[0];
    if (b.a === "delete") {
      q("DELETE FROM copies WHERE id = ?", b.id);
      return [{ ok: true }, 200];
    }
    if (b.a === "get") {
      if (!row) return [{ error: "not_found" }, 404];
      if (now - row.at > DAY) q("UPDATE copies SET at = ? WHERE id = ?", now, b.id);
      if (row.v === b.have) return [{ v: row.v }, 200];
      return [q("SELECT v, data FROM copies WHERE id = ?", b.id)[0], 200];
    }
    if (row) {
      if (row.v !== b.base) return [{ error: "conflict", v: row.v }, 409];
      q("UPDATE copies SET v = ?, data = ?, at = ? WHERE id = ?", row.v + 1, b.data, now, b.id);
      return [{ v: row.v + 1 }, 200];
    }
    if (b.base) return [{ error: "not_found" }, 404];
    q("DELETE FROM copies WHERE at < ?", now - limits.keepDays * DAY);
    q("DELETE FROM made WHERE at < ?", now - DAY);
    if (q("SELECT count(*) AS n FROM made WHERE who = ?", who)[0].n >= limits.newPerDay) return [{ error: "too_many" }, 429];
    if (q("SELECT count(*) AS n FROM copies")[0].n >= limits.copies) return [{ error: "full" }, 507];
    q("INSERT INTO made (who, at) VALUES (?, ?)", who, now);
    q("INSERT INTO copies (id, v, data, at) VALUES (?, 1, ?, ?)", b.id, b.data, now);
    return [{ v: 1 }, 200];
  }
}

export const handleStudy = (request, env) => handleCopies(request, env, "global", LIMITS);

export async function handleCopies(request, env, instance, limits) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!ALLOWED_ORIGIN.test(request.headers.get("Origin") || "")) return json({ error: "origin_not_allowed" }, 403);
  if (!env.STUDY) return json({ error: "not_configured" }, 503);
  if (Number(request.headers.get("content-length")) > limits.bytes) return json({ error: "too_big" }, 413);
  let b;
  try {
    const text = await request.text();
    if (text.length > limits.bytes) return json({ error: "too_big" }, 413);
    b = JSON.parse(text);
  } catch { return json({ error: "bad_request" }, 400); }
  const bad = problem(b);
  if (bad) return json({ error: bad }, 400);
  const [body, status] = await env.STUDY.get(env.STUDY.idFromName(instance)).run(b, await visitor(request.headers.get("CF-Connecting-IP") || "unknown"), Date.now(), limits);
  return json(body, status);
}
