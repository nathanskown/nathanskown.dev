// Career films, October replays, photographs and the next step on a long goal. Run: node tools/dingers-presentation-test.cjs
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert/strict");
globalThis.self = globalThis; const J = path.join(__dirname, "../wip/dingers/js/"); require(J + "teams.js");
const C = require(J + "career.js"), L = require(J + "career-life.js"), W = require(J + "career-world.js"), AI = require(J + "career-aims.js"), ui = fs.readFileSync(J + "career-ui.js", "utf8");
const full = (id) => { const t = self.DingersTeams.byId[id]; return `${t.city} ${t.name}`.trim(); }, copy = (x) => JSON.parse(JSON.stringify(x));
const film = (c) => C.Y.october(c, { club: full, round: (s) => W.roundName(c.post, s) });
let n = 0; const ok = (what, f) => { f(); n++; console.log("ok  " + what); };
const grab = (start, end) => { const a = ui.indexOf(start); assert(a > 0, start); return ui.slice(a, ui.indexOf(end, a) + end.length); };

// real careers, stopped on the October recap: some that lost, some that won
const ends = [];
for (const [seed, until] of [["pres6", (x) => x.post && x.post.champ === x.club], ["pres0"], ["pres1"], ["pres2"], ["pres3"], ["pres4"]]) {
  const c = C.newCareer({ seed, pos: "CF", name: "Casey Rivers" }, Date.UTC(2026, 11, 17));
  C.autopilot(c, (x) => x.stage === "post" && (!until || until(x)) && C.next(x).k === "postEnd", { club: "SEA", max: 14000, retireAt: 99 }); if (C.next(c).k === "postEnd") ends.push(c);
}
const won = ends.find((c) => c.post.champ === c.club), lost = ends.find((c) => c.post.champ !== c.club); assert(won && lost, "one real title and one real exit");

