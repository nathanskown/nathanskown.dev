/* Dingers 3D: the ballpark, the players, the broadcast camera and the effects.
   Coordinates: the game rules (sim.js) use feet with x across (first-base side +), y toward the mound, z up.
   The renderer uses x across, y up, z toward the camera, so a rules point (x, fwd, up) sits at [x, up, -fwd]. */
(function (root) {
  "use strict";
  const { V, M, segment, box, lathe, sphere, cyl, quad, plane, xform, merge, tint, Renderer } = root.DGL;
  const S = root.DingersSim, TM = root.DingersTeams;
  const P = (x, f, u) => [x, u, -f];
  const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const hexL = (h) => lin(TM.hex(h)); // a team colour as the 3D renderer needs it
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const eio = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const DISPLAY = "'Bahnschrift','DIN Alternate','Avenir Next Condensed','Roboto Condensed','Arial Narrow',system-ui,sans-serif";

  /* ---------- poses ---------- */
  function lerpPose(a, b, t) {
    if (typeof a === "number") return lerp(a, b, t);
    if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i], t));
    const o = {}; for (const k in a) o[k] = k in b ? lerpPose(a[k], b[k], t) : a[k]; return o;
  }
  function keyed(keys, t) { // keys: [[t, pose], ...]
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i]; return lerpPose(a, b, sm((t - t0) / (t1 - t0))); }
    return keys[keys.length - 1][1];
  }
  function ik(a, t, l1, l2, pole) {
    let d = V.sub(t, a), L = V.len(d); const max = (l1 + l2) * 0.999; if (L > max) { d = V.mul(d, max / L); L = max; t = V.add(a, d); }
    L = Math.max(L, 0.05);
    const dir = V.mul(d, 1 / L), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let pv = V.sub(pole, a); pv = V.sub(pv, V.mul(dir, V.dot(pv, dir))); const pl = V.len(pv);
    pv = pl > 1e-4 ? V.mul(pv, 1 / pl) : [0, -1, 0];
    return V.add(V.add(a, V.mul(dir, x)), V.mul(pv, h));
  }
  const batDir = (az, el) => [Math.sin(az * D2R) * Math.cos(el * D2R), Math.sin(el * D2R), Math.cos(az * D2R) * Math.cos(el * D2R)];

  // batter (right-handed, local: +z = facing the plate, +x = toward the pitcher)
  const B_STANCE = { pelvis: [-0.1, 2.95, -0.2], hipYaw: 0, chestYaw: -0.2, lean: 0.34, tilt: -0.05, footL: [1.0, 0, 0.05], footR: [-1.15, 0, -0.05], fyL: 0.35, fyR: 0.1,
    hand: [-0.45, 5.0, 0.35], az: -120, el: 55, head: 1.25, kneeOut: 0.5 };
  function batterPose(load, sw, pz) {
    const L = Object.assign({}, B_STANCE);
    const ld = clamp(load, 0, 1), lift = Math.sin(clamp((load - 0.15) / 0.7, 0, 1) * Math.PI);
    L.hand = [-0.45 - 0.2 * ld, 5.0 + 0.08 * ld, 0.35 - 0.1 * ld]; L.chestYaw = -0.2 - 0.18 * ld; L.az = -120 - 8 * ld;
    L.footL = [1.0 - 0.15 * lift + 0.35 * ld, 0.45 * lift, 0.05]; L.pelvis = [-0.1 - 0.1 * lift + 0.05 * ld, 2.95 - 0.05 * ld, -0.2];
    if (sw == null) return L;
    const u = clamp(sw, 0, 1);
    const hz = 3.75 + (pz - 2.5) * 0.55, el = -6 - (2.5 - pz) * 14;
    const keys = [
      [0, L],
      [0.5, Object.assign({}, L, { pelvis: [0.25, 2.85, -0.1], hipYaw: 1.05, chestYaw: 0.95, lean: 0.38, footR: [-1.0, 0.1, 0.05], fyR: 1.2, hand: [0.35, hz, 1.1], az: 5, el, head: 0.2 })],
      [1, Object.assign({}, L, { pelvis: [0.35, 2.95, -0.05], hipYaw: 1.4, chestYaw: 2.0, lean: 0.2, footR: [-0.85, 0.25, 0.15], fyR: 1.4, hand: [0.4, 5.35, -0.55], az: 160, el: 30, head: -0.4 })],
    ];
    // the hands arc through the zone rather than cutting a straight line
    const out = keyed(keys, u);
    if (u > 0 && u < 0.5) { const k = Math.sin((u / 0.5) * Math.PI); out.hand = V.add(out.hand, [-0.15 * k, -0.35 * k, 0.45 * k]); }
    if (u >= 0.5 && u < 1) { const k = Math.sin(((u - 0.5) / 0.5) * Math.PI); out.hand = V.add(out.hand, [0.55 * k, 0.1 * k, 0.45 * k]); }
    return out;
  }
  // pitcher (right-handed, local: +z = toward home, +x = glove side)
  const PK = [
    [0, { pelvis: [0, 3.15, 0], hipYaw: 0, chestYaw: 0, lean: 0.08, tilt: 0, footL: [0.45, 0, -0.1], footR: [-0.45, 0, 0.0], fyL: 0, fyR: 0, gHand: [0.15, 4.55, 0.55], tHand: [-0.05, 4.5, 0.55], head: 0, kneeOut: 0.3 }],
    [0.18, { pelvis: [0, 3.15, 0], hipYaw: -0.3, chestYaw: -0.3, lean: 0.05, tilt: 0, footL: [0.3, 0, 0.1], footR: [-0.4, 0, -0.1], fyL: -0.4, fyR: -1.3, gHand: [0.15, 4.7, 0.45], tHand: [0, 4.65, 0.45], head: 0.3, kneeOut: 0.3 }],
    [0.52, { pelvis: [-0.1, 3.3, -0.1], hipYaw: -1.35, chestYaw: -1.45, lean: 0.0, tilt: 0.08, footL: [0.1, 1.85, 0.35], footR: [-0.35, 0, -0.1], fyL: -1.2, fyR: -1.5, gHand: [0.05, 4.8, 0.35], tHand: [-0.1, 4.75, 0.3], head: 1.35, kneeOut: 0.6 }],
    [0.8, { pelvis: [0, 2.75, 2.4], hipYaw: -0.75, chestYaw: -1.35, lean: 0.12, tilt: -0.1, footL: [0.3, 0, 5.0], footR: [-0.45, 0, 0.1], fyL: -0.2, fyR: -1.4, gHand: [1.0, 5.0, 3.6], tHand: [-1.8, 5.0, 0.6], head: 1.25, kneeOut: 0.4 }],
    [0.92, { pelvis: [0, 2.7, 3.0], hipYaw: -0.1, chestYaw: -0.6, lean: 0.3, tilt: -0.15, footL: [0.3, 0, 5.1], footR: [-0.5, 0.2, 0.6], fyL: 0, fyR: -1.0, gHand: [0.8, 4.4, 3.9], tHand: [-1.4, 6.1, 1.9], head: 0.5, kneeOut: 0.4 }],
    [1, { pelvis: [0, 2.6, 3.4], hipYaw: 0.25, chestYaw: 0.45, lean: 0.6, tilt: -0.1, footL: [0.3, 0, 5.1], footR: [-0.55, 0.45, 1.0], fyL: 0.1, fyR: -0.6, gHand: [0.6, 3.9, 3.9], tHand: [-1.3, 5.9, 5.4], head: 0, kneeOut: 0.4 }],
  ];
  const PF = [
    [0, PK[PK.length - 1][1]],
    [0.4, { pelvis: [0, 2.5, 3.9], hipYaw: 0.4, chestYaw: 0.8, lean: 0.95, tilt: 0, footL: [0.3, 0, 5.1], footR: [-0.4, 1.0, 3.2], fyL: 0.3, fyR: 0.2, gHand: [0.4, 3.4, 4.0], tHand: [0.9, 2.9, 5.0], head: 0, kneeOut: 0.4 }],
    [1, { pelvis: [-0.1, 2.75, 4.3], hipYaw: 0, chestYaw: 0, lean: 0.45, tilt: 0, footL: [0.7, 0, 5.0], footR: [-0.8, 0, 4.4], fyL: 0.2, fyR: -0.2, gHand: [0.5, 3.6, 5.2], tHand: [-0.4, 3.5, 5.0], head: 0, kneeOut: 0.5 }],
  ];
  function pitcherPose(w, f) { return f > 0 ? keyed(PF, f) : keyed(PK, w); }
  function readyPose(t, crouch) { // infielders and outfielders
    const b = Math.sin(t * 1.7) * 0.04, c = crouch || 0;
    return { pelvis: [0, 2.75 - 0.35 * c + b, -0.1], hipYaw: 0, chestYaw: 0, lean: 0.35 + 0.3 * c, tilt: 0, footL: [0.95, 0, 0], footR: [-0.95, 0, 0], fyL: 0.3, fyR: -0.3,
      gHand: [0.55, 2.55 - 0.2 * c, 0.75], tHand: [-0.55, 2.55 - 0.2 * c, 0.75], head: 0, kneeOut: 0.6 };
  }
  function catcherPose(glove) {
    return { pelvis: [0, 1.5, -0.35], hipYaw: 0, chestYaw: 0, lean: 0.3, tilt: 0, footL: [0.95, 0, 0.15], footR: [-0.95, 0, 0.15], fyL: 0.5, fyR: -0.5,
      gHand: glove || [0.45, 2.6, 1.15], tHand: [-0.55, 2.2, 0.2], head: 0, kneeOut: 1.4 };
  }
  function umpPose(t) {
    return { pelvis: [0, 2.55, -0.2], hipYaw: 0, chestYaw: 0, lean: 0.75, tilt: 0, footL: [1.0, 0, 0.1], footR: [-1.0, 0, -0.1], fyL: 0.3, fyR: -0.3,
      gHand: [0.75, 2.8, 0.9], tHand: [-0.75, 2.8, 0.9], head: -0.35 + Math.sin(t) * 0.02, kneeOut: 0.8 };
  }

  /* ---------- canvases for decals, the jumbotron and the ribbon board ---------- */
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function backDecal(name, num, fill, edge) {
    const c = canvas(256, 256), x = c.getContext("2d");
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    x.font = `700 40px ${DISPLAY}`; x.fillStyle = fill; x.fillText(String(name || "").toUpperCase().slice(0, 12), 128, 36);
    x.font = `800 150px ${DISPLAY}`; x.lineWidth = 12; x.strokeStyle = edge; x.strokeText(String(num), 128, 150); x.fillStyle = fill; x.fillText(String(num), 128, 150);
    return c;
  }
  function chestDecal(word, fill, edge) {
    const c = canvas(512, 160), x = c.getContext("2d"), w = String(word).slice(0, 14);
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    const size = Math.min(110, 760 / Math.max(4, w.length));
    x.font = `italic 800 ${size}px ${DISPLAY}`;
    x.save(); x.translate(256, 86); x.transform(1, 0, -0.18, 1, 0, 0);
    x.lineWidth = 10; x.strokeStyle = edge; x.strokeText(w, 0, 0); x.fillStyle = fill; x.fillText(w, 0, 0); x.restore();
    return c;
  }
  function numberCanvas(t) {
    const c = canvas(128, 64), x = c.getContext("2d");
    x.font = `800 52px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f2efe4"; x.fillText(t, 64, 34); return c;
  }

  /* ---------- the stage ---------- */
  function Stage(cv) {
    this.cv = cv;
    this.r = new Renderer(cv);
    this.items = []; this.time = 0; this.excite = 0; this.parts = [];
    this.pts = new Float32Array(8 * 6000); this.nPts = 0;
    this.light = {
      dir: V.norm([0.32, -0.78, -0.53]), col: [2.15, 2.05, 1.9],
      dir2: V.norm([-0.45, -0.55, 0.7]), col2: [0.5, 0.55, 0.72],
      sky: [0.17, 0.2, 0.3], gnd: [0.1, 0.085, 0.06], fog: [0.035, 0.042, 0.075], fogD: 0.00105,
      shadowBox: { center: P(0, 45, 0), ext: 105 },
    };
    this.cam = { eye: P(0, -14, 8.2), at: P(0, 45, 3.2), fov: 26 };
    this.shotState = null; this.teamA = [0.2, 0.3, 0.6]; this.teamB = [0.9, 0.7, 0.2];
    this.trail = []; this.tracer = [];
    this.meshes();
    this.buildPark();
  }
  const SP = Stage.prototype;
  SP.add = function (mesh, mat, model, shadow) { const it = { mesh, mat, model: model || M.ident(), nm: null, shadow: !!shadow }; this.items.push(it); return it; };
  SP.meshes = function () {
    const r = this.r;
    this.m = {
      sphere: r.mesh(sphere(1, 20, 12)), sphereLo: r.mesh(sphere(1, 12, 8)),
      limb: r.mesh(cyl(1, 0.8, 1, 12)),
      // sculpted limbs (unit length along +y; segment() scales the radius)
      thigh: r.mesh(lathe([[0.001, -0.08], [0.8, -0.04], [0.98, 0.12], [1.0, 0.3], [0.9, 0.6], [0.72, 0.88], [0.66, 1.0], [0.4, 1.06], [0.001, 1.08]], 16)),
      calf: r.mesh(lathe([[0.001, -0.04], [0.62, 0.0], [0.78, 0.12], [0.98, 0.3], [0.92, 0.48], [0.66, 0.78], [0.5, 0.96], [0.3, 1.02], [0.001, 1.04]], 16)),
      cuff: r.mesh(lathe([[0.001, -0.06], [0.85, -0.03], [1.0, 0.15], [1.0, 0.7], [0.96, 1.0], [0.6, 1.02], [0.001, 1.03]], 16)),
      upperArm: r.mesh(lathe([[0.001, -0.1], [0.82, -0.05], [1.0, 0.18], [0.96, 0.5], [0.76, 0.9], [0.5, 1.04], [0.001, 1.08]], 14)),
      fore: r.mesh(lathe([[0.001, -0.08], [0.8, -0.04], [1.0, 0.2], [0.86, 0.6], [0.62, 0.96], [0.4, 1.02], [0.001, 1.04]], 14)),
      sleeve: r.mesh(lathe([[0.85, -0.05], [1.0, 0.1], [1.04, 0.6], [1.06, 1.0], [0.97, 1.0]], 14)),
      cleat: r.mesh(lathe([[0.001, -0.5], [0.55, -0.48], [0.85, -0.3], [1, 0], [0.95, 0.3], [0.7, 0.5], [0.001, 0.52]], 14)),
      hand: r.mesh(sphere(1, 12, 8)), tube: r.mesh(cyl(1, 1, 1, 14)), tubeCap: r.mesh(cyl(1, 1, 1, 16, true)),
      cube: r.mesh(box(1, 1, 1)), quad: r.mesh(quad(1, 1)),
      torso: r.mesh(lathe([[0.001, -0.02], [0.4, 0.0], [0.42, 0.35], [0.47, 0.9], [0.53, 1.35], [0.56, 1.6], [0.46, 1.8], [0.2, 1.92], [0.001, 1.95]], 22, { sz: 0.66 })),
      helmet: r.mesh(lathe([[0.49, -0.12], [0.5, 0.05], [0.47, 0.25], [0.36, 0.42], [0.2, 0.5], [0.001, 0.52]], 22)),
      cap: r.mesh(lathe([[0.4, -0.02], [0.41, 0.12], [0.36, 0.3], [0.2, 0.4], [0.001, 0.42]], 18)),
      bat: r.mesh(lathe([[0.001, 0], [0.085, 0], [0.09, 0.04], [0.05, 0.09], [0.045, 0.9], [0.06, 1.45], [0.105, 2.15], [0.112, 2.7], [0.1, 2.8], [0.001, 2.81]], 16)),
      ball: r.mesh(sphere(1, 24, 14)),
    };
  };

  /* ---------- park ---------- */
  SP.buildPark = function () {
    const r = this.r, m = this.m;
    const mat = (o) => Object.assign({ col: [1, 1, 1], spec: 0.15, shin: 24 }, o);
    // sky dome
    this.sky = { mesh: r.mesh(sphere(3000, 32, 16)), mat: mat({ mode: 3, unlit: true, noDepth: true }), model: M.ident() };
    // ground (one big plane; the shader paints grass, clay and chalk)
    this.add(r.mesh(plane(1800, 1800, 1, 1)), mat({ mode: 1 }), M.trs(P(0, 260, 0), 0, 1));
    // mound
    this.add(r.mesh(lathe([[0.001, 0.83], [1.8, 0.83], [3, 0.74], [6, 0.32], [9, 0.04], [9.6, -0.1]], 40)), mat({ mode: 1 }), M.trs(P(0, 60.5, 0), 0, 1), true);
    const white = mat({ col: [0.95, 0.94, 0.9], spec: 0.2 });
    this.add(m.cube, white, M.trs(P(0, 60.5, 0.86), 0, [2, 0.12, 0.5]), true);
    for (const [x, f] of [[63.6, 63.6], [0, 127.3], [-63.6, 63.6]]) this.add(m.cube, white, M.trs(P(x, f, 0.12), Math.PI / 4, [1.25, 0.28, 1.25]), true);
    // home plate (pentagon)
    const hp = { p: [], n: [], u: [], c: [], i: [] }, pts = [[-0.71, 1.42], [0.71, 1.42], [0.71, 0.71], [0, 0], [-0.71, 0.71]];
    pts.forEach(([x, f]) => { hp.p.push(...P(x, f, 0.04)); hp.n.push(0, 1, 0); hp.u.push(0, 0); hp.c.push(1, 1, 1); });
    hp.i.push(0, 1, 2, 0, 2, 3, 0, 3, 4);
    this.add(r.mesh(hp), white, M.ident());
    // pitcher's rosin + on-deck circles are left to the imagination; add the outfield wall
    const wallG = { p: [], n: [], u: [], c: [], i: [] }; let arc = 0, prev = null;
    for (let a = -47; a <= 47; a += 1) {
      const R = S.wall(clamp(a, -45, 45)) + (Math.abs(a) > 45 ? 0 : 0), t = a * D2R, x = R * Math.sin(t), f = R * Math.cos(t);
      if (prev) arc += Math.hypot(x - prev[0], f - prev[1]);
      prev = [x, f];
      const n = V.norm([-Math.sin(t), 0, Math.cos(t)]);
      const b = wallG.p.length / 3;
      wallG.p.push(...P(x, f, 0), ...P(x, f, 10)); wallG.n.push(...n, ...n); wallG.u.push(arc / 10, 0, arc / 10, 1); wallG.c.push(1, 1, 1, 1, 1, 1);
      if (a > -47) wallG.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
    }
    this.add(r.mesh(wallG), mat({ mode: 5, col: [0.05, 0.2, 0.13], p: [1, 0, 0, 0], spec: 0.1 }), M.ident());
    // distance markers
    for (const [a, t] of [[0, "400"], [-30, "355"], [30, "355"], [-44, "330"], [44, "330"]]) {
      const R = S.wall(a) - 0.4, rad = a * D2R, tex = r.texture(numberCanvas(t), true);
      this.add(m.quad, mat({ tex, alphaTest: 0.4, spec: 0 }), M.basis(P(R * Math.sin(rad), R * Math.cos(rad), 6.2), V.mul([Math.cos(rad), 0, Math.sin(rad)], 6.5), [0, 3.2, 0], [-Math.sin(rad), 0, Math.cos(rad)]));
    }
    // foul poles
    const yellow = mat({ col: [1, 0.78, 0.1], emis: [0.5, 0.36, 0.02], spec: 0.5 });
    for (const s of [-1, 1]) { const R = 331, x = s * R * Math.SQRT1_2, f = R * Math.SQRT1_2; this.add(m.tube, yellow, segment(P(x, f, 0), P(x, f, 80), 0.6)); }
    // batter's eye
    this.add(m.cube, mat({ col: [0.02, 0.07, 0.045], spec: 0.02 }), M.trs(P(0, 428, 22), 0, [120, 44, 8]));
    // stands
    const crowd = mat({ mode: 2, spec: 0.02 });
    const fascia = mat({ col: [0.06, 0.08, 0.16], spec: 0.25, shin: 40 });
    const bowl = (cx, cf, a0, a1, rIn, rOut, h0, h1, front) => {
      const g = { p: [], n: [], u: [], c: [], i: [] }, fr = { p: [], n: [], u: [], c: [], i: [] };
      const step = 1.5, nA = Math.ceil((a1 - a0) / step); let arcLen = 0;
      for (let j = 0; j <= nA; j++) {
        const a = (a0 + ((a1 - a0) * j) / nA) * D2R, ri = typeof rIn === "function" ? rIn(a / D2R) : rIn;
        const sx = Math.sin(a), sf = Math.cos(a);
        const inn = P(cx + sx * ri, cf + sf * ri, h0), out = P(cx + sx * (ri + rOut), cf + sf * (ri + rOut), h1);
        if (j) arcLen += ((a1 - a0) / nA) * D2R * (ri + rOut * 0.5);
        const toC = V.norm([-sx, 0, sf]);
        const slope = V.norm(V.sub(out, inn)), nrm = V.norm(V.add([0, 1, 0], V.mul(toC, (h1 - h0) / rOut)));
        void slope;
        const b = g.p.length / 3;
        g.p.push(...inn, ...out); g.n.push(...nrm, ...nrm); g.u.push(arcLen / 2.2, 0, arcLen / 2.2, rOut / 3); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
        const fb = fr.p.length / 3, base = P(cx + sx * ri, cf + sf * ri, front == null ? 0 : front);
        fr.p.push(...base, ...inn); fr.n.push(...toC, ...toC); fr.u.push(arcLen / 20, 0, arcLen / 20, 1); fr.c.push(1, 1, 1, 1, 1, 1);
        if (j) fr.i.push(fb - 2, fb, fb - 1, fb - 1, fb, fb + 1);
      }
      this.add(r.mesh(g), crowd, M.ident());
      this.add(r.mesh(fr), fascia, M.ident());
      return arcLen;
    };
    // outfield bleachers (follow the wall)
    bowl(0, 0, -50, -11, (a) => S.wall(clamp(a, -45, 45)) + 14, 120, 13, 78, 0);
    bowl(0, 0, 11, 50, (a) => S.wall(clamp(a, -45, 45)) + 14, 120, 13, 78, 0);
    // lower bowl around the infield, upper deck above it
    bowl(0, 55, 62, 298, 118, 120, 5, 58, 0);
    const deckLen = bowl(0, 55, 66, 294, 165, 140, 76, 160, 64);
    // ribbon board on the upper-deck facade
    this.ribbonCv = canvas(1024, 64); this.ribbonTex = r.texture(this.ribbonCv, false);
    { const gl = r.gl; gl.bindTexture(gl.TEXTURE_2D, this.ribbonTex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); }
    const rb = { p: [], n: [], u: [], c: [], i: [] };
    for (let j = 0, n = 120; j <= n; j++) {
      const a = (66 + (228 * j) / n) * D2R, sx = Math.sin(a), sf = Math.cos(a), ri = 164;
      const b = rb.p.length / 3, toC = [-sx, 0, sf];
      rb.p.push(...P(sx * ri, 55 + sf * ri, 66), ...P(sx * ri, 55 + sf * ri, 75)); rb.n.push(...toC, ...toC);
      rb.u.push((j / n) * 9, 0, (j / n) * 9, 1); rb.c.push(1, 1, 1, 1, 1, 1);
      if (j) rb.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
    }
    this.ribbonMat = mat({ mode: 6, tex: this.ribbonTex, emis: [2.2, 0, 0], p: [0.02, 0, 0, 0] });
    this.add(r.mesh(rb), this.ribbonMat, M.ident());
    void deckLen;
    // vertical bands and flat rings around the bowl: roof, concourse, railings
    const band = (cx, cf, a0, a1, R, h0, h1, mt, uScale) => {
      const g = { p: [], n: [], u: [], c: [], i: [] }, n = Math.ceil((a1 - a0) / 1.5);
      for (let j = 0; j <= n; j++) {
        const a = (a0 + ((a1 - a0) * j) / n) * D2R, sx = Math.sin(a), sf = Math.cos(a), b = g.p.length / 3, toC = [-sx, 0, sf];
        g.p.push(...P(cx + sx * R, cf + sf * R, h0), ...P(cx + sx * R, cf + sf * R, h1)); g.n.push(...toC, ...toC);
        const uu = (j / n) * (uScale || 1); g.u.push(uu, 0, uu, 1); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
      }
      return this.add(r.mesh(g), mt, M.ident());
    };
    const ring = (cx, cf, a0, a1, r0, r1, h0, h1, mt) => {
      const g = { p: [], n: [], u: [], c: [], i: [] }, n = Math.ceil((a1 - a0) / 1.5);
      for (let j = 0; j <= n; j++) {
        const a = (a0 + ((a1 - a0) * j) / n) * D2R, sx = Math.sin(a), sf = Math.cos(a), b = g.p.length / 3;
        g.p.push(...P(cx + sx * r0, cf + sf * r0, h0), ...P(cx + sx * r1, cf + sf * r1, h1)); g.n.push(0, -1, 0, 0, -1, 0);
        g.u.push(j / n, 0, j / n, 1); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
      }
      return this.add(r.mesh(g), mt, M.ident());
    };
    const steel = mat({ col: [0.035, 0.04, 0.055], spec: 0.35, shin: 30 });
    // the upper deck's back wall: a lit concourse of suites and windows
    band(0, 55, 66, 294, 305, 160, 190, mat({ mode: 10, p: [260, 3, 0, 0], spec: 0.1 }));
    // a roof canopy over the upper deck, with a strip of lights along its front edge
    ring(0, 55, 66, 294, 238, 318, 196, 190, steel);
    band(0, 55, 66, 294, 238, 192.5, 196, steel);
    band(0, 55, 66, 294, 239, 191, 192.6, mat({ mode: 4, emis: [5.5, 5.2, 4.6], p: [300, 1, 0, 0], unlit: true }));
    for (let a = 70; a <= 290; a += 22) { const t = a * D2R; this.add(m.tube, steel, segment(P(Math.sin(t) * 300, 55 + Math.cos(t) * 300, 150), P(Math.sin(t) * 300, 55 + Math.cos(t) * 300, 196), 1.4)); }
    // railings: the lower bowl's front wall and the upper deck's facade
    band(0, 55, 62, 298, 117.6, 5, 5.5, mat({ col: [0.55, 0.57, 0.6], spec: 0.8, shin: 60 }));
    band(0, 55, 62, 298, 117.7, 0, 5, mat({ col: [0.02, 0.035, 0.07], spec: 0.25 }));
    band(0, 55, 66, 294, 165.4, 76, 77, mat({ col: [0.55, 0.57, 0.6], spec: 0.8, shin: 60 }));
    // dugouts
    for (const s of [-1, 1]) {
      const x = s * 92, f = 40, yaw = s > 0 ? -Math.PI / 4 : Math.PI / 4;
      this.add(m.cube, mat({ col: [0.03, 0.03, 0.04], spec: 0 }), M.trs(P(x, f, 2.5), yaw, [6, 5, 70]));
      this.add(m.cube, mat({ col: [0.1, 0.16, 0.32], spec: 0.3 }), M.trs(P(x + s * 1.5, f - 1.5, 5.4), yaw, [9, 0.8, 72]));
    }
    // light towers: emissive banks that bloom
    const lampMat = mat({ mode: 4, emis: [7.5, 7.1, 6.4], p: [8, 4, 0, 0], unlit: true });
    const towerMat = mat({ col: [0.12, 0.13, 0.17], spec: 0.4 });
    this.towers = [];
    for (const [a, R, cf, H] of [[-72, 300, 55, 215], [72, 300, 55, 215], [-118, 300, 55, 205], [118, 300, 55, 205], [-30, 520, 0, 190], [30, 520, 0, 190]]) {
      const t = a * D2R, base = P(Math.sin(t) * R, cf + Math.cos(t) * R, 0), top = V.add(base, [0, H, 0]);
      this.add(m.tube, towerMat, segment(base, top, 2.2));
      const toField = V.norm(V.sub(P(0, 90, 0), top)), side = V.norm(V.cross([0, 1, 0], toField)), upv = V.cross(toField, side);
      this.add(m.cube, lampMat, M.basis(V.add(top, [0, 12, 0]), V.mul(side, 52), V.mul(upv, 26), V.mul(toField, 3)));
      this.add(m.cube, towerMat, M.basis(V.sub(V.add(top, [0, 12, 0]), V.mul(toField, 2.5)), V.mul(side, 54), V.mul(upv, 28), V.mul(toField, 2)));
      this.towers.push(V.add(top, [0, 12, 0]));
    }
    // jumbotron above the batter's eye
    this.boardCv = canvas(512, 224); this.boardTex = r.texture(this.boardCv, true); this.boardKey = "";
    this.add(m.cube, mat({ col: [0.03, 0.03, 0.05], spec: 0.5 }), M.trs(P(0, 470, 70), 0, [104, 50, 5]));
    this.add(m.quad, mat({ mode: 6, tex: this.boardTex, emis: [1.7, 0, 0] }), M.basis(P(0, 467.4, 70), [96, 0, 0], [0, 42, 0], [0, 0, 1]));
    for (const s of [-1, 1]) this.add(m.tube, towerMat, segment(P(s * 34, 471, 0), P(s * 34, 471, 46), 1.8));
    // city skyline beyond the park
    const sky = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      const a = (-95 + rnd() * 190) * D2R, R = 950 + rnd() * 600, w = 40 + rnd() * 90, h = 60 + Math.pow(rnd(), 2) * 420, d = 40 + rnd() * 70;
      const g = box(w, h, d);
      for (let k = 0; k < g.u.length; k += 2) { g.u[k] *= Math.max(w, d) / 14; g.u[k + 1] *= h / 14; }
      sky.push(xform(g, M.trs(P(Math.sin(a) * R, 120 + Math.cos(a) * R, h / 2), -a, 1)));
    }
    this.add(r.mesh(merge(sky)), mat({ mode: 10, p: [1, 1, 0, 0], spec: 0.1 }), M.ident());
  };

  /* ---------- people ---------- */
  function Person(st, look, o) {
    o = o || {};
    this.st = st; this.mirror = false; this.pos = [0, 0, 0]; this.yaw = 0; this.role = o.role || "field";
    const m = st.m, mat = (x) => Object.assign({ col: [1, 1, 1], spec: 0.12, shin: 20 }, x);
    const sh = o.shadow !== false;
    const jersey = mat({ col: look.jersey, mode: look.pin ? 9 : 0, p: [22, 0.85, 0, 0], p2: look.pinCol ? look.pinCol.concat(1) : [0, 0, 0, 0], spec: 0.08 });
    const pants = mat({ col: look.pants, spec: 0.06 });
    const under = mat({ col: look.under, spec: 0.1 });
    const skin = mat({ col: look.skin, spec: 0.22, shin: 30 });
    const sock = mat({ col: look.socks, spec: 0.05 });
    const cleat = mat({ col: look.cleats, spec: 0.6, shin: 60 });
    const lid = mat({ col: look.lid, spec: look.lidSpec == null ? 0.9 : look.lidSpec, shin: look.lidShin || 90 });
    const belt = mat({ col: [0.06, 0.06, 0.07], spec: 0.4 });
    const glove = mat({ col: look.glove || [0.36, 0.2, 0.09], spec: 0.35, shin: 30 });
    const add = (k, mesh, mt, s) => { const it = st.add(mesh, mt, null, sh && s !== false); this[k] = it; return it; };
    add("torso", m.torso, jersey); add("pelvis", m.sphere, pants); add("belt", m.tube, belt);
    add("neck", m.tube, skin); add("head", m.sphere, skin);
    add("lid", look.helmet ? m.helmet : m.cap, lid); add("brim", m.cube, lid);
    if (look.helmet) add("flap", m.sphere, lid);
    for (const s of ["L", "R"]) {
      add("thigh" + s, m.thigh, pants); add("knee" + s, m.sphereLo, pants); add("shinL" + s, m.calf, sock); add("shinU" + s, m.cuff, pants);
      add("foot" + s, m.cleat, cleat); add("upper" + s, m.upperArm, under); add("sleeve" + s, m.sleeve, jersey); add("shoulder" + s, m.sphereLo, jersey);
      add("elbow" + s, m.sphereLo, under); add("fore" + s, m.fore, look.bareArms ? skin : under); add("hand" + s, m.sphereLo, look.batGlove ? mat({ col: look.batGlove, spec: 0.3 }) : skin);
    }
    if (o.face) {
      const dark = mat({ col: [0.02, 0.015, 0.012], spec: 0.9, shin: 120 }), white = mat({ col: [0.85, 0.83, 0.8], spec: 0.5, shin: 60 });
      const brow = mat({ col: look.hair || [0.03, 0.02, 0.015], spec: 0.05 }), lip = mat({ col: V.mul(look.skin, 0.62), spec: 0.3 });
      for (const sd of ["L", "R"]) { add("eyeW" + sd, m.sphereLo, white, false); add("eye" + sd, m.sphereLo, dark, false); add("brow" + sd, m.cube, brow, false); add("ear" + sd, m.sphereLo, skin, false); if (look.eyeBlack) add("eb" + sd, m.cube, dark, false); }
      add("nose", m.sphereLo, skin, false); add("mouth", m.cube, lip, false); add("jaw", m.sphere, skin);
    }
    if (look.mitt) add("mitt", m.sphere, glove);
    if (look.mask) add("mask", m.cube, mat({ col: [0.05, 0.05, 0.06], spec: 0.7, shin: 60 }));
    if (look.chest) add("chestPad", m.cube, mat({ col: look.chest, spec: 0.3 }));
    if (look.bat) add("bat", m.bat, mat({ col: look.bat, spec: look.batSpec || 0.7, shin: 70 }));
    if (look.backTex) add("back", m.quad, mat({ tex: look.backTex, alphaTest: 0.35, spec: 0.05 }), false);
    if (look.chestTex) add("front", m.quad, mat({ tex: look.chestTex, alphaTest: 0.35, spec: 0.05 }), false);
    this.look = look;
  }
  const PP = Person.prototype;
  PP.place = function (pos, yaw, mirror) { this.pos = pos; this.yaw = yaw; this.mirror = !!mirror; };
  PP.hide = function (h) { for (const k in this) if (this[k] && this[k].mesh) this[k].hidden = h; };
  PP.W = function (p) { const q = this.mirror ? [-p[0], p[1], p[2]] : p; return V.add(this.pos, V.rotY(q, this.yaw)); };
  PP.Wd = function (d) { const q = this.mirror ? [-d[0], d[1], d[2]] : d; return V.rotY(q, this.yaw); };
  PP.local = function (w) { const q = V.rotY(V.sub(w, this.pos), -this.yaw); return this.mirror ? [-q[0], q[1], q[2]] : q; };
  PP.pose = function (Q, bat) {
    const W = (p) => this.W(p), Wd = (d) => this.Wd(d);
    const up = [0, 1, 0];
    const hf = V.rotY([0, 0, 1], Q.hipYaw), hl = V.rotY([1, 0, 0], Q.hipYaw);
    const pel = Q.pelvis;
    const hipL = V.add(pel, V.add(V.mul(hl, 0.33), [0, -0.14, 0])), hipR = V.add(pel, V.add(V.mul(hl, -0.33), [0, -0.14, 0]));
    const ankL = V.add(Q.footL, [0, 0.3, 0]), ankR = V.add(Q.footR, [0, 0.3, 0]);
    const kpL = V.add(hipL, V.add(V.mul(V.rotY([0, 0, 1], (Q.fyL || 0) * 0.5 + Q.hipYaw * 0.5), 3), V.mul(hl, Q.kneeOut || 0.3)));
    const kpR = V.add(hipR, V.add(V.mul(V.rotY([0, 0, 1], (Q.fyR || 0) * 0.5 + Q.hipYaw * 0.5), 3), V.mul(hl, -(Q.kneeOut || 0.3))));
    const kneeL = ik(hipL, ankL, 1.62, 1.55, kpL), kneeR = ik(hipR, ankR, 1.62, 1.55, kpR);
    // chest frame
    const f0 = V.rotY([0, 0, 1], Q.chestYaw), l0 = V.rotY([1, 0, 0], Q.chestYaw);
    let u = V.norm(V.add(V.mul(up, Math.cos(Q.lean)), V.mul(f0, Math.sin(Q.lean))));
    const f = V.norm(V.sub(V.mul(f0, Math.cos(Q.lean)), V.mul(up, Math.sin(Q.lean))));
    u = V.norm(V.add(V.mul(u, Math.cos(Q.tilt || 0)), V.mul(l0, Math.sin(Q.tilt || 0))));
    const l = V.norm(V.cross(u, f));
    const spine = V.add(pel, [0, 0.12, 0]);
    const shL = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, 0.66), V.mul(f, 0.04)));
    const shR = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, -0.66), V.mul(f, 0.04)));
    const neck = V.add(spine, V.mul(u, 1.88));
    const hy = Q.head || 0, hfwd = V.norm(V.add(V.mul(f, Math.cos(hy)), V.mul(l, Math.sin(hy)))), hl2 = V.norm(V.cross(u, hfwd));
    const head = V.add(V.add(neck, V.mul(u, 0.42)), V.mul(hfwd, 0.06));
    // hands
    let hL, hR;
    if (bat) { // both hands on the handle
      const g = bat.grip; hL = V.add(g, V.mul(bat.dir, 0.22)); hR = g;
    } else { hL = Q.gHand; hR = Q.tHand; }
    const epL = V.add(shL, V.add(V.mul(l, 0.7), V.add(V.mul(u, -1.3), V.mul(f, -0.4))));
    const epR = V.add(shR, V.add(V.mul(l, bat ? -1.4 : -0.7), V.add(V.mul(u, bat ? -0.2 : -1.3), V.mul(f, -0.5))));
    const elL = ik(shL, hL, 1.02, 0.98, Q.epL || epL), elR = ik(shR, hR, 1.02, 0.98, Q.epR || epR);

    const set = (it, mtx) => { if (!it) return; it.model = mtx; it.nm = null; };
    const seg = (it, a, b, r) => set(it, segment(W(a), W(b), r));
    const ball = (it, c, r) => set(it, M.basis(W(c), [r, 0, 0], [0, r, 0], [0, 0, r]));
    const frame = (it, o, X, Y, Z) => set(it, M.basis(W(o), Wd(X), Wd(Y), Wd(Z)));
    // legs
    for (const [s, hip, knee, ank, fy] of [["L", hipL, kneeL, ankL, Q.fyL || 0], ["R", hipR, kneeR, ankR, Q.fyR || 0]]) {
      seg(this["thigh" + s], hip, knee, 0.34); ball(this["knee" + s], knee, 0.23);
      seg(this["shinL" + s], knee, ank, 0.235); seg(this["shinU" + s], knee, V.lerp(knee, ank, 0.4), 0.255);
      const fd = V.rotY([0, 0, 1], fy), fl = V.rotY([1, 0, 0], fy);
      frame(this["foot" + s], V.add(V.add(ank, [0, -0.2, 0]), V.mul(fd, 0.28)), V.mul(fl, 0.19), V.mul(fd, 0.56), [0, 0.15, 0]);
    }
    frame(this.pelvis, V.add(pel, [0, 0.0, 0]), V.mul(hl, 0.5), [0, 0.36, 0], V.mul(hf, 0.36));
    frame(this.belt, V.add(spine, V.mul(u, -0.02)), V.mul(l, 0.45), V.mul(u, 0.16), V.mul(f, 0.32));
    frame(this.torso, spine, l, u, f);
    seg(this.neck, neck, V.add(neck, V.mul(u, 0.3)), 0.16);
    frame(this.head, head, V.mul(hl2, 0.36), V.mul(u, 0.42), V.mul(hfwd, 0.38));
    frame(this.lid, V.add(V.add(head, V.mul(u, this.look.helmet ? 0.14 : 0.12)), V.mul(hfwd, -0.02)), V.mul(hl2, this.look.helmet ? 0.86 : 0.98), V.mul(u, this.look.helmet ? 0.92 : 0.9), V.mul(hfwd, this.look.helmet ? 0.9 : 0.98));
    const brimFwd = this.look.helmet ? 0.5 : 0.56;
    frame(this.brim, V.add(V.add(head, V.mul(hfwd, brimFwd)), V.mul(u, this.look.helmet ? 0.12 : 0.07)), V.mul(hl2, 0.6), V.mul(u, 0.05), V.mul(hfwd, this.look.helmet ? 0.28 : 0.44));
    if (this.flap) { // ear flap on the side facing the pitcher (the batter's front side)
      const side = this.look.flapSide || 1;
      frame(this.flap, V.add(V.add(head, V.mul(hl2, 0.36 * side)), V.mul(u, -0.2)), V.mul(hl2, 0.16), V.mul(u, 0.32), V.mul(hfwd, 0.3));
    }
    if (this.nose) { // a face: eyes, brows, nose, ears, mouth and a jaw
      const at = (fx, fy, fz) => V.add(V.add(V.add(head, V.mul(hl2, fx)), V.mul(u, fy)), V.mul(hfwd, fz));
      for (const [sd, k] of [["L", 1], ["R", -1]]) {
        frame(this["eyeW" + sd], at(0.13 * k, -0.01, 0.31), V.mul(hl2, 0.068), V.mul(u, 0.05), V.mul(hfwd, 0.05));
        frame(this["eye" + sd], at(0.13 * k, -0.01, 0.345), V.mul(hl2, 0.034), V.mul(u, 0.036), V.mul(hfwd, 0.025));
        frame(this["brow" + sd], at(0.13 * k, 0.075, 0.335), V.mul(hl2, 0.13), V.mul(u, 0.028), V.mul(hfwd, 0.04));
        frame(this["ear" + sd], at(0.355 * k, 0.0, -0.02), V.mul(hl2, 0.05), V.mul(u, 0.1), V.mul(hfwd, 0.075));
        if (this["eb" + sd]) frame(this["eb" + sd], at(0.13 * k, -0.095, 0.315), V.mul(hl2, 0.1), V.mul(u, 0.03), V.mul(hfwd, 0.03));
      }
      frame(this.nose, at(0, -0.09, 0.36), V.mul(hl2, 0.055), V.mul(u, 0.085), V.mul(hfwd, 0.07));
      frame(this.mouth, at(0, -0.22, 0.3), V.mul(hl2, 0.11), V.mul(u, 0.018), V.mul(hfwd, 0.04));
      frame(this.jaw, at(0, -0.19, 0.1), V.mul(hl2, 0.29), V.mul(u, 0.22), V.mul(hfwd, 0.25));
    }
    if (this.mask) frame(this.mask, V.add(V.add(head, V.mul(hfwd, 0.38)), V.mul(u, -0.05)), V.mul(hl2, 0.5), V.mul(u, 0.55), V.mul(hfwd, 0.12));
    if (this.chestPad) frame(this.chestPad, V.add(V.add(spine, V.mul(u, 1.05)), V.mul(f, 0.3)), V.mul(l, 0.95), V.mul(u, 1.4), V.mul(f, 0.12));
    // arms
    for (const [s, sh, el, hd] of [["L", shL, elL, hL], ["R", shR, elR, hR]]) {
      ball(this["shoulder" + s], sh, 0.27);
      seg(this["upper" + s], sh, el, 0.2); seg(this["sleeve" + s], sh, V.lerp(sh, el, 0.5), 0.215);
      ball(this["elbow" + s], el, 0.15);
      seg(this["fore" + s], el, hd, 0.165); ball(this["hand" + s], hd, 0.16);
    }
    if (this.mitt) { const g = hL; frame(this.mitt, V.add(g, V.mul(f, 0.1)), V.mul(l, 0.42), V.mul(u, 0.5), V.mul(f, 0.2)); }
    if (this.bat && bat) set(this.bat, segment(W(V.sub(bat.grip, V.mul(bat.dir, 0.12))), W(V.add(bat.grip, V.mul(bat.dir, 0.88))), 1));
    // jersey lettering: back reads correctly from behind, chest from the front, mirrored or not
    const flip = this.mirror ? -1 : 1;
    if (this.back) {
      const o = V.add(V.add(spine, V.mul(u, 1.28)), V.mul(f, -0.335));
      set(this.back, M.basis(W(o), V.mul(Wd(V.mul(l, -1)), 0.92 * flip), Wd(V.mul(u, 0.92)), Wd(V.mul(f, -1))));
    }
    if (this.front) {
      const o = V.add(V.add(spine, V.mul(u, 1.3)), V.mul(f, 0.345));
      set(this.front, M.basis(W(o), V.mul(Wd(l), 0.95 * flip), Wd(V.mul(u, 0.3)), Wd(f)));
    }
    this.handsW = { L: W(hL), R: W(hR) };
    this.headW = W(head);
    return { hL, hR };
  };

  /* ---------- looks ---------- */
  const SKINS = [[0.68, 0.4, 0.27], [0.5, 0.27, 0.15], [0.29, 0.14, 0.07], [0.15, 0.07, 0.035], [0.78, 0.5, 0.36]];
  const HEL = { gloss: [0.9, 90], matte: [0.08, 8], chrome: [1.8, 160] };
  SP.lookFor = function (team, home, o) {
    const h = hexL, A = h(team.a), B = h(team.b), white = h(team.home || "#f4f2ec"), gray = [0.36, 0.38, 0.41];
    const jersey = home ? white : gray;
    const out = Object.assign({
      jersey, pants: jersey, under: A, socks: A, cleats: [0.08, 0.08, 0.09], skin: SKINS[(o && o.skin) || 0], lid: A, pin: home && team.pin, pinCol: A,
      glove: [0.36, 0.2, 0.09],
    }, o || {});
    out.skin = SKINS[((o && o.skin) || 0) % SKINS.length];
    return out;
  };

  /* ---------- cast ---------- */
  SP.setCast = function (c) {
    // c: { team, opp, gear: {bat, batSpec, helmet: 'gloss'|..., cleats}, name, number, ab }
    if (this.cast) for (const it of this.cast) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
    const before = this.items.length;
    const r = this.r, h = hexL, team = c.team, opp = c.opp;
    this.teamA = h(team.a); this.teamB = h(team.b); this.teamAs = TM.hex(team.a); this.teamBs = TM.hex(team.b);
    const fill = team.house ? "#1b2f6b" : team.a, edge = team.house ? "#ffb000" : team.b;
    const backTex = r.texture(backDecal(c.name || "", c.number == null ? 27 : c.number, fill, edge), true);
    const chestTex = r.texture(chestDecal(team.name, fill, edge), true);
    const oppChest = r.texture(chestDecal(opp.city || opp.name, opp.a, opp.b), true);
    const hel = HEL[c.gear.helmet] || HEL.gloss;
    const lidCol = c.gear.helmet === "chrome" ? V.lerp(h(team.a), [0.85, 0.87, 0.9], 0.35) : h(team.a);
    this.batter = new Person(this, this.lookFor(team, true, {
      helmet: true, lid: lidCol, lidSpec: hel[0], lidShin: hel[1], bat: c.gear.bat, batSpec: c.gear.batSpec, cleats: c.gear.cleats, batGlove: h(team.b), backTex, chestTex, skin: 1, eyeBlack: true,
    }), { role: "batter", face: true });
    const oppLook = (k) => this.lookFor(opp, false, { mitt: true, chestTex: oppChest, skin: k % SKINS.length, lid: h(opp.a) });
    this.oppA = h(opp.a);
    this.pitcher = new Person(this, Object.assign(oppLook(2), { hair: [0.05, 0.03, 0.02] }), { role: "pitcher", face: true });
    this.catcher = new Person(this, Object.assign(oppLook(3), { helmet: true, mask: true, chest: h(opp.a), chestTex: null }), { role: "catcher" });
    this.ump = new Person(this, { jersey: [0.03, 0.04, 0.07], pants: [0.12, 0.13, 0.15], under: [0.03, 0.04, 0.07], socks: [0.02, 0.02, 0.03], cleats: [0.02, 0.02, 0.02], skin: SKINS[0], lid: [0.02, 0.025, 0.04], mask: true, chest: [0.02, 0.025, 0.04] }, { role: "ump" });
    this.fielders = [];
    for (let k = 0; k < 7; k++) this.fielders.push(new Person(this, oppLook(k + 4), { role: "field", shadow: k < 4 }));
    this.cast = this.items.slice(before);
    this.gear = c.gear;
  };

  // where the fielders stand: standard, a pull shift, the infield in, or no-doubles depth
  SP.setAB = function (ab) {
    this.ab = ab;
    const pullSide = ab.bh === "R" ? -1 : 1; // RHH pull to the left side (-x)
    let pos = [[60, 88], [30, 126], [-30, 126], [-60, 88], [-165, 255], [0, 305], [165, 255]];
    if (ab.shift === "shift") pos = [[pullSide * -55, 95], [pullSide * 8, 138], [pullSide * 40, 130], [pullSide * 72, 98], [pullSide * 150, 275], [pullSide * 40, 310], [pullSide * -140, 270]];
    if (ab.shift === "in") pos = [[52, 72], [20, 92], [-20, 92], [-52, 72], [-160, 250], [0, 295], [160, 250]];
    if (ab.shift === "deep") pos = [[62, 86], [30, 128], [-30, 128], [-62, 86], [-185, 285], [0, 340], [185, 285]];
    this.fielders.forEach((p, i) => { const [x, f] = pos[i]; const w = P(x, f, 0); p.place(w, Math.atan2(-w[0], -w[2]) , false); });
    const R = ab.bh === "R";
    this.batter.place(P(R ? -3.2 : 3.2, 0.4, 0), R ? Math.PI / 2 : -Math.PI / 2, !R); // a step off the plate keeps the sightline open
    this.batter.look.flapSide = 1;
    this.pitcher.place(P(0, 60.5, 0.83), 0, ab.ph === "L");
    this.catcher.place(P(0, -2.6, 0), Math.PI, false);
    this.ump.place(P(R ? -1.9 : 1.9, -7.2, 0), Math.PI, false);
  };

  /* ---------- jumbotron and ribbon ---------- */
  SP.board = function (b) {
    const key = JSON.stringify(b);
    if (key === this.boardKey) return; this.boardKey = key;
    const c = this.boardCv, x = c.getContext("2d"), W = c.width, H = c.height, A = this.teamAs || this.teamA, B = this.teamBs || this.teamB;
    const css = (v, k) => `rgb(${(v[0] * 255 * (k || 1)) | 0},${(v[1] * 255 * (k || 1)) | 0},${(v[2] * 255 * (k || 1)) | 0})`;
    x.fillStyle = "#02040a"; x.fillRect(0, 0, W, H);
    if (b.big) {
      x.fillStyle = css(A, 0.9); x.fillRect(0, 0, W, H);
      x.fillStyle = css(B); x.fillRect(0, H - 26, W, 26); x.fillRect(0, 0, W, 10);
      x.font = `italic 900 ${b.big.length > 9 ? 68 : 88}px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.lineWidth = 8; x.strokeStyle = "#000"; x.strokeText(b.big, W / 2, H / 2 - 6); x.fillStyle = "#fff"; x.fillText(b.big, W / 2, H / 2 - 6);
      if (b.sub) { x.font = `800 22px ${DISPLAY}`; x.fillStyle = "#000"; x.fillText(b.sub, W / 2, H - 13); }
    } else {
      x.fillStyle = css(A, 0.85); x.fillRect(0, 0, W, 52);
      x.font = `italic 900 40px ${DISPLAY}`; x.textAlign = "left"; x.textBaseline = "middle"; x.fillStyle = "#fff"; x.fillText("DINGERS", 16, 27);
      x.textAlign = "right"; x.font = `800 24px ${DISPLAY}`; x.fillStyle = css(B); x.fillText(b.no || "", W - 16, 28);
      const row = (label, n, max, y, col) => {
        x.textAlign = "left"; x.fillStyle = "#cfd6e6"; x.font = `800 26px ${DISPLAY}`; x.fillText(label, 18, y);
        for (let i = 0; i < max; i++) { x.beginPath(); x.arc(150 + i * 34, y, 11, 0, 7); x.fillStyle = i < n ? col : "#1a2232"; x.fill(); }
      };
      if (b.count) {
        const [bb, ss] = b.count.split("-").map(Number);
        row("BALL", bb, 3, 86, "#38e07b"); row("STRIKE", ss, 2, 124, "#ff4b4b"); row("OUT", b.outs || 0, 2, 162, "#ffb000");
        x.textAlign = "right"; x.font = `900 96px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.count, W - 18, 128);
        x.font = `800 24px ${DISPLAY}`; x.fillStyle = "#cfd6e6"; x.fillText(b.inning || "", W - 18, 196);
        if (b.mph) { x.textAlign = "left"; x.fillStyle = css(B); x.fillText(b.mph, 18, 200); }
      } else if (b.msg) {
        x.textAlign = "center"; x.font = `italic 900 54px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.msg, W / 2, 134);
      }
    }
    // LED dot mask
    x.fillStyle = "rgba(0,0,0,.28)";
    for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1);
    for (let xx = 0; xx < W; xx += 4) x.fillRect(xx, 0, 1, H);
    this.r.updateTexture(this.boardTex, c);
  };
  SP.ribbon = function (text) {
    if (text === this.ribbonText) return; this.ribbonText = text;
    const c = this.ribbonCv, x = c.getContext("2d"), A = this.teamAs || this.teamA, B = this.teamBs || this.teamB;
    x.fillStyle = `rgb(${(A[0] * 200) | 0},${(A[1] * 200) | 0},${(A[2] * 200) | 0})`; x.fillRect(0, 0, c.width, c.height);
    x.font = `italic 900 40px ${DISPLAY}`; x.textBaseline = "middle"; x.fillStyle = "#fff";
    const w = x.measureText(text + "   ✦   ").width; let px = 10;
    while (px < c.width) { x.fillText(text, px, 34); px += w; x.fillStyle = `rgb(${(B[0] * 255) | 0},${(B[1] * 255) | 0},${(B[2] * 255) | 0})`; x.fillText("✦", px - 70, 34); x.fillStyle = "#fff"; }
    this.r.updateTexture(this.ribbonTex, c);
  };

  /* ---------- particles ---------- */
  SP.emit = function (o) { this.parts.push(Object.assign({ v: [0, 0, 0], g: 0, drag: 0, life: 1, age: 0, size: 1, col: [1, 1, 1], a: 1 }, o)); };
  SP.burst = function (at, n, o) {
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = (o.speed || 10) * (0.4 + Math.random() * 0.6);
      const v = [Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp * (o.up || 1) + (o.lift || 0), Math.sin(ph) * Math.sin(th) * sp];
      const col = o.cols[(Math.random() * o.cols.length) | 0];
      this.emit({ p: at.slice(), v, g: o.g == null ? 32 : o.g, drag: o.drag || 0.9, life: (o.life || 1) * (0.6 + Math.random() * 0.6), size: o.size || 1, col, a: o.a || 2 });
    }
  };
  SP.firework = function (at, cols) {
    this.burst(at, 150, { speed: 70, cols, g: 18, drag: 1.2, life: 1.9, size: 2.4, a: 4 });
    this.burst(at, 40, { speed: 20, cols: [[1, 0.95, 0.8]], g: 10, drag: 1.5, life: 0.6, size: 4, a: 6 });
  };
  SP.stepParts = function (dt, start) {
    let n = start; const out = this.pts, keep = [];
    for (const q of this.parts) {
      q.age += dt; if (q.age >= q.life) continue; keep.push(q);
      const k = Math.exp(-q.drag * dt); q.v = V.mul(q.v, k); q.v[1] -= q.g * dt; q.p = V.add(q.p, V.mul(q.v, dt));
      if (q.p[1] < 0.05 && q.g > 0) { q.p[1] = 0.05; q.v[1] *= -0.3; }
      const fade = 1 - q.age / q.life;
      if (n < 5990) { out.set([q.p[0], q.p[1], q.p[2], q.col[0], q.col[1], q.col[2], q.a * fade, q.size], n * 8); n++; }
    }
    this.parts = keep; return n - start;
  };
  SP.point = function (n, p, col, a, size) { if (n >= 5990) return n; this.pts.set([p[0], p[1], p[2], col[0], col[1], col[2], a, size], n * 8); return n + 1; };

  /* ---------- camera director ---------- */
  const SHOTS = {
    // the camera sits on the side away from the batter, so his body never hides the far edge of the plate
    plate: (bh, wide) => { const s = bh === "L" ? -1 : 1; return wide ? { eye: P(s * 1.6, -31, 23), at: P(0, 9, 2.6), fov: 26 } : { eye: P(s * 1.6, -27, 27), at: P(0, 17, 1.2), fov: 26 }; },
    // the reaction shot: low from the side the batter faces
    punch: (bh) => { const s = bh === "L" ? 1 : -1; return { eye: P(s * 15, 11, 5.2), at: P(s * 2.6, 0.2, 4.2), fov: 24 }; },
  };
  SP.shot = function (name, o) { this.shotState = Object.assign({ name, t0: this.time, from: { eye: this.cam.eye.slice(), at: this.cam.at.slice(), fov: this.baseFov || this.cam.fov } }, o || {}); };
  SP.direct = function (dt, st) {
    if (!this.view) this.view = { x: 0, y: 0, w: this.cv.clientWidth || 1, h: this.cv.clientHeight || 1 };
    if (this.viewGoal) { const g = this.viewGoal, e = 1 - Math.exp(-dt * 7); for (const q of ["x", "y", "w", "h"]) this.view[q] = lerp(this.view[q], g[q], e); }
    const s = this.shotState || { name: "plate", t0: 0 }, t = this.time - s.t0, aspect = this.view.w / Math.max(1, this.view.h);
    // keep a similar width of view on tall phones and wide desktops
    const fovFix = (f) => aspect > 1 ? f * 1.22 : Math.max(f, (2 * Math.atan(Math.tan((f * 0.86 * D2R) / 2) / Math.max(0.45, aspect)) * 180) / Math.PI);
    let eye, at, fov;
    const handheld = (k) => [Math.sin(this.time * 0.7) * 0.06 * k, Math.sin(this.time * 0.9 + 1) * 0.05 * k, 0];
    if (s.name === "home") { // a slow drone sweep inside the bowl: always above the seats, never through them
      const a = this.time * 0.05 + 2.6, R = 120;
      eye = V.add(P(0, 112, 0), [Math.sin(a) * R, 62 + Math.sin(this.time * 0.13) * 10, Math.cos(a) * R * 0.85]);
      at = V.lerp(P(0, 60, 4), P(0, 260, 30), 0.5 + 0.5 * Math.sin(a + 1.2)); fov = 50;
      const k = clamp(t / 1.6, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "intro") { // crane from high over centre field, over the pitcher, down behind the plate
      const d = s.dur || 2.2, k = eio(t / d), pl = SHOTS.plate(this.ab ? this.ab.bh : "R", aspect > 1.1);
      const p0 = P(40, 260, 120), p1 = P(-30, 120, 60), p2 = P(-10, -30, 26), p3 = pl.eye;
      const b = (a, b2, c, d2, u) => { const v = 1 - u; return V.add(V.add(V.mul(a, v * v * v), V.mul(b2, 3 * v * v * u)), V.add(V.mul(c, 3 * v * u * u), V.mul(d2, u * u * u))); };
      eye = b(p0, p1, p2, p3, k); at = V.lerp(P(0, 30, 2), pl.at, sm(t / d)); fov = lerp(38, pl.fov, k);
      if (t >= d) this.shotState = { name: "plate", t0: this.time };
    } else if (s.name === "plate" || s.name === "punch") {
      const target = SHOTS[s.name](this.ab ? this.ab.bh : "R", aspect > 1.1), k = s.name === "punch" ? 1 - Math.pow(1 - clamp(t / 0.35, 0, 1), 3) : clamp(t / 0.6, 0, 1);
      const from = s.from || target;
      eye = V.add(V.lerp(from.eye, target.eye, k), handheld(s.name === "plate" ? 1 : 0.5));
      at = V.lerp(from.at, target.at, k); fov = lerp(from.fov, target.fov, k);
    } else if (s.name === "track") { // follow the ball in flight from high behind home
      const ball = st.ballW || P(0, 60, 10);
      this.trackAt = this.trackAt ? V.lerp(this.trackAt, ball, 1 - Math.exp(-dt * 6)) : ball.slice();
      const k = 1 - Math.pow(1 - clamp(t / 0.5, 0, 1), 3);
      const goal = V.add(P(0, -48, 46), [this.trackAt[0] * 0.15, 0, 0]);
      eye = V.lerp(s.from.eye, goal, k); at = V.lerp(s.from.at, V.lerp(this.trackAt, P(0, 150, 0), 0.25), k);
      const dist = V.len(V.sub(this.trackAt, goal)); fov = lerp(s.from.fov, clamp(5200 / Math.max(60, dist), 30, 52), k);
      if (st.shake) eye = V.add(eye, [(Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake, 0]);
    } else if (s.name === "orbit") { // behind the result card: a slow move around the plate
      const a = this.time * 0.12 + (s.a0 || 0), R = 30;
      eye = V.add(P(0, 2, 7.5), [Math.sin(a) * R, Math.sin(this.time * 0.2) * 1.5, Math.cos(a) * R]); at = P(0, 6, 3.5); fov = 34;
      const k = clamp(t / 0.8, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "locker") {
      const b = this.batter ? this.batter.pos : P(-2.9, 0.4, 0), a = this.time * 0.35 + 1.2, R = 11;
      eye = V.add(b, [Math.sin(a) * R, 4.2 + Math.sin(this.time * 0.4) * 0.6, Math.cos(a) * R]); at = V.add(b, [0, 3.4, 0]); fov = 40;
      const k = clamp(t / 1, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "celebrate") { // high behind home, the whole park, the board and the sky for the fireworks
      const a = Math.sin(this.time * 0.09);
      eye = P(a * 30, -62, 70 + a * 6); at = P(a * 20, 300, 62); fov = 52;
      const k = clamp(t / 1.4, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    }
    if (s.name !== "track" && s.name !== "home" && s.name !== "celebrate" && s.name !== "locker") fov = fovFix(fov);
    this.baseFov = fov;
    // frame the shot inside the uncovered part of the canvas
    const vw = this.view, H = Math.max(1, this.cv.clientHeight), W = Math.max(1, this.cv.clientWidth);
    const k = clamp(H / Math.max(60, vw.h), 1, 4);
    this.cam.eye = eye; this.cam.at = at;
    this.cam.fov = (2 * Math.atan(Math.tan((fov * D2R) / 2) * k)) / D2R;
    this.cam.shift = [((vw.x + vw.w / 2) / W) * 2 - 1, 1 - ((vw.y + vw.h / 2) / H) * 2];
  };
  // the part of the canvas the UI leaves uncovered (CSS px); eased so panels sliding in reframe the shot smoothly
  SP.setView = function (r, snap) {
    if (!this.view || snap) { this.view = Object.assign({}, r); return; }
    this.viewGoal = r;
  };

  /* ---------- per frame ---------- */
  /* st: { mode: 'home'|'play'|'result'|'day', ab, wind, post, s, swing, bb, catchAt, hit, take } */
  SP.frame = function (now, st) {
    const t = now / 1000, dt = this.last ? clamp(t - this.last, 0, 0.05) : 0.016; this.last = t; this.time += dt;
    st = st || {};
    this.excite = Math.max(st.excite || 0, this.excite - dt * 0.12);
    const ab = this.ab;
    let n = 0;
    // the pitcher
    if (this.pitcher) {
      const w = st.wind || 0, f = st.post || 0;
      this.pitcher.pose(pitcherPose(w, f));
      // fielders get set as the pitcher delivers
      const crouch = sm((w - 0.6) / 0.4) * (1 - sm((f - 0.6) / 0.4));
      this.fielders.forEach((p, i) => p.pose(readyPose(this.time + i * 1.3, crouch)));
      this.ump.pose(umpPose(this.time));
      // the catcher sets a target and reaches for the pitch
      let glove = null;
      if (ab && st.s != null && st.s > 0.55 && !st.bb) {
        const k = sm((st.s - 0.55) / 0.45), tgt = S.pitchPos(ab, Math.min(1.12, st.s + 0.04));
        const wpt = P(tgt.x, -1.3, tgt.z), loc = this.catcher.local(wpt);
        glove = V.lerp([0.45, 2.6, 1.15], [loc[0], clamp(loc[1], 0.6, 4.4), 1.1], k);
      }
      this.catcher.pose(catcherPose(glove));
      // the batter
      if (ab) {
        const load = st.s != null ? sm(((st.s == null ? -1 : st.s) + 0.35) / 0.9) : sm(((st.wind || 0) - 0.5) / 0.5) * 0.4;
        const pz = S.worldTarget(ab).z;
        const q = batterPose(load, st.swing == null ? null : st.swing, pz);
        // idle waggle
        if (st.swing == null && !(st.s > 0)) q.az += Math.sin(this.time * 2.2) * 9, (q.el += Math.sin(this.time * 1.7) * 4);
        const grip = q.hand, dir = batDir(q.az, q.el);
        this.batter.pose(q, { grip, dir });
        if (st.swing != null && st.swing > 0.35 && st.swing < 0.62 && !this.contactFx && st.hit) {
          this.contactFx = true;
          const c = S.pitchPos(ab, 1), cw = P(c.x, c.y, c.z);
          this.burst(cw, 60, { speed: 26, cols: [[1, 0.95, 0.8], [1, 0.75, 0.3]], g: 20, drag: 3, life: 0.35, size: 0.5, a: 5 });
          this.r.post.flash = 0.35;
        }
        if (st.swing == null) this.contactFx = false;
      }
    }
    // the ball
    let ballW = null;
    if (ab && st.mode === "play") {
      if (st.bb) {
        const bb = st.bb, u = clamp(bb.u, 0, 1);
        let z = lerp(bb.from.z, bb.to.z, u) + 4 * bb.h * u * (1 - u);
        if (bb.ground) z = Math.max(0.25, lerp(bb.from.z, 0.25, Math.min(1, u * 4)) + Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u) * 3);
        ballW = P(lerp(bb.from.x, bb.to.x, u), lerp(bb.from.y, bb.to.y, u), z);
        this.tracer.push(ballW); if (this.tracer.length > 140) this.tracer.shift();
        if (u >= 1 && bb.hr && !this.fwDone) { this.fwDone = true; this.fireworks(); }
      } else if (st.s != null && st.s >= 0) {
        const w = S.pitchPos(ab, Math.min(st.s, 1.12)); ballW = P(w.x, w.y, w.z);
        if (st.s >= 1.1 && !this.popDone && !st.hit) { this.popDone = true; this.burst(V.add(ballW, [0, -0.3, 0]), 26, { speed: 5, cols: [[0.55, 0.4, 0.28]], g: 6, drag: 2.5, life: 0.7, size: 0.7, a: 1.2 }); }
      } else if (this.pitcher && st.wind > 0) {
        ballW = this.pitcher.handsW.R;
      }
      if (st.s == null || st.s < 0.02) { this.trail = []; this.popDone = false; this.fwDone = false; }
      if (!st.bb) this.tracer = [];
    }
    st.ballW = ballW;
    // camera
    this.direct(dt, st);
    const locker = this.shotState && this.shotState.name === "locker";
    if (this.ump && this.hidOthers !== locker) { this.hidOthers = locker; this.ump.hide(locker); this.catcher.hide(locker); }
    // ball mesh
    if (!this.ballItem) this.ballItem = this.add(this.m.ball, { col: [1, 1, 1], spec: 0.35, shin: 40, mode: 8 }, M.ident(), true);
    if (!this.trailItems) { this.trailMat = { col: [1, 1, 1], unlit: true, spec: 0, shin: 1 }; this.trailItems = []; for (let i = 0; i < 60; i++) { const it = this.add(this.m.tube, this.trailMat, M.ident()); it.hidden = true; this.trailItems.push(it); } }
    if (!ballW || st.bb || st.s == null) for (const it of this.trailItems) it.hidden = true;
    this.ballItem.hidden = !ballW;
    if (ballW) {
      const spin = this.time * (ab ? ({ FF: 40, SI: 38, CT: 36, SL: 44, CU: 42, CH: 30, SP: 20 }[ab.pitch.t] || 30) : 30);
      // drawn about twice life size (a real ball is 0.12 ft across the radius) so it can be tracked on a phone
      const r = st.bb ? 0.18 : 0.26, c = Math.cos(spin), s2 = Math.sin(spin);
      this.ballItem.model = M.basis(ballW, [c * r, s2 * r, 0], [-s2 * r, c * r, 0], [0, 0, r]); this.ballItem.nm = null;
      n = this.point(n, ballW, [1, 1, 1], st.bb ? 0.6 : 0.55, st.bb ? 0.5 : 0.9);
      if (!st.bb && st.s != null && st.s >= 0) {
        if (!st.frozen && (!this.trail.length || this.trail[this.trail.length - 1].s !== st.s)) { this.trail.push({ p: ballW, s: st.s }); if (this.trail.length > 70) this.trail.shift(); }
        // the read: a solid ribbon in the pitch's colour streams behind the ball for the first third, then pulls in
        const T = S.PITCHES[ab.pitch.t], col = lin(TM.hex(T.trail));
        this.trailMat.col = col.map((v) => v * 1.15);
        const tr = this.trail.filter((e) => e.s <= 0.4), L = tr.length, cut = st.s <= 0.36 ? 0 : clamp((st.s - 0.36) / 0.14, 0, 1);
        let used = 0;
        for (let i = 1; i < L && used < this.trailItems.length; i++) {
          const a = tr[i - 1], b = tr[i], age = (L - i) / L;
          if (i / L < cut) continue; // the tail pulls in toward the ball
          const it = this.trailItems[used++]; it.hidden = false; it.model = segment(a.p, b.p, 0.05 + 0.1 * (1 - age)); it.nm = null;
        }
        for (let i = used; i < this.trailItems.length; i++) this.trailItems[i].hidden = true;
        if (cut < 1) n = this.point(n, V.add(ballW, [0, 0, 0.3]), col, 0.9 * (1 - cut), 0.7);
        // a short white glow follows the ball all the way in, so it stays easy to track after the coloured read ends
        const tail = this.trail.slice(-9, -1);
        tail.forEach((e, i) => { const k = (i + 1) / (tail.length + 1); n = this.point(n, e.p, [1, 0.97, 0.9], 0.45 * k, 0.45 + 0.35 * k); });
      }
    }
    // batted-ball tracer in the team colour
    const tc = this.teamB.map((v) => Math.min(1, v * 0.6 + 0.45));
    for (let i = 1; i < this.tracer.length; i++) for (let k = 0; k < 3; k++) {
      const p = V.lerp(this.tracer[i - 1], this.tracer[i], k / 3), age = i / this.tracer.length;
      n = this.point(n, p, tc, 1.6 * age, 0.7 + 0.6 * age);
    }
    // extra glow on the light banks
    for (const tw of this.towers) n = this.point(n, tw, [1, 0.95, 0.85], 0.35, 60);
    // particles, written after the frame's own points
    const total = n + this.stepParts(dt, n);
    // ribbon scroll
    this.ribbonMat.p = [this.time * 0.02, 0, 0, 0];
    // post
    const post = this.r.post; post.flash = Math.max(0, post.flash - dt * 2.2);
    post.bars = lerp(post.bars, st.bars || 0, 1 - Math.exp(-dt * 5)); post.fade = Math.max(st.fade || 0, post.fade - dt * 2.5);
    const W = this.cv.clientWidth, H = this.cv.clientHeight; this.r.resize(W, H, st.quality || 2);
    return this.r.render({ items: this.items, sky: this.sky, cam: this.cam, light: this.light, pts: this.pts, nPts: total, time: this.time, excite: this.excite, teamA: this.teamA, teamB: this.teamB });
  };
  SP.fireworks = function () {
    this.excite = 1;
    const cols = [this.teamA.map((v) => Math.min(1, v * 1.6 + 0.15)), this.teamB.map((v) => Math.min(1, v * 1.4 + 0.1)), [1, 0.85, 0.4], [1, 1, 1]];
    const spots = [P(-120, 470, 150), P(120, 470, 160), P(0, 520, 190), P(-220, 380, 140), P(220, 380, 140)];
    spots.forEach((p, i) => setTimeout(() => this.firework(p, cols), i * 260 + Math.random() * 120));
    setTimeout(() => spots.forEach((p, i) => setTimeout(() => this.firework(V.add(p, [0, 30, 0]), cols), i * 200)), 1500);
  };

  root.DingersStage = { Stage, P };
})(self);
