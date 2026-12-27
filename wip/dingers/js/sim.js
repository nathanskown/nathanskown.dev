/* Dingers: the rules. The daily challenge, the pitcher's choices, the contact model and the score.
   Everything here is deterministic: the same day and the same inputs always give the same pitches and results,
   so every player faces exactly the same jam and is judged the same way. No randomness, no network. */
(function (root) {
  "use strict";
  // rules v4: the day's ballpark (parks.js). In the browser it loads first; in node it's required beside this file
  const PK = root.DingersParks || (typeof require === "function" ? require("./parks.js") : null);

  // strike zone in feet: half-width of the plate plus a ball, bottom and top of an average zone
  const ZONE = { hw: 0.83, bot: 1.6, top: 3.4 };

  /* fam: fb (fastballs) or os (off-speed and breaking). bx/bz: how far (ft) the pitch breaks over the last part of
     its flight, glove side and up positive. trail: the colour of the read trail in the first third of the flight.
     Every pitch has its own trail colour, so a good read is always possible. */
  const PITCHES = {
    FF: { name: "Four-seam fastball", short: "Fastball", fam: "fb", bx: 0, bz: -0.25, dv: 0, trail: "#ffffff", look: "white streak" },
    SI: { name: "Sinker", short: "Sinker", fam: "fb", bx: -0.95, bz: -0.85, dv: -1, trail: "#5dff8a", look: "green streak" },
    CT: { name: "Cutter", short: "Cutter", fam: "fb", bx: 0.55, bz: -0.45, dv: -4, trail: "#b98bff", look: "violet streak" },
    SL: { name: "Slider", short: "Slider", fam: "os", bx: 1.35, bz: -0.9, dv: -9, trail: "#ff4747", look: "red streak" },
    CU: { name: "Curveball", short: "Curve", fam: "os", bx: 0.55, bz: -2.3, dv: -15, trail: "#ffad1f", look: "orange streak" },
    CH: { name: "Changeup", short: "Changeup", fam: "os", bx: -0.85, bz: -1.4, dv: -9, trail: "#33c4ff", look: "blue streak" },
    SP: { name: "Splitter", short: "Splitter", fam: "os", bx: -0.2, bz: -1.9, dv: -8, trail: "#ff5fd2", look: "pink streak" },
  };

  // what you can sit on before a pitch (optional): guess right and the timing window opens up
  const SITS = [
    { id: null, label: "No guess", key: "1" },
    { id: "fb", label: "Sit fastball", key: "2" },
    { id: "os", label: "Sit off-speed", key: "3" },
  ];

  const SHIFTS = { none: "Normal defense", in: "Infield in", deep: "No-doubles defense" };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- a small seeded random source, so a day is the same for everyone ---------- */
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = typeof seed === "number" ? seed : hash(String(seed));
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pickW = (r, items) => { const tot = items.reduce((a, b) => a + b.w, 0); let x = r() * tot; for (const it of items) { x -= it.w; if (x <= 0) return it; } return items[items.length - 1]; };

  // flight time in seconds: hard stuff 1.2 s, a slow curve 2.0 s
  function flightTime(p) { return clamp(1.2 + (97 - p.mph) * 0.04, 1.2, 2.0); }

  function isStrike(p) { return Math.abs(p.x) <= 1 && p.z >= 0 && p.z <= 1; }
  function missBy(p) { // how far outside the zone, in zone units
    const dx = Math.max(0, Math.abs(p.x) - 1), dz = Math.max(0, -p.z, p.z - 1);
    return Math.hypot(dx, dz);
  }

  /* World coordinates (feet): x across the plate from the catcher's view (+ = first-base side), y from the plate
     toward the mound, z height. The pitch is described relative to the batter (x: -1 inside edge, +1 outer edge;
     z: 0 bottom of the zone, 1 top). */
  function worldTarget(ab) {
    const p = ab.pitch;
    const side = ab.bh === "R" ? 1 : -1; // RHH stands on the catcher's left, so his inside edge is -x
    return { x: p.x * ZONE.hw * side, y: 1.2, z: ZONE.bot + p.z * (ZONE.top - ZONE.bot) };
  }
  function release(ab) { return { x: ab.ph === "R" ? -1.9 : 1.9, y: 54, z: 5.9 }; }
  // position at s in [0,1] of the flight: heads for (target - break) and bends into the target late
  function pitchPos(ab, s) {
    const r = release(ab), t = worldTarget(ab), P = PITCHES[ab.pitch.t];
    const gx = (ab.ph === "R" ? 1 : -1) * P.bx, gz = P.bz;
    const e = s * s; // break grows late
    return { x: r.x + (t.x - gx - r.x) * s + gx * e, y: r.y + (t.y - r.y) * s, z: r.z + (t.z - gz - r.z) * s + gz * e };
  }

  const swingType = (inp) => (!inp.power ? "contact" : inp.lift ? "lift" : "power");
  /* ---------- timing ---------- */
  // a flat "perfect" window, then a slope to nothing. Sitting on the right pitch family widens both; a wrong guess
  // narrows them by less than a right one widens them, so an informed guess is worth making.
  const SIT_RIGHT = 1.4, SIT_WRONG = 0.88;
  // rules v4 (from SURPRISE_FROM): a guess pays by how bold it was. Sitting on the family he throws most is a small
  // edge; sitting on the one he rarely throws, and being right, is a big one. A wrong guess costs a little more.
  // Without this, "always sit on the bigger bar" was free: +10 points of win rate for no thought (Round 11 sims).
  // A wrong guess has to weaken contact, not just shrink the window: a miss is often cheaper than an easy out, so with
  // the window alone a coin-flip guess still paid (+3 points of win rate). Tuned so a blind guess is worth about
  // nothing and reading the mix is worth about 3 points.
  const SIT_BASE = 0.3, SIT_BOLD = 0.3, SIT_WRONG4 = 0.65, FOOLED_EV = 0.93;
  // the share (0..1) of the pitcher's mix in this count that belongs to one family
  function famShare(ab, fam) {
    if (!ab || !ab.odds) return 0.5;
    let f = 0, t = 0; for (const k in ab.odds) { t += ab.odds[k]; if (PITCHES[k].fam === fam) f += ab.odds[k]; }
    return t ? f / t : 0.5;
  }
  const sitFactor = (sit, t, ab) => {
    if (!sit) return 1;
    if (ab && (ab.v || 1) >= 4) return sit === PITCHES[t].fam ? 1 + SIT_BASE + SIT_BOLD * (1 - famShare(ab, sit)) : SIT_WRONG4;
    return sit === PITCHES[t].fam ? SIT_RIGHT : SIT_WRONG;
  };
  // how much a swing's guess and swing type stretch the timing window (inp: { sit, power }). Pass ab for rules v4.
  const winFactor = (inp, t, ab) => sitFactor(inp.sit, t, ab) * (inp.power === false ? 1.2 : 1);
  // one window for every device, so a phone and a laptop play the same game and share cards compare fairly
  function perfectWin(touch, sitF) { return 48 * (sitF || 1); }
  function timingQ(dt, touch, sitF) { return clamp(1 - Math.max(0, Math.abs(dt) - perfectWin(touch, sitF)) / (150 * (sitF || 1)), 0, 1); }
  function timingWord(dt, touch, sitF) {
    const a = Math.abs(dt);
    if (a <= perfectWin(touch, sitF)) return "On time";
    const w = a < 90 ? "A touch " : a < 170 ? "" : "Way ";
    return w + (dt < 0 ? "early" : "late");
  }

  const CARRY = 6.8; // feet of carry per mph over 40: tuned so about 1 ball in play in 20 leaves the park
  const wall = (spray) => 400 - 70 * Math.min(1, Math.abs(spray) / 45);
  const CARRY2 = 6.62; // from Dec 16 2026: a little less carry, so homers are about 1 ball in play in 22
  function carry(ev, la, v) {
    if (la <= 0) return Math.max(40, ev * 1.25);
    return Math.max(30, (ev - 40) * (v >= 2 ? CARRY2 : CARRY) * Math.pow(Math.sin((2 * Math.min(la, 89) * Math.PI) / 180), 0.6));
  }

  /* ---------- the daily challenge ---------- */
  // late-game jams. ahead: how many runs the other team leads by. Bottom of the inning, so a lead wins it on the spot.
  // A day's jam must never change once the day has begun (friends compare the same day), so every edit to the list
  // ships as a new era that starts on a future date. Never edit a list whose era has started: add a new one.
  // launch day, Dec 13 2026
  const JAMS_0 = [
    { inn: 9, ahead: 1, runners: [0, 1, 0], outs: 2, title: "Down one, tying run on second, two outs" },
    { inn: 9, ahead: 2, runners: [1, 1, 0], outs: 1, title: "Down two, two on, one out" },
    { inn: 9, ahead: 0, runners: [0, 0, 0], outs: 0, title: "Tied in the ninth, leading off" },
    { inn: 9, ahead: 3, runners: [1, 1, 1], outs: 2, title: "Down three, bases loaded, two outs" },
    { inn: 10, ahead: 0, runners: [0, 1, 0], outs: 0, title: "Extra innings, runner on second" },
    { inn: 9, ahead: 1, runners: [0, 0, 1], outs: 1, title: "Down one, tying run on third, one out" },
    { inn: 9, ahead: 2, runners: [1, 0, 0], outs: 0, title: "Down two, runner on first, nobody out" },
    { inn: 9, ahead: 1, runners: [0, 0, 0], outs: 1, title: "Down one, bases empty, one out" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 2, count: [1, 2], title: "Down one, two on, two outs, down to your last strike" },
    { inn: 11, ahead: 1, runners: [0, 1, 0], outs: 0, title: "Down one in the eleventh, runner on second" },
    { inn: 9, ahead: 2, runners: [0, 1, 1], outs: 2, title: "Down two, both in scoring position, two outs" },
    { inn: 9, ahead: 0, runners: [1, 0, 1], outs: 1, title: "Tied, first and third, one out" },
  ];
  // Dec 14 2026
  const JAMS_1 = [
{ inn: 9, ahead: 0, runners: [0, 0, 0], outs: 0, title: "Tied in the ninth, leading off", short: "Tied, leading off the 9th" },
    { inn: 10, ahead: 0, runners: [0, 1, 0], outs: 1, title: "Tied in the tenth, runner on second, one out", short: "Tied in the 10th, runner on 2nd, 1 out" },
    { inn: 9, ahead: 0, runners: [1, 0, 0], outs: 1, title: "Tied, runner on first, one out", short: "Tied, runner on 1st, 1 out" },
    { inn: 11, ahead: 1, runners: [0, 1, 0], outs: 0, title: "Down one in the eleventh, runner on second", short: "Down 1 in the 11th, runner on 2nd" },
    { inn: 9, ahead: 2, runners: [0, 1, 1], outs: 1, title: "Down two, second and third, one out", short: "Down 2, runners on 2nd and 3rd, 1 out" },
    { inn: 9, ahead: 2, runners: [1, 1, 1], outs: 1, title: "Down two, bases loaded, one out", short: "Down 2, bases loaded, 1 out" },
    { inn: 9, ahead: 1, runners: [0, 0, 1], outs: 0, title: "Down one, runner on third, nobody out", short: "Down 1, runner on 3rd, 0 outs" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 1, title: "Down one, first and second, one out", short: "Down 1, runners on 1st and 2nd, 1 out" },
    { inn: 9, ahead: 1, runners: [0, 1, 0], outs: 1, title: "Down one, tying run on second, one out", short: "Down 1, runner on 2nd, 1 out" },
    { inn: 9, ahead: 1, runners: [1, 1, 1], outs: 2, count: [1, 0], title: "Down one, bases loaded, two outs, 1-0 count", short: "Down 1, bases loaded, 2 outs, 1-0" },
    { inn: 9, ahead: 0, runners: [0, 1, 0], outs: 2, count: [1, 0], title: "Tied, winning run on second, two outs, 1-0 count", short: "Tied, runner on 2nd, 2 outs, 1-0" },
    { inn: 9, ahead: 1, runners: [1, 0, 1], outs: 1, title: "Down one, first and third, one out", short: "Down 1, runners on 1st and 3rd, 1 out" },
  ];
  // from Dec 15 2026: steadier difficulty (no two-out days, counts that even out the hardest and easiest jams)
  const JAMS = [
    { inn: 9, ahead: 0, runners: [0, 0, 0], outs: 0, count: [1, 1], title: "Tied in the ninth, leading off, 1-1 count", short: "Tied, leading off the 9th, 1-1" },
    { inn: 10, ahead: 0, runners: [0, 1, 0], outs: 1, count: [0, 2], title: "Tied in the tenth, runner on second, one out, 0-2 count", short: "Tied in the 10th, runner on 2nd, 1 out, 0-2" },
    { inn: 9, ahead: 0, runners: [1, 0, 0], outs: 1, count: [0, 1], title: "Tied, runner on first, one out, 0-1 count", short: "Tied, runner on 1st, 1 out, 0-1" },
    { inn: 11, ahead: 1, runners: [0, 1, 0], outs: 0, count: [0, 2], title: "Down one in the eleventh, runner on second, 0-2 count", short: "Down 1 in the 11th, runner on 2nd, 0-2" },
    { inn: 9, ahead: 2, runners: [0, 1, 1], outs: 0, title: "Down two, second and third, nobody out", short: "Down 2, runners on 2nd and 3rd, 0 outs" },
    { inn: 9, ahead: 2, runners: [1, 1, 1], outs: 1, title: "Down two, bases loaded, one out", short: "Down 2, bases loaded, 1 out" },
    { inn: 9, ahead: 1, runners: [0, 0, 1], outs: 1, count: [2, 0], title: "Down one, runner on third, one out, 2-0 count", short: "Down 1, runner on 3rd, 1 out, 2-0" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 1, count: [3, 1], title: "Down one, first and second, one out, 3-1 count", short: "Down 1, runners on 1st and 2nd, 1 out, 3-1" },
    { inn: 9, ahead: 1, runners: [0, 1, 0], outs: 0, title: "Down one, tying run on second, nobody out", short: "Down 1, runner on 2nd, 0 outs" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 0, count: [0, 2], title: "Down one, first and second, nobody out, 0-2 count", short: "Down 1, runners on 1st and 2nd, 0 outs, 0-2" },
    { inn: 12, ahead: 1, runners: [0, 1, 0], outs: 0, count: [1, 0], title: "Down one in the twelfth, runner on second, nobody out, 1-0 count", short: "Down 1 in the 12th, runner on 2nd, 0 outs, 1-0" },
    { inn: 9, ahead: 1, runners: [1, 0, 1], outs: 1, count: [0, 2], title: "Down one, first and third, one out, 0-2 count", short: "Down 1, runners on 1st and 3rd, 1 out, 0-2" },
  ];
  // from Dec 16 2026, with the sharper fielding (FIELD_FROM): the same twelve slots in the same deck order, each eased
  // (an extra runner, one fewer out, or a friendlier count) so every jam stays about as winnable as before
  const JAMS_2 = [
    { inn: 9, ahead: 0, runners: [1, 0, 0], outs: 0, count: [1, 2], title: "Tied in the ninth, runner on first, nobody out, 1-2 count", short: "Tied, runner on 1st, 0 outs, 1-2" },
    { inn: 10, ahead: 0, runners: [0, 1, 0], outs: 1, count: [1, 0], title: "Tied in the tenth, runner on second, one out, 1-0 count", short: "Tied in the 10th, runner on 2nd, 1 out, 1-0" },
    { inn: 9, ahead: 0, runners: [1, 0, 0], outs: 1, count: [2, 0], title: "Tied, runner on first, one out, 2-0 count", short: "Tied, runner on 1st, 1 out, 2-0" },
    { inn: 11, ahead: 1, runners: [1, 1, 0], outs: 0, count: [1, 2], title: "Down one in the eleventh, first and second, nobody out, 1-2 count", short: "Down 1 in the 11th, runners on 1st and 2nd, 0 outs, 1-2" },
    { inn: 9, ahead: 2, runners: [1, 1, 1], outs: 0, title: "Down two, bases loaded, nobody out", short: "Down 2, bases loaded, 0 outs" },
    { inn: 9, ahead: 1, runners: [1, 1, 1], outs: 1, count: [0, 2], title: "Down one, bases loaded, one out, 0-2 count", short: "Down 1, bases loaded, 1 out, 0-2" },
    { inn: 9, ahead: 1, runners: [0, 0, 1], outs: 0, count: [1, 2], title: "Down one, runner on third, nobody out, 1-2 count", short: "Down 1, runner on 3rd, 0 outs, 1-2" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 0, count: [0, 1], title: "Down one, first and second, nobody out, 0-1 count", short: "Down 1, runners on 1st and 2nd, 0 outs, 0-1" },
    { inn: 9, ahead: 1, runners: [1, 0, 1], outs: 0, count: [0, 2], title: "Down one, first and third, nobody out, 0-2 count", short: "Down 1, runners on 1st and 3rd, 0 outs, 0-2" },
    { inn: 9, ahead: 1, runners: [0, 1, 1], outs: 1, count: [0, 2], title: "Down one, second and third, one out, 0-2 count", short: "Down 1, runners on 2nd and 3rd, 1 out, 0-2" },
    { inn: 12, ahead: 0, runners: [0, 1, 0], outs: 1, count: [0, 2], title: "Tied in the twelfth, runner on second, one out, 0-2 count", short: "Tied in the 12th, runner on 2nd, 1 out, 0-2" },
    { inn: 9, ahead: 1, runners: [1, 0, 1], outs: 1, count: [1, 1], title: "Down one, first and third, one out, 1-1 count", short: "Down 1, runners on 1st and 3rd, 1 out, 1-1" },
  ];
  // from Dec 18 2026: a 24-jam deck, so a jam comes back every few weeks instead of every week or two. The twelve above
  // plus twelve new ones, five of them with two outs (counts set so a day is about as winnable as before)
  const JAMS_3 = JAMS_2.concat([
    { inn: 9, ahead: 2, runners: [0, 1, 1], outs: 0, count: [2, 1], title: "Down two, second and third, nobody out, 2-1 count", short: "Down 2, runners on 2nd and 3rd, 0 outs, 2-1" },
    { inn: 9, ahead: 1, runners: [0, 1, 0], outs: 0, count: [1, 1], title: "Down one, tying run on second, nobody out, 1-1 count", short: "Down 1, runner on 2nd, 0 outs, 1-1" },
    { inn: 9, ahead: 0, runners: [0, 0, 1], outs: 2, count: [2, 1], title: "Tied, runner on third, two outs, 2-1 count", short: "Tied, runner on 3rd, 2 outs, 2-1" },
    { inn: 9, ahead: 0, runners: [1, 1, 0], outs: 2, count: [2, 1], title: "Tied, first and second, two outs, 2-1 count", short: "Tied, runners on 1st and 2nd, 2 outs, 2-1" },
    { inn: 9, ahead: 1, runners: [1, 1, 0], outs: 1, count: [3, 1], title: "Down one, first and second, one out, 3-1 count", short: "Down 1, runners on 1st and 2nd, 1 out, 3-1" },
    { inn: 9, ahead: 0, runners: [0, 0, 0], outs: 0, count: [3, 1], title: "Tied in the ninth, leading off, 3-1 count", short: "Tied, leading off the 9th, 3-1" },
    { inn: 10, ahead: 1, runners: [0, 1, 0], outs: 0, title: "Down one in the tenth, runner on second, nobody out", short: "Down 1 in the 10th, runner on 2nd, 0 outs" },
    { inn: 11, ahead: 1, runners: [0, 1, 1], outs: 2, count: [3, 0], title: "Down one in the eleventh, second and third, two outs, 3-0 count", short: "Down 1 in the 11th, runners on 2nd and 3rd, 2 outs, 3-0" },
    { inn: 9, ahead: 2, runners: [1, 1, 1], outs: 1, count: [2, 1], title: "Down two, bases loaded, one out, 2-1 count", short: "Down 2, bases loaded, 1 out, 2-1" },
    { inn: 9, ahead: 0, runners: [1, 1, 1], outs: 2, count: [3, 2], title: "Tied, bases loaded, two outs, full count", short: "Tied, bases loaded, 2 outs, 3-2" },
    { inn: 13, ahead: 0, runners: [0, 1, 0], outs: 2, count: [3, 0], title: "Tied in the thirteenth, runner on second, two outs, 3-0 count", short: "Tied in the 13th, runner on 2nd, 2 outs, 3-0" },
    { inn: 9, ahead: 0, runners: [1, 0, 1], outs: 1, count: [0, 2], title: "Tied, first and third, one out, 0-2 count", short: "Tied, runners on 1st and 3rd, 1 out, 0-2" },
  ]);
  // closers. velo is the fastball; the other pitches are slower by their dv
  const CLOSERS = [
    { kind: "Flamethrower", velo: 99, mix: { FF: 62, SL: 38 } },
    { kind: "Sinkerballer", velo: 96, mix: { SI: 50, SL: 30, CH: 20 } },
    { kind: "Splitter closer", velo: 97, mix: { FF: 55, SP: 45 } },
    { kind: "Big curve", velo: 95, mix: { FF: 52, CU: 34, CH: 14 } },
    { kind: "Cutter specialist", velo: 94, mix: { CT: 56, CU: 24, FF: 20 } },
    { kind: "Four-pitch closer", velo: 96, mix: { FF: 40, SL: 25, CH: 20, CU: 15 } },
  ];

  // deck: the day the shuffled deal counts from. An era that swaps jams slot for slot keeps dealing where the last left off
  const JAM_ERAS = [{ from: "", jams: JAMS_0 }, { from: "2026-12-14", jams: JAMS_1 }, { from: "2026-12-15", jams: JAMS }, { from: "2026-12-16", deck: "2026-12-15", jams: JAMS_2 }, { from: "2026-12-18", jams: JAMS_3, seed: "dingers-deck-14" }];
  const jamsFor = (key) => { let l = JAM_ERAS[0].jams, from = "", dk = "", seed = DECK_SEED; for (const e of JAM_ERAS) if (key >= e.from) { l = e.jams; from = e.from; dk = e.deck || e.from; seed = e.seed || DECK_SEED; } return { l, from, deck: dk, seed }; };
  // From Dec 15 2026 the jams are dealt like a shuffled deck: every jam once, in a fresh order, before any repeats
  // (and no jam back within four days across decks). Practice games and the older eras draw at random.
  const DECK_FROM = "2026-12-15", DECK_SEED = "dingers-deck-1";
  // From Dec 16 2026 the fielders are sharper: fewer grounders find holes, fewer liners and bloops drop, and the ball
  // carries a little less, so about 3 balls in play in 10 fall for hits, like real baseball. Earlier days keep the
  // rules they were played under (saved games replay the same); practice uses the new ones.
  const FIELD_FROM = "2026-12-16";
  // From Dec 17 2026 (rules v3) the read pays on its own: a right guess that puts the ball in play is squared up
  // better (+6% exit velocity) and scores a "Read it" bonus, and the situation can ask for one swing type (a runner on
  // third with fewer than two outs wants Lift for the sac fly; two strikes want Contact) with a "Smart swing" bonus.
  // A wrong guess still costs only the narrower window. Earlier days keep the rules they were played under.
  const READ_FROM = "2026-12-17", READ_EV = 1.03, READ_PTS = 25, SMART_PTS = 15;
  // rules v4: the read bonus scales with how bold the guess was (see SIT_BOLD). It starts the day v3 would have, so
  // no daily was ever played under v3's free guess. parks.js START must be the same day.
  const SURPRISE_FROM = "2026-12-17";
  // rules v5: wall-ball hits in deep parks (see inPlay). Ships before the first park day, so no past day changes;
  // if it ships later, set this to the first day after it goes live.
  const WALLBALL_FROM = "2026-12-17";
  // rules v6: the infield comes in only when the runner on third is the tying or winning run. Down two or more he isn't
  // the run that matters, so the infield stays back and a grounder scores him. Like the 24-jam deck, it starts the first
  // day nobody has played; if it ships later, move both dates to the first day after it goes live.
  const INFIELD_FROM = "2026-12-18";
  // rules v7: a hit that ends the game is scored by the real rule (Official Baseball Rule 9.06(f)): the batter gets only as
  // many bases as the winning run needed, so it's a single with that run on third and at most a double from second. Home
  // runs count in full. If it ships late, move only this date to the first day after it goes live.
  const WALKOFF_FROM = "2026-12-18";
  // rules v8: a ball caught deep is a deep fly however high it went. Before, anything above 45 degrees was "Popped up", so a
  // 400-footer neither scored the runner from third nor cleared the wall, and a deep liner that was caught scored nobody.
  // On a really deep one the runner on second moves up too. If it ships late, move only this date to the first day after it goes live.
  const DEEPFLY_FROM = "2026-12-18";
  // rules v9: truer baseball, the same in every mode. Runners go from first to third on singles to the right side, a firm
  // grounder gets only the lead runner at second, with the infield in the defense throws home instead of trading the run for a
  // double play, a hitter sees the ball a touch better from an opposite-handed pitcher (and a touch worse from the same side),
  // and practice, Three Innings and Career use the daily's strike rates. If it ships late, move only this date to the first
  // day after it goes live, then rerun tools/dingers-even.cjs.
  const LOGIC_FROM = "2027-01-01", PLATOON_OPP = 1.0055, PLATOON_SAME = 0.9955;
  const readEV = (ab, fam) => ((ab.v || 1) >= 4 ? 1 + 0.06 * (1 - famShare(ab, fam)) : READ_EV);
  const readPts = (ab, fam) => ((ab.v || 1) >= 4 ? Math.round(10 + 40 * (1 - famShare(ab, fam))) : READ_PTS);
  // the one decision the situation asks for before the pitch (rules v3 and practice); null when there's nothing to ask
  function approach(ab) {
    if (!ab || (ab.v || 1) < 3) return null;
    if (ab.runners && ab.runners[2] && ab.outs < 2) return { want: "lift", tag: "Sac fly", q: `Runner on third, ${ab.outs ? "one out" : "nobody out"}: a fly ball scores him. Lift?` };
    if ((ab.s || 0) >= 2) return { want: "contact", tag: "2 strikes", q: "Two strikes: protect the plate. Contact?" };
    return null;
  }
  // from EVEN_FROM no day is close to a sure thing or close to hopeless: a good hitter wins between about a quarter and three
  // quarters of the time. The jam stays the one the deck dealt. On the days listed (about one in seven, found by simulating
  // every day with tools/dingers-even.cjs) a different closer and first pitch are drawn: this many draws along.
  // Never change an entry once its day has come
  const EVEN_FROM = "2026-12-20";
  const EVEN = {"2026-12-25":1,"2026-12-29":1,"2027-01-01":1,"2027-01-04":1,"2027-01-14":1,"2027-01-15":1,"2027-01-24":1,"2027-01-31":1,"2027-02-06":3,"2027-02-11":2,"2027-02-13":1,"2027-02-19":1,"2027-02-20":4,"2027-03-03":1,"2027-03-04":1,"2027-03-05":1,"2027-03-06":1,"2027-03-11":1,"2027-03-12":1,"2027-03-21":1,"2027-04-04":1,"2027-04-10":2,"2027-04-12":1,"2027-04-16":1,"2027-04-19":1,"2027-04-25":1,"2027-04-26":1,"2027-05-03":1,"2027-05-04":1,"2027-05-08":4,"2027-05-17":1,"2027-05-18":1,"2027-05-23":3,"2027-05-24":1,"2027-05-30":1,"2027-06-21":1,"2027-06-28":1,"2027-07-02":2,"2027-07-08":1,"2027-08-01":6,"2027-08-02":1,"2027-08-05":1,"2027-08-07":1,"2027-08-13":1,"2027-08-21":8,"2027-08-24":1,"2027-08-26":1,"2027-09-03":1,"2027-09-13":1,"2027-09-18":1,"2027-09-22":1,"2027-09-25":1,"2027-09-27":1,"2027-09-29":1,"2027-10-02":1,"2027-10-06":2,"2027-10-16":1,"2027-10-27":1,"2027-11-03":1,"2027-11-08":2,"2027-11-14":1,"2027-11-21":1,"2027-11-22":2,"2027-11-29":1,"2027-12-06":1,"2027-12-08":1,"2027-12-09":1,"2027-12-11":2,"2027-12-16":1,"2027-12-20":2,"2027-12-29":1,"2027-12-30":1,"2028-01-05":1,"2028-01-08":7,"2028-01-09":1,"2028-01-11":1,"2028-01-17":1,"2028-01-19":1,"2028-02-02":2,"2028-02-17":1,"2028-03-15":1,"2028-03-21":1,"2028-03-30":1,"2028-04-01":1,"2028-04-03":1,"2028-04-13":1,"2028-04-24":4,"2028-05-15":1,"2028-05-17":1,"2028-06-18":1,"2028-06-19":1,"2028-06-27":3,"2028-06-28":1,"2028-07-02":1,"2028-07-08":1,"2028-07-15":1,"2028-07-17":3,"2028-07-20":1,"2028-07-29":1,"2028-08-18":1,"2028-09-06":1,"2028-09-11":2,"2028-09-17":2,"2028-10-08":3,"2028-10-09":1,"2028-10-17":4,"2028-10-22":1,"2028-10-25":2,"2028-11-12":1,"2028-11-15":2,"2028-11-16":1,"2028-11-25":1,"2028-12-05":1,"2028-12-19":1,"2028-12-21":3,"2028-12-22":1,"2028-12-25":1,"2029-01-13":1,"2029-01-16":3,"2029-01-18":3,"2029-02-09":2,"2029-02-11":1,"2029-02-25":1,"2029-03-05":1,"2029-03-06":1,"2029-03-10":2,"2029-03-12":1,"2029-03-22":1,"2029-03-25":2,"2029-03-30":2,"2029-04-02":1,"2029-04-03":1,"2029-04-12":1,"2029-04-25":1,"2029-04-28":4,"2029-05-02":2,"2029-05-04":1,"2029-05-12":1,"2029-05-14":1,"2029-05-20":1,"2029-05-24":1,"2029-05-30":2,"2029-06-06":1,"2029-06-08":2,"2029-06-17":2,"2029-06-24":1,"2029-06-25":2,"2029-06-29":2,"2029-07-02":1,"2029-07-09":1,"2029-07-17":2,"2029-07-26":2,"2029-07-28":1,"2029-08-02":1,"2029-08-10":1,"2029-08-14":2,"2029-08-16":5,"2029-08-30":2,"2029-09-05":1,"2029-09-08":4,"2029-09-16":1,"2029-09-22":1,"2029-09-30":1,"2029-10-17":1,"2029-10-18":1,"2029-11-02":6,"2029-11-25":1,"2029-12-07":2,"2029-12-12":2,"2029-12-16":2};
  const isDate = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);
  const dayIdx = (k) => { const [y, m, d] = k.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const DECKS = {};
  // seed: each deck era deals its own order. before: jams (by slot) dealt just before the era began, kept out of its first four days
  function deck(c, n, seed, before) {
    const id = (k) => `${seed}|${k}|${n}`;
    if (DECKS[id(c)]) return DECKS[id(c)];
    for (let k = 0; k < c; k++) if (!DECKS[id(k)]) deck(k, n, seed, before); // build earlier decks first, so no deep chain
    const r = rng(`${seed}|${c}`), p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    // across decks: none of the last four jams dealt may open the next deck, so a jam never returns within 4 days
    const tail = c > 0 ? deck(c - 1, n, seed, before).slice(-4) : before || [];
    if (tail.length) {
      for (let i = 0; i < 4; i++) if (tail.includes(p[i])) { const j = p.findIndex((v, k) => k >= 4 && !tail.includes(v)); [p[i], p[j]] = [p[j], p[i]]; }
    }
    return (DECKS[id(c)] = p);
  }
  // a practice key can name its park after an @ ("practice-x@bay"); anything else plays in the plain park
  const practicePark = (key) => { const m = /@([a-z]+)$/.exec(key); return m && PK.byId[m[1]] ? m[1] : null; };
  // which of an era's jams were dealt in the four days before it began
  function lastJams(E) {
    if (DECKS["before|" + E.seed]) return DECKS["before|" + E.seed];
    const out = [];
    for (let i = 4; i >= 1; i--) { const k = new Date((dayIdx(E.from) - i) * 864e5).toISOString().slice(0, 10), j = E.l.findIndex((x) => x.title === challenge(k).title); if (j >= 0) out.push(j); }
    return (DECKS["before|" + E.seed] = out);
  }
  function challenge(key) {
    const redraw = EVEN[key] || 0, r = rng("dingers|" + key + (redraw ? "|" + redraw : "")), E = jamsFor(key), J = E.l;
    let pick = Math.floor(r() * J.length);
    if (E.from >= DECK_FROM && isDate(key)) { const n = dayIdx(key) - dayIdx(E.deck), c = Math.floor(n / J.length); pick = deck(c, J.length, E.seed, E.seed === DECK_SEED ? null : lastJams(E))[n - c * J.length]; }
    const jam = J[pick], cl = CLOSERS[Math.floor(r() * CLOSERS.length)];
    const ph = r() < 0.7 ? "R" : "L";
    const lineup = [0, 1, 2, 3, 4, 5].map(() => (r() < 0.62 ? "R" : "L"));
    const them = 2 + Math.floor(r() * 4), us = them - jam.ahead;
    const velo = cl.velo + Math.floor(r() * 3) - 1;
    const goal = jam.ahead === 0 ? "Score one to win it" : jam.ahead === 1 ? "Tie it, or win it" : `Score ${jam.ahead} to tie, ${jam.ahead + 1} to win`;
    return { key, redraw, title: jam.title, short: jam.short, goal, inn: jam.inn, us, them, outs: jam.outs, runners: jam.runners.slice(), count: jam.count || [0, 0],
      ph, velo, kind: cl.kind, mix: cl.mix, lineup, startBehind: jam.ahead > 0, v: isDate(key) && key < FIELD_FROM ? 1 : isDate(key) && key < READ_FROM ? 2 : isDate(key) && key < SURPRISE_FROM ? 3 : isDate(key) && key < WALLBALL_FROM ? 4 : isDate(key) && key < INFIELD_FROM ? 5 : isDate(key) && key < WALKOFF_FROM ? 6 : isDate(key) && key < DEEPFLY_FROM ? 7 : isDate(key) && key < LOGIC_FROM ? 8 : 9,
      park: PK && isDate(key) && key >= SURPRISE_FROM ? PK.forDay(key) : PK && !isDate(key) ? practicePark(key) : null };
  }

  function newState(sc) {
    return { us: sc.us, them: sc.them, outs: sc.outs, runners: sc.runners.slice(), b: sc.count[0], s: sc.count[1], bi: 0, pa: 0, n: 0, over: false, end: null, h: "" };
  }
  const countStr = (gs) => `${gs.b}-${gs.s}`;

  // the pitcher's plan for this count: how often he throws a strike, and which pitches he leans on
  // rules v4 (from SURPRISE_FROM): pitchers miss more when behind, so walks come back toward a real 8%
  const ZONE_V4 = { "0-0": 0.62, "1-0": 0.68, "2-0": 0.68, "3-0": 0.78, "0-1": 0.5, "1-1": 0.56, "2-1": 0.64, "3-1": 0.68, "0-2": 0.3, "1-2": 0.38, "2-2": 0.48, "3-2": 0.58 };
  function zoneRate(b, s, key, v) {
    if (v >= 9 || (isDate(key) && key >= SURPRISE_FROM)) return ZONE_V4[`${b}-${s}`];
    const t = { "0-0": 0.62, "1-0": 0.68, "2-0": 0.74, "3-0": 0.9, "0-1": 0.5, "1-1": 0.56, "2-1": 0.64, "3-1": 0.78, "0-2": 0.3, "1-2": 0.38, "2-2": 0.48, "3-2": 0.64 };
    return t[`${b}-${s}`];
  }
  function mixFor(sc, b, s) {
    const out = {};
    for (const [t, w] of Object.entries(sc.mix)) {
      const fb = PITCHES[t].fam === "fb";
      let k = 1;
      if (b === 3 && s < 2) k = fb ? 2.6 : 0.5;
      else if (b > s) k = fb ? 1.5 : 0.75;
      else if (s === 2 && b < 2) k = fb ? 0.7 : 1.5;
      out[t] = w * k;
    }
    const tot = Object.values(out).reduce((a, b2) => a + b2, 0);
    let pct = Object.fromEntries(Object.entries(out).map(([t, v]) => [t, Math.round((v / tot) * 100)]));
    const fix = 100 - Object.values(pct).reduce((a, b2) => a + b2, 0);
    const top = Object.keys(pct).sort((a, b2) => pct[b2] - pct[a])[0]; pct[top] += fix;
    return pct;
  }

  // the at-bat object the ballpark and the UI need for the next pitch
  function nextAB(sc, gs) {
    // the first pitch is seeded by the day alone; after that, by what has happened in this game
    const r = rng(`dingers|${sc.key}${sc.redraw ? "~" + sc.redraw : ""}|${gs.bi}|${gs.pa}` + (gs.h ? `|${gs.h}` : ""));
    const odds = mixFor(sc, gs.b, gs.s);
    const t = pickW(r, Object.entries(odds).map(([id, w]) => ({ id, w }))).id, P = PITCHES[t];
    const inZone = r() < zoneRate(gs.b, gs.s, sc.key, sc.v);
    let x, z;
    if (inZone) { x = -0.85 + r() * 1.7; z = 0.1 + r() * 0.8; }
    else if (P.fam === "os") { x = -1.2 + r() * 2.4; z = -0.62 + r() * 0.5; } // buried below the knees
    else if (r() < 0.5) { x = -0.6 + r() * 1.2; z = 1.12 + r() * 0.3; } // up out of the zone
    else { x = (r() < 0.5 ? -1 : 1) * (1.14 + r() * 0.4); z = 0.1 + r() * 0.8; } // off the edge
    const mph = sc.velo + P.dv + Math.round(r() * 2 - 1);
    const runners = gs.runners;
    const shift = runners[2] && gs.outs < 2 && ((sc.v || 1) < 6 || sc.them - gs.us <= 1) ? "in" : runners[0] && !runners[2] && sc.them - gs.us === 1 ? "deep" : "none";
    return { inning: "B" + sc.inn, us: gs.us, them: gs.them, outs: gs.outs, runners: runners.slice(), count: countStr(gs), b: gs.b, s: gs.s,
      ph: sc.ph, bh: sc.lineup[gs.bi % sc.lineup.length], shift, odds, bi: gs.bi, pa: gs.pa, v: sc.v || 1, park: sc.park || null,
      pitch: { t, mph, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 } };
  }

  /* contact model. inp: { dt (ms from the ideal contact moment), under (how far the swing is below the ball, zone
     units; null for a level swing at the middle of the zone), side (left/right miss, zone units), power, sit, touch } */
  function contact(ab, inp) {
    const p = ab.pitch, P = PITCHES[p.t], power = !!inp.power, touch = !!inp.touch;
    // Lift: a Power swing with an uppercut built in. It meets the ball a little low on its own (a tap still aims,
    // measured from that lower spot): more fly balls and homers, fewer grounders, more balls caught in the air
    const lift = power && !!inp.lift, LIFT = 0.16, LIFT_HI = 6, LIFT_EV = 1; // the cost: an uppercut meets the ball less squarely, and high pitches go straight up
    const two = (ab.s || 0) >= 2; // two strikes: a contact swing is built to spoil tough pitches
    // a contact swing is shorter, so its timing window is a little wider
    const sitF = winFactor({ sit: inp.sit, power }, p.t, ab);
    const qt = timingQ(inp.dt, touch, sitF);
    const zoneF = isStrike(p) ? 1 : clamp(0.75 - missBy(p) * 0.9, 0.1, 0.75);
    const under = inp.under == null ? p.z - 0.5 : clamp(inp.under, -1.6, 1.6);
    const side = inp.side == null ? 0 : clamp(inp.side, -1.6, 1.6);
    const aimF = clamp(1 - Math.max(0, Math.abs(under) - 0.4) * 0.75 - Math.max(0, Math.abs(side) - 0.45) * 0.5, 0.3, 1); // a little under or over costs nothing
    // a closer's stuff: pitches on the corners are harder to square up than ones over the middle
    const locF = isStrike(p) ? 1 - 0.22 * clamp((Math.abs(p.x) - 0.3) / 0.7, 0, 1) - 0.18 * clamp((Math.abs(p.z - 0.5) - 0.2) / 0.3, 0, 1) : 1;
    const q = qt * zoneF * locF * aimF * 0.94 * (inp.sit && inp.sit !== P.fam ? 0.97 : 1) * (power ? 1 : 1.1);
    if (q < (power ? (two ? 0.44 : 0.4) : two ? 0.2 : 0.3)) return { kind: "whiff", q, qt };
    if (q < (!power && two ? 0.6 : 0.54)) return { kind: "foul", q, qt, why: "tip" };
    const pw = perfectWin(touch, sitF), early = Math.max(0, -inp.dt - pw), late = Math.max(0, inp.dt - pw);
    // where on the bat it met the ball: a fraction of an inch decides grounder, liner or fly. Worked out from the
    // swing's own numbers, so it is the same for the same swing and pitch, but no swing can aim for it.
    const h = hash(`${inp.dt}|${p.t}|${p.x}|${p.z}|${power ? (lift ? 2 : 1) : 0}|${inp.under == null ? "" : Math.round(inp.under * 100)}`);
    const J = ((h % 2001) / 1000) - 1, J2 = (((h >>> 11) % 1001) / 1000);
    let ev = (power ? 58 + 56 * Math.pow(Math.min(1, q), 1.8) : 64 + 40 * Math.pow(Math.min(1, q), 1.5)) - late * 0.12 - 9 * J2 * J2;
    let la = (power ? 17 : 9) + J * (power ? 30 : 27) * (1 - 0.25 * qt * qt) + (lift ? (under + LIFT) * 25 : under * (under > 0 ? 25 : 22)) + (p.z - 0.5) * 5 - early * 0.16 + late * 0.05 - (1 - qt) * 8;
    if (lift) { ev -= LIFT_EV; la += LIFT_HI * clamp((p.z - 0.45) / 0.4, 0, 1); }
    const read = (ab.v || 1) >= 3 && !!inp.sit && inp.sit === P.fam; // rules v3: the right guess squares it up better
    if (read) ev *= readEV(ab, P.fam);
    else if ((ab.v || 1) >= 4 && inp.sit) ev *= FOOLED_EV; // rules v4: fooled, so weaker contact
    if ((ab.v || 1) >= 9 && ab.ph && ab.bh) ev *= ab.ph === ab.bh ? PLATOON_SAME : PLATOON_OPP; // rules v9: the platoon edge
    const spray = clamp(inp.dt * 0.3 + p.x * 8 + side * 4, -60, 60); // negative = pull side
    if (Math.abs(spray) > 45) return { kind: "foul", q, qt, why: inp.dt < 0 ? "pulled foul" : "sliced foul", spray };
    if (la > 72) return { kind: "foul", q, qt, why: "popped back" };
    ev = Math.round(ev * 10) / 10; la = Math.round(la);
    return { kind: "play", q, qt, ev, la, spray, dist: Math.round(carry(ev, la, ab.v) * (ab.park && PK ? PK.byId[ab.park].carry : 1)), read, readPts: read ? readPts(ab, P.fam) : 0 };
  }

  /* runners: [first, second, third] as 0/1. c (the batted ball, optional) decides the close calls: a runner on
     second scores on a single to the outfield unless it's a soft one with fewer than two outs; a runner on first
     scores on a double unless it's a softly hit one with fewer than two outs (he stops at third). */
  function advance(runners, outs, kind, c, v, fa) {
    const [r1, r2, r3] = runners;
    // from Dec 16 2026 runners go on contact with the game on the line: only a soft single on the infield grass holds a
    // runner on second, and a runner on first scores on any double that isn't a soft one
    const soft = c ? (v >= 2 ? c.ev < 78 && c.la != null && c.la < 10 : c.ev < 84 || (c.la != null && c.la < 10 && c.ev < 96)) : false;
    if (kind === "HR") return { runs: r1 + r2 + r3 + 1, after: [0, 0, 0] };
    if (kind === "3B") return { runs: r1 + r2 + r3, after: [0, 0, 1] };
    if (kind === "2B") { const r1s = r1 && (outs === 2 || (c && c.ev >= (v >= 2 ? 84 : 92))) ? 1 : 0; return { runs: r2 + r3 + r1s, after: [0, 1, r1 && !r1s ? 1 : 0] }; }
    if (kind === "1B") { const r2s = r2 && (outs === 2 || !soft) ? 1 : 0;
      // rules v9: first to third on a clean single to the right side (with two outs he is off on contact, so up the middle too)
      if (v >= 9 && r1 && !(r2 && !r2s) && !soft && fa > (outs === 2 ? 0 : 10)) return { runs: r3 + r2s, after: [1, 0, 1] };
      return { runs: r3 + r2s, after: [1, r1 ? 1 : 0, (r2 && !r2s) ? 1 : 0] }; }
    if (kind === "BB") return { runs: r1 && r2 && r3 ? 1 : 0, after: [1, r1 ? 1 : r2, r1 && r2 ? 1 : r3] };
    return { runs: 0, after: runners.slice() };
  }

  /* classify a ball in play: hit type, out type, runs. */
  function inPlay(ab, c) {
    const outs = ab.outs, run = ab.runners, shift = ab.shift;
    const pull = c.spray < -10, oppo = c.spray > 10, v2 = ab.v >= 2;
    const gap = (w) => Math.abs((((c.spray + 75) % 30) + 30) % 30 - 15) < w; // between outfielders
    // rules v4: the day's park. Its wall at this angle (a lefty's pull side is right field), and how far the ball must carry
    // to clear it (a tall wall turns line-drive homers into doubles off the wall)
    const fa = ab.bh === "L" ? -c.spray : c.spray;
    const W = ab.park && PK ? PK.simWall(ab.park, fa) : wall(c.spray), WH = ab.park && PK ? PK.clearDist(ab.park, fa, c.la) : W;
    // rules v5 (from WALLBALL_FROM): a deep wall is a home-run problem, not a hit problem. Outfielders in a deep park
    // still play at normal depth, so a liner that would reach a normal wall is a double there too (and a deep alley
    // leaves more room for triples). Without this, Bayfront Yard turned gap doubles into outs and won only 31%.
    const WB = ab.park && PK && ab.v >= 5 ? Math.min(W, wall(c.spray) + 8) : W;
    const v8 = ab.v >= 8, high = c.la > 45, tags = outs < 2 && c.dist >= 250; // tags: deep enough to score from third on the catch
    let kind, label, prod = false, dp = false, gro = false, at = null; // at: the bases a grounder's outs are made at (rules v9)
    if (c.la < 10) {
      const hole = Math.abs((((c.spray + 60) % 24) + 24) % 24 - 12) < (v2 ? 3.3 : 3.5); // found a hole between fielders
      const through = v2 ? c.ev >= (shift === "in" ? 97 : 106) || (c.ev >= (shift === "in" ? 83 : 89) && hole)
        : c.ev >= (shift === "in" ? 95 : 104) || (c.ev >= (shift === "in" ? 80 : 86) && hole);
      if (through) { kind = "1B"; label = pull ? "Grounder through the left side" : oppo ? "Grounder through the right side" : "Grounder up the middle"; }
      else if (ab.v >= 9 && run[0] && run[2] && !outs && shift === "in" && c.ev >= 84 && c.ev < 102 && Math.abs(c.spray) < 20) { // that run matters: they go home with it
        if (run[1]) { kind = "DP"; label = "Home to first, double play"; dp = true; at = [4, 1]; }
        else { kind = "OUT"; label = "Grounder, thrown out at home"; at = [4]; }
      }
      else if (run[0] && outs < 2 && c.ev >= 84 && c.ev < 102 && Math.abs(c.spray) < 20) { kind = "DP"; label = "Ground ball, double play"; dp = true; }
      else if (ab.v >= 9 && run[0] && outs < 2 && c.ev >= 82 && !(run[2] && shift === "in")) { kind = "OUT"; at = [2]; prod = !!run[2]; label = prod ? "RBI groundout" : "Grounder, forced at second"; } // too slow for two
      else if (run[2] && outs < 2 && shift !== "in") { kind = "OUT"; label = "RBI groundout"; prod = true; }
      else kind = "OUT", label = c.ev < 75 ? "Weak roller, thrown out" : "Groundout", gro = true;
    } else if (c.la < 24) {
      if (c.dist >= WH) { kind = "HR"; label = "Line-drive home run"; }
      else if (c.dist >= WB - 18 && Math.abs(c.spray) >= 22) { kind = "3B"; label = "Liner into the corner, triple"; }
      else if (c.dist >= WB - 32 && shift !== "deep") { kind = "2B"; label = "Lined off the wall, double"; }
      else if (c.dist >= WB - 32) { kind = "1B"; label = "Lined off the wall, held to a single"; }
      else if (c.ev >= 92 && c.dist >= 260 && Math.abs(c.spray) >= 10 && shift !== "deep") { kind = "2B"; label = "Lined into the gap, double"; }
      else if (v2 ? c.ev >= 100 || (c.ev >= 85 && gap(5.3)) : c.ev >= 97 || (c.ev >= 82 && gap(6.5))) { kind = "1B"; label = oppo ? "Line drive single the other way" : pull ? "Line drive single, pulled" : "Line drive single up the middle"; }
      else if (v8 && run[2] && tags) { kind = "OUT"; label = "Sacrifice fly"; prod = true; }
      else { kind = "OUT"; label = c.ev >= 88 ? "Lined out, right at him" : "Soft liner, caught"; }
    } else if (!high || (v8 && c.dist >= 200)) {
      if (c.dist >= WH) { kind = "HR"; label = "Home run"; }
      else if (c.dist >= WB - 25 && shift !== "deep" && !high) { // a towering fly hangs up long enough to be caught
        if (Math.abs(c.spray) > 25 && c.dist >= WB - 12) { kind = "3B"; label = "Off the wall in the corner, triple"; }
        else { kind = "2B"; label = "Off the wall, double"; }
      } else if (c.dist >= 150 && c.dist < 235 && !high && c.ev < 90 && (!v2 || gap(7))) { kind = "1B"; label = oppo ? "Bloop single the other way" : "Bloop single, falls in"; }
      else if (run[2] && tags) { kind = "OUT"; label = "Sacrifice fly"; prod = true; }
      else if (run[1] && !run[2] && outs < 2 && c.dist >= 300) { kind = "OUT"; label = "Deep fly, runner tags to third"; prod = true; }
      else { kind = "OUT"; label = c.dist >= W - 40 ? "Warning track, caught" : "Fly out"; }
    } else { kind = "OUT"; label = "Popped up"; }

    let runs = 0, after = run.slice(), outsAfter = outs;
    if (kind === "OUT") {
      outsAfter = outs + 1;
      if (at) { after = at[0] === 4 ? [1, 1, 0] : [1, 0, run[1]]; runs = at[0] === 2 && run[2] ? 1 : 0; } // the batter is safe at first
      else if (outsAfter < 3 && label === "Deep fly, runner tags to third") after = [run[0], 0, 1];
      else if (outsAfter < 3 && label === "RBI groundout") { runs = 1; after = [0, run[0], run[1]]; } // everyone moves up a base
      else if (prod && outsAfter < 3) { runs = 1; after = v8 && run[1] && c.dist >= 300 ? [run[0], 0, 1] : [run[0], run[1], 0]; }
      else if (gro && outsAfter < 3) {
        // a groundout moves the runners up a base; with the infield in, the runner on third stays (or is forced out at home)
        if (shift === "in" && run[2]) { after = run[0] && run[1] ? [1, 1, 1] : [0, run[0] || run[1] ? 1 : 0, 1]; if (run[0] && run[1]) label = "Grounder, forced at home"; }
        else after = [0, run[0], run[1]];
      }
    } else if (kind === "DP") {
      outsAfter = outs + 2; after = [0, 0, run[2] || run[1] ? 1 : 0];
      if (at) after = [0, 1, 1];
      else if (outsAfter < 3 && run[2]) { runs = 1; after = [0, 0, run[1] ? 1 : 0]; }
    } else { const a = advance(run, outs, kind, c, ab.v, fa); runs = a.runs; after = a.after; }
    return { kind, label, prod, dp, runs, after, outsAfter, at };
  }

  // one square per pitch on the share card. A called strike is purple: a white square draws as a hollow outline on
  // some phones. Worked out from the result's kind, so days saved before this change show the same squares.
  const EMOJI_KEY = [["🟩", "hit"], ["💥", "homer"], ["🟦", "ball"], ["🟨", "foul"], ["🟪", "called strike"], ["🟥", "swing and miss"], ["⚫", "out"]];
  function emoji(res) {
    const k = res.kind;
    return k === "HR" ? "💥" : HIT[k] ? "🟩" : k === "B" || k === "BB" ? "🟦" : k === "F" ? "🟨" : k === "CS" || k === "KL" ? "🟪" : k === "SW" || k === "K" ? "🟥" : "⚫";
  }
  const HIST = { B: "b", BB: "w", CS: "c", KL: "c", SW: "s", K: "s", F: "f", "1B": "1", "2B": "2", "3B": "3", HR: "4", DP: "d", OUT: "o" };
  const HIT = { "1B": "Single", "2B": "Double", "3B": "Triple", HR: "Home run" };
  const HIT_PTS = { "1B": 60, "2B": 90, "3B": 110, HR: 160 };

  /* one pitch. inp: { action: 'swing'|'take', dt, under, side, power, sit, touch }. Returns the result, the points
     it earned and the new game state (the old one is not changed). */
  function play(sc, gs, ab, inp) {
    const p = ab.pitch, strike = isStrike(p);
    const ns = Object.assign({}, gs, { runners: gs.runners.slice(), n: gs.n + 1, pa: gs.pa + 1 });
    const res = { kind: "", label: "", banner: "", hit: false, runs: 0, ev: null, la: null, dist: null, spray: null, contact: null, paEnd: false };
    let pts = 0;
    const endPA = () => { res.paEnd = true; ns.bi += 1; ns.pa = 0; ns.b = 0; ns.s = 0; };
    const ball = () => {
      if (gs.b === 3) {
        const a = advance(gs.runners, gs.outs, "BB");
        Object.assign(res, { kind: "BB", banner: "Walk", label: a.runs ? "Ball four, a run walks in" : "Ball four", runs: a.runs });
        ns.runners = a.after; pts += 40; endPA();
      } else { Object.assign(res, { kind: "B", banner: "Ball", label: `Ball, ${gs.b + 1}-${gs.s}` }); ns.b += 1; }
    };
    const strikeOne = (looking) => {
      if (gs.s === 2) { Object.assign(res, { kind: looking ? "KL" : "K", banner: looking ? "Strikeout looking" : "Strikeout swinging", label: looking ? "Called strike three" : "Swing and a miss, strike three" }); ns.outs += 1; endPA(); }
      else { Object.assign(res, { kind: looking ? "CS" : "SW", banner: looking ? "Called strike" : "Swing and a miss", label: `Strike, ${gs.b}-${gs.s + 1}` }); ns.s += 1; }
    };
    if (inp.action === "take") { if (strike) strikeOne(true); else ball(); }
    else {
      const c = contact(ab, inp);
      res.timingWord = timingWord(inp.dt, inp.touch, winFactor({ sit: inp.sit, power: !!inp.power }, p.t, ab));
      res.q = Math.round(c.q * 100) / 100;
      if (c.kind === "whiff") strikeOne(false);
      else if (c.kind === "foul") {
        Object.assign(res, { kind: "F", why: c.why, banner: gs.s === 2 ? "Fouled off, still alive" : "Foul ball", contact: { x: p.x, z: p.z }, spray: c.spray == null ? null : c.spray,
          label: c.why === "tip" ? "Got a piece of it" : c.why === "pulled foul" ? "Way out front, hooked foul" : c.why === "popped back" ? "Fouled straight back" : "Late, sliced foul" });
        if (gs.s < 2) ns.s += 1; else pts += 5;
        const ap = approach(ab); if (ap && ap.want === "contact" && swingType(inp) === "contact") { pts += SMART_PTS; res.smart = SMART_PTS; } // spoiled it with the right swing
      } else {
        const r = inPlay(ab, c);
        if ((ab.v || 1) >= 7 && (r.kind === "2B" || r.kind === "3B") && gs.us + r.runs > gs.them) {
          // the runner carrying the winning run is the one this many places from the front; he needed 1 base from third, 2 from second, 3 from first
          const ahead = [2, 1, 0].filter((b) => gs.runners[b]), need = 3 - ahead[gs.them - gs.us];
          if (need < (r.kind === "2B" ? 2 : 3)) {
            r.kind = need + "B";
            r.label = r.label.replace(/(double|triple)$/, `walk-off ${need === 1 ? "single" : "double"}`);
          }
        }
        Object.assign(res, { ev: c.ev, la: c.la, dist: c.dist, spray: c.spray, runs: r.runs, contact: { x: p.x, z: p.z }, kind: r.kind, label: r.label });
        if (r.at) res.at = r.at;
        res.hit = !!HIT[r.kind];
        res.banner = HIT[r.kind] || (r.kind === "DP" ? "Double play" : r.prod ? "Productive out" : "Out");
        if (r.kind === "HR" && res.runs >= 4) res.banner = "Grand slam";
        pts += Math.max(0, Math.round((c.ev - 70) * 0.8)); // hit it hard, get something for it
        if (res.hit) pts += HIT_PTS[r.kind];
        else if (r.prod) { pts += 25; res.prod = true; }
        if (c.read) { pts += c.readPts; res.read = c.readPts; } // rules v3: read it right and put it in play
        const ap = approach(ab); if (ap && swingType(inp) === ap.want) { pts += SMART_PTS; res.smart = SMART_PTS; }
        ns.runners = r.after; ns.outs = r.outsAfter; endPA();
      }
    }
    // a walk-off ends the game the moment the winning run scores: only a home run counts every runner
    if (gs.us + res.runs > gs.them && res.kind !== "HR") { res.runs = gs.them + 1 - gs.us; }
    if (gs.us + res.runs > gs.them && res.hit && res.kind !== "HR") {
      // Stop at the winning run. Keep the credited batter and trailing
      // runners on distinct bags, including a double shortened to a single.
      const bases=Number(res.kind[0]);
      const trailing=[2,1,0].filter(i=>gs.runners[i]).slice(res.runs);
      ns.runners=[0,0,0];
      ns.runners[bases-1]=1;
      trailing.forEach((base,i)=>{ ns.runners[Math.min(2-i,base+bases)]=1; });
    }
    ns.us += res.runs; pts += res.runs * 40;
    // the game ends on a walk-off lead or the third out
    if (ns.us > ns.them) { ns.over = true; ns.end = "win"; pts += 250; res.walkoff = true; }
    // a tie counts only when you started behind and scored the tying run; a tied game that stays tied is a loss
    else if (ns.outs >= 3) { ns.over = true; ns.end = ns.us === ns.them && sc.startBehind ? "tie" : "lose"; if (ns.end === "tie") pts += 100; }
    res.emoji = emoji(res);
    res.pts = pts;
    // the game's story so far: mixed into the next pitch's choice, so only the first pitch is the same for everyone
    ns.h = (gs.h || "") + (HIST[res.kind] || "x");
    return { res, pts, gs: ns };
  }

  /* the day's summary */
  /* o: { last, two, down2, key } from the day's log. Legend is the rare one (about 1 day in 20): any walk-off
     extra-base hit with two strikes, or a walk-off home run after starting two or more runs down. Days before
     Dec 15 2026 keep the rule they were played under: any walk-off extra-base hit. */
  function rank(pts, end, o) {
    const xbh = o && (o.last === "HR" || o.last === "2B" || o.last === "3B"), old = o && o.key && o.key < "2026-12-15";
    if (end === "win" && xbh && (old || o.two || (o.last === "HR" && o.down2))) return "Legend";
    if (end === "win") return "Hero";
    if (end === "tie") return "Clutch";
    if (pts >= 150) return "Grinder";
    return "Benched";
  }
  const HEADLINE = { win: "Walk-off!", tie: "Tied it up", lose: "Fell short" };

  // the inputs that hit a ball as hard as possible for this pitch: used to check every day is winnable
  function bestSwing(ab) {
    let best = null;
    for (const sit of [null, "fb", "os"]) for (const power of [true, false]) for (const under of [-0.3, 0, 0.15, 0.3]) {
      const c = contact(ab, { dt: 0, under, side: 0, power, sit, touch: false });
      if (c.kind === "play" && (!best || c.dist > best.c.dist)) best = { c, inp: { dt: 0, under, side: 0, power, sit } };
    }
    return best;
  }

  /* how hard a day is: the share of games a good-but-human hitter wins (timing off by about 40 ms, swings at most
     strikes and a few balls, guesses when one family is 60% or more). Seeded by the day, so everyone sees the same */
  function dayOdds(key, n) {
    const sc = challenge(key), N = n || 300, all = []; let W = 0;
    for (let g = 0; g < N; g++) {
      let gs = newState(sc), guard = 0, pts = 0; const r = rng(`odds|${key}|${g}`);
      while (!gs.over && guard++ < 60) {
        const ab = nextAB(sc, gs), st = isStrike(ab.pitch), sw = st ? r() < 0.85 : r() < 0.25, dt = (r() + r() + r() - 1.5) * 80;
        let f = 0, t = 0; for (const k in ab.odds) { t += ab.odds[k]; if (PITCHES[k].fam === "fb") f += ab.odds[k]; }
        const fs = t ? f / t : 0.5, sit = fs >= 0.6 ? "fb" : fs <= 0.4 ? "os" : null, ap = approach(ab), typ = ap ? ap.want : r() < 0.6 ? "power" : "contact";
        const o = play(sc, gs, ab, sw ? { action: "swing", dt, under: (r() - 0.5) * 0.5, side: 0, power: typ !== "contact", lift: typ === "lift", sit, touch: false } : { action: "take" });
        gs = o.gs; pts += o.pts;
      }
      if (gs.end === "win") W++;
      all.push(pts);
    }
    all.sort((x, y) => x - y);
    const avg = Math.round(all.reduce((x, y) => x + y, 0) / N), top = all[Math.floor(N * 0.9)];
    return { p: W / N, avg, top };
  }
  // From WALLBALL_FROM the labels follow the real spread of days (a quarter to a third Tough, about a sixth Easy). The old cut-offs
  // called a third of all days Tough and almost none Easy once walks and parks came in.
  const diffTag = (o, key) => { const p = o.p, nw = isDate(key) && key >= WALLBALL_FROM, lo = nw ? 0.4 : 0.45, hi = nw ? 0.65 : 0.75, word = p < lo ? "Tough" : p > hi ? "Easy" : "Fair";
    return { p, avg: o.avg, top: o.top, word, line: `${word} day · Good hitters win ${Math.round(p * 100)}% in sims` }; };

  /* where one pitch's points came from, worked out from the saved result alone (so old saved days break down too).
     Keys: hits, runs, hard (hard-hit), walk, prod (productive out), foul, read, smart, win, tie */
  function ptsParts(res, pts) {
    const o = {};
    const add = (k, v) => { if (v) o[k] = (o[k] || 0) + v; };
    const inPlayK = res.kind && res.kind !== "F" && res.ev != null;
    if (inPlayK) add("hard", Math.max(0, Math.round((res.ev - 70) * 0.8)));
    add("hits", HIT_PTS[res.kind] || 0);
    if (res.kind === "BB") add("walk", 40);
    if (res.prod || res.banner === "Productive out") add("prod", 25);
    if (res.kind === "F" && res.banner === "Fouled off, still alive") add("foul", 5);
    add("read", res.read || 0); add("smart", res.smart || 0);
    add("runs", (res.runs || 0) * 40);
    if (res.walkoff) add("win", 250);
    let sum = 0; for (const k in o) sum += o[k];
    if (pts != null && pts - sum === 100) add("tie", 100); // tying it after starting behind: only the total tells
    else if (pts != null && pts !== sum) add("other", pts - sum);
    return o;
  }
  const RULES = 9; // bump whenever a change would replay a saved day differently
  const api = { EVEN, EVEN_FROM, LOGIC_FROM, RULES, approach, READ_FROM, SURPRISE_FROM, famShare, dayOdds, diffTag, ptsParts, ZONE, PITCHES, SITS, SHIFTS, JAMS, EMOJI_KEY, emoji, flightTime, isStrike, missBy, worldTarget, release, pitchPos, perfectWin, winFactor, timingWord,
    wall, carry, parks: PK, challenge, newState, nextAB, contact, play, rank, HEADLINE, HIT, bestSwing, countStr, hash, rng, mixFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersSim = api;
})(typeof self !== "undefined" ? self : this);
