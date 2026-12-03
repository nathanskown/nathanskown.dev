// Redrawn daily (the album-cover game at /wip/redrawn/), played against the server so a leaderboard can be trusted.
//
//   GET  /api/redrawn/today              today's number, theme and start date, plus albums practice should hold back
//   GET  /api/redrawn/archive            past days only: date -> album id and theme
//   POST /api/redrawn/play  {a, ...}     a:"start" -> a new game; a:"state" | "guess" (album) | "redraw" | "skip", sid
//   GET  /api/redrawn/img?sid=&n=        picture n (0-5) of today's cover, once that game has unlocked it
//   POST /api/redrawn/score {sid, name, secret}   post a finished daily to today's board and the streak board
//   GET  /api/redrawn/board              today's board (solved, fewest looks, then fastest) and current streaks
//
// Today's album never reaches the browser before its game is over: the schedule is bundled into the Worker from
// worker/redrawn-schedule.json (not served), guesses are checked in the Durable Object, and today's pictures come
// through /img under the game's id instead of their album-named file paths. The drawings themselves are still public
// files (the archive and practice use them), so someone set on cheating could match picture files by hand; the
// owner chose that trade-off (Dec 2 2026) over moving the art to private storage.
//
// Fair play, as in Music: only the first game a connection finishes each day can be posted. Results and streaks
// live in the "redrawn" instance of the MusicBoard Durable Object (worker/redrawn-core.js). Branch previews
// (*.workers.dev) use a separate "redrawn-preview" instance and accept ?day=YYYY-MM-DD for testing.
import schedule from "./redrawn-schedule.json";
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
  cache = { order: d.puzzles.map(p => p.id), by };
  return cache;
}

function dayNum(k) { const p = k.split("-"); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
function addDays(k, n) { return new Date((dayNum(k) + n) * 864e5).toISOString().slice(0, 10); }
const entryId = e => (!e ? null : typeof e === "string" ? e : e.id);
const themeOf = date => { const e = schedule.days[date]; return e && typeof e === "object" && e.theme ? e.theme : ""; };

// Same rule as the page used to run (wip/redrawn/js/app.js before Dec 2026): the hand-made schedule, then a fixed
// shuffle of every puzzle per lap. The arithmetic is copied exactly so every day keeps its album.
function rng(seed) { return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
function puzzleIdFor(date, order) {
  const days = schedule.days;
  if (days[date]) return entryId(days[date]);
  if (date < schedule.start) return null;
  const last = schedule.cycleFrom || Object.keys(days).sort().pop();
  if (date <= last) return null;
  const n = order.length, past = dayNum(date) - dayNum(last) - 1, lap = Math.floor(past / n);
  const ids = order.slice(), r = rng(7919 + lap * 104729);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
  return ids[past % n];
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
function view(r, p, date, url) {
  const q = isPreview(url) && date !== chicagoDate() ? "&day=" + date : "";
  const looks = r.done ? TURNS : Math.min(r.plays.length, TURNS - 1) + 1;
  const out = Object.assign({}, r, {
    num: dayNum(date) - dayNum(schedule.start) + 1, theme: themeOf(date),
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

  let P;
  try { P = await puzzles(env, url.origin); } catch (e) { return json({ error: "daily_unavailable" }, 503); }

  if (request.method === "GET") {
    const date = dateFor(url);
    if (path === "/api/redrawn/today") {
      const id = puzzleIdFor(date, P.order);
      const hold = [];
      for (let i = 0; i < HOLD_DAYS; i++) { const h = puzzleIdFor(addDays(date, i), P.order); if (h && !hold.includes(h)) hold.push(h); }
      return json({ date, start: schedule.start, ready: !!(id && P.by[id]), num: dayNum(date) - dayNum(schedule.start) + 1,
        theme: themeOf(date), hold: shuffled(hold) });
    }
    if (path === "/api/redrawn/archive") {
      const days = [];
      for (let d = addDays(date, -1); d >= schedule.start; d = addDays(d, -1)) {
        const id = puzzleIdFor(d, P.order);
        if (id && P.by[id]) days.push({ date: d, id, theme: themeOf(d) });
      }
      return json({ start: schedule.start, today: date, days });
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
    const id = puzzleIdFor(date, P.order);
    if (!id || !P.by[id]) return json({ error: "daily_unavailable" }, 503);
    const day = { date, id };
    const r = b.a === "start" ? await call("start", day, ip) : await call("act", day, b);
    if (r.status !== 200 && !(r.body && r.body.sid)) return json(r.body, r.status);
    return json(Object.assign(view(r.body, P.by[id], date, url), r.status !== 200 ? { error: r.body.error } : {}), r.status);
  }

  return json({ error: "not_found" }, 404);
}
