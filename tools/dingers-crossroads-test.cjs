// The crossroads: every answer to every one, now and when it comes back. No network or clock.
const assert = require("node:assert/strict");
const C = require("../wip/dingers/js/career.js"), S = require("../wip/dingers/js/sim.js"), X = C.X;
const make = (seed, i = 0) => C.newCareer({ seed, name: "River Vale", pos: ["C", "2B", "LF", "SS"][i % 4], style: "balanced", personality: ["quiet", "clown", "grinder", "showman"][i % 4], town: "Birch" }, Date.UTC(2026, 11, 17));
const copy = (c) => JSON.parse(JSON.stringify(c)), words = (o) => assert(!/undefined|NaN|\[object/.test(JSON.stringify(o)), JSON.stringify(o));

// one career parked in Double-A, one in the majors
const farm = make("cross-farm"), top = make("cross-top", 1);
C.autopilot(farm, (c) => c.level === "AA" && c.season.played >= 5 && C.next(c).k === "schedule", { max: 9000 });
C.autopilot(top, (c) => c.level === "MLB" && c.svc >= 1 && c.season.played >= 5 && C.next(c).k === "schedule", { max: 9000 });
assert.equal(X.ROADS.length, 15); let answers = 0, echoes = 0;
for (const e of X.ROADS) for (const [k] of e.choices(top, e.make(top, S.rng("q")).d)) for (const from of [farm, top]) for (let n = 0; n < 4; n++) {
  const c = copy(from); c.pending = []; c.scenes = []; c.offers = []; delete c.cross; c.seed += "|" + n; X.open(c, e.id);
  const ev = c.pending[0]; assert.equal(ev.choices.length, 3); words(ev); words(X.intro(c, ev)); assert.equal(X.intro(c, ev).at.length, X.intro(c, ev).cards.length);
  // the swing is never touched: contact, power, eye and speed read the same before and after
  const swing = JSON.stringify([c.r.con, c.r.pow, c.r.eye]);
  C.resolve(c, ev.id, k); assert.equal(c.pending.length, 0); words(X.after(ev, k, c)); assert.equal(X.after(ev, k, c).cards.length, 1); answers++;
  assert.equal(JSON.stringify([c.r.con, c.r.pow, c.r.eye]), swing, e.id); assert(c.cash >= 0 && c.fans >= 0 && c.fans <= 100);
  assert.deepEqual(X.share(copy(c), 1000, "Appearance fee"), 0);
  // it survives being saved, and it comes back
  const d = C.migrate(copy(c)); assert.equal(d.cross.due.length, 1);
  d.level = "MLB"; d.n += 30; d.year += 6; d.season.played = 4; if (d.cross.cut) d.cross.cut.paid = 1; d.pending = []; d.scenes = [];
  assert.equal(X.afterGame(d, {}, fake(d)), true, e.id + ":" + k); assert.equal(d.scenes.length, 1); words(d.scenes); assert.equal(d.cross.due.length, 0); echoes++;
}
// moved since: the people you left behind get in touch, instead of turning up in a room they aren't in. Still there: they walk in
let afar = 0;
for (const id in X.away) for (const k in X.away[id]) {
  const e = X.ROADS.find((x) => x.id === id), base = copy(top); assert(e.later[k], id + "/" + k);
  for (const ok of [true, false]) for (const v of [0.05, 0.95]) { const [at, card] = X.away[id][k](base, fake(base), { ...e.make(base, S.rng("m")).d, ok }, () => v, 3); assert(at.length >= 3 && card.length === 3); words(card); assert(!/leans on the rail|closes the door|next to you\./.test(card[2]), card[2]); afar++; }
  for (const gone of [false, true]) { let used = 0; const c = copy(top), was = X.away[id][k]; c.cross = { done: {}, due: [] }; c.pending = []; c.scenes = []; c.offers = []; X.open(c, id); C.resolve(c, "x-" + id, k); if (gone) c.club = c.club === "SEA" ? "MIA" : "SEA";
    c.n += 30; c.year += 6; c.season.played = 4; c.pending = []; c.scenes = []; X.away[id][k] = (...a) => { used = 1; return was(...a); }; assert(X.afterGame(c, {}, fake(c))); X.away[id][k] = was; assert.equal(!!used, gone, id + "/" + k); }
}
function fake(c) { const H = { nm: c.p.name, team: "x", news: (t) => words(t) }; for (const k of ["fans", "chem", "trust", "form", "bump", "cash", "flag", "trophy", "rep", "lead", "rel", "memory", "post"]) H[k] = (...a) => a.forEach((v) => assert(v === undefined || typeof v !== "number" || Number.isFinite(v))); return H; }

// the futures deal takes its share of big league pay only, and only if you signed
{ const c = copy(top), L = require("../wip/dingers/js/career-life.js"); c.level = "MLB"; c.cash = 0; c.cross = { done: {}, due: [] }; L.pay(c, 1000, "Majors salary after taxes"); assert.equal(c.cash, 1000);
  c.cross = { done: {}, due: [], cut: { pct: 0.1, paid: 0 } }; L.pay(c, 1000, "Majors salary after taxes"); assert.equal(c.cash, 1900); assert.equal(c.cross.cut.paid, 100);
  L.pay(c, -500, "New glove"); assert.equal(c.cash, 1400); c.level = "AA"; L.pay(c, 100, "Double-A salary after taxes"); assert.equal(c.cash, 1500); }

// whole careers: one a season at most, never in college or October, never the same one twice, and a save from before still opens
let seen = 0;
for (let i = 0; i < 6; i++) {
  const c = make("cross-life-" + i, i), roll = S.rng("x" + i), years = new Map(), ids = new Set();
  C.autopilot(c, (car) => { const nx = C.next(car); if (nx.k === "choice" && nx.ev.cross) { seen++; assert(!ids.has(nx.ev.id)); ids.add(nx.ev.id); assert(!years.has(car.year)); years.set(car.year, 1); assert(car.level !== "COL"); const ch = nx.ev.choices; ch.unshift(...ch.splice(Math.floor(roll() * 3), 1)); } return false; }, { retireAt: 36, max: 12000 });
  assert.equal(c.stage, "retired"); assert(ids.size >= 4, "a career met only " + ids.size);
}
// nobody in a crossroads shares a surname with someone you already know
for (const e of X.ROADS) for (let i = 0; i < 40; i++) {
  const d = e.make(top, S.rng(e.id + i)).d, sur = (n) => n.split(" ").pop(), known = [top.crew.mgr, top.crew.mate, top.crew.coach, ...Object.values(top.people).map((p) => p.name)].filter(Boolean).map(sur);
  for (const n of [d.who, d.next].filter(Boolean)) assert(!known.includes(sur(n)), e.id + ": " + n);
  if (d.next) assert.notEqual(sur(d.who), sur(d.next));
}
const old = copy(farm); delete old.cross; const m = C.migrate(old); assert(m); C.autopilot(m, (c) => c.year > old.year, { max: 3000 });
console.log(`Crossroads: ${answers} answers and ${echoes} returns sound, ${afar} from afar, ${seen} met in 6 careers`);
