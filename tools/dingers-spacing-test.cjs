// Acts out real plays with the real defence (no drawing) and checks that no fielder runs or stands inside a runner,
// during the play or in the seconds after it. Also Career's RBI on a double play and the league's RBI race.
const assert = require("node:assert/strict"), path = require("node:path"), J = path.join(__dirname, "../wip/dingers/js/");
const S = require(J + "sim.js"), days = +process.argv[2] || 150, FPS = 60;
global.location = { search: "?debug" }; global.self = { DingersSim: S };
for (const f of ["engine", "heads", "teams", "animation", "baserunning"]) require(J + f + ".js");
const bc = require(J + "broadcast.js"); for (const f of ["fielding", "camera", "world", "field"]) require(J + f + ".js");
const body = self.__poses.Person.prototype, stage = Object.create(self.DingersStage.Stage.prototype);
const man = () => Object.assign(Object.create(body), { st: stage, look: {}, drawables: [], pos: [0, 0, 99], hide(v) { this.gone = !!v; }, place(p, y, m) { this.pos = p; this.yaw = y; this.mirror = m; },
  pose(q) { const W = (v) => [this.pos[0] + v[0], this.pos[1] + v[1], this.pos[2] + v[2]]; this.handsW = { L: W(q.gHand), R: W(q.tHand) }; this.held = { q, hL: q.gHand, hR: q.tHand, pos: this.pos, yaw: this.yaw, mirror: this.mirror, t: stage.time }; } });
Object.assign(stage, { time: 0, fielders: Array.from({ length: 7 }, man), pitcher: man(), catcher: man(), runners: [man(), man(), man()], batter: man(), dust() {}, surface: () => "dirt" });
const dt = 1 / FPS, bad = new Set(), notes = []; let plays = 0;
const look = (when) => {
  for (const [name, p] of [...stage.runners.map((p, i) => ["runner " + (i + 1), p]), ["batter", stage.batter]]) {
    if (p.gone || name !== "batter" && (!p.rs || p.rs.gone)) continue;
    stage.fielders.forEach((q, i) => { const d = Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]); if (d < 1.4 && !bad.has(plays)) { bad.add(plays); notes.push(`play ${plays} ${when}: ${name} and fielder ${i}, ${d.toFixed(2)} ft`); } });
  }
};
for (let d = 0; d < days; d++) {
  const day = new Date(Date.UTC(2027, 0, d + 1)).toISOString().slice(0, 10), sc = S.challenge(day), rng = S.rng(day + "x"); let gs = S.newState(sc), n = 0;
  while (!gs.over && ++n < 300) {
    const ab = S.nextAB(sc, gs); if (!ab) break;
    const o = S.play(sc, gs, ab, S.isStrike(ab.pitch) ? { action: "swing", dt: Math.round((rng() - .5) * 110), side: 0, under: 0, power: false, touch: false } : { action: "take" }), r = o.res; gs = o.gs;
    if (r.dist == null || r.kind === "F" || r.kind === "HR") continue;
    const ang = r.spray * (ab.bh === "R" ? 1 : -1), ground = r.la < 10, a = ang * Math.PI / 180; let dist = ground ? Math.min(r.dist, 150) : r.dist; if (ab.park) dist = Math.min(dist, S.parks.simWall(ab.park, ang) - 4);
    const bb = { u: 0, walkoff: !!r.walkoff, from: { x: 0, y: 55, z: 6 }, to: { x: dist * Math.sin(a), y: dist * Math.cos(a), z: 0 }, h: ground ? 0 : Math.min(140, dist * Math.tan(Math.min(r.la, 60) * Math.PI / 180) / 3.2), ground, hr: false, out: r.kind === "OUT" || r.kind === "DP", dp: r.kind === "DP", at: r.at || null,
      over: gs.outs >= 3, rb: (ab.runners || [0, 0, 0]).slice(), ra: (gs.runners || [0, 0, 0]).slice(), runs: r.runs || 0, reach: !!S.HIT[r.kind], bk: r.kind, dur: Math.max(900, Math.min(2600, dist * 5.2)) };
    bb.returnBall = bb.reach && !bb.walkoff; plays++;
    Object.assign(stage, { park: ab.park, ab, play: null, playKey: null, runKey: null, runPlan: null, resting: false, fieldHome: self.DingersField.Field.prototype.homes(ab), bRun: { age: 0, d: 0, ph: 0, vk: 0, yaw: null, dropped: true, at: null } });
    stage.batter.gone = false; stage.batter.pos = [-3, 0, 0];
    stage.fielders.forEach((p, i) => { const w = [stage.fieldHome[i][0], 0, -stage.fieldHome[i][1]]; p.place(w, Math.atan2(-w[0], -w[2]), false); p.fs = null; });
    stage.battery(ab); stage.placeRunners(bb.rb);
    const tl = bc.plan(bb, stage.planPlay(bb), false); let was = 0;
    for (let e = 0; e * 1000 <= tl.duration; e += dt) {
      stage.time += dt; bb.playTime = bc.frame(tl, e).time; bb.u = Math.min(1, e * 1000 / bb.dur); const step = bb.playTime - was; was = bb.playTime;
      stage.fieldPlay({ mode: "play", bb, ab }, dt, 0); if (stage.play) stage.heldBall(stage.play); stage.runPlay({ mode: "play", bb, ab }, dt);
      stage.bRun.age += step; if (stage.bRun.age > .32) stage.batterRun(bb, step, null); if (e > .3) look("in play");
    }
    for (let e = 0; e < 3.2; e += dt) { stage.time += dt; stage.fieldPlay({ mode: "result", ab, outs: gs.outs }, dt, 0); stage.runPlay({ mode: "result", ab }, dt); if (!stage.batter.gone) stage.batterRun(bb, dt, null); look("after it"); }
  }
}
assert(plays > days, `only ${plays} plays`); assert(bad.size <= plays * .01, `${bad.size} of ${plays} plays have players inside each other:\n` + notes.slice(0, 12).join("\n"));

