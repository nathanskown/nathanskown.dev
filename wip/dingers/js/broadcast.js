// Common clock for all nine defenders, the ball and every runner. Only
// shorten time across a camera cut, never during the pitch or the swing.
(function(root) {
  "use strict";
  const bases = {"1B":1, "2B":2, "3B":3, HR:4};
  function plan(bb, play, short) {
    const land = bb.dur/1000;
    const base = bases[bb.bk] || 0;
    const tag = bb.out && !bb.ground && bb.runs > 0;
    const scorer=root.DingersRunning?.lastRun(bb);
    const score = tag ? land + 90/26 : scorer?.time || 0;
    const speed = bb.hr ? 20 : 25;
    const arrival = base ? .32 + 90*base/speed : 0;
    const watch = bb.hr ? (short ? .5 : 1.15) : 0; // stay with a homer while it comes down in the seats and bounces
    const cut = base ? Math.max(0, arrival - land - watch - (short ? .85 : 1.55)) : 0;
    const finish = Math.max(play.end, score, arrival + (base && !bb.hr ? .36 : 0));
    const relay = play.throws.find(t => t.to===5);
    return {base, land, watch, score, arrival, cut, tag, relay, scorer, throws:play.throws,
      duration: Math.ceil(1000*(finish-cut+(short ? .16 : .46)))};
  }
  function frame(plan, elapsed) {
    const landed = elapsed >= plan.land + (plan.watch||0);
    const time = elapsed + (landed ? plan.cut : 0);
    let shot = null;
    if (plan.base === 4) { if (landed) shot = {name:"follow",base:0}; } // a homer: up with the ball, where it lands, the trot. Nothing else
    else if (plan.relay && time >= plan.relay.rel-.16) shot = {name:"relay"};
    else if (plan.base && plan.scorer && plan.score>plan.arrival+.7 &&
             time>=plan.score-1.35 && time<plan.score+.28)
      shot={name:"tag",base:plan.scorer.base};
    else if (plan.base && landed) shot = {name:"follow",base:plan.base};
    else if (plan.tag && elapsed >= plan.land+.22) shot = {name:"tag"};
    else if (!plan.base) {
      const play = plan.throws.find(t => time>=t.arr-.54 && time<t.arr+.38);
      if (play) shot={name:"bag",base:play.to};
    }
    return {time, shot};
  }
  // The rules already awarded the homer. Constrain its visual arc to
  // clear the actual fence, including a near-vertical short porch.
  function arc(bb) {
    const crossing=bb.uW || 1;
    const over=Math.hypot(bb.to.x||0,bb.to.y||0)*(1-crossing); // feet past the fence: a deep one is still high when it leaves
    const top=Math.max(16,bb.to.z-3)+Math.min(42,over*.7);
    const apex=Math.max(top+14,Math.min(118,bb.h || 48));
    return {crossing,top,apex,peak:.52*crossing};
  }
  function homerHeight(bb,u) {
    const {crossing,top,apex,peak}=arc(bb);
    if(u<=peak) return apex-(apex-bb.from.z)*(1-u/peak)**2;
    return Math.max(u<=crossing ? 0 : 1,apex-(apex-top)*((u-peak)/(crossing-peak))**2);
  }
  // Where it goes after the fence, in world points: the same arc carries on until it meets something (hit(a, b) finds the
  // first surface between two points), then it bounces, each time with less in it, until it settles. Only for show.
  function homerPath(bb,hit) {
    const {crossing,top,apex,peak}=arc(bb), T=Math.max(1.2,Math.min(2.6,(bb.dur||2000)/1000)), dt=1/120;
    const g=2*(apex-top)/((crossing-peak)*T)**2, out=[bb.to.x-bb.from.x,bb.to.y-bb.from.y];
    let seed=Math.abs(Math.sin(bb.to.x*12.9898+bb.to.y*78.233)*43758.5453)%1;
    const rnd=()=>(seed=(seed*9301.17+.4921)%1);
    let t=crossing*T, p=[bb.from.x+out[0]*crossing,top,-(bb.from.y+out[1]*crossing)];
    let v=[out[0]/T,-g*(crossing-peak)*T,-out[1]/T], G=g, rest=null;
    const t0=t, pts=[p], hits=[];
    while(t<t0+5 && !rest) {
      const w=[v[0],v[1]-G*dt,v[2]];
      let q=p.map((x,i)=>x+(v[i]+w[i])/2*dt); v=w; t+=dt;
      const s=hit(p,q);
      if(s) {
        const n=s.n, into=v[0]*n[0]+v[1]*n[1]+v[2]*n[2], soft=s.kind==="seats", wet=s.kind==="water";
        q=p.map((x,i)=>x+(q[i]-x)*s.t+n[i]*.16);
        hits.push({t,p:q,n,kind:s.kind,speed:Math.abs(into)});
        // the flight is shown quicker than life; off the first thing it hits it is a baseball at its own speed again
        const first=hits.length===1, keep=soft ? .3 : .55, up=soft ? .42 : .5;
        const slide=v.map((x,i)=>x-into*n[i]), run=Math.hypot(...slide), cap=first ? Math.min(1,24/Math.max(1,run*keep)) : 1;
        const back=Math.min(first ? 26 : 99,-into*up);
        v=slide.map((x,i)=>x*keep*cap+n[i]*back);
        if(first) { v[0]+=(rnd()-.5)*9; v[2]+=(rnd()-.5)*9; G=42; }
        if(wet) q=[q[0],-1.6,q[2]];
        if(wet || hits.length>(soft ? 3 : 7) || (n[1]>.5 && back<2.2)) rest=q;
      }
      pts.push(p=q);
    }
    return {T,t0,dt,pts,hits,rest:rest||p,end:t,land:hits[0]?.t ?? t};
  }
  function homerAt(path,t) {
    const k=Math.max(0,(t-path.t0)/path.dt), i=Math.floor(k), a=path.pts[Math.min(i,path.pts.length-1)], b=path.pts[Math.min(i+1,path.pts.length-1)];
    return a.map((x,j)=>x+(b[j]-x)*(k-i));
  }
  const api = {plan, frame, homerHeight, homerPath, homerAt};
  if(typeof module!=="undefined") module.exports=api;
  root.DingersBroadcast=api;
})(typeof self==="undefined" ? globalThis : self);
