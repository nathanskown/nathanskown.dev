/* Dingers: what ties Career mode together. career.js plays the seasons and calls in here at the moments that matter:
   after an at-bat, after a game, when you move, when the year turns, when you retire. This file keeps the milestones,
   the goals, the specialty you're known for, the phase you're in, the league's history, and the front office's summary of
   it all (hq) and of a finished career (museum). It announces career moments through moments.js for anyone who draws them.
   One rule above the rest: nothing in here is ever read by the at-bat you play. Ratings touch simulated games only. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), A = need("DingersCareerArcs", "./career-arcs.js"), T = need("DingersCareerTales", "./career-tales.js"), LG = need("DingersCareerLeague", "./career-league.js"), TI = need("DingersCareerTies", "./career-ties.js"),
    D = need("DingersCareerDeals", "./career-deals.js"), VO = need("DingersCareerVoices", "./career-voices.js"), MO = need("DingersMoments", "./moments.js"), ST = need("DingersCareerStory", "./career-story.js"), AI = need("DingersCareerAims", "./career-aims.js");
  let K = null, L = null, W = null;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v)), HIT = ["1B", "2B", "3B", "HR"], num = (n) => Number(n).toLocaleString("en-US"), pl = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;

  /* ---------- a specialty: one thing you're known for, and what it costs ---------- */
  // d: ratings in simulated games at level 1 (levels 2 and 3 add half as much again to the good side; the cost stays the same)
  const SPECS = {
    power: { name: "Power", up: "Power +4 in simulated games", cost: "Contact −2", d: { pow: 4 }, c: { con: -2 }, who: "Sluggers with room to miss" },
    contact: { name: "Contact", up: "Contact +4 in simulated games", cost: "Power −2", d: { con: 4 }, c: { pow: -2 }, who: "Hitters who live on singles and doubles" },
    discipline: { name: "Discipline", up: "Discipline +5 in simulated games", cost: "Fans grow 15% slower: walks don't sell shirts", d: { dis: 5 }, c: {}, fans: 0.85, who: "Anyone near the top of the order" },
    situational: { name: "Situational hitting", up: "Up to 25% more RBI on simulated hits and outs", cost: "Power −1.5", d: {}, c: { pow: -1.5 }, rbi: 0.15, who: "Middle-of-the-order bats on good clubs" },
    speed: { name: "Speed", up: "Speed +6: more steals and triples in simulated games", cost: "Power −1.5", d: { spd: 6 }, c: { pow: -1.5 }, who: "Players already quick enough to use it" },
    durability: { name: "Durability", up: "Injuries 35% less often", cost: "Contact −1 (fewer extra swings)", d: {}, c: { con: -1 }, hurt: 0.65, who: "Players past 30, or already hurt this year" },
    leadership: { name: "Leadership", up: "Leadership +4, and clubhouse gains 25% bigger", cost: "Discipline −1.5 (less film, more people)", d: { lead: 4 }, c: { dis: -1.5 }, chem: 1.25, who: "Players who want the captain's C" },
    clutch: { name: "Clutch", up: "In at-bats the sim takes for you: better in the 7th or later of a close game", cost: "Consistency −3: streakier", d: { clu: 4 }, c: { cons: -3 }, late: 0.03, who: "Players who let the sim take some at-bats" },
    professionalism: { name: "Professionalism", up: "Manager trust gains 25% bigger, trust losses 25% smaller", cost: "Fans grow 15% slower", d: { cons: 2 }, c: {}, trust: 1.25, fans: 0.85, who: "Players fighting for a job" },
  };
  const spec = (c) => (c.spec && SPECS[c.spec.k] ? SPECS[c.spec.k] : null), up = (c) => 1 + ((c.spec ? c.spec.lv : 1) - 1) * 0.5;
  const adj = (c, k) => { const s = spec(c); return s ? (s.d[k] || 0) * up(c) + (s.c[k] || 0) : 0; };
  const canSpec = (c) => c.level !== "COL" && c.stage !== "retired" && !(c.spec && c.spec.since === c.year);
  function choose(c, k, H) { if (!SPECS[k] || !canSpec(c) || (c.spec && c.spec.k === k)) return false; const old = c.spec && SPECS[c.spec.k]; c.spec = { k, lv: 1, since: c.year }; H.news(`${H.nm} is making ${SPECS[k].name.toLowerCase()} the specialty${old ? `, and letting ${old.name.toLowerCase()} go` : ""}.`, "story"); return true; }
  const gain = (c, kind, d) => { const s = spec(c); if (!s) return d; if (kind === "trust" && s.trust) return d > 0 ? d * s.trust : d / s.trust; if (kind === "chem" && s.chem && d > 0) return d * s.chem; if (kind === "fans" && s.fans && d > 0) return d * s.fans; return d; };
  const hurt = (c) => (spec(c) && spec(c).hurt) || 1;
  // a simulated at-bat with a runner to drive in, or late in a close game
  const extraRBI = (c, r) => { const s = spec(c); return s && s.rbi && r() < s.rbi * up(c) * 0.55 ? 1 : 0; };
  const late = (c, sc) => { const s = spec(c); return s && s.late && sc && sc.inn >= 7 && Math.abs(sc.us - sc.them) <= 1 ? s.late * up(c) : 0; };
  // a cold stretch is shorter in a room that likes you (simulated games)
  const formOf = (c) => (c.form < 0 && c.chem >= 1 ? c.form * 0.7 : c.form);

  /* ---------- where you are in a career ---------- */
  const PHASES = { school: "College", farm: "On the way up", proving: "Proving it", regular: "Establishing yourself", breakout: "Breakout", prime: "In your prime", star: "Superstar", vet: "Veteran leader", adapt: "Adapting", last: "The last stretch", done: "Retired" };
  function phase(c) {
    if (c.stage === "retired") return "done"; if (c.level === "COL") return "school"; if (!c.debut) return "farm"; const svc = c.svc || 0, S0 = c.seasons.filter((s) => s.byLevel && s.byLevel.MLB && s.byLevel.MLB.pa >= 150), o = S0.slice(-1)[0], ops = o ? K.slash(o.byLevel.MLB).ops : 0, was = S0.length > 1 ? K.slash(S0[S0.length - 2].byLevel.MLB).ops : null;
    const big = c.awards.filter((a) => a.y >= c.year - 3 && /Most Valuable|batting champion|home run leader|(AL|NL) All-Star/.test(a.name)).length;
    if (c.age >= 38 || (c.age >= 35 && ops < 0.7)) return "last"; if (c.age >= 33) return ops && ops < 0.76 ? "adapt" : "vet"; if (svc <= 1) return "proving"; if (big >= 3) return "star"; if (was != null && ops - was >= 0.08 && ops >= 0.8) return "breakout"; return svc >= 4 && ops >= 0.76 ? "prime" : "regular";
  }

  /* ---------- telling the rest of the game ---------- */
  function tell(c, type, seq, o) {
    if (!MO) return; o = o || {}; const t = K.teamFor(c, c.level);
    try { MO.emit(MO.make(type, Object.assign({ mode: "career", key: c.seed, seq, player: { name: c.p.name, num: c.p.num, pos: c.p.pos, age: c.age, look: c.p.look }, team: { id: t.id, name: t.full, level: c.level, club: c.club } }, o))); } catch (e) { /* the show never holds up the game */ }
  }

  /* ---------- milestones: earned once, kept with the whole story ---------- */
  const MARKS = { h: [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 3500], hr: [50, 100, 200, 300, 400, 500, 600, 700], rbi: [100, 500, 1000, 1500, 2000] }, SEASON_HR = [20, 30, 40, 50, 60], WORD = { h: "hit", hr: "home run", rbi: "RBI", sb: "steal" };
  const TITLE = { colHit: "First college hit", proHit: "First professional hit", proHR: "First professional home run", mlbHit: "First big league hit", mlbHR: "First big league home run", postHit: "First postseason hit", postHR: "First postseason home run", walkoff: "Walk-off", slam: "Grand slam", multi: "Multi-homer game", debut: "Big league debut", promo: "Promotion", champ: "World champion", award: "Award", streak: "Hitting streak", last: "Final appearance", record: "Record" };
  const under = (v, m) => m.filter((x) => x <= v).slice(-1)[0] || 0, miles = (c) => c.miles || (c.miles = []);
  const marksOf = (c) => ({ h: under(c.mlb.h, MARKS.h), hr: under(c.mlb.hr, MARKS.hr), rbi: under(c.mlb.rbi, MARKS.rbi), shr: under((c.season && c.season.byLevel && c.season.byLevel.MLB || {}).hr || 0, SEASON_HR), y: c.year });
  // the first of something counts only if the scrapbook doesn't already have it (careers that began before this existed)
  const first = (c, k) => !miles(c).some((m) => m.k === k) && !c.book.some((m) => m.id === k);
  function mile(c, k, o) {
    const M = miles(c), t = K.teamFor(c, c.level); c.mileN = (c.mileN || 0) + 1;
    const m = Object.assign({ id: "m" + c.mileN, k, t: TITLE[k] || k, y: c.year, age: c.age, n: c.n, lv: c.level, team: t.full, club: c.club }, o); M.push(m);
    if (M.length > 160) { const i = M.findIndex((x) => ["multi", "walkoff", "slam", "streak"].includes(x.k)); M.splice(i < 0 ? 1 : i, 1); }
    tell(c, "CAREER_MILESTONE", m.id, { opponent: m.opp || null, stadium: m.park || null, situation: m.inn ? { inning: m.inn, us: m.us, them: m.them, runners: m.on, outs: m.outs } : null, stats: m.stats || null, significance: m.t, intensity: ["mlbHit", "mlbHR", "champ", "record", "last"].includes(k) || m.big ? 3 : 2, data: m });
    return m;
  }
  // one at-bat, played or simulated: the only place with the pitcher, the inning and the distance
  function atBat(c, g, sc, res, line, before) {
    const hit = HIT.includes(res.kind), hr = res.kind === "HR", big = c.level === "MLB", post = !!g.post, park = K.parkFor(c, g), out = [];
    const d = { opp: g.opp.full, by: sc.pitcher, ph: sc.ph, inn: sc.inn, us: sc.us, them: sc.them, on: (sc.runners || []).filter(Boolean).length, outs: sc.outs, what: res.label || res.banner, dist: res.dist || undefined, ev: res.ev || undefined, park, home: g.home, post: post ? g.label : undefined, sim: res.dist == null && hr ? 1 : undefined };
    const add = (k, o) => out.push(mile(c, k, Object.assign({}, d, o)));
    if (hit && c.level === "COL" && first(c, "colHit")) add("colHit"); if (hit && c.level !== "COL" && first(c, "proHit")) add("proHit"); if (hr && c.level !== "COL" && first(c, "proHR")) add("proHR");
    if (big) {
      if (hit && first(c, "mlbHit")) add("mlbHit"); if (hr && first(c, "mlbHR")) add("mlbHR"); if (post && hit && first(c, "postHit")) add("postHit"); if (post && hr && first(c, "postHR")) add("postHR");
      if (!post) { const mk = c.mk || (c.mk = marksOf(c)), now = K.blank(); for (const p of g.pas) K.add(now, p.line); if (!before) K.add(now, line); // this game's line so far, on top of the books
        for (const k of ["h", "hr", "rbi"]) { const v = c.mlb[k] + now[k], n = under(v, MARKS[k]); if (n > (mk[k] || 0)) { mk[k] = n; add(k + n, { t: `${num(n)} big league ${WORD[k] === "RBI" ? "RBI" : WORD[k] + "s"}`, big: n >= (k === "h" ? 1000 : k === "hr" ? 200 : 1000) ? 1 : undefined, stats: { [k]: v } }); } } }
    }
    if (c.level !== "COL") { if (res.walkoff) add("walkoff"); if (hr && (res.runs || 0) >= 4) add("slam"); if (hr && g.pas.concat(before ? [] : [{ kind: "HR" }]).filter((p) => p.kind === "HR").length === 2 && first(c, "multi")) add("multi"); } // the first two-homer game is a milestone; the rest are in the box scores
    if (out.length) g.miles = (g.miles || []).concat(out.map((m) => m.t));
  }
  // numbers passed in a game you didn't play: the date and the total, and no made-up pitcher
  function quietMarks(c) {
    if (c.level !== "MLB" && !c.debut) return []; const mk = c.mk || (c.mk = marksOf(c)), out = [], where = { unplayed: 1 };
    for (const k of ["h", "hr", "rbi"]) { const n = under(c.mlb[k], MARKS[k]); if (n > (mk[k] || 0)) { mk[k] = n; out.push(mile(c, k + n, Object.assign({ t: `${num(n)} big league ${WORD[k] === "RBI" ? "RBI" : WORD[k] + "s"}`, stats: { [k]: c.mlb[k] } }, where))); } }
    if (mk.y !== c.year) { mk.y = c.year; mk.shr = 0; } const s = c.season.byLevel.MLB || K.blank(), n = under(s.hr, SEASON_HR); if (n > (mk.shr || 0)) { mk.shr = n; if (n >= 30) out.push(mile(c, "shr" + n, Object.assign({ t: `${n} homers in a season`, stats: { hr: s.hr } }, where))); }
    return out;
  }
  /* records: your club's, and the league's */
  function records(c) {
    const out = [], R = c.recs || (c.recs = {}); if (c.level !== "MLB") return out; const s = c.season.byLevel.MLB || K.blank(), all = LG.records(c.seed), club = LG.clubRecords(c.seed, c.club), here = clubLine(c, c.club);
    const chk = (scope, span, k, v, old) => { const key = `${scope}|${span}|${k}` + (span === "season" ? "|" + c.year : ""); if (v <= old.v || R[key]) { if (R[key]) R[key].v = Math.max(R[key].v, v); return; } const mine = Object.entries(R).filter(([x]) => x.startsWith(`${scope}|${span}|${k}`)).map(([, x]) => x.v); if (mine.length && v <= Math.max(...mine)) return; R[key] = { v, y: c.year, club: c.club, was: old.v, who: old.name };
      const t = `${scope === "MLB" ? "Big league" : K.clubName(scope)} ${span} record: ${num(v)} ${k === "rbi" ? "RBI" : k === "sb" ? "steals" : k === "hr" ? "homers" : "hits"}`; out.push(mile(c, "record", { t, big: 1, stats: { [k]: v }, was: { name: old.name, v: old.v, y: old.y }, unplayed: 1 })); K.news(c, `RECORD. ${t}, passing ${old.name}'s ${num(old.v)} from ${old.y}.`, "big", "sunny"); };
    for (const k of ["hr", "h", "rbi", "sb"]) { chk("MLB", "season", k, s[k] || 0, all.season[k]); chk("MLB", "career", k, c.mlb[k] || 0, all.career[k]); chk(c.club, "season", k, s[k] || 0, club.season[k]); chk(c.club, "career", k, here[k] || 0, club.career[k]); }
    return out;
  }
  function clubLine(c, club) { const t = K.blank(); let yrs = 0; for (const [k, l] of Object.entries(c.stints || {})) { const [, cl0, lv] = k.split(" · "); if (cl0 === club && lv === "MLB") { K.add(t, l); yrs++; } } t.yrs = yrs; return t; }

  /* ---------- goals ---------- */
  const GOALV = { hr: (c, s) => s.hr, h: (c, s) => s.h, bb: (c, s) => s.bb, rbi: (c, s) => s.rbi, g: (c, s) => s.g, k: (c, s) => s.k, ops: (c, s) => K.slash(s).ops, chem: (c) => c.chem, trust: (c) => c.trust, fans: (c) => c.fans, lead: (c) => L.dev(c, "lead"), oct: (c) => (c.stage === "post" || c.season.post ? 1 : 0) };
  const met = (c, g, s) => { const v = GOALV[g.k](c, s); return g.under ? v <= g.n && s.pa >= 300 : v >= g.n && (g.k !== "ops" || s.pa >= 200); };
  // the manager's ask: three games, one job
  const ASKS = [["h", 3, "Get three hits over your next three games"], ["bb", 2, "Draw two walks over your next three games"], ["rbi", 3, "Drive in three over your next three games"], ["r", 2, "Score twice over your next three games"], ["tob", 5, "Reach base five times over your next three games"], ["xb", 2, "Two extra-base hits over your next three games"]];
  const askV = { h: (l) => l.h, bb: (l) => l.bb, rbi: (l) => l.rbi, r: (l) => l.r, tob: (l) => l.h + l.bb, xb: (l) => l.d + l.t + l.hr };
  // the ask grows with the level and with how the player is hitting: three hits in three games is nothing to a .320 big leaguer
  const W3 = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"], cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function askN(c, a) { const s = c.season.stats || K.blank(), avg = s.ab >= 60 ? s.h / s.ab : 0; return a[1] + (c.level === "MLB" ? 1 : 0) + (avg >= 0.3 && ["h", "tob", "xb"].includes(a[0]) ? 1 : 0); }
  function askT(k, n) { const w = W3[n] || String(n); return { h: `Get ${w} hits over your next three games`, bb: `Draw ${w} walks over your next three games`, rbi: `Drive in ${w} over your next three games`, r: `Score ${w} times over your next three games`, tob: `Reach base ${w} times over your next three games`, xb: `${cap(w)} extra-base hits over your next three games` }[k]; }
  const SAID = [
    (m, t, big) => `${m} asked for it and got it: ${t}. "That's a ${big ? "pro's" : "big leaguer's"} week," he said.`,
    (m, t) => `${t.charAt(0).toUpperCase() + t.slice(1)}: done. ${m} just nodded on the way past the locker.`,
    (m, t) => `${m} set the bar at ${t}. It got cleared, and the lineup card for tomorrow didn't change.`,
    (m, t) => `"Told you," ${m} said to nobody in particular, after ${t}.`,
    (m, t) => `${m} wrote "${t}" on the whiteboard last week. Somebody has crossed it out.`,
    (m, t) => `Another one of ${m}'s three-game asks met: ${t}.`,
  ];
  function manager(c, line, post, H) {
    if (c.level === "COL" || post) return null; const q = c.ask;
    if (q) { q.v += askV[q.k](line); q.left--; if (q.v >= q.n) { c.ask = null; c.askN = c.n; H.trust(0.35); H.rep(1); const done = (c.askDone = (c.askDone || 0) + 1); if (done <= 2 || done % 6 === 0) H.news(SAID[done % SAID.length](c.crew.mgr, q.t.toLowerCase().replace("your next three games", "three games"), c.level === "MLB"), "story"); return { done: true, t: q.t }; } if (q.left <= 0) { c.ask = null; c.askN = c.n; return { done: false, t: q.t }; } return null; }
    if (c.n - (c.askN || 0) >= (c.level === "MLB" ? 9 : 5) && c.season.feat - c.season.played >= 3) { const r = S.rng(`${c.seed}|ask|${c.n}`), a = ASKS[Math.floor(r() * ASKS.length)], n = askN(c, a); c.ask = { k: a[0], n, t: askT(a[0], n), v: 0, left: 3 }; c.askN = c.n; } return null;
  }
  const nextMark = (c) => { if (!c.debut) return null; let best = null; for (const k of ["h", "hr", "rbi"]) { const n = MARKS[k].find((x) => x > c.mlb[k]); if (!n) continue; const pace = Math.max(0.05, (c.mlb[k] + 1) / Math.max(1, c.mlb.g)), games = (n - c.mlb[k]) / pace; if (!best || games < best.games) best = { k, n, left: n - c.mlb[k], games: Math.ceil(games) }; } return best; };
  // everything you could be working on, each with what it's worth. Nothing here expires by the calendar on your wall
  function objectives(c) {
    const out = [], se = c.season; if (!se || c.stage === "retired") return out; const s = se.byLevel.MLB && c.level === "MLB" ? se.byLevel.MLB : se.stats, add = (kind, t, v, n, pay, x) => out.push(Object.assign({ kind, t, v: Math.round(v * 1000) / 1000, n, done: x && x.under ? v <= n : v >= n, pay }, x));
    if (c.ask) add("Manager", c.ask.t, c.ask.v, c.ask.n, "Trust and reputation", { left: `${pl(c.ask.left, "game")} left` });
    if (c.level !== "COL" && c.level !== "MLB" && K.readiness(c)) { const R = K.readiness(c); add("Development", `Be ready for ${K.LV[R.next] ? K.LV[R.next].name : "the majors"}`, Math.min(100, R.pct), 100, "A promotion", { left: R.why[0] || "" }); }
    if (c.sgoal) add("Season", c.sgoal.t, GOALV[c.sgoal.k](c, s), c.sgoal.n, "Trust, reputation and clutch", { under: c.sgoal.under });
    const f = TI.active(c)[0]; if (f) add("Rivalry", `Settle things with ${f.name}`, Math.min(4, f.met || 0), 4, "Depends how you end it", { left: `You're ${TI.line(f)}` });
    for (const x of (c.spons || [])) { const p = D.progress(x, c); if (p && !p.ok) { add("Sponsor", `${x.brand}: ${p.t.toLowerCase()}`, p.v, p.n, "A 10% bonus and a better renewal"); break; } }
    const am = AI.progress(c, K); if (am && !am.done) add("Aim", am.d, am.v, am.n, "Something to keep", { left: am.n > 1 ? `${num(am.n - am.v)} ${am.unit} to go` : "" });
    const m = nextMark(c); if (m && m.games <= 90) add("Milestone", `${num(m.n)} big league ${m.k === "rbi" ? "RBI" : WORD[m.k] + "s"}`, c.mlb[m.k], m.n, "A page in your history", { left: `${num(m.left)} to go` });
    if ((c.svc || 0) >= 6) { const h = L.hof(c); if (h.score < 100) add("Legacy", "The Hall of Fame", h.score, 100, "A plaque", { left: L.hofPath(c).tips[0] || "" }); }
    return out;
  }

  /* ---------- after a game ---------- */
  function afterGame(c, g, rc, H) {
    const out = {}; if (c.level === "COL") return out; const line = rc.line, say = (t, d) => VO.say(c, t, d, L.post);
    out.ties = TI.afterGame(c, g, rc, H); for (const x of out.ties) tell(c, "RIVALRY_EVENT", `${x.f.id}-${x.k}-${c.n}`, { opponent: x.f.club, significance: x.k === "start" ? "A rivalry begins" : x.k === "won" ? "You got him" : "He got you", stats: { ab: x.f.ab, h: x.f.h, hr: x.f.hr, k: x.f.k }, intensity: x.k === "start" ? 2 : 1, data: { pitcher: x.f.name, why: x.why || null } });
    out.ask = manager(c, line, rc.post, H);
    // one thing gets talked about: the biggest
    const hr0 = g.pas.find((p) => p.kind === "HR"), arm = g.arms[hr0 && hr0.arm != null ? hr0.arm : 0], mark = (g.miles || []).find((t) => /big league (hits|home runs|RBI)$/.test(t)), riv = out.ties[0];
    const talk = mark ? ["mark", { what: mark }] : rc.walkoff ? ["walkoff"] : riv ? ["rival", { arm: riv.f.name, line: TI.line(riv.f) }] : g.pas.some((p) => p.kind === "HR" && p.runs >= 4) ? ["slam"] : line.hr >= 2 ? ["two"] : rc.hrDist >= 440 ? ["long", { dist: rc.hrDist }] : line.hr ? ["homer", { arm: arm.name, n: c.season.stats.hr >= 5 ? `${c.season.stats.hr} homers` : null }] : c.streak >= 8 && c.streak % 4 === 0 ? ["streak", { n: c.streak }] : (c.season.dry || 0) === 4 ? ["slump"] : line.h === 0 && line.ab >= 3 ? ["quiet", { n: line.ab }] : c.age >= 34 && line.h >= 3 ? ["old"] : null;
    if (talk && (["homer", "quiet"].includes(talk[0]) ? c.n % 3 === 0 : true)) say(talk[0], talk[1]);
    if (c.streak && c.streak % 10 === 0 && c.streak >= (c.pr && c.pr.streakMile || 10) && line.h && (c.pr = c.pr || {}, c.pr.streakMile = c.streak + 1)) mile(c, "streak", { t: `${c.streak}-game hitting streak`, opp: g.opp.full, stats: { streak: c.streak } });
    return out;
  }
  // when the books are closed on the day (the games you didn't play included): what's next on the table
  function dayDone(c, g, rc, H) {
    if (c.level === "COL") return; AI.after(c, H, K); const q = quietMarks(c), r = records(c); if (r.length) VO.say(c, "record", { what: r[0].t }, L.post); else if (q.length) VO.say(c, "mark", { what: q[0].t }, L.post);
    if (rc) rc.miles = (g.miles || []).concat(q.map((m) => m.t), r.map((m) => m.t));
    if (c.pending.length || c.stage === "callup" || c.offers) return; if (TI.settle(c, H)) return; const riv = TI.active(c).find((f) => f.n === c.n - 0 && f.pa >= 3), hot = g.arms[0];
    if (VO.ask(c, rc, { arm: (riv && riv.name) || hot.name, rival: !!riv && rc.line.ab > 0 && (rc.line.hr > 0 || rc.line.k >= 2), what: (rc.miles || []).find((t) => /big league|First/.test(t)) || null, mark: (rc.miles || []).some((t) => /big league (hits|home runs|RBI)$/.test(t)) })) return;
    A.afterGame(c, rc, H);
  }

  /* ---------- the year turns ---------- */
  function seasonEnd(c, H) { // the last out of your season, before the winter
    const s = c.season.byLevel.MLB || c.season.stats, g = c.sgoal; c.ask = null;
    if (g && c.level === "MLB") { const ok = met(c, g, s); (c.sdone || (c.sdone = [])).push({ y: c.year, t: g.t, ok }); if (c.sdone.length > 25) c.sdone.shift(); if (ok) { H.trust(0.6); H.rep(4); H.grow("clu", 0.8); H.fans(3); H.news(`${H.nm} said it in the spring and did it by the fall: ${g.t.toLowerCase()}.`, "big", "sunny"); } else H.news(`The spring goal, "${g.t.toLowerCase()}," goes in the drawer with the others. ${c.crew ? c.crew.mgr : "The manager"} hasn't mentioned it.`, "story"); } c.sgoal = null;
    if (c.spec && c.season.stats.pa >= 150 && c.spec.lv < 3 && c.year >= c.spec.since) { c.spec.lv++; H.news(`Another season of it: ${H.nm}'s ${SPECS[c.spec.k].name.toLowerCase()} is at level ${c.spec.lv} of 3.`, "story"); }
    if (c.nest && c.year > c.nest.y) H.cash(c.nest.pay, "The car wash");
    // the room and the manager start closer to even next year. Bad feelings fade faster than good ones
    for (const k of ["trust", "chem"]) c[k] = Math.round(c[k] * (c[k] < 0 ? 0.6 : 0.85) * 100) / 100;
  }
  function history(c, league, post) { // who won what this year, once, for a year you were in the majors
    if (!league || (c.hist || []).some((h) => h.y === c.year)) return null; let P = post && post.done ? post : null; if (!P) { try { P = W.bracket(league); for (let i = 0; i < 8 && !P.done; i++) { W.simRound(P, league); if (!W.advance(P, league)) break; } } catch (e) { P = null; } }
    const h = { y: c.year, champ: P && P.champ || null }; for (const lg of ["AL", "NL"]) { const mine = c.awards.some((a) => a.y === c.year && a.name === `${lg} Most Valuable Player`), x = LG.cast(c.seed, c.year, lg)[0]; h[lg] = mine ? { name: c.p.name, club: c.club, me: 1 } : { name: x.name, club: x.club, id: x.id }; } (c.hist || (c.hist = [])).push(h); if (c.hist.length > 30) c.hist.shift(); return h;
  }
  function winter(c, H, league, post) {
    TI.winter(c, H); const h = history(c, league, post), N = LG.comings(c.seed, c.year), big = N.out.find((x) => x.tot.h >= 1400), nm = (id) => K.clubName(id);
    if (h && h.champ && h.champ !== c.club && !(post && post.done)) H.news(`The ${nm(h.champ)} win it all. ${H.nm} watched the last out from a couch, in a hat.`, "story", "priya"); if (h) { const o = h[W.LG[c.club] || "AL"]; if (o && !o.me && c.level === "MLB") H.news(`${o.name} of the ${nm(o.club)} is the ${c.year} ${W.LG[c.club]} Most Valuable Player.`, "story", "priya"); }
    if (big) H.news(`${big.name} retires at ${big.age}: ${num(big.tot.h)} hits, ${pl(big.tot.hr, "homer")}, ${pl(big.tot.seasons, "season")}. ${c.debut ? "You played against him. You'll say so for years." : "You had the poster."}`, "story", "sunny"); const mv = N.moved[0]; if (mv && c.debut) H.news(`Around the league: ${mv.name} leaves the ${nm(mv.was)} for the ${nm(mv.club)}.`, "story", "priya"); const kid = N.inn[0]; if (kid) H.news(`The name on every scout's list this winter: ${kid.name}, ${kid.age}, ${K.POS_WHO[kid.pos] || "hitter"} for the ${nm(kid.club)}.`, "story", "marv");
  }
  // two losing years, and the club changes managers. Whatever he thought of you, the new one starts over
  function newManager(c, H) {
    if (c.level !== "MLB" || !c.crew) return false; const two = c.seasons.slice(-2); if (two.length < 2 || !two.every((s) => s.byLevel && s.byLevel.MLB && s.team === c.season.team && s.w < s.l * 0.92) || (c.mgrY && c.year - c.mgrY < 3)) return false;
    const old = c.crew.mgr, r = S.rng(`${c.seed}|newMgr|${c.club}|${c.year}`), pool = (c.folk || []).filter((f) => f.role === "mgr" && f.name !== old && f.club !== c.club), back = pool.length && r() < 0.35 ? pool[0] : null;
    let name = back ? back.name : ST.person(r); if (name === old) name = ST.person(r);
    (c.mgrs || (c.mgrs = {}))[c.club] = name; c.mgrY = c.year; TI.leave(c); c.crew.mgr = name; const was = c.trust; c.trust = Math.round((back ? back.bond * 0.5 : was * 0.4) * 100) / 100;
    H.news(`The ${K.clubName(c.club)} let ${old} go after a second losing season and hire ${name}. ${back ? `You've played for him before, with the ${back.team}. ${back.bond >= 0.5 ? "He asked for you by name." : "He remembers. So do you."}` : was < -0.5 ? "A clean slate, and you could use one." : "He wants to meet everybody. Bring your swing."}`, "big", "marv"); return true;
  }
  function spring(c, H) { // a new big league year: how does it open?
    if (c.level !== "MLB" || !c.league) return; const t = W.byId(c.league, c.club), lg = W.LG[c.club], star = LG.cast(c.seed, c.year - 1, lg)[0], m = nextMark(c), near = m && ["h", "hr"].includes(m.k) && m.n >= (m.k === "h" ? 500 : 100) && m.games <= 110;
    T.chapter(c, { str: t ? t.str : 0.5, star: star && c.svc >= 2 && c.fans >= 40 ? star.name : null, mark: near ? 1 : null, markN: near ? num(m.n) : null, markLeft: near ? num(m.left) : null, markWord: near ? WORD[m.k] + (m.left === 1 ? "" : "s") : null, K: { dev: L.dev } });
    const p = phase(c); if (p !== c.phase) { const w = c.phase; c.phase = p; if (w) { VO.say(c, "phase", { what: PHASES[p] }, L.post); AI.turn(c, p, K); } }
  }

  /* ---------- choices that belong to this file and its neighbors ---------- */
  function resolve(c, ev, k, H) {
    if (ev.arc) { A.resolve(c, ev, k, H); return true; } if (!ev.deep) return false;
    if (ev.deep === "press") VO.answer(c, ev, k, H); else if (ev.deep === "settle") TI.resolve(c, ev, k, H); else if (ev.deep === "sponsor") D.resolve(c, ev, k, H, L.pay);
    else if (ev.deep === "chapter") { const g = T.resolveChapter(c, ev, k, H, { dev: L.dev }); if (g) c.sgoal = { t: g.t, k: g.k, n: g.n, under: g.under, from: g.from }; }
    else if (ev.deep === "beat") { T.resolveBeat(c, ev, k, H); if (ev.kind === "after" && c.retired) { c.retired.job = k; c.retired.after = JOBS[k] ? JOBS[k](c) : null; } }
    else if (ev.deep === "optout") L.optAnswer(c, k, H);
    return true;
  }
  // what became of you: a few lines, worked out once
  const JOBS = {
    coach: (c) => { const n = 3 + Math.floor(S.rng(c.seed + "|job")() * 8); return `Hitting coach for ${n} years. ${n + 2} of your hitters reached the majors.${L.dev(c, "lead") >= 60 ? " Three clubs have asked you to manage." : ""}`; }, booth: (c) => `The voice of the ${K.clubName(c.club)} for ${8 + Math.floor(S.rng(c.seed + "|job")() * 14)} seasons. The sandwich inning is a tradition now.`,
    office: (c) => `Assistant, then farm director, then the corner office. You kept the bus schedule on the wall. ${(c.titles || 0) ? "The club won another one with your name on the door." : "The club finally won one, with your name on the door."}`, scout: (c) => `${11 + Math.floor(S.rng(c.seed + "|job")() * 20)} years on back roads. You signed one shortstop in ${c.p.town || c.collegeName} that nobody else had seen.`,
    home: (c) => `The under-tens of ${c.p.town || c.collegeName} have never had a losing season under you, if you count popsicles.`,
  };

  /* ---------- the front office's page: everything about today, as data ---------- */
  function next(c) { // the one thing worth doing now, and why
    const a = (act, t, why) => ({ act, t, why }), pts = L.skillTree(c).points; if (c.pending.length) return a("play", "Answer what's on the table", c.pending[0].title); if (c.offers && c.offers.length) return a("play", "Look at the offer", "It won't be on the table forever"); if (c.game) return a("play", "Finish the game", "You left in the middle of it");
    if (c.stage === "retired") return a("tab:more", "Walk through your museum", "Everything you did, in order"); if (c.injury && c.injury.through) return a("tab:player", "Consider the injured list next time", `Your ${c.injury.part} costs simulated power until it heals`);
    if (pts > 0) return a("skills", `Spend ${pl(pts, "skill point")}`, "They help in simulated games and never expire"); if (!c.spec && canSpec(c) && c.proGames >= 5) return a("tab:player", "Choose a specialty", "One strength, one cost. You can change it each year");
    if (c.trust <= -1.5 && c.level !== "COL") return a("tab:club", "Mend things with your manager", c.ask ? c.ask.t : "Hitting and hard choices bring it back. It also fades each winter"); if (c.ask && c.ask.left === 1 && c.ask.v < c.ask.n) return a("play", "Last game to finish what the manager asked", c.ask.t);
    const p = (c.spons || []).map((s) => [s, D.progress(s, c)]).find(([s, x]) => x && !x.ok && s.miss); if (p) return a("tab:club", `Keep your word to ${p[0].brand}`, `${p[1].t}: ${p[1].v} of ${p[1].n}. Miss again and the deal ends`); const m = nextMark(c); if (m && m.left <= 3) return a("play", `${pl(m.left, WORD[m.k])} from ${num(m.n)}`, "Play this one yourself");
    if (c.stage === "post") return a("play", "Play October yourself", "The sim is a little worse than you are"); if (c.level === "COL") return a("play", "Play the showcase", "The scouts grade every at-bat"); const R = K.readiness(c); if (R) return a("play", R.pct >= 100 ? "Keep hitting: the call could come after any game" : `Work toward ${K.LV[R.next] ? K.LV[R.next].name : "the majors"}`, R.why[0] || `Readiness: ${R.pct} of 100`);
    return a("play", "Play the next game", c.sgoal ? `Season goal: ${c.sgoal.t.toLowerCase()}` : "Four at-bats");
  }
  // what trust and the clubhouse are doing for you right now, in words
  function standing(c) {
    const t = c.trust, h = c.chem, f = (v) => (v >= 1.5 ? "high" : v >= 0.4 ? "good" : v > -0.4 ? "even" : v > -1.5 ? "shaky" : "poor");
    return { trust: { word: f(t), does: c.level === "MLB" ? [t >= 1 ? "A longer leash: you keep the everyday job through a deeper slump" : t <= -1 ? "A short leash: the everyday job goes sooner in a slump" : "An ordinary leash", t >= 1 && c.svc >= 4 ? "Your club will put a no-trade clause in its next offer" : null] : [`Worth ${Math.round((t + 3) / 6 * 15)} of 15 toward a promotion`] }, chem: { word: f(h), does: [h >= 1 ? "Cold stretches hurt 30% less in simulated games" : "At 1.0 or better, cold stretches hurt less in simulated games", c.captain ? "You wear the C" : c.level === "MLB" ? `Captain needs 3 spring votes after 5 MLB seasons, chemistry 83%+, trust 67%+ and leadership 72+ (yours is ${Math.round(L.dev(c, "lead"))})` : null] }, note: "Both drift back toward even every winter, bad feelings fastest. No single choice sticks forever." };
  }
  function hq(c) {
    const se = c.season, g = c.stage === "retired" ? null : (() => { try { return K.preview(c); } catch (e) { return null; } })(), sum = (n) => { const x = se ? se.games.slice(-n) : [], t = { g: x.length, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, w: 0 }; for (const q of x) { for (const k of ["ab", "h", "hr", "rbi", "bb", "k"]) t[k] += q[k] || 0; t.w += +!!q.won; } return t; }, arm = g && g.arms && g.arms[0], R = K.readiness(c), m = nextMark(c), dv = L.devAll(c);
    return { player: { name: c.p.name, num: c.p.num, nick: c.p.nick, pos: c.p.pos, bats: c.p.bats, throws: c.p.throws, town: c.p.town, personality: c.p.personality, look: c.p.look, overall: L.devOverall(c) }, club: c.club, team: K.teamFor(c, c.level).full, level: c.level, levelName: K.LV[c.level].name, year: c.year, age: c.age, stage: c.stage, phase: PHASES[phase(c)],
      record: se ? { w: se.w, l: se.l, played: se.played, of: se.feat } : null, form: { v: c.form, word: c.form > 0.35 ? "hot" : c.form > 0.08 ? "swinging well" : c.form > -0.12 ? "steady" : c.form > -0.4 ? "cool" : "cold", streak: c.streak }, last5: sum(5), last10: sum(10), season: se ? se.stats : null, bigSeason: se && se.byLevel.MLB || null, career: c.career, mlb: c.mlb, ratings: dv,
      next: g ? { opp: g.opp.full, oppId: g.opp.club || g.opp.parent || g.opp.id, home: g.home, park: K.parkFor(c, g), pitcher: arm ? Object.assign({ name: arm.name, kind: arm.kind, ph: arm.ph, velo: arm.velo, ace: !!arm.ace }, (() => { const f = TI.find(c, arm); return f ? { history: TI.line(f), rival: f.st === "on" } : {}; })()) : null, label: g.label || null, post: !!g.post } : null,
      priorities: Object.entries(dv).filter(([k]) => ["con", "pow", "dis", "cons"].includes(k)).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k, v]) => ({ k, v })), standing: standing(c), manager: c.crew ? { name: c.crew.mgr, style: K.manager(c).style, ask: c.ask || null } : null, relationships: Object.entries(c.people || {}).filter(([, p]) => p && p.name).map(([k, p]) => ({ k, name: p.name, rel: p.rel == null ? null : p.rel })),
      rivals: TI.list(c).filter((f) => f.st === "on"), sponsors: D.look(c), contract: c.contract, readiness: R ? { pct: R.pct, next: R.next, why: R.why } : null, milestone: m, objectives: objectives(c), specialty: c.spec ? Object.assign({}, c.spec, { name: SPECS[c.spec.k].name }) : null, storylines: A.open(c), awards: c.awards.slice(-5), news: c.news.slice(0, 5), action: next(c) };
  }

  /* ---------- a whole career, as a museum would lay it out ---------- */
  function museum(c) {
    const ids = Array.from(new Set((c.teams || []).map((t) => t.club))), like = LG.mostLike(c.seed, c.mlb), all = LG.legends(c.seed), rank = (k) => 1 + all.filter((x) => x[k] > c.mlb[k]).length;
    return { player: { name: c.p.name, num: c.p.num, nick: c.p.nick, pos: c.p.pos, look: c.p.look, town: c.p.town, college: c.collegeName }, draft: c.draft, retired: c.retired, hof: c.retired ? c.retired.hof : L.hof(c), titles: c.titles || 0, career: c.career, mlb: c.mlb, post: c.postStats,
      seasons: c.seasons.map((s) => ({ y: s.year, age: s.age, level: s.level, team: s.team, w: s.w, l: s.l, line: (s.byLevel && s.byLevel.MLB) || s.stats, champ: !!s.champ })), clubs: ids.map((id) => { const l = clubLine(c, id); return { club: id, name: K.teamFor({ club: id }, "MLB").full, seasons: l.yrs, g: l.g, h: l.h, hr: l.hr, rbi: l.rbi, retired: id === c.club && c.book.some((m) => m.id === "rafters"), statue: !!(c.once && c.once.statue && id === c.club) }; }).filter((x) => x.g || c.level !== "MLB"),
      moves: c.teams, awards: c.awards, records: Object.entries(c.recs || {}).map(([k, r]) => { const [scope, span, stat] = k.split("|"); return Object.assign({ scope, span, stat }, r); }), milestones: miles(c), goals: c.sdone || [], stories: A.told(c), rivals: TI.list(c).filter((f) => f.st === "on" || f.st === "done"), sponsors: Object.entries(c.spLoyal || {}).map(([id, n]) => { const b = L.BRANDS.find((x) => x.id === id); return { id, name: b ? b.name : id, seasons: n }; }), signature: c.sig || null, history: c.hist || [], memories: c.book,
      legend: like ? { like, hitsRank: rank("h"), hrRank: rank("hr"), of: all.length + 1 } : null, league: { records: LG.records(c.seed), legends: all } };
  }

  /* ---------- share cards: the words and numbers for each kind of card (booth.js holds the shape) ---------- */
  function cardFor(c, kind, m) {
    const BO = need("DingersBooth", "./booth.js"); if (!BO) return null; const name = c.p.name, club = c.club || null, sl = K.slash(c.mlb), last = c.seasons.slice(-1)[0], line = last ? (last.byLevel && last.byLevel.MLB) || last.stats : c.season && c.season.stats, h = c.retired && c.retired.hof;
    const M = m || miles(c).filter((x) => kind === "milestone" ? x.big : true).slice(-1)[0];
    const X = {
      player: () => ({ title: `${K.POS_NAME[c.p.pos]}, ${PHASES[phase(c)].toLowerCase()}`, big: `No. ${c.p.num}`, lines: [K.teamFor(c, c.level).full, c.spec ? `Known for: ${SPECS[c.spec.k].name.toLowerCase()}` : ""], stats: [["Age", c.age], ["Overall", L.devOverall(c)], c.mlb.ab ? ["AVG", K.f3(sl.avg)] : null, c.mlb.ab ? ["HR", c.mlb.hr] : null] }),
      season: () => line && line.pa && last && { title: `${last.year} season`, date: last.year, big: K.f3(K.slash(line).avg), lines: [last.team, last.champ ? "World Series champions" : `${last.w}-${last.l}`], stats: [["HR", line.hr], ["RBI", line.rbi], ["H", line.h], ["OPS", K.f3(K.slash(line).ops)]] }, draft: () => c.draft && c.draft.club && { title: "Drafted", date: c.draft.year, big: `Pick ${c.draft.pick}`, lines: [K.teamFor({ club: c.draft.club }, "MLB").full, `Round ${c.draft.round}, out of ${c.collegeName}`], stats: [["Bonus", c.draft.bonus ? K.money(c.draft.bonus) : ""]] },
      promotion: () => { const p = miles(c).filter((x) => x.k === "promo").slice(-1)[0]; return p && { title: p.t, date: p.y, big: K.LV[p.lv].short || K.LV[p.lv].name, lines: [p.team] }; }, debut: () => c.debut && { title: "Big league debut", date: c.debut.year, big: c.debut.banner, lines: [`Against the ${c.debut.opp}`, `Age ${c.debut.age}`] },
      milestone: () => M && { title: M.t, date: M.y, big: M.dist ? `${M.dist} ft` : String(Object.values(M.stats || {})[0] || M.y), lines: [M.opp ? `Against the ${M.opp}` : M.team, M.by ? `Off ${M.by}` : ""], stats: [["Age", M.age]] }, award: () => { const a = c.awards.slice(-1)[0]; return a && { title: a.name, date: a.y, big: String(a.y) }; }, championship: () => (c.titles ? { title: "World champion", big: `${c.titles}`, lines: [`${pl(c.titles, "title")}`] } : null),
      retirement: () => c.retired && { title: "Retired", date: c.retired.year, big: `${num(c.mlb.h)} hits`, lines: [`${pl(c.svc || 0, "big league season")}`, c.retired.after || ""], stats: [["HR", c.mlb.hr], ["RBI", c.mlb.rbi], ["AVG", K.f3(sl.avg)], ["Titles", c.titles || 0]] }, hof: () => h && h.inducted && { title: "Hall of Fame", date: c.retired.hofYear, big: `Class of ${c.retired.hofYear}`, lines: [h.first ? "First ballot" : `Year ${h.ballot.length} on the ballot`], stats: [["H", c.mlb.h], ["HR", c.mlb.hr], ["Score", h.score]] },
    }; const d = X[kind] && X[kind](); return d ? BO.card(kind, Object.assign({ name, club }, d)) : null;
  }

  function clean(c) {
    A.clean(c); TI.clean(c); D.clean(c); AI.clean(c); const arr = (k, n) => { if (c[k] != null && !Array.isArray(c[k])) delete c[k]; else if (c[k] && c[k].length > n) c[k] = c[k].slice(-n); };
    arr("miles", 160); arr("hist", 30); arr("sdone", 25); arr("vox", 80); if (c.miles) c.miles = c.miles.filter((m) => m && m.t && Number.isFinite(m.y)); if (c.spec && (!SPECS[c.spec.k] || ![1, 2, 3].includes(c.spec.lv))) delete c.spec; if (c.sgoal && (!GOALV[c.sgoal.k] || !Number.isFinite(c.sgoal.n) || !c.sgoal.t)) delete c.sgoal; if (c.ask && (!askV[c.ask.k] || !Number.isFinite(c.ask.v) || !Number.isFinite(c.ask.left))) delete c.ask;
    if (c.recs && (typeof c.recs !== "object" || Array.isArray(c.recs))) delete c.recs; if (c.mk && !["h", "hr", "rbi"].every((k) => Number.isFinite(c.mk[k]))) delete c.mk; if (!c.mk && c.mlb && c.mlb.h != null) c.mk = marksOf(c); // numbers passed before this existed are never celebrated late
    if (c.press && (!c.press.last || !Number.isFinite(c.press.n))) delete c.press;
  }
  const bind = (k, l, w) => { K = k; L = l; W = w; TI.bind(k); };
  const api = { bind, SPECS, adj, canSpec, choose, gain, hurt, extraRBI, late, formOf, PHASES, phase, MARKS, TITLE, mile, tell, atBat, quietMarks, records, clubLine, objectives, nextMark, afterGame, dayDone, seasonEnd, winter, history, newManager, spring, resolve, next, standing, hq, museum, cardFor, clean, marksOf, ASKS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerDeep = api;
})(typeof self !== "undefined" ? self : globalThis);
