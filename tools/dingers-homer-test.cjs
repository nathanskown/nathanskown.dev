// What kind of homer was it? (js/homer.js) Every label must be true of the at-bat and of the career it is said about.
const assert = require("assert"), H = require("../wip/dingers/js/homer.js");
const line = (hr) => ({ hr, h: hr, ab: hr }), res = (o) => Object.assign({ kind: "HR", dist: 401, runs: 1 }, o), ab = (o) => Object.assign({ us: 3, them: 1, runners: [0, 0, 0], inning: "B5" }, o);
const car = (o) => Object.assign({ level: "MLB", mlb: line(7), career: line(40), postStats: line(0), book: [{ id: "mlbHR" }, { id: "proHR" }], pr: { longHR: { d: 455 } }, seasons: [], season: { byLevel: {} }, game: { pas: [] } }, o);
const go = (c, r, a, x) => H.read(Object.assign({ mode: "career", res: res(r), ab: ab(a), car: c, log: [] }, x));
let n = 0; const is = (got, id, tier) => { assert.strictEqual(got && got.id, id); if (tier) assert.strictEqual(got.tier, tier); n++; };
is(H.read({ mode: "career", res: { kind: "2B" }, ab: ab(), car: car() }), null);
is(go(car({ mlb: line(0), book: [] })), "mlb1", 3);
is(go(car({ mlb: line(0), book: [], game: { pas: [{ kind: "HR", dist: 390 }] } })), "multi", 2); // the first one was two at-bats ago: this is the second
is(go(car({ level: "AA", career: line(0), book: [] })), "pro1", 3);
is(go(car({ level: "COL", career: line(0), book: [] })), "hr", 1);
is(go(car({ level: "AA", career: line(12) })), "level1", 2);
is(go(car({ level: "AA", career: line(12), seasons: [{ byLevel: { AA: line(3) } }] })), "hr", 1); // back at a level he has homered at before
is(go(car({ mlb: line(99) })), "mark", 3);
is(go(car({ mlb: line(98), game: { pas: [{ kind: "HR", dist: 390 }] } })), "mark", 3); // counts the one already hit tonight
is(go(car({ game: { post: true, label: "Division Series · Game 2", pas: [] } })), "post1", 3);
is(go(car({ postStats: line(2), game: { post: true, label: "Division Series · Game 2", pas: [] } })), "october", 2);
is(go(car(), { runs: 4 }), "slam", 3); is(go(car(), { runs: 4, walkoff: true }), "walkslam", 3); is(go(car(), { walkoff: true }), "walkoff", 3);
is(go(car(), { dist: 470 }), "far", 2); is(go(car(), { dist: 512 }), "d500", 3); is(go(car({ pr: { longHR: { d: 480 } } }), { dist: 470 }), "d450", 2);
is(go(car(), { runs: 3 }, { us: 1, them: 3 }), "lead", 2); is(go(car(), { runs: 2 }, { us: 1, them: 3 }), "tie", 1);
is(go(car({ game: { pas: [{ kind: "HR" }, { kind: "HR" }] } })), "multi", 3);
const pa = (kind, inning, top) => ({ res: { kind, paEnd: true }, ab: { inning, top } }), inn = (log) => H.read({ mode: "innings", res: res(), ab: ab(), log });
is(inn([pa("HR", "B2"), pa("HR", "B2")]), "b2b", 2); is(inn([pa("HR", "B2"), pa("HR", "B2"), pa("HR", "B2")]), "b2b", 3);
is(inn([pa("HR", "B1"), pa("HR", "B2")]), "hr", 1); is(inn([pa("HR", "B2"), pa("OUT", "T2", true), pa("OUT", "B2"), pa("HR", "B2")]), "hr", 1);
is(H.read({ mode: "derby", res: res({ dist: 440 }), ab: ab(), best: 430 }), "far", 2); is(H.read({ mode: "derby", res: res(), ab: ab(), best: 0 }), "hr", 1);
// no career is ever read as somebody else's, nothing is written, and every line is short enough for a phone
{ const c = car(), was = JSON.stringify(c); for (const r of [{}, { runs: 4 }, { dist: 520, walkoff: true }]) { const x = go(c, r); assert(x.call === null || x.call.length <= 22, x.call); assert(x.title.length <= 30, x.title); assert(x.notes.length <= 2); } assert.strictEqual(JSON.stringify(c), was); n++; }
{ let a = null; for (let i = 0; i < 60; i++) { const v = H.angle(i * 7); assert(v !== a && v >= 0 && v < 3); a = v; } n++; }
console.log(n + " homer readings right");
