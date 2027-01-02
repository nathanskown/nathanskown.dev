// Round 46: a big out is enjoyed by the people who made it, October and milestones have their own place, and old clubs and old friends are remembered by the numbers.
const assert = require("node:assert/strict");
const J = "../wip/dingers/js/";
global.location = { search: "" };
global.self = { DingersSim: require(J + "sim.js") };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world"]) require(J + f + ".js");
const SP = self.DingersStage.Stage.prototype, S = self.DingersSim;

/* 1. fielders */
{
  const HOME = [[52, 82], [26, 128], [-34, 126], [-58, 88], [-120, 260], [0, 310], [120, 260]];
  const man = (x, y) => ({ pos: [x, 0, -y], handsW: { L: [0, 4, 0], R: [0, 4, 0] }, q: null, place(w, yaw) { this.pos = w; this.yaw = yaw; }, pose(q) { this.q = q; }, local: (w) => w, W: (w) => w });
  const park = (o) => Object.assign(Object.create(SP), { time: 0, ab: { bh: "R", ph: "R", runners: [null, null, null] }, fielders: HOME.map(([x, y]) => man(x, y)), fieldHome: HOME, runners: [], pitcher: man(0, 60.5), catcher: man(0, -2.6), batter: man(-3, 0), dust() {}, shotState: { name: "orbit", t0: 0 }, ...o });
  const run = (bb, secs, o, reducedMotion) => {
    const s = park(o), seen = { met: 99, high: 0, far: 0 }; let t = 0, free = -1;
    for (let n = 0; n < secs * 60; n++) {
      t += 1 / 60; s.time = t; const end = Math.max(s.play?.end || 0, bb.dur / 1000) + .1, live = t < end; if (!live && free < 0) { free = t; s.shotState = { name: "glove", t0: t }; }
      s.fieldPlay(live ? { mode: "play", bb: { rb: [bb.dp ? 1 : 0, 0, 0], ra: [0, 0, 0], ...bb, u: Math.min(1, t * 1000 / bb.dur), playTime: t }, reducedMotion } : { mode: "result", bb: null, outs: 1, reducedMotion }, 1 / 60, 0);
      const p = s.play; if (!live && p?.big) { const a = s.actor(p.star), b = s.actor(p.pal); seen.met = Math.min(seen.met, Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2])); seen.high = Math.max(seen.high, a.q.gHand[1], a.q.tHand[1]); }
      for (const m of [...s.fielders, s.pitcher, s.catcher]) if (m.q) for (const k of ["gHand", "tHand", "pelvis"]) for (const v of m.q[k]) assert(Number.isFinite(v));
    }
    for (let i = 0; i < 7; i++) seen.far = Math.max(seen.far, Math.hypot(s.fielders[i].pos[0] - HOME[i][0], -s.fielders[i].pos[2] - HOME[i][1])); return { s, seen };
  };
  const wall = S.wall(0), deep = (d) => ({ u: 0, bk: "OUT", out: true, h: 80, dur: 1950, from: {}, to: { x: 0, y: d, z: 0 } }), dp = { u: 0, bk: "DP", out: true, dp: true, ground: true, h: 0, dur: 900, from: {}, to: { x: -30, y: 120, z: 0 } };
  const two = run(dp, 22); assert.equal(two.s.play.big, "dp"); assert.equal(two.s.play.star, two.s.play.cover[2], "the man who turned it"); assert(two.seen.met < 4.2, "a teammate comes over"); assert(two.seen.met > 2, "and not into him"); assert(two.seen.high > 4.8); assert(two.seen.far < 1.5, "everybody is back in place afterwards");
  const caught = run(deep(wall - 4), 34); assert.equal(caught.s.play.big, "wall"); assert(caught.seen.high > 5.4, "he shows them the glove"); assert(caught.seen.far < 1.5);
  assert.equal(run(deep(wall - 70), 4).s.play.big, "", "an ordinary fly ball is ordinary"); assert.equal(run({ ...dp, bk: "OUT", dp: false }, 4).s.play.big, "");
  const calm = run(dp, 6, {}, true); assert(calm.seen.met > 8, "reduced motion: nobody runs over"); assert(!run({ ...deep(wall + 30), bk: "HR", out: false, hr: true, reach: true }, 4).s.play.big, "nobody celebrates a homer against them");
  // the camera goes to him after a double play, once
  const v = Object.assign(Object.create(SP), { time: 9, mood: {}, cam: { eye: [0, 8, 18], at: [0, 4, -60], fov: 30 }, play: { big: "dp", cover: [-1, 0, 2, 3, 8] } }); v.shot("orbit", { a0: 1 }); assert.deepEqual([v.shotState.name, v.shotState.glove], ["glove", 2]); v.shot("orbit", { a0: 1 }); assert.equal(v.shotState.name, "orbit");
}
console.log("Double plays and wall catches passed");

