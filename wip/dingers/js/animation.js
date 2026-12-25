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
  function batterPose(load, sw, pz, slot=0) {
    const L = Object.assign({}, B_STANCE);
    const ld = sm(load), lift = Math.sin(sm((load - 0.15) / 0.7) * Math.PI);
    // hands off the back shoulder, a little in front; the load takes them back. The eyes stay on the pitcher
    L.hand = [-1.06 - 0.21 * ld, 4.38, 0.62 - 0.39 * ld]; L.chestYaw = -0.2 - 0.18 * ld; L.az = -120 - 8 * ld; L.head = 1.5 + 0.18 * ld;
    L.footL = [1.0 - 0.15 * lift + 0.35 * ld, 0.45 * lift, 0.05]; L.pelvis = [-0.1 - 0.1 * lift + 0.05 * ld, 2.95 - 0.05 * ld, -0.2];
    // Three setups converge on the same loaded pose before contact.
    const variation=[0,-1,1][slot%3] || 0;
    const stance=variation*(1-ld)*(sw==null?1:1-sm(sw/.23));
    L.hand[1]+=.18*stance;
    L.az+=9*stance;
    L.lean-=.052*stance;
    L.pelvis[1]+=.068*stance;
    L.footL[2]+=.16*stance;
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
    const hand=(side,d)=>[side*(.9-.2*d),3.42+.58*d+.24*d*d,.52+.9*d];
    return {pelvis:[.07*Math.sin(ph)*k+.32*bank,2.83+.19*rise*k,0], hipYaw:-.19*drive, chestYaw:.26*drive,
      lean:.11+.17*k,tilt:.045*drive+bank,footL:[.32,fL.y,fL.z],footR:[-.32,fR.y,fR.z],
      fyL:.05,fyR:-.05,gHand:hand(1,-drive),tHand:hand(-1,drive),head:-.22*drive+.54*bank,kneeOut:.12,stride:clamp(k*2,0,1)};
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
  const THROW = [
      [0, { pelvis: [0, 2.9, 0], hipYaw: -1.2, chestYaw: -1.35, lean: 0.05, tilt: 0.05, footL: [0.4, 0, 1.4], footR: [-0.45, 0, -0.4], fyL: -0.3, fyR: -1.3, gHand: [0.9, 4.9, 1.5], tHand: [-1.6, 5.1, -0.9], head: 1.3, kneeOut: 0.4 }],
      [0.55, { pelvis: [0, 2.8, 0.5], hipYaw: -0.2, chestYaw: -0.1, lean: 0.35, tilt: -0.1, footL: [0.4, 0, 1.6], footR: [-0.45, 0.3, 0.1], fyL: -0.1, fyR: -0.8, gHand: [0.7, 3.9, 1.0], tHand: [-1.0, 5.75, 1.7], head: 0.2, kneeOut: 0.4 }],
      [1, { pelvis: [0, 2.7, 0.8], hipYaw: 0.3, chestYaw: 0.5, lean: 0.7, tilt: -0.1, footL: [0.4, 0, 1.6], footR: [-0.5, 0.6, 0.9], fyL: 0, fyR: -0.4, gHand: [0.5, 3.4, 0.9], tHand: [0.6, 2.9, 1.9], head: 0, kneeOut: 0.4 }],
  ];
  // the arm comes round outside the ear, never through the cap
  THROW.splice(1, 0, [0.3, { ...lerpPose(THROW[0][1], THROW[1][1], 0.5), tHand: [-1.5, 5.6, 0.1] }]);
  const throwPose = (u) => keyed(THROW, u);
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
      q.footL[1]+=(stretch?.05:.21)*slot*lift;
      q.footL[0]+=.14*slot*lift;
      q.gHand=V.add(q.gHand,[.11*slot*lift,.23*slot*lift,0]);
      q.chestYaw+=lift*(stretch?.28:style);
      q.head-=lift*(stretch?.28:style);
      q.lean+=lift*(stretch?.12:.035);
    }
    if(!w && !f && !steady) q.pelvis[1]+=.024*Math.sin(time*2.8);
    return q;
  }

  function styleSwing(q,ab,st,load){
    if(st.swing==null) {
      const offset=(((ab.bi||0)%3)-1)*(1-sm(load));
      q.hand[1]+=.19*offset; q.az+=8*offset; q.lean+=.045*offset;
      q.footL=[q.footL[0]+.13*offset,q.footL[1],q.footL[2]];
    } else {
      const finish=sm((st.swing-.51)/.49);
      const loft=st.bb?.ground ? -.68 : st.bb?.hr ? .48 : st.hit ? .07 : -.33;
      q.hand=[q.hand[0],q.hand[1]+finish*loft,q.hand[2]];
      q.el+=loft*finish*19; q.lean-=loft*finish*.18;
      q.nod=-finish*loft*.47;
    }
  }

  function fieldAction(q,pl,i,time,base,state){
    if(pl.hr)return;
    const until=pl.grab-time;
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
        }else if(base===2){
          q.hipYaw-=.41*step; q.footR[1]+=.24*step;
        }
      }
      if(base===t.to && Math.abs(catchTime)<.3){
        const stretch=sm(1-Math.abs(catchTime)/.3);
        if(base===1){q.footR[2]-=.47*stretch; q.lean+=.19*stretch;
          q.footL[2]+=.31*stretch; q.gHand[2]+=.43*stretch; q.pelvis[1]-=.14*stretch;}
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
    breath: [[0,B({hand:[-.5,4.02,.78],az:-150,el:38,head:.8})],[.7,B({pelvis:[0,3.18,-.12],lean:-.02,hand:[-.5,4.2,.76],az:-150,el:42,head:.75,nod:-.2,squint:1,brow:-.6})],
      [1.45,B({pelvis:[0,3.04,-.1],lean:.15,hand:[-.5,3.96,.8],az:-150,el:36,head:.9,nod:.16,squint:.9,brow:0,smile:-.2})],
      [1.75,B({hand:[-.55,4,.78],az:-145,el:40,head:1.35,brow:.8,squint:.2,smile:-.4})],[2.1,B({hand:[-.7,4.1,.7],az:-120,el:52,head:1.45,brow:.9,squint:.2,smile:-.4})]],
    // bat on the shoulder, staring the pitcher down
    glare: [[0,B({hand:[-.5,4.02,.78],az:-150,el:38,head:.6,nod:.2})],[.55,B({hand:[-.5,4.04,.78],az:-150,el:38,head:1.05,nod:.1,brow:.7,smile:-.5})],
      [1.3,B({hand:[-.5,4.04,.78],az:-152,el:39,head:1.3,nod:.06,tilt:-.05,brow:1.2,squint:.45,smile:-.9})],
      [2.1,B({hand:[-.7,4.1,.7],az:-125,el:52,head:1.45,nod:0,brow:1.2,squint:.45,smile:-.9})]],
  };
  const ARM_STAND = { pelvis:[0,3.15,0], hipYaw:0, chestYaw:0, lean:.08, tilt:0, footL:[.45,0,-.1], footR:[-.45,0,0], fyL:0, fyR:0, gHand:[.32,4.1,.82], tHand:[-.05,4.15,.8], head:0, nod:0, kneeOut:.3, smile:0, brow:0, squint:0 };
  const A = (o) => ({ ...ARM_STAND, ...o });
  const ARM_ACTS = {
    // bends in for the sign, ball hidden behind the back, and nods
    sign: [[0,A({lean:.3,gHand:[.72,3.5,.92],tHand:[-.72,3.3,-.3]})],[.5,A({pelvis:[0,2.96,-.2],lean:.66,gHand:[.74,3.02,1.08],tHand:[-.5,3.12,-.72],nod:-.3,brow:.8,squint:.35})],
      [1.05,A({pelvis:[0,2.95,-.2],lean:.67,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.3,brow:1.1,squint:.5,smile:-.6})],
      [1.25,A({pelvis:[0,2.95,-.2],lean:.67,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.02,brow:1.1,squint:.5,smile:-.6})],
      [1.45,A({pelvis:[0,2.95,-.2],lean:.66,gHand:[.74,3.02,1.08],tHand:[-.5,3.1,-.72],nod:-.3,brow:1.1,squint:.4,smile:-.4})],
      [2.2,A({lean:.12,brow:1,squint:.3,smile:-.4})]],
    // works the ball in both hands, looking down, then up from under the cap
    rub: [[0,A({nod:.34,gHand:[.36,3.72,1],tHand:[.02,3.86,1.06]})],[.3,A({nod:.38,gHand:[.42,3.7,1],tHand:[-.1,3.98,1.08],tilt:.03})],[.6,A({nod:.38,gHand:[.32,3.76,1],tHand:[.08,3.82,1.06],tilt:-.03})],
      [.9,A({nod:.36,gHand:[.42,3.7,1],tHand:[-.1,3.98,1.08],tilt:.03,brow:.5})],[1.35,A({nod:.05,brow:1.1,squint:.4,smile:-.5})],[2.2,A({nod:0,brow:1.2,squint:.45,smile:-.7})]],
    // tugs the bill of the cap down
    cap: [[0,A({tHand:[-.6,3.9,.7]})],[.5,A({tHand:[-.2,5.74,.74],nod:.05})],[.8,A({tHand:[-.2,5.58,.78],nod:.2,brow:.6})],[1.05,A({tHand:[-.22,5.5,.78],nod:.16,brow:.9,squint:.3})],
      [1.6,A({brow:1.1,squint:.4,smile:.3})],[2.2,A({brow:1.1,squint:.4,smile:.35})]],
  };
  // the walk in from the on-deck circle: bat on the lead shoulder, the free arm swinging
  function strollPose(ph) {
    const q=runPose(ph,.1), sway=Math.sin(ph);
    const low=(f)=>[f[0],f[1]*.42,f[2]];
    return { ...q, footL:low(q.footL), footR:low(q.footR), pelvis:[q.pelvis[0]+.05*sway,3.06+.03*Math.cos(2*ph),0], lean:.03, tilt:.03*sway, hand:[.72,3.98+.03*Math.cos(2*ph),.86], az:176, el:34, free:1,
      tHand:[-.92,2.92,.12-.42*Math.sin(ph)], head:.22, nod:-.02, smile:.35, brow:.35, squint:.12, stride:0 };
  }
  const actPose=(who,name,t)=>keyed((who==="arm" ? ARM_ACTS : BAT_ACTS)[name],t);
  root.DingersMotion={BAT_ACTS, ARM_ACTS, actPose, strollPose, lerpPose, ik, armIK, CONTACT, SWEET, batDir, batterPose, PF, pitcherPose, readyPose, gaitOf, advanceGait, runPose, leapPose, catchPose, throwPose, RECV, slide, catcherPose, umpPose, deliver, styleSwing, fieldAction};
})(self);
