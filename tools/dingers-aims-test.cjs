// What you're playing for: optional, fair, remembered, and never a rating. And the corners of a career, each told once.
const assert = require("assert"), J = "../wip/dingers/js/"; globalThis.self = globalThis; require(J + "teams.js");
const C = require(J + "career.js"), AI = require(J + "career-aims.js"); let made = 0, half = 0, turns = new Set(), debuts = 0;
const text = (o) => JSON.stringify(o);
for (const [key,stat,span] of [["spark","h",10],["seats","hr",3]]) {
  let c = C.newCareer({ seed: "goal", name: "River Vale" }, Date.UTC(2026,11,17));
  Object.assign(c,{debut:true,level:"MLB",club:"NYY"});
  Object.assign(c.mlb,{pa:100,ab:90,h:32,hr:8});
  assert(AI.choose(c,key,null));
  assert.equal(AI.progress(c,C).v,0);
  c.mlb[stat] += span-1;
  c = JSON.parse(JSON.stringify(c));
  AI.clean(c);
  assert.equal(AI.progress(c,C).v,span-1);
  assert(!AI.can(c));
  c.mlb[stat]++;
  assert.equal(AI.after(c,C.helpers(c),C),"done");
  assert(!AI.after(c,C.helpers(c),C));
  const cards = c.book.filter(m=>m.id==="aim-"+key);
  assert.equal(cards.length,1);
  assert.equal(cards[0].card[stat],c.mlb[stat]);
  assert(!AI.open(c,key));
}
{ // a short goal put down and picked up again carries on from the same count, whatever was hit in between
  let c = C.newCareer({ seed: "goal", name: "River Vale" }, Date.UTC(2026,11,17)); const said = [], H = { news: (t) => said.push(t) };
  Object.assign(c,{debut:true,level:"MLB",club:"NYY"}); Object.assign(c.mlb,{pa:100,ab:90,h:32,hr:8});
  assert(AI.choose(c,"spark",H)); c.mlb.h += 7; c.year++;
  assert(AI.choose(c,"ring",H)); c.mlb.h += 40; c.year++; c = JSON.parse(JSON.stringify(c)); AI.clean(c);
  assert(AI.choose(c,"spark",H)); assert.deepEqual([AI.progress(c,C).v, AI.progress(c,C).n],[7,10]);
  assert(/first time/.test(said[0]) && /back on an old goal/.test(said[2]) && !/first time/.test(said[2]));
  assert.equal(AI.after(c,H,C),null); assert.equal(said.length,3,"the half way note isn't printed twice");
  c.mlb.h += 3; assert(AI.progress(c,C).done);
  c.aimWas = { spark: "x", nope: 3, ring: 0 }; AI.clean(c); assert.deepEqual(c.aimWas,{ ring: 0 });
}
{ // letters are for a first roommate you've moved on from
  let seen = 0; for (let i = 0; i < 6; i++) { const x = C.newCareer({ seed: "mm" + i, name: "River Vale" }, Date.UTC(2026,11,17)), L = require(J + "career-life.js");
    C.autopilot(x, (k) => k.level !== "COL" && k.season && k.season.played >= 1 && k.people && k.people.roomie, { max: 4000 }); assert(!L.apart(x), "still sharing a room");
    C.autopilot(x, (k) => k.crew && k.crew.mate !== k.people.roomie.name, { max: 9000 }); if (x.crew.mate !== x.people.roomie.name) { seen++; assert(L.apart(x)); } }
  assert(seen > 2, "most move on");
}
for (let i = 0; i < 12; i++) {
  const c = C.newCareer({ seed: "aim" + i, name: "River Vale", pos: ["CF", "SS", "C"][i % 3], style: "contact", personality: ["quiet", "showman", "grinder"][i % 3], town: "Birch" }, Date.UTC(2026, 11, 17)), keys = Object.keys(AI.AIMS), seen = {};
  assert(!AI.choose(c, "ring", null), "no aim before the debut"); let picked = 0;
  C.autopilot(c, (x) => {
    if (x.debut && AI.can(x) && !picked) { const k = keys[i % keys.length], r = text(x.r); if (AI.open(x, k)) { assert(AI.choose(x, k, C.helpers(x))); assert.equal(text(x.r), r, "an aim never changes a rating"); assert(!AI.choose(x, k, null)); picked = 1; debuts++; } }
    for (const s of x.scenes || []) if (/^(aim|turn)-/.test(s.key || "")) seen[s.key] = seen[s.key] === s ? s : assert(!seen[s.key], "told twice: " + s.key) || s;
    return false;
  }, { retireAt: 38, max: 14000 });
  for (const k in seen) { turns.add(k); assert(!/undefined|NaN|\{|\$\{/.test(seen[k].title + seen[k].a + seen[k].b), seen[k].a); }
  if (c.aim) { const p = AI.progress(c, C); assert(p.v >= 0 && p.v <= p.n); if (c.aim.done) { made++; assert(c.book.some((m) => m.id === "aim-" + p.k)); } half += c.aim.half ? 1 : 0; const w = AI.coda(c); assert(w.text && w.done === !!c.aim.done); }
}
assert(debuts >= 6 && turns.size >= 2, `${debuts} debuts, corners: ${[...turns]}`);
{ // every corner reads properly, with a past and without one, and each remembers something different
  const c = C.newCareer({ seed: "corners", name: "River Vale", pos: "CF", style: "power", town: "Birch" }, Date.UTC(2026, 11, 17)); C.autopilot(c, (x) => !!x.debut && x.season.played > 8, { max: 14000 }); c.year += 3; c.scenes = [];
  for (const k of Object.keys(AI.TURNS)) { assert(AI.turn(c, k, C), k); assert(!AI.turn(c, k, C), "twice: " + k); const e = { ...c, once: {}, scenes: [], book: [] }; assert(AI.turn(e, k, C)); assert(!/undefined|null|NaN/.test(text(e.scenes) + text(c.scenes)), k); }
  assert.equal(new Set(c.scenes.map((x) => x.a)).size, Object.keys(AI.TURNS).length);
  for (const k of Object.keys(AI.AIMS)) { const e = JSON.parse(JSON.stringify(c)); e.titles = 0; delete e.captain; e.scenes = []; assert(AI.choose(e, k, C.helpers(e))); e.mlb.h = 2000; e.mlb.hr = 300; e.mlb.g = 1000; e.titles = 1; e.captain = 1; e.awards.push({ y: e.year, name: "AL Most Valuable Player" }); const T = C.teamFor(e, "MLB").full; e.seasons = Array.from({ length: 8 }, (_, i) => ({ year: e.year - 8 + i, team: T, byLevel: { MLB: { pa: 500 } } }));
    assert.equal(AI.after(e, C.helpers(e), C), "done", k); assert.equal(AI.after(e, C.helpers(e), C), null); assert.equal(e.scenes.length, 1); assert(AI.can(e)); assert(!AI.open(e, k) || k === "ring"); }
}
// damaged saves lose the aim, never the career
for (const bad of [{ k: "constructor", n: 1, y: 1 }, { k: "ring" }, 7, []]) { const c = { aim: bad, aimed: ["ring", "nope"], once: { turned: 3 } }; AI.clean(c); assert(!c.aim); assert.deepEqual(c.aimed, ["ring"]); assert(!c.once.turned); }
console.log(`dingers aims: ${debuts} careers had an aim, ${made} got there, corners seen: ${[...turns].join(", ")}`);