ok("an October film tells only what the save holds, and ends a loss and a title differently", () => {
  for (const c of ends) {
    const f = film(c), t = JSON.stringify(f), mine = c.post.series.filter((s) => s.a === c.club || s.b === c.club), last = mine.at(-1), champ = c.post.champ === c.club;
    assert(!/undefined|NaN|null|\[object/.test(t), t); assert.equal(f[0][0], "open"); assert.equal(f.at(-2)[0], champ ? "rush" : "alone"); assert.equal(f.at(-1)[0], champ ? "party" : "sit");
    for (const s of mine) assert(t.includes(full(s.a === c.club ? s.b : s.a)), "every opponent is named");
    for (const s of c.post.series) for (const id of [s.a, s.b]) if (id !== c.club && !mine.some((m) => m.a === id || m.b === id)) assert(!t.includes(full(id)), "a club you never met: " + id);
    const g = c.season.games.filter((x) => x.post).at(-1); assert.equal(f.at(-2)[2], `${g.us}–${g.them}`);
    for (const [, a, b] of t.matchAll(/(\d+)–(\d+)/g)) assert(c.season.games.some((x) => x.post && x.us === +a && x.them === +b) || mine.some((s) => [s.wa, s.wb].includes(+a) && [s.wa, s.wb].includes(+b)) || (c.rivalSeries?.octoberLast?.score === `${a}–${b}`), `${a}–${b} was never played`);
    assert.equal(new Set(f.map((x) => x[3])).size, f.length, "no line is told twice");
  }
});
ok("no playoffs, no film: a missed October, an old bracket and a save without one", () => {
  const c = copy(lost); c.post = null; assert.equal(film(c), null);
  const d = copy(lost); d.post.series = d.post.series.filter((s) => s.a !== d.club && s.b !== d.club); assert.equal(film(d), null);
  const e = copy(lost); e.post.year--; assert.equal(film(e), null);
  const f = copy(lost); delete f.post.series; assert.equal(film(f), null);
});
ok("an older save with no box scores still gets the series result, and no made-up score", () => {
  const c = copy(lost); c.season.games = []; delete c.last; delete c.season.postLine; delete c.season.post; const f = film(c), s = c.post.series.filter((x) => x.a === c.club || x.b === c.club).at(-1);
  assert.match(f.at(-2)[2], new RegExp(`^Lost ${Math.min(s.wa, s.wb)}–${Math.max(s.wa, s.wb)}$`)); assert(!/undefined|NaN|You went/.test(JSON.stringify(f)));
});
ok("watching again and again changes nothing in the career", () => {
  for (const c of [lost, won]) { const was = JSON.stringify(c), one = JSON.stringify(film(c)); for (let i = 0; i < 20; i++) assert.equal(JSON.stringify(film(c)), one); C.Y.film(c); assert.equal(JSON.stringify(c), was); }
});
ok("a film you ask for plays with either cutscene setting; the ones that start by themselves still respect it", () => {
  const src = grab("function playScene(sc) {", "\n  }"), watch = grab("function watch(cards,a){", "\n  }"), big = grab("const BIG = [", "];");
  for (const scenes of ["full", "short"]) {
    const log = [], btn = { focus() { log.push("focus"); }, scrollIntoView() {} }, b = { scrollTop: 340, querySelector: (q) => (log.push(q), btn) };
    const ctx = { prefs: { scenes }, log, b, A: { board() {}, celebrate() {} }, CHAPTER_AT: {}, FILM_AT: {}, LEAD: {} };
    vm.runInNewContext(`let scene=null,car={},saves=0;const body=()=>b,save=()=>{saves++},render=()=>{b.scrollTop=0;log.push("render")},renderScene=()=>log.push("scene"),scenesFor=sc=>sc.cards;${big}${src}${watch}
      watch([["open","a","b","c"]],"film"); const after=scene&&scene.after; log.push(!!scene); scene=null; if(after)after(); log.push(b.scrollTop,saves,prefs.scenes);
      playScene({id:"rings",cards:[["open","a","b","c"]]}); log.push(!!scene); scene=null; log.push("empty"); watch(null,"film"); log.push(!!scene);`, ctx);
    assert.deepEqual(log.slice(0, 8), ["scene", true, "render", '[data-a="film"]', "focus", 340, 0, scenes]);
    assert.deepEqual(log.slice(8), scenes === "full" ? ["scene", true, "empty", "render", false] : ["render", false, "empty", "render", false]);
  }
  for (const a of ["film", "october", "documentary"]) assert(new RegExp(`a ?=== ?"${a}"\\) ?return watch\\(`).test(ui), a);
});
ok("the recaps offer the films, or say why there is none", () => {
  assert.match(grab("function renderSeasonEnd() {", "\n  }"), /data-a="film".*No season film this year/s); const p = grab("function renderPostEnd() {", "\n  }");
  assert(p.indexOf('data-a="october"') > 0 && p.indexOf('data-a="october"') < p.indexOf('data-a="postEnd"')); assert.match(p, /no October games of yours to replay/);
});
ok("every shot a film or an October chapter asks for exists", () => {
  const { SETS, CAMS, EXTRAS, POSES } = (() => { self.DingersStage ||= { Stage: class {} }; const g = {}; for (const f of ["career-sets.js", "sets.js"]) g[f] = fs.readFileSync(J + f, "utf8"); const all = g["sets.js"] + g["career-sets.js"];
    const has = (name) => new RegExp(`(^|[\\s{,])${name}: (\\[|\\{|\\()|${name}\\(`, "m").test(all); return { SETS: has, CAMS: all, EXTRAS: has, POSES: (x) => new RegExp(`\\b${x}\\b`).test(all) }; })();
  const src = grab("const LEAD = {", "};") + grab("const FILM_AT = {", "};") + grab("const CHAPTER_AT = {", "};"); let shots = 0;
  for (const [, set, cam, act] of src.matchAll(/\[\s*"(\w+)", ?"(\w+)", ?"(\w+)"/g)) { const line = CAMS.split("\n").find((l) => new RegExp(`^\\s+${set}: \\{ \\w+: \\[\\[`).test(l)); assert(line, set); assert(new RegExp(`\\b${cam}: \\[\\[`).test(line), `${set}/${cam}`); assert(SETS(set) && POSES(act), act); shots++; }
  for (const [, x] of src.matchAll(/extra: ?"(\w+)"/g)) assert(EXTRAS(x), x); assert(shots >= 20, String(shots));
  const ART = require(J + "career-art.js"), kinds = new Set(C.Y.film(lost).concat(film(lost), film(won)).map((c) => c[0])); for (const k of kinds) if (!/^(play:|locker|celebrate)/.test(k)) assert(ART.FILM[k], k);
  assert(!ART.KINDS.includes("lastlight")); for (const k of Object.values(ART.FILM)) assert.match(ART.scene({ kind: k, id: "x", title: "y" }), /^<svg class="cr-art"[^]*<\/svg>$/);
});
ok("the opening shot never holds up the buttons, and is left out with reduced motion", () => {
  const r = grab("function renderScene() {", "focus({ preventScroll: true });\n  }");
  assert.match(r, /lead = !scene\.i && scene\.lead && A\.hasStage && !A\.calm/); assert(r.indexOf("leadT = setTimeout") < r.indexOf("body().innerHTML")); assert.match(r, /data-a="sceneSkip"/); assert.match(grab("function sceneEnd() {", "render(); }"), /clearTimeout\(leadT\)/);
});
ok("a new card keeps the whole outfit of its day, and a later change leaves it alone", () => {
  const c = C.newCareer({ seed: "fit", pos: "SS", bats: "L", height: 77, build: "lean", stance: "tall" }, Date.UTC(2026, 11, 17)); c.club = "SEA"; c.level = "MLB"; c.inv = { own: {}, eq: { sleeve: "on", socks: "high" } };
  const m = L.memory(c, "debut", { title: "Debut" }); const key = m.card.fit, f = L.fitFrom(key);
  assert.deepEqual(f, { wear: { sleeve: "on", socks: "high" }, height: 77, build: c.p.build, stance: "tall", bats: "L", a: self.DingersTeams.byId.SEA.a, b: self.DingersTeams.byId.SEA.b }); assert(key.length < 64, key);
  c.inv.eq = { guard: "on", stickers: "on" }; c.p.build = "power"; c.club = "BOS"; assert.equal(m.card.fit, key); assert.deepEqual(C.migrate(copy(c)).book.find((x) => x.id === "debut").card, m.card);
  const back = C.importCode(C.exportCode(c)); assert.equal(back.book.find((x) => x.id === "debut").card.fit, key);
});
ok("season cards keep it too; older and damaged cards are never given an outfit", () => {
  const cards = lost.book.filter((m) => m.card); assert(cards.length > 3); for (const m of cards) assert(L.fitFrom(m.card.fit), m.id + " " + m.card.fit);
  for (const bad of [undefined, null, "", "1|2", 7, {}, "2222|70|lean|tall|R||", "1111|70|<b>|tall|R||", "0000|70|lean|tall|R|red|blue"]) assert.equal(L.fitFrom(bad), null);
  const note = vm.runInNewContext(`const A={hasStage:true};${grab("function photoNote(s) {", "\n  }")};photoNote`, { L }), card = { kind: "stage", m: { card: { lk: "a" } } };
  assert.match(note(card), /before outfits were saved/); assert.match(note({ kind: "stage", m: { card: {} } }), /before looks were saved/); assert.equal(note({ kind: "stage", m: cards[0] }), ""); assert.equal(note({ ...card, back: true }), ""); assert.equal(note({ kind: "mem", m: card.m }), "");
});
ok("a long goal shows the next step, from progress you already have", () => {
  const src = grab("function goalStep(p){", "return null;\n  }"), step = (c, p) => vm.runInNewContext(`${src};goalStep(p)`, { car: c, p, self, C, L, W, P: { clubFull: full }, TM: self.DingersTeams });
  const base = { level: "MLB", stage: "mlb", club: "SEA", svc: 2, season: {}, trust: 0, chem: 0, votes: 0, p: { look: {} }, r: {}, dev: {}, titles: 0 }, p = (k, v, n) => ({ k, v, n });
  assert.match(step(base, p("hits", 643, 2000))[0], /^700 hits, 57 to go$/); assert.match(step(base, p("hits", 1999, 2000))[0], /^2,000 hits, 1 to go$/); assert.match(step(base, p("homers", 275, 300))[0], /^300 home runs, 25 to go$/);
  assert.match(step(base, p("iron", 0, 1000))[0], /^50 games/); assert.match(step(base, p("jersey", 3, 8))[0], /Season 4 in a row with the Mariners/); assert.match(step({ ...base, level: "AAA" }, p("hits", 5, 2000))[0], /back to the majors/);
  assert.match(step({ ...base, season: { lead: { opsRank: 6 } } }, p("best", 0, 1))[0], /No\. 6 to the top two/); assert.match(step(base, p("best", 0, 1))[0], /ranked in OPS/);
  const lead = (v, more) => vm.runInNewContext(`${src};goalStep({k:"captain",v:0,n:1})`, { car: { ...base, ...more }, self, C, W, P: {}, TM: self.DingersTeams, L: { dev: () => v, standing: () => ({ chem: more.c ?? 90, trust: more.t ?? 90 }) } })[0];
  assert.match(lead(60.9, {}), /from 60 to 72/); assert.match(lead(72, { c: 80 }), /from 80% to 83%/); assert.match(lead(72, { t: 60 }), /from 60% to 67%/); assert.match(lead(72, {}), /season 3 of 5/); assert.match(lead(72, { svc: 6, votes: 1 }), /vote 2 of 3/);
  const s = { round: 3, lg: "WS", a: "SEA", b: "NYM", wa: 2, wb: 3, best: 7 }; assert.equal(step({ ...base, stage: "post", post: { round: 3, series: [s] } }, p("ring", 0, 1))[0], "2 more wins in the World Series");
  for (const k of ["spark", "seats"]) assert.equal(step(base, p(k, 1, 10)), null); assert.equal(step(base, { ...p("hits", 2000, 2000), done: true }), null);
  for (const c of ends) for (const k of Object.keys(AI.AIMS)) { const q = copy(c), was = JSON.stringify(q), s = step(q, p(k, 0, 8)); if (s) assert(!/undefined|NaN|null/.test(s.join()), s.join()); assert.equal(JSON.stringify(q), was); }
});
ok("the career film shows every title, each page in the uniform of its year", () => {
  const src = grab("function careerFilm(){", "\n  }") + grab("function dayTeam(m) {", "\n  }");
  const make = (c) => vm.runInNewContext(`${src};careerFilm()`, { car: c, L, C: { ...C, filmEnd: () => [["locker", "", "", ""]], affiliate: C.affiliate }, P: { lookOf: (x) => (x.mlb ? self.DingersTeams.byId[x.club] : { id: x.id, a: "#111111", b: "#222222" }), myTeam: () => ({ mlb: true, club: "DET" }) } });
  const c = copy(won); c.club = "DET"; const title = make(c).find((x) => x[0] === "party"); assert(title, "the title is in the film"); assert.equal(title[4].id, won.club);
  const draft = { y: 2030, title: "x", head: "y", level: "MLB", id: "debut", card: { club: "SEA", fit: "0000|73|athletic|classic|R|#123456|#654321" } }; assert.deepEqual([...make({ ...c, book: [draft] })[1]].slice(4).map((x) => [x.a, x.b])[0], ["#123456", "#654321"]);
  assert.match(grab("function sceneEnd() {", "render(); }"), /scene\?\.worn/);
});
console.log(`${n} checks passed (${ends.length} Octobers, ${ends.filter((c) => c.post.champ === c.club).length} titles)`);
