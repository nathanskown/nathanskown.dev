// Private quest tracker: /zombies/*, behind its own shared password (never the family one).
//
// Same rules as the family archive (worker/family.js), whose password, cookie and throttle code it reuses: nothing under
// /zombies is a static file, and without a valid session the only page it will show is the login page.
//
// Secret (set by the owner, never in the repo):
//   ZOMBIES_PASSWORD_HASH   node tools/family_password_hash.mjs "Quest tracker" | npx wrangler secret put ZOMBIES_PASSWORD_HASH
// It also uses FAMILY_SESSION_SECRET (to sign the cookie) and the login_throttle table in FAMILY_DB. If anything is
// missing the tracker stays locked. The password hash is part of what gets signed, so changing the password logs
// everyone out by itself.
//
// Progress is saved in the visitor's own browser. Safari may delete what a page saves after 7 days without a visit, so
// /zombies/copy also hands the same progress back as a cookie, which Safari keeps. Nothing is stored on the server.

import { b64url, unb64url, parseHash, verifyPassword, readCookie, sameOrigin, isThrottled, recordFailure, THROTTLE } from "./family.js";
import { rateKey } from "./guard.js";
import { renderTracker, renderLogin } from "./zombies-page.js";
import quests from "./zombies-quests.json";

export const COOKIE = "nskn_quests";
export const COPY = ["nskn_quests_a", "nskn_quests_b"];
export const SESSION_DAYS = 90;
const COPY_DAYS = 400; // the longest browsers allow
const CHUNK = 3500; // a browser keeps about 4,096 bytes per cookie
const COPY_VALUE = /^[01]\.[A-Za-z0-9_-]{1,6900}$/;

export function isZombiesPath(pathname) {
  return pathname === "/zombies" || pathname.startsWith("/zombies/");
}

const enc = new TextEncoder();
const attrs = (days) => `Path=/zombies; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.round(days * 86400)}`;
const text = (body, status, extra = {}) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", ...extra } });
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } });

function redirect(location, cookies = []) {
  const h = new Headers({ location });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 303, headers: h });
}

export function configured(env) {
  const s = env && env.FAMILY_SESSION_SECRET;
  return !!(env && parseHash(env.ZOMBIES_PASSWORD_HASH) && typeof s === "string" && s.length >= 32 && env.FAMILY_DB);
}

const hmacKey = (env) => crypto.subtle.importKey("raw", enc.encode(env.FAMILY_SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
// the "quests-session" label keeps a family cookie from ever working here, and the other way round
const signed = (env, exp) => enc.encode(`quests-session|${String(env.ZOMBIES_PASSWORD_HASH).trim()}|${exp}`);

// cookie value: "<expires, unix seconds>.<HMAC-SHA256>"
export async function makeSession(env, now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  return `${exp}.${b64url(await crypto.subtle.sign("HMAC", await hmacKey(env), signed(env, exp)))}`;
}

export async function checkSession(env, value, now = Date.now()) {
  const m = /^(\d{9,11})\.([A-Za-z0-9_-]{43})$/.exec(value || "");
  if (!m) return false;
  const exp = Number(m[1]), t = Math.floor(now / 1000);
  if (exp <= t || exp > t + SESSION_DAYS * 86400 + 60) return false;
  const sig = unb64url(m[2]);
  return !!sig && crypto.subtle.verify("HMAC", await hmacKey(env), sig, signed(env, exp));
}

async function throttleKeys(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(rateKey(ip, "quests")));
  return [{ k: "quests-ip:" + b64url(mac).slice(0, 32), limit: THROTTLE.perVisitor }, { k: "quests-all", limit: THROTTLE.everyone }];
}

async function readBody(request, max) {
  if (Number(request.headers.get("content-length") || 0) > max) return null;
  const body = await request.text();
  return body.length > max ? null : body;
}

async function handleLogin(request, env, url) {
  const ready = configured(env);
  if (request.method === "GET" || request.method === "HEAD") return html(renderLogin({ ready }));
  if (request.method !== "POST") return text("Not allowed.\n", 405, { allow: "GET, POST" });
  if (!sameOrigin(request, url)) return text("Bad origin.\n", 403);
  if (!ready) return html(renderLogin({ ready }), 503);
  const body = await readBody(request, 4096);
  if (body === null) return html(renderLogin({ error: "Something went wrong. Try again." }), 400);
  let keys;
  try {
    keys = await throttleKeys(request, env);
    if (await isThrottled(env.FAMILY_DB, keys)) {
      return html(renderLogin({ error: "Too many wrong tries. Wait 15 minutes, then try again." }), 429, { "retry-after": String(THROTTLE.windowSec) });
    }
  } catch (e) {
    // the counter can't be read: refuse rather than let guesses through uncounted
    return html(renderLogin({ error: "The tracker is not reachable right now. Try again in a minute." }), 503);
  }
  if (!(await verifyPassword(new URLSearchParams(body).get("password") || "", env.ZOMBIES_PASSWORD_HASH))) {
    try { await recordFailure(env.FAMILY_DB, keys); } catch (e) { /* counted on the next try instead */ }
    return html(renderLogin({ error: "That password is not right." }), 401);
  }
  return redirect("/zombies/", [`${COOKIE}=${await makeSession(env)}; ${attrs(SESSION_DAYS)}`]);
}

// The visitor's own progress, packed by the page: POST turns it into cookies, GET reads those cookies back.
async function handleCopy(request, url) {
  if (request.method === "GET") {
    const v = COPY.map((n) => readCookie(request, n) || "").join("");
    return COPY_VALUE.test(v) ? text(v, 200) : new Response(null, { status: 204 });
  }
  if (request.method !== "POST") return text("Not allowed.\n", 405, { allow: "GET, POST" });
  if (!sameOrigin(request, url)) return text("Not allowed.\n", 403);
  const v = await readBody(request, 2 * CHUNK);
  if (v === null || !COPY_VALUE.test(v)) return text("Bad copy.\n", 400);
  const h = new Headers();
  COPY.forEach((n, i) => {
    const part = v.slice(i * CHUNK, (i + 1) * CHUNK);
    h.append("set-cookie", `${n}=${part}; ${attrs(part ? COPY_DAYS : 0)}`);
  });
  return new Response(null, { status: 204, headers: h });
}

// Answers every /zombies request. The caller adds the site's security headers and familyHeaders() (no index, no store).
export async function handleZombies(request, env, url) {
  const p = url.pathname;
  const get = request.method === "GET" || request.method === "HEAD";
  if (p === "/zombies/login" || p === "/zombies/login/") return handleLogin(request, env, url);
  if (p === "/zombies/logout") {
    if (request.method !== "POST") return redirect("/zombies/");
    if (!sameOrigin(request, url)) return text("Not allowed.\n", 403);
    return redirect("/zombies/login", [`${COOKIE}=; ${attrs(0)}`]);
  }
  if (!configured(env) || !(await checkSession(env, readCookie(request, COOKIE)))) {
    const page = get && !/\.json$|\/copy$/.test(p);
    return page ? redirect("/zombies/login") : text("Login required.\n", 401);
  }
  if (p === "/zombies/copy") return handleCopy(request, url);
  if (!get) return text("Not allowed.\n", 405, { allow: "GET" });
  if (p === "/zombies/") return html(renderTracker());
  if (p === "/zombies/quests.json") return Response.json(quests);
  return redirect("/zombies/");
}
