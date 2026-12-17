/* Dingers 3D: the ballpark, the players, the broadcast camera and the effects.
   Coordinates: the game rules (sim.js) use feet with x across (first-base side +), y toward the mound, z up.
   The renderer uses x across, y up, z toward the camera, so a rules point (x, fwd, up) sits at [x, up, -fwd]. */
(function (root) {
  "use strict";
  const { V, M, segment, G, box, lathe, sphere, cyl, quad, plane, xform, merge, tint, Renderer } = root.DGL;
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
  // an elbow that never folds into the chest: the elbow can sit anywhere on a circle around the shoulder-to-hand line,
  // so try points around it and take the one nearest the preferred direction that keeps the arm outside the torso
  function armIK(sh, hd, pole, spine, u, l, f) {
    const base = ik(sh, hd, 1.02, 0.98, pole);
    let d = V.sub(hd, sh); const L = V.len(d); if (L < 0.05) return base;
    d = V.mul(d, 1 / L);
    const c = V.add(sh, V.mul(d, V.dot(V.sub(base, sh), d))), rv = V.sub(base, c), h = V.len(rv);
    if (h < 0.04) return base;
    const e1 = V.mul(rv, 1 / h), e2 = V.cross(d, e1);
    const inside = (p) => { // how far a point of the arm (radius ~.17) sits inside the chest
      const r = V.sub(p, spine), ay = V.dot(r, u); if (ay < -.1 || ay > 1.76) return 0;
      const x = V.dot(r, l) / 0.83, z = V.dot(r, f) / 0.63, e = Math.sqrt(x * x + z * z);
      return e < 1 ? 1 - e : 0;
    };
    const hand = hd, score = (el) => {
      let s = 0;
      for (let t = 0.25; t <= 1.001; t += 0.15) s += inside(V.lerp(sh, el, t));
      for (let t = 0.2; t <= 0.81; t += 0.2) s += inside(V.lerp(el, hand, t));
      return s;
    };
    let best = base, bs = score(base) * 20; if (bs === 0) return base;
    for (let i = 1; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, el = V.add(c, V.add(V.mul(e1, Math.cos(a) * h), V.mul(e2, Math.sin(a) * h)));
      const sc = score(el) * 20 + (1 - Math.cos(a));
      if (sc < bs) { bs = sc; best = el; }
    }
    return best;
  }
  const CONTACT = 0.42, SWEET = 2.33; // how far into the swing the bat meets the ball, and how far up the bat (ft from the hands)
  const batDir = (az, el) => [Math.sin(az * D2R) * Math.cos(el * D2R), Math.sin(el * D2R), Math.cos(az * D2R) * Math.cos(el * D2R)];

  // batter (right-handed, local: +z = facing the plate, +x = toward the pitcher)
  const B_STANCE = { pelvis: [-0.1, 2.95, -0.2], hipYaw: 0, chestYaw: -0.2, lean: 0.34, tilt: -0.05, footL: [1.0, 0, 0.05], footR: [-1.15, 0, -0.05], fyL: 0.35, fyR: 0.1,
    hand: [-1.06, 4.38, 0.62], az: -120, el: 55, head: 1.5, kneeOut: 0.5 };
  function batterPose(load, sw, pz) {
    const L = Object.assign({}, B_STANCE);
    const ld = sm(load), lift = Math.sin(sm((load - 0.15) / 0.7) * Math.PI);
    // hands off the back shoulder, a little in front; the load takes them back. The eyes stay on the pitcher
    L.hand = [-1.06 - 0.21 * ld, 4.38, 0.62 - 0.39 * ld]; L.chestYaw = -0.2 - 0.18 * ld; L.az = -120 - 8 * ld; L.head = 1.5 + 0.18 * ld;
    L.footL = [1.0 - 0.15 * lift + 0.35 * ld, 0.45 * lift, 0.05]; L.pelvis = [-0.1 - 0.1 * lift + 0.05 * ld, 2.95 - 0.05 * ld, -0.2];
    if (sw == null) return L;
    const u = clamp(sw, 0, 1);
    const hz = 3.75 + (pz - 2.5) * 0.55, el = -6 - (2.5 - pz) * 14;
    // Lead foot braces while the hips open. Delay the barrel until the
    // hands clear the back shoulder, then extend through the same contact tick.
    const planted = {...L, footL:[1.35,0,.05], fyL:.63};
    const keys = [
      [0,L],
      [.19,{...planted,pelvis:[.04,2.84,-.16],hipYaw:.48,chestYaw:-.06,
        footR:[-1.13,.05,-.04],fyR:.55,hand:[-.85,4.18,.96],az:-101,el:36,head:1.42}],
      [.32,{...planted,pelvis:[.18,2.83,-.12],hipYaw:.88,chestYaw:.46,
        footR:[-1.06,.13,.01],fyR:1,hand:[-.29,lerp(4.06,hz,.58),1.29],az:-68,el:el+15,head:.88}],
      [CONTACT,{...planted,pelvis:[.25,2.85,-.1],hipYaw:1.1,chestYaw:.95,lean:.38,
        footR:[-1,.19,.05],fyR:1.2,hand:[.35,hz,1.1],az:0,el,head:.31}],
      [.61,{...planted,pelvis:[.35,2.91,-.08],hipYaw:1.31,chestYaw:1.54,lean:.28,
        footR:[-.96,.23,.09],fyR:1.39,hand:[1.54,lerp(hz,4.65,.68),.74],az:78,el:14,head:-.32}],
      [1,{...planted,pelvis:[.35,2.95,-.05],hipYaw:1.4,chestYaw:2.06,lean:.2,
        footR:[-.91,.25,.12],fyR:1.48,hand:[.46,5.39,-.56],az:160,el:30,head:-.49}],
    ];
    const pose=keyed(keys,u);
    pose.tuck=sm(u/.3)*(1-sm((u-.35)/.28));
    return pose;
  }
  // pull the bat's sweet spot onto the ball through the contact window, so the barrel and the ball occupy the same point
  function meetBall(q, u, ball) {
    if (!ball || u == null) return q;
    const k = 1 - clamp(Math.abs(u - 0.46) / 0.2, 0, 1);
    if (k <= 0) return q;
    const hand0 = q.hand, to = V.sub(ball, hand0), dist = V.len(to);
    if (dist < 0.15) return q;
    const dirWant = V.mul(to, 1 / dist);
    const hand = V.lerp(hand0, V.sub(ball, V.mul(dirWant, SWEET)), k);
    const d = V.norm(V.sub(ball, hand));
    q.hand = hand;
    q.el = Math.asin(clamp(d[1], -1, 1)) / D2R;
    q.az = Math.atan2(d[0], d[2]) / D2R;
    return q;
  }
  // pitcher (right-handed, local: +z = toward home, +x = glove side)
  const PK = [
    [0, { pelvis: [0, 3.15, 0], hipYaw: 0, chestYaw: 0, lean: 0.08, tilt: 0, footL: [0.45, 0, -0.1], footR: [-0.45, 0, 0.0], fyL: 0, fyR: 0, gHand: [0.15, 4.55, 0.55], tHand: [-0.05, 4.5, 0.55], head: 0, kneeOut: 0.3 }],
    [0.18, { pelvis: [0, 3.15, 0], hipYaw: -0.3, chestYaw: -0.3, lean: 0.05, tilt: 0, footL: [0.3, 0, 0.1], footR: [-0.4, 0, -0.1], fyL: -0.4, fyR: -1.3, gHand: [0.15, 4.7, 0.45], tHand: [0, 4.65, 0.45], head: 0.3, kneeOut: 0.3 }],
    [0.52, { pelvis: [-0.1, 3.3, -0.1], hipYaw: -1.35, chestYaw: -1.45, lean: 0.0, tilt: 0.08, footL: [0.1, 1.85, 0.35], footR: [-0.35, 0, -0.1], fyL: -1.2, fyR: -1.5, gHand: [0.05, 4.8, 0.35], tHand: [-0.1, 4.75, 0.3], head: 1.35, kneeOut: 0.6 }],
    // Separate the hands and sweep the throwing hand down before cocking the arm.
    [.68, { pelvis: [-.08,3.02,1.02], hipYaw:-1.22,chestYaw:-1.43,lean:.05,tilt:0,
      footL:[.23,.74,2.98],footR:[-.4,0,-.06],fyL:-.84,fyR:-1.48,
      gHand:[.78,4.58,2.55],tHand:[-1.2,3.31,-.62],head:1.37,kneeOut:.48 }],
    [0.8, { pelvis: [0, 2.75, 2.4], hipYaw: -0.75, chestYaw: -1.35, lean: 0.12, tilt: -0.1, footL: [0.3, 0, 5.0], footR: [-0.45, 0, 0.1], fyL: -0.2, fyR: -1.4, gHand: [1.0, 5.0, 3.6], tHand: [-1.8, 5.0, 0.6], head: 1.25, kneeOut: 0.4 }],
    [0.92, { pelvis: [0, 2.7, 3.0], hipYaw: -0.1, chestYaw: -0.6, lean: 0.3, tilt: -0.15, footL: [0.3, 0, 5.1], footR: [-0.5, 0.2, 0.6], fyL: 0, fyR: -1.0, gHand: [0.8, 4.4, 3.9], tHand: [-1.4, 6.1, 1.9], head: 0.5, kneeOut: 0.4 }],
    [1, { pelvis: [0, 2.6, 3.4], hipYaw: 0.25, chestYaw: 0.45, lean: 0.6, tilt: -0.1, footL: [0.3, 0, 5.1], footR: [-0.55, 0.45, 1.0], fyL: 0.1, fyR: -0.6, gHand: [0.6, 3.9, 3.9], tHand: [-1.3, 5.9, 5.4], head: 0, kneeOut: 0.4 }],
  ];
  const PF = [
    [0, PK[PK.length - 1][1]],
    [.16,{pelvis:[0,2.53,3.7],hipYaw:.36,chestYaw:.73,lean:.85,tilt:-.07,
      footL:[.3,0,5.1],footR:[-.61,1.28,1.57],fyL:.13,fyR:-.4,
      gHand:[.58,3.59,3.92],tHand:[-.26,4.26,6.12],head:-.21,kneeOut:.4}],
    [0.4, { pelvis: [0, 2.5, 3.9], hipYaw: 0.4, chestYaw: 0.8, lean: 0.95, tilt: 0, footL: [0.3, 0, 5.1], footR: [-.49,1.95,2.64], fyL: 0.3, fyR: 0.2, gHand: [0.4, 3.4, 4.0], tHand: [0.9, 2.9, 5.0], head: 0, kneeOut: 0.4 }],
    [1, { pelvis: [-0.1, 2.75, 4.3], hipYaw: 0, chestYaw: 0, lean: 0.45, tilt: 0, footL: [0.7, 0, 5.0], footR: [-0.8, 0, 4.4], fyL: 0.2, fyR: -0.2, gHand: [0.5, 3.6, 5.2], tHand: [-0.4, 3.5, 5.0], head: 0, kneeOut: 0.5 }],
  ];
  // One curve through release keeps the throwing arm moving into the finish.
  const delivery = PK.concat(PF.slice(1).map(([t,q])=>[1+t*.48,q]));
  function pitcherPose(w, f) {
    const pose = keyed(delivery, f>0 ? 1+f*.48 : w);
    const transfer = Math.sin(Math.PI * sm((w - 0.52) / 0.48));
    const [x,y,z] = pose.pelvis;
    return { ...pose, pelvis: [x + 0.13 * transfer, y, z], tilt: pose.tilt - 0.045 * transfer };
  }
  if (/[?&]debug\b/.test(location.search)) self.__poses = { Person, runPose, batterPose, pitcherPose, readyPose, catcherPose, umpPose, batDir, ik };
  if (/[?&]debug\b/.test(location.search)) setTimeout(() => { self.__decals = { chestDecal, capDecal }; });
  function readyPose(t, crouch) { // infielders and outfielders
    const b = Math.sin(t * 1.7) * 0.04, c = crouch || 0;
    return { pelvis: [0, 2.75 - 0.35 * c + b, -0.1], hipYaw: 0, chestYaw: 0, lean: 0.35 + 0.3 * c, tilt: 0, footL: [0.95, 0, 0], footR: [-0.95, 0, 0], fyL: 0.3, fyR: -0.3,
      gHand: [0.55, 2.55 - 0.2 * c, 0.75], tHand: [-0.55, 2.55 - 0.2 * c, 0.75], head: 0, kneeOut: 0.6 };
  }
  // One foot bears weight for 31% of the stride. Match the ground speed
  // during support, then fold the heel up before the knee comes through.
  function gaitOf(k) { return {cycle:lerp(6,12,clamp(k,0,1))}; }
  function advanceGait(ph,dist,k) { return ph+TAU*dist/gaitOf(k).cycle; }
  function footGait(ph,k) {
    const t=ph/TAU-Math.floor(ph/TAU), stance=.31, A=gaitOf(k).cycle*stance/2;
    if(t<stance) return {y:.02,z:A*(1-2*t/stance)};
    const v=(t-stance)/(1-stance), lift=Math.sin(Math.PI*v);
    return {y:.02+lift*lift*(.53+1.09*k)*(1.7-1.36*v),
      z:A*(2*sm(v)-1)-.66*Math.sin(TAU*v)};
  }
  function runPose(ph,k,bank=0) {
    const fL=footGait(ph,k), fR=footGait(ph+Math.PI,k);
    const drive=Math.cos(ph+.6)*k, rise=Math.sin(ph-.94)**2;
    const hand=(side,d)=>[side*(.97-.24*d),3.57+.57*d+.46*d*d,.61+1.18*d];
    return {pelvis:[.07*Math.sin(ph)*k+.32*bank,2.83+.19*rise*k,0], hipYaw:-.19*drive, chestYaw:.26*drive,
      lean:.11+.17*k,tilt:.045*drive+bank,footL:[.32,fL.y,fL.z],footR:[-.32,fR.y,fR.z],
      fyL:.05,fyR:-.05,gHand:hand(1,-drive),tHand:hand(-1,drive),head:-.22*drive+.54*bank,kneeOut:.12};
  }
  // a leap at the wall: u 0 is the last stride, 1 is full stretch, glove above the padding
  function leapPose(u) {
    const k = clamp(u, 0, 1);
    return { pelvis: [0, 3.05 + 2.5 * k, 0.15 * k], hipYaw: 0, chestYaw: 0, lean: -0.1 - 0.12 * k, tilt: 0,
      footL: [0.38, 0.15 + 3.1 * k, 0.2 - 0.5 * k], footR: [-0.36, 0.1 + 2.5 * k, -0.45 - 0.4 * k], fyL: -0.5, fyR: 0.7,
      gHand: [0.28, 6.4 + 4.6 * k, 1.05 + 0.35 * k], tHand: [-0.15, 5.4 + 2.4 * k, 0.7], head: -0.35 * k, kneeOut: 0.25 };
  }
  // fielding the ball: a catch above the head, a scoop low in front, or a throw (u: 0 arm back to 1 follow-through)
  function catchPose(high) {
    return high ? { pelvis: [0, 3.0, 0], hipYaw: 0, chestYaw: 0, lean: -0.05, tilt: 0, footL: [0.55, 0, 0.35], footR: [-0.55, 0, -0.3], fyL: 0.1, fyR: -0.2, gHand: [0.35, 6.55, 0.85], tHand: [-0.05, 6.0, 0.9], head: 0, kneeOut: 0.3 }
      : { pelvis: [0, 1.95, -0.25], hipYaw: 0, chestYaw: 0, lean: 1.0, tilt: 0, footL: [1.05, 0, 0.35], footR: [-1.05, 0, -0.1], fyL: 0.4, fyR: -0.4, gHand: [0.3, 0.55, 1.75], tHand: [-0.15, 0.8, 1.6], head: -0.1, kneeOut: 0.9 };
  }
  function throwPose(u) {
    return keyed([
      [0, { pelvis: [0, 2.9, 0], hipYaw: -1.2, chestYaw: -1.35, lean: 0.05, tilt: 0.05, footL: [0.4, 0, 1.4], footR: [-0.45, 0, -0.4], fyL: -0.3, fyR: -1.3, gHand: [0.9, 4.9, 1.5], tHand: [-1.6, 5.1, -0.9], head: 1.3, kneeOut: 0.4 }],
      [0.55, { pelvis: [0, 2.8, 0.5], hipYaw: -0.2, chestYaw: -0.1, lean: 0.35, tilt: -0.1, footL: [0.4, 0, 1.6], footR: [-0.45, 0.3, 0.1], fyL: -0.1, fyR: -0.8, gHand: [0.7, 3.9, 1.0], tHand: [-0.5, 5.6, 1.9], head: 0.2, kneeOut: 0.4 }],
      [1, { pelvis: [0, 2.7, 0.8], hipYaw: 0.3, chestYaw: 0.5, lean: 0.7, tilt: -0.1, footL: [0.4, 0, 1.6], footR: [-0.5, 0.6, 0.9], fyL: 0, fyR: -0.4, gHand: [0.5, 3.4, 0.9], tHand: [0.6, 2.9, 1.9], head: 0, kneeOut: 0.4 }],
    ], u);
  }
  // taking a throw at the bag: a stretch toward it, glove out in front
  const RECV = { pelvis: [0, 2.75, 0.3], hipYaw: 0, chestYaw: 0, lean: 0.35, tilt: 0, footL: [0.45, 0, 1.5], footR: [-0.35, 0, -0.5], fyL: 0.1, fyR: -0.4, gHand: [0.3, 4.3, 2.15], tHand: [-0.35, 3.8, 1.3], head: 0, kneeOut: 0.4 };
  // the same pose moved along the way he faces (the pitcher ends his delivery in front of the rubber)
  const slide = (q, dz) => Object.assign({}, q, Object.fromEntries(["pelvis", "footL", "footR", "gHand", "tHand"].map((k) => [k, [q[k][0], q[k][1], q[k][2] + dz]])));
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
  // the word across the jersey, in the club's style: a flowing script with an underline tail, or arched block capitals.
  // Generic lettering only: no club logo is copied
  const OLD = "'Old English Text MT','Goudy Text MT','Lucida Blackletter',Georgia,'Times New Roman',serif";
  const SCRIPT = "'Snell Roundhand','Brush Script MT','Segoe Script','Lucida Handwriting',cursive";
  function chestDecal(word, fill, edge, style) {
    const c = canvas(512, 160), x = c.getContext("2d"), w = String(word || "").slice(0, 14);
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    if (style === "o") { // one big old-style letter (Detroit's home chest)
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
    const c = canvas(128, 64), x = c.getContext("2d");
    x.font = `800 52px ${DISPLAY}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f2efe4"; x.fillText(t, 64, 34); return c;
  }

  function signCanvas(t, accent) { // a wall sign: dark board, a colour band on the left, pale condensed lettering sized to fit
    const c = canvas(1024, 192), x = c.getContext("2d");
    x.fillStyle = "#03050a"; x.fillRect(0, 0, 1024, 192); // very dark: the park's floodlights brighten it a lot
    x.fillStyle = accent; x.fillRect(0, 0, 54, 192); x.fillRect(54, 176, 970, 16);
    x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 6; x.strokeRect(3, 3, 1018, 186);
    let fs = 112; x.font = `800 ${fs}px ${DISPLAY}`; while (x.measureText(t).width > 900 && fs > 40) { fs -= 4; x.font = `800 ${fs}px ${DISPLAY}`; }
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f2efe4"; x.fillText(t, 54 + 970 / 2, 90); return c;
  }

  /* ---------- the stage ---------- */
  function Stage(cv) {
    this.cv = cv;
    this.r = new Renderer(cv);
    this.items = []; this.time = 0; this.excite = 0; this.parts = [];
    this.pts = new Float32Array(8 * 6000); this.nPts = 0;
    this.light = {
      horizon: [.14,.07,.055],
      // warm stadium key from the first-base side, cool sky fill from behind the plate
      dir: V.norm([0.46, -0.84, -0.28]), col: [2.55, 2.12, 1.55],
      dir2: V.norm([-0.22, -0.42, 0.88]), col2: [0.62, 0.74, 1.05],
      sky: [0.24, 0.30, 0.46], gnd: [0.18, 0.12, 0.07], fog: [0.04, 0.048, 0.085], fogD: 0.00092,
      shadowBox: { center: P(0, 45, 0), ext: 105 },
    };
    this.cam = { eye: P(0, -14, 8.2), at: P(0, 45, 3.2), fov: 26 };
    this.shotState = null; this.teamA = [0.2, 0.3, 0.6]; this.teamB = [0.9, 0.7, 0.2];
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
  SP.setPark = function (id) {
    id = id || null;
    if (id === (this.park || null)) return;
    this.park = id;
    // Horizon glow is reflected by cloud bases and distance haze.
    this.light.horizon = ({
      prairie:[.34,.129,.048], harbor:[.09,.18,.28], mill:[.26,.095,.065],
      canyon:[.37,.12,.09], ivy:[.14,.095,.20], bay:[.205,.135,.27],
      railyard:[.27,.16,.059], lakeside:[.065,.19,.23]
    })[id] || [.14,.07,.055];
    this.light.fog = V.add([.026,.034,.073], V.mul(this.light.horizon,.13));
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
    this.buildOutfield();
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
      helmet: r.mesh(lathe([[0.49, -0.12], [0.5, 0.05], [0.47, 0.25], [0.36, 0.42], [0.2, 0.5], [0.001, 0.52]], 22)),
      cap: r.mesh(lathe([[0.4, -0.02], [0.41, 0.12], [0.36, 0.3], [0.2, 0.4], [0.001, 0.42]], 18)),
      bat: r.mesh(lathe([[0.001, 0], [0.085, 0], [0.09, 0.04], [0.05, 0.09], [0.045, 0.9], [0.06, 1.45], [0.105, 2.15], [0.112, 2.7], [0.1, 2.8], [0.001, 2.81]], 16)),
      // a broken bat: the handle he keeps, and the barrel (centred on its own middle) that spins away
      batHandle: r.mesh(lathe([[0.001, 0], [0.085, 0], [0.09, 0.04], [0.05, 0.09], [0.045, 0.82], [0.03, 0.95], [0.012, 1.12], [0.001, 1.18]], 12)),
      batBarrel: r.mesh(lathe([[0.001, -1.02], [0.02, -0.96], [0.04, -0.78], [0.06, -0.5], [0.105, 0.2], [0.112, 0.75], [0.1, 0.85], [0.001, 0.86]], 14)),
      ball: r.mesh(sphere(1, 24, 14)),
      head: r.mesh(headGeo()), distantHead: r.mesh(headGeo(32,24)),
      flap: r.mesh(flapGeo()), ear: r.mesh(earGeo()), hair: r.mesh(hairGeo()),
      neck: r.mesh(lathe([[0.001, -0.05], [1.35, -0.02], [1.15, 0.15], [1.0, 0.4], [0.96, 0.75], [1.04, 1.0], [0.001, 1.02]], 18)),
      hand: r.mesh(handGeo()), shoe: r.mesh(shoeGeo()), ...(() => { const g = mittGeo(); return { mitt: r.mesh(g), mittM: r.mesh(mirrorG(g)), cmitt: r.mesh(catcherMittGeo()) }; })(), maskG: r.mesh(maskGeo()), bill: r.mesh(billGeo()), chestG: r.mesh(chestGeo()),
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
    // A canvas rosin bag on the back slope of the mound.
    this.add(m.sphere, white, M.trs(P(-1.6, 62.2, 0.83), 0.42, [0.26, 0.095, 0.16]), true);
    this.wallMat = this.wallMat || mat({ mode: 5, col: [0.05, 0.2, 0.13], p: [1, 0, 0, 0], spec: 0.1 });
    // the outfield follows the day's ballpark (parks.js). setPark throws these pieces away and builds them again
    const wallAt = (a) => { a = clamp(a, -45, 45); return this.park ? S.parks.simWall(this.park, a) : S.wall(a); };
    const hgtAt = (a) => (this.park ? S.parks.height(this.park, clamp(a, -45, 45)) : 10);
    const seatAt = (a) => Math.max(13, hgtAt(a) + 3); // the front row sits above the wall
    // on the waterfront (and up in the mountains) the outfield seats drop low, so the view beyond them shows
    const DIP = { harbor: [12, 43], bay: [12, 43], lakeside: [-43, 43], canyon: [-43, 43] };
    const dipAt = (a) => { const d = DIP[this.park]; if (!d || a < d[0] || a > d[1] || Math.abs(a) < 10) return 0; const b = Math.abs(a); return sm((b - 10) / 6) * sm((43 - b) / 6); };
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
    for (const [a, t] of (this.park ? S.parks.markers(this.park).map(([q, d]) => [clamp(q, -44, 44), String(d)]) : [[0, "400"], [-30, "355"], [30, "355"], [-44, "330"], [44, "330"]])) {
      const k = Math.min(1, hgtAt(a) / 10), R = wallAt(a) - 0.9, rad = a * D2R, tex = r.texture(numberCanvas(t), true); // clear of the curve at its edges
      this.add(m.quad, mat({ tex, alphaTest: 0.4, spec: 0, emis: [0.12, 0.12, 0.11] }), M.basis(P(R * Math.sin(rad), R * Math.cos(rad), 5.2 * k), V.mul([Math.cos(rad), 0, Math.sin(rad)], 12 * k), [0, 5.9 * k, 0], [-Math.sin(rad), 0, Math.cos(rad)])); // big enough to read from the plate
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
    for (const s of [-1, 1]) { const R = wallAt(45 * s) + 1, x = s * R * Math.SQRT1_2, f = R * Math.SQRT1_2; this.add(m.tube, yellow, segment(P(x, f, 0), P(x, f, 80), 0.6)); }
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
    const fascia = mat({ col: [0.06, 0.08, 0.16], spec: 0.25, shin: 40 });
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
      this.add(r.mesh(g), crowd, M.ident());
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
    const suiteEnd = mat({ mode: 10, p: [12, 14, 0, 0], spec: 0.08 }); // windows about 11 feet apart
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
      this.add(r.mesh(g), crowd, M.ident());
      this.add(r.mesh(fr), fascia, M.ident());
      // the upper deck's open end above it: a wall of suites and stair-tower windows, like the concourse behind the deck
      const uA = 66 * D2R, ua = (rr, h) => [sgn * Math.sin(uA) * rr, 55 + Math.cos(uA) * rr, h];
      // it sits on top of the lower seats (whose back row is 58 ft up), never down through them
      endWall([ua(165, 64), ua(165, 76), ua(305, 160), ua(305, 58), ua(238, 58)], suiteEnd, [[0, 64 / 160], [0, 76 / 160], [1, 1], [1, 58 / 160], [0.52, 58 / 160]]);
    } };
    this.buildOutfield = () => {
      const n = this.items.length; outWall(); outSeats(); outEnds(); outCorners(); this.scenery(wallAt, hgtAt);
      this.outfield = this.items.slice(n);
    };
    this.buildOutfield();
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
    this.dugRoof = mat({ col: [0.1, 0.16, 0.32], spec: 0.35, shin: 40 });
    const dugDark = mat({ col: [0.012, 0.014, 0.02], spec: 0 }), dugBench = mat({ col: [0.05, 0.05, 0.06], spec: 0.1 });
    const trim = mat({ col: [0.75, 0.76, 0.78], emis: [0.18, 0.18, 0.2], spec: 0.6, shin: 50 });
    const rail = mat({ col: [0.6, 0.62, 0.66], spec: 0.8, shin: 60 });
    for (const [a0, a1] of [[94, 121], [239, 266]]) {
      dugArc(a0, a1, 105.5, 117.6, 0.03, 0.03, [0, 1, 0], dugDark);                    // the sunken floor in shadow
      dugArc(a0, a1, 116.8, 116.8, 0, 5.6, null, dugDark);                              // back wall
      dugArc(a0, a1, 113.5, 113.5, 0, 1.6, null, dugBench); dugArc(a0, a1, 113.5, 115.2, 1.6, 1.6, [0, 1, 0], dugBench); // the bench
      dugArc(a0, a1, 104.8, 117.8, 6.1, 6.1, [0, 1, 0], this.dugRoof);                  // roof
      dugArc(a0, a1, 104.8, 104.8, 5.3, 6.15, null, this.dugRoof);                      // roof front
      dugArc(a0, a1, 104.75, 104.75, 5.3, 5.55, null, trim);                            // a pale lip under the roof edge
      dugArc(a0, a1, 105.6, 105.6, 2.9, 3.25, null, rail);                              // the rail fans lean on
      for (const e of [a0, a1]) { const t = e * D2R; this.add(m.cube, this.dugRoof, M.trs(P(Math.sin(t) * 111.3, 55 + Math.cos(t) * 111.3, 3.05), -t, [0.5, 6.1, 13])); } // end walls
      for (let e = a0 + 3; e < a1; e += 3) { const t = e * D2R; this.add(m.tube, rail, segment(P(Math.sin(t) * 105.6, 55 + Math.cos(t) * 105.6, 0), P(Math.sin(t) * 105.6, 55 + Math.cos(t) * 105.6, 3.2), 0.12)); }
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
        const jersey = j%2 ? [.095,.14,.22] : [.47,.49,.52];
        const height = (j%3)*.10;
        part(cyl(.44,.68,1.85,8),2.14,[1,1,1],jersey);
        part(sphere(1,9,7),4.41+height,[.33,.43,.36],j%2?[.32,.15,.085]:[.65,.37,.22],-.24);
        part(sphere(1,9,6),4.72+height,[.38,.22,.41],[.04,.06,.12],-.25);
        part(box(.6,.065,.35),4.68+height,[1,1,1],[.06,.08,.13],-.63);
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
    // Scoreboard catwalk, lattice and illuminated trim, batched by material.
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
    this.add(r.mesh(merge(frame)), towerMat, M.ident());
    this.add(r.mesh(merge(lamps)), mat({ unlit: true, emis: [2.4, 1.65, .88] }), M.ident());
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
    const noCity = { canyon: 1, lakeside: 1 }[this.park];
    for (const it of this.city || []) it.hidden = !!noCity;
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
    const STEEL = [0.16, 0.18, 0.23], BRICK = [0.2, 0.075, 0.05], PALE = [0.5, 0.5, 0.48];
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
        if (j % 2 === 0) {
          const mast = at(a,R,h+21);
          rod(solid,at(a,R,h),mast,.26,PALE);
          const flag = this.add(this.m.cube, { col: j === 2 ? PALE : trim, spec:.08 }, M.ident());
          this.pennants.push({flag, mast, a});
        }
        block(solid, a, R, 24, 2, 30, STEEL, h);
        block(lit, a, R - 15.2, 22, 1.1, 0.5, trim, h);
        rod(solid, at(a,R+10), at(a,R+10,h), 1, STEEL);
        rod(solid, at(a,R+10,h-12), at(a,R-13,h), 0.55, PALE);
        block(solid, a, wallAt(a)-0.45, 1.2, hgtAt(a)*0.65, 0.3, trim, 0.3);
      }
    }
    const span = (o) => [o.from == null ? -45 : o.from, o.to == null ? 45 : o.to];
    const K = {
      water: (o) => { // a dark sheet from behind the seats to the horizon
        const [a0, a1] = span(o), g = { p: [], n: [], u: [], c: [], i: [] }, R0 = 470, R1 = 4200, n = 40;
        for (let j = 0; j <= n; j++) { const a = a0 + ((a1 - a0) * j) / n, b = g.p.length / 3; g.p.push(...at(a, R0, 1.5), ...at(a, R1, 1.5)); g.n.push(0, 1, 0, 0, 1, 0); g.u.push(0, 0, 0, 1); g.c.push(1, 1, 1, 1, 1, 1); if (j) g.i.push(b - 2, b, b - 1, b - 1, b, b + 1); }
        this.add(r.mesh(g), { col: [0.012, 0.035, 0.06], spec: 0.9, shin: 60, mode: 0 }, M.ident());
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
      grainElevator: (o) => { for (let k = 0; k < 5; k++) column(solid, o.at + (k - 2) * 3.1, o.dist, 16, 16, 150, [0.42, 0.41, 0.38]); block(solid, o.at, o.dist, 70, 26, 26, [0.4, 0.39, 0.36], 150); block(solid, o.at + 7, o.dist, 30, 190, 30, [0.38, 0.37, 0.35]); lamps.push(at(o.at + 7, o.dist, 194)); },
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
    for (const o of park.scenery || []) if (K[o.kind]) K[o.kind](o);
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
  function smoothNormals(g) {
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
      let x = s[0] / l, y = s[1] / l, z = s[2] / l; if (x * d[0] + y * d[1] + z * d[2] < 0) { x = -x; y = -y; z = -z; } g.n[o] = x; g.n[o + 1] = y; g.n[o + 2] = z; }
    return g;
  }
  // a head sculpted from a sphere: cranium, brow ridge, eye sockets, cheekbones, a nose, narrowing jaw and chin

  // ---- a painted face ----------------------------------------------------------------------------------------
  // Painted front-on in real head units (feet across the face), then wrapped into the head's texture layout.
  const FACE_TH = 1.6; // the texture covers the head out to this angle from straight ahead; beyond it is plain skin
  const srgb = (c) => Math.round(255 * Math.pow(clamp(c, 0, 1), 1 / 2.2));
  function paintFace(o) {
    const S = 1400, W = Math.round(0.7 * S), H = Math.round(0.94 * S), cv = canvas(W, H), x = cv.getContext("2d", { willReadFrequently: true }); // read back below: keep it off the GPU, or reading it stalls the GPU
    // Graphic shapes stay legible when the head is only a few pixels across.
    const sk = o.skin.map(srgb), ink = "#201824";
    const hair = (o.hair || [.03,.02,.015]).map(c => srgb(c*.48));
    const fill = (path, color) => { x.fillStyle = color; x.fill(new Path2D(path)); };
    const oval = (a,b,w,h,color) => {
      x.beginPath(); x.ellipse(a,b,w,h,0,0,TAU); x.fillStyle=color; x.fill();
    };
    x.setTransform(S/1000,0,0,-S/1000,W/2,H/2);
    x.fillStyle = "rgb("+sk+")"; x.fillRect(-350,-470,700,940);
    const brow = "rgb("+hair+")", tilt = o.eyeBlack ? 8 : o.whiskers ? 4 : -3;
    if (o.whiskers) {
      fill("M-317 40 Q-260 -142 -145 -160 L-101 -207 Q0 -227 101 -207 L145 -160 Q260 -142 317 40 L320 -450 H-320Z",
        "rgba("+hair+","+(o.whiskers==="horseshoe" ? .84 : .27)+")");
    }
    for (const side of [-1,1]) {
      x.save(); x.scale(side,1);
      oval(160,-23,54,19,"rgba(179,63,27,.14)");
      const eye = new Path2D("M49 42 Q102 86 185 73 Q171 4 92 13 Q62 17 49 42Z");
      x.fillStyle="#fff5de"; x.fill(eye);
      x.save(); x.clip(eye);
      oval(110,48,36,42,ink);
      oval(110,41,27,31,"#814330");
      oval(110,52,24,31,"#151421");
      oval(99,63,9,9,"#ffffff");
      x.restore();
      fill("M45 38 Q84 88 196 83 L182 62 Q113 80 45 38",ink);
      fill("M34 "+(103-tilt)+" L143 139 Q181 146 208 112 L159 113 L46 "+(75-tilt)+"Z",brow);
      if(o.eyeBlack) fill("M73 -12 L197 -1 L190 -29 L82 -39Z","#232130");
      x.restore();
    }
    fill("M-34 -67 L2 -80 L40 -65 L13 -93 L-13 -92Z","rgba(86,34,23,.58)");
    fill(o.eyeBlack ? "M-93 -145 Q3 -162 95 -122 Q59 -180 -93 -145" :
      "M-83 -157 Q-21 -133 81 -148 Q-5 -152 -83 -157",ink);
    if(o.whiskers==="horseshoe") fill("M-119 -174 Q-91 -98 0 -109 Q90 -98 119 -174 L74 -138 L0 -128 L-74 -138Z",brow);
    // wrap into the head's texture: straight ahead in the middle, out to FACE_TH at the edge; linear colour
    const src = x.getImageData(0, 0, W, H).data, T = 512, out = canvas(T, T), ox = out.getContext("2d"), img = ox.createImageData(T, T), d = img.data;
    const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2) * 255;
    for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
      const dx = ((px + 0.5) / T - 0.5) * 2, dy = (1 - (py + 0.5) / T - 0.5) * 2, r = Math.hypot(dx, dy), th = Math.min(r, 1) * FACE_TH;
      const s0 = Math.sin(th) / (r || 1), fx = dx * s0 * 0.32, fy = dy * s0 * 0.44;
      const cx = Math.round(W / 2 + fx * S), cy = Math.round(H / 2 - fy * S), w = 1 - sstep(1.2, 1.5, th);
      let R = sk[0], G = sk[1], B = sk[2];
      if (cx >= 0 && cy >= 0 && cx < W && cy < H && w > 0) { const si = (cy * W + cx) * 4; R += (src[si] - R) * w; G += (src[si + 1] - G) * w; B += (src[si + 2] - B) * w; }

      const o4 = (py * T + px) * 4;
      d[o4] = Math.min(255, lin[R | 0]); d[o4 + 1] = Math.min(255, lin[G | 0]); d[o4 + 2] = Math.min(255, lin[B | 0]); d[o4 + 3] = 255;
    }
    ox.putImageData(img, 0, 0); return out;
  }
  const skull = (y, z) => [y > 0.2 ? 0.2 + (y - 0.2) * 0.9 : y, z < 0 ? z * 0.9 : z];
  function headGeo(rows = 120, columns = 100) {
    const g = sphere(1, rows, columns);
    const E = (x, x0, sx, y, y0, sy) => Math.exp(-((x - x0) * (x - x0)) / (sx * sx) - ((y - y0) * (y - y0)) / (sy * sy));
    for (let o = 0; o < g.p.length; o += 3) {
      let x = g.p[o], y = g.p[o + 1], z = g.p[o + 2];
      { const th = Math.acos(clamp(z, -1, 1)), d = Math.hypot(x, y), r = Math.min(th / FACE_TH, 1), vi = (o / 3) * 2;
        g.u[vi] = 0.5 + (d > 1e-6 ? x / d : 0) * r * 0.5; g.u[vi + 1] = 0.5 + (d > 1e-6 ? y / d : -1) * r * 0.5; }
      const front = sstep(0.05, 0.6, z), ax = Math.abs(x);
      // Broad planes and a compact chin. Match the hair shell above the ears.
      const jaw = sstep(-.17,-.86,y);
      x *= 1-.115*jaw;
      z += front*(.16*jaw+.18*(1-z));
      [y,z] = skull(y,z);
      if(y<-.62) y = -.62+(y+.62)*.65;
      const bridge = E(ax,0,.122,y,-.04,.205);
      const tip = E(ax,0,.16,y,-.14,.092);
      const cheek = E(ax,.55,.31,y,-.13,.21);
      const chin = E(ax,0,.46,y,-.58,.19);
      z += front*(.104*bridge+.108*tip+.045*cheek+.085*chin);
      const shade = 1-.18*sstep(-.49,-.84,y);
      g.p[o] = x; g.p[o + 1] = y; g.p[o + 2] = z; g.c[o] = g.c[o + 1] = g.c[o + 2] = shade;
    }
    return smoothNormals(g);
  }
  // hair: a thin shell over the skull; a painted mask gives a smooth hairline and fine strands
  const hairLine = (z) => 0.4 + 0.24 * sstep(0.25, 0.6, z) - 0.85 * sstep(-0.25, -0.75, z); // forehead, above the ears, down to the nape
  function hairGeo() {
    const g = sphere(1, 48, 36);
    for (let o = 0; o < g.p.length; o += 3) {
      let x = g.p[o] * 1.035, y = g.p[o + 1] * 1.035, z = g.p[o + 2] * 1.035;
      [y, z] = skull(y, z);
      x -= 0.045 * Math.exp(-((y - 0.28) ** 2) / 0.03 - ((z - 0.45) ** 2) / 0.04) * Math.sign(x);
      g.p[o] = x; g.p[o + 1] = y; g.p[o + 2] = z;
    }
    return smoothNormals(g);
  }
  function hairMask() {
    const W = 512, H = 256, c = canvas(W, H), x = c.getContext("2d"), img = x.createImageData(W, H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W, v = 1 - (py + 0.5) / H, t = -Math.PI / 2 + Math.PI * v, r = Math.cos(t);
      const X = r * Math.cos(u * TAU), Y = Math.sin(t), Z = r * Math.sin(u * TAU);
      const strand = Math.sin(u * 900 + Math.sin(v * 40) * 3) * 0.5 + 0.5, fuzz = (Math.sin(u * 2311 + v * 517) * Math.sin(v * 1871 - u * 313)) * 0.012;
      const sb = Math.abs(X) > 0.7 ? 0.38 * sstep(0.08, 0.16, Z) * (1 - sstep(0.36, 0.44, Z)) : 0; // sideburns in front of the ears
      const edge = Y - (hairLine(Z) - sb) + fuzz;                       // a soft, slightly ragged hairline
      const a = clamp(edge / 0.03 + 0.5, 0, 1), o = (py * W + px) * 4, sh = 150 + 105 * (0.65 + 0.35 * strand) * (0.8 + 0.2 * sstep(-0.2, 0.9, Y));
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.min(255, sh); img.data[o + 3] = Math.round(a * 255);
    }
    x.putImageData(img, 0, 0); return c;
  }
  function shellOf(g, d) {
    const o = { p: g.p.slice(), n: g.n.slice(), u: g.u.slice(), c: g.c.map(() => 1), i: g.i.slice() };
    for (let k = 0; k < o.p.length; k++) o.p[k] += o.n[k] * d;
    return o;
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
    return smoothNormals({ p, c, i, u: uv, n: new Array(p.length).fill(0) });
  }
  function earGeo() {
    const g = sphere(1, 18, 14);
    for (let o = 0; o < g.p.length; o += 3) {
      let x = g.p[o], y = g.p[o + 1], z = g.p[o + 2]; const r = Math.hypot(y, z);
      x *= 0.35; if (x > 0) x -= 0.16 * Math.exp(-(r * r) / 0.22) - 0.1 * sstep(0.7, 1, r); // a shallow bowl, not a hole
      g.p[o] = x; g.c[o] = 1 - 0.14 * Math.exp(-(r * r) / 0.2); g.c[o + 1] = g.c[o + 2] = 1 - 0.2 * Math.exp(-(r * r) / 0.2); // warmer in the bowl
    }
    return smoothNormals(g);
  }
  // a cleat along +y (toe forward), z up: tall at the heel, low toe box, raised instep and curved toe
  function shoeGeo() {
    const g = sphere(1, 20, 14);
    for (let o = 0; o < g.p.length; o += 3) {
      let x = g.p[o], y = g.p[o + 1], z = g.p[o + 2]; const heel = (1 - y) / 2; // 1 at the heel
      if (z > 0) z *= .88 + 1.48*heel*heel + .24*Math.exp(-12*(y+.21)**2);
      else z *= .46;
      z += .23*sm((y-.55)/.45) + .08*Math.exp(-32*(y+.2)**2);
      x *= 0.78 + 0.22 * Math.sin(Math.min(1, (y + 1) / 1.4) * Math.PI * 0.5) - 0.12 * Math.max(0, y - 0.6);
      g.p[o] = x; g.p[o + 1] = y; g.p[o + 2] = z;
      const c = z < -0.3 ? 0.35 : 1; g.c[o] = g.c[o + 1] = g.c[o + 2] = c;
    }
    const parts=[smoothNormals(g)];
    for(const y of [-.59,.28,.59]) for(const x of [-.45,.45])
      parts.push(tint(xform(box(.23,.11,.24),M.trs([x,y,-.43],0,1)),[.47,.47,.49]));
    return merge(parts);
  }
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
      if (z < 0) z *= 1 - 0.65 * Math.exp(-(x * x + y * y) / 0.5);               // the pocket
      if (y > 0.5 && z > 0) z += 0.12 * Math.exp(-((y - 0.75) ** 2) / 0.03);    // knuckle hump on the back
      body.p[k] = x * 0.28 - 0.03; body.p[k + 1] = y * 0.34 - 0.15; body.p[k + 2] = z * 0.1;
    }
    parts.push(tint(smoothNormals(body), LEA));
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
    parts.push(tint(xform(cyl(1, 1, 1, 14, true), segment([-0.29, -0.47, 0], [0.2, -0.49, 0], 0.06)), PAD));
    parts.push(stallG([-0.24, -0.33], [0.17, -0.35], 0.06, 0.016, 0, DK, 0.085, 12));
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
      const x0 = -0.27 + i * 0.048, cy = -0.47 - 0.02 * ((x0 + 0.29) / 0.49), arc = [];
      for (let j = 0; j <= 8; j++) { const th = -Math.PI * 0.62 + (Math.PI * 1.24 * j) / 8; arc.push([x0 + 0.02 * (j / 8), cy - 0.066 * Math.cos(th), 0.066 * Math.sin(th)]); }
      parts.push(tubeG(arc, 0.0065, LACE, 5));
    }
    return merge(parts);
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
    parts.push(tint(smoothNormals(body), LEA));
    const rim = []; for (let i = 0; i <= 40; i++) { const a = -0.5 + (i / 40) * (TAU - 1.3); rim.push([0.37 * Math.cos(a + Math.PI / 2), 0.39 * Math.sin(a + Math.PI / 2), -0.04]); }
    parts.push(tubeG(rim, 0.075, LEA, 12));
    for (let i = 0; i < 26; i++) { const a = -0.5 + ((i + 0.5) / 26) * (TAU - 1.3) + Math.PI / 2, cx = 0.37 * Math.cos(a), cy = 0.39 * Math.sin(a), arc = [];
      for (let j = 0; j <= 6; j++) { const th = -Math.PI * 0.6 + (Math.PI * 1.2 * j) / 6, r = 0.08; arc.push([cx + r * Math.cos(a) * Math.cos(th), cy + r * Math.sin(a) * Math.cos(th), -0.04 + r * Math.sin(th)]); }
      parts.push(tubeG(arc, 0.007, LACE, 5)); }
    parts.push(stallG([0.18, 0.18], [0.3, 0.42], 0.07, 0.014, 0.03, [0.1, 0.04, 0.015], -0.06, 14));
    for (let i = 0; i < 4; i++) parts.push(tubeG([[0.16 + i * 0.03, 0.2 + i * 0.06, -0.07], [0.28 + i * 0.02, 0.18 + i * 0.06, -0.07]], 0.007, LACE, 5));
    return merge(parts);
  }
  // a cap bill in the old brim box's unit space: back edge at z=-0.5 under the crown, rounded front, sides curved down
  function billGeo() {
    const g = sphere(1, 28, 10);
    for (let k = 0; k < g.p.length; k += 3) {
      const x = g.p[k], y = g.p[k + 1], z = g.p[k + 2];
      g.p[k] = x * 0.5; g.p[k + 2] = Math.max(z, -0.2) * 0.9 - 0.32; g.p[k + 1] = y * 0.5 - 6 * (x * 0.5) ** 2;
    }
    return smoothNormals(g);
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
    for (const k of [-1, 1]) parts.push(tint(xform(sphere(1, 16, 12), M.basis([0.23 * k, -0.06, -0.12], [0.05, 0, 0], [0, 0.16, 0], [0, 0, 0.08])), PADC)); // cheek pads
    parts.push(tint(xform(sphere(1, 16, 10), M.basis([0, -0.35, -0.06], [0.16, 0, 0], [0, 0.05, 0], [0, 0, 0.05])), PADC)); // chin pad
    parts.push(tint(xform(sphere(1, 16, 10), M.basis([0, -0.47, 0.0], [0.09, 0, 0], [0, 0.08, 0], [0, 0, 0.015])), BAR)); // throat guard
    return merge(parts);
  }
  // a chest protector: padded horizontal rolls wrapping the torso, a neck scoop and shoulder flaps. Feet, +z forward
  function chestGeo() {
    const g = sphere(1, 40, 40);
    for (let k = 0; k < g.p.length; k += 3) {
      let x = g.p[k], y = g.p[k + 1], z = g.p[k + 2];
      const roll = z > 0 ? 0.25 * Math.abs(Math.sin((y + 1) * Math.PI * 3.5)) : 0;  // padded rolls
      let X = x * 0.47, Y = y * 0.68, Z = z * 0.07 * (1 + roll);
      Y -= 0.14 * Math.exp(-(X * X) / 0.02) * sstep(0.3, 0.68, Y);                  // neck scoop
      X *= 1 + 0.25 * sstep(0.35, 0.68, Y);                                            // shoulder flaps
      Z -= 1.1 * X * X;                                                                // wraps around the body
      g.p[k] = X; g.p[k + 1] = Y; g.p[k + 2] = Z;
      g.c[k] = g.c[k + 1] = g.c[k + 2] = z > 0 ? 0.8 + 0.2 * Math.abs(Math.sin((y + 1) * Math.PI * 3.5)) : 0.6;
    }
    return smoothNormals(g);
  }
  // a gloved hand: a flattened mitten with a thumb bump, along +y
  function handGeo() {
    // a fist built from parts, in feet: y from the wrist to the knuckles, x across (thumb at +x), palm side +z.
    // Then squeezed into the hand segment's own units (0.15 ft across, 0.36 ft along) so it lands round in the world.
    const parts = [], palm = sphere(1, 24, 16);
    for (let k = 0; k < palm.p.length; k += 3) {
      const x = palm.p[k], y = palm.p[k + 1], z = palm.p[k + 2];
      const sq = (v) => Math.sign(v) * Math.abs(v) ** 0.75; // squarer than a ball
      palm.p[k] = sq(x) * 0.11; palm.p[k + 1] = 0.14 + sq(y) * 0.12; palm.p[k + 2] = z * (z > 0 ? 0.055 : 0.048);
    }
    parts.push(smoothNormals(palm));
    // fingers: smooth curves through the knuckles (not straight pieces), thinning toward rounded tips
    const fingerG = (cp, r0, r1, col) => {
      const pts = [], N = cp.length - 1, cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) { const t = q / 4, A = cp[Math.max(0, i - 1)], B = cp[i], C = cp[i + 1], D = cp[Math.min(N, i + 2)]; pts.push([0, 1, 2].map((j) => cr(A[j], B[j], C[j], D[j], t))); }
      pts.push(cp[N]);
      // one continuous skin swept along the curve, closed with half-domes at both ends
      const g = G(), SEG = 14, n = pts.length;
      const T = pts.map((q, i) => V.norm(V.sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])));
      let U = V.norm(V.cross(T[0], Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const ringAt = (q, t, u, r, y0) => { const w = V.cross(t, u), base = g.p.length / 3;
        for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2, d = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
          const pp = V.add(q, V.mul(d, r)), nn = V.norm(V.add(V.mul(d, Math.sqrt(Math.max(0, 1 - y0 * y0))), V.mul(t, y0)));
          g.p.push(pp[0], pp[1], pp[2]); g.n.push(nn[0], nn[1], nn[2]); g.u.push(k / SEG, 0); g.c.push(col[0], col[1], col[2]); }
        return base; };
      const rings = [];
      const rad = (i) => r0 + (r1 - r0) * (i / (n - 1));
      // start cap
      for (let c = 4; c >= 1; c--) { const th = (c / 4) * (Math.PI / 2), r = rad(0); rings.push(ringAt(V.sub(pts[0], V.mul(T[0], Math.sin(th) * r)), T[0], U, Math.cos(th) * r + 1e-4, -Math.sin(th))); }
      for (let i = 0; i < n; i++) {
        if (i) { U = V.norm(V.sub(U, V.mul(T[i], V.dot(U, T[i])))); } // carry the frame along without twisting
        rings.push(ringAt(pts[i], T[i], U, rad(i), 0));
      }
      for (let c = 1; c <= 4; c++) { const th = (c / 4) * (Math.PI / 2), r = rad(n - 1); rings.push(ringAt(V.add(pts[n - 1], V.mul(T[n - 1], Math.sin(th) * r)), T[n - 1], U, Math.cos(th) * r + 1e-4, Math.sin(th))); }
      for (let rr = 0; rr + 1 < rings.length; rr++) for (let k = 0; k < SEG; k++) { const a = rings[rr] + k, b = rings[rr + 1] + k; g.i.push(a, b, a + 1, a + 1, b, b + 1); }
      return g;
    };
    [[0.077, 0.032, 1], [0.026, 0.033, 1.05], [-0.026, 0.032, 1], [-0.075, 0.029, 0.88]].forEach(([xc, r, L]) => {
      parts.push(fingerG([[xc, 0.232, -0.022], [xc, 0.24 + 0.05 * L, 0.025], [xc * 0.97, 0.235 + 0.04 * L, 0.08], [xc * 0.94, 0.18, 0.085]], r * 1.08, r * 0.86, [0.96, 0.95, 0.95]));
    });
    parts.push(fingerG([[0.09, 0.05, 0.02], [0.12, 0.12, 0.06], [0.085, 0.18, 0.105], [0.035, 0.19, 0.118]], 0.036, 0.029, [1, 1, 1])); // thumb over the fingers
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
    for (const g of this.grids) {
      for (let i = 0; i < g.R; i++) for (let j = 0; j <= g.S; j++) { const k = g.o + i * (g.S + 1) + j; this.u[k * 2] = j / g.S + (g.o ? 2 : 0); this.u[k * 2 + 1] = i / (g.R - 1); }
      for (let i = 0; i < g.R - 1; i++) for (let j = 0; j < g.S; j++) { const a = g.o + i * (g.S + 1) + j, b = a + g.S + 1; this.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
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
  Surf.prototype.sweep = function (gi, path, refAt, sec, wob, aoF, fixed) {
    const g = this.grids[gi], P = this.p, D = this.d, C = this.c;
    const cached = fixed && g.kc, kc = fixed ? (g.kc = g.kc || new Float32Array(g.R * (g.S + 1))) : null, ac = fixed ? (g.ac = g.ac || new Float32Array(g.R * (g.S + 1))) : null;
    for (let i = 0; i < g.R; i++) {
      const t = i / (g.R - 1), c = path(t), c2 = path(Math.min(1, t + 0.01)), c1 = path(Math.max(0, t - 0.01));
      const T = V.norm(V.sub(c2, c1)); let ref = refAt(t);
      let N = V.sub(ref, V.mul(T, V.dot(ref, T))); const nl = V.len(N); N = nl > 1e-4 ? V.mul(N, 1 / nl) : V.norm(V.cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      if (!g.cc) g.cc = new Float32Array(g.R * 3); g.cc[i * 3] = c[0]; g.cc[i * 3 + 1] = c[1]; g.cc[i * 3 + 2] = c[2];
      const B = V.cross(T, N), q = sec(t), pw = q[4] || 2, ao = q[5] == null ? 1 : q[5];
      for (let j = 0; j <= g.S; j++) {
        const a = (j / g.S) * TAU, ca = Math.cos(a), sa = Math.sin(a), ci = i * (g.S + 1) + j;
        let k, aw;
        if (cached) { k = kc[ci]; aw = ac[ci]; }
        else {
          k = pw === 2 ? 1 : Math.pow(Math.pow(Math.abs(ca), pw) + Math.pow(Math.abs(sa), pw), -1 / pw); // squarer sections for the chest
          if (wob) k *= 1 + wob(t, a);
          aw = aoF ? aoF(t, a) : 1;
          if (fixed) { kc[ci] = k; ac[ci] = aw; }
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
          if (Math.abs(d) < 0.06) { x -= gx * d; y -= gy * d; z -= gz * d; }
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
      p2: look.under.concat(1), spec: 0.05 });
    const pants = mat({ col: look.pants, spec: 0.06 });
    const under = mat({ col: look.under, spec: 0.1 });
    const skin = mat({ col: look.skin, spec: 0.18, shin: 26, surf: 2 });
    const sock = mat({ col: look.socks, spec: 0.05 });
    const cleat = mat({ col: look.cleats, spec: 0.6, shin: 60 });
    const lid = mat({ mode: look.helmet ? 13 : 14, col: look.lid, spec: look.helmet ? (look.lidSpec ?? 0.7) : 0.08, shin: look.lidShin || 90 });
    const belt = mat({ col: [0.035, 0.035, 0.042], spec: 0.08, shin: 12 });
    st.gloveTex = st.gloveTex || st.r.texture(gloveTex(), true);
    const glove = mat({ col: [1, 1, 1], tex: st.gloveTex, spec: .085, shin: 15 });
    const add = (k, mesh, mt, s) => { const it = st.add(mesh, mt, null, sh && s !== false); this[k] = it; return it; };
    // sculpted surfaces: hips and pant legs, socks, jersey torso and sleeves, arms
    const lo = this.role === "field" ? 0.6 : 1, R = (n) => Math.max(6, Math.round(n * lo));
    const surf = (k, grids, mt) => { const sf = st.takeSurf(grids.map(([a, b]) => [R(a), R(b)])); const it = st.add(sf.mesh, mt, M.ident(), sh); it.surf = sf; this[k] = it; return it; };
    surf("pantsS", [[24, 30], [40, 28], [40, 28]], Object.assign({}, pants, { surf: 1 }));
    surf("sockS", [[24, 24], [24, 24]], Object.assign({}, sock, { surf: 1 }));
    surf("jerseyS", [[40, 44], [20, 32], [20, 32]], Object.assign({}, jersey, { surf: 1 }));
    surf("armS", [[42, 24], [42, 24]], Object.assign({}, look.bareArms ? skin : under, { surf: look.bareArms ? 2 : 1 }));
    surf("beltS", [[6, 32]], Object.assign({}, belt, { surf: 1 }));
    add("neck", m.neck, skin);
    if (o.face) {
      const fk = JSON.stringify([look.skin, look.hair, look.whiskers, !!look.eyeBlack]);
      st.faceTex = st.faceTex || {};
      st.faceTex[fk] = st.faceTex[fk] || st.r.texture(paintFace({ skin: look.skin, hair: look.hair, whiskers: look.whiskers, eyeBlack: look.eyeBlack }), true);
      add("head", m.head, mat({ tex: st.faceTex[fk], surf: 3, spec: 0.035, shin: 24 }));
    } else add("head", m.head, Object.assign({}, skin, { spec: 0.06, shin: 10, emis: [0.04, 0.02, 0.015] }));
    add("lid", look.helmet ? m.helmet : m.cap, lid); add("brim", m.bill, lid);
    if (look.helmet) add("flap", m.flap, lid);
    for (const s of ["L", "R"]) {
      add("foot" + s, m.shoe, cleat); add("hand" + s, m.hand, look.batGlove ? mat({ col: look.batGlove, spec: 0.3, surf: 1 }) : skin);
    }
    if (o.face) {
      st.hairTex = st.hairTex || st.r.texture(hairMask(), true);
      add("hair", m.hair, mat({ col: look.hair || [0.03, 0.02, 0.015], tex: st.hairTex, alphaTest: 0.5, spec: 0.35, shin: 18 }), false); // no shadow: the clear part of the shell must not darken the face
      for (const sd of ["L", "R"]) {
        add("ear" + sd, m.ear, skin, false); // eyes, brows, lips and eye black are painted onto the head
      }
    }
    if (look.mitt) { add("mitt", this.role === "pitcher" ? m.mittM : this.role === "catcher" ? m.cmitt : m.mitt, glove); this.handL.hidden = true; } // the glove hand is inside the glove
    if (look.mask) add("mask", m.maskG, mat({ col: [1, 1, 1], spec: 0.6, shin: 50 }));
    if (look.chest) add("chestPad", m.chestG, mat({ col: look.chest, spec: 0.25, shin: 16, surf: 1 }));
    if (look.bat) add("bat", m.bat, mat({ mode: 15, col: look.bat, spec: look.batSpec || 0.7, shin: 70 }));
    if (look.capTex) add("capMark", m.quad, mat({ tex: look.capTex, alphaTest: 0.35, spec: 0.1 }), false);
    this.look = look;
  }
  const PP = Person.prototype;
  PP.place = function (pos, yaw, mirror) { this.pos = pos; this.yaw = yaw; this.mirror = !!mirror; };
  PP.hide = function (h) { for (const k in this) if (this[k]?.mesh) this[k].hidden = h || (k === "handL" && !!this.mitt); };
  PP.W = function (p) { const q = this.mirror ? [-p[0], p[1], p[2]] : p; return V.add(this.pos, V.rotY(q, this.yaw)); };
  PP.Wd = function (d) { const q = this.mirror ? [-d[0], d[1], d[2]] : d; return V.rotY(q, this.yaw); };
  PP.local = function (w) { const q = V.rotY(V.sub(w, this.pos), -this.yaw); return this.mirror ? [-q[0], q[1], q[2]] : q; };
  PP.pose = function (Q, bat) {
    // shorter legs: drop the hips so the knees bend more, and leave the hands where the poses put them so a swing still meets the ball
    Q = Object.assign({}, Q, { pelvis: [Q.pelvis[0], Q.pelvis[1] - 0.22, Q.pelvis[2]] });
    const W = (p) => this.W(p), Wd = (d) => this.Wd(d);
    const up = [0, 1, 0];
    const hf = V.rotY([0, 0, 1], Q.hipYaw), hl = V.rotY([1, 0, 0], Q.hipYaw);
    const pel = Q.pelvis;
    const hipL = V.add(pel, V.add(V.mul(hl, 0.42), [0, -0.14, 0])), hipR = V.add(pel, V.add(V.mul(hl, -0.42), [0, -0.14, 0]));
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
    let shL = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, 0.8), V.mul(f, 0.04)));
    let shR = V.add(V.add(spine, V.mul(u, 1.66)), V.sub(V.mul(l, -0.8), V.mul(f, 0.04)));
    const neck = V.add(spine, V.mul(u, 1.88));
    // Keep the gaze level as the shoulders rotate through a delivery or swing.
    const hy = Q.head || 0;
    const upright = V.norm(V.lerp(u, up, this.role === "batter" ? 0.72 : 0.48));
    const gaze = V.add(V.mul(f, Math.cos(hy)), V.mul(l, Math.sin(hy)));
    const headUp = Q.nod ? V.norm(V.add(upright, V.mul(gaze, Q.nod))) : upright;
    const hl2 = V.norm(V.cross(headUp, gaze)), hfwd = V.cross(hl2, headUp);
    const head = V.add(V.add(neck, V.mul(u, 0.51)), V.mul(hfwd, 0.04));
    const HS = 1.10, hl2s = V.mul(hl2, HS), us = V.mul(headUp, HS), hfs = V.mul(hfwd, HS);
    // hands
    let hL, hR;
    if (bat) { // both hands on the handle
      const g = bat.grip; hL = g; hR = V.add(g, V.mul(bat.dir, 0.243)); // the lead hand at the knob, the back hand above it
    } else { hL = Q.gHand; hR = Q.tHand; }
    // in chest coordinates (x across, y up the spine, z forward)
    const toC = (p) => { const r = V.sub(p, spine); return [V.dot(r, l), V.dot(r, u), V.dot(r, f)]; };
    const fromC = (x, y, z) => V.add(spine, V.add(V.mul(l, x), V.add(V.mul(u, y), V.mul(f, z))));
    if (bat) {
      // Translate both hands together, preserving their separation on the handle.
      const clearance = hand => {
        const [x,y,z]=toC(hand);
        return y>-.12 && y<1.93 ? Math.max(0,.63*Math.sqrt(Math.max(0,1-(x/.89)**2))-z)*sm((.98-Math.abs(x))/.2) : 0;
      };
      const move=V.mul(f,Math.max(clearance(hL),clearance(hR)));
      bat.grip=hL=V.add(hL,move); hR=V.add(hR,move);
    } else { // a hand never sits inside the chest: it rests on the surface, in front
      const out = (p) => {
        const c = toC(p); if (c[1] < -0.2 || c[1] > 2.1) return p;
        const ex = c[0] / 0.86, ez = c[2] / 0.64, e = Math.hypot(ex, ez); if (e >= 1) return p;
        const edge = e < 1e-3 ? fromC(0,c[1],.64) : fromC(c[0]/e,c[1],c[2]/e);
        return V.lerp(p,edge,1-sm((c[1]-1.78)/.32));
      };
      hL = out(hL); hR = out(hR);
    }
    // an arm is only so long: a glove that would be out of reach stops at full stretch
    const reach = (sh, hd) => { const d = V.sub(hd, sh), L = V.len(d); return L > 1.98 ? V.add(sh, V.mul(d, 1.98 / L)) : hd; };
    // a shoulder rolls forward and in when its arm reaches across the chest, so the upper arm passes in front of it
    const roll = (sh, hd, side) => {
      const k = clamp(0.25 - (toC(hd)[0] * side) / 0.9, 0, 1);
      return k > 0 ? V.add(sh, V.add(V.mul(f, 0.49 * k), V.add(V.mul(l, -0.12 * k * side), V.mul(u, 0.06 * k)))) : sh;
    };
    shL = roll(shL, hL, 1); shR = roll(shR, hR, -1);
    if (!bat) { hL = reach(shL, hL); hR = reach(shR, hR); }
    const epL = V.add(shL, V.add(V.mul(l, bat ? 0.2 : 0.7), V.add(V.mul(u, -1.3), V.mul(f, bat ? 0.9 : -0.4))));
    const epR = V.add(shR, V.add(V.mul(l, bat ? -1.4+.56*(Q.tuck||0) : -0.7), V.add(V.mul(u, bat ? -.2-.84*(Q.tuck||0) : -1.3), V.mul(f, -0.5))));
    const elL = armIK(shL, hL, Q.epL || epL, spine, u, l, f), elR = armIK(shR, hR, Q.epR || epR, spine, u, l, f);

    const set = (it, mtx) => { if (!it) return; it.model = mtx; it.nm = null; };
    const seg = (it, a, b, r) => set(it, segment(W(a), W(b), r));
    const ball = (it, c, r) => set(it, M.basis(W(c), [r, 0, 0], [0, r, 0], [0, 0, r]));
    const frame = (it, o, X, Y, Z) => set(it, M.basis(W(o), Wd(X), Wd(Y), Wd(Z)));
    // legs
    for (const [s, hip, knee, ank, fy] of [["L", hipL, kneeL, ankL, Q.fyL || 0], ["R", hipR, kneeR, ankR, Q.fyR || 0]]) {
      const fd = V.rotY([0, 0, 1], fy), fl = V.rotY([1, 0, 0], fy);
      // Rock onto the spikes as the heel rises, then point the toe in recovery.
      const pitch=Math.min(.93-.59*sm((ank[2]+.1)/.85),Math.max(0,ank[1]-.3)*1.19);
      const fore=V.add(V.mul(fd,Math.cos(pitch)),[0,-Math.sin(pitch),0]);
      const top=V.add(V.mul(fd,Math.sin(pitch)),[0,Math.cos(pitch),0]);
      frame(this["foot"+s], V.add(V.sub(ank,V.mul(top,.18)),V.mul(fore,.22)),
        V.mul(fl,.205),V.mul(fore,.555),V.mul(top,.215));
    }
    seg(this.neck, V.sub(neck, V.mul(u, 0.12)), V.add(neck, V.mul(u, 0.5)), 0.185);
    // Keep the skull, hairline and ears together as proportions vary across the roster.
    const width = this.look.faceWidth ?? 0.288;
    const height = this.look.faceHeight ?? 0.45;
    frame(this.head, head, V.mul(hl2s, width), V.mul(us, height), V.mul(hfs, 0.4));
    if (this.hair) frame(this.hair, head, V.mul(hl2s, width), V.mul(us, height), V.mul(hfs, 0.4));
    frame(this.lid, V.add(V.add(head, V.mul(us, this.look.helmet ? 0.275 : 0.196)), V.mul(hfs, -0.01)), V.mul(hl2s, this.look.helmet ? 0.75 : Math.max(0.79, width * 2.55)), V.mul(us, this.look.helmet ? 0.92 : 0.88), V.mul(hfs, this.look.helmet ? 0.95 : 1.06));
    if (this.capMark) { // the letters on the cap's front panel, tipped back with the crown
      const cf = V.norm(V.add(hfs, V.mul(us, this.look.helmet ? 0.14 : 0.32)));
      frame(this.capMark, V.add(V.add(head, V.mul(us, 0.323)), V.mul(hfs, this.look.helmet ? 0.48 : 0.427)), V.mul(hl2s, 0.34 * (this.mirror ? -1 : 1)), V.mul(V.norm(V.cross(cf, hl2s)), 0.3), V.mul(cf, 1));
    }
    const brimFwd = this.look.helmet ? 0.45 : 0.435;
    frame(this.brim, V.add(V.add(head, V.mul(hfs, brimFwd)), V.mul(us, 0.215)), V.mul(hl2s, 0.55), V.mul(us, 0.03), V.mul(hfs, 0.27));
    if (this.flap) { // ear flap on the side facing the pitcher (the batter's front side)
      const side = this.look.flapSide || 1;
      frame(this.flap, V.add(V.add(head, V.mul(us, 0.275)), V.mul(hfs, -0.01)), V.mul(hl2s, 0.75 * side), V.mul(us, 0.92), V.mul(hfs, 0.95)); // the helmet's own frame, so it grows out of the rim
    }
    if (this.earL) { // ears (the rest of the face is painted on)
      const at = (fx, fy, fz) => V.add(V.add(V.add(head, V.mul(hl2s, fx)), V.mul(us, fy)), V.mul(hfs, fz));
      for (const [sd, k] of [["L", 1], ["R", -1]]) {
        frame(this["ear" + sd], at((width + .003) * k, -.016, .005), V.mul(hl2s, .13 * k), V.mul(us, .091), V.mul(hfs, .053));
      }
    }
    if (this.mask) frame(this.mask, V.add(V.add(head, V.mul(hfs, 0.38)), V.mul(us, -0.03)), V.mul(hl2s, 1.05), V.mul(us, 1.0), V.mul(hfs, 1.05));
    if (this.chestPad) frame(this.chestPad, V.add(V.add(spine, V.mul(u, 1.1)), V.mul(f, 0.52)), V.mul(l, 1.05), V.mul(u, 1.0), V.mul(f, 1.0));
    // arms
    for (const [s, sh, el, hd] of [["L", shL, elL, hL], ["R", shR, elR, hR]]) {
      const dir = V.norm(V.sub(hd, el));
      if(bat){
        // The finger row runs along the bat. Curl the palm in from the wrist.
        const X=V.mul(bat.dir,s==="L"?1:-1);
        const radial=V.sub(dir,V.mul(X,V.dot(dir,X)));
        const Y=V.norm(V.len(radial)>.001 ? radial : V.cross(X,Math.abs(X[1])<.9?up:[1,0,0]));
        const Z=V.cross(X,Y);
        frame(this["hand"+s],V.sub(hd,V.add(V.mul(Y,.195),V.mul(Z,.06))),
          V.mul(X,.155),V.mul(Y,.36),V.mul(Z,.16));
      } else set(this["hand" + s], segment(W(V.sub(hd, V.mul(dir, 0.16))), W(V.add(hd, V.mul(dir, 0.2))), 0.15));
    }
    if (this.mitt) { // the pitcher shows the back of the glove to the plate; fielders and the catcher show the pocket
      const back = this.role === "pitcher", o = V.add(V.add(hL, V.mul(u, back ? -0.12 : 0.1)), V.mul(f, back ? 0.2 : 0.1));
      // no mirrored frames (they'd light the glove from inside): the pitcher gets the mirrored mesh, fielders a half turn
      if(back){
        // Cup the glove around the forearm with the heel over the wrist.
        const axis=V.norm(V.sub(hL,elL));
        const Y=V.norm(V.add(V.mul(u,.94),V.add(V.mul(axis,.32),V.mul(l,-.12))));
        const X=V.norm(V.cross(Y,f)), Z=V.cross(X,Y);
        frame(this.mitt,V.add(hL,V.add(V.mul(Y,.125),V.mul(Z,.074))),
          V.mul(X,1.12),V.mul(Y,.87),V.mul(Z,1.19));
      } else frame(this.mitt,o,V.mul(l,-1),u,V.mul(f,-1));
      this.gloveW = W(o); // the pocket, so a catch can put the ball in the glove instead of beside it
    }
    if (this.bat && bat) { this.batEnds = [W(V.sub(bat.grip, V.mul(bat.dir, 0.12))), W(V.add(bat.grip, V.mul(bat.dir, 0.88)))]; set(this.bat, segment(this.batEnds[0], this.batEnds[1], 1)); }
    this.joints = { pel, spine, u, f, l, hf, hl, neck, legs: [[hipL, kneeL, ankL], [hipR, kneeR, ankR]], arms: [[shL, elL, hL, 1], [shR, elR, hR, -1]] };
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
    Bt.sweep(0, (t) => V.lerp(top, bot, band(t)), () => hf, (t) => { const q = hips(band(t)), e = t > 0.1 && t < 0.9 ? 0.022 : -0.03; return [q[0] + e, q[1] + e, q[2], 0, 2, 1]; }, null, null, true);
    // legs: one bend through the knee. Pants to just below the knee (bloused), then the sock and calf
    J.legs.forEach(([hip, knee, ank], k) => {
      const pts = [W(V.add(V.mul(V.sub(hip, J.pel), 0.8), V.add(J.pel, [0, 0.1, 0]))), W(knee), W(ank)], path = bentPath(pts, 0.32); // the thigh starts up inside the seat
      const mid = V.lerp(pts[0], pts[2], 0.5), kf = V.sub(pts[1], mid), ref = V.len(kf) > 0.05 ? V.norm(kf) : hf; // the knee's front
      const pantEnd = 0.7, sockA = 0.6, bend = clamp(1 - V.dot(V.norm(V.sub(pts[1], pts[0])), V.norm(V.sub(pts[2], pts[1]))), 0, 1) * 1.6;
      P.sweep(1 + k, (t) => path(t * pantEnd), () => ref, (t) => {
        const x = t * pantEnd, r = (0.37 - 0.1 * (1 - sstep(0, 0.12, x)) - 0.08 * sstep(0.08, 0.45, x) - 0.03 * sstep(0.42, 0.52, x) + 0.04 * bump(x, 0.62, 0.05) - 0.01 * sstep(0.64, 0.68, x)) * 1.05 * (t > 0.99 ? 0.75 : 1); // the last ring turns in under the hem
        return [r * 0.97, r, 0.02 * bump(x, 0.52, 0.04) - 0.03 * bump(x, 0.15, 0.12), 0, 2, 1 - 0.3 * bump(x, 0, 0.06)];
      }, (t, a) => { const x = t * pantEnd;
        return 0.09 * ab(a, 0, 0.7) * bump(x, 0.24, 0.12) + 0.08 * ab(a, Math.PI, 0.8) * bump(x, 0.27, 0.12) + 0.05 * ab(a, Math.PI / 2, 0.5) * bump(x, 0.2, 0.1)
          + 0.07 * ab(a, 0, 0.5) * bump(x, 0.5, 0.05) + 0.015 * ab(a, 0, 0.12) * sstep(0.2, 0.35, x)
          + bend * 0.025 * Math.sin(x * 200) * ab(a, Math.PI, 0.9) * bump(x, 0.52, 0.045) + bend * 0.015 * Math.sin(a * 3 + x * 60) * bump(x, 0.45, 0.06)
          + 0.012 * Math.sin(a * 5 + k) * bump(x, 0.635, 0.035); },
      (t, a) => { const x = t * pantEnd; return 1 - 0.14 * (ab(a, Math.PI / 2, 0.03) + ab(a, -Math.PI / 2, 0.03)) - 0.35 * ab(a, Math.PI, 0.7) * bump(x, 0.52, 0.04) * (0.4 + bend); });
      Sk.sweep(k, (t) => path(sockA + t * (0.985 - sockA)), () => ref, (t) => {
        const x = sockA + t * (0.985 - sockA), r = 0.21 + 0.05 * bump(x, 0.66, 0.08) - 0.08 * sstep(0.78, 0.97, x);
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
    const torso = (t) => {
      const dep = (0.31 + 0.07 * bump(t, 0.58, 0.22) - 0.097 * sstep(0.86, 1, t)) * 1.14;
      const wid = (0.47 + 0.04 * sstep(0.2, 0.55, t) + 0.15 * sstep(0.5, 0.8, t) - 0.12 * sstep(0.8, 0.93, t) - 0.3 * sstep(0.9, 1, t)) * 1.21, tuck = 1 - 0.07 * Math.pow(1 - sstep(0, 0.1, t), 2); // gathered in at the belt
      return [dep * (2 - tuck), wid * tuck, 0.03 * bump(t, 0.6, 0.15) - 0.02 * bump(t, 0.85, 0.1), 0, 2 + 0.45 * bump(t, 0.7, 0.12), 1 - 0.18 * bump(t, 0.78, 0.07)];
    };
    Je.sweep(0, (t) => V.lerp(base, nk, t), (t) => V.norm(V.lerp(hf, f, sstep(0, 0.75, t))), torso, (t, a) => 0.055 * (ab(a, 0.6, 0.5) + ab(a, -0.6, 0.5)) * bump(t, 0.62, 0.09) - 0.05 * (ab(a, 0.6, 0.6) + ab(a, -0.6, 0.6)) * bump(t, 0.52, 0.03)
      + 0.07 * (ab(a, Math.PI - 0.6, 0.45) + ab(a, Math.PI + 0.6, 0.45)) * bump(t, 0.73, 0.09) - 0.05 * ab(a, Math.PI, 0.14) * sstep(0.15, 0.3, t) * (1 - sstep(0.8, 0.9, t))
      + 0.06 * (ab(a, Math.PI / 2, 0.5) + ab(a, -Math.PI / 2, 0.5)) * bump(t, 0.5, 0.14) + 0.025 * ab(a, 0, 0.05) * (1 - sstep(0.85, 0.95, t))
      + 0.012 * Math.sin(a * 9) * bump(t, 0.07, 0.05) + 0.015 * Math.sin(a * 5 + t * 6) * bump(t, 0.3, 0.12)
      + 0.01 * Math.sin(a * 6 + t * 16) * bump(t, 0.3, 0.13) * (1 - ab(a, 0, 0.3)),                        // diagonal drag folds above the belt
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
        const r = 0.105 + 0.095 * sstep(0.27, 0.42, t) - 0.015 * bump(t, 0.42, 0.06) - 0.06 * sstep(0.48, 0.58, t) + 0.045 * bump(t, 0.7, 0.07) - 0.085 * sstep(0.75, 1, t);
        return [r, r * 0.92, 0.02 * bump(t, 0.3, 0.08), 0, 2, 1 - 0.25 * bump(t, 0.12, 0.06)];
      }, (t, a) => 0.1 * ab(a, 0, 0.8) * bump(t, 0.34, 0.09) + 0.14 * ab(a, Math.PI, 0.7) * bump(t, 0.37, 0.07) + 0.08 * ab(a, 0, 0.5) * bump(t, 0.575, 0.035)
        + 0.12 * ab(a, Math.PI * 0.65, 0.6) * bump(t, 0.66, 0.06) + 0.08 * ab(a, -Math.PI * 0.4, 0.6) * bump(t, 0.68, 0.07)
        + 0.018 * Math.sin(a * 3 + t * 60) * bump(t, 0.53, 0.045) + 0.006 * Math.sin(a * 5 - t * 90) * bump(t, 0.8, 0.08),
      (t, a) => 1 - 0.3 * ab(a, Math.PI, 0.6) * bump(t, 0.56, 0.03) - 0.25 * ab(a, Math.PI / 2 * side, 0.8) * bump(t, 0.12, 0.06) - 0.09 * Math.max(0, -Math.sin(a * 3 + t * 60)) * bump(t, 0.53, 0.045), true);
      // A rounded sleeve cap follows the upper arm alone. A tight bend at the
      // shoulder used to turn adjacent fabric rings inside out.
      const axis = V.norm(V.sub(pts[2],pts[1]));
      const cap = V.sub(pts[1],V.mul(axis,.25)), cuff = V.lerp(pts[1],pts[2],.71);
      Je.grids[1 + k].poleNormal = V.mul(axis,-1);
      Je.sweep(1 + k, (t) => V.lerp(cap,cuff,t), () => ref, (t) => {
        const h = Math.max(0,1-t/.31);
        const r = .276 * Math.sqrt(1-h*h) - .036 * sstep(.32,1,t); return [r, r * 0.95, 0, 0, 2, 1 - 0.2 * bump(t, 0.2, 0.15)]; },
        (t, a) => 0.02 * Math.sin(a * 4 + t * 7) * t, (t, a) => 1 - 0.08 * Math.max(0, Math.sin(a * 4 + t * 7)) * t, true);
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
      if (sf === Je && !far) { const arms = coneDist(sleeves.flatMap((p) => [[p[0], p[1], 0.2, 0.265], [p[1], p[2], 0.268, 0.255]]));
        Je.seam(0, 0.45, 0.97, 0.05, arms); Je.seam(1, 0, 0.9, 0.05, torsoDist); Je.seam(2, 0, 0.9, 0.05, torsoDist); } this.st.r.updateMesh(sf.mesh, sf.p, sf.n, sf.c); }
  };

  /* ---------- looks ---------- */
  const SKINS = [[0.58, 0.34, 0.24], [0.42, 0.24, 0.15], [0.26, 0.14, 0.08], [0.15, 0.08, 0.045], [0.68, 0.42, 0.3], [0.5, 0.3, 0.2]];
  const HAIRS = [[0.07, 0.04, 0.025], [0.02, 0.015, 0.01], [0.32, 0.18, 0.08], [0.12, 0.06, 0.03], [0.5, 0.42, 0.32], [0.18, 0.1, 0.05]];
  const HEL = { gloss: [0.9, 90], matte: [0.08, 8], chrome: [1.8, 160] };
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
    this.home = team; this.teamA = h(team.a); this.teamB = h(team.b); this.teamAs = TM.hex(team.a); this.teamBs = TM.hex(team.b);
    const fill = team.house ? "#1b2f6b" : team.a, edge = team.house ? "#ffb000" : team.b;
    // The torso seam runs down the button placket. Split the front print across it.
    for (const texture of this.kitTextures || []) r.gl.deleteTexture(texture);
    this.kitTextures = [];
    const kitTexture = (cv) => {
      const tex = r.texture(cv, true);
      this.kitTextures.push(tex);
      return tex;
    };
    const shirt = (front, back) => {
      const cv = canvas(1024, 512), ctx = cv.getContext("2d");
      if (front) for (const seam of [0, 1024]) ctx.drawImage(front, seam - 150, 111, 300, 104);
      if (back) ctx.drawImage(back, 380, 89, 264, 295);
      return kitTexture(cv);
    };
    const back = backDecal(c.name || "", c.number ?? 27, fill, edge);
    const front = team.hw === "" ? null : chestDecal(team.hw || team.name, fill, edge, team.st);
    // c.top: the top of an inning. The visitors bat, and your club is in the field with your name on the pitcher's back
    const top = !!c.top, homeShirt = shirt(front, back);
    const runnerShirt = shirt(front);
    const roadShirt = shirt(chestDecal(opp.rw || opp.city || opp.name, opp.a, opp.b, opp.st === "o" ? "b" : opp.st));
    const homeCap = kitTexture(capDecal(team.cap || "D", "#f4f2ec", team.b, team.st));
    const oppCap = opp.cap ? kitTexture(capDecal(opp.cap, "#f4f2ec", opp.b, opp.st)) : null;
    // the park is the home club's: its outfield wall colour (Fenway green, Dodger blue, Wrigley's ivy, the Giants' brick)
    if (this.dugRoof) this.dugRoof.col = V.mul(h(team.a), 0.85); // the dugout roofs in the home club's colour
    if (this.wallMat) { const wc = hexL(team.wall || "#0d3321"); this.wallMat.col = team.ivy ? [0.06, 0.16, 0.04] : V.mul(wc, 1); this.wallMat.p = team.ivy ? [3, 0, 0, 0] : [1, 0, 0, 0]; }
    const hel = HEL[c.gear.helmet] || HEL.gloss;
    const lidCol = c.gear.helmet === "chrome" ? V.lerp(h(team.a), [0.85, 0.87, 0.9], 0.35) : h(team.a);
    this.batter = new Person(this, top ? this.lookFor(opp, false, {
      helmet: true, capTex: oppCap, lid: h(opp.a), lidSpec: HEL.gloss[0], lidShin: HEL.gloss[1], bat: [0.86, 0.7, 0.5], batSpec: 0.5, batGlove: h(opp.b), shirt: roadShirt, skin: 2, whiskers: "stubble", hair: HAIRS[1],
    }) : this.lookFor(team, true, {
      helmet: true, capTex: homeCap, lid: lidCol, lidSpec: hel[0], lidShin: hel[1], bat: c.gear.bat, batSpec: c.gear.batSpec, cleats: c.gear.cleats, batGlove: c.gear.gloves || h(team.b), shirt: homeShirt, skin: 4, eyeBlack: true, whiskers: "stubble", hair: HAIRS[0],
    }), { role: "batter", face: true });
    const fld = top ? team : opp;
    const oppLook = (k) => this.lookFor(fld, top, { // whoever is in the field
      mitt: true, shirt: top ? runnerShirt : roadShirt, capTex: top ? homeCap : oppCap, skin: k % SKINS.length, lid: h(fld.a),
      faceWidth: [0.279, 0.296, 0.286, 0.302][k % 4], faceHeight: [0.455, 0.438, 0.448][k % 3],
      whiskers: [null, "stubble", "horseshoe"][k % 3], hair: HAIRS[k % HAIRS.length],
    });
    this.oppA = h(opp.a);
    this.pitcher = new Person(this, Object.assign(oppLook(2), { hair: HAIRS[0], whiskers: "stubble" }, top ? { shirt: homeShirt } : null), { role: "pitcher", face: true });
    this.catcher = new Person(this, Object.assign(oppLook(3), { helmet: true, mask: true, chest: h(fld.a), shirt: null, whiskers: null }), { role: "catcher" });
    // the plate umpire: a powder-blue shirt over his chest protector, heather-grey slacks, black cap, mask and shoes
    this.ump = new Person(this, { jersey: [0.3, 0.45, 0.66], pants: [0.2, 0.205, 0.215], under: [0.3, 0.45, 0.66], socks: [0.015, 0.015, 0.018], cleats: [0.012, 0.012, 0.014], skin: SKINS[1], hair: [0.05, 0.04, 0.035], lid: [0.012, 0.013, 0.018], lidSpec: 0.2, lidShin: 20, mask: true, chest: [0.3, 0.45, 0.66] }, { role: "ump" });
    this.fielders = [];
    for (let k = 0; k < 7; k++) this.fielders.push(new Person(this, oppLook(k + 4), { role: "field", face: true, shadow: k < 4 }));
    // base runners: the club at bat, batting helmets on, one for each base
    const bat = top ? opp : team;
    this.runners = [0, 1, 2].map((k) => new Person(this, this.lookFor(bat, !top, { helmet: true, capTex: top ? oppCap : homeCap, lid: h(bat.a), shirt: top ? roadShirt : runnerShirt, skin: (k + 1) % SKINS.length, batGlove: h(bat.b), whiskers: k === 1 ? "stubble" : null, hair: HAIRS[(k + 3) % HAIRS.length] }), { role: "field", face: true, shadow: true }));
    // Reuse the home roster's materials across at-bats, including replays.
    this.lineupFaces = [this.batter, ...this.runners].map((player,i) => ({
      head: player.head.mat, hair: player.hair.mat, skin: player.neck.mat,
      faceWidth: [.288,.299,.282,.293][i], faceHeight: [.45,.44,.456,.447][i]
    }));
    this.runners.forEach((p) => p.hide(true));
    this.people = [this.batter, this.pitcher, this.catcher, this.ump, ...this.fielders, ...this.runners];
    for (const player of this.people) {
      player.drawables = Object.values(player).filter(item => item?.mesh?.vao);
    }
    this.cast = this.items.slice(before);
    this.gear = c.gear;
  };

  /* ---------- the defence ----------
     Every ball in play is acted out on one timeline (planPlay): the fielder best placed goes after it, at a real sprint
     (about 27 ft/s), the others cover the bases, and the ball goes from hand to glove: to first on a groundout, second
     then first on a double play, home on a force there, ahead of the runners after a hit. The rules have already made the
     call; a runner who is out gets there just after the throw. Fielders 0-6 are the infield and outfield, 7 the
     pitcher, 8 the catcher. All in rules feet (x across, y toward centre); P() turns them into world points. */
  const RUN = 24, REACT = 0.22;
  const BAG = [[0, 0], [63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]];
  const STAND = [null, [60.9, 61.9], [0, 124.9], [-61.2, 63.6], [0, 2.2]]; // beside each bag, on the infield side: the runner gets the bag
  const COVER = 42, ARM = 140, PIVOT = 0.4; // ft/s across to a bag, ft/s on a throw (both on the play's quickened clock), s to turn two
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  SP.actor = function (i) { return i < 7 ? this.fielders[i] : i === 7 ? this.pitcher : this.catcher; };
  SP.spotOf = function (i) { return i < 7 ? this.fieldHome[i] : i === 7 ? [0, 56.2] : [0, -2.6]; };
  // show or hide a player with a quick fade instead of a pop
  SP.crew = function (p, away, dt) {
    if (!p) return;
    const was = p.seen == null ? (away ? 0 : 1) : p.seen, now = p.seen = clamp(was + (away ? -dt : dt) / 0.2, 0, 1);
    if (p.away !== (now === 0)) p.hide(p.away = now === 0);
    if (p.diss !== 1 - now) { p.diss = 1 - now; for (const it of p.drawables) it.diss = p.diss; }
  };
  SP.battery = function (ab) { // the pitcher on the rubber and the catcher behind the plate
    this.pitcher.place(P(0, 60.5, 0.83), 0, ab.ph === "L"); this.catcher.place(P(0, -2.6, 0), Math.PI, false);
    this.pitcher.fs = null; this.catcher.fs = null;
  };
  SP.fieldPlay = function (st, dt, crouch) {
    const F = this.fielders; if (!F.length || !this.fieldHome) return;
    const bb = st.bb && !st.bb.foul ? st.bb : null;
    const key = bb ? `${bb.to.x}|${bb.to.y}|${bb.dur}` : null;
    if (!bb && this.play && st.mode === "result") this.play.free = true; // the card is up: let the throw finish behind it
    else if (key !== this.playKey) { this.playKey = key; this.play = bb ? this.planPlay(bb) : null; if (!bb && this.ab) this.battery(this.ab); }
    const pl = this.play;
    // the play runs on the ball's clock (the page's real time), not the animation's: on a slow phone the animation clock
    // falls behind, and the fielder would still be running after the ball had landed
    let T = 0, mdt = dt;
    if (pl) {
      T = pl.free ? pl.T + dt : bb && bb.dur ? Math.max(0, bb.u) * Math.max(0.6, bb.dur / 1000) : this.time - pl.t0;
      if (bb && bb.dur) { mdt = clamp(T - (pl.lastT == null ? T : pl.lastT), 0, 3); pl.lastT = T; }
      pl.T = T;
    }
    this.playDt = mdt; // the batter and runners keep the same time
    // where the ball is now, in rules feet (on the ground once it has landed)
    let ball = null;
    if (bb) { const u = clamp(bb.u, 0, 1); ball = [lerp(0, bb.to.x, u), lerp(0, bb.to.y, u)]; }
    else if (pl && pl.ballAt) ball = pl.ballAt;
    for (let i = 0; i < (pl ? 9 : 7); i++) {
      if (i === 7 && T < 0.25) continue; // he finishes his delivery first
      const p = this.actor(i), home = this.spotOf(i);
      const st0 = p.fs || (p.fs = { at: home.slice(), ph: Math.random() * 6, face: null, yaw: i === 7 ? 0 : i === 8 ? Math.PI : null, q: i === 7 ? slide(PF[2][1], -4.3) : i === 8 ? catcherPose(null) : null });
      let goal = home, pose = null, pk = 1, speed = RUN, face = null;
      const base = pl ? pl.cover.indexOf(i) : -1, to = (b) => { face = [STAND[b][0] - st0.at[0], STAND[b][1] - st0.at[1]]; };
      if (pl && i === pl.who) {
        if (T > REACT) { goal = pl.spot; speed = pl.pace; } else goal = st0.at;
        if (pl.hr && T > (pl.tc || 0) - 0.4) { // a homer: he leaps at the wall and the ball clears the glove
          const leapT = (pl.tc || 0) - 0.4, up = sm(clamp((T - leapT) / 0.4, 0, 1)), down = sm(clamp((T - (pl.tc || 0) - 0.08) / 0.34, 0, 1));
          pose = leapPose(clamp(up - down, 0, 1)); face = [-st0.at[0], -st0.at[1]];
          if (!pl.leapt && up > 0.2) { pl.leapt = true; this.dust(P(st0.at[0], st0.at[1], 0), 8, { a: 0.4, size: 1.4, speed: 3, up: 1.6, life: 0.6 }); }
        } else if (pl.carry && T > (pl.grab || 0) + 0.2) { goal = STAND[pl.carry]; speed = 30; } // first baseman, ball in hand, steps on the bag himself
        else if (pl.grab != null && T > pl.grab - 0.3 && T < pl.grab + 0.28) { pose = catchPose(pl.out && pl.air && !pl.low); pk = sm((T - pl.grab + 0.3) / 0.26); }
      } else if (pl && pl.hr && i >= 4 && i < 7 && T > REACT) {
        goal = [lerp(home[0],pl.spot[0],.48),lerp(home[1],pl.spot[1],.48)]; speed = RUN; } // the other outfielders turn and chase
      else if (base > 0) { // covering a bag
        if (T > REACT + 0.08) { goal = STAND[base]; speed = pl.runs[base]; } else goal = st0.at;
      } else if (pl && ball && T > REACT + 0.15 && i < 7) { // back up the play a few steps
        const d = [ball[0] - home[0], ball[1] - home[1]], L = Math.hypot(d[0], d[1]), step = Math.min(L * 0.15, 18);
        goal = L > 1 ? [home[0] + (d[0] / L) * step, home[1] + (d[1] / L) * step] : home; speed = 12;
      } else if (pl) goal = i < 7 ? st0.at : home;
      else speed = 14; // jog back between pitches
      if (pl) for (const t of pl.throws) {
        if (t.to === base && T > t.rel - 0.1) { // the throw is coming to him
          const src = this.actor(t.from).fs; if (src && T < t.arr + 0.25) face = [src.at[0] - st0.at[0], src.at[1] - st0.at[1]];
          if (T > t.arr - 0.4 && T < t.arr + 0.3) { pose = RECV; pk = sm((T - t.arr + 0.4) / 0.3); }
        }
        if (t.from === i && T > t.rel - 0.34 && T < t.rel + 0.4) { to(t.to); pose = throwPose(clamp((T - t.rel + 0.28) / 0.5, 0, 1)); pk = 1; if (i === pl.who) goal = st0.at; }
      }
      // Once the throws are complete break coverage and reset the defense.
      if(pl?.free && T>pl.end+.45){
        goal=i===7?[0,60.5]:home;
        speed=14; face=null; pose=null;
      }
      // move toward the goal
      const dx = goal[0] - st0.at[0], dy = goal[1] - st0.at[1], L = Math.hypot(dx, dy), stepL = Math.min(L, speed * mdt);
      if (L > 1e-3) { st0.at[0] += (dx / L) * stepL; st0.at[1] += (dy / L) * stepL; }
      const clock = pl ? (pl.air ? 1.8 : 1.18) : 1, moving = L > 0.4 && stepL > 0, vk = moving ? clamp(stepL / Math.max(mdt, 1e-3) / (RUN * clock), 0.35, 1) : 0;
      st0.vk = lerp(st0.vk || 0, vk, 1 - Math.exp(-dt * 10));
      if (moving && !pose) st0.ph = advanceGait(st0.ph, stepL, Math.min(1, st0.vk * 1.15)); // feet keep pace with the ground (no sliding)
      // which way he faces: where he runs, else the ball, else the plate
      if (!face) face = moving ? [dx, dy] : ball ? [ball[0] - st0.at[0], ball[1] - st0.at[1]] : [-st0.at[0], -st0.at[1]];
      const mound = 0.83 * clamp(1.5 - far(st0.at, [0, 60.5]) / 9, 0, 1), w = P(st0.at[0], st0.at[1], i === 7 ? mound : 0), fw = P(face[0], face[1], 0);
      const want = Math.atan2(fw[0], fw[2]), cur = st0.yaw == null ? want : st0.yaw;
      let dyaw = want - cur; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
      st0.yaw = cur + dyaw * (1 - Math.exp(-dt * (pose ? 16 : 9)));
      p.place(w, st0.yaw, p.mirror);
      const stand = readyPose(this.time + i * 1.3, pl ? 0 : crouch);
      let q = st0.vk > 0.05 ? lerpPose(stand, runPose(st0.ph, Math.min(1, st0.vk * 1.15)), clamp(st0.vk * 3, 0, 1)) : stand;
      if (pose) q = lerpPose(q, pose, pk);
      if (pl && st0.q) {
        const target = q;
        q = lerpPose(st0.q, target, 1 - Math.exp(-dt * 26));
        if (moving && !pose) {
          q.footL = target.footL;
          q.footR = target.footR;
        }
      } // no jump from one action to the next
      st0.q = q; p.pose(q);
    }
  };
  // the streak behind a ball in a fielder's hands: it follows a throw, and fades away while he holds it
  SP.trace = function (at) {
    const t = this.tracer, l = t[t.length - 1];
    if (!l || V.len(V.sub(l, at)) > 0.6) { t.push(at); if (t.length > 40) t.splice(0, 3); } else t.splice(0, 4);
  };
  // where the ball is once a fielder has it: in his glove, in his throwing hand, in the air, in the next man's glove
  SP.heldBall = function (pl) {
    const T = pl.T; if (pl.grab == null || T < pl.grab) return null;
    let at = this.actor(pl.who).handsW.L;
    for (const t of pl.throws) {
      const from = this.actor(t.from).handsW, rec = this.actor(pl.cover[t.to]).handsW;
      if (T < t.rel) { if (T > t.rel - 0.26) at = from.R; break; }
      if (!t.hand) t.hand = from.R.slice(); // it leaves from his hand
      if (T < t.arr) { const r = (T - t.rel) / (t.arr - t.rel); at = V.add(V.lerp(t.hand, rec.L, r), [0, 4 * r * (1 - r) * t.lob, 0]); break; }
      at = rec.L;
    }
    pl.ballAt = [at[0], -at[2]];
    return at;
  };
  /* ---------- base runners ----------
     Rules feet. Bases in order: home, first, second, third, home. A runner takes a lead toward the next base and
     leans in with each pitch; on a ball in play everyone runs to where the rules put them (a fly ball out holds them
     until the catch). A runner who is put out goes to the next base and then leaves the field. */
  const BASES = [[0, 0], [63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]];
  const LEAD = [0, 12, 15, 9];
  const along = (b, d) => { // a point d feet past base b on the way around
    let i = b; while (d > 90 && i < 4) { d -= 90; i++; }
    if (i >= 4) return BASES[4].slice();
    if (d === 90) return BASES[i+1].slice();
    const a = BASES[i], c = BASES[i + 1]; return [a[0] + ((c[0] - a[0]) * d) / 90, a[1] + ((c[1] - a[1]) * d) / 90];
  };
  // Match the incoming and outgoing tangents through each intermediate
  // bag. The runner widens the approach and still crosses the exact corner.
  function roundBag(at,d,start,finish) {
    const i=Math.round(d/90), delta=d-i*90;
    if(i<=start || i>=finish || Math.abs(delta)>=36) return at;
    const w=1-Math.abs(delta)/36;
    return at.map((x,j)=>{
      const into=(BASES[i][j]-BASES[i-1][j])/90;
      const away=(BASES[i+1][j]-BASES[i][j])/90;
      return x+delta*w*w*((into+away)*Math.SQRT1_2-(delta<0?into:away));
    });
  }
  function baseStride(ph,k,d,start,finish) {
    const i=Math.round(d/90), delta=d-i*90;
    if(i<=start || i>finish) return runPose(ph,k);
    const weight=sm(1-Math.abs(delta)/19);
    // Align mid-stance with the bag without changing the play clock.
    const target=TAU*(.155+delta/gaitOf(k).cycle);
    const err=target-ph;
    return runPose(ph+weight*(err-Math.PI*Math.round(err/Math.PI)),k,
      i<finish ? .34*k*sm(1-Math.abs(delta)/26) : 0);
  }
  const dugout=d=>[d*.95, .0028*d*d-.25*d];
  SP.placeRunners = function (on) {
    this.runPlan = null; this.runKey = null;
    (this.runners || []).forEach((p, i) => {
      const b = i + 1, here = !!on[i];
      p.hide(!here); p.rs = here ? { b, d: LEAD[b], at: along(b, LEAD[b]), ph: 0, vk: 0, yaw: null, gone: false } : null;
    });
  };
  // where everyone on base goes. A fly ball out sends them back to the bag until the catch; with two outs they go on contact
  SP.planRuns = function (bb) {
    const before = [3, 2, 1].filter((b) => bb.rb[b - 1]), dest = [], plan = {}, T = Math.max(0.6, (bb.dur || 1500) / 1000);
    const out = bb.out && !bb.walk, tag = out && !bb.ground && !bb.over, wait = tag ? T : 0.12;
    const force = out && bb.ground && !bb.dp && !bb.over && bb.rb.every(Boolean) && bb.ra.every(Boolean); // bases loaded, the out is at home
    if (out && bb.over) before.forEach(b => {
      // On a third out no other runner can be shown crossing home.
      plan[b]={to:b+1,out:!!bb.dp && b===1,stranded:b===3};
    });
    else if (bb.dp) before.forEach(b => { plan[b]={to:b+1,out:b===1}; });
    else if (force) before.forEach((b) => { plan[b] = { to: b + 1, out: b === 3 }; });
    else if(bb.walkoff && bb.reach && !bb.hr) {
      // Stop when the winning run crosses. Trailing runners are not outs.
      const bases=Number(bb.bk[0]);
      before.forEach((b,i)=>{ plan[b]={to:i<bb.runs?4:Math.min(3,b+bases),out:false}; });
    } else {
      for (let k = 0; k < bb.runs; k++) dest.push(4);
      [3, 2, 1].forEach((b) => { if (bb.ra[b - 1]) dest.push(b); });
      if (bb.reach || bb.runs > before.length) dest.pop(); // the batter takes the last base reached (or his own run)
      before.forEach((b, k) => { const to = dest[k]; plan[b] = to != null && to >= b ? { to, out: false } : { to: Math.min(4, b + 1), out: true }; });
    }
    return {wait,plan,tag,force,until:out && bb.over && !bb.ground ? T : Infinity,
      speed:bb.walk?15:bb.hr?20:26};
  };
  // Feet-first slide. The leading ankle follows the original path to the bag,
  // so only the pose changes. The trailing knee folds under the runner.
  const FEET_FIRST = {
    pelvis: [0,.81,-2.78], hipYaw: -.12, chestYaw: .16, lean: -.51, tilt: -.13,
    footL: [.22,.07,0], footR: [-.66,.04,-1.72], fyL: .08, fyR: -.74,
    gHand: [1.28,1.4,-3.32], tHand: [-1.2,.52,-3.51], head: -.08, kneeOut: .55
  };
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
    if (rp) { T = rp.free ? (rp.elapsed+=dt) : ballClock ? Math.max(0, bb.u) * Math.max(0.6, bb.dur / 1000) : this.time - rp.t0;
      if (ballClock) { rdt = clamp(T - (rp.lastT == null ? T : rp.lastT), 0, 3); rp.lastT = T; } }
    this.runners.forEach((p, i) => {
      const r = p.rs; if (!r || r.gone) return;
      const b = i + 1, go = rp && rp.plan[b] && T > rp.wait && T < rp.until;
      let moving = false, dir = null;
      if (go) {
        const pl = rp.plan[b], end = (pl.to - b) * 90 - (pl.stranded ? 16 : 0), step = (pl.speed || rp.speed) * rdt;
        // Advance to the last leg only across an editorial camera cut.
        if(bb?.arrival!=null && !r.cut && end>0){
          r.cut=true;
          r.d=Math.max(r.d,end-(pl.to===4 ? 31-9*b : 21));
          r.at=along(b,r.d);
        }
        const travel = Math.min(step, Math.max(0,end-r.d));
        if (r.d < end) { const was = r.at; r.d += travel; r.at = roundBag(along(b,r.d),90*b+r.d,b,pl.to); dir = [r.at[0] - was[0], r.at[1] - was[1]]; moving = true;
          const ph0 = r.ph; r.ph = advanceGait(r.ph, travel, bb && bb.trot ? 0.55 : 0.85);
          if (Math.floor(ph0 / Math.PI) !== Math.floor(r.ph / Math.PI) && this.surface(r.at[0], r.at[1]) === "dirt") this.dust(P(r.at[0], r.at[1], 0), 2, { a: 0.28, size: 1, speed: 1.2, up: 0.8, life: 0.7 }); // spikes kicking up the base path
          if (r.d >= end && !pl.out && pl.to < 4) { const d2 = dir ? V.norm(P(dir[0], dir[1], 0)) : [0, 0, 0]; this.dust(P(r.at[0], r.at[1], 0), 12, { a: 0.45, size: 1.7, speed: 3, up: 1.4, dir: V.mul(d2, 4) }); } } // pulling up at the bag
        else if(pl.stranded){r.gone=true;p.hide(true);return;}
        else if (pl.to===4 && !pl.out) {
          // Continue through home, then turn into foul ground at the first-base dugout.
          r.exit=(r.exit||0)+rdt*17;
          if(r.exit>=100){r.gone=true;p.hide(true);return;}
          const old=r.at;
          r.at=dugout(r.exit);
          dir=[r.at[0]-old[0],r.at[1]-old[1]];
          r.ph=advanceGait(r.ph,rdt*17,.65); moving=true;
          r.slide=Math.max(0,(r.slide||0)-rdt*3);
          r.skid=false;
        } else if(pl.out) {
          r.doneT ??= T;
          if(T-r.doneT>.85){r.gone=true;p.hide(true);return;}
        }
        if (!r.exit && !st.reducedMotion && (pl.out || (rp.tag && pl.to === 4))) {
          const remaining = end - r.d;
          r.slide = sm(1 - remaining / 14);
          if (r.slide > .75 && !r.skid) {
            r.skid = true;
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
      if (!r.skid) r.yaw = cur + dy * (1 - Math.exp(-dt * 10));
      p.place(P(r.at[0], r.at[1], 0), r.yaw, false);
      const ready = readyPose(this.time + i * 0.9, 0.8);
      const rk = bb && bb.trot ? 0.55 : 0.85;
      const stride = r.vk > .05 ? lerpPose(ready, go && !r.exit ? baseStride(r.ph,rk,90*b+r.d,b,rp.plan[b].to) : runPose(r.ph,rk), clamp(r.vk*3,0,1)) : ready;
      p.pose(r.slide ? lerpPose(stride, FEET_FIRST, r.slide) : stride);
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
      B.bat.model = segment(a, V.add(a, V.mul(dir, L)), 1); B.bat.nm = null;
    }
    const end=to*90+(out?14:0),top=bb.walk?15:hr?20:25;
    if(bb.arrival!=null && !r.cut){
      r.cut=true; r.d=Math.max(r.d,end-31);
      r.at=to===1 ? [lerp(box[0],63.6,r.d/90),lerp(box[1],63.6,r.d/90)] : along(to-1,r.d-(to-1)*90);
      r.yaw=null;
    }
    const sp = r.leg!=null ? 26 : bb.trot ? 24 : out && pl ? (pl.air && pl.T > pl.grab ? 16 : pl.beat ? clamp(90 / (pl.beat + 0.2 - 0.32), 16, 28) : 26) : top; // a showcase homer trots; an out eases up once the ball is caught
    let at, dir = null;
    if (r.d < end) { const was = r.at || box;
      const brake=hr || out || bb.walk ? 1 : .4+.6*sm((end-r.d)/9);
      const step=Math.min(end-r.d,sp*brake*dt); r.d += step; r.ph = advanceGait(r.ph, step, bb.trot ? 0.7 : hr ? 0.7 : 0.9); at = null; dir = was; }
    // the first stretch starts from the batter's box, not the plate
    const d = r.d, k = clamp(d / 90, 0, 1);
    if (d <= 90) at = [lerp(box[0], 63.6, k) + (out && d > 76 ? (d - 76) * 0.05 : 0), lerp(box[1], 63.6, k)];
    else if (out) at = [63.6 + (d - 90) * 0.7, 63.6 + (d - 90) * 0.15];
    else at = along(1, d - 90);
    if(!out) at=roundBag(at,d,0,to);
    if(r.d>=end && (hr || out)){
      dir=r.at || at;
      r.exit=Math.min(100,(r.exit||0)+dt*17);
      at=hr?dugout(r.exit):[at[0]+.39*r.exit,at[1]-.65*r.exit];
      r.ph=advanceGait(r.ph,dt*17,.7);
      if(r.exit>=100) B.hide(true);
    }
    const moving = dir && Math.hypot(at[0] - dir[0], at[1] - dir[1]) > 1e-3;
    const face = moving ? [at[0] - dir[0], at[1] - dir[1]] : [-at[0], 60.5 - at[1]];
    r.at = at; r.vk = lerp(r.vk, moving ? (hr ? 0.6 : 1) : 0, 1 - Math.exp(-dt * 10));
    const fw = P(face[0], face[1], 0), want = Math.atan2(fw[0], fw[2]), cur = r.yaw == null ? want : r.yaw;
    let dy = want - cur; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (moving || r.leg == null) r.yaw = cur + dy * (1 - Math.exp(-dt * 12)); // in the replay he holds his line across the plate
    B.look.flapSide = R ? 1 : -1; // in the box a left-handed hitter is a mirror image; on the bases he isn't, so his flap moves with him
    B.place(P(at[0], at[1], 0), r.yaw, false);
    const ready = readyPose(this.time, 0), bk = bb.trot || hr ? 0.7 : 0.9;
    if (!out && !hr) {
      ready.pelvis=[0,3.16+.022*Math.sin(this.time*2),0]; ready.kneeOut=.22;
      ready.footL=[.17,.02,0]; ready.footR=[-.69,.02,-.22];
      ready.lean=.12; ready.gHand=[.86,2.94,.35]; ready.tHand=[-.86,2.94,.35];
    }
    const running=out || r.exit ? runPose(r.ph,bk) : baseStride(r.ph,bk,d,0,to);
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
      stride.lean+=.24*push;
      stride.pelvis[1]-=.16*push;
      stride.head+=(R?-.42:.42)*push;
    }
    if (cheer != null) {
      const lift = sm(cheer/.35), pump = sm((cheer-.36)/.25) - sm((cheer-.61)/.24);
      stride.tHand = V.lerp(stride.tHand, [-1.04,6.32-.95*pump,.52],lift);
      stride.lean *= 1-.75*lift;
      stride.head += .32*lift;
      stride.tilt += .07*lift;
    }
    B.pose(stride);
  };

  // who goes after the ball, who covers each bag, and when every catch and throw happens
  SP.planPlay = function (bb) {
    const T = Math.max(0.6, (bb.dur || 1500) / 1000), land = [bb.to.x, bb.to.y], air = !bb.ground, out = !!bb.out && !bb.hr;
    const Ll = Math.hypot(land[0], land[1]) || 1, along = (d) => [(land[0] / Ll) * d, (land[1] / Ll) * d];
    // a hit keeps rolling: a grounder goes through to the outfield, a drive off the wall comes back off it
    const wall = this.park && S.parks ? S.parks.simWall(this.park, Math.atan2(land[0], land[1]) / D2R) : 1e9;
    let stop = Ll + (air ? 14 : Math.max(8, 200 - Ll)); if (stop > wall - 8) stop = wall - 18; if (bb.hr) stop = Ll * 0.95;
    const rest = along(stop), rollT = air ? 0.45 : 0.75;
    let who = 0, best = 1e9, spot = land, tc = T, cu = 1;
    for (let i = 0; i < 9; i++) {
      const h = this.spotOf(i);
      if (i > 6 && (!out || Ll > 75)) continue; // the pitcher and catcher only take the short ones
      if (!out && !air && i < 4) continue; // it's through the infield
      let s = out ? land : air ? land : rest, t = T, u = 1;
      const needAt = (q) => far(q, h) / (RUN * (air ? 1.8 : 1.18)) + REACT;
      if (out && !air) { // grounders: cut it off where its path passes closest, or sooner if he can get there in time
        u = clamp((h[0] * land[0] + h[1] * land[1]) / (Ll * Ll), 0.15, 1);
        for (let v = 0.15; v <= 1.001; v += 0.05) if (needAt([land[0] * v, land[1] * v]) <= T * v - 0.08) { u = Math.max(v, Math.min(u, 1)); break; }
        s = [land[0] * u, land[1] * u]; t = T * u; // the ball rolls out at an even pace (see the ball below)
      }
      const score = needAt(s) - t + far(s, h) * 0.002 + (i === 8 ? 0.15 : 0);
      if (score < best) { best = score; who = i; spot = s; tc = t; cu = u; }
    }
    const h = this.spotOf(who), fast = RUN * (air ? 1.8 : 1.18); // the flight is shown faster than real hang time, so the fielders run on the same quickened clock
    if (!out) spot = rest;
    const dist = far(spot, h);
    // an out is always made: if it's a long run he goes all out (a full sprint) and still gets there first.
    // On a hit the ball gets there before him: he picks it up once it has rolled out
    const pace = out ? clamp(dist / Math.max(0.3, tc - REACT - 0.15), 6, fast * 2.5) : clamp(dist / Math.max(0.3, T + rollT - REACT), 4, fast);
    const grab = bb.hr ? null : out ? tc : Math.max(T + rollT, REACT + dist / pace) + 0.05;
    const runs = this.planRuns(bb), pl = { t0: this.time, T: 0, who, spot, pace, grab, out, air, low: false, cu: out && !air ? cu : 1, stop: rest, rollT, force: runs.force, cover: [], runs: [], throws: [], carry: 0, beat: 0, key: `${bb.to.x}|${bb.to.y}|${bb.dur}` };
    if (bb.hr) { // the nearest outfielder sprints to this park's wall and leaps; the ball is timed to clear his glove
      const ang = Math.atan2(land[0], land[1]), deg = clamp(ang / D2R, -45, 45);
      const wR = this.park && S.parks ? S.parks.simWall(this.park, deg) : S.wall(deg);
      const uW = clamp(wR / Ll, 0.55, 0.94), spotW = [Math.sin(ang) * (wR - 7), Math.cos(ang) * (wR - 7)];
      let whoW = 4, bestW = 1e9;
      [4, 5, 6].forEach((i) => { const h0 = this.spotOf(i), d = Math.hypot(spotW[0] - h0[0], spotW[1] - h0[1]); if (d < bestW) { bestW = d; whoW = i; } });
      const h0 = this.spotOf(whoW), distW = Math.hypot(spotW[0] - h0[0], spotW[1] - h0[1]), tc = T * uW;
      return Object.assign(pl, { who: whoW, spot: spotW, pace: clamp(distW / Math.max(0.28, tc - REACT - 0.35), 10, RUN * 2.6), tc, end: T, hr: true, uW, leapt: false, air: true, out: false, grab: null });
    }
    // which bags the ball goes to
    let bags = [];
    if (out && !air) bags = runs.force ? [4] : bb.dp ? [2, 1] : [1];
    else if (out) { const up = Object.keys(runs.plan).filter((b) => runs.tag && runs.plan[b].to > +b).map((b) => runs.plan[b].to); bags = up.length ? [Math.max(...up)] : Ll > 170 && !bb.over ? [2] : []; }
    else bags = [{ "1B": 2, "2B": 3, "3B": 4 }[bb.bk] || 2];
    if (out && !air && bags.length === 1 && bags[0] === 1 && far(spot, STAND[1]) < 26) { pl.carry = 1; bags = []; } // close enough: he takes it himself
    // everyone else in the infield takes a bag: the pairing with the least running (the pitcher only if he's needed)
    const need = [1, 2, 3].filter((b) => b !== pl.carry), men = [0, 1, 2, 3, 7].filter((i) => i !== who); if (who === 8) need.push(4);
    let low = 1e9, pick = null;
    const pair = (k, got, sum) => { if (sum >= low) return; if (k === need.length) { low = sum; pick = got.slice(); return; }
      men.forEach((i) => { if (!got.includes(i)) { got[k] = i; pair(k + 1, got, sum + far(this.spotOf(i), STAND[need[k]]) + (i === 7 ? 18 : 0)); got.length = k; } }); };
    pair(0, [], 0);
    pl.cover = [-1, -1, -1, -1, 8]; if (who === 8) pl.cover[4] = -1;
    need.forEach((b, k) => { pl.cover[b] = pick[k]; }); if (pl.carry) pl.cover[pl.carry] = who;
    // the throws, one after the other: never before the next man is at his bag, and after a runner who is safe
    const there = (b) => REACT + 0.1 + far(this.spotOf(pl.cover[b]), STAND[b]) / COVER;
    let from = who, at = spot, t = grab + 0.55;
    const hold = !out ? T + 1.5 : runs.tag && bags.length && Object.keys(runs.plan).some((b) => runs.plan[b].to > +b) ? T + 90 / runs.speed + 0.15 : 0;
    bags.forEach((b) => {
      const d = far(at, STAND[b]), fly = clamp(d / ARM, 0.28, 1.7), arr = Math.max(t + fly, there(b) + 0.06, hold);
      pl.throws.push({ from, to: b, rel: arr - fly, arr, lob: clamp(d * 0.035, 0.4, 9) });
      from = pl.cover[b]; at = STAND[b]; t = arr + PIVOT;
    });
    const last = pl.throws[pl.throws.length - 1];
    if (out && !air) pl.beat = pl.carry ? grab + 0.2 + far(spot, STAND[1]) / 30 : last.to === 1 ? last.arr : 0;
    for (let b = 1; b < 5; b++) if (pl.cover[b] >= 0) {
      const c = pl.throws.find((q) => q.to === b), by = c ? c.arr : T + 1.1;
      pl.runs[b] = clamp(far(this.spotOf(pl.cover[b]), STAND[b]) / Math.max(0.2, by - 0.1 - REACT - 0.08), 14, COVER * 1.1);
    }
    pl.end = Math.max(last ? last.arr : grab, pl.beat);
    return pl;
  };

  // where the fielders stand: standard, a pull shift, the infield in, or no-doubles depth
  SP.setAB = function (ab) {
    this.ab = ab; this.departure=null; this.bRun=null; this.batter.hide(false);
    const face = this.lineupFaces[(ab.bi || 0) % this.lineupFaces.length];
    const hitter = this.batter;
    hitter.head.mat = face.head;
    hitter.hair.mat = face.hair;
    hitter.neck.mat = hitter.earL.mat = hitter.earR.mat = face.skin;
    hitter.look.faceWidth = face.faceWidth;
    hitter.look.faceHeight = face.faceHeight;
    const pullSide = ab.bh === "R" ? -1 : 1; // RHH pull to the left side (-x)
    let pos = [[60, 88], [30, 126], [-30, 126], [-60, 88], [-165, 255], [0, 305], [165, 255]];
    if (ab.shift === "shift") pos = [[pullSide * -55, 95], [pullSide * 8, 138], [pullSide * 40, 130], [pullSide * 72, 98], [pullSide * 150, 275], [pullSide * 40, 310], [pullSide * -140, 270]];
    if (ab.shift === "in") pos = [[52, 72], [20, 92], [-20, 92], [-52, 72], [-160, 250], [0, 295], [160, 250]];
    if (ab.shift === "deep") pos = [[62, 86], [30, 128], [-30, 128], [-62, 86], [-185, 285], [0, 340], [185, 285]];
    if (ab.runners && ab.runners[0] && ab.shift !== "shift") pos[0] = [69, 60]; // the first baseman holds the runner on
    this.fieldHome = pos.map((q) => q.slice());
    this.fielders.forEach((p, i) => { const [x, f] = pos[i]; const w = P(x, f, 0); p.place(w, Math.atan2(-w[0], -w[2]), false); p.fs = null; });
    this.play = null; this.playKey = null;
    this.placeRunners(ab.runners || [0, 0, 0]);
    const R = ab.bh === "R";
    this.batter.place(P(R ? -3.2 : 3.2, 0.4, 0), R ? Math.PI / 2 : -Math.PI / 2, !R); // a step off the plate keeps the sightline open
    this.batter.look.flapSide = 1;
    this.battery(ab);
    this.ump.place(P(R ? -1.9 : 1.9, -7.2, 0), Math.PI, false);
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
      x.lineWidth = 8; x.strokeStyle = "#000"; x.strokeText(b.big, W / 2, H / 2 - 6); x.fillStyle = "#fff"; x.fillText(b.big, W / 2, H / 2 - 6);
      if (b.sub) { x.font = `800 22px ${DISPLAY}`; x.fillStyle = "#000"; x.fillText(b.sub, W / 2, H - 13); }
    } else {
      x.fillStyle = css(A, 0.85); x.fillRect(0, 0, W, 46);
      x.font = `italic 900 36px ${DISPLAY}`; x.textAlign = "left"; x.fillStyle = "#fff"; x.fillText("DINGERS", 14, 24);
      x.textAlign = "right"; x.font = `800 22px ${DISPLAY}`; x.fillStyle = css(B); x.fillText(b.no || "", W - 14, 25);
      if (b.count) {
        // the line: both clubs and their runs, an arrow on whoever is batting
        const teams = b.teams || [["HOME", A], ["AWAY", this.oppA || [0.5, 0.5, 0.5]]], sc = b.score || [0, 0];
        x.font = `800 18px ${DISPLAY}`; x.fillStyle = "#8b95ab"; x.textAlign = "right"; x.fillText("R", 238, 60);
        [0, 1].forEach((k) => {
          const y = 86 + k * 38;
          x.fillStyle = css(teams[k][1]); x.fillRect(16, y - 14, 8, 28);
          x.textAlign = "left"; x.font = `900 32px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(teams[k][0], 34, y + 1);
          x.textAlign = "right"; x.font = `900 36px ${DISPLAY}`; x.fillStyle = "#ffd54a"; x.fillText(String(sc[k]), 238, y + 1);
          if (k === (b.bat || 0)) { x.fillStyle = "#cfd6e6"; x.beginPath(); x.moveTo(126, y - 7); x.lineTo(138, y); x.lineTo(126, y + 7); x.fill(); }
        });
        // ball, strike and out lights
        const [bb, ss] = b.count.split("-").map(Number);
        const lights = (label, n, max, x0, col) => {
          x.textAlign = "left"; x.fillStyle = "#cfd6e6"; x.font = `800 20px ${DISPLAY}`; x.fillText(label, x0, 168);
          for (let i = 0; i < max; i++) { x.beginPath(); x.arc(x0 + 26 + i * 21, 168, 7.5, 0, 7); x.fillStyle = i < n ? col : "#1a2232"; x.fill(); }
        };
        lights("B", bb, 3, 16, "#38e07b"); lights("S", ss, 2, 108, "#ff4b4b"); lights("O", b.outs || 0, 2, 180, "#ffb000");
        x.fillStyle = "#1a2232"; x.fillRect(256, 56, 2, 128);
        // the count, big, and the inning
        x.textAlign = "center"; x.font = `900 84px ${DISPLAY}`; x.fillStyle = "#fff"; x.fillText(b.count, 384, 104);
        x.font = `800 22px ${DISPLAY}`; x.fillStyle = "#cfd6e6"; x.fillText(b.inning || "", 384, 162);
        // the last pitch: speed and type along the bottom
        x.fillStyle = "#0b1120"; x.fillRect(0, 190, W, 34);
        x.textAlign = "left"; x.font = `800 18px ${DISPLAY}`; x.fillStyle = "#8b95ab"; x.fillText("LAST PITCH", 16, 208);
        x.textAlign = "right";
        if (b.mph) { x.font = `900 26px ${DISPLAY}`; x.fillStyle = css(B); x.fillText(b.mph, W - 16, 208); }
        else { x.font = `800 20px ${DISPLAY}`; x.fillStyle = "#8b95ab"; x.fillText("FIRST PITCH COMING", W - 16, 208); }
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
  const DUST = { dirt: [0.62, 0.38, 0.22], track: [0.4, 0.29, 0.21], chalk: [1.35, 1.35, 1.3] };
  SP.dust = function (at, n, o) {
    o = o || {}; const col = DUST[o.kind || "dirt"];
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
    this.r.post.flash = Math.max(this.r.post.flash || 0, 0.12);
    const pick = () => cols[(Math.random() * cols.length) | 0];
    if (kind === "ring") { // a flat ring of stars, tilted a little toward the plate
      const c = pick(), tilt = 0.5 + Math.random() * 0.5, sp = 90;
      for (let i = 0; i < 90; i++) { const t = (i / 90) * Math.PI * 2, v = [Math.cos(t) * sp, Math.sin(t) * sp * tilt, Math.sin(t) * sp * (1 - tilt) * 0.6];
        this.emit({ p: at.slice(), v, g: 14, drag: 1.3, life: 2, size: 3.3, col: c, a: 2.4, trail: Math.random() < 0.3 ? 0.25 : 0 }); }
    } else if (kind === "willow") { // golden willow: slow stars that hang and drift down, twinkling, on long trails
      for (let i = 0; i < 110; i++) { const th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1), sp = 64 * (0.7 + Math.random() * 0.3);
        this.emit({ p: at.slice(), v: [Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], g: 9, drag: 1.6, life: 3.4 * (0.8 + Math.random() * 0.4), size: 3, col: GOLD, a: 2.4, tw: 1, trail: Math.random() < 0.25 ? 0.7 : 0 }); }
    } else if (kind === "crossette") { // a few big stars that each split in four
      const c = pick();
      for (let i = 0; i < 8; i++) { const th = (i / 8) * 6.283 + Math.random() * 0.3, sp = 64, v = [Math.cos(th) * sp, (Math.random() - 0.2) * 24, Math.sin(th) * sp];
        this.emit({ p: at.slice(), v, g: 12, drag: 0.8, life: 0.55, size: 3.4, col: c, a: 3, trail: 0.3,
          boom: (p) => { for (let k = 0; k < 4; k++) { const t2 = (k / 4) * 6.283 + th; this.emit({ p: p.slice(), v: [Math.cos(t2) * 42, Math.sin(t2) * 42, (Math.random() - 0.5) * 26], g: 14, drag: 1.2, life: 1.2, size: 3, col: c, a: 2.4, trail: 0.25 }); } } }); }
    } else { // peony: a full sphere in the club colours, with a white glitter core
      this.burst(at, 140, { speed: 100, cols, g: 16, drag: 1.2, life: 2.1, size: 3.3, a: 2.2 });
      for (let i = 0; i < 45; i++) { const th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1), sp = 32 * Math.random();
        this.emit({ p: at.slice(), v: [Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], g: 6, drag: 1.5, life: 1.3, size: 2.2, col: WHITE, a: 3, tw: 1 }); }
    }
    this.burst(at, 16, { speed: 10, cols: [WHITE], g: 6, drag: 2, life: 0.22, size: 3.2, a: 3 }); // the flash of the break
  };
  SP.stepParts = function (dt, start) {
    let n = start; const out = this.pts, keep = [], born = [], booms = [];
    for (const q of this.parts) {
      q.age += dt; if (q.age >= q.life) { if (q.boom) booms.push(q); continue; } keep.push(q);
      const k = Math.exp(-q.drag * dt); q.v = V.mul(q.v, k); q.v[1] -= q.g * dt; q.p = V.add(q.p, V.mul(q.v, dt));
      if (q.p[1] < 0.05 && q.g > 0) { q.p[1] = 0.05; q.v[1] *= -0.3; }
      const fade = 1 - q.age / q.life;
      let a = q.a * fade;
      if (q.tw) a *= Math.random() < 0.55 ? 1 : 0.12; // glitter: stars that flicker on and off
      if (q.trail && this.parts.length + born.length < 4200) born.push({ p: q.p.slice(), v: [(Math.random() - 0.5) * 3, -2 - Math.random() * 3, (Math.random() - 0.5) * 3], g: 4, drag: 2, life: q.trail * (0.5 + Math.random() * 0.5), age: 0, size: q.size * 0.55, col: q.col, a: q.a * 0.45 * fade });
      if (n < 5990) { out.set([q.p[0], q.p[1], q.p[2], q.col[0], q.col[1], q.col[2], a, q.size], n * 8); n++; }
    }
    this.parts = keep.concat(born);
    for (const q of booms) q.boom(q.p);
    return n - start;
  };
  SP.point = function (n, p, col, a, size) { if (n >= 5990) return n; this.pts.set([p[0], p[1], p[2], col[0], col[1], col[2], a, size], n * 8); return n + 1; };

  /* ---------- camera director ---------- */
  const CAM = (typeof location !== "undefined" && /[?&]cam=(high|mid)\b/.exec(location.search) || [])[1]; // compare cameras on a real phone
  const SHOTS = {
    // the camera sits on the side away from the batter, so his body never hides the far edge of the plate
    // short: a phone turned sideways. A closer, lower camera makes the near plate (and the zone and ball) grow more than
    // the far mound, so they stay at least as big as on an upright phone
    // 8.2 ft up, 18 ft back: the biggest strike zone, and the widest gap between a knee-high strike and a ball just under
    // it. The catcher and umpire would block the plate from here, so they're hidden until the pitch is over ("cutaway",
    // below): if that ever changes, the camera has to go back up to about 14 ft.
    // ?cam=mid (14 ft) and ?cam=high (23 or 28 ft) bring back the earlier cameras to compare on a real phone.
    plate: (bh, wide, short, camera) => { const s = bh === "L" ? -1 : 1;
      if (camera === "mid") return short ? { eye: P(s * 1.3, -19, 14), at: P(0, 22, 2.4), fov: 34 } : { eye: P(s * 1.5, -18, 14), at: P(0, 18, 2.2), fov: wide ? 26 : 29 };
      if (short && camera !== "high") return { eye: P(s * 0.45, -19, 8.6), at: P(0, 18, 2.6), fov: 31 };
      if (camera === "high") return wide ? { eye: P(s * 1.6, -31, 23), at: P(0, 9, 2.6), fov: 26 } : { eye: P(s * 1.6, -29, 28), at: P(0, 18, 1.6), fov: 29 };
      return { eye: P(s * 0.5, -18, 8.2), at: P(0, 18, 2.55), fov: wide ? 26 : 29 }; },
    // the reaction shot: low from the side the batter faces
    punch: (bh) => { const s = bh === "L" ? 1 : -1; return { eye: P(s * 15, 11, 5.2), at: P(s * 2.6, 0.2, 4.2), fov: 24 }; },
  };
  // the home run replay's trip round the bases, in feet run from the plate: rounding first, rounding second, then home
  const TROT = [
    { from: 70, to: 114, eye: [34, 66, 6], fov: 27 },
    { from: 164, to: 208, eye: [-4, 88, 6], fov: 27 },
    { from: 318, to: 360, eye: [5, -17, 5], fov: 27 },
  ];
  // pitching: the TV camera out past the mound, over your shoulder. Nothing about it moves while you pitch
  const MOUND = { eye: [-3, 112, 13.4], at: [0.35, 0, 2.1] };
  SP.trotLegs = TROT.map((l) => ({ ms: ((l.to - l.from) / 26) * 1000 }));
  SP.shot = function (name, o) {
    // already on the plate view (the Pitch button asks for it again): keep going, a restart would jolt the camera
    if ((name === "plate" || name === "pitch") && !o && this.shotState && this.shotState.name === name) return;
    // start from the camera as the shot itself set it, before the screen-shape zoom and plate framing: those are
    // applied again on top every frame, and starting from the adjusted values made the zoom jump at every pitch
    const free = (n) => n === "track" || n === "home" || n === "celebrate" || n === "locker" || n === "pitch"; // shots that skip that zoom
    const now = { eye: this.cam.eye, at: this.cam.at, fov: this.baseFov || this.cam.fov };
    const raw = this.rawCam && !free(name) && !free(this.shotState ? this.shotState.name : "plate") ? this.rawCam : now;
    if (name === "track") this.trackAt = null;
    this.shotState = Object.assign({ delayLift: name === "track" && this.shotState?.name === "plate", name, t0: this.time, from: { eye: raw.eye.slice(), at: raw.at.slice(), fov: raw.fov } }, o || {});
  };
  SP.direct = function (dt, st) {
    if (!this.view) this.view = { x: 0, y: 0, w: this.cv.clientWidth || 1, h: this.cv.clientHeight || 1 };
    if (this.viewGoal) { const g = this.viewGoal, e = st.reducedMotion || st.s != null ? 1 : 1 - Math.exp(-dt * 10); for (const q of ["x", "y", "w", "h"]) this.view[q] = lerp(this.view[q], g[q], e); }
    const s = this.shotState || { name: "plate", t0: 0 }, t = this.time - s.t0, aspect = this.view.w / Math.max(1, this.view.h);
    const short = aspect > 0.95 && this.view.h < 430; // a phone on its side: the field is a short box beside the controls
    // keep a similar width of view on tall phones and wide desktops
    const fovFix = (f) => aspect > 1 ? f * 1.22 : Math.max(f, (2 * Math.atan(Math.tan((f * 0.86 * D2R) / 2) / Math.max(0.45, aspect)) * 180) / Math.PI);
    let eye, at, fov;
    const handheld = (k) => st.reducedMotion ? [0,0,0] : [Math.sin(this.time * 0.7) * 0.06 * k, Math.sin(this.time * 0.9 + 1) * 0.05 * k, 0];
    const drift = st.reducedMotion ? 0 : this.time;
    if (s.name === "home") { // a slow drone sweep inside the bowl: always above the seats, never through them
      const sweep = st.reducedMotion ? 0 : this.time;
      const a = sweep * 0.05 + 2.6, R = 120;
      eye = V.add(P(0, 112, 0), [Math.sin(a) * R, 62 + Math.sin(sweep * 0.13) * 10, Math.cos(a) * R * 0.85]);
      at = V.lerp(P(0, 60, 4), P(0, 260, 30), 0.5 + 0.5 * Math.sin(a + 1.2)); fov = 50;
      const k = st.reducedMotion ? 1 : clamp(t / 1.6, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "intro") { // crane from high over centre field, over the pitcher, down behind the plate
      const d = s.dur || 2.2, k = eio(t / d), pl = SHOTS.plate(this.ab ? this.ab.bh : "R", aspect > 1.1, short, CAM || st.camera);
      const p0 = P(40, 260, 120), p1 = P(-30, 120, 60), p2 = P(-10, -30, 26), p3 = pl.eye;
      const b = (a, b2, c, d2, u) => { const v = 1 - u; return V.add(V.add(V.mul(a, v * v * v), V.mul(b2, 3 * v * v * u)), V.add(V.mul(c, 3 * v * u * u), V.mul(d2, u * u * u))); };
      eye = b(p0, p1, p2, p3, k); at = V.lerp(P(0, 30, 2), pl.at, sm(t / d)); fov = lerp(38, pl.fov, k);
      if (t >= d) this.shotState = { name: "plate", t0: this.time };
    } else if (s.name === "mound") {
      // Long lens from the first/third-base well. Pitch immediately overrides it.
      const side = this.ab?.ph === "L" ? -1 : 1;
      const u = sm(t/2.2);
      eye = P(side*lerp(9,5,u),lerp(43,45,u),lerp(3,4.1,u));
      at = P(0,60.5,4.05); fov = 25;
      if (t >= 2.2) this.shot("plate");
    } else if (s.name === "follow" && this.batter) {
      if(s.base && st.mode==="result" && this.bRun?.d>=90*s.base){
        // Look across the bag from the infield flank so the runner faces
        // the audience and the covering infielder stays out of the lens.
        const b=this.batter.pos, inward=V.norm(V.sub(P(0,60.5,0),b));
        const side=V.cross(inward,[0,1,0]);
        at=V.add(b,[0,3.18,0]);
        eye=V.add(at,V.add(V.mul(inward,6),V.mul(side,12)));
        fov=29;
      } else if(this.bRun?.exit>58 && st.mode==="result"){
        // Hold on the mound once the scorer enters the dugout.
        at=V.add(this.pitcher.pos,[0,3,0]);
        eye=V.add(at,[14,1,12]); fov=30;
      } else if(s.base){
        // Fixed sideline orientation prevents a whip-pan as the runner turns.
        const [x,y]=BASES[s.base], [px,py]=BASES[s.base-1];
        const forward=V.norm(P(x-px,y-py,0)), side=V.cross(forward,[0,1,0]);
        const b=this.batter.pos, u=sm(st.bb?.arrival ?? t);
        at=V.add(V.lerp(b,P(x,y,0),.075),[0,3,0]);
        eye=V.add(at,V.add(V.mul(side,lerp(19,13,u)),V.add(V.mul(forward,lerp(7,10,u)),[0,-.65+u,0])));
        fov=aspect<1?36:30;
      } else {
      // Low rail camera travels with the runner, easing around the outside shoulder.
      const b = this.batter.pos, u = sm((st.cheer || 0)/1.5);
      const yaw = this.batter.yaw + lerp(.77,.28,u);
      const radius = lerp(13.8,11.4,u);
      eye = V.add(b,[Math.sin(yaw)*radius,lerp(2.15,3.65,u),Math.cos(yaw)*radius]);
      at = V.add(b,[0,3.45,0]); fov = 34;
      }
    } else if (s.name === "walkup") { // a new batter: close on his back so the name and number read, then glide to the plate view
      const b = this.batter ? this.batter.pos : P(-3.2, 0.4, 0), sd = this.ab && this.ab.bh === "L" ? -1 : 1, hold = s.hold || 2, d = hold + 0.9;
      const u = clamp(t / hold, 0, 1), pl = SHOTS.plate(this.ab ? this.ab.bh : "R", aspect > 1.1, short, CAM || st.camera);
      let e0, e1, a0, a1, f0;
      if (st.cinema && this.ab?.bi % 3 === 2) {
        e0 = [sd*8.6,2.65,-5]; e1 = [sd*7.4,4.15,-4];
        a0 = [0,4.05,0]; a1 = [0,4.58,0]; f0 = 28;
      } else if (s.v) { e0 = [-sd * 6.4, 2.2, -2.4]; e1 = [-sd * 6.9, 4.6, -1.2]; a0 = [0, 4.1, 0]; a1 = [0, 4.7, 0]; f0 = 34; } // low, rising past the number to the name
      else { e0 = [-sd * 7.4, 4.9, 3.2]; e1 = [-sd * 5.6, 4.7, 1.1]; a0 = [0, 4.5, 0.2]; a1 = [0, 4.4, 0]; f0 = 30; } // over the shoulder, pushing in
      const back = aspect < 1 ? 1.45 : 1; // tall phone screens: step back so the jersey, not the legs, fills the frame
      eye = V.add(V.add(b, V.lerp(e0, e1, eio(u)).map((v, i) => (i === 1 ? v + (back - 1) * 0.8 : v * back))), handheld(0.4));
      at = V.add(b, V.lerp(a0, a1, eio(u)).map((v, i) => (i === 1 ? v + (back - 1) * 0.6 : v))); fov = f0;
      if (t > hold) { const k = eio(clamp((t - hold) / (d - hold), 0, 1)); eye = V.lerp(eye, pl.eye, k); at = V.lerp(at, pl.at, k); fov = lerp(fov, pl.fov, k); }
      if (t >= d) this.shotState = { name: "plate", t0: this.time };
    } else if (s.name === "pitch") { // a cut, like on TV: the pitcher's back on one side, the plate and the batter past him
      const sd = this.ab && this.ab.ph === "L" ? -1 : 1, M0 = MOUND;
      eye = P(M0.eye[0] * sd, M0.eye[1], M0.eye[2]); at = P(M0.at[0] * -sd, M0.at[1], M0.at[2]);
      const tall = 13.2, wide = 12.6, d = V.len(V.sub(at, eye)); // feet to keep in view at the plate, up and across
      fov = (2 * Math.atan(Math.max(tall, wide / aspect) / 2 / d)) / D2R;
    } else if (s.name === "plate" || s.name === "punch") {
      const target = SHOTS[s.name](this.ab ? this.ab.bh : "R", aspect > 1.1, short, CAM || st.camera), k = st.reducedMotion || st.s != null ? 1 : s.name === "plate" ? sm(t / 0.6) : 1 - Math.pow(1 - clamp(t / 0.35, 0, 1), 3);
      const from = s.from || target;
      eye = V.add(V.lerp(from.eye, target.eye, k), handheld(s.name === "plate" ? 0 : 0.5));
      at = V.lerp(from.at, target.at, k); fov = lerp(from.fov, target.fov, k);
    } else if (s.name === "track") { // follow the ball in flight from high behind home
      const ball = st.ballW || P(0, 60, 10);
      this.trackAt = this.trackAt ? V.lerp(this.trackAt, ball, 1 - Math.exp(-dt * 11)) : ball.slice();
      // Let contact register before the crane rises. Pick up a replay already in flight immediately.
      const ground = st.bb && st.bb.ground;
      const k = s.cut ? 1 : s.delayLift ? sm((t - 0.065) / (ground ? 0.32 : 0.43)) : sm(t / 0.22);
      // Extrapolate a short distance from the smoothed track. Ease off near a catch.
      const lead = st.bb && !ground ? .29 * (1-sm((st.bb.u-.64)/.32)) : 0;
      const goal = V.add(P(0, -48, ground ? 32 : 46), [this.trackAt[0] * 0.15, 0, 0]);
      eye = V.lerp(s.from.eye, goal, k); at = V.lerp(s.from.at, V.lerp(this.trackAt, ball, .72 + lead), st.bb && !ground && !st.bb.foul && st.bb.h > 60 ? Math.max(k, sm(t / 0.1)) : k); // a towering fly: look up with it at once, or it leaves the top of the picture
      const dist = V.len(V.sub(this.trackAt, goal)); fov = lerp(s.from.fov, clamp(5200 / Math.max(60, dist), 30, 52), k);
      // on a home run, push in beside the wall as the ball arrives so the leap and the ball clearing the glove both read
      if (st.bb && st.bb.hr && this.play && this.play.hr && this.fielders[this.play.who] && this.fielders[this.play.who].pos) {
        const uW = this.play.uW || 0.82, near = 1 - sm(Math.abs((st.bb.u || 0) - uW) / 0.22);
        if (near > 0.02) {
          const spot = this.fielders[this.play.who].pos;
          const side = spot[0] >= 0 ? 1 : -1;
          eye = V.lerp(eye, [spot[0] + side * 11, 10, spot[2] + 16], near);
          at = V.lerp(at, [spot[0], 11, spot[2]], near);
          fov = lerp(fov, 38, near);
        }
      }
      if (st.shake && !st.reducedMotion) eye = V.add(eye, [.29*Math.sin(t*47)*st.shake, .34*Math.sin(t*36)*st.shake, 0]);
    } else if (s.name === "replay" && st.trot && this.bRun && this.bRun.at) { // rounding the bases: three quick cuts from inside the diamond
      const T = TROT[st.trot.leg], b = this.bRun.at, tall = aspect < 1 ? 1.12 : 1;
      eye = V.add(P(T.eye[0], T.eye[1], T.eye[2]), handheld(0.5)); at = P(b[0], b[1], 3.1); fov = T.fov * tall;
      if (st.cinema) {
        const u = sm(st.trot.progress);
        if (st.trot.leg === 0) eye = P(lerp(37,44,u),lerp(68,81,u),lerp(2.1,4,u));
        if (st.trot.leg === 1) eye = P(lerp(20,-17,u),100,lerp(19,9,u));
        if (st.trot.leg === 2) {
          eye = P(lerp(9,4,u),lerp(-19,-14,u),lerp(2.4,4,u));
          at = P(b[0],b[1],3.6); fov = 33*tall;
        }
      }
    } else if (s.name === "replay") { // slowly at the plate from the batter's open side, then up and after the ball
      const sd = this.ab && this.ab.bh === "L" ? -1 : 1, far = aspect < 1 ? 1.15 : 1, air = st.since || 0; // air: ms since contact, as shown
      const low = V.add(P(sd * 15 * far, 5.5 * far, 3.1), V.mul([sd * -1.2, 0.3, 0.6], clamp(t / 3, 0, 1))), plate = P(sd * -0.9, 0.9, 3.3);
      eye = low; at = plate; fov = 27;
      if (st.replayView === "high") {
        // Elevated replay looks down the barrel before the chase.
        low[1] += 4.5; low[2] += 3;
        fov = 31;
      } else if (st.replayView === "reverse") {
        low[0] *= -.8; low[1] += 2; low[2] -= 7;
        fov = 33;
      }
      if (st.ballW && st.bb) {
        const bb = st.bb, L = Math.hypot(bb.to.x, bb.to.y) || 1, ux = bb.to.x / L, uy = bb.to.y / L, ball = st.ballW;
        const gone = Math.max(0, ball[0] * P(ux, uy, 0)[0] + ball[2] * P(ux, uy, 0)[2]);
        const wall = this.park && S.parks ? S.parks.simWall(this.park, Math.atan2(bb.to.x, bb.to.y) / D2R) : L;
        // trail the ball, dropping further back as it climbs, and stop short of the wall so it sails on into the seats
        const back = Math.min(Math.max(-6, gone - lerp(16, 46, sm(gone / 200))), wall - 34);
        const chase = P(ux * back - uy * 7, uy * back + ux * 7, Math.max(6, ball[1] * 0.8 + 5)), k = sm((air - 320) / 900);
        const look = V.norm(V.sub(ball, low)), early = V.lerp(plate, V.add(low, V.mul(look, 15)), sm((air - 60) / 700) * 0.93);
        eye = V.lerp(low, chase, k); at = V.lerp(early, ball, k); fov = lerp(fov, 40, k);
      }
    } else if (s.name === "orbit") { // behind the result card: a slow move around the plate
      const a = this.time * 0.12 + (s.a0 || 0), R = 30;
      eye = V.add(P(0, 2, 7.5), [Math.sin(a) * R, Math.sin(this.time * 0.2) * 1.5, Math.cos(a) * R]); at = P(0, 6, 3.5); fov = 34;
      const k = clamp(t / 0.8, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "locker") {
      const b = this.batter ? this.batter.pos : P(-2.9, 0.4, 0), a = drift * 0.35 + 1.2, R = 11;
      eye = V.add(b, [Math.sin(a) * R, 4.2 + Math.sin(drift * 0.4) * 0.6, Math.cos(a) * R]); at = V.add(b, [0, 3.4, 0]); fov = 40;
      const k = st.reducedMotion ? 1 : clamp(t / 1, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "mug") { // a close look at one fielder's face, for the showcase pictures
      const p = s.who === "batter" ? this.batter : ((this.fielders || [])[s.who == null ? 5 : s.who] || this.batter);
      const h = p && p.headW ? p.headW : P(0, 200, 5.4);
      const face = (p && p.faceDir) || (p ? V.rotY([0, 0, 1], p.yaw || 0) : [0, 0, 1]);
      eye = V.add(h, V.add(V.mul(face, 6.2), [0, 0.7, 0]));
      at = V.add(h, [0, -0.55, 0]); fov = 24;
    } else if (s.name === "celebrate") { // high behind home, the whole park, the board and the sky for the fireworks
      const a = Math.sin(drift * 0.09);
      eye = P(a * 30, -62, 70 + a * 6); at = P(a * 20, 300, 62); fov = 52;
      const k = st.reducedMotion ? 1 : clamp(t / 1.4, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    }
    this.rawCam = { eye: eye.slice(), at: at.slice(), fov };
    if (s.name !== "track" && s.name !== "home" && s.name !== "celebrate" && s.name !== "locker" && s.name !== "mug" && s.name !== "pitch") fov = fovFix(fov); // keep this list in step with free() in SP.shot
    if (s.name === "plate" || s.name === "punch") {
      // the intro and walk-up hand over to the plate view without a "from": ease the framing in, or it snaps in one frame
      const fit = this.fitPlate(eye, at, fov), k = s.name === "plate" && !s.from ? sm(t / 0.6) : 1;
      at = V.lerp(at, fit[0], k); fov = lerp(fov, fit[1], k);
    }
    this.baseFov = fov;
    // frame the shot inside the uncovered part of the canvas
    const vw = this.view, H = Math.max(1, this.cv.clientHeight), W = Math.max(1, this.cv.clientWidth);
    const k = clamp(H / Math.max(60, vw.h), 1, 4);
    this.cam.eye = eye; this.cam.at = at;
    // broadcast focus: on the reaction close-up the batter is sharp and the park behind goes soft; at the plate only the
    // far stands and the city soften a touch (the pitcher, the ball and the fielders all stay sharp); other shots stay crisp
    const dofGoal = s.name === "punch" ? 1 : s.name === "replay" ? (st.trot ? 0 : 0.8 * (1 - sm((st.since || 0) / 300))) : s.name === "plate" ? 0.45 : s.name === "pitch" ? 0.3 : 0, pp = this.r.post;
    const portrait = s.name === "follow" || s.name === "mound";
    pp.dof = lerp(pp.dof || 0, portrait ? .64 : dofGoal, 1 - Math.exp(-dt * 6));
    pp.focus = portrait || s.name === "punch" || s.name === "replay" ? V.len(V.sub(at, eye)) + 4 : 380;
    const widen = s.name === "mug" ? 1 : k; // a face close-up stays tight; every other shot fills the open part of the screen
    this.cam.fov = (2 * Math.atan(Math.tan((fov * D2R) / 2) * widen)) / D2R;
    this.cam.shift = [((vw.x + vw.w / 2) / W) * 2 - 1, 1 - ((vw.y + vw.h / 2) / H) * 2];
  };
  // At the plate, keep the whole pitcher (glove up in his delivery) inside the open part of the screen with a little
  // room above him, and the batter's feet inside at the bottom: tilt the camera, and only if both can't fit, widen it.
  // Short or wide views (a phone with its browser bars showing) otherwise put him under the score bug.
  SP.fitPlate = function (eye, at, fov) {
    const top = P(0, 60.5, 9.6), bot = P(0, -1.2, 0), A = 0.82, B = 0.9;
    const d = V.sub(at, eye), dist = V.len(d), hx = d[0], hz = d[2], hl = Math.hypot(hx, hz) || 1;
    const elev = (pt) => { const q = V.sub(pt, eye); return Math.atan2(q[1], Math.hypot(q[0], q[2])); };
    const eT = elev(top), eB = elev(bot); let c = Math.atan2(d[1], hl), h = (fov * D2R) / 2;
    const ndc = (e) => Math.tan(e - c) / Math.tan(h);
    if (ndc(eT) <= A) return [at, fov];
    for (let i = 0; i < 24; i++, h *= 1.03) { c = eT - Math.atan(A * Math.tan(h)); if (ndc(eB) >= -B) break; }
    const dir = [(hx / hl) * Math.cos(c), Math.sin(c), (hz / hl) * Math.cos(c)];
    return [V.add(eye, V.mul(dir, dist)), (2 * h) / D2R];
  };
  // the part of the canvas the UI leaves uncovered (CSS px); eased so panels sliding in reframe the shot smoothly
  SP.setView = function (r, snap) {
    if (!this.view || snap) { this.view = Object.assign({}, r); return; }
    this.viewGoal = r;
  };

  /* ---------- per frame ---------- */
  /* st: { mode: 'home'|'play'|'result'|'day', ab, wind, post, s, swing, bb, catchAt, hit, take } */
  SP.pitchPoint = function (ab, s) {
    const w = S.pitchPos(ab, s), point = P(w.x, w.y, w.z);
    if (!this.pitcher || s >= 0.22) return point;
    const hand = this.pitcher.W(PF[0][1].tHand), start = S.release(ab);
    const offset = V.sub(hand, P(start.x, start.y, start.z));
    return V.add(point, V.mul(offset, 1 - sm(s / 0.22)));
  };
  SP.frame = function (now, st) {
    const t = now / 1000, dt = this.last ? clamp(t - this.last, 0, 0.05) : 0.016; this.last = t; this.time += dt;
    st = st || {};
    this.excite = Math.max(st.excite || 0, this.excite - dt * 0.12);
    for (const [i,bench] of this.benches.entries()) {
      const rise = st.reducedMotion ? 0 : this.excite * (.19 + .13*Math.sin(this.time*8+i));
      bench.model = M.trs([0,rise,0],0,1);
    }
    if (this.boardFx) { const ft = this.time - this.boardFx.t0, step = Math.floor(ft * 20); // about 20 redraws a second, for 6 seconds
      if (ft > 6) this.boardFx = null; else if (step !== this.boardFx.last) { this.boardFx.last = step; this.drawBoard(this.boardB, ft); } }
    const ab = this.ab;
    let n = 0;
    // the pitcher
    if (this.pitcher) {
      const w = st.wind || 0, f = st.post || 0;
      if (!this.play || !this.pitcher.fs) this.pitcher.pose(pitcherPose(w, f)); // once a ball is in play he's a fielder (fieldPlay)
      // fielders get set as the pitcher delivers
      const crouch = sm((w - 0.6) / 0.4) * (1 - sm((f - 0.6) / 0.4));
      this.fieldPlay(st, dt, crouch);
      this.runPlay(st, dt);
      this.ump.pose(umpPose(this.time));
      // the catcher sets a target and reaches for the pitch
      let glove = null;
      if (ab && st.s != null && st.s > 0.55 && !st.bb) {
        const k = sm((st.s - 0.55) / 0.45), tgt = S.pitchPos(ab, Math.min(1.12, st.s + 0.04));
        const wpt = P(tgt.x, -1.3, tgt.z), loc = this.catcher.local(wpt);
        glove = V.lerp([0.45, 2.6, 1.15], [loc[0], clamp(loc[1], 0.6, 4.4), 1.1], k);
      }
      if (!this.play) this.catcher.pose(catcherPose(glove));
      // the batter
      if (ab) {
        const load = st.s != null ? sm(((st.s == null ? -1 : st.s) + 0.35) / 0.9) : sm(((st.wind || 0) - 0.5) / 0.5) * 0.4;
        const pz = S.worldTarget(ab).z;
        // a fair ball: the batter finishes his swing, drops the bat and runs it out
        let fb = st.trot ? { bk: "HR", reach: true } : st.bb && !st.bb.foul && st.bb.bk && !st.bb.stay ? st.bb : st.walk ? { bk: "BB", reach: true, walk: true } : null;
        if(st.resultHit && !this.bRun && !fb) {
          fb=st.resultHit;
          const d=fb.hr ? 360 : Number(fb.bk[0])*90;
          this.bRun={age:1,d,ph:0,vk:0,yaw:null,dropped:false,at:along(0,d)};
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
        if (st.swing == null) this.mendBat();
        if (fb && !this.bRun) this.bRun = { age: 0, d: 0, ph: 0, vk: 0, yaw: null, dropped: false };
        if (st.trot && (!this.bRun || this.bRun.leg !== st.trot.leg)) { // each cut picks him up already running
          const d = TROT[st.trot.leg].from, q = d - 0.2;
          this.bRun = { leg: st.trot.leg, age: 1, d, ph: d / 3, vk: 0.6, yaw: null, dropped: st.trot.leg > 0, at: q <= 90 ? [63.6 * q / 90, 63.6 * q / 90] : along(1, q - 90) };
        }
        if (st.replay != null) this.bRun = null; // the showcase replay puts him back in the box
        const bdt = st.trot || this.playDt == null ? dt : this.playDt; if (this.bRun && fb) this.bRun.age += bdt;
        if(st.retired && !st.reducedMotion){
          // On strike three clear the box instead of holding the swing indefinitely.
          const B=this.batter, x=ab.bh==="R"?-3.2:3.2;
          const d=this.departure=Math.min(100,(this.departure||0)+dt*11);
          const at=dugout(d);
          B.place(P(x+at[0],at[1]+.4,0),Math.PI/2,false);
          B.bat.hidden=true;
          B.pose(runPose(advanceGait(0,d,.36),.36));
          if(d>=100) B.hide(true);
        } else if (fb && this.bRun && !st.replay && this.bRun.age > 0.32) { this.batterRun(fb, bdt, st.cheer); }
        else {
        this.batter.look.flapSide = 1;
        let q = batterPose(load, st.swing == null ? null : st.swing, pz);
        // the swing is timed so the bat meets the ball on the press, so it starts part-way through: blend in over a few
        // frames so the bat whips through the zone instead of jumping there
        if (st.swing == null) this.swingT0 = null;
        else {
          if (this.swingT0 == null) { this.swingT0 = this.time; this.swingIn = st.swing; this.swingFrom = batterPose(load, null, pz); }
          let b = sm((this.time - this.swingT0) / (0.055 / (st.slow || 1)));
          if (st.hit) b = Math.max(b, st.swing >= CONTACT ? 1 : sm((st.swing - this.swingIn) / (CONTACT - this.swingIn))); // a last-instant tap still gets the bat there with the ball
          if (b < 1) q = lerpPose(this.swingFrom, q, b);
        }
        if (st.swing == null && !st.s) {
          const breath = Math.sin(this.time * 2.2) * (1 - sm(load));
          q.pelvis[1] += 0.024 * breath;
          q.hand[1] += 0.04 * breath;
          q.lean -= 0.009 * breath;
        }
        // Follow the visible approach, then lift the chin into the follow-through.
        if (st.s > 0 && !st.bb) q.nod = sm((st.s - 0.45) / 0.55) * (0.25 - 0.04 * (pz - 2.5));
        // idle waggle
        if (st.swing == null && !(st.s > 0)) q.az += Math.sin(this.time * 2.2) * 9, (q.el += Math.sin(this.time * 1.7) * 4);
        const dir = batDir(q.az, q.el); let grip = q.hand;
        // when he hits it, the barrel goes through the ball: reach for it as the bat comes round, and ease off after
        if (st.hit && st.swing != null) {
          const c = S.pitchPos(ab, 1), b = this.batter.local(P(c.x, c.y, c.z)), k = st.swing < CONTACT ? sm((st.swing - 0.08) / (CONTACT - 0.1)) : 1 - sm((st.swing - CONTACT - 0.04) / 0.4);
          const at = batDir(this.hitAz == null ? 0 : this.hitAz, q.el); // the bat at contact points square across the plate
          const e = V.sub(V.sub(b, V.mul(at, SWEET)), q.hand), L = V.len(e), off = V.mul(e, (k * Math.min(L, 1.7)) / (L || 1));
          const d2 = V.norm(V.lerp(dir, at, k)); grip = V.add(q.hand, off);
          q = Object.assign({}, q, { pelvis: V.add(q.pelvis, [off[0] * 0.5, off[1] * 0.15, off[2] * 0.5]) }); // the body goes with the hands, so the arms still reach
          this.batter.pose(q, { grip, dir: d2 });
          if (k > 0.98) this.hitGap = V.len(V.sub(V.add(this.batter.batEnds[0], V.mul(V.norm(V.sub(this.batter.batEnds[1], this.batter.batEnds[0])), SWEET + 0.12)), P(c.x, c.y, c.z)));
        } else this.batter.pose(q, { grip, dir });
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
    let ballW = null;
    const after = this.play && this.play.free ? this.heldBall(this.play) : null; // the card is up but the play isn't over
    if (after) { ballW = after; this.trace(after); }
    if (ab && st.mode === "play") {
      if (st.bb) {
        const bb = st.bb, pl = this.play && this.play.key === `${bb.to.x}|${bb.to.y}|${bb.dur}` ? this.play : null;
        // an out ends in a glove: a grounder stops where the fielder cuts it off, a fly or liner is caught about chest high
        // Rewind only the displayed ball during the showcase close-up.
        const progress = st.replay == null ? bb.u : Math.max(0, st.swing - CONTACT) * 0.13;
        const u = clamp(progress, 0, pl && pl.out && bb.ground ? pl.cu : 1), endZ = bb.out && !bb.ground && !bb.hr ? 4.5 : bb.to.z;
        let z = lerp(bb.from.z, endZ, u) + 4 * bb.h * u * (1 - u);
        if (bb.hr) {
          // A continuous arc through the wall crossing. The landing point is in the seats.
          const wall = pl && pl.uW || bb.uW || 0.82; // a replay keeps the live play's arc
          const apexAt = wall * 0.52, apex = 48, clearance = 15.5;
          if (u < apexAt) z = apex - (apex - bb.from.z) * (1 - u / apexAt) ** 2;
          else if (u < wall) z = apex - (apex - clearance) * ((u - apexAt) / (wall - apexAt)) ** 2;
          else z = lerp(clearance, 12, (u - wall) / (1 - wall));
        }
        if (bb.ground) z = Math.max(0.25, lerp(bb.from.z, 0.25, Math.min(1, u * 4)) + Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u) * 3);
        ballW = P(lerp(bb.from.x, bb.to.x, u), lerp(bb.from.y, bb.to.y, u), z);
        if (pl && !pl.out && bb.u >= 1 && !bb.hr) { const r = 1 - Math.pow(1 - clamp((pl.T - bb.dur / 1000) / pl.rollT, 0, 1), 2); ballW = P(lerp(bb.to.x, pl.stop[0], r), lerp(bb.to.y, pl.stop[1], r), 0.2 + Math.abs(Math.sin(r * 9)) * (1 - r) * 1.2); } // a hit rolls on
        const held = pl && pl.grab != null ? this.heldBall(pl) : null;
        if (st.replay != null) {
          this.tracer.length = 0;
          if (st.swing < CONTACT) {
            const incoming = S.pitchPos(ab, 1 - (CONTACT - st.swing) * 0.5);
            ballW = P(incoming.x, incoming.y, incoming.z);
          }
        }
        else if (held) ballW = held;
        else if (pl && pl.out && pl.grab != null && pl.T > pl.grab - 0.14) ballW = V.lerp(ballW, this.actor(pl.who).handsW.L, sm((pl.T - pl.grab + 0.14) / 0.14)); // into the glove
        if (st.replay != null || held) this.trace(ballW);
        else { const tl = this.tracer[this.tracer.length - 1]; if (!st.slow || !tl || V.len(V.sub(tl, ballW)) > 1.5) this.tracer.push(ballW); if (this.tracer.length > 140) this.tracer.shift(); }
        // where the ball meets the ground: a skip on the infield, a fly ball dropping in, a ball off the chalk
        const zh = this.bbZ || (this.bbZ = []); if (this.bbU != null && u < this.bbU) zh.length = 0; this.bbU = u; zh.push([z, ballW]); if (zh.length > 3) zh.shift();
        const hitGround = (p) => { const kind = this.surface(lerp(bb.from.x, bb.to.x, u), lerp(bb.from.y, bb.to.y, u));
          if (kind === "grass") this.dust(p, 3, { kind: "dirt", a: 0.18, size: 1, speed: 2, life: 0.6 });
          else if (kind === "chalk") this.dust(p, 18, { kind, a: 0.2, size: 1, speed: 5.5, up: 1.6, life: 0.8 });
          else this.dust(p, 12, { kind, a: 0.5, size: 1.8, speed: 4, up: 2.2 }); };
        if (zh.length === 3 && zh[1][0] < zh[0][0] && zh[1][0] <= zh[2][0] && zh[1][0] < 0.8) hitGround(zh[1][1]);
        if (u >= 1 && !this.landDone && !bb.hr && !(bb.out && !bb.ground) && bb.to.z < 1.5) { this.landDone = true; hitGround(ballW); }
        if (!st.reducedMotion && u >= 1 && bb.hr && !bb.calm && !this.fwDone) { this.fwDone = true; this.fireworks(); }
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
      } else if (this.pitcher && st.wind > 0) {
        ballW = this.pitcher.handsW.R;
      }
      if (st.s == null || st.s < 0.02) { if (st.s == null) this.trail.length = 0; this.popDone = false; this.fwDone = false; if (!st.bb) { this.landDone = false; this.bbZ = []; this.bbU = null; } }
      // the pitcher's front foot lands as he lets go; the batter's front foot plants as he swings
      if (st.s != null && st.s >= 0 && !this.plantDone && !st.bb) { this.plantDone = true; const s3 = ab.ph === "L" ? -1 : 1; this.dust(P(0.5 * s3, 55.4, 0.55), 7, { a: 0.35, size: 1.2, speed: 2.5, up: 1.2, life: 0.9, dir: [0, 0, 1.5] }); }
      if (st.s == null) this.plantDone = false;
      if (st.swing != null && st.swing > 0.15 && !this.strideDone) { this.strideDone = true; const R = ab.bh !== "L"; this.dust(P(R ? -2.6 : 2.6, 1.6, 0), 6, { a: 0.3, size: 1, speed: 2, up: 1, life: 0.8 }); }
      if (st.swing == null) this.strideDone = false;
      if (!st.bb) this.tracer = [];
    }
    st.ballW = ballW;
    for (const {flag,mast,a} of this.pennants || []) {
      const wave = st.reducedMotion ? 0 : Math.sin(this.time*2.3+a*.15);
      const yaw = -.2 + .16*wave;
      const mid = V.add(mast,V.rotY([5,-2.4,0],yaw));
      flag.model = M.trs(mid,yaw,[10,4.6,.18]); flag.nm = null;
    }
    this.runTrain(st.reducedMotion ? 0 : dt); this.flyBarrel(dt * (st.slow || 1));
    // camera
    this.direct(dt, st);
    if (st.cheer != null && this.batter && !st.reducedMotion) {
      if (!this.cheering) {
        const b = this.batter.pos;
        for (const sign of [-1,1]) this.burst(V.add(b,[sign*4,1.7,-2]),28,{
          speed: 12, cols: [this.teamB,[1,.68,.14],[1,.96,.74]], g: 17, drag: 1.1,
          life: 1.3, size: .13, a: 2.2
        });
      }
      this.cheering = true;
    } else this.cheering = false;
    // The virtual batting camera looks through the battery to keep low strikes visible.
    const shot = this.shotState;
    const cutaway = shot && (shot.name === "follow" || shot.name === "locker" || shot.name === "plate" || shot.name === "replay" ||
      (shot.name === "track" && (st.bb?.reach || this.time - shot.t0 < 0.28)));
    // From behind the plate the catcher waits in his crouch, fades out as the windup starts so every low pitch can be seen,
    // and is back for the catch. The umpire is too close to this camera to show
    const here = shot && shot.name === "plate" && !st.bb && !st.frozen && (!(st.wind > 0) || (st.s != null && st.s >= 1)) && !(st.s != null && st.s < 1);
    this.crew(this.catcher, cutaway && !here, dt); this.crew(this.ump, cutaway, dt);
    // Cull the entire player from the current shot, never just his uniform from
    // the previous shot. A runner's head and clothes must move on the same frame.
    for (const player of this.people || []) {
      if (!player.joints || player.head.hidden) continue;
      const delta = V.sub(V.add(player.pos, [0,3,0]), this.cam.eye);
      const distance = V.len(delta);
      const span = Math.hypot(this.cv.clientWidth / Math.max(1,this.cv.clientHeight)
        * (1+Math.abs(this.cam.shift[0])), 1+Math.abs(this.cam.shift[1]));
      const angle = Math.atan(Math.tan(this.cam.fov * D2R / 2) * span);
      const culled = distance > 10 && V.dot(V.norm(delta), V.norm(V.sub(this.cam.at,this.cam.eye)))
        < Math.cos(angle + 8 / distance);
      if (player.culled !== culled) {
        player.culled = culled;
        for (const item of player.drawables) item.culled = culled;
      }
      if (culled) continue;
      player.head.mesh = distance > 58 ? this.m.distantHead : this.m.head;
      player.sculpt(player.joints);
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
      const r = st.slow ? 0.14 : st.bb ? 0.18 : 0.26, c = Math.cos(spin), s2 = Math.sin(spin);
      this.ballItem.model = M.basis(ballW, [c * r, s2 * r, 0], [-s2 * r, c * r, 0], [0, 0, r]); this.ballItem.nm = null;
      // Keep the ball round and preserve seam rotation. The fading trail carries the motion.
      const offPlate = st.outside && !st.bb;
      n = this.point(n, ballW, offPlate ? [1, 0.3, 0.24] : goldBall ? [1, 0.7, 0.15] : [1, 1, 1], st.slow ? 0.2 : st.bb ? 0.6 : 0.55, st.bb || st.slow ? 0.5 : 0.9);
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
    const tc = this.teamB.map((v) => Math.min(1, v * 0.6 + 0.45));
    const tk = st.slow ? 9 : 3, tz = st.slow ? 0.35 : 1; // close up in the replay: finer, closer dots
    for (let i = 1; i < this.tracer.length; i++) for (let k = 0; k < tk; k++) {
      const p = V.lerp(this.tracer[i - 1], this.tracer[i], k / tk), age = i / this.tracer.length;
      if (gold) {
        n = this.point(n, p, [1, 0.45 + age * 0.45, 0.15], age * 1.8, 0.52 * tz);
        if (k === 0 && i % 2 === 0) {
          const spread = (1 - age) * tz;
          const ember = V.add(p, [Math.sin(i * 5) * spread, -spread * 2, Math.cos(i * 5) * spread]);
          n = this.point(n, ember, [1, 0.5, 0.1], 1.2 * age, 0.32 * tz);
        }
      }
      n = this.point(n, p, tc, (st.slow ? 0.7 : 1.6) * age, (0.7 + 0.6 * age) * tz);
    }
    // extra glow on the light banks
    for (const tw of this.towers) { n = this.point(n, tw, [1, 0.95, 0.85], 0.35, 60); n = this.point(n, tw, [0.95, 0.88, 0.72], 0.06, 230); } // and a wide, faint halo in the night air
    // the humid night air: a faint shaft of haze falling from each bank toward the infield, and moths and bugs
    // circling in the light
    this.towers.forEach((tw, ti) => {
      const to = P(0, 70, 0), d = V.sub(to, tw);
      for (let k = 1; k <= 5; k++) { const f = k / 7; n = this.point(n, V.add(tw, V.mul(d, f)), [0.9, 0.85, 0.72], 0.03 * (1 - f * 0.6), 40 + 160 * f); }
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
        if (weight > 0) shade([m[12],ground+.055,m[14]],1.16,weight*.51);
      }
    };
    feet(this.batter); feet(this.pitcher); feet(this.catcher); feet(this.ump);
    (this.fielders || []).forEach(feet); (this.runners || []).forEach(feet);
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
    return this.r.render({ wall: this.park ? S.parks.markers(this.park).map(([a]) => S.parks.simWall(this.park, a)) : null, items: this.items, sky: this.sky, cam: this.cam, light: this.light, pts: this.pts, nPts: total, time: st.reducedMotion ? 0 : this.time, excite: st.reducedMotion ? 0 : this.excite, teamA: this.teamA, teamB: this.teamB });
  };
  // the home park's home-run show: the lights pulse everywhere, then each park does its own thing
  SP.fireworks = function () {
    this.excite = 1;
    [0, 380, 760].forEach((t) => setTimeout(() => { this.r.post.flash = 0.3; }, t));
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
    const vivid = (c) => { const m = Math.max(...c, 0.05); return c.map((v) => Math.min(1, (v / m) * 0.95 + 0.04)); }; // full-strength club colours, not washed toward white
    const cols = [vivid(this.teamA), vivid(this.teamB), [1, 0.78, 0.32], [1, 0.3, 0.25], [0.35, 0.6, 1]];
    const spots = [P(-130, 470, 210), P(130, 470, 220), P(0, 520, 260), P(-230, 390, 190), P(230, 390, 190)];
    // shells go up from behind the outfield: a first volley of colour, then willows and crossettes, then a glittering finale
    const w1 = ["peony", "ring", "peony", "ring", "peony"], w2 = ["willow", "crossette", "willow", "crossette", "willow"];
    spots.forEach((p, i) => setTimeout(() => this.firework(p, cols, w1[i]), i * 260 + Math.random() * 120));
    setTimeout(() => spots.forEach((p, i) => setTimeout(() => this.firework(V.add(p, [0, 30, 0]), cols, w2[i]), i * 220)), 1500);
    setTimeout(() => [2, 0, 1].forEach((j, i) => setTimeout(() => this.firework(V.add(spots[j], [0, 45, 0]), [WHITE, GOLD], "peony"), i * 140)), 3100);
  };

  root.DingersStage = { Stage, P };
})(self);
