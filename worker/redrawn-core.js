// Redrawn daily leaderboard: sessions, guesses, posted results and streaks.
// Runs inside the "redrawn" instance of the MusicBoard Durable Object (worker/music.js) with that instance's private
// storage. worker/redrawn.js decides which album is today's and passes it in, so this file never reads the schedule.
//
// Storage keys (all dated, so old ones can be pruned by key range):
//   sess:<date>:<sid>        one game: { sid, date, id, plays:[{k,id}], done, won, skipped, t0, t1, posted, ip }
//   sp:<date>:<kind>:<ip>    how many games started / results posted from one connection that day
//   fd:<date>:<ip>           the first game that connection finished that day (only that one can be posted)
//   nm:<name>                who owns a name: hash of the browser's secret (first come keeps it, like Music)
//   d:<date>                 that day's posted results
//   st                       streaks by name: [{ name, n, best, last }]

const TURNS = 6;
const MAX_STARTS = 20, MAX_POSTS = 10, KEEP_DAYS = 7, SHOW = 25, MAX_DAY = 1000, MAX_STREAKS = 2000;
const OPS = ["start", "act", "unlocked", "score", "board"];

const fail = (status, error, extra) => ({ status, body: Object.assign({ error }, extra) });
const ok = body => ({ status: 200, body });

