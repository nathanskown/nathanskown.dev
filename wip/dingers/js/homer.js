/* Dingers: what kind of home run was that? One reader for the call, the big screen, the lower third, the fireworks and the
   camera, so they all tell the same story. It only reads: the rules have already scored the ball, and the career file is
   written later, when the at-bat goes into the book (so every count here is "before this one"). */
(function (root) {
  "use strict";
  const ORD = (n) => { const t = n % 100, o = n % 10; return n + (t > 10 && t < 14 ? "th" : o === 1 ? "st" : o === 2 ? "nd" : o === 3 ? "rd" : "th"); };
  const LEVEL = { R: "rookie ball", A: "Single-A", "A+": "High-A", AA: "Double-A", AAA: "Triple-A" };
  const MARKS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 762];
  const hr = (l) => (l && l.hr) || 0, longest = (l) => l.reduce((m, x) => Math.max(m, x || 0), 0);

  /* c: { mode, res, ab, car, log, best }
     mode "career" | "innings" | "derby" | "practice"; ab: the at-bat as it stood; car: the career, not yet credited;
     log: this game's pitches, this one last; best: the longest homer on this device before today's round (derby).
     Returns { id, tier 1..3, call, title, tag, notes: [up to two short lines] } or null when it was not a homer */
  function read(c) {
    const { res, ab, car } = c; if (!res || res.kind !== "HR") return null;
    const dist = res.dist || 0, runs = res.runs || 0, facts = [];
    const add = (id, tier, call, title, tag, note) => facts.push({ id, tier, call, title, tag, note });
    if (c.mode === "career" && car) {
      const g = car.game || {}, big = car.level === "MLB", pro = car.level !== "COL", early = (g.pas || []).filter((p) => p.kind === "HR").length;
      const level = (car.seasons || []).concat(car.season || []).reduce((n, s) => n + hr(s.byLevel ? s.byLevel[car.level] : s.level === car.level ? s.stats : null), 0), total = big ? hr(car.mlb) + early + 1 : hr(car.career) + early + 1;
      const wrote = (id) => (car.book || []).some((m) => m.id === id);
      if (big && !g.post && !hr(car.mlb) && !early && !wrote("mlbHR")) add("mlb1", 3, "First in the bigs", "First big league homer", "Keep that baseball", "First in the majors");
      else if (pro && !g.post && !wrote("proHR") && total === 1) add("pro1", 3, "First as a pro", "First professional homer", "Keep that baseball", "First as a pro");
      else if (g.post && !hr(car.postStats) && !early) add("post1", 3, "October arrival", "First postseason homer", g.label || "Postseason", "First in October");
      else if (pro && !big && !g.post && !level && !early) add("level1", 2, "Welcome to " + LEVEL[car.level], "First " + LEVEL[car.level] + " homer", "New level, same swing", "First at this level");
      if (!g.post && MARKS.includes(total)) add("mark", total >= 100 ? 3 : 2, "Number " + total, (big ? "Big league homer " : "Career homer ") + total, "Milestone", (big ? "MLB" : "Career") + " homer No. " + total);
      if (early >= 2) add("multi", 3, ORD(early + 1) + " of the night", ORD(early + 1) + " homer tonight", "One of those nights", ORD(early + 1) + " homer tonight");
      else if (early === 1) add("multi", 2, "Two tonight", "Second homer tonight", "Seeing it well", "Second homer tonight");
      const was = car.pr && car.pr.longHR && car.pr.longHR.d || 0, now = longest((g.pas || []).filter((p) => p.kind === "HR").map((p) => p.dist));
      if (dist && was >= 380 && dist > Math.max(was, now)) add("far", 2, "Longest yet", "New career long", "Old mark: " + was + " ft", "Career long, was " + was + " ft");
      if (g.post) add("october", 2, "October thunder", "Postseason homer", g.label || "Postseason", g.label || "Postseason");
    }
    if (c.mode === "innings" && !ab.top) {
      const mine = (c.log || []).filter((e) => e.res && e.res.paEnd && !e.ab.top), prev = mine[mine.length - 2], here = mine[mine.length - 1];
      if (prev && here && prev.res.kind === "HR" && prev.ab.inning === here.ab.inning) {
        const three = mine[mine.length - 3], b2b2b = three && three.res.kind === "HR" && three.ab.inning === here.ab.inning;
        add("b2b", b2b2b ? 3 : 2, b2b2b ? "Three straight" : "Back to back", b2b2b ? "Back to back to back" : "Back-to-back homers", "They can't keep it in the park", b2b2b ? "Three straight homers" : "Back to back");
      }
    }
    if (c.mode !== "derby") {
      if (res.walkoff && runs >= 4) add("walkslam", 3, "Walk-off slam!", "Walk-off grand slam", "Ballgame", "Four runs to win it");
      else if (res.walkoff) add("walkoff", 3, "Walk-off!", "Walk-off home run", "Ballgame", "Won the game");
      else if (runs >= 4) add("slam", 3, "Grand slam!", "Grand slam", "Bases cleared", "Grand slam");
      else {
        const was = ab.us - ab.them, now = was + runs;
        if (was < 0 && now === 0) add("tie", 1, "Tie game", "Game-tying homer", "All even", "Ties the game");
        else if (was < 0 && now > 0) add("lead", 2, "In front!", "Go-ahead homer", "From behind", "Takes the lead");
        else if (was === 0) add("lead", 1, "In front!", "Go-ahead homer", "Breaks the tie", "Breaks the tie");
      }
    } else if (c.best > 0 && dist > c.best) add("far", 2, "New best!", "Your longest ever", "Old mark: " + c.best + " ft", "Was " + c.best + " ft");
    if (dist >= 500) add("d500", 3, "500 feet!", "The 500-foot club", "Nobody hits it there", "500-foot club");
    else if (dist >= 450) add("d450", 2, "Tape measure", "Tape-measure homer", "450 and then some", "Over 450 feet");
    else if (dist >= 420) add("d420", 1, "Crushed", "No doubt about it", "Gone off the bat", "No-doubter");
    if (!facts.length) add("hr", 1, null, runs > 1 ? ["", "", "Two", "Three"][runs] + "-run homer" : "Solo homer", "Home run", null);
    // the biggest thing first; two of the same size keep the order above (firsts, then counts, then the situation, then distance)
    const RANK = { walkslam: 0, mlb1: 1, walkoff: 2, slam: 3, post1: 4, pro1: 5 };
    const top = facts.map((f, i) => [f, i]).sort((a, b) => b[0].tier - a[0].tier || (RANK[a[0].id] ?? 9) - (RANK[b[0].id] ?? 9) || a[1] - b[1]).map((x) => x[0]);
    const { id, tier, call, title, tag } = top[0];
    return { id, tier, call, title, tag, notes: top.slice(1).map((f) => f.note).filter(Boolean).slice(0, 2) };
  }
  // which of the outfield and rounding-the-bases cameras this one gets: never the same pair twice running
  let last = -1;
  function angle(seed) { let v = Math.abs(seed | 0) % 3; if (v === last) v = (v + 1) % 3; return (last = v); }
  const api = { read, angle, MARKS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersHomer = api;
})(typeof self !== "undefined" ? self : globalThis);
