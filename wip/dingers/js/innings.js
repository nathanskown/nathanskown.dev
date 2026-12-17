/* Dingers: Three Innings. A short whole game, built on the same at-bat rules as the daily challenge (sim.js), which this file
   never changes: the daily game doesn't load anything from here.

   You're the home team: you pitch the top of each inning (pitching.js) and bat in the bottom.

   A game's state is sim.js's own (score, outs, bases, count) plus:
     inn    the inning being played, 1 up
     line   the line score: { them: [runs by inning], us: [runs by inning] }
     half   "theirs" (you're pitching), "ours" (you're batting) or "done" (three outs: their half is next, or it's over)
     tbi    which of their batters is up, tn: pitches you've thrown, seen: what this batter has seen, tally: your pitching line */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const PIT = root.DingersPitching || (typeof require !== "undefined" ? require("./pitching.js") : null);
  const INNINGS = 3, MERCY = 7, FAR = 99; // FAR: a lead sim.js can never reach, so it plays an ordinary inning with no walk-off
  // MERCY: this many runs in an inning and their half ends there, so a bad inning can't go on all day

  // the arms you face: a starter for the first two innings, a closer from the third on. Starters throw softer than the
  // daily game's closers and show more pitches
  const STARTERS = [
    { kind: "Power starter", velo: 95, mix: { FF: 50, SL: 28, CH: 22 } },
    { kind: "Ground-ball starter", velo: 92, mix: { SI: 48, SL: 26, CH: 26 } },
    { kind: "Crafty starter", velo: 89, mix: { FF: 34, CT: 22, CU: 24, CH: 20 } },
    { kind: "Curveball starter", velo: 92, mix: { FF: 48, CU: 34, CH: 18 } },
  ];

  // everything fixed for one game, from its key alone: the park, both pitchers and your lineup
  function setup(key) {
    const r = S.rng("dingers-innings|" + key), base = S.challenge(key); // challenge() gives the park, the closer and the rules version
    const st = STARTERS[Math.floor(r() * STARTERS.length)];
    const starter = { kind: st.kind, velo: st.velo + Math.floor(r() * 3) - 1, mix: st.mix, ph: r() < 0.7 ? "R" : "L" };
    const closer = { kind: base.kind, velo: base.velo, mix: base.mix, ph: base.ph };
    return { key, title: "Three innings", short: "Three innings", goal: "Outscore them over three innings", inn: 1, us: 0, them: 0, outs: 0, runners: [0, 0, 0], count: [0, 0],
      lineup: Array.from({ length: 9 }, () => (r() < 0.62 ? "R" : "L")), startBehind: false, v: base.v, park: base.park,
      starter, closer, arm: PIT.setup(key), ph: starter.ph, velo: starter.velo, kind: starter.kind, mix: starter.mix };
  }
  const armFor = (g, inn) => (inn >= INNINGS ? g.closer : g.starter);
  const newState = (g) => Object.assign(S.newState(g), { inn: 1, half: "theirs", line: { them: [0], us: [] }, tbi: 0, tn: 0, seen: [], book: [], tally: { k: 0, h: 0, bb: 0, n: 0 } });
  // extra innings start with a runner on second, for both teams, as in the big leagues
  const openBases = (inn) => (inn > INNINGS ? [0, 1, 0] : [0, 0, 0]);

  /* ---------- their half: you pitch it ---------- */
  function pitched(g, gs, ab, inp) {
    const o = PIT.play(g, gs, ab, inp), ns = o.gs;
    // three outs. Ahead after the top of the last inning, you don't need to bat: it's over
    if (ns.outs < 3 && ns.line.them[gs.inn - 1] >= MERCY) ns.mercy = true;
    if (ns.outs >= 3 || ns.mercy) { ns.half = "mid"; if (gs.inn >= INNINGS && ns.us > ns.them) { ns.over = true; ns.end = "win"; ns.half = "done"; ns.skippedBottom = true; } }
    return o;
  }
  // "bat only": an ordinary pitcher works their half for you, in one go, by the same rules
  function autoHalf(g, gs) {
    const r = S.rng(`dingers-auto|${g.key}|${gs.inn}`);
    for (let i = 0; i < 400 && gs.half === "theirs"; i++) {
      const ab = PIT.nextAB(g, gs), aim = { t: g.arm.pitches[Math.floor(r() * g.arm.pitches.length)], x: (r() - 0.5) * 1.8, z: r() };
      ab.pitch = PIT.release(g, gs, ab, aim, Math.round((r() + r() + r() - 1.5) * 130)).pitch;
      gs = pitched(g, gs, ab, PIT.bat(g, gs, ab)).gs;
    }
    return gs;
  }
  // after their half you come up
  function startOurs(gs) {
    return Object.assign({}, gs, { line: { them: gs.line.them, us: gs.line.us.concat(0) }, half: "ours", mercy: false, outs: 0, b: 0, s: 0, pa: 0, seen: [], runners: openBases(gs.inn) });
  }

  /* ---------- your half: sim.js plays every pitch ---------- */
  // a walk-off is only on in the last inning (you only come up there when you aren't already ahead)
  const walkOffOn = (gs) => gs.inn >= INNINGS && gs.us <= gs.them;
  function arm(g, gs) {
    const a = armFor(g, gs.inn), them = walkOffOn(gs) ? gs.them : FAR;
    return { sc: Object.assign({}, g, a, { inn: gs.inn, them }), gs: Object.assign({}, gs, { them }) };
  }
  function nextAB(g, gs) {
    const a = arm(g, gs);
    return Object.assign(S.nextAB(a.sc, a.gs), { them: gs.them });
  }
  // the same answer as sim.js's play (res, pts, gs), with the inning and the game decided here
  function play(g, gs, ab, inp) {
    const a = arm(g, gs), out = S.play(a.sc, a.gs, ab, inp), ns = Object.assign({}, out.gs, { them: gs.them });
    const us = gs.line.us.slice(); us[gs.inn - 1] += out.res.runs;
    ns.line = { them: gs.line.them, us };
    ns.over = false; ns.end = null;
    if (out.res.walkoff) { ns.over = true; ns.end = "win"; ns.half = "done"; }
    else if (ns.outs >= 3) {
      ns.half = "done";
      if (gs.inn >= INNINGS && ns.us !== ns.them) { ns.over = true; ns.end = ns.us > ns.them ? "win" : "lose"; }
    }
    return { res: out.res, pts: out.pts, gs: ns };
  }
  // three outs, and the game goes on: the next inning's top half is up
  const nextInning = (gs) => Object.assign({}, gs, { inn: gs.inn + 1, half: "theirs", outs: 0, b: 0, s: 0, pa: 0, seen: [], runners: openBases(gs.inn + 1), line: { them: gs.line.them.concat(0), us: gs.line.us } });

  const api = { INNINGS, setup, newState, armFor, pitched, autoHalf, startOurs, nextAB, play, nextInning, walkOffOn };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersInnings = api;
})(typeof self !== "undefined" ? self : this);
