// Display-only policy. Nothing here changes a pitch, a swing or a score.
(function(root) {
  function warning(mode, rookie, flight, paused, strike) {
    return (rookie || mode === "practice" || mode === "tutorial" || mode === "showcase")
      && flight >= 0.55 && !paused && !strike;
  }

  // Sample continuously. Commit one change between plays. A stable 60 Hz
  // device can recover detail, while isolated long frames don't cause churn.
  function pacing() {
    let fast = 0, cooldown = 0, refresh = 1000 / 60;
    return (times, quality, top) => {
      const a = times.slice().sort((x,y) => x-y);
      const pct = p => a[Math.floor(p * a.length)];
      if (pct(.1) >= 6) refresh = Math.min(refresh, pct(.1));
      const slow = pct(.5) > 22 || pct(.95) > 40;
      if (slow) {
        fast = 0;
        cooldown = 3;
        return Math.max(.7, Math.min(top, quality) - .2);
      }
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
  const api = { warning, pacing, pitchRead };
  if (typeof module !== "undefined") module.exports = api;
  else root.DingersPresentation = api;
})(typeof self === "undefined" ? this : self);
