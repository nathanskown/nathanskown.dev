// What a player reads over whole careers: every headline, post and story card, counted for repeats. Deterministic, no network.
//   node tools/dingers-career-voices.cjs [first] [count]     (default 0 12; run several ranges at once for a bigger sample)
//   env DUMP=file writes the raw counts as JSON, so ranges can be added together
const assert = require("node:assert/strict"), B = process.env.GAME || "../wip/dingers/js/", _teams = (globalThis.self = globalThis, require(B + "teams.js")), C = require(B + "career.js"), S = require(B + "sim.js");
const first = Number(process.argv[2] || 0), count = Number(process.argv[3] || 12), POS = ["C", "2B", "LF", "CF", "1B", "SS", "3B", "RF"], PE = ["quiet", "clown", "grinder", "showman"];
const skel = (t, c) => { let s = String(t || ""); for (const n of [c.p.name, c.p.name.split(" ").pop(), (c.rival || {}).name, ...Object.values(c.people || {}).map((p) => p && p.name)]) if (n) s = s.split(n).join("@"); return s.toLowerCase().replace(/[\d.,]+/g, "#").replace(/[^\p{L}#@]+/gu, " ").trim(); };
const out = { careers: 0, items: { news: 0, feed: 0, event: 0 }, exact: { news: 0, feed: 0, event: 0 }, near: 0, worst: [], shapes: {}, who: {}, events: {}, years: 0, mlb: 0, hof: 0, retiredBeforeMLB: 0, size: 0, bad: [] };
for (let i = first; i < first + count; i++) {
  const seed = "voices-" + i, roll = S.rng(seed), c = C.newCareer({ seed, name: ["River Vale", "Sam Okoro", "Jo Marsh", "Lee Bright"][i % 4], pos: POS[i % 8], style: ["contact", "balanced", "power", "speed"][i % 4], personality: PE[(i >> 2) % 4], town: ["Birch", "Lake", "Creek", "Mesa"][i % 4] }, Date.UTC(2026, 11, 17));
  const seen = new WeakSet(), said = { news: new Map(), feed: new Map(), event: new Map() }, order = [];
  const take = (k, t, c) => { if (!t) return; if (/undefined|\bnull\b|NaN|\{\w+\}|\[object/.test(t)) out.bad.push(t.slice(0, 140)); out.items[k]++; const m = said[k], n = (m.get(t) || 0) + 1; m.set(t, n); if (n > 1) out.exact[k]++; const sk = skel(t, c); (out.shapes[k] ||= {}); const e = out.shapes[k][sk] ||= [0, 0, t]; e[0]++; if (e[2 + 1] !== i) { e[1]++; e[3] = i; } };
  C.autopilot(c, (car) => {
    for (const n of car.news || []) { if (seen.has(n)) break; seen.add(n); take("news", n.t, car); }
    for (const p of car.feed || []) { if (seen.has(p)) break; seen.add(p); take("feed", p.t, car); out.who[p.who] = (out.who[p.who] || 0) + 1; }
    const nx = C.next(car); if (nx.k === "choice" && nx.ev && !seen.has(nx.ev)) { seen.add(nx.ev); take("event", nx.ev.title + " | " + nx.ev.text, car); out.events[nx.ev.id] = (out.events[nx.ev.id] || 0) + 1; const j = Math.floor(roll() * nx.ev.choices.length); if (nx.ev.story) nx.ev.choices.unshift(...nx.ev.choices.splice(j, 1)); }
    return false;
  }, { retireAt: 38, max: 14000 });
  assert.equal(c.stage, "retired", seed); out.careers++; out.years += (c.seasons || []).length; if (c.mlb && c.mlb.g) out.mlb++; else out.retiredBeforeMLB++; if (c.retired && (c.retired.hof || c.retired.hall)) out.hof++; out.size = Math.max(out.size, JSON.stringify(c).length);
  for (const k of Object.keys(said)) for (const [t, n] of said[k]) if (n > 2) out.worst.push([n, k, t.slice(0, 150), i]);
}
if (process.env.DUMP) require("fs").writeFileSync(process.env.DUMP, JSON.stringify(out));
out.worst.sort((a, b) => b[0] - a[0]);
console.log(JSON.stringify({ careers: out.careers, seasons: out.years, reachedMLB: out.mlb, items: out.items, exactRepeatsInOneCareer: out.exact, biggestSave: out.size, broken: out.bad.length }));
assert.equal(out.bad.length, 0, out.bad[0]);
// Before this check existed one heckler's line turned up 17 times in a career, and one post in seven was a word-for-word repeat.
const often = out.worst.filter((w) => w[1] === "feed" && w[0] > 4);
assert.equal(often.length, 0, "a post was used " + (often[0] || [])[0] + " times in one career: " + (often[0] || [])[2]);
assert(out.exact.feed / out.items.feed < 0.06, "too many repeated posts: " + out.exact.feed + " of " + out.items.feed);
assert(out.exact.event / out.items.event < 0.03, "too many repeated story cards: " + out.exact.event + " of " + out.items.event);
assert(out.size < 215000, "a career save has grown to " + out.size);
