(function(root){
  "use strict";
  const {V}=root.DGL, D2R=Math.PI/180, TAU=Math.PI*2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
  function sm(t){t=clamp(t,0,1);return t*t*(3-2*t);}
  const {gaitOf,underAt,runPose}=root.DingersMotion;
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
  function baseStride(ph,k,d,start,finish,push=0) {
    const i=Math.round(d/90), delta=d-i*90;
    if(i<=start || i>finish) return runPose(ph,k,0,push);
    const weight=sm(1-Math.abs(delta)/19);
    // Align mid-stance with the bag without changing the play clock.
    const target=TAU*(underAt(k)+delta/gaitOf(k).cycle);
    const err=target-ph;
    return runPose(ph+weight*(err-Math.PI*Math.round(err/Math.PI)),k,
      i<finish ? .36*k*sm(1.18-Math.abs(delta+3)/24) : 0,push);
  }
  const dugout=d=>[d*.95, .0028*d*d-.25*d];
  const planRuns = function (bb) {
    const before = [3, 2, 1].filter((b) => bb.rb[b - 1]), dest = [], plan = {}, T = Math.max(0.6, (bb.dur || 1500) / 1000);
    const out = bb.out && !bb.walk, tag = out && !bb.ground && !bb.over, wait = tag ? T : 0.12;
    const at = out && bb.ground && !bb.over && bb.at; // where the rules say the outs were made (rules v9)
    const force = at ? !at.includes(1) : out && bb.ground && !bb.dp && !bb.over && bb.rb.every(Boolean) && bb.ra.every(Boolean); // the batter is safe: the out is on a runner
    if (out && bb.over) before.forEach(b => {
      // On a third out no other runner can be shown crossing home.
      plan[b]={to:b+1,out:!!bb.dp && b===1,stranded:b===3};
    });
    else if (at) before.forEach(b => { plan[b]={to:b+1,out:at.includes(b+1)}; });
    else if (bb.dp) before.forEach(b => { plan[b]={to:b+1,out:b===1}; });
    else if (force) before.forEach((b) => { plan[b] = { to: b + 1, out: b === 3 }; });
    else if(bb.walkoff && bb.reach && !bb.hr) {
      // Stop when the winning run crosses. Trailing runners are not outs.
      const bases=Number(bb.bk[0]);
      before.forEach((b,i)=>{
        const lastFree=3-(i-bb.runs);
        plan[b]={to:i<bb.runs?4:Math.min(lastFree,b+bases),out:false};
      });
    } else {
      for (let k = 0; k < bb.runs; k++) dest.push(4);
      [3, 2, 1].forEach((b) => { if (bb.ra[b - 1]) dest.push(b); });
      if (bb.reach || bb.runs > before.length) dest.pop(); // the batter takes the last base reached (or his own run)
      before.forEach((b, k) => { const to = dest[k]; plan[b] = to != null && to >= b ? { to, out: false } : { to: Math.min(4, b + 1), out: true }; });
    }
    return {wait,plan,tag,force,until:out && bb.over && !bb.ground ? T : Infinity,
      speed:bb.walk?15:bb.hr?20:26};
  };
  // Time when the final credited runner reaches home, including his lead.
  function lastRun(bb) {
    if(!bb.runs || !bb.rb || !bb.ra || bb.hr) return null;
    const {plan,wait,speed}=planRuns(bb);
    let last=null;
    for(const [key,dest] of Object.entries(plan)){
      if(dest.to!==4 || dest.out || dest.stranded) continue;
      const time=wait+((4-key)*90-LEAD[key])/speed;
      if(!last || time>last.time) last={time,base:Number(key)};
    }
    return last;
  }
  root.DingersRunning={lastRun,BASES, LEAD, along, roundBag, baseStride, dugout, planRuns};
})(self);
