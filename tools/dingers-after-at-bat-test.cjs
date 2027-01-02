// After a Career at-bat: at-bats, then the buttons, then the analysis; and each button goes where it says.
const fs = require("fs"), assert = require("assert"), vm = require("vm");
const D = __dirname + "/../wip/dingers/", ui = fs.readFileSync(D + "js/career-ui.js", "utf8"), app = fs.readFileSync(D + "js/app.js", "utf8"), html = fs.readFileSync(D + "index.html", "utf8");
let n = 0; const ok = (t, f) => { f(); n++; console.log("ok  " + t); };
const cut = (a, b) => { const i = ui.indexOf(a), j = ui.indexOf(b, i); assert(i >= 0 && j > i, a); return ui.slice(i, j); };

ok("the card: at-bats, next, sim, clubhouse, then the analysis", () => {
  const at = ["rBanner", "rAbs", "rGo", "rSim", "rHub", "rPitches", "film", "rNote", "nextBtn"].map((id) => html.indexOf(`id="${id}"`));
  assert(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), String(at));
  assert.match(app, /\(d \? \$\("rGo"\) : \$\("result"\)\)\.append\(\$\("nextBtn"\)\)/); // other modes keep it at the foot
});
ok("the game screen: at-bats, then buttons, then the reading", () => {
  const src = cut("  function renderGame() {", "/* ---------- a play on the bases");
  const at = ['<ol class="cr-pas">', 'data-a="stepIn"', 'data-a="simPA"', 'data-a="hub"', "esc(sc2.title)", "cr-crowd", "broadcastNote(g,sc2)"].map((x) => src.indexOf(x));
  assert(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), String(at));
});
const today = (g, res) => vm.runInNewContext(cut("  const paRow =", "  function renderGame()") + ";today(game)", { car: { game: g }, game: { sc: { inn: 4 }, log: [{ res }] }, C: { PAS: 4, ord: (x) => x + "th" }, esc: String });
const g = (o) => ({ i: 1, inns: [2, 4, 6, 9], home: true, pas: [{ kind: "1B", banner: "Single", inn: 2, runs: 1 }], ...o });
ok("the day so far includes the at-bat you just finished", () => {
  const t = today(g(), { kind: "HR", banner: "Home run", runs: 2, dist: 410 });
  assert.equal((t.rows.match(/<li/g) || []).length, 4); assert.match(t.rows, /Single[\s\S]*is-new[\s\S]*Home run[\s\S]*2 RBI[\s\S]*Up next[\s\S]*Later[\s\S]*8th or 9th/);
  assert.equal(t.next, "Next at-bat"); assert.equal(t.sim, true);
});
ok("the last at-bat, a walk-off and a debut don't offer another", () => {
  const pas = [1, 2, 3].map((inn) => ({ kind: "K", banner: "Strikeout", inn }));
  for (const t of [today(g({ i: 3, pas }), { kind: "K", banner: "Strikeout" }), today(g(), { kind: "HR", banner: "Home run", walkoff: true })]) { assert.equal(t.next, "See the final"); assert.equal(t.sim, false); assert(!/Up next|Later/.test(t.rows)); }
  const t = today(g({ i: 0, pas: [], debut: 1 }), { kind: "1B", banner: "Single" }); assert.equal(t.next, "Continue"); assert.equal(t.sim, false);
});
const done = (to, o = {}) => {
  const log = [], car = { game: { i: 0, pas: [], ...o.game } }, x = { car, view: null, tab: "", dressedFor: "", save() {}, render: () => log.push("render"), open: () => log.push("open"), stepIn: () => log.push("bat"), finish: () => log.push("final"), parkBack() {},
    A: { leave() {}, goHome() {} }, Sync: { clash: () => !!o.clash }, C: { PAS: 4, recordPA: (c) => { c.game.i++; log.push("record"); }, simPA: (c) => { c.game.i++; log.push("sim"); }, next: () => ({ k: o.k || "game" }), finishDebut() {}, Y: { maybe: (c, g) => { if (o.play) g.play = {}; } } } };
  vm.createContext(x); vm.runInContext(cut("  function paDone(game, to) {", "  /* ---------- after the game") + cut("  function playOk()", "\n"), x); x.to = to; vm.runInContext("paDone({sc:{},gs:{},log:[]},to)", x); if (o.play) { log.push("|"); vm.runInContext("playOk()", x); }
  return log.join(" ") + (x.view ? " " + x.view : "");
};
ok("each button does what it says, and records the at-bat once", () => {
  assert.equal(done("bat"), "record open bat"); assert.equal(done("sim"), "record open sim render"); assert.equal(done("hub"), "record open render hub");
  assert.equal(done("bat", { game: { i: 3 } }), "record open final");
});
ok("a scene, a choice or a save clash is never skipped; a play in the field comes first", () => {
  assert.equal(done("bat", { k: "scene" }), "record open"); assert.equal(done("bat", { clash: 1 }), "record open");
  assert.equal(done("bat", { play: 1 }), "record open | render bat"); assert.equal(done("sim", { play: 1 }), "record open | render sim render");
});
console.log(`${n} checks passed`);
