// Breach (wip/breach/): the game rules, played against the server.
//
// This file has no Cloudflare imports so the rules can be tested in a plain browser. worker/breach.js wraps it in a
// Durable Object. Each day's code is made with crypto randomness and kept in that object's private storage, so the
// browser never sees a code until its own game is over (won, or locked out).
//
// A code is only used if it's "fair": the day's available clues plus all 10 compares narrow it to exactly one answer,
// and buying all of those plus one login fits the day's power. So every daily can be solved without a lucky guess.

export const LEN = 5;
export const EPOCH = "2026-12-01";            // Breach #1
const MAX_DAILY_STARTS = 6, MAX_PRACTICE_STARTS = 60, KEEP_DAYS = 2;

export const BASE = { start: 100, parity: 10, range: 10, sum: 10, cmp: 5, probe: 20, try: 15 };
// Par is the median power a simulated careful player had left (1,200 games per twist).
export const TWISTS = [
  { id: "standard", name: "Standard protocol", desc: "No changes today.", change: {}, par: 40 },
  { id: "nosum", name: "Checksum offline", desc: "sum is unavailable.", change: { sum: null }, par: 30 },
  { id: "cheapcmp", name: "Cheap compares", desc: "cmp costs 3 instead of 5.", change: { cmp: 3 }, par: 45 },
  { id: "probesale", name: "Probe sale", desc: "probe costs 12 instead of 20.", change: { probe: 12 }, par: 40 },
  { id: "hardlogin", name: "Hardened login", desc: "try costs 20 instead of 15.", change: { try: 20 }, par: 35 },
  { id: "leaksum", name: "Leaky checksum", desc: "sum costs 5 instead of 10.", change: { sum: 5 }, par: 45 },
  { id: "surge", name: "Power surge", desc: "You start with 120 power, but probe costs 25.", change: { start: 120, probe: 25 }, par: 60 },
  { id: "paritytax", name: "Parity surcharge", desc: "parity costs 15 instead of 10.", change: { parity: 15 }, par: 35 },
  { id: "rangetax", name: "Range surcharge", desc: "range costs 15 instead of 10.", change: { range: 15 }, par: 35 },
];
const HOSTS = ["LEDGER", "ORBITAL", "VAULT", "RELAY", "ARCHIVE", "SWITCH", "MERIDIAN", "HALCYON", "QUARRY", "BEACON", "CINDER", "NIMBUS"];

