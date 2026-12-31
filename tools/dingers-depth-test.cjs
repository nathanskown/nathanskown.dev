/* Dingers: the scorebook, the club rosters, the booth and the announcements, tested by playing real games through the real
   rules. node tools/dingers-depth-test.cjs */
"use strict";
const path = require("path"), assert = require("assert"), D = path.join(__dirname, "../wip/dingers/js") + "/";
const S = require(D + "sim.js"), P = require(D + "parks.js"); S.parks = S.parks || P;
const PIT = require(D + "pitching.js"), I = require(D + "innings.js"), CH = require(D + "clubhouse.js"), SB = require(D + "scorebook.js"), B = require(D + "booth.js"), M = require(D + "moments.js");
let n = 0; const ok = (name, f) => { f(); n++; console.log("ok  " + name); };
const CLUBS = ["ARI", "ATL", "BAL", "BOS", "CHC", "CIN", "CLE", "DET", "HOU", "KC", "LAD", "MIA", "MIL", "NYY", "PHI", "SEA"], team = (id) => ({ id, city: id, name: "The " + id });
// a whole Three Innings game: skill is how tight the swing timing is, ms
function play(key, skill, bat, stopAt) {
  const sc = I.setup(key), g = { mode: "innings", key, sc, gs: I.newState(sc), log: [], bat }; const r = S.rng("t|" + key); let guard = 0;
  while (!g.gs.over && guard++ < 3000) {
    if (stopAt && guard === stopAt) { const h = JSON.parse(JSON.stringify(g)); g.gs = h.gs; g.log = h.log; } // put down and picked up
    if (g.gs.half === "theirs") {
      if (bat) { g.gs = I.autoHalf(sc, g.gs); continue; }
      const ab = PIT.nextAB(sc, g.gs), aim = { t: sc.arm.pitches[Math.floor(r() * 4)], x: (r() - 0.5) * 1.6, z: r() }; ab.pitch = PIT.release(sc, g.gs, ab, aim, Math.round((r() - 0.5) * 120)).pitch;
      const inp = PIT.bat(sc, g.gs, ab), o = I.pitched(sc, g.gs, ab, inp); g.log.push({ ab, inp, res: o.res, pts: 0 }); g.gs = o.gs;
    } else if (g.gs.half === "mid") g.gs = I.startOurs(g.gs);
    else if (g.gs.half === "done") g.gs = I.nextInning(g.gs);
    else { const ab = I.nextAB(sc, g.gs), dt = Math.round((r() + r() + r() - 1.5) * skill), inp = S.isStrike(ab.pitch) || r() < 0.3 ? { action: "swing", dt, under: 0.15, side: 0, power: true, sit: null } : { action: "take" }; const o = I.play(sc, g.gs, ab, inp); g.log.push({ ab, inp, res: o.res, pts: o.pts }); g.gs = o.gs; }
  }
  assert(g.gs.over, "game never ended"); return g;
}
const G = []; for (let i = 0; i < 900; i++) G.push(play(`innings-t${i}@${P.PARKS[i % 8].id}`, [60, 110, 190][i % 3], i % 4 === 3));
const me = team("SEA"), foe = (i) => team(CLUBS[i % 15]), R = G.map((g, i) => SB.report(g, me, foe(i)));

