// Round 45: whose dugout it is, what the goal panel counts, and a Career that only looks back at what was saved.
const assert = require("node:assert/strict");
const J = "../wip/dingers/js/";
global.location = { search: "?debug" };
global.self = { DingersSim: require(J + "sim.js") };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world"]) require(J + f + ".js");
const S = self.DingersSim, SP = self.DingersStage.Stage.prototype;

/* 1. the road homer and the catch at the wall */
{
  const stage = (o) => Object.assign(Object.create(SP), { time: 10, excite: 0, venueStyle: "", visiting: false, r: { post: {} }, ...o }), ab = (o) => ({ bi: 1, top: false, inning: "B3", us: 1, them: 1, ...o });
  for (const [visiting, top, guest] of [[false, false, false], [true, false, true], [false, true, true], [true, true, false]]) assert.equal(stage({ visiting, ab: ab({ top }) }).guestsUp(), guest, "the club at bat and the park decide the dugout");
  const feel = (s, bb) => { s.ab = ab(); s.crowdMood({ mode: "play", bb, attendance: 1 }); s.time += .8; s.crowdMood({ mode: "play", bb, attendance: 1 }); return { ...s.mood }; };
  const out = (feet) => ({ u: 1, bk: "OUT", out: true, runs: 0, to: { x: 0, y: feet } }), fence = S.wall(0);
  const deep = feel(stage({ visiting: true }), out(fence - 60)), wall = feel(stage({ visiting: true }), out(fence - 4)), robbed = feel(stage(), out(fence - 4));
  assert(wall.wall && !deep.wall && wall.size > deep.size, "a catch at the fence is a bigger thing than a deep fly");
  assert(wall.good && wall.sad === 0, "on the road the home seats love it"); assert(!robbed.good && robbed.sad > .8, "at home it hurts");
  assert(!feel(stage({ visiting: true }), { ...out(fence - 4), ground: true }).wall, "only a ball caught in the air");
  // he comes round the corner of the dugout a while after he touched the plate: his bench is still up, the seats still down
  const s = stage({ visiting: true }); const hr = { u: 1, bk: "HR", reach: true, hr: true, runs: 1, to: { x: 40, y: 400 } }; feel(s, hr); s.time += 9; s.crowdMood({ mode: "result", attendance: 1 }); assert(s.mood.visit < .1);
  s.shotState = { name: "follow", t0: s.time - 6, bench: 5 }; s.crowdMood({ mode: "result", attendance: 1 }); assert(s.mood.visit > .8 && s.mood.sad > .6 && s.excite < .1);
  const h = stage(); feel(h, hr); h.time += 9; h.shotState = { name: "follow", t0: h.time - 6, bench: 5 }; h.crowdMood({ mode: "result", attendance: 1 }); assert.equal(h.mood.visit, 0, "nobody from the other club cheers your homer at home");

  // the shot after a wall catch goes to the seats, then the glove. Any other out is left as the game asked
  const view = (o) => stage({ cam: { eye: [0, 8, 18], at: [0, 4, -60], fov: 30 }, fielders: [], seatFans() {}, parkTier: 0, play: { who: 5 }, ...o });
  const w = view({ mood: { wall: true } }); w.shot("orbit", { a0: 1 }); assert.deepEqual([w.shotState.name, w.shotState.glove], ["fans", 5]);
  const farm = view({ mood: { wall: true }, parkTier: 1 }); farm.shot("fans", { v: 0, sad: 1 }); assert.equal(farm.shotState.name, "glove", "a small park has no bowl to cut to");
  const plain = view({ mood: { wall: false } }); plain.shot("orbit", { a0: 1 }); assert.equal(plain.shotState.name, "orbit"); assert.equal(plain.shotState.glove, undefined);

  // the pregame look from the dugout: first-base side at home, third-base side on the road, and a working picture both times
  const look = (visiting) => { const v = view({ visiting, ab: ab(), view: { x: 0, y: 0, w: 390, h: 600 }, cv: { clientWidth: 390, clientHeight: 600 }, batter: { pos: [0, 0, 0] }, pitcher: { pos: [0, 0, -60] } }); v.shotState = { name: "opener", t0: v.time - 1, beats: [{ cam: "dugout", d: 4, v: 0 }] }; v.direct(.016, { mode: "play" }); return v.cam; };
  const a = look(false), b = look(true); assert(a.eye[0] > 80 && a.at[0] > 0, "at home the camera is behind your own bench"); assert(Math.abs(a.eye[0] + b.eye[0]) < 1e-6 && Math.abs(a.eye[2] - b.eye[2]) < 1e-6 && Math.abs(a.at[0] + b.at[0]) < 1e-6);
}
console.log("Road, home and wall checks passed");