const C = require(J + "career.js"), W = require(J + "career-world.js");
const pro = C.newCareer({ seed: "rbi", name: "River Vale", pos: "CF", style: "balanced", personality: "quiet", town: "Birch" }, Date.UTC(2026, 5, 1));
C.autopilot(pro, (x) => x.level === "MLB" && x.season.played >= 5 && C.next(x).k === "schedule", { max: 9000 });
for (const [kind, hit, runs, rbi] of [["DP", false, 1, 0], ["OUT", false, 1, 1], ["1B", true, 2, 2], ["HR", true, 3, 3]]) for (const ace of [false, true]) {
  const c = JSON.parse(JSON.stringify(pro)); Object.assign(c, { pending: [], scenes: [], offers: null }); c.game = C.startGame(c);
  const sc = Object.assign(C.moment(c, c.game), { ace }), pa = C.recordPA(c, sc, null, [{ ab: { pitch: { t: "FF", px: 0, pz: 2.5 } }, inp: { action: "swing" }, res: { kind, hit, runs, label: kind, banner: kind } }]);
  assert.equal(pa.line.rbi, rbi, `${kind} with ${runs} in`); assert.equal(c.game.mine, runs, "the run still counts");
}
const best = []; for (let k = 0; k < 120; k++) best.push(W.leaders("lead" + k, { year: 2027 + k % 12, level: "MLB", day: 162 }, "AL").rbi[0].rbi);
best.sort((a, b) => a - b); assert(best[0] >= 105 && best[119] <= 165, `league RBI leaders from ${best[0]} to ${best[119]}`);
const ui = require("node:fs").readFileSync(J + "career-ui.js", "utf8"); assert(/WHY_OUT\[o\.why\]/.test(ui) && ["mlb", "aaa", "minors"].every((k) => new RegExp("WHY_OUT = \\{[^}]*" + k + ": \"").test(ui)), "every release has a reason in words");
console.log(`Spacing: ${plays} plays, ${bad.size} too close. No RBI on a double play. RBI leaders ${best[0]} to ${best[119]}. All good`);
