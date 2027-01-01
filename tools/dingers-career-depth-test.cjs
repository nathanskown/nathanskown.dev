/* Career mode's deeper systems, checked by playing whole careers: node tools/dingers-career-depth-test.cjs [careers]
   Each career has its own personality, build, specialty habit, skill and way of answering. */
const assert = require("node:assert/strict"), P = "../wip/dingers/js/";
const C = require(P + "career.js"), L = require(P + "career-life.js"), S = require(P + "sim.js"), ST = require(P + "career-story.js"), LG = require(P + "career-league.js"), VO = require(P + "career-voices.js"), X = require(P + "career-crossroads.js"), MO = require(P + "moments.js"), W = require(P + "career-world.js");
const { DEEP: D, ARC: A, TALE: T, TIES: TI, DEAL: DE } = C, N = Number(process.argv[2] || 48), NOW = Date.UTC(2026, 11, 1);
let n = 0; const ok = (name, f) => { f(); n++; console.log("ok  " + name); };
const HIT = ["1B", "2B", "3B", "HR"];

/* ---------- the content ---------- */
const count = T.count(), pool = ST.EVENTS.map((e) => e.id);
ok("at least 150 distinct story events, and 15 long arcs", () => {
  assert.equal(new Set(pool).size, pool.length); const total = pool.length + X.ROADS.length + count.beats + count.chapters + count.arcs;
  console.log(`    pool ${pool.length}, crossroads ${X.ROADS.length}, moments ${count.beats}, season openings ${count.chapters}, arcs ${count.arcs} (${count.scenes} scenes): ${total} events, ${total - count.arcs + count.scenes} scenes`);
  assert(total >= 150); assert(count.arcs >= 15); for (const a of A.ARCS) assert(Object.keys(a.nodes).length >= 3, a.id);
});
ok("every choice does something, and none is free of a price the others lack", () => {
  const all = [...T.TALES, ...Object.values(T.BEATS).flat(), ...A.ARCS.flatMap((a) => Object.values(a.nodes))]; let free = 0;
  for (const e of all) { assert(e.picks.length >= 2 && e.picks.length <= 5, e.title); const fx = e.picks.map((p) => p[3]); assert(new Set(fx.map((x, i) => x + (e.picks[i][5] || ""))).size > 1 || e.id === "b-next", e.title); for (const f of fx) if (!f && e.id !== "b-next") free++; }
  assert.equal(free, 0); const texts = all.map((e) => e.text); assert.equal(new Set(texts).size, texts.length);
});
ok("sponsors: 37 companies, every shelf filled, a full identity each", () => {
  assert.equal(L.BRANDS.length, 37); const by = {}; for (const b of L.BRANDS) { const m = DE.meta(b.id); assert(m && /^#[0-9a-f]{6}$/i.test(m.main) && m.copy && m.character && m.stands && DE.DUTY[m.duty], b.id); (by[m.cat] = by[m.cat] || []).push(b.id); assert(L.CAMPAIGNS[b.id] || b.lv, b.id); }
  for (const k of Object.keys(DE.CATS)) if (k !== "media") assert((by[k] || []).length >= 2, k);
});
ok("the league keeps its people from year to year", () => {
  for (const seed of ["a", "b"]) for (const lg of ["AL", "NL"]) { let stay = 0; for (let y = 2030; y < 2050; y++) { const a = LG.cast(seed, y, lg), b = LG.cast(seed, y + 1, lg); assert.equal(a.length, 17); assert.equal(new Set(a.map((x) => x.name)).size, 17); stay += b.filter((x) => a.some((z) => z.id === x.id)).length; assert.deepEqual(a, LG.cast(seed, y, lg)); } assert(stay / 20 > 13 && stay / 20 < 17, String(stay)); }
  const plain = W.others("a", 2031, "AAA", "X"), big = W.others("a", 2031, "MLB", "AL"); assert(plain.every((x) => !x.pid)); assert(big.every((x) => x.pid && x.club));
});

/* ---------- the pitches ---------- */
ok("a rivalry, a specialty or a milestone never touches a pitch", () => {
  const c = C.newCareer({ name: "Same Pitch", seed: "pitch" }, NOW); C.autopilot(c, (x) => x.level === "MLB" && x.stage === "mlb", {}); while (C.next(c).k !== "schedule") C.autopilot(c, (x) => C.next(x).k === "schedule" && !x.game, {});
  const g = C.preview(c), see = (car) => { const G = C.preview(car); return JSON.stringify([0, 1, 2, 3].map((i) => { G.i = i; const sc = C.moment(car, G); return [sc.velo, sc.kind, sc.mix, sc.ph, sc.inn, sc.outs, sc.runners, sc.us, sc.them, S.nextAB ? S.nextAB(sc, S.newState(sc)).pitch : 0]; })); }, was = see(c);
  const d = JSON.parse(JSON.stringify(c)); d.foes = [{ id: "f1", name: g.arms[0].name, kind: g.arms[0].kind, ph: g.arms[0].ph, club: g.opp.club, lv: "MLB", first: 2028, y: d.year - 1, n: d.n - 3, end: 2050, pa: 30, ab: 28, h: 12, hr: 5, k: 9, bb: 2, g: 9, heat: 12, st: "on", met: 2, log: [] }]; d.spec = { k: "power", lv: 3, since: 2020 }; d.trust = 3; d.chem = 3; assert.equal(see(d), was); assert(C.TIES.say(d, C.preview(d).arms[0]).includes("12 for 28"));
});

/* ---------- whole careers ---------- */
const PE = ["grinder", "quiet", "showman", "clown"], STY = ["power", "contact", "speed", "balanced"], SP = Object.keys(D.SPECS), SK = [[0.14, 0.11, 0.065], [0.24, 0.09, 0.03], [0.31, 0.07, 0.012], [0.36, 0.05, 0.004]]; // strikeouts, walks and homers a hitter of each skill brings to the plate
function run(i, o) {
  const seed = (o && o.seed) || "deep" + i, c = C.newCareer({ name: "Casey Rivers", seed, personality: PE[i % 4], style: STY[(i >> 2) % 4], town: "Millbrook" }, NOW), r = S.rng("policy|" + seed), sk = SK[(i * 7 + (i >> 2)) % 4], st = { ids: [], log: [], events: [], pend: 0, max: 0, clash: 0, order: [] };
  // Adding dialogue choices should never change the scripted hitter’s next swing.
  const swings = S.rng("batting|" + seed);
  const draw = () => { let x = swings(); const [K, BB, HR] = sk; for (const [k, p] of [["K", K], ["BB", BB], ["HR", HR], ["2B", 0.05], ["1B", 0.15 + (0.3 - K) * 0.1]]) { if (x < p) return k; x -= p; } return "OUT"; };
  const done = C.autopilot(c, null, { max: 14000, retireAt: 36 + (i % 6), choose: (ev) => { st.ids.push(ev.id); st.log.push([ev.id, c.svc]); if (ev.title.includes("{") || ev.text.includes("{") || ev.choices.some((z) => z.join("").includes("{"))) st.events.push(ev); return ev.choices[Math.floor(r() * ev.choices.length)][0]; },
    offer: (nx) => (nx.kind === "spons" ? ["yes", "yes", "haggle", "no"][Math.floor(r() * 4)] : nx.kind === "arb" ? (r() < 0.5 ? "take" : "hearing") : nx.kind === "ext" ? (r() < 0.6 ? "yes" : "no") : Math.floor(r() * nx.list.length)),
    play: (car, g) => { if (g.i === 0) { const cats = (car.spons || []).map((s) => DE.M[s.id][0]); if (new Set(cats).size !== cats.length) st.clash++; if (i % 3 && D.canSpec(car) && !car.spec && car.proGames > 5) D.choose(car, SP[i % 9], C.helpers(car)); if (L.skillTree(car).points) { const nd = L.skillTree(car).branches.flatMap((b) => b.nodes).find((q) => q.available); if (nd) L.learn(car, nd.id); } if (car.pending.length > 3) st.pend++; } C.simPA(car, g); car.simShare = 0; car.pl.push(draw()); if (car.pl.length > 80) car.pl.shift(); } });
  if (!done && c.stage !== "retired") throw new Error(`${seed} never finished: ${c.stage} ${c.year} ${c.level}`); return { c, st, i };
}
let ann = 0; const kinds = new Set(), stop = MO.on((e) => { ann++; kinds.add(e.type); assert(e.id && e.key && e.player.name); });
const t0 = Date.now(), R = []; for (let i = 0; i < N; i++) R.push(run(i)); stop();
const big = R.filter((x) => x.c.debut), avg = (f, a) => a.reduce((s, x) => s + f(x), 0) / Math.max(1, a.length), long = big.filter((x) => x.c.svc >= 8);
console.log(`    ${N} careers in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${big.length} reached the majors, ${long.length} lasted 8+ seasons, ${avg((x) => x.c.svc, big).toFixed(1)} big league seasons on average, longest ${Math.max(...R.map((x) => x.c.svc))}`);
for (let q = 0; q < 4; q++) { const a = R.filter((x) => (x.i * 7 + (x.i >> 2)) % 4 === q); console.log(`    skill ${q + 1}: ${avg((x) => x.c.svc, a).toFixed(1)} seasons, ${(avg((x) => x.c.mlb.h, a) / avg((x) => x.c.mlb.ab, a)).toFixed(3)}, ${avg((x) => x.c.mlb.hr, a).toFixed(0)} homers, Hall ${a.filter((x) => x.c.retired.hof.inducted).length} of ${a.length}, how it ended: ${a.map((x) => (x.c.retired.why || "").slice(0, 18)).slice(0, 4).join(", ")}`); }
ok("every career reaches retirement, and most are long ones", () => { assert(R.every((x) => x.c.stage === "retired")); assert(big.length >= N * 0.9); assert(long.length >= big.length * 0.4); });
ok("the majors are earned: good hitters get there, waiting around isn't enough", () => {
  const sims = []; for (let i = 0; i < 16; i++) { const c = C.newCareer({ name: "Casey Rivers", seed: "wait" + i, personality: PE[i % 4], style: STY[(i >> 2) % 4], town: "Millbrook" }, NOW); C.autopilot(c, null, { max: 14000, retireAt: 38 }); sims.push(c); }
  const up = sims.filter((c) => c.debut).length, never = sims.filter((c) => !c.debut); console.log(`    simulated from start to finish: ${up} of 16 reach the majors`);
  assert(up >= 4 && up <= 15); for (const c of never) { assert.equal(c.stage, "retired"); assert(!/ 0 big league|0 homers in the majors/.test(c.news.map((x) => x.t).concat(c.book.map((m) => `${m.text} ${m.stats}`)).join(" "))); }
  const c = C.newCareer({ name: "Casey Rivers", seed: "stall", town: "Millbrook" }, NOW); C.autopilot(c, (x) => x.level === "AA", { max: 6000 });
  c.trust = 0; c.rep = 0; c.flags.bounce = null; c.lvObj.forEach((o) => { o.done = false; }); c.lvLog = []; c.lvGames = 200;
  const line = (h, hr) => { c.lvStats = Object.assign(C.blank(), { pa: 400, ab: 370, h, d: 10, hr, bb: 30 }); return C.readiness(c); };
  const weak = line(70, 4), good = line(105, 18); assert(weak.pct < 100 && weak.stalled, "a .189 hitter waited his way up"); assert(good.pct >= 100 && !good.stalled);
});
ok("the numbers are believable", () => {
  const seasons = big.flatMap((x) => x.c.seasons.map((s) => s.byLevel && s.byLevel.MLB).filter((s) => s && s.pa >= 450)), A0 = seasons.map((s) => s.h / s.ab), H = seasons.map((s) => s.hr);
  console.log(`    ${seasons.length} full seasons: average ${(A0.reduce((a, b) => a + b) / A0.length).toFixed(3)} (${Math.min(...A0).toFixed(3)} to ${Math.max(...A0).toFixed(3)}), homers ${(H.reduce((a, b) => a + b) / H.length).toFixed(1)} (up to ${Math.max(...H)}), steals up to ${Math.max(...seasons.map((s) => s.sb))}, most hits ${Math.max(...big.map((x) => x.c.mlb.h))}, most homers ${Math.max(...big.map((x) => x.c.mlb.hr))}`);
  assert(Math.max(...A0) < 0.41 && A0.filter((x) => x > 0.38).length <= A0.length * 0.01 && Math.max(...H) < 74); const mv = R.filter((x) => x.c.awards.some((a) => /Most Valuable/.test(a.name))).length, hof = R.filter((x) => x.c.retired.hof.inducted).length; console.log(`    MVPs in ${mv} careers, Hall of Fame ${hof}, titles in ${R.filter((x) => x.c.titles).length}, captains ${R.filter((x) => x.c.captain).length}`); assert(mv > 0 && mv < N * 0.5 && hof > 0 && hof < N * 0.75);
});
ok("no unfilled words in any choice, and no pile-ups", () => { for (const x of R) { assert.equal(x.st.events.length, 0, JSON.stringify(x.st.events[0])); assert.equal(x.st.pend, 0); for (const t of x.c.news.concat(x.c.feed, x.c.book.map((m) => ({ t: m.text })), x.c.miles)) assert(!/\{\w+\}|undefined|NaN|\[object/.test(t.t || ""), t.t); } });
ok("stories resolve: every arc that opened was finished or closed, never dropped", () => {
  let told = 0, faded = 0; const seen = new Set(); for (const x of R) { assert.equal((x.c.arcs ? x.c.arcs.on : []).length, 0); for (const [id, d] of Object.entries(x.c.arcs ? x.c.arcs.done : {})) { assert(d.end, id); seen.add(id); d.faded ? faded++ : told++; } }
  console.log(`    ${(told / N).toFixed(1)} arcs told a career, ${(faded / N).toFixed(1)} closed early, ${seen.size} of ${A.ARCS.length} seen`); assert(seen.size >= 17); assert(told > faded * 2);
});
ok("careers differ: two careers share less than half their choices", () => {
  const plain = /^(school|sign|chapterChoice|local|press\w*|injury|summer|jersey|settle|signature|vet|optout|sponsor-\w+|field\w+)$/; // forms to fill in and drills, not stories
  const pair = (when) => { const sets = R.map((x) => new Set(x.st.log.filter(when).map(([id]) => id.replace(/^arc-(\w+)-.*/, "arc-$1")).filter((id) => !plain.test(id)))); let s = 0, k = 0; for (let i = 0; i + 1 < sets.length; i++) { const a = sets[i], b = sets[i + 1], both = [...a].filter((q) => b.has(q)).length; s += both / new Set([...a, ...b]).size; k++; } return [s / k, avg((x) => x.size, sets)]; };
  const [all, many] = pair(() => true), [early, few] = pair(([, svc]) => svc < 4); console.log(`    two careers share ${(all * 100).toFixed(0)}% of their stories (${many.toFixed(0)} each); up to the fourth big league year, ${(early * 100).toFixed(0)}% (${few.toFixed(0)} each). ${avg((x) => x.st.ids.length, R).toFixed(0)} choices a career, ${new Set(R.flatMap((x) => x.st.ids)).size} different ones in all`);
  assert(early < 0.4 && all < 0.55);
  for (const x of R) { const ch = Object.keys(x.c.chaps || {}); assert.equal(x.st.ids.filter((q) => q.startsWith("c-")).length, ch.length, "a season opened the same way twice"); }
});
ok("rivalries start, last, and end", () => {
  let on = 0, how = {}; for (const x of R) for (const f of x.c.foes || []) { if (f.st === "on" || f.how) on++; if (f.how) how[f.how] = (how[f.how] || 0) + 1; assert(f.h <= f.ab && f.hr <= f.h && f.ab <= f.pa); } console.log(`    ${(on / N).toFixed(1)} a career, ended:`, JSON.stringify(how)); assert(on / N >= 1); assert(Object.keys(how).length >= 4);
  const again = R.filter((x) => (x.c.folk || []).some((f) => f.met > 1)).length; console.log(`    an old face came back in ${again} of ${N} careers`); assert(again >= N * 0.5);
});
ok("sponsors never share a shelf, keep their word, and don't rush back", () => { for (const x of R) assert.equal(x.st.clash, 0); assert(R.filter((x) => Object.keys(x.c.spLoyal || {}).length).length >= N * 0.8); console.log(`    signature models ${R.filter((x) => x.c.sig).length}, lifetime deals ${R.filter((x) => (x.c.spons || []).some((s) => s.life)).length}`); });
ok("milestones are earned once, in order, and agree with the books", () => {
  for (const { c } of R) { const one = {}; let y = 0; for (const m of c.miles) { assert(m.y >= y); y = m.y; if (/^(colHit|proHit|proHR|mlbHit|mlbHR|postHit|postHR|debut|last|h\d+|hr\d+|rbi\d+)$/.test(m.k)) { assert(!one[m.k], m.k + " twice"); one[m.k] = m; } } for (const k of ["h", "hr", "rbi"]) for (const v of D.MARKS[k]) assert.equal(!!one[k + v], c.mlb[k] >= v, `${c.seed} ${k}${v} with ${c.mlb[k]}`); assert.equal(!!one.mlbHR, c.mlb.hr > 0 && c.miles.some((m) => m.k === "mlbHR"), c.seed); }
});
ok("records are only claimed when they're passed", () => { let k = 0; for (const { c } of R) for (const r of Object.values(c.recs || {})) { assert(r.v > r.was); k++; } console.log(`    ${k} records in ${N} careers`); });
ok("the league's own history is kept once a year", () => { for (const { c } of R) { const h = c.hist || []; assert.equal(new Set(h.map((x) => x.y)).size, h.length); for (const x of h) { assert(x.AL && x.NL); if (x.champ === c.club && c.seasons.find((s) => s.year === x.y && s.champ) == null) assert(!c.seasons.some((s) => s.year === x.y && s.champ)); } } });
ok("trust and chemistry can always come back", () => { const c = R[0].c, d = JSON.parse(JSON.stringify(c)); d.trust = -3; d.chem = -3; for (let i = 0; i < 4; i++) D.seasonEnd(d, C.helpers(d)); assert(d.trust > -0.5 && d.chem > -0.5); });
ok("a specialty helps where it says and costs where it says", () => { const c = JSON.parse(JSON.stringify(R[0].c)); c.age = 27; for (const [k, s] of Object.entries(D.SPECS)) { delete c.spec; const a = L.devAll(c); c.spec = { k, lv: 1, since: 2020 }; const b = L.devAll(c); for (const [q, v] of Object.entries(Object.assign({}, s.c))) if (a[q] > 25) assert(b[q] < a[q], k + " " + q); for (const q of Object.keys(s.d)) if (a[q] != null && a[q] < 72) assert(b[q] > a[q], k + " " + q); } });
ok("announcements: every career kind is heard, once each", () => { for (const k of ["PROMOTION", "DEMOTION", "MLB_CALL_UP", "MLB_DEBUT", "AWARD_WON", "CONTRACT_SIGNED", "SPONSOR_SIGNED", "RIVALRY_EVENT", "CHAMPIONSHIP", "RETIREMENT", "HALL_OF_FAME", "CAREER_MILESTONE"]) assert(kinds.has(k), k); console.log(`    ${ann} announcements`); });
ok("the front office's page and the museum are complete at any point", () => {
  const c = C.newCareer({ name: "Page Test", seed: "page", personality: "clown" }, NOW); const chk = () => { const h = D.hq(c), m = D.museum(c); for (const x of DE.look(c)) assert(x.category && x.main && (!x.duty || x.duty.t), x.brand); assert(h.action && h.action.t && h.action.why != null); assert(!/undefined|NaN/.test(JSON.stringify(h) + JSON.stringify(m)), c.stage); JSON.stringify(m); }; chk(); let k = 0; C.autopilot(c, (x) => { if (x.n !== k) { k = x.n; if (k % 7 === 0) chk(); } return false; }, { retireAt: 35, max: 9000 }); chk();
  for (const kind of ["player", "season", "draft", "promotion", "debut", "milestone", "award", "retirement"]) { const x = D.cardFor(c, kind); assert(x && x.title && x.caption && !/undefined|NaN/.test(JSON.stringify(x)), kind); }
});
ok("the same career twice is the same career", () => { const a = run(5, { seed: "twin" }), b = run(5, { seed: "twin" }); assert.equal(JSON.stringify(a.c), JSON.stringify(b.c)); });
ok("saves: a sensible size, a clean reload, and old saves come along", () => {
  const z = R.map((x) => JSON.stringify(x.c).length); console.log(`    finished saves: ${Math.round(avg((x) => x, z) / 1024)} KB on average, ${Math.round(Math.max(...z) / 1024)} KB at most`); assert(Math.max(...z) < 330 * 1024);
  for (const x of R.slice(0, 12)) { const a = JSON.stringify(x.c), b = C.migrate(JSON.parse(a)); assert.equal(JSON.stringify(b.miles), JSON.stringify(x.c.miles)); assert.equal(JSON.stringify(b.awards), JSON.stringify(x.c.awards)); const code = C.importCode(C.exportCode(x.c)); assert(code && code.p.name === x.c.p.name); }
  const c = C.newCareer({ name: "Old Save", seed: "old" }, NOW); C.autopilot(c, (q) => q.svc >= 4 && q.stage === "mlb" && q.season.played > 5, { max: 6000 }); const o = JSON.parse(JSON.stringify(c)); o.v = 4; for (const k of ["miles", "mk", "foes", "folk", "arcs", "chaps", "beats", "sgoal", "ask", "vox", "press", "hist", "recs", "spLoyal", "spec", "phase", "foeN", "mileN"]) delete o[k]; o.pending = o.pending.filter((e) => !e.deep && !e.arc); for (const s of o.spons) { delete s.duty; delete s.at; }
  const m = C.migrate(o); assert.equal(m.v, C.VERSION); assert.equal(m.mlb.h, c.mlb.h); assert.equal(m.seasons.length, c.seasons.length); assert.equal((m.miles || []).length, 0); C.autopilot(m, null, { retireAt: 35, max: 9000 }); assert.equal(m.stage, "retired"); assert(!m.miles.some((q) => q.k === "mlbHit" || q.k === "proHit" || q.k === "h100"), "old numbers celebrated late");
  for (let v = 1; v <= C.VERSION; v++) assert(C.READS.includes(v), "version " + v); assert(!/includes\(c\.v\)/.test(require("node:fs").readFileSync(__dirname + "/../wip/dingers/js/career-ui.js", "utf8").replace(/C\.READS\.includes\(c\.v\)/g, "")), "the screens keep their own list of save versions");
  for (const bad of [{ miles: 3 }, { foes: "x" }, { arcs: { on: 1 } }, { spec: { k: "zzz", lv: 9 } }, { sgoal: { k: "nope" } }, { ask: {} }, { recs: [] }, { mk: { h: "x" } }, { press: {} }, { folk: {} }, { hist: 1 }, { vox: 1 }]) { const q = C.migrate(Object.assign(JSON.parse(JSON.stringify(c)), bad)); C.autopilot(q, (y) => y.n > c.n + 12, { max: 200 }); assert(q.n > c.n); }
});
ok("back in the majors after a release: a big league contract, and the comeback told once", () => {
  const c = C.newCareer({ name: "Second Act", seed: "secondact" }, NOW); C.autopilot(c, (q) => q.svc >= 2 && q.stage === "winter" && !q.offers, { max: 9000 });
  assert.equal(c.stage, "winter"); assert.equal(c.level, "MLB");
  const minors = () => L.contract({ club: c.club, years: 1, salary: 150000, kind: "minors" }), told = (q) => q.news.filter((x) => /^COMEBACK/.test(x.t)).length;
  c.mlDeal = 1; c.contract = minors(); const spring = JSON.parse(JSON.stringify(c)); assert(C.newYear(spring)); // made the club out of spring training
  assert.equal(spring.stage, "mlb"); assert(spring.contract.salary >= L.MIN && spring.contract.kind !== "minors", "a big leaguer on minor league pay"); assert(!spring.mlDeal); assert(spring.trophies.comeback); assert.equal(told(spring), 1);
  spring.stage = "winter"; spring.offers = null; assert(C.newYear(spring)); assert.equal(told(spring), 1, "told twice");
  const old = JSON.parse(JSON.stringify(c)); old.stage = "mlb"; const healed = C.migrate(old); assert(healed.contract.salary >= L.MIN); assert(!healed.mlDeal); assert(healed.trophies.comeback); // a save already stuck this way
  const farm = JSON.parse(JSON.stringify(c)); farm.level = "AAA"; const kept = C.migrate(farm); assert.equal(kept.contract.kind, "minors"); assert.equal(kept.mlDeal, 1); // still working his way back: untouched
});
ok("called up after the last day of the Triple-A season: still no more than 162 games", () => {
  const c = C.newCareer({ name: "Late Call", seed: "latecall" }, NOW); C.autopilot(c, (q) => q.stage === "callup", { max: 9000 }); assert.equal(c.stage, "callup");
  c.season.stats.g = 134; c.season.played = c.season.feat; C.autopilot(c, (q) => q.stage === "winter" || q.stage === "post", { max: 200 });
  assert(c.season.byLevel.MLB.g > 20 && c.season.stats.g <= 162, c.season.stats.g + " games"); assert.equal(c.league.day, c.league.total);
});
console.log(`${n} checks passed. ${VO.count().lines} lines from ${VO.count().voices} voices, ${VO.count().questions} interviews.`);