ok("a report agrees with the game it came from", () => R.forEach((x, i) => {
  const gs = G[i].gs; assert.equal(x.facts.us, gs.us); assert.equal(x.facts.them, gs.them); assert.equal(x.facts.won, gs.end === "win"); assert.equal(x.pitching.k, gs.tally.k); assert.equal(x.pitching.h, gs.tally.h);
  assert.equal(x.batting.h, G[i].log.filter((e) => !e.ab.top && e.res.hit).length); if (x.facts.shutout) assert.equal(gs.them, 0); if (x.facts.comeback) assert(x.facts.won);
  assert.equal(x.bats.reduce((a, b) => a + b.line.h, 0), x.batting.h); assert(x.batting.ab <= x.batting.pa);
}));
ok("pitcher splits and scoring plays reconcile with all 900 games",()=>R.forEach((x,i)=>{
  const g=G[i];
  if(!g.bat){
    const halves=new Map();
    for(const {ab,res} of g.log) if(ab.top && res.paEnd)
      halves.set(ab.inning,ab.outs+(res.hit||res.kind==="BB"?0:res.kind==="DP"?2:1));
    assert.equal(x.pitching.outs,[...halves.values()].reduce((a,b)=>a+b,0));
  }
  assert.equal(x.arms.reduce((n,a)=>n+a.pitches,0),g.log.filter(e=>!e.ab.top).length);
  for(const key of ["h","k","bb","pa"]) assert.equal(x.arms.reduce((n,a)=>n+a[key],0),x.batting[key]);
  let home=0, away=0;
  for(const p of x.scoring){
    if(p.top) away+=p.runs; else home+=p.runs;
    assert.equal(p.home,home); assert.equal(p.away,away);
    if(p.turn==="Tie game") assert.equal(home,away);
  }
  if(x.facts.walkoff) assert.equal(x.scoring.at(-1).turn,"Walk-off");
  for(const top of [true,false]) assert.equal(x.scoring.filter(p=>p.top===top).reduce((n,p)=>n+p.runs,0),top?g.gs.them:g.gs.us);
}));
ok("making a report never changes the game", () => { const g = G[5], was = JSON.stringify(g); SB.report(g, me, foe(5)); assert.equal(JSON.stringify(g), was); });
ok("every game has a Player of the Game with a reason, usually from the winners", () => { let win = 0; for (const x of R) { assert(x.potg && x.potg.name && x.potg.line && x.potg.why, "no reason"); assert(!/undefined|NaN/.test(JSON.stringify(x.potg) + x.recap.full.join())); if ((x.potg.side === "us") === x.facts.won) win++; } assert(win / R.length > 0.8, "winners " + win / R.length); assert(new Set(R.map((x) => x.potg.role)).size === 2); });
ok("highlights are ranked, real, in order and at most five", () => { for (const [i, x] of R.entries()) { assert(x.plays.length <= 5); x.plays.forEach((p, j) => { assert(!j || p.log > x.plays[j - 1].log); const e = G[i].log[p.log]; assert.equal(e.res.kind, p.kind); assert.equal(!!e.res.walkoff, p.walkoff); }); const w = x.plays.find((p) => p.walkoff); if (x.facts.walkoff) assert(w && x.plays.filter((p) => p.weight > w.weight).length <= 1); } });
ok("the book adds up, and never counts a game twice", () => {
  let b = null; R.forEach((x) => { b = SB.enter(b, x, "2027-01-01").book; const again = SB.enter(b, x, "2027-01-02"); assert(!again.fresh); assert.equal(JSON.stringify(again.book), JSON.stringify(b)); });
  const r = SB.rates(b), W = R.filter((x) => x.facts.won).length; assert.equal(r.g, 900); assert.equal(r.w, W); assert.equal(r.rf, R.reduce((a, x) => a + x.facts.us, 0)); assert.equal(r.ra, R.reduce((a, x) => a + x.facts.them, 0));
  assert.equal(Object.values(b.opp).reduce((a, o) => a + o.w + o.l, 0), 900); assert.equal(Object.values(b.park).reduce((a, o) => a + o.w + o.l, 0), 900); assert.equal(b.full.pk, R.filter((x) => x.facts.mode === "full").reduce((a, x) => a + x.pitching.k, 0));
  const size = JSON.stringify(b).length; assert(size < 12000, "book is " + size); console.log(`    900 games: ${r.w}-${r.l}, ${Object.keys(b.done).length} of ${SB.FEATS.length} feats, ${Object.keys(b.chal).length} of ${SB.CHALLENGES.length} challenges, ${size} bytes`);
  for (let i = 0; i < 9000 && Object.keys(b.done).length < SB.FEATS.length; i++) b = SB.enter(b, SB.report(play(`innings-f${i}@${P.PARKS[i % 8].id}`, 50, true), me, foe(i))).book; // the rare ones take more games
  assert.equal(Object.keys(b.done).length, SB.FEATS.length, "feats never reached: " + SB.FEATS.filter((f) => !b.done[f.id]).map((f) => f.id));
});
ok("every ballpark challenge can be done", () => { const left = new Set(SB.CHALLENGES.map((c) => c.id)); for (let i = 0; i < 9000 && left.size; i++) { const pk = [...left][0].split("-")[0], x = SB.report(play(`innings-c${i}@${pk}`, [45, 70, 110][i % 3], false), me, foe(i)); for (const c of SB.CHALLENGES) if (left.has(c.id) && c.park === x.facts.park && c.ok(x)) left.delete(c.id); } assert(!left.size, "never done: " + [...left]); });
ok("a game put down and picked up is the same game", () => { for (let i = 0; i < 40; i++) { const k = `innings-r${i}@mill`; assert.deepEqual(SB.report(play(k, 90, false, 9), me, foe(1)), SB.report(play(k, 90, false), me, foe(1))); } });
ok("two tabs merge without losing a first or adding a game", () => { let a = null, b; R.slice(0, 20).forEach((x) => (a = SB.enter(a, x).book)); b = a; R.slice(20, 30).forEach((x) => (b = SB.enter(b, x).book)); const c = SB.enter(a, R[40]).book, m = SB.mergeBook(c, b); assert.equal(SB.games(m), 30); for (const k of Object.keys(c.done)) assert(m.done[k]); assert.deepEqual(SB.mergeBook(b, b), SB.openBook(b)); assert.equal(SB.mergeBook(undefined, undefined), undefined); });
ok("a damaged book opens", () => { for (const bad of [null, 5, "x", [], { full: 3, opp: [], keys: "no", best: { win: "x" } }, { bats: null, chal: 7 }]) { const b = SB.openBook(bad); SB.rates(b); SB.enter(b, R[0]); SB.openDerby(bad); } });
ok("rosters are fixed, invented and full", () => { const seen = new Set(); for (const c of CLUBS) { const a = JSON.stringify(CH.roster(c)); assert.equal(a, JSON.stringify(CH.roster(c))); const all = Object.values(CH.roster(c).bats).flat(); assert.equal(all.length, 18); assert.equal(new Set(all.map((x) => x.name)).size, 18); all.forEach((x) => seen.add(x.name)); } assert(seen.size > 230);
  G.slice(0, 60).forEach((g) => { const L = CH.lineup("BOS", g.sc.arm.hitters); assert.equal(new Set(L.map((x) => x.id)).size, 9, "a hitter bats twice"); L.forEach((h, i) => { assert.equal(h.kind, g.sc.arm.hitters[i].id); assert.equal(h.bats, g.sc.arm.hitters[i].bh); }); }); });

