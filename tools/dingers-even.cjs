// Finds the days whose Dingers jam is too easy or too hard, and the redraw that brings each one back into range.
// Prints the EVEN table for wip/dingers/js/sim.js. Run: node tools/dingers-even.cjs [days]
// Only ever add days that haven't come yet: changing a day that has begun would change a game people have played.
const S = require("../wip/dingers/js/sim.js");
const N = +(typeof process !== "undefined" && process.argv[2]) || 1100, LO = 0.27, HI = 0.73;
const keep = Object.assign({}, S.EVEN), out = {}, left = [];
for (const k in S.EVEN) delete S.EVEN[k];
const t0 = Date.parse(S.EVEN_FROM + "T00:00:00Z");
for (let d = 0; d < N; d++) {
  const k = new Date(t0 + d * 864e5).toISOString().slice(0, 10);
  let p = S.dayOdds(k).p; if (p >= 0.25 && p <= 0.75) continue;
  let best = [0, Math.abs(p - 0.5), p];
  for (let s = 1; s <= 60; s++) {
    S.EVEN[k] = s; if (Math.abs(S.dayOdds(k, 100).p - 0.5) > 0.3) continue;
    p = S.dayOdds(k).p; if (Math.abs(p - 0.5) < best[1]) best = [s, Math.abs(p - 0.5), p];
    if (p >= LO && p <= HI) break;
  }
  delete S.EVEN[k]; if (best[0]) out[k] = best[0];
  if (best[1] > 0.25) left.push(`${k} ${best[2].toFixed(2)}`);
}
Object.assign(S.EVEN, keep);
console.log(JSON.stringify(out)); console.log(`${Object.keys(out).length} of ${N} days redrawn; still outside 25-75%: ${left.join(", ") || "none"}`);
