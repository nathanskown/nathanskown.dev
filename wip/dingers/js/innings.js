/* Dingers: Three Innings. A short whole game, built on the same at-bat rules as the daily challenge (sim.js), which this file
   never changes: the daily game doesn't load anything from here.

   You're the home team, so you bat in the bottom of each inning. For now the top half is simulated (theirHalf): that one
   function is the slot the pitching game will fill. Whatever replaces it only has to return the same shape:
     { runs, hits, plays: [{ kind, runs, text }] }

   A game's state is sim.js's own (score, outs, bases, count) plus:
     inn    the inning being played, 1 up
     line   the line score: { them: [runs by inning], us: [runs by inning] }
     half   "theirs" (their half is next), "ours" (you're batting) or "done" (three outs: their half is next, or it's over) */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const INNINGS = 3, FAR = 99, MOST = 4; // FAR: a lead sim.js can never reach, so it plays an ordinary inning with no walk-off
  // MOST: the most runs they can score in an inning while you can only watch. Lift it when you do the pitching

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
      starter, closer, ph: starter.ph, velo: starter.velo, kind: starter.kind, mix: starter.mix };
  }
  const armFor = (g, inn) => (inn >= INNINGS ? g.closer : g.starter);
  const newState = (g) => Object.assign(S.newState(g), { inn: 1, half: "theirs", line: { them: [], us: [] } });
  // extra innings start with a runner on second, for both teams, as in the big leagues
  const openBases = (inn) => (inn > INNINGS ? [0, 1, 0] : [0, 0, 0]);

  /* ---------- their half: simulated until you can pitch ---------- */
  // odds for one batter: a good big-league lineup, set so an average player wins a little over half his games
  const THEIRS = [["K", 0.19], ["BB", 0.09], ["HR", 0.04], ["2B", 0.056], ["3B", 0.005], ["1B", 0.165], ["OUT", 0.454]];
  const SAY = { K: "strikeout", BB: "walk", HR: "home run", "2B": "double", "3B": "triple", "1B": "single", OUT: "out" };
  function theirHalf(g, gs) {
    const r = S.rng(`dingers-innings|${g.key}|top|${gs.inn}`), plays = [];
    let b = openBases(gs.inn), outs = 0, runs = 0, hits = 0;
    while (outs < 3) {
      let u = r(), k = "OUT"; for (const [id, p] of THEIRS) { if ((u -= p) < 0) { k = id; break; } }
      const [a1, a2, a3] = b; let n = 0;
      if (k === "K") outs++;
      else if (k === "OUT") { outs++; if (outs < 3 && a3 && r() < 0.45) { n = 1; b = [a1, a2, 0]; } } // a fly ball or grounder brings him in
      else if (k === "BB") { n = a1 && a2 && a3 ? 1 : 0; b = [1, a1 ? 1 : a2, a1 && a2 ? 1 : a3]; }
      else if (k === "1B") { const home = a2 && r() < 0.6 ? 1 : 0; n = a3 + home; b = [1, a1, a2 && !home ? 1 : 0]; }
      else if (k === "2B") { const home = a1 && r() < 0.45 ? 1 : 0; n = a3 + a2 + home; b = [0, 1, a1 && !home ? 1 : 0]; }
      else { n = a1 + a2 + a3 + (k === "HR" ? 1 : 0); b = k === "HR" ? [0, 0, 0] : [0, 0, 1]; }
      if (runs + n > MOST) { b = [a1, a2, a3]; n = 0; k = "OUT"; outs++; } // anything that would go past the cap is an out instead
      if (S.HIT[k]) hits++;
      runs += n;
      plays.push({ kind: k, runs: n, text: SAY[k] + (n ? ` (${n} in)` : "") });
    }
    return { runs, hits, plays };
  }

  // after their half: the score is in, and you come up
  function startOurs(gs, top) {
    const them = gs.line.them.concat(top.runs);
    if (gs.inn >= INNINGS && gs.us > gs.them + top.runs) {
      return { ...gs, them: gs.them + top.runs, line: { them, us: gs.line.us.slice() },
        half: "done", over: true, end: "win", skippedBottom: true };
    }
    const line = { them, us: gs.line.us.concat(0) };
    return Object.assign({}, gs, { them: gs.them + top.runs, line, half: "ours", outs: 0, b: 0, s: 0, pa: 0, runners: openBases(gs.inn) });
  }

  /* ---------- your half: sim.js plays every pitch ---------- */
  // a walk-off is only on in the last inning, and only if you aren't already ahead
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
  const nextInning = (gs) => Object.assign({}, gs, { inn: gs.inn + 1, half: "theirs" });

  const api = { INNINGS, setup, newState, armFor, theirHalf, startOurs, nextAB, play, nextInning, walkOffOn };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersInnings = api;
})(typeof self !== "undefined" ? self : this);