/* ---------- the Derby ---------- */
function round(key, sd) { const g = { mode: "derby", key, sc: PIT.derby.setup(key), gs: PIT.derby.newState(), log: [] }, r = S.rng("d|" + key); while (!g.gs.over) { const ab = PIT.derby.nextAB(g.sc, g.gs), inp = r() < 0.06 ? { action: "take" } : { action: "swing", dt: Math.round((r() + r() + r() - 1.5) * sd), under: Math.round((0.2 + (r() - 0.5) * 0.6) * 100) / 100, side: 0, power: true }, o = PIT.derby.play(g.sc, g.gs, ab, inp); g.log.push({ ab, inp, res: o.res }); g.gs = o.gs; } return g; }
const DR = []; for (let i = 0; i < 2500; i++) DR.push(round(`derby-t${i}@${P.PARKS[i % 8].id}`, [50, 90, 160, 240][i % 4]));
ok("a round's report agrees with the rules' own count", () => DR.forEach((g) => { const x = SB.roundReport(g, "casual"); assert(x.full); assert.equal(x.hr + x.golds, x.score); assert.equal(x.balls.filter((b) => b.hr).length, x.hr); assert.equal(x.far, Math.max(0, ...x.balls.filter((b) => b.hr).map((b) => b.dist))); assert.equal(x.takes, g.log.filter((e) => e.inp.action === "take").length); for (const b of x.balls) { assert(b.ev > 0 && b.dist >= 0 && Number.isFinite(b.peak) && Number.isFinite(b.hang)); if (b.hr) assert(b.clear >= -1, "a homer short of the wall " + JSON.stringify(b)); else if (b.la >= 10) assert(b.clear <= 0); } }));
ok("every Derby feat is physically possible, and has been done", () => { let b = null; DR.forEach((g) => { b = SB.enterRound(b, SB.roundReport(g, "casual"), "2027-01-01").book; }); const no = SB.DERBY_FEATS.filter((f) => !b.done[f.id]).map((f) => f.id); assert(!no.length, "never done: " + no); assert(JSON.stringify(b).length < 16000); console.log("    longest " + b.casual.far + " ft, best " + b.casual.best + ", streak " + b.casual.run); });
ok("casual, daily and career rounds are kept apart, and none twice", () => { let b = null; const a = SB.roundReport(DR[0], "casual"), d = SB.roundReport(DR[1], "daily"); b = SB.enterRound(b, a).book; b = SB.enterRound(b, d).book; assert.equal(b.casual.rounds, 1); assert.equal(b.daily.rounds, 1); assert.equal(b.career.rounds, 0); assert(!SB.enterRound(b, a).fresh); });
ok("a round picked up later is rebuilt from its tape", () => DR.slice(0, 200).forEach((g) => { const re = SB.derbyLog(g.key, PIT.derby.tape(g.log.map((e) => e.inp))); assert.equal(re.gs.score, g.gs.score); assert.deepEqual(SB.roundReport({ ...g, log: re.log }, "daily").balls, SB.roundReport(g, "daily").balls); }));
ok("the daily derby is the same for everyone", () => { const k = PIT.derby.daily("2027-03-03"); assert.equal(k, PIT.derby.daily("2027-03-03")); assert.deepEqual(round(k, 70).gs, round(k, 70).gs); });