function dayNum(k) { const p = k.split("-"); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
function addDays(k, n) { return new Date((dayNum(k) + n) * 864e5).toISOString().slice(0, 10); }

// today's board: solved first, then fewest looks, then fastest
const byBest = (a, b) => (b.won - a.won) || (a.looks - b.looks) || (a.secs - b.secs) || (a.t - b.t);

export class RedrawnCore {
  constructor(storage, util) { this.s = storage; this.u = util; }

  static has(op) { return OPS.includes(op); }

  async spend(kind, ip, date, max) {
    const key = "sp:" + date + ":" + kind + ":" + ip;
    const n = (await this.s.get(key)) || 0;
    if (n >= max) return false;
    await this.s.put(key, n + 1);
    return true;
  }

  async prune(date) {
    const cut = addDays(date, -KEEP_DAYS);
    for (const prefix of ["sess:", "sp:", "fd:", "d:"]) {
      const old = await this.s.list({ prefix, end: prefix + cut, limit: 500 });
      if (old.size) await this.s.delete([...old.keys()]);
    }
  }

  // what the page may know about a game: never the album id until it's over
  pub(s, first) {
    return {
      sid: s.sid, date: s.date, plays: s.plays.map(p => (p.k === "skip" || p.k === "forfeit" ? { k: p.k } : { k: p.k, id: p.id })),
      done: s.done, won: s.won, skipped: !!s.skipped, secs: s.done ? Math.max(0, Math.round((s.t1 - s.t0) / 1000)) : null,
      id: s.done ? s.id : null, posted: !!s.posted, counted: s.done ? !!first && first === s.sid : null,
    };
  }

  async load(date, sid) {
    if (!/^[0-9a-f]{24}$/.test(String(sid || ""))) return null;
    return (await this.s.get("sess:" + date + ":" + sid)) || null;
  }

  async finish(s) {
    s.done = true;
    s.t1 = Date.now();
    const key = "fd:" + s.date + ":" + s.ip;
    if (!(await this.s.get(key))) await this.s.put(key, s.sid);
  }

  async start(day, ip) {
    if (!(await this.spend("s", ip, day.date, MAX_STARTS))) return fail(429, "too_many");
    const s = { sid: this.u.randomHex(12), date: day.date, id: day.id, plays: [], done: false, won: false, t0: Date.now(), ip };
    await this.s.put("sess:" + day.date + ":" + s.sid, s);
    if (Math.random() < 0.05) await this.prune(day.date);
    return ok(this.pub(s, null));
  }

  // a: "state" | "guess" (album) | "redraw" | "skip"
  async act(day, b) {
    const s = await this.load(day.date, b.sid);
    if (!s) return fail(404, "session_expired");
    const first = () => this.s.get("fd:" + s.date + ":" + s.ip);
    const a = String(b.a || "");
    if (a === "state") return ok(this.pub(s, s.done ? await first() : null));
    if (s.done) return fail(400, "game_over", this.pub(s, await first()));
    if (a === "guess") {
      const album = String(b.album || "");
      if (!album || album.length > 120) return fail(400, "bad_guess");
      if (s.plays.some(p => p.id === album)) return fail(400, "already_guessed");
      const hit = album === s.id;
      s.plays.push({ k: hit ? "hit" : "miss", id: album });
      if (hit) s.won = true;
      if (hit || s.plays.length >= TURNS) await this.finish(s);
    } else if (a === "redraw") {
      if (s.plays.length >= TURNS - 1) return fail(400, "no_more");
      s.plays.push({ k: "skip" });
    } else if (a === "skip") {
      s.plays.push({ k: "forfeit" });
      s.skipped = true;
      await this.finish(s);
    } else return fail(400, "bad_action");
    await this.s.put("sess:" + s.date + ":" + s.sid, s);
    return ok(this.pub(s, s.done ? await first() : null));
  }

  // how many of today's pictures this game may see (all six once it's over)
  async unlocked(date, sid) {
    const s = await this.load(date, sid);
    if (!s) return null;
    return { id: s.id, n: s.done ? TURNS : Math.min(s.plays.length, TURNS - 1) + 1 };
  }

  async score(date, b, ip) {
    const s = await this.load(date, b.sid);
    if (!s) return fail(404, "session_expired");
    if (!s.done) return fail(400, "not_finished");
    if (s.posted) return fail(409, "already_posted");
    const first = await this.s.get("fd:" + s.date + ":" + s.ip);
    if (first && first !== s.sid) return fail(409, "practice_run");
    const name = this.u.cleanName(b.name);
    if (!name) return fail(400, "bad_name");
    if (name === "blocked") return fail(400, "name_not_allowed");
    const secret = String(b.secret || "");
    if (!/^[0-9a-f]{16,64}$/.test(secret)) return fail(400, "bad_secret");
    const who = name.toLowerCase();
    const proof = await this.u.sha("nskn-redrawn-name|" + secret, 16);
    const claim = await this.s.get("nm:" + who);
    if (claim && !this.u.safeEqual(claim.h, proof)) return fail(409, "name_taken");
    if (!(await this.spend("p", ip, date, MAX_POSTS))) return fail(429, "too_many");
    await this.s.put("nm:" + who, { h: proof, t: Date.now() });

    // one result per name per day: the first one posted stands
    const day = (await this.s.get("d:" + date)) || [];
    if (day.some(e => e.name.toLowerCase() === who)) return fail(409, "name_already_played");
    s.posted = true;
    await this.s.put("sess:" + s.date + ":" + s.sid, s);
    const secs = Math.max(0, Math.round((s.t1 - s.t0) / 1000));
    day.push({ name, won: s.won ? 1 : 0, looks: s.won ? s.plays.length : 0, secs, t: Date.now() });
    day.sort(byBest);
    await this.s.put("d:" + date, day.slice(0, MAX_DAY));

    // streak: days in a row solved, counted from posted results
    const st = (await this.s.get("st")) || [];
    let me = st.find(e => e.name.toLowerCase() === who);
    if (!me) { me = { name, n: 0, best: 0, last: null }; st.push(me); }
    me.name = name;
    if (s.won) me.n = me.last === addDays(date, -1) && me.n > 0 ? me.n + 1 : 1;
    else me.n = 0;
    me.best = Math.max(me.best || 0, me.n);
    me.last = date;
    const live = st.filter(e => e.last >= addDays(date, -KEEP_DAYS * 4)).slice(-MAX_STREAKS);
    await this.s.put("st", live);
    const rank = s.won ? day.findIndex(e => e.name.toLowerCase() === who) + 1 : null;
    return ok({ ok: true, rank, streak: me.n, best: me.best });
  }

  async board(date) {
    const day = (await this.s.get("d:" + date)) || [];
    const yest = addDays(date, -1);
    const st = ((await this.s.get("st")) || [])
      .filter(e => e.n > 0 && (e.last === date || e.last === yest))
      .sort((a, b) => b.n - a.n || b.best - a.best || (a.last < b.last ? 1 : -1));
    return {
      date,
      today: day.filter(e => e.won).slice(0, SHOW).map(e => ({ name: e.name, looks: e.looks, secs: e.secs })),
      posted: day.length, solved: day.filter(e => e.won).length,
      streaks: st.slice(0, SHOW).map(e => ({ name: e.name, n: e.n, best: e.best, today: e.last === date })),
    };
  }
}
