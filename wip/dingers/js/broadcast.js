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
    // A hit is read before the lens leaves it: the ball is seen down and through, then the runner. The moment comes out of the
    // run-up that follows, so nothing takes longer.
    const hold = base && !bb.hr && !short ? (bb.ground ? .28 : .36) : 0;
    const cut = base ? Math.max(0, arrival - land - watch - (short ? .85 : 1.55)) : 0;
    // The toss back to the mound is the story only when it is your pitcher on it. After your own hit the picture stays with the
    // hitter, and after a routine fly with the glove that caught it: both throws finish behind the card.
    const back = play.throws.find(t => t.to===5), relay = bb.sad ? back : undefined;
    const routine = !!bb.out && !bb.ground && !tag && !(bb.ra || []).some((on,i) => on && !bb.rb?.[i]);
    const live = play.throws.filter(t => t.to!==5), last = live.length ? live[live.length-1].arr : 0;
    const end = routine && live.length ? Math.min(play.end, land+1) : back && !relay ? Math.max(last, arrival+1.05) : play.end;
    const finish = Math.max(end, score, arrival + (base && !bb.hr ? .36 : 0));
    return {base, land, watch, hold, score, arrival, cut, tag, routine, relay, scorer, throws:play.throws,
      duration: Math.ceil(1000*(finish-cut+(short ? .16 : .46)))};
  }
  function frame(plan, elapsed) {
    const landed = elapsed >= plan.land + (plan.watch||0);
    const time = elapsed + (elapsed >= plan.land + (plan.watch||0) + (plan.hold||0) ? plan.cut : 0);
    let shot = null;
    if (plan.base === 4) { if (landed) shot = {name:"follow",base:0}; } // a homer: up with the ball, where it lands, the trot. Nothing else
    else if (plan.relay && time >= plan.relay.rel-.16) shot = {name:"relay"};
    else if (plan.base && plan.scorer && plan.score>plan.arrival+.7 &&
             time>=plan.score-1.35 && time<plan.score+.28)
      shot={name:"tag",base:plan.scorer.base};
    else if (plan.base && landed) shot = {name:"follow",base:plan.base,hold:plan.hold||0};
    else if (plan.tag && elapsed >= plan.land+.22) shot = {name:"tag"};
    else if (!plan.base && !plan.routine) {
      const play = plan.throws.find(t => t.to>=1 && t.to<=4 && time>=t.arr-.54 && time<t.arr+.38);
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
  /* A ball that stays in the park. Bounces are the ones measured on real fields: off the dirt it keeps about half its speed up,
     off grass about a third, each hop is shorter and lower than the last, and it is always slowing down. Only for show: where
     it is hit to, and whether it is an out, was settled before any of this. */
  const SLOW=.3, DRAG=.16; // how much quicker than its average it leaves the bat: along the ground, through the air
  const partAt=(bb,u)=>{ const a=bb.ground ? SLOW : DRAG; return u*(1+a-a*u); }; // the share of its distance covered at u of its time
  const timeAt=(bb,k)=>{ const a=bb.ground ? SLOW : DRAG, b=1+a; return (b-Math.sqrt(Math.max(0,b*b-4*a*k)))/(2*a); }; // and back again
  function hops(bb) { // where a grounder comes down, in feet from the plate, and how high it goes in between
    if(bb._hops) return bb._hops;
    const D=Math.hypot(bb.to.x,bb.to.y), r=(n)=>Math.abs(Math.sin(bb.to.x*3.17+bb.to.y*5.93+n*2.1)*911.3)%1;
    const first=Math.min(D*.34,13+r(1)*24), list=[]; let x=first, L=24+r(2)*22, H=.8+r(3)*1.9;
    while(H>.05 && x<D+200) { list.push([x,L,H]); x+=L; L*=.66; H*=.36; }
    const out={first,list}; Object.defineProperty(bb,"_hops",{value:out,configurable:true}); return out;
  }
  const REST=.2; // the middle of a ball lying on the ground, as big as it is drawn
  function groundZ(bb,k) {
    const h=hops(bb), s=k*Math.hypot(bb.to.x,bb.to.y);
    if(s<h.first) { const u=s/h.first; return bb.from.z+(REST-bb.from.z)*u*(.75+.25*u); }
    for(const [x,L,H] of h.list) if(s<x+L) { const u=(s-x)/L; return REST+4*H*u*(1-u); }
    return REST;
  }
  // after it lands: [feet from the plate, height] every sixtieth of a second, until it has all but stopped. wall: how far out the fence is
  function runOn(bb,wall) {
    const D=Math.hypot(bb.to.x,bb.to.y), T=Math.max(.6,(bb.dur||1500)/1000), dt=1/60, g=bb.ground ? 60 : Math.max(55,8*bb.h/(T*T)), pts=[];
    let s=D, z=REST, v=D/T*(1-(bb.ground ? SLOW : DRAG)), w=0, n=0;
    if(!bb.ground) { v*=.5; w=.3*Math.max(8,4*bb.h/T); }
    else { const k=.97; w=Math.max(0,(groundZ(bb,1)-groundZ(bb,k))/((1-timeAt(bb,k))*T)); z=groundZ(bb,1); }
    for(let t=0;t<4;t+=dt) {
      pts.push([s,z]);
      w-=g*dt; z+=w*dt; s+=v*dt;
      if(z<=REST) { z=REST; if(-w>6) { w=-w*(n++ ? .42 : .36); v*=.76; } else w=0; }
      if(z<=REST+.02) v-=Math.sign(v)*Math.min(Math.abs(v),(9+.85*Math.abs(v))*dt); // rolling: the grass slows it
      if(s>wall-.4 && v>0) { s=wall-.4; v*=-.36; w=Math.max(w,3); } // off the fence and back
      if(Math.abs(v)<1.5 && z<=REST+.02 && t>.5) { pts.push([s,REST]); break; }
    }
    return pts;
  }
  const runAt=(pts,t)=>{ const k=Math.max(0,Math.min(pts.length-1,t*60)), i=Math.min(pts.length-1,Math.floor(k)), j=Math.min(pts.length-1,i+1); return [0,1].map((n)=>pts[i][n]+(pts[j][n]-pts[i][n])*(k-i)); };
  const api = {partAt, timeAt, groundZ, runOn, runAt, plan, frame, homerHeight, homerPath, homerAt};
  if(typeof module!=="undefined") module.exports=api;
  root.DingersBroadcast=api;
})(typeof self==="undefined" ? globalThis : self);
