/* Career numbers that are read out loud have to be the real ones: node tools/dingers-career-totals-test.cjs
   1. a career that ended in the minors gets its own film, not a list of zeros from the majors
   2. no promotion date while the review is on hold; a target that really does restart it instead
   3. promotion totals add up every season at the level, although the review itself discounts last year */
const assert = require("node:assert/strict"), P = "../wip/dingers/js/", fs = require("node:fs");
const C = require(P + "career.js"), NOW = Date.UTC(2026, 11, 1);
let n = 0; const ok = (name, f) => { f(); n++; console.log("ok  " + name); };
const make = (seed) => C.newCareer({ name: "Casey Rivers", seed, town: "Millbrook" }, NOW);
const until = (seed, stop) => { const c = make(seed); C.autopilot(c, stop, { max: 14000, retireAt: 38 }); return c; };
const text = (cards) => cards.map((x) => x.slice(1).join(" ")).join(" | ");

ok("college and pro ball in one year stay separate", () => {
  const c = make("two-college-years");
  c.level = "AAA";
  c.seasons = [4,3,21,101,123,109,102,91,108].map((h,i) => ({
    year: 2027 + Math.max(0,i-1), level: i < 2 ? "COL" : "AAA", stats:{h}
  }));
  c.career.h = 662;
  const t = C.tally(c);
  assert.equal(t.seasons,7);
  assert.equal(t.line.h,655);
  assert.equal(c.career.h,662);
  assert.match(text(C.filmEnd(c)),/7 professional seasons · 655 hits/);
});

ok("a minor league career ends on what it did", () => {
  let farm = 0, big = 0;
  for (let i = 0; i < 16; i++) {
    const c = until("wait" + i), t = C.tally(c), end = C.filmEnd(c), s = text(end); assert.equal(c.stage, "retired"); assert(end.length >= 1 && end.length <= 2); assert(!/undefined|NaN|null/.test(s), s);
    assert(!/(^|[ ·|])0 (hit|home|RBI|title|MLB|award)/.test(s), s);
    if (c.debut) { big++; assert.equal(t.line, c.mlb); assert(s.includes(`${c.svc} MLB season`), s); if (c.mlb.h) assert(s.includes(`${c.mlb.h.toLocaleString("en-US")} hit`), s); }
    else { farm++; const pro = c.seasons.filter(x => x.level !== "COL"); const hits = pro.reduce((sum,x) => sum+x.stats.h,0); assert.equal(t.line.h,hits); assert(!/MLB/.test(s), s); assert(s.includes(`Reached ${C.LV[C.topLevel(c)].name}`), s); assert(s.includes(`${hits.toLocaleString("en-US")} hit`), s); assert(s.includes(`${pro.length} professional season`), s); }
  }
  console.log(`    ${farm} ended in the minors, ${big} in the majors`); assert(farm && big);
  // the audit's case: 32 hits, 4 homers, 18 RBI
  const c = until("wait0", (x) => x.level === "AA" && x.season.played > 3); c.debut = false; c.career = Object.assign(C.blank(), { pa: 130, ab: 120, h: 32, hr: 4, rbi: 18 }); c.seasons = [{level:"AA",year:2030,stats:c.career,byLevel:{AA:c.career}}]; c.titles = 0; const s = text(C.filmEnd(c)); assert(/32 hits · 4 home runs · 18 RBI/.test(s), s);
  assert(!/car\.svc\+" MLB seasons"/.test(fs.readFileSync(__dirname + "/" + P + "career-ui.js", "utf8")));
});
ok("a review on hold gives a target, never a date", () => {
  const c = until("stall", (x) => x.level === "AA"); Object.assign(c, { trust: 0, rep: 0, lvLog: [], lvGames: 200, ready: null }); c.flags.bounce = null; c.lvObj.forEach((o) => { o.done = false; });
  const at = (h, ab = 370, hr = 4) => { c.lvStats = Object.assign(C.blank(), { pa: ab + 30, ab, h, d: 10, hr, bb: 30 }); return C.readiness(c); };
  const R = at(70); assert(R.stalled && R.pct < 100); assert.equal(R.eta, null); assert(R.goal && R.goal.target > R.goal.avg);
  for (let up = 1; up <= 6; up++) { c.ready = { level: "AA", hist: [10, 10 + up, 10 + 2 * up] }; assert.equal(at(70).eta, null, "a rising bar is still on hold"); } c.ready = null;
  // hit the target exactly, in the at-bats it says, and the review starts moving again
  for (const ab of [60, 90, 140, 370]) { const g = at(Math.round(ab * 0.19), ab, 1); if (!g.stalled) { assert(ab < 370); continue; } assert(g.goal); assert(!at(Math.ceil(g.goal.target * ab), ab, 1).stalled, "the target for " + ab); if (g.goal.hits) assert(!at(Math.round(ab * 0.19) + g.goal.hits, ab + g.goal.ab, 1).stalled, "the hits for " + ab); }
  assert.equal(at(105, 370, 18).goal, null); assert(at(105, 370, 18).pct >= 100, "a promotion that was earned still comes");
});
ok("promotion totals are the real ones", () => {
  const c = until("stall", (x) => x.level === "AA"), y = c.year; let H = 0;
  const past = { year: y - 1, level: "AA", stats: Object.assign(C.blank(), { pa: 220, ab: 200, h: 50, hr: 6 }), byLevel: { AA: Object.assign(C.blank(), { pa: 220, ab: 200, h: 50, hr: 6 }) } };
  c.seasons.push(past); c.season.byLevel = { AA: Object.assign(C.blank(), { pa: 30, ab: 25, h: 10, hr: 3, d: 3, bb: 5 }) };
  c.lvStats = Object.assign(C.blank(), { pa: 118, ab: 105, h: 30, hr: 9, d: 8, bb: 13 }); // 40% of last year, and this year
  assert.equal(C.levelTotal(c, "AA").h, 60); assert.equal(C.levelTotal(c, "AAA").h, 0);
  assert.equal(C.levelTotal({ seasons: [{ level: "AA", stats: { h: 7 } }], season: c.season }, "AA").h, 17, "a save from before seasons were split by level");
  // whole careers: every promotion scene and post agrees with the books
  let k = 0, later = 0, said = 0; for (let i = 0; i < 10; i++) { const d = make("prom" + i); let left = 9999;
    while (d.stage !== "retired" && !d.debut && left-- > 0) { C.autopilot(d, (x) => x.scenes.some((z) => z.id === "promo"), { max: 4000, retireAt: 38 }); const p = d.scenes.find((z) => z.id === "promo"); if (!p || p.hits == null) break; const real = C.levelTotal(d, p.from).h; assert.equal(p.hits, real); const post = d.feed.find((f) => f.who === "@FarmReport" && f.n === d.n && String(f.t).includes(` in ${C.LV[p.from].name}`)); if (post) { said++; assert(new RegExp(`after ${real} hits? in`).test(post.t), post.t); } k++; if (d.seasons.some((s) => s.byLevel && s.byLevel[p.from] && s.byLevel[p.from].h)) later++; d.scenes = d.scenes.filter((z) => z !== p); } }
  console.log(`    ${k} promotions checked, ${later} of them after more than one season at the level`); assert(k > 10 && later && said > 5);
});
console.log(`${n} checks passed.`);