const C = require(J + "career.js"), L = require(J + "career-life.js"), VO = require(J + "career-voices.js"), TI = require(J + "career-ties.js"), AI = require(J + "career-aims.js");
const big = C.newCareer({ seed: "creative", pos: "CF", name: "Casey Rivers" }, Date.UTC(2026, 11, 17)); C.autopilot(big, (x) => x.level === "MLB" && x.stage === "mlb" && x.season.played > 12, { club: "SEA", max: 14000 });
assert.equal(big.level, "MLB"); const copy = () => JSON.parse(JSON.stringify(big)), game = (o) => ({ h: 1, ab: 4, hr: 0, rbi: 0, k: 0, bb: 0, d: 0, t: 0, lv: "MLB", opp: "BOS", ...o });

/* 2. the goal panel */
{
  const c = copy(); delete c.aim; delete c.focusGoal;
  c.season.games = [game({ h: 2 }), game({ h: 3, post: true }), game({ h: 0, lv: "AAA" }), game({ h: 1, post: true })];
  assert.deepEqual(AI.lately(AI.form(c)), ["2 for 4", "in your last featured game in the majors, regular season."]); assert.deepEqual(AI.lately(AI.form(c, true)), ["4 for 8", "in your last 2 postseason games this October."]);
  const x = AI.trail(c, C); assert.equal(x.form.h, 2); assert.equal(x.post.h, 4); assert.equal(x.v, c.mlb.h, "October isn't in the total"); assert.match(x.scope, /Lifetime.*regular season/);
  // walks and no at-bats; and a save that never kept walks doesn't get a number
  c.season.games = [game({ h: 0, ab: 0, bb: 4 })]; assert.equal(AI.lately(AI.form(c))[0], "No official at-bats, 4 walks"); c.season.games = [{ h: 0, ab: 0, lv: "MLB" }]; assert.equal(AI.form(c).bb, null); assert.equal(AI.lately(AI.form(c))[0], "No official at-bats");
  // the morning after a promotion: nothing here yet, and nothing borrowed from the last stop
  c.season.games = [game({ h: 4, lv: "AAA" })]; c.season.byLevel = { AAA: { g: 60, h: 80 }, MLB: { g: 2, h: 1 } }; const up = AI.trail(c, C); assert.equal(up.form, null); assert.match(up.moved, /No featured games in the majors yet/); assert.deepEqual(up.lines, [], "two games aren't a rate");
  // the rate is this season's, at this level, and the sentence shows its work
  c.season.byLevel.MLB = { g: 20, h: 30 }; c.mlb.h = 1470; assert.match(AI.trail(c, C).lines[0], /about 20 more games at this season’s rate in the majors: 30 hits in 20 games/);
  // a pinned goal: lifetime here, since you pinned it there, both said out loud. With and without the starting point
  c.career.h = 1240; c.focusGoal = { k: "h", start: 1210, n: 1250 }; let p = AI.trail(c, C); assert.deepEqual([p.v, p.left], [1240, 10]); assert.match(p.since, /starts at 1,210, so it reads 30 of 40/); delete c.focusGoal.start; assert.match(AI.trail(c, C).since, /starts at 1,225, so it reads 15 of 25/);
  delete c.focusGoal;
  // awards, titles, the C: a step from the rules, and not a word about hits or what will be handed over
  for (const k of ["captain", "best", "ring", "jersey"]) { c.aim = { k, n: k === "jersey" ? 8 : k === "ring" ? (c.titles || 0) + 1 : 1, y: c.year }; const t = AI.trail(c, C); assert(t.step && t.step[0] && t.step[1], k); assert.equal(t.k, null); assert.deepEqual([t.best, t.lines], [[], []], k); assert(!/\bhits?\b|will (win|be|earn|get)|guarantee|promise|undefined|NaN/i.test(t.step.join(" ")), t.step.join(" ")); }
  c.aim = { k: "captain", n: 1, y: c.year }; const lead = Math.floor(L.dev(c, "lead")), st = AI.trail(c, C).step; if (lead < 72) assert.match(st[0], new RegExp(`Leadership is at ${lead}\\. The clubhouse looks for 72`)); assert.match(st[1], /of 3/);
  assert.equal(AI.trail({ ...c, stage: "retired" }, C), null, "a finished career isn't chasing anything");
  // reading it never writes to the save
  const o = copy(), was = JSON.stringify(o); for (const k of Object.keys(AI.AIMS)) { o.aim = { k, n: 5000, y: o.year }; AI.trail(o, C); } o.aim = big.aim; assert.equal(JSON.stringify(JSON.parse(JSON.stringify(o))), was);
}
console.log("Goal panel checks passed");

