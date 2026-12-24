// Private family archive: /family/* pages and /family-media/* files, behind one shared password.
//
// Nothing under these paths is a static file: the Worker answers every request (wrangler.jsonc runs it first for
// "/*"), and without a valid session the only page it will show is the login page. Everything else is a redirect to
// that page (pages) or a 401 (files, forms).
//
// Secrets (set by the owner with `npx wrangler secret put ...`, never in the repo):
//   FAMILY_PASSWORD_HASH   "pbkdf2_sha256$<iterations>$<salt>$<hash>" made by tools/family_password_hash.mjs
//   FAMILY_SESSION_SECRET  a long random string that signs the login cookie
// Var: FAMILY_SESSION_VERSION (wrangler.jsonc). Bump it after a password change and every family member is logged out.
// Bindings: FAMILY_DB (D1 "family"), FAMILY_MEDIA (R2 "family-archive", private, no public access).
// If any of them is missing the archive stays locked: the login page says it is not set up and nothing else is served.

import { rateKey } from "./guard.js";
import { renderLogin, renderHome, renderPerson, renderItem, renderPeople, renderNotFound, renderLogout, namesJson } from "./family-pages.js";
import { renderTimeline, renderMap } from "./family-timeline.js";

export const COOKIE = "nskn_family";
export const SESSION_DAYS = 90;
export const THROTTLE = { perVisitor: 10, everyone: 200, windowSec: 15 * 60 };
const MAX_ITERATIONS = 100000; // the most PBKDF2 rounds the Workers runtime allows
const MIN_ITERATIONS = 50000;
const MEDIA_KEY = /^items\/[0-9a-f]{16}\/(?:original\.(?:jpg|png|pdf)|thumb(?:-\d{2,4})?\.webp|view-\d{3,4}\.webp)$/;
const MEDIA_TYPES = { jpg: "image/jpeg", png: "image/png", pdf: "application/pdf", webp: "image/webp" };

export function isFamilyPath(pathname) {
  return pathname === "/family" || pathname.startsWith("/family/") || pathname === "/family-media" || pathname.startsWith("/family-media/");
}

// Headers on every /family and /family-media answer (login page, redirects and errors included). Applied after the
// site's own security headers, so these win.
export function familyHeaders(resp) {
  const h = new Headers(resp.headers);
  h.set("x-robots-tag", "noindex, nofollow, noarchive");
  h.set("cache-control", "private, no-store");
  h.set("referrer-policy", "same-origin");
  h.delete("etag");
  h.delete("last-modified");
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

/* ---------- small crypto helpers ---------- */

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64url(str) {
  if (typeof str !== "string" || !/^[A-Za-z0-9_-]*$/.test(str)) return null;
  const pad = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  try {
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (e) { return null; }
}

// Compares every byte whatever the first difference is, so the time taken says nothing about how close a guess was.
export function constantTimeEqual(a, b) {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  if (x.length !== y.length) return false; // lengths are fixed by the stored hash, so this says nothing secret
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function pbkdf2(password, salt, iterations, bytes) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, bytes * 8));
}

// "pbkdf2_sha256$100000$<salt b64url>$<hash b64url>" -> { iterations, salt, hash } or null
export function parseHash(stored) {
  const m = /^pbkdf2_sha256\$(\d{5,6})\$([A-Za-z0-9_-]{22,})\$([A-Za-z0-9_-]{43,})$/.exec(String(stored || "").trim());
  if (!m) return null;
  const iterations = Number(m[1]);
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) return null;
  const salt = unb64url(m[2]), hash = unb64url(m[3]);
  if (!salt || salt.length < 16 || !hash || hash.length < 32) return null;
  return { iterations, salt, hash };
}

export async function hashPassword(password, iterations = MAX_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, iterations, 32);
  return `pbkdf2_sha256$${iterations}$${b64url(salt)}$${b64url(hash)}`;
}

export async function verifyPassword(password, stored) {
  const p = parseHash(stored);
  if (!p || typeof password !== "string" || !password || password.length > 512) return false;
  const got = await pbkdf2(password, p.salt, p.iterations, p.hash.length);
  return constantTimeEqual(got, p.hash);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function sessionSecret(env) {
  const s = env && env.FAMILY_SESSION_SECRET;
  return typeof s === "string" && s.length >= 32 ? s : null; // too short or missing: stay locked
}

function sessionVersion(env) {
  return String((env && env.FAMILY_SESSION_VERSION) || "1").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20) || "1";
}

/* ---------- session cookie ---------- */

// cookie value: "<version>.<expires, unix seconds>.<HMAC-SHA256 of both>"
export async function makeSession(env, now = Date.now()) {
  const secret = sessionSecret(env);
  if (!secret) return null;
  const v = sessionVersion(env);
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(`family-session|${v}|${exp}`));
  return `${v}.${exp}.${b64url(sig)}`;
}

