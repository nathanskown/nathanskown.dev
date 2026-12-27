/* Dingers: pitching and the Home Run Derby. Rules only, no drawing. Like innings.js, it's built on the at-bat rules in
   sim.js and never changes them: the daily game doesn't use anything from here.

   Pitching, one pitch: pick a pitch and a spot, then time the release. How well you time it decides how close the ball
   comes to the spot (early sails high, late drops low). The batter then makes up his own mind:
     - he looks for a speed, from the last pitch he saw and the count, so changing speeds throws his timing off
     - the whole lineup is watching: the same pitch to the same spot, again and again, gets easier to hit
     - each kind of hitter has a strength and a weakness, and the panel tells you both
   His swing goes through sim.js, so contact, fielding and base running are the same as when you bat. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FAR = 99;

  // the arm you get for a game: four pitches each
  const KITS = [
    { kind: "Power arm", velo: 96, pitches: ["FF", "SL", "CU", "CH"] },
    { kind: "Sinkerballer", velo: 94, pitches: ["SI", "FF", "SL", "CH"] },
    { kind: "Crafty arm", velo: 92, pitches: ["FF", "CT", "CU", "CH"] },
    { kind: "Splitter artist", velo: 95, pitches: ["FF", "SP", "SL", "CU"] },
  ];
  /* the hitters. swing / chase: how often he offers at strikes and at balls. sd: how steady his timing is (smaller is
     better). slow: how badly a change of speed fools him. pow: how often he swings from the heels. lo / hi: how much
     better (below 1) or worse (above 1) his timing is on pitches down or up in the zone */
  const HITTERS = {
    slugger: { name: "Slugger", tip: "Crushes fastballs. Change speeds on him.", swing: 0.74, chase: 0.27, sd: 0.92, slow: 1.5, pow: 0.9, lo: 1, hi: 1 },
    contact: { name: "Contact hitter", tip: "Rarely misses. Work the edges for weak contact.", swing: 0.78, chase: 0.28, sd: 0.78, slow: 0.8, pow: 0.15, lo: 1, hi: 1 },
    free: { name: "Free swinger", tip: "Chases everything. You don't need strikes.", swing: 0.86, chase: 0.52, sd: 1.05, slow: 1.1, pow: 0.7, lo: 1, hi: 1 },
    patient: { name: "Patient hitter", tip: "Won't chase. Throw him strikes.", swing: 0.62, chase: 0.11, sd: 0.98, slow: 0.9, pow: 0.5, lo: 1, hi: 1 },
    low: { name: "Low-ball hitter", tip: "Loves it down. Pitch him up.", swing: 0.74, chase: 0.28, sd: 1, slow: 1, pow: 0.55, lo: 0.72, hi: 1.5 },
    high: { name: "High-ball hitter", tip: "Loves it up. Keep it down.", swing: 0.74, chase: 0.28, sd: 1, slow: 1, pow: 0.55, lo: 1.5, hi: 0.72 },
  };
  const ORDER = ["contact", "patient", "slugger", "low", "high", "free", "slugger", "free", "contact"];

  function setup(key) {
    const r = S.rng("dingers-pitching|" + key), kit = KITS[Math.floor(r() * KITS.length)], order = ORDER.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return { kind: kit.kind, velo: kit.velo, pitches: kit.pitches, ph: r() < 0.7 ? "R" : "L", hitters: order.map((id) => ({ id, bh: r() < 0.62 ? "R" : "L" })) };
  }
  // a tired arm: from your 31st pitch he slowly loses speed (up to 4 mph) and the ball strays more from where you aimed
  const FRESH = 30, SPENT = 55;
  const tiredOf = (gs) => clamp((((gs && gs.tn) || 0) - FRESH) / (SPENT - FRESH), 0, 1), lostMph = (gs) => Math.round(4 * tiredOf(gs));
  const mphOf = (arm, t, gs) => arm.velo + S.PITCHES[t].dv - lostMph(gs);

  // the batter up now. The pitch in it is only a stand-in until you let one go (see release)
  function nextAB(g, gs) {
    const arm = g.arm, h = arm.hitters[gs.tbi % arm.hitters.length];
    return { top: true, inning: "T" + gs.inn, us: gs.us, them: gs.them, outs: gs.outs, runners: gs.runners.slice(), count: `${gs.b}-${gs.s}`, b: gs.b, s: gs.s,
      ph: arm.ph, bh: h.bh, who: h.id, shift: "none", odds: {}, bi: gs.tbi, pa: gs.pa, v: g.v, park: g.park, pitch: { t: arm.pitches[0], mph: arm.velo, x: 0, z: 0.5 } };
  }

  /* ---------- letting it go ---------- */
  // aim: { t, x, z }: the pitch and the spot. x is across the plate from the catcher's side (+ toward first), in half-plates,
  // z is 0 at the knees and 1 at the top of the zone. dt: how early (negative) or late the release was, ms
  const TRUE_MS = 35, WILD_MS = 180; // dead on inside this; as wild as it gets out here
  const TOUCH = { FF: 0.85, SI: 0.95, CT: 0.95, SL: 1.05, CH: 1, SP: 1.15, CU: 1.15 }; // fastballs are easier to spot
  function release(g, gs, ab, aim, dt) {
    const r = S.rng(`dingers-pitch|${g.key}|${gs.tn}|${aim.t}|${Math.round(dt)}`), a = Math.abs(dt), m = clamp((a - TRUE_MS) / (WILD_MS - TRUE_MS), 0, 1), k = TOUCH[aim.t];
    // nobody paints the corner every time: the nearer the edge you aim, the more even a perfect release strays, and more again when he's tired
    const edge = clamp(Math.max(Math.abs(aim.x) - 0.5, Math.abs(aim.z - 0.5) * 2 - 0.5) / 0.5, 0, 1), tired = tiredOf(gs);
    const z = aim.z + (dt < 0 ? 1 : -1) * m * 0.85 * k + (r() - 0.5) * (0.14 + 0.16 * edge + 0.16 * tired) * k, x = aim.x + (r() - 0.5) * (0.16 + m * 1.1 + 0.26 * edge + 0.26 * tired) * k;
    const two = (v) => Math.round(v * 100) / 100;
    return { pitch: { t: aim.t, mph: mphOf(g.arm, aim.t, gs) + (m === 0 ? 1 : 0) + Math.round(r() * 2 - 1), x: two(clamp(x, -2.4, 2.4) * (ab.bh === "R" ? 1 : -1)), z: two(clamp(z, -0.95, 1.9)) }, true: m === 0,
      word: m === 0 ? "Right on it" : dt < 0 ? (m > 0.5 ? "Way early" : "A touch early") : m > 0.5 ? "Way late" : "A touch late" };
  }

  /* ---------- the batter's side of it ---------- */
  const SD = 230, SPEED_MS = 8; // how steady a good big-league hitter's timing is, and how far off each mph of surprise puts him
  // the speed he's looking for: mostly the last pitch he saw, and a fastball when he's ahead
  function lookFor(g, gs) {
    const seen = gs.book || [], last = seen[seen.length - 1], fb = g.arm.velo - lostMph(gs);
    if (!last) return fb - 1;
    const fbK = gs.b > gs.s ? 0.6 : 0.35;
    return last.mph * (1 - fbK) + fb * fbK;
  }
  // how well they know this one: each of your last eight pitches like it (same pitch, about the same spot) counts, recent ones more
  const BOOK = 8;
  function known(gs, t, x, z) { let n = 0; const b = gs.book || []; for (let i = 0; i < b.length; i++) { const q = b[b.length - 1 - i]; if (Math.hypot(q.x - x, q.z - z) < 0.6) n += (q.t === t ? 1 : 0.45) * (1 - i / 12); } return n; }
  // rules v9: a pitcher who lives on the corners gets found out. Once nearly all of the last eight pitches were out there, the lineup
  // moves up on the plate: 0 (mixing it up) to 1 (nothing but corners)
  function camped(g, gs) {
    const b = gs.book || []; if ((g.v || 1) < 9 || b.length < 4) return 0;
    const n = b.filter((q) => Math.abs(q.x) > 0.6 || q.z < 0.22 || q.z > 0.78).length / b.length;
    return clamp((n - 0.84) / 0.14, 0, 1) * clamp((b.length - 2) / 5, 0, 1);
  }
  function bat(g, gs, ab) {
    const camp = camped(g, gs), p = ab.pitch, H = HITTERS[ab.who], P = S.PITCHES[p.t], r = S.rng(`dingers-bat|${g.key}|${gs.tn}|${p.t}|${p.x}|${p.z}`), two = gs.s === 2;
    const side = ab.bh === "R" ? 1 : -1, rep = Math.max(0, known(gs, p.t, p.x * side, p.z) - 0.6), off = lookFor(g, gs) - p.mph, miss = S.missBy(p); // off: slower (+) or faster (-) than he was looking for
    let go;
    if (S.isStrike(p)) go = H.swing * (two ? 1.25 : gs.b === 3 ? 0.55 : !gs.b && !gs.s ? 0.68 : 0.92) * (1 - 0.2 * clamp(Math.abs(p.x) - 0.6, 0, 0.4) / 0.4);
    else { // a chase: close ones, two strikes, and breaking balls that dive out of the zone
      go = H.chase * (two ? 1.65 : gs.b === 3 ? 0.45 : 1) * (P.fam === "os" && p.z < 0.1 ? 1.45 : 1) * Math.exp(-Math.max(0, miss - 0.15) * 2) * (1 - 0.2 * Math.min(rep, 2.5));
    }
    if (r() > Math.min(go, 0.97)) return { action: "take" };
    const hgt = p.z < 0.38 ? H.lo : p.z > 0.62 ? H.hi : 1;
    const sd = SD * H.sd * hgt * Math.pow(0.72, Math.min(rep, 3)) * (P.fam === "os" ? 1.12 : 1) * (1 + clamp(p.mph - 93, 0, 6) * 0.02) * (1 - 0.12 * tiredOf(gs)) * (1 - 0.25 * camp);
    // he swings right through some of them: more on breaking stuff, hard stuff up, the edges and a speed he wasn't looking for
    const edge = clamp(Math.max(Math.abs(p.x) - 0.55, Math.abs(p.z - 0.5) * 2 - 0.55) / 0.45, 0, 1);
    const thru = (0.07 + (P.fam === "os" ? 0.07 : p.z > 0.75 ? 0.06 : 0) + 0.09 * edge * (1 - camp) + (S.isStrike(p) ? 0 : 0.2) + clamp((Math.abs(off) - 3) * 0.014 * H.slow, 0, 0.18)) * H.sd * hgt * Math.pow(0.5, Math.min(rep, 3));
    if (r() < thru) return { action: "swing", dt: Math.round((off > 0 ? -1 : 1) * (215 + r() * 40)), under: 0, side: 0, power: true, sit: null, touch: false };
    const dt = (r() + r() + r() - 1.5) * 1.15 * sd - clamp(off * SPEED_MS * H.slow, -55, 120) * Math.pow(0.7, Math.min(rep, 3)); // a slower one than he wanted: he's out in front
    return { action: "swing", dt: Math.round(dt), under: Math.round((r() - 0.5) * 120) / 100, side: 0, power: r() < H.pow * (two ? 0.6 : 1), sit: null, touch: false, rep: Math.round(Math.min(rep, 3) * 100) / 100, camp: Math.round(camp * 100) / 100 };
  }

  // one pitch to a batter: the same shape of answer as sim.js's play, with the inning and the score on your side
  function play(g, gs, ab, inp) {
    // big-league hitters handle the corners better than you do at the plate, and when they know what's coming the corner stops
    // saving you at all: he leans out and meets it nearer the middle of his swing
    const p = ab.pitch, k = S.isStrike(p) ? Math.max(0.06, 0.72 - 0.22 * Math.min(inp.rep || 0, 3) - 0.35 * (inp.camp || 0)) : 1, eff = inp.action === "swing" && k < 1 ? Object.assign({}, ab, { pitch: Object.assign({}, p, { x: p.x * k, z: 0.5 + (p.z - 0.5) * k }) }) : ab;
    const o = S.play(Object.assign({}, g, { them: FAR, startBehind: false }), Object.assign({}, gs, { us: gs.them, them: FAR, bi: gs.tbi }), eff, inp), n = o.gs, res = o.res;
    const them = gs.line.them.slice(); them[gs.inn - 1] = (them[gs.inn - 1] || 0) + res.runs;
    const t = Object.assign({ k: 0, h: 0, bb: 0, n: 0 }, gs.tally); t.n++; if (res.kind === "K" || res.kind === "KL") t.k++; if (res.hit) t.h++; if (res.kind === "BB") t.bb++;
    return { res, gs: Object.assign({}, gs, { them: gs.them + res.runs, outs: n.outs, runners: n.runners, b: n.b, s: n.s, pa: n.pa, tbi: n.bi, tn: gs.tn + 1, tally: t, line: { them, us: gs.line.us },
      book: (gs.book || []).concat({ t: p.t, mph: p.mph, x: p.x * (ab.bh === "R" ? 1 : -1), z: p.z }).slice(-BOOK),
      seen: res.paEnd ? [] : (gs.seen || []).concat({ t: ab.pitch.t, mph: ab.pitch.mph, x: ab.pitch.x, z: ab.pitch.z, k: res.kind }) }) };
  }

  /* ---------- the Home Run Derby ----------
     Ten outs. Any swing that isn't a home run is one; letting a pitch go by is free. Every fifth swing is at a gold ball, and a
     homer off it counts twice (by swings, so there's nothing to gain by waiting: a gold ball you let go stays gold). Pitches are grooved and slow, in one of the eight parks */
  const D = { OUTS: 10, GOLD: 5 };
  function derbySetup(key) { const b = S.challenge(key); return { key, title: "Home Run Derby", goal: "Ten outs", inn: 1, us: 0, them: FAR, outs: 0, runners: [0, 0, 0], count: [0, 0], lineup: [b.lineup[0]], startBehind: false, v: b.v, park: b.park, ph: "R", velo: 84, kind: "Batting practice", mix: { FF: 100 } }; }
  const derbyState = () => ({ us: 0, them: FAR, outs: 0, runners: [0, 0, 0], b: 0, s: 0, bi: 0, pa: 0, n: 0, over: false, end: null, h: "", hr: 0, score: 0, far: 0, feet: 0, run: 0, bestRun: 0 });
  function derbyAB(g, gs) {
    const r = S.rng(`dingers-derby|${g.key}|${gs.n}`), two = (v) => Math.round(v * 100) / 100;
    return { inning: "B1", us: gs.score, them: 0, outs: 0, runners: [0, 0, 0], count: "0-0", b: 0, s: 0, ph: g.ph, bh: g.lineup[0], shift: "none", odds: { FF: 100 }, bi: 0, pa: gs.n, v: g.v, park: g.park, gold: (gs.outs + gs.hr) % D.GOLD === D.GOLD - 1,
      pitch: { t: "FF", mph: 82 + Math.floor(r() * 6), x: two((r() - 0.5) * 0.7), z: two(0.35 + r() * 0.35) } };
  }
  // grooved pitches, so it's all you: on time makes it loud, and a tap a little under the ball gives it the right loft. The
  // rest is the luck of the barrel. The button swings with the loft built in, a shade less squarely than a good tap
  function derbyHit(g, gs, ab, inp) {
    const p = ab.pitch, r = S.rng(`dingers-derby|${g.key}|${gs.n}|${inp.dt}|${inp.under}`), a = Math.abs(inp.dt), qt = clamp(1 - Math.max(0, a - 35) / 190, 0, 1);
    const u = inp.under == null ? 0.2 + (r() - 0.5) * 0.3 : clamp(inp.under, -1.4, 1.4), aim = clamp(1 - Math.max(0, Math.abs(u - 0.2) - 0.18) * 0.9, 0, 1), J = r() + r() - 1, q = qt * aim;
    const base = { hit: false, runs: 0, contact: { x: p.x, z: p.z }, paEnd: false, q: Math.round(q * 100) / 100, timingWord: S.timingWord(inp.dt, inp.touch, 1), ev: null, la: null, dist: null, spray: null };
    if (q < 0.22) return Object.assign(base, { kind: "SW", banner: "Swing and a miss", label: "Swing and a miss", contact: null });
    const ev = Math.round((84 + 31 * Math.pow(q, 0.9) - (inp.under == null ? 3 : 0) - 11 * Math.pow(r(), 2.2)) * 10) / 10, la = Math.round(29 + J * 14 + (u - 0.2) * 42 + (p.z - 0.5) * 4);
    const spray = clamp(inp.dt * 0.24 + p.x * 7 + (inp.side || 0) * 4, -62, 62);
    if (Math.abs(spray) > 45 || la > 72) return Object.assign(base, { kind: "F", why: la > 72 ? "popped back" : inp.dt < 0 ? "pulled foul" : "sliced foul", banner: "Foul ball", label: "Foul ball", spray });
    const PK = S.parks, fa = ab.bh === "L" ? -spray : spray, dist = Math.round(S.carry(ev, la, ab.v) * (g.park ? PK.byId[g.park].carry : 1)), gone = la >= 10 && dist >= (g.park ? PK.clearDist(g.park, fa, la) : S.wall(spray));
    return Object.assign(base, { kind: gone ? "HR" : "OUT", banner: gone ? "Home run" : "Out", label: gone ? "Home run" : la < 10 ? "On the ground" : la > 48 ? "Popped up" : "Not enough", hit: gone, ev, la, dist, spray });
  }
  // the daily derby: one park and one run of pitches a day, the same for everyone (shuffled on its own, so it is rarely the park of the daily jam)
  const derbyDaily = (date) => { const p = new Date(Date.parse(date + "T00:00:00Z") + 4 * 864e5).toISOString().slice(0, 10); return `derby-${date}@${S.parks.forDay(p)}`; };
  // a whole round from its swings alone, so the leaderboard can work the score out for itself. tape: a number is that many
  // pitches let go by, and [how early or late, how far under, how far to the side] is a swing
  const derbyTape = (inps) => { const t = []; for (const i of inps) { if (i.action === "take") { if (typeof t[t.length - 1] === "number") t[t.length - 1]++; else t.push(1); } else t.push([i.dt, i.under == null ? null : i.under, i.side || 0]); } return t; };
  function derbyReplay(key, tape) {
    const g = derbySetup(key); let gs = derbyState();
    for (const e of tape) {
      if (gs.over) return null; // nothing can come after the last out
      if (typeof e === "number") { if (!(Number.isInteger(e) && e > 0 && e < 2000)) return null; gs = Object.assign({}, gs, { n: gs.n + e, pa: gs.pa + e }); continue; }
      if (!Array.isArray(e) || !Number.isFinite(e[0]) || Math.abs(e[0]) > 2000 || !(e[1] === null || Number.isFinite(e[1])) || !Number.isFinite(e[2])) return null;
      gs = derbyPlay(g, gs, derbyAB(g, gs), { action: "swing", dt: e[0], under: e[1], side: e[2] }).gs;
    }
    return gs;
  }
  function derbyPlay(g, gs, ab, inp) {
    const n = Object.assign({}, gs, { n: gs.n + 1, pa: gs.pa + 1 });
    if (inp.action === "take") return { res: { kind: "B", banner: "Let it go", label: "Let it go", hit: false, runs: 0, ev: null, la: null, dist: null, spray: null, contact: null, paEnd: false }, pts: 0, gs: n };
    const res = derbyHit(g, gs, ab, inp);
    if (res.kind === "HR") { n.hr++; n.score += ab.gold ? 2 : 1; n.far = Math.max(gs.far, res.dist); n.feet += res.dist; n.run++; n.bestRun = Math.max(gs.bestRun, n.run); }
    else { n.outs++; n.run = 0; if (n.outs >= D.OUTS) { n.over = true; n.end = "done"; } }
    return { res, pts: 0, gs: n };
  }

  const api = { KITS, HITTERS, TRUE_MS, WILD_MS, setup, mphOf, tiredOf, lostMph, known, nextAB, release, bat, play, derby: { OUTS: D.OUTS, GOLD: D.GOLD, setup: derbySetup, newState: derbyState, nextAB: derbyAB, play: derbyPlay, daily: derbyDaily, tape: derbyTape, replay: derbyReplay } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersPitching = api;
})(typeof self !== "undefined" ? self : this);
