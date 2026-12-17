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
    const cut = base ? Math.max(0, arrival - land - (short ? .85 : 1.55)) : 0;
    const finish = Math.max(play.end, score, arrival + (base && !bb.hr ? .36 : 0));
    const relay = play.throws.find(t => t.to===5);
    return {base, land, score, arrival, cut, tag, relay, scorer, throws:play.throws,
      duration: Math.ceil(1000*(finish-cut+(short ? .16 : .46)))};
  }
  function frame(plan, elapsed) {
    const landed = elapsed >= plan.land;
    const time = elapsed + (landed ? plan.cut : 0);
    let shot = null;
    if (plan.relay && time >= plan.relay.rel-.16) shot = {name:"relay"};
    else if (plan.base && plan.scorer && plan.score>plan.arrival+.7 &&
             time>=plan.score-1.35 && time<plan.score+.28)
      shot={name:"tag",base:plan.scorer.base};
    else if (plan.base && landed) shot = {name:"follow",base:plan.base===4?0:plan.base};
    else if (plan.tag && elapsed >= plan.land+.22) shot = {name:"tag"};
    else if (!plan.base) {
      const play = plan.throws.find(t => time>=t.arr-.54 && time<t.arr+.38);
      if (play) shot={name:"bag",base:play.to};
    }
    return {time, shot};
  }
  // The rules already awarded the homer. Constrain its visual arc to
  // clear the actual fence, including a near-vertical short porch.
  function homerHeight(bb,u) {
    const crossing=bb.uW || 1;
    const top=Math.max(16,bb.to.z-3);
    const apex=Math.max(top+14,Math.min(118,bb.h || 48));
    const peak=.52*crossing;
    if(u<=peak) return apex-(apex-bb.from.z)*(1-u/peak)**2;
    if(u<=crossing) return apex-(apex-top)*((u-peak)/(crossing-peak))**2;
    return top-Math.min(4,(u-crossing)*70);
  }
  const api = {plan, frame, homerHeight};
  if(typeof module!=="undefined") module.exports=api;
  root.DingersBroadcast=api;
})(typeof self==="undefined" ? globalThis : self);
