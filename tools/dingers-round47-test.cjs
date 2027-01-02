// Round 47: the bench fits under its own roof, the strike zone leaves with the picture, and one homer is never "1 homers".
const assert = require("node:assert/strict"), fs = require("node:fs");
const J = "../wip/dingers/js/", src = (f) => fs.readFileSync(require.resolve(J + f), "utf8");

/* 1. a reserve on his feet, arms and hop included, stays under the dugout roof */
{
  const W = src("world.js"), F = src("crowd.js"), num = (re, s) => { const m = s.match(re); assert(m, String(re)); return m.slice(1).map(Number); };
  const [step] = num(/const BENCH_STEP = ([\d.]+)/, W), [lo, more] = num(/kid=mate\?([\d.]+)\+([\d.]+)\*h6/, F), [hop] = num(/if\(mate\) hop\*=([\d.]+)/, F), [lip] = num(/dugArc\(a0, a1, 104\.75, 104\.75, ([\d.]+), [\d.]+, null, trim\)/, W);
  assert(W.includes("55 + Math.cos(a) * R, -BENCH_STEP)"), "they stand a step down");
  const headTop = 4.89 + 0.62, tallest = (headTop + 0.34 * hop) * (lo + more) - step; // head centre on his feet, and the cap above it
  assert(tallest < lip, `cap at ${tallest.toFixed(2)}, roof edge at ${lip}`); assert(tallest > 3.25 + 0.5, "and still looks out over the rail");
}

/* 2. the zone box is cut, not faded, when the camera leaves the plate */
{
  const css = fs.readFileSync(require.resolve("../wip/dingers/css/dingers.css"), "utf8");
  assert(css.indexOf(".dg-zone.is-cut") > css.indexOf(".dg-zone.is-on"), "the cut wins"); assert.match(css, /\.dg-zone\.is-cut \{ opacity: 0; transition: none; \}/); assert.match(src("app.js"), /classList\.toggle\("is-cut"/);
}

/* 2b. on a phone held sideways the call on a hit stays off the score bar */
assert.match(src("app.js"), /const low = following && !cur\?\.rep && innerWidth > innerHeight && innerHeight <= 520/); assert.match(src("app.js"), /low \? 1 : following \? \.045/);

/* 3. one of anything */
{
  global.location = { search: "" }; global.self = globalThis; self.DingersSim = require(J + "sim.js"); require(J + "teams.js"); const C = require(J + "career.js"), L = require(J + "career-life.js");
  Object.assign(self, { DingersCareer: C, DingersCareerLife: L, DingersCareerWorld: require(J + "career-world.js"), DingersCareerStory: require(J + "career-story.js"), DingersCareerAims: require(J + "career-aims.js"), DingersApp: { teams: self.DingersTeams, esc: String } });
  require(J + "career-rooms.js"); require(J + "career-panes.js");
  const c = C.newCareer({ seed: "one", pos: "CF", name: "Casey Rivers" }, Date.UTC(2026, 11, 17)); C.autopilot(c, (x) => x.level === "MLB" && x.season.played > 3, { max: 14000 });
  Object.assign(c.mlb, { pa: 4, ab: 4, hr: 1, h: 1 }); const t = self.DingersCareerPanes.shareText(c, "card"); assert.match(t, / with 1 homer in the majors/); assert.doesNotMatch(t, /\b1 homers/);
  assert.doesNotMatch(src("app.js"), /\$\{(?:sum\.pts|pts|pendingInvite\.score)\} points|\$\{top\[p\.id\]\} runs/);
}
console.log("Round 47 passed");