/* ---------- the booth and the announcements ---------- */
ok("the booth fits a phone, fills every blank and doesn't repeat itself", () => { const used = []; let last = "", said = 0, rep = 0; for (const [i, g] of G.slice(0, 200).entries()) { const T = CH.scout(foe(i).id, g.sc, i % 3 ? { w: 2, l: 1, last: { us: 3, them: 2, won: i % 2 === 0 } } : null), lines = [B.pregame(T, me, foe(i), g.key, used)]; for (const e of g.log) { const us = e.ab.us + (e.ab.top ? 0 : e.res.runs || 0), them = e.ab.them + (e.ab.top ? e.res.runs || 0 : 0); lines.push(B.call(e.ab, e.res, { mine: !e.ab.top, who: "Otis Farrow", arm: "Kaz Ikeda", us: "Mariners", them: "Reds", before: [e.ab.us, e.ab.them], after: [us, them], key: g.key }, used)); } for (const t of lines.filter(Boolean)) { said++; assert(t.length <= 90, t); assert(!/[{}]|undefined|NaN|null/.test(t), t); if (t === last) rep++; last = t; } } assert(rep === 0, rep + " repeats in " + said); });
ok("announcements have the full shape, once each, and a bad listener can't hurt", () => { M.reset(); let got = 0; const off = M.on("HOME_RUN", () => got++); M.on(() => { throw new Error("bad listener"); }); const kinds = new Set(); for (const g of G.slice(0, 150)) g.log.forEach((e, i) => { const after = { us: e.ab.us + (e.ab.top ? 0 : e.res.runs || 0), them: e.ab.them + (e.ab.top ? e.res.runs || 0 : 0) }, a = M.ofPitch({ mode: "innings", key: g.key, seq: i }, e.ab, e.res, after, !e.ab.top); assert.deepEqual(a, M.ofPitch({ mode: "innings", key: g.key, seq: i }, e.ab, e.res, after, !e.ab.top)); for (const x of a) { for (const k of ["id", "type", "mode", "key", "situation", "significance", "intensity"]) assert(x[k] != null, k); kinds.add(x.type); assert(M.emit(x)); assert(!M.emit(x)); } }); off(); assert(got > 50); assert(M.recent().length <= M.KEEP); assert(kinds.size >= 7, [...kinds].join()); });
ok("all 32 event types are there", () => { assert.equal(M.TYPES.length, 32); for (const t of M.TYPES) assert.equal(M.make(t, { key: "k" }).type, t); assert.throws(() => M.make("NOPE")); });
ok("share cards and tips", () => { for (const k of B.KINDS) { const c = B.card(k, { title: "T", name: "N" }); assert(c.caption && c.link); } const c = B.inningsCard(R[0], me, foe(0)); assert(c.caption.includes(R[0].recap.short)); assert(B.derbyCard(SB.roundReport(DR[2], "daily"), "Bay").stats.length >= 4); assert(B.show("timing", [], 0)); assert(!B.show("timing", ["timing"], 0)); assert(!B.show("timing", [], 9)); for (const [t, x] of Object.values(B.TIPS)) assert(t && x.length < 190, x); });
console.log(`${n} checks passed`);
