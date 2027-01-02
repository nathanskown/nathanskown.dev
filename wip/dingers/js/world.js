/* Dingers 3D: the ballpark, the players, the broadcast camera and the effects.
   Coordinates: the game rules (sim.js) use feet with x across (first-base side +), y toward the mound, z up.
   The renderer uses x across, y up, z toward the camera, so a rules point (x, fwd, up) sits at [x, up, -fwd]. */
(function (root) {
  "use strict";
  const { V, M, segment, G, box, lathe, sphere, cyl, quad, plane, xform, merge, tint, Renderer } = root.DGL;
  const {headGeo, hairGeo, hairMask, earGeo, neckGeo, capGeo, helmetGeo, billGeo, capMark, helmetMark, paintFace} = root.DingersHeads; // heads.js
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

  const {afterSwing, resettle, actPose, strollPose, lerpPose, ik, armIK, armDepth, solidBody, clearHand, torsoShape, umpCall, CONTACT, SWEET, batDir, batterPose, PF, pitcherPose, readyPose, advanceGait, runPose, slidePose, popPose, catcherPose, umpPose, deliver, onMound, styleSwing}=root.DingersMotion;
  if (/[?&]debug\b/.test(location.search)) self.__poses = { Person, shed: (...a) => shed(...a), runPose, batterPose, pitcherPose, readyPose, catcherPose, umpPose, batDir, ik };
  if (/[?&]debug\b/.test(location.search)) setTimeout(() => { self.__decals = { chestDecal, capDecal }; });
  /* ---------- canvases for decals, the jumbotron and the ribbon board ---------- */
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  // sewn-on lettering: a soft shadow where the cloth stands off the shirt, the border, the letter, and a row of stitches
  // holding its edge down. w: how wide the border is
  function sewn(x, t, px, py, fill, edge, w) {
    x.save(); x.translate(1.5, 2.5); x.lineWidth = w + 2; x.strokeStyle = "rgba(8,10,20,.3)"; x.strokeText(t, px, py); x.restore();
    x.lineWidth = w; x.strokeStyle = edge; x.strokeText(t, px, py);
    x.fillStyle = fill; x.fillText(t, px, py);
    x.save(); x.lineCap = "butt"; x.setLineDash([2.5, 2.5]); x.lineWidth = 1.4; x.strokeStyle = "rgba(255,255,255,.34)"; x.strokeText(t, px, py); x.restore();
  }
  function backDecal(name, num, fill, edge) {
    const c = canvas(256, 256), x = c.getContext("2d"), n = String(name || "").toUpperCase().slice(0, 12);
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    if (n) { // the name is sewn to its own strip of cloth
      x.font = `700 40px ${DISPLAY}`;
      const w = Math.min(248, x.measureText(n).width + 20), l = 128 - w / 2;
      x.fillStyle = "rgba(10,14,30,.055)"; x.fillRect(l, 12, w, 46);
      x.save(); x.setLineDash([3, 3]); x.lineWidth = 1.2; x.strokeStyle = "rgba(10,14,30,.3)"; x.strokeRect(l + 2, 14, w - 4, 42); x.restore();
      x.fillStyle = fill; x.fillText(n, 128, 36, 236);
    }
    x.font = `800 150px ${DISPLAY}`; sewn(x, String(num), 128, 150, fill, edge, 12);
    return c;
  }
  // the word across the jersey, in the club's style: a flowing script with an underline tail, or arched block capitals.
  // Generic lettering only: no club logo is copied
  const OLD = "'Old English Text MT','Goudy Text MT','Lucida Blackletter',Georgia,'Times New Roman',serif";
  const SCRIPT = "'Snell Roundhand','Brush Script MT','Segoe Script','Lucida Handwriting',cursive";
  function chestDecal(word, fill, edge, style) {
    const c = canvas(512, 160), x = c.getContext("2d"), w = String(word || "");
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    if (style === "affiliate") {
      // Fit the actual ink bounds, including accents and the embroidered border.
      const line = (text, y, width, height, stroke) => {
        x.font = `900 120px ${DISPLAY}`;
        const m = x.measureText(text), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        const sy = height / h, sx = Math.min(sy * 1.1, width / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
        x.save(); x.translate(256, y); x.scale(sx, sy); x.transform(1, 0, -0.095, 1, 0, 0);
        const left = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
        x.lineWidth = stroke / sy; x.strokeStyle = edge; x.strokeText(text, left, base);
        x.fillStyle = fill; x.fillText(text, left, base); x.restore();
      };
      const label = w.trim().toUpperCase(), split = label.lastIndexOf(" ");
      if (!label) return c;
      if (split > 0 && label.length >= 10 && label.length - split > 3) {
        line(label.slice(0, split), 31, 380, 40, 5);
        line(label.slice(split + 1), 104, 460, 84, 9);
      } else line(label, 80, 462, label.length > 10 ? 78 : 100, 9);
    } else if (style === "o") { // one big old-style letter (Detroit's home chest)
      x.font = `700 150px ${OLD}`; x.lineWidth = 10; x.strokeStyle = edge; x.strokeText(w, 256, 86); x.fillStyle = fill; x.fillText(w, 256, 86);
    } else if (style === "s") {
      const size = Math.min(118, 900 / Math.max(3.5, w.length));
      x.font = `italic 700 ${size}px ${SCRIPT}`;
      x.save(); x.translate(256, 74); x.rotate(-0.06);
      // fit the width, then fatten the thin script strokes so it reads from the mound: outline, then a fill stroke, then the fill
      const mw = x.measureText(w).width; if (mw > 470) x.scale(470 / mw, 1); else if (mw < 300) x.scale(Math.min(1.5, 330 / mw), 1.12);
      x.lineWidth = 9; x.strokeStyle = edge; x.strokeText(w, 0, 0); x.lineWidth = 3.5; x.strokeStyle = fill; x.strokeText(w, 0, 0); x.fillStyle = fill; x.fillText(w, 0, 0);
      // the tail: a swash from under the first letter out past the last
      const tw = Math.min(440, x.measureText(w).width);
      x.beginPath(); x.moveTo(-tw / 2 + 10, size * 0.42); x.quadraticCurveTo(0, size * 0.62, tw / 2 + 14, size * 0.3);
      x.lineCap = "round"; x.lineWidth = 15; x.strokeStyle = edge; x.stroke(); x.lineWidth = 7; x.strokeStyle = fill; x.stroke();
      x.restore();
    } else {
      const W = w.toUpperCase(), size = Math.min(104, 640 / Math.max(3, W.length));
      x.font = `800 ${size}px ${DISPLAY}`;
      const widths = [...W].map((ch) => x.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0) + (W.length - 1) * size * 0.06;
      const R = 620, a0 = -total / 2 / R; let acc = 0;
      [...W].forEach((ch, k) => { // each letter stands on a gentle arch
        const mid = acc + widths[k] / 2, a = a0 + mid / R; acc += widths[k] + size * 0.06;
        x.save(); x.translate(256 + Math.sin(a) * R, 96 + R - Math.cos(a) * R + 4); x.rotate(a);
        x.lineWidth = 11; x.strokeStyle = edge; x.strokeText(ch, 0, 0); x.fillStyle = fill; x.fillText(ch, 0, 0); x.restore();
      });
    }
    return c;
  }
  // the cap's letters, upright and stacked tight like an embroidered front
  function capDecal(t, fill, edge, style) {
    const c = canvas(128, 128), x = c.getContext("2d"), w = String(t || "");
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    const size = w.length > 2 ? 52 : w.length > 1 ? 70 : 100;
    x.font = style === "o" ? `700 ${size + 6}px ${OLD}` : `800 ${size}px ${DISPLAY}`; x.lineWidth = 9; x.strokeStyle = edge; x.strokeText(w, 64, 68); x.fillStyle = fill; x.fillText(w, 64, 68);
    return c;
  }
  function numberCanvas(t) {
    // on its own dark board: cut-out digits broke up into dots and dashes from the plate
    const c = canvas(512, 256), x = c.getContext("2d");
    x.fillStyle = "#050d1c"; x.fillRect(0, 0, 512, 256); x.strokeStyle = "rgba(255,255,255,.16)"; x.lineWidth = 8; x.strokeRect(4, 4, 504, 248);
    x.font = `800 224px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fbf8ee"; x.strokeStyle = "#fbf8ee"; x.lineWidth = 8; x.lineJoin = "round"; x.strokeText(t, 256, 138, 470); x.fillText(t, 256, 138, 470); return c;
  }

  function signCanvas(t, accent) { // a wall sign: dark board, a colour band on the left, pale condensed lettering sized to fit
    const c = canvas(1024, 192), x = c.getContext("2d");
    const ink=x.createLinearGradient(0,0,930,192);
    ink.addColorStop(0,"#010919"); ink.addColorStop(.65,"#061329"); ink.addColorStop(1,"#040819");
    x.fillStyle = ink; x.fillRect(0, 0, 1024, 192); // very dark: the park's floodlights brighten it a lot
    x.fillStyle = accent; x.fillRect(0, 0, 18, 192); x.fillRect(18, 181, 1006, 11);
    x.save(); x.transform(1,0,-.30,1,0,0);
    for(let j=0;j<3;j++){ x.globalAlpha=1-j*.25; x.fillRect(67+j*18,0,11,192); }
    x.restore();
    x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 6; x.strokeRect(3, 3, 1018, 186);
    let fs = 112; x.font = `800 ${fs}px ${DISPLAY}`; while (x.measureText(t).width > 900 && fs > 40) { fs -= 4; x.font = `800 ${fs}px ${DISPLAY}`; }
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f2efe4"; x.fillText(t, 558, 90, 846); return c;
  }

  /* ---------- the stage ---------- */
  function Stage(cv) {
    this.cv = cv;
    this.r = new Renderer(cv);
    this.items = []; this.time = 0; this.excite = 0; this.parts = [];
    this.pts = new Float32Array(8 * 16000); this.nPts = 0;
    this.light = {
      horizon: [.14,.07,.055],
      // warm stadium key from the first-base side, cool sky fill from behind the plate
      dir: V.norm([0.46, -0.84, -0.28]), col: [2.43, 2.12, 1.82],
      dir2: V.norm([-0.22, -0.42, 0.88]), col2: [0.52, 0.70, 1.02],
      sky: [0.135, 0.188, 0.315], gnd: [0.15, 0.10, 0.055], fog: [0.04, 0.048, 0.085], fogD: 0.00066,
      shadowBox: { center: P(0, 45, 0), ext: 105 },
    };
    this.light0 = { dir: this.light.dir, col: this.light.col, dir2: this.light.dir2, col2: this.light.col2, sky: this.light.sky, gnd: this.light.gnd, fogD: this.light.fogD }; // the night look, put back after a day game
    this.cam = { eye: P(0, -14, 8.2), at: P(0, 45, 3.2), fov: 26 };
    this.shotState = null; this.teamA = this.mineA = [0.2, 0.3, 0.6]; this.teamB = this.mineB = [0.9, 0.7, 0.2];
    this.trail = []; this.tracer = [];
    this.meshes();
    this.buildPark();
  }
  const SP = Stage.prototype;
  SP.takeSurf = function (grids) {
    const key = JSON.stringify(grids), pool = (this.surfPool = this.surfPool || {})[key] || (this.surfPool[key] = []);
    if (pool.length) return pool.pop();
    const sf = new Surf(grids); sf.key = key; sf.mesh = this.r.dynMesh(sf.nv, sf.u, sf.idx); return sf;
  };
  // the day's ballpark: an id from parks.js, or null for the plain park (practice, and days before parks)
  SP.setPark = function (id, level, style="", look="night") {
    id = id || null;
    this.look = look; // the evening (evening.js) changes only the light, so the same park never has to be built again for it
    const tier = ({R:1,COL:2,A:3,"A+":4,AA:5,AAA:6})[level] || 0;
    if (id === (this.park || null) && tier === (this.parkTier || 0) && style===(this.venueStyle||"")) return;
    this.venueStyle=style;
    this.parkTier = tier;
    this.fieldWear = [0, 0.95, 0.35, 0.65, 0.5, 0.3, 0.14][tier]; // a small park's grass and dirt show their age; the majors' never do
    for (const it of this.proBowl) it.hidden = !!tier;
    for (const it of this.proBoard) it.hidden = !!tier && tier < 5;
    this.park = id;
    this.mow = tier ? [0, 5, 1, 5, 4, 3, 2][tier] : ({ prairie: 1, harbor: 2, mill: 4, canyon: 6, ivy: 0, bay: 3, railyard: 7, lakeside: 5 })[id] || 0; // which pattern the outfield is mown in (engine.js)
    this.wallProfile=id && S.parks ? S.parks.markers(id).map(([a])=>S.parks.simWall(id,a)) : null;
    // Horizon glow is reflected by cloud bases and distance haze.
    this.light.horizon = ({
      prairie:[.34,.129,.048], harbor:[.09,.18,.28], mill:[.26,.095,.065],
      canyon:[.37,.12,.09], ivy:[.14,.095,.20], bay:[.205,.135,.27],
      railyard:[.27,.16,.059], lakeside:[.065,.19,.23]
    })[id] || [.14,.07,.055];
    // Less reflected city light in the low minors. AAA approaches the major league bowl.
    if(tier && style!=="day") {
      // Sparse amber field lights give way to cooler city spill up the ladder.
      const spill=[[0,0,0],[.24,.09,.034],[.18,.108,.074],[.21,.115,.06],
        [.145,.119,.09],[.11,.125,.174],[.13,.148,.215]][tier];
      this.light.horizon=V.mul(V.lerp(this.light.horizon,spill,.44),[1,.48,.61,.58,.68,.81,.93][tier]);
    }
    if(style==="day")this.light.horizon=V.lerp(this.light.horizon,[.26,.48,.66],.42);
    this.light.fog = V.add([.026,.034,.073], V.mul(this.light.horizon,.13));
    // a day game is lit by the sun, high and a little behind third, with a blue sky filling the shadows
    Object.assign(this.light, this.light0, { day: style === "day" ? 1 : 0 });
    if (style === "day") Object.assign(this.light, { dir: V.norm([-0.35, -0.9, 0.25]), col: [2.7, 2.55, 2.3], col2: [0.75, 0.88, 1.1], sky: [0.38, 0.5, 0.68], gnd: [0.2, 0.15, 0.09], fog: [0.5, 0.6, 0.72], fogD: 0.0004 });
    if(style!=="day"){
      // Colored light from the skyline, cool haze over water, clear desert air.
      const lake=["harbor","bay","lakeside"].includes(id);
      this.light.fogD*=lake?1.14:id==="canyon"?.83:1;
      this.light.sky=V.lerp(this.light.sky,this.light.horizon,.085);
      this.light.gnd=V.add(this.light.gnd,V.mul(this.light.horizon,.065));
    }
    this.seating=null;
    const old = new Set(this.outfield), gl = this.r.gl, keep = new Set(Object.values(this.m));
    this.items = this.items.filter((it) => !old.has(it));
    const textures = new Set();
    for (const it of this.items) { keep.add(it.mesh); if (it.mat?.tex) textures.add(it.mat.tex); }
    for (const it of old) {
      if (it.mesh && !keep.has(it.mesh)) { it.mesh.dispose?.(); keep.add(it.mesh); }
      if (it.mat?.tex && it.mat !== this.wallMat && !textures.has(it.mat.tex)) {
        textures.add(it.mat.tex); gl.deleteTexture(it.mat.tex);
      }
    }
    this.r.keepSrc = true; this.buildOutfield(); this.r.keepSrc = false; this.paintWall();
  };
  /* What a home run can hit: every drawn piece of the park near the line it is on, as triangles. Returns hit(a, b), the first
     surface between two world points, with the ground under everything; the harbour is one of the pieces. */
  SP.homerSolids = function (bb) {
    const L = Math.hypot(bb.to.x, bb.to.y) || 1, ux = bb.to.x / L, uy = bb.to.y / L, near = L * (bb.uW || 1) - 25, far = L + 90, T = [];
    const deg = Math.atan2(ux, uy) / D2R, pk = this.park && S.parks && !this.parkTier ? S.parks.byId[this.park] : null;
    const water = pk && (pk.scenery || []).find((q) => q.kind === "water" && deg >= q.from && deg <= q.to);
    const w = [0, 0, 0];
    for (const it of this.items) {
      if (it.hidden || it.mat.unlit || it.mat.blend || it.mat.alphaTest || it.mat.mode === 1) continue;
      const g = it.mesh.src || this.solids.get(it.mesh); if (!g) continue;
      const m = it.model, p = g.p, ix = g.i, kind = it.seats ? "seats" : "hard";
      const at = (k) => { k *= 3; const a = p[k], b = p[k + 1], c = p[k + 2]; w[0] = m[0] * a + m[4] * b + m[8] * c + m[12]; w[1] = m[1] * a + m[5] * b + m[9] * c + m[13]; w[2] = m[2] * a + m[6] * b + m[10] * c + m[14]; return [w[0], w[1], w[2], w[0] * ux - w[2] * uy, w[0] * uy + w[2] * ux]; };
      for (let j = 0; j < ix.length; j += 3) {
        const a = at(ix[j]), b = at(ix[j + 1]), c = at(ix[j + 2]);
        if (Math.max(a[3], b[3], c[3]) < near || Math.min(a[3], b[3], c[3]) > far || Math.max(a[4], b[4], c[4]) < -30 || Math.min(a[4], b[4], c[4]) > 30) continue;
        const n = V.cross(V.sub(b.slice(0, 3), a.slice(0, 3)), V.sub(c.slice(0, 3), a.slice(0, 3))), l = V.len(n); if (l < 1e-6) continue;
        T.push({ a: a.slice(0, 3), b: b.slice(0, 3), c: c.slice(0, 3), n: V.mul(n, 1 / l), kind });
      }
    }
    const side = (n, p, q, x) => V.dot(V.cross(V.sub(q, p), V.sub(x, p)), n) >= -1e-3;
    return (a, b) => {
      const d = V.sub(b, a); let best = null;
      for (const q of T) {
        const dn = V.dot(d, q.n); if (Math.abs(dn) < 1e-9) continue;
        const t = V.dot(V.sub(q.a, a), q.n) / dn; if (t < 0 || t > 1 || (best && t >= best.t)) continue;
        const x = V.add(a, V.mul(d, t));
        if (side(q.n, q.a, q.b, x) && side(q.n, q.b, q.c, x) && side(q.n, q.c, q.a, x)) best = { t, n: dn > 0 ? V.mul(q.n, -1) : q.n, kind: q.kind };
      }
      if (best && water && best.n[1] > 0.7 && a[1] + d[1] * best.t < 3.5) best.kind = "water"; // the harbour's own sheet
      if (!best && b[1] < 0.12) best = { t: clamp((a[1] - 0.12) / Math.max(1e-6, a[1] - b[1]), 0, 1), n: [0, 1, 0], kind: "ground" };
      return best;
    };
  };
  // the ball once it is past the fence, and what it does where it lands. Past the end of its flight it runs on the page's clock
  SP.homerBall = function (bb, u, dt) {
    const B = root.DingersBroadcast, key = `${bb.to.x}|${bb.to.y}|${bb.dur}`;
    if (!this.homerFx || this.homerFx.key !== key) this.homerFx = { key, path: B.homerPath(bb, this.homerSolids(bb)), over: 0, n: 0, seen: 0 };
    const h = this.homerFx, p = h.path;
    h.over = u >= 1 ? (bb.dur ? h.over + dt : 9) : 0;
    const t = u * p.T + h.over; if (t < h.seen) h.n = 0; h.seen = t;
    h.reach = p.hits[0]?.kind === "seats" && t > p.land - 0.9 && t < p.land + 2.5 ? p.hits[0].p : null; // the people it is coming down on go up for it
    if (t <= p.t0) return null;
    while (h.n < p.hits.length && p.hits[h.n].t <= t) {
      const q = p.hits[h.n++]; if (t - q.t > 0.25) continue;
      if (q.kind === "water") { this.burst(q.p, 90, { speed: 24, cols: [[0.55, 0.72, 0.9], [0.9, 0.96, 1]], g: 40, drag: 0.6, life: 1.2, size: 1.5, a: 1.9 }); this.dust(q.p, 10, { kind: "chalk", a: 0.4, size: 2, speed: 5, up: 6, life: 0.9 }); }
      else this.dust(q.p, h.n === 1 ? 12 : 4, { kind: q.kind === "ground" ? "dirt" : "chalk", a: h.n === 1 ? 0.45 : 0.2, size: h.n === 1 ? 1.7 : 0.9, speed: 5, up: 1.6, life: 0.6 });
    }
    h.kind = p.hits[0]?.kind; h.landed = t >= p.land; h.sunk = h.kind === "water" && h.landed;
    return B.homerAt(p, t);
  };
  // the outfield wall: a club with its own colour keeps it, otherwise it wears the ballpark's. Ivy Corner is always ivy
  SP.paintWall = function () {
    const t = this.homeWall || {}, pk = this.park && !this.parkTier && S.parks ? S.parks.byId[this.park] : null, ivy = pk ? pk.ivy : t.ivy;
    if (!this.wallMat) return;
    this.wallMat.col = hexL(t.wall || (pk && pk.wall) || "#0d3321"); this.wallMat.p = [1, ivy ? 1 : 0, 0, 0];
  };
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
      tube: r.mesh(cyl(1, 1, 1, 14)), tubeCap: r.mesh(cyl(1, 1, 1, 16, true)),
      cube: r.mesh(box(1, 1, 1)), quad: r.mesh(quad(1, 1)),
      torso: r.mesh(lathe([[0.001, -0.02], [0.4, 0.0], [0.42, 0.35], [0.47, 0.9], [0.53, 1.35], [0.56, 1.6], [0.46, 1.8], [0.2, 1.92], [0.001, 1.95]], 22, { sz: 0.66 })),
      helmet: r.mesh(helmetGeo()), cap: r.mesh(capGeo()), capMark: r.mesh(capMark()), helmetMark: r.mesh(helmetMark()),
      bat: r.mesh(lathe([[0.001, 0], [0.085, 0], [0.09, 0.04], [0.05, 0.09], [0.045, 0.9], [0.06, 1.45], [0.105, 2.15], [0.112, 2.7], [0.1, 2.8], [0.001, 2.81]], 16)),
      // a broken bat: the handle he keeps, and the barrel (centred on its own middle) that spins away
      batHandle: r.mesh(lathe([[0.001, 0], [0.085, 0], [0.09, 0.04], [0.05, 0.09], [0.045, 0.82], [0.03, 0.95], [0.012, 1.12], [0.001, 1.18]], 12)),
      batBarrel: r.mesh(lathe([[0.001, -1.02], [0.02, -0.96], [0.04, -0.78], [0.06, -0.5], [0.105, 0.2], [0.112, 0.75], [0.1, 0.85], [0.001, 0.86]], 14)),
      ball: r.mesh(sphere(1, 24, 14)),
      head: r.mesh(headGeo()), distantHead: r.mesh(headGeo(32,24)),
      flap: r.mesh(flapGeo()), ear: r.mesh(earGeo()), hair: r.mesh(hairGeo()),
      neck: r.mesh(neckGeo()),
      ...(() => { const two = (g, x, y, z) => { const m = r.mesh(g); m.lo = r.mesh(coarse(g, [x, y || x, z || x])); return m; }, glove = mittGeo(); // each with its light copy (see coarse)
        const pair = (gl) => { const shut = two(handGeo(gl), 0.24, 0.18, 0.24), open = two(handGeo(gl, true), 0.14, 0.14, 0.14); const counts = gl ? [] : [1,2].map(n=>two(handGeo(false,n),.115,.115,.115));
          for (const mesh of [shut,open,...counts]) { mesh.open=open; mesh.shut=shut; mesh.counts=counts; }
          return shut; };
        return { hand: pair(false), handB: pair(true), shoe: two(shoeGeo(), 0.27, 0.2, 0.27), shin: two(shinGeo(), 0.09), mitt: two(glove, 0.085), mittM: two(mirrorG(glove), 0.085), cmitt: two(catcherMittGeo(), 0.12), gcuff: r.mesh(gloveCuffGeo()), maskG: two(maskGeo(), 0.05), chestG: two(chestGeo(), 0.1) }; })(), bill: r.mesh(billGeo()),
    };
  };

  /* ---------- park ---------- */
  SP.buildPark = function () {
    const r = this.r, m = this.m;
    r.keepSrc = true;
    this.solids = new Map([[m.cube, box(1, 1, 1)], [m.quad, quad(1, 1)], [m.tube, cyl(1, 1, 1, 14)], [m.tubeCap, cyl(1, 1, 1, 16, true)]]);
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
    hp.i.push(0, 2, 1, 0, 3, 2, 0, 4, 3); // face up, toward the lights
    const lip = Object.assign({}, hp, { p: hp.p.map((v, k) => (k % 3 === 1 ? 0.025 : k % 3 === 0 ? v * 1.09 : -(0.78 + (-v - 0.78) * 1.09))) }); // the plate's black bevelled edge
    this.add(r.mesh(lip), mat({ col: [0.02, 0.02, 0.022], spec: 0.25, shin: 30 }), M.ident());
    this.add(r.mesh(hp), white, M.ident());
    // A canvas rosin bag on the back slope of the mound.
    this.rosin = this.add(m.sphere, white, M.trs(P(-1.6, 62.2, 0.83), 0.42, [0.26, 0.095, 0.16]), true);
    this.wallMat = this.wallMat || mat({ mode: 5, col: [0.05, 0.2, 0.13], p: [1, 0, 0, 0], spec: 0.1 });
    this.fenceMat = mat({ mode: 9, col: [0.02, 0.035, 0.07], spec: 0.12, p: [1, 0.75, 0, 0], p2: [0.004, 0.005, 0.01, 0] });
    // the outfield follows the day's ballpark (parks.js). setPark throws these pieces away and builds them again
    const wallAt = (a) => { a = clamp(a, -45, 45); return this.park ? S.parks.simWall(this.park, a) : S.wall(a); };
    const hgtAt = (a) => (this.park ? S.parks.height(this.park, clamp(a, -45, 45)) : 10);
    const seatAt = (a) => Math.max(13, hgtAt(a) + 3); // the front row sits above the wall
    // on the waterfront (and up in the mountains) the outfield seats drop low, so the view beyond them shows
    const DIP = { harbor: [12, 43], bay: [12, 43], lakeside: [-43, 43], canyon: [-43, 43] };
    const dipAt = (a) => { const d = DIP[this.park]; if (!d || a < d[0] || a > d[1] || Math.abs(a) < 10) return 0; const b = Math.abs(a); return sm((b - 10) / 6) * sm((43 - b) / 6); };
    this.dipAt = dipAt;
    const outWall = () => {
    const wallG = { p: [], n: [], u: [], c: [], i: [] }; let arc = 0, prev = null;
    for (let a = -47; a <= 47; a += 1) {
      const R = wallAt(a), t = a * D2R, x = R * Math.sin(t), f = R * Math.cos(t);
      if (prev) arc += Math.hypot(x - prev[0], f - prev[1]);
      prev = [x, f];
      const n = V.norm([-Math.sin(t), 0, Math.cos(t)]);
      const b = wallG.p.length / 3;
      wallG.p.push(...P(x, f, 0), ...P(x, f, hgtAt(a))); wallG.n.push(...n, ...n); wallG.u.push(arc / 10, 0, arc / 10, 1); wallG.c.push(1, 1, 1, 1, 1, 1);
      if (a > -47) wallG.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
    }
    this.add(r.mesh(wallG), this.wallMat, M.ident());
    // distance markers
    for (const [a0, t] of (this.park ? S.parks.markers(this.park).map(([q, d]) => [clamp(q, -44, 44), String(d)]) : [[0, "400"], [-30, "355"], [30, "355"], [-44, "330"], [44, "330"]])) {
      // the centre-field number stands beside the dark batter's eye, not on top of the pitcher's head in the batting view
      const a = Math.abs(a0) < 4 ? 8 : a0, k = Math.min(1, hgtAt(a) / 10), R = wallAt(a) - 0.9, rad = a * D2R, tex = r.texture(numberCanvas(t), true); // clear of the curve at its edges
      this.add(m.quad, mat({ tex, spec: 0, emis: [0.05, 0.05, 0.05] }), M.basis(P(R * Math.sin(rad), R * Math.cos(rad), 5.2 * k), V.mul([Math.cos(rad), 0, Math.sin(rad)], 12 * k), [0, 5.9 * k, 0], [-Math.sin(rad), 0, Math.cos(rad)])); // big enough to read from the plate
    }
    // signs on the wall pads between the distance markers: made-up ballpark notices in plain lettering (no real brands)
    const SIGNS = [[-38, "FIREWORKS FRIDAY", "#c8102e"], [-21, "ICE COLD LEMONADE", "#f2b705"], [-11, "KEEP YOUR EYE ON THE BALL", "#2a6fdb"],
      [11, "KIDS RUN THE BASES SUNDAY", "#16a05d"], [21, "HOT DOGS · SECTION 104", "#e8702a"], [38, "WATCH FOR FOUL BALLS", "#7b4bd6"]];
    for (const [a0, t, accent] of SIGNS) {
      const a = this.park && Math.abs(a0) === 21 ? Math.sign(a0) * 30 : a0; // a park's alley distances sit at 22.5 degrees
      if (hgtAt(a) < 7.5) continue; // no room on a low wall
      // the wall isn't a circle (its distance changes with the angle), so lie the sign along the wall's real line
      const w = 24, wp = (d) => { const q = (a + d) * D2R, R = wallAt(a + d); return [R * Math.sin(q), R * Math.cos(q)]; };
      const L = wp(-2), Rr = wp(2), dl = Math.hypot(Rr[0] - L[0], Rr[1] - L[1]), tx = [(Rr[0] - L[0]) / dl, (Rr[1] - L[1]) / dl], nx = [tx[1], -tx[0]]; // nx points in toward the plate
      const c0 = wp(0), o = 0.9, tex = r.texture(signCanvas(t, accent), true);
      this.add(m.quad, mat({ tex, spec: 0.1, emis: [0.05, 0.05, 0.05] }), M.basis(P(c0[0] + nx[0] * o, c0[1] + nx[1] * o, 5.1), V.mul(P(tx[0], tx[1], 0), w), [0, 4.6, 0], P(nx[0], nx[1], 0)));
    }
    // foul poles
    const yellow = mat({ col: [1, 0.78, 0.1], emis: [0.5, 0.36, 0.02], spec: 0.5 });
    for (const s of [-1, 1]) { const R = wallAt(45 * s) + 1, x = s * R * Math.SQRT1_2, f = R * Math.SQRT1_2; this.add(m.tube, yellow, segment(P(x, f, 0), P(x, f, 80), 0.6));
      // the pole's screen: a narrow wing of yellow mesh on the fair side, from the top of the wall up
      const g = [], X = V.norm(P(-s * Math.SQRT1_2, Math.SQRT1_2, 0)), y0 = hgtAt(45 * s) + 3, bar = (a, b, q) => g.push(xform(cyl(1, 1, 1, 5), segment(a, b, q))), o = (d, h) => V.add(P(x, f, h), V.mul(X, d));
      bar(o(3.4, y0), o(3.4, 78), 0.16); for (let h = y0; h <= 78.1; h += (78 - y0) / 15) bar(o(0, h), o(3.4, h), 0.12);
      this.add(r.mesh(merge(g)), yellow, M.ident()); }
    // the side fence: padding along the front of the stands from the infield seats out to the pole, then across to the end of
    // the outfield wall. Small parks have no seats there, so it is a fence on its own
    const tier = this.parkTier, bA = (tier === 1 ? 118 : 62) * D2R, S0 = [Math.sin(bA) * 117.7, 55 + Math.cos(bA) * 117.7];
    this.foul = [S0[0], S0[1], tier ? 0 : 1];
    for (const s of [-1, 1]) {
      const pt = (a, add) => { const R = wallAt(45 * s) + add; return [s * Math.sin(a * D2R) * R, Math.cos(a * D2R) * R]; }, top = Math.min(9, hgtAt(45 * s)), W = pt(47, 0);
      const E = tier ? W : pt(50, 14), run = [[s * S0[0], S0[1], 5], [E[0], E[1], tier ? hgtAt(45 * s) > 12 ? 9 : top : top]], g = { p: [], n: [], u: [], c: [], i: [] }; let len = 0;
      const strip = (A, B, n) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), nn = V.norm(P((B[1] - A[1]) * -s, (B[0] - A[0]) * s, 0));
        for (let j = 0; j <= n; j++) { const k = j / n, b = g.p.length / 3, q = V.add(P(lerp(A[0], B[0], k), lerp(A[1], B[1], k), 0), V.mul(nn, 0.45)), h = lerp(A[2], B[2], k); g.p.push(...q, q[0], h, q[2]); g.n.push(...nn, ...nn); const uu = (len + L * k) / 5; g.u.push(uu, 0, uu, 1); g.c.push(1, 1, 1, 1, 1, 1); if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1, b - 2, b - 1, b, b - 1, b + 1, b); } len += L; };
      strip(run[0], run[1], 12); if (!tier) strip([E[0], E[1], seatAt(45 * s)], [W[0], W[1], hgtAt(45 * s)], 2);
      this.add(r.mesh(g), this.fenceMat, M.ident());
      this.add(m.tube, mat({ col: [0.6, 0.62, 0.66], spec: 0.8, shin: 60 }), segment(P(run[0][0], run[0][1], 5.1), P(E[0], E[1], run[1][2] + 0.1), 0.14));
    }
    };
    // where a homer comes down in the outfield seats: the row it reaches, how high that is and how steeply they climb. Null where nobody sits
    this.seatTop = (a, R) => {
      if (this.parkTier || Math.abs(a) < 11 || Math.abs(a) > 47 || dipAt(a) > 0.05) return null;
      const r0 = wallAt(a) + 14, h0 = seatAt(a), rake = (78 - h0) / 120, r = clamp(R, r0 + 8, r0 + 80); return { R: r, h: h0 + (r - r0) * rake, rake };
    };
    // batter's eye
    // a dark, matte backdrop (so the hitter can see the pitch) in tall panels, a steel cap, and a bed of shrubs at its foot
    this.add(m.cube, mat({ mode: 9, col: [0.0055, 0.016, 0.011], p: [24, 1, 0, 0], p2: [0.016, 0.034, 0.024, 0], spec: 0.01 }), M.trs(P(0, 428, 22), 0, [120, 44, 8]));
    this.add(m.cube, mat({ col: [0.08, 0.09, 0.11], spec: 0.5, shin: 40 }), M.trs(P(0, 427.6, 44.5), 0, [121.5, 1.2, 9]));
    { const shrubs = []; let sd = 3; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 46; i++) { const x = -58 + (116 * i) / 45 + (rn() - 0.5) * 2, rr = 2.6 + rn() * 2.4, f = 419 + rn() * 4;
        shrubs.push(tint(xform(sphere(1, 9, 6), M.trs(P(x, f, rr * 0.75), rn() * 6, [rr * 1.25, rr, rr * 1.1])), [0.7 + rn() * 0.5, 0.8 + rn() * 0.4, 0.7 + rn() * 0.4])); }
      this.add(r.mesh(merge(shrubs)), mat({ col: [0.035, 0.11, 0.04], spec: 0.05 }), M.ident()); }
    // stands
    const crowd = mat({ mode: 2, spec: 0.02 });
    const fascia = mat({ mode: 19, col: [0.035, 0.042, 0.07], spec: 0.12, shin: 30 });
    const bowl = (cx, cf, a0, a1, rIn, rOut, h0, h1, front) => {
      const g = { p: [], n: [], u: [], c: [], i: [] }, fr = { p: [], n: [], u: [], c: [], i: [] };
      const step = 1.5, nA = Math.ceil((a1 - a0) / step); let arcLen = 0;
      for (let j = 0; j <= nA; j++) {
        const a = (a0 + ((a1 - a0) * j) / nA) * D2R, ri = typeof rIn === "function" ? rIn(a / D2R) : rIn, hIn = typeof h0 === "function" ? h0(a / D2R) : h0,
          rO = typeof rOut === "function" ? rOut(a / D2R) : rOut, hO = typeof h1 === "function" ? h1(a / D2R) : h1;
        const sx = Math.sin(a), sf = Math.cos(a);
        const inn = P(cx + sx * ri, cf + sf * ri, hIn), out = P(cx + sx * (ri + rO), cf + sf * (ri + rO), hO);
        if (j) arcLen += ((a1 - a0) / nA) * D2R * (ri + rO * 0.5);
        const toC = V.norm([-sx, 0, sf]);
        const slope = V.norm(V.sub(out, inn)), nrm = V.norm(V.add([0, 1, 0], V.mul(toC, (hO - hIn) / rO)));
        void slope;
        const b = g.p.length / 3;
        g.p.push(...inn, ...out); g.n.push(...nrm, ...nrm); g.u.push(arcLen / 2.2, 0, arcLen / 2.2, rO / 3); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
        const fb = fr.p.length / 3, base = P(cx + sx * ri, cf + sf * ri, front == null ? 0 : front);
        fr.p.push(...base, ...inn); fr.n.push(...toC, ...toC); fr.u.push(arcLen / 20, 0, arcLen / 20, 1); fr.c.push(1, 1, 1, 1, 1, 1);
        if (j) fr.i.push(fb - 2, fb, fb - 1, fb - 1, fb, fb + 1);
      }
      this.add(r.mesh(g), crowd, M.ident()).seats = g;
      this.add(r.mesh(fr), fascia, M.ident());
      return arcLen;
    };
    // outfield bleachers (follow the wall), right up to the sides of the batter's eye
    const outSeats = () => {
      bowl(0, 0, -50, -8.4, (a) => wallAt(a) + 14, (a) => lerp(120, 26, dipAt(a)), seatAt, (a) => lerp(78, seatAt(a) + 10, dipAt(a)), 0);
      bowl(0, 0, 8.4, 50, (a) => wallAt(a) + 14, (a) => lerp(120, 26, dipAt(a)), seatAt, (a) => lerp(78, seatAt(a) + 10, dipAt(a)), 0);
    };
    // a solid end wall wherever a stand stops, so nothing shows through underneath. pts: [x, f, h] around the face
    const endWall = (pts, mt, uvs) => {
      const g = { p: [], n: [], u: [], c: [], i: [] }, a = P(...pts[0]), b = P(...pts[1]), c = P(...pts[2]);
      const nn = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
      pts.forEach((q, k) => { g.p.push(...P(...q)); g.n.push(...nn); g.u.push(...(uvs ? uvs[k] : [0, 0])); g.c.push(1, 1, 1); });
      for (let k = 1; k < pts.length - 1; k++) g.i.push(0, k, k + 1, 0, k + 1, k); // both sides
      return this.add(r.mesh(g), mt, M.ident());
    };
    const standEnd = mat({ col: [0.012, 0.015, 0.026], spec: 0.08, shin: 20 }); // in shadow, so it reads as structure, not a pale sheet
    const suiteEnd = mat({ mode: 10, p: [11, 13, 0, 0], spec: 0.08 }); // windows about 11 feet apart
    const outEnds = () => { for (const sgn of [-1, 1]) { // the bleachers' ends beside the batter's eye
      const t = 8.4 * D2R * sgn, ri = wallAt(8.4 * sgn) + 14, ro = ri + 120, at = (rr, h) => [Math.sin(t) * rr, Math.cos(t) * rr, h];
      endWall([at(ri, 0), at(ri, seatAt(8.4 * sgn)), at(ro, 78), at(ro, 0)], standEnd);
    } };
    // corner stands down each line: they fill the wedge between the end of the infield seats and the outfield
    // bleachers, sharing both their edges, so the bowl runs all the way round with no grass showing through
    const outCorners = () => { for (const sgn of [-1, 1]) {
      const bA = 62 * D2R, oA = 50 * D2R, w = (rr, t) => [sgn * Math.sin(t) * rr, Math.cos(t) * rr];
      const inA = [sgn * Math.sin(bA) * 118, 55 + Math.cos(bA) * 118, 5], outA = [sgn * Math.sin(bA) * 238, 55 + Math.cos(bA) * 238, 58];
      const ri = wallAt(45 * sgn) + 14, inB = [...w(ri, oA), seatAt(45 * sgn)], outB = [...w(ri + 120, oA), 78];
      const g = { p: [], n: [], u: [], c: [], i: [] }, fr = { p: [], n: [], u: [], c: [], i: [] }, N = 24;
      let len = 0, prevI = null;
      for (let j = 0; j <= N; j++) {
        const k = j / N, li = inA.map((v, q) => lerp(v, inB[q], k)), lo = outA.map((v, q) => lerp(v, outB[q], k));
        const pi = P(...li), po = P(...lo); if (prevI) len += V.len(V.sub(pi, prevI)); prevI = pi;
        // lit like the rest of the bowl: facing up, tipped toward the field by the rake of the seats
        const hz = Math.hypot(lo[0] - li[0], lo[1] - li[1]), inw = V.norm(P(li[0] - lo[0], li[1] - lo[1], 0));
        const nrm = V.norm(V.add([0, 1, 0], V.mul(inw, (lo[2] - li[2]) / hz)));
        const b = g.p.length / 3, depth = V.len(V.sub(po, pi));
        g.p.push(...pi, ...po); g.n.push(...nrm, ...nrm); g.u.push(len / 2.2, 0, len / 2.2, depth / 3); g.c.push(1, 1, 1, 1, 1, 1);
        // one face only, wound like the bowl's seats (mirrored on the other side); a second, back face would win the depth tie and hide the fans
        if (j) g.i.push(...(sgn < 0 ? [b - 2, b, b - 1, b - 1, b, b + 1] : [b - 2, b - 1, b, b - 1, b + 1, b]));
        const toF = V.norm(P(-li[0], -li[1] + 60, 0)), fb = fr.p.length / 3;
        fr.p.push(...P(li[0], li[1], 0), ...pi); fr.n.push(...toF, ...toF); fr.u.push(len / 20, 0, len / 20, 1); fr.c.push(1, 1, 1, 1, 1, 1);
        if (j) fr.i.push(fb - 2, fb, fb - 1, fb - 1, fb, fb + 1, fb - 2, fb - 1, fb, fb - 1, fb + 1, fb);
      }
      this.add(r.mesh(g), crowd, M.ident()).seats = g;
      this.add(r.mesh(fr), fascia, M.ident());
      // the upper deck's open end above it: a wall of suites and stair-tower windows, like the concourse behind the deck
      const uA = 66 * D2R, ua = (rr, h) => [sgn * Math.sin(uA) * rr, 55 + Math.cos(uA) * rr, h];
      // it sits on top of the lower seats (whose back row is 58 ft up), never down through them
      endWall([ua(165, 64), ua(165, 76), ua(305, 160), ua(305, 58), ua(238, 58)], suiteEnd, [[0, 64 / 160], [0, 76 / 160], [1, 1], [1, 58 / 160], [0.52, 58 / 160]]);
    } };
    this.buildOutfield = () => {
      const n = this.items.length; outWall();
      const tier = this.parkTier;
      if (!tier) { outSeats(); outEnds(); outCorners(); }
      else {
        const depth = [0,12,22,32,42,55,74][tier], end = 12 + tier * 5;
        bowl(0,55,tier === 1 ? 118 : 62,tier === 1 ? 242 : 298,118,depth,5,5+depth*.45,0);
        if (tier === 6) bowl(0,55,105,255,168,56,42,70,36);
        if (tier > 1) for (const [a,b] of [[-end,-10],[10,end]])
          bowl(0,0,a,b,x=>wallAt(x)+12,depth,seatAt,x=>seatAt(x)+depth*.42,0);
        if (tier < 5) {
          this.add(m.cube, towerMat, M.trs(P(0,470,58),0,[58,28,4]));
          this.add(m.quad, this.boardMat = mat({mode:6,tex:this.boardTex,emis:[1.7,0,0]}), M.basis(P(0,467.8,58),[54,0,0],[0,24,0],[0,0,1]));
          for (const x of [-19,19]) this.add(m.tube,towerMat,segment(P(x,470,0),P(x,470,45),1));
        }
      }
      this.scenery(wallAt, hgtAt);
      this.outfield = this.items.slice(n);
    };
    this.buildOutfield(); r.keepSrc = false;
    const bowlStart = this.items.length;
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
    // Continuous LED fascia and narrow fascia returns. These join the pro bowl
    // visibility group, so a trip back to rookie ball has no floating light strips.
    band(0,55,66,294,163.9,65.35,65.92,mat({col:[.045,.08,.14],emis:[.065,.31,.52]}));
    band(0,55,66,294,163.9,75.08,75.55,mat({col:[.15,.11,.065],emis:[.76,.38,.095]}));
    ring(0,55,66,294,163.72,165,65.26,65.26,steel);
    // the upper deck's back wall: a lit concourse of suites and windows
    band(0, 55, 66, 294, 305, 160, 190, mat({ mode: 10, p: [110, 3, 0, 0], spec: 0.1 }));
    // the concourse between the decks: a lit back wall behind the last row, under the slab of the deck above
    band(0, 55, 66, 294, 238.3, 57.5, 73, mat({ mode: 10, p: [80, 1, 0, 0], spec: 0.1 }));
    ring(0, 55, 66, 294, 164.6, 239, 64, 73, mat({ mode: 20, p: [46, 7, 0, 0], col: [0.022, 0.025, 0.034], spec: 0.05, emis: [0.004, 0.0035, 0.003] }));
    // a roof canopy over the upper deck, with a strip of lights along its front edge
    ring(0, 55, 66, 294, 238, 318, 196, 190, mat({ mode: 20, p: [40, 6, 0, 0], col: [0.03, 0.034, 0.046], spec: 0.05 }));
    band(0, 55, 66, 294, 238, 192.5, 196, steel);
    band(0, 55, 66, 294, 239, 191, 192.6, mat({ mode: 4, emis: [5.5, 5.2, 4.6], p: [300, 1, 0, 0], unlit: true }));
    for (let a = 70; a <= 290; a += 22) { const t = a * D2R; this.add(m.tube, steel, segment(P(Math.sin(t) * 300, 55 + Math.cos(t) * 300, 150), P(Math.sin(t) * 300, 55 + Math.cos(t) * 300, 196), 1.4)); }
    // railings: the lower bowl's front wall and the upper deck's facade
    band(0, 55, 62, 298, 117.6, 5, 5.5, mat({ col: [0.55, 0.57, 0.6], spec: 0.8, shin: 60 }));
    // the wall behind the plate: padded panels in the home club's colour, with the same made-up ballpark signs as the outfield
    this.padMat = mat({ mode: 9, col: [0.02, 0.035, 0.07], spec: 0.12, p: [100, 0.75, 0, 0], p2: [0.004, 0.005, 0.01, 0] });
    band(0, 55, 62, 298, 117.7, 0, 5, this.padMat);
    [[151, "HOT DOGS · SECTION 104", "#e8702a"], [171, "KIDS RUN THE BASES SUNDAY", "#16a05d"], [189, "KEEP YOUR EYE ON THE BALL", "#2a6fdb"], [209, "ICE COLD LEMONADE", "#f2b705"]].forEach(([deg, text, accent]) => {
      const t = deg * D2R, sx = Math.sin(t), sf = Math.cos(t);
      this.add(m.quad, mat({ tex: r.texture(signCanvas(text, accent), true), spec: 0.08, emis: [0.03, 0.03, 0.03] }), M.basis(P(sx * 116.8, 55 + sf * 116.8, 2.6), V.mul([-sf, 0, -sx], -20), [0, 3.8, 0], [-sx, 0, sf]));
    });
    band(0, 55, 66, 294, 165.4, 76, 77, mat({ col: [0.55, 0.57, 0.6], spec: 0.8, shin: 60 }));
    this.proBowl = this.items.slice(bowlStart);
    // dugouts: built into the front of the lower bowl along each baseline, open toward the field.
    // A team-colour roof with a lit front edge, a shadowy inside with a bench and a back wall, a rail across the front.
    const dugArc = (a0, a1, r0, r1, h0, h1, nrm, mt) => { // a curved strip on the lower bowl's circle; nrm null = facing the field
      const g = { p: [], n: [], u: [], c: [], i: [] }, n = Math.ceil(Math.abs(a1 - a0) / 1.5);
      for (let j = 0; j <= n; j++) {
        const a = (a0 + ((a1 - a0) * j) / n) * D2R, sx = Math.sin(a), sf = Math.cos(a), b = g.p.length / 3, nn = nrm || [-sx, 0, sf];
        g.p.push(...P(sx * r0, 55 + sf * r0, h0), ...P(sx * r1, 55 + sf * r1, h1)); g.n.push(...nn, ...nn);
        g.u.push(j / n, 0, j / n, 1); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
      }
      return this.add(r.mesh(g), mt, M.ident());
    };
    this.dugRoof = mat({ mode: 9, col: [0.1, 0.16, 0.32], spec: 0.2, shin: 30, p: [9, 0.6, 0, 0], p2: [0.006, 0.008, 0.014, 0] });
    const dugDark = mat({ col: [0.012, 0.014, 0.02], spec: 0 }), dugBench = mat({ col: [0.05, 0.05, 0.06], spec: 0.1 });
    const trim = mat({ col: [0.75, 0.76, 0.78], emis: [0.18, 0.18, 0.2], spec: 0.6, shin: 50 });
    const rail = mat({ col: [0.6, 0.62, 0.66], spec: 0.8, shin: 60 });
    this.dugTops = []; // each dugout's roof, home then visitors: lifted out of the way when the camera is under it (railMates)
    for (const [a0, a1] of [[94, 121], [239, 266]]) {
      dugArc(a0, a1, 105.5, 117.6, 0.03, 0.03, [0, 1, 0], dugDark);                    // the sunken floor in shadow
      dugArc(a0, a1, 116.8, 116.8, 0, 5.6, null, dugDark);                              // back wall
      dugArc(a0, a1, 113.5, 113.5, 0, 1.6, null, dugBench); dugArc(a0, a1, 113.5, 115.2, 1.6, 1.6, [0, 1, 0], dugBench); // the bench
      const lid = [dugArc(a0, a1, 104.8, 117.8, 6.1, 6.1, [0, 1, 0], this.dugRoof),                  // roof
        dugArc(a0, a1, 104.8, 104.8, 5.3, 6.15, null, this.dugRoof),                      // roof front
        dugArc(a0, a1, 104.75, 104.75, 5.3, 5.55, null, trim)]; this.dugTops.push(lid);                            // a pale lip under the roof edge
      dugArc(a0, a1, 105.6, 105.6, 2.9, 3.25, null, rail);                              // the rail fans lean on
      for (const e of [a0, a1]) { const t = e * D2R; this.add(m.cube, this.dugRoof, M.trs(P(Math.sin(t) * 111.3, 55 + Math.cos(t) * 111.3, 3.05), -t, [0.5, 6.1, 13])); } // end walls
      for (let e = a0 + 3; e < a1; e += 3) { const t = e * D2R; this.add(m.tube, rail, segment(P(Math.sin(t) * 105.6, 55 + Math.cos(t) * 105.6, 0), P(Math.sin(t) * 105.6, 55 + Math.cos(t) * 105.6, 3.2), 0.12)); }
    }
    // A fluted gold cup with a baseball finial. Both palms support the plinth.
    const gold=[.94,.55,.105], rim=[1,.84,.42], onyx=[.036,.042,.069], cup=[];
    const medal=(shape,x,y,z,color)=>cup.push(tint(xform(shape,M.trs([x,y,z],0,1)),color));
    const cupBand=(lo,hi,y,h,color)=>medal(cyl(lo,hi,h,32,true),0,y-h*.5,0,color);
    cupBand(.64,.6,.02,.19,onyx);
    cupBand(.61,.61,.135,.055,rim);
    cupBand(.45,.19,.27,.24,gold);
    cupBand(.19,.18,.46,.18,rim);
    cupBand(.19,.52,.72,.37,gold);
    cupBand(.54,.54,.925,.055,rim);
    medal(sphere(.29,20,14),0,1.11,0,rim);
    for(let i=0;i<14;i++){
      const a=i*TAU/14;
      medal(cyl(.034,.021,.38,6),.48*Math.sin(a),.9,.48*Math.cos(a),gold);
      medal(sphere(.045,7,5),.48*Math.sin(a),1.28,.48*Math.cos(a),rim);
    }
    this.prize=this.add(r.mesh(merge(cup)),mat({spec:.87,shin:48,emis:[.065,.032,.004]}),M.ident());
    this.prize.hidden=true;
    // Field-level media wells and a pair of relievers warming up in foul territory.
    // Build each figure once. Only the camera head and throwing arm move.
    this.sideline=[];
    const ink=[.024,.032,.049], rigSteel=[.23,.27,.32], skin=[.55,.275,.15];
    for(const [angle,job] of [[91,"tv"],[269,"photo"],[74,"arm"],[286,"arm"]]){
      const a=angle*D2R, pos=P(102*Math.sin(a),55+102*Math.cos(a),0);
      const arm=job==="arm", tv=job==="tv", y=arm?3:tv?2.98:1.9;
      const yaw=Math.atan2(-pos[0],-pos[2]), base=[], moving=[];
      const shirt=arm?[.64,.69,.74]:tv?ink:[.21,.28,.25];
      const piece=(g,xyz,size,color,list=base)=>list.push(tint(xform(g,M.trs(xyz,0,size)),color));
      const bar=(p,q,width,color,list=base)=>list.push(tint(xform(cyl(width,width,1,9,true),segment(p,q,1)),color));
      piece(sphere(1,10,8),[0,y+.83,0],[.69,1.09,.44],shirt);
      piece(sphere(1,9,8),[0,y+2.18,.1],[.34,.44,.36],skin);
      piece(sphere(1,9,6),[0,y+2.47,.1],[.39,.22,.43],ink);
      piece(box(1,1,1),[0,y+2.43,.53],[.59,.06,.34],ink);
      for(const k of [-1,1]){
        const knee=[k*.44,y*.5,tv?.16:arm?.28:1.32];
        bar([k*.31,y+.18,0],knee,.255,arm?shirt:rigSteel);
        bar(knee,[k*.52,.19,.1],.19,arm?shirt:rigSteel);
        piece(box(1,1,1),[k*.52,.14,.28],[.43,.27,.83],ink);
        if(!arm||k===1)bar([k*.48,y+1.51,0],[k*.32,y+1.75,.98],.155,shirt);
      }
      if(arm){
        piece(sphere(1,9,7),[.32,y+1.75,1.06],[.33,.37,.2],[.19,.085,.041]);
        bar([0,0,0],[0,-.55,.85],.16,shirt,moving);
        bar([0,-.55,.85],[0,.23,1.52],.12,skin,moving);
      }else{
        if(tv)for(let k=0;k<3;k++)bar([0,y+1.65,1.25],[1.1*Math.sin(k*2.094),0,1.25+Math.cos(k*2.094)],.052,rigSteel);
        piece(box(1,1,1),[0,0,0],tv?[.8,.76,1.23]:[.63,.43,.38],ink,moving);
        bar([0,0,.16],[0,0,1.29],tv?.32:.218,tv?ink:[.82,.8,.71],moving);
        bar([0,0,1.24],[0,0,1.37],tv?.34:.24,ink,moving);
        bar([0,0,1.37],[0,0,1.39],tv?.27:.19,[.042,.16,.21],moving);
        if(tv)piece(box(1,1,1),[0,.427,.18],[.19,.1,.16],[1,.03,.01],moving);
      }
      const body=this.add(r.mesh(merge(base)),mat({spec:.09}),M.trs(pos,yaw,1),true);
      const rig=this.add(r.mesh(merge(moving)),mat({spec:.32}),M.ident());
      const anchor=V.add(pos,arm?[-.51*Math.cos(yaw),y+1.5,.51*Math.sin(yaw)]:[Math.sin(yaw),y+2.11,Math.cos(yaw)]);
      this.sideline.push({body,rig,anchor,yaw,arm});
    }
    // Two rows of reserves lean over the rails. Batch each bench into a single draw.
    this.benches = [];
    for (const start of [94,239]) {
      const pieces = [];
      for (let j=0;j<9;j++) {
        const a=(start+3+j*2.55)*D2R, R=107.1+(j%3)*.44;
        const part=(shape,h,size,col,offset=0) => {
          const pos=P(Math.sin(a)*(R+offset),55+Math.cos(a)*(R+offset),h);
          pieces.push(tint(xform(shape,M.trs(pos,-a,size)),col));
        };
        if(j%3===0) {
          part(cyl(.38,.38,.83,12),.52,[1,1,1],[.72,.16,.045],-.95);
          part(cyl(.41,.41,.09,12),1,[1,1,1],[.76,.8,.84],-.95);
        } else if(j%3===1) {
          for(const d of [-1,.1,1]) part(cyl(.055,.105,2.6,8),1.35,[1,1,1],[.56,.31,.14],.68+d*.23);
        }
        const jersey = j%2 ? [.095,.14,.22] : [.47,.49,.52];
        const height = (j%3)*.10;
        part(cyl(.44,.68,1.85,8),2.14,[1,1,1],jersey);
        part(sphere(1,9,7),4.41+height,[.33,.43,.36],j%2?[.32,.15,.085]:[.65,.37,.22],-.24);
        part(sphere(1,9,6),4.72+height,[.38,.22,.41],[.04,.06,.12],-.25);
        part(box(.6,.065,.35),4.68+height,[1,1,1],[.06,.08,.13],-.63);
        for(const dx of [-1,1]){
          const x=Math.sin(a)*R+Math.cos(a)*dx*.44,z=55+Math.cos(a)*R-Math.sin(a)*dx*.44;
          pieces.push(tint(xform(cyl(.17,.18,1,8),segment(P(x,z,3.73),P(x-Math.sin(a)*.7,z-Math.cos(a)*.7,3.26),1)),jersey));
        }
        part(box(1.32,.26,.46),3.32,[1,1,1],jersey,-.63);
      }
      this.benches.push(this.add(r.mesh(merge(pieces)), mat({spec:.05}), M.ident()));
    }
    // safety netting behind home plate, dugout to dugout: tall behind the plate, lower toward the ends, a steel cable
    // along the top and slim poles holding it up. Added after the stands so they show through it
    {
      const g = { p: [], n: [], u: [], c: [], i: [] }, R = 104.4, A0 = 96, A1 = 264, n = 120, top = (a) => 13 + 19 * Math.exp(-(((a - 180) / 46) ** 2));
      let s0 = 0;
      for (let j = 0; j <= n; j++) {
        const a = A0 + ((A1 - A0) * j) / n, t = a * D2R, sx = Math.sin(t), sf = Math.cos(t), b = g.p.length / 3, nn = [-sx, 0, sf];
        if (j) s0 += (((A1 - A0) / n) * D2R) * R;
        g.p.push(...P(sx * R, 55 + sf * R, 3.4), ...P(sx * R, 55 + sf * R, top(a))); g.n.push(...nn, ...nn);
        g.u.push(s0, 3.4, s0, top(a)); g.c.push(1, 1, 1, 1, 1, 1);
        if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1);
      }
      this.netMat = mat({ mode: 11, p: [1 / 0.16, 1 / 0.16, 1, 0], blend: true });
      const cable = [], poles = [];
      for (let j = 0; j < n; j++) {
        const a = A0 + ((A1 - A0) * j) / n, b2 = a + (A1 - A0) / n, t = a * D2R, t2 = b2 * D2R;
        cable.push(xform(cyl(1, 1, 1, 5), segment(P(Math.sin(t) * R, 55 + Math.cos(t) * R, top(a)), P(Math.sin(t2) * R, 55 + Math.cos(t2) * R, top(b2)), 0.06)));
      }
      for (let a = A0; a <= A1 + 0.01; a += 21) { const t = a * D2R; poles.push(xform(cyl(1, 1, 1, 8), segment(P(Math.sin(t) * (R + 0.3), 55 + Math.cos(t) * (R + 0.3), 0), P(Math.sin(t) * (R + 0.3), 55 + Math.cos(t) * (R + 0.3), top(a) + 0.6), 0.2))); }
      this.add(r.mesh(merge(cable.concat(poles))), mat({ col: [0.1, 0.105, 0.12], spec: 0.6, shin: 40 }), M.ident());
      this.netItem = this.add(r.mesh(g), this.netMat, M.ident());
    }
    // light towers: emissive banks that bloom
    const lampMat = mat({ mode: 4, emis: [7.5, 7.1, 6.4], p: [8, 4, 0, 0], unlit: true });
    const towerMat = mat({ col: [0.12, 0.13, 0.17], spec: 0.4 });
    this.towers = [];
    const braces=[];
    const brace=(a,b,r)=>braces.push(xform(cyl(1,1,1,6),segment(a,b,r)));
    for (const [a, R, cf, H] of [[-72, 300, 55, 215], [72, 300, 55, 215], [-118, 300, 55, 205], [118, 300, 55, 205], [-30, 520, 0, 190], [30, 520, 0, 190]]) {
      const t = a * D2R, base = P(Math.sin(t) * R, cf + Math.cos(t) * R, 0), top = V.add(base, [0, H, 0]);
      this.add(m.tube, towerMat, segment(base, top, 2.2));
      const toField = V.norm(V.sub(P(0, 90, 0), top)), side = V.norm(V.cross([0, 1, 0], toField)), upv = V.cross(toField, side);
      this.add(m.cube, lampMat, M.basis(V.add(top, [0, 12, 0]), V.mul(side, 52), V.mul(upv, 26), V.mul(toField, 3)));
      this.add(m.cube, towerMat, M.basis(V.sub(V.add(top, [0, 12, 0]), V.mul(toField, 2.5)), V.mul(side, 54), V.mul(upv, 28), V.mul(toField, 2)));
      this.towers.push(V.add(top, [0, 12, 0]));
      // Tapered lattice stanchions below the lamp banks, batched across all towers.
      const joint=(j,sign)=>V.add(base,V.add([0,80+(H-80)*j/6,0],V.mul(side,sign*(9-.65*j))));
      // Anchor the lattice to the pole below the first cross piece.
      for(const sign of [-1,1])brace(V.add(base,[0,53,0]),joint(0,sign),.56);
      for(let j=0;j<6;j++) for(const sign of [-1,1]){
        if(sign===1)brace(joint(j,1),joint(j,-1),.33);
        brace(joint(j,sign),joint(j+1,sign),.56);
        brace(joint(j,sign),joint(j+1,-sign),.26);
      }
    }
    const boardStart = this.items.length;
    // jumbotron above the batter's eye
    this.boardCv = canvas(512, 224); this.boardTex = r.texture(this.boardCv, true); this.boardKey = "";
    this.add(m.cube, mat({ col: [0.03, 0.03, 0.05], spec: 0.5 }), M.trs(P(0, 470, 70), 0, [104, 50, 5]));
    this.add(m.quad, this.boardMat = mat({ mode: 6, tex: this.boardTex, emis: [1.7, 0, 0] }), M.basis(P(0, 467.4, 70), [96, 0, 0], [0, 42, 0], [0, 0, 1]));
    for (const s of [-1, 1]) this.add(m.tube, towerMat, segment(P(s * 34, 471, 0), P(s * 34, 471, 46), 1.8));
    // Scoreboard catwalk, lattice and illuminated trim, batched by material.
    this.add(r.mesh(merge(braces)),towerMat,M.ident());
    const frame = [], lamps = [];
    const girder = (a, b, radius) => frame.push(xform(cyl(1, 1, 1, 6), segment(a, b, radius)));
    for (const level of [45, 96, 100]) girder(P(-54, 467, level), P(54, 467, level), 0.42);
    for (let i = -54; i < 54; i += 6) {
      girder(P(i, 467, 96), P(i + 3, 467, 100), 0.24);
      girder(P(i + 3, 467, 100), P(i + 6, 467, 96), 0.24);
      lamps.push(xform(box(3.8, .62, .6), M.trs(P(i + 3, 466, 95), 0, 1)));
    }
    for (const side of [-1, 1]) {
      girder(P(side * 52, 467, 45), P(side * 52, 467, 100), .65);
      girder(P(side * 34, 471, 21), P(side * 52, 471, 45), .85);
    }
    r.keepSrc = true; this.add(r.mesh(merge(frame)), towerMat, M.ident()); r.keepSrc = false;
    this.add(r.mesh(merge(lamps)), mat({ unlit: true, emis: [2.4, 1.65, .88] }), M.ident());
    this.proBoard = this.items.slice(boardStart);
    // city skyline beyond the park: two rings of towers (near and far), stepped rooftops, a few spires with
    // blinking red aircraft lights. Windows are a storey tall and a few feet wide; the shader lights only some of them.
    const sky = [], masts = [], beacons = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tower = (a, R, w, h, d, shade, ww, wh) => { // ww, wh: this building's window spacing (feet), so no two facades share a grid
      const g = box(w, h, d);
      for (let k = 0; k < g.u.length; k += 2) { g.u[k] *= Math.max(w, d) / ww; g.u[k + 1] *= h / wh; }
      sky.push(tint(xform(g, M.trs(P(Math.sin(a) * R, 120 + Math.cos(a) * R, h / 2), -a, 1)), shade));
    };
    for (let i = 0; i < 150; i++) {
      // set well back from the park, so it reads as a city across town rather than buildings over the bleachers;
      // straight out behind centre field it is lower, so the board and the batter's eye keep a clear sky behind them
      const far = i >= 80, a = (-100 + rnd() * 200) * D2R, R = far ? 2700 + rnd() * 900 : 1650 + rnd() * 700;
      const cf = 1 - 0.55 * Math.exp(-((a / D2R) ** 2) / (2 * 22 * 22));
      const w = 40 + rnd() * 90, h = ((far ? 140 : 70) + Math.pow(rnd(), 2.4) * (far ? 640 : 430)) * cf, d = 40 + rnd() * 70;
      const shade = far ? [0.75, 0.8, 0.95] : [0.85 + rnd() * 0.3, 0.85 + rnd() * 0.25, 0.9 + rnd() * 0.25];
      const ww = 5 + rnd() * 7, wh = 10 + rnd() * 5;
      tower(a, R, w, h, d, shade, ww, wh);
      let top = h;
      if (h > 200 && rnd() < 0.55) { // a setback: a narrower tower on the roof
        const k = 0.55 + rnd() * 0.25, h2 = h * (0.2 + rnd() * 0.35), g = box(w * k, h2, d * k);
        for (let j = 0; j < g.u.length; j += 2) { g.u[j] *= (Math.max(w, d) * k) / ww; g.u[j + 1] *= h2 / wh; }
        sky.push(tint(xform(g, M.trs(P(Math.sin(a) * R, 120 + Math.cos(a) * R, h + h2 / 2), -a, 1)), shade)); top = h + h2;
      }
      if (top > 260 && rnd() < 0.5) { // a spire or mast with a red light on top
        const mh = 40 + rnd() * 90, base = P(Math.sin(a) * R, 120 + Math.cos(a) * R, top);
        masts.push(xform(cyl(1, 0.4, 1, 6), M.basis(base, [2.2, 0, 0], [0, mh, 0], [0, 0, 2.2])));
        beacons.push(V.add(base, [0, mh + 2, 0]));
      }
    }
    // the land the city stands on, running out to the horizon and sinking into the same haze, with street lights scattered over it
    { const g = { p: [], n: [], u: [], c: [], i: [] }, lamps = [], rings = [[780, -0.6, [0.02, 0.023, 0.03]], [1500, -1, [0.026, 0.027, 0.038]], [2600, -2, [0.055, 0.047, 0.07]], [4300, -4, [0.1, 0.076, 0.112]]], n = 60;
      rings.forEach(([R, y, c], q) => { for (let j = 0; j <= n; j++) { const a = (-125 + (250 * j) / n) * D2R, b = g.p.length / 3; g.p.push(...P(Math.sin(a) * R, 120 + Math.cos(a) * R, y)); g.n.push(0, 1, 0); g.u.push(0, 0); g.c.push(...c); if (q && j) g.i.push(b - 1, b, b - n - 2, b - n - 2, b, b - n - 1); } });
      for (let i = 0; i < 260; i++) { const a = (-100 + rnd() * 200) * D2R, R = 950 + Math.pow(rnd(), 0.8) * 2300, w = 3 + R * 0.0022, warm = rnd() < 0.75; lamps.push(tint(xform(quad(w, w * 0.6), M.trs(P(Math.sin(a) * R, 120 + Math.cos(a) * R, 6 + rnd() * 14), -a, 1)), warm ? [0.85, 0.5, 0.2] : [0.45, 0.6, 0.85])); }
      this.land = [this.add(r.mesh(g), mat({ unlit: true, spec: 0 }), M.ident()), this.add(r.mesh(merge(lamps)), mat({ unlit: true, spec: 0 }), M.ident())]; }
    this.city = [this.add(r.mesh(merge(sky)), mat({ mode: 10, p: [1, 1, 1, 0], spec: 0.1 }), M.ident())];
    if (masts.length) this.city.push(this.add(r.mesh(merge(masts)), mat({ col: [0.03, 0.035, 0.05], spec: 0.2 }), M.ident()));
    this.cityBeacons = beacons; this.beacons = beacons;
  };

  /* What stands beyond the outfield in each park (parks.js): drawn from boxes, cylinders and flat cut-outs, merged into
     a few meshes. The plain park gets nothing extra. From the plate only what rises over the seats shows, so landmarks
     are tall; from the high cameras you see the rest. Called by buildOutfield, so it is thrown away with the old park. */
  SP.scenery = function (wallAt, hgtAt) {
    const r = this.r, park = this.park && S.parks.byId[this.park], solid = [], lit = [], win = [], lamps = [];
    this.train = null;
    this.pennants = [];
    const noCity = this.parkTier || { canyon: 1, lakeside: 1 }[this.park];
    for (const it of this.city || []) it.hidden = !!noCity;
    if (this.land) { this.land[0].hidden = this.park === "lakeside" && !this.parkTier; this.land[1].hidden = !!noCity; }
    if (!park) { if (this.cityBeacons) this.beacons = this.cityBeacons; return; }
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const at = (a, R, h) => P(Math.sin(a * D2R) * R, Math.cos(a * D2R) * R, h || 0);
    // a box standing at angle a, R feet out, turned to face the plate
    const block = (list, a, R, w, h, d, col, up) => list.push(tint(xform(box(w, h, d), M.trs(at(a, R, (up || 0) + h / 2), -a * D2R, 1)), col));
    const house = (a, R, w, h, d, col, up) => { const g = box(w, h, d); for (let k = 0; k < g.u.length; k += 2) { g.u[k] *= Math.max(w, d) / 9; g.u[k + 1] *= h / 12; } win.push(tint(xform(g, M.trs(at(a, R, (up || 0) + h / 2), -a * D2R, 1)), col)); };
    const pipe = (list, p, q, rad, col, rad2) => { const L = V.len(V.sub(q, p)); list.push(tint(xform(cyl(rad, rad2 == null ? rad : rad2, L, 8), segment(p, q, 1 / 1)), col)); };
    const rod = (list, p, q, rad, col) => { const L = V.len(V.sub(q, p)), d = V.mul(V.sub(q, p), 1 / L), ref = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], X = V.norm(V.cross(ref, d)), Z = V.cross(X, d);
      list.push(tint(xform(cyl(rad, rad, 1, 6), M.basis(p, X, V.mul(d, L), Z)), col)); };
    const column = (list, a, R, r0, r1, h, col, up) => list.push(tint(xform(cyl(r0, r1, h, 14, true), M.trs(at(a, R, up || 0), 0, 1)), col));
    void pipe;
    const STEEL = [0.16, 0.18, 0.23], BRICK = [0.2, 0.075, 0.05], PALE = [0.27, 0.275, 0.29];
    const tier = this.parkTier;
    if (tier) {
      // Two silhouettes per farm tier, clear of the central pitch backdrop.
      const east=Array.from(this.park||"").reduce((n,x)=>n+x.charCodeAt(0),0)%2;
      const corner=east?39:-39, height=31+tier*12;
      if(east){
        column(solid,corner,501,5,5,height,STEEL);
        column(solid,corner,501,23,23,16,PALE,height);
        column(lit,corner,501,24,24,2,[1,.58,.19],height+13);
      }else{
        for(const a of [corner-3,corner+3])column(solid,a,504,3,3,height,BRICK);
        block(solid,corner,504,70,18,5,STEEL,height-9);
        for(let j=-2;j<=2;j++)block(lit,corner+j*1.4,500,7,10,1,[.22,.85,.92],height-5);
      }
      const gold = [1,.62,.22], teal = [.12,.85,1];
      // Treelines of two kinds, rolling land behind them, a small town with its lights on, and the lot everybody parked in.
      // Each park draws its own mix, so two clubs at one level don't share a horizon.
      let ps = Array.from(this.park||"farm").reduce((n,x)=>(n*31+x.charCodeAt(0))%9973,tier*71+3); const pr=()=>((ps=(ps*16807)%2147483647)/2147483647); pr(); pr();
      const leafy=.25+.6*pr(), hills=70+pr()*150, autumn=this.venueStyle==="october"?.5:0;
      const crown=sphere(1,7,5), leaf=sphere(1,9,7), trees=[]; // leaf: a crown with a broken edge, so it reads as foliage and not a ball
      for(let v=0;v<leaf.p.length;v+=3){ const x=leaf.p[v],y=leaf.p[v+1],z=leaf.p[v+2], k=1+.17*Math.sin(x*9+y*5)+.15*Math.sin(z*11-y*7)+.07*Math.sin(x*23+z*19); leaf.p[v]*=k; leaf.p[v+1]*=k*(y<0?.75:1); leaf.p[v+2]*=k; }
      const tree=(a,R,h)=>{ const c=.72+pr()*.55;
        if(pr()<leafy){ const turn=pr()<autumn, col=turn?[.12*c,.045*c,.013*c]:[.021*c,.044*c,.016*c];
          column(solid,a,R,1.5,1.1,h*.42,BRICK);
          for(let q=0;q<5;q++){ const w=pr()*6.28, d=q?.13+.12*pr():0, dy=q?.44+.32*pr():.66, k=q?.17+.08*pr():.25, p=at(a+Math.cos(w)*d*h/R/D2R,R+Math.sin(w)*d*h,h*dy); trees.push(tint(xform(leaf,M.trs(p,pr()*6,[h*k,h*k*.82,h*k])),V.mul(col,.55+dy*.8))); }
        } else { column(solid,a,R,1,1,h*.4,BRICK); for(let q=0;q<4;q++)column(trees,a,R,h*(.235-q*.046),.3,h*.37,[.015*c,.046*c,.023*c],h*(.14+q*.2)); } };
      for (let a=-62; a<=62; a+=1.55) { if (Math.abs(a)<8.5) continue; tree(a+pr()*.9, 520+pr()*46, 24+pr()*30); }
      for (let k=0;k<70;k++) { const a=-105+pr()*210; if(Math.abs(a)<10) continue; tree(a, 760+pr()*900, 34+pr()*40); }
      for (const [R,hh,col] of [[3300,hills*1.7,[.03,.042,.052]],[2350,hills,[.02,.036,.03]]]) {
        const g={p:[],n:[],u:[],c:[],i:[]}, f1=1.5+pr()*2, f2=5+pr()*4, ph=pr()*6;
        for(let j=0;j<=64;j++){ const a=-120+240*j/64, t=j/64*Math.PI*2, y=hh*(.45+.3*Math.sin(t*f1+ph)+.16*Math.sin(t*f2+ph*2)+.05*Math.sin(t*19)), b=g.p.length/3, nn=V.norm(V.add(V.norm(V.sub(P(0,0,0),at(a,R))),[0,.8,0]));
          g.p.push(...at(a,R,-60),...at(a,R+90,Math.max(12,y))); g.n.push(...nn,...nn); g.u.push(0,0,0,1); g.c.push(...col,...V.mul(col,1.25)); if(j) g.i.push(b-2,b,b-1,b-1,b,b+1); }
        solid.push(g);
      }
      const streets=10+tier*9;
      for(let k=0;k<streets;k++){ const a=-100+pr()*200, R=860+pr()*1100, h=13+pr()*(8+tier*4), w=26+pr()*26; if(Math.abs(a)<9) continue;
        { const wallc=[[.21,.2,.19],[.17,.13,.1],[.15,.17,.2],BRICK][pr()*4|0]; block(solid,a,R,w,h,24,wallc); for(const q of [-.27,.27]) if(pr()<.6) block(lit,a+q*w/R/D2R,R-12.6,w*.16,h*.3,.4,[1.05,.68,.3],h*.32); } column(solid,a,R,w*.62,0,h*.55,[.05,.045,.05],h); }
      for(let k=0;k<streets*2;k++){ const a=-105+pr()*210, R=800+pr()*1500; block(lit,a,R,4+R*.0016,3+R*.001,1,pr()<.75?[.9,.55,.22]:[.5,.65,.9],14+pr()*8); }
      this.add(r.mesh(merge(trees)), { col: [1,1,1], spec: .01, shin: 8 }, M.ident());
      // the parking lot behind left or right, cars in rows under tall lamps
      const lot=east?-1:1, paint=[[.36,.37,.39],[.05,.055,.065],[.30,.045,.035],[.05,.11,.25],[.42,.40,.35],[.10,.16,.12]];
      { const g={p:[],n:[],u:[],c:[],i:[]}; for(let j=0;j<=12;j++){ const a=lot*(20+j*4), b=g.p.length/3; g.p.push(...at(a,592,.4),...at(a,742,.4)); g.n.push(0,1,0,0,1,0); g.u.push(0,0,0,1); g.c.push(.035,.037,.043,.035,.037,.043); if(j) g.i.push(b-2,b,b-1,b-1,b,b+1); } solid.push(g); }
      for(let row=0;row<5;row++) for(let a=21;a<67;a+=1.05){ if(pr()>.5+tier*.075) continue; const R=606+row*28, c=paint[pr()*6|0]; block(solid,lot*a,R,6.6,2.7,14,c,.9); block(solid,lot*a,R+.6,5.8,2.1,7.4,[.03,.038,.05],3.5); }
      for(const a of [26,40,54]) for(const R of [634,690]){ column(solid,lot*a,R,.5,.4,34,STEEL); block(lit,lot*a,R,5,1,2.4,[1.5,1.25,.8],34); }
      if (tier<=4) { // a grass bank for lawn seats beyond the fence, blankets and families on it
        const from=tier===1?33:12+tier*5+1.5, lo=[4.5,4.5,5,5,6][tier], hi=[13,14,16,18,20][tier], shade=[.052,.115,.033];
        for(const s of [-1,1]){ const g={p:[],n:[],u:[],c:[],i:[]}, n=14;
          for(let j=0;j<=n;j++){ const a=s*(from+(45.5-from)*j/n), w=wallAt(a), edge=Math.min(1,Math.min(j,n-j)/1.6), b=g.p.length/3;
            [[w+7,.2],[w+15,lerp(1,lo+3,edge)],[w+54,lerp(2,hi,edge)],[w+82,0]].forEach(([R,h],q)=>{ const nn=V.norm(V.add(V.mul(V.norm(V.sub(P(0,0,0),at(a,R))),q===3?-.4:.35),[0,1,0])); g.p.push(...at(a,R,h)); g.n.push(...nn); g.u.push(0,0); g.c.push(...V.mul(shade,.85+.3*pr())); });
            if(j) for(let q=0;q<3;q++) g.i.push(b-4+q,b+q,b-3+q,b-3+q,b+q,b+1+q); }
          solid.push(g);
          for(let k=0;k<(46-from)*(.8+tier*.55);k++){ const a=s*(from+1.6+pr()*(42.5-from)), z=pr(), R=wallAt(a)+20+z*30, h=lerp(lo+3.3,hi-1.4,z)+.35; if(Math.abs(a)>44) continue;
            block(solid,a,R,7+pr()*3,.25,5.5,paint[pr()*6|0].map(v=>v*1.6),h);
            for(let q=0,m=1+(pr()*3|0);q<m;q++){ const a2=a+(q-(m-1)/2)*.36, top=[.5,.48,.44].map((v,i)=>pr()<.5?[.42,.07,.06][i]:pr()<.5?v:[.07,.13,.32][i]);
              solid.push(tint(xform(crown,M.trs(at(a2,R,h+1.5),0,[.72,1.25,.6])),top)); solid.push(tint(xform(crown,M.trs(at(a2,R-.2,h+3.15),0,[.42,.5,.42])),pr()<.5?[.6,.34,.2]:[.26,.13,.07])); } } }
      }
      if (tier === 1) {
        for (const a of [-19,19]) {
          block(solid,a,450,105,19,40,PALE);
          block(solid,a,450,110,3,46,[.03,.24,.26],19);
          for (let i=-2;i<=2;i++) block(lit,a+i*2.5,426,12,4,1,gold,13);
        }
      } else if (tier === 2) {
        house(-18,500,124,53,44,BRICK);
        house(-18,494,26,41,26,BRICK,53);
        column(solid,-18,494,21,0,33,STEEL,94);
        block(lit,-18,480,11,12,1,gold,73);
      } else if (tier === 3) {
        for (const a of [14,17]) for (const R of [483,506]) column(solid,a,R,1.6,1,70,STEEL);
        column(solid,15.5,495,25,25,29,PALE,68);
        column(lit,15.5,495,25.2,25.2,3,teal,84);
        column(solid,15.5,495,27,0,13,BRICK,97);
      } else if (tier === 4) {
        house(-20,530,152,51,56,BRICK);
        for (const a of [-22,-19,-16]) {
          column(solid,a,530,9,6,67,BRICK,51);
          column(lit,a,530,6.4,6.4,2,gold,116);
        }
      } else {
        // Warehouse row in Double-A, tiered hotel terraces in Triple-A.
        for (const a of [-32,-20,-10,11,21,32]) {
          const h = (tier===5 ? 57 : 84)+Math.floor(rnd()*4)*10;
          house(a,552,83,h,62,tier===5 ? BRICK : STEEL);
          block(solid,a,552,88,4,68,PALE,h);
          block(lit,a,517,86,2,1,tier===5 ? gold : teal,h);
          if (tier===6) {
            house(a,555,58,24,48,PALE,h+4);
            block(lit,a,555,61,2,50,gold,h+28);
          }
        }
      }
    } else {
    if(this.venueStyle==="october"||this.venueStyle==="final"){
      const final=this.venueStyle==="final";
      for(const a of [-41,-34,-27,27,34,41]){
        column(solid,a,539,1,1,113,STEEL);
        for(let j=0;j<5;j++)block(lit,a+j*.49,539,5,18-3*j,1,final?[1,.69,.18]:j%2?[.98,.96,.85]:[.84,.1,.07],91+j*1.5);
      }
    }
    // Faceted roofs above the corner seats. Leave the batter's eye clear.
    const roofs = {
      prairie: [[0.95,0.58,0.18], [0,4,8,4,0]],
      harbor: [[0.22,0.76,0.9], [13,5,1,5,13]],
      mill: [[0.94,0.36,0.18], [0,9,0,9,0]],
      canyon: [[1,0.49,0.25], [2,11,5,16,1]],
      ivy: [[0.36,0.79,0.41], [1,5,5,5,1]],
      bay: [[0.26,0.61,1], [0,4,9,13,16]],
      railyard: [[1,0.32,0.21], [7,7,0,7,7]],
      lakeside: [[0.34,0.87,0.82], [0,8,3,8,0]]
    };
    const [trim, roof] = roofs[this.park] || roofs.prairie;
    for (const side of [-1,1]) {
      for (let j = 0; j < roof.length; j++) {
        const a = side * (31 + j * 3), R = wallAt(a) + 75, h = 69 + roof[j];
        if (this.dipAt && this.dipAt(a) > 0.2) continue; // no roof where the seats drop away for the view
        if (j % 2 === 0) {
          const mast = at(a,R,h+21);
          rod(solid,at(a,R,h),mast,.26,PALE);
          const flag = this.add(this.m.cube, { mode:22, col: j === 2 ? PALE : trim, spec:.08 }, M.ident());
          this.pennants.push({flag, mast, a});
        }
        block(solid, a, R, 24, 2, 30, STEEL, h);
        block(lit, a, R - 15.2, 22, 1.1, 0.5, trim, h);
        rod(solid, at(a,R+10), at(a,R+10,h), 1, STEEL);
        rod(solid, at(a,R+10,h-12), at(a,R-13,h), 0.55, PALE);
      }
    }
    }
    const span = (o) => [o.from == null ? -45 : o.from, o.to == null ? 45 : o.to];
    const K = {
      water: (o) => { // a dark sheet from behind the seats to the horizon
        const [a0, a1] = span(o), g = { p: [], n: [], u: [], c: [], i: [] }, R0 = 470, R1 = 4200, n = 40;
        for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, b = g.p.length / 3; g.p.push(...at(a, R0, 1.5), ...at(a, R1, 1.5)); g.n.push(0, 1, 0, 0, 1, 0); g.u.push(0, 0, 0, 1); g.c.push(1, 1, 1, 1, 1, 1); if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1); }
        this.add(r.mesh(g), { col: [0.012, 0.035, 0.06], spec: 0.3, shin: 24, mode: 0 }, M.ident());
        for (let k = 0; k < 46; k++) { const a = lerp(a0, a1, rnd()), R = 640 + rnd() * 1500; block(lit, a, R, 16 + rnd() * 46, 0.5, 1.6, [0.2, 0.24, 0.3], 1.8); } // lights lying on the water
      },
      boats: (o) => { const [a0, a1] = span(o), n = o.count || 4;
        for (let k = 0; k < n; k++) { const a = lerp(a0, a1, (k + 0.5) / n) + (rnd() - 0.5) * 3, R = 620 + rnd() * 260, H = 58 + rnd() * 26, w = 34 + rnd() * 12;
          if (Math.abs(a) > 44) continue;
          block(solid, a, R, w, 6, 11, PALE, 2); block(solid, a, R, w * 0.4, 5, 8, [0.6, 0.6, 0.6], 8);
          const foot = at(a, R, 8), top = at(a, R, H), side = V.mul(V.norm(V.sub(at(a + 1, R), at(a, R))), w * 0.46); rod(solid, foot, top, 0.6, PALE);
          const sail = { p: [], n: [], u: [], c: [], i: [] }, nn = V.norm(V.sub(P(0, 0, 0), at(a, R))); // a mainsail and a jib, facing the park
          for (const [f, sd] of [[1, 1], [0.7, -1]]) { const b = sail.p.length / 3; sail.p.push(...V.add(at(a, R, 14), V.mul(side, 0.06 * sd)), ...V.add(at(a, R, 14), V.mul(side, sd * f)), ...V.add(at(a, R, 8 + (H - 10) * (f > 0.8 ? 1 : 0.86)), V.mul(side, 0.06 * sd))); for (let q = 0; q < 3; q++) { sail.n.push(...nn); sail.u.push(0, 0); sail.c.push(0.5, 0.49, 0.45); } sail.i.push(b, b + 1, b + 2, b, b + 2, b + 1); }
          lit.push(sail); lamps.push(V.add(top, [0, 2, 0])); } },
      cranes: (o) => { const [a0, a1] = span(o), n = o.count || 3, col = [0.42, 0.13, 0.05];
        for (let k = 0; k < n; k++) { const a = lerp(a0, a1, (k + 0.5) / n), R = o.dist || 700, H = 210;
          for (const d of [-2.2, 2.2]) for (const q of [0, 44]) rod(solid, at(a + d, R + q), at(a + d * 0.8, R + q, 130), 3, col); // four legs
          for (const h of [62, 128]) for (const q of [0, 44]) rod(solid, at(a - 2.1, R + q, h), at(a + 2.1, R + q, h), 2.4, col);
          rod(solid, at(a, R + 22, 128), at(a, R + 22, H), 2.6, col); // the mast, the long arm over the water and its stays
          rod(solid, at(a - 7, R + 22, 136), at(a + 5, R + 22, 136), 3, col); rod(solid, at(a, R + 22, H), at(a - 6.6, R + 22, 138), 1.1, STEEL); rod(solid, at(a, R + 22, H), at(a + 4.8, R + 22, 138), 1.1, STEEL);
          lamps.push(at(a, R + 22, H + 4)); } },
      lighthouse: (o) => { const a = o.at, R = o.dist;
        for (let k = 0; k < 5; k++) column(solid, a, R, 19 - k * 1.8, 17.2 - k * 1.8, 34, k % 2 ? [0.5, 0.07, 0.05] : [0.62, 0.62, 0.6], k * 34);
        column(solid, a, R, 14, 14, 3, STEEL, 170); column(lit, a, R, 7, 7, 14, [1.6, 1.3, 0.7], 173); column(solid, a, R, 10, 0.6, 12, [0.4, 0.06, 0.05], 187);
        this.lighthouse = at(a, R, 180); },
      smokestacks: (o) => { const n = o.count || 2; block(win, o.at, o.dist + 60, 250, 96, 70, [1.1, 0.8, 0.62]);
        for (let k = 0; k < n; k++) { const a = o.at + (k - (n - 1) / 2) * 7; column(solid, a, o.dist, 12, 8, 235, BRICK); column(solid, a, o.dist, 9, 9, 12, PALE, 212); lamps.push(at(a, o.dist, 240)); } },
      railBridge: (o) => { const [a0, a1] = span(o), R = Math.max(o.dist, 590), n = 12, h0 = 92, h1 = 122;
        for (let k = 0; k < n; k++) { const a = lerp(a0, a1, k / n), b = lerp(a0, a1, (k + 1) / n);
          rod(solid, at(a, R, h0), at(b, R, h0), 2.4, STEEL); rod(solid, at(a, R, h1), at(b, R, h1), 1.8, STEEL); rod(solid, at(a, R, h0), at(a, R, h1), 1.2, STEEL); rod(solid, at(a, R, k % 2 ? h0 : h1), at(b, R, k % 2 ? h1 : h0), 1.2, STEEL);
          if (k % 3 === 0) rod(solid, at(a, R), at(a, R, h0), 5, BRICK); } },
      brickRow: (o) => { const [a0, a1] = span(o); for (let a = a0; a < a1; a += 4.6) house(a + 2.3, Math.max(o.dist, 580), 42, 96 + rnd() * 44, 46, [1.25, 0.72, 0.55]); },
      warehouse: (o) => { const [a0, a1] = span(o), a = (a0 + a1) / 2, R = 590; house(a, R, (a1 - a0) * D2R * R, 128, 60, [1.2, 0.78, 0.6]); block(solid, a, R, (a1 - a0) * D2R * R + 6, 4, 66, STEEL, 128); },
      rooftopStands: (o) => { const [a0, a1] = span(o); for (let a = a0 + 3; a < a1; a += 6.2) { const h = 92 + rnd() * 16; house(a, 575, 52, h, 44, [1.15, 0.85, 0.7]);
        for (let k = 0; k < 4; k++) block(solid, a, 562 + k * 9, 46, 4 + k * 5, 8, k % 2 ? [0.1, 0.16, 0.3] : [0.16, 0.22, 0.36], h); } }, // bleachers on the roofs across the street
      mountains: () => { for (const [R, hh, col, n] of [[3600, 760, [0.035, 0.045, 0.075], 60], [2900, 470, [0.022, 0.034, 0.045], 70]]) { // two ridgelines, snow on the far one
          const g = { p: [], n: [], u: [], c: [], i: [] };
          for (let j = 0; j <= n; j++) { const a = -105 + (210 * j) / n, pk = hh * (0.5 + 0.28 * Math.sin(j * 0.9 + R) + 0.22 * Math.sin(j * 2.3 + 1) + (rnd() - 0.5) * 0.22), b = g.p.length / 3, nn = V.norm(V.sub(P(0, 0, 0), at(a, R)));
            const snow = hh > 500 ? clamp((pk - 420) / 260, 0, 1) : 0, sc = V.lerp(col, [0.3, 0.33, 0.4], snow);
            g.p.push(...at(a, R, -500), ...at(a, R, pk * 0.72), ...at(a, R + 60, pk)); for (let q = 0; q < 3; q++) { g.n.push(...nn); g.u.push(0, 0); } g.c.push(...col, ...col, ...sc);
            if (j) for (const q of [0, 1]) g.i.push(b - 3 + q, b + q, b - 2 + q, b - 2 + q, b + q, b + 1 + q, b - 3 + q, b - 2 + q, b + q, b - 2 + q, b + 1 + q, b + q); }
          lit.push(g); } },
      pines: () => { for (let k = 0; k < 90; k++) { const a = -47 + rnd() * 94, R = 560 + rnd() * 260, h = 52 + rnd() * 62, c = 0.7 + rnd() * 0.6; if (Math.abs(a) < 7) continue;
          for (let q = 0; q < 3; q++) solid.push(tint(xform(cyl(h * (0.2 - q * 0.045), 0.3, h * 0.5, 7), M.trs(at(a, R, h * (0.12 + q * 0.25)), 0, 1)), [0.02 * c, 0.055 * c, 0.03 * c])); } },
      grainElevator: (o) => { for (let k = 0; k < 5; k++) column(solid, o.at + (k - 2) * 3.1, o.dist, 16, 16, 150, [0.13, 0.12, 0.125]); block(solid, o.at, o.dist, 70, 26, 26, [0.11, 0.105, 0.115], 150); block(solid, o.at + 7, o.dist, 30, 190, 30, [0.1, 0.097, 0.11]); lamps.push(at(o.at + 7, o.dist, 194)); },
      bridge: (o) => { const [a0, a1] = span(o), R = o.dist, col = [0.34, 0.1, 0.05], T = [lerp(a0, a1, 0.25), lerp(a0, a1, 0.75)]; // a suspension bridge far across the bay, lit along its cables
        rod(solid, at(a0 - 8, R, 120), at(a1 + 8, R, 120), 9, col);
        for (const t of T) for (const d of [-0.5, 0.5]) { rod(solid, at(t + d, R), at(t + d, R, 560), 11, col); lamps.push(at(t + d, R, 570)); }
        const y = (a) => { const m = (T[0] + T[1]) / 2, w = (T[1] - T[0]) / 2; return a > T[0] && a < T[1] ? 150 + 400 * ((a - m) / w) ** 2 : Math.max(125, 550 - 430 * Math.min(1, (a <= T[0] ? T[0] - a : a - T[1]) / w)); };
        for (let k = 0; k < 44; k++) { const a = lerp(a0 - 8, a1 + 8, k / 44), b = lerp(a0 - 8, a1 + 8, (k + 1) / 44); rod(solid, at(a, R, y(a)), at(b, R, y(b)), 4, col); if (k % 2) rod(solid, at(a, R, 120), at(a, R, y(a)), 1.8, col); block(lit, a, R - 8, 9, 9, 3, [0.9, 0.75, 0.45], y(a)); } },
      pier: (o) => { const a = o.at, R = o.dist; for (let k = -4; k <= 4; k++) { rod(solid, at(a + k * 1.5, R), at(a + k * 1.5, R, 16), 2, STEEL); block(lit, a + k * 1.5, R - 14, 3, 3, 3, [1.3, 1, 0.55], 30); } block(solid, a, R, 190, 5, 24, [0.16, 0.11, 0.07], 15);
        const c = at(a, R, 92), N = 16, X = V.norm(V.sub(at(a + 1, R), at(a, R))); // and a big wheel at the end of it, lit up
        for (let k = 0; k < N; k++) { const q = (k / N) * Math.PI * 2, q2 = ((k + 1) / N) * Math.PI * 2, pt = (t, m) => V.add(c, V.add(V.mul(X, Math.cos(t) * m), [0, Math.sin(t) * m, 0])); rod(lit, pt(q, 66), pt(q2, 66), 1.3, [0.7, 0.2, 0.5]); rod(solid, c, pt(q, 66), 0.7, PALE); lit.push(tint(xform(box(6, 6, 6), M.trs(pt(q, 66), 0, 1)), [[1.2, 0.9, 0.3], [0.3, 0.8, 1.2], [1.2, 0.35, 0.35]][k % 3])); }
        for (const d of [-2.4, 2.4]) rod(solid, at(a + d, R), c, 2, PALE); },
      train: () => { // a working engine and cars on a track along the top of the left-field wall
        const deck = { p: [], n: [], u: [], c: [], i: [] };
        for (let a = -45; a <= -9; a += 1) { const b = deck.p.length / 3, h = hgtAt(a) + 0.4; deck.p.push(...at(a, wallAt(a) + 0.5, h), ...at(a, wallAt(a) + 13, h)); deck.n.push(0, 1, 0, 0, 1, 0); deck.u.push(0, 0, 0, 1); deck.c.push(...STEEL, ...STEEL); if (a > -45) deck.i.push(b - 2, b, b - 1, b - 1, b, b + 1); }
        solid.push(deck);
        const car = (g, m) => { const it = this.add(r.mesh(g), m, M.ident()); it.hidden = false; return it; }, paint = { col: [1, 1, 1], spec: 0.5, shin: 40 };
        const eng = merge([tint(xform(box(13, 4.5, 6), M.trs([-1, 5, 0], 0, 1)), [0.03, 0.035, 0.045]), tint(xform(box(6, 8, 6.4), M.trs([-6, 6, 0], 0, 1)), [0.35, 0.05, 0.04]), tint(xform(cyl(0.9, 1.5, 4.5, 10), M.trs([4.6, 7, 0], 0, 1)), [0.03, 0.03, 0.035]), tint(xform(box(17, 1.6, 6.6), M.trs([-1, 2, 0], 0, 1)), [0.35, 0.05, 0.04])]);
        const wag = (c) => merge([tint(xform(box(14, 5, 6), M.trs([0, 4.8, 0], 0, 1)), c), tint(xform(box(15, 1.2, 6.4), M.trs([0, 1.8, 0], 0, 1)), [0.05, 0.05, 0.06])]);
        this.train = { wallAt, hgtAt, cars: [car(eng, paint), car(wag([0.4, 0.2, 0.04]), paint), car(wag([0.05, 0.14, 0.3]), paint), car(wag([0.32, 0.05, 0.05]), paint)] }; },
    };
    if (!tier) for (const o of park.scenery || []) if (K[o.kind]) K[o.kind](o);
    if (solid.length) this.add(r.mesh(merge(solid)), { col: [1, 1, 1], spec: 0.15, shin: 20, emis: [0.012, 0.014, 0.02] }, M.ident());
    if (win.length) this.add(r.mesh(merge(win)), { col: [1, 1, 1], mode: 10, p: [1, 1, 1, 0], spec: 0.1 }, M.ident());
    if (lit.length) this.add(r.mesh(merge(lit)), { col: [1, 1, 1], unlit: true, spec: 0 }, M.ident());
    this.beacons = (noCity ? [] : this.cityBeacons || []).concat(lamps);
  };
  // the train on the wall: it rolls slowly toward center and back, and whistles past on a homer by running faster
  SP.runTrain = function (dt) {
    const T = this.train; if (!T) return;
    T.d = (T.d == null ? 0 : T.d) + dt * (6 + 30 * (this.excite || 0));
    const L = 150, k = T.d % (2 * L), dist = k < L ? k : 2 * L - k; // feet along the wall
    T.cars.forEach((it, i) => {
      const a = -40 + ((dist - i * 17 + 51) / T.wallAt(-25)) / D2R, R = T.wallAt(a) + 6.5, t = a * D2R;
      const R2 = T.wallAt(a + 1) + 6.5, t2 = (a + 1) * D2R, p = P(Math.sin(t) * R, Math.cos(t) * R, T.hgtAt(a) + 0.5), X = V.norm(V.sub(P(Math.sin(t2) * R2, Math.cos(t2) * R2, T.hgtAt(a + 1) + 0.5), p)), Z = V.norm(V.cross(X, [0, 1, 0]));
      it.model = M.basis(p, X, V.cross(Z, X), Z); it.nm = null;
    });
  };

  // recompute smooth normals from the triangles (after deforming a mesh)
  // faces: trust the way the triangles face. Without it normals point away from the middle, which is wrong inside a hollow
  // a light copy of a detailed shape for far-off players and for shadows: points that share a small cell become one
  function coarse(g, cell) {
    const o = G(), at = new Map(), id = [], N = g.p.length / 3, hits = [];
    for (let v = 0; v < N; v++) {
      const k = v * 3, q = Math.abs(g.n[k + 2]) > 0.5 ? (g.n[k + 2] > 0 ? 1 : 2) : 0, key = [Math.round(g.p[k] / cell[0]), Math.round(g.p[k + 1] / cell[1]), Math.round(g.p[k + 2] / cell[2]), q, Math.round(g.c[k] * 9), Math.round((g.u[v * 2] || 0) * 4)].join();
      let i = at.get(key);
      if (i == null) { at.set(key, i = hits.length); hits.push(0); o.p.push(0, 0, 0); o.n.push(0, 0, 0); o.u.push(g.u[v * 2], g.u[v * 2 + 1]); o.c.push(g.c[k], g.c[k + 1], g.c[k + 2]); }
      hits[i]++; id.push(i); for (let d = 0; d < 3; d++) { o.p[i * 3 + d] += g.p[k + d]; o.n[i * 3 + d] += g.n[k + d]; }
    }
    hits.forEach((h, i) => { const n = V.norm([o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2]]); for (let d = 0; d < 3; d++) { o.p[i * 3 + d] /= h; o.n[i * 3 + d] = n[d]; } });
    const seen = new Set();
    for (let k = 0; k < g.i.length; k += 3) { const a = id[g.i[k]], b = id[g.i[k + 1]], c = id[g.i[k + 2]]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(key)) { seen.add(key); o.i.push(a, b, c); } }
    return o;
  }
  function smoothNormals(g, faces) {
    const n = new Float32Array(g.p.length);
    for (let k = 0; k < g.i.length; k += 3) {
      const a = g.i[k] * 3, b = g.i[k + 1] * 3, c = g.i[k + 2] * 3, P = g.p;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
    }
    // weld the seam: vertices at the same spot share a normal
    const key = (o) => `${g.p[o].toFixed(4)},${g.p[o + 1].toFixed(4)},${g.p[o + 2].toFixed(4)}`, acc = {};
    for (let o = 0; o < n.length; o += 3) { const k = key(o); const s = acc[k] || (acc[k] = [0, 0, 0]); s[0] += n[o]; s[1] += n[o + 1]; s[2] += n[o + 2]; }
    for (let o = 0; o < n.length; o += 3) { const s = acc[key(o)], l = Math.hypot(s[0], s[1], s[2]) || 1, d = [g.p[o], g.p[o + 1], g.p[o + 2]];
      let x = s[0] / l, y = s[1] / l, z = s[2] / l; if (!faces && x * d[0] + y * d[1] + z * d[2] < 0) { x = -x; y = -y; z = -z; } g.n[o] = x; g.n[o + 1] = y; g.n[o + 2] = z; }
    return g;
  }
  // the helmet's ear flap: the shell itself carried down over the ear. It starts on the helmet's own rim (same radius, same
  // frame), so there is no seam or gap, and has an inner face and a rounded lower edge
  function flapGeo() {
    const p = [], c = [], i = [], uv = [], NU = 26, NV = 10, T = 0.035;
    for (let face = 0; face < 2; face++) for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) {
      const t = (u / NU) * 2 - 1, k = v / NV, a = Math.PI / 2 + 0.1 + t * 0.78; // round the head, centred just behind the side
      const drop = 0.5 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 1 / 1.9), y = -0.04 - k * (drop + 0.04);
      const r = (y > -0.12 ? 0.4885 + (y + 0.12) * 0.059 : lerp(0.4885, 0.468, k * k)) - (face ? T * (1 - sstep(0.86, 1, k)) : 0);
      p.push(Math.sin(a) * r, y, Math.cos(a) * r); c.push(1, 1, 1); uv.push(u / NU, k);
    }
    const row = NU + 1, n = row * (NV + 1);
    for (let face = 0; face < 2; face++) for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) {
      const q = face * n + v * row + u; if (face) i.push(q, q + 1, q + row, q + 1, q + row + 1, q + row); else i.push(q, q + row, q + 1, q + 1, q + row, q + row + 1);
    }
    return smoothNormals({ p, c, i, u: uv, n: new Array(p.length).fill(0) }, true);
  }
  // a skin over a row of cross-sections: at(i, k) gives a point, i along (0..1), k around (0..1). Closed at both ends
  function loft(rows, around, at, col, u) {
    const g = G();
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= around; k++) { const q = at(i / rows, (k % around) / around); g.p.push(q[0], q[1], q[2]); g.n.push(0, 0, 0); g.u.push(u ?? k / around, u == null ? i / rows : 0.5); g.c.push(col[0], col[1], col[2]); }
    const W = around + 1; let vol = 0;
    for (let i = 0; i < rows; i++) for (let k = 0; k < around; k++) { const q = i * W + k; g.i.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
    const P = (n) => [g.p[n * 3], g.p[n * 3 + 1], g.p[n * 3 + 2]];
    for (let k = 0; k < g.i.length; k += 3) vol += V.dot(P(g.i[k]), V.cross(P(g.i[k + 1]), P(g.i[k + 2])));
    if (vol < 0) for (let k = 0; k < g.i.length; k += 3) { const t = g.i[k + 1]; g.i[k + 1] = g.i[k + 2]; g.i[k + 2] = t; } // always facing out
    return smoothNormals(g, true);
  }
  const curve = (xs, ys) => (x) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; const t = clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1), h = xs[i + 1] - xs[i];
    const m = (j) => (j <= 0 || j >= xs.length - 1 ? 0 : (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1])), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m(i + 1); };
  // a cleat along +y (toe forward), z up: a leather upper on a moulded sole, a padded collar, tongue, laces, a side panel and
  // metal spikes. Colours come from a strip of four swatches: leather, trim, sole, laces (see shoeTex)
  const SW = { up: 0.125, trim: 0.375, sole: 0.625, lace: 0.875 };
  function shoeGeo() {
    const X = [-1, -0.93, -0.75, -0.45, -0.15, 0.15, 0.45, 0.72, 0.9, 1];
    const wide = curve(X, [0.3, 0.62, 0.74, 0.72, 0.7, 0.8, 0.92, 0.88, 0.62, 0.2]), tall = curve(X, [0.8, 1.14, 1.3, 1.32, 1.24, 0.98, 0.68, 0.46, 0.28, 0.02]);
    const lift = (y) => 0.2 * sm((y - 0.55) / 0.45), floor = (y) => -0.36 + lift(y), yOf = (t) => -Math.cos(t * Math.PI); // the toe turns up a little
    const ringed = (w0, lo, hi, sq) => (t, k) => { // a cross-section: flat underneath, rounded over the top
      const y = yOf(t), a = k * TAU, ca = Math.cos(a), sa = Math.sin(a), pw = (v, e) => Math.sign(v) * Math.abs(v) ** e, b = lo(y), h = hi(y), end = Math.min(1, Math.sin(t * Math.PI) * 6);
      return [pw(ca, sq) * wide(y) * w0 * (sa > 0 ? 1 - 0.3 * sa * sa * sm((0.35 - y) / 0.6) : 1) * end, y * (w0 > 1 ? 1.03 : 1), b + (h - b) * (0.5 + 0.5 * pw(sa, sq))];
    };
    const parts = [loft(28, 28, ringed(1, (y) => floor(y) + 0.08, tall, 0.72), [1, 1, 1], SW.up)];
    parts.push(loft(24, 24, ringed(1.07, floor, (y) => floor(y) + 0.27, 0.4), [1, 1, 1], SW.sole));
    // over the upper: a point on its skin, d proud of it. v: -1 one side of the sole, 0 the top, 1 the other
    const on = (y, v, d) => { const a = Math.PI / 2 - v * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), pw = (q) => Math.sign(q) * Math.abs(q) ** 0.72, b = floor(y) + 0.08, w = wide(y) * (1 - 0.3 * Math.max(0, sa) ** 2 * sm((0.35 - y) / 0.6)); return [pw(ca) * w * (1 + d), y, b + (tall(y) - b) * (0.5 + 0.5 * pw(sa)) + d * 0.5 * Math.max(0, sa)]; };
    const sheet = (nu, nv, f, c, u) => { const g = G(); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = f(i / nu, j / nv); g.p.push(...q); g.n.push(0, 0, 0); g.u.push(u, 0.5); g.c.push(...c); }
      const W = nv + 1; let out = 0; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * W + j; g.i.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
      const P = (n) => [g.p[n * 3], g.p[n * 3 + 1], g.p[n * 3 + 2]];
      for (let k = 0; k < g.i.length; k += 3) { const A = P(g.i[k]), n = V.cross(V.sub(P(g.i[k + 1]), A), V.sub(P(g.i[k + 2]), A)); out += n[0] * A[0] + n[2] * (A[2] - 0.2); }
      if (out < 0) for (let k = 0; k < g.i.length; k += 3) { const t = g.i[k + 1]; g.i[k + 1] = g.i[k + 2]; g.i[k + 2] = t; }
      return smoothNormals(g, true); };
    for (const s of [-1, 1]) {
      parts.push(sheet(10, 6, (a, b) => on(-0.28 + a * 0.36 + b * 0.16, s * (0.86 - b * 0.42), 0.035), [1, 1, 1], SW.trim)); // side panel
      parts.push(sheet(6, 8, (a, b) => on(-0.93 + a * 0.3, s * (0.12 + b * 0.8), 0.03), [0.8, 0.8, 0.8], SW.trim)); // heel tab
    }
    // Recessed-looking ventilation slots between the tongue and toe welt.
    for(const y of [.48,.55]) for(const v of [-.3,-.1,.1,.3])
      parts.push(sheet(1,2,(a,b)=>on(y+a*.026,v+(b-.5)*.085,.018),[.18,.18,.18],SW.up));
    // A separate double welt hugs the toe box.
    for (const y of [.624,.653]) parts.push(sheet(1,12,(a,b)=>on(y+a*.012,(b*2-1)*.85,.028),[.9,.9,.9],SW.trim));
    parts.push(sheet(8, 12, (a, b) => on(0.68 + a * 0.24, (b * 2 - 1) * 0.92, 0.025), [0.72, 0.72, 0.72], SW.up)); // toe cap
    parts.push(sheet(10, 6, (a, b) => on(-0.2 + a * 0.62, (b * 2 - 1) * 0.2, 0.02), [0.6, 0.6, 0.6], SW.up)); // tongue
    for (let i = 0; i < 5; i++) { const y = -0.13 + i * 0.125; for (const s of [-1, 1]) { // crossed laces
      const pts = []; for (let k = 0; k <= 4; k++) pts.push(on(y + s * (k / 4 - 0.5) * 0.12, (k / 4 * 2 - 1) * 0.27, 0.05)); const g = tubeG(pts, 0.042, [1, 1, 1], 6); g.u.fill(SW.lace); parts.push(g); } }
    const col = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; col.push([0.56 * Math.cos(a), -0.4 + 0.3 * Math.sin(a), 1.24 + 0.03 * Math.cos(2 * a)]); }
    { const g = tubeG(col, 0.13, [0.7, 0.7, 0.72], 8); g.u.fill(SW.up); parts.push(g); } // the padded collar round the ankle
    for (const [y, xs] of [[-0.78, [-0.4, 0.4]], [-0.5, [-0.45, 0.45]], [0.3, [-0.6, 0.6]], [0.55, [-0.66, 0, 0.66]], [0.78, [-0.45, 0.45]]]) for (const x of xs) {
      const g = tint(xform(box(0.2, 0.05, 0.22), M.trs([x, y, floor(y) - 0.1], 0, 1)), [0.55, 0.55, 0.58]); for (let k = 0; k < g.u.length; k += 2) { g.u[k] = SW.sole; g.u[k + 1] = 0.5; } parts.push(g); }
    return xform(merge(parts), M.trs([0, 0, -0.19], 0, 1)); // the spikes go into the dirt, so the sole sits on it
  }
  function shoeTex(cols) { const c = canvas(64, 8), x = c.getContext("2d"); cols.forEach((v, i) => { x.fillStyle = `rgb(${v.map((q) => Math.round(clamp(q, 0, 1) * 255)).join(",")})`; x.fillRect(i * 16, 0, 16, 8); }); return c; }
  // a fielder's glove along +y: wide, flat, with four finger lobes at the top and a thumb
  // ---- built-up gear: helpers ----
  const tubeG = (pts, r, col, seg) => { const parts = [];
    for (let i = 0; i + 1 < pts.length; i++) parts.push(xform(cyl(1, 1, 1, seg || 8), segment(pts[i], pts[i + 1], r)));
    for (const q of pts) parts.push(xform(sphere(1, 8, 6), M.basis(q, [r, 0, 0], [0, r, 0], [0, 0, r])));
    return tint(merge(parts), col); };
  // a leather stall: a flattened capsule from base to tip (x/y plane at height z0), curling toward the pocket (-z)
  const stallG = (b, t, w, d, curl, col, z0, seg) => {
    const g = lathe([[0.001, 0], [0.75, 0.04], [1, 0.16], [1, 0.74], [0.9, 0.88], [0.62, 0.97], [0.001, 1]], seg || 20, { sz: d / w });
    for (let k = 0; k < g.p.length; k += 3) g.p[k + 2] -= (curl / w) * g.p[k + 1] * g.p[k + 1];
    const Y = [t[0] - b[0], t[1] - b[1], 0], L = Math.hypot(Y[0], Y[1]), X = [Y[1] / L, -Y[0] / L, 0];
    return tint(xform(g, M.basis([b[0], b[1], z0 || 0], V.mul(X, w), Y, [0, 0, w])), col);
  };
  function gloveTex() { // leather grain with stitch rows down the sides of every stall (vertex colours carry the colour)
    const N = 512, c = canvas(N, N), x = c.getContext("2d"), img = x.createImageData(N, N), d = img.data;
    const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = px / N, v = 1 - py / N, side = Math.min(Math.abs(u - 0.02), Math.abs(u - 0.48), Math.abs(u - 0.52), Math.abs(u - 0.98));
      let k = 0.8 + 0.1 * hash(px >> 1, py >> 1) + 0.05 * Math.sin(px * 0.21 + Math.sin(py * 0.13) * 4) * Math.sin(py * 0.17);
      if (side < 0.006 && Math.floor(v * 70) % 2 === 0) k = 1;           // stitching
      else if (side < 0.016) k *= 0.82;                                   // the welt beside it
      const o = (py * N + px) * 4; d[o] = d[o + 1] = d[o + 2] = Math.round(255 * clamp(k, 0, 1)); d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0); return c;
  }
  // a fielder's glove, built like the real thing. Feet; x across (thumb at +x), y to the fingertips, +z is the back of the hand
  function mittGeo() {
    const LEA = [0.2, 0.085, 0.032], DK = [0.12, 0.05, 0.018], LACE = [0.44, 0.29, 0.15], PAD = [0.16, 0.068, 0.025], parts = [];
    // palm and back: a flattened body with a shallow pocket
    const body = sphere(1, 40, 30);
    for (let k = 0; k < body.p.length; k += 3) {
      let x = body.p[k], y = body.p[k + 1], z = body.p[k + 2];
      if (z < 0) z *= 1 - 1.05 * Math.exp(-(x * x + y * y) / 0.5);               // the pocket
      if (y > 0.5 && z > 0) z += 0.12 * Math.exp(-((y - 0.75) ** 2) / 0.03);    // knuckle hump on the back
      body.p[k] = x * 0.28 - 0.03; body.p[k + 1] = y * 0.34 - 0.15; body.p[k + 2] = z * (z > 0 ? 0.125 : 0.1);
    }
    parts.push(tint(smoothNormals(body, true), LEA));
    // Continuous padded leather beneath the finger stalls.
    parts.push(tint(xform(sphere(1,24,16),M.basis([-.038,.21,.003],
      [.295,0,0],[0,.384,0],[0,0,.049])),DK));
    // four finger stalls, fanned, and the thumb
    const fingers = [[[0.135, 0.04], [0.18, 0.64], 0.07], [[0.025, 0.06], [0.045, 0.7], 0.075], [[-0.085, 0.04], [-0.11, 0.67], 0.075], [[-0.195, 0.0], [-0.255, 0.58], 0.08]];
    for (const [b, t, w] of fingers) parts.push(stallG(b, t, w, 0.042, 0.08, LEA, .035, 26));
    parts.push(stallG([0.18, -0.24], [0.43, 0.3], 0.078, 0.056, 0.1, LEA));
    // the web: a solid leather panel between thumb and first finger, with H-straps across it
    parts.push(stallG([0.29, -0.05], [0.33, 0.6], 0.085, 0.012, 0.05, DK, -0.015, 16));
    parts.push(stallG([0.25, 0.04], [0.275, 0.6], 0.022, 0.016, 0.05, LEA, -0.005, 10));
    parts.push(stallG([0.35, 0.0], [0.38, 0.45], 0.022, 0.016, 0.05, LEA, -0.005, 10));
    parts.push(stallG([0.24, 0.33], [0.39, 0.3], 0.022, 0.016, 0, LEA, -0.003, 10));
    // padded heel roll and wrist strap with a plain patch; the padded ring for the index finger on the back
    parts.push(tint(xform(cyl(1, 1, 1, 14, true), segment([-0.18, -0.425, -0.012], [0.12, -0.43, -0.012], 0.046)), PAD));
    parts.push(stallG([-0.22, -0.31], [0.15, -0.33], 0.06, 0.016, 0, DK, 0.08, 12));
    parts.push(tint(xform(sphere(1, 16, 10), M.basis([-0.03, -0.335, 0.104], [0.065, 0, 0], [0, 0.034, 0], [0, 0, 0.01])), [0.26, 0.13, 0.055]));
    const ring = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU; ring.push([0.13 + 0.05 * Math.cos(a), 0.06 + 0.06 * Math.sin(a), 0.1]); }
    parts.push(tubeG(ring, 0.016, PAD, 6));
    parts.push(tint(xform(sphere(1, 12, 8), M.basis([0.13, 0.06, 0.1], [0.04, 0, 0], [0, 0.05, 0], [0, 0, 0.008])), [0.03, 0.013, 0.005]));
    // rawhide laces: over the fingertips, crossing between the stalls, through the web, around the heel and thumb
    // lace knots binding each pair of neighbouring stalls just below the tips
    for (let i = 0; i + 1 < fingers.length; i++) {
      const A = fingers[i], B = fingers[i + 1];
      for (const t of [0.8, 0.93]) {
        const pa = [A[0][0] + (A[1][0] - A[0][0]) * t, A[0][1] + (A[1][1] - A[0][1]) * t], pb = [B[0][0] + (B[1][0] - B[0][0]) * t, B[0][1] + (B[1][1] - B[0][1]) * t];
        const mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2;
        parts.push(tubeG([[mx + 0.03, my, -0.035], [mx, my + 0.012, 0.045], [mx - 0.03, my, -0.035]], 0.0085, LACE, 6));
      }
    }
    // lace over the top of the web, thumb tip to first finger
    parts.push(tubeG([[0.2, 0.62, 0], [0.27, 0.61, -0.02], [0.36, 0.5, -0.03], [0.43, 0.32, 0]], 0.009, LACE, 6));
    // lacing wrapped snugly around the heel roll
    for (let i = 0; i < 10; i++) {
      const x0 = -0.172 + i * 0.029, cy = -0.4275, arc = [];
      for (let j = 0; j <= 8; j++) { const th = -Math.PI * 0.62 + (Math.PI * 1.24 * j) / 8; arc.push([x0 + 0.02 * (j / 8), cy - 0.05 * Math.cos(th), 0.05 * Math.sin(th) - 0.012]); }
      parts.push(tubeG(arc, 0.0065, LACE, 5));
    }
    return cup(merge(parts), 1.05, 0.34);
  }
  // the wrist opening of any glove, along the forearm from y 0: a padded lip, a strap with its tab, flaring into the heel
  function gloveCuffGeo() {
    const wall = tint(lathe([[0.6, 0.1], [0.68, 0.02], [0.82, 0], [0.94, 0.05], [0.97, 0.14], [0.9, 0.21], [0.95, 0.3], [1.06, 0.6], [1.06, 0.8], [0.8, 0.95], [0.3, 1]], 28), [0.2, 0.085, 0.032]);
    const strap = tint(lathe([[0.95, 0.3], [1.05, 0.33], [1.12, 0.52], [1.04, 0.56]], 28), [0.12, 0.05, 0.018]);
    const piping = tint(lathe([[1.083,.44],[1.117,.455],[1.103,.47]],28),[.42,.213,.09]);
    return merge([wall, strap, piping]);
  }
  // Close a flat glove round the ball: the thumb and little-finger sides and the fingertips curl toward the pocket (-z)
  function cup(g, across, along) {
    for (let k = 0; k < g.p.length; k += 3) {
      const x = g.p[k] - 0.03, y = Math.max(0, g.p[k + 1] + 0.05), hx = -2 * across * x, hy = -2 * along * y;
      g.p[k + 2] -= across * x * x + along * y * y;
      const nx = g.n[k] - hx * g.n[k + 2], ny = g.n[k + 1] - hy * g.n[k + 2], nz = g.n[k + 2], l = Math.hypot(nx, ny, nz) || 1;
      g.n[k] = nx / l; g.n[k + 1] = ny / l; g.n[k + 2] = nz / l;
    }
    return g;
  }
  // a catcher's mitt: round, heavily padded rim, a deep pocket, a short laced web. Same axes as the glove
  function catcherMittGeo() {
    const LEA = [0.15, 0.06, 0.022], LACE = [0.44, 0.29, 0.15], parts = [];
    const body = sphere(1, 44, 32);
    for (let k = 0; k < body.p.length; k += 3) {
      let x = body.p[k], y = body.p[k + 1], z = body.p[k + 2];
      if (z < 0) z *= 1 - 0.8 * Math.exp(-(x * x + y * y) / 0.45);
      body.p[k] = x * 0.4; body.p[k + 1] = y * 0.42; body.p[k + 2] = z * 0.14;
    }
    parts.push(tint(smoothNormals(body, true), LEA));
    const rim = []; for (let i = 0; i <= 40; i++) { const a = -0.5 + (i / 40) * (TAU - 1.3); rim.push([0.37 * Math.cos(a + Math.PI / 2), 0.39 * Math.sin(a + Math.PI / 2), -0.04]); }
    parts.push(tubeG(rim, 0.075, LEA, 12));
    for (let i = 0; i < 26; i++) { const a = -0.5 + ((i + 0.5) / 26) * (TAU - 1.3) + Math.PI / 2, cx = 0.37 * Math.cos(a), cy = 0.39 * Math.sin(a), arc = [];
      for (let j = 0; j <= 6; j++) { const th = -Math.PI * 0.6 + (Math.PI * 1.2 * j) / 6, r = 0.08; arc.push([cx + r * Math.cos(a) * Math.cos(th), cy + r * Math.sin(a) * Math.cos(th), -0.04 + r * Math.sin(th)]); }
      parts.push(tubeG(arc, 0.007, LACE, 5)); }
    parts.push(stallG([0.18, 0.18], [0.3, 0.42], 0.07, 0.014, 0.03, [0.1, 0.04, 0.015], -0.06, 14));
    for (let i = 0; i < 4; i++) parts.push(tubeG([[0.16 + i * 0.03, 0.2 + i * 0.06, -0.07], [0.28 + i * 0.02, 0.18 + i * 0.06, -0.07]], 0.007, LACE, 5));
    return cup(merge(parts), 0.55, 0.3);
  }
  // the same shape for the other hand: x flipped, triangles reversed so lighting stays right
  function mirrorG(g) {
    const o = { p: g.p.slice(), n: g.n.slice(), u: g.u.slice(), c: g.c.slice(), i: g.i.slice() };
    for (let k = 0; k < o.p.length; k += 3) { o.p[k] = -o.p[k]; o.n[k] = -o.n[k]; }
    for (let k = 0; k < o.i.length; k += 3) { const t = o.i[k + 1]; o.i[k + 1] = o.i[k + 2]; o.i[k + 2] = t; }
    return o;
  }
  // catcher's / umpire's mask: a curved steel cage over leather pads. Feet, +z forward, origin at the face
  function maskGeo() {
    const BAR = [0.05, 0.05, 0.055], PADC = [0.09, 0.055, 0.03], parts = [], zc = (x) => 0.05 - 2.9 * x * x;
    for (const y of [0.17, 0.03, -0.11, -0.25]) { const pts = []; for (let i = 0; i <= 12; i++) { const x = -0.27 + (0.54 * i) / 12; pts.push([x, y, zc(x)]); } parts.push(tubeG(pts, 0.013, BAR, 8)); }
    for (const x of [-0.08, 0.08]) parts.push(tubeG([[x, 0.19, zc(x)], [x, -0.36, zc(x) - 0.02]], 0.013, BAR, 8));
    parts.push(tubeG([[0, -0.11, 0.05], [0, -0.38, 0.02]], 0.013, BAR, 8));
    const rim = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, x = 0.28 * Math.cos(a), y = -0.08 + 0.29 * Math.sin(a); rim.push([x, y, zc(x) - 0.03]); } parts.push(tubeG(rim, 0.016, BAR, 8));
    parts.push(tint(xform(sphere(1, 20, 12), M.basis([0, 0.2, -0.05], [0.26, 0, 0], [0, 0.06, 0], [0, 0, 0.05])), PADC)); // forehead pad
    for (const k of [-1, 1]) parts.push(tint(xform(sphere(1, 16, 12), M.basis([0.235 * k, -0.08, -0.13], [0.035, 0, 0], [0, 0.13, 0], [0, 0, 0.06])), PADC)); // cheek pads
    parts.push(tint(xform(sphere(1, 16, 10), M.basis([0, -0.35, -0.06], [0.16, 0, 0], [0, 0.05, 0], [0, 0, 0.05])), PADC)); // chin pad
    parts.push(tint(xform(sphere(1, 16, 10), M.basis([0, -0.47, 0.0], [0.09, 0, 0], [0, 0.08, 0], [0, 0, 0.015])), BAR)); // throat guard
    return merge(parts);
  }
  // a chest protector that follows the shirt under it: rows of padded blocks, a bound edge, a neck scoop and shoulder wings.
  // Feet, from the base of the spine: x across, y up the back, +z forward
  function chestGeo() {
    const g = G(), NU = 48, NV = 56, W = NU + 1;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const e = (i / NU) * 2 - 1, ae = Math.abs(e), v = j / NV;
      const lo = 0.15 + 0.1 * ae ** 3, hi = 0.8 + 0.115 * sstep(0.22, 0.6, ae) - 0.07 * sstep(0.86, 1, ae), t = lerp(lo, hi, v); // up the torso, 0 the belt to 1 the neck
      const a = e * (0.86 + 0.34 * sstep(0.25, 0.62, t)), dep = (0.32 + 0.07 * bump(t, 0.58, 0.22) - 0.097 * sstep(0.86, 1, t)) * 1.14, wid = (0.47 + 0.04 * sstep(0.2, 0.55, t) + 0.13 * sstep(0.5, 0.8, t) - 0.055 * sstep(0.8, 0.93, t) - 0.1 * sstep(0.9, 1, t)) * 1.21;
      const edge = Math.min(1 - ae, Math.min(v, 1 - v) * 1.3), rows = Math.abs(((v * 6.5) % 1) - 0.5) * 2, cols = Math.min(Math.abs(ae - 0.36), Math.abs(ae - 0.02) + 0.03 + (v > 0.7 ? 1 : 0));
      const groove = Math.max(sstep(0.8, 0.98, rows), 1 - sstep(0.012, 0.05, cols)) * sstep(0.1, 0.16, edge), bound = 1 - sstep(0.055, 0.085, edge);
      const out = 0.03 + 0.085 * Math.sqrt(clamp(edge / 0.13, 0, 1)) - 0.035 * groove + 0.012 * bound;
      const ca = Math.cos(a), sa = Math.sin(a), n = Math.pow(Math.abs(ca) ** 2.35 + Math.abs(sa) ** 2.35, -1 / 2.35);
      g.p.push(sa * (wid * n + out), -0.02 + t * 2.0, ca * (dep * n + out) + 0.03 * bump(t, 0.6, 0.15) - 0.02 * bump(t, 0.85, 0.1)); g.n.push(0, 0, 0); g.u.push(i / NU, v);
      const c = bound > 0.5 ? 0.38 : 1 - 0.55 * groove; g.c.push(c, c, c);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = j * W + i; g.i.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
    return smoothNormals(g, true);
  }
  // a shin guard, in feet from the knee: +y down to the ankle, +z out in front. Knee cups, a ridged shell and a flap over the laces
  function shinGeo() {
    const parts = [], NU = 26, NV = 34, W = NU + 1;
    const add = (f, cf) => { const g = G(); for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const e = (i / NU) * 2 - 1, v = j / NV; g.p.push(...f(e, v)); g.n.push(0, 0, 0); g.u.push(i / NU, v); const c = cf(e, v); g.c.push(c, c, c); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = j * W + i; g.i.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); } parts.push(smoothNormals(g, true)); };
    const rim = (e, v) => Math.min(1 - Math.abs(e), Math.min(v, 1 - v) * 1.6);
    add((e, v) => { const y = 0.24 + v * 1.12, a = e * (1.5 - 0.25 * v), r = 0.335 - 0.09 * sstep(0.35, 0.95, v), ridge = 0.03 * bump(Math.abs(e), 0.3, 0.06) + 0.035 * bump(e, 0, 0.09), d = r + 0.03 * Math.sqrt(clamp(rim(e, v) / 0.1, 0, 1)) + ridge; return [Math.sin(a) * d * 0.95, y, Math.cos(a) * d]; },
      (e, v) => (rim(e, v) < 0.07 ? 0.4 : Math.abs(((v * 5) % 1) - 0.5) > 0.45 ? 0.6 : 1));
    for (const [b0, b1, r] of [[-0.8, 0.14, 0.365], [-0.08, 0.8, 0.345]]) // two cups hinged over the knee, following it round as it bends
      add((e, v) => { const b = lerp(b1, b0, v), a = e * 1.12 * Math.sqrt(Math.sqrt(1 - 0.93 * Math.abs(v * 2 - 1) ** 3)), d = r + 0.03 * Math.sqrt(clamp(rim(e, v) / 0.12, 0, 1)); return [Math.sin(a) * d * Math.cos(b * 0.6), -Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d - 0.06]; }, (e, v) => (rim(e, v) < 0.1 ? 0.4 : 0.92));
    add((e, v) => { const a = e * (1.0 - 0.2 * v), d = 0.25 + 0.03 * Math.sqrt(clamp(rim(e, v) / 0.12, 0, 1)); return [Math.sin(a) * d, 1.3 + v * 0.2, Math.cos(a) * d + v * v * 0.2]; }, (e, v) => (rim(e, v) < 0.1 ? 0.4 : 0.85)); // the flap over the instep
    for (const y of [0.42, 0.78, 1.14]) { const pts = [], r = 0.3 - 0.1 * sstep(0.6, 1.2, y); for (let i = 0; i <= 12; i++) { const a = Math.PI * 0.45 + (i / 12) * Math.PI * 1.1; pts.push([Math.sin(a) * r, y, Math.cos(a) * (r + 0.02) - 0.02]); } parts.push(tubeG(pts, 0.026, [0.25, 0.25, 0.25], 6)); } // straps round the calf
    return merge(parts);
  }
  // a gloved hand: a flattened mitten with a thumb bump, along +y
  function handGeo(gloved, open) { // open: fingers out and a little fanned, for a wave
    // a fist built from parts, in feet: y from the wrist to the knuckles, x across (thumb at +x), palm side +z.
    // Then squeezed into the hand segment's own units (0.15 ft across, 0.36 ft along) so it lands round in the world.
    // the hand itself: narrow at the wrist, widest across the knuckles, a ridge to each finger over the back, the heel of the thumb in the palm
    const FX = [0.075, 0.0255, -0.0245, -0.071], parts = [loft(20, 32, (v, k) => {
      const a = k * TAU, ca = Math.cos(a), sa = Math.sin(a), y = 0.045 + 0.205 * v, end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.84) / 0.16), 2))) * Math.sqrt(Math.min(1, v / 0.06 + 0.3));
      const w = (0.056 + 0.046 * sstep(0.05, 0.75, v)) * (0.25 + 0.75 * end), th = (0.042 + 0.006 * bump(v, 0.3, 0.3)) * (0.2 + 0.8 * end), e = 2 / 2.7;
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), e) * w + 0.004 * v, back = sa < 0; let z = Math.sign(sa) * Math.pow(Math.abs(sa), e) * th;
      if (back) { let r = 0; for (const fx of FX) r += bump(x, fx * (0.55 + 0.45 * v), 0.013); z -= 0.006 * r * sstep(0.25, 0.9, v) * -sa + 0.007 * bump(v, 0.88, 0.09) * r * -sa; }
      else z += 0.02 * bump(x, 0.055, 0.035) * bump(v, 0.3, 0.28) * sa + 0.01 * bump(x, -0.05, 0.03) * bump(v, 0.35, 0.3) * sa;
      return [x, y, z];
    }, [1, 0.985, 0.975])];
    // fingers: smooth curves through the knuckles (not straight pieces), thinning toward rounded tips
    const fingerG = (cp, r0, r1, col) => {
      const pts = [], N = cp.length - 1, cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) { const t = q / 4, A = cp[Math.max(0, i - 1)], B = cp[i], C = cp[i + 1], D = cp[Math.min(N, i + 2)]; pts.push([0, 1, 2].map((j) => cr(A[j], B[j], C[j], D[j], t))); }
      pts.push(cp[N]);
      // one continuous skin swept along the curve, closed with half-domes at both ends
      const g = G(), SEG = 14, n = pts.length;
      const T = pts.map((q, i) => V.norm(V.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])));
      let U = V.norm(V.cross(T[0], Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
      let tone = 1; const ringAt = (q, t, u, r, y0) => { const w = V.cross(t, u), base = g.p.length / 3;
        for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2, d = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
          const pp = V.add(q, V.mul(d, r * (Math.abs(d[0]) > 0.7 ? 0.97 : 1))), nn = V.norm(V.add(V.mul(d, Math.sqrt(Math.max(0, 1 - y0 * y0))), V.mul(t, y0)));
          g.p.push(pp[0], pp[1], pp[2]); g.n.push(nn[0], nn[1], nn[2]); g.u.push(k / SEG, 0); const sh = tone * (1 - 0.5 * Math.pow(Math.abs(nn[0]), 3)); g.c.push(col[0] * sh, col[1] * sh, col[2] * sh); }
        return base; };
      const rings = [];
      const bend = (i) => bump(i / (n - 1), 0.36, 0.1) + bump(i / (n - 1), 0.72, 0.09), rad = (i) => (r0 + (r1 - r0) * (i / (n - 1))) * (1 + 0.09 * bend(i)); // it swells a little at each joint
      // start cap
      for (let c = 4; c >= 1; c--) { const th = (c / 4) * (Math.PI / 2), r = rad(0); rings.push(ringAt(V.sub(pts[0], V.mul(T[0], Math.sin(th) * r)), T[0], U, Math.cos(th) * r + 1e-4, -Math.sin(th))); }
      for (let i = 0; i < n; i++) {
        if (i) { U = V.norm(V.sub(U, V.mul(T[i], V.dot(U, T[i])))); } // carry the frame along without twisting
        tone = 1 - 0.16 * bump(i / (n - 1), 0.36, 0.035) - 0.16 * bump(i / (n - 1), 0.72, 0.035); rings.push(ringAt(pts[i], T[i], U, rad(i), 0)); tone = 1;
      }
      for (let c = 1; c <= 4; c++) { const th = (c / 4) * (Math.PI / 2), r = rad(n - 1); rings.push(ringAt(V.add(pts[n - 1], V.mul(T[n - 1], Math.sin(th) * r)), T[n - 1], U, Math.cos(th) * r + 1e-4, Math.sin(th))); }
      for (let rr = 0; rr + 1 < rings.length; rr++) for (let k = 0; k < SEG; k++) { const a = rings[rr] + k, b = rings[rr + 1] + k; g.i.push(a, a + 1, b, a + 1, b + 1, b); }
      return g;
    };
    // the wrist: narrows into the sleeve, so there is no gap or open end where the arm stops
    parts.push(tint(xform(sphere(1, 18, 14), M.basis([0.001, 0.035, 0], [0.057, 0, 0], [0, 0.1, 0], [0, 0, 0.044])), [0.99, 0.975, 0.965]));
    if (gloved) { // a batting glove: a strap round the wrist with its tab, and padded panels over the knuckles
      parts.push(tint(xform(cyl(1, 1, 1, 18), M.basis([0, 0.018, 0.0], [0.068, 0, 0], [0, 0.056, 0], [0, 0, 0.055])), [0.42, 0.42, 0.44]));
      parts.push(tint(xform(box(1, 1, 1), M.basis([-0.012, 0.042, -0.058], [0.06, 0, 0], [0, 0.04, 0], [0, 0, 0.012])), [0.75, 0.75, 0.76]));
      // Twin welt on the closure, fixed to the hand mesh even on released follow-throughs.
      for (const y of [.031,.052]) parts.push(tint(xform(box(1,1,1), M.basis([-.012,y,-.065],[.052,0,0],[0,.004,0],[0,0,.003])),[.36,.37,.42]));
      for (const x of [-0.066, -0.022, 0.022, 0.066]) parts.push(tint(xform(sphere(1, 10, 8), M.basis([x, 0.165, -0.047], [0.017, 0, 0], [0, 0.043, 0], [0, 0, 0.012])), [0.72, 0.72, 0.74]));
    }
    [[0.075, 0.0262, 1], [0.0255, 0.0272, 1.08], [-0.0245, 0.0262, 1], [-0.0705, 0.0228, 0.84]].forEach(([xc, r, L], index) => {
      if (open === true || index < open) { // tip: the end of the finger, falling just forward of the palm
        const tip = [xc * 1.42, 0.232 + 0.172 * L, 0.02];
        parts.push(fingerG([[xc * 0.98, 0.2, -0.008], [xc * 1.08, 0.255, -0.008], [xc * 1.24, 0.232 + 0.09 * L, 0.002], tip], r * 1.02, r * 0.76, [1, 0.975, 0.965]));
        if (!gloved) parts.push(tint(xform(sphere(1, 10, 8), M.basis([tip[0], tip[1] - 0.002, tip[2] - r * 0.68], [r * 0.52, 0, 0], [0, 0.0145, 0], [0, 0, 0.005])), [1.12, 1.06, 1.04]));
        return;
      }
      parts.push(fingerG([[xc * 0.98, 0.205, -0.02], [xc, 0.247 + 0.012 * L, -0.012], [xc, 0.262 + 0.03 * L, 0.036], [xc * 0.97, 0.226 + 0.03 * L, 0.086], [xc * 0.93, 0.17, 0.077]], r * 1.06, r * 0.82, [1, 0.975, 0.965]));
      if (!gloved) parts.push(tint(xform(sphere(1, 10, 8), M.basis([xc * 0.935, 0.183, 0.077 + r * 0.72], [r * 0.52, 0, 0], [0, 0.0125, 0], [0, 0, 0.005])), [1.12, 1.06, 1.04])); // nails
    });
    if (open === true) parts.push(fingerG([[0.05, 0.075, 0.014], [0.1, 0.125, 0.024], [0.138, 0.175, 0.026], [0.158, 0.226, 0.022]], 0.036, 0.0245, [1, 0.98, 0.97]));
    else parts.push(fingerG([[0.052, 0.07, 0.022], [0.098, 0.115, 0.05], [0.1, 0.165, 0.088], [0.048, 0.192, 0.112]], 0.036, 0.0265, [1, 0.98, 0.97])); // thumb over the fingers
    const g = merge(parts), S = [1 / 0.15, 1 / 0.36, 1 / 0.15];
    for (let k = 0; k < g.p.length; k += 3) {
      for (let j = 0; j < 3; j++) { g.p[k + j] *= S[j]; g.n[k + j] /= S[j]; }
      const l = Math.hypot(g.n[k], g.n[k + 1], g.n[k + 2]) || 1; g.n[k] /= l; g.n[k + 1] /= l; g.n[k + 2] /= l;
    }
    return g;
  }




  /* ---------- sculpted bodies ----------
     Each body part is one smooth surface swept along the skeleton every frame (no capsules or ball joints):
     a centre line that bends smoothly through the joint, and an oval cross-section whose size, shape and
     offset change along it (glutes, quads, the calf's bulge, a tapering forearm). */
  const TAU = Math.PI * 2;
  function Surf(grids) { // grids: [[rings, around], ...] packed into one mesh
    this.grids = grids.map(([R, S]) => ({ R, S }));
    let nv = 0; for (const g of this.grids) { g.o = nv; nv += g.R * (S1(g)); }
    function S1(g) { return g.S + 1; }
    this.nv = nv; this.p = new Float32Array(nv * 3); this.n = new Float32Array(nv * 3); this.c = new Float32Array(nv * 3).fill(1);
    this.d = new Float32Array(nv * 3); // outward radial direction, to orient normals
    this.u = new Float32Array(nv * 2); this.idx = [];
    // Secondary grids occupy the next UV tile so the shirt shader can distinguish sleeves.
    this.grids.forEach((g, tile) => {
      for (let i = 0; i < g.R; i++) for (let j = 0; j <= g.S; j++) { const k = g.o + i * (g.S + 1) + j; this.u[k * 2] = j / g.S + tile * 2; this.u[k * 2 + 1] = i / (g.R - 1); }
      for (let i = 0; i < g.R - 1; i++) for (let j = 0; j < g.S; j++) { const a = g.o + i * (g.S + 1) + j, b = a + g.S + 1; this.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    });
  }
  // path through points with each inner corner rounded (k: fraction of the shorter side used for the bend)
  function bentPath(pts, k) {
    const segs = []; let L = 0;
    for (let i = 1; i < pts.length; i++) { const l = V.len(V.sub(pts[i], pts[i - 1])); segs.push(l); L += l; }
    return (t) => {
      let d = t * L, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
      const a = pts[i], b = pts[i + 1], u = segs[i] ? d / segs[i] : 0;
      // round the joint at b (end of this segment) or at a (start)
      if (i < segs.length - 1) { const r = Math.min(segs[i], segs[i + 1]) * k; const e = segs[i] - d; if (e < r) { const q = 0.5 - (e / r) * 0.5; return bez(V.lerp(b, a, r / segs[i]), b, V.lerp(b, pts[i + 2], r / segs[i + 1]), q); } }
      if (i > 0) { const r = Math.min(segs[i - 1], segs[i]) * k; if (d < r) { const q = 0.5 + (d / r) * 0.5; return bez(V.lerp(a, pts[i - 1], r / segs[i - 1]), a, V.lerp(a, b, r / segs[i]), q); } }
      return V.lerp(a, b, u);
    };
  }
  function bez(a, b, c, t) { const s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1], s * s * a[2] + 2 * s * t * b[2] + t * t * c[2]]; }
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bump = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
  // fill grid g: path(t)->centre, refAt(t)->a direction across the limb, sec(t)->[rN, rB, offN, offB, squareness, ao]
  const ab = (a, c, w) => { const d = ((a - c + Math.PI * 3) % TAU) - Math.PI; return Math.exp(-(d * d) / (w * w)); }; // a bump around the section at angle c
  // fixed: the cross-section shape and muscles never change with the pose, so they're worked out once and reused
  Surf.prototype.sweep = function (gi, path, refAt, sec, wob, aoF, fixed, lin) {
    // fixed: true keeps the whole shape, "ao" only the creases. lin: a shape that grows evenly with one number (a knee bending): kept straight and bent, then mixed
    const g = this.grids[gi], P = this.p, D = this.d, C = this.c;
    if (lin && g.key !== lin.key) { g.key = lin.key; g.kc = g.ac = null; }
    const keepK = fixed === true || lin, cached = fixed && g.ac && (!keepK || g.kc), nk = g.R * (g.S + 1), amt = lin ? lin.at : 0;
    const kc = keepK ? (g.kc = g.kc || new Float32Array(nk)) : null, ac = fixed ? (g.ac = g.ac || new Float32Array(nk)) : null;
    const kd = lin ? (g.kd = g.kd || new Float32Array(nk)) : null, ad = lin ? (g.ad = g.ad || new Float32Array(nk)) : null;
    for (let i = 0; i < g.R; i++) {
      const t = i / (g.R - 1), c = path(t), c2 = path(Math.min(1, t + 0.01)), c1 = path(Math.max(0, t - 0.01));
      const T = V.norm(V.sub(c2, c1)); let ref = refAt(t);
      let N = V.sub(ref, V.mul(T, V.dot(ref, T))); const nl = V.len(N); N = nl > 1e-4 ? V.mul(N, 1 / nl) : V.norm(V.cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      if (!g.cc) g.cc = new Float32Array(g.R * 3); g.cc[i * 3] = c[0]; g.cc[i * 3 + 1] = c[1]; g.cc[i * 3 + 2] = c[2];
      const B = V.cross(T, N), q = sec(t), pw = q[4] || 2, ao = q[5] == null ? 1 : q[5];
      for (let j = 0; j <= g.S; j++) {
        const a = (j / g.S) * TAU, ca = Math.cos(a), sa = Math.sin(a), ci = i * (g.S + 1) + j;
        let k, aw;
        if (cached && keepK) { k = kc[ci]; aw = ac[ci]; if (lin) { k += kd[ci] * amt; aw += ad[ci] * amt; } }
        else if (lin) {
          lin.set(0); const k0 = 1 + wob(t, a), a0 = aoF(t, a); lin.set(1); const k1 = 1 + wob(t, a), a1 = aoF(t, a);
          kc[ci] = k0; ac[ci] = a0; kd[ci] = k1 - k0; ad[ci] = a1 - a0; k = k0 + kd[ci] * amt; aw = a0 + ad[ci] * amt;
        }
        else {
          k = pw === 2 ? 1 : Math.pow(Math.pow(Math.abs(ca), pw) + Math.pow(Math.abs(sa), pw), -1 / pw); // squarer sections for the chest
          if (wob) k *= 1 + wob(t, a);
          aw = cached ? ac[ci] : aoF ? aoF(t, a) : 1;
          if (fixed) { if (kc) kc[ci] = k; ac[ci] = aw; }
        }
        const x = ca * q[0] * k + (q[2] || 0), y = sa * q[1] * k + (q[3] || 0);
        const o = (g.o + i * (g.S + 1) + j) * 3;
        P[o] = c[0] + N[0] * x + B[0] * y; P[o + 1] = c[1] + N[1] * x + B[1] * y; P[o + 2] = c[2] + N[2] * x + B[2] * y;
        D[o] = N[0] * ca + B[0] * sa; D[o + 1] = N[1] * ca + B[1] * sa; D[o + 2] = N[2] * ca + B[2] * sa;
        C[o] = C[o + 1] = C[o + 2] = ao * aw;
      }
    }
  };
  Surf.prototype.normals = function () {
    const P = this.p, Nn = this.n, D = this.d;
    for (const g of this.grids) {
      const W = g.S + 1;
      for (let i = 0; i < g.R; i++) {
        const ip = (g.o + Math.min(g.R - 1, i + 1) * W) * 3, im = (g.o + Math.max(0, i - 1) * W) * 3, row = (g.o + i * W) * 3;
        for (let j = 0; j <= g.S; j++) {
        const jp = j === g.S ? 1 : j + 1, jm = j === 0 ? g.S - 1 : j - 1;
        const a = row + jp * 3, b = row + jm * 3, c = ip + j * 3, d = im + j * 3, o = row + j * 3;
        // All vertices at a closed sleeve tip share its outward normal.
        if (i === 0 && g.poleNormal) { Nn.set(g.poleNormal,o); continue; }
        const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2];
        const vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        let l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) { nx = D[o]; ny = D[o + 1]; nz = D[o + 2]; l = 1; }
        if (nx * D[o] + ny * D[o + 1] + nz * D[o + 2] < 0) l = -l;
        Nn[o] = nx / l; Nn[o + 1] = ny / l; Nn[o + 2] = nz / l;
      } }
    }
  };

  // Melt parts together: prims are rounded cones [a, b, ra, rb, the grid it shapes]. Every weighted vertex is cast outward from
  // the middle of its own ring until it meets the one softly blended skin all the prims share, so the seat and thighs read
  // as a single surface, with nothing poking through and no gaps between them.
  Surf.prototype.melt = function (prims, K, steps, weight) {
    const P = this.p, D = this.d, C = this.c, w = this.mw = this.mw || new Float32Array(this.nv), G = this.mg = this.mg || new Float32Array(this.nv * 3);
    const pr = prims.map(([a, b, ra, rb, own]) => { const d = V.sub(b, a); return [a[0], a[1], a[2], d[0], d[1], d[2], 1 / Math.max(1e-6, V.dot(d, d)), ra, rb - ra, own || 0]; });
    let gx = 0, gy = 0, gz = 0, share = 0;
    const at = (x, y, z, gi) => { // distance to the shared skin, its slope, and how much of it belongs to this grid
      let sum = 0, mine = 0; gx = gy = gz = 0;
      for (const q of pr) {
        const px = x - q[0], py = y - q[1], pz = z - q[2], h = Math.min(1, Math.max(0, (px * q[3] + py * q[4] + pz * q[5]) * q[6]));
        const ex = px - q[3] * h, ey = py - q[4] * h, ez = pz - q[5] * h, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6;
        const e = Math.exp(-(l - q[7] - q[8] * h) / K), el = e / l; sum += e; if (q[9] === gi) mine += e; gx += ex * el; gy += ey * el; gz += ez * el;
      }
      const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-6; gx /= gl; gy /= gl; gz /= gl; share = mine / sum;
      return -K * Math.log(sum);
    };
    // The hips (grid 0) close underneath as a bowl: below the waist their rays fan down from one point to straight under.
    const B = this.grids[0], i0 = Math.round(BOWL * (B.R - 1)) * 3, dn = V.norm(V.sub([B.cc[(B.R - 1) * 3], B.cc[(B.R - 1) * 3 + 1], B.cc[(B.R - 1) * 3 + 2]], [B.cc[0], B.cc[1], B.cc[2]]));
    const cold = !this.len, stopAt = [0.02, 0.15, 0.15], len = this.len = this.len || new Float32Array(this.nv); // how far each ray went last time: the next frame starts there
    this.grids.forEach((g, gi) => {
      const stop = stopAt[gi];
      for (let i = 0; i < g.R; i++) {
        const t = i / (g.R - 1), wt = weight(gi, t), bowl = !gi && i * 3 > i0, q = bowl ? i0 : i * 3, cx = g.cc[q], cy = g.cc[q + 1], cz = g.cc[q + 2];
        const ph = bowl ? ((i - i0 / 3) / (g.R - 1 - i0 / 3)) * Math.PI / 2 : 0, co = Math.cos(ph), si = Math.sin(ph);
        for (let j = 0; j <= g.S; j++) {
          const v = g.o + i * (g.S + 1) + j, o = v * 3; w[v] = wt; if (!wt) continue;
          const rx = D[o] * co + dn[0] * si, ry = D[o + 1] * co + dn[1] * si, rz = D[o + 2] * co + dn[2] * si;
          let r = cold ? 0 : len[v], x, y, z, d = 0;
          for (let k = 0, n = cold ? 10 : steps; k < n; k++) {
            x = cx + rx * r; y = cy + ry * r; z = cz + rz * r; d = at(x, y, z, gi);
            if (Math.abs(d) < 0.003 || (d < 0 && share < stop)) break; // on the skin, or well into a neighbour that covers it from here
            r = clamp(r - d, 0, 0.8);
          }
          len[v] = d < 0 && share < stop ? r * 0.9 : r;
          { const m = (Math.abs(d) < 0.06 ? d : 0) + (gi ? 0 : 0.012); x -= gx * m; y -= gy * m; z -= gz * m; } // the seat sits a hair inside the legs, so the stripe down a leg is never broken up where they share a surface
          P[o] += (x - P[o]) * wt; P[o + 1] += (y - P[o + 1]) * wt; P[o + 2] += (z - P[o + 2]) * wt;
          G[o] = gx; G[o + 1] = gy; G[o + 2] = gz;
          C[o] += (1 - C[o]) * wt; C[o + 1] = C[o + 2] = C[o];
        }
      }
    });
  };
  const BOWL = 0.5;
  Surf.prototype.meltNormals = function () {
    const N = this.n, G = this.mg, w = this.mw;
    for (let v = 0; v < this.nv; v++) { const t = w[v]; if (!t) continue; const o = v * 3;
      const x = N[o] + (G[o] - N[o]) * t, y = N[o + 1] + (G[o + 1] - N[o + 1]) * t, z = N[o + 2] + (G[o + 2] - N[o + 2]) * t, l = Math.hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
  };

  // Soften the crease where two parts meet: near the other part, a vertex leans toward its slope and lifts a touch,
  // so both sides of the seam share one direction. near(x,y,z,out) -> distance to the other part, its slope in out.
  Surf.prototype.seam = function (gi, t0, t1, K, near) {
    const g = this.grids[gi], P = this.p, N = this.n, q = [0, 0, 0], i0 = Math.floor(t0 * (g.R - 1)), i1 = Math.ceil(t1 * (g.R - 1));
    for (let i = i0; i <= i1; i++) for (let j = 0; j <= g.S; j++) {
      const o = (g.o + i * (g.S + 1) + j) * 3, d = near(P[o], P[o + 1], P[o + 2], q); if (d > K * 5) continue;
      const e = Math.exp(-Math.max(-K * 3, d) / K), x = N[o] + q[0] * e, y = N[o + 1] + q[1] * e, z = N[o + 2] + q[2] * e, l = Math.hypot(x, y, z); if (l < 1e-4) continue;
      const m = (K * Math.log(1 + Math.min(1, e))) / l;
      N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; P[o] += x * m; P[o + 1] += y * m; P[o + 2] += z * m;
    }
  };
  const coneDist = (list) => (x, y, z, out) => { // nearest of some rounded cones [a, b, ra, rb]
    let best = 1e9;
    for (const [a, b, ra, rb] of list) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
      const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1), ex = px - dx * h, ey = py - dy * h, ez = pz - dz * h, l = Math.hypot(ex, ey, ez) || 1e-6, d = l - ra - (rb - ra) * h;
      if (d < best) { best = d; out[0] = ex / l; out[1] = ey / l; out[2] = ez / l; }
    }
    return best;
  };

  /* ---------- people ---------- */
  function Person(st, look, o) {
    o = o || {};
    this.st = st; this.mirror = false; this.pos = [0, 0, 0]; this.yaw = 0; this.role = o.role || "field";
    const m = st.m, mat = (x) => Object.assign({ col: [1, 1, 1], spec: 0.12, shin: 20 }, x);
    const sh = o.shadow !== false;
    const jersey = mat({ col: look.jersey, mode: 12, tex: look.shirt, p: [22, look.pin ? 0.85 : 0, 0, 0],
      p2: look.under.concat(-1), spec: 0.05 }); // the last number: where round the sleeve the patch sits (see sculpt), -1 for none
    const pants = mat({ col: look.pants, spec: 0.06, mode: 18, p: [look.pin ? 0.6 : 0, this.role === "ump" || look.pin ? 0 : 0.9, 0.75, 0.5], p2: look.under.concat(0.25) }); // pinstripes to match the shirt, or piping down the side
    const under = mat({ col: look.under, spec: 0.1, p: [0, 0, 0, 0.7] });
    const skin = mat({ col: look.skin, spec: 0.18, shin: 26, surf: 2 });
    const sock = mat({ col: look.socks, spec: 0.05, p: [0, 0, 0, 0.85] });
    const pale = look.cleats[0] + look.cleats[1] + look.cleats[2] > 1.2, ump = this.role === "ump", shoes = [look.cleats, ump ? look.cleats : pale ? look.under : [0.62, 0.62, 0.6], ump ? look.cleats : pale ? [0.3, 0.3, 0.32] : [0.66, 0.65, 0.62], pale ? [0.8, 0.8, 0.78] : [0.3, 0.3, 0.32]], shoeKey = JSON.stringify(shoes);
    st.shoeTex = st.shoeTex || {};
    st.shoeTex[shoeKey] = st.shoeTex[shoeKey] || st.r.texture(shoeTex(shoes));
    const cleat = mat({ mode:23, tex: st.shoeTex[shoeKey], spec: 0.22, shin: 34 });
    const lid = mat({ mode: look.helmet ? 13 : 14, col: look.lid, spec: look.helmet ? (look.lidSpec ?? 0.7) : 0.035, shin: look.helmet ? look.lidShin || 90 : 12 });
    const belt = mat({ col: [0.035, 0.035, 0.042], spec: 0.08, shin: 12, mode: 17, p2: look.pants.concat(1) });
    st.gloveTex = st.gloveTex || st.r.texture(gloveTex(), true);
    const glove = mat({ col: [1, 1, 1], tex: st.gloveTex, mode: 21, spec: .105, shin: 19 });
    const add = (k, mesh, mt, s) => { const it = st.add(mesh, mt, null, sh && s !== false); this[k] = it; return it; };
    // sculpted surfaces: hips and pant legs, socks, jersey torso and sleeves, arms
    const lo = this.role === "field" ? 0.6 : 1, R = (n) => Math.max(6, Math.round(n * lo));
    const surf = (k, grids, mt) => { const sf = st.takeSurf(grids.map(([a, b]) => [R(a), R(b)])); const it = st.add(sf.mesh, mt, M.ident(), sh); it.surf = sf; this[k] = it; return it; };
    surf("pantsS", [[24, 30], [40, 28], [40, 28]], Object.assign({}, pants, { surf: 1 }));
    surf("sockS", [[24, 24], [24, 24]], Object.assign({}, sock, { surf: 1 }));
    surf("jerseyS", [[40, 44], [20, 32], [20, 32]], Object.assign({}, jersey, { surf: 1 }));
    surf("armS", [[42, 24], [42, 24]], Object.assign({}, look.bareArms ? skin : under, { surf: look.bareArms ? 2 : 1 }, look.sleeve ? { col: look.sleeve, spec: 0.22, shin: 34 } : null));
    surf("beltS", [[6, 32]], Object.assign({}, belt, { surf: 1 }));
    const flesh = Object.assign({}, skin, { surf: 3, spec: 0.035 }); // lit like the face, so there is no line where they meet
    add("neck", m.neck, flesh);
    if (o.face) {
      const v = look.face ?? Math.round((look.faceWidth ?? 0.288) * 1000) % 7, fk = JSON.stringify([look.skin, look.hair, look.whiskers, !!look.eyeBlack, look.sticker ?? "", v]);
      st.faceTex = st.faceTex || {};
      st.faceTex[fk] = st.faceTex[fk] || st.r.texture(paintFace({ skin: look.skin, hair: look.hair, whiskers: look.whiskers, eyeBlack: look.eyeBlack, sticker: look.sticker, v }), true);
      this.faceAlt = look.sticker == null ? null : [st.faceTex[fk], st.faceTex[fk + "m"] = st.faceTex[fk + "m"] || st.r.texture(paintFace({ skin: look.skin, hair: look.hair, whiskers: look.whiskers, sticker: look.sticker, flip: true, v }), true)];
      add("head", m.head, mat({ tex: st.faceTex[fk], surf: 3, spec: 0.035, shin: 24, p2: [0, 0, look.skin[0] < 0.3 ? 0 : v % 4, 0] }));
    } else add("head", m.head, Object.assign({}, skin, { spec: 0.06, shin: 10, emis: [0.04, 0.02, 0.015] }));
    add("lid", look.helmet ? m.helmet : m.cap, lid); add("brim", m.bill, lid);
    if (look.helmet && this.role !== "catcher") add("flap", m.flap, lid);
    for (const s of ["L", "R"]) {
      add("foot" + s, m.shoe, cleat); add("hand" + s, look.batGlove ? m.handB : m.hand, look.batGlove ? mat({ col: look.batGlove, spec: 0.13, shin: 18, surf: 1, p: [0, 0, 0, 1] }) : skin);
    }
    if (o.face) {
      st.hairTex = st.hairTex || st.r.texture(hairMask(), true);
      add("hair", m.hair, mat({ col: look.hair || [0.03, 0.02, 0.015], tex: st.hairTex, alphaTest: 0.5, spec: 0.05, shin: 12, surf: 4, p2: [...look.skin, 0] }), false); // no shadow: the clear part of the shell must not darken the face
      for (const sd of ["L", "R"]) {
        add("ear" + sd, m.ear, flesh, false);
      }
    }
    if (look.mitt) { add("mitt", this.role === "pitcher" ? m.mittM : this.role === "catcher" ? m.cmitt : m.mitt, glove); add("gcuff", m.gcuff, glove); this.handL.hidden = true; } // the glove hand is inside the glove
    if (this.role === "catcher") for (const s of ["L", "R"]) add("shin" + s, m.shin, mat({ col: look.chest, spec: 0.3, shin: 30, mode: 19, p2: look.under.concat(1) }));
    if (look.guard) { add("shinL", m.shin, mat({ col: look.guard, spec: 0.3, shin: 30, mode: 19, p2: look.under.concat(1) })); add("elbowPad", m.tube, mat({ col: look.guard, spec: 0.3, shin: 30 })); } // a hitter's front leg and front elbow
    if (look.mask) add("mask", m.maskG, mat({ col: [1, 1, 1], spec: 0.6, shin: 50 }));
    if (look.chest) add("chestPad", m.chestG, mat({ col: look.chest, spec: 0.12, shin: 16 }));
    if (look.bat) add("bat", m.bat, mat({ mode: 15, col: look.bat, spec: look.batSpec || 0.7, shin: 70 }));
    if (look.capTex && this.role !== "catcher") add("capMark", look.helmet ? m.helmetMark : m.capMark, mat({ tex: look.capTex, alphaTest: 0.35, spec: 0.1 }), false);
    this.look = look;
  }
  // points over a fielder's glove (feet, its own axes): heel, palm, each fingertip, web and thumb, following its cupped shape
  const MITT_AT = [[-0.22, -0.44], [0.16, -0.44], [-0.26, -0.15], [0.02, -0.15], [0.24, -0.1], [-0.27, 0.2], [0, 0.2], [0.3, 0.2], [0.42, 0.28], [-0.26, 0.56], [-0.11, 0.66], [0.05, 0.69], [0.2, 0.62], [0.34, 0.56]].flatMap(([x, y]) => { const z = -1.05 * (x - 0.03) ** 2 - 0.34 * Math.max(0, y + 0.05) ** 2; return y < 0.4 ? [[x, y, z + 0.05], [x, y, z - 0.03]] : [[x, y, z]]; }).concat([[0.45, 0.27, -0.32], [0.43, 0.13, -0.24]]);
  const PP = Person.prototype;
  PP.place = function (pos, yaw, mirror) {
    if (this.pos && (V.len(V.sub(pos, this.pos)) > 4 || this.mirror !== !!mirror)) this.bend = this.bent = null; // a cut, not a move
    this.pos = pos; this.yaw = yaw; this.mirror = !!mirror;
    if (this.faceAlt) this.head.mat.tex = this.faceAlt[mirror ? 1 : 0]; }; // the number on the eye black reads the right way round for a lefty too
  PP.hide = function (h) { for (const k in this) if (this[k]?.mesh) this[k].hidden = h || (k === "handL" && !!this.mitt); };
  PP.W = function (p) { const q = this.mirror ? [-p[0], p[1], p[2]] : p; return V.add(this.pos, V.rotY(q, this.yaw)); };
  PP.Wd = function (d) { const q = this.mirror ? [-d[0], d[1], d[2]] : d; return V.rotY(q, this.yaw); };
  PP.local = function (w) { const q = V.rotY(V.sub(w, this.pos), -this.yaw); return this.mirror ? [-q[0], q[1], q[2]] : q; };
  // Which way an elbow or knee points has two good answers for some hand positions, and the pick can flip between frames. When it does,
  // keep the angle it had and swing it round over a few frames; in every other frame the joint is exactly where it was asked to be.
  PP.settle = function (key, a, b, j, clear) {
    const ax = V.norm(V.sub(b, a)), c = V.add(a, V.mul(ax, V.dot(V.sub(j, a), ax))), r = V.sub(j, c), h = V.len(r), now = this.st.time;
    if (h < 0.03) return j;
    const m = this.bend || (this.bend = {}), dir = V.mul(r, 1 / h), last = m[key], dt = last ? now - last.t : 0;
    const swung = (o) => V.add(c, V.add(V.mul(dir, h * Math.cos(o)), V.mul(V.cross(ax, dir), h * Math.sin(o))));
    const shut = (o) => { let n = 0; for (let i = 1; i < 12; i++) if (!clear(swung(o * i / 12))) n++; return n * Math.abs(o) / 12; }; // how much of the way round his body blocks
    let off = 0;
    if (last && dt === 0) off = last.off;
    else if (last && dt > 0 && dt < 0.12) {
      let p = V.sub(last.dir, V.mul(ax, V.dot(last.dir, ax))); const pl = V.len(p); off = last.off; off -= clamp(off * (1 - Math.exp(-dt * 13)), -13 * dt, 13 * dt);
      if (pl > 0.25) { p = V.mul(p, 1 / pl); const turn = Math.atan2(V.dot(V.cross(dir, p), ax), V.dot(dir, p)); if (Math.abs(turn) > 0.06 + 11 * dt) {
        off += turn; if (off > Math.PI) off -= TAU; else if (off < -Math.PI) off += TAU;
        if (clear) { const other = off - Math.sign(off) * TAU, way = shut(off); if (way && 2.5 * shut(other) + Math.abs(other) < 2.5 * way + Math.abs(off)) off = other; } // not through his own chest: round the other side
      } }
      if (Math.abs(off) < 0.004) off = 0;
    }
    let at = off ? swung(off) : j;
    if (off && clear) while (off && !clear(at)) { off = Math.abs(off) > 0.12 ? off - Math.sign(off) * 0.12 : 0; at = off ? swung(off) : j; }
    m[key] = { t: now, dir, off };
    return at;
  };
  // How far the pose he is in now sits from the one he is about to take, measured on the ground he stands on, so the
  // next move can start from the body's real position and shed the difference while it is already under way.
  PP.carry = function (Q) {
    const o = this.held; if (!o || this.st.time - o.t > 0.12) return null;
    const flip = o.mirror !== this.mirror, s0 = o.mirror ? -1 : 1, s1 = this.mirror ? -1 : 1;
    const at = (p) => this.local(V.add(o.pos, V.rotY(o.mirror ? [-p[0], p[1], p[2]] : p, o.yaw)));
    const turn = (a) => { let d = (s0 * a + o.yaw - this.yaw) * s1; return d; }, near = (d) => { while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
    const q = o.q, L = flip ? "R" : "L", R = flip ? "L" : "R", h = { L: o.hL, R: o.hR };
    const d3 = (a, b) => V.sub(at(a), b);
    return { pelvis: d3(q.pelvis, Q.pelvis), footL: d3(q["foot" + L], Q.footL), footR: d3(q["foot" + R], Q.footR), gHand: d3(h[L], Q.gHand), tHand: d3(h[R], Q.tHand),
      hipYaw: near(turn(q.hipYaw) - Q.hipYaw), chestYaw: near(turn(q.chestYaw) - Q.chestYaw), fyL: near(turn(q["fy" + L] || 0) - (Q.fyL || 0)), fyR: near(turn(q["fy" + R] || 0) - (Q.fyR || 0)),
      lean: q.lean - Q.lean, tilt: s0 * s1 * (q.tilt || 0) - (Q.tilt || 0), head: s0 * s1 * (q.head || 0) - (Q.head || 0), nod: (q.nod || 0) - (Q.nod || 0), kneeOut: (q.kneeOut || 0.3) - (Q.kneeOut || 0.3) };
  };
  // Hands carried across the body travel round the front of the chest and apart, not straight through it.
  const shed = (Q, off, k) => {
    const q = Object.assign({}, Q); for (const n in off) q[n] = Array.isArray(off[n]) ? V.add(q[n], V.mul(off[n], k)) : (q[n] || 0) + off[n] * k;
    const mid = 4 * k * (1 - k), fwd = V.rotY([0, 0, 1], q.chestYaw), out = V.rotY([1, 0, 0], q.chestYaw);
    for (const [n, s] of [["gHand", 1], ["tHand", -1]]) if (off[n]) q[n] = V.add(q[n], V.add(V.mul(fwd, 0.8 * mid * Math.min(1, V.len(off[n]) / 1.5)), V.mul(out, s * 0.7 * mid * Math.min(1, V.len(off[n]) / 1.5))));
    return q;
  };
  PP.pose = function (Q, bat) {
    const asked = Q;
    // shorter legs: drop the hips so the knees bend more, and leave the hands where the poses put them so a swing still meets the ball
    Q = Object.assign({}, Q, { pelvis: [Q.pelvis[0], Q.pelvis[1] - 0.22, Q.pelvis[2]] });
    const W = (p) => this.W(p), Wd = (d) => this.Wd(d);
    const up = [0, 1, 0];
    const hf = V.rotY([0, 0, 1], Q.hipYaw), hl = V.rotY([1, 0, 0], Q.hipYaw);
    // chest frame
    const f0 = V.rotY([0, 0, 1], Q.chestYaw), l0 = V.rotY([1, 0, 0], Q.chestYaw);
    let u = V.norm(V.add(V.mul(up, Math.cos(Q.lean)), V.mul(f0, Math.sin(Q.lean))));
    const f = V.norm(V.sub(V.mul(f0, Math.cos(Q.lean)), V.mul(up, Math.sin(Q.lean))));
    u = V.norm(V.add(V.mul(u, Math.cos(Q.tilt || 0)), V.mul(l0, Math.sin(Q.tilt || 0))));
    const l = V.norm(V.cross(u, f));
    const lift = Math.max(-7, Math.min(6, (Number(this.look.inches) || 73)-73)) * .016;
    const shoulder = this.look.build === "lean" ? .755 : this.look.build === "stocky" ? .85 : .8;
    // a shoulder rolls forward and in when its arm reaches across the chest, so the upper arm passes in front of it
    const roll = (sh, hd, side) => {
      const r = V.sub(hd, sh), k = clamp((-0.55 - V.dot(r, l) * side) / 0.9, 0, 1);
      return k > 0 ? V.add(sh, V.add(V.mul(f, 0.45 * k), V.add(V.mul(l, -0.12 * k * side), V.mul(u, 0.06 * k)))) : sh;
    };
    // The bat goes where the swing puts it, so the body fits itself to the hands: it steps back off a grip that would be inside
    // the chest and goes with one that is out past the end of an arm. Arms never stretch, and the bat never moves off its path.
    let pel = Q.pelvis;
    if (bat && !bat.free) for (let n = 0; n < (Q.firm ? 9 : 5); n++) {
      // The front leg pushes back against the ground through contact: the hips go up and away from the pitcher until it is
      // nearly straight, as far as the arms allow. The hands and the bat stay exactly where the swing put them.
      if (Q.firm) { const h = V.add(pel, V.add(V.mul(hl, 0.42), [0, -0.14, 0])), L = V.len(V.sub(V.add(Q.footL, [0, 0.3, 0]), h)), e = lerp(L, 3.125, Q.firm) - L; if (e > 0) pel = V.add(pel, [-0.62 * e, 0.8 * e, 0]); }
      const at = V.add(pel, [0, 0.12 + lift, 0]), g = bat.grip, top = V.add(at, V.sub(V.mul(u, 1.66), V.mul(f, 0.04)));
      let move = [0, 0, 0];
      for (const [hd, side] of [[g, 1], [V.add(g, V.mul(bat.dir, 0.243)), -1]]) {
        const d = V.sub(hd, roll(V.add(top, V.mul(l, shoulder * side)), hd, side)), L = V.len(d);
        if (L > 1.93) { const e = V.mul(d, (L - 1.93) / L); if (V.dot(e, e) > V.dot(move, move)) move = e; }
        const r = V.sub(hd, at), x = V.dot(r, l), y = V.dot(r, u), z = V.dot(r, f);
        const need = y > -0.12 && y < 1.93 ? (0.6 * Math.sqrt(Math.max(0, 1 - (x / 0.93) ** 2)) - z) * sm((1 - Math.abs(x)) / 0.2) : 0;
        if (need > 0 && z > -0.3) pel = V.sub(pel, V.mul(f, need * 0.8));
      }
      pel = V.add(pel, move);
    }
    const spine = V.add(pel, [0, 0.12 + lift, 0]);
    let shL = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, shoulder), V.mul(f, 0.04)));
    let shR = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, -shoulder), V.mul(f, 0.04)));
    const neck = V.add(spine, V.mul(u, 1.88));
    // Keep the gaze level as the shoulders rotate through a delivery or swing.
    const hy = Q.head || 0;
    const upright = V.norm(V.lerp(u, up, this.role === "batter" ? 0.72 : 0.48));
    const gaze = V.add(V.mul(f, Math.cos(hy)), V.mul(l, Math.sin(hy)));
    const headUp = Q.nod ? V.norm(V.add(upright, V.mul(gaze, Q.nod))) : upright;
    const hl2 = V.norm(V.cross(headUp, gaze)), hfwd = V.cross(hl2, headUp);
    const head = V.add(V.add(neck, V.mul(u, 0.47)), V.mul(hfwd, 0.05));
    const hipL = V.add(pel, V.add(V.mul(hl, 0.42), [0, -0.14, 0])), hipR = V.add(pel, V.add(V.mul(hl, -0.42), [0, -0.14, 0]));
    const ankL = V.add(Q.footL, [0, 0.3, 0]), ankR = V.add(Q.footR, [0, 0.3, 0]);
    // Keep cubic interpolation from pulling a planted cleat below the dirt.
    ankL[1]=Math.max(.3+(Q.floorL||0),ankL[1]); ankR[1]=Math.max(.3+(Q.floorR||0),ankR[1]);
    let kpL = V.add(hipL, V.add(V.mul(V.rotY([0, 0, 1], (Q.fyL || 0) * 0.5 + Q.hipYaw * 0.5), 3), V.mul(hl, Q.kneeOut || 0.3)));
    let kpR = V.add(hipR, V.add(V.mul(V.rotY([0, 0, 1], (Q.fyR || 0) * 0.5 + Q.hipYaw * 0.5), 3), V.mul(hl, -(Q.kneeOut || 0.3))));
    if (Q.tuck) { kpL = V.lerp(kpL, V.add(hipL, [0.4, 3, 0.4]), Q.tuck); kpR = V.lerp(kpR, V.add(hipR, [-3, 0.5, 0.9]), Q.tuck); }
    if (Q.kneel) { // that knee on the dirt, never in it
      let to; for (let y = -1.4; y < 1.5; y += 0.1) { to = V.add(hipR, [-0.45, y, 2]); if (ik(hipR, ankR, 1.62, 1.55, to)[1] >= 0.3) break; }
      kpR = V.lerp(kpR, to, Q.kneel);
    }
    const kneeL = this.settle("kL", hipL, ankL, ik(hipL, ankL, 1.62, 1.55, kpL)), kneeR = this.settle("kR", hipR, ankR, ik(hipR, ankR, 1.62, 1.55, kpR));
    const HS = 1.0, hl2s = V.mul(hl2, HS), us = V.mul(headUp, HS), hfs = V.mul(hfwd, HS);
    // hands
    let hL, hR;
    if (bat) { // both hands on the handle
      const g = bat.grip; hL = g; hR = V.add(g, V.mul(bat.dir, 0.243)); // the lead hand at the knob, the back hand above it
      if (bat.free) hR = V.lerp(hR, Q.tHand, bat.free); // the top hand comes off the handle in an intro
    } else { hL = Q.gHand; hR = Q.tHand; }
    if (Q.brimTouch) {
      const bill = V.add(head,V.add(V.mul(hfwd,.59),V.mul(headUp,.21)));
      hR=V.lerp(hR,V.add(bill,V.mul(hl2,-.18)),Q.brimTouch);
    }
    // in chest coordinates (x across, y up the spine, z forward)
    const toC = (p) => { const r = V.sub(p, spine); return [V.dot(r, l), V.dot(r, u), V.dot(r, f)]; };
    const fromC = (x, y, z) => V.add(spine, V.add(V.mul(l, x), V.add(V.mul(u, y), V.mul(f, z))));
    // everything solid about him, exactly as it is drawn: no hand or arm may be inside it
    const depth = solidBody({ spine, neck, u, l, f, hf, pel, legs: [[hipL, kneeL, ankL], [hipR, kneeR, ankR]], head: { at: head, X: hl2, Y: headUp, Z: hfwd, hat: !!this.look.helmet } });
    if (!bat) { const skin = this.look.chest ? 0.24 : 0.15; hL = clearHand(hL, depth, skin); hR = clearHand(hR, depth, skin); } // a chest protector stands out from the shirt
    else if (bat.free) hR = clearHand(hR, depth, 0.15 * bat.free);
    // an arm is only so long: a glove that would be out of reach stops at full stretch
    const reach = (sh, hd) => { const d = V.sub(hd, sh), L = V.len(d); return L > 1.98 ? V.add(sh, V.mul(d, 1.98 / L)) : hd; };
    shL = roll(shL, hL, 1); shR = roll(shR, hR, -1);
    if (!bat) { hL = reach(shL, hL); hR = reach(shR, hR); }
    else if (bat.free) hR = reach(shR, hR);
    // which way each elbow would like to point, in the chest's own directions
    const point = (sh, v) => V.add(sh, V.add(V.mul(l, v[0]), V.add(V.mul(u, v[1]), V.mul(f, v[2]))));
    const loose = bat ? bat.free || 0 : 1, poleL = Q.poleL || (bat ? [0.2, -1.3, 0.9] : [0.7, -1.3, -0.4]), poleR = Q.poleR || V.lerp([-1.4, -0.2, -0.5], [-0.7, -1.3, -0.4], loose);
    // does this elbow keep the whole arm outside the body?
    const clearOf = (sh, hd) => (el) => armDepth(sh, el, hd, depth)[1] < 0.03;
    const elbow = (key, sh, hd, pole) => {
      const m = this.bent || (this.bent = {}), o = m[key], now = this.st.time, was = o && now - o.t < 0.12 ? o.dir : null;
      const el = this.settle(key, sh, hd, armIK(sh, hd, point(sh, pole), depth, was), clearOf(sh, hd)), ax = V.norm(V.sub(hd, sh)), r = V.sub(V.sub(el, sh), V.mul(ax, V.dot(V.sub(el, sh), ax))), n = V.len(r);
      m[key] = { t: now, dir: n > 0.03 ? V.mul(r, 1 / n) : was };
      return el;
    };
    // When an arm still has no clear way round, the body gives the way a real one does: the shoulder opens an inch or two, and a
    // free hand comes forward off the thighs.
    const arm = (key, sh, hd, pole, side, held) => {
      let el = elbow(key, sh, hd, pole);
      for (let n = 0; n < 4; n++) {
        const over = armDepth(sh, el, hd, depth)[1]; if (over < 0.025) break;
        const give = Math.min(over, 0.1), far = held ? 0 : Math.min(over, 0.22); sh = V.add(sh, V.add(V.mul(l, side * give * 0.7), V.mul(f, give * 0.25)));
        if (!held) hd = V.add(hd, V.add(V.mul(f, far * 0.8), V.add(V.mul(l, side * far * 0.3), [0, far * 0.35, 0])));
        const d = V.sub(hd, sh), L = V.len(d); if (L > 1.98) { if (held) sh = V.add(sh, V.mul(d, (L - 1.98) / L)); else hd = V.add(sh, V.mul(d, 1.98 / L)); }
        el = elbow(key, sh, hd, pole);
      }
      return [sh, el, hd];
    };
    let elL, elR; const shL0 = shL;
    [shL, elL, hL] = arm("eL", shL, hL, poleL, 1, !!bat);
    [shR, elR, hR] = arm("eR", shR, hR, poleR, -1, !!bat && !(bat.free > 0.4));
    // where the glove sits on the hand: its middle and its three axes (Z is the back of it, the pocket faces the other way)
    const mittFrame = (hL, elL) => {
      const back = this.role === "pitcher"; let o = V.add(V.add(hL, V.mul(u, back ? -0.12 : 0.1)), V.mul(f, back ? 0.2 : 0.1));
      // no mirrored frames (they'd light the glove from inside): the pitcher gets the mirrored mesh, fielders a half turn
      if (back) {
        // Fingers up, but only as far as a wrist bends: the hand goes in at the heel, whatever angle the forearm comes from.
        const axis = V.norm(V.sub(hL, elL)), want = V.norm(V.add(V.mul(u, .94), V.add(V.mul(axis, .32), V.mul(l, -.12))));
        const c = clamp(V.dot(axis, want), -1, 1), turn = Math.acos(c), side = V.sub(want, V.mul(axis, c)), n = V.len(side), bend = Math.min(turn, .82);
        const Y = n < 1e-3 ? axis : V.add(V.mul(axis, Math.cos(bend)), V.mul(side, Math.sin(bend) / n));
        // the back of it to the plate; reaching straight at the plate, the palm turns in
        const d = V.dot(Y, f) ** 2, X = V.norm(V.cross(Y, V.add(V.mul(f, 1 - d), V.mul(l, d)))), Z = V.cross(X, Y);
        return [V.add(hL, V.add(V.mul(Y, .235), V.mul(Z, -.05))), V.mul(X, 1.12), V.mul(Y, .87), V.mul(Z, 1.19)];
      }
      if (this.role === "catcher") return [o, V.mul(l, -1), u, V.mul(f, -1)];
      // A wrist only bends so far: the glove carries on along the forearm, opening upward for a high ball and downward for a low
      // one, with the pocket turned toward the play
      const arm = V.norm(V.sub(hL, elL)), high = sm((hL[1] - 2.3) / 1.9);
      const open = 1 - (Q.stride || 0); // on the run it just rides along on the forearm
      const Y = V.norm(V.add(V.add(arm, V.mul(f, open * 5 * high * (1 - high))), V.add(V.mul(up, open * (2.1 * high - 0.35)), V.mul(l, open * 0.3 * (1 - high))))); // turning up from low to high it swings through straight ahead
      // the palm faces in when he reaches straight ahead, and the forearm rolls it toward the play as the fingers go up or down
      const w = V.cross(f, Y), w1 = V.cross(w, V.mul(l, -1)), palm = V.add(V.add(V.mul(l, -1), w1), V.mul(V.cross(w, w1), 1 / Math.max(0.1, 1 + V.dot(f, Y))));
      const roll = clamp(V.dot(Y, u) * 1.5, -1, 1), a = open * Math.PI / 2 * roll * (1.5 - 0.5 * roll * roll);
      const Z = V.norm(V.mul(V.add(V.mul(palm, Math.cos(a)), V.mul(V.cross(Y, palm), Math.sin(a))), -1));
      o = V.add(hL, V.add(V.mul(Y, 0.27), V.mul(Z, -0.05))); // the wrist goes in at the heel
return [o, V.cross(Y, Z), Y, Z];
    };
    // The glove is as solid as he is: it stays off his chest, face and legs, and his bare hand rests in the pocket or beside the
    // glove, never through the leather. The pitcher holds the glove out past the ball; a fielder's bare hand does the moving.
    if (this.mitt && this.role !== "catcher") {
      const pit = this.role === "pitcher", ask = hL;
      const through = (F, p, r) => { // how far p has to move out of the pocket side to be clear of the leather
        const d = V.sub(p, F[0]), [x, y, z] = [1, 2, 3].map((k) => V.dot(d, F[k]) / V.dot(F[k], F[k]));
        const cx = clamp(x, -0.45, 0.45), cy = clamp(y, -0.5, 0.7), e = Math.hypot((x - (pit ? -0.06 : 0.06)) / (0.4 + r), (y - 0.08) / (0.62 + r)), dz = z + 1.05 * cx * cx + 0.34 * Math.max(0, cy + 0.05) ** 2;
        return Math.max(0, (dz + r + 0.075) * V.len(F[3])) * sm((1.5 - e) / 0.55) * sm((0.5 - dz) / 0.25); // it starts to give way before the hand arrives, so nothing jumps
      };
      const bare = (F) => { const dir = V.norm(V.sub(hR, elR)); return Math.max(through(F, V.add(hR, V.mul(dir, 0.1)), 0.11), through(F, hR, 0.13), through(F, V.lerp(hR, elR, 0.16), 0.12), through(F, V.lerp(hR, elR, 0.34), 0.12)); };
      for (let n = 0; n < 7; n++) {
        const F = mittFrame(hL, elL); let worst = 0.006, at = null;
        for (const q of MITT_AT) { const p = V.add(F[0], V.add(V.mul(F[1], pit ? -q[0] : q[0]), V.add(V.mul(F[2], q[1]), V.mul(F[3], q[2])))), d = depth(p, 0.05, "hand"); if (d > worst) { worst = d; at = p; } }
        let move = [0, 0, 0];
        if (at) { const e = 0.02, g = [0, 1, 2].map((k) => { const a = at.slice(), b = at.slice(); a[k] += e; b[k] -= e; return depth(b, 0.05, "hand") - depth(a, 0.05, "hand"); }), m = Math.hypot(...g); if (m > 1e-6) move = V.mul(g, Math.min(worst, 0.3) / m); }
        const over = bare(F); if (pit && over > 0.004) move = V.add(move, V.mul(V.norm(F[3]), over));
        if (V.len(move) < 0.006) break;
        hL = V.add(hL, move); [shL, elL, hL] = arm("eL", shL0, reach(shL0, hL), poleL, 1, false);
      }
      for (let n = 0; n < 4; n++) {
        const F = mittFrame(hL, elL), over = bare(F); if (over < 0.006) break;
        [shR, elR, hR] = arm("eR", shR, reach(shR, V.add(hR, V.mul(V.norm(F[3]), -over))), poleR, -1, false);
      }
    }

    const set = (it, mtx) => { if (!it) return; it.model = mtx; it.nm = null; };
    const seg = (it, a, b, r) => set(it, segment(W(a), W(b), r));
    const ball = (it, c, r) => set(it, M.basis(W(c), [r, 0, 0], [0, r, 0], [0, 0, r]));
    const frame = (it, o, X, Y, Z) => set(it, M.basis(W(o), Wd(X), Wd(Y), Wd(Z)));
    // legs
    for (const [s, hip, knee, ank, fy] of [["L", hipL, kneeL, ankL, Q.fyL || 0], ["R", hipR, kneeR, ankR, Q.fyR || 0]]) {
      const fd = V.rotY([0, 0, 1], fy), fl = V.rotY([1, 0, 0], fy);
      // Rock onto the spikes as the heel rises, then point the toe in recovery.
      const rock=Math.min(.93-.59*sm((ank[2]+.1)/.85),Math.max(0,ank[1]-.3-(Q["floor"+s]||0))*1.19)+(Q["floor"+s] ? .13*sm(-Q["floor"+s]/.12) : 0), pitch=Q["toe"+s]==null ? rock : lerp(rock,Q["toe"+s],Q.stride||0); // a runner's stride says exactly how his foot turns
      const fore=V.add(V.mul(fd,Math.cos(pitch)),[0,-Math.sin(pitch),0]);
      const top=V.add(V.mul(fd,Math.sin(pitch)),[0,Math.cos(pitch),0]);
      frame(this["foot"+s], V.add(V.sub(ank,V.mul(top,.18)),V.mul(fore,.22)),
        V.mul(fl,.205),V.mul(fore,.555),V.mul(top,.215));
    }
    { const a = V.sub(neck, V.mul(u, 0.1)), b = V.add(V.add(head, V.mul(us, -0.2)), V.mul(hfs, -0.07)), Y = V.sub(b, a), d = V.norm(Y), z0 = V.norm(V.add(f, hfwd)), X = V.norm(V.cross(d, z0)), Z = V.cross(X, d);
      frame(this.neck, a, V.mul(X, 0.196), Y, V.mul(Z, 0.2)); } // it turns half as far as the head does
    // Keep the skull, hairline and ears together as proportions vary across the roster.
    const width = (this.look.faceWidth ?? 0.288) * ([1,1.04,.97,1.01][this.look.profile]||1);
    const height = (this.look.faceHeight ?? 0.45) * ([1,.982,1.018,.995][this.look.profile]||1);
    frame(this.head, head, V.mul(hl2s, width), V.mul(us, height), V.mul(hfs, 0.4));
    if (this.hair) frame(this.hair, head, V.mul(hl2s, width), V.mul(us, height), V.mul(hfs, 0.4));
    frame(this.lid, V.add(V.add(head, V.mul(us, this.look.helmet ? 0.275 : 0.196)), V.mul(hfs, -0.01)), V.mul(hl2s, this.look.helmet ? 0.72 : Math.max(0.79, width * 2.55)), V.mul(us, this.look.helmet ? 0.86 : 0.88), V.mul(hfs, this.look.helmet ? 0.915 : 1.06));
    if (this.capMark) { // the letters on the cap's front panel, tipped back with the crown
      const h = this.look.helmet; // sewn to the crown: the same frame as the cap itself
      frame(this.capMark, V.add(V.add(head, V.mul(us, h ? 0.275 : 0.196)), V.mul(hfs, -0.01)), V.mul(hl2s, (h ? 0.72 : Math.max(0.79, width * 2.55)) * (this.mirror ? -1 : 1)), V.mul(us, h ? 0.86 : 0.88), V.mul(hfs, h ? 0.915 : 1.06));
    }
    const brimFwd = this.look.helmet ? 0.436 : 0.435;
    const turned = this.role === "catcher" ? -1 : 1; // a catcher wears his helmet back to front, under the mask
    frame(this.brim, V.add(V.add(head, V.mul(hfs, brimFwd * turned)), V.mul(us, 0.215)), V.mul(hl2s, 0.55 * turned), V.mul(us, 0.03), V.mul(hfs, 0.27 * turned));
    if (this.flap) { // ear flap on the side facing the pitcher (the batter's front side)
      const side = this.look.flapSide || 1;
      frame(this.flap, V.add(V.add(head, V.mul(us, 0.275)), V.mul(hfs, -0.01)), V.mul(hl2s, 0.72 * side), V.mul(us, 0.86), V.mul(hfs, 0.915)); // the helmet's own frame, so it grows out of the rim
    }
    if (this.earL) { // ears (the rest of the face is painted on)
      const at = (fx, fy, fz) => V.add(V.add(V.add(head, V.mul(hl2s, fx)), V.mul(us, fy)), V.mul(hfs, fz));
      for (const [sd, k] of [["L", 1], ["R", -1]]) {
        const under = this.flap && k === (this.look.flapSide || 1) ? .35 : 1; // pressed flat inside the ear flap
        frame(this["ear" + sd], at(width * .955 * k, -.03, -.02), V.mul(hl2s, .062 * under * k), V.mul(us, .108), V.mul(hfs, .07));
      }
    }
    if (this.mask) frame(this.mask, V.add(V.add(head, V.mul(hfs, 0.38)), V.mul(us, -0.03)), V.mul(hl2s, 1.05), V.mul(us, 1.0), V.mul(hfs, 1.05));
    if (this.chestPad) frame(this.chestPad, spine, l, u, f);
    if (this.shinL) for (const [s, hip, knee, ank] of [["L", hipL, kneeL, ankL], ["R", hipR, kneeR, ankR]]) if (this["shin" + s]) { // strapped to the front of the lower leg
      const Y = V.norm(V.sub(ank, knee)), th = V.norm(V.sub(knee, hip)); let Z = V.sub(th, V.mul(Y, V.dot(th, Y))); if (V.len(Z) < 0.05) Z = V.sub(hf, V.mul(Y, V.dot(hf, Y)));
      Z = V.norm(Z); const slim = this.elbowPad ? 0.8 : 1; frame(this["shin" + s], knee, V.mul(V.cross(Y, Z), slim), V.mul(Y, this.elbowPad ? 0.9 : 1), V.mul(Z, slim)); // a hitter's guard is smaller than a catcher's
    }
    // arms
    for (const [s, sh, el, hd] of [["L", shL, elL, hL], ["R", shR, elR, hR]]) {
      const dir = V.norm(V.sub(hd, el)), it = this["hand" + s], count = s === "R" && Q.count, palm = count || (s === "R" && Q.palm > .5), now = it && (it.fine || it.mesh), next = now && (count ? now.counts?.[count-1] : palm ? now.open : now.shut);
      if (next) { it.fine = next.lo ? next : null; it.mesh = this.near === false && next.lo ? next.lo : next; }
      if (palm) { // an open hand held up, the palm to whoever it is for
        const Y = V.norm(V.add(V.mul(dir, .88), V.mul(up, .12))), Z = V.norm(V.sub([0, 0, 1], V.mul(Y, Y[2])));
        frame(it, V.sub(hd, V.mul(dir, .16)), V.mul(V.cross(Y, Z), .15), V.mul(Y, .36), V.mul(Z, .15));
      } else if(bat && !(s==="R" && bat.free>.4)){
        // The finger row runs along the bat. Curl the palm in from the wrist.
        const X=V.mul(bat.dir,s==="L"?1:-1);
        const radial=V.sub(dir,V.mul(X,V.dot(dir,X)));
        const Y=V.norm(V.len(radial)>.001 ? radial : V.cross(X,Math.abs(X[1])<.9?up:[1,0,0]));
        const Z=V.cross(X,Y);
        frame(this["hand"+s],V.sub(hd,V.add(V.mul(Y,.199),V.mul(Z,.054))),
          V.mul(X,.155),V.mul(Y,.36),V.mul(Z,.16));
      } else set(this["hand" + s], segment(W(V.sub(hd, V.mul(dir, 0.16))), W(V.add(hd, V.mul(dir, 0.2))), 0.15));
    }
    if (this.elbowPad) { const dir = V.norm(V.sub(hL, elL)); seg(this.elbowPad, V.add(elL, V.mul(dir, -.02)), V.add(elL, V.mul(dir, .27)), .158); }
    if (this.mitt) { // the pitcher shows the back of the glove to the plate; fielders and the catcher show the pocket
      const [o, X, Y, Z] = mittFrame(hL, elL); frame(this.mitt, o, X, Y, Z);
      const dir = V.norm(V.sub(hL, elL)); seg(this.gcuff, V.sub(hL, V.mul(dir, .27)), V.add(hL, V.mul(dir, .03)), this.role === "catcher" ? .15 : .135); // the opening, snug round the wrist
      this.gloveW = W(o); // the pocket, so a catch can put the ball in the glove instead of beside it
    }
    if (this.bat && bat) { this.batEnds = [W(V.sub(bat.grip, V.mul(bat.dir, 0.12))), W(V.add(bat.grip, V.mul(bat.dir, 0.88)))]; set(this.bat, segment(this.batEnds[0], this.batEnds[1], 1)); }
    this.joints = { wide: shoulder, pel, spine, u, f, l, hf, hl, neck, legs: [[hipL, kneeL, ankL], [hipR, kneeR, ankR]], arms: [[shL, elL, hL, 1], [shR, elR, hR, -1]] };
    this.held = { q: asked, hL, hR, pos: this.pos, yaw: this.yaw, mirror: this.mirror, t: this.st.time };
    this.handsW = { L: W(hL), R: W(hR) };
    this.headW = W(head);
    this.faceDir = V.norm(Wd(hfwd));
    return { hL, hR };
  };

  // sweep every body surface from this frame's skeleton (all in world space)
  PP.sculpt = function (J) {
    if (!this.pantsS || this.pantsS.hidden) return;
    // a body that hasn't moved since the last rebuild (a set fielder, the catcher's squat between pitches) keeps its mesh:
    // the joints are compared to the last build at a precision finer than a pixel at any of these camera distances
    const q = (p) => `${Math.round(p[0] * 60)},${Math.round(p[1] * 60)},${Math.round(p[2] * 60)}`;
    const sig = [J.pel, J.spine, J.neck, J.u, J.f, J.hf, ...J.legs.flat(), ...J.arms.map((a) => a.slice(0, 3)).flat(), this.pos || [0, 0, 0]].map(q).join("|") + (this.mirror ? "m" : "") + Math.round((this.yaw || 0) * 500);
    if (sig === this.sculptSig) return;
    this.sculptSig = sig;
    const far = this.role === "field" && this.st.cam && V.len(V.sub(this.pos || [0, 0, 0], this.st.cam.eye)) * (this.st.cam.fov || 40) > 2600; // a few dozen pixels tall: skip the finest blending
    const W = (p) => this.W(p), Wd = (d) => V.norm(this.Wd(d));
    const u = Wd(J.u), f = Wd(J.f), l = Wd(J.l), hf = Wd(J.hf), hl = Wd(J.hl), up = [0, 1, 0];
    const P = this.pantsS.surf, Sk = this.sockS.surf, Je = this.jerseyS.surf, Ar = this.armS.surf;
    // hips and seat: waist down to the crotch, glutes behind, a touch of squareness
    const top = W(V.add(J.spine, V.mul(J.u, 0.12))), bot = W(V.add(J.pel, [0, -0.42, 0]));
    const hips = (t) => [
      (0.335 + 0.08 * sstep(0.3, 0.6, t)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.6) / 0.4, 2))), (0.47 + 0.1 * sstep(0.3, 0.65, t)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.6) / 0.4, 2))), -0.05 * sstep(0.35, 0.65, t), 0, 2, 1];
    P.sweep(0, (t) => V.lerp(top, bot, t), () => hf, hips, null, null, true);
    // the belt is a band of the same waist, a hair proud of it, with its edges turned in: it can't gap or float
    const Bt = this.beltS.surf, band = (t) => 0.15 + 0.23 * t;
    Bt.sweep(0, (t) => V.lerp(top, bot, band(t)), () => hf, (t) => { const q = hips(band(t)), e = t > 0.1 && t < 0.9 ? 0.034 : -0.03; return [q[0] + e, q[1] + e, q[2], 0, 2, 1]; }, null, null, true);
    // legs: one bend through the knee. Pants to just below the knee (bloused), then the sock and calf
    J.legs.forEach(([hip, knee, ank], k) => {
      const pts = [W(V.add(V.mul(V.sub(hip, J.pel), 0.8), V.add(J.pel, [0, 0.1, 0]))), W(knee), W(ank)], path = bentPath(pts, 0.32); // the thigh starts up inside the seat
      const mid = V.lerp(pts[0], pts[2], 0.5), kf = V.sub(pts[1], mid), ref = V.len(kf) > 0.05 ? V.norm(kf) : hf; // the knee's front
      { // the stripe stays down the outside of the leg, whichever way the knee turns
        const ax = V.norm(V.sub(pts[1], pts[0])), N = V.norm(V.sub(ref, V.mul(ax, V.dot(ref, ax)))), B = V.cross(ax, N), out = V.mul(hl, k ? -1 : 1), a = ((Math.atan2(V.dot(out, B), V.dot(out, N)) / TAU) + 1) % 1, m = this.pantsS.mat;
        if (k) m.p2[3] = a; else m.p[2] = a;
      }
      const pantEnd = this.look.pantEnd || .70, sockA = pantEnd-.09, bent = clamp(1 - V.dot(V.norm(V.sub(pts[1], pts[0])), V.norm(V.sub(pts[2], pts[1]))), 0, 1) * 1.6;
      let bend = bent;
      const calf = (x) => 0.21 + 0.05 * bump(x, 0.66, 0.08) - 0.08 * sstep(0.78, 0.97, x), over = (x) => sstep(0.52, 0.62, x), calves = (x, a) => 0.12 * (ab(a, Math.PI - 0.5, 0.45) + ab(a, Math.PI + 0.5, 0.45)) * bump(x, 0.67, 0.06);
      P.sweep(1 + k, (t) => path(t * pantEnd), () => ref, (t) => {
        const x = t * pantEnd, r = (0.37 - 0.1 * (1 - sstep(0, 0.12, x)) - 0.105 * sstep(0.08, 0.44, x) - 0.028 * sstep(0.42, 0.53, x) + 0.02 * bump(x, 0.62, 0.05) - 0.012 * sstep(0.64, 0.68, x)) * 1.03, q = lerp(r, Math.max(r, calf(x) + 0.026), over(x)) * (t > 0.99 ? 0.95 : 1); // over the calf the cloth hangs outside the sock; the last ring turns in under the hem
        return [q * 0.97, q, 0.02 * bump(x, 0.52, 0.04) - 0.03 * bump(x, 0.15, 0.12) - 0.05 * bump(x, 0.66, 0.08) * over(x), 0, 2, 1 - 0.3 * bump(x, 0, 0.06)];
      }, (t, a) => { const x = t * pantEnd;
        return 0.09 * ab(a, 0, 0.7) * bump(x, 0.24, 0.12) + 0.08 * ab(a, Math.PI, 0.8) * bump(x, 0.27, 0.12) + 0.05 * ab(a, Math.PI / 2, 0.5) * bump(x, 0.2, 0.1)
          + 0.07 * ab(a, 0, 0.5) * bump(x, 0.5, 0.05) + 0.015 * ab(a, 0, 0.12) * sstep(0.2, 0.35, x)
          + bend * 0.025 * Math.sin(x * 200) * ab(a, Math.PI, 0.9) * bump(x, 0.52, 0.045) + bend * 0.015 * Math.sin(a * 3 + x * 60) * bump(x, 0.45, 0.06)
          + 0.012 * Math.sin(a * 5 + k) * bump(x, 0.635, 0.035) + calves(x, a) * over(x); },
      (t, a) => { const x = t * pantEnd; return 1 - 0.14 * (ab(a, Math.PI / 2, 0.03) + ab(a, -Math.PI / 2, 0.03)) - 0.35 * ab(a, Math.PI, 0.7) * bump(x, 0.52, 0.04) * (0.4 + bend); }, true, { key: pantEnd, at: bent, set: (v) => { bend = v; } });
      Sk.sweep(k, (t) => path(sockA + t * (0.985 - sockA)), () => ref, (t) => {
        const x = sockA + t * (0.985 - sockA), r = calf(x) * (0.82 + 0.18 * sstep(pantEnd - 0.035, pantEnd + 0.01, x)); // slimmer where the trouser covers it
        return [r, r * 0.95, -0.05 * bump(x, 0.66, 0.08), 0, 2, 1];
      }, (t, a) => { const x = sockA + t * (0.985 - sockA);
        return 0.12 * (ab(a, Math.PI - 0.5, 0.45) + ab(a, Math.PI + 0.5, 0.45)) * bump(x, 0.67, 0.06) + 0.04 * ab(a, 0, 0.15) * sstep(0.7, 0.8, x) + 0.1 * (ab(a, Math.PI / 2, 0.35) + ab(a, -Math.PI / 2, 0.35)) * bump(x, 0.955, 0.02); }, null, true);
    });
    // one skin over the hips, glutes and tops of the thighs
    const at = (x, y, z) => W(V.add(J.pel, V.add(V.add(V.mul(J.hl, x), V.mul(J.hf, z)), [0, y, 0])));
    const prims = [[at(-0.17, -0.02, 0.01), at(0.17, -0.02, 0.01), 0.31, 0.31], [at(0.2, -0.17, -0.14), at(0.2, -0.17, -0.14), 0.3, 0.3], [at(-0.2, -0.17, -0.14), at(-0.2, -0.17, -0.14), 0.3, 0.3]];
    for (const [hip, knee] of J.legs) prims.push([W(V.add(V.lerp(J.pel, hip, 0.66), [0, -0.2, 0])), W(knee), 0.335, 0.3, prims.length - 2]); // low enough that the hip tucks in under the belt
    P.melt(prims, 0.06, far ? 2 : 4, (g, t) => (g ? 1 - sstep(0.22, 0.46, t) : sstep(0.4, 0.54, t)));
    // torso: waist to neck, twisting from the hips to the chest, broad shoulders and a fuller chest
    const base = W(V.add(J.spine, V.mul(J.u, -0.02))), nk = W(V.add(J.neck, V.mul(J.u, 0.1)));
    // the drawn collar closes in round the neck (the last inch only; what keeps the arms clear of the shirt is unchanged)
    const torso = (t) => { const q = torsoShape(t), k = sstep(0.84, 1, t); if (k) { q[0] = lerp(q[0], 0.226, k); q[1] = lerp(q[1], 0.232, k); } return q; };
    const twist=V.dot(J.hl,J.f);
    // the tail is tucked in: it leaves the belt square to the hips and only then bends with the back, so it can't lift off the belt
    const rise = V.sub(nk, base), kick = V.sub(V.mul(V.norm(V.sub(top, bot)), V.len(rise)), rise);
    const trunk = (t) => V.add(V.lerp(base, nk, t), V.mul(kick, t * Math.pow(1 - t, 4)));
    const shirt = (t) => { const q = torso(t), k = 1 - 0.12 * (1 - sstep(0, 0.045, t)); q[0] *= k; q[1] *= k; return q; }; // the very bottom edge turns in under the belt
    Je.sweep(0, trunk, (t) => V.norm(V.lerp(hf, f, sstep(0, 0.75, t))), shirt, (t, a) => 0.055 * (ab(a, 0.6, 0.5) + ab(a, -0.6, 0.5)) * bump(t, 0.62, 0.09) - 0.05 * (ab(a, 0.6, 0.6) + ab(a, -0.6, 0.6)) * bump(t, 0.52, 0.03)
      + 0.07 * (ab(a, Math.PI - 0.6, 0.45) + ab(a, Math.PI + 0.6, 0.45)) * bump(t, 0.73, 0.09) - 0.05 * ab(a, Math.PI, 0.14) * sstep(0.15, 0.3, t) * (1 - sstep(0.8, 0.9, t))
      + 0.06 * (ab(a, Math.PI / 2, 0.5) + ab(a, -Math.PI / 2, 0.5)) * bump(t, 0.5, 0.14) + 0.025 * ab(a, 0, 0.05) * (1 - sstep(0.85, 0.95, t))
      + 0.012 * Math.sin(a * 9) * bump(t, 0.07, 0.05) + 0.015 * Math.sin(a * 5 + t * 6) * bump(t, 0.3, 0.12)
      + .011*Math.sin(8*a-18*t+twist*6)*bump(t,.44,.17)*(ab(a,1.4,.5)+ab(a,-1.4,.5))
      + (.014+.021*Math.abs(twist))*Math.sin(a*6+t*16+twist*4) * bump(t, 0.3, 0.13) * (1 - ab(a, 0, 0.3)),                        // diagonal drag folds above the belt
    (t, a) => 1 - 0.06 * Math.max(0, -Math.sin(a * 6 + t * 16)) * bump(t, 0.3, 0.13) * (1 - ab(a, 0, 0.3))
      - 0.16 * (ab(a, Math.PI / 2, 0.035) + ab(a, -Math.PI / 2, 0.035)) * sstep(0.1, 0.2, t) * (1 - sstep(0.85, 0.95, t)) // side seams
      - 0.04 * Math.max(0, -Math.sin(a * 9)) * (1 - sstep(0.02, 0.14, t))                                  // blousing over the belt
      - 0.25 * ab(a, 0, 0.04) * (1 - sstep(0.85, 0.95, t)) - 0.22 * (ab(a, 0.6, 0.5) + ab(a, -0.6, 0.5)) * bump(t, 0.52, 0.03) - 0.2 * ab(a, Math.PI, 0.12) * bump(t, 0.5, 0.3) - 0.2 * (1 - sstep(0, 0.08, t)), true);
    // arms: from inside the shoulder, through the elbow, to the wrist; sleeves cover the upper arm
    const sleeves = [];
    J.arms.forEach(([sh, el, hd, side], k) => {
      const dir = V.norm(V.sub(hd, el)), wrist = V.sub(hd, V.mul(dir, 0.14));
      const pts = sleeves[k] = [W(V.add(V.add(sh, V.mul(J.l, -0.3 * side)), V.mul(J.u, -0.06))), W(V.add(sh, V.mul(J.u, -0.04))), W(el), W(wrist)], path = bentPath(pts, 0.6);
      const mid = V.lerp(pts[1], pts[3], 0.5), ef = V.sub(pts[2], mid), ref = V.len(ef) > 0.05 ? V.norm(ef) : V.mul(u, -1);
      Ar.sweep(k, path, () => ref, (t) => {
        const r = 0.108 + 0.084 * sstep(0.27, 0.42, t) - 0.015 * bump(t, 0.42, 0.06) - 0.06 * sstep(0.48, 0.58, t) + 0.036 * bump(t, 0.68, 0.09) - (this.look.bareArms ? 0.043 : 0.032) * sstep(0.72, 0.94, t) + 0.007 * bump(t, 0.96, 0.025); // a long sleeve ends in a cuff over the wrist
        const elbow = 0.016 * bump(t, 0.565, 0.052);
        const q = lerp(0.045, (r + elbow) * (0.84 + 0.16 * sstep(0.4, 0.475, t)), sstep(0.24, 0.38, t)); // slim where the sleeve hides it, so it can't poke through at the shoulder
        return [q, q * (0.92 - 0.09 * sstep(0.77, 0.96, t)), 0.02 * bump(t, 0.3, 0.08) + elbow * 0.55, 0, 2, 1 - 0.25 * bump(t, 0.12, 0.06)];
      }, (t, a) => 0.1 * ab(a, 0, 0.8) * bump(t, 0.34, 0.09) + 0.14 * ab(a, Math.PI, 0.7) * bump(t, 0.37, 0.07) + 0.08 * ab(a, 0, 0.5) * bump(t, 0.575, 0.035)
        + 0.12 * ab(a, Math.PI * 0.65, 0.6) * bump(t, 0.66, 0.06) + 0.08 * ab(a, -Math.PI * 0.4, 0.6) * bump(t, 0.68, 0.07)
        + 0.05 * bump(t, 0.955, 0.012) * (this.look.bareArms ? 0 : 1) + 0.018 * Math.sin(a * 3 + t * 60) * bump(t, 0.53, 0.045) + 0.006 * Math.sin(a * 5 - t * 90) * bump(t, 0.8, 0.08),
      (t, a) => 1 - 0.3 * ab(a, Math.PI, 0.6) * bump(t, 0.56, 0.03) - 0.25 * ab(a, Math.PI / 2 * side, 0.8) * bump(t, 0.12, 0.06) - 0.09 * Math.max(0, -Math.sin(a * 3 + t * 60)) * bump(t, 0.53, 0.045), true);
      // A rounded sleeve cap follows the upper arm alone. A tight bend at the
      // shoulder used to turn adjacent fabric rings inside out.
      const axis = V.norm(V.sub(pts[2],pts[1]));
      const hang = Math.max(0, -V.dot(axis, u)); // with the arm down, the sleeve slopes off the shoulder instead of standing up like a ball
      const cuff = V.lerp(pts[1],pts[2],.73);
      // Where the arm would hang from. When an arm reaches across the chest its shoulder rolls forward (pose): the sleeve still
      // starts back here, inside the shirt, so the deltoid grows out of the chest instead of sitting in front of it like a ball
      const root = W(V.add(V.add(J.spine, V.mul(J.u, 1.6)), V.add(V.mul(J.l, side * (J.wide - .2)), V.mul(J.f, -.03))));
      const from = V.lerp(root, V.add(V.sub(pts[1],V.mul(axis,.15-.075*hang)),V.mul(l,-(.045+.16*hang)*side)), .45 + .55 * hang), knee = V.sub(pts[1], V.mul(axis, -.02));
      // one bend at the joint, and from there on it lies exactly along the arm inside it
      const at = V.lerp(pts[1], cuff, .5), over = .5 + .5 * clamp(V.dot(V.norm(V.sub(knee, from)), axis) + .35, 0, 1), turnAt = V.lerp(V.lerp(from, at, .5), knee, over);
      const line = (t) => t < .55 ? bez(from, turnAt, at, t / .55) : V.lerp(at, cuff, (t - .55) / .45);
      Je.grids[1 + k].poleNormal = V.mul(V.norm(V.sub(line(.02), from)),-1);
      Je.sweep(1 + k, line, () => ref, (t) => {
        const h = Math.max(0,1-t/(.34+.31*hang)); // it widens gradually from the neck, not in a puff
        const r = (.214 + .012 * hang) * Math.sqrt(1-h*h) - .014 * sstep(.3,.72,t) + .013 * sstep(.8,1,t) - .02 * sstep(.965,1,t); return [r, r * 0.93, 0, 0, 2, 1 - 0.2 * bump(t, 0.2, 0.15)]; },
        // cloth over a deltoid: fuller outside, drawn in under the arm, with two drag folds that run to the cuff
        (t, a) => 0.02 * Math.sin(a * 4 + t * 7) * t + 0.03 * Math.sin(a * 2 + t * 15) * bump(t, .62, .2), (t, a) => 1 - 0.08 * Math.max(0, Math.sin(a * 4 + t * 7)) * t - .13 * Math.max(0, -Math.sin(a * 2 + t * 15)) * bump(t, .62, .2) - .3 * sstep(.975, 1, t), true);
      if (k === 0 && this.look.shirt && !far) { // the sleeve patch stays on the outside of the arm however the elbow turns
        const ax = V.norm(V.sub(cuff, line(.5))), out = V.add(V.mul(l, side), V.mul(u, 0.35));
        const N = V.norm(V.sub(ref, V.mul(ax, V.dot(ref, ax)))), B = V.cross(ax, N);
        this.jerseyS.mat.p2[3] = ((Math.atan2(V.dot(out, B), V.dot(out, N)) / TAU) + 1) % 1;
      }
    });
    const ax = V.sub(nk, base), axL = V.len(ax), T = V.mul(ax, 1 / axL);
    const TN = 24, TB = far ? null : (this.torsoTab = this.torsoTab || new Float32Array((TN + 1) * 11)); // the shirt's frame and size at 25 heights
    if (TB) for (let i = 0; i <= TN; i++) {
      const t = i / TN, r = V.lerp(hf, f, sstep(0, 0.75, t)), n = V.norm(V.sub(r, V.mul(T, V.dot(r, T)))), b = V.cross(T, n), q = torso(t), q2 = torso(Math.min(1, t + 0.02)), o = i * 11;
      TB[o] = n[0]; TB[o + 1] = n[1]; TB[o + 2] = n[2]; TB[o + 3] = b[0]; TB[o + 4] = b[1]; TB[o + 5] = b[2]; TB[o + 6] = q[0]; TB[o + 7] = q[1]; TB[o + 8] = q[2]; TB[o + 9] = (q2[0] - q[0]) / q[0]; TB[o + 10] = (q2[1] - q[1]) / q[1];
    }
    const tv = new Array(11), torsoDist = (x, y, z, out) => { // how far a point is from the shirt's body, and the shirt's slope there
      const px = x - base[0], py = y - base[1], pz = z - base[2], t = clamp((px * T[0] + py * T[1] + pz * T[2]) / axL, 0, 1) * TN, i = Math.min(TN - 1, Math.floor(t)), u = t - i, o = i * 11;
      for (let k = 0; k < 11; k++) tv[k] = TB[o + k] + (TB[o + 11 + k] - TB[o + k]) * u;
      const q0 = tv[6], q1 = tv[7], u0 = (px * tv[0] + py * tv[1] + pz * tv[2] - tv[8]) / q0, v0 = (px * tv[3] + py * tv[4] + pz * tv[5]) / q1, rho = Math.sqrt(u0 * u0 + v0 * v0) || 1e-6;
      if (rho > 2.2) return 9;
      const ga = u0 / q0 / rho, gc = v0 / q1 / rho, gt = -(u0 * u0 * tv[9] + v0 * v0 * tv[10]) / rho / (0.02 * axL), gl = Math.sqrt(ga * ga + gc * gc + gt * gt) || 1;
      for (let k = 0; k < 3; k++) out[k] = (tv[k] * ga + tv[3 + k] * gc + T[k] * gt) / gl;
      return (rho - 1) / gl;
    };
    for (const sf of [P, Bt, Sk, Je, Ar]) { sf.normals(); if (sf === P) sf.meltNormals();
      if (sf === Je && !far) { const arms = coneDist(sleeves.flatMap((p) => [[p[0], p[1], 0.2, 0.242], [p[1], p[2], 0.242, 0.232]]));
        Je.seam(0, 0.45, 0.97, 0.085, arms); Je.seam(1, 0, 0.9, 0.085, torsoDist); Je.seam(2, 0, 0.9, 0.085, torsoDist); } }
    // cloth presses flat against cloth: any bit of a sleeve or an arm that would be inside the shirt lies on top of it instead
    if (!far) for (const [sf, first, from, full, gap] of [[Je, 1, 0.34, 0.55, 0.035], [Ar, 0, 0.34, 0.48, 0.05]]) for (let k = 0; k < 2; k++) {
      const g = sf.grids[first + k], G = Je.grids[0], JP = Je.p;
      for (let i = Math.ceil(from * (g.R - 1)); i < g.R; i++) { const w = sstep(from, full, i / (g.R - 1)); for (let j = 0; j <= g.S; j++) {
        const o = (g.o + i * (g.S + 1) + j) * 3, x = sf.p[o] - base[0], y = sf.p[o + 1] - base[1], z = sf.p[o + 2] - base[2], t = (x * T[0] + y * T[1] + z * T[2]) / axL; if (t < 0.03 || t > 0.86) continue;
        const e = t * Math.pow(1 - t, 4), px = x - kick[0] * e, py = y - kick[1] * e, pz = z - kick[2] * e; if (px * px + py * py + pz * pz - (t * axL) ** 2 > 0.8) continue;
        const c = t * TN, m = Math.min(TN - 1, Math.floor(c)), h = c - m, b = m * 11; for (let n = 0; n < 9; n++) tv[n] = TB[b + n] + (TB[b + 11 + n] - TB[b + n]) * h;
        const u0 = (px * tv[0] + py * tv[1] + pz * tv[2] - tv[8]) / tv[6], v0 = (px * tv[3] + py * tv[4] + pz * tv[5]) / tv[7], rho = Math.sqrt(u0 * u0 + v0 * v0); if (rho > 1.3 || rho < 0.05) continue;
        const a = ((Math.atan2(v0, u0) / TAU + 1) % 1) * G.S, a0 = Math.floor(a), a1 = a - a0, r = t * (G.R - 1), r0 = Math.min(G.R - 2, Math.floor(r)), r1 = r - r0, at = (I, A) => { // where the shirt really is there, seams and folds and all
          const q = (G.o + I * (G.S + 1) + A % G.S) * 3, X = JP[q] - G.cc[I * 3], Y = JP[q + 1] - G.cc[I * 3 + 1], Z = JP[q + 2] - G.cc[I * 3 + 2];
          return Math.hypot((X * tv[0] + Y * tv[1] + Z * tv[2] - tv[8]) / tv[6], (X * tv[3] + Y * tv[4] + Z * tv[5]) / tv[7]); };
        const edge = lerp(lerp(at(r0, a0), at(r0, a0 + 1), a1), lerp(at(r0 + 1, a0), at(r0 + 1, a0 + 1), a1), r1) + gap; if (rho >= edge) continue;
        const go = (edge / rho - 1) * w, du = u0 * tv[6] * go, dv = v0 * tv[7] * go;
        for (let n = 0; n < 3; n++) sf.p[o + n] += tv[n] * du + tv[3 + n] * dv;
      } }
    }
    for (const sf of [P, Bt, Sk, Je, Ar]) this.st.r.updateMesh(sf.mesh, sf.p, sf.n, sf.c);
  };

  /* ---------- looks ---------- */
  const SKINS = [[0.58, 0.34, 0.24], [0.42, 0.24, 0.15], [0.26, 0.14, 0.08], [0.15, 0.08, 0.045], [0.68, 0.42, 0.3], [0.5, 0.3, 0.2]];
  const HAIRS = [[0.07, 0.04, 0.025], [0.02, 0.015, 0.01], [0.32, 0.18, 0.08], [0.12, 0.06, 0.03], [0.34, 0.22, 0.1], [0.18, 0.1, 0.05]];
  const HEL = { gloss: [0.9, 90], satin: [0.4, 40], matte: [0.08, 8], chrome: [1.8, 160] };
  SP.lookFor = function (team, home, o) {
    const h = hexL, A = h(team.a), B = h(team.b), white = h(team.home || "#f4f2ec"), gray = [0.36, 0.38, 0.41];
    const jersey = V.mul(home ? white : gray, home ? 0.66 : 0.74); // fabric reflects less than paint: keeps folds and shading visible under the lights
    const out = Object.assign({
      jersey, pants: jersey, under: A, socks: A, cleats: [0.08, 0.08, 0.09], skin: SKINS[(o && o.skin) || 0], lid: A, pin: home && team.pin, pinCol: A,
      glove: [0.2, 0.085, 0.03],
    }, o || {});
    out.skin = SKINS[((o && o.skin) || 0) % SKINS.length];
    return out;
  };

  /* ---------- cast ---------- */
  SP.setCast = function (c) {
    // c: { team, opp, gear: {bat, batSpec, helmet: 'gloss'|..., cleats}, name, number, ab }
    this.hidOthers = null;
    if (this.cast) for (const it of this.cast) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); if (it.surf) this.surfPool[it.surf.key].push(it.surf); }
    const before = this.items.length;
    const r = this.r, h = hexL, team = c.team, opp = c.opp;
    // c.road: a Career road game. Your club wears its greys, the other club its whites, and the park and the seats are theirs
    const road = !!c.road, host = road ? opp : team, guest = road ? team : opp;
    this.visiting = road; this.home = team; this.teamA = h(host.a); this.teamB = h(host.b); this.oppA = h(guest.a); this.mineA = h(team.a); this.mineB = h(team.b); // teamA: the host club, mineA: yours
    this.teamAs = TM.hex(host.a); this.teamBs = TM.hex(host.b);
    const fill = team.house ? "#1b2f6b" : team.a, edge = team.house ? "#ffb000" : team.b;
    // The torso seam runs down the button placket. Split the front print across it.
    for (const texture of this.kitTextures || []) r.gl.deleteTexture(texture);
    this.kitTextures = [];
    const kitTexture = (cv) => {
      const tex = r.texture(cv, true);
      this.kitTextures.push(tex);
      return tex;
    };
    // num, ink, rim: the small number under the word on the wearer's left
    const shirt = (front, back, small, num, ink, rim) => { // small: a quarter of the memory, for players who are never close up
      const cv = small ? canvas(512, 256) : canvas(1024, 512), ctx = cv.getContext("2d");
      if (small) ctx.scale(0.5, 0.5);
      if (front) for (const seam of [0, 1024]) ctx.drawImage(front, seam - 150, 111, 300, 104);
      if (num != null) { ctx.font = `800 50px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; sewn(ctx, String(num), 84, 244, ink, rim, 6); }
      if (back) ctx.drawImage(back, 380, 89, 264, 295);
      return kitTexture(cv);
    };
    const back = backDecal(c.name || "", c.number ?? 27, fill, edge), H = c.hitter; // H: in Three Innings, who is up
    // the word across the chest: the club's home word on its whites, its town on its greys
    const word = (club, atHome, ink, rim) => atHome ? (club.hw === "" ? null : chestDecal(club.hw || club.name, ink, rim, club.st)) : chestDecal(club.rw || club.city || club.name, ink, rim, club.st === "o" ? "b" : club.st);
    const front = word(team, !road, fill, edge);
    // c.top: the top of an inning. The visitors bat, and your club is in the field with your name on the pitcher's back
    const top = !!c.top, homeShirt = H ? shirt(front, backDecal(H.name, H.number, fill, edge), false, H.number, fill, edge) : shirt(front, back, false, c.number ?? 27, fill, edge);
    const runnerShirt = shirt(front);
    const oppFront = word(opp, road, opp.a, opp.b), oppShirt = shirt(oppFront);
    // the battery wear numbers: you look at the catcher's back all game, and the pitcher's in the replays. Made up, never a name
    const digits = [...String(opp.id || opp.name)].reduce((a, ch) => a + ch.charCodeAt(0), 0), numbered = (n, club, word, small) => { const ink = club.house ? fill : club.a, rim = club.house ? edge : club.b; return shirt(word, backDecal("", n, ink, rim), small, n, ink, rim); };
    const catcherShirt = numbered(6 + digits % 39, top ? team : opp, top ? front : oppFront), pitcherShirt = top && c.you == null ? homeShirt : top ? numbered(47 + digits % 21, team, front) : numbered(46 + digits % 21, opp, oppFront);
    const homeCap = kitTexture(capDecal(team.cap || "D", "#f4f2ec", team.b, team.st));
    const oppCap = opp.cap ? kitTexture(capDecal(opp.cap, "#f4f2ec", opp.b, opp.st)) : null;
    // the park is the home club's: its outfield wall colour (Fenway green, Dodger blue, Wrigley's ivy, the Giants' brick)
    if (this.padMat) this.fenceMat.col = this.padMat.col = V.add(V.mul(h(host.a), 0.4), [0.008, 0.01, 0.016]);
    if (this.dugRoof) this.dugRoof.col = V.add(V.mul(h(host.a), 0.42), [0.006, 0.008, 0.012]); // the dugout roofs in the home club's colour
    this.homeWall = { wall: host.wall, ivy: host.ivy }; this.paintWall();
    const hel = HEL[c.gear.helmet] || HEL.gloss;
    const lidCol = c.gear.helmet === "chrome" ? V.lerp(h(team.a), [0.85, 0.87, 0.9], 0.35) : h(team.a);
    const profile = ["classic","broad","long","high"].indexOf(c.face?.profile);
    const mine = { profile: profile<0?undefined:profile, build:c.face?.build, inches:c.face?.height, skin: c.face ? c.face.skin % SKINS.length : 4, eyeBlack: c.face ? !!c.face.eyeBlack : true, whiskers: c.face ? c.face.whiskers || null : "stubble", hair: c.face?.gray ? V.lerp(HAIRS[c.face.hair % HAIRS.length],[.48,.46,.44],.1*c.face.gray) : HAIRS[c.face ? c.face.hair % HAIRS.length : 0] }; // your own face and build, at bat or (c.you: which fielder) in the field
    this.batter = new Person(this, top ? this.lookFor(opp, road, {
      helmet: true, capTex: oppCap, lid: h(opp.a), lidSpec: HEL.gloss[0], lidShin: HEL.gloss[1], bat: [0.86, 0.7, 0.5], batSpec: 0.5, batGlove: h(opp.b), shirt: oppShirt, skin: 2, whiskers: "stubble", hair: HAIRS[1],
    }) : this.lookFor(team, !road, {
      helmet: true, capTex: homeCap, lid: lidCol, lidSpec: hel[0], lidShin: hel[1], bat: c.gear.bat, batSpec: c.gear.batSpec, cleats: c.gear.cleats, batGlove: c.gear.gloves || h(team.b), shirt: homeShirt, stance: c.face?.stance, ...mine, ...(c.gear.wear ? { sleeve: c.gear.wear.sleeve ? h(team.b) : null, guard: c.gear.wear.guard ? V.add(V.mul(h(team.a), 0.5), [0.01, 0.01, 0.012]) : null, sticker: c.gear.wear.stickers, pantEnd: c.gear.wear.socks ? 0.6 : undefined } : null),
    }), { role: "batter", face: true });
    const fld = top ? team : opp;
    // everyone else wears one too: seven fielders and three runners, no two alike on a club
    const NUMS = [3, 5, 8, 11, 16, 22, 25, 31, 34, 41], catNum = 6 + digits % 39, numOf = (k, off) => { const n = NUMS[(k * 3 + off) % 10] + (off % 4); return n === Number(c.number ?? 27) || n === catNum ? 70 + k : n; };
    const fieldShirt = (k) => numbered(numOf(k, digits), fld, top ? front : oppFront, true);
    const runShirt = (k) => numbered(numOf(k + 7, digits + 1), top ? opp : team, top ? oppFront : front, true);
    const oppLook = (k) => this.lookFor(fld, top !== road, { // whoever is in the field
      mitt: true, pantEnd:[.66,.75,.82][k%3], shirt: top ? runnerShirt : oppShirt, capTex: top ? homeCap : oppCap, skin: k % SKINS.length, lid: h(fld.a),
      faceWidth: [0.279, 0.296, 0.286, 0.302][k % 4], faceHeight: [0.455, 0.438, 0.448][k % 3],
      whiskers: [null, "stubble", "horseshoe"][k % 3], hair: HAIRS[k % HAIRS.length],
    });
    this.pitcher = new Person(this, Object.assign(oppLook(2), { hair: HAIRS[0], whiskers: "stubble", shirt: pitcherShirt }), { role: "pitcher", face: true });
    this.catcher = new Person(this, Object.assign(oppLook(3), { helmet: true, mask: true, chest: h(fld.a), shirt: catcherShirt, whiskers: null }, c.you === 8 ? { ...mine, skin: SKINS[mine.skin], shirt: homeShirt } : null), { role: "catcher", face: true });
    // the plate umpire: a powder-blue shirt over his chest protector, heather-grey slacks, black cap, mask and shoes
    this.ump = new Person(this, { jersey: [0.3, 0.45, 0.66], pants: [0.2, 0.205, 0.215], under: [0.3, 0.45, 0.66], socks: [0.015, 0.015, 0.018], cleats: [0.012, 0.012, 0.014], skin: SKINS[1], hair: [0.05, 0.04, 0.035], lid: [0.012, 0.013, 0.018], lidSpec: 0.2, lidShin: 20, mask: true, chest: [0.3, 0.45, 0.66] }, { role: "ump", face: true });
    this.fielders = [];
    for (let k = 0; k < 7; k++) this.fielders.push(new Person(this, Object.assign(oppLook(k + 4), { shirt: fieldShirt(k) }, k === c.you ? { ...mine, skin: SKINS[mine.skin], faceWidth: undefined, faceHeight: undefined, shirt: homeShirt } : null), { role: "field", face: !c.preview }));
    // base runners: the club at bat, batting helmets on, one for each base
    const bat = top ? opp : team;
    this.runners = [0, 1, 2].map((k) => new Person(this, this.lookFor(bat, top === road, { helmet: true, capTex: top ? oppCap : homeCap, lid: h(bat.a), shirt: runShirt(k), skin: (k + 1) % SKINS.length, batGlove: h(bat.b), whiskers: k === 1 ? "stubble" : null, hair: HAIRS[(k + 3) % HAIRS.length] }), { role: "field", face: !c.preview, shadow: true }));
    // Reuse the home roster's materials across at-bats, including replays.
    // The menu only shows the first hitter. A game builds the full roster.
    this.lineupFaces = (c.preview ? [this.batter] : [this.batter, ...this.runners]).map((player,i) => ({
      head: player.head.mat, hair: player.hair.mat, skin: player.neck.mat,
      faceWidth: [.288,.299,.282,.293][i], faceHeight: [.45,.44,.456,.447][i]
    }));
    this.runners.forEach((p) => p.hide(true));
    // two of the home club's reserves, caps on, for the look past them from the dugout (railMates)
    this.reserves = this.parkTier ? [] : [0, 1].map((k) => new Person(this, this.lookFor(team, !road, { capTex: homeCap, lid: h(team.a), shirt: numbered(numOf(k + 4, digits + 2), team, front), skin: [4, 2][k], build: ["regular", "lean"][k], inches: [73, 76][k], whiskers: [null, "stubble"][k], hair: HAIRS[[2, 1][k]], faceWidth: [0.286, 0.296][k], faceHeight: 0.448 }), { role: "mate", face: !c.preview }));
    this.reserves.forEach((p) => p.hide(true)); this.railOn = false;
    this.people = [this.batter, this.pitcher, this.catcher, this.ump, ...this.fielders, ...this.runners, ...this.reserves];
    for (const player of this.people) {
      player.drawables = Object.values(player).filter(item => item?.mesh?.vao);
      for (const item of player.drawables) item.who = player;
    }
    this.cast = this.items.slice(before);
    this.gear = c.gear;
  };

  Object.assign(SP,root.DingersFielding);
  /* ---------- base runners ----------
     Rules feet. Bases in order: home, first, second, third, home. A runner takes a lead toward the next base and
     leans in with each pitch; on a ball in play everyone runs to where the rules put them (a fly ball out holds them
     until the catch). A runner who is put out goes to the next base and then leaves the field. */
  const {BASES, LEAD, along, roundBag, baseStride, dugout, planRuns}=root.DingersRunning;
  /* The home club has the first-base dugout, the visitors the third-base one. A visitor who has just crossed the plate comes
     round behind it, a tight half turn to his right, and jogs up the other line. Feet after the plate, like dugout(). */
  const TURN=5, ARC=TURN*Math.PI*.75, GREET=94; // GREET: where he pulls up, on the grass in front of his own bench
  const visitorsDugout=d=>{
    if(d<ARC) { const a=Math.PI*.75+d/TURN, c=TURN*Math.SQRT1_2; return [-c-TURN*Math.cos(a), -c+TURN*Math.sin(a)]; }
    const x=d-ARC, x0=-TURN*Math.SQRT1_2, y0=x0-TURN; return [x0-x, y0+.00138*x*x];
  };
  // the same head, smiling a little (lips together up to halfway) or shouting for joy: eight steps between the two, each made the first time it is needed
  SP.joyHead = function (k, profile=0) {
    const n = Math.round(clamp(k, 0, 1) * 8); if (!n && !profile) return this.m.head;
    const all = this.m.joy || (this.m.joy = []), v = n / 8; const index = profile*9+n;
    return all[index] || (all[index] = this.r.mesh(headGeo(profile ? 88 : 132, profile ? 72 : 104, { profile, smile: 0.14 + 0.86 * v, open: sm((v - 0.5) / 0.5) })));
  };
  SP.placeRunners = function (on) {
    this.runPlan = null; this.runKey = null;
    (this.runners || []).forEach((p, i) => {
      const b = i + 1, here = !!on[i];
      p.hide(!here); p.rs = here ? { b, d: LEAD[b], at: along(b, LEAD[b]), ph: 0, vk: 0, yaw: null, gone: false } : null;
    });
  };
  // where everyone on base goes. A fly ball out sends them back to the bag until the catch; with two outs they go on contact
  SP.planRuns=planRuns;
  // How a runner goes from his stride into the slide (animation.js) and, if he is safe, back up onto his feet. The front ankle
  // follows the original path to the bag, so only the pose changes, never where he is or when he gets there.
  const intoSlide = (run, u) => lerpPose(run, slidePose(u), sm(u / 0.3)), outOfSlide = (run, v) => { // the back foot pushes off where it is, then steps up beside the bag: it is picked up, not dragged
    const k = sm((v - 0.5) / 0.5), q = lerpPose(popPose(v / 0.62), run, k); q.footR = V.add(q.footR, [0, 0.36 * Math.sin(Math.PI * k), 0]); return q; };
  SP.runPlay = function (st, dt) {
    if (!this.runners) return;
    // a walk plays out like a ball in play with nothing to field: forced runners jog up a base
    const wk = st.walk, bb = st.bb && !st.bb.foul && st.bb.rb ? st.bb : wk ? { rb: wk.rb, ra: wk.ra, runs: wk.runs, reach: true, out: false, ground: true, dur: 0, walk: true } : null;
    const key = bb ? (bb.walk ? "w" + wk.key : `${bb.to.x}|${bb.to.y}|${bb.dur}`) : null;
    if (key !== this.runKey && !key && this.runPlan) {
      // the play is over on screen (the result card is up) but runners may still be on their way: let them finish
      // where the play sends them, never drift back to the bag they started from (a run scored would back away from home)
      this.runKey = key; this.runPlan.free = true; this.runPlan.elapsed = this.runPlan.lastT ?? (this.time-this.runPlan.t0);
    } else if (key !== this.runKey) {
      this.runKey = key; this.runPlan = null;
      if (bb) { // match runners (lead first) to where the rules say they end up
        const rp = this.runPlan = this.planRuns(bb), pl = this.play; rp.t0 = this.time;
        if (bb.trot) rp.speed = 22; // the showcase homer is a trot, not a sprint
        // a runner who is out gets to the bag just after the throw does
        if (pl && !bb.walk) for (const b in rp.plan) { const g = rp.plan[b], t = g.out && pl.throws.find((q) => q.to === g.to); if (t) g.speed = clamp(((g.to - b) * 90 - LEAD[b]) / (t.arr + 0.15 - rp.wait), 14, 29); }
      }
    }
    const rp = this.runPlan, ballClock = bb && !bb.walk && bb.dur;
    let T = 0, rdt = dt; // runners run on the ball's clock too (see fieldPlay)
    if (rp) { T = rp.free ? (rp.elapsed+=dt) : ballClock ? (bb.playTime ?? Math.max(0, bb.u) * Math.max(0.6, bb.dur / 1000)) : (wk?.playTime ?? this.time - rp.t0);
      if (ballClock) { rdt = clamp(T - (rp.lastT ?? 0), 0, 20); rp.lastT = T; } }
    this.runners.forEach((p, i) => {
      const r = p.rs; if (!r || r.gone) return;
      const b = i + 1, go = rp && rp.plan[b] && T > rp.wait && T < rp.until;
      let moving = false, dir = null;
      if (go) {
        const pl = rp.plan[b], end = (pl.to - b) * 90 - (pl.stranded ? 16 : 0), full = (pl.speed || rp.speed) * Math.min(rdt,T-rp.wait);
        // the first strides build up speed; the ground lost is made up on the way, so he still arrives when the play says
        r.go = (r.go || 0) + rdt; const push = r.d < end ? .25 + .75 * sm(r.go / .2) : 1; let step = full * push;
        r.owed = (r.owed || 0) + full - step; if (push === 1 && r.owed > 0) { const back = Math.min(r.owed, full * .35); step += back; r.owed -= back; }
        let exitDt=rdt;
        if(pl.to===4 && !pl.out && step>end-r.d && r.d<end){
          // A broadcast cut may span home plate. Carry each scorer's own
          // remaining travel into foul ground instead of stacking them.
          const extra=(step-(end-r.d))/(pl.speed||rp.speed);
          if(extra>.1){ r.d=end; r.at=[0,0]; exitDt=extra; }
        }
        const travel = Math.min(step, Math.max(0,end-r.d));
        if (r.d < end) { const was = r.at; r.d += travel; r.at = roundBag(along(b,r.d),90*b+r.d,b,pl.to); dir = [r.at[0] - was[0], r.at[1] - was[1]]; moving = true;
          const ph0 = r.ph; r.ph = advanceGait(r.ph, travel, bb && bb.trot ? 0.55 : 0.85);
          if (Math.floor(ph0 / Math.PI) !== Math.floor(r.ph / Math.PI) && this.surface(r.at[0], r.at[1]) === "dirt") this.dust(P(r.at[0], r.at[1], 0), 2, { a: 0.28, size: 1, speed: 1.2, up: 0.8, life: 0.7 }); // spikes kicking up the base path
          if (r.d >= end && !pl.out && pl.to < 4) { const d2 = dir ? V.norm(P(dir[0], dir[1], 0)) : [0, 0, 0]; this.dust(P(r.at[0], r.at[1], 0), 12, { a: 0.45, size: 1.7, speed: 3, up: 1.4, dir: V.mul(d2, 4) }); } } // pulling up at the bag
        else if(pl.stranded){r.gone=true;p.hide(true);return;}
        else if (pl.to===4 && !pl.out) {
          // Continue through home, then turn into foul ground at the first-base dugout.
          r.exit=(r.exit||0)+exitDt*17;
          if(r.exit>=100){r.gone=true;p.hide(true);return;}
          const old=r.at;
          r.at=this.guestsUp()?visitorsDugout(r.exit):dugout(r.exit);
          dir=[r.at[0]-old[0],r.at[1]-old[1]];
          r.ph=advanceGait(r.ph,exitDt*17,.65); moving=true;
          r.slide=Math.max(0,(r.slide||0)-rdt*3);
          r.skid=false;
        } else if(pl.out) {
          r.doneT ??= T;
          if(T-r.doneT>.85){r.gone=true;p.hide(true);return;}
        }
        if (!r.exit && !st.reducedMotion && (pl.out || (rp.tag && pl.to === 4))) {
          const remaining = end - r.d;
          r.slide = clamp(1 - remaining / 14, 0, 1);
          if (r.slide > .62 && !r.skid) {
            r.skid = true;
            if(p.pantsS)p.pantsS.mat.p[3]=.25;
            this.dust(P(r.at[0],r.at[1],.12),18,{a:.4,size:1.5,speed:3,up:1.25,life:.48});
          }
        }
        if(!end && r.d>0){r.d=Math.max(0,r.d-rdt*10);r.at=along(b,r.d);}
      } else if (rp && rp.tag && T <= rp.wait && r.d > 0.2) { // a fly ball: back to the bag, ready to tag up
        const was = along(b, r.d), step = Math.min(r.d, 24 * rdt); r.d -= step; r.at = along(b, r.d); r.ph = advanceGait(r.ph, step, .85);
        if (step > 0) { dir = [r.at[0] - was[0], r.at[1] - was[1]]; moving = true; }
      } else if (!rp) { // the lead: a shuffle off the bag as the pitch comes, then back
        const want = LEAD[b] + (st.s != null ? 3.5 : st.wind ? 2 * st.wind : 0);
        r.d += clamp(want - r.d, -8 * dt, 8 * dt); r.at = along(b, r.d);
      }
      r.vk = lerp(r.vk, moving ? 1 : 0, 1 - Math.exp(-dt * 10));
      // face where he runs; standing, square to the plate side of the infield with the pitcher in view
      const nb = BASES[Math.min(4, b + 1)], face = dir || [-r.at[0] * 0.6 + (nb[0] - r.at[0]) * 0.1, 60.5 - r.at[1]];
      const fw = P(face[0], face[1], 0), want = Math.atan2(fw[0], fw[2]), cur = r.yaw == null ? want : r.yaw;
      let dy = want - cur; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      if (!go) { r.go = 0; r.owed = 0; }
      if (!r.skid) r.yaw = cur + clamp(dy * (1 - Math.exp(-dt * 10)), -12 * dt, 12 * dt);
      // Give the defender fielding the ball the right of way between bags.
      // Only the displayed stride changes. The base clock and tag positions stay exact.
      const defender = this.play && this.fielders?.[this.play.who];
      let lane = 0;
      if (go && defender && T < this.play.grab + .3 && !r.exit && !r.slide && r.d > 5 && r.d < 83) {
        const gap = Math.hypot(r.at[0]-defender.pos[0],r.at[1]+defender.pos[2]);
        lane = -4.0*sm((13-gap)/9)*sm((this.play.grab+.3-T)/.40)*sm((r.d-5)/6)*sm((83-r.d)/6);
      }
      const toward = [0,1,1,-1][b];
      p.place(P(r.at[0]+toward*lane*.707, r.at[1]+(b===1?-1:1)*lane*.707, 0), r.yaw, false);
      const ready = readyPose(this.time + i * 0.9, 0.8);
      const rk = bb && bb.trot ? 0.55 : 0.85;
      const stride = r.vk > .05 ? lerpPose(ready, go && !r.exit ? baseStride(r.ph,rk,90*b+r.d,b,rp.plan[b].to,.8*(1-sm((r.go||0)/.7))) : runPose(r.ph,rk), clamp(r.vk*3,0,1)) : ready;
      if (moving && !r.ran) { r.off = p.carry(stride); r.offT = this.time; }
      r.ran = moving;
      const ease = r.off ? 1 - sm((this.time - r.offT) / 0.28) : 0, run = ease > 0 ? shed(stride, r.off, ease) : stride;
      p.pose(r.slide ? (r.exit ? lerpPose(run, slidePose(1), r.slide) : intoSlide(run, r.slide)) : run);
    });
  };

  // a jammed swing snaps the bat: he follows through with the handle while the barrel cartwheels toward the mound
  SP.breakBat = function () {
    const B = this.batter; if (!B || !B.bat || !B.batEnds || this.barrel) return;
    const a = B.batEnds[0], d = V.norm(V.sub(B.batEnds[1], a)), s = this.ab && this.ab.bh === "L" ? 1 : -1;
    B.bat.mesh = this.m.batHandle;
    const it = this.add(this.m.batBarrel, B.bat.mat, M.ident(), true), at = V.add(a, V.mul(d, 1.95));
    this.barrel = { it, p: at, d, v: V.add(P(s * 5, 27, 0), [0, 10, 0]), ax: V.norm([0.5 * s, 1, 0.25]), w: 11, bat: B.bat, rest: false };
    this.burst(V.add(a, V.mul(d, 1.1)), 26, { speed: 11, cols: [[0.75, 0.55, 0.32], [0.5, 0.34, 0.18]], g: 24, drag: 1.6, life: 0.7, size: 0.32, a: 1.4 }); // splinters
  };
  SP.flyBarrel = function (dt) {
    const b = this.barrel; if (!b) return;
    if (!b.rest) {
      b.v[1] -= 32 * dt; b.p = V.add(b.p, V.mul(b.v, dt));
      const t = b.w * dt, k = b.ax, d = b.d, c = Math.cos(t), s = Math.sin(t); // turn the barrel about its own axis of spin
      b.d = V.norm(V.add(V.add(V.mul(d, c), V.mul(V.cross(k, d), s)), V.mul(k, V.dot(k, d) * (1 - c))));
      if (b.p[1] < 0.12) { // it skips along the grass, flat, and stops
        b.p[1] = 0.12; b.d = V.norm([b.d[0], 0, b.d[2] || 0.01]); b.ax = [0, 1, 0]; b.w *= 0.6;
        b.v = Math.abs(b.v[1]) > 5 ? [b.v[0] * 0.55, -b.v[1] * 0.3, b.v[2] * 0.55] : [0, 0, 0]; if (!b.v[1]) b.rest = true;
      }
    }
    b.it.model = segment(b.p, V.add(b.p, b.d), 1); b.it.nm = null;
  };
  SP.mendBat = function () {
    const b = this.barrel; if (!b) return;
    this.barrel = null; b.bat.mesh = this.m.bat; const i = this.items.indexOf(b.it); if (i >= 0) this.items.splice(i, 1);
  };

  // the batter out of the box: down the line to the base the rules give him (a home run is a trot all the way round,
  // an out peels off past first). The bat is left lying by the plate.
  SP.batterRun = function (bb, dt, cheer) {
    const B = this.batter, r = this.bRun, R = this.ab && this.ab.bh !== "L", box = [R ? -3.2 : 3.2, 0.4];
    const to = { "1B": 1, "2B": 2, "3B": 3, HR: 4 }[bb.bk] || 1, hr = bb.bk === "HR", pl = bb.walk ? null : this.play, out = !bb.reach && !(pl && pl.force);
    if (!r.dropped && B.bat && B.batEnds) { // let go of the bat: it lands across the front of the box
      r.dropped = true; const L = V.len(V.sub(B.batEnds[1], B.batEnds[0]));
      const a = P(box[0] * 0.6 + 0.8, 2.4, 0.12), dir = V.norm(P(R ? 0.9 : -0.9, 0.45, 0));
      r.fall = { t0: this.time, a: B.batEnds[0], b: B.batEnds[1], to: a, dir, L };
      if (r.age > 0.8) r.fall.t0 -= 9; // joining a run already under way: the bat is down
    }
    if (r.fall && B.bat && !B.bat.hidden) { // it tumbles out of his hands, lands, and gives one small hop
      const w = r.fall, u = clamp((this.time - w.t0) / 0.42, 0, 1), hop = clamp((this.time - w.t0 - 0.42) / 0.2, 0, 1), m0 = V.lerp(w.a, w.b, 0.5), m1 = V.add(w.to, V.mul(w.dir, w.L / 2));
      const d0 = V.norm(V.sub(w.b, w.a)), d1 = V.norm(V.add(V.lerp(d0, w.dir, sm(u)), [0, 0.5 * Math.sin(Math.PI * u), 0])), mid = V.lerp(m0, m1, u);
      mid[1] = lerp(m0[1], m1[1], u * u) + 0.55 * u * (1 - u) + 0.13 * Math.sin(Math.PI * hop);
      mid[1] = Math.max(mid[1], 0.12 + Math.abs(d1[1]) * w.L / 2);
      B.bat.model = segment(V.sub(mid, V.mul(d1, w.L / 2)), V.add(mid, V.mul(d1, w.L / 2)), 1); B.bat.nm = null;
      if (u >= 1 && !w.hit && this.time - w.t0 < 2) { w.hit = true; this.dust(m1, 4, { a: 0.25, size: 0.7, speed: 1.6, up: 0.8, life: 0.5 }); }
      if (hop >= 1) r.fall = null;
    }
    const end=to*90+(out?14:0),top=bb.walk?15:hr?20:25;
    // Use the last few feet to brake, even when a dropped frame spans the cut.
    let strideDt=dt;
    if (bb.playTime!=null && !out && !bb.trot && !r.exit) {
      const progress=Math.max(0,bb.playTime-.32)*top;
      const left=end-progress;
      const distance=hr || left>=9 ? progress : end-9*Math.pow(Math.max(0,(7+left)/16),16/9);
      strideDt=Math.max(0,Math.min(end,distance)-r.d)/top;
    }
    const sp = r.leg!=null ? 26 : bb.trot ? 24 : out && pl ? (pl.air && pl.T > pl.grab ? 16 : pl.beat ? clamp(90 / (pl.beat + 0.2 - 0.32), 16, 28) : 26) : top; // a showcase homer trots; an out eases up once the ball is caught
    let at, dir = null;
    if (r.d < end) { const was = dt>.35 ? along(0,Math.max(0,Math.min(end,r.d+sp*strideDt)-.3)) : r.at || box;
      const brake=bb.playTime!=null || hr || out || bb.walk ? 1 : .4+.6*sm((end-r.d)/9);
      const step=Math.min(end-r.d,sp*brake*strideDt); r.d += step; r.ph = advanceGait(r.ph, step, bb.trot ? 0.7 : hr ? 0.7 : 0.9); at = null; dir = was; }
    // the first stretch starts from the batter's box, not the plate
    const d = r.d, k = clamp(d / 90, 0, 1);
    const line = (d) => { const k = clamp(d / 90, 0, 1), at = d <= 90 ? [lerp(box[0], 63.6, k) + (out && d > 70 ? (d - 70) * 0.06 : 0), lerp(box[1], 63.6, k)] : out ? [64.8 + (d - 90) * 0.7, 63.6 + (d - 90) * 0.15] : along(1, d - 90); return out ? at : roundBag(at, d, 0, to); };
    at = line(d);
    if (dir && dt > .35) { dir = line(Math.max(0, d - .3)); r.yaw = null; } // the picture cut ahead: he is already running the way he's going
    if(r.d>=end && (hr || out)){
      dir=r.at || at;
      const exitDt = r.exit ? dt : Math.min(dt,.05);
      const guest=hr && this.guestsUp(), met=guest && !this.parkTier && !this.ab.top; // his own bench is out to meet him
      r.exit=Math.min(met?GREET:100,(r.exit||0)+exitDt*17);
      at=hr?(guest?visitorsDugout:dugout)(r.exit):[at[0]+.39*r.exit,at[1]-.65*r.exit];
      r.ph=advanceGait(r.ph,exitDt*17,.7);
      if(r.exit>=100) B.hide(true);
      r.met=met && r.exit>=GREET ? (r.met||0)+dt : 0;
    }
    const moving = dir && Math.hypot(at[0] - dir[0], at[1] - dir[1]) > 1e-3;
    const face = moving ? [at[0] - dir[0], at[1] - dir[1]] : r.met ? [-.5, .86] : [-at[0], 60.5 - at[1]];
    r.at = at; r.vk = lerp(r.vk, moving ? (hr ? 0.6 : 1) : 0, 1 - Math.exp(-dt * 10));
    const fw = P(face[0], face[1], 0), want = Math.atan2(fw[0], fw[2]), cur = r.yaw == null ? want : r.yaw;
    let dy = want - cur; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if ((moving || r.leg == null) && !(r.dust && (r.recover||0)<.25 && !moving)) r.yaw = cur + dy * (1 - Math.exp(-dt * 12)); // in the replay he holds his line across the plate
    B.look.flapSide = R ? 1 : -1; // in the box a left-handed hitter is a mirror image; on the bases he isn't, so his flap moves with him
    B.place(P(at[0], at[1], 0), r.yaw, false);
    const ready = readyPose(this.time, 0), bk = bb.trot || hr ? 0.7 : 0.9;
    if (!out && !hr) {
      ready.pelvis=[-.24,3.58+.012*Math.sin(this.time*2),-.27]; ready.kneeOut=.14; // his weight over both feet
      ready.footL=[.17,.02,0]; ready.footR=[-.69,.02,-.22];
      ready.lean=.12; ready.gHand=[.86,2.94,.35]; ready.tHand=[-.86,2.94,.35];
      if(d>=end && !bb.walk && !this.calm && cheer==null) { // safe: a few claps, then a finger to the dugout
        const t=r.glad=(r.glad||0)+dt;
        if (to===2) {
          // Stand up from the slide, then acknowledge the bench with a compact pump.
          const lift=sm((t-.62)/.34)*(1-sm((t-1.69)/.52));
          const pull=sm((t-.96)/.22)*(1-sm((t-1.18)/.36));
          ready.tHand=V.lerp(ready.tHand,[-1.04,5.18-.85*pull,1.02],lift);
          ready.chestYaw+=.17*lift;
          ready.head+=.31*lift;
          ready.lean+=.08*pull;
        } else {
          const on=sm((t-.7)/.3), clap=on*(1-sm((t-2.3)/.3)), point=sm((t-2.4)/.35)*(1-sm((t-4)/.5)), beat=.5+.5*Math.cos(t*17);
          ready.gHand=V.lerp(ready.gHand,[.1+.34*beat,4.02,1.02],clap); ready.tHand=V.lerp(V.lerp(ready.tHand,[-.1-.34*beat,4.02,1.02],clap),[-1.35,5.1,1.15],point);
          ready.head+=.3*point; ready.nod=(ready.nod||0)-.05*clap;
        }
      }
    }
    if(r.met) { // both hands up for the two who came out to him, then a breath
      const up=sm(r.met/.3)*(1-sm((r.met-2.6)/.7)), t=this.time*7.4, tap=.2*Math.max(0,Math.sin(t));
      ready.pelvis=[0,3.3,0]; ready.lean=.06; ready.kneeOut=.2; ready.footL=[.5,0,.1]; ready.footR=[-.5,0,-.12];
      ready.gHand=V.lerp([.86,2.94,.35],[1.18,5.3+tap,1.25],up); ready.tHand=V.lerp([-.86,2.94,.35],[-1.18,5.3-tap+.1,1.25],up); ready.nod=.06;
    }
    const push=r.exit || bb.trot || hr || bb.walk ? 0 : 1-sm(d/20);
    const running=out || r.exit ? runPose(r.ph,bk,0,push) : baseStride(r.ph,bk,d,0,to,push);
    const stride=lerpPose(ready,running,sm(r.vk*1.45));
    // Release the high finish into the first arm pump.
    if(d<6 && !bb.walk){
      const unwind=1-sm(d/6), side=R?1:-1;
      stride.chestYaw+=side*.56*unwind;
      stride.gHand=V.lerp(stride.gHand,[1.08,4.86,.86],unwind);
      stride.tHand=V.lerp(stride.tHand,[-.87,4.55,1.09],unwind);
    }
    if(d<7){
      const push=1-sm(d/7);
      stride.head+=(R?-.42:.42)*push;
    }
    if(hr && !this.calm){
      const style=(this.ab?.bi||0)%3, arc=sm((d-65)/12)*(1-sm((d-278)/14));
      stride.lean*=1-arc*[.48,.25,.64][style];
      stride.head+=arc*[.24,-.26,.12][style];
      const salute=sm((d-249)/10)*(1-sm((d-273)/10));
      stride.gHand=V.lerp(stride.gHand,[[1.25,5.84,.74],[.46,4.48,.83],[1.92,4.78,.55]][style],salute);
      // Reach toward the waiting teammate on the foul side of third.
      const five=this.welcoming?sm((d-345)/9)*(1-sm((d-357)/3)):0;
      stride.tHand=V.lerp(stride.tHand,[-1.84,5.45,.33],five);
    }
    if (cheer != null) {
      const lift = sm(cheer/.35), pump = sm((cheer-.36)/.25) - sm((cheer-.61)/.24);
      stride.tHand = V.lerp(stride.tHand, [-1.04,6.32-.95*pump,.52],lift);
      if(bb.walkoff) {
        stride.gHand=V.lerp(stride.gHand,[1.1,6.1+.32*pump,.68],lift);
        stride.chestYaw+=.28*pump;
      }
      stride.lean *= 1-.75*lift;
      stride.head += .32*lift;
      stride.tilt += .07*lift;
    }
    if(!out && !hr && !bb.walk) {
      const glance=sm((d-9)/14)*(1-sm((d-43)/15));
      stride.head+=.58*glance;
      if(to>1 && bb.playTime!=null && !bb.quick && !r.exit) {
        const skid=clamp(1-(end-d)/13,0,1);
        r.recover=(r.recover||0)+(d>=end ? (this.playDt||0) : 0);
        const up=clamp((r.recover-.03)/.5,0,1);
        if(skid>.62 && !r.dust){
          r.dust=true;
          if(B.pantsS)B.pantsS.mat.p[3]=.25;
          const spray=P(Math.sin(r.yaw)*3,-Math.cos(r.yaw)*3,0);
          for(let j=0;j<3;j++) this.dust(V.sub(P(at[0],at[1],.16),V.mul(spray,j*.53)),6,
            {dir:spray,a:.46-j*.085,size:1.1+j*.22,speed:2.7,up:1.4-j*.3,life:.56});
        }
        if(skid>0 && up<1) return B.pose(up>0 ? outOfSlide(stride,up) : intoSlide(stride,skid));
      }
    }
    // out of the swing and into the run in one movement
    if (r.leg == null && r.off === undefined) { r.off = bb.walk ? null : B.carry(stride); r.offT = this.time; }
    const ease = r.off ? 1 - sm((this.time - r.offT) / 0.3) : 0;
    B.pose(ease > 0 ? shed(stride, r.off, ease) : stride);
  };

  // where the fielders stand: standard, a pull shift, the infield in, or no-doubles depth
  SP.setAB = function (ab) {
    for(const p of [this.batter,...(this.runners||[])]) if(p?.pantsS) p.pantsS.mat.p[3]=.5;
    this.ab = ab; this.departure=null; this.bRun=null; this.batter.hide(false);
    const face = this.lineupFaces[(ab.bi || 0) % this.lineupFaces.length];
    const hitter = this.batter;
    hitter.head.mat = face.head;
    hitter.hair.mat = face.hair;
    hitter.neck.mat = hitter.earL.mat = hitter.earR.mat = face.skin;
    hitter.look.faceWidth = face.faceWidth;
    hitter.look.faceHeight = face.faceHeight;
    const pullSide = ab.bh === "R" ? -1 : 1; // RHH pull to the left side (-x)
    let pos = [[60, 88], [32, 138], [-32, 138], [-60, 88], [-150, 248], [0, 303], [150, 248]];
    if (ab.shift === "shift") pos = [[pullSide * -55, 95], [pullSide * 8, 144], [pullSide * 42, 138], [pullSide * 72, 98], [pullSide * 146, 256], [pullSide * 36, 300], [pullSide * -140, 252]];
    if (ab.shift === "in") pos = [[52, 72], [20, 92], [-20, 92], [-52, 72], [-140, 228], [0, 268], [140, 228]];
    if (ab.shift === "deep") pos = [[62, 86], [34, 142], [-34, 142], [-62, 86], [-168, 272], [0, 328], [168, 272]];
    if (ab.runners && ab.runners[0] && ab.shift !== "shift") { pos[0] = [69, 60]; if (ab.shift !== "in") { pos[1] = [31, 132]; pos[2] = [-31, 132]; } } // the first baseman holds the runner on, and the middle comes in to double-play depth
    this.fieldHome = pos.map((q) => q.slice());
    this.fielders.forEach((p, i) => { const [x, f] = pos[i]; const w = P(x, f, 0); p.place(w, Math.atan2(-w[0], -w[2]), false); p.fs = null; });
    this.play = null; this.playKey = null; this.resting=false;
    this.placeRunners(ab.runners || [0, 0, 0]);
    const R = ab.bh === "R";
    this.batter.place(P(R ? -3.2 : 3.2, 0.4, 0), R ? Math.PI / 2 : -Math.PI / 2, !R); // a step off the plate keeps the sightline open
    this.batter.look.flapSide = 1;
    this.battery(ab);
    this.ump.place(P(R ? 0.3 : -0.3, -6.1, 0), Math.PI, false);
  };

  /* ---------- jumbotron and ribbon ---------- */
  SP.board = function (b) {
    const key = JSON.stringify(b);
    if (key === this.boardKey) return; this.boardKey = key;
    this.boardB = b; this.boardFx = b.dinger ? { t0: this.time, last: -1 } : null;
    this.drawBoard(b, 0);
  };
  SP.drawBoard = function (b, ft) {
    const c = this.boardCv, x = c.getContext("2d"), W = c.width, H = c.height, A = this.teamAs || this.teamA, B = this.teamBs || this.teamB;
    const css = (v, k) => typeof v === "string" && !k ? v : `rgb(${(v[0] * 255 * (k || 1)) | 0},${(v[1] * 255 * (k || 1)) | 0},${(v[2] * 255 * (k || 1)) | 0})`;
    x.fillStyle = "#02040a"; x.fillRect(0, 0, W, H);
    x.textAlign = "center"; x.textBaseline = "middle";
    if (b.dinger) { // a home run: sunburst rays turning behind DINGER!, flashing between the club's two colours
      const fl = Math.floor(ft * 4) % 2, bg = fl ? B : A, fg = fl ? A : B;
      x.fillStyle = css(bg, typeof bg === "string" ? 0 : 0.9); x.fillRect(0, 0, W, H);
      x.save(); x.translate(W / 2, H / 2 + 4); x.rotate(ft * 0.6); x.fillStyle = css(fg, typeof fg === "string" ? 0 : 0.9); x.globalAlpha = 0.55;
      for (let k = 0; k < 16; k++) { x.rotate((Math.PI * 2) / 16); x.beginPath(); x.moveTo(0, 0); x.lineTo(400, -38); x.lineTo(400, 38); x.closePath(); x.fill(); }
      x.restore();
      const pop = 1 + 0.16 * Math.max(0, 1 - ft * 2.2) * Math.cos(ft * 18), sz = 104 * Math.min(1, 0.4 + ft * 3) * pop;
      x.save(); x.translate(W / 2, H / 2 - 8); x.rotate(-0.06); x.font = `italic 900 100px ${DISPLAY}`;
      const fit = Math.min(1, (W - 70) / x.measureText("DINGER!").width); x.font = `italic 900 ${(sz * fit) | 0}px ${DISPLAY}`;
      x.lineWidth = 12; x.strokeStyle = "#000"; x.strokeText("DINGER!", 0, 0); x.fillStyle = "#fff"; x.fillText("DINGER!", 0, 0); x.restore();
      if (b.sub) { x.fillStyle = "#000"; x.fillRect(0, H - 34, W, 34); x.font = `800 24px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.sub, W / 2, H - 16); }
      // stars twinkling round the edge
      for (let k = 0; k < 18; k++) { const a = k * 2.4 + ft * 0.8, on = Math.sin(ft * 9 + k * 1.7) > 0.2; if (!on) continue;
        x.fillStyle = "#fff"; x.beginPath(); x.arc(W / 2 + Math.cos(a) * 230, H / 2 + Math.sin(a) * 92, 4, 0, 7); x.fill(); }
    } else if (b.big) {
      x.fillStyle = css(A, 0.9); x.fillRect(0, 0, W, H);
      x.fillStyle = css(B); x.fillRect(0, H - 26, W, 26); x.fillRect(0, 0, W, 10);
      x.font = `italic 900 ${b.big.length > 9 ? 68 : 88}px ${DISPLAY}`;
      x.lineWidth = 8; x.strokeStyle = "#000"; x.strokeText(b.big, W / 2, H / 2 - 6, W - 30); x.fillStyle = "#fff"; x.fillText(b.big, W / 2, H / 2 - 6, W - 30);
      if (b.sub) { x.font = `800 22px ${DISPLAY}`; const v = typeof B === "string" ? [1, 3, 5].map((i) => parseInt(B.slice(i, i + 2), 16) / 255 || 0) : B; x.fillStyle = 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2] > 0.5 ? "#000" : "#fff"; x.fillText(b.sub, W / 2, H - 13, W - 24); }
    } else {
      const head=x.createLinearGradient(0,0,W,0);
      head.addColorStop(0,css(A,.9)); head.addColorStop(.66,"#071024"); head.addColorStop(1,"#111c2e");
      x.fillStyle=head; x.fillRect(0,0,W,46);
      x.fillStyle=css(B); x.fillRect(0,44,W,2);
      x.save(); x.transform(1,0,-.32,1,0,0);
      for(let j=0;j<4;j++){ x.globalAlpha=.67-j*.14; x.fillRect(221+12*j,0,7,44); }
      x.restore();
      x.font = `italic 900 36px ${DISPLAY}`; x.textAlign = "left"; x.fillStyle = "#fff"; x.fillText("DINGERS", 14, 24);
      x.textAlign = "right"; x.font = `800 22px ${DISPLAY}`; x.fillStyle = css(B); x.fillText(b.no || "", W - 14, 25);
      if (b.count) {
        // left: the score, a row per club, visitors on top, a lamp per out. Right: the last pitch, how hard and what it was
        const [mph, kind] = b.mph ? b.mph.split(" MPH ") : [], rows = b.score && b.teams ? [1, 0] : [], X0 = rows.length ? 236 : 0, mid = (X0 + W) / 2;
        rows.forEach((t, k) => { const y = 54 + k * 50; x.fillStyle = "#04070f"; x.fillRect(10, y, 214, 46); x.fillStyle = b.teams[t][1]; x.fillRect(10, y, 10, 46);
          x.textAlign = "left"; x.font = `900 36px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.teams[t][0], 32, y + 25); x.textAlign = "right"; x.font = `900 46px ${DISPLAY}`; x.fillStyle = "#ffd54a"; x.fillText(String(b.score[t]), 212, y + 26); });
        if (rows.length) { x.textAlign = "left"; x.font = `800 22px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.inning || "", 14, 170); x.textAlign = "right"; x.fillStyle = "#b9c3d8"; x.fillText("OUT", 172, 170);
          for (let k = 0; k < 2; k++) { x.beginPath(); x.arc(188 + k * 24, 169, 8, 0, 7); x.fillStyle = k < b.outs ? "#e01800" : "#0a0f1c"; x.fill(); } }
        x.textAlign = "center"; x.font = `800 20px ${DISPLAY}`; x.fillStyle = "#b9c3d8"; x.fillText(mph ? "LAST PITCH" : b.count !== "0-0" ? "THE COUNT" : "NOW PITCHING", mid, 66);
        x.fillStyle = "#fff";
        if (mph) {
          x.font = `900 92px ${DISPLAY}`; const w = x.measureText(mph).width; x.fillText(mph, mid - 26, 128);
          x.textAlign = "left"; x.font = `900 26px ${DISPLAY}`; x.fillStyle = "#ffd54a"; x.fillText("MPH", mid - 26 + w / 2 + 8, 150);
        } else if (b.count !== "0-0") {
          x.font = `900 78px ${DISPLAY}`;
          x.fillStyle = b.count === "3-2" ? "#ffd478" : "#ffffff";
          x.fillText(b.count, mid, 126, W-X0-24);
        } else {
          x.font = `italic 900 ${rows.length ? 44 : 58}px ${DISPLAY}`;
          x.fillText("FIRST PITCH", mid, 126, W - X0 - 24);
        }
        x.fillStyle = css(A, 0.55); x.fillRect(0, 186, W, 38);
        // Keep the bases and count visible while the radar reading is up.
        if (b.runners) {
          x.save();
          for (let base = 0; base < 3; base++) {
            x.save();
            x.translate(56 - base * 19, base === 1 ? 197 : 212);
            x.rotate(Math.PI / 4);
            x.fillStyle = b.runners[base] ? "#ffd54a" : "#111b2a";
            x.fillRect(-7,-7,14,14);
            x.strokeStyle = "#e4edff";
            x.lineWidth = 1.5;
            x.strokeRect(-7,-7,14,14);
            x.restore();
          }
          x.restore();
        }
        x.textAlign = "center"; x.font = `900 28px ${DISPLAY}`; x.fillStyle = "#fff";
        x.fillText(kind || (b.count === "3-2" ? "FULL COUNT" : "HERE IT COMES"), W / 2, 206, W - 160);
        if (mph) {
          x.textAlign = "right";
          if (b.count === "3-2") x.fillStyle = "#ffd478";
          x.fillText(b.count, W - 14, 206, 62);
        }
      } else if (b.msg) {
        x.textAlign = "center"; x.font = `italic 900 54px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.msg, W / 2, 130);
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
  // dust: soft clouds that hide what's behind them (negative alpha), drifting up and spreading as they fade
  const DUST = { dirt: [0.62, 0.38, 0.22], track: [0.4, 0.29, 0.21], grass: [0.24, 0.36, 0.16], chalk: [1.35, 1.35, 1.3] };
  SP.dust = function (at, n, o) {
    if(this.eco) n=Math.ceil(n*.55);
    o = o || {}; const col = DUST[o.kind || "dirt"];
    if(!this.eco && n>=10 && (!o.kind || o.kind==="dirt")) {
      // Fast grains fall back through the slower dust cloud.
      this.burst(at,9,{speed:4.4,lift:2.5,cols:[col,[.31,.15,.07]],g:26,drag:1.3,life:.36,size:.075,a:1.1});
    }
    if (o.kind === "grass") { // turf doesn't make a cloud: clippings and a little dirt fly up and drop straight back
      this.burst(at, this.eco ? 8 : 20, { speed: 4.2, lift: 3, cols: [[0.1, 0.2, 0.045], [0.17, 0.27, 0.07], [0.2, 0.14, 0.07]], g: 24, drag: 1.4, life: 0.5, size: 0.055, a: 1.1 }); return;
    }
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, sp = (o.speed || 4) * (0.3 + Math.random() * 0.7), dir = o.dir || [0, 0, 0];
      const v = [Math.cos(th) * sp + dir[0], (o.up || 1.5) * (0.4 + Math.random()), Math.sin(th) * sp + dir[2]];
      const k = 0.85 + Math.random() * 0.3;
      this.emit({ p: V.add(at, [(Math.random() - 0.5) * 0.6, 0.15 + Math.random() * 0.3, (Math.random() - 0.5) * 0.6]), v, g: -0.4, drag: o.drag || 3,
        life: (o.life || 1.1) * (0.6 + Math.random() * 0.7), size: (o.size || 1.6) * (0.7 + Math.random() * 0.6), col: col.map((c) => c * k), a: -(o.a || 0.5) });
    }
  };
  // what's underfoot at a spot on the field (x across, f out from the plate): the same layout the field shader paints
  SP.surface = function (x, f) {
    const r = Math.hypot(x, f), ang = Math.atan2(x, f) / D2R;
    if (Math.abs(ang) > 45.5 || f < -2) return r > 60 ? "track" : "dirt";            // foul ground near the plate is dirt
    if (Math.abs(Math.abs(ang) - 45) * D2R * r < 0.35 && f > 1) return "chalk";        // the foul lines
    if ((this.park ? S.parks.simWall(this.park, ang) : S.wall(ang)) - r < 15) return "track";
    if (Math.hypot(x, f - 60.5) < 9) return "dirt";                                    // the mound
    if (r < 13) return "dirt";                                                           // around the plate
    const inGrass = Math.abs(x) + Math.abs(f - 63.6) < 58;
    return Math.hypot(x, f - 60.5) < 95 && !inGrass ? "dirt" : "grass";
  };
  // a firework shell: it climbs from behind the outfield on a sparking trail, then breaks into one of several shapes
  const GOLD = [1, 0.72, 0.3], WHITE = [1, 0.96, 0.88];
  SP.firework = function (at, cols, kind) {
    const T = 1.05 + Math.random() * 0.25, y0 = 30, g = 32, vy = (at[1] - y0) / T + 0.5 * g * T;
    this.emit({ p: [at[0] + (Math.random() - 0.5) * 20, y0, at[2]], v: [(Math.random() - 0.5) * 6, vy, 0], g, drag: 0, life: T, size: 2.6, col: GOLD, a: 3, trail: 0.45,
      boom: (p) => this.breakShell(p, cols, kind || "peony") });
  };
  SP.breakShell = function (at, cols, kind) {
    const pick = () => cols[(Math.random() * cols.length) | 0], few = this.eco ? 0.5 : 1, N = (n) => Math.ceil(n * few);
    const any = () => { const th = Math.random() * 6.283, y = 2 * Math.random() - 1, k = Math.sqrt(1 - y * y); return [k * Math.cos(th), y, k * Math.sin(th)]; };
    const c = pick(), c2 = pick();
    // the break lights the whole park in its own colour, then its smoke hangs there and catches the next one
    const glow = kind === "willow" ? GOLD : c, fx = this.fx || (this.fx = [0, 0, 0]); for (let i = 0; i < 3; i++) fx[i] = Math.min(1.1, fx[i] + glow[i] * 0.55);
    this.emit({ p: at.slice(), life: 0.3, size: 95, col: V.lerp(glow, WHITE, 0.45), a: 0.85 });
    if (!this.eco) for (let i = 0; i < 7; i++) { const d = any(); this.emit({ p: V.add(at, V.mul(d, 24)), v: V.add(V.mul(d, 7), [5, -1.5, 0]), drag: 0.6, life: 3.8 + Math.random() * 1.5, size: 34 + Math.random() * 20, col: V.add(V.mul(glow, 0.13), [0.05, 0.045, 0.07]), a: -0.12 }); }
    if (kind === "ring") { // a clean ring round a small bright heart
      const tilt = 0.4 + Math.random() * 0.6, n = N(76);
      for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, v = [Math.cos(t) * 118, Math.sin(t) * 118 * tilt, Math.sin(t) * 118 * (1 - tilt)]; this.emit({ p: at.slice(), v, g: 13, drag: 1.35, life: 2.1, size: 3.4, col: c, a: 3.2, tail: 0.2 }); }
      for (let i = 0; i < N(50); i++) this.emit({ p: at.slice(), v: V.mul(any(), 46), g: 12, drag: 1.3, life: 1.6, size: 2.8, col: c2, a: 3, tail: 0.2 });
    } else if (kind === "willow") { // gold that hangs and weeps nearly to the roof line
      for (let i = 0; i < N(120); i++) this.emit({ p: at.slice(), v: V.add(V.mul(any(), 74 * (0.75 + Math.random() * 0.25)), [0, 14, 0]), g: 13, drag: 1.15, life: 3.6 * (0.8 + Math.random() * 0.4), size: 2.5, col: [1, 0.62, 0.2], a: 2.4, tail: 0.6, ember: 1 });
    } else if (kind === "crossette") { // big stars that each split in four
      for (let i = 0; i < 10; i++) { const th = (i / 10) * 6.283 + Math.random() * 0.3, v = [Math.cos(th) * 84, Math.sin(th) * 60, (Math.random() - 0.5) * 60];
        this.emit({ p: at.slice(), v, g: 12, drag: 0.8, life: 0.6, size: 4, col: c, a: 3.4, tail: 0.3,
          boom: (p) => { for (let k = 0; k < 5; k++) { const t2 = (k / 5) * 6.283 + th; this.emit({ p: p.slice(), v: [Math.cos(t2) * 52, Math.sin(t2) * 52, (Math.random() - 0.5) * 30], g: 14, drag: 1.2, life: 1.3, size: 3, col: c2, a: 3, tail: 0.16 }); } } }); }
    } else { // chrysanthemum: a full round sphere, each star drawing its own streak, the outer shell in one colour and the heart in another
      for (let i = 0; i < N(170); i++) this.emit({ p: at.slice(), v: V.mul(any(), 122 * (0.93 + Math.random() * 0.1)), g: 15, drag: 1.3, life: 2.2 * (0.85 + Math.random() * 0.3), size: 3, col: c, a: 3, tail: 0.27 });
      for (let i = 0; i < N(70); i++) this.emit({ p: at.slice(), v: V.mul(any(), 60), g: 12, drag: 1.4, life: 1.8, size: 2.7, col: c2, a: 3, tail: 0.2, tw: i % 3 ? 0 : 1 });
    }
  };
  // confetti: bright paper in the club's colours, tumbling down past the camera
  SP.confetti = function (n, o) {
    const cols = this.showCols || [GOLD, WHITE], e = this.cam.eye, f = V.norm(V.sub(this.cam.at, e)), far = (o && o.far) || 60;
    for (let i = 0; i < (this.eco ? n * 0.4 : n); i++) { const d = 11 + Math.pow(Math.random(), 1.6) * far, w = (Math.random() - 0.5) * d * 1.7;
      this.emit({ p: [e[0] + f[0] * d - f[2] * w, Math.max(e[1], 3) + 6 + Math.random() * 26, e[2] + f[2] * d + f[0] * w], v: [(Math.random() - 0.5) * 5, -2, (Math.random() - 0.5) * 5], g: 7, drag: 1.5, life: 6 + Math.random() * 3, size: 0.2 + Math.random() * 0.13, col: cols[(Math.random() * cols.length) | 0], a: -1, paper: Math.random() * 6.28 }); }
  };
  SP.stepParts = function (dt, start) {
    let n = start; const out = this.pts, keep = [], born = [], booms = [];
    for (const q of this.parts) {
      q.age += dt; if (q.age >= q.life) { if (q.boom) booms.push(q); continue; } keep.push(q);
      const k = Math.exp(-q.drag * dt), v = q.v, p = q.p; v[0] *= k; v[1] = v[1] * k - q.g * dt; v[2] *= k; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
      if (q.p[1] < 0.05 && q.g > 0) { q.p[1] = 0.05; q.v[1] *= -0.3; }
      const fade = 1 - q.age / q.life;
      let a = q.a * fade;
      if (q.tw) a *= Math.random() < 0.55 ? 1 : 0.12; // glitter: stars that flicker on and off
      if (q.trail && this.parts.length + born.length < 4200) born.push({ p: q.p.slice(), v: [(Math.random() - 0.5) * 3, -2 - Math.random() * 3, (Math.random() - 0.5) * 3], g: 4, drag: 2, life: q.trail * (0.5 + Math.random() * 0.5), age: 0, size: q.size * 0.55, col: q.col, a: q.a * 0.45 * fade });
      let col = q.col;
      if (q.paper != null) { // each scrap flashes as it turns over
        const t = Math.abs(Math.sin(q.age * 7 + q.paper)); a = -2 - ((q.age * 0.35 + q.paper) % 1) * 0.98 - Math.min(3, Math.floor(t * 4)); col = V.mul(col, 0.4 + 0.95 * t); q.p[0] += Math.sin(q.age * 3 + q.paper) * dt * 2.4;
      }
      if (q.tail) { // white hot at the break, then its colour, then an ember: with a streak drawn back along its path
        const hot = Math.max(0, 1 - q.age * 5), dim = fade * fade, L = q.tail * Math.min(1, q.age * 4), J = this.eco ? 3 : 8;
        a = q.a * (fade > 0.35 ? 1 : fade / 0.35); if (q.tw && Math.random() > 0.55) a *= 0.12;
        col = hot > 0 ? V.lerp(col, WHITE, hot) : col;
        for (let j = 1; j <= J && n < 15990; j++) { const t = (j / J) * L, k = 1 - j / (J + 1), g = 0.5 * q.g * t * t, drag = 1 + q.drag * t * 0.5;
          put(out, n * 8, q.p[0] - q.v[0] * t * drag, q.p[1] - q.v[1] * t * drag - g, q.p[2] - q.v[2] * t * drag, col[0], col[1] * (q.ember ? 0.7 + 0.3 * k : 1), col[2], a * k * k * (0.3 + 0.4 * dim), q.size * (0.45 + 0.5 * k)); n++; }
      }
      if (n < 15990) { put(out, n * 8, q.p[0], q.p[1], q.p[2], col[0], col[1], col[2], a, q.size); n++; }
    }
    this.parts = keep.concat(born);
    for (const q of booms) q.boom(q.p);
    return n - start;
  };
  // thousands of these a frame: written straight in, because throwaway lists here make the browser stop to clean up mid-play
  const put = (out, o, x, y, z, r, g, b, a, size) => { out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = r; out[o + 4] = g; out[o + 5] = b; out[o + 6] = a; out[o + 7] = size; };
  SP.point = function (n, p, col, a, size) { if (n >= 15990) return n; put(this.pts, n * 8, p[0], p[1], p[2], col[0], col[1], col[2], a, size); return n + 1; };

  root.installDingersCamera(SP,{V,P,S,BASES,D2R,lerp,sm,eio,clamp});

  /* ---------- per frame ---------- */
  /* st: { mode: 'home'|'play'|'result'|'day', ab, wind, post, s, swing, bb, catchAt, hit, take } */
  SP.pitchPoint = function (ab, s) {
    const w = S.pitchPos(ab, s), point = P(w.x, w.y, w.z);
    if (!this.pitcher || s >= 0.22) return point;
    const hand = this.pitcher.W(PF[0][1].tHand), start = S.release(ab);
    const offset = V.sub(hand, P(start.x, start.y, start.z));
    return V.add(point, V.mul(offset, 1 - sm(s / 0.22)));
  };
  // Run only during Career presentation shots. Keep the batting pose and timing independent.
  function ceremonyPose(shot, time) {
    const t = time - shot.t0;
    const hold = sm(t / .8) * (1 - sm((t - 2.6) / 1.1));
    const salute = shot.ceremony === "salute";
    const quiet = shot.personality === "quiet";
    const cheer = shot.ceremony === "victory" && !quiet;
    const wave = Math.sin(t * 5) * hold;
    const pose = readyPose(time, 0);
    pose.pelvis = [.09 * hold, 3.13 + .025 * Math.sin(t * 2), 0];
    pose.footL = [.6, 0, .12];
    pose.footR = [-.61, 0, -.15];
    pose.kneeOut = .22;
    pose.lean = .06;
    pose.head = .19 * Math.sin(t * 1.6);
    pose.nod = .14 * Math.sin(Math.min(1,t / 1.4) * Math.PI);
    pose.chestYaw = -.12 * hold;
    pose.gHand = V.lerp([.96, 2.85, .33], cheer ? [1.46, 5.94, .65] : [.52, 4, .91], hold);
    const hand = salute ? [-.56, 5.45, .86] : quiet ? [-1.1, 3.32, .71] :
      [-1.23 + .23 * wave, cheer ? 6.17 : 5.74, .72];
    pose.tHand = V.lerp([-.96, 2.85, .33], hand, hold);
    if(shot.ceremony==="cup"){
      const lift=sm((t-.32)/1.28);
      pose.head=pose.chestYaw=0;
      pose.nod=-.16*lift;
      pose.gHand=[.59,3.71+2.69*lift,1.62-.67*lift];
      pose.tHand=[-.59,3.71+2.69*lift,1.62-.67*lift];
    }else if (!salute && !quiet && !cheer) pose.palm = hold;
    return pose;
  }

  // The performance the current shot calls for, and how much of it shows: full while its shot is up, gone before a pitch
  // can be thrown at him. 0 the moment a ball is on its way, so a swing or a delivery is never touched.
  SP.perform = function (dt, st) {
    const s = this.shotState, live = s && !st.reducedMotion && !st.bb && st.s == null && !st.trot && st.mode === "play";
    let b = null;
    if (live && s.name === "opener") { const i = this.beat(); b = s.beats[i.i]; if (b) b = { who: b.who, act: b.act, t: i.t, w: 1 }; }
    else if (live && s.name === "walkup" && s.act) { const t = this.time - s.t0; b = { who: "bat", act: s.act, t, w: 1 - sm((t - (s.hold || 2) + 0.15) / 0.6) }; }
    if (b && b.act && b.w > 0) this.act = b;
    else if (this.act) { this.act.t += dt; this.act.w = st.s != null || this.act.act === "stroll" || this.shotState?.cut ? 0 : this.act.w - dt / 0.28; if (this.act.w <= 0) this.act = null; }
    const on = this.act && this.act.act === "stroll";
    if (this.strolling && !on && this.ab) this.toBox();
    this.strolling = !!on;
    return this.act;
  };
  // The look out from the home dugout: two reserves lean on the rail in front of the camera, which would otherwise be looking at
  // the underside of the roof, and the net is left out so the field, the seats and the lights are all in the picture.
  // the club at bat is the visiting one
  SP.guestsUp = function () { return !!this.ab?.top !== !!this.visiting; };
  SP.railMates = function (st) {
    const s = this.shotState, b = s && s.name === "opener" && s.beats[this.beat().i], party = s && s.name === "follow" && s.bench != null, on = (party || !!b && b.cam === "dugout") && !!this.reserves && this.reserves.length > 0;
    const met = party && !!this.visiting; // on the road the picture is from the grass: the roof stays on and the whole bench is in it
    if (on !== !!this.railOn) {
      this.railOn = on; this.railSide = met ? -1 : this.visiting ? 1 : 0; (this.dugTops || []).forEach((lid, i) => { for (const it of lid) it.hidden = on && i === this.railSide; }); if (this.netItem) this.netItem.hidden = on;
      for (const p of this.reserves || []) p.hide(!on);
    }
    if (!on) return;
    const t = st.reducedMotion ? 0 : this.time;
    this.reserves.forEach((p, i) => {
      if (met) { // two of them have come out on the grass, either side of where he pulls up
        const [x, y] = visitorsDugout(GREET), hop = st.reducedMotion ? 0 : Math.max(0, Math.sin(t * 7.4 + 1.9 * i)), up = sm((this.time - s.t0 - s.bench) / .5), clap = .5 + .5 * Math.cos(t * 13 + i), q = readyPose(t, 0);
        const px = x - [1.75, 4.1][i], py = y + [3, -1.5][i], met0 = this.bRun?.met ? (s.metAt ??= this.time) : null, tall = met0 == null ? 0 : 1 - sm((this.time - met0 - 2.4) / .6); p.place(P(px, py, .3 * hop * tall), Math.atan2(x - px, py - y), false);
        q.pelvis = [0, 3.1 + .1 * hop, 0]; q.lean = .05; q.nod = .04; q.kneeOut = .22; q.footL = [.52, 0, .12]; q.footR = [-.52, 0, -.12];
        q.gHand = V.lerp([.12 + .5 * clap * up, 4.5, 1.15], [1.05, 5.6, 1], tall); q.tHand = V.lerp([-.12 - .5 * clap * up, 4.5, 1.15], [-1.05, 5.6, 1], tall); // up when he gets there, then back to clapping
        p.pose(q); return;
      }
      const a = (this.visiting ? 360 - [102.4, 99.2][i] : [102.4, 99.2][i]) * D2R, R = [107.05, 107.2][i], sway = Math.sin(t * 0.9 + i * 2), k = i ? 1 : -1, clap = .5 + .5 * Math.cos(t * 12); // one claps, one has both arms up
      p.place(P(Math.sin(a) * R, 55 + Math.cos(a) * R, 0), Math.atan2(-Math.sin(a), Math.cos(a)) , false);
      p.pose({ pelvis: [0.05 * k + 0.02 * sway, 3.36, -0.12], hipYaw: 0.05 * k, chestYaw: 0.1 * k, lean: (party ? .1 : .34) + 0.015 * sway, tilt: 0.03 * k, footL: [0.5, 0, i ? 0.5 : -0.2], footR: [-0.5, 0, i ? -0.25 : 0.45], fyL: 0.2, fyR: -0.2,
        gHand: party ? i ? [1.5, 6.1 + .25 * Math.sin(t * 7), .5] : [.1 + .55 * clap, 4.75, 1.5] : [0.62, 3.36, 1.47], tHand: party ? i ? [-1.5, 6.1 + .25 * Math.sin(t * 7 + .5), .5] : [-.1 - .55 * clap, 4.75, 1.5] : [-0.62, 3.36, 1.47], head: 0.5 + 0.12 * Math.sin(t * 0.5 + i * 3), nod: -0.04 + 0.02 * sway, kneeOut: 0.2, poleL: [1.2, -0.6, -0.2], poleR: [-1.2, -0.6, -0.2] });
    });
  };
  // The real fans near this camera (crowd.js). Never in the batting or pitching view: what you see behind a pitch stays exactly as it was.
  SP.moveRosin = function(pos) {
    if(!this.rosin) return;
    this.rosin.model=M.trs(pos,.42,[.26,.095,.16]); this.rosin.nm=null;
    this.rosinRaised=pos[1]>.84;
  };
  /* ---------- whose park is it ----------
     What the seats feel about a play that has just been settled. The people in them are the home club's, so a homer for the
     visitors drops them back in their chairs while a few travelling fans and the other dugout go up. It starts from where the
     ball came down and runs round the park, stays longer the more it meant, and is over before the next pitch. Pictures only. */
  const PLAY_SIZE = { HR: 1, "3B": .78, "2B": .68, "1B": .52, BB: .34, K: .5, KL: .55, DP: .66, OUT: .3 };
  // A complex-league morning draws a hundred or so: scouts, families, a few kids. The lowest setting still filled two seats in five
  SP.turnout = function (a) { return a == null ? a : this.parkTier === 1 ? Math.min(a, .4) * .38 : this.parkTier === 2 ? a * .8 : this.parkTier ? a : Math.min(1.3, a * a * .92); }; // a big league number turned back into seats filled: about three in four on an ordinary night, every one in October
  // caught with his back to the fence: the last dozen feet in front of it
  SP.atWall = function (to) {
    const far = Math.hypot(to.x, to.y), a = Math.atan2(to.x, to.y) / D2R; if (far < 250 || Math.abs(a) > 46) return false;
    return far > (this.park && S.parks ? S.parks.simWall(this.park, a) : S.wall(a)) - 12;
  };
  SP.crowdMood = function (st) {
    const M = this.mood ||= { key: null, t0: 0, size: 0, good: true, from: [0, 0, 0] }, ab = this.ab, bb = st.bb && !st.bb.foul ? st.bb : null;
    const quiet = () => { M.key = null; M.wall = false; M.on = false; M.sad = 0; M.visit = -1; M.since = 99; return this.excite; };
    if (!ab || st.reducedMotion || !["play", "result"].includes(st.mode) || bb?.stay || st.noFans) return quiet();
    const said = st.mode === "play" && !st.bb && ["K", "KL", "BB"].includes(st.call) ? st.call : null;
    if (st.mode === "play" && !bb && !said) return quiet(); // between pitches and while one is on its way, nothing here moves
    const kind = said || (bb && bb.u >= 1 && st.replay == null ? bb.bk : null);
    if (kind && PLAY_SIZE[kind]) {
      const key = `${ab.bi}|${ab.pa ?? ""}|${kind}`;
      if (M.key !== key) {
        const late = parseInt(String(ab.inning || "").slice(1), 10) >= 7, gap = Math.abs((ab.us || 0) - (ab.them || 0)), runs = bb?.runs || 0;
        let size = PLAY_SIZE[kind] + .1 * Math.min(3, kind === "HR" ? 0 : runs) + (kind === "OUT" && bb && Math.hypot(bb.to.x, bb.to.y) >= 320 ? .14 : 0);
        M.wall = kind === "OUT" && !!bb && !bb.ground && this.atWall(bb.to); if (M.wall) size = Math.max(size, .86); // the whole park saw that one
        if (/^(october|final)$/.test(this.venueStyle || "")) size += .16; // every play of a playoff game is somebody's season
        else if (late && gap <= 1) size += .1; else if (gap >= 6) size *= .72;
        if (st.attendance < .6) size *= .84; // a few hundred people can only make so much of it
        const batter = !!bb?.reach || kind === "BB" || kind === "OUT" && runs > 0;
        Object.assign(M, { key, t0: this.time, held: bb ? Math.min(this.excite, M.was ?? 1) : this.excite, // what they were already feeling, before this play settled: hope on a deep drive doesn't switch off and on
           size: bb?.walkoff ? 1.2 : Math.min(1.1, size), good: batter === (!!ab.top === !!this.visiting), from: bb ? P(bb.to.x, bb.to.y, 0) : [0, 0, 0] });
      }
    }
    if (!M.key) { const e = quiet(); if (bb && !!ab.top !== !!this.visiting) this.excite = Math.min(e, .22); return M.was = this.excite; } // the other side's fly ball is watched from the seats, not cheered
    M.on = true; M.since = this.time - M.t0;
    const fade = 1 - sm((M.since - 1.1 - 2.6 * M.size) / 2.2), full = Math.min(1, M.size);
    M.sad = M.good ? 0 : Math.min(1, full * 1.15) * fade; M.visit = M.good ? 0 : full * fade;
    { const s = this.shotState, met = !M.good && this.visiting && s?.name === "follow" && s.bench != null ? this.time - s.t0 - s.bench : -1; // they wait for him: the bench and the few behind it are still up when he gets there, the rest still down
      if (met >= 0) { const k = 1 - sm((met - 4.5) / 2.5); M.visit = Math.max(M.visit, .95 * k); M.sad = Math.max(M.sad, .8 * k); } }
    if (!M.good) { this.excite = Math.min(this.excite, .06); return this.excite; }
    return Math.max(bb?.reach && !ab.top || st.mode === "result" ? this.excite : 0, full * fade);
  };
  SP.seatFans = function (st, ball) {
    const C = root.DingersCrowd, name = this.shotState?.name, F = this.fans ||= { keys: ["", "", ""], tense: 0, sad: 0 };
    F.on = !!C && !!name && name !== "plate" && name !== "pitch" && !st.noFans; if (!F.on) return F;
    // Use the existing low-poly fans farther into the wide shots, within the same vertex budget.
    const wide = name === "home" || name === "celebrate";
    const W = Math.max(1, this.r.W), H = Math.max(1, this.r.H), pick = C.choose(this.seating ||= this.items.filter((it) => it.seats), this.cam, H, W / H, { from: this.eco ? 26 : wide ? 10 : 15, budget: name === "fans" ? (this.eco ? 3.2e5 : 8.4e5) : (this.eco ? 2e5 : 4.2e5), fine: this.eco ? 0.5 : 1, last: F.key });
    F.size = pick.size;
    const cut = !F.shot || F.shot !== this.shotState; F.shot = this.shotState; F.from = cut || !(F.from < 1e5) ? pick.from : Math.max(pick.from, lerp(F.from, pick.from, 0.12)); // when room runs out mid-move, sit them down gently
    if (F.key !== pick.key) { F.key = pick.key; F.lists = pick.lists; F.keys = [0, 1, 2].map((i) => pick.key + ":" + i); }
    F.look = ball || (st.mode === "play" ? P(0, 25, 4) : P(0, 120, 8));
    const s = this.shotState, calm = st.reducedMotion;
    // the game asks for a glum or a happy crowd by how your club did. On the road the people in the seats felt the opposite
    const turned = !!this.visiting && !!this.ab && !this.ab.top && (name === "fans" || name === "celebrate"), blue = turned ? 1 - (s.sad || 0) : s.sad || 0;
    const b = s.beats && s.beats[this.beat().i], ease = (v, to, k) => (calm ? 0 : cut || F.beatNo !== b ? to : lerp(v, to, k)); // a cut lands on people already on their feet
    const ab=this.ab;
    const close=ab && Math.abs(ab.us-ab.them)<=1;
    const pressure=close && st.mode==="play" && !st.bb ?
      (ab.s===2?.26:0)+(ab.b===3?.15:0)+(ab.runners?.[2]?.32:ab.runners?.[1]?.19:0) +(/^(october|final)$/.test(this.venueStyle||"")?.2:parseInt(String(ab.inning||"").slice(1),10)>=7?.1:0) : 0;
    F.tense = ease(F.tense, Math.max((b && b.tense) || s.tense || 0,pressure), 0.06); F.sad = ease(F.sad, this.mood?.on ? this.mood.sad : blue, 0.08); F.visit = this.mood?.on ? this.mood.visit : turned && name === "celebrate" && !s.sad ? .75 : this.mood?.visit ?? -1; F.since = this.mood?.since ?? 99; F.at = this.mood?.from; F.held = this.mood?.held || 0; F.reach = this.homerFx?.reach || null; F.beatNo = b;
    F.beat = this.time * 2; F.opp = this.oppA;
    // people with somewhere to be: the reserves along both dugout rails, and vendors working the stairs
    const near = this.parkTier ? [] : [94, 239].flatMap((a0, side) => Array.from({ length: this.railOn && side === this.railSide ? 0 : 9 }, (_, j) => { const a = (a0 + 3 + j * 2.55) * D2R, R = 107.1 + (j % 3) * 0.44; return [...P(Math.sin(a) * R, 55 + Math.cos(a) * R, -BENCH_STEP), -Math.sin(a), Math.cos(a), 1, side * 100 + j, -2]; }));
    if (!this.parkTier) for (let j = 0; j < 8; j++) {
      const k = 2 + j * 2, a = (62 + (18 * k + 1) / 1.412) * D2R, w = calm ? 0.4 : (this.time * 0.021 + j * 0.37) % 2, up = w < 1, row = 1.5 + 22 * (up ? w : 2 - w), R = 118 + 3 * row, d = up ? 1 : -1; // up one way, down the other
      near.push([...P(Math.sin(a) * R, 55 + Math.cos(a) * R, 5 + 1.325 * row), Math.sin(a) * d, -Math.cos(a) * d, 1, j, -1]);
    }
    F.extra = new Float32Array(near.flat()); F.mates = !this.parkTier; return F;
  };
  // Teammates waiting at the plate for the end of a home run trot: the players who would otherwise be on base, bouncing with both arms up
  const BENCH_STEP = .8; // a dugout floor is a step down from the grass: on their feet the reserves still fit under the roof
  const WELCOME = [[-5.65, 0, 0.3], [4.6, 2.6, 1.9], [6.4, -0.8, 3.4]];
  SP.welcome = function (on) {
    if (!on) { if (this.welcoming) { this.welcoming = false; this.runners.forEach((p) => p.hide(true)); } return; }
    const to = this.batter.pos;
    this.runners.forEach((p, i) => {
      let [x, y, ph] = WELCOME[i]; const px = x - to[0], py = y + to[2], gap = Math.hypot(px, py) || 1;
      if (gap < 4) { x += px / gap * (4 - gap); y += py / gap * (4 - gap); } // step back as he comes through
      const at = P(x, y, 0), t = this.time * 7.4 + ph, hop = Math.max(0, Math.sin(t)), w = Math.sin(t * 0.5 + ph) * 0.18, q = readyPose(this.time, 0);
      if (!this.welcoming) p.hide(false);
      p.place(P(x, y, i ? 0.38 * hop : 0), Math.atan2(to[0] - at[0], to[2] - at[2]), false);
      q.pelvis = [0, 3.02 + 0.12 * hop, 0]; q.lean = 0.02; q.nod = 0.1; q.kneeOut = 0.25; q.footL = [0.55, 0, 0.1 - 0.25 * hop]; q.footR = [-0.55, 0, -0.1 - 0.2 * hop];
      q.gHand = [1.02 + w, 5.95, 0.62]; q.tHand = [-1.02 + w, 5.95, 0.62];
      if(!i){
        const d=this.bRun?.d||0, reach=sm((d-343)/10)*(1-sm((d-357)/3));
        q.gHand=V.lerp([.83,4.22,.81],[-.04,5.45,2.08],reach);
        q.tHand=[-1.04,3.56,.56];
      }else if(i===1){
        const clap=.5+.5*Math.cos(t*2);
        q.gHand=[.12+.72*clap,4.67,1.18]; q.tHand=[-.12-.72*clap,4.67,1.18];
      }
      p.pose(q);
    });
    this.welcoming = true;
  };
  SP.toBox = function () { const R = this.ab.bh !== "L"; this.batter.place(P(R ? -3.2 : 3.2, 0.4, 0), R ? Math.PI / 2 : -Math.PI / 2, !R); };

  // The plate umpire and his calls. From behind the plate he would hide the pitch, so he only appears, straight behind the
  // catcher as this camera sees it, once the pitch is over, and he is gone again before the next one. Strike three has its own shot.
  // With nobody else in blue, he also makes the call when a play is shown at a bag. He only ever repeats what the rules decided.
  const PLATE_CALL = { B: "ball", CS: "strike", SW: "strike", K: "strikeout", KL: "looking", F: "foul", BB: "walk" };
  SP.umpire = function (st) {
    const U = this.ump, shot = this.shotState || {}, side = this.ab && this.ab.bh === "L" ? -1 : 1, home = { at: [side * 0.3, -6.1], yaw: Math.PI, key: "home" };
    let on = null, want = home, call = null;
    if (st.reducedMotion || !this.ab || st.mode === "home" || st.mode === "day") { this.umpSay = null; }
    else {
      const said = PLATE_CALL[st.call];
      if (said && ["plate", "punch", "pitch"].includes(shot.name) && !(st.bb && !st.bb.foul)) {
        call = { name: said, key: `${this.ab.bi}|${said}` };
        if (shot.name === "plate") {
          want = { at: [side * 0.3, -6.1], yaw: Math.PI, key: "step" + side }; on = true; }
        else if (shot.name === "punch") { want = { at: [side * 1.2, -5.9], yaw: Math.PI + side * 0.3, key: "ring" }; on = true; }
      } else if (shot.name === "plate") on = false;
      const pl = this.play, bag = (b, from, far2, across, name, key) => { // just past the bag, as this camera sees it
        const [x, y] = BASES[b], d = V.norm([x - from[0], 0, y - from[1]]), at = [x + d[0] * far2 + d[2] * across, y + d[2] * far2 - d[0] * across], f = P(x - at[0], y - at[1], 0);
        want = { at, yaw: Math.atan2(f[0], f[2]), key: "bag" + b }; on = true; call = { name, key, idle: !name };
      };
      if (pl && (st.bb && st.mode === "play" || shot.name === "bag" && st.mode === "result")) { // he holds an out at a bag while the card comes up (camera.js stays with him)
        if (shot.name === "bag") { const t = pl.throws.find((q) => q.to === shot.base), [x, y] = BASES[shot.base]; if (t && !pl.air) bag(shot.base, [x + (x > 0 ? 17 : -17), y - 19], 7, 3.6, pl.T > t.arr ? (pl.out ? "out" : "safe") : null, "bag" + shot.base + pl.key); }
        else if (shot.name === "tag") { const r = this.runners[(shot.base || 3) - 1]; bag(0, [-14, -15], 6.5, -4.6, r && r.rs && (r.rs.exit > 0 || r.rs.gone) ? "safe" : null, "tag" + pl.key); }
        else if (shot.name === "follow" && shot.base > 1 && shot.base < 4 && this.bRun) { const [x, y] = BASES[shot.base], [px, py] = BASES[shot.base - 1], L = Math.hypot(x - px, y - py), fx = (x - px) / L, fy = (y - py) / L;
          bag(shot.base, [x + 10 * fx + 13 * fy, y + 10 * fy - 13 * fx], 7, 3.4, this.bRun.d >= 90 * shot.base - 0.5 ? "safe" : null, "follow" + shot.base + pl.key); }
      }
    }
    if (!this.umpAt || this.umpAt.key !== want.key) { if (!this.umpAt || !(U.seen > 0) || on || want.key === "home" && on == null) { this.umpAt = want; U.seen = on ? Math.min(U.seen || 0, 0) : U.seen; U.bend = U.bent = null; } } // he fades out where he stands, then appears in the new place
    if (this.umpSay && call && call.key !== this.umpSay.key) this.umpSay = null; // a new play starts from his crouch, with nothing signalled yet
    if (call && !call.idle) { if (!this.umpSay || this.umpSay.key !== call.key) this.umpSay = { ...call, t0: this.time }; }
    else if (!call && !(U.seen > 0 && on === false)) this.umpSay = null;
    const a = this.umpAt, s = this.umpSay; this.umpOn = on;
    U.place(P(a.at[0], a.at[1], 0), a.yaw, false);
    if (s) { const f = U.local(P(63.6, 63.6, 0)); U.pose(umpCall(s.name, this.time - s.t0 - (a.key.startsWith("step") ? 0.1 : 0), Math.atan2(f[0], f[2]))); }
    else U.pose(a.key.startsWith("bag") ? umpCall("out", 0) : umpPose(st.reducedMotion ? 0 : this.time));
  };

  SP.receivePitch = function (st, ab) {
    if (this.play || st.mode === "result") return;
    // Career live plays pose the catcher later in the same frame. Solving the
    // normal one-knee stance first corrupts the knee history for the squat.
    const shot=this.shotState;
    if (shot?.name==="live" && shot.side==="field" && shot.pos==="C" && st.mode!=="play" && this.batter) return;
    // the catcher sets a target and reaches for the pitch
    let glove = null;
    if (ab && st.s != null && st.s > 0.55 && !st.bb) {
      const k = sm((st.s - 0.55) / 0.45), tgt = S.pitchPos(ab, Math.min(1.12, st.s + 0.04));
      const wpt = P(tgt.x, -1.3, tgt.z), loc = this.catcher.local(wpt);
      glove = V.lerp([0.45, 2.6, 1.3], [loc[0], clamp(loc[1], 0.6, 4.4), 1.4], k); // out in front, meeting it
    }
    this.catcher.pose(catcherPose(glove, this.menOn(), glove ? sm((st.s - 1.02) / 0.1) : 0));
  };

  SP.frame = function (now, st) {
    const t = now / 1000, dt = this.last ? clamp(t - this.last, 0, 0.05) : 0.016; this.last = t; this.time += dt;
    st = st || {};
    this.eco=st.quality<1;
    this.excite = Math.max(st.excite || 0, this.excite - dt * (this.shotState?.name === "fans" && this.shotState.sad ? 1.1 : 0.12)); // hopes dashed: arms come down at once
    if (this.fx) { const k = Math.exp(-dt * 2.6); this.fx = this.fx.map((v) => (v < 0.002 ? 0 : v * k)); }
    { const on = !st.reducedMotion && this.showT0 != null && this.time - this.showT0 < 11 && st.mode !== "home"; this.showK = lerp(this.showK || 0, on ? 1 : 0, 1 - Math.exp(-dt * 1.8)); } // the spotlights of a home run show, fading in and out
    this.prize.hidden=true;
    this.railMates(st);
    for(const {body,rig,anchor,yaw,arm} of this.sideline||[]){
      body.hidden=rig.hidden=this.eco||!!this.parkTier||!!this.setNow;
      if(body.hidden)continue;
      const beat=st.reducedMotion?0:this.time+anchor[0];
      if(arm){
        const angle=st.reducedMotion?0:.56+.91*Math.sin(beat*2.1);
        const axis=[Math.cos(yaw),0,-Math.sin(yaw)];
        rig.model=M.basis(anchor,axis,V.rotY(V.rotX([0,1,0],-angle),yaw),
          V.rotY(V.rotX([0,0,1],-angle),yaw),rig.model);
      }else rig.model=M.trs(anchor,yaw+.19*Math.sin(beat*.65),1,rig.model);
    }
    const feel = this.crowdMood(st); // the home side's heart, this frame
    for (const [i,bench] of this.benches.entries()) {
      const roar=st.victory ? 1 : this.mood.on && i ? Math.max(0,this.mood.visit) : feel;
      const rise = st.reducedMotion ? 0 : roar * (st.victory?.44:.29) * (.5+.5*Math.sin(this.time*9+i*2));
      bench.model = M.trs([0,rise,0],0,1); bench.hidden = !!(this.fans?.on && this.fans.mates) || i === this.railSide && !!this.railOn; // their full-size stand-ins are on the rail (seatFans)
    }
    if (this.boardFx) { const ft = this.time - this.boardFx.t0, step = Math.floor(ft * 20); // about 20 redraws a second, for 6 seconds
      if (ft > 6) this.boardFx = null; else if (step !== this.boardFx.last) { this.boardFx.last = step; this.drawBoard(this.boardB, ft); } }
    const ab = this.ab, act = this.perform(dt, st);
    let n = 0;
    if(this.rosinRaised) this.moveRosin([-1.6,.83,-62.2]);
    // the pitcher
    if (this.pitcher) {
      const w = st.wind || 0, f = st.post || 0;
      if (st.mode !== "result" && (!this.play || !this.pitcher.fs)) {
        let motion=deliver(w,f,ab,this.time,st.reducedMotion);
        if(act?.who==="arm" && !w && !f) motion=lerpPose({nod:0,...motion},actPose("arm",act.act,act.t),sm(act.w));
        if(this.shotState?.name==="reaction" && !st.reducedMotion){
          const beat=sm((this.time-this.shotState.t0)/.58);
          motion.tHand=V.lerp(motion.tHand,[-.72,4.08,1.18],beat);
          motion.nod=.18*Math.sin(beat*Math.PI);
          motion.lean+=.08*beat;
        }
        const rs = this.shotState;
        if (rs?.name === "reaction" && rs.act && !st.reducedMotion) motion = lerpPose({ nod: 0, ...motion }, actPose("arm", rs.act, this.time - rs.t0), sm((this.time - rs.t0) / 0.22));
        this.pitcher.pose(onMound(motion, w, f));
      } // once a ball is in play he's a fielder (fieldPlay)
      // fielders get set as the pitcher delivers
      const crouch = sm((w - 0.6) / 0.4) * (1 - sm((f - 0.6) / 0.4));
      this.fieldPlay(st, dt, crouch);
      this.runPlay(st, dt);
      this.umpire(st);
      this.receivePitch(st, ab);
      // the batter
      if (ab) {
        const load = st.s != null ? sm(((st.s == null ? -1 : st.s) + 0.35) / 0.9) : sm(((st.wind || 0) - 0.5) / 0.5) * 0.4;
        const pz = S.worldTarget(ab).z;
        // a fair ball: the batter finishes his swing, drops the bat and runs it out
        let fb = st.trot ? { bk: "HR", reach: true } : st.bb && !st.bb.foul && st.bb.bk && !st.bb.stay ? st.bb : st.walk ? { bk: "BB", reach: true, walk: true, playTime:st.walk.playTime } : null;
        if (this.inReplay && st.resultHit && !st.slow && st.replay == null && !st.trot) this.bRun = null; // out of a replay: forget the replay's half-run, the real one is over
        if(st.resultHit && !this.bRun && (!fb || st.mode === "result")) { // back from a replay: he is on the bag already, never starting again from the plate
          fb=st.resultHit;
          const d=fb.hr ? 360 : Number(fb.bk[0])*90;
          this.bRun={age:1,d,ph:0,vk:0,yaw:null,dropped:false,off:null,at:along(0,d)}; // off: there is no swing to blend out of, he is standing on the bag
          if(this.batter.bat) this.batter.bat.hidden=true;
        }
        if (fb) this.lastFb = fb; else if (st.mode === "result" && this.bRun) fb = this.lastFb; // the card is up: he still runs it out
        if (!fb) this.bRun = null;
        // the replay starts back in the box; everyone on the bases steps out of the picture for it
        const replaying = !!st.slow || st.replay != null || !!st.trot;
        if (replaying !== !!this.inReplay) {
          this.inReplay = replaying; const B = this.batter;
          if (replaying) { B.hide(false); const R = ab.bh !== "L"; B.place(P(R ? -3.2 : 3.2, 0.4, 0), R ? Math.PI / 2 : -Math.PI / 2, !R); }
          (this.runners || []).forEach((p) => p.hide(replaying || !p.rs || !!p.rs.gone));
        }
        const solo=fb?.bk==="HR" && !replaying && !fb.rb?.some(Boolean) && this.bRun?.d>=316;
        if(!(solo || st.trot?.leg===3) || st.reducedMotion)this.welcome(false);
        if (st.swing == null) this.mendBat();
        if (fb && !this.bRun) this.bRun = { age: st.mode === "result" || fb.playTime > 1 ? 1 : 0, /* back from a replay the run is already under way: no beat of an empty bag */ d: 0, ph: 0, vk: 0, yaw: null, dropped: false };
        if (fb && this.bRun.age === 1 && this.bRun.off === undefined && this.bRun.leg == null) this.bRun.off = null; // likewise when he is picked up part-way
        if (st.trot && (!this.bRun || this.bRun.leg !== st.trot.leg)) { // each cut picks him up already running
          const d = this.trotLegs[st.trot.leg].from, q = d - 0.2;
          this.bRun = { leg: st.trot.leg, age: 1, d, ph: d / 3, vk: 0.6, yaw: null, dropped: st.trot.leg > 0, at: q <= 90 ? [63.6 * q / 90, 63.6 * q / 90] : along(1, q - 90) };
        }
        if (st.replay != null) this.bRun = null; // the showcase replay puts him back in the box
        const bdt = st.trot || this.playDt == null ? dt : this.playDt; if (this.bRun && fb) this.bRun.age = fb.walk ? fb.playTime : this.bRun.age+bdt;
        this.calm = !!st.reducedMotion;
        const away = this.playSet ? this.playSet(st) : false; // a career scene somewhere other than the park (sets.js)
        const cupShot=this.shotState?.ceremony==="cup";
        const ceremony = cupShot || (this.shotState?.ceremony && !st.reducedMotion);
        if (this.inCeremony && !ceremony) this.batter.bat.hidden = false;
        this.inCeremony = !!ceremony;
        if (away) { /* posed by the set */ }
        else if (ceremony) {
          this.batter.bat.hidden = true;
          this.batter.pose(ceremonyPose(this.shotState, st.reducedMotion?this.shotState.t0+2:this.time));
          if(cupShot){
            const {L,R}=this.batter.handsW;
            this.prize.model=M.trs(V.lerp(L,R,.5),0,1);
            this.prize.hidden=false;
          }
        } else if(st.retired && !st.reducedMotion){
          // On strike three clear the box instead of holding the swing indefinitely.
          const B=this.batter, x=ab.bh==="R"?-3.2:3.2;
          const d=this.departure=Math.min(100,(this.departure||0)+dt*11);
          const at=dugout(d), guest=this.guestsUp(), to=guest?-Math.PI/2:Math.PI/2; // the visitors' bench is the other way
          B.place(P(x+(guest?-at[0]:at[0]),at[1]+.4,0),guest && ab.bh==="R"?lerp(Math.PI/2,to,sm(d/5)):to,false);
          B.bat.hidden=true;
          B.pose(runPose(advanceGait(0,d,.36),.36));
          if(d>=100) B.hide(true);
        } else if (fb && this.bRun && !st.replay && this.bRun.age > 0.32) { this.batterRun(fb, bdt, st.cheer);
          if((solo || st.trot?.leg===3) && !st.reducedMotion)this.welcome(true);
        }
        else {
        this.batter.look.flapSide = 1;
        // Stance fades during loading. Swing and contact targets remain common.
        const stance = this.batter.look.stance;
        const ready = () => {
          const pose = batterPose(load, null, pz,ab?.bi);
          pose.lean += (stance === "low" ? .12 : stance === "tall" ? -.075 : 0) * (1-load);
          return pose;
        };
        // where the ball will be when the bat gets to it, so the swing is shaped for that pitch from the start
        const spot = st.hit && st.swing != null ? S.pitchPos(ab, 1) : null, meet = spot && this.batter.local(P(spot.x, spot.y, spot.z));
        let q = st.swing == null ? ready() : batterPose(load, st.swing, pz,ab?.bi, meet);
        // the swing is timed so the bat meets the ball on the press, so it starts part-way through: blend in over a few
        // frames so the bat whips through the zone instead of jumping there
        if (st.swing == null) this.swingT0 = null;
        else {
          if (this.swingT0 == null) { this.swingT0 = this.time; this.swingIn = st.swing; this.swingFrom = ready(); }
          let b = sm((this.time - this.swingT0) / (0.055 / (st.slow || 1)));
          if (st.hit) b = Math.max(b, st.swing >= CONTACT ? 1 : sm((st.swing - this.swingIn) / (CONTACT - this.swingIn))); // a last-instant tap still gets the bat there with the ball
          if (b < 1) q = lerpPose(this.swingFrom, q, b);
        }
        if (!st.reducedMotion && st.swing == null && !st.s) {
          const breath = Math.sin(this.time * 2.2) * (1 - sm(load));
          q.pelvis[1] += 0.024 * breath;
          q.hand[1] += 0.04 * breath;
          q.lean -= 0.009 * breath;
        }
        // Follow the visible approach, then lift the chin into the follow-through.
        if (st.s > 0 && !st.bb) q.nod = Math.max(q.nod || 0, sm((st.s - 0.45) / 0.55) * (0.25 - 0.04 * (pz - 2.5)) * (1 - sm(((st.swing || 0) - 0.45) / 0.2)));
        // idle waggle
        if (!st.reducedMotion && st.swing == null && !(st.s > 0)) {
          // Settle both hands into the authored load before release.
          const idle = 1 - sm((st.wind || 0) / .84);
          const rhythm=(ab.bi||0)%3, beat=this.time*(1.8+rhythm*.32);
          q.az += idle * (Math.sin(beat)*(4+rhythm*2) + Math.sin(this.time * 3.7) * 1.4);
          q.hand=V.add(q.hand,[0,idle*.045*Math.cos(beat),0]);
          if(rhythm===1)q.nod=(q.nod||0)+idle*.09*Math.pow(Math.max(0,Math.sin(beat*.5)),4);
          q.el += idle * Math.sin(this.time * 1.7) * 3;
        }
        styleSwing(q,ab,st,load);
        // the bat has finished: he comes off the swing the way that pitch deserves, and gathers himself for the next one
        if (st.reducedMotion || st.slow) this.doneAt = this.gather = null;
        else if (st.swing != null) {
          if (st.swing < .999) this.doneAt = null; else this.doneAt ??= this.time;
          if (this.doneAt != null) q = afterSwing(q, this.time - this.doneAt, st.hit ? "hit" : "miss", ((ab.bi || 0) + (ab.pitch?.mph | 0)) % 3);
          this.gather = { q, at: null };
        } else if (this.gather) {
          this.gather.at ??= this.time;
          const t = this.time - this.gather.at;
          if (t > .6 || this.shotState?.cut || act) this.gather = null; else q = resettle(this.gather.q, q, t);
        }
        if (st.swing == null && st.s > .8 && !st.reducedMotion) { // let it go by: the eyes and chin follow it into the mitt, the weight comes back
          const see = sm((st.s - .84) / .22); q.head = lerp(q.head, .15, see); q.nod = lerp(q.nod || 0, .3, see); q.lean += .05 * see;
        }
        let free = 0;
        if (act?.who === "bat" && st.swing == null) {
          const k = sm(act.w); let a;
          if (act.act === "stroll") { // in from the on-deck circle, a step at a time
            const d = 5 * act.t, R = ab.bh !== "L" ? 1 : -1, go = 0.42;
            a = strollPose(advanceGait(0.6, d, 0.1));
            this.batter.place(P(R * (-14.5 + d * Math.cos(go)), -6.4 + d * Math.sin(go), 0), R * (Math.PI / 2 + go), R < 0);
          } else a = actPose("bat", act.act, act.t);
          q = lerpPose({ nod: 0, free: 0, tHand: V.add(q.hand, V.mul(batDir(q.az, q.el), 0.243)), ...q }, a, k); free = q.free;
        }
        const dir = batDir(q.az, q.el); let grip = q.hand;
        // when he hits it, the barrel goes through the ball: reach for it as the bat comes round, and ease off after
        if (st.hit && st.swing != null) {
          const c = S.pitchPos(ab, 1), b = this.batter.local(P(c.x, c.y, c.z)), k = st.swing < CONTACT ? sm((st.swing - CONTACT + 0.07) / 0.06) : 1 - sm((st.swing - CONTACT - 0.02) / 0.07); // the swing already gets there: this only trues up the last inch
          const at = batDir(this.hitAz == null ? 0 : this.hitAz, q.el); // the bat at contact points square across the plate
          const e = V.sub(V.sub(b, V.mul(at, SWEET)), q.hand), L = V.len(e), off = V.mul(e, (k * Math.min(L, 1.7)) / (L || 1));
          const d2 = V.norm(V.lerp(dir, at, k)); grip = V.add(q.hand, off);
          this.batter.pose(q, { grip, dir: d2 });
          if (k > 0.98) this.hitGap = V.len(V.sub(V.add(this.batter.batEnds[0], V.mul(V.norm(V.sub(this.batter.batEnds[1], this.batter.batEnds[0])), SWEET + 0.12)), P(c.x, c.y, c.z)));
        } else this.batter.pose(q, { grip, dir, free });
        if (st.swing != null && st.swing >= CONTACT - 0.03 && (st.slow ? !!st.bb : st.swing < 0.75) && !this.contactFx && st.hit) {
          this.contactFx = true; if (st.broke) this.breakBat();
          const impact = S.pitchPos(ab, 1);
          const cw = P(impact.x, impact.y, impact.z);
          this.burst(cw, st.slow ? 12 : 16, { speed: st.slow ? 9 : 16, cols: [[1, 0.95, 0.8], [1, 0.75, 0.3]], g: st.slow ? 6 : 12, drag: 4, life: 0.28, size: st.slow ? 0.08 : 0.16, a: st.slow ? 1.5 : 2.4 });
          if (!st.slow) this.dust(V.add(cw, [0, -cw[1] + 0.05, 0]), 10, { kind: "chalk", a: 0.35, size: 0.7, speed: 2.5, up: 1.8, life: 0.35 });
          this.r.post.flash = st.slow ? 0.04 : 0.065;
        }
        if (st.swing == null) this.contactFx = false;
        }
      }
    }
    // the ball
    let ballW = this.live?.ballW || null; // a career play in the park (career-live.js)
    const after = this.play && this.play.free ? this.heldBall(this.play) : null; // the card is up but the play isn't over
    if (after) { ballW = after; this.trace(after); }
    else if (this.homerFx && this.play?.free && this.play.hr && !st.bb) { this.homerFx.over += dt; ballW = root.DingersBroadcast.homerAt(this.homerFx.path, this.homerFx.path.T + this.homerFx.over); this.trace(ballW); } // still bouncing behind the card
    if (ab && st.mode === "play") {
      if (st.bb) {
        const bb = st.bb, pl = this.play && this.play.key === `${bb.to.x}|${bb.to.y}|${bb.dur}` ? this.play : null;
        const BC = root.DingersBroadcast;
        // an out ends in a glove: a grounder stops where the fielder cuts it off, a fly or liner is caught about chest high
        // Rewind only the displayed ball during the showcase close-up.
        const progress = st.replay == null ? bb.u : Math.max(0, st.swing - CONTACT) * 0.13;
        const u = clamp(progress, 0, pl && pl.out && bb.ground ? pl.cu : 1), endZ = bb.out && !bb.ground && !bb.hr ? (pl && pl.how ? { fly: 6.2, run: pl.liner ? 3.2 : 5.9, dive: 1, liner: 4.7 }[pl.how] || 4.5 : 4.5) : bb.to.z;
        let z = lerp(bb.from.z, endZ, u) + 4 * bb.h * u * (1 - u);
        if (bb.hr) z=root.DingersBroadcast.homerHeight(bb,u); else this.homerFx = null;
        if (bb.ground) z = BC.groundZ(bb, BC.partAt(bb, u));
        const k = bb.hr || bb.foul ? u : BC.partAt(bb, u); // it leaves the bat quicker than it lands
        ballW = P(lerp(bb.from.x, bb.to.x, k), lerp(bb.from.y, bb.to.y, k), z);
        if (bb.hr && st.replay == null && u > (bb.uW || 1) * 0.6) ballW = this.homerBall(bb, u, dt) || ballW;
        if (pl && pl.path && bb.u >= 1) { const [s, h] = BC.runAt(pl.path, Math.min(pl.rollT, pl.T - Math.max(0.6, bb.dur / 1000))), D = Math.hypot(bb.to.x, bb.to.y) || 1; z = h; ballW = P(bb.to.x / D * s, bb.to.y / D * s, h); } // a hit bounces and rolls on until it is picked up, off the fence if it gets there
        const held = pl && pl.grab != null ? this.heldBall(pl) : null;
        if (st.replay != null) {
          this.tracer.length = 0;
          if (st.swing < CONTACT) {
            const incoming = S.pitchPos(ab, 1 - (CONTACT - st.swing) * 0.5);
            ballW = P(incoming.x, incoming.y, incoming.z);
          }
        }
        else if (held) ballW = held;
        else if (pl && pl.grab != null && pl.T > pl.grab - 0.4 && !bb.hr) { // the last of its flight bends by the few inches between where it was headed and the glove, so it never jumps
          const D = Math.hypot(bb.to.x, bb.to.y) || 1, j = pl.out && bb.ground ? BC.partAt(bb, pl.cu) : 1;
          const mark = pl.out ? P(lerp(bb.from.x, bb.to.x, j), lerp(bb.from.y, bb.to.y, j), bb.ground ? BC.groundZ(bb, j) : endZ) : [ballW[0], ballW[1], ballW[2]];
          if (pl.path) { const [s, h] = BC.runAt(pl.path, pl.rollT); mark[0] = bb.to.x / D * s; mark[1] = h; mark[2] = -bb.to.y / D * s; }
          ballW = V.add(ballW, V.mul(V.sub(this.actor(pl.who).gloveW || this.actor(pl.who).handsW.L, mark), sm((pl.T - pl.grab + (pl.out ? 0.4 : 0.2)) / (pl.out ? 0.4 : 0.2)))); ballW[1] = Math.max(0.2, ballW[1]);
        }
        if (st.replay != null || held) this.trace(ballW, held && st.replay == null && !pl.throws.some((t) => pl.T >= t.rel && pl.T < t.arr));
        else { const tl = this.tracer[this.tracer.length - 1]; if (!st.slow || !tl || V.len(V.sub(tl, ballW)) > 1.5) this.tracer.push(ballW); if (this.tracer.length > 140) this.tracer.shift(); }
        // where the ball meets the ground: a skip on the infield, a fly ball dropping in, a ball off the chalk
        const zh = this.bbZ || (this.bbZ = []); if (this.bbU != null && u < this.bbU) zh.length = 0; this.bbU = u; zh.push([z, ballW]); if (zh.length > 3) zh.shift();
        const hitGround = (p) => { const kind = this.surface(p[0], -p[2]);
          if (kind === "grass") this.dust(p, 3, { kind: "dirt", a: 0.18, size: 1, speed: 2, life: 0.6 });
          else if (kind === "chalk") this.dust(p, 18, { kind, a: 0.2, size: 1, speed: 5.5, up: 1.6, life: 0.8 });
          else this.dust(p, 12, { kind, a: 0.5, size: 1.8, speed: 4, up: 2.2 }); };
        if (zh.length === 3 && zh[1][0] < zh[0][0] && zh[1][0] <= zh[2][0] && zh[1][0] < 0.8) hitGround(zh[1][1]);
        if (u >= 1 && !this.landDone && !bb.hr && !(bb.out && !bb.ground) && bb.to.z < 1.5) { this.landDone = true; hitGround(ballW); }
        if (!st.reducedMotion && u >= 1 && bb.hr && !bb.calm && !this.fwDone) { this.fwDone = true; if (!this.guestsUp()) this.fireworks(); } // the park puts its show on for its own club
      } else if (st.s != null && st.s >= 0) {
        // Sample by distance through the pitch so high-refresh screens get the same read.
        const progress = Math.min(st.s, 1.12);
        ballW = this.pitchPoint(ab, progress);
        // once it's past the plate and nobody hit it, it's in the mitt
        if (progress >= 1.05 && !st.hit && this.catcher && !this.catcher.away && this.catcher.handsW) ballW = V.lerp(ballW, this.catcher.handsW.L, clamp((progress - 1.05) / 0.03, 0, 1));
        if (this.trailAB !== ab || progress < this.trailProgress) this.trail.length = 0;
        this.trailAB = ab;
        this.trailProgress = progress;
        while (this.trail.length <= progress * 60) {
          const s = this.trail.length / 60;
          this.trail.push({ s, p: this.pitchPoint(ab, s) });
        }
        if (st.s >= 1.1 && !this.popDone && !st.hit) { this.popDone = true; this.burst(V.add(ballW, [0, -0.3, 0]), 26, { speed: 5, cols: [[0.55, 0.4, 0.28]], g: 6, drag: 2.5, life: 0.7, size: 0.7, a: 1.2 }); }
      } else if (this.pitcher && st.wind > 0 && st.mode !== "result") {
        ballW = this.pitcher.handsW.R;
      }
      if (st.s == null || st.s < 0.02) { if (st.s == null) this.trail.length = 0; this.popDone = false; if (!st.bb) { this.fwDone = false; this.landDone = false; this.bbZ = []; this.bbU = null; } }
      // the pitcher's front foot lands as he lets go; the batter's front foot plants as he swings
      if (st.s != null && st.s >= 0 && !this.plantDone && !st.bb) { this.plantDone = true; const s3 = ab.ph === "L" ? -1 : 1; this.dust(P(0.5 * s3, 55.4, 0.55), 7, { a: 0.35, size: 1.2, speed: 2.5, up: 1.2, life: 0.9, dir: [0, 0, 1.5] }); }
      if (st.s == null) this.plantDone = false;
      if (st.swing != null && st.swing > 0.15 && !this.strideDone) { this.strideDone = true; const R = ab.bh !== "L"; this.dust(P(R ? -2.6 : 2.6, 1.6, 0), 6, { a: 0.3, size: 1, speed: 2, up: 1, life: 0.8 }); }
      if (st.swing == null) this.strideDone = false;
      if (!st.bb) this.tracer = [];
    }
    st.ballW = ballW;
    // the big board turns itself down while a pitch is on its way, so the ball is the brightest thing out there
    if (this.boardMat) { const hush = ab && st.mode === "play" && !st.bb && (st.wind > 0 || st.s != null) ? 1 : 0; this.boardHush = st.reducedMotion ? hush : lerp(this.boardHush || 0, hush, 1 - Math.exp(-dt * 6)); this.boardMat.emis[0] = 1.7 - 0.75 * this.boardHush; }
    for (const {flag,mast,a} of this.pennants || []) {
      const wave = st.reducedMotion ? 0 : Math.sin(this.time*2.3+a*.15);
      const yaw = -.2 + .16*wave + (st.reducedMotion?0:.29*Math.sin(this.time*.43));
      const mid = V.add(mast,V.rotY([5,-2.4,0],yaw));
      flag.model = M.trs(mid,yaw,[10-.6*wave,4.6+.24*wave,.18]); flag.nm = null;
    }
    this.runTrain(st.reducedMotion ? 0 : dt); this.flyBarrel(dt * (st.slow || 1));
    // camera
    this.direct(dt, st);
    // paper falls once per home run, when the camera is down among the players
    const yours = st.bb?.hr && !st.bb.sad && !st.bb.calm && this.shotState?.name === "follow";
    if (!st.reducedMotion && (st.cheer != null || yours)) { if (!this.papered) { this.papered = true; this.showCols ||= [this.mineA, this.mineB, WHITE]; this.confetti(st.victory || st.bb?.walkoff ? 96 : 36); } }
    else if (!st.bb && st.trot == null) this.papered = false;
    if (st.cheer != null && this.batter && !st.reducedMotion) {
      if(st.victory && !this.victory) {
        const b=this.batter.pos;
        for(const side of [-1,1]) this.burst(V.add(b,[side*5,8,-1]),this.eco?22:56,{
          speed:8,cols:[this.mineA,this.mineB,[1,.78,.22]],g:8,drag:1.5,life:2.4,size:.19,a:2
        });
      }
      if (!this.cheering) {
        const b = this.batter.pos;
        for (const sign of [-1,1]) this.burst(V.add(b,[sign*4,1.7,-2]),28,{
          speed: 12, cols: [this.mineB,[1,.68,.14],[1,.96,.74]], g: 17, drag: 1.1,
          life: 1.3, size: .13, a: 2.2
        });
      }
      this.cheering = true;
    } else this.cheering = false;
    this.victory=!!st.victory;
    // The virtual batting camera looks through the battery to keep low strikes visible.
    const shot = this.shotState;
    const portrait = shot?.name === "mug" && shot.who === "batter";
    const cutaway = portrait || shot && (["follow","relay"].includes(shot.name) || shot.name === "bag" && shot.base !== 4 || shot.name === "locker" || shot.name === "plate" || shot.name === "replay" ||
      (shot.name === "track" && (st.bb?.reach || this.time - shot.t0 < 0.28)));
    // Keep the plate lens unobstructed from pitch selection through contact.
    const here = shot && shot.name === "plate" && !st.bb && !st.frozen && st.s != null && st.s >= 1;
    const plateLens = portrait || shot?.name === "plate";
    const hideUmp = portrait || (this.umpOn == null ? cutaway : !this.umpOn);
    this.crew(this.catcher,cutaway && !here,plateLens && !here ? .2 : dt);
    this.crew(this.ump,hideUmp,plateLens && hideUmp ? .2 : dt);
    // Cull the entire player from the current shot, never just his uniform from
    // the previous shot. A runner's head and clothes must move on the same frame.
    const span=Math.hypot(this.cv.clientWidth/Math.max(1,this.cv.clientHeight)
      *(1+Math.abs(this.cam.shift[0])),1+Math.abs(this.cam.shift[1]));
    const angle=Math.atan(Math.tan(this.cam.fov*D2R/2)*span);
    const forward=V.norm(V.sub(this.cam.at,this.cam.eye));
    this.clothFrame=((this.clothFrame||0)+1)%2;
    for (const player of this.people || []) {
      if (!player.joints || player.head.hidden) continue;
      if (this.setNow && !this.setNow.cast.includes(player)) continue;
      const delta = V.sub(V.add(player.pos, [0,3,0]), this.cam.eye);
      const distance = V.len(delta);
      const culled = distance > 10 && V.dot(V.norm(delta),forward)
        < Math.cos(angle + 8 / distance);
      if (player.culled !== culled) {
        player.culled = culled;
        for (const item of player.drawables) item.culled = culled;
      }
      if (culled) continue;
      if(player.head.mat.surf===3) {
        const face=player.head.mat.p ||= [0,0,0,0];
        face[0]=player===this.batter && st.cheer!=null ? sm(st.cheer/.26) : 0;
        if(player.blinkPhase==null) player.blinkPhase=player===this.pitcher ? 1.73 : player.pos[0]*.19+player.pos[2]*.071;
        face[1]=st.reducedMotion ? 0 : player.blinkPhase;
        const show=act && player===(act.who==="arm" ? this.pitcher : this.batter) ? act : null;
        const e=show ? show.act==="stroll" ? strollPose(0) : actPose(show.who,show.act,show.t) : null, k=e ? sm(show.w) : 0;
        if(e) face[0]=Math.max(face[0],0)+e.smile*k;
        face[2]=e ? e.brow*k : 0; face[3]=e ? e.squint*k : 0;
        if(!e && st.cheer==null){
          const focus=player===this.pitcher ? sm((st.wind||0)*2)*(1-sm(st.post||0)) :
            player===this.batter && st.swing!=null ? sm(st.swing/.09)*(1-sm((st.swing-.24)/.36)) : 0;
          // Positive brow values pull the inside corners down toward the eyes.
          const ready=player===this.batter || player===this.pitcher;
          face[2]=(ready?.12:0)+.23*focus;
          face[3]=(ready?.10:0)+.32*focus;
          face[0]=-.13*focus;
        } else if(!e && player===this.batter && st.cheer!=null){
          // A quick brow lift at the start of the cheer, then smiling eyes.
          const joy=face[0];
          face[2]=-.34*joy*(1-sm((st.cheer-.25)/.48));
          face[3]=.36*joy;
        }
        if((this.setNow || this.live) && player.setFace) { const q=player.setFace; face[0]=q.smile||0; face[2]=q.brow||0; face[3]=q.squint||0; }
      }
      if(player.jerseyS?.mat.p) {
        const wear=player.jerseyS.mat.p;
        if(player===this.batter && !st.bb && !this.bRun) wear[2]=0;
        if(player===this.batter && st.bb?.arrival!=null && ["2B","3B"].includes(st.bb.bk)
           && this.bRun?.d>=(Number(st.bb.bk[0])*90-8)) wear[2]=1;
      }
      const near = distance * Math.tan(this.cam.fov * D2R / 2) < (st.quality < 1 ? 9 : 16); // how big he is on screen
      if (player.near !== near) { player.near = near; for (const it of player.drawables) { const m = it.fine || it.mesh; if (m.lo) { it.fine = m; it.mesh = near ? m : m.lo; } } }
      // the simple head is for far away only: a long lens on him gets the one with a face
      player.head.mesh = distance > (st.quality<1?35:58) && !near ? this.m.distantHead : this.joyHead(distance < 34 ? player.head.mat.p?.[0] || 0 : 0, Math.abs(Math.round(player.look.profile ?? player.look.face ?? ((player.look.faceWidth ?? .288)*1000)))%4);
      // Keep hands and ball positions current. Only stagger distant cloth updates.
      if(distance<(this.eco?95:170) || this.play || player.fs?.vk>.01 || player.role!=="field" || !player.sculptSig ||
         ((this.clothFrame+this.people.indexOf(player))%2===0)) player.sculpt(player.joints);
    }
    // ball mesh
    if (!this.ballItem) this.ballItem = this.add(this.m.ball, { col: [1, 1, 1], spec: 0.35, shin: 40, mode: 8 }, M.ident(), true);
    if (!this.trailItems) { this.trailMat = { col: [1, 1, 1], unlit: true, spec: 0, shin: 1 }; this.trailItems = []; for (let i = 0; i < 60; i++) { const it = this.add(this.m.tube, this.trailMat, M.ident()); it.hidden = true; this.trailItems.push(it); } }
    if (!ballW || st.bb || st.s == null) for (const it of this.trailItems) it.hidden = true;
    this.ballItem.hidden = !ballW;
    const goldBall = !!(ab && ab.gold); // the derby's gold ball
    this.ballItem.mat.col = goldBall ? [1, 0.62, 0.08] : [1, 1, 1];
    if (ballW) {
      const spin = (st.s != null && !st.bb ? st.s : this.time * (st.slow || 1)) * (ab ? ({ FF: 40, SI: 38, CT: 36, SL: 44, CU: 42, CH: 30, SP: 20 }[ab.pitch.t] || 30) : 30);
      // drawn about twice life size (a real ball is 0.12 ft across the radius) so it can be tracked on a phone
      const held = !st.slow && !st.bb && st.s == null; // in the pitcher's hand it is nearer its real size
      const out = held ? sm(((st.wind || 0) - 0.86) / 0.14) : 1; // full size and full glow by the moment it leaves his fingers
      // In play the ball is drawn big and bright, always the same way, so it can be read. In a close-up (never while a pitch is
      // live) it is the size and the white of a real one
      const lens = this.shotState && this.shotState.name, play = !lens || lens === "plate" || lens === "pitch" || !!this.live, close = play || st.slow ? 0 : 1 - sm((V.len(V.sub(ballW, this.cam.eye)) - 22) / 60);
      const r = lerp(st.slow ? 0.14 : st.bb ? 0.18 : 0.14 + 0.12 * out, 0.124, close), c = Math.cos(spin), s2 = Math.sin(spin);
      this.ballItem.model = M.basis(ballW, [c * r, s2 * r, 0], [-s2 * r, c * r, 0], [0, 0, r]); this.ballItem.nm = null;
      // Keep the ball round and preserve seam rotation. The fading trail carries the motion.
      const offPlate = st.outside && !st.bb;
      n = this.point(n, ballW, offPlate ? [1, 0.3, 0.24] : goldBall ? [1, 0.7, 0.15] : [1, 1, 1], (st.slow ? 0.2 : st.bb ? 0.6 : 0.55) * (1 - 0.5 * close), (st.bb || st.slow ? 0.5 : 0.25 + 0.65 * out) * (1 - 0.88 * close));
      if (!st.bb && st.s != null && st.s >= 0) {
        // the read: a solid ribbon in the pitch's colour streams behind the ball for the first third, then pulls in
        const T = S.PITCHES[ab.pitch.t], col = lin(TM.hex(goldBall ? "#ffb000" : T.trail));
        this.trailMat.col = col.map((v) => v * 1.15);
        const tr = this.trail.slice(0, 25), L = tr.length, cut = st.s <= 0.36 ? 0 : clamp((st.s - 0.36) / 0.14, 0, 1);
        let used = 0;
        for (let i = 1; i < L && used < this.trailItems.length; i++) {
          const a = tr[i - 1], b = tr[i], age = (L - i) / L;
          if (i / L < cut) continue; // the tail pulls in toward the ball
          if ((ab.pitch.t === "CH" || ab.pitch.t === "SP") && i % 5 >= 3) continue;
          if (ab.pitch.t === "SL") {
            if (i % 3 === 1) n = this.point(n, b.p, col, 0.32, 1);
            continue;
          }
          const it = this.trailItems[used++]; it.hidden = false; it.model = segment(a.p, b.p, 0.05 + 0.1 * (1 - age)); it.nm = null;
        }
        for (let i = used; i < this.trailItems.length; i++) this.trailItems[i].hidden = true;
        if (cut < 1) n = this.point(n, V.add(ballW, [0, 0, 0.3]), col, 0.9 * (1 - cut), 0.7);
        // a short white glow follows the ball all the way in, so it stays easy to track after the coloured read ends
        // and on a hard one it stretches into a streak: longer and seamless the faster the pitch
        // Keep a white leather core against the coral warning trail.
        const fast = clamp((ab.pitch.mph - 78) / 20, 0, 1), tail = this.trail.slice(-(9 + Math.round(5 * fast)));
        const gc = offPlate ? [1, 0.32, 0.26] : [1, 0.97, 0.9];
        for (let i = 1; i < tail.length; i++) for (let q = 0; q < 3; q++) {
          const k = (i - 1 + q / 3) / (tail.length - 1);
          n = this.point(n, V.lerp(tail[i - 1].p, tail[i].p, q / 3), gc, (0.3 + 0.2 * fast) * k * k * (offPlate ? 1.3 : 1), 0.3 + 0.4 * k);
        }
        if (offPlate) n = this.point(n, ballW, [1, 0.15, 0.07], 0.85, 1.2);
      }
    }
    // A gold core fades into the club colour on home runs.
    const gold = st.bb?.hr && !st.bb.sad && !st.reducedMotion; // sad: they hit it, not you
    const tc = this.mineB.map((v) => Math.min(1, v * 0.6 + 0.45));
    const tk = this.eco ? (st.slow?4:2) : st.slow ? 9 : 3, tz = st.slow ? 0.35 : 1; // close up in the replay: finer, closer dots
    const nearBy = (p) => (gold || st.slow || !st.bb ? 1 : clamp(V.len(V.sub(p, this.cam.eye)) / 90, .34, 1)); // and beside a fielder, or just off the bat: a fine unbroken line, not a string of beads
    let seen = null;
    for (let i = 1; i < this.tracer.length; i++) for (let k = 0, w = nearBy(this.tracer[i]), tn = w < 1 ? Math.min(12, Math.ceil(tk / w)) : tk; k < tn; k++) {
      const p = V.lerp(this.tracer[i - 1], this.tracer[i], k / tn), age = i / this.tracer.length;
      if (i < this.tracer.length - 4) { if (seen && V.len(V.sub(p, seen)) < 0.3 * w) continue; seen = p; } // a ball held in slow motion must not pile its trail into one glaring blob
      if (gold) {
        n = this.point(n, p, [1, 0.45 + age * 0.45, 0.15], age * 1.8, 0.52 * tz);
        if (k === 0 && i % 2 === 0) {
          const spread = (1 - age) * tz;
          const ember = V.add(p, [Math.sin(i * 5) * spread, -spread * 2, Math.cos(i * 5) * spread]);
          n = this.point(n, ember, [1, 0.5, 0.1], 1.2 * age, 0.32 * tz);
        }
      }
      n = this.point(n, p, tc, (st.slow ? 0.7 : 1.6 * Math.sqrt(w)) * age, (0.7 + 0.6 * age) * tz * w);
    }
    // extra glow on the light banks
    for (const tw of this.towers) { n = this.point(n, tw, [1, 0.95, 0.85], this.eco ? 0.35 : 0.1, 60); if (this.eco) n = this.point(n, tw, [0.95, 0.88, 0.72], 0.06, 230); } // and a wide, faint halo in the night air
    // the humid night air: a faint shaft of haze falling from each bank toward the infield, and moths and bugs
    // circling in the light
    this.towers.forEach((tw, ti) => {
      const to = P(0, 70, 0), d = V.sub(to, tw);
      for (let k = 1; this.eco && k <= 5; k++) { const f = k / 7; n = this.point(n, V.add(tw, V.mul(d, f)), [0.9, 0.85, 0.72], 0.03 * (1 - f * 0.6), 40 + 160 * f); }
      for (let m = 0; m < 14; m++) {
        const sd = ti * 31 + m * 7.13, t = this.time * (0.6 + 0.5 * Math.sin(sd)), R = 10 + 22 * (0.5 + 0.5 * Math.sin(sd * 1.7));
        const out = 0.12 + 0.2 * (0.5 + 0.5 * Math.sin(sd * 2.3)), c0 = V.add(tw, V.mul(d, out)); // out in the beam, in front of the glare
        const pp = V.add(c0, [Math.sin(t + sd) * R + Math.sin(t * 7.1 + sd) * 0.8, Math.sin(t * 1.3 + sd * 2) * 8 + Math.sin(t * 9 + sd) * 0.6, Math.cos(t * 0.8 + sd) * R]);
        n = this.point(n, pp, [1, 0.96, 0.85], 0.8 + 0.5 * Math.sin(t * 13 + sd), Math.max(2.2, V.len(V.sub(pp, this.cam.eye)) / 140)); // never smaller than a speck on screen
      }
    });
    if (this.beacons) { const on = Math.sin(this.time * 2.4) > 0.55; this.beacons.forEach((b, i) => { if (on !== (i % 3 === 0)) n = this.point(n, b, [1, 0.12, 0.08], 0.9, 9); }); } // aircraft lights, blinking in two groups
    // soft contact shadows: a round dark blob on the ground under each player and under the ball
    const shade = (p, sz, a) => { n = this.point(n, p, [0.015, 0.012, 0.01], -a, sz); };
    const feet = (p) => {
      if (!p?.pos || !p.head || p.head.hidden || p.culled) return;
      const ground = p === this.pitcher ? p.pos[1] : 0;
      shade([p.pos[0], ground + .07, p.pos[2]], 3.15, .32);
      for (const foot of [p.footL, p.footR]) {
        const m = foot.model;
        const weight = 1 - sm((m[13] - ground - .15) / .65);
        if (weight > 0) {
          shade([m[12],ground+.055,m[14]],1.12,weight*.48);
          if(st.quality>=1 && V.len(V.sub(p.pos,this.cam.eye))<42)
            shade([m[12]+m[4]*.46,ground+.042,m[14]+m[6]*.46],.68,weight*.48);
        }
      }
    };
    feet(this.batter); feet(this.pitcher); feet(this.catcher); feet(this.ump);
    (this.fielders || []).forEach(feet); (this.runners || []).forEach(feet); if (this.railOn) this.reserves.forEach(feet);
    if (ballW) { const hk = clamp(1 - ballW[1] / 36, 0, 1); if (hk > 0.08) shade([ballW[0], 0.06, ballW[2]], 1.1 + 0.8 * (1 - hk), 0.45 * hk); }
    // particles, written after the frame's own points
    const total = n + this.stepParts(dt, n);
    // ribbon scroll
    this.ribbonMat.p = [this.time * 0.02, 0, 0, 0];
    // post
    const post = this.r.post; post.flash = Math.max(0, post.flash - dt * 2.2);
    post.bars = lerp(post.bars, st.bars || 0, 1 - Math.exp(-dt * 5)); post.fade = Math.max(st.fade || 0, post.fade - dt * 2.5);
    const W = this.cv.clientWidth, H = this.cv.clientHeight; this.r.resize(W, H, st.quality || 2);
    if (this.netItem && this.items[this.items.length - 1] !== this.netItem) { this.items.splice(this.items.indexOf(this.netItem), 1); this.items.push(this.netItem); } // see-through: drawn last
    let nearest = null; for (const p of this.people) if (!p.culled && p.pos && !p.head?.hidden) nearest = Math.min(nearest ?? 1e9, V.len(V.sub([p.pos[0], 3, p.pos[2]], this.cam.eye)));
    const scene = { mow: this.mow || 0, fieldWear: this.fieldWear || 0, fans: this.seatFans(st, ballW), still: !!st.reducedMotion || !this.shotState || this.shotState.name === "plate", nearest, towers: this.towers, show: this.eco || this.showK < .01 ? 0 : this.showK, showA: (this.showCols || [])[0], showB: (this.showCols || [])[1], fx: this.fx, attendance:this.turnout(st.attendance), wall:this.wallProfile, foul:this.foul, eco:st.quality<1, items: this.items, sky: this.sky, cam: this.cam, light: this.light, pts: this.pts, nPts: total, time: st.reducedMotion ? 0 : this.time, excite: st.reducedMotion ? 0 : this.mood?.on ? feel : this.excite, teamA: this.teamA, teamB: this.teamB, teamC: this.oppA };
    // Warm skyline at first pitch. Fade the horizon independently of field lighting.
    if(!this.light.day && !this.setNow && this.light.horizon && st.dusk!=null){
      this.dusk=lerp(this.dusk??st.dusk,st.dusk,st.reducedMotion?1:1-Math.exp(-dt*.55));
      scene.light={...this.light,horizon:V.add(this.light.horizon,V.mul([.095,.032,.016],this.dusk)),
        sky:V.add(this.light.sky,V.mul([.016,.006,.012],this.dusk))};
    }else this.dusk=null;
    if(!this.setNow) scene.light=this.evening(scene.light, st.dusk);
    if(!this.setNow && !this.light.day && !st.reducedMotion){
      // Passing cloud banks cool the fill lights gradually. Keep direct key light steady.
      const phase=this.time*.038+this.light.horizon[0]*17;
      scene.weather=sm(.5+.38*Math.sin(phase)+.12*Math.sin(phase*2.4));
      const L=scene.light; if(L.haze) scene.weather=L.haze[1]+scene.weather*L.haze[0];
      const cover=scene.weather;
      scene.light={...L,col2:V.lerp(L.col2,V.mul(L.col2,.87),cover),
        fog:V.lerp(L.fog,L.eve?.[0]>.5?[.26,.18,.13]:[.093,.115,.161],cover*.43)};
    }
    return this.r.render(this.setNow ? this.setScene(scene, st) : scene);
  };
  // the park's light under tonight's sky. A golden evening turns blue as the innings pass; a day game only gets a later sun
  SP.evening = function (L, dusk) {
    const E = root.DingersEvening, a = E && E.LOOKS[this.look]; if (!a || !a.hz) { if (this.land) for (const it of this.land) it.mat.col = [1, 1, 1]; return L; }
    const mul = (x, y) => [x[0] * y[0], x[1] * y[1], x[2] * y[2]], set = a.gold === 1 ? 1 - sm(dusk == null ? .85 : .2 + dusk * .8) : 0, b = E.LOOKS.blue;
    const v = (k) => (set ? lerp(a[k], b[k], set) : a[k]), q = (k) => (set ? V.lerp(a[k], b[k], set) : a[k]);
    if (L.day) return a.gold === 1 || a.cloud > .3 ? { ...L, col: mul(L.col, a.key), dir: a.dir ? V.norm([-.62, -.68, .3]) : L.dir, sky: mul(L.sky, a.gold === 1 ? [1.06, .96, .86] : [1.05, 1.03, 1]) } : L;
    if (this.land) for (const it of this.land) { const own = it === this.land[0], k = own ? v("land") : 1, g = own && this.parkTier; it.mat.col = [k * (1 + .15 * v("gold")) * (g ? .8 : 1), k * (g ? 1 : 1), k * (1 - .2 * v("gold")) * (g ? .55 : 1)]; } // country round a farm park, a city's ground round a big one
    return { ...L, eve: [v("gold"), v("blue"), v("stars"), v("cloud")], col: mul(L.col, q("key")), col2: mul(L.col2, q("fill")), sky: mul(L.sky, q("sky")), gnd: mul(L.gnd, q("gnd")),
      fog: V.add(L.fog, q("fog")), fogD: L.fogD * v("thick"), dir: a.dir ? V.norm(V.lerp(a.dir, L.dir, set)) : L.dir,
      haze: set ? [lerp(a.haze[0], b.haze[0], set), 0] : a.haze, horizon: V.lerp(L.horizon, V.lerp(a.hz.slice(0, 3), b.hz.slice(0, 3), set), lerp(a.hz[3], b.hz[3], set)) };
  };
  // the home park's home-run show: the lights pulse everywhere, then each park does its own thing
  SP.fireworks = function (tier = 2) { // 1: an ordinary homer, a short bright volley. 2: the full show. 3: a night to remember: the show, confetti and a second finale
    const vivid = (c) => { const m = Math.max(...c, 0.05); return c.map((v) => Math.min(1, (v / m) * 0.95 + 0.04)); }; // full-strength club colours, not washed toward white
    if (this.showT0 != null && this.time - this.showT0 < 5) return; // one show per home run, whoever asks for it
    this.excite = 1; this.showT0 = this.time; this.showCols = [vivid(this.mineA), vivid(this.mineB), WHITE];
    [0, 380, 760].forEach((t) => setTimeout(() => { this.r.post.flash = 0.07; }, t)); // a flicker of light, never a grey-out
    const style = (this.home && this.home.hr) || "fireworks";
    if (style === "quiet") return; // Wrigley: no fireworks, just the crowd
    if (style === "fountain") { // water jets along the outfield wall, in three waves
      const blue = [[0.75, 0.88, 1], [1, 1, 1], [0.55, 0.75, 1]];
      for (let w = 0; w < 3; w++) setTimeout(() => {
        for (let a = -40; a <= 40; a += 10) { const R = 420, t = (a * Math.PI) / 180, o = P(R * Math.sin(t), R * Math.cos(t), 6);
          for (let k = 0; k < 55; k++) { const sp = Math.random(); this.emit({ p: o.slice(), v: [(Math.random() - 0.5) * 16 * sp, 46 + Math.random() * 30, (Math.random() - 0.5) * 16 * sp], g: 30, drag: 0.35, life: 2.8, size: 3.4, col: blue[k % 3], a: 2 }); } }
      }, w * 650);
      return;
    }
    if (style === "apple") { // a big red apple rises behind the center-field fence
      if (!this.apple) {
        const red = { col: [0.75, 0.05, 0.05], emis: [0.35, 0.02, 0.02], spec: 0.9, shin: 60 }, stem = { col: [0.1, 0.45, 0.12], spec: 0.3 };
        this.apple = [this.add(this.m.sphere, red, M.ident()), this.add(this.m.cube, stem, M.ident())];
      }
      const [body, leaf] = this.apple, t0 = this.time;
      body.hidden = leaf.hidden = false;
      const step = () => {
        const k = this.time - t0, up = k < 1.4 ? sm(k / 1.4) : k < 4.4 ? 1 : 1 - sm((k - 4.4) / 1.4), y = -6 + up * 30;
        body.model = M.trs(P(0, 412, y), 0, [9, 8.4, 9]); body.nm = null;
        leaf.model = M.trs(P(0, 412, y + 9.5), 0.6, [1.2, 3, 2.6]); leaf.nm = null;
        if (k < 6) requestAnimationFrame(step); else body.hidden = leaf.hidden = true;
      };
      step();
    }
    const cols = [vivid(this.mineA), vivid(this.mineB), [1, 0.78, 0.32], [1, 0.3, 0.25], [0.35, 0.6, 1]];
    const spots = [P(-170, 620, 175), P(165, 620, 185), P(-20, 660, 215), P(-330, 540, 165), P(330, 540, 165)];
    // shells go up from behind the outfield: a first volley of colour, then gold willows and splitting stars, then a finale over the whole wall
    const later = (f, ms) => setTimeout(f, ms), up = (p, c, k) => this.firework(p, c, k);
    // a fan of sparks off the top of the outfield wall, the moment the ball lands
    for (let a = -40; a <= 40; a += this.eco ? 20 : 8) later(() => { const t = (a * Math.PI) / 180, o = P(405 * Math.sin(t), 405 * Math.cos(t), 14), c = cols[Math.abs(a / 8) % 2 | 0];
      for (let k = 0; k < 14; k++) this.emit({ p: o.slice(), v: [Math.sin(t) * 10 + (Math.random() - 0.5) * 16, 66 + Math.random() * 34, (Math.random() - 0.5) * 12], g: 38, drag: 0.5, life: 1.5 + Math.random() * 0.6, size: 2.2, col: k % 3 ? c : GOLD, a: 2.8, tail: 0.14 }); }, Math.abs(a) * 9);
    ["peony", "ring", "peony", "ring", "peony"].forEach((k, i) => later(() => up(spots[i], cols, k), 80 + i * 240 + Math.random() * 120));
    ["willow", "crossette", "willow", "crossette", "willow"].forEach((k, i) => later(() => up(V.add(spots[i], [0, 26, 0]), cols, k), 1550 + i * 230));
    if (tier >= 2) [2, 0, 1, 3, 4, 2].forEach((j, i) => later(() => up(V.add(spots[j], [i * 9 - 22, 48, 0]), i % 2 ? [WHITE, GOLD] : cols, "peony"), 3100 + i * 170));
    if (tier >= 3 && !this.eco) { later(() => this.confetti(90), 500); [4, 1, 2, 0, 3].forEach((j, i) => later(() => up(V.add(spots[j], [0, 60, 0]), [GOLD, WHITE], i % 2 ? "willow" : "ring"), 4600 + i * 210)); }
  };

  root.DingersStage = { Stage, P };
})(self);