export async function checkSession(env, value, now = Date.now()) {
  const secret = sessionSecret(env);
  if (!secret || typeof value !== "string" || value.length > 200) return false;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  const [v, expStr, sigStr] = parts;
  if (v !== sessionVersion(env) || !/^\d{9,11}$/.test(expStr)) return false;
  const exp = Number(expStr), nowSec = Math.floor(now / 1000);
  if (exp <= nowSec || exp > nowSec + SESSION_DAYS * 86400 + 60) return false;
  const sig = unb64url(sigStr);
  if (!sig || sig.length !== 32) return false;
  return crypto.subtle.verify("HMAC", await hmacKey(secret), sig, enc.encode(`family-session|${v}|${exp}`));
}

export function readCookie(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// The cookie is scoped to /family; browsers do not send a /family cookie to /family-media (a different path), so the
// same signed value is also set for /family-media. Nothing else on the site ever receives it.
export function sessionCookies(value) {
  const base = `HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
  return [`${COOKIE}=${value}; Path=/family; ${base}`, `${COOKIE}=${value}; Path=/family-media; ${base}`];
}

export function clearCookies() {
  const base = "HttpOnly; Secure; SameSite=Lax; Max-Age=0";
  return [`${COOKIE}=; Path=/family; ${base}`, `${COOKIE}=; Path=/family-media; ${base}`];
}

/* ---------- wrong-password throttle (D1 table login_throttle) ---------- */

async function throttleKeys(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // stored as a keyed hash, never as the raw address
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(sessionSecret(env) || "family"), enc.encode(rateKey(ip, "family")));
  return [{ k: "ip:" + b64url(mac).slice(0, 32), limit: THROTTLE.perVisitor }, { k: "all", limit: THROTTLE.everyone }];
}

// -> true while this visitor (or everyone together) has used up the wrong guesses for the current 15 minutes
export async function isThrottled(db, keys, now = Date.now()) {
  const t = Math.floor(now / 1000);
  for (const { k, limit } of keys) {
    const row = await db.prepare("SELECT n, window_start FROM login_throttle WHERE k = ?1").bind(k).first();
    if (row && t - row.window_start < THROTTLE.windowSec && row.n >= limit) return true;
  }
  return false;
}

export async function recordFailure(db, keys, now = Date.now()) {
  const t = Math.floor(now / 1000);
  for (const { k } of keys) {
    await db.prepare(
      "INSERT INTO login_throttle (k, n, window_start) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET " +
      "n = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE n + 1 END, " +
      "window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END"
    ).bind(k, t, THROTTLE.windowSec).run();
  }
  if (Math.random() < 0.05) await db.prepare("DELETE FROM login_throttle WHERE window_start < ?1").bind(t - 86400).run();
}

/* ---------- request handling ---------- */

function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } });
}

function redirect(location, cookies = []) {
  const h = new Headers({ location });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status: 303, headers: h });
}

function unauthorized() {
  return new Response("Login required.\n", { status: 401, headers: { "content-type": "text/plain; charset=utf-8" } });
}

// where to go after logging in: only a page inside /family/, never another site
export function safeNext(next) {
  const s = String(next || "");
  if (!/^\/family\/[A-Za-z0-9/_.?=&%-]*$/.test(s) || s.includes("//") || s.includes("..") || s.startsWith("/family/login")) return "/family/";
  return s;
}

export function configured(env) {
  return !!(env && parseHash(env.FAMILY_PASSWORD_HASH) && sessionSecret(env) && env.FAMILY_DB);
}

async function handleLogin(request, env, url) {
  if (request.method === "GET" || request.method === "HEAD") {
    return html(renderLogin({ next: safeNext(url.searchParams.get("next")), ready: configured(env) }));
  }
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "GET, POST" } });
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return new Response("Bad origin.\n", { status: 403, headers: { "content-type": "text/plain" } });
  if (!configured(env)) return html(renderLogin({ next: "/family/", ready: false }), 503);

  let form;
  try {
    const len = Number(request.headers.get("content-length") || 0);
    if (len > 4096) throw new Error("too big");
    const text = await request.text();
    if (text.length > 4096) throw new Error("too big");
    form = new URLSearchParams(text);
  } catch (e) {
    return html(renderLogin({ next: "/family/", ready: true, error: "Something went wrong. Try again." }), 400);
  }
  const next = safeNext(form.get("next"));
  let keys;
  try {
    keys = await throttleKeys(request, env);
    if (await isThrottled(env.FAMILY_DB, keys)) {
      return html(renderLogin({ next, ready: true, error: "Too many wrong tries. Wait 15 minutes, then try again." }), 429, { "retry-after": String(THROTTLE.windowSec) });
    }
  } catch (e) {
    // the counter can't be read: refuse rather than let guesses through uncounted
    return html(renderLogin({ next, ready: true, error: "The archive is not reachable right now. Try again in a minute." }), 503);
  }
  if (!(await verifyPassword(form.get("password") || "", env.FAMILY_PASSWORD_HASH))) {
    try { await recordFailure(env.FAMILY_DB, keys); } catch (e) { /* counted on the next try instead */ }
    return html(renderLogin({ next, ready: true, error: "That password is not right." }), 401);
  }
  const value = await makeSession(env);
  return redirect(next, sessionCookies(value));
}

async function handleMedia(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  let key;
  try { key = decodeURIComponent(url.pathname.slice("/family-media/".length)); } catch (e) { key = ""; }
  if (!MEDIA_KEY.test(key) || !env.FAMILY_MEDIA) return new Response("Not found.\n", { status: 404, headers: { "content-type": "text/plain" } });
  const obj = await env.FAMILY_MEDIA.get(key, { range: request.headers });
  if (!obj) return new Response("Not found.\n", { status: 404, headers: { "content-type": "text/plain" } });
  // the type comes from the file name we gave it, never from what is stored, so nothing in the bucket can act as a page
  const ext = key.split(".").pop();
  const h = new Headers({ "content-type": MEDIA_TYPES[ext], "content-disposition": "inline", "accept-ranges": "bytes" });
  let status = 200;
  if (obj.range && typeof obj.size === "number" && request.headers.get("range")) {
    const off = obj.range.offset || 0;
    const len = obj.range.length != null ? obj.range.length : obj.size - off;
    h.set("content-range", `bytes ${off}-${off + len - 1}/${obj.size}`);
    h.set("content-length", String(len));
    status = 206;
  } else if (typeof obj.size === "number") h.set("content-length", String(obj.size));
  return new Response(request.method === "HEAD" ? null : obj.body, { status, headers: h });
}

async function handlePages(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET" } });
  const db = env.FAMILY_DB;
  const p = url.pathname;
  if (p === "/family") return new Response(null, { status: 301, headers: { location: "/family/" } });
  if (p === "/family/") return html(await renderHome(db, url.searchParams.get("q") || "", url.searchParams.get("line") || "", url.searchParams.get("focus") || ""));
  if (p === "/family/people" || p === "/family/people/") return html(await renderPeople(db));
  if (p === "/family/timeline") return new Response(null, { status: 301, headers: { location: "/family/timeline/" + url.search } });
  if (p === "/family/timeline/") return html(await renderTimeline(db, url.searchParams));
  if (p === "/family/map") return new Response(null, { status: 301, headers: { location: "/family/map/" + url.search } });
  if (p === "/family/map/") return html(await renderMap(db, url.searchParams));
  if (p === "/family/names.json") return new Response(await namesJson(db), { headers: { "content-type": "application/json; charset=utf-8" } });
  let m = /^\/family\/p\/([a-z0-9][a-z0-9-]{1,63})\/?$/.exec(p);
  if (m) {
    const out = await renderPerson(db, m[1]);
    return out ? html(out) : html(renderNotFound(), 404);
  }
  m = /^\/family\/i\/([0-9a-f]{16})\/?$/.exec(p);
  if (m) {
    const out = await renderItem(db, m[1]);
    return out ? html(out) : html(renderNotFound(), 404);
  }
  return html(renderNotFound(), 404);
}

// Log out only by a POST sent from this site's own pages, so another site cannot sign a relative out. A plain visit
// (an old link) gets a page with the Log out button.
export function sameOrigin(request, url) {
  const o = request.headers.get("origin"), sfs = request.headers.get("sec-fetch-site");
  if (o) return o === url.origin;
  if (sfs) return sfs === "same-origin";
  return true; // a very old browser sends neither
}
function handleLogout(request, url) {
  if (request.method === "POST") {
    if (!sameOrigin(request, url)) return new Response("Not allowed.\n", { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } });
    return redirect("/family/login", clearCookies());
  }
  if (request.method === "GET" || request.method === "HEAD") return html(renderLogout());
  return new Response(null, { status: 405, headers: { allow: "GET, POST" } });
}

// Answers every /family and /family-media request. The caller adds the site's security headers and familyHeaders().
export async function handleFamily(request, env, url) {
  const p = url.pathname;
  if (p === "/family/login" || p === "/family/login/") return handleLogin(request, env, url);
  if (p === "/family/logout" || p === "/family/logout/") return handleLogout(request, url);

  const ok = configured(env) && (await checkSession(env, readCookie(request, COOKIE)));
  if (!ok) {
    const page = (request.method === "GET" || request.method === "HEAD") && (p === "/family" || p.startsWith("/family/"));
    if (!page) return unauthorized();
    const next = safeNext(p === "/family" ? "/family/" : p + url.search);
    return redirect("/family/login" + (next === "/family/" ? "" : "?next=" + encodeURIComponent(next)));
  }
  if (p === "/family-media" || p.startsWith("/family-media/")) return handleMedia(request, env, url);
  try {
    return await handlePages(request, env, url);
  } catch (e) {
    return html(renderNotFound("The archive could not be read just now. Try again in a minute."), 503);
  }
}
