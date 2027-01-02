// The creative pass: what the lens does after contact, planted feet, whose crowd it is, and a Career that only says what the save backs up.
const assert = require("node:assert/strict");
const J = "../wip/dingers/js/";
global.location = { search: "?debug" };
global.self = { DingersSim: require(J + "sim.js") };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world"]) require(J + f + ".js");
const S = self.DingersSim, M = self.DingersMotion, SP = self.DingersStage.Stage.prototype, near = (a, b, e = 1e-6) => assert(Math.abs(a - b) <= e, `${a} is not ${b}`);

/* 1. after contact */
{
  const B = self.DingersBroadcast, toss = { to: 5, rel: 4.2, arr: 5.4 }, play = (o) => ({ end: 7, throws: [{ to: 2, rel: 2.4, arr: 3.6 }, toss], ...o });
  const hit = (o) => ({ reach: true, runs: 0, rb: [0, 0, 0], ra: [1, 0, 0], to: { x: -90, y: 230, z: 0 }, h: 40, dur: 1400, ...o });
  for (const [bk, ra] of [["1B", [1, 0, 0]], ["2B", [0, 1, 0]], ["3B", [0, 0, 1]]]) for (const ground of [false, true]) {
    const p = B.plan(hit({ bk, ra, ground }), play(), false), at = (t) => B.frame(p, t);
    assert(p.hold > 0 && p.hold < .5, `${bk}: the ball is seen down before the cut`); assert.equal(p.relay, undefined, "a toss back to the mound never takes the picture from your own hit");
    assert.equal(at(p.land - .05).shot, null); assert.equal(at(p.land + .01).shot.name, "follow"); near(at(p.land + .01).shot.hold, p.hold);
    near(at(p.land + p.hold / 2).time, p.land + p.hold / 2); let was = -1; for (let t = 0; t < 9; t += .02) { const x = at(t).time; assert(x >= was, "the play never runs backwards"); was = x; }
  }
  assert.equal(B.plan(hit({ bk: "1B" }), play(), true).hold, 0, "the quick setting stays quick");
  assert.equal(B.plan(hit({ bk: "HR", hr: true, ra: [0, 0, 0], runs: 1 }), play({ throws: [] }), false).hold, 0);
  assert(B.plan(hit({ bk: "2B", ra: [0, 1, 0], sad: true }), play(), false).relay, "off your own pitcher, the walk back to the mound is the story");
  const fly = B.plan({ out: true, bk: "OUT", dur: 2600, runs: 0, rb: [0, 0, 0], ra: [0, 0, 0], to: { x: 0, y: 300 } }, play(), false); assert(fly.routine); assert.equal(B.frame(fly, fly.land + .5).shot, null, "a routine fly stays with the glove that caught it");
}

/* 2. the body: nothing that decides a pitch or a swing has moved, and feet stay where they're planted */
{
  assert.deepEqual(M.deliver(1, 0, { ph: "R", runners: [] }, 1, false), M.pitcherPose(1, 0));
  const rel = M.pitcherPose(1, 0); assert.deepEqual(rel.tHand, [-1.3, 5.9, 5.4], "the release point is the one the pitch starts from");
  for (let f = 0; f <= 1.0001; f += .05) { const q = M.pitcherPose(1, f); near(q.footL[0], .3); near(q.footL[1], 0); near(q.footL[2], 5.1); }
  let down = null; for (let v = 0; v <= 1.0001; v += .05) { const q = M.popPose(v); near(q.footL[2], 0, .02); if (q.footR[1] < .06) { down ||= q.footR; assert(Math.hypot(q.footR[0] - down[0], q.footR[2] - down[2]) < .4, "the back foot isn't dragged on the way up"); } }
}

