/* Dingers: Career's live plays, acted out in the real ballpark (career-plays.js decides what happens; this only shows it).
   A clip is a short script on its own clock: who runs where, what their hands do and where the ball is. It plays up to the
   decision, the picture holds with the camera drifting, and then the rest plays out from the answer. Two cameras, never
   more than one cut. Loaded only with Career mode: nothing here touches a pitch, a score or a save. */
(function (root) {
  "use strict";
  if (!root.DingersStage || root.DingersLive) return;
  const SP = root.DingersStage.Stage.prototype, { V } = root.DGL, M = root.DingersMotion, S = root.DingersSim, PI = Math.PI;
  const P = (x, y, z) => [x, z, -y], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const B1 = [63.6, 63.6], B2 = [0, 127.3], B3 = [-63.6, 63.6], THRU = [64.9, 62.3], FEET = 2.4, HOLD = 0.02; // HOLD: how fast the clock runs while the question is up. THRU: the foul side of first, where a batter runs through the bag and leaves the fielder his half
  const POS = { "1B": 0, "2B": 1, SS: 2, "3B": 3, LF: 4, CF: 5, RF: 6, P: 7, C: 8 };
  const away = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) / L * d, b[1] + (b[1] - a[1]) / L * d]; }; // d feet past b, coming from a

  /* ---------- poses the park didn't need until now ---------- */
  const std = (o) => ({ pelvis: [0, 3.3, 0], hipYaw: 0, chestYaw: 0, lean: .06, tilt: 0, footL: [.6, 0, .1], footR: [-.6, 0, -.12], fyL: .2, fyR: -.2, gHand: [1.02, 2.95, .35], tHand: [-1.02, 2.95, .35], head: 0, nod: 0, kneeOut: .3, poleL: [.8, -1, -.5], poleR: [-.8, -1, -.5], ...o });
  const TAG = std({ pelvis: [0, 2.15, -.15], lean: .85, footL: [1.05, 0, .35], footR: [-1.05, 0, -.1], fyL: .4, fyR: -.4, gHand: [.35, .75, 1.95], tHand: [-.75, 1.9, 1.25], nod: .1, kneeOut: .9, poleL: [1, -.4, -.2], poleR: [-1, -.4, -.2] });
  const SHOW = std({ gHand: [.85, 6.3, .75], tHand: [-1, 3.1, .5], nod: -.1, poleL: [1.2, .1, 0], smile: .3 });
  const PUMP = [std({ pelvis: [0, 3.1, 0], lean: .2, tHand: [-1.1, 5.2, 1.1], poleR: [-1.4, 0, 0], smile: .8, brow: .4 }), std({ pelvis: [0, 2.95, 0], lean: .3, tHand: [-1, 3.6, 1.2], gHand: [1.1, 3.6, .9], poleR: [-1.2, -.2, -.3], smile: .9, squint: .5, brow: .4 })];
  const SAG = std({ pelvis: [0, 2.9, -.25], lean: .55, gHand: [.75, 2.75, .75], tHand: [-.75, 2.75, .75], nod: .35, kneeOut: .5 }); // hands on knees
  const SCOOP = M.lerpPose(M.STRETCH, { ...M.STRETCH, pelvis: [.02, 1.75, .7], lean: .85, gHand: [.35, .8, 3.7], nod: .05 }, 1);
  const DIVED = (u) => { const w = u * 1.05 - .3; return w < 0 ? .5 + w / .6 : w < .16 ? .5 + w / .64 : w < .45 ? .75 : .75 + (w - .45) / 1.6; }; // stretched out in the air as the ball arrives, flat on the ground a sixth of a second later (as in fielding.js)
  const POSES = {
    slide: (u) => M.slidePose(u), pop: (u) => M.popPose(u), dive: (u) => M.divePose(DIVED(u)), miss: (u) => M.divePose(Math.min(DIVED(u), .75)), leap: (u) => M.leapPose(Math.sin(PI * clamp(u, 0, 1))), high: (u) => M.catchPose(true, (u - .6) * 2.5), low: (u) => M.catchPose(false, (u - .6) * 2.5),
    liner: (u) => M.catchPose("liner", (u - .6) * 2.5), recv: () => M.RECV, stretch: () => M.STRETCH, scoop: () => SCOOP, gather: () => M.GATHER, tag: () => TAG, show: () => SHOW, sag: () => SAG,
    throwin: (u) => M.throwPose(u, "infield"), throwout: (u) => M.throwPose(u, "outfield"), turn: (u) => M.throwPose(u, "double"), pump: (u) => M.lerpPose(PUMP[0], PUMP[1], sm(u * 3)), crouch: () => M.catcherPose(null, true, 0), mitt: () => M.catcherPose([.2, 2.5, 1.45], true, 1),
    lead: (u, t) => M.readyPose(t, .9), out: (u, t, d) => M.umpCall("out", d), safe: (u, t, d) => M.umpCall("safe", d), idle: () => std({}),
  };
  const callAt = (C) => { const u = C.actors.ump && C.actors.ump.acts.find((a) => a[2] === "safe" || a[2] === "out"); return u ? u[0] + .55 : 0; }; // the umpire in the middle of the call
  const REL = .56; // where in a throw the ball leaves the hand

  /* ---------- the nine scripts ----------
     v: "won", "lost" or "hold". An actor is { p: [[t, x, y]…], look: [[t, target]…], acts: [[from, to, pose, blend]…] }; a target is a
     spot or another actor's name. ball: [[t, "hold", who, hand] | [t, "fly", until, from, to, arc] | [t, "roll", until, from, to, hops]…] */
  const covers = { f1: [32, 138], f2: [-32, 138] };
  const SCRIPTS = {
    steal2(v) {
      const go = v !== "hold", arr = v === "won" ? 4.0 : 3.62, foot = 3.86;
      return { ask: .75, end: go ? 5.6 : 2.9, slow: go ? [foot - .3, foot + .25, .4] : null, side: "run", land: go ? foot : 0,
        actors: {
          you: { p: go ? [[0, 57.4, 69.8], [.5, 55, 72.2], [.85, 55, 72.2], [1.2, 51, 76.2], [foot, .6, 126.4]] : [[0, 57.4, 69.8], [.5, 55, 72.2], [.95, 55, 72.2], [1.7, 61.6, 65.6]], look: go ? [[0, [30, 84]], [.8, B2], ...(v === "won" ? [[foot + .9, "ump"]] : [])] : [[0, "f7"]],
            acts: go ? [[-1, .85, "lead", .2], [foot - .55, foot, "slide", .22, v === "won" ? foot + .55 : 99], ...(v === "won" ? [[foot + .5, foot + 1.05, "pop", .1], [foot + 1.1, 99, "pump", .25]] : [])] : [[-1, 1, "lead", .2], [1.75, 99, "lead", .3]] },
          f7: { pitch: [.35, 1.2], p: [[0, 0, 60.5]], look: [[0, [0, 0]]] }, f8: { p: [[0, 0, -2.6]], look: [[0, [0, 60]]], acts: [[-1, 1.7, "crouch", .1], ...(go ? [[1.85, 2.55, "throwin", .16]] : [])] },
          f1: go ? { p: [[0, 31, 132], [1.4, 31, 132], [3.1, -1.4, 129.6]], look: [[0, [0, 0]], [2, "f8"], [arr + .05, B1]], acts: [[2.9, arr + .06, "recv", .3], [arr + .02, 4.9, "tag", .12]] } : { p: [[0, 31, 132]], look: [[0, [0, 0]]] },
          f0: { p: [[0, 61.4, 61.8], [1.2, 61.4, 61.8], go ? [2.4, 57, 76] : [2.4, 53, 64]], look: [[0, "f7"], [1.2, [0, 0]]] },
          ump: { p: [[0, 10, 143]], look: [[0, B2]], acts: go ? [[-1, foot + .35, "idle", .1], [foot + .35, 99, v === "won" ? "safe" : "out", .05]] : [[-1, 99, "idle", .1]] },
        },
        ball: [[0, "hold", "f7", "R"], [1.28, "fly", 1.7, "f7", "f8", 0], [1.7, "hold", "f8", "L"], ...(go ? [[1.95, "hold", "f8", "R"], [1.85 + .7 * REL, "fly", arr, "f8", "f1", 5], [arr, "hold", "f1", "L"]] : [])],
        cams: [{ t: 0, eye: [87, 62, 5.4], at: ["you", -7, 6, 3], fov: 30 }, ...(go ? [{ t: 2.05, eye: [-17, 97, 4.6], end: [-13, 101, 4.4], at: ["you", -2, 0, 2.6], to: [[1, 126, 2.8], foot - .7, foot], fov: 34 }] : [])],
        fx: [[1.7, "pop"], ...(go ? [[foot - .35, "skid"], [arr, "pop"], [foot + .4, v === "won" ? "roar" : "groan"]] : [])] };
    },
    third(v) {
      const go = v !== "hold", foot = 4.55, arr = v === "won" ? 4.72 : 4.28;
      return { ask: .95, end: go ? 6.3 : 2.9, slow: go ? [foot - .3, foot + .25, .4] : null, side: "run", land: go ? foot : 0,
        actors: {
          you: { fast: 1, p: go ? [[0, 24.4, 104.1], [.5, 15.5, 114.5], [.88, 6, 123.5], [1.16, -1.4, 127.2], [1.5, -10, 122.6], [foot, -62.9, 64.6]] : [[0, 24.4, 104.1], [.5, 15.5, 114.5], [.88, 6, 123.5], [1.16, -1.4, 127.2], [1.6, -8, 123], [2.3, -.6, 126.4]], look: [[0, "move"], ...(v === "won" ? [[foot + .9, "ump"]] : go ? [] : [[1.5, [110, 230]]])],
            acts: go ? [[foot - .55, foot, "slide", .22, v === "won" ? foot + .55 : 99], ...(v === "won" ? [[foot + .5, foot + 1.05, "pop", .1], [foot + 1.1, 99, "pump", .25]] : [])] : [[2.35, 99, "lead", .3]] },
          f6: { p: [[0, 146, 236], [1.7, 118, 226]], look: [[0, "move"], [1.4, B3]], acts: [[1.45, 1.95, "low", .2], [2.15, 2.95, "throwout", .2]] },
          f3: { p: [[0, -60, 86], [.2, -60, 86], [1.4, -65.4, 61.4]], look: [[0, "f6"], [arr + .05, B2]], acts: go ? [[arr - .8, arr + .06, "recv", .3], [arr + .02, foot + 1, "tag", .12]] : [] },
          f2: { p: [[0, -32, 138], [1.6, -8, 141]], look: [[0, "f6"]] }, ump: { p: [[0, -76, 73]], look: [[0, B3]], acts: go ? [[-1, foot + .35, "idle", .1], [foot + .35, 99, v === "won" ? "safe" : "out", .05]] : [[-1, 99, "idle", .1]] },
        },
        ball: [[0, "roll", 1.72, [60, 178], [114, 226], 3], [1.72, "hold", "f6", "L"], [2.2, "hold", "f6", "R"], ...(go ? [[2.15 + .8 * REL, "fly", arr, "f6", "f3", 16], [arr, "hold", "f3", "L"]] : [[2.15 + .8 * REL, "fly", 3.9, "f6", "f2", 7]])],
        cams: [{ t: 0, eye: [-24, 95, 4.6], end: [-22, 93, 4.8], at: ["you", 0, 0, 3], fov: 34 }, ...(go ? [{ t: 2.0, eye: [-37, 45, 4.6], end: [-41, 47, 4.4], at: ["you", 0, 0, 2.6], to: [[-63.6, 64, 2.7], foot - .9, foot], fov: 32 }] : [])],
        fx: go ? [[foot - .35, "skid"], [arr, "pop"], [foot + .4, v === "won" ? "roar" : "groan"]] : [] };
    },
    dive(v, c) {
      const h = c.home, d = 1, X = [h[0] + 13 * d, h[1] - 3], on = 1.3, one = c.pos === "1B", arr = 4.05, go = v !== "hold", got = v === "won", rel = 2.5, me = [X[0] - 4.2 * d, X[1]], bag = one ? "f7" : "f0", past = away([0, 0], X, 95);
      return { ask: .62, end: got ? 5.7 : go ? 4.3 : 3.2, slow: go ? [on - .22, on + .2, .35] : null, land: go ? on + .12 : 0, pic: go ? on + .5 : 0, turf: 1,
        actors: {
          you: { fast: 1, p: go ? [[0, ...h], [.32, ...h], [on, ...me], [on + .35, me[0] + 1.6 * d, me[1]]] : [[0, ...h], [.32, ...h], [1.15, h[0] + 8.5 * d, h[1] - 3]], look: go ? [[0, [0, 0]], [.4, [X[0] + 60 * d, X[1]]], ...(got ? [[rel - .45, B1]] : [])] : [[0, [0, 0]]],
            acts: [[-1, .35, "lead", .2], ...(go ? [[on - .3, on + .75, got ? "dive" : "miss", .14, got ? rel - .35 : on + 1, got ? .28 : 1.1]] : [[.95, 2, "low", .22]]), ...(got ? [[rel - .3, rel - .02, "gather", .16], [rel, rel + .6, one ? "throwin" : "throwin", .12], [arr + .25, 99, "pump", .25]] : go ? [[on + 1.9, 99, "sag", .7]] : [])] },
          [bag]: { fast: 1, p: one ? [[0, 0, 60.5], [.3, 0, 60.5], [2.9, 61, 62]] : [[0, 60, 88], [.25, 60, 88], [1.6, 61, 62.4]], look: [[0, "you"]], acts: got ? [[arr - .75, arr + .7, "stretch", .3]] : [], bag: got ? [1, me, arr - .8, arr + .7] : null },
          run0: { fast: 1, p: [[0, 1, 2], [.35, 5, 3.6], [got ? 4.25 : 3.9, ...THRU], [got ? 5.1 : 4.8, 78.7, 76.3]], look: [[0, "move"]] },
          ump: { p: [[0, 72, 47]], look: [[0, B1]], acts: [[-1, arr + .15, "idle", .1], ...(got ? [[arr + .15, 99, "out", .05]] : [])] },
        },
        ball: [[0, "roll", on, [0, 3], go ? X : [h[0] + 8.5 * d, h[1] - 5], 4], ...(got ? [[on, "hold", "you", "L"], [rel - .2, "hold", "you", "R"], [rel + .6 * REL, "fly", arr, "you", bag, 4], [arr, "hold", bag, "L"]] : go ? [[on, "roll", 3.4, X, past, 3]] : [[on, "roll", 1.7, [h[0] + 8.5 * d, h[1] - 5], [h[0] + 7 * d, h[1] - 7], 1], [1.7, "roll", 99, [h[0] + 7 * d, h[1] - 7], [h[0] + 7 * d, h[1] - 7], 0]])],
        cams: [{ t: 0, eye: [h[0] + 5 * d, h[1] - 25, 2.5], end: [h[0] + 8 * d, h[1] - 21, 2.3], at: ["you", 3.5 * d, 0, 2.3], fov: 38 }, ...(got ? [{ t: rel + .55, eye: [...away(me, B1, 20), 5.4], at: [B1[0], B1[1], 3.4], fov: 32 }] : [])],
        fx: [[.02, "crack"], ...(go ? [[on, got ? "pop" : "skid"]] : [[1.25, "catchBall"]]), ...(got ? [[on + .12, "skid"], [arr, "pop"], [arr + .2, "roar"]] : go ? [[on + .3, "groan"]] : [])] };
    },
    dp(v, c) {
      const ss = c.pos === "SS", s = ss ? 1 : -1, mate = ss ? "f1" : "f2", feed = [22 * s, 130], go = v !== "hold", got = v === "won", arr = 3.62, rel = 2.42, spot = [-2.6, 129.6];
      return { ask: 1.4, end: go ? 5.3 : 3.6, slow: go ? [2.42, 2.95, .4] : null, land: 2.72, side: "field",
        actors: {
          you: { fast: 1, p: [[0, ...c.home], [.3, ...c.home], [1.85, -1.6 - (ss ? 1.2 : 0), 129.6], [2.3, ...(go ? spot : [-1, 129.4])]], look: [[0, mate], ...(go ? [[2.15, B1]] : [])], step: [2, [-.45, 128.05], 1.8, go ? 2.4 : 2.7], acts: [[-1, .3, "lead", .2], [1.55, go ? 2.3 : 2.4, "recv", .26], ...(go ? [[rel - .1, rel + .5, "turn", .14], ...(got ? [[arr + .3, 99, "pump", .25]] : [[arr + .3, 99, "sag", .4]])] : [[2.5, 99, "show", .35]])] },
          [mate]: { fast: 1, p: [[0, 32 * s, 138], [.15, 32 * s, 138], [.9, ...feed]], look: [[0, [0, 0]], [1.05, B2]], acts: [[.6, 1.15, "low", .2], [1.3, 1.85, "throwin", .16]] },
          run1: { fast: 1, p: [[0, 50, 77], [.1, 50, 77], [2.72, .8, 126.2]], look: [[0, "move"]], acts: [[2.17, 2.72, "slide", .22, 99]] },
          run0: { fast: 1, p: [[0, 1, 2], [.3, 5, 3.6], [got ? 3.95 : 3.72, ...THRU], [got ? 4.8 : 4.6, 78.7, 76.3]], look: [[0, "move"]] },
          f0: { fast: 1, p: got || !go ? [[0, 62, 66], [.8, 61, 62.6]] : [[0, 62, 66], [.8, 61, 62.6], [3.1, 61, 62.6], [arr, 60.2, 60.6]], look: [[0, "you"]], acts: go ? [[arr - .7, arr + .8, got ? "stretch" : "recv", .3]] : [], bag: got ? [1, spot, arr - .8, arr + .8] : null },
          ump: { p: [[0, 72, 47]], look: [[0, B1]], acts: [[-1, arr + .15, "idle", .1], [arr + .15, 99, got ? "out" : go ? "safe" : "idle", .05]] },
        },
        ball: [[0, "roll", .95, [2 * s, 30], [feed[0], feed[1] - 2], 3], [.95, "hold", mate, "L"], [1.3, "hold", mate, "R"], [1.3 + .55 * REL, "fly", 1.95, mate, "you", 1], [1.95, "hold", "you", "L"], ...(go ? [[2.25, "hold", "you", "R"], [rel - .1 + .6 * REL, "fly", arr, "you", "f0", 3], [arr, "hold", "f0", "L"]] : [])],
        cams: [{ t: 0, eye: [-15, 99, 4.7], end: [-12, 101, 4.4], at: ["you", 5, -2, 3], to: [[2, 128, 3], 1.2, 2.2], fov: 36 }, ...(go ? [{ t: 2.98, eye: [...away(spot, B1, 21), 5.4], at: [B1[0], B1[1], 3.4], fov: 32 }] : [])],
        fx: [[.95, "pop"], [1.95, "pop"], [2.4, "skid"], ...(go ? [[arr, "pop"], [arr + .2, got ? "roar" : "groan"]] : [])] };
    },
    scoop(v) {
      const go = v !== "hold", got = v === "won", bnc = 1.72, on = 1.9, dir = [-.81, .59], at = [61.3, 64.6], front = [at[0] + dir[0] * 6.4, at[1] + dir[1] * 6.4];
      return { ask: 1.3, end: 4.2, slow: go ? [bnc - .15, on + .25, .35] : null, land: 0,
        actors: {
          you: { bag: [1, [-27, 131], .8, go ? (got ? 2.6 : 2.3) : 1.4], p: go ? [[0, 60.5, 74], [.85, ...at]] : [[0, 60.5, 74], [.85, ...at], [1.35, ...at], [1.75, at[0] - 3.2, at[1] + 2.4]], look: [[0, "f2"]], acts: go ? [[.95, 1.55, "stretch", .3], [1.5, got ? on + .75 : 2.6, "scoop", .22], ...(got ? [[on + .75, 99, "show", .3]] : [[2.7, 99, "sag", .4]])] : [[1.5, 2.6, "low", .22]] },
          f2: { p: [[0, -27, 131]], look: [[0, B1]], acts: [[.35, .95, "throwin", .16]] },
          run0: { fast: 1, p: [[0, 21.4, 19.6], [2.22, ...THRU], [3.0, 78.2, 75.8]], look: [[0, "move"]] },
          ump: { p: [[0, 75, 57]], look: [[0, B1]], acts: [[-1, 2.35, "idle", .1], [2.35, 99, got ? "out" : "safe", .05]] },
        },
        ball: [[0, "hold", "f2", "R"], [.35 + .6 * REL, "fly", bnc, "f2", [...front, .15], 4], ...(got ? [[bnc, "fly", on, [...front, .15], "you", .5], [on, "hold", "you", "L"]] : go ? [[bnc, "roll", 3.6, front, [86, 48], 3]] : [[bnc, "fly", on, [...front, .15], "you", .5], [on, "roll", 3, [at[0] - 5, at[1] + 2], [at[0] - 10, at[1] + 2], 2], [3, "roll", 99, [at[0] - 10, at[1] + 2], [at[0] - 10, at[1] + 2], 0]])],
        cams: [{ t: 0, eye: [35, 77 - 20, 4.4], end: [40, 60, 3.8], at: [58, 66.6, 2.9], fov: 34 }],
        fx: [[on, go && !got ? "skid" : "pop"], [2.45, got ? "roar" : go ? "groan" : ""]] };
    },
    layout(v, c) {
      const h = c.home, L = Math.hypot(...h), u = [-h[0] / L, -h[1] / L], sp = [h[0] + u[0] * 44, h[1] + u[1] * 44], me = [sp[0] - u[0] * 4, sp[1] - u[1] * 4], on = 2.35, go = v !== "hold", got = v === "won", at = (d) => [me[0] + u[0] * d, me[1] + u[1] * d], n = [-u[1], u[0]];
      return { ask: 1.45, end: got ? 5.4 : 5.2, slow: go ? [on - .3, on + .25, .32] : null, land: go ? on + .12 : 0, pic: go ? on + .5 : 0, turf: 1,
        actors: { you: { fast: 1, p: go ? [[0, ...h], [.4, ...h], [on, ...me], [on + .25, ...at(4.5)], [on + .8, ...at(8)]] : [[0, ...h], [.4, ...h], [1.45, ...at(-19)], [2.5, ...at(-11)]], look: [[0, [0, 0]]],
          acts: [[-1, .4, "lead", .2], ...(go ? [[on - .3, on + .75, got ? "dive" : "miss", .14, got ? on + 1.75 : on + 1.1, got ? .6 : 1.1], ...(got ? [[on + 1.8, 99, "show", .5]] : [])] : [[2.5, 3.4, "low", .26], [3.5, 99, "show", .4]]), ...(go && !got ? [[on + 1.9, 99, "sag", .7]] : [])] } },
        ball: [[0, "fly", on, [0, 2, 3], got ? "you" : [...sp, .2], 19, [...sp, .5]], ...(got ? [[on, "hold", "you", "L"]] : go ? [[on, "roll", 4.2, sp, away([0, 0], h, 70), 3]] : [[on, "fly", 2.95, [...sp, .2], "you", 1.6], [2.95, "hold", "you", "L"]])],
        cams: [{ t: 0, eye: [sp[0] + u[0] * 27 + n[0] * 8, sp[1] + u[1] * 27 + n[1] * 8, 2.5], end: [sp[0] + u[0] * 23 + n[0] * 8, sp[1] + u[1] * 23 + n[1] * 8, 2.3], at: ["you", 0, 0, 2.9], fov: 32 }],
        fx: [[.02, "crack"], ...(go ? [[on, got ? "pop" : "skid"], [on + .15, "skid"], [on + .4, got ? "roar" : "groan"]] : [[2.95, "catchBall"]])] };
    },
    wall(v, c) {
      const u = c.out, R = c.wall, at = (d, s = 0) => [u[0] * d + u[1] * s, u[1] * d - u[0] * s], on = 3.75, go = v !== "hold", got = v === "won", z = Math.max(6.5, Math.min(c.high - .8, 10)), end = R - 2.6;
      return { ask: 2.35, end: got ? 6 : 5.6, slow: go ? [on - .35, on + .3, .32] : null, land: go ? on + .5 : 0, turf: 1,
        actors: { you: { fast: 1, p: go ? [[0, ...at(R - 76)], [.45, ...at(R - 76)], [on - .25, ...at(end)]] : [[0, ...at(R - 76)], [.45, ...at(R - 76)], [2.9, ...at(R - 21)], [4.6, ...at(R - 19)]], look: [[0, [0, 0]], [.45, at(R + 40)], [go ? on - .42 : 3.9, [0, 0]]],
          acts: [[-1, .45, "lead", .2], ...(go ? [[on - .42, on + .5, "leap", .14], ...(got ? [[on + .75, on + 1.5, "liner", .25], [on + 1.55, 99, "show", .35]] : [[on + .9, 99, "sag", .4]])] : [[4.35, 5.1, "low", .25]])] } },
        ball: [[0, "fly", on, [0, 2, 3], got ? "you" : [...at(R - .6), z], 88, [...at(R - 1.4), z]], ...(got ? [[on, "hold", "you", "L"]] : go ? [[on, "fly", 4.45, [...at(R - .6), z], [...at(R - 22, 5), .2], 1], [4.45, "roll", 6, at(R - 22, 5), at(R - 40, 9), 3]] : [[on, "fly", 4.35, [...at(R - .6), z], [...at(R - 18.5, .8), .2], 1], [4.35, "fly", 4.72, [...at(R - 18.5, .8), .2], "you", .8], [4.72, "hold", "you", "L"]])],
        cams: [{ t: 0, eye: [...at(R - 50, 15), 5.2], end: [...at(R - 40, 12), 4.8], at: ["you", 0, 0, 3.6], to: [[...at(R - 3), 6], on - 1.1, on - .2], fov: 36 }],
        fx: [[.02, "crack"], ...(got ? [[on, "pop"], [on + .15, "seats"], [on + .4, "roar"]] : [[on, "seats"], [on + .5, "groan"]])] };
    },
    gun(v, c) {
      const h = [c.home[0] * .84, c.home[1] * .84], L = Math.hypot(h[0] - B3[0], h[1] - B3[1]), rel = 2.0, arr = rel + .45 + L / 150, foot = v === "won" ? arr + .3 : arr - .1, go = v !== "hold", got = v === "won", hop = [lerp(h[0], B3[0], .86), lerp(h[1], B3[1], .86), .3], hot = arr - .2, cut = [h[0] * .55 - 14, h[1] * .72], near = (from, to, d) => { const q = Math.hypot(from[0] - to[0], from[1] - to[1]), k = Math.min(1, d / (q || 1)); return [to[0] + (from[0] - to[0]) * k, to[1] + (from[1] - to[1]) * k]; }, me0 = near(c.home, h, 23), cut0 = near([-32, 138], cut, 34); // already on their way when the picture opens, at a pace a person can run
      return { ask: 1.35, end: go ? foot + 1.8 : 3.6, slow: go ? [Math.min(arr, foot) - .25, Math.max(arr, foot) + .3, .42] : null, land: go ? foot : 0,
        actors: {
          you: { fast: 1, p: [[0, ...me0], [.9, ...h], [1.7, ...h], [2.05, ...away(B3, h, -3)]], look: [[0, "move"], [.7, [0, 0]], [1.3, go ? B3 : cut]], acts: [[.65, 1.25, "low", .2], [1.35, 1.75, "gather", .2], [rel - .15, rel + .65, go ? "throwout" : "throwin", .16]] },
          run1: { fast: 1, p: [[0, 19, 109.3], [.9, 1, 127], [foot, -62.9, 64.6]], look: [[0, "move"]], acts: go ? [[foot - .55, foot, "slide", .22, 99]] : [] },
          f3: { p: [[0, -60, 86], [.2, -60, 86], [1.5, -65.6, 61.6], ...(go && !got ? [[arr - .5, -65.6, 61.6], [arr, -69, 66]] : [])], look: [[0, "you"], [arr + .05, B2]], acts: go ? [[arr - .8, arr + .06, "recv", .3], ...(got ? [[arr + .02, foot + 1.6, "tag", .12]] : [])] : [] },
          f2: { p: [[0, ...cut0], [1.5, ...cut]], look: [[0, "you"]], acts: go ? [] : [[2.5, 3.6, "recv", .3]] },
          ump: { p: [[0, -77, 75]], look: [[0, B3]], acts: go ? [[-1, foot + .3, "idle", .1], [foot + .3, 99, got ? "out" : "safe", .05]] : [] },
        },
        ball: [[0, "roll", .95, [h[0] * .6, h[1] * .6], h, 3], [.95, "hold", "you", "L"], [1.5, "hold", "you", "R"], ...(go ? [[rel - .15 + .8 * REL, "fly", hot, "you", hop, 15], [hot, "fly", arr, hop, "f3", 1], [arr, "hold", "f3", "L"]] : [[rel - .15 + .8 * REL, "fly", 3.05, "you", "f2", 3], [3.05, "hold", "f2", "L"]])],
        cams: [{ t: 0, eye: [...away(B3, h, 17), 6.4], end: [...away(B3, h, 14), 6], at: [lerp(h[0], B3[0], .12), lerp(h[1], B3[1], .12), 4.4], fov: 40 }, ...(go ? [{ t: rel + .6, eye: [-36, 47, 4.7], end: [-39, 49, 4.5], at: [-62, 66, 2.9], fov: 36 }] : [])],
        fx: [[.95, "catchBall"], ...(go ? [[arr, "pop"], [foot - .3, "skid"], [foot + .35, got ? "roar" : "groan"]] : [[3.05, "pop"]])] };
    },
    cs(v) {
      const go = v !== "hold", got = v === "won", rel = 1.7, arr = 3.42, foot = got ? 3.72 : 3.28;
      return { ask: 1.12, end: go ? 5.4 : 3, slow: go ? [Math.min(arr, foot) - .25, Math.max(arr, foot) + .3, .42] : null, land: go ? foot : 0, batter: 1,
        actors: {
          you: { p: [[0, 0, -2.6], ...(go ? [[1.45, 0, -2.6], [1.8, .5, 0]] : [])], look: [[0, [0, 60]], [1.45, B2]], acts: [[-1, 1.3, "crouch", .1], [1.3, 1.5, "mitt", .1], ...(go ? [[1.45, 1.66, "gather", .12], [rel - .1, rel + .5, "throwin", .14]] : [[1.75, 99, "lead", .3]])] },
          f7: { pitch: [0, .85], p: [[0, 0, 60.5]], look: [[0, [0, 0]]] },
          run1: { fast: 1, p: [[0, 55, 72.2], [.75, 55, 72.2], [1.1, 51, 76.2], [foot, .6, 126.4]], look: [[0, "f7"], [.7, "move"]], acts: [[-1, .75, "lead", .2], [foot - .55, foot, "slide", .22, 99]] },
          f1: { p: [[0, 31, 132], [.9, 31, 132], [2.6, -1.4, 129.6]], look: [[0, [0, 0]], [arr + .05, B1]], acts: go ? [[arr - .5, arr + .06, "recv", .3], [arr + .02, foot + 1.6, "tag", .12]] : [] },
          ump: { cut: rel + .62, p: [[0, .3, -6.6], [rel + .62, 10, 143]], look: [[0, [0, 60]], [rel + .62, B2]], acts: [[-1, rel + .6, "crouched", .1], [rel + .6, foot + .35, "idle", .01], [foot + .35, 99, got ? "out" : "safe", .05]] },
        },
        ball: [[0, "hold", "f7", "R"], [.92, "fly", 1.36, "f7", "you", 0], [1.36, "hold", "you", "L"], ...(go ? [[1.55, "hold", "you", "R"], [rel - .1 + .6 * REL, "fly", arr, "you", "f1", 6], [arr, "hold", "f1", "L"]] : [])],
        cams: [{ t: 0, eye: [-8, 19, 4.2], end: [-7, 17, 4], at: [0, -2.4, 3.1], fov: 34 }, ...(go ? [{ t: rel + .62, eye: [-17, 97, 4.6], end: [-13, 101, 4.4], at: [1, 125, 2.8], fov: 34 }] : [])],
        fx: [[1.36, "pop"], ...(go ? [[foot - .3, "skid"], [arr, "pop"], [foot + .4, got ? "roar" : "groan"]] : [])] };
    },
  };
  POSES.crouched = (u, t) => M.umpPose(t);

  /* ---------- playing one ---------- */
  // a clip needs to know the park: where your spot is, how far the wall is behind it
  function setting(stage, pos) {
    const i = POS[pos] ?? 0, h = (stage.fieldHome || [])[i] || [0, 0], a = Math.atan2(h[0], h[1]), deg = a * 180 / PI, pk = stage.park && S.parks ? stage.park : null;
    return { pos, home: h.slice(), out: [Math.sin(a), Math.cos(a)], wall: pk ? S.parks.simWall(pk, deg) : S.wall(deg), high: pk ? S.parks.height(pk, deg) : 8 };
  }
  // where someone is at a moment: straight legs between marks with the corners rounded off, so nobody starts or stops dead
  function along(p, t) {
    if (t <= p[0][0]) return [p[0][1], p[0][2], 0]; let d = 0;
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[1] - a[1], b[2] - a[2]); if (t < b[0]) { const k = (t - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), d + L * k]; } d += L; }
    const e = p[p.length - 1]; return [e[1], e[2], d];
  }
  function spot(a, t) { if (a.cut != null) { const q = t < a.cut ? a.p[0] : a.p[1]; return [q[1], q[2], 0]; } const o = [0, 0, 0], last = a.p[a.p.length - 1][0], w = Math.min(.14, Math.max(0, last - t)); for (let i = -2; i <= 2; i++) along(a.p, t + i * w / 2).forEach((v, k) => { o[k] += v / 5; }); if (a.off) { const k = 1 - sm((t - a.off[3]) / .7); for (let j = 0; j < 3; j++) o[j] += a.off[j] * k; } return o; }
  const actorOf = (st, n) => n === "you" ? st.live.you : n === "ump" ? st.ump : n[0] === "f" ? st.actor(+n[1]) : n === "run0" ? st.runners[0] : st.runners[1];
  function facing(C, a, t) {
    let x = 0, y = 0; const here = spot(a, t);
    for (let i = 0; i < 5; i++) {
      const q = t - .2 + i * .07; if (a.cut != null && q < a.cut !== t < a.cut) continue; let l = a.look[0][1]; for (const [t0, w] of a.look) if (q >= t0) l = w;
      let d; if (l === "move") { const m = spot(a, q - .05), n = spot(a, q + .05); d = [n[0] - m[0], n[1] - m[1]]; if (Math.hypot(...d) < .05) { const e = a.p; let j = 1; while (j < e.length - 1 && e[j][0] < q) j++; d = [e[j][1] - e[j - 1][1], e[j][2] - e[j - 1][2]]; } }
      else { const g = Array.isArray(l) ? l : C.actors[l] ? spot(C.actors[l], t) : [0, 60]; d = [g[0] - here[0], g[1] - here[1]]; }
      const L = Math.hypot(...d) || 1; x += d[0] / L; y += d[1] / L;
    }
    return Math.atan2(x, -y);
  }
  function act(stage, C, name, a, t) {
    const p = actorOf(stage, name); if (!p) return; let [x, y] = spot(a, t); const F = a.bag && stage.forceSpot(a.bag[0], a.bag[1]), on = F ? sm((t - a.bag[2]) / .35) * (1 - sm((t - a.bag[3]) / .3)) : 0; if (on) { x = lerp(x, F.at[0], on); y = lerp(y, F.at[1], on); }
    const m = spot(a, t - .04), n = spot(a, t + .04), v = Math.hypot(n[0] - m[0], n[1] - m[1]) / .08, d = spot(a, t)[2], yaw = facing(C, a, t);
    const f = a.p.length < 2 ? yaw : facing(C, { ...a, look: [[0, "move"]] }, t), back = Math.cos(f - yaw) < -.3, k = a.fast ? .92 : .5; // which way he's going against the way he's looking
    p.hide(false); if (p.bat) p.bat.hidden = true; if (p.flap) p.flap.hidden = true;
    p.place(P(x, y, name === "f7" ? .83 * clamp(1.5 - Math.hypot(x, y - 60.5) / 9, 0, 1) : 0), yaw, name === "you" && C.lefty);
    let q = M.lerpPose(M.readyPose(t + x, .1), std({}), /^run/.test(name) ? 1 : sm((t - C.ask - 1.6) / .7)); /* the play is over: up out of the crouch */ const go = clamp((v - .8) / 5, 0, 1);
    if (go) q = M.lerpPose(q, M.runPose(M.advanceGait(0, back ? -d : d, k), k, 0, 0), go);
    if (a.pitch) { const [s, e] = a.pitch, w = clamp((t - s) / (e - s), 0, 1), o = Math.max(0, t - e - .02); q = M.deliver(w, clamp(o / .7, 0, 1), stage.ab, stage.time, true); }
    for (const [t0, t1, name2, b, until, off = .28] of a.acts || []) { // each act eases in as it starts and out when it is over
      const stop = until ?? t1; if (t < t0 || t > stop + off) continue;
      const w = sm((t - t0) / Math.max(.001, b)) * (1 - sm((t - stop) / off)); if (w <= 0) continue;
      q = M.lerpPose(q, POSES[name2](clamp((t - t0) / (t1 - t0), 0, 1), t, t - t0), w);
    }
    // the out is made with a foot on the base
    if (on) q = stage.plantFoot(p, q, F.foot, a.bag[0], on); else if (a.step) { const k = sm((t - a.step[2]) / .16) * (1 - sm((t - a.step[3]) / .14)); if (k) q = stage.plantFoot(p, q, a.step[1], a.step[0], k); }
    p.pose(q); p.setFace = q;
  }
  function ballAt(stage, C, t) {
    let e = null; for (const b of C.ball) if (t >= b[0]) e = b; if (!e) return null;
    const hand = (n, h) => { const p = actorOf(stage, n); return p && p.handsW ? (h === "R" ? p.handsW.R : p.gloveW || p.handsW.L) : [0, 3, 0]; };
    const pt = (q, h) => typeof q === "string" ? hand(q, h) : P(q[0], q[1], q[2] ?? .25);
    if (e[1] === "hold") { const was = C.ball[C.ball.indexOf(e) - 1], to = hand(e[2], e[3]); if (was && was[1] === "hold" && was[2] === e[2]) return V.lerp(hand(was[2], was[3]), to, sm((t - e[0]) / .14)); return to; }
    const u = clamp((t - e[0]) / (e[2] - e[0]), 0, 1), key = `b${C.ball.indexOf(e)}`, from = typeof e[3] === "string" ? stage.live.left[key] || (stage.live.left[key] = pt(e[3], "R").slice()) : pt(e[3]), to = pt(e[4], "L").slice();
    if (typeof e[4] === "string" && C.actors[e[4]]) { const w = e[6] || spot(C.actors[e[4]], e[2]), k = sm((u - .65) / .35); to[0] = lerp(w[0], to[0], k); to[2] = lerp(-w[1], to[2], k); if (e[6]) to[1] = lerp(w[2], to[1], k); } // headed for where he will be, not trailing after him
    stage.live.air = e[1] === "fly"; // a ball on the ground leaves no streak
    if (e[1] === "roll") { const r = 1 - Math.pow(1 - u, 1.35), q = V.lerp(from, to, r); q[1] = .25 + Math.abs(Math.sin(u * PI * e[5])) * (1 - u) * 1.5; return q; }
    const q = V.lerp(from, to, u); q[1] += 4 * e[5] * u * (1 - u); return q;
  }
  function camAt(stage, C, t) {
    let c = C.cams[0]; for (const x of C.cams) if (t >= x.t) c = x; const i = C.cams.indexOf(c), next = C.cams[i + 1], len = (next ? next.t : C.end) - c.t, L = stage.live, k = sm((t - c.t) / len);
    const eye = c.end ? c.eye.map((v, j) => lerp(v, c.end[j], k)) : c.eye.slice(); let at = c.at;
    if (typeof at[0] === "string") { const a = C.actors[at[0]]; let x = 0, y = 0; for (let j = -3; j <= 3; j++) { const q = spot(a, t + j * .09); x += q[0] / 7; y += q[1] / 7; } at = [x + at[1], y + at[2], at[3]]; }
    if (c.to) { const b = sm((t - c.to[1]) / (c.to[2] - c.to[1])); at = at.map((v, j) => lerp(v, c.to[0][j], b)); }
    // while the question is up the camera slides a few feet round the held picture
    const g = .5 - .5 * Math.cos(Math.min(L.held, 14) * PI / 14), a = g * .22, dx = eye[0] - at[0], dy = eye[1] - at[1], ca = Math.cos(a), sa = Math.sin(a); eye[0] = at[0] + dx * ca - dy * sa; eye[1] = at[1] + dx * sa + dy * ca;
    return { eye: P(...eye), at: P(...at), fov: c.fov };
  }
  const was = SP.playSet;
  SP.playSet = function (st) {
    const s = this.shotState, on = s && s.name === "live" && this.batter && st.mode !== "play";
    if (this.live && (!on || this.live.shot !== s)) { this.live = null; this.tracer.length = 0; }
    if (!on) return was.call(this, st);
    was.call(this, { ...st, mode: "play" }); // any room still standing comes down first
    if (!this.live) this.live = { shot: s, t: s.from0 ? 0 : 0, held: 0, last: -1, left: {}, set: setting(this, s.pos), you: s.side === "field" ? this.actor(POS[s.pos] ?? 0) : this.batter, clips: {} };
    const L = this.live, still = !!st.reducedMotion || !!s.still, dt = Math.min(.05, L.now == null ? 0 : this.time - L.now); L.now = this.time;
    const v = s.pick || "hold", C = L.clips[v] || (L.clips[v] = SCRIPTS[s.play](v, L.set));
    if (v !== "hold" && !C.joined) { C.joined = true; const H = L.clips.hold; /* pick up from exactly where he was while the question was up, and shed the difference on the move */
      if (H) for (const n in C.actors) { const a = C.actors[n], h = H.actors[n]; if (a && h && a.cut == null) { const p = spot(h, C.ask), q = spot(a, C.ask), o = [0, 1, 2].map((j) => p[j] - q[j]); if (Math.hypot(o[0], o[1]) > .05) a.off = [...o, C.ask]; } } }
    C.lefty = !!s.lefty && s.side === "field";
    if (still) L.t = s.pick ? C.pic || callAt(C) || C.end - .3 : C.ask; // one picture: the dive itself, or the moment after the umpire has made the call
    else if (!s.pick && L.t >= C.ask) { L.held += dt; L.t += 0; }
    else { const w = C.slow, k = w && s.pick ? sm((L.t - w[0] + .15) / .15) * (1 - sm((L.t - w[1]) / .25)) : 0; L.t += dt * lerp(1, w ? w[2] : 1, k); if (!s.pick) L.t = Math.min(L.t, C.ask); }
    const t = L.t; L.air = false;
    for (const p of this.runners) p.hide(true);
    if (!C.batter && L.you !== this.batter) this.batter.hide(true); this.umpOn = true;
    for (const n in C.actors) if (C.actors[n]) act(this, C, n, C.actors[n], t);
    if (C.batter) { const B = this.batter; B.hide(false); B.bat.hidden = false; B.place(P(-3.2, .4, 0), PI / 2, false); const q = M.batterPose(0, null, 2.5, 0); B.pose(q, { grip: q.hand, dir: M.batDir(q.az, q.el), free: 0 }); }
    const ball0 = L.ballW; L.ballW = ballAt(this, C, t);
    if (C.joined && !still && L.ballW) { if (!C.ballOff) C.ballOff = ball0 ? V.sub(ball0, L.ballW) : [0, 0, 0]; const k = V.len(C.ballOff) < 8 ? 1 - sm((t - C.ask) / .4) : 0; if (k) L.ballW = V.add(L.ballW, V.mul(C.ballOff, k)); } // one ball, one path, whatever was picked
    if (L.air && !still && L.cam && Math.hypot(L.ballW[0] - L.cam.eye[0], L.ballW[1] - L.cam.eye[1], L.ballW[2] - L.cam.eye[2]) > 60) this.trace(L.ballW); else this.tracer.splice(0, 3);
    L.cam = camAt(this, C, t);
    if (!still) for (const [at, name] of C.fx) if (name && L.last < at && t >= at) { if (root.DingersSound) root.DingersSound.play(name, name === "crack" ? { kind: "line", ev: 101, q: .9 } : name === "pop" ? 88 : name === "roar" ? false : undefined); if (name === "roar") this.excite = 1; }
    if (!still && C.land && L.last < C.land && t >= C.land) { const y = L.you.pos, who = s.side === "field" && !C.turf ? null : y, a = who ? [y[0], .15, y[2]] : P(C.actors.run1 ? spot(C.actors.run1, t)[0] : y[0], C.actors.run1 ? spot(C.actors.run1, t)[1] : -y[2], .15); this.dust(a, 18, { kind: this.surface(a[0], -a[2]) === "grass" ? "grass" : "dirt", a: .4, size: 1.7, speed: 4, up: 1.4, life: .7 }); }
    L.last = t;
    if (s.pick && !L.done && t >= C.end) { L.done = true; if (s.onEnd) setTimeout(s.onEnd, 0); }
    return !C.batter || true;
  };
  SP.liveCam = function () { return this.live ? this.live.cam : { eye: P(0, -20, 10), at: P(0, 60, 4), fov: 36 }; };
  root.DingersLive = { SCRIPTS, POSES, POS, along, spot, setting };
})(typeof self !== "undefined" ? self : this);
