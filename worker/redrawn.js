// Redrawn daily (the album-cover game at /wip/redrawn/), played against the server so a leaderboard can be trusted.
//
//   GET  /api/redrawn/today              today's number, theme and start date, plus albums practice should hold back
//   GET  /api/redrawn/archive            past days only: date -> album id and theme
//   POST /api/redrawn/play  {a, ...}     a:"start" -> a new game; a:"state" | "guess" (album) | "redraw" | "skip", sid
//   GET  /api/redrawn/img?sid=&n=        picture n (0-5) of today's cover, once that game has unlocked it
//   POST /api/redrawn/score {sid, name, secret}   post a finished daily to today's board and the streak board
//   GET  /api/redrawn/board              today's board (solved, fewest looks, then fastest) and current streaks
//
// Today's album never reaches the browser before its game is over: the schedule is bundled into the Worker locked
// (worker/redrawn-schedule.lock.json, made by tools/redrawn_schedule.py) and unlocked here with the REDRAWN_KEY
// Worker secret, so the public repo never holds the answers. The same key orders the shuffle after the hand-made
// schedule ends. Without the secret the daily answers "unavailable" and the page opens practice. Guesses are checked in the Durable Object, and today's pictures come
// through /img under the game's id instead of their album-named file paths. The drawings themselves are still public
// files (the archive and practice use them), so someone set on cheating could match picture files by hand; the
// owner chose that trade-off (Dec 2 2026) over moving the art to private storage.
//
// Fair play, as in Music: only the first game a connection finishes each day can be posted. Results and streaks
// live in the "redrawn" instance of the MusicBoard Durable Object (worker/redrawn-core.js). Branch previews
// (*.workers.dev) use a separate "redrawn-preview" instance and accept ?day=YYYY-MM-DD for testing.
import locked from "./redrawn-schedule.lock.json";
import { json, readJson, hashIp, chicagoDate, ALLOWED_ORIGIN } from "./music.js";

const TURNS = 6, HOLD_DAYS = 14, MAX_BODY = 2000;
const PUZZLES_PATH = "/wip/redrawn/data/puzzles.json";

let cache = null;   // { order, by } from puzzles.json, kept for the life of this Worker copy
async function puzzles(env, origin) {
  if (cache) return cache;
  const r = await env.ASSETS.fetch(new Request(new URL(PUZZLES_PATH, origin)));
  if (!r.ok) throw new Error("puzzles.json " + r.status);
  const d = await r.json();
  const by = {};
  d.puzzles.forEach(p => { by[p.id] = p; });
  // practiceOnly albums (covers that are mostly words, decided Dec 11 2026) never come up as a daily
  cache = { order: d.puzzles.filter(p => !p.practiceOnly).map(p => p.id), by };
  return cache;
}

// ---- the locked schedule: AES-256-CTR + HMAC-SHA256, keys derived from REDRAWN_KEY (see tools/redrawn_schedule.py)
const enc = new TextEncoder();
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function hexBytes(h) { const out = new Uint8Array(h.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16); return out; }
async function hmacKey(raw) { return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]); }
async function hmac(key, data) { return new Uint8Array(await crypto.subtle.sign("HMAC", key, typeof data === "string" ? enc.encode(data) : data)); }

let unlocked = null;   // { S: schedule, cycleKey } once unlocked, for the life of this Worker copy
async function scheduleFor(env) {
  if (unlocked) return unlocked;
  const hex = String(env.REDRAWN_KEY || "").trim();
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("REDRAWN_KEY missing");
  const root = await hmacKey(hexBytes(hex));
  const iv = unb64(locked.iv), ct = unb64(locked.data);
  const body = new Uint8Array(iv.length + ct.length); body.set(iv); body.set(ct, iv.length);
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(await hmac(root, "redrawn-mac")), unb64(locked.mac), body);
  if (!ok) throw new Error("schedule lock check failed");
  const aes = await crypto.subtle.importKey("raw", await hmac(root, "redrawn-enc"), { name: "AES-CTR" }, false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-CTR", counter: iv, length: 128 }, aes, ct);
  unlocked = { S: JSON.parse(new TextDecoder().decode(plain)), cycleKey: await hmacKey(await hmac(root, "redrawn-cycle")), laps: {} };
  return unlocked;
}