/* 3. looking back */
{
  const c = copy(); c.season.games = [game({ hr: 1 }), game({ hr: 1 })]; const old = { gameId: c.n - 1, opp: "Boston", level: "MLB", year: c.year }, sim = { simulated: true, opp: "Boston", level: "MLB", year: c.year };
  c.boxLog = [old]; assert.equal(VO.facts(c)[0], "row", "nothing was played in between"); c.boxLog = [sim, old]; assert.equal(VO.facts(c)[0], "again"); assert.equal(VO.facts(c)[1].wopp, "Boston");
  c.boxLog = [{ ...old, year: c.year - 1 }]; assert.equal(VO.facts(c)[0], "again"); delete c.boxLog; const f = VO.facts(c); assert.equal(f[0], "again", "no log, no claim"); assert.equal(f[1].wopp, undefined);
  // without a log the lines that name the opponent are never used, and nothing is left blank
  for (let n = 0; n < 40; n++) { const d = copy(); d.season.games = [game({ hr: 1 }), game({ hr: 1 })]; delete d.boxLog; d.n = 900 + n; d.feed = []; d.recalls = {}; d.vox = []; VO.recall(d, { post: false }, L.post); for (const q of d.feed) assert(!/\{|undefined/.test(q.t), q.t); }
  for (const [k, list] of Object.entries(VO.T)) if (["again", "bounce", "rematch", "hot", "cold", "power", "streak"].includes(k)) for (const [, t] of list) assert(!/back.to.back|consecutive|in a row|last night|yesterday|straight games/i.test(t), `${k}: ${t}`);

  // a reunion tells something from the year and the club you shared, or nothing
  const d = copy(), m = d.book.find((x) => x.id === "debut") || (d.book.push({ id: "debut", y: d.year, level: "MLB", team: "Seattle Mariners" }), d.book.at(-1)), who = { name: "Milo Kirkland", role: "coach", y: m.y, lv: m.level, team: m.team.split(" ").at(-1), club: "SEA", bond: 2, met: 1 };
  assert.deepEqual(TI.shared(d, who), { id: "debut", y: m.y, w: "the big league debut" }); assert.equal(TI.shared(d, { ...who, y: m.y - 3 }), null, "they weren't there that year"); assert.equal(TI.shared(d, { ...who, team: "Rainiers" }), null, "or at that club");
  let told = 0; for (let i = 0; i < 60; i++) { const e = copy(); e.book = d.book; e.seed = "r" + i; e.year = m.y + 3; e.folk = [{ ...who }]; e.crew = { mgr: "A B", coach: "C D", mate: "E F" }; const r = TI.reunion(e); if (r && r.text.includes(`the big league debut, in ${m.y}`)) { told++; assert(!/undefined|\{/.test(r.text)); } } assert(told > 10);
}
console.log("Callback checks passed");
