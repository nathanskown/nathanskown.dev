// Dingers Home Run Derby leaderboard (the game is at /wip/dingers/).
//
//   GET  /api/dingers/board?day=YYYY-MM-DD           that day's top scores, and the best of all time
//   POST /api/dingers/score {date, name, secret, tape}   post a finished round of the daily derby
//
// Nobody can just type in a score: the browser sends its swings ("tape": how early or late and where each one was), and
// the game's own rules, the same files the page runs, play the round again here and count the homers. Swings can still
// be made up by someone determined, as in any game that runs in a browser.
//
// The derby's day is the visitor's own date, so a day is open from when it starts in the first time zone until an hour
// after it ends in the last. Scores live in the "dingers" instance of the MusicBoard Durable Object
// (worker/dingers-core.js). Branch previews have no Durable Object binding, so the leaderboard is unavailable there.
import PIT from "../wip/dingers/js/pitching.js";
import { json, readJson, hashIp, ALLOWED_ORIGIN } from "./music.js";

const MAX_BODY = 24000, MAX_SWINGS = 400, HOUR = 36e5;
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + "T00:00:00Z")) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
export const isOpen = (date, now = Date.now()) => isDate(date) && date >= new Date(now - 13 * HOUR).toISOString().slice(0, 10) && date <= new Date(now + 14 * HOUR).toISOString().slice(0, 10);

// the round those swings make, or null when it isn't a finished one
export function scoreOf(date, tape) {
  if (!Array.isArray(tape) || !tape.length || tape.length > MAX_SWINGS) return null;
  const key = PIT.derby.daily(date), gs = PIT.derby.replay(key, tape);
  return gs && gs.over && gs.score > 0 ? { score: gs.score, hr: gs.hr, far: gs.far, park: key.split("@")[1] } : null;
}

// a shared derby link (?derby=12) previews with the score to beat
export function derbyPreview(resp, n) {
  const title = `${n} point${n === 1 ? "" : "s"} in the Home Run Derby. Beat it.`;
  const set = { element(el) { el.setAttribute("content", title); } };
  return new HTMLRewriter().on('meta[property="og:title"]', set).on('meta[name="twitter:title"]', set).transform(resp);
}

export async function handleDingers(request, env) {
  const url = new URL(request.url), path = url.pathname;
  const call = (op, ...args) => env.MUSIC_BOARD.get(env.MUSIC_BOARD.idFromName("dingers")).dingers(op, args);
  try {
    if (request.method === "GET" && path === "/api/dingers/board") {
      const date = String(url.searchParams.get("day") || "");
      if (!isOpen(date)) return json({ error: "bad_day" }, 400);
      return json(await call("board", date));
    }
    if (request.method === "POST" && path === "/api/dingers/score") {
      const origin = request.headers.get("Origin");
      if (!origin || !ALLOWED_ORIGIN.test(origin)) return json({ error: "origin_not_allowed" }, 403);
      let b;
      try { b = await readJson(request, MAX_BODY); } catch (e) { return json({ error: e && e.tooBig ? "too_big" : "bad_json" }, e && e.tooBig ? 413 : 400); }
      if (!b || typeof b !== "object") return json({ error: "bad_json" }, 400);
      const date = String(b.date || "");
      if (!isOpen(date)) return json({ error: "day_over" }, 409);
      const r = scoreOf(date, b.tape);
      if (!r) return json({ error: "bad_round" }, 400);
      const ip = await hashIp(request.headers.get("CF-Connecting-IP") || "unknown", env.LB_IP_SALT);
      const o = await call("score", date, { name: b.name, secret: b.secret }, r, ip);
      return json(o.body, o.status);
    }
  } catch (e) {
    console.warn("dingers: board unavailable", e && e.message);
    return json({ error: "board_unavailable" }, 503);
  }
  return json({ error: "not_found" }, 404);
}