/* 3. whose crowd it is */
{
  const stage = (o) => Object.assign(Object.create(SP), { time: 0, excite: 0, venueStyle: "", visiting: false, ...o });
  const bb = (o) => ({ u: 1, bk: "HR", reach: true, runs: 1, to: { x: 40, y: 400 }, ...o }), ab = (o) => ({ bi: 1, top: false, inning: "B3", us: 1, them: 1, ...o });
  const feel = (s, a, b, st = {}) => { s.ab = a; s.crowdMood({ mode: "play", bb: b, attendance: 1, ...st }); s.time += .8; const ex = s.crowdMood({ mode: "play", bb: b, attendance: 1, ...st }); return { ex, ...s.mood }; };
  const home = feel(stage(), ab(), bb()), road = feel(stage({ visiting: true }), ab(), bb());
  assert(home.good && home.ex > .8 && home.sad === 0, "a home homer lifts the home seats");
  assert(!road.good && road.ex < .1 && road.sad > .8 && road.visit > .8, "on the road the seats sink and your own few go up");
  const single = feel(stage(), ab(), bb({ bk: "1B", runs: 0 })), oct = feel(stage({ venueStyle: "october" }), ab(), bb({ bk: "1B", runs: 0 })), few = feel(stage(), ab(), bb({ bk: "1B", runs: 0 }), { attendance: .3 });
  assert(oct.size > single.size && single.size > few.size && home.size > single.size, "October is louder and a small crowd is smaller");
  const calm = stage(); calm.ab = ab(); calm.crowdMood({ mode: "play", bb: null, attendance: 1 }); assert.equal(calm.mood.on, false, "nothing stirs while a pitch is on its way");
  const still = stage(); still.ab = ab(); still.crowdMood({ mode: "play", bb: bb(), reducedMotion: true }); assert.equal(still.mood.on, false, "reduced motion stays still");
  const air = stage({ visiting: true, excite: .9 }); air.ab = ab(); assert(air.crowdMood({ mode: "play", bb: bb({ u: .6 }), attendance: 1 }) < .3, "a visitor's fly ball isn't cheered on its way out");
  const t = (tier, a) => stage({ parkTier: tier }).turnout(a);
  assert(t(1, .4) < .2 && t(1, .4) < t(2, .4) && t(4, 1.2) > t(4, .9) && t(4, 1.2) > 1); assert.equal(t(3, null), null);
}
console.log("Broadcast, body and crowd checks passed");