/* 2. October and milestones on the stats screen */
global.DingersTeams = self.DingersTeams;
const C = require(J + "career.js"), VO = require(J + "career-voices.js"), TI = require(J + "career-ties.js");
const big = C.newCareer({ seed: "creative", pos: "CF", name: "Casey Rivers" }, Date.UTC(2026, 11, 17)); C.autopilot(big, (x) => x.level === "MLB" && x.stage === "mlb" && x.season.played > 12, { club: "SEA", max: 14000 });
const copy = () => JSON.parse(JSON.stringify(big)), line = (o) => ({ g: 5, pa: 20, ab: 18, h: 6, d: 1, t: 0, hr: 1, rbi: 3, r: 2, bb: 2, k: 4, sb: 0, ...o });
{
  // the real panel, with just enough of the page around it
  Object.assign(self, { DingersCareer: C, DingersCareerLife: require(J + "career-life.js"), DingersCareerWorld: require(J + "career-world.js"), DingersCareerStory: require(J + "career-story.js"), DingersCareerAims: require(J + "career-aims.js"), DingersCareerRooms: {}, DingersApp: { teams: self.DingersTeams, esc: (x) => String(x).replace(/[&<>"]/g, "_") } });
  require(J + "career-rooms.js"); require(J + "career-panes.js"); const P = self.DingersCareerPanes, show = (c, v) => P.stats(c, { sub: { stats: v } }), part = (h, a, b) => h.slice(h.indexOf(a), h.indexOf(b) < 0 ? undefined : h.indexOf(b));
  const c = copy(); c.seasons.at(-1).post = undefined; c.postStats = line({ g: 9, pa: 40, h: 11 }); c.seasons.at(-1).post = line({ g: 4, h: 5 }); c.season.postLine = line({ g: 5, h: 6 });
  let h = show(c, "career"); const oct = part(h, "crOct", "crMiles"); assert.match(oct, new RegExp(`${c.seasons.at(-1).year}[\\s\\S]*${c.season.year}[\\s\\S]*All`)); assert.match(oct, /regular season, .* in October/); assert.match(oct, /only 40 plate appearances/);
  const se = show(c, "season"); assert.match(se, /October \d{4} <small>not in the totals above/);
  c.mlb = line({ g: 200, h: 243, hr: 24 }); h = part(show(c, "career"), "crMiles"); assert.match(h, /<b>7 to go<\/b> to 250 big league hits/); assert.match(h, /<b>1 to go<\/b> to 25 big league homers/); assert.match(h, /First professional hit/);
  assert(!/to go/.test(part(show({ ...c, stage: "retired" }, "career"), "crMiles")), "a finished career has no next number");
  // nobody's October is made up, and an older save with none of this still opens
  const o = copy(); delete o.postStats; delete o.book; delete o.season.postLine; for (const s of o.seasons) delete s.post; const old = show(o, "career"); assert(!/crOct/.test(old)); assert(!/NaN|undefined/.test(old + show(o, "season") + se + h));
}

/* 3. what people say */
{
  const g = (o) => ({ h: 1, ab: 4, hr: 0, rbi: 0, k: 0, bb: 0, d: 0, t: 0, lv: "MLB", opp: "BOS", ...o }), c = copy(); c.recalls = {}; c.mlb = { ...c.mlb, h: 20, hr: 2 };
  c.stints = { "2031 · SEA · MLB": line({ g: 60, h: 55, hr: 7 }), "2031 · SEA · AAA": line({ g: 90, h: 99, hr: 20 }) }; c.club = "HOU"; c.season.games = [g(), g({ opp: "SEA", h: 2 })];
  const f = VO.facts(c, false); assert.equal(f[0], "oldclub"); assert.deepEqual([f[1].old, f[1].og, f[1].oh, f[1].ohr, f[1].th], ["Mariners", 60, 55, 7, 2], "big league games there only");
  c.club = "SEA"; assert.notEqual((VO.facts(c, false) || [])[0], "oldclub", "it has to be an old club"); c.club = "HOU"; c.recalls = { oldclub: c.n - 3 }; assert.notEqual((VO.facts(c, false) || [])[0], "oldclub", "not every game of the series");
  c.season.games = [g(), g({ hr: 1 })]; c.recalls = {}; c.mlb.hr = 48; assert.deepEqual([VO.facts(c, false)[0], VO.facts(c, false)[1].left, VO.facts(c, false)[1].what], ["near", 2, "homers"]); c.mlb.hr = 46; assert.notEqual((VO.facts(c, false) || [])[0], "near"); c.mlb.hr = 48; c.season.games[1].hr = 0; assert.notEqual((VO.facts(c, false) || [])[0], "near", "only on a night it moved");
  assert.equal(C.level, undefined); const o = copy(); delete o.stints; delete o.recalls; o.season.games = [g(), g()]; VO.facts(o, false); // an old save with neither
  // an old friend in the other dugout talks about a day you were both there for, or the general thing
  const d = copy(); d.book.push({ id: "slam", y: d.year, level: "MLB", team: "Boston Red Sox" }); d.club = "HOU"; d.crewInfo = { name: "Astros" }; const game1 = { key: "k", arms: [], opp: { id: "BOS", club: "BOS", mlb: true, full: "Boston Red Sox" } }, team = C.teamFor({ club: "BOS" }, "MLB").name;
  const words = { mgr: 0, coach: 0, mate: 0 }; for (const role of Object.keys(words)) { d.folk = [{ name: "Milo Kirkland", role, y: d.year, lv: "MLB", team, club: "BOS", bond: 1, met: 1 }]; d.recalls = {}; assert.match(TI.acrossLine(d, game1), /Milo Kirkland.*first grand slam, in \d{4}\.$/); const h = TI.greet(d, game1, { line: { h: 2, ab: 4, hr: 1 }, post: false }); assert(/first grand slam/i.test(h.t) && /2 for 4, 1 homer/.test(h.t) && !/\{|undefined/.test(h.t), h.t); }
  d.book = d.book.filter((m) => m.id !== "slam" && m.y !== d.year); assert.match(TI.acrossLine(d, game1), /other dugout tonight\.$/);
}
console.log("October, milestones and memories passed");
