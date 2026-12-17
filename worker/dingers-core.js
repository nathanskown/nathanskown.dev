// Dingers Home Run Derby leaderboard: names and scores.
// Runs inside the "dingers" instance of the MusicBoard Durable Object (worker/music.js) with that instance's private
// storage. worker/dingers.js works the score out from the player's swings and passes it in, so nothing here trusts a
// number sent by a browser.
//
// Storage keys:
//   d:<date>             that day's scores, best one per name: [{ name, score, hr, far, t }]
//   all                  the best score each name has ever posted: [{ name, score, hr, far, park, date, t }]
//   sp:<date>:<ip>       how many scores one connection has posted that day
//   nm:<name>            who owns a name: hash of the browser's secret (first come keeps it, like Music and Redrawn)
const MAX_POSTS = 40, KEEP_DAYS = 7, SHOW = 25, TOP = 5, MAX_LIST = 1000;
const OPS = ["score", "board"];

const fail = (status, error) => ({ status, body: { error } });
const addDays = (k, n) => new Date(Date.parse(k + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// most points, then the longest homer, then whoever got there first
const byBest = (a, b) => (b.score - a.score) || (b.far - a.far) || (a.t - b.t);
const same = (name) => { const who = name.toLowerCase(); return e => e.name.toLowerCase() === who; };

// puts a score on a list unless that name already has a better one there -> { list, kept: the better one, or null }
export function place(list, e) {
  const old = list.find(same(e.name));
  if (old && byBest(old, e) <= 0) return { list, kept: old };
  return { list: list.filter(x => x !== old).concat(e).sort(byBest).slice(0, MAX_LIST), kept: null };
}

export class DingersCore {
  constructor(storage, util) { this.s = storage; this.u = util; this.boards = new Map(); }

  static has(op) { return OPS.includes(op); }

  async prune(date) {
    const cut = addDays(date, -KEEP_DAYS);
    for (const prefix of ["sp:", "d:"]) {
      const old = await this.s.list({ prefix, end: prefix + (prefix==="d:" ? addDays(date,-31) : cut), limit: 500 });
      if (old.size) await this.s.delete([...old.keys()]);
    }
  }

  // r: { score, hr, far, park }, worked out by worker/dingers.js
  async score(date, b, r, ip) {
    const name = this.u.cleanName(b.name);
    if (!name) return fail(400, "bad_name");
    if (name === "blocked") return fail(400, "name_not_allowed");
    const secret = String(b.secret || "");
    if (!/^[0-9a-f]{32}$/.test(secret)) return fail(400, "bad_secret");
    const who = name.toLowerCase(), proof = await this.u.sha("nskn-dingers-name|" + secret, 16);
    const claim = await this.s.get("nm:" + who);
    if (claim && !this.u.safeEqual(claim.h, proof)) return fail(409, "name_taken");
    const spent = "sp:" + date + ":" + ip, n = (await this.s.get(spent)) || 0;
    if (n >= MAX_POSTS) return fail(429, "too_many");
    await this.s.put(spent, n + 1);
    await this.s.put("nm:" + who, { h: proof, t: Date.now() });
    const e = { name, score: r.score, hr: r.hr, far: r.far, park:r.park, t: Date.now() };
    const day = place((await this.s.get("d:" + date)) || [], e);
    if (!day.kept) await this.s.put("d:" + date, day.list);
    const all = place((await this.s.get("all")) || [], Object.assign({ park: r.park, date }, e));
    if (!all.kept) await this.s.put("all", all.list);
    if (Math.random() < 0.05) await this.prune(date);
    this.boards.clear();
    const rank = day.list.findIndex(same(name)) + 1;
    return { status: 200, body: { ok: true, name, score: r.score, rank: rank || null, count: day.list.length,
      kept: !!day.kept && day.kept.score > r.score, best: day.kept ? day.kept.score : r.score, top: day.list.slice(0, TOP).map(pub) } };
  }

  // The instance owns all writes. Cache only public results for the
  // currently open dates and invalidate after each accepted post.
  async board(date) {
    if(this.boards.has(date)) return this.boards.get(date);
    if(this.boards.size>=3) this.boards.delete(this.boards.keys().next().value);
    const result=this.readBoard(date);
    this.boards.set(date,result);
    try { return await result; }
    catch(error) {
      if(this.boards.get(date)===result) this.boards.delete(date);
      throw error;
    }
  }

  async readBoard(date) {
    const day = (await this.s.get("d:" + date)) || [], all = (await this.s.get("all")) || [];
    // One best round per name. Retain daily scores for the rolling window,
    // keeping the shorter original retention period for posting counters.
    const rows = await this.s.list({start:"d:"+addDays(date,-29),end:"d:"+addDays(date,1)});
    const leaders = days => {
      const first="d:"+addDays(date,1-days), best=new Map();
      for (const [key, scores] of rows) {
        if(key<first || key>"d:"+date) continue;
        for (const entry of scores) {
          const id=entry.name.toLowerCase(), previous=best.get(id);
          if(!previous || byBest(entry,previous)<0) best.set(id,entry);
        }
      }
      return [...best.values()].sort(byBest).slice(0,SHOW).map(pub);
    };
    return { date, week:leaders(7), month:leaders(30), count: day.length, today: day.slice(0, SHOW).map(pub), all: all.slice(0, SHOW).map(pub) };
  }
}
const pub = e => (e.park ? { name: e.name, score: e.score, hr: e.hr, far: e.far, park: e.park } : { name: e.name, score: e.score, hr: e.hr, far: e.far });
