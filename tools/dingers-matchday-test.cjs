// Three Innings' matchup board, due-up line and Player of the Game card (js/matchday.js): every name on them comes from the real rosters.
const assert = require("assert"), P = "../wip/dingers/js/", S = require(P + "sim.js"), I = require(P + "innings.js"), CH = require(P + "clubhouse.js"), MD = require(P + "matchday.js");
let n = 0;
for (let i = 0; i < 200; i++) {
  const sc = I.setup("board-" + i + "@" + S.parks.PARKS[i % S.parks.PARKS.length].id), clubs = ["BOS", "CHC", "SEA", "ATH", "KC"], opp = clubs[i % 5], met = i % 4 ? { w: i % 3, l: (i + 1) % 3 } : null;
  const T = CH.scout(opp, sc, met), mine = CH.ours("NYM", sc.lineup), arm = CH.ourArm("NYM", sc.arm), was = JSON.stringify(sc);
  const h = MD.versus({ me: { id: "NYM", name: "Mets", color: "#002D72" }, opp: { id: opp, name: "Them & Co <b>", color: "red;}" }, scout: T, mine, arm, sc, bat: i % 2 === 0 });
  for (const p of T.lineup.concat(mine)) assert(h.includes(MD.surname(p.name)), p.name);
  assert(h.includes(MD.surname(T.starter.name)) && h.includes(`to ${sc.starter.velo + 1} mph`));
  assert.strictEqual(h.includes("You throw as"), i % 2 === 1); assert.strictEqual(h.includes("First time you've met."), !met || !(met.w + met.l));
  if (met && met.w + met.l) assert(h.includes(met.w > met.l ? "You lead" : met.w < met.l ? "They lead" : "even"));
  assert(h.includes("Them &amp; Co &lt;b&gt;") && !h.includes("red;") && !/undefined|null|NaN/.test(h)); // names are escaped and a bad colour never reaches the page
  assert.strictEqual(JSON.stringify(sc), was);
  const d = MD.dueUp(mine, i % 9); for (const k of [0, 1, 2]) assert(d.includes(MD.surname(mine[(i + k) % 9].name))); n++;
}
assert.strictEqual(MD.dueUp([], 0), ""); assert.strictEqual(MD.starCard(null, {}), "");
const c = MD.starCard({ name: "Zane <i>", role: "bat", line: "2 for 3, a homer, 2 RBI, 1 walk, extra", why: "On base all night." }, { name: "Mets", color: "#002D72", second: "#FF5910" });
assert(c.includes("Zane &lt;i&gt;") && (c.match(/<li>/g) || []).length === 4 && c.includes("At the plate"));
console.log(n + " matchup boards right");