/* 4. people and posts */
const C = require(J + "career.js"), L = require(J + "career-life.js"), VO = require(J + "career-voices.js"), TI = require(J + "career-ties.js"), AI = require(J + "career-aims.js");
const fresh = (seed = "creative") => C.newCareer({ seed, pos: "CF", name: "Casey Rivers" }, Date.UTC(2026, 11, 17));
const big = fresh(); C.autopilot(big, (x) => x.level === "MLB" && x.stage === "mlb" && x.season.played > 2, { club: "SEA", max: 14000 });
const copy = () => JSON.parse(JSON.stringify(big));
assert.equal(big.level, "MLB");
{
  // where you knew them is where you left them
  const farm = {}; for (const lv of ["R", "A", "A+", "AA", "AAA"]) farm[C.affiliate("SEA", lv).name] = lv;
  assert(big.folk.length > 3); for (const f of big.folk) if (farm[f.team] && f.club === "SEA" && f.lv !== "COL") assert.equal(f.lv, farm[f.team], `${f.name} worked for the ${f.team}`);
  // traded: the people you left are in the other dugout when you play that club, and nobody else is
  const c = copy(); c.folk = []; const was = { ...c.crew }, team = c.crewInfo.name; c.club = "HOU"; C.setCrew(c);
  const old = c.folk.filter((f) => f.team === team); assert(old.length >= 2); for (const f of old) { assert.equal(f.club, "SEA", "filed under the club they work for, not the one you went to"); assert.equal(f.lv, "MLB"); }
  const g = (club) => ({ key: "k" + club, arms: [], opp: { id: club, club, mlb: true, full: club } });
  const who = TI.across(c, g("SEA")); assert(who && Object.values(was).includes(who.name)); assert.equal(TI.across(c, g("BOS")), null); assert.equal(TI.across({ ...c, year: c.year + 9 }, g("SEA")), null, "not ten years later");
  c.recalls = {}; const rc = { line: { h: 2, ab: 4, hr: 1, k: 0, bb: 0 }, post: false }, hi = TI.greet(c, g("SEA"), rc); assert(hi && /2 for 4, 1 homer/.test(hi.t) && !/\{/.test(hi.t)); c.recalls = {}; assert.equal(TI.greet(c, g("SEA"), rc), null, "once a season");
  // an arm from the minors: the real lifetime line, and only if there is one
  const d = copy(); d.folk = []; d.recalls = {}; const arm = { id: "fx", name: "Milo Kirkland", lv: "MLB", club: "BOS", pa: 9, ab: 8, h: 3, hr: 1, k: 2, bb: 1, y: d.year, n: d.n, st: "", log: [] }; d.foes = [arm];
  const G = (from) => ({ key: "z", arms: [{ name: arm.name, foe: "fx", from }], opp: { id: "BOS", club: "BOS", mlb: true } });
  assert.equal(TI.greet(d, G(undefined), rc), null); const p = TI.greet(d, G({ lv: "AA" }), rc); assert(/3 for 8, 1 homer/.test(p.t) && p.kind === "rival"); arm.pa = 2; arm.hi = null; d.recalls = {}; assert.equal(TI.greet(d, G({ lv: "AA" }), rc), null, "two meetings aren't a history");
}
{
  // numbers in a look back are the saved ones
  const c = copy(), game = (h, ab, hr = 0, k = 0, o = {}) => ({ h, ab, hr, k, d: 0, t: 0, bb: 0, rbi: 0, lv: "MLB", opp: "BOS", ...o }), set = (...g) => { c.season.games = g; return VO.facts(c, false); };
  assert.equal(set(game(1, 4)), null); assert.equal(set(game(2, 4), game(3, 4, 0, 0, { lv: "AAA" })), null, "levels are never mixed");
  let f = set(game(2, 4), game(2, 4), game(1, 3), game(2, 4), game(2, 4)); assert.equal(f[0], "hot"); assert.deepEqual([f[1].h, f[1].ab, f[1].g], [9, 19, 5]);
  assert.equal(set(game(0, 4, 0, 3), game(2, 4))[0], "bounce"); assert.equal(set(game(1, 4, 1), game(1, 4, 1))[0], "again"); assert.equal(set(game(0, 4), game(0, 3), game(1, 4), game(0, 4), game(0, 4))[0], "cold");
  assert.equal(set(game(3, 4, 0, 0, { post: true }), game(1, 4)), null, "October is kept apart");
  // four personalities, four different answers, no blanks left in any line
  const said = Object.values(VO.SAID); assert.equal(said.length, 4); for (const k of ["hot", "power", "bounce", "again", "cold"]) assert.equal(new Set(said.map((x) => x[k])).size, 4);
  const all = Object.values(VO.T).flat().map((x) => x[1]).concat(said.flatMap((x) => Object.values(x))); assert.equal(new Set(all).size, all.length, "no line is in there twice"); for (const t of all) assert(!/\b(his|her|he|she) (bat|swing|glove)\b/i.test(t), t);
  // the same subject isn't told twice on one night, and nobody posts twice
  const e = copy(); e.feed = []; e.n++; assert(L.post(e, { who: "@A", kind: "fan", t: "That homer hit my car." })); assert(!L.post(e, { who: "@B", kind: "fan", t: "My kid wants that home run ball back." })); assert(!L.post(e, { who: "@A", kind: "fan", t: "Also the hot dogs were good." }));
  assert(L.post(e, { who: "@B", kind: "fan", t: "The hot dogs were good." })); assert(L.post(e, { who: "@C", kind: "troll", t: "Nice homer, for a fluke.", act: [["like", "Like", ""]] }), "a post you can answer is never lost"); e.n++; assert(L.post(e, { who: "@B", kind: "fan", t: "Another night, another homer." }));
}
console.log("Career history and voices passed");

/* 5. the long road */
{
  const r = AI.trail(fresh("rook"), C); assert(r.fresh && r.left === 1 && /first/i.test(r.t) && r.best.length === 0);
  const c = copy(); delete c.focusGoal; delete c.aim; const x = AI.trail(c, C); assert.equal(x.v, c.mlb.h); assert.equal(x.left, x.n - c.mlb.h);
  c.aim = { k: "homers", n: 300, y: c.year }; const a = AI.trail(c, C); assert.equal(a.left, 300 - c.mlb.hr); assert.equal(a.k, "hr");
  c.focusGoal = { k: "rbi", n: (c.career.rbi || 0) + 5 }; assert.equal(AI.trail(c, C).left, 5, "the goal you pinned comes first");
  c.season.games = [{ h: 2, ab: 4, hr: 1, rbi: 2, lv: "MLB" }, { h: 9, ab: 9, lv: "AAA" }, { h: 1, ab: 3, lv: "MLB" }, { h: 4, ab: 4, lv: "MLB", post: true }]; const f = AI.form(c); assert.deepEqual([f.g, f.h, f.ab, f.hr], [2, 3, 7, 1]);
  // an old save with none of the newer fields still opens, and nothing is written to it
  const o = copy(); for (const k of ["pr", "aim", "focusGoal", "lvStats", "recalls", "folk", "foes"]) delete o[k]; o.seasons = [{ year: 2027 }]; o.season = { ...o.season, games: undefined }; const before = JSON.stringify(o); assert(AI.trail(o, C)); assert.equal(JSON.stringify(o), before); assert.equal(VO.recall(o, { post: false }, L.post), false);
}
console.log("Long goals passed");
