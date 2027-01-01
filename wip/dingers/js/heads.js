/* Dingers: heads, faces and headwear.
   A head is one sculpted skin. Every point starts as a direction out from the middle of the skull (x across, y up, z ahead),
   a skull and jaw are fitted to that direction, and the features (sockets, nose, lips, chin) are pushed in and pulled out of it.
   The face texture is painted in the same directions, so paint and sculpture always line up. The eyes themselves are drawn by
   the shader (engine.js, uSurf 3), which lets them blink, narrow and follow the ball. */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, FACE_TH = 1.6; // the texture covers the head out to this angle from straight ahead
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hump = (v, c, s) => Math.exp(-((v - c) * (v - c)) / (s * s));
  const curve = (xs, ys) => (x) => { // a smooth line through points
    let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h, 0, 1), m = (j) => (j <= 0 || j >= xs.length - 1 ? 0 : (ys[j + 1] - ys[j - 1]) / (xs[j + 1] - xs[j - 1])), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m(i + 1);
  };
  function normals(g) {
    const n = new Float32Array(g.p.length), P = g.p, at = new Map();
    for (let k = 0; k < g.i.length; k += 3) {
      const a = g.i[k] * 3, b = g.i[k + 1] * 3, c = g.i[k + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const v of [a, b, c]) { n[v] += x; n[v + 1] += y; n[v + 2] += z; }
    }
    // points that sit on top of each other (a seam, a pole) share one direction
    for (let v = 0; v < P.length; v += 3) { const key = `${Math.round(P[v] * 4e3)},${Math.round(P[v + 1] * 4e3)},${Math.round(P[v + 2] * 4e3)}`, o = at.get(key); if (o) { o[0] += n[v]; o[1] += n[v + 1]; o[2] += n[v + 2]; o.push(v); } else at.set(key, [n[v], n[v + 1], n[v + 2], v]); }
    for (const o of at.values()) { const l = Math.hypot(o[0], o[1], o[2]) || 1; for (let k = 3; k < o.length; k++) { n[o[k]] = o[0] / l; n[o[k] + 1] = o[1] / l; n[o[k] + 2] = o[2] / l; } }
    g.n = Array.from(n); return g;
  }
  // a grid of points: f(u, v) -> [x, y, z, shade or [r,g,b], tu, tv]; triangles face out when u runs to the left seen from outside
  function grid(NU, NV, f, flip) {
    const g = { p: [], n: [], u: [], c: [], i: [] }, W = NU + 1;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const q = f(i / NU, j / NV), c = q[3] == null ? 1 : q[3];
      g.p.push(q[0], q[1], q[2]); g.n.push(0, 0, 0); g.u.push(q[4] ?? i / NU, q[5] ?? j / NV); if (Array.isArray(c)) g.c.push(c[0], c[1], c[2]); else g.c.push(c, c, c);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * W + i, b = a + W; if (flip) g.i.push(a, b, a + 1, a + 1, b, b + 1); else g.i.push(a, a + 1, b, a + 1, b + 1, b); }
    return normals(g);
  }
  const join = (list) => { const o = { p: [], n: [], u: [], c: [], i: [] }; for (const g of list) { const at = o.p.length / 3; for (const k of ["p", "n", "u", "c"]) for (const v of g[k]) o[k].push(v); for (const v of g.i) o.i.push(v + at); } return o; };

  /* ---------- the skull ---------- */
  const Y = [-1, -0.9, -0.75, -0.58, -0.42, -0.2, 0.05, 0.3, 0.55, 0.8, 1];
  const wide = curve(Y, [0.2, 0.33, 0.515, 0.695, 0.805, 0.892, 0.955, 1, 1.03, 1.02, 0.95]);          // half width
  const ahead = curve(Y, [0.56, 0.87, 0.985, 0.965, 0.925, 0.89, 0.9, 0.98, 1.0, 0.99, 0.95]);        // the front of the face
  const behind = curve(Y, [0.02, 0.1, 0.34, 0.62, 0.8, 0.94, 1.02, 1.06, 1.08, 1.03, 0.95]);       // the back of the skull, tucked in over the neck
  function skull(x, y, z) {
    const c = Math.sqrt(Math.max(0, 1 - y * y)), l = c || 1e-6, a = clamp(x / l, -1, 1), b = clamp(z / l, -1, 1), r = Math.pow(c, 0.62);
    const px = Math.sign(a) * Math.pow(Math.abs(a), 0.92) * wide(y) * r, pz = Math.sign(b) * Math.pow(Math.abs(b), 0.94) * (b > 0 ? ahead(y) : behind(y)) * r;
    const jaw = 0.2 * sstep(0.7, -0.5, b) * sstep(-0.42, -0.8, y); // the jaw climbs from the chin to a corner below the ear
    return [px, jaw + (y < -0.62 ? -0.62 + (y + 0.62) * 0.92 : y > 0.6 ? 0.6 + (y - 0.6) * 0.72 : y), pz]; // everyone wears a cap: the crown stays under it
  }
  /* ---------- the features, in directions ---------- */
  const EYE = [0.37, 0.06], MOUTH = -0.43;
  function features(x, y, z, q, e) { // moves the skull point q
    const ax = Math.abs(x), sx = Math.sign(x), f = sstep(0.1, 0.55, z); if (!f) return null;
    const E = (a, sa, b, sb) => Math.exp(-((ax - a) * (ax - a)) / (sa * sa) - ((y - b) * (y - b)) / (sb * sb));
    let d = 0, out = 0, up = 0, shade = 1, tone = null;
    // brow, sockets and the ball of the eye behind its lids
    d += 0.05 * E(0.3, 0.26, 0.205, 0.06) + 0.012 * E(0, 0.1, 0.2, 0.07);
    d -= 0.096 * E(0.35, 0.17, 0.085, 0.085) + 0.04 * E(0.17, 0.07, 0.07, 0.07);
    d += 0.062 * E(EYE[0], 0.13, 0.05, 0.062);
    d -= 0.022 * E(0.4, 0.17, -0.045, 0.03);
    // nose: a ridge that starts between the eyes, a rounded tip and two wings
    const ridge = curve([-0.32, -0.27, -0.235, -0.195, -0.1, 0, 0.09, 0.17, 0.26], [0, 0.05, 0.2, 0.245, 0.175, 0.115, 0.068, 0.02, 0])(clamp(y, -0.32, 0.26)), wn = 0.075 + 0.045 * hump(y, -0.2, 0.09);
    d += ridge * Math.exp(-Math.pow(ax / wn, 2.4));
    d += 0.085 * E(0.128, 0.052, -0.228, 0.042) - 0.045 * E(0.07, 0.035, -0.285, 0.022);
    // cheekbones, the hollow under them, the fold beside the mouth
    d += (0.047 + .029 * (e.smile || 0)) * E(0.51, 0.19, -0.07, 0.13);
    shade -= .042 * E(.35,.16,-.02,.048);
    shade += .035 * E(.48,.15,-.10,.095); out += 0.028 * E(0.72, 0.2, -0.04, 0.12);
    d -= 0.03 * E(0.56, 0.15, -0.34, 0.13); out -= 0.022 * E(0.78, 0.18, -0.34, 0.16);
    d -= 0.02 * E(0.245, 0.03, -0.33, 0.08);
    // the mouth stands on a gentle rise; two lips with a groove between
    d += 0.045 * E(0, 0.27, -0.42, 0.13) - 0.02 * E(0, 0.03, -0.335, 0.035);
    const w = 0.205 + 0.035 * e.smile, lip = Math.max(0, 1 - Math.pow(ax / w, 2.4));
    d += 0.05 * lip * hump(y, -0.4, 0.026) + 0.062 * lip * hump(y, -0.468, 0.034) - 0.05 * Math.pow(lip, 0.4) * hump(y, MOUTH, 0.012);
    d -= 0.045 * E(0, 0.2, -0.56, 0.05); d += 0.085 * E(0, 0.2, -0.72, 0.11) - 0.012 * E(0, 0.025, -0.73, 0.06);
    // jaw corners
    out += 0.032 * hump(y, -0.5, 0.185) * sstep(0.45, 0.8, ax) - 0.034 * hump(y, -0.27, 0.15) * sstep(0.62, 0.9, ax) - 0.018 * hump(y, 0.16, 0.1) * sstep(0.6, 0.85, ax);
    shade -= 0.1 * hump(y, -0.3, 0.13) * hump(ax, 0.74, 0.2) - 0.045 * hump(y, -0.55, 0.06) * sstep(0.35, 0.7, ax);
    // Vary the cheek plane, jaw width and bridge below the cap. Keep lids,
    // hairline and mouth corners aligned to the painted features.
    if (e.profile) {
      const wide = e.profile===1 ? 1 : e.profile===2 ? -.85 : .45;
      out += wide*.049*E(.63,.31,-.47,.24);
      d += (e.profile===3 ? .042 : -.018*wide)*E(.02,.095,-.17,.14);
      d += .025*wide*E(.48,.21,-.11,.11);
      d += (e.profile===2 ? .04 : -.016)*E(.07,.24,-.71,.12);
      shade -= .025*E(.54,.23,-.22,.105);
    }
    // expression
    if (e.smile) { const k = e.smile * hump(ax, 0.235, 0.1) * hump(y, MOUTH, 0.085); up += 0.052 * k; out += 0.05 * k; d += e.smile * (0.044 * E(0.43, 0.17, -0.16, 0.115) - 0.02 * E(0.29, 0.04, -0.36, 0.09)); }
    if (e.open) {
      const lat = Math.sqrt(Math.max(0, 1 - Math.pow(ax / (w * 0.98), 2))), low = y < MOUTH;
      up += low ? -e.open * (0.055 * sstep(-1.05, -0.5, y) * sstep(1, 0.4, ax) + 0.035 * lat * hump(y, MOUTH, 0.12)) : 0.022 * e.open * lat * hump(y, MOUTH, 0.06);
      const hole = (1 - sstep(0.008, 0.015, Math.abs(y - MOUTH))) * sstep(0.12, 0.4, lat);
      d -= 0.2 * hole; if (hole > 0.3) tone = [0.09, 0.03, 0.03];
    }
    const cx = x / (Math.hypot(x, z) || 1), cz = z / (Math.hypot(x, z) || 1);
    q[2] += f * d * (0.55 + 0.45 * cz); q[0] += f * d * cx * 0.5 + sx * out; q[1] += f * up;
    shade -= 0.12 * E(0.07, 0.04, -0.275, 0.03) + 0.16 * lip * hump(y, MOUTH, 0.011) * (e.open ? 0 : 1);
    return tone || shade;
  }
  // rows and columns bunched up where the detail is
  const spread = (n, lo, hi, dens) => { const N = 2000, c = [0]; for (let i = 0; i < N; i++) c.push(c[i] + dens(lo + ((hi - lo) * (i + 0.5)) / N)); const out = []; let k = 0; for (let j = 0; j <= n; j++) { const want = (j / n) * c[N]; while (k < N && c[k + 1] < want) k++; out.push(lo + ((hi - lo) * Math.min(N, k + (want - c[k]) / ((c[k + 1] - c[k]) || 1))) / N); } out[0] = lo; out[n] = hi; return out; };
  function headGeo(rows = 132, cols = 104, expr) {
    const e = Object.assign({ smile: 0.14, open: 0 }, expr), fine = rows > 60;
    const T = spread(rows, -Math.PI / 2, Math.PI / 2, (t) => { const y = Math.sin(t); return 1 + (fine ? 2.4 * hump(y, -0.1, 0.42) + 7 * hump(y, MOUTH, 0.05) + 3 * hump(y, -0.24, 0.07) : 0.6 * hump(y, -0.1, 0.5)); });
    const F = spread(cols, -Math.PI, Math.PI, (a) => 1 + (fine ? 2.6 : 1.2) * hump(a, 0, 0.85));
    const g = grid(cols, rows, (u, v) => {
      const t = T[Math.round(v * rows)], a = F[Math.round(u * cols)], y = Math.sin(t), c = Math.cos(t), x = Math.sin(a) * c, z = Math.cos(a) * c;
      const q = skull(x, y, z), s = features(x, y, z, q, e), under = 1 - 0.36 * sstep(-0.6, -0.86, y) - 0.1 * sstep(-0.5, -0.7, y) * sstep(0.6, 0, z);
      const th = Math.acos(clamp(z, -1, 1)), d = Math.hypot(x, y), r = Math.min(th / FACE_TH, 1);
      return [q[0], q[1], q[2], Array.isArray(s) ? s : (s ?? 1) * under, 0.5 + (d > 1e-6 ? x / d : 0) * r * 0.5, 0.5 + (d > 1e-6 ? y / d : -1) * r * 0.5];
    });
    if (!e.open || !fine) return g;
    // teeth: a curved strip behind each lip. Their paint is the white corner of the face texture
    const teeth = (y0, y1, zz, c) => grid(24, 3, (u, v) => { const k = (u * 2 - 1) * 0.155, y = y0 + (y1 - y0) * v, gap = Math.abs(((u * 8) % 1) - 0.5) > 0.44 ? 0.72 : 1; return [k * 1.05, y + 0.05 * e.smile * (k / 0.2) ** 2, zz - 2.2 * k * k, c * gap * (0.86 - 0.5 * (Math.abs(k) / 0.155) ** 2) * (0.8 + 0.2 * v), 0.012, 0.988]; }); // in the shade of the lip, darker toward the corners
    return join([g, teeth(-0.45, -0.395, 0.9, 1), teeth(-0.52 - 0.03 * e.open, -0.482 - 0.03 * e.open, 0.87, 0.7)]);
  }

  /* ---------- hair, ears, neck ---------- */
  // forehead, above the ears, close in behind them, then down to the nape
  const hairLine = (z) => 0.17 + 0.45 * sstep(0.22, 0.62, z) - 0.4 * sstep(-0.03, -0.34, z) - 0.24 * sstep(-0.2, -0.7, z);
  function hairGeo() {
    return grid(64, 56, (u, v) => {
      const t = (v - 0.5) * Math.PI, a = u * TAU, y = Math.sin(t), c = Math.cos(t), x = Math.cos(a) * c, z = Math.sin(a) * c, q = skull(x, y, z);
      const up = y - hairLine(z), back = sstep(0.1, -0.5, z); // clipped to the skin at the edge, fuller toward the crown
      const d = lerp(0.03, 0.01 + 0.036 * sstep(0, 0.4, up) + 0.004 * Math.sin(x * 9 + y * 4) * Math.sin(y * 13 - x * 5) * sstep(0.12, 0.4, up), back), l = Math.hypot(...q) || 1;
      return [q[0] + (q[0] / l) * d, q[1] + (q[1] / l) * d * 0.6, q[2] + (q[2] / l) * d];
    }, true);
  }
  function hairMask() { // where the hair is, and its strands
    const W = 1024, H = 768, c = canvas(W, H), x = c.getContext("2d"), img = x.createImageData(W, H);
    const rnd = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const noise = (a, b, wrap) => { const i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, p = f * f * (3 - 2 * f), s = g * g * (3 - 2 * g), w = (k) => ((k % wrap) + wrap) % wrap;
      return lerp(lerp(rnd(w(i), j), rnd(w(i + 1), j), p), lerp(rnd(w(i), j + 1), rnd(w(i + 1), j + 1), p), s); };
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W, v = 1 - (py + 0.5) / H, t = -Math.PI / 2 + Math.PI * v, r = Math.cos(t), X = r * Math.cos(u * TAU), Y = Math.sin(t), Z = r * Math.sin(u * TAU);
      const back = sstep(0.05, -0.3, Z), lean = u + 0.02 * back * (v - 0.4) * Math.sin(v * 9 + u * 25); // the strands fall, but not dead straight
      const fine = noise(lean * 420, v * 46, 420), lock = noise(lean * 74, v * 13 + 40, 74), short = noise(u * 512, v * 190 + 90, 512);
      const burn = Math.abs(X) > 0.6 ? (0.185 + 0.05 * noise(u * 140, 3, 140)) * sstep(0.03, 0.12, Z) * (1 - sstep(0.15, 0.36, Z)) : 0; // sideburns, ahead of the ears
      const round = 0.07 * hump(Z, -0.04, 0.14) * sstep(0.5, 0.8, Math.abs(X));                      // cut round the ears
      const h = Y - (hairLine(Z) - burn + round) + 0.03 * back * (noise(u * 60, 7, 60) - 0.5), wide = lerp(0.05, 0.4, back); // behind, a barber's taper: thin at the edge, thick higher up
      const thick = sstep(-0.012, wide, h), a = clamp((lerp(1.25, 9, back) * thick - lerp(fine, short, 0.6 * back) * 0.8 - 0.02) * 4 + 0.5, 0, 1) * (h > -0.012 ? 1 : 0);
      const sh = (128 + 74 * fine + 54 * lock) * (0.78 + 0.22 * sstep(-0.3, 0.9, Y)), o = (py * W + px) * 4;
      img.data[o] = img.data[o + 1] = Math.min(255, sh); img.data[o + 2] = 255 * lerp(1, clamp(0.16 + 1.05 * thick + 0.5 * (0.5 - short) * (1 - thick), 0, 1), back); // blue: how much hair covers the skin (engine.js, uSurf 4)
      img.data[o + 3] = Math.round(a * 255);
    }
    x.putImageData(img, 0, 0); return c;
  }
  // one ear: x out from the head, y up, z ahead; a rolled rim, the ridge inside it, a bowl and a lobe
  function earGeo() {
    const rise = curve([0, 0.3, 0.5, 0.63, 0.78, 0.92, 1], [0.12, 0.16, 0.42, 0.6, 0.42, 0.7, 0.1]);
    return grid(30, 12, (u, v) => {
      const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), R = 1 - 0.2 * sstep(0, -1, sa) + 0.06 * Math.max(0, sa) * -ca, r = v, lobe = sstep(-0.45, -0.95, r * sa);
      const h = rise(r) * (1 - lobe) + 0.5 * lobe * (1 - r * r * 0.7), front = sstep(0.45, 1, r * ca);
      const y = sa * r * R, z = ca * r * R * (0.76 + 0.17 * sa) - 0.16 * y; // broad at the top, narrow at the lobe, leaning back
      const tragus = 0.5 * hump(r, 0.62, 0.2) * hump(ca, 1, 0.22) * hump(sa, -0.1, 0.3), helix = (1 - front) * hump(r, 0.9, 0.08);
      return [h * (1 - 0.93 * front) + tragus - 0.5 * z + 0.02 + 0.08 * helix, y, z, 1 - 0.5 * hump(r, 0.14, 0.3) * (1 - lobe) - 0.34 * hump(r, 0.76, 0.075) * (1 - lobe) * (1 - front) + 0.05 * helix];
    }, true);
  }
  // the neck, from under the collar to under the jaw: x across, y up (0 to 1), z ahead. Two cords run from behind the ears to the
  // notch of the collarbone, and the shoulders' muscle spreads it at the back
  function neckGeo() {
    return grid(40, 24, (u, v) => { // it runs on up inside the skull, so no turn of the head ever shows its end
      const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), y = v * 1.52 - 0.08, foot = 1 - sstep(0, 0.45, y);
      let r = 0.98 + 0.42 * foot * (0.45 + 0.55 * Math.abs(sa)) + 0.1 * foot * Math.max(0, -ca) + 0.05 * sstep(0.7, 1.05, y) - 0.5 * sstep(1.12, 1.46, y);
      // Let the throat recede under the chin and flare into the trapezius.
      r += .095*foot*(1-ca)*.5 - .085*hump(y,.7,.32)*Math.max(0,ca);
      const cord = 0.12 + 1.35 * clamp(y, 0, 1), aa = Math.abs(Math.atan2(sa, ca));
      r += 0.075 * hump(aa, cord, 0.2) * sstep(-0.05, 0.12, y) - 0.05 * hump(aa, 0, 0.16) * hump(y, 0.1, 0.16) + 0.04 * hump(aa, 0, 0.17) * hump(y, 0.5, 0.12);
      return [sa * r, y, ca * r * 0.96, 1 - 0.3 * sstep(0.62, 1, y) * Math.max(0, ca) - 0.16 * sstep(0.8, 1.1, y) - 0.27 * sstep(0.1, 0.9, y + 0.2 * Math.max(0, ca)) * sstep(-0.35, 0.25, ca) /* the jaw's own shadow, deep where they meet and gone by the collar */ - 0.12 * hump(aa, 0, 0.14) * hump(y, 0.08, 0.14)];
    });
  }

  /* ---------- caps and helmets ---------- */
  // a fitted cap: a tall front panel, a crown that slopes away behind, a rolled lower edge and a button on top
  function capGeo() {
    const shell = grid(60, 22, (u, v) => {
      const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a); // lathe order, so the six panels keep their places: ahead is +z
      const fr = sstep(-0.3, 0.95, sa), k = clamp((v - 0.12) / 0.88, 0, 1), t = k * Math.PI / 2, drop = 0.045 * sstep(0.2, -0.9, sa);
      const R = 0.408, r = R * Math.pow(Math.max(0, Math.cos(t)), 0.62 - 0.16 * fr), H = 0.335 + 0.035 * fr, y = H * Math.pow(Math.sin(t), 1.0 + 0.1 * fr);
      const seam = Math.pow(Math.abs(Math.cos(a * 3)), 60) * 0.004 * Math.cos(t), roll = v < 0.12 ? 1 - Math.pow(1 - v / 0.12, 2) * 0.045 : 1;
      return [ca * (r - seam) * roll, -0.03 - drop * (1 - k) + y - (v < 0.12 ? (1 - v / 0.12) * 0.012 : 0), sa * (r - seam) * roll, 1 - 0.12 * (1 - sstep(0, 0.12, v))];
    }, true);
    const button = grid(12, 5, (u, v) => { const a = u * TAU, t = v * Math.PI / 2; return [Math.cos(a) * 0.024 * Math.cos(t), 0.334 + 0.016 * Math.sin(t), Math.sin(a) * 0.024 * Math.cos(t), 0.9, 0.08]; }, true);
    return join([shell, button]);
  }
  // the letters on the front: a patch that lies on the crown it is sewn to. f(x, y) gives the surface at that spot
  function patch(f, w, y0, y1, lift) { return grid(16, 14, (u, v) => { const q = f((u * 2 - 1) * w, y0 + (y1 - y0) * v); return [q[0], q[1], q[2] + lift, 1, u, v]; }); }
  const capMark = () => patch((x, y) => { const t = Math.asin(Math.pow(clamp((y + 0.03) / 0.37, 0, 1), 1 / 1.1)), r = 0.408 * Math.pow(Math.cos(t), 0.46); return [x, y, Math.sqrt(Math.max(0, r * r - x * x))]; }, 0.2, 0.012, 0.272, 0.006);
  const helmetMark = () => patch((x, y) => { let v = 0; while (v < 1 && DOMEY(v) < y) v += 0.004; const r = DOME(v); return [x, y, Math.sqrt(Math.max(0, r * r - x * x))]; }, 0.2, -0.06, 0.18, 0.012);
  // a batting helmet: a smooth low shell with a raised ridge over the crown, a rolled rim and dark padding inside
  const DOME = curve([0, 0.2, 0.42, 0.62, 0.8, 0.92, 1], [0.492, 0.494, 0.468, 0.408, 0.3, 0.18, 0.001]), DOMEY = curve([0, 0.2, 0.42, 0.62, 0.8, 0.92, 1], [-0.12, 0, 0.115, 0.21, 0.275, 0.302, 0.308]);
  function helmetGeo() {
    const at = (u, v, inn) => { const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), r = DOME(v) * inn, back = sstep(0.1, -0.9, sa); return [ca * r, DOMEY(v) * (inn < 1 ? 0.96 : 1) - 0.06 * back * (1 - sstep(0, 0.5, v)) + 0.01 * hump(Math.abs(ca) * r, 0.1, 0.035) * sstep(0.3, 0.7, v), sa * r]; };
    const shell = grid(64, 30, (u, v) => at(u, v, 1), true), lining = grid(40, 10, (u, v) => { const q = at(u, v * 0.9, 0.93); q.push(0.1); return q; });
    const rim = grid(64, 6, (u, v) => { const o = at(u, 0, 1), n = at(u, 0, 0.93), k = v, b = Math.sin(k * Math.PI) * 0.014; return [o[0] + (n[0] - o[0]) * k, o[1] - b, o[2] + (n[2] - o[2]) * k, 0.55]; });
    return join([shell, lining, rim]);
  }
  // a bill in its own box: back edge at z=-0.5 under the crown, a rounded front, sides curved down, with stitched rows on top
  function billGeo() {
    const pt = (u, v, s) => {
      const e = Math.sin((u - 0.5) * Math.PI), x = e * 0.55, w = Math.min(0.999, Math.abs(x) * 0.55 / 0.322); // feet across the crown it grows out of
      const seat = (0.43 * Math.sqrt(1 - w * w) - 0.05 - 0.07 * e * e - 0.435) / 0.27, edge = 0.63 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(e), 2.4)), 0.55), corner = -1.02;
      const front = Math.max(seat + 0.03, corner + (edge / 0.63) * (0.63 - corner)), z = seat + (front - seat) * v;
      return [x, 0.42 * s * (1 - 0.55 * v * v) * (1 - 0.96 * Math.pow(Math.abs(e), 8)) - 8.5 * x * x - 1.3 * Math.max(0, z + 0.3), z];
    };
    const top = grid(36, 16, (u, v) => { const q = pt(u, v, 1), row = Math.abs(((v * 6.5) % 1) - 0.5); q.push(v > 0.2 && v < 0.96 && row < 0.06 ? 0.8 : 1, 0.5, 0.5); return q; }, true);
    const bottom = grid(36, 8, (u, v) => { const q = pt(u, v, -1); q.push(0.42, 0.5, 0.5); return q; });
    const edge = grid(36, 2, (u, v) => { const a = pt(u, 1, 1), b = pt(u, 1, -1); return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + 0.012 * Math.sin(v * Math.PI), 0.8, 0.5, 0.5]; }, true);
    return join([top, bottom, edge]);
  }

  /* ---------- paint ---------- */
  const srgb = (c) => Math.round(255 * Math.pow(clamp(c, 0, 1), 1 / 2.2));
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  // o: skin, hair, whiskers, eyeBlack, and v (0..n): which of a few brows and mouths this face has
  function paintFace(o) {
    const S = 1400, W = Math.round(0.7 * S), H = Math.round(0.94 * S), cv = canvas(W, H), x = cv.getContext("2d", { willReadFrequently: true });
    const sk = o.skin.map(srgb), v = o.v || 0, hair = (o.hair || [0.03, 0.02, 0.015]).map((c) => srgb(c * 0.55)), rnd = (() => { let s = 7 + v * 31; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const lum = o.skin[0] * 0.3 + o.skin[1] * 0.59 + o.skin[2] * 0.11, pale = sstep(0.1, 0.4, lum);
    x.setTransform(S / 1000, 0, 0, -S / 1000, W / 2, H / 2); x.fillStyle = `rgb(${sk})`; x.fillRect(-350, -470, 700, 940);
    const soft = (a, b, w, h, rgb, al) => { x.save(); x.translate(a, b); x.scale(w, h); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${al})`); g.addColorStop(0.55, `rgba(${rgb},${al * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.fill(); x.restore(); };
    const deep = sk.map((c, i) => Math.round(c * [0.66, 0.5, 0.45][i])), warm = [Math.min(255, sk[0] * 1.03 | 0), sk[1] * 0.74 | 0, sk[2] * 0.68 | 0], glow = sk.map((c) => Math.min(255, Math.round(c * 1.1 + 8)));
    // skin is never one colour: warmer over the cheeks, nose and ears, cooler round the jaw, lighter where it stretches over bone
    soft(0, 190, 260, 110, glow, 0.35); soft(0, -330, 230, 120, deep, 0.22);
    for (const s of [-1, 1]) {
      soft(s * 172, -72, 92, 74, warm, 0.36); soft(s * 180, -14, 66, 28, glow, 0.35); soft(s * 262, -190, 110, 190, deep, 0.24);
      soft(s * 116, 26, 78, 44, deep, 0.40);
      // A narrow lower lid and a soft transition toward the temples.
      soft(s*132,-29,57,11,glow,.16);
      soft(s*143,-43,46,9,deep,.09+.02*(v%3));
      soft(s*213,52,42,86,deep,.13);
      soft(s*94,82,68,13,glow,.12);
      soft(s*176,-127,49,57,deep,.10+.026*(v%4));
      soft(s*88,-187+(v%3)*4,14,9,deep,.23); soft(s * 112, -6, 60, 20, warm, 0.3); // round the eyes: dark enough to read as eyes from the outfield
      soft(s * 40, 24, 30, 44, deep, 0.26); soft(s * 78, -146, 14, 40, deep, 0.24);
    }
    soft(0, -88, 40, 34, warm, 0.34); soft(0, -126, 40, 14, deep, 0.4); soft(0, -244, 74, 20, deep, 0.3);
    for (let k = 0; k < 900; k++) { const a = (rnd() * 2 - 1) * 320, b = rnd() * 640 - 430; x.fillStyle = rnd() < 0.5 ? `rgba(${deep},.07)` : `rgba(${glow},.08)`; x.beginPath(); x.arc(a, b, 1.5 + rnd() * 3, 0, TAU); x.fill(); } // pores and small unevenness
    if (pale > 0.5 && v % 3 === 1) for (let k = 0; k < 90; k++) { const a = (rnd() * 2 - 1) * 190, b = -40 + (rnd() - 0.5) * 90; x.fillStyle = `rgba(${deep},.28)`; x.beginPath(); x.arc(a, b, 1.4 + rnd() * 1.6, 0, TAU); x.fill(); } // freckles
    // beard: single hairs, thick along the jaw and thinning up the cheek
    const hs = hair.join(",");
    const beard = (n, len, al, wid, where) => { for (let k = 0; k < n; k++) { const a = (rnd() * 2 - 1) * 318, b = -60 - rnd() * 390, p = where(a, b); if (rnd() > p) continue; x.strokeStyle = `rgba(${hs},${al * (0.6 + 0.4 * rnd())})`; x.lineWidth = wid; x.beginPath(); x.moveTo(a, b); x.lineTo(a + a * 0.02 + (rnd() - 0.5) * 3, b - len * (0.6 + 0.6 * rnd())); x.stroke(); } };
    const jaw = (a, b) => { const A = Math.abs(a), line = -118 - 95 * (1 - sstep(60, 270, A)); let p = sstep(line + 26, line - 34, b); const lip = Math.hypot(a / 78, (b + 192) / 40); p = Math.max(p, A < 96 && b < -128 && b > -178 ? 0.9 : 0); return lip < 1 && b < -166 ? 0 : p * (A < 26 && b < -214 && b > -240 ? 0.9 : 1); };
    if (o.whiskers === "stubble") { soft(0, -300, 230, 130, hs, 0.24 + 0.1 * pale); for (const s of [-1, 1]) soft(s * 215, -190, 120, 130, hs, 0.18); beard(9000, 6, 0.42, 1.6, jaw); }
    else if (o.whiskers === "horseshoe") { soft(0, -330, 250, 140, hs, 0.55); beard(26000, 13, 0.75, 2.3, jaw); }
    else if (o.whiskers) beard(12000, 9, 0.6, 2, jaw);
    // brows: hairs laid along an arch, each face its own
    const thick = [1, 1.18, 0.86, 1.06][v % 4], arch = [0, 5, -5, 9][v % 4];
    for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.lineCap = "round";
      const mid = (t) => [44 + t * 152, (t < 0.62 ? 70 + arch * 0.4 + (t / 0.62) * (26 + arch * 0.6) : 96 + arch - Math.pow((t - 0.62) / 0.38, 1.5) * 30)];
      x.strokeStyle = `rgba(${hs},.62)`; for (let k = 0; k < 24; k++) { const t = k / 23, m = mid(t), h = (13 - 9.5 * t) * thick; x.lineWidth = h; if (k) { const p = mid((k - 1) / 23); x.beginPath(); x.moveTo(...p); x.lineTo(...m); x.stroke(); } }
      for (let k = 0; k < 170; k++) { const t = rnd() ** 1.15, m = mid(t), h = (12 - 8 * t) * thick, off = (rnd() * 2 - 1) * h, dir = 1.15 - 1.25 * t; x.strokeStyle = `rgba(${hs},.8)`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(m[0], m[1] + off); x.lineTo(m[0] + Math.cos(dir) * 12, m[1] + off + Math.sin(dir) * 9); x.stroke(); }
      if (o.sticker != null) { // a stick-on strip with your number. This side of the face may be drawn mirrored, so the digits are turned back
        x.fillStyle = "rgb(18,17,20)"; x.beginPath(); x.roundRect(78, -62, 118, 46, 12); x.fill();
        x.save(); x.translate(137, -39); x.scale(o.flip ? -s : s, -1); x.font = "800 40px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f4f2ec"; x.fillText(String(o.sticker), 0, 2); x.restore();
      } else if (o.eyeBlack) { // grease, put on with a finger: solid in the middle, thinning out at every edge
        const smear = (k, al) => { x.fillStyle = `rgba(24,21,25,${al})`; x.beginPath(); x.moveTo(82 - 9 * k, -33 + 5 * k); x.quadraticCurveTo(130, -26 + 6 * k, 184 + 11 * k, -20 + 6 * k); x.quadraticCurveTo(190 + 11 * k, -33, 183 + 10 * k, -40 - 5 * k); x.quadraticCurveTo(130, -49 - 6 * k, 84 - 9 * k, -47 - 5 * k); x.quadraticCurveTo(77 - 10 * k, -40, 82 - 9 * k, -33 + 5 * k); x.fill(); };
        for (let k = 9; k >= 0; k--) smear(k / 9, 0.24);
        for (let k = 0; k < 130; k++) { const a = 72 + rnd() * 126, e = rnd() * 2 - 1; x.fillStyle = `rgba(${sk},${0.05 + 0.2 * Math.abs(e)})`; x.beginPath(); x.arc(a, -35 + (a - 130) * 0.05 + e * 13, 0.8 + rnd() * 1.5, 0, TAU); x.fill(); } // skin showing through
      }
      soft(23, -118, 13, 8, [38, 14, 12], 0.9); // nostril
      x.restore(); }
    // lips
    const L = [Math.min(255, sk[0] * 0.95 | 0), sk[1] * 0.7 | 0, sk[2] * 0.69 | 0], U = L.map((c) => c * 0.84 | 0), q = 66 + (v % 3) * 3;
    x.fillStyle = `rgba(${U},.62)`; x.fill(new Path2D(`M${-q} -189 Q-34 -168 -12 -166 Q0 -171 12 -166 Q34 -168 ${q} -189 Q0 -196 ${-q} -189Z`));
    x.fillStyle = `rgba(${L},.5)`; x.fill(new Path2D(`M${-q + 4} -190 Q0 -186 ${q - 4} -190 Q36 -222 0 -222 Q-36 -222 ${-q + 4} -190Z`));
    soft(-8, -204, 30, 8, [255, 220, 208], 0.26); x.strokeStyle = `rgba(${deep.map((c) => c * 0.55 | 0)},.73)`; x.lineWidth = 3.1; x.lineCap = "round"; x.beginPath(); x.moveTo(-q, -189); x.quadraticCurveTo(-20, -185, 0, -190); x.quadraticCurveTo(20, -185, q, -189); x.stroke();
    // wrap into the head's texture: straight ahead in the middle, out to FACE_TH at the edge; linear colour. The corners hold the teeth
    const src = x.getImageData(0, 0, W, H).data, T = 720, out = canvas(T, T), ox = out.getContext("2d"), img = ox.createImageData(T, T), d = img.data, lin = new Float32Array(256);
    for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2) * 255;
    for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
      const dx = ((px + 0.5) / T - 0.5) * 2, dy = (1 - (py + 0.5) / T - 0.5) * 2, r = Math.hypot(dx, dy), th = Math.min(r, 1) * FACE_TH, s0 = Math.sin(th) / (r || 1), o4 = (py * T + px) * 4;
      if (r > 1.3) { d[o4] = 190; d[o4 + 1] = 184; d[o4 + 2] = 168; d[o4 + 3] = 255; continue; }
      const cx = Math.round(W / 2 + dx * s0 * 0.32 * S), cy = Math.round(H / 2 - dy * s0 * 0.44 * S), w = 1 - sstep(1.2, 1.5, th);
      let R = sk[0], G = sk[1], B = sk[2];
      if (cx >= 0 && cy >= 0 && cx < W && cy < H && w > 0) { const si = (cy * W + cx) * 4; R += (src[si] - R) * w; G += (src[si + 1] - G) * w; B += (src[si + 2] - B) * w; }
      d[o4] = Math.min(255, lin[R | 0]); d[o4 + 1] = Math.min(255, lin[G | 0]); d[o4 + 2] = Math.min(255, lin[B | 0]); d[o4 + 3] = 255;
    }
    ox.putImageData(img, 0, 0); return out;
  }
  root.DingersHeads = { FACE_TH, headGeo, hairGeo, hairLine, earGeo, neckGeo, capGeo, helmetGeo, billGeo, capMark, helmetMark, hairMask, paintFace };
})(typeof self === "undefined" ? globalThis : self);
