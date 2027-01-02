// Field choreography is derived from a resolved play. It never decides a score.
(function(root){
  "use strict";
  const {V}=root.DGL, S=root.DingersSim;
  const {lerpPose,PF,slide,catcherPose,leapPose,catchPose,reachPose,divePose,throwPose,RECV,STRETCH,GATHER,readyPose,advanceGait,runPose,fieldAction}=root.DingersMotion;
  const SP={}, D2R=Math.PI/180, P=(x,y,z)=>[x,z,-y];
  const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), lerp=(a,b,k)=>a+(b-a)*k;
  function sm(t){t=clamp(t,0,1);return t*t*(3-2*t);}
  /* ---------- the defence ----------
     Every ball in play is acted out on one timeline (planPlay): the fielder best placed goes after it, at a real sprint
     (about 27 ft/s), the others cover the bases, and the ball goes from hand to glove: to first on a groundout, second
     then first on a double play, home on a force there, ahead of the runners after a hit. The rules have already made the
     call; a runner who is out gets there just after the throw. Fielders 0-6 are the infield and outfield, 7 the
     pitcher, 8 the catcher. All in rules feet (x across, y toward centre); P() turns them into world points. */
  const RUN = 24, REACT = 0.22, FLAT_OUT = 130; // the last is only a ceiling, on the play's quickened clock
  const BAG = [[0, 0], [63.6, 63.6], [0, 127.3], [-63.6, 63.6], [0, 0]];
  const STAND = [null, [60.9, 61.9], [0, 124.9], [-61.2, 63.6], [0, 2.2], [0,60.5]]; // beside each bag, on the infield side: the runner gets the bag
  const OPEN = [null, [-1, 0], [0, -1], [1, 0], [0, 1]]; // the way in from each bag toward the middle of the diamond, clear of both base lines
  const CLEAR = 2.45; // ft between a fielder's middle and a runner's, unless there is a tag to make
  const COVER = 42, ARM = 140, PIVOT = 0.4; // ft/s across to a bag, ft/s on a throw (both on the play's quickened clock), s to turn two
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /* ---------- a foot on the bag ----------
     A force out is made with the ball in the glove and a foot on the bag, so that is what is shown. At first he sets up on the
     infield side with his throwing-side foot against the inside edge and stretches at the ball; at second he takes the feed on
     the left-field side of the bag, clear of the runner coming in from first; at home the catcher has a foot on the plate. */
  const EDGE = [null, 0.55, 0.5, 0.5, 0.2]; // how far from the middle of the bag the foot goes down
  const forceAt = (pl, b) => !!(pl && pl.out && !pl.air && b > 0 && b < 5 && (pl.carry === b || pl.throws.some((t) => t.to === b)));
  // where he stands to take it, and the spot on the bag for his foot. from: where the throw comes from
  SP.forceSpot = function (b, from) {
    const B = BAG[b], n = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    let d = b === 2 ? n(-0.8, -0.6) : b === 3 ? n(0.75, -0.66) : b === 4 ? [0, 1] : n(from[0] - B[0], from[1] - B[1]);
    if (b === 1) { const a = Math.atan2(d[1], d[0]), c = d[1] < 0 ? Math.max(Math.PI, a + 2 * Math.PI) : a; const k = Math.min(c, Math.PI + 0.32); d = [Math.cos(k), Math.sin(k)]; } // a throw from up the line: he gives an inside target, out of the runner's way
    const off = b === 1 ? 2.05 : b === 4 ? 1.9 : 1.75;
    return { at: [B[0] + d[0] * off, B[1] + d[1] * off + (b === 4 ? 0.5 : 0)], foot: [B[0] + d[0] * EDGE[b], B[1] + d[1] * EDGE[b] + (b === 4 ? 0.7 : 0)] };
  };
  // put the nearer foot on that spot and let the hips come down as far as the leg needs. k: 0 to 1, how much of him it has
  function plantFoot(p, q, foot, b, k) {
    const w = p.local(P(foot[0], foot[1], b === 4 ? 0.04 : 0.27)), s = w[2] > 0.35 ? "footL" : "footR", o = Object.assign({}, q), m = s === "footL" ? 0.42 : -0.42;
    const to = [w[0], Math.max(0, w[1]), w[2]];
    o[s] = [0, 1, 2].map((i) => lerp(q[s][i], to[i], k)); o[s][1] += 0.35 * Math.sin(Math.PI * clamp(k, 0, 1));
    const reach = Math.hypot(w[0] - q.pelvis[0] - m, w[2] - q.pelvis[2]), most = Math.sqrt(Math.max(0.6, 3.02 * 3.02 - reach * reach)) + to[1] + 0.66;
    o.pelvis = [q.pelvis[0], lerp(q.pelvis[1], Math.min(q.pelvis[1], most), k), q.pelvis[2]];
    if (o.stride) o.stride = lerp(o.stride, 0, k);
    return o;
  }
  SP.plantFoot = plantFoot;
  SP.menOn = function () { return !!(this.ab && this.ab.runners && this.ab.runners.some(Boolean)); };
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
  // Dead-ball movements start on arrival, never on a throw or a live catch.
  function settle(stage, p, i, t, outs, routine) {
    const q = readyPose(stage.time + i, 0), beat = (a,b,c,d) => sm((t-a)/(b-a))*(1-sm((t-c)/(d-c)));
    q.lean=.09; q.pelvis[1]+=.51; q.footL[0]=.69; q.footR[0]=-.69; q.gHand=[.93,2.78,.55]; q.tHand=[-.96,2.68,.36];
    q.head=.14*Math.sin(stage.time*.84+i); q.nod=0;
    const signal = (outs===1 || outs===2) && (i===8 || i===1);
    if (signal) {
      const a=i===8?.36:.93, k=beat(a,a+.38,a+1.12,a+1.51);
      q.head+=k*(i===8?.38:-.42); q.chestYaw+=k*.18;
      q.tHand=V.lerp(q.tHand,[-1.24,5.84,.66],k);
      q.poleR=[-1,-.65,.3]; q.count=k>.78?outs:0;
    } else if (i===8) {
      const k=beat(.38,.78,1.05,1.44);
      q.tHand=V.lerp(q.tHand,[-.43,5.42,.69],k); q.nod=.12*k;
    } else if (i===7 && routine===1) {
      const k=beat(.32,.65,.96,1.38);
      q.pelvis[0]+=.32*k; q.nod=.38*k;
      q.footR=[-.69,.19*beat(.32,.52,.61,.74),.75*k-.31*beat(.78,1.07,1.13,1.44)];
      if(t>=.89 && !p.fs.scuffed){p.fs.scuffed=true;stage.dust(p.W(q.footR),7,{kind:"dirt",a:.26,size:.82,speed:2,up:1,life:.48});}
    } else if(i===7 && routine===2) {
      const bend=beat(.65,1.28,1.43,2.05), grip=beat(1.28,1.45,2.56,2.67);
      q.pelvis[1]-=1.4*bend; q.lean+=1.03*bend; q.nod=.32*bend;
      q.gHand=V.lerp(q.gHand,[1.34,1.88,.72],bend);
      q.tHand=V.lerp(V.lerp(q.tHand,[-.6,3.5+.12*Math.sin(t*17),.88],grip),p.local([-1.6,1.02,-62.2]),bend);
      q.bag=t>=1.29 && t<3.08;
      if(t>=2.29 && !p.fs.puffed){p.fs.puffed=true;stage.dust(p.W(q.tHand),5,{kind:"chalk",a:.15,size:.7,speed:.85,up:.65,life:.45});}
    } else if((i===7 && routine===0) || i===3 || i===5) {
      const a=i===7?.24:.53+i*.27, k=beat(a,a+.42,a+.67,a+1.09);
      q.brimTouch=k; q.nod=.15*k;
      q.poleR=[-1,-.36,.42];
    }
    return q;
  }
  /* The club in the field enjoys a big out: a double play, or a ball caught at the wall. The man who did it pumps a fist (or
     shows his glove), the nearest teammate who had a hand in it comes over and they slap hands, and the rest do their own
     small thing a beat apart. Pictures only, and over before the next pitch. t: seconds since the last ball was in a glove;
     seen: since the camera found him, or the same when it is already there. Returns how much of him it has. */
  const STAY = 8;
  function joy(q, pl, i, t, seen, gap) {
    if (!pl.big || !(t > 0) || t > STAY + 1) return 0;
    const star = i === pl.star, u0 = star ? seen : t, wait = star ? .25 : i === 8 ? .3 : i === 7 ? .45 : .6 + .11 * i, hold = star ? 1.5 : 1.7, over = (1 - sm((t - STAY) / .6)) * (pl.metAt == null ? 1 : 1 - sm((t + pl.done - pl.metAt - .95) / .35));
    const met = (star || i === pl.pal) && gap < 7 ? sm((7 - gap) / 2.4) * over : 0, k = Math.max(met, sm((u0 - wait) / .28) * (1 - sm((u0 - wait - hold) / .5))); if (!(k > 0)) return 0;
    const u = u0 - wait, beat = .5 + .5 * Math.cos(u * 11), pump = Math.max(0, Math.sin(u * 7.2)), put = (g, h, o) => { q.gHand = V.lerp(q.gHand, g, k); q.tHand = V.lerp(q.tHand, h, k); q.nod = lerp(q.nod || 0, o?.nod || 0, k); q.lean = lerp(q.lean, o?.lean ?? .06, k * .7); };
    if (met > 0) { q.pelvis = [q.pelvis[0], lerp(q.pelvis[1], 3.16, met), q.pelvis[2]]; q.footL = V.lerp(q.footL, [.55, q.footL[1], .1], met); q.footR = V.lerp(q.footR, [-.55, q.footR[1], -.1], met); q.kneeOut = lerp(q.kneeOut || 0, .25, met); }
    if (met > 0) put([.8, 3.3, .8], [-.42, 4.2 + 1.15 * met + .12 * Math.sin(t * 9), 1.55], { nod: -.05 }); // hands up, and a slap
    else if (star && pl.big === "wall") put([1.55, 5.85, .55], [-.72, 3.5 + .5 * pump, 1.05], { nod: .06 });     // shows them the glove
    else if (star) put([.75, 3.4, .9], [-.85, 3.7 + 1.45 * pump, 1.2], { lean: .02, nod: -.08 });             // turned it: a fist, twice
    else if (i === pl.pal) return 0;                                                                          // on his way over
    else if (i === 8) put([.85, 3.3, .8], [-.62, 4.75, 1.72], { nod: -.06 });                                 // points at the man who did it
    else if (i === 7) put([.92, 4.9 + .25 * pump, .85], [-.95, 5.35 + .35 * pump, .75], { nod: -.12 });       // the pitcher, who owes somebody a dinner
    else put([.2 + .2 * beat, 3.95, 1.25], [-.22 - .36 * beat, 3.95, 1.25]);                                  // hand into the glove
    return k;
  }
  SP.fieldPlay = function (st, dt, crouch) {
    const F = this.fielders; if (!F.length || !this.fieldHome) return;
    const bb = st.bb && !st.bb.foul ? st.bb : null;
    const key = bb ? `${bb.to.x}|${bb.to.y}|${bb.dur}` : null;
    if (!bb && this.play && st.mode === "result") this.play.free = true; // the card is up: let the throw finish behind it
    else if (key !== this.playKey) { this.playKey = key; this.play = bb ? this.planPlay(bb) : null; if (!bb && this.ab) this.battery(this.ab);
      const P0 = this.play; if (P0 && P0.out && !bb.stay) { P0.big = bb.dp ? "dp" : P0.air && P0.who >= 4 && P0.who < 7 && this.atWall?.(bb.to) ? "wall" : ""; P0.done = Math.max(P0.grab || 0, ...P0.throws.map((t) => t.arr), P0.carry ? P0.beat || 0 : 0);
        P0.star = P0.big === "dp" ? P0.cover[2] : P0.who; const near = (L) => L.filter((i) => i !== P0.star).sort((a, b) => far(this.spotOf(a), this.spotOf(P0.star)) - far(this.spotOf(b), this.spotOf(P0.star)))[0];
        P0.pal = P0.big === "dp" ? (P0.who < 4 && P0.who !== P0.star ? P0.who : near([1, 2])) : near([4, 5, 6]); if (!(P0.star >= 0 && P0.star < 7)) P0.big = ""; } }
    const pl = this.play;
    // the play runs on the ball's clock (the page's real time), not the animation's: on a slow phone the animation clock
    // falls behind, and the fielder would still be running after the ball had landed
    let T = 0, mdt = dt;
    if (pl) {
      T = pl.free ? pl.T + dt : bb && bb.dur ? (bb.playTime ?? Math.max(0, bb.u) * Math.max(0.6, bb.dur / 1000)) : this.time - pl.t0;
      if (bb && bb.dur) { mdt = clamp(T - (pl.lastT ?? 0), 0, 20); pl.lastT = T; }
      pl.T = T;
    }
    this.playDt = mdt; // the batter and runners keep the same time
    // where the ball is now, in rules feet (on the ground once it has landed)
    let ball = null;
    if (bb) { const u = bb.hr ? clamp(bb.u, 0, 1) : root.DingersBroadcast.partAt(bb, clamp(bb.u, 0, 1)); ball = [lerp(0, bb.to.x, u), lerp(0, bb.to.y, u)]; }
    else if (pl && pl.ballAt) ball = pl.ballAt;
    const reset = st.mode === "result" && !bb && (!pl || T > pl.end + .45);
    if (!reset) this.resting = false;
    else if (!this.resting) {
      this.resting = true;
      this.routine = ((this.routine ?? -1) + 1) % 3;
      if (!pl) for (const p of [this.pitcher,this.catcher]) {
        p.fs = {at:[p.pos[0],-p.pos[2]], yaw:p.yaw, ph:0, q:p.held?.q};
      }
    }
    const outAt = (b) => Object.values(this.runPlan?.plan || {}).some((r) => r.out && r.to === b) || b === 1 && !!pl?.throws.some((t) => t.to === 1) && !pl.air;
    const men = []; { // where the runners are, and which way each is going
      for (const p of [...(this.runners || []), this.batter]) {
        const r = p === this.batter ? this.bRun : p?.rs; if (!r || !r.at || r.gone || p.away || p === this.batter && !(r.d > 6)) continue;
        const was = r.seenAt || r.at, vx = r.at[0] - was[0], vy = r.at[1] - was[1], v = Math.hypot(vx, vy); r.seenAt = r.at.slice(); men.push(v > 0.05 ? [r.at[0], r.at[1], vx / v, vy / v] : [r.at[0], r.at[1], 0, 0]);
      } }
    for (let i = 0; i < (pl || reset ? 9 : 7); i++) {
      if (i === 7 && !reset && T < 0.25) continue; // he finishes his delivery first
      const p = this.actor(i), home = this.spotOf(i);
      const st0 = p.fs || (p.fs = { at: home.slice(), ph: Math.random() * 6, face: null, yaw: i === 7 ? 0 : i === 8 ? Math.PI : null, q: i === 7 ? slide(PF[PF.length-1][1], -4.3) : i === 8 ? catcherPose(null, this.menOn()) : null });
      let goal = home, pose = null, pk = 1, speed = RUN, face = null, run1 = 0;
      const base = pl ? pl.cover.indexOf(i) : -1, to = (b) => { const target=b===6?pl.cutoff:STAND[b]; face = [target[0]-st0.at[0],target[1]-st0.at[1]]; };
      if (pl && i === pl.who) {
        if (T > pl.read) { goal = pl.stand || pl.spot; speed = pl.pace; } else goal = st0.at;
        if (pl.how && T > pl.read) {
          if (pl.how !== "run" && pl.how !== "dive" ? T > pl.grab - 0.5 || far(st0.at, pl.stand) < 2 : T > pl.grab - 0.3) face = pl.look; // square to the ball, or still going the way he ran
          if (T - mdt > pl.grab) { goal = pl.how === "run" || pl.how === "dive" ? pl.through : st0.at; speed = pl.how === "dive" ? 12 : 26 * Math.exp(-(T - pl.grab) * 2.2); if (T > pl.grab + (pl.how === "dive" ? 0.3 : 0.75)) goal = st0.at;
            if (pl.out && pl.air && !pl.throws.length && T > pl.grab + (pl.how === "dive" ? 1.2 : 0.45)) { goal = [st0.at[0] - pl.bu[0] * 20, st0.at[1] - pl.bu[1] * 20]; speed = 9; face = null; } } // nobody to throw out: he jogs in with it
        }
        if (pl.hr && pl.leap && T > (pl.tc || 0) - 0.4) { // a homer: he leaps at the wall and the ball clears the glove
          const leapT = (pl.tc || 0) - 0.4, up = sm(clamp((T - leapT) / 0.4, 0, 1)), down = sm(clamp((T - (pl.tc || 0) - 0.08) / 0.34, 0, 1));
          pose = leapPose(clamp(up - down, 0, 1)); pk = sm((T - leapT) / 0.16); face = [-st0.at[0], -st0.at[1]];
          if (!pl.leapt && up > 0.2) { pl.leapt = true; this.dust(P(st0.at[0], st0.at[1], 0), 8, { a: 0.4, size: 1.4, speed: 3, up: 1.6, life: 0.6 }); }
        } else if (pl.hr && !pl.leap && T > pl.tc - 0.25 && far(st0.at, pl.spot) < 3) { // no chance: he pulls up at the wall, hands down, and watches it go
          face = [st0.at[0], st0.at[1]]; pk = sm((T - pl.tc + 0.25) / 0.4);
          pose = { pelvis: [0, 3.2, 0], hipYaw: 0, chestYaw: 0.05, lean: -0.04, tilt: 0, footL: [0.42, 0, 0.12], footR: [-0.42, 0, -0.1], fyL: 0.2, fyR: -0.25, gHand: [1, 2.55, 0.4], tHand: [-0.95, 2.45, 0.3], head: 0, nod: -0.4, kneeOut: 0.3, poleL: [0.8, -0.2, -0.9], poleR: [-0.8, -0.2, -0.9] };
        } else if (pl.carry && T > (pl.grab || 0) + 0.2) { goal = this.forceSpot(pl.carry, pl.spot).at; speed = 30; if (T > pl.beat + 0.5) goal = st0.at; } // first baseman, ball in hand, steps on the bag himself
        else if (pl.how === "dive" && T > pl.grab - 0.3) {
          if (T < pl.grab + 1.15) { const w = T - pl.grab; pose = divePose(w < 0 ? 0.5 + w / 0.6 : w < 0.16 ? 0.5 + w / 0.64 : w < 0.45 ? 0.75 : 0.75 + (w - 0.45) / 1.6); pk = Math.min(sm((w + 0.3) / 0.14), 1 - sm((w - 0.85) / 0.3)); }
          if (!pl.skid && T > pl.grab + 0.12) { pl.skid = true; const d = P(st0.at[0] + pl.look[0] * 2, st0.at[1] + pl.look[1] * 2, 0.1); this.dust(d, 16, { kind: this.surface(st0.at[0], st0.at[1]) === "grass" ? "grass" : "dirt", a: 0.35, size: 1.7, speed: 5, up: 1.6, life: 0.8 }); }
        } else if (pl.how === "run") { // one hand, without breaking stride
          run1 = Math.min(sm((T - pl.grab + 0.36) / 0.26), 1 - sm((T - pl.grab - 0.12) / 0.35));
        } else if ((pl.how === "fore" || pl.how === "back") && T > pl.grab - 0.32 && T < pl.grab + 0.28) { pose = reachPose(pl.how === "fore" ? 1 : -1, (T - pl.grab) / 0.26); pk = sm((T - pl.grab + 0.32) / 0.26);
        } else if (pl.grab != null && T > pl.grab - (pl.how ? 0.42 : 0.3) && T < pl.grab + 0.28) { pose = catchPose(pl.out && pl.air && (pl.liner ? "liner" : true), (T - pl.grab) / 0.26); pk = sm((T - pl.grab + (pl.how ? 0.42 : 0.3)) / (pl.how ? 0.34 : 0.26)); } // then it gives, in to the body
      } else if (pl && pl.hr && i >= 4 && i < 7 && T > REACT) {
        goal = [lerp(home[0],pl.spot[0],.48),lerp(home[1],pl.spot[1],.48)]; speed = RUN; } // the other outfielders turn and chase
      else if (i === 8 && base === 4 && pl.out && !pl.air && T > 0.5 && !this.menOn() && pl.throws.some((t) => t.to === 1) && !pl.throws.some((t) => t.to === 4)) { // nobody on: the catcher runs down the line outside first, in case the throw gets away
        goal = [66, 38]; speed = 21; if (T > pl.end + 0.1) goal = st0.at; }
      else if (pl && i === 7 && base < 0 && !pl.out && T > 0.7 && pl.throws.some((t) => t.to === 3 || t.to === 4)) { // the pitcher gets behind the base the throw is going to
        const b = pl.throws.find((t) => t.to === 3 || t.to === 4).to, f = pl.cutoff || pl.spot, B = BAG[b], L = far(B, f) || 1; goal = [B[0] + (B[0] - f[0]) / L * 30, B[1] + (B[1] - f[1]) / L * 30]; speed = 22; }
      else if (base > 0) { // covering a bag
        if (T > REACT + 0.08) { goal = base===6 ? pl.cutoff : STAND[base]; speed = pl.runs[base];
          if (forceAt(pl, base)) goal = this.forceSpot(base, pl.feed[base]).at; // the out is made here
          else if (base < 5) { // somebody is coming through or stopping here: the bag and the lane to it are his, so wait a stride inside
            const mine = pl.throws.some((t) => t.to === base) && pl.out, by = pl.visits || [];
            if (!mine && (by[base] || base === 1 && pl.air)) goal = [BAG[base][0] + OPEN[base][0] * 4.2, BAG[base][1] + OPEN[base][1] * 4.2];
            else if (mine && base === 1) goal = [BAG[1][0] - 2.8, BAG[1][1] - 0.2];
            else if (mine && base === 2) goal = [-2.3, BAG[2][1] - 1.3]; // a tag or the pivot at second or third: on the far side of the bag from the runner sliding in
            else if (mine && base === 3) goal = [BAG[3][0] + 1.3, BAG[3][1] - 2.3];
          }
          const held = base > 1 && base < 4 && (this.runners || [])[base - 1]; // a runner is staying on this bag: give him the bag and stand beside him, not in his lap
          if (held?.rs && !held.rs.gone && held.rs.d < 6 && (pl.air && !outAt(base) || !pl.throws.some((t) => t.to === base))) goal = [BAG[base][0] + (goal[0] - BAG[base][0]) * .8 - (goal[1] - BAG[base][1]) * 1.1, BAG[base][1] + (goal[1] - BAG[base][1]) * .8 + (goal[0] - BAG[base][0]) * 1.1]; } else goal = st0.at;
      } else if(pl?.backup?.who===i && T>REACT){
        goal=pl.backup.at;
      } else if (pl?.hr && (i < 4 || i === 7) && T > 1.3) goal = st0.at; // over the wall: there is nothing to back up
      else if (pl && ball && T > REACT + 0.15 && i < 7) { // back up the play a few steps
        const d = [ball[0] - home[0], ball[1] - home[1]], L = Math.hypot(d[0], d[1]), step = Math.min(L * 0.15, 18);
        goal = L > 1 ? [home[0] + (d[0] / L) * step, home[1] + (d[1] / L) * step] : home; speed = 12;
      } else if (pl) goal = i < 7 ? st0.at : home;
      else speed = 14; // jog back between pitches
      if (pl) for (const t of pl.throws) {
        if (t.to === base && T > t.rel - 0.1) { // the throw is coming to him
          const src = this.actor(t.from).fs; if (src && T < t.arr + 0.25) face = [src.at[0] - st0.at[0], src.at[1] - st0.at[1]];
          const near = far(goal, st0.at) < 1.2; // he gets to the bag first, then stretches: no gliding along in a split
          if (T > t.arr - 0.42 && T < t.arr + 0.3 && near) { pose = t.to === 1 && pl.out ? STRETCH : RECV; pk = sm((T - t.arr + 0.42) / 0.28); }
        }
        // ball in hand: both hands together at the chest while the feet turn toward the target
        if (t.from === i && !pose && T > t.rel - 0.75 && T <= t.rel - 0.34 && T > (i === pl.who ? pl.grab + 0.2 : 0) && !(base > 0 && pl.throws.some((q) => q.to === base && T < q.arr + 0.1))) { to(t.to); pose = GATHER; pk = sm((T - t.rel + 0.75) / 0.2); }
        if (t.from === i && T > t.rel - 0.34 && T < t.rel + 0.4) { to(t.to); pose = throwPose(clamp((T - t.rel + 0.28) / 0.5, 0, 1), i >= 4 && i <= 6 ? "outfield" : base === 2 && t.to === 1 ? "double" : "infield"); pk = 1; if (i === pl.who && far(st0.at, pl.spot) < 2) goal = st0.at; }
      }
      // Once the throws are complete break coverage and reset the defense.
      if (reset) {
        goal=i===7?[0,60.5]:home;
        speed=Math.min(13,4+far(goal,st0.at)*.6); pose=null; run1=0;
        const late=base===1 && this.bRun; // the batter is still running it out: stay put until he is past the bag
        if(late && this.batter.away!==true && (late.d<88 || late.d>90.1 && !(late.exit>6))) goal=st0.at;
        const distance=far(goal,st0.at);
        face=distance>.4 ? [goal[0]-st0.at[0],goal[1]-st0.at[1]] :
          i===8 ? [0,60] : [-goal[0],-goal[1]];
        if(distance<.1 && st0.restAt==null) st0.restAt=this.time;
      } else st0.restAt=null;
      // a big out: the man who made it takes his time going back, and a teammate comes by
      const party = reset && pl?.big && !st.reducedMotion && !(st.outs >= 3) && T - pl.done < STAY && !(pl.metAt != null && T - pl.metAt > 1.2) ? T - pl.done : -1, other = party >= 0 && (i === pl.star || i === pl.pal) ? this.actor(i === pl.star ? pl.pal : pl.star)?.fs : null;
      const gap = other ? far(st0.at, other.at) : 99;
      if (other) {
        if (gap < 4) pl.metAt ??= T;
        if (i === pl.star) { goal = pl.big === "dp" ? [-5, 117] : gap < 14 ? st0.at : goal; speed = pl.big === "dp" ? 9 : 6.5; face = gap < 9 ? [other.at[0] - st0.at[0], other.at[1] - st0.at[1]] : far(goal, st0.at) > .4 && pl.big !== "dp" ? [goal[0] - st0.at[0], goal[1] - st0.at[1]] : [-st0.at[0], -st0.at[1]]; }
        else { const d = gap || 1; goal = gap > 3.6 ? [other.at[0] + (st0.at[0] - other.at[0]) / d * 3.3, other.at[1] + (st0.at[1] - other.at[1]) / d * 3.3] : st0.at; speed = Math.min(pl.big === "dp" ? 13 : 23, 3 + gap * 1.4); face = [other.at[0] - st0.at[0], other.at[1] - st0.at[1]]; }
        st0.restAt = null;
      }
      const elapsed=st0.restAt==null ? -1 : this.time-st0.restAt;
      const routine=st.reducedMotion || st.outs>=3 ? -1 : this.routine;
      if(reset && i===7 && routine===2 && elapsed>=0) {
        const angle=(-2.39+(p.mirror?-.29:.29))*sm(elapsed/.56)*(1-sm((elapsed-3.1)/.7));
        face=[Math.sin(angle),-Math.cos(angle)];
      }
      // move toward the goal
      const dx = goal[0] - st0.at[0], dy = goal[1] - st0.at[1], L = Math.hypot(dx, dy);
      // nobody goes from standing to a sprint in one frame: a fifth of a second of push-off, and the ground lost is made up on the way
      const left = i === pl?.who && pl.grab != null && T > pl.read ? pl.grab - (pl.early || 0.04) - T : 0; // the man on the ball reads it off the bat and runs at the pace that gets him there
      let stepL = Math.min(L, speed * mdt);
      if (pl && L > 0.4) {
        st0.go = (st0.go || 0) + mdt; const push = 0.2 + 0.8 * sm(st0.go / 0.2), full = stepL;
        stepL = full * push; st0.owed = (st0.owed || 0) + full - stepL;
        if (left > 0) { stepL = Math.min(L, Math.max(pl.out ? 0 : full, Math.min(FLAT_OUT, L / left) * mdt) * push); st0.owed = 0; }
        else if (push === 1 && st0.owed > 0) { const back = Math.min(st0.owed, full * 0.35, L - stepL); stepL += back; st0.owed -= back; }
      } else { st0.go = 0; st0.owed = 0; }
      if (L > 1e-3) { st0.at[0] += (dx / L) * stepL; st0.at[1] += (dy / L) * stepL; }
      if ((pl || reset) && !(base > 0 && outAt(base) && !reset) && !(i === pl?.who && !(T > pl.grab + 0.3))) for (const m of men) { // nobody runs or stands inside a runner: unless he is making the tag, he goes round
        const on = clamp((st0.at[0] - m[0]) * m[2] + (st0.at[1] - m[1]) * m[3], 0, 9); // a man running needs the ground just ahead of him too
        const x = st0.at[0] - m[0] - m[2] * on, y = st0.at[1] - m[1] - m[3] * on, d = Math.hypot(x, y); if (d >= CLEAR) continue;
        const s = m[2] ? (x * m[3] - y * m[2] >= 0 ? 1 : -1) : 0, ux = s ? s * m[3] : d > 0.05 ? x / d : 1, uy = s ? -s * m[2] : d > 0.05 ? y / d : 0; // off to the side of a man running, straight back from one standing
        const go = Math.min(CLEAR - d, 24 * Math.max(mdt, 0)); st0.at[0] += ux * go; st0.at[1] += uy * go;
      }
      const clock = pl ? (pl.air ? 1.8 : 1.18) : 1, moving = L > 0.4 && stepL > 0, vk = moving ? clamp(stepL / Math.max(mdt, 1e-3) / (RUN * clock), 0.35, 1) : 0;
      st0.vk = lerp(st0.vk || 0, vk, 1 - Math.exp(-dt * 10));
      if (moving && !pose) st0.ph = advanceGait(st0.ph, stepL, Math.min(1, st0.vk * 1.15)); // feet keep pace with the ground (no sliding)
      // which way he faces: where he runs, else the ball, else the plate
      if (!face) face = moving ? [dx, dy] : ball ? [ball[0] - st0.at[0], ball[1] - st0.at[1]] : [-st0.at[0], -st0.at[1]];
      const mound = 0.83 * clamp(1.5 - far(st0.at, [0, 60.5]) / 9, 0, 1), w = P(st0.at[0], st0.at[1], i === 7 ? mound : 0), fw = P(face[0], face[1], 0);
      const want = Math.atan2(fw[0], fw[2]), cur = st0.yaw == null ? want : st0.yaw;
      let dyaw = want - cur; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
      st0.yaw = cur + clamp(dyaw * (1 - Math.exp(-dt * (pose ? 16 : 9))), -11 * dt, 11 * dt); // a body can only spin so fast
      p.place(w, st0.yaw, p.mirror);
      const stand = readyPose(this.time + i * 1.3, pl ? 0 : crouch);
      if(!pl&&!st.reducedMotion&&!pose){
        const loose=1-clamp(crouch||0,0,1), phase=this.time*(.83+i*.047)+i*2.36;
        const rock=.082*Math.sin(phase)*loose, scan=Math.pow(Math.max(0,Math.cos(phase*.54)),8)*loose;
        stand.pelvis[0]+=rock;
        stand.chestYaw+=rock*.43;
        stand.head+=scan*(i%2?.26:-.26)-rock*.25;
        stand.gHand[1]+=.075*Math.sin(phase*1.71)*loose;
        stand.tHand[0]-=scan*.16;
      }
      let q = st0.vk > 0.05 ? lerpPose(stand, runPose(st0.ph, Math.min(1, st0.vk * 1.15), 0, pl ? 0.8 * (1 - sm(st0.go / 0.55)) : 0), clamp(st0.vk * 3, 0, 1)) : stand;
      if (pose) {
        q = lerpPose(q, pose, pk);
        if (pose.gHand[1] < 1.5 && pk < 1) { const out = 0.75 * Math.sin(Math.PI * pk); q.gHand = V.add(q.gHand, [0, 0.3 * out, out]); q.tHand = V.add(q.tHand, [0, 0.3 * out, out]); } // down for a grounder the hands go out round the knees, not through them
      }
      if (run1 > 0) { const c = Math.cos(st0.yaw), s = Math.sin(st0.yaw), bx = -pl.bu[0], bz = pl.bu[1], back = (bx * c - bz * s) * (p.mirror ? -1 : 1); // which shoulder the ball comes over
        q = lerpPose(q, Object.assign({}, q, { gHand: pl.liner ? [0.5, 3.3, 2] : [0.5 + 0.35 * back, 6.05, 1.2], head: clamp(back, -1, 1) * 0.75, nod: pl.liner ? 0 : -0.35, lean: q.lean * 0.7 }), run1); }
      if (pl?.hr && !reset && !pose && st0.vk < .3 && (i < 4 || i > 6)) { // a homer: nobody in the infield has a play, and it shows
        const gone = pl.tc || 2, know = i === 7 ? .85 : .7 + .13 * i, k = sm((T - know) / .5) * (1 - clamp(st0.vk * 3, 0, 1));
        if (k > 0) q = lerpPose(q, root.DingersMotion.gaveItUp(i === 7 ? "arm" : i === 8 ? "catcher" : "field", T, gone, i === 7 ? Math.abs((bb?.to.x | 0) + (bb?.to.y | 0)) % 4 : i % 3), k);
      }
      if(pl && !reset) fieldAction(q,pl,i,T,base,st0);
      const rest=reset && elapsed>=0 ? settle(this,p,i,st.reducedMotion?9:elapsed,st.reducedMotion?0:st.outs,routine) : null;
      if (rest) q=rest;
      const glad = pl?.big && !st.reducedMotion && !pose ? joy(q, pl, i, T - pl.done, this.shotState?.name === "glove" ? this.time - this.shotState.t0 : pl.big === "wall" ? -1 : T - pl.done, gap) : 0;
      if ((pl || reset) && st0.q && mdt<.3) {
        const target = q;
        q = lerpPose(st0.q, target, 1 - Math.exp(-dt * (reset ? 10 : 26)));
        if (moving && !pose) { // running feet are planted on the ground, so they follow exactly, easing out of the stance they started from
          if (!st0.stride) { st0.off = [V.sub(st0.q.footL, target.footL), V.sub(st0.q.footR, target.footR)]; st0.offK = 1; }
          st0.offK *= Math.exp(-dt * 13);
          q.footL = V.add(target.footL, V.mul(st0.off[0], st0.offK));
          q.footR = V.add(target.footR, V.mul(st0.off[1], st0.offK));
        }
        st0.stride = moving && !pose;
      } // no jump from one action to the next
      st0.q = q;
      if (forceAt(pl, base)) { // the foot goes down on the bag before the ball gets there and stays until it is in the glove
        const c = pl.throws.find((t) => t.to === base), when = c ? c.arr : pl.beat, k = sm((T - when + 0.36) / 0.2) * (1 - sm((T - when - (c && pl.throws.some((t) => t.from === i && t.rel > when) ? 0.14 : 0.42)) / 0.22));
        if (k > 0) { const f = this.forceSpot(base, pl.feed[base]).foot; q = plantFoot(p, q, f, base, k * clamp((3.6 - far(st0.at, f)) / 0.8, 0, 1)); st0.onBag = { b: base, foot: f, k }; }
      }
      q.brimTouch=(rest?.brimTouch || 0)*(1-glad);
      q.count=glad>.2 ? 0 : rest?.count || 0;
      if(reset) q.kneel=0;
      p.pose(q);
      if(i===7 && rest?.bag && this.moveRosin) {
        const hand=p.handsW.R;
        if(elapsed<2.56) st0.drop=hand;
        const u=clamp((elapsed-2.56)/.52,0,1);
        const pos=V.lerp(st0.drop||hand,[-1.6,.83,-62.2],u*u);
        this.moveRosin(pos);
      }
    }
  };
  // the streak behind a ball in a fielder's hands: it follows a throw, and fades away while he holds it
  SP.trace = function (at, inHand) {
    const t = this.tracer, l = t[t.length - 1];
    if (inHand) t.splice(0, 9); // glove to hand is no throw: nothing to streak
    else if (!l || V.len(V.sub(l, at)) > 0.6) { t.push(at); if (t.length > 40) t.splice(0, 3); } else t.splice(0, 4);
  };
  // where the ball is once a fielder has it: in his glove, in his throwing hand, in the air, in the next man's glove
  SP.heldBall = function (pl) {
    const T = pl.T; if (pl.grab == null || T < pl.grab) return null;
    const pocket=i=>this.actor(i).gloveW || this.actor(i).handsW.L;
    let at = pocket(pl.who);
    for (const t of pl.throws) {
      const from = this.actor(t.from).handsW, rec = pocket(pl.cover[t.to]);
      if (T < t.rel) { if (T > t.rel - .44) at=V.lerp(at,from.R,sm((T-t.rel+.44)/.12)); break; }
      if (!t.hand) t.hand = from.R.slice(); // it leaves from his hand
      if (T < t.arr) { const r = (T - t.rel) / (t.arr - t.rel); at = V.add(V.lerp(t.hand, rec, r), [0, 4 * r * (1 - r) * t.lob, 0]); break; }
      at = rec;
    }
    pl.ballAt = [at[0], -at[2]];
    return at;
  };
  // who goes after the ball, who covers each bag, and when every catch and throw happens
  SP.planPlay = function (bb) {
    const T = Math.max(0.6, (bb.dur || 1500) / 1000), land = [bb.to.x, bb.to.y], air = !bb.ground, out = !!bb.out && !bb.hr;
    const Ll = Math.hypot(land[0], land[1]) || 1, along = (d) => [(land[0] / Ll) * d, (land[1] / Ll) * d];
    // a hit keeps rolling: a grounder goes through to the outfield, a drive off the wall comes back off it
    const wall = this.park && S.parks ? S.parks.simWall(this.park, Math.atan2(land[0], land[1]) / D2R) : 1e9;
    const BC = root.DingersBroadcast, inv = (k) => (bb.ground ? BC.timeAt(bb, k) : k);
    // a hit is run down where a fielder can really get to it: the first spot along its path that one of them reaches as soon as it does
    let path = null, stop = bb.hr ? Ll * 0.95 : Ll, rollT = 0.45, cut = -1;
    if (!out && !bb.hr) {
      path = BC.runOn(bb, wall); while (path.length < 300) path.push(path[path.length - 1]); const v = RUN * (air ? 1.8 : 1.18), by = { "2B": 0.6, "3B": 1.3 }[bb.bk] || 0; // extra bases: it gets past them first, to the gap or the fence
      for (let n = 8; n < path.length && cut < 0; n++) { if (path[n][1] > 3.4) continue; let near = 1e9;
        for (let i = air && Ll >= 200 ? 4 : 0; i < 7; i++) { const d = far(along(path[n][0]), this.spotOf(i)) / v + REACT + 0.12 + by + (!air && i < 4 ? 1.3 : 0); // an infielder it got by, or who was beaten to it, only comes back for one that dies on the grass
          if (d <= T + n / 60 && d < near) { near = d; cut = i; } }
        if (cut >= 0) { stop = path[n][0]; rollT = n / 60; } }
      if (cut < 0) { stop = path[path.length - 1][0]; rollT = (path.length - 1) / 60; }
    }
    const rest = along(stop);
    let who = 0, best = 1e9, spot = land, tc = T, cu = 1;
    for (let i = 0; i < 9; i++) {
      const h = this.spotOf(i);
      if (cut >= 0 && i !== cut) continue;
      if (i > 6 && (!out || Ll > (i === 7 && !air ? 100 : 75))) continue; // the pitcher and catcher only take the short ones
      if (!out && !air && i < 4 && i !== cut) continue; // it is through the infield
      let s = out ? land : air ? land : rest, t = T, u = 1;
      const needAt = (q) => far(q, h) / (RUN * (air ? 1.8 : 1.18)) + REACT;
      if (out && !air) { // grounders: cut it off where its path passes closest, or sooner if he can get there in time
        u = clamp((h[0] * land[0] + h[1] * land[1]) / (Ll * Ll), 0.15, 1);
        for (let v = 0.15; v <= 1.001; v += 0.05) if (needAt([land[0] * v, land[1] * v]) <= T * inv(v) - 0.08) { u = Math.max(v, Math.min(u, 1)); break; }
        if (i === 7 && Ll > 75) { // the pitcher is still finishing his delivery: only a roller that comes right by him
          u = 0; for (let v = 0.3; v <= 1.001; v += 0.05) if (far([land[0] * v, land[1] * v], h) <= (T * inv(v) - 0.4) * 38) { u = Math.min(v, 1); break; }
          if (!u) continue;
        }
        s = [land[0] * u, land[1] * u]; t = T * inv(u); // when the ball is there (broadcast.js)
      }
      const score = needAt(s) - t + far(s, h) * 0.002 + (i === 8 ? 0.15 : 0);
      if (score < best) { best = score; who = i; spot = s; tc = t; cu = inv(u); }
    }
    const h = this.spotOf(who), fast = RUN * (air ? 1.8 : 1.18); // the flight is shown faster than real hang time, so the fielders run on the same quickened clock
    if (!out) spot = rest;
    const dist = far(spot, h);
    // an out is always made: if it's a long run he goes all out (a full sprint) and still gets there first.
    // On a hit the ball gets there before him: he picks it up once it has rolled out
    const pace = out ? clamp(dist / Math.max(0.3, tc - REACT - 0.15), 6, fast * 2.5) : clamp(dist / Math.max(0.3, T + rollT - REACT), 4, fast);
    const grab = bb.hr ? null : out ? tc : Math.max(T + rollT, REACT + dist / pace) + 0.05;
    const runs = this.planRuns(bb), pl = { t0: this.time, T: 0, read: out && dist / Math.max(0.3, tc - REACT) > 45 ? (who === 7 ? 0.08 : 0) : REACT, who, // a long run starts at the crack of the bat
      spot, pace, grab, out, air, liner: air && out && bb.h < 13, cu: out && !air ? cu : 1, stop: rest, rollT, path, force: runs.force, cover: [], runs: [], throws: [], carry: 0, beat: 0, key: `${bb.to.x}|${bb.to.y}|${bb.dur}` };
    if (bb.hr) { // the nearest outfielder sprints to this park's wall and leaps; the ball is timed to clear his glove
      const ang = Math.atan2(land[0], land[1]), deg = clamp(ang / D2R, -45, 45);
      const wR = this.park && S.parks ? S.parks.simWall(this.park, deg) : S.wall(deg);
      const uW = bb.uW ?? clamp(wR / Ll, 0.55, 1), spotW = [Math.sin(ang) * (wR - 7), Math.cos(ang) * (wR - 7)];
      let whoW = 4, bestW = 1e9;
      [4, 5, 6].forEach((i) => { const h0 = this.spotOf(i), d = Math.hypot(spotW[0] - h0[0], spotW[1] - h0[1]); if (d < bestW) { bestW = d; whoW = i; } });
      const h0 = this.spotOf(whoW), distW = Math.hypot(spotW[0] - h0[0], spotW[1] - h0[1]), tc = T * uW;
      return Object.assign(pl, { who: whoW, spot: spotW, pace: clamp(distW / Math.max(0.28, tc - REACT - 0.35), 10, RUN * 2.6), tc, end: T, hr: true, uW, leapt: false,
        leap: (this.park && S.parks ? S.parks.height(this.park, deg) : 10) < 16 && root.DingersBroadcast.homerHeight(bb, uW) < (this.park && S.parks ? S.parks.height(this.park, deg) : 10) + 15, // only at one he has a chance at; the rest he turns and watches
        air: true, out: false, grab: null });
    }
    // how he plays it: what the ball leaves him time for, and which side of him it is on
    { const go = dist > 1 ? [(spot[0] - h[0]) / dist, (spot[1] - h[1]) / dist] : [0, -1], bu = [land[0] / Ll, land[1] / Ll], m = this.fielders && this.actor(who)?.mirror ? -1 : 1;
      const lat = ((spot[0] - h[0]) * bu[1] - (spot[1] - h[1]) * bu[0]) * m, need = dist / Math.max(0.3, tc - REACT - 0.15);
      let look = [-bu[0], -bu[1]], reach = [0, 1.1], how = pl.liner ? "liner" : "fly";
      if (!out) { how = "pick"; look = dist > 6 ? go : look; reach = [0, 1.6]; }
      else if (air) {
        const luck = Math.abs(Math.sin(land[0] * 7.13 + land[1] * 3.71) * 999) % 1; // the same ball is always played the same way
        if (dist > 14 && need > (pl.liner ? fast * 0.95 : 58)) { how = need > fast * 1.3 && bb.h < 60 && who < 7 && luck < (who>=4 && !pl.liner ? .46 : .3) ? "dive" : "run"; look = go; reach = [0, how === "dive" ? 3.6 : 1.2]; }
      } else if (who < 7 && Math.abs(lat) > 9 && need > fast * 0.55) {
        how = lat > 0 ? "fore" : "back"; look = V.norm([go[0] * 0.5 - bu[0] * 0.5, go[1] * 0.5 - bu[1] * 0.5, 0]).slice(0, 2); reach = [how === "fore" ? 1.5 : -1.3, 1.8];
      } else { how = "square"; reach = [0, 1.6]; }
      const left = [-look[1] * m, look[0] * m], put = (r) => [0, 1].map((k) => spot[k] - left[k] * r[0] - look[k] * r[1]);
      pl.how = how; pl.look = look; pl.bu = bu; pl.stand = put(reach);
      const past = how === "dive" ? 3 : clamp(need * 0.22, 3, 11); pl.through = [0, 1].map((k) => pl.stand[k] + go[k] * past);
      const rim = Math.hypot(pl.through[0], pl.through[1]); if (rim > wall - 5) pl.through = pl.stand;
      if (out && (how === "fly" || how === "liner" || how === "square")) pl.early = clamp(tc - REACT - dist / (fast * 0.85), how === "fly" ? 0.26 : 0.04, 0.6); // time to spare: he gets there first and waits on it
    }
    // which bags the ball goes to
    let bags = [];
    if (out && !air) bags = bb.at && !bb.over ? bb.at.slice() : runs.force ? [4] : bb.dp ? [2, 1] : [1];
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
    let from = who, at = spot, t = grab + (pl.how === "dive" ? 1.55 : 0.55); // off the ground first
    // A deep drive goes through the free infielder. Leave the three
    // covering defenders in place, and send the near outfielder behind him.
    if(!out && !bb.walkoff && Ll>(bags[0]===4?235:265) && who>=4 && who<=6){
      const free=men.find(i=>i<4 && !pl.cover.includes(i));
      if(free!=null){
        const target=STAND[bags[0]], start=this.spotOf(free);
        pl.cutoff=spot.map((x,k)=>lerp(start[k],lerp(x,target[k],.38),.64));
        pl.cover[6]=free; pl.runs[6]=COVER;
        const relayDist=far(spot,pl.cutoff);
        const fly=clamp(relayDist/ARM,.35,1.65);
        const arr=Math.max(t+fly,.42+far(start,pl.cutoff)/COVER);
        pl.throws.push({from:who,to:6,rel:arr-fly,arr,lob:relayDist*.026});
        from=free; at=pl.cutoff; t=arr+PIVOT;
      }
      const near=[4,5,6].filter(i=>i!==who).sort((a,b)=>far(this.spotOf(a),spot)-far(this.spotOf(b),spot))[0];
      pl.backup={who:near,at:spot.map((x,k)=>lerp(x,this.spotOf(near)[k],.2))};
    }
    const there = (b) => REACT + 0.1 + far(this.spotOf(pl.cover[b]), STAND[b]) / COVER;
    const hold = !out ? T + 1.5 : runs.tag && bags.length && Object.keys(runs.plan).some((b) => runs.plan[b].to > +b) ? T + 90 / runs.speed + 0.15 : 0;
    bags.forEach((b) => {
      const d = far(at, STAND[b]), fly = clamp(d / ARM, 0.28, 1.7), arr = Math.max(t + fly, there(b) + 0.06, hold);
      pl.throws.push({ from, to: b, rel: arr - fly, arr, lob: clamp(d * 0.035, 0.4, 9) });
      from = pl.cover[b]; at = STAND[b]; t = arr + PIVOT;
    });
    pl.feed = [null, null, null, null, null]; // where the ball comes from to each bag
    pl.throws.forEach((t) => { const k = pl.cover.indexOf(t.from); pl.feed[t.to] = t.from === who ? spot : k > 0 && k < 5 ? STAND[k] : this.spotOf(t.from); });
    if (pl.carry) pl.feed[pl.carry] = spot;
    const last = pl.throws[pl.throws.length - 1];
    if (out && !air) pl.beat = pl.carry ? grab + 0.2 + far(spot, STAND[1]) / 30 : last.to === 1 ? last.arr : 0;
    for (let b = 1; b < 5; b++) if (pl.cover[b] >= 0) {
      const c = pl.throws.find((q) => q.to === b), by = c ? c.arr : T + 1.1;
      pl.runs[b] = clamp(far(this.spotOf(pl.cover[b]), STAND[b]) / Math.max(0.2, by - 0.32 - REACT - 0.08), 14, COVER * 1.1);
    }
    // the bags a runner who is safe stops at or runs through on this play (not one he is only standing on)
    pl.visits=[1,2,3,4].map(b=>Object.entries(runs.plan).some(([from,r])=>+from<b && r.to>=b && !(r.out && r.to===b)) || !!bb.reach && !bb.hr && Number(bb.bk?.[0]||1)>=b);
    pl.visits.unshift(false);
    pl.end = Math.max(last ? last.arr : grab, pl.beat);
    if(bb.walkoff && !out){
      pl.throws=[];
      pl.end=grab;
    }
    // The last infielder tosses it back only when the pitcher is free.
    if(bb.returnBall && !bb.walkoff && last && !pl.cover.includes(7) && who!==7){
      const rel=Math.max(pl.end, root.DingersRunning.lastRun(bb)?.time||0, .32+90*Number(bb.bk[0])/25+.35)+.48;
      pl.cover[5]=7; pl.runs[5]=12;
      pl.throws.push({from:pl.cover[last.to],to:5,rel,arr:rel+.83,lob:4.5});
      pl.end=rel+.83;
    }
    return pl;
  };

  root.DingersFielding=SP;
})(self);
