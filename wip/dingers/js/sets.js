/* Dingers: the places a career happens away from the diamond. Ten small film sets (career-sets.js adds twelve more), built in code the first time a scene
   asks for one: a bedroom, a living room on draft night, the front yard in the late rounds, the draft stage, a night bus, the manager's office, a clubhouse,
   the tunnel up to the field, a press room and the Hall. Pictures only: nothing here touches a pitch, a result or a save.
   While a set is up the ballpark isn't drawn at all, so these scenes cost less than the field does.
   A set is asked for with stage.shot("set", { set, cam, act, ... }) and stands around your player, who is at [0,0,0]
   looking toward +z. All sizes are in feet. */
(function (root) {
  "use strict";
  const { V, M, box, cyl, lathe, sphere, quad, xform, merge, tint } = root.DGL;
  const SP = root.DingersStage.Stage.prototype, TM = root.DingersTeams;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const DISPLAY = '"DIN Condensed", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
  const lin = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)); };
  const shade = (c, k) => c.map((v) => v * k);

  /* ---------- the workshop: boxes, posts and signs, joined into three meshes so a whole room is a handful of draws ---------- */
  function Shop(stage, o) {
    const parts = { matte: [], gloss: [], glow: [], soft: [] }, items = [], meshes = [], textures = [], r = stage.r;
    const put = (kind, g, col, at, ry, s) => { parts[kind].push(xform(tint(g, col), M.trs(at, ry || 0, s || 1))); };
    const shop = {
      o, items, lamps: [], moving: [],
      A: stage.mineA || stage.teamA, B: stage.mineB || stage.teamB, tier: stage.parkTier || 0,
      box: (kind, x, y, z, w, h, d, col, ry) => put(kind, box(w, h, d), col, [x, y, z], ry),
      post: (kind, x, y, z, r0, r1, h, col, n) => put(kind, cyl(r0, r1, h, n || 14, true), col, [x, y, z]),
      ball: (kind, x, y, z, rad, col, s) => put(kind, sphere(rad, 18, 12), col, [x, y, z], 0, s),
      turned: (kind, x, y, z, prof, col, n) => put(kind, lathe(prof, n || 24), col, [x, y, z]),
      // a drawn sign, screen, jersey or window. glow: it lights itself
      sign(x, y, z, w, h, px, draw, k = {}) {
        const c = document.createElement("canvas"); c.width = px; c.height = Math.round((px * h) / w); const g = c.getContext("2d");
        g.textAlign = "center"; g.textBaseline = "middle"; draw(g, c.width, c.height);
        const tex = r.texture(c, true); textures.push(tex);
        const it = { mesh: stage.m.quad, mat: { col: k.glow ? [k.glow, k.glow, k.glow] : [1, 1, 1], tex, unlit: !!k.glow, spec: k.spec ?? 0.06, shin: 20, alphaTest: k.cut ? 0.4 : 0 }, model: M.trs([x, y, z], k.ry || 0, [w, h, 1]), nm: null, shadow: !!k.shadow };
        items.push(it); return it;
      },
      // something that moves on its own (a street light past the bus window)
      mover(g, col, unlit) { const mesh = r.mesh(tint(g, col)); meshes.push(mesh); const it = { mesh, mat: { col: [1, 1, 1], unlit: !!unlit, spec: 0.1, shin: 20 }, model: M.ident(), nm: null, shadow: false }; items.push(it); shop.moving.push(it); return it; },
      finish() {
        for (const [kind, list] of Object.entries(parts)) if (list.length) {
          const mesh = r.mesh(merge(list)); meshes.push(mesh);
          items.unshift({ mesh, mat: { col: [1, 1, 1], spec: { matte: 0.04, gloss: 0.5, soft: 0.02, glow: 0 }[kind], shin: kind === "gloss" ? 70 : 12, unlit: kind === "glow" }, model: M.ident(), nm: null, shadow: kind === "gloss" || kind === "matte" && !!shop.solid });
        }
        return shop;
      },
      drop() { meshes.forEach((m) => m.dispose()); textures.forEach((t) => r.gl.deleteTexture(t)); },
    };
    return shop;
  }
  const words = (g, t, x, y, size, col, max, style = "800") => { g.fillStyle = col; let s = size; g.font = `${style} ${s}px ${DISPLAY}`; while (max && g.measureText(t).width > max && s > 10) { s -= 2; g.font = `${style} ${s}px ${DISPLAY}`; } g.fillText(t, x, y); return s; };
  const css = (c) => `rgb(${c.map((v) => Math.round(Math.pow(clamp(v, 0, 1), 1 / 2.2) * 255)).join(",")})`;
  const OAK = [0.17, 0.082, 0.036], WALNUT = [0.075, 0.034, 0.017], STEEL = [0.2, 0.22, 0.25], DARK = [0.02, 0.022, 0.03], CREAM = [0.62, 0.57, 0.47], WHITE = [0.8, 0.8, 0.78], GOLD = [0.9, 0.52, 0.12], BRASS = [0.5, 0.31, 0.1];

  const room = (S, w, h, back, front, wall, floor, ceil) => {
    S.box("soft", 0, -0.1, (back + front) / 2, w, 0.2, front - back, floor);
    S.box("soft", 0, h / 2, back - 0.1, w, h, 0.2, wall);
    for (const s of [-1, 1]) S.box("soft", (s * w) / 2, h / 2, (back + front) / 2, 0.2, h, front - back, shade(wall, 0.85));
    if (ceil) S.box("soft", 0, h + 0.1, (back + front) / 2, w, 0.2, front - back, ceil);
    S.box("matte", 0, 0.25, back + 0.05, w, 0.5, 0.12, shade(wall, 0.45)); // skirting board
  };
  // a hanging jersey, front or back, on its own hook
  const jersey = (S, x, y, z, name, num, w = 1.9) => S.sign(x, y, z, w, w * 1.2, 256, (g, W, H) => {
    const a = css(S.A), b = css(S.B); g.fillStyle = "#e9e6dc"; g.strokeStyle = a; g.lineWidth = 7;
    g.beginPath(); g.moveTo(W * 0.36, H * 0.05); g.quadraticCurveTo(W * 0.5, H * 0.13, W * 0.64, H * 0.05); g.lineTo(W * 0.95, H * 0.2); g.lineTo(W * 0.86, H * 0.4); g.lineTo(W * 0.76, H * 0.35); g.lineTo(W * 0.78, H * 0.96); g.lineTo(W * 0.22, H * 0.96); g.lineTo(W * 0.24, H * 0.35); g.lineTo(W * 0.14, H * 0.4); g.lineTo(W * 0.05, H * 0.2); g.closePath(); g.fill(); g.save(); g.clip();
    for (let k = 0; k < 7; k++) { const q = g.createLinearGradient(W * (0.2 + k * 0.09), 0, W * (0.27 + k * 0.09), 0); q.addColorStop(0, "rgba(0,0,0,.13)"); q.addColorStop(1, "rgba(255,255,255,.05)"); g.fillStyle = q; g.fillRect(W * (0.2 + k * 0.09), H * 0.3, W * 0.09, H); }
    g.stroke(); g.restore(); words(g, name, W / 2, H * 0.25, 26, a, W * 0.46); g.lineWidth = 8; g.strokeStyle = b; g.font = `800 96px ${DISPLAY}`; g.strokeText(num, W / 2, H * 0.53); g.fillStyle = a; g.fillText(num, W / 2, H * 0.53);
  }, { cut: true });
  // a city or a small town at night, for a window
  const nightView = (g, W, H, dawn) => {
    const q = g.createLinearGradient(0, 0, 0, H); if (dawn) { q.addColorStop(0, "#41648f"); q.addColorStop(1, "#f0b27a"); } else { q.addColorStop(0, "#050a1a"); q.addColorStop(1, "#24304f"); } g.fillStyle = q; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) { const h = H * (0.18 + ((i * 37) % 50) / 110), x = (i / 16) * W; g.fillStyle = dawn ? "#2a3448" : "#0b1120"; g.fillRect(x, H - h, W / 15, h); if (!dawn) for (let k = 0; k < 14; k++) if ((i * 7 + k * 5) % 3) { g.fillStyle = (i + k) % 4 ? "#ffce7d" : "#bcd7ff"; g.fillRect(x + 4 + (k % 3) * (W / 52), H - h + 6 + Math.floor(k / 3) * 13, W / 90, 6); } }
  };
  const panelLight = (S, x, y, z, w, d) => { S.box("matte", x, y + 0.06, z, w + 0.3, 0.12, d + 0.3, STEEL); S.box("glow", x, y - 0.02, z, w, 0.06, d, [3.2, 3.1, 2.8]); };

  /* ---------- the sets. each returns its light: key colour, fill colour, room colour ---------- */
  const SETS = {
    bedroom(S, o) { // a hotel room on the road, or the room you grew up in: the call comes here
      const dawn = !!o.dawn, wall = dawn ? [0.3, 0.3, 0.27] : [0.11, 0.13, 0.17];
      room(S, 19, 9.5, -7, 14, wall, [0.075, 0.055, 0.045], shade(wall, 0.8));
      S.box("matte", 0, 0.75, -2.6, 5.6, 0.9, 6.6, WALNUT); S.box("matte", 0, 1.35, -2.5, 5.5, 0.7, 6.5, WHITE); // bed: he sits on the end of it
      S.box("matte", 0, 1.66, -1.7, 5.75, 0.24, 4.7, shade(S.A, 0.5)); S.box("matte", 0, 1.8, -0.2, 5.8, 0.06, 1.1, shade(S.B, 0.6));
      for (const s of [-1, 1]) { S.ball("matte", s * 1.35, 1.95, -5, 1, WHITE, [1.15, 0.34, 0.7]); }
      S.box("matte", 0, 2.6, -6.2, 6.2, 4.4, 0.35, WALNUT);
      S.box("matte", 4.5, 1, -5, 2.2, 2, 1.9, WALNUT); S.box("gloss", 4.5, 1.35, -4.02, 1.7, 0.1, 0.06, BRASS); S.post("gloss", 4.7, 2, -5, 0.16, 0.12, 1.5, BRASS); S.turned("glow", 4.7, 3.3, -5, [[0.75, 0], [0.45, 1.05]], dawn ? [0.9, 0.7, 0.45] : [3.4, 1.9, 0.75]);
      S.sign(4.0, 2.28, -4.2, 1.15, 0.5, 256, (g, W, H) => { g.fillStyle = "#050505"; g.fillRect(0, 0, W, H); words(g, o.clock || "11:48", W / 2, H / 2 + 4, 92, "#ff5a3c", W * 0.8); }, { glow: 1.5, ry: -0.2 });
      S.sign(-5.6, 5.1, -6.85, 5.2, 4.4, 512, (g, W, H) => nightView(g, W, H, dawn), { glow: dawn ? 1.5 : 1 }); // the window
      for (const x of [-8.3, -5.6, -2.9]) S.box("matte", x, 5.1, -6.75, 0.16, 4.7, 0.2, WHITE); for (const y of [2.85, 5.1, 7.35]) S.box("matte", -5.6, y, -6.75, 5.5, 0.16, 0.2, WHITE);
      for (const x of [-8.75, -2.45]) for (let k = 0; k < 4; k++) S.post("matte", x + k * 0.22 - 0.3, 1.6, -6.55 + (k % 2) * 0.12, 0.17, 0.14, 6.6, shade(S.A, 0.4), 8);
      S.sign(4.5, 6.1, -6.86, 2.6, 1.9, 256, (g, W, H) => { g.fillStyle = "#2a1a10"; g.fillRect(0, 0, W, H); g.fillStyle = "#c8a878"; g.fillRect(12, 12, W - 24, H - 24); g.fillStyle = "#4b7d45"; g.fillRect(12, H * 0.6, W - 24, H * 0.33); g.fillStyle = "#a56a3d"; g.beginPath(); g.moveTo(W / 2, H * 0.9); g.lineTo(W * 0.3, H * 0.72); g.lineTo(W / 2, H * 0.62); g.lineTo(W * 0.7, H * 0.72); g.fill(); });
      S.box("matte", -6.6, 0.8, 1.2, 1.2, 1.4, 3.2, S.A); S.box("gloss", -6.6, 1.56, 1.2, 0.5, 0.12, 1.4, DARK); // equipment bag
      S.lamps.push([[4.7, 3.8, -4.9], [1, 0.72, 0.4], dawn ? 0.05 : 0.16, 6]);
      return { col: dawn ? [1.9, 1.45, 1] : [1.5, 1.05, 0.62], dir: dawn ? [0.5, -0.45, 0.6] : [-0.62, -0.62, 0.05], col2: dawn ? [0.8, 0.85, 1] : [0.5, 0.62, 1.05], dir2: [0.55, -0.35, -0.7], sky: dawn ? [0.36, 0.34, 0.34] : [0.15, 0.17, 0.25], gnd: [0.1, 0.08, 0.06] };
    },
    living(S, o) { // draft night at home: everybody watching one screen
      room(S, 22, 9.5, -6, 15, [0.24, 0.19, 0.13], [0.1, 0.06, 0.035], [0.3, 0.27, 0.22]);
      S.box("matte", 0, 0.0, 3, 12, 0.08, 8, shade(S.A, 0.32)); S.box("matte", 0, 0.06, 3, 10.8, 0.12, 6.8, [0.32, 0.27, 0.2]); // rug
      S.box("matte", 0, 0.95, -0.7, 9.4, 1.1, 2.9, [0.1, 0.13, 0.17]); S.box("matte", 0, 2.25, -1.95, 9.4, 2.4, 0.8, [0.12, 0.155, 0.2]); for (const s of [-1, 1]) { S.box("matte", s * 4.6, 1.45, -0.7, 0.8, 1.9, 2.9, [0.12, 0.155, 0.2]); S.box("matte", s * 2.6, 1.62, -0.6, 3.3, 0.35, 2.4, [0.14, 0.18, 0.23]); S.box("matte", s * 3.4, 2.4, -1.35, 1.4, 1.4, 0.4, s > 0 ? S.B : S.A, s * 0.2); }
      S.box("gloss", 0, 1.5, 4.7, 5.6, 0.18, 2.2, OAK); for (const x of [-2.5, 2.5]) for (const z of [3.9, 5.5]) S.box("matte", x, 0.7, z, 0.2, 1.5, 0.2, OAK);
      for (const [x, z, c] of [[-1.6, 4.6, [0.5, 0.36, 0.13]], [-0.4, 5, [0.3, 0.42, 0.12]], [0.8, 4.4, [0.5, 0.1, 0.06]], [1.9, 4.9, [0.55, 0.5, 0.4]]]) { S.turned("gloss", x, 1.6, z, [[0.18, 0], [0.42, 0.26], [0.4, 0.27]], WHITE, 18); S.ball("matte", x, 1.82, z, 0.36, c, [1, 0.25, 1]); } // four kinds of dip
      for (let k = 0; k < 6; k++) S.sign(-7.6 + k * 1.55 + (k > 2 ? 6.8 : 0), 5.6 + (k % 2) * 0.9, -5.86, 1.25, 1.5, 128, (g, W, H) => { g.fillStyle = "#3a2415"; g.fillRect(0, 0, W, H); g.fillStyle = ["#b9c9d8", "#d8c3a2", "#a9c2a0"][k % 3]; g.fillRect(9, 9, W - 18, H - 18); g.fillStyle = "#6b4a35"; g.beginPath(); g.arc(W / 2, H * 0.45, 15, 0, 7); g.fill(); g.fillStyle = ["#345", "#834", "#264"][k % 3]; g.fillRect(W * 0.28, H * 0.6, W * 0.44, H * 0.31); });
      S.post("gloss", 7.2, 0, -3.6, 0.6, 0.12, 0.2, BRASS); S.post("gloss", 7.2, 0.1, -3.6, 0.07, 0.07, 5.2, BRASS); S.turned("glow", 7.2, 5, -3.6, [[1, 0], [0.62, 1.2]], [3, 1.75, 0.75]);
      S.sign(0, 7.7, -5.85, 7, 1.15, 512, (g, W, H) => { g.fillStyle = css(S.A); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W - 24, H / 2); g.lineTo(W, H); g.lineTo(0, H); g.lineTo(24, H / 2); g.fill(); words(g, `GO ${String(o.first || "").toUpperCase()}!`, W / 2, H / 2 + 4, 64, "#fff", W * 0.8); }, { cut: true });
      S.lamps.push([[7.2, 5.6, -3.6], [1, 0.7, 0.4], 0.14, 7]);
      return { col: [1.5, 1.1, 0.68], dir: [-0.6, -0.68, 0.2], col2: [0.75, 0.95, 1.5], dir2: [0.05, -0.12, -1], sky: [0.22, 0.2, 0.2], gnd: [0.12, 0.08, 0.05] };
    },
    yard(S, o) { // the late rounds of the draft: no party, a lawn to finish and a phone in your pocket
      S.sign(-40, 26, -58, 380, 66, 512, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#6fa6d8"); q.addColorStop(0.6, "#bcd6e6"); q.addColorStop(1, "#f3dfbd"); g.fillStyle = q; g.fillRect(0, 0, W, H);
        for (const [x, y, w] of [[90, 34, 60], [250, 22, 90], [410, 44, 70]]) for (let k = 0; k < 7; k++) { g.fillStyle = "rgba(255,255,255,.28)"; g.beginPath(); g.ellipse(x + (k - 3) * w * 0.16, y + Math.sin(k * 2.1) * 3, w * 0.2, 7 - Math.abs(k - 3), 0, 0, 7); g.fill(); } }, { glow: 0.85 });
      const rnd = ((n) => () => ((n = (n * 16807) % 2147483647) / 2147483647))(77), CUT = [0.05, 0.105, 0.022], LONG = [0.034, 0.074, 0.016];
      S.box("soft", 0, -0.1, -8, 120, 0.2, 80, LONG);
      for (let k = 0; k < 7; k++) S.box("soft", 10.6 - k * 1.6, 0.01, 0, 1.6, 0.06, 34, shade(CUT, k % 2 ? 1.18 : 0.94)); // the half that's done, in stripes
      for (let i = 0; i < 520; i++) { const x = -0.75 - rnd() * 13, z = -9 + rnd() * 17, h = 0.16 + rnd() * 0.26; if (Math.hypot(x, z) > 0.9) S.post("soft", x, 0, z, 0.05 + rnd() * 0.05, 0.004, h, shade(LONG, 0.8 + rnd() * 0.75), 4); } // and the half that isn't
      S.box("matte", 3.4, 0.03, -4.5, 3.6, 0.1, 26, [0.27, 0.26, 0.24]); // the front walk
      const SIDING = [0.3, 0.36, 0.4], TRIM = [0.6, 0.6, 0.57]; S.box("matte", 1, 5.4, -20, 30, 10.8, 5, SIDING); for (let k = 0; k < 11; k++) S.box("matte", 1, 0.9 + k * 0.92, -17.48, 30, 0.05, 0.05, shade(SIDING, 0.62));
      for (let k = 0; k < 12; k++) S.box("matte", 1, 10.9 + k * 0.5, -20, 32 - k * 0.12, 0.54, 7.6 - k * 0.62, shade([0.06, 0.055, 0.065], k % 2 ? 1.25 : 1)); // shingles, course on course
      S.box("matte", 3.4, 0.4, -15.6, 11, 0.8, 4, [0.3, 0.29, 0.27]); S.box("matte", 3.4, 8, -15.4, 11.8, 0.4, 4.6, TRIM); for (const x of [-1.8, 1.4, 5.4, 8.6]) S.box("matte", x, 4.4, -13.7, 0.42, 7.2, 0.42, TRIM); // porch
      S.box("gloss", 3.4, 4, -17.4, 2.6, 6.4, 0.14, S.A); S.ball("gloss", 4.4, 3.8, -17.25, 0.12, BRASS);
      for (const x of [-9.5, -4.8, 11.6]) { S.box("matte", x, 5.2, -17.45, 3.3, 4.1, 0.16, TRIM); S.sign(x, 5.2, -17.33, 2.8, 3.6, 128, (g, W, H) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, "#7f9fb8"); q.addColorStop(0.5, "#33485c"); q.addColorStop(1, "#22303e"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = "#dcdcd4"; g.fillRect(W / 2 - 3, 0, 6, H); g.fillRect(0, H / 2 - 3, W, 6); }); }
      for (let i = 0; i < 9; i++) S.ball("matte", -12 + i * 1.35, 0.8, -16.4, 1.05, shade([0.045, 0.12, 0.035], 0.8 + rnd() * 0.5), [1, 0.9, 0.8]); // hedge
      for (let i = 0; i < 34; i++) { const x = -26 + i * 0.72; if (x < -1) { S.box("matte", x, 1.45, -9.6, 0.42, 2.7, 0.09, TRIM); S.box("matte", x, 2.88, -9.6, 0.24, 0.22, 0.09, TRIM); } } for (const y of [0.9, 2.1]) S.box("matte", -14, y, -9.68, 25, 0.2, 0.09, shade(TRIM, 0.85));
      S.post("matte", -11, 0, -13, 0.75, 0.5, 9, [0.14, 0.09, 0.055]); for (const [x, y, z, r] of [[-11, 11, -13, 3.6], [-13.4, 9.4, -12.4, 2.6], [-8.6, 9.8, -13.4, 2.7], [-11.6, 13.4, -13.6, 2.6]]) S.ball("matte", x, y, z, r, shade([0.05, 0.135, 0.03], 0.8 + rnd() * 0.5), [1, 0.82, 1]);
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 2.2 + (i % 5) * 0.55; S.ball("matte", -11.2 + Math.cos(a) * r, 10.4 + ((i * 37) % 40) / 10, -13 + Math.sin(a) * r * 0.8, 1 + (i % 3) * 0.25, shade([0.04, 0.105, 0.026], 0.7 + rnd() * 0.7), [1, 0.8, 1]); }
      S.box("gloss", -2.5, 0.72, 0.9, 1.75, 0.42, 2.1, S.B); S.box("gloss", -2.5, 1.12, 0.9, 0.85, 0.42, 0.9, DARK); S.post("gloss", -2.5, 1.33, 0.9, 0.3, 0.26, 0.14, STEEL); for (const x of [-3.45, -1.55]) for (const z of [0.1, 1.75]) S.ball("matte", x, 0.4, z, 0.4, DARK, [0.32, 1, 1]); // the mower, left where it stopped
      for (const s of [-1, 1]) for (let k = 0; k < 72; k++) S.ball("gloss", -2.5 + s * 0.7, 0.95 + k * 0.0317, -0.2 - k * 0.0232, 0.062, STEEL); S.box("matte", -2.5, 3.2, -1.85, 1.6, 0.13, 0.13, DARK);
      return { col: [2.35, 1.9, 1.3], dir: [-0.52, -0.62, -0.42], col2: [0.42, 0.52, 0.72], dir2: [0.6, -0.4, 0.5], sky: [0.3, 0.36, 0.46], gnd: [0.09, 0.11, 0.05], fog: [0.34, 0.4, 0.46], fogD: 0.0004 };
    },
    draft(S, o) { // the draft stage: your name on the wall
      S.box("gloss", 0, -0.35, 0, 44, 0.7, 17, [0.018, 0.02, 0.03]); S.box("soft", 0, -1.6, 20, 80, 0.2, 40, [0.008, 0.009, 0.014]); S.box("glow", 0, -0.12, 8.55, 44, 0.09, 0.05, shade(S.B, 1.6));
      S.box("soft", 0, 9, -8.4, 60, 22, 0.2, [0.012, 0.014, 0.024]);
      const A = css(S.A), B = css(S.B);
      S.sign(0, 7.2, -7.6, 21, 10.5, 1024, (g, W, H) => {
        const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, A); q.addColorStop(1, "#070b18"); g.fillStyle = q; g.fillRect(0, 0, W, H);
        // The player stands in front of the lower right of this wall in the wide shot.
        g.fillStyle = "rgba(4,10,26,.52)"; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 7; ++i) {
          g.fillStyle = i === 2 ? B : "rgba(255,255,255,.085)";
          const x = W - 316 + 56*i;
          g.beginPath(); g.moveTo(x,H); g.lineTo(x+215,0); g.lineTo(x+249,0); g.lineTo(x+34,H); g.fill();
        }
        g.fillStyle = B; g.fillRect(0,H-14,W,14); g.fillRect(0,0,W,7);
        g.fillStyle = "rgba(0,0,0,.46)"; g.fillRect(0,H*.60,W*.55,H*.24);
        words(g, o.kick || "THE DRAFT", W*.49, H*.15, 46, "#f2d295", W*.74);
        words(g, o.name || "ON THE CLOCK", W*.49, H*.386, 132, "#fff", W*.88, "italic 900");
        words(g, o.club || "", W*.28, H*.72, 54, "#fff", W*.47);
      }, { glow: 1.05 });
      for (const s of [-1, 1]) { S.sign(s * 15.6, 7.2, -5.6, 7.6, 10.5, 384, (g, W, H) => { g.fillStyle = A; g.fillRect(0, 0, W, H); g.fillStyle = B; g.beginPath(); g.moveTo(0, H); g.lineTo(W, H * 0.45); g.lineTo(W, H * 0.6); g.lineTo(0, H * 1.15); g.fill(); words(g, o.num || "", W / 2, H * 0.36, 260, "#fff", W * 0.85); }, { glow: 0.85, ry: -s * 0.42 }); S.box("glow", s * 10.9, 7.2, -7.2, 0.14, 10.8, 0.14, shade(S.B, 2.2)); }
      for (let x = -18; x <= 18; x += 4.5) { S.box("matte", x, 14.4, 1, 4.5, 0.18, 0.18, STEEL); S.box("matte", x, 15.4, 1, 4.5, 0.18, 0.18, STEEL); S.box("matte", x, 14.9, 1, 0.12, 1, 0.12, STEEL); S.post("matte", x, 13.2, 1, 0.42, 0.34, 0.9, DARK, 12); S.box("glow", x, 13.17, 1, 0.5, 0.05, 0.5, [5, 4.8, 4.2]); S.lamps.push([[x, 13.1, 1], [1, 0.96, 0.85], 0.22, 5]); }
      S.box("gloss", 5.4, 1.75, -2.2, 2.6, 3.5, 1.4, DARK, -0.25); S.box("glow", 5.4, 3.55, -2.2, 2.75, 0.08, 1.55, shade(S.B, 1.4), -0.25); S.post("gloss", 5.2, 3.5, -1.9, 0.035, 0.03, 1.1, STEEL, 8); S.ball("matte", 5.2, 4.65, -1.85, 0.12, DARK); // podium
      for (let r = 0; r < 2; r++) for (let k = -7; k <= 7; k++) { const x = k * 2 + (r % 2) + Math.sin(k * 5 + r) * 0.3, z = 17.5 + r * 2.4; S.ball("matte", x, 0.8 + Math.sin(k * 3 + r * 2) * 0.15, z, 0.46, DARK, [0.85, 1.1, 0.95]); S.ball("matte", x, -0.6, z, 1.05, DARK, [1, 1, 0.6]); } // the audience, in the dark
      return { col: [2.7, 2.5, 2.2], dir: [0.3, -0.8, -0.5], col2: shade(V.add(shade(S.A, 1.2), [0.35, 0.4, 0.6]), 1.1), dir2: [-0.55, -0.2, 0.8], sky: [0.1, 0.11, 0.17], gnd: [0.05, 0.05, 0.07] };
    },
    bus(S, o) { // 5:40 in the morning, somewhere between two towns
      const wall = [0.13, 0.15, 0.18], seat = shade(S.A, 0.55), Z0 = -15, Z1 = 9;
      S.box("soft", 2.6, -0.1, -3, 9.4, 0.2, 24, [0.035, 0.037, 0.043]); S.box("soft", 2.6, 7.3, -3, 9.4, 0.2, 24, wall); S.box("soft", 2.6, 3.6, Z0, 9.4, 7.4, 0.2, shade(wall, 0.7));
      for (const x of [-2.1, 7.3]) { S.box("soft", x, 1.45, -3, 0.2, 2.9, 24, wall); S.box("soft", x, 6.75, -3, 0.2, 1.1, 24, wall); for (let z = Z0; z <= Z1; z += 4) S.box("matte", x, 4.6, z, 0.26, 3.4, 0.45, shade(wall, 0.6)); S.box("glow", x + (x < 0 ? 0.6 : -0.6), 6.9, -3, 0.08, 0.05, 23, [0.7, 0.95, 1.6]); }
      for (const x of [-1.35, 6.55]) { S.box("matte", x, 6.3, -3, 1.5, 0.14, 23, STEEL); for (const z of [-11, -7.5, -3, 1.5, 5]) S.box("matte", x, 6.72, z, 1.1, 0.62, 1.9, z % 2 ? DARK : shade(S.A, 0.4)); } // the racks, full of bags
      for (let z = -13; z <= 4; z += 3.4) for (const x of [0, 5.2]) for (const d of [-0.95, 0.95]) { if (z > 3 && (x === 0 || o.cam === "aisle")) continue; S.box("matte", x + d, 1.3, z - 0.4, 1.75, 0.5, 1.9, seat); S.box("matte", x + d, 2.95, z - 1.35, 1.72, 3.2, 0.42, seat); S.box("matte", x + d, 4.25, z - 1.28, 1.2, 0.62, 0.46, shade(S.B, 0.4)); S.box("gloss", x + d, 0.55, z - 0.4, 0.14, 1.1, 1.2, DARK); }
      S.sign(-1.98, 4.6, -3, 23, 3.4, 1024, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#060a18"); q.addColorStop(0.7, "#1a2440"); q.addColorStop(1, "#3d3248"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = "#05070d"; for (let k = 0; k < 60; k++) { const h = 14 + ((k * 37) % 40); g.fillRect(k * 18, H - h, 20, h); } }, { glow: 0.8, ry: Math.PI / 2 });
      S.sign(7.18, 4.6, -3, 23, 3.4, 512, (g, W, H) => { g.fillStyle = "#070b18"; g.fillRect(0, 0, W, H); }, { glow: 0.8, ry: -Math.PI / 2 });
      for (let k = 0; k < 7; k++) S.mover(box(0.05, 0.16 + (k % 3) * 0.08, 0.7 + (k % 4) * 0.5), k % 3 ? [4, 2.6, 1.1] : [2.4, 2.9, 4], true);
      S.box("glow", 0.6, 6.2, 0.2, 0.4, 0.05, 0.4, [4, 3.2, 2]); S.lamps.push([[0.6, 6.1, 0.2], [1, 0.85, 0.6], 0.12, 2.4]);
      S.tick = (t) => S.moving.forEach((it, i) => { const u = (t * (0.34 + (i % 3) * 0.02) + i / 7) % 1; it.model = M.trs([-1.9, 3.5 + (i % 4) * 0.5, lerp(10, -15, u)], 0, 1); it.nm = null; });
      return { col: [1.7, 1.3, 0.85], dir: [0.15, -0.95, -0.12], col2: [0.42, 0.56, 1.05], dir2: [0.9, -0.2, -0.3], sky: [0.1, 0.13, 0.22], gnd: [0.04, 0.045, 0.06], flick: 0.5 };
    },
    office(S, o) { // the manager's office: a desk, a depth chart and a door that closes
      const wall = [0.21, 0.2, 0.175]; room(S, 18, 9.5, -8.5, 13, wall, [0.05, 0.06, 0.07], [0.32, 0.32, 0.31]);
      S.box("matte", 0, 1.75, -8.35, 18, 3.5, 0.15, WALNUT); S.box("gloss", 0, 3.55, -8.28, 18, 0.14, 0.2, OAK);
      S.box("gloss", 0, 2.55, -3, 8.2, 0.22, 3.2, OAK); for (const s of [-1, 1]) S.box("matte", s * 3.1, 1.22, -3, 1.8, 2.45, 2.8, WALNUT); S.box("matte", 0, 1.5, -1.6, 4.6, 1.9, 0.12, WALNUT);
      S.box("matte", -2.3, 2.76, -2.6, 1.2, 0.2, 1.5, WHITE, 0.2); S.box("matte", -2.2, 2.9, -2.6, 1.1, 0.1, 1.4, S.A, 0.12); S.ball("gloss", 2.1, 2.92, -2.4, 0.24, WHITE); S.turned("gloss", 1.1, 2.66, -2.3, [[0.17, 0], [0.2, 0.46], [0.17, 0.46]], S.A, 16); // reports, a signed ball, coffee
      S.post("gloss", 3.2, 2.66, -3.7, 0.4, 0.34, 0.1, BRASS); S.post("gloss", 3.2, 2.7, -3.7, 0.05, 0.05, 1.3, BRASS, 8); S.box("glow", 3.0, 3.95, -3.5, 1.3, 0.1, 0.4, [3.2, 2.4, 1.2]); S.box("matte", 3.0, 4.06, -3.5, 1.5, 0.18, 0.62, [0.02, 0.16, 0.08]);
      S.sign(-4.4, 6.4, -8.3, 6.4, 4.4, 640, (g, W, H) => { g.fillStyle = "#e8ebec"; g.fillRect(0, 0, W, H); g.strokeStyle = "#8a9299"; g.lineWidth = 14; g.strokeRect(0, 0, W, H); words(g, "DEPTH CHART", W / 2, 42, 40, css(S.A)); g.strokeStyle = "#1c7a45"; g.lineWidth = 6; g.beginPath(); g.moveTo(W / 2, H * 0.92); g.lineTo(W * 0.28, H * 0.6); g.lineTo(W / 2, H * 0.34); g.lineTo(W * 0.72, H * 0.6); g.closePath(); g.stroke(); g.fillStyle = "#c33"; for (const [x, y] of [[0.5, 0.88], [0.74, 0.55], [0.6, 0.4], [0.4, 0.4], [0.26, 0.55], [0.14, 0.32], [0.5, 0.2], [0.86, 0.32]]) { g.fillRect(W * x - 46, H * y - 13, 92, 26); } });
      S.sign(5, 6.2, -8.3, 4.6, 3.6, 384, (g, W, H) => nightView(g, W, H, true), { glow: 0.9 }); for (let k = 0; k < 13; k++) S.box("matte", 5, 4.55 + k * 0.28, -8.18, 4.8, 0.07, 0.16, CREAM); // blinds
      S.box("gloss", -7.7, 2.1, -5.2, 2, 4.2, 2.4, STEEL); for (let k = 0; k < 3; k++) { S.turned("gloss", -7.7 + (k - 1) * 0.55, 4.2, -5, [[0.16, 0], [0.05, 0.12], [0.05, 0.4], [0.2, 0.75], [0.17, 0.75]], k % 2 ? GOLD : [0.55, 0.57, 0.6], 14); }
      S.box("matte", 0, 3.2, -6.35, 2.3, 3.6, 0.35, DARK); panelLight(S, -3, 9.4, 0, 3.6, 1.8); panelLight(S, 3, 9.4, 0, 3.6, 1.8);
      S.lamps.push([[3, 3.8, -3.4], [1, 0.8, 0.45], 0.12, 3]);
      S.box("soft", 0, 4.75, 13.1, 18, 9.5, 0.2, shade(wall, 0.9)); S.box("matte", 0, 1.75, 12.92, 18, 3.5, 0.15, WALNUT); S.box("gloss", 0, 3.55, 12.86, 18, 0.14, 0.2, OAK); // the wall behind you, and the door that closed
      S.box("matte", -3.6, 3.85, 12.84, 4.3, 7.7, 0.16, OAK); S.box("matte", -3.6, 3.7, 12.74, 3.6, 7.2, 0.16, WALNUT); S.ball("gloss", -2.2, 3.5, 12.55, 0.16, BRASS);
      for (const [x, c] of [[1.6, S.A], [4.6, S.B]]) { S.box("matte", x, 6, 12.86, 2.3, 2.9, 0.14, DARK); S.box("matte", x, 6, 12.78, 1.9, 2.5, 0.06, CREAM); S.box("matte", x, 5.8, 12.74, 1.3, 1.4, 0.05, shade(c, 0.7)); }
      if (!o.stand) {
        S.box("matte", 0, 1.55, 0, 2.1, 0.3, 2, DARK);
        for (const x of [-0.9, 0.9]) for (const z of [-0.85, 0.85]) S.post("gloss", x, 0, z, 0.06, 0.06, 1.5, STEEL, 8);
      }
      return { col: [1.75, 1.55, 1.25], dir: [0.4, -0.8, -0.3], col2: [0.6, 0.62, 0.72], dir2: [-0.4, -0.35, 0.8], sky: [0.27, 0.26, 0.26], gnd: [0.12, 0.1, 0.08] };
    },
    clubhouse(S, o) { // your stall. Steel cages in the low minors, walnut and light in the majors
      const big = !!o.mlb, W = big ? 34 : 28, wall = big ? [0.1, 0.095, 0.1] : [0.26, 0.27, 0.27], wood = big ? OAK : shade(STEEL, 0.8), H = big ? 12.5 : 10.5;
      room(S, W, H, -6.6, 16, wall, big ? shade(S.A, 0.2) : [0.11, 0.115, 0.12], big ? [0.09, 0.085, 0.085] : [0.32, 0.32, 0.31]);
      const n = big ? 7 : 9, w = big ? 4.4 : 3.05, tall = big ? 9.2 : 7.6, names = o.names || [];
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * w, me = k === (n - 1) / 2, z = -5.1;
        S.box("matte", x, tall / 2, -6.3, w, tall, 0.2, shade(wood, 0.62)); for (const s of [-0.5, 0.5]) S.box(big ? "gloss" : "matte", x + s * w, tall / 2, z, 0.16, tall, 2.6, wood);
        S.box(big ? "gloss" : "matte", x, tall - 0.1, z, w, 0.22, 2.7, wood); S.box("matte", x, tall - 1.7, z, w, 0.12, 2.4, wood); S.box("matte", x, 1.55, z, w, 0.18, 2.6, wood); S.post("gloss", x - 0.01, tall - 2.15, -5.3, 0.05, 0.05, 0.3, STEEL, 8); S.box("gloss", x, tall - 2.1, -5.3, w - 0.2, 0.07, 0.07, STEEL);
        if (big) S.box("glow", x, tall - 0.28, -4.15, w - 0.6, 0.06, 0.12, me ? [3.6, 3, 2] : [1.3, 1.05, 0.7]);
        S.ball("matte", x - w * 0.24, tall - 1.42, -4.9, 0.44, S.A, [1, 0.62, 1.05]); S.box("matte", x - w * 0.24, tall - 1.55, -4.42, 0.7, 0.05, 0.5, S.A); // a cap on the shelf
        S.box("matte", x + w * 0.24, tall - 1.4, -5, 0.7, 0.5, 1, k % 2 ? DARK : S.B);
        S.box("matte", x - 0.42, 0.28, -4.4, 0.42, 0.42, 1.1, k % 2 ? DARK : WHITE); S.box("matte", x + 0.35, 0.28, -4.45, 0.42, 0.42, 1.1, k % 2 ? DARK : WHITE);
        for (let b = 0; b < (me ? 3 : 1); b++) S.post("gloss", x + w * 0.36 - b * 0.22, 1.6, -4.4 - b * 0.1, 0.06, 0.12, 2.7, k % 2 ? OAK : [0.34, 0.2, 0.09], 10); // bats
        const nm = me ? o.name || "" : names[k] || ["REYES", "OKAFOR", "LINDQVIST", "MARSH", "TANAKA", "BELL", "DUARTE", "KOVAC", "HOLT"][k], num = me ? o.num || "" : String([3, 44, 12, 27, 8, 31, 19, 52, 6].map((v) => (String(v) === o.num ? 36 : v))[k]);
        if (!(me && o.bare)) { jersey(S, x - 0.1, tall - 3.55, -5.05, nm, num, me ? 2.15 : 1.9); }
        S.sign(x, tall + 0.32, -3.75, w - 0.5, 0.56, 384, (g, cw, ch) => { g.fillStyle = me ? css(S.A) : "#15181f"; g.fillRect(0, 0, cw, ch); g.fillStyle = css(S.B); g.fillRect(0, ch - 7, cw, 7); if (!(me && o.bare)) words(g, `${nm}  ${num}`, cw / 2, ch / 2, 42, "#fff", cw * 0.9); }, { glow: me ? 1.25 : 0.6 });
      }
      S.box("matte", 0, tall + 0.32, -3.85, W, 0.9, 0.12, big ? shade(OAK, 0.8) : shade(STEEL, 0.6));
      const seatAt = (x, z) => { S.post("gloss", x, 1.42, z, 0.72, 0.72, 0.26, S.A, 20); for (let k = 0; k < 4; k++) S.post("gloss", x + Math.cos(k * 1.57 + 0.78) * 0.55, 0, z + Math.sin(k * 1.57 + 0.78) * 0.55, 0.05, 0.05, 1.45, STEEL, 6); };
      if (!o.stand) seatAt(0, -0.1); for (const x of big ? [-9, -4.8, 4.6, 9.2] : [-9, -6, 6, 9]) seatAt(x, -2.6);
      if (big) { S.box("matte", 0, 0.02, 4.5, 15, 0.05, 8, shade(S.B, 0.35)); S.box("matte", 0, 0.04, 4.5, 14.2, 0.05, 7.2, shade(S.A, 0.34)); }
      for (const x of big ? [-9, 0, 9] : [-7, 0, 7]) panelLight(S, x, H - 0.1, 2, big ? 5 : 4.4, 1.2);
      if (o.champ) { // the plastic is up, and the trophy is in the room
        for (let k = 0; k < 6; k++) { S.box("gloss", (k - 2.5) * 5.4, 8.75, -3.45, 5.2, 0.42, 0.42, [0.4, 0.45, 0.5]); for (let q = 0; q < 9; q++) S.box("gloss", (k - 2.5) * 5.4 - 2.4 + q * 0.6, 8.3 - (q * 7 % 4) * 0.12, -3.5, 0.5, 0.7 + (q * 7 % 4) * 0.2, 0.04, [0.36, 0.41, 0.47], 0.3 * (q % 3 - 1)); }
        S.box("gloss", 3.1, 1.5, 0.5, 2.3, 3, 2, DARK); const T = [[0.62, 0], [0.62, 0.2], [0.3, 0.3], [0.13, 0.7], [0.16, 1.1], [0.62, 1.7], [0.74, 2.3], [0.7, 2.32], [0.5, 1.8], [0.01, 1.5]]; S.turned("gloss", 3.1, 3, 0.5, T, GOLD, 32); S.ball("gloss", 3.1, 5.5, 0.5, 0.42, WHITE); for (let k = 0; k < 9; k++) S.post("gloss", 3.1 + Math.cos(k * 0.698) * 0.72, 5.1, 0.5 + Math.sin(k * 0.698) * 0.72, 0.03, 0.05, 0.75, GOLD, 6);
      }
      return { col: big ? [2.1, 1.7, 1.25] : [1.7, 1.72, 1.7], dir: [0.36, -0.82, -0.42], col2: [0.62, 0.7, 0.95], dir2: [-0.6, -0.3, 0.72], sky: big ? [0.19, 0.18, 0.2] : [0.3, 0.32, 0.33], gnd: [0.1, 0.08, 0.07] };
    },
    tunnel(S) { // concrete, a painted stripe, and the whole big league field at the end of it
      const con = [0.2, 0.205, 0.215], L = 58, Z = -L;
      S.box("soft", 0, -0.1, Z / 2 + 7, 12, 0.2, L + 14, [0.085, 0.087, 0.095]); S.box("soft", 0, 10.1, Z / 2 + 7, 12, 0.2, L + 14, shade(con, 0.45));
      for (const s of [-1, 1]) { S.box("soft", s * 6, 5, Z / 2 + 7, 0.2, 10, L + 14, con); S.box("soft", s * 5.88, 3.6, Z / 2 + 7, 0.04, 1.5, L + 14, S.A); S.box("soft", s * 5.87, 4.45, Z / 2 + 7, 0.05, 0.16, L + 14, S.B); S.box("soft", s * 5.7, 0.35, Z / 2 + 7, 0.5, 0.7, L + 14, shade(con, 0.6)); S.box("gloss", s * 5.3, 9.3, Z / 2 + 7, 0.34, 0.34, L + 14, STEEL); S.box("gloss", s * 4.7, 9.5, Z / 2 + 7, 0.2, 0.2, L + 14, [0.35, 0.08, 0.05]); }
      for (let z = 4; z > Z; z -= 8) { S.box("matte", 0, 9.7, z, 11.8, 0.7, 0.8, shade(con, 0.6)); S.box("glow", 0, 9.3, z - 3, 3, 0.1, 0.5, [2.6, 2.7, 2.8]); S.lamps.push([[0, 9.1, z - 3], [0.85, 0.92, 1], 0.1, 4]); for (const s of [-1, 1]) for (let y = 1; y < 10; y += 2.25) S.box("matte", s * 5.89, y, z, 0.05, 0.05, 8, shade(con, 0.6)); }
      for (let k = 0; k < 5; k++) S.sign(5.84, 6.6, -4 - k * 9, 4.4, 2.6, 256, (g, W, H) => { g.fillStyle = "#111520"; g.fillRect(0, 0, W, H); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, css(S.A)); q.addColorStop(1, "#0a0d16"); g.fillStyle = q; g.fillRect(9, 9, W - 18, H - 18); g.fillStyle = "#e6dfcd"; g.beginPath(); g.arc(W * 0.46, H * 0.32, 12, 0, 7); g.fill(); g.fillRect(W * 0.41, H * 0.42, 26, 46); g.save(); g.translate(W * 0.55, H * 0.42); g.rotate(-0.8 + k * 0.4); g.fillStyle = "#c9915c"; g.fillRect(0, -3, 74, 7); g.restore(); }, { ry: -Math.PI / 2 });
      S.box("matte", -4.7, 1.4, -11, 1.9, 2.8, 4, DARK); S.box("gloss", -4.7, 2.86, -11, 2, 0.1, 4.1, STEEL); // an equipment trunk
      // the mouth of it: night sky, the upper deck, the lights, the grass
      S.sign(0, 5.4, Z - 2, 22, 13, 1024, (g, W, H) => {
        let q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#12204a"); q.addColorStop(0.45, "#3b4d86"); g.fillStyle = q; g.fillRect(0, 0, W, H);
        for (let d = 0; d < 3; d++) { const y = H * (0.24 + d * 0.13); g.fillStyle = ["#2a3355", "#313b60", "#39436a"][d]; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(W / 2, y + 34, W, y); g.lineTo(W, y + H * 0.12); g.quadraticCurveTo(W / 2, y + H * 0.12 + 34, 0, y + H * 0.12); g.fill(); for (let k = 0; k < 900; k++) { const u = ((k * 73) % 997) / 997; g.fillStyle = [css(S.A), css(S.B), "#e9e4d8", "#7d6a5a", "#c98f68"][k % 5]; g.fillRect(u * W, y + 8 + ((k * 31) % 40) + 34 * 4 * u * (1 - u) * 0.9, 5, 6); } }
        g.fillStyle = "#123c22"; g.fillRect(0, H * 0.62, W, H * 0.05); q = g.createLinearGradient(0, H * 0.67, 0, H); q.addColorStop(0, "#3f9d3c"); q.addColorStop(1, "#6fd060"); g.fillStyle = q; g.fillRect(0, H * 0.67, W, H); g.fillStyle = "#c98552"; g.beginPath(); g.ellipse(W / 2, H * 0.93, W * 0.42, H * 0.08, 0, 0, 7); g.fill();
        for (const x of [0.2, 0.8]) { const b = g.createRadialGradient(W * x, H * 0.14, 4, W * x, H * 0.14, 190); b.addColorStop(0, "rgba(255,252,238,1)"); b.addColorStop(0.22, "rgba(255,246,220,.6)"); b.addColorStop(1, "rgba(255,246,220,0)"); g.fillStyle = b; g.fillRect(0, 0, W, H); }
      }, { glow: 1.25 });
      S.lamps.push([[0, 6, Z + 2], [1, 0.97, 0.9], 0.3, 18]);
      return { col: [2.3, 2.2, 2.05], dir: [0.06, -0.3, 0.95], col2: [0.62, 0.72, 0.95], dir2: [0.1, -0.98, -0.2], sky: [0.13, 0.145, 0.18], gnd: [0.07, 0.07, 0.075], fog: [0.22, 0.24, 0.3], fogD: 0.0065 };
    },
    press(S, o) { // the backdrop, the table, the microphones
      S.box("soft", 0, -0.1, 4, 40, 0.2, 34, [0.035, 0.037, 0.048]); S.box("soft", 0, 9, -5.4, 44, 20, 0.2, [0.03, 0.033, 0.045]);
      S.sign(0, 5.6, -4.6, 20, 11, 1024, (g, W, H) => { g.fillStyle = css(shade(S.A, 0.8)); g.fillRect(0, 0, W, H); for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { const x = (c + 0.5 + (r % 2 ? 0.5 : 0)) * (W / 5), y = (r + 0.5) * (H / 5); g.globalAlpha = 0.95; if ((c + r) % 2) words(g, "DINGERS", x, y, 40, "#fff", W / 6, "italic 900"); else words(g, String(o.club || "").toUpperCase(), x, y, 34, css(S.B), W / 5.6); } g.globalAlpha = 1; });
      S.box("matte", 0, 1.15, 2.4, 11, 2.3, 2.4, shade(S.A, 0.55)); S.box("matte", 0, 2.36, 2.4, 11.4, 0.14, 2.8, S.A); S.box("glow", 0, 0.12, 3.64, 11, 0.06, 0.05, shade(S.B, 1.3));
      S.sign(0, 1.25, 3.63, 5, 1.5, 512, (g, W, H) => { g.fillStyle = css(shade(S.A, 0.55)); g.fillRect(0, 0, W, H); words(g, String(o.club || "").toUpperCase(), W / 2, H / 2, 92, "#fff", W * 0.94, "italic 900"); });
      for (const [x, a] of [[-1.5, 0.25], [-1.0, 0.08], [1.0, -0.1], [1.55, -0.28]]) { S.post("gloss", x, 2.42, 2.9, 0.16, 0.13, 0.08, DARK); S.post("gloss", x, 2.44, 2.9, 0.03, 0.03, 0.72, STEEL, 8); S.ball("matte", x + a * 0.2, 3.24, 2.75, 0.14, x < 0 ? DARK : S.B, [0.8, 1.2, 0.9]); S.box("matte", x, 3.04, 2.82, 0.3, 0.24, 0.24, x < 0 ? S.B : WHITE); }
      S.turned("gloss", 2.7, 2.43, 2.3, [[0.17, 0], [0.17, 0.62], [0.08, 0.8], [0.08, 0.95]], [0.35, 0.5, 0.62], 14); S.box("matte", 0, 2.9, -1.05, 2.2, 3.4, 0.3, DARK);
      for (const [x, z] of [[-9.6, 11], [9.8, 11.5]]) { S.box("matte", x, 5, z, 1.2, 1.3, 2, DARK, x > 0 ? 0.3 : -0.3); for (const k of [-0.7, 0, 0.7]) S.post("matte", x + k, 0, z + Math.abs(k), 0.06, 0.05, 4.6, DARK, 6); }
      S.flashes = 1; for (const x of [-7, 7]) { S.box("glow", x, 12.6, 5, 1.8, 0.12, 1.2, [5, 4.7, 4.1]); S.lamps.push([[x, 12.4, 5], [1, 0.95, 0.85], 0.18, 6]); }
      return { col: [2.3, 2.1, 1.85], dir: [0.35, -0.72, -0.6], col2: [0.85, 0.9, 1.1], dir2: [-0.6, -0.35, -0.72], sky: [0.2, 0.21, 0.26], gnd: [0.09, 0.08, 0.09] };
    },
    hall(S, o) { // bronze and marble
      const stone = [0.44, 0.41, 0.36]; S.box("gloss", 0, -0.1, 2, 46, 0.2, 38, [0.12, 0.11, 0.1]); S.box("soft", 0, 11, -9, 46, 22, 0.3, shade(stone, 0.42)); S.box("soft", 0, 18, 0, 46, 0.3, 34, shade(stone, 0.3));
      for (let i = -7; i <= 7; i++) for (let j = -2; j < 7; j++) if ((i + j) & 1) S.box("gloss", i * 3, 0.004, j * 3, 3, 0.01, 3, [0.088, 0.08, 0.072]);
      for (const x of [-17, -9.4, 9.4, 17]) { S.box("matte", x, 0.5, -6.6, 2.5, 1, 2.5, stone); S.turned("matte", x, 1, -6.6, [[1.1, 0], [1.1, 0.25], [0.92, 0.5], [0.84, 13], [1.05, 13.5], [1.2, 13.9]], stone, 26); S.box("matte", x, 15.3, -6.6, 2.7, 0.9, 2.7, stone); }
      S.box("matte", 0, 16.3, -6.8, 46, 1.4, 3, stone);
      for (const s of [-1, 1]) { const x = s * 22.9; S.box("soft", x, 11, 5, 0.3, 22, 28, shade(stone, 0.38)); S.box("matte", x - s * 0.3, 16.3, 5, 0.8, 1.4, 28, stone); S.box("matte", x - s * 0.25, 0.6, 5, 0.5, 1.2, 28, stone); for (const z of [-1, 6, 13]) { S.box("matte", x - s * 0.4, 8.4, z, 0.7, 15, 1.8, shade(stone, 0.8)); if (z < 13) { S.box("gloss", x - s * 0.25, 7, z + 3.5, 0.22, 3.7, 2.7, WALNUT); S.box("gloss", x - s * 0.4, 7, z + 3.5, 0.1, 3.3, 2.3, [0.3, 0.17, 0.07]); S.box("glow", x - s * 0.8, 9.3, z + 3.5, 0.16, 0.1, 1.4, [2, 1.6, 1]); } } } // the side walls
      const plaque = (x, y, w, h, main) => { S.box("gloss", x, y, -8.7, w + 0.35, h + 0.35, 0.22, WALNUT); S.sign(x, y, -8.55, w, h, main ? 640 : 160, (g, W, H) => {
        const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, "#9a6a34"); q.addColorStop(0.5, "#69421f"); q.addColorStop(1, "#442a12"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.strokeStyle = "#f0c888"; g.lineWidth = W / 50; g.strokeRect(W * 0.04, H * 0.03, W * 0.92, H * 0.94);
        g.fillStyle = "#6d451f"; g.beginPath(); g.ellipse(W / 2, H * 0.27, W * 0.135, H * 0.125, 0, 0, 7); g.fill(); g.fillStyle = "#c08a4a"; g.beginPath(); g.ellipse(W / 2, H * 0.275, W * 0.105, H * 0.1, 0, 0, 7); g.fill(); g.fillStyle = "#7d5226"; g.beginPath(); g.ellipse(W / 2, H * 0.21, W * 0.125, H * 0.062, 0, Math.PI, 0); g.fill(); g.fillRect(W * 0.36, H * 0.205, W * 0.28, H * 0.017); g.fillStyle = "#a06c34"; g.beginPath(); g.ellipse(W / 2, H * 0.45, W * 0.22, H * 0.075, 0, Math.PI, 0); g.fill();
        if (main) { words(g, o.name || "", W / 2, H * 0.555, 84, "#ffe2a6", W * 0.84); (o.lines || []).slice(0, 5).forEach((t, k) => words(g, t, W / 2, H * (0.655 + k * 0.074), 50, "#ffe7b8", W * 0.84, "700")); } else { g.fillStyle = "#e7bf83"; for (let k = 0; k < 5; k++) g.fillRect(W * (0.2 + (k % 2) * 0.05), H * (0.54 + k * 0.075), W * (0.6 - (k % 2) * 0.1), 4); }
      }, { spec: 0.6 }); S.box("glow", x, y + h / 2 + 0.6, -7.9, w * 0.6, 0.1, 0.16, main ? [5, 4, 2.4] : [2, 1.6, 1]); };
      plaque(0, 7, 5.6, 8, true); for (const s of [-1, 1]) for (let c = 0; c < 2; c++) for (let r = 0; r < 2; r++) plaque(s * (5.2 + c * 7.6 + (c ? 0.1 : 0)), 4.9 + r * 4.6, 2.3, 3.3, false);
      for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) { const x = s * 5, z = 1 + k * 3.4; S.post("gloss", x, 0, z, 0.34, 0.3, 0.12, BRASS); S.post("gloss", x, 0.1, z, 0.07, 0.07, 2.9, BRASS, 10); S.ball("gloss", x, 3.1, z, 0.15, BRASS); if (k) for (let q = 0; q < 8; q++) S.ball("matte", x, 2.75 - Math.sin(((q + 0.5) / 8) * Math.PI) * 0.6, z - 3.4 + (q + 0.5) * 0.425, 0.13, [0.3, 0.02, 0.03], [1, 1, 1.8]); } }
      S.lamps.push([[0, 11.7, -7.8], [1, 0.85, 0.55], 0.2, 6]);
      return { col: [2.3, 1.85, 1.3], dir: [0.3, -0.85, -0.42], col2: [0.95, 0.75, 0.5], dir2: [-0.5, -0.35, 0.75], sky: [0.23, 0.2, 0.17], gnd: [0.13, 0.1, 0.07] };
    },
  };

  /* ---------- how people sit, stand and celebrate in them ---------- */
  const stand = (t, k = 0) => ({ pelvis: [0.04 * Math.sin(t * 0.6 + k), 3.5 + 0.012 * Math.sin(t * 1.9 + k), 0], hipYaw: 0, chestYaw: 0.04 * Math.sin(t * 0.5 + k), lean: 0.05, tilt: 0, footL: [0.44, 0, 0.12], footR: [-0.44, 0, -0.1], fyL: 0.28, fyR: -0.28,
    gHand: [0.94, 2.78, 0.26], tHand: [-0.94, 2.78, 0.26], head: 0.1 * Math.sin(t * 0.45 + k), nod: 0, kneeOut: 0.12 });
  const sit = (t, y = 1.95, k = 0) => ({ ...stand(t, k), pelvis: [0, y + 0.26 + 0.012 * Math.sin(t * 1.7 + k), -0.25], lean: 0.2 + 0.015 * Math.sin(t * 1.7 + k), footL: [0.62, 0, 1.75], footR: [-0.62, 0, 1.6], gHand: [0.62, y + 0.62, 1.32], tHand: [-0.62, y + 0.62, 1.32], kneeOut: 0.45 });
  const POSES = {
    stand, sit: (t, k = 0) => sit(t, 1.72, k),
    phone: (t) => ({ ...sit(t, 1.72), lean: 0.12, tHand: [-0.6, 4.0, 0.5], head: 0.12 + 0.05 * Math.sin(t * 0.8), nod: 0.05 + 0.04 * Math.sin(t * 1.3), smile: 0.18 + 0.12 * sm((t - 1.5) / 1.5), brow: 0.35 }), // the phone at the ear
    ring: (t) => ({ ...stand(t), tHand: [-0.56, 5.28, 0.42], gHand: [0.98, 2.9, 0.25], head: 0.12 + 0.05 * Math.sin(t * 0.8), nod: 0.04 * Math.sin(t * 1.3), smile: 0.18 + 0.12 * sm((t - 1.5) / 1.5), brow: 0.35 }), // on his feet, the phone at his ear
    text: (t) => ({ ...stand(t), gHand: [0.13, 3.85, 1.2], tHand: [-0.19, 3.85, 1.2], nod: 0.36, smile: 0.35 * sm((t - 1.2) / 0.8), brow: 0.2 }),
    read: (t) => ({ ...sit(t, 1.72), lean: 0.3, gHand: [0.12, 2.95, 1.35], tHand: [-0.2, 2.95, 1.35], nod: 0.42, smile: 0.3 }),
    watch: (t) => ({ ...sit(t, 1.72), lean: 0.42, gHand: [0.16, 2.75, 1.65], tHand: [-0.16, 2.75, 1.65], nod: -0.06, brow: 0.6, smile: 0 }), // hands clasped, leaning in
    window: (t) => ({ ...sit(t, 1.72), lean: 0.06, head: 0.5 + 0.06 * Math.sin(t * 0.3), nod: -0.02, smile: 0.12 }),
    doze: (t) => ({ ...sit(t, 1.72, 2), lean: 0.02, tilt: 0.12, gHand: [0.3, 2.5, 0.95], tHand: [-0.3, 2.45, 0.95], nod: 0.4 + 0.03 * Math.sin(t * 1.1), head: -0.35, squint: 1.4 }),
    listen: (t) => ({ ...sit(t, 1.72), nod: 0.04 + 0.05 * Math.sin(t * 1.4), brow: 0.4, smile: 0.1 }),
    desk: (t) => ({ ...sit(t, 1.72, 4), lean: 0.24, gHand: [0.7, 3.02, 1.7], tHand: [-0.62 + 0.12 * Math.sin(t * 1.9), 3.2 + 0.1 * Math.sin(t * 2.3), 1.75], smile: 0.15 }),
    talk: (t) => ({ ...sit(t, 1.72), lean: 0.14, gHand: [0.7, 2.72, 1.6], tHand: [-0.72 + 0.1 * Math.sin(t * 1.4), 2.86 + 0.08 * Math.sin(t * 2.1), 1.72], head: 0.24 * Math.sin(t * 0.55), smile: 0.28 }),
    look: (t) => ({ ...stand(t), head: 0.3 * Math.sin(t * 0.4), nod: -0.1, smile: 0.25 }),
    wave: (t) => { const k = sm(t / 0.9), w = Math.sin(t * 5) * 0.16; return { ...stand(t), tHand: V.lerp([-0.98, 2.85, 0.3], [-1.25 + w, 5.95, 0.55], k), palm: k, nod: -0.05, smile: 0.55, squint: 0.2 }; },
    cap: (t) => { const k = sm(t / 1.1) * (1 - sm((t - 4.4) / 1.2)); return { ...stand(t), tHand: V.lerp([-0.98, 2.85, 0.3], [-0.42, 5.62, 0.72], k), nod: 0.2 * k, smile: 0.4 }; },
    party: (t, k = 0) => { const b = Math.max(0, Math.sin(t * 5.4 + k)); return { ...stand(t, k), pelvis: [0, 3.4 + 0.3 * b, 0], footL: [0.6, 0.26 * b, 0.1], footR: [-0.6, 0.26 * b, -0.1], gHand: [1.15, 5.9 + 0.2 * b, 0.4], tHand: [-1.15, 5.7 + 0.3 * b, 0.4], nod: -0.12, smile: 1, brow: 0.3 }; },
  };
  // [set, what your player does, camera, extras] for a camera: eye and target start and end (feet), and a lens
  const CAMS = {
    bedroom: { wide: [[7.2, 5.4, 10], [5.8, 4.7, 8.2], [-0.4, 3.4, -1.4], 40], face: [[2.6, 4.9, 6.2], [2.1, 4.75, 5.2], [0, 4.25, 0.1], 30], window: [[4.6, 5.4, 8], [3.6, 5.1, 7.4], [-2, 4.2, -2.4], 40] },
    living: { wide: [[-7.4, 6, 11], [-5.4, 5.2, 9.4], [0, 3.2, -0.4], 42], face: [[-2.6, 4.8, 6.2], [-2, 4.7, 5.4], [0, 4.2, 0.2], 32] },
    yard: { wide: [[6.6, 5, 11.4], [5.2, 4.8, 9.8], [-0.7, 3.6, -1], 42], face: [[2.5, 5, 6.6], [2, 4.9, 5.8], [0, 4.65, 0.1], 34] },
    draft: { wide: [[-9, 3, 23], [-4, 4, 19.5], [0, 5.6, -3], 42], face: [[-3.4, 5.2, 8.4], [-2.4, 5.1, 7.4], [0, 4.9, 0], 32] },
    bus: { wide: [[3.6, 5.2, 7.6], [3.1, 4.9, 6.6], [0.5, 3.5, -1.8], 46], face: [[3, 4.9, 4.7], [2.6, 4.75, 4.3], [0.1, 4.15, 0.1], 32] },
    office: { wide: [[-6.6, 5.6, 7], [-5.4, 5.2, 5.6], [0.4, 3.6, -2.8], 42], face: [[-1.6, 4.9, -6.4], [-1.1, 4.8, -5.6], [0.1, 3.95, 0], 34], boss: [[-2.4, 5, 3.6], [-1.9, 4.8, 2.8], [0, 3.95, -5.2], 32] },
    clubhouse: { wide: [[-8, 6.4, 13.5], [-5, 5.4, 11.4], [0, 4.7, -2.6], 44], face: [[3, 5, 7.4], [2.2, 4.85, 6.4], [0, 4.4, 0], 32], back: [[4.6, 6.2, 9.6], [2.6, 5.9, 8.6], [0, 5.6, -4], 38] },
    tunnel: { wide: [[2.6, 4.2, 11], [1.8, 4.4, 10], [0, 4.9, -9], 42], face: [[1.9, 5.1, -8.5], [1.6, 5, -7.6], [0, 5.1, 0], 30] },
    press: { photo: [[2.6, 5, 9.6], [1.5, 4.9, 8.6], [0, 4.6, 0], 34], wide: [[-5, 5.4, 15], [-2.6, 5, 12.4], [0, 3.9, 0], 34], face: [[1.9, 4.5, 8.2], [1.4, 4.45, 7.4], [0, 4.1, 0], 27] },
    hall: { wide: [[-7, 4.4, 17], [-3, 5, 14.6], [0, 6.2, -4], 42], face: [[2.6, 4.9, 8.6], [1.6, 5.4, 9.4], [0.2, 6, -2], 40] },
  };
  const EXTRAS = { // teammates and staff: who stands where. who: index of the spare players; coat: a staff jacket
    office: [{ at: [0, 0, -5.4], yaw: 0, act: "desk", coat: 1 }],
    bus: [{ at: [5.9, 0, 0.1], yaw: 0, act: "doze" }],
    party: [{ at: [-2.7, 0, -0.4], yaw: 0.35, act: "party", k: 1.4 }, { at: [-5, 0, -1.3], yaw: 0.5, act: "party", k: 3.1 }, { at: [5.7, 0, -0.9], yaw: -0.5, act: "party", k: 4.4 }],
    mate: [{ at: [-3.1, 0, 0.6], yaw: 0.9, act: "look", k: 2 }],
    pals: [{ at: [-6, 0, -2.5], yaw: 0.35, act: "sit", k: 2 }, { at: [6.4, 0, -2.4], yaw: -0.4, act: "sit", k: 4 }],
  };
  const NEXT = { clubhouse: "pals", bus: "bus", office: "office" };

  // clothes for people who aren't in uniform: top, sleeves (none: bare arms), trousers. bare: no cap, just their hair
  const CLOTHES = { polo: { top: [0.62, 0.64, 0.66], legs: [0.03, 0.035, 0.05] }, suit: { top: [0.035, 0.037, 0.048], arm: 1, legs: [0.03, 0.031, 0.04], bare: 1 }, gown: { top: [0.42, 0.56, 0.62], legs: [0.42, 0.56, 0.62], bare: 1, smooth: 1, hair: [0.075, 0.032, 0.014] }, kid: { smooth: 1 },
    away: { top: [0.3, 0.31, 0.33], legs: [0.3, 0.31, 0.33], lid: [0.17, 0.02, 0.025] }, nation: { top: [0.42, 0.02, 0.03], legs: [0.72, 0.72, 0.7], lid: [0.02, 0.035, 0.11] } };
  // off with the helmet and on with the cap; away from the park, a plain hoodie and dark trousers
  function wear(stage, p, how) {
    const keep = p.setKeep = { helmet: p.look.helmet, lid: p.lid.mesh, lidMat: p.lid.mat, brimMat: p.brim.mat, mark: p.capMark && p.capMark.mesh, jersey: p.jerseyS.mat, pants: p.pantsS.mat, arm: p.armS.mat, sock: p.sockS.mat, handL: p.handL.mat, handR: p.handR.mat };
    p.look.helmet = false; p.lid.mesh = stage.m.cap; p.lid.mat = p.brim.mat = { col: p.look.lid, mode: 14, spec: 0.06, shin: 16 };
    if (p.capMark) p.capMark.mesh = stage.m.capMark;
    p.handL.mat = p.handR.mat = { col: p.look.skin, spec: 0.18, shin: 26, surf: 2 }; p.handL.mesh = p.handR.mesh = stage.m.hand; p.handL.fine = p.handR.fine = null;
    if (how && !CLOTHES[how]) { const coat = how === "coat", top = coat ? shade(stage.mineA || stage.teamA, 0.55) : p.role === "batter" ? shade(stage.mineA || stage.teamA, 0.8) : [0.3, 0.3, 0.31], cloth = (col) => ({ col, spec: 0.03, shin: 10, surf: 1, p: [0, 0, 0, 0.45], p2: [0, 0, 0, -1] }); p.jerseyS.mat = cloth(top); p.armS.mat = coat ? cloth(top) : { col: p.look.skin, spec: 0.18, shin: 26, surf: 2 }; p.pantsS.mat = p.sockS.mat = cloth(coat ? [0.05, 0.05, 0.055] : [0.017, 0.026, 0.05]); }
    const C = CLOTHES[how];
    if (C && C.cast) { keep.all = p.drawables.map((it) => [it, it.mat, it.hidden]); for (const it of p.drawables) it.mat = { ...it.mat, tex: null, col: C.cast, mode: 0, spec: 0.42, shin: 30, p: [0, 0, 0, 0.3], p2: [0, 0, 0, -1] }; return; } // cast in bronze
    if (C && C.hair && p.hair) { keep.hair = p.hair.mat; p.hair.mat = { ...p.hair.mat, col: C.hair }; }
    if (C && C.top) {
      const cloth = (col) => ({ col, spec: 0.03, shin: 10, surf: 1, p: [0, 0, 0, 0.45], p2: [0, 0, 0, -1] }); p.jerseyS.mat = cloth(C.top); p.pantsS.mat = p.sockS.mat = cloth(C.legs); p.armS.mat = C.arm ? cloth(C.top) : { col: p.look.skin, spec: 0.18, shin: 26, surf: 2 };
      if (C.lid) p.lid.mat = p.brim.mat = { ...p.lid.mat, col: C.lid }; if (C.bare) p.lid.mat = { col: C.hair || p.look.hair || [0.03, 0.02, 0.015], spec: 0.05, shin: 12 }; p.noBrim = !!C.bare; p.noMark = !!(C.bare || C.lid);
    }
    if ((p.look.eyeBlack || C && C.smooth) && p.head.mat.tex) { const L = C && C.smooth ? { ...p.look, whiskers: null, hair: C.hair || p.look.hair } : p.look, v = L.face ?? Math.round((L.faceWidth ?? 0.288) * 1000) % 7, key = "clean|" + JSON.stringify([L.skin, L.hair, L.whiskers, v]); keep.face = p.head.mat.tex; p.head.mat.tex = stage.faceTex[key] ||= stage.r.texture(root.DingersHeads.paintFace({ skin: L.skin, hair: L.hair, whiskers: L.whiskers, eyeBlack: false, v }), true); }
  }
  function unwear(stage, p) {
    const k = p.setKeep; if (!k) return; p.setKeep = null; if (k.all) for (const [it, mat] of k.all) it.mat = mat; if (p.lentMitt) { p.mitt = null; p.lentMitt = 0; } if (p.noBrim) delete p.brim.hidden; if (p.noMark && p.capMark) delete p.capMark.hidden; p.noBrim = p.noMark = false;
    p.look.helmet = k.helmet; p.lid.mesh = k.lid; p.lid.mat = k.lidMat; p.brim.mat = k.brimMat; if (p.capMark) p.capMark.mesh = k.mark;
    if (k.hair) p.hair.mat = k.hair; for (const it of p.shrunk || []) { it.model = M.ident(); it.nm = null; } p.shrunk = null;
    if (k.face) p.head.mat.tex = k.face; p.jerseyS.mat = k.jersey; p.armS.mat = k.arm; p.pantsS.mat = k.pants; p.sockS.mat = k.sock; p.handL.mat = k.handL; p.handR.mat = k.handR;
    p.handL.mesh = p.handR.mesh = p.look.batGlove ? stage.m.handB : stage.m.hand; p.handL.fine = p.handR.fine = null;
  }

  // a child: the same person, shrunk toward the spot they stand on
  // (the clothes are cut to the body in place and keep one frame of their own, so theirs starts from scratch each time)
  function smaller(p, k) { const o = p.pos; p.shrunk = [p.jerseyS, p.pantsS, p.armS, p.sockS].filter((it) => p.drawables.includes(it)); for (const it of p.drawables) if (it.model && !it.hidden) { const m = Array.from(p.shrunk.includes(it) ? M.ident() : it.model); for (const c of [0, 4, 8]) for (let a = 0; a < 3; a++) m[c + a] *= k; for (let a = 0; a < 3; a++) m[12 + a] = o[a] + (m[12 + a] - o[a]) * k; it.model = m; it.nm = null; } }

  // called every frame from SP.frame: puts the set up, poses everyone in it, and takes it down when the shot changes.
  // true while a set is showing
  SP.playSet = function (st) {
    const s = this.shotState, on = s && s.name === "set" && SETS[s.set] && this.batter && st.mode !== "play";
    const key = on ? [s.set, s.key, s.dawn, s.mlb, s.champ, s.bare, s.stand, s.name1, s.club, s.wear, s.extra, s.act, s.cam === "aisle", s.over, s.medal, s.tv, s.day, s.closed].join("|") : "";
    if (this.setNow && (!on || this.setNow.key !== key || this.setNow.batter !== this.batter)) {
      const old = this.setNow; this.setNow = null; old.shop.drop(); old.cast.forEach((p) => { unwear(this, p); if (p !== old.batter) p.hide(true); });
      if (!on) { this.toBox(); this.batter.hide(false); this.batter.bat.hidden = false; }
    }
    if (!on) return false;
    if (!this.setNow) {
      const shop = Shop(this, { name: s.name1, num: s.num, club: s.club, kick: s.kick, first: s.first, dawn: s.dawn, clock: s.clock, mlb: s.mlb, champ: s.champ, bare: s.bare, act: s.act, cam: s.cam, over: s.over, medal: s.medal, tv: s.tv, day: s.day, closed: s.closed, extra: s.extra, stand: s.stand || (s.act && !["sit", "listen", "watch"].includes(s.act)), lines: s.lines });
      const mood = SETS[s.set](shop, shop.o); shop.finish();
      const extras = (EXTRAS[s.extra || (s.set === "office" && s.cam === "face" ? "" : NEXT[s.set])] || []).slice(0, (this.runners || []).length), cast = [this.batter, ...extras.map((e, i) => this.runners[i])];
      let cell = null; if (["phone", "ring", "read", "text"].includes(s.act)) { const lit = s.act === "read" || s.act === "text"; cell = { mesh: this.m.cube, mat: { col: lit ? [0.9, 1.05, 1.3] : [0.02, 0.02, 0.025], unlit: lit, spec: 0.7, shin: 60 }, model: M.ident(), nm: null, shadow: false }; shop.items.push(cell); }
      if (s.set === "track" && this.m.mitt && this.gloveTex) { const it = this.batter.mitt = { mesh: this.m.mitt, mat: { col: [1, 1, 1], tex: this.gloveTex, mode: 21, spec: 0.105, shin: 19 }, model: M.ident(), nm: null, shadow: true }; this.batter.lentMitt = 1; shop.items.push(it); } // out in the field, a glove
      const light = { horizon: [0.05, 0.05, 0.06], fog: mood.fog || [0.02, 0.022, 0.03], fogD: mood.fogD || 0.0001, air: [0, 0, 0], shadowBox: { center: [0, 3, 0], ext: 13 }, ...mood, dir: V.norm(mood.dir), dir2: V.norm(mood.dir2) };
      cast.forEach((p, i) => wear(this, p, i ? (extras[i - 1].wear || extras[i - 1].coat ? extras[i - 1].wear || "coat" : ["bedroom", "bus", "living", "yard"].includes(s.set) ? "plain" : "") : CLOTHES[s.wear] || s.wear === "plain" ? s.wear : ""));
      this.setNow = { key, shop, light, cell, extras, cast, batter: this.batter };
    }
    const N = this.setNow, calm = !!st.reducedMotion, t = calm ? 2.2 : this.time - s.t0, b = this.batter;
    if (N.shop.tick) N.shop.tick(calm ? 0 : this.time);
    const pose = (p, act, t2, k) => { p.hide(false); if (p.bat) p.bat.hidden = true; if (p.flap) p.flap.hidden = true; if (p.noBrim) p.brim.hidden = true; if (p.noMark && p.capMark) p.capMark.hidden = true; const q = (POSES[act] || stand)(t2, k); p.pose(q); p.setFace = q; };
    if (s.act === "walk") { // up the tunnel: real strides over real ground, slowing at the end
      const go = calm ? 0 : 3.4 * Math.min(t, 7), D = root.DingersMotion; b.place([0, 0, -go], Math.PI, false);
      const ph = D.advanceGait(0, go, 0.1), k = calm ? 0 : 1 - sm((t - 6.4) / 0.6); b.hide(false); b.bat.hidden = true; if (b.flap) b.flap.hidden = true;
      const q = D.lerpPose({ smile: 0, brow: 0, squint: 0, ...stand(t) }, { ...D.strollPose(ph), gHand: [0.92, 2.92, 0.12 + 0.42 * Math.sin(ph)] }, k); b.pose(q); b.setFace = { smile: 0.4 };
    } else { const face = s.yaw ?? (s.set === "office" ? Math.PI - 0.35 : 0); b.place([0, 0, s.up && s.set !== "clubhouse" ? 1.9 : 0], face, false); pose(b, s.act || "stand", t, 0); }
    if (N.cell) { const flat = N.cell.mat.unlit, h = b.W(s.act === "read" ? [-0.03, 3.02, 1.42] : flat ? [-0.03, 3.92, 1.27] : s.act === "ring" ? [-0.43, 5.3, 0.34] : [-0.47, 4.02, 0.42]); N.cell.model = M.trs(h, b.yaw + (flat ? 0 : 0.35), flat ? [0.27, 0.05, 0.5] : [0.05, 0.52, 0.26]); N.cell.nm = null; }
    if (s.hide) { b.hide(true); b.culled = true; } // the empty stage, before the name is called
    N.extras.forEach((e, i) => { const p = N.cast[i + 1]; p.place(e.at, e.yaw, false); pose(p, e.act, e.sync ? t : this.time, e.k || i * 2); if (e.size) smaller(p, e.size); });
    for (const p of this.people) if (!N.cast.includes(p)) p.culled = true;
    return true;
  };
  SP.setCam = function (s, t, aspect, st) {
    const views = CAMS[s.set] || CAMS.clubhouse, c = views[s.cam] || views.wide || Object.values(views)[0], k = st.reducedMotion ? 0.6 : 1 - Math.pow(1 - clamp(t / 9, 0, 1), 2), tall = clamp(1.35 / Math.max(0.6, aspect), 1, 1.75);
    let eye = V.lerp(c[0], c[1], k), at = c[2].slice();
    // A shallow lateral dolly reveals the foreground props as the lens pushes in.
    // Ease to rest on both ends. Portrait close-ups keep their original eyeline.
    if(!st.reducedMotion && c===views.wide && s.act!=="walk"){
      const slide=Math.sin(Math.PI*k)*(s.set==="bus"?.12:.44);
      eye[0]+=slide; eye[1]-=.14*slide;
    }
    if(!st.reducedMotion && c === views.wide && ["draft","clubhouse","office"].includes(s.set)){
      // The draft rises from below the podium. In the office the lens settles to desk height.
      const lift = s.set==="draft" ? -.76 : s.set==="office" ? .36 : .53;
      eye[1]+=lift*(1-k);
      at[1]+=lift*.22*(1-k);
    }
    if (aspect < 0.9 && c === views.wide) { at = V.lerp(at, [0, 3.6, 0], 0.45); eye = V.lerp(eye, at, 0.2); } // on a phone, nearer to the person than the room
    if (s.act === "walk" && this.batter) { eye = V.add(eye, [0, 0, this.batter.pos[2]]); at = V.add(at, [0, 0, this.batter.pos[2]]); }
    if (s.act === "charge" && c === CAMS.dugout?.leap && !st.reducedMotion) { const go = [0, 0, -2.6 * sm((t - 2) / 1.8)]; eye = V.add(eye, go); at = V.add(at, go); } // over the rail, and the camera goes too
    // (a shot of two people carries a fifth number: how far the lens may open so a phone still sees both)
    // a narrow screen steps back a little and opens up; a wide one keeps the lens it was framed with
    return { eye, at, fov: (2 * Math.atan(Math.tan((c[3] * Math.PI) / 360) * (c[4] ? clamp(1.35 / Math.max(0.6, aspect), 1, c[4]) : Math.sqrt(tall))) * 180) / Math.PI };
  };
  // what the renderer is handed while a set is up: only this room and the people in it, under its own lights
  SP.setScene = function (S, st) {
    const N = this.setNow, items = N.shop.items.slice(); for (const p of N.cast) items.push(...p.drawables);
    let n = 0; const pt = (p, col, a, size) => { n = this.point(n, p, col, a, size); };
    for (const [p, col, a, size] of N.shop.lamps) pt(p, col, a, size);
    // Small dust motes in the pools of light on stage and in the locker room.
    if(!S.eco && !st.reducedMotion && ["clubhouse","draft","office"].includes(this.shotState.set)){
      for(let i=0;i<24;i++){
        const a=i*2.4, t=this.time*.23+a;
        pt([Math.cos(a)*6+.24*Math.sin(t),3.8+2.9*Math.sin(a*1.86)+.21*Math.sin(t*.78),-3+2*Math.sin(a)], [1,.79,.47],.24,.036);
      }
    }
    for (const p of N.cast) { pt([p.pos[0], 0.07, p.pos[2]], [0.01, 0.01, 0.012], -0.34, 3.2); }
    if (N.shop.flashes && !st.reducedMotion) { const f = Math.floor(this.time * 2.3), r = Math.abs(Math.sin(f * 91.7)); if (r > 0.45 && (this.time * 2.3) % 1 < 0.16) pt([-9 + r * 18, 3.6 + r, 13.5], [0.9, 0.95, 1], 0.7, 1.8); } // one soft camera flash at a time, never the whole screen
    const total = n + this.stepParts(0, n), flick = N.light.flick && !st.reducedMotion ? 1 + N.light.flick * Math.max(0, Math.sin(this.time * 2.1)) ** 8 : 1;
    N.light.shadowBox.center = [N.batter.pos[0], 3, N.batter.pos[2]];
    return Object.assign(S, { items, sky: null, fans: null, towers: [], show: 0, fx: [0, 0, 0], nPts: total, wall: [0, 0, 0, 0, 0], foul: [0, 0, 0], still: true, taps: S.eco ? 20 : 40, light: flick === 1 ? N.light : { ...N.light, col2: shade(N.light.col2, flick) } });
  };
  // for the tests, and for Career's extra places (career-sets.js)
  root.DingersSets = { SETS, POSES, CAMS, EXTRAS, NEXT, Shop, kit: { room, jersey, words, css, nightView, panelLight, shade, sm, sit, CLOTHES, OAK, WALNUT, STEEL, DARK, CREAM, WHITE, GOLD, BRASS, DISPLAY } };
})(self);
