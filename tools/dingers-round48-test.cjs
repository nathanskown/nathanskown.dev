// Round 48: the home dugout welcome shows the hitter, and a replay keeps the ball in the picture from every angle.
const assert = require("node:assert/strict"), fs = require("node:fs"), J = "../wip/dingers/js/";
global.location = { search: "?debug" }; global.self = { DingersSim: require(J + "sim.js") };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world"]) require(J + f + ".js");
const SP = self.DingersStage.Stage.prototype, sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), unit = (a) => a.map((x) => x / Math.hypot(...a));
const view = (o) => Object.assign(Object.create(SP), { time: 10, excite: 0, venueStyle: "", visiting: false, r: { post: {} }, cam: { eye: [0, 8, 18], at: [0, 4, -60], fov: 30 }, fielders: [], seatFans() {}, parkTier: 0, view: { x: 0, y: 0, w: 390, h: 520 }, cv: { clientWidth: 390, clientHeight: 520 }, batter: { pos: [0, 0, 0] }, pitcher: { pos: [0, 0, -60] }, ab: { top: false, bh: "R" }, reserves: [{}, {}], ...o });

/* 1. after a homer the camera looks at the grass in front of his own bench, the same picture either side of the park */
{
  const look = (visiting) => { const v = view({ visiting, bRun: { exit: 70 } }); v.shotState = { name: "follow", t0: 4 }; v.direct(.016, { mode: "result" }); return v.cam; };
  const home = look(false), road = look(true);
  assert(home.at[0] > 80 && road.at[0] < -80, "first-base side at home, third-base side on the road");
  for (const k of ["eye", "at"]) { assert(Math.abs(home[k][0] + road[k][0]) < 1e-6); assert(Math.abs(home[k][2] - road[k][2]) < 1e-6); }
  assert(home.eye[0] < home.at[0] - 15, "from the infield looking in, never from behind a teammate's back");
}
/* 2. the crowd at home stays up until he gets there, then sits */
{
  const s = view({}); const at = (wait) => { Object.assign(s, { time: 30, excite: 0, ab: { bi: 1, top: false, inning: "B3", us: 1, them: 1 }, mood: null, shotState: null }); const bb = { u: 1, bk: "HR", reach: true, hr: true, runs: 1, to: { x: 40, y: 400 } }; s.crowdMood({ mode: "play", bb, attendance: 1 }); s.time += 9; s.shotState = { name: "follow", t0: s.time - 5 - wait, bench: 5 }; return s.crowdMood({ mode: "result", attendance: 1 }); };
  assert(at(1) > .8); assert(at(9) < .1);
}
/* 3. every replay angle: once the ball is away it is hardly ever out of the picture */
for (const replayView of ["side", "first", "third", "dugout", "high", "reverse"]) for (const to of [[-130, 390], [0, 420], [150, 380]]) {
  const v = view({}); v.shotState = { name: "replay", t0: v.time }; let off = 0, n = 0;
  for (let air = 340; air < 2100; air += 20) { // the same arc the homer draws: out to the seats and up and over
    const u = air / 2100, ball = [to[0] * u, 3 + 22 * u + 4 * 90 * u * (1 - u), -to[1] * u];
    v.time += .016; v.direct(.016, { mode: "play", replayView, since: air, ballW: ball, bb: { to: { x: to[0], y: to[1] }, u } });
    const c = v.cam, f = unit(sub(c.at, c.eye)), r = unit([-f[2], 0, f[0]]), up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], d = sub(ball, c.eye), z = dot(d, f), T = Math.tan(c.fov * Math.PI / 360);
    n++; if (z <= 0 || Math.abs(dot(d, up)) > z * T || Math.abs(dot(d, r)) > z * T * .75) off++;
  }
  assert(off / n < .12, `${replayView} to ${to}: ball out of the picture ${(off / n * 100).toFixed(0)}% of the way`);
}
/* 4. a lesson card never sits on top of the call it repeats */
assert.match(fs.readFileSync(require.resolve("../wip/dingers/css/dingers.css"), "utf8"), /#play:has\(#coach:not\(\[hidden\]\)\) #call \{visibility:hidden\}/);
console.log("Round 48 passed");
