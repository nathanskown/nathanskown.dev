// Career's live plays, round numbers, rival card and season film. No network or clock.
const assert = require("node:assert/strict");
const C = require("../wip/dingers/js/career.js"), Y = C.Y;
const copy = (c) => JSON.parse(JSON.stringify(c)), words = (o) => assert(!/undefined|NaN|\[object/.test(JSON.stringify(o)), JSON.stringify(o));
const make = (seed, pos) => C.newCareer({ seed, name: "River Vale", pos, style: "balanced", personality: "quiet", town: "Birch" }, Date.UTC(2026, 5, 1));
const top = {}; for (const pos of ["C", "1B", "SS", "CF"]) { const c = make("plays-" + pos, pos); C.autopilot(c, (x) => x.level === "MLB" && x.season.played >= 5 && C.next(x).k === "schedule", { max: 9000 }); assert.equal(c.level, "MLB"); top[pos] = c; }

// every play, every answer: the score, the box score and the swing never move, and asking twice changes nothing
let wins = 0, tries = 0;
for (const pos in top) for (const k in Y.PLAYS) for (let n = 0; n < 40; n++) {
  const c = copy(top[pos]); c.pending = []; c.scenes = []; c.offers = null; c.seed += "|" + n;
  const g = C.startGame(c); C.simPA(c, g); if (!g.pas.length) continue;
  g.play = { k, i: g.pas.length - 1, inn: g.pas[g.pas.length - 1].inn, arm: "Reyes", p: Math.round(Y.odds(c, k) * 100) };
  words(Y.view(c, g.play)); assert(g.play.p >= 25 && g.play.p <= 90);
  const read = () => JSON.stringify([c.r.con, c.r.pow, c.r.eye, g.mine, g.inns, g.pas.map((p) => [p.kind, p.runs, { ...p.line, sb: 0 }])]), was = read(), d = copy(c);
  const pl = Y.decide(c, g, n % 5 ? "go" : "hold"); words(Y.end(pl)); assert.equal(read(), was, k);
  assert.equal(Y.decide(c, g, "go"), null); if (n % 5) { tries++; wins += pl.won; const dg = copy(g); delete dg.play.pick; delete dg.play.won; assert.equal(Y.decide(d, dg, "go").won, pl.won); }
  else assert.equal(pl.won, false);
}
assert(wins / tries > .35 && wins / tries < .8, String(wins / tries));

// when they come up: once a game at most, only plays your position makes, and never after a run or with others on base
let up = 0, games = 0;
for (const pos in top) for (let n = 0; n < 150; n++) {
  const c = copy(top[pos]); c.pending = []; c.scenes = []; c.offers = null; c.n += n * 5; const g = C.startGame(c); games++; let seen = 0;
  while (g.i < C.PAS && !g.walkoff) { const at = g.pas.length; C.simPA(c, g); if (g.pas.length === at) break; const sc = { runners: [n % 3 === 0, false, false], pitcher: "Reyes" }, p = Y.maybe(c, g, sc);
    if (!p) continue; seen++; const def = Y.PLAYS[p.k]; if (def.at) assert(def.at.includes(pos)); else { const l = g.pas[p.i]; assert(["1B", "BB"].includes(l.kind) && !l.line.r && !sc.runners[0]); } Y.decide(c, g, "go"); }
  assert(seen <= 1); up += seen;
}
assert(up > games * .1 && up < games * .9, up + " of " + games);

// round numbers: celebrated once each, and an older save is never told about one it already passed
{ const c = copy(top.SS); c.scenes = []; c.mlb.h = 101; c.mlb.hr = 3; c.marks = { h: 0, hr: 0 }; Y.mark(c, { h: 2, hr: 0 }, "Mariners"); assert.equal(c.scenes.filter((s) => s.id === "mile" && s.stat === "h").length, 1); Y.mark(c, { h: 2, hr: 0 }, "Mariners"); assert.equal(c.scenes.length, 1);
  c.mlb.h = 988; assert.deepEqual([Y.chase(c).n, Y.chase(c).left], [1000, 12]);
  const old = copy(top.SS); for (const k of ["marks", "plays", "ringOf"]) delete old[k]; delete old.season.live; old.mlb.h = 1234; old.scenes = []; const m = C.migrate(old); m.scenes = []; Y.mark(m, { h: 1, hr: 0 }, "Mariners"); assert.equal(m.scenes.length, 0, "no late party");
  words(Y.film(m)); assert(Y.film(m).length <= 6); }
{ const c = copy(top.CF); c.pending = []; c.scenes = []; c.offers = null; const g = C.startGame(c), d = Y.duel(c, { ace: true }, g); if (d) words(d); assert.equal(Y.duel(c, { ace: true }, g), null); }
console.log(`Live plays: ${tries} tries (${Math.round(wins / tries * 100)}% made), ${up} in ${games} games, milestones, rival and film: all good`);

// Same player, different reads. Reloading an offer preserves its odds and explanation.
for (const k of ["steal2", "cs"]) {
  const c = make("second-" + k, "C"), chances = new Set();
  let last;
  for (let i = 0; i < 500; i++) {
    const g = {key:"read-" + i, i:1, pas:[{kind:k === "cs" ? "K" : "1B", inn:1, line:{}}]};
    const pl = Y.maybe(c, g, {runners:[]});
    if (pl?.k !== k) continue;
    assert(pl.read && pl.p >= 25 && pl.p <= 90);
    if (last != null) assert(Math.abs(pl.p-last) >= 5);
    assert.deepEqual(Y.view(c, pl), Y.view(copy(c), copy(pl)));
    assert(Y.view(c, pl).choices[0][2].includes(pl.p + "%"));
    chances.add(pl.p); last = pl.p;
  }
  assert(chances.size >= 5);
  console.log(k, chances.size, "different chances", Math.min(...chances), Math.max(...chances));
}
