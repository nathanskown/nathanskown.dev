// Display-only policy. Nothing here changes a pitch, a swing or a score.
(function(root) {
  function warning(mode, rookie, flight, paused, strike) {
    return (rookie || mode === "practice" || mode === "tutorial" || mode === "showcase")
      && flight >= 0.55 && !paused && !strike;
  }

  // Sample continuously. Commit one change between plays. A stable 60 Hz
  // device can recover detail, while isolated long frames don't cause churn.
  function pacing() {
    let fast = 0, cooldown = 0, strikes = 0, refresh = 1000 / 60;
    return (times, quality, top) => {
      const a = times.slice().sort((x,y) => x-y);
      const pct = p => a[Math.floor(p * a.length)];
      if (pct(.1) >= 6) refresh = Math.min(refresh, pct(.1));
      const slow = pct(.5) > 22 || pct(.95) > 40;
      if (slow) {
        fast = 0;
        // small steps, so the change can't be seen. Below 1 the richer lighting goes too: only after a second slow stretch in a row
        const q = Math.min(top, quality), crawl = pct(.5) > 34, next = Math.max(.7, Math.round((q - (crawl ? .2 : .1)) * 100) / 100);
        if (q >= 1 && next < 1 && !crawl && !(strikes++)) { cooldown = 0; return Math.max(1, next); }
        cooldown = crawl ? 3 : 1;
        return next;
      }
      strikes = 0;
      if (cooldown) { cooldown--; return quality; }
      fast = pct(.5) < Math.max(17.6, refresh * 1.07) && pct(.95) < 21 ? fast + 1 : 0;
      if (fast < 3) return quality;
      fast = 0;
      return Math.min(top, quality + .15);
    };
  }
  function pitchRead(ab, input) {
    const { x, z } = ab.pitch;
    const row = z < 0 ? "Low" : z > 1 ? "High" : z < .33 ? "Knees" : z > .67 ? "Letters" : "Belt";
    const col = Math.abs(x) > 1 ? (x < 0 ? "inside" : "outside") :
      Math.abs(x) < .33 ? "middle" : x < 0 ? "inner third" : "outer third";
    const timing = input.action === "take" ? "Taken" : !input.dt ? "On time" :
      Math.abs(input.dt) + " ms " + (input.dt < 0 ? "early" : "late");
    return row + " · " + col + " · " + timing;
  }
  // Replay positions are sampled from elapsed time, independent of frame rate.
  function replayClock(t, duration) {
    const air = Math.max(0,t-1150);
    const past = t<1150 ? (t-1150)*.2 : air<600 ? air*.3 : 180+(air-600)*.9;
    return { air, past, land:600+(duration-180)/.9+450,
      speed:t<1150?.2:air<600?.3:.9, cut:past>=duration*.59 };
  }
  function batterLine(log, ab, size=9) {
    const turns=log.filter(e=>e.ab?.bi%size===ab.bi%size && e.res?.paEnd && !e.ab.inning?.startsWith("T"));
    const hits=turns.filter(e=>e.res.hit).length;
    const runs=turns.reduce((n,e)=>n+(e.res.kind==="DP"?0:e.res.runs||0),0);
    return [ab.bh+"HB", turns.length ? hits+(hits===1?" hit":" hits")+" in "+turns.length+" PA" : "First appearance",
      runs+" RBI"].join(" · ");
  }
  function flightFeet(ball,dist,u) {
    if (!ball || !Number.isFinite(dist) || u<.12 || u>1.12) return null;
    return Math.round(u>=1 ? dist : Math.min(dist,Math.hypot(ball[0],ball[2])));
  }
  // Sort by baseball significance without mutating the scorebook.
  function highlights(log) {
    function value(e) {
      const r=e.res, ab=e.ab;
      const leverage = Math.abs(ab.us-ab.them)<=1 && ab.outs===2;
      const on=(ab.runners||[]).filter(Boolean).length;
      const stop=ab.top && !r.hit && r.kind!=="BB" && (ab.outs===2||r.kind==="DP"&&ab.outs===1);
      const save=stop && on && !r.runs ? 9+on*4+(leverage?7:0) : 0;
      return save+(r.walkoff?100:0) + (r.runs||0)*10 + (r.kind==="HR"?7:0) +
        (ab.top && ["K","KL","DP"].includes(r.kind)?6:0) + (leverage?4:0) + (e.pts||0)/100;
    }
    return log.filter(e=>e.res.paEnd && e.ab.pitch && e.inp)
      .sort((a,b)=>value(b)-value(a)).slice(0,3).sort((a,b)=>log.indexOf(a)-log.indexOf(b));
  }
  function roundMetrics(drives) {
    const bombs = drives.filter(d=>d?.hr && Number.isFinite(d.feet));
    const total=bombs.reduce((n,d)=>n+d.feet,0);
    return { total, average:bombs.length?Math.round(total/bombs.length):0,
      gold:bombs.filter(d=>d.gold).length };
  }
  // Keep scoring separate from the stories told on the scorecard.
  function roundCall(dist, gold, streak, best) {
    if (gold) return "Gold! +2";
    if (dist>best && best>0) return "New best!";
    if (dist>=475) return "Into orbit!";
    if (streak>=3) return streak+" straight!";
    return dist>=450?"Moonshot":dist>=430?"Upper deck power":dist>=400?"Crushed!":"Gone!";
  }
  function pitchingNotes(log){
    const pitches=log.filter(e=>e.ab?.top && e.ab.pitch && e.res);
    if(!pitches.length) return "";
    const swings=pitches.filter(e=>e.inp?.action==="swing");
    const misses=swings.filter(e=>["SW","K"].includes(e.res.kind));
    const opening=pitches.filter(e=>!e.ab.b&&!e.ab.s);
    const first=opening.filter(e=>!["B","BB"].includes(e.res.kind)).length;
    const hardest=pitches.reduce((n,e)=>Math.max(n,e.res.ev||0),0);
    const mix=new Set(pitches.map(e=>e.ab.pitch.t));
    const note=mix.size===1 && pitches.length>=5?"Try changing speeds the second time through.":opening.length>=3 && first*2<opening.length?"Try starting closer to the zone.":"";
    return [opening.length && first+"/"+opening.length+" first-pitch strikes",swings.length && misses.length+" whiffs on "+swings.length+" swings",
      hardest && "Hardest allowed "+Math.round(hardest)+" mph",note].filter(Boolean).join(" · ");
  }
  function derbyChase(score, friend, best) {
    const challenge = Number.isFinite(friend);
    if (!challenge && !(best > 0)) return "";
    const target = challenge ? friend : best, label = challenge ? "friend" : "park best";
    const need = target + 1 - score;
    if (need <= 0) return challenge ? "Friend beaten by " + (score-target) : "New park best";
    if (need === 1) return "Tied · 1 pt to beat " + label;
    return need + " pts to beat " + label;
  }
  // What the Derby's scoreboard says before a swing: the one thing the seats are watching for, biggest first.
  // left: outs to go. need: points to a new park best (0 or less: already there, null: nothing to chase)
  function derbyBoard({ left, score, run, gold, need }) {
    const worth = gold ? 2 : 1, sub = `${score} PT${score === 1 ? "" : "S"} · ${left} OUT${left === 1 ? "" : "S"} LEFT`;
    if (left === 1) return { big: "LAST OUT", sub: need > 0 && need <= worth ? "ONE SWING FROM A RECORD" : sub };
    if (need > 0 && need <= worth) return { big: "FOR THE RECORD", sub };
    if (gold) return { big: "GOLD BALL", sub: "WORTH TWO · " + sub };
    if (run >= 3) return { big: `${run} STRAIGHT`, sub };
    return { big: `${score} POINT${score === 1 ? "" : "S"}`, sub: `${left} OUT${left === 1 ? "" : "S"} LEFT` };
  }
  const api = { derbyBoard, derbyChase, roundCall, pitchingNotes, highlights, roundMetrics, replayClock, batterLine, flightFeet, warning, pacing, pitchRead };
  if (typeof module !== "undefined") module.exports = api;
  else root.DingersPresentation = api;
})(typeof self === "undefined" ? this : self);
