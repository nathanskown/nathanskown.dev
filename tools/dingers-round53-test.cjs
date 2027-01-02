// Round 53: a shared memory wears the colours of the club it happened with, and its small line can be read on every club's card.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
globalThis.self = globalThis;
const js = path.join(__dirname, "../wip/dingers/js"), TM = (require(js + "/teams.js"), globalThis.DingersTeams), C = require(js + "/career.js");
const src = fs.readFileSync(js + "/career-panes.js", "utf8");
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); return src.slice(i, j); };
const clubFull = (id) => { const t = TM.byId[id]; return t ? `${t.city} ${t.name}`.trim() : id; };
const now = { mlb: true, club: "TEX" };
const { teamOf, inkOn } = new Function("C", "clubFull", "myTeam", cut("  function teamOf(", "  const teamName =") + "return { teamOf, inkOn };")(C, clubFull, () => now);

const car = C.newCareer({ name: "Casey Rivers", seed: "r53", pos: "SS", bats: "R", town: "Dover" }, Date.UTC(2027, 0, 2));
for (const club of C.CLUBS) {
  assert.deepEqual(teamOf(car, { level: "MLB", team: C.teamFor({ club }, "MLB").full }), { mlb: true, club }, club);
  for (const lv of ["AAA", "AA", "A+", "A"]) { const t = C.affiliate(club, lv); assert.equal(teamOf(car, { level: lv, team: t.full }).club, club, t.full); }
}
assert.equal(teamOf(car, { level: "MLB", team: "" }), now, "an old memory with no team keeps today's colours");

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lum = (v) => v.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const fillOf = (h) => { let c = hex(h); for (let k = 1; ratio(c, [255, 255, 255]) < 4.6 && k <= 20; k++) c = hex(h).map((x) => Math.round(x * (1 - k * 0.05))); return "#" + c.map((x) => x.toString(16).padStart(2, "0")).join(""); };
for (const t of [...Object.values(TM.byId), ...Object.values(C.COL)]) { const bg = fillOf(t.a), ink = inkOn(t.b, bg).match(/\d+/g).map(Number); assert.ok(ratio(ink, hex(bg).map((x) => x * 0.65)) >= 4.45, `${t.id} ${t.a} ${t.b}`); }
assert.match(fs.readFileSync(js + "/career-ui.js", "utf8"), /m\.title\.replace\(`\$\{m\.y\} · `, ""\)/, "the card list says each year once");
console.log("Round 53 passed");