export const chicagoDate = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export function addDays(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const dayNum = (date) => Math.round((Date.parse(date + "T12:00:00Z") - Date.parse(EPOCH + "T12:00:00Z")) / 864e5) + 1;

export const twistById = (id) => TWISTS.find((t) => t.id === id) || TWISTS[0];
export const costFor = (twist) => Object.assign({}, BASE, twist.change);
const publicTwist = (t) => ({ id: t.id, name: t.name, desc: t.desc, par: t.par });
export const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const randInt = (n, rand) => Math.floor(rand() * n);
const sign = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function fair(code, cost) {
  const opts = code.map((v) => {
    const o = [];
    for (let d = 0; d < 10; d++) {
      if (cost.parity != null && d % 2 !== v % 2) continue;
      if (cost.range != null && (d >= 5) !== (v >= 5)) continue;
      o.push(d);
    }
    return o;
  });
  const useSum = cost.sum != null, total = code.reduce((a, b) => a + b, 0), c = [];
  let count = 0;
  (function walk(i, s) {
    if (count > 1 || (useSum && s > total)) return;
    if (i === LEN) {
      if (useSum && s !== total) return;
      for (let a = 0; a < LEN; a++) for (let b = a + 1; b < LEN; b++) if (sign(c[a], c[b]) !== sign(code[a], code[b])) return;
      count++;
      return;
    }
    for (const d of opts[i]) { c[i] = d; walk(i + 1, s + d); }
  })(0, 0);
  return count === 1;
}

export function newPuzzle(rand, avoidTwistId) {
  let twist = TWISTS[randInt(TWISTS.length, rand)];
  if (twist.id === avoidTwistId) twist = TWISTS[randInt(TWISTS.length, rand)]; // fewer repeats from one day to the next
  const cost = costFor(twist);
  let code;
  do { code = Array.from({ length: LEN }, () => randInt(10, rand)); } while (!fair(code, cost));
  const host = HOSTS[randInt(HOSTS.length, rand)] + "-" + (10 + randInt(90, rand));
  const ip = "10." + randInt(256, rand) + "." + randInt(256, rand) + "." + (1 + randInt(254, rand));
  return { twistId: twist.id, code, host, ip };
}

const pos = (t) => { const n = Number(t); return Number.isInteger(n) && n >= 1 && n <= LEN ? n - 1 : -1; };

/* A move is one command. Its key is the normalized text, which is also how repeats are spotted. */
export function parseMove(q) {
  const t = String(q || "").trim().toLowerCase().split(/\s+/);
  switch (t[0]) {
    case "parity": case "range": case "sum":
      return t.length === 1 ? { k: t[0], key: t[0] } : null;
    case "cmp": {
      const a = pos(t[1]), b = pos(t[2]);
      if (t.length !== 3 || a < 0 || b < 0 || a === b) return null;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      return { k: "cmp", a: lo, b: hi, key: "cmp " + (lo + 1) + " " + (hi + 1) };
    }
    case "probe": {
      const p = pos(t[1]);
      return t.length === 2 && p >= 0 ? { k: "probe", p, key: "probe " + (p + 1) } : null;
    }
    case "try":
      return t.length === 2 && /^\d{5}$/.test(t[1]) ? { k: "try", guess: t[1], key: "try " + t[1] } : null;
  }
  return null;
}

export function newSession(sid, date, practice, puzzle) {
  const twist = twistById(puzzle.twistId);
  return {
    sid, date, practice, code: puzzle.code, twistId: twist.id, host: puzzle.host, ip: puzzle.ip,
    power: costFor(twist).start, moves: [], over: false, won: false, t: Date.now(),
  };
}

/* Values: parity and range are five 0/1 flags (odd, high), sum a number, cmp -1/0/1 for digit a vs digit b,
   probe a digit, try the count of digits in the right place. */
export function applyMove(s, q) {
  const m = parseMove(q);
  if (!m) return { error: "bad_move" };
  if (s.over) return { error: "over" };
  const cost = costFor(twistById(s.twistId));
  if (cost[m.k] == null) return { error: "offline" };
  const prior = s.moves.find((x) => x.q === m.key);
  if (prior) return { move: { q: m.key, v: prior.v, cached: true } };
  const c = cost[m.k];
  if (s.power < c) return { error: "not_enough_power", need: c, have: s.power };
  s.power -= c;
  const code = s.code;
  let v;
  if (m.k === "parity") v = code.map((d) => d % 2);
  else if (m.k === "range") v = code.map((d) => (d >= 5 ? 1 : 0));
  else if (m.k === "sum") v = code.reduce((a, b) => a + b, 0);
  else if (m.k === "cmp") v = sign(code[m.a], code[m.b]);
  else if (m.k === "probe") v = code[m.p];
  else v = m.guess.split("").filter((ch, i) => Number(ch) === code[i]).length;
  s.moves.push({ q: m.key, v });
  if (m.k === "try" && v === LEN) { s.over = true; s.won = true; }
  else if (s.power < cost.try) { s.over = true; s.won = false; }
  return { move: { q: m.key, v, cached: false } };
}

export function view(s) {
  const twist = twistById(s.twistId);
  return {
    sid: s.sid, date: s.date, num: s.practice ? null : dayNum(s.date), practice: s.practice,
    twist: publicTwist(twist), cost: costFor(twist), power: s.power, moves: s.moves,
    over: s.over, won: s.won, host: s.host, ip: s.ip,
    code: s.over ? s.code.join("") : null, // only once this game is finished
  };
}

const fail = (status, error, extra) => ({ status, body: Object.assign({ error }, extra || {}) });
const ok = (body) => ({ status: 200, body });

/* storage is a Durable Object's ctx.storage (or anything with the same async get/put/delete/list). */
export class BreachCore {
  constructor(storage, opts = {}) {
    this.st = storage;
    this.now = opts.now || (() => new Date());
    this.rand = opts.rand || cryptoRandom;
  }

  sid() { return Array.from({ length: 12 }, () => randInt(256, this.rand).toString(16).padStart(2, "0")).join(""); }

  async puzzle(date) {
    let p = await this.st.get("pz:" + date);
    if (!p) {
      const prev = await this.st.get("pz:" + addDays(date, -1));
      p = Object.assign(newPuzzle(this.rand, prev && prev.twistId), { date });
      await this.st.put("pz:" + date, p);
      await this.prune(date);
    }
    return p;
  }

  async today() {
    const date = chicagoDate(this.now());
    const twist = twistById((await this.puzzle(date)).twistId);
    return ok({ date, num: dayNum(date), twist: publicTwist(twist), cost: costFor(twist), base: BASE });
  }

  async limit(kind, ip, date, max) {
    const key = "rl:" + kind + ":" + date + ":" + ip;
    const used = (await this.st.get(key)) || 0;
    if (used >= max) return false;
    await this.st.put(key, used + 1);
    return true;
  }

  async play(b, ip) {
    if (b.a === "start") {
      const date = chicagoDate(this.now()), practice = b.practice === true;
      if (!(await this.limit(practice ? "p" : "d", ip, date, practice ? MAX_PRACTICE_STARTS : MAX_DAILY_STARTS))) return fail(429, "too_many");
      const p = practice ? newPuzzle(this.rand) : await this.puzzle(date);
      const s = newSession(this.sid(), date, practice, p);
      await this.st.put("ss:" + s.sid, s);
      return ok(view(s));
    }
    const sid = String(b.sid || "");
    if (!/^[0-9a-f]{24}$/.test(sid)) return fail(400, "bad_session");
    const s = await this.st.get("ss:" + sid);
    if (!s) return fail(404, "session_expired");
    if (b.a === "state") return ok(view(s));
    if (b.a === "move") {
      if (typeof b.q !== "string" || b.q.length > 24) return fail(400, "bad_move");
      const r = applyMove(s, b.q);
      if (r.error === "not_enough_power") return fail(400, r.error, { need: r.need, have: r.have });
      if (r.error) return fail(r.error === "over" ? 409 : 400, r.error);
      if (!r.move.cached) await this.st.put("ss:" + sid, s);
      return ok(Object.assign(view(s), { move: r.move }));
    }
    return fail(400, "bad_action");
  }

  async prune(today) {
    const keep = addDays(today, -KEEP_DAYS), stale = [];
    for (const k of (await this.st.list({ prefix: "pz:" })).keys()) if (k.slice(3) < keep) stale.push(k);
    for (const k of (await this.st.list({ prefix: "rl:" })).keys()) if (!k.includes(":" + today + ":")) stale.push(k);
    for (const [k, v] of await this.st.list({ prefix: "ss:" })) if (!v || v.date < keep) stale.push(k);
    for (let i = 0; i < stale.length; i += 128) await this.st.delete(stale.slice(i, i + 128));
  }
}
