/* Dingers: seven more film sets, for the crossroads (career-crossroads.js): the trainer's room, an all-night diner, the video
   room, the dugout rail, a hospital, a jersey fitting and the bat room. Built the same way as the ten in sets.js and loaded
   only with Career mode. Pictures only: nothing here touches a pitch, a result or a save. */
(function (root) {
  "use strict";
  const D = root.DingersSets; if (!D) return; // no 3D on this device: the story uses its drawings instead
  const { SETS, POSES, CAMS, EXTRAS, NEXT, kit } = D, { V } = root.DGL;
  const { room, jersey, words, css, nightView, panelLight, shade, sm, OAK, WALNUT, STEEL, DARK, CREAM, WHITE, GOLD, BRASS } = kit;
  const stand = POSES.stand, sit = (t, y, k) => kit.sit(t, y, k), PI = Math.PI;
  const NAVY = [0.02, 0.035, 0.11], SCARLET = [0.42, 0.02, 0.03];

  Object.assign(SETS, {
    trainer(S, o) { // a padded table, a tub of ice and a wall of tape
      const wall = [0.3, 0.34, 0.35], z = o.act === "table" || o.act === "sore" ? 0 : -3.4; room(S, 20, 9.5, -7.5, 13, wall, [0.12, 0.13, 0.14], [0.34, 0.35, 0.35]);
      S.box("matte", 0, 3.4, -7.35, 20, 0.5, 0.12, S.A); S.box("matte", 0, 3.06, -7.34, 20, 0.14, 0.12, S.B);
      const T = (x, z) => { z -= 1.45; S.box("matte", x, 2.2, z, 3, 0.34, 5.2, shade(S.A, 0.75)); S.box("gloss", x, 1.99, z, 3.05, 0.12, 5.25, STEEL); S.box("matte", x, 0.97, z - 0.4, 2.7, 1.94, 4, OAK); S.box("matte", x, 2.46, z - 2, 2, 0.24, 0.9, WHITE); };
      T(0, z); T(-5.6, -3.2);
      S.box("gloss", 5.6, 1.5, -6.2, 7, 3, 2, WHITE); S.box("gloss", 5.6, 3.06, -6.2, 7.2, 0.14, 2.2, STEEL); for (let k = 0; k < 4; k++) { S.box("matte", 3 + k * 1.74, 1.7, -5.17, 1.6, 2.3, 0.06, shade(WHITE, 0.82)); S.box("gloss", 3.6 + k * 1.74, 2.4, -5.1, 0.1, 0.5, 0.08, STEEL); }
      for (let k = 0; k < 9; k++) for (let q = 0; q <= k % 3; q++) S.post("matte", 2.6 + k * 0.5, 3.14 + q * 0.26, -6.4 + (k % 2) * 0.5, 0.2, 0.2, 0.24, k % 4 === 1 ? S.A : CREAM, 14); // rolls of tape
      for (let k = 0; k < 5; k++) S.turned("gloss", 7.3 + k * 0.42, 3.14, -6.5, [[0.15, 0], [0.15, 0.5], [0.07, 0.6], [0.07, 0.75]], [[0.7, 0.2, 0.06], [0.1, 0.3, 0.5], WHITE][k % 3], 12);
      S.box("gloss", 5.6, 6.6, -7, 6.6, 2.2, 0.9, WHITE); for (const x of [3.5, 5.6, 7.7]) S.box("matte", x, 6.6, -6.52, 1.95, 2, 0.05, shade(WHITE, 0.85));
      S.turned("gloss", 3.3, 0, 1.3, [[0.85, 0], [1, 0.4], [1.05, 1.7], [1, 1.72]], STEEL, 28); for (let k = 0; k < 22; k++) S.box("gloss", 3.3 + Math.cos(k * 2.4) * 0.72 * Math.sqrt((k % 9) / 9), 1.68 + (k % 3) * 0.06, 1.3 + Math.sin(k * 2.4) * 0.72 * Math.sqrt((k % 9) / 9), 0.24, 0.2, 0.24, [0.62, 0.78, 0.88], k); // the ice bucket
      S.sign(-2.4, 6.4, -7.3, 3.4, 4.4, 320, (g, W, H) => { g.fillStyle = "#e9ece9"; g.fillRect(0, 0, W, H); words(g, "KNOW YOUR WRIST", W / 2, 34, 34, "#1c3550", W * 0.9); g.lineCap = "round"; g.strokeStyle = "#b8c4c8"; g.lineWidth = 46; g.beginPath(); g.moveTo(W / 2, H * 0.96); g.lineTo(W / 2, H * 0.58); g.stroke(); g.lineWidth = 17; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(W * (0.42 + k * 0.04), H * 0.56); g.lineTo(W * (0.22 + k * 0.14), H * (k === 0 ? 0.42 : 0.24 - 0.03 * Math.sin(k))); g.stroke(); } g.fillStyle = "#c4362a"; g.beginPath(); g.arc(W / 2, H * 0.62, 20, 0, 7); g.fill(); });
      S.sign(-6.6, 6.2, -7.3, 3, 2.2, 256, (g, W, H) => { g.fillStyle = css(S.A); g.fillRect(0, 0, W, H); words(g, "TELL US EARLY.", W / 2, H * 0.36, 46, "#fff", W * 0.88); words(g, "WE CAN FIX EARLY.", W / 2, H * 0.68, 38, "#fff", W * 0.88); });
      for (const x of [-4, 3]) panelLight(S, x, 9.4, -1, 4.4, 1.6);
      return { col: [1.7, 1.76, 1.72], dir: [0.34, -0.84, -0.4], col2: [0.62, 0.74, 0.9], dir2: [-0.6, -0.3, 0.72], sky: [0.3, 0.33, 0.34], gnd: [0.13, 0.13, 0.13] };
    },
    diner(S, o) { // a window booth at one in the morning
      const red = [0.4, 0.03, 0.03]; room(S, 22, 9, -9, 13, [0.3, 0.22, 0.13], [0.05, 0.05, 0.055], [0.17, 0.14, 0.11]);
      for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) if ((i + j) % 2) S.box("matte", -10 + i * 2, 0.01, -8 + j * 2, 2, 0.02, 2, [0.34, 0.31, 0.27]);
      const booth = (z, dir) => { S.box("matte", -0.4, 1.2, z, 4.6, 0.7, 2, red); S.box("matte", -0.4, 0.42, z, 4.4, 0.85, 1.8, DARK); S.box("gloss", -0.4, 2.9, z - dir * 1.05, 4.6, 3, 0.5, red); for (let k = 0; k < 6; k++) S.box("matte", -2.3 + k * 0.76, 2.9, z - dir * 0.78, 0.05, 2.7, 0.06, shade(red, 0.4)); S.box("gloss", -0.4, 4.44, z - dir * 1.05, 4.7, 0.12, 0.56, STEEL); };
      const table = (z) => { S.box("gloss", -0.4, 2.62, z, 4.3, 0.16, 2.1, CREAM); S.box("gloss", -0.4, 2.62, z, 4.4, 0.1, 2.2, STEEL); S.post("gloss", -0.4, 0, z, 0.8, 0.8, 0.1, STEEL); S.post("gloss", -0.4, 0.1, z, 0.13, 0.13, 2.5, STEEL, 10); };
      booth(-0.3, 1); booth(4.7, -1); table(2.2); booth(-6.6, 1); booth(-3.1, -1); table(-4.9);
      const cup = (x, z) => { S.post("gloss", x, 2.7, z, 0.34, 0.3, 0.04, WHITE, 20); S.turned("gloss", x, 2.74, z, [[0.13, 0], [0.19, 0.34], [0.17, 0.34], [0.12, 0.28], [0.01, 0.28]], WHITE, 18); S.post("matte", x, 2.99, z, 0.16, 0.16, 0.02, [0.03, 0.012, 0.005], 16); };
      cup(1.15, 1.85); cup(-1.35, 2.7); S.post("gloss", -1.2, 2.7, 1.7, 0.46, 0.4, 0.04, WHITE, 24); S.turned("matte", -1.2, 2.74, 1.7, [[0.24, 0], [0.33, 0.15], [0.35, 0.17], [0.3, 0.19], [0.01, 0.15]], [0.55, 0.3, 0.1], 26); S.ball("gloss", -1.2, 2.84, 1.7, 0.27, [0.3, 0.02, 0.03], [1, 0.34, 1]); for (let k = 0; k < 3; k++) for (const ry of [0, PI / 2]) S.box("matte", -1.2 + (ry ? 0 : 0), 2.93, 1.7 + (ry ? 0 : (k - 1) * 0.16), 0.52, 0.03, 0.06, [0.6, 0.36, 0.14], ry); // coffee and pie
      S.box("matte", 0, 2.715, 1.95, 0.86, 0.03, 1.1, WHITE, 0.06); for (let k = 0; k < 7; k++) S.box("matte", 0.02, 2.735, 1.6 + k * 0.1, 0.6, 0.006, 0.02, [0.12, 0.12, 0.14], 0.06); S.box("matte", 0.1, 2.735, 2.4, 0.4, 0.006, 0.02, [0.5, 0.04, 0.03], 0.06); // the contract, and the line to sign on
      S.box("gloss", -2.1, 2.98, 2.2, 0.3, 0.56, 0.5, STEEL); S.turned("gloss", -1.95, 2.7, 2.95, [[0.13, 0], [0.15, 0.5], [0.05, 0.72]], red, 14);
      S.sign(-3.4, 5.7, 1.4, 17, 5, 1024, (g, W, H) => { nightView(g, W, H, false); g.fillStyle = "#0a0f1c"; g.fillRect(0, H * 0.72, W, H); for (let k = 0; k < 26; k++) { const x = (k * 173) % W; const q = g.createRadialGradient(x, H * 0.8, 1, x, H * 0.8, 26); q.addColorStop(0, k % 3 ? "rgba(255,190,110,.8)" : "rgba(255,70,60,.8)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x - 30, H * 0.8 - 30, 60, 60); } }, { glow: 1.1, ry: PI / 2 });
      S.box("matte", -3.45, 1.55, 1.4, 0.3, 3.1, 24, [0.24, 0.17, 0.1]); for (const z of [-6, -1.8, 2.4, 6.6]) S.box("gloss", -3.3, 5.7, z, 0.2, 5, 0.18, STEEL);
      S.sign(-3.18, 6.3, -1.2, 3.4, 1.7, 384, (g, W, H) => { g.clearRect(0, 0, W, H); g.lineWidth = 9; g.strokeStyle = "#ff5a4a"; g.strokeRect(12, 12, W - 24, H - 24); words(g, "OPEN", W / 2, H * 0.4, 88, "#ffd0a8", W * 0.8); words(g, "24 HOURS", W / 2, H * 0.74, 48, "#7fe0ff", W * 0.8); }, { glow: 2.6, cut: true, ry: PI / 2 });
      for (const z of [2.2, -4.9]) { S.post("matte", -0.4, 7, z, 0.03, 0.03, 2, DARK, 6); S.turned("gloss", -0.4, 6.5, z, [[0.85, 0], [0.3, 0.6], [0.1, 0.7]], red, 24); S.ball("glow", -0.4, 6.55, z, 0.24, [4, 3, 1.7]); S.lamps.push([[-0.4, 6.4, z], [1, 0.75, 0.42], 0.16, 3.4]); }
      S.box("gloss", 7.2, 1.8, -5.5, 1.6, 3.6, 9, STEEL); S.box("gloss", 7.2, 3.66, -5.5, 2.2, 0.14, 9.2, CREAM); for (let k = 0; k < 4; k++) { S.post("gloss", 5.2, 0, -8 + k * 2, 0.1, 0.1, 2.2, STEEL, 8); S.post("gloss", 5.2, 2.2, -8 + k * 2, 0.56, 0.56, 0.24, red, 20); }
      return { col: [1.75, 1.3, 0.8], dir: [-0.25, -0.9, -0.3], col2: [0.5, 0.62, 1.15], dir2: [0.9, -0.25, -0.1], sky: [0.2, 0.17, 0.15], gnd: [0.1, 0.07, 0.05] };
    },
    video(S, o) { // one wall of screens, and nobody else awake
      const wall = [0.045, 0.05, 0.065]; room(S, 18, 9.5, -6.5, 12, wall, [0.03, 0.032, 0.04], [0.03, 0.03, 0.035]);
      const still = (g, W, H, big) => { // a pitcher at the set, and the glove that gives it away
        const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#16301f"); q.addColorStop(0.55, "#2f6b34"); q.addColorStop(1, "#3f8a3e"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = "#0e1a2b"; g.fillRect(0, 0, W, H * 0.3); for (let k = 0; k < 220; k++) { g.fillStyle = ["#53627c", "#7b5a52", "#8c8a7a"][k % 3]; g.fillRect((k * 53) % W, (k * 29) % (H * 0.28), W / 130, W / 130); }
        g.fillStyle = "#b0713f"; g.beginPath(); g.ellipse(W * 0.46, H * 0.93, W * 0.34, H * 0.11, 0, 0, 7); g.fill();
        const x = W * 0.46, u = H / 100; g.fillStyle = "#d9dbdf"; g.beginPath(); g.roundRect?.(x - 9 * u, 33 * u, 18 * u, 27 * u, 4 * u); g.fill(); g.fillRect(x - 9 * u, 58 * u, 8 * u, 32 * u); g.fillRect(x + 1 * u, 58 * u, 8 * u, 32 * u); g.fillStyle = "#15171c"; g.fillRect(x - 10 * u, 87 * u, 10 * u, 5 * u); g.fillRect(x + 1 * u, 87 * u, 10 * u, 5 * u); g.fillRect(x - 9 * u, 57 * u, 18 * u, 2.4 * u);
        g.fillStyle = "#a96f49"; g.beginPath(); g.arc(x, 25 * u, 6.4 * u, 0, 7); g.fill(); g.fillStyle = "#7c1f24"; g.beginPath(); g.arc(x, 23 * u, 6.8 * u, PI, 0); g.fill(); g.fillRect(x - 8 * u, 22 * u, 16 * u, 2 * u); g.strokeStyle = "#7c1f24"; g.lineWidth = 6 * u; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 8 * u, 38 * u); g.lineTo(x - 11 * u, 49 * u); g.lineTo(x, 46 * u); g.moveTo(x + 8 * u, 38 * u); g.lineTo(x + 12 * u, 49 * u); g.lineTo(x + 3 * u, 46 * u); g.stroke();
        g.fillStyle = "#6b3a18"; g.beginPath(); g.ellipse(x + 1 * u, 44 * u, 8 * u, 6.4 * u, -0.4, 0, 7); g.fill();
        if (big) { g.strokeStyle = "#ffd257"; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(x + 1 * u, 44 * u, 13 * u, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + 12 * u, 38 * u); g.lineTo(x + 28 * u, 26 * u); g.stroke(); words(g, "GLOVE OPENS", x + 50 * u, 23 * u, 9 * u, "#ffd257"); }
      };
      const podium = (g, W, H) => { g.fillStyle = css(shade(S.A, 0.5)); g.fillRect(0, 0, W, H); for (let k = 0; k < 24; k++) { g.fillStyle = k % 2 ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.05)"; g.fillRect((k % 6) * W / 6 + 6, (k / 6 | 0) * H / 4 + 6, W / 6 - 12, H / 4 - 12); } const x = W / 2, u = H / 100; g.fillStyle = css(S.A); g.beginPath(); g.ellipse(x, 86 * u, 24 * u, 30 * u, 0, PI, 0); g.fill(); g.fillStyle = "#a96f49"; g.beginPath(); g.ellipse(x, 42 * u, 9.5 * u, 12 * u, 0, 0, 7); g.fill(); g.fillStyle = css(S.B); g.beginPath(); g.arc(x, 37 * u, 10 * u, PI, 0); g.fill(); g.fillRect(x - 12 * u, 36 * u, 24 * u, 3 * u); g.fillStyle = "#14161b"; g.fillRect(0, 78 * u, W, 22 * u); for (const d of [-9, -3, 4, 10]) { g.fillRect(x + d * u, 66 * u, 2 * u, 14 * u); g.beginPath(); g.arc(x + (d + 1) * u, 66 * u, 2.6 * u, 0, 7); g.fill(); } words(g, "“I WANT TO SAY IT FIRST.”", x, 89 * u, 9 * u, "#fff", W * 0.9); };
      S.sign(0, 5.9, -6.1, 8.6, 4.84, 1024, (g, W, H) => { if (o.tv) return podium(g, W, H); still(g, W, H, true); g.fillStyle = "rgba(4,6,12,.75)"; g.fillRect(0, H * 0.9, W, H * 0.1); g.fillStyle = "#fff"; g.fillRect(24, H * 0.925, 8, H * 0.05); g.fillRect(40, H * 0.925, 8, H * 0.05); g.fillStyle = "#59647c"; g.fillRect(74, H * 0.945, W * 0.7, 6); g.fillStyle = "#ffd257"; g.fillRect(74, H * 0.945, W * 0.31, 6); words(g, "0:06", W * 0.93, H * 0.95, 32, "#fff"); }, { glow: 1.7 });
      S.box("gloss", 0, 5.9, -6.3, 9, 5.2, 0.3, DARK);
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { S.box("gloss", s * 6.35, 4.6 + k * 2.6, -6.25, 3.3, 2.1, 0.25, DARK); S.sign(s * 6.35, 4.6 + k * 2.6, -6.1, 3.05, 1.86, 256, (g, W, H) => { if (k) still(g, W, H); else { g.fillStyle = "#0b1420"; g.fillRect(0, 0, W, H); for (let q = 0; q < 26; q++) { g.fillStyle = ["#ff6b57", "#6bb8ff", "#ffd257"][q % 3]; g.beginPath(); g.arc(W * (0.28 + 0.44 * (((q * 37) % 100) / 100)), H * (0.2 + 0.6 * (((q * 61) % 100) / 100)), 5, 0, 7); g.fill(); } g.strokeStyle = "#fff"; g.lineWidth = 3; g.strokeRect(W * 0.36, H * 0.25, W * 0.28, H * 0.52); } }, { glow: 1.1 }); }
      S.box("gloss", 0, 2.6, -3.9, 11, 0.16, 2.2, WALNUT); for (const x of [-5, 5]) S.box("matte", x, 1.3, -3.9, 0.3, 2.6, 2, DARK);
      S.box("matte", 0.1, 2.74, -3.5, 1.6, 0.1, 0.6, [0.05, 0.05, 0.06]); S.box("glow", 0.1, 2.8, -3.5, 1.4, 0.02, 0.44, [0.2, 0.3, 0.5]); S.turned("gloss", 1.9, 2.68, -3.7, [[0.17, 0], [0.2, 0.46], [0.17, 0.46]], S.A, 16); S.turned("gloss", 2.4, 2.68, -4, [[0.17, 0], [0.2, 0.46], [0.17, 0.46]], WHITE, 16); S.box("matte", -1.7, 2.74, -3.6, 1, 0.08, 1.3, CREAM, 0.2);
      if (!o.stand) { S.box("matte", 0, 1.55, 0, 2, 0.3, 1.9, DARK); S.post("gloss", 0, 0.2, 0, 0.1, 0.1, 1.3, STEEL, 8); for (let k = 0; k < 5; k++) S.box("gloss", Math.cos(k * 1.257) * 0.5, 0.16, Math.sin(k * 1.257) * 0.5, 1, 0.1, 0.14, STEEL, -k * 1.257); S.box("matte", 0, 2.75, 1.05, 1.7, 1.3, 0.22, DARK); }
      S.lamps.push([[0, 5.9, -5.8], [0.55, 0.75, 1], 0.1, 8]);
      return { col: [0.75, 0.98, 1.45], dir: [0.08, -0.28, 0.95], col2: [0.8, 0.5, 0.25], dir2: [-0.6, -0.5, -0.6], sky: [0.09, 0.105, 0.15], gnd: [0.04, 0.045, 0.06] };
    },
    dugout(S, o) { // the rail, the bench and, over the top of it, the whole lit field
      const con = [0.17, 0.175, 0.185], Z = o.over && o.act !== "charge" ? 7 : 0, W = 34; // Z: how far behind you the rail is once you're out there
      S.box("soft", 0, -0.1, 4 + Z, W, 0.2, 10, [0.07, 0.07, 0.075]); S.box("soft", 0, 3.9, 8 + Z, W, 7.8, 0.2, shade(S.A, 0.45)); S.box("soft", 0, 8.1, 3.4 + Z, W, 0.4, 9.6, con); S.box("matte", 0, 8.1, -1.45 + Z, W, 0.8, 0.2, S.A); S.box("matte", 0, 7.76, -1.47 + Z, W, 0.14, 0.2, S.B);
      S.box("matte", 0, 1.5, 6.6 + Z, 26, 0.24, 1.7, OAK); S.box("matte", 0, 0.7, 6.8 + Z, 25.6, 1.4, 1.2, DARK); S.box("matte", 0, 2.9, 7.5 + Z, 26, 1.7, 0.18, OAK);
      for (let k = 0; k < 9; k++) { S.ball("gloss", -9.6 + k * 2.4, 6, 7.5 + Z, 0.46, S.A, [1, 0.8, 1.05]); S.box("gloss", -9.6 + k * 2.4, 5.8, 7 + Z, 0.8, 0.06, 0.4, S.A); } S.box("matte", 0, 5.5, 7.6 + Z, 24, 0.12, 0.9, OAK); // helmets on the shelf
      for (let k = 0; k < 8; k++) S.post("gloss", 11.4 + k * 0.3, 0.2, 7 + Z - (k % 2) * 0.3, 0.07, 0.13, 2.8, k % 2 ? OAK : [0.34, 0.2, 0.09], 10); S.turned("gloss", -12, 1.6, 6.5 + Z, [[0.7, 0], [0.8, 1.6], [0.7, 1.7]], [0.75, 0.2, 0.04], 24);
      for (const y of [1.2, 2.35, 3.5]) S.box("matte", 0, y, -1.15 + Z, W, y > 3 ? 0.26 : 0.09, y > 3 ? 0.3 : 0.09, y > 3 ? S.A : STEEL); for (let x = -15; x <= 15; x += 5) if (x) S.post("gloss", x + (x > 0 ? 0.6 : -0.6), 0, -1.15 + Z, 0.08, 0.08, 3.5, STEEL, 8);
      S.box("soft", 0, -0.08, -9 + Z / 2, 60, 0.12, 15.4 + Z, [0.3, 0.155, 0.075]); S.box("soft", 0, -0.09, -46, 120, 0.12, 62, [0.05, 0.19, 0.045]); for (let k = 0; k < 6; k++) S.box("soft", 0, -0.075, -20 - k * 10, 120, 0.12, 5, [0.065, 0.23, 0.055]);
      S.box("soft", 0, -0.01, -14, 0.34, 0.02, 0.34, WHITE); S.box("matte", 0, 3.4, -76, 130, 7, 0.4, [0.02, 0.1, 0.05]); S.box("matte", 0, 7, -76, 130, 0.3, 0.6, [0.6, 0.45, 0.05]);
      S.sign(0, 22, -78, 132, 32, 2048, (g, w, H) => { let q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#070d20"); q.addColorStop(1, "#26365f"); g.fillStyle = q; g.fillRect(0, 0, w, H); for (let d = 0; d < 3; d++) { const y = H * (0.36 + d * 0.21); g.fillStyle = ["#1b2440", "#222c4b", "#2a3557"][d]; g.fillRect(0, y, w, H * 0.21); g.fillStyle = "rgba(255,236,190,.55)"; g.fillRect(0, y - 3, w, 4); for (let k = 0; k < 2400; k++) { g.fillStyle = ["#93a4c4", "#c8b69c", "#6d7fa8", "#b9554c", "#e6e2d6"][(k * 7 + d) % 5]; g.fillRect((k * 97.3) % w, y + 6 + ((k * 31.7) % (H * 0.19)), 4, 4); } }
        for (const x of [0.12, 0.36, 0.64, 0.88]) { const b = g.createRadialGradient(w * x, H * 0.14, 4, w * x, H * 0.14, 150); b.addColorStop(0, "rgba(255,252,238,1)"); b.addColorStop(0.2, "rgba(255,246,220,.6)"); b.addColorStop(1, "rgba(255,246,220,0)"); g.fillStyle = b; g.fillRect(w * x - 150, 0, 300, H * 0.6); } }, { glow: 1.15 });
      S.lamps.push([[-32, 34, -76], [1, 0.97, 0.9], 0.3, 14], [[32, 34, -76], [1, 0.97, 0.9], 0.3, 14]);
      return { col: [2.1, 2.05, 1.95], dir: [0.22, -0.52, 0.82], col2: [0.7, 0.75, 0.95], dir2: [-0.5, -0.4, -0.75], sky: [0.2, 0.215, 0.26], gnd: [0.12, 0.09, 0.07] };
    },
    hospital(S, o) { // a night on the fourth floor. On the other side of the glass: the nursery
      const wall = [0.36, 0.38, 0.36], dawn = !!o.dawn, glass = o.act === "glass"; room(S, 20, 9.5, glass ? -9.5 : -7, 13, wall, [0.17, 0.18, 0.18], [0.36, 0.36, 0.35]);
      if (glass) {
        S.box("matte", 0, 1.5, -1.5, 20, 3, 0.3, shade(wall, 0.8)); S.box("matte", 0, 8.5, -1.5, 20, 2, 0.3, shade(wall, 0.8)); for (const x of [-7.4, -3.7, 3.7, 7.4]) S.box("gloss", x, 5.2, -1.5, 0.22, 4.7, 0.34, WHITE); S.box("gloss", 0, 3.05, -1.5, 20, 0.16, 0.5, WHITE); S.box("gloss", 0, 7.5, -1.5, 20, 0.16, 0.5, WHITE);
        const crib = (x, z, k) => { S.box("gloss", x, 2.35, z, 1.7, 0.1, 2.7, STEEL); for (const a of [-0.75, 0.75]) for (const b of [-1.2, 1.2]) S.post("gloss", x + a, 0, z + b, 0.05, 0.05, 2.35, STEEL, 6); for (const s of [-1, 1]) { S.box("gloss", x + s * 0.8, 2.75, z, 0.04, 0.75, 2.6, [0.55, 0.66, 0.7]); S.box("gloss", x, 2.75, z + s * 1.3, 1.6, 0.75, 0.04, [0.55, 0.66, 0.7]); } S.box("matte", x, 2.6, z, 1.5, 0.36, 2.5, WHITE); S.ball("soft", x, 2.95, z - 0.15, 0.42, [[0.6, 0.72, 0.8], [0.78, 0.62, 0.62], [0.75, 0.7, 0.5]][k % 3], [1, 0.72, 1.9]); S.ball("matte", x, 3.02, z + 0.8, 0.24, [0.5, 0.3, 0.2]); S.ball("soft", x, 3.08, z + 0.88, 0.235, [[0.75, 0.75, 0.72], S.A][k === 1 ? 1 : 0]); };
        [-5.2, -2.6, 0, 2.6, 5.2].forEach((x, k) => crib(x, -3.7, k)); [-4.4, 4.4].forEach((x, k) => crib(x, -7.4, k + 1));
        S.box("soft", 0, 4.7, 13, 20, 9.6, 0.2, wall); S.sign(0, 6, 12.8, 9, 5, 512, (g, W, H) => nightView(g, W, H, dawn), { glow: 1.6, ry: PI });
      } else {
        S.box("matte", -4, 1.3, -1.7, 3.6, 0.5, 7, STEEL); S.box("matte", -4, 1.8, -1.7, 3.5, 0.6, 6.8, WHITE); S.box("gloss", -4, 2.7, -5.3, 3.8, 3.6, 0.25, OAK); S.box("soft", -4, 3, -4.6, 2.6, 1.7, 0.6, WHITE); S.box("soft", -4, 2.3, 0, 3.6, 0.6, 3.7, [0.42, 0.58, 0.64]); S.box("soft", -4, 2.52, -1.7, 3.62, 0.12, 0.6, WHITE); // the bed, a blanket over her knees
        const HAIR = [0.075, 0.032, 0.014]; S.ball("soft", -4, 4.75, -4.02, 0.44, HAIR, [1, 1.5, 0.5]); for (const s of [-1, 1]) S.ball("soft", -4 + s * 0.34, 4.55, -3.86, 0.17, HAIR, [1, 3, 1]); // her hair, down on the pillow
        S.box("matte", 0.4, 1.4, -5.6, 2, 2.8, 1.7, OAK); S.turned("gloss", 0.4, 2.8, -5.6, [[0.22, 0], [0.34, 0.5], [0.2, 0.85]], [0.5, 0.65, 0.75], 18); for (let k = 0; k < 7; k++) S.ball("matte", 0.4 + Math.cos(k * 0.9) * 0.42, 4 + (k % 3) * 0.24, -5.6 + Math.sin(k * 0.9) * 0.35, 0.26, [[0.75, 0.3, 0.3], [0.8, 0.65, 0.2], WHITE][k % 3]);
        S.sign(5, 5.5, -6.85, 6, 4.6, 512, (g, W, H) => nightView(g, W, H, dawn), { glow: 1 }); for (const x of [2, 5, 8]) S.box("matte", x, 5.5, -6.75, 0.16, 4.9, 0.2, WHITE);
        S.post("gloss", -6.7, 0, -4.4, 0.06, 0.06, 7, STEEL, 8); S.box("soft", -6.7, 6.4, -4.4, 0.6, 1, 0.2, [0.7, 0.78, 0.8]); S.box("gloss", -7.4, 5.4, -6.5, 1.8, 1.2, 0.4, DARK); S.sign(-7.4, 5.4, -6.27, 1.6, 1, 128, (g, W, H) => { g.fillStyle = "#04140d"; g.fillRect(0, 0, W, H); g.strokeStyle = "#5dff9a"; g.lineWidth = 3; g.beginPath(); for (let x = 0; x < W; x++) { const p = (x % 42) / 42; g.lineTo(x, H * 0.5 - (p > 0.4 && p < 0.5 ? 26 : p > 0.5 && p < 0.58 ? -14 : 0)); } g.stroke(); }, { glow: 1.6 });
        if (o.act === "cradle") { S.ball("soft", 0.02, 4.02, 0.98, 0.42, [0.78, 0.78, 0.74], [1.85, 0.86, 0.92]); S.ball("soft", -0.3, 4.12, 1.12, 0.3, [0.42, 0.58, 0.64], [1.6, 0.9, 0.9]); S.ball("matte", 0.66, 4.26, 1.08, 0.23, [0.55, 0.33, 0.23]); S.ball("soft", 0.8, 4.32, 0.98, 0.215, S.A); } // six pounds, two ounces, in a very small cap
      }
      S.lamps.push([[0.4, 4, -5.6], [1, 0.85, 0.6], 0.08, 4]); panelLight(S, glass ? 0 : 3, 9.4, glass ? -5 : -2, 4, 1.6);
      return dawn ? { col: [2, 1.5, 1], dir: [-0.4, -0.55, -0.7], col2: [0.95, 1.05, 1.15], dir2: [0.25, -0.5, 0.85], sky: [0.32, 0.33, 0.35], gnd: [0.16, 0.15, 0.14] } : { col: [1.6, 1.45, 1.2], dir: [0.35, -0.82, -0.44], col2: [0.62, 0.74, 0.95], dir2: [-0.6, -0.35, 0.7], sky: [0.28, 0.29, 0.3], gnd: [0.13, 0.13, 0.12] };
    },
    fitting(S, o) { // a hotel ballroom, two jerseys and a tailor with pins in their mouth
      const wall = [0.2, 0.15, 0.1]; room(S, 26, 12, -8, 14, wall, [0.16, 0.035, 0.04], [0.26, 0.21, 0.15]);
      for (let k = 0; k < 7; k++) { S.box("matte", -10.8 + k * 3.6, 6, -7.85, 0.5, 12, 0.3, shade(wall, 1.5)); S.box("gloss", -10.8 + k * 3.6, 9.2, -7.65, 0.62, 0.2, 0.36, BRASS); } S.box("gloss", 0, 3.4, -7.8, 26, 0.18, 0.2, BRASS);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) S.ball("matte", -11 + i * 2.75, -0.05, -6.5 + j * 2.8, 0.42, [0.4, 0.26, 0.07], [1, 0.16, 1]);
      const shirt = (x, body, ink, trim, word) => { for (const ry of [0, PI]) S.sign(x, 4.75, -4.4 + (ry ? -0.03 : 0.03), 2.5, 3, 384, (g, W, H) => {
        g.clearRect(0, 0, W, H); g.fillStyle = body; g.strokeStyle = trim; g.lineWidth = 9; g.beginPath(); g.moveTo(W * 0.36, H * 0.05); g.quadraticCurveTo(W * 0.5, H * 0.13, W * 0.64, H * 0.05); g.lineTo(W * 0.96, H * 0.2); g.lineTo(W * 0.87, H * 0.42); g.lineTo(W * 0.77, H * 0.36); g.lineTo(W * 0.78, H * 0.96); g.lineTo(W * 0.22, H * 0.96); g.lineTo(W * 0.23, H * 0.36); g.lineTo(W * 0.13, H * 0.42); g.lineTo(W * 0.04, H * 0.2); g.closePath(); g.fill();
        g.save(); g.clip(); for (let k = 0; k < 7; k++) { const q = g.createLinearGradient(W * (0.2 + k * 0.09), 0, W * (0.27 + k * 0.09), 0); q.addColorStop(0, "rgba(0,0,0,.2)"); q.addColorStop(1, "rgba(255,255,255,.06)"); g.fillStyle = q; g.fillRect(W * (0.2 + k * 0.09), H * 0.12, W * 0.09, H); } g.stroke(); g.restore();
        if (ry) words(g, o.num || "", W / 2, H * 0.52, 170, ink); else { words(g, word, W / 2, H * 0.34, 62, ink, W * 0.5); words(g, o.num || "", W * 0.6, H * 0.56, 88, ink); g.fillStyle = trim; g.fillRect(W * 0.495, H * 0.42, 4, H * 0.54); }
      }, { cut: true, ry }); S.box("gloss", x, 6.2, -4.4, 1.5, 0.08, 0.08, WALNUT); S.post("gloss", x, 6.2, -4.4, 0.03, 0.03, 0.4, BRASS, 6); };
      S.post("gloss", -3.7, 0, -4.4, 0.07, 0.07, 6.6, BRASS, 10); S.post("gloss", 3.7, 0, -4.4, 0.07, 0.07, 6.6, BRASS, 10); S.box("gloss", 0, 6.6, -4.4, 7.5, 0.1, 0.1, BRASS); for (const x of [-3.7, 3.7]) S.box("gloss", x, 0.06, -4.4, 0.16, 0.12, 1.8, BRASS); // a rolling rack
      shirt(-1.8, "#ece9e0", css(S.A), css(S.B), String(o.club || "").split(" ").pop().toUpperCase());
      const worn = o.act === "cap" || o.act === "wave"; if (!worn) shirt(1.8, "#a3121c", "#fff", "#f0cf83", "NATIONAL");
      else if (!o.medal) { S.sign(0, 4.72, 0.66, 1.05, 0.34, 384, (g, W, H) => { g.clearRect(0, 0, W, H); g.lineWidth = 12; g.strokeStyle = "#131c3c"; g.font = `800 96px ${kit.DISPLAY}`; g.textAlign = "center"; g.textBaseline = "middle"; g.strokeText("NATIONAL", W / 2, H / 2); words(g, "NATIONAL", W / 2, H / 2, 96, "#fff"); }, { cut: true }); }
      S.sign(0, 8.6, -7.6, 13, 2.2, 1024, (g, W, H) => { const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, "#131c3c"); q.addColorStop(0.5, "#a3121c"); q.addColorStop(1, "#131c3c"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.strokeStyle = "#f0cf83"; g.lineWidth = 8; g.strokeRect(10, 10, W - 20, H - 20); words(g, "NATIONAL TEAM · MARCH", W / 2, H / 2 + 4, 96, "#fff", W * 0.88); }, { glow: 0.95 });
      for (const x of [-7.5, 7.5]) { S.box("gloss", x, 4.4, -5.8, 3, 7, 0.25, BRASS, x > 0 ? -0.35 : 0.35); S.sign(x + (x > 0 ? -0.05 : 0.05), 4.4, -5.64, 2.7, 6.7, 128, (g, W, H) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, "#8c7a62"); q.addColorStop(0.45, "#4a3b2e"); q.addColorStop(0.55, "#a5937a"); q.addColorStop(1, "#33271f"); g.fillStyle = q; g.fillRect(0, 0, W, H); }, { ry: x > 0 ? -0.35 : 0.35 }); } // the mirrors
      S.box("soft", 0, 6, 14, 26, 12, 0.2, wall); for (let k = 0; k < 7; k++) S.box("matte", -10.8 + k * 3.6, 6, 13.8, 0.5, 12, 0.3, shade(wall, 1.5));
      S.box("matte", 0, 0.09, 0, 4.4, 0.18, 3.4, shade(WALNUT, 0.9));
      for (const x of [-6, 0, 6]) { S.post("gloss", x, 10.4, 1, 0.05, 0.05, 1.6, BRASS, 6); for (let k = 0; k < 8; k++) S.ball("glow", x + Math.cos(k * 0.785) * 0.95, 10.4, 1 + Math.sin(k * 0.785) * 0.95, 0.15, [3.6, 2.7, 1.5]); S.lamps.push([[x, 10.4, 1], [1, 0.8, 0.5], 0.14, 4]); }
      if (o.medal) { S.ball("gloss", 0, 4.05, 0.84, 0.25, GOLD, [1, 1, 0.2]); S.ball("gloss", 0, 4.05, 0.87, 0.17, shade(GOLD, 0.7), [1, 1, 0.2]); for (const s of [-1, 1]) for (let k = 0; k < 9; k += 0.25) S.box("matte", s * (0.03 + k * 0.042), 4.3 + k * 0.1, 0.78 - Math.max(0, k - 4) * 0.045, 0.085, 0.04, 0.03, NAVY); }
      return { col: [2, 1.6, 1.1], dir: [0.3, -0.84, -0.44], col2: [0.85, 0.75, 0.7], dir2: [-0.45, -0.35, 0.82], sky: [0.24, 0.2, 0.17], gnd: [0.15, 0.07, 0.06] };
    },
    batroom(S, o) { // a workbench, a vice, and two halves of a bat that aren't the right colour inside
      const wall = [0.15, 0.12, 0.09]; room(S, 18, 9, -6.5, 13, wall, [0.075, 0.07, 0.065], [0.1, 0.09, 0.08]);
      for (let row = 0; row < 2; row++) { S.box("matte", 0, 1.2 + row * 3.5, -6.1, 16.6, 0.22, 1, OAK); S.box("matte", 0, 3.7 + row * 3.5, -6.2, 16.6, 0.22, 0.8, OAK); for (let k = 0; k < 27; k++) { const c = [OAK, [0.4, 0.25, 0.11], [0.03, 0.03, 0.035], [0.3, 0.13, 0.05]][(k * 5 + row) % 4]; S.turned("gloss", -7.8 + k * 0.6, 1.32 + row * 3.5, -5.95, [[0.1, 0], [0.13, 0.1], [0.12, 1], [0.05, 1.9], [0.045, 2.7], [0.075, 2.76], [0.01, 2.8]], c, 12); } }
      S.box("matte", 0, 2.92, 1.75, 6.4, 0.22, 1.8, OAK); for (const x of [-2.9, 2.9]) for (const z of [1.1, 2.4]) S.box("matte", x, 1.4, z, 0.3, 2.8, 0.3, WALNUT); S.box("matte", 0, 0.8, 1.75, 5.8, 0.14, 1.5, WALNUT); S.box("matte", 0, 2.6, 2.5, 6.2, 0.44, 0.12, WALNUT);
      S.box("gloss", 2.4, 3.28, 1.8, 0.8, 0.5, 0.5, [0.05, 0.12, 0.2]); S.box("gloss", 2.4, 3.6, 2.05, 0.8, 0.3, 0.14, STEEL); S.post("gloss", 2.4, 3.3, 2.3, 0.05, 0.05, 0.5, STEEL, 8); // the vice
      const half = (x, z, a, big) => { const n = 34, c = [0.42, 0.26, 0.12]; for (let k = 0; k < n; k++) { const u = (k / n) * 1.5, R = big ? 0.125 : 0.125 - 0.075 * (k / n); S.ball("gloss", x + Math.cos(a) * u, 3.03 + R, z + Math.sin(a) * u, R, c); } S.ball("matte", x - Math.cos(a) * 0.12, 3.15, z - Math.sin(a) * 0.12, 0.092, [0.5, 0.2, 0.05]); for (let k = 0; k < 4; k++) S.box("matte", x - Math.cos(a) * 0.16, 3.1 + k * 0.04, z - Math.sin(a) * 0.16 + (k - 1.5) * 0.05, 0.3, 0.025, 0.03, [0.62, 0.44, 0.24], -a + 0.2 * (k - 1.5)); };
      half(0.32, 1.95, 0.12, true); half(-0.36, 1.95, PI - 0.16, false); for (let k = 0; k < 14; k++) S.ball("matte", (k * 0.37) % 1.1 - 0.5, 3.05, 1.6 + ((k * 0.29) % 0.7), 0.03 + (k % 3) * 0.012, [0.5, 0.2, 0.05]); // cork, all over the bench
      S.post("matte", 0, 7.2, 1.8, 0.03, 0.03, 1.8, DARK, 6); S.turned("gloss", 0, 6.7, 1.8, [[0.8, 0], [0.25, 0.55], [0.1, 0.6]], [0.03, 0.14, 0.08], 24); S.ball("glow", 0, 6.72, 1.8, 0.22, [5, 3.8, 2.1]); S.lamps.push([[0, 6.6, 1.8], [1, 0.8, 0.45], 0.22, 3.6]);
      S.box("matte", -7.4, 1, 3, 1.6, 2, 3, DARK); S.box("matte", 7.2, 0.9, 1, 1.8, 1.8, 1.8, [0.2, 0.13, 0.06]); if (o.extra === "star") { S.post("gloss", -3.4, 1.42, -0.3, 0.72, 0.72, 0.26, S.A, 20); S.post("gloss", -3.4, 0, -0.3, 0.12, 0.3, 1.42, STEEL, 12); }
      return { col: [2.1, 1.5, 0.85], dir: [0.12, -0.96, -0.22], col2: [0.42, 0.5, 0.72], dir2: [-0.5, -0.35, 0.8], sky: [0.15, 0.13, 0.12], gnd: [0.1, 0.075, 0.05] };
    },
  });

  // up on the table: the feet don't reach the floor
  const table = (t) => ({ ...sit(t, 2.42), lean: 0.12, footL: [0.55, 0.62, 1.62], footR: [-0.55, 0.62 + 0.05 * Math.sin(t * 1.6), 1.56], gHand: [0.95, 2.75, 0.35], tHand: [-0.95, 2.75, 0.35], kneeOut: 0.3 });
  const rail = (t, k = 0) => ({ ...stand(t, k), pelvis: [0.03 * Math.sin(t * 0.5 + k), 3.36, -0.12], lean: 0.34, gHand: [0.72, 3.78, 1.1], tHand: [-0.72, 3.78, 1.1], footL: [0.5, 0, 0.35], footR: [-0.5, 0, -0.45], nod: -0.02, brow: 0.5, squint: 0.3 });
  const mix = (a, b, k) => { const o = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[n] ?? 0, y = b[n] ?? 0; o[n] = Array.isArray(x || y) ? V.lerp(x || y, y || x, k) : x + (y - x) * k; } return o; };
  // over the rail in one go, slowed down: push off, legs across, land and keep going. Forward is +z; the rail is a foot in front
  const VAULT = [[0, (t) => rail(t)], [0.7, () => ({ ...rail(0), pelvis: [0, 2.95, 0], lean: 0.5, footL: [0.45, 0, 0.1], footR: [-0.45, 0, -0.5], brow: 0.7 })],
    [1.7, () => ({ ...stand(0), pelvis: [-0.25, 4.75, 0.75], lean: 0.75, tilt: 0.2, footL: [0.5, 3.75, 1.9], footR: [-0.7, 3.95, 1.5], gHand: [0.85, 3.8, 1.1], tHand: [-1.5, 5.3, 1.1], kneeOut: 0.4, brow: 0.8, nod: -0.25 })],
    [2.6, () => ({ ...stand(0), pelvis: [0, 2.9, 2.9], lean: 0.6, footL: [0.4, 0, 3.7], footR: [-0.45, 0.35, 1.7], gHand: [1.2, 3.1, 2.6], tHand: [-1, 3.6, 4], brow: 0.8, nod: -0.25 })],
    [3.5, (t) => ({ ...stand(t), pelvis: [0, 3.25, 4.6], lean: 0.28, footL: [0.55, 0, 4.1], footR: [-0.5, 0, 5.4], gHand: [1.25, 3.3, 5.2], tHand: [-1.2, 3.5, 5.5], brow: 0.8, squint: 0.4, nod: -0.1 })]];
  Object.assign(POSES, {
    table, rail,
    sore: (t) => ({ ...table(t), gHand: [0.32, 3.42, 1.42], tHand: [-0.62, 2.9, 0.75], nod: 0.24, brow: 0.7, squint: 0.35 + 0.5 * Math.max(0, Math.sin(t * 1.1)) ** 6 }), // holding the wrist out
    tend: (t, k = 0) => ({ ...stand(t, k), lean: 0.28, gHand: [0.2, 3.5 + 0.03 * Math.sin(t * 1.6), 1.42], tHand: [-0.22, 3.34, 1.46], nod: 0.34, brow: 0.2 }),
    talkTable: (t) => ({ ...sit(t, 1.72), lean: 0.16, gHand: [0.62, 2.84, 1.5], tHand: [-0.6, 2.84, 1.46], head: 0.08 * Math.sin(t * 0.6), nod: 0.06, brow: 0.3, smile: 0.1 }),
    pitch: (t, k = 0) => ({ ...sit(t, 1.72, k), lean: 0.22, gHand: [0.62, 2.84, 1.5], tHand: [-0.4 + 0.14 * Math.sin(t * 1.5), 3.05 + 0.1 * Math.sin(t * 2.2), 1.62], head: 0.1 * Math.sin(t * 0.7), smile: 0.7, brow: 0.3 }), // the sales talk
    read2: (t) => ({ ...sit(t, 1.72), lean: 0.3, gHand: [0.5, 2.86, 1.62], tHand: [-0.46, 2.86, 1.62], head: 0.07 * Math.sin(t * 1.2), nod: 0.42, brow: 0.45 }),
    write: (t) => ({ ...sit(t, 1.72), lean: 0.34, gHand: [0.55, 2.86, 1.6], tHand: [-0.14 + 0.1 * Math.sin(t * 2.6), 2.92 + 0.02 * Math.sin(t * 9), 1.72], nod: 0.46, brow: 0.3 }),
    smirk: (t) => ({ ...sit(t, 1.72), lean: -0.02, nod: -0.04, head: 0.06 * Math.sin(t * 0.5), smile: 0.65, squint: 0.35 }),
    point: (t) => { const k = sm(t / 0.9); return { ...stand(t), chestYaw: -0.25 * k, tHand: V.lerp([-0.94, 2.78, 0.26], [-0.75, 5.35 + 0.04 * Math.sin(t * 2), 1.75], k), nod: -0.12, smile: 0.25, brow: 0.3 }; },
    railSmile: (t) => ({ ...rail(t), brow: 0.1, smile: 0.6 }),
    charge: (t, k = 0) => { const u = Math.max(0, t - k * 0.35 - 0.3); let i = 0; while (i < VAULT.length - 2 && u > VAULT[i + 1][0]) i++; const [a, A] = VAULT[i], [b, B] = VAULT[i + 1]; return mix(A(t), B(t), sm((u - a) / (b - a))); },
    hold: (t) => ({ ...stand(t), pelvis: [0.05 * Math.sin(t * 1.7), 3.3, 0], lean: 0.1, footL: [0.85, 0, 0.3], footR: [-0.85, 0, -0.2], gHand: [1.72, 4.5 + 0.04 * Math.sin(t * 2.3), 0.35], tHand: [-1.72, 4.5 + 0.04 * Math.sin(t * 2.3 + 1), 0.35], head: 0.55 * Math.sin(t * 0.9), nod: 0, brow: 0.6, squint: 0.2 }), // a palm on each chest
    angry: (t, k = 0) => ({ ...stand(t, k), pelvis: [0.04 * Math.sin(t * 2.1 + k), 3.38, 0.05], lean: 0.24, gHand: [1.0, 3 + 0.12 * Math.sin(t * 2.4 + k), 0.62], tHand: [-0.98, 3.4 + 0.22 * Math.sin(t * 3.1 + k), 0.8], nod: -0.14, brow: -0.7, squint: 0.7 }),
    cradle: (t) => ({ ...stand(t), pelvis: [0, 3.5, 0], chestYaw: 0, gHand: [0.52, 3.72, 1.02], tHand: [-0.6, 3.74, 1.1], head: 0.18, nod: 0.44, smile: 0.35 + 0.35 * sm((t - 1) / 1.5), brow: 0.4 }),
    glass: (t) => ({ ...stand(t), lean: 0.1, tHand: V.lerp([-0.94, 2.78, 0.26], [-0.8, 5, 1.32], sm((t - 0.4) / 1.4)), nod: 0.16, smile: 0.5 * sm((t - 1.6) / 1.2), brow: 0.4 }),
    bed: (t, k = 0) => ({ ...sit(t, 2.2, k), pelvis: [0, 2.5, 0], lean: -0.18, footL: [0.4, 1.7, 3.3], footR: [-0.4, 1.7, 3.3], gHand: [0.6, 2.75, 1.15], tHand: [-0.6, 2.75, 1.15], smile: 0.8, nod: 0.05 }),
    bench: (t) => ({ ...stand(t), lean: 0.26, gHand: [0.78, 3.2, 1.35], tHand: [-0.8, 3.2, 1.35], nod: 0.44, brow: 0.5, squint: 0.15 }),
    meet: (t) => ({ ...stand(t), pelvis: [0, 3.15, 0.1], lean: 0.42, footL: [0.55, 0, 0.5], footR: [-0.5, 0, -0.5], gHand: [0.72, 2.75, 0.95], tHand: [-0.5, 3.1 + 0.05 * Math.sin(t * 1.7), 1.75], head: 0, nod: 0.3, smile: 0.7, brow: 0.35 }), // down to a child's height, a hand out
    lookUp: (t, k = 0) => ({ ...stand(t, k), nod: -0.3, smile: 0.7, brow: 0.6, tHand: V.lerp([-0.94, 2.78, 0.26], [-0.5, 4.3, 1.45], sm((t % 7 - 1) / 0.8)) }),
    talkUp: (t) => ({ ...stand(t), head: 0, gHand: [0.94, 2.78, 0.26], tHand: [-0.62 + 0.1 * Math.sin(t * 1.3), 3.7 + 0.08 * Math.sin(t * 2.1), 1.15], nod: 0.1, brow: 0.5 }),
    slump: (t, k = 0) => ({ ...sit(t, 1.72, k), lean: 0.55, gHand: [0.2, 2.5, 1.4], tHand: [-0.2, 2.5, 1.4], nod: 0.3, brow: 0.7 }),
  });

  CAMS.bus.aisle = [[2.9, 5.7, 8.7], [2.8, 5.4, 7.8], [2.5, 3.5, -0.6], 50, 1.75]; // you, and the seat across from you
  Object.assign(CAMS, {
    trainer: { wide: [[7, 5.6, 9.6], [5.6, 5.2, 8], [0.4, 3.5, -0.6], 40, 1.7], face: [[3.2, 5, 6.2], [2.6, 4.9, 5.4], [-0.35, 4.25, 0.4], 36, 1.6] },
    diner: { booth: [[8.4, 5, 4.4], [6.9, 4.7, 3.8], [-0.4, 3.5, 1.9], 42, 1.8], face: [[2.6, 4.9, 5.2], [2.2, 4.75, 4.6], [0, 3.9, 0.4], 36] },
    video: { back: [[3.6, 5.8, 7.8], [2.4, 5.4, 6.4], [0, 4.7, -4], 44], face: [[2.2, 4.3, -5.4], [1.7, 4.3, -4.7], [0, 4, 0], 32] },
    dugout: { wide: [[5.6, 5.4, 5.6], [4.4, 5.2, 5], [-0.6, 4.3, -6], 48], face: [[2.6, 4.7, -7.2], [2, 4.7, -6.2], [0, 4.45, 0], 32], leap: [[6.6, 4.2, -9.5], [5.4, 3.6, -9], [0, 3.7, -1.8], 44], kid: [[-6.4, 4, -5.8], [-5.2, 3.8, -5], [0.6, 3.5, -1.1], 38, 1.9], scrum: [[2.8, 4.9, -10.5], [1.6, 4.8, -9], [0, 4.2, 0], 38, 1.6] },
    hospital: { wide: [[2.6, 5.4, 9.2], [1, 5.1, 7.8], [-1.6, 3.9, -0.6], 40], window: [[2.8, 5.1, -8.8], [1.6, 4.9, -7.8], [0, 4.3, 0], 38] },
    fitting: { back: [[3.4, 5.8, 8.6], [1.8, 5.5, 7.2], [0, 4.7, -4], 42], face: [[0.5, 5, -8.2], [0.2, 4.9, -7], [0, 4.6, 0], 30], worn: [[2.6, 4.8, 8.4], [1.8, 4.8, 7], [0, 4.5, 0], 36] },
    batroom: { wide: [[-5.8, 5.8, 9.2], [-4.4, 5.4, 7.8], [0, 3.7, 0], 42], face: [[1.9, 5.3, 7.4], [1.5, 5.2, 6.6], [0, 4.35, 0.6], 36], two: [[2.4, 5.6, 9], [1.6, 5.3, 8], [-1.5, 3.8, 0], 42, 1.5] },
  });
  Object.assign(EXTRAS, {
    none: [],
    trainer: [{ at: [-1.9, 0, 2.05], yaw: 2.42, act: "tend", wear: "polo", k: 1 }],
    rep: [{ at: [-0.1, 0, 4.7], yaw: PI, act: "pitch", wear: "suit", k: 1 }],
    film: [{ at: [-3.6, 0, 1.6], yaw: PI - 0.3, act: "watch", k: 1 }, { at: [3.4, 0, 1.8], yaw: PI + 0.3, act: "watch", k: 3 }, { at: [5.8, 0, 0], yaw: PI + 0.5, act: "look", k: 2 }],
    bench: [{ at: [-3.6, 0, 0], yaw: PI, act: "rail", k: 1 }, { at: [-6.6, 0, 0], yaw: PI + 0.15, act: "rail", k: 3 }, { at: [6.4, 0, 0], yaw: PI - 0.15, act: "rail", k: 5 }],
    alone: [{ at: [-5.4, 0, 0], yaw: PI, act: "rail", k: 1 }],
    rush: [{ at: [-3.4, 0, 0], yaw: PI, act: "charge", k: 1, sync: 1 }, { at: [-6.6, 0, 0], yaw: PI, act: "charge", k: 2.6, sync: 1 }, { at: [-10, 0, 0], yaw: PI, act: "charge", k: 2, sync: 1 }],
    scrum: [{ at: [2.55, 0, 0.2], yaw: -PI / 2 - 0.3, act: "angry", k: 1 }, { at: [-2.55, 0, 0.2], yaw: PI / 2 + 0.3, act: "angry", wear: "away", k: 4 }],
    kid: [{ at: [1.55, 0, -2.5], yaw: -0.55, act: "lookUp", k: 1, size: 0.6, wear: "kid" }],
    sister: [{ at: [-4, 0, -3.3], yaw: 0.12, act: "bed", wear: "gown", k: 2 }],
    tailor: [{ at: [-3.9, 0, -2.2], yaw: 1.1, act: "look", wear: "suit", k: 2 }],
    star: [{ at: [-3.4, 0, -0.3], yaw: 1.2, act: "slump", k: 2 }],
    busUp: [{ at: [5.9, 0, 0.1], yaw: -0.5, act: "slump", k: 2 }],
  });
  Object.assign(NEXT, { trainer: "trainer", diner: "rep", dugout: "bench", hospital: "sister", fitting: "tailor" });
})(typeof self !== "undefined" ? self : globalThis);