function dayNum(k) { const p = k.split("-"); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
function addDays(k, n) { return new Date((dayNum(k) + n) * 864e5).toISOString().slice(0, 10); }
const entryId = e => (!e ? null : typeof e === "string" ? e : e.id);
const themeOf = (U, date) => { const e = U.S.days[date]; return e && typeof e === "object" && e.theme ? e.theme : ""; };

// The hand-made schedule, then every puzzle once per lap in an order only the key can produce
// (sorted by HMAC(key, lap:id)), so nobody can work those days out from the public code.
async function lapOrder(U, lap, order) {
  const k = lap + ":" + order.length;
  if (!U.laps[k]) {
    const tagged = await Promise.all(order.map(async id => [Array.from(await hmac(U.cycleKey, lap + ":" + id)).map(b => b.toString(16).padStart(2, "0")).join(""), id]));
    U.laps[k] = tagged.sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(t => t[1]);
  }
  return U.laps[k];
}
async function puzzleIdFor(U, date, order) {
  const S = U.S, days = S.days;
  if (days[date]) return entryId(days[date]);
  if (date < S.start) return null;
  const last = S.cycleFrom || Object.keys(days).sort().pop();
  if (date <= last) return null;
  const n = order.length, past = dayNum(date) - dayNum(last) - 1, lap = Math.floor(past / n);
  return (await lapOrder(U, lap, order))[past % n];
}

function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

const isPreview = url => url.hostname.endsWith(".workers.dev") || url.hostname === "localhost" || url.hostname === "127.0.0.1";
function dateFor(url, body) {
  const want = (body && body.day) || url.searchParams.get("day");
  if (isPreview(url) && /^\d{4}-\d{2}-\d{2}$/.test(String(want || ""))) return String(want);
  return chicagoDate();
}

// a game as the page sees it: the pictures it has unlocked, and the album only once it's over
function view(U, r, p, date, url) {
  const q = isPreview(url) && date !== chicagoDate() ? "&day=" + date : "";
  const looks = r.done ? TURNS : Math.min(r.plays.length, TURNS - 1) + 1;
  const out = Object.assign({}, r, {
    num: dayNum(date) - dayNum(U.S.start) + 1, theme: themeOf(U, date),
    styles: p.styles.slice(0, looks).map((st, i) => ({
      label: st.label, alt: st.alt,
      src: r.done ? "/wip/redrawn/" + st.src : "/api/redrawn/img?sid=" + r.sid + "&n=" + i + q,
    })),
  });
  if (r.done) {
    out.answer = { id: p.id, album: p.album, artist: p.artist, year: p.year, difficulty: p.difficulty || null,
      cover: p.cover || null, coverLink: p.coverLink || null, creditUrl: p.creditUrl, creditLabel: p.creditLabel || null };
  }
  return out;
}

export async function handleRedrawn(request, env) {
  try { return await route(request, env); } catch (e) { return json({ error: "daily_unavailable" }, 503); }
}

async function route(request, env) {
  const url = new URL(request.url);
  // Branch previews have no Durable Object binding: today and archive still work there, games answer "unavailable"
  // (the page then opens practice). route()'s caller turns the thrown error into that answer.
  const call = async (op, ...args) => {
    if (!env.MUSIC_BOARD) throw new Error("no board binding");
    const stub = env.MUSIC_BOARD.get(env.MUSIC_BOARD.idFromName(isPreview(url) ? "redrawn-preview" : "redrawn"));
    try { return await stub.redrawn(op, args); } catch (e) { console.warn("redrawn: board call failed", op, e && e.message); throw e; }
  };
  const path = url.pathname;

  let P, U;
  try { P = await puzzles(env, url.origin); U = await scheduleFor(env); } catch (e) {
    console.warn("redrawn: daily unavailable", e && e.message);
    return json({ error: "daily_unavailable" }, 503);
  }

  if (request.method === "GET") {
    const date = dateFor(url);
    if (path === "/api/redrawn/today") {
      const id = await puzzleIdFor(U, date, P.order);
      const hold = [];
      for (let i = 0; i < HOLD_DAYS; i++) { const h = await puzzleIdFor(U, addDays(date, i), P.order); if (h && !hold.includes(h)) hold.push(h); }
      return json({ date, start: U.S.start, ready: !!(id && P.by[id]), num: dayNum(date) - dayNum(U.S.start) + 1,
        theme: themeOf(U, date), hold: shuffled(hold) });
    }
    if (path === "/api/redrawn/archive") {
      const days = [];
      for (let d = addDays(date, -1); d >= U.S.start; d = addDays(d, -1)) {
        const id = await puzzleIdFor(U, d, P.order);
        if (id && P.by[id]) days.push({ date: d, id, theme: themeOf(U, d) });
      }
      return json({ start: U.S.start, today: date, days });
    }
    if (path === "/api/redrawn/img") {
      const n = Number(url.searchParams.get("n"));
      if (!(n >= 0 && n < TURNS)) return json({ error: "bad_picture" }, 400);
      const u = await call("unlocked", date, url.searchParams.get("sid"));
      if (!u) return json({ error: "session_expired" }, 404);
      if (n >= u.n) return json({ error: "locked" }, 403);
      const st = P.by[u.id] && P.by[u.id].styles[n];
      if (!st) return json({ error: "not_found" }, 404);
      const r = await env.ASSETS.fetch(new Request(new URL("/wip/redrawn/" + st.src, url.origin)));
      if (!r.ok) return json({ error: "not_found" }, 404);
      return new Response(r.body, { headers: {
        "content-type": r.headers.get("content-type") || "image/webp",
        "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } });
    }
    if (path === "/api/redrawn/board") {
      return json(await call("board", date), 200, { "cache-control": isPreview(url) ? "no-store" : "public, max-age=15" });
    }
    return json({ error: "not_found" }, 404);
  }

  if (request.method === "POST" && (path === "/api/redrawn/play" || path === "/api/redrawn/score")) {
    const origin = request.headers.get("Origin");
    if (!origin || !(ALLOWED_ORIGIN.test(origin) || (isPreview(url) && origin === url.origin))) return json({ error: "origin_not_allowed" }, 403);
    let b;
    try { b = await readJson(request, MAX_BODY); } catch (e) { return json({ error: e && e.tooBig ? "too_big" : "bad_json" }, e && e.tooBig ? 413 : 400); }
    if (!b || typeof b !== "object") return json({ error: "bad_json" }, 400);
    const date = dateFor(url, b);
    const ip = await hashIp(request.headers.get("CF-Connecting-IP") || "unknown", env.LB_IP_SALT);
    if (path === "/api/redrawn/score") {
      const r = await call("score", date, b, ip);
      return json(r.body, r.status);
    }
    const id = await puzzleIdFor(U, date, P.order);
    if (!id || !P.by[id]) return json({ error: "daily_unavailable" }, 503);
    const day = { date, id };
    const r = b.a === "start" ? await call("start", day, ip) : await call("act", day, b);
    if (r.status !== 200 && !(r.body && r.body.sid)) return json(r.body, r.status);
    return json(Object.assign(view(U, r.body, P.by[id], date, url), r.status !== 200 ? { error: r.body.error } : {}), r.status);
  }

  return json({ error: "not_found" }, 404);
}
