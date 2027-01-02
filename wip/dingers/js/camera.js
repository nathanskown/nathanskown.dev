// Broadcast direction consumes the displayed play without changing its outcome.
(function(root){
  "use strict";
  root.installDingersCamera=function(SP,{V,P,S,BASES,D2R,lerp,sm,eio,clamp}){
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
    // strike three: from out by the mound, so the umpire's call, the catcher and the batter are all in it
    punch: (bh) => { const s = bh === "L" ? 1 : -1; return { eye: P(s * 8.5, 21, 5.4), at: P(s * 0.25, -2.4, 3.6), fov: 22 }; },
  };
  // the home run replay's trip round the bases, in feet run from the plate: rounding first, rounding second, then home
  const TROT = [
    { from: 70, to: 114, eye: [34, 66, 6], fov: 27 },
    { from: 164, to: 208, eye: [-4, 88, 6], fov: 27 },
    { from: 252, to: 288, eye: [-37, 47, 5], fov: 27 },
    { from: 318, to: 360, eye: [5, -17, 5], fov: 27 },
  ];
  // pitching: the TV camera out past the mound, over your shoulder. Nothing about it moves while you pitch
  const MOUND = { eye: [-3, 112, 13.4], at: [0.35, 0, 2.1] };
  SP.trotLegs = TROT.map((l) => ({ ...l, ms: ((l.to - l.from) / 26) * 1000 }));
  // A person's eyes in the infield seats: a = degrees round the bowl (180 is right behind the plate), row counted from the front.
  // The bowl is the one world.js builds: centred 55 ft out, its front row 118 ft from there and 5 ft up, each row 3 ft back and 1.3 ft higher
  const seat = (a, row, up) => { const t = a * D2R, R = 118 + 3 * (row + 0.5); return P(Math.sin(t) * R, 55 + Math.cos(t) * R, 5 + 1.325 * (row + 0.5) + up); };
  const inBowl = (a, R, h) => { const t = a * D2R; return P(Math.sin(t) * R, 55 + Math.cos(t) * R, h); };
  const AISLE = [151.9, 202.9]; // two of the bowl's stairways, either side of the plate
  // Shots from inside the stadium. u runs 0 to 1 over the shot, t is its seconds, v picks a side
  const STAND = {
    // coming down the stairs to your seat, the field opening up over everybody's heads
    aisle(u, t, v, still) { const a = AISLE[v % 2], g = lerp(u, sm(u), 0.6), row = lerp(23, 9.5, g), bob = still ? 0 : Math.sin(t * 6.2) * 0.03 * (1 - sm((u - 0.8) / 0.2));
      return { eye: seat(a, row, 5.7 + bob), at: V.lerp(seat(a, row - 16, 5), P(0, 150, 14), sm((u - 0.05) / 0.6)), fov: 52 }; },
    // Keep these on the field side of the rail, including in small parks.
    lineRide(u,t,v,calm) {
      const k=calm?.5:sm(u), side=v%2?1:-1;
      return {eye:P(side*lerp(76,70,k),lerp(70,49,k),lerp(3.4,5,k)),at:P(side*lerp(53,14,k),lerp(55,29,k),3.4),fov:44};
    },
    hill(u,t,v,calm) {
      const k=calm?.5:sm(u), side=v%2?1:-1;
      return {eye:P(side*lerp(11,6,k),lerp(80,74,k),lerp(2.6,5,k)),at:P(0,58,4),fov:34};
    },
    diamond(u,t,v,calm) {
      const k=calm?.5:sm(u), side=v%2?1:-1;
      return {eye:P(side*lerp(52,24,k),lerp(170,148,k),lerp(65,43,k)),at:P(0,39,3),fov:46};
    },
    // from the top of the outfield seats, sinking toward the grass
    crane(u, t, v) { const s = v % 2 ? 1 : -1, g = lerp(u, sm(u), 0.5);
      return { eye: V.lerp(P(s * 210, 330, 128), P(s * 120, 232, 46), g), at: V.lerp(P(0, 40, 10), P(0, 24, 6), g), fov: 46 }; },
    // the top step of the home dugout, past two reserves on the rail: the plate, the far seats and the lights beyond them
    dugout(u, t, v) { const g = lerp(u, sm(u), 0.5), far = v % 2;
      return { eye: inBowl(far ? lerp(99.5, 99.8, g) : lerp(101, 100, g), lerp(114.6, 113.2, g), 5.5), at: far ? P(-4, 22, 12) : P(4, 6, 11.5), fov: 40 }; },
    // turned round on the crowd, from the front of the seats
    // his own dugout from the infield grass, with the seats behind it. v: -1 the visitors' side, 1 the home side
    welcome(u, t, v, aspect) { const g = sm(u), tall = aspect < 1;
      return { eye: P(v * lerp(65, 67.5, g), lerp(21, 17.5, g), lerp(5.6, 5, g)), at: P(v * 89, 2, tall ? 6.2 : 5), fov: tall ? 29 : 27 }; },
    fans(u, t, v) { const a = [140, 217, 128, 231][v % 4], d = v % 2 ? -1 : 1;
      return { eye: inBowl(a + d * lerp(-3, -2, u), 110, lerp(10.8, 11.4, u)), at: seat(a + d * lerp(4, 4.8, u), 3.2, 3.5), fov: 19 }; },
  };
  SP.shot = function (name, o) {
    if ((name === "fans" || name === "orbit") && this.mood?.wall && o?.sad !== 0 && !this.shotState?.glove) { // a catch at the wall: the seats first, then the man who made it
      if (!this.roofed()) name = "glove"; else if (name === "orbit") { name = "fans"; o = { v: 1, sad: 1 }; }
      o = { ...o, glove: this.play?.who };
    }
    if (name === "orbit" && this.play?.big === "dp" && this.play.cover[2] >= 0 && this.play.cover[2] < 7 && !this.shotState?.glove) { name = "glove"; o = { ...o, glove: this.play.cover[2] }; } // two outs on one ball: the man in the middle of it
    // already on the plate view (the Pitch button asks for it again): keep going, a restart would jolt the camera
    if ((name === "plate" || name === "pitch") && !o && this.shotState && this.shotState.name === name) return;
    // start from the camera as the shot itself set it, before the screen-shape zoom and plate framing: those are
    // applied again on top every frame, and starting from the adjusted values made the zoom jump at every pitch
    const free = (n) => n === "set" || n === "track" || n === "home" || n === "celebrate" || n === "locker" || n === "pitch"; // shots that skip that zoom
    if (name === "plate" && this.shotState && (this.shotState.name === "opener" || (this.shotState.name === "walkup" && this.shotState.v === 2))) { this.cutHome(); return; } // out of a face-on shot it's a clean cut
    const now = { eye: this.cam.eye, at: this.cam.at, fov: this.baseFov || this.cam.fov };
    const raw = this.rawCam && !free(name) && !free(this.shotState ? this.shotState.name : "plate") ? this.rawCam : now;
    if (name === "plate" && this.shotState && V.len(V.sub(raw.eye, P(0, -18, 8))) > 60) { this.cutHome(); return; } // from out in the park, a clean cut: a glide would fly the length of the field
    if (name === "track") this.trackAt = null;
    if (name==="bag" || name==="reaction" || name==="tag") {
      this.cutCount ||= {};
      this.cutCount[name]=((this.cutCount[name]??-1)+1)%3;
      o={...o,angle:this.cutCount[name]-1};
    }
    const was = this.shotState;
    this.shotState = Object.assign({ delayLift: name === "track" && this.shotState?.name === "plate", name, t0: this.time, from: { eye: raw.eye.slice(), at: raw.at.slice(), fov: raw.fov } }, o || {});
    if (name === "follow" && o?.hold > 0 && was?.name === "track") this.shotState.ball = was; // stay on the ball a moment longer (broadcast.js)
  };
  // Is anybody standing in the lens? Looks at where each player is and the way he walks back to his spot, so a cover man
  // heading home doesn't fill the picture either. Feet of daylight beside the line of sight, 9 when it is wide open.
  SP.sightline = function (eye, at, hero) {
    const d = V.sub(at, eye), L = V.len(d), n = V.mul(d, 1 / (L || 1)); let room = 9;
    for (const p of this.people || []) {
      if (p === hero || !p.pos || p.away || p.head?.hidden) continue;
      const i = (this.fielders || []).indexOf(p), home = i >= 0 && this.fieldHome?.[i], ends = [p.pos];
      if (home) { const go = [home[0] - p.pos[0], 0, -home[1] - p.pos[2]], far = Math.hypot(go[0], go[2]); if (far > 2) for (const k of [5, 10, 15]) ends.push(V.add(p.pos, V.mul(go, Math.min(1, k / far)))); }
      for (const q of ends) {
        const v = V.sub([q[0], eye[1], q[2]], eye), z = V.dot(v, n); if (z < -2 || z > L - 1.2) continue;
        room = Math.min(room, Math.hypot(...V.sub(v, V.mul(n, Math.max(0, z)))));
      }
    }
    return room;
  };
  SP.cutHome = function () { this.shotState = { name: "plate", t0: this.time - 1, cut: true }; this.r.post.dof = 0.45; };
  SP.roofed = function () { return !this.parkTier && !!this.seatFans && !!this.fielders; }; // a big park, with a bowl full of people to cut to
  // which beat of a game's intro is up, and how far into it
  SP.beat = function () {
    const s = this.shotState; let t = this.time - s.t0, i = 0;
    while (i < s.beats.length && t >= s.beats[i].d) t -= s.beats[i++].d;
    return { i, t };
  };
  SP.direct = function (dt, st) {
    if (this.shotState && this.shotState.name === "opener" && this.beat().i >= this.shotState.beats.length) this.cutHome();
    if (this.shotState && this.shotState.name === "walkup" && this.shotState.v === 2 && this.time - this.shotState.t0 > (this.shotState.hold || 2)) this.cutHome(); // from the front the way back is a cut: a glide would whip round past nothing
    if (!this.view) this.view = { x: 0, y: 0, w: this.cv.clientWidth || 1, h: this.cv.clientHeight || 1 };
    if (this.viewGoal) { const g = this.viewGoal, e = st.reducedMotion || st.s != null ? 1 : 1 - Math.exp(-dt * 10); for (const q of ["x", "y", "w", "h"]) this.view[q] = lerp(this.view[q], g[q], e); }
    let s = this.shotState || { name: "plate", t0: 0 };
    if (s.ball) { if (this.time - s.t0 < s.hold && st.mode === "play" && !st.reducedMotion) s = s.ball; else { s.t0 += s.hold; s.ball = null; } }
    const t = this.time - s.t0, aspect = this.view.w / Math.max(1, this.view.h);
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
    } else if (s.name === "opener") { // a game's intro: the park, the pitcher, the batter, each its own cut
      const { i, t: u0 } = this.beat(), b = s.beats[i], u = clamp(u0 / b.d, 0, 1), g = lerp(u, sm(u), 0.5);
      if (STAND[b.cam]) {
        ({ eye, at, fov } = STAND[b.cam](u, u0, b.v || 0, st.reducedMotion));
        if (b.cam === "dugout" && this.visiting) { eye = [-eye[0], eye[1], eye[2]]; at = [-at[0], at[1], at[2]]; } // your own bench is the third-base one on the road
      }
      else if (b.cam === "chalk") {
        // A low tracking lens just outside the foul line rises to reveal the diamond.
        const side = b.v ? -1 : 1, k = st.reducedMotion ? .6 : g;
        eye = P(side * lerp(47, 26, k), lerp(35, 16, k), lerp(1.2, 6.8, k));
        at = P(side * lerp(10, 0, k), lerp(7, 47, k), lerp(2, 4, k));
        fov = lerp(53, 42, k);
      } else if (b.cam === "park") {
        const M = [ // over the infield toward the scoreboard; in over the outfield to the grandstand; low along the grass
          [P(58, -4, 40), P(26, 22, 25), P(-60, 330, 44), P(6, 390, 34), 50],
          [P(-70, 262, 62), P(-34, 214, 40), P(20, 0, 16), P(0, -20, 20), 48],
          [P(-64, 48, 4.4), P(-42, 58, 7), P(60, 360, 34), P(16, 390, 36), 54]][(b.v || 0) % 3];
        eye = V.lerp(M[0], M[1], g); at = V.lerp(M[2], M[3], g); fov = M[4];
      } else if (b.cam === "arm") {
        const p = this.pitcher.pos, sd = this.ab?.ph === "L" ? -1 : 1, bent = b.act === "sign" ? 1 - sm((u0 - 1.4) / 0.7) : 0, low = -0.75 * bent, m = 0.8 * bent; // down with him for the sign, and up again
        eye = V.add(p, V.lerp([sd * 5.4, 4.2 + low, 9.4 + m], [sd * 3, 4.9 + low, 6.6 + m], g));
        at = V.add(p, [0, lerp(4.5, 4.85, g) + low, m]); fov = 27;
      } else {
        const b0 = this.batter.pos, sd = this.ab?.bh === "L" ? -1 : 1;
        if (b.act === "stroll") { eye = P(sd * lerp(3.2, 3.8, g), lerp(6.6, 7.4, g), lerp(3.4, 4.6, g)); at = V.add(b0, [sd * 0.3, 4.35, 0]); fov = lerp(21, 27, g); }
        else { eye = V.add(b0, V.lerp([sd * 5.6, 4.2, -8.2], [sd * 3.7, 5, -5.6], g)); at = V.add(b0, [0, lerp(4.5, 4.85, g), 0]); fov = 28; }
      }
      if (b.cam === "arm" || b.cam === "bat") { const dn = this.view.h < 420 ? 0.95 : 0.35; at = V.add(at, [0, -dn, 0]); eye = V.add(eye, [0, -dn * 0.4, 0]); } // faces sit above the caption
    } else if (s.name === "fans") { // the crowd takes it in, behind the result card
      ({ eye, at, fov } = STAND.fans(st.reducedMotion ? .5 : sm(t / 9), t, s.v || 0));
      if (s.glove != null && t > 2.6 && !st.reducedMotion) { const who = s.glove; this.shot("glove", { glove: who }); }
    } else if (s.name === "glove" && this.fielders?.[s.glove]?.pos) { // the outfielder on his way back to his spot, the wall behind him
      const p = this.fielders[s.glove].pos, far = Math.hypot(p[0], p[2]) || 1, out = [p[0] / far, 0, p[2] / far], side = V.cross(out, [0, 1, 0]), sd = p[0] >= 0 ? 1 : -1, g = st.reducedMotion ? 1 : sm(t / 4);
      const pl = this.play, pal = pl?.big && s.glove === pl.star && this.fielders[pl.pal]?.pos, near = pal ? sm((11 - Math.hypot(pal[0] - p[0], pal[2] - p[2])) / 6) : 0; // a teammate comes by: both of them in the picture
      s.man = s.man ? V.lerp(s.man, near ? V.lerp(p, pal, near * .5) : p, 1 - Math.exp(-dt * 6)) : p.slice(); // he walks, the lens keeps up with him
      at = V.add(s.man, [0, 3.5, 0]); eye = V.add(at, V.add(V.mul(out, -lerp(19, 15.5, g)), V.add(V.mul(side, sd * lerp(7, 5, g)), [0, .7, 0]))); fov = 29;
    } else if (s.name === "mound") {
      // Long lens from the first/third-base well. Pitch immediately overrides it.
      const side = this.ab?.ph === "L" ? -1 : 1;
      const u = sm(t/2.2);
      eye = P(side*lerp(9,5,u),lerp(43,45,u),lerp(3,4.1,u));
      at = P(0,59.6,3.72); fov = 26.5; // the whole man, from the landing foot to the hand at the top
      if (t >= 2.2) this.shot("plate");
    } else if (s.name === "reaction") {
      const p=this.pitcher.pos, k=st.reducedMotion?0:sm(t/1.8), offset=st.reducedMotion?0:(s.angle||0);
      eye=V.add(p,[lerp(-9,-6,k)+offset*2.4,3.8+.8*offset,14-k]);
      at=V.add(p,[0,s.act?4.5:3.9,0]); fov=s.act?29:26;
    } else if (s.name === "tag") {
      // The scorer stays in the picture from first sight to the plate, which slides in from the side he is running to.
      const man=this.runners[(s.base||3)-1], runner=man?.pos || P(0,0,0);
      const left=Math.hypot(runner[0],runner[2]), rs=man?.rs;
      const k=sm(1-left/36), follow=st.reducedMotion?0:(s.angle||0);
      const wide=aspect<1, lead=Math.min(wide?2.4:5.2,left*.5), home=V.mul(runner,-lead/Math.max(.01,left));
      if(rs?.exit>0 || rs?.gone) s.safe ??= this.time; // across: hold the plate for the call and let him jog out of it
      const gone=s.safe==null?0:st.reducedMotion?1:sm((this.time-s.safe)/.5);
      if(s.safe==null) s.plate=V.add(V.add(runner,home),[0,2.8-.7*k,0]);
      at=V.lerp(s.plate || P(0,0,2.1),P(0,0,2.1),gone);
      if(st.mode==="result" && s.safe!=null && this.time-s.safe>1.7 && this.roofed()) this.shot("fans",{v:(this.ab?.bi||0)%4,sad:0});
      eye=V.add(at,[-14+follow*2,3+3*k+follow,15-follow*k]); fov=wide?35:32;
    } else if (s.name === "bag") {
      if(st.mode==="result"){ // the card is up: stay for the umpire's call, then drift off round the park
        s.card=(s.card||0)+dt; if(s.card>1.5 && s.then) this.shot("orbit",s.then);
      }
      const [x,y]=BASES[s.base];
      // Settle at shoulder height for the call, with the bag still in frame.
      const push = st.reducedMotion ? 0 : sm(clamp(t / 2.25, 0, 1));
      const angle=st.reducedMotion?0:(s.angle||0);
      const close=s.decisive && !st.reducedMotion ? sm(clamp(t/.65,0,1)) : 0;
      at=P(x,y,2.6-.62*close);
      eye=P(x+(x>0?1:-1)*(17-3*push+angle*2),y-19-push+angle,7-2.6*push+angle*1.7-1.6*close);
      fov=26+push-2*close;
    } else if (s.name === "relay") {
      // Your pitcher gets it back: he is in the picture from the start and the ball comes to him, never a tour of empty grass.
      const mound=P(0,60.5,4), ball=st.ballW || mound, off=V.sub(ball,mound), far=V.len(off);
      at=V.add(mound,V.mul(off,Math.min(1.5,far*.3)/Math.max(.01,far)));
      const pan = st.reducedMotion ? 0 : sm(clamp(t / 1.6, 0, 1));
      eye=V.add(mound,[19+3*pan,4+2*pan,16-5*pan]); fov=26+3*pan;
    } else if (s.name === "follow" && this.batter) {
      const run=this.bRun, stood=s.base && run?.d>=90*s.base && (st.mode==="result" ||
        st.bb?.playTime!=null && !st.bb.quick && !st.reducedMotion && (s.base===1 ? run.glad>.3 : run.recover>.8));
      if(stood){
        // Look across the bag from the infield flank so the runner faces
        // the audience and the covering infielder stays out of the lens.
        const b=this.batter.pos, inward=V.norm(V.sub(P(0,60.5,0),b));
        const side=V.cross(inward,[0,1,0]);
        // A short arcing push after the runner stops, never during the play. The side with nobody standing in it is chosen once.
        if(s.arrived==null) {
          s.arrived=t; let best=-1;
          for(const [i,w] of [[6,12],[6,-12],[12,5],[12,-5]]) {
            const c=V.add(b,[0,3.2,0]), room=Math.min(2.6,this.sightline(V.add(c,V.add(V.mul(inward,i),V.mul(side,w))),c,this.batter));
            if(room>best+.05) { best=room; s.from2=[i,w]; }
          }
        }
        const [near,wide]=s.from2;
        const arc=st.reducedMotion?0:sm(clamp((t-s.arrived)/2.4,0,1));
        at=V.add(b,[0,3.18+.24*arc,0]);
        eye=V.add(at,V.add(V.mul(inward,near+(near>6?-1:2)*arc),V.mul(side,wide-Math.sign(wide)*(near>6?0:3)*arc)));
        eye[1]-=.7*arc; fov=29-2*arc;
        if(s.decisive && !st.reducedMotion) {
          at[1]+=.44*arc;
          eye[1]-=.45*arc;
          fov-=3*arc;
        }
      } else if(this.bRun?.exit>58 && st.mode==="result"){
        // The picture waits on the grass up the line by his own dugout: his teammates out to meet him and the seats behind them
        // (on the road, only the few who travelled are up). When the other club hit it, or in a small park with no such dugout, it rests on the pitcher.
        if(this.roofed() && !this.ab?.top && this.reserves?.length) { s.bench ??= t; ({eye,at,fov}=STAND.welcome(st.reducedMotion?1:clamp((t-s.bench)/5,0,1),t,this.visiting?-1:1,aspect)); }
        else { at=V.add(this.pitcher.pos,[0,3,0]); eye=V.add(at,[14,1,12]); fov=30; }
      } else if(s.base){
        // Fixed sideline orientation prevents a whip-pan as the runner turns.
        const [x,y]=BASES[s.base], [px,py]=BASES[s.base-1];
        const forward=V.norm(P(x-px,y-py,0)), side=V.cross(forward,[0,1,0]);
        const b=this.batter.pos;
        // Approach by distance, so an edited replay and a slow runner get
        // the same push into the bag. Keep the whole slide in frame.
        const left = Math.hypot(b[0]-x,b[2]+y);
        const u = st.reducedMotion ? 0 : sm(clamp(1-left/42,0,1));
        const low = s.base>1 && st.bb?.playTime!=null && !st.bb.quick && !st.reducedMotion ? sm(clamp(1-left/17,0,1))*(1-sm(clamp((this.bRun?.recover||0)/.55,0,1))) : 0;
        at=V.add(V.lerp(b,P(x,y,0),.075),[0,3-.95*low,0]);
        eye=V.add(at,V.add(V.mul(side,lerp(19,13,u)),V.add(V.mul(forward,lerp(7,10,u)),[0,-.65+u,0])));
        fov=aspect<1?36:30;
      } else {
      // Low rail camera travels with the runner, easing around the outside shoulder.
      const b = this.batter.pos, u = s.near = Math.max(s.near || 0, sm((st.cheer || 0)/1.5)), won = s.won ||= !!st.victory; // it keeps its place when the card comes up
      const hero = s.decisive && !st.reducedMotion ? sm(clamp(t/1.8,0,1)) : 0;
      const v = st.bb?.v || 0, yaw = this.batter.yaw + (v === 1 ? -1 : 1) * (lerp(.77,won?-.36:.28,u) - .28*hero) + (v === 2 ? .3 : 0);
      const radius = lerp(13.8,won?15.2:11.4,u);
      eye = V.add(b,[Math.sin(yaw)*radius,lerp(2.15,3.65,u)-.55*hero,Math.cos(yaw)*radius]);
      at = V.add(b,[0,3.45,0]); fov = 34;
      }
    } else if (s.name === "walkup") { // a new batter: close on his back so the name and number read, then glide to the plate view
      const b = this.batter ? this.batter.pos : P(-3.2, 0.4, 0), sd = this.ab && this.ab.bh === "L" ? -1 : 1, hold = s.hold || 2, d = hold + 0.9;
      const u = clamp(t / hold, 0, 1), pl = SHOTS.plate(this.ab ? this.ab.bh : "R", aspect > 1.1, short, CAM || st.camera);
      let e0, e1, a0, a1, f0;
      if (s.v === 2) { // from the pitcher's side, so the face tells the story
        e0 = [sd*6.8,4.05,-7.4]; e1 = [sd*5.3,4.75,-5.6];
        a0 = [0,4.3,0]; a1 = [0,4.8,0]; f0 = 28;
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
      // into a corner: from across the diamond and a little higher, or the seats down the line hide the play
      const line = st.bb && !st.bb.foul ? Math.atan2(st.bb.to.x, st.bb.to.y) / D2R : 0, corner = st.bb && !st.bb.hr && Math.hypot(st.bb.to.x, st.bb.to.y) > 190 ? sm((Math.abs(line) - 26) / 10) : 0;
      const goal = V.add(P(0, -48, (ground ? 32 : 46) + 16 * corner), [lerp(this.trackAt[0] * 0.15, -Math.sign(line) * 30, corner), 0, 0]);
      eye = V.lerp(s.from.eye, goal, s.cut || ground ? k : sm((t - 0.05) / 1.1)); at = V.lerp(s.from.at, V.lerp(this.trackAt, ball, .72 + lead), st.bb && !ground && !st.bb.foul && st.bb.h > 60 ? Math.max(k, sm(t / 0.1)) : k); // a towering fly: look up with it at once, or it leaves the top of the picture
      const dist = V.len(V.sub(this.trackAt, goal)); fov = lerp(s.from.fov, clamp(5200 / Math.max(60, dist), 30, 52), k);
      // a fly ball that gets caught: cut to field level for the last stretch, so the fielder settling under it and the
      // catch fill the picture (from behind home the fielder is a dot and the scoreboard is the subject)
      const F = st.bb && st.bb.out && !ground && !st.bb.foul && !st.reducedMotion && st.bb.u > 0.66 && this.play && this.fielders[this.play.who];
      if (F && F.pos) {
        const p = F.pos, out = Math.hypot(p[0], p[2]) || 1, side = (p[0] >= 0 ? -1 : 1) * (Math.abs(line) > 28 ? -1 : 1), back = aspect < 1 ? 40 : 31; // near a line, step into the field, not into the seats
        const inX = -p[0] / out, inZ = -p[2] / out, drift = 2.5 * sm(((st.bb.u || 0) - 0.66) / 0.34);
        eye = [p[0] + inX * (back - drift) + -inZ * side * 11, 5.2, p[2] + inZ * (back - drift) + inX * side * 11];
        at = [p[0], clamp((ball[1] - 5) * 0.25 + 4.6, 4.2, aspect < 1 ? 9 : 7.4), p[2]];
        fov = aspect < 1 ? 36 : 31;
      }
      // a home run: one cut, as it goes over the wall (a touch sooner when somebody leaps for it), to one camera on the grass in front of the wall. It stands still and turns with
      // the ball, over the fielder and into the seats, until it settles
      const hr = st.bb && st.bb.hr, fx = hr && this.homerFx?.key === `${st.bb.to.x}|${st.bb.to.y}|${st.bb.dur}` ? this.homerFx : null, B = root.DingersBroadcast;
      if (hr && (s.stand || fx && Math.min(1, st.bb.u || 0) * fx.path.T + fx.over > fx.path.t0 - (this.play?.leap ? 0.5 : 0.1))) { // once out there it stays out there
        const p = s.stand ? s.stand.path : fx.path;
        if (!s.stand) {
          const L = Math.hypot(st.bb.to.x, st.bb.to.y) || 1, ux = st.bb.to.x / L, uy = st.bb.to.y / L, wR = L * (st.bb.uW || (this.play && this.play.uW) || 0.82);
          const hg = this.park && S.parks && !this.parkTier ? S.parks.height(this.park, clamp(Math.atan2(ux, uy) / D2R, -45, 45)) : 10, v = st.bb.v || 0, sd = (ux > 0 ? -1 : 1) * (v === 1 ? -1 : 1), back = (v === 2 ? 72 : 100) + hg, gone = p.hits[0] && p.hits[0].p[1] < 12 && V.len([p.hits[0].p[0], 0, p.hits[0].p[2]]) > wR + 25;
          const land = B.homerAt(p, p.land), eye0 = P(ux * (wR - back) + uy * sd * 26, uy * (wR - back) - ux * sd * 26, hg * 1.25 + (gone ? 88 : v === 2 ? 5 : v === 1 ? 24 : 14)); // three places to stand: the usual spot, across from it and higher, and down on the grass close to the wall
          s.stand = { path: p, eye: eye0, land, at: V.lerp(ball, land, 0.35), fov: clamp(4200 / Math.max(50, V.len(V.sub(land, eye0))), 17, 34) * (aspect < 1 ? 1.25 : 1) };
        }
        const H = s.stand, tm = Math.min(1, st.bb.u) * p.T + (fx ? fx.over : 0);
        const aim = V.lerp(ball, H.land, lerp(0.35, 0.8, sm((tm - p.t0) / Math.max(0.4, p.land - p.t0)))); // the ball, then more and more the place it comes down, so the bounces don't jerk the picture
        H.at = V.lerp(H.at, aim, st.reducedMotion ? 1 : 1 - Math.exp(-dt * 9));
        eye = H.eye; at = H.at; fov = H.fov * lerp(1.15, 1, sm((tm - p.t0) / 1.5));
      }
    } else if (s.name === "replay" && st.trot && this.bRun && this.bRun.at) { // rounding the bases: three quick cuts from inside the diamond
      const T = TROT[st.trot.leg], b = this.bRun.at, tall = aspect < 1 ? 1.12 : 1;
      eye = V.add(P(T.eye[0], T.eye[1], T.eye[2]), handheld(0.5)); at = P(b[0], b[1], 3.1); fov = T.fov * tall;
      if (st.cinema) {
        const u = sm(st.trot.progress);
        if (st.trot.leg === 0) eye = P(lerp(37,44,u),lerp(68,81,u),lerp(2.1,4,u));
        if (st.trot.leg === 1) eye = P(lerp(20,-17,u),100,lerp(19,9,u));
        if (st.trot.leg === 2) eye=P(lerp(-42,-47,u),lerp(61,39,u),lerp(4,2.7,u));
        if (st.trot.leg === 3) {
          eye = P(lerp(9,4,u),lerp(-19,-14,u),lerp(2.4,4,u));
          at = P(b[0],b[1],3.6); fov = 33*tall;
        }
      }
    } else if (s.name === "replay") { // slowly at the plate from the batter's open side, then up and after the ball
      const sd = this.ab && this.ab.bh === "L" ? -1 : 1, far = aspect < 1 ? 1.15 : 1, air = st.since || 0; // air: ms since contact, as shown
      const low = V.add(P(sd * 15 * far, 5.5 * far, 3.1), V.mul([sd * -1.2, 0.3, 0.6], clamp(t / 3, 0, 1))), plate = P(sd * -0.9, 0.9, 3.3);
      // Float into the impact frame, keeping the contact point fixed.
      const approach=st.reducedMotion?0:sm(clamp(t/.85,0,1));
      low[1]+=.48*(1-approach);
      eye = low; at = plate; fov = 29-2*approach;
      if (["first","third","dugout"].includes(st.replayView)) {
        const near=st.replayView==="dugout", side=near?sd:st.replayView==="first"?1:-1;
        const rail=P(side*(near?32:73),near?9:49,near?4.1:13);
        for(let i=0;i<3;i++) low[i]=rail[i];
        fov=(near?16:8)*(aspect<.75?1.22:1);
      } else if (st.replayView === "high") {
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
        eye = V.lerp(low, chase, k); fov = lerp(fov, lerp(56, 40, k), sm((air - 230) / 230));
        // turn from where he was looking to the ball as seen from here: aiming between two places left behind lost the ball in the sky
        const was = V.sub(early, low), now = V.sub(ball, eye), dir = V.norm(V.lerp(V.norm(was), V.norm(now), sm((air - 230) / 330)));
        at = V.add(eye, V.mul(dir, lerp(V.len(was), V.len(now), k)));
      }
    } else if (s.name === "orbit") { // behind the result card: a slow crane over the infield while the defense resets, the park behind it
      const b = 0.75 * Math.sin(this.time * 0.1 + (s.a0 || 0)), tall = clamp(1.2 / aspect, 1, 1.5);
      eye = P(Math.sin(b) * 54 * tall, 66 - Math.cos(b) * 54 * tall, 13 + 2.5 * Math.sin(this.time * 0.17)); at = P(Math.sin(b) * -8, 86, 5.5); fov = 40;
      const k = clamp(t / 0.8, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "set") { // a room away from the park (sets.js)
      ({ eye, at, fov } = this.setCam(s, t, aspect, st));
    } else if (s.name === "live") { // a career play in the field or on the bases (career-live.js)
      ({ eye, at, fov } = this.liveCam());
    } else if (s.name === "locker") {
      const b = this.batter ? this.batter.pos : P(-2.9, 0.4, 0), a = drift * 0.35 + 1.2, R = 11;
      eye = V.add(b, [Math.sin(a) * R, 4.2 + Math.sin(drift * 0.4) * 0.6, Math.cos(a) * R]); at = V.add(b, [0, 3.4, 0]); fov = 40;
      // Career portraits follow the posed head, including mirrored batting stances.
      if (s.portrait && this.batter?.headW) {
        const h = this.batter.headW, face = this.batter.faceDir || [0, 0, 1];
        const close = s.portrait === "face", back = s.portrait === "back";
        const ease = st.reducedMotion ? 1 : eio(clamp(t / 4, 0, 1));
        const profile=s.portrait==="side"?-1:s.portrait==="other"?1:0;
        const angle = (back ? Math.PI : profile*Math.PI/2) + (st.reducedMotion?0:(ease - .5) * .48);
        const dir = V.rotY(V.norm([face[0], 0, face[2]]), angle);
        const distance = (close ? 6 : 13) + (1 - ease) * 1.6;
        const lift=s.ceremony==="cup";
        at = V.add(h, [0, lift ? -.35 : close ? -.39 : -2.15, 0]);
        eye = V.add(at, V.add(V.mul(dir, distance), [0, lift ? -1.65 : close ? .32 : -.4, 0]));
        fov = (close ? 24 : 34) / Math.min(1, Math.max(.72, aspect));
      }
      const k = s.portrait || st.reducedMotion ? 1 : clamp(t / 1, 0, 1);
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    } else if (s.name === "mug") { // a close look at one fielder's face, for the showcase pictures
      const p = s.who === "batter" ? this.batter : ((this.fielders || [])[s.who == null ? 5 : s.who] || this.batter);
      const h = p && p.headW ? p.headW : P(0, 200, 5.4);
      const face = (p && p.faceDir) || (p ? V.rotY([0, 0, 1], p.yaw || 0) : [0, 0, 1]);
      const hitter = p === this.batter, side = this.ab?.bh === "L" ? -1 : 1;
      eye = V.add(h, V.add(V.mul(V.rotY(face,hitter ? -.43 * side : .20), hitter ? 7.35 : 6.6), [0, 0.28, 0]));
      at = V.add(h, [0, s.portrait === "face" ? -.18 : -.40, 0]); fov = s.portrait === "face" ? 17 : 26;
    } else if (s.name === "celebrate") { // high behind home, the whole park, the board and the sky for the fireworks
      const a = Math.sin(drift * 0.09);
      if (this.parkTier) { eye = P(a * 30, -62, 70 + a * 6); at = P(a * 20, 300, 62); fov = 52; } // small parks have no bowl to stand in
      else { eye = seat(AISLE[1] + 0.4 + a * 0.3, lerp(18.5, 17, st.reducedMotion ? 1 : 1 - Math.exp(-t / 5)), 17); at = P(a * 14, 330, -20); fov = 57; } // on the stairs, so nobody stands up in front of you
      const k = st.reducedMotion || !this.parkTier ? 1 : clamp(t / 1.4, 0, 1); // in the big parks it is a cut: a move would fly through the crowd
      if (s.from && k < 1) { eye = V.lerp(s.from.eye, eye, eio(k)); at = V.lerp(s.from.at, at, eio(k)); fov = lerp(s.from.fov, fov, eio(k)); }
    }
    this.rawCam = { eye: eye.slice(), at: at.slice(), fov };
    if (s.name !== "set" && s.name !== "track" && s.name !== "home" && s.name !== "celebrate" && s.name !== "locker" && s.name !== "mug" && s.name !== "pitch") fov = fovFix(fov); // keep this list in step with free() in SP.shot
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
    const portrait = s.name === "mug" || (s.name === "locker" && s.portrait) || s.name === "follow" || s.name === "mound" || (s.name === "walkup" && s.v === 2) || (s.name === "opener" && ["arm", "bat"].includes(s.beats[this.beat().i]?.cam));
    // A change of lens must never leave the plate with the previous close-up focus.
    const closeLens = (s.name==="set" && (s.cam==="face" || s.cam==="boss")) || s.name==="mug" || (s.name==="locker" && s.portrait==="face");
    pp.dof = closeLens ? .97 : portrait ? lerp(pp.dof || 0,.74,1-Math.exp(-dt*9)) : dofGoal;
    pp.focus = closeLens || portrait || s.name === "punch" || s.name === "replay" ? V.len(V.sub(at, eye)) + 4 : 380;
    const widen = s.name === "mug" ? 1 : k; // a face close-up stays tight; every other shot fills the open part of the screen
    this.cam.fov = (2 * Math.atan(Math.tan((fov * D2R) / 2) * widen)) / D2R;
    this.cam.shift = [((vw.x + vw.w / 2) / W) * 2 - 1, 1 - ((vw.y + vw.h / 2) / H) * 2];
    // The batting view on a tall phone cuts off the bat. Slide the finished picture over, like the shift on a view camera: nothing
    // changes size or angle, so the pitch looks exactly the same, and the zone moves with it. It settles between pitches only
    const lens = this.lens ||= [0, 0], still = st.reducedMotion || s.cut || s.name !== "plate";
    if (st.s == null || s.name !== "plate") {
      const go = s.name === "plate" && this.ab ? [(this.ab.bh === "L" ? -1 : 1) * 0.15 * clamp((0.95 - aspect) / 0.2, 0, 1), 0.045 * clamp((0.95 - aspect) / 0.2, 0, 1)] : [0, 0], e = still ? 1 : 1 - Math.exp(-dt * 7);
      lens[0] = lerp(lens[0], go[0], e); lens[1] = lerp(lens[1], go[1], e);
    }
    if (s.name === "plate") { this.cam.shift[0] += lens[0] * vw.w / W; this.cam.shift[1] += lens[1] * vw.h / H; }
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
    if (!this.view || snap) { this.view = Object.assign({}, r); this.viewGoal = null; return; } // a goal left over from the last screen would pull this one back
    this.viewGoal = r;
  };

  };
})(self);
