/* Dingers: the field. A flat, illustrated broadcast view from behind home plate, drawn on a 2D canvas.
   The still parts (stadium, grass, dirt, chalk, paper grain) are painted once per size into an offscreen canvas;
   each frame adds the pitcher, batter, strike zone, ball and trail on top. */
(function (root) {
  "use strict";
  const S = root.DingersSim;

  const C = {
    sky: "#0b1730", sky2: "#102244", stands: "#1b2a49", stands2: "#22355a", deck: "#0c1528", eye: "#0d2619",
    wall: "#1c5235", wallTop: "#f2c94c", track: "#a97b4f", grass1: "#3c8838", grass2: "#47973f", dirt: "#c69462",
    dirt2: "#b5834f", chalk: "#f6f1e4", ink: "#142019", lamp: "#fff6d6",
  };
  const CROWD = ["#e8e2d3", "#c94f4f", "#4f7fc9", "#d9b44a", "#8a94a6", "#5aa36b", "#d98a4a", "#2b2f3a"];

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // paper grain: one small tile, made once
  let grain = null;
  function grainTile() {
    if (grain) return grain;
    const g = document.createElement("canvas"); g.width = g.height = 180;
    const x = g.getContext("2d"), r = rng(7), img = x.createImageData(180, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 200 + r() * 55; img.data[i] = v; img.data[i + 1] = v - 6; img.data[i + 2] = v - 18; img.data[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    x.strokeStyle = "rgba(120,96,60,.18)"; x.lineWidth = 0.6;
    for (let i = 0; i < 26; i++) { // fibres
      const a = r() * 180, b = r() * 180, l = 6 + r() * 14, t = r() * Math.PI;
      x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke();
    }
    grain = g; return g;
  }

  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const lerp = (a, b, t) => a + (b - a) * t;

  function Field(canvas, opts) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.bg = document.createElement("canvas");
    this.opts = opts || {}; this.ab = null; this.no = ""; this.jersey = "";
    this.gear = { bat: "#d9b98a", helmet: "#1f3d73", cleats: "#15171c", gloves: "#e9e6dc" };
    this.team = { a: "#1f3d73", b: "#ffb000" }; this.opp = { a: "#8c1d2c", b: "#1c2c4c" }; // set by the app: your club and today's opponent
    this.W = 1; this.H = 1;
  }
  // how far down the page's own overlays (score bug, batter tag) reach over the middle of the canvas, in canvas px
  Field.prototype.hudBottom = function () {
    if (typeof document === "undefined") return 0;
    const c = this.cv.getBoundingClientRect(); let b = 0;
    this.tags = 0; // the lowest edge of the tags anywhere: the batter's helmet stays under it
    for (const id of ["sit", "abTag"]) {
      const el = document.getElementById(id); if (!el || el.hidden) continue;
      const r = el.getBoundingClientRect(); if (!r.height) continue;
      this.tags = Math.max(this.tags, r.bottom - c.top);
      const mid = c.left + c.width / 2, half = Math.min(c.width * 0.42, 260) / 2 + 8; // only overlays over the board's span count
      if (r.right > mid - half && r.left < mid + half) b = Math.max(b, r.bottom - c.top);
    }
    return b;
  };
  Field.prototype.resize = function () {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
    if (W === this.W && H === this.H && this.dpr === dpr && this.bgOk) return;
    this.W = W; this.H = H; this.dpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    this.bg.width = this.cv.width; this.bg.height = this.cv.height;
    this.hy = H * (this.opts.hero ? 0.36 : 0.3);
    this.f = Math.min(H * 1.5, W * 1.9);
    if (this.opts.hero) this.f = Math.min(H * 1.6, W * 1.25);
    this.paintBg(); this.bgOk = true;
  };
  // the day's ballpark (an id from parks.js, or null for the plain park)
  Field.prototype.setPark = function (id, level, style, crowd) { style = style || ""; crowd = crowd == null ? null : Math.round(crowd * 20) / 20; if (level !== this.level || (id || null) !== (this.park || null) || style !== (this.style || "") || crowd !== (this.crowd ?? null)) { this.level = level; this.park = id || null; this.style = style; this.crowd = crowd; this.bgOk = false; } };
  Field.prototype.setDay = function (no) { if (no !== this.no) { this.no = no; this.bgOk = false; } };

  const CAM = { y: -11, z: 4.45 };
  Field.prototype.P = function (x, y, z) {
    const d = Math.max(0.6, y - CAM.y);
    return [this.W / 2 + (this.f * x) / d, this.hy + (this.f * (CAM.z - z)) / d, this.f / d];
  };
  Field.prototype.poly = function (ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => { const q = this.P(p[0], p[1], p[2] || 0); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.closePath();
  };

  Field.prototype.paintBg = function () {
    const ctx = this.bg.getContext("2d"), W = this.W, H = this.H, hy = this.hy, r = rng(11);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // sky
    const day = this.style === "day", dusk = ctx.createLinearGradient(0, 0, 0, hy); // a day game (complex ball, a big league day game): blue sky, lights off
    dusk.addColorStop(0, day ? "#4f8fd0" : C.sky);
    dusk.addColorStop(.6, day ? "#8fbfe6" : C.sky2);
    dusk.addColorStop(1, day ? "#d6e4ec" : "#966c70");
    ctx.fillStyle = dusk; ctx.fillRect(0, 0, W, H);
    const wallTop = this.P(0, 405, 9)[1];
    const size = ({R:.12,COL:.2,A:.28,"A+":.38,AA:.52,AAA:.72})[this.level] || 1;
    const lower = wallTop - H * 0.085*size, deck = lower - H * 0.018*size, upper = deck - H * 0.085*size;
    // light towers
    for (const side of [-1, 1]) {
      const x = W / 2 + side * W * 0.43, top = Math.max(8, upper - H * 0.17);
      ctx.fillStyle = "#2a3550"; ctx.fillRect(x - 2, top + 16, 4, upper - top);
      ctx.fillStyle = "#1a2236"; ctx.fillRect(x - 22, top, 44, 22);
      ctx.fillStyle = day ? "#5b6476" : C.lamp;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) ctx.fillRect(x - 19 + i * 10, top + 3 + j * 9, 7, 6);
      if (day) continue;
      const glow = ctx.createRadialGradient(x, top + 11, 3, x, top + 11, 58);
      glow.addColorStop(0, "rgba(255,246,214,.43)");
      glow.addColorStop(1, "rgba(208,222,255,0)");
      ctx.fillStyle = glow; ctx.fillRect(x - 58, top - 47, 116, 116);
    }
    // stands: upper deck, facade, lower bowl
    ctx.fillStyle = C.stands2; ctx.fillRect(0, upper, W, deck - upper);
    ctx.fillStyle = C.deck; ctx.fillRect(0, deck, W, lower - deck);
    ctx.fillStyle = C.stands; ctx.fillRect(0, lower, W, wallTop - lower + 2);
    // crowd
    const eyeW = (this.f * 70) / 416;
    const fill = this.crowd != null ? Math.min(1, Math.max(0.06, (this.crowd - 0.35) / 0.65)) : this.level === "R" ? 0.08 : 1; // a rookie-ball back field has a few dozen people, not a full bowl
    for (const [a, b] of [[upper + 2, deck - 2], [lower + 2, wallTop - 1]]) {
      const n = Math.round((W * (b - a)) / 26 * fill);
      for (let i = 0; i < n; i++) {
        const x = r() * W, y = a + r() * (b - a);
        if (Math.abs(x - W / 2) < eyeW / 2 + 2 && b > lower) continue;
        ctx.fillStyle = CROWD[(r() * CROWD.length) | 0];
        ctx.fillRect(x, y, 2.2, 2.2);
      }
    }
    // batter's eye (dark, so the pitch reads)
    ctx.fillStyle = C.eye; ctx.fillRect(W / 2 - eyeW / 2, deck, eyeW, wallTop - deck + 2);
    // scoreboard: the one terminal thing in the park
    // it hangs below the score bug and the batter tag laid over the top of the field, so nothing covers its text
    const sbW = Math.min(W * 0.42, 260), sbH = Math.max(26, Math.min(48, H * 0.075)), sbY = Math.max(4, upper - sbH - H * 0.03, (this.hb = this.hudBottom()) + 6);
    this.board = { half: sbW / 2, bottom: sbY + sbH };
    ctx.fillStyle = "#000"; ctx.fillRect(W / 2 - sbW / 2, sbY, sbW, sbH);
    ctx.strokeStyle = "#2d3a2f"; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - sbW / 2, sbY, sbW, sbH);
    if (upper > sbY + sbH) { ctx.fillStyle = "#3a4a66"; ctx.fillRect(W / 2 - 3, sbY + sbH, 6, upper - sbY - sbH); }
    ctx.fillStyle = "#8dff9c"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // the text always fits inside the board, however narrow the screen
    const label = this.no ? `DINGERS  ${this.no}` : "DINGERS";
    let fs = Math.round(sbH * 0.62); ctx.font = `${fs}px VT323, ui-monospace, monospace`;
    const tw = ctx.measureText(label).width; if (tw > sbW - 16) { fs = Math.max(12, Math.floor((fs * (sbW - 16)) / tw)); ctx.font = `${fs}px VT323, ui-monospace, monospace`; }
    ctx.shadowColor = "rgba(141,255,156,.6)"; ctx.shadowBlur = 6;
    ctx.fillText(label, W / 2, sbY + sbH / 2 + 1);
    ctx.shadowBlur = 0;

    // grass base
    ctx.fillStyle = C.grass1; ctx.fillRect(0, wallTop, W, H);
    // mowing stripes
    for (let y = 16, k = 0; y < 420; y += 24, k++) {
      if (k % 2) continue;
      this.poly(ctx, [[-500, y], [500, y], [500, y + 24], [-500, y + 24]]); ctx.fillStyle = C.grass2; ctx.fill();
    }
    // warning track and wall
    const pk = this.park;
    const arc = (dd, z) => { const pts = []; for (let a = -56; a <= 56; a += 2) { const R = (pk ? S.parks.simWall(pk, a) : S.wall(a)) + dd, t = (a * Math.PI) / 180; pts.push([R * Math.sin(t), R * Math.cos(t), z === "top" ? (pk ? S.parks.height(pk, a) : 8) : z]); } return pts; };
    const tIn = arc(-15, 0), tOut = arc(0, 0);
    this.poly(ctx, tIn.concat(tOut.slice().reverse())); ctx.fillStyle = C.track; ctx.fill();
    const wB = arc(0, 0), wT = arc(0, "top");
    this.poly(ctx, wB.concat(wT.slice().reverse())); ctx.fillStyle = C.wall; ctx.fill();
    ctx.beginPath(); wT.forEach((p, i) => { const q = this.P(...p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.strokeStyle = C.wallTop; ctx.lineWidth = 1.5; ctx.stroke();
    // distance marker in centre
    const dm = this.P(0, pk ? S.parks.simWall(pk, 0) : 400, 4.2), dmSize = Math.round(dm[2] * 4.5);
    if (dmSize >= 12) { ctx.fillStyle = "#e9e4d4"; ctx.font = `${dmSize}px VT323, ui-monospace, monospace`; ctx.fillText(pk ? String(Math.round(S.parks.wall(pk, 0))) : "400", dm[0], dm[1]); }

    // infield dirt (the skin), then the infield grass on top
    const skin = []; for (let a = -110; a <= 110; a += 4) { const t = (a * Math.PI) / 180; skin.push([95 * Math.sin(t), 60.5 + 95 * Math.cos(t)]); }
    this.poly(ctx, skin); ctx.fillStyle = C.dirt; ctx.fill();
    this.poly(ctx, [[0, 13], [58, 66], [0, 117], [-58, 66]]); ctx.fillStyle = C.grass1; ctx.fill();
    // stripes on the infield grass, clipped
    ctx.save(); this.poly(ctx, [[0, 13], [58, 66], [0, 117], [-58, 66]]); ctx.clip();
    for (let y = 16, k = 0; y < 120; y += 24, k++) { if (k % 2) continue; this.poly(ctx, [[-100, y], [100, y], [100, y + 24], [-100, y + 24]]); ctx.fillStyle = C.grass2; ctx.fill(); }
    ctx.restore();
    this.poly(ctx, [[0, 13], [58, 66], [0, 117], [-58, 66]]); ctx.strokeStyle = "rgba(20,32,25,.35)"; ctx.lineWidth = 1; ctx.stroke();
    // bases
    const bag = (x, y) => { this.poly(ctx, [[x, y - 1.1, 0.3], [x + 1.1, y, 0.3], [x, y + 1.1, 0.3], [x - 1.1, y, 0.3]]); ctx.fillStyle = C.chalk; ctx.fill(); };
    bag(0, 127.3); bag(63.6, 63.6); bag(-63.6, 63.6);
    // mound
    const mound = []; for (let a = 0; a < 360; a += 10) { const t = (a * Math.PI) / 180; mound.push([9 * Math.sin(t), 60.5 + 9 * Math.cos(t), 0.35]); }
    this.poly(ctx, mound); ctx.fillStyle = C.dirt; ctx.fill(); ctx.strokeStyle = C.dirt2; ctx.lineWidth = 1.2; ctx.stroke();
    this.poly(ctx, [[-1, 60.3, 0.83], [1, 60.3, 0.83], [1, 60.8, 0.83], [-1, 60.8, 0.83]]); ctx.fillStyle = C.chalk; ctx.fill();
    // home plate circle (clipped to what's in front of the camera)
    const home = []; for (let a = -70; a <= 250; a += 8) { const t = (a * Math.PI) / 180; home.push([13 * Math.cos(t), Math.max(-7.5, 0.7 + 13 * Math.sin(t))]); }
    this.poly(ctx, home); ctx.fillStyle = C.dirt; ctx.fill();
    // foul lines and batter's boxes
    ctx.strokeStyle = C.chalk; ctx.lineWidth = 2; ctx.lineCap = "round";
    for (const s of [-1, 1]) {
      const a = this.P(s * 3, 3, 0), b = this.P(s * 330 * 0.7071, 330 * 0.7071, 0);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      this.poly(ctx, [[s * 1.2, -3], [s * 5.2, -3], [s * 5.2, 3], [s * 1.2, 3]]); ctx.lineWidth = 1.6; ctx.stroke();
    }
    this.poly(ctx, [[-0.71, 1.42], [0.71, 1.42], [0.71, 0.71], [0, 0], [-0.71, 0.71]]); ctx.fillStyle = C.chalk; ctx.fill();
    ctx.strokeStyle = "rgba(20,32,25,.5)"; ctx.lineWidth = 1; ctx.stroke();

    // Bake the pool of stadium light into the static layer.
    const light = ctx.createRadialGradient(W / 2, H * .62, 0, W / 2, H * .62, Math.hypot(W, H) * .55);
    light.addColorStop(0, "rgba(255,241,194,.12)");
    light.addColorStop(.48, "rgba(20,56,74,.06)");
    light.addColorStop(1, "rgba(4,11,33,.53)");
    ctx.fillStyle = light; ctx.fillRect(0, wallTop, W, H - wallTop);
    // paper grain over everything
    ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.22;
    ctx.fillStyle = ctx.createPattern(grainTile(), "repeat"); ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  /* ---------- people ---------- */
  function limb(ctx, pts, w, color) {
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineWidth = w; ctx.strokeStyle = C.ink; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke();
    ctx.lineWidth = w - 0.16; ctx.strokeStyle = color; ctx.stroke();
  }

  // pitcher: p = windup 0..1 (1 = release), after = follow-through 0..1. Drawn facing the camera, in feet.
  Field.prototype.drawPitcher = function (ctx, hand, p, after) {
    const base = this.P(0, 60.5, 0.83), k = base[2];
    ctx.save(); ctx.translate(base[0], base[1]); ctx.scale(k * (hand === "L" ? -1 : 1), k);
    const lean = after ? ease(Math.min(1, after)) : 0;
    ctx.translate(0, lean * 0.4); ctx.scale(1 + lean * 0.06, 1 + lean * 0.06);
    const top = !!(this.ab2 && this.ab2.top), home = top !== !!this.road, jersey = home ? "#f1eee5" : "#c3c8d0", trim = (top ? this.team : this.opp).a, pants = home ? "#f1eee5" : "#cfd2d8", skin = "#c58d68", glove = "#6b3e1e"; // the visitors' road greys, or your whites when you pitch
    // legs: right (screen left) is the post leg; left (screen right) kicks then strides
    const kick = p < 0.35 ? 0 : p < 0.62 ? (p - 0.35) / 0.27 : p < 0.85 ? 1 - (p - 0.62) / 0.23 : 0;
    const stride = p < 0.62 ? 0 : Math.min(1, (p - 0.62) / 0.3) + lean * 0.2;
    limb(ctx, [[-0.35, -3.1], [-0.5 - stride * 0.2, -1.6], [-0.55 - stride * 0.3, 0]], 0.5, pants);
    const kx = 0.4 + stride * 0.9, ky = -1.6 - kick * 1.3;
    limb(ctx, [[0.35, -3.1], [kx, ky], [0.55 + stride * 1.1, kick > 0.05 ? ky + 1.2 : -0.05 + stride * 0.15]], 0.5, pants);
    // torso
    ctx.fillStyle = jersey; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(-0.75, -5.2); ctx.lineTo(0.75, -5.2); ctx.lineTo(0.6, -3.0); ctx.lineTo(-0.6, -3.0); ctx.closePath(); ctx.fill(); ctx.stroke();
    shade(ctx, -0.75, -5.2, 1.5, 2.2);
    ctx.fillStyle = trim; ctx.fillRect(-0.6, -3.25, 1.2, 0.2);
    ctx.fillRect(-0.04, -5.15, 0.08, 2.0); // the placket piping down the front
    // glove arm (screen right) tucks in; throwing arm (screen left) loads and comes over the top
    const g = p < 0.5 ? [0.1, -4.4] : [0.55 + kick * 0.2, -4.7];
    limb(ctx, [[0.7, -5.0], [0.75, -4.4], g], 0.36, jersey);
    ctx.fillStyle = glove; ctx.beginPath(); ctx.ellipse(g[0],g[1],.39,.47,-.25,0,7); ctx.fill(); ctx.lineWidth=.06; ctx.stroke();
    ctx.strokeStyle="#bd8256"; ctx.lineWidth=.035;
    for(const offset of [-.2,-.06,.08,.22]){
      ctx.beginPath();ctx.moveTo(g[0]+offset,g[1]+.08);
      ctx.lineTo(g[0]+offset-.08,g[1]-.32);ctx.stroke();
    }
    ctx.strokeStyle=C.ink;
    let hx, hy;
    if (after) { hx = lerp(-1.0, 0.5, lean); hy = lerp(-6.1, -3.3, lean); }
    else if (p < 0.5) { hx = 0; hy = -4.4; }
    else if (p < 0.8) { const t = (p - 0.5) / 0.3; hx = lerp(0, -1.5, t); hy = lerp(-4.4, -4.0 - t * 1.4, t); }
    else { const t = (p - 0.8) / 0.2; hx = lerp(-1.5, -1.0, t); hy = lerp(-5.4, -6.1, t); }
    limb(ctx, [[-0.7, -5.0], [(-0.7 + hx) / 2 - 0.3, (-5.0 + hy) / 2], [hx, hy]], 0.36, jersey);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hx, hy, 0.16, 0, 7); ctx.fill();
    // head and cap
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -5.65, 0.4, 0, 7); ctx.fill(); ctx.lineWidth = 0.07; ctx.stroke();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(0, -5.78, 0.42, Math.PI, 0); ctx.fill();
    ctx.fillRect(-0.48, -5.8, 0.96, 0.12);
    ctx.restore();
  };

  // batter, seen from behind the catcher: profile, facing the plate. swing: null or 0..1
  Field.prototype.drawBatter = function (ctx, side, swing, jersey) {
    const x = side === "L" ? 2.9 : -2.9, base = this.P(x, 0.4, 0), f = base[2];
    // on a tall, narrow screen his usual spot runs off the edge: bring him in, and a little smaller so he still clears the
    // strike zone. REACH is how far he and his bat stretch away from the plate, IN how far he leans over it (both in feet)
    const REACH = 1.75, IN = 0.95, half = this.W / 2 - 4; let k = f, bx = base[0];
    if (Math.abs(x) * f + REACH * f > half) {
      k = Math.max(0.6 * f, Math.min(f, (half - 0.95 * f) / (REACH + IN)));
      bx = this.W / 2 + Math.sign(x) * Math.min(Math.abs(x) * f, half - REACH * k);
    }
    // on a wide, short screen he'd stand up into the score bug and tags: cap his height (7.7 ft to the tip of the bat in his stance, which sits above the helmet)
    const under = (y) => { k = Math.min(k, Math.max(0.5 * f, (base[1] - (y || 0) - 4) / 7.7)); };
    under(0); under(this.tags);
    if (this.board && Math.abs(bx - this.W / 2) - 0.8 * k < this.board.half) under(this.board.bottom); // and off the scoreboard's lettering
    drawBatterAt(ctx, bx, base[1], k, side, swing, Object.assign({ team: this.team }, this.gear, this.ab2 && this.ab2.top ? { team: this.opp, helmet: this.opp.a, road: !this.road } : { road: !!this.road }), this.ab2 && this.ab2.top ? "" : jersey);
  };
  // soft light from the upper left: a figure reads as round instead of flat paper
  function shade(ctx, x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "rgba(255,255,255,.18)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.22)");
    ctx.save(); ctx.globalCompositeOperation = "source-atop"; ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.restore();
  }
  /* the play itself, from the same plan as the 3D park (planPlay in world.js): who fields it, who covers each bag, when
     every throw leaves and lands, and where the runners go. Here each player is just a spot at time T, in rules feet. */
  const BAGS = [[0, 0], [63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]], LEADS = [0, 12, 15, 9];
  const STAND = [null, [61.2, 63.6], [0, 124.9], [-61.2, 63.6], [0, 2.2], [0, 60.5]];
  const toward = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return L < 1e-3 ? b : [lerp(a[0], b[0], Math.min(1, d / L)), lerp(a[1], b[1], Math.min(1, d / L))]; };
  const round = (b, d) => { let i = b; while (d > 90 && i < 4) { d -= 90; i++; } return i >= 4 ? BAGS[4] : toward(BAGS[i], BAGS[i + 1], (d / 90) * Math.hypot(BAGS[i + 1][0] - BAGS[i][0], BAGS[i + 1][1] - BAGS[i][1])); };
  Field.prototype.homes = function (ab) {
    const pull = ab.bh === "R" ? -1 : 1;
    if (ab.shift === "shift") return [[pull * -55, 95], [pull * 8, 144], [pull * 42, 138], [pull * 72, 98], [pull * 146, 256], [pull * 36, 300], [pull * -140, 252]];
    const pos = ab.shift === "in" ? [[52, 72], [20, 92], [-20, 92], [-52, 72], [-140, 228], [0, 268], [140, 228]]
      : ab.shift === "deep" ? [[62, 86], [34, 142], [-34, 142], [-62, 86], [-168, 272], [0, 328], [168, 272]]
        : [[60, 88], [32, 138], [-32, 138], [-60, 88], [-150, 248], [0, 303], [150, 248]];
    if (ab.runners && ab.runners[0]) { pos[0] = [69, 60]; if (ab.shift !== "in") { pos[1] = [31, 132]; pos[2] = [-31, 132]; } } // the first baseman holds the runner on, and the middle comes in to double-play depth
    return pos;
  };
  Field.prototype.follow = function (st, ab) {
    const SP = root.DingersStage && root.DingersStage.Stage.prototype, now = performance.now();
    const bb = st && st.bb && !st.bb.foul && st.bb.dur && st.bb.rb ? st.bb : null, wk = st && st.walk;
    const key = bb ? `${bb.to.x}|${bb.to.y}|${bb.dur}` : wk ? "w" + wk.key : null;
    if (!key && this.play && this.playAb === ab && st && st.mode === "result") { this.play.T += Math.min(0.1, (now - this.playAt) / 1000); this.playAt = now; return this.play; } // the card is up: finish the play
    if (!key || !SP || !SP.planPlay) { this.play = null; return null; }
    if (!this.play || this.play.id !== key) {
      const me = { fieldHome: this.homes(ab), park: this.park, time: 0, spotOf: SP.spotOf, planRuns: SP.planRuns };
      const ball = bb || { rb: wk.rb, ra: wk.ra, runs: wk.runs, reach: true, out: false, ground: true, dur: 0, walk: true };
      const go = SP.planRuns.call(me, ball), f = bb ? SP.planPlay.call(me, bb) : null;
      if (f) for (const b in go.plan) { const g = go.plan[b], t = g.out && f.throws.find((q) => q.to === g.to); if (t) g.speed = Math.max(14, Math.min(29, ((g.to - b) * 90 - LEADS[b]) / (t.arr + 0.15 - go.wait))); }
      this.play = { id: key, f, go, bb: ball, T: 0, t0: now }; this.playAb = ab;
    }
    this.playAt = now; this.play.T = bb ? (bb.playTime ?? Math.max(0, bb.u) * Math.max(0.6, bb.dur / 1000)) : (wk.playTime ?? (now - this.play.t0) / 1000);
    return this.play;
  };
  // where fielder i is at time T
  function fielderAt(f, i, home, T) {
    const base = f.cover.indexOf(i);
    if (i === f.who) {
      const at = T > 0.22 ? toward(home, f.spot, f.pace * (T - 0.22)) : home;
      return f.carry && T > f.grab + 0.2 ? toward(f.spot, STAND[f.carry], 30 * (T - f.grab - 0.2)) : at;
    }
    if (base > 0 && f.runs[base]) return T > 0.3 ? toward(home, base===6?f.cutoff:STAND[base], f.runs[base] * (T - 0.3)) : home;
    if(f.backup?.who===i) return toward(home,f.backup.at,24*Math.max(0,T-.22));
    return home;
  }
  function runnerAt(go, b, T) { // null once he's scored or been put out
    const g = go.plan[b], lead = LEADS[b]; if (!g) return round(b, lead);
    if (go.tag && T <= go.wait) return round(b, Math.max(0, lead - 24 * T));
    const d0 = go.tag ? 0 : lead, end = (g.to - b) * 90, t = Math.min(T, go.until) - go.wait, d = d0 + Math.max(0, t) * (g.speed || go.speed);
    if(g.stranded && d>=end-16) return null;
    if(d>=end && g.to===4 && !g.out) {
      const exit=(d-end)*17/go.speed;
      return exit>=100?null:[.95*exit,.0028*exit*exit-.25*exit];
    }
    if(g.out && d>end+25) return null;
    return d >= end && g.to === b ? round(b, 0) : round(b, Math.min(d, end));
  }
  function batterAt(p, side, T) { // out of the box and down the line; null while he's still swinging
    const bb = p.bb, f = p.f, box = [side === "L" ? 3.2 : -3.2, 0.4]; if (T < 0.32) return null;
    const safe = bb.reach || (f && f.force), to = { "1B": 1, "2B": 2, "3B": 3, HR: 4 }[bb.bk] || 1;
    const v = bb.walk ? 15 : bb.bk==="HR" ? 20 : safe ? 25 : f && f.beat ? Math.max(16, Math.min(28, 90 / (f.beat - 0.12))) : 26;
    let d = (T - 0.32) * v; if (!safe && f && f.air && T > f.grab) d = Math.max(0, f.grab - 0.32) * v + (T - Math.max(0.32, f.grab)) * 16;
    if(d>360 && bb.hr) {
      const exit=(d-360)*17/v;
      return exit>=100?null:[.95*exit,.0028*exit*exit-.25*exit];
    }
    if(!safe && d>104) return d>204?null:[73.4+.39*(d-104),65.7-.65*(d-104)];
    if (!safe) return d <= 90 ? toward(box, BAGS[1], d) : [63.6 + Math.min(14, d - 90) * 0.7, 63.6 + Math.min(14, d - 90) * 0.15];
    d = Math.min(d, to * 90); return d <= 90 ? toward(box, BAGS[1], d) : round(1, d - 90);
  }
  // the ball once it's down, fielded or thrown; null while it's still on its way from the bat
  function ballIn(p, T) {
    const f = p.f, bb = p.bb; if (!f || bb.hr) return null;
    if (T < f.grab) {
      const t = T - bb.dur / 1000; if (f.out || t < 0) return null;
      const [s, z] = root.DingersBroadcast.runAt(f.path, Math.min(f.rollT, t)), D = Math.hypot(bb.to.x, bb.to.y) || 1; return { x: bb.to.x / D * s, y: bb.to.y / D * s, z };
    }
    let at = f.carry ? fielderAt(f, f.who, f.spot, T) : f.spot;
    for (const t of f.throws) {
      if (T < t.rel) break;
      const to = t.to===6 ? f.cutoff : STAND[t.to]; if (T < t.arr) { const r = (T - t.rel) / (t.arr - t.rel); return { x: lerp(at[0], to[0], r), y: lerp(at[1], to[1], r), z: 4.5 + 4 * r * (1 - r) * t.lob }; }
      at = to;
    }
    return { x: at[0] + 0.6, y: at[1], z: 4 };
  }
  // a small far-off player: fielders in the visitors' greys, runners in your club's whites with a batting helmet
  function drawMini(ctx, q, jersey, trim, helmet, run, reach) { // run: his stride (radians) while he's moving; reach: glove up for the ball
    const k = q[2]; if (k < 1.2) return;
    ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(k, k);
    const s = run == null ? 0 : Math.sin(run), up = run == null ? 0 : 0.9;
    limb(ctx, [[-0.3, -3.0], [-0.5 - s * 0.35, -1.5 - up * 0.3 * Math.max(0, s)], [-0.6 - s * 0.7 + up * 0.5, -up * Math.max(0, s)]], 0.5, jersey);
    limb(ctx, [[0.3, -3.0], [0.5 + s * 0.35, -1.5 - up * 0.3 * Math.max(0, -s)], [0.6 + s * 0.7 - up * 0.5, -up * Math.max(0, -s)]], 0.5, jersey);
    ctx.fillStyle = jersey; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.moveTo(-0.7, -5.1); ctx.lineTo(0.7, -5.1); ctx.lineTo(0.55, -2.9); ctx.lineTo(-0.55, -2.9); ctx.closePath(); ctx.fill(); ctx.stroke();
    limb(ctx, [[-0.65, -4.9], [-0.95+.35*s, -3.9], [-0.8+.68*s, -3.2-up*.7]], 0.34, jersey); limb(ctx, reach ? [[0.65, -4.9], [1.05, -5.0], [1.15, -5.7]] : [[0.65, -4.9], [0.95-.35*s, -3.9], [0.8-.68*s, -3.2-up*.7]], 0.34, jersey);
    if (reach) { ctx.fillStyle = "#6b3e1e"; ctx.beginPath(); ctx.arc(1.15, -5.85, 0.34, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = trim; ctx.fillRect(-0.55, -3.15, 1.1, 0.2);
    ctx.fillStyle = "#c08a66"; ctx.beginPath(); ctx.arc(0, -5.7, 0.58, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#3a2416"; ctx.beginPath(); ctx.ellipse(0, -5.42, 0.32, 0.09, 0, 0, 7); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(0, -5.95, helmet ? 0.62 : 0.56, Math.PI, 0); ctx.fill();
    ctx.restore();
  }
  // the defence at its spots and anyone on base (drawn deepest first so nearer players overlap them)
  Field.prototype.drawPlayers = function (ctx, ab, p) {
    if (!ab) return;
    const T = p ? p.T : 0, f = p && p.f, list = [];
    const add = (fn, run, reach) => { const at = fn(T); if (!at) return; const was = p ? fn(Math.max(0, T - 0.05)) || at : at, moving = Math.hypot(at[0] - was[0], at[1] - was[1]) > 0.15; list.push({ x: at[0], y: at[1], run, stride: moving ? T * 17 + list.length : null, reach }); };
    this.homes(ab).forEach((h, i) => {
      const t = f && f.throws.find((q) => f.cover[q.to] === i), soon = t ? t.arr : f && f.who === i ? f.grab : null;
      add((q) => (f ? fielderAt(f, i, h, q) : h), false, soon != null && T > soon - 0.3 && T < soon + 0.35);
    });
    if (f && this.pitcherRuns(p)) add((q) => fielderAt(f, 7, [0, 56.2], q), false, f.who === 7 && Math.abs(T - f.grab) < 0.3);
    (ab.runners || []).forEach((on, i) => { if (on) add((q) => (p ? runnerAt(p.go, i + 1, q) : round(i + 1, LEADS[i + 1])), true); });
    if (p && batterAt(p, ab.bh, T)) add((q) => batterAt(p, ab.bh, q), true);
    list.sort((a, b) => b.y - a.y).forEach((m) => {
      const q = this.P(m.x, m.y, 0);
      if (q[0] < -40 || q[0] > this.W + 40) return;
      const ours = !m.run === !!ab.top; drawMini(ctx, q, ours !== !!this.road ? "#f1eee5" : "#c3c8d0", (ours ? this.team : this.opp).a, m.run, m.stride, m.reach);
    });
  };
  // the pitcher leaves the mound only when the play needs him
  Field.prototype.pitcherRuns = function (p) { return !!(p && p.f && p.T > 0.3 && (p.f.who === 7 || p.f.cover.includes(7))); };
  function drawBatterAt(ctx, bx, by, k, side, swing, gear, jersey) {
    ctx.save(); ctx.translate(bx, by); ctx.scale(k * (side === "L" ? -1 : 1), k);
    const white = gear.road ? "#c3c8d0" : "#f1eee5", navy = (gear.team && gear.team.a) || "#1c2c4c", skin = "#b98563";
    const sw = swing == null ? 0 : ease(Math.min(1, swing));
    const turn = Math.min(1, sw * 1.4);
    // legs (feet apart along the line to the pitcher, so we see both)
    limb(ctx, [[-0.2, -3.0], [-0.75, -1.6], [-0.7, -0.15]], 0.55, white);
    limb(ctx, [[0.35, -3.0], [0.8 + turn * 0.25, -1.6], [0.75 + turn * 0.35, -0.15]], 0.55, white);
    for (const fx of [-0.7, 0.75 + turn * 0.35]) { // stirrups + cleats
      ctx.fillStyle = navy; ctx.fillRect(fx - 0.24, -0.85, 0.48, 0.55);
      ctx.fillStyle = gear.cleats; ctx.beginPath(); ctx.ellipse(fx + 0.12, -0.16, 0.41, 0.19, 0, 0, 7); ctx.fill();
      ctx.lineWidth = 0.06; ctx.strokeStyle = C.ink; ctx.stroke();
    }
    // torso, back to us, number on it
    ctx.save(); ctx.translate(0.1, -3.0); ctx.rotate(-0.12 + turn * 0.18);
    ctx.fillStyle = white; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(-0.7, 0); ctx.lineTo(0.65, 0); ctx.lineTo(0.8, -2.05); ctx.lineTo(-0.85, -2.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    shade(ctx, -0.85, -2.1, 1.65, 2.1);
    ctx.fillStyle = navy; ctx.fillRect(-0.7, -0.22, 1.35, 0.18);
    if (jersey) {
      ctx.save(); ctx.scale(side === "L" ? -1 : 1, 1);
      ctx.fillStyle = navy; ctx.font = "700 0.9px 'IBM Plex Mono', ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(jersey, 0, -1.1); ctx.restore();
    }
    ctx.restore();
    // arms + bat. Hands start by the back shoulder, the bat points up and back; the swing brings it level through the zone
    const hx = lerp(-0.25, 0.9, turn), hy = lerp(-5.0, -4.35, turn);
    limb(ctx, [[-0.6, -4.9], [lerp(-0.8, 0.1, turn), -4.3], [hx, hy]], 0.36, white);
    limb(ctx, [[0.6, -4.9], [lerp(0.5, 0.6, turn), -4.4], [hx + 0.05, hy + 0.05]], 0.36, white);
    const ang = ((-118 + sw * 250) * Math.PI) / 180, L = 2.85;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
    ctx.fillStyle = gear.bat; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(0, -0.05); ctx.lineTo(L * 0.55, -0.07); ctx.lineTo(L, -0.14); ctx.arc(L, 0, 0.14, -Math.PI / 2, Math.PI / 2); ctx.lineTo(L * 0.55, 0.07); ctx.lineTo(0, 0.05); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#222"; ctx.fillRect(-0.1, -0.07, 0.25, 0.14);
    ctx.restore();
    ctx.fillStyle = gear.gloves || "#e9e6dc"; ctx.beginPath(); ctx.arc(hx, hy, 0.2, 0, 7); ctx.fill(); ctx.lineWidth = 0.05; ctx.stroke(); // batting gloves
    // head + helmet with ear flap
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0.15, -5.75, 0.55, 0, 7); ctx.fill();
    ctx.fillStyle = "#3a2416"; ctx.beginPath(); ctx.ellipse(0.18, -5.48, 0.28, 0.08, 0, 0, 7); ctx.fill();
    ctx.fillStyle = gear.helmet; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.arc(0.12, -5.9, 0.62, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(0.78, -5.7); ctx.lineTo(0.2, -5.62); ctx.lineTo(-0.15, -5.3); ctx.lineTo(-0.48, -5.48); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(-0.05, -5.85, 0.18, 0.08, -0.5, 0, 7); ctx.fill();
    ctx.restore();
  }

  /* ---------- frame ---------- */
  Field.prototype.ballAt = function (ab, s) { return S.pitchPos(ab, s); };
  Field.prototype.drawBall = function (ctx, w, scale) {
    const q = this.P(w.x, w.y, w.z), r = Math.max(4, this.f * 0.2 * (scale || 1) / Math.max(1, w.y - CAM.y)); // bigger than life, for phones
    const sh = this.P(w.x, w.y, 0);
    ctx.fillStyle = "rgba(10,20,10,.28)"; ctx.beginPath(); ctx.ellipse(sh[0], sh[1], r * 1.1, r * 0.35, 0, 0, 7); ctx.fill();
    const leather = ctx.createRadialGradient(q[0] - r * .33, q[1] - r * .36, 0, q[0], q[1], r);
    leather.addColorStop(0, "#ffffff");
    leather.addColorStop(.65, "#fff9ed");
    leather.addColorStop(1, "#b6bfd2");
    ctx.fillStyle = leather; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fill(); ctx.stroke();
    if (r > 5) { ctx.strokeStyle = "#c8443b"; ctx.lineWidth = Math.max(1, r * 0.12); ctx.beginPath(); ctx.arc(q[0] - r * 0.9, q[1], r * 0.75, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(q[0] + r * 0.9, q[1], r * 0.75, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke(); }
    return { x: q[0], y: q[1], r };
  };
  Field.prototype.drawTrail = function (ctx, ab, s, frozen) {
    if (s > 0.43) return;
    const P = S.PITCHES[ab.pitch.t], fade = s <= 0.33 || frozen ? 1 : 1 - (s - 0.33) / 0.1; // held whole while the coach talks
    const from = frozen ? 0.02 : Math.max(0, s - 0.16), to = Math.min(s, 0.33);
    if (to <= from) return;
    ctx.save(); ctx.globalAlpha = 0.95 * fade; ctx.strokeStyle = P.trail; ctx.lineCap = "round";
    ctx.shadowColor = P.trail; ctx.shadowBlur = 10;
    const stride = ab.pitch.t === "SL" ? 4 : ["CH","SP"].includes(ab.pitch.t) ? 6 : 0;
    let prev = null;
    for (let u = from; u <= to + 1e-6; u += 0.01) {
      const w = S.pitchPos(ab, u), q = this.P(w.x, w.y, w.z), r = this.f * 0.13 / (w.y - CAM.y);
      if (prev && (!stride || Math.round(u * 100) % stride < (stride === 4 ? 1 : 3))) { ctx.lineWidth = Math.max(frozen ? 7 : 4, r * 2.2) * (0.35 + 0.65 * (u - from) / (to - from || 1)); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
      prev = q;
    }
    // paused for the coach: ring the ball so the eye finds it and the streak behind it
    if (frozen && prev) { ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffd257"; ctx.beginPath(); ctx.arc(prev[0], prev[1], 16, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  };
  Field.prototype.drawZone = function (ctx, alpha) {
    const Z = S.ZONE, a = this.P(-Z.hw, 1.2, Z.top), b = this.P(Z.hw, 1.2, Z.bot);
    ctx.save(); ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
    if (this.cv.id !== "cv") ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    ctx.restore();
    return { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] };
  };

  /* st: { ab, phase: 'idle'|'windup'|'flight'|'after', wind 0..1, s, swing (0..1|null), after (0..1),
           bb: batted ball {u, from, to, h, ground}, call: {text, color}, ring: 0..1|null } */
  Field.prototype.draw = function (st) {
    this.resize();
    // the overlays can appear or change after the background was painted: check now and then, repaint if they moved
    if (this.bgOk && (this.tick = (this.tick || 0) + 1) % 30 === 0 && Math.abs(this.hudBottom() - (this.hb || 0)) > 2) this.bgOk = false;
    if (!this.bgOk) { this.paintBg(); this.bgOk = true; }
    const ctx = this.ctx; ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const ab = this.ab2 = st && st.ab;
    const hand = ab ? ab.ph : "R", side = ab ? ab.bh : "R";
    const play = ab ? this.follow(st, ab) : null;
    this.drawPlayers(ctx, ab, play);
    if (!this.pitcherRuns(play)) this.drawPitcher(ctx, hand, st ? st.wind || 0 : 0, st ? st.post || 0 : 0);
    const z = st ? this.drawZone(ctx, st.phase === "flight" ? 0.3 : 0.42) : null;
    if (z && st.ring != null) {
      ctx.save(); ctx.strokeStyle = "#ffb84d"; ctx.lineWidth = 3; ctx.globalAlpha = 0.35 + 0.65 * st.ring;
      ctx.strokeRect(z.x - 6, z.y - 6, z.w + 12, z.h + 12); ctx.restore();
    }
    if (ab && st.s != null && st.s >= 0 && !st.bb) {
      this.drawTrail(ctx, ab, st.s, st.frozen);
      const w = S.pitchPos(ab, Math.min(st.s, 1.12));
      const b = this.drawBall(ctx, w);
      if (z && st.outside) {
        ctx.save();
        ctx.strokeStyle = "#ff594c"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 2, 0, Math.PI * 2); ctx.stroke();

        ctx.restore();
      }
      // the read: for the first third of the flight a halo in the trail colour rides on the ball
      // (solid for fastballs, a spin dot for the slider, dashed for the tumbling changeup and splitter)
      if (st.s <= 0.4) {
        const P = S.PITCHES[ab.pitch.t], fade = st.s <= 0.33 ? 1 : 1 - (st.s - 0.33) / 0.07;
        ctx.save(); ctx.globalAlpha = fade; ctx.strokeStyle = P.trail; ctx.shadowColor = P.trail; ctx.shadowBlur = 12; ctx.lineWidth = 3;
        if (ab.pitch.t === "CH" || ab.pitch.t === "SP") ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 7, 0, 7); ctx.stroke();
        if (ab.pitch.t === "SL") { ctx.fillStyle = "#e0453a"; ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(1.6, b.r * 0.55), 0, 7); ctx.fill(); }
        ctx.restore();
      }
    }
    if ((!play || play.T < .32) && !st?.retired) this.drawBatter(ctx, side, st ? st.swing : null, this.jersey);
    const live = play ? ballIn(play, play.T) : null;
    if (live) this.drawBall(ctx, live, 1.15);
    else if (st && st.bb) {
      const bb = st.bb, u = Math.min(1, bb.u);
      let zz = bb.hr ? root.DingersBroadcast.homerHeight(bb,u) : lerp(bb.from.z, play && play.f && play.f.out && !bb.ground ? 5.5 : bb.to.z, u) + 4 * bb.h * u * (1 - u);
      if (bb.ground) zz = root.DingersBroadcast.groundZ(bb, root.DingersBroadcast.partAt(bb, u));
      const k = bb.hr || bb.foul ? u : root.DingersBroadcast.partAt(bb, u), w = { x: lerp(bb.from.x, bb.to.x, k), y: lerp(bb.from.y, bb.to.y, k), z: zz };
      this.drawBall(ctx, w, 1.15);
    }
    // the call ("Swing and a miss") is the card over the field, in app.js
  };

  /* ---------- film room: the pitch path from the catcher's side, the timing bar and the contact point ---------- */
  function drawFilm(cv, ab, rec, prog) {
    const r = cv.isConnected ? cv.getBoundingClientRect() : cv, dpr = Math.min(2, root.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const backdrop = ctx.createLinearGradient(0, 0, W, H);
    backdrop.addColorStop(0, "#142842"); backdrop.addColorStop(1, "#050c19");
    ctx.fillStyle = backdrop; ctx.fillRect(0, 0, W, H);
    const barH = 46, top = 8, ph = H - barH - top - 4;
    // telephoto front view, centred on the zone, with the far end of the pitch squeezed toward the middle
    const cx = W / 2, sc = Math.min((W - 16) / 3.6, ph / 4.2);
    const map = (w) => { const d = Math.pow((w.y + 12) / 13.2, 0.45); return [cx + (w.x * sc) / d, top + ph - ((w.z - 1.0) * sc) / d]; };
    const Z = S.ZONE;
    const a = map({ x: -Z.hw, y: 1.2, z: Z.top }), b = map({ x: Z.hw, y: 1.2, z: Z.bot });
    ctx.strokeStyle = "#8dff9c"; ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    ctx.globalAlpha = 0.25;
    for (let i = 1; i < 3; i++) { const x = a[0] + ((b[0] - a[0]) * i) / 3, y = a[1] + ((b[1] - a[1]) * i) / 3; ctx.beginPath(); ctx.moveTo(x, a[1]); ctx.lineTo(x, b[1]); ctx.moveTo(a[0], y); ctx.lineTo(b[0], y); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const P = S.PITCHES[ab.pitch.t], upto = Math.max(0.001, Math.min(1, prog));
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H - barH - 2); ctx.clip(); // pitches in the dirt stay above the timing bar
    ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
    for (const [i, prior] of (rec.history || []).entries()) {
      const [x,y] = map(S.worldTarget(prior));
      ctx.fillStyle = "#122235"; ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = S.isStrike(prior.pitch) ? "#82dfff" : "#ff987a"; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillText(i+1,x,y+3.5);
    }
    ctx.strokeStyle = P.trail; ctx.lineWidth = 2; ctx.setLineDash([2, 4]); ctx.beginPath();
    for (let u = 0; u <= upto + 1e-6; u += 0.02) { const q = map(S.pitchPos(ab, u)); u ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
    ctx.stroke(); ctx.setLineDash([]);
    const end = map(S.pitchPos(ab, upto));
    ctx.fillStyle = "#fbf8ef"; ctx.beginPath(); ctx.arc(end[0], end[1], 5, 0, 7); ctx.fill();
    if (prog >= 1 && rec.res && rec.res.contact) { // contact point
      ctx.strokeStyle = "#ffb84d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(end[0], end[1], 10, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(end[0] - 14, end[1]); ctx.lineTo(end[0] + 14, end[1]); ctx.moveTo(end[0], end[1] - 14); ctx.lineTo(end[0], end[1] + 14); ctx.stroke();
    }
    ctx.restore();
    // timing bar: -200 .. +200 ms, perfect window shaded, the tap marked
    const by = H - barH + 14, bx0 = 12, bx1 = W - 12, mid = (bx0 + bx1) / 2, span = 200;
    const tx = (ms) => mid + (Math.max(-span, Math.min(span, ms)) / span) * (bx1 - mid);
    ctx.fillStyle = "#0f2014"; ctx.fillRect(bx0, by - 6, bx1 - bx0, 12);
    const pw = S.perfectWin(rec.touch, rec.sitF);
    ctx.fillStyle = "rgba(74,222,128,.5)"; ctx.fillRect(tx(-pw), by - 6, tx(pw) - tx(-pw), 12);
    ctx.strokeStyle = "#8dff9c"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mid, by - 9); ctx.lineTo(mid, by + 9); ctx.stroke();
    ctx.fillStyle = "#6bc276"; ctx.font = "12px 'IBM Plex Mono', ui-monospace, monospace"; ctx.textBaseline = "top";
    ctx.textAlign = "left"; ctx.fillText("EARLY", bx0, by + 10); ctx.textAlign = "right"; ctx.fillText("LATE", bx1, by + 10);
    ctx.textAlign = "center"; ctx.fillText("IDEAL", mid, by + 10);
    if (rec.action === "swing" && rec.dt != null) {
      const x = tx(rec.dt); ctx.fillStyle = "#ffb84d";
      ctx.beginPath(); ctx.moveTo(x, by - 7); ctx.lineTo(x - 6, by - 17); ctx.lineTo(x + 6, by - 17); ctx.closePath(); ctx.fill();
    }
  }

  root.DingersField = { Field, drawFilm, drawBatterAt, C };
})(self);
