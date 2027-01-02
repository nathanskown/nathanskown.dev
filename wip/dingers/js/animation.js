(function(root){
  "use strict";
  const {V}=root.DGL, D2R=Math.PI/180, TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
  function sm(t){t=clamp(t,0,1);return t*t*(3-2*t);}
  /* ---------- poses ---------- */
  function lerpPose(a, b, t) {
    if (typeof a === "number") return lerp(a, b, t);
    if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i], t));
    const o = {}; for (const k in a) o[k] = k in b ? lerpPose(a[k], b[k], t) : a[k];
    if (a.stride || b.stride) o.stride = lerp(a.stride || 0, b.stride || 0, t); // only a run has one
    for (const k of ["nod", "tuck", "kneel", "poleL", "poleR"]) if (o[k] == null && b[k] != null) o[k] = typeof b[k] === "number" ? b[k] * t : b[k]; // and not every pose says these
    for (const k of ["toeL", "toeR"]) if (o[k] == null && b[k] != null) o[k] = b[k]; // counted only as far as it is a stride
    return o;
  }
  // Monotone Hermite curves keep velocity through intermediate keys without
  // overshooting the planted foot, release point or contact position.
  function keyed(keys,t) {
    if(t<=keys[0][0]) return keys[0][1];
    for(let i=1;i<keys.length;i++) if(t<=keys[i][0]){
      const [lo,a]=keys[i-1], [hi,b]=keys[i], prev=keys[i-2], next=keys[i+1];
      const span=hi-lo, v=(t-lo)/span;
      const tangent=(x,y)=>x*y>0 ? 2*x*y/(x+y) : 0;
      function curve(x,y,p,n){
        if(Array.isArray(x)) return x.map((z,j)=>curve(z,y[j],p?.[j],n?.[j]));
        const d=(y-x)/span;
        const left=prev && p!=null ? tangent((x-p)/(lo-prev[0]),d) : 0;
        const right=next && n!=null ? tangent(d,(n-y)/(next[0]-hi)) : 0;
        return lerp(x,y,sm(v))+span*v*(1-v)*((1-v)*left-v*right);
      }
      const q={};
      for(const k in a) q[k]=k in b ? curve(a[k],b[k],prev?.[1][k],next?.[1][k]) : a[k];
      return q;
    }
    return keys[keys.length-1][1];
  }
  function ik(a, t, l1, l2, pole) {
    let d = V.sub(t, a), L = V.len(d); const max = (l1 + l2) * 0.999; if (L > max) { d = V.mul(d, max / L); L = max; t = V.add(a, d); }
    L = Math.max(L, 0.05);
    const dir = V.mul(d, 1 / L), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let pv = V.sub(pole, a); pv = V.sub(pv, V.mul(dir, V.dot(pv, dir))); const pl = V.len(pv);
    pv = pl > 1e-4 ? V.mul(pv, 1 / pl) : [0, -1, 0];
    return V.add(V.add(a, V.mul(dir, x)), V.mul(pv, h));
  }
  /* ---------- the body as it is drawn ----------
     One description of the shirt and hips, used both to draw them (world.js) and to keep the arms out of them, so what an
     arm avoids is exactly what you see. t runs from the belt to the neck, or from the waist to the seat. */
  const ease = (a, b, x) => sm((x - a) / (b - a)), hump = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
  function torsoShape(t) { // [front-to-back, side-to-side, how far forward its middle sits, squareness, shade]
    const dep = (0.32 + 0.07 * hump(t, 0.58, 0.22) - 0.097 * ease(0.86, 1, t)) * 1.14;
    const wid = (0.47 + 0.04 * ease(0.2, 0.55, t) + 0.13 * ease(0.5, 0.8, t) - 0.055 * ease(0.8, 0.93, t) - 0.345 * ease(0.9, 1, t)) * 1.21, tuck = 1 - 0.07 * Math.pow(1 - ease(0, 0.1, t), 2); // gathered in at the belt
    return [dep * (2 - tuck), wid * tuck, 0.03 * hump(t, 0.6, 0.15) - 0.02 * hump(t, 0.85, 0.1), 0, 2 + 0.45 * hump(t, 0.7, 0.12), 1 - 0.18 * hump(t, 0.78, 0.07)];
  }
  const SHIRT = Array.from({ length: 33 }, (_, i) => torsoShape(i / 32)), TWIST = Array.from({ length: 33 }, (_, i) => ease(0, 0.75, i / 32));
  const pillDepth = (a, d, dd, ra, rb, p) => { // how far a point is inside a rounded cone
    const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], h = clamp((x * d[0] + y * d[1] + z * d[2]) / dd, 0, 1);
    return ra + (rb - ra) * h - Math.hypot(x - d[0] * h, y - d[1] * h, z - d[2] * h);
  };
  const ovalDepth = (x, y, z, a, b, c) => { const X = x / a, Y = y / b, Z = z / c, r = Math.hypot(X, Y, Z); return r > 2.5 ? -1 : (1 - r) * r / Math.max(1e-6, Math.hypot(X / a, Y / b, Z / c)); };
  // depth(p, r): how deep a ball of radius r at p sits inside the torso, hips, head or legs (0 or less: clear of all of them)
  function solidBody(o) {
    const { u, l, f, hf, legs, head } = o, base = V.add(o.spine, V.mul(u, -0.02)), len = V.len(V.sub(o.neck, o.spine)) + 0.12;
    const pills = [];
    for (const [hip, knee, ank] of legs) for (const [a, b, ra, rb] of [[hip, knee, 0.31, 0.28], [knee, ank, 0.27, 0.15]]) { const d = V.sub(b, a); pills.push([a, d, Math.max(1e-6, V.dot(d, d)), ra, rb]); }
    const hipC = V.add(o.pel, [0, -0.06, 0]), hs = V.norm(V.cross([0, 1, 0], hf)), hx = head && head.at;
    return (p, r, seg) => {
      let deep = -1;
      const x = p[0] - base[0], y = p[1] - base[1], z = p[2] - base[2], t = (x * u[0] + y * u[1] + z * u[2]) / len;
      if (t > -0.03 && t < 1) {
        const k = Math.max(0, t) * 32, i = Math.min(31, k | 0), w = k - i, A = SHIRT[i], B = SHIRT[i + 1], tw = TWIST[i] + (TWIST[i + 1] - TWIST[i]) * w;
        // the shirt turns from the hips to the shoulders on the way up
        let nx = hf[0] + (f[0] - hf[0]) * tw, ny = hf[1] + (f[1] - hf[1]) * tw, nz = hf[2] + (f[2] - hf[2]) * tw; const nu = nx * u[0] + ny * u[1] + nz * u[2];
        nx -= nu * u[0]; ny -= nu * u[1]; nz -= nu * u[2]; const n = Math.hypot(nx, ny, nz) || 1; nx /= n; ny /= n; nz /= n;
        const a = lerp(A[0], B[0], w) * 1.02, b = lerp(A[1], B[1], w) * 1.02, F = x * nx + y * ny + z * nz - lerp(A[2], B[2], w);
        const S = x * (u[1] * nz - u[2] * ny) + y * (u[2] * nx - u[0] * nz) + z * (u[0] * ny - u[1] * nx), q = Math.hypot(F / a, S / b);
        if (q < 2.5) deep = (1 - q) * Math.max(q, 0.05) / Math.max(1e-6, Math.hypot(F / a / a, S / b / b)) + r;
      }
      if (seg !== "upper") {
        const px = p[0] - hipC[0], py = p[1] - hipC[1], pz = p[2] - hipC[2];
        deep = Math.max(deep, r + ovalDepth(px * hf[0] + pz * hf[2], py, px * hs[0] + pz * hs[2], 0.42, 0.5, 0.56));
        for (const c of pills) deep = Math.max(deep, r + pillDepth(c[0], c[1], c[2], c[3], c[4], p));
      }
      if (hx) {
        const px = p[0] - hx[0], py = p[1] - hx[1], pz = p[2] - hx[2], X = px * head.X[0] + py * head.X[1] + pz * head.X[2], Y = px * head.Y[0] + py * head.Y[1] + pz * head.Y[2], Z = px * head.Z[0] + py * head.Z[1] + pz * head.Z[2];
        deep = Math.max(deep, r + ovalDepth(X, Y, Z, 0.33, 0.5, 0.45)); // the face
        if (Y > 0.12) deep = Math.max(deep, r + ovalDepth(X, Y - (head.hat ? 0.3 : 0.215), Z, head.hat ? 0.42 : 0.37, head.hat ? 0.51 : 0.41, head.hat ? 0.53 : 0.48)); // the cap or helmet
      }
      return deep;
    };
  }
  // the thickness of a drawn arm: the loose sleeve to two thirds of the way down, then the arm itself
  const ARM_UP = [[0.48, 0.225], [0.62, 0.225], [0.74, 0.2], [0.88, 0.16], [1, 0.155]], ARM_LO = [[0.14, 0.15], [0.32, 0.15], [0.52, 0.135], [0.72, 0.12], [0.88, 0.11]];
  function armDepth(sh, el, hd, depth) { // the sum of how far the arm sinks in, and the worst of it
    let sum = 0, worst = 0;
    for (const [t, r] of ARM_UP) { const d = depth(V.lerp(sh, el, t), r, "upper") - 0.02; if (d > 0) { sum += d; if (d > worst) worst = d; } }
    for (const [t, r] of ARM_LO) { const d = depth(V.lerp(el, hd, t), r, "fore"); if (d > 0) { sum += d; if (d > worst) worst = d; } }
    return [sum, worst];
  }
  // The elbow can sit anywhere on a circle around the shoulder-to-hand line. Take the spot nearest where the pose wants it (and
  // near where it was a frame ago) that keeps the whole drawn arm out of the whole drawn body.
  function armIK(sh, hd, pole, depth, was) {
    const base = ik(sh, hd, 1.02, 0.98, pole);
    let d = V.sub(hd, sh); const L = V.len(d); if (L < 0.05) return base;
    d = V.mul(d, 1 / L);
    const c = V.add(sh, V.mul(d, V.dot(V.sub(base, sh), d))), rv = V.sub(base, c), h = V.len(rv);
    if (h < 0.02 || !depth) return base;
    const e1 = V.mul(rv, 1 / h), e2 = V.cross(d, e1), at = (a) => V.add(c, V.add(V.mul(e1, Math.cos(a) * h), V.mul(e2, Math.sin(a) * h)));
    if (armDepth(sh, base, hd, depth)[0] === 0) return base;
    let old = null; if (was) { const x = V.dot(was, e1), y = V.dot(was, e2); if (Math.hypot(x, y) > 0.3) old = Math.atan2(y, x); }
    // a light brush against the ribs is left for the shoulder to give way to (world.js); an elbow only swings wide for a real one
    const cost = (a) => { const s = armDepth(sh, at(a), hd, depth); return s[0] * 5 + s[1] * 6 + Math.max(0, s[1] - 0.07) * 60 + (1 - Math.cos(a)) + (old == null ? 0 : 0.9 * (1 - Math.cos(a - old))); };
    let best = 0, bs = cost(0);
    for (let i = 1; i < 24; i++) { const a = (i / 24) * TAU, s = cost(a); if (s < bs) { bs = s; best = a; } }
    for (let w = TAU / 48; w > 0.02; w /= 2) for (const a of [best - w, best + w]) { const s = cost(a); if (s < bs) { bs = s; best = a; } } // then home in
    return at(best);
  }
  // a resting hand sits on the body, never in it: slide it out to the nearest clear spot
  function clearHand(p, depth, r) {
    for (let i = 0; i < 6; i++) {
      const d = depth(p, r, "hand"); if (d <= 0.004) return p;
      const e = 0.02, g = [0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return depth(b, r, "hand") - depth(a, r, "hand"); }), n = Math.hypot(...g);
      if (n < 1e-6) return p; p = V.add(p, V.mul(g, Math.min(d, 0.4) / n));
    }
    return p;
  }
  const CONTACT = 0.42, SWEET = 2.33; // how far into the swing the bat meets the ball, and how far up the bat (ft from the hands)
  const batDir = (az, el) => [Math.sin(az * D2R) * Math.cos(el * D2R), Math.sin(el * D2R), Math.cos(az * D2R) * Math.cos(el * D2R)];

  // batter (right-handed, local: +z = facing the plate, +x = toward the pitcher)
  // The spine leans the way the body really does: over the plate (toZ) and back from the pitcher (toX below 0), whichever way
  // the chest has turned. As the chest opens, a lean over the plate becomes the side bend that drops the back shoulder.
  const spineTo = (yaw, toZ, toX) => ({ chestYaw: yaw, lean: toZ * Math.cos(yaw) + toX * Math.sin(yaw), tilt: toX * Math.cos(yaw) - toZ * Math.sin(yaw) });
  // poleL and poleR: which way each elbow points, in the chest's own directions (across, up the spine, forward)
  const STRIDE = 0.74; // how far the front foot goes, on top of the stance
  const B_STANCE = { pelvis: [-0.1, 3.12, -0.24], hipYaw: 0, ...spineTo(-0.2, 0.3, 0), footL: [1.0, 0, 0.05], footR: [-1.15, 0, -0.05], fyL: 0.35, fyR: 0.1,
    hand: [-1.02, 4.6, 0.66], az: -122, el: 60, head: 1.5, nod: 0, firm: 0, kneeOut: 0.42, poleL: [0.1, -1.1, 0.7], poleR: [-1, -0.55, -0.7] };
  // where the knob is when the bat meets a ball at this spot, and how far the barrel hangs below the hands to reach it
  function gripFor(ball) {
    const y = 3.27 + (ball[1] - 2.5) * 0.55, el = Math.asin(clamp((ball[1] - y) / SWEET, -0.6, 0.3)) / D2R;
    return { el, hand: V.sub(ball, V.mul(batDir(0, el), SWEET)) };
  }
  function batterPose(load, sw, pz, slot=0, ball=null) {
    const L = Object.assign({}, B_STANCE);
    const ld = sm(load), lift = Math.sin(sm((load - 0.15) / 0.7) * Math.PI);
    // hands off the back shoulder, a little in front; the load takes them back and turns the front shoulder in. The eyes stay on the pitcher
    Object.assign(L, spineTo(-0.2 - 0.2 * ld, 0.3, -0.02 * ld));
    L.hand = [-1.02 - 0.22 * ld, 4.6 + 0.02 * ld, 0.66 - 0.06 * ld]; L.hipYaw = -0.13 * ld; L.az = -122 - 6 * ld; L.head = 1.5 + 0.2 * ld;
    L.footL = [1.0 - 0.18 * lift + STRIDE * ld, 0.5 * lift, 0.05]; L.pelvis = [-0.1 - 0.14 * lift - 0.05 * ld, 3.12 - 0.03 * ld, -0.24];
    // Nine setups converge on the same loaded pose before contact.
    const variation=[0,-1,1,.45,-.65,.8,-.35,.2,-.85][slot%9] || 0;
    const stance=variation*(1-ld)*(sw==null?1:1-sm(sw/.23));
    L.hand[1]+=.18*stance;
    L.az+=9*stance;
    L.lean-=.052*stance;
    L.pelvis[1]+=.068*stance;
    L.footL[2]+=.16*stance;
    L.hand[0]-=.10*stance;
    L.hipYaw+=.055*stance;
    L.chestYaw+=.075*stance;
    L.head-=.075*stance;
    // Wide crouch, upright closed setup, or an open front toe.
    const setup=(1-ld)*(sw==null?1:1-sm(sw/.23));
    const open=[0,1,-1][slot%3] || 0;
    L.footL[0]+=.115*setup*open;
    L.fyL=(L.fyL||0)+.16*setup*open;
    L.pelvis[1]-=.07*setup*Math.max(0,open);
    L.hand[2]+=.075*setup*open;
    if (sw == null) return L;
    const u = clamp(sw, 0, 1);
    // Contact is out in front of the lead hip. The body sets itself around the hands: the same arms' length from an inside
    // pitch as an outside one, so neither arm is stretched or jammed.
    const g = gripFor(ball || [0.8, clamp(pz, 1.6, 3.4), 3.2]), G = g.hand, z = G[2] - 1, y = G[1] - 3.27, over = 0.34 + 0.12 * clamp(z, -0.7, 0.7) - 0.22 * clamp(y, -0.6, 0.5);
    const hipsAt = (x, h, k) => [x, h + 0.3 * k * clamp(y, -0.6, 0.4), -0.24 + k * (0.1 + z * 0.86)];
    const planted = {...L, footL:[1+STRIDE,0,.05], fyL:.75, kneeOut:.3};
    const keys = [
      [0,L],
      // the front heel lands and the hips go first; the hands have hardly moved
      [.18,{...planted,...spineTo(-.2,.32,-.03),pelvis:hipsAt(-.12,3.06,.2),hipYaw:.42,
        footR:[-1.13,.05,-.04],fyR:.5,hand:[-1.02,4.38,.92+z*.08],az:-114,el:44,head:1.3,nod:.08,poleL:[.1,-1.1,.7],poleR:[-.9,-.95,-.4]}],
      // the back elbow drops into the slot and the knob leads, hands inside the ball
      [.31,{...planted,...spineTo(.42,lerp(.34,over,.6),-.07),pelvis:hipsAt(-.08,3.05,.62),hipYaw:.95,
        firm:.35,footR:[-1.06,.13,.01],fyR:.95,hand:[-.18,lerp(4,G[1],.42),1.1+z*.55],az:-72,el:lerp(8,g.el,.5),head:.36,nod:.2,poleL:[.15,-1,.6],poleR:[-.35,-1.3,0]}],
      // contact: front leg braced and all but straight (firm: see PP.pose), belt to the pitcher, front arm long, back elbow still bent by the ribs, eyes on the ball
      [CONTACT,{...planted,...spineTo(.92,over+.08,.02),pelvis:hipsAt(-.05,3.08,1),hipYaw:1.24,
        firm:1,footR:[-1,.2,.05],fyR:1.2,hand:G,az:0,el:g.el,head:-.36,nod:.3,poleL:[.2,-1.1,.35],poleR:[-.4,-1.3,.1]}],
      // both arms long, driving through toward the pitcher
      [.53,{...planted,...spineTo(1.36,lerp(.3,over+.08,.5),.01),pelvis:hipsAt(0,3.12,.8),hipYaw:1.42,
        firm:1,footR:[-.98,.24,.08],fyR:1.36,hand:[1.5,lerp(3.95,G[1],.35),.76+z*.5],az:62,el:lerp(0,g.el,.35),head:-.7,nod:.22,poleL:[.4,-1.1,.2],poleR:[-.3,-1.2,.1]}],
      // the wrists have rolled over; the bat comes round and up
      [.7,{...planted,...spineTo(1.78,.2,-.1),pelvis:hipsAt(.03,3.15,.45),hipYaw:1.5,
        firm:.9,footR:[-.95,.26,.1],fyR:1.45,hand:[1.36,4.62,-.34],az:128,el:14,head:-.75,nod:.08,poleL:[.7,-.9,.3],poleR:[-.2,-1.1,.5]}],
      // a tall, balanced finish: hands over the front shoulder, clear of the face, the bat wrapped behind
      [1,{...planted,...spineTo(2.2,.1,-.09),pelvis:hipsAt(.05,3.2,.2),hipYaw:1.55,
        firm:.7,footR:[-.91,.28,.12],fyR:1.52,hand:[.62,5.12,-1.02],az:214,el:22,head:-.82,nod:-.02,poleL:[1,-.7,.2],poleR:[-.1,-1,.8]}],
    ];
    return keyed(keys,u);
  }
  // pitcher (right-handed, local: +z = toward home, +x = glove side)
  // Checked against high-speed film and the six-view phase drawings in the sports-medicine literature: knee to the belt over a
  // tall back leg; the hands part as the hips drift; the front foot lands with the throwing arm up at shoulder height; the hips
  // open while the chest stays shut; the forearm lays back as the chest comes round; release out in front over a firm front leg.
  const PK = [
    [0, { pelvis: [0, 3.36, 0], hipYaw: 0, chestYaw: 0, lean: 0.08, tilt: 0, footL: [0.42, 0, -0.05], footR: [-0.42, 0, 0], fyL: 0.1, fyR: -0.1, gHand: [0.17, 3.98, 1.08], tHand: [-0.1, 3.98, 0.74], head: 0, nod: 0, kneeOut: 0.3, poleL: [0.9, -1.2, -0.1], poleR: [-0.9, -1.2, -0.1] }],
    [0.18, { pelvis: [-0.04, 3.36, 0], hipYaw: -0.4, chestYaw: -0.4, lean: 0.06, tilt: 0, footL: [0.22, 0.12, 0.2], footR: [-0.4, 0, -0.08], fyL: -0.5, fyR: -1.3, gHand: [-0.25, 4.02, 1.14], tHand: [-0.3, 4.03, 0.68], head: 0.4, nod: 0, kneeOut: 0.3, poleL: [0.9, -1.2, -0.1], poleR: [-0.9, -1.2, -0.1] }],
    [0.48, { pelvis: [-0.12, 3.44, -0.08], hipYaw: -1.42, chestYaw: -1.5, lean: 0.04, tilt: -0.03, footL: [-1.12, 1.86, 0.38], footR: [-0.35, 0, -0.1], fyL: -1.3, fyR: -1.5, gHand: [-1.2, 4.08, 0.2], tHand: [-0.84, 4.08, -0.08], head: 1.42, nod: 0, kneeOut: 0.2, poleL: [0.9, -1.2, -0.1], poleR: [-0.9, -1.2, -0.1] }],
    [0.61, { pelvis: [-0.12, 3.22, 0.42], hipYaw: -1.42, chestYaw: -1.52, lean: 0.06, tilt: -0.05, footL: [-0.62, 0.92, 1.5], footR: [-0.38, 0, -0.08], fyL: -1.25, fyR: -1.5, gHand: [-1.0, 3.86, 1.14], tHand: [-0.82, 3.44, -0.08], head: 1.45, nod: 0, kneeOut: 0.25, poleL: [0.8, -1.1, 0.1], poleR: [-0.9, -1, -0.2] }],
    [0.72, { pelvis: [-0.06, 3.0, 1.45], hipYaw: -1.2, chestYaw: -1.46, lean: 0.05, tilt: -0.04, footL: [0.05, 0.36, 3.75], footR: [-0.42, 0, 0], fyL: -0.8, fyR: -1.48, gHand: [-0.4, 4.2, 3.12], tHand: [-0.7, 3.5, -0.62], head: 1.4, nod: 0, kneeOut: 0.35, poleL: [0.6, -1, -0.3], poleR: [-1, 0.2, -0.8] }],
    [0.82, { pelvis: [0, 2.86, 2.42], hipYaw: -0.62, chestYaw: -1.28, lean: 0.04, tilt: -0.02, footL: [0.3, 0, 5.1], footR: [-0.45, 0.02, 0.12], fyL: -0.12, fyR: -1.35, gHand: [0.5, 4.16, 3.9], tHand: [-0.98, 5.3, 0.58], head: 1.22, nod: 0, kneeOut: 0.35, poleL: [0.8, -1.1, 0.2], poleR: [-1.6, 0.1, -0.3] }],
    [0.905, { pelvis: [-0.1, 2.88, 2.98], hipYaw: -0.02, chestYaw: -0.42, lean: 0.12, tilt: 0.1, footL: [0.3, 0, 5.1], footR: [-0.5, 0.16, 0.42], fyL: 0, fyR: -1, gHand: [0.98, 3.68, 4.0], tHand: [-1.82, 5.02, 1.9], head: 0.42, nod: 0, kneeOut: 0.3, poleL: [0.8, -1.1, -0.2], poleR: [-1.6, 0.05, 0.6] }],
    [0.955, { pelvis: [-0.16, 2.97, 3.32], hipYaw: 0.14, chestYaw: 0.06, lean: 0.36, tilt: 0.33, footL: [0.3, 0, 5.1], footR: [-0.52, 0.32, 0.7], fyL: 0.05, fyR: -0.8, gHand: [1.04, 3.42, 4.12], tHand: [-1.72, 5.72, 3.72], head: 0.06, nod: 0.02, kneeOut: 0.3, poleL: [0.8, -1.1, -0.2], poleR: [-1.6, 0.05, 0.7] }],
    [1, { pelvis: [-0.3, 3.03, 3.74], hipYaw: 0.26, chestYaw: 0.5, lean: 0.62, tilt: 0.42, footL: [0.3, 0, 5.1], footR: [-0.55, 0.55, 1.05], fyL: 0.1, fyR: -0.6, gHand: [1.12, 3.14, 4.34], tHand: [-1.3, 5.9, 5.4], head: -0.24, nod: 0.02, kneeOut: 0.3, poleL: [0.8, -1.1, -0.3], poleR: [-1.6, 0.1, 0.2] }],
  ];
  // the arm slows down across the body, over a bent-over trunk and a front leg that holds; the back leg swings up behind
  const PF = [
    [0, PK[PK.length - 1][1]],
    [.13,{pelvis:[-.28,2.99,3.84],hipYaw:.4,chestYaw:.78,lean:.88,tilt:.33,
      footL:[.3,0,5.1],footR:[-.62,1.32,1.4],fyL:.12,fyR:-.35,
      gHand:[1.34,2.96,4.36],tHand:[-.2,4.05,6.5],head:-.5,nod:-.12,kneeOut:.3,poleL:[.8,-1.1,-.3],poleR:[-1.4,.1,-.3]}],
    [.3,{pelvis:[-.22,2.97,3.86],hipYaw:.55,chestYaw:.98,lean:1.04,tilt:.16,
      footL:[.3,0,5.1],footR:[-.62,2.3,1.75],fyL:.16,fyR:0,
      gHand:[1.72,2.8,4.1],tHand:[1.12,2.72,5.96],head:-.72,nod:-.24,kneeOut:.3,poleL:[1,-.8,-.4],poleR:[-1,.2,.6]}],
    [.5,{pelvis:[-.12,2.95,4],hipYaw:.6,chestYaw:1.02,lean:.98,tilt:.08,
      footL:[.3,0,5.1],footR:[-.62,2.15,2.45],fyL:.2,fyR:.1,
      gHand:[1.72,2.8,4.28],tHand:[1.34,2.5,5.62],head:-.76,nod:-.2,kneeOut:.32,poleL:[1,-.8,-.4],poleR:[-1,.2,.6]}],
    // the bare hand comes back round in front of the glove, not through it
    // the landing leg is a post: that foot never leaves its mark, and the back leg comes round to it and squares him up
    [.76,{pelvis:[-.19,2.96,4.18],hipYaw:.26,chestYaw:.46,lean:.68,tilt:.03,
      footL:[.3,0,5.1],footR:[-.92,.75,3.78],fyL:.2,fyR:-.06,
      gHand:[1.23,2.98,4.94],tHand:[.13,2.98,6.12],head:-.34,nod:-.08,kneeOut:.42,poleL:[1,-1,-.3],poleR:[-.95,-.6,.1]}],
    [1, { pelvis: [-0.48, 2.98, 4.4], hipYaw: 0, chestYaw: 0, lean: 0.42, tilt: 0, footL: [0.3, 0, 5.1], footR: [-1.28, 0, 4.6], fyL: 0.16, fyR: -0.2, gHand: [0.23, 3.42, 5.6], tHand: [-0.95, 3.38, 5.46], head: 0, nod: 0, kneeOut: 0.5, poleL: [0.9, -1.2, -0.2], poleR: [-0.9, -1.2, -0.2] }],
  ];
  // One curve through release keeps the throwing arm moving into the finish.
  const delivery = PK.concat(PF.slice(1).map(([t,q])=>[1+t*.48,q]));
  function pitcherPose(w, f) {
    const q=keyed(delivery, f>0 ? 1+f*.48 : w);
    return {...q, pelvis:q.pelvis.slice()}; // his breathing is added on top: never write to the key itself
  }
  // how far the clay has dropped below the rubber, this many feet from it (the same profile world.js builds the mound from)
  const MOUND = [[1.8, 0], [3, 0.09], [6, 0.51], [9, 0.79], [9.6, 0.83]];
  function moundDrop(d) {
    if (d <= 1.8) return 0;
    for (let i = 1; i < MOUND.length; i++) if (d <= MOUND[i][0]) return lerp(MOUND[i - 1][1], MOUND[i][1], (d - MOUND[i - 1][0]) / (MOUND[i][0] - MOUND[i - 1][0]));
    return 0.83;
  }
  // w and f: how far into the windup and the finish. Through release the hips stay tall over a firm front leg, so the hand lets go
  // from exactly the spot the pitch starts at; after it, he settles down the slope, hands and all
  function onMound(q, w = 0, f = 0) {
    const L = moundDrop(Math.hypot(q.footL[0], q.footL[2])), R = moundDrop(Math.hypot(q.footR[0], q.footR[2])), after = sm((f - 0.05) / 0.4);
    const p = moundDrop(Math.hypot(q.pelvis[0], q.pelvis[2])) * (1 - 0.8 * sm((w - 0.86) / 0.1) * (1 - after)), low = (h) => V.add(h, [0, -p * after, 0]);
    return { ...q, footL: V.add(q.footL, [0, -L, 0]), footR: V.add(q.footR, [0, -R, 0]), pelvis: V.add(q.pelvis, [0, -p, 0]), gHand: low(q.gHand), tHand: low(q.tHand), floorL: -L, floorR: -R };
  }
  function readyPose(t, crouch) { // infielders and outfielders
    const b = Math.sin(t * 1.7) * 0.04, c = crouch || 0;
    return { pelvis: [0, 2.75 - 0.35 * c + b, -0.1], hipYaw: 0, chestYaw: 0, lean: 0.35 + 0.3 * c, tilt: 0, footL: [0.95, 0, 0], footR: [-0.95, 0, 0], fyL: 0.3, fyR: -0.3,
      gHand: [0.42 + .1 * (1 - c), 2.62 - 0.2 * c, 1.02 + 0.2 * c], tHand: [-0.42 - .1 * (1 - c), 2.62 - 0.2 * c, 1.02 + 0.2 * c], head: 0, nod: -0.2 * c, kneeOut: 0.6, poleL: [1, -.7, -.5], poleR: [-1, -.7, -.5] };
  }
  /* ---------- running ----------
     Built from how sprinters' legs are measured to move. The foot lands only a little ahead of the hips, travels straight back
     under them at the speed of the ground, and pushes off the toe well behind with the leg nearly straight. Then the heel
     folds up under the seat, the knee drives through high, and the shin swings out and starts back before the foot lands. */
  function gaitOf(k) { return {cycle:lerp(6,12,clamp(k,0,1))}; } // feet covered in two steps
  function advanceGait(ph,dist,k) { return ph+TAU*dist/gaitOf(k).cycle; }
  const THIGH=1.62, SHIN=1.55, overOf=(k,push)=>.2*k+.3*push; // how far the hips ride ahead of the feet's middle
  const plantOf=(k)=>({front:lerp(.6,.85,k),back:lerp(1.2,1.72,k)}); // where the foot lands and leaves, from under the hip
  const stanceOf=(k)=>{ const p=plantOf(k); return (p.front+p.back)/gaitOf(k).cycle; }; // the share of the stride a foot is down
  const underAt=(k)=>(plantOf(k).front+overOf(k,0))/gaitOf(k).cycle; // when in the stride a foot is right where he is
  const SWING=[[0,[-30,14]],[.14,[-27,56]],[.3,[-3,102]],[.43,[27,120]],[.56,[49,108]],[.7,[62,78]],[.83,[56,44]],[.93,[40,22]],[1,[20,16]]].map(([t,a])=>[t,{a}]);
  // where one ankle is (y, z) and how far its toe points down, for a hip at this height
  function footGait(ph,k,hipY,over) {
    const t=ph/TAU-Math.floor(ph/TAU), st=stanceOf(k), pl=plantOf(k), HEEL=.42;
    // Hold the planted heel through midstance, then roll onto the studs.
    const roll=.54-.14*k;
    const heel=(v)=>sm((v-roll)/(1-roll))*lerp(.75,1,k);
    if(t<st) { const v=t/st, h=heel(v); return {y:.02+HEEL*h,z:over+pl.front-(pl.front+pl.back)*v,toe:1.02*h-.12*(1-sm(v/.18))}; }
    const v=(t-st)/(1-st), high=lerp(.5,1,k), bend=lerp(.68,1,k);
    const fk=(u)=>{ const [a,b]=keyed(SWING,u).a, q=(a>0?a*high:a*lerp(.8,1,k))*D2R, w=q-b*bend*D2R; return [hipY-THIGH*Math.cos(q)-SHIN*Math.cos(w)-.3,over+THIGH*Math.sin(q)+SHIN*Math.sin(w),w]; };
    const p=fk(v), p0=fk(0), p1=fk(1), a=1-sm(v/.45), b=sm((v-.55)/.45); // meet the ground exactly where the other half left off
    const y=.044*k*Math.sin(Math.PI*v)**2+p[0]+a*(.02+HEEL*heel(1)-p0[0])+b*(.02-p1[0]), z=p[1]+a*(over-pl.back-p0[1])+b*(over+pl.front-p1[1]);
    const flex=lerp(-p[2]+.3,-p[2]*.5-.12,sm((v-.55)/.4)), toe=lerp(lerp(1.02*heel(1),flex,sm(v/.2)),-.12,sm((v-.86)/.14));
    return {y:Math.max(.02,y),z,toe:clamp(toe,-.35,1.75)};
  }
  // push 1 is the first hard strides out of a standing start: a deep forward lean that comes up as he gets going
  // bank is the lean into a turn round a bag: the whole body goes over from the feet, hips inside them, the outside arm swinging
  // wide and high and the inside elbow tucked
  function runPose(ph,k,bank=0,push=0) {
    const st=stanceOf(k), over=overOf(k,push), lead=TAU*(st+.72*(1-st)); // when the left knee is highest
    const drive=Math.cos(ph-lead)*lerp(.55,1,k), y=lerp(3.3,3.38,k)-.075*k*Math.cos(2*(ph-Math.PI*st))-.2*push-.2*bank;
    const hipY=y-.14-.1*bank, fL=footGait(ph,k,hipY,over), fR=footGait(ph+Math.PI,k,hipY,over);
    // the elbows stay bent about square: the hand comes up to the chin in front and back past the hip pocket
    const hand=(side,d)=>[side*(.88-.2*Math.max(0,d)-.06*d),3.86+.7*d+.22*d*d-.3*push,over+.52+.84*d-.1*d*d+.25*push];
    // Wrists trail the upper arm, most noticeably as direction reverses.
    const lag = Math.cos(ph-lead-.115*k-.07*push)*lerp(.55,1,k);
    const wide=(p,x,y)=>[p[0]+x*bank,p[1]+y*bank,p[2]];
    return {pelvis:[.05*Math.sin(ph-Math.PI*st+Math.PI/2)*k+.62*bank,y,over], hipYaw:-.17*drive+.2*bank, chestYaw:.24*drive+.3*bank,
      lean:.07+.12*k+.34*push,tilt:.03*drive+.86*bank,footL:[.22-.62*bank,fL.y,fL.z],footR:[-.22-.62*bank,fR.y,fR.z],toeL:fL.toe,toeR:fR.toe,
      fyL:.04+.3*bank,fyR:-.04+.3*bank,gHand:wide(hand(1,-lag),.5,-.75),tHand:wide(hand(-1,lag),-.5,.6),head:-.23*drive+.3*bank,nod:-.2*push+.023*k*Math.cos(2*ph),kneeOut:.12,stride:clamp(k*2,0,1),
      poleL:[.5,-.9,-1.1],poleR:[-.5,-.9,-1.1]};
  }
  // a leap at the wall: u 0 is the last stride, 1 is full stretch, glove above the padding
  function leapPose(u) {
    const k = clamp(u, 0, 1);
    return { pelvis: [0, 3.05 + 2.5 * k, 0.15 * k], hipYaw: 0, chestYaw: 0, lean: -0.1 - 0.12 * k, tilt: 0,
      footL: [0.38, 0.15 + 3.1 * k, 0.2 - 0.5 * k], footR: [-0.36, 0.1 + 2.5 * k, -0.45 - 0.4 * k], fyL: -0.5, fyR: 0.7,
      gHand: [0.28, 6.4 + 4.6 * k, 1.05 + 0.35 * k], tHand: [-0.15, 5.4 + 2.4 * k, 0.7], head: -0.35 * k, kneeOut: 0.25 };
  }
  // fielding the ball. A fly is taken with both hands, above the forehead on the throwing side, the glove-side foot in front and
  // the weight coming in behind it; give draws it down to the throwing ear as he turns side-on. A liner is taken at the chest; a grounder from a wide base with the
  // seat down and the glove out in front on the dirt, bare hand on top. give 0 is the catch, 1 has drawn it in to the body
  function catchPose(high, give=0) {
    const g=sm(give);
    if (high === "liner") return { pelvis: [0, 2.9-.1*g, 0], hipYaw: -.1*g, chestYaw: -.2*g, lean: .12, tilt: 0, footL: [.78, 0, .55], footR: [-.72, 0, -.4], fyL: .2, fyR: -.45, gHand: V.lerp([.2, 4.75, 1.85],[.05,4.2,.95],g), tHand: V.lerp([-.24, 4.5, 1.5],[-.32,4.15,.9],g), head: .1*g, nod: 0, kneeOut: .55, poleL:[1,-.9,.1], poleR:[-1,-.9,.1] };
    return high ? { pelvis: [0, 3.24-.12*g, .06+.1*g], hipYaw: -.18-.42*g, chestYaw: -.14-.56*g, lean: -.12+.18*g, tilt: 0, footL: [.4, 0, .95], footR: [-.48, .03, -.62], fyL: .05, fyR: -.6-.4*g, gHand: V.lerp([.02, 6.3, 1.18],[-.4,4.85,.84],g), tHand: V.lerp([-.4, 6.12, 1.02],[-.62,4.78,.66],g), head: .14+.5*g, nod: -.4*(1-g), kneeOut: .32, poleL:[1,-.8,.5], poleR:[-1,-.8,.5] }
      : { pelvis: [0, 1.98+.42*g, -0.45+.1*g], hipYaw: 0, chestYaw: 0, lean: 1.02-.3*g, tilt: 0, footL: [1.25, 0, 0.3], footR: [-1.2, 0, 0], fyL: 0.45, fyR: -0.45, gHand: V.lerp([0.16, 0.5, 1.7],[.18,2.75,1.3],g), tHand: V.lerp([-0.2, 0.92, 1.62],[-.2,2.78,1.3],g), head: 0, nod: .14, kneeOut: 1, poleL:[1,-.4,-.2], poleR:[-1,-.4,-.2] };
  }
  // a grounder to one side, taken on the move: a long low lunge with the glove reaching across to the ball, the bare hand out
  // behind for balance. side 1 is the glove side, -1 the backhand. give brings it in to the chest
  function reachPose(side, give=0) {
    const g=sm(give), pick=side>0
      ? { pelvis:[.25,2.2,.1], hipYaw:.3, chestYaw:.35, lean:.88, tilt:0, footL:[1.45,0,1.25], footR:[-1,.05,-1.05], fyL:.4, fyR:-.5, gHand:[1.5,.75,1.9], tHand:[-1,2.15,.8], head:.1, nod:.1, kneeOut:.55, poleL:[1,-.5,-.2], poleR:[-1,-.5,-.5] }
      : { pelvis:[-.25,2.25,.1], hipYaw:-.45, chestYaw:-.8, lean:.84, tilt:0, footL:[-.35,0,1.6], footR:[-.95,.05,-1.15], fyL:-.4, fyR:-1, gHand:[-1.35,.8,1.9], tHand:[-1.75,2.7,-.35], head:.25, nod:.1, kneeOut:.45, poleL:[.7,-.8,.2], poleR:[-1,-.4,-.6] };
    return lerpPose(pick, { ...pick, pelvis:[0,2.75,.1], chestYaw:-.3, lean:.35, gHand:[.05,3.35,1.3], tHand:[-.3,3.4,1.2] }, g);
  }
  // flat out for one he can't run down: u 0 leaves his feet, .5 the catch at full stretch, .75 on his chest, 1 up on a knee with the glove held up
  const DIVE = [
    [0, { pelvis:[0,2.45,.2], hipYaw:0, chestYaw:0, lean:.85, tilt:0, footL:[.35,.15,.1], footR:[-.35,.6,-1.5], fyL:0, fyR:0, gHand:[.45,2.5,2.4], tHand:[-.75,2.3,1.7], head:0, nod:-.2, kneeOut:.2, poleL:[1,-.4,0], poleR:[-1,-.4,0] }],
    [.5, { pelvis:[0,1.35,.4], hipYaw:0, chestYaw:-.15, lean:1.36, tilt:0, footL:[.45,1.25,-2.55], footR:[-.4,1,-2.6], fyL:0, fyR:0, gHand:[.35,1,3.75], tHand:[-1,1.1,2.6], head:0, nod:-.55, kneeOut:.2, poleL:[1,.2,0], poleR:[-1,.2,0] }],
    [.75, { pelvis:[0,.78,.6], hipYaw:0, chestYaw:-.1, lean:1.42, tilt:0, footL:[.42,.1,-2.42], footR:[-.38,.32,-2.38], fyL:0, fyR:0, gHand:[.4,.75,3.85], tHand:[-1,.35,2.7], head:0, nod:-.6, kneeOut:.2, poleL:[1,.2,0], poleR:[-1,.2,0] }],
    [1, { pelvis:[0,1.75,.35], hipYaw:0, chestYaw:.1, lean:.42, tilt:0, footL:[.5,0,1.15], footR:[-.45,.2,-1.25], fyL:.1, fyR:0, gHand:[.75,4.7,1.55], tHand:[-.95,1.9,1.05], head:0, nod:0, kneeOut:.4, poleL:[1,-.6,0], poleR:[-1,-.6,0] }]];
  const divePose = (u) => keyed(DIVE, clamp(u,0,1));
  // ball in hand, before he throws: both hands together at the chest, feet turning
  const GATHER = { pelvis: [0, 3.12, 0], hipYaw: -.75, chestYaw: -.85, lean: .12, tilt: 0, footL: [.45, 0, .5], footR: [-.4, 0, -.4], fyL: -.4, fyR: -1.1, gHand: [-.74, 4.16, 1.04], tHand: [-.62, 4.2, .56], head: .85, nod: 0, kneeOut: .4, poleL: [.9,-1.1,-.1], poleR: [-.9,-1.1,-.1] };
  // A throw, u 0 to 1, the ball leaving at .56: hands apart and side-on with the front foot stepping at the target; the elbow up at
  // the shoulder as the foot lands; the hips, then the chest, turn under a laid-back forearm; release out in front of the cap;
  // and the arm finishes down across the front thigh.
  const THROW = [
      [0, { pelvis: [0, 3.12, -.1], hipYaw: -1.2, chestYaw: -1.4, lean: .04, tilt: -.04, footL: [.1, .34, .95], footR: [-.2, 0, -.55], fyL: -.7, fyR: -1.4, gHand: [-.1, 4.62, 1.55], tHand: [-.66, 3.55, -1], head: 1.35, nod: 0, kneeOut: .35, poleL: [.6,-1,-.2], poleR: [-1,.1,-.8] }],
      [.24, { pelvis: [0, 2.98, .3], hipYaw: -.62, chestYaw: -1.18, lean: .03, tilt: 0, footL: [.32, 0, 1.6], footR: [-.28, .03, -.5], fyL: -.15, fyR: -1.25, gHand: [.3, 4.66, 1.95], tHand: [-1.02, 5.38, -1.2], head: 1.12, nod: 0, kneeOut: .35, poleL: [.6,-1,-.2], poleR: [-1.6,.1,-.3] }],
      [.42, { pelvis: [-.1, 2.99, .62], hipYaw: 0, chestYaw: -.36, lean: .1, tilt: .1, footL: [.34, 0, 1.6], footR: [-.34, .14, -.3], fyL: 0, fyR: -1, gHand: [.8, 4.22, 1.78], tHand: [-1.78, 5.2, -.28], head: .34, nod: 0, kneeOut: .3, poleL: [.8,-1.1,-.2], poleR: [-1.6,.05,.6] }],
      [.56, { pelvis: [-.3, 3.02, .9], hipYaw: .15, chestYaw: .26, lean: .42, tilt: .22, footL: [.34, 0, 1.6], footR: [-.4, .4, 0], fyL: .08, fyR: -.7, gHand: [.98, 3.8, 2.08], tHand: [-1.12, 5.6, 3.1], head: -.2, nod: 0, kneeOut: .3, poleL: [.8,-1.1,-.3], poleR: [-1.6,.1,.2] }],
      [.74, { pelvis: [-.24, 2.98, 1.05], hipYaw: .32, chestYaw: .74, lean: .72, tilt: .16, footL: [.34, 0, 1.6], footR: [-.48, .8, .2], fyL: .1, fyR: -.4, gHand: [1.32, 3.35, 1.95], tHand: [.3, 3.4, 3.72], head: -.55, nod: -.08, kneeOut: .3, poleL: [1,-.8,-.4], poleR: [-1.4,.1,-.2] }],
      [1, { pelvis: [-.1, 2.98, 1.15], hipYaw: .4, chestYaw: .9, lean: .74, tilt: .08, footL: [.36, 0, 1.6], footR: [-.55, .55, .95], fyL: .12, fyR: -.15, gHand: [1.5, 3.1, 1.95], tHand: [1.22, 2.66, 3.02], head: -.62, nod: -.06, kneeOut: .35, poleL: [1,-.8,-.4], poleR: [-1,.2,.6] }],
  ];
  // Infielders get rid of it from a lower slot with a short arm; outfielders use the long arm and more legs; the pivot man at
  // second has no time for either: short step, hands from the chest, straight up to the ear.
  const THROWS = { outfield: THROW };
  const vary = (o) => THROW.map(([t, q], i) => [t, o[i] ? { ...q, ...o[i] } : q]);
  THROWS.infield = vary([{ tHand: [-.82, 4, -.82], pelvis: [0,2.98,-.1], lean: .12 }, { tHand: [-1.12, 5.12, -1], pelvis: [0,2.86,.3], lean: .12 }, { tHand: [-1.86, 4.9, -.1], pelvis: [-.06,2.88,.6], lean: .2, tilt: .04 }, { tHand: [-1.52, 4.98, 3.02], pelvis: [-.16,2.9,.86], lean: .5, tilt: .06 }, { pelvis: [-.16,2.9,1], tilt: .06 }, { pelvis: [-.05,2.9,1.1] }]);
  THROWS.double = vary([{ chestYaw: -1, hipYaw: -.8, head: .98, gHand: [-.18, 4.4, 1.15], tHand: [-.98, 4.55, .02], footL: [.2, .2, .55], fyL: -.4 }, { chestYaw: -.95, head: .92, tHand: [-1.28, 5.36, -.72], gHand: [.42, 4.4, 1.6], footL: [.34, 0, 1.15], pelvis: [0,3.1,.2] }, { footL: [.36, 0, 1.15], pelvis: [-.08,3.1,.42], gHand: [.82, 4.28, 1.58] }, { footL: [.36, 0, 1.15], pelvis: [-.26,3.12,.68], tHand: [-1.12, 5.68, 2.84] }, { footL: [.36, 0, 1.15], pelvis: [-.2,3.1,.8], lean: .56, tHand: [.12, 3.62, 3.4], gHand: [1.28, 3.5, 1.62] }, { footL: [.38, 0, 1.15], footR: [-.5, .3, .7], pelvis: [-.08,3.1,.86], lean: .5, chestYaw: .8, tHand: [1.02, 3.02, 2.6], gHand: [1.42, 3.3, 1.55] }]);
  const throwPose = (u, kind) => keyed(THROWS[kind] || THROW, u);
  // taking a throw: square to it, glove out in front
  const RECV = { pelvis: [0, 2.95, 0.25], hipYaw: 0, chestYaw: 0, lean: 0.28, tilt: 0, footL: [0.5, 0, 1.1], footR: [-0.4, 0, -0.45], fyL: 0.1, fyR: -0.4, gHand: [0.24, 4.35, 2.1], tHand: [-0.2, 4.1, 1.72], head: 0, nod: 0, kneeOut: 0.4, poleL: [.8,-1,0], poleR: [-.8,-1,0] };
  // the first baseman's stretch: back foot on the bag, a long low stride to the ball, glove arm reaching all the way out
  const STRETCH = { pelvis: [0.02, 2.05, 0.75], hipYaw: -.3, chestYaw: -.38, lean: 0.5, tilt: 0, footL: [0.3, 0, 2.95], footR: [-0.3, 0.02, -1.35], fyL: 0.05, fyR: -1, gHand: [0.32, 3.62, 3.2], tHand: [-1.12, 2.95, 0.75], head: .36, nod: -.22, kneeOut: 0.3, poleL: [.5,-1,0], poleR: [-1,-.6,-.5] };
  // the same pose moved along the way he faces (the pitcher ends his delivery in front of the rubber)
  const slide = (q, dz) => Object.assign({}, q, Object.fromEntries(["pelvis", "footL", "footR", "gHand", "tHand"].map((k) => [k, [q[k][0], q[k][1], q[k][2] + dz]])));
  // up: runners on, so he is on both feet and ready to throw. With the bases empty he sets up as nearly every big-league catcher
  // now does: throwing-side knee down on the dirt, the other leg out to the side, low and still behind the plate.
  // Either way the body slides behind the ball so the glove only has to reach out in front of the knees, never round them, and the
  // bare hand waits behind the ankle, out of the way of a foul tip. stick: the ball hits the mitt, which gives an inch and holds
  function catcherPose(glove, up=true, stick=0) {
    const g = glove || [0.45, 2.6, 1.3], across = clamp(g[0] - 0.45, -1.8, 1), low = clamp((2.2 - g[1]) / 1.6, 0, 1), high = clamp((g[1] - 3) / 1.4, 0, 1);
    const q = catcherCrouch(g, across, low, high);
    if (!up) Object.assign(q, { pelvis: [.1 + .34 * across, 1.42 + .46 * high, -.42 + .1 * low], lean: q.lean - .06, footL: [1.32, 0, .42], fyL: .62, footR: [-1.2 + .3 * across, .4, -.9], fyR: -.35, kneel: 1,
      tHand: [-1.12 + .34 * across, 1.42 + .4 * high, -.62], kneeOut: 1.15 });
    if (stick) { q.gHand = V.add(g, [-.1 * across * stick, .1 * low * stick - .07 * high * stick, -.16 * stick]); q.lean += .03 * stick; }
    return q;
  }
  function catcherCrouch(g, across, low, high) {
    return { pelvis: [0.42 * across, 1.62 + 0.5 * high, -0.35 + 0.1 * low], hipYaw: 0, chestYaw: -0.12 * across, lean: 0.34 + 0.3 * low - 0.16 * high, tilt: 0.1 * across, footL: [1.12, 0, 0.1], footR: [-1.12, 0, 0.1], fyL: 0.6, fyR: -0.6,
      gHand: g, tHand: [-0.98 + 0.42 * across, 1.72 + 0.4 * high, -0.72], head: 0.1 * across, nod: 0.16 * low - 0.1 * high, kneeOut: 1.7, poleL: [0.9, -0.5 + 0.7 * low, 0.1], poleR: [-1, -0.6, -0.7] };
  }
  // A feet-first slide, u 0 to 1 from the last stride to the bag. The origin is where the front foot ends up: on the bag. He sits
  // down off a bent leg, never jumps: the front leg goes out long and low, the other folds under it (the figure four), the
  // hands come up off the dirt (tuck: that front knee points up, the folded one out to the side), and he rides on the folded shin and the seat with the chest leaning back; at the bag he sits up.
  const SLIDE = [
    [0, { pelvis: [0,2.62,-.95], hipYaw: 0, chestYaw: .05, lean: -.06, tilt: 0, footL: [.24,.5,1.1], footR: [-.34,.12,-1.95], fyL: 0, fyR: -.3, gHand: [1.02,3.3,.1], tHand: [-1.05,3.5,-.5], head: 0, nod: .1, tuck: .5, kneeOut: .3, poleL: [1,-.7,-.5], poleR: [-1,-.7,-.5] }],
    [.4, { pelvis: [-.03,1.5,-2.05], hipYaw: -.1, chestYaw: .1, lean: -.34, tilt: -.1, footL: [.2,.36,.68], footR: [-.3,.06,-1.75], fyL: .05, fyR: -.9, gHand: [1.42,3.05,-1.95], tHand: [-1.38,3.05,-2.3], head: -.04, nod: .16, tuck: 1, kneeOut: .85, poleL: [1,-.8,-.4], poleR: [-1,-.8,-.4] }],
    [.68, { pelvis: [-.06,.84,-2.98], hipYaw: -.16, chestYaw: .14, lean: -.56, tilt: -.16, footL: [.2,.2,.2], footR: [-.16,.03,-1.42], fyL: .08, fyR: -1.35, gHand: [1.5,2.72,-3.1], tHand: [-1.42,2.86,-3.35], head: -.06, nod: .26, tuck: 1, kneeOut: 1.1, poleL: [1,-.9,-.3], poleR: [-1,-.9,-.3] }],
    [1, { pelvis: [-.06,.82,-2.92], hipYaw: -.16, chestYaw: .12, lean: -.38, tilt: -.12, footL: [.2,.16,0], footR: [-.12,.03,-1.36], fyL: .08, fyR: -1.35, gHand: [1.46,2.5,-2.5], tHand: [-1.3,3.2,-2.7], head: -.04, nod: .16, tuck: 1, kneeOut: 1.1, poleL: [1,-.9,-.3], poleR: [-1,-.9,-.3] }],
  ];
  // the pop-up: the braced front leg turns the last of the speed into height, and he comes up over it onto both feet
  const POP = [
    [0, SLIDE[SLIDE.length-1][1]],
    [.45, { pelvis: [-.02,1.72,-1.5], hipYaw: -.1, chestYaw: .04, lean: .22, tilt: -.04, footL: [.2,.05,0], footR: [-.3,.05,-1.62], fyL: .08, fyR: -.6, gHand: [1.12,2.7,-.72], tHand: [-1.12,2.7,-.95], head: 0, nod: 0, tuck: .5, kneeOut: .6, poleL: [1,-.8,-.4], poleR: [-1,-.8,-.4] }],
    [1, { pelvis: [0,2.86,-.42], hipYaw: 0, chestYaw: 0, lean: .2, tilt: 0, footL: [.22,.02,0], footR: [-.38,.17,-1.56], fyL: .06, fyR: -.4, gHand: [.92,3,.25], tHand: [-.92,3,.05], head: 0, nod: 0, tuck: 0, kneeOut: .3, poleL: [1,-.8,-.4], poleR: [-1,-.8,-.4] }],
  ];
  const slidePose = (u) => keyed(SLIDE, clamp(u,0,1)), popPose = (v) => keyed(POP, clamp(v,0,1));
  function umpPose(t) {
    return { pelvis: [0, 2.55, -0.2], hipYaw: 0, chestYaw: 0, lean: 0.75, tilt: 0, footL: [1.0, 0, 0.1], footR: [-1.0, 0, -0.1], fyL: 0.3, fyR: -0.3,
      gHand: [0.75, 2.8, 0.9], tHand: [-0.75, 2.8, 0.9], head: -0.35 + Math.sin(t) * 0.02, kneeOut: 0.8 };
  }

  /* ---------- the umpire's calls ----------
     t is seconds since the call. A ball gets no signal at all: he stays down. A strike is a raised right fist brought down like
     a hammer; strike three looking is the big punch-out; a foul is both arms up; ball four points the way to first; out is the
     fist, safe is both arms swept flat. first: which way first base is from where he stands (for the walk). */
  const U = (o) => ({ pelvis: [0,3.4,0], hipYaw: 0, chestYaw: 0, lean: .06, tilt: 0, footL: [.62,0,.05], footR: [-.62,0,-.05], fyL: .2, fyR: -.2, gHand: [1.02,3.05,.3], tHand: [-1.02,3.05,.3], head: 0, nod: 0, kneeOut: .3, poleL: [.8,-1,-.5], poleR: [-.8,-1,-.5], ...o });
  const DOWN = { ...umpPose(0), head: 0, nod: -.2, poleL: [1,-.7,-.3], poleR: [-1,-.7,-.3] };
  const FIST = [-1.6,.1,.1], BENT = { pelvis: [0,3,-.15], lean: .4, gHand: [.86,2.75,.75], tHand: [-.86,2.75,.75] };
  const CALLS = {
    ball: [[0,DOWN],[.3,{...DOWN,nod:-.08}],[.6,DOWN]],
    strike: [[0,DOWN],[.24,U({pelvis:[0,3.2,-.05],lean:.12,chestYaw:-.2,head:.2,tHand:[-1.62,5.95,.2],gHand:[.9,3.5,.6],poleR:FIST})],
      [.36,U({lean:.12,chestYaw:.12,head:-.1,tHand:[-1.5,5.5,1.12],gHand:[.82,3.5,.68],poleR:FIST})],[.46,U({lean:.1,chestYaw:.06,tHand:[-1.52,5.72,.95],gHand:[.85,3.45,.62],poleR:FIST})],
      [.95,U({lean:.08,chestYaw:.04,tHand:[-1.52,5.7,.92],gHand:[.88,3.4,.6],poleR:FIST})],[1.35,U({})]],
    looking: [[0,DOWN],[.2,U({pelvis:[0,3.2,0],hipYaw:-.4,chestYaw:-.75,head:.6,lean:.1,footR:[-.8,.12,-.5],fyR:-.9,tHand:[-1.3,4.7,-.95],gHand:[.35,4.75,1.45],poleR:[-1,.1,-.8]})],
      [.36,U({pelvis:[0,3.25,.3],hipYaw:.3,chestYaw:.62,head:-.5,lean:.3,footR:[-.7,0,-.7],footL:[.6,0,.75],fyR:-.5,tHand:[.02,4.95,2.35],gHand:[1.35,3.9,.1],nod:-.08,poleR:[-1.2,.1,0]})],
      [.54,U({pelvis:[0,3.2,.1],hipYaw:-.25,chestYaw:-.62,head:.5,lean:.14,footR:[-.7,0,-.7],footL:[.6,0,.75],fyR:-.6,tHand:[-1.32,4.55,-.72],gHand:[.42,4.5,1.42],poleR:[-1,.1,-.8]})],
      [.72,U({pelvis:[0,3.24,.24],hipYaw:.15,chestYaw:.3,head:-.25,lean:.24,footR:[-.7,0,-.7],footL:[.6,0,.75],fyR:-.5,tHand:[-.62,5.4,2],gHand:[1.25,3.95,.3],poleR:[-1.3,.1,.1]})],
      [1.15,U({pelvis:[0,3.24,.2],hipYaw:.12,chestYaw:.24,head:-.2,lean:.2,footR:[-.7,0,-.7],footL:[.6,0,.75],fyR:-.5,tHand:[-.72,5.35,1.85],gHand:[1.25,3.9,.32],poleR:[-1.3,.1,.1]})],[1.6,U({footR:[-.7,0,-.7],footL:[.6,0,.4]})]],
    strikeout: [[0,DOWN],[.24,U({pelvis:[0,3.25,0],chestYaw:-.35,head:.3,tHand:[-1.62,6.1,-.05],gHand:[.95,3.6,.55],poleR:FIST})],
      [.4,U({pelvis:[0,3.2,.1],lean:.22,chestYaw:.25,head:-.2,tHand:[-1.32,5.1,1.42],gHand:[.9,3.6,.5],poleR:FIST})],[.54,U({lean:.1,tHand:[-1.62,5.9,.45],gHand:[.9,3.5,.5],poleR:FIST})],
      [1.1,U({lean:.08,tHand:[-1.6,5.85,.45],gHand:[.92,3.4,.45],poleR:FIST})],[1.5,U({})]],
    foul: [[0,DOWN],[.28,U({lean:-.03,gHand:[1.5,6.5,.3],tHand:[-1.5,6.5,.3],nod:.1,poleL:[1.5,.1,0],poleR:[-1.5,.1,0]})],[.95,U({lean:-.03,gHand:[1.46,6.45,.34],tHand:[-1.46,6.45,.34],nod:.06,poleL:[1.5,.1,0],poleR:[-1.5,.1,0]})],[1.4,U({})]],
    walk: [[0,DOWN],[.35,U({pelvis:[0,3.3,0]})],[.6,U({point:1})],[1.2,U({point:1})],[1.6,U({})]],
    out: [[0,U(BENT)],[.14,U({pelvis:[0,3.2,0],lean:.16,chestYaw:-.3,head:.25,tHand:[-1.62,6,.05],gHand:[.9,3.6,.6],poleR:FIST})],[.26,U({lean:.2,chestYaw:.18,head:-.12,tHand:[-1.42,5.3,1.25],gHand:[.85,3.5,.62],poleR:FIST})],
      [.38,U({lean:.12,tHand:[-1.58,5.8,.62],gHand:[.88,3.45,.6],poleR:FIST})],[1.55,U({lean:.1,tHand:[-1.58,5.75,.6],gHand:[.9,3.4,.55],poleR:FIST})],[1.95,U({})]],
    safe: [[0,U(BENT)],[.16,U({pelvis:[0,3.15,0],lean:.24,gHand:[.2,4.72,1.25],tHand:[-.2,4.6,1.35],poleL:[1.3,-.3,0],poleR:[-1.3,-.3,0]})],[.32,U({pelvis:[0,3.15,0],lean:.2,gHand:[2.4,4.95,.75],tHand:[-2.4,4.95,.75],poleL:[.6,-.8,-.6],poleR:[-.6,-.8,-.6]})],
      [.95,U({pelvis:[0,3.15,0],lean:.2,gHand:[2.4,4.92,.72],tHand:[-2.4,4.92,.72],poleL:[.6,-.8,-.6],poleR:[-.6,-.8,-.6]})],[1.35,U({})]],
  };
  const UMP_CALLS = Object.keys(CALLS);
  function umpCall(name, t, first = 0) {
    const q = keyed(CALLS[name].map(([k, p]) => [k, { point: 0, ...p }]), t);
    if (q.point > 0) { // the arm on that side goes straight out toward first
      const c = Math.cos(first), s = Math.sin(first), left = s > 0, arm = left ? "gHand" : "tHand", side = left ? .8 : -.8;
      q[arm] = V.lerp(q[arm], [side + s * 1.85, 5.05, c * 1.85], q.point); q.head += .6 * clamp(first, -1.2, 1.2) * q.point; q[left ? "poleL" : "poleR"] = [side, -1, 0];
    }
    return q;
  }

  // What the hitter does once the bat has finished its arc. t: seconds since then; how: miss, foul or hit; v: which habit he has.
  // Purely for show: the swing itself is over, and nothing here is read by the rules.
  function afterSwing(q,t,how,v) {
    const k=sm((t-.05)/.62); if(k<=0) return q;
    const shake=how==="miss" && v!==1 ? Math.sin((t-.45)*8.5)*.2*sm((t-.45)/.2)*(1-sm((t-1.25)/.4)) : 0;
    const rest={...q,...(how==="miss" ? {
      // caught off balance: a small step to catch himself, the barrel falls out in front of him, eyes on the dirt or on the bat
      pelvis:[.12,3.02,-.18],hipYaw:1.18,chestYaw:v===2?1.05:1.3,lean:v===1?.3:.2,tilt:-.03,firm:.25,
      footR:[-.62,0,.16],fyR:1.05,hand:v===1?[1.16,3.5,.42]:[1.02,3.12,.66],az:v===1?92:112,el:v===1?34:-42,
      head:v===1?.1:-.5,nod:v===1?.1:.34} : {
      // got a piece of it: up on the toes to see where it went, the bat held out to the side
      pelvis:[.1,3.2,-.16],hipYaw:1.32,chestYaw:1.5,lean:.05,tilt:0,firm:.4,footR:[-.78,.08,.14],fyR:1.2,
      hand:[1.22,3.7,.3],az:128,el:26,head:v===1?-.9:-.45,nod:-.28})};
    const o=lerpPose(q,rest,k);
    // out and round the front shoulder on the way down, never through the ribs
    o.hand=V.add(o.hand,[.34*Math.sin(Math.PI*k),.05*Math.sin(Math.PI*k),.12*Math.sin(Math.PI*k)]);
    o.head+=shake; return o;
  }
  // back into the stance from wherever the last swing left him: the bat comes up in front of the chest and over the back shoulder
  function resettle(from,to,t) {
    const k=sm(t/.6); if(k>=1) return to;
    const a={...from}; while(a.az<to.az)a.az+=360; while(a.az-to.az>360)a.az-=360; // the barrel always comes round in front, over the plate
    const o=lerpPose(a,to,k), arc=Math.sin(Math.PI*k); o.hand=V.add(o.hand,[0,-.5*arc,1.05*arc]); return o;
  }
  // a ball that leaves the yard, as the men who gave it up see it. t: seconds since they knew
  const HIPS={gHand:[1.02,3.2,.12],tHand:[-.98,3.2,.12],poleL:[1.3,.1,-.5],poleR:[-1.3,.1,-.5]};
  const LOW={pelvis:[0,3.36,0],hipYaw:0,chestYaw:0,lean:.03,tilt:0,footL:[.5,0,.05],footR:[-.5,0,-.05],fyL:.2,fyR:-.2,gHand:[.98,2.6,.3],tHand:[-.94,2.55,.26],head:0,nod:-.3,kneeOut:.3,poleL:[.8,-.4,-.9],poleR:[-.8,-.4,-.9]};
  function gaveItUp(who,t,gone,v) {
    if(who!=="arm") { // the infield watches it go; the catcher stands and puts his hands on his hips
      const o={...LOW,...(who==="catcher"||v===1?HIPS:{})}; o.nod=lerp(-.32,.1,sm((t-gone-.2)/.8)); o.pelvis=[.09*(v-1),3.35,0]; return o;
    }
    const after=t-gone, k=sm((after-.1)/.55), watch={...LOW,nod:-.4,head:.05};
    if(v===0) return lerpPose(watch,{...LOW,...HIPS,nod:.36,lean:.12,head:-.25+.12*Math.sin(after*2.2)},k);            // hands on hips, a look at his shoes
    if(v===1) return lerpPose(watch,{...LOW,pelvis:[0,2.62,-.42],lean:.95,nod:-.1,gHand:[.62,1.98,.62],tHand:[-.62,1.98,.62],kneeOut:.45,poleL:[1,.3,-.4],poleR:[-1,.3,-.4]},k); // bent over, hands on his knees
    if(v===2) { const kick=k*Math.max(0,Math.sin(clamp((after-.55)/.5,0,1)*Math.PI)); // scuffs the dirt
      return lerpPose(watch,{...LOW,nod:.34,lean:.08,footR:[-.42,.28*kick,-.1+1.05*kick],gHand:[.9,2.75,.42]},k); }
    const snap=.18*Math.max(0,Math.sin(after*7)); // holds the glove up for a new ball
    return lerpPose(watch,{...LOW,gHand:[.95,4.5+snap,1.25],tHand:[-.8,2.8,.3],nod:0,head:.1},k);
  }
  function deliver(w,f,ab,time,steady){
    const q=pitcherPose(w,f);
    const lift=Math.sin(Math.PI*sm((w-.18)/.62));
    const stretch=ab?.runners?.some(Boolean);
    const style=ab?.ph==="L"?-.07:.055;
    // Zero influence at release, even on the compact stretch delivery.
    if(lift>1e-6 && !f){
      q.footL=q.footL.slice();
      q.footL[1]*=1-(stretch?.51:.04)*lift;
      const slot=ab?.ph==="L"?-1:((ab?.park?.length||0)%2?1:.35);
      // A high set or belt set, settling into the same arm slot before release.
      const gather = lift*Math.sin(Math.PI*sm(w/.55))*(stretch ? .4 : 1)*slot;
      q.gHand=V.add(q.gHand,[0,.16*gather,.06*gather]);
      q.tHand=V.add(q.tHand,[0,.16*gather,.06*gather]);
      q.footL[1]+=(stretch?.05:.21)*slot*lift;
      q.footL[0]+=.14*slot*lift;
      // Six gathered deliveries. Differences vanish by foot strike.
      // Keep the same signature on every pitch by a named pitcher.
      const identity=String(ab?.pitcher || ab?.velo || 90);
      let family=ab?.ph==="L"?3:0;
      for(let i=0;i<identity.length;i++) family=(family*5+identity.charCodeAt(i))%6;
      const gatherStyle=lift*(1-sm((w-.53)/.20))*(stretch?.36:1);
      const height=[.04,-.14,.23,.1,-.08,-.21][family]*gatherStyle;
      q.footL[1]+=height;
      q.fyL+=gatherStyle*[.08,-.04,.14,-.12,.02,.06][family];
      const coil=[-.08,.12,-.035,.09,0,-.11][family]*gatherStyle;
      q.chestYaw+=coil; q.head-=coil;
      const set=[coil,height*.5,.06*gatherStyle];
      q.gHand=V.add(q.gHand,set); q.tHand=V.add(q.tHand,set);
      q.gHand=V.add(q.gHand,[.11*slot*lift,.06*slot*lift,0]);
      q.chestYaw+=lift*(stretch?.28:style);
      q.head-=lift*(stretch?.28:style);
      q.lean+=lift*(stretch?.12:.035);
    }
    // Sit into the drive leg, then lead with the belt before the shoulders unwind.
    if(!f && w>.36 && w<.93){
      const drive=sm((w-.36)/.24)*(1-sm((w-.6)/.33))*(stretch?.64:1);
      q.pelvis=V.add(q.pelvis,[0,-.085*drive,.105*drive]);
      q.hipYaw+=.105*drive;
      q.chestYaw-=.055*drive*(1-sm((w-.59)/.25));
      q.tilt-=.035*drive;
    }
    if(!f && !steady && w<.15){
      // Exhale into the set, then blend to the authored delivery well before release.
      const a=1-sm(w/.15), breath=a*Math.sin(time*2.25), rock=a*Math.sin(time*1.34);
      q.pelvis=V.add(q.pelvis,[.042*rock,.022*breath,0]);
      const lift=[.025*rock,.044*breath,.021*breath];
      q.gHand=V.add(q.gHand,lift); q.tHand=V.add(q.tHand,lift);
      q.nod=(q.nod||0)+.024*breath;
      const check=stretch?a*sm((Math.sin(time*1.8)-.35)/.65):0;
      q.head+=check*(ab.runners[0]?-.37:.29);
      q.chestYaw+=.018*rock;
    }
    return q;
  }

  function styleSwing(q,ab,st,load){
    if(st.swing==null) {
      const offset=(((ab.bi||0)%3)-1)*(1-sm(load));
      q.hand[1]+=.19*offset; q.az+=8*offset; q.lean+=.045*offset;
      q.footL=[q.footL[0]+.13*offset,q.footL[1],q.footL[2]];
    } else {
      const finish=sm((st.swing-.51)/.49);
      // Brace the front leg before contact. Fade back to the exact impact pose.
      const brace=sm(st.swing/.21)*(1-sm((st.swing-.21)/.19));
      q.pelvis=V.add(q.pelvis,[.06*brace,-.043*brace,0]);
      q.hipYaw+=.055*brace;
      const loft=st.bb?.ground ? -.68 : st.bb?.hr ? .48 : st.hit ? .07 : -.33;
      q.hand=[q.hand[0],q.hand[1]+finish*loft,q.hand[2]];
      q.el+=loft*finish*19;
      // The hitter extends through away pitches and turns sooner inside.
      const location=clamp(ab.pitch?.x||0,-1,1)*(ab.bh==="L"?-1:1);
      const turn=finish*(1-sm((st.swing-.85)/.15));
      q.chestYaw+=turn*(location*.09+(st.hit?.03:-.06));
      q.az+=turn*location*5;
      // After extension, the barrel carries on as the shoulders slow, then settles.
      if (!st.reducedMotion) {
        const carry = sm((st.swing-.65)/.21)*(1-sm((st.swing-.86)/.14));
        q.az+=carry*(st.hit ? 5 : 3);
        q.el+=carry*(st.bb?.ground ? -2 : 3);
        q.chestYaw+=carry*.035;
      }
      q.tilt+=turn*(st.bb?.ground?.065:-.025); q.lean-=loft*finish*.18;
      // Keep eyes down through impact. Let the barrel trail the hands briefly
      // on contact, then recover before the finish, including in slow motion.
      q.nod=lerp(q.nod||0,-loft*.47,finish);
      if(st.hit && !st.reducedMotion){
        const recoil=sm((st.swing-CONTACT)/.044)*(1-sm((st.swing-CONTACT-.044)/.105));
        q.az-=recoil*(st.bb?.ground?1.3:2.4);
      }
    }
  }

  function fieldAction(q,pl,i,time,base,state){
    // Read the ball off the bat before breaking. Fade before glove contact.
    if(i<7 && time<.46){
      const read=sm((time-.035-.012*(i%3))/.13)*(1-sm((time-.18)/.28))
        *(i===pl.who?sm((pl.grab-time)/.18):1);
      q.pelvis=V.add(q.pelvis,[0,-.11*read,0]);
      q.lean+=.075*read;
      q.nod=(q.nod||0)+(pl.air?-.16:.075)*read;
      q.gHand=V.add(q.gHand,[0,-.11*read,.14*read]);
    }
    const deep=i>=4 && i<=6;
    if(pl.hr){
      if(deep) q.nod=(q.nod||0)-.29*sm((time-.45)/.55)*(1-sm((time-3.2)/1.4));
      return;
    }
    const until=pl.grab-time;
    // Call off the other fielders, leaving the final approach free for the catch.
    if(deep && i===pl.who && pl.air && pl.out && pl.grab>2.3 && pl.how!=="dive"){
      const call=sm((time-.48)/.32)*(1-sm((time-1.1)/.38));
      if(call>0) q.tHand=V.lerp(q.tHand,[-1.35,5.88,.55],call);
    }
    if(i===pl.who && until>0 && until<.68){
      const read=Math.sin(Math.PI*until/.68);
      if(pl.air && pl.out) q.nod=-read*.44;
      else {
        const across=clamp((pl.spot[0]-state.at[0])*.32,-1,1);
        q.lean+=read*.19; q.tilt+=read*across*.15;
        q.gHand=V.add(q.gHand,[across*read*.64,-read*.29,0]);
      }
    }
    for(const t of pl.throws){
      const wind=t.rel-time, catchTime=time-t.arr;
      if(i===t.from && wind>0 && wind<.52){
        const step=Math.sin(Math.PI*wind/.52);
        if(i>=4 && i<=6){
          q.pelvis[1]+=.22*step; q.footR[1]+=.48*step; q.footL[1]+=.25*step;
        }else if(base===2) q.footR[1]+=.24*step;
      }
      // Trail leg carries through release, then the fielder regains balance.
      if(i===t.from && wind<0 && wind>-.36){
        const follow=Math.sin(-wind*Math.PI/.36)**2;
        q.footR[1]+=.16*follow;
        q.lean+=.042*follow;
      }
      // Show the cutoff a target before the throw, then get both hands ready.
      if(base===t.to && i!==t.from && time>pl.grab && wind>0){
        const signal=sm((time-pl.grab)/.22)*sm(wind/.18);
        q.tHand=V.lerp(q.tHand,[-1.48,5.3,.78],signal);
      }
      if(base===t.to && Math.abs(catchTime)<.3){
        const stretch=sm(1-Math.abs(catchTime)/.3);
        if(base!==4 && catchTime>0){
          const give=Math.sin(Math.PI*catchTime/.3)**2;
          q.pelvis[1]-=.085*give;
          q.gHand[2]-=.18*give;
        }
        if(base===4){q.pelvis[1]-=.44*stretch; q.gHand[1]-=.9*stretch; q.gHand[0]+=.46*stretch; q.kneeOut+=.15*stretch;}
      }
    }
  }

  /* ---------- between-pitch performances: what a batter or pitcher does in the intro shots ----------
     Each one is a list of keys over its own clock. They only ever play while no pitch is on its way, and they are
     blended back into the ordinary stance (world.js), so a swing or a delivery always starts from the same place. */
  const STAND = { pelvis:[0,3.1,-.1], hipYaw:.12, chestYaw:.12, lean:.09, tilt:0, footL:[.62,0,.04], footR:[-.64,0,-.06], fyL:.42, fyR:-.12,
    hand:[-.1,3.35,1], az:-50, el:62, head:.95, nod:0, kneeOut:.3, free:0, tHand:[-.9,2.9,.42], smile:0, brow:0, squint:0 };
  const B = (o) => ({ ...STAND, ...o });
  const BAT_ACTS = {
    // Both hands stay on the handle as the hitter checks the grip and lifts the barrel.
    setGrip: [[0,B({head:.54,hand:[-.2,3.54,.96]})],
      [.43,B({head:.14,nod:.46,lean:.16,hand:[.02,3.74,1.14],az:-37,el:38})],
      [.72,B({head:.12,nod:.44,lean:.17,hand:[.02,3.66,1.13],az:-48,el:51})],
      [1.05,B({head:.46,nod:.21,lean:.14,hand:[-.16,3.81,1.08],az:-66,el:56})],
      [1.5,B({head:.91,squint:.3,hand:[-.46,4.06,.93],az:-116,el:60})],
      [2.1,B({head:.95,hand:[-.51,4.26,.82],az:-146,el:49})]],
    // leans over and raps the plate twice with the end of the bat
    tap: [[0,B({head:.5})],[.42,B({pelvis:[0,2.86,-.3],lean:.52,hand:[.2,2.86,1.42],az:6,el:-44,head:.1,nod:.22,brow:.5})],
      [.6,B({pelvis:[0,2.8,-.32],lean:.58,hand:[.2,2.5,1.5],az:4,el:-64,head:.08,nod:.26,brow:.5})],
      [.84,B({pelvis:[0,2.86,-.3],lean:.52,hand:[.24,2.92,1.42],az:8,el:-42,head:.12,nod:.22,brow:.6})],
      [1.02,B({pelvis:[0,2.8,-.32],lean:.58,hand:[.26,2.5,1.5],az:6,el:-64,head:.1,nod:.26,brow:.6})],
      [1.5,B({hand:[.1,3.6,1.12],az:-20,el:40,head:1.1,brow:.8,squint:.2})],[2.1,B({hand:[-.7,4.1,.7],az:-100,el:58,head:1.45,brow:.9,squint:.25})]],
    // settles the helmet with the top hand, the bat hanging from the other
    helmet: [[0,B({free:.6,hand:[.62,3,.72],az:35,el:-50,tHand:[-.8,3.3,.7]})],
      [.5,B({free:1,hand:[.66,2.92,.66],az:38,el:-58,tHand:[.12,5.62,.72],head:.5,nod:.12})],
      [.78,B({free:1,hand:[.66,2.92,.66],az:38,el:-58,tHand:[.15,5.5,.74],head:.56,nod:.24})],
      [1.05,B({free:1,hand:[.66,2.94,.66],az:38,el:-56,tHand:[.12,5.6,.72],head:.6,nod:.06,smile:.25})],
      [1.6,B({free:.7,hand:[.5,3.3,.8],az:10,el:0,tHand:[-.4,4,.95],head:1.2,smile:.35})],[2.1,B({hand:[-.7,4.1,.7],az:-100,el:58,head:1.45,smile:.2})]],
    // the bat held straight up at arm's length, the other hand tugging the sleeve
    sleeve: [[0,B({free:.4,hand:[.5,3.6,1],az:60,el:40})],[.5,B({free:1,hand:[1.66,4.3,.2],az:80,el:80,tHand:[.62,4.5,.62],head:1.05,lean:.03})],
      [.8,B({free:1,hand:[1.68,4.34,.2],az:80,el:84,tHand:[.5,4.62,.66],head:1.15,lean:.03,brow:.3})],
      [1.1,B({free:1,hand:[1.66,4.3,.2],az:80,el:78,tHand:[.64,4.5,.62],head:1.2,lean:.03,brow:.4})],
      [1.7,B({free:.4,hand:[.9,4.3,.7],az:60,el:70,head:1.4,brow:.6,squint:.2})],[2.1,B({hand:[-.7,4.1,.7],az:-100,el:58,head:1.45,brow:.6})]],
    // points the barrel out over the fence
    call: [[0,B({free:.6,hand:[.6,3.4,.9],az:60,el:0})],[.55,B({free:1,hand:[1.42,4.5,.82],az:86,el:17,tHand:[-.92,3.15,.34],head:1.32,nod:-.1,lean:-.03,smile:.5})],
      [1.35,B({free:1,hand:[1.46,4.56,.8],az:88,el:21,tHand:[-.92,3.15,.34],head:1.36,nod:-.14,lean:-.05,smile:1})],
      [2.1,B({hand:[-.7,4.1,.7],az:-60,el:58,head:1.45,smile:.6})]],
    // studies the barrel, then looks up
    barrel: [[0,B({head:.3})],[.5,B({hand:[.16,4.1,1.32],az:-6,el:84,head:.12,nod:-.06,lean:.05,brow:.4})],
      [1.2,B({hand:[.16,4.2,1.3],az:-6,el:86,head:.1,nod:-.13,lean:.03,brow:.5,squint:.3})],
      [1.6,B({hand:[.1,4.1,1.24],az:-14,el:80,head:1.3,brow:1,squint:.35})],[2.1,B({hand:[-.7,4.1,.7],az:-100,el:58,head:1.45,brow:1,squint:.3})]],
    // bat on the shoulder, eyes shut, one long breath
    breath: [[0,B({hand:[-.5,4.3,.82],az:-150,el:48,head:.8})],[.7,B({pelvis:[0,3.18,-.12],lean:-.02,hand:[-.5,4.42,.8],az:-150,el:50,head:.75,nod:-.2,squint:1,brow:-.6})],
      [1.45,B({pelvis:[0,3.04,-.1],lean:.15,hand:[-.5,4.26,.86],az:-150,el:47,head:.9,nod:.16,squint:.9,brow:0,smile:-.2})],
      [1.75,B({hand:[-.55,4.28,.82],az:-145,el:49,head:1.35,brow:.8,squint:.2,smile:-.4})],[2.1,B({hand:[-.7,4.1,.7],az:-120,el:52,head:1.45,brow:.9,squint:.2,smile:-.4})]],
    // bat on the shoulder, staring the pitcher down
    glare: [[0,B({hand:[-.5,4.3,.82],az:-150,el:48,head:.6,nod:.2})],[.55,B({hand:[-.5,4.32,.82],az:-150,el:48,head:1.05,nod:.1,brow:.7,smile:-.5})],
      [1.3,B({hand:[-.5,4.32,.82],az:-152,el:49,head:1.3,nod:.06,tilt:-.05,brow:1.2,squint:.45,smile:-.9})],
      [2.1,B({hand:[-.7,4.1,.7],az:-125,el:52,head:1.45,nod:0,brow:1.2,squint:.45,smile:-.9})]],
  };
  const ARM_STAND = { pelvis:[0,3.15,0], hipYaw:0, chestYaw:0, lean:.08, tilt:0, footL:[.45,0,-.1], footR:[-.45,0,0], fyL:0, fyR:0, gHand:[.34,4.02,1.15], tHand:[-.05,4.15,.8], head:0, nod:0, kneeOut:.3, smile:0, brow:0, squint:0 };
  const A = (o) => ({ ...ARM_STAND, ...o });
  const ARM_ACTS = {
    // Eyes lead the shoulders on a pickoff look. Keep the feet planted.
    checkRunner: [[0,A({lean:.16})],
      [.38,A({head:.52,chestYaw:.08,lean:.18,squint:.32})],
      [.76,A({head:.83,chestYaw:.22,hipYaw:.06,lean:.18,squint:.45})],
      [1.1,A({head:.68,chestYaw:.2,lean:.16})],
      [1.48,A({head:.06,chestYaw:.07,lean:.13})],
      [1.8,A({nod:.14,brow:.75})],[2.2,A({})]],
    // Exhale, drop the glove and gather the hands again at the letters.
    reset: [[0,A({})],
      [.55,A({pelvis:[.09,3.09,0],gHand:[.63,3.26,.96],tHand:[-.66,3.06,.6],lean:.19,nod:.3})],
      [1,A({pelvis:[.07,3.1,0],gHand:[.5,3.46,1.1],tHand:[-.38,3.34,.82],lean:.16,nod:.19})],
      [1.6,A({gHand:[.18,4.2,1],tHand:[-.12,4.12,.82],squint:.36})],[2.2,A({})]],
    // bends in for the sign, ball hidden behind the back, and nods
    sign: [[0,A({lean:.3,gHand:[.72,3.5,.92],tHand:[-.72,3.3,-.3]})],[.5,A({pelvis:[0,2.96,-.2],lean:.66,gHand:[.74,3.02,1.08],tHand:[-.5,3.12,-.72],nod:-.3,brow:.8,squint:.35})],
      [1.05,A({pelvis:[0,2.95,-.2],lean:.67,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.3,brow:1.1,squint:.5,smile:-.6})],
      [1.25,A({pelvis:[0,2.95,-.2],lean:.67,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.02,brow:1.1,squint:.5,smile:-.6})],
      [1.45,A({pelvis:[0,2.95,-.2],lean:.66,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.3,brow:1.1,squint:.4,smile:-.4})],
      [1.75,A({pelvis:[0,3.04,-.1],lean:.36,gHand:[.62,3.5,1.1],tHand:[-1.12,3.2,.12],nod:-.1,brow:1,squint:.35,smile:-.4})],
      [2.2,A({lean:.12,brow:1,squint:.3,smile:-.4})]],
    // works the ball in both hands, looking down, then up from under the cap
    rub: [[0,A({nod:.34,gHand:[.38,3.63,1.3],tHand:[.02,3.86,1.06]})],[.3,A({nod:.38,gHand:[.45,3.59,1.36],tHand:[-.1,3.98,1.08],tilt:.03})],[.6,A({nod:.38,gHand:[.35,3.67,1.31],tHand:[.08,3.82,1.06],tilt:-.03})],
      [.9,A({nod:.36,gHand:[.45,3.59,1.36],tHand:[-.1,3.98,1.08],tilt:.03,brow:.5})],[1.35,A({nod:.05,brow:1.1,squint:.4,smile:-.5})],[2.2,A({nod:0,brow:1.2,squint:.45,smile:-.7})]],
    // strike three: spins off with a low fist pump and a shout
    pump: [[0,A({gHand:[.5,3.9,.9],tHand:[-.75,3.6,.7]})],[.28,A({pelvis:[0,2.92,-.05],lean:.3,tHand:[-1.02,4.5,.75],gHand:[.8,3.6,.75],kneeOut:.5,brow:.8,squint:.4,smile:.3})],
      [.5,A({pelvis:[0,2.7,-.1],lean:.46,tHand:[-.86,2.95,.95],gHand:[.86,3.1,.8],nod:-.1,kneeOut:.7,footL:[.8,0,.3],footR:[-.7,0,-.2],brow:1.1,squint:.6,smile:1})],
      [.72,A({pelvis:[0,2.78,-.1],lean:.4,tHand:[-.92,3.3,.95],gHand:[.86,3.1,.8],kneeOut:.65,footL:[.8,0,.3],footR:[-.7,0,-.2],brow:1.1,squint:.6,smile:1})],
      [.94,A({pelvis:[0,2.7,-.1],lean:.46,tHand:[-.86,2.95,.95],gHand:[.86,3.1,.8],kneeOut:.7,footL:[.8,0,.3],footR:[-.7,0,-.2],brow:1.1,squint:.5,smile:.9})],
      [1.7,A({gHand:[.5,3.82,1.2],tHand:[-.95,2.95,.3],brow:.6,squint:.2,smile:.5})],[2.4,A({gHand:[.43,3.84,1.3],tHand:[-.4,3.95,.9],brow:.4,smile:.3})]],
    // points up at the sky, then taps his chest with the glove
    sky: [[0,A({tHand:[-.7,3.6,.7]})],[.45,A({tHand:[-.5,6.35,.45],gHand:[.7,3.1,.6],nod:-.35,lean:-.04,smile:.3})],[1.1,A({tHand:[-.48,6.4,.42],gHand:[.7,3.1,.6],nod:-.38,lean:-.05,smile:.4})],
      [1.6,A({tHand:[-.95,2.95,.3],gHand:[.12,4.35,.72],nod:.12,smile:.3})],[1.85,A({tHand:[-.95,2.95,.3],gHand:[.2,4.3,.95],nod:.1,smile:.3})],[2.05,A({tHand:[-.95,2.95,.3],gHand:[.12,4.35,.72],nod:.05,smile:.3})],[2.6,A({smile:.2})]],
    // tugs the bill of the cap down
    cap: [[0,A({tHand:[-.6,3.9,.7]})],[.5,A({tHand:[-.2,5.74,.74],nod:.05})],[.8,A({tHand:[-.2,5.58,.78],nod:.2,brow:.6})],[1.05,A({tHand:[-.22,5.5,.78],nod:.16,brow:.9,squint:.3})],
      [1.6,A({brow:1.1,squint:.4,smile:-.2})],[2.2,A({brow:1.1,squint:.4,smile:-.3})]],
  };
  // the walk in from the on-deck circle: bat on the lead shoulder, the free arm swinging
  function strollPose(ph) {
    const q=runPose(ph,.1), sway=Math.sin(ph);
    const low=(f)=>[f[0],f[1]*.42,f[2]];
    return { ...q, footL:low(q.footL), footR:low(q.footR), pelvis:[q.pelvis[0]+.05*sway,3.06+.03*Math.cos(2*ph),0], lean:.03, tilt:.03*sway, hand:[.8,4.2+.03*Math.cos(2*ph),.9], az:176, el:46, free:1,
      tHand:[-.92,2.92,.12-.42*Math.sin(ph)], head:.22, nod:-.02, smile:.35, brow:.35, squint:.12, stride:0 };
  }
  const actPose=(who,name,t)=>keyed((who==="arm" ? ARM_ACTS : BAT_ACTS)[name],t);
  root.DingersMotion={afterSwing, resettle, gaveItUp, onMound, moundDrop, BAT_ACTS, ARM_ACTS, actPose, strollPose, lerpPose, ik, armIK, armDepth, solidBody, clearHand, torsoShape, gripFor, GATHER, STRETCH, CONTACT, SWEET, batDir, batterPose, PF, pitcherPose, readyPose, gaitOf, underAt, advanceGait, runPose, leapPose, catchPose, reachPose, divePose, throwPose, RECV, slide, slidePose, popPose, catcherPose, umpPose, umpCall, UMP_CALLS, deliver, styleSwing, fieldAction};
})(self);
