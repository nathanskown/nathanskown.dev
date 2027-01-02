// Round 49: nobody runs through anybody in a Career play, every park greets a homer, and the home button always has its words.
const assert = require("node:assert/strict"), fs = require("node:fs"), J = "../wip/dingers/js/";
const read = (f) => fs.readFileSync(require.resolve("../wip/dingers/" + f), "utf8");
global.location = { search: "?debug" }; global.self = { DingersSim: require(J + "sim.js") };
for (const f of ["engine", "heads", "teams", "animation", "baserunning", "broadcast", "fielding", "camera", "world", "career-live"]) require(J + f + ".js");
const L = self.DingersLive, SP = self.DingersStage.Stage.prototype, out = (x, y) => { const r = Math.hypot(x, y); return [x / r, y / r]; };

/* 1. the batter going through first, and the fielder covering it, each have their own half of the bag */
{
  const homes = { "1B": [62, 92], "2B": [32, 138], SS: [-32, 138], "3B": [-62, 92] };
  for (const [play, spots] of [["dive", ["1B", "2B", "SS", "3B"]], ["dp", ["2B", "SS"]], ["scoop", ["1B"]], ["steal2", ["CF"]]]) for (const pos of spots) for (const v of ["won", "lost", "hold"]) {
    const home = homes[pos] || [0, 320], C = L.SCRIPTS[play](v, { pos, home, out: out(...home), wall: 400, high: 8 });
    const first = play === "scoop" ? "you" : play === "dive" && pos === "1B" ? "f7" : "f0", runner = play === "steal2" ? "you" : "run0";
    if (!C.actors[first] || !C.actors[runner]) continue;
    let near = 99, when = 0; for (let t = .5; t < C.end; t += .02) { const a = L.spot(C.actors[first], t), b = L.spot(C.actors[runner], t), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < near) { near = d; when = t; } }
    assert(near > 1.9, `${play} ${pos} ${v}: ${near.toFixed(2)} ft apart at ${when.toFixed(2)}`);
  }
}
/* 2. after your homer the camera goes to your own bench in every park; the other club's still rests on the pitcher */
{
  const look = (parkTier, top) => { const s = Object.assign(Object.create(SP), { time: 10, excite: 0, venueStyle: "", visiting: false, r: { post: {} }, cam: { eye: [0, 8, 18], at: [0, 4, -60], fov: 30 }, fielders: [], seatFans() {}, parkTier, view: { x: 0, y: 0, w: 390, h: 520 }, cv: { clientWidth: 390, clientHeight: 520 }, batter: { pos: [0, 0, 0], head: {} }, pitcher: { pos: [0, .8, -60] }, reserves: [1, 2], ab: { top }, bRun: { exit: 70 } });
    s.shotState = { name: "follow", t0: 4 }; s.direct(.016, { mode: "result" }); return s.cam.at; };
  for (const tier of [0, 1, 2]) { assert(look(tier, false)[0] > 80, `tier ${tier}: his own bench`); assert(Math.abs(look(tier, true)[0]) < 5, `tier ${tier}: the pitcher`); }
  assert(!/reserves = this\.parkTier/.test(read("js/world.js")), "small parks have teammates to greet him too");
}
/* 3. the Career button is never a blank bar, and a round without a homer has no length */
{
  assert.match(read("css/dingers.css"), /\.dg-feature:not\(\.ready\):not\(\.named\) #careerBtn span/);
  const cls = (saved) => { const has = []; const btn = { closest: () => ({ classList: { add: (c) => has.push(c) } }), querySelector: () => ({}), addEventListener() {} };
    new Function("document", "localStorage", "location", "self", "addEventListener", "MutationObserver", "setTimeout", read("js/career-load.js"))({ getElementById: () => btn, currentScript: { src: "x.js?v=1" }, readyState: "loading" }, { getItem: () => (saved ? "{}" : null) }, { hash: "", search: "" }, {}, () => {}, class { observe() {} disconnect() {} }, () => {}); return has.join(); };
  assert.equal(cls(false), "ready"); assert.equal(cls(true), "named");
  assert.match(read("js/app.js"), /"No homers"\}\. \$\{gs\.score \? "Beat it" : "Your turn"\}:/); assert.doesNotMatch(read("js/app.js"), /longest \$\{gs\.far \|\| 0\} ft/);
}
console.log("Round 49 passed");
